import type { AppSection } from '../components/TopNavbar';
import type {
  PlatformCategory,
  PlatformUser,
  YemenGovernorate,
} from '../types/platform';

export type ClientStateScope =
  | 'core'
  | 'storefront'
  | 'transport'
  | 'haraj'
  | 'real_estate'
  | 'tracking'
  | 'driver'
  | 'merchant'
  | 'craftsman'
  | 'business'
  | 'admin'
  | 'all';

const STATIC_GEO_CACHE_KEY = 'kanz_static_geo_v1';
const BOOTSTRAP_CACHE_PREFIX = 'kanz_boot_cache_v1_';

export function normalizeGovernorateRecords(
  records: YemenGovernorate[]
): YemenGovernorate[] {
  const unique = new Map<string, YemenGovernorate>();
  for (const record of records || []) {
    const key = String(record.id || record.code || record.name || '').trim();
    if (!key) continue;
    const existing = unique.get(key);
    unique.set(key, {
      ...existing,
      ...record,
      districts: Array.from(
        new Set([...(existing?.districts || []), ...(record.districts || [])])
      ),
    });
  }
  return Array.from(unique.values());
}

export function resolveScopesForUiView(
  uiSection: AppSection,
  easyMode: boolean
): ClientStateScope[] {
  if (easyMode) {
    return ['core', 'storefront', 'tracking', 'haraj', 'transport'];
  }
  switch (uiSection) {
    case 'storefront':
      return ['core', 'storefront'];
    case 'transport':
      return ['core', 'transport'];
    case 'haraj':
      return ['core', 'haraj'];
    case 'real_estate':
      return ['core', 'real_estate'];
    case 'tracking':
      return ['core', 'tracking'];
    case 'driver':
      return ['core', 'tracking', 'transport', 'driver'];
    case 'merchant':
      return ['core', 'storefront', 'tracking', 'merchant'];
    case 'craftsman':
      return ['core', 'storefront', 'tracking', 'craftsman'];
    case 'business':
      return ['core', 'storefront', 'merchant', 'business'];
    case 'admin':
      return ['all'];
    default:
      return ['core', 'storefront'];
  }
}

export function buildScopedStateQuery(params: {
  scopes: ClientStateScope[];
  lite: boolean;
  omitStatic: boolean;
  sinceRevision?: number | null;
}): string {
  const qs = new URLSearchParams();
  if (!params.scopes.includes('all')) {
    const unique = Array.from(new Set<ClientStateScope>(['core', ...params.scopes]));
    qs.set('sections', unique.join(','));
  }
  if (params.lite) {
    qs.set('lite', '1');
  }
  if (params.omitStatic) {
    qs.set('omitStatic', '1');
  }
  if (
    typeof params.sinceRevision === 'number' &&
    Number.isFinite(params.sinceRevision)
  ) {
    qs.set('sinceRevision', String(params.sinceRevision));
  }
  const encoded = qs.toString();
  return encoded ? `/api/state?${encoded}` : '/api/state';
}

export function readCachedStaticGeo(): {
  governorates?: YemenGovernorate[];
  categories?: PlatformCategory[];
} | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STATIC_GEO_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (
      Array.isArray(parsed.governorates) &&
      parsed.governorates.length > 0
    ) {
      return {
        ...parsed,
        governorates: normalizeGovernorateRecords(parsed.governorates),
      };
    }
  } catch {
    // ignore corrupted cache
  }
  return null;
}

export function writeCachedStaticGeo(payload: {
  governorates?: YemenGovernorate[];
  categories?: PlatformCategory[];
}): void {
  if (typeof window === 'undefined') return;
  try {
    if (!payload.governorates || payload.governorates.length === 0) return;
    window.localStorage.setItem(
      STATIC_GEO_CACHE_KEY,
      JSON.stringify({
        governorates: normalizeGovernorateRecords(payload.governorates),
        categories: payload.categories,
        savedAt: Date.now(),
      })
    );
  } catch {
    // ignore storage quota
  }
}

