import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BellRing,
  Check,
  Copy,
  Film,
  Flame,
  Gift,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Plus,
  Save,
  Sparkles,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AiAssistantSettings,
  CommissionConfig,
  InterfacePromoBanner,
  KanzLiveDailyMission,
  KanzLiveMissionTrackKind,
  KanzLiveProactiveAudience,
  PlatformCouponCode,
  PromoBannerPlacement,
  PromoBannerTargetSection,
  PromoBannerTone,
  PromoVideoReel,
  SiteContentConfig,
  StorefrontHeroSlide,
} from '../../types/platform';
import { mergeSiteContent, sanitizeSafeMediaUrl } from '../../utils/siteContentEngine';
import { mergeAiAssistantSettings } from '../../utils/kanzAiHelpers';
import { sanitizeProactiveConfig } from '../../utils/kanzLiveProactiveEngine';

type StudioTabId = 'slider' | 'coupons' | 'missions' | 'ads' | 'videos' | 'extras';

interface StorefrontMarketingStudioProps {
  config: CommissionConfig;
  onSaveConfig: (patch: Partial<CommissionConfig>) => Promise<void> | void;
  onPreviewStorefront?: () => void;
}

const TARGET_SECTION_OPTIONS: { value: PromoBannerTargetSection; label: string }[] = [
  { value: 'storefront', label: 'المتاجر والمنتجات' },
  { value: 'haraj', label: 'الحراج (بيع وشراء)' },
  { value: 'real_estate', label: 'العقارات' },
  { value: 'transport', label: 'النقل والرحلات' },
  { value: 'tracking', label: 'تتبع الطلبات' },
  { value: 'external', label: 'رابط خارجي' },
];

const PLACEMENT_OPTIONS: { value: PromoBannerPlacement; label: string }[] = [
  { value: 'storefront', label: 'السوق الرئيسي' },
  { value: 'all', label: 'كل الأقسام' },
  { value: 'haraj', label: 'الحراج' },
  { value: 'real_estate', label: 'العقارات' },
  { value: 'transport', label: 'النقل' },
  { value: 'auth', label: 'شاشة الدخول' },
];

const TONE_LABELS: Record<PromoBannerTone, string> = {
  emerald: 'زمردي رسمي',
  dark: 'داكن فاخر',
  amber: 'ذهبي دافئ',
};

const MISSION_TRACK_LABELS: Record<KanzLiveMissionTrackKind, string> = {
  visit_sections: 'تصفح أقسام المنصة',
  view_campaigns: 'مشاهدة العروض النشطة',
  share_offer: 'مشاركة عرض مع صديق',
  cart_action: 'إضافة منتج إلى السلة',
  complete_tour: 'إكمال الجولة السريعة',
  role_action: 'إجراء التاجر أو الكابتن',
};

const AUDIENCE_LABELS: Record<KanzLiveProactiveAudience, string> = {
  all: 'الجميع',
  customer: 'العملاء',
  merchant: 'التجار',
  driver: 'السائقين',
};

const BUILTIN_SLIDE_IMAGES = [
  { label: 'الواجهة الرئيسية', url: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg' },
  { label: 'عسل سدر يمني', url: '/src/assets/images/store_sidr_honey_1794956799738.jpg' },
  { label: 'بن ومشروبات', url: '/src/assets/images/store_mocha_coffee_1794956799801.jpg' },
  { label: 'عطور وهدايا', url: '/src/assets/images/cat_yemen_perfume_1797884523899.jpg' },
  { label: 'خدمات وصيانة', url: '/src/assets/images/store_tech_craft_1794956799799.jpg' },
];

function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('اختر ملف صورة صالحاً (PNG / JPG / WebP).'));
      return;
    }
    if (file.size > 900 * 1024) {
      reject(new Error('حجم الصورة يجب ألا يتجاوز 900 كيلوبايت لضمان سرعة التحميل.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('تعذرت قراءة ملف الصورة.'));
    reader.readAsDataURL(file);
  });
}

