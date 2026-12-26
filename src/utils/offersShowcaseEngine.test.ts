import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeMarketFlashDeals, toFlashDealItem } from './offersShowcaseEngine';

const NOW_MS = Date.parse('2026-12-26T12:00:00.000Z');

test('mergeMarketFlashDeals combines active flash deals and published store offers without duplicating products', () => {
  const merged = mergeMarketFlashDeals({
    nowMs: NOW_MS,
    stores: [
      { id: 'st-1', name: 'محمصة سبأ', isOpen: true },
      { id: 'st-2', name: 'مناحل دوعن', isOpen: true },
    ],
    products: [
      { id: 'p-1', storeId: 'st-1', title: 'بن حرازي فاخر', price: 5000, image: '/a.jpg', inStock: true, isFeatured: true },
      { id: 'p-2', storeId: 'st-2', title: 'عسل سدر دوعني', price: 15000, image: '/b.jpg', inStock: true, isFeatured: false },
    ],
    flashDeals: [
      {
        id: 'fd-1',
        storeId: 'st-1',
        storeName: 'محمصة سبأ',
        productId: 'p-1',
        title: 'عرض البن الحرازي',
        image: '/a.jpg',
        originalPrice: 5000,
        dealPrice: 4000,
        allocatedQty: 20,
        claimedQty: 5,
        startsAt: '2026-12-26T00:00:00.000Z',
        endsAt: '2026-12-27T12:00:00.000Z',
        active: true,
      },
      {
        id: 'fd-expired',
        storeId: 'st-2',
        storeName: 'مناحل دوعن',
        productId: 'p-2',
        title: 'عرض منتهي',
        image: '/b.jpg',
        originalPrice: 15000,
        dealPrice: 12000,
        allocatedQty: 10,
        claimedQty: 2,
        startsAt: '2026-12-20T00:00:00.000Z',
        endsAt: '2026-12-21T00:00:00.000Z',
        active: true,
      },
    ],
    publishedOffers: [
      {
        id: 'off-dup',
        storeId: 'st-1',
        productId: 'p-1',
        productTitle: 'بن حرازي فاخر',
        title: 'عرض مكرر',
        originalPrice: 5000,
        offerPrice: 4200,
        startsAt: '2026-12-26T00:00:00.000Z',
        endsAt: '2026-12-27T18:00:00.000Z',
        maxQuantity: 10,
        soldQuantity: 1,
        status: 'active',
        publishedToStorefront: true,
        createdByUserId: 'u-1',
        createdAt: '2026-12-26T00:00:00.000Z',
        updatedAt: '2026-12-26T00:00:00.000Z',
      },
      {
        id: 'off-2',
        storeId: 'st-2',
        productId: 'p-2',
        productTitle: 'عسل سدر دوعني',
        title: 'خصم السدر الملكي',
        originalPrice: 15000,
        offerPrice: 12000,
        startsAt: '2026-12-26T00:00:00.000Z',
        endsAt: '2026-12-27T18:00:00.000Z',
        maxQuantity: 10,
        soldQuantity: 2,
        status: 'active',
        publishedToStorefront: true,
        createdByUserId: 'u-2',
        createdAt: '2026-12-26T00:00:00.000Z',
        updatedAt: '2026-12-26T00:00:00.000Z',
      },
    ],
  });

  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'fd-1');
  assert.equal(merged[0].discountPercent, 20);
  assert.equal(merged[1].id, 'off-2');
  assert.equal(merged[1].kind, 'store_offer');
});

test('mergeMarketFlashDeals derives promotional fallback cards when flashDeals and publishedOffers are empty', () => {
  const merged = mergeMarketFlashDeals({
    nowMs: NOW_MS,
    stores: [{ id: 'st-1', name: 'متجر سبأ', isOpen: true }],
    products: [
      { id: 'p-1', storeId: 'st-1', title: 'تمر صعيدي', price: 3000, image: '/t.jpg', inStock: true, isFeatured: true },
    ],
    flashDeals: [],
    publishedOffers: [],
  });

  assert.equal(merged.length, 1);
  assert.equal(merged[0].kind, 'featured_promo');
  assert.ok(merged[0].dealPrice < merged[0].originalPrice);
  const flash = toFlashDealItem(merged[0]);
  assert.equal(flash.active, true);
  assert.equal(flash.productId, 'p-1');
});
