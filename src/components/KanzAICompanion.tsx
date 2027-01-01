import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getAuthSessionToken } from '../services/localAppStorage';
import {
  ArrowLeft,
  Check,
  Copy,
  ImagePlus,
  Mic,
  MicOff,
  MoveHorizontal,
  Radio,
  RotateCcw,
  Send,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AiAssistantSettings,
  CommissionConfig,
  CustomerTrustScore,
  DriverWallet,
  PlatformOrder,
  PlatformUser,
  SupportedCurrencyCode,
  YemenGovernorate,
} from '../types/platform';
import { LiveAssistantPanel } from './LiveAssistantPanel';
import { Character3DStage } from './common/Character3DStage';
import { ExpressiveMascot } from './common/ExpressiveMascot';
import {
  CHARACTER_DIALOGUE_EVENT,
  type CharacterDialogueEventDetail,
  getMoodLabelAr,
  getSectionCharacter,
  resolveCharacterVoiceProfile,
} from '../utils/sectionCharacters';
import { KanzLiveProactivePulse } from './live/KanzLiveProactivePulse';
import {
  KanzLiveEngagementDrawer,
  type KanzLiveEngagementTab,
} from './live/KanzLiveEngagementDrawer';
import {
  DEFAULT_PROACTIVE_CONFIG,
  claimMissionReward,
  getCartDraftItemCount,
  getMissionsForRole,
  readProactiveUserState,
  recordMissionProgress,
  sanitizeProactiveConfig,
  selectBestProactivePulse,
  writeProactiveUserState,
  type ProactivePulseCandidate,
  type ProactiveUserState,
} from '../utils/kanzLiveProactiveEngine';
import {
  YEMENI_DIALECT_LABELS,
  resolveActiveAiPersona,
  type AiActionSuggestion,
  type AiAssistantMode,
  type AiAssistantPayload,
  type AiConversationTurn,
  type AiMatchedItem,
} from '../utils/kanzAiHelpers';
import { compressImageToDataUrl } from '../utils/imageHelpers';
import { formatYER } from '../utils/commissionEngine';
import { DEFAULT_CURRENCY_CONFIG } from '../utils/currencyEngine';
import {
  isCustomFloatingButtonColor,
  resolveFloatingButtonPlacement,
  sanitizeFloatingButtonsSettings,
} from '../utils/floatingButtonsConfig';
import {
  getStoredVoiceSpeed,
  playArabicSpeech,
  setStoredVoiceSpeed,
  unlockArabicAudioPlayback,
} from '../utils/arabicSpeechPlayer';
import type { AppSection } from './TopNavbar';
import {
  adminOpsAiLib,
  businessErpAiLib,
  craftsmanAiLib,
  invokeInterfaceAiAssistant,
  mapScreenToAiInterfaceDomain,
  merchantCatalogAiLib,
  storefrontAiLib,
} from '../lib/ai';

export type CompanionMood = 'IDLE' | 'LISTENING' | 'THINKING' | 'SPEAKING' | 'HAPPY';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface CompanionChatEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imagePreviewUrl?: string;
  payload?: AiAssistantPayload;
}

interface KanzAICompanionProps {
  currentUser: PlatformUser | null;
  activeScreen: AppSection;
  aiSettings?: AiAssistantSettings;
  driverWallet?: DriverWallet;
  customerTrustScore?: CustomerTrustScore;
  orders?: PlatformOrder[];
  governorates?: YemenGovernorate[];
  config?: CommissionConfig;
  activeCurrency?: SupportedCurrencyCode;
  onStateMutated?: () => Promise<void> | void;
  externalOpenRequest?: { mode: 'chat' | 'live'; token: number } | null;
  onOpenAuth: () => void;
  onSelectMatch: (item: AiMatchedItem) => void;
  onNavigateSection?: (section: AppSection) => void;
  activeAdminTab?: string;
  onNavigateAdminTab?: (tabId: string) => void;
  onInspectOrder?: (orderId: string) => void;
  onOpenFullStudio?: () => void;
  appShellMode?: string;
  easyMode?: boolean;
}

function getSessionToken(): string {
  return (getAuthSessionToken() || '').trim();
}

const ROLE_CHIPS: Record<
  'customer' | 'driver' | 'merchant' | 'admin',
  { label: string; mode: AiAssistantMode; prompt: string }[]
> = {
  customer: [
    {
      label: 'فحص الصندوق 24 ساعة',
      mode: 'companion_chat',
      prompt: 'اشرح لي كيف أحمي طلبي بسياسة فحص الصندوق لمدة 24 ساعة ورمز الاستلام',
    },
    {
      label: 'أفضل العروض بميزانيتي',
      mode: 'semantic_search',
      prompt: 'اقترح لي أفضل المتاجر والمنتجات الموثوقة في صنعاء أو عدن بميزانية 30000 ريال',
    },
    {
      label: 'تتبع طلباتي',
      mode: 'companion_chat',
      prompt: 'ما حالة طلباتي الأخيرة وما هي رموز التسليم النشطة؟',
    },
  ],
  driver: [
    {
      label: 'وضع السقف الائتماني',
      mode: 'companion_chat',
      prompt: 'كم المتبقي لي في سقف العهدة النقدية وما وضعي الحالي وترقيتي؟',
    },
    {
      label: 'الدفع بالـ QR عند الباب',
      mode: 'companion_chat',
      prompt: 'كيف أستخدم الدفع الرقمي QR عند الباب لتجنب زيادة عهدتي النقدية؟',
    },
    {
      label: 'إجراءات الاستلام بـ OTP',
      mode: 'companion_chat',
      prompt: 'ما هي خطوات استلام الشحنة من التاجر برمز Pickup OTP؟',
    },
  ],
  merchant: [
    {
      label: 'مبيعاتي والمخزون المنخفض',
      mode: 'companion_chat',
      prompt: 'أعطني ملخص مبيعات اليوم والمنتجات التي قاربت على النفاد في متجري',
    },
    {
      label: 'صياغة وصف تسويقي',
      mode: 'merchant_assist',
      prompt: 'اكتب وصفاً تسويقياً جذاباً وعرضاً ترويجياً لمنتج يمني أصيل بجودة عالية',
    },
    {
      label: 'رمز تسليم السائق',
      mode: 'companion_chat',
      prompt: 'كيف أسلم الطلب للكابتن بأمان باستخدام رمز Pickup OTP؟',
    },
  ],
  admin: [
    {
      label: 'ملخص الخزينة والنزاعات',
      mode: 'companion_chat',
      prompt: 'ما هو ملخص أرباح المنصة والنزاعات المفتوحة وحسابات COD المحظورة؟',
    },
    {
      label: 'تصفية عهدة السائقين',
      mode: 'companion_chat',
      prompt: 'كيف أعتمد توريد العهدة النقدية للسائق وأعيد تفعيل سقفه الائتماني؟',
    },
  ],
};

