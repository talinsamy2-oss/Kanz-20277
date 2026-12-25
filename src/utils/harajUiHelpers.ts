import type {
  CurrencyConfig,
  HarajCategory,
  HarajListing,
  HarajMessage,
  SupportedCurrencyCode,
  YemenGovernorate,
} from '../types/platform';
import {
  DEFAULT_CURRENCY_CONFIG,
  formatCurrencyAmount,
  normalizeCurrencyCode,
  sanitizeCurrencyConfig,
} from './currencyEngine';

export const HARAJ_FAVORITES_STORAGE_KEY = 'kanz_haraj_favorites_v1';

const ALL_HARAJ_CATEGORIES: HarajCategory[] = [
  'cars',
  'furniture',
  'electronics',
  'appliances',
  'equipment',
  'general',
];

/**
 * Generates a short human-readable reference code for a Haraj listing
 * so users can search or share listings like `#HRJ-102` (inspired by haraji.com).
 */
export function getHarajShortCode(id: string): string {
  const clean = (id || '').trim();
  if (!clean) return '#0';
  const digitsMatch = clean.match(/(\d+)$/);
  if (digitsMatch && digitsMatch[1]) {
    const num = digitsMatch[1].slice(-5);
    return `#${num}`;
  }
  const compact = clean.replace(/^hrj[-_]?/i, '').replace(/[^a-zA-Z0-9]/g, '');
  return `#${(compact.slice(-5) || clean.slice(0, 5)).toUpperCase()}`;
}

/**
 * Formats an ISO timestamp into natural Arabic relative time.
 */
export function formatRelativeTimeAr(isoDate: string, nowMs: number = Date.now()): string {
  const parsed = Date.parse(isoDate || '');
  if (!Number.isFinite(parsed)) return 'حديثاً';
  const diffSeconds = Math.max(0, Math.floor((nowMs - parsed) / 1000));

  if (diffSeconds < 60) return 'الآن';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    if (diffMinutes === 1) return 'منذ دقيقة';
    if (diffMinutes === 2) return 'منذ دقيقتين';
    if (diffMinutes <= 10) return `منذ ${diffMinutes} دقائق`;
    return `منذ ${diffMinutes} دقيقة`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    if (diffHours === 1) return 'منذ ساعة';
    if (diffHours === 2) return 'منذ ساعتين';
    if (diffHours <= 10) return `منذ ${diffHours} ساعات`;
    return `منذ ${diffHours} ساعة`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'منذ يوم';
  if (diffDays === 2) return 'منذ يومين';
  if (diffDays <= 10) return `منذ ${diffDays} أيام`;
  if (diffDays < 30) return `منذ ${diffDays} يوماً`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths === 1) return 'منذ شهر';
  if (diffMonths === 2) return 'منذ شهرين';
  if (diffMonths <= 10) return `منذ ${diffMonths} أشهر`;
  return `منذ ${diffMonths} شهراً`;
}

export function isListingFresh(isoDate: string, nowMs: number = Date.now()): boolean {
  const parsed = Date.parse(isoDate || '');
  if (!Number.isFinite(parsed)) return false;
  return nowMs - parsed <= 48 * 60 * 60 * 1000 && nowMs - parsed >= -60 * 60 * 1000;
}

/**
 * Extracts 1-2 clean initials for seller avatar badges.
 */
export function getSellerInitials(name: string): string {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'ب';
  if (parts.length === 1) return parts[0].slice(0, 1);
  return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`;
}

const AVATAR_TONES = [
  'bg-[#0E7C5B] text-white',
  'bg-[#1B4332] text-white',
  'bg-[#B08335] text-white',
  'bg-[#2C5E4F] text-white',
  'bg-[#3A4D39] text-white',
  'bg-[#5B4636] text-white',
];

export function getSellerAvatarTone(sellerKey: string): string {
  const s = sellerKey || 'seller';
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function getHarajCategoryCounts(
  listings: HarajListing[],
  currentUserId?: string
): Record<HarajCategory, number> {
  const counts: Record<HarajCategory, number> = {
    cars: 0,
    furniture: 0,
    electronics: 0,
    appliances: 0,
    equipment: 0,
    general: 0,
  };
  for (const item of listings) {
    if (item.status === 'suspended' && item.sellerId !== currentUserId) continue;
    if (item.status !== 'active' && item.status !== 'reserved') continue;
    if (ALL_HARAJ_CATEGORIES.includes(item.category)) {
      counts[item.category] += 1;
    }
  }
  return counts;
}

export function getHarajGovernorateCounts(
  listings: HarajListing[],
  governorates: YemenGovernorate[],
  currentUserId?: string
): Array<{ id: string; name: string; count: number }> {
  const countMap = new Map<string, number>();
  for (const item of listings) {
    if (item.status === 'suspended' && item.sellerId !== currentUserId) continue;
    if (item.status !== 'active' && item.status !== 'reserved') continue;
    const govName = (item.governorate || '').trim();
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

export function getHarajMessageCounts(
  messages: HarajMessage[]
): Record<string, number> {
  const map: Record<string, number> = {};
  for (const msg of messages) {
    if (!msg.listingId) continue;
    map[msg.listingId] = (map[msg.listingId] || 0) + 1;
  }
  return map;
}

/**
 * Matches listings by text, location, seller name, full ID, or `#shortCode`.
 */
export function matchesHarajSearch(item: HarajListing, rawQuery: string): boolean {
  const q = (rawQuery || '').trim().toLowerCase();
  if (!q) return true;

  const shortCode = getHarajShortCode(item.id).toLowerCase();
  const shortCodeNoHash = shortCode.replace(/^#/, '');
  const queryNoHash = q.replace(/^#/, '');

  if (
    q.startsWith('#') &&
    (shortCode.includes(q) || item.id.toLowerCase().includes(queryNoHash))
  ) {
    return true;
  }

  const hay = `${item.title} ${item.description} ${item.governorate} ${item.district} ${item.sellerName} ${item.id} ${shortCode} ${shortCodeNoHash}`.toLowerCase();
  return hay.includes(q);
}

export function toggleFavoriteId(ids: string[], targetId: string): string[] {
  if (!targetId) return ids;
  if (ids.includes(targetId)) {
    return ids.filter((id) => id !== targetId);
  }
  return [targetId, ...ids];
}

export function formatHarajPrice(
  amountYer: number,
  displayCurrency: SupportedCurrencyCode = 'YER',
  currencyConfig?: Partial<CurrencyConfig> | null
): { primary: string; secondary?: string } {
  const cfg = sanitizeCurrencyConfig(currencyConfig, DEFAULT_CURRENCY_CONFIG);
  const code = normalizeCurrencyCode(displayCurrency);
  const safeYer = Math.max(0, Math.round(Number(amountYer) || 0));

  if (code === 'YER') {
    return {
      primary: formatCurrencyAmount(safeYer, 'YER', cfg, { compactDecimals: true }),
    };
  }

  return {
    primary: formatCurrencyAmount(safeYer, code, cfg, { compactDecimals: true }),
    secondary: formatCurrencyAmount(safeYer, 'YER', cfg, { compactDecimals: true }),
  };
}
