import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createPlatformApp, type RealtimeBroadcastEvent } from '../../server/app';
import {
  hashPassword,
  sanitizeInputDeep,
  sanitizePlainText,
  validateMoneyAmount,
} from '../../server/security';
import {
  computePaymentAndTaxReport,
  getActivePaymentMethods,
  mergePaymentMethods,
  validatePaymentMethodInput,
} from './paymentMethodsEngine';
import { buildAdminFinancialExcelBytes } from './excelExport';
import {
  DEFAULT_AI_ASSISTANT_SETTINGS,
  DEFAULT_AI_PERSONAS,
  buildCatalogSummaryForAi,
  buildTtsStyleDirective,
  mergeAiAssistantSettings,
  parseAiAssistantJson,
  resolveActiveAiPersona,
  sanitizeAiAssistantSettingsInput,
  sanitizeAiConversationHistory,
  splitArabicTextForTts,
  validateAiImageAttachment,
} from './kanzAiHelpers';
import {
  STORE_LAYOUT_PRESETS,
  STORE_TEMPLATE_PACKS,
  STORE_THEME_PRESETS,
  STORE_TYPE_PRESETS,
  applyStoreTemplatePack,
  resolveStoreLayout,
  resolveStoreTemplatePack,
  resolveStoreTheme,
  resolveStoreType,
  sanitizeStoreStyleInput,
} from './storeThemeEngine';
import {
  ADMIN_WORKSPACE_MODE_PRESETS,
  APP_SHELL_MODE_PRESETS,
  HARAJ_LAYOUT_PRESETS,
  MARKETPLACE_COMBO_PRESETS,
  PLATFORM_CARD_STYLE_PRESETS,
  PLATFORM_EXPERIENCE_PRESETS,
  PLATFORM_SURFACE_THEME_PRESETS,
  REAL_ESTATE_LAYOUT_PRESETS,
  STOREFRONT_PALETTE_PRESETS,
  STOREFRONT_STYLE_PRESETS,
  STORES_SECTION_LAYOUT_PRESETS,
  TRANSPORT_LAYOUT_PRESETS,
  resolveAdminWorkspaceMode,
  resolveAppShellMode,
  resolveHarajLayoutMode,
  resolvePlatformCardStyle,
  resolvePlatformSurfaceTheme,
  resolveRealEstateLayoutMode,
  resolveStorefrontColorPalette,
  resolveStorefrontDisplayStyle,
  resolveStoresSectionLayout,
  resolveTransportLayoutMode,
  sanitizeStorefrontPresentationSettings,
} from './storefrontLayoutEngine';
import {
  DEFAULT_SITE_CONTENT,
  mergeSiteContent,
  sanitizeSiteContentInput,
} from './siteContentEngine';
import { INITIAL_COMMISSION_CONFIG } from '../data/seedData';
import type { PlatformCategory, PlatformOrder, WalletTransaction } from '../types/platform';
import {
  DEFAULT_CATEGORY_FALLBACK_IMAGE,
  resolveCategoryLiveImage,
} from './categoryEngine';

async function startKanzTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-upgrades-test-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const sessionSecret = 'kanz-test-secret-minimum-32-bytes-key!!';
  const realtimeEvents: RealtimeBroadcastEvent[] = [];

  const { app, db } = createPlatformApp({
    dbFilePath,
    sessionSecret,
    disableRateLimit: true,
    onRealtimeEvent: (evt) => {
      realtimeEvents.push(evt);
    },
  });

  const cust = db.users.find((u) => u.id === 'usr-customer-1');
  if (cust) {
    cust.passwordHash = hashPassword('CustPass#2026');
    cust.mustResetPassword = false;
    cust.walletBalance = 100000;
  }
  const drv = db.users.find((u) => u.id === 'usr-driver-1');
  if (drv) {
    drv.passwordHash = hashPassword('DriverPass#2026');
    drv.mustResetPassword = false;
    drv.walletBalance = 20000;
    drv.isOnline = true;
    drv.governorate = 'أمانة العاصمة';
    drv.district = 'السبعين';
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
    realtimeEvents,
    cleanup: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          fs.rmSync(tmpDir, { recursive: true, force: true });
          resolve();
        });
      }),
  };
}

test('Payment methods engine merges defaults, filters inactive, validates codes, and computes tax breakdown', () => {
  const merged = mergePaymentMethods(undefined, INITIAL_COMMISSION_CONFIG);
  assert.ok(merged.length >= 6);
  assert.ok(merged.some((m) => m.code === 'jaib' && m.active));

  const disabledOne = merged.map((m) =>
    m.code === 'jaib' ? { ...m, active: false } : m
  );
  const activeOnly = getActivePaymentMethods(disabledOne);
  assert.equal(activeOnly.some((m) => m.code === 'jaib'), false);

  const dupResult = validatePaymentMethodInput(
    { code: 'jaib', nameAr: 'جيب مكرر' },
    { isEdit: false, existingMethods: merged }
  );
  assert.equal(dupResult.ok, false);

  const okNew = validatePaymentMethodInput(
    {
      code: 'cac_bank',
      nameAr: 'كاك بنك',
      accountNumber: '100200300',
      supportedCurrencies: ['YER', 'SAR'],
      active: true,
    },
    { isEdit: false, existingMethods: merged }
  );
  assert.equal(okNew.ok, true);
  if (okNew.ok) {
    assert.equal(okNew.method.code, 'cac_bank');
    assert.deepEqual(okNew.method.supportedCurrencies, ['YER', 'SAR']);
  }

  const sampleOrders = [
    {
      id: 'ord-test-1',
      trackingCode: 'KNZ-101',
      status: 'delivered',
      paymentMethod: 'onecash',
      createdAt: '2026-01-10T00:00:00.000Z',
      financials: {
        totalCustomerPayable: 12000,
        totalPlatformRevenue: 1000,
        merchantNetPayout: 9500,
        driverNetEarnings: 1500,
      },
    },
  ] as unknown as PlatformOrder[];
  const sampleTxs = [
    {
      id: 'tx-test-1',
      walletProvider: 'onecash',
      status: 'verified',
      amount: 12000,
      txType: 'escrow_hold',
      referenceCode: 'REF-1',
      fromUser: 'عميل',
      toUser: 'منصة كنز اليمن',
      createdAt: '2026-01-10T00:00:00.000Z',
    },
  ] as unknown as WalletTransaction[];

  const report = computePaymentAndTaxReport(
    sampleOrders,
    sampleTxs,
    { ...INITIAL_COMMISSION_CONFIG, taxVatPercent: 5 },
    merged
  );
  assert.equal(report.totalOrdersCount, 1);
  assert.equal(report.totalPlatformCommission, 1000);
  assert.equal(report.totalEstimatedTax, 50);
  assert.equal(report.netRevenueAfterTax, 950);
});

test('Excel XLSX export generates valid ZIP archive header with PK\\x03\\x04 signature', () => {
  const bytes = buildAdminFinancialExcelBytes({
    orders: [],
    transactions: [],
    config: { ...INITIAL_COMMISSION_CONFIG, taxVatPercent: 5 },
  });
  assert.ok(bytes.length > 500);
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);
});

test('AI helpers parse structured JSON (including alias keys) and strip unsafe tags', () => {
  const parsed = parseAiAssistantJson(
    '```json\n{"answer":"أهلاً <script>alert(1)</script>","recommendedItems":[{"kind":"real_estate","id":"ad-1","title":"شقة مفروشة <b>صنعاء</b>","subtitle":"السبعين","price":150000,"reason":"مناسبة للميزانية"}]}\n```'
  );
  assert.ok(!parsed.reply.includes('<script>'));
  assert.equal(parsed.matches.length, 1);
  assert.equal(parsed.matches[0].kind, 'real_estate');
  assert.equal(parsed.matches[0].id, 'ad-1');
  assert.equal(parsed.matches[0].price, 150000);

  const summary = buildCatalogSummaryForAi({
    stores: [],
    products: [],
    realEstateAds: [],
    harajListings: [],
  });
  assert.deepEqual(summary, {
    stores: [],
    products: [],
    realEstate: [],
    haraj: [],
  });
});

