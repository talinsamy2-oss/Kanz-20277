import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getAuthSessionToken } from '../services/localAppStorage';
import {
  ArrowLeft,
  Bot,
  Camera,
  Check,
  Copy,
  Radio,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  Store,
  Volume2,
  X,
} from 'lucide-react';
import type { AiAssistantSettings, PlatformUser } from '../types/platform';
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
import {
  getStoredVoiceSpeed,
  playArabicSpeech,
  setStoredVoiceSpeed,
} from '../utils/arabicSpeechPlayer';
import type { AppSection } from './TopNavbar';
import { merchantCatalogAiLib, storefrontAiLib } from '../lib/ai';

interface AiAssistantWidgetProps {
  open: boolean;
  onClose: () => void;
  currentUser: PlatformUser | null;
  aiSettings?: AiAssistantSettings;
  onOpenAuth: () => void;
  onOpenLiveAssistant?: () => void;
  onSelectMatch: (item: AiMatchedItem) => void;
  onNavigateSection?: (section: AppSection) => void;
  onInspectOrder?: (orderId: string) => void;
  onApplyMerchantSuggestion?: (payload: {
    title?: string;
    description?: string;
    promoText?: string;
  }) => void;
}

function getSessionToken(): string {
  return (getAuthSessionToken() || '').trim();
}

const SAMPLE_PROMPTS: { mode: AiAssistantMode; label: string; text: string }[] = [
  {
    mode: 'semantic_search',
    label: 'بحث عقاري ذكي',
    text: 'أبحث عن شقة مفروشة أو عقار مناسب في صنعاء بميزانية معقولة وقريب من الخدمات',
  },
  {
    mode: 'semantic_search',
    label: 'بحث منتجات وحرفيين',
    text: 'أحتاج فني صيانة أو أدوات كهربائية موثوقة مع توصيل سريع في صنعاء أو عدن',
  },
  {
    mode: 'customer_chat',
    label: 'استشارة ميزانية',
    text: 'ما هي أفضل المتاجر الموثوقة والمضمونة في كنز اليمن لميزانية 50000 ريال؟',
  },
];

