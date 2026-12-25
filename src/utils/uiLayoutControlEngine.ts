import type {
  AdminWorkspaceModeId,
  AppShellModeId,
  CardElementFlags,
  ComprehensiveThemeId,
  DisplayFitModeId,
  HarajLayoutModeId,
  PlatformCardStyleId,
  PlatformSurfaceThemeId,
  RealEstateLayoutModeId,
  SiteContentConfig,
  StoreDisplayLayoutId,
  StorefrontColorPaletteId,
  StorefrontDisplayStyleId,
  StorefrontSectionId,
  StoresSectionLayoutId,
  TransportLayoutModeId,
  UiDensityMode,
  UiZoomPercent,
} from '../types/platform';

export const DEFAULT_STOREFRONT_SECTION_ORDER: StorefrontSectionId[] = [
  'hero',
  'categories',
  'products',
  'trust',
  'engagement_hub',
  'stores',
  'promo_banners',
];

export const DEFAULT_CARD_ELEMENTS: Required<CardElementFlags> = {
  showImage: true,
  showLocation: true,
  showRatingOrViews: true,
  showSecondaryPrice: true,
  showQuickAction: true,
  showVerifiedBadge: true,
};

export interface StorefrontSectionMeta {
  id: StorefrontSectionId;
  labelAr: string;
  summaryAr: string;
}

export const STOREFRONT_SECTION_CATALOG: StorefrontSectionMeta[] = [
  {
    id: 'hero',
    labelAr: 'واجهة البداية (الهيرو والترحيب)',
    summaryAr: 'سلايدر البداية وعناوين الترحيب الرئيسية',
  },
  {
    id: 'categories',
    labelAr: 'شريط التصنيفات والأقسام الدائرية',
    summaryAr: 'تصنيفات المتاجر والأقسام السريعة بالصور',
  },
  {
    id: 'products',
    labelAr: 'شبكة المنتجات ومختارات كنز',
    summaryAr: 'أبرز المنتجات والعروض المباشرة للزوار',
  },
  {
    id: 'trust',
    labelAr: 'شريط الضمانات والثقة',
    summaryAr: 'شريط مزايا الضمان والدفع والتوصيل المعتمد',
  },
  {
    id: 'engagement_hub',
    labelAr: 'القصص وعروض الفلاش والمختارات',
    summaryAr: 'مركز العروض الحية والمهام التفاعلية',
  },
  {
    id: 'stores',
    labelAr: 'المتاجر والخدمات المعتمدة',
    summaryAr: 'دليل المتاجر والحرفيين مع خيار الأقرب جغرافياً',
  },
  {
    id: 'promo_banners',
    labelAr: 'البانرات الترويجية المخصصة',
    summaryAr: 'لافتات الحملات والعروض المضافة من لوحة التحكم',
  },
];

export interface ComprehensiveThemePreset {
  id: ComprehensiveThemeId;
  nameAr: string;
  taglineAr: string;
  isDark: boolean;
  swatches: {
    canvas: string;
    surface: string;
    header: string;
    accent: string;
    accentText: string;
  };
  patch: {
    activeComprehensiveTheme: ComprehensiveThemeId;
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
    uiDensity: UiDensityMode;
    gridColumns: 2 | 3 | 4;
    showHeroSection: boolean;
    showCategoryBar: boolean;
    showFooter: boolean;
    showPromoBanners: boolean;
    defaultDisplayFit: DisplayFitModeId;
    defaultZoomPercent: UiZoomPercent;
    storefrontSectionOrder: StorefrontSectionId[];
    hiddenSections: StorefrontSectionId[];
    cardElements: Required<CardElementFlags>;
  };
}

