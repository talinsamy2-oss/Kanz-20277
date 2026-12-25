import type {
  InterfacePromoBanner,
  PromoBannerPlacement,
  PromoBannerTargetSection,
  PromoBannerTone,
  SiteContentConfig,
  SiteShowcaseSlide,
  SiteTrustStat,
  TodayPickConfig,
} from '../types/platform';
import { sanitizeStorefrontPresentationSettings } from './storefrontLayoutEngine';

export const DEFAULT_SITE_CONTENT: SiteContentConfig = {
  siteName: 'كنز اليمن',
  siteTagline: 'التجارة، العقارات، الحراج، النقل، والخدمات الحرفية',
  siteLogoUrl: '/icon.svg',
  supportPhone: '770338281',
  supportEmail: 'support@kanz-ye.com',
  supportAddress: 'صنعاء · أمانة العاصمة · تغطية 22 محافظة يمنية',
  footerAboutText:
    'كنز اليمن - بوابتك الشاملة للتجارة، العقارات، الحراج، النقل، والخدمات الحرفية بنظام ضمان مالي يحفظ حقوق جميع الأطراف.',
  footerCopyright: '© 2026 كنز اليمن — جميع الحقوق محفوظة',
  showFooter: true,
  showPromoBanners: true,
  announcementEnabled: false,
  announcementText:
    'استخدم كود KANZ10 للحصول على خصم 10% على طلبات المتاجر، أو أعلن عن عقارك الآن بظهور فوري بعد تأكيد الحوالة.',
  announcementLinkLabel: 'تصفح العروض',
  announcementLinkSection: 'storefront',
  announcementTone: 'emerald',
  authHeadline: 'كنز اليمن',
  authSubtitle: 'بوابتك الشاملة للتجارة والخدمات المتكاملة',
  authLoginTitle: 'تسجيل الدخول',
  authLoginSubtitle: 'أدخل اسم المستخدم أو رقم الجوال وكلمة المرور للدخول إلى واجهتك',
  authShowcaseSlides: [
    {
      id: 'slide-1',
      src: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
      caption: 'كنز اليمن · التجارة، العقارات، الحراج، النقل، والخدمات الحرفية',
      active: true,
    },
    {
      id: 'slide-2',
      src: '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
      caption: 'البن اليمني الأصيل والمحامص المختصة مباشرة إلى بابك',
      active: true,
    },
    {
      id: 'slide-3',
      src: '/src/assets/images/store_sidr_honey_1794956799738.jpg',
      caption: 'مناحل العسل والمنتجات الطبيعية بضمان الجودة والتسليم',
      active: true,
    },
    {
      id: 'slide-4',
      src: '/src/assets/images/store_tech_craft_1794956799799.jpg',
      caption: 'الخدمات الهندسية وأصحاب المهن الموثوقين في مديريتك',
      active: true,
    },
  ],
  storefrontKicker: 'كنز اليمن · شبكة التجارة والخدمات الموثوقة في جميع محافظات اليمن الـ 22',
  storefrontHeadline: 'بوابتك الشاملة للتجارة والخدمات في اليمن، بضمان مالي وتتبع حي حتى بابك',
  storefrontDescription:
    'اطلب من متاجر البن والعسل والتموين أو احجز أمهر الفنيين والحرفيين في مديريتك. نحفظ حقك عبر نظام الضمان المالي والمحافظ الإلكترونية وبوابات الدفع المعتمدة حتى تأكيد الاستلام.',
  storefrontHeroImage: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
  storefrontPrimaryCta: 'تصفح المتاجر والمهن',
  storefrontPromoBadgeText: 'KANZ10 (خصم 10%)',
  storefrontTrustStats: [
    { value: '22 محافظة', label: 'تغطية كاملة لـ 333 مديرية' },
    { value: '100% ضمان', label: 'حجز المبلغ حتى التسليم' },
    { value: '7+ بوابات', label: 'جيب · ون كاش · فلوسك · كاش' },
  ],
  appShellMode: 'sidebar_rail',
  platformSurfaceTheme: 'porcelain_pro',
  platformCardStyle: 'soft_modern',
  adminWorkspaceMode: 'categorized_sidebar',
  storefrontDisplayStyle: 'classic_heritage',
  storefrontColorPalette: 'kanz_emerald',
  storesSectionLayout: 'grid_4',
  defaultCatalogLayout: 'grid_cards',
  harajLayoutMode: 'modern_cards',
  realEstateLayoutMode: 'property_grid',
  transportLayoutMode: 'split_cockpit',
  showHeroSection: true,
  showCategoryBar: true,
  allowVisitorLayoutSwitch: true,
  defaultZoomPercent: 100,
  defaultDisplayFit: 'auto_fit',
  defaultBottomNavEnabled: true,
  defaultBottomNavItems: ['storefront', 'haraj', 'real_estate', 'transport', 'tracking', 'portal'],
  activeComprehensiveTheme: 'yemen_emerald_clean',
  storefrontSectionOrder: ['hero', 'categories', 'products', 'trust', 'engagement_hub', 'stores', 'promo_banners'],
  hiddenSections: [],
  uiDensity: 'balanced',
  gridColumns: 4,
  cardElements: {
    showImage: true,
    showLocation: true,
    showRatingOrViews: true,
    showSecondaryPrice: true,
    showQuickAction: true,
    showVerifiedBadge: true,
  },
  transportKicker: 'خدمة النقل المباشر والشحن الذكي في كنز اليمن',
  transportTitle: 'اطلب سائق توصيل أو وسيلة شحن داخل المدينة وبين المحافظات',
  transportSubtitle:
    'تسعير تقديري فوري أو استقبال عروض أسعار من الكباتن الموثقين · تغطية 22 محافظة و333 مديرية · حماية مالية بالضمان',
  transportBannerImage: '',
  harajKicker: 'سوق حراج كنز اليمن — مستخدم وجديد',
  harajTitle: 'اعرض سيارتك أو أثاثك أو أجهزتك للبيع فوراً وتفاوض مع شحن مباشر',
  harajSubtitle:
    'نشر فوري لإعلانات المستخدم والجديد · تفاوض مباشر أو شراء بالضمان المالي · اطلب سائقاً لشحن أي سلعة بضغطة زر',
  harajBannerImage: '',
  realEstateKicker: 'شبكة إعلانات العقارات والإيجارات في اليمن',
  realEstateTitle: 'سوق العقارات، الشقق، المحلات، والمخازن',
  realEstateSubtitle:
    'تصفح مئات العقارات للإيجار والاستثمار في مختلف المحافظات مع صور متعددة وفيديوهات ومواقع دقيقة ومدة عرض قابلة للتجديد.',
  realEstateBannerImage: '',
  promotionalBanners: [
    {
      id: 'banner-transport-promo',
      title: 'شحن مباشر وتوصيل طرود بين المحافظات',
      subtitle:
        'اطلب دراجة، سيارة، دينا، أو شاحنة عبر التسعير الفوري أو عروض السائقين الموثقين.',
      badgeText: 'نقل فوري',
      imageUrl: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
      ctaLabel: 'اطلب توصيلاً الآن',
      targetSection: 'transport',
      placement: 'storefront',
      tone: 'emerald',
      active: true,
      sortOrder: 1,
    },
    {
      id: 'banner-realestate-promo',
      title: 'أعلن عن شقتك أو محلك أو مخزنك بالصور والفيديو والخريطة',
      subtitle:
        'إعلانات عقارية موثقة تظهر لجميع العملاء والباحثين عن الإيجار والاستثمار في اليمن.',
      badgeText: 'سوق العقارات',
      imageUrl: '',
      ctaLabel: 'تصفح أو أضف عقارك',
      targetSection: 'real_estate',
      placement: 'storefront',
      tone: 'dark',
      active: true,
      sortOrder: 2,
    },
  ],
  todayPick: {
    enabled: true,
    badgeText: 'مختارات كنز اليوم',
    productId: '',
    storeId: '',
    customTitle: '',
    customDescription: '',
    customImage: '',
    ctaLabel: 'استعرض العرض',
  },
};

