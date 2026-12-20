import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createPlatformApp } from '../../server/app';
import { hashPassword } from '../../server/security';

async function startModerationTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-mod-test-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const sessionSecret = 'kanz-mod-test-secret-minimum-32-bytes-!!';

  const { app, db } = createPlatformApp({
    dbFilePath,
    sessionSecret,
    disableRateLimit: true,
  });

  const admin = db.users.find((u) => u.id === 'usr-admin-1');
  if (admin) {
    admin.passwordHash = hashPassword('AdminPass#2026');
    admin.mustResetPassword = false;
  }
  const merch = db.users.find((u) => u.id === 'usr-merchant-1');
  if (merch) {
    merch.passwordHash = hashPassword('MerchPass#2026');
    merch.mustResetPassword = false;
  }
  const cust = db.users.find((u) => u.id === 'usr-customer-1');
  if (cust) {
    cust.passwordHash = hashPassword('CustPass#2026');
    cust.mustResetPassword = false;
  }

  // Add 2 extra active customer accounts for 3-report auto-quarantine testing
  for (let i = 2; i <= 3; i += 1) {
    db.users.push({
      id: `usr-customer-${i}`,
      name: `عميل تجريبي ${i}`,
      phone: `77100010${i}`,
      role: 'customer',
      governorate: 'أمانة العاصمة',
      district: 'السبعين',
      whatsappVerified: true,
      accountStatus: 'active',
      walletBalance: 50000,
      preferredWallet: 'jaib',
      walletNumber: `77100010${i}`,
      rating: 5,
      passwordHash: hashPassword('CustPass#2026'),
      mustResetPassword: false,
      createdAt: new Date().toISOString(),
    });
  }

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    db,
    cleanup: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          fs.rmSync(tmpDir, { recursive: true, force: true });
          resolve();
        });
      }),
  };
}

