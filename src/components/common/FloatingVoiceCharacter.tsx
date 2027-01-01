import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Character3DStage } from './Character3DStage';
import { useLiveCharacter } from '../../contexts/LiveCharacterContext';
import {
  invokeInterfaceAiAssistant,
  mapScreenToAiInterfaceDomain,
} from '../../lib/ai/privateModelCore';
import {
  getStoredVoiceSpeed,
  playArabicSpeech,
  setStoredVoiceSpeed,
  unlockArabicAudioPlayback,
} from '../../utils/arabicSpeechPlayer';
import {
  buildFallbackCoBrowseReply,
  buildLiveGreetingContext,
  matchVoiceTaskCommand,
} from '../../utils/liveCharacterActions';
import {
  CHARACTER_DIALOGUE_EVENT,
  type CharacterMoodState,
  type CharacterSectionKey,
  getMoodLabelAr,
  resolveCharacterVoiceProfile,
} from '../../utils/sectionCharacters';
import {
  matchInstantKnowledgeRule,
  resolveEffectiveSectionCharacter,
  resolveFloatingAssistantAnchorStyle,
  sanitizeHelperCharactersConfig,
  type HelperCharactersAdminConfig,
  type HelperKnowledgeRule,
} from '../../utils/helperCharactersConfig';
import { DEFAULT_AI_ASSISTANT_SETTINGS } from '../../utils/kanzAiHelpers';
import {
  fetchHelperCharacterBundle,
  fetchUserCharacterMemory,
  recordCharacterEventFireAndForget,
  recordRuleHitFireAndForget,
  saveUserCharacterMemoryFireAndForget,
} from '../../services/helperCharacterApi';
import {
  buildDeepScrollNudge,
  buildIdleHelpNudge,
  detectApprovalDeltaAlert,
  detectOrderDeltaAlert,
  reactToElementClick,
  reactToFilterChange,
  reactToSearchInput,
  shouldTriggerCooldown,
} from '../../utils/userActivityReactor';
import type { PlatformOrder } from '../../types/platform';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev?: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

export interface FloatingVoiceCharacterProps {
  /** Overrides section from LiveCharacterContext (used on Auth/Pending screens). */
  sectionOverride?: CharacterSectionKey;
  /** Optional drag/position persistence key. */
  storageKey?: string;
}

const POSITION_STORAGE_KEY = 'kanz_floating_voice_pos_v1';
const PAUSED_STORAGE_KEY = 'kanz_voice_char_paused_v1';