export const COMPREHENSIVE_THEME_PRESETS: ComprehensiveThemePreset[] = [
  {
    id: 'yemen_emerald_clean',
    nameAr: 'الكلاسيكي النظيف (أبيض وزمردي)',
    taglineAr: 'واجهة مضيئة نقية، شريط علوي، شبكات 4 أعمدة وتنسيق متوازن لجميع الأقسام',
    isDark: false,
    swatches: {
      canvas: '#F7F8F7',
      surface: '#FFFFFF',
      header: '#0B4B30',
      accent: '#0E5B3A',
      accentText: '#FFFFFF',
    },
    patch: {
      activeComprehensiveTheme: 'yemen_emerald_clean',
      appShellMode: 'top_bar',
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
      uiDensity: 'balanced',
      gridColumns: 4,
      showHeroSection: true,
      showCategoryBar: true,
      showFooter: true,
      showPromoBanners: true,
      defaultDisplayFit: 'auto_fit',
      defaultZoomPercent: 100,
      storefrontSectionOrder: [...DEFAULT_STOREFRONT_SECTION_ORDER],
      hiddenSections: [],
      cardElements: { ...DEFAULT_CARD_ELEMENTS },
    },
  },
  {
    id: 'midnight_executive',
    nameAr: 'الليلي التنفيذي الفاخر',
    taglineAr: 'وضع داكن كامل عالي التباين، قائمة جانبية، زوايا حادة وعرض تنفيذي فاخر',
    isDark: true,
    swatches: {
      canvas: '#090D12',
      surface: '#111722',
      header: '#0D131D',
      accent: '#10B981',
      accentText: '#07130E',
    },
    patch: {
      activeComprehensiveTheme: 'midnight_executive',
      appShellMode: 'sidebar_rail',
      platformSurfaceTheme: 'obsidian_dark',
      platformCardStyle: 'editorial_sharp',
      adminWorkspaceMode: 'categorized_sidebar',
      storefrontDisplayStyle: 'executive_minimal',
      storefrontColorPalette: 'obsidian_gold',
      storesSectionLayout: 'grid_4',
      defaultCatalogLayout: 'grid_cards',
      harajLayoutMode: 'modern_cards',
      realEstateLayoutMode: 'split_showcase',
      transportLayoutMode: 'compact_dispatch',
      uiDensity: 'balanced',
      gridColumns: 4,
      showHeroSection: true,
      showCategoryBar: true,
      showFooter: true,
      showPromoBanners: true,
      defaultDisplayFit: 'wide',
      defaultZoomPercent: 100,
      storefrontSectionOrder: ['hero', 'categories', 'products', 'stores', 'engagement_hub', 'trust', 'promo_banners'],
      hiddenSections: [],
      cardElements: { ...DEFAULT_CARD_ELEMENTS },
    },
  },
  {
    id: 'bento_editorial',
    nameAr: 'معرض بينتو التحريري',
    taglineAr: 'خلفية عاجية دافئة، بطاقات بينتو واسعة 3 في الصف، ومعارض حراج وعقارات مزدوجة',
    isDark: false,
    swatches: {
      canvas: '#FAF7F2',
      surface: '#FFFFFF',
      header: '#2B1B12',
      accent: '#92400E',
      accentText: '#FFFFFF',
    },
    patch: {
      activeComprehensiveTheme: 'bento_editorial',
      appShellMode: 'top_bar',
      platformSurfaceTheme: 'mocha_atelier',
      platformCardStyle: 'glass_elevated',
      adminWorkspaceMode: 'grouped_tabs',
      storefrontDisplayStyle: 'spotlight_gallery',
      storefrontColorPalette: 'royal_mocha',
      storesSectionLayout: 'grid_2_wide',
      defaultCatalogLayout: 'editorial_showcase',
      harajLayoutMode: 'gallery_bento',
      realEstateLayoutMode: 'split_showcase',
      transportLayoutMode: 'split_cockpit',
      uiDensity: 'comfortable',
      gridColumns: 3,
      showHeroSection: true,
      showCategoryBar: true,
      showFooter: true,
      showPromoBanners: true,
      defaultDisplayFit: 'wide',
      defaultZoomPercent: 100,
      storefrontSectionOrder: ['hero', 'categories', 'engagement_hub', 'products', 'stores', 'promo_banners', 'trust'],
      hiddenSections: [],
      cardElements: { ...DEFAULT_CARD_ELEMENTS },
    },
  },
  {
    id: 'express_compact',
    nameAr: 'الوضع السريع المضغوط',
    taglineAr: 'تركيز فوري على المنتجات والإعلانات بدون تكدس: جداول وصفوف مضغوطة سريعة التصفح',
    isDark: false,
    swatches: {
      canvas: '#F1F5F9',
      surface: '#FFFFFF',
      header: '#0F172A',
      accent: '#0F766E',
      accentText: '#FFFFFF',
    },
    patch: {
      activeComprehensiveTheme: 'express_compact',
      appShellMode: 'command_bar',
      platformSurfaceTheme: 'porcelain_pro',
      platformCardStyle: 'compact_dense',
      adminWorkspaceMode: 'grouped_tabs',
      storefrontDisplayStyle: 'directory_compact',
      storefrontColorPalette: 'clean_daylight',
      storesSectionLayout: 'horizontal_strips',
      defaultCatalogLayout: 'compact_menu',
      harajLayoutMode: 'compact_list',
      realEstateLayoutMode: 'comparison_rows',
      transportLayoutMode: 'compact_dispatch',
      uiDensity: 'compact',
      gridColumns: 4,
      showHeroSection: false,
      showCategoryBar: true,
      showFooter: true,
      showPromoBanners: false,
      defaultDisplayFit: 'full',
      defaultZoomPercent: 95,
      storefrontSectionOrder: ['categories', 'products', 'stores', 'engagement_hub', 'promo_banners', 'hero', 'trust'],
      hiddenSections: ['hero', 'trust', 'promo_banners'],
      cardElements: {
        ...DEFAULT_CARD_ELEMENTS,
        showSecondaryPrice: false,
      },
    },
  },
  {
    id: 'coastal_glass',
    nameAr: 'الساحلي الزجاجي العصري',
    taglineAr: 'سطوح زجاجية شفافة بحواف ناعمة، شريط عائم للمساحة القصوى وألوان عدنية حديثة',
    isDark: false,
    swatches: {
      canvas: '#EFF6FF',
      surface: '#FFFFFF',
      header: '#0C4A6E',
      accent: '#0369A1',
      accentText: '#FFFFFF',
    },
    patch: {
      activeComprehensiveTheme: 'coastal_glass',
      appShellMode: 'floating_dock',
      platformSurfaceTheme: 'coastal_glass',
      platformCardStyle: 'glass_elevated',
      adminWorkspaceMode: 'grouped_tabs',
      storefrontDisplayStyle: 'spotlight_gallery',
      storefrontColorPalette: 'aden_coastal',
      storesSectionLayout: 'grid_4',
      defaultCatalogLayout: 'grid_cards',
      harajLayoutMode: 'gallery_bento',
      realEstateLayoutMode: 'property_grid',
      transportLayoutMode: 'split_cockpit',
      uiDensity: 'comfortable',
      gridColumns: 3,
      showHeroSection: true,
      showCategoryBar: true,
      showFooter: true,
      showPromoBanners: true,
      defaultDisplayFit: 'wide',
      defaultZoomPercent: 100,
      storefrontSectionOrder: [...DEFAULT_STOREFRONT_SECTION_ORDER],
      hiddenSections: [],
      cardElements: { ...DEFAULT_CARD_ELEMENTS },
    },
  },
  {
    id: 'sand_atelier',
    nameAr: 'الأتيليه التراثي الدافئ',
    taglineAr: 'تدرجات رملية راقية مع قائمة كتالوج جانبية وشريط تمرير للمتاجر المعتمدة',
    isDark: false,
    swatches: {
      canvas: '#FBF8F3',
      surface: '#FFFFFF',
      header: '#1C1917',
      accent: '#B4741E',
      accentText: '#FFFFFF',
    },
    patch: {
      activeComprehensiveTheme: 'sand_atelier',
      appShellMode: 'sidebar_rail',
      platformSurfaceTheme: 'sand_heritage',
      platformCardStyle: 'soft_modern',
      adminWorkspaceMode: 'categorized_sidebar',
      storefrontDisplayStyle: 'sidebar_catalog',
      storefrontColorPalette: 'royal_mocha',
      storesSectionLayout: 'carousel_scroll',
      defaultCatalogLayout: 'editorial_showcase',
      harajLayoutMode: 'modern_cards',
      realEstateLayoutMode: 'split_showcase',
      transportLayoutMode: 'split_cockpit',
      uiDensity: 'balanced',
      gridColumns: 3,
      showHeroSection: true,
      showCategoryBar: true,
      showFooter: true,
      showPromoBanners: true,
      defaultDisplayFit: 'auto_fit',
      defaultZoomPercent: 100,
      storefrontSectionOrder: ['hero', 'categories', 'stores', 'products', 'trust', 'engagement_hub', 'promo_banners'],
      hiddenSections: [],
      cardElements: { ...DEFAULT_CARD_ELEMENTS },
    },
  },
];

