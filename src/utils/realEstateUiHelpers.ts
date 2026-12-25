import type {
  RealEstateAd,
  RealEstateCategory,
  RealEstateListingType,
  YemenGovernorate,
} from '../types/platform';
import { isRealEstateAdExpired } from './realEstateEngine';
import {
  formatHarajPrice,
  formatRelativeTimeAr,
  getSellerAvatarTone,
  getSellerInitials,
  isListingFresh,
  toggleFavoriteId,
} from './harajUiHelpers';

export {
  formatHarajPrice as formatRealEstatePrice,
  formatRelativeTimeAr,
  getSellerAvatarTone,
  getSellerInitials,
  isListingFresh,
  toggleFavoriteId,
};

export const REAL_ESTATE_FAVORITES_STORAGE_KEY = 'kanz_real_estate_favorites_v1';

export const ALL_REAL_ESTATE_CATEGORIES: RealEstateCategory[] = [
  'apartment',
  'villa',
  'land',
  'shop',
  'warehouse',
  'office',
  'farm',
  'general',
];

export const ALL_REAL_ESTATE_LISTING_TYPES: RealEstateListingType[] = [
  'sale',
  'rent_monthly',
  'rent_yearly',
  'rent_daily',
];

/**
 * Generates a short searchable reference code for a Real Estate ad (e.g. `#RE-4821`).
 */
export function getRealEstateShortCode(ad: Pick<RealEstateAd, 'id' | 'trackingCode'>): string {
  const track = (ad.trackingCode || '').trim().toUpperCase();
  if (track) return track.startsWith('#') ? track : `#${track}`;
  const clean = (ad.id || '').trim();
  const digitsMatch = clean.match(/(\d+)$/);
  if (digitsMatch && digitsMatch[1]) {
    return `#RE-${digitsMatch[1].slice(-4)}`;
  }
  const compact = clean.replace(/^re[-_]?/i, '').replace(/[^a-zA-Z0-9]/g, '');
  return `#RE-${(compact.slice(-4) || clean.slice(0, 4)).toUpperCase()}`;
}

export function getRealEstateCategoryCounts(
  ads: RealEstateAd[],
  nowMs: number = Date.now()
): Record<RealEstateCategory, number> {
  const counts: Record<RealEstateCategory, number> = {
    apartment: 0,
    shop: 0,
    warehouse: 0,
    farm: 0,
    land: 0,
    villa: 0,
    office: 0,
    general: 0,
  };
  for (const ad of ads) {
    if (ad.status !== 'active' || isRealEstateAdExpired(ad, nowMs)) continue;
    if (ALL_REAL_ESTATE_CATEGORIES.includes(ad.category)) {
      counts[ad.category] += 1;
    }
  }
  return counts;
}

export function getRealEstateListingTypeCounts(
  ads: RealEstateAd[],
  nowMs: number = Date.now()
): Record<RealEstateListingType, number> {
  const counts: Record<RealEstateListingType, number> = {
    sale: 0,
    rent_monthly: 0,
    rent_yearly: 0,
    rent_daily: 0,
  };
  for (const ad of ads) {
    if (ad.status !== 'active' || isRealEstateAdExpired(ad, nowMs)) continue;
    if (ALL_REAL_ESTATE_LISTING_TYPES.includes(ad.listingType)) {
      counts[ad.listingType] += 1;
    }
  }
  return counts;
}

export function getRealEstateGovernorateCounts(
  ads: RealEstateAd[],
  governorates: YemenGovernorate[],
  nowMs: number = Date.now()
): Array<{ id: string; name: string; count: number }> {
  const countMap = new Map<string, number>();
  for (const ad of ads) {
    if (ad.status !== 'active' || isRealEstateAdExpired(ad, nowMs)) continue;
    const govName = (ad.governorate || '').trim();
    if (!govName) continue;
    countMap.set(govName, (countMap.get(govName) || 0) + 1);
  }
  return governorates
    .filter((g) => g.active)
    .map((g) => ({
      id: g.id,
      name: g.name,
      count: countMap.get(g.name) || 0,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ar'));
}

export function matchesRealEstateSearch(ad: RealEstateAd, rawQuery: string): boolean {
  const q = (rawQuery || '').trim().toLowerCase();
  if (!q) return true;

  const shortCode = getRealEstateShortCode(ad).toLowerCase();
  const shortCodeNoHash = shortCode.replace(/^#/, '');
  const queryNoHash = q.replace(/^#/, '');

  if (
    q.startsWith('#') &&
    (shortCode.includes(q) ||
      (ad.trackingCode || '').toLowerCase().includes(queryNoHash) ||
      ad.id.toLowerCase().includes(queryNoHash))
  ) {
    return true;
  }

  const hay = [
    ad.title,
    ad.description,
    ad.governorate,
    ad.district,
    ad.address,
    ad.publisherName,
    ad.areaLocalMeasure || '',
    ad.trackingCode || '',
    ad.id,
    shortCode,
    shortCodeNoHash,
    ...(ad.amenities || []),
  ]
    .join(' ')
    .toLowerCase();

  return hay.includes(q);
}
