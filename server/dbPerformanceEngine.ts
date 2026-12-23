import fs from 'fs';
import { promisify } from 'util';
import zlib from 'zlib';
import type { Request, Response } from 'express';
import type {
  HarajListing,
  ProductItem,
  RealEstateAd,
  StoreVendor,
} from '../src/types/platform';

const gzipAsync = promisify(zlib.gzip);
const brotliCompressAsync = promisify(zlib.brotliCompress);

export async function compressBufferAsync(
  rawBuf: Buffer,
  encoding: 'br' | 'gzip'
): Promise<Buffer> {
  if (encoding === 'br') {
    return brotliCompressAsync(rawBuf, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
    });
  }
  return gzipAsync(rawBuf, { level: 6 });
}

export type ApiStateSectionScope =
  | 'core'
  | 'storefront'
  | 'transport'
  | 'haraj'
  | 'real_estate'
  | 'healthcare'
  | 'jobs'
  | 'medical'
  | 'tracking'
  | 'driver'
  | 'merchant'
  | 'craftsman'
  | 'business'
  | 'admin'
  | 'all';

const VALID_SCOPES = new Set<ApiStateSectionScope>([
  'core',
  'storefront',
  'transport',
  'haraj',
  'real_estate',
  'healthcare',
  'jobs',
  'medical',
  'tracking',
  'driver',
  'merchant',
  'craftsman',
  'business',
  'admin',
  'all',
]);

export function parseRequestedSections(
  raw: unknown
): Set<ApiStateSectionScope> | null {
  if (typeof raw !== 'string' || !raw.trim()) {
    return null;
  }
  const tokens = raw
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter((t): t is ApiStateSectionScope =>
      VALID_SCOPES.has(t as ApiStateSectionScope)
    );
  if (tokens.length === 0) return null;
  if (tokens.includes('all') || tokens.includes('admin')) {
    return new Set<ApiStateSectionScope>(['all']);
  }
  const set = new Set<ApiStateSectionScope>(tokens);
  set.add('core');
  return set;
}

export function resolveSectionsForUiRoute(
  uiSection: string
): ApiStateSectionScope[] {
  switch (uiSection) {
    case 'easy_mode':
      return ['core', 'storefront', 'tracking', 'haraj', 'transport'];
    case 'storefront':
      return ['core', 'storefront'];
    case 'transport':
      return ['core', 'transport'];
    case 'haraj':
      return ['core', 'haraj'];
    case 'real_estate':
      return ['core', 'real_estate'];
    case 'healthcare':
      return ['core', 'healthcare', 'medical'];
    case 'jobs':
      return ['core', 'jobs'];
    case 'medical':
      return ['core', 'medical'];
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
      return ['core'];
  }
}

function truncateLiteText(value: string | undefined, maxLen = 160): string {
  if (!value) return '';
  if (value.length <= maxLen) return value;
  return `${value.slice(0, maxLen).trimEnd()}…`;
}

function stripDataUrlIfHuge(value: string | undefined, maxLen = 4096): string | undefined {
  if (!value) return value;
  if (value.startsWith('data:') && value.length > maxLen) {
    return undefined;
  }
  return value;
}

export function applyLiteProductProjection(product: ProductItem): ProductItem {
  return {
    ...product,
    description: truncateLiteText(product.description, 140),
    image: stripDataUrlIfHuge(product.image) || '',
    videoUrl: undefined,
  };
}

export function applyLiteStoreProjection(store: StoreVendor): StoreVendor {
  return {
    ...store,
    description: truncateLiteText(store.description, 140),
    image: stripDataUrlIfHuge(store.image) || '',
    coverImage: stripDataUrlIfHuge(store.coverImage),
  };
}

export function applyLiteHarajProjection(listing: HarajListing): HarajListing {
  return {
    ...listing,
    description: truncateLiteText(listing.description, 140),
    images:
      Array.isArray(listing.images) && listing.images.length > 0
        ? listing.images.slice(0, 1)
        : listing.images,
  };
}

export function applyLiteRealEstateProjection(ad: RealEstateAd): RealEstateAd {
  return {
    ...ad,
    description: truncateLiteText(ad.description, 150),
    images:
      Array.isArray(ad.images) && ad.images.length > 0
        ? ad.images.slice(0, 1)
        : ad.images,
    videoUrl: undefined,
  };
}