export function readCachedUserBootstrap<T = Record<string, unknown>>(
  userId: string
): T | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = window.localStorage.getItem(`${BOOTSTRAP_CACHE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    // Expire stale local snapshot after 12 hours (still validated immediately against server)
    if (
      typeof parsed.savedAt === 'number' &&
      Date.now() - parsed.savedAt > 12 * 3600_000
    ) {
      return null;
    }
    return parsed.data as T;
  } catch {
    return null;
  }
}

export function writeCachedUserBootstrap(
  userId: string,
  data: Record<string, unknown>
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const compact = {
      savedAt: Date.now(),
      data: {
        revision: data.revision,
        config: data.config,
        categories: data.categories,
        stores: Array.isArray(data.stores) ? data.stores.slice(0, 60) : [],
        products: Array.isArray(data.products) ? data.products.slice(0, 100) : [],
        publishedOffers: Array.isArray(data.publishedOffers)
          ? data.publishedOffers.slice(0, 30)
          : [],
        orders: Array.isArray(data.orders) ? data.orders.slice(0, 30) : [],
        favoriteStores: data.favoriteStores,
        storeMemberships: data.storeMemberships,
      },
    };
    const serialized = JSON.stringify(compact);
    if (serialized.length <= 350_000) {
      window.localStorage.setItem(
        `${BOOTSTRAP_CACHE_PREFIX}${userId}`,
        serialized
      );
    }
  } catch {
    // ignore quota errors
  }
}

export function clearCachedUserBootstrap(userId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (userId) {
      window.localStorage.removeItem(`${BOOTSTRAP_CACHE_PREFIX}${userId}`);
    }
  } catch {
    // ignore
  }
}

export function mergeScopedPlatformState<T extends Record<string, any>>(
  prev: T,
  incoming: Record<string, any>,
  scopes: ClientStateScope[],
  preserveRef: <V>(prevVal: V, nextVal: V) => V
): T {
  const fullMode = scopes.includes('all') || !incoming.scoped;
  const scopeSet = new Set<ClientStateScope>(scopes);
  const has = (s: ClientStateScope) => fullMode || scopeSet.has(s);

  const includeStorefront =
    has('storefront') || has('merchant') || has('craftsman') || has('business');
  const includeTracking =
    has('tracking') || has('driver') || has('merchant') || has('craftsman');
  const includeTransport = has('transport') || has('driver');
  const includeHaraj = has('haraj');
  const includeRealEstate = has('real_estate');
  const includeBarcode = fullMode || has('merchant') || has('business');
  const includeTransactions =
    fullMode || has('driver') || has('merchant') || has('craftsman') || has('business');
  const includeDocs = fullMode || has('merchant') || has('business');

  return {
    ...prev,
    users: Array.isArray(incoming.users) ? incoming.users : prev.users,
    categories: Array.isArray(incoming.categories)
      ? preserveRef(prev.categories, incoming.categories)
      : prev.categories,
    stores: includeStorefront || includeTracking
      ? preserveRef(prev.stores, incoming.stores || prev.stores)
      : prev.stores,
    products: includeStorefront
      ? preserveRef(prev.products, incoming.products || prev.products)
      : prev.products,
    publishedOffers: includeStorefront
      ? incoming.publishedOffers || []
      : prev.publishedOffers,
    reviews:
      includeStorefront || fullMode
        ? Array.isArray(incoming.reviews)
          ? incoming.reviews
          : prev.reviews || []
        : prev.reviews || [],
    storageRequests:
      fullMode || has('merchant') || has('business')
        ? Array.isArray(incoming.storageRequests)
          ? incoming.storageRequests
          : prev.storageRequests || []
        : prev.storageRequests || [],
    storeMemberships: Array.isArray(incoming.storeMemberships)
      ? incoming.storeMemberships
      : prev.storeMemberships,
    barcodeCatalog: includeBarcode
      ? incoming.barcodeCatalog || prev.barcodeCatalog
      : prev.barcodeCatalog,
    orders: includeTracking ? incoming.orders || [] : prev.orders,
    craftQuotes: includeStorefront
      ? incoming.craftQuotes || []
      : prev.craftQuotes,
    favoriteStores: includeStorefront
      ? incoming.favoriteStores || []
      : prev.favoriteStores,
    transactions: includeTransactions
      ? incoming.transactions || []
      : prev.transactions,
    chatMessages: includeTracking
      ? incoming.chatMessages || []
      : prev.chatMessages,
    auditLogs: fullMode ? incoming.auditLogs || [] : prev.auditLogs,
    platformDocuments: includeDocs
      ? incoming.platformDocuments || []
      : prev.platformDocuments,
    directTransportRequests: includeTransport
      ? incoming.directTransportRequests || []
      : prev.directTransportRequests,
    transportBids: includeTransport
      ? incoming.transportBids || []
      : prev.transportBids,
    harajListings: includeHaraj
      ? incoming.harajListings || []
      : prev.harajListings,
    harajMessages: includeHaraj
      ? incoming.harajMessages || []
      : prev.harajMessages,
    harajReports:
      includeHaraj || fullMode
        ? incoming.harajReports || []
        : prev.harajReports,
    contentReports: Array.isArray(incoming.contentReports)
      ? incoming.contentReports
      : prev.contentReports || [],
    realEstateAds: includeRealEstate
      ? incoming.realEstateAds || []
      : prev.realEstateAds,
    driverWallet:
      incoming.driverWallet !== undefined
        ? incoming.driverWallet
        : prev.driverWallet,
    driverWallets: fullMode ? incoming.driverWallets : prev.driverWallets,
    customerTrustScore:
      incoming.customerTrustScore !== undefined
        ? incoming.customerTrustScore
        : prev.customerTrustScore,
    customerTrustScores: fullMode
      ? incoming.customerTrustScores
      : prev.customerTrustScores,
    notifications: Array.isArray(incoming.notifications)
      ? incoming.notifications
      : prev.notifications,
    notificationPreferences:
      incoming.notificationPreferences || prev.notificationPreferences,
    config: incoming.config
      ? preserveRef(prev.config, incoming.config)
      : prev.config,
    governorates: Array.isArray(incoming.governorates)
      ? preserveRef(
          prev.governorates,
          normalizeGovernorateRecords(incoming.governorates)
        )
      : prev.governorates,
  };
}

export function detectLowBandwidthConnection(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as unknown as {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  return conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g';
}

export function canUserAccessAdminScope(user: PlatformUser | null): boolean {
  return Boolean(user && (user.role === 'admin' || user.role === 'staff'));
}
