import { generateGuestSessionId } from './engagementEngine';

const GUEST_SESSION_KEY = 'kanz_guest_session_id_v1';

export function getOrCreateGuestSessionId(): string {
  if (typeof window === 'undefined') return 'guest-ssr';
  try {
    const existing = window.localStorage.getItem(GUEST_SESSION_KEY);
    if (existing && existing.startsWith('guest-')) return existing;
    const created = generateGuestSessionId();
    window.localStorage.setItem(GUEST_SESSION_KEY, created);
    return created;
  } catch {
    return generateGuestSessionId();
  }
}

export interface EngagementStoryItem {
  id: string;
  authorUserId: string;
  storeId: string | null;
  authorName: string;
  authorAvatar: string | null;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  caption: string;
  ctaLabel: string | null;
  linkedEntityType: 'product' | 'store' | 'haraj' | 'real_estate' | 'flash_deal' | null;
  linkedEntityId: string | null;
  viewsCount: number;
  likesCount: number;
  likedByMe?: boolean;
  viewedByMe?: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface FlashDealItem {
  id: string;
  storeId: string;
  storeName: string;
  productId: string;
  title: string;
  image: string;
  originalPrice: number;
  dealPrice: number;
  allocatedQty: number;
  claimedQty: number;
  startsAt: string;
  endsAt: string;
  active: boolean;
}

export interface RecentlyViewedItem {
  id: string;
  entityType: 'product' | 'store' | 'haraj' | 'real_estate';
  entityId: string;
  title: string;
  image: string | null;
  price: number | null;
  category: string | null;
  viewedAt: string;
}

export interface EngagementFeedResponse {
  ok: boolean;
  stories: EngagementStoryItem[];
  flashDeals: FlashDealItem[];
  recentlyViewed: RecentlyViewedItem[];
  recommendedProductIds: string[];
  followedProductIds: string[];
  summary: {
    favoritesCount: number;
    followsCount: number;
    savedSearchesCount: number;
  };
}

export function trackEngagementEvent(
  name: string,
  properties?: Record<string, string | number | undefined>,
  token?: string | null
): void {
  if (typeof window === 'undefined') return;
  const sessionId = getOrCreateGuestSessionId();
  const payload = JSON.stringify({
    name,
    sessionId,
    occurredAt: new Date().toISOString(),
    properties: properties || {},
  });
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  void fetch('/api/engagement/events', {
    method: 'POST',
    headers,
    body: payload,
    credentials: 'include',
    keepalive: true,
  }).catch(() => {});
}
