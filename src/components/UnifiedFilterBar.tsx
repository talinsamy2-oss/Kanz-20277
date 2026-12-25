import React, { useState } from 'react';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import type { AppShellModeId, StorefrontColorPaletteId } from '../types/platform';
import { resolveStorefrontColorPalette } from '../utils/storefrontLayoutEngine';

export interface UnifiedFilterQuickToggle {
  id: string;
  label: string;
  active: boolean;
  onClick: () => void;
  testId?: string;
}

export interface UnifiedCategoryCard {
  id: string;
  label: string;
  count?: number;
  countLabel?: string;
  image?: string;
  active?: boolean;
  onClick: () => void;
  badgeText?: string;
  testId?: string;
}

export interface UnifiedFilterChip {
  id: string;
  label: string;
  onRemove: () => void;
}

export interface UnifiedFilterBarProps {
  ariaLabel: string;
  shellMode?: AppShellModeId;
  colorPalette?: StorefrontColorPaletteId;
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  searchInputId?: string;
  primaryControls?: React.ReactNode;
  desktopExtraControls?: React.ReactNode;
  mobileExtraControls?: React.ReactNode;
  quickToggles?: UnifiedFilterQuickToggle[];
  categoryCards?: UnifiedCategoryCard[];
  hideCategoryCardsOnDesktop?: boolean;
  activeFilterChips?: UnifiedFilterChip[];
  activeFilterCount: number;
  onResetFilters?: () => void;
  resultCount: number;
  resultLabel: string;
  trailingActions?: React.ReactNode;
  testId?: string;
}

export function getStickyBarTopClass(shellMode?: AppShellModeId): string {
  if (shellMode === 'command_bar') {
    return 'top-12 md:top-[92px]';
  }
  if (shellMode === 'floating_dock') {
    return 'top-12 md:top-14';
  }
  return 'top-14 md:top-16';
}

