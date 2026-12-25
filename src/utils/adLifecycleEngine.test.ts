import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAdExpiryIso,
  calculateRenewalExpiryIso,
  computeAdPublishDecision,
  getAdDaysRemaining,
  isAdExpiredAt,
  partitionExpiredAds,
  resolveSectionAdFeeConfig,
} from './adLifecycleEngine';

test('resolveSectionAdFeeConfig reads per-section fees with safe defaults', () => {
  const haraj = resolveSectionAdFeeConfig('haraj', {
    harajFreeAdsPerUser: 1,
    harajAdFee: 1500,
    harajAdDurationDays: 30,
  });
  assert.equal(haraj.freeAdsPerUser, 1);
  assert.equal(haraj.adFeeYer, 1500);
  assert.equal(haraj.renewalFeeYer, 1500);
  assert.equal(haraj.durationDays, 30);

  const re = resolveSectionAdFeeConfig('real_estate', {
    realEstateListingFee: 4500,
    realEstateAdDurationDays: 25,
  });
  assert.equal(re.freeAdsPerUser, 1);
  assert.equal(re.adFeeYer, 4500);
  assert.equal(re.durationDays, 25);

  const jobs = resolveSectionAdFeeConfig('jobs', null, {
    freeAdsPerUser: 1,
    postingFeeYer: 2500,
    defaultDurationDays: 30,
  });
  assert.equal(jobs.freeAdsPerUser, 1);
  assert.equal(jobs.adFeeYer, 2500);
  assert.equal(jobs.durationDays, 30);
});

test('first ad is free, subsequent ads charge per-ad fee even after deletion', () => {
  const feeConfig = resolveSectionAdFeeConfig('haraj', {
    harajFreeAdsPerUser: 1,
    harajAdFee: 2000,
    harajAdDurationDays: 30,
  });

  const first = computeAdPublishDecision({
    section: 'haraj',
    lifetimePublishedCount: 0,
    existingAdsCount: 0,
    feeConfig,
  });
  assert.equal(first.isFirstFreeAd, true);
  assert.equal(first.feeYer, 0);
  assert.equal(first.freeAdsRemaining, 1);

  // User deleted their first ad (existingAdsCount === 0), but lifetimePublishedCount === 1
  const secondAfterDelete = computeAdPublishDecision({
    section: 'haraj',
    lifetimePublishedCount: 1,
    existingAdsCount: 0,
    freeAdConsumedAt: '2026-01-01T00:00:00.000Z',
    feeConfig,
  });
  assert.equal(secondAfterDelete.isFirstFreeAd, false);
  assert.equal(secondAfterDelete.feeYer, 2000);
  assert.equal(secondAfterDelete.freeAdsRemaining, 0);
});

test('admin bypasses per-ad fee', () => {
  const feeConfig = resolveSectionAdFeeConfig('real_estate', {
    realEstateFreeAdsPerUser: 1,
    realEstateListingFee: 5000,
    realEstateAdDurationDays: 30,
  });
  const decision = computeAdPublishDecision({
    section: 'real_estate',
    lifetimePublishedCount: 12,
    feeConfig,
    isAdminBypass: true,
  });
  assert.equal(decision.isAdminFree, true);
  assert.equal(decision.feeYer, 0);
});

test('30-day expiry and renewal extend from max(now, currentExpiresAt)', () => {
  const startMs = Date.parse('2026-12-01T12:00:00.000Z');
  const exp = calculateAdExpiryIso(30, startMs);
  assert.equal(exp, '2026-12-31T12:00:00.000Z');
  assert.equal(isAdExpiredAt(exp, Date.parse('2026-12-30T12:00:00.000Z')), false);
  assert.equal(isAdExpiredAt(exp, Date.parse('2026-12-31T12:00:00.000Z')), true);
  assert.equal(getAdDaysRemaining(exp, Date.parse('2026-12-26T12:00:00.000Z')), 5);

  // Renew while active extends from existing expiry
  const renewedActive = calculateRenewalExpiryIso(exp, 30, Date.parse('2026-12-20T12:00:00.000Z'));
  assert.equal(renewedActive, '2027-01-30T12:00:00.000Z');

  // Renew after expired starts from now
  const renewedExpired = calculateRenewalExpiryIso(exp, 30, Date.parse('2027-01-10T12:00:00.000Z'));
  assert.equal(renewedExpired, '2027-02-09T12:00:00.000Z');
});

test('partitionExpiredAds removes only expired unpreserved ads', () => {
  const nowMs = Date.parse('2026-12-25T12:00:00.000Z');
  const items = [
    { id: 'expired-normal', expiresAt: '2026-12-24T12:00:00.000Z', escrowOrderId: undefined },
    { id: 'expired-escrow', expiresAt: '2026-12-20T12:00:00.000Z', escrowOrderId: 'ord-1' },
    { id: 'active', expiresAt: '2027-01-10T12:00:00.000Z', escrowOrderId: undefined },
    { id: 'no-expiry', expiresAt: undefined, escrowOrderId: undefined },
  ];
  const { kept, expired } = partitionExpiredAds(items, {
    nowMs,
    shouldPreserve: (it) => Boolean(it.escrowOrderId),
  });
  assert.deepEqual(
    expired.map((x) => x.id),
    ['expired-normal']
  );
  assert.deepEqual(
    kept.map((x) => x.id),
    ['expired-escrow', 'active', 'no-expiry']
  );
});
