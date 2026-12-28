import type {
  GeminiPrebuiltVoiceName,
  VoiceGender,
  VoiceSpeechEngine,
  YemeniDialectRegion,
} from '../types/platform';
import { getAuthSessionToken } from '../services/localAppStorage';
import {
  formatReplyForVoiceSpeech,
  runLahgtnaVoiceCalibrationAudit,
  resolveLahgtnaTimbre,
  type VoiceCalibrationAuditResult,
} from '../lib/ai/lahgtnaOmniVoiceCore';
import { getLocalCachedAudioEntry, setLocalCachedAudio } from './localAudioCache';

export interface AiTtsCapabilities {
  aiConfigured: boolean;
  ttsModel: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
  arabicFallbackAvailable: boolean;
  geminiTtsAvailable?: boolean;
  localNeuralTtsAvailable?: boolean;
  localNeuralTtsModel?: string;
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
  speechEngine?: VoiceSpeechEngine; // 'lahgtna_omnivoice' | 'auto_hybrid' | 'native_neural' | 'dsp_acoustic'
  preferGeminiNeural?: boolean;
  publicFallbackOnly?: boolean;
  signal?: AbortSignal;
  onStart?: (
    engine:
      | 'lahgtna_omnivoice'
      | 'gemini_neural'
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
    | 'piper_neural_local'
    | 'arabic_cloud_tts'
    | 'browser_speech'
    | 'dsp_acoustic';
  clipsCount: number;
  durationSeconds: number;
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
  if (typeof window === 'undefined') return 1.0;
  try {
    const raw = window.localStorage.getItem('kanz_voice_speed_pref');
    if (raw) {
      const val = parseFloat(raw);
      if (Number.isFinite(val) && val >= 0.65 && val <= 1.4) {
        return Number(val.toFixed(2));
      }
    }
  } catch {
    // ignore
  }
  return 1.0;
}

export function setStoredVoiceSpeed(speed: number): void {
  if (typeof window === 'undefined') return;
  try {
    const safe = Math.min(1.4, Math.max(0.65, Number(speed.toFixed(2))));
    window.localStorage.setItem('kanz_voice_speed_pref', safe.toString());
  } catch {
    // ignore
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

  const cleanedText = formatReplyForVoiceSpeech(
    req.text,
    req.dialect || 'yemeni_balanced',
    620
  );

  const engine = req.speechEngine || 'lahgtna_omnivoice';
  const useBrowserFirst = engine === 'native_neural';
  const forceDspAcoustic = engine === 'dsp_acoustic';
  const useUnifiedGeminiOrFallback =
    !forceDspAcoustic &&
    !useBrowserFirst &&
    req.preferGeminiNeural !== false;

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
        localNeuralTtsAvailable?: boolean;
        localNeuralTtsModel?: string;
      };
      const caps: AiTtsCapabilities = {
        aiConfigured: Boolean(data.aiConfigured),
        ttsModel:
          data.ttsModel === 'gemini-3.8-flash-lite-tts'
            ? 'gemini-3.8-flash-lite-tts'
            : 'gemini-3.8-flash-tts',
        arabicFallbackAvailable: data.arabicFallbackAvailable !== false,
        geminiTtsAvailable: Boolean(data.geminiTtsAvailable ?? data.aiConfigured),
        localNeuralTtsAvailable: Boolean(data.localNeuralTtsAvailable),
        localNeuralTtsModel:
          typeof data.localNeuralTtsModel === 'string'
            ? data.localNeuralTtsModel
            : undefined,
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
      ? `المكتبات الصوتية تعمل بنجاح (${calibration.presetCount} قوالب لهجة · معالج DSP جاهز${serverCaps.localNeuralTtsAvailable || serverEngineObserved === 'piper_neural_local' ? ' · مكتبة Piper العصبية المحلية مجانية دائماً وتستجيب فعلياً' : ''}${serverCaps.geminiTtsAvailable ? ' + Gemini Neural' : ''}).`
      : 'يرجى مراجعة إعدادات الصوت في المتصفح أو الخادم.',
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

function resolveSynthesizedEngine(
  engine?: string,
  localNeural?: boolean,
  mimeType?: string
): ArabicSpeechResult['engine'] {
  if (engine === 'gemini_neural') return 'gemini_neural';
  if (
    engine === 'piper_neural_local' ||
    localNeural ||
    (engine === 'sovereign_yemeni_tts' && mimeType === 'audio/wav')
  ) {
    return 'piper_neural_local';
  }
  if (engine === 'dsp_acoustic' || engine === 'lahgtna_omnivoice') return engine;
  return 'arabic_cloud_tts';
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
    const pitchPreservingAudio = audio as unknown as {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    if ('preservesPitch' in pitchPreservingAudio) {
      pitchPreservingAudio.preservesPitch = true;
      audio.playbackRate = Math.min(1.3, Math.max(0.75, params.playbackRate || 1.0));
    } else if ('webkitPreservesPitch' in pitchPreservingAudio) {
      pitchPreservingAudio.webkitPreservesPitch = true;
      audio.playbackRate = Math.min(1.3, Math.max(0.75, params.playbackRate || 1.0));
    } else {
      audio.playbackRate = 1.0;
    }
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
    window.setTimeout(finish, 350);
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

  const isMale = params.gender === 'male';
  const maleKeywords = ['naayf', 'shakir', 'maged', 'tarik', 'hamed', 'male', 'ar-ye', 'ar-sa'];
  const femaleKeywords = ['hoda', 'laila', 'mariam', 'zariyah', 'salma', 'female', 'ar-xa'];

  let matchedVoice = arVoices.find((v) => {
    const nameLower = v.name.toLowerCase();
    if (isMale) {
      return maleKeywords.some((kw) => nameLower.includes(kw));
    }
    return femaleKeywords.some((kw) => nameLower.includes(kw));
  });

  if (!matchedVoice) {
    matchedVoice = arVoices[0];
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(params.text.slice(0, 480));
    activeBrowserUtterance = utterance;
    utterance.lang = matchedVoice.lang || 'ar-SA';
    utterance.voice = matchedVoice;
    utterance.pitch = Math.min(1.4, Math.max(0.55, params.pitch));
    utterance.rate = Math.min(1.3, Math.max(0.7, params.rate || 1.0));

    return await new Promise<boolean>((resolve) => {
      let settled = false;
      let watchdog: number | null = null;
      const finish = (spoke: boolean) => {
        if (settled) return;
        settled = true;
        if (watchdog !== null) window.clearTimeout(watchdog);
        params.signal?.removeEventListener('abort', onAbort);
        if (activeBrowserUtterance === utterance) activeBrowserUtterance = null;
        params.onEnded?.();
        resolve(spoke);
      };
      const onAbort = () => {
        window.speechSynthesis.cancel();
        finish(false);
      };

      utterance.onstart = () => params.onStart?.();
      utterance.onend = () => finish(true);
      utterance.onerror = () => finish(false);
      params.signal?.addEventListener('abort', onAbort, { once: true });
      watchdog = window.setTimeout(() => {
        window.speechSynthesis.cancel();
        finish(false);
      }, 90_000);
      window.speechSynthesis.speak(utterance);
      window.speechSynthesis.resume?.();
    });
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
  const cacheKey = `tts_v4_ar_${cleanedText}_${req.voiceName || 'Charon'}_${req.dialect || 'yemeni_balanced'}_${resolvedGender}_${engineMode}_${req.ttsModel || 'gemini-3.8-flash-tts'}_${timbre.speechRate}`;
  const cachedEntry = getLocalCachedAudioEntry(cacheKey);
  const localClips = cachedEntry?.base64 ? [cachedEntry.base64] : [];

  if (localClips.length > 0 && cachedEntry) {
    const cachedEngine = resolveSynthesizedEngine(
      cachedEntry.engine,
      undefined,
      cachedEntry.mimeType
    );
    const cachedPlaybackRate =
      cachedEngine === 'piper_neural_local' ? 1.0 : timbre.speechRate;
    if (plan.forceDspAcoustic) {
      try {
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
          signal: req.signal,
          onStart: () => req.onStart?.('dsp_acoustic'),
          onEnded: req.onEnded,
        });
        return { engine: 'dsp_acoustic', clipsCount: 1, durationSeconds };
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') throw err;
      }
    }
    try {
      const durationSeconds = await playAudioClipsFallback({
        clips: localClips,
        mimeType: cachedEntry.mimeType || 'audio/mpeg',
        playbackRate: cachedPlaybackRate,
        signal: req.signal,
        onStart: () => req.onStart?.(cachedEngine),
        onAudioElement: req.onAudioElement,
      });
      req.onEnded?.();
      return { engine: cachedEngine, clipsCount: 1, durationSeconds };
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') throw err;
      // Fall through to network fetch if cached audio cannot be played.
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
            ttsModel: req.ttsModel || 'gemini-3.8-flash-tts',
            speechRate: timbre.speechRate,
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

    if (result.ok && result.clips.length > 0) {
      const { data, clips } = result;
      const isGeminiNeuralAudio = data.engine === 'gemini_neural';
      const isLocalPiperNeural =
        data.engine === 'piper_neural_local' || Boolean(data.localNeural);
      const synthesizedEngine = resolveSynthesizedEngine(
        data.engine,
        isLocalPiperNeural,
        data.mimeType
      );
      if (clips.length === 1) {
        setLocalCachedAudio(cacheKey, clips[0], {
          engine: data.engine || synthesizedEngine,
          mimeType:
            data.mimeType ||
            (isGeminiNeuralAudio || isLocalPiperNeural ? 'audio/wav' : 'audio/mpeg'),
        });
      }
      const livePlaybackRate = isLocalPiperNeural ? 1.0 : timbre.speechRate;
      if (plan.forceDspAcoustic) {
        try {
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
            signal: req.signal,
            onStart: () => req.onStart?.('dsp_acoustic'),
            onEnded: req.onEnded,
          });
          return { engine: 'dsp_acoustic', clipsCount: clips.length, durationSeconds };
        } catch (dspErr) {
          if ((dspErr as { name?: string })?.name === 'AbortError') throw dspErr;
        }
      }
      const durationSeconds = await playAudioClipsFallback({
        clips,
        mimeType:
          data.mimeType ||
          (isGeminiNeuralAudio || isLocalPiperNeural ? 'audio/wav' : 'audio/mpeg'),
        playbackRate: livePlaybackRate,
        signal: req.signal,
        onStart: () => req.onStart?.(synthesizedEngine),
        onAudioElement: req.onAudioElement,
      });
      req.onEnded?.();
      return { engine: synthesizedEngine, clipsCount: clips.length, durationSeconds };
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
