import type {
  AdminWorkspaceModeId,
  AppShellModeId,
  FloatingButtonsSettings,
  HarajLayoutModeId,
  PlatformCardStyleId,
  PlatformSurfaceThemeId,
  RealEstateLayoutModeId,
  SiteContentConfig,
  StoreDisplayLayoutId,
  StorefrontColorPaletteId,
  StorefrontDisplayStyleId,
  StoresSectionLayoutId,
  TransportLayoutModeId,
} from '../types/platform';
import { sanitizeFloatingButtonsSettings } from './floatingButtonsConfig';
import { resolveStoreLayout } from './storeThemeEngine';
import {
  DEFAULT_BOTTOM_NAV_ITEMS,
  clampZoomPercent,
  sanitizeBottomNavItems,
  sanitizeDisplayFitMode,
} from './displayPreferences';
import {
  DEFAULT_CARD_ELEMENTS,
  DEFAULT_STOREFRONT_SECTION_ORDER,
  resolveComprehensiveThemePreset,
  sanitizeCardElements,
  sanitizeGridColumns,
  sanitizeHiddenSections,
  sanitizeStorefrontSectionOrder,
  sanitizeUiDensity,
} from './uiLayoutControlEngine';

export interface StorefrontDisplayStylePreset {
  id: StorefrontDisplayStyleId;
  labelAr: string;
  shortAr: string;
  descriptionAr: string;
  bestForAr: string;
  recommendedStoresLayout: StoresSectionLayoutId;
  recommendedCatalogLayout: StoreDisplayLayoutId;
  recommendedShowHero: boolean;
}

export interface StorefrontPalettePreset {
  id: StorefrontColorPaletteId;
  labelAr: string;
  subtitleAr: string;
  heroBg: string;
  heroText: string;
  heroSubtext: string;
  kickerColor: string;
  ctaBg: string;
  ctaHoverBg: string;
  ctaText: string;
  accentColor: string;
  borderColor: string;
  secondaryBtnBg: string;
  secondaryBtnText: string;
  secondaryBtnBorder: string;
  statDividerColor: string;
  imageFrameBg: string;
  isLightHero?: boolean;
}

export interface StoresSectionLayoutPreset {
  id: StoresSectionLayoutId;
  labelAr: string;
  shortAr: string;
  descriptionAr: string;
}

export interface MarketplaceComboPreset {
  id: string;
  titleAr: string;
  subtitleAr: string;
  displayStyle: StorefrontDisplayStyleId;
  colorPalette: StorefrontColorPaletteId;
  storesLayout: StoresSectionLayoutId;
  catalogLayout: StoreDisplayLayoutId;
  showHeroSection: boolean;
  showCategoryBar: boolean;
}

export interface AppShellModePreset {
  id: AppShellModeId;
  labelAr: string;
  shortAr: string;
  descriptionAr: string;
  bestForAr: string;
}

export interface PlatformSurfaceThemePreset {
  id: PlatformSurfaceThemeId;
  labelAr: string;
  subtitleAr: string;
  isDark: boolean;
  canvasBg: string;
  surfaceBg: string;
  surfaceMutedBg: string;
  borderColor: string;
  textColor: string;
  textMutedColor: string;
  accentColor: string;
  accentHoverColor: string;
  accentSoftBg: string;
  headerBg: string;
}

export interface PlatformCardStylePreset {
  id: PlatformCardStyleId;
  labelAr: string;
  shortAr: string;
  descriptionAr: string;
  radiusPx: number;
}

export interface SectionLayoutOption<T extends string> {
  id: T;
  labelAr: string;
  shortAr: string;
  descriptionAr: string;
}

export interface PlatformExperiencePreset {
  id: string;
  titleAr: string;
  subtitleAr: string;
  appShellMode: AppShellModeId;
  platformSurfaceTheme: PlatformSurfaceThemeId;
  platformCardStyle: PlatformCardStyleId;
  adminWorkspaceMode: AdminWorkspaceModeId;
  storefrontDisplayStyle: StorefrontDisplayStyleId;
  storefrontColorPalette: StorefrontColorPaletteId;
  storesSectionLayout: StoresSectionLayoutId;
  defaultCatalogLayout: StoreDisplayLayoutId;
  harajLayoutMode: HarajLayoutModeId;
  realEstateLayoutMode: RealEstateLayoutModeId;
  transportLayoutMode: TransportLayoutModeId;
  showHeroSection: boolean;
  showCategoryBar: boolean;
}

