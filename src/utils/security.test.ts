import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createPlatformApp } from '../../server/app';
import { hashPassword } from '../../server/security';

async function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasla-sec-test-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const sessionSecret = 'wasla-test-secret-minimum-32-bytes-key!!';

  const { app, db } = createPlatformApp({
    dbFilePath,
    sessionSecret,
    firebaseTokenVerifier: async (token: string) => {
      if (token === 'valid-firebase-customer-token') {
        return {
          uid: 'fb-uid-cust-1',
          email: 'customer.fb@wasla-dev.local',
          email_verified: true,
        };
      }
      return null;
    },
  });

  // Seed strong test passwords cleanly for non-admin fixtures
  const cust = db.users.find((u) => u.id === 'usr-customer-1');
  if (cust) {
    cust.passwordHash = hashPassword('CustPass#2026');
    cust.mustResetPassword = false;
    cust.uid = 'fb-uid-cust-1';
    cust.email = 'customer.fb@wasla-dev.local';
  }
  const drv = db.users.find((u) => u.id === 'usr-driver-1');
  if (drv) {
    drv.passwordHash = hashPassword('DriverPass#2026');
    drv.mustResetPassword = false;
    drv.walletBalance = 0; // Explicitly test zero-balance rejection
  }
  const merch = db.users.find((u) => u.id === 'usr-merchant-1');
  if (merch) {
    merch.passwordHash = hashPassword('MerchPass#2026');
    merch.mustResetPassword = false;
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

test('Security Integration Suite: Auth, RBAC, State Scoping, Wallet Escrow, OTP, Webhook, and Rate Limiting', async (t) => {
  const ctx = await startTestServer();
  t.after(async () => {
    await ctx.cleanup();
  });

  // 1. Unauthenticated /api/state returns 401; /api/public/catalog exposes only safe catalog
  const unauthState = await fetch(`${ctx.baseUrl}/api/state`);
  assert.equal(unauthState.status, 401);

  const pubCatalog = await fetch(`${ctx.baseUrl}/api/public/catalog`);
  assert.equal(pubCatalog.status, 200);
  const pubJson = (await pubCatalog.json()) as Record<string, unknown>;
  assert.ok(Array.isArray(pubJson.stores));
  assert.equal('users' in pubJson, false);
  assert.equal('orders' in pubJson, false);
  assert.equal('auditLogs' in pubJson, false);

  // 2. Spoofed x-actor-id and googleVerified are rejected with 401
  const spoofState = await fetch(`${ctx.baseUrl}/api/state`, {
    headers: { 'x-actor-id': 'usr-admin-1' },
  });
  assert.equal(spoofState.status, 401);

  const googleBypassRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'admin.demo',
      googleVerified: true,
    }),
  });
  assert.equal(googleBypassRes.status, 401);

  // Legacy/hardcoded admin credentials fail
  const legacyLoginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'admin.demo',
      password: ['abraheemz', '245222'].join(''),
    }),
  });
  assert.equal(legacyLoginRes.status, 401);

  const missingChallengeLoginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'admin.demo',
      otpCode: '123456',
    }),
  });
  assert.equal(missingChallengeLoginRes.status, 400);

  // 3. One-time Admin Bootstrap succeeds once and permanently locks on second attempt
  const bootStatus1 = await fetch(`${ctx.baseUrl}/api/auth/bootstrap-status`);
  const bootJson1 = (await bootStatus1.json()) as { needsAdminBootstrap: boolean };
  assert.equal(bootJson1.needsAdminBootstrap, true);

  const bootRes = await fetch(`${ctx.baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'admin.demo',
      password: 'AdminStrong#2026!',
    }),
  });
  assert.equal(bootRes.status, 200);
  const bootData = (await bootRes.json()) as {
    token: string;
    user: { id: string; role: string; passwordHash?: string; password?: string };
  };
  assert.ok(bootData.token);
  assert.equal(bootData.user.role, 'admin');
  assert.equal('passwordHash' in bootData.user, false);
  assert.equal('password' in bootData.user, false);

  const secondBootRes = await fetch(`${ctx.baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'HijackAdmin#2026!' }),
  });
  assert.equal(secondBootRes.status, 403);

  const bootStatus2 = await fetch(`${ctx.baseUrl}/api/auth/bootstrap-status`);
  const bootJson2 = (await bootStatus2.json()) as {
    needsAdminBootstrap: boolean;
    adminIdentifierHint?: string;
  };
  assert.equal(bootJson2.needsAdminBootstrap, false);
  assert.equal(bootJson2.adminIdentifierHint, undefined);

  const unauthResetBootRes = await fetch(`${ctx.baseUrl}/api/auth/reset-bootstrap`, {
    method: 'POST',
  });
  assert.equal(unauthResetBootRes.status, 401);

  // 4. Server-side Firebase ID token verification
  const badFbRes = await fetch(`${ctx.baseUrl}/api/auth/firebase-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: 'forged-token' }),
  });
  assert.equal(badFbRes.status, 401);

  const goodFbRes = await fetch(`${ctx.baseUrl}/api/auth/firebase-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: 'valid-firebase-customer-token' }),
  });
  assert.equal(goodFbRes.status, 200);
  const fbData = (await goodFbRes.json()) as { token: string };
  const customerToken = fbData.token;

  // 5. Role-scoped /api/state hides other users & auditLogs from customer
  const custStateRes = await fetch(`${ctx.baseUrl}/api/state`, {
    headers: { Authorization: `Bearer ${customerToken}` },
  });
  assert.equal(custStateRes.status, 200);
  const custState = (await custStateRes.json()) as {
    users: Array<{ id: string }>;
    auditLogs: unknown[];
  };
  assert.equal(custState.users.length, 1);
  assert.equal(custState.users[0].id, 'usr-customer-1');
  assert.equal(custState.auditLogs.length, 0);

  // Customer cannot escalate privileges or edit admin/staff routes
  const selfEscalateRes = await fetch(`${ctx.baseUrl}/api/users/usr-customer-1`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${customerToken}`,
    },
    body: JSON.stringify({ role: 'admin', walletBalance: 999999 }),
  });
  assert.equal(selfEscalateRes.status, 403);

  const adminRegRes = await fetch(`${ctx.baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Attacker',
      phone: '779998877',
      password: 'StrongPassword#2026',
      role: 'admin',
    }),
  });
  assert.equal(adminRegRes.status, 403);

  // 6. Driver Login, Zero-Balance Order Rejection, and Pending Wallet Topup Verification
  const drvLoginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: '775889900',
      password: 'DriverPass#2026',
    }),
  });
  assert.equal(drvLoginRes.status, 200);
  const drvLoginData = (await drvLoginRes.json()) as {
    token: string;
    user: { id: string; walletBalance: number };
  };
  const driverToken = drvLoginData.token;
  assert.equal(drvLoginData.user.walletBalance, 0);

  // Driver topup stays PENDING and wallet balance remains 0 until Finance verifies
  const topupRes = await fetch(`${ctx.baseUrl}/api/wallets/topup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${driverToken}`,
    },
    body: JSON.stringify({
      amount: 15000,
      walletProvider: 'jaib',
      referenceCode: 'JB-TOPUP-9988',
    }),
  });
  assert.equal(topupRes.status, 201);
  const topupJson = (await topupRes.json()) as {
    user: { walletBalance: number };
    transaction: { id: string; status: string };
    pendingVerification: boolean;
  };
  assert.equal(topupJson.pendingVerification, true);
  assert.equal(topupJson.transaction.status, 'pending');
  assert.equal(topupJson.user.walletBalance, 0);

  // Zero-balance driver tries to claim awaiting order -> rejected with exact Arabic error
  const awaitingOrder = ctx.db.orders.find(
    (o) => o.status === 'awaiting_driver' || o.status === 'merchant_confirmed'
  );
  assert.ok(awaitingOrder);
  const zeroAcceptRes = await fetch(
    `${ctx.baseUrl}/api/orders/${awaitingOrder.id}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${driverToken}`,
      },
      body: JSON.stringify({ status: 'driver_assigned' }),
    }
  );
  assert.equal(zeroAcceptRes.status, 400);
  const zeroAcceptJson = (await zeroAcceptRes.json()) as { error: string };
  assert.equal(zeroAcceptJson.error, 'عزز رصيدك في الموقع لاستلام الطلب');

  // Finance/Admin verifies topup -> walletBalance credited once; duplicate verify rejected
  const verifyTopupRes = await fetch(
    `${ctx.baseUrl}/api/transactions/${topupJson.transaction.id}/verify`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${bootData.token}` },
    }
  );
  assert.equal(verifyTopupRes.status, 200);
  const verifyTopupJson = (await verifyTopupRes.json()) as {
    creditedUser?: { walletBalance: number };
    transaction: { status: string };
  };
  assert.equal(verifyTopupJson.transaction.status, 'verified');
  assert.equal(verifyTopupJson.creditedUser?.walletBalance, 15000);

  const duplicateVerifyRes = await fetch(
    `${ctx.baseUrl}/api/transactions/${topupJson.transaction.id}/verify`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${bootData.token}` },
    }
  );
  assert.equal(duplicateVerifyRes.status, 400);

  // 7. Order IDOR: Unassigned driver cannot hijack GPS coordinates of another driver's order
  const otherDriverOrder = ctx.db.orders.find(
    (o) => o.driverId && o.driverId !== 'usr-driver-1'
  );
  if (otherDriverOrder) {
    const hijackGpsRes = await fetch(
      `${ctx.baseUrl}/api/orders/${otherDriverOrder.id}/location`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${driverToken}`,
        },
        body: JSON.stringify({ lat: 15.35, lng: 44.21, source: 'gps' }),
      }
    );
    assert.equal(hijackGpsRes.status, 403);
  }

  // 8. OTP Security: dispatch-confirm never verifies ownership & reset OTP rejected at login
  const otpReqRes = await fetch(`${ctx.baseUrl}/api/otp/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: '778889900', name: 'مستخدم اختبار', role: 'customer' }),
  });
  assert.equal(otpReqRes.status, 200);
  const otpReqJson = (await otpReqRes.json()) as { challengeId: string };
  assert.equal('code' in otpReqJson, false);

  const dispatchRes = await fetch(`${ctx.baseUrl}/api/otp/dispatch-confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone: '778889900',
      challengeId: otpReqJson.challengeId,
    }),
  });
  assert.equal(dispatchRes.status, 200);
  const dispatchJson = (await dispatchRes.json()) as { verified: boolean };
  assert.equal(dispatchJson.verified, false);

  // Admin OTP queue never exposes plaintext OTP codes
  const queueRes = await fetch(`${ctx.baseUrl}/api/admin/otp-queue`, {
    headers: { Authorization: `Bearer ${bootData.token}` },
  });
  assert.equal(queueRes.status, 200);
  const queueJson = (await queueRes.json()) as {
    queue: Array<Record<string, unknown>>;
  };
  assert.ok(queueJson.queue.length >= 1);
  assert.equal('code' in queueJson.queue[0], false);

  // 9. WhatsApp Webhook fails closed without valid HMAC signature
  const unsignedWebhookRes = await fetch(`${ctx.baseUrl}/api/webhooks/whatsapp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ entry: [] }),
  });
  assert.equal(unsignedWebhookRes.status, 401);

  // 10. Rate limiter returns 429 on repeated brute-force logins
  let hitRateLimit = false;
  for (let i = 0; i < 18; i++) {
    const r = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: '771112233',
        password: 'WrongPassword#99',
      }),
    });
    if (r.status === 429) {
      hitRateLimit = true;
      break;
    }
  }
  assert.equal(hitRateLimit, true);

  // 11. Public APK info endpoint + Admin config rejects unsafe APK URLs & serves valid https APK link
  const initialApkRes = await fetch(`${ctx.baseUrl}/api/app/apk-info`);
  assert.equal(initialApkRes.status, 200);
  const initialApkJson = (await initialApkRes.json()) as {
    available: boolean;
    packageId: string;
    webApkReady: boolean;
  };
  assert.equal(initialApkJson.packageId, 'com.kanzalyemen.app');
  assert.equal(initialApkJson.webApkReady, true);

  const badApkCfgRes = await fetch(`${ctx.baseUrl}/api/config`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bootData.token}`,
    },
    body: JSON.stringify({ apkDownloadUrl: 'javascript:alert(1)' }),
  });
  assert.equal(badApkCfgRes.status, 400);

  const verBeforeRes = await fetch(`${ctx.baseUrl}/api/sync/version`);
  assert.equal(verBeforeRes.status, 200);
  const verBeforeJson = (await verBeforeRes.json()) as { revision: number };
  assert.ok(verBeforeJson.revision >= 1);

  const goodApkCfgRes = await fetch(`${ctx.baseUrl}/api/config`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bootData.token}`,
    },
    body: JSON.stringify({
      apkDownloadUrl: 'https://cdn.example.com/kanz-al-yemen.apk',
    }),
  });
  assert.equal(goodApkCfgRes.status, 200);

  const verAfterRes = await fetch(`${ctx.baseUrl}/api/sync/version`);
  assert.equal(verAfterRes.status, 200);
  const verAfterJson = (await verAfterRes.json()) as { revision: number };
  assert.ok(verAfterJson.revision > verBeforeJson.revision);

  const updatedApkRes = await fetch(`${ctx.baseUrl}/api/app/apk-info`);
  assert.equal(updatedApkRes.status, 200);
  const updatedApkJson = (await updatedApkRes.json()) as {
    available: boolean;
    downloadUrl: string | null;
    source: string;
  };
  assert.equal(updatedApkJson.available, true);
  assert.equal(
    updatedApkJson.downloadUrl,
    'https://cdn.example.com/kanz-al-yemen.apk'
  );
  assert.equal(updatedApkJson.source, 'admin_config');

  // Direct APK download endpoint redirects (302) to verified HTTPS APK URL
  const redirectApkRes = await fetch(`${ctx.baseUrl}/api/app/download.apk`, {
    redirect: 'manual',
  });
  assert.equal(redirectApkRes.status, 302);
  assert.equal(
    redirectApkRes.headers.get('location'),
    'https://cdn.example.com/kanz-al-yemen.apk'
  );
});

