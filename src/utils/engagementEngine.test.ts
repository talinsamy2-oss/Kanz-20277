import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEngagementFunnel,
  buildEngagementSessionFunnel,
  computeNextStreak,
  detectPriceDrop,
  evaluateFlashDealCountdown,
  getProtectedActionPromptAr,
  isSectionAllowedForGuest,
  resolveEarnedBadges,
  resolvePeriodKey,
  scorePersonalizedProduct,
} from './engagementEngine';

test('isSectionAllowedForGuest allows browsing storefront, haraj, and real_estate only', () => {
  assert.equal(isSectionAllowedForGuest('storefront'), true);
  assert.equal(isSectionAllowedForGuest('haraj'), true);
  assert.equal(isSectionAllowedForGuest('real_estate'), true);
  assert.equal(isSectionAllowedForGuest('admin'), false);
  assert.equal(isSectionAllowedForGuest('merchant'), false);
  assert.equal(isSectionAllowedForGuest('driver'), false);
  assert.equal(isSectionAllowedForGuest('tracking'), false);
});

test('getProtectedActionPromptAr returns clear Arabic copy for every protected action', () => {
  const prompt = getProtectedActionPromptAr('favorite');
  assert.ok(prompt.includes('المفضلة') || prompt.includes('مفضلتك'));
  assert.ok(getProtectedActionPromptAr('checkout').includes('الطلب'));
});

test('resolvePeriodKey produces stable daily and weekly keys', () => {
  const date = new Date('2026-12-19T12:00:00Z');
  assert.equal(resolvePeriodKey('daily', date), '2026-12-19');
  assert.match(resolvePeriodKey('weekly', date), /^2026-W\d{2}$/);
});

test('computeNextStreak handles first check-in, same-day repeat, consecutive day, and reset', () => {
  assert.deepEqual(
    computeNextStreak({ lastCheckInDate: null, currentStreak: 0, longestStreak: 0, todayKey: '2026-12-19' }),
    { currentStreak: 1, longestStreak: 1, checkedInToday: true, isNewCheckIn: true }
  );
  assert.deepEqual(
    computeNextStreak({ lastCheckInDate: '2026-12-19', currentStreak: 4, longestStreak: 5, todayKey: '2026-12-19' }),
    { currentStreak: 4, longestStreak: 5, checkedInToday: true, isNewCheckIn: false }
  );
  assert.deepEqual(
    computeNextStreak({ lastCheckInDate: '2026-12-18', currentStreak: 4, longestStreak: 4, todayKey: '2026-12-19' }),
    { currentStreak: 5, longestStreak: 5, checkedInToday: true, isNewCheckIn: true }
  );
  assert.deepEqual(
    computeNextStreak({ lastCheckInDate: '2026-12-15', currentStreak: 6, longestStreak: 8, todayKey: '2026-12-19' }),
    { currentStreak: 1, longestStreak: 8, checkedInToday: true, isNewCheckIn: true }
  );
});

test('resolveEarnedBadges awards milestone badges correctly without duplicates', () => {
  const badges = resolveEarnedBadges({
    existingBadges: ['explorer'],
    currentStreak: 7,
    totalMissionsCompleted: 5,
    favoritesCount: 3,
    followsCount: 2,
  });
  assert.equal(badges.includes('explorer'), true);
  assert.equal(badges.includes('streak_3'), true);
  assert.equal(badges.includes('streak_7'), true);
  assert.equal(badges.includes('curator'), true);
  assert.equal(badges.includes('follower'), true);
  assert.equal(badges.includes('champion'), true);
  assert.equal(new Set(badges).size, badges.length);
});