export const STOREFRONT_STYLE_PRESETS: StorefrontDisplayStylePreset[] = [
  {
    id: 'classic_heritage',
    labelAr: 'السوق الكلاسيكي المتوازن',
    shortAr: 'كلاسيكي متوازن',
    descriptionAr:
      'واجهة ترحيب متكاملة بصورة الغلاف ومؤشرات الثقة، يليها شريط تصفية أفقي وشبكة متاجر وكتالوج منتجات.',
    bestForAr: 'الانطباع الأول المتكامل والهوية التجارية',
    recommendedStoresLayout: 'grid_4',
    recommendedCatalogLayout: 'grid_cards',
    recommendedShowHero: true,
  },
  {
    id: 'executive_minimal',
    labelAr: 'البوابة السريعة للطلب الفوري',
    shortAr: 'طلب سريع مدمج',
    descriptionAr:
      'شريط ترحيب علوي نحيف ومضغوط يضع شريط البحث والمتاجر والمنتجات في أول الشاشة مباشرة دون تمرير طويل.',
    bestForAr: 'زيادة سرعة الطلب وتقليل التمرير',
    recommendedStoresLayout: 'grid_4',
    recommendedCatalogLayout: 'compact_menu',
    recommendedShowHero: true,
  },
  {
    id: 'sidebar_catalog',
    labelAr: 'سوق التجارة الإلكترونية بعمود جانبي',
    shortAr: 'عمود تصفية جانبي',
    descriptionAr:
      'يقسم الشاشة إلى عمود تصفية وأقسام جانبي ثابت (Sticky) وبجانبه شبكة المتاجر والمنتجات باحترافية.',
    bestForAr: 'تصفح عشرات الأقسام والمحافظات بسهولة',
    recommendedStoresLayout: 'grid_2_wide',
    recommendedCatalogLayout: 'grid_cards',
    recommendedShowHero: true,
  },
  {
    id: 'spotlight_gallery',
    labelAr: 'المعرض الفاخر والبطاقات العريضة',
    shortAr: 'معرض فاخر',
    descriptionAr:
      'إبراز بصري واسع للصور والعلامات التجارية مع بطاقات متاجر عريضة ومعرض منتجات سينمائي.',
    bestForAr: 'البن والعسل والعقارات والمنتجات المختارة',
    recommendedStoresLayout: 'grid_2_wide',
    recommendedCatalogLayout: 'editorial_showcase',
    recommendedShowHero: true,
  },
  {
    id: 'directory_compact',
    labelAr: 'دليل الأعمال والخدمات عالي الكثافة',
    shortAr: 'دليل أعمال عملي',
    descriptionAr:
      'صفوف أفقية عالية الكثافة للمتاجر وأصحاب المهن مع جدول أو قائمة أسعار منظمة للمقارنة السريعة.',
    bestForAr: 'الحرفيين ومبيعات الجملة ومقارنة الأسعار',
    recommendedStoresLayout: 'horizontal_strips',
    recommendedCatalogLayout: 'table_wholesale',
    recommendedShowHero: true,
  },
];

export const STOREFRONT_PALETTE_PRESETS: StorefrontPalettePreset[] = [
  {
    id: 'kanz_emerald',
    labelAr: 'الزمرد الداكن الأصيل (الافتراضي)',
    subtitleAr: 'فخامة الداكن الفحمي مع أخضر كنز اليمن والذهبي',
    heroBg: '#121619',
    heroText: '#FFFFFF',
    heroSubtext: '#CBD5E1',
    kickerColor: '#D4A459',
    ctaBg: '#0E7C5B',
    ctaHoverBg: '#0B6449',
    ctaText: '#FFFFFF',
    accentColor: '#0E7C5B',
    borderColor: '#1E252B',
    secondaryBtnBg: 'rgba(255,255,255,0.10)',
    secondaryBtnText: '#FFFFFF',
    secondaryBtnBorder: 'rgba(255,255,255,0.22)',
    statDividerColor: 'rgba(255,255,255,0.15)',
    imageFrameBg: '#1B2126',
  },
  {
    id: 'royal_mocha',
    labelAr: 'البن اليمني والعسل الملكي',
    subtitleAr: 'بني محمص دافئ مع درجات العنبر والذهبي',
    heroBg: '#2A1A10',
    heroText: '#FFFFFF',
    heroSubtext: '#FDE68A',
    kickerColor: '#F59E0B',
    ctaBg: '#92400E',
    ctaHoverBg: '#78350F',
    ctaText: '#FFFFFF',
    accentColor: '#92400E',
    borderColor: '#452A1A',
    secondaryBtnBg: 'rgba(255,255,255,0.10)',
    secondaryBtnText: '#FFFFFF',
    secondaryBtnBorder: 'rgba(253,230,138,0.30)',
    statDividerColor: 'rgba(253,230,138,0.20)',
    imageFrameBg: '#3A2416',
  },
  {
    id: 'aden_coastal',
    labelAr: 'نسيم عدن الساحلي',
    subtitleAr: 'أزرق محيطي عميق مع تباين واضح ومشرق',
    heroBg: '#0C4A6E',
    heroText: '#FFFFFF',
    heroSubtext: '#E0F2FE',
    kickerColor: '#FCD34D',
    ctaBg: '#0284C7',
    ctaHoverBg: '#0369A1',
    ctaText: '#FFFFFF',
    accentColor: '#0369A1',
    borderColor: '#075985',
    secondaryBtnBg: 'rgba(255,255,255,0.12)',
    secondaryBtnText: '#FFFFFF',
    secondaryBtnBorder: 'rgba(224,242,254,0.32)',
    statDividerColor: 'rgba(224,242,254,0.20)',
    imageFrameBg: '#08334E',
  },
  {
    id: 'obsidian_gold',
    labelAr: 'الأوبسيديان والذهب التنفيذي',
    subtitleAr: 'أسود عميق فخم مع أزرار زمردية ولمسات ذهبية',
    heroBg: '#09090B',
    heroText: '#FAFAFA',
    heroSubtext: '#D4D4D8',
    kickerColor: '#EAB308',
    ctaBg: '#0E7C5B',
    ctaHoverBg: '#0B6449',
    ctaText: '#FFFFFF',
    accentColor: '#0E7C5B',
    borderColor: '#27272A',
    secondaryBtnBg: 'rgba(255,255,255,0.08)',
    secondaryBtnText: '#FAFAFA',
    secondaryBtnBorder: 'rgba(234,179,8,0.38)',
    statDividerColor: 'rgba(255,255,255,0.14)',
    imageFrameBg: '#18181B',
  },
  {
    id: 'clean_daylight',
    labelAr: 'النهاري الأبيض الواضح',
    subtitleAr: 'خلفية بيضاء نظيفة بنصوص داكنة عالية التباين',
    heroBg: '#FFFFFF',
    heroText: '#121619',
    heroSubtext: '#4B5563',
    kickerColor: '#0E7C5B',
    ctaBg: '#0E7C5B',
    ctaHoverBg: '#0B6449',
    ctaText: '#FFFFFF',
    accentColor: '#0E7C5B',
    borderColor: '#E2DFD7',
    secondaryBtnBg: '#F7F6F2',
    secondaryBtnText: '#121619',
    secondaryBtnBorder: '#D1CEC5',
    statDividerColor: '#E2DFD7',
    imageFrameBg: '#F7F6F2',
    isLightHero: true,
  },
];