function readStoredPaused(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(PAUSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeStoredPaused(paused: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (paused) {
      window.localStorage.setItem(PAUSED_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(PAUSED_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function inferCharacterVoiceMeta(
  section: CharacterSectionKey,
  nameAr: string
): { gender: 'male' | 'female'; voiceName: 'Charon' | 'Kore' } {
  return resolveCharacterVoiceProfile(section, nameAr);
}

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width: 767px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (ev: MediaQueryListEvent) => setIsMobile(ev.matches);
    setIsMobile(mq.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  return isMobile;
}

export const FloatingVoiceCharacter: React.FC<FloatingVoiceCharacterProps> = ({
  sectionOverride,
  storageKey = POSITION_STORAGE_KEY,
}) => {
  const liveCtx = useLiveCharacter();
  const isMobile = useIsMobileViewport();
  const activeSection: CharacterSectionKey =
    sectionOverride || (liveCtx.easyMode ? 'easy_mode' : liveCtx.activeSection);

  // Keep liveCtx.helperConfig authoritative for global settings while merging SQL per-section profiles
  const [remoteConfig, setRemoteConfig] = useState<HelperCharactersAdminConfig | null>(null);
  const helperConfig = useMemo<HelperCharactersAdminConfig>(() => {
    const live = liveCtx.helperConfig;
    if (!remoteConfig) return live;
    return sanitizeHelperCharactersConfig({
      ...remoteConfig,
      ...live,
      sectionOverrides: {
        ...(remoteConfig.sectionOverrides || {}),
        ...(live.sectionOverrides || {}),
      },
    });
  }, [liveCtx.helperConfig, remoteConfig]);
  const aiSettings = liveCtx.aiSettings;

  const resolvedChar = useMemo(
    () => resolveEffectiveSectionCharacter(activeSection, helperConfig),
    [activeSection, helperConfig]
  );
  const profile = resolvedChar.profile;
  const isVisibleOnDevice = isMobile ? helperConfig.showOnMobile : helperConfig.showOnDesktop;
  const isCharacterEnabled = resolvedChar.enabled && isVisibleOnDevice;
  const helperConfigRef = useRef(helperConfig);
  helperConfigRef.current = helperConfig;
  const aiSettingsRef = useRef(aiSettings);
  aiSettingsRef.current = aiSettings;

  const [pausedByUser, setPausedByUser] = useState<boolean>(() => readStoredPaused());
  const [voiceActive, setVoiceActive] = useState<boolean>(
    () => !readStoredPaused() && Boolean(liveCtx.helperConfig.autoStartVoice) && liveCtx.aiSettings.enabled
  );
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [mood, setMood] = useState<CharacterMoodState>(() =>
    readStoredPaused() || !liveCtx.aiSettings.enabled ? 'IDLE' : 'HAPPY'
  );
  // Read-only non-interactive spoken subtitle line (NO inputs, NO buttons, NO options)
  const [captionText, setCaptionText] = useState<string>('');
  const [lastReactionKey, setLastReactionKey] = useState<string>('');
  const [pos, setPos] = useState<{ x: number; y: number } | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.sessionStorage.getItem(storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { x?: number; y?: number };
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        return { x: parsed.x, y: parsed.y };
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });

  const [layoutMetrics, setLayoutMetrics] = useState<{
    hasMobileBottomNav: boolean;
    mobileBottomNavHeightPx: number;
    hasRightSidebarRail: boolean;
    cartRect: { side: 'left' | 'right'; bottomPx: number; heightPx: number } | null;
  }>({
    hasMobileBottomNav: false,
    mobileBottomNavHeightPx: 64,
    hasRightSidebarRail: false,
    cartRect: null,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const measure = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      let hasMobileBottomNav = false;
      let mobileBottomNavHeightPx = 64;
      if (vw < 1024) {
        const navCandidates = document.querySelectorAll<HTMLElement>(
          'nav[aria-label="التنقل السفلي للضيف"], [data-testid="mobile-bottom-nav"], nav.fixed.bottom-0'
        );
        for (const el of navCandidates) {
          const r = el.getBoundingClientRect();
          if (r.height >= 40 && r.width >= vw * 0.6 && r.bottom >= vh - 8) {
            hasMobileBottomNav = true;
            mobileBottomNavHeightPx = Math.round(r.height);
            break;
          }
        }
      }

      let hasRightSidebarRail = false;
      if (vw >= 1024) {
        const railCandidates = document.querySelectorAll<HTMLElement>(
          '[data-app-shell="sidebar_rail"] aside, aside[aria-label], aside'
        );
        for (const el of railCandidates) {
          const r = el.getBoundingClientRect();
          if (r.width >= 180 && r.height >= vh * 0.5 && r.right >= vw - 12 && r.left > vw * 0.55) {
            hasRightSidebarRail = true;
            break;
          }
        }
      }

      let cartRect: { side: 'left' | 'right'; bottomPx: number; heightPx: number } | null = null;
      const cartBtn = document.querySelector<HTMLElement>('[data-testid="floating-cart-btn"]');
      if (cartBtn) {
        const r = cartBtn.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          const centerX = r.left + r.width / 2;
          const side: 'left' | 'right' = centerX > vw / 2 ? 'right' : 'left';
          cartRect = {
            side,
            bottomPx: Math.max(0, Math.round(vh - r.bottom)),
            heightPx: Math.round(r.height),
          };
        }
      }

      setLayoutMetrics((prev) => {
        const sameCart =
          (prev.cartRect === null && cartRect === null) ||
          (prev.cartRect !== null &&
            cartRect !== null &&
            prev.cartRect.side === cartRect.side &&
            Math.abs(prev.cartRect.bottomPx - cartRect.bottomPx) <= 1 &&
            Math.abs(prev.cartRect.heightPx - cartRect.heightPx) <= 1);
        if (
          prev.hasMobileBottomNav === hasMobileBottomNav &&
          prev.mobileBottomNavHeightPx === mobileBottomNavHeightPx &&
          prev.hasRightSidebarRail === hasRightSidebarRail &&
          sameCart
        ) {
          return prev;
        }
        return {
          hasMobileBottomNav,
          mobileBottomNavHeightPx,
          hasRightSidebarRail,
          cartRect,
        };
      });
    };

    measure();
    const rafId = window.requestAnimationFrame(measure);
    const timerId = window.setTimeout(measure, 300);
    window.addEventListener('resize', measure, { passive: true });
    const observer =
      typeof MutationObserver !== 'undefined' ? new MutationObserver(measure) : null;
    observer?.observe(document.body, { childList: true, subtree: false });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [activeSection, isMobile, isCharacterEnabled]);

  const instantRulesRef = useRef<HelperKnowledgeRule[]>([]);
  const recentCommandsRef = useRef<string[]>([]);
  const speedOverrideRef = useRef<number | null>(null);
  const memorySyncedUserRef = useRef<string | null>(null);
  const voiceActiveRef = useRef(voiceActive);
  const pausedRef = useRef(pausedByUser);
  const audioUnlockedRef = useRef(audioUnlocked);
  const isSpeakingRef = useRef(false);
  const isBusyRef = useRef(false);
  const micBlockedRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const audioAbortRef = useRef<AbortController | null>(null);
  const activeAudioElRef = useRef<HTMLAudioElement | null>(null);
  const captionTimerRef = useRef<number | null>(null);
  const historyRef = useRef<Array<{ role: 'user' | 'model'; text: string }>>([]);
  const lastGreetedSectionRef = useRef<CharacterSectionKey | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const searchDebounceRef = useRef<number | null>(null);
  const cooldownsRef = useRef<Map<string, number>>(new Map());
  const prevOrdersRef = useRef<PlatformOrder[]>(liveCtx.snapshot.orders);
  const prevApprovalsRef = useRef<number>(liveCtx.snapshot.pendingApprovalsCount || 0);
  const activeSectionRef = useRef<CharacterSectionKey>(activeSection);
  const liveCtxRef = useRef(liveCtx);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const posRef = useRef(pos);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const handleSpokenRef = useRef<((text: string) => Promise<void>) | null>(null);

  voiceActiveRef.current = voiceActive;
  pausedRef.current = pausedByUser;
  audioUnlockedRef.current = audioUnlocked;
  activeSectionRef.current = activeSection;
  liveCtxRef.current = liveCtx;
  posRef.current = pos;

  const showCaption = useCallback((text: string, durationMs = 5200) => {
    const clean = text.trim().slice(0, 160);
    if (!clean) return;
    setCaptionText(clean);
    if (captionTimerRef.current !== null) {
      window.clearTimeout(captionTimerRef.current);
    }
    captionTimerRef.current = window.setTimeout(() => {
      setCaptionText('');
      captionTimerRef.current = null;
    }, durationMs);
  }, []);

  // Load public SQL config + instant knowledge rules for both guests & authenticated users
  useEffect(() => {
    let active = true;
    const loadBundle = (force = false) => {
      void fetchHelperCharacterBundle(force).then((bundle) => {
        if (!active || !bundle?.ok) return;
        if (bundle.config) {
          setRemoteConfig(bundle.config);
        }
        if (Array.isArray(bundle.rules)) {
          instantRulesRef.current = bundle.rules;
        }
      });
    };
    loadBundle(false);
    const timer = window.setInterval(() => loadBundle(true), 120_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Load cross-device user memory (paused preference + saved drag coordinates)
  useEffect(() => {
    const uid = liveCtx.currentUser?.id;
    if (!uid || sectionOverride || memorySyncedUserRef.current === uid) return;
    memorySyncedUserRef.current = uid;
    void fetchUserCharacterMemory().then((mem) => {
      if (!mem) return;
      if (mem.preferredPaused && !pausedRef.current) {
        writeStoredPaused(true);
        pausedRef.current = true;
        voiceActiveRef.current = false;
        setPausedByUser(true);
        setVoiceActive(false);
        setMood('IDLE');
      }
      if (
        typeof mem.posX === 'number' &&
        typeof mem.posY === 'number' &&
        helperConfigRef.current.allowUserDrag
      ) {
        const nx = Math.max(8, Math.min(window.innerWidth - 96, mem.posX));
        const ny = Math.max(8, Math.min(window.innerHeight - 96, mem.posY));
        setPos({ x: nx, y: ny });
      }
      if (Array.isArray(mem.frequentCommands)) {
        recentCommandsRef.current = mem.frequentCommands.slice(0, 8);
      }
    });
  }, [liveCtx.currentUser?.id, sectionOverride]);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const stopAudio = useCallback(() => {
    audioAbortRef.current?.abort();
    audioAbortRef.current = null;
    if (activeAudioElRef.current) {
      try {
        activeAudioElRef.current.pause();
        activeAudioElRef.current.currentTime = 0;
      } catch {
        // ignore
      }
      activeAudioElRef.current = null;
    }
    isSpeakingRef.current = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, []);

  const stopRecognition = useCallback(() => {
    clearRestartTimer();
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
  }, [clearRestartTimer]);

  const startListening = useCallback(() => {
    if (
      !voiceActiveRef.current ||
      pausedRef.current ||
      micBlockedRef.current ||
      isSpeakingRef.current ||
      isBusyRef.current ||
      !aiSettingsRef.current.enabled ||
      !helperConfigRef.current.continuousListening
    ) {
      return;
    }
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    stopRecognition();
    try {
      const rec = new SpeechRec();
      rec.lang = helperConfigRef.current.speechLang || 'ar-YE';
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      rec.onresult = (ev) => {
        const spoken = ev.results?.[0]?.[0]?.transcript?.trim();
        if (spoken) {
          void handleSpokenRef.current?.(spoken);
        }
      };

      rec.onerror = (ev) => {
        const err = ev?.error;
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          micBlockedRef.current = true;
          return;
        }
      };

      rec.onend = () => {
        recognitionRef.current = null;
        if (
          voiceActiveRef.current &&
          !pausedRef.current &&
          !micBlockedRef.current &&
          !isSpeakingRef.current &&
          !isBusyRef.current &&
          helperConfigRef.current.continuousListening
        ) {
          clearRestartTimer();
          restartTimerRef.current = window.setTimeout(() => {
            startListening();
          }, 360);
        }
      };

      recognitionRef.current = rec;
      setMood('LISTENING');
      rec.start();
    } catch {
      if (
        voiceActiveRef.current &&
        !pausedRef.current &&
        !micBlockedRef.current &&
        helperConfigRef.current.continuousListening
      ) {
        clearRestartTimer();
        restartTimerRef.current = window.setTimeout(() => {
          startListening();
        }, 1100);
      }
    }
  }, [clearRestartTimer, stopRecognition]);

  const speakThenResume = useCallback(
    async (text: string, endMood: CharacterMoodState = 'HAPPY', reactionKey = 'speech') => {
      const clean = text.trim().slice(0, 320);
      if (!clean || pausedRef.current) {
        if (voiceActiveRef.current && !pausedRef.current) startListening();
        return;
      }

      const aiCfg = aiSettingsRef.current;
      // Always reflect reaction visually immediately even if audio is locked/muted or globally disabled
      setLastReactionKey(reactionKey);
      showCaption(clean, Math.max(4600, Math.min(9000, clean.length * 75)));

      if (!aiCfg.enabled || !audioUnlockedRef.current) {
        setMood(aiCfg.enabled ? endMood : 'IDLE');
        return;
      }

      stopRecognition();
      stopAudio();
      isSpeakingRef.current = true;
      setMood('SPEAKING');

      const controller = new AbortController();
      audioAbortRef.current = controller;

      const finishSpeech = () => {
        isSpeakingRef.current = false;
        if (voiceActiveRef.current && !pausedRef.current && aiSettingsRef.current.enabled) {
          setMood(endMood);
          if (helperConfigRef.current.continuousListening) {
            clearRestartTimer();
            restartTimerRef.current = window.setTimeout(() => {
              startListening();
            }, 350);
          }
        } else {
          setMood('IDLE');
        }
      };

      const cfg = helperConfigRef.current;
      const rate =
        speedOverrideRef.current ||
        (typeof aiCfg.defaultRate === 'number' && Number.isFinite(aiCfg.defaultRate) && aiCfg.defaultRate > 0
          ? aiCfg.defaultRate
          : cfg.speechSpeed || getStoredVoiceSpeed());
      const pitch =
        typeof aiCfg.defaultPitch === 'number' && Number.isFinite(aiCfg.defaultPitch) && aiCfg.defaultPitch > 0
          ? aiCfg.defaultPitch
          : cfg.speechPitch || 1.0;
      const isGuest = !liveCtxRef.current.currentUser;
      const currentSection = activeSectionRef.current;
      const currentProfile = resolveEffectiveSectionCharacter(
        currentSection,
        cfg
      ).profile;
      const voiceMeta = inferCharacterVoiceMeta(
        currentSection,
        currentProfile.nameAr
      );
      const resolvedVoiceName = aiCfg.voiceName || voiceMeta.voiceName;
      const resolvedGender: 'male' | 'female' =
        resolvedVoiceName === 'Kore' || resolvedVoiceName === 'Zephyr'
          ? 'female'
          : 'male';

      // Guaranteed Arabic TTS pipeline (honors admin Gemini/dialect/model/rate/priority toggles live)
      let startedSpeech = false;
      const maxWaitBeforeFallback = window.setTimeout(() => {
        if (!startedSpeech && !controller.signal.aborted) {
          controller.abort();
        }
      }, 16000);

      try {
        await playArabicSpeech({
          text: clean,
          voiceName: resolvedVoiceName,
          gender: resolvedGender,
          dialect: aiCfg.dialect || 'yemeni_balanced',
          section: currentSection,
          ttsModel: aiCfg.ttsModel || 'gemini-3.8-flash-tts',
          speechEngine: aiCfg.speechEngine || 'gemini_preferred',
          speechEngineOrder: aiCfg.speechEngineOrder,
          preferGeminiNeural: aiCfg.useServerGeminiTts !== false,
          speechRate: rate,
          pitch,
          publicFallbackOnly: isGuest,
          signal: controller.signal,
          onAudioElement: (el) => {
            activeAudioElRef.current = el;
          },
          onStart: () => {
            startedSpeech = true;
            window.clearTimeout(maxWaitBeforeFallback);
            setMood('SPEAKING');
          },
          onEnded: () => {
            activeAudioElRef.current = null;
          },
        });
        window.clearTimeout(maxWaitBeforeFallback);
      } catch {
        window.clearTimeout(maxWaitBeforeFallback);
        // Never invoke raw window.speechSynthesis without an explicit Arabic voice;
        // playArabicSpeech already checks resolveBrowserArabicVoices() and skips non-Arabic OS voices.
      }

      if (!controller.signal.aborted) {
        finishSpeech();
      } else {
        isSpeakingRef.current = false;
      }
    },
    [clearRestartTimer, showCaption, startListening, stopAudio, stopRecognition]
  );

  const persistMemory = useCallback(
    (paused: boolean, nextPos: { x: number; y: number } | null) => {
      if (!liveCtxRef.current.currentUser || sectionOverride) return;
      saveUserCharacterMemoryFireAndForget({
        preferredPaused: paused,
        posX: nextPos ? Math.round(nextPos.x) : null,
        posY: nextPos ? Math.round(nextPos.y) : null,
        frequentCommands: recentCommandsRef.current,
      });
    },
    [sectionOverride]
  );

  const triggerProactiveVoice = useCallback(
    (
      key: string,
      textAr: string,
      nextMood: CharacterMoodState,
      baseCooldownMs: number,
      direct = false
    ) => {
      if (!voiceActiveRef.current || pausedRef.current) return;
      if (isBusyRef.current) return;
      // Direct user actions interrupt stale proactive speech cleanly
      if (isSpeakingRef.current && !direct) return;

      const adminCooldownMs = Math.max(5_000, helperConfigRef.current.reactionCooldownSec * 1000);
      const effectiveCooldown = direct
        ? Math.min(8_000, baseCooldownMs)
        : Math.max(adminCooldownMs, baseCooldownMs);

      if (!shouldTriggerCooldown(cooldownsRef.current, key, Date.now(), effectiveCooldown)) {
        return;
      }

      recordCharacterEventFireAndForget({
        sectionKey: activeSectionRef.current,
        eventKind: key.includes('order') ? 'order_alert' : 'proactive_tip',
        spokenText: textAr.slice(0, 120),
        actionKind: key,
        success: true,
        latencyMs: 0,
      });
      void speakThenResume(textAr, nextMood, key);
    },
    [speakThenResume]
  );

  const handleSpoken = useCallback(
    async (spokenText: string) => {
      const clean = spokenText.trim();
      if (clean.length < 2 || isBusyRef.current) return;
      const startedAt = performance.now();

      isBusyRef.current = true;
      stopRecognition();
      setMood('THINKING');
      showCaption(`سمعتك: «${clean}»`, 2400);

      const recordCmd = (cmd: string) => {
        recentCommandsRef.current = [
          cmd.slice(0, 48),
          ...recentCommandsRef.current.filter((c) => c !== cmd.slice(0, 48)),
        ].slice(0, 8);
      };

      try {
        const ctx = liveCtxRef.current;
        const sec = activeSectionRef.current;
        const cfg = helperConfigRef.current;

        // 1. Instant local voice task commands (<5ms)
        const command = cfg.allowVoiceCommands
          ? matchVoiceTaskCommand(clean, sec, ctx.currentUser, ctx.snapshot)
          : null;

        if (command?.type === 'stop') {
          writeStoredPaused(true);
          pausedRef.current = true;
          voiceActiveRef.current = false;
          setPausedByUser(true);
          setVoiceActive(false);
          stopAudio();
          setMood('IDLE');
          setCaptionText('');
          persistMemory(true, posRef.current);
          recordCharacterEventFireAndForget({
            sectionKey: sec,
            eventKind: 'pause_toggle',
            spokenText: clean,
            actionKind: 'pause_voice',
            success: true,
            latencyMs: Math.round(performance.now() - startedAt),
          });
          return;
        }

        if (command?.type === 'speed') {
          const base = speedOverrideRef.current || cfg.speechSpeed || 1.02;
          const nextSpeed = Math.max(0.8, Math.min(1.35, Number((base + command.delta).toFixed(2))));
          speedOverrideRef.current = nextSpeed;
          setStoredVoiceSpeed(nextSpeed);
          await speakThenResume(
            command.delta > 0 ? 'حاضر، سرعت صوتي معك الآن.' : 'حاضر، خففت سرعة الصوت الآن.',
            'HAPPY',
            'voice-speed'
          );
          return;
        }

        if (command?.type === 'search') {
          const searchRes = ctx.applyLiveSearch(command.query);
          recordCmd(clean);
          recordCharacterEventFireAndForget({
            sectionKey: sec,
            eventKind: 'voice_command',
            spokenText: clean,
            actionKind: 'live_search',
            success: searchRes.applied,
            latencyMs: Math.round(performance.now() - startedAt),
          });
          await speakThenResume(
            searchRes.messageAr,
            searchRes.applied ? 'HAPPY' : 'IDLE',
            'voice-search'
          );
          return;
        }

        if (command?.type === 'task') {
          const res = await ctx.executeTask(command.task);
          recordCmd(clean);
          recordCharacterEventFireAndForget({
            sectionKey: sec,
            eventKind: 'voice_command',
            spokenText: clean,
            actionKind: command.task.kind,
            success: res.ok,
            latencyMs: Math.round(performance.now() - startedAt),
          });
          await speakThenResume(res.messageAr, res.ok ? 'HAPPY' : 'IDLE', `voice-${command.task.kind}`);
          return;
        }

        // 2. Admin-authored instant SQL knowledge rules (<5ms zero-network answer!)
        const instantRule = matchInstantKnowledgeRule(
          clean,
          sec,
          instantRulesRef.current,
          ctx.currentUser
        );
        if (instantRule) {
          recordRuleHitFireAndForget(instantRule.id);
          recordCmd(clean);
          if (instantRule.actionKind === 'pause_voice') {
            writeStoredPaused(true);
            pausedRef.current = true;
            voiceActiveRef.current = false;
            setPausedByUser(true);
            setVoiceActive(false);
            stopAudio();
            setMood('IDLE');
            setCaptionText('');
            persistMemory(true, posRef.current);
            return;
          }
          if (
            instantRule.actionKind === 'navigate_section' &&
            instantRule.targetSection &&
            instantRule.targetSection !== 'auth' &&
            instantRule.targetSection !== 'pending' &&
            instantRule.targetSection !== 'easy_mode'
          ) {
            void ctx.executeTask({
              id: `rule_nav_${instantRule.id}`,
              kind: 'navigate',
              targetSection: instantRule.targetSection,
              labelAr: instantRule.replyAr.slice(0, 48),
              descriptionAr: instantRule.replyAr,
            });
          } else if (instantRule.actionKind === 'open_cart') {
            void ctx.executeTask({
              id: `rule_cart_${instantRule.id}`,
              kind: 'open_cart',
              labelAr: 'فتح السلة',
              descriptionAr: instantRule.replyAr,
            });
          }
          recordCharacterEventFireAndForget({
            sectionKey: sec,
            eventKind: 'instant_rule',
            spokenText: clean,
            actionKind: instantRule.actionKind || 'reply_only',
            success: true,
            latencyMs: Math.round(performance.now() - startedAt),
          });
          await speakThenResume(instantRule.replyAr, 'HAPPY', `rule-${instantRule.id}`);
          return;
        }

        // 3. Guest / offline smart shopping reply
        if (!ctx.currentUser || sectionOverride) {
          const fallback = buildFallbackCoBrowseReply(sec, clean, ctx.currentUser, ctx.snapshot);
          await speakThenResume(fallback, 'HAPPY', 'guest-reply');
          return;
        }

        // 4. Full live conversational AI fallback
        historyRef.current = [
          ...historyRef.current.slice(-5),
          { role: 'user', text: clean },
        ];

        const domain = mapScreenToAiInterfaceDomain(sec);
        const aiRes = await invokeInterfaceAiAssistant({
          interfaceDomain: domain,
          mode: 'voice_chat',
          prompt: clean,
          activeScreen: sec,
          history: historyRef.current,
        });

        const reply = aiRes.spokenReply || aiRes.reply || 'حاضر، أنا معك دائماً.';
        historyRef.current = [
          ...historyRef.current.slice(-5),
          { role: 'model', text: reply },
        ];

        const firstAction = Array.isArray(aiRes.suggestedActions)
          ? aiRes.suggestedActions[0]
          : undefined;
        if (firstAction?.type === 'inspect_order' && firstAction.orderId) {
          ctx.inspectOrder(firstAction.orderId);
        }

        recordCmd(clean);
        recordCharacterEventFireAndForget({
          sectionKey: sec,
          eventKind: 'ai_reply',
          spokenText: clean,
          actionKind: firstAction?.type || 'voice_reply',
          success: true,
          latencyMs: Math.round(performance.now() - startedAt),
        });
        await speakThenResume(reply, 'HAPPY', 'ai-reply');
      } catch {
        const ctx = liveCtxRef.current;
        const fallback = buildFallbackCoBrowseReply(
          activeSectionRef.current,
          clean,
          ctx.currentUser,
          ctx.snapshot
        );
        recordCharacterEventFireAndForget({
          sectionKey: activeSectionRef.current,
          eventKind: 'error',
          spokenText: clean,
          success: false,
          latencyMs: Math.round(performance.now() - startedAt),
        });
        await speakThenResume(fallback, 'IDLE', 'fallback-reply');
      } finally {
        isBusyRef.current = false;
      }
    },
    [persistMemory, sectionOverride, showCaption, speakThenResume, stopAudio, stopRecognition]
  );

  handleSpokenRef.current = handleSpoken;

  const activateVoiceNow = useCallback(
    (forceGreet = true) => {
      if (!aiSettingsRef.current.enabled) {
        showCaption('الصوت معطّل حالياً من إعدادات الإدارة.', 3600);
        setMood('IDLE');
        return;
      }
      writeStoredPaused(false);
      pausedRef.current = false;
      voiceActiveRef.current = true;
      micBlockedRef.current = false;
      audioUnlockedRef.current = true;
      setPausedByUser(false);
      setVoiceActive(true);
      setAudioUnlocked(true);
      unlockArabicAudioPlayback();
      persistMemory(false, posRef.current);

      if (forceGreet) {
        const ctx = liveCtxRef.current;
        const sec = activeSectionRef.current;
        lastGreetedSectionRef.current = sec;
        const secProfile = resolveEffectiveSectionCharacter(
          sec,
          helperConfigRef.current
        ).profile;
        const greeting = buildLiveGreetingContext(
          sec,
          ctx.currentUser,
          ctx.snapshot,
          secProfile.greetingAr
        );
        recordCharacterEventFireAndForget({
          sectionKey: sec,
          eventKind: 'section_greet',
          success: true,
          latencyMs: 0,
        });
        void speakThenResume(greeting, 'HAPPY', `greet-${sec}`);
      } else {
        startListening();
      }
    },
    [persistMemory, showCaption, speakThenResume, startListening]
  );

  // Immediately react when admin disables global voice or continuous listening live
  useEffect(() => {
    if (!aiSettings.enabled) {
      voiceActiveRef.current = false;
      setVoiceActive(false);
      stopRecognition();
      stopAudio();
      setMood('IDLE');
    }
  }, [aiSettings.enabled, stopAudio, stopRecognition]);

  useEffect(() => {
    if (!helperConfig.continuousListening) {
      stopRecognition();
    }
  }, [helperConfig.continuousListening, stopRecognition]);

  // Unlock Web Audio & start continuous voice listening on the very first user gesture
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let handled = false;
    const onFirstGesture = (ev: Event) => {
      if (handled) return;
      handled = true;
      unlockArabicAudioPlayback();
      audioUnlockedRef.current = true;
      setAudioUnlocked(true);
      // If user clicked directly on the character, handlePointerUp will activate cleanly
      if (rootRef.current && ev.target instanceof Node && rootRef.current.contains(ev.target)) {
        window.removeEventListener('pointerdown', onFirstGesture, true);
        window.removeEventListener('keydown', onFirstGesture, true);
        return;
      }
      if (!pausedRef.current && aiSettingsRef.current.enabled && helperConfigRef.current.autoStartVoice) {
        voiceActiveRef.current = true;
        setVoiceActive(true);
        const startSec = activeSectionRef.current;
        if (!lastGreetedSectionRef.current) {
          window.setTimeout(() => {
            if (pausedRef.current || !aiSettingsRef.current.enabled || lastGreetedSectionRef.current) return;
            const ctx = liveCtxRef.current;
            const sec = activeSectionRef.current;
            if (sec !== startSec) return;
            lastGreetedSectionRef.current = sec;
            const secProfile = resolveEffectiveSectionCharacter(
              sec,
              helperConfigRef.current
            ).profile;
            const greeting = buildLiveGreetingContext(
              sec,
              ctx.currentUser,
              ctx.snapshot,
              secProfile.greetingAr
            );
            void speakThenResume(greeting, 'HAPPY', `auto-greet-${sec}`);
          }, 120);
        } else if (helperConfigRef.current.continuousListening && !isSpeakingRef.current && !isBusyRef.current) {
          startListening();
        }
      }
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
    };
    window.addEventListener('pointerdown', onFirstGesture, true);
    window.addEventListener('keydown', onFirstGesture, true);
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
    };
  }, [speakThenResume, startListening]);

  // Listen to global wake/dialogue events
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onWake = () => activateVoiceNow(true);
    window.addEventListener(CHARACTER_DIALOGUE_EVENT, onWake);
    return () => window.removeEventListener(CHARACTER_DIALOGUE_EVENT, onWake);
  }, [activateVoiceNow]);

  // Auto-greet & morph character immediately on arrival and when moving across interfaces
  useEffect(() => {
    if (lastGreetedSectionRef.current && lastGreetedSectionRef.current !== activeSection) {
      stopAudio();
    }
    if (!voiceActive || pausedByUser || !helperConfig.greetOnSectionChange) return;
    if (lastGreetedSectionRef.current === activeSection) return;
    lastGreetedSectionRef.current = activeSection;

    const greeting = buildLiveGreetingContext(
      activeSection,
      liveCtxRef.current.currentUser,
      liveCtxRef.current.snapshot,
      profile.greetingAr
    );
    void speakThenResume(greeting, 'HAPPY', `section-${activeSection}`);
  }, [
    activeSection,
    helperConfig.greetOnSectionChange,
    pausedByUser,
    profile.greetingAr,
    speakThenResume,
    stopAudio,
    voiceActive,
  ]);

  // React instantly to live order deltas & status changes
  useEffect(() => {
    const prevOrders = prevOrdersRef.current;
    const nextOrders = liveCtx.snapshot.orders;
    prevOrdersRef.current = nextOrders;
    if (!voiceActive || pausedByUser || !helperConfig.reactToOrderDeltas) return;
    const alert = detectOrderDeltaAlert(
      prevOrders,
      nextOrders,
      liveCtx.currentUser,
      liveCtx.snapshot.stores
    );
    if (alert) {
      triggerProactiveVoice(alert.key, alert.textAr, alert.mood, alert.cooldownMs, Boolean(alert.direct));
    }
  }, [
    helperConfig.reactToOrderDeltas,
    liveCtx.currentUser,
    liveCtx.snapshot.orders,
    liveCtx.snapshot.stores,
    pausedByUser,
    triggerProactiveVoice,
    voiceActive,
  ]);

  // React instantly to live pending approval deltas (admin)
  useEffect(() => {
    const prevCount = prevApprovalsRef.current;
    const nextCount = liveCtx.snapshot.pendingApprovalsCount || 0;
    prevApprovalsRef.current = nextCount;
    if (!voiceActive || pausedByUser || !helperConfig.reactToOrderDeltas) return;
    const alert = detectApprovalDeltaAlert(prevCount, nextCount, liveCtx.currentUser);
    if (alert) {
      triggerProactiveVoice(alert.key, alert.textAr, alert.mood, alert.cooldownMs, Boolean(alert.direct));
    }
  }, [
    helperConfig.reactToOrderDeltas,
    liveCtx.currentUser,
    liveCtx.snapshot.pendingApprovalsCount,
    pausedByUser,
    triggerProactiveVoice,
    voiceActive,
  ]);

  // React to EVERY user movement: clicks (buttons/cards/tabs), filter selects, search typing, scroll & idle
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const resetIdleTimer = () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
      idleTimerRef.current = window.setTimeout(() => {
        if (
          helperConfigRef.current.reactToIdle &&
          voiceActiveRef.current &&
          !pausedRef.current &&
          audioUnlockedRef.current
        ) {
          const nudge = buildIdleHelpNudge(
            activeSectionRef.current,
            liveCtxRef.current.currentUser
          );
          triggerProactiveVoice(nudge.key, nudge.textAr, nudge.mood, nudge.cooldownMs, false);
        }
      }, Math.max(12, helperConfigRef.current.idleTimeoutSeconds) * 1000);
    };

    const onDocumentClick = (ev: MouseEvent) => {
      resetIdleTimer();
      if (!helperConfigRef.current.reactToClicks || !voiceActiveRef.current || pausedRef.current) {
        return;
      }
      const target = ev.target as HTMLElement | null;
      if (!target || rootRef.current?.contains(target)) return;

      const reaction = reactToElementClick(target, activeSectionRef.current);
      if (reaction) {
        if (
          reaction.key.startsWith('act-nav-') &&
          helperConfigRef.current.greetOnSectionChange
        ) {
          return;
        }
        triggerProactiveVoice(
          reaction.key,
          reaction.textAr,
          reaction.mood,
          reaction.cooldownMs,
          Boolean(reaction.direct)
        );
      } else if (!isSpeakingRef.current && !isBusyRef.current) {
        setMood('HAPPY');
        window.setTimeout(() => {
          if (voiceActiveRef.current && !isSpeakingRef.current && !isBusyRef.current) {
            setMood('LISTENING');
          }
        }, 650);
      }
    };

    const onDocumentChange = (ev: Event) => {
      resetIdleTimer();
      if (!helperConfigRef.current.reactToClicks || !voiceActiveRef.current || pausedRef.current) {
        return;
      }
      const el = ev.target as HTMLSelectElement | null;
      if (!el || el.tagName !== 'SELECT') return;
      const aria = el.getAttribute('aria-label') || '';
      const selectedLabel = el.selectedOptions?.[0]?.text || el.value || '';
      const kind = /محافظة|المحافظات/.test(aria)
        ? 'governorate'
        : /ترتيب|فرز/.test(aria)
        ? 'sort'
        : 'generic';
      const reaction = reactToFilterChange(kind, selectedLabel, activeSectionRef.current);
      if (reaction) {
        triggerProactiveVoice(
          reaction.key,
          reaction.textAr,
          reaction.mood,
          reaction.cooldownMs,
          true
        );
      }
    };

    const onDocumentInput = (ev: Event) => {
      resetIdleTimer();
      if (!helperConfigRef.current.reactToSearch || !voiceActiveRef.current || pausedRef.current) {
        return;
      }
      const el = ev.target as HTMLInputElement | null;
      if (!el || el.tagName !== 'INPUT') return;
      const isSearch =
        el.type === 'search' ||
        /search/i.test(el.id || '') ||
        (el.placeholder || '').includes('ابحث');
      if (!isSearch) return;
      if (searchDebounceRef.current !== null) {
        window.clearTimeout(searchDebounceRef.current);
      }
      const val = el.value;
      searchDebounceRef.current = window.setTimeout(() => {
        const reaction = reactToSearchInput(val, activeSectionRef.current);
        if (reaction) {
          triggerProactiveVoice(
            reaction.key,
            reaction.textAr,
            reaction.mood,
            reaction.cooldownMs,
            true
          );
        }
      }, 750);
    };

    const onScroll = () => {
      resetIdleTimer();
      if (!helperConfigRef.current.reactToScroll || !voiceActiveRef.current || pausedRef.current) {
        return;
      }
      const doc = document.documentElement;
      const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
      if (scrollable > 400 && window.scrollY / scrollable >= 0.65) {
        const nudge = buildDeepScrollNudge(activeSectionRef.current);
        triggerProactiveVoice(nudge.key, nudge.textAr, nudge.mood, nudge.cooldownMs, false);
      }
    };

    document.addEventListener('click', onDocumentClick, true);
    document.addEventListener('change', onDocumentChange, true);
    document.addEventListener('input', onDocumentInput, true);
    window.addEventListener('scroll', onScroll, { passive: true });
    resetIdleTimer();

    return () => {
      document.removeEventListener('click', onDocumentClick, true);
      document.removeEventListener('change', onDocumentChange, true);
      document.removeEventListener('input', onDocumentInput, true);
      window.removeEventListener('scroll', onScroll);
      if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
      if (searchDebounceRef.current !== null) window.clearTimeout(searchDebounceRef.current);
    };
  }, [triggerProactiveVoice]);

  // Cleanup voice loop on unmount
  useEffect(() => {
    return () => {
      voiceActiveRef.current = false;
      stopRecognition();
      stopAudio();
      if (captionTimerRef.current !== null) window.clearTimeout(captionTimerRef.current);
    };
  }, [stopAudio, stopRecognition]);

  const toggleVoiceConversation = () => {
    if (voiceActiveRef.current && !pausedRef.current) {
      writeStoredPaused(true);
      pausedRef.current = true;
      voiceActiveRef.current = false;
      setPausedByUser(true);
      setVoiceActive(false);
      stopRecognition();
      stopAudio();
      setMood('IDLE');
      setCaptionText('');
      persistMemory(true, posRef.current);
      return;
    }
    activateVoiceNow(true);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!rootRef.current) return;
    const rect = rootRef.current.getBoundingClientRect();
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
      moved: false,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || !helperConfigRef.current.allowUserDrag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 8) return;
    drag.moved = true;

    const size = isMobile
      ? helperConfigRef.current.mobileCharacterSizePx
      : helperConfigRef.current.characterSizePx;
    const nx = Math.max(8, Math.min(window.innerWidth - size - 8, drag.origX + dx));
    const ny = Math.max(8, Math.min(window.innerHeight - size - 8, drag.origY + dy));
    setPos({ x: nx, y: ny });
  };

  const handlePointerUp = () => {
    const drag = dragStateRef.current;
    dragStateRef.current = null;
    if (!drag) return;
    if (drag.moved && posRef.current) {
      try {
        window.sessionStorage.setItem(storageKey, JSON.stringify(posRef.current));
      } catch {
        // ignore
      }
      persistMemory(pausedRef.current, posRef.current);
      return;
    }
    toggleVoiceConversation();
  };

  const accentHex = helperConfig.accentColorOverride || profile.accentHex;
  const ringColor = pausedByUser
    ? 'rgba(107, 114, 128, 0.45)'
    : mood === 'LISTENING'
    ? 'rgba(56, 189, 248, 0.85)'
    : mood === 'THINKING'
    ? 'rgba(245, 158, 11, 0.85)'
    : mood === 'SPEAKING'
    ? 'rgba(212, 168, 67, 0.92)'
    : mood === 'HAPPY'
    ? accentHex
    : `${accentHex}99`;

  if (!isCharacterEnabled) {
    return null;
  }

  const stageSize = isMobile
    ? helperConfig.mobileCharacterSizePx || 52
    : helperConfig.characterSizePx || 60;
  const wrapperSize = stageSize + 4;
  const smartAnchor = resolveFloatingAssistantAnchorStyle({
    config: helperConfig,
    isMobile,
    hasMobileBottomNav: layoutMetrics.hasMobileBottomNav,
    hasRightSidebarRail: layoutMetrics.hasRightSidebarRail,
    mobileBottomNavHeightPx: layoutMetrics.mobileBottomNavHeightPx,
    cartRect: layoutMetrics.cartRect,
  });
  const anchorStyle = pos
    ? { left: `${pos.x}px`, top: `${pos.y}px` }
    : smartAnchor.style;
  const isRightSide = pos
    ? typeof window !== 'undefined' && pos.x > window.innerWidth / 2
    : smartAnchor.side === 'right';
  const motionClass =
    helperConfig.motionStyle === 'lively' && !pausedByUser ? 'animate-bounce' : '';

  const isTopHalf = pos
    ? typeof window !== 'undefined' && pos.y < window.innerHeight * 0.42
    : smartAnchor.isTopHalf;
  const captionPosClass = isMobile
    ? `${isTopHalf ? 'top-full mt-2' : 'bottom-full mb-2'} ${
        isRightSide ? 'right-0' : 'left-0'
      } w-max max-w-[min(250px,calc(100vw-1.5rem))]`
    : `top-1/2 -translate-y-1/2 ${
        isRightSide ? 'right-full mr-2.5' : 'left-full ml-2.5'
      } w-max max-w-[270px]`;

  return (
    <div
      ref={rootRef}
      data-testid="floating-voice-character"
      data-section={activeSection}
      data-voice-active={voiceActive && !pausedByUser ? 'true' : 'false'}
      data-paused={pausedByUser ? 'true' : 'false'}
      data-mood={mood}
      data-render-mode={helperConfig.renderMode}
      data-last-reaction={lastReactionKey}
      data-last-reply={captionText}
      role="button"
      tabIndex={0}
      aria-label={
        pausedByUser
          ? `${profile.nameAr} متوقف مؤقتاً — اضغط لتشغيل التواصل الصوتي المستمر`
          : `${profile.nameAr} — ${getMoodLabelAr(mood)} — اضغط للإيقاف المؤقت`
      }
      aria-pressed={voiceActive && !pausedByUser}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleVoiceConversation();
        }
      }}
      style={{
        ...anchorStyle,
        opacity: pausedByUser ? Math.min(0.65, helperConfig.opacity) : helperConfig.opacity,
        touchAction: 'none',
      }}
      className={`fixed z-[60] select-none transition-opacity duration-200 ${
        helperConfig.allowUserDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
      } ${pausedByUser ? 'grayscale-[0.25]' : ''}`}
    >
      {/* Non-interactive read-only live spoken subtitle (NO inputs, NO buttons, NO options) */}
      {!pausedByUser && captionText && (
        <div
          dir="rtl"
          role="status"
          aria-live="polite"
          data-testid="floating-voice-caption"
          className={`pointer-events-none absolute ${captionPosClass} rounded-2xl bg-[#121619]/92 text-white px-3 py-2 text-[11px] sm:text-xs font-bold leading-relaxed shadow-xl border border-white/15 backdrop-blur-md`}
        >
          <span
            style={{ color: mood === 'LISTENING' ? '#38BDF8' : '#34D399' }}
            className="block text-[10px] font-extrabold mb-0.5"
          >
            {profile.nameAr} · {getMoodLabelAr(mood)}
          </span>
          <span>{captionText}</span>
        </div>
      )}

      <div
        style={{ width: wrapperSize, height: wrapperSize }}
        className={`relative flex items-center justify-center rounded-full ${
          motionClass ? '[animation-duration:3.2s]' : ''
        }`}
      >
        {helperConfig.showHaloRing &&
          !pausedByUser &&
          (mood === 'LISTENING' || mood === 'SPEAKING') && (
            <span
              aria-hidden="true"
              style={{ borderColor: ringColor }}
              className="absolute inset-0 rounded-full border-2 animate-ping pointer-events-none"
            />
          )}
        {helperConfig.showHaloRing && (
          <span
            aria-hidden="true"
            style={{
              boxShadow: !pausedByUser
                ? `0 6px 18px rgba(18, 22, 25, 0.16), 0 0 0 1px rgba(255,255,255,0.85)`
                : `0 4px 12px rgba(18, 22, 25, 0.12)`,
              borderColor: ringColor,
            }}
            className="absolute inset-0 rounded-full border-2 bg-white transition-shadow duration-200 pointer-events-none"
          />
        )}
        <div
          style={{ width: stageSize - 2, height: stageSize - 2 }}
          className="relative z-10 rounded-full overflow-hidden flex items-center justify-center bg-[#F7F6F2] pointer-events-none"
        >
          <Character3DStage
            mascotId={profile.mascotId}
            mood={pausedByUser ? 'IDLE' : mood}
            accentHex={accentHex}
            ringHex={profile.ringHex}
            size={stageSize - 2}
            interactive={false}
            circular
            forceCssFallback={helperConfig.renderMode === 'css_lite'}
            alt={profile.nameAr}
            className="pointer-events-none"
          />
        </div>
        <span
          aria-hidden="true"
          className={`absolute bottom-0.5 left-0.5 z-20 w-3 h-3 rounded-full border-2 border-white shadow-xs pointer-events-none ${
            pausedByUser
              ? 'bg-gray-400'
              : mood === 'LISTENING'
                ? 'bg-sky-400'
                : mood === 'THINKING' || mood === 'SPEAKING'
                  ? 'bg-amber-400'
                  : 'bg-[#0E7C5B]'
          }`}
        />
      </div>
    </div>
  );
};
