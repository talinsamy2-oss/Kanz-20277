import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { SqlPlatformSnapshot } from '../src/db/repository';
import {
  externalizeMediaFieldToDisk,
  findOversizedExternalDbPayloads,
  persistDataUriToGeneratedMedia,
  sanitizeSnapshotForExternalDb,
} from './externalDbMediaGuard';
import {
  INITIAL_BARCODE_CATALOG,
  INITIAL_CATEGORIES,
  INITIAL_COMMISSION_CONFIG,
  INITIAL_PRODUCTS,
  INITIAL_STORES,
  INITIAL_USERS,
} from '../src/data/seedData';

function makeBigPngDataUri(repeatBytes = 3500): string {
  const buf = Buffer.alloc(repeatBytes, 0x41);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

function makeFakeMp4DataUri(repeatBytes = 1024): string {
  const buf = Buffer.alloc(repeatBytes, 0x12);
  return `data:video/mp4;base64,${buf.toString('base64')}`;
}

function makeMinimalSnapshot(): SqlPlatformSnapshot {
  return {
    users: structuredClone(INITIAL_USERS),
    categories: structuredClone(INITIAL_CATEGORIES),
    stores: structuredClone(INITIAL_STORES),
    products: structuredClone(INITIAL_PRODUCTS),
    barcodeCatalog: structuredClone(INITIAL_BARCODE_CATALOG),
    orders: [],
    craftQuotes: [],
    favoriteStores: [],
    transactions: [],
    chatMessages: [],
    auditLogs: [],
    config: structuredClone(INITIAL_COMMISSION_CONFIG),
    governorates: [],
    storeMembers: [],
    stockMovements: [],
    businessContacts: [],
    businessInvoices: [],
    stocktakeSessions: [],
    storeAccounts: [],
    storeAccountEntries: [],
    businessExpenses: [],
    businessOffers: [],
    wholesaleListings: [],
    wholesaleOrders: [],
    wholesaleMessages: [],
    businessAuditLogs: [],
    platformDocuments: [],
    directTransportRequests: [],
    transportBids: [],
    harajListings: [],
    harajMessages: [],
    harajReports: [],
    contentReports: [],
    realEstateAds: [],
  };
}

test('persistDataUriToGeneratedMedia writes file to disk and deduplicates identical content', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-media-guard-'));
  try {
    const uri = makeBigPngDataUri(2400);
    const first = persistDataUriToGeneratedMedia(uri, tempDir);
    assert.ok(first, 'should save valid png data URI');
    assert.match(first!.url, /^\/api\/media\/generated\/img-[a-z0-9]+\.png$/);
    assert.equal(first!.deduplicated, false);
    assert.equal(fs.existsSync(path.join(tempDir, first!.filename)), true);

    const second = persistDataUriToGeneratedMedia(uri, tempDir);
    assert.ok(second);
    assert.equal(second!.url, first!.url);
    assert.equal(second!.deduplicated, true);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('externalizeMediaFieldToDisk rejects wrong MIME for image/video and keeps compact URLs intact', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-media-guard-2-'));
  try {
    assert.equal(
      externalizeMediaFieldToDisk('/api/media/generated/img-abc.jpg', tempDir, 'image'),
      '/api/media/generated/img-abc.jpg'
    );
    assert.equal(
      externalizeMediaFieldToDisk(makeFakeMp4DataUri(512), tempDir, 'image'),
      undefined
    );
    const vidUrl = externalizeMediaFieldToDisk(makeFakeMp4DataUri(512), tempDir, 'video');
    assert.ok(vidUrl?.startsWith('/api/media/generated/vid-'));
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('sanitizeSnapshotForExternalDb removes/externalizes all large base64 blobs before SQL persistence', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-sql-guard-'));
  try {
    const seed = makeMinimalSnapshot();
    const bigImg = makeBigPngDataUri(3200);
    const bigVid = makeFakeMp4DataUri(2048);

    const dirtySnapshot: SqlPlatformSnapshot = {
      ...seed,
      stores: seed.stores.map((s, idx) =>
        idx === 0 ? { ...s, image: bigImg, coverImage: bigImg } : s
      ),
      products: seed.products.map((p, idx) =>
        idx === 0
          ? {
              ...p,
              image: bigImg,
              videoUrl: bigVid,
              variants: [{ id: 'v1', label: 'كبير', price: p.price, image: bigImg }],
            }
          : p
      ),
    };

    const issuesBefore = findOversizedExternalDbPayloads(dirtySnapshot);
    assert.ok(issuesBefore.length >= 4, 'should detect oversized inline media payloads');

    const { snapshot: cleanSnapshot, stats } = sanitizeSnapshotForExternalDb(dirtySnapshot, {
      mediaDir: tempDir,
    });

    assert.ok(stats.externalizedCount >= 4);
    assert.ok(stats.bytesSaved > 5000);
    assert.deepEqual(findOversizedExternalDbPayloads(cleanSnapshot), []);
    assert.match(cleanSnapshot.products[0].image, /^\/api\/media\/generated\/img-/);
    assert.match(cleanSnapshot.products[0].videoUrl || '', /^\/api\/media\/generated\/vid-/);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