test('APK Download Endpoint rejects missing/corrupted files and serves valid PK binary as Android APK attachment', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasla-apk-test-'));
  const apkPublicDir = path.join(tmpDir, 'public');
  fs.mkdirSync(apkPublicDir, { recursive: true });
  const dbFilePath = path.join(tmpDir, 'platform-db.json');

  const { app } = createPlatformApp({
    dbFilePath,
    apkPublicDir,
    sessionSecret: 'wasla-apk-test-secret-32-bytes-minimum!!',
    disableRateLimit: true,
  });

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  t.after(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        resolve();
      });
    });
  });

  // 1. Missing APK returns clean 404 JSON
  const missingRes = await fetch(`${baseUrl}/api/app/download.apk`);
  assert.equal(missingRes.status, 404);

  // 2. Corrupted/fake HTML file named .apk is rejected (never served to Android phones)
  const apkPath = path.join(apkPublicDir, 'kanz-al-yemen.apk');
  fs.writeFileSync(
    apkPath,
    '<!DOCTYPE html><html><body>Fake APK</body></html>'.repeat(4)
  );
  const corruptInfo = await fetch(`${baseUrl}/api/app/apk-info`);
  const corruptInfoJson = (await corruptInfo.json()) as { available: boolean };
  assert.equal(corruptInfoJson.available, false);
  const corruptDownload = await fetch(`${baseUrl}/api/app/download.apk`);
  assert.equal(corruptDownload.status, 404);

  // 3. Valid ZIP/APK PK\x03\x04 binary serves 200 with Android package MIME and attachment header
  const validZipBytes = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.alloc(256, 0x41),
  ]);
  fs.writeFileSync(apkPath, validZipBytes);

  const validInfo = await fetch(`${baseUrl}/api/app/apk-info`);
  const validInfoJson = (await validInfo.json()) as {
    available: boolean;
    downloadUrl: string | null;
    source: string;
  };
  assert.equal(validInfoJson.available, true);
  assert.equal(validInfoJson.downloadUrl, '/api/app/download.apk');
  assert.equal(validInfoJson.source, 'static_file');

  const downloadRes = await fetch(`${baseUrl}/api/app/download.apk`);
  assert.equal(downloadRes.status, 200);
  assert.match(
    downloadRes.headers.get('content-type') || '',
    /application\/vnd\.android\.package-archive/
  );
  assert.match(
    downloadRes.headers.get('content-disposition') || '',
    /kanz-al-yemen\.apk/
  );
  const downloadedBuf = Buffer.from(await downloadRes.arrayBuffer());
  assert.equal(downloadedBuf.length, validZipBytes.length);
  assert.equal(downloadedBuf[0], 0x50);
  assert.equal(downloadedBuf[1], 0x4b);
});

