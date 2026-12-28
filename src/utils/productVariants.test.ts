import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendPresetVariants,
  buildDuplicateProductDraft,
  extractSizeTokenFromTitle,
  findSiblingSizeProducts,
  formatVariantCountLabel,
  getCardVariantChips,
  getProductDisplayPriceRange,
  isVariantAvailable,
  normalizeProductVariants,
  resolveCartLineKey,
  resolveProductVariant,
  VARIANT_PRESET_GROUPS,
} from './productVariants';

test('normalizeProductVariants sanitizes, deduplicates, and caps invalid entries', () => {
  const result = normalizeProductVariants(
    [
      { id: 'v1', label: '5 كيلو', group: 'الوزن', price: 4500, stockQty: 12 },
      { label: ' 5 كيلو ', price: 5000 }, // duplicate label should be skipped
      { label: '', price: 2000 }, // empty label skipped
      { label: '10 كيلو', group: 'الوزن', price: 8500.4, stockQty: 0 }, // stock 0 -> inStock false
      { label: '20 كيلو', price: -5 }, // invalid price with no fallback skipped
      { label: 'صورة ضارة', price: 1000, image: 'javascript:alert(1)' }, // unsafe image stripped
    ],
    0
  );

  assert.equal(result.length, 3);
  assert.equal(result[0].id, 'v1');
  assert.equal(result[0].inStock, true);
  assert.equal(result[1].price, 8500);
  assert.equal(result[1].inStock, false);
  assert.equal(result[2].image, undefined);
});

test('appendPresetVariants adds only missing preset labels using fallback price', () => {
  const weights = VARIANT_PRESET_GROUPS.find((g) => g.id === 'weights')!;
  const existing = [{ id: 'w1', label: '5 كيلو', group: 'الوزن', price: 4500, inStock: true }];
  const merged = appendPresetVariants(existing, weights.labels.slice(0, 4), weights.groupName, 1200);
  assert.equal(merged.length, 4);
  assert.equal(merged[0].price, 4500);
  assert.equal(merged[1].label, '1 كيلو');
  assert.equal(merged[1].price, 1200);
  assert.equal(merged[2].label, '2 كيلو');
  assert.equal(merged[3].label, '10 كيلو');
});

test('getProductDisplayPriceRange and formatVariantCountLabel handle ranges cleanly', () => {
  const range = getProductDisplayPriceRange({
    price: 5000,
    inStock: true,
    variants: [
      { id: 'v5', label: '5 كيلو', group: 'الوزن', price: 4500, inStock: true },
      { id: 'v10', label: '10 كيلو', group: 'الوزن', price: 8500, inStock: true },
      { id: 'v20', label: '20 كيلو', group: 'الوزن', price: 16500, inStock: true },
    ],
  });
  assert.equal(range.min, 4500);
  assert.equal(range.max, 16500);
  assert.equal(range.hasRange, true);
  assert.equal(range.variantsCount, 3);
  assert.equal(formatVariantCountLabel([{ id: '1', label: '5 كيلو', group: 'الوزن', price: 4500 }, { id: '2', label: '10 كيلو', group: 'الوزن', price: 8500 }]), 'حجمان');
  assert.equal(formatVariantCountLabel([{ id: '1', label: 'S', group: 'المقاس', price: 3000 }, { id: '2', label: 'M', group: 'المقاس', price: 3000 }, { id: '3', label: 'L', group: 'المقاس', price: 3000 }]), '3 مقاسات');
});

test('resolveProductVariant, isVariantAvailable, and resolveCartLineKey work accurately', () => {
  const variants = [
    { id: 's', label: 'S', price: 3000, stockQty: 0, inStock: false },
    { id: 'm', label: 'M', price: 3200, stockQty: 5, inStock: true },
  ];
  assert.equal(resolveProductVariant({ variants }, 'm')?.label, 'M');
  assert.equal(resolveProductVariant({ variants }, 'missing'), undefined);
  assert.equal(isVariantAvailable(variants[0], true), false);
  assert.equal(isVariantAvailable(variants[1], true), true);
  assert.equal(isVariantAvailable(variants[1], false), false);
  assert.equal(resolveCartLineKey('prod-1', 'm'), 'prod-1::m');
  assert.equal(resolveCartLineKey('prod-1'), 'prod-1');
});

test('buildDuplicateProductDraft preserves product details and media without reusing variants', () => {
  const draft = buildDuplicateProductDraft({
    id: 'p1',
    storeId: 's1',
    title: 'رز بسمتي هندي',
    description: 'حبة طويلة فاخرة',
    price: 4500,
    unitLabel: 'كيس 5 كيلو',
    category: 'مواد غذائية',
    image: 'https://example.com/rice.jpg',
    videoUrl: 'https://youtu.be/abc123',
    inStock: true,
    variants: [{ id: 'v1', label: '5 كيلو', price: 4500 }],
  });
  assert.equal(draft.title, 'رز بسمتي هندي');
  assert.equal(draft.image, 'https://example.com/rice.jpg');
  assert.equal(draft.videoUrl, 'https://youtu.be/abc123');
  assert.deepEqual(draft.variants, []);
});

test('findSiblingSizeProducts finds same-store products differing by size or weight', () => {
  const p5 = {
    id: 'r5',
    storeId: 'st-1',
    title: 'أرز محمود بسمتي درجة أولى 5 كجم',
    description: '',
    price: 6500,
    unitLabel: 'كيس 5 كجم',
    category: 'غذائية',
    image: '',
    inStock: true,
  };
  const p10 = {
    id: 'r10',
    storeId: 'st-1',
    title: 'أرز محمود بسمتي درجة أولى 10 كجم',
    description: '',
    price: 12500,
    unitLabel: 'كيس 10 كجم',
    category: 'غذائية',
    image: '',
    inStock: true,
  };
  const otherStore = {
    ...p10,
    id: 'r10-other',
    storeId: 'st-2',
  };
  const unrelated = {
    id: 'coffee',
    storeId: 'st-1',
    title: 'بن حرازي فاخر 5 كجم',
    description: '',
    price: 9000,
    unitLabel: '5 كجم',
    category: 'بن',
    image: '',
    inStock: true,
  };

  assert.equal(extractSizeTokenFromTitle(p5.title), '5 كجم');
  const siblings = findSiblingSizeProducts(p5, [p5, p10, otherStore, unrelated]);
  assert.equal(siblings.length, 1);
  assert.equal(siblings[0].product.id, 'r10');
  assert.equal(siblings[0].sizeLabel, '10 كجم');
});

test('getCardVariantChips caps displayed sizes cleanly and computes availability and extraCount', () => {
  const variants = [
    { id: 'v1', label: '250 جم', price: 4800, inStock: true, stockQty: 10 },
    { id: 'v2', label: '500 جم', price: 9250, inStock: false, stockQty: 0 },
    { id: 'v3', label: '1 كجم', price: 17500, inStock: true, stockQty: 5 },
    { id: 'v4', label: '2 كجم', price: 33500, inStock: true, stockQty: 2 },
  ];

  const capped = getCardVariantChips(variants, true, 3);
  assert.equal(capped.chips.length, 3);
  assert.equal(capped.extraCount, 1);
  assert.equal(capped.chips[0].available, true);
  assert.equal(capped.chips[1].available, false);

  const parentOut = getCardVariantChips(variants, false, 3);
  assert.equal(parentOut.chips.every((c) => c.available === false), true);

  const empty = getCardVariantChips(undefined, true, 3);
  assert.deepEqual(empty, { chips: [], extraCount: 0 });
});
