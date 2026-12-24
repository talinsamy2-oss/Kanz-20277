import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_CATEGORIES, INITIAL_PRODUCTS, INITIAL_STORES } from '../data/seedData';
import type { PlatformCategory } from '../types/platform';
import {
  countMatchingItemsForCategory,
  getMainCategories,
  getSubCategories,
  hydrateItemCategories,
  matchesCategorySelection,
  resolveCategoryLiveImage,
  resolveItemCategoryLabels,
  validateCategoryPayload,
} from './categoryEngine';

test('getMainCategories and getSubCategories respect activeOnly, vendorType, and sortOrder', () => {
  const customCategories: PlatformCategory[] = [
    ...INITIAL_CATEGORIES,
    {
      id: 'cat-hidden',
      name: 'قسم مخفي',
      parentId: null,
      vendorType: 'all',
      sortOrder: 0,
      active: false,
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    },
    {
      id: 'sub-hidden-child',
      name: 'فرعي تحت مخفي',
      parentId: 'cat-hidden',
      vendorType: 'all',
      sortOrder: 1,
      active: true,
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    },
  ];

  const activeMain = getMainCategories(customCategories, { activeOnly: true });
  assert.equal(activeMain.some((c) => c.id === 'cat-hidden'), false);
  assert.equal(activeMain[0].id, 'cat-coffee');

  const allMain = getMainCategories(customCategories, { activeOnly: false });
  assert.equal(allMain.some((c) => c.id === 'cat-hidden'), true);

  const craftsmanMain = getMainCategories(customCategories, {
    activeOnly: true,
    vendorType: 'craftsman',
  });
  assert.ok(craftsmanMain.some((c) => c.id === 'cat-crafts'));
  assert.ok(craftsmanMain.some((c) => c.id === 'cat-electronics'));
  assert.equal(craftsmanMain.some((c) => c.id === 'cat-coffee'), false);

  // Subcategories under an inactive main category must NOT be returned when activeOnly is true
  const hiddenSubs = getSubCategories(customCategories, 'cat-hidden', {
    activeOnly: true,
  });
  assert.equal(hiddenSubs.length, 0);

  const coffeeSubs = getSubCategories(customCategories, 'cat-coffee', {
    activeOnly: true,
  });
  assert.deepEqual(
    coffeeSubs.map((s) => s.id),
    ['sub-coffee-harazi', 'sub-coffee-qishr']
  );
});

test('matchesCategorySelection filters stores and products by main and subcategory with legacy fallback', () => {
  const store1 = INITIAL_STORES[0];
  const store2 = INITIAL_STORES[1];
  const prodCoffee = INITIAL_PRODUCTS[0];
  const prodQishr = INITIAL_PRODUCTS[1];
  const prodHoney = INITIAL_PRODUCTS[2];

  assert.equal(
    matchesCategorySelection(store1, INITIAL_CATEGORIES, 'cat-coffee', 'all'),
    true
  );
  assert.equal(
    matchesCategorySelection(store2, INITIAL_CATEGORIES, 'cat-coffee', 'all'),
    false
  );
  assert.equal(
    matchesCategorySelection(
      prodCoffee,
      INITIAL_CATEGORIES,
      'cat-coffee',
      'sub-coffee-harazi',
      store1
    ),
    true
  );
  assert.equal(
    matchesCategorySelection(
      prodQishr,
      INITIAL_CATEGORIES,
      'cat-coffee',
      'sub-coffee-harazi',
      store1
    ),
    false
  );
  assert.equal(
    matchesCategorySelection(
      prodQishr,
      INITIAL_CATEGORIES,
      'cat-coffee',
      'sub-coffee-qishr',
      store1
    ),
    true
  );

  // Legacy product without categoryId/subCategoryId inherits from store or string match
  const legacyProd = {
    category: 'عسل سدر دوعني وجبلي',
  };
  assert.equal(
    matchesCategorySelection(
      legacyProd,
      INITIAL_CATEGORIES,
      'cat-honey-food',
      'sub-honey-sidr',
      store2
    ),
    true
  );
  assert.equal(
    matchesCategorySelection(
      prodHoney,
      INITIAL_CATEGORIES,
      'cat-honey-food',
      'sub-food-grocery',
      store2
    ),
    false
  );

  assert.equal(
    countMatchingItemsForCategory(INITIAL_PRODUCTS, INITIAL_CATEGORIES, 'cat-coffee'),
    2
  );
  assert.equal(
    countMatchingItemsForCategory(
      INITIAL_PRODUCTS,
      INITIAL_CATEGORIES,
      'sub-coffee-qishr'
    ),
    1
  );
});

