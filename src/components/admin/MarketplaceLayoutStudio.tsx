import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Columns,
  Eye,
  EyeOff,
  LayoutGrid,
  LayoutList,
  Palette,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Type,
} from 'lucide-react';
import { FloatingButtonsSettingsCard } from './FloatingButtonsSettingsCard';
import type {
  BottomNavItemId,
  CardElementFlags,
  ComprehensiveThemeId,
  SiteContentConfig,
  StorefrontSectionId,
  UiDensityMode,
  UiZoomPercent,
} from '../../types/platform';
import {
  ADMIN_WORKSPACE_MODE_PRESETS,
  APP_SHELL_MODE_PRESETS,
  HARAJ_LAYOUT_PRESETS,
  PLATFORM_CARD_STYLE_PRESETS,
  PLATFORM_SURFACE_THEME_PRESETS,
  REAL_ESTATE_LAYOUT_PRESETS,
  STOREFRONT_PALETTE_PRESETS,
  STOREFRONT_STYLE_PRESETS,
  STORES_SECTION_LAYOUT_PRESETS,
  TRANSPORT_LAYOUT_PRESETS,
  resolveAdminWorkspaceMode,
  resolveAppShellMode,
  resolveHarajLayoutMode,
  resolvePlatformCardStyle,
  resolvePlatformSurfaceTheme,
  resolveRealEstateLayoutMode,
  resolveStorefrontColorPalette,
  resolveStorefrontDisplayStyle,
  resolveStoresSectionLayout,
  resolveTransportLayoutMode,
} from '../../utils/storefrontLayoutEngine';
import {
  STORE_LAYOUT_PRESETS,
  resolveStoreLayout,
} from '../../utils/storeThemeEngine';
import {
  BOTTOM_NAV_ITEM_CATALOG,
  DISPLAY_FIT_PRESETS,
  VALID_ZOOM_PERCENTS,
} from '../../utils/displayPreferences';
import {
  COMPREHENSIVE_THEME_PRESETS,
  DEFAULT_CARD_ELEMENTS,
  DEFAULT_STOREFRONT_SECTION_ORDER,
  STOREFRONT_SECTION_CATALOG,
  applyComprehensiveThemePreset,
  isSectionVisible,
  moveSectionInOrder,
  resolveComprehensiveThemePreset,
  sanitizeCardElements,
  sanitizeGridColumns,
  sanitizeHiddenSections,
  sanitizeStorefrontSectionOrder,
  sanitizeUiDensity,
  toggleSectionVisibility,
} from '../../utils/uiLayoutControlEngine';

interface MarketplaceLayoutStudioProps {
  draft: SiteContentConfig;
  saving: boolean;
  hasUnsavedChanges?: boolean;
  onUpdateDraft: (patch: Partial<SiteContentConfig>) => void;
  onPublishDraft: () => void | Promise<void>;
  onPreviewStorefront?: () => void;
}

type StudioTabId = 'themes' | 'order_visibility' | 'sections_copy';

const CARD_ELEMENT_OPTIONS: {
  key: keyof Required<CardElementFlags>;
  labelAr: string;
}[] = [
  { key: 'showImage', labelAr: 'صور المنتجات والعقارات والحراج' },
  { key: 'showLocation', labelAr: 'المحافظة والموقع الجغرافي' },
  { key: 'showRatingOrViews', labelAr: 'التقييم والنجوم والمشاهدات' },
  { key: 'showSecondaryPrice', labelAr: 'تفاصيل السعر الثانوي أو الخيارات' },
  { key: 'showQuickAction', labelAr: 'أزرار الإجراء السريع (إضافة / مفضلة)' },
  { key: 'showVerifiedBadge', labelAr: 'شارة التوثيق والشارات المختصرة' },
];