const VALID_SECTION_SET = new Set<StorefrontSectionId>(DEFAULT_STOREFRONT_SECTION_ORDER);
const VALID_THEME_SET = new Set<ComprehensiveThemeId>(
  COMPREHENSIVE_THEME_PRESETS.map((t) => t.id)
);

export function resolveComprehensiveThemePreset(
  id?: unknown
): ComprehensiveThemePreset {
  if (typeof id === 'string' && VALID_THEME_SET.has(id as ComprehensiveThemeId)) {
    return (
      COMPREHENSIVE_THEME_PRESETS.find((t) => t.id === id) ||
      COMPREHENSIVE_THEME_PRESETS[0]
    );
  }
  return COMPREHENSIVE_THEME_PRESETS[0];
}

export function sanitizeStorefrontSectionOrder(
  order?: unknown,
  fallback?: StorefrontSectionId[]
): StorefrontSectionId[] {
  const base =
    Array.isArray(fallback) && fallback.length > 0
      ? fallback.filter((s): s is StorefrontSectionId => VALID_SECTION_SET.has(s))
      : DEFAULT_STOREFRONT_SECTION_ORDER;

  const incoming = Array.isArray(order)
    ? order.filter(
        (s): s is StorefrontSectionId =>
          typeof s === 'string' && VALID_SECTION_SET.has(s as StorefrontSectionId)
      )
    : [];

  const seen = new Set<StorefrontSectionId>();
  const result: StorefrontSectionId[] = [];

  for (const sec of incoming) {
    if (!seen.has(sec)) {
      seen.add(sec);
      result.push(sec);
    }
  }
  for (const sec of base) {
    if (!seen.has(sec)) {
      seen.add(sec);
      result.push(sec);
    }
  }
  for (const sec of DEFAULT_STOREFRONT_SECTION_ORDER) {
    if (!seen.has(sec)) {
      seen.add(sec);
      result.push(sec);
    }
  }

  return result;
}