const VALID_TARGET_SECTIONS: PromoBannerTargetSection[] = [
  'storefront',
  'transport',
  'haraj',
  'real_estate',
  'tracking',
  'external',
];

const VALID_PLACEMENTS: PromoBannerPlacement[] = [
  'all',
  'storefront',
  'transport',
  'haraj',
  'real_estate',
  'auth',
];

const VALID_TONES: PromoBannerTone[] = ['emerald', 'dark', 'amber'];

const MAX_DATA_URL_LENGTH = 1_500_000;

export function sanitizeSafeMediaUrl(url: unknown, fallback = ''): string {
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) return fallback;
    return trimmed.slice(0, 500);
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.slice(0, 2000);
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(trimmed)) {
    return trimmed.length <= MAX_DATA_URL_LENGTH ? trimmed : fallback;
  }
  return fallback;
}

export function sanitizeSafeLinkUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.slice(0, 2000);
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed.slice(0, 500);
  }
  return '';
}

function cleanText(val: unknown, fallback: string, maxLen = 400): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

function cleanOptionalText(val: unknown, fallback = '', maxLen = 400): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

export function mergeSiteContent(
  partial?: Partial<SiteContentConfig> | null
): SiteContentConfig {
  const base = DEFAULT_SITE_CONTENT;
  if (!partial || typeof partial !== 'object') {
    return structuredClone(base);
  }

  const slides: SiteShowcaseSlide[] = Array.isArray(partial.authShowcaseSlides)
    ? partial.authShowcaseSlides
        .map((s, idx) => {
          const src = sanitizeSafeMediaUrl(s?.src, '');
          if (!src) return null;
          return {
            id: cleanText(s?.id, `slide-${idx + 1}`, 80),
            src,
            caption: cleanText(s?.caption, base.siteName, 200),
            active: s?.active !== false,
          };
        })
        .filter((s): s is SiteShowcaseSlide => s !== null)
    : structuredClone(base.authShowcaseSlides);

  const trustStats: SiteTrustStat[] =
    Array.isArray(partial.storefrontTrustStats) &&
    partial.storefrontTrustStats.length > 0
      ? partial.storefrontTrustStats.slice(0, 3).map((stat, idx) => ({
          value: cleanText(
            stat?.value,
            base.storefrontTrustStats[idx]?.value || '',
            60
          ),
          label: cleanText(
            stat?.label,
            base.storefrontTrustStats[idx]?.label || '',
            100
          ),
        }))
      : structuredClone(base.storefrontTrustStats);

  const banners: InterfacePromoBanner[] = Array.isArray(
    partial.promotionalBanners
  )
    ? partial.promotionalBanners
        .map((b, idx): InterfacePromoBanner | null => {
          const title = cleanOptionalText(b?.title, '', 160);
          if (!title) return null;
          const targetSection = VALID_TARGET_SECTIONS.includes(
            b?.targetSection as PromoBannerTargetSection
          )
            ? (b.targetSection as PromoBannerTargetSection)
            : 'storefront';
          const placement = VALID_PLACEMENTS.includes(
            b?.placement as PromoBannerPlacement
          )
            ? (b.placement as PromoBannerPlacement)
            : 'all';
          const tone = VALID_TONES.includes(b?.tone as PromoBannerTone)
            ? (b.tone as PromoBannerTone)
            : 'emerald';

          const size = ['compact', 'normal', 'hero_large', 'sidebar_card'].includes(
            String(b?.size)
          )
            ? (b.size as InterfacePromoBanner['size'])
            : 'normal';

          const stylePreset = [
            'modern_flat',
            'gradient_glow',
            'glassmorphism',
            'bordered_classic',
          ].includes(String(b?.stylePreset))
            ? (b.stylePreset as InterfacePromoBanner['stylePreset'])
            : 'modern_flat';

          const expiresAtStr =
            typeof b?.expiresAt === 'string' && b.expiresAt.trim()
              ? b.expiresAt.trim()
              : undefined;

          return {
            id: cleanText(b?.id, `banner-${idx + 1}`, 80),
            title,
            subtitle: cleanOptionalText(b?.subtitle, '', 320),
            badgeText: cleanOptionalText(b?.badgeText, '', 60) || undefined,
            imageUrl: sanitizeSafeMediaUrl(b?.imageUrl, '') || undefined,
            ctaLabel: cleanText(b?.ctaLabel, 'اعرف المزيد', 60),
            targetSection,
            targetStoreId: cleanOptionalText(b?.targetStoreId, '', 80) || undefined,
            targetProductId: cleanOptionalText(b?.targetProductId, '', 80) || undefined,
            targetCategoryId: cleanOptionalText(b?.targetCategoryId, '', 80) || undefined,
            externalUrl:
              targetSection === 'external'
                ? sanitizeSafeLinkUrl(b?.externalUrl) || undefined
                : undefined,
            placement,
            tone,
            size,
            stylePreset,
            expiresAt: expiresAtStr,
            active: b?.active !== false,
            sortOrder:
              typeof b?.sortOrder === 'number' && Number.isFinite(b.sortOrder)
                ? Math.max(0, Math.min(999, Math.round(b.sortOrder)))
                : idx + 1,
          };
        })
        .filter((b): b is InterfacePromoBanner => b !== null)
    : structuredClone(base.promotionalBanners);

  const announcementTone = VALID_TONES.includes(
    partial.announcementTone as PromoBannerTone
  )
    ? (partial.announcementTone as PromoBannerTone)
    : base.announcementTone;

  const announcementLinkSection = VALID_TARGET_SECTIONS.includes(
    partial.announcementLinkSection as PromoBannerTargetSection
  )
    ? (partial.announcementLinkSection as PromoBannerTargetSection)
    : base.announcementLinkSection;

  return {
    siteName: cleanText(partial.siteName, base.siteName, 80),
    siteTagline: cleanText(partial.siteTagline, base.siteTagline, 160),
    siteLogoUrl: sanitizeSafeMediaUrl(
      partial.siteLogoUrl,
      base.siteLogoUrl
    ) || base.siteLogoUrl,
    supportPhone: cleanOptionalText(
      partial.supportPhone,
      base.supportPhone,
      40
    ),
    supportEmail: cleanOptionalText(
      partial.supportEmail,
      base.supportEmail,
      120
    ),
    supportAddress: cleanOptionalText(
      partial.supportAddress,
      base.supportAddress,
      200
    ),
    footerAboutText: cleanOptionalText(
      partial.footerAboutText,
      base.footerAboutText,
      400
    ),
    footerCopyright: cleanOptionalText(
      partial.footerCopyright,
      base.footerCopyright,
      160
    ),
    showFooter:
      typeof partial.showFooter === 'boolean'
        ? partial.showFooter
        : base.showFooter,
    showPromoBanners:
      typeof partial.showPromoBanners === 'boolean'
        ? partial.showPromoBanners
        : base.showPromoBanners,
    announcementEnabled:
      typeof partial.announcementEnabled === 'boolean'
        ? partial.announcementEnabled
        : base.announcementEnabled,
    announcementText: cleanOptionalText(
      partial.announcementText,
      base.announcementText,
      300
    ),
    announcementLinkLabel: cleanOptionalText(
      partial.announcementLinkLabel,
      base.announcementLinkLabel,
      60
    ),
    announcementLinkSection,
    announcementTone,
    authHeadline: cleanText(partial.authHeadline, base.authHeadline, 80),
    authSubtitle: cleanText(partial.authSubtitle, base.authSubtitle, 160),
    authLoginTitle: cleanText(partial.authLoginTitle, base.authLoginTitle, 80),
    authLoginSubtitle: cleanText(
      partial.authLoginSubtitle,
      base.authLoginSubtitle,
      200
    ),
    authShowcaseSlides:
      slides.length > 0 ? slides : structuredClone(base.authShowcaseSlides),
    storefrontKicker: cleanText(
      partial.storefrontKicker,
      base.storefrontKicker,
      180
    ),
    storefrontHeadline: cleanText(
      partial.storefrontHeadline,
      base.storefrontHeadline,
      200
    ),
    storefrontDescription: cleanText(
      partial.storefrontDescription,
      base.storefrontDescription,
      500
    ),
    storefrontHeroImage:
      sanitizeSafeMediaUrl(
        partial.storefrontHeroImage,
        base.storefrontHeroImage
      ) || base.storefrontHeroImage,
    storefrontPrimaryCta: cleanText(
      partial.storefrontPrimaryCta,
      base.storefrontPrimaryCta,
      60
    ),
    storefrontPromoBadgeText: cleanOptionalText(
      partial.storefrontPromoBadgeText,
      base.storefrontPromoBadgeText,
      80
    ),
    storefrontTrustStats: trustStats,
    ...sanitizeStorefrontPresentationSettings(partial, base),
    transportKicker: cleanText(
      partial.transportKicker,
      base.transportKicker,
      160
    ),
    transportTitle: cleanText(partial.transportTitle, base.transportTitle, 200),
    transportSubtitle: cleanText(
      partial.transportSubtitle,
      base.transportSubtitle,
      400
    ),
    transportBannerImage: sanitizeSafeMediaUrl(
      partial.transportBannerImage,
      base.transportBannerImage
    ),
    harajKicker: cleanText(partial.harajKicker, base.harajKicker, 160),
    harajTitle: cleanText(partial.harajTitle, base.harajTitle, 200),
    harajSubtitle: cleanText(partial.harajSubtitle, base.harajSubtitle, 400),
    harajBannerImage: sanitizeSafeMediaUrl(
      partial.harajBannerImage,
      base.harajBannerImage
    ),
    realEstateKicker: cleanText(
      partial.realEstateKicker,
      base.realEstateKicker,
      160
    ),
    realEstateTitle: cleanText(
      partial.realEstateTitle,
      base.realEstateTitle,
      200
    ),
    realEstateSubtitle: cleanText(
      partial.realEstateSubtitle,
      base.realEstateSubtitle,
      400
    ),
    realEstateBannerImage: sanitizeSafeMediaUrl(
      partial.realEstateBannerImage,
      base.realEstateBannerImage
    ),
    promotionalBanners: banners,
    todayPick: {
      enabled:
        typeof partial.todayPick?.enabled === 'boolean'
          ? partial.todayPick.enabled
          : base.todayPick?.enabled ?? true,
      badgeText: cleanOptionalText(
        partial.todayPick?.badgeText,
        base.todayPick?.badgeText || 'مختارات كنز اليوم',
        80
      ),
      productId: cleanOptionalText(partial.todayPick?.productId, '', 100),
      storeId: cleanOptionalText(partial.todayPick?.storeId, '', 100),
      customTitle: cleanOptionalText(partial.todayPick?.customTitle, '', 180),
      customDescription: cleanOptionalText(
        partial.todayPick?.customDescription,
        '',
        300
      ),
      customImage: sanitizeSafeMediaUrl(partial.todayPick?.customImage, ''),
      ctaLabel: cleanOptionalText(
        partial.todayPick?.ctaLabel,
        base.todayPick?.ctaLabel || 'استعرض العرض',
        40
      ),
    },
  };
}

