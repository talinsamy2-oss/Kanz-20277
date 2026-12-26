import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import type { AddressInfo } from 'node:net';
import { createPlatformApp } from '../../server/app';
import { hashPassword } from '../../server/security';
import {
  RevisionPayloadCache,
  applyLiteHarajProjection,
  applyLiteProductProjection,
  applyLiteRealEstateProjection,
  applyLiteStoreProjection,
  buildScopedStateResponse,
  compactPlatformDatabase,
  parseRequestedSections,
  readSnapshotFileSync,
  resolveSectionsForUiRoute,
  writeCompressedSnapshotSync,
} from '../../server/dbPerformanceEngine';
import {
  buildScopedStateQuery,
  mergeScopedPlatformState,
  normalizeGovernorateRecords,
  resolveScopesForUiView,
} from '../services/platformDataClient';

function httpGetRaw(
  url: string,
  headers: Record<string, string> = {}
): Promise<{
  statusCode: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}> {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode || 0,
          headers: res.headers,
          body: Buffer.concat(chunks),
        });
      });
    });
    req.on('error', reject);
  });
}

test('parseRequestedSections and resolveSectionsForUiRoute normalize scopes cleanly', () => {
  assert.equal(parseRequestedSections(undefined), null);
  assert.equal(parseRequestedSections(''), null);

  const storefrontSet = parseRequestedSections('storefront, haraj');
  assert.ok(storefrontSet);
  assert.equal(storefrontSet.has('core'), true);
  assert.equal(storefrontSet.has('storefront'), true);
  assert.equal(storefrontSet.has('haraj'), true);

  const adminSet = parseRequestedSections('storefront,admin');
  assert.ok(adminSet);
  assert.equal(adminSet.has('all'), true);
  assert.equal(adminSet.size, 1);

  assert.deepEqual(resolveSectionsForUiRoute('storefront'), ['core', 'storefront']);
  assert.deepEqual(resolveSectionsForUiRoute('haraj'), ['core', 'haraj']);
  assert.deepEqual(resolveSectionsForUiRoute('admin'), ['all']);
  assert.equal(resolveSectionsForUiRoute('easy_mode').includes('haraj'), true);
});

test('normalizeGovernorateRecords removes duplicate React keys and preserves districts', () => {
  const normalized = normalizeGovernorateRecords([
    { id: 'gov-taiz', name: 'تعز', code: 'YE-TA', baseDeliveryFee: 1400, active: true, districts: ['القاهرة'] },
    { id: 'gov-taiz', name: 'تعز', code: 'YE-TA', baseDeliveryFee: 1400, active: true, districts: ['صالة'] },
  ]);

  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].id, 'gov-taiz');
  assert.deepEqual(normalized[0].districts, ['القاهرة', 'صالة']);
});

