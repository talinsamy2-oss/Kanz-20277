/**
 * Pure Engagement, Guest Mode, Missions, Streaks, Flash Deals, Price Alerts & Funnel Engine.
 * Decoupled from DOM/React/DB so every rule is deterministically unit-testable via `node:test`.
 */

export type GuestAllowedSection = 'storefront' | 'haraj' | 'real_estate' | 'healthcare' | 'jobs';

export type ProtectedActionKind =
  | 'checkout'
  | 'favorite'
  | 'follow'
  | 'save_search'
  | 'message_seller'
  | 'post_haraj'
  | 'post_real_estate'
  | 'request_transport'
  | 'claim_mission'
  | 'like_story'
  | 'submit_review';

export interface PendingGuestAction {
  kind: ProtectedActionKind;
  labelAr: string;
  section?: GuestAllowedSection;
  entityType?: 'product' | 'store' | 'haraj' | 'real_estate' | 'story';
  entityId?: string;
  payload?: Record<string, unknown>;
}

const GUEST_SECTIONS = new Set<string>(['storefront', 'haraj', 'real_estate', 'healthcare', 'jobs']);

export function isSectionAllowedForGuest(section: string): section is GuestAllowedSection {
  return GUEST_SECTIONS.has(section);
}

export function getProtectedActionPromptAr(kind: ProtectedActionKind): string {
  switch (kind) {
    case 'checkout':
      return 'سجّل دخولك أو أنشئ حساباً سريعاً لإتمام الطلب وتفعيل الضمان المالي.';
    case 'favorite':
      return 'سجّل دخولك لحفظ هذا العنصر في مفضلتك وتلقي تنبيهات هبوط السعر.';
    case 'follow':
      return 'سجّل دخولك لمتابعة هذا المتجر ومشاهدة أحدث عروضه وقصصه فور نشرها.';
    case 'save_search':
      return 'سجّل دخولك لحفظ هذا البحث وتفعيل إشعارات العروض المطابقة الجديدة.';
    case 'message_seller':
      return 'سجّل دخولك لبدء المحادثة والتفاوض المباشر مع البائع.';
    case 'post_haraj':
      return 'سجّل دخولك لنشر إعلانك في سوق الحراج والوصول لآلاف المشترين.';
    case 'post_real_estate':
      return 'سجّل دخولك لإضافة إعلان عقاري جديد مع توثيق التفاصيل.';
    case 'request_transport':
      return 'سجّل دخولك لحجز سائق أو طلب نقل مباشر وتلقي عروض الأسعار.';
    case 'claim_mission':
      return 'سجّل دخولك لاستكمال المهام اليومية وجمع نقاط الولاء والشارات.';
    case 'like_story':
      return 'سجّل دخولك للتفاعل مع القصص والمقاطع وحفظ العروض المميزة.';
    case 'submit_review':
      return 'سجّل دخولك لمشاركة تقييمك وتجربتك مع المتسوقين.';
  }
}

export function resolvePeriodKey(cadence: 'daily' | 'weekly', now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = String(now.getUTCDate()).padStart(2, '0');
  if (cadence === 'daily') {
    return `${year}-${month}-${day}`;
  }
  const jan1 = new Date(Date.UTC(year, 0, 1));
  const diffDays = Math.floor((now.getTime() - jan1.getTime()) / 86_400_000);
  const week = String(Math.floor((diffDays + jan1.getUTCDay()) / 7) + 1).padStart(2, '0');
  return `${year}-W${week}`;
}

export function computeNextStreak(params: {
  lastCheckInDate: string | null | undefined;
  currentStreak: number;
  longestStreak: number;
  todayKey: string;
}): {
  currentStreak: number;
  longestStreak: number;
  checkedInToday: boolean;
  isNewCheckIn: boolean;
} {
  const { lastCheckInDate, currentStreak, longestStreak, todayKey } = params;
  if (lastCheckInDate === todayKey) {
    return {
      currentStreak: Math.max(1, currentStreak),
      longestStreak: Math.max(longestStreak, currentStreak, 1),
      checkedInToday: true,
      isNewCheckIn: false,
    };
  }
  let nextStreak = 1;
  if (lastCheckInDate) {
    const prev = Date.parse(`${lastCheckInDate}T00:00:00Z`);
    const today = Date.parse(`${todayKey}T00:00:00Z`);
    if (Number.isFinite(prev) && Number.isFinite(today)) {
      const diffDays = Math.round((today - prev) / 86_400_000);
      if (diffDays === 1) {
        nextStreak = Math.max(1, currentStreak) + 1;
      }
    }
  }
  return {
    currentStreak: nextStreak,
    longestStreak: Math.max(longestStreak, nextStreak),
    checkedInToday: true,
    isNewCheckIn: true,
  };
}

