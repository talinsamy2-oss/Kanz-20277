import React, { useState } from 'react';
import {
  BellRing,
  Check,
  Flame,
  Gift,
  Plus,
  Radio,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  KanzLiveCampaign,
  KanzLiveDailyMission,
  KanzLiveMissionTrackKind,
  KanzLiveProactiveAudience,
  KanzLiveProactiveConfig,
  PlatformSectionId,
} from '../../types/platform';
import {
  SEASONAL_CAMPAIGN_TEMPLATES,
  type SeasonalCampaignTemplate,
} from '../../utils/kanzLiveProactiveEngine';

interface KanzLiveProactiveAdminTabProps {
  config: KanzLiveProactiveConfig;
  onChange: (next: KanzLiveProactiveConfig) => void;
  onPreviewVoice?: (text: string) => void;
  governorates?: string[];
}

const DEFAULT_GOVERNORATES = [
  'صنعاء',
  'عدن',
  'تعز',
  'الحديدة',
  'إب',
  'حضرموت',
  'ذمار',
  'مأرب',
  'المكلا',
  'عمران',
  'صعدة',
  'لحج',
  'أبين',
  'شبوة',
  'حجة',
  'البيضاء',
];

const AUDIENCE_LABELS: Record<KanzLiveProactiveAudience, string> = {
  all: 'الجميع',
  customer: 'العملاء',
  merchant: 'التجار',
  driver: 'السائقين',
};

const SECTION_OPTIONS: { value: PlatformSectionId | 'all'; label: string }[] = [
  { value: 'all', label: 'كل الأقسام' },
  { value: 'storefront', label: 'المتاجر والمنتجات' },
  { value: 'haraj', label: 'بيع وشراء (الحراج)' },
  { value: 'real_estate', label: 'العقارات' },
  { value: 'transport', label: 'النقل والرحلات' },
  { value: 'healthcare', label: 'الرعاية الصحية' },
  { value: 'jobs', label: 'الوظائف' },
  { value: 'merchant', label: 'بوابة التاجر' },
  { value: 'driver', label: 'بوابة الكابتن' },
];

const TRACK_KIND_LABELS: Record<KanzLiveMissionTrackKind, string> = {
  visit_sections: 'تصفح أقسام المنصة',
  view_campaigns: 'استعراض العروض النشطة',
  share_offer: 'مشاركة عرض مع صديق',
  cart_action: 'إضافة منتج إلى السلة',
  complete_tour: 'إكمال الجولة السريعة',
  role_action: 'تنفيذ إجراء التاجر أو الكابتن',
};

