import React, { useState } from 'react';
import {
  Building2,
  Check,
  Columns2,
  Eye,
  LayoutGrid,
  LayoutList,
  Layers,
  List,
  Maximize2,
  Monitor,
  Palette,
  PanelRight,
  Save,
  Sparkles,
  Store,
  Table2,
  Tag,
  Truck,
  Zap,
} from 'lucide-react';
import type {
  AdminWorkspaceModeId,
  AppShellModeId,
  BottomNavItemId,
  DisplayFitModeId,
  HarajLayoutModeId,
  PlatformCardStyleId,
  PlatformSurfaceThemeId,
  RealEstateLayoutModeId,
  SiteContentConfig,
  StoreDisplayLayoutId,
  StorefrontDisplayStyleId,
  StoresSectionLayoutId,
  TransportLayoutModeId,
  UiZoomPercent,
} from '../../types/platform';
import {
  BOTTOM_NAV_ITEM_CATALOG,
  DEFAULT_BOTTOM_NAV_ITEMS,
  DISPLAY_FIT_PRESETS,
  VALID_ZOOM_PERCENTS,
  clampZoomPercent,
  sanitizeBottomNavItems,
  sanitizeDisplayFitMode,
} from '../../utils/displayPreferences';
import {
  ADMIN_WORKSPACE_MODE_PRESETS,
  APP_SHELL_MODE_PRESETS,
  HARAJ_LAYOUT_PRESETS,
  MARKETPLACE_COMBO_PRESETS,
  PLATFORM_CARD_STYLE_PRESETS,
  PLATFORM_EXPERIENCE_PRESETS,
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
import { STORE_LAYOUT_PRESETS, resolveStoreLayout } from '../../utils/storeThemeEngine';

interface MarketplaceLayoutStudioProps {
  draft: SiteContentConfig;
  saving: boolean;
  hasUnsavedChanges?: boolean;
  onUpdateDraft: (patch: Partial<SiteContentConfig>) => void;
  onPublishDraft: (nextDraft: SiteContentConfig, message?: string) => Promise<void>;
  onPreviewStorefront?: () => void;
}

const ShellWireframe: React.FC<{ shellId: AppShellModeId; accent: string }> = ({
  shellId,
  accent,
}) => {
  if (shellId === 'sidebar_rail') {
    return (
      <div className="w-full h-20 rounded-lg border border-[#E2DFD7] bg-[#F8FAFC] p-1.5 flex gap-1.5 overflow-hidden">
        <div className="w-1/4 rounded bg-white border border-[#E2DFD7] p-1 flex flex-col gap-1">
          <div className="h-2 rounded" style={{ backgroundColor: accent }} />
          <div className="h-1.5 w-3/4 rounded bg-[#CBD5E1]" />
          <div className="h-1.5 w-2/3 rounded bg-[#CBD5E1]" />
          <div className="h-1.5 w-4/5 rounded bg-[#CBD5E1]" />
        </div>
        <div className="flex-1 flex flex-col gap-1">
          <div className="h-3.5 rounded bg-white border border-[#E2DFD7]" />
          <div className="flex-1 rounded bg-white border border-[#E2DFD7]" />
        </div>
      </div>
    );
  }
  if (shellId === 'floating_dock') {
    return (
      <div className="w-full h-20 rounded-lg border border-[#E2DFD7] bg-[#F8FAFC] p-1.5 flex flex-col justify-between overflow-hidden relative">
        <div className="h-3.5 rounded bg-white border border-[#E2DFD7] px-1.5 flex items-center justify-between">
          <div className="w-8 h-1.5 rounded bg-[#0F172A]/70" />
          <div className="w-6 h-1.5 rounded" style={{ backgroundColor: accent }} />
        </div>
        <div className="flex-1 my-1 rounded bg-white border border-[#E2DFD7]" />
        <div className="mx-auto w-3/4 h-3.5 rounded-full bg-white border border-[#CBD5E1] shadow-xs flex items-center justify-center gap-1 px-2">
          <div className="w-3 h-1.5 rounded" style={{ backgroundColor: accent }} />
          <div className="w-3 h-1.5 rounded bg-[#94A3B8]" />
          <div className="w-3 h-1.5 rounded bg-[#94A3B8]" />
          <div className="w-3 h-1.5 rounded bg-[#94A3B8]" />
        </div>
      </div>
    );
  }
  if (shellId === 'command_bar') {
    return (
      <div className="w-full h-20 rounded-lg border border-[#E2DFD7] bg-[#F8FAFC] p-1.5 flex flex-col gap-1 overflow-hidden">
        <div className="h-3 rounded bg-white border border-[#E2DFD7] px-1.5 flex items-center justify-between">
          <div className="w-8 h-1.5 rounded bg-[#0F172A]" />
          <div className="w-5 h-1.5 rounded" style={{ backgroundColor: accent }} />
        </div>
        <div className="h-3 rounded bg-[#E2E8F0]/80 px-1.5 flex items-center gap-1.5 border-b border-[#CBD5E1]">
          <div className="w-5 h-1.5 rounded-t border-b-2" style={{ borderColor: accent }} />
          <div className="w-5 h-1 rounded bg-[#94A3B8]" />
          <div className="w-5 h-1 rounded bg-[#94A3B8]" />
          <div className="w-5 h-1 rounded bg-[#94A3B8]" />
        </div>
        <div className="flex-1 grid grid-cols-4 gap-1">
          <div className="rounded bg-white border border-[#E2DFD7]" />
          <div className="rounded bg-white border border-[#E2DFD7]" />
          <div className="rounded bg-white border border-[#E2DFD7]" />
          <div className="rounded bg-white border border-[#E2DFD7]" />
        </div>
      </div>
    );
  }
  return (
    <div className="w-full h-20 rounded-lg border border-[#E2DFD7] bg-[#F8FAFC] p-1.5 flex flex-col gap-1.5 overflow-hidden">
      <div className="h-4 rounded bg-white border border-[#E2DFD7] px-1.5 flex items-center justify-between">
        <div className="w-6 h-1.5 rounded bg-[#0F172A]" />
        <div className="flex items-center gap-1">
          <div className="w-4 h-1.5 rounded" style={{ backgroundColor: accent }} />
          <div className="w-3.5 h-1 rounded bg-[#94A3B8]" />
          <div className="w-3.5 h-1 rounded bg-[#94A3B8]" />
          <div className="w-2.5 h-1 rounded bg-[#CBD5E1]" />
        </div>
        <div className="w-5 h-2 rounded" style={{ backgroundColor: accent }} />
      </div>
      <div className="flex-1 grid grid-cols-4 gap-1">
        <div className="rounded bg-white border border-[#E2DFD7]" />
        <div className="rounded bg-white border border-[#E2DFD7]" />
        <div className="rounded bg-white border border-[#E2DFD7]" />
        <div className="rounded bg-white border border-[#E2DFD7]" />
      </div>
    </div>
  );
};

const StyleWireframe: React.FC<{ styleId: StorefrontDisplayStyleId; accentColor: string }> = ({
  styleId,
  accentColor,
}) => {
  if (styleId === 'executive_minimal') {
    return (
      <div className="w-full h-20 rounded-lg border border-[#E2DFD7] bg-[#F7F6F2] p-2 flex flex-col gap-1.5 overflow-hidden">
        <div
          className="h-5 rounded px-2 flex items-center justify-between"
          style={{ backgroundColor: '#121619' }}
        >
          <div className="w-20 h-1.5 rounded bg-white/80" />
          <div className="w-10 h-2.5 rounded" style={{ backgroundColor: accentColor }} />
        </div>
        <div className="grid grid-cols-4 gap-1 flex-1">
          <div className="bg-white border border-[#E2DFD7] rounded" />
          <div className="bg-white border border-[#E2DFD7] rounded" />
          <div className="bg-white border border-[#E2DFD7] rounded" />
          <div className="bg-white border border-[#E2DFD7] rounded" />
        </div>
      </div>
    );
  }
  if (styleId === 'sidebar_catalog') {
    return (
      <div className="w-full h-20 rounded-lg border border-[#E2DFD7] bg-[#F7F6F2] p-2 flex flex-col gap-1.5 overflow-hidden">
        <div className="h-3.5 rounded bg-[#121619] flex items-center px-2">
          <div className="w-16 h-1.5 rounded bg-white/80" />
        </div>
        <div className="flex gap-1.5 flex-1">
          <div
            className="w-1/4 rounded bg-white border p-1 flex flex-col gap-1"
            style={{ borderColor: accentColor }}
          >
            <div className="h-1.5 w-full rounded" style={{ backgroundColor: accentColor }} />
            <div className="h-1 w-3/4 rounded bg-[#D1CEC5]" />
            <div className="h-1 w-2/3 rounded bg-[#D1CEC5]" />
          </div>
          <div className="flex-1 grid grid-cols-2 gap-1">
            <div className="bg-white border border-[#E2DFD7] rounded" />
            <div className="bg-white border border-[#E2DFD7] rounded" />
            <div className="bg-white border border-[#E2DFD7] rounded" />
            <div className="bg-white border border-[#E2DFD7] rounded" />
          </div>
        </div>
      </div>
    );
  }
  if (styleId === 'spotlight_gallery') {
    return (
      <div className="w-full h-20 rounded-lg border border-[#E2DFD7] bg-[#F7F6F2] p-2 flex flex-col gap-1.5 overflow-hidden">
        <div className="h-7 rounded bg-[#121619] flex items-center justify-between px-2">
          <div className="space-y-1">
            <div className="w-16 h-1.5 rounded bg-white/85" />
            <div className="w-10 h-1 rounded" style={{ backgroundColor: accentColor }} />
          </div>
          <div className="w-8 h-5 rounded bg-white/20" />
        </div>
        <div className="grid grid-cols-2 gap-1.5 flex-1">
          <div className="bg-white border border-[#E2DFD7] rounded flex items-center p-1 gap-1">
            <div className="w-5 h-full rounded bg-[#E2DFD7]" />
            <div className="flex-1 h-1.5 rounded bg-[#D1CEC5]" />
          </div>
          <div className="bg-white border border-[#E2DFD7] rounded flex items-center p-1 gap-1">
            <div className="w-5 h-full rounded bg-[#E2DFD7]" />
            <div className="flex-1 h-1.5 rounded bg-[#D1CEC5]" />
          </div>
        </div>
      </div>
    );
  }
  if (styleId === 'directory_compact') {
    return (
      <div className="w-full h-20 rounded-lg border border-[#E2DFD7] bg-[#F7F6F2] p-2 flex flex-col gap-1 overflow-hidden">
        <div className="h-3.5 rounded bg-[#121619] flex items-center justify-between px-2">
          <div className="w-14 h-1.5 rounded bg-white/80" />
          <div className="w-6 h-1.5 rounded" style={{ backgroundColor: accentColor }} />
        </div>
        <div className="h-3 rounded bg-white border border-[#E2DFD7] flex items-center justify-between px-1.5">
          <div className="w-16 h-1 rounded bg-[#121619]/40" />
          <div className="w-5 h-1.5 rounded" style={{ backgroundColor: accentColor }} />
        </div>
        <div className="h-3 rounded bg-white border border-[#E2DFD7] flex items-center justify-between px-1.5">
          <div className="w-20 h-1 rounded bg-[#121619]/40" />
          <div className="w-5 h-1.5 rounded" style={{ backgroundColor: accentColor }} />
        </div>
        <div className="h-3 rounded bg-white border border-[#E2DFD7] flex items-center justify-between px-1.5">
          <div className="w-12 h-1 rounded bg-[#121619]/40" />
          <div className="w-5 h-1.5 rounded" style={{ backgroundColor: accentColor }} />
        </div>
      </div>
    );
  }
  return (
    <div className="w-full h-20 rounded-lg border border-[#E2DFD7] bg-[#F7F6F2] p-2 flex flex-col gap-1.5 overflow-hidden">
      <div className="h-7 rounded bg-[#121619] grid grid-cols-2 gap-1.5 p-1.5">
        <div className="space-y-1">
          <div className="w-12 h-1.5 rounded bg-white/85" />
          <div className="w-7 h-1.5 rounded" style={{ backgroundColor: accentColor }} />
        </div>
        <div className="rounded bg-white/20" />
      </div>
      <div className="grid grid-cols-4 gap-1 flex-1">
        <div className="bg-white border border-[#E2DFD7] rounded" />
        <div className="bg-white border border-[#E2DFD7] rounded" />
        <div className="bg-white border border-[#E2DFD7] rounded" />
        <div className="bg-white border border-[#E2DFD7] rounded" />
      </div>
    </div>
  );
};

export const MarketplaceLayoutStudio: React.FC<MarketplaceLayoutStudioProps> = ({
  draft,
  saving,
  hasUnsavedChanges = false,
  onUpdateDraft,
  onPublishDraft,
  onPreviewStorefront,
}) => {
  const [studioFocus, setStudioFocus] = useState<
    'all' | 'platform_shell' | 'storefront' | 'sections'
  >('all');

  const activeShell = resolveAppShellMode(draft.appShellMode);
  const activeSurface = resolvePlatformSurfaceTheme(draft.platformSurfaceTheme);
  const activeCardStyle = resolvePlatformCardStyle(draft.platformCardStyle);
  const activeAdminMode = resolveAdminWorkspaceMode(draft.adminWorkspaceMode);
  const activeStyle = resolveStorefrontDisplayStyle(draft.storefrontDisplayStyle);
  const activePalette = resolveStorefrontColorPalette(draft.storefrontColorPalette);
  const activeStoresLayout = resolveStoresSectionLayout(draft.storesSectionLayout);
  const activeCatalogLayout = resolveStoreLayout(draft.defaultCatalogLayout);
  const activeHarajLayout = resolveHarajLayoutMode(draft.harajLayoutMode);
  const activeRealEstateLayout = resolveRealEstateLayoutMode(draft.realEstateLayoutMode);
  const activeTransportLayout = resolveTransportLayoutMode(draft.transportLayoutMode);

  const showHero = draft.showHeroSection !== false;
  const showCats = draft.showCategoryBar !== false;
  const allowSwitch = draft.allowVisitorLayoutSwitch !== false;

  const applyExperiencePreset = (presetId: string) => {
    const preset = PLATFORM_EXPERIENCE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onUpdateDraft({
      appShellMode: preset.appShellMode,
      platformSurfaceTheme: preset.platformSurfaceTheme,
      platformCardStyle: preset.platformCardStyle,
      adminWorkspaceMode: preset.adminWorkspaceMode,
      storefrontDisplayStyle: preset.storefrontDisplayStyle,
      storefrontColorPalette: preset.storefrontColorPalette,
      storesSectionLayout: preset.storesSectionLayout,
      defaultCatalogLayout: preset.defaultCatalogLayout,
      harajLayoutMode: preset.harajLayoutMode,
      realEstateLayoutMode: preset.realEstateLayoutMode,
      transportLayoutMode: preset.transportLayoutMode,
      showHeroSection: preset.showHeroSection,
      showCategoryBar: preset.showCategoryBar,
    });
  };

  const applyCombo = (comboId: string) => {
    const combo = MARKETPLACE_COMBO_PRESETS.find((c) => c.id === comboId);
    if (!combo) return;
    onUpdateDraft({
      storefrontDisplayStyle: combo.displayStyle,
      storefrontColorPalette: combo.colorPalette,
      storesSectionLayout: combo.storesLayout,
      defaultCatalogLayout: combo.catalogLayout,
      showHeroSection: combo.showHeroSection,
      showCategoryBar: combo.showCategoryBar,
    });
  };

  const showShellSection = studioFocus === 'all' || studioFocus === 'platform_shell';
  const showStorefrontSection = studioFocus === 'all' || studioFocus === 'storefront';
  const showOtherSections = studioFocus === 'all' || studioFocus === 'sections';

  return (
    <div className="space-y-6" data-testid="marketplace-layout-studio">
      {/* Studio Master Live Preview & Publish Header */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#E2DFD7] pb-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#121619] flex items-center gap-2">
              <Eye className="w-4 h-4 text-[#0E7C5B]" />
              <span>استوديو هندسة الواجهات وأساليب العرض الشامل</span>
            </h3>
            <p className="text-xs text-[#4B5563] mt-1 leading-relaxed">
              التنقل: <strong className="text-[#121619]">{activeShell.shortAr}</strong>
              <span aria-hidden="true"> · </span>
              المظهر العام: <strong className="text-[#121619]">{activeSurface.labelAr}</strong>
              <span aria-hidden="true"> · </span>
              البطاقات: <strong className="text-[#121619]">{activeCardStyle.shortAr}</strong>
              <span aria-hidden="true"> · </span>
              السوق: <strong className="text-[#121619]">{activeStyle.shortAr}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onPreviewStorefront && (
              <button
                type="button"
                data-testid="studio-preview-storefront-btn"
                onClick={onPreviewStorefront}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] bg-white border border-[#0E7C5B] text-[#0E7C5B] text-xs sm:text-sm font-bold rounded-xl hover:bg-[#ECFDF5] whitespace-nowrap cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                <span>معاينة في الواجهة</span>
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void onPublishDraft(
                  draft,
                  `تم اعتماد ونشر هندسة الواجهات "${activeShell.shortAr}" وسمة "${activeSurface.labelAr}" مع نمط "${activeStyle.labelAr}" على جميع واجهات المنصة.`
                )
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-[#0E7C5B] text-white text-xs sm:text-sm font-bold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'جاري النشر...' : 'اعتماد ونشر نمط السوق العام'}</span>
            </button>
          </div>
        </div>

        {/* Studio Focus Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              ['all', 'الاستوديو الشامل (الكل)'],
              ['platform_shell', '1. هيكل التنقل والمظهر العام'],
              ['storefront', '2. واجهة السوق العام والمتاجر'],
              ['sections', '3. أنماط الحراج والعقارات والنقل'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStudioFocus(id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                studioFocus === id
                  ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                  : 'bg-[#FAF9F6] text-[#4B5563] border-[#E2DFD7] hover:text-[#121619]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Simulated Live Viewport Preview */}
        <div
          className="rounded-xl border overflow-hidden"
          style={{
            backgroundColor: activeSurface.canvasBg,
            borderColor: activeSurface.borderColor,
            color: activeSurface.textColor,
          }}
          data-testid="marketplace-live-preview"
        >
          <div
            className="px-3.5 py-2 border-b flex items-center justify-between gap-2 text-[11px]"
            style={{
              backgroundColor: activeSurface.surfaceBg,
              borderColor: activeSurface.borderColor,
            }}
          >
            <div className="flex items-center gap-2 font-bold min-w-0">
              <Monitor className="w-3.5 h-3.5 shrink-0" style={{ color: activeSurface.accentColor }} />
              <span className="truncate">{draft.siteName}</span>
              <span className="hidden sm:inline truncate" style={{ color: activeSurface.textMutedColor }}>
                · {activeShell.shortAr}
              </span>
            </div>
            {activeShell.id === 'top_bar' && (
              <div className="hidden md:flex items-center gap-3 text-[11px] font-semibold">
                <span
                  className="border-b-2 pb-0.5"
                  style={{ color: activeSurface.accentColor, borderColor: activeSurface.accentColor }}
                >
                  المتاجر
                </span>
                <span style={{ color: activeSurface.textMutedColor }}>النقل</span>
                <span style={{ color: activeSurface.textMutedColor }}>بيع وشراء</span>
                <span style={{ color: activeSurface.textMutedColor }}>العقارات</span>
                <span style={{ color: activeSurface.textMutedColor }}>المزيد ▾</span>
              </div>
            )}
            <span
              className="font-semibold shrink-0"
              style={{ color: activeSurface.accentColor }}
            >
              {activeSurface.isDark ? 'وضع ليلي تنفيذي' : 'وضع نهاري سحابي'}
            </span>
          </div>

          {activeShell.id === 'command_bar' && (
            <div
              className="px-3.5 py-1.5 border-b flex items-center gap-4 text-[11px] font-semibold overflow-x-auto no-scrollbar"
              style={{
                backgroundColor: activeSurface.surfaceMutedBg,
                borderColor: activeSurface.borderColor,
              }}
            >
              <span
                className="border-b-2 pb-0.5 whitespace-nowrap"
                style={{ color: activeSurface.accentColor, borderColor: activeSurface.accentColor }}
              >
                المتاجر والخدمات
              </span>
              <span className="whitespace-nowrap" style={{ color: activeSurface.textMutedColor }}>
                النقل والتوصيل
              </span>
              <span className="whitespace-nowrap" style={{ color: activeSurface.textMutedColor }}>
                بيع وشراء
              </span>
              <span className="whitespace-nowrap" style={{ color: activeSurface.textMutedColor }}>
                العقارات
              </span>
              <span className="whitespace-nowrap" style={{ color: activeSurface.textMutedColor }}>
                طلباتي
              </span>
            </div>
          )}

          <div className={activeShell.id === 'sidebar_rail' ? 'flex items-stretch' : 'relative'}>
            {activeShell.id === 'sidebar_rail' && (
              <div
                className="hidden sm:flex w-40 shrink-0 border-l p-2.5 flex-col gap-1.5 text-[11px]"
                style={{
                  backgroundColor: activeSurface.surfaceBg,
                  borderColor: activeSurface.borderColor,
                }}
              >
                <div
                  className="px-2 py-1 rounded text-white font-bold"
                  style={{ backgroundColor: activeSurface.accentColor }}
                >
                  المتاجر والخدمات
                </div>
                <div className="px-2 py-1 rounded" style={{ color: activeSurface.textMutedColor }}>
                  النقل والتوصيل
                </div>
                <div className="px-2 py-1 rounded" style={{ color: activeSurface.textMutedColor }}>
                  بيع وشراء ({activeHarajLayout.shortAr})
                </div>
                <div className="px-2 py-1 rounded" style={{ color: activeSurface.textMutedColor }}>
                  العقارات ({activeRealEstateLayout.shortAr})
                </div>
              </div>
            )}

            <div className="flex-1 min-w-0">
              {showHero && (
                <div
                  className="px-4 py-3 border-b flex items-center justify-between gap-4"
                  style={{
                    backgroundColor: activePalette.heroBg,
                    color: activePalette.heroText,
                    borderColor: activePalette.borderColor,
                  }}
                >
                  <div className="min-w-0 space-y-1">
                    <div
                      className="text-[11px] font-semibold truncate"
                      style={{ color: activePalette.kickerColor }}
                    >
                      {draft.storefrontKicker}
                    </div>
                    <div className="text-sm font-bold truncate">
                      {activeStyle.id === 'executive_minimal'
                        ? `${draft.siteName} · طلب فوري مدمج`
                        : draft.storefrontHeadline}
                    </div>
                  </div>
                  <span
                    className="px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: activePalette.ctaBg,
                      color: activePalette.ctaText,
                    }}
                  >
                    {draft.storefrontPrimaryCta}
                  </span>
                </div>
              )}

              <div
                className={`p-3.5 gap-3 ${
                  activeStyle.id === 'sidebar_catalog'
                    ? 'grid grid-cols-1 md:grid-cols-12'
                    : 'space-y-2.5'
                }`}
              >
                {activeStyle.id === 'sidebar_catalog' && (
                  <div
                    className="md:col-span-3 border rounded-lg p-2.5 space-y-1.5"
                    style={{
                      backgroundColor: activeSurface.surfaceBg,
                      borderColor: activeSurface.borderColor,
                    }}
                  >
                    <div className="text-[11px] font-bold">تصفية الأقسام</div>
                    <div
                      className="h-5 rounded px-2 flex items-center text-[10px]"
                      style={{
                        backgroundColor: activeSurface.surfaceMutedBg,
                        color: activeSurface.textMutedColor,
                      }}
                    >
                      بحث سريع...
                    </div>
                  </div>
                )}

                <div
                  className={
                    activeStyle.id === 'sidebar_catalog'
                      ? 'md:col-span-9 space-y-2'
                      : 'space-y-2'
                  }
                >
                  <div
                    className={
                      activeStoresLayout.id === 'horizontal_strips'
                        ? 'space-y-1.5'
                        : activeStoresLayout.id === 'grid_2_wide'
                          ? 'grid grid-cols-2 gap-2'
                          : activeStoresLayout.id === 'carousel_scroll'
                            ? 'grid grid-cols-3 gap-2'
                            : 'grid grid-cols-4 gap-2'
                    }
                  >
                    {['محمصة حراز', 'مناحل دوعن', 'طاقة سبأ', 'سوق التموين'].map((name) => (
                      <div
                        key={name}
                        className={`border p-2 ${
                          activeStoresLayout.id === 'horizontal_strips'
                            ? 'flex items-center justify-between'
                            : 'space-y-1'
                        }`}
                        style={{
                          backgroundColor: activeSurface.surfaceBg,
                          borderColor: activeSurface.borderColor,
                          borderRadius: `${activeCardStyle.radiusPx}px`,
                        }}
                      >
                        <div className="text-[11px] font-bold truncate">{name}</div>
                        <div
                          className="text-[10px] font-mono-num"
                          style={{ color: activeSurface.textMutedColor }}
                        >
                          4.9 · {activeStoresLayout.shortAr}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                {activeShell.id === 'floating_dock' && (
                  <div className="pt-2 flex justify-center">
                    <div
                      className="inline-flex items-center gap-2.5 px-3 py-1 rounded-full border shadow-sm text-[11px] font-semibold"
                      style={{
                        backgroundColor: activeSurface.headerBg,
                        borderColor: activeSurface.borderColor,
                      }}
                    >
                      <span style={{ color: activeSurface.accentColor }}>المتاجر</span>
                      <span style={{ color: activeSurface.textMutedColor }}>النقل</span>
                      <span style={{ color: activeSurface.textMutedColor }}>بيع وشراء</span>
                      <span style={{ color: activeSurface.textMutedColor }}>العقارات</span>
                      <span className="border-r pr-2" style={{ borderColor: activeSurface.borderColor, color: activeSurface.textMutedColor }}>
                        إخفاء
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Holistic 1-Click Experience Presets */}
      {showShellSection && (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
          <div className="border-b border-[#E2DFD7] pb-3">
            <h3 className="text-base font-bold text-[#121619] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0E7C5B]" />
              <span>تجارب متكاملة بضغطة واحدة لجميع واجهات المنصة</span>
            </h3>
            <p className="text-xs text-[#4B5563] mt-0.5">
              تضبط هذه القوالب أسلوب التنقل، والمظهر العام (نهاري/ليلي)، وهندسة البطاقات، والسوق العام، والحراج، والعقارات، ولوحة التحكم دفعة واحدة
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {PLATFORM_EXPERIENCE_PRESETS.map((exp) => {
              const isMatched =
                activeShell.id === exp.appShellMode &&
                activeSurface.id === exp.platformSurfaceTheme &&
                activeCardStyle.id === exp.platformCardStyle &&
                activeStyle.id === exp.storefrontDisplayStyle;
              return (
                <button
                  key={exp.id}
                  type="button"
                  data-experience-preset={exp.id}
                  onClick={() => applyExperiencePreset(exp.id)}
                  className={`text-right p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${
                    isMatched
                      ? 'border-[#0E7C5B] bg-[#ECFDF5]/60 ring-1 ring-[#0E7C5B]'
                      : 'border-[#E2DFD7] bg-[#FAF9F6] hover:border-[#0E7C5B]'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#121619]">
                        {exp.titleAr}
                      </span>
                      {isMatched && <Check className="w-4 h-4 text-[#0E7C5B] shrink-0" />}
                    </div>
                    <p className="text-xs text-[#4B5563] leading-relaxed">
                      {exp.subtitleAr}
                    </p>
                  </div>
                  <div className="text-[11px] font-semibold text-[#0E7C5B]">
                    {resolveAppShellMode(exp.appShellMode).shortAr} ·{' '}
                    {resolvePlatformSurfaceTheme(exp.platformSurfaceTheme).labelAr}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Platform Navigation Shell + Surface Theme + Card Geometry + Admin Mode */}
      {showShellSection && (
        <div className="space-y-6">
          {/* App Shell Mode */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
            <div className="border-b border-[#E2DFD7] pb-3">
              <h3 className="text-base font-bold text-[#121619] flex items-center gap-2">
                <Monitor className="w-4 h-4 text-[#0E7C5B]" />
                <span>أسلوب عرض والتنقل بين البوابات (آلية عرض الواجهات)</span>
              </h3>
              <p className="text-xs text-[#4B5563] mt-0.5">
                يتحكم في كيفية تنقل المستخدمين بين المتاجر، النقل، الحراج، العقارات، وبوابات العمل
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {APP_SHELL_MODE_PRESETS.map((shell) => {
                const selected = activeShell.id === shell.id;
                return (
                  <button
                    key={shell.id}
                    type="button"
                    data-app-shell-option={shell.id}
                    aria-pressed={selected}
                    onClick={() => onUpdateDraft({ appShellMode: shell.id })}
                    className={`text-right p-3.5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${
                      selected
                        ? 'border-[#0E7C5B] bg-[#F2FBF8] ring-1 ring-[#0E7C5B]'
                        : 'border-[#E2DFD7] bg-white hover:border-[#0E7C5B]'
                    }`}
                  >
                    <div className="space-y-2 w-full">
                      <ShellWireframe
                        shellId={shell.id}
                        accent={activeSurface.accentColor}
                      />
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="text-xs sm:text-sm font-bold text-[#121619] leading-snug">
                          {shell.labelAr}
                        </span>
                        {selected && <Check className="w-4 h-4 text-[#0E7C5B] shrink-0 mt-0.5" />}
                      </div>
                      <p className="text-[11px] text-[#4B5563] leading-relaxed">
                        {shell.descriptionAr}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-[#E2DFD7]/70 text-[11px] font-semibold text-[#0E7C5B]">
                      الأنسب لـ: {shell.bestForAr}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Global Surface Theme & Card Style */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
              <div className="border-b border-[#E2DFD7] pb-3">
                <h3 className="text-base font-bold text-[#121619] flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[#0E7C5B]" />
                  <span>السمة اللونية الشاملة للمنصة (النهارية والليلية)</span>
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PLATFORM_SURFACE_THEME_PRESETS.map((theme) => {
                  const selected = activeSurface.id === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      data-platform-theme-option={theme.id}
                      aria-pressed={selected}
                      onClick={() =>
                        onUpdateDraft({
                          platformSurfaceTheme: theme.id as PlatformSurfaceThemeId,
                        })
                      }
                      className={`text-right p-3.5 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                        selected
                          ? 'border-[#0E7C5B] bg-[#F2FBF8] ring-1 ring-[#0E7C5B]'
                          : 'border-[#E2DFD7] bg-[#FAF9F6] hover:border-[#0E7C5B]'
                      }`}
                    >
                      <div
                        className="h-8 rounded-lg border flex items-center justify-between px-2.5"
                        style={{
                          backgroundColor: theme.canvasBg,
                          borderColor: theme.borderColor,
                        }}
                      >
                        <span
                          className="text-[11px] font-bold"
                          style={{ color: theme.textColor }}
                        >
                          {theme.isDark ? 'ليلي فاخر' : 'نهاري نقي'}
                        </span>
                        <div className="flex items-center gap-1">
                          <span
                            className="w-4 h-4 rounded"
                            style={{ backgroundColor: theme.surfaceBg, border: `1px solid ${theme.borderColor}` }}
                          />
                          <span
                            className="w-4 h-4 rounded"
                            style={{ backgroundColor: theme.accentColor }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#121619]">
                          {theme.labelAr}
                        </span>
                        {selected && <Check className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />}
                      </div>
                      <p className="text-[11px] text-[#4B5563] leading-relaxed">
                        {theme.subtitleAr}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-6">
              {/* Card Geometry */}
              <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3.5">
                <div className="border-b border-[#E2DFD7] pb-2.5">
                  <h3 className="text-sm font-bold text-[#121619]">
                    هندسة البطاقات والحواف
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PLATFORM_CARD_STYLE_PRESETS.map((cardOpt) => {
                    const selected = activeCardStyle.id === cardOpt.id;
                    return (
                      <button
                        key={cardOpt.id}
                        type="button"
                        data-card-style-option={cardOpt.id}
                        aria-pressed={selected}
                        onClick={() =>
                          onUpdateDraft({
                            platformCardStyle: cardOpt.id as PlatformCardStyleId,
                          })
                        }
                        className={`text-right p-3 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                          selected
                            ? 'border-[#0E7C5B] bg-[#F2FBF8] ring-1 ring-[#0E7C5B]'
                            : 'border-[#E2DFD7] bg-[#FAF9F6] hover:border-[#0E7C5B]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-[#121619]">
                            {cardOpt.labelAr}
                          </span>
                          {selected && <Check className="w-3.5 h-3.5 text-[#0E7C5B]" />}
                        </div>
                        <p className="text-[11px] text-[#4B5563] leading-snug">
                          {cardOpt.descriptionAr}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Admin Dashboard Workspace Mode */}
              <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3.5">
                <div className="border-b border-[#E2DFD7] pb-2.5">
                  <h3 className="text-sm font-bold text-[#121619]">
                    تخطيط لوحة التحكم الإدارية
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-2.5">
                  {ADMIN_WORKSPACE_MODE_PRESETS.map((modeOpt) => {
                    const selected = activeAdminMode.id === modeOpt.id;
                    return (
                      <button
                        key={modeOpt.id}
                        type="button"
                        data-admin-mode-option={modeOpt.id}
                        aria-pressed={selected}
                        onClick={() =>
                          onUpdateDraft({
                            adminWorkspaceMode: modeOpt.id as AdminWorkspaceModeId,
                          })
                        }
                        className={`text-right p-3 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                          selected
                            ? 'border-[#0E7C5B] bg-[#F2FBF8] ring-1 ring-[#0E7C5B]'
                            : 'border-[#E2DFD7] bg-[#FAF9F6] hover:border-[#0E7C5B]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#121619]">
                            {modeOpt.labelAr}
                          </span>
                          {selected && <Check className="w-3.5 h-3.5 text-[#0E7C5B]" />}
                        </div>
                        <p className="text-[11px] text-[#4B5563]">
                          {modeOpt.descriptionAr}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Default Zoom, Display Fit & Bottom Nav Configuration */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
            <div className="border-b border-[#E2DFD7] pb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#121619] flex items-center gap-2">
                  <Maximize2 className="w-4 h-4 text-[#0E7C5B]" />
                  <span>المقياس الافتراضي للنوافذ، ملائمة العرض، والشريط السفلي</span>
                </h3>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  تُطبق كإعداد افتراضي لجميع المستخدمين الجدد مع إمكانية تخصيص كل مستخدم لها من القائمة الجانبية
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Default Zoom Scale */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#121619]">
                  نسبة التكبير الافتراضية ({clampZoomPercent(draft.defaultZoomPercent, 100)}%)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {VALID_ZOOM_PERCENTS.map((pct) => {
                    const selected =
                      clampZoomPercent(draft.defaultZoomPercent, 100) === pct;
                    return (
                      <button
                        key={pct}
                        type="button"
                        onClick={() =>
                          onUpdateDraft({
                            defaultZoomPercent: pct as UiZoomPercent,
                          })
                        }
                        className={`px-3 py-1.5 rounded-lg border text-xs font-mono-num font-semibold cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                            : 'bg-[#FAF9F6] text-[#121619] border-[#E2DFD7] hover:border-[#0E7C5B]'
                        }`}
                      >
                        {pct}%
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Default Display Fit */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#121619]">
                  وضع ملائمة العرض الافتراضي
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {DISPLAY_FIT_PRESETS.map((preset) => {
                    const currentFit = sanitizeDisplayFitMode(
                      draft.defaultDisplayFit,
                      'auto_fit'
                    );
                    const selected = currentFit === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          onUpdateDraft({
                            defaultDisplayFit: preset.id as DisplayFitModeId,
                          })
                        }
                        className={`px-2.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                            : 'bg-[#FAF9F6] text-[#121619] border-[#E2DFD7] hover:border-[#0E7C5B]'
                        }`}
                      >
                        {preset.shortAr}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Default Bottom Nav Toggle & Elements */}
              <div className="space-y-2.5">
                <label className="flex items-center justify-between p-2.5 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl cursor-pointer">
                  <span className="text-xs font-bold text-[#121619]">
                    تفعيل الشريط السفلي افتراضياً
                  </span>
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

                <div className="flex flex-wrap gap-1.5">
                  {BOTTOM_NAV_ITEM_CATALOG.map((item) => {
                    const activeItems = sanitizeBottomNavItems(
                      draft.defaultBottomNavItems,
                      DEFAULT_BOTTOM_NAV_ITEMS
                    );
                    const checked = activeItems.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          const next = checked
                            ? activeItems.filter((x) => x !== item.id)
                            : DEFAULT_BOTTOM_NAV_ITEMS.filter(
                                (x) => x === item.id || activeItems.includes(x)
                              );
                          onUpdateDraft({
                            defaultBottomNavItems: next as BottomNavItemId[],
                          });
                        }}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#ECFDF5] border-[#0E7C5B] text-[#065F46]'
                            : 'bg-[#FAF9F6] border-[#E2DFD7] text-[#6B7280]'
                        }`}
                      >
                        {item.labelAr} {checked ? '✓' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Storefront Quick 1-Click Combos + 5 Display Styles + 5 Hero Palettes + Stores & Catalog Layouts */}
      {showStorefrontSection && (
        <div className="space-y-6">
          {/* Quick 1-Click Combos */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DFD7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#121619] flex items-center gap-2">
                  <Zap className="w-4 h-4 text-[#0E7C5B]" />
                  <span>قوالب وتجهيزات جاهزة بضغطة واحدة للسوق العام</span>
                </h3>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  اختر تركيبة متكاملة تجمع هيكل العرض والألوان وطريقة عرض المتاجر والمنتجات معاً
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {MARKETPLACE_COMBO_PRESETS.map((combo) => {
                const isMatched =
                  activeStyle.id === combo.displayStyle &&
                  activePalette.id === combo.colorPalette &&
                  activeStoresLayout.id === combo.storesLayout &&
                  activeCatalogLayout.id === combo.catalogLayout;
                return (
                  <button
                    key={combo.id}
                    type="button"
                    data-combo-id={combo.id}
                    onClick={() => applyCombo(combo.id)}
                    className={`text-right p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${
                      isMatched
                        ? 'border-[#0E7C5B] bg-[#ECFDF5]/60 ring-1 ring-[#0E7C5B]'
                        : 'border-[#E2DFD7] bg-[#FAF9F6] hover:border-[#0E7C5B]'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#121619]">
                          {combo.titleAr}
                        </span>
                        {isMatched && (
                          <Check className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-[#4B5563] leading-relaxed">
                        {combo.subtitleAr}
                      </p>
                    </div>
                    <div className="text-[11px] text-[#0E7C5B] font-semibold">
                      {resolveStorefrontDisplayStyle(combo.displayStyle).shortAr} ·{' '}
                      {resolveStoresSectionLayout(combo.storesLayout).shortAr} ·{' '}
                      {resolveStoreLayout(combo.catalogLayout).shortAr}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5 Display Architecture Styles */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
            <div className="border-b border-[#E2DFD7] pb-3">
              <h3 className="text-base font-bold text-[#121619] flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0E7C5B]" />
                <span>1. هيكل وطريقة عرض السوق العام (5 أنماط متميزة وعملية)</span>
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {STOREFRONT_STYLE_PRESETS.map((preset) => {
                const selected = activeStyle.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-storefront-style={preset.id}
                    aria-pressed={selected}
                    onClick={() =>
                      onUpdateDraft({ storefrontDisplayStyle: preset.id })
                    }
                    className={`text-right p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                      selected
                        ? 'border-[#0E7C5B] bg-[#F2FBF8] ring-1 ring-[#0E7C5B]'
                        : 'border-[#E2DFD7] bg-white hover:border-[#0E7C5B]'
                    }`}
                  >
                    <div className="space-y-2.5 w-full">
                      <StyleWireframe
                        styleId={preset.id}
                        accentColor={activePalette.ctaBg}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#121619]">
                          {preset.labelAr}
                        </span>
                        {selected && (
                          <Check className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-[#4B5563] leading-relaxed">
                        {preset.descriptionAr}
                      </p>
                    </div>
                    <div className="text-[11px] font-semibold text-[#0E7C5B] pt-2 border-t border-[#E2DFD7] w-full">
                      مناسب لـ: {preset.bestForAr}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5 Color Palettes */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
            <div className="border-b border-[#E2DFD7] pb-3">
              <h3 className="text-base font-bold text-[#121619] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0E7C5B]" />
                <span>2. سمة وألوان واجهة السوق العام (5 لوحات لونية متوازنة)</span>
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {STOREFRONT_PALETTE_PRESETS.map((pal) => {
                const selected = activePalette.id === pal.id;
                return (
                  <button
                    key={pal.id}
                    type="button"
                    data-storefront-palette={pal.id}
                    aria-pressed={selected}
                    onClick={() =>
                      onUpdateDraft({ storefrontColorPalette: pal.id })
                    }
                    className={`text-right p-3.5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                      selected
                        ? 'border-[#0E7C5B] bg-[#F2FBF8] ring-1 ring-[#0E7C5B]'
                        : 'border-[#E2DFD7] bg-white hover:border-[#0E7C5B]'
                    }`}
                  >
                    <div className="space-y-2 w-full">
                      <div
                        className="h-10 rounded-lg border flex items-center justify-between px-2.5"
                        style={{
                          backgroundColor: pal.heroBg,
                          borderColor: pal.borderColor,
                        }}
                      >
                        <span
                          className="text-[11px] font-bold"
                          style={{ color: pal.heroText }}
                        >
                          كنز اليمن
                        </span>
                        <span
                          className="w-5 h-5 rounded"
                          style={{ backgroundColor: pal.ctaBg }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-[#121619]">
                          {pal.labelAr}
                        </span>
                        {selected && (
                          <Check className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-[#4B5563] leading-relaxed">
                        {pal.subtitleAr}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stores Layout + Default Catalog Layout + Toggles */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
              <div className="border-b border-[#E2DFD7] pb-3">
                <h3 className="text-base font-bold text-[#121619] flex items-center gap-2">
                  <Store className="w-4 h-4 text-[#0E7C5B]" />
                  <span>3. طريقة عرض قائمة المتاجر وأصحاب المهن</span>
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STORES_SECTION_LAYOUT_PRESETS.map((layout) => {
                  const selected = activeStoresLayout.id === layout.id;
                  const IconComp =
                    layout.id === 'grid_4'
                      ? LayoutGrid
                      : layout.id === 'grid_2_wide'
                        ? Columns2
                        : layout.id === 'horizontal_strips'
                          ? LayoutList
                          : PanelRight;
                  return (
                    <button
                      key={layout.id}
                      type="button"
                      data-stores-layout={layout.id}
                      aria-pressed={selected}
                      onClick={() =>
                        onUpdateDraft({
                          storesSectionLayout: layout.id as StoresSectionLayoutId,
                        })
                      }
                      className={`text-right p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                        selected
                          ? 'border-[#0E7C5B] bg-[#F2FBF8] ring-1 ring-[#0E7C5B]'
                          : 'border-[#E2DFD7] bg-[#FAF9F6] hover:border-[#0E7C5B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#121619]">
                          <IconComp className="w-4 h-4 text-[#0E7C5B]" />
                          <span>{layout.labelAr}</span>
                        </span>
                        {selected && <Check className="w-3.5 h-3.5 text-[#0E7C5B]" />}
                      </div>
                      <p className="text-[11px] text-[#4B5563] leading-relaxed">
                        {layout.descriptionAr}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
              <div className="border-b border-[#E2DFD7] pb-3">
                <h3 className="text-base font-bold text-[#121619] flex items-center gap-2">
                  <LayoutGrid className="w-4 h-4 text-[#0E7C5B]" />
                  <span>4. نمط عرض المنتجات الافتراضي وخيارات التحكم</span>
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {STORE_LAYOUT_PRESETS.map((preset) => {
                  const selected = activeCatalogLayout.id === preset.id;
                  const IconComp =
                    preset.id === 'grid_cards'
                      ? LayoutGrid
                      : preset.id === 'editorial_showcase'
                        ? Sparkles
                        : preset.id === 'compact_menu'
                          ? List
                          : preset.id === 'visual_catalog'
                            ? Maximize2
                            : Table2;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-default-catalog-layout={preset.id}
                      aria-pressed={selected}
                      onClick={() =>
                        onUpdateDraft({
                          defaultCatalogLayout: preset.id as StoreDisplayLayoutId,
                        })
                      }
                      className={`text-right p-3 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                        selected
                          ? 'border-[#0E7C5B] bg-[#F2FBF8] ring-1 ring-[#0E7C5B]'
                          : 'border-[#E2DFD7] bg-[#FAF9F6] hover:border-[#0E7C5B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#121619]">
                          <IconComp className="w-3.5 h-3.5 text-[#0E7C5B]" />
                          <span>{preset.labelAr}</span>
                        </span>
                        {selected && <Check className="w-3.5 h-3.5 text-[#0E7C5B]" />}
                      </div>
                      <p className="text-[11px] text-[#4B5563] line-clamp-1">
                        {preset.bestForAr}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-[#E2DFD7] space-y-2.5">
                <label className="flex items-center justify-between p-3 bg-[#F7F6F2] rounded-xl cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-[#121619]">
                      إظهار القسم الترحيبي العلوي (Hero)
                    </div>
                    <div className="text-[11px] text-[#4B5563]">
                      إخفاؤه يبدأ السوق العام مباشرة بشريط البحث والمتاجر
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={showHero}
                    onChange={(e) =>
                      onUpdateDraft({ showHeroSection: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                </label>

                <label className="flex items-center justify-between p-3 bg-[#F7F6F2] rounded-xl cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-[#121619]">
                      إظهار شريط الأقسام الرئيسية والفرعية
                    </div>
                    <div className="text-[11px] text-[#4B5563]">
                      يظهر شريط التصفية حسب التصنيفات في السوق العام
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={showCats}
                    onChange={(e) =>
                      onUpdateDraft({ showCategoryBar: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                </label>

                <label className="flex items-center justify-between p-3 bg-[#F7F6F2] rounded-xl cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-[#121619]">
                      السماح للزائر بتبديل طريقة عرض الواجهات مؤقتاً
                    </div>
                    <div className="text-[11px] text-[#4B5563]">
                      يعرض أزرار تبديل النمط للعميل فوق السوق العام والحراج والعقارات
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={allowSwitch}
                    onChange={(e) =>
                      onUpdateDraft({ allowVisitorLayoutSwitch: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Specialized Section Layouts: Haraj, Real Estate, Transport */}
      {showOtherSections && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Haraj Layout Modes */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3.5">
            <div className="border-b border-[#E2DFD7] pb-2.5">
              <h3 className="text-sm font-bold text-[#121619] flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#0E7C5B]" />
                <span>أسلوب عرض سوق الحراج</span>
              </h3>
            </div>
            <div className="space-y-2.5">
              {HARAJ_LAYOUT_PRESETS.map((opt) => {
                const selected = activeHarajLayout.id === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-haraj-layout-option={opt.id}
                    aria-pressed={selected}
                    onClick={() =>
                      onUpdateDraft({ harajLayoutMode: opt.id as HarajLayoutModeId })
                    }
                    className={`w-full text-right p-3 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                      selected
                        ? 'border-[#0E7C5B] bg-[#F2FBF8] ring-1 ring-[#0E7C5B]'
                        : 'border-[#E2DFD7] bg-[#FAF9F6] hover:border-[#0E7C5B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#121619]">
                        {opt.labelAr}
                      </span>
                      {selected && <Check className="w-3.5 h-3.5 text-[#0E7C5B]" />}
                    </div>
                    <p className="text-[11px] text-[#4B5563]">{opt.descriptionAr}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Real Estate Layout Modes */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3.5">
            <div className="border-b border-[#E2DFD7] pb-2.5">
              <h3 className="text-sm font-bold text-[#121619] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#0E7C5B]" />
                <span>أسلوب عرض سوق العقارات</span>
              </h3>
            </div>
            <div className="space-y-2.5">
              {REAL_ESTATE_LAYOUT_PRESETS.map((opt) => {
                const selected = activeRealEstateLayout.id === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-realestate-layout-option={opt.id}
                    aria-pressed={selected}
                    onClick={() =>
                      onUpdateDraft({
                        realEstateLayoutMode: opt.id as RealEstateLayoutModeId,
                      })
                    }
                    className={`w-full text-right p-3 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                      selected
                        ? 'border-[#0E7C5B] bg-[#F2FBF8] ring-1 ring-[#0E7C5B]'
                        : 'border-[#E2DFD7] bg-[#FAF9F6] hover:border-[#0E7C5B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#121619]">
                        {opt.labelAr}
                      </span>
                      {selected && <Check className="w-3.5 h-3.5 text-[#0E7C5B]" />}
                    </div>
                    <p className="text-[11px] text-[#4B5563]">{opt.descriptionAr}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Direct Transport Layout Modes */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3.5">
            <div className="border-b border-[#E2DFD7] pb-2.5">
              <h3 className="text-sm font-bold text-[#121619] flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#0E7C5B]" />
                <span>أسلوب عرض بوابة النقل المباشر</span>
              </h3>
            </div>
            <div className="space-y-2.5">
              {TRANSPORT_LAYOUT_PRESETS.map((opt) => {
                const selected = activeTransportLayout.id === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-transport-layout-option={opt.id}
                    aria-pressed={selected}
                    onClick={() =>
                      onUpdateDraft({
                        transportLayoutMode: opt.id as TransportLayoutModeId,
                      })
                    }
                    className={`w-full text-right p-3 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                      selected
                        ? 'border-[#0E7C5B] bg-[#F2FBF8] ring-1 ring-[#0E7C5B]'
                        : 'border-[#E2DFD7] bg-[#FAF9F6] hover:border-[#0E7C5B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#121619]">
                        {opt.labelAr}
                      </span>
                      {selected && <Check className="w-3.5 h-3.5 text-[#0E7C5B]" />}
                    </div>
                    <p className="text-[11px] text-[#4B5563]">{opt.descriptionAr}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {hasUnsavedChanges && (
        <div className="sticky bottom-[76px] z-30 bg-[#121619] text-white border border-[#2D363F] rounded-2xl px-4 py-3 shadow-2xl flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-medium">
            لديك تعديلات غير منشورة (مثل: <strong className="text-[#D4A459]">{activeStoresLayout.labelAr}</strong> ·{' '}
            <strong className="text-[#D4A459]">{activeCatalogLayout.shortAr}</strong>). اضغط لاعتمادها فوراً على المتجر العام.
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void onPublishDraft(
                draft,
                `تم اعتماد ونشر هندسة الواجهات "${activeShell.shortAr}" وطريقة العرض "${activeStoresLayout.labelAr}" بنجاح.`
              )
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[40px] bg-[#0E7C5B] text-white text-xs sm:text-sm font-bold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'جاري النشر...' : 'اعتماد ونشر التعديلات الآن'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