export const UnifiedFilterBar: React.FC<UnifiedFilterBarProps> = ({
  ariaLabel,
  shellMode,
  colorPalette = 'royal_mocha',
  searchValue,
  onSearchChange,
  searchPlaceholder,
  searchInputId = 'unified-filter-search',
  primaryControls,
  desktopExtraControls,
  mobileExtraControls,
  quickToggles = [],
  categoryCards = [],
  hideCategoryCardsOnDesktop = false,
  activeFilterChips = [],
  activeFilterCount,
  onResetFilters,
  resultCount,
  resultLabel,
  trailingActions,
  testId,
}) => {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const stickyTopClass = getStickyBarTopClass(shellMode);
  const hasCollapsibleContent =
    Boolean(mobileExtraControls) ||
    Boolean(desktopExtraControls) ||
    quickToggles.length > 0;

  const marketPalette = resolveStorefrontColorPalette(colorPalette);

  return (
    <section
      data-testid={testId}
      aria-label={ariaLabel}
      className={`sticky ${stickyTopClass} z-30 border-b py-2 sm:py-2.5 shadow-sm backdrop-blur-md transition-colors`}
      style={{
        backgroundColor: marketPalette.heroBg,
        color: marketPalette.heroText,
        borderColor: marketPalette.borderColor,
      }}
    >
      <div className="max-w-[1320px] mx-auto px-3 sm:px-6 space-y-2">
        {/* Row 1: Search, Governorate / Primary dropdown, Quick toggles, Sort button, Count, Reset & Actions */}
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 sm:gap-2">
          {/* Search box */}
          <div className="relative flex-1 min-w-[115px] sm:min-w-[160px]">
            <Search
              className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none opacity-75"
              style={{ color: marketPalette.heroSubtext }}
            />
            <label htmlFor={searchInputId} className="sr-only">
              {searchPlaceholder}
            </label>
            <input
              id={searchInputId}
              type="search"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full h-9 pr-8 pl-7 text-xs sm:text-[13px] rounded-lg border focus:outline-none transition-colors"
              style={{
                backgroundColor: marketPalette.secondaryBtnBg,
                color: marketPalette.heroText,
                borderColor: marketPalette.secondaryBtnBorder,
              }}
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="مسح نص البحث"
                className="absolute left-2 top-1/2 -translate-y-1/2 opacity-75 hover:opacity-100 cursor-pointer"
                style={{ color: marketPalette.heroSubtext }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Primary Controls (e.g. Governorate Dropdown) */}
          {primaryControls && (
            <div className="shrink-0 flex items-center">
              {primaryControls}
            </div>
          )}

          {/* Desktop inline extra controls & quick toggles */}
          {(desktopExtraControls || quickToggles.length > 0) && (
            <div className="hidden lg:flex items-center gap-1.5 shrink-0">
              {desktopExtraControls}
              {quickToggles.map((toggle) => (
                <button
                  key={toggle.id}
                  type="button"
                  data-testid={toggle.testId}
                  onClick={toggle.onClick}
                  className="h-9 px-2.5 text-[11px] font-bold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  style={
                    toggle.active
                      ? {
                          backgroundColor: marketPalette.ctaBg,
                          color: marketPalette.ctaText,
                          borderColor: marketPalette.ctaBg,
                        }
                      : {
                          backgroundColor: marketPalette.secondaryBtnBg,
                          color: marketPalette.secondaryBtnText,
                          borderColor: marketPalette.secondaryBtnBorder,
                        }
                  }
                >
                  {toggle.label}
                </button>
              ))}
            </div>
          )}

          {/* Mobile/Tablet Collapsible Drawer Trigger Button (فرز) */}
          {hasCollapsibleContent && (
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              aria-expanded={mobileFiltersOpen}
              className="lg:hidden h-9 px-2.5 inline-flex items-center gap-1 text-[11px] font-bold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              style={
                mobileFiltersOpen || activeFilterCount > 0
                  ? {
                      backgroundColor: marketPalette.ctaBg,
                      color: marketPalette.ctaText,
                      borderColor: marketPalette.ctaBg,
                    }
                  : {
                      backgroundColor: marketPalette.secondaryBtnBg,
                      color: marketPalette.secondaryBtnText,
                      borderColor: marketPalette.secondaryBtnBorder,
                    }
              }
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>فرز</span>
              {activeFilterCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-black/30 font-mono-num text-[11px] leading-none">
                  {activeFilterCount}
                </span>
              )}
            </button>
          )}

          {/* Result Count + 1-Click Reset + Trailing Actions */}
          <div className="flex items-center gap-1 shrink-0 mr-auto sm:mr-0">
            <span
              data-testid={testId ? `${testId}-count` : undefined}
              className="inline-flex items-center gap-1 h-9 px-2.5 rounded-lg border text-[11px] whitespace-nowrap"
              style={{
                backgroundColor: marketPalette.secondaryBtnBg,
                color: marketPalette.heroSubtext,
                borderColor: marketPalette.secondaryBtnBorder,
              }}
            >
              <strong
                className="font-mono-num tabular-nums"
                style={{ color: marketPalette.heroText }}
              >
                {resultCount}
              </strong>
              <span>{resultLabel}</span>
            </span>

            {activeFilterCount > 0 && onResetFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                aria-label="إعادة ضبط الفلاتر"
                title="إعادة ضبط الفلاتر"
                className="inline-flex items-center justify-center gap-1 h-9 px-2 rounded-lg border text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors"
                style={{
                  backgroundColor: marketPalette.secondaryBtnBg,
                  color: marketPalette.heroSubtext,
                  borderColor: marketPalette.secondaryBtnBorder,
                }}
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                <span className="hidden md:inline text-amber-200">ضبط</span>
              </button>
            )}

            {trailingActions}
          </div>
        </div>

        {/* Mobile/Tablet Collapsible Filter Panel */}
        {mobileFiltersOpen && hasCollapsibleContent && (
          <div
            className="lg:hidden pt-2 border-t flex flex-wrap items-center gap-1.5"
            style={{ borderColor: marketPalette.statDividerColor }}
          >
            {mobileExtraControls || desktopExtraControls}
            {quickToggles.map((toggle) => (
              <button
                key={toggle.id}
                type="button"
                data-testid={toggle.testId ? `${toggle.testId}-mobile` : undefined}
                onClick={toggle.onClick}
                className="h-8 px-2.5 text-[11px] font-bold rounded-lg border whitespace-nowrap cursor-pointer transition-colors"
                style={
                  toggle.active
                    ? {
                        backgroundColor: marketPalette.ctaBg,
                        color: marketPalette.ctaText,
                        borderColor: marketPalette.ctaBg,
                      }
                    : {
                        backgroundColor: marketPalette.secondaryBtnBg,
                        color: marketPalette.secondaryBtnText,
                        borderColor: marketPalette.secondaryBtnBorder,
                      }
                }
              >
                {toggle.label}
              </button>
            ))}
          </div>
        )}

        {/* Row 2: Visual Category Cards Carousel (hidden on desktop when sidebar already shows categories) */}
        {categoryCards.length > 0 && (
          <div
            className={`overflow-x-auto no-scrollbar flex items-stretch gap-2 sm:gap-2.5 pt-0.5 ${
              hideCategoryCardsOnDesktop ? 'lg:hidden' : ''
            }`}
          >
            {categoryCards.map((card) => {
              const isActive = Boolean(card.active);
              return (
                <button
                  key={card.id}
                  type="button"
                  data-testid={card.testId}
                  onClick={card.onClick}
                  aria-label={`${card.label} (${card.count ?? 0} ${card.countLabel || 'عنصر'})`}
                  className={`group relative w-36 sm:w-48 h-[64px] sm:h-[74px] rounded-xl overflow-hidden border text-right shrink-0 transition-all duration-300 hover:-translate-y-0.5 cursor-pointer ${
                    isActive ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-black/50' : ''
                  }`}
                  style={{
                    borderColor: isActive
                      ? marketPalette.ctaBg
                      : marketPalette.borderColor,
                    backgroundColor: marketPalette.imageFrameBg || '#1A0E08',
                  }}
                >
                  {card.image && (
                    <img
                      src={card.image}
                      alt={card.label}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (!img.dataset.fbApplied) {
                          img.dataset.fbApplied = '1';
                          img.src = '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';
                        }
                      }}
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/20" />
                  <div className="relative z-10 h-full p-2 flex flex-col justify-between text-white">
                    <div className="flex items-center justify-between gap-1">
                      {card.count !== undefined && (
                        <span className="px-1.5 py-0.5 rounded bg-black/60 backdrop-blur-xs text-[11px] font-bold font-mono-num">
                          {card.count} {card.countLabel || 'صنف'}
                        </span>
                      )}
                      <span className="px-1.5 py-0.5 rounded bg-white/20 backdrop-blur-xs text-[11px] font-semibold">
                        {card.badgeText || 'تصفح'}
                      </span>
                    </div>
                    <div className="text-[11px] sm:text-xs font-bold leading-snug line-clamp-1 drop-shadow-xs">
                      {card.label}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Row 3: Active Filter Chips */}
        {activeFilterChips.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5 text-[11px]">
            {activeFilterChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={chip.onRemove}
                title="إلغاء هذا الفلتر"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                style={{
                  backgroundColor: marketPalette.secondaryBtnBg,
                  color: marketPalette.heroSubtext,
                  borderColor: marketPalette.secondaryBtnBorder,
                }}
              >
                <span>{chip.label}</span>
                <X className="w-3 h-3 opacity-75 hover:opacity-100" />
              </button>
            ))}
            {onResetFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="px-2 py-1 text-[11px] font-bold text-amber-300 hover:text-amber-200 underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                مسح الكل
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
