import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getAuthSessionToken } from '../services/localAppStorage';
import {
  ArrowLeft,
  BellRing,
  Briefcase,
  CalendarClock,
  Car,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  HeartPulse,
  MapPin,
  MessageSquareText,
  Mic,
  MicOff,
  Minimize2,
  MousePointerClick,
  PackageCheck,
  PhoneOff,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  ThumbsDown,
  Truck,
  Volume2,
  VolumeX,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AiAssistantSettings,
  CommissionConfig,
  PlatformUser,
  SupportedCurrencyCode,
  TransportVehicleType,
  WalletProvider,
  YemenGovernorate,
} from '../types/platform';
import type { AppSection } from './TopNavbar';
import {
  DEFAULT_CURRENCY_CONFIG,
  convertFromBaseYer,
  formatCurrencyAmount,
} from '../utils/currencyEngine';
import { getStoredVoiceSpeed, playArabicSpeech } from '../utils/arabicSpeechPlayer';
import { formatReplyForVoiceSpeech } from '../lib/ai/lahgtnaOmniVoiceCore';
import { resolveActiveAiPersona, type AiMatchedItem } from '../utils/kanzAiHelpers';
import {
  LIVE_MILESTONE_STEPS,
  base64ToPcm16Float32,
  classifyLiveVoiceError,
  computeLiveReconnectDelay,
  computeLiveMilestoneCompletedCount,
  pcm16FloatToBase64,
  resolveLiveMicrophoneMode,
  type LiveActionDraft,
  type LiveBriefingItem,
  type LiveBrowseItem,
  type LiveCompletedReceipt,
  type LiveConnectionState,
  type LiveNavigationTarget,
  type LivePaymentReminderInfo,
} from '../utils/liveAssistantEngine';
import {
  executeLiveUiDirectiveInDom,
  type LiveUiActionDirective,
} from '../utils/liveUiAgent';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionErrorEventLike {
  error?: string;
}
interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface LiveAssistantPanelProps {
  currentUser: PlatformUser;
  activeScreen?: AppSection;
  activeAdminTab?: string;
  dockSide?: 'left' | 'right';
  easyMode?: boolean;
  appShellMode?: string;
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  activeCurrency: SupportedCurrencyCode;
  aiSettings?: AiAssistantSettings;
  onStateMutated?: () => Promise<void> | void;
  onInspectOrder?: (orderId: string) => void;
  onSelectMatch?: (item: AiMatchedItem) => void;
  onNavigateSection?: (section: AppSection) => void;
  onNavigateAdminTab?: (tabId: string) => void;
  onCloseDrawer?: () => void;
}

function getSessionToken(): string {
  return (getAuthSessionToken() || '').trim();
}