test('Free OTP Multi-Channel Flow: provider-info (no secrets), TextMeBot auto-dispatch, Firebase Phone verify, and Telegram Bot webhook', async (t) => {
  const prevEnv = {
    TEXTMEBOT_API_KEY: process.env.TEXTMEBOT_API_KEY,
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    TELEGRAM_BOT_USERNAME: process.env.TELEGRAM_BOT_USERNAME,
    TELEGRAM_WEBHOOK_SECRET: process.env.TELEGRAM_WEBHOOK_SECRET,
  };

  process.env.TEXTMEBOT_API_KEY = 'tmb-secret-test-key';
  process.env.TELEGRAM_BOT_TOKEN = '123456:telegram-secret-test';
  process.env.TELEGRAM_BOT_USERNAME = 'WaslaTestOtpBot';
  process.env.TELEGRAM_WEBHOOK_SECRET = 'tg-webhook-hmac-secret-test';

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasla-free-otp-test-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const fetchCalls: string[] = [];

  const { app } = createPlatformApp({
    dbFilePath,
    sessionSecret: 'wasla-free-otp-test-secret-32-bytes!!',
    disableRateLimit: true,
    firebaseTokenVerifier: async (token: string) => {
      if (token === 'valid-fb-phone-778889900') {
        return { uid: 'fb-phone-1', phone_number: '+967778889900' };
      }
      if (token === 'valid-fb-phone-other') {
        return { uid: 'fb-phone-2', phone_number: '+967771112233' };
      }
      return null;
    },
    otpFetchImpl: (async (url: string | URL | Request) => {
      fetchCalls.push(String(url));
      return new Response(JSON.stringify({ ok: true, status: 'sent' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch,
  });

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  t.after(async () => {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await new Promise<void>((resolve) => {
      server.close(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        resolve();
      });
    });
  });

  // 1. Public provider info exposes channel status without leaking any secrets
  const infoRes = await fetch(`${baseUrl}/api/otp/provider-info`);
  assert.equal(infoRes.status, 200);
  const infoText = await infoRes.text();
  assert.equal(infoText.includes('tmb-secret-test-key'), false);
  assert.equal(infoText.includes('telegram-secret-test'), false);
  assert.equal(infoText.includes('tg-webhook-hmac-secret-test'), false);
  const infoJson = JSON.parse(infoText) as {
    activeWhatsappProvider: string;
    whatsappAutoEnabled: boolean;
    telegramEnabled: boolean;
    telegramBotUsername: string;
    firebasePhoneEnabled: boolean;
  };
  assert.equal(infoJson.activeWhatsappProvider, 'textmebot');
  assert.equal(infoJson.whatsappAutoEnabled, true);
  assert.equal(infoJson.telegramEnabled, true);
  assert.equal(infoJson.telegramBotUsername, 'WaslaTestOtpBot');
  assert.equal(infoJson.firebasePhoneEnabled, true);

  // 2. OTP request dispatches automatically via TextMeBot and never leaks code
  const otpReqRes = await fetch(`${baseUrl}/api/otp/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: '778889900', name: 'سالم علي', role: 'customer' }),
  });
  assert.equal(otpReqRes.status, 200);
  const otpReqJson = (await otpReqRes.json()) as {
    challengeId: string;
    deliveryMode: string;
    autoDispatched: boolean;
    telegramUrl: string | null;
  };
  assert.equal('code' in otpReqJson, false);
  assert.equal(otpReqJson.deliveryMode, 'textmebot');
  assert.equal(otpReqJson.autoDispatched, true);
  assert.ok(otpReqJson.telegramUrl?.includes(otpReqJson.challengeId));
  assert.ok(fetchCalls.some((u) => u.includes('api.textmebot.com')));

  // 3. Firebase Phone verify rejects invalid token & phone mismatch, accepts matching phone
  const badFbRes = await fetch(`${baseUrl}/api/otp/firebase-phone-verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idToken: 'invalid-token',
      phone: '778889900',
      challengeId: otpReqJson.challengeId,
    }),
  });
  assert.equal(badFbRes.status, 401);

  const missingChallengeFbRes = await fetch(`${baseUrl}/api/otp/firebase-phone-verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idToken: 'valid-fb-phone-778889900',
      phone: '778889900',
    }),
  });
  assert.equal(missingChallengeFbRes.status, 400);

  const mismatchFbRes = await fetch(`${baseUrl}/api/otp/firebase-phone-verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idToken: 'valid-fb-phone-other',
      phone: '778889900',
      challengeId: otpReqJson.challengeId,
    }),
  });
  assert.equal(mismatchFbRes.status, 401);

  const goodFbRes = await fetch(`${baseUrl}/api/otp/firebase-phone-verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idToken: 'valid-fb-phone-778889900',
      phone: '778889900',
      challengeId: otpReqJson.challengeId,
      purpose: 'register',
    }),
  });
  assert.equal(goodFbRes.status, 200);
  const goodFbJson = (await goodFbRes.json()) as { verified: boolean };
  assert.equal(goodFbJson.verified, true);

  const statusAfterFb = await fetch(`${baseUrl}/api/otp/status?phone=778889900`);
  const statusAfterFbJson = (await statusAfterFb.json()) as { verified: boolean };
  assert.equal(statusAfterFbJson.verified, true);

  // 4. Telegram webhook fails closed without secret token, verifies phone via shared contact
  const tgOtpReqRes = await fetch(`${baseUrl}/api/otp/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: '774445566', name: 'أحمد صالح', role: 'customer' }),
  });
  const tgOtpReqJson = (await tgOtpReqRes.json()) as { challengeId: string };

  const unsignedTgRes = await fetch(`${baseUrl}/api/webhooks/telegram`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { chat: { id: 9001 }, text: `/start ${tgOtpReqJson.challengeId}` } }),
  });
  assert.equal(unsignedTgRes.status, 401);

  const startTgRes = await fetch(`${baseUrl}/api/webhooks/telegram`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-telegram-bot-api-secret-token': 'tg-webhook-hmac-secret-test',
    },
    body: JSON.stringify({
      message: {
        chat: { id: 9001 },
        from: { id: 9001, first_name: 'أحمد' },
        text: `/start ${tgOtpReqJson.challengeId}`,
      },
    }),
  });
  assert.equal(startTgRes.status, 200);

  const contactTgRes = await fetch(`${baseUrl}/api/webhooks/telegram`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-telegram-bot-api-secret-token': 'tg-webhook-hmac-secret-test',
    },
    body: JSON.stringify({
      message: {
        chat: { id: 9001 },
        from: { id: 9001, first_name: 'أحمد' },
        contact: { phone_number: '+967774445566', user_id: 9001 },
      },
    }),
  });
  assert.equal(contactTgRes.status, 200);

  const tgStatusRes = await fetch(`${baseUrl}/api/otp/status?phone=774445566`);
  const tgStatusJson = (await tgStatusRes.json()) as { verified: boolean };
  assert.equal(tgStatusJson.verified, true);
});