test('AI helpers sanitize multi-turn history, validate multimodal image attachments, and parse suggestedActions/followUpChips', () => {
  const history = sanitizeAiConversationHistory(
    [
      { role: 'user', text: 'مرحباً <script>alert(1)</script>' },
      { role: 'assistant', text: 'أهلاً بك في كنز اليمن' },
      { role: 'user', text: '   ' },
      null,
      { role: 'model', text: 'عرض متاح' },
    ],
    2
  );
  assert.equal(history.length, 2);
  assert.equal(history[0].role, 'model');
  assert.equal(history[1].role, 'model');

  const validImg = validateAiImageAttachment(
    'image/jpeg',
    'data:image/jpeg;base64,' + 'A'.repeat(64)
  );
  assert.equal(validImg.valid, true);
  if (validImg.valid) {
    assert.equal(validImg.attachment.mimeType, 'image/jpeg');
    assert.equal(validImg.attachment.data, 'A'.repeat(64));
  }

  const badMime = validateAiImageAttachment('image/svg+xml', 'A'.repeat(64));
  assert.equal(badMime.valid, false);

  const badBase64 = validateAiImageAttachment('image/png', 'not-valid!@#');
  assert.equal(badBase64.valid, false);

  const oversized = validateAiImageAttachment('image/webp', 'A'.repeat(2_900_000));
  assert.equal(oversized.valid, false);

  const withActions = parseAiAssistantJson(
    JSON.stringify({
      reply: 'تم العثور على طلبك النشط',
      matches: [],
      suggestedActions: [
        { type: 'inspect_order', label: 'تتبع الطلب الآن', orderId: 'ord-1' },
        { type: 'navigate', label: 'قسم غير معروف', section: 'invalid_sec' },
      ],
      followUpChips: ['كم رسوم التوصيل؟', '<b>تغيير</b> الميزانية', 'سؤال ثالث', 'سؤال رابع'],
    })
  );
  assert.equal(withActions.suggestedActions?.length, 2);
  assert.equal(withActions.suggestedActions?.[0].type, 'inspect_order');
  assert.equal(withActions.suggestedActions?.[0].orderId, 'ord-1');
  assert.equal(withActions.suggestedActions?.[1].section, undefined);
  assert.equal(withActions.followUpChips?.length, 3);
  assert.equal(withActions.followUpChips?.[1], 'تغيير الميزانية');
});

test('Security sanitizers strip XSS, prototype pollution keys, and reject invalid money amounts', () => {
  const clean = sanitizePlainText('<script>bad()</script>مرحباً javascript:alert(1)');
  assert.ok(!clean.includes('<script>'));
  assert.ok(!clean.toLowerCase().includes('javascript:'));
  assert.ok(clean.includes('مرحباً'));

  const deep = sanitizeInputDeep(
    JSON.parse('{"name":"<b>علي</b>","__proto__":{"polluted":true},"nested":{"constructor":"x","note":"<i>سليم</i>"}}')
  ) as Record<string, unknown>;
  assert.equal(deep.name, 'علي');
  assert.equal(Object.prototype.hasOwnProperty.call(deep, '__proto__'), false);
  assert.equal(
    Object.prototype.hasOwnProperty.call(deep.nested as Record<string, unknown>, 'constructor'),
    false
  );
  assert.equal((deep.nested as Record<string, unknown>).note, 'سليم');

  assert.equal(validateMoneyAmount(-50).valid, false);
  assert.equal(validateMoneyAmount(0).valid, false);
  assert.equal(validateMoneyAmount(0, { allowZero: true }).valid, true);
  assert.equal(validateMoneyAmount(Number.NaN).valid, false);
  assert.equal(validateMoneyAmount(Number.POSITIVE_INFINITY).valid, false);
  assert.deepEqual(validateMoneyAmount(2500.5), { valid: true, value: 2500.5 });
});

