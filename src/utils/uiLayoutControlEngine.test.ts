import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPREHENSIVE_THEME_PRESETS,
  DEFAULT_CARD_ELEMENTS,
  DEFAULT_STOREFRONT_SECTION_ORDER,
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
} from './uiLayoutControlEngine';
import { sanitizeSiteContentInput } from './siteContentEngine';

describe('uiLayoutControlEngine', () => {
  it('defines 6 comprehensive transformative themes with complete visual and layout patches', () => {
    assert.equal(COMPREHENSIVE_THEME_PRESETS.length, 6);
    const ids = new Set(COMPREHENSIVE_THEME_PRESETS.map((t) => t.id));
    assert.ok(ids.has('yemen_emerald_clean'));
    assert.ok(ids.has('midnight_executive'));
    assert.ok(ids.has('bento_editorial'));
    assert.ok(ids.has('express_compact'));
    assert.ok(ids.has('coastal_glass'));
    assert.ok(ids.has('sand_atelier'));
  });

  it('applies midnight_executive with dark obsidian theme and sharp layout modes', () => {
    const patch = applyComprehensiveThemePreset('midnight_executive');
    assert.equal(patch.activeComprehensiveTheme, 'midnight_executive');
    assert.equal(patch.platformSurfaceTheme, 'obsidian_dark');
    assert.equal(patch.platformCardStyle, 'editorial_sharp');
    assert.equal(patch.appShellMode, 'sidebar_rail');
    assert.equal(patch.realEstateLayoutMode, 'split_showcase');
    assert.equal(patch.transportLayoutMode, 'compact_dispatch');
  });

  it('applies express_compact with compact density, compact lists, and hidden hero/trust', () => {
    const patch = applyComprehensiveThemePreset('express_compact');
    assert.equal(patch.uiDensity, 'compact');
    assert.equal(patch.harajLayoutMode, 'compact_list');
    assert.equal(patch.realEstateLayoutMode, 'comparison_rows');
    assert.equal(patch.showHeroSection, false);
    assert.ok(patch.hiddenSections.includes('hero'));
    assert.ok(patch.hiddenSections.includes('trust'));
    assert.equal(patch.storefrontSectionOrder[0], 'categories');
  });

  it('resolves unknown comprehensive theme safely to yemen_emerald_clean', () => {
    const preset = resolveComprehensiveThemePreset('unknown_theme');
    assert.equal(preset.id, 'yemen_emerald_clean');
  });

  it('reorders sections up and down safely while respecting array bounds', () => {
    const start = [...DEFAULT_STOREFRONT_SECTION_ORDER];
    // hero is index 0 -> moving up keeps order identical
    assert.deepEqual(moveSectionInOrder(start, 'hero', 'up'), start);

    // Move 'stores' up one slot (above engagement_hub)
    const movedUp = moveSectionInOrder(start, 'stores', 'up');
    const storesIdx = movedUp.indexOf('stores');
    const hubIdx = movedUp.indexOf('engagement_hub');
    assert.ok(storesIdx < hubIdx);

    // Move 'hero' down
    const movedDown = moveSectionInOrder(start, 'hero', 'down');
    assert.equal(movedDown[0], 'categories');
    assert.equal(movedDown[1], 'hero');
  });

  it('toggles section visibility cleanly and integrates with isSectionVisible', () => {
    const first = toggleSectionVisibility([], 'trust');
    assert.equal(first.visible, false);
    assert.deepEqual(first.hiddenSections, ['trust']);
    assert.equal(
      isSectionVisible('trust', { hiddenSections: first.hiddenSections }),
      false
    );
    assert.equal(
      isSectionVisible('products', { hiddenSections: first.hiddenSections }),
      true
    );

    const second = toggleSectionVisibility(first.hiddenSections, 'trust');
    assert.equal(second.visible, true);
    assert.deepEqual(second.hiddenSections, []);
  });

  it('sanitizes malformed section orders by deduplicating and restoring missing sections', () => {
    const cleaned = sanitizeStorefrontSectionOrder([
      'stores',
      'stores',
      'invalid_section',
      'products',
    ]);
    assert.equal(cleaned[0], 'stores');
    assert.equal(cleaned[1], 'products');
    assert.equal(cleaned.length, DEFAULT_STOREFRONT_SECTION_ORDER.length);
  });

  it('sanitizes hidden sections, density, grid columns, and card elements cleanly', () => {
    assert.deepEqual(
      sanitizeHiddenSections(['hero', 'hero', 'not_real']),
      ['hero']
    );
    assert.equal(sanitizeUiDensity('compact'), 'compact');
    assert.equal(sanitizeUiDensity('weird', 'balanced'), 'balanced');
    assert.equal(sanitizeGridColumns(2), 2);
    assert.equal(sanitizeGridColumns(99, 4), 4);

    const cards = sanitizeCardElements({
      showImage: false,
      showSecondaryPrice: false,
    });
    assert.equal(cards.showImage, false);
    assert.equal(cards.showSecondaryPrice, false);
    assert.equal(cards.showLocation, DEFAULT_CARD_ELEMENTS.showLocation);
  });

  it('preserves full theme and ordering changes through sanitizeSiteContentInput', () => {
    const patch = applyComprehensiveThemePreset('bento_editorial');
    const customOrder = moveSectionInOrder(patch.storefrontSectionOrder, 'stores', 'up');
    const sanitized = sanitizeSiteContentInput({
      ...patch,
      storefrontSectionOrder: customOrder,
      hiddenSections: ['trust'],
      cardElements: {
        showImage: true,
        showLocation: false,
        showRatingOrViews: true,
        showSecondaryPrice: false,
        showQuickAction: true,
        showVerifiedBadge: true,
      },
    });

    assert.equal(sanitized.activeComprehensiveTheme, 'bento_editorial');
    assert.equal(sanitized.platformSurfaceTheme, 'mocha_atelier');
    assert.equal(sanitized.uiDensity, 'comfortable');
    assert.equal(sanitized.gridColumns, 3);
    assert.deepEqual(sanitized.storefrontSectionOrder, customOrder);
    assert.deepEqual(sanitized.hiddenSections, ['trust']);
    assert.equal(sanitized.cardElements?.showLocation, false);
    assert.equal(sanitized.cardElements?.showSecondaryPrice, false);
  });
});