export const StorefrontMarketingStudio: React.FC<StorefrontMarketingStudioProps> = ({
  config,
  onSaveConfig,
  onPreviewStorefront,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTabId>('slider');
  const [siteDraft, setSiteDraft] = useState<SiteContentConfig>(() =>
    mergeSiteContent(config.siteContent)
  );
  const [aiDraft, setAiDraft] = useState<AiAssistantSettings>(() =>
    mergeAiAssistantSettings(config.aiAssistantSettings)
  );
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Slide form
  const [slideTitle, setSlideTitle] = useState('');
  const [slideSubtitle, setSlideSubtitle] = useState('');
  const [slideImageUrl, setSlideImageUrl] = useState(BUILTIN_SLIDE_IMAGES[0].url);
  const [slideCta, setSlideCta] = useState('استكشف الآن');
  const [slideTarget, setSlideTarget] = useState<PromoBannerTargetSection>('storefront');
  const [slideSearch, setSlideSearch] = useState('');

  // Coupon form
  const [couponCode, setCouponCode] = useState('');
  const [couponTitle, setCouponTitle] = useState('');
  const [couponType, setCouponType] = useState<'percent' | 'fixed'>('percent');
  const [couponValue, setCouponValue] = useState(10);
  const [couponMinOrder, setCouponMinOrder] = useState(2000);
  const [couponMaxDiscount, setCouponMaxDiscount] = useState(5000);
  const [couponMaxUses, setCouponMaxUses] = useState('');
  const [couponExpires, setCouponExpires] = useState('');
  const [couponAudience, setCouponAudience] = useState<'all' | 'customer' | 'merchant'>('all');

  // Mission form
  const [missionTitle, setMissionTitle] = useState('');
  const [missionTip, setMissionTip] = useState('');
  const [missionAudience, setMissionAudience] = useState<KanzLiveProactiveAudience>('customer');
  const [missionTrack, setMissionTrack] = useState<KanzLiveMissionTrackKind>('visit_sections');
  const [missionTarget, setMissionTarget] = useState(2);
  const [missionPoints, setMissionPoints] = useState(25);

  // Banner ad form
  const [adTitle, setAdTitle] = useState('');
  const [adSubtitle, setAdSubtitle] = useState('');
  const [adBadge, setAdBadge] = useState('إعلان مميز');
  const [adImage, setAdImage] = useState('');
  const [adCta, setAdCta] = useState('تصفح الآن');
  const [adTarget, setAdTarget] = useState<PromoBannerTargetSection>('storefront');
  const [adPlacement, setAdPlacement] = useState<PromoBannerPlacement>('storefront');
  const [adTone, setAdTone] = useState<PromoBannerTone>('emerald');
  const [adExpires, setAdExpires] = useState('');

  // Video reel form
  const [videoTitle, setVideoTitle] = useState('');
  const [videoDesc, setVideoDesc] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoThumb, setVideoThumb] = useState('');
  const [videoBadge, setVideoBadge] = useState('فيديو إعلاني');
  const [videoTarget, setVideoTarget] = useState<PromoBannerTargetSection>('storefront');

  useEffect(() => {
    setSiteDraft(mergeSiteContent(config.siteContent));
    setAiDraft(mergeAiAssistantSettings(config.aiAssistantSettings));
  }, [config.siteContent, config.aiAssistantSettings]);

  const proactiveConfig = useMemo(
    () => sanitizeProactiveConfig(aiDraft.proactiveConfig),
    [aiDraft.proactiveConfig]
  );

  const flashNotice = (msg: string) => {
    setErrorMsg('');
    setNotice(msg);
    window.setTimeout(() => setNotice((curr) => (curr === msg ? '' : curr)), 3500);
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setErrorMsg('');
    setNotice('');
    try {
      await onSaveConfig({
        siteContent: mergeSiteContent(siteDraft),
        aiAssistantSettings: {
          ...aiDraft,
          proactiveConfig: sanitizeProactiveConfig(aiDraft.proactiveConfig),
        },
      });
      flashNotice('تم حفظ إعدادات السلايدر والكوبونات والمهام والإعلانات والفيديوهات بنجاح.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ التغييرات حالياً.');
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (
    file: File | undefined,
    setter: (dataUrl: string) => void
  ) => {
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setter(dataUrl);
      flashNotice('تم تجهيز الصورة — اضغط حفظ جميع التغييرات لاعتمادها.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر رفع الصورة.');
    }
  };

  // --- Slider handlers ---
  const heroSlides = [...(siteDraft.heroSlides || [])].sort((a, b) => a.sortOrder - b.sortOrder);

  const addHeroSlide = (e: React.FormEvent) => {
    e.preventDefault();
    const title = slideTitle.trim();
    const imageUrl = sanitizeSafeMediaUrl(slideImageUrl, '');
    if (!title || !imageUrl) {
      setErrorMsg('أدخل عنوان الشريحة ورابط صورة صالحاً.');
      return;
    }
    const next: StorefrontHeroSlide = {
      id: `hero-${Date.now().toString(36)}`,
      title,
      subtitle: slideSubtitle.trim(),
      ctaLabel: slideCta.trim() || 'تصفح الآن',
      imageUrl,
      targetSection: slideTarget,
      ...(slideSearch.trim() ? { searchQuery: slideSearch.trim() } : {}),
      active: true,
      sortOrder: heroSlides.length + 1,
    };
    setSiteDraft((prev) => ({ ...prev, heroSlides: [...heroSlides, next] }));
    setSlideTitle('');
    setSlideSubtitle('');
    setSlideSearch('');
    flashNotice('تمت إضافة الشريحة إلى السلايدر.');
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= heroSlides.length) return;
    const copy = [...heroSlides];
    const tmp = copy[idx];
    copy[idx] = copy[swapIdx];
    copy[swapIdx] = tmp;
    const reindexed = copy.map((s, i) => ({ ...s, sortOrder: i + 1 }));
    setSiteDraft((prev) => ({ ...prev, heroSlides: reindexed }));
  };

  // --- Coupons handlers ---
  const coupons = siteDraft.coupons || [];
  const addCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponCode.trim().replace(/\s+/g, '').toUpperCase();
    if (!code) {
      setErrorMsg('أدخل رمز الكوبون أولاً.');
      return;
    }
    if (coupons.some((c) => c.code.toUpperCase() === code)) {
      setErrorMsg(`الكود ${code} موجود مسبقاً.`);
      return;
    }
    const next: PlatformCouponCode = {
      id: `coupon-${Date.now().toString(36)}`,
      code,
      title: couponTitle.trim() || `خصم ${code}`,
      discountType: couponType,
      discountValue: Math.max(1, Number(couponValue) || 10),
      ...(couponMinOrder > 0 ? { minOrderAmount: couponMinOrder } : {}),
      ...(couponMaxDiscount > 0 ? { maxDiscountAmount: couponMaxDiscount } : {}),
      ...(Number(couponMaxUses) > 0 ? { maxUses: Number(couponMaxUses) } : {}),
      ...(couponExpires ? { expiresAt: couponExpires } : {}),
      audience: couponAudience,
      active: true,
    };
    setSiteDraft((prev) => ({ ...prev, coupons: [next, ...coupons] }));
    setCouponCode('');
    setCouponTitle('');
    setCouponMaxUses('');
    setCouponExpires('');
    flashNotice(`تمت إضافة كود الخصم ${code}.`);
  };

  // --- Missions handlers (synced directly with Kanz Live) ---
  const missions = proactiveConfig.missions;
  const addMission = (e: React.FormEvent) => {
    e.preventDefault();
    if (!missionTitle.trim() || !missionTip.trim()) return;
    const next: KanzLiveDailyMission = {
      id: `mission-${Date.now().toString(36)}`,
      title: missionTitle.trim(),
      yemeniTip: missionTip.trim(),
      audience: missionAudience,
      trackKind: missionTrack,
      targetCount: Math.max(1, Math.min(20, Number(missionTarget) || 1)),
      rewardPoints: Math.max(5, Math.min(500, Number(missionPoints) || 15)),
      active: true,
    };
    setAiDraft((prev) => ({
      ...prev,
      proactiveConfig: {
        ...sanitizeProactiveConfig(prev.proactiveConfig),
        missions: [next, ...missions],
      },
    }));
    setMissionTitle('');
    setMissionTip('');
    flashNotice('تمت إضافة المهمة اليومية وربطها مباشرة بكنز لايف.');
  };

  // --- Ads / Promo Banners ---
  const banners = [...(siteDraft.promotionalBanners || [])].sort(
    (a, b) => a.sortOrder - b.sortOrder
  );
  const addBannerAd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adTitle.trim()) return;
    const next: InterfacePromoBanner = {
      id: `banner-${Date.now().toString(36)}`,
      title: adTitle.trim(),
      subtitle: adSubtitle.trim(),
      badgeText: adBadge.trim() || 'إعلان',
      imageUrl: sanitizeSafeMediaUrl(adImage, ''),
      ctaLabel: adCta.trim() || 'اكتشف الآن',
      targetSection: adTarget,
      placement: adPlacement,
      tone: adTone,
      ...(adExpires ? { expiresAt: adExpires } : {}),
      active: true,
      sortOrder: banners.length + 1,
    };
    setSiteDraft((prev) => ({ ...prev, promotionalBanners: [...banners, next] }));
    setAdTitle('');
    setAdSubtitle('');
    setAdImage('');
    setAdExpires('');
    flashNotice('تمت إضافة الإعلان الترويجي.');
  };

  // --- Videos ---
  const videos = [...(siteDraft.promoVideos || [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const addVideo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoTitle.trim() || !videoUrl.trim()) return;
    const next: PromoVideoReel = {
      id: `vid-${Date.now().toString(36)}`,
      title: videoTitle.trim(),
      ...(videoDesc.trim() ? { description: videoDesc.trim() } : {}),
      videoUrl: videoUrl.trim(),
      ...(videoThumb.trim() ? { thumbnailUrl: sanitizeSafeMediaUrl(videoThumb, '') } : {}),
      ...(videoBadge.trim() ? { badgeText: videoBadge.trim() } : {}),
      targetSection: videoTarget,
      active: true,
      sortOrder: videos.length + 1,
    };
    setSiteDraft((prev) => ({ ...prev, promoVideos: [...videos, next] }));
    setVideoTitle('');
    setVideoDesc('');
    setVideoUrl('');
    setVideoThumb('');
    flashNotice('تمت إضافة الفيديو الإعلاني.');
  };

  const flashBanner = siteDraft.flashOfferBanner || {
    enabled: false,
    badgeText: 'عرض فلاش',
    title: 'خصم خاص لفترة محدودة',
    subtitle: '',
    couponCode: 'KANZ10',
    ctaLabel: 'تسوّق العرض',
    targetSection: 'storefront' as PromoBannerTargetSection,
    tone: 'amber' as PromoBannerTone,
  };

  return (
    <div className="space-y-5" dir="rtl" data-testid="storefront-marketing-studio">
      {/* Studio Header */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] text-[#0E7C5B] flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#121619]">
                استوديو السوق: السلايدر، الكوبونات، المهام، الإعلانات والفيديوهات
              </h2>
              <p className="text-xs text-[#4B5563]">
                تحكم مركزي كامل بكل ما يظهر للزوار والعملاء في الصفحة الرئيسية والسوق وكنز لايف.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onPreviewStorefront && (
              <button
                type="button"
                onClick={onPreviewStorefront}
                className="min-h-[42px] px-3.5 rounded-xl border border-[#D1CEC5] bg-[#F7F6F2] hover:bg-[#ECE9E1] text-[#121619] text-xs font-bold cursor-pointer"
              >
                معاينة السوق
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              data-testid="marketing-studio-save-btn"
              onClick={() => void handleSaveAll()}
              className="min-h-[42px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'جارٍ الحفظ...' : 'حفظ جميع التغييرات'}</span>
            </button>
          </div>
        </div>

        {/* Metrics Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
          <div className="p-2.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
            <div className="text-[#4B5563] font-semibold">شرائح السلايدر</div>
            <div className="text-base font-black text-[#0E7C5B] tabular-nums">
              {heroSlides.filter((s) => s.active).length} / {heroSlides.length}
            </div>
          </div>
          <div className="p-2.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
            <div className="text-[#4B5563] font-semibold">أكواد الخصم</div>
            <div className="text-base font-black text-[#121619] tabular-nums">
              {coupons.filter((c) => c.active).length} نشط
            </div>
          </div>
          <div className="p-2.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
            <div className="text-[#4B5563] font-semibold">المهام اليومية</div>
            <div className="text-base font-black text-[#121619] tabular-nums">
              {missions.filter((m) => m.active).length} نشطة
            </div>
          </div>
          <div className="p-2.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
            <div className="text-[#4B5563] font-semibold">البنرات الإعلانية</div>
            <div className="text-base font-black text-[#121619] tabular-nums">
              {banners.filter((b) => b.active).length} نشط
            </div>
          </div>
          <div className="p-2.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
            <div className="text-[#4B5563] font-semibold">الفيديوهات</div>
            <div className="text-base font-black text-[#121619] tabular-nums">
              {videos.filter((v) => v.active).length} نشط
            </div>
          </div>
        </div>

        {/* Status Alerts */}
        {notice && (
          <div className="p-3 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl text-xs font-bold text-[#065F46] flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-bold text-red-700">
            {errorMsg}
          </div>
        )}

        {/* Segmented Sub-tabs */}
        <div
          role="tablist"
          aria-label="أقسام استوديو السوق"
          className="flex flex-wrap gap-1.5 p-1 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl"
        >
          {(
            [
              { id: 'slider', label: 'سلايدر الرئيسية', Icon: ImageIcon },
              { id: 'coupons', label: 'أكواد الخصم', Icon: Tag },
              { id: 'missions', label: 'المهام والتحديات', Icon: Flame },
              { id: 'ads', label: 'الإعلانات والبنرات', Icon: Layers },
              { id: 'videos', label: 'الفيديوهات الإعلانية', Icon: Film },
              { id: 'extras', label: 'شريط التنبيه والفلاش', Icon: Sparkles },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`marketing-tab-${id}`}
                onClick={() => setActiveTab(id)}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0E7C5B] text-white shadow-xs'
                    : 'text-[#121619] hover:bg-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. HERO SLIDER */}
      {activeTab === 'slider' && (
        <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#ECE9E1]">
            <div>
              <h3 className="text-sm font-extrabold text-[#121619]">
                سلايدر الصور لصفحة السوق الرئيسية
              </h3>
              <p className="text-xs text-[#4B5563]">
                الشرائح النشطة تظهر مباشرة في أعلى السوق للزوار والمستخدمين المسجلين بنفس الترتيب.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#121619]">
              <span>مدة التبديل التلقائي (ثانية)</span>
              <input
                type="number"
                min={3}
                max={15}
                value={siteDraft.heroAutoplaySeconds ?? 6}
                onChange={(e) =>
                  setSiteDraft((prev) => ({
                    ...prev,
                    heroAutoplaySeconds: Math.max(3, Math.min(15, Number(e.target.value) || 6)),
                  }))
                }
                className="w-20 min-h-[38px] px-2.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg text-center tabular-nums font-bold"
              />
            </label>
          </div>

          <form
            onSubmit={addHeroSlide}
            className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-3"
          >
            <div className="text-xs font-extrabold text-[#121619]">إضافة شريحة جديدة</div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={slideTitle}
                onChange={(e) => setSlideTitle(e.target.value)}
                placeholder="عنوان الشريحة (مثال: موسم العسل السدر)"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
                required
              />
              <input
                type="text"
                value={slideCta}
                onChange={(e) => setSlideCta(e.target.value)}
                placeholder="نص الزر (مثال: استكشف الآن)"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              />
              <select
                value={slideTarget}
                onChange={(e) => setSlideTarget(e.target.value as PromoBannerTargetSection)}
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              >
                {TARGET_SECTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    الوجهة: {opt.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={slideSubtitle}
                onChange={(e) => setSlideSubtitle(e.target.value)}
                placeholder="وصف مختصر يظهر أسفل العنوان"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold md:col-span-2"
              />
              <input
                type="text"
                value={slideSearch}
                onChange={(e) => setSlideSearch(e.target.value)}
                placeholder="كلمة بحث عند الضغط (اختياري مثل: بن)"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={slideImageUrl}
                onChange={(e) => setSlideImageUrl(e.target.value)}
                placeholder="رابط الصورة (https:// أو /src/assets/...)"
                className="flex-1 min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-mono"
                required
              />
              <label className="min-h-[42px] px-3.5 bg-white border border-[#D1CEC5] hover:border-[#0E7C5B] rounded-xl text-xs font-bold text-[#121619] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                <Upload className="w-4 h-4 text-[#0E7C5B]" />
                <span>رفع صورة</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleImageUpload(e.target.files?.[0], setSlideImageUrl)}
                />
              </label>
              <button
                type="submit"
                data-testid="add-hero-slide-btn"
                className="min-h-[42px] px-4 bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة شريحة</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-bold text-[#4B5563]">صور جاهزة سريعة:</span>
              {BUILTIN_SLIDE_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setSlideImageUrl(img.url)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-[#D1CEC5] hover:border-[#0E7C5B] text-[11px] font-bold text-[#121619] cursor-pointer"
                >
                  {img.label}
                </button>
              ))}
            </div>
          </form>

          <div className="divide-y divide-[#ECE9E1]">
            {heroSlides.map((slide, idx) => (
              <div
                key={slide.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={slide.imageUrl}
                    alt={slide.title}
                    className="w-24 h-14 rounded-xl object-cover border border-[#E2DFD7] shrink-0 bg-[#F3ECE1]"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-extrabold text-[#121619] truncate">
                      {idx + 1}. {slide.title}
                    </div>
                    <div className="text-[11px] text-[#4B5563] line-clamp-1">
                      {slide.subtitle || 'بدون وصف'}
                    </div>
                    <div className="text-[11px] font-bold text-[#0E7C5B]">
                      الزر: {slide.ctaLabel}
                      {slide.searchQuery ? ` · بحث: ${slide.searchQuery}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveSlide(idx, -1)}
                    aria-label="تحريك للأعلى"
                    className="w-9 h-9 rounded-xl border border-[#D1CEC5] bg-white disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === heroSlides.length - 1}
                    onClick={() => moveSlide(idx, 1)}
                    aria-label="تحريك للأسفل"
                    className="w-9 h-9 rounded-xl border border-[#D1CEC5] bg-white disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSiteDraft((prev) => ({
                        ...prev,
                        heroSlides: heroSlides.map((s) =>
                          s.id === slide.id ? { ...s, active: !s.active } : s
                        ),
                      }))
                    }
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                      slide.active
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                        : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#4B5563]'
                    }`}
                  >
                    {slide.active ? 'ظاهرة' : 'مخفية'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSiteDraft((prev) => ({
                        ...prev,
                        heroSlides: heroSlides.filter((s) => s.id !== slide.id),
                      }))
                    }
                    aria-label={`حذف ${slide.title}`}
                    className="w-9 h-9 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 2. COUPONS */}
      {activeTab === 'coupons' && (
        <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
          <div className="pb-2 border-b border-[#ECE9E1]">
            <h3 className="text-sm font-extrabold text-[#121619]">إدارة أكواد الخصم (Coupons)</h3>
            <p className="text-xs text-[#4B5563]">
              أنشئ أكواد خصم نسبية أو بمبلغ ثابت مع حد أدنى للطلب وسقف أقصى للخصم وتاريخ انتهاء.
            </p>
          </div>

          <form onSubmit={addCoupon} className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="رمز الكود (مثل: EID15)"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-mono font-black uppercase"
                required
              />
              <input
                type="text"
                value={couponTitle}
                onChange={(e) => setCouponTitle(e.target.value)}
                placeholder="وصف العرض"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              />
              <select
                value={couponType}
                onChange={(e) => setCouponType(e.target.value as 'percent' | 'fixed')}
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              >
                <option value="percent">نسبة مئوية (%)</option>
                <option value="fixed">مبلغ ثابت (ر.ي)</option>
              </select>
              <input
                type="number"
                min={1}
                value={couponValue}
                onChange={(e) => setCouponValue(Number(e.target.value) || 0)}
                placeholder="قيمة الخصم"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold tabular-nums"
              />
              <input
                type="number"
                min={0}
                value={couponMinOrder}
                onChange={(e) => setCouponMinOrder(Number(e.target.value) || 0)}
                placeholder="الحد الأدنى للطلب (ر.ي)"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold tabular-nums"
              />
              <input
                type="number"
                min={0}
                value={couponMaxDiscount}
                onChange={(e) => setCouponMaxDiscount(Number(e.target.value) || 0)}
                placeholder="سقف الخصم (ر.ي)"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold tabular-nums"
              />
              <input
                type="number"
                min={0}
                value={couponMaxUses}
                onChange={(e) => setCouponMaxUses(e.target.value)}
                placeholder="حد الاستخدام (اختياري)"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold tabular-nums"
              />
              <input
                type="date"
                value={couponExpires}
                onChange={(e) => setCouponExpires(e.target.value)}
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={couponAudience}
                onChange={(e) =>
                  setCouponAudience(e.target.value as 'all' | 'customer' | 'merchant')
                }
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              >
                <option value="all">الجمهور: الجميع</option>
                <option value="customer">العملاء فقط</option>
                <option value="merchant">التجار فقط</option>
              </select>
              <button
                type="submit"
                data-testid="add-coupon-btn"
                className="min-h-[42px] px-4 bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة كود الخصم</span>
              </button>
            </div>
          </form>

          <div className="divide-y divide-[#ECE9E1]">
            {coupons.map((c) => {
              const expired =
                Boolean(c.expiresAt) && new Date(c.expiresAt as string).getTime() < Date.now();
              return (
                <div
                  key={c.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-black text-sm text-[#0E7C5B]">{c.code}</span>
                      <span className="text-xs font-extrabold text-[#121619]">{c.title}</span>
                      {expired && (
                        <span className="text-[11px] font-bold text-red-700">منتهي</span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#4B5563] tabular-nums">
                      الخصم: {c.discountValue}
                      {c.discountType === 'percent' ? '%' : ' ر.ي'}
                      {c.minOrderAmount ? ` · حد أدنى ${c.minOrderAmount} ر.ي` : ''}
                      {c.maxDiscountAmount ? ` · سقف ${c.maxDiscountAmount} ر.ي` : ''}
                      {c.expiresAt ? ` · حتى ${c.expiresAt}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(c.code);
                        flashNotice(`تم نسخ الكود ${c.code}`);
                      }}
                      aria-label={`نسخ ${c.code}`}
                      className="w-9 h-9 rounded-xl border border-[#D1CEC5] bg-white inline-flex items-center justify-center cursor-pointer"
                    >
                      <Copy className="w-4 h-4 text-[#0E7C5B]" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSiteDraft((prev) => ({
                          ...prev,
                          coupons: coupons.map((item) =>
                            item.id === c.id ? { ...item, active: !item.active } : item
                          ),
                        }))
                      }
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                        c.active
                          ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                          : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#4B5563]'
                      }`}
                    >
                      {c.active ? 'نشط' : 'متوقف'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSiteDraft((prev) => ({
                          ...prev,
                          coupons: coupons.filter((item) => item.id !== c.id),
                        }))
                      }
                      aria-label={`حذف ${c.code}`}
                      className="w-9 h-9 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. MISSIONS (SYNCED WITH KANZ LIVE) */}
      {activeTab === 'missions' && (
        <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
          <div className="pb-2 border-b border-[#ECE9E1]">
            <h3 className="text-sm font-extrabold text-[#121619]">
              المهام والتحديات اليومية (مرتبطة مباشرة بكنز لايف)
            </h3>
            <p className="text-xs text-[#4B5563]">
              أي مهمة تضيفها أو تعدلها هنا تظهر تلقائياً للمستخدمين والتجار والسائقين داخل كنز لايف.
            </p>
          </div>

          <form onSubmit={addMission} className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={missionTitle}
                onChange={(e) => setMissionTitle(e.target.value)}
                placeholder="عنوان المهمة اليومية"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
                required
              />
              <select
                value={missionAudience}
                onChange={(e) => setMissionAudience(e.target.value as KanzLiveProactiveAudience)}
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              >
                {Object.entries(AUDIENCE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    الفئة: {label}
                  </option>
                ))}
              </select>
              <select
                value={missionTrack}
                onChange={(e) => setMissionTrack(e.target.value as KanzLiveMissionTrackKind)}
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              >
                {Object.entries(MISSION_TRACK_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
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
                  title="الهدف"
                  className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold tabular-nums"
                />
                <input
                  type="number"
                  min={5}
                  max={500}
                  value={missionPoints}
                  onChange={(e) => setMissionPoints(Number(e.target.value) || 10)}
                  title="النقاط"
                  className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold tabular-nums"
                />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={missionTip}
                onChange={(e) => setMissionTip(e.target.value)}
                placeholder="رسالة تحفيزية قصيرة باللهجة اليمنية..."
                className="flex-1 min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
                required
              />
              <button
                type="submit"
                className="min-h-[42px] px-4 bg-[#121619] text-[#D4A459] text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Gift className="w-4 h-4" />
                <span>إضافة المهمة</span>
              </button>
            </div>
          </form>

          <div className="divide-y divide-[#ECE9E1]">
            {missions.map((m) => (
              <div
                key={m.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-[#121619]">{m.title}</span>
                    <span className="text-[11px] font-black text-[#0E7C5B] tabular-nums">
                      +{m.rewardPoints} نقطة
                    </span>
                  </div>
                  <div className="text-[11px] text-[#4B5563]">
                    {AUDIENCE_LABELS[m.audience]} · {MISSION_TRACK_LABELS[m.trackKind]} · الهدف{' '}
                    <span className="tabular-nums">{m.targetCount}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setAiDraft((prev) => ({
                        ...prev,
                        proactiveConfig: {
                          ...sanitizeProactiveConfig(prev.proactiveConfig),
                          missions: missions.map((item) =>
                            item.id === m.id ? { ...item, active: !item.active } : item
                          ),
                        },
                      }))
                    }
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                      m.active
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                        : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#4B5563]'
                    }`}
                  >
                    {m.active ? 'نشطة' : 'متوقفة'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAiDraft((prev) => ({
                        ...prev,
                        proactiveConfig: {
                          ...sanitizeProactiveConfig(prev.proactiveConfig),
                          missions: missions.filter((item) => item.id !== m.id),
                        },
                      }))
                    }
                    aria-label={`حذف ${m.title}`}
                    className="w-9 h-9 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. ADS / PROMO BANNERS */}
      {activeTab === 'ads' && (
        <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#ECE9E1]">
            <div>
              <h3 className="text-sm font-extrabold text-[#121619]">الإعلانات والبنرات الترويجية</h3>
              <p className="text-xs text-[#4B5563]">
                تحكم بالبنرات المعروضة في السوق والأقسام الأخرى مع تاريخ انتهاء تلقائي.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={siteDraft.showPromoBanners}
                onChange={(e) =>
                  setSiteDraft((prev) => ({ ...prev, showPromoBanners: e.target.checked }))
                }
                className="w-4 h-4 accent-[#0E7C5B]"
              />
              <span>إظهار البنرات الإعلانية</span>
            </label>
          </div>

          <form onSubmit={addBannerAd} className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={adTitle}
                onChange={(e) => setAdTitle(e.target.value)}
                placeholder="عنوان الإعلان"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
                required
              />
              <input
                type="text"
                value={adBadge}
                onChange={(e) => setAdBadge(e.target.value)}
                placeholder="الشارة (مثل: جديد / خصم)"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              />
              <input
                type="text"
                value={adCta}
                onChange={(e) => setAdCta(e.target.value)}
                placeholder="نص الزر"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              />
              <select
                value={adPlacement}
                onChange={(e) => setAdPlacement(e.target.value as PromoBannerPlacement)}
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              >
                {PLACEMENT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    المكان: {opt.label}
                  </option>
                ))}
              </select>
              <select
                value={adTarget}
                onChange={(e) => setAdTarget(e.target.value as PromoBannerTargetSection)}
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              >
                {TARGET_SECTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    الوجهة: {opt.label}
                  </option>
                ))}
              </select>
              <select
                value={adTone}
                onChange={(e) => setAdTone(e.target.value as PromoBannerTone)}
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              >
                {Object.entries(TONE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    اللون: {label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={adSubtitle}
                onChange={(e) => setAdSubtitle(e.target.value)}
                placeholder="وصف مختصر للإعلان"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold md:col-span-2"
              />
              <input
                type="date"
                value={adExpires}
                onChange={(e) => setAdExpires(e.target.value)}
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={adImage}
                onChange={(e) => setAdImage(e.target.value)}
                placeholder="رابط صورة الإعلان (اختياري)"
                className="flex-1 min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-mono"
              />
              <label className="min-h-[42px] px-3.5 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                <Upload className="w-4 h-4 text-[#0E7C5B]" />
                <span>رفع صورة</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleImageUpload(e.target.files?.[0], setAdImage)}
                />
              </label>
              <button
                type="submit"
                className="min-h-[42px] px-4 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة الإعلان</span>
              </button>
            </div>
          </form>

          <div className="divide-y divide-[#ECE9E1]">
            {banners.map((b) => (
              <div
                key={b.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-extrabold text-[#121619]">{b.title}</div>
                  <div className="text-[11px] text-[#4B5563]">
                    {b.placement} · {TONE_LABELS[b.tone]}
                    {b.expiresAt ? ` · حتى ${b.expiresAt}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setSiteDraft((prev) => ({
                        ...prev,
                        promotionalBanners: banners.map((item) =>
                          item.id === b.id ? { ...item, active: !item.active } : item
                        ),
                      }))
                    }
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                      b.active
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                        : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#4B5563]'
                    }`}
                  >
                    {b.active ? 'نشط' : 'متوقف'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSiteDraft((prev) => ({
                        ...prev,
                        promotionalBanners: banners.filter((item) => item.id !== b.id),
                      }))
                    }
                    aria-label={`حذف ${b.title}`}
                    className="w-9 h-9 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5. PROMO VIDEO REELS */}
      {activeTab === 'videos' && (
        <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
          <div className="pb-2 border-b border-[#ECE9E1]">
            <h3 className="text-sm font-extrabold text-[#121619]">الفيديوهات الإعلانية والقصص المرئية</h3>
            <p className="text-xs text-[#4B5563]">
              يدعم روابط YouTube وShorts أو روابط الفيديو المباشرة (MP4 / WebM) وتظهر في شريط أنيق داخل السوق.
            </p>
          </div>

          <form onSubmit={addVideo} className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={videoTitle}
                onChange={(e) => setVideoTitle(e.target.value)}
                placeholder="عنوان الفيديو الإعلاني"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
                required
              />
              <input
                type="text"
                value={videoBadge}
                onChange={(e) => setVideoBadge(e.target.value)}
                placeholder="شارة صغيرة (مثل: جديد / عرض)"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              />
              <select
                value={videoTarget}
                onChange={(e) => setVideoTarget(e.target.value as PromoBannerTargetSection)}
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              >
                {TARGET_SECTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    القسم المرتبط: {opt.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="رابط الفيديو (YouTube / Shorts / MP4)"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-mono md:col-span-2"
                required
              />
              <input
                type="text"
                value={videoDesc}
                onChange={(e) => setVideoDesc(e.target.value)}
                placeholder="وصف قصير (اختياري)"
                className="min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={videoThumb}
                onChange={(e) => setVideoThumb(e.target.value)}
                placeholder="صورة الغلاف المصغرة (اختياري)"
                className="flex-1 min-h-[42px] px-3 bg-white border border-[#D1CEC5] rounded-xl text-xs font-mono"
              />
              <label className="min-h-[42px] px-3.5 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                <Upload className="w-4 h-4 text-[#0E7C5B]" />
                <span>رفع غلاف</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleImageUpload(e.target.files?.[0], setVideoThumb)}
                />
              </label>
              <button
                type="submit"
                data-testid="add-promo-video-btn"
                className="min-h-[42px] px-4 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة الفيديو</span>
              </button>
            </div>
          </form>

          <div className="divide-y divide-[#ECE9E1]">
            {videos.length === 0 ? (
              <p className="text-xs text-[#4B5563] text-center py-5">
                لا توجد فيديوهات إعلانية مضافة حالياً.
              </p>
            ) : (
              videos.map((v) => (
                <div
                  key={v.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-extrabold text-[#121619]">{v.title}</div>
                    <div className="text-[11px] font-mono text-[#4B5563] truncate max-w-md">
                      {v.videoUrl}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setSiteDraft((prev) => ({
                          ...prev,
                          promoVideos: videos.map((item) =>
                            item.id === v.id ? { ...item, active: !item.active } : item
                          ),
                        }))
                      }
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                        v.active
                          ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                          : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#4B5563]'
                      }`}
                    >
                      {v.active ? 'ظاهر' : 'مخفي'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSiteDraft((prev) => ({
                          ...prev,
                          promoVideos: videos.filter((item) => item.id !== v.id),
                        }))
                      }
                      aria-label={`حذف ${v.title}`}
                      className="w-9 h-9 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* 6. EXTRAS: ANNOUNCEMENT BAR, FLASH OFFER COUNTDOWN, TRUST STATS */}
      {activeTab === 'extras' && (
        <div className="space-y-4">
          <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#ECE9E1]">
              <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
                <BellRing className="w-4 h-4 text-[#0E7C5B]" />
                <span>الشريط الإعلاني العلوي</span>
              </h3>
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={siteDraft.announcementEnabled}
                  onChange={(e) =>
                    setSiteDraft((prev) => ({ ...prev, announcementEnabled: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#0E7C5B]"
                />
                <span>{siteDraft.announcementEnabled ? 'مفعّل' : 'متوقف'}</span>
              </label>
            </div>
            <input
              type="text"
              value={siteDraft.announcementText}
              onChange={(e) =>
                setSiteDraft((prev) => ({ ...prev, announcementText: e.target.value }))
              }
              placeholder="نص الشريط الإعلاني..."
              className="w-full min-h-[42px] px-3 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-semibold"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={siteDraft.announcementLinkLabel}
                onChange={(e) =>
                  setSiteDraft((prev) => ({ ...prev, announcementLinkLabel: e.target.value }))
                }
                placeholder="نص الرابط"
                className="min-h-[42px] px-3 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              />
              <select
                value={siteDraft.announcementLinkSection}
                onChange={(e) =>
                  setSiteDraft((prev) => ({
                    ...prev,
                    announcementLinkSection: e.target.value as PromoBannerTargetSection,
                  }))
                }
                className="min-h-[42px] px-3 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              >
                {TARGET_SECTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    الوجهة: {opt.label}
                  </option>
                ))}
              </select>
              <select
                value={siteDraft.announcementTone}
                onChange={(e) =>
                  setSiteDraft((prev) => ({
                    ...prev,
                    announcementTone: e.target.value as PromoBannerTone,
                  }))
                }
                className="min-h-[42px] px-3 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              >
                {Object.entries(TONE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#ECE9E1]">
              <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#B4741E]" />
                <span>شريط عرض الفلاش بالعداد التنازلي</span>
              </h3>
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={flashBanner.enabled}
                  onChange={(e) =>
                    setSiteDraft((prev) => ({
                      ...prev,
                      flashOfferBanner: { ...flashBanner, enabled: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-[#0E7C5B]"
                />
                <span>{flashBanner.enabled ? 'مفعّل' : 'متوقف'}</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={flashBanner.title}
                onChange={(e) =>
                  setSiteDraft((prev) => ({
                    ...prev,
                    flashOfferBanner: { ...flashBanner, title: e.target.value },
                  }))
                }
                placeholder="عنوان عرض الفلاش"
                className="min-h-[42px] px-3 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              />
              <input
                type="text"
                value={flashBanner.couponCode || ''}
                onChange={(e) =>
                  setSiteDraft((prev) => ({
                    ...prev,
                    flashOfferBanner: {
                      ...flashBanner,
                      couponCode: e.target.value.toUpperCase(),
                    },
                  }))
                }
                placeholder="كود الخصم (مثل: KANZ10)"
                className="min-h-[42px] px-3 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-mono font-bold uppercase"
              />
              <input
                type="datetime-local"
                value={flashBanner.expiresAt ? flashBanner.expiresAt.slice(0, 16) : ''}
                onChange={(e) =>
                  setSiteDraft((prev) => ({
                    ...prev,
                    flashOfferBanner: {
                      ...flashBanner,
                      expiresAt: e.target.value ? new Date(e.target.value).toISOString() : undefined,
                    },
                  }))
                }
                className="min-h-[42px] px-3 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              />
              <input
                type="text"
                value={flashBanner.subtitle}
                onChange={(e) =>
                  setSiteDraft((prev) => ({
                    ...prev,
                    flashOfferBanner: { ...flashBanner, subtitle: e.target.value },
                  }))
                }
                placeholder="تفاصيل العرض"
                className="min-h-[42px] px-3 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-semibold md:col-span-2"
              />
              <input
                type="text"
                value={flashBanner.ctaLabel}
                onChange={(e) =>
                  setSiteDraft((prev) => ({
                    ...prev,
                    flashOfferBanner: { ...flashBanner, ctaLabel: e.target.value },
                  }))
                }
                placeholder="نص الزر"
                className="min-h-[42px] px-3 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-xs font-semibold"
              />
            </div>
          </section>

          <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#121619]">
              مؤشرات الثقة والضمان في السوق
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(siteDraft.storefrontTrustStats || []).slice(0, 3).map((stat, idx) => (
                <div key={idx} className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-2">
                  <input
                    type="text"
                    value={stat.value}
                    onChange={(e) => {
                      const nextStats = [...siteDraft.storefrontTrustStats];
                      nextStats[idx] = { ...nextStats[idx], value: e.target.value };
                      setSiteDraft((prev) => ({ ...prev, storefrontTrustStats: nextStats }));
                    }}
                    placeholder="القيمة (مثال: 22 محافظة)"
                    className="w-full min-h-[38px] px-3 bg-white border border-[#D1CEC5] rounded-lg text-xs font-extrabold"
                  />
                  <input
                    type="text"
                    value={stat.label}
                    onChange={(e) => {
                      const nextStats = [...siteDraft.storefrontTrustStats];
                      nextStats[idx] = { ...nextStats[idx], label: e.target.value };
                      setSiteDraft((prev) => ({ ...prev, storefrontTrustStats: nextStats }));
                    }}
                    placeholder="الوصف المختصر"
                    className="w-full min-h-[38px] px-3 bg-white border border-[#D1CEC5] rounded-lg text-xs"
                  />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