test('HTTP Integration: Payment CRUD + disabling blocks checkout, awaiting_driver auto-dispatch, RealEstate verify, AI route auth/503', async (t) => {
  const ctx = await startKanzTestServer();
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  t.after(async () => {
    if (prevGeminiKey !== undefined) {
      process.env.GEMINI_API_KEY = prevGeminiKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
    await ctx.cleanup();
  });

  // 1. Bootstrap & Login as Admin (Abraheemz)
  const bootRes = await fetch(`${ctx.baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'Abraheemz',
      password: 'KanzAdmin#2026!',
    }),
  });
  assert.equal(bootRes.status, 200);
  const bootData = (await bootRes.json()) as { token: string; user: { role: string } };
  assert.equal(bootData.user.role, 'admin');
  const adminToken = bootData.token;

  // 2. Unauthenticated AI request returns 401; authenticated without GEMINI_API_KEY succeeds via Sovereign Local,
  //    and switching a domain to cloud_gemini without GEMINI_API_KEY returns 503
  const aiUnauth = await fetch(`${ctx.baseUrl}/api/ai/assistant`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'semantic_search', prompt: 'شقة مفروشة' }),
  });
  assert.equal(aiUnauth.status, 401);

  const aiSovRes = await fetch(`${ctx.baseUrl}/api/ai/assistant`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ mode: 'semantic_search', prompt: 'شقة مفروشة في صنعاء' }),
  });
  assert.equal(aiSovRes.status, 200);
  const aiSovJson = (await aiSovRes.json()) as { engineUsed?: string };
  assert.equal(aiSovJson.engineUsed, 'sovereign_local');

  const switchCloudRes = await fetch(`${ctx.baseUrl}/api/ai/private-model`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      interfaceRouting: { storefront: 'cloud_gemini' },
    }),
  });
  assert.equal(switchCloudRes.status, 200);

  const aiNoKey = await fetch(`${ctx.baseUrl}/api/ai/assistant`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ interfaceDomain: 'storefront', mode: 'semantic_search', prompt: 'شقة مفروشة في صنعاء' }),
  });
  assert.equal(aiNoKey.status, 503);
  const aiNoKeyJson = (await aiNoKey.json()) as { aiConfigured?: boolean };
  assert.equal(aiNoKeyJson.aiConfigured, false);

  const aiStatusUnauth = await fetch(`${ctx.baseUrl}/api/ai/status`);
  assert.equal(aiStatusUnauth.status, 401);

  const aiStatusRes = await fetch(`${ctx.baseUrl}/api/ai/status`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(aiStatusRes.status, 200);
  const aiStatusJson = (await aiStatusRes.json()) as { aiConfigured?: boolean; model?: string };
  assert.equal(aiStatusJson.aiConfigured, false);
  assert.equal(aiStatusJson.model, 'gemini-4-hydrogen');

  const badImageRes = await fetch(`${ctx.baseUrl}/api/ai/assistant`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      mode: 'image_lookup',
      prompt: 'ابحث بهذه الصورة',
      imageMimeType: 'image/svg+xml',
      imageBase64: 'A'.repeat(64),
    }),
  });
  assert.equal(badImageRes.status, 400);

  // 3. Payment Methods CRUD + Disable blocks customer order
  const createPmRes = await fetch(`${ctx.baseUrl}/api/admin/payment-methods`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      code: 'tadhamon_pay',
      nameAr: 'محفظة تضامن باي',
      accountNumber: '771122334',
      supportedCurrencies: ['YER'],
      active: true,
    }),
  });
  assert.equal(createPmRes.status, 201);

  const disableJaibRes = await fetch(`${ctx.baseUrl}/api/admin/payment-methods/pm-jaib`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ active: false }),
  });
  assert.equal(disableJaibRes.status, 200);

  // Customer login
  const custUser = ctx.db.users.find((u) => u.id === 'usr-customer-1');
  const merchUser = ctx.db.users.find((u) => u.id === 'usr-merchant-1');
  assert.ok(custUser && merchUser);

  const custLoginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: custUser.phone, password: 'CustPass#2026' }),
  });
  assert.equal(custLoginRes.status, 200);
  const custLoginJson = (await custLoginRes.json()) as { token: string };
  const custToken = custLoginJson.token;

  const sampleStore = ctx.db.stores[0];
  const sampleProduct = ctx.db.products.find((p) => p.storeId === sampleStore.id);
  assert.ok(sampleStore && sampleProduct);

  // Order using disabled 'jaib' must fail with 400
  const blockedOrderRes = await fetch(`${ctx.baseUrl}/api/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${custToken}`,
    },
    body: JSON.stringify({
      customerName: 'عميل الاختبار',
      customerPhone: custUser.phone,
      storeId: sampleStore.id,
      dropoffGovernorate: sampleStore.governorate,
      dropoffDistrict: sampleStore.district,
      dropoffAddress: 'شارع الزبيري',
      items: [
        {
          productId: sampleProduct.id,
          title: sampleProduct.title,
          qty: 1,
          unitPrice: sampleProduct.price,
        },
      ],
      paymentMethod: 'jaib',
      paymentReference: 'REF-DISABLED',
      payFromWallet: false,
    }),
  });
  assert.equal(blockedOrderRes.status, 400);

  // Order using active 'onecash' transfer starts in pending_review
  const validOrderRes = await fetch(`${ctx.baseUrl}/api/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${custToken}`,
    },
    body: JSON.stringify({
      customerName: 'عميل الاختبار',
      customerPhone: custUser.phone,
      storeId: sampleStore.id,
      dropoffGovernorate: sampleStore.governorate,
      dropoffDistrict: sampleStore.district,
      dropoffAddress: 'شارع الزبيري',
      items: [
        {
          productId: sampleProduct.id,
          title: sampleProduct.title,
          qty: 1,
          unitPrice: sampleProduct.price,
        },
      ],
      paymentMethod: 'onecash',
      paymentReference: 'REF-ONECASH-123',
      payFromWallet: false,
    }),
  });
  assert.equal(validOrderRes.status, 201);
  const { order: createdOrder } = (await validOrderRes.json()) as { order: PlatformOrder };

  // Admin verifies incoming escrow transfer
  const verifyPayRes = await fetch(`${ctx.baseUrl}/api/orders/${createdOrder.id}/verify-payment`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ approved: true }),
  });
  assert.equal(verifyPayRes.status, 200);
  const dbOrder = ctx.db.orders.find((o) => o.id === createdOrder.id);
  assert.ok(dbOrder);
  dbOrder.status = 'merchant_confirmed';

  // 4. Merchant marks order awaiting_driver -> auto-dispatches DirectTransportRequest & WS event
  const merchLoginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: merchUser.phone, password: 'MerchPass#2026' }),
  });
  assert.equal(merchLoginRes.status, 200);
  const { token: merchToken } = (await merchLoginRes.json()) as { token: string };

  const dispatchRes = await fetch(`${ctx.baseUrl}/api/orders/${createdOrder.id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merchToken}`,
    },
    body: JSON.stringify({ status: 'awaiting_driver' }),
  });
  assert.equal(dispatchRes.status, 200);
  const linkedTransport = ctx.db.directTransportRequests.find(
    (tr) => tr.linkedOrderId === createdOrder.id
  );
  assert.ok(linkedTransport, 'Expected auto-created DirectTransportRequest linked to order');
  assert.ok(
    ctx.realtimeEvents.some(
      (e) =>
        e.type === 'transport:dispatched' ||
        (e.type === 'notification:new' &&
          (e.payload as { type?: string } | undefined)?.type === 'transport:dispatched')
    ),
    'Expected transport:dispatched realtime WS event'
  );

  // 5. Real estate ad verified toggle
  if (ctx.db.realEstateAds.length > 0) {
    const ad = ctx.db.realEstateAds[0];
    const verifyRes = await fetch(
      `${ctx.baseUrl}/api/admin/real-estate/${encodeURIComponent(ad.id)}/verify`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ verified: true }),
      }
    );
    assert.equal(verifyRes.status, 200);
    const verifyJson = (await verifyRes.json()) as { ad: { verified?: boolean } };
    assert.equal(verifyJson.ad.verified, true);
  }
});

test('AI voice & Yemeni persona helpers merge defaults, sanitize XSS, normalize invalid voices/dialects, and build directives', () => {
  const merged = mergeAiAssistantSettings(undefined);
  assert.equal(merged.activePersonaId, 'yemeni-sanaani-hakim');
  assert.equal(merged.voiceName, 'Charon');
  assert.equal(merged.dialect, 'sanaani');
  assert.ok(merged.personas.length >= 5);

  const sanitized = sanitizeAiAssistantSettingsInput(
    {
      activePersonaId: 'custom-aden-1',
      voiceName: 'InvalidVoice' as unknown as 'Charon',
      dialect: 'invalid_dialect' as unknown as 'sanaani',
      ttsModel: 'gemini-3.8-flash-lite-tts',
      personas: [
        {
          id: 'custom-aden-1',
          name: '<b>أبو</b> سالم <script>alert(1)</script>',
          roleTitle: 'مستشار عدن',
          dialect: 'adeni',
          voiceName: 'Kore',
          ttsStylePrompt: 'Warm Adeni voice <script>bad()</script>',
          systemPromptAddon: 'تحدث بلهجة عدنية لطيفة',
          greetingText: 'يا هلا ومرحبا فيك',
          speechRate: 1.8, // clamped to 1.35
        },
      ],
    },
    DEFAULT_AI_ASSISTANT_SETTINGS
  );
  assert.equal(sanitized.activePersonaId, 'custom-aden-1');
  assert.equal(sanitized.ttsModel, 'gemini-3.8-flash-lite-tts');
  assert.equal(sanitized.personas.length, 1);
  assert.ok(!sanitized.personas[0].name.includes('<script>'));
  assert.equal(sanitized.personas[0].speechRate, 1.35);
  assert.equal(sanitized.voiceName, 'Kore');
  assert.equal(sanitized.dialect, 'adeni');

  const resolved = resolveActiveAiPersona(sanitized);
  assert.equal(resolved.persona.id, 'custom-aden-1');
  assert.equal(resolved.voiceName, 'Kore');
  assert.equal(resolved.dialect, 'adeni');

  const directive = buildTtsStyleDirective({
    dialect: 'hadhrami',
    personaStylePrompt: 'Trustworthy Hadhrami merchant',
  });
  assert.ok(directive.includes('Hadhrami'));
  assert.ok(directive.includes('Trustworthy Hadhrami merchant'));
});

test('HTTP Integration: /api/ai/tts auth/validation/503 and Admin PUT /api/config switching active Yemeni persona', async (t) => {
  const ctx = await startKanzTestServer();
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  t.after(async () => {
    if (prevGeminiKey !== undefined) {
      process.env.GEMINI_API_KEY = prevGeminiKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
    await ctx.cleanup();
  });

  const bootRes = await fetch(`${ctx.baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'Abraheemz',
      password: 'KanzAdmin#2026!',
    }),
  });
  assert.equal(bootRes.status, 200);
  const { token: adminToken } = (await bootRes.json()) as { token: string };

  // 1. Unauthenticated /api/ai/tts returns 401
  const ttsUnauth = await fetch(`${ctx.baseUrl}/api/ai/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'حياك الله في كنز اليمن' }),
  });
  assert.equal(ttsUnauth.status, 401);

  // 2. Empty/short text returns 400
  const ttsBadText = await fetch(`${ctx.baseUrl}/api/ai/tts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ text: 'أ' }),
  });
  assert.equal(ttsBadText.status, 400);

  // 3. Without GEMINI_API_KEY, report the actual Piper or Arabic cloud fallback (or 502 if offline)
  const ttsFreeRes = await fetch(`${ctx.baseUrl}/api/ai/tts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ text: 'حياك الله يا غالي في كنز اليمن', speechRate: 1.15 }),
  });
  assert.ok(ttsFreeRes.status === 200 || ttsFreeRes.status === 502);
  if (ttsFreeRes.status === 200) {
    const ttsFreeJson = (await ttsFreeRes.json()) as {
      engine?: string;
      audioBase64?: string;
      speechRate?: number;
      localNeural?: boolean;
    };
    assert.ok(
      ttsFreeJson.engine === 'piper_neural_local' ||
        ttsFreeJson.engine === 'arabic_cloud_tts'
    );
    if (ttsFreeJson.engine === 'piper_neural_local') {
      assert.equal(ttsFreeJson.localNeural, true);
    }
    assert.ok((ttsFreeJson.audioBase64 || '').length > 500);
    assert.equal(ttsFreeJson.speechRate, 1.15);
  }

  // 4. Admin updates aiAssistantSettings via PUT /api/config to Noor Al-Adeniya + custom persona
  const customPersonas = [
    ...DEFAULT_AI_PERSONAS,
    {
      id: 'yemeni-custom-ibb',
      name: 'العم ناصر الإبي',
      roleTitle: 'مرشد المنتجات الريفية',
      dialect: 'taizi' as const,
      voiceName: 'Puck' as const,
      ttsStylePrompt: 'Friendly Yemeni merchant from Ibb',
      systemPromptAddon: 'تحدث بلهجة ريفية يمنية محببة',
      greetingText: 'أهلاً ومرحباً بكم في كنز اليمن',
      speechRate: 1.05,
    },
  ];

  const putCfgRes = await fetch(`${ctx.baseUrl}/api/config`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      aiAssistantSettings: {
        ...DEFAULT_AI_ASSISTANT_SETTINGS,
        activePersonaId: 'yemeni-adeni-noor',
        voiceName: 'Kore',
        dialect: 'adeni',
        ttsModel: 'gemini-3.8-flash-lite-tts',
        personas: customPersonas,
      },
    }),
  });
  assert.equal(putCfgRes.status, 200);

  // 5. Verify GET /api/ai/status & GET /api/state reflect the saved Yemeni persona & voice
  const statusRes = await fetch(`${ctx.baseUrl}/api/ai/status`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(statusRes.status, 200);
  const statusJson = (await statusRes.json()) as {
    ttsModel?: string;
    activePersonaId?: string;
    activePersonaName?: string;
    activeVoiceName?: string;
    activeDialect?: string;
  };
  assert.equal(statusJson.activePersonaId, 'yemeni-adeni-noor');
  assert.equal(statusJson.activePersonaName, 'نور العدنية');
  assert.equal(statusJson.activeVoiceName, 'Kore');
  assert.equal(statusJson.activeDialect, 'adeni');
  assert.equal(statusJson.ttsModel, 'gemini-3.8-flash-lite-tts');

  const stateRes = await fetch(`${ctx.baseUrl}/api/state`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(stateRes.status, 200);
  const stateJson = (await stateRes.json()) as {
    config: { aiAssistantSettings?: { personas?: { id: string }[] } };
  };
  assert.ok(
    stateJson.config.aiAssistantSettings?.personas?.some(
      (p) => p.id === 'yemeni-custom-ibb'
    )
  );

  const previousKeyFile = process.env.KANZ_GEMINI_API_KEY_FILE;
  const testKeyFile = path.join(
    os.tmpdir(),
    `kanz-gemini-api-key-${process.pid}-${Date.now()}`
  );
  const testGeminiKey = 'AIzaSyDUMMY_TEST_ONLY_KEY_1234567890';
  process.env.KANZ_GEMINI_API_KEY_FILE = testKeyFile;
  try {
    const keyStatusUnauth = await fetch(`${ctx.baseUrl}/api/ai/gemini-key`);
    assert.equal(keyStatusUnauth.status, 401);

    const saveGeminiKeyRes = await fetch(`${ctx.baseUrl}/api/ai/gemini-key`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ apiKey: testGeminiKey }),
    });
    assert.equal(saveGeminiKeyRes.status, 200);
    const savedKeyStatus = (await saveGeminiKeyRes.json()) as {
      configured: boolean;
      source: string;
      maskedKeyHint?: string;
    };
    assert.equal(savedKeyStatus.configured, true);
    assert.equal(savedKeyStatus.source, 'saved');
    assert.equal(savedKeyStatus.maskedKeyHint, `...${testGeminiKey.slice(-4)}`);
    assert.ok(!JSON.stringify(savedKeyStatus).includes(testGeminiKey));
    assert.equal(fs.readFileSync(testKeyFile, 'utf8').trim(), testGeminiKey);
    assert.equal(fs.statSync(testKeyFile).mode & 0o077, 0);

    const activatedStatusRes = await fetch(`${ctx.baseUrl}/api/ai/status`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const activatedStatus = (await activatedStatusRes.json()) as {
      geminiTtsAvailable?: boolean;
    };
    assert.equal(activatedStatus.geminiTtsAvailable, true);

    const clearGeminiKeyRes = await fetch(`${ctx.baseUrl}/api/ai/gemini-key`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ clearApiKey: true }),
    });
    assert.equal(clearGeminiKeyRes.status, 200);
    assert.equal(fs.existsSync(testKeyFile), false);
  } finally {
    try {
      await fetch(`${ctx.baseUrl}/api/ai/gemini-key`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ clearApiKey: true }),
      });
    } catch {
      // The server cleanup below handles an unavailable test server.
    }
    if (previousKeyFile === undefined) delete process.env.KANZ_GEMINI_API_KEY_FILE;
    else process.env.KANZ_GEMINI_API_KEY_FILE = previousKeyFile;
    fs.rmSync(testKeyFile, { force: true });
  }
});

test('splitArabicTextForTts splits long Arabic text cleanly across sentences/words within limit', () => {
  assert.deepEqual(splitArabicTextForTts('حياك الله في كنز اليمن'), [
    'حياك الله في كنز اليمن',
  ]);

  const multiSentence =
    'حياك الله يا غالي في منصة كنز اليمن! لدينا عسل دوعني فاخر وبن يفاعي أصيل. التوصيل متاح لجميع المحافظات اليمنية، وبأسعار شفافة ومضمونة.';
  const chunks = splitArabicTextForTts(multiSentence, 60);
  assert.ok(chunks.length >= 2 && chunks.length <= 4);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 60);
  }

  const veryLongWord = 'أ'.repeat(400);
  const longChunks = splitArabicTextForTts(veryLongWord, 120);
  assert.ok(longChunks.length >= 3 && longChunks.length <= 4);
  for (const chunk of longChunks) {
    assert.ok(chunk.length <= 120);
  }
});

test('storeThemeEngine resolves presets, defaults, and sanitizes XSS in tagline', () => {
  assert.ok(STORE_TYPE_PRESETS.length >= 7);
  assert.ok(STORE_THEME_PRESETS.length >= 6);
  assert.ok(STORE_LAYOUT_PRESETS.length >= 5);

  const craftDefault = resolveStoreType(undefined, 'craftsman');
  assert.equal(craftDefault.id, 'craft_services');

  const fallbackTheme = resolveStoreTheme('nonexistent-theme');
  assert.equal(fallbackTheme.id, 'emerald_heritage');

  const fallbackLayout = resolveStoreLayout('nonexistent-layout');
  assert.equal(fallbackLayout.id, 'grid_cards');

  const sanitized = sanitizeStoreStyleInput({
    storeType: 'boutique_luxury',
    displayTheme: 'invalid_theme',
    displayLayout: 'invalid_layout',
    tagline: '<b>بن</b> وعسل <script>alert(1)</script> فاخر',
  });
  assert.equal(sanitized.storeType, 'boutique_luxury');
  assert.equal(sanitized.displayTheme, 'mocha_luxury');
  assert.equal(sanitized.displayLayout, 'editorial_showcase');
  assert.equal(sanitized.tagline, 'بن وعسل alert(1) فاخر');
  assert.ok(!sanitized.tagline.includes('<script>'));
});

test('HTTP Integration: /api/ai/tts/arabic & merchant POST /api/stores + PATCH /api/stores/:id', async (t) => {
  const ctx = await startKanzTestServer();
  t.after(async () => {
    await ctx.cleanup();
  });

  const merchUser = ctx.db.users.find((u) => u.id === 'usr-merchant-1');
  const custUser = ctx.db.users.find((u) => u.id === 'usr-customer-1');
  assert.ok(merchUser && custUser);

  const merchLoginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: merchUser.phone,
      password: 'MerchPass#2026',
    }),
  });
  assert.equal(merchLoginRes.status, 200);
  const { token: merchToken } = (await merchLoginRes.json()) as { token: string };

  const custLoginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: custUser.phone,
      password: 'CustPass#2026',
    }),
  });
  assert.equal(custLoginRes.status, 200);
  const { token: custToken } = (await custLoginRes.json()) as { token: string };

  // 1. /api/ai/status announces arabicFallbackAvailable: true
  const statusRes = await fetch(`${ctx.baseUrl}/api/ai/status`, {
    headers: { Authorization: `Bearer ${merchToken}` },
  });
  assert.equal(statusRes.status, 200);
  const statusJson = (await statusRes.json()) as { arabicFallbackAvailable?: boolean };
  assert.equal(statusJson.arabicFallbackAvailable, true);

  // 2. /api/ai/tts/arabic auth & validation
  const ttsUnauth = await fetch(`${ctx.baseUrl}/api/ai/tts/arabic`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'حياك الله' }),
  });
  assert.equal(ttsUnauth.status, 401);

  const ttsShort = await fetch(`${ctx.baseUrl}/api/ai/tts/arabic`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merchToken}`,
    },
    body: JSON.stringify({ text: 'ا' }),
  });
  assert.equal(ttsShort.status, 400);

  const ttsLive = await fetch(`${ctx.baseUrl}/api/ai/tts/arabic`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merchToken}`,
    },
    body: JSON.stringify({ text: 'حياك الله يا غالي في متجر كنز اليمن' }),
  });
  assert.equal(ttsLive.status, 200);
  const ttsLiveJson = (await ttsLive.json()) as {
    audioBase64?: string;
    clips?: string[];
    mimeType?: string;
    engine?: string;
  };
  assert.equal(ttsLiveJson.mimeType, 'audio/mpeg');
  assert.equal(ttsLiveJson.engine, 'arabic_cloud_tts');
  assert.ok((ttsLiveJson.audioBase64 || '').length > 1000);
  assert.ok((ttsLiveJson.clips || []).length >= 1);

  // 3. Customer cannot create a store (403)
  const custCreateRes = await fetch(`${ctx.baseUrl}/api/stores`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${custToken}`,
    },
    body: JSON.stringify({
      name: 'متجر عميل ممنوع',
      governorate: 'أمانة العاصمة',
      district: 'السبعين',
    }),
  });
  assert.equal(custCreateRes.status, 403);

  // 4. Merchant creates a custom themed store with boutique_luxury + mocha_luxury + editorial_showcase
  const merchCreateRes = await fetch(`${ctx.baseUrl}/api/stores`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merchToken}`,
    },
    body: JSON.stringify({
      name: 'محمصة ومناحل سبأ',
      tagline: 'أجود أنواع البن اليمني والعسل الملكي',
      description: 'متجر متخصص في البن الخولاني والعسل الدوعني الفاخر.',
      governorate: 'أمانة العاصمة',
      district: 'السبعين',
      category: 'العسل والبن والتمور',
      storeType: 'boutique_luxury',
      displayTheme: 'mocha_luxury',
      displayLayout: 'editorial_showcase',
      deliveryMinutes: 30,
    }),
  });
  assert.equal(merchCreateRes.status, 201);
  const { store: createdStore } = (await merchCreateRes.json()) as {
    store: {
      id: string;
      ownerId: string;
      name: string;
      storeType?: string;
      displayTheme?: string;
      displayLayout?: string;
      tagline?: string;
    };
  };
  assert.equal(createdStore.ownerId, merchUser.id);
  assert.equal(createdStore.storeType, 'boutique_luxury');
  assert.equal(createdStore.displayTheme, 'mocha_luxury');
  assert.equal(createdStore.displayLayout, 'editorial_showcase');
  assert.equal(createdStore.tagline, 'أجود أنواع البن اليمني والعسل الملكي');

  // Owner membership added
  const ownerMembership = ctx.db.storeMembers.find(
    (m) => m.storeId === createdStore.id && m.userId === merchUser.id
  );
  assert.ok(ownerMembership);
  assert.equal(ownerMembership.storeRole, 'owner');

  // 5. Merchant updates layout to table_wholesale via PATCH /api/stores/:id
  const patchRes = await fetch(`${ctx.baseUrl}/api/stores/${createdStore.id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merchToken}`,
    },
    body: JSON.stringify({
      displayLayout: 'table_wholesale',
      displayTheme: 'slate_modern',
    }),
  });
  assert.equal(patchRes.status, 200);
  const { store: patchedStore } = (await patchRes.json()) as {
    store: { displayLayout?: string; displayTheme?: string };
  };
  assert.equal(patchedStore.displayLayout, 'table_wholesale');
  assert.equal(patchedStore.displayTheme, 'slate_modern');

  // Verify persisted in /api/state
  const stateRes = await fetch(`${ctx.baseUrl}/api/state`, {
    headers: { Authorization: `Bearer ${merchToken}` },
  });
  assert.equal(stateRes.status, 200);
  const stateJson = (await stateRes.json()) as {
    stores: { id: string; displayLayout?: string; displayTheme?: string }[];
  };
  const persisted = stateJson.stores.find((s) => s.id === createdStore.id);
  assert.ok(persisted);
  assert.equal(persisted.displayLayout, 'table_wholesale');
  assert.equal(persisted.displayTheme, 'slate_modern');
});

test('Storefront layout engine provides 5 styles, 5 palettes, 4 stores layouts, 5 combos, and safe fallbacks', () => {
  assert.equal(STOREFRONT_STYLE_PRESETS.length, 5);
  assert.equal(STOREFRONT_PALETTE_PRESETS.length, 5);
  assert.equal(STORES_SECTION_LAYOUT_PRESETS.length, 4);
  assert.equal(MARKETPLACE_COMBO_PRESETS.length, 5);

  assert.equal(resolveStorefrontDisplayStyle('sidebar_catalog').id, 'sidebar_catalog');
  assert.equal(resolveStorefrontDisplayStyle('invalid_x').id, 'classic_heritage');

  assert.equal(resolveStorefrontColorPalette('aden_coastal').id, 'aden_coastal');
  assert.equal(resolveStorefrontColorPalette('clean_daylight').isLightHero, true);
  assert.equal(resolveStorefrontColorPalette('unknown_pal').id, 'kanz_emerald');

  assert.equal(resolveStoresSectionLayout('horizontal_strips').id, 'horizontal_strips');
  assert.equal(resolveStoresSectionLayout('unknown_lay').id, 'grid_4');

  const sanitized = sanitizeStorefrontPresentationSettings({
    storefrontDisplayStyle: 'executive_minimal',
    storefrontColorPalette: 'royal_mocha',
    storesSectionLayout: 'carousel_scroll',
    defaultCatalogLayout: 'compact_menu',
    showHeroSection: false,
    showCategoryBar: true,
    allowVisitorLayoutSwitch: false,
  });
  assert.equal(sanitized.storefrontDisplayStyle, 'executive_minimal');
  assert.equal(sanitized.storefrontColorPalette, 'royal_mocha');
  assert.equal(sanitized.storesSectionLayout, 'carousel_scroll');
  assert.equal(sanitized.defaultCatalogLayout, 'compact_menu');
  assert.equal(sanitized.showHeroSection, false);
  assert.equal(sanitized.showCategoryBar, true);
  assert.equal(sanitized.allowVisitorLayoutSwitch, false);

  const merged = mergeSiteContent({
    storefrontDisplayStyle: 'directory_compact',
    storefrontColorPalette: 'obsidian_gold',
    storesSectionLayout: 'grid_2_wide',
    defaultCatalogLayout: 'table_wholesale',
  });
  assert.equal(merged.storefrontDisplayStyle, 'directory_compact');
  assert.equal(merged.storefrontColorPalette, 'obsidian_gold');
  assert.equal(merged.storesSectionLayout, 'grid_2_wide');
  assert.equal(merged.defaultCatalogLayout, 'table_wholesale');

  const reSanitized = sanitizeSiteContentInput(
    { storefrontDisplayStyle: 'invalid', showHeroSection: false },
    DEFAULT_SITE_CONTENT
  );
  assert.equal(reSanitized.storefrontDisplayStyle, 'classic_heritage');
  assert.equal(reSanitized.showHeroSection, false);
});

test('HTTP integration: Admin updates public marketplace layout & palette via PUT /api/config and customers receive it', async (t) => {
  const ctx = await startKanzTestServer();
  t.after(async () => {
    await ctx.cleanup();
  });

  const bootRes = await fetch(`${ctx.baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'Abraheemz',
      password: 'KanzAdmin#2026!',
    }),
  });
  assert.equal(bootRes.status, 200);
  const { token: adminToken } = (await bootRes.json()) as { token: string };

  const custUser = ctx.db.users.find((u) => u.id === 'usr-customer-1');
  assert.ok(custUser);
  const custLoginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: custUser.phone, password: 'CustPass#2026' }),
  });
  assert.equal(custLoginRes.status, 200);
  const { token: custToken } = (await custLoginRes.json()) as { token: string };

  const putRes = await fetch(`${ctx.baseUrl}/api/config`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      siteContent: {
        ...DEFAULT_SITE_CONTENT,
        storefrontDisplayStyle: 'sidebar_catalog',
        storefrontColorPalette: 'aden_coastal',
        storesSectionLayout: 'horizontal_strips',
        defaultCatalogLayout: 'compact_menu',
        showHeroSection: true,
        showCategoryBar: true,
        allowVisitorLayoutSwitch: false,
      },
    }),
  });
  assert.equal(putRes.status, 200);
  const putJson = (await putRes.json()) as {
    config: {
      siteContent?: {
        storefrontDisplayStyle?: string;
        storefrontColorPalette?: string;
        storesSectionLayout?: string;
        defaultCatalogLayout?: string;
        allowVisitorLayoutSwitch?: boolean;
      };
    };
  };
  assert.equal(putJson.config.siteContent?.storefrontDisplayStyle, 'sidebar_catalog');
  assert.equal(putJson.config.siteContent?.storefrontColorPalette, 'aden_coastal');
  assert.equal(putJson.config.siteContent?.storesSectionLayout, 'horizontal_strips');
  assert.equal(putJson.config.siteContent?.defaultCatalogLayout, 'compact_menu');
  assert.equal(putJson.config.siteContent?.allowVisitorLayoutSwitch, false);

  // Verify public unauthenticated GET /api/public/catalog and authenticated customer GET /api/state return updated presentation
  const publicCatalogRes = await fetch(`${ctx.baseUrl}/api/public/catalog`);
  assert.equal(publicCatalogRes.status, 200);
  const publicCatalog = (await publicCatalogRes.json()) as {
    config: {
      siteContent?: { storefrontDisplayStyle?: string; storefrontColorPalette?: string };
    };
  };
  assert.equal(publicCatalog.config.siteContent?.storefrontDisplayStyle, 'sidebar_catalog');
  assert.equal(publicCatalog.config.siteContent?.storefrontColorPalette, 'aden_coastal');

  const custStateRes = await fetch(`${ctx.baseUrl}/api/state`, {
    headers: { Authorization: `Bearer ${custToken}` },
  });
  assert.equal(custStateRes.status, 200);
  const custState = (await custStateRes.json()) as {
    config: {
      siteContent?: {
        storesSectionLayout?: string;
        defaultCatalogLayout?: string;
      };
    };
  };
  assert.equal(custState.config.siteContent?.storesSectionLayout, 'horizontal_strips');
  assert.equal(custState.config.siteContent?.defaultCatalogLayout, 'compact_menu');
});