export const STORES_SECTION_LAYOUT_PRESETS: StoresSectionLayoutPreset[] = [
  {
    id: 'grid_4',
    labelAr: 'شبكة 4 بطاقات متوازنة',
    shortAr: 'شبكة 4 أعمدة',
    descriptionAr: 'بطاقات قياسية بـ 4 أعمدة على الشاشات الكبيرة مع صورة بنسبة 4:3.',
  },
  {
    id: 'grid_2_wide',
    labelAr: 'بطاقات عريضة متناسقة',
    shortAr: 'بطاقات عريضة',
    descriptionAr: 'بطاقات أفقية متعددة الأعمدة (حتى 3 أعمدة) تمنح مساحة متوازنة لاسم المتجر ووصفه وتقييمه.',
  },
  {
    id: 'horizontal_strips',
    labelAr: 'صفوف أفقية سريعة التصفح',
    shortAr: 'قائمة صفوف',
    descriptionAr: 'صفوف مدمجة تعرض العشرات من المتاجر والمهن بسرعة ومقارنة مباشرة.',
  },
  {
    id: 'carousel_scroll',
    labelAr: 'شريط تمرير أفقي تفاعلي',
    shortAr: 'شريط تمرير أفقي',
    descriptionAr: 'شريط متاجر أفقي قابل للتمرير يحافظ على مساحة الشاشة للمنتجات أسفله.',
  },
];

export const MARKETPLACE_COMBO_PRESETS: MarketplaceComboPreset[] = [
  {
    id: 'combo_classic',
    titleAr: 'السوق الكلاسيكي المتكامل',
    subtitleAr: 'الهوية الأصلية لـ كنز اليمن مع شبكة 4 أعمدة وكتالوج متوازن',
    displayStyle: 'classic_heritage',
    colorPalette: 'kanz_emerald',
    storesLayout: 'grid_4',
    catalogLayout: 'grid_cards',
    showHeroSection: true,
    showCategoryBar: true,
  },
  {
    id: 'combo_sidebar_pro',
    titleAr: 'متجر إلكتروني احترافي بعمود جانبي',
    subtitleAr: 'عمود تصفية وأقسام جانبي ثابت مع سمة عدن الساحلية وشبكة عريضة',
    displayStyle: 'sidebar_catalog',
    colorPalette: 'aden_coastal',
    storesLayout: 'grid_2_wide',
    catalogLayout: 'grid_cards',
    showHeroSection: true,
    showCategoryBar: true,
  },
  {
    id: 'combo_express',
    titleAr: 'بوابة التسوق السريع المدمج',
    subtitleAr: 'هيرو نحيف فائق السرعة يضع المنتجات والمتاجر في المقدمة فوراً',
    displayStyle: 'executive_minimal',
    colorPalette: 'clean_daylight',
    storesLayout: 'carousel_scroll',
    catalogLayout: 'compact_menu',
    showHeroSection: true,
    showCategoryBar: true,
  },
  {
    id: 'combo_luxury',
    titleAr: 'المعرض الفاخر للبن والعسل',
    subtitleAr: 'ألوان البن والعسل الملكية مع إبراز بصري كبير للمتاجر والأصناف',
    displayStyle: 'spotlight_gallery',
    colorPalette: 'royal_mocha',
    storesLayout: 'grid_2_wide',
    catalogLayout: 'editorial_showcase',
    showHeroSection: true,
    showCategoryBar: true,
  },
  {
    id: 'combo_directory',
    titleAr: 'دليل الأعمال والجملة السريع',
    subtitleAr: 'صفوف متاجر أفقية مع جدول أسعار احترافي للمقارنة والطلب الفوري',
    displayStyle: 'directory_compact',
    colorPalette: 'obsidian_gold',
    storesLayout: 'horizontal_strips',
    catalogLayout: 'table_wholesale',
    showHeroSection: true,
    showCategoryBar: true,
  },
];

export const APP_SHELL_MODE_PRESETS: AppShellModePreset[] = [
  {
    id: 'sidebar_rail',
    labelAr: 'المساحة الذكية (عمود جانبي قابل للطي)',
    shortAr: 'عمود جانبي مدمج',
    descriptionAr:
      'قائمة جانبية منظّمة حسب المجموعات (تسوّق / حسابك / إدارة) قابلة للطي إلى أيقونات رفيعة لتوفير مساحة واسعة للمتاجر والبيانات.',
    bestForAr: 'التجار، المهن، والإدارة اليومية',
  },
  {
    id: 'top_bar',
    labelAr: 'الشريط العلوي الموحّد (عرض أفقي كامل)',
    shortAr: 'شريط علوي موحّد',
    descriptionAr:
      'رأس صفحة واحد نظيف من 3 مناطق (الشعار، البوابات الرئيسية + قائمة المزيد، حسابك) يمنح المتاجر والمنتجات عرضاً أفقياً كاملاً (4 بطاقات/صف).',
    bestForAr: 'العملاء والمتسوقين والتصفح العام',
  },
  {
    id: 'command_bar',
    labelAr: 'شريط العمليات المزدوج (تنقّل فوري)',
    shortAr: 'شريط عمليات مزدوج',
    descriptionAr:
      'شريط علوي نحيف يليه صف تبويبات واضح يجمع كل البوابات بضغطة واحدة مع مؤشر نشط واضح دون الحاجة لفتح قوائم جانبية.',
    bestForAr: 'المدراء والفرق متعددة البوابات',
  },
  {
    id: 'floating_dock',
    labelAr: 'وضع التركيز الكامل (شريط عائم قابل للإخفاء)',
    shortAr: 'وضع التركيز الكامل',
    descriptionAr:
      'يمنح أكثر من 92% من الشاشة للمحتوى والصور والعقارات مع شريط عائم أنيق أسفل الشاشة يمكن إخفاؤه بضغطة واحدة وتفادي تغطية البطاقات.',
    bestForAr: 'تصفح المعارض والعقارات والخرائط',
  },
];