export interface ScopedStatePayloadInput {
  revision: number;
  scopes: Set<ApiStateSectionScope> | null;
  lite: boolean;
  omitStatic: boolean;
  data: {
    users: any[];
    categories: any[];
    stores: StoreVendor[];
    products: ProductItem[];
    publishedOffers: any[];
    reviews?: any[];
    storageRequests?: any[];
    storeMemberships: any[];
    barcodeCatalog: any[];
    orders: any[];
    craftQuotes: any[];
    favoriteStores: any[];
    transactions: any[];
    chatMessages: any[];
    auditLogs: any[];
    platformDocuments: any[];
    directTransportRequests: any[];
    transportBids: any[];
    harajListings: HarajListing[];
    harajMessages: any[];
    harajReports: any[];
    contentReports?: any[];
    realEstateAds: RealEstateAd[];
    driverWallet?: any;
    driverWallets?: any[];
    customerTrustScore?: any;
    customerTrustScores?: any[];
    notifications: any[];
    notificationPreferences?: any;
    config: any;
    governorates: any[];
  };
}

export function buildScopedStateResponse(input: ScopedStatePayloadInput): Record<string, unknown> {
  const { scopes, lite, omitStatic, data, revision } = input;
  const fullMode = !scopes || scopes.has('all');
  const has = (scope: ApiStateSectionScope) =>
    fullMode || (scopes ? scopes.has(scope) : false);

  const includeStorefront = has('storefront') || has('merchant') || has('craftsman') || has('business');
  const includeTracking = has('tracking') || has('driver') || has('merchant') || has('craftsman');
  const includeTransport = has('transport') || has('driver');
  const includeHaraj = has('haraj');
  const includeRealEstate = has('real_estate');
  const includeBarcode = fullMode || has('merchant') || has('business');

  const storesList = includeStorefront || includeTracking
    ? lite
      ? data.stores.map(applyLiteStoreProjection)
      : data.stores
    : [];
  const productsList = includeStorefront
    ? lite
      ? data.products.map(applyLiteProductProjection)
      : data.products
    : [];
  const harajList = includeHaraj
    ? lite
      ? data.harajListings.map(applyLiteHarajProjection)
      : data.harajListings
    : [];
  const realEstateList = includeRealEstate
    ? lite
      ? data.realEstateAds.map(applyLiteRealEstateProjection)
      : data.realEstateAds
    : [];

  return {
    revision,
    scoped: !fullMode,
    loadedScopes: fullMode ? ['all'] : Array.from(scopes || []),
    lite,
    omitStatic,
    users: data.users,
    categories: omitStatic ? undefined : data.categories,
    stores: storesList,
    products: productsList,
    publishedOffers: includeStorefront ? data.publishedOffers : [],
    reviews: includeStorefront || fullMode ? data.reviews || [] : [],
    storageRequests:
      fullMode || has('merchant') || has('business')
        ? data.storageRequests || []
        : [],
    storeMemberships: data.storeMemberships,
    barcodeCatalog: includeBarcode ? data.barcodeCatalog : [],
    orders: includeTracking ? data.orders : [],
    craftQuotes: includeStorefront ? data.craftQuotes : [],
    favoriteStores: includeStorefront ? data.favoriteStores : [],
    transactions: fullMode || has('driver') || has('merchant') || has('craftsman') || has('business')
      ? data.transactions
      : [],
    chatMessages: includeTracking ? data.chatMessages : [],
    auditLogs: fullMode ? data.auditLogs : [],
    platformDocuments: fullMode || has('merchant') || has('business')
      ? data.platformDocuments
      : [],
    directTransportRequests: includeTransport ? data.directTransportRequests : [],
    transportBids: includeTransport ? data.transportBids : [],
    harajListings: harajList,
    harajMessages: includeHaraj ? data.harajMessages : [],
    harajReports: includeHaraj || fullMode ? data.harajReports : [],
    contentReports: data.contentReports || [],
    realEstateAds: realEstateList,
    driverWallet: data.driverWallet,
    driverWallets: fullMode ? data.driverWallets : undefined,
    customerTrustScore: data.customerTrustScore,
    customerTrustScores: fullMode ? data.customerTrustScores : undefined,
    notifications: data.notifications,
    notificationPreferences: data.notificationPreferences,
    config: data.config,
    governorates: omitStatic ? undefined : data.governorates,
  };
}

interface CachedPayloadEntry {
  revision: number;
  etag: string;
  rawBuffer: Buffer;
  gzipBuffer: Buffer;
  brBuffer?: Buffer;
  rawBytes: number;
  gzipBytes: number;
}

export class RevisionPayloadCache {
  private entries = new Map<string, CachedPayloadEntry>();
  private lastRevision = -1;
  private maxEntries: number;
  private maxTotalBytes: number;
  private totalBytes = 0;

  public stats = {
    hits: 0,
    misses: 0,
    notModifiedHits: 0,
    bytesSavedCompression: 0,
    bytesSavedNotModified: 0,
    evictions: 0,
  };

  constructor(maxEntries = 180, maxTotalBytes = 64 * 1024 * 1024) {
    this.maxEntries = maxEntries;
    this.maxTotalBytes = maxTotalBytes;
  }