export interface MissionBadgeDefinition {
  code: string;
  labelAr: string;
  descriptionAr: string;
}

export const BADGE_CATALOG: Record<string, MissionBadgeDefinition> = {
  explorer: {
    code: 'explorer',
    labelAr: 'مستكشف كنز',
    descriptionAr: 'تصفح القصص والعروض يومياً',
  },
  streak_3: {
    code: 'streak_3',
    labelAr: 'مثابر 3 أيام',
    descriptionAr: 'حضر 3 أيام متتالية في السوق',
  },
  streak_7: {
    code: 'streak_7',
    labelAr: 'نجم الأسبوع',
    descriptionAr: 'سلسلة حضور لمدة 7 أيام متتالية',
  },
  curator: {
    code: 'curator',
    labelAr: 'ذوّاق العروض',
    descriptionAr: 'حفظ 3 عناصر في المفضلة',
  },
  follower: {
    code: 'follower',
    labelAr: 'متابع نشط',
    descriptionAr: 'متابعة متاجر وتجار موثوقين',
  },
  champion: {
    code: 'champion',
    labelAr: 'بطل المهام',
    descriptionAr: 'إكمال 5 مهام تفاعلية بنجاح',
  },
};

export function resolveEarnedBadges(params: {
  existingBadges: string[];
  currentStreak: number;
  totalMissionsCompleted: number;
  favoritesCount: number;
  followsCount: number;
}): string[] {
  const set = new Set<string>(params.existingBadges || []);
  if (params.currentStreak >= 1) set.add('explorer');
  if (params.currentStreak >= 3) set.add('streak_3');
  if (params.currentStreak >= 7) set.add('streak_7');
  if (params.favoritesCount >= 3) set.add('curator');
  if (params.followsCount >= 1) set.add('follower');
  if (params.totalMissionsCompleted >= 5) set.add('champion');
  return Array.from(set);
}

export function evaluateFlashDealCountdown(
  endsAtIso: string,
  allocatedQty: number,
  claimedQty: number,
  nowMs: number = Date.now()
): {
  expired: boolean;
  remainingMs: number;
  hours: string;
  minutes: string;
  seconds: string;
  remainingQty: number;
  percentClaimed: number;
} {
  const endMs = Date.parse(endsAtIso);
  const remainingMs = Number.isFinite(endMs) ? Math.max(0, endMs - nowMs) : 0;
  const expired = remainingMs <= 0 || claimedQty >= Math.max(1, allocatedQty);
  const totalSec = Math.floor(remainingMs / 1000);
  const hours = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSec % 60).padStart(2, '0');
  const safeAllocated = Math.max(1, allocatedQty);
  const remainingQty = Math.max(0, safeAllocated - Math.max(0, claimedQty));
  const percentClaimed = Math.min(100, Math.round((Math.max(0, claimedQty) / safeAllocated) * 100));

  return {
    expired,
    remainingMs,
    hours,
    minutes,
    seconds,
    remainingQty,
    percentClaimed,
  };
}

export function detectPriceDrop(
  savedPrice: number | null | undefined,
  newPrice: number,
  lastNotifiedPrice?: number | null
): { dropped: boolean; dropAmount: number; dropPercent: number } {
  const baseline =
    typeof lastNotifiedPrice === 'number' && lastNotifiedPrice > 0
      ? lastNotifiedPrice
      : typeof savedPrice === 'number' && savedPrice > 0
        ? savedPrice
        : 0;
  if (baseline <= 0 || !Number.isFinite(newPrice) || newPrice <= 0 || newPrice >= baseline) {
    return { dropped: false, dropAmount: 0, dropPercent: 0 };
  }
  const dropAmount = Math.round((baseline - newPrice) * 100) / 100;
  const dropPercent = Math.round((dropAmount / baseline) * 100);
  if (dropPercent < 2 && dropAmount < 50) {
    return { dropped: false, dropAmount: 0, dropPercent: 0 };
  }
  return { dropped: true, dropAmount, dropPercent };
}

export interface FunnelStep {
  key: string;
  labelAr: string;
  count: number;
  conversionFromPrevPercent: number;
}

