import type {
  GeminiPrebuiltVoiceName,
  VoiceGender,
  VoiceSpeechEngine,
  YemeniDialectRegion,
} from '../types/platform';
import { getAuthSessionToken } from '../services/localAppStorage';
import {
  formatNaturalArabicForTts,
  formatReplyForVoiceSpeech,
  runLahgtnaVoiceCalibrationAudit,
  resolveLahgtnaTimbre,
  type VoiceCalibrationAuditResult,
} from '../lib/ai/lahgtnaOmniVoiceCore';
import {
  clearLocalAudioCache,
  getLocalCachedAudioEntry,
  setLocalCachedAudio,
} from './localAudioCache';

export interface AiTtsCapabilities {
  aiConfigured: boolean;
  ttsModel: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
  arabicFallbackAvailable: boolean;
  geminiTtsAvailable?: boolean;
  geminiTtsStatus?: 'ready' | 'cooldown' | 'disabled' | 'unconfigured';
  flashRemainingSec?: number;
  liteRemainingSec?: number;
  serverCacheCount?: number;
  diskVoiceBankClipsCount?: number;
  speechEngine?: string;
  localNeuralTtsAvailable?: boolean;
  localNeuralTtsModel?: string;
  localNeuralTtsLabel?: string;
  localNeuralTtsAutoDownloadEnabled?: boolean;
  /** Official Yemeni Azure neural (ar-YE). Only true when key+region configured. */
  azureSpeechAvailable?: boolean;
  azureSpeechVoice?: string;
  azureSpeechLabel?: string;
  checkedAt: number;
}

export interface ArabicSpeechRequest {
  text: string;
  personaId?: string;
  voiceName?: GeminiPrebuiltVoiceName;
  dialect?: YemeniDialectRegion;
  stylePrompt?: string;
  ttsModel?: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
  speechRate?: number;
  pitch?: number; // 0.60 (deep male) to 1.35 (bright female)
  gender?: VoiceGender; // 'male' | 'female'
  speechEngine?: VoiceSpeechEngine; // 'lahgtna_omnivoice' | 'auto_hybrid' | 'native_neural' | 'dsp_acoustic' | 'azure_preferred' | 'gemini_preferred' | 'piper_preferred' | 'custom_order'
  speechEngineOrder?: Array<'azure' | 'gemini' | 'piper' | 'browser'>;
  bypassCache?: boolean;
  preferGeminiNeural?: boolean;
  publicFallbackOnly?: boolean;
  section?: string;
  signal?: AbortSignal;
  onStart?: (
    engine:
      | 'lahgtna_omnivoice'
      | 'gemini_neural'
      | 'azure_ye_neural'
      | 'piper_neural_local'
      | 'arabic_cloud_tts'
      | 'browser_speech'
      | 'dsp_acoustic'
  ) => void;
  onEnded?: () => void;
  onAudioElement?: (audio: HTMLAudioElement | null) => void;
}

export interface ArabicSpeechResult {
  engine:
    | 'lahgtna_omnivoice'
    | 'gemini_neural'
    | 'azure_ye_neural'
    | 'piper_neural_local'
    | 'arabic_cloud_tts'
    | 'browser_speech'
    | 'dsp_acoustic';
  clipsCount: number;
  durationSeconds: number;
  ttsModel?: string;
  cached?: boolean;
  fallbackReason?: string;
  latencyMs?: number;
}

export interface VoiceBrowserCapabilities {
  webAudioSupported: boolean;
  speechSynthesisSupported: boolean;
  speechRecognitionSupported: boolean;
  arabicVoicesCount: number;
  arabicVoiceNames: string[];
}

export interface VoiceLibraryDiagnosticReport {
  overallOk: boolean;
  calibration: VoiceCalibrationAuditResult;
  browser: VoiceBrowserCapabilities;
  server: AiTtsCapabilities & { checkedViaServer: boolean };
  checkedAt: string;
  summaryAr: string;
}

export function getStoredVoiceSpeed(): number {
  if (typeof window === 'undefined') return 1.08;
  try {
    const raw = window.localStorage.getItem('kanz_voice_speed_v2');
    if (raw) {
      const val = parseFloat(raw);
      if (Number.isFinite(val) && val >= 0.7 && val <= 1.35) {
        return Number(val.toFixed(2));
      }
    }
  } catch {
    // ignore
  }
  return 1.08;
}

export function setStoredVoiceSpeed(speed: number): void {
  if (typeof window === 'undefined') return;
  try {
    const safe = Math.min(1.35, Math.max(0.7, Number(speed.toFixed(2))));
    window.localStorage.setItem('kanz_voice_speed_v2', safe.toString());
  } catch {
    // ignore
  }
}

export function clearVoicePreferencesAndCache(): void {
  clearLocalAudioCache();
  resetAiCapabilitiesCache();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem('kanz_voice_speed_pref');
      window.localStorage.removeItem('kanz_voice_speed_v2');
    } catch {
      // ignore
    }
  }
}

let cachedCapabilities: AiTtsCapabilities | null = null;
let capabilitiesInFlight: Promise<AiTtsCapabilities> | null = null;
let sharedAudioCtx: AudioContext | null = null;
let activeBrowserUtterance: SpeechSynthesisUtterance | null = null;

function getSessionToken(): string {
  return (getAuthSessionToken() || '').trim();
}

export function resetAiCapabilitiesCache(): void {
  cachedCapabilities = null;
  capabilitiesInFlight = null;
}