  private entryFootprint(entry: CachedPayloadEntry): number {
    return entry.rawBytes + entry.gzipBytes + (entry.brBuffer?.length || 0);
  }

  public addBrBytes(bytes: number): void {
    this.totalBytes += bytes;
    this.evictToBudget(0);
  }

  private evictToBudget(incomingBytes: number): void {
    while (
      this.entries.size > 0 &&
      (this.entries.size >= this.maxEntries ||
        this.totalBytes + incomingBytes > this.maxTotalBytes)
    ) {
      const oldestKey = this.entries.keys().next().value;
      if (!oldestKey) break;
      const removed = this.entries.get(oldestKey);
      if (removed) {
        this.totalBytes = Math.max(0, this.totalBytes - this.entryFootprint(removed));
      }
      this.entries.delete(oldestKey);
      this.stats.evictions += 1;
    }
  }

  public syncRevision(revision: number): void {
    if (revision !== this.lastRevision) {
      this.entries.clear();
      this.totalBytes = 0;
      this.lastRevision = revision;
    }
  }

  public getOrCompute(
    cacheKey: string,
    revision: number,
    computePayload: () => unknown
  ): CachedPayloadEntry {
    this.syncRevision(revision);
    const existing = this.entries.get(cacheKey);
    if (existing && existing.revision === revision) {
      this.stats.hits += 1;
      // Refresh insertion order (LRU)
      this.entries.delete(cacheKey);
      this.entries.set(cacheKey, existing);
      return existing;
    }

    this.stats.misses += 1;
    const payload = computePayload();
    const rawBuffer = Buffer.from(JSON.stringify(payload), 'utf-8');
    const gzipBuffer =
      rawBuffer.length >= 512
        ? zlib.gzipSync(rawBuffer, { level: 6 })
        : rawBuffer;
    const etag = `W/"rev-${revision}-${cacheKey.slice(0, 24)}-${rawBuffer.length}"`;

    const entry: CachedPayloadEntry = {
      revision,
      etag,
      rawBuffer,
      gzipBuffer,
      rawBytes: rawBuffer.length,
      gzipBytes: gzipBuffer.length,
    };

    const footprint = this.entryFootprint(entry);
    if (footprint <= this.maxTotalBytes) {
      this.evictToBudget(footprint);
      this.entries.set(cacheKey, entry);
      this.totalBytes += footprint;
    }
    return entry;
  }

  public getSummary() {
    return {
      cachedEntries: this.entries.size,
      totalBytes: this.totalBytes,
      maxTotalBytes: this.maxTotalBytes,
      lastRevision: this.lastRevision,
      ...this.stats,
    };
  }
}