export const PLATFORM_SURFACE_THEME_PRESETS: PlatformSurfaceThemePreset[] = [
  {
    id: 'porcelain_pro',
    labelAr: 'البورسلان السحابي النقي',
    subtitleAr: 'خلفية ناصعة باردة (#F8FAFC) مع بطاقات بيضاء نظيفة وتباين حاد',
    isDark: false,
    canvasBg: '#F8FAFC',
    surfaceBg: '#FFFFFF',
    surfaceMutedBg: '#F1F5F9',
    borderColor: '#E2E8F0',
    textColor: '#0F172A',
    textMutedColor: '#475569',
    accentColor: '#0E7C5B',
    accentHoverColor: '#0B6449',
    accentSoftBg: '#ECFDF5',
    headerBg: 'rgba(255,255,255,0.92)',
  },
  {
    id: 'sand_heritage',
    labelAr: 'الرملي التراثي الدافئ',
    subtitleAr: 'خلفية حجرية دافئة (#F7F6F2) بلمسة يمنية كلاسيكية هادئة',
    isDark: false,
    canvasBg: '#F7F6F2',
    surfaceBg: '#FFFFFF',
    surfaceMutedBg: '#F2EFE9',
    borderColor: '#E2DFD7',
    textColor: '#121619',
    textMutedColor: '#4B5563',
    accentColor: '#0E7C5B',
    accentHoverColor: '#0B6449',
    accentSoftBg: '#E6F4EF',
    headerBg: 'rgba(247,246,242,0.95)',
  },
  {
    id: 'obsidian_dark',
    labelAr: 'الوضع الليلي التنفيذي (Obsidian Dark)',
    subtitleAr: 'خلفية داكنة فاخرة (#0B0F14) لراحة العين في الاستخدام المسائي والمهني',
    isDark: true,
    canvasBg: '#0B0F14',
    surfaceBg: '#131920',
    surfaceMutedBg: '#1B242F',
    borderColor: '#26313E',
    textColor: '#F1F5F9',
    textMutedColor: '#94A3B8',
    accentColor: '#10B981',
    accentHoverColor: '#059669',
    accentSoftBg: 'rgba(16,185,129,0.14)',
    headerBg: 'rgba(19,25,32,0.94)',
  },
  {
    id: 'coastal_glass',
    labelAr: 'الساحلي الزجاجي الحديث',
    subtitleAr: 'درجات السماء والمحيط الفاتحة (#F1F5F9) مع لمسات زرقاء زمردية',
    isDark: false,
    canvasBg: '#EFF6FF',
    surfaceBg: '#FFFFFF',
    surfaceMutedBg: '#E2E8F0',
    borderColor: '#CBD5E1',
    textColor: '#0F172A',
    textMutedColor: '#475569',
    accentColor: '#0369A1',
    accentHoverColor: '#075985',
    accentSoftBg: '#E0F2FE',
    headerBg: 'rgba(248,250,252,0.88)',
  },
  {
    id: 'mocha_atelier',
    labelAr: 'الأتيليه الملكي للبن والعسل',
    subtitleAr: 'درجات الكتان الدافئة (#FAF7F2) مع لمسات البني الداكن والعنبر',
    isDark: false,
    canvasBg: '#FAF7F2',
    surfaceBg: '#FFFFFF',
    surfaceMutedBg: '#F3ECE1',
    borderColor: '#E5DAC8',
    textColor: '#231710',
    textMutedColor: '#6B5344',
    accentColor: '#92400E',
    accentHoverColor: '#78350F',
    accentSoftBg: '#FEF3C7',
    headerBg: 'rgba(250,247,242,0.94)',
  },
];

export const PLATFORM_CARD_STYLE_PRESETS: PlatformCardStylePreset[] = [
  {
    id: 'soft_modern',
    labelAr: 'بطاقات عصرية ناعمة',
    shortAr: 'عصري ناعم',
    descriptionAr: 'حواف متوازنة (16px) وحدود دقيقة هادئة تناسب جميع الشاشات.',
    radiusPx: 16,
  },
  {
    id: 'editorial_sharp',
    labelAr: 'هندسة معمارية حادة',
    shortAr: 'معماري حاد',
    descriptionAr: 'زوايا هندسية حادة (8px) وخطوط شبكية دقيقة بطابع تحريري فاخر.',
    radiusPx: 8,
  },
  {
    id: 'glass_elevated',
    labelAr: 'العمق الزجاجي المرن',
    shortAr: 'زجاجي متدرج',
    descriptionAr: 'بطاقات عالية الانحناء (20px) مع ظلال ناعمة وتأثير رفع خفيف عند التحويم.',
    radiusPx: 20,
  },
  {
    id: 'compact_dense',
    labelAr: 'كثافة عملية عالية',
    shortAr: 'مضغوط عملي',
    descriptionAr: 'حواف مدمجة (10px) وتقليص الفراغات لعرض أكبر عدد من البيانات.',
    radiusPx: 10,
  },
];

