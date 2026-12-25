import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  ImagePlus,
  Layers,
  LayoutTemplate,
  Megaphone,
  Monitor,
  Palette,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  CommissionConfig,
  InterfacePromoBanner,
  PromoBannerPlacement,
  PromoBannerTargetSection,
  PromoBannerTone,
  SiteContentConfig,
  SiteShowcaseSlide,
} from '../../types/platform';
import {
  DEFAULT_SITE_CONTENT,
  mergeSiteContent,
  sanitizeSafeMediaUrl,
} from '../../utils/siteContentEngine';
import { compressImageToDataUrl } from '../../utils/imageHelpers';
import { MarketplaceLayoutStudio } from './MarketplaceLayoutStudio';
import { EngagementHubCmsTab } from './EngagementHubCmsTab';

export type CmsSubTab =
  | 'marketplace_styles'
  | 'brand'
  | 'banners'
  | 'auth_slides'
  | 'interfaces'
  | 'engagement_hub';

interface SiteContentManagerPanelProps {
  config: CommissionConfig;
  initialSubTab?: CmsSubTab;
  onSaveSiteContent: (next: SiteContentConfig) => Promise<void>;
  onPreviewStorefront?: () => void;
}

const PLACEMENT_LABELS: Record<PromoBannerPlacement, string> = {
  all: 'جميع الواجهات',
  storefront: 'واجهة المتاجر والمهن',
  transport: 'واجهة النقل والشحن',
  haraj: 'واجهة سوق الحراج',
  real_estate: 'واجهة العقارات',
  auth: 'واجهة تسجيل الدخول',
};

const TARGET_SECTION_LABELS: Record<PromoBannerTargetSection, string> = {
  storefront: 'المتاجر والمهن',
  transport: 'النقل المباشر والشحن',
  haraj: 'سوق الحراج',
  real_estate: 'سوق العقارات',
  tracking: 'تتبع الطلبات',
  external: 'رابط خارجي مخصص',
};

const TONE_LABELS: Record<PromoBannerTone, string> = {
  emerald: 'أخضر زمردي',
  dark: 'داكن احترافي',
  amber: 'ذهبي مميز',
};

const ImageFieldWithUpload: React.FC<{
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  onChange: (nextUrl: string) => void;
  onError: (msg: string) => void;
}> = ({ id, label, value, placeholder, onChange, onError }) => {
  const [busy, setBusy] = useState(false);
  const safePreview = sanitizeSafeMediaUrl(value, '');

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-semibold text-[#121619]">
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder || 'https://... أو مسار محلي /... أو ارفع صورة'}
          className="flex-1 min-w-[200px] min-h-[40px] px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
        />
        <label className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-lg text-xs font-semibold cursor-pointer hover:bg-[#ECFDF5] shrink-0">
          <ImagePlus className="w-3.5 h-3.5" />
          <span>{busy ? 'جاري المعالجة...' : 'رفع صورة'}</span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              setBusy(true);
              try {
                const compressed = await compressImageToDataUrl(file);
                onChange(compressed);
              } catch (err) {
                onError(
                  err instanceof Error ? err.message : 'تعذر قراءة الصورة المختارة.'
                );
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label={`مسح صورة ${label}`}
            className="px-2.5 py-2 min-h-[40px] text-xs font-semibold border border-[#D1CEC5] rounded-lg text-[#4B5563] hover:text-red-700 hover:bg-red-50 cursor-pointer shrink-0"
          >
            مسح
          </button>
        )}
      </div>
      {safePreview && (
        <div className="mt-1.5 flex items-center gap-3 p-2 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg w-fit max-w-full">
          <img
            src={safePreview}
            alt={label}
            referrerPolicy="no-referrer"
            className="w-16 h-12 rounded-md object-cover border border-[#D1CEC5] shrink-0"
          />
          <span className="text-[11px] text-[#4B5563] truncate max-w-[220px]">
            معاينة الصورة النشطة
          </span>
        </div>
      )}
    </div>
  );
};