export const KanzLiveProactiveAdminTab: React.FC<KanzLiveProactiveAdminTabProps> = ({
  config,
  onChange,
  onPreviewVoice,
  governorates = DEFAULT_GOVERNORATES,
}) => {
  const [campTitle, setCampTitle] = useState('');
  const [campMessage, setCampMessage] = useState('');
  const [campAudience, setCampAudience] = useState<KanzLiveProactiveAudience>('customer');
  const [campSection, setCampSection] = useState<PlatformSectionId | 'all'>('storefront');
  const [campGovernorate, setCampGovernorate] = useState('all');
  const [campCoupon, setCampCoupon] = useState('');
  const [campActionLabel, setCampActionLabel] = useState('تصفح العرض');
  const [campPriority, setCampPriority] = useState(7);

  const [missionTitle, setMissionTitle] = useState('');
  const [missionTip, setMissionTip] = useState('');
  const [missionAudience, setMissionAudience] =
    useState<KanzLiveProactiveAudience>('customer');
  const [missionTrack, setMissionTrack] =
    useState<KanzLiveMissionTrackKind>('visit_sections');
  const [missionTarget, setMissionTarget] = useState(2);
  const [missionPoints, setMissionPoints] = useState(20);
  const [feedback, setFeedback] = useState('');

  const flashNotice = (text: string) => {
    setFeedback(text);
    window.setTimeout(() => {
      setFeedback((curr) => (curr === text ? '' : curr));
    }, 3500);
  };

  const patchConfig = (patch: Partial<KanzLiveProactiveConfig>) => {
    onChange({ ...config, ...patch });
  };

  const handleLaunchTemplate = (tpl: SeasonalCampaignTemplate) => {
    const newId = `${tpl.id}-${Date.now().toString(36)}`;
    const nextCampaign: KanzLiveCampaign = {
      ...tpl.campaign,
      id: newId,
      active: true,
    };
    patchConfig({ campaigns: [nextCampaign, ...config.campaigns] });
    flashNotice(`تمت إضافة حملة «${tpl.label}» وتفعيلها — اضغط حفظ الإعدادات لاعتمادها.`);
  };

  const handleAddCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    const title = campTitle.trim();
    const yemeniMessage = campMessage.trim();
    if (!title || !yemeniMessage) return;

    const newCampaign: KanzLiveCampaign = {
      id: `camp-${Date.now().toString(36)}`,
      title,
      yemeniMessage,
      audience: campAudience,
      targetSection: campSection,
      governorate: campGovernorate,
      couponCode: campCoupon.trim() ? campCoupon.trim().toUpperCase() : undefined,
      actionLabel: campActionLabel.trim() || 'افتح العرض',
      priority: Math.max(1, Math.min(10, Math.round(campPriority))),
      active: true,
    };

    patchConfig({ campaigns: [newCampaign, ...config.campaigns] });
    setCampTitle('');
    setCampMessage('');
    setCampCoupon('');
    setCampActionLabel('تصفح العرض');
    setCampPriority(7);
    flashNotice(`تمت إضافة الحملة «${title}». لا تنس حفظ الإعدادات.`);
  };

  const handleToggleCampaign = (id: string) => {
    patchConfig({
      campaigns: config.campaigns.map((c) =>
        c.id === id ? { ...c, active: !c.active } : c
      ),
    });
  };

  const handleDeleteCampaign = (id: string) => {
    patchConfig({
      campaigns: config.campaigns.filter((c) => c.id !== id),
    });
  };

  const handleAddMission = (e: React.FormEvent) => {
    e.preventDefault();
    const title = missionTitle.trim();
    const yemeniTip = missionTip.trim();
    if (!title || !yemeniTip) return;

    const newMission: KanzLiveDailyMission = {
      id: `mission-${Date.now().toString(36)}`,
      title,
      yemeniTip,
      audience: missionAudience,
      trackKind: missionTrack,
      targetCount: Math.max(1, Math.min(20, Math.round(missionTarget))),
      rewardPoints: Math.max(5, Math.min(500, Math.round(missionPoints))),
      active: true,
    };

    patchConfig({ missions: [newMission, ...config.missions] });
    setMissionTitle('');
    setMissionTip('');
    setMissionTarget(2);
    setMissionPoints(20);
    flashNotice(`تمت إضافة التحدي «${title}».`);
  };

  const handleToggleMission = (id: string) => {
    patchConfig({
      missions: config.missions.map((m) =>
        m.id === id ? { ...m, active: !m.active } : m
      ),
    });
  };

  const handleDeleteMission = (id: string) => {
    patchConfig({
      missions: config.missions.filter((m) => m.id !== id),
    });
  };

  const activeCampaignsCount = config.campaigns.filter((c) => c.active).length;
  const activeMissionsCount = config.missions.filter((m) => m.active).length;

  return (
    <div className="space-y-6" dir="rtl" data-testid="proactive-admin-tab">
      {feedback && (
        <div className="p-3 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl text-xs font-bold text-[#065F46] flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* 1. Core Pacing & Calm Pulse Settings */}
      <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#ECE9E1]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#0E7C5B] flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#121619]">
                التحكم بالنبضة الذكية الهادئة والوتيرة الزمنية
              </h3>
              <p className="text-xs text-[#4B5563]">
                تعمل محلياً بسرعة بدون نوافذ مفاجئة — يمكنك تحديد الفاصل الزمني والحد اليومي لحماية راحة المستخدم.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 px-3.5 min-h-[42px] bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-extrabold text-[#121619] cursor-pointer">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => patchConfig({ enabled: e.target.checked })}
              data-testid="proactive-master-toggle"
              className="w-4 h-4 accent-[#0E7C5B]"
            />
            <span>{config.enabled ? 'المرافقة الاستباقية مفعّلة' : 'المرافقة الاستباقية متوقفة'}</span>
          </label>
        </div>

        {/* Summary metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
            <div className="text-[#4B5563] font-semibold">الحملات النشطة</div>
            <div className="text-lg font-black text-[#0E7C5B] tabular-nums mt-0.5">
              {activeCampaignsCount} / {config.campaigns.length}
            </div>
          </div>
          <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
            <div className="text-[#4B5563] font-semibold">التحديات اليومية</div>
            <div className="text-lg font-black text-[#121619] tabular-nums mt-0.5">
              {activeMissionsCount} / {config.missions.length}
            </div>
          </div>
          <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
            <div className="text-[#4B5563] font-semibold">الفاصل بين النبضات</div>
            <div className="text-lg font-black text-[#121619] tabular-nums mt-0.5">
              {config.cooldownSeconds} ث
            </div>
          </div>
          <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
            <div className="text-[#4B5563] font-semibold">السقف اليومي للظهور</div>
            <div className="text-lg font-black text-[#121619] tabular-nums mt-0.5">
              {config.maxDailyPulses} نبضات
            </div>
          </div>
        </div>

        {/* Numeric Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="proactive-initial-delay"
              className="block text-xs font-bold text-[#121619]"
            >
              التأخير قبل أول نبضة (4–60 ثانية)
            </label>
            <input
              id="proactive-initial-delay"
              type="number"
              min={4}
              max={60}
              value={config.initialDelaySeconds}
              onChange={(e) =>
                patchConfig({
                  initialDelaySeconds: Math.max(4, Math.min(60, Number(e.target.value) || 4)),
                })
              }
              className="w-full min-h-[42px] px-3 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-bold tabular-nums text-[#121619]"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="proactive-cooldown"
              className="block text-xs font-bold text-[#121619]"
            >
              التبريد بين النبضات (15–600 ثانية)
            </label>
            <input
              id="proactive-cooldown"
              type="number"
              min={15}
              max={600}
              value={config.cooldownSeconds}
              onChange={(e) =>
                patchConfig({
                  cooldownSeconds: Math.max(15, Math.min(600, Number(e.target.value) || 15)),
                })
              }
              className="w-full min-h-[42px] px-3 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-bold tabular-nums text-[#121619]"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="proactive-max-daily"
              className="block text-xs font-bold text-[#121619]"
            >
              الحد اليومي لكل مستخدم (1–30)
            </label>
            <input
              id="proactive-max-daily"
              type="number"
              min={1}
              max={30}
              value={config.maxDailyPulses}
              onChange={(e) =>
                patchConfig({
                  maxDailyPulses: Math.max(1, Math.min(30, Number(e.target.value) || 1)),
                })
              }
              className="w-full min-h-[42px] px-3 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-bold tabular-nums text-[#121619]"
            />
          </div>
        </div>

        {/* Feature Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-[#ECE9E1]">
          {(
            [
              {
                key: 'enableCartNudge',
                title: 'تذكير السلة الذكي',
                desc: 'ينبّه العميل بلطف إذا بقيت أصناف في مسودة السلة.',
              },
              {
                key: 'enableDealRadar',
                title: 'رادار عروض المحافظة',
                desc: 'يرفع أولوية الحملات المطابقة لمحافظة المستخدم.',
              },
              {
                key: 'enableRoleCoaching',
                title: 'مرافقة التجار والسائقين',
                desc: 'نصائح ربحية لحظية لتحسين الطلبات وسقف العهدة.',
              },
              {
                key: 'enableDailyMissions',
                title: 'التحديات اليومية والنقاط',
                desc: 'تحديات خفيفة وسلسلة التزام يومية تزيد التفاعل.',
              },
              {
                key: 'enableGuidedTour',
                title: 'الجولة الإرشادية السريعة',
                desc: '3 خطوات صوتية ونصية مختصرة مخصصة لكل دور.',
              },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex items-start gap-2.5 p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl cursor-pointer hover:border-[#0E7C5B] transition-colors"
            >
              <input
                type="checkbox"
                checked={config[item.key]}
                onChange={(e) => patchConfig({ [item.key]: e.target.checked })}
                className="w-4 h-4 mt-0.5 accent-[#0E7C5B] shrink-0"
              />
              <span className="min-w-0">
                <span className="block text-xs font-extrabold text-[#121619]">
                  {item.title}
                </span>
                <span className="block text-[11px] text-[#4B5563] mt-0.5">
                  {item.desc}
                </span>
              </span>
            </label>
          ))}
        </div>
      </section>

      {/* 2. One-click Seasonal Yemeni Presets */}
      <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#0E7C5B]" />
          <h3 className="text-sm font-extrabold text-[#121619]">
            قوالب مواسم يمنية جاهزة للإطلاق الفوري
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {SEASONAL_CAMPAIGN_TEMPLATES.map((tpl) => (
            <div
              key={tpl.id}
              className="p-3.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#121619]">
                    {tpl.label}
                  </span>
                  <span className="text-[11px] font-bold text-[#0E7C5B]">
                    {AUDIENCE_LABELS[tpl.campaign.audience]}
                  </span>
                </div>
                <p className="text-[11px] text-[#4B5563]">{tpl.description}</p>
                <p className="text-[11px] text-[#121619] bg-white border border-[#E2DFD7] rounded-lg px-2.5 py-1.5">
                  «{tpl.campaign.yemeniMessage}»
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleLaunchTemplate(tpl)}
                  className="flex-1 min-h-[40px] px-3 bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold rounded-xl cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة وتفعيل</span>
                </button>
                {onPreviewVoice && (
                  <button
                    type="button"
                    onClick={() => onPreviewVoice(tpl.campaign.yemeniMessage)}
                    aria-label={`سماع صوت حملة ${tpl.label}`}
                    className="min-w-[40px] min-h-[40px] bg-white border border-[#D1CEC5] hover:border-[#0E7C5B] text-[#0E7C5B] rounded-xl inline-flex items-center justify-center cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Campaigns & Flash Offers Manager */}
      <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-[#ECE9E1]">
          <BellRing className="w-4 h-4 text-[#0E7C5B]" />
          <h3 className="text-sm font-extrabold text-[#121619]">
            حملات التسويق وعروض الفلاش ({config.campaigns.length})
          </h3>
        </div>

        <form onSubmit={handleAddCampaign} className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-3">
          <div className="text-xs font-extrabold text-[#121619]">إنشاء حملة جديدة</div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={campTitle}
              onChange={(e) => setCampTitle(e.target.value)}
              placeholder="عنوان الحملة (مثال: خصم المساء 15%)"
              className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              required
            />
            <select
              value={campAudience}
              onChange={(e) => setCampAudience(e.target.value as KanzLiveProactiveAudience)}
              className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
            >
              {Object.entries(AUDIENCE_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  الجمهور: {label}
                </option>
              ))}
            </select>
            <select
              value={campSection}
              onChange={(e) => setCampSection(e.target.value as PlatformSectionId | 'all')}
              className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
            >
              {SECTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  القسم: {opt.label}
                </option>
              ))}
            </select>
            <select
              value={campGovernorate}
              onChange={(e) => setCampGovernorate(e.target.value)}
              className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
            >
              <option value="all">المحافظة: كل اليمن</option>
              {governorates.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={campCoupon}
              onChange={(e) => setCampCoupon(e.target.value)}
              placeholder="كود الخصم (اختياري مثل KANZ15)"
              className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={campActionLabel}
                onChange={(e) => setCampActionLabel(e.target.value)}
                placeholder="نص الزر"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              />
              <input
                type="number"
                min={1}
                max={10}
                value={campPriority}
                onChange={(e) => setCampPriority(Number(e.target.value) || 5)}
                title="الأولوية من 1 إلى 10"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={campMessage}
              onChange={(e) => setCampMessage(e.target.value)}
              placeholder="نص الرسالة اليمنية المختصرة التي سيظهرها وينطقها كنز لايف..."
              className="flex-1 min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              required
            />
            <button
              type="submit"
              data-testid="add-campaign-btn"
              className="min-h-[42px] px-4 bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة الحملة</span>
            </button>
          </div>
        </form>

        <div className="divide-y divide-[#ECE9E1]">
          {config.campaigns.length === 0 ? (
            <p className="text-xs text-[#4B5563] py-4 text-center">
              لا توجد حملات مسجلة حالياً. يمكنك إطلاق أحد القوالب الجاهزة بالأعلى.
            </p>
          ) : (
            config.campaigns.map((camp) => (
              <div
                key={camp.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-xs font-extrabold text-[#121619]">
                      {camp.title}
                    </span>
                    <span className="text-[11px] font-bold text-[#4B5563]">
                      {AUDIENCE_LABELS[camp.audience]} ·{' '}
                      {camp.governorate === 'all' ? 'كل اليمن' : camp.governorate} · أولوية{' '}
                      <span className="tabular-nums">{camp.priority}</span>
                    </span>
                    {camp.couponCode && (
                      <span className="text-[11px] font-black text-[#0E7C5B] font-mono">
                        {camp.couponCode}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#4B5563] leading-relaxed">
                    «{camp.yemeniMessage}»
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleCampaign(camp.id)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                      camp.active
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                        : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#4B5563]'
                    }`}
                  >
                    {camp.active ? 'نشطة' : 'متوقفة'}
                  </button>
                  {onPreviewVoice && (
                    <button
                      type="button"
                      onClick={() => onPreviewVoice(camp.yemeniMessage)}
                      aria-label={`سماع ${camp.title}`}
                      className="min-w-[38px] min-h-[38px] bg-white border border-[#D1CEC5] hover:border-[#0E7C5B] text-[#0E7C5B] rounded-xl inline-flex items-center justify-center cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteCampaign(camp.id)}
                    aria-label={`حذف ${camp.title}`}
                    className="min-w-[38px] min-h-[38px] bg-white border border-red-200 hover:bg-red-50 text-red-700 rounded-xl inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* 4. Daily Missions Manager */}
      <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-[#ECE9E1]">
          <Flame className="w-4 h-4 text-[#0E7C5B]" />
          <h3 className="text-sm font-extrabold text-[#121619]">
            التحديات اليومية ونقاط الولاء ({config.missions.length})
          </h3>
        </div>

        <form onSubmit={handleAddMission} className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-3">
          <div className="text-xs font-extrabold text-[#121619]">إضافة تحدٍ يومي جديد</div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <input
              type="text"
              value={missionTitle}
              onChange={(e) => setMissionTitle(e.target.value)}
              placeholder="عنوان التحدي اليومي"
              className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              required
            />
            <select
              value={missionAudience}
              onChange={(e) => setMissionAudience(e.target.value as KanzLiveProactiveAudience)}
              className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
            >
              {Object.entries(AUDIENCE_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  الفئة: {label}
                </option>
              ))}
            </select>
            <select
              value={missionTrack}
              onChange={(e) => setMissionTrack(e.target.value as KanzLiveMissionTrackKind)}
              className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
            >
              {Object.entries(TRACK_KIND_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                max={20}
                value={missionTarget}
                onChange={(e) => setMissionTarget(Number(e.target.value) || 1)}
                title="الهدف المطلوب"
                placeholder="الهدف"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold tabular-nums"
              />
              <input
                type="number"
                min={5}
                max={500}
                value={missionPoints}
                onChange={(e) => setMissionPoints(Number(e.target.value) || 10)}
                title="نقاط المكافأة"
                placeholder="النقاط"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={missionTip}
              onChange={(e) => setMissionTip(e.target.value)}
              placeholder="نصيحة يمنية ودودة تشجع المستخدم على إكمال التحدي..."
              className="flex-1 min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              required
            />
            <button
              type="submit"
              data-testid="add-mission-btn"
              className="min-h-[42px] px-4 bg-[#121619] hover:bg-[#1E252A] text-[#D4A459] text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Gift className="w-4 h-4" />
              <span>إضافة التحدي</span>
            </button>
          </div>
        </form>

        <div className="divide-y divide-[#ECE9E1]">
          {config.missions.length === 0 ? (
            <p className="text-xs text-[#4B5563] py-4 text-center">
              لا توجد تحديات يومية حالياً.
            </p>
          ) : (
            config.missions.map((mission) => (
              <div
                key={mission.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-xs font-extrabold text-[#121619]">
                      {mission.title}
                    </span>
                    <span className="text-[11px] font-bold text-[#4B5563]">
                      {AUDIENCE_LABELS[mission.audience]} ·{' '}
                      {TRACK_KIND_LABELS[mission.trackKind]} · الهدف{' '}
                      <span className="tabular-nums">{mission.targetCount}</span>
                    </span>
                    <span className="text-[11px] font-black text-[#0E7C5B] tabular-nums">
                      +{mission.rewardPoints} نقطة
                    </span>
                  </div>
                  <p className="text-xs text-[#4B5563]">{mission.yemeniTip}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleMission(mission.id)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                      mission.active
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                        : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#4B5563]'
                    }`}
                  >
                    {mission.active ? 'نشط' : 'متوقف'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteMission(mission.id)}
                    aria-label={`حذف ${mission.title}`}
                    className="min-w-[38px] min-h-[38px] bg-white border border-red-200 hover:bg-red-50 text-red-700 rounded-xl inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