test('validateCategoryPayload enforces two-level hierarchy, prevents duplicates, and hydrateItemCategories syncs IDs and labels', () => {
  const shortRes = validateCategoryPayload(INITIAL_CATEGORIES, {
    name: 'أ',
    parentId: null,
  });
  assert.equal(shortRes.valid, false);

  const dupMain = validateCategoryPayload(INITIAL_CATEGORIES, {
    name: 'بن ومشروبات يمنية',
    parentId: null,
  });
  assert.equal(dupMain.valid, false);

  // Third-level nesting is rejected
  const deepSub = validateCategoryPayload(INITIAL_CATEGORIES, {
    name: 'فرع ثالث',
    parentId: 'sub-coffee-harazi',
  });
  assert.equal(deepSub.valid, false);

  // Converting main category that already has children into subcategory is rejected
  const convertMain = validateCategoryPayload(
    INITIAL_CATEGORIES,
    {
      name: 'بن ومشروبات يمنية',
      parentId: 'cat-honey-food',
    },
    'cat-coffee'
  );
  assert.equal(convertMain.valid, false);

  // Valid new subcategory
  const validSub = validateCategoryPayload(INITIAL_CATEGORIES, {
    name: 'إكسسوارات تحضير القهوة',
    parentId: 'cat-coffee',
  });
  assert.equal(validSub.valid, true);
  assert.equal(validSub.normalizedParentId, 'cat-coffee');

  // Hydrate when only subCategoryId is passed
  const hydrated = hydrateItemCategories(INITIAL_CATEGORIES, {
    subCategoryId: 'sub-coffee-qishr',
  });
  assert.equal(hydrated.categoryId, 'cat-coffee');
  assert.equal(hydrated.category, 'بن ومشروبات يمنية');
  assert.equal(hydrated.subCategoryId, 'sub-coffee-qishr');
  assert.equal(hydrated.subCategory, 'قشر وتوليفات تقليدية');

  const labels = resolveItemCategoryLabels(hydrated, INITIAL_CATEGORIES);
  assert.equal(labels.mainName, 'بن ومشروبات يمنية');
  assert.equal(labels.subName, 'قشر وتوليفات تقليدية');
});

test('resolveCategoryLiveImage prioritizes explicit imageUrl, builtin id map, and keyword artwork over arbitrary product images', () => {
  const supermarketCat: PlatformCategory = {
    id: 'cat-supermarket-custom',
    name: 'سوبر ماركت /بقالة',
    parentId: null,
    vendorType: 'all',
    sortOrder: 9,
    active: true,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  };
  const productsWithExternalPng = [
    {
      ...INITIAL_PRODUCTS[0],
      id: 'prod-rice',
      category: 'سوبر ماركت /بقالة',
      categoryId: supermarketCat.id,
      image: 'https://example.com/tall-rice-bag.png',
    },
  ];
  assert.equal(
    resolveCategoryLiveImage(supermarketCat, [], productsWithExternalPng, [supermarketCat]),
    '/src/assets/images/cat_yemen_grocery_1797884524113.jpg'
  );

  // Explicit admin imageUrl always wins
  const withExplicit = {
    ...supermarketCat,
    imageUrl: 'https://example.com/admin-banner.jpg',
  };
  assert.equal(
    resolveCategoryLiveImage(withExplicit, [], productsWithExternalPng, [withExplicit]),
    'https://example.com/admin-banner.jpg'
  );

  // Builtin cat-fashion maps cleanly to perfume/gifts curated artwork
  const fashionCat: PlatformCategory = {
    id: 'cat-fashion',
    name: 'عطور وهدايا',
    parentId: null,
    vendorType: 'all',
    sortOrder: 5,
    active: true,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  };
  assert.equal(
    resolveCategoryLiveImage(fashionCat, [], [], [fashionCat]),
    '/src/assets/images/cat_yemen_perfume_1797884523899.jpg'
  );
});