export function planVoicePlaybackPipeline(req: ArabicSpeechRequest): {
  cleanedText: string;
  resolvedGender: VoiceGender;
  timbre: ReturnType<typeof resolveLahgtnaTimbre>;
  resolvedEndpoint: '/api/ai/tts' | '/api/ai/tts/arabic';
  useBrowserFirst: boolean;
  forceDspAcoustic: boolean;
} {
  const resolvedGender: VoiceGender =
    req.gender ||
    (req.voiceName === 'Kore' || req.voiceName === 'Zephyr' ? 'female' : 'male');

  const timbre = resolveLahgtnaTimbre(
    resolvedGender,
    req.pitch,
    typeof req.speechRate === 'number' && Number.isFinite(req.speechRate)
      ? req.speechRate
      : getStoredVoiceSpeed(),
    req.dialect
  );

  const engine = req.speechEngine || 'lahgtna_omnivoice';
  const useBrowserFirst = engine === 'native_neural';
  const forceDspAcoustic = engine === 'dsp_acoustic';
  const useUnifiedGeminiOrFallback =
    !forceDspAcoustic &&
    !useBrowserFirst &&
    req.preferGeminiNeural !== false;

  const cleanedText = useUnifiedGeminiOrFallback
    ? formatNaturalArabicForTts(req.text, 620)
    : formatReplyForVoiceSpeech(req.text, req.dialect || 'yemeni_balanced', 620);

  return {
    cleanedText,
    resolvedGender,
    timbre,
    resolvedEndpoint: useUnifiedGeminiOrFallback
      ? '/api/ai/tts'
      : '/api/ai/tts/arabic',
    useBrowserFirst,
    forceDspAcoustic,
  };
}

export async function checkAiTtsCapabilities(
  forceRefresh = false
): Promise<AiTtsCapabilities> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedCapabilities &&
    now - cachedCapabilities.checkedAt < 60_000
  ) {
    return cachedCapabilities;
  }
  if (!forceRefresh && capabilitiesInFlight) {
    return capabilitiesInFlight;
  }

  capabilitiesInFlight = (async () => {
    try {
      const headers: Record<string, string> = {};
      const token = getSessionToken();
      if (token) headers.Authorization = `Bearer ${token}`;
      let res = await fetch('/api/ai/status', {
        credentials: 'include',
        headers,
      });
      if (!res.ok) {
        res = await fetch('/api/ai/tts/public/health', {
          credentials: 'include',
        });
      }
      if (!res.ok) {
        return {
          aiConfigured: false,
          ttsModel: 'gemini-3.8-flash-tts',
          arabicFallbackAvailable: true,
          geminiTtsAvailable: false,
          localNeuralTtsAvailable: false,
          checkedAt: Date.now(),
        };
      }
      const data = (await res.json().catch(() => ({}))) as {
        aiConfigured?: boolean;
        ttsModel?: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
        arabicFallbackAvailable?: boolean;
        geminiTtsAvailable?: boolean;
        geminiTtsStatus?: 'ready' | 'cooldown' | 'disabled' | 'unconfigured';
        flashRemainingSec?: number;
        liteRemainingSec?: number;
        serverCacheCount?: number;
        diskVoiceBankClipsCount?: number;
        speechEngine?: string;
        localNeuralTtsAvailable?: boolean;
        localNeuralTtsModel?: string;
        localNeuralTtsLabel?: string;
        localNeuralTtsAutoDownloadEnabled?: boolean;
        azureSpeechAvailable?: boolean;
        azureSpeechVoice?: string;
        azureSpeechLabel?: string;
      };
      const caps: AiTtsCapabilities = {
        aiConfigured: Boolean(data.aiConfigured),
        ttsModel:
          data.ttsModel === 'gemini-3.8-flash-lite-tts'
            ? 'gemini-3.8-flash-lite-tts'
            : 'gemini-3.8-flash-tts',
        arabicFallbackAvailable: data.arabicFallbackAvailable !== false,
        geminiTtsAvailable: Boolean(data.geminiTtsAvailable ?? data.aiConfigured),
        geminiTtsStatus: data.geminiTtsStatus,
        flashRemainingSec:
          typeof data.flashRemainingSec === 'number' ? data.flashRemainingSec : undefined,
        liteRemainingSec:
          typeof data.liteRemainingSec === 'number' ? data.liteRemainingSec : undefined,
        serverCacheCount:
          typeof data.serverCacheCount === 'number' ? data.serverCacheCount : undefined,
        diskVoiceBankClipsCount:
          typeof data.diskVoiceBankClipsCount === 'number'
            ? data.diskVoiceBankClipsCount
            : undefined,
        speechEngine: typeof data.speechEngine === 'string' ? data.speechEngine : undefined,
        localNeuralTtsAvailable: Boolean(data.localNeuralTtsAvailable),
        localNeuralTtsModel:
          typeof data.localNeuralTtsModel === 'string'
            ? data.localNeuralTtsModel
            : undefined,
        localNeuralTtsLabel:
          typeof data.localNeuralTtsLabel === 'string'
            ? data.localNeuralTtsLabel
            : undefined,
        localNeuralTtsAutoDownloadEnabled: Boolean(data.localNeuralTtsAutoDownloadEnabled),
        azureSpeechAvailable: Boolean(data.azureSpeechAvailable),
        azureSpeechVoice:
          typeof data.azureSpeechVoice === 'string' ? data.azureSpeechVoice : undefined,
        azureSpeechLabel:
          typeof data.azureSpeechLabel === 'string' ? data.azureSpeechLabel : undefined,
        checkedAt: Date.now(),
      };
      cachedCapabilities = caps;
      return caps;
    } catch {
      return {
        aiConfigured: false,
        ttsModel: 'gemini-3.8-flash-tts',
        arabicFallbackAvailable: true,
        geminiTtsAvailable: false,
        localNeuralTtsAvailable: false,
        checkedAt: Date.now(),
      };
    } finally {
      capabilitiesInFlight = null;
    }
  })();

  return capabilitiesInFlight;
}

