import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpLeft,
  AudioLines,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Cpu,
  Download,
  DownloadCloud,
  Languages,
  Layers,
  Loader2,
  Mic,
  PauseCircle,
  Play,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  INTERFACE_AI_LIBRARIES,
  adminOpsAiLib,
  type AiInterfaceDomain,
  type DomainAssistantResponse,
  type SovereignKnowledgeGap,
  type SovereignTrainingSummary,
} from '../../lib/ai';
import type {
  SovereignEvaluationSummary,
  SovereignTrainingEntry,
} from '../../lib/ai/sovereignNlpCore';
import {
  syncRuntimeSpeechLexicon,
  type GeminiMentorState,
  type PronunciationCategory,
  type SovereignPronunciationRule,
  type SovereignSynonymGroup,
  type SovereignVoiceScriptEntry,
} from '../../lib/ai/sovereignSpeechLexicon';
import { COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS } from '../../lib/ai/sovereignTrainingPacks';
import { playArabicSpeech } from '../../utils/arabicSpeechPlayer';
import type { GeminiPrebuiltVoiceName, YemeniDialectRegion } from '../../types/platform';

const DOMAIN_ARABIC_LABELS: Record<AiInterfaceDomain | 'all', string> = {
  all: 'جميع الواجهات (عام)',
  storefront: 'واجهة المتجر والعملاء',
  merchant_catalog: 'كتالوج التاجر والجملة',
  craftsman_services: 'أصحاب المهن والخدمات',
  business_erp: 'كنز أعمال والفواتير والباركود',
  media_studio: 'وسائط المنتجات وبحث قوقل ويوتيوب',
  admin_ops: 'الإدارة والعمليات والصوت',
};

const GAP_SOURCE_LABELS: Record<SovereignKnowledgeGap['source'], string> = {
  kanz_live: 'بلاغ كنز لايف',
  user_feedback: 'ملاحظة مستخدم',
  low_confidence: 'ثقة منخفضة تلقائية',
};

const QUICK_TEST_PROMPTS: Array<{
  label: string;
  prompt: string;
  domain: AiInterfaceDomain | 'all';
}> = [
  {
    label: 'المستشفيات والعيادات',
    prompt: 'كيف أبحث عن مستشفى أو عيادة وأحجز موعد طبي عبر كنز؟',
    domain: 'storefront',
  },
  {
    label: 'الوظائف ورسوم النشر',
    prompt: 'كيف أنشر إعلان وظيفة في بوابة الوظائف وما مدة العرض ورسوم النشر؟',
    domain: 'storefront',
  },
  {
    label: 'البحث القريب بالخريطة',
    prompt: 'كيف أبحث عن المتاجر والمستشفيات والمهنيين القريبين مني على الخريطة؟',
    domain: 'storefront',
  },
  {
    label: 'كنز لايف المطور',
    prompt: 'ما الجديد في كنز لايف وكيف أبدل الشخصية الصوتية وأتصفح الأقسام بالصوت؟',
    domain: 'all',
  },
  {
    label: 'فحص الصندوق 24 ساعة',
    prompt: 'كيف تحميني سياسة فحص الصندوق 24 ساعة والضمان المالي؟',
    domain: 'all',
  },
  {
    label: 'فواتير متعددة والباركود',
    prompt: 'كيف أستخدم ماسح الباركود وأفتح أكثر من فاتورة في كنز أعمال؟',
    domain: 'business_erp',
  },
  {
    label: 'المحافظ اليمنية المعتمدة',
    prompt: 'ما هي المحافظ الإلكترونية المعتمدة مثل جوالي وجيب وون كاش؟',
    domain: 'all',
  },
  {
    label: 'تعدد العملات وأسعار الصرف',
    prompt: 'ما هي العملات المدعومة في كنز اليمن وكيف أغير العملة بين الريال اليمني والسعودي والدولار؟',
    domain: 'all',
  },
  {
    label: 'بحث صور قوقل وفيديو يوتيوب',
    prompt: 'كيف أضيف صورة منتج أو فيديو من يوتيوب أو الكاميرا أو المعرض عند إضافة صنف؟',
    domain: 'media_studio',
  },
];

type ConsoleTab =
  | 'overview'
  | 'mentor'
  | 'training'
  | 'tester'
  | 'evaluation'
  | 'gaps'
  | 'libraries';

type MentorSubSection = 'control' | 'pronunciations' | 'synonyms' | 'voice_bank';