function resampleTo16kHz(input: Float32Array, sourceRate: number): Float32Array {
  if (sourceRate === 16000 || sourceRate <= 0) return input;
  const ratio = sourceRate / 16000;
  const outLength = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(outLength);
  if (ratio > 1) {
    for (let i = 0; i < outLength; i += 1) {
      const start = Math.floor(i * ratio);
      const end = Math.min(input.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
      let sum = 0;
      for (let j = start; j < end; j += 1) {
        sum += input[j];
      }
      out[i] = sum / (end - start);
    }
    return out;
  }
  for (let i = 0; i < outLength; i += 1) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[Math.min(input.length - 1, idx)];
    const s1 = input[Math.min(input.length - 1, idx + 1)];
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

export const LiveAssistantPanel: React.FC<LiveAssistantPanelProps> = ({
  currentUser,
  activeScreen,
  activeAdminTab,
  dockSide = 'left',
  easyMode = false,
  appShellMode,
  governorates,
  config,
  activeCurrency,
  aiSettings,
  onStateMutated,
  onInspectOrder,
  onSelectMatch,
  onNavigateSection,
  onNavigateAdminTab,
  onCloseDrawer,
}) => {
  const currencyConfig = config.currencyConfig || DEFAULT_CURRENCY_CONFIG;
  const firstName = currentUser.name.split(' ')[0] || 'عزيزي';
  const welcomeMessage = `أهلاً بك يا ${firstName}! بماذا أساعدك اليوم؟`;

  const [selectedPersonaId, setSelectedPersonaId] = useState<string>('');
  const { persona: activePersona, dialect: activeDialect, settings: activeAiSettings } = useMemo(
    () => resolveActiveAiPersona(aiSettings, selectedPersonaId || undefined),
    [aiSettings, selectedPersonaId]
  );

  // Live audio connection state
  const [connState, setConnState] = useState<LiveConnectionState>('connecting');
  const [micMuted, setMicMuted] = useState(false);
  const [hasMicStream, setHasMicStream] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [cloudLiveReady, setCloudLiveReady] = useState(false);
  const [isSpeechRecActive, setIsSpeechRecActive] = useState(false);
  const [isRecorderActive, setIsRecorderActive] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [drivingMode, setDrivingMode] = useState(false);
  const [voiceHint, setVoiceHint] = useState('جاري الاتصال بالصوت المباشر...');

  // Refs to avoid stale closures inside audio/WS callbacks & prevent mid-session teardown
  const micMutedRef = useRef(false);
  const speakerMutedRef = useRef(false);
  const cloudLiveReadyRef = useRef(false);
  const drivingModeRef = useRef(false);
  const startSpeechRecognitionRef = useRef<(() => void) | null>(null);
  const mountedRef = useRef(true);
  const wsRef = useRef<WebSocket | null>(null);
  const liveReconnectTimerRef = useRef<number | null>(null);
  const liveReconnectAttemptsRef = useRef(0);
  const liveSessionWantedRef = useRef(false);
  const startLiveVoiceSessionRef = useRef<(() => Promise<void>) | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recorderChunksRef = useRef<Blob[]>([]);
  const recorderTimerRef = useRef<number | null>(null);
  const recorderStreamRef = useRef<MediaStream | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const draftRef = useRef<LiveActionDraft | null>(null);
  const selectedPersonaIdRef = useRef(selectedPersonaId);
  const isSpeakingRef = useRef(false);
  const hasGreetedRef = useRef(false);
  const actionAbortRef = useRef<AbortController | null>(null);
  const latestActionSeqRef = useRef(0);
  const lastContextSentRef = useRef('');
  const vadRafRef = useRef<number | null>(null);
  const vadCtxRef = useRef<AudioContext | null>(null);

  const onStateMutatedRef = useRef(onStateMutated);
  const onNavigateSectionRef = useRef(onNavigateSection);
  const onNavigateAdminTabRef = useRef(onNavigateAdminTab);
  const onCloseDrawerRef = useRef(onCloseDrawer);
  const welcomeMessageRef = useRef(welcomeMessage);

  // Live caption & command state
  const [assistantCaption, setAssistantCaption] = useState(welcomeMessage);
  const [lastUserUtterance, setLastUserUtterance] = useState('');
  const [commandInput, setCommandInput] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [transcriptLog, setTranscriptLog] = useState<Array<{ id: string; role: 'user' | 'assistant'; text: string; time: string }>>([]);
  const [showTranscriptLog, setShowTranscriptLog] = useState(false);
  const [copiedLog, setCopiedLog] = useState(false);
  const [feedbackState, setFeedbackState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [engineBadge, setEngineBadge] = useState<'gemini_live' | 'sovereign_continuous'>('sovereign_continuous');
  const [liveDisplayMode, setLiveDisplayMode] = useState<'fullscreen' | 'minimized'>('fullscreen');
  const [uiSpotlight, setUiSpotlight] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    labelAr: string;
  } | null>(null);
  const [, setLastUiActionBadge] = useState('');
  const spotlightTimerRef = useRef<number | null>(null);
  const lastNarrateSentAtRef = useRef<number>(0);
  const lastAssistantAudioAtRef = useRef<number>(0);
  const lastMicVoiceAtRef = useRef<number>(0);
  const outputTurnActiveRef = useRef<boolean>(false);
  const speakFallbackRef = useRef<(text: string) => Promise<void> | void>(async () => {});
  const runLiveUiDirectiveRef = useRef<
    (directive: LiveUiActionDirective, waitMs: number) => Promise<void>
  >(async () => {});

  const updateSpeakingState = useCallback((next: boolean) => {
    if (!next && isSpeakingRef.current) {
      lastAssistantAudioAtRef.current = Date.now();
    }
    if (isSpeakingRef.current === next) return;
    isSpeakingRef.current = next;
    if (next) {
      lastAssistantAudioAtRef.current = Date.now();
    }
    if (mountedRef.current) {
      setIsSpeaking(next);
    }
  }, []);

  const appendLog = useCallback((role: 'user' | 'assistant', text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const nowTime = new Date().toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' });
    setTranscriptLog((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role && last.text === clean) return prev;
      return [...prev.slice(-29), { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, role, text: clean, time: nowTime }];
    });
  }, []);

  // Visual Interactive Cards (Browse Catalog, Daily Briefing, Payment Reminder)
  const [browseItems, setBrowseItems] = useState<LiveBrowseItem[]>([]);
  const [briefingItems, setBriefingItems] = useState<LiveBriefingItem[]>([]);
  const [reminderInfo, setReminderInfo] = useState<LivePaymentReminderInfo | null>(null);
  const [copiedReminder, setCopiedReminder] = useState(false);

  // Editable Draft state (only revealed when assistant prepares a draft)
  const [draft, setDraft] = useState<LiveActionDraft | null>(null);
  const [orderQty, setOrderQty] = useState(1);
  const [draftGov, setDraftGov] = useState(
    currentUser.governorate || governorates[0]?.name || 'أمانة العاصمة'
  );
  const [draftDist, setDraftDist] = useState(
    currentUser.district || governorates[0]?.districts[0] || 'السبعين'
  );
  const [draftAddress, setDraftAddress] = useState(currentUser.savedAddress || '');
  const [payFromWallet, setPayFromWallet] = useState(false);
  const [selectedPayMethod, setSelectedPayMethod] = useState<WalletProvider>('cod');
  const [paymentRef, setPaymentRef] = useState('');

  // Craft & Transport editable fields
  const [craftTitle, setCraftTitle] = useState('');
  const [craftDesc, setCraftDesc] = useState('');
  const [craftUrgency, setCraftUrgency] = useState<'normal' | 'urgent' | 'emergency'>('normal');
  const [craftPrefDate, setCraftPrefDate] = useState('');
  const [craftPrefSlot, setCraftPrefSlot] = useState('');
  const [trVehicle, setTrVehicle] = useState<TransportVehicleType>('sedan');
  const [trCargoTitle, setTrCargoTitle] = useState('');
  const [trDropoffGov, setTrDropoffGov] = useState(
    currentUser.governorate || governorates[0]?.name || 'أمانة العاصمة'
  );
  const [trDropoffDist, setTrDropoffDist] = useState(
    currentUser.district || governorates[0]?.districts[0] || 'السبعين'
  );
  const [trDropoffAddr, setTrDropoffAddr] = useState('');

  // Completion & tracking receipt
  const [receipt, setReceipt] = useState<LiveCompletedReceipt | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [walletBalanceYer, setWalletBalanceYer] = useState(currentUser.walletBalance);

  useEffect(() => {
    setWalletBalanceYer(currentUser.walletBalance);
  }, [currentUser.walletBalance]);

  useEffect(() => {
    onStateMutatedRef.current = onStateMutated;
    onNavigateSectionRef.current = onNavigateSection;
    onNavigateAdminTabRef.current = onNavigateAdminTab;
    onCloseDrawerRef.current = onCloseDrawer;
    welcomeMessageRef.current = welcomeMessage;
  }, [onStateMutated, onNavigateSection, onNavigateAdminTab, onCloseDrawer, welcomeMessage]);

  useEffect(() => {
    if (!cloudLiveReady || !activeScreen) return;
    const contextKey = `${activeScreen}|${activeAdminTab || ''}`;
    if (lastContextSentRef.current === contextKey) return;
    const timer = window.setTimeout(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN && cloudLiveReadyRef.current) {
        try {
          lastContextSentRef.current = contextKey;
          wsRef.current.send(
            JSON.stringify({
              type: 'context_update',
              activeSection: activeScreen,
              activeAdminTab: activeAdminTab || undefined,
            })
          );
        } catch {
          // Ignore transient WS send error
        }
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [cloudLiveReady, activeScreen, activeAdminTab]);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    selectedPersonaIdRef.current = selectedPersonaId;
  }, [selectedPersonaId]);

  useEffect(() => {
    return () => {
      if (spotlightTimerRef.current !== null) {
        window.clearTimeout(spotlightTimerRef.current);
      }
    };
  }, []);

  const triggerUiSpotlight = useCallback(
    (rect: { left: number; top: number; width: number; height: number }, labelAr: string) => {
      setUiSpotlight({ ...rect, labelAr });
      setLastUiActionBadge(labelAr);
      if (spotlightTimerRef.current !== null) {
        window.clearTimeout(spotlightTimerRef.current);
      }
      spotlightTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) setUiSpotlight(null);
      }, 2100);
    },
    []
  );

  const runLiveUiDirective = useCallback(
    async (directive: LiveUiActionDirective, waitAfterNavMs: number) => {
      const report = await executeLiveUiDirectiveInDom(directive, {
        waitMsBeforeSearch: waitAfterNavMs,
        onSpotlight: triggerUiSpotlight,
      });
      setLastUiActionBadge(
        report.ok
          ? report.matchedLabel
            ? `نُفّذ: ${report.matchedLabel}`
            : report.actionSummaryAr
          : 'مطلوب تحديد أدق'
      );
      setAssistantCaption(report.actionSummaryAr);
      appendLog('assistant', report.actionSummaryAr);
      if (
        cloudLiveReadyRef.current &&
        wsRef.current?.readyState === WebSocket.OPEN &&
        !speakerMutedRef.current
      ) {
        lastNarrateSentAtRef.current = Date.now();
        wsRef.current.send(JSON.stringify({ type: 'narrate', text: report.actionSummaryAr }));
      } else {
        void speakFallbackRef.current(report.actionSummaryAr);
      }
    },
    [appendLog, triggerUiSpotlight]
  );

  useEffect(() => {
    runLiveUiDirectiveRef.current = runLiveUiDirective;
  }, [runLiveUiDirective]);

  const stopFallbackSpeech = useCallback(() => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (ttsAudioRef.current) {
      try {
        ttsAudioRef.current.pause();
        ttsAudioRef.current.src = '';
      } catch {}
      ttsAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    updateSpeakingState(false);
  }, [updateSpeakingState]);

  const clearQueuedPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {}
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    updateSpeakingState(false);
  }, [updateSpeakingState]);

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
    if (speakerMuted) {
      clearQueuedPlayback();
      stopFallbackSpeech();
    }
  }, [speakerMuted, clearQueuedPlayback, stopFallbackSpeech]);

  useEffect(() => {
    drivingModeRef.current = drivingMode;
  }, [drivingMode]);

  const speakFallbackArabic = useCallback(
    async (text: string) => {
      const clean =
        formatReplyForVoiceSpeech(text, activeDialect, 480) ||
        text.trim().slice(0, 480);
      if (!clean || speakerMutedRef.current || cloudLiveReadyRef.current || !mountedRef.current) {
        return;
      }
      stopFallbackSpeech();
      const controller = new AbortController();
      ttsAbortRef.current = controller;
      updateSpeakingState(true);

      try {
        await playArabicSpeech({
          text: clean,
          personaId: activePersona.id,
          voiceName: activePersona.voiceName,
          dialect: activeDialect,
          stylePrompt: activePersona.ttsStylePrompt,
          ttsModel: activeAiSettings.ttsModel,
          speechRate: getStoredVoiceSpeed(),
          pitch: activePersona.pitch ?? (activePersona.gender === 'female' ? 1.14 : 0.76),
          gender: activePersona.gender,
          speechEngine: activeAiSettings.speechEngine,
          preferGeminiNeural: activeAiSettings.useServerGeminiTts,
          signal: controller.signal,
          onAudioElement: (el) => {
            ttsAudioRef.current = el;
          },
          onStart: () => {
            if (mountedRef.current) updateSpeakingState(true);
          },
          onEnded: () => {
            if (mountedRef.current) {
              updateSpeakingState(false);
              if (drivingModeRef.current && !micMutedRef.current && !cloudLiveReadyRef.current) {
                window.setTimeout(() => {
                  if (mountedRef.current && drivingModeRef.current) {
                    startSpeechRecognitionRef.current?.();
                  }
                }, 180);
              }
            }
          },
        });
      } catch {
        // Silently ignore browser autoplay/no-audio restrictions
      } finally {
        if (ttsAbortRef.current === controller) {
          ttsAbortRef.current = null;
        }
        ttsAudioRef.current = null;
        if (mountedRef.current && activeSourcesRef.current.size === 0) {
          updateSpeakingState(false);
        }
      }
    },
    [activeAiSettings, activeDialect, activePersona, stopFallbackSpeech, updateSpeakingState]
  );

  useEffect(() => {
    speakFallbackRef.current = speakFallbackArabic;
  }, [speakFallbackArabic]);

  const hydrateDraftIntoForm = useCallback((nextDraft: LiveActionDraft) => {
    setDraft(nextDraft);
    setReceipt(null);
    setReminderInfo(null);
    setActionError('');
    setPaymentRef('');
    if (nextDraft.kind === 'order') {
      setOrderQty(nextDraft.items[0]?.qty || 1);
      setDraftGov(nextDraft.dropoffGovernorate);
      setDraftDist(nextDraft.dropoffDistrict);
      setDraftAddress(nextDraft.dropoffAddress);
      if (nextDraft.canPayFromWallet && !nextDraft.codEligible) {
        setPayFromWallet(true);
      } else {
        setPayFromWallet(false);
        setSelectedPayMethod(
          nextDraft.codEligible ? 'cod' : nextDraft.availablePaymentMethods[0]?.code || 'jaib'
        );
      }
    } else if (nextDraft.kind === 'craft_quote') {
      setCraftTitle(nextDraft.problemTitle);
      setCraftDesc(nextDraft.problemDescription);
      setCraftUrgency(nextDraft.urgency);
      setCraftPrefDate(nextDraft.preferredDate || '');
      setCraftPrefSlot(nextDraft.preferredSlot || '');
      setDraftGov(nextDraft.governorate);
      setDraftDist(nextDraft.district);
      setDraftAddress(nextDraft.address);
    } else if (nextDraft.kind === 'transport') {
      setTrVehicle(nextDraft.vehicleType);
      setTrCargoTitle(nextDraft.cargoTitle);
      setDraftGov(nextDraft.pickupGovernorate);
      setDraftDist(nextDraft.pickupDistrict);
      setDraftAddress(nextDraft.pickupAddress);
      setTrDropoffGov(nextDraft.dropoffGovernorate);
      setTrDropoffDist(nextDraft.dropoffDistrict);
      setTrDropoffAddr(nextDraft.dropoffAddress);
      setPayFromWallet(false);
      setSelectedPayMethod('cod');
    } else if (nextDraft.kind === 'wallet_topup') {
      setSelectedPayMethod(nextDraft.walletProvider);
      setPaymentRef(nextDraft.referenceCode || '');
    }
  }, []);

  const play24kPcmChunk = useCallback(async (base64Pcm: string) => {
    if (speakerMutedRef.current || !base64Pcm || !mountedRef.current) return;
    const samples = base64ToPcm16Float32(base64Pcm);
    if (samples.length === 0) return;

    if (!playbackCtxRef.current || playbackCtxRef.current.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      playbackCtxRef.current = new AudioCtx({ sampleRate: 24000 });
      nextStartTimeRef.current = 0;
    }
    const ctx = playbackCtxRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => undefined);
    }
    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    const startAt = Math.max(ctx.currentTime + 0.008, nextStartTimeRef.current);
    nextStartTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.add(source);
    updateSpeakingState(true);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0 && mountedRef.current) {
        updateSpeakingState(false);
      }
    };
    source.start(startAt);
  }, [updateSpeakingState]);

  const cleanupRecorderVad = useCallback(() => {
    if (vadRafRef.current !== null) {
      window.cancelAnimationFrame(vadRafRef.current);
      vadRafRef.current = null;
    }
    if (vadCtxRef.current) {
      try {
        void vadCtxRef.current.close();
      } catch {}
      vadCtxRef.current = null;
    }
  }, []);

  const stopServerRecorderFallback = useCallback(() => {
    cleanupRecorderVad();
    if (recorderTimerRef.current !== null) {
      window.clearTimeout(recorderTimerRef.current);
      recorderTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    if (recorderStreamRef.current) {
      for (const track of recorderStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {}
      }
      recorderStreamRef.current = null;
    }
    setIsRecorderActive(false);
  }, [cleanupRecorderVad]);

  const stopLiveVoiceSession = useCallback(() => {
    liveSessionWantedRef.current = false;
    if (liveReconnectTimerRef.current !== null) {
      window.clearTimeout(liveReconnectTimerRef.current);
      liveReconnectTimerRef.current = null;
    }
    liveReconnectAttemptsRef.current = 0;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    setIsSpeechRecActive(false);
    stopServerRecorderFallback();

    try {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'stop' }));
      }
    } catch {}
    try {
      wsRef.current?.close();
    } catch {}
    wsRef.current = null;

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {}
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (captureCtxRef.current) {
      try {
        void captureCtxRef.current.close();
      } catch {}
      captureCtxRef.current = null;
    }
    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {}
      }
      micStreamRef.current = null;
    }
    setHasMicStream(false);
    clearQueuedPlayback();
    stopFallbackSpeech();
    if (playbackCtxRef.current) {
      try {
        void playbackCtxRef.current.close();
      } catch {}
      playbackCtxRef.current = null;
    }
    cloudLiveReadyRef.current = false;
    setCloudLiveReady(false);
    setConnState('idle');
  }, [clearQueuedPlayback, stopFallbackSpeech, stopServerRecorderFallback]);

  const attachMicrophoneToLiveWs = useCallback(async (opts?: { showErrors?: boolean }): Promise<boolean> => {
    if (micStreamRef.current && captureCtxRef.current && processorRef.current) {
      setHasMicStream(true);
      setMicMuted(false);
      return true;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('NO_MEDIA_DEVICES');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      micStreamRef.current = stream;
      setHasMicStream(true);
      setMicMuted(false);
      setActionError('');

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const captureCtx = new AudioCtx({ sampleRate: 16000 });
      captureCtxRef.current = captureCtx;
      if (captureCtx.state === 'suspended') {
        await captureCtx.resume().catch(() => undefined);
      }
      const source = captureCtx.createMediaStreamSource(stream);
      const processor = captureCtx.createScriptProcessor(1024, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (audioEvent) => {
        if (micMutedRef.current) return;
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
        const now = Date.now();
        // Echo gate: avoid feeding assistant speaker audio back into Gemini Live VAD
        if (isSpeakingRef.current || now - lastAssistantAudioAtRef.current < 280) {
          return;
        }
        const rawPcm = audioEvent.inputBuffer.getChannelData(0);
        const pcm16k = resampleTo16kHz(rawPcm, captureCtx.sampleRate);
        let sumSq = 0;
        for (let i = 0; i < pcm16k.length; i += 1) {
          sumSq += pcm16k[i] * pcm16k[i];
        }
        const rms = Math.sqrt(sumSq / Math.max(1, pcm16k.length));
        if (rms > 0.008) {
          lastMicVoiceAtRef.current = now;
        } else if (now - lastMicVoiceAtRef.current > 420) {
          return;
        }
        const b64 = pcm16FloatToBase64(pcm16k);
        if (b64) {
          wsRef.current.send(JSON.stringify({ type: 'audio', data: b64 }));
        }
      };

      source.connect(processor);
      processor.connect(captureCtx.destination);

      if (cloudLiveReadyRef.current) {
        setVoiceHint('متصل صوتياً الآن (مجاني) — تكلّم مباشرة');
      }
      return true;
    } catch (err) {
      if (opts?.showErrors && mountedRef.current) {
        const rawErr =
          err instanceof DOMException
            ? err.name
            : err instanceof Error
              ? err.message
              : '';
        const info = classifyLiveVoiceError(rawErr);
        setVoiceHint(info.hintAr);
        setActionError(info.messageAr);
      }
      return false;
    }
  }, []);

  const hydrateDraftIntoFormRef = useRef(hydrateDraftIntoForm);
  const play24kPcmChunkRef = useRef(play24kPcmChunk);
  const clearQueuedPlaybackRef = useRef(clearQueuedPlayback);
  const stopFallbackSpeechRef = useRef(stopFallbackSpeech);
  const speakFallbackArabicRef = useRef(speakFallbackArabic);
  const stopLiveVoiceSessionRef = useRef(stopLiveVoiceSession);

  const scheduleLiveReconnect = useCallback(() => {
    if (
      !mountedRef.current ||
      !liveSessionWantedRef.current ||
      liveReconnectTimerRef.current !== null
    ) {
      return;
    }
    const delayMs = computeLiveReconnectDelay(liveReconnectAttemptsRef.current);
    liveReconnectAttemptsRef.current += 1;
    setConnState('reconnecting');
    setVoiceHint(`انقطع اتصال Live؛ إعادة المحاولة خلال ${Math.ceil(delayMs / 1000)} ثوانٍ...`);
    liveReconnectTimerRef.current = window.setTimeout(() => {
      liveReconnectTimerRef.current = null;
      if (!mountedRef.current || !liveSessionWantedRef.current) return;
      const previousSocket = wsRef.current;
      wsRef.current = null;
      try {
        previousSocket?.close();
      } catch {}
      void startLiveVoiceSessionRef.current?.();
    }, delayMs);
  }, []);

  useEffect(() => {
    hydrateDraftIntoFormRef.current = hydrateDraftIntoForm;
    play24kPcmChunkRef.current = play24kPcmChunk;
    clearQueuedPlaybackRef.current = clearQueuedPlayback;
    stopFallbackSpeechRef.current = stopFallbackSpeech;
    speakFallbackArabicRef.current = speakFallbackArabic;
    stopLiveVoiceSessionRef.current = stopLiveVoiceSession;
  }, [
    hydrateDraftIntoForm,
    play24kPcmChunk,
    clearQueuedPlayback,
    stopFallbackSpeech,
    speakFallbackArabic,
    stopLiveVoiceSession,
  ]);

  const startLiveVoiceSession = useCallback(async (forceReconnect = false) => {
    liveSessionWantedRef.current = true;
    if (liveReconnectTimerRef.current !== null) {
      if (!forceReconnect) return;
      window.clearTimeout(liveReconnectTimerRef.current);
      liveReconnectTimerRef.current = null;
    }
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      if (!forceReconnect) return;
      const previousSocket = wsRef.current;
      wsRef.current = null;
      try {
        previousSocket.close();
      } catch {}
    }

    setConnState('connecting');
    setVoiceHint('جاري الاتصال بالصوت المباشر...');

    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams();
      if (selectedPersonaIdRef.current) qs.set('personaId', selectedPersonaIdRef.current);
      const wsUrl = `${proto}//${window.location.host}/ws/ai-live${qs.toString() ? `?${qs.toString()}` : ''}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!mountedRef.current) return;
        // Opportunistically attach microphone without ever blocking the Live WebSocket
        void attachMicrophoneToLiveWs({ showErrors: false });
      };

      ws.onmessage = (evt) => {
        if (!mountedRef.current) return;
        try {
          const msg = JSON.parse(String(evt.data || '{}')) as {
            type?: string;
            data?: string;
            text?: string;
            message?: string;
            draft?: LiveActionDraft;
            receipt?: LiveCompletedReceipt;
            browseItems?: LiveBrowseItem[];
            briefingItems?: LiveBriefingItem[];
            reminderInfo?: LivePaymentReminderInfo;
            navigationTarget?: LiveNavigationTarget;
            uiAction?: LiveUiActionDirective;
            walletBalance?: number;
            reply?: string;
          };
          if (msg.type === 'live_ready') {
            liveReconnectAttemptsRef.current = 0;
            cloudLiveReadyRef.current = true;
            hasGreetedRef.current = true;
            setCloudLiveReady(true);
            setEngineBadge('gemini_live');
            setConnState('live');
            setVoiceHint(
              micStreamRef.current
                ? 'صوت مباشر ثنائي الاتجاه — تكلّم مباشرة'
                : 'متصل بالصوت المباشر — اضغط الميكروفون أو اكتب طلبك'
            );
            stopFallbackSpeechRef.current();
          } else if (msg.type === 'persona_switched') {
            setVoiceHint('تم تبديل الشخصية واللهجة داخل الجلسة مباشرة');
          } else if (msg.type === 'audio' && msg.data) {
            lastAssistantAudioAtRef.current = Date.now();
            void play24kPcmChunkRef.current(msg.data);
          } else if (msg.type === 'interrupted') {
            outputTurnActiveRef.current = false;
            clearQueuedPlaybackRef.current();
          } else if (msg.type === 'turn_complete') {
            outputTurnActiveRef.current = false;
            setActionBusy(false);
            if (mountedRef.current) setVoiceHint('كنز لايف جاهز للمساعدة');
          } else if (msg.type === 'input_transcript' && msg.text) {
            outputTurnActiveRef.current = false;
            setLastUserUtterance(msg.text.trim());
          } else if (msg.type === 'output_transcript' && msg.text) {
            // Suppress immediate TTS narration echoes when a deterministic action caption was just rendered
            if (lastNarrateSentAtRef.current > 0 && Date.now() - lastNarrateSentAtRef.current < 5500) {
              return;
            }
            const chunk = msg.text;
            const isContinuation = outputTurnActiveRef.current;
            outputTurnActiveRef.current = true;
            setAssistantCaption((prev) => {
              if (!isContinuation || !prev) {
                return chunk.trim();
              }
              const sep = /^\s/.test(chunk) || /\s$/.test(prev) ? '' : ' ';
              return `${prev}${sep}${chunk}`.replace(/\s+/g, ' ').trim();
            });
          } else if (msg.type === 'live_draft' && msg.draft) {
            hydrateDraftIntoFormRef.current(msg.draft);
            if (msg.reply) setAssistantCaption(msg.reply);
          } else if (msg.type === 'live_browse' && Array.isArray(msg.browseItems)) {
            setBrowseItems(msg.browseItems);
            if (msg.reply) setAssistantCaption(msg.reply);
          } else if (msg.type === 'live_briefing' && Array.isArray(msg.briefingItems)) {
            setBriefingItems(msg.briefingItems);
            if (msg.reply) setAssistantCaption(msg.reply);
          } else if (msg.type === 'live_reminder' && msg.reminderInfo) {
            setReminderInfo(msg.reminderInfo);
            if (msg.reply) setAssistantCaption(msg.reply);
          } else if (msg.type === 'live_ui_action' && msg.uiAction) {
            setLiveDisplayMode('minimized');
            let didNavigate = false;
            if (msg.navigationTarget) {
              didNavigate = true;
              if (
                msg.navigationTarget.section === 'admin' &&
                msg.navigationTarget.adminTab &&
                onNavigateAdminTabRef.current
              ) {
                onNavigateAdminTabRef.current(msg.navigationTarget.adminTab);
              } else {
                onNavigateSectionRef.current?.(msg.navigationTarget.section as AppSection);
              }
            }
            if (msg.reply) setAssistantCaption(msg.reply);
            void runLiveUiDirectiveRef.current(msg.uiAction, didNavigate ? 140 : 0);
          } else if (msg.type === 'live_navigate' && msg.navigationTarget) {
            if (msg.navigationTarget.section === 'admin' && msg.navigationTarget.adminTab && onNavigateAdminTabRef.current) {
              onNavigateAdminTabRef.current(msg.navigationTarget.adminTab);
            } else {
              onNavigateSectionRef.current?.(msg.navigationTarget.section as AppSection);
            }
            setLiveDisplayMode('minimized');
            const navMsg = msg.reply || `تم الانتقال إلى ${msg.navigationTarget.labelAr}. أنا معك هنا عبر الأيقونة.`;
            setAssistantCaption(navMsg);
            setLastUiActionBadge(`الواجهة: ${msg.navigationTarget.labelAr}`);
          } else if (msg.type === 'live_completed' && msg.receipt) {
            setDraft(null);
            setReceipt(msg.receipt);
            if (typeof msg.walletBalance === 'number') {
              setWalletBalanceYer(msg.walletBalance);
            }
            if (msg.reply) setAssistantCaption(msg.reply);
            void onStateMutatedRef.current?.();
          } else if (msg.type === 'fallback_mode' || msg.type === 'error') {
            cloudLiveReadyRef.current = false;
            setCloudLiveReady(false);
            setEngineBadge('sovereign_continuous');
            setConnState('idle');
            setActionBusy(false);
            setVoiceHint('الوضع السيادي المستمر (مجاني) — تكلّم أو اكتب');
            if (!hasGreetedRef.current) {
              hasGreetedRef.current = true;
              void speakFallbackArabicRef.current(welcomeMessageRef.current);
            }
          } else if (msg.type === 'live_closed') {
            cloudLiveReadyRef.current = false;
            setCloudLiveReady(false);
            setEngineBadge('sovereign_continuous');
            scheduleLiveReconnect();
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        if (!mountedRef.current || wsRef.current !== ws) return;
        cloudLiveReadyRef.current = false;
        setCloudLiveReady(false);
        setEngineBadge('sovereign_continuous');
        setActionBusy(false);
        wsRef.current = null;
        scheduleLiveReconnect();
      };

      ws.onclose = () => {
        if (!mountedRef.current || !liveSessionWantedRef.current || wsRef.current !== ws) return;
        cloudLiveReadyRef.current = false;
        setCloudLiveReady(false);
        setEngineBadge('sovereign_continuous');
        setActionBusy(false);
        wsRef.current = null;
        scheduleLiveReconnect();
      };
    } catch {
      if (!mountedRef.current) return;
      setEngineBadge('sovereign_continuous');
      setConnState('idle');
      setVoiceHint('الوضع السيادي المستمر (مجاني) — تحدث أو اكتب طلبك');
    }
  }, [attachMicrophoneToLiveWs, scheduleLiveReconnect]);

  useEffect(() => {
    startLiveVoiceSessionRef.current = startLiveVoiceSession;
  }, [startLiveVoiceSession]);

  // Auto-open live voice and greet once on mount without tearing down on parent polls
  useEffect(() => {
    mountedRef.current = true;
    hasGreetedRef.current = false;
    void startLiveVoiceSession();
    const greetTimer = window.setTimeout(() => {
      if (mountedRef.current && !cloudLiveReadyRef.current && !hasGreetedRef.current) {
        hasGreetedRef.current = true;
        void speakFallbackArabicRef.current(welcomeMessageRef.current);
      }
    }, 1600);

    return () => {
      mountedRef.current = false;
      window.clearTimeout(greetTimer);
      actionAbortRef.current?.abort();
      actionAbortRef.current = null;
      stopLiveVoiceSessionRef.current();
    };
  }, [startLiveVoiceSession]);

  const callLiveActionApi = useCallback(
    async (payload: Record<string, unknown>, signal?: AbortSignal) => {
      const token = getSessionToken();
      const res = await fetch('/api/ai/live/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        signal,
        body: JSON.stringify({
          currencyCode: activeCurrency,
          personaId: activePersona.id,
          activeScreen: activeScreen || undefined,
          activeAdminTab: activeAdminTab || undefined,
          ...payload,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        reply?: string;
        draft?: LiveActionDraft;
        receipt?: LiveCompletedReceipt;
        browseItems?: LiveBrowseItem[];
        briefingItems?: LiveBriefingItem[];
        reminderInfo?: LivePaymentReminderInfo;
        navigationTarget?: LiveNavigationTarget;
        uiAction?: LiveUiActionDirective;
        walletBalance?: number;
      };
      if (!res.ok) {
        throw new Error(json.error || json.reply || 'تعذر تنفيذ الإجراء المطلوب.');
      }
      return json;
    },
    [activeCurrency, activePersona.id, activeScreen, activeAdminTab]
  );

  const applyActionResult = useCallback(
    async (data: Awaited<ReturnType<typeof callLiveActionApi>>) => {
      if (Array.isArray(data.browseItems)) {
        setDraft(null);
        setReceipt(null);
        setReminderInfo(null);
        setBrowseItems(data.browseItems);
        setBriefingItems([]);
      }
      if (Array.isArray(data.briefingItems)) {
        setDraft(null);
        setReceipt(null);
        setReminderInfo(null);
        setBriefingItems(data.briefingItems);
        setBrowseItems([]);
      }
      if (data.reminderInfo) {
        setDraft(null);
        setReceipt(null);
        setBrowseItems([]);
        setBriefingItems([]);
        setReminderInfo(data.reminderInfo);
      }
      if (data.draft) {
        setBrowseItems([]);
        setBriefingItems([]);
        hydrateDraftIntoForm(data.draft);
      }
      if (data.receipt) {
        setDraft(null);
        setBrowseItems([]);
        setBriefingItems([]);
        setReminderInfo(null);
        setReceipt(data.receipt);
        if (typeof data.walletBalance === 'number') {
          setWalletBalanceYer(data.walletBalance);
        }
        void onStateMutated?.();
      }
      if (data.uiAction) {
        setLiveDisplayMode('minimized');
        let didNavigate = false;
        if (data.navigationTarget) {
          didNavigate = true;
          if (data.navigationTarget.storeId && onSelectMatch) {
            onSelectMatch({
              kind: 'store',
              id: data.navigationTarget.storeId,
              title: data.navigationTarget.labelAr,
              subtitle: '',
              reason: 'الانتقال المباشر من لايف',
            });
          } else if (
            data.navigationTarget.section === 'admin' &&
            data.navigationTarget.adminTab &&
            onNavigateAdminTab
          ) {
            onNavigateAdminTab(data.navigationTarget.adminTab);
          } else {
            onNavigateSection?.(data.navigationTarget.section as AppSection);
          }
        }
        await runLiveUiDirective(data.uiAction, didNavigate ? 140 : 0);
        return;
      }
      if (data.navigationTarget) {
        if (data.navigationTarget.storeId && onSelectMatch) {
          onSelectMatch({
            kind: 'store',
            id: data.navigationTarget.storeId,
            title: data.navigationTarget.labelAr,
            subtitle: '',
            reason: 'الانتقال المباشر من لايف',
          });
        } else if (
          data.navigationTarget.section === 'admin' &&
          data.navigationTarget.adminTab &&
          onNavigateAdminTab
        ) {
          onNavigateAdminTab(data.navigationTarget.adminTab);
        } else {
          onNavigateSection?.(data.navigationTarget.section as AppSection);
        }
        setLiveDisplayMode('minimized');
        const navReply =
          data.reply ||
          `تم فتح ${data.navigationTarget.labelAr}. أنا مستمر معك هنا في الخلفية.`;
        setLastUiActionBadge(`الواجهة: ${data.navigationTarget.labelAr}`);
        setAssistantCaption(navReply);
        setFeedbackState('idle');
        appendLog('assistant', navReply);
        if (cloudLiveReadyRef.current && wsRef.current?.readyState === WebSocket.OPEN && !speakerMutedRef.current) {
          lastNarrateSentAtRef.current = Date.now();
          wsRef.current.send(JSON.stringify({ type: 'narrate', text: navReply }));
        } else {
          void speakFallbackArabic(navReply);
        }
        return;
      }
      if (data.reply) {
        setAssistantCaption(data.reply);
        setFeedbackState('idle');
        appendLog('assistant', data.reply);
        if (cloudLiveReadyRef.current && wsRef.current?.readyState === WebSocket.OPEN && !speakerMutedRef.current) {
          lastNarrateSentAtRef.current = Date.now();
          wsRef.current.send(JSON.stringify({ type: 'narrate', text: data.reply }));
        } else {
          void speakFallbackArabic(data.reply);
        }
      }
    },
    [
      appendLog,
      hydrateDraftIntoForm,
      onNavigateAdminTab,
      onNavigateSection,
      onSelectMatch,
      onStateMutated,
      runLiveUiDirective,
      speakFallbackArabic,
    ]
  );

  const handleSelectBrowseItem = async (item: LiveBrowseItem) => {
    if (actionBusy) return;
    setActionError('');
    if (item.actionType === 'buy') {
      setActionBusy(true);
      try {
        const res = await callLiveActionApi({
          action: 'prepare_purchase_draft',
          productId: item.id,
          quantity: 1,
        });
        await applyActionResult(res);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'تعذر تجهيز الطلب.');
      } finally {
        setActionBusy(false);
      }
      return;
    }
    if (item.actionType === 'book_craft') {
      setActionBusy(true);
      try {
        const res = await callLiveActionApi({
          action: 'prepare_craft_draft',
          storeId: item.storeId || item.id,
          query: item.title,
        });
        await applyActionResult(res);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'تعذر تجهيز الحجز.');
      } finally {
        setActionBusy(false);
      }
      return;
    }
    if (item.actionType === 'open_healthcare') {
      onNavigateSection?.('healthcare');
      setLiveDisplayMode('minimized');
      setLastUiActionBadge('الواجهة: المستشفيات والعيادات');
      setAssistantCaption(`تم فتح دليل المستشفيات والعيادات ويمكنك البحث عن «${item.title}» أو حجز موعد مباشرة.`);
      return;
    }
    if (item.actionType === 'open_job') {
      onNavigateSection?.('jobs');
      setLiveDisplayMode('minimized');
      setLastUiActionBadge('الواجهة: بوابة الوظائف');
      setAssistantCaption(`تم فتح بوابة الوظائف أمامك ويمكنك البحث أو التقديم على «${item.title}».`);
      return;
    }
    if (item.actionType === 'open_admin_tab' || item.actionType === 'open_dev_note') {
      if (item.adminTab && onNavigateAdminTab) {
        onNavigateAdminTab(item.adminTab);
        setLiveDisplayMode('minimized');
        setLastUiActionBadge(`تبويب الإدارة: ${item.title}`);
        setAssistantCaption(`تم الانتقال لتبويب «${item.title}» في لوحة الإدارة.`);
        return;
      }
      if (item.section) {
        onNavigateSection?.(item.section as AppSection);
        setLiveDisplayMode('minimized');
        return;
      }
    }
    if (onSelectMatch) {
      onSelectMatch({
        kind:
          item.actionType === 'open_haraj'
            ? 'haraj'
            : item.actionType === 'open_real_estate'
              ? 'real_estate'
              : 'store',
        id: item.storeId || item.id,
        title: item.title,
        subtitle: item.subtitle,
        price: item.priceYer,
        reason: 'تم الاختيار من استعراض لايف',
      });
      setLiveDisplayMode('minimized');
      setLastUiActionBadge(`عرض: ${item.title}`);
      setAssistantCaption(`تم فتح «${item.title}» على الواجهة الحية.`);
    }
  };

  const handleReportFeedback = useCallback(async () => {
    const query = lastUserUtterance.trim();
    if (!query || feedbackState === 'sending' || feedbackState === 'sent') return;
    setFeedbackState('sending');
    try {
      const token = getSessionToken();
      const res = await fetch('/api/ai/sovereign/gaps/report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          query,
          domain: 'storefront',
          source: 'kanz_live',
          replyPreview: assistantCaption.slice(0, 220),
          note: `طلب تحسين إجابة من كنز لايف (${activePersona.name})`,
        }),
      });
      setFeedbackState(res.ok ? 'sent' : 'error');
    } catch {
      setFeedbackState('error');
    }
  }, [activePersona.name, assistantCaption, feedbackState, lastUserUtterance]);

  const handleSubmitCommand = useCallback(
    async (rawCommand: string) => {
      const clean = rawCommand.trim();
      if (!clean) return;
      hasGreetedRef.current = true;
      // Instant barge-in & stale request cancellation so follow-up commands feel immediate
      actionAbortRef.current?.abort();
      const controller = new AbortController();
      actionAbortRef.current = controller;
      const seq = ++latestActionSeqRef.current;
      outputTurnActiveRef.current = false;
      clearQueuedPlayback();
      stopFallbackSpeech();

      setCommandInput('');
      setActionError('');
      setLastUserUtterance(clean);
      setFeedbackState('idle');
      appendLog('user', clean);

      const currentDraft = draftRef.current;
      setActionBusy(true);
      let waitingForLiveTurn = false;
      try {
        if (
          !currentDraft &&
          cloudLiveReadyRef.current &&
          wsRef.current?.readyState === WebSocket.OPEN
        ) {
          try {
            lastNarrateSentAtRef.current = 0;
            wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
            waitingForLiveTurn = true;
            setVoiceHint('كنز لايف يعالج طلبك...');
            return;
          } catch {
            // Fall back to the deterministic action route if the live socket closes during send.
          }
        }

        const draftConfirmPayload =
          currentDraft?.kind === 'order'
            ? {
                activeDraft: {
                  ...currentDraft,
                  items: currentDraft.items.map((item, idx) => ({
                    productId: item.productId,
                    qty: idx === 0 ? orderQty : item.qty,
                  })),
                  dropoffGovernorate: draftGov,
                  dropoffDistrict: draftDist,
                  dropoffAddress: draftAddress,
                  paymentMethod: payFromWallet ? 'cod' : selectedPayMethod,
                  paymentReference: paymentRef.trim() || undefined,
                  payFromWallet,
                },
              }
            : currentDraft?.kind === 'craft_quote'
              ? {
                  activeDraft: {
                    ...currentDraft,
                    problemTitle: craftTitle.trim() || currentDraft.problemTitle,
                    problemDescription: craftDesc.trim() || currentDraft.problemDescription,
                    governorate: draftGov,
                    district: draftDist,
                    address: draftAddress,
                    preferredDate: craftPrefDate.trim() || currentDraft.preferredDate,
                    preferredSlot: craftPrefSlot.trim() || currentDraft.preferredSlot,
                    urgency: craftUrgency,
                  },
                }
              : currentDraft?.kind === 'transport'
                ? {
                    activeDraft: {
                      ...currentDraft,
                      cargoTitle: trCargoTitle.trim() || currentDraft.cargoTitle,
                      vehicleType: trVehicle,
                      pickupGovernorate: draftGov,
                      pickupDistrict: draftDist,
                      pickupAddress: draftAddress,
                      dropoffGovernorate: trDropoffGov,
                      dropoffDistrict: trDropoffDist,
                      dropoffAddress: trDropoffAddr || currentDraft.dropoffAddress,
                      paymentMethod: payFromWallet ? 'cod' : selectedPayMethod,
                      paymentReference: paymentRef.trim() || undefined,
                      payFromWallet,
                    },
                  }
                : {};

        const data = await callLiveActionApi(
          {
            action: 'interpret_and_prepare',
            command: clean,
            activeDraftKind: currentDraft?.kind || '',
            ...draftConfirmPayload,
          },
          controller.signal
        );

        if (seq !== latestActionSeqRef.current || !mountedRef.current) return;
        await applyActionResult(data);
      } catch (err) {
        if (
          (err instanceof DOMException && err.name === 'AbortError') ||
          controller.signal.aborted ||
          seq !== latestActionSeqRef.current
        ) {
          return;
        }
        const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء معالجة طلبك.';
        setActionError(msg);
        setAssistantCaption(msg);
        if (!cloudLiveReadyRef.current) {
          void speakFallbackArabic(msg);
        }
      } finally {
        if (seq === latestActionSeqRef.current && mountedRef.current && !waitingForLiveTurn) {
          setActionBusy(false);
        }
      }
    },
    [
      appendLog,
      applyActionResult,
      callLiveActionApi,
      clearQueuedPlayback,
      craftDesc,
      craftPrefDate,
      craftPrefSlot,
      craftTitle,
      craftUrgency,
      draftAddress,
      draftDist,
      draftGov,
      orderQty,
      payFromWallet,
      paymentRef,
      selectedPayMethod,
      speakFallbackArabic,
      stopFallbackSpeech,
      trCargoTitle,
      trDropoffAddr,
      trDropoffDist,
      trDropoffGov,
      trVehicle,
    ]
  );

  const handleConfirmActiveDraft = async () => {
    if (!draft || actionBusy) return;
    setActionError('');
    setActionBusy(true);

    try {
      let result: Awaited<ReturnType<typeof callLiveActionApi>>;

      if (draft.kind === 'order') {
        result = await callLiveActionApi({
          action: 'confirm_purchase',
          storeId: draft.storeId,
          items: draft.items.map((item, idx) => ({
            productId: item.productId,
            qty: idx === 0 ? orderQty : item.qty,
          })),
          dropoffGovernorate: draftGov,
          dropoffDistrict: draftDist,
          dropoffAddress: draftAddress,
          paymentMethod: payFromWallet ? 'cod' : selectedPayMethod,
          paymentReference: paymentRef.trim() || undefined,
          payFromWallet,
        });
      } else if (draft.kind === 'craft_quote') {
        result = await callLiveActionApi({
          action: 'confirm_craft_booking',
          storeId: draft.storeId,
          problemTitle: craftTitle.trim() || draft.problemTitle,
          problemDescription: craftDesc.trim() || draft.problemDescription,
          governorate: draftGov,
          district: draftDist,
          address: draftAddress,
          preferredDate: craftPrefDate.trim() || draft.preferredDate,
          preferredSlot: craftPrefSlot.trim() || draft.preferredSlot,
          urgency: craftUrgency,
        });
      } else if (draft.kind === 'transport') {
        result = await callLiveActionApi({
          action: 'confirm_transport_booking',
          cargoTitle: trCargoTitle.trim() || draft.cargoTitle,
          cargoDescription: draft.cargoDescription,
          vehicleType: trVehicle,
          transportType: draft.transportType,
          pickupGovernorate: draftGov,
          pickupDistrict: draftDist,
          pickupAddress: draftAddress,
          dropoffGovernorate: trDropoffGov,
          dropoffDistrict: trDropoffDist,
          dropoffAddress: trDropoffAddr || draft.dropoffAddress,
          recipientName: draft.recipientName,
          recipientPhone: draft.recipientPhone,
          customerBudgetYer: draft.customerBudgetYer,
          paymentMethod: payFromWallet ? 'cod' : selectedPayMethod,
          paymentReference: paymentRef.trim() || undefined,
          payFromWallet,
        });
      } else {
        result = await callLiveActionApi({
          action: 'submit_wallet_topup',
          amount: draft.amountYer,
          walletProvider: selectedPayMethod === 'cod' ? 'jaib' : selectedPayMethod,
          referenceCode: paymentRef.trim(),
        });
      }

      if (result.receipt) {
        setDraft(null);
        setReceipt(result.receipt);
      }
      if (typeof result.walletBalance === 'number') {
        setWalletBalanceYer(result.walletBalance);
      }
      if (result.reply) {
        setAssistantCaption(result.reply);
        if (cloudLiveReadyRef.current && wsRef.current?.readyState === WebSocket.OPEN && !speakerMutedRef.current) {
          wsRef.current.send(JSON.stringify({ type: 'narrate', text: result.reply }));
        } else {
          void speakFallbackArabic(result.reply);
        }
      }
      await Promise.resolve();
      void onStateMutated?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر إتمام التأكيد، يرجى مراجعة البيانات.';
      setActionError(msg);
    } finally {
      setActionBusy(false);
    }
  };

  const handleRefreshReceiptStatus = async () => {
    if (!receipt || actionBusy) return;
    setActionBusy(true);
    setActionError('');
    try {
      const data = await callLiveActionApi({
        action: 'check_live_status',
        trackingCode: receipt.trackingCode,
        entityId: receipt.id,
      });
      if (data.receipt) {
        setReceipt(data.receipt);
      }
      if (data.reply) {
        setAssistantCaption(data.reply);
        if (cloudLiveReadyRef.current && wsRef.current?.readyState === WebSocket.OPEN && !speakerMutedRef.current) {
          wsRef.current.send(JSON.stringify({ type: 'narrate', text: data.reply }));
        } else {
          void speakFallbackArabic(data.reply);
        }
      }
      void onStateMutated?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر تحديث الحالة الآن.');
    } finally {
      setActionBusy(false);
    }
  };

  const startServerRecorderFallback = useCallback(async () => {
    stopFallbackSpeech();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      const info = classifyLiveVoiceError('NO_MEDIA_DEVICES');
      setVoiceHint(info.hintAr);
      setActionError(info.messageAr);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      recorderStreamRef.current = stream;
      recorderChunksRef.current = [];
      const candidateMimes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg',
      ];
      const supportedMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? candidateMimes.find((m) => MediaRecorder.isTypeSupported(m))
          : undefined;
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recorderChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        cleanupRecorderVad();
        if (recorderTimerRef.current !== null) {
          window.clearTimeout(recorderTimerRef.current);
          recorderTimerRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        recorderStreamRef.current = null;
        setIsRecorderActive(false);

        const mimeType = (recorder.mimeType || supportedMime || 'audio/webm').split(';')[0];
        const blob = new Blob(recorderChunksRef.current, { type: mimeType });
        recorderChunksRef.current = [];
        if (blob.size < 256 || !mountedRef.current) {
          setVoiceHint('الوضع السيادي المستمر (مجاني) — لم يُلتقط صوت كافٍ');
          return;
        }

        setVoiceHint('جاري تحليل صوتك بسرعة...');
        const reader = new FileReader();
        reader.onloadend = async () => {
          if (!mountedRef.current) return;
          try {
            const dataUrl = typeof reader.result === 'string' ? reader.result : '';
            const token = getSessionToken();
            const res = await fetch('/api/ai/live/transcribe', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              credentials: 'include',
              body: JSON.stringify({ audioBase64: dataUrl, mimeType }),
            });
            const json = (await res.json()) as { transcript?: string; error?: string };
            if (!res.ok || !json.transcript) {
              throw new Error(json.error || 'لم ألتقط كلاماً واضحاً، حاول مجدداً أو اكتب طلبك.');
            }
            setVoiceHint('الوضع السيادي المستمر (مجاني)');
            void handleSubmitCommand(json.transcript);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'تعذر تحويل التسجيل الصوتي.';
            setActionError(msg);
            setVoiceHint('الوضع السيادي المستمر (مجاني) — اكتب طلبك أو أعد المحاولة');
          }
        };
        reader.readAsDataURL(blob);
      };

      setIsRecorderActive(true);
      setActionError('');
      setVoiceHint('أستمع إليك الآن — يتوقف تلقائياً عند انتهاء كلامك');
      recorder.start();

      // Lightweight silence VAD auto-stop so users don't wait 7.5s after finishing a sentence
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const vadCtx = new AudioCtx();
        vadCtxRef.current = vadCtx;
        const vadSrc = vadCtx.createMediaStreamSource(stream);
        const analyser = vadCtx.createAnalyser();
        analyser.fftSize = 512;
        vadSrc.connect(analyser);
        const timeData = new Float32Array(analyser.fftSize);
        let speechDetected = false;
        let silenceStartedAt = 0;
        const startedAt = performance.now();

        const monitorVad = () => {
          if (mediaRecorderRef.current?.state !== 'recording') return;
          analyser.getFloatTimeDomainData(timeData);
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i += 1) {
            sumSq += timeData[i] * timeData[i];
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          const now = performance.now();
          if (rms > 0.022) {
            speechDetected = true;
            silenceStartedAt = 0;
          } else if (speechDetected && now - startedAt > 900) {
            if (silenceStartedAt === 0) {
              silenceStartedAt = now;
            } else if (now - silenceStartedAt > 750) {
              mediaRecorderRef.current?.stop();
              return;
            }
          }
          vadRafRef.current = window.requestAnimationFrame(monitorVad);
        };
        vadRafRef.current = window.requestAnimationFrame(monitorVad);
      } catch {
        // Ignore if AudioContext VAD isn't available; fallback timer below handles stop
      }

      recorderTimerRef.current = window.setTimeout(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 7500);
    } catch (err) {
      cleanupRecorderVad();
      const rawErr =
        err instanceof DOMException ? err.name : err instanceof Error ? err.message : '';
      const info = classifyLiveVoiceError(rawErr);
      setVoiceHint(info.hintAr);
      setActionError(info.messageAr);
    }
  }, [cleanupRecorderVad, handleSubmitCommand, stopFallbackSpeech]);

  const startBrowserSpeechRecognition = useCallback(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      void startServerRecorderFallback();
      return;
    }

    try {
      stopFallbackSpeech();
      let speechErrored = false;
      const rec = new SpeechRec();
      rec.lang = 'ar-YE';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (evt) => {
        const spoken = evt.results?.[0]?.[0]?.transcript?.trim() || '';
        setIsSpeechRecActive(false);
        if (spoken) {
          setActionError('');
          setVoiceHint('أستمع إليك...');
          void handleSubmitCommand(spoken);
        }
      };
      rec.onerror = (ev) => {
        speechErrored = true;
        setIsSpeechRecActive(false);
        const info = classifyLiveVoiceError(ev?.error);
        if (info.shouldFallbackToRecorder) {
          setVoiceHint(info.hintAr);
          void startServerRecorderFallback();
          return;
        }
        setVoiceHint(info.hintAr);
        setActionError(info.messageAr);
      };
      rec.onend = () => {
        setIsSpeechRecActive(false);
        if (!speechErrored) {
          setVoiceHint('الوضع الذكي المستمر (مجاني)');
        }
      };
      recognitionRef.current = rec;
      setIsSpeechRecActive(true);
      setActionError('');
      setVoiceHint('أستمع إليك الآن... تكلّم');
      rec.start();
    } catch {
      setIsSpeechRecActive(false);
      void startServerRecorderFallback();
    }
  }, [handleSubmitCommand, startServerRecorderFallback, stopFallbackSpeech]);

  useEffect(() => {
    startSpeechRecognitionRef.current = startBrowserSpeechRecognition;
  }, [startBrowserSpeechRecognition]);

  const handleMicToggle = () => {
    if (playbackCtxRef.current?.state === 'suspended') {
      void playbackCtxRef.current.resume().catch(() => undefined);
    }

    const mode = resolveLiveMicrophoneMode({
      cloudLiveReady,
      hasMicStream,
      micMuted,
      isSpeechRecActive,
      isRecorderActive,
    });

    if (mode === 'stop_recorder') {
      stopServerRecorderFallback();
      return;
    }

    if (mode === 'attach_mic_for_cloud') {
      setActionError('');
      setVoiceHint('جاري تفعيل الميكروفون...');
      void attachMicrophoneToLiveWs({ showErrors: true });
      return;
    }

    if (mode === 'mute_cloud') {
      setMicMuted(true);
      setVoiceHint('الميكروفون مكتوم');
      return;
    }

    if (mode === 'unmute_cloud') {
      setMicMuted(false);
      setVoiceHint('متصل صوتياً الآن (مجاني) — تكلّم مباشرة');
      return;
    }

    if (mode === 'stop_speech_rec' && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      setIsSpeechRecActive(false);
      setVoiceHint('الوضع الذكي المستمر (مجاني)');
      return;
    }

    setActionError('');
    startBrowserSpeechRecognition();
  };

  const handleCloseLive = () => {
    stopLiveVoiceSession();
    onCloseDrawer?.();
  };

  const activeGovObj = useMemo(
    () => governorates.find((g) => g.name === draftGov) || governorates[0],
    [governorates, draftGov]
  );
  const activeDropoffGovObj = useMemo(
    () => governorates.find((g) => g.name === trDropoffGov) || governorates[0],
    [governorates, trDropoffGov]
  );

  const liveOrderSubtotalYer = useMemo(() => {
    if (!draft || draft.kind !== 'order') return 0;
    return (draft.items[0]?.unitPriceYer || 0) * orderQty;
  }, [draft, orderQty]);

  const liveOrderTotalYer = useMemo(() => {
    if (!draft || draft.kind !== 'order') return 0;
    return liveOrderSubtotalYer + draft.deliveryFeeYer;
  }, [draft, liveOrderSubtotalYer]);

  const fmtMoney = (yerAmount: number) => {
    const converted = convertFromBaseYer(yerAmount, activeCurrency, currencyConfig);
    return formatCurrencyAmount(converted, activeCurrency);
  };

  const isListeningVisual = (cloudLiveReady && hasMicStream && !micMuted) || isSpeechRecActive || isRecorderActive;
  const hasOverlayCard = Boolean(
    draft || receipt || browseItems.length > 0 || briefingItems.length > 0 || reminderInfo
  );

  const completedMilestoneCount = useMemo(
    () =>
      computeLiveMilestoneCompletedCount({
        hasBriefingOrBrowse: browseItems.length > 0 || briefingItems.length > 0,
        hasDraft: Boolean(draft),
        isSubmitting: actionBusy,
        hasReceipt: Boolean(receipt),
        hasReminder: Boolean(reminderInfo),
        receiptStatus: receipt?.status,
      }),
    [actionBusy, briefingItems.length, browseItems.length, draft, receipt, reminderInfo]
  );

  const quickChips = useMemo(() => {
    const role = currentUser.role;
    if (role === 'driver') {
      return [
        { label: 'سقف العهدة النقدية', cmd: 'كم المتبقي لي في سقف العهدة النقدية وما وضعي الحالي وترقيتي؟' },
        { label: 'الدفع بالـ QR', cmd: 'كيف أستلم قيمة الطلب بالـ QR عند باب العميل؟' },
        { label: 'اقبل مشوار', cmd: 'اقبل مشوار' },
        { label: 'تتبع طلبي', cmd: 'أين طلبي الحالي ورموز الاستلام النشطة؟' },
      ];
    }
    if (role === 'merchant') {
      return [
        { label: 'استعرض المنتجات', cmd: 'استعرض المتاجر والمنتجات' },
        { label: 'جرد المخزون', cmd: 'أظهر لي الأصناف التي قاربت على النفاد وحالة التخزين' },
        { label: 'تذكير دفع', cmd: 'أرسل تذكير دفع' },
        { label: 'في شي جديد؟', cmd: 'في شي جديد في مبيعاتي والطلبات الواردة؟' },
      ];
    }
    if (role === 'craftsman') {
      return [
        { label: 'احجز فني صيانة', cmd: 'احجز لي فني صيانة' },
        { label: 'طلبات المهن الجديدة', cmd: 'ما هي طلبات وعروض الصيانة الجديدة؟' },
        { label: 'تذكير دفع', cmd: 'أرسل تذكير دفع' },
      ];
    }
    if (role === 'admin' || role === 'staff') {
      return [
        { label: 'ملخص لوحة التحكم', cmd: 'أعطني ملخص لوحة التحكم والموافقات والنزاعات' },
        { label: 'ملاحظات التطوير', cmd: 'اعرض ملاحظات التطوير المفتوحة' },
        { label: 'تسجيل ملاحظة', cmd: 'سجل ملاحظة تطوير ' },
        { label: 'فجوات المعرفة', cmd: 'افتح مكتبات الذكاء والنموذج السيادي' },
        { label: 'الحسابات المعلقة', cmd: 'افتح الحسابات والموافقات' },
        { label: 'النزاعات المفتوحة', cmd: 'افتح النزاعات والتحكيم' },
      ];
    }
    return [
      { label: 'مستشفيات وعيادات', cmd: 'أظهر لي المستشفيات والعيادات المتاحة' },
      { label: 'الوظائف الشاغرة', cmd: 'ما هي أحدث الوظائف الشاغرة المتوفرة؟' },
      { label: 'قريب مني', cmd: 'أظهر لي المتاجر والمستشفيات القريبة مني على الخريطة' },
      { label: 'أسعار الصرف', cmd: 'كم أسعار الصرف اليوم للريال السعودي والدولار؟' },
      { label: 'فحص الصندوق 24س', cmd: 'اشرح لي كيف أحمي طلبي بسياسة فحص الصندوق لمدة 24 ساعة' },
      { label: 'ملاحظة تطوير', cmd: 'سجل ملاحظة تطوير ' },
      { label: 'أين طلبي؟', cmd: 'ما حالة طلباتي الأخيرة وما هي رموز التسليم النشطة؟' },
    ];
  }, [currentUser.role]);

  const minMobileBottomClass = easyMode ? 'bottom-3' : 'bottom-[66px]';
  const minDesktopBottomClass = easyMode
    ? 'md:bottom-4'
    : appShellMode === 'floating_dock'
      ? 'md:bottom-[68px] lg:bottom-5'
      : 'md:bottom-5';
  const minDockPosClass =
    dockSide === 'right' ? 'right-3 sm:right-5' : 'left-3 sm:left-5';

  const spotlightNode = uiSpotlight ? (
    <div
      aria-hidden="true"
      data-testid="live-ui-spotlight"
      data-kanz-live-ui="true"
      style={{
        left: `${uiSpotlight.left}px`,
        top: `${uiSpotlight.top}px`,
        width: `${uiSpotlight.width}px`,
        height: `${uiSpotlight.height}px`,
      }}
      className="fixed pointer-events-none z-[120] rounded-xl border-2 border-emerald-400 bg-emerald-400/15 shadow-[0_0_0_4px_rgba(16,185,129,0.28)] transition-all duration-300"
    >
      <span className="absolute -top-6 right-0 px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold shadow-md whitespace-nowrap flex items-center gap-1">
        <MousePointerClick className="w-3 h-3" />
        <span>{uiSpotlight.labelAr}</span>
      </span>
    </div>
  ) : null;

  if (liveDisplayMode === 'minimized') {
    const liveStatusLabel = actionBusy
      ? 'ينفذ...'
      : isSpeaking
        ? 'يتحدث'
        : isSpeechRecActive || isRecorderActive
          ? 'يستمع'
          : cloudLiveReady
            ? 'نشط الآن'
            : activePersona.name;

    return (
      <>
        {spotlightNode}
        <div
          dir="rtl"
          data-testid="live-minimized-pill"
          data-kanz-live-ui="true"
          data-live-connected={cloudLiveReady ? 'true' : 'false'}
          data-conn-state={connState}
          onClick={() => {
            if (playbackCtxRef.current?.state === 'suspended') {
              void playbackCtxRef.current.resume().catch(() => undefined);
            }
          }}
          className={`kanz-ai-launcher-anchor fixed ${minMobileBottomClass} ${minDesktopBottomClass} ${minDockPosClass} z-[110] flex items-center gap-1.5`}
        >
          <button
            type="button"
            data-testid="live-expand-btn"
            onClick={() => setLiveDisplayMode('fullscreen')}
            aria-label="فتح نافذة كنز لايف"
            title="فتح نافذة كنز لايف"
            className="group flex items-center gap-2 px-3.5 h-11 bg-gradient-to-l from-[#0E7C5B] to-[#044732] hover:from-[#0B6449] hover:to-[#033726] text-white border border-emerald-300/50 rounded-full sm:rounded-2xl shadow-2xl text-xs font-bold cursor-pointer transition-all hover:scale-105 backdrop-blur-md"
          >
            <Radio
              className={`w-4 h-4 shrink-0 ${
                isSpeaking || actionBusy || isSpeechRecActive
                  ? 'animate-ping text-amber-300'
                  : 'animate-pulse text-amber-300'
              }`}
            />
            <span className="font-black whitespace-nowrap">كنز لايف</span>
            <span className="hidden sm:inline text-[11px] text-emerald-100 font-medium whitespace-nowrap">
              · {liveStatusLabel}
            </span>
          </button>

          <button
            type="button"
            data-testid="live-voice-toggle-btn"
            onClick={handleMicToggle}
            aria-label={isSpeechRecActive ? 'إيقاف الاستماع' : 'تحدث بالصوت'}
            title={isSpeechRecActive ? 'إيقاف الاستماع' : 'تحدث بالصوت'}
            className={`w-10 h-10 rounded-full flex items-center justify-center border shadow-xl cursor-pointer transition-all shrink-0 ${
              isSpeechRecActive || isRecorderActive
                ? 'bg-rose-500 border-rose-300 text-white'
                : cloudLiveReady && hasMicStream && micMuted
                  ? 'bg-[#07130F]/90 border-white/25 text-rose-300'
                  : 'bg-[#07130F]/90 hover:bg-[#0E7C5B] border-emerald-300/40 text-emerald-200'
            }`}
          >
            {cloudLiveReady && hasMicStream && micMuted ? (
              <MicOff className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            data-testid="live-close-btn"
            onClick={handleCloseLive}
            aria-label="إغلاق كنز لايف"
            title="إنهاء جلسة كنز لايف"
            className="w-9 h-9 rounded-full bg-[#07130F]/90 hover:bg-rose-600 border border-white/20 text-white/85 hover:text-white flex items-center justify-center shadow-xl cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      {spotlightNode}
      <div
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-label="المساعد الصوتي المباشر لايف"
        data-testid="live-voice-overlay"
        data-kanz-live-ui="true"
        data-live-connected={cloudLiveReady ? 'true' : 'false'}
        data-conn-state={connState}
        onClick={() => {
          if (playbackCtxRef.current?.state === 'suspended') {
            void playbackCtxRef.current.resume().catch(() => undefined);
          }
        }}
        className="fixed inset-0 z-[105] bg-gradient-to-b from-[#07110E] via-[#0B1914] to-[#060C0A] text-white flex flex-col justify-between overflow-hidden"
      >
        {/* Subtle Ambient Aura Behind Voice Orb */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(14,124,91,0.26)_0%,rgba(212,164,89,0.06)_36%,transparent_68%)]"
        />

      {/* Minimal Top Bar + Driving Mode + Free Uninterrupted Indicator */}
      <header className="relative z-10 px-4 sm:px-6 pt-3 pb-2 flex flex-col gap-2.5 shrink-0 border-b border-white/10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                connState === 'live'
                  ? 'bg-[#34D399]'
                  : isSpeechRecActive
                    ? 'bg-rose-400 animate-pulse'
                    : 'bg-[#D4A459]'
              }`}
            />
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate flex flex-wrap items-center gap-1.5">
                <span className="whitespace-nowrap">{activePersona.name} · لايف</span>
                <span className="text-[11px] font-semibold text-emerald-300/90 whitespace-nowrap">
                  {engineBadge === 'gemini_live' ? '· صوت مباشر' : '· الوضع السيادي المستمر'}
                </span>
                {activeAiSettings.personas.length > 1 && (
                  <select
                    aria-label="تغيير شخصية ولهجة المساعد"
                    value={activePersona.id}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedPersonaId(nextId);
                      if (wsRef.current?.readyState === WebSocket.OPEN && cloudLiveReadyRef.current) {
                        wsRef.current.send(JSON.stringify({ type: 'switch_persona', personaId: nextId }));
                      }
                    }}
                    className="text-[11px] font-bold bg-white/10 hover:bg-white/15 text-emerald-100 border border-white/20 rounded-lg px-2 py-0.5 cursor-pointer focus:outline-none focus:ring-1 focus:ring-emerald-400"
                  >
                    {activeAiSettings.personas.map((p) => (
                      <option key={p.id} value={p.id} className="bg-[#121619] text-white">
                        {p.name} ({p.gender === 'female' ? 'فتاة' : 'رجل'})
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="text-[11px] text-emerald-200/80 truncate">{voiceHint}</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {engineBadge !== 'gemini_live' && connState !== 'connecting' && (
              <button
                type="button"
                data-testid="live-reconnect-btn"
                onClick={() => void startLiveVoiceSession(true)}
                title="إعادة محاولة الاتصال بالصوت المباشر"
                aria-label="إعادة الاتصال بالصوت المباشر"
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-emerald-200 cursor-pointer transition-colors shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              data-testid="live-log-toggle-btn"
              onClick={() => setShowTranscriptLog((v) => !v)}
              aria-pressed={showTranscriptLog}
              title="سجل المحادثة"
              aria-label="عرض سجل المحادثة"
              className={`h-10 px-2.5 rounded-full border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                showTranscriptLog
                  ? 'bg-[#0E7C5B] border-emerald-300/60 text-white'
                  : 'bg-white/10 hover:bg-white/15 border-white/15 text-emerald-100'
              }`}
            >
              <MessageSquareText className="w-4 h-4 shrink-0" />
              {transcriptLog.length > 0 && (
                <span className="font-mono-num text-[10px]">{transcriptLog.length}</span>
              )}
            </button>
            <button
              type="button"
              data-testid="live-dock-toggle-btn"
              onClick={() => setLiveDisplayMode('minimized')}
              title="تصغير كنز لايف إلى الأيقونة ومواصلة التصفح والتنقل"
              className="h-10 px-3 rounded-full border border-emerald-400/40 bg-[#0E7C5B]/25 hover:bg-[#0E7C5B] text-[11px] font-bold flex items-center gap-1.5 text-emerald-100 hover:text-white cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <Minimize2 className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">تصغير للأيقونة</span>
            </button>
            <button
              type="button"
              data-testid="live-driving-mode-btn"
              onClick={() => setDrivingMode((v) => !v)}
              aria-pressed={drivingMode}
              title="تفعيل الاستماع المستمر أثناء القيادة"
              className={`h-10 px-3 rounded-full border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                drivingMode
                  ? 'bg-[#0E7C5B] border-emerald-300/60 text-white shadow-md'
                  : 'bg-white/10 hover:bg-white/15 border-white/15 text-emerald-100'
              }`}
            >
              <Car className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">وضع القيادة</span>
            </button>

            <button
              type="button"
              onClick={() => setSpeakerMuted((s) => !s)}
              aria-label={speakerMuted ? 'تشغيل صوت المساعد' : 'كتم صوت المساعد'}
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center text-white cursor-pointer transition-colors shrink-0"
            >
              {speakerMuted ? (
                <VolumeX className="w-4 h-4 text-amber-300" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-300" />
              )}
            </button>
            <button
              type="button"
              data-testid="live-close-btn"
              onClick={handleCloseLive}
              aria-label="إغلاق وضع المساعد لايف"
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white cursor-pointer transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Top Horizontal Executive Milestone Stepper */}
        <nav
          aria-label="مراحل تنفيذ المهمة"
          data-testid="live-milestone-stepper"
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
        >
          {LIVE_MILESTONE_STEPS.map((step, idx) => {
            const isCompleted = idx + 1 < completedMilestoneCount || (idx + 1 === 6 && completedMilestoneCount === 6);
            const isCurrent = idx + 1 === completedMilestoneCount && completedMilestoneCount < 6;
            return (
              <div
                key={step.id}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 border transition-all ${
                  isCompleted
                    ? 'bg-emerald-500 text-white border-emerald-400 shadow-sm'
                    : isCurrent
                      ? 'bg-[#D4A459]/25 text-[#FDE68A] border-[#D4A459]/60'
                      : 'bg-white/8 text-white/60 border-white/10'
                }`}
              >
                {isCompleted ? (
                  <Check className="w-3 h-3 stroke-[3]" />
                ) : (
                  <span className="font-mono-num text-[10px]">{step.stepNumber}</span>
                )}
                <span>{step.labelAr}</span>
              </div>
            );
          })}
        </nav>
      </header>

      {/* Center Voice Stage & Progressive Contextual Cards */}
      <main
        data-testid="live-assistant-panel"
        className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-3 flex flex-col items-center"
      >
        <div
          className={`w-full max-w-2xl mx-auto my-auto flex flex-col items-center ${
            hasOverlayCard ? 'gap-3 py-1' : 'gap-5 py-3'
          }`}
        >
        {/* Gemini-Live Voice Orb + Spoken Caption */}
        <div
          className={`flex flex-col items-center text-center transition-all duration-300 w-full ${
            hasOverlayCard ? 'gap-2' : 'gap-5'
          }`}
        >
          <div
            data-testid="live-voice-orb"
            onClick={() => {
              if (isSpeaking) {
                clearQueuedPlayback();
                stopFallbackSpeech();
              }
            }}
            title={isSpeaking ? 'اضغط لمقاطعة الصوت وإسكاته فوراً' : undefined}
            className={`relative flex items-center justify-center transition-all duration-300 ${
              isSpeaking ? 'cursor-pointer' : ''
            } ${
              hasOverlayCard ? 'w-14 h-14' : 'w-32 h-32 sm:w-40 sm:h-40'
            }`}
          >
            <span
              className={`absolute inset-0 rounded-full transition-all duration-500 ${
                isSpeaking
                  ? 'bg-[#D4A459]/30 scale-125 animate-ping'
                  : isListeningVisual
                    ? 'bg-[#10B981]/25 scale-115 animate-pulse'
                    : 'bg-[#0E7C5B]/20 scale-105'
              }`}
            />
            <span
              className={`absolute inset-2 rounded-full border transition-all duration-300 ${
                isSpeaking
                  ? 'border-[#FCD34D]/60 scale-110'
                  : isListeningVisual
                    ? 'border-[#34D399]/60 scale-105'
                    : 'border-white/15'
              }`}
            />
            <div
              className={`relative rounded-full shadow-2xl flex items-center justify-center border border-white/25 bg-gradient-to-br ${
                isSpeaking
                  ? 'from-[#10B981] via-[#0E7C5B] to-[#D4A459]'
                  : isSpeechRecActive
                    ? 'from-rose-500 via-[#0E7C5B] to-[#083D2D]'
                    : 'from-[#149A72] via-[#0E7C5B] to-[#063628]'
              } ${hasOverlayCard ? 'w-12 h-12' : 'w-24 h-24 sm:w-28 sm:h-28'}`}
            >
              {/* Dynamic Audio Wave Bars */}
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {[0, 1, 2, 3].map((bar) => (
                  <span
                    key={bar}
                    className={`w-1.5 rounded-full bg-white/95 transition-all duration-300 ${
                      isSpeaking || actionBusy
                        ? bar % 2 === 0
                          ? hasOverlayCard
                            ? 'h-4 animate-bounce'
                            : 'h-9 animate-bounce'
                          : hasOverlayCard
                            ? 'h-2.5 animate-pulse'
                            : 'h-5 animate-pulse'
                        : isListeningVisual
                          ? bar === 1 || bar === 2
                            ? hasOverlayCard
                              ? 'h-3.5 animate-pulse'
                              : 'h-7 animate-pulse'
                            : hasOverlayCard
                              ? 'h-2'
                              : 'h-4'
                          : hasOverlayCard
                            ? 'h-2'
                            : 'h-3'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {lastUserUtterance && (
            <p className="text-xs sm:text-sm text-emerald-200/80 max-w-md truncate">
              «{lastUserUtterance}»
            </p>
          )}

          <p
            aria-live="polite"
            data-testid="live-caption-text"
            className={`font-bold text-white leading-relaxed whitespace-pre-line ${
              hasOverlayCard ? 'text-xs sm:text-sm max-w-xl' : 'text-base sm:text-xl max-w-xl'
            }`}
          >
            {actionBusy ? 'جاري التنفيذ...' : assistantCaption}
          </p>

          {(isSpeaking || (lastUserUtterance && !actionBusy)) && (
            <div className="flex items-center justify-center gap-2 pt-0.5 flex-wrap">
              {isSpeaking && (
                <button
                  type="button"
                  data-testid="live-barge-in-btn"
                  onClick={() => {
                    clearQueuedPlayback();
                    stopFallbackSpeech();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/35 border border-amber-300/40 text-[11px] font-bold text-amber-200 cursor-pointer whitespace-nowrap"
                >
                  <VolumeX className="w-3 h-3" />
                  <span>إيقاف الصوت</span>
                </button>
              )}
              {lastUserUtterance && !actionBusy && (
                <button
                  type="button"
                  data-testid="live-feedback-btn"
                  disabled={feedbackState === 'sending' || feedbackState === 'sent'}
                  onClick={() => void handleReportFeedback()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/8 hover:bg-white/15 border border-white/15 text-[11px] font-semibold text-emerald-100/90 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {feedbackState === 'sent' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-300" />
                      <span>تم إرسال الملاحظة لتطوير النموذج</span>
                    </>
                  ) : feedbackState === 'error' ? (
                    <span>تعذر الإرسال — حاول مجدداً</span>
                  ) : (
                    <>
                      <ThumbsDown className="w-3 h-3 text-amber-300" />
                      <span>تحسين هذه الإجابة</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {/* Compact Smart Quick Actions */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
            {quickChips.map((chip) => (
              <button
                key={chip.cmd}
                type="button"
                onClick={() => {
                  if (chip.cmd.endsWith(' ')) {
                    setCommandInput(chip.cmd);
                    setAssistantCaption('اكتب أو انطق نص ملاحظة التطوير بعد العبارة الجاهزة ثم أرسل.');
                  } else {
                    void handleSubmitCommand(chip.cmd);
                  }
                }}
                className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-[#0E7C5B] border border-white/15 text-[11px] font-bold text-emerald-50 cursor-pointer transition-colors whitespace-nowrap"
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Toggleable Conversation Log */}
          {showTranscriptLog && (
            <section
              data-testid="live-transcript-log"
              className="w-full max-w-xl text-right bg-black/35 border border-white/15 rounded-2xl p-3 space-y-2 mt-1"
            >
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                <span className="text-xs font-bold text-emerald-200">
                  سجل المحادثة ({transcriptLog.length})
                </span>
                <div className="flex items-center gap-1.5">
                  {transcriptLog.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const text = transcriptLog
                          .map((m) => `[${m.time}] ${m.role === 'user' ? 'أنت' : activePersona.name}: ${m.text}`)
                          .join('\n');
                        navigator.clipboard?.writeText(text);
                        setCopiedLog(true);
                        window.setTimeout(() => setCopiedLog(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] text-white cursor-pointer whitespace-nowrap"
                    >
                      {copiedLog ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedLog ? 'تم النسخ' : 'نسخ'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowTranscriptLog(false)}
                    className="text-white/70 hover:text-white p-1 cursor-pointer"
                    aria-label="إغلاق سجل المحادثة"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              {transcriptLog.length === 0 ? (
                <p className="text-[11px] text-white/60 text-center py-2">
                  لم تبدأ المحادثة بعد — تحدث أو اكتب طلبك بالأسفل.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {transcriptLog.map((entry) => (
                    <div
                      key={entry.id}
                      className={`p-2 rounded-xl text-xs leading-relaxed ${
                        entry.role === 'user'
                          ? 'bg-emerald-600/30 border border-emerald-400/25 text-emerald-50'
                          : 'bg-white/8 border border-white/10 text-white/95'
                      }`}
                    >
                      <div className="text-[10px] text-white/60 mb-0.5 flex items-center justify-between">
                        <span>{entry.role === 'user' ? 'أنت' : activePersona.name}</span>
                        <span className="font-mono-num">{entry.time}</span>
                      </div>
                      <div className="whitespace-pre-line">{entry.text}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Always-Visible Voice / Action Error Banner (when outside draft card) */}
        {actionError && !draft && (
          <div
            role="alert"
            data-testid="live-action-error"
            className="w-full max-w-lg text-right px-3.5 py-2.5 rounded-xl bg-rose-950/90 border border-rose-400/50 text-rose-100 text-xs font-bold flex items-center justify-between gap-2 shadow-lg"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError('')}
              aria-label="إغلاق التنبيه"
              className="text-rose-200 hover:text-white cursor-pointer shrink-0 p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Daily Operational Briefing Card ("في شي جديد؟") */}
        {briefingItems.length > 0 && !draft && !receipt && (
          <section
            data-testid="live-briefing-card"
            className="w-full max-w-lg text-right bg-white text-[#121619] border border-emerald-200 rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#ECE9E1] pb-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#121619]">
                <BellRing className="w-4 h-4 text-[#0E7C5B]" />
                <span>ملخص المستجدات والمهام اليوم</span>
              </div>
              <button
                type="button"
                onClick={() => setBriefingItems([])}
                className="text-xs font-bold text-[#4B5563] hover:text-rose-700 cursor-pointer"
              >
                إخفاء
              </button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {briefingItems.map((item) => (
                <div
                  key={item.id}
                  className="bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-[#065F46] text-[10px] font-extrabold">
                        {item.badge}
                      </span>
                      <span className="text-xs font-extrabold text-[#121619] truncate">
                        {item.title}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#4B5563] truncate">{item.subtitle}</div>
                    <div className="text-[11px] font-bold text-[#0E7C5B]">{item.statusLabelAr}</div>
                  </div>
                  {item.suggestedPrompt && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleSubmitCommand(item.suggestedPrompt!)}
                      className="shrink-0 px-3 py-2 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-[11px] font-bold cursor-pointer"
                    >
                      {item.suggestedLabelAr || 'تنفيذ'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Visual Browse Marketplace Cards (Products, Stores, Craftsmen, Haraj, Real Estate) */}
        {browseItems.length > 0 && !draft && !receipt && (
          <section
            data-testid="live-browse-cards"
            className="w-full max-w-2xl text-right bg-white/96 text-[#121619] border border-emerald-200 rounded-2xl p-3.5 space-y-2.5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#ECE9E1] pb-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#121619]">
                <Store className="w-4 h-4 text-[#0E7C5B]" />
                <span>النتائج المتوفرة ({browseItems.length})</span>
              </div>
              <button
                type="button"
                onClick={() => setBrowseItems([])}
                className="text-xs font-bold text-[#4B5563] hover:text-rose-700 cursor-pointer"
              >
                إغلاق القائمة
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto">
              {browseItems.map((item) => (
                <div
                  key={`${item.kind}-${item.id}`}
                  className="bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl p-2.5 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.title}
                        className="w-11 h-11 rounded-lg object-cover shrink-0 border border-[#D1CEC5]"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-emerald-100 text-[#0E7C5B] flex items-center justify-center shrink-0">
                        {item.kind === 'craftsman' ? (
                          <Wrench className="w-5 h-5" />
                        ) : item.kind === 'healthcare' ? (
                          <HeartPulse className="w-5 h-5" />
                        ) : item.kind === 'job' ? (
                          <Briefcase className="w-5 h-5" />
                        ) : item.kind === 'dev_note' ? (
                          <ClipboardList className="w-5 h-5" />
                        ) : item.kind === 'admin_stat' ? (
                          <ShieldCheck className="w-5 h-5" />
                        ) : item.kind === 'store' ? (
                          <Store className="w-5 h-5" />
                        ) : (
                          <ShoppingBag className="w-5 h-5" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#121619] truncate">
                        {item.title}
                      </div>
                      <div className="text-[10px] text-[#4B5563] truncate">{item.subtitle}</div>
                      {typeof item.priceYer === 'number' && (
                        <div className="text-[11px] font-mono-num font-extrabold text-[#0E7C5B]">
                          {fmtMoney(item.priceYer)}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleSelectBrowseItem(item)}
                    className="shrink-0 px-2.5 py-2 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <span>
                      {item.actionType === 'buy'
                        ? 'اطلب'
                        : item.actionType === 'book_craft'
                          ? 'احجز'
                          : 'افتح'}
                    </span>
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Payment Reminder & Shareable Invoice Link Card */}
        {reminderInfo && !draft && (
          <section
            data-testid="live-reminder-card"
            className="w-full max-w-lg text-right bg-white text-[#121619] border border-amber-300 rounded-2xl p-4 space-y-2.5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#ECE9E1] pb-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#78350F]">
                <Sparkles className="w-4 h-4 text-[#D4A459]" />
                <span>تذكير سداد جاهز — {reminderInfo.trackingCode}</span>
              </div>
              <button
                type="button"
                onClick={() => setReminderInfo(null)}
                className="text-xs font-bold text-[#4B5563] hover:text-rose-700 cursor-pointer"
              >
                إغلاق
              </button>
            </div>
            <p className="text-xs text-[#374151] bg-[#FFFBEB] border border-amber-200 rounded-xl p-2.5 leading-relaxed">
              {reminderInfo.messageTextAr}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(reminderInfo.messageTextAr);
                  setCopiedReminder(true);
                  window.setTimeout(() => setCopiedReminder(false), 1800);
                }}
                className="flex-1 min-h-[40px] rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedReminder ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedReminder ? 'تم النسخ!' : 'نسخ رسالة ورابط الدفع'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigateSection?.('tracking');
                  setLiveDisplayMode('minimized');
                }}
                className="px-3 min-h-[40px] rounded-xl bg-[#121619] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>التتبع</span>
              </button>
            </div>
          </section>
        )}

        {/* Contextual Draft Card (Hidden until user initiates an action) */}
        {draft && (
          <div
            data-testid="live-draft-card"
            className="w-full max-w-lg text-right bg-white text-[#121619] border border-emerald-200 rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#ECE9E1] pb-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#121619]">
                {draft.kind === 'order' ? (
                  <ShoppingBag className="w-4 h-4 text-[#0E7C5B]" />
                ) : draft.kind === 'craft_quote' ? (
                  <Wrench className="w-4 h-4 text-[#0E7C5B]" />
                ) : draft.kind === 'transport' ? (
                  <Truck className="w-4 h-4 text-[#0E7C5B]" />
                ) : (
                  <Wallet className="w-4 h-4 text-[#0E7C5B]" />
                )}
                <span>
                  {draft.kind === 'order'
                    ? 'تأكيد طلب الشراء'
                    : draft.kind === 'craft_quote'
                      ? 'تأكيد حجز الفني'
                      : draft.kind === 'transport'
                        ? 'تأكيد طلب النقل المباشر'
                        : 'تأكيد شحن المحفظة'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setActionError('');
                  setAssistantCaption(welcomeMessage);
                }}
                className="text-xs font-bold text-[#4B5563] hover:text-rose-700 cursor-pointer"
              >
                إلغاء
              </button>
            </div>

            {draft.kind === 'order' && (
              <div className="space-y-2.5 text-xs">
                <div className="bg-[#F7F6F2] rounded-xl p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[#121619] truncate">
                      {draft.items[0]?.title}
                    </div>
                    <div className="text-[11px] text-[#4B5563] truncate">
                      {draft.storeName} · سعر الوحدة {fmtMoney(draft.items[0]?.unitPriceYer || 0)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label="إنقاص الكمية"
                      onClick={() => setOrderQty((q) => Math.max(1, q - 1))}
                      className="w-8 h-8 rounded-lg border border-[#D1CEC5] bg-white font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <span className="w-6 text-center font-mono-num font-bold">{orderQty}</span>
                    <button
                      type="button"
                      aria-label="زيادة الكمية"
                      onClick={() => setOrderQty((q) => Math.min(20, q + 1))}
                      className="w-8 h-8 rounded-lg border border-[#D1CEC5] bg-white font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">المحافظة</span>
                    <select
                      value={draftGov}
                      onChange={(e) => {
                        const nextGov = e.target.value;
                        setDraftGov(nextGov);
                        const found = governorates.find((g) => g.name === nextGov);
                        if (found?.districts[0]) setDraftDist(found.districts[0]);
                      }}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    >
                      {governorates.map((g) => (
                        <option key={g.name} value={g.name}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">المديرية</span>
                    <select
                      value={draftDist}
                      onChange={(e) => setDraftDist(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    >
                      {(activeGovObj?.districts || [draftDist]).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block space-y-1 text-[11px]">
                  <span className="font-bold text-[#4B5563] flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#0E7C5B]" />
                    <span>العنوان التفصيلي</span>
                  </span>
                  <input
                    type="text"
                    value={draftAddress}
                    onChange={(e) => setDraftAddress(e.target.value)}
                    placeholder="الحي، الشارع، أقرب معلم بارز"
                    className="w-full px-2.5 py-2 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                  />
                </label>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#4B5563]">
                    طريقة الدفع (المحفظة: <span className="font-mono-num text-[#0E7C5B]">{fmtMoney(walletBalanceYer)}</span>)
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={walletBalanceYer < liveOrderTotalYer}
                      onClick={() => setPayFromWallet(true)}
                      className={`px-2.5 min-h-[38px] rounded-xl border text-[11px] font-bold cursor-pointer ${
                        payFromWallet
                          ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                          : 'bg-[#F7F6F2] text-[#121619] border-[#D1CEC5] disabled:opacity-50'
                      }`}
                    >
                      من محفظة المنصة
                    </button>
                    <button
                      type="button"
                      disabled={!draft.codEligible}
                      onClick={() => {
                        setPayFromWallet(false);
                        setSelectedPayMethod('cod');
                      }}
                      className={`px-2.5 min-h-[38px] rounded-xl border text-[11px] font-bold cursor-pointer ${
                        !payFromWallet && selectedPayMethod === 'cod'
                          ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                          : 'bg-[#F7F6F2] text-[#121619] border-[#D1CEC5] disabled:opacity-50'
                      }`}
                    >
                      الدفع عند الاستلام
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {draft.availablePaymentMethods
                      .filter((m) => m.code !== 'cod')
                      .slice(0, 4)
                      .map((m) => (
                        <button
                          key={m.code}
                          type="button"
                          onClick={() => {
                            setPayFromWallet(false);
                            setSelectedPayMethod(m.code);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-bold cursor-pointer ${
                            !payFromWallet && selectedPayMethod === m.code
                              ? 'bg-[#121619] text-white border-[#121619]'
                              : 'bg-white text-[#121619] border-[#D1CEC5]'
                          }`}
                        >
                          {m.nameAr}
                        </button>
                      ))}
                  </div>
                  {!payFromWallet && selectedPayMethod !== 'cod' && (
                    <label className="block space-y-1 text-[11px] pt-1">
                      <span className="font-bold text-[#4B5563]">رقم الحوالة / الإشعار المرجعي</span>
                      <input
                        type="text"
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        placeholder="أدخل رقم إشعار التحويل الحقيقي"
                        className="w-full px-2.5 py-2 rounded-lg border border-[#D1CEC5] bg-white text-xs font-mono-num"
                      />
                    </label>
                  )}
                </div>

                <div className="bg-[#F2FBF8] border border-[#0E7C5B]/25 rounded-xl p-2.5 flex items-center justify-between text-xs font-bold">
                  <span className="text-[#065F46]">
                    الإجمالي شامل التوصيل ({fmtMoney(draft.deliveryFeeYer)}):
                  </span>
                  <span className="font-mono-num text-sm text-[#0E7C5B]">
                    {fmtMoney(liveOrderTotalYer)}
                  </span>
                </div>
              </div>
            )}

            {draft.kind === 'craft_quote' && (
              <div className="space-y-2 text-xs">
                <div className="font-bold text-[#121619]">
                  الجهة المهنية: <span className="text-[#0E7C5B]">{draft.storeName}</span>
                </div>
                <label className="block space-y-1 text-[11px]">
                  <span className="font-bold text-[#4B5563]">عنوان المشكلة / الخدمة</span>
                  <input
                    type="text"
                    value={craftTitle}
                    onChange={(e) => setCraftTitle(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                  />
                </label>
                <label className="block space-y-1 text-[11px]">
                  <span className="font-bold text-[#4B5563]">وصف العمل المطلوب</span>
                  <textarea
                    rows={2}
                    value={craftDesc}
                    onChange={(e) => setCraftDesc(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">الأولوية</span>
                    <select
                      value={craftUrgency}
                      onChange={(e) =>
                        setCraftUrgency(e.target.value as 'normal' | 'urgent' | 'emergency')
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    >
                      <option value="normal">عادي</option>
                      <option value="urgent">عاجل</option>
                      <option value="emergency">طوارئ</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">العنوان</span>
                    <input
                      type="text"
                      value={draftAddress}
                      onChange={(e) => setDraftAddress(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563] flex items-center gap-1">
                      <CalendarClock className="w-3 h-3 text-[#0E7C5B]" />
                      <span>تاريخ الموعد (اختياري)</span>
                    </span>
                    <input
                      type="date"
                      value={craftPrefDate}
                      onChange={(e) => setCraftPrefDate(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    />
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">الوقت المفضل</span>
                    <input
                      type="text"
                      value={craftPrefSlot}
                      onChange={(e) => setCraftPrefSlot(e.target.value)}
                      placeholder="مثلاً: 2:30 العصر"
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    />
                  </label>
                </div>
              </div>
            )}

            {draft.kind === 'transport' && (
              <div className="space-y-2 text-xs">
                <label className="block space-y-1 text-[11px]">
                  <span className="font-bold text-[#4B5563]">وصف الشحنة أو المشوار</span>
                  <input
                    type="text"
                    value={trCargoTitle}
                    onChange={(e) => setTrCargoTitle(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">فئة المركبة</span>
                    <select
                      value={trVehicle}
                      onChange={(e) => setTrVehicle(e.target.value as TransportVehicleType)}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    >
                      <option value="motorcycle">دباب / توصيل سريع</option>
                      <option value="sedan">سيارة خاصة (سيدان)</option>
                      <option value="pickup">بيك أب / هايلوكس</option>
                      <option value="van">فان / باص متوسط</option>
                      <option value="truck">دينا / نقل ثقيل</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">محافظة الوجهة</span>
                    <select
                      value={trDropoffGov}
                      onChange={(e) => {
                        const ng = e.target.value;
                        setTrDropoffGov(ng);
                        const found = governorates.find((g) => g.name === ng);
                        if (found?.districts[0]) setTrDropoffDist(found.districts[0]);
                      }}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    >
                      {governorates.map((g) => (
                        <option key={g.name} value={g.name}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">مديرية الوجهة</span>
                    <select
                      value={trDropoffDist}
                      onChange={(e) => setTrDropoffDist(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    >
                      {(activeDropoffGovObj?.districts || [trDropoffDist]).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span className="font-bold text-[#4B5563]">عنوان التسليم</span>
                    <input
                      type="text"
                      value={trDropoffAddr}
                      onChange={(e) => setTrDropoffAddr(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    />
                  </label>
                </div>
                <div className="bg-[#F2FBF8] border border-[#0E7C5B]/25 rounded-xl p-2 flex items-center justify-between text-xs font-bold">
                  <span className="text-[#065F46]">التعرفة التقديرية:</span>
                  <span className="font-mono-num text-[#0E7C5B]">
                    {fmtMoney(draft.customerBudgetYer)}
                  </span>
                </div>
              </div>
            )}

            {draft.kind === 'wallet_topup' && (
              <div className="space-y-2 text-xs">
                <div className="font-bold text-[#121619]">
                  مبلغ الشحن:{' '}
                  <span className="font-mono-num text-[#0E7C5B]">
                    {fmtMoney(draft.amountYer)}
                  </span>
                </div>
                <label className="block space-y-1 text-[11px]">
                  <span className="font-bold text-[#4B5563]">رقم الحوالة / الإشعار المرجعي</span>
                  <input
                    type="text"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="أدخل رقم الحوالة الحقيقي"
                    className="w-full px-2.5 py-2 rounded-lg border border-[#D1CEC5] bg-white text-xs font-mono-num"
                  />
                </label>
              </div>
            )}

            {actionError && (
              <div
                role="alert"
                className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px]"
              >
                {actionError}
              </div>
            )}

            <button
              type="button"
              data-testid="live-confirm-action-btn"
              disabled={actionBusy}
              onClick={() => void handleConfirmActiveDraft()}
              className="w-full min-h-[46px] bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-60 text-white font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {actionBusy
                  ? 'جاري التأكيد...'
                  : draft.kind === 'order'
                    ? 'تأكيد وإتمام الشراء الآن'
                    : draft.kind === 'craft_quote'
                      ? 'تأكيد حجز الصيانة'
                      : draft.kind === 'transport'
                        ? 'تأكيد طلب النقل'
                        : 'إرسال طلب الشحن'}
              </span>
            </button>
          </div>
        )}

        {/* Contextual Receipt & Live Tracking Card (Shown after completion) */}
        {receipt && (
          <div
            data-testid="live-receipt-card"
            className="w-full max-w-lg text-right bg-white text-[#121619] border border-emerald-200 rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#0E7C5B]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>تمت العملية بنجاح</span>
              </div>
              {receipt.trackingCode && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(receipt.trackingCode || '');
                    setCopiedCode(true);
                    window.setTimeout(() => setCopiedCode(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F2FBF8] border border-[#0E7C5B]/30 text-xs font-mono-num font-bold text-[#0E7C5B] cursor-pointer"
                >
                  <span>{receipt.trackingCode}</span>
                  {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                </button>
              )}
            </div>

            <div className="bg-[#F7F6F2] rounded-xl p-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#4B5563]">الحالة الحالية:</span>
                <span className="font-bold text-[#0E7C5B]">{receipt.statusLabelAr}</span>
              </div>
              {receipt.deliveryPin && (
                <div className="flex items-center justify-between gap-2 border-t border-[#E2DFD7] pt-2">
                  <span className="font-bold text-[#78350F]">رمز استلام الطلب (PIN):</span>
                  <span
                    data-testid="live-receipt-pin"
                    className="px-2.5 py-0.5 rounded-lg bg-[#FEF3C7] border border-[#D4A459] text-[#78350F] font-mono-num font-extrabold text-sm"
                  >
                    {receipt.deliveryPin}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="live-refresh-status-btn"
                disabled={actionBusy}
                onClick={() => void handleRefreshReceiptStatus()}
                className="min-h-[42px] px-3 rounded-xl border border-[#0E7C5B] bg-[#F2FBF8] hover:bg-[#E4F6EF] text-[#0E7C5B] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${actionBusy ? 'animate-spin' : ''}`} />
                <span>تحديث الحالة</span>
              </button>

              {receipt.kind === 'order' && onInspectOrder ? (
                <button
                  type="button"
                  onClick={() => {
                    onInspectOrder(receipt.id);
                    setLiveDisplayMode('minimized');
                  }}
                  className="min-h-[42px] px-3 rounded-xl bg-[#121619] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <PackageCheck className="w-3.5 h-3.5" />
                  <span>فتح التتبع</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onNavigateSection?.(receipt.kind === 'transport' ? 'transport' : 'storefront');
                    setLiveDisplayMode('minimized');
                  }}
                  className="min-h-[42px] px-3 rounded-xl bg-[#121619] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>عرض الطلب</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setReceipt(null);
                setDraft(null);
                setBrowseItems([]);
                setBriefingItems([]);
                setReminderInfo(null);
                setAssistantCaption(welcomeMessage);
              }}
              className="w-full py-1.5 text-xs font-bold text-[#4B5563] hover:text-[#121619] cursor-pointer"
            >
              طلب جديد
            </button>
          </div>
        )}
        </div>
      </main>

      {/* Bottom Gemini-Live Dock: Subtle Spoken/Text Pill + Mic & End Call Buttons */}
      <footer className="relative z-10 px-4 sm:px-6 pb-5 pt-2 flex flex-col items-center gap-3.5 shrink-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmitCommand(commandInput);
          }}
          className="w-full max-w-md flex items-center gap-2 bg-white/10 border border-white/15 rounded-full p-1.5 backdrop-blur-md"
        >
          <input
            type="text"
            data-testid="live-command-input"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            placeholder="تحدث أو اكتب ما تريده مباشرة..."
            aria-label="أمر المساعد لايف"
            className="flex-1 min-w-0 bg-transparent px-3.5 py-2 text-xs sm:text-sm text-white placeholder:text-white/55 focus:outline-none"
          />
          <button
            type="submit"
            data-testid="live-command-submit-btn"
            disabled={!commandInput.trim()}
            aria-label="إرسال للمساعد لايف"
            className="w-10 h-10 rounded-full bg-[#0E7C5B] hover:bg-[#10906A] disabled:opacity-40 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            {actionBusy ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </form>

        <div className="flex items-center justify-center gap-6">
          <button
            type="button"
            data-testid="live-voice-toggle-btn"
            onClick={handleMicToggle}
            aria-label={
              cloudLiveReady
                ? !hasMicStream
                  ? 'تفعيل الميكروفون'
                  : micMuted
                    ? 'إلغاء كتم الميكروفون'
                    : 'كتم الميكروفون'
                : isRecorderActive
                  ? 'إيقاف التسجيل وإرساله'
                  : isSpeechRecActive
                    ? 'إيقاف الاستماع'
                    : 'تحدث بالصوت'
            }
            className={`w-14 h-14 rounded-full flex items-center justify-center border shadow-xl cursor-pointer transition-all ${
              isSpeechRecActive || isRecorderActive
                ? 'bg-rose-500 border-rose-300 text-white scale-105'
                : cloudLiveReady && hasMicStream && micMuted
                  ? 'bg-white/15 border-white/25 text-rose-300'
                  : 'bg-[#0E7C5B] hover:bg-[#10906A] border-emerald-300/40 text-white'
            }`}
          >
            {cloudLiveReady && hasMicStream && micMuted ? (
              <MicOff className="w-6 h-6" />
            ) : (
              <Mic className="w-6 h-6" />
            )}
          </button>

          <button
            type="button"
            data-testid="live-end-call-btn"
            onClick={handleCloseLive}
            aria-label="إنهاء المساعد لايف"
            className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-700 border border-rose-400/40 text-white flex items-center justify-center shadow-xl cursor-pointer transition-colors"
          >
            <PhoneOff className="w-6 h-6" />
          </button>
        </div>
      </footer>
    </div>
    </>
  );
};
