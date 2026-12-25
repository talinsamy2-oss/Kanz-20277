import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_HARAJ_SUBSCRIPTION_FEE_YER,
  calculateHarajSubscriptionExpiry,
  getHarajPostingEligibility,
  isHarajSubscriptionActive,
  resolveHarajSubscriptionConfig,
} from './harajSubscriptionEngine';

const NOW = Date.parse('2026-12-25T12:00:00.000Z');

test('resolveHarajSubscriptionConfig defaults to 1 free ad, 2000 YER, 30 days', () => {
  const cfg = resolveHarajSubscriptionConfig(undefined);
  assert.equal(cfg.freeAdsAllowed, 1);
  assert.equal(cfg.monthlyFeeYer, DEFAULT_HARAJ_SUBSCRIPTION_FEE_YER);
  assert.equal(cfg.durationDays, 30);
});

test('first ad is free for a brand new user', () => {
  const res = getHarajPostingEligibility({
    user: { id: 'u1', role: 'customer' },
    existingListingsCount: 0,
    nowMs: NOW,
  });
  assert.equal(res.canPublishFree, true);
  assert.equal(res.canPublishNow, true);
  assert.equal(res.requiresSubscription, false);
  assert.equal(res.freeAdsRemaining, 1);
});

test('second ad requires subscription even if first ad was deleted (anti-abuse)', () => {
  const withExisting = getHarajPostingEligibility({
    user: { id: 'u1', role: 'customer', harajPublishedCount: 1 },
    existingListingsCount: 1,
    nowMs: NOW,
  });
  assert.equal(withExisting.canPublishFree, false);
  assert.equal(withExisting.canPublishNow, false);
  assert.equal(withExisting.requiresSubscription, true);
  assert.ok(withExisting.reason);

  const afterDelete = getHarajPostingEligibility({
    user: {
      id: 'u1',
      role: 'customer',
      harajPublishedCount: 1,
      harajFreeAdConsumedAt: '2026-12-20T12:00:00.000Z',
    },
    existingListingsCount: 0,
    nowMs: NOW,
  });
  assert.equal(afterDelete.freeAdsRemaining, 0);
  assert.equal(afterDelete.requiresSubscription, true);
});

test('active subscription allows unlimited additional ads', () => {
  const future = new Date(NOW + 15 * 24 * 60 * 60 * 1000).toISOString();
  const res = getHarajPostingEligibility({
    user: {
      id: 'u1',
      role: 'customer',
      harajPublishedCount: 4,
      harajSubscriptionExpiresAt: future,
    },
    existingListingsCount: 4,
    nowMs: NOW,
  });
  assert.equal(res.hasActiveSubscription, true);
  assert.equal(res.canPublishFree, false);
  assert.equal(res.canPublishNow, true);
  assert.equal(res.requiresSubscription, false);
});

test('expired subscription blocks additional ads', () => {
  const past = new Date(NOW - 60_000).toISOString();
  assert.equal(isHarajSubscriptionActive(past, NOW), false);
  const res = getHarajPostingEligibility({
    user: {
      id: 'u1',
      role: 'customer',
      harajPublishedCount: 2,
      harajSubscriptionExpiresAt: past,
    },
    existingListingsCount: 2,
    nowMs: NOW,
  });
  assert.equal(res.hasActiveSubscription, false);
  assert.equal(res.requiresSubscription, true);
});

test('calculateHarajSubscriptionExpiry stacks days onto active subscription', () => {
  const current = new Date(NOW + 10 * 24 * 60 * 60 * 1000).toISOString();
  const renewed = calculateHarajSubscriptionExpiry(current, 30, NOW);
  const diffDays = Math.round((Date.parse(renewed) - NOW) / (24 * 60 * 60 * 1000));
  assert.equal(diffDays, 40);

  const fresh = calculateHarajSubscriptionExpiry(undefined, 30, NOW);
  const freshDiff = Math.round((Date.parse(fresh) - NOW) / (24 * 60 * 60 * 1000));
  assert.equal(freshDiff, 30);
});

test('admin bypass always allows publishing', () => {
  const res = getHarajPostingEligibility({
    user: { id: 'adm', role: 'admin', harajPublishedCount: 10 },
    existingListingsCount: 10,
    nowMs: NOW,
  });
  assert.equal(res.isAdminBypass, true);
  assert.equal(res.canPublishNow, true);
  assert.equal(res.requiresSubscription, false);
});