export function detectVoiceBrowserCapabilities(): VoiceBrowserCapabilities {
  if (typeof window === 'undefined') {
    return {
      webAudioSupported: false,
      speechSynthesisSupported: false,
      speechRecognitionSupported: false,
      arabicVoicesCount: 0,
      arabicVoiceNames: [],
    };
  }
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  const webAudioSupported = Boolean(win.AudioContext || win.webkitAudioContext);
  const speechSynthesisSupported = 'speechSynthesis' in window;
  const speechRecognitionSupported = Boolean(
    win.SpeechRecognition || win.webkitSpeechRecognition
  );

  let arVoices: SpeechSynthesisVoice[] = [];
  if (speechSynthesisSupported) {
    try {
      arVoices = window.speechSynthesis
        .getVoices()
        .filter(
          (v) =>
            v.lang.toLowerCase().startsWith('ar') ||
            v.name.toLowerCase().includes('arabic') ||
            v.name.includes('عربي')
        );
    } catch {
      arVoices = [];
    }
  }

  return {
    webAudioSupported,
    speechSynthesisSupported,
    speechRecognitionSupported,
    arabicVoicesCount: arVoices.length,
    arabicVoiceNames: arVoices.slice(0, 8).map((v) => `${v.name} (${v.lang})`),
  };
}

export async function runVoiceLibraryDiagnostics(): Promise<VoiceLibraryDiagnosticReport> {
  const calibration = runLahgtnaVoiceCalibrationAudit();
  const browser = detectVoiceBrowserCapabilities();
  const serverCaps = await checkAiTtsCapabilities(true);

  let serverRoundtripOk = false;
  let serverEngineObserved = '';
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = getSessionToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    let probeRes = await fetch('/api/ai/tts', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({ text: 'مرحباً بك', ttsModel: serverCaps.ttsModel }),
    });
    if (!probeRes.ok) {
      probeRes = await fetch('/api/ai/tts/public', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'مرحباً بك', ttsModel: serverCaps.ttsModel }),
      });
    }
    if (probeRes.ok) {
      const probeJson = (await probeRes.json().catch(() => ({}))) as {
        audioBase64?: string;
        clips?: string[];
        engine?: string;
      };
      const hasAudio =
        (typeof probeJson.audioBase64 === 'string' && probeJson.audioBase64.length > 100) ||
        (Array.isArray(probeJson.clips) && probeJson.clips.length > 0);
      if (hasAudio) {
        serverRoundtripOk = true;
        serverEngineObserved = probeJson.engine || '';
      }
    }
  } catch {
    serverRoundtripOk = false;
  }

  const overallOk =
    calibration.ok &&
    (serverRoundtripOk ||
      serverCaps.localNeuralTtsAvailable ||
      browser.webAudioSupported ||
      browser.speechSynthesisSupported ||
      serverCaps.arabicFallbackAvailable);

  return {
    overallOk,
    calibration,
    browser,
    server: {
      ...serverCaps,
      checkedViaServer: serverRoundtripOk || serverCaps.arabicFallbackAvailable || serverCaps.aiConfigured,
    },
    checkedAt: new Date().toISOString(),
    summaryAr: overallOk
      ? `مسار النطق متاح. إعدادات المعالجة واللهجات (${calibration.presetCount}) لا تعني وجود تسجيلات أو أصوات يمنية مستقلة.${serverCaps.localNeuralTtsAvailable || serverEngineObserved === 'piper_neural_local' ? ' محرك Piper العربي العام مثبت (ليس صوتاً يمنياً مستنسخاً).' : ` ${serverCaps.localNeuralTtsLabel || 'محرك Piper المحلي غير مثبت.'}`}${(serverCaps as any).azureSpeechAvailable ? ' صوت Azure اليمني (ar-YE) متاح.' : (serverCaps.geminiTtsAvailable ? ' Gemini Neural متاح عند ضبط المفتاح.' : '')}`
      : 'لم ينجح اختبار النطق؛ راجع محرك الصوت العربي وإعدادات الخادم.',
  };
}

const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
let sharedUnlockAudioEl: HTMLAudioElement | null = null;
let sharedAudioElBusy = false;
let htmlAudioUnlocked = false;
let globalGestureUnlockerInstalled = false;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockArabicAudioPlayback(): void {
  if (typeof window === 'undefined') return;
  try {
    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
      const silentBuffer = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silentBuffer;
      src.connect(ctx.destination);
      src.start(0);
    }
  } catch {
    // ignore Web Audio unlock errors
  }
  try {
    if (!sharedUnlockAudioEl) {
      sharedUnlockAudioEl = new Audio();
      sharedUnlockAudioEl.preload = 'auto';
    }
    if (!sharedAudioElBusy && !htmlAudioUnlocked) {
      sharedUnlockAudioEl.muted = true;
      sharedUnlockAudioEl.src = SILENT_WAV_DATA_URI;
      const playPromise = sharedUnlockAudioEl.play();
      if (playPromise && typeof playPromise.then === 'function') {
        void playPromise
          .then(() => {
            htmlAudioUnlocked = true;
            if (sharedUnlockAudioEl && !sharedAudioElBusy) {
              sharedUnlockAudioEl.pause();
              sharedUnlockAudioEl.muted = false;
            }
          })
          .catch(() => {
            if (sharedUnlockAudioEl) sharedUnlockAudioEl.muted = false;
          });
      }
    }
  } catch {
    // ignore HTMLAudioElement unlock errors
  }
}

