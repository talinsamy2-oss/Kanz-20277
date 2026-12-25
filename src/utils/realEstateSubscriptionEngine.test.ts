import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REAL_ESTATE_FREE_ADS,
  DEFAULT_REAL_ESTATE_SUBSCRIPTION_DAYS,
  DEFAULT_REAL_ESTATE_SUBSCRIPTION_FEE_YER,
  calculateRealEstateSubscriptionExpiry,
  getRealEstatePostingEligibility,
  isRealEstateSubscriptionActive,
  resolveRealEstateSubscriptionConfig,
} from './realEstateSubscriptionEngine';

test('resolveRealEstateSubscriptionConfig uses defaults and falls back to realEstateListingFee', () => {
  const def = resolveRealEstateSubscriptionConfig(null);
  assert.equal(def.freeAdsAllowed, DEFAULT_REAL_ESTATE_FREE_ADS);
  assert.equal(def.monthlyFeeYer, DEFAULT_REAL_ESTATE_SUBSCRIPTION_FEE_YER);
  assert.equal(def.durationDays, DEFAULT_REAL_ESTATE_SUBSCRIPTION_DAYS);

  const fromLegacy = resolveRealEstateSubscriptionConfig({
    realEstateListingFee: 4500,
    realEstateAdDurationDays: 45,
  });
  assert.equal(fromLegacy.monthlyFeeYer, 4500);
  assert.equal(fromLegacy.durationDays, 45);
});

test('first real estate ad is free for a new user', () => {
  const res = getRealEstatePostingEligibility({
    user: { id: 'u1', role: 'customer' },
    existingAdsCount: 0,
    nowMs: Date.parse('2026-12-01T00:00:00.000Z'),
  });
  assert.equal(res.canPublishFree, true);
  assert.equal(res.canPublishNow, true);
  assert.equal(res.requiresSubscription, false);
  assert.equal(res.freeAdsRemaining, 1);
});

test('second real estate ad requires active subscription even if first ad was deleted', () => {
  const res = getRealEstatePostingEligibility({
    user: {
      id: 'u1',
      role: 'customer',
      realEstatePublishedCount: 1,
      realEstateFreeAdConsumedAt: '2026-11-01T00:00:00.000Z',
    },
    existingAdsCount: 0, // simulated deletion
    nowMs: Date.parse('2026-12-01T00:00:00.000Z'),
  });
  assert.equal(res.canPublishFree, false);
  assert.equal(res.canPublishNow, false);
  assert.equal(res.requiresSubscription, true);
  assert.equal(res.publishedAdsCount, 1);
  assert.match(res.reason || '', /المجاني/);
});

test('active subscription allows additional ads and expired subscription blocks', () => {
  const now = Date.parse('2026-12-01T00:00:00.000Z');
  const activeRes = getRealEstatePostingEligibility({
    user: {
      id: 'u1',
      role: 'customer',
      realEstatePublishedCount: 3,
      realEstateSubscriptionExpiresAt: '2026-12-20T00:00:00.000Z',
    },
    existingAdsCount: 3,
    nowMs: now,
  });
  assert.equal(activeRes.hasActiveSubscription, true);
  assert.equal(activeRes.canPublishNow, true);
  assert.equal(activeRes.requiresSubscription, false);

  const expiredRes = getRealEstatePostingEligibility({
    user: {
      id: 'u1',
      role: 'customer',
      realEstatePublishedCount: 3,
      realEstateSubscriptionExpiresAt: '2026-11-25T00:00:00.000Z',
    },
    existingAdsCount: 3,
    nowMs: now,
  });
  assert.equal(expiredRes.hasActiveSubscription, false);
  assert.equal(expiredRes.canPublishNow, false);
  assert.equal(expiredRes.requiresSubscription, true);
  assert.equal(isRealEstateSubscriptionActive('2026-11-25T00:00:00.000Z', now), false);
});

test('calculateRealEstateSubscriptionExpiry stacks days onto active subscription', () => {
  const now = Date.parse('2026-12-01T00:00:00.000Z');
  const stacked = calculateRealEstateSubscriptionExpiry(
    '2026-12-11T00:00:00.000Z',
    30,
    now
  );
  assert.equal(stacked, '2027-01-10T00:00:00.000Z');

  const fresh = calculateRealEstateSubscriptionExpiry(null, 30, now);
  assert.equal(fresh, '2026-12-31T00:00:00.000Z');
});

test('admin bypasses subscription requirement', () => {
  const res = getRealEstatePostingEligibility({
    user: {
      id: 'admin-1',
      role: 'admin',
      realEstatePublishedCount: 10,
    },
    existingAdsCount: 10,
  });
  assert.equal(res.isAdminBypass, true);
  assert.equal(res.canPublishNow, true);
  assert.equal(res.requiresSubscription, false);
});
