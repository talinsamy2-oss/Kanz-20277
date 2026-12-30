import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Database,
  Loader2,
  Monitor,
  Plus,
  RefreshCw,
  RotateCcw,
  Sliders,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  Zap,
} from 'lucide-react';
import { ExpressiveMascot } from '../common/ExpressiveMascot';
import {
  ALL_CHARACTER_SECTIONS,
  ANCHOR_PRESETS,
  DEFAULT_HELPER_CHARACTERS_CONFIG,
  MASCOT_LABELS_AR,
  SECTION_LABELS_AR,
  type HelperCharactersAdminConfig,
  type HelperKnowledgeRule,
  type HelperMotionStyle,
  type HelperRenderMode,
  type HelperResponseStyle,
  type HelperSpeechLang,
  type SectionCharacterOverride,
} from '../../utils/helperCharactersConfig';
import {
  ALL_EXPRESSIVE_MASCOT_IDS,
  SECTION_CHARACTER_PROFILES,
  type CharacterSectionKey,
  type ExpressiveMascotId,
} from '../../utils/sectionCharacters';
import {
  createKnowledgeRule,
  deleteKnowledgeRule,
  fetchAdminKnowledgeRules,
  fetchHelperCharacterAnalytics,
  syncHelperCharacterConfigToSql,
  updateKnowledgeRule,
  type HelperCharacterAnalytics,
} from '../../services/helperCharacterApi';

export interface HelperCharactersAdminTabProps {
  config: HelperCharactersAdminConfig;
  onChange: (next: HelperCharactersAdminConfig) => void;
  onPreviewVoice?: (text: string) => void;
}

type AdminSubTab = 'settings' | 'sections' | 'rules' | 'analytics';

const EVENT_KIND_LABELS_AR: Record<string, string> = {
  voice_command: 'أمر صوتي',
  instant_rule: 'رد فوري من القواعد',
  ai_reply: 'رد ذكي',
  proactive_tip: 'مبادرة تلقائية',
  section_greet: 'ترحيب بواجهة',
  order_alert: 'تنبيه طلب حي',
  pause_toggle: 'إيقاف/تشغيل',
  error: 'تعذر تنفيذ',
};

const ACTION_KIND_OPTIONS = [
  { id: 'reply_only', labelAr: 'رد صوتي فقط' },
  { id: 'navigate_section', labelAr: 'الانتقال إلى واجهة' },
  { id: 'open_cart', labelAr: 'فتح سلة المشتريات' },
  { id: 'pause_voice', labelAr: 'إيقاف الصوت مؤقتاً' },
] as const;