test('Platform interface architecture provides 4 shell modes, 5 global themes, 4 card styles, 2 admin modes, section layouts, and 6 presets', () => {
  assert.equal(APP_SHELL_MODE_PRESETS.length, 4);
  assert.equal(PLATFORM_SURFACE_THEME_PRESETS.length, 5);
  assert.equal(PLATFORM_CARD_STYLE_PRESETS.length, 4);
  assert.equal(ADMIN_WORKSPACE_MODE_PRESETS.length, 2);
  assert.equal(HARAJ_LAYOUT_PRESETS.length, 3);
  assert.equal(REAL_ESTATE_LAYOUT_PRESETS.length, 3);
  assert.equal(TRANSPORT_LAYOUT_PRESETS.length, 2);
  assert.equal(PLATFORM_EXPERIENCE_PRESETS.length, 6);

  assert.equal(resolveAppShellMode('floating_dock').id, 'floating_dock');
  assert.equal(resolveAppShellMode('bad_shell').id, 'sidebar_rail');

  assert.equal(resolvePlatformSurfaceTheme('obsidian_dark').isDark, true);
  assert.equal(resolvePlatformSurfaceTheme('bad_theme').id, 'porcelain_pro');

  assert.equal(resolvePlatformCardStyle('editorial_sharp').radiusPx, 8);
  assert.equal(resolvePlatformCardStyle('bad_card').id, 'soft_modern');

  assert.equal(resolveAdminWorkspaceMode('grouped_tabs').id, 'grouped_tabs');
  assert.equal(resolveAdminWorkspaceMode('bad_admin').id, 'categorized_sidebar');

  assert.equal(resolveHarajLayoutMode('gallery_bento').id, 'gallery_bento');
  assert.equal(resolveHarajLayoutMode('bad_haraj').id, 'modern_cards');

  assert.equal(resolveRealEstateLayoutMode('comparison_rows').id, 'comparison_rows');
  assert.equal(resolveRealEstateLayoutMode('bad_re').id, 'property_grid');

  assert.equal(resolveTransportLayoutMode('compact_dispatch').id, 'compact_dispatch');
  assert.equal(resolveTransportLayoutMode('bad_tr').id, 'split_cockpit');

  const sanitized = sanitizeStorefrontPresentationSettings({
    appShellMode: 'command_bar',
    platformSurfaceTheme: 'obsidian_dark',
    platformCardStyle: 'glass_elevated',
    adminWorkspaceMode: 'grouped_tabs',
    harajLayoutMode: 'compact_list',
    realEstateLayoutMode: 'split_showcase',
    transportLayoutMode: 'compact_dispatch',
  });
  assert.equal(sanitized.appShellMode, 'command_bar');
  assert.equal(sanitized.platformSurfaceTheme, 'obsidian_dark');
  assert.equal(sanitized.platformCardStyle, 'glass_elevated');
  assert.equal(sanitized.adminWorkspaceMode, 'grouped_tabs');
  assert.equal(sanitized.harajLayoutMode, 'compact_list');
  assert.equal(sanitized.realEstateLayoutMode, 'split_showcase');
  assert.equal(sanitized.transportLayoutMode, 'compact_dispatch');

  const merged = mergeSiteContent({
    appShellMode: 'floating_dock',
    platformSurfaceTheme: 'coastal_glass',
  });
  assert.equal(merged.appShellMode, 'floating_dock');
  assert.equal(merged.platformSurfaceTheme, 'coastal_glass');
  assert.equal(DEFAULT_SITE_CONTENT.appShellMode, 'sidebar_rail');
  assert.equal(DEFAULT_SITE_CONTENT.platformSurfaceTheme, 'porcelain_pro');
});

