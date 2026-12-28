import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  Check,
  Eye,
  EyeOff,
  Headphones,
  KeyRound,
  Mic,
  Play,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  User,
  UserCheck,
  Volume2,
  Wand2,
} from 'lucide-react';
import type {
  AiAssistantSettings,
  AiPersonaPreset,
  GeminiPrebuiltVoiceName,
  VoiceGender,
  VoiceSpeechEngine,
  YemeniDialectRegion,
} from '../../types/platform';
import {
  DEFAULT_AI_ASSISTANT_SETTINGS,
  GEMINI_VOICE_OPTIONS,
  YEMENI_DIALECT_LABELS,
  mergeAiAssistantSettings,
  repairAndUpgradeAiAssistantSettings,
} from '../../utils/kanzAiHelpers';
import {
  checkAiTtsCapabilities,
  playArabicSpeech,
  runVoiceLibraryDiagnostics,
  setStoredVoiceSpeed,
  type VoiceLibraryDiagnosticReport,
} from '../../utils/arabicSpeechPlayer';
import { LAHGTNA_OMNIVOICE_PRESETS } from '../../lib/ai/lahgtnaOmniVoiceCore';
import { HelperCharactersAdminTab } from './HelperCharactersAdminTab';
import { sanitizeHelperCharactersConfig } from '../../utils/helperCharactersConfig';
import { getAuthSessionToken } from '../../services/localAppStorage';

interface GeminiApiKeyStatus {
  configured: boolean;
  source: 'saved' | 'environment' | 'none';
  maskedKeyHint?: string;
}

interface AiVoiceControlPanelProps {
  settings?: AiAssistantSettings;
  onSaveSettings: (next: AiAssistantSettings) => Promise<void>;
}