export function sanitizeHiddenSections(
  hidden?: unknown,
  fallback?: StorefrontSectionId[]
): StorefrontSectionId[] {
  const src = Array.isArray(hidden)
    ? hidden
    : Array.isArray(fallback)
      ? fallback
      : [];
  const seen = new Set<StorefrontSectionId>();
  const out: StorefrontSectionId[] = [];
  for (const item of src) {
    if (
      typeof item === 'string' &&
      VALID_SECTION_SET.has(item as StorefrontSectionId) &&
      !seen.has(item as StorefrontSectionId)
    ) {
      seen.add(item as StorefrontSectionId);
      out.push(item as StorefrontSectionId);
    }
  }
  return out;
}

export function sanitizeUiDensity(
  density?: unknown,
  fallback: UiDensityMode = 'balanced'
): UiDensityMode {
  if (density === 'compact' || density === 'balanced' || density === 'comfortable') {
    return density;
  }
  return fallback;
}

export function sanitizeGridColumns(
  cols?: unknown,
  fallback: 2 | 3 | 4 = 4
): 2 | 3 | 4 {
  const num = Number(cols);
  if (num === 2 || num === 3 || num === 4) {
    return num;
  }
  return fallback;
}

export function sanitizeCardElements(
  flags?: Partial<CardElementFlags> | null,
  fallback?: Partial<CardElementFlags> | null
): Required<CardElementFlags> {
  const base = fallback || DEFAULT_CARD_ELEMENTS;
  return {
    showImage:
      typeof flags?.showImage === 'boolean'
        ? flags.showImage
        : typeof base.showImage === 'boolean'
          ? base.showImage
          : DEFAULT_CARD_ELEMENTS.showImage,
    showLocation:
      typeof flags?.showLocation === 'boolean'
        ? flags.showLocation
        : typeof base.showLocation === 'boolean'
          ? base.showLocation
          : DEFAULT_CARD_ELEMENTS.showLocation,
    showRatingOrViews:
      typeof flags?.showRatingOrViews === 'boolean'
        ? flags.showRatingOrViews
        : typeof base.showRatingOrViews === 'boolean'
          ? base.showRatingOrViews
          : DEFAULT_CARD_ELEMENTS.showRatingOrViews,
    showSecondaryPrice:
      typeof flags?.showSecondaryPrice === 'boolean'
        ? flags.showSecondaryPrice
        : typeof base.showSecondaryPrice === 'boolean'
          ? base.showSecondaryPrice
          : DEFAULT_CARD_ELEMENTS.showSecondaryPrice,
    showQuickAction:
      typeof flags?.showQuickAction === 'boolean'
        ? flags.showQuickAction
        : typeof base.showQuickAction === 'boolean'
          ? base.showQuickAction
          : DEFAULT_CARD_ELEMENTS.showQuickAction,
    showVerifiedBadge:
      typeof flags?.showVerifiedBadge === 'boolean'
        ? flags.showVerifiedBadge
        : typeof base.showVerifiedBadge === 'boolean'
          ? base.showVerifiedBadge
          : DEFAULT_CARD_ELEMENTS.showVerifiedBadge,
  };
}

