import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PROACTIVE_CONFIG,
  SEASONAL_CAMPAIGN_TEMPLATES,
  ROLE_QUICK_TOURS,
  claimMissionReward,
  createEmptyProactiveUserState,
  evaluateDailyResetAndStreak,
  getCampaignsForContext,
  recordMissionProgress,
  sanitizeProactiveConfig,
  selectBestProactivePulse,
} from './kanzLiveProactiveEngine';

test('sanitizeProactiveConfig applies safe bounds and preserves defaults', () => {
  const sanitized = sanitizeProactiveConfig({
    enabled: true,
    cooldownSeconds: 2, // below min 15
    maxDailyPulses: 99, // above max 30
    campaigns: [
      {
        id: 'c1',
        title: 'عرض ممتاز',
        yemeniMessage: 'يا هلا خصم اليوم',
        audience: 'customer',
        targetSection: 'storefront',
        governorate: 'عدن',
        couponCode: 'aden15',
        actionLabel: 'تسوّق',
        priority: 15, // clamped to 10
        active: true,
      },
    ],
  });

  assert.equal(sanitized.cooldownSeconds, 15);
  assert.equal(sanitized.maxDailyPulses, 30);
  assert.equal(sanitized.campaigns.length, 1);
  assert.equal(sanitized.campaigns[0].couponCode, 'ADEN15');
  assert.equal(sanitized.campaigns[0].priority, 10);
});

test('selectBestProactivePulse respects cooldown, mute, and daily cap', () => {
  const nowMs = 1_000_000;
  const baseState = createEmptyProactiveUserState('2026-12-26');

  // Active cooldown suppresses pulse
  const inCooldown = selectBestProactivePulse({
    config: DEFAULT_PROACTIVE_CONFIG,
    userState: { ...baseState, lastPulseAtMs: nowMs - 10_000 },
    roleGroup: 'customer',
    activeScreen: 'storefront',
    nowMs,
  });
  assert.equal(inCooldown, null);

  // Muted suppresses pulse
  const muted = selectBestProactivePulse({
    config: DEFAULT_PROACTIVE_CONFIG,
    userState: { ...baseState, mutedUntilMs: nowMs + 60_000 },
    roleGroup: 'customer',
    activeScreen: 'storefront',
    nowMs,
  });
  assert.equal(muted, null);

  // Daily cap suppresses pulse
  const capped = selectBestProactivePulse({
    config: DEFAULT_PROACTIVE_CONFIG,
    userState: {
      ...baseState,
      dailyPulsesShown: DEFAULT_PROACTIVE_CONFIG.maxDailyPulses,
    },
    roleGroup: 'customer',
    activeScreen: 'storefront',
    nowMs,
  });
  assert.equal(capped, null);
});

test('driver high custody alert beats campaigns and coaching', () => {
  const state = createEmptyProactiveUserState('2026-12-26');
  const pulse = selectBestProactivePulse({
    config: DEFAULT_PROACTIVE_CONFIG,
    userState: state,
    roleGroup: 'driver',
    activeScreen: 'driver',
    driverCashCustody: 45_000,
    driverCreditLimit: 50_000,
    nowMs: 2_000_000,
  });

  assert.ok(pulse);
  assert.equal(pulse.kind, 'urgent');
  assert.equal(pulse.id, 'urgent-driver-custody');
});

test('customer cart nudge triggers before generic campaign and includes coupon', () => {
  const state = createEmptyProactiveUserState('2026-12-26');
  const pulse = selectBestProactivePulse({
    config: DEFAULT_PROACTIVE_CONFIG,
    userState: state,
    roleGroup: 'customer',
    activeScreen: 'storefront',
    cartItemCount: 2,
    nowMs: 2_000_000,
  });

  assert.ok(pulse);
  assert.equal(pulse.kind, 'cart_nudge');
  assert.equal(pulse.couponCode, 'KANZ10');
});

test('Deal Radar prioritizes exact governorate campaign match', () => {
  const matched = getCampaignsForContext(
    DEFAULT_PROACTIVE_CONFIG,
    'customer',
    'صنعاء',
    Date.now()
  );
  assert.ok(matched.length >= 2);
  assert.equal(matched[0].governorate, 'صنعاء');
});

test('daily missions progress, idempotent reward claim, and streak rollover', () => {
  let state = createEmptyProactiveUserState('2026-12-25');
  state = recordMissionProgress(state, DEFAULT_PROACTIVE_CONFIG, 'view_campaigns', 'customer', {
    todayIso: '2026-12-25',
  });
  const firstClaim = claimMissionReward(state, DEFAULT_PROACTIVE_CONFIG, 'mission-cust-deals');
  assert.equal(firstClaim.awardedPoints, 15);
  assert.equal(firstClaim.state.totalPoints, 15);

  // Double claim is ignored
  const secondClaim = claimMissionReward(
    firstClaim.state,
    DEFAULT_PROACTIVE_CONFIG,
    'mission-cust-deals'
  );
  assert.equal(secondClaim.awardedPoints, 0);
  assert.equal(secondClaim.state.totalPoints, 15);

  // Next consecutive day increments streak and preserves lifetime points
  const nextDay = evaluateDailyResetAndStreak(firstClaim.state, '2026-12-26');
  assert.equal(nextDay.streakDays, 2);
  assert.equal(nextDay.totalPoints, 15);
  assert.equal(nextDay.dailyPulsesShown, 0);
});

test('dismissed pulse is suppressed and seasonal templates + role tours exist', () => {
  const state = createEmptyProactiveUserState('2026-12-26');
  const first = selectBestProactivePulse({
    config: DEFAULT_PROACTIVE_CONFIG,
    userState: state,
    roleGroup: 'customer',
    activeScreen: 'storefront',
    cartItemCount: 1,
    nowMs: 5_000_000,
  });
  assert.ok(first);

  const second = selectBestProactivePulse({
    config: DEFAULT_PROACTIVE_CONFIG,
    userState: { ...state, dismissedIds: { [first.id]: 5_000_000 } },
    roleGroup: 'customer',
    activeScreen: 'storefront',
    cartItemCount: 1,
    nowMs: 5_000_000,
  });
  assert.ok(second);
  assert.notEqual(second.id, first.id);

  assert.equal(SEASONAL_CAMPAIGN_TEMPLATES.length, 4);
  assert.equal(ROLE_QUICK_TOURS.merchant.length, 3);
  assert.equal(ROLE_QUICK_TOURS.driver.length, 3);
});