export const PrivateAiLibrariesPanel: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');

  const [trainingEntries, setTrainingEntries] = useState<SovereignTrainingEntry[]>([]);
  const [trainingSummary, setTrainingSummary] = useState<SovereignTrainingSummary | null>(null);
  const [activeTab, setActiveTab] = useState<ConsoleTab>('overview');

  // Training list filters
  const [domainFilter, setDomainFilter] = useState<AiInterfaceDomain | 'all' | 'any'>('any');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [syncingPack, setSyncingPack] = useState(false);
  const [trainingFromGemini, setTrainingFromGemini] = useState(false);
  const [exportingJson, setExportingJson] = useState(false);
  const [importingJson, setImportingJson] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [customTrainingRequest, setCustomTrainingRequest] = useState('');

  // Training entry form state
  const [newQuestion, setNewQuestion] = useState('');
  const [newAnswer, setNewAnswer] = useState('');
  const [newKeywords, setNewKeywords] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDomain, setNewDomain] = useState<AiInterfaceDomain | 'all'>('all');
  const [newPriority, setNewPriority] = useState(80);
  const [addingTraining, setAddingTraining] = useState(false);
  const [sourceGapId, setSourceGapId] = useState<string | null>(null);
  const answerInputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Live Tester state
  const [testDomain, setTestDomain] = useState<AiInterfaceDomain | 'all'>('all');
  const [testPrompt, setTestPrompt] = useState('');
  const [testResponse, setTestResponse] = useState<DomainAssistantResponse | null>(null);
  const [testing, setTesting] = useState(false);

  // Accuracy Benchmark Evaluation state
  const [evalSummary, setEvalSummary] = useState<SovereignEvaluationSummary | null>(null);
  const [evaluating, setEvaluating] = useState(false);

  // Knowledge Gaps Queue state
  const [gaps, setGaps] = useState<SovereignKnowledgeGap[]>([]);
  const [gapsLoading, setGapsLoading] = useState(false);
  const [dismissingGapId, setDismissingGapId] = useState<string | null>(null);

  // Permanent Gemini Mentor & 4-Library Evolution state
  const [mentorState, setMentorState] = useState<GeminiMentorState | null>(null);
  const [cloudGeminiConfigured, setCloudGeminiConfigured] = useState(false);
  const [pronunciationRules, setPronunciationRules] = useState<SovereignPronunciationRule[]>([]);
  const [synonymGroups, setSynonymGroups] = useState<SovereignSynonymGroup[]>([]);
  const [voiceLibrary, setVoiceLibrary] = useState<SovereignVoiceScriptEntry[]>([]);
  const [voiceBankStats, setVoiceBankStats] = useState<{ clipsCount: number; totalBytes: number }>({
    clipsCount: 0,
    totalBytes: 0,
  });
  const [mentorSubTab, setMentorSubTab] = useState<MentorSubSection>('control');
  const [savingMentorCfg, setSavingMentorCfg] = useState(false);
  const [runningCycle, setRunningCycle] = useState(false);
  const [cycleFocusPrompt, setCycleFocusPrompt] = useState('');
  const [synthClipsOnCycle, setSynthClipsOnCycle] = useState(true);

  // Add Pronunciation Rule form + tester
  const [pronPattern, setPronPattern] = useState('');
  const [pronReplacement, setPronReplacement] = useState('');
  const [pronDialect, setPronDialect] = useState<YemeniDialectRegion | 'all'>('all');
  const [pronCategory, setPronCategory] = useState<PronunciationCategory>('dialect');
  const [pronHint, setPronHint] = useState('');
  const [addingPron, setAddingPron] = useState(false);
  const [pronTestText, setPronTestText] = useState('مرحباً بك في إب والحديدة مع نظام POS وضمان Escrow');
  const [pronTestDialect, setPronTestDialect] = useState<YemeniDialectRegion>('sanaani');
  const [pronPreviewResult, setPronPreviewResult] = useState<{
    normalizedText: string;
    naturalTtsText: string;
  } | null>(null);
  const [playingSampleId, setPlayingSampleId] = useState<string | null>(null);

  // Add Synonym Group form
  const [synLabel, setSynLabel] = useState('');
  const [synTerms, setSynTerms] = useState('');
  const [synDomain, setSynDomain] = useState<AiInterfaceDomain | 'all'>('all');
  const [addingSyn, setAddingSyn] = useState(false);

  // Add Voice Script form
  const [vsText, setVsText] = useState('');
  const [vsSection, setVsSection] = useState<SovereignVoiceScriptEntry['section']>('storefront');
  const [vsDialect, setVsDialect] = useState<YemeniDialectRegion>('sanaani');
  const [vsVoice, setVsVoice] = useState<GeminiPrebuiltVoiceName>('Charon');
  const [vsSynthNow, setVsSynthNow] = useState(true);
  const [addingVs, setAddingVs] = useState(false);

  const loadGaps = async (signal?: AbortSignal) => {
    setGapsLoading(true);
    try {
      const list = await adminOpsAiLib.fetchKnowledgeGaps(signal);
      setGaps(list);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر جلب قائمة الأسئلة غير المغطاة.'
      );
    } finally {
      setGapsLoading(false);
    }
  };

  const loadMentorStatus = async (signal?: AbortSignal) => {
    try {
      const m = await adminOpsAiLib.fetchGeminiMentorStatus(signal);
      setMentorState(m.mentorState);
      setCloudGeminiConfigured(Boolean(m.cloudGeminiConfigured));
      setPronunciationRules(m.pronunciationRules || []);
      syncRuntimeSpeechLexicon(m.pronunciationRules || []);
      setSynonymGroups(m.synonymGroups || []);
      setVoiceLibrary(m.voiceLibrary || []);
      setVoiceBankStats(m.voiceBankStats || { clipsCount: 0, totalBytes: 0 });
      if (m.summary) setTrainingSummary(m.summary);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
    }
  };

  const loadData = async (signal?: AbortSignal) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const status = await adminOpsAiLib.fetchPrivateAiStatus(signal);
      if (status.trainingSummary) {
        setTrainingSummary(status.trainingSummary);
      }
      if (status.trainingEntries && status.trainingEntries.length > 0) {
        setTrainingEntries(status.trainingEntries);
      } else {
        const entries = await adminOpsAiLib.fetchTrainingEntries(signal);
        setTrainingEntries(entries);
      }
      void loadGaps(signal);
      void loadMentorStatus(signal);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تحميل بيانات النموذج السيادي.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, []);

  const domainCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: 0,
      storefront: 0,
      merchant_catalog: 0,
      craftsman_services: 0,
      business_erp: 0,
      media_studio: 0,
      admin_ops: 0,
    };
    for (const entry of trainingEntries) {
      counts[entry.domain] = (counts[entry.domain] || 0) + 1;
    }
    return counts;
  }, [trainingEntries]);

  const activeRulesCount = useMemo(
    () => trainingEntries.filter((e) => e.active).length,
    [trainingEntries]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trainingEntries.filter((entry) => {
      if (domainFilter !== 'any' && entry.domain !== domainFilter) return false;
      if (!q) return true;
      const hay = [
        entry.questionOrPrompt,
        entry.answerTemplate,
        entry.suggestedTitle || '',
        ...(entry.triggerKeywords || []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [trainingEntries, domainFilter, searchQuery]);

  const handleLoadComprehensivePack = async (overwriteBuiltIn = false) => {
    setErrorMsg('');
    setNotice('');
    setSyncingPack(true);
    try {
      const result = await adminOpsAiLib.loadComprehensiveTrainingPack({
        overwriteBuiltIn,
      });
      setTrainingEntries(result.entries);
      setNotice(
        overwriteBuiltIn
          ? `تم تحديث ومزامنة الحزمة الشاملة بنجاح (إجمالي القواعد: ${result.entries.length} · المحدّثة: ${result.updatedCount} · المضافة: ${result.addedCount}).`
          : `تم تحميل الحزمة التدريبية الشاملة بنجاح (إجمالي القواعد: ${result.entries.length} · الجديدة المضافة: ${result.addedCount}).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تحميل القواعد التدريبية الشاملة.'
      );
    } finally {
      setSyncingPack(false);
    }
  };

  const handleTrainFromGeminiLive = async (overwriteExisting = false) => {
    setErrorMsg('');
    setNotice('');
    setTrainingFromGemini(true);
    try {
      const result = await adminOpsAiLib.trainSovereignFromGeminiLive({
        domainScope: domainFilter === 'any' ? 'all' : domainFilter,
        overwriteExisting,
        customTrainingRequest: customTrainingRequest.trim() || undefined,
      });
      setTrainingEntries(result.entries);
      if (result.summary) {
        setTrainingSummary(result.summary);
      }
      void loadMentorStatus();
      const modeText =
        result.source === 'gemini_live_distilled'
          ? `تم التدريب الشامل من قوقل جيمناي لايف (${result.modelUsed})`
          : 'تم التدريب الشامل من المنهج الحي للكتالوج والشخصيات (بدون انقطاع)';
      const extraText = [
        `إجمالي القواعد: ${result.entries.length}`,
        `مضافة: ${result.addedCount}`,
        `محدّثة: ${result.updatedCount}`,
        result.personasRepaired > 0 ? `شخصيات صوتية مصحّحة: ${result.personasRepaired}` : '',
        result.geminiErrorNote ? `ملاحظة: ${result.geminiErrorNote}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      setNotice(`${modeText} — ${extraText}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تنفيذ التدريب الشامل من جيمناي لايف.'
      );
    } finally {
      setTrainingFromGemini(false);
    }
  };

  const handleToggleMentorField = async (patch: Partial<GeminiMentorState>) => {
    setErrorMsg('');
    setNotice('');
    setSavingMentorCfg(true);
    try {
      const res = await adminOpsAiLib.updateGeminiMentorConfig(patch);
      setMentorState(res.mentorState);
      if (res.summary) setTrainingSummary(res.summary);
      setNotice('تم تحديث وحفظ إعدادات المدرب الدائم بنجاح.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تحديث إعدادات المدرب الدائم.'
      );
    } finally {
      setSavingMentorCfg(false);
    }
  };

  const handleRunFullMentorCycle = async () => {
    setErrorMsg('');
    setNotice('');
    setRunningCycle(true);
    try {
      const res = await adminOpsAiLib.runGeminiMentorCycle({
        domainScope: domainFilter === 'any' ? 'all' : domainFilter,
        customFocusPrompt: cycleFocusPrompt.trim() || undefined,
        synthesizeVoiceClips: synthClipsOnCycle,
      });
      setMentorState(res.mentorState);
      setPronunciationRules(res.pronunciationRules || []);
      syncRuntimeSpeechLexicon(res.pronunciationRules || []);
      setSynonymGroups(res.synonymGroups || []);
      setVoiceLibrary(res.voiceLibrary || []);
      setVoiceBankStats(res.voiceBankStats || { clipsCount: 0, totalBytes: 0 });
      if (res.summary) setTrainingSummary(res.summary);
      if (Array.isArray(res.trainingEntries)) {
        setTrainingEntries(res.trainingEntries);
      }
      void loadGaps();
      setNotice(res.summaryAr);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تنفيذ دورة التطوير الشاملة.'
      );
    } finally {
      setRunningCycle(false);
    }
  };

  const handleAddPronunciation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pronPattern.trim() || !pronReplacement.trim()) {
      setErrorMsg('أدخل الكلمة الأصلية وطريقة النطق الصحيحة.');
      return;
    }
    setErrorMsg('');
    setAddingPron(true);
    try {
      const updated = await adminOpsAiLib.addPronunciationRule({
        pattern: pronPattern.trim(),
        replacement: pronReplacement.trim(),
        dialect: pronDialect,
        category: pronCategory,
        ipaOrHintAr: pronHint.trim() || undefined,
        priority: 92,
      });
      setPronunciationRules(updated);
      syncRuntimeSpeechLexicon(updated);
      setPronPattern('');
      setPronReplacement('');
      setPronHint('');
      setNotice('تمت إضافة قاعدة النطق وتفعيلها فوراً في المحرك الصوتي.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إضافة قاعدة النطق.');
    } finally {
      setAddingPron(false);
    }
  };

  const handlePreviewPronunciation = async () => {
    if (!pronTestText.trim()) return;
    setErrorMsg('');
    try {
      const res = await adminOpsAiLib.previewPronunciation(pronTestText, pronTestDialect);
      setPronPreviewResult(res);
      setPlayingSampleId('pron-preview');
      await playArabicSpeech({
        text: res.naturalTtsText,
        dialect: pronTestDialect,
        speechEngine: 'gemini_preferred',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر اختبار النطق.');
    } finally {
      setPlayingSampleId(null);
    }
  };

  const handleAddSynonym = async (e: React.FormEvent) => {
    e.preventDefault();
    const termsArr = synTerms
      .split(/[,،\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    if (termsArr.length < 2) {
      setErrorMsg('أدخل كلمتين مترادفتين على الأقل مفصولتين بفاصلة.');
      return;
    }
    setErrorMsg('');
    setAddingSyn(true);
    try {
      const updated = await adminOpsAiLib.addSynonymGroup({
        labelAr: synLabel.trim() || termsArr.slice(0, 3).join(' / '),
        terms: termsArr,
        domain: synDomain,
      });
      setSynonymGroups(updated);
      setSynLabel('');
      setSynTerms('');
      setNotice('تمت إضافة مجموعة المرادفات وتوسيع محرك البحث الفوري.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إضافة المرادفات.');
    } finally {
      setAddingSyn(false);
    }
  };

  const handleAddVoiceScript = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vsText.trim().length < 4) {
      setErrorMsg('أدخل نصاً صوتياً واضحاً (4 أحرف على الأقل).');
      return;
    }
    setErrorMsg('');
    setAddingVs(true);
    try {
      const res = await adminOpsAiLib.addVoiceScript({
        textAr: vsText.trim(),
        section: vsSection,
        dialect: vsDialect,
        voiceName: vsVoice,
        intent: 'helpful_tip',
        synthesizeClip: vsSynthNow,
      });
      setVoiceLibrary(res.voiceLibrary);
      if (res.voiceBankStats) setVoiceBankStats(res.voiceBankStats);
      setVsText('');
      setNotice(
        vsSynthNow
          ? 'تم حفظ العبارة وتخزين ملفها الصوتي في البنك الدائم على الخادم.'
          : 'تمت إضافة العبارة إلى مكتبة النصوص الصوتية.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ العبارة الصوتية.');
    } finally {
      setAddingVs(false);
    }
  };

  const handleExportJson = async () => {
    setErrorMsg('');
    setNotice('');
    setExportingJson(true);
    try {
      const payload = await adminOpsAiLib.exportTrainingEntries();
      const dateStr = new Date().toISOString().slice(0, 10);
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kanz-sovereign-rules-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setNotice(`تم تصدير ${payload.entries.length} قاعدة تدريبية إلى ملف JSON بنجاح.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تصدير قواعد التدريب بصيغة JSON.'
      );
    } finally {
      setExportingJson(false);
    }
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setNotice('');
    setImportingJson(true);
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const result = await adminOpsAiLib.importTrainingEntries(parsed, false);
      setTrainingEntries(result.entries);
      if (result.summary) {
        setTrainingSummary(result.summary);
      }
      setNotice(
        `تم استيراد الملف بنجاح: مضافة ${result.addedCount} · محدّثة ${result.updatedCount} · متجاوزة ${result.skippedCount} (إجمالي القواعد: ${result.entries.length}).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof SyntaxError
          ? 'صيغة ملف JSON غير صالحة. يرجى اختيار ملف تم تصديره من النظام.'
          : err instanceof Error
            ? err.message
            : 'تعذر استيراد ملف القواعد.'
      );
    } finally {
      setImportingJson(false);
    }
  };

  const handleAddTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestion.trim() || !newAnswer.trim()) {
      setErrorMsg('يرجى إدخال السؤال/الطلب والإجابة النموذجية على الأقل.');
      return;
    }
    setErrorMsg('');
    setNotice('');
    setAddingTraining(true);
    try {
      const keywordsList = newKeywords
        .split(/[,،\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);

      const updated = await adminOpsAiLib.saveTrainingEntry({
        questionOrPrompt: newQuestion.trim(),
        answerTemplate: newAnswer.trim(),
        suggestedTitle: newTitle.trim() || undefined,
        triggerKeywords: keywordsList,
        domain: newDomain,
        priority: Number(newPriority) || 80,
      });
      setTrainingEntries(updated);
      if (sourceGapId) {
        try {
          const remaining = await adminOpsAiLib.dismissKnowledgeGap(sourceGapId);
          setGaps(remaining);
        } catch {
          // Keep added rule notice even if gap dismissal fails
        }
        setSourceGapId(null);
      }
      setNewQuestion('');
      setNewAnswer('');
      setNewKeywords('');
      setNewTitle('');
      setNotice('تمت إضافة قاعدة التدريب السيادية بنجاح وتحديث ذاكرة النموذج الفورية.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ قاعدة التدريب.');
    } finally {
      setAddingTraining(false);
    }
  };

  const handleToggleRuleActive = async (entry: SovereignTrainingEntry) => {
    setErrorMsg('');
    setNotice('');
    setTogglingId(entry.id);
    try {
      const updated = await adminOpsAiLib.updateTrainingEntry(entry.id, {
        active: !entry.active,
      });
      setTrainingEntries(updated);
      setNotice(
        !entry.active
          ? `تم تفعيل القاعدة "${entry.suggestedTitle || entry.questionOrPrompt.slice(0, 40)}".`
          : 'تم إيقاف القاعدة مؤقتاً دون حذفها.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث حالة القاعدة.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteTraining = async (id: string) => {
    setErrorMsg('');
    setNotice('');
    try {
      const updated = await adminOpsAiLib.deleteTrainingEntry(id);
      setTrainingEntries(updated);
      setConfirmDeleteId(null);
      setNotice('تم حذف قاعدة التدريب بنجاح.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف قاعدة التدريب.');
    }
  };

  const runLiveTestPrompt = async (promptText: string, domainScope: AiInterfaceDomain | 'all') => {
    if (!promptText.trim()) return;
    setTesting(true);
    setTestResponse(null);
    setErrorMsg('');
    try {
      const res = await adminOpsAiLib.askOpsAdvisor({
        prompt: promptText.trim(),
        interfaceDomain: domainScope === 'all' ? 'admin_ops' : domainScope,
        matchAllDomains: domainScope === 'all',
      });
      setTestResponse(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تنفيذ الاختبار التجريبي.');
    } finally {
      setTesting(false);
    }
  };

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLiveTestPrompt(testPrompt, testDomain);
  };

  const handleRunEvaluation = async () => {
    setErrorMsg('');
    setNotice('');
    setEvaluating(true);
    try {
      const summary = await adminOpsAiLib.evaluateSovereignModel();
      setEvalSummary(summary);
      setNotice(
        `اكتمل الاختبار المعياري: نسبة النجاح ${summary.passRatePercent}% (${summary.passedCases}/${summary.totalCases}) بمتوسط زمن ${summary.avgLatencyMs} مللي ثانية.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تشغيل الاختبار المعياري للنموذج السيادي.'
      );
    } finally {
      setEvaluating(false);
    }
  };

  const handleConvertGapToRule = (gap: SovereignKnowledgeGap) => {
    setSourceGapId(gap.id);
    setNewQuestion(gap.query);
    setNewDomain(gap.domain || 'all');
    setNewKeywords(
      gap.query
        .split(/\s+/)
        .map((w) => w.replace(/[^\u0600-\u06FFa-zA-Z0-9]/g, ''))
        .filter((w) => w.length >= 3)
        .slice(0, 5)
        .join('، ')
    );
    setNewTitle(gap.query.slice(0, 48));
    setNewAnswer('');
    setActiveTab('training');
    window.setTimeout(() => {
      answerInputRef.current?.focus();
    }, 80);
  };

  const handleDismissGap = async (id: string) => {
    setErrorMsg('');
    setDismissingGapId(id);
    try {
      const remaining = await adminOpsAiLib.dismissKnowledgeGap(id);
      setGaps(remaining);
      if (sourceGapId === id) {
        setSourceGapId(null);
      }
      setNotice('تم تجاهل البلاغ وإزالته من قائمة الفجوات.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إزالة الملاحظة.');
    } finally {
      setDismissingGapId(null);
    }
  };

  return (
    <div className="space-y-6 pb-20" dir="rtl">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportJsonFile}
      />

      {/* Top Banner */}
      <div className="bg-gradient-to-l from-[#0E7C5B] to-[#044732] rounded-2xl p-5 sm:p-6 text-white space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-emerald-100 border border-white/20">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>نموذج ذكاء اصطناعي سيادي ومستقل (بدون اشتراكات أو مفاتيح خارجية)</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black">
              مركز إدارة وتدريب نموذج كنز السيادي (Kanz Sovereign Arabic AI)
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100 max-w-3xl leading-relaxed">
              محرك عربي محلي متطور يدعم اللهجات اليمنية، الرعاية الصحية، الوظائف، الخرائط القريبة، كنز لايف، قياس الدقة المعياري، ورصد فجوات المعرفة تلقائياً.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 bg-white/10 p-3 rounded-2xl border border-white/15 text-xs">
              <div className="text-center px-2.5">
                <div className="text-lg font-black text-amber-300 tabular-nums">
                  {activeRulesCount} / {trainingEntries.length}
                </div>
                <div className="text-emerald-100 text-[11px] whitespace-nowrap">قواعد مفعّلة</div>
              </div>
              <div className="w-px h-8 bg-white/20" />
              <div className="text-center px-2.5">
                <div className="text-lg font-black text-emerald-200 tabular-nums">
                  {evalSummary ? `${evalSummary.passRatePercent}%` : `${gaps.length}`}
                </div>
                <div className="text-emerald-100 text-[11px] whitespace-nowrap">
                  {evalSummary ? 'دقة الاختبار' : 'فجوات معرفة'}
                </div>
              </div>
              <div className="w-px h-8 bg-white/20" />
              <div className="text-center px-2.5">
                <div className="text-lg font-black text-emerald-200 tabular-nums">
                  {pronunciationRules.length} · {voiceBankStats.clipsCount}
                </div>
                <div className="text-emerald-100 text-[11px] whitespace-nowrap">نطق · بنك WAV</div>
              </div>
              <div className="w-px h-8 bg-white/20" />
              <div className="text-center px-2.5">
                <div className="text-lg font-black text-emerald-200 tabular-nums">
                  {trainingSummary?.personasCount ?? 8}
                </div>
                <div className="text-emerald-100 text-[11px] whitespace-nowrap">شخصيات صوتية</div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="train-from-gemini-btn"
                disabled={trainingFromGemini || syncingPack || runningCycle}
                onClick={() => void handleTrainFromGeminiLive(false)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold bg-white text-[#065F46] hover:bg-emerald-50 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {trainingFromGemini ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 text-amber-500" />
                )}
                <span>تدريب من جيمناي لايف</span>
              </button>
              <button
                type="button"
                data-testid="load-comprehensive-pack-btn"
                disabled={syncingPack || trainingFromGemini || runningCycle}
                onClick={() => void handleLoadComprehensivePack(false)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold bg-amber-400 text-[#121619] hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {syncingPack ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <DownloadCloud className="w-4 h-4" />
                )}
                <span className="tabular-nums">
                  تحميل الحزمة ({COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS.length})
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Custom Training Request Field from Google Live */}
        <div className="pt-3 border-t border-white/15 space-y-2">
          <label
            htmlFor="custom-training-request-input"
            className="text-xs font-bold text-emerald-100 flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>طلب تدريبات جديدة وتوليد قواعد مخصصة من قوقل جيمناي لايف (اختياري):</span>
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="custom-training-request-input"
              type="text"
              value={customTrainingRequest}
              onChange={(e) => setCustomTrainingRequest(e.target.value)}
              placeholder="مثال: درب النموذج على سياسة نشر الوظائف، أو حجز العيادات، أو التوصيل للمحافظات..."
              className="flex-1 min-h-[42px] px-3.5 py-2 text-xs rounded-xl bg-white/10 text-white placeholder-emerald-200/70 border border-white/20 focus:outline-none focus:border-white"
            />
            <button
              type="button"
              data-testid="train-from-gemini-custom-btn"
              disabled={trainingFromGemini || syncingPack || runningCycle}
              onClick={() => void handleTrainFromGeminiLive(false)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-extrabold bg-white text-[#065F46] hover:bg-emerald-50 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {trainingFromGemini ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-amber-500" />
              )}
              <span>تنفيذ التدريب الذكي</span>
            </button>
          </div>
        </div>

        {/* 7 Navigation Tabs */}
        <div className="flex items-center gap-2 pt-3 border-t border-white/15 overflow-x-auto pb-1">
          {[
            { id: 'overview', label: 'نظرة عامة', icon: ShieldCheck },
            {
              id: 'mentor',
              label: `المدرب الدائم (${mentorState?.enabled !== false ? 'نشط' : 'متوقف'})`,
              icon: Sparkles,
            },
            { id: 'training', label: `القواعد (${trainingEntries.length})`, icon: Terminal },
            { id: 'tester', label: 'المختبر الحي', icon: Activity },
            { id: 'evaluation', label: 'قياس الدقة', icon: BarChart3 },
            { id: 'gaps', label: `فجوات المعرفة (${gaps.length})`, icon: AlertCircle },
            { id: 'libraries', label: 'مكتبات الواجهات', icon: Layers },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`sovereign-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id as ConsoleTab)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                  active
                    ? 'bg-white text-[#0E7C5B]'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-xs text-[#6B7280] dark:text-slate-300 py-6 justify-center bg-white dark:bg-slate-900 rounded-2xl border border-[#E2DFD7] dark:border-slate-800">
          <Loader2 className="w-5 h-5 animate-spin text-[#0E7C5B]" />
          <span>جارٍ مزامنة قاعدة البيانات السيادية للذكاء الاصطناعي...</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {notice && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#0E7C5B] dark:text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Live sovereign command strip — always visible */}
      {!loading && (
        <div
          data-testid="sovereign-live-command"
          className="kanz-panel-elevated p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="kanz-chip kanz-chip-ai">ملخص حي</span>
              <span className="kanz-chip kanz-chip-live">
                المدرب {mentorState?.enabled !== false ? 'نشط' : 'متوقف'}
              </span>
              {gaps.length > 0 ? (
                <span className="kanz-chip kanz-chip-warn">{gaps.length} فجوة مفتوحة</span>
              ) : (
                <span className="kanz-chip kanz-chip-muted">لا فجوات مفتوحة</span>
              )}
            </div>
            <p className="text-[11px] text-[#6B7280]">
              آخر دورة مدرب:{' '}
              <span className="font-mono-num text-[#121619]">
                {mentorState?.lastCycleAt
                  ? new Date(mentorState.lastCycleAt).toLocaleString('ar-YE')
                  : '—'}
              </span>
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] p-3">
              <div className="text-[10px] font-bold text-[#6B7280]">قواعد مفعّلة</div>
              <div className="text-xl font-black text-[#0E7C5B] font-mono-num mt-0.5">
                {activeRulesCount}
                <span className="text-xs font-bold text-[#9CA3AF]"> / {trainingEntries.length}</span>
              </div>
            </div>
            <div className="rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] p-3">
              <div className="text-[10px] font-bold text-[#6B7280]">فجوات معرفة</div>
              <div className="text-xl font-black text-amber-700 font-mono-num mt-0.5">{gaps.length}</div>
            </div>
            <div className="rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] p-3">
              <div className="text-[10px] font-bold text-[#6B7280]">بنك WAV</div>
              <div className="text-xl font-black text-[#0E7C5B] font-mono-num mt-0.5">
                {voiceBankStats.clipsCount}
              </div>
              <div className="text-[10px] text-[#9CA3AF] font-mono-num">
                {Math.round((voiceBankStats.totalBytes || 0) / 1024)} ك.ب
              </div>
            </div>
            <div className="rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] p-3">
              <div className="text-[10px] font-bold text-[#6B7280]">نطق · نصوص صوتية</div>
              <div className="text-xl font-black text-[#0E7C5B] font-mono-num mt-0.5">
                {pronunciationRules.length}
                <span className="text-xs font-bold text-[#9CA3AF]"> · {voiceLibrary.length}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#E2DFD7] bg-white p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold text-[#121619] flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  أحدث الفجوات
                </h4>
                <button
                  type="button"
                  onClick={() => setActiveTab('gaps')}
                  className="text-[11px] font-bold text-[#0E7C5B] hover:underline cursor-pointer"
                >
                  عرض الكل
                </button>
              </div>
              {gaps.length === 0 ? (
                <p className="text-[11px] text-[#6B7280] py-2">لا توجد فجوات مفتوحة — النموذج يغطي الاستعلامات الحالية.</p>
              ) : (
                <ul className="space-y-1.5 max-h-36 overflow-y-auto">
                  {gaps.slice(0, 5).map((g) => (
                    <li
                      key={g.id}
                      className="text-[11px] leading-snug p-2 rounded-lg bg-amber-50/80 border border-amber-100 text-[#78350F]"
                    >
                      <span className="font-bold">{GAP_SOURCE_LABELS[g.source] || g.source}</span>
                      {' · '}
                      <span className="line-clamp-2">{g.query || g.id}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-[#E2DFD7] bg-white p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold text-[#121619] flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-[#0E7C5B]" />
                  بنك الصوت الدائم
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('mentor');
                    setMentorSubTab('voice_bank');
                  }}
                  className="text-[11px] font-bold text-[#0E7C5B] hover:underline cursor-pointer"
                >
                  إدارة البنك
                </button>
              </div>
              <p className="text-[11px] text-[#4B5563] leading-relaxed">
                ملفات WAV مخزّنة على القرص لإعادة التشغيل الفوري دون إعادة التوليد.
                النصوص الصوتية النشطة: <strong className="font-mono-num">{voiceLibrary.length}</strong>
                {' · '}
                المقاطع: <strong className="font-mono-num">{voiceBankStats.clipsCount}</strong>
                {' · '}
                الحجم: <strong className="font-mono-num">{Math.round((voiceBankStats.totalBytes || 0) / 1024)} ك.ب</strong>
              </p>
              <p className="text-[10px] text-[#6B7280]">
                عند غياب Azure يعمل Piper المحلي؛ الأصوات اليمنية الرسمية تتطلب إعداد Azure ar-YE (
                <a
                  href="https://azure.microsoft.com/en-us/free/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0078D4] font-bold hover:underline"
                >
                  تسجيل مجاني
                </a>
                {' · '}
                <a
                  href="https://portal.azure.com/#create/Microsoft.CognitiveServicesSpeechServices"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0078D4] font-bold hover:underline"
                >
                  جلب المفتاح والمنطقة
                </a>
                ).
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {!loading && activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#0E7C5B] dark:text-emerald-400 flex items-center justify-center">
                <Cpu className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-[#121619] dark:text-slate-100">
                محرك المعالجة اللغوية المطوّر (NLP Core)
              </h3>
              <p className="text-xs text-[#6B7280] dark:text-slate-400 leading-relaxed">
                مطابقة هجينة تعتمد على الجذور العربية والمرادفات اليمنية والعبارات الثنائية مع حساب نسبة ثقة حقيقية وترتيب أفضل 3 مرشحين لكل استعلام.
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center">
                <BarChart3 className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-[#121619] dark:text-slate-100">
                قياس دقة حقيقي وفجوات معرفة حية
              </h3>
              <p className="text-xs text-[#6B7280] dark:text-slate-400 leading-relaxed">
                مجموعة اختبار معيارية تقيس دقة الردود وزمن الاستجابة الفعلي، مع تسجيل الأسئلة غير المغطاة وبلاغات كنز لايف لتحويلها لقواعد بنقرة واحدة.
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-[#121619] dark:text-slate-100">
                خصوصية كاملة ونسخ احتياطي JSON
              </h3>
              <p className="text-xs text-[#6B7280] dark:text-slate-400 leading-relaxed">
                تُعالج الاستعلامات محلياً بدون تسريب أرقام التتبع أو الهواتف إلى قوائم المراجعة، مع دعم تصدير واستيراد قواعد التدريب بصيغة JSON.
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-[#121619] dark:text-slate-100">
                  تغطية القواعد التدريبية عبر أقسام كنز اليمن
                </h3>
                <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
                  توزيع القواعد المخزنة حالياً عبر بوابات التطبيق السبع مع ربط حي بأدلة المستشفيات والوظائف.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('evaluation')}
                  className="px-3.5 py-2 rounded-xl border border-[#0E7C5B] dark:border-emerald-500 text-[#0E7C5B] dark:text-emerald-400 text-xs font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  تشغيل قياس الدقة
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('gaps')}
                  className="px-3.5 py-2 rounded-xl border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-xs font-bold hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
                >
                  مراجعة الفجوات ({gaps.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('tester')}
                  className="px-3.5 py-2 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#095C43] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  تجربة المختبر الحي
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {(Object.keys(DOMAIN_ARABIC_LABELS) as Array<AiInterfaceDomain | 'all'>).map(
                (dom) => (
                  <button
                    key={dom}
                    type="button"
                    onClick={() => {
                      setDomainFilter(dom);
                      setActiveTab('training');
                    }}
                    className="p-3 rounded-xl border border-[#E2DFD7] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-950 hover:border-[#0E7C5B] dark:hover:border-emerald-500 text-right transition-colors cursor-pointer space-y-1"
                  >
                    <div className="text-base font-black text-[#0E7C5B] dark:text-emerald-400 tabular-nums">
                      {domainCounts[dom] || 0}
                    </div>
                    <div className="text-[11px] font-bold text-[#121619] dark:text-slate-200 leading-snug">
                      {DOMAIN_ARABIC_LABELS[dom]}
                    </div>
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1B: PERMANENT GEMINI MENTOR & 4-LIBRARY EVOLUTION */}
      {!loading && activeTab === 'mentor' && (
        <div className="space-y-5">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-4">
              <div className="text-[11px] font-bold text-[#6B7280] dark:text-slate-400">
                قاموس النطق والمخارج
              </div>
              <div className="text-2xl font-black text-[#0E7C5B] dark:text-emerald-400 tabular-nums mt-1">
                {pronunciationRules.length}
              </div>
              <div className="text-[11px] text-[#6B7280] dark:text-slate-400 mt-0.5">
                قاعدة مفعّلة في الصوتيات
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-4">
              <div className="text-[11px] font-bold text-[#6B7280] dark:text-slate-400">
                مكتبة المرادفات والفهم
              </div>
              <div className="text-2xl font-black text-[#0E7C5B] dark:text-emerald-400 tabular-nums mt-1">
                {synonymGroups.length}
              </div>
              <div className="text-[11px] text-[#6B7280] dark:text-slate-400 mt-0.5">
                مجموعات لهجات ومهن
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-4">
              <div className="text-[11px] font-bold text-[#6B7280] dark:text-slate-400">
                مكتبة النصوص الصوتية
              </div>
              <div className="text-2xl font-black text-[#0E7C5B] dark:text-emerald-400 tabular-nums mt-1">
                {voiceLibrary.length}
              </div>
              <div className="text-[11px] text-[#6B7280] dark:text-slate-400 mt-0.5">
                عبارات ترحيب وإرشاد
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-4">
              <div className="text-[11px] font-bold text-[#6B7280] dark:text-slate-400">
                بنك صوت WAV الدائم على القرص
              </div>
              <div className="text-2xl font-black text-[#0E7C5B] dark:text-emerald-400 tabular-nums mt-1">
                {voiceBankStats.clipsCount}
              </div>
              <div className="text-[11px] text-[#6B7280] dark:text-slate-400 mt-0.5 tabular-nums">
                {Math.round(voiceBankStats.totalBytes / 1024)} KB مخزّنة محلياً
              </div>
            </div>
          </div>

          {/* Mentor Sub-navigation */}
          <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 p-2 rounded-2xl border border-[#E2DFD7] dark:border-slate-800">
            {[
              { id: 'control', label: 'التحكم وسجل الدورات', icon: Sparkles },
              { id: 'pronunciations', label: `قواعد النطق (${pronunciationRules.length})`, icon: AudioLines },
              { id: 'synonyms', label: `المرادفات (${synonymGroups.length})`, icon: Languages },
              { id: 'voice_bank', label: `بنك الصوت الدائم (${voiceLibrary.length})`, icon: Volume2 },
            ].map((sub) => {
              const SubIcon = sub.icon;
              const active = mentorSubTab === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  data-testid={`mentor-subtab-${sub.id}`}
                  onClick={() => setMentorSubTab(sub.id as MentorSubSection)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#0E7C5B] text-white'
                      : 'text-[#374151] dark:text-slate-200 hover:bg-[#FAF9F6] dark:hover:bg-slate-800'
                  }`}
                >
                  <SubIcon className="w-4 h-4 shrink-0" />
                  <span>{sub.label}</span>
                </button>
              );
            })}
          </div>

          {/* Subtab 1: Control & Cycle Logs */}
          {mentorSubTab === 'control' && mentorState && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#121619] dark:text-slate-100 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#0E7C5B]" />
                      <span>إعدادات المدرب الدائم (Gemini → Sovereign)</span>
                    </h3>
                    <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
                      {cloudGeminiConfigured
                        ? 'مفتاح Gemini السحابي متصل وجاهز لتطوير المكتبات الأربعة.'
                        : 'يعمل عبر منهج الكتالوج الحي والقواميس حتى ضبط مفتاح Gemini السحابي.'}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                      mentorState.enabled
                        ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {mentorState.enabled ? 'يعمل دائماً' : 'متوقف'}
                  </span>
                </div>

                <div className="space-y-2.5 text-xs">
                  {[
                    {
                      key: 'enabled' as const,
                      title: 'تفعيل وضع المدرب الدائم الجدولي',
                      desc: 'يشغّل دورات صقل وتوسيع تلقائية للردود والنطق والمرادفات.',
                    },
                    {
                      key: 'autoTrainFromGaps' as const,
                      title: 'معالجة فجوات المعرفة تلقائياً',
                      desc: 'يُدرّب الذكاء السيادي على الأسئلة غير المغطاة التي سألها العملاء.',
                    },
                    {
                      key: 'autoDistillCloudReplies' as const,
                      title: 'تقطير محادثات Gemini الحية',
                      desc: 'يحوّل الردود الناجحة لـ Gemini إلى قواعد محلية دائمة.',
                    },
                    {
                      key: 'autoSynthesizeVoiceBank' as const,
                      title: 'تخزين أصوات Gemini WAV على القرص',
                      desc: 'يحفظ ملفات الصوت العصبية لإعادة تشغيلها مجاناً بدون حصة.',
                    },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-start justify-between gap-3 p-3 rounded-xl border border-[#E2DFD7] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-950 cursor-pointer"
                    >
                      <div className="space-y-0.5">
                        <div className="font-bold text-[#121619] dark:text-slate-100">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-[#6B7280] dark:text-slate-400">
                          {item.desc}
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(mentorState[item.key])}
                        disabled={savingMentorCfg}
                        onChange={(e) =>
                          void handleToggleMentorField({ [item.key]: e.target.checked })
                        }
                        className="mt-1 w-4 h-4 accent-[#0E7C5B] cursor-pointer shrink-0"
                      />
                    </label>
                  ))}

                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#E2DFD7] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-950">
                    <label
                      htmlFor="mentor-interval-select"
                      className="font-bold text-[#121619] dark:text-slate-100"
                    >
                      الفاصل الزمني بين الدورات التلقائية
                    </label>
                    <select
                      id="mentor-interval-select"
                      value={mentorState.intervalMinutes}
                      disabled={savingMentorCfg}
                      onChange={(e) =>
                        void handleToggleMentorField({
                          intervalMinutes: Number(e.target.value),
                        })
                      }
                      className="min-h-[36px] px-3 py-1 rounded-lg border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-[#121619] dark:text-slate-100"
                    >
                      <option value={15}>كل 15 دقيقة</option>
                      <option value={30}>كل 30 دقيقة</option>
                      <option value={45}>كل 45 دقيقة</option>
                      <option value={120}>كل ساعتين</option>
                      <option value={360}>كل 6 ساعات</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 space-y-4">
                <h3 className="text-sm font-extrabold text-[#121619] dark:text-slate-100 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#0E7C5B]" />
                  <span>تشغيل دورة تطوير شاملة الآن</span>
                </h3>
                <p className="text-xs text-[#6B7280] dark:text-slate-400">
                  تولّد ردود معرفة + قواعد نطق يمنية + مرادفات دلالية + نصوص صوتية وتخزّن ملفات WAV الجديدة على القرص.
                </p>

                <textarea
                  rows={2}
                  value={cycleFocusPrompt}
                  onChange={(e) => setCycleFocusPrompt(e.target.value)}
                  placeholder="توجيه اختياري: ركّز مثلاً على مصطلحات الطاقة الشمسية، أسماء قرى إب، أو عيادات الأسنان..."
                  className="w-full px-3.5 py-2.5 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-[#FAF9F6] dark:bg-slate-950 text-[#121619] dark:text-slate-100 focus:border-[#0E7C5B] focus:outline-none"
                />

                <label className="flex items-center gap-2 text-xs font-semibold text-[#374151] dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={synthClipsOnCycle}
                    onChange={(e) => setSynthClipsOnCycle(e.target.checked)}
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                  <span>توليد وحفظ ملفات WAV عصبية للعبارات غير المخزّنة في بنك الصوت</span>
                </label>

                <button
                  type="button"
                  data-testid="run-full-mentor-cycle-btn"
                  disabled={runningCycle}
                  onClick={() => void handleRunFullMentorCycle()}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0E7C5B] text-white text-xs font-extrabold hover:bg-[#095C43] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {runningCycle ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-amber-300" />
                  )}
                  <span>تشغيل دورة تطوير شاملة (ردود + نطق + مرادفات + صوت)</span>
                </button>

                <div className="pt-2 border-t border-[#E2DFD7] dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#121619] dark:text-slate-100">
                    <span>سجل دورات المدرب ({mentorState.logs.length})</span>
                    <span className="text-[11px] text-[#6B7280] dark:text-slate-400 tabular-nums">
                      إجمالي الدورات: {mentorState.totalCyclesCompleted}
                    </span>
                  </div>
                  {mentorState.logs.length === 0 ? (
                    <div className="text-xs text-[#6B7280] dark:text-slate-400 py-4 text-center border border-dashed border-[#D1CEC5] dark:border-slate-700 rounded-xl">
                      لم تُسجل دورات بعد في هذه القاعدة؛ اضغط «تشغيل دورة تطوير شاملة».
                    </div>
                  ) : (
                    <div className="max-h-56 overflow-y-auto divide-y divide-[#E2DFD7] dark:divide-slate-800 border border-[#E2DFD7] dark:border-slate-800 rounded-xl">
                      {mentorState.logs.map((log) => (
                        <div key={log.id} className="p-3 text-xs space-y-1 bg-[#FAF9F6] dark:bg-slate-950">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                            <span
                              className={`px-2 py-0.5 rounded ${
                                log.status === 'success'
                                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                                  : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {log.status === 'success' ? 'Gemini Cloud' : 'منهج محلي'}
                            </span>
                            <span className="text-[#6B7280] dark:text-slate-400 tabular-nums">
                              {new Date(log.timestamp).toLocaleTimeString('ar-YE', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="text-[#121619] dark:text-slate-200">{log.summaryAr}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Subtab 2: Pronunciations & Live Audio Tester */}
          {mentorSubTab === 'pronunciations' && (
            <div className="space-y-5">
              <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 space-y-4">
                <h3 className="text-sm font-extrabold text-[#121619] dark:text-slate-100 flex items-center gap-2">
                  <Mic className="w-4 h-4 text-[#0E7C5B]" />
                  <span>مختبر النطق الصوتي وتشكيل الكلمات</span>
                </h3>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={pronTestText}
                    onChange={(e) => setPronTestText(e.target.value)}
                    placeholder="اكتب جملة تحتوي على أسماء مدن أو مصطلحات مثل إب، الحديدة، POS..."
                    className="flex-1 min-h-[42px] px-3.5 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-[#FAF9F6] dark:bg-slate-950 text-[#121619] dark:text-slate-100"
                  />
                  <select
                    value={pronTestDialect}
                    onChange={(e) => setPronTestDialect(e.target.value as YemeniDialectRegion)}
                    className="min-h-[42px] px-3 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100 font-semibold"
                  >
                    <option value="sanaani">صنعاني</option>
                    <option value="adeni">عدني</option>
                    <option value="taizi">تعزي</option>
                    <option value="hadhrami">حضرمي</option>
                    <option value="yemeni_balanced">يمني فصيح</option>
                  </select>
                  <button
                    type="button"
                    disabled={playingSampleId === 'pron-preview'}
                    onClick={() => void handlePreviewPronunciation()}
                    className="px-4 min-h-[42px] rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#095C43] inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {playingSampleId === 'pron-preview' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                    <span>معاينة وسماع</span>
                  </button>
                </div>
                {pronPreviewResult && (
                  <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs space-y-1">
                    <div>
                      <strong className="text-[#0E7C5B]">النص المهيأ للنطق الطبيعي:</strong>{' '}
                      <span className="text-[#121619] dark:text-slate-100">
                        {pronPreviewResult.naturalTtsText}
                      </span>
                    </div>
                    <div>
                      <strong className="text-[#0E7C5B]">النص باللهجة:</strong>{' '}
                      <span className="text-[#374151] dark:text-slate-300">
                        {pronPreviewResult.normalizedText}
                      </span>
                    </div>
                  </div>
                )}

                <form
                  onSubmit={handleAddPronunciation}
                  className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 pt-3 border-t border-[#E2DFD7] dark:border-slate-800"
                >
                  <input
                    type="text"
                    value={pronPattern}
                    onChange={(e) => setPronPattern(e.target.value)}
                    placeholder="الكلمة الأصلية (مثل: صيرة)"
                    className="min-h-[40px] px-3 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={pronReplacement}
                    onChange={(e) => setPronReplacement(e.target.value)}
                    placeholder="النطق الصحيح (مثل: صِيرَة)"
                    className="min-h-[40px] px-3 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
                  />
                  <select
                    value={pronDialect}
                    onChange={(e) =>
                      setPronDialect(e.target.value as YemeniDialectRegion | 'all')
                    }
                    className="min-h-[40px] px-3 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
                  >
                    <option value="all">جميع اللهجات</option>
                    <option value="sanaani">صنعاني</option>
                    <option value="adeni">عدني</option>
                    <option value="taizi">تعزي</option>
                    <option value="hadhrami">حضرمي</option>
                    <option value="yemeni_balanced">يمني فصيح</option>
                  </select>
                  <select
                    value={pronCategory}
                    onChange={(e) =>
                      setPronCategory(e.target.value as PronunciationCategory)
                    }
                    className="min-h-[40px] px-3 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
                  >
                    <option value="dialect">لهجة</option>
                    <option value="place">مدينة/منطقة</option>
                    <option value="brand">علامة تجارية</option>
                    <option value="tech">تقنية</option>
                    <option value="medical">طبي</option>
                    <option value="currency">عملة</option>
                  </select>
                  <button
                    type="submit"
                    disabled={addingPron}
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#095C43] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة قاعدة نطق</span>
                  </button>
                </form>

                <div className="divide-y divide-[#E2DFD7] dark:divide-slate-800 border border-[#E2DFD7] dark:border-slate-800 rounded-xl overflow-hidden">
                  {pronunciationRules.map((rule) => (
                    <div
                      key={rule.id}
                      className="p-3 bg-[#FAF9F6] dark:bg-slate-950 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-bold text-[#121619] dark:text-slate-100">
                          <span>{rule.pattern}</span>
                          <span className="mx-2 text-[#0E7C5B]">←</span>
                          <span className="text-[#0E7C5B] dark:text-emerald-400">
                            {rule.replacement}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#6B7280] dark:text-slate-400">
                          {rule.dialect === 'all' ? 'كل اللهجات' : rule.dialect} · {rule.category}
                          {rule.ipaOrHintAr ? ` · ${rule.ipaOrHintAr}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void adminOpsAiLib
                            .deletePronunciationRule(rule.id)
                            .then((list) => {
                              setPronunciationRules(list);
                              syncRuntimeSpeechLexicon(list);
                              setNotice('تم حذف قاعدة النطق وتحديث القاموس الفوري.');
                            })
                            .catch((err) =>
                              setErrorMsg(
                                err instanceof Error ? err.message : 'تعذر حذف قاعدة النطق.'
                              )
                            )
                        }
                        className="text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                        aria-label={`حذف قاعدة نطق ${rule.pattern}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Subtab 3: Semantic Synonyms */}
          {mentorSubTab === 'synonyms' && (
            <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-extrabold text-[#121619] dark:text-slate-100 flex items-center gap-2">
                <Languages className="w-4 h-4 text-[#0E7C5B]" />
                <span>مكتبة المرادفات والفهم الدلالي اليمني</span>
              </h3>
              <form
                onSubmit={handleAddSynonym}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
              >
                <input
                  type="text"
                  value={synLabel}
                  onChange={(e) => setSynLabel(e.target.value)}
                  placeholder="عنوان المجموعة (مثل: أدوات السباكة)"
                  className="min-h-[40px] px-3 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
                />
                <input
                  type="text"
                  value={synTerms}
                  onChange={(e) => setSynTerms(e.target.value)}
                  placeholder="المرادفات مفصولة بفاصلة: ماسورة، بيب، حنفية، بزبوز"
                  className="sm:col-span-2 min-h-[40px] px-3 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
                />
                <div className="flex gap-2">
                  <select
                    value={synDomain}
                    onChange={(e) => setSynDomain(e.target.value as AiInterfaceDomain | 'all')}
                    className="flex-1 min-h-[40px] px-2.5 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
                  >
                    {(Object.keys(DOMAIN_ARABIC_LABELS) as Array<AiInterfaceDomain | 'all'>).map(
                      (dom) => (
                        <option key={dom} value={dom}>
                          {DOMAIN_ARABIC_LABELS[dom]}
                        </option>
                      )
                    )}
                  </select>
                  <button
                    type="submit"
                    disabled={addingSyn}
                    className="px-3.5 min-h-[40px] rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#095C43] inline-flex items-center justify-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة</span>
                  </button>
                </div>
              </form>

              <div className="divide-y divide-[#E2DFD7] dark:divide-slate-800 border border-[#E2DFD7] dark:border-slate-800 rounded-xl overflow-hidden">
                {synonymGroups.map((group) => (
                  <div
                    key={group.id}
                    className="p-3.5 bg-[#FAF9F6] dark:bg-slate-950 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="font-bold text-[#121619] dark:text-slate-100">
                        {group.labelAr}{' '}
                        <span className="text-[11px] font-normal text-[#6B7280] dark:text-slate-400">
                          ({DOMAIN_ARABIC_LABELS[group.domain] || group.domain})
                        </span>
                      </div>
                      <div className="text-[11px] text-[#0E7C5B] dark:text-emerald-400">
                        {group.terms.join(' · ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void adminOpsAiLib
                          .deleteSynonymGroup(group.id)
                          .then((list) => {
                            setSynonymGroups(list);
                            setNotice('تم حذف مجموعة المرادفات بنجاح.');
                          })
                          .catch((err) =>
                            setErrorMsg(
                              err instanceof Error ? err.message : 'تعذر حذف مجموعة المرادفات.'
                            )
                          )
                      }
                      className="text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                      aria-label={`حذف مجموعة مرادفات ${group.labelAr}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Subtab 4: Voice Scripts & Persistent Disk WAV Bank */}
          {mentorSubTab === 'voice_bank' && (
            <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#121619] dark:text-slate-100 flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-[#0E7C5B]" />
                    <span>مكتبة النصوص الصوتية وبنك صوت WAV الدائم</span>
                  </h3>
                  <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
                    كل عبارة صوتية تُولّد عبر Gemini تُحفظ دائماً على القرص ليُعاد تشغيلها فوراً بدون استهلاك حصة.
                  </p>
                </div>
                <span className="px-3 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-[#0E7C5B] dark:text-emerald-300 text-xs font-bold tabular-nums">
                  {voiceBankStats.clipsCount} ملف صوتي مخزّن
                </span>
              </div>

              <form onSubmit={handleAddVoiceScript} className="space-y-3 pt-2 border-t border-[#E2DFD7] dark:border-slate-800">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    value={vsText}
                    onChange={(e) => setVsText(e.target.value)}
                    placeholder="النص العربي المنطوق للعبارة الصوتية..."
                    className="sm:col-span-2 min-h-[40px] px-3 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
                  />
                  <select
                    value={vsSection}
                    onChange={(e) =>
                      setVsSection(e.target.value as SovereignVoiceScriptEntry['section'])
                    }
                    className="min-h-[40px] px-3 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
                  >
                    <option value="storefront">واجهة المتجر</option>
                    <option value="transport">النقل المباشر</option>
                    <option value="haraj">الحراج</option>
                    <option value="healthcare">الرعاية الصحية</option>
                    <option value="jobs">الوظائف</option>
                    <option value="business">كنز أعمال</option>
                    <option value="merchant">بوابة التاجر</option>
                  </select>
                  <select
                    value={vsDialect}
                    onChange={(e) => setVsDialect(e.target.value as YemeniDialectRegion)}
                    className="min-h-[40px] px-3 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
                  >
                    <option value="sanaani">صنعاني</option>
                    <option value="adeni">عدني</option>
                    <option value="taizi">تعزي</option>
                    <option value="hadhrami">حضرمي</option>
                    <option value="yemeni_balanced">يمني فصيح</option>
                  </select>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <select
                      value={vsVoice}
                      onChange={(e) => setVsVoice(e.target.value as GeminiPrebuiltVoiceName)}
                      className="min-h-[38px] px-3 py-1.5 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
                    >
                      <option value="Charon">Charon (وقور)</option>
                      <option value="Puck">Puck (نشيط)</option>
                      <option value="Fenrir">Fenrir (عميق)</option>
                      <option value="Kore">Kore (مشرق)</option>
                      <option value="Zephyr">Zephyr (دافئ)</option>
                    </select>
                    <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[#374151] dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={vsSynthNow}
                        onChange={(e) => setVsSynthNow(e.target.checked)}
                        className="w-4 h-4 accent-[#0E7C5B]"
                      />
                      <span>توليد وتخزين ملف WAV فوراً</span>
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={addingVs}
                    className="px-4 min-h-[38px] rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#095C43] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {addingVs ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    <span>حفظ النص الصوتي</span>
                  </button>
                </div>
              </form>

              <div className="divide-y divide-[#E2DFD7] dark:divide-slate-800 border border-[#E2DFD7] dark:border-slate-800 rounded-xl overflow-hidden">
                {voiceLibrary.map((vs) => (
                  <div
                    key={vs.id}
                    className="p-3.5 bg-[#FAF9F6] dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                        <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                          {vs.section}
                        </span>
                        <span className="text-[#4B5563] dark:text-slate-400">
                          {vs.dialect} · {vs.voiceName}
                        </span>
                        {vs.cachedClipKey ? (
                          <span className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300">
                            WAV مخزّن على القرص
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                            نص فقط
                          </span>
                        )}
                      </div>
                      <p className="font-bold text-[#121619] dark:text-slate-100">{vs.textAr}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={playingSampleId === vs.id}
                        onClick={async () => {
                          setPlayingSampleId(vs.id);
                          try {
                            await playArabicSpeech({
                              text: vs.textAr,
                              voiceName: vs.voiceName,
                              dialect: vs.dialect,
                            });
                          } finally {
                            setPlayingSampleId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-[#0E7C5B] dark:text-emerald-400 cursor-pointer"
                      >
                        {playingSampleId === vs.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        <span>تشغيل</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void adminOpsAiLib
                            .deleteVoiceScript(vs.id)
                            .then((list) => {
                              setVoiceLibrary(list);
                              setNotice('تم حذف العبارة الصوتية من المكتبة.');
                            })
                            .catch((err) =>
                              setErrorMsg(
                                err instanceof Error ? err.message : 'تعذر حذف العبارة الصوتية.'
                              )
                            )
                        }
                        className="text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        aria-label={`حذف عبارة ${vs.textAr}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: TRAINING RULES MANAGER */}
      {!loading && activeTab === 'training' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-extrabold text-[#121619] dark:text-slate-100 flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-[#0E7C5B] dark:text-emerald-400" />
                  <span>إضافة وتعديل قواعد التدريب الخاصة بالنموذج السيادي</span>
                </h3>
                <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
                  {sourceGapId
                    ? 'تمت تعبئة السؤال تلقائياً من قائمة فجوات المعرفة — أكمل الإجابة النموذجية واحفظ لإغلاق البلاغ.'
                    : 'أضف أسئلة وإجابات نموذجية أو صدّر واستورد حزم التدريب بصيغة JSON.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="sovereign-export-json-btn"
                  disabled={exportingJson}
                  onClick={() => void handleExportJson()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#374151] dark:text-slate-200 text-xs font-bold hover:bg-[#FAF9F6] dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {exportingJson ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>تصدير JSON</span>
                </button>
                <button
                  type="button"
                  data-testid="sovereign-import-json-btn"
                  disabled={importingJson}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#374151] dark:text-slate-200 text-xs font-bold hover:bg-[#FAF9F6] dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {importingJson ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>استيراد JSON</span>
                </button>
                <button
                  type="button"
                  disabled={syncingPack || trainingFromGemini}
                  onClick={() => void handleLoadComprehensivePack(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#065F46] dark:text-emerald-300 border border-[#A7F3D0] dark:border-emerald-800 text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-950 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <DownloadCloud className="w-3.5 h-3.5" />
                  <span>استكمال الناقصة</span>
                </button>
                <button
                  type="button"
                  disabled={syncingPack || trainingFromGemini}
                  onClick={() => void handleLoadComprehensivePack(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#374151] dark:text-slate-200 text-xs font-bold hover:bg-[#FAF9F6] dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingPack ? 'animate-spin' : ''}`} />
                  <span>تحديث القياسية</span>
                </button>
              </div>
            </div>

            <form
              onSubmit={handleAddTraining}
              className="space-y-4 pt-3 border-t border-[#E2DFD7] dark:border-slate-800"
            >
              {sourceGapId && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                  <span>مرتبط بفجوة معرفة محددة — سيتم إغلاقها تلقائياً عند الحفظ.</span>
                  <button
                    type="button"
                    onClick={() => setSourceGapId(null)}
                    className="font-bold underline cursor-pointer whitespace-nowrap shrink-0"
                  >
                    فك الربط
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="sov-rule-question"
                    className="block text-xs font-bold text-[#374151] dark:text-slate-300"
                  >
                    السؤال أو نية المستخدم
                  </label>
                  <input
                    id="sov-rule-question"
                    type="text"
                    value={newQuestion}
                    onChange={(e) => setNewQuestion(e.target.value)}
                    placeholder="مثال: كم رسوم التوصيل لمديرية صيرة؟"
                    className="w-full min-h-[42px] px-3.5 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100 focus:border-[#0E7C5B] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="sov-rule-keywords"
                    className="block text-xs font-bold text-[#374151] dark:text-slate-300"
                  >
                    الكلمات المفتاحية (مفصولة بفواصل)
                  </label>
                  <input
                    id="sov-rule-keywords"
                    type="text"
                    value={newKeywords}
                    onChange={(e) => setNewKeywords(e.target.value)}
                    placeholder="توصيل, صيرة, عدن, رسوم"
                    className="w-full min-h-[42px] px-3.5 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100 focus:border-[#0E7C5B] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="sov-rule-title"
                    className="block text-xs font-bold text-[#374151] dark:text-slate-300"
                  >
                    عنوان البطاقة المقترح (اختياري)
                  </label>
                  <input
                    id="sov-rule-title"
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="مثال: تعرفة توصيل مديريات عدن"
                    className="w-full min-h-[42px] px-3.5 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100 focus:border-[#0E7C5B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="sov-rule-answer"
                  className="block text-xs font-bold text-[#374151] dark:text-slate-300"
                >
                  الإجابة النموذجية للنموذج السيادي
                </label>
                <textarea
                  ref={answerInputRef}
                  id="sov-rule-answer"
                  rows={3}
                  value={newAnswer}
                  onChange={(e) => setNewAnswer(e.target.value)}
                  placeholder="اكتب الإجابة التفصيلية والمهنية التي سيرد بها المساعد الذكي..."
                  className="w-full px-3.5 py-2.5 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100 focus:border-[#0E7C5B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="sov-rule-domain"
                    className="block text-xs font-bold text-[#374151] dark:text-slate-300"
                  >
                    الواجهة أو القسم المستهدف
                  </label>
                  <select
                    id="sov-rule-domain"
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value as AiInterfaceDomain | 'all')}
                    className="w-full min-h-[42px] px-3 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100"
                  >
                    {(Object.keys(DOMAIN_ARABIC_LABELS) as Array<AiInterfaceDomain | 'all'>).map(
                      (dom) => (
                        <option key={dom} value={dom}>
                          {DOMAIN_ARABIC_LABELS[dom]}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="sov-rule-priority"
                    className="block text-xs font-bold text-[#374151] dark:text-slate-300"
                  >
                    أولوية القاعدة (1 - 100)
                  </label>
                  <input
                    id="sov-rule-priority"
                    type="number"
                    min="1"
                    max="100"
                    value={newPriority}
                    onChange={(e) => setNewPriority(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100 tabular-nums"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={addingTraining}
                    className="w-full min-h-[42px] px-4 py-2 bg-[#0E7C5B] text-white rounded-xl text-xs font-bold hover:bg-[#095C43] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {addingTraining ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                    <span>{sourceGapId ? 'حفظ القاعدة وإغلاق الفجوة' : 'إضافة وتدريب القاعدة'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>

          {/* Existing Training Entries List */}
          <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-extrabold text-[#121619] dark:text-slate-100 flex items-center gap-2 tabular-nums">
                <Layers className="w-4 h-4 text-[#0E7C5B] dark:text-emerald-400" />
                <span>
                  القواعد المخزنة ({filteredEntries.length} من {trainingEntries.length})
                </span>
              </h3>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-56">
                  <Search className="w-3.5 h-3.5 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="بحث في قواعد التدريب"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث في القواعد أو الكلمات..."
                    className="w-full min-h-[40px] pr-8 pl-3 py-1.5 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100 focus:border-[#0E7C5B] focus:outline-none"
                  />
                </div>
                <select
                  aria-label="تصفية القواعد حسب القسم"
                  value={domainFilter}
                  onChange={(e) =>
                    setDomainFilter(e.target.value as AiInterfaceDomain | 'all' | 'any')
                  }
                  className="min-h-[40px] px-3 py-1.5 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100 font-semibold"
                >
                  <option value="any">كل الأقسام ({trainingEntries.length})</option>
                  {(Object.keys(DOMAIN_ARABIC_LABELS) as Array<AiInterfaceDomain | 'all'>).map(
                    (dom) => (
                      <option key={dom} value={dom}>
                        {DOMAIN_ARABIC_LABELS[dom]} ({domainCounts[dom] || 0})
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            {filteredEntries.length === 0 ? (
              <div className="text-center py-8 text-xs text-[#6B7280] dark:text-slate-400 space-y-3">
                <p>لا توجد قواعد تدريب مطابقة للبحث أو التصفية الحالية.</p>
                {trainingEntries.length === 0 && (
                  <button
                    type="button"
                    disabled={syncingPack}
                    onClick={() => void handleLoadComprehensivePack(false)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#0E7C5B] text-white rounded-xl text-xs font-bold hover:bg-[#095C43] cursor-pointer"
                  >
                    <DownloadCloud className="w-4 h-4" />
                    <span>تحميل الحزمة الشاملة الآن</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[#E2DFD7] dark:divide-slate-800 border border-[#E2DFD7] dark:border-slate-800 rounded-xl overflow-hidden">
                {filteredEntries.map((entry) => {
                  const isBuiltIn = entry.id.startsWith('sov-pack-');
                  return (
                    <div
                      key={entry.id}
                      className={`p-4 transition-colors space-y-2 ${
                        entry.active
                          ? 'bg-[#FAF9F6] dark:bg-slate-950'
                          : 'bg-amber-50/50 dark:bg-amber-950/20 opacity-85'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                            <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300">
                              {DOMAIN_ARABIC_LABELS[entry.domain] || entry.domain}
                            </span>
                            {isBuiltIn && (
                              <span className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300">
                                قياسية
                              </span>
                            )}
                            <span className="text-[#4B5563] dark:text-slate-400 tabular-nums">
                              أولوية {entry.priority}
                            </span>
                            {!entry.active && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                                متوقفة
                              </span>
                            )}
                          </div>
                          {entry.suggestedTitle && (
                            <div className="text-xs font-extrabold text-[#0E7C5B] dark:text-emerald-400">
                              {entry.suggestedTitle}
                            </div>
                          )}
                          <div className="text-xs font-bold text-[#121619] dark:text-slate-100">
                            {entry.questionOrPrompt}
                          </div>
                          <p className="text-xs text-[#4B5563] dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                            {entry.answerTemplate}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={togglingId === entry.id}
                            onClick={() => void handleToggleRuleActive(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-[#374151] dark:text-slate-200 hover:bg-[#FAF9F6] dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            {togglingId === entry.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : entry.active ? (
                              <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                            ) : (
                              <PlayCircle className="w-3.5 h-3.5 text-[#0E7C5B]" />
                            )}
                            <span>{entry.active ? 'إيقاف' : 'تفعيل'}</span>
                          </button>

                          {confirmDeleteId === entry.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteTraining(entry.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 cursor-pointer whitespace-nowrap"
                              >
                                تأكيد
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 rounded-lg border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-[#374151] dark:text-slate-200 cursor-pointer whitespace-nowrap"
                              >
                                إلغاء
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(entry.id)}
                              className="text-rose-600 hover:text-rose-800 dark:text-rose-400 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              aria-label={`حذف قاعدة ${entry.questionOrPrompt}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {entry.triggerKeywords && entry.triggerKeywords.length > 0 && (
                        <div className="flex flex-wrap gap-x-2 gap-y-1 pt-0.5 text-[11px] text-[#6B7280] dark:text-slate-400">
                          <span className="font-semibold">كلمات مفتاحية:</span>
                          <span>{entry.triggerKeywords.join(' · ')}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LIVE TESTER (WITH EXPLAINABILITY & TOP 3 CANDIDATES) */}
      {!loading && activeTab === 'tester' && (
        <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="text-sm font-extrabold text-[#121619] dark:text-slate-100 flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#0E7C5B] dark:text-emerald-400" />
              <span>المختبر الحي للنموذج السيادي (مع تفسير الثقة والمرشحين)</span>
            </h3>
            <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
              اختبر استجابة النموذج المحلي وشاهد نسبة الثقة والكلمات المطابقة وأعلى 3 قواعد مرشحة لكل سؤال.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {QUICK_TEST_PROMPTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setTestDomain(sample.domain);
                  setTestPrompt(sample.prompt);
                  void runLiveTestPrompt(sample.prompt, sample.domain);
                }}
                className="px-3 py-1.5 rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-950 hover:border-[#0E7C5B] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-[11px] font-bold text-[#121619] dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                {sample.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleRunTest} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="sov-test-domain"
                  className="block text-xs font-bold text-[#374151] dark:text-slate-300"
                >
                  نطاق الاختبار
                </label>
                <select
                  id="sov-test-domain"
                  value={testDomain}
                  onChange={(e) => setTestDomain(e.target.value as AiInterfaceDomain | 'all')}
                  className="w-full min-h-[44px] px-3 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100 font-semibold"
                >
                  <option value="all">جميع الواجهات (مطابقة شاملة)</option>
                  <option value="storefront">{DOMAIN_ARABIC_LABELS.storefront}</option>
                  <option value="merchant_catalog">{DOMAIN_ARABIC_LABELS.merchant_catalog}</option>
                  <option value="craftsman_services">{DOMAIN_ARABIC_LABELS.craftsman_services}</option>
                  <option value="business_erp">{DOMAIN_ARABIC_LABELS.business_erp}</option>
                  <option value="media_studio">{DOMAIN_ARABIC_LABELS.media_studio}</option>
                  <option value="admin_ops">{DOMAIN_ARABIC_LABELS.admin_ops}</option>
                </select>
              </div>

              <div className="space-y-1.5 md:col-span-3">
                <label
                  htmlFor="sov-test-prompt"
                  className="block text-xs font-bold text-[#374151] dark:text-slate-300"
                >
                  نص الاستعلام أو الطلب التجريبي
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="sov-test-prompt"
                    type="text"
                    value={testPrompt}
                    onChange={(e) => setTestPrompt(e.target.value)}
                    placeholder="مثال: كيف أحجز موعد في مستشفى قريب مني أو كم رسوم نشر الوظيفة؟"
                    className="flex-1 min-h-[44px] px-4 py-2 text-xs border border-[#D1CEC5] dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-[#121619] dark:text-slate-100 focus:border-[#0E7C5B] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={testing || !testPrompt.trim()}
                    className="px-6 min-h-[44px] bg-[#0E7C5B] text-white rounded-xl text-xs font-bold hover:bg-[#095C43] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {testing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                    <span>اختبار فوري</span>
                  </button>
                </div>
              </div>
            </div>
          </form>

          {testResponse && (
            <div className="p-4 sm:p-5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/25 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0E7C5B] dark:text-emerald-400 shrink-0" />
                  <span>رد النموذج السيادي (محلي)</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tabular-nums">
                  {typeof testResponse.confidencePercent === 'number' && (
                    <span
                      className={`px-2.5 py-1 rounded-lg ${
                        testResponse.confidencePercent >= 65
                          ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200'
                          : testResponse.confidencePercent >= 40
                            ? 'bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200'
                            : 'bg-rose-100 dark:bg-rose-900/60 text-rose-900 dark:text-rose-200'
                      }`}
                    >
                      الثقة: {testResponse.confidencePercent}%
                    </span>
                  )}
                  {testResponse.matchedRule && (
                    <span className="text-[#0E7C5B] dark:text-emerald-300">
                      {DOMAIN_ARABIC_LABELS[testResponse.matchedRule.domain] ||
                        testResponse.matchedRule.domain}{' '}
                      · درجة {testResponse.matchedRule.score}
                    </span>
                  )}
                </div>
              </div>

              {testResponse.generatedTitle && (
                <div className="text-xs font-extrabold text-[#121619] dark:text-slate-100">
                  {testResponse.generatedTitle}
                </div>
              )}

              <p className="text-xs text-[#121619] dark:text-slate-100 bg-white dark:bg-slate-900 p-3.5 rounded-xl whitespace-pre-wrap leading-relaxed">
                {testResponse.reply}
              </p>

              {(testResponse.matchedRule?.matchedKeywords?.length ||
                testResponse.matchedRule?.matchedTerms?.length) ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#374151] dark:text-slate-300">
                  {testResponse.matchedRule.matchedKeywords &&
                    testResponse.matchedRule.matchedKeywords.length > 0 && (
                      <span>
                        <strong className="text-[#0E7C5B] dark:text-emerald-400">
                          كلمات مفتاحية مطابقة:
                        </strong>{' '}
                        {testResponse.matchedRule.matchedKeywords.join(' · ')}
                      </span>
                    )}
                  {testResponse.matchedRule.matchedTerms &&
                    testResponse.matchedRule.matchedTerms.length > 0 && (
                      <span>
                        <strong className="text-[#0E7C5B] dark:text-emerald-400">
                          مصطلحات متطابقة:
                        </strong>{' '}
                        {testResponse.matchedRule.matchedTerms.join(' · ')}
                      </span>
                    )}
                </div>
              ) : null}

              {testResponse.topCandidates && testResponse.topCandidates.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-emerald-200/70 dark:border-emerald-900/70">
                  <div className="text-xs font-bold text-[#374151] dark:text-slate-300">
                    أعلى {testResponse.topCandidates.length} قواعد مرشحة للمطابقة:
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead>
                        <tr className="border-b border-emerald-200/70 dark:border-emerald-900/60 text-[#6B7280] dark:text-slate-400">
                          <th className="py-1.5 pl-3 font-bold">القاعدة</th>
                          <th className="py-1.5 px-2 font-bold">النطاق</th>
                          <th className="py-1.5 px-2 font-bold whitespace-nowrap">الدرجة</th>
                          <th className="py-1.5 pr-2 font-bold whitespace-nowrap">الثقة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-200/50 dark:divide-emerald-900/40">
                        {testResponse.topCandidates.map((cand, idx) => (
                          <tr key={`${cand.id}-${idx}`} className="text-[#121619] dark:text-slate-200">
                            <td className="py-2 pl-3 font-semibold">{cand.title}</td>
                            <td className="py-2 px-2 text-[#6B7280] dark:text-slate-400 whitespace-nowrap">
                              {DOMAIN_ARABIC_LABELS[cand.domain] || cand.domain}
                            </td>
                            <td className="py-2 px-2 tabular-nums whitespace-nowrap">
                              {cand.score}
                            </td>
                            <td className="py-2 pr-2 font-bold text-[#0E7C5B] dark:text-emerald-400 tabular-nums whitespace-nowrap">
                              {cand.confidencePercent}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {testResponse.matches && testResponse.matches.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-emerald-200/70 dark:border-emerald-900/70">
                  <div className="text-xs font-bold text-[#374151] dark:text-slate-300">
                    نتائج الدليل المطابقة:
                  </div>
                  <div className="divide-y divide-[#E2DFD7] dark:divide-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
                    {testResponse.matches.map((item, i) => (
                      <div key={i} className="p-3 text-xs flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-[#121619] dark:text-slate-100">
                            {item.title}
                          </div>
                          <div className="text-[#6B7280] dark:text-slate-400">{item.subtitle}</div>
                        </div>
                        {item.price !== undefined && item.price > 0 && (
                          <div className="text-[#0E7C5B] dark:text-emerald-400 font-black tabular-nums whitespace-nowrap shrink-0">
                            {item.price.toLocaleString('ar-YE')} ر.ي
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: BENCHMARK ACCURACY EVALUATION */}
      {!loading && activeTab === 'evaluation' && (
        <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-[#121619] dark:text-slate-100 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#0E7C5B] dark:text-emerald-400" />
                <span>الاختبار المعياري لدقة النموذج السيادي</span>
              </h3>
              <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
                يشغّل مجموعة اختبارات عربية حقيقية تغطي الصحة والوظائف والخرائط والعملات وكنز أعمال وكنز لايف ويقيس الدقة وزمن الاستجابة الفعلي.
              </p>
            </div>
            <button
              type="button"
              data-testid="sovereign-run-eval-btn"
              disabled={evaluating}
              onClick={() => void handleRunEvaluation()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#095C43] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {evaluating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              <span>تشغيل الاختبار المعياري الآن</span>
            </button>
          </div>

          {!evalSummary ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-[#D1CEC5] dark:border-slate-700 rounded-xl">
              <BarChart3 className="w-7 h-7 text-[#6B7280] dark:text-slate-500 mx-auto" />
              <p className="text-xs font-bold text-[#374151] dark:text-slate-300">
                لم يتم تشغيل قياس الدقة في هذه الجلسة بعد.
              </p>
              <p className="text-[11px] text-[#6B7280] dark:text-slate-400">
                اضغط «تشغيل الاختبار المعياري الآن» لحساب النتائج الفعلية من قاعدة البيانات الحية.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-xl border border-[#E2DFD7] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-950">
                  <div className="text-[11px] font-bold text-[#6B7280] dark:text-slate-400">
                    نسبة النجاح
                  </div>
                  <div className="text-2xl font-black text-[#0E7C5B] dark:text-emerald-400 tabular-nums mt-1">
                    {evalSummary.passRatePercent}%
                  </div>
                </div>
                <div className="p-4 rounded-xl border border-[#E2DFD7] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-950">
                  <div className="text-[11px] font-bold text-[#6B7280] dark:text-slate-400">
                    الحالات الناجحة
                  </div>
                  <div className="text-2xl font-black text-[#121619] dark:text-slate-100 tabular-nums mt-1">
                    {evalSummary.passedCases} / {evalSummary.totalCases}
                  </div>
                </div>
                <div className="p-4 rounded-xl border border-[#E2DFD7] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-950">
                  <div className="text-[11px] font-bold text-[#6B7280] dark:text-slate-400">
                    متوسط الثقة
                  </div>
                  <div className="text-2xl font-black text-[#121619] dark:text-slate-100 tabular-nums mt-1">
                    {evalSummary.avgConfidencePercent}%
                  </div>
                </div>
                <div className="p-4 rounded-xl border border-[#E2DFD7] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-950">
                  <div className="text-[11px] font-bold text-[#6B7280] dark:text-slate-400">
                    متوسط الزمن
                  </div>
                  <div className="text-2xl font-black text-[#121619] dark:text-slate-100 tabular-nums mt-1">
                    {evalSummary.avgLatencyMs} ms
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto border border-[#E2DFD7] dark:border-slate-800 rounded-xl">
                <table className="w-full text-right text-xs min-w-[640px]">
                  <thead className="bg-[#FAF9F6] dark:bg-slate-950 border-b border-[#E2DFD7] dark:border-slate-800 text-[#6B7280] dark:text-slate-400">
                    <tr>
                      <th className="py-2.5 px-3 font-bold">الحالة</th>
                      <th className="py-2.5 px-3 font-bold">الاستعلام الاختباري</th>
                      <th className="py-2.5 px-3 font-bold">النطاق</th>
                      <th className="py-2.5 px-3 font-bold whitespace-nowrap">الثقة</th>
                      <th className="py-2.5 px-3 font-bold whitespace-nowrap">الزمن</th>
                      <th className="py-2.5 px-3 font-bold">ملاحظات المطابقة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2DFD7] dark:divide-slate-800">
                    {evalSummary.results.map((r) => (
                      <tr key={r.id} className="bg-white dark:bg-slate-900">
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {r.passed ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold text-[11px]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              ناجح
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 font-bold text-[11px]">
                              <XCircle className="w-3.5 h-3.5" />
                              يحتاج تدريب
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#121619] dark:text-slate-100">
                          {r.labelAr}
                          <div className="text-[11px] font-normal text-[#6B7280] dark:text-slate-400">
                            {r.prompt}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-[#4B5563] dark:text-slate-300 whitespace-nowrap">
                          {DOMAIN_ARABIC_LABELS[r.domain] || r.domain}
                        </td>
                        <td className="py-2.5 px-3 font-bold tabular-nums whitespace-nowrap text-[#0E7C5B] dark:text-emerald-400">
                          {r.confidencePercent}%
                        </td>
                        <td className="py-2.5 px-3 tabular-nums whitespace-nowrap text-[#4B5563] dark:text-slate-400">
                          {r.latencyMs} ms
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-[#4B5563] dark:text-slate-400">
                          {r.missingKeywords.length > 0 ? (
                            <span className="text-rose-700 dark:text-rose-300">
                              ناقص: {r.missingKeywords.join('، ')}
                            </span>
                          ) : (
                            <span>
                              {r.matchedRuleId ? `قاعدة: ${r.matchedRuleId}` : 'إجابة محرك مباشر'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: KNOWLEDGE GAPS QUEUE */}
      {!loading && activeTab === 'gaps' && (
        <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-[#121619] dark:text-slate-100 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>فجوات المعرفة وبلاغات كنز لايف ({gaps.length})</span>
              </h3>
              <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
                أسئلة منخفضة الثقة أو ردود أبلغ المستخدمون أنها تحتاج تحسيناً (يتم استبعاد أرقام الهواتف وأكواد التتبع الخاصة تلقائياً).
              </p>
            </div>
            <button
              type="button"
              disabled={gapsLoading}
              onClick={() => void loadGaps()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-[#374151] dark:text-slate-200 hover:bg-[#FAF9F6] dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${gapsLoading ? 'animate-spin' : ''}`} />
              <span>تحديث القائمة</span>
            </button>
          </div>

          {gapsLoading && gaps.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6B7280] dark:text-slate-400">
              جارٍ تحميل الفجوات...
            </div>
          ) : gaps.length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-[#D1CEC5] dark:border-slate-700 rounded-xl">
              <CheckCircle2 className="w-7 h-7 text-[#0E7C5B] dark:text-emerald-400 mx-auto" />
              <p className="text-xs font-bold text-[#121619] dark:text-slate-200">
                لا توجد فجوات معرفة مفتوحة حالياً.
              </p>
              <p className="text-[11px] text-[#6B7280] dark:text-slate-400">
                ستظهر هنا أي استعلامات منخفضة الثقة أو بلاغات يرسلها المستخدمون من كنز لايف.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E2DFD7] dark:divide-slate-800 border border-[#E2DFD7] dark:border-slate-800 rounded-xl overflow-hidden">
              {gaps.map((gap) => (
                <div
                  key={gap.id}
                  className="p-4 bg-[#FAF9F6] dark:bg-slate-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      <span
                        className={`px-2 py-0.5 rounded ${
                          gap.source === 'kanz_live'
                            ? 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300'
                            : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {GAP_SOURCE_LABELS[gap.source] || gap.source}
                      </span>
                      <span className="text-[#4B5563] dark:text-slate-400">
                        {DOMAIN_ARABIC_LABELS[gap.domain] || gap.domain}
                      </span>
                      <span className="text-[#4B5563] dark:text-slate-400 tabular-nums">
                        تكرر {gap.occurrences}×
                      </span>
                      {typeof gap.confidencePercent === 'number' && (
                        <span className="text-[#6B7280] dark:text-slate-400 tabular-nums">
                          ثقة {gap.confidencePercent}%
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-[#121619] dark:text-slate-100">
                      {gap.query}
                    </div>
                    {gap.lastReplyPreview && (
                      <p className="text-[11px] text-[#6B7280] dark:text-slate-400 line-clamp-2">
                        آخر رد: {gap.lastReplyPreview}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleConvertGapToRule(gap)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0E7C5B] text-white text-[11px] font-bold hover:bg-[#095C43] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <ArrowUpLeft className="w-3.5 h-3.5" />
                      <span>تحويل لقاعدة تدريب</span>
                    </button>
                    <button
                      type="button"
                      disabled={dismissingGapId === gap.id}
                      onClick={() => void handleDismissGap(gap.id)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#D1CEC5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-[#374151] dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {dismissingGapId === gap.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      <span>تجاهل</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: INTERFACE LIBRARIES */}
      {!loading && activeTab === 'libraries' && (
        <div className="bg-white dark:bg-slate-900 border border-[#E2DFD7] dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="text-sm font-extrabold text-[#121619] dark:text-slate-100 flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#0E7C5B] dark:text-emerald-400" />
              <span>مكتبات الذكاء الاصطناعي المنفصلة للواجهات ({INTERFACE_AI_LIBRARIES.length})</span>
            </h3>
            <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
              كل مكتبة برمجية موجهة بالكامل للنموذج السيادي المحلي المجاني مع ربطها بالقواعد التدريبية المخصصة.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {INTERFACE_AI_LIBRARIES.map((lib) => (
              <div
                key={lib.domain}
                className="p-4 rounded-xl border border-[#E2DFD7] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-950 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-extrabold text-[#121619] dark:text-slate-100">
                      {lib.arabicTitle}
                    </h4>
                    <p className="text-[11px] text-[#6B7280] dark:text-slate-400 mt-0.5 leading-relaxed">
                      {lib.arabicDescription}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] dark:bg-emerald-950/70 text-[#065F46] dark:text-emerald-300 text-[10px] font-bold shrink-0 tabular-nums whitespace-nowrap">
                    {domainCounts[lib.domain] || 0} قاعدة + عام
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-2.5 gap-y-1 pt-1 text-[11px] text-[#374151] dark:text-slate-300">
                  {lib.capabilities.map((cap, i) => (
                    <span key={i} className="font-semibold">
                      • {cap}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