if (typeof window !== 'undefined' && !globalGestureUnlockerInstalled) {
  globalGestureUnlockerInstalled = true;
  const unlockOnce = () => {
    unlockArabicAudioPlayback();
    window.removeEventListener('pointerdown', unlockOnce, true);
    window.removeEventListener('touchstart', unlockOnce, true);
    window.removeEventListener('keydown', unlockOnce, true);
  };
  window.addEventListener('pointerdown', unlockOnce, { capture: true, passive: true });
  window.addEventListener('touchstart', unlockOnce, { capture: true, passive: true });
  window.addEventListener('keydown', unlockOnce, { capture: true, passive: true });
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const clean = base64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  const binary = window.atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function base64ToBlobUrl(base64: string, mimeType: string): {
  url: string;
  revoke: () => void;
} {
  try {
    const bytesBuffer = base64ToArrayBuffer(base64);
    const blob = new Blob([bytesBuffer], { type: mimeType || 'audio/mpeg' });
    const objectUrl = URL.createObjectURL(blob);
    return {
      url: objectUrl,
      revoke: () => URL.revokeObjectURL(objectUrl),
    };
  } catch {
    return {
      url: `data:${mimeType || 'audio/mpeg'};base64,${base64}`,
      revoke: () => {},
    };
  }
}

/**
 * Calibrated Web Audio DSP Engine:
 * Applies pitch-shifting (via source.detune in cents), dual-shelf + presence equalization,
 * and a soft-limiting DynamicsCompressorNode so male & female voices stay clear without clipping.
 */
async function playAudioClipsWithDsp(params: {
  clips: string[];
  playbackRate: number;
  pitch: number;
  gender: VoiceGender;
  detuneCents?: number;
  bassWarmthGainDb?: number;
  lowShelfFreqHz?: number;
  highDampingGainDb?: number;
  presenceGainDb?: number;
  skipPitchDetune?: boolean;
  signal?: AbortSignal;
  onStart?: () => void;
  onEnded?: () => void;
}): Promise<number> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) {
    throw new Error('Web Audio API is not supported in this browser.');
  }
  if (ctx.state === 'suspended') {
    await Promise.race([
      ctx.resume().catch(() => undefined),
      new Promise<void>((r) => window.setTimeout(r, 350)),
    ]);
  }
  if (ctx.state !== 'running') {
    throw new Error('AudioContext is suspended; falling back to HTML audio element.');
  }

  let totalDuration = 0;
  const effectivePitch = Math.min(1.45, Math.max(0.55, params.pitch));
  const detuneCents = params.skipPitchDetune
    ? 0
    : typeof params.detuneCents === 'number'
      ? params.detuneCents
      : Math.round(1200 * Math.log2(effectivePitch));
  const isMale = params.gender === 'male' || effectivePitch < 0.95;

  const lowShelfFreq = params.lowShelfFreqHz ?? (isMale ? 165 : 220);
  const lowShelfGain = params.skipPitchDetune
    ? 1.5
    : params.bassWarmthGainDb ?? (isMale ? 5.5 : 1.8);
  const highShelfDamping = params.skipPitchDetune
    ? -1.5
    : params.highDampingGainDb ?? -3.2;
  const presenceGain = params.presenceGainDb ?? (isMale ? 1.7 : 2.1);

  const decodedBuffers = await Promise.all(
    params.clips.map(async (clip) => {
      if (params.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const rawBuf = base64ToArrayBuffer(clip);
      return ctx.decodeAudioData(rawBuf.slice(0));
    })
  );

  for (let i = 0; i < decodedBuffers.length; i += 1) {
    if (params.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const audioBuffer = decodedBuffers[i];

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;

      if (detuneCents !== 0) {
        try {
          if (typeof source.detune !== 'undefined') {
            source.detune.value = detuneCents;
          }
        } catch {
          // Some Safari/WebView builds reject AudioParam.detune
        }
      }
      const effectiveRate = Math.min(1.35, Math.max(0.7, params.playbackRate || 1.0));
      source.playbackRate.value = effectiveRate;

      const lowShelf = ctx.createBiquadFilter();
      lowShelf.type = 'lowshelf';
      lowShelf.frequency.value = lowShelfFreq;
      lowShelf.gain.value = lowShelfGain;

      const presence = ctx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 1850;
      presence.Q.value = 1.1;
      presence.gain.value = presenceGain;

      const highShelf = ctx.createBiquadFilter();
      highShelf.type = 'highshelf';
      highShelf.frequency.value = 3800;
      highShelf.gain.value = highShelfDamping;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 3.2;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.16;

      // Single clean DSP chain -> destination (fixes legacy double-connect clipping bug)
      source.connect(lowShelf);
      lowShelf.connect(presence);
      presence.connect(highShelf);
      highShelf.connect(compressor);
      compressor.connect(ctx.destination);

      let watchdogTimer: number | null = null;
      const cleanup = () => {
        if (watchdogTimer !== null) {
          window.clearTimeout(watchdogTimer);
          watchdogTimer = null;
        }
        try {
          source.stop();
          source.disconnect();
          lowShelf.disconnect();
          presence.disconnect();
          highShelf.disconnect();
          compressor.disconnect();
        } catch {
          // ignore
        }
      };

      const finishOk = () => {
        if (settled) return;
        settled = true;
        totalDuration += audioBuffer.duration / effectiveRate;
        resolve();
      };

      const finishErr = (err: unknown) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };

      const onAbort = () => {
        cleanup();
        finishErr(new DOMException('Aborted', 'AbortError'));
      };

      source.onended = () => {
        cleanup();
        finishOk();
      };

      params.signal?.addEventListener('abort', onAbort, { once: true });

      const expectedMs = Math.max(
        3500,
        Math.round(((audioBuffer.duration || 3) / effectiveRate) * 1000) + 2500
      );
      watchdogTimer = window.setTimeout(() => {
        cleanup();
        finishOk();
      }, expectedMs);

      try {
        source.start(0);
        if (i === 0) params.onStart?.();
      } catch (err) {
        finishErr(err);
      }
    });
  }

  params.onEnded?.();
  return totalDuration;
}

/**
 * Transparent flat Web Audio playback for pristine Gemini 3.8 Neural WAV audio.
 * Zero EQ filters, zero compression, zero pitch detune — used only if HTMLAudioElement is blocked.
 */