export const ADMIN_WORKSPACE_MODE_PRESETS: SectionLayoutOption<AdminWorkspaceModeId>[] = [
  {
    id: 'categorized_sidebar',
    labelAr: 'لوحة جانبية مبوّبة (احترافية)',
    shortAr: 'قائمة جانبية مبوّبة',
    descriptionAr:
      'تقسّم أدوات الإدارة الـ 15 إلى 4 مجموعات واضحة في قائمة جانبية تمنع التكدس.',
  },
  {
    id: 'grouped_tabs',
    labelAr: 'تبويبات أفقية مصنّفة',
    shortAr: 'تبويبات أفقية',
    descriptionAr:
      'شريط مجموعات علوي مدمج يتكيف مع العرض الكامل للشاشة.',
  },
];

export const HARAJ_LAYOUT_PRESETS: SectionLayoutOption<HarajLayoutModeId>[] = [
  {
    id: 'modern_cards',
    labelAr: 'شبكة بطاقات حراج العصرية',
    shortAr: 'شبكة بطاقات',
    descriptionAr: 'بطاقات متناسقة بصور 4:3 وتفاصيل السعر والموقع بوضوح.',
  },
  {
    id: 'compact_list',
    labelAr: 'صفوف أفقية للمقارنة السريعة',
    shortAr: 'قائمة صفوف',
    descriptionAr: 'عرض أفقي مضغوط يناسب تصفح العشرات من الإعلانات بسرعة.',
  },
  {
    id: 'gallery_bento',
    labelAr: 'معرض بينتو المميز (Bento Spotlight)',
    shortAr: 'معرض بينتو',
    descriptionAr: 'إبراز أول إعلانين ببطاقات عريضة بارزة تليها شبكة متوازنة.',
  },
];

export const REAL_ESTATE_LAYOUT_PRESETS: SectionLayoutOption<RealEstateLayoutModeId>[] = [
  {
    id: 'property_grid',
    labelAr: 'شبكة العقارات القياسية',
    shortAr: 'شبكة عقارات',
    descriptionAr: 'عرض 3 عقارات في الصف مع الصور والمواصفات والسعر.',
  },
  {
    id: 'split_showcase',
    labelAr: 'بطاقات معمارية عريضة (Split Showcase)',
    shortAr: 'بطاقات عريضة',
    descriptionAr: 'تقسيم أفقي يعرض صورة العقار بجانب مواصفاته الكاملة وخيارات التواصل.',
  },
  {
    id: 'comparison_rows',
    labelAr: 'جدول ومقارنة العقارات السريعة',
    shortAr: 'جدول مقارنة',
    descriptionAr: 'قائمة مقارنة منظمة للمساحة والغرف والحي والسعر الشهري.',
  },
];

export const TRANSPORT_LAYOUT_PRESETS: SectionLayoutOption<TransportLayoutModeId>[] = [
  {
    id: 'split_cockpit',
    labelAr: 'مقصورة الطلب والتتبع المقسمة',
    shortAr: 'مقصورة مقسمة',
    descriptionAr: 'نموذج الطلب يميناً وبجانبه ملخص التسعير وعروض الكباتن النشطة.',
  },
  {
    id: 'compact_dispatch',
    labelAr: 'لوحة الإرسال السريع المدمجة',
    shortAr: 'إرسال سريع',
    descriptionAr: 'تركيز عمودي انسيابي يضع المسار والمركبة والتأكيد في مسار واحد.',
  },
];

