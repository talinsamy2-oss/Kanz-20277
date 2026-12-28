export type CouponDiscountType = 'percent' | 'fixed';

export interface CouponRecord {
  id: string;
  code: string;
  storeId?: string | null;
  title: string;
  discountType: CouponDiscountType;
  discountValue: number;
  maxDiscountYer?: number | null;
  minSubtotalYer: number;
  usageLimitTotal?: number | null;
  usageLimitPerUser: number;
  usedCount: number;
  active: boolean;
  startsAt?: string | null;
  expiresAt?: string | null;
  createdByUserId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CouponEvaluationResult {
  valid: boolean;
  reason?: string;
  discountYer: number;
  finalSubtotalYer: number;
  normalizedCode: string;
}

export type LoyaltyTierId = 'bronze' | 'silver' | 'gold' | 'platinum';

export interface LoyaltyTierInfo {
  id: LoyaltyTierId;
  labelAr: string;
  minLifetimePoints: number;
  earnRateMultiplier: number;
  nextTierMinPoints: number | null;
}

export interface RecommendationCandidate {
  id: string;
  title: string;
  category: string;
  storeId: string;
  storeName?: string;
  governorate?: string;
  price: number;
  rating?: number;
  inStock: boolean;
  description?: string;
  image?: string;
}

export const LOYALTY_POINT_VALUE_YER = 5; // 1 point = 5 YER discount
export const LOYALTY_EARN_UNIT_YER = 500; // Earn 1 base point per 500 YER spent
export const MAX_LOYALTY_REDEEM_RATIO = 0.25; // Max 25% of order subtotal

export const LOYALTY_TIERS: LoyaltyTierInfo[] = [
  { id: 'bronze', labelAr: 'برونزي', minLifetimePoints: 0, earnRateMultiplier: 1, nextTierMinPoints: 250 },
  { id: 'silver', labelAr: 'فضي', minLifetimePoints: 250, earnRateMultiplier: 1.25, nextTierMinPoints: 750 },
  { id: 'gold', labelAr: 'ذهبي', minLifetimePoints: 750, earnRateMultiplier: 1.5, nextTierMinPoints: 2000 },
  { id: 'platinum', labelAr: 'نخبة كنز', minLifetimePoints: 2000, earnRateMultiplier: 2, nextTierMinPoints: null },
];

export function normalizeCouponCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function evaluateCouponEligibility(params: {
  coupon: CouponRecord | null | undefined;
  subtotalYer: number;
  storeIdsInCart: string[];
  userUsageCount: number;
  nowIso?: string;
}): CouponEvaluationResult {
  const subtotal = Math.max(0, Number(params.subtotalYer) || 0);
  const coupon = params.coupon;
  if (!coupon) {
    return {
      valid: false,
      reason: 'كود الخصم غير موجود أو تم إيقافه.',
      discountYer: 0,
      finalSubtotalYer: subtotal,
      normalizedCode: '',
    };
  }

  const normalizedCode = normalizeCouponCode(coupon.code);
  if (!coupon.active) {
    return {
      valid: false,
      reason: 'هذا الكوبون غير مفعّل حالياً.',
      discountYer: 0,
      finalSubtotalYer: subtotal,
      normalizedCode,
    };
  }

  const nowMs = params.nowIso ? Date.parse(params.nowIso) : Date.now();
  if (coupon.startsAt && Number.isFinite(Date.parse(coupon.startsAt)) && nowMs < Date.parse(coupon.startsAt)) {
    return {
      valid: false,
      reason: 'لم يبدأ وقت تفعيل هذا الكوبون بعد.',
      discountYer: 0,
      finalSubtotalYer: subtotal,
      normalizedCode,
    };
  }
  if (coupon.expiresAt && Number.isFinite(Date.parse(coupon.expiresAt)) && nowMs > Date.parse(coupon.expiresAt)) {
    return {
      valid: false,
      reason: 'انتهت صلاحية هذا الكوبون.',
      discountYer: 0,
      finalSubtotalYer: subtotal,
      normalizedCode,
    };
  }

  if (
    typeof coupon.usageLimitTotal === 'number' &&
    coupon.usageLimitTotal > 0 &&
    coupon.usedCount >= coupon.usageLimitTotal
  ) {
    return {
      valid: false,
      reason: 'تم استنفاد الحد الأقصى لاستخدام هذا الكوبون.',
      discountYer: 0,
      finalSubtotalYer: subtotal,
      normalizedCode,
    };
  }

  if (coupon.usageLimitPerUser > 0 && params.userUsageCount >= coupon.usageLimitPerUser) {
    return {
      valid: false,
      reason: 'لقد استخدمت هذا الكوبون بالحد المسموح لحسابك.',
      discountYer: 0,
      finalSubtotalYer: subtotal,
      normalizedCode,
    };
  }

  if (coupon.storeId) {
    const matchesStore = params.storeIdsInCart.includes(coupon.storeId);
    if (!matchesStore) {
      return {
        valid: false,
        reason: 'هذا الكوبون مخصص لمتجر آخر غير موجود في سلتك.',
        discountYer: 0,
        finalSubtotalYer: subtotal,
        normalizedCode,
      };
    }
  }

  if (subtotal < coupon.minSubtotalYer) {
    return {
      valid: false,
      reason: `الحد الأدنى للطلب هو ${Math.round(coupon.minSubtotalYer).toLocaleString('ar-YE')} ر.ي.`,
      discountYer: 0,
      finalSubtotalYer: subtotal,
      normalizedCode,
    };
  }

  let discountYer = 0;
  if (coupon.discountType === 'percent') {
    const pct = Math.min(100, Math.max(0, coupon.discountValue));
    discountYer = (subtotal * pct) / 100;
    if (typeof coupon.maxDiscountYer === 'number' && coupon.maxDiscountYer > 0) {
      discountYer = Math.min(discountYer, coupon.maxDiscountYer);
    }
  } else {
    discountYer = Math.max(0, coupon.discountValue);
  }

  discountYer = Math.round(Math.min(discountYer, subtotal));
  return {
    valid: true,
    discountYer,
    finalSubtotalYer: Math.max(0, Math.round(subtotal - discountYer)),
    normalizedCode,
  };
}

export function resolveLoyaltyTier(lifetimeEarnedPoints: number): LoyaltyTierInfo {
  const safePoints = Math.max(0, Math.floor(lifetimeEarnedPoints || 0));
  let matched = LOYALTY_TIERS[0];
  for (const tier of LOYALTY_TIERS) {
    if (safePoints >= tier.minLifetimePoints) {
      matched = tier;
    }
  }
  return matched;
}

export function calculateEarnedLoyaltyPoints(
  completedOrderSubtotalYer: number,
  lifetimeEarnedPoints = 0
): number {
  const subtotal = Math.max(0, Number(completedOrderSubtotalYer) || 0);
  if (subtotal < LOYALTY_EARN_UNIT_YER) return 0;
  const tier = resolveLoyaltyTier(lifetimeEarnedPoints);
  const basePoints = Math.floor(subtotal / LOYALTY_EARN_UNIT_YER);
  return Math.max(1, Math.round(basePoints * tier.earnRateMultiplier));
}

export function calculateLoyaltyRedemption(params: {
  availablePoints: number;
  requestedPoints: number;
  subtotalAfterCouponYer: number;
}): {
  pointsToRedeem: number;
  discountYer: number;
  maxAllowedPoints: number;
} {
  const available = Math.max(0, Math.floor(params.availablePoints || 0));
  const requested = Math.max(0, Math.floor(params.requestedPoints || 0));
  const subtotal = Math.max(0, Number(params.subtotalAfterCouponYer) || 0);
  const maxDiscountYer = Math.floor(subtotal * MAX_LOYALTY_REDEEM_RATIO);
  const maxAllowedPoints = Math.min(
    available,
    Math.floor(maxDiscountYer / LOYALTY_POINT_VALUE_YER)
  );
  const pointsToRedeem = Math.min(requested, maxAllowedPoints);
  return {
    pointsToRedeem,
    discountYer: pointsToRedeem * LOYALTY_POINT_VALUE_YER,
    maxAllowedPoints,
  };
}

export function normalizeArabicSearchText(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const YEMENI_SYNONYM_GROUPS: string[][] = [
  ['عسل', 'سدر', 'دوعني', 'صافي', 'مناحل', 'جبلي'],
  ['قهوه', 'بن', 'موكا', 'قشر', 'حراز', 'خوباني'],
  ['جوال', 'هاتف', 'موبايل', 'تلفون', 'شاحن', 'سماعه'],
  ['ملابس', 'ثوب', 'فوطه', 'عسيف', 'شميز', 'جنبيه'],
  ['طاقه', 'شمسي', 'بطاريه', 'انفرتر', 'الواح', 'منظومه'],
  ['خضار', 'فواكه', 'تمور', 'مقاضي', 'سوبرماركت', 'بقاله'],
  ['عطر', 'بخور', 'عود', 'دهن', 'مخلط', 'مسك'],
];

export function expandArabicQueryTokens(query: string): string[] {
  const normalized = normalizeArabicSearchText(query);
  if (!normalized) return [];
  const baseTokens = normalized.split(' ').filter((t) => t.length >= 2);
  const expanded = new Set<string>(baseTokens);
  for (const token of baseTokens) {
    for (const group of YEMENI_SYNONYM_GROUPS) {
      if (group.includes(token)) {
        for (const synonym of group) {
          expanded.add(synonym);
        }
      }
    }
  }
  return Array.from(expanded);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const va = Number(a[i]) || 0;
    const vb = Number(b[i]) || 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function rankSmartRecommendations(params: {
  products: RecommendationCandidate[];
  cartProductIds: string[];
  preferredCategories: string[];
  preferredGovernorate?: string;
  limit?: number;
}): RecommendationCandidate[] {
  const cartSet = new Set(params.cartProductIds);
  const catSet = new Set(params.preferredCategories.map((c) => normalizeArabicSearchText(c)));
  const govNorm = params.preferredGovernorate
    ? normalizeArabicSearchText(params.preferredGovernorate)
    : '';
  const limit = Math.max(1, Math.min(20, params.limit ?? 6));

  return params.products
    .filter((p) => p.inStock && !cartSet.has(p.id))
    .map((product) => {
      let score = 0;
      const pCat = normalizeArabicSearchText(product.category);
      const pGov = normalizeArabicSearchText(product.governorate || '');
      if (pCat && catSet.has(pCat)) score += 35;
      if (govNorm && pGov && pGov === govNorm) score += 20;
      score += Math.min(25, Math.max(0, (product.rating ?? 4.2) * 5));
      if (product.price > 0 && product.price <= 25000) score += 6;
      return { product, score };
    })
    .sort((a, b) => b.score - a.score || a.product.price - b.product.price)
    .slice(0, limit)
    .map((entry) => entry.product);
}

export function buildWhatsAppProductShareText(params: {
  title: string;
  priceYer: number;
  storeName?: string;
  governorate?: string;
  couponCode?: string;
  url?: string;
}): string {
  const lines = [
    `*${params.title.trim()}*`,
    `السعر: ${Math.round(params.priceYer).toLocaleString('ar-YE')} ر.ي`,
  ];
  if (params.storeName) lines.push(`المتجر: ${params.storeName}`);
  if (params.governorate) lines.push(`الموقع: ${params.governorate}`);
  if (params.couponCode) {
    lines.push(`كود خصم كنز اليمن: ${normalizeCouponCode(params.couponCode)}`);
  }
  if (params.url) lines.push(params.url);
  return lines.join('\n');
}

export function generateReferralCode(userId?: string | null, displayName?: string | null): string {
  const cleanId = String(userId || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  const suffix = cleanId.slice(-4) || '2026';
  const cleanName = String(displayName || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 3);
  return `KNZ-${cleanName || 'REF'}-${suffix}`;
}

export function buildReferralShareText(params: {
  referralCode: string;
  baseUrl?: string;
  bonusLabel?: string;
}): string {
  const cleanCode = normalizeCouponCode(params.referralCode);
  const url = params.baseUrl ? `${params.baseUrl.replace(/\/+$/, '')}/?ref=${encodeURIComponent(cleanCode)}` : '';
  const lines = [
    'انضم إلى سوق كنز اليمن الموثوق — تسوّق، اطلب توصيل سريع، أو افتح متجرك بأمان الضمان المالي.',
    params.bonusLabel ? params.bonusLabel : `استخدم رمز الدعوة: ${cleanCode}`,
  ];
  if (url) lines.push(url);
  return lines.join('\n');
}