export const AiVoiceControlPanel: React.FC<AiVoiceControlPanelProps> = ({
  settings,
  onSaveSettings,
}) => {
  const [draft, setDraft] = useState<AiAssistantSettings>(() =>
    mergeAiAssistantSettings(settings)
  );
  const [editingPersonaId, setEditingPersonaId] = useState<string>(() =>
    mergeAiAssistantSettings(settings).activePersonaId
  );
  const [samplePhrase, setSamplePhrase] = useState<string>(() => {
    const merged = mergeAiAssistantSettings(settings);
    const active =
      merged.personas.find((p) => p.id === merged.activePersonaId) ||
      merged.personas[0];
    return active.greetingText;
  });
  const [saving, setSaving] = useState(false);
  const [testingAudio, setTestingAudio] = useState(false);
  const [playingAudio, setPlayingAudio] = useState(false);
  const [runningDiagnostics, setRunningDiagnostics] = useState(false);
  const [diagnostics, setDiagnostics] = useState<VoiceLibraryDiagnosticReport | null>(null);
  const [presetGenderFilter, setPresetGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [studioTab, setStudioTab] = useState<'voice' | 'proactive'>('voice');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [showGeminiApiKey, setShowGeminiApiKey] = useState(false);
  const [savingGeminiApiKey, setSavingGeminiApiKey] = useState(false);
  const [geminiApiKeyStatus, setGeminiApiKeyStatus] =
    useState<GeminiApiKeyStatus | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const merged = mergeAiAssistantSettings(settings);
    setDraft(merged);
    if (!merged.personas.some((p) => p.id === editingPersonaId)) {
      setEditingPersonaId(merged.activePersonaId);
    }
  }, [settings]);

  useEffect(() => {
    let active = true;
    const token = getAuthSessionToken();
    void fetch('/api/ai/gemini-key', {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('تعذر قراءة حالة مفتاح Gemini.');
        return (await res.json()) as GeminiApiKeyStatus;
      })
      .then((status) => {
        if (active) setGeminiApiKeyStatus(status);
      })
      .catch(() => {
        if (active) setGeminiApiKeyStatus({ configured: false, source: 'none' });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const stopPreviewAudio = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingAudio(false);
  };

  const editingPersona =
    draft.personas.find((p) => p.id === editingPersonaId) || draft.personas[0];

  const selectActivePersona = (persona: AiPersonaPreset) => {
    setErrorMsg('');
    setStatusMsg('');
    setEditingPersonaId(persona.id);
    setSamplePhrase(persona.greetingText);
    const nextRate = persona.speechRate ?? 1.0;
    const nextPitch = persona.pitch ?? (persona.gender === 'female' ? 1.14 : 0.78);
    setStoredVoiceSpeed(nextRate);
    setDraft((prev) => ({
      ...prev,
      activePersonaId: persona.id,
      voiceName: persona.voiceName,
      dialect: persona.dialect,
      customGreeting: persona.greetingText,
      defaultPitch: nextPitch,
      defaultRate: nextRate,
    }));
  };

  const updateEditingPersona = (patch: Partial<AiPersonaPreset>) => {
    if (!editingPersona) return;
    setDraft((prev) => {
      const nextPersonas = prev.personas.map((p) =>
        p.id === editingPersona.id ? { ...p, ...patch } : p
      );
      const isEditingActive = prev.activePersonaId === editingPersona.id;
      return {
        ...prev,
        personas: nextPersonas,
        ...(isEditingActive && patch.voiceName ? { voiceName: patch.voiceName } : {}),
        ...(isEditingActive && patch.dialect ? { dialect: patch.dialect } : {}),
        ...(isEditingActive && patch.pitch !== undefined ? { defaultPitch: patch.pitch } : {}),
        ...(isEditingActive && patch.speechRate !== undefined
          ? { defaultRate: patch.speechRate }
          : {}),
        ...(isEditingActive && patch.greetingText !== undefined
          ? { customGreeting: patch.greetingText }
          : {}),
      };
    });
  };

  const handleAddCustomPersona = () => {
    const newId = `custom-yemeni-${Date.now().toString(36)}`;
    const newPersona: AiPersonaPreset = {
      id: newId,
      name: `شخصية مخصصة ${draft.personas.length + 1}`,
      roleTitle: 'مساعد متجر كنز اليمن',
      dialect: 'sanaani',
      voiceName: 'Charon',
      gender: 'male',
      pitch: 0.78,
      ttsStylePrompt: YEMENI_DIALECT_LABELS.sanaani.speechStyleHint,
      systemPromptAddon: YEMENI_DIALECT_LABELS.sanaani.promptRule,
      greetingText: 'حياك الله في كنز اليمن! أبشر بكل ما تحتاجه، كيف أقدر أخدمك اليوم؟',
      speechRate: 1.0,
      isBuiltIn: false,
    };
    setDraft((prev) => ({
      ...prev,
      activePersonaId: newId,
      voiceName: newPersona.voiceName,
      dialect: newPersona.dialect,
      customGreeting: newPersona.greetingText,
      personas: [...prev.personas, newPersona],
    }));
    setEditingPersonaId(newId);
    setSamplePhrase(newPersona.greetingText);
    setStatusMsg('تم إنشاء شخصية جديدة — اختر نوع الصوت ونغمته ثم احفظ الإعدادات.');
  };

  const handleDeletePersona = (personaId: string) => {
    if (draft.personas.length <= 1) {
      setErrorMsg('يجب الإبقاء على شخصية واحدة على الأقل للمساعد الذكي.');
      return;
    }
    setDraft((prev) => {
      const remaining = prev.personas.filter((p) => p.id !== personaId);
      const nextActive =
        prev.activePersonaId === personaId
          ? remaining[0]
          : remaining.find((p) => p.id === prev.activePersonaId) || remaining[0];
      if (editingPersonaId === personaId) {
        setEditingPersonaId(nextActive.id);
      }
      return {
        ...prev,
        activePersonaId: nextActive.id,
        voiceName: nextActive.voiceName,
        dialect: nextActive.dialect,
        customGreeting: nextActive.greetingText,
        personas: remaining,
      };
    });
  };

  const handleResetDefaults = () => {
    stopPreviewAudio();
    const defaults = mergeAiAssistantSettings(DEFAULT_AI_ASSISTANT_SETTINGS);
    setDraft((prev) => ({
      ...defaults,
      proactiveConfig: prev.proactiveConfig ?? defaults.proactiveConfig,
      helperCharactersConfig:
        prev.helperCharactersConfig ?? defaults.helperCharactersConfig,
    }));
    setEditingPersonaId(defaults.activePersonaId);
    setSamplePhrase(defaults.customGreeting);
    setStatusMsg('تمت استعادة الشخصيات اليمنية الافتراضية (8 شخصيات) مع ضبط النغمات الطبيعية.');
    setErrorMsg('');
  };

  const handleRepairAndSyncPersonas = async () => {
    stopPreviewAudio();
    setErrorMsg('');
    setStatusMsg('');
    const { settings: repaired, repairedCount, addedBuiltInsCount } =
      repairAndUpgradeAiAssistantSettings(draft);
    setDraft(repaired);
    const activeP =
      repaired.personas.find((p) => p.id === repaired.activePersonaId) ||
      repaired.personas[0];
    setEditingPersonaId(activeP.id);
    setSamplePhrase(activeP.greetingText);
    setStoredVoiceSpeed(repaired.defaultRate ?? 1.0);
    setSaving(true);
    try {
      await onSaveSettings(repaired);
      setStatusMsg(
        `تم التصحيح الشامل والمزامنة بنجاح: شخصيات مصححة (${repairedCount}) · شخصيات مضافة (${addedBuiltInsCount}) · الإجمالي (${repaired.personas.length} شخصيات).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر حفظ الشخصيات الصوتية المصححة.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewVoice = async (target?: {
    text: string;
    voiceName: GeminiPrebuiltVoiceName;
    dialect: YemeniDialectRegion;
    stylePrompt: string;
    personaId: string;
    speechRate?: number;
    pitch?: number;
    gender?: VoiceGender;
  }) => {
    stopPreviewAudio();
    setErrorMsg('');
    setStatusMsg('');
    setTestingAudio(true);

    const payload = target || {
      text: samplePhrase.trim() || editingPersona?.greetingText || 'حياك الله في كنز اليمن',
      voiceName:
        draft.activePersonaId === editingPersona?.id
          ? draft.voiceName
          : editingPersona?.voiceName || draft.voiceName,
      dialect:
        draft.activePersonaId === editingPersona?.id
          ? draft.dialect
          : editingPersona?.dialect || draft.dialect,
      stylePrompt: editingPersona?.ttsStylePrompt || '',
      personaId: editingPersona?.id || draft.activePersonaId,
      speechRate: editingPersona?.speechRate ?? 1.0,
      pitch: editingPersona?.pitch ?? (editingPersona?.gender === 'female' ? 1.14 : 0.76),
      gender: editingPersona?.gender ?? 'male',
    };

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await playArabicSpeech({
        text: payload.text,
        personaId: payload.personaId,
        voiceName: payload.voiceName,
        dialect: payload.dialect,
        stylePrompt: payload.stylePrompt,
        ttsModel: draft.ttsModel,
        speechRate: payload.speechRate ?? 1.0,
        pitch: payload.pitch ?? 1.0,
        gender: payload.gender,
        speechEngine: draft.speechEngine,
        preferGeminiNeural: draft.useServerGeminiTts,
        signal: controller.signal,
        onAudioElement: (el) => {
          audioRef.current = el;
        },
        onStart: (engine) => {
          setTestingAudio(false);
          setPlayingAudio(true);
          const genderBadge = payload.gender === 'female' ? 'صوت فتاة' : 'صوت رجل';
          const engineLabel =
            engine === 'gemini_neural'
              ? `محرك Gemini Neural WAV (${genderBadge})`
              : engine === 'piper_neural_local'
                ? `المكتبة المحلية المجانية Piper Neural WAV (${genderBadge})`
                : engine === 'arabic_cloud_tts'
                  ? `الصوت العربي السحابي (${genderBadge})`
                : engine === 'dsp_acoustic'
                  ? `المعالج الصوتي DSP (${genderBadge} · نغمة ${payload.pitch?.toFixed(2)}x)`
                  : engine === 'browser_speech'
                    ? `محرك النطق العصبي للمتصفح (${genderBadge})`
                    : `لهجتنا أومني فويس + المعالج الصوتي (${genderBadge})`;
          setStatusMsg(
            `جاري نطق العينة الآن عبر ${engineLabel} · ${YEMENI_DIALECT_LABELS[payload.dialect].labelAr}`
          );
        },
        onEnded: () => {
          setPlayingAudio(false);
        },
      });
      if (!controller.signal.aborted) {
        const genderBadge = payload.gender === 'female' ? 'صوت فتاة' : 'صوت رجل';
        setStatusMsg(
          `تم تشغيل العينة بنجاح (${genderBadge} · سرعة ${payload.speechRate?.toFixed(2)}x) · ${YEMENI_DIALECT_LABELS[payload.dialect].labelAr}`
        );
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setErrorMsg(
          err instanceof Error ? err.message : 'تعذر تشغيل الصوت المباشر حالياً.'
        );
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setTestingAudio(false);
      setPlayingAudio(false);
    }
  };

  const handleSave = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setSaving(true);
    try {
      await onSaveSettings(draft);
      setStatusMsg('تم حفظ إعدادات أصوات وشخصيات المساعد الذكي ومؤشرات النغمة بنجاح.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر حفظ إعدادات المساعد الذكي.'
      );
    } finally {
      setSaving(false);
    }
  };

  const updateGeminiApiKey = async (payload: {
    apiKey?: string;
    clearApiKey?: boolean;
  }): Promise<GeminiApiKeyStatus> => {
    const token = getAuthSessionToken();
    const res = await fetch('/api/ai/gemini-key', {
      method: 'PUT',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as
      | GeminiApiKeyStatus
      | { error?: string };
    if (!res.ok) {
      throw new Error('error' in data ? data.error || 'تعذر تحديث المفتاح.' : 'تعذر تحديث المفتاح.');
    }
    return data as GeminiApiKeyStatus;
  };

  const handleSaveGeminiApiKey = async () => {
    const key = geminiApiKey.trim();
    if (key.length < 20) {
      setErrorMsg('أدخل مفتاح Google Gemini كاملًا قبل الحفظ.');
      return;
    }
    setSavingGeminiApiKey(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const keyStatus = await updateGeminiApiKey({ apiKey: key });
      setGeminiApiKeyStatus(keyStatus);
      setGeminiApiKey('');
      setShowGeminiApiKey(false);
      const nextSettings = { ...draft, useServerGeminiTts: true };
      setDraft(nextSettings);
      await onSaveSettings(nextSettings);
      setStatusMsg('تم حفظ مفتاح Google Gemini على الخادم وتفعيل النطق العصبي.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ مفتاح Google Gemini.');
    } finally {
      setSavingGeminiApiKey(false);
    }
  };

  const handleClearGeminiApiKey = async () => {
    setSavingGeminiApiKey(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const keyStatus = await updateGeminiApiKey({ clearApiKey: true });
      setGeminiApiKeyStatus(keyStatus);
      const nextSettings = {
        ...draft,
        useServerGeminiTts: keyStatus.configured,
      };
      setDraft(nextSettings);
      await onSaveSettings(nextSettings);
      setStatusMsg(
        keyStatus.configured
          ? 'تم حذف المفتاح المحفوظ؛ ما زال مفتاح الخادم مفعّلًا من البيئة.'
          : 'تم حذف مفتاح Gemini وإيقاف محركه.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف مفتاح Gemini.');
    } finally {
      setSavingGeminiApiKey(false);
    }
  };

  const handleRunDiagnostics = async () => {
    setErrorMsg('');
    setRunningDiagnostics(true);
    try {
      const report = await runVoiceLibraryDiagnostics();
      setDiagnostics(report);
      setStatusMsg(report.summaryAr);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر إجراء فحص المكاتب الصوتية.'
      );
    } finally {
      setRunningDiagnostics(false);
    }
  };

  const currentPitch = editingPersona?.pitch ?? (editingPersona?.gender === 'female' ? 1.14 : 0.76);
  const currentRate = editingPersona?.speechRate ?? 1.0;
  const currentGender = editingPersona?.gender ?? 'male';
  const detuneCents = Math.round(1200 * Math.log2(currentPitch));

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header & Main Controls */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#0E7C5B] flex items-center justify-center font-bold">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#121619] flex items-center gap-2">
                <span>استوديو الأصوات اليمنية المطور ومؤشرات النغمة (Pitch & Rate)</span>
              </h2>
              <p className="text-xs text-[#4B5563]">
                تعدد كامل للشخصيات بصوت رجل وقور أو صوت فتاة مشرقة، مع معالج نبرات صوتية طبيعي يلغي الرتابة والتكلف تماماً.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={runningDiagnostics}
              onClick={() => void handleRunDiagnostics()}
              data-testid="voice-diagnostics-btn"
              className="inline-flex items-center gap-1.5 px-3 min-h-[42px] bg-[#EEF2FF] hover:bg-[#E0E7FF] text-[#3730A3] text-xs font-bold rounded-xl border border-[#C7D2FE] cursor-pointer disabled:opacity-60"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>
                {runningDiagnostics ? 'جارٍ الفحص...' : 'فحص ومعايرة المكاتب الصوتية'}
              </span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleRepairAndSyncPersonas()}
              data-testid="repair-personas-btn"
              className="inline-flex items-center gap-1.5 px-3 min-h-[42px] bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold rounded-xl border border-amber-300 cursor-pointer disabled:opacity-60"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>تصحيح ومزامنة الشخصيات</span>
            </button>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1.5 px-3 min-h-[42px] bg-[#F7F6F2] hover:bg-[#ECE9E1] text-[#121619] text-xs font-bold rounded-xl border border-[#D1CEC5] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة النغمات الافتراضية</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 px-4 min-h-[42px] bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-sm cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'جارٍ الحفظ...' : 'حفظ الإعدادات الصوتية'}</span>
            </button>
          </div>
        </div>

        {diagnostics && (
          <div
            data-testid="voice-diagnostics-report"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 p-3.5 bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-xs"
          >
            <div className="p-2.5 bg-white border border-[#E2DFD7] rounded-lg space-y-1">
              <div className="font-extrabold text-[#121619] flex items-center justify-between">
                <span>Lahgtna-OmniVoice</span>
                <span className={diagnostics.calibration.ok ? 'text-[#0E7C5B]' : 'text-red-600'}>
                  {diagnostics.calibration.ok ? 'مضبوط 100%' : 'يحتاج مراجعة'}
                </span>
              </div>
              <div className="text-[11px] text-[#4B5563]">
                {diagnostics.calibration.presetCount} قوالب · {diagnostics.calibration.dialectCoverage.length} لهجات يمنية ({diagnostics.calibration.malePresetCount} رجال / {diagnostics.calibration.femalePresetCount} نساء)
              </div>
            </div>

            <div className="p-2.5 bg-white border border-[#E2DFD7] rounded-lg space-y-1">
              <div className="font-extrabold text-[#121619] flex items-center justify-between">
                <span>Web Audio DSP</span>
                <span className={diagnostics.browser.webAudioSupported ? 'text-[#0E7C5B]' : 'text-amber-600'}>
                  {diagnostics.browser.webAudioSupported ? 'متاح' : 'بديل قياسي'}
                </span>
              </div>
              <div className="text-[11px] text-[#4B5563]">
                معالج 4 مراحل (LowShelf + Presence 1.85kHz + Compressor) بدون تشويش
              </div>
            </div>

            <div className="p-2.5 bg-white border border-[#E2DFD7] rounded-lg space-y-1">
              <div className="font-extrabold text-[#121619] flex items-center justify-between">
                <span>محرك الخادم &amp; المكتبة المحلية</span>
                <span className="text-[#0E7C5B]">
                  {diagnostics.server.localNeuralTtsAvailable
                    ? 'Piper Neural WAV (مجاني دائماً)'
                    : diagnostics.server.geminiTtsAvailable
                      ? 'Neural WAV مفعّل'
                      : 'التبديل السحابي/المحلي نشط'}
                </span>
              </div>
              <div className="text-[11px] text-[#4B5563]">
                النموذج: {diagnostics.server.ttsModel}
                {diagnostics.server.localNeuralTtsAvailable && diagnostics.server.localNeuralTtsModel
                  ? ` + ${diagnostics.server.localNeuralTtsModel}`
                  : ''}
              </div>
            </div>

            <div className="p-2.5 bg-white border border-[#E2DFD7] rounded-lg space-y-1">
              <div className="font-extrabold text-[#121619] flex items-center justify-between">
                <span>أصوات المتصفح والميكروفون</span>
                <span className="text-[#0E7C5B] inline-flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4" />
                  <span>{diagnostics.browser.arabicVoicesCount > 0 ? 'متكامل' : 'خادم نشط'}</span>
                </span>
              </div>
              <div className="text-[11px] text-[#4B5563]">
                {diagnostics.browser.arabicVoicesCount > 0
                  ? `أصوات عربية بالمتصفح: ${diagnostics.browser.arabicVoicesCount}`
                  : 'يعتمد على مكتبة الخادم العربية (لا حاجة لأصوات النظام)'}
                {' · '}الميكروفون: {diagnostics.browser.speechRecognitionSupported ? 'مدعوم' : 'كتابي+خادم'}
              </div>
            </div>
          </div>
        )}

        {statusMsg && (
          <div className="p-3 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl text-xs text-[#065F46] font-bold flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-bold">
            {errorMsg}
          </div>
        )}

        {/* Segmented Studio Switcher */}
        <div
          className="inline-flex w-full sm:w-auto p-1 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl gap-1"
          role="tablist"
          aria-label="أقسام استوديو شخصيات المساعدة"
        >
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'voice'}
            data-testid="studio-tab-voice"
            onClick={() => setStudioTab('voice')}
            className={`flex-1 sm:flex-none px-4 min-h-[40px] rounded-lg text-xs font-extrabold cursor-pointer transition-colors whitespace-nowrap ${
              studioTab === 'voice'
                ? 'bg-[#0E7C5B] text-white shadow-sm'
                : 'text-[#121619] hover:bg-white'
            }`}
          >
            استوديو الأصوات والشخصيات
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'proactive'}
            data-testid="studio-tab-proactive"
            onClick={() => setStudioTab('proactive')}
            className={`flex-1 sm:flex-none px-4 min-h-[40px] rounded-lg text-xs font-extrabold cursor-pointer transition-colors whitespace-nowrap ${
              studioTab === 'proactive'
                ? 'bg-[#0E7C5B] text-white shadow-sm'
                : 'text-[#121619] hover:bg-white'
            }`}
          >
            شخصيات المساعدة الصوتية 3D
          </button>
        </div>

        {/* Global Settings Grid */}
        {studioTab === 'voice' && (
        <>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-[#ECE9E1]">
          <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-1">
            <div className="text-xs font-bold text-[#121619] flex items-center justify-between">
              <span>تفعيل المساعد الصوتي</span>
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                }
                className="w-4 h-4 accent-[#0E7C5B]"
              />
            </div>
            <p className="text-[11px] text-[#4B5563]">
              يتيح الاستماع لنطق المساعد في جميع النوافذ وقراءة نتائج البحث والردود.
            </p>
          </div>

          <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-1">
            <div className="text-xs font-bold text-[#121619] flex items-center justify-between">
              <span>نطق الردود تلقائياً</span>
              <input
                type="checkbox"
                checked={draft.autoSpeakReplies}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    autoSpeakReplies: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-[#0E7C5B]"
              />
            </div>
            <p className="text-[11px] text-[#4B5563]">
              يبدأ المساعد بنطق الإجابة فور ورودها باللهجة والشخصية المختارة.
            </p>
          </div>

          <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-1.5">
            <div className="text-xs font-bold text-[#121619] flex items-center justify-between">
              <span>محدد سرعة الصوت العام</span>
              <span className="font-mono-num font-black text-[#0E7C5B] text-xs">
                {(draft.defaultRate ?? 1.0).toFixed(2)}x
              </span>
            </div>
            <div className="flex items-center gap-1">
              {[
                { label: '0.85x', rate: 0.85, title: 'هادئ' },
                { label: '1.00x', rate: 1.0, title: 'طبيعي' },
                { label: '1.15x', rate: 1.15, title: 'سريع' },
                { label: '1.25x', rate: 1.25, title: 'خاطف' },
              ].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  title={s.title}
                  onClick={() => {
                    setDraft((prev) => ({ ...prev, defaultRate: s.rate }));
                    setStoredVoiceSpeed(s.rate);
                  }}
                  className={`flex-1 py-1 rounded text-[10px] font-bold border cursor-pointer transition-colors ${
                    Math.abs((draft.defaultRate ?? 1.0) - s.rate) < 0.04
                      ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                      : 'bg-white border-[#D1CEC5] text-[#121619] hover:border-[#0E7C5B]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={0.7}
              max={1.35}
              step={0.05}
              value={draft.defaultRate ?? 1.0}
              onChange={(e) => {
                const val = Number(e.target.value);
                setDraft((prev) => ({ ...prev, defaultRate: val }));
                setStoredVoiceSpeed(val);
              }}
              className="w-full accent-[#0E7C5B] h-6 cursor-pointer"
            />
          </div>

          <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-1.5">
            <div className="text-xs font-bold text-[#121619]">
              محرك النطق الصوتي المفضل
            </div>
            <select
              value={draft.speechEngine || 'auto_hybrid'}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  speechEngine: e.target.value as VoiceSpeechEngine,
                }))
              }
              className="w-full mt-1 px-2.5 min-h-[36px] bg-white border border-[#D1CEC5] rounded-lg text-xs font-bold text-[#121619]"
            >
              <option value="auto_hybrid">
                المحرك الهجين الذكي (Gemini Neural + DSP)
              </option>
              <option value="lahgtna_omnivoice">
                لهجتنا أومني فويس (Lahgtna-OmniVoice)
              </option>
              <option value="dsp_acoustic">
                معالج النبرات الصوتية DSP
              </option>
              <option value="native_neural">
                نطق المتصفح العصبي المباشر
              </option>
            </select>
          </div>

          <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-1.5 sm:col-span-2 lg:col-span-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs font-extrabold text-[#121619] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.useServerGeminiTts !== false}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      useServerGeminiTts: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-[#0E7C5B]"
                />
                <span>تفعيل محرك الخادم &amp; Gemini TTS (Neural WAV) للجميع</span>
              </label>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-[#4B5563]">نموذج النطق:</span>
                <select
                  aria-label="نموذج Gemini TTS"
                  value={draft.ttsModel || 'gemini-3.8-flash-tts'}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      ttsModel: e.target.value as 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts',
                    }))
                  }
                  className="px-2.5 min-h-[34px] bg-white border border-[#D1CEC5] rounded-lg text-xs font-bold text-[#121619]"
                >
                  <option value="gemini-3.8-flash-tts">
                    gemini-3.8-flash-tts (الافتراضي · Neural WAV عالي الدقة)
                  </option>
                  <option value="gemini-3.8-flash-lite-tts">
                    gemini-3.8-flash-lite-tts (خفيف وسريع)
                  </option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-2 sm:col-span-2 lg:col-span-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="gemini-api-key" className="text-xs font-extrabold text-[#121619]">
              مفتاح Google Gemini API
            </label>
            <span className="text-[11px] font-bold text-[#0E7C5B]">
              {geminiApiKeyStatus?.configured
                ? `${geminiApiKeyStatus.source === 'saved' ? 'محفوظ على الخادم' : 'مضبوط من البيئة'} ${geminiApiKeyStatus.maskedKeyHint || ''}`
                : geminiApiKeyStatus
                  ? 'غير مضبوط'
                  : 'جارٍ التحقق من حالة المفتاح...'}
            </span>
          </div>
          <p className="text-[11px] text-[#4B5563]">
            يُحفظ في ملف خاص على الخادم ولا يُعاد إظهار قيمته. الحفظ يفعّل Gemini TTS تلقائيًا.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <input
                id="gemini-api-key"
                type={showGeminiApiKey ? 'text' : 'password'}
                value={geminiApiKey}
                onChange={(event) => setGeminiApiKey(event.target.value)}
                placeholder={geminiApiKeyStatus?.configured ? 'أدخل مفتاحًا جديدًا للاستبدال' : 'أدخل مفتاح Google AI Studio'}
                autoComplete="new-password"
                spellCheck={false}
                dir="ltr"
                className="w-full min-h-[40px] px-3 pe-11 bg-white border border-[#D1CEC5] rounded-lg text-sm font-mono text-[#121619]"
              />
              <button
                type="button"
                aria-label={showGeminiApiKey ? 'إخفاء المفتاح' : 'إظهار المفتاح مؤقتًا'}
                title={showGeminiApiKey ? 'إخفاء المفتاح' : 'إظهار المفتاح مؤقتًا'}
                onClick={() => setShowGeminiApiKey((shown) => !shown)}
                className="absolute inset-y-0 end-1.5 px-2 text-[#4B5563] hover:text-[#0E7C5B]"
              >
                {showGeminiApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleSaveGeminiApiKey()}
              disabled={savingGeminiApiKey || geminiApiKey.trim().length < 20}
              className="inline-flex items-center justify-center gap-2 px-4 min-h-[40px] bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-50 text-white text-xs font-bold rounded-lg"
            >
              <KeyRound className="w-4 h-4" />
              <span>{savingGeminiApiKey ? 'جارٍ الحفظ...' : 'حفظ وتفعيل Gemini'}</span>
            </button>
            {geminiApiKeyStatus?.source === 'saved' && (
              <button
                type="button"
                onClick={() => void handleClearGeminiApiKey()}
                disabled={savingGeminiApiKey}
                aria-label="حذف مفتاح Gemini المحفوظ"
                title="حذف المفتاح المحفوظ"
                className="inline-flex items-center justify-center px-3 min-h-[40px] bg-white border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-50 rounded-lg"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Lahgtna-OmniVoice Dialect Integration Banner */}
        <div className="pt-4 border-t border-[#ECE9E1] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-black border border-emerald-300">
                Lahgtna-OmniVoice ({LAHGTNA_OMNIVOICE_PRESETS.length} قوالب معايرة)
              </span>
              <span className="text-xs font-bold text-[#121619]">
                نماذج النبرات الصوتية لجميع اللهجات اليمنية (رجل وفتاة لكل لهجة)
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'الكل (10)' },
                  { id: 'male', label: 'أصوات رجال (5)' },
                  { id: 'female', label: 'أصوات فتيات (5)' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPresetGenderFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                    presetGenderFilter === tab.id
                      ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                      : 'bg-white text-[#121619] border-[#D1CEC5] hover:border-[#0E7C5B]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {LAHGTNA_OMNIVOICE_PRESETS.filter(
              (p) => presetGenderFilter === 'all' || p.gender === presetGenderFilter
            ).map((preset) => {
              const isMale = preset.gender === 'male';
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    updateEditingPersona({
                      gender: preset.gender,
                      pitch: preset.pitch,
                      speechRate: preset.speechRate,
                      dialect: preset.dialect,
                      voiceName: isMale
                        ? preset.dialect === 'yemeni_balanced' || preset.dialect === 'adeni'
                          ? 'Puck'
                          : preset.dialect === 'hadhrami'
                            ? 'Fenrir'
                            : 'Charon'
                        : preset.dialect === 'taizi' || preset.dialect === 'hadhrami'
                          ? 'Zephyr'
                          : 'Kore',
                      ttsStylePrompt: YEMENI_DIALECT_LABELS[preset.dialect].speechStyleHint,
                      systemPromptAddon: YEMENI_DIALECT_LABELS[preset.dialect].promptRule,
                    });
                    setStatusMsg(`تم تطبيق قالب "${preset.nameAr}" ومواءمة الصوت واللهجة تلقائياً.`);
                  }}
                  className="p-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] hover:bg-emerald-50 hover:border-[#0E7C5B] transition-all text-right space-y-1 cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                        isMale
                          ? 'bg-sky-100 text-sky-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {isMale ? 'رجل' : 'فتاة'}
                    </span>
                    <span className="font-mono-num text-[10px] text-[#6B7280] font-bold">
                      {preset.pitch.toFixed(2)}x
                    </span>
                  </div>
                  <div className="text-xs font-black text-[#121619] group-hover:text-[#0E7C5B] truncate">
                    {preset.nameAr}
                  </div>
                  <div className="text-[10px] text-[#6B7280] line-clamp-2 leading-relaxed">
                    {preset.descriptionAr}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
        </>
        )}
      </div>

      {studioTab === 'proactive' ? (
        <HelperCharactersAdminTab
          config={sanitizeHelperCharactersConfig(draft.helperCharactersConfig)}
          onChange={(nextHelperCfg) =>
            setDraft((prev) => ({
              ...prev,
              helperCharactersConfig: sanitizeHelperCharactersConfig(nextHelperCfg),
            }))
          }
          onPreviewVoice={(text) =>
            void handlePreviewVoice({
              text,
              voiceName: editingPersona?.voiceName || draft.voiceName,
              dialect: editingPersona?.dialect || draft.dialect,
              stylePrompt: editingPersona?.ttsStylePrompt || '',
              personaId: editingPersona?.id || draft.activePersonaId,
              speechRate: editingPersona?.speechRate ?? 1.0,
              pitch:
                editingPersona?.pitch ?? (editingPersona?.gender === 'female' ? 1.14 : 0.76),
              gender: editingPersona?.gender ?? 'male',
            })
          }
        />
      ) : (
      <>
      {/* Personas Carousel & Grid */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0E7C5B]" />
              <span>الشخصيات الصوتية اليمنية المتاحة ({draft.personas.length})</span>
            </h3>
            <p className="text-xs text-[#4B5563]">
              اختر الشخصية النشطة التي تمثل صوت المساعد عبر المنصة. تتوفر أصوات رجال وقورة وأصوات فتيات مشرقة.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddCustomPersona}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] bg-[#121619] text-[#D4A459] text-xs font-bold rounded-xl hover:bg-[#1E252A] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة شخصية جديدة</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {draft.personas.map((persona) => {
            const isActive = draft.activePersonaId === persona.id;
            const isEditing = editingPersona?.id === persona.id;
            const isFemale = persona.gender === 'female';
            const personaPitch = persona.pitch ?? (isFemale ? 1.14 : 0.76);
            const personaRate = persona.speechRate ?? 1.0;

            return (
              <div
                key={persona.id}
                className={`rounded-2xl p-4 border transition-colors flex flex-col justify-between gap-3 ${
                  isActive
                    ? 'bg-[#F2FBF8] border-[#0E7C5B] shadow-sm'
                    : isEditing
                      ? 'bg-[#FDF8EE] border-[#D4A459]'
                      : 'bg-[#F7F6F2] border-[#E2DFD7]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-black text-[#121619] flex items-center gap-1.5">
                        <Bot className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                        <span className="truncate">{persona.name}</span>
                      </div>
                      <div className="text-[11px] text-[#4B5563] truncate">
                        {persona.roleTitle}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {isActive && (
                        <span className="px-2 py-0.5 rounded-full bg-[#0E7C5B] text-white text-[10px] font-bold">
                          مفعّلة الآن
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${
                          isFemale
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-sky-50 text-sky-700 border-sky-200'
                        }`}
                      >
                        {isFemale ? 'صوت فتاة مشرق' : 'صوت رجل وقور'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#121619]">
                    <span className="px-2 py-0.5 rounded bg-white border border-[#D1CEC5]">
                      {YEMENI_DIALECT_LABELS[persona.dialect].labelAr}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-[#D1CEC5] font-mono-num text-[10px]">
                      نغمة: {personaPitch.toFixed(2)}x
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-[#D1CEC5] font-mono-num text-[10px]">
                      سرعة: {personaRate.toFixed(2)}x
                    </span>
                  </div>

                  <p className="text-[11px] text-[#4B5563] leading-relaxed line-clamp-2">
                    «{persona.greetingText}»
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E2DFD7]">
                  <button
                    type="button"
                    onClick={() => selectActivePersona(persona)}
                    className={`flex-1 min-h-[38px] px-2.5 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-[#0E7C5B] text-white'
                        : 'bg-white border border-[#D1CEC5] text-[#121619] hover:border-[#0E7C5B]'
                    }`}
                  >
                    {isActive ? 'الشخصية النشطة' : 'تفعيل الشخصية'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPersonaId(persona.id);
                      setSamplePhrase(persona.greetingText);
                    }}
                    className="min-h-[38px] px-2.5 bg-white border border-[#D1CEC5] hover:border-[#121619] text-[#121619] rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap"
                  >
                    تخصيص النغمة
                  </button>
                  <button
                    type="button"
                    disabled={testingAudio}
                    onClick={() =>
                      void handlePreviewVoice({
                        text: persona.greetingText,
                        voiceName: persona.voiceName,
                        dialect: persona.dialect,
                        stylePrompt: persona.ttsStylePrompt,
                        personaId: persona.id,
                        speechRate: personaRate,
                        pitch: personaPitch,
                        gender: persona.gender,
                      })
                    }
                    aria-label={`تجربة صوت ${persona.name}`}
                    className="min-w-[38px] min-h-[38px] flex items-center justify-center bg-white border border-[#D1CEC5] hover:border-[#0E7C5B] text-[#0E7C5B] rounded-lg cursor-pointer shrink-0"
                    title="سماع تجربة الصوت الحي"
                  >
                    <Play className="w-3.5 h-3.5" />
                  </button>
                  {!persona.isBuiltIn && (
                    <button
                      type="button"
                      onClick={() => handleDeletePersona(persona.id)}
                      aria-label={`حذف ${persona.name}`}
                      className="min-w-[38px] min-h-[38px] flex items-center justify-center bg-white border border-red-200 hover:bg-red-50 text-red-700 rounded-lg cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Persona & Voice Studio Editor */}
      {editingPersona && (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECE9E1] pb-3">
            <div>
              <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#0E7C5B]" />
                <span>تعديل تفاصيل الصوت ونغمة الإلقاء: {editingPersona.name}</span>
              </h3>
              <p className="text-[11px] text-[#4B5563]">
                تحكم دقيق بنوع الصوت (رجل/فتاة)، ونغمة الصوت (Pitch)، وسرعة الإلقاء (Rate)، واللهجة اليمنية.
              </p>
            </div>
            {draft.activePersonaId !== editingPersona.id && (
              <button
                type="button"
                onClick={() => selectActivePersona(editingPersona)}
                className="px-3.5 min-h-[38px] bg-[#0E7C5B] text-white text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
              >
                اعتمادها كشخصية نشطة
              </button>
            )}
          </div>

          {/* Section: Voice Gender, Gemini Prebuilt Voice & Identity */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#121619] mb-1">
                نوع الصوت الأساسي (رجل / فتاة)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateEditingPersona({
                      gender: 'male',
                      voiceName:
                        editingPersona.voiceName === 'Kore' || editingPersona.voiceName === 'Zephyr'
                          ? 'Charon'
                          : editingPersona.voiceName,
                      pitch:
                        editingPersona.pitch && editingPersona.pitch < 0.95
                          ? editingPersona.pitch
                          : 0.76,
                    })
                  }
                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    currentGender === 'male'
                      ? 'bg-sky-50 border-sky-400 text-sky-800 shadow-sm'
                      : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#4B5563]'
                  }`}
                >
                  <User className="w-4 h-4 text-sky-600" />
                  <span>صوت رجل (وقور)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateEditingPersona({
                      gender: 'female',
                      voiceName:
                        editingPersona.voiceName !== 'Kore' && editingPersona.voiceName !== 'Zephyr'
                          ? 'Kore'
                          : editingPersona.voiceName,
                      pitch:
                        editingPersona.pitch && editingPersona.pitch > 1.0
                          ? editingPersona.pitch
                          : 1.14,
                    })
                  }
                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    currentGender === 'female'
                      ? 'bg-rose-50 border-rose-400 text-rose-800 shadow-sm'
                      : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#4B5563]'
                  }`}
                >
                  <UserCheck className="w-4 h-4 text-rose-600" />
                  <span>صوت فتاة (مشرق)</span>
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="persona-voice-name"
                className="block text-xs font-bold text-[#121619] mb-1"
              >
                بصمة الصوت العصبي (Gemini / Live)
              </label>
              <select
                id="persona-voice-name"
                value={editingPersona.voiceName}
                onChange={(e) => {
                  const chosenVoice = e.target.value as GeminiPrebuiltVoiceName;
                  const opt = GEMINI_VOICE_OPTIONS.find((v) => v.voiceName === chosenVoice);
                  updateEditingPersona({
                    voiceName: chosenVoice,
                    ...(opt
                      ? {
                          gender: opt.genderHint,
                          pitch:
                            opt.genderHint === 'female'
                              ? editingPersona.pitch && editingPersona.pitch > 1.0
                                ? editingPersona.pitch
                                : 1.14
                              : editingPersona.pitch && editingPersona.pitch < 0.96
                                ? editingPersona.pitch
                                : 0.82,
                        }
                      : {}),
                  });
                }}
                className="w-full px-3.5 min-h-[44px] text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl font-semibold"
              >
                {GEMINI_VOICE_OPTIONS.map((v) => (
                  <option key={v.voiceName} value={v.voiceName}>
                    {v.labelAr} ({v.genderHint === 'female' ? 'فتاة' : 'رجل'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="persona-name"
                className="block text-xs font-bold text-[#121619] mb-1"
              >
                اسم الشخصية
              </label>
              <input
                id="persona-name"
                type="text"
                value={editingPersona.name}
                onChange={(e) => updateEditingPersona({ name: e.target.value })}
                className="w-full px-3.5 min-h-[44px] text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl font-bold"
              />
            </div>

            <div>
              <label
                htmlFor="persona-dialect"
                className="block text-xs font-bold text-[#121619] mb-1"
              >
                اللهجة اليمنية المعتمدة
              </label>
              <select
                id="persona-dialect"
                value={editingPersona.dialect}
                onChange={(e) => {
                  const nextDialect = e.target.value as YemeniDialectRegion;
                  updateEditingPersona({
                    dialect: nextDialect,
                    ttsStylePrompt: YEMENI_DIALECT_LABELS[nextDialect].speechStyleHint,
                    systemPromptAddon: YEMENI_DIALECT_LABELS[nextDialect].promptRule,
                  });
                }}
                className="w-full px-3.5 min-h-[44px] text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl font-semibold"
              >
                {(
                  Object.keys(YEMENI_DIALECT_LABELS) as YemeniDialectRegion[]
                ).map((key) => (
                  <option key={key} value={key}>
                    {YEMENI_DIALECT_LABELS[key].labelAr} ({YEMENI_DIALECT_LABELS[key].regionHint})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* DUAL INTERACTIVE INDICATORS: Pitch & Rate */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-[#F2FBF8] border border-[#A7F3D0] rounded-2xl">
            {/* 1. Pitch Slider & Real-time Indicator */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="persona-pitch-range"
                  className="text-xs font-black text-[#065F46] flex items-center gap-1.5"
                >
                  <Wand2 className="w-4 h-4 text-[#0E7C5B]" />
                  <span>مؤشر نغمة وحدّة الصوت (Pitch)</span>
                </label>
                <div className="flex items-center gap-1.5 font-mono-num text-xs font-black text-[#0E7C5B]">
                  <span>{currentPitch.toFixed(2)}x</span>
                  <span className="text-[10px] text-[#065F46] font-normal">
                    ({detuneCents > 0 ? `+${detuneCents}` : detuneCents} سنت)
                  </span>
                </div>
              </div>

              {/* Pitch Visual Status Bar */}
              <div
                className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-between ${
                  currentPitch < 0.90
                    ? 'bg-sky-50 border-sky-300 text-sky-900'
                    : currentPitch <= 1.05
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-rose-50 border-rose-300 text-rose-900'
                }`}
              >
                <span>
                  {currentPitch < 0.90
                    ? 'صوت رجالي عميق ورخيم (طبقة وقورة ودافئة)'
                    : currentPitch <= 1.05
                      ? 'طبقة متزنة وطبيعية معتدلة'
                      : 'صوت نسائي مشرق ولطيف (طبقة ناعمة وواضحة)'}
                </span>
                <span className="text-[10px] font-mono-num opacity-80">
                  {currentPitch < 0.90 ? 'Deep Male Baritone' : currentPitch > 1.05 ? 'Bright Female Treble' : 'Neutral Vocal'}
                </span>
              </div>

              <input
                id="persona-pitch-range"
                type="range"
                min={0.60}
                max={1.35}
                step={0.02}
                value={currentPitch}
                onChange={(e) =>
                  updateEditingPersona({ pitch: Number(e.target.value) })
                }
                className="w-full accent-[#0E7C5B] h-10 cursor-pointer"
              />

              <div className="flex flex-wrap gap-1 text-[10px]">
                <span className="text-[#065F46] font-bold">أنماط نغمة سريعة:</span>
                <button
                  type="button"
                  onClick={() => updateEditingPersona({ pitch: 0.76, gender: 'male' })}
                  className="px-2 py-0.5 rounded bg-white border border-[#A7F3D0] hover:bg-sky-50 text-[#121619] font-bold cursor-pointer"
                >
                  صوت شيخ سوق صنعاني (0.76x)
                </button>
                <button
                  type="button"
                  onClick={() => updateEditingPersona({ pitch: 0.82, gender: 'male' })}
                  className="px-2 py-0.5 rounded bg-white border border-[#A7F3D0] hover:bg-sky-50 text-[#121619] font-bold cursor-pointer"
                >
                  صوت تاجر حضرمي رزين (0.82x)
                </button>
                <button
                  type="button"
                  onClick={() => updateEditingPersona({ pitch: 1.14, gender: 'female' })}
                  className="px-2 py-0.5 rounded bg-white border border-[#A7F3D0] hover:bg-rose-50 text-[#121619] font-bold cursor-pointer"
                >
                  صوت نور العدنية (1.14x)
                </button>
                <button
                  type="button"
                  onClick={() => updateEditingPersona({ pitch: 1.10, gender: 'female' })}
                  className="px-2 py-0.5 rounded bg-white border border-[#A7F3D0] hover:bg-rose-50 text-[#121619] font-bold cursor-pointer"
                >
                  صوت سارة التعزية (1.10x)
                </button>
              </div>
            </div>

            {/* 2. Rate Slider & Real-time Indicator */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="persona-rate-range"
                  className="text-xs font-black text-[#065F46] flex items-center gap-1.5"
                >
                  <Volume2 className="w-4 h-4 text-[#0E7C5B]" />
                  <span>مؤشر سرعة وتيرة الإلقاء (Speech Rate)</span>
                </label>
                <div className="font-mono-num text-xs font-black text-[#0E7C5B]">
                  {currentRate.toFixed(2)}x
                </div>
              </div>

              {/* Rate Visual Status Bar */}
              <div
                className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-between ${
                  currentRate < 0.92
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                    : currentRate <= 1.08
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                }`}
              >
                <span>
                  {currentRate < 0.92
                    ? 'إلقاء هادئ ومتأنٍ (مثالي للاستشارات والشرح المالي)'
                    : currentRate <= 1.08
                      ? 'إلقاء طبيعي ومتزن (المعدل التفاعلي الأمثل)'
                      : 'إلقاء نشيط وسريع (مناسب للتوصيل والبحث الخاطف)'}
                </span>
                <span className="text-[10px] font-mono-num opacity-80">
                  {currentRate < 0.92 ? 'Calm Pace' : currentRate > 1.08 ? 'Fast Brisk' : 'Natural Rhythm'}
                </span>
              </div>

              <input
                id="persona-rate-range"
                type="range"
                min={0.75}
                max={1.30}
                step={0.05}
                value={currentRate}
                onChange={(e) =>
                  updateEditingPersona({ speechRate: Number(e.target.value) })
                }
                className="w-full accent-[#0E7C5B] h-10 cursor-pointer"
              />

              <div className="flex flex-wrap gap-1 text-[10px]">
                <span className="text-[#065F46] font-bold">أنماط سرعة سريعة:</span>
                <button
                  type="button"
                  onClick={() => updateEditingPersona({ speechRate: 0.92 })}
                  className="px-2 py-0.5 rounded bg-white border border-[#A7F3D0] text-[#121619] font-bold cursor-pointer"
                >
                  متأنٍ ووقور (0.92x)
                </button>
                <button
                  type="button"
                  onClick={() => updateEditingPersona({ speechRate: 1.00 })}
                  className="px-2 py-0.5 rounded bg-white border border-[#A7F3D0] text-[#121619] font-bold cursor-pointer"
                >
                  طبيعي قياسي (1.00x)
                </button>
                <button
                  type="button"
                  onClick={() => updateEditingPersona({ speechRate: 1.08 })}
                  className="px-2 py-0.5 rounded bg-white border border-[#A7F3D0] text-[#121619] font-bold cursor-pointer"
                >
                  نشيط ومرح (1.08x)
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="persona-greeting"
                className="block text-xs font-bold text-[#121619] mb-1"
              >
                عبارة الترحيب باللهجة المختارة
              </label>
              <textarea
                id="persona-greeting"
                rows={2}
                value={editingPersona.greetingText}
                onChange={(e) =>
                  updateEditingPersona({ greetingText: e.target.value })
                }
                className="w-full p-3 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl resize-none font-semibold"
              />
            </div>

            <div>
              <label
                htmlFor="persona-system-addon"
                className="block text-xs font-bold text-[#121619] mb-1"
              >
                توجيه الشخصية والأسلوب النصي للذكاء الاصطناعي
              </label>
              <textarea
                id="persona-system-addon"
                rows={2}
                value={editingPersona.systemPromptAddon}
                onChange={(e) =>
                  updateEditingPersona({ systemPromptAddon: e.target.value })
                }
                className="w-full p-3 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl resize-none"
              />
            </div>
          </div>

          {/* Live Voice Preview Tester */}
          <div className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-2xl space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="admin-voice-preview-text"
                className="text-xs font-black text-[#121619] flex items-center gap-1.5"
              >
                <Mic className="w-4 h-4 text-[#0E7C5B]" />
                <span>
                  تجربة النطق الحي الآن ({currentGender === 'female' ? 'صوت فتاة' : 'صوت رجل'} · نغمة {currentPitch.toFixed(2)}x · لهجة {YEMENI_DIALECT_LABELS[editingPersona.dialect].labelAr})
                </span>
              </label>
              <span className="text-[11px] font-bold text-[#0E7C5B]">
                {currentGender === 'male' ? 'صوت رجالي رخيم بدون تكلف' : 'صوت فتاة مشرق وناعم'}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="admin-voice-preview-text"
                type="text"
                value={samplePhrase}
                onChange={(e) => setSamplePhrase(e.target.value)}
                placeholder="اكتب جملة باللهجة اليمنية لسماعها فوراً بصوت الشخصية..."
                className="flex-1 px-3.5 min-h-[44px] text-xs bg-white border border-[#D1CEC5] rounded-xl font-semibold"
              />
              {playingAudio ? (
                <button
                  type="button"
                  onClick={stopPreviewAudio}
                  className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>إيقاف الصوت</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={testingAudio || samplePhrase.trim().length < 2}
                  onClick={() =>
                    void handlePreviewVoice({
                      text: samplePhrase,
                      voiceName: editingPersona.voiceName,
                      dialect: editingPersona.dialect,
                      stylePrompt: editingPersona.ttsStylePrompt,
                      personaId: editingPersona.id,
                      speechRate: currentRate,
                      pitch: currentPitch,
                      gender: currentGender,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-5 min-h-[44px] bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0 shadow-md transition-all"
                >
                  <Play className="w-4 h-4" />
                  <span>{testingAudio ? 'جارٍ المعالجة الصوتية...' : 'سماع تجربة الصوت الحي'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
};