test('Admin and platform support phone numbers persist across server reloads without legacy overwrite', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasla-phone-persist-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const sessionSecret = 'wasla-phone-persist-secret-32-bytes!!';

  t.after(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  // Instance 1: bootstrap admin, update admin phone + platform config phone
  const inst1 = createPlatformApp({
    dbFilePath,
    sessionSecret,
    disableRateLimit: true,
  });
  const srv1 = await new Promise<import('node:http').Server>((resolve) => {
    const s = inst1.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base1 = `http://127.0.0.1:${(srv1.address() as AddressInfo).port}`;

  try {
    const bootRes = await fetch(`${base1}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'owner.admin',
        password: 'OwnerStrong#2026!',
      }),
    });
    assert.equal(bootRes.status, 200);
    const bootJson = (await bootRes.json()) as {
      token: string;
      user: { id: string };
    };

    const profRes = await fetch(
      `${base1}/api/users/${bootJson.user.id}/profile`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bootJson.token}`,
        },
        body: JSON.stringify({
          phone: '770338281',
          walletNumber: '770338281',
        }),
      }
    );
    assert.equal(profRes.status, 200);

    const cfgRes = await fetch(`${base1}/api/config`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bootJson.token}`,
      },
      body: JSON.stringify({
        supportWhatsappNumber: '967770338281',
        platformJaibAccount: '770338281',
        platformOneCashAccount: '770338281',
      }),
    });
    assert.equal(cfgRes.status, 200);
  } finally {
    await new Promise<void>((resolve) => srv1.close(() => resolve()));
  }

  // Instance 2: reload DB from disk and verify values are preserved
  const inst2 = createPlatformApp({
    dbFilePath,
    sessionSecret,
    disableRateLimit: true,
  });
  const adminAfterReload = inst2.db.users.find((u) => u.role === 'admin');
  assert.equal(adminAfterReload?.phone, '770338281');
  assert.equal(adminAfterReload?.walletNumber, '770338281');
  assert.equal(inst2.db.config.supportWhatsappNumber, '967770338281');
  assert.equal(inst2.db.config.platformJaibAccount, '770338281');
  assert.equal(inst2.db.config.platformOneCashAccount, '770338281');
});

test('Admin can configure OTP gateway securely without leaking keys AND issue 6-digit activation code for WhatsApp registration verification', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasla-otp-admin-'));
  const dbFilePath = path.join(tempDir, 'db.json');
  const sessionSecret = 'test-otp-admin-secret-32chars!';
  const dispatchedUrls: string[] = [];

  const mockFetch = (async (input: string | URL | Request) => {
    dispatchedUrls.push(String(input));
    return new Response('OK', { status: 200 });
  }) as typeof fetch;

  const { app } = createPlatformApp({
    dbFilePath,
    sessionSecret,
    disableRateLimit: true,
    otpFetchImpl: mockFetch,
  });

  const srv = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;

  try {
    const bootRes = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'owner.admin',
        password: 'OwnerStrong#2026!',
      }),
    });
    assert.equal(bootRes.status, 200);
    const { token: adminToken } = (await bootRes.json()) as { token: string };

    // 1. User requests OTP in manual mode -> Admin issues 6-digit code & user verifies cleanly without needing dispatch-confirm first
    const req1Res = await fetch(`${baseUrl}/api/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: '779112233',
        name: 'عادل السالمي',
        role: 'customer',
      }),
    });
    assert.equal(req1Res.status, 200);
    const req1Json = (await req1Res.json()) as {
      challengeId: string;
      autoDispatched: boolean;
    };
    assert.equal(req1Json.autoDispatched, false);

    // Public queue never leaks plaintext code
    const queueRes = await fetch(`${baseUrl}/api/admin/otp-queue`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(queueRes.status, 200);
    const queueJson = (await queueRes.json()) as {
      queue: Array<Record<string, unknown>>;
    };
    assert.equal('code' in queueJson.queue[0], false);

    // Admin issues fresh 6-digit code + WhatsApp reply link
    const issueRes = await fetch(`${baseUrl}/api/admin/otp/779112233/issue-code`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(issueRes.status, 200);
    const issueJson = (await issueRes.json()) as {
      code: string;
      challengeId: string;
      replyWithCodeWhatsappUrl: string;
    };
    assert.match(issueJson.code, /^\d{6}$/);
    assert.ok(issueJson.replyWithCodeWhatsappUrl.startsWith('https://wa.me/967779112233?text='));
    assert.ok(
      decodeURIComponent(issueJson.replyWithCodeWhatsappUrl).includes(issueJson.code)
    );

    // User enters the 6-digit code -> verified directly!
    const verifyRes = await fetch(`${baseUrl}/api/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: '779112233',
        code: issueJson.code,
        challengeId: issueJson.challengeId,
        purpose: 'register',
      }),
    });
    assert.equal(verifyRes.status, 200);
    const verifyJson = (await verifyRes.json()) as { verified: boolean };
    assert.equal(verifyJson.verified, true);

    // 2. Admin saves runtime TextMeBot API key via /api/admin/otp-settings -> masked on GET, never leaked publicly
    const saveSettingsRes = await fetch(`${baseUrl}/api/admin/otp-settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        textMeBotApiKey: 'runtime-secret-tmb-999',
      }),
    });
    assert.equal(saveSettingsRes.status, 200);
    const settingsText = await saveSettingsRes.text();
    assert.equal(settingsText.includes('runtime-secret-tmb-999'), false);
    const settingsJson = JSON.parse(settingsText) as {
      hasTextMeBotKey: boolean;
      whatsappAutoEnabled: boolean;
    };
    assert.equal(settingsJson.hasTextMeBotKey, true);
    assert.equal(settingsJson.whatsappAutoEnabled, true);

    // Public bootstrap/provider-info never leaks the saved API key
    const bootPublicText = await (await fetch(`${baseUrl}/api/bootstrap`)).text();
    assert.equal(bootPublicText.includes('runtime-secret-tmb-999'), false);

    // Subsequent OTP request automatically dispatches via TextMeBot!
    const req2Res = await fetch(`${baseUrl}/api/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: '779445566',
        name: 'خالد محمد',
        role: 'merchant',
      }),
    });
    assert.equal(req2Res.status, 200);
    const req2Json = (await req2Res.json()) as {
      autoDispatched: boolean;
      deliveryMode: string;
    };
    assert.equal(req2Json.autoDispatched, true);
    assert.equal(req2Json.deliveryMode, 'textmebot');
    assert.ok(dispatchedUrls.some((u) => u.includes('api.textmebot.com/send.php')));
  } finally {
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
});

test('Categories System Integration: Public Exposure, Admin Main & Subcategory CRUD, RBAC, Store Linking, and Persistence', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasla-cats-test-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const sessionSecret = 'wasla-cats-secret-minimum-32-bytes-key!!';
  t.after(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const boot = createPlatformApp({
    dbFilePath,
    sessionSecret,
    disableRateLimit: true,
  });
  const srv = await new Promise<import('node:http').Server>((resolve) => {
    const s = boot.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;

  try {
    // 1. Public catalog includes active main and subcategories
    const pubRes = await fetch(`${baseUrl}/api/public/catalog`);
    assert.equal(pubRes.status, 200);
    const pubJson = (await pubRes.json()) as {
      categories: Array<{ id: string; parentId: string | null; name: string }>;
    };
    assert.ok(Array.isArray(pubJson.categories));
    assert.ok(pubJson.categories.some((c) => c.id === 'cat-coffee' && c.parentId === null));
    assert.ok(
      pubJson.categories.some((c) => c.id === 'sub-coffee-harazi' && c.parentId === 'cat-coffee')
    );

    // Bootstrap Admin & login as Customer
    const adminBoot = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'admin.demo',
        password: 'AdminCats#2026Strong',
      }),
    });
    assert.equal(adminBoot.status, 200);
    const { token: adminToken } = (await adminBoot.json()) as { token: string };

    const cust = boot.db.users.find((u) => u.id === 'usr-customer-1')!;
    cust.passwordHash = hashPassword('CustCats#2026');
    cust.mustResetPassword = false;
    const custLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'customer.demo',
        password: 'CustCats#2026',
      }),
    });
    const { token: custToken } = (await custLogin.json()) as { token: string };

    // 2. Non-admin customer is blocked (403) from creating categories
    const custCreateRes = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        name: 'قسم غير مصرح',
        parentId: null,
      }),
    });
    assert.equal(custCreateRes.status, 403);

    // 3. Admin creates Main Category + Subcategory
    const createMainRes = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: 'صيدلية ومستلزمات طبية',
        parentId: null,
        vendorType: 'store',
        sortOrder: 7,
      }),
    });
    assert.equal(createMainRes.status, 201);
    const { category: newMain } = (await createMainRes.json()) as {
      category: { id: string; name: string };
    };

    const createSubRes = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: 'أدوية وفيتامينات',
        parentId: newMain.id,
        sortOrder: 1,
      }),
    });
    assert.equal(createSubRes.status, 201);
    const { category: newSub } = (await createSubRes.json()) as {
      category: { id: string; parentId: string };
    };
    assert.equal(newSub.parentId, newMain.id);

    // 4. Link a store to the new Main + Subcategory, then rename Subcategory -> Store reflects updated name
    const linkStoreRes = await fetch(`${baseUrl}/api/stores/st-2`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        categoryId: newMain.id,
        subCategoryId: newSub.id,
      }),
    });
    assert.equal(linkStoreRes.status, 200);
    const { store: linkedStore } = (await linkStoreRes.json()) as {
      store: { category: string; subCategory: string; categoryId: string; subCategoryId: string };
    };
    assert.equal(linkedStore.categoryId, newMain.id);
    assert.equal(linkedStore.subCategoryId, newSub.id);
    assert.equal(linkedStore.subCategory, 'أدوية وفيتامينات');

    const renameSubRes = await fetch(`${baseUrl}/api/categories/${newSub.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: 'مكملات وعناية طبية',
      }),
    });
    assert.equal(renameSubRes.status, 200);
    assert.equal(
      boot.db.stores.find((s) => s.id === 'st-2')?.subCategory,
      'مكملات وعناية طبية'
    );

    // 5. Hiding Main Category hides both Main & Subcategory from public catalog
    const hideMainRes = await fetch(`${baseUrl}/api/categories/${newMain.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ active: false }),
    });
    assert.equal(hideMainRes.status, 200);

    const pubAfterHide = (await (await fetch(`${baseUrl}/api/public/catalog`)).json()) as {
      categories: Array<{ id: string }>;
    };
    assert.equal(pubAfterHide.categories.some((c) => c.id === newMain.id), false);
    assert.equal(pubAfterHide.categories.some((c) => c.id === newSub.id), false);

    // Re-enable and verify reload persistence
    await fetch(`${baseUrl}/api/categories/${newMain.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ active: true }),
    });
  } finally {
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }

  // Reload DB from disk and verify custom Main & Subcategories persisted
  const reloaded = createPlatformApp({ dbFilePath, sessionSecret });
  assert.ok(reloaded.db.categories.some((c) => c.name === 'صيدلية ومستلزمات طبية'));
  assert.ok(reloaded.db.categories.some((c) => c.name === 'مكملات وعناية طبية'));
});