export const AiAssistantWidget: React.FC<AiAssistantWidgetProps> = ({
  open,
  onClose,
  currentUser,
  aiSettings,
  onOpenAuth,
  onOpenLiveAssistant,
  onSelectMatch,
  onNavigateSection,
  onInspectOrder,
  onApplyMerchantSuggestion,
}) => {
  const canMerchantAssist =
    currentUser?.role === 'merchant' ||
    currentUser?.role === 'craftsman' ||
    currentUser?.role === 'admin' ||
    currentUser?.role === 'staff';

  const [mode, setMode] = useState<AiAssistantMode>('semantic_search');
  const [prompt, setPrompt] = useState('');
  const [budgetInput, setBudgetInput] = useState('');
  const [productTitleInput, setProductTitleInput] = useState('');
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>('');
  const [voiceSpeed, setVoiceSpeed] = useState<number>(() => getStoredVoiceSpeed());
  const [loading, setLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<AiAssistantPayload | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [turns, setTurns] = useState<AiConversationTurn[]>([]);
  const [attachedImage, setAttachedImage] = useState<{
    dataUrl: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    base64: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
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

  const stopAudioPlayback = () => {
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
    setIsSpeaking(false);
  };

  useEffect(() => {
    if (!open) {
      stopAudioPlayback();
      return;
    }
    const onKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') {
        stopAudioPlayback();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stopAudioPlayback();
    };
  }, [open, onClose]);

  if (!open) return null;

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
        err instanceof Error ? err.message : 'تعذر قراءة أو ضغط الصورة المرفقة.'
      );
    }
  };

  const handleSubmit = async (
    e?: React.FormEvent,
    overridePrompt?: string,
    overrideMode?: AiAssistantMode
  ) => {
    if (e) e.preventDefault();
    const activePrompt = (overridePrompt ?? prompt).trim();
    const activeMode = overrideMode ?? mode;

    if (!currentUser) {
      setErrorMsg('يرجى تسجيل الدخول أولاً للاستفادة من مساعد كنز الذكي.');
      return;
    }
    if (activePrompt.length < 3 && !attachedImage) {
      setErrorMsg('يرجى كتابة استفسار من 3 أحرف على الأقل أو إرفاق صورة للتحليل.');
      return;
    }

    const effectivePrompt =
      activePrompt.length >= 2
        ? activePrompt
        : activeMode === 'merchant_assist'
          ? 'حلل صورة المنتج المرفقة واكتب عنواناً ووصفاً تسويقياً وعرضاً ترويجياً احترافياً.'
          : 'حلل هذه الصورة واقترح أقرب المنتجات أو الخدمات المطابقة في كنز اليمن.';

    setLoading(true);
    setErrorMsg('');
    try {
      const budgetNum = Number(budgetInput);
      const data =
        activeMode === 'merchant_assist'
          ? await merchantCatalogAiLib.askMerchantAdvisor({
              prompt: effectivePrompt,
              productTitle: productTitleInput.trim() || undefined,
              personaId: activePersona.id,
              history: turns.slice(-6),
              imageBase64: attachedImage?.base64,
              imageMimeType: attachedImage?.mimeType,
            })
          : await storefrontAiLib.askConcierge({
              mode:
                activeMode === 'semantic_search' ||
                activeMode === 'companion_chat' ||
                activeMode === 'voice_chat' ||
                activeMode === 'image_lookup'
                  ? activeMode
                  : 'customer_chat',
              prompt: effectivePrompt,
              personaId: activePersona.id,
              budget:
                Number.isFinite(budgetNum) && budgetNum > 0 ? budgetNum : undefined,
              history: turns.slice(-6),
              imageBase64: attachedImage?.base64,
              imageMimeType: attachedImage?.mimeType,
            });

      const nextResult: AiAssistantPayload = {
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

      setResult(nextResult);
      setTurns((prev) => [
        ...prev.slice(-6),
        { role: 'user', text: effectivePrompt },
        { role: 'model', text: nextResult.reply },
      ]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر الاتصال بخدمة المساعد الذكي.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleActionClick = (action: AiActionSuggestion) => {
    if (action.type === 'inspect_order' && action.orderId && onInspectOrder) {
      onInspectOrder(action.orderId);
      onClose();
      return;
    }
    if (
      action.type === 'apply_merchant_draft' &&
      result &&
      onApplyMerchantSuggestion
    ) {
      onApplyMerchantSuggestion({
        title: result.generatedTitle,
        description: result.generatedDescription,
        promoText: result.promoOfferText,
      });
      onClose();
      return;
    }
    if (action.section && onNavigateSection) {
      onNavigateSection(action.section as AppSection);
      onClose();
    }
  };

  const speakReplyWithYemeniVoice = async (text: string) => {
    if (isSpeaking) {
      stopAudioPlayback();
      return;
    }
    const cleanText = text.trim().slice(0, 620);
    if (!cleanText) return;

    stopAudioPlayback();
    const controller = new AbortController();
    ttsAbortRef.current = controller;
    setIsSpeaking(true);

    try {
      const resolvedVoiceName =
        activeSettings.voiceName || activePersona.voiceName;
      const resolvedGender: 'male' | 'female' =
        resolvedVoiceName === 'Kore' || resolvedVoiceName === 'Zephyr'
          ? 'female'
          : 'male';
      await playArabicSpeech({
        text: cleanText,
        personaId: activePersona.id,
        voiceName: resolvedVoiceName,
        dialect: activeSettings.dialect || 'yemeni_balanced',
        section: 'storefront',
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
        onStart: () => setIsSpeaking(true),
        onEnded: () => setIsSpeaking(false),
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذر تشغيل النطق العربي للمساعد حالياً.'
      );
    } finally {
      if (ttsAbortRef.current === controller) ttsAbortRef.current = null;
      audioRef.current = null;
      setIsSpeaking(false);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedKey(key);
      window.setTimeout(
        () => setCopiedKey((prev) => (prev === key ? null : prev)),
        2000
      );
    } catch {
      // Ignore clipboard failure
    }
  };

  const kindLabel = (kind: AiMatchedItem['kind']): string => {
    if (kind === 'store') return 'متجر / حرفي';
    if (kind === 'real_estate') return 'عقار';
    if (kind === 'haraj') return 'حراج';
    return 'منتج / خدمة';
  };

  const showImageUploader = mode === 'image_lookup' || mode === 'merchant_assist';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="المساعد الذكي والبحث الدلالي في كنز اليمن"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        dir="rtl"
        className="bg-[#F7F6F2] border border-[#E2DFD7] rounded-t-3xl sm:rounded-2xl max-w-2xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden text-right"
      >
        {/* Header */}
        <div className="bg-[#121619] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0E7C5B] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-[#D4A459]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                استوديو كنز اليمن الذكي · {activePersona.name}
              </h2>
              <p className="text-[11px] text-[#CBD5E1] truncate">
                {dialectInfo.labelAr} · بحث دلالي وتحليل بصري ومساعد التجار
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {currentUser && onOpenLiveAssistant && (
              <button
                type="button"
                data-testid="studio-open-live-btn"
                onClick={() => {
                  onClose();
                  onOpenLiveAssistant();
                }}
                className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-extrabold cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                <span>المساعد لايف</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المساعد الذكي"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#CBD5E1] hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
          {!currentUser ? (
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-6 text-center space-y-3">
              <Bot className="w-10 h-10 text-[#0E7C5B] mx-auto" />
              <h3 className="text-base font-bold text-[#121619]">
                سجّل الدخول لتفعيل المساعد الذكي الشخصي
              </h3>
              <p className="text-xs text-[#4B5563] leading-relaxed max-w-md mx-auto">
                يعتمد مساعد كنز الذكي على كتالوج المتاجر والعقارات والحراج الحي ويحفظ خصوصية بحثك عبر جلستك الموثقة.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="px-5 py-2.5 min-h-[44px] bg-[#0E7C5B] text-white text-xs sm:text-sm font-bold rounded-xl hover:bg-[#0B6449] cursor-pointer"
              >
                تسجيل الدخول / إنشاء حساب
              </button>
            </div>
          ) : (
            <>
              {/* Segmented Mode Switcher */}
              <div
                className={`grid gap-1.5 bg-white p-1.5 rounded-xl border border-[#E2DFD7] ${
                  canMerchantAssist
                    ? 'grid-cols-2 sm:grid-cols-4'
                    : 'grid-cols-3'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setMode('semantic_search')}
                  className={`py-2 px-2.5 min-h-[42px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    mode === 'semantic_search'
                      ? 'bg-[#0E7C5B] text-white'
                      : 'text-[#4B5563] hover:text-[#121619]'
                  }`}
                >
                  <Search className="w-3.5 h-3.5 shrink-0" />
                  <span>بحث دلالي</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('image_lookup')}
                  className={`py-2 px-2.5 min-h-[42px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    mode === 'image_lookup'
                      ? 'bg-[#0E7C5B] text-white'
                      : 'text-[#4B5563] hover:text-[#121619]'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span>بحث بالصورة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('customer_chat')}
                  className={`py-2 px-2.5 min-h-[42px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    mode === 'customer_chat'
                      ? 'bg-[#0E7C5B] text-white'
                      : 'text-[#4B5563] hover:text-[#121619]'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5 shrink-0" />
                  <span>مساعد شخصي</span>
                </button>
                {canMerchantAssist && (
                  <button
                    type="button"
                    onClick={() => setMode('merchant_assist')}
                    className={`py-2 px-2.5 min-h-[42px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                      mode === 'merchant_assist'
                        ? 'bg-[#121619] text-[#D4A459]'
                        : 'text-[#4B5563] hover:text-[#121619]'
                    }`}
                  >
                    <Store className="w-3.5 h-3.5 shrink-0" />
                    <span>استوديو التاجر</span>
                  </button>
                )}
              </div>

              {/* Quick Suggestions */}
              {mode !== 'merchant_assist' && mode !== 'image_lookup' && (
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setMode(item.mode);
                        setPrompt(item.text);
                        void handleSubmit(undefined, item.text, item.mode);
                      }}
                      className="px-3 min-h-[36px] bg-white border border-[#E2DFD7] hover:border-[#0E7C5B] rounded-xl text-[11px] font-semibold text-[#121619] cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Form */}
              <form
                onSubmit={handleSubmit}
                className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3"
              >
                {activeSettings.personas.length > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#ECE9E1]">
                    <label
                      htmlFor="widget-persona-select"
                      className="text-xs font-bold text-[#121619]"
                    >
                      شخصية ولهجة المساعد اليمنية:
                    </label>
                    <select
                      id="widget-persona-select"
                      value={activePersona.id}
                      onChange={(e) => {
                        stopAudioPlayback();
                        setSelectedPersonaId(e.target.value);
                      }}
                      className="px-3 min-h-[38px] text-xs font-semibold bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-[#121619]"
                    >
                      {activeSettings.personas.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — {p.gender === 'female' ? 'صوت فتاة' : 'صوت رجل'} ({YEMENI_DIALECT_LABELS[p.dialect].labelAr})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Voice Speed Selector Bar (محدد سرعة الصوت) */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-[#4B5563]">
                    <Sliders className="w-3.5 h-3.5 text-[#0E7C5B]" />
                    <span>محدد سرعة الصوت:</span>
                    <span className="font-mono-num font-black text-[#0E7C5B]">
                      {voiceSpeed.toFixed(2)}x
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {[
                      { label: '0.85x', rate: 0.85, title: 'هادئ ومتأنٍ' },
                      { label: '1.0x', rate: 1.0, title: 'طبيعي قياسي' },
                      { label: '1.15x', rate: 1.15, title: 'سريع وتفاعلي' },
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
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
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
                {showImageUploader && (
                  <div className="space-y-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => void handleImagePick(e)}
                      className="sr-only"
                      aria-label="رفع صورة للتحليل الذكي"
                    />
                    {attachedImage ? (
                      <div className="flex items-center justify-between gap-3 p-2.5 bg-[#F7F6F2] border border-[#0E7C5B]/35 rounded-xl">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={attachedImage.dataUrl}
                            alt="الصورة المرفقة للتحليل"
                            className="w-14 h-14 object-cover rounded-lg border border-[#E2DFD7] shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#121619]">
                              تم تجهيز الصورة للتحليل البصري
                            </div>
                            <div className="text-[11px] text-[#4B5563]">
                              {mode === 'merchant_assist'
                                ? 'سيتم صياغة وصف تسويقي مستوحى من الصورة'
                                : 'سيتم مطابقة الصورة مع الكتالوج الحي'}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAttachedImage(null)}
                          className="px-2.5 min-h-[36px] text-[11px] font-bold text-red-700 hover:bg-red-50 rounded-lg cursor-pointer shrink-0"
                        >
                          إزالة
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full min-h-[56px] px-4 py-3 border border-dashed border-[#0E7C5B]/50 hover:border-[#0E7C5B] bg-[#F7F6F2] rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-[#0E7C5B] cursor-pointer"
                      >
                        <Camera className="w-4 h-4 shrink-0" />
                        <span>
                          {mode === 'merchant_assist'
                            ? 'أرفق صورة المنتج لتوليد الوصف تلقائياً (اختياري)'
                            : 'اختر صورة منتج أو جهاز أو عقار للبحث عن شبيهه'}
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {mode === 'merchant_assist' ? (
                  <div>
                    <label
                      htmlFor="ai-merchant-title"
                      className="block text-xs font-bold text-[#121619] mb-1"
                    >
                      اسم المنتج أو الخدمة الحرفية (اختياري)
                    </label>
                    <input
                      id="ai-merchant-title"
                      type="text"
                      value={productTitleInput}
                      onChange={(e) => setProductTitleInput(e.target.value)}
                      placeholder="مثال: عسل سدر دوعني فاخر أو صيانة طاقة شمسية"
                      className="w-full px-3.5 min-h-[44px] text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                    />
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="ai-budget-input"
                      className="block text-xs font-bold text-[#121619] mb-1"
                    >
                      الحد الأقصى للميزانية بالريال اليمني (اختياري)
                    </label>
                    <input
                      id="ai-budget-input"
                      type="number"
                      min={0}
                      value={budgetInput}
                      onChange={(e) => setBudgetInput(e.target.value)}
                      placeholder="مثال: 150000"
                      className="w-full px-3.5 min-h-[44px] text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl font-mono-num"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="ai-prompt-textarea"
                    className="block text-xs font-bold text-[#121619] mb-1"
                  >
                    {mode === 'merchant_assist'
                      ? 'صف سلعتك أو عرضك الترويجي المطلوب'
                      : mode === 'image_lookup'
                        ? 'أضف أي ملاحظات حول الصورة (اختياري)'
                        : 'اكتب طلبك بلغة طبيعية'}
                  </label>
                  <textarea
                    id="ai-prompt-textarea"
                    rows={3}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder={
                      mode === 'merchant_assist'
                        ? 'اكتب وصفاً مختصراً وسأصيغ لك عنواناً ووصفاً جذاباً وعرضاً ترويجياً...'
                        : mode === 'image_lookup'
                          ? 'مثال: أبحث عن نفس هذا الموديل بسعر أقل أو في صنعاء'
                          : 'مثال: أبحث عن شقة مفروشة في صنعاء بحدود سعر معقول وقريبة من الخدمات'
                    }
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl resize-none focus:outline-2 focus:outline-[#0E7C5B]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#4B5563]">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0E7C5B]" />
                    <span>استعلام مؤمّن عبر الخادم وببيانات السوق الحية</span>
                  </span>
                  <div className="flex items-center gap-2">
                    {(result || turns.length > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          setResult(null);
                          setTurns([]);
                          setPrompt('');
                          setAttachedImage(null);
                          setErrorMsg('');
                        }}
                        className="inline-flex items-center gap-1 px-3 min-h-[44px] bg-[#F7F6F2] border border-[#D1CEC5] text-[#121619] text-xs font-bold rounded-xl hover:border-[#0E7C5B] cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>جديد</span>
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={loading || (prompt.trim().length < 3 && !attachedImage)}
                      className="inline-flex items-center gap-1.5 px-4 min-h-[44px] bg-[#0E7C5B] text-white text-xs sm:text-sm font-bold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <Send className="w-4 h-4" />
                      <span>{loading ? 'جاري التحليل...' : 'إرسال للمساعد'}</span>
                    </button>
                  </div>
                </div>
              </form>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3.5 bg-red-50 border border-red-200 text-red-800 text-xs rounded-xl leading-relaxed"
                >
                  {errorMsg}
                </div>
              )}

              {result && (
                <div className="space-y-4">
                  <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#0E7C5B]">
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span>
                          رد {activePersona.name} · {dialectInfo.labelAr}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void speakReplyWithYemeniVoice(
                            result.spokenReply || result.reply
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 min-h-[36px] bg-[#F2FBF8] hover:bg-[#E4F6EF] border border-[#0E7C5B]/35 text-[#0E7C5B] rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        {isSpeaking ? (
                          <Square className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>
                          {isSpeaking ? 'إيقاف الصوت' : 'استماع باللهجة اليمنية'}
                        </span>
                      </button>
                    </div>
                    <p className="text-xs sm:text-sm text-[#121619] leading-relaxed whitespace-pre-line">
                      {result.reply}
                    </p>

                    {result.suggestedActions &&
                      result.suggestedActions.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-2 border-t border-[#ECE9E1]">
                          {result.suggestedActions.map((act, idx) => (
                            <button
                              key={`widget-act-${idx}`}
                              type="button"
                              onClick={() => handleActionClick(act)}
                              className="px-3 min-h-[38px] bg-[#F2FBF8] border border-[#0E7C5B]/35 hover:bg-[#E4F6EF] text-[#0E7C5B] rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer"
                            >
                              {act.label}
                            </button>
                          ))}
                        </div>
                      )}

                    {result.followUpChips && result.followUpChips.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#ECE9E1]">
                        {result.followUpChips.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            disabled={loading}
                            onClick={() => {
                              setPrompt(chip);
                              void handleSubmit(undefined, chip, mode);
                            }}
                            className="px-3 min-h-[34px] bg-[#F7F6F2] border border-[#E2DFD7] hover:border-[#0E7C5B] rounded-lg text-[11px] font-semibold text-[#121619] cursor-pointer text-right"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {(result.generatedDescription || result.promoOfferText) && (
                    <div className="bg-[#FDF8EE] border border-[#E6CE9A] rounded-2xl p-4 space-y-3">
                      {result.generatedTitle && (
                        <div>
                          <div className="text-[11px] font-bold text-[#78350F]">
                            العنوان المقترح
                          </div>
                          <div className="text-sm font-bold text-[#121619]">
                            {result.generatedTitle}
                          </div>
                        </div>
                      )}
                      {result.generatedDescription && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#78350F]">
                              الوصف التسويقي الجاهز
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy('desc', result.generatedDescription || '')
                              }
                              className="inline-flex items-center gap-1 px-2.5 min-h-[32px] text-[11px] font-bold bg-white border border-[#E6CE9A] rounded-lg cursor-pointer"
                            >
                              {copiedKey === 'desc' ? (
                                <Check className="w-3 h-3 text-[#0E7C5B]" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{copiedKey === 'desc' ? 'تم النسخ' : 'نسخ'}</span>
                            </button>
                          </div>
                          <p className="text-xs text-[#121619] leading-relaxed bg-white p-3 rounded-xl border border-[#E6CE9A]/60">
                            {result.generatedDescription}
                          </p>
                        </div>
                      )}
                      {result.promoOfferText && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold text-[#78350F]">
                            صيغة العرض الترويجي
                          </div>
                          <p className="text-xs font-semibold text-[#121619] bg-white p-3 rounded-xl border border-[#E6CE9A]/60">
                            {result.promoOfferText}
                          </p>
                        </div>
                      )}
                      {onApplyMerchantSuggestion && (
                        <button
                          type="button"
                          onClick={() => {
                            onApplyMerchantSuggestion({
                              title: result.generatedTitle,
                              description: result.generatedDescription,
                              promoText: result.promoOfferText,
                            });
                            onClose();
                          }}
                          className="px-4 min-h-[42px] bg-[#121619] text-white text-xs font-bold rounded-xl cursor-pointer"
                        >
                          تعبئة في نموذج المتجر
                        </button>
                      )}
                    </div>
                  )}

                  {result.matches.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold text-[#121619]">
                        النتائج المطابقة من كتالوج كنز اليمن ({result.matches.length})
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {result.matches.map((item) => (
                          <button
                            key={`${item.kind}-${item.id}`}
                            type="button"
                            onClick={() => {
                              onSelectMatch(item);
                              onClose();
                            }}
                            className="bg-white border border-[#E2DFD7] hover:border-[#0E7C5B] rounded-xl p-3.5 text-right space-y-1.5 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-bold text-[#0E7C5B]">
                                {kindLabel(item.kind)}
                              </span>
                              {typeof item.price === 'number' && item.price > 0 && (
                                <span className="font-bold font-mono-num text-[#121619]">
                                  {formatYER(item.price)}
                                </span>
                              )}
                            </div>
                            <div className="text-xs sm:text-sm font-bold text-[#121619] line-clamp-1">
                              {item.title}
                            </div>
                            {item.subtitle && (
                              <div className="text-[11px] text-[#4B5563] line-clamp-1">
                                {item.subtitle}
                              </div>
                            )}
                            {item.reason && (
                              <div className="text-[11px] text-[#0E7C5B] flex items-center justify-between gap-1 pt-1">
                                <span className="line-clamp-1">{item.reason}</span>
                                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