export const PLATFORM_EXPERIENCE_PRESETS: PlatformExperiencePreset[] = [
  {
    id: 'exp_porcelain_sidebar',
    titleAr: 'إدارة الأعمال والتجار المنظمة',
    subtitleAr: 'عمود جانبي قابل للطي + خلفية ناصعة باردة + ترتيب واضح للأقسام والطلبات اليومية',
    appShellMode: 'sidebar_rail',
    platformSurfaceTheme: 'porcelain_pro',
    platformCardStyle: 'soft_modern',
    adminWorkspaceMode: 'categorized_sidebar',
    storefrontDisplayStyle: 'sidebar_catalog',
    storefrontColorPalette: 'clean_daylight',
    storesSectionLayout: 'grid_4',
    defaultCatalogLayout: 'grid_cards',
    harajLayoutMode: 'modern_cards',
    realEstateLayoutMode: 'property_grid',
    transportLayoutMode: 'split_cockpit',
    showHeroSection: true,
    showCategoryBar: true,
  },
  {
    id: 'exp_rapid_dispatch',
    titleAr: 'التسوق الواسع (أقصى مساحة عرض)',
    subtitleAr: 'شريط علوي موحّد واحد + عرض أفقي كامل يبرز 4 متاجر ومنتجات في الصف بوضوح وسرعة',
    appShellMode: 'top_bar',
    platformSurfaceTheme: 'porcelain_pro',
    platformCardStyle: 'soft_modern',
    adminWorkspaceMode: 'grouped_tabs',
    storefrontDisplayStyle: 'executive_minimal',
    storefrontColorPalette: 'clean_daylight',
    storesSectionLayout: 'grid_4',
    defaultCatalogLayout: 'grid_cards',
    harajLayoutMode: 'modern_cards',
    realEstateLayoutMode: 'property_grid',
    transportLayoutMode: 'compact_dispatch',
    showHeroSection: true,
    showCategoryBar: true,
  },
  {
    id: 'exp_obsidian_exec',
    titleAr: 'المكتب التنفيذي الليلي (Dark Pro)',
    subtitleAr: 'وضع ليلي مريح للعين + عمود جانبي مدمج + حواف دقيقة وجداول مقارنة عملية للجملة',
    appShellMode: 'sidebar_rail',
    platformSurfaceTheme: 'obsidian_dark',
    platformCardStyle: 'editorial_sharp',
    adminWorkspaceMode: 'categorized_sidebar',
    storefrontDisplayStyle: 'directory_compact',
    storefrontColorPalette: 'obsidian_gold',
    storesSectionLayout: 'horizontal_strips',
    defaultCatalogLayout: 'table_wholesale',
    harajLayoutMode: 'compact_list',
    realEstateLayoutMode: 'comparison_rows',
    transportLayoutMode: 'split_cockpit',
    showHeroSection: true,
    showCategoryBar: true,
  },
  {
    id: 'exp_floating_glass',
    titleAr: 'العمليات السريعة متعددة البوابات',
    subtitleAr: 'شريط تبويب مزدوج للتنقل الفوري بين السوق والنقل والحراج والعقار بضغطة واحدة',
    appShellMode: 'command_bar',
    platformSurfaceTheme: 'coastal_glass',
    platformCardStyle: 'compact_dense',
    adminWorkspaceMode: 'grouped_tabs',
    storefrontDisplayStyle: 'executive_minimal',
    storefrontColorPalette: 'aden_coastal',
    storesSectionLayout: 'grid_4',
    defaultCatalogLayout: 'compact_menu',
    harajLayoutMode: 'compact_list',
    realEstateLayoutMode: 'comparison_rows',
    transportLayoutMode: 'compact_dispatch',
    showHeroSection: true,
    showCategoryBar: true,
  },
  {
    id: 'exp_mocha_luxury',
    titleAr: 'معرض التركيز الفاخر (بن وعسل وعقار)',
    subtitleAr: 'وضع التركيز الكامل مع شريط عائم قابل للإخفاء + إبراز بصري ملكي للصور والعروض',
    appShellMode: 'floating_dock',
    platformSurfaceTheme: 'mocha_atelier',
    platformCardStyle: 'glass_elevated',
    adminWorkspaceMode: 'categorized_sidebar',
    storefrontDisplayStyle: 'spotlight_gallery',
    storefrontColorPalette: 'royal_mocha',
    storesSectionLayout: 'grid_2_wide',
    defaultCatalogLayout: 'editorial_showcase',
    harajLayoutMode: 'gallery_bento',
    realEstateLayoutMode: 'split_showcase',
    transportLayoutMode: 'split_cockpit',
    showHeroSection: true,
    showCategoryBar: true,
  },
  {
    id: 'exp_heritage_classic',
    titleAr: 'الهوية اليمنية المتوازنة (هادئة)',
    subtitleAr: 'شريط علوي بسيط ومألوف مع خلفية رملية دافئة وألوان الزمرد الأصيلة لسهولة الاستخدام',
    appShellMode: 'top_bar',
    platformSurfaceTheme: 'sand_heritage',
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
  },
];

const VALID_STYLES = new Set<StorefrontDisplayStyleId>(
  STOREFRONT_STYLE_PRESETS.map((s) => s.id)
);
const VALID_PALETTES = new Set<StorefrontColorPaletteId>(
  STOREFRONT_PALETTE_PRESETS.map((p) => p.id)
);
const VALID_STORES_LAYOUTS = new Set<StoresSectionLayoutId>(
  STORES_SECTION_LAYOUT_PRESETS.map((l) => l.id)
);
const VALID_APP_SHELLS = new Set<AppShellModeId>(
  APP_SHELL_MODE_PRESETS.map((s) => s.id)
);
const VALID_SURFACE_THEMES = new Set<PlatformSurfaceThemeId>(
  PLATFORM_SURFACE_THEME_PRESETS.map((t) => t.id)
);
const VALID_CARD_STYLES = new Set<PlatformCardStyleId>(
  PLATFORM_CARD_STYLE_PRESETS.map((c) => c.id)
);
const VALID_ADMIN_MODES = new Set<AdminWorkspaceModeId>(
  ADMIN_WORKSPACE_MODE_PRESETS.map((m) => m.id)
);
const VALID_HARAJ_MODES = new Set<HarajLayoutModeId>(
  HARAJ_LAYOUT_PRESETS.map((h) => h.id)
);
const VALID_RE_MODES = new Set<RealEstateLayoutModeId>(
  REAL_ESTATE_LAYOUT_PRESETS.map((r) => r.id)
);
const VALID_TRANSPORT_MODES = new Set<TransportLayoutModeId>(
  TRANSPORT_LAYOUT_PRESETS.map((t) => t.id)
);

export function resolveStorefrontDisplayStyle(
  id?: unknown
): StorefrontDisplayStylePreset {
  if (typeof id === 'string' && VALID_STYLES.has(id as StorefrontDisplayStyleId)) {
    return (
      STOREFRONT_STYLE_PRESETS.find((s) => s.id === id) ||
      STOREFRONT_STYLE_PRESETS[0]
    );
  }
  return STOREFRONT_STYLE_PRESETS[0];
}

export function resolveStorefrontColorPalette(
  id?: unknown
): StorefrontPalettePreset {
  if (
    typeof id === 'string' &&
    VALID_PALETTES.has(id as StorefrontColorPaletteId)
  ) {
    return (
      STOREFRONT_PALETTE_PRESETS.find((p) => p.id === id) ||
      STOREFRONT_PALETTE_PRESETS[0]
    );
  }
  return STOREFRONT_PALETTE_PRESETS[0];
}

