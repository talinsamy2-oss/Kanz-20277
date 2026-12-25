import type { CommissionConfig } from '../types/platform';

export type AdLifecycleSection = 'haraj' | 'real_estate' | 'jobs';

export interface SectionAdFeeConfig {
  section: AdLifecycleSection;
  freeAdsPerUser: number;
  adFeeYer: number;
  renewalFeeYer: number;
  durationDays: number;
}

export interface AdFeeDecision {
  isAdminFree: boolean;
  isFirstFreeAd: boolean;
  freeAdsPerUser: number;
  publishedAdsCount: number;
  freeAdsRemaining: number;
  feeYer: number;
  durationDays: number;
  section: AdLifecycleSection;
}

const MS_PER_DAY = 86_400_000;

export const DEFAULT_AD_DURATION_DAYS = 30;
export const DEFAULT_FREE_ADS_PER_USER = 1;
export const DEFAULT_HARAJ_AD_FEE_YER = 2000;
export const DEFAULT_REAL_ESTATE_AD_FEE_YER = 3000;
export const DEFAULT_JOBS_AD_FEE_YER = 2000;

function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function resolveSectionAdFeeConfig(
  section: AdLifecycleSection,
  config?: Partial<CommissionConfig> | null,
  jobsConfig?: {
    freeAdsPerUser?: number;
    postingFeeYer?: number;
    defaultDurationDays?: number;
  } | null
): SectionAdFeeConfig {
  if (section === 'haraj') {
    const freeAdsPerUser = clampInt(
      config?.harajFreeAdsPerUser,
      DEFAULT_FREE_ADS_PER_USER,
      0,
      20
    );
    const adFeeYer = clampInt(
      config?.harajAdFee ?? config?.harajMonthlySubscriptionFee,
      DEFAULT_HARAJ_AD_FEE_YER,
      0,
      1_000_000
    );
    const durationDays = clampInt(
      config?.harajAdDurationDays ?? config?.harajSubscriptionDurationDays,
      DEFAULT_AD_DURATION_DAYS,
      1,
      365
    );
    return {
      section,
      freeAdsPerUser,
      adFeeYer,
      renewalFeeYer: adFeeYer,
      durationDays,
    };
  }

  if (section === 'real_estate') {
    const freeAdsPerUser = clampInt(
      config?.realEstateFreeAdsPerUser,
      DEFAULT_FREE_ADS_PER_USER,
      0,
      20
    );
    const adFeeYer = clampInt(
      config?.realEstateListingFee ?? config?.realEstateMonthlySubscriptionFee,
      DEFAULT_REAL_ESTATE_AD_FEE_YER,
      0,
      1_000_000
    );
    const durationDays = clampInt(
      config?.realEstateAdDurationDays ?? config?.realEstateSubscriptionDurationDays,
      DEFAULT_AD_DURATION_DAYS,
      1,
      365
    );
    return {
      section,
      freeAdsPerUser,
      adFeeYer,
      renewalFeeYer: adFeeYer,
      durationDays,
    };
  }

  // jobs
  const freeAdsPerUser = clampInt(
    jobsConfig?.freeAdsPerUser,
    DEFAULT_FREE_ADS_PER_USER,
    0,
    20
  );
  const adFeeYer = clampInt(
    jobsConfig?.postingFeeYer,
    DEFAULT_JOBS_AD_FEE_YER,
    0,
    1_000_000
  );
  const durationDays = clampInt(
    jobsConfig?.defaultDurationDays,
    DEFAULT_AD_DURATION_DAYS,
    1,
    365
  );
  return {
    section: 'jobs',
    freeAdsPerUser,
    adFeeYer,
    renewalFeeYer: adFeeYer,
    durationDays,
  };
}