test('evaluateFlashDealCountdown computes remaining time, expiry, and claim percentage', () => {
  const now = Date.parse('2026-12-19T12:00:00Z');
  const active = evaluateFlashDealCountdown('2026-12-19T14:30:15Z', 20, 5, now);
  assert.equal(active.expired, false);
  assert.equal(active.hours, '02');
  assert.equal(active.minutes, '30');
  assert.equal(active.seconds, '15');
  assert.equal(active.remainingQty, 15);
  assert.equal(active.percentClaimed, 25);

  const soldOut = evaluateFlashDealCountdown('2026-12-19T14:30:15Z', 10, 10, now);
  assert.equal(soldOut.expired, true);
  assert.equal(soldOut.remainingQty, 0);
});

test('detectPriceDrop detects significant price drops and ignores tiny noise', () => {
  assert.deepEqual(detectPriceDrop(5000, 4200), {
    dropped: true,
    dropAmount: 800,
    dropPercent: 16,
  });
  assert.equal(detectPriceDrop(5000, 5000).dropped, false);
  assert.equal(detectPriceDrop(5000, 5200).dropped, false);
  assert.equal(detectPriceDrop(5000, 4980).dropped, false);
  assert.equal(detectPriceDrop(5000, 4200, 4200).dropped, false);
});

test('buildEngagementFunnel calculates sequential conversion rates accurately', () => {
  const funnel = buildEngagementFunnel({
    guest_visit: 60,
    storefront_visit: 40,
    product_view: 30,
    story_view: 20,
    favorite_add: 15,
    add_to_cart: 10,
    guest_converted: 8,
    checkout_open: 2,
    order_created: 5,
  });
  assert.equal(funnel[0].count, 100);
  assert.equal(funnel[1].count, 50);
  assert.equal(funnel[1].conversionFromPrevPercent, 50);
  assert.equal(funnel[2].count, 25);
  assert.equal(funnel[2].conversionFromPrevPercent, 50);
  assert.equal(funnel[3].count, 10);
  assert.equal(funnel[4].count, 5);
  assert.equal(funnel[4].conversionFromPrevPercent, 50);
});

test('buildEngagementSessionFunnel deduplicates repeated events by session', () => {
  const funnel = buildEngagementSessionFunnel([
    { name: 'guest_visit', sessionId: 's1' },
    { name: 'guest_visit', sessionId: 's1' },
    { name: 'guest_visit', sessionId: 's2' },
    { name: 'product_view', sessionId: 's1' },
    { name: 'product_view', sessionId: 's1' },
    { name: 'product_view', sessionId: 's2' },
    { name: 'add_to_cart', sessionId: 's1' },
    { name: 'add_to_cart', sessionId: 's2' },
    { name: 'guest_converted', sessionId: 's1' },
    { name: 'checkout_open', sessionId: 's2' },
    { name: 'order_created', userId: 'u1' },
    { name: 'product_view' },
  ]);

  assert.deepEqual(funnel.map((step) => step.count), [2, 2, 2, 2, 1]);
  assert.deepEqual(funnel.map((step) => step.conversionFromPrevPercent), [100, 100, 100, 100, 50]);
});

test('scorePersonalizedProduct boosts followed stores, flash deals, and recent categories', () => {
  const preferredScore = scorePersonalizedProduct({
    product: { id: 'p1', storeId: 's1', category: 'عسل', price: 10000, inStock: true },
    followedStoreIds: new Set(['s1']),
    recentCategories: new Map([['عسل', 2]]),
    recentProductIds: new Set(),
    favoriteProductIds: new Set(),
    flashDealProductIds: new Set(['p1']),
    reviewCount: 4,
  });
  const plainScore = scorePersonalizedProduct({
    product: { id: 'p2', storeId: 's2', category: 'أدوات', price: 10000, inStock: true },
    followedStoreIds: new Set(['s1']),
    recentCategories: new Map([['عسل', 2]]),
    recentProductIds: new Set(),
    favoriteProductIds: new Set(),
    flashDealProductIds: new Set(['p1']),
    reviewCount: 0,
  });
  assert.ok(preferredScore > plainScore);
});