async function playNeutralWavFallback(params: {
  clips: string[];
  playbackRate: number;
  signal?: AbortSignal;
  onStart?: () => void;
  onEnded?: () => void;
}): Promise<number> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) {
    throw new Error('Web Audio API is not supported in this browser.');
  }
  if (ctx.state === 'suspended') {
    await Promise.race([
      ctx.resume().catch(() => undefined),
      new Promise<void>((r) => window.setTimeout(r, 350)),
    ]);
  }
  if (ctx.state !== 'running') {
    throw new Error('AudioContext is suspended.');
  }

  let totalDuration = 0;
  // Keep neural WAV at natural 1.0x pitch/speed unless user clearly sped up/slowed down
  const effectiveRate =
    Math.abs((params.playbackRate || 1.0) - 1.0) < 0.05
      ? 1.0
      : Math.min(1.12, Math.max(0.92, params.playbackRate));

  const decodedBuffers = await Promise.all(
    params.clips.map(async (clip) => {
      if (params.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const rawBuf = base64ToArrayBuffer(clip);
      return ctx.decodeAudioData(rawBuf.slice(0));
    })
  );

  for (let i = 0; i < decodedBuffers.length; i += 1) {
    if (params.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const audioBuffer = decodedBuffers[i];
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.playbackRate.value = effectiveRate;
      source.connect(ctx.destination);

      let watchdogTimer: number | null = null;
      const cleanup = () => {
        if (watchdogTimer !== null) {
          window.clearTimeout(watchdogTimer);
          watchdogTimer = null;
        }
        try {
          source.stop();
          source.disconnect();
        } catch {
          // ignore
        }
      };
      const finishOk = () => {
        if (settled) return;
        settled = true;
        totalDuration += audioBuffer.duration / effectiveRate;
        resolve();
      };
      const onAbort = () => {
        cleanup();
        if (!settled) {
          settled = true;
          reject(new DOMException('Aborted', 'AbortError'));
        }
      };
      source.onended = () => {
        cleanup();
        finishOk();
      };
      params.signal?.addEventListener('abort', onAbort, { once: true });
      const expectedMs = Math.max(
        3500,
        Math.round(((audioBuffer.duration || 3) / effectiveRate) * 1000) + 2500
      );
      watchdogTimer = window.setTimeout(() => {
        cleanup();
        finishOk();
      }, expectedMs);
      try {
        source.start(0);
        if (i === 0) params.onStart?.();
      } catch (err) {
        cleanup();
        if (!settled) {
          settled = true;
          reject(err);
        }
      }
    });
  }

  params.onEnded?.();
  return totalDuration;
}

function resolveNeuralPlaybackRate(rate?: number): number {
  const safe = typeof rate === 'number' && Number.isFinite(rate) ? rate : 1.0;
  // Snap near-1.0 speeds to exact 1.0 so Gemini Neural WAV plays with zero resampling artifacts
  if (Math.abs(safe - 1.0) < 0.05) return 1.0;
  return Math.min(1.15, Math.max(0.9, safe));
}

/**
 * Fallback audio element player when Web Audio DSP cannot decode or AudioContext stays suspended.
 * Reuses the pre-unlocked shared HTMLAudioElement when idle so Chrome/Safari iFrame playback works after async fetches.
 */
async function playAudioClipsFallback(params: {
  clips: string[];
  mimeType: string;
  playbackRate: number;
  signal?: AbortSignal;
  onStart?: () => void;
  onAudioElement?: (audio: HTMLAudioElement | null) => void;
}): Promise<number> {
  let totalDuration = 0;

  for (let i = 0; i < params.clips.length; i += 1) {
    if (params.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const { url, revoke } = base64ToBlobUrl(params.clips[i], params.mimeType);
    const useShared = Boolean(sharedUnlockAudioEl && !sharedAudioElBusy);
    const audio = useShared && sharedUnlockAudioEl ? sharedUnlockAudioEl : new Audio();
    if (useShared) sharedAudioElBusy = true;
    audio.muted = false;
    audio.src = url;
    audio.preload = 'auto';
    audio.preservesPitch = true;
    audio.playbackRate = Math.min(1.3, Math.max(0.75, params.playbackRate || 1.0));
    params.onAudioElement?.(audio);

    try {
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const finishOk = () => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve();
        };
        const finishErr = (err: unknown) => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(err);
        };
        const onAbort = () => {
          try {
            audio.pause();
            audio.removeAttribute('src');
            audio.load();
          } catch {
            // ignore
          }
          finishErr(new DOMException('Aborted', 'AbortError'));
        };
        const onEnded = () => {
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            totalDuration += audio.duration;
          }
          finishOk();
        };
        const onError = () => {
          finishErr(new Error('تعذر تشغيل مقطع الصوت في المتصفح.'));
        };
        const onPlay = () => {
          if (i === 0) params.onStart?.();
        };
        const cleanup = () => {
          audio.removeEventListener('ended', onEnded);
          audio.removeEventListener('error', onError);
          audio.removeEventListener('play', onPlay);
          params.signal?.removeEventListener('abort', onAbort);
        };

        audio.addEventListener('ended', onEnded);
        audio.addEventListener('error', onError);
        audio.addEventListener('play', onPlay);
        params.signal?.addEventListener('abort', onAbort);

        audio.load();
        audio.play().catch(finishErr);
      });
    } finally {
      if (useShared) sharedAudioElBusy = false;
      if (params.onAudioElement) {
        params.onAudioElement(null);
      }
      revoke();
    }
  }

  return totalDuration;
}