export function resolveStoresSectionLayout(
  id?: unknown
): StoresSectionLayoutPreset {
  if (
    typeof id === 'string' &&
    VALID_STORES_LAYOUTS.has(id as StoresSectionLayoutId)
  ) {
    return (
      STORES_SECTION_LAYOUT_PRESETS.find((l) => l.id === id) ||
      STORES_SECTION_LAYOUT_PRESETS[0]
    );
  }
  return STORES_SECTION_LAYOUT_PRESETS[0];
}

export function resolveAppShellMode(id?: unknown): AppShellModePreset {
  if (typeof id === 'string' && VALID_APP_SHELLS.has(id as AppShellModeId)) {
    return (
      APP_SHELL_MODE_PRESETS.find((s) => s.id === id) || APP_SHELL_MODE_PRESETS[0]
    );
  }
  return APP_SHELL_MODE_PRESETS[0];
}

export function resolvePlatformSurfaceTheme(
  id?: unknown
): PlatformSurfaceThemePreset {
  if (
    typeof id === 'string' &&
    VALID_SURFACE_THEMES.has(id as PlatformSurfaceThemeId)
  ) {
    return (
      PLATFORM_SURFACE_THEME_PRESETS.find((t) => t.id === id) ||
      PLATFORM_SURFACE_THEME_PRESETS[0]
    );
  }
  return PLATFORM_SURFACE_THEME_PRESETS[0];
}

export function resolvePlatformCardStyle(id?: unknown): PlatformCardStylePreset {
  if (
    typeof id === 'string' &&
    VALID_CARD_STYLES.has(id as PlatformCardStyleId)
  ) {
    return (
      PLATFORM_CARD_STYLE_PRESETS.find((c) => c.id === id) ||
      PLATFORM_CARD_STYLE_PRESETS[0]
    );
  }
  return PLATFORM_CARD_STYLE_PRESETS[0];
}

export function resolveAdminWorkspaceMode(
  id?: unknown
): SectionLayoutOption<AdminWorkspaceModeId> {
  if (
    typeof id === 'string' &&
    VALID_ADMIN_MODES.has(id as AdminWorkspaceModeId)
  ) {
    return (
      ADMIN_WORKSPACE_MODE_PRESETS.find((m) => m.id === id) ||
      ADMIN_WORKSPACE_MODE_PRESETS[0]
    );
  }
  return ADMIN_WORKSPACE_MODE_PRESETS[0];
}

export function resolveHarajLayoutMode(
  id?: unknown
): SectionLayoutOption<HarajLayoutModeId> {
  if (typeof id === 'string' && VALID_HARAJ_MODES.has(id as HarajLayoutModeId)) {
    return (
      HARAJ_LAYOUT_PRESETS.find((h) => h.id === id) || HARAJ_LAYOUT_PRESETS[0]
    );
  }
  return HARAJ_LAYOUT_PRESETS[0];
}

export function resolveRealEstateLayoutMode(
  id?: unknown
): SectionLayoutOption<RealEstateLayoutModeId> {
  if (
    typeof id === 'string' &&
    VALID_RE_MODES.has(id as RealEstateLayoutModeId)
  ) {
    return (
      REAL_ESTATE_LAYOUT_PRESETS.find((r) => r.id === id) ||
      REAL_ESTATE_LAYOUT_PRESETS[0]
    );
  }
  return REAL_ESTATE_LAYOUT_PRESETS[0];
}

export function resolveTransportLayoutMode(
  id?: unknown
): SectionLayoutOption<TransportLayoutModeId> {
  if (
    typeof id === 'string' &&
    VALID_TRANSPORT_MODES.has(id as TransportLayoutModeId)
  ) {
    return (
      TRANSPORT_LAYOUT_PRESETS.find((t) => t.id === id) ||
      TRANSPORT_LAYOUT_PRESETS[0]
    );
  }
  return TRANSPORT_LAYOUT_PRESETS[0];
}

export function sanitizeStorefrontPresentationSettings(
  partial?: Partial<SiteContentConfig> | null,
  fallback?: Partial<SiteContentConfig> | null
): Pick<
  SiteContentConfig,
  | 'appShellMode'
  | 'platformSurfaceTheme'
  | 'platformCardStyle'
  | 'adminWorkspaceMode'
  | 'storefrontDisplayStyle'
  | 'storefrontColorPalette'
  | 'storesSectionLayout'
  | 'defaultCatalogLayout'
  | 'harajLayoutMode'
  | 'realEstateLayoutMode'
  | 'transportLayoutMode'
  | 'showHeroSection'
  | 'showCategoryBar'
  | 'allowVisitorLayoutSwitch'
  | 'defaultZoomPercent'
  | 'defaultDisplayFit'
  | 'defaultBottomNavEnabled'
  | 'defaultBottomNavItems'
  | 'activeComprehensiveTheme'
  | 'storefrontSectionOrder'
  | 'hiddenSections'
  | 'uiDensity'
  | 'gridColumns'
  | 'cardElements'
  | 'floatingButtons'