export const HelperCharactersAdminTab: React.FC<HelperCharactersAdminTabProps> = ({
  config,
  onChange,
  onPreviewVoice,
}) => {
  const [subTab, setSubTab] = useState<AdminSubTab>('settings');
  const [previewMobile, setPreviewMobile] = useState(false);
  const [syncingSql, setSyncingSql] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');

  // Rules CRUD state
  const [rules, setRules] = useState<HelperKnowledgeRule[]>([]);
  const [rulesLoading, setRulesLoading] = useState(false);
  const [rulesSqlBacked, setRulesSqlBacked] = useState(true);
  const [rulesError, setRulesError] = useState('');
  const [newRuleSection, setNewRuleSection] = useState<CharacterSectionKey | 'all'>('all');
  const [newRuleTrigger, setNewRuleTrigger] = useState('');
  const [newRuleReply, setNewRuleReply] = useState('');
  const [newRuleAction, setNewRuleAction] = useState('reply_only');
  const [newRuleTarget, setNewRuleTarget] = useState<CharacterSectionKey>('storefront');
  const [newRulePriority, setNewRulePriority] = useState(20);
  const [creatingRule, setCreatingRule] = useState(false);

  // Analytics state
  const [analytics, setAnalytics] = useState<HelperCharacterAnalytics | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  const patchGlobal = (patch: Partial<HelperCharactersAdminConfig>) => {
    const next: HelperCharactersAdminConfig = { ...config, ...patch };
    if (patch.anchorPreset) {
      next.defaultSide = patch.anchorPreset.endsWith('right') ? 'right' : 'left';
    }
    onChange(next);
  };

  const patchSection = (
    section: CharacterSectionKey,
    patch: Partial<SectionCharacterOverride>
  ) => {
    const existing = config.sectionOverrides?.[section] || {};
    onChange({
      ...config,
      sectionOverrides: {
        ...(config.sectionOverrides || {}),
        [section]: {
          ...existing,
          ...patch,
        },
      },
    });
  };

  const resetSection = (section: CharacterSectionKey) => {
    const nextOverrides = { ...(config.sectionOverrides || {}) };
    delete nextOverrides[section];
    onChange({
      ...config,
      sectionOverrides: nextOverrides,
    });
  };

  const handleSyncToSql = async () => {
    setSyncingSql(true);
    setSyncNotice('');
    const res = await syncHelperCharacterConfigToSql(config);
    setSyncingSql(false);
    if (res.ok) {
      setSyncNotice(`تمت مزامنة ${res.syncedProfiles ?? 17} واجهة في قاعدة البيانات بنجاح.`);
    } else {
      setSyncNotice(res.error || 'تعذرت المزامنة مع قاعدة البيانات.');
    }
  };

  const loadRules = useCallback(async () => {
    setRulesLoading(true);
    setRulesError('');
    const res = await fetchAdminKnowledgeRules();
    setRulesLoading(false);
    setRulesSqlBacked(res.sqlBacked);
    if (res.ok) {
      setRules(res.rules);
    } else if (res.error) {
      setRulesError(res.error);
    }
  }, []);

  const loadAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    const data = await fetchHelperCharacterAnalytics();
    setAnalyticsLoading(false);
    if (data) setAnalytics(data);
  }, []);

  useEffect(() => {
    if (subTab === 'rules') void loadRules();
    if (subTab === 'analytics') void loadAnalytics();
  }, [subTab, loadRules, loadAnalytics]);

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newRuleTrigger.trim().length < 2 || newRuleReply.trim().length < 2) {
      setRulesError('أدخل عبارة التفعيل والرد الصوتي أولاً.');
      return;
    }
    setCreatingRule(true);
    setRulesError('');
    const res = await createKnowledgeRule({
      sectionKey: newRuleSection,
      triggerPhrase: newRuleTrigger.trim(),
      replyAr: newRuleReply.trim(),
      actionKind: newRuleAction,
      targetSection: newRuleAction === 'navigate_section' ? newRuleTarget : null,
      priority: newRulePriority,
      enabled: true,
    });
    setCreatingRule(false);
    if (!res.ok) {
      setRulesError(res.error || 'تعذر إضافة القاعدة.');
      return;
    }
    setNewRuleTrigger('');
    setNewRuleReply('');
    await loadRules();
  };

  const handleToggleRule = async (rule: HelperKnowledgeRule) => {
    const res = await updateKnowledgeRule(rule.id, { enabled: !rule.enabled });
    if (res.ok && res.rule) {
      setRules((prev) => prev.map((r) => (r.id === rule.id ? res.rule! : r)));
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    const res = await deleteKnowledgeRule(ruleId);
    if (res.ok) {
      setRules((prev) => prev.filter((r) => r.id !== ruleId));
    }
  };

  // Compute live preview coordinates inside mini viewport
  const previewScale = previewMobile ? 0.42 : 0.48;
  const previewSize = Math.round(
    (previewMobile ? config.mobileCharacterSizePx : config.characterSizePx) * previewScale
  );
  const previewRight = config.anchorPreset.endsWith('right');
  const previewStyle: React.CSSProperties = {
    opacity: config.opacity,
    ...(previewRight
      ? { right: `${Math.round(config.offsetXPx * 0.4)}px` }
      : { left: `${Math.round(config.offsetXPx * 0.4)}px` }),
    ...(config.anchorPreset.startsWith('top-')
      ? { top: `${Math.max(10, Math.round(config.defaultBottomPx * 0.35))}px` }
      : config.anchorPreset.startsWith('mid-')
      ? { top: '50%', transform: 'translateY(-50%)' }
      : { bottom: `${Math.max(10, Math.round(config.defaultBottomPx * 0.35))}px` }),
  };

  return (
    <div
      dir="rtl"
      data-testid="helper-characters-admin-tab"
      className="kanz-panel-elevated p-4 sm:p-5 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#ECE9E1]">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="kanz-chip kanz-chip-ai">شخصيات 3D تسويقية</span>
            <span className="kanz-chip kanz-chip-live">صوت حي</span>
            <span className="kanz-chip kanz-chip-muted">قواعد فورية</span>
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-[#121619] flex items-center gap-2 font-display">
            <Sparkles className="w-4 h-4 text-[#0E7C5B]" />
            <span>مركز التحكم الشامل بالشخصيات المساعدة 3D</span>
          </h3>
          <p className="text-xs text-[#4B5563] leading-relaxed">
            تحكم كامل بالحجم والموضع والمظهر والمزاج والحركة والتفاعل الصوتي المستمر وقواعد الرد الفوري وإحصائيات قاعدة البيانات — لكل واجهات المنصة دون إيقاف أي مسار حالي.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSyncToSql()}
            disabled={syncingSql}
            data-testid="helper-char-sync-sql-btn"
            className="h-9 px-3.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {syncingSql ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Database className="w-3.5 h-3.5" />
            )}
            <span>مزامنة قاعدة البيانات</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onChange({ ...DEFAULT_HELPER_CHARACTERS_CONFIG, sectionOverrides: {} })
            }
            className="h-9 px-3 rounded-xl border border-[#CFC8BA] bg-[#FAF9F6] hover:bg-white text-xs font-bold text-[#121619] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>الافتراضي</span>
          </button>
        </div>
      </div>

      {syncNotice && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#0E7C5B]/25 text-xs font-bold text-[#0E7C5B]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{syncNotice}</span>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#ECE9E1] pb-3">
        {(
          [
            { id: 'settings', label: 'الإعدادات والمظهر', icon: Sliders },
            {
              id: 'sections',
              label: `شخصيات الواجهات (${ALL_CHARACTER_SECTIONS.length})`,
              icon: Users,
            },
            { id: 'rules', label: 'قواعد الرد الفوري', icon: BookOpen },
            { id: 'analytics', label: 'الإحصائيات والسجل', icon: BarChart3 },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            data-testid={`helper-subtab-${id}`}
            onClick={() => setSubTab(id)}
            className={`h-9 px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
              subTab === id
                ? 'bg-[#121619] border-[#121619] text-white'
                : 'bg-[#FAF9F6] border-[#DFDDD4] text-[#4B5563] hover:text-[#121619] hover:border-[#0E7C5B]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Sub-tab 1: Settings, Size, Position, Visuals & Live Preview */}
      {subTab === 'settings' && (
        <div className="space-y-5">
          {/* Live Interactive Mini-Viewport Preview + Position/Size Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-3 p-4 rounded-2xl bg-[#F8FAF8] border border-[#DCE5DF] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs sm:text-sm font-extrabold text-[#121619]">
                  الحجم والموضع والمظهر البصري
                </h4>
                <div className="flex items-center gap-2 text-[11px] font-bold">
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.showOnDesktop}
                      onChange={(e) => patchGlobal({ showOnDesktop: e.target.checked })}
                      className="w-3.5 h-3.5 accent-[#0E7C5B]"
                    />
                    <Monitor className="w-3.5 h-3.5 text-[#0E7C5B]" />
                    <span>مكتب</span>
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.showOnMobile}
                      onChange={(e) => patchGlobal({ showOnMobile: e.target.checked })}
                      className="w-3.5 h-3.5 accent-[#0E7C5B]"
                    />
                    <Smartphone className="w-3.5 h-3.5 text-[#0E7C5B]" />
                    <span>جوال</span>
                  </label>
                </div>
              </div>

              {/* 6 Anchor Presets */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-[#4B5563]">
                  نقطة الارتكاز الافتراضية على الشاشة
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {ANCHOR_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`helper-anchor-${preset.id}`}
                      onClick={() => patchGlobal({ anchorPreset: preset.id })}
                      className={`h-8 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                        config.anchorPreset === preset.id
                          ? 'bg-[#0E7C5B] border-[#0E7C5B] text-white'
                          : 'bg-white border-[#D1CEC5] text-[#121619] hover:border-[#0E7C5B]'
                      }`}
                    >
                      {preset.labelAr}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs font-bold text-[#121619]">
                  <div className="flex justify-between">
                    <span>حجم سطح المكتب</span>
                    <span className="font-mono-num text-[#0E7C5B]">{config.characterSizePx}px</span>
                  </div>
                  <input
                    type="range"
                    min={72}
                    max={128}
                    step={2}
                    value={config.characterSizePx}
                    onChange={(e) => patchGlobal({ characterSizePx: Number(e.target.value) })}
                    className="w-full accent-[#0E7C5B]"
                  />
                </label>

                <label className="space-y-1 text-xs font-bold text-[#121619]">
                  <div className="flex justify-between">
                    <span>حجم شاشة الجوال</span>
                    <span className="font-mono-num text-[#0E7C5B]">
                      {config.mobileCharacterSizePx}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={64}
                    max={112}
                    step={2}
                    value={config.mobileCharacterSizePx}
                    onChange={(e) =>
                      patchGlobal({ mobileCharacterSizePx: Number(e.target.value) })
                    }
                    className="w-full accent-[#0E7C5B]"
                  />
                </label>

                <label className="space-y-1 text-xs font-bold text-[#121619]">
                  <div className="flex justify-between">
                    <span>المسافة العمودية (أعلى/أسفل)</span>
                    <span className="font-mono-num text-[#0E7C5B]">{config.defaultBottomPx}px</span>
                  </div>
                  <input
                    type="range"
                    min={16}
                    max={180}
                    step={4}
                    value={config.defaultBottomPx}
                    onChange={(e) => patchGlobal({ defaultBottomPx: Number(e.target.value) })}
                    className="w-full accent-[#0E7C5B]"
                  />
                </label>

                <label className="space-y-1 text-xs font-bold text-[#121619]">
                  <div className="flex justify-between">
                    <span>المسافة الأفقية عن الحافة</span>
                    <span className="font-mono-num text-[#0E7C5B]">{config.offsetXPx}px</span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={160}
                    step={4}
                    value={config.offsetXPx}
                    onChange={(e) => patchGlobal({ offsetXPx: Number(e.target.value) })}
                    className="w-full accent-[#0E7C5B]"
                  />
                </label>

                <label className="space-y-1 text-xs font-bold text-[#121619]">
                  <div className="flex justify-between">
                    <span>الشفافية (الوضوح)</span>
                    <span className="font-mono-num text-[#0E7C5B]">
                      {Math.round(config.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1}
                    step={0.05}
                    value={config.opacity}
                    onChange={(e) => patchGlobal({ opacity: Number(e.target.value) })}
                    className="w-full accent-[#0E7C5B]"
                  />
                </label>

                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-[#DCE5DF]">
                  <span className="text-xs font-bold text-[#121619]">لون الحلقة الموحد</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={config.accentColorOverride || '#0E7C5B'}
                      onChange={(e) =>
                        patchGlobal({ accentColorOverride: e.target.value.toUpperCase() })
                      }
                      className="w-8 h-7 rounded cursor-pointer border border-[#D1CEC5]"
                    />
                    {config.accentColorOverride && (
                      <button
                        type="button"
                        onClick={() => patchGlobal({ accentColorOverride: undefined })}
                        className="text-[10px] font-bold text-[#4B5563] hover:text-[#121619] underline cursor-pointer"
                      >
                        تلقائي
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Style & Performance Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="space-y-1 text-xs font-bold text-[#121619]">
                  <span>نمط الحركة</span>
                  <select
                    value={config.motionStyle}
                    onChange={(e) =>
                      patchGlobal({ motionStyle: e.target.value as HelperMotionStyle })
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-xs font-semibold"
                  >
                    <option value="calm">هادئ ومتزن</option>
                    <option value="lively">تفاعلي نشط</option>
                    <option value="minimal">ثابت وخفيف</option>
                  </select>
                </label>

                <label className="space-y-1 text-xs font-bold text-[#121619]">
                  <span>محرك العرض (الأداء)</span>
                  <select
                    value={config.renderMode}
                    onChange={(e) =>
                      patchGlobal({ renderMode: e.target.value as HelperRenderMode })
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-xs font-semibold"
                  >
                    <option value="auto_3d">مجسم 3D تلقائي (أفضل جودة)</option>
                    <option value="css_lite">وضع خفيف فائق السرعة</option>
                  </select>
                </label>
              </div>
            </div>

            {/* Mini Live Preview Box */}
            <div className="lg:col-span-2 p-4 rounded-2xl bg-[#121619] text-white space-y-3 flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-[#34D399]" />
                  <span>معاينة الموضع المباشرة</span>
                </span>
                <div className="inline-flex rounded-lg overflow-hidden border border-white/15">
                  <button
                    type="button"
                    onClick={() => setPreviewMobile(false)}
                    className={`px-2 py-1 text-[10px] font-bold cursor-pointer ${
                      !previewMobile ? 'bg-[#0E7C5B] text-white' : 'bg-white/5 text-white/70'
                    }`}
                  >
                    مكتب
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMobile(true)}
                    className={`px-2 py-1 text-[10px] font-bold cursor-pointer ${
                      previewMobile ? 'bg-[#0E7C5B] text-white' : 'bg-white/5 text-white/70'
                    }`}
                  >
                    جوال
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-[200px] flex items-center justify-center">
                <div
                  className={`relative bg-[#F7F6F2] rounded-2xl border-2 border-white/20 overflow-hidden transition-all duration-200 ${
                    previewMobile ? 'w-[148px] h-[230px]' : 'w-full h-[210px]'
                  }`}
                >
                  {/* Mock page skeleton lines */}
                  <div className="h-5 bg-[#0E7C5B]/90 w-full" />
                  <div className="p-2.5 space-y-1.5 opacity-40">
                    <div className="h-2.5 bg-[#121619]/25 rounded w-3/4" />
                    <div className="h-2 bg-[#121619]/15 rounded w-1/2" />
                    <div className="grid grid-cols-2 gap-1.5 pt-2">
                      <div className="h-10 bg-[#121619]/10 rounded-lg" />
                      <div className="h-10 bg-[#121619]/10 rounded-lg" />
                    </div>
                  </div>

                  {/* Positioned Character Preview */}
                  {config.enabled && (previewMobile ? config.showOnMobile : config.showOnDesktop) && (
                    <div
                      style={{
                        ...previewStyle,
                        width: previewSize + 8,
                        height: previewSize + 8,
                      }}
                      className="absolute flex items-center justify-center transition-all duration-200"
                    >
                      {config.showHaloRing && (
                        <span
                          aria-hidden="true"
                          style={{
                            borderColor: config.accentColorOverride || '#0E7C5B',
                            boxShadow: `0 0 12px ${config.accentColorOverride || '#0E7C5B'}80`,
                          }}
                          className="absolute inset-0 rounded-full border-2 bg-white/90"
                        />
                      )}
                      <ExpressiveMascot
                        id={SECTION_CHARACTER_PROFILES.storefront.mascotId}
                        size="xs"
                        motion={config.motionStyle === 'minimal' ? 'none' : 'float'}
                        className="relative z-10 scale-90"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="text-[11px] text-white/75 flex items-center justify-between">
                <span>
                  الزاوية: {ANCHOR_PRESETS.find((a) => a.id === config.anchorPreset)?.labelAr}
                </span>
                <span className="font-mono-num">
                  {previewMobile ? config.mobileCharacterSizePx : config.characterSizePx}px ·{' '}
                  {Math.round(config.opacity * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* Voice & Interaction Timing */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7]">
            <label className="space-y-1 text-xs font-bold text-[#121619]">
              <div className="flex justify-between">
                <span>سرعة الصوت</span>
                <span className="font-mono-num text-[#0E7C5B]">{config.speechSpeed.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.35}
                step={0.05}
                value={config.speechSpeed}
                onChange={(e) => patchGlobal({ speechSpeed: Number(e.target.value) })}
                className="w-full accent-[#0E7C5B]"
              />
            </label>

            <label className="space-y-1 text-xs font-bold text-[#121619]">
              <div className="flex justify-between">
                <span>نبرة الصوت</span>
                <span className="font-mono-num text-[#0E7C5B]">{config.speechPitch.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.25}
                step={0.05}
                value={config.speechPitch}
                onChange={(e) => patchGlobal({ speechPitch: Number(e.target.value) })}
                className="w-full accent-[#0E7C5B]"
              />
            </label>

            <label className="space-y-1 text-xs font-bold text-[#121619]">
              <div className="flex justify-between">
                <span>مهلة المبادرة</span>
                <span className="font-mono-num text-[#0E7C5B]">{config.idleTimeoutSeconds}ث</span>
              </div>
              <input
                type="range"
                min={12}
                max={120}
                step={2}
                value={config.idleTimeoutSeconds}
                onChange={(e) => patchGlobal({ idleTimeoutSeconds: Number(e.target.value) })}
                className="w-full accent-[#0E7C5B]"
              />
            </label>

            <label className="space-y-1 text-xs font-bold text-[#121619]">
              <div className="flex justify-between">
                <span>التهدئة بين الردود</span>
                <span className="font-mono-num text-[#0E7C5B]">{config.reactionCooldownSec}ث</span>
              </div>
              <input
                type="range"
                min={5}
                max={120}
                step={5}
                value={config.reactionCooldownSec}
                onChange={(e) => patchGlobal({ reactionCooldownSec: Number(e.target.value) })}
                className="w-full accent-[#0E7C5B]"
              />
            </label>

            <label className="space-y-1 text-xs font-bold text-[#121619]">
              <span>اللهجة / اللغة</span>
              <select
                value={config.speechLang}
                onChange={(e) => patchGlobal({ speechLang: e.target.value as HelperSpeechLang })}
                className="w-full h-8 px-2 rounded-lg border border-[#D1CEC5] bg-white text-xs font-semibold"
              >
                <option value="ar-YE">العربية (اليمن)</option>
                <option value="ar-SA">العربية (الخليج)</option>
                <option value="ar">العربية الفصحى</option>
              </select>
            </label>
          </div>

          {/* Global Switches */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {[
              { key: 'enabled' as const, label: 'تفعيل الشخصيات للجميع', desc: 'إظهار الشخصية العائمة 3D' },
              { key: 'autoStartVoice' as const, label: 'تشغيل صوتي تلقائي', desc: 'يبدأ عند أول تفاعل للمستخدم' },
              { key: 'continuousListening' as const, label: 'استماع متواصل بلا توقف', desc: 'يستمر حتى يوقفه المستخدم' },
              { key: 'greetOnSectionChange' as const, label: 'ترحيب عند تغيير الواجهة', desc: 'يتفاعل عند التنقل بين الأقسام' },
              { key: 'allowVoiceCommands' as const, label: 'تنفيذ الأوامر الصوتية', desc: 'بحث وتنقل وقبول طلبات' },
              { key: 'allowUserDrag' as const, label: 'السماح بسحب الشخصية', desc: 'نقل الشخصية لأي مكان وحفظه' },
              { key: 'showHaloRing' as const, label: 'هالة التوهج التفاعلية', desc: 'حلقة مضيئة حول الشخصية' },
              { key: 'reactToOrderDeltas' as const, label: 'تنبيهات الطلبات الحية', desc: 'نطق فوري عند وصول طلب جديد' },
              { key: 'reactToClicks' as const, label: 'التفاعل مع النقرات', desc: 'السلة والحفظ والتأكيد' },
              { key: 'reactToSearch' as const, label: 'التفاعل مع البحث', desc: 'مرافقة المستخدم أثناء البحث' },
              { key: 'reactToScroll' as const, label: 'التفاعل مع التمرير', desc: 'مساعدة صوتية عند التصفح العميق' },
              { key: 'reactToIdle' as const, label: 'مبادرة عند التوقف', desc: 'سؤال المستخدم إذا احتاج مساعدة' },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-start justify-between gap-2 p-3 rounded-xl bg-[#F7F6F2] border border-[#E2DFD7] cursor-pointer hover:border-[#0E7C5B]/50 transition-colors"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-extrabold text-[#121619]">{item.label}</div>
                  <div className="text-[11px] text-[#4B5563] leading-snug">{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={config[item.key]}
                  onChange={(e) => patchGlobal({ [item.key]: e.target.checked })}
                  className="mt-0.5 w-4 h-4 accent-[#0E7C5B] shrink-0 cursor-pointer"
                />
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-[#F8FAF8] border border-[#DCE5DF]">
            <span className="text-xs font-extrabold text-[#121619]">أسلوب الردود الصوتية:</span>
            {(
              [
                ['concise', 'مختصر وسريع (موصى به)'],
                ['balanced', 'متوازن'],
                ['friendly', 'ودود وتفصيلي'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => patchGlobal({ responseStyle: val as HelperResponseStyle })}
                className={`h-8 px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                  config.responseStyle === val
                    ? 'bg-[#0E7C5B] border-[#0E7C5B] text-white'
                    : 'bg-white border-[#D1CEC5] text-[#121619]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Sub-tab 2: Per-Interface Character Profiles (all 17 screens) */}
      {subTab === 'sections' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {ALL_CHARACTER_SECTIONS.map((sec) => {
              const base = SECTION_CHARACTER_PROFILES[sec];
              const ov = config.sectionOverrides?.[sec] || {};
              const isEnabled = ov.enabled !== false;
              const effectiveMascot: ExpressiveMascotId = ov.mascotId || base.mascotId;
              const effectiveName = ov.nameAr ?? base.nameAr;
              const effectiveRole = ov.roleAr ?? base.roleAr;
              const effectiveGreeting = ov.greetingAr ?? base.greetingAr;
              const effectiveAccent = ov.accentHex ?? base.accentHex;
              const hasOverride = Object.keys(ov).length > 0;

              return (
                <div
                  key={sec}
                  data-testid={`helper-char-card-${sec}`}
                  className={`p-3.5 rounded-xl border space-y-2.5 transition-colors ${
                    isEnabled
                      ? 'bg-[#FAF9F6] border-[#DFDDD4]'
                      : 'bg-[#F3F4F6] border-[#D1D5DB] opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ExpressiveMascot id={effectiveMascot} size="xs" motion="none" />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#121619] truncate">
                          {SECTION_LABELS_AR[sec]}
                        </div>
                        <div
                          style={{ color: effectiveAccent }}
                          className="text-[11px] font-semibold truncate"
                        >
                          {effectiveRole}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {hasOverride && (
                        <button
                          type="button"
                          onClick={() => resetSection(sec)}
                          title="استعادة افتراضي هذه الواجهة"
                          className="p-1.5 rounded-lg border border-[#D1CEC5] bg-white hover:bg-[#F3F4F6] text-[#4B5563] cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#121619] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isEnabled}
                          onChange={(e) => patchSection(sec, { enabled: e.target.checked })}
                          className="w-4 h-4 accent-[#0E7C5B] cursor-pointer"
                        />
                        <span>{isEnabled ? 'مفعّل' : 'مخفي'}</span>
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={effectiveName}
                      onChange={(e) => patchSection(sec, { nameAr: e.target.value })}
                      placeholder="اسم الشخصية"
                      aria-label={`اسم الشخصية لواجهة ${SECTION_LABELS_AR[sec]}`}
                      className="h-9 px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-xs font-semibold text-[#121619]"
                    />
                    <select
                      value={effectiveMascot}
                      onChange={(e) =>
                        patchSection(sec, { mascotId: e.target.value as ExpressiveMascotId })
                      }
                      aria-label={`اختيار مجسم ثلاثي الأبعاد لواجهة ${SECTION_LABELS_AR[sec]}`}
                      className="h-9 px-2 rounded-lg border border-[#D1CEC5] bg-white text-xs font-semibold text-[#121619]"
                    >
                      {ALL_EXPRESSIVE_MASCOT_IDS.map((mId) => (
                        <option key={mId} value={mId}>
                          {MASCOT_LABELS_AR[mId]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={effectiveRole}
                      onChange={(e) => patchSection(sec, { roleAr: e.target.value })}
                      placeholder="المسمى الوظيفي للشخصية"
                      className="sm:col-span-2 h-8 px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-[11px] text-[#121619]"
                    />
                    <label className="h-8 px-2 rounded-lg border border-[#D1CEC5] bg-white flex items-center justify-between text-[11px] font-bold text-[#4B5563]">
                      <span>اللون</span>
                      <input
                        type="color"
                        value={effectiveAccent}
                        onChange={(e) =>
                          patchSection(sec, { accentHex: e.target.value.toUpperCase() })
                        }
                        className="w-6 h-5 rounded cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={effectiveGreeting}
                      onChange={(e) => patchSection(sec, { greetingAr: e.target.value })}
                      placeholder="الترحيب الصوتي عند دخول هذه الواجهة"
                      aria-label={`ترحيب واجهة ${SECTION_LABELS_AR[sec]}`}
                      className="flex-1 min-w-0 h-9 px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-[11px] text-[#121619]"
                    />
                    {onPreviewVoice && (
                      <button
                        type="button"
                        onClick={() => onPreviewVoice(effectiveGreeting)}
                        title="استمع للترحيب"
                        aria-label={`استمع لترحيب ${SECTION_LABELS_AR[sec]}`}
                        className="h-9 px-2.5 rounded-lg bg-[#ECFDF5] border border-[#0E7C5B]/30 text-[#0E7C5B] hover:bg-[#D1FAE5] inline-flex items-center gap-1 text-[11px] font-bold shrink-0 cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>معاينة</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-tab 3: Instant Zero-Latency Knowledge Rules CRUD */}
      {subTab === 'rules' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <h4 className="text-xs sm:text-sm font-extrabold text-[#121619] flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-[#D4A843]" />
                <span>قواعد الرد الفوري (استجابة فورية بدون انتظار)</span>
              </h4>
              <p className="text-[11px] text-[#4B5563]">
                تُخزن في قاعدة البيانات وتُفحص قبل أي طلب شبكي للرد الصوتي المباشر وتنفيذ التنقل الفوري.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadRules()}
              className="h-8 px-3 rounded-lg border border-[#D1CEC5] bg-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${rulesLoading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
          </div>

          {!rulesSqlBacked && (
            <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
              قاعدة البيانات السحابية غير متصلة حالياً — سيتم عرض القواعد بمجرد توفر الاتصال.
            </div>
          )}

          {rulesError && (
            <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
              {rulesError}
            </div>
          )}

          <form
            onSubmit={handleCreateRule}
            className="p-3.5 rounded-xl bg-[#F8FAF8] border border-[#DCE5DF] space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={newRuleSection}
                onChange={(e) =>
                  setNewRuleSection(e.target.value as CharacterSectionKey | 'all')
                }
                className="h-9 px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-xs font-semibold"
              >
                <option value="all">جميع الواجهات</option>
                {ALL_CHARACTER_SECTIONS.map((s) => (
                  <option key={s} value={s}>
                    {SECTION_LABELS_AR[s]}
                  </option>
                ))}
              </select>

              <select
                value={newRuleAction}
                onChange={(e) => setNewRuleAction(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-xs font-semibold"
              >
                {ACTION_KIND_OPTIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.labelAr}
                  </option>
                ))}
              </select>

              {newRuleAction === 'navigate_section' ? (
                <select
                  value={newRuleTarget}
                  onChange={(e) => setNewRuleTarget(e.target.value as CharacterSectionKey)}
                  className="h-9 px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-xs font-semibold"
                >
                  {ALL_CHARACTER_SECTIONS.map((s) => (
                    <option key={s} value={s}>
                      الذهاب إلى: {SECTION_LABELS_AR[s]}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={newRulePriority}
                  onChange={(e) => setNewRulePriority(Number(e.target.value) || 10)}
                  placeholder="الأولوية (1-100)"
                  className="h-9 px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-xs font-semibold"
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={newRuleTrigger}
                onChange={(e) => setNewRuleTrigger(e.target.value)}
                placeholder="عبارات التفعيل مفصولة بفاصلة (مثال: سعر التوصيل، رسوم الشحن)"
                className="h-9 px-3 rounded-lg border border-[#D1CEC5] bg-white text-xs font-semibold"
              />
              <input
                type="text"
                value={newRuleReply}
                onChange={(e) => setNewRuleReply(e.target.value)}
                placeholder="الرد الصوتي المباشر والسريع..."
                className="h-9 px-3 rounded-lg border border-[#D1CEC5] bg-white text-xs font-semibold"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingRule}
                data-testid="helper-add-rule-btn"
                className="h-9 px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {creatingRule ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>إضافة قاعدة فورية</span>
              </button>
            </div>
          </form>

          {rulesLoading ? (
            <div className="py-8 text-center text-xs text-[#4B5563]">جارٍ تحميل القواعد...</div>
          ) : rules.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#4B5563] border border-dashed border-[#D1CEC5] rounded-xl">
              لا توجد قواعد رد فوري مضافة بعد. أضف أول قاعدة بالأعلى لاستجابة فورية بالصوت.
            </div>
          ) : (
            <div className="space-y-2">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className="p-3 rounded-xl bg-[#FAF9F6] border border-[#DFDDD4] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-[#121619]">
                      <span className="truncate">{rule.triggerPhrase}</span>
                      <span className="text-[10px] font-bold text-[#0E7C5B]">
                        {rule.sectionKey === 'all'
                          ? 'جميع الواجهات'
                          : SECTION_LABELS_AR[rule.sectionKey]}
                      </span>
                      <span className="text-[10px] text-[#6B7280] font-mono-num">
                        أولوية {rule.priority} · استُخدمت {rule.hitCount || 0} مرة
                      </span>
                    </div>
                    <div className="text-[11px] text-[#4B5563]">{rule.replyAr}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={() => void handleToggleRule(rule)}
                        className="w-4 h-4 accent-[#0E7C5B]"
                      />
                      <span>{rule.enabled ? 'مفعّلة' : 'موقفة'}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleDeleteRule(rule.id)}
                      aria-label="حذف القاعدة"
                      className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 4: Live Analytics & Event Log */}
      {subTab === 'analytics' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs sm:text-sm font-extrabold text-[#121619]">
              إحصائيات الأداء والتفاعل الصوتي الحية
            </h4>
            <button
              type="button"
              onClick={() => void loadAnalytics()}
              className="h-8 px-3 rounded-lg border border-[#D1CEC5] bg-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${analyticsLoading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
          </div>

          {analyticsLoading && !analytics ? (
            <div className="py-10 text-center text-xs text-[#4B5563]">جارٍ تحميل الإحصائيات...</div>
          ) : !analytics ? (
            <div className="py-10 text-center text-xs text-[#4B5563] border border-dashed border-[#D1CEC5] rounded-xl">
              تعذر تحميل الإحصائيات حالياً.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: 'إجمالي التفاعلات', value: analytics.totalEvents.toLocaleString('ar-YE') },
                  { label: 'خلال آخر 24 ساعة', value: analytics.last24hEvents.toLocaleString('ar-YE') },
                  { label: 'نسبة النجاح', value: `${analytics.successRate}%` },
                  { label: 'متوسط سرعة الرد', value: `${analytics.avgLatencyMs}ms` },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7]"
                  >
                    <div className="text-[11px] font-bold text-[#4B5563]">{stat.label}</div>
                    <div className="text-lg font-extrabold text-[#121619] font-mono-num mt-1">
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] space-y-2">
                  <div className="text-xs font-extrabold text-[#121619]">أكثر الواجهات تفاعلاً</div>
                  {analytics.topSections.length === 0 ? (
                    <div className="text-[11px] text-[#6B7280]">لا توجد بيانات كافية بعد.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {analytics.topSections.map((s) => (
                        <div
                          key={s.sectionKey}
                          className="flex items-center justify-between text-xs border-b border-[#ECE9E1] pb-1 last:border-0"
                        >
                          <span className="font-semibold text-[#121619]">
                            {SECTION_LABELS_AR[s.sectionKey as CharacterSectionKey] || s.sectionKey}
                          </span>
                          <span className="font-mono-num font-bold text-[#0E7C5B]">{s.count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] space-y-2">
                  <div className="text-xs font-extrabold text-[#121619]">أكثر القواعد الفورية استخداماً</div>
                  {analytics.topRules.length === 0 ? (
                    <div className="text-[11px] text-[#6B7280]">لم تُستخدم قواعد فورية بعد.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {analytics.topRules.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between text-xs border-b border-[#ECE9E1] pb-1 last:border-0"
                        >
                          <span className="font-semibold text-[#121619] truncate">
                            {r.triggerPhrase}
                          </span>
                          <span className="font-mono-num font-bold text-[#0E7C5B]">
                            {r.hitCount}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] space-y-2">
                <div className="text-xs font-extrabold text-[#121619]">آخر التفاعلات المسجلة</div>
                {analytics.recentEvents.length === 0 ? (
                  <div className="text-[11px] text-[#6B7280]">لا توجد تفاعلات مسجلة بعد.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px] text-right">
                      <thead>
                        <tr className="text-[#4B5563] border-b border-[#E2DFD7]">
                          <th className="py-1.5 px-2 font-bold">النوع</th>
                          <th className="py-1.5 px-2 font-bold">الواجهة</th>
                          <th className="py-1.5 px-2 font-bold">النص / الإجراء</th>
                          <th className="py-1.5 px-2 font-bold">السرعة</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analytics.recentEvents.map((ev) => (
                          <tr key={ev.id} className="border-b border-[#ECE9E1] last:border-0">
                            <td className="py-1.5 px-2 font-bold text-[#121619] whitespace-nowrap">
                              {EVENT_KIND_LABELS_AR[ev.eventKind] || ev.eventKind}
                            </td>
                            <td className="py-1.5 px-2 text-[#4B5563] whitespace-nowrap">
                              {SECTION_LABELS_AR[ev.sectionKey as CharacterSectionKey] ||
                                ev.sectionKey}
                            </td>
                            <td className="py-1.5 px-2 text-[#121619] truncate max-w-[240px]">
                              {ev.spokenText || ev.actionKind || '—'}
                            </td>
                            <td className="py-1.5 px-2 font-mono-num text-[#0E7C5B] whitespace-nowrap">
                              {ev.latencyMs !== null ? `${ev.latencyMs}ms` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