export function selectBestArabicVoice<T extends { name: string; lang: string }>(
  voices: T[],
  gender: VoiceGender
): T | null {
  if (voices.length === 0) return null;
  const preferredNames =
    gender === 'male'
      ? ['male', 'masculine', 'kareem', 'hamed', 'naayf', 'shakir', 'maged', 'tarik']
      : ['female', 'feminine', 'hoda', 'laila', 'mariam', 'zariyah', 'salma'];
  const score = (voice: T) => {
    const lang = voice.lang.toLowerCase().replace('_', '-');
    const name = voice.name.toLowerCase();
    const localeScore = lang.startsWith('ar-ye')
      ? 10
      : lang.startsWith('ar-sa') || lang.startsWith('ar-jo')
        ? 6
        : lang.startsWith('ar-eg') || lang.startsWith('ar-ae')
          ? 4
          : lang.startsWith('ar')
            ? 2
            : 0;
    const genderScore = preferredNames.some((word) => name.includes(word)) ? 3 : 0;
    return localeScore + genderScore;
  };
  return voices.reduce((best, voice) => (score(voice) > score(best) ? voice : best));
}

async function resolveBrowserArabicVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const filterArabic = (list: SpeechSynthesisVoice[]) =>
    list.filter(
      (v) =>
        v.lang.toLowerCase().startsWith('ar') ||
        v.name.toLowerCase().includes('arabic') ||
        v.name.includes('عربي')
    );

  const immediate = filterArabic(window.speechSynthesis.getVoices());
  if (immediate.length > 0) return immediate;

  return await new Promise<SpeechSynthesisVoice[]>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener?.('voiceschanged', finish);
      resolve(filterArabic(window.speechSynthesis.getVoices()));
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', finish);
    // Android/WebView often loads voice metadata asynchronously; 350 ms was too short.
    window.setTimeout(finish, 1500);
  });
}

/**
 * Rich Browser Arabic Speech Synthesis with async voice loading, GC-pinning,
 * Gender Selection & Pitch/Rate modulation
 */
async function tryBrowserArabicSpeech(params: {
  text: string;
  rate: number;
  pitch: number;
  gender: VoiceGender;
  signal?: AbortSignal;
  onStart?: () => void;
  onEnded?: () => void;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  const arVoices = await resolveBrowserArabicVoices();
  if (arVoices.length === 0) {
    return false;
  }

  const matchedVoice = selectBestArabicVoice(arVoices, params.gender);
  if (!matchedVoice) return false;

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(params.text.slice(0, 480));
    activeBrowserUtterance = utterance;
    utterance.lang = matchedVoice.lang || 'ar-SA';
    utterance.voice = matchedVoice;
    utterance.pitch = Math.min(1.4, Math.max(0.55, params.pitch));
    utterance.rate = Math.min(1.3, Math.max(0.7, params.rate || 1.0));

    utterance.onstart = () => params.onStart?.();
    utterance.onend = () => {
      if (activeBrowserUtterance === utterance) activeBrowserUtterance = null;
      params.onEnded?.();
    };
    utterance.onerror = () => {
      if (activeBrowserUtterance === utterance) activeBrowserUtterance = null;
      params.onEnded?.();
    };
    params.signal?.addEventListener(
      'abort',
      () => {
        if (activeBrowserUtterance === utterance) activeBrowserUtterance = null;
        window.speechSynthesis.cancel();
      },
      { once: true }
    );
    window.speechSynthesis.speak(utterance);
    window.speechSynthesis.resume?.();
    return true;
  } catch {
    activeBrowserUtterance = null;
    return false;
  }
}