export function negotiateAndSendCachedPayload(
  req: Request,
  res: Response,
  entry: CachedPayloadEntry,
  cache: RevisionPayloadCache,
  cacheControl = 'private, no-cache, must-revalidate'
): void {
  res.setHeader('ETag', entry.etag);
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('Vary', 'Accept-Encoding, Authorization');

  const ifNoneMatch = String(req.headers['if-none-match'] || '').trim();
  if (
    ifNoneMatch &&
    (ifNoneMatch === entry.etag ||
      ifNoneMatch.split(',').some((tag) => tag.trim() === entry.etag))
  ) {
    cache.stats.notModifiedHits += 1;
    cache.stats.bytesSavedNotModified += entry.rawBytes;
    res.status(304).end();
    return;
  }

  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (entry.rawBytes >= 512 && entry.rawBytes <= 262144 && acceptEncoding.includes('br')) {
    if (!entry.brBuffer) {
      entry.brBuffer = zlib.brotliCompressSync(entry.rawBuffer, {
        params: {
          [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
        },
      });
      cache.addBrBytes(entry.brBuffer.length);
    }
    cache.stats.bytesSavedCompression += Math.max(
      0,
      entry.rawBytes - entry.brBuffer.length
    );
    res.setHeader('Content-Encoding', 'br');
    res.send(entry.brBuffer);
    return;
  }

  if (entry.rawBytes >= 512 && acceptEncoding.includes('gzip')) {
    cache.stats.bytesSavedCompression += Math.max(
      0,
      entry.rawBytes - entry.gzipBytes
    );
    res.setHeader('Content-Encoding', 'gzip');
    res.send(entry.gzipBuffer);
    return;
  }

  res.send(entry.rawBuffer);
}

export interface DatabaseCompactionReport {
  beforeRawBytes: number;
  afterRawBytes: number;
  afterGzipBytes: number;
  compressionRatioPercent: number;
  trimmedAuditLogs: number;
  trimmedBusinessAuditLogs: number;
  trimmedReadNotifications: number;
  trimmedExpiredOtps: number;
  trimmedExpiredVideoJobs: number;
  totalTrimmedRecords: number;
}

export function compactPlatformDatabase(db: Record<string, any>): DatabaseCompactionReport {
  const beforeRawBytes = Buffer.byteLength(JSON.stringify(db), 'utf-8');
  let trimmedAuditLogs = 0;
  let trimmedBusinessAuditLogs = 0;
  let trimmedReadNotifications = 0;
  let trimmedExpiredOtps = 0;
  let trimmedExpiredVideoJobs = 0;

  // 1. Keep latest 350 platform audit logs
  if (Array.isArray(db.auditLogs) && db.auditLogs.length > 350) {
    trimmedAuditLogs = db.auditLogs.length - 350;
    db.auditLogs = db.auditLogs.slice(0, 350);
  }

  // 2. Keep latest 450 business audit logs
  if (Array.isArray(db.businessAuditLogs) && db.businessAuditLogs.length > 450) {
    trimmedBusinessAuditLogs = db.businessAuditLogs.length - 450;
    db.businessAuditLogs = db.businessAuditLogs.slice(0, 450);
  }

  // 3. Keep all unread notifications + latest 180 read notifications
  if (Array.isArray(db.notifications) && db.notifications.length > 220) {
    const unread = db.notifications.filter((n: any) => !n?.read);
    const read = db.notifications.filter((n: any) => Boolean(n?.read));
    const keptRead = read.slice(0, 180);
    const nextList = [...unread, ...keptRead].sort(
      (a: any, b: any) =>
        Date.parse(String(b?.createdAt || 0)) - Date.parse(String(a?.createdAt || 0))
    );
    trimmedReadNotifications = Math.max(0, db.notifications.length - nextList.length);
    db.notifications = nextList;
  }

  // 4. Prune expired OTP queue items (> 24 hours old)
  if (Array.isArray(db.pendingWhatsappOtps) && db.pendingWhatsappOtps.length > 0) {
    const cutoff = Date.now() - 24 * 3600_000;
    const keptOtps = db.pendingWhatsappOtps.filter((item: any) => {
      const ts = Date.parse(String(item?.expiresAt || item?.createdAt || ''));
      return Number.isNaN(ts) || ts >= cutoff;
    });
    trimmedExpiredOtps = db.pendingWhatsappOtps.length - keptOtps.length;
    db.pendingWhatsappOtps = keptOtps;
  }

  // 5. Prune completed/failed AI video jobs older than 7 days
  if (Array.isArray(db.aiVideoJobs) && db.aiVideoJobs.length > 30) {
    const cutoff = Date.now() - 7 * 24 * 3600_000;
    const keptJobs = db.aiVideoJobs.filter((job: any, idx: number) => {
      if (idx < 30) return true;
      const ts = Date.parse(String(job?.updatedAt || job?.createdAt || ''));
      return Number.isNaN(ts) || ts >= cutoff;
    });
    trimmedExpiredVideoJobs = db.aiVideoJobs.length - keptJobs.length;
    db.aiVideoJobs = keptJobs;
  }

  const afterJson = JSON.stringify(db);
  const afterRawBytes = Buffer.byteLength(afterJson, 'utf-8');
  const afterGzipBytes = zlib.gzipSync(Buffer.from(afterJson, 'utf-8'), {
    level: 6,
  }).length;
  const compressionRatioPercent =
    afterRawBytes > 0
      ? Math.max(0, Math.round(((afterRawBytes - afterGzipBytes) / afterRawBytes) * 100))
      : 0;

  return {
    beforeRawBytes,
    afterRawBytes,
    afterGzipBytes,
    compressionRatioPercent,
    trimmedAuditLogs,
    trimmedBusinessAuditLogs,
    trimmedReadNotifications,
    trimmedExpiredOtps,
    trimmedExpiredVideoJobs,
    totalTrimmedRecords:
      trimmedAuditLogs +
      trimmedBusinessAuditLogs +
      trimmedReadNotifications +
      trimmedExpiredOtps +
      trimmedExpiredVideoJobs,
  };
}

export function writeCompressedSnapshotSync(filePath: string, payload: unknown): number {
  const jsonBuf = Buffer.from(JSON.stringify(payload), 'utf-8');
  if (filePath.endsWith('.gz')) {
    const gz = zlib.gzipSync(jsonBuf, { level: 6 });
    fs.writeFileSync(filePath, gz);
    return gz.length;
  }
  fs.writeFileSync(filePath, jsonBuf);
  return jsonBuf.length;
}

export function readSnapshotFileSync<T = any>(filePath: string): T {
  const raw = fs.readFileSync(filePath);
  if (filePath.endsWith('.gz')) {
    const decompressed = zlib.gunzipSync(raw);
    return JSON.parse(decompressed.toString('utf-8')) as T;
  }
  return JSON.parse(raw.toString('utf-8')) as T;
}