async function login(baseUrl: string, identifier: string, password: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${identifier}`);
  const data = (await res.json()) as { token: string };
  assert.ok(data.token);
  return data.token;
}

test('pre-publish screening blocks unethical & gibberish listings, quarantines suspicious nominal prices until admin approval', async () => {
  const env = await startModerationTestServer();
  try {
    const adminUser = env.db.users.find((u) => u.id === 'usr-admin-1')!;
    const merchUser = env.db.users.find((u) => u.id === 'usr-merchant-1')!;
    const custUser = env.db.users.find((u) => u.id === 'usr-customer-1')!;

    const merchToken = await login(env.baseUrl, merchUser.phone, 'MerchPass#2026');
    const custToken = await login(env.baseUrl, custUser.phone, 'CustPass#2026');
    const adminToken = await login(env.baseUrl, adminUser.phone, 'AdminPass#2026');

    const store = env.db.stores.find((s) => s.ownerId === 'usr-merchant-1')!;
    assert.ok(store);

    // 1. Unethical product is rejected immediately (400)
    const badProdRes = await fetch(`${env.baseUrl}/api/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        storeId: store.id,
        title: 'مقطع إباحي ممنوع للبيع',
        description: 'محتوى غير أخلاقي مخل',
        price: 5000,
      }),
    });
    assert.equal(badProdRes.status, 400);

    // 2. Gibberish Haraj ad is rejected (400)
    const badHarajRes = await fetch(`${env.baseUrl}/api/haraj/listings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        title: 'تيست',
        description: 'asdfasdfasdfasdf',
        category: 'electronics',
        condition: 'used_good',
        price: 25000,
        governorate: 'أمانة العاصمة',
        district: 'السبعين',
      }),
    });
    assert.equal(badHarajRes.status, 400);

    // 3. Suspicious nominal-price product goes to pending_review & hidden from public catalog
    const reviewProdRes = await fetch(`${env.baseUrl}/api/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        storeId: store.id,
        title: 'هاتف ذكي حديث نظيف جداً',
        description: 'جهاز سليم بكامل ملحقاته من الوكالة',
        price: 1,
      }),
    });
    assert.equal(reviewProdRes.status, 201);
    const reviewProdData = (await reviewProdRes.json()) as {
      product: { id: string; moderationStatus?: string };
      requiresReview?: boolean;
    };
    assert.equal(reviewProdData.requiresReview, true);
    assert.equal(reviewProdData.product.moderationStatus, 'pending_review');

    // Public catalog MUST hide pending_review product
    const pubBefore = await fetch(`${env.baseUrl}/api/public/catalog`);
    const pubBeforeJson = (await pubBefore.json()) as { products: Array<{ id: string }> };
    assert.equal(
      pubBeforeJson.products.some((p) => p.id === reviewProdData.product.id),
      false
    );

    // Admin sees it in moderation queue & approves it
    const queueRes = await fetch(`${env.baseUrl}/api/admin/moderation/queue`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(queueRes.status, 200);
    const queueJson = (await queueRes.json()) as {
      flaggedProducts: Array<{ id: string }>;
    };
    assert.ok(
      queueJson.flaggedProducts.some((p) => p.id === reviewProdData.product.id)
    );

    const approveRes = await fetch(
      `${env.baseUrl}/api/admin/moderation/items/product/${reviewProdData.product.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ action: 'approve' }),
      }
    );
    assert.equal(approveRes.status, 200);

    // Public catalog now shows approved product
    const pubAfter = await fetch(`${env.baseUrl}/api/public/catalog`);
    const pubAfterJson = (await pubAfter.json()) as { products: Array<{ id: string }> };
    assert.equal(
      pubAfterJson.products.some((p) => p.id === reviewProdData.product.id),
      true
    );
  } finally {
    await env.cleanup();
  }
});

test('community reports auto-quarantine at threshold, progressive warnings restrict publisher, and custom banned words enforce live', async () => {
  const env = await startModerationTestServer();
  try {
    const adminUser = env.db.users.find((u) => u.id === 'usr-admin-1')!;
    const merchUser = env.db.users.find((u) => u.id === 'usr-merchant-1')!;
    const custUser = env.db.users.find((u) => u.id === 'usr-customer-1')!;

    const merchToken = await login(env.baseUrl, merchUser.phone, 'MerchPass#2026');
    const c1Token = await login(env.baseUrl, custUser.phone, 'CustPass#2026');
    const c2Token = await login(env.baseUrl, '771000102', 'CustPass#2026');
    const c3Token = await login(env.baseUrl, '771000103', 'CustPass#2026');
    const adminToken = await login(env.baseUrl, adminUser.phone, 'AdminPass#2026');

    const store = env.db.stores.find((s) => s.ownerId === 'usr-merchant-1')!;
    const createRes = await fetch(`${env.baseUrl}/api/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        storeId: store.id,
        title: 'عسل سدر يمني فاخر طبيعي',
        description: 'إنتاج موسم جديد مضمون ومفحوص مخبرياً',
        price: 18000,
      }),
    });
    assert.equal(createRes.status, 201);
    const { product } = (await createRes.json()) as { product: { id: string } };

    // 3 customers report the product -> 3rd report auto-quarantines
    for (const [idx, tok] of [c1Token, c2Token, c3Token].entries()) {
      const repRes = await fetch(`${env.baseUrl}/api/moderation/reports`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tok}`,
        },
        body: JSON.stringify({
          targetType: 'product',
          targetId: product.id,
          reason: 'منتج مخالف للشروط',
          details: `بلاغ رقم ${idx + 1}`,
        }),
      });
      assert.equal(repRes.status, 201);
      const repData = (await repRes.json()) as { quarantined: boolean };
      assert.equal(repData.quarantined, idx === 2);
    }

    // Public catalog hides auto-quarantined product
    const pubCatalog = await fetch(`${env.baseUrl}/api/public/catalog`);
    const pubCatalogJson = (await pubCatalog.json()) as { products: Array<{ id: string }> };
    assert.equal(
      pubCatalogJson.products.some((p) => p.id === product.id),
      false
    );

    // Issue 2 warnings on merchant -> 2nd warning restricts posting for 24h
    const w1 = await fetch(
      `${env.baseUrl}/api/admin/moderation/items/product/${product.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          action: 'quarantine',
          issueWarning: true,
          moderationNote: 'إنذار أول',
        }),
      }
    );
    assert.equal(w1.status, 200);

    const w2 = await fetch(
      `${env.baseUrl}/api/admin/moderation/items/product/${product.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          action: 'reject',
          issueWarning: true,
          moderationNote: 'إنذار ثاني وتقييد النشر',
        }),
      }
    );
    assert.equal(w2.status, 200);

    // Restricted merchant receives 403 when trying to publish
    const blockedPublish = await fetch(`${env.baseUrl}/api/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        storeId: store.id,
        title: 'منتج جديد أثناء التقييد',
        description: 'محاولة نشر بعد الإنذار الثاني',
        price: 4500,
      }),
    });
    assert.equal(blockedPublish.status, 403);

    // Admin adds custom banned word -> customer haraj submission using that word is rejected
    const setRes = await fetch(`${env.baseUrl}/api/admin/moderation/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        enabled: true,
        autoQuarantineReportThreshold: 3,
        customBannedKeywords: ['مادة_محظورة_جديدة'],
      }),
    });
    assert.equal(setRes.status, 200);

    const customBannedRes = await fetch(`${env.baseUrl}/api/haraj/listings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${c1Token}`,
      },
      body: JSON.stringify({
        title: 'عرض مادة_محظورة_جديدة للتجربة',
        description: 'وصف كامل للعنصر الممنوع المضاف من الإدارة',
        category: 'other',
        condition: 'new',
        price: 5000,
        governorate: 'أمانة العاصمة',
        district: 'السبعين',
      }),
    });
    assert.equal(customBannedRes.status, 400);
  } finally {
    await env.cleanup();
  }
});
