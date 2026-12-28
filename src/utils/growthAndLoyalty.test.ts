import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReferralShareText,
  buildWhatsAppProductShareText,
  calculateEarnedLoyaltyPoints,
  calculateLoyaltyRedemption,
  cosineSimilarity,
  evaluateCouponEligibility,
  expandArabicQueryTokens,
  generateReferralCode,
  rankSmartRecommendations,
  resolveLoyaltyTier,
  type CouponRecord,
} from './growthAndLoyalty';

const sampleCoupon: CouponRecord = {
  id: 'cp-1',
  code: 'KANZ10',
  storeId: null,
  title: 'خصم الترحيب 10%',
  discountType: 'percent',
  discountValue: 10,
  maxDiscountYer: 3000,
  minSubtotalYer: 5000,
  usageLimitTotal: 100,
  usageLimitPerUser: 1,
  usedCount: 10,
  active: true,
  startsAt: '2026-01-01T00:00:00.000Z',
  expiresAt: '2027-01-01T00:00:00.000Z',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

test('evaluateCouponEligibility enforces percent cap and min subtotal', () => {
  const tooSmall = evaluateCouponEligibility({
    coupon: sampleCoupon,
    subtotalYer: 4000,
    storeIdsInCart: ['s1'],
    userUsageCount: 0,
    nowIso: '2026-06-01T00:00:00.000Z',
  });
  assert.equal(tooSmall.valid, false);
  assert.equal(tooSmall.discountYer, 0);

  const capped = evaluateCouponEligibility({
    coupon: sampleCoupon,
    subtotalYer: 50000,
    storeIdsInCart: ['s1'],
    userUsageCount: 0,
    nowIso: '2026-06-01T00:00:00.000Z',
  });
  assert.equal(capped.valid, true);
  assert.equal(capped.discountYer, 3000);
  assert.equal(capped.finalSubtotalYer, 47000);
});

test('evaluateCouponEligibility blocks reused per-user coupon and mismatched store', () => {
  const reused = evaluateCouponEligibility({
    coupon: sampleCoupon,
    subtotalYer: 10000,
    storeIdsInCart: ['s1'],
    userUsageCount: 1,
    nowIso: '2026-06-01T00:00:00.000Z',
  });
  assert.equal(reused.valid, false);

  const wrongStore = evaluateCouponEligibility({
    coupon: { ...sampleCoupon, storeId: 's-other' },
    subtotalYer: 10000,
    storeIdsInCart: ['s1'],
    userUsageCount: 0,
    nowIso: '2026-06-01T00:00:00.000Z',
  });
  assert.equal(wrongStore.valid, false);
});

test('loyalty tiers, earning, and 25% redemption ceiling calculate accurately', () => {
  assert.equal(resolveLoyaltyTier(0).id, 'bronze');
  assert.equal(resolveLoyaltyTier(800).id, 'gold');
  assert.equal(calculateEarnedLoyaltyPoints(10000, 0), 20);
  assert.equal(calculateEarnedLoyaltyPoints(10000, 800), 30); // 1.5x gold

  const redemption = calculateLoyaltyRedemption({
    availablePoints: 1000, // 5000 YER worth
    requestedPoints: 1000,
    subtotalAfterCouponYer: 10000, // max 25% = 2500 YER = 500 pts
  });
  assert.equal(redemption.pointsToRedeem, 500);
  assert.equal(redemption.discountYer, 2500);
});

test('Yemeni synonym expansion, cosine similarity, and recommendations rank properly', () => {
  const expanded = expandArabicQueryTokens('عسل جبلي');
  assert.ok(expanded.includes('سدر'));
  assert.ok(expanded.includes('دوعني'));
  assert.equal(Math.round(cosineSimilarity([1, 2], [2, 4]) * 1000) / 1000, 1);

  const recs = rankSmartRecommendations({
    products: [
      { id: 'p1', title: 'عسل', category: 'أغذية', storeId: 's1', governorate: 'صنعاء', price: 12000, rating: 4.9, inStock: true },
      { id: 'p2', title: 'منتج بعيد', category: 'أخرى', storeId: 's2', governorate: 'تعز', price: 30000, rating: 3.5, inStock: true },
      { id: 'p3', title: 'نافد', category: 'أغذية', storeId: 's1', governorate: 'صنعاء', price: 5000, rating: 5, inStock: false },
      { id: 'p4', title: 'داخل السلة', category: 'أغذية', storeId: 's1', governorate: 'صنعاء', price: 8000, rating: 5, inStock: true },
    ],
    cartProductIds: ['p4'],
    preferredCategories: ['أغذية'],
    preferredGovernorate: 'صنعاء',
  });
  assert.equal(recs.length, 2);
  assert.equal(recs[0].id, 'p1');
});

test('buildWhatsAppProductShareText formats clean shareable copy', () => {
  const txt = buildWhatsAppProductShareText({
    title: 'بن حرازي فاخر',
    priceYer: 8500,
    storeName: 'محامص صنعاء',
    couponCode: 'kanz10',
  });
  assert.ok(txt.includes('KANZ10'));
  assert.ok(txt.includes('محامص صنعاء'));
});

test('generateReferralCode and buildReferralShareText produce clean referral payloads', () => {
  const code = generateReferralCode('usr-cust-9482', 'Ali');
  assert.equal(code, 'KNZ-ALI-9482');
  const share = buildReferralShareText({ referralCode: code, baseUrl: 'https://kanzyemen.app/' });
  assert.ok(share.includes('https://kanzyemen.app/?ref=KNZ-ALI-9482'));
  assert.ok(share.includes(code));
});