export function computeAdPublishDecision(params: {
  section: AdLifecycleSection;
  lifetimePublishedCount: number;
  existingAdsCount?: number;
  freeAdConsumedAt?: string | null;
  feeConfig: SectionAdFeeConfig;
  isAdminBypass?: boolean;
}): AdFeeDecision {
  const {
    section,
    lifetimePublishedCount,
    existingAdsCount = 0,
    freeAdConsumedAt,
    feeConfig,
    isAdminBypass = false,
  } = params;

  const publishedAdsCount = Math.max(
    0,
    Math.floor(Number.isFinite(lifetimePublishedCount) ? lifetimePublishedCount : 0),
    Math.floor(Number.isFinite(existingAdsCount) ? existingAdsCount : 0)
  );
  const hasConsumedSingleFreeSlot =
    Boolean(freeAdConsumedAt) && feeConfig.freeAdsPerUser <= 1;
  const effectiveConsumed = hasConsumedSingleFreeSlot
    ? Math.max(publishedAdsCount, feeConfig.freeAdsPerUser)
    : publishedAdsCount;

  const freeAdsRemaining = isAdminBypass
    ? Math.max(0, feeConfig.freeAdsPerUser - effectiveConsumed)
    : Math.max(0, feeConfig.freeAdsPerUser - effectiveConsumed);

  if (isAdminBypass) {
    return {
      section,
      isAdminFree: true,
      isFirstFreeAd: false,
      freeAdsPerUser: feeConfig.freeAdsPerUser,
      publishedAdsCount,
      freeAdsRemaining,
      feeYer: 0,
      durationDays: feeConfig.durationDays,
    };
  }

  const isFirstFreeAd = freeAdsRemaining > 0;
  return {
    section,
    isAdminFree: false,
    isFirstFreeAd,
    freeAdsPerUser: feeConfig.freeAdsPerUser,
    publishedAdsCount,
    freeAdsRemaining,
    feeYer: isFirstFreeAd ? 0 : feeConfig.adFeeYer,
    durationDays: feeConfig.durationDays,
  };
}

export function calculateAdExpiryIso(
  durationDays: number = DEFAULT_AD_DURATION_DAYS,
  fromDateOrMs?: string | number | Date | null
): string {
  const safeDays = clampInt(durationDays, DEFAULT_AD_DURATION_DAYS, 1, 365);
  let baseMs = Date.now();
  if (typeof fromDateOrMs === 'number' && Number.isFinite(fromDateOrMs)) {
    baseMs = fromDateOrMs;
  } else if (fromDateOrMs instanceof Date && Number.isFinite(fromDateOrMs.getTime())) {
    baseMs = fromDateOrMs.getTime();
  } else if (typeof fromDateOrMs === 'string' && fromDateOrMs.trim()) {
    const parsed = Date.parse(fromDateOrMs);
    if (Number.isFinite(parsed)) baseMs = parsed;
  }
  return new Date(baseMs + safeDays * MS_PER_DAY).toISOString();
}

export function calculateRenewalExpiryIso(
  currentExpiresAt: string | undefined | null,
  durationDays: number = DEFAULT_AD_DURATION_DAYS,
  nowMs = Date.now()
): string {
  const safeDays = clampInt(durationDays, DEFAULT_AD_DURATION_DAYS, 1, 365);
  let currentMs = 0;
  if (currentExpiresAt) {
    const parsed = Date.parse(currentExpiresAt);
    if (Number.isFinite(parsed)) currentMs = parsed;
  }
  const baseMs = Math.max(nowMs, currentMs);
  return new Date(baseMs + safeDays * MS_PER_DAY).toISOString();
}

export function isAdExpiredAt(
  expiresAt: string | undefined | null,
  nowMs = Date.now()
): boolean {
  if (!expiresAt) return false;
  const parsed = Date.parse(expiresAt);
  if (!Number.isFinite(parsed)) return false;
  return parsed <= nowMs;
}

export function getAdDaysRemaining(
  expiresAt: string | undefined | null,
  nowMs = Date.now()
): number | null {
  if (!expiresAt) return null;
  const parsed = Date.parse(expiresAt);
  if (!Number.isFinite(parsed)) return null;
  const diff = parsed - nowMs;
  if (diff <= 0) return 0;
  return Math.ceil(diff / MS_PER_DAY);
}

export interface PartitionExpiredResult<T> {
  kept: T[];
  expired: T[];
}

export function partitionExpiredAds<T extends { expiresAt?: string }>(
  items: T[],
  options: {
    nowMs?: number;
    shouldPreserve?: (item: T) => boolean;
  } = {}
): PartitionExpiredResult<T> {
  const { nowMs = Date.now(), shouldPreserve } = options;
  const kept: T[] = [];
  const expired: T[] = [];

  for (const item of items) {
    if (shouldPreserve?.(item)) {
      kept.push(item);
      continue;
    }
    if (isAdExpiredAt(item.expiresAt, nowMs)) {
      expired.push(item);
    } else {
      kept.push(item);
    }
  }

  return { kept, expired };
}