test('HTTP integration: Admin updates platform shell, dark surface theme, card geometry & section layouts via PUT /api/config', async (t) => {
  const ctx = await startKanzTestServer();
  t.after(async () => {
    await ctx.cleanup();
  });

  const bootRes = await fetch(`${ctx.baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'Abraheemz',
      password: 'KanzAdmin#2026!',
    }),
  });
  assert.equal(bootRes.status, 200);
  const { token: adminToken } = (await bootRes.json()) as { token: string };

  const custUser = ctx.db.users.find((u) => u.id === 'usr-customer-1');
  assert.ok(custUser);
  const custLoginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: custUser.phone, password: 'CustPass#2026' }),
  });
  assert.equal(custLoginRes.status, 200);
  const { token: custToken } = (await custLoginRes.json()) as { token: string };

  const putRes = await fetch(`${ctx.baseUrl}/api/config`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      siteContent: {
        ...DEFAULT_SITE_CONTENT,
        appShellMode: 'floating_dock',
        platformSurfaceTheme: 'obsidian_dark',
        platformCardStyle: 'glass_elevated',
        adminWorkspaceMode: 'grouped_tabs',
        harajLayoutMode: 'gallery_bento',
        realEstateLayoutMode: 'comparison_rows',
        transportLayoutMode: 'compact_dispatch',
      },
    }),
  });
  assert.equal(putRes.status, 200);

  const pubRes = await fetch(`${ctx.baseUrl}/api/public/catalog`);
  assert.equal(pubRes.status, 200);
  const pubJson = (await pubRes.json()) as {
    config: {
      siteContent?: {
        appShellMode?: string;
        platformSurfaceTheme?: string;
        platformCardStyle?: string;
        adminWorkspaceMode?: string;
        harajLayoutMode?: string;
        realEstateLayoutMode?: string;
        transportLayoutMode?: string;
      };
    };
  };
  assert.equal(pubJson.config.siteContent?.appShellMode, 'floating_dock');
  assert.equal(pubJson.config.siteContent?.platformSurfaceTheme, 'obsidian_dark');
  assert.equal(pubJson.config.siteContent?.platformCardStyle, 'glass_elevated');
  assert.equal(pubJson.config.siteContent?.adminWorkspaceMode, 'grouped_tabs');
  assert.equal(pubJson.config.siteContent?.harajLayoutMode, 'gallery_bento');
  assert.equal(pubJson.config.siteContent?.realEstateLayoutMode, 'comparison_rows');
  assert.equal(pubJson.config.siteContent?.transportLayoutMode, 'compact_dispatch');

  const custStateRes = await fetch(`${ctx.baseUrl}/api/state`, {
    headers: { Authorization: `Bearer ${custToken}` },
  });
  assert.equal(custStateRes.status, 200);
  const custStateJson = (await custStateRes.json()) as {
    config: {
      siteContent?: {
        appShellMode?: string;
        platformSurfaceTheme?: string;
        harajLayoutMode?: string;
        realEstateLayoutMode?: string;
      };
    };
  };
  assert.equal(custStateJson.config.siteContent?.appShellMode, 'floating_dock');
  assert.equal(custStateJson.config.siteContent?.platformSurfaceTheme, 'obsidian_dark');
  assert.equal(custStateJson.config.siteContent?.harajLayoutMode, 'gallery_bento');
  assert.equal(custStateJson.config.siteContent?.realEstateLayoutMode, 'comparison_rows');
});

test('resolveCategoryLiveImage resolves explicit URLs safely, blocks unsafe schemes, and falls back smartly', () => {
  const safeCat: PlatformCategory = {
    id: 'cat-custom',
    name: 'عطور وبخور',
    parentId: null,
    imageUrl: 'https://cdn.example.com/oud.jpg',
    sortOrder: 1,
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
  assert.equal(resolveCategoryLiveImage(safeCat), 'https://cdn.example.com/oud.jpg');

  const xssCat: PlatformCategory = {
    ...safeCat,
    imageUrl: 'javascript:alert(1)',
  };
  assert.equal(
    resolveCategoryLiveImage(xssCat),
    '/src/assets/images/cat_yemen_perfume_1797884523899.jpg'
  );

  const unmatchedXssCat: PlatformCategory = {
    ...safeCat,
    id: 'cat-unmatched-custom',
    name: 'قسم خاص عام',
    imageUrl: 'javascript:alert(1)',
  };
  assert.equal(
    resolveCategoryLiveImage(unmatchedXssCat),
    DEFAULT_CATEGORY_FALLBACK_IMAGE
  );

  const coffeeCat: PlatformCategory = {
    ...safeCat,
    id: 'cat-coffee-keyword',
    name: 'بن ومشروبات يمنية',
    imageUrl: undefined,
  };
  assert.equal(
    resolveCategoryLiveImage(coffeeCat),
    '/src/assets/images/store_mocha_coffee_1794956799801.jpg'
  );
});

test('HTTP integration: Admin can assign, sanitize, update, and clear category imageUrl across public catalog', async (t) => {
  const ctx = await startKanzTestServer();
  t.after(ctx.cleanup);

  const adminUser = ctx.db.users.find((u) => u.role === 'admin')!;
  adminUser.passwordHash = hashPassword('AdminCatImg#2026');
  adminUser.mustResetPassword = false;

  const loginRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: adminUser.phone, password: 'AdminCatImg#2026' }),
  });
  assert.equal(loginRes.status, 200);
  const { token: adminToken } = (await loginRes.json()) as { token: string };

  const createRes = await fetch(`${ctx.baseUrl}/api/categories`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: 'العطور والبخور العدني',
      parentId: null,
      vendorType: 'store',
      sortOrder: 5,
      imageUrl: '/src/assets/images/store_tech_craft_1794956799799.jpg',
    }),
  });
  assert.equal(createRes.status, 201);
  const createdJson = (await createRes.json()) as { category: PlatformCategory };
  assert.equal(
    createdJson.category.imageUrl,
    '/src/assets/images/store_tech_craft_1794956799799.jpg'
  );

  // Reject unsafe javascript: URL on PATCH
  const xssPatchRes = await fetch(
    `${ctx.baseUrl}/api/categories/${encodeURIComponent(createdJson.category.id)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        imageUrl: 'javascript:alert(1)',
      }),
    }
  );
  assert.equal(xssPatchRes.status, 200);
  const xssPatchJson = (await xssPatchRes.json()) as { category: PlatformCategory };
  assert.equal(xssPatchJson.category.imageUrl, undefined);

  // Assign safe custom URL on PATCH and verify in public catalog
  const validPatchRes = await fetch(
    `${ctx.baseUrl}/api/categories/${encodeURIComponent(createdJson.category.id)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        imageUrl: '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
      }),
    }
  );
  assert.equal(validPatchRes.status, 200);

  const pubRes = await fetch(`${ctx.baseUrl}/api/public/catalog`);
  assert.equal(pubRes.status, 200);
  const pubJson = (await pubRes.json()) as { categories: PlatformCategory[] };
  const foundCat = pubJson.categories.find((c) => c.id === createdJson.category.id);
  assert.equal(
    foundCat?.imageUrl,
    '/src/assets/images/store_mocha_coffee_1794956799801.jpg'
  );
});

test('Multi-store template packs: 8 themes + 8 template packs + applyStoreTemplatePack & sanitizeStoreStyleInput', () => {
  assert.equal(STORE_THEME_PRESETS.length, 8);
  assert.ok(STORE_THEME_PRESETS.some((t) => t.id === 'royal_indigo'));
  assert.ok(STORE_THEME_PRESETS.some((t) => t.id === 'sanaa_stone'));

  assert.equal(STORE_TEMPLATE_PACKS.length, 8);
  for (const pack of STORE_TEMPLATE_PACKS) {
    assert.ok(pack.previewItems.length >= 3);
    assert.ok(pack.coverImage.startsWith('/src/assets/images/'));
    assert.equal(resolveStoreTheme(pack.displayTheme).id, pack.displayTheme);
    assert.equal(resolveStoreLayout(pack.displayLayout).id, pack.displayLayout);
    assert.equal(resolveStoreType(pack.storeType).id, pack.storeType);
  }

  assert.equal(resolveStoreTemplatePack('non-existent-pack'), undefined);
  const fashionApplied = applyStoreTemplatePack('pack-fashion-royal');
  assert.equal(fashionApplied.storeType, 'fashion_style');
  assert.equal(fashionApplied.displayTheme, 'royal_indigo');
  assert.equal(fashionApplied.displayLayout, 'visual_catalog');
  assert.equal(fashionApplied.vendorType, 'store');

  const craftApplied = applyStoreTemplatePack('pack-heritage-craft');
  assert.equal(craftApplied.displayTheme, 'sanaa_stone');
  assert.equal(craftApplied.displayLayout, 'editorial_showcase');
  assert.equal(craftApplied.vendorType, 'craftsman');

  const sanitized = sanitizeStoreStyleInput({
    storeType: 'fashion_style',
    displayTheme: 'royal_indigo',
    displayLayout: 'editorial_showcase',
    tagline: '<b>تشكيلة جديدة</b> لعام 2026',
  });
  assert.equal(sanitized.displayTheme, 'royal_indigo');
  assert.equal(sanitized.displayLayout, 'editorial_showcase');
  assert.equal(sanitized.tagline, 'تشكيلة جديدة لعام 2026');
});

test('HTTP integration: createPlatformApp heals legacy /assets/aistudio URLs, serves /src/assets/images, and persists multi-store template packs', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-heal-test-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');

  // Seed legacy broken DB first, then boot app so migrateAndSanitizeDb heals all records
  const firstBoot = createPlatformApp({
    dbFilePath,
    sessionSecret: 'kanz-test-secret-minimum-32-bytes-key!!',
    disableRateLimit: true,
  });
  firstBoot.db.stores[0].image = '/assets/aistudio/mocha_coffee_hero.png';
  firstBoot.db.stores[0].coverImage = '/assets/aistudio/mocha_coffee_hero.png';
  firstBoot.db.products[0].image = '/assets/aistudio/sidr_honey_jar.png';
  if (firstBoot.db.categories[0]) {
    firstBoot.db.categories[0].imageUrl = '/assets/aistudio/tech_workshop_repair.png';
  }
  fs.writeFileSync(dbFilePath, JSON.stringify(firstBoot.db, null, 2), 'utf8');

  const { app, db } = createPlatformApp({
    dbFilePath,
    sessionSecret: 'kanz-test-secret-minimum-32-bytes-key!!',
    disableRateLimit: true,
  });
  const merch = db.users.find((u) => u.id === 'usr-merchant-1')!;
  merch.passwordHash = hashPassword('MerchTpl#2026');
  merch.mustResetPassword = false;

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  // 1. Verify legacy URLs healed
  assert.ok(!db.stores[0].image?.includes('/assets/aistudio/'));
  assert.ok(!db.stores[0].coverImage?.includes('/assets/aistudio/'));
  assert.ok(!db.products[0].image?.includes('/assets/aistudio/'));
  assert.ok(!db.categories[0]?.imageUrl?.includes('/assets/aistudio/'));
  assert.ok(db.stores[0].coverImage?.startsWith('/src/assets/images/'));
  assert.ok(db.products[0].image?.startsWith('/src/assets/images/'));

  // 2. Verify /src/assets/images static route returns HTTP 200 image/jpeg
  const imgRes = await fetch(`${baseUrl}/src/assets/images/store_mocha_coffee_1794956799801.jpg`);
  assert.equal(imgRes.status, 200);
  const contentType = imgRes.headers.get('content-type') || '';
  assert.ok(contentType.includes('image/jpeg') || contentType.includes('image/'));
  const imgBytes = await imgRes.arrayBuffer();
  assert.ok(imgBytes.byteLength > 1000);

  // 3. Login merchant and create + update additional store with template pack
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: merch.phone, password: 'MerchTpl#2026' }),
  });
  assert.equal(loginRes.status, 200);
  const { token: merchToken } = (await loginRes.json()) as { token: string };

  const pack = applyStoreTemplatePack('pack-fashion-royal');
  const createStoreRes = await fetch(`${baseUrl}/api/stores`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merchToken}`,
    },
    body: JSON.stringify({
      name: 'بوتيك الأزياء الملكية',
      vendorType: pack.vendorType,
      category: 'ملابس وعطور وإكسسوارات',
      governorate: 'أمانة العاصمة',
      district: 'السبعين',
      phone: '777123456',
      description: 'متجر إضافي بقالب الأزياء الملكية',
      tagline: pack.tagline,
      storeType: pack.storeType,
      displayTheme: pack.displayTheme,
      displayLayout: pack.displayLayout,
      coverImage: pack.coverImage,
    }),
  });
  assert.equal(createStoreRes.status, 201);
  const createdStoreJson = (await createStoreRes.json()) as {
    store: { id: string; displayTheme: string; displayLayout: string; storeType: string };
  };
  assert.equal(createdStoreJson.store.displayTheme, 'royal_indigo');
  assert.equal(createdStoreJson.store.displayLayout, 'visual_catalog');

  const craftPack = applyStoreTemplatePack('pack-heritage-craft');
  const updateStoreRes = await fetch(
    `${baseUrl}/api/stores/${encodeURIComponent(createdStoreJson.store.id)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        storeType: craftPack.storeType,
        displayTheme: craftPack.displayTheme,
        displayLayout: craftPack.displayLayout,
        tagline: craftPack.tagline,
        coverImage: craftPack.coverImage,
      }),
    }
  );
  assert.equal(updateStoreRes.status, 200);
  const updatedJson = (await updateStoreRes.json()) as {
    store: { displayTheme: string; displayLayout: string };
  };
  assert.equal(updatedJson.store.displayTheme, 'sanaa_stone');
  assert.equal(updatedJson.store.displayLayout, 'editorial_showcase');
});




