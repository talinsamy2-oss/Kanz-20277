import type {
  FlashOfferBannerConfig,
  InterfacePromoBanner,
  PlatformCouponCode,
  PromoBannerPlacement,
  PromoBannerTargetSection,
  PromoBannerTone,
  PromoVideoReel,
  SiteContentConfig,
  SiteShowcaseSlide,
  SiteTrustStat,
  StorefrontHeroSlide,
  TodayPickConfig,
} from '../types/platform';
import { sanitizeStorefrontPresentationSettings } from './storefrontLayoutEngine';
import { DEFAULT_FLOATING_BUTTONS } from './floatingButtonsConfig';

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
  floatingButtons: DEFAULT_FLOATING_BUTTONS,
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
  heroAutoplaySeconds: 6,
  heroSlides: [
    {
      id: 'slide-main',
      title: 'بوابتك الشاملة للتجارة والخدمات في اليمن، بضمان مالي وتتبع حي حتى بابك',
      subtitle:
        'اطلب من متاجر البن والعسل والتموين أو احجز أمهر الفنيين والحرفيين في مديريتك. نحفظ حقك عبر نظام الضمان المالي والمحافظ الإلكترونية وبوابات الدفع المعتمدة حتى تأكيد الاستلام.',
      ctaLabel: 'تصفح المتاجر والمهن',
      imageUrl: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
      targetSection: 'storefront',
      active: true,
      sortOrder: 1,
    },
    {
      id: 'slide-honey',
      title: 'عسل سدر وبن يمني أصيل',
      subtitle: 'منتجات طبيعية مختارة مباشرة من المزارع والمناحل الموثّقة.',
      ctaLabel: 'استكشف المختارات',
      imageUrl: '/src/assets/images/store_sidr_honey_1794956799738.jpg',
      targetSection: 'storefront',
      searchQuery: 'عسل',
      active: true,
      sortOrder: 2,
    },
    {
      id: 'slide-mocha',
      title: 'محاصيل البن والمشروبات',
      subtitle: 'تحميص طازج من أجود مزارع اليمن مع توصيل سريع لجميع المحافظات.',
      ctaLabel: 'تسوّق البن',
      imageUrl: '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
      targetSection: 'storefront',
      searchQuery: 'بن',
      active: true,
      sortOrder: 3,
    },
    {
      id: 'slide-offers',
      title: 'عروض حصرية وخصومات يومية',
      subtitle: 'تابع القصص الحية وعروض الفلاش من المتاجر المعتمدة.',
      ctaLabel: 'شاهد العروض',
      imageUrl: '/src/assets/images/cat_yemen_perfume_1797884523899.jpg',
      targetSection: 'storefront',
      active: true,
      sortOrder: 4,
    },
  ],
  coupons: [
    {
      id: 'coupon-kanz10',
      code: 'KANZ10',
      title: 'خصم ترحيبي 10% على طلبات المتاجر',
      discountType: 'percent',
      discountValue: 10,
      minOrderAmount: 2000,
      maxDiscountAmount: 5000,
      audience: 'all',
      active: true,
    },
    {
      id: 'coupon-friday',
      code: 'JUMAH15',
      title: 'عرض الجمعة 15% على الطلبات المختارة',
      discountType: 'percent',
      discountValue: 15,
      minOrderAmount: 5000,
      maxDiscountAmount: 7500,
      audience: 'customer',
      active: false,
    },
  ],
  promoVideos: [],
  flashOfferBanner: {
    enabled: false,
    badgeText: 'عرض فلاش',
    title: 'خصم خاص لفترة محدودة على المتاجر الموثقة',
    subtitle: 'استخدم كود الخصم قبل انتهاء العداد واستمتع بضمان فحص الصندوق 24 ساعة.',
    couponCode: 'KANZ10',
    ctaLabel: 'تسوّق العرض',
    targetSection: 'storefront',
    tone: 'amber',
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

export function sanitizeSafeVideoUrl(url: unknown): string {
  return sanitizeSafeLinkUrl(url);
}

export function extractYouTubeEmbedUrl(rawUrl: string): string | null {
  const safe = sanitizeSafeVideoUrl(rawUrl);
  if (!safe) return null;
  try {
    const u = new URL(safe, 'https://kanz-ye.com');
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\/+/, '').split('/')[0];
      return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0` : null;
    }
    if (host.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${encodeURIComponent(v)}?autoplay=1&rel=0`;
      const parts = u.pathname.split('/').filter(Boolean);
      const idx = parts.findIndex((p) => p === 'embed' || p === 'shorts');
      if (idx >= 0 && parts[idx + 1]) {
        return `https://www.youtube.com/embed/${encodeURIComponent(parts[idx + 1])}?autoplay=1&rel=0`;
      }
    }
  } catch {
    return null;
  }
  return null;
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
    heroAutoplaySeconds: Math.max(
      3,
      Math.min(
        15,
        Math.round(
          typeof partial.heroAutoplaySeconds === 'number' && Number.isFinite(partial.heroAutoplaySeconds)
            ? partial.heroAutoplaySeconds
            : base.heroAutoplaySeconds ?? 6
        )
      )
    ),
    heroSlides: Array.isArray(partial.heroSlides)
      ? partial.heroSlides
          .map((s, idx): StorefrontHeroSlide | null => {
            const title = cleanText(s?.title, '', 160);
            const imageUrl = sanitizeSafeMediaUrl(s?.imageUrl, '');
            if (!title || !imageUrl) return null;
            const searchQuery = cleanOptionalText(s?.searchQuery, '', 60);
            const externalUrl = sanitizeSafeLinkUrl(s?.externalUrl);
            return {
              id: cleanText(s?.id, `hero-slide-${idx + 1}`, 80),
              title,
              subtitle: cleanOptionalText(s?.subtitle, '', 320),
              ctaLabel: cleanText(s?.ctaLabel, 'تصفح الآن', 40),
              imageUrl,
              targetSection: VALID_TARGET_SECTIONS.includes(s?.targetSection as PromoBannerTargetSection)
                ? (s.targetSection as PromoBannerTargetSection)
                : 'storefront',
              ...(searchQuery ? { searchQuery } : {}),
              ...(externalUrl ? { externalUrl } : {}),
              active: s?.active !== false,
              sortOrder:
                typeof s?.sortOrder === 'number' && Number.isFinite(s.sortOrder)
                  ? Math.round(s.sortOrder)
                  : idx + 1,
            };
          })
          .filter((x): x is StorefrontHeroSlide => x !== null)
          .slice(0, 12)
      : structuredClone(base.heroSlides || []),
    coupons: Array.isArray(partial.coupons)
      ? partial.coupons
          .map((c, idx): PlatformCouponCode | null => {
            const code = cleanOptionalText(c?.code, '', 32)
              .replace(/\s+/g, '')
              .toUpperCase();
            if (!code) return null;
            const discountType: 'percent' | 'fixed' =
              c?.discountType === 'fixed' ? 'fixed' : 'percent';
            const rawVal = Number(c?.discountValue);
            const discountValue = Number.isFinite(rawVal)
              ? discountType === 'percent'
                ? Math.max(1, Math.min(90, Math.round(rawVal)))
                : Math.max(50, Math.min(500_000, Math.round(rawVal)))
              : discountType === 'percent'
                ? 10
                : 500;
            const minOrderAmount =
              typeof c?.minOrderAmount === 'number' && c.minOrderAmount > 0
                ? Math.round(c.minOrderAmount)
                : undefined;
            const maxDiscountAmount =
              typeof c?.maxDiscountAmount === 'number' && c.maxDiscountAmount > 0
                ? Math.round(c.maxDiscountAmount)
                : undefined;
            const maxUses =
              typeof c?.maxUses === 'number' && c.maxUses > 0
                ? Math.round(c.maxUses)
                : undefined;
            const usedCount =
              typeof c?.usedCount === 'number' && c.usedCount >= 0
                ? Math.round(c.usedCount)
                : undefined;
            const expiresAt = cleanOptionalText(c?.expiresAt, '', 40) || undefined;
            const audience: 'all' | 'customer' | 'merchant' =
              c?.audience === 'customer' || c?.audience === 'merchant' ? c.audience : 'all';
            return {
              id: cleanText(c?.id, `coupon-${idx + 1}`, 80),
              code,
              title: cleanText(c?.title, `خصم ${code}`, 120),
              discountType,
              discountValue,
              ...(minOrderAmount !== undefined ? { minOrderAmount } : {}),
              ...(maxDiscountAmount !== undefined ? { maxDiscountAmount } : {}),
              ...(maxUses !== undefined ? { maxUses } : {}),
              ...(usedCount !== undefined ? { usedCount } : {}),
              ...(expiresAt ? { expiresAt } : {}),
              audience,
              active: c?.active !== false,
            };
          })
          .filter((x): x is PlatformCouponCode => x !== null)
          .slice(0, 40)
      : structuredClone(base.coupons || []),
    promoVideos: Array.isArray(partial.promoVideos)
      ? partial.promoVideos
          .map((v, idx): PromoVideoReel | null => {
            const title = cleanText(v?.title, '', 120);
            const videoUrl = sanitizeSafeVideoUrl(v?.videoUrl);
            if (!title || !videoUrl) return null;
            const description = cleanOptionalText(v?.description, '', 260) || undefined;
            const thumbnailUrl = sanitizeSafeMediaUrl(v?.thumbnailUrl, '') || undefined;
            const badgeText = cleanOptionalText(v?.badgeText, '', 40) || undefined;
            return {
              id: cleanText(v?.id, `video-${idx + 1}`, 80),
              title,
              ...(description ? { description } : {}),
              videoUrl,
              ...(thumbnailUrl ? { thumbnailUrl } : {}),
              ...(badgeText ? { badgeText } : {}),
              targetSection: VALID_TARGET_SECTIONS.includes(v?.targetSection as PromoBannerTargetSection)
                ? (v.targetSection as PromoBannerTargetSection)
                : 'storefront',
              active: v?.active !== false,
              sortOrder:
                typeof v?.sortOrder === 'number' && Number.isFinite(v.sortOrder)
                  ? Math.round(v.sortOrder)
                  : idx + 1,
            };
          })
          .filter((x): x is PromoVideoReel => x !== null)
          .slice(0, 20)
      : structuredClone(base.promoVideos || []),
    flashOfferBanner: {
      enabled:
        typeof partial.flashOfferBanner?.enabled === 'boolean'
          ? partial.flashOfferBanner.enabled
          : base.flashOfferBanner?.enabled ?? false,
      badgeText: cleanText(
        partial.flashOfferBanner?.badgeText,
        base.flashOfferBanner?.badgeText || 'عرض فلاش',
        40
      ),
      title: cleanText(
        partial.flashOfferBanner?.title,
        base.flashOfferBanner?.title || 'خصم خاص لفترة محدودة',
        140
      ),
      subtitle: cleanOptionalText(
        partial.flashOfferBanner?.subtitle,
        base.flashOfferBanner?.subtitle || '',
        260
      ),
      couponCode: cleanOptionalText(
        partial.flashOfferBanner?.couponCode,
        base.flashOfferBanner?.couponCode || '',
        32
      ).toUpperCase(),
      expiresAt: cleanOptionalText(partial.flashOfferBanner?.expiresAt, '', 40) || undefined,
      ctaLabel: cleanText(
        partial.flashOfferBanner?.ctaLabel,
        base.flashOfferBanner?.ctaLabel || 'تسوّق العرض',
        40
      ),
      targetSection: VALID_TARGET_SECTIONS.includes(
        partial.flashOfferBanner?.targetSection as PromoBannerTargetSection
      )
        ? (partial.flashOfferBanner?.targetSection as PromoBannerTargetSection)
        : 'storefront',
      tone: VALID_TONES.includes(partial.flashOfferBanner?.tone as PromoBannerTone)
        ? (partial.flashOfferBanner?.tone as PromoBannerTone)
        : 'amber',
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

export function getActiveHeroSlides(
  content: SiteContentConfig
): StorefrontHeroSlide[] {
  const list = Array.isArray(content.heroSlides)
    ? content.heroSlides
    : DEFAULT_SITE_CONTENT.heroSlides || [];
  return [...list]
    .filter((s) => s.active && Boolean(sanitizeSafeMediaUrl(s.imageUrl, '')))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function getActivePromoVideos(
  content: SiteContentConfig
): PromoVideoReel[] {
  return [...(content.promoVideos || [])]
    .filter((v) => v.active && Boolean(sanitizeSafeVideoUrl(v.videoUrl)))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export interface CouponEvaluationResult {
  valid: boolean;
  coupon?: PlatformCouponCode;
  discountAmount: number;
  reasonAr?: string;
}

export function evaluateCouponCode(
  coupons: PlatformCouponCode[] | undefined,
  rawCode: string,
  orderSubtotal: number,
  nowMs = Date.now()
): CouponEvaluationResult {
  const normalized = (rawCode || '').trim().replace(/\s+/g, '').toUpperCase();
  if (!normalized) {
    return { valid: false, discountAmount: 0, reasonAr: 'أدخل كود الخصم أولاً.' };
  }
  const coupon = (coupons || []).find((c) => c.code.toUpperCase() === normalized);
  if (!coupon) {
    return { valid: false, discountAmount: 0, reasonAr: 'كود الخصم غير موجود.' };
  }
  if (!coupon.active) {
    return { valid: false, discountAmount: 0, reasonAr: 'هذا الكود متوقف حالياً.' };
  }
  if (coupon.expiresAt) {
    const exp = new Date(coupon.expiresAt).getTime();
    if (Number.isFinite(exp) && exp < nowMs) {
      return { valid: false, discountAmount: 0, reasonAr: 'انتهت صلاحية كود الخصم.' };
    }
  }
  if (
    typeof coupon.maxUses === 'number' &&
    coupon.maxUses > 0 &&
    (coupon.usedCount || 0) >= coupon.maxUses
  ) {
    return { valid: false, discountAmount: 0, reasonAr: 'بلغ الكود الحد الأقصى للاستخدام.' };
  }
  const subtotal = Math.max(0, Number(orderSubtotal) || 0);
  if (coupon.minOrderAmount && subtotal < coupon.minOrderAmount) {
    return {
      valid: false,
      discountAmount: 0,
      reasonAr: `الحد الأدنى لتفعيل الكود هو ${coupon.minOrderAmount.toLocaleString('en-US')} ر.ي.`,
    };
  }
  let discountAmount =
    coupon.discountType === 'percent'
      ? Math.round((subtotal * coupon.discountValue) / 100)
      : Math.round(coupon.discountValue);
  if (coupon.maxDiscountAmount && discountAmount > coupon.maxDiscountAmount) {
    discountAmount = coupon.maxDiscountAmount;
  }
  discountAmount = Math.max(0, Math.min(subtotal, discountAmount));
  return { valid: true, coupon, discountAmount };
}