test('lite projections shrink media arrays, strip videos/huge base64, and truncate long text', () => {
  const hugeDataUrl = `data:image/png;base64,${'A'.repeat(6000)}`;
  const longDesc = 'وصف تفصيلي طويل جداً '.repeat(25);

  const prod = applyLiteProductProjection({
    id: 'p-1',
    storeId: 's-1',
    title: 'هاتف ذكي',
    category: 'إلكترونيات',
    price: 50000,
    unitLabel: 'حبة',
    stockQty: 4,
    inStock: true,
    description: longDesc,
    image: hugeDataUrl,
    videoUrl: 'https://example.com/demo.mp4',
  });
  assert.equal(prod.image, '');
  assert.equal(prod.videoUrl, undefined);
  assert.ok(prod.description.length <= 145);

  const store = applyLiteStoreProjection({
    id: 's-1',
    ownerId: 'u-1',
    vendorType: 'store',
    name: 'متجر التجربة',
    category: 'بقالة',
    governorate: 'صنعاء',
    district: 'السبعين',
    description: longDesc,
    image: hugeDataUrl,
    coverImage: hugeDataUrl,
    rating: 4.8,
    deliveryMinutes: 25,
    verified: true,
    isOpen: true,
  });
  assert.equal(store.image, '');
  assert.equal(store.coverImage, undefined);
  assert.ok(store.description.length <= 145);

  const haraj = applyLiteHarajProjection({
    id: 'h-1',
    sellerId: 'u-1',
    sellerName: 'بائع',
    sellerPhone: '770000001',
    sellerRating: 4.9,
    title: 'سيارة',
    description: longDesc,
    category: 'cars',
    price: 2000000,
    negotiable: true,
    condition: 'used',
    governorate: 'صنعاء',
    district: 'الوحدة',
    images: ['/a.jpg', '/b.jpg'],
    suggestedVehicle: 'pickup',
    status: 'active',
    viewsCount: 0,
    reportsCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  assert.equal(haraj.images.length, 1);

  const reAd = applyLiteRealEstateProjection({
    id: 're-1',
    trackingCode: 'RE-1',
    publisherId: 'u-1',
    publisherName: 'مالك',
    publisherPhone: '770000001',
    title: 'شقة',
    description: longDesc,
    category: 'apartment',
    listingType: 'rent_monthly',
    price: 120000,
    currency: 'YER',
    amenities: [],
    governorate: 'صنعاء',
    district: 'حدة',
    address: 'شارع حدة',
    images: ['/r1.jpg', '/r2.jpg'],
    videoUrl: 'https://example.com/tour.mp4',
    listingFee: 3000,
    feeWalletProvider: 'jaib',
    feePaymentReference: 'REF-1',
    durationDays: 30,
    status: 'active',
    verified: true,
    renewedCount: 0,
    viewsCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  assert.equal(reAd.images.length, 1);
  assert.equal(reAd.videoUrl, undefined);
});

test('buildScopedStateResponse isolates sections and omits static geo when omitStatic=true', () => {
  const sampleData = {
    users: [{ id: 'u1' }],
    categories: [{ id: 'c1', name: 'بقالة' }],
    stores: [
      {
        id: 's1',
        ownerId: 'u1',
        vendorType: 'store' as const,
        name: 'متجر',
        category: 'بقالة',
        governorate: 'صنعاء',
        district: 'السبعين',
        description: 'وصف',
        image: '',
        rating: 5,
        deliveryMinutes: 20,
        verified: true,
        isOpen: true,
      },
    ],
    products: [],
    publishedOffers: [{ id: 'o1' }],
    storeMemberships: [],
    barcodeCatalog: [{ id: 'b1' }],
    orders: [{ id: 'ord1' }],
    craftQuotes: [],
    favoriteStores: [],
    transactions: [{ id: 'tx1' }],
    chatMessages: [{ id: 'm1' }],
    auditLogs: [{ id: 'aud1' }],
    platformDocuments: [{ id: 'doc1' }],
    directTransportRequests: [{ id: 'tr1' }],
    transportBids: [],
    harajListings: [
      {
        id: 'h1',
        sellerId: 'u1',
        sellerName: 'بائع',
        sellerPhone: '77',
        sellerRating: 5,
        title: 'سلعة',
        description: 'وصف',
        category: 'cars' as const,
        price: 1000,
        negotiable: true,
        condition: 'used' as const,
        governorate: 'صنعاء',
        district: 'السبعين',
        images: [],
        suggestedVehicle: 'pickup' as const,
        status: 'active' as const,
        viewsCount: 0,
        reportsCount: 0,
        createdAt: '',
        updatedAt: '',
      },
    ],
    harajMessages: [{ id: 'hm1' }],
    harajReports: [],
    realEstateAds: [],
    driverWallets: [{ id: 'dw1' }],
    customerTrustScores: [{ id: 'cts1' }],
    notifications: [],
    config: {},
    governorates: [{ name: 'صنعاء', districts: ['السبعين'] }],
  };

  const scoped = buildScopedStateResponse({
    revision: 5,
    scopes: new Set(['core', 'storefront']),
    lite: true,
    omitStatic: true,
    data: sampleData,
  });

  assert.equal(scoped.scoped, true);
  assert.equal(scoped.categories, undefined);
  assert.equal(scoped.governorates, undefined);
  assert.equal((scoped.stores as any[]).length, 1);
  assert.equal((scoped.harajListings as any[]).length, 0);
  assert.equal((scoped.orders as any[]).length, 0);
  assert.equal((scoped.auditLogs as any[]).length, 0);
  assert.equal(scoped.driverWallets, undefined);
});

test('RevisionPayloadCache invalidates on revision change and tracks hits/misses', () => {
  const cache = new RevisionPayloadCache(10);
  const first = cache.getOrCompute('key-a', 1, () => ({ hello: 'world' }));
  const second = cache.getOrCompute('key-a', 1, () => ({ hello: 'recomputed' }));
  assert.equal(first.etag, second.etag);
  assert.equal(cache.stats.misses, 1);
  assert.equal(cache.stats.hits, 1);

  const third = cache.getOrCompute('key-a', 2, () => ({ hello: 'v2' }));
  assert.notEqual(third.etag, first.etag);
  assert.equal(cache.stats.misses, 2);
});

test('compactPlatformDatabase trims bloated logs/read notifications and compressed snapshots save space', () => {
  const fakeDb: Record<string, any> = {
    auditLogs: Array.from({ length: 500 }, (_, i) => ({ id: `a-${i}` })),
    businessAuditLogs: Array.from({ length: 600 }, (_, i) => ({ id: `ba-${i}` })),
    notifications: [
      { id: 'unread-1', read: false, createdAt: '2026-12-01T00:00:00.000Z' },
      ...Array.from({ length: 260 }, (_, i) => ({
        id: `read-${i}`,
        read: true,
        createdAt: `2026-11-${String((i % 28) + 1).padStart(2, '0')}T00:00:00.000Z`,
      })),
    ],
    pendingWhatsappOtps: [
      { phone: '770000001', expiresAt: '2020-01-01T00:00:00.000Z' },
      { phone: '770000002', expiresAt: new Date(Date.now() + 600_000).toISOString() },
    ],
  };

  const report = compactPlatformDatabase(fakeDb);
  assert.equal(fakeDb.auditLogs.length, 350);
  assert.equal(fakeDb.businessAuditLogs.length, 450);
  assert.equal(fakeDb.notifications.some((n: any) => n.id === 'unread-1'), true);
  assert.equal(fakeDb.pendingWhatsappOtps.length, 1);
  assert.equal(report.trimmedAuditLogs, 150);
  assert.equal(report.trimmedBusinessAuditLogs, 150);
  assert.equal(report.trimmedExpiredOtps, 1);
  assert.ok(report.afterGzipBytes < report.afterRawBytes);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-snap-test-'));
  try {
    const rawPath = path.join(tmpDir, 'snap.json');
    const gzPath = path.join(tmpDir, 'snap.json.gz');
    const payload = { description: 'test', data: { items: Array.from({ length: 200 }, (_, i) => ({ id: i, text: 'بيانات متكررة للضغط' })) } };
    const rawSize = writeCompressedSnapshotSync(rawPath, payload);
    const gzSize = writeCompressedSnapshotSync(gzPath, payload);
    assert.ok(gzSize < rawSize);
    const restored = readSnapshotFileSync(gzPath);
    assert.equal(restored.description, 'test');
    assert.equal(restored.data.items.length, 200);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('platformDataClient helpers build scoped queries and preserve unloaded state slices', () => {
  assert.deepEqual(resolveScopesForUiView('haraj', false), ['core', 'haraj']);
  const query = buildScopedStateQuery({
    scopes: ['core', 'haraj'],
    lite: true,
    omitStatic: true,
    sinceRevision: 12,
  });
  assert.ok(query.includes('sections=core%2Charaj'));
  assert.ok(query.includes('lite=1'));
  assert.ok(query.includes('omitStatic=1'));
  assert.ok(query.includes('sinceRevision=12'));

  const prev = {
    stores: [{ id: 's-existing' }],
    products: [{ id: 'p-existing' }],
    harajListings: [{ id: 'h-existing' }],
    governorates: [{ name: 'صنعاء', districts: ['السبعين'] }],
  };
  const merged = mergeScopedPlatformState(
    prev,
    {
      scoped: true,
      harajListings: [{ id: 'h-new' }],
      stores: [],
      products: [],
      governorates: [
        { id: 'gov-taiz', name: 'تعز', code: 'YE-TA', baseDeliveryFee: 1400, active: true, districts: ['القاهرة'] },
        { id: 'gov-taiz', name: 'تعز', code: 'YE-TA', baseDeliveryFee: 1400, active: true, districts: ['صالة'] },
      ],
    },
    ['core', 'haraj'],
    (a, b) => (JSON.stringify(a) === JSON.stringify(b) ? a : b)
  );
  // Scoped haraj update must replace harajListings while preserving existing storefront data
  assert.deepEqual(merged.harajListings, [{ id: 'h-new' }]);
  assert.deepEqual(merged.stores, [{ id: 's-existing' }]);
  assert.deepEqual(merged.products, [{ id: 'p-existing' }]);
  assert.equal(merged.governorates.length, 1);
  assert.deepEqual(merged.governorates[0].districts, ['القاهرة', 'صالة']);
});

test('HTTP integration: scoped /api/state, ETag 304, Brotli/Gzip negotiation, bootstrap, and admin compact', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-perf-http-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const backupsDir = path.join(tmpDir, 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });

  const { app, db } = createPlatformApp({
    dbFilePath,
    sessionSecret: 'kanz-perf-test-secret-minimum-32-chars!!',
    disableRateLimit: true,
  });

  const admin = db.users.find((u) => u.role === 'admin');
  const cust = db.users.find((u) => u.id === 'usr-customer-1');
  if (admin) {
    admin.passwordHash = hashPassword('AdminPerf#2026');
    admin.mustResetPassword = false;
  }
  if (cust) {
    cust.passwordHash = hashPassword('CustPerf#2026');
    cust.mustResetPassword = false;
  }

  // Seed excess businessAuditLogs + read notifications + an uncompressed auto snapshot so compact cleans them
  for (let i = 0; i < 500; i += 1) {
    db.businessAuditLogs.push({
      id: `baud-bulk-${i}`,
      storeId: 'st-1',
      actorUserId: 'usr-admin-1',
      actorName: 'النظام',
      actorStoreRole: 'platform_admin',
      action: `حركة ${i}`,
      entityType: 'store' as any,
      entityId: 'st-1',
      summary: `ملخص ${i}`,
      createdAt: new Date().toISOString(),
    });
  }
  for (let i = 0; i < 260; i += 1) {
    db.notifications.push({
      id: `notif-read-${i}`,
      userId: 'usr-customer-1',
      title: 'إشعار قديم',
      body: 'محتوى',
      kind: 'system',
      read: true,
      createdAt: new Date(Date.now() - i * 60_000).toISOString(),
    });
  }
  fs.writeFileSync(
    path.join(backupsDir, 'auto-old-test.json'),
    JSON.stringify({ createdAt: new Date().toISOString(), description: 'auto', data: { users: [] } })
  );

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  async function login(identifier: string, password: string): Promise<string> {
    const r = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });
    const d = (await r.json()) as { token: string };
    assert.equal(r.status, 200);
    return d.token;
  }

  try {
    const custToken = await login(cust!.phone, 'CustPerf#2026');
    const adminToken = await login(admin!.phone, 'AdminPerf#2026');

    // 1. Scoped lite /api/state excludes static governorates/categories and unrelated sections
    const scopedRes = await fetch(
      `${baseUrl}/api/state?sections=core,storefront&lite=1&omitStatic=1`,
      { headers: { Authorization: `Bearer ${custToken}` } }
    );
    assert.equal(scopedRes.status, 200);
    const etag = scopedRes.headers.get('etag');
    assert.ok(etag);
    const scopedJson = (await scopedRes.json()) as Record<string, any>;
    assert.equal(scopedJson.scoped, true);
    assert.equal(scopedJson.lite, true);
    assert.equal(scopedJson.governorates, undefined);
    assert.equal(scopedJson.categories, undefined);
    assert.deepEqual(scopedJson.harajListings, []);

    // 2. Conditional GET with If-None-Match returns 304 Not Modified
    const res304Etag = await fetch(
      `${baseUrl}/api/state?sections=core,storefront&lite=1&omitStatic=1`,
      {
        headers: {
          Authorization: `Bearer ${custToken}`,
          'If-None-Match': etag!,
        },
      }
    );
    assert.equal(res304Etag.status, 304);

    // 3. sinceRevision returns 304 Not Modified
    const res304Rev = await fetch(
      `${baseUrl}/api/state?sections=core,storefront&sinceRevision=${scopedJson.revision}`,
      { headers: { Authorization: `Bearer ${custToken}` } }
    );
    assert.equal(res304Rev.status, 304);

    // 4. Bootstrap & section endpoints
    const bootRes = await fetch(`${baseUrl}/api/state/bootstrap?section=storefront&lite=1`, {
      headers: { Authorization: `Bearer ${custToken}` },
    });
    assert.equal(bootRes.status, 200);
    const bootJson = (await bootRes.json()) as Record<string, any>;
    assert.equal(bootJson.scoped, true);
    assert.ok(Array.isArray(bootJson.stores));

    const harajRes = await fetch(`${baseUrl}/api/state/section/haraj`, {
      headers: { Authorization: `Bearer ${custToken}` },
    });
    assert.equal(harajRes.status, 200);
    const harajJson = (await harajRes.json()) as Record<string, any>;
    assert.ok(Array.isArray(harajJson.harajListings));
    assert.equal(harajJson.governorates, undefined);

    // 5. Brotli & Gzip wire negotiation via raw HTTP
    const brRaw = await httpGetRaw(`${baseUrl}/api/locations/yemen`, {
      'Accept-Encoding': 'br',
    });
    assert.equal(brRaw.statusCode, 200);
    assert.equal(brRaw.headers['content-encoding'], 'br');
    const brDecoded = JSON.parse(zlib.brotliDecompressSync(brRaw.body).toString('utf-8'));
    assert.ok(Array.isArray(brDecoded.governorates) && brDecoded.governorates.length > 0);

    const gzRaw = await httpGetRaw(`${baseUrl}/api/locations/yemen`, {
      'Accept-Encoding': 'gzip',
    });
    assert.equal(gzRaw.statusCode, 200);
    assert.equal(gzRaw.headers['content-encoding'], 'gzip');
    const gzDecoded = JSON.parse(zlib.gunzipSync(gzRaw.body).toString('utf-8'));
    assert.equal(gzDecoded.governorates.length, brDecoded.governorates.length);

    // 6. RBAC on /api/admin/database/compact (403 for customer, 200 for admin)
    const custCompact = await fetch(`${baseUrl}/api/admin/database/compact`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${custToken}` },
    });
    assert.equal(custCompact.status, 403);

    const adminCompact = await fetch(`${baseUrl}/api/admin/database/compact`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminCompact.status, 200);
    const compactData = (await adminCompact.json()) as {
      ok: boolean;
      report: {
        trimmedBusinessAuditLogs: number;
        trimmedReadNotifications: number;
        totalTrimmedRecords: number;
        afterGzipBytes: number;
        afterRawBytes: number;
      };
      convertedSnapshots: number;
    };
    assert.equal(compactData.ok, true);
    assert.ok(compactData.report.trimmedBusinessAuditLogs > 0);
    assert.ok(compactData.report.totalTrimmedRecords > 0);
    assert.equal(compactData.convertedSnapshots, 1);
    assert.equal(fs.existsSync(path.join(backupsDir, 'auto-old-test.json.gz')), true);
    assert.equal(fs.existsSync(path.join(backupsDir, 'auto-old-test.json')), false);

    // 7. /api/admin/database/status & /performance include compression + cache stats
    const perfRes = await fetch(`${baseUrl}/api/admin/database/performance`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(perfRes.status, 200);
    const perfJson = (await perfRes.json()) as {
      rawBytes: number;
      compressedBytes: number;
      compressionSavingsPercent: number;
      cacheStats: { notModifiedHits: number; bytesSavedCompression: number };
    };
    assert.ok(perfJson.compressedBytes < perfJson.rawBytes);
    assert.ok(perfJson.compressionSavingsPercent > 20);
    assert.ok(perfJson.cacheStats.notModifiedHits >= 2);
    assert.ok(perfJson.cacheStats.bytesSavedCompression > 0);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