export function moveSectionInOrder(
  currentOrder: StorefrontSectionId[] | undefined,
  sectionId: StorefrontSectionId,
  direction: 'up' | 'down'
): StorefrontSectionId[] {
  const order = sanitizeStorefrontSectionOrder(currentOrder);
  const idx = order.indexOf(sectionId);
  if (idx === -1) return order;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= order.length) return order;
  const next = [...order];
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);
  return next;
}

export function toggleSectionVisibility(
  currentHidden: StorefrontSectionId[] | undefined,
  sectionId: StorefrontSectionId
): {
  hiddenSections: StorefrontSectionId[];
  visible: boolean;
} {
  const hidden = sanitizeHiddenSections(currentHidden);
  const isCurrentlyHidden = hidden.includes(sectionId);
  const nextHidden = isCurrentlyHidden
    ? hidden.filter((s) => s !== sectionId)
    : [...hidden, sectionId];
  return {
    hiddenSections: nextHidden,
    visible: isCurrentlyHidden,
  };
}

export function isSectionVisible(
  sectionId: StorefrontSectionId,
  siteContent?: Partial<SiteContentConfig> | null
): boolean {
  const hidden = sanitizeHiddenSections(siteContent?.hiddenSections);
  if (hidden.includes(sectionId)) return false;
  if (sectionId === 'hero' && siteContent?.showHeroSection === false) return false;
  if (sectionId === 'categories' && siteContent?.showCategoryBar === false) return false;
  if (sectionId === 'promo_banners' && siteContent?.showPromoBanners === false) return false;
  return true;
}

export function applyComprehensiveThemePreset(
  themeId: ComprehensiveThemeId
): ComprehensiveThemePreset['patch'] {
  const preset = resolveComprehensiveThemePreset(themeId);
  return structuredClone(preset.patch);
}
