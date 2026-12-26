import { getOrCreateGuestSessionId } from './engagementClient';

export type StorefrontAnalyticsEventName =
  | 'storefront_visit'
  | 'category_view'
  | 'search_submit'
  | 'product_view'
  | 'add_to_cart'
  | 'cart_open'
  | 'checkout_open'
  | 'checkout_error'
  | 'order_created';

export interface StorefrontAnalyticsProperties {
  storeId?: string;
  productId?: string;
  categoryId?: string;
  searchQuery?: string;
  resultCount?: number;
  qty?: number;
  value?: number;
  reason?: string;
}

const STORAGE_KEY = 'kanz_storefront_analytics_v1';

interface StoredAnalyticsSummary {
  events: Record<string, number>;
  searches: Record<string, number>;
  lastUpdatedAt: string;
}

export function trackStorefrontEvent(
  name: StorefrontAnalyticsEventName,
  properties: StorefrontAnalyticsProperties = {}
): void {
  if (typeof window === 'undefined') return;

  const safeProperties: StorefrontAnalyticsProperties = {};
  if (properties.storeId) safeProperties.storeId = properties.storeId.slice(0, 80);
  if (properties.productId) safeProperties.productId = properties.productId.slice(0, 80);
  if (properties.categoryId) safeProperties.categoryId = properties.categoryId.slice(0, 80);
  if (typeof properties.resultCount === 'number') safeProperties.resultCount = Math.max(0, properties.resultCount);
  if (typeof properties.qty === 'number') safeProperties.qty = Math.max(0, properties.qty);
  if (typeof properties.value === 'number') safeProperties.value = Math.max(0, Math.round(properties.value));
  if (properties.reason) safeProperties.reason = properties.reason.slice(0, 120);
  if (properties.searchQuery) {
    safeProperties.searchQuery = properties.searchQuery.trim().replace(/\s+/g, ' ').slice(0, 80);
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const summary: StoredAnalyticsSummary = raw
      ? JSON.parse(raw)
      : { events: {}, searches: {}, lastUpdatedAt: new Date().toISOString() };
    summary.events[name] = (summary.events[name] || 0) + 1;
    if (name === 'search_submit' && safeProperties.searchQuery) {
      summary.searches[safeProperties.searchQuery] = (summary.searches[safeProperties.searchQuery] || 0) + 1;
    }
    summary.lastUpdatedAt = new Date().toISOString();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(summary));
  } catch {}

  const payload = JSON.stringify({
    name,
    sessionId: getOrCreateGuestSessionId(),
    properties: safeProperties,
    occurredAt: new Date().toISOString(),
  });

  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon('/api/analytics/events', new Blob([payload], { type: 'application/json' }));
    } else {
      void fetch('/api/analytics/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {}
}

export function getLocalStorefrontAnalytics(): StoredAnalyticsSummary {
  if (typeof window === 'undefined') {
    return { events: {}, searches: {}, lastUpdatedAt: '' };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw
      ? JSON.parse(raw)
      : { events: {}, searches: {}, lastUpdatedAt: '' };
  } catch {
    return { events: {}, searches: {}, lastUpdatedAt: '' };
  }
}
