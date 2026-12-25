import type { CommissionConfig, HarajListing, PlatformUser } from '../types/platform';

export const DEFAULT_HARAJ_FREE_ADS = 1;
export const DEFAULT_HARAJ_SUBSCRIPTION_FEE_YER = 2000;
export const DEFAULT_HARAJ_SUBSCRIPTION_DAYS = 30;

export interface HarajSubscriptionConfig {
  freeAdsAllowed: number;
  monthlyFeeYer: number;
  durationDays: number;
}

export interface HarajPostingEligibility {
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

export function resolveHarajSubscriptionConfig(
  config?: Partial<CommissionConfig> | null
): HarajSubscriptionConfig {
  const rawFree = Number(config?.harajFreeAdsPerUser);
  const freeAdsAllowed =
    Number.isFinite(rawFree) && rawFree >= 0
      ? Math.min(20, Math.floor(rawFree))
      : DEFAULT_HARAJ_FREE_ADS;

  const rawFee = Number(config?.harajAdFee ?? config?.harajMonthlySubscriptionFee);
  const monthlyFeeYer =
    Number.isFinite(rawFee) && rawFee >= 0
      ? Math.min(1_000_000, Math.round(rawFee))
      : DEFAULT_HARAJ_SUBSCRIPTION_FEE_YER;

  const rawDays = Number(config?.harajAdDurationDays ?? config?.harajSubscriptionDurationDays);
  const durationDays =
    Number.isFinite(rawDays) && rawDays >= 1
      ? Math.min(365, Math.floor(rawDays))
      : DEFAULT_HARAJ_SUBSCRIPTION_DAYS;

  return {
    freeAdsAllowed,
    monthlyFeeYer,
    durationDays,
  };
}

export function isHarajSubscriptionActive(
  expiresAt?: string | null,
  nowMs: number = Date.now()
): boolean {
  if (!expiresAt) return false;
  const parsed = Date.parse(expiresAt);
  return Number.isFinite(parsed) && parsed > nowMs;
}

export function calculateHarajSubscriptionExpiry(
  currentExpiresAt?: string | null,
  durationDays: number = DEFAULT_HARAJ_SUBSCRIPTION_DAYS,
  nowMs: number = Date.now()
): string {
  const safeDays = Math.max(1, Math.min(365, Math.floor(durationDays || DEFAULT_HARAJ_SUBSCRIPTION_DAYS)));
  const currentParsed = currentExpiresAt ? Date.parse(currentExpiresAt) : NaN;
  const baseMs = Number.isFinite(currentParsed) && currentParsed > nowMs ? currentParsed : nowMs;
  return new Date(baseMs + safeDays * 24 * 60 * 60 * 1000).toISOString();
}

export function countUserHarajListings(
  userId: string,
  listings: HarajListing[] = []
): number {
  if (!userId) return 0;
  let count = 0;
  for (const item of listings) {
    if (item.sellerId === userId) count += 1;
  }
  return count;
}

/**
 * Evaluates whether a user can publish a Haraj listing for free (first ad only)
 * or must hold an active subscription.
 * Prevents delete-and-repost abuse by taking the maximum of lifetime counter,
 * free-ad consumed marker, and current listings count.
 */
export function getHarajPostingEligibility(params: {
  user: Pick<
    PlatformUser,
    'id' | 'role' | 'harajPublishedCount' | 'harajFreeAdConsumedAt' | 'harajSubscriptionExpiresAt'
  > | null;
  existingListingsCount: number;
  config?: Partial<CommissionConfig> | null;
  isAdminBypass?: boolean;
  nowMs?: number;
}): HarajPostingEligibility {
  const subCfg = resolveHarajSubscriptionConfig(params.config);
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
      reason: 'سجّل الدخول لنشر إعلانك الأول مجاناً في الحراج.',
    };
  }

  const isAdminBypass = Boolean(params.isAdminBypass || user.role === 'admin');
  const lifetimeStored =
    typeof user.harajPublishedCount === 'number' && Number.isFinite(user.harajPublishedCount)
      ? Math.max(0, Math.floor(user.harajPublishedCount))
      : 0;
  const consumedFloor = user.harajFreeAdConsumedAt ? 1 : 0;
  const publishedAdsCount = Math.max(
    lifetimeStored,
    Math.max(0, Math.floor(params.existingListingsCount || 0)),
    consumedFloor
  );

  const freeAdsRemaining = Math.max(0, subCfg.freeAdsAllowed - publishedAdsCount);
  const hasActiveSubscription = isHarajSubscriptionActive(
    user.harajSubscriptionExpiresAt,
    nowMs
  );
  const canPublishFree = freeAdsRemaining > 0;
  const canPublishNow =
    isAdminBypass || canPublishFree || hasActiveSubscription || subCfg.monthlyFeeYer <= 0;
  const requiresSubscription = !canPublishNow;

  let reason: string | undefined;
  if (requiresSubscription) {
    reason = `لقد استهلكت إعلانك المجاني (${subCfg.freeAdsAllowed}). لنشر إعلانات إضافية يرجى تفعيل باقة الاشتراك (${subCfg.monthlyFeeYer.toLocaleString('en-US')} ر.ي / ${subCfg.durationDays} يوماً).`;
  }

  return {
    freeAdsAllowed: subCfg.freeAdsAllowed,
    publishedAdsCount,
    freeAdsRemaining,
    hasActiveSubscription,
    subscriptionExpiresAt: user.harajSubscriptionExpiresAt,
    monthlyFeeYer: subCfg.monthlyFeeYer,
    durationDays: subCfg.durationDays,
    isAdminBypass,
    canPublishFree,
    canPublishNow,
    requiresSubscription,
    reason,
  };
}
