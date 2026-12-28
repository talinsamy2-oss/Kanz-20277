export const SIMILAR_FOLLOW_STORAGE_KEY = 'kanz_similar_offers_follows_v1';

export type SimilarOfferScope = 'product' | 'haraj' | 'real_estate';

export interface SimilarOfferCardItem {
  id: string;
  title: string;
  image?: string;
  category?: string;
  governorate?: string;
  price?: number;
}

function normalizeTokenText(raw?: string | null): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .trim();
}

function extractTokens(raw?: string | null): Set<string> {
  const normalized = normalizeTokenText(raw);
  const tokens = new Set<string>();
  for (const part of normalized.split(/\s+/)) {
    if (part.length >= 2) tokens.add(part);
  }
  return tokens;
}

export function buildSimilarHashtag(categoryLabel?: string | null, governorate?: string | null): string {
  const cat = String(categoryLabel || '').trim();
  const gov = String(governorate || '').trim();
  if (cat && gov) return `${cat} في ${gov}`;
  if (cat) return cat;
  if (gov) return gov;
  return 'عروض مشابهة';
}

export function buildSimilarFollowKey(
  scope: SimilarOfferScope,
  category?: string | null,
  governorate?: string | null
): string {
  const cat = normalizeTokenText(category) || 'all';
  const gov = normalizeTokenText(governorate) || 'all';
  return `${scope}:${cat}:${gov}`;
}

export function loadFollowedSimilarKeys(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SIMILAR_FOLLOW_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

export function toggleFollowedSimilarKey(current: string[], key: string): {
  next: string[];
  followed: boolean;
} {
  const exists = current.includes(key);
  const next = exists ? current.filter((item) => item !== key) : [...current, key];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SIMILAR_FOLLOW_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return { next, followed: !exists };
}

export function rankSimilarOffers<T>(params: {
  currentId: string;
  items: T[];
  getId: (item: T) => string;
  getTitle: (item: T) => string;
  getCategory?: (item: T) => string | undefined;
  getGovernorate?: (item: T) => string | undefined;
  getPrice?: (item: T) => number | undefined;
  currentCategory?: string;
  currentGovernorate?: string;
  currentTitle?: string;
  currentPrice?: number;
  limit?: number;
}): T[] {
  const limit = params.limit ?? 9;
  const targetCat = normalizeTokenText(params.currentCategory);
  const targetGov = normalizeTokenText(params.currentGovernorate);
  const targetTokens = extractTokens(params.currentTitle);
  const targetPrice =
    typeof params.currentPrice === 'number' && Number.isFinite(params.currentPrice) && params.currentPrice > 0
      ? params.currentPrice
      : undefined;

  const scored = params.items
    .filter((item) => params.getId(item) !== params.currentId)
    .map((item, idx) => {
      const cat = normalizeTokenText(params.getCategory?.(item));
      const gov = normalizeTokenText(params.getGovernorate?.(item));
      const tokens = extractTokens(params.getTitle(item));
      const price = params.getPrice?.(item);

      let score = 0;
      const sameCat = Boolean(targetCat && cat && targetCat === cat);
      const sameGov = Boolean(targetGov && gov && targetGov === gov);

      if (sameCat && sameGov) score += 100;
      else if (sameCat) score += 60;
      else if (sameGov) score += 25;

      let overlap = 0;
      for (const tok of tokens) {
        if (targetTokens.has(tok)) overlap += 1;
      }
      score += Math.min(overlap, 5) * 12;

      if (targetPrice && typeof price === 'number' && Number.isFinite(price) && price > 0) {
        const diffRatio = Math.abs(price - targetPrice) / Math.max(price, targetPrice);
        if (diffRatio <= 0.25) score += 10;
        else if (diffRatio <= 0.5) score += 5;
      }

      return { item, score, idx };
    });

  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx));
  return scored.slice(0, limit).map((entry) => entry.item);
}
