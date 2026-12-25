import type { CommissionConfig, PlatformUser, RealEstateAd } from '../types/platform';

export const DEFAULT_REAL_ESTATE_FREE_ADS = 1;
export const DEFAULT_REAL_ESTATE_SUBSCRIPTION_FEE_YER = 3000;
export const DEFAULT_REAL_ESTATE_SUBSCRIPTION_DAYS = 30;

export interface RealEstateSubscriptionConfig {
  freeAdsAllowed: number;
  monthlyFeeYer: number;
  durationDays: number;
}

export interface RealEstatePostingEligibility {
  freeAdsAllowed: number;
  publishedAdsCount: number;
  freeAdsRemaining: number;
  hasActiveSubscription: boolean;
  subscriptionExpiresAt?: string;
  monthlyFeeYer: number;
  durationDays: number;
  isAdminBypass: boolean;
  canPublishFree: boolean;
  canPublishNow: boolean;
  requiresSubscription: boolean;
  reason?: string;
}

export function resolveRealEstateSubscriptionConfig(
  config?: Partial<CommissionConfig> | null
): RealEstateSubscriptionConfig {
  const rawFree = Number(config?.realEstateFreeAdsPerUser);
  const freeAdsAllowed =
    Number.isFinite(rawFree) && rawFree >= 0
      ? Math.min(20, Math.floor(rawFree))
      : DEFAULT_REAL_ESTATE_FREE_ADS;

  const rawFee = Number(
    config?.realEstateListingFee ?? config?.realEstateMonthlySubscriptionFee
  );
  const monthlyFeeYer =
    Number.isFinite(rawFee) && rawFee >= 0
      ? Math.min(1_000_000, Math.round(rawFee))
      : DEFAULT_REAL_ESTATE_SUBSCRIPTION_FEE_YER;

  const rawDays = Number(
    config?.realEstateAdDurationDays ?? config?.realEstateSubscriptionDurationDays
  );
  const durationDays =
    Number.isFinite(rawDays) && rawDays >= 1
      ? Math.min(365, Math.floor(rawDays))
      : DEFAULT_REAL_ESTATE_SUBSCRIPTION_DAYS;

  return {
    freeAdsAllowed,
    monthlyFeeYer,
    durationDays,
  };
}

export function isRealEstateSubscriptionActive(
  expiresAt?: string | null,
  nowMs: number = Date.now()
): boolean {
  if (!expiresAt) return false;
  const parsed = Date.parse(expiresAt);
  return Number.isFinite(parsed) && parsed > nowMs;
}

export function calculateRealEstateSubscriptionExpiry(
  currentExpiresAt?: string | null,
  durationDays: number = DEFAULT_REAL_ESTATE_SUBSCRIPTION_DAYS,
  nowMs: number = Date.now()
): string {
  const safeDays = Math.max(
    1,
    Math.min(365, Math.floor(durationDays || DEFAULT_REAL_ESTATE_SUBSCRIPTION_DAYS))
  );
  const currentParsed = currentExpiresAt ? Date.parse(currentExpiresAt) : NaN;
  const baseMs =
    Number.isFinite(currentParsed) && currentParsed > nowMs ? currentParsed : nowMs;
  return new Date(baseMs + safeDays * 24 * 60 * 60 * 1000).toISOString();
}

export function countUserRealEstateAds(
  userId: string,
  ads: RealEstateAd[] = []
): number {
  if (!userId) return 0;
  let count = 0;
  for (const ad of ads) {
    if (ad.publisherId === userId) count += 1;
  }
  return count;
}

/**
 * Evaluates whether a user can publish their first real estate ad for free
 * or must hold an active subscription for subsequent listings.
 * Uses the max of lifetime published counter, consumed marker, and active ads
 * so deleting a listing does not reset the free-ad quota.
 */
export function getRealEstatePostingEligibility(params: {
  user: Pick<
    PlatformUser,
    | 'id'
    | 'role'
    | 'realEstatePublishedCount'
    | 'realEstateFreeAdConsumedAt'
    | 'realEstateSubscriptionExpiresAt'
  > | null;
  existingAdsCount: number;
  config?: Partial<CommissionConfig> | null;
  isAdminBypass?: boolean;
  nowMs?: number;
}): RealEstatePostingEligibility {
  const subCfg = resolveRealEstateSubscriptionConfig(params.config);
  const nowMs = params.nowMs ?? Date.now();
  const user = params.user;

  if (!user) {
    return {
      freeAdsAllowed: subCfg.freeAdsAllowed,
      publishedAdsCount: 0,
      freeAdsRemaining: subCfg.freeAdsAllowed,
      hasActiveSubscription: false,
      monthlyFeeYer: subCfg.monthlyFeeYer,
      durationDays: subCfg.durationDays,
      isAdminBypass: false,
      canPublishFree: false,
      canPublishNow: false,
      requiresSubscription: false,
      reason: 'سجّل الدخول لنشر إعلانك العقاري الأول مجاناً.',
    };
  }

  const isAdminBypass = Boolean(params.isAdminBypass || user.role === 'admin');
  const lifetimeStored =
    typeof user.realEstatePublishedCount === 'number' &&
    Number.isFinite(user.realEstatePublishedCount)
      ? Math.max(0, Math.floor(user.realEstatePublishedCount))
      : 0;
  const consumedFloor = user.realEstateFreeAdConsumedAt ? 1 : 0;
  const publishedAdsCount = Math.max(
    lifetimeStored,
    Math.max(0, Math.floor(params.existingAdsCount || 0)),
    consumedFloor
  );

  const freeAdsRemaining = Math.max(0, subCfg.freeAdsAllowed - publishedAdsCount);
  const hasActiveSubscription = isRealEstateSubscriptionActive(
    user.realEstateSubscriptionExpiresAt,
    nowMs
  );
  const canPublishFree = freeAdsRemaining > 0;
  const canPublishNow =
    isAdminBypass || canPublishFree || hasActiveSubscription || subCfg.monthlyFeeYer <= 0;
  const requiresSubscription = !canPublishNow;

  let reason: string | undefined;
  if (requiresSubscription) {
    reason = `لقد استهلكت إعلانك العقاري المجاني (${subCfg.freeAdsAllowed}). لنشر إعلانات عقارية إضافية يرجى تفعيل باقة الاشتراك (${subCfg.monthlyFeeYer.toLocaleString('en-US')} ر.ي / ${subCfg.durationDays} يوماً).`;
  }

  return {
    freeAdsAllowed: subCfg.freeAdsAllowed,
    publishedAdsCount,
    freeAdsRemaining,
    hasActiveSubscription,
    subscriptionExpiresAt: user.realEstateSubscriptionExpiresAt,
    monthlyFeeYer: subCfg.monthlyFeeYer,
    durationDays: subCfg.durationDays,
    isAdminBypass,
    canPublishFree,
    canPublishNow,
    requiresSubscription,
    reason,
  };
}