test('Merchant Category Permissions Integration: Merchant can create missing Main & Subcategories when adding products unless revoked by Admin', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasla-merch-cat-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const sessionSecret = 'wasla-merch-cat-secret-min-32-bytes-key!';

  const boot = createPlatformApp({ dbFilePath, sessionSecret });
  const srv = await new Promise<import('node:http').Server>((resolve) => {
    const s = boot.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = srv.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const adminBoot = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'admin.demo',
        password: 'AdminMerchCat#2026',
      }),
    });
    assert.equal(adminBoot.status, 200);
    const { token: adminToken } = (await adminBoot.json()) as { token: string };

    const merch = boot.db.users.find((u) => u.id === 'usr-merchant-1')!;
    merch.passwordHash = hashPassword('MerchCat#2026');
    merch.mustResetPassword = false;
    const merchLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'merchant.coffee',
        password: 'MerchCat#2026',
      }),
    });
    assert.equal(merchLogin.status, 200);
    const { token: merchToken, user: merchUser } = (await merchLogin.json()) as {
      token: string;
      user: { permissions: string[] };
    };
    assert.ok(merchUser.permissions.includes('manage_merchant_categories'));

    // 1. Merchant creates a new Main Category and Subcategory (even if trying to set active:false, server forces active:true)
    const createMainRes = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        name: 'مستلزمات التخييم والسفر',
        parentId: null,
        active: false,
      }),
    });
    assert.equal(createMainRes.status, 201);
    const { category: createdMain } = (await createMainRes.json()) as {
      category: { id: string; active: boolean; name: string };
    };
    assert.equal(createdMain.active, true);

    const createSubRes = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        name: 'مواقد وأدوات القهوة البرية',
        parentId: createdMain.id,
      }),
    });
    assert.equal(createSubRes.status, 201);
    const { category: createdSub } = (await createSubRes.json()) as {
      category: { id: string; parentId: string; name: string };
    };
    assert.equal(createdSub.parentId, createdMain.id);

    // 2. Merchant creates a product assigned to the newly added Main & Subcategory
    const addProdRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        storeId: 'st-1',
        title: 'عدة تحضير قهوة برية كاملة',
        description: 'مناسبة للرحلات والمخيمات',
        price: 18500,
        unitLabel: 'طقم',
        categoryId: createdMain.id,
        subCategoryId: createdSub.id,
        isService: false,
      }),
    });
    assert.equal(addProdRes.status, 201);
    const { product: addedProd } = (await addProdRes.json()) as {
      product: { category: string; subCategory: string; categoryId: string; subCategoryId: string };
    };
    assert.equal(addedProd.categoryId, createdMain.id);
    assert.equal(addedProd.subCategoryId, createdSub.id);
    assert.equal(addedProd.category, 'مستلزمات التخييم والسفر');
    assert.equal(addedProd.subCategory, 'مواقد وأدوات القهوة البرية');

    // 3. Merchant CANNOT edit or delete categories globally (403, requires manage_catalog)
    const editCatRes = await fetch(`${baseUrl}/api/categories/${createdMain.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({ name: 'تعديل غير مصرح' }),
    });
    assert.equal(editCatRes.status, 403);

    const delCatRes = await fetch(`${baseUrl}/api/categories/${createdSub.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${merchToken}` },
    });
    assert.equal(delCatRes.status, 403);

    // 4. Admin revokes manage_merchant_categories from merchant role -> merchant gets 403 on POST /api/categories
    const revokeRes = await fetch(`${baseUrl}/api/config/role-permissions`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        roleEntryPermissions: {
          merchant: ['merchant_portal', 'edit_own_profile'],
        },
        requireAdminApprovalForAll: true,
        applyToExisting: true,
      }),
    });
    assert.equal(revokeRes.status, 200);

    const blockedAfterRevoke = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        name: 'قسم بعد سحب الصلاحية',
        parentId: null,
      }),
    });
    assert.equal(blockedAfterRevoke.status, 403);
  } finally {
    await new Promise<void>((resolve) => srv.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});