> {
  const appShellPreset = resolveAppShellMode(
    partial?.appShellMode ?? fallback?.appShellMode
  );
  const surfaceThemePreset = resolvePlatformSurfaceTheme(
    partial?.platformSurfaceTheme ?? fallback?.platformSurfaceTheme
  );
  const cardStylePreset = resolvePlatformCardStyle(
    partial?.platformCardStyle ?? fallback?.platformCardStyle
  );
  const adminWorkspacePreset = resolveAdminWorkspaceMode(
    partial?.adminWorkspaceMode ?? fallback?.adminWorkspaceMode
  );
  const stylePreset = resolveStorefrontDisplayStyle(
    partial?.storefrontDisplayStyle ?? fallback?.storefrontDisplayStyle
  );
  const palettePreset = resolveStorefrontColorPalette(
    partial?.storefrontColorPalette ?? fallback?.storefrontColorPalette
  );
  const storesLayoutPreset = resolveStoresSectionLayout(
    partial?.storesSectionLayout ?? fallback?.storesSectionLayout
  );
  const catalogLayoutPreset = resolveStoreLayout(
    partial?.defaultCatalogLayout ?? fallback?.defaultCatalogLayout
  );
  const harajLayoutPreset = resolveHarajLayoutMode(
    partial?.harajLayoutMode ?? fallback?.harajLayoutMode
  );
  const realEstateLayoutPreset = resolveRealEstateLayoutMode(
    partial?.realEstateLayoutMode ?? fallback?.realEstateLayoutMode
  );
  const transportLayoutPreset = resolveTransportLayoutMode(
    partial?.transportLayoutMode ?? fallback?.transportLayoutMode
  );

  const showHeroSection =
    typeof partial?.showHeroSection === 'boolean'
      ? partial.showHeroSection
      : typeof fallback?.showHeroSection === 'boolean'
        ? fallback.showHeroSection
        : true;

  const showCategoryBar =
    typeof partial?.showCategoryBar === 'boolean'
      ? partial.showCategoryBar
      : typeof fallback?.showCategoryBar === 'boolean'
        ? fallback.showCategoryBar
        : true;

  const allowVisitorLayoutSwitch =
    typeof partial?.allowVisitorLayoutSwitch === 'boolean'
      ? partial.allowVisitorLayoutSwitch
      : typeof fallback?.allowVisitorLayoutSwitch === 'boolean'
        ? fallback.allowVisitorLayoutSwitch
        : true;

  const defaultZoomPercent = clampZoomPercent(
    partial?.defaultZoomPercent ?? fallback?.defaultZoomPercent,
    100
  );
  const defaultDisplayFit = sanitizeDisplayFitMode(
    partial?.defaultDisplayFit ?? fallback?.defaultDisplayFit,
    'auto_fit'
  );
  const defaultBottomNavEnabled =
    typeof partial?.defaultBottomNavEnabled === 'boolean'
      ? partial.defaultBottomNavEnabled
      : typeof fallback?.defaultBottomNavEnabled === 'boolean'
        ? fallback.defaultBottomNavEnabled
        : true;
  const fallbackBottomItems = Array.isArray(fallback?.defaultBottomNavItems)
    ? sanitizeBottomNavItems(fallback.defaultBottomNavItems, DEFAULT_BOTTOM_NAV_ITEMS)
    : [...DEFAULT_BOTTOM_NAV_ITEMS];
  const defaultBottomNavItems = Array.isArray(partial?.defaultBottomNavItems)
    ? sanitizeBottomNavItems(partial.defaultBottomNavItems, fallbackBottomItems)
    : fallbackBottomItems;

  const activeComprehensiveTheme = resolveComprehensiveThemePreset(
    partial?.activeComprehensiveTheme ?? fallback?.activeComprehensiveTheme
  ).id;
  const fallbackSectionOrder = Array.isArray(fallback?.storefrontSectionOrder)
    ? sanitizeStorefrontSectionOrder(fallback.storefrontSectionOrder, DEFAULT_STOREFRONT_SECTION_ORDER)
    : [...DEFAULT_STOREFRONT_SECTION_ORDER];
  const storefrontSectionOrder = Array.isArray(partial?.storefrontSectionOrder)
    ? sanitizeStorefrontSectionOrder(partial.storefrontSectionOrder, fallbackSectionOrder)
    : fallbackSectionOrder;
  const hiddenSections = sanitizeHiddenSections(
    partial?.hiddenSections !== undefined ? partial.hiddenSections : fallback?.hiddenSections
  );
  const uiDensity = sanitizeUiDensity(
    partial?.uiDensity ?? fallback?.uiDensity,
    'balanced'
  );
  const gridColumns = sanitizeGridColumns(
    partial?.gridColumns ?? fallback?.gridColumns,
    4
  );
  const cardElements = sanitizeCardElements(
    partial?.cardElements,
    fallback?.cardElements || DEFAULT_CARD_ELEMENTS
  );
  const floatingButtons: FloatingButtonsSettings = sanitizeFloatingButtonsSettings(
    partial?.floatingButtons,
    fallback?.floatingButtons
  );

  return {
    appShellMode: appShellPreset.id,
    platformSurfaceTheme: surfaceThemePreset.id,
    platformCardStyle: cardStylePreset.id,
    adminWorkspaceMode: adminWorkspacePreset.id,
    storefrontDisplayStyle: stylePreset.id,
    storefrontColorPalette: palettePreset.id,
    storesSectionLayout: storesLayoutPreset.id,
    defaultCatalogLayout: catalogLayoutPreset.id,
    harajLayoutMode: harajLayoutPreset.id,
    realEstateLayoutMode: realEstateLayoutPreset.id,
    transportLayoutMode: transportLayoutPreset.id,
    showHeroSection,
    showCategoryBar,
    allowVisitorLayoutSwitch,
    defaultZoomPercent,
    defaultDisplayFit,
    defaultBottomNavEnabled,
    defaultBottomNavItems,
    activeComprehensiveTheme,
    storefrontSectionOrder,
    hiddenSections,
    uiDensity,
    gridColumns,
    cardElements,
    floatingButtons,
  };
}