const CompanionMascotSvg: React.FC<{ mood: CompanionMood; size?: number }> = ({
  mood,
  size = 40,
}) => {
  const ringColor =
    mood === 'LISTENING'
      ? '#EF4444'
      : mood === 'THINKING'
        ? '#D4A459'
        : mood === 'SPEAKING'
          ? '#10B981'
          : '#0E7C5B';

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      {mood === 'LISTENING' && (
        <span className="absolute inset-0 rounded-full bg-red-500/30 animate-ping" />
      )}
      {mood === 'THINKING' && (
        <span className="absolute -inset-0.5 rounded-full border-2 border-dashed border-[#D4A459] animate-spin" />
      )}
      <svg
        viewBox="0 0 64 64"
        width={size}
        height={size}
        aria-hidden="true"
        className={`transition-transform duration-300 ${
          mood === 'HAPPY' ? 'scale-105' : ''
        }`}
      >
        <defs>
          <linearGradient id="kanzCompanionBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0E7C5B" />
            <stop offset="100%" stopColor="#084C38" />
          </linearGradient>
        </defs>
        <circle
          cx="32"
          cy="32"
          r="30"
          fill="url(#kanzCompanionBg)"
          stroke={ringColor}
          strokeWidth="2.5"
        />
        <path
          d="M16 25 C16 14, 48 14, 48 25 L45 27 C40 23, 24 23, 19 27 Z"
          fill="#D4A459"
        />
        <path
          d="M20 22 Q32 16 44 22"
          fill="none"
          stroke="#FFF7E2"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle cx="32" cy="37" r="13" fill="#FDF8EE" />
        {mood === 'HAPPY' ? (
          <>
            <path d="M25 35 Q27 32 29 35" stroke="#121619" strokeWidth="2" fill="none" strokeLinecap="round" />
            <path d="M35 35 Q37 32 39 35" stroke="#121619" strokeWidth="2" fill="none" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="27" cy="35" r={mood === 'THINKING' ? 1.8 : 2.1} fill="#121619" />
            <circle cx="37" cy="35" r={mood === 'THINKING' ? 1.8 : 2.1} fill="#121619" />
          </>
        )}
        {mood === 'SPEAKING' ? (
          <ellipse cx="32" cy="42" rx="4" ry="2.6" fill="#0E7C5B" />
        ) : mood === 'THINKING' ? (
          <line x1="28" y1="42" x2="36" y2="42" stroke="#B4741E" strokeWidth="2" strokeLinecap="round" />
        ) : mood === 'LISTENING' ? (
          <circle cx="32" cy="42" r="2.2" fill="#EF4444" />
        ) : (
          <path
            d="M27 41 Q32 45 37 41"
            fill="none"
            stroke="#0E7C5B"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        )}
        <polygon points="32,18 34.5,21 32,24 29.5,21" fill="#FFF7E2" />
      </svg>
    </div>
  );
};