export const MarketplaceLayoutStudio: React.FC<MarketplaceLayoutStudioProps> = ({
  draft,
  saving,
  hasUnsavedChanges = false,
  onUpdateDraft,
  onPublishDraft,
  onPreviewStorefront,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTabId>('themes');

  const activeTheme = useMemo(
    () => resolveComprehensiveThemePreset(draft.activeComprehensiveTheme),
    [draft.activeComprehensiveTheme]
  );
  const sectionOrder = useMemo(
    () => sanitizeStorefrontSectionOrder(draft.storefrontSectionOrder),
    [draft.storefrontSectionOrder]
  );
  const hiddenSections = useMemo(
    () => sanitizeHiddenSections(draft.hiddenSections),
    [draft.hiddenSections]
  );
  const cardElements = useMemo(
    () => sanitizeCardElements(draft.cardElements, DEFAULT_CARD_ELEMENTS),
    [draft.cardElements]
  );
  const density = sanitizeUiDensity(draft.uiDensity, 'balanced');
  const gridColumns = sanitizeGridColumns(draft.gridColumns, 4);

  const shellPreset = resolveAppShellMode(draft.appShellMode);
  const surfaceTheme = resolvePlatformSurfaceTheme(draft.platformSurfaceTheme);
  const cardStyle = resolvePlatformCardStyle(draft.platformCardStyle);
  const adminWorkspace = resolveAdminWorkspaceMode(draft.adminWorkspaceMode);
  const stylePreset = resolveStorefrontDisplayStyle(draft.storefrontDisplayStyle);
  const palettePreset = resolveStorefrontColorPalette(draft.storefrontColorPalette);
  const storesLayout = resolveStoresSectionLayout(draft.storesSectionLayout);
  const catalogLayout = resolveStoreLayout(draft.defaultCatalogLayout);
  const harajMode = resolveHarajLayoutMode(draft.harajLayoutMode);
  const realEstateMode = resolveRealEstateLayoutMode(draft.realEstateLayoutMode);
  const transportMode = resolveTransportLayoutMode(draft.transportLayoutMode);

  const sectionMetaMap = useMemo(
    () => new Map(STOREFRONT_SECTION_CATALOG.map((s) => [s.id, s])),
    []
  );

  const handleApplyComprehensiveTheme = (themeId: ComprehensiveThemeId) => {
    const patch = applyComprehensiveThemePreset(themeId);
    onUpdateDraft(patch);
  };

  const handleMoveSection = (
    sectionId: StorefrontSectionId,
    direction: 'up' | 'down'
  ) => {
    const nextOrder = moveSectionInOrder(sectionOrder, sectionId, direction);
    onUpdateDraft({ storefrontSectionOrder: nextOrder });
  };

  const handleToggleSection = (sectionId: StorefrontSectionId) => {
    const { hiddenSections: nextHidden, visible } = toggleSectionVisibility(
      hiddenSections,
      sectionId
    );
    const extraPatch: Partial<SiteContentConfig> = {};
    if (sectionId === 'hero') extraPatch.showHeroSection = visible;
    if (sectionId === 'categories') extraPatch.showCategoryBar = visible;
    if (sectionId === 'promo_banners') extraPatch.showPromoBanners = visible;
    onUpdateDraft({
      hiddenSections: nextHidden,
      ...extraPatch,
    });
  };

  const handleResetSectionsOrder = () => {
    onUpdateDraft({
      storefrontSectionOrder: [...DEFAULT_STOREFRONT_SECTION_ORDER],
      hiddenSections: [],
      showHeroSection: true,
      showCategoryBar: true,
      showPromoBanners: true,
    });
  };

  const handleToggleCardElement = (key: keyof Required<CardElementFlags>) => {
    onUpdateDraft({
      cardElements: {
        ...cardElements,
        [key]: !cardElements[key],
      },
    });
  };

  const currentBottomItems = useMemo<BottomNavItemId[]>(
    () =>
      Array.isArray(draft.defaultBottomNavItems) &&
      draft.defaultBottomNavItems.length > 0
        ? draft.defaultBottomNavItems
        : ['storefront', 'haraj', 'real_estate', 'transport', 'tracking', 'portal'],
    [draft.defaultBottomNavItems]
  );

  const handleToggleBottomItem = (id: BottomNavItemId) => {
    const exists = currentBottomItems.includes(id);
    if (exists && currentBottomItems.length <= 2) return;
    const next = exists
      ? currentBottomItems.filter((item) => item !== id)
      : [...currentBottomItems, id];
    onUpdateDraft({ defaultBottomNavItems: next });
  };

  return (
    <div
      className="space-y-4 pb-16"
      dir="rtl"
      data-testid="marketplace-layout-studio"
    >
      {/* Top Practical Command Bar */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base sm:text-lg font-extrabold text-[#121619]">
              تخصيص الواجهات والثيمات الشاملة
            </h2>
            <span
              data-testid="studio-active-theme-label"
              className="px-2.5 py-0.5 rounded-md bg-[#ECFDF5] text-[#0E7C5B] text-[11px] font-bold"
            >
              الثيم النشط: {activeTheme.nameAr}
            </span>
            {hasUnsavedChanges && (
              <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
                تغييرات غير منشورة
              </span>
            )}
          </div>
          <p className="text-xs text-[#4B5563]">
            تحكم كامل بترتيب الأقسام وإظهارها، كثافة العرض، عناصر البطاقات، والثيمات الشاملة لجميع صفحات الزوار والمستخدمين.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onPreviewStorefront && (
            <button
              type="button"
              data-testid="studio-preview-btn"
              onClick={onPreviewStorefront}
              className="h-10 px-3.5 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] hover:bg-white text-[#121619] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-4 h-4 text-[#0E7C5B]" />
              <span>معاينة المتجر</span>
            </button>
          )}
          <button
            type="button"
            data-testid="studio-publish-btn"
            onClick={() => void onPublishDraft()}
            disabled={saving}
            className="h-10 px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-60 shadow-xs"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'جاري النشر...' : 'اعتماد ونشر التغييرات'}</span>
          </button>
        </div>
      </div>

      {/* Focused 3-Tab Switcher */}
      <div
        className="flex items-center gap-1.5 p-1.5 bg-white border border-[#E2DFD7] rounded-xl overflow-x-auto no-scrollbar w-full sm:w-fit"
        role="tablist"
        aria-label="أقسام التحكم في الواجهات"
      >
        {(
          [
            {
              id: 'themes',
              label: 'الثيمات الشاملة (6 ثيمات)',
              icon: <Palette className="w-4 h-4" />,
            },
            {
              id: 'order_visibility',
              label: 'ترتيب وإظهار العناصر',
              icon: <LayoutList className="w-4 h-4" />,
            },
            {
              id: 'sections_copy',
              label: 'تنسيقات الأقسام والنصوص',
              icon: <SlidersHorizontal className="w-4 h-4" />,
            },
          ] as { id: StudioTabId; label: string; icon: React.ReactNode }[]
        ).map((tabItem) => (
          <button
            key={tabItem.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tabItem.id}
            data-testid={`studio-tab-${tabItem.id}`}
            onClick={() => setActiveTab(tabItem.id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeTab === tabItem.id
                ? 'bg-[#121619] text-white shadow-xs'
                : 'text-[#4B5563] hover:text-[#121619] hover:bg-[#F7F6F2]'
            }`}
          >
            {tabItem.icon}
            <span>{tabItem.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: Comprehensive Transformative Themes */}
      {activeTab === 'themes' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {COMPREHENSIVE_THEME_PRESETS.map((theme) => {
              const isSelected = activeTheme.id === theme.id;
              return (
                <article
                  key={theme.id}
                  data-testid={`theme-card-${theme.id}`}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3.5 transition-all bg-white ${
                    isSelected
                      ? 'border-[#0E7C5B] ring-2 ring-[#0E7C5B]/20 shadow-sm'
                      : 'border-[#E2DFD7] hover:border-[#0E7C5B]/60'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Miniature Live Visual Preview Strip */}
                    <div
                      className="rounded-xl border overflow-hidden h-24 p-2 flex flex-col justify-between"
                      style={{
                        backgroundColor: theme.swatches.canvas,
                        borderColor: theme.isDark ? '#253041' : '#E2DFD7',
                      }}
                    >
                      <div
                        className="h-6 rounded-md px-2 flex items-center justify-between"
                        style={{
                          backgroundColor: theme.swatches.header,
                          color: theme.swatches.accentText,
                        }}
                      >
                        <span className="text-[10px] font-bold text-white truncate">
                          {draft.siteName || 'كنز اليمن'}
                        </span>
                        <span
                          className="w-8 h-2.5 rounded-sm"
                          style={{ backgroundColor: theme.swatches.accent }}
                        />
                      </div>

                      <div
                        className={`grid gap-1.5 ${
                          theme.patch.gridColumns === 3
                            ? 'grid-cols-3'
                            : 'grid-cols-4'
                        }`}
                      >
                        {Array.from({ length: theme.patch.gridColumns }).map(
                          (_, idx) => (
                            <div
                              key={idx}
                              className="h-10 rounded-md border p-1 flex flex-col justify-between"
                              style={{
                                backgroundColor: theme.swatches.surface,
                                borderColor: theme.isDark
                                  ? '#253041'
                                  : '#E2DFD7',
                              }}
                            >
                              <span
                                className="w-full h-3 rounded-xs opacity-20"
                                style={{
                                  backgroundColor: theme.swatches.accent,
                                }}
                              />
                              <span
                                className="w-2/3 h-1.5 rounded-full"
                                style={{
                                  backgroundColor: theme.swatches.accent,
                                }}
                              />
                            </div>
                          )
                        )}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-extrabold text-[#121619]">
                          {theme.nameAr}
                        </h3>
                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/15"
                            style={{ backgroundColor: theme.swatches.header }}
                            title="لون الشريط العلوي"
                          />
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/15"
                            style={{ backgroundColor: theme.swatches.accent }}
                            title="لون التمييز"
                          />
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/15"
                            style={{ backgroundColor: theme.swatches.canvas }}
                            title="لون الخلفية"
                          />
                        </div>
                      </div>
                      <p className="text-xs text-[#4B5563] leading-relaxed">
                        {theme.taglineAr}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F0EAE0]">
                    <span className="text-[11px] font-semibold text-[#6B7280] font-mono-num">
                      {theme.patch.gridColumns} أعمدة ·{' '}
                      {theme.patch.uiDensity === 'compact'
                        ? 'مضغوط'
                        : theme.patch.uiDensity === 'comfortable'
                          ? 'مريح'
                          : 'متوازن'}
                    </span>
                    <button
                      type="button"
                      data-testid={`theme-preset-${theme.id}`}
                      onClick={() => handleApplyComprehensiveTheme(theme.id)}
                      className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                        isSelected
                          ? 'bg-[#0E7C5B] text-white'
                          : 'bg-[#F7F6F2] hover:bg-[#121619] text-[#121619] hover:text-white border border-[#D1CEC5]'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>مُطبّق</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>تطبيق الثيم</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Fine-Tune Visual Surface, Shell & Card Geometry */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-[#121619]">
              ضبط مظهر السطح والإطار والبطاقات بشكل مستقل
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#4B5563]">
                  ثيم السطح العام (فاتح / داكن)
                </span>
                <select
                  data-testid="studio-surface-theme-select"
                  value={surfaceTheme.id}
                  onChange={(e) =>
                    onUpdateDraft({
                      platformSurfaceTheme: e.target
                        .value as SiteContentConfig['platformSurfaceTheme'],
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                >
                  {PLATFORM_SURFACE_THEME_PRESETS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.labelAr}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#4B5563]">
                  هيكل التصفح الرئيسي
                </span>
                <select
                  data-testid="studio-shell-mode-select"
                  value={shellPreset.id}
                  onChange={(e) =>
                    onUpdateDraft({
                      appShellMode: e.target
                        .value as SiteContentConfig['appShellMode'],
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                >
                  {APP_SHELL_MODE_PRESETS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.labelAr}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#4B5563]">
                  هندسة وزوايا البطاقات
                </span>
                <select
                  data-testid="studio-card-style-select"
                  value={cardStyle.id}
                  onChange={(e) =>
                    onUpdateDraft({
                      platformCardStyle: e.target
                        .value as SiteContentConfig['platformCardStyle'],
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                >
                  {PLATFORM_CARD_STYLE_PRESETS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.labelAr}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#4B5563]">
                  مجموعة الألوان المميزة
                </span>
                <select
                  data-testid="studio-color-palette-select"
                  value={palettePreset.id}
                  onChange={(e) =>
                    onUpdateDraft({
                      storefrontColorPalette: e.target
                        .value as SiteContentConfig['storefrontColorPalette'],
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                >
                  {STOREFRONT_PALETTE_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.labelAr}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Section Reordering, Visibility, Density & Card Elements */}
      {activeTab === 'order_visibility' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Sortable Sections List */}
          <div className="lg:col-span-7 bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F0EAE0]">
              <div>
                <h3 className="text-sm font-extrabold text-[#121619]">
                  ترتيب وإظهار أقسام الواجهة الرئيسية
                </h3>
                <p className="text-[11px] text-[#6B7280]">
                  حرّك أي قسم لأعلى أو لأسفل أو أوقفه لإخفائه فورياً عن الزوار والمستخدمين.
                </p>
              </div>
              <button
                type="button"
                data-testid="studio-reset-section-order"
                onClick={handleResetSectionsOrder}
                className="h-8 px-2.5 rounded-lg border border-[#D1CEC5] bg-[#FAF9F6] hover:bg-white text-[11px] font-bold text-[#121619] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>الترتيب الافتراضي</span>
              </button>
            </div>

            <div className="space-y-2">
              {sectionOrder.map((secId, index) => {
                const meta = sectionMetaMap.get(secId);
                const visible = isSectionVisible(secId, draft);
                return (
                  <div
                    key={secId}
                    data-testid={`studio-section-row-${secId}`}
                    className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                      visible
                        ? 'bg-[#FAF9F6] border-[#E2DFD7]'
                        : 'bg-[#EFECE4] border-dashed border-[#D1CEC5]'
                    }`}
                  >
                    <div className={`flex items-center gap-2.5 min-w-0 ${visible ? '' : 'opacity-65'}`}>
                      <span className="w-6 h-6 rounded-lg bg-white border border-[#E2DFD7] text-[11px] font-extrabold text-[#121619] flex items-center justify-center shrink-0 font-mono-num">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-[#121619] truncate">
                          {meta?.labelAr || secId}
                        </div>
                        <div className="text-[11px] text-[#6B7280] truncate">
                          {meta?.summaryAr}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        data-testid={`section-move-up-${secId}`}
                        disabled={index === 0}
                        onClick={() => handleMoveSection(secId, 'up')}
                        aria-label={`رفع قسم ${meta?.labelAr || secId}`}
                        title="تحريك لأعلى"
                        className="w-8 h-8 rounded-lg border border-[#D1CEC5] bg-white hover:bg-[#ECFDF5] hover:border-[#0E7C5B] text-[#121619] inline-flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        data-testid={`section-move-down-${secId}`}
                        disabled={index === sectionOrder.length - 1}
                        onClick={() => handleMoveSection(secId, 'down')}
                        aria-label={`خفض قسم ${meta?.labelAr || secId}`}
                        title="تحريك لأسفل"
                        className="w-8 h-8 rounded-lg border border-[#D1CEC5] bg-white hover:bg-[#ECFDF5] hover:border-[#0E7C5B] text-[#121619] inline-flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        data-testid={`section-toggle-${secId}`}
                        onClick={() => handleToggleSection(secId)}
                        className={`h-8 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer border transition-colors ${
                          visible
                            ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                            : 'bg-white text-[#4B5563] border-[#D1CEC5] hover:text-[#121619]'
                        }`}
                      >
                        {visible ? (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>ظاهر</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>مخفي</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Density, Grid Columns, Card Elements & Global Chrome */}
          <div className="lg:col-span-5 space-y-4">
            {/* Density & Columns */}
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#121619]">
                  <Columns className="w-4 h-4 text-[#0E7C5B]" />
                  <span>عدد الأعمدة وكثافة البطاقات</span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {([2, 3, 4] as const).map((cols) => (
                    <button
                      key={cols}
                      type="button"
                      data-testid={`studio-grid-cols-${cols}`}
                      onClick={() => onUpdateDraft({ gridColumns: cols })}
                      className={`h-9 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                        gridColumns === cols
                          ? 'bg-[#121619] text-white border-[#121619]'
                          : 'bg-[#FAF9F6] text-[#4B5563] border-[#E2DFD7] hover:text-[#121619]'
                      }`}
                    >
                      {cols} في الصف
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {(
                    [
                      ['compact', 'مضغوط وسريع'],
                      ['balanced', 'متوازن'],
                      ['comfortable', 'واسع ومريح'],
                    ] as [UiDensityMode, string][]
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      data-testid={`studio-density-${mode}`}
                      onClick={() => onUpdateDraft({ uiDensity: mode })}
                      className={`h-9 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                        density === mode
                          ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                          : 'bg-[#FAF9F6] text-[#4B5563] border-[#E2DFD7] hover:text-[#121619]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Card Element Visibility Checkboxes */}
              <div className="space-y-2 pt-3 border-t border-[#F0EAE0]">
                <h4 className="text-xs font-extrabold text-[#121619]">
                  عناصر البطاقات الظاهرة للزوار
                </h4>
                <div className="grid grid-cols-1 gap-1.5">
                  {CARD_ELEMENT_OPTIONS.map((opt) => {
                    const checked = Boolean(cardElements[opt.key]);
                    return (
                      <label
                        key={opt.key}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] cursor-pointer"
                      >
                        <span className="text-xs font-semibold text-[#121619]">
                          {opt.labelAr}
                        </span>
                        <input
                          type="checkbox"
                          data-testid={`studio-card-el-${opt.key}`}
                          checked={checked}
                          onChange={() => handleToggleCardElement(opt.key)}
                          className="w-4 h-4 accent-[#0E7C5B] cursor-pointer"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Global Chrome & Bottom Nav Controls */}
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3">
              <h4 className="text-xs font-extrabold text-[#121619]">
                عناصر التصفح العامة والشريط السفلي
              </h4>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] cursor-pointer text-xs font-semibold">
                  <span>إظهار الفوتر</span>
                  <input
                    type="checkbox"
                    checked={draft.showFooter !== false}
                    onChange={(e) =>
                      onUpdateDraft({ showFooter: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] cursor-pointer text-xs font-semibold">
                  <span>تبديل الزوار للعرض</span>
                  <input
                    type="checkbox"
                    checked={draft.allowVisitorLayoutSwitch !== false}
                    onChange={(e) =>
                      onUpdateDraft({
                        allowVisitorLayoutSwitch: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] cursor-pointer text-xs font-semibold">
                  <span>التنبيه العلوي</span>
                  <input
                    type="checkbox"
                    checked={Boolean(draft.announcementEnabled)}
                    onChange={(e) =>
                      onUpdateDraft({ announcementEnabled: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] cursor-pointer text-xs font-semibold">
                  <span>الشريط السفلي للجوال</span>
                  <input
                    type="checkbox"
                    checked={draft.defaultBottomNavEnabled !== false}
                    onChange={(e) =>
                      onUpdateDraft({
                        defaultBottomNavEnabled: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                </label>
              </div>

              {draft.defaultBottomNavEnabled !== false && (
                <div className="pt-2 border-t border-[#F0EAE0] space-y-1.5">
                  <div className="text-[11px] font-bold text-[#6B7280]">
                    أزرار الشريط السفلي المفعّلة (بحد أدنى زرين)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {BOTTOM_NAV_ITEM_CATALOG.map((nav) => {
                      const active = currentBottomItems.includes(nav.id);
                      return (
                        <button
                          key={nav.id}
                          type="button"
                          onClick={() => handleToggleBottomItem(nav.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            active
                              ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                              : 'bg-[#FAF9F6] text-[#4B5563] border-[#E2DFD7]'
                          }`}
                        >
                          {nav.labelAr}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <FloatingButtonsSettingsCard
            value={draft.floatingButtons}
            onChange={(nextFloatingButtons) =>
              onUpdateDraft({ floatingButtons: nextFloatingButtons })
            }
          />
        </div>
      )}

      {/* TAB 3: Per-Section View Layouts & Quick Inline Copy */}
      {activeTab === 'sections_copy' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Section View Modes Matrix */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-2 border-b border-[#F0EAE0] pb-2.5">
              <LayoutGrid className="w-4 h-4 text-[#0E7C5B]" />
              <h3 className="text-sm font-extrabold text-[#121619]">
                تخطيطات الأقسام والشاشات الافتراضية
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#4B5563]">
                  تصميم الواجهة الرئيسية
                </span>
                <select
                  value={stylePreset.id}
                  onChange={(e) =>
                    onUpdateDraft({
                      storefrontDisplayStyle: e.target
                        .value as SiteContentConfig['storefrontDisplayStyle'],
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                >
                  {STOREFRONT_STYLE_PRESETS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.labelAr}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#4B5563]">
                  عرض شبكة المتاجر المعتمدة
                </span>
                <select
                  value={storesLayout.id}
                  onChange={(e) =>
                    onUpdateDraft({
                      storesSectionLayout: e.target
                        .value as SiteContentConfig['storesSectionLayout'],
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                >
                  {STORES_SECTION_LAYOUT_PRESETS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.labelAr}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#4B5563]">
                  عرض كتالوج المنتجات
                </span>
                <select
                  value={catalogLayout.id}
                  onChange={(e) =>
                    onUpdateDraft({
                      defaultCatalogLayout: e.target
                        .value as SiteContentConfig['defaultCatalogLayout'],
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                >
                  {STORE_LAYOUT_PRESETS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.labelAr}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#4B5563]">
                  طريقة عرض سوق الحراج
                </span>
                <select
                  data-testid="studio-haraj-layout-select"
                  value={harajMode.id}
                  onChange={(e) =>
                    onUpdateDraft({
                      harajLayoutMode: e.target
                        .value as SiteContentConfig['harajLayoutMode'],
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                >
                  {HARAJ_LAYOUT_PRESETS.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.labelAr}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#4B5563]">
                  طريقة عرض بوابة العقارات
                </span>
                <select
                  data-testid="studio-realestate-layout-select"
                  value={realEstateMode.id}
                  onChange={(e) =>
                    onUpdateDraft({
                      realEstateLayoutMode: e.target
                        .value as SiteContentConfig['realEstateLayoutMode'],
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                >
                  {REAL_ESTATE_LAYOUT_PRESETS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.labelAr}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#4B5563]">
                  طريقة عرض النقل المباشر
                </span>
                <select
                  value={transportMode.id}
                  onChange={(e) =>
                    onUpdateDraft({
                      transportLayoutMode: e.target
                        .value as SiteContentConfig['transportLayoutMode'],
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                >
                  {TRANSPORT_LAYOUT_PRESETS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.labelAr}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#4B5563]">
                  نمط لوحة الإدارة
                </span>
                <select
                  value={adminWorkspace.id}
                  onChange={(e) =>
                    onUpdateDraft({
                      adminWorkspaceMode: e.target
                        .value as SiteContentConfig['adminWorkspaceMode'],
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                >
                  {ADMIN_WORKSPACE_MODE_PRESETS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.labelAr}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[#4B5563]">
                    ملاءمة الشاشة
                  </span>
                  <select
                    value={draft.defaultDisplayFit || 'auto_fit'}
                    onChange={(e) =>
                      onUpdateDraft({
                        defaultDisplayFit: e.target
                          .value as SiteContentConfig['defaultDisplayFit'],
                      })
                    }
                    className="w-full h-10 px-2.5 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                  >
                    {DISPLAY_FIT_PRESETS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.labelAr}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[#4B5563]">
                    التكبير الافتراضي
                  </span>
                  <select
                    value={draft.defaultZoomPercent || 100}
                    onChange={(e) =>
                      onUpdateDraft({
                        defaultZoomPercent: Number(
                          e.target.value
                        ) as UiZoomPercent,
                      })
                    }
                    className="w-full h-10 px-2.5 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                  >
                    {VALID_ZOOM_PERCENTS.map((z) => (
                      <option key={z} value={z}>
                        {z}%
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          </div>

          {/* Inline Copy & Announcement Quick Editor */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-2 border-b border-[#F0EAE0] pb-2.5">
              <Type className="w-4 h-4 text-[#0E7C5B]" />
              <h3 className="text-sm font-extrabold text-[#121619]">
                تعديل سريع لعناوين ونصوص الواجهات
              </h3>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[#4B5563]">
                    اسم المنصة في الترويسة
                  </span>
                  <input
                    type="text"
                    value={draft.siteName || ''}
                    onChange={(e) =>
                      onUpdateDraft({ siteName: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[#4B5563]">
                    زر البدء الرئيسي (CTA)
                  </span>
                  <input
                    type="text"
                    value={draft.storefrontPrimaryCta || ''}
                    onChange={(e) =>
                      onUpdateDraft({ storefrontPrimaryCta: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#4B5563]">
                  العنوان الرئيسي لواجهة المتجر (الهيرو)
                </span>
                <input
                  type="text"
                  data-testid="studio-headline-input"
                  value={draft.storefrontHeadline || ''}
                  onChange={(e) =>
                    onUpdateDraft({ storefrontHeadline: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-bold text-[#121619]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#4B5563]">
                  نص الشريط الإعلاني العلوي
                </span>
                <input
                  type="text"
                  value={draft.announcementText || ''}
                  onChange={(e) =>
                    onUpdateDraft({ announcementText: e.target.value })
                  }
                  placeholder="مثال: شحن سريع خلال 24 ساعة لجميع المحافظات..."
                  className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-medium text-[#121619]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[#4B5563]">
                    عنوان بوابة الحراج
                  </span>
                  <input
                    type="text"
                    value={draft.harajTitle || ''}
                    onChange={(e) =>
                      onUpdateDraft({ harajTitle: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-medium text-[#121619]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-[#4B5563]">
                    عنوان بوابة العقارات
                  </span>
                  <input
                    type="text"
                    value={draft.realEstateTitle || ''}
                    onChange={(e) =>
                      onUpdateDraft({ realEstateTitle: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-medium text-[#121619]"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