export const SiteContentManagerPanel: React.FC<SiteContentManagerPanelProps> = ({
  config,
  initialSubTab = 'marketplace_styles',
  onSaveSiteContent,
  onPreviewStorefront,
}) => {
  const [subTab, setSubTab] = useState<CmsSubTab>(initialSubTab);
  const [draft, setDraft] = useState<SiteContentConfig>(() =>
    mergeSiteContent(config.siteContent)
  );
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // New banner form state
  const [newBannerTitle, setNewBannerTitle] = useState('');
  const [newBannerSubtitle, setNewBannerSubtitle] = useState('');
  const [newBannerBadge, setNewBannerBadge] = useState('');
  const [newBannerImage, setNewBannerImage] = useState('');
  const [newBannerCta, setNewBannerCta] = useState('اكتشف المزيد');
  const [newBannerTarget, setNewBannerTarget] =
    useState<PromoBannerTargetSection>('storefront');
  const [newBannerExternalUrl, setNewBannerExternalUrl] = useState('');
  const [newBannerPlacement, setNewBannerPlacement] =
    useState<PromoBannerPlacement>('all');
  const [newBannerTone, setNewBannerTone] = useState<PromoBannerTone>('emerald');
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);

  // New showcase slide form state
  const [newSlideImage, setNewSlideImage] = useState('');
  const [newSlideCaption, setNewSlideCaption] = useState('');

  const lastSyncedSiteContentSigRef = useRef<string>(
    JSON.stringify(mergeSiteContent(config.siteContent))
  );

  useEffect(() => {
    const merged = mergeSiteContent(config.siteContent);
    const nextSig = JSON.stringify(merged);
    if (nextSig !== lastSyncedSiteContentSigRef.current) {
      lastSyncedSiteContentSigRef.current = nextSig;
      setDraft(merged);
    }
  }, [config.siteContent]);

  const hasUnsavedStudioChanges = useMemo(
    () => JSON.stringify(draft) !== lastSyncedSiteContentSigRef.current,
    [draft]
  );

  const persistDraft = async (nextDraft: SiteContentConfig, successLabel?: string) => {
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await onSaveSiteContent(nextDraft);
      lastSyncedSiteContentSigRef.current = JSON.stringify(nextDraft);
      setStatusMsg(
        successLabel ||
          'تم حفظ ونشر تحديثات الواجهات والإعلانات ومحتوى الموقع فوراً.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر حفظ إعدادات محتوى الموقع.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!newBannerTitle.trim()) {
      setErrorMsg('يرجى كتابة عنوان الإعلان الترويجي.');
      return;
    }
    const created: InterfacePromoBanner = {
      id: `banner-${Date.now()}`,
      title: newBannerTitle.trim(),
      subtitle: newBannerSubtitle.trim(),
      badgeText: newBannerBadge.trim() || undefined,
      imageUrl: newBannerImage.trim() || undefined,
      ctaLabel: newBannerCta.trim() || 'اكتشف المزيد',
      targetSection: newBannerTarget,
      externalUrl:
        newBannerTarget === 'external' ? newBannerExternalUrl.trim() : undefined,
      placement: newBannerPlacement,
      tone: newBannerTone,
      active: true,
      sortOrder: draft.promotionalBanners.length + 1,
    };
    const nextDraft: SiteContentConfig = {
      ...draft,
      promotionalBanners: [...draft.promotionalBanners, created],
    };
    setDraft(nextDraft);
    setNewBannerTitle('');
    setNewBannerSubtitle('');
    setNewBannerBadge('');
    setNewBannerImage('');
    setNewBannerCta('اكتشف المزيد');
    setNewBannerExternalUrl('');
    await persistDraft(
      nextDraft,
      `تمت إضافة إعلان "${created.title}" ونشره في الواجهات المحددة.`
    );
  };

  const handleAddSlide = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!newSlideImage.trim()) {
      setErrorMsg('يرجى رفع صورة الشريحة أو إدخال رابطها.');
      return;
    }
    const created: SiteShowcaseSlide = {
      id: `slide-${Date.now()}`,
      src: newSlideImage.trim(),
      caption: newSlideCaption.trim() || draft.siteName,
      active: true,
    };
    const nextDraft: SiteContentConfig = {
      ...draft,
      authShowcaseSlides: [...draft.authShowcaseSlides, created],
    };
    setDraft(nextDraft);
    setNewSlideImage('');
    setNewSlideCaption('');
    await persistDraft(
      nextDraft,
      'تمت إضافة شريحة العرض الجديدة إلى واجهة الدخول ونشرها.'
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Global Save Bar */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#121619] flex items-center gap-2">
            <LayoutTemplate className="w-5 h-5 text-[#0E7C5B]" />
            <span>إدارة واجهات الموقع الكاملة، الإعلانات الترويجية، والصور</span>
          </h2>
          <p className="text-xs text-[#4B5563] mt-1">
            تحكم فوري في اسم الموقع والشعار، شريط التنبيهات العام، بانرات وإعلانات كل
            واجهة، سلايدر الدخول، وعناوين وصور جميع الأقسام.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              const reset = mergeSiteContent(DEFAULT_SITE_CONTENT);
              setDraft(reset);
              void persistDraft(reset, 'تمت استعادة النصوص والإعلانات الافتراضية ونشرها.');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] text-xs font-semibold border border-[#D1CEC5] bg-white text-[#121619] rounded-xl hover:bg-[#F7F6F2] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>استعادة الافتراضي</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => persistDraft(draft)}
            className="inline-flex items-center gap-1.5 px-5 py-2 min-h-[42px] text-xs sm:text-sm font-bold bg-[#0E7C5B] text-white rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'جاري النشر...' : 'حفظ ونشر على الموقع فوراً'}</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          role="status"
          className="p-3.5 bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs sm:text-sm font-semibold rounded-xl flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-semibold rounded-xl"
        >
          {errorMsg}
        </div>
      )}

      {/* CMS Sub-navigation */}
      <div className="flex items-center gap-1.5 p-1.5 bg-white border border-[#E2DFD7] rounded-xl overflow-x-auto no-scrollbar max-w-full lg:w-fit">
        {(
          [
            ['marketplace_styles', 'تخصيص الواجهات والثيمات', <Layers className="w-3.5 h-3.5" />],
            ['brand', 'الهوية، التنبيه العام، والفوتر', <Palette className="w-3.5 h-3.5" />],
            ['banners', `إعلانات وبانرات الواجهات (${draft.promotionalBanners.length})`, <Megaphone className="w-3.5 h-3.5" />],
            ['auth_slides', `واجهة الدخول وسلايدر الصور (${draft.authShowcaseSlides.length})`, <Sparkles className="w-3.5 h-3.5" />],
            ['interfaces', 'عناوين وصور الواجهات الرئيسية', <Monitor className="w-3.5 h-3.5" />],
            ['engagement_hub', 'مختارات كنز والقصص وعروض الفلاش', <Flame className="w-3.5 h-3.5" />],
          ] as [CmsSubTab, string, React.ReactNode][]
        ).map(([id, label, icon]) => (
          <button
            key={id}
            type="button"
            data-cms-subtab={id}
            onClick={() => setSubTab(id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              subTab === id
                ? 'bg-[#0E7C5B] text-white'
                : 'text-[#4B5563] hover:text-[#121619] hover:bg-[#F7F6F2]'
            }`}
          >
            {icon}
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* SUBTAB 0: Marketplace Styles & Layouts */}
      {subTab === 'marketplace_styles' && (
        <MarketplaceLayoutStudio
          draft={draft}
          saving={saving}
          hasUnsavedChanges={hasUnsavedStudioChanges}
          onUpdateDraft={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
          onPublishDraft={() =>
            persistDraft(draft, 'تم اعتماد ونشر الثيم وتخصيصات الواجهة على المنصة')
          }
          onPreviewStorefront={onPreviewStorefront}
        />
      )}

      {/* SUBTAB 1: Brand, Announcement Bar & Footer */}
      {subTab === 'brand' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Identity & Logo */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-[#121619] border-b border-[#E2DFD7] pb-3">
              هوية الموقع ومعلومات التواصل الرسمية
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="cms-site-name"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  اسم الموقع / العلامة التجارية
                </label>
                <input
                  id="cms-site-name"
                  type="text"
                  value={draft.siteName}
                  onChange={(e) => setDraft({ ...draft, siteName: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div>
                <label
                  htmlFor="cms-support-phone"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  هاتف الدعم المعروض في الفوتر
                </label>
                <input
                  id="cms-support-phone"
                  type="text"
                  value={draft.supportPhone}
                  onChange={(e) => setDraft({ ...draft, supportPhone: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="cms-site-tagline"
                className="block text-xs font-semibold text-[#121619] mb-1"
              >
                الوصف المختصر للموقع (Tagline)
              </label>
              <input
                id="cms-site-tagline"
                type="text"
                value={draft.siteTagline}
                onChange={(e) => setDraft({ ...draft, siteTagline: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
              />
            </div>

            <ImageFieldWithUpload
              id="cms-site-logo"
              label="شعار الموقع (Logo)"
              value={draft.siteLogoUrl}
              placeholder="/icon.svg"
              onChange={(siteLogoUrl) => setDraft({ ...draft, siteLogoUrl })}
              onError={setErrorMsg}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="cms-support-email"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  البريد الإلكتروني الرسمي
                </label>
                <input
                  id="cms-support-email"
                  type="email"
                  value={draft.supportEmail}
                  onChange={(e) => setDraft({ ...draft, supportEmail: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div>
                <label
                  htmlFor="cms-support-addr"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  عنوان الإدارة / المقر
                </label>
                <input
                  id="cms-support-addr"
                  type="text"
                  value={draft.supportAddress}
                  onChange={(e) => setDraft({ ...draft, supportAddress: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="cms-footer-about"
                className="block text-xs font-semibold text-[#121619] mb-1"
              >
                نبذة أسفل الموقع (Footer)
              </label>
              <textarea
                id="cms-footer-about"
                rows={2}
                value={draft.footerAboutText}
                onChange={(e) => setDraft({ ...draft, footerAboutText: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="cms-footer-copy"
                className="block text-xs font-semibold text-[#121619] mb-1"
              >
                نص حقوق النشر (Copyright)
              </label>
              <input
                id="cms-footer-copy"
                type="text"
                value={draft.footerCopyright}
                onChange={(e) => setDraft({ ...draft, footerCopyright: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
              />
            </div>
          </div>

          {/* Announcement Bar & Global Toggles */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-[#121619] border-b border-[#E2DFD7] pb-3">
              شريط الإعلان العلوي وتفعيلات العرض العامة
            </h3>

            <div className="space-y-2.5">
              <label className="flex items-center justify-between p-3 bg-[#F7F6F2] rounded-xl cursor-pointer">
                <div>
                  <div className="text-xs font-bold text-[#121619]">
                    تفعيل شريط التنبيه والإعلان العلوي
                  </div>
                  <div className="text-[11px] text-[#4B5563]">
                    يظهر أعلى جميع واجهات الموقع وواجهة الدخول
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.announcementEnabled}
                  onChange={(e) =>
                    setDraft({ ...draft, announcementEnabled: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#0E7C5B]"
                />
              </label>

              <label className="flex items-center justify-between p-3 bg-[#F7F6F2] rounded-xl cursor-pointer">
                <div>
                  <div className="text-xs font-bold text-[#121619]">
                    عرض إعلانات وبانرات الواجهات الترويجية
                  </div>
                  <div className="text-[11px] text-[#4B5563]">
                    إظهار أو إخفاء جميع بطاقات الإعلانات الترويجية دفعة واحدة
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.showPromoBanners}
                  onChange={(e) =>
                    setDraft({ ...draft, showPromoBanners: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#0E7C5B]"
                />
              </label>

              <label className="flex items-center justify-between p-3 bg-[#F7F6F2] rounded-xl cursor-pointer">
                <div>
                  <div className="text-xs font-bold text-[#121619]">
                    عرض تذييل الموقع (Footer) بمعلومات التواصل
                  </div>
                  <div className="text-[11px] text-[#4B5563]">
                    يعرض روابط الأقسام والهاتف والبريد والعنوان أسفل الصفحات
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.showFooter}
                  onChange={(e) =>
                    setDraft({ ...draft, showFooter: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#0E7C5B]"
                />
              </label>
            </div>

            <div className="space-y-3 pt-2 border-t border-[#E2DFD7]">
              <div>
                <label
                  htmlFor="cms-ann-text"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  نص شريط الإعلان العلوي
                </label>
                <textarea
                  id="cms-ann-text"
                  rows={2}
                  value={draft.announcementText}
                  onChange={(e) =>
                    setDraft({ ...draft, announcementText: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="cms-ann-cta"
                    className="block text-xs font-semibold text-[#121619] mb-1"
                  >
                    نص زر الشريط
                  </label>
                  <input
                    id="cms-ann-cta"
                    type="text"
                    value={draft.announcementLinkLabel}
                    onChange={(e) =>
                      setDraft({ ...draft, announcementLinkLabel: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cms-ann-sec"
                    className="block text-xs font-semibold text-[#121619] mb-1"
                  >
                    الانتقال إلى قسم
                  </label>
                  <select
                    id="cms-ann-sec"
                    value={draft.announcementLinkSection}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        announcementLinkSection: e.target
                          .value as PromoBannerTargetSection,
                      })
                    }
                    className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                  >
                    <option value="storefront">المتاجر والمهن</option>
                    <option value="transport">النقل المباشر</option>
                    <option value="haraj">سوق الحراج</option>
                    <option value="real_estate">سوق العقارات</option>
                    <option value="tracking">تتبع الطلبات</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="cms-ann-tone"
                    className="block text-xs font-semibold text-[#121619] mb-1"
                  >
                    لون الشريط
                  </label>
                  <select
                    id="cms-ann-tone"
                    value={draft.announcementTone}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        announcementTone: e.target.value as PromoBannerTone,
                      })
                    }
                    className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                  >
                    {(['emerald', 'dark', 'amber'] as PromoBannerTone[]).map((t) => (
                      <option key={t} value={t}>
                        {TONE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: Promotional Banners CRUD */}
      {subTab === 'banners' && (
        <div className="space-y-6">
          {/* Add New Banner Form */}
          <form
            onSubmit={handleAddBanner}
            className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-[#121619] flex items-center gap-2 border-b border-[#E2DFD7] pb-3">
              <Plus className="w-4 h-4 text-[#0E7C5B]" />
              <span>إضافة إعلان أو بانر ترويجي جديد للواجهات</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div>
                <label
                  htmlFor="cms-new-banner-title"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  عنوان الإعلان الرئيسي *
                </label>
                <input
                  id="cms-new-banner-title"
                  type="text"
                  required
                  value={newBannerTitle}
                  onChange={(e) => setNewBannerTitle(e.target.value)}
                  placeholder="مثال: عروض الموسم للبن والعسل اليمني"
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div>
                <label
                  htmlFor="cms-new-banner-badge"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  شارة مميزة (اختياري)
                </label>
                <input
                  id="cms-new-banner-badge"
                  type="text"
                  value={newBannerBadge}
                  onChange={(e) => setNewBannerBadge(e.target.value)}
                  placeholder="مثال: عرض حصري / جديد"
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div>
                <label
                  htmlFor="cms-new-banner-cta"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  نص زر الإعلان
                </label>
                <input
                  id="cms-new-banner-cta"
                  type="text"
                  value={newBannerCta}
                  onChange={(e) => setNewBannerCta(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="cms-new-banner-sub"
                className="block text-xs font-semibold text-[#121619] mb-1"
              >
                الوصف التفصيلي للإعلان
              </label>
              <input
                id="cms-new-banner-sub"
                type="text"
                value={newBannerSubtitle}
                onChange={(e) => setNewBannerSubtitle(e.target.value)}
                placeholder="تفاصيل العرض أو الرسالة الترويجية للعملاء..."
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div>
                <label
                  htmlFor="cms-new-banner-place"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  مكان الظهور (الواجهة)
                </label>
                <select
                  id="cms-new-banner-place"
                  value={newBannerPlacement}
                  onChange={(e) =>
                    setNewBannerPlacement(e.target.value as PromoBannerPlacement)
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  {(Object.keys(PLACEMENT_LABELS) as PromoBannerPlacement[]).map((p) => (
                    <option key={p} value={p}>
                      {PLACEMENT_LABELS[p]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cms-new-banner-target"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  الوجهة عند الضغط على الزر
                </label>
                <select
                  id="cms-new-banner-target"
                  value={newBannerTarget}
                  onChange={(e) =>
                    setNewBannerTarget(e.target.value as PromoBannerTargetSection)
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  {(Object.keys(TARGET_SECTION_LABELS) as PromoBannerTargetSection[]).map(
                    (t) => (
                      <option key={t} value={t}>
                        {TARGET_SECTION_LABELS[t]}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cms-new-banner-tone"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  نمط اللون
                </label>
                <select
                  id="cms-new-banner-tone"
                  value={newBannerTone}
                  onChange={(e) => setNewBannerTone(e.target.value as PromoBannerTone)}
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  {(Object.keys(TONE_LABELS) as PromoBannerTone[]).map((t) => (
                    <option key={t} value={t}>
                      {TONE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {newBannerTarget === 'external' && (
              <div>
                <label
                  htmlFor="cms-new-banner-ext"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  الرابط الخارجي الآمن (https://...)
                </label>
                <input
                  id="cms-new-banner-ext"
                  type="url"
                  value={newBannerExternalUrl}
                  onChange={(e) => setNewBannerExternalUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
            )}

            <ImageFieldWithUpload
              id="cms-new-banner-img"
              label="صورة الإعلان الترويجي (اختياري)"
              value={newBannerImage}
              onChange={setNewBannerImage}
              onError={setErrorMsg}
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[42px] text-xs font-bold bg-[#121619] text-white rounded-xl hover:bg-[#272D33] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة ونشر الإعلان فوراً</span>
              </button>
            </div>
          </form>

          {/* Existing Promotional Banners */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-[#E2DFD7] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#121619]">
                الإعلانات الحالية في الواجهات ({draft.promotionalBanners.length})
              </h3>
              <span className="text-xs text-[#4B5563]">
                يمكنك تفعيل/إخفاء أي إعلان أو تعديل صورته ومحتواه ثم الضغط على "حفظ ونشر"
              </span>
            </div>

            {draft.promotionalBanners.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B7280]">
                لا توجد إعلانات مضافة حالياً. استخدم النموذج أعلاه لإضافة إعلان جديد.
              </div>
            ) : (
              <div className="divide-y divide-[#E2DFD7]">
                {draft.promotionalBanners.map((banner, idx) => {
                  const isEditing = editingBannerId === banner.id;
                  const previewImg = sanitizeSafeMediaUrl(banner.imageUrl, '');
                  return (
                    <div key={banner.id} className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          {previewImg && (
                            <img
                              src={previewImg}
                              alt={banner.title}
                              referrerPolicy="no-referrer"
                              className="w-20 h-14 rounded-lg object-cover border border-[#D1CEC5] shrink-0"
                            />
                          )}
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold text-[#121619]">
                                {banner.title}
                              </span>
                              {banner.badgeText && (
                                <span className="px-2 py-0.5 text-[10px] font-bold bg-[#0E7C5B]/10 text-[#0E7C5B] rounded">
                                  {banner.badgeText}
                                </span>
                              )}
                              <span className="px-2 py-0.5 text-[10px] font-semibold bg-[#F7F6F2] border border-[#E2DFD7] rounded text-[#4B5563]">
                                {PLACEMENT_LABELS[banner.placement]}
                              </span>
                              <span
                                className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                                  banner.active
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-gray-100 text-gray-500'
                                }`}
                              >
                                {banner.active ? 'ظاهر في الموقع' : 'مخفي'}
                              </span>
                            </div>
                            <p className="text-xs text-[#4B5563] line-clamp-2">
                              {banner.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                promotionalBanners: draft.promotionalBanners.map((b) =>
                                  b.id === banner.id ? { ...b, active: !b.active } : b
                                ),
                              })
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-[#D1CEC5] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                          >
                            {banner.active ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>إخفاء</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5 text-[#0E7C5B]" />
                                <span>إظهار</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setEditingBannerId(isEditing ? null : banner.id)
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-[#D1CEC5] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>{isEditing ? 'إغلاق التعديل' : 'تعديل'}</span>
                          </button>

                          <button
                            type="button"
                            aria-label={`حذف إعلان ${banner.title}`}
                            onClick={() =>
                              setDraft({
                                ...draft,
                                promotionalBanners: draft.promotionalBanners.filter(
                                  (b) => b.id !== banner.id
                                ),
                              })
                            }
                            className="p-2 text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="p-3.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <input
                              type="text"
                              aria-label={`عنوان الإعلان ${idx + 1}`}
                              value={banner.title}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  promotionalBanners: draft.promotionalBanners.map((b) =>
                                    b.id === banner.id
                                      ? { ...b, title: e.target.value }
                                      : b
                                  ),
                                })
                              }
                              placeholder="عنوان الإعلان"
                              className="px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                            />
                            <input
                              type="text"
                              aria-label={`شارة الإعلان ${idx + 1}`}
                              value={banner.badgeText || ''}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  promotionalBanners: draft.promotionalBanners.map((b) =>
                                    b.id === banner.id
                                      ? { ...b, badgeText: e.target.value }
                                      : b
                                  ),
                                })
                              }
                              placeholder="الشارة"
                              className="px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                            />
                            <input
                              type="text"
                              aria-label={`نص زر الإعلان ${idx + 1}`}
                              value={banner.ctaLabel}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  promotionalBanners: draft.promotionalBanners.map((b) =>
                                    b.id === banner.id
                                      ? { ...b, ctaLabel: e.target.value }
                                      : b
                                  ),
                                })
                              }
                              placeholder="نص الزر"
                              className="px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                            />
                          </div>

                          <input
                            type="text"
                            aria-label={`وصف الإعلان ${idx + 1}`}
                            value={banner.subtitle}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                promotionalBanners: draft.promotionalBanners.map((b) =>
                                  b.id === banner.id
                                    ? { ...b, subtitle: e.target.value }
                                    : b
                                ),
                              })
                            }
                            placeholder="الوصف"
                            className="w-full px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                          />

                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <select
                              aria-label={`مكان ظهور الإعلان ${idx + 1}`}
                              value={banner.placement}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  promotionalBanners: draft.promotionalBanners.map((b) =>
                                    b.id === banner.id
                                      ? {
                                          ...b,
                                          placement: e.target
                                            .value as PromoBannerPlacement,
                                        }
                                      : b
                                  ),
                                })
                              }
                              className="px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                            >
                              {(Object.keys(PLACEMENT_LABELS) as PromoBannerPlacement[]).map(
                                (p) => (
                                  <option key={p} value={p}>
                                    {PLACEMENT_LABELS[p]}
                                  </option>
                                )
                              )}
                            </select>

                            <select
                              aria-label={`وجهة الإعلان ${idx + 1}`}
                              value={banner.targetSection}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  promotionalBanners: draft.promotionalBanners.map((b) =>
                                    b.id === banner.id
                                      ? {
                                          ...b,
                                          targetSection: e.target
                                            .value as PromoBannerTargetSection,
                                        }
                                      : b
                                  ),
                                })
                              }
                              className="px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                            >
                              {(
                                Object.keys(TARGET_SECTION_LABELS) as PromoBannerTargetSection[]
                              ).map((t) => (
                                <option key={t} value={t}>
                                  {TARGET_SECTION_LABELS[t]}
                                </option>
                              ))}
                            </select>

                            <select
                              aria-label={`لون الإعلان ${idx + 1}`}
                              value={banner.tone}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  promotionalBanners: draft.promotionalBanners.map((b) =>
                                    b.id === banner.id
                                      ? { ...b, tone: e.target.value as PromoBannerTone }
                                      : b
                                  ),
                                })
                              }
                              className="px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                            >
                              {(Object.keys(TONE_LABELS) as PromoBannerTone[]).map((t) => (
                                <option key={t} value={t}>
                                  {TONE_LABELS[t]}
                                </option>
                              ))}
                            </select>

                            <input
                              type="number"
                              min={1}
                              aria-label={`ترتيب الإعلان ${idx + 1}`}
                              value={banner.sortOrder}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  promotionalBanners: draft.promotionalBanners.map((b) =>
                                    b.id === banner.id
                                      ? {
                                          ...b,
                                          sortOrder: Math.max(1, Number(e.target.value) || 1),
                                        }
                                      : b
                                  ),
                                })
                              }
                              className="px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                            />
                          </div>

                          <ImageFieldWithUpload
                            id={`cms-edit-banner-img-${banner.id}`}
                            label="صورة الإعلان"
                            value={banner.imageUrl || ''}
                            onChange={(nextUrl) =>
                              setDraft({
                                ...draft,
                                promotionalBanners: draft.promotionalBanners.map((b) =>
                                  b.id === banner.id
                                    ? { ...b, imageUrl: nextUrl || undefined }
                                    : b
                                ),
                              })
                            }
                            onError={setErrorMsg}
                          />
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

      {/* SUBTAB 3: Auth Gateway Text & Animated Slides */}
      {subTab === 'auth_slides' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-[#121619] border-b border-[#E2DFD7] pb-3">
              نصوص بوابة تسجيل الدخول والترحيب
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="cms-auth-head"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  العنوان الترحيبي في بوابة الدخول
                </label>
                <input
                  id="cms-auth-head"
                  type="text"
                  value={draft.authHeadline}
                  onChange={(e) =>
                    setDraft({ ...draft, authHeadline: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div>
                <label
                  htmlFor="cms-auth-sub"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  الوصف الفرعي لبوابة الدخول
                </label>
                <input
                  id="cms-auth-sub"
                  type="text"
                  value={draft.authSubtitle}
                  onChange={(e) =>
                    setDraft({ ...draft, authSubtitle: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div>
                <label
                  htmlFor="cms-auth-login-title"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  عنوان نموذج تسجيل الدخول
                </label>
                <input
                  id="cms-auth-login-title"
                  type="text"
                  value={draft.authLoginTitle}
                  onChange={(e) =>
                    setDraft({ ...draft, authLoginTitle: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div>
                <label
                  htmlFor="cms-auth-login-sub"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  إرشاد بطاقة تسجيل الدخول
                </label>
                <input
                  id="cms-auth-login-sub"
                  type="text"
                  value={draft.authLoginSubtitle}
                  onChange={(e) =>
                    setDraft({ ...draft, authLoginSubtitle: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Add Slide */}
          <form
            onSubmit={handleAddSlide}
            className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-[#121619] border-b border-[#E2DFD7] pb-3">
              إضافة صورة جديدة لسلايدر واجهة الدخول المتحرك
            </h3>

            <div>
              <label
                htmlFor="cms-new-slide-cap"
                className="block text-xs font-semibold text-[#121619] mb-1"
              >
                النص المرافق للصورة (Caption)
              </label>
              <input
                id="cms-new-slide-cap"
                type="text"
                value={newSlideCaption}
                onChange={(e) => setNewSlideCaption(e.target.value)}
                placeholder="مثال: خدمات الشحن السريع والعقارات الموثوقة في جميع المحافظات"
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
              />
            </div>

            <ImageFieldWithUpload
              id="cms-new-slide-src"
              label="صورة الشريحة *"
              value={newSlideImage}
              onChange={setNewSlideImage}
              onError={setErrorMsg}
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[42px] text-xs font-bold bg-[#121619] text-white rounded-xl hover:bg-[#272D33] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة ونشر الشريحة</span>
              </button>
            </div>
          </form>

          {/* Existing Slides */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl divide-y divide-[#E2DFD7]">
            {draft.authShowcaseSlides.map((slide, idx) => (
              <div key={slide.id} className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={sanitizeSafeMediaUrl(slide.src, '/icon.svg') || '/icon.svg'}
                      alt={slide.caption}
                      referrerPolicy="no-referrer"
                      className="w-20 h-14 rounded-lg object-cover border border-[#D1CEC5] shrink-0"
                    />
                    <div className="space-y-1">
                      <div className="text-xs font-bold text-[#121619]">
                        شريحة #{idx + 1} · {slide.active ? 'مفعلة' : 'مخفية'}
                      </div>
                      <div className="text-xs text-[#4B5563]">{slide.caption}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          authShowcaseSlides: draft.authShowcaseSlides.map((s) =>
                            s.id === slide.id ? { ...s, active: !s.active } : s
                          ),
                        })
                      }
                      className="px-3 py-1.5 text-xs font-semibold border border-[#D1CEC5] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                    >
                      {slide.active ? 'إخفاء' : 'تفعيل'}
                    </button>
                    {draft.authShowcaseSlides.length > 1 && (
                      <button
                        type="button"
                        aria-label={`حذف الشريحة ${idx + 1}`}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            authShowcaseSlides: draft.authShowcaseSlides.filter(
                              (s) => s.id !== slide.id
                            ),
                          })
                        }
                        className="p-2 text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    type="text"
                    aria-label={`وصف الشريحة ${idx + 1}`}
                    value={slide.caption}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        authShowcaseSlides: draft.authShowcaseSlides.map((s) =>
                          s.id === slide.id ? { ...s, caption: e.target.value } : s
                        ),
                      })
                    }
                    className="px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                  />
                  <ImageFieldWithUpload
                    id={`cms-slide-src-${slide.id}`}
                    label={`صورة الشريحة #${idx + 1}`}
                    value={slide.src}
                    onChange={(nextUrl) =>
                      setDraft({
                        ...draft,
                        authShowcaseSlides: draft.authShowcaseSlides.map((s) =>
                          s.id === slide.id ? { ...s, src: nextUrl } : s
                        ),
                      })
                    }
                    onError={setErrorMsg}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBTAB 4: Main Interfaces Copy & Cover Photos */}
      {subTab === 'interfaces' && (
        <div className="space-y-6">
          {/* Storefront Hero Control */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-[#121619] border-b border-[#E2DFD7] pb-3">
              1. واجهة المتاجر والمهن (الواجهة الرئيسية Hero)
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="cms-sf-kicker"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  السطر التمهيدي فوق العنوان (Kicker)
                </label>
                <input
                  id="cms-sf-kicker"
                  type="text"
                  value={draft.storefrontKicker}
                  onChange={(e) =>
                    setDraft({ ...draft, storefrontKicker: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div>
                <label
                  htmlFor="cms-sf-cta"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  نص الزر الرئيسي
                </label>
                <input
                  id="cms-sf-cta"
                  type="text"
                  value={draft.storefrontPrimaryCta}
                  onChange={(e) =>
                    setDraft({ ...draft, storefrontPrimaryCta: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="cms-sf-headline"
                className="block text-xs font-semibold text-[#121619] mb-1"
              >
                العنوان الرئيسي الكبير
              </label>
              <input
                id="cms-sf-headline"
                type="text"
                value={draft.storefrontHeadline}
                onChange={(e) =>
                  setDraft({ ...draft, storefrontHeadline: e.target.value })
                }
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="cms-sf-desc"
                className="block text-xs font-semibold text-[#121619] mb-1"
              >
                الوصف التفصيلي في واجهة المتاجر
              </label>
              <textarea
                id="cms-sf-desc"
                rows={2}
                value={draft.storefrontDescription}
                onChange={(e) =>
                  setDraft({ ...draft, storefrontDescription: e.target.value })
                }
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="cms-sf-promo"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  نص كود الخصم المعروض للعميل
                </label>
                <input
                  id="cms-sf-promo"
                  type="text"
                  value={draft.storefrontPromoBadgeText}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      storefrontPromoBadgeText: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <ImageFieldWithUpload
                id="cms-sf-hero-img"
                label="صورة الغلاف الرئيسية لواجهة المتاجر"
                value={draft.storefrontHeroImage}
                onChange={(storefrontHeroImage) =>
                  setDraft({ ...draft, storefrontHeroImage })
                }
                onError={setErrorMsg}
              />
            </div>

            <div className="space-y-2 pt-2 border-t border-[#E2DFD7]">
              <div className="text-xs font-bold text-[#121619]">
                مؤشرات الثقة الثلاثة أسفل العنوان الرئيسي
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {draft.storefrontTrustStats.map((stat, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-2"
                  >
                    <input
                      type="text"
                      aria-label={`قيمة المؤشر ${idx + 1}`}
                      value={stat.value}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          storefrontTrustStats: draft.storefrontTrustStats.map(
                            (st, i) =>
                              i === idx ? { ...st, value: e.target.value } : st
                          ),
                        })
                      }
                      placeholder="القيمة (مثال: 22 محافظة)"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#D1CEC5] rounded-lg font-bold"
                    />
                    <input
                      type="text"
                      aria-label={`وصف المؤشر ${idx + 1}`}
                      value={stat.label}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          storefrontTrustStats: draft.storefrontTrustStats.map(
                            (st, i) =>
                              i === idx ? { ...st, label: e.target.value } : st
                          ),
                        })
                      }
                      placeholder="الوصف"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Direct Transport, Haraj, Real Estate Interfaces */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Transport */}
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3.5">
              <h3 className="text-sm font-bold text-[#121619] border-b border-[#E2DFD7] pb-2.5">
                2. واجهة النقل المباشر والشحن
              </h3>
              <div>
                <label
                  htmlFor="cms-tr-kicker"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  الشريط العلوي
                </label>
                <input
                  id="cms-tr-kicker"
                  type="text"
                  value={draft.transportKicker}
                  onChange={(e) =>
                    setDraft({ ...draft, transportKicker: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="cms-tr-title"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  العنوان الرئيسي
                </label>
                <input
                  id="cms-tr-title"
                  type="text"
                  value={draft.transportTitle}
                  onChange={(e) =>
                    setDraft({ ...draft, transportTitle: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="cms-tr-sub"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  الوصف
                </label>
                <textarea
                  id="cms-tr-sub"
                  rows={2}
                  value={draft.transportSubtitle}
                  onChange={(e) =>
                    setDraft({ ...draft, transportSubtitle: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
              <ImageFieldWithUpload
                id="cms-tr-img"
                label="صورة غلاف واجهة النقل (اختياري)"
                value={draft.transportBannerImage}
                onChange={(transportBannerImage) =>
                  setDraft({ ...draft, transportBannerImage })
                }
                onError={setErrorMsg}
              />
            </div>

            {/* Haraj */}
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3.5">
              <h3 className="text-sm font-bold text-[#121619] border-b border-[#E2DFD7] pb-2.5">
                3. واجهة سوق الحراج
              </h3>
              <div>
                <label
                  htmlFor="cms-hr-kicker"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  الشريط العلوي
                </label>
                <input
                  id="cms-hr-kicker"
                  type="text"
                  value={draft.harajKicker}
                  onChange={(e) =>
                    setDraft({ ...draft, harajKicker: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="cms-hr-title"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  العنوان الرئيسي
                </label>
                <input
                  id="cms-hr-title"
                  type="text"
                  value={draft.harajTitle}
                  onChange={(e) =>
                    setDraft({ ...draft, harajTitle: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="cms-hr-sub"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  الوصف
                </label>
                <textarea
                  id="cms-hr-sub"
                  rows={2}
                  value={draft.harajSubtitle}
                  onChange={(e) =>
                    setDraft({ ...draft, harajSubtitle: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
              <ImageFieldWithUpload
                id="cms-hr-img"
                label="صورة غلاف واجهة الحراج (اختياري)"
                value={draft.harajBannerImage}
                onChange={(harajBannerImage) =>
                  setDraft({ ...draft, harajBannerImage })
                }
                onError={setErrorMsg}
              />
            </div>

            {/* Real Estate */}
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3.5">
              <h3 className="text-sm font-bold text-[#121619] border-b border-[#E2DFD7] pb-2.5">
                4. واجهة سوق العقارات
              </h3>
              <div>
                <label
                  htmlFor="cms-re-kicker"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  الشريط العلوي
                </label>
                <input
                  id="cms-re-kicker"
                  type="text"
                  value={draft.realEstateKicker}
                  onChange={(e) =>
                    setDraft({ ...draft, realEstateKicker: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="cms-re-title"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  العنوان الرئيسي
                </label>
                <input
                  id="cms-re-title"
                  type="text"
                  value={draft.realEstateTitle}
                  onChange={(e) =>
                    setDraft({ ...draft, realEstateTitle: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="cms-re-sub"
                  className="block text-xs font-semibold text-[#121619] mb-1"
                >
                  الوصف
                </label>
                <textarea
                  id="cms-re-sub"
                  rows={2}
                  value={draft.realEstateSubtitle}
                  onChange={(e) =>
                    setDraft({ ...draft, realEstateSubtitle: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>
              <ImageFieldWithUpload
                id="cms-re-img"
                label="صورة خلفية واجهة العقارات (اختياري)"
                value={draft.realEstateBannerImage}
                onChange={(realEstateBannerImage) =>
                  setDraft({ ...draft, realEstateBannerImage })
                }
                onError={setErrorMsg}
              />
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 5: Engagement Hub, Today's Pick, Stories & Flash Deals */}
      {subTab === 'engagement_hub' && (
        <EngagementHubCmsTab
          draft={draft}
          onUpdateDraft={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
          onSave={async () => {
            await persistDraft(draft, 'تم حفظ ونشر إعدادات مختارات كنز اليوم بنجاح.');
          }}
          saving={saving}
          onStatus={(msg) => {
            setStatusMsg(msg);
            setTimeout(() => setStatusMsg(''), 5000);
          }}
          onError={(msg) => {
            setErrorMsg(msg);
            setTimeout(() => setErrorMsg(''), 6000);
          }}
        />
      )}
    </div>
  );
};