export const KanzAICompanion: React.FC<KanzAICompanionProps> = ({
  currentUser,
  activeScreen,
  aiSettings,
  driverWallet,
  customerTrustScore,
  orders = [],
  governorates = [],
  config,
  activeCurrency = 'YER',
  onStateMutated,
  externalOpenRequest,
  onOpenAuth,
  onSelectMatch,
  onNavigateSection,
  activeAdminTab,
  onNavigateAdminTab,
  onInspectOrder,
  onOpenFullStudio,
  appShellMode,
  easyMode = false,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const [hubOpen, setHubOpen] = useState(false);
  const [hubTab, setHubTab] = useState<KanzLiveEngagementTab>('campaigns');
  const [activePulse, setActivePulse] = useState<ProactivePulseCandidate | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [proactiveNotice, setProactiveNotice] = useState<string | null>(null);
  const floatingButtons = useMemo(
    () => sanitizeFloatingButtonsSettings(config?.siteContent?.floatingButtons),
    [config?.siteContent?.floatingButtons]
  );
  const kanzLiveBtnConfig = floatingButtons.kanzLive;
  const [dockSide, setDockSide] = useState<'left' | 'right'>(
    kanzLiveBtnConfig.side
  );
  useEffect(() => {
    setDockSide(kanzLiveBtnConfig.side);
  }, [kanzLiveBtnConfig.side]);
  const [mood, setMood] = useState<CompanionMood>('IDLE');
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [ttsMuted, setTtsMuted] = useState(false);
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>('');
  const [voiceSpeed, setVoiceSpeed] = useState<number>(() => getStoredVoiceSpeed());
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [attachedImage, setAttachedImage] = useState<{
    dataUrl: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    base64: string;
  } | null>(null);
  const [history, setHistory] = useState<CompanionChatEntry[]>([]);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);

  const {
    settings: activeSettings,
    persona: activePersona,
    dialect: activeDialect,
  } = useMemo(
    () => resolveActiveAiPersona(aiSettings, selectedPersonaId || undefined),
    [aiSettings, selectedPersonaId]
  );
  const dialectInfo = YEMENI_DIALECT_LABELS[activeDialect];
  const activeGreeting =
    selectedPersonaId && selectedPersonaId !== activeSettings.activePersonaId
      ? activePersona.greetingText
      : activeSettings.customGreeting || activePersona.greetingText;
  const effectiveUser: PlatformUser = currentUser || {
    id: 'guest-visitor',
    name: 'زائر منصة كنز اليمن',
    phone: '',
    role: 'customer',
    governorate: 'صنعاء',
    district: '',
    whatsappVerified: false,
    accountStatus: 'active',
    walletBalance: 0,
    preferredWallet: 'jaib',
    walletNumber: '',
    rating: 5,
    createdAt: new Date().toISOString(),
  };
  const assistantDisabledForUser = false;

  const storageKey = currentUser
    ? `kanz_ai_companion_history_${currentUser.id}`
    : '';

  useEffect(() => {
    if (!storageKey || typeof window === 'undefined') {
      setHistory([]);
      return;
    }
    try {
      const saved = window.sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as CompanionChatEntry[];
        if (Array.isArray(parsed)) {
          setHistory(
            parsed.slice(-10).map((item) => ({
              ...item,
              imagePreviewUrl: undefined,
            }))
          );
          return;
        }
      }
    } catch {
      // ignore storage errors
    }
    setHistory([]);
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey || typeof window === 'undefined') return;
    try {
      const compact = history.slice(-10).map((item) => ({
        ...item,
        imagePreviewUrl: undefined,
      }));
      window.sessionStorage.setItem(storageKey, JSON.stringify(compact));
    } catch {
      // ignore quota limits
    }
  }, [history, storageKey]);

  const sendCompanionQueryRef = useRef<
    ((rawText: string, overrideMode?: AiAssistantMode) => Promise<void>) | null
  >(null);

  useEffect(() => {
    if (externalOpenRequest && externalOpenRequest.token > 0) {
      setExpanded(false);
      setLiveOpen(true);
    }
  }, [externalOpenRequest]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleCharacterDialogue = (ev: Event) => {
      const detail = (ev as CustomEvent<CharacterDialogueEventDetail>).detail;
      unlockArabicAudioPlayback();
      stopSpeaking();
      setActivePulse(null);
      if (detail?.mode === 'live') {
        setExpanded(false);
        setLiveOpen(true);
        return;
      }
      setLiveOpen(false);
      setExpanded(true);
      const pendingPrompt = detail?.prompt?.trim();
      if (pendingPrompt) {
        window.setTimeout(() => {
          void sendCompanionQueryRef.current?.(pendingPrompt, 'companion_chat');
        }, 80);
      }
    };
    window.addEventListener(CHARACTER_DIALOGUE_EVENT, handleCharacterDialogue);
    return () => {
      window.removeEventListener(CHARACTER_DIALOGUE_EVENT, handleCharacterDialogue);
    };
  }, []);

  useEffect(() => {
    if (expanded) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [history.length, loading, expanded]);

  const roleGroup = useMemo<'customer' | 'driver' | 'merchant' | 'admin'>(() => {
    if (!currentUser) return 'customer';
    if (currentUser.role === 'driver') return 'driver';
    if (currentUser.role === 'merchant' || currentUser.role === 'craftsman') return 'merchant';
    if (currentUser.role === 'admin' || currentUser.role === 'staff') return 'admin';
    return 'customer';
  }, [currentUser]);

  const chips = ROLE_CHIPS[roleGroup];

  const activeSectionCharacter = useMemo(
    () => getSectionCharacter(easyMode ? 'easy_mode' : activeScreen),
    [easyMode, activeScreen]
  );

  const proactiveInsight = useMemo(() => {
    if (!currentUser) return null;
    if (roleGroup === 'driver' && driverWallet) {
      const limit = Math.max(1, driverWallet.creditLimit || 50000);
      const ratio = driverWallet.currentCashCustody / limit;
      if (ratio >= 0.75) {
        return {
          tone: 'warn' as const,
          text: `وصلت عهدتك النقدية إلى ${Math.round(ratio * 100)}% من السقف — استخدم QR الرقمي عند الباب`,
          actionLabel: 'إدارة العهدة',
          onAction: () => onNavigateSection?.('driver'),
        };
      }
      return {
        tone: 'info' as const,
        text: `عهدة النقد: ${formatYER(driverWallet.currentCashCustody)} من ${formatYER(limit)} · فئة ${driverWallet.tier}`,
        actionLabel: undefined,
        onAction: undefined,
      };
    }

    if (roleGroup === 'customer') {
      const inTransit = orders.find(
        (o) => o.customerId === currentUser.id && o.status === 'in_transit'
      );
      if (inTransit) {
        return {
          tone: 'info' as const,
          text: `الطلب #${inTransit.trackingCode} في الطريق إليك الآن${inTransit.deliveryPin ? ` · رمز التسليم متاح` : ''}`,
          actionLabel: 'تتبع الآن',
          onAction: () => {
            onInspectOrder?.(inTransit.id);
            setExpanded(false);
          },
        };
      }
      if (customerTrustScore) {
        return {
          tone: 'info' as const,
          text: `نقاط الثقة: ${customerTrustScore.trustScore} · الطلبات المكتملة: ${customerTrustScore.completedOrdersCount}`,
          actionLabel: undefined,
          onAction: undefined,
        };
      }
    }

    return null;
  }, [currentUser, roleGroup, driverWallet, orders, customerTrustScore, onNavigateSection, onInspectOrder]);

  const proactiveConfig = useMemo(
    () => sanitizeProactiveConfig(activeSettings.proactiveConfig || DEFAULT_PROACTIVE_CONFIG),
    [activeSettings.proactiveConfig]
  );

  const [proactiveState, setProactiveState] = useState<ProactiveUserState>(() =>
    readProactiveUserState(currentUser?.id)
  );

  useEffect(() => {
    setProactiveState(readProactiveUserState(currentUser?.id));
  }, [currentUser?.id]);

  const updateProactiveState = (
    updater: (prev: ProactiveUserState) => ProactiveUserState
  ) => {
    setProactiveState((prev) => {
      const next = updater(prev);
      writeProactiveUserState(next, currentUser?.id);
      return next;
    });
  };

  // Track section visits and role actions for daily missions
  useEffect(() => {
    updateProactiveState((prev) => {
      let next = recordMissionProgress(prev, proactiveConfig, 'visit_sections', roleGroup, {
        section: activeScreen,
      });
      if (
        (roleGroup === 'merchant' && (activeScreen === 'merchant' || activeScreen === 'business')) ||
        (roleGroup === 'driver' && (activeScreen === 'driver' || activeScreen === 'transport'))
      ) {
        next = recordMissionProgress(next, proactiveConfig, 'role_action', roleGroup);
      }
      return next;
    });
  }, [activeScreen, roleGroup, proactiveConfig.missions.length]);

  // Calm dwell scheduler for non-intrusive smart pulse (never pops immediately at frame 0)
  useEffect(() => {
    if (liveOpen || expanded || hubOpen || easyMode) {
      setActivePulse(null);
      return;
    }
    if (!proactiveConfig.enabled) {
      setActivePulse(null);
      return;
    }
    const nowMs = Date.now();
    const delayMs =
      proactiveState.lastPulseAtMs === 0
        ? Math.max(4, proactiveConfig.initialDelaySeconds) * 1000
        : Math.max(
            6_000,
            proactiveConfig.cooldownSeconds * 1000 - (nowMs - proactiveState.lastPulseAtMs)
          );

    const timer = window.setTimeout(() => {
      const cartCount = getCartDraftItemCount(currentUser?.id);
      const nextPulse = selectBestProactivePulse({
        config: proactiveConfig,
        userState: proactiveState,
        roleGroup,
        activeScreen,
        governorate: currentUser?.governorate || undefined,
        cartItemCount: cartCount,
        driverCashCustody: driverWallet?.currentCashCustody,
        driverCreditLimit: driverWallet?.creditLimit || 50000,
        orders,
        currentUserId: currentUser?.id,
        nowMs: Date.now(),
      });
      if (nextPulse) {
        setActivePulse(nextPulse);
        updateProactiveState((prev) => ({
          ...prev,
          lastPulseAtMs: Date.now(),
          dailyPulsesShown: prev.dailyPulsesShown + 1,
          seenCampaignAtMs: nextPulse.campaignId
            ? { ...prev.seenCampaignAtMs, [nextPulse.campaignId]: Date.now() }
            : prev.seenCampaignAtMs,
        }));
      }
    }, Math.min(delayMs, 90_000));

    return () => window.clearTimeout(timer);
  }, [
    activeScreen,
    roleGroup,
    liveOpen,
    expanded,
    hubOpen,
    easyMode,
    proactiveConfig,
    proactiveState.mutedUntilMs,
    proactiveState.dailyPulsesShown,
    proactiveState.lastPulseAtMs,
    currentUser?.id,
    currentUser?.governorate,
    driverWallet?.currentCashCustody,
    driverWallet?.creditLimit,
    orders.length,
  ]);

  const stopSpeaking = () => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.src = '';
      } catch {
        // ignore
      }
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setMood((prev) => (prev === 'SPEAKING' ? 'IDLE' : prev));
  };

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (ttsAbortRef.current) {
        ttsAbortRef.current.abort();
        ttsAbortRef.current = null;
      }
      if (audioRef.current) {
        try {
          audioRef.current.pause();
          audioRef.current.src = '';
        } catch {
          // ignore
        }
        audioRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakArabic = async (text: string, forceSpeak = false) => {
    const cleanText = text.trim().slice(0, 620);
    if (!cleanText) return;
    if ((ttsMuted || !activeSettings.autoSpeakReplies) && !forceSpeak) {
      setMood('HAPPY');
      globalThis.setTimeout(() => setMood('IDLE'), 1800);
      return;
    }

    stopSpeaking();

    const controller = new AbortController();
    ttsAbortRef.current = controller;
    setMood('SPEAKING');

    try {
      const sectionKey = easyMode ? 'easy_mode' : activeScreen || 'storefront';
      const sectionVoice = resolveCharacterVoiceProfile(
        sectionKey,
        activeSectionCharacter.nameAr
      );
      const resolvedVoiceName =
        activeSettings.voiceName || sectionVoice.voiceName;
      const resolvedGender: 'male' | 'female' =
        resolvedVoiceName === 'Kore' || resolvedVoiceName === 'Zephyr'
          ? 'female'
          : 'male';
      await playArabicSpeech({
        text: cleanText,
        personaId: activePersona.id,
        voiceName: resolvedVoiceName,
        dialect: activeSettings.dialect || 'yemeni_balanced',
        section: sectionKey,
        ttsModel: activeSettings.ttsModel || 'gemini-3.8-flash-tts',
        speechRate: voiceSpeed || activeSettings.defaultRate || 1.0,
        gender: resolvedGender,
        speechEngine: activeSettings.speechEngine || 'gemini_preferred',
        speechEngineOrder: activeSettings.speechEngineOrder,
        preferGeminiNeural: activeSettings.useServerGeminiTts !== false,
        publicFallbackOnly: !currentUser,
        signal: controller.signal,
        onAudioElement: (el) => {
          audioRef.current = el;
        },
        onStart: () => setMood('SPEAKING'),
        onEnded: () => setMood('IDLE'),
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setMood('IDLE');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذر تشغيل النطق الصوتي العربي حالياً.'
      );
    } finally {
      if (ttsAbortRef.current === controller) {
        ttsAbortRef.current = null;
      }
      audioRef.current = null;
      setMood((prev) => (prev === 'SPEAKING' ? 'IDLE' : prev));
    }
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    try {
      const dataUrl = await compressImageToDataUrl(file, 1024, 0.8);
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      const mimeMatch = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,/i);
      const mimeType = (mimeMatch?.[1]?.toLowerCase() || 'image/jpeg') as
        | 'image/jpeg'
        | 'image/png'
        | 'image/webp';
      setAttachedImage({ dataUrl, mimeType, base64 });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تجهيز الصورة المرفقة.'
      );
    }
  };

  const sendCompanionQuery = async (
    rawText: string,
    overrideMode?: AiAssistantMode
  ) => {
    const cleanText = rawText.trim();
    const pendingImg = attachedImage;
    if (!currentUser) {
      setErrorMsg('يرجى تسجيل الدخول أولاً للتحدث مع رفيق كنز اليمن الذكي.');
      return;
    }
    if (cleanText.length < 2 && !pendingImg) {
      setErrorMsg('اكتب سؤالك، أرفق صورة، أو اضغط على الميكروفون للتحدث.');
      return;
    }

    const displayPrompt =
      cleanText || 'تحليل الصورة المرفقة واقتراح المطابقات المناسبة';
    const effectiveMode: AiAssistantMode =
      overrideMode ||
      (pendingImg ? 'image_lookup' : isListening ? 'voice_chat' : 'companion_chat');

    setErrorMsg('');
    setLoading(true);
    setMood('THINKING');
    setPrompt('');
    setAttachedImage(null);

    const historyPayload: AiConversationTurn[] = history.slice(-6).map((item) => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      text: item.text,
    }));

    const userMsgId = `usr-${Date.now()}`;
    setHistory((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: 'user',
        text: displayPrompt,
        imagePreviewUrl: pendingImg?.dataUrl,
      },
    ]);

    try {
      const interfaceDomain = mapScreenToAiInterfaceDomain(activeScreen);
      let data;
      if (interfaceDomain === 'business_erp') {
        data = await businessErpAiLib.askErpAdvisor({
          prompt: displayPrompt,
          personaId: activePersona.id,
          history: historyPayload,
        });
      } else if (interfaceDomain === 'admin_ops') {
        data = await adminOpsAiLib.askOpsAdvisor({
          prompt: displayPrompt,
          personaId: activePersona.id,
          history: historyPayload,
        });
      } else if (interfaceDomain === 'merchant_catalog') {
        data = await merchantCatalogAiLib.askMerchantAdvisor({
          prompt: displayPrompt,
          personaId: activePersona.id,
          history: historyPayload,
          imageBase64: pendingImg?.base64,
          imageMimeType: pendingImg?.mimeType,
        });
      } else if (interfaceDomain === 'craftsman_services') {
        data = await invokeInterfaceAiAssistant({
          interfaceDomain: craftsmanAiLib.domain,
          mode: effectiveMode,
          prompt: displayPrompt,
          activeScreen,
          personaId: activePersona.id,
          history: historyPayload,
          imageBase64: pendingImg?.base64,
          imageMimeType: pendingImg?.mimeType,
        });
      } else {
        data = await storefrontAiLib.askConcierge({
          mode:
            effectiveMode === 'semantic_search' ||
            effectiveMode === 'companion_chat' ||
            effectiveMode === 'voice_chat' ||
            effectiveMode === 'image_lookup'
              ? effectiveMode
              : 'customer_chat',
          prompt: displayPrompt,
          activeScreen,
          personaId: activePersona.id,
          history: historyPayload,
          imageBase64: pendingImg?.base64,
          imageMimeType: pendingImg?.mimeType,
        });
      }

      const payload: AiAssistantPayload = {
        reply: data.reply || 'تم تحليل طلبك بنجاح.',
        spokenReply: data.spokenReply,
        matches: Array.isArray(data.matches) ? data.matches : [],
        suggestedActions: Array.isArray(data.suggestedActions)
          ? data.suggestedActions
          : undefined,
        followUpChips: Array.isArray(data.followUpChips)
          ? data.followUpChips
          : undefined,
        generatedTitle: data.generatedTitle,
        generatedDescription: data.generatedDescription,
        promoOfferText: data.promoOfferText,
      };

      setHistory((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          role: 'assistant',
          text: payload.reply,
          payload,
        },
      ]);
      void speakArabic(payload.spokenReply || payload.reply);
    } catch (err) {
      setMood('IDLE');
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر الوصول لرفيق كنز الذكي.'
      );
    } finally {
      setLoading(false);
    }
  };
  sendCompanionQueryRef.current = sendCompanionQuery;

  const handleActionClick = (action: AiActionSuggestion) => {
    if (action.type === 'inspect_order' && action.orderId && onInspectOrder) {
      onInspectOrder(action.orderId);
      setExpanded(false);
      return;
    }
    if (action.section && onNavigateSection) {
      onNavigateSection(action.section as AppSection);
      setExpanded(false);
    }
  };

  const toggleVoiceInput = () => {
    setErrorMsg('');
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      setMood('IDLE');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg('المتصفح لا يدعم الإدخال الصوتي المباشر؛ يمكنك كتابة رسالتك أو إرفاق صورة.');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'ar-YE';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (evt) => {
        const spoken = evt.results?.[0]?.[0]?.transcript?.trim() || '';
        setIsListening(false);
        if (spoken) {
          void sendCompanionQuery(spoken, 'voice_chat');
        } else {
          setMood('IDLE');
        }
      };
      rec.onerror = () => {
        setIsListening(false);
        setMood('IDLE');
        setErrorMsg('تعذر التقاط الصوت — تأكد من إذن الميكروفون أو اكتب سؤالك.');
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      setIsListening(true);
      setMood('LISTENING');
      rec.start();
    } catch {
      setIsListening(false);
      setMood('IDLE');
      setErrorMsg('تعذر تشغيل الميكروفون في هذا الجهاز.');
    }
  };

  const SECTION_LABELS_AR: Record<string, string> = {
    storefront: 'المتاجر والخدمات',
    transport: 'النقل والتوصيل',
    haraj: 'بيع وشراء',
    real_estate: 'العقارات',
    tracking: 'طلباتي',
    driver: 'طلبات التوصيل',
    craftsman: 'إدارة مهنتي',
    merchant: 'إدارة متجري',
    business: 'إدارة الأعمال',
    admin: 'لوحة التحكم',
  };

  const dockPosClass =
    dockSide === 'left' ? 'left-3 sm:left-5' : 'right-3 sm:right-5';

  const statusTagText =
    mood === 'LISTENING'
      ? 'أستمع إليك...'
      : mood === 'THINKING'
        ? 'جاري التحليل...'
        : mood === 'SPEAKING'
          ? 'يتحدث الآن'
          : mood === 'HAPPY'
            ? 'أبشر!'
            : 'جاهز لمساعدتك';

  const hasMobileBottomNav =
    !easyMode && config?.siteContent?.defaultBottomNavEnabled !== false;
  const kanzLivePlacement = resolveFloatingButtonPlacement({
    button: 'kanzLive',
    settings: floatingButtons,
    kanzLivePresent: true,
    hasMobileBottomNav,
  });
  const kanzLiveCustomColor = isCustomFloatingButtonColor(kanzLiveBtnConfig.bgColor);
  const kanzLiveFloatStyle = {
    '--kanz-float-bottom-mobile': `${kanzLivePlacement.mobileBottomPx}px`,
    '--kanz-float-bottom-desktop': `${kanzLivePlacement.desktopBottomPx}px`,
  } as React.CSSProperties;

  const mobileBottomClass = easyMode ? 'bottom-3' : 'bottom-[72px]';
  const desktopBottomClass = easyMode
    ? 'md:bottom-4'
    : appShellMode === 'floating_dock'
      ? 'md:bottom-[68px] lg:bottom-5'
      : 'md:bottom-5';

  const effectiveLiveConfig: CommissionConfig = config || {
    merchantCommissionPercent: 8,
    craftsmanCommissionPercent: 10,
    driverDeliveryCommissionPercent: 15,
    directTransportCommissionPercent: 12,
    harajEscrowCommissionPercent: 3,
    realEstateListingFee: 3000,
    realEstateAdDurationDays: 30,
    interDistrictSurcharge: 300,
    interGovernorateSurcharge: 1800,
    requireWhatsappOtp: true,
    requireAdminApprovalForAll: true,
    escrowAutoHold: true,
    supportWhatsappNumber: '967770338281',
    platformJaibAccount: '770338281',
    platformOneCashAccount: '770338281',
    currencyConfig: DEFAULT_CURRENCY_CONFIG,
  };

  const readyMissionCount = getMissionsForRole(proactiveConfig, roleGroup).filter(
    (m) =>
      (proactiveState.missionProgress[m.id] || 0) >= m.targetCount &&
      !proactiveState.claimedMissionIds.includes(m.id)
  ).length;

  if (liveOpen) {
    return (
      <LiveAssistantPanel
        currentUser={effectiveUser}
        activeScreen={activeScreen}
        activeAdminTab={activeAdminTab}
        dockSide={dockSide}
        easyMode={easyMode}
        appShellMode={appShellMode}
        governorates={governorates}
        config={effectiveLiveConfig}
        activeCurrency={activeCurrency}
        aiSettings={aiSettings}
        onStateMutated={onStateMutated}
        onInspectOrder={onInspectOrder}
        onSelectMatch={onSelectMatch}
        onNavigateSection={(sec) => {
          onNavigateSection?.(sec);
        }}
        onNavigateAdminTab={(tabId) => {
          onNavigateAdminTab?.(tabId);
        }}
        readyMissionCount={readyMissionCount}
        onOpenEngagementHub={() => {
          setLiveOpen(false);
          const targetTab = readyMissionCount > 0 ? 'missions' : 'campaigns';
          setHubTab(targetTab);
          setHubOpen(true);
          if (targetTab === 'campaigns') {
            updateProactiveState((prev) =>
              recordMissionProgress(prev, proactiveConfig, 'view_campaigns', roleGroup)
            );
          }
        }}
        onCloseDrawer={() => setLiveOpen(false)}
      />
    );
  }

  const handleToggleSpeakItem = (id: string, text: string) => {
    if (speakingId === id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    unlockArabicAudioPlayback();
    setSpeakingId(id);
    void speakArabic(text, true).finally(() => {
      setSpeakingId((curr) => (curr === id ? null : curr));
    });
  };

  const handleCopyCoupon = (code: string) => {
    try {
      void navigator.clipboard?.writeText(code);
    } catch {
      // ignore clipboard errors
    }
    setProactiveNotice(`تم نسخ الكود ${code} — استخدمه عند إتمام الطلب.`);
    window.setTimeout(() => setProactiveNotice(null), 2400);
  };

  const handlePulseAction = () => {
    if (!activePulse) return;
    if (activePulse.couponCode) {
      handleCopyCoupon(activePulse.couponCode);
    }
    if (activePulse.orderId && onInspectOrder) {
      onInspectOrder(activePulse.orderId);
    } else if (activePulse.openDrawerTab) {
      setHubTab(activePulse.openDrawerTab);
      setHubOpen(true);
      if (activePulse.openDrawerTab === 'campaigns') {
        updateProactiveState((prev) =>
          recordMissionProgress(prev, proactiveConfig, 'view_campaigns', roleGroup)
        );
      }
    } else if (activePulse.targetSection && onNavigateSection) {
      onNavigateSection(activePulse.targetSection);
    }
    const idToClose = activePulse.id;
    setActivePulse(null);
    updateProactiveState((prev) => ({
      ...prev,
      dismissedIds: { ...prev.dismissedIds, [idToClose]: Date.now() },
    }));
  };

  const handleDismissPulse = () => {
    if (!activePulse) return;
    const idToClose = activePulse.id;
    stopSpeaking();
    setSpeakingId(null);
    setActivePulse(null);
    updateProactiveState((prev) => ({
      ...prev,
      lastPulseAtMs: Date.now(),
      dismissedIds: { ...prev.dismissedIds, [idToClose]: Date.now() },
    }));
  };

  const isMutedThisSession = proactiveState.mutedUntilMs > Date.now();

  if (hubOpen) {
    return (
      <KanzLiveEngagementDrawer
        open={hubOpen}
        activeTab={hubTab}
        onChangeTab={setHubTab}
        onClose={() => {
          stopSpeaking();
          setSpeakingId(null);
          setHubOpen(false);
        }}
        onOpenVoiceLive={() => {
          stopSpeaking();
          setSpeakingId(null);
          setHubOpen(false);
          setLiveOpen(true);
        }}
        proactiveConfig={proactiveConfig}
        userState={proactiveState}
        roleGroup={roleGroup}
        governorate={currentUser?.governorate || undefined}
        isMutedThisSession={isMutedThisSession}
        onToggleMuteSession={() => {
          updateProactiveState((prev) => ({
            ...prev,
            mutedUntilMs: prev.mutedUntilMs > Date.now() ? 0 : Date.now() + 2 * 60 * 60 * 1000,
          }));
        }}
        speakingId={speakingId}
        onSpeakText={handleToggleSpeakItem}
        onCopyCoupon={handleCopyCoupon}
        onShareCampaign={(camp) => {
          const shareText = `${camp.title}\n${camp.yemeniMessage}${camp.couponCode ? `\nكود الخصم: ${camp.couponCode}` : ''}`;
          if (typeof navigator !== 'undefined' && navigator.share) {
            void navigator.share({ title: camp.title, text: shareText }).catch(() => {});
          } else {
            try {
              void navigator.clipboard?.writeText(shareText);
            } catch {
              // ignore
            }
            setProactiveNotice('تم نسخ العرض للمشاركة في واتساب.');
            window.setTimeout(() => setProactiveNotice(null), 2200);
          }
          updateProactiveState((prev) =>
            recordMissionProgress(prev, proactiveConfig, 'share_offer', roleGroup)
          );
        }}
        onNavigateSection={(sec) => {
          onNavigateSection?.(sec);
        }}
        onClaimMission={(missionId) => {
          updateProactiveState((prev) => claimMissionReward(prev, proactiveConfig, missionId).state);
        }}
        onCompleteTour={() => {
          updateProactiveState((prev) => {
            const withTour = prev.completedTourRoles.includes(roleGroup)
              ? prev
              : { ...prev, completedTourRoles: [...prev.completedTourRoles, roleGroup] };
            return recordMissionProgress(withTour, proactiveConfig, 'complete_tour', roleGroup);
          });
        }}
        onRecordCampaignView={() => {
          updateProactiveState((prev) =>
            recordMissionProgress(prev, proactiveConfig, 'view_campaigns', roleGroup)
          );
        }}
        dockClass={dockPosClass}
      />
    );
  }

  if (!expanded) {
    if (!kanzLivePlacement.visible) {
      return null;
    }
    return (
      <div
        dir="rtl"
        data-testid="kanz-ai-companion-pill"
        data-float-side={kanzLivePlacement.side}
        data-mood={mood}
        style={kanzLiveFloatStyle}
        className={`kanz-ai-launcher-anchor kanz-float-positioned fixed ${dockPosClass} z-[45] ${kanzLivePlacement.visibilityClass} flex-col items-end gap-2 pointer-events-none`}
      >
        {proactiveNotice && (
          <div
            role="status"
            className="pointer-events-auto px-3 py-1.5 rounded-xl bg-[#121619] text-white text-[11px] font-bold shadow-lg"
          >
            {proactiveNotice}
          </div>
        )}

        {activePulse && !easyMode && (
          <KanzLiveProactivePulse
            pulse={activePulse}
            speaking={speakingId === activePulse.id}
            onSpeak={() => handleToggleSpeakItem(activePulse.id, activePulse.spokenText)}
            onAction={handlePulseAction}
            onDismiss={handleDismissPulse}
            onExpandHub={() => {
              const targetTab = activePulse.openDrawerTab || 'campaigns';
              setActivePulse(null);
              setHubTab(targetTab);
              setHubOpen(true);
              if (targetTab === 'campaigns') {
                updateProactiveState((prev) =>
                  recordMissionProgress(prev, proactiveConfig, 'view_campaigns', roleGroup)
                );
              }
            }}
          />
        )}

        <div className="flex items-center pointer-events-auto">
          <button
            type="button"
            data-testid="kanz-live-launcher-btn"
            onClick={() => {
              unlockArabicAudioPlayback();
              stopSpeaking();
              setActivePulse(null);
              setExpanded(false);
              setLiveOpen(true);
            }}
            aria-label={`فتح ${kanzLiveBtnConfig.label} والعروض والتحديات`}
            style={
              kanzLiveCustomColor
                ? {
                    backgroundColor: kanzLiveBtnConfig.bgColor,
                    color: kanzLiveBtnConfig.textColor || '#FFFFFF',
                  }
                : undefined
            }
            className={`group relative flex items-center gap-2 px-3.5 h-11 ${
              kanzLiveCustomColor
                ? 'hover:brightness-110 border-white/25'
                : 'bg-gradient-to-l from-[#0E7C5B] to-[#044732] hover:from-[#0B6449] hover:to-[#033726] text-white border-emerald-300/40'
            } border rounded-full sm:rounded-2xl shadow-2xl text-xs font-bold cursor-pointer transition-all hover:scale-105 backdrop-blur-md`}
          >
            <ExpressiveMascot
              id={activeSectionCharacter.mascotId}
              size="xs"
              motion="wave"
              darkSurface
              alt={activeSectionCharacter.nameAr}
              className="!w-8 !h-8 !rounded-full !p-0.5 overflow-hidden shrink-0"
              imageClassName="!w-7 !h-7"
            />
            <span className="font-black whitespace-nowrap">{kanzLiveBtnConfig.label}</span>
            <span className="hidden sm:inline text-[11px] opacity-85 font-medium whitespace-nowrap">
              · {activeSectionCharacter.nameAr}
            </span>
            {readyMissionCount > 0 && (
              <span
                data-testid="kanz-live-ready-badge"
                className="min-w-[20px] h-5 px-1.5 rounded-full bg-amber-400 text-[#121619] text-[10px] font-black inline-flex items-center justify-center tabular-nums shadow-xs"
              >
                {readyMissionCount}
              </span>
            )}
          </button>
        </div>
      </div>
    );
  }

  return (
    <aside
      dir="rtl"
      role="dialog"
      aria-label="رفيق كنز اليمن الذكي"
      data-testid="kanz-ai-companion-drawer"
      data-mood={mood}
      className={`kanz-ai-launcher-anchor fixed ${easyMode ? 'bottom-16' : 'bottom-24'} ${desktopBottomClass} ${dockPosClass} z-50 w-[calc(100vw-1.5rem)] max-w-[400px] max-h-[78dvh] bg-[#F7F6F2] border border-[#D1CEC5] rounded-2xl shadow-2xl overflow-hidden flex flex-col`}
    >
      {/* Header */}
      <div className="bg-[#121619] text-white px-3 py-2 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Character3DStage
            mascotId={activeSectionCharacter.mascotId}
            mood={mood}
            accentHex={activeSectionCharacter.accentHex}
            ringHex={activeSectionCharacter.ringHex}
            size={56}
            darkSurface
            alt={`${activeSectionCharacter.nameAr} - ${activeSectionCharacter.roleAr}`}
          />
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-bold truncate">
              {activeSectionCharacter.nameAr}
            </h2>
            <p className="text-[11px] text-[#CBD5E1] truncate">
              {currentUser
                ? `${activeSectionCharacter.roleAr} · ${getMoodLabelAr(mood)}`
                : 'سجّل الدخول للتفعيل'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setHistory([]);
                setErrorMsg('');
              }}
              aria-label="محادثة جديدة"
              title="محادثة جديدة"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#CBD5E1] hover:bg-white/10 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setDockSide((prev) => (prev === 'left' ? 'right' : 'left'))}
            aria-label="نقل موقع نافذة الرفيق لليمين أو اليسار"
            title="نقل لليمين / اليسار"
            className="hidden sm:flex min-w-[40px] min-h-[40px] items-center justify-center rounded-xl text-[#CBD5E1] hover:bg-white/10 cursor-pointer"
          >
            <MoveHorizontal className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !ttsMuted;
              setTtsMuted(next);
              if (next) stopSpeaking();
            }}
            aria-label={ttsMuted ? 'تشغيل النطق الصوتي' : 'كتم الصوت'}
            title={ttsMuted ? 'تشغيل النطق الصوتي' : 'كتم الصوت'}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#CBD5E1] hover:bg-white/10 cursor-pointer"
          >
            {ttsMuted ? (
              <VolumeX className="w-4 h-4 text-amber-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#6EE7B7]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              setExpanded(false);
            }}
            aria-label="إغلاق رفيق كنز اليمن"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#CBD5E1] hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <>
      {currentUser && (
        <div className="border-b border-[#E2DFD7] shrink-0">
          <div
            className={`px-3 py-2 text-[11px] flex items-center justify-between gap-2 ${
              proactiveInsight?.tone === 'warn'
                ? 'bg-[#FDF8EE] text-[#78350F]'
                : 'bg-white text-[#4B5563]'
            }`}
          >
            <span className="truncate font-mono-num">
              {proactiveInsight
                ? proactiveInsight.text
                : `الواجهة: ${SECTION_LABELS_AR[activeScreen] || activeScreen} · حماية Escrow 2.0`}
            </span>
            {proactiveInsight?.actionLabel && proactiveInsight.onAction ? (
              <button
                type="button"
                onClick={proactiveInsight.onAction}
                className="text-[11px] font-bold text-[#0E7C5B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {proactiveInsight.actionLabel}
              </button>
            ) : (
              onOpenFullStudio && (
                <button
                  type="button"
                  onClick={() => {
                    setExpanded(false);
                    onOpenFullStudio();
                  }}
                  className="text-[11px] font-bold text-[#0E7C5B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  الاستوديو الذكي
                </button>
              )
            )}
          </div>
          {activeSettings.personas.length > 1 && (
            <div className="px-3 py-1.5 bg-[#F7F6F2] border-t border-[#ECE9E1] flex items-center justify-between gap-2 text-[11px]">
              <label
                htmlFor="companion-persona-select"
                className="font-bold text-[#4B5563] whitespace-nowrap shrink-0"
              >
                الشخصية والصوت:
              </label>
              <select
                id="companion-persona-select"
                value={activePersona.id}
                onChange={(e) => {
                  stopSpeaking();
                  setSelectedPersonaId(e.target.value);
                }}
                className="flex-1 min-w-0 px-2 py-1 bg-white border border-[#D1CEC5] rounded-lg text-[11px] font-semibold text-[#121619]"
              >
                {activeSettings.personas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.gender === 'female' ? 'صوت فتاة' : 'صوت رجل'} ({YEMENI_DIALECT_LABELS[p.dialect].labelAr})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Voice Speed Selector (محدد سرعة الصوت) */}
          <div className="px-3 py-1.5 bg-[#FAF9F6] border-t border-[#ECE9E1] flex items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-[#4B5563] flex items-center gap-1 shrink-0">
              <Sliders className="w-3.5 h-3.5 text-[#0E7C5B]" />
              <span>محدد سرعة الصوت:</span>
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono-num font-bold text-[#0E7C5B] text-xs">
                {voiceSpeed.toFixed(2)}x
              </span>
              <div className="flex items-center gap-1">
                {[
                  { label: '0.85x', rate: 0.85, title: 'هادئ' },
                  { label: '1.0x', rate: 1.0, title: 'طبيعي' },
                  { label: '1.15x', rate: 1.15, title: 'سريع' },
                  { label: '1.25x', rate: 1.25, title: 'خاطف' },
                ].map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    title={s.title}
                    onClick={() => {
                      setVoiceSpeed(s.rate);
                      setStoredVoiceSpeed(s.rate);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-colors ${
                      Math.abs(voiceSpeed - s.rate) < 0.04
                        ? 'bg-[#0E7C5B] text-white'
                        : 'bg-white border border-[#D1CEC5] text-[#121619] hover:border-[#0E7C5B]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-2.5">
        {!currentUser ? (
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 text-center space-y-3">
            <p className="text-xs text-[#4B5563] leading-relaxed">
              حياك الله في كنز اليمن! سجّل دخولك لأساعدك في متابعة طلباتك، البحث بالصورة والنص، أو إدارة عهدتك ومبيعاتك.
            </p>
            <button
              type="button"
              onClick={() => {
                setExpanded(false);
                onOpenAuth();
              }}
              className="px-4 min-h-[44px] bg-[#0E7C5B] text-white text-xs font-bold rounded-xl hover:bg-[#0B6449] cursor-pointer"
            >
              تسجيل الدخول
            </button>
          </div>
        ) : assistantDisabledForUser ? (
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 text-center space-y-2">
            <p className="text-xs font-bold text-[#121619]">
              خدمة المساعد الصوتي متوقفة مؤقتاً من الإدارة
            </p>
            <p className="text-[11px] text-[#4B5563] leading-relaxed">
              يمكنك تصفح المتاجر والعقارات والحراج كالمعتاد لحين إعادة التفعيل من لوحة التحكم.
            </p>
          </div>
        ) : history.length === 0 ? (
          <div className="space-y-2.5">
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-3 text-xs text-[#121619] leading-relaxed space-y-2">
              <div className="text-[11px] font-bold text-[#0E7C5B]">
                {activeSectionCharacter.nameAr} · {activeSectionCharacter.roleAr} ({dialectInfo.labelAr})
              </div>
              <p>{activeSectionCharacter.greetingAr}</p>
              <button
                type="button"
                onClick={() => void speakArabic(activeSectionCharacter.greetingAr, true)}
                className="inline-flex items-center gap-1.5 px-2.5 min-h-[32px] bg-[#F2FBF8] border border-[#0E7C5B]/30 hover:bg-[#E4F6EF] text-[#0E7C5B] rounded-lg text-[11px] font-bold cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
                <span>استمع لترحيب {activeSectionCharacter.nameAr.split(' ')[0]}</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeSectionCharacter.quickPrompts.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendCompanionQuery(chip.prompt, 'companion_chat')}
                  className="px-3 min-h-[38px] bg-[#F2FBF8] border border-[#0E7C5B]/30 hover:border-[#0E7C5B] rounded-xl text-[11px] font-bold text-[#0E7C5B] cursor-pointer text-right"
                >
                  {chip.label}
                </button>
              ))}
              {chips.slice(0, 2).map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendCompanionQuery(chip.prompt, chip.mode)}
                  className="px-3 min-h-[38px] bg-white border border-[#D1CEC5] hover:border-[#0E7C5B] rounded-xl text-[11px] font-semibold text-[#121619] cursor-pointer text-right"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          history.map((msg, idx) => {
            const isLastAssistant =
              msg.role === 'assistant' && idx === history.length - 1;
            return (
              <div
                key={msg.id}
                className={`rounded-xl p-3 text-xs space-y-2 ${
                  msg.role === 'user'
                    ? 'bg-[#0E7C5B] text-white mr-6'
                    : 'bg-white border border-[#E2DFD7] text-[#121619] ml-3'
                }`}
              >
                {msg.imagePreviewUrl && (
                  <img
                    src={msg.imagePreviewUrl}
                    alt="صورة مرفقة"
                    className="w-28 h-28 object-cover rounded-lg border border-white/25"
                  />
                )}
                <p className="leading-relaxed whitespace-pre-line">{msg.text}</p>
                {msg.role === 'assistant' && (
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => void speakArabic(msg.text, true)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold text-[#0E7C5B] bg-[#F2FBF8] hover:bg-[#E4F6EF] border border-[#0E7C5B]/25 rounded-lg cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3 shrink-0" />
                      <span>استماع</span>
                    </button>
                  </div>
                )}

                {msg.payload?.generatedDescription && (
                  <div className="p-2.5 bg-[#FDF8EE] border border-[#E6CE9A] rounded-lg space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#78350F]">
                        {msg.payload.generatedTitle || 'نص تسويقي جاهز'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(
                            msg.payload?.generatedDescription || ''
                          );
                          setCopiedId(msg.id);
                          window.setTimeout(() => setCopiedId(null), 1800);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-[#E6CE9A] rounded cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3 h-3 text-[#0E7C5B]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId === msg.id ? 'نُسخ' : 'نسخ'}</span>
                      </button>
                    </div>
                    <p className="text-[#121619] leading-relaxed">
                      {msg.payload.generatedDescription}
                    </p>
                  </div>
                )}

                {msg.payload && msg.payload.matches.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {msg.payload.matches.slice(0, 3).map((item) => (
                      <button
                        key={`${item.kind}-${item.id}`}
                        type="button"
                        onClick={() => {
                          onSelectMatch(item);
                          setExpanded(false);
                        }}
                        className="w-full p-2.5 bg-[#F7F6F2] hover:border-[#0E7C5B] border border-[#E2DFD7] rounded-xl text-right flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[11px] truncate text-[#121619]">
                            {item.title}
                          </div>
                          <div className="text-[10px] text-[#4B5563] truncate font-mono-num">
                            {item.subtitle}
                            {typeof item.price === 'number' && item.price > 0
                              ? ` · ${formatYER(item.price)}`
                              : ''}
                          </div>
                        </div>
                        <ArrowLeft className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                {msg.payload?.suggestedActions &&
                  msg.payload.suggestedActions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {msg.payload.suggestedActions.map((act, aIdx) => (
                        <button
                          key={`${msg.id}-act-${aIdx}`}
                          type="button"
                          onClick={() => handleActionClick(act)}
                          className="px-2.5 min-h-[34px] bg-[#F2FBF8] border border-[#0E7C5B]/35 hover:bg-[#E4F6EF] text-[#0E7C5B] rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  )}

                {isLastAssistant &&
                  msg.payload?.followUpChips &&
                  msg.payload.followUpChips.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1 border-t border-[#ECE9E1]">
                      {msg.payload.followUpChips.map((followUp) => (
                        <button
                          key={followUp}
                          type="button"
                          disabled={loading}
                          onClick={() => void sendCompanionQuery(followUp)}
                          className="px-2.5 py-1 bg-[#F7F6F2] hover:border-[#0E7C5B] border border-[#E2DFD7] rounded-lg text-[10px] font-semibold text-[#121619] cursor-pointer text-right"
                        >
                          {followUp}
                        </button>
                      ))}
                    </div>
                  )}
              </div>
            );
          })
        )}

        {loading && (
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-3 text-xs text-[#4B5563] ml-3">
            رفيق كنز يراجع بيانات السوق وحسابك الآن...
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mx-3 mb-2 p-2.5 bg-red-50 border border-red-200 text-red-800 text-[11px] rounded-xl"
        >
          {errorMsg}
        </div>
      )}

      {/* Attached Image Preview Strip */}
      {attachedImage && (
        <div className="mx-3 mb-2 px-2.5 py-1.5 bg-white border border-[#0E7C5B]/40 rounded-xl flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={attachedImage.dataUrl}
              alt="معاينة الصورة المرفقة"
              className="w-9 h-9 rounded-lg object-cover border border-[#E2DFD7] shrink-0"
            />
            <span className="text-[11px] font-semibold text-[#121619] truncate">
              صورة جاهزة للبحث والتحليل الذكي
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAttachedImage(null)}
            aria-label="إزالة الصورة المرفقة"
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-[#4B5563] hover:bg-[#F7F6F2] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Composer */}
      {currentUser && !assistantDisabledForUser && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendCompanionQuery(prompt);
          }}
          className="p-2.5 border-t border-[#E2DFD7] bg-white flex items-center gap-1.5 shrink-0"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleImagePick(e)}
            className="sr-only"
            aria-label="إرفاق صورة للبحث البصري"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading}
            aria-label="بحث بالصورة"
            title="بحث أو تحليل بالصورة"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center bg-[#F7F6F2] text-[#121619] border border-[#D1CEC5] hover:border-[#0E7C5B] cursor-pointer shrink-0"
          >
            <ImagePlus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleVoiceInput}
            aria-label={isListening ? 'إيقاف الاستماع الصوتي' : 'تحدث بالصوت'}
            title={isListening ? 'إيقاف الاستماع' : 'اسأل بالصوت (عربي)'}
            className={`min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer shrink-0 ${
              isListening
                ? 'bg-red-600 text-white'
                : 'bg-[#F7F6F2] text-[#121619] border border-[#D1CEC5] hover:border-[#0E7C5B]'
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <label htmlFor="kanz-companion-input" className="sr-only">
            اكتب سؤالك لرفيق كنز اليمن
          </label>
          <input
            id="kanz-companion-input"
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              attachedImage
                ? 'أضف تفاصيل عن الصورة (اختياري)...'
                : 'اسأل رفيق كنز اليمن...'
            }
            className="flex-1 min-w-0 px-3 min-h-[44px] text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl focus:outline-2 focus:outline-[#0E7C5B]"
          />
          <button
            type="submit"
            disabled={loading || (prompt.trim().length < 2 && !attachedImage)}
            aria-label="إرسال"
            className="min-w-[44px] min-h-[44px] bg-[#0E7C5B] text-white rounded-xl flex items-center justify-center hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      )}
      </>
    </aside>
  );
};