export function sanitizeSiteContentInput(
  incoming: unknown,
  existing?: SiteContentConfig | null
): SiteContentConfig {
  const base = mergeSiteContent(existing);
  if (!incoming || typeof incoming !== 'object') {
    return base;
  }
  const mergedInput = {
    ...base,
    ...(incoming as Partial<SiteContentConfig>),
  };
  return mergeSiteContent(mergedInput);
}

export function getBannersForPlacement(
  content: SiteContentConfig,
  placement: PromoBannerPlacement
): InterfacePromoBanner[] {
  if (!content.showPromoBanners) return [];
  const nowMs = Date.now();
  return [...(content.promotionalBanners || [])]
    .filter((b) => {
      if (!b.active) return false;
      if (b.placement !== 'all' && b.placement !== placement) return false;
      if (b.expiresAt) {
        const expTime = new Date(b.expiresAt).getTime();
        if (Number.isFinite(expTime) && expTime < nowMs) {
          return false; // expired
        }
      }
      return true;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function getActiveShowcaseSlides(
  content: SiteContentConfig
): SiteShowcaseSlide[] {
  const active = (content.authShowcaseSlides || []).filter((s) => s.active);
  return active.length > 0
    ? active
    : structuredClone(DEFAULT_SITE_CONTENT.authShowcaseSlides);
}