export async function playArabicSpeech(
  req: ArabicSpeechRequest
): Promise<ArabicSpeechResult> {
  // Synchronously unlock Web Audio & HTMLAudioElement inside caller gesture stack BEFORE any await
  unlockArabicAudioPlayback();

  const rawText = req.text.trim().slice(0, 650);
  if (rawText.length < 2) {
    throw new Error('النص قصير جداً للنطق الصوتي.');
  }

  const plan = planVoicePlaybackPipeline(req);
  const { cleanedText, resolvedGender, timbre, resolvedEndpoint, useBrowserFirst } = plan;

  if (useBrowserFirst) {
    const browserSpoke = await tryBrowserArabicSpeech({
      text: cleanedText,
      rate: timbre.speechRate,
      pitch: timbre.pitch,
      gender: resolvedGender,
      signal: req.signal,
      onStart: () => req.onStart?.('browser_speech'),
      onEnded: req.onEnded,
    });
    if (browserSpoke) {
      return {
        engine: 'browser_speech',
        clipsCount: 1,
        durationSeconds: 0,
      };
    }
  }

  const engineMode = req.speechEngine || 'lahgtna_omnivoice';
  const preferGemFlag = req.preferGeminiNeural === false ? 'nogem' : 'gem';
  const engineOrderKey = Array.isArray(req.speechEngineOrder) ? req.speechEngineOrder.join('-') : 'def';
  const cacheKey = `tts_v7_ar_${cleanedText}_${req.voiceName || 'Charon'}_${req.dialect || 'yemeni_balanced'}_${req.section || 'default'}_${resolvedGender}_${engineMode}_${engineOrderKey}_${preferGemFlag}_${req.ttsModel || 'gemini-3.8-flash-tts'}_${timbre.speechRate}`;
  const cachedEntry = req.bypassCache ? null : getLocalCachedAudioEntry(cacheKey);
  const localClips = cachedEntry?.base64 ? [cachedEntry.base64] : [];

  if (localClips.length > 0 && cachedEntry) {
    const cachedIsGemini = cachedEntry.engine === 'gemini_neural';
    const cachedIsAzure = cachedEntry.engine === 'azure_ye_neural';
    const cachedIsLocalPiper =
      cachedEntry.engine === 'piper_neural_local' ||
      (cachedEntry.engine === 'sovereign_yemeni_tts' && cachedEntry.mimeType === 'audio/wav');
    const startedEngine: ArabicSpeechResult['engine'] = cachedIsAzure
      ? 'azure_ye_neural'
      : cachedIsGemini
        ? 'gemini_neural'
        : cachedIsLocalPiper
          ? 'piper_neural_local'
          : plan.forceDspAcoustic
            ? 'dsp_acoustic'
            : 'lahgtna_omnivoice';
    const cachedPlaybackRate =
      cachedIsAzure || cachedIsLocalPiper
        ? 1.0
        : cachedIsGemini
          ? resolveNeuralPlaybackRate(timbre.speechRate)
          : timbre.speechRate;
    try {
      if (cachedIsAzure || cachedIsGemini || cachedIsLocalPiper || !plan.forceDspAcoustic) {
        // Play cached studio WAV or fallback MP3 directly via native <audio> without harsh EQ/compressor coloration
        const cleanEngine: ArabicSpeechResult['engine'] = cachedIsAzure
          ? 'azure_ye_neural'
          : cachedIsGemini
            ? 'gemini_neural'
            : cachedIsLocalPiper
              ? 'piper_neural_local'
              : 'arabic_cloud_tts';
        const durationSeconds = await playAudioClipsFallback({
          clips: localClips,
          mimeType:
            cachedEntry.mimeType ||
            (cachedIsAzure || cachedIsGemini || cachedIsLocalPiper ? 'audio/wav' : 'audio/mpeg'),
          playbackRate: cachedPlaybackRate,
          signal: req.signal,
          onStart: () => req.onStart?.(cleanEngine),
          onAudioElement: req.onAudioElement,
        });
        req.onEnded?.();
        return {
          engine: cleanEngine,
          clipsCount: 1,
          durationSeconds,
          cached: true,
          latencyMs: 0,
        };
      }
      const durationSeconds = await playAudioClipsWithDsp({
        clips: localClips,
        playbackRate: cachedPlaybackRate,
        pitch: timbre.pitch,
        gender: resolvedGender,
        detuneCents: timbre.detuneCents,
        bassWarmthGainDb: timbre.bassWarmthGainDb,
        lowShelfFreqHz: timbre.lowShelfFreqHz,
        highDampingGainDb: timbre.highDampingGainDb,
        presenceGainDb: timbre.presenceGainDb,
        skipPitchDetune: false,
        signal: req.signal,
        onStart: () => req.onStart?.(startedEngine),
        onEnded: req.onEnded,
      });
      return {
        engine: startedEngine,
        clipsCount: 1,
        durationSeconds,
      };
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') throw err;
      try {
        if (cachedIsGemini || (!plan.forceDspAcoustic && !cachedIsLocalPiper)) {
          const cleanEngine: ArabicSpeechResult['engine'] = cachedIsGemini
            ? 'gemini_neural'
            : 'arabic_cloud_tts';
          const durationSeconds = await playNeutralWavFallback({
            clips: localClips,
            playbackRate: cachedPlaybackRate,
            signal: req.signal,
            onStart: () => req.onStart?.(cleanEngine),
            onEnded: req.onEnded,
          });
          return {
            engine: cleanEngine,
            clipsCount: 1,
            durationSeconds,
          };
        }
        const fbEngine: ArabicSpeechResult['engine'] = cachedIsLocalPiper
          ? 'piper_neural_local'
          : 'arabic_cloud_tts';
        const durationSeconds = await playAudioClipsFallback({
          clips: localClips,
          mimeType:
            cachedEntry.mimeType || (cachedIsLocalPiper ? 'audio/wav' : 'audio/mpeg'),
          playbackRate: cachedPlaybackRate,
          signal: req.signal,
          onStart: () => req.onStart?.(fbEngine),
          onAudioElement: req.onAudioElement,
        });
        req.onEnded?.();
        return {
          engine: fbEngine,
          clipsCount: 1,
          durationSeconds,
        };
      } catch (fbErr) {
        if ((fbErr as { name?: string })?.name === 'AbortError') throw fbErr;
        // Fall through to network fetch if both players fail on cached entry
      }
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = getSessionToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  type TtsJsonPayload = {
    audioBase64?: string;
    clips?: string[];
    mimeType?: string;
    engine?: string;
    ttsModel?: string;
    cached?: boolean;
    fallbackReason?: string;
    localNeural?: boolean;
    error?: string;
  };

  try {
    const requestTts = async (
      endpoint: string,
      maxChars?: number
    ): Promise<{ ok: boolean; status: number; data: TtsJsonPayload; clips: string[] }> => {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          credentials: 'include',
          headers,
          signal: req.signal,
          body: JSON.stringify({
            text: maxChars ? cleanedText.slice(0, maxChars) : cleanedText,
            personaId: req.personaId,
            voiceName: req.voiceName,
            dialect: req.dialect,
            stylePrompt: req.stylePrompt,
            section: req.section,
            ttsModel: req.ttsModel || 'gemini-3.8-flash-tts',
            speechRate: timbre.speechRate,
            speechEngine: req.speechEngine,
            speechEngineOrder: req.speechEngineOrder,
            bypassCache: Boolean(req.bypassCache),
            ...(typeof req.preferGeminiNeural === 'boolean'
              ? { preferGeminiNeural: req.preferGeminiNeural }
              : {}),
          }),
        });
        const data = (await res.json().catch(() => ({}))) as TtsJsonPayload;
        const clips =
          Array.isArray(data.clips) && data.clips.length > 0
            ? data.clips
            : data.audioBase64
              ? [data.audioBase64]
              : [];
        return { ok: res.ok && clips.length > 0, status: res.status, data, clips };
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') throw err;
        return { ok: false, status: 0, data: {}, clips: [] };
      }
    };

    const reqStartedAt = performance.now();
    let result = req.publicFallbackOnly
      ? await requestTts('/api/ai/tts/public', 240)
      : await requestTts(resolvedEndpoint);

    // Multi-tier failover for all users: /api/ai/tts -> /api/ai/tts/arabic -> /api/ai/tts/public
    if (!result.ok && !req.publicFallbackOnly) {
      if (
        resolvedEndpoint === '/api/ai/tts' &&
        result.status !== 401 &&
        result.status !== 403
      ) {
        result = await requestTts('/api/ai/tts/arabic');
      }
      if (!result.ok) {
        result = await requestTts('/api/ai/tts/public', 240);
      }
    }
    const fetchLatencyMs = Math.round(performance.now() - reqStartedAt);

    if (result.ok && result.clips.length > 0) {
      const { data, clips } = result;
      const isGeminiNeuralAudio = data.engine === 'gemini_neural';
      const isAzureYeNeural = data.engine === 'azure_ye_neural';
      const isLocalPiperNeural =
        data.engine === 'piper_neural_local' || Boolean(data.localNeural);
      if (clips.length === 1) {
        setLocalCachedAudio(cacheKey, clips[0], {
          engine: data.engine || 'sovereign_yemeni_tts',
          mimeType:
            data.mimeType ||
            (isAzureYeNeural || isGeminiNeuralAudio || isLocalPiperNeural
              ? 'audio/wav'
              : 'audio/mpeg'),
        });
      }
      const livePlaybackRate =
        isAzureYeNeural || isLocalPiperNeural
          ? 1.0
          : isGeminiNeuralAudio
            ? resolveNeuralPlaybackRate(timbre.speechRate)
            : timbre.speechRate;
      if (isAzureYeNeural || isGeminiNeuralAudio || isLocalPiperNeural || !plan.forceDspAcoustic) {
        // Play studio WAV or cloud fallback MP3 directly via native <audio> without harsh detune/EQ distortion
        const cleanEngine: ArabicSpeechResult['engine'] = isAzureYeNeural
          ? 'azure_ye_neural'
          : isGeminiNeuralAudio
            ? 'gemini_neural'
            : isLocalPiperNeural
              ? 'piper_neural_local'
              : 'arabic_cloud_tts';
        try {
          const durationSeconds = await playAudioClipsFallback({
            clips,
            mimeType:
              data.mimeType ||
              (isAzureYeNeural || isGeminiNeuralAudio || isLocalPiperNeural
                ? 'audio/wav'
                : 'audio/mpeg'),
            playbackRate: livePlaybackRate,
            signal: req.signal,
            onStart: () => req.onStart?.(cleanEngine),
            onAudioElement: req.onAudioElement,
          });
          req.onEnded?.();
          return {
            engine: cleanEngine,
            clipsCount: clips.length,
            durationSeconds,
            ttsModel: data.ttsModel,
            cached: Boolean(data.cached),
            fallbackReason: data.fallbackReason,
            latencyMs: fetchLatencyMs,
          };
        } catch (elErr) {
          if ((elErr as { name?: string })?.name === 'AbortError') throw elErr;
          const durationSeconds = await playNeutralWavFallback({
            clips,
            playbackRate: livePlaybackRate,
            signal: req.signal,
            onStart: () => req.onStart?.(cleanEngine),
            onEnded: req.onEnded,
          });
          return {
            engine: cleanEngine,
            clipsCount: clips.length,
            durationSeconds,
            ttsModel: data.ttsModel,
            cached: Boolean(data.cached),
            fallbackReason: data.fallbackReason,
            latencyMs: fetchLatencyMs,
          };
        }
      }
      try {
        const startedEngine: ArabicSpeechResult['engine'] = isLocalPiperNeural
          ? 'piper_neural_local'
          : plan.forceDspAcoustic
            ? 'dsp_acoustic'
            : 'lahgtna_omnivoice';

        const durationSeconds = await playAudioClipsWithDsp({
          clips,
          playbackRate: livePlaybackRate,
          pitch: timbre.pitch,
          gender: resolvedGender,
          detuneCents: timbre.detuneCents,
          bassWarmthGainDb: timbre.bassWarmthGainDb,
          lowShelfFreqHz: timbre.lowShelfFreqHz,
          highDampingGainDb: timbre.highDampingGainDb,
          presenceGainDb: timbre.presenceGainDb,
          skipPitchDetune: false,
          signal: req.signal,
          onStart: () => req.onStart?.(startedEngine),
          onEnded: req.onEnded,
        });
        return {
          engine: startedEngine,
          clipsCount: clips.length,
          durationSeconds,
        };
      } catch (dspErr) {
        if ((dspErr as { name?: string })?.name === 'AbortError') throw dspErr;
        const fallbackEngine: ArabicSpeechResult['engine'] = isLocalPiperNeural
          ? 'piper_neural_local'
          : 'arabic_cloud_tts';
        const durationSeconds = await playAudioClipsFallback({
          clips,
          mimeType:
            data.mimeType || (isLocalPiperNeural ? 'audio/wav' : 'audio/mpeg'),
          playbackRate: livePlaybackRate,
          signal: req.signal,
          onStart: () => req.onStart?.(fallbackEngine),
          onAudioElement: req.onAudioElement,
        });
        req.onEnded?.();
        return {
          engine: fallbackEngine,
          clipsCount: clips.length,
          durationSeconds,
        };
      }
    }
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') throw err;
  }

  const browserSpoke = await tryBrowserArabicSpeech({
    text: cleanedText,
    rate: timbre.speechRate,
    pitch: timbre.pitch,
    gender: resolvedGender,
    signal: req.signal,
    onStart: () => req.onStart?.('browser_speech'),
    onEnded: req.onEnded,
  });
  if (browserSpoke) {
    return {
      engine: 'browser_speech',
      clipsCount: 1,
      durationSeconds: 0,
    };
  }

  req.onEnded?.();
  throw new Error('تعذر تشغيل الصوت العربي على هذا المتصفح.');
}

export const speakArabicText = playArabicSpeech;