export function buildEngagementFunnel(eventCounts: Record<string, number>): FunnelStep[] {
  const stages: Array<{ key: string; labelAr: string; count: number }> = [
    {
      key: 'visit',
      labelAr: 'زيارات السوق (ضيف + عضو)',
      count: (eventCounts.storefront_visit || 0) + (eventCounts.guest_visit || 0),
    },
    {
      key: 'discover',
      labelAr: 'مشاهدات المنتجات والقصص',
      count:
        (eventCounts.product_view || 0) +
        (eventCounts.story_view || 0) +
        (eventCounts.flash_deal_click || 0),
    },
    {
      key: 'engage',
      labelAr: 'تفاعل (مفضلة / متابعة / سلة)',
      count:
        (eventCounts.add_to_cart || 0) +
        (eventCounts.favorite_add || 0) +
        (eventCounts.follow_store || 0) +
        (eventCounts.mission_claim || 0),
    },
    {
      key: 'checkout_or_signup',
      labelAr: 'فتح السلة أو تحويل الضيف',
      count: (eventCounts.checkout_open || 0) + (eventCounts.guest_converted || 0),
    },
    {
      key: 'order_created',
      labelAr: 'طلبات مؤكدة',
      count: eventCounts.order_created || 0,
    },
  ];

  return stages.map((stage, idx) => {
    if (idx === 0) {
      return { ...stage, conversionFromPrevPercent: stage.count > 0 ? 100 : 0 };
    }
    const prev = stages[idx - 1].count;
    const rate = prev > 0 ? Math.min(100, Math.round((stage.count / prev) * 100)) : 0;
    return { ...stage, conversionFromPrevPercent: rate };
  });
}

export interface EngagementFunnelEvent {
  name: string;
  sessionId?: string | null;
  userId?: string | null;
}

export function buildEngagementSessionFunnel(events: EngagementFunnelEvent[]): FunnelStep[] {
  const stages: Array<{ key: string; labelAr: string; eventNames: string[]; sessions: Set<string> }> = [
    {
      key: 'visit',
      labelAr: 'زيارات السوق (ضيف + عضو)',
      eventNames: ['storefront_visit', 'guest_visit'],
      sessions: new Set(),
    },
    {
      key: 'discover',
      labelAr: 'مشاهدات المنتجات والقصص',
      eventNames: ['product_view', 'story_view', 'flash_deal_click'],
      sessions: new Set(),
    },
    {
      key: 'engage',
      labelAr: 'تفاعل (مفضلة / متابعة / سلة)',
      eventNames: ['add_to_cart', 'favorite_add', 'follow_store', 'mission_claim'],
      sessions: new Set(),
    },
    {
      key: 'checkout_or_signup',
      labelAr: 'فتح السلة أو تحويل الضيف',
      eventNames: ['checkout_open', 'guest_converted'],
      sessions: new Set(),
    },
    {
      key: 'order_created',
      labelAr: 'طلبات مؤكدة',
      eventNames: ['order_created'],
      sessions: new Set(),
    },
  ];

  for (const event of events) {
    const sessionKey = event.sessionId
      ? `session:${event.sessionId}`
      : event.userId
        ? `user:${event.userId}`
        : null;
    if (!sessionKey) continue;
    for (const stage of stages) {
      if (stage.eventNames.includes(event.name)) stage.sessions.add(sessionKey);
    }
  }

  return stages.map((stage, index) => {
    const count = stage.sessions.size;
    if (index === 0) return { key: stage.key, labelAr: stage.labelAr, count, conversionFromPrevPercent: count > 0 ? 100 : 0 };
    const previousCount = stages[index - 1].sessions.size;
    return {
      key: stage.key,
      labelAr: stage.labelAr,
      count,
      conversionFromPrevPercent: previousCount > 0
        ? Math.min(100, Math.round((count / previousCount) * 100))
        : 0,
    };
  });
}

export function scorePersonalizedProduct(params: {
  product: {
    id: string;
    storeId: string;
    category: string;
    price: number;
    inStock?: boolean;
  };
  followedStoreIds: Set<string>;
  recentCategories: Map<string, number>;
  recentProductIds: Set<string>;
  favoriteProductIds: Set<string>;
  flashDealProductIds: Set<string>;
  reviewCount: number;
}): number {
  const {
    product,
    followedStoreIds,
    recentCategories,
    recentProductIds,
    favoriteProductIds,
    flashDealProductIds,
    reviewCount,
  } = params;

  let score = product.inStock === false ? -50 : 10;
  if (followedStoreIds.has(product.storeId)) score += 35;
  if (favoriteProductIds.has(product.id)) score += 18;
  if (flashDealProductIds.has(product.id)) score += 28;
  const catHits = recentCategories.get(product.category) || 0;
  score += Math.min(30, catHits * 10);
  if (recentProductIds.has(product.id)) score += 6;
  score += Math.min(15, reviewCount * 2);
  return score;
}

export function generateGuestSessionId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `guest-${ts}-${rand}`;
}
