import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createPlatformApp } from '../../../server/app';
import { hashPassword } from '../../../server/security';
import {
  dismissSovereignKnowledgeGap,
  evaluateSovereignModelAccuracy,
  listSovereignKnowledgeGaps,
  recordSovereignKnowledgeGap,
  runSovereignLocalAssistant,
} from '../../../server/sovereignAiEngine';
import {
  explainTextRelevance,
  mergeTrainedRulesBatch,
  sanitizeSovereignTrainingInput,
  validateImportedTrainingEntries,
  type SovereignTrainingEntry,
} from './sovereignNlpCore';
import {
  COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS,
  buildComprehensiveTrainingEntries,
  mergeSovereignTrainingPack,
} from './sovereignTrainingPacks';
import {
  DEFAULT_AI_ASSISTANT_SETTINGS,
  DEFAULT_AI_PERSONAS,
  repairAndUpgradeAiAssistantSettings,
} from '../../utils/kanzAiHelpers';
import type { AiAssistantSettings } from '../../types/platform';
import type { AiInterfaceDomain } from './privateModelCore';

test('COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS are valid, unique, and cover every app domain', () => {
  assert.ok(
    COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS.length >= 40,
    'Expected at least 40 comprehensive training rules'
  );

  const built = buildComprehensiveTrainingEntries();
  assert.equal(built.length, COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS.length);

  const ids = new Set<string>();
  const domainsCovered = new Set<string>();

  for (const seed of COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS) {
    assert.equal(ids.has(seed.id), false, `Duplicate rule id: ${seed.id}`);
    ids.add(seed.id);
    domainsCovered.add(seed.domain);

    const check = sanitizeSovereignTrainingInput({
      domain: seed.domain,
      questionOrPrompt: seed.questionOrPrompt,
      triggerKeywords: seed.triggerKeywords,
      answerTemplate: seed.answerTemplate,
      suggestedTitle: seed.suggestedTitle,
      promoHint: seed.promoHint,
      priority: seed.priority,
    });
    assert.equal(check.valid, true, `Seed ${seed.id} failed validation: ${check.error}`);
    assert.ok(seed.triggerKeywords.length >= 3, `Seed ${seed.id} needs >= 3 keywords`);
  }

  for (const expectedDomain of [
    'all',
    'storefront',
    'merchant_catalog',
    'craftsman_services',
    'business_erp',
    'media_studio',
    'admin_ops',
  ]) {
    assert.equal(
      domainsCovered.has(expectedDomain),
      true,
      `Missing rules for domain: ${expectedDomain}`
    );
  }
});

test('mergeSovereignTrainingPack preserves admin custom rules and is idempotent', () => {
  const customRule: SovereignTrainingEntry = {
    id: 'custom-rule-1',
    domain: 'storefront',
    questionOrPrompt: 'ما هي أوقات الدوام الرسمي؟',
    triggerKeywords: ['دوام', 'ساعات العمل'],
    answerTemplate: 'الخدمة متاحة يومياً من 8 صباحاً حتى 11 مساءً.',
    active: true,
    priority: 99,
    createdAt: '2026-12-01T00:00:00.000Z',
  };

  const firstMerge = mergeSovereignTrainingPack({
    existing: [customRule],
    overwriteBuiltIn: false,
  });

  assert.equal(firstMerge.addedCount, COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS.length);
  assert.equal(firstMerge.updatedCount, 0);
  assert.ok(firstMerge.entries.some((e) => e.id === 'custom-rule-1'));

  const secondMerge = mergeSovereignTrainingPack({
    existing: firstMerge.entries,
    overwriteBuiltIn: false,
  });
  assert.equal(secondMerge.addedCount, 0);
  assert.equal(secondMerge.updatedCount, 0);
  assert.equal(secondMerge.entries.length, firstMerge.entries.length);
});

test('runSovereignLocalAssistant matches comprehensive trained rules across domains without shadowing math or ERP telemetry', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-sov-unit-'));
  try {
    const { db } = createPlatformApp({
      dbFilePath: path.join(tmpDir, 'db.json'),
      mediaDir: path.join(tmpDir, 'media'),
      sessionSecret: 'test-secret-key-32-chars-minimum!!',
      disableRateLimit: true,
    });

    const admin = db.users.find((u) => u.role === 'admin')!;

    // 1. Open-box 24h in storefront
    const openBoxRes = runSovereignLocalAssistant({
      db,
      actor: admin,
      interfaceDomain: 'storefront',
      mode: 'customer_chat',
      prompt: 'كيف تحميني سياسة فحص الصندوق 24 ساعة؟',
      dialect: 'sanaani',
      personaName: 'أبو يحيى',
    });
    assert.equal(openBoxRes.matchedRule?.id, 'sov-pack-all-openbox-24h');
    assert.ok(openBoxRes.reply.includes('24'));

    // 2. Multi-invoice & barcode POS in business_erp
    const erpPosRes = runSovereignLocalAssistant({
      db,
      actor: admin,
      interfaceDomain: 'business_erp',
      mode: 'merchant_assist',
      prompt: 'كيف أستخدم ماسح الباركود وأفتح أكثر من فاتورة في كنز أعمال؟',
      dialect: 'yemeni_balanced',
      personaName: 'الخبير',
    });
    assert.ok(erpPosRes.matchedRule?.id.startsWith('sov-pack-erp-'));
    assert.equal(erpPosRes.matches.length, 0);

    // 3. Voice personas & speed rate in all
    const voiceRes = runSovereignLocalAssistant({
      db,
      actor: admin,
      interfaceDomain: 'storefront',
      mode: 'companion_chat',
      prompt: 'كيف أغير صوت المساعد الصوتي إلى صوت رجل وأتحكم بسرعة الصوت؟',
      dialect: 'adeni',
      personaName: 'نور',
    });
    assert.equal(voiceRes.matchedRule?.id, 'sov-pack-all-dialects-voice');
    assert.ok(voiceRes.reply.includes('Lahgtna-OmniVoice'));

    // 4. Safe arithmetic MUST calculate rather than match static rule
    const mathRes = runSovereignLocalAssistant({
      db,
      actor: admin,
      interfaceDomain: 'business_erp',
      mode: 'merchant_assist',
      prompt: '12500 * 4',
      dialect: 'yemeni_balanced',
      personaName: 'الخبير',
    });
    assert.equal(mathRes.matchedRule, undefined);
    assert.ok(mathRes.reply.includes('50,000'));

    // 5. Structured ERP telemetry MUST run dynamic margin analysis
    const telemetryRes = runSovereignLocalAssistant({
      db,
      actor: admin,
      interfaceDomain: 'business_erp',
      mode: 'merchant_assist',
      prompt: 'المبيعات: 500000 ر.ي، المصروفات: 150000 ر.ي، أصناف منخفضة المخزون: 3',
      dialect: 'yemeni_balanced',
      personaName: 'الخبير',
    });
    assert.equal(telemetryRes.matchedRule, undefined);
    assert.ok(telemetryRes.reply.includes('350,000') || telemetryRes.reply.includes('إعادة التوريد'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sovereign fee and payment answers follow current config across customer, craftsman, job, and admin domains', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-sov-config-'));
  try {
    const { db } = createPlatformApp({
      dbFilePath: path.join(tmpDir, 'db.json'),
      mediaDir: path.join(tmpDir, 'media'),
      sessionSecret: 'test-secret-key-32-chars-minimum!!',
      disableRateLimit: true,
    });
    const customer = db.users.find((user) => user.role === 'customer')!;
    const craftsman = db.users.find((user) => user.role === 'craftsman')!;
    const admin = db.users.find((user) => user.role === 'admin')!;
    const driver = { ...customer, id: 'test-driver', role: 'driver' as const };
    const doctor = { ...customer, id: 'test-doctor', role: 'doctor' as const };
    const wholesaler = { ...customer, id: 'test-medical-wholesaler', role: 'medical_wholesaler' as const };
    db.config.interDistrictSurcharge = 675;
    db.config.interGovernorateSurcharge = 3450;
    db.config.realEstateFreeAdsPerUser = 2;
    db.config.realEstateListingFee = 4750;
    db.config.realEstateAdDurationDays = 45;
    db.config.craftsmanCommissionPercent = 11;
    db.config.merchantCommissionPercent = 9;
    db.config.driverDeliveryCommissionPercent = 14;
    db.config.directTransportCommissionPercent = 13;
    db.config.harajEscrowCommissionPercent = 4;
    db.config.taxVatPercent = 5;
    db.config.jobsConfig = {
      enabled: true,
      freeAdsPerUser: 1,
      postingFeeYer: 2350,
      featuredFeeYer: 6250,
      allowedDurationsDays: [7, 14, 30],
      defaultDurationDays: 14,
      requireAdminApproval: false,
      allowFreeForAdmins: true,
      allowWalletPayment: true,
      allowManualTransferRef: true,
    };
    const staleBuiltIns: Array<[string, string]> = [
      ['sov-pack-all-delivery-fees-yemen', 'فرق المديريات 500 ر.ي وبين المحافظات 2,000 ر.ي.'],
      ['sov-pack-store-real-estate', 'رسوم نشر العقار 3,000 ر.ي لمدة 30 يوماً.'],
      ['sov-pack-craft-payout-escrow', 'عمولة الحرفيين 5% افتراضياً.'],
      ['sov-pack-admin-commissions-settings', 'عمولة التاجر 5% افتراضياً.'],
      ['sov-pack-all-payment-wallets', 'الدفع عبر جيب وون كاش فقط.'],
      ['sov-pack-storefront-jobs-board', 'رسوم الوظائف ثابتة 2,000 ر.ي لمدة 30 يوماً.'],
      ['sov-pack-admin-driver-custody', 'سقف الفئة البرونزية ثابت عند 50,000 ر.ي مبدئياً.'],
    ];
    for (const [id, answerTemplate] of staleBuiltIns) {
      const entry = db.sovereignTrainingEntries.find((item) => item.id === id);
      assert.ok(entry, `Missing built-in training entry ${id}`);
      entry.answerTemplate = answerTemplate;
    }

    const run = (actor: typeof customer, prompt: string, interfaceDomain: AiInterfaceDomain) =>
      runSovereignLocalAssistant({
        db,
        actor,
        interfaceDomain,
        mode: 'customer_chat',
        prompt,
        dialect: 'yemeni_balanced',
        personaName: 'كنز',
      });
    const ask = (actor: typeof customer, prompt: string, interfaceDomain: AiInterfaceDomain) =>
      run(actor, prompt, interfaceDomain).reply;

    const deliveryReply = ask(customer, 'كم رسوم التوصيل بين المديريات والمحافظات اليمنية؟', 'storefront');
    assert.match(deliveryReply, /675/);
    assert.match(deliveryReply, /3,450/);
    assert.doesNotMatch(deliveryReply, /500 ر\.ي|2,000 ر\.ي/);

    const realEstateReply = ask(customer, 'كيف أنشر إعلان عقار وما رسوم النشر؟', 'storefront');
    assert.match(realEstateReply, /2 إعلان مجاني/);
    assert.match(realEstateReply, /4,750 ر\.ي/);
    assert.match(realEstateReply, /45 يوماً/);
    assert.doesNotMatch(realEstateReply, /3,000 ر\.ي لمدة 30/);

    const craftsmanReply = ask(craftsman, 'متى وكيف أستلم مستحقاتي المالية كحرفي بعد إنهاء العمل؟', 'craftsman_services');
    assert.match(craftsmanReply, /11%/);
    assert.doesNotMatch(craftsmanReply, /5% افتراضياً/);

    const commissionsReply = ask(admin, 'كيف أضبط نسب العمولات والضريبة وطرق الدفع؟', 'admin_ops');
    assert.match(commissionsReply, /المتاجر 9%/);
    assert.match(commissionsReply, /الحرفيون 11%/);
    assert.match(commissionsReply, /التوصيل 14%/);
    assert.match(commissionsReply, /النقل المباشر 13%/);
    assert.match(commissionsReply, /الحراج 4%/);
    assert.match(commissionsReply, /2,350 ر\.ي/);
    assert.match(commissionsReply, /6,250 ر\.ي/);
    assert.match(commissionsReply, /الضريبة: 5%/);

    const jobsReply = ask(customer, 'كيف أنشر وظيفة شاغرة وما هي الرسوم ومدة العرض؟', 'storefront');
    assert.match(jobsReply, /2,350 ر\.ي/);
    assert.match(jobsReply, /6,250 ر\.ي/);
    assert.match(jobsReply, /7، 14، 30 يوماً/);
    assert.match(jobsReply, /إعلان مجاني/);

    const driverReply = run(driver, 'أنا سائق، كيف أقبل طلباً وأستلمه من المتجر وأسلمه للعميل وأسوي العهدة النقدية؟', 'storefront');
    assert.equal(driverReply.matchedRule?.id, 'sov-pack-all-driver-order-workflow');
    assert.match(driverReply.reply, /Pickup PIN/);
    assert.match(driverReply.reply, /Delivery PIN/);
    assert.match(driverReply.reply, /العهدة/);

    const healthcareReply = run(doctor, 'كيف يستخدم المريض والطبيب والمنشأة الطبية بوابات المواعيد والاستشارات في كنز؟', 'storefront');
    assert.equal(healthcareReply.matchedRule?.id, 'sov-pack-all-healthcare-roles-workflow');
    assert.match(healthcareReply.reply, /المريض/);
    assert.match(healthcareReply.reply, /الطبيب/);
    assert.match(healthcareReply.reply, /المنشأة/);
    assert.match(healthcareReply.reply, /بيانات المريض/);

    const wholesalerReply = run(wholesaler, 'أنا مورد طبي، كيف أدير طلبات الجملة وأحدث حالتها؟', 'storefront');
    assert.equal(wholesalerReply.matchedRule?.id, 'sov-pack-all-healthcare-roles-workflow');
    assert.match(wholesalerReply.reply, /تبويب الجملة الطبية/);

    db.driverWallets.push({
      driverId: driver.id,
      driverName: driver.name,
      creditLimit: 73000,
      currentCashCustody: 0,
      availableEarnings: 0,
      status: 'ACTIVE',
      tier: 'BRONZE',
      onTimeDeliveryRate: 98,
      remittanceComplianceScore: 100,
      totalOrdersDelivered: 0,
      updatedAt: new Date().toISOString(),
    });
    const driverLimitReply = run(admin, 'كيف يعمل نظام العهدة النقدية والسقف الائتماني وترقيات الكباتن؟', 'admin_ops');
    assert.equal(driverLimitReply.matchedRule?.id, 'sov-pack-admin-driver-custody');
    assert.match(driverLimitReply.reply, /50,000 ر\.ي إلى 73,000 ر\.ي/);
    assert.match(driverLimitReply.reply, /3 محفظة/);
    assert.doesNotMatch(driverLimitReply.reply, /مبدئياً للفئة البرونزية/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('HTTP Integration: pre-seeded training pack, CRUD (GET/POST/PATCH/DELETE), load-defaults, and live assistant without GEMINI_API_KEY', async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-sov-http-'));
  const { app, db } = createPlatformApp({
    dbFilePath: path.join(tmpDir, 'db.json'),
    mediaDir: path.join(tmpDir, 'media'),
    sessionSecret: 'test-secret-key-32-chars-minimum!!',
    disableRateLimit: true,
  });

  const admin = db.users.find((u) => u.role === 'admin')!;
  admin.passwordHash = hashPassword('AdminSov#2026');
  admin.mustResetPassword = false;

  const customer = db.users.find((u) => u.role === 'customer')!;
  customer.passwordHash = hashPassword('CustSov#2026');
  customer.mustResetPassword = false;

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const login = async (id: string, pw: string) => {
      const r = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: id, password: pw }),
      });
      const j = (await r.json()) as { token: string };
      assert.equal(r.status, 200);
      return j.token;
    };

    const adminToken = await login(admin.phone, 'AdminSov#2026');
    const custToken = await login(customer.phone, 'CustSov#2026');

    // 1. Pre-seeded comprehensive entries on initial DB
    const listRes = await fetch(`${baseUrl}/api/ai/sovereign-training`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as { entries: SovereignTrainingEntry[] };
    assert.equal(listJson.entries.length, COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS.length);

    // 2. Customer cannot mutate training rules (403)
    const forbidPost = await fetch(`${baseUrl}/api/ai/sovereign-training`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        questionOrPrompt: 'اختبار غير مصرح',
        answerTemplate: 'إجابة غير مصرح بها',
      }),
    });
    assert.equal(forbidPost.status, 403);

    // 3. POST returns updated entries list + new entry
    const postRes = await fetch(`${baseUrl}/api/ai/sovereign-training`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        domain: 'storefront',
        questionOrPrompt: 'ما هي سياسة الشحن السريع لمحافظة إب؟',
        triggerKeywords: ['شحن اب', 'توصيل اب', 'محافظة اب'],
        answerTemplate: 'يتم الشحن لمحافظة إب خلال 24 ساعة عبر مندوبي النقل السريع.',
        priority: 97,
      }),
    });
    assert.equal(postRes.status, 200);
    const postJson = (await postRes.json()) as {
      entry: SovereignTrainingEntry;
      entries: SovereignTrainingEntry[];
    };
    assert.ok(postJson.entry.id);
    assert.equal(postJson.entries.length, COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS.length + 1);

    // 4. PATCH toggles active -> false then back -> true
    const patchRes = await fetch(
      `${baseUrl}/api/ai/sovereign-training/${encodeURIComponent(postJson.entry.id)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ active: false }),
      }
    );
    assert.equal(patchRes.status, 200);
    const patchJson = (await patchRes.json()) as { entry: SovereignTrainingEntry };
    assert.equal(patchJson.entry.active, false);

    // 5. DELETE removes custom rule, and load-defaults restores any missing built-in rules
    const delRes = await fetch(
      `${baseUrl}/api/ai/sovereign-training/${encodeURIComponent(postJson.entry.id)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      }
    );
    assert.equal(delRes.status, 200);

    const loadRes = await fetch(`${baseUrl}/api/ai/sovereign-training/load-defaults`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ overwriteBuiltIn: false }),
    });
    assert.equal(loadRes.status, 200);
    const loadJson = (await loadRes.json()) as {
      addedCount: number;
      entries: SovereignTrainingEntry[];
    };
    assert.equal(loadJson.addedCount, 0);
    assert.equal(loadJson.entries.length, COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS.length);

    // 6. Live Assistant works with ZERO GEMINI_API_KEY and matchAllDomains works for admin
    const testRes = await fetch(`${baseUrl}/api/ai/assistant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        interfaceDomain: 'admin_ops',
        mode: 'customer_chat',
        prompt: 'كيف أفتح أكثر من فاتورة مبيعات مع الباركود في كنز أعمال؟',
        matchAllDomains: true,
      }),
    });
    assert.equal(testRes.status, 200);
    const testJson = (await testRes.json()) as {
      engineUsed?: string;
      reply: string;
      spokenReply?: string;
      matches?: unknown[];
      matchedRule?: { id: string };
    };
    assert.equal(testJson.engineUsed, 'sovereign_local');
    assert.ok(testJson.matchedRule?.id.startsWith('sov-pack-erp-'));
    assert.equal((testJson.matches || []).length, 0);
    assert.ok(typeof testJson.spokenReply === 'string' && testJson.spokenReply.length > 5);

    // 7. Live Assistant currency conversion + admin status voice diagnostics + TTS input validation
    const currRes = await fetch(`${baseUrl}/api/ai/assistant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        interfaceDomain: 'storefront',
        mode: 'customer_chat',
        prompt: 'كم 100 دولار باليمني؟',
      }),
    });
    assert.equal(currRes.status, 200);
    const currJson = (await currRes.json()) as { reply: string; spokenReply?: string };
    assert.ok(currJson.reply.includes('53,500'));
    assert.ok(currJson.spokenReply?.includes('ريال يمني'));

    const statusRes = await fetch(`${baseUrl}/api/ai/status`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as {
      voiceLibraries?: { engine: string; calibration: { ok: boolean; presetCount: number } };
      sovereignSummary?: { voiceLibrariesCount: number; enabledCurrencies: string[] };
    };
    assert.equal(statusJson.voiceLibraries?.engine, 'Lahgtna-OmniVoice');
    assert.equal(statusJson.voiceLibraries?.calibration.ok, true);
    assert.ok((statusJson.sovereignSummary?.enabledCurrencies || []).includes('SAR'));

    const ttsBadRes = await fetch(`${baseUrl}/api/ai/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ text: 'ا' }),
    });
    assert.equal(ttsBadRes.status, 400);
  } finally {
    if (prevGemini !== undefined) {
      process.env.GEMINI_API_KEY = prevGemini;
    }
    await new Promise<void>((resolve) => {
      server.close(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        resolve();
      });
    });
  }
});

test('explainTextRelevance, validateImportedTrainingEntries, and evaluateSovereignModelAccuracy work accurately', () => {
  const exp = explainTextRelevance(
    'مستشفى عيادة أسنان في صنعاء',
    'دليل المستشفيات والعيادات والمراكز الطبية في صنعاء مع الحجز المباشر',
    ['مستشفى', 'عيادة', 'حجز طبي']
  );
  assert.ok(exp.score > 0);
  assert.ok(exp.confidencePercent >= 40 && exp.confidencePercent <= 99);
  assert.ok(exp.matchedKeywords.length >= 1);

  const importCheck = validateImportedTrainingEntries({
    schemaVersion: 1,
    entries: [
      {
        domain: 'storefront',
        questionOrPrompt: 'كيف أحجز موعداً في عيادة؟',
        triggerKeywords: ['عيادة', 'حجز طبي'],
        answerTemplate: 'افتح قسم الرعاية الصحية ثم اضغط حجز موعد.',
        priority: 88,
      },
      {
        domain: 'storefront',
        questionOrPrompt: '', // Invalid
        answerTemplate: '',
      },
    ],
  });
  assert.equal(importCheck.entries.length, 1);
  assert.equal(importCheck.rejectedCount, 1);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-sov-eval-'));
  try {
    const { db } = createPlatformApp({
      dbFilePath: path.join(tmpDir, 'db.json'),
      mediaDir: path.join(tmpDir, 'media'),
      sessionSecret: 'test-secret-key-32-chars-minimum!!',
      disableRateLimit: true,
    });
    const admin = db.users.find((u) => u.role === 'admin')!;
    const summary = evaluateSovereignModelAccuracy({
      db,
      actor: admin,
      communitySnapshot: { facilities: [], jobs: [] },
    });
    assert.ok(summary.totalCases >= 10);
    assert.ok(summary.avgLatencyMs >= 0);
    assert.ok(summary.passRatePercent >= 80, `Expected passRatePercent >= 80, got ${summary.passRatePercent}%`);
    assert.equal(summary.results.length, summary.totalCases);

    // Ensure knowledge gap queue deduplicates and rejects private tracking codes / phone numbers
    const privateSkipped = recordSovereignKnowledgeGap({
      query: 'تتبع طلبي KNZ-999999 ورقمي 777123456',
      domain: 'storefront',
      source: 'low_confidence',
      confidencePercent: 18,
    });
    assert.equal(privateSkipped, null);

    const uniqueQuery = `استفسار اختباري فريد ${Date.now()}`;
    const g1 = recordSovereignKnowledgeGap({
      query: uniqueQuery,
      domain: 'storefront',
      source: 'kanz_live',
      confidencePercent: 20,
      replyPreview: 'رد أولي',
    });
    assert.ok(g1);
    const g2 = recordSovereignKnowledgeGap({
      query: uniqueQuery,
      domain: 'storefront',
      source: 'kanz_live',
      confidencePercent: 25,
    });
    assert.ok(g2);
    assert.equal(g2.id, g1.id);
    assert.ok(g2.occurrences >= 2);
    assert.ok(listSovereignKnowledgeGaps().some((g) => g.id === g1.id));
    dismissSovereignKnowledgeGap(g1.id);
    assert.equal(listSovereignKnowledgeGaps().some((g) => g.id === g1.id), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('HTTP Integration: Sovereign export, import, evaluate, and knowledge gaps endpoints enforce RBAC', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-sov-v2-http-'));
  const { app, db } = createPlatformApp({
    dbFilePath: path.join(tmpDir, 'db.json'),
    mediaDir: path.join(tmpDir, 'media'),
    sessionSecret: 'test-secret-key-32-chars-minimum!!',
    disableRateLimit: true,
  });

  const admin = db.users.find((u) => u.role === 'admin')!;
  admin.passwordHash = hashPassword('AdminV2#2026');
  admin.mustResetPassword = false;

  const customer = db.users.find((u) => u.role === 'customer')!;
  customer.passwordHash = hashPassword('CustV2#2026');
  customer.mustResetPassword = false;

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  let createdGapId: string | null = null;

  try {
    const login = async (id: string, pw: string) => {
      const r = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: id, password: pw }),
      });
      const j = (await r.json()) as { token: string };
      assert.equal(r.status, 200);
      return j.token;
    };

    const adminToken = await login(admin.phone, 'AdminV2#2026');
    const custToken = await login(customer.phone, 'CustV2#2026');

    // Customer forbidden from admin Sovereign endpoints
    assert.equal(
      (await fetch(`${baseUrl}/api/ai/sovereign/export`, { headers: { Authorization: `Bearer ${custToken}` } })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/ai/sovereign/gaps`, { headers: { Authorization: `Bearer ${custToken}` } })).status,
      403
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/ai/sovereign/evaluate`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${custToken}` },
        })
      ).status,
      403
    );

    // Export JSON
    const exportRes = await fetch(`${baseUrl}/api/ai/sovereign/export`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(exportRes.status, 200);
    const exportJson = (await exportRes.json()) as { schemaVersion: number; entries: SovereignTrainingEntry[] };
    assert.equal(exportJson.schemaVersion, 1);
    assert.equal(exportJson.entries.length, COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS.length);

    // Import JSON (1 new + 1 duplicate)
    const importRes = await fetch(`${baseUrl}/api/ai/sovereign/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        payload: {
          schemaVersion: 1,
          entries: [
            {
              domain: 'storefront',
              questionOrPrompt: 'هل يوجد توصيل لمدينة المكلا في حضرموت؟',
              triggerKeywords: ['المكلا', 'حضرموت', 'توصيل المكلا'],
              answerTemplate: 'نعم التوصيل متاح إلى مدينة المكلا خلال 24 إلى 48 ساعة.',
              priority: 90,
            },
            exportJson.entries[0],
          ],
        },
        overwrite: false,
      }),
    });
    assert.equal(importRes.status, 200);
    const importJson = (await importRes.json()) as { addedCount: number; skippedCount: number };
    assert.equal(importJson.addedCount, 1);
    assert.equal(importJson.skippedCount, 1);

    // Evaluate benchmark via HTTP
    const evalRes = await fetch(`${baseUrl}/api/ai/sovereign/evaluate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(evalRes.status, 200);
    const evalJson = (await evalRes.json()) as { passRatePercent: number; totalCases: number };
    assert.ok(evalJson.totalCases >= 10);
    assert.ok(evalJson.passRatePercent >= 80);

    // Customer reports a gap from Kanz Live -> Admin views -> Admin dismisses
    const reportRes = await fetch(`${baseUrl}/api/ai/sovereign/gaps/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
      body: JSON.stringify({
        query: `هل توجد خدمة توصيل مبرد للأدوية ${Date.now()}`,
        reply: 'لم أجد إجابة كافية',
        domain: 'storefront',
      }),
    });
    assert.equal(reportRes.status, 200);
    const reportJson = (await reportRes.json()) as { gap?: { id: string } };
    assert.ok(reportJson.gap?.id);
    createdGapId = reportJson.gap.id;

    const listGapsRes = await fetch(`${baseUrl}/api/ai/sovereign/gaps`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(listGapsRes.status, 200);
    const listGapsJson = (await listGapsRes.json()) as { gaps: Array<{ id: string }> };
    assert.ok(listGapsJson.gaps.some((g) => g.id === createdGapId));

    const delGapRes = await fetch(`${baseUrl}/api/ai/sovereign/gaps/${encodeURIComponent(createdGapId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(delGapRes.status, 200);
    createdGapId = null;
  } finally {
    if (createdGapId) {
      dismissSovereignKnowledgeGap(createdGapId);
    }
    await new Promise<void>((resolve) => {
      server.close(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        resolve();
      });
    });
  }
});


test('Legacy db.json with older sov-pack-* entries auto-merges newly upgraded Sovereign AI seeds on startup', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-sov-upgrade-'));
  const dbPath = path.join(tmpDir, 'db.json');
  try {
    const first = createPlatformApp({
      dbFilePath: dbPath,
      mediaDir: path.join(tmpDir, 'media'),
      sessionSecret: 'test-secret-key-32-chars-minimum!!',
      disableRateLimit: true,
    });
    // Simulate a legacy DB that only had one built-in seed and one custom rule
    first.db.sovereignTrainingEntries = [
      first.db.sovereignTrainingEntries.find((e) => e.id === 'sov-pack-all-identity')!,
      {
        id: 'custom-legacy-1',
        domain: 'all',
        questionOrPrompt: 'قاعدة قديمة مخصصة',
        triggerKeywords: ['قاعدة قديمة'],
        answerTemplate: 'إجابة مخصصة محفوظة',
        active: true,
        priority: 90,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ];
    await first.saveDb();

    const reloaded = createPlatformApp({
      dbFilePath: dbPath,
      mediaDir: path.join(tmpDir, 'media'),
      sessionSecret: 'test-secret-key-32-chars-minimum!!',
      disableRateLimit: true,
    });
    assert.ok(reloaded.db.sovereignTrainingEntries.some((e) => e.id === 'custom-legacy-1'));
    assert.ok(reloaded.db.sovereignTrainingEntries.some((e) => e.id === 'sov-pack-all-multi-currency'));
    assert.ok(reloaded.db.sovereignTrainingEntries.some((e) => e.id === 'sov-pack-all-live-voice'));
    assert.ok(reloaded.db.sovereignTrainingEntries.some((e) => e.id === 'sov-pack-admin-voice-studio-sync'));
    assert.ok(reloaded.db.sovereignTrainingEntries.some((e) => e.id === 'sov-pack-all-governorates-22'));
    assert.ok(reloaded.db.sovereignTrainingEntries.some((e) => e.id === 'sov-pack-admin-gemini-live-training'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('repairAndUpgradeAiAssistantSettings heals drifted Yemeni voice personas, restores all 8 built-ins, and preserves custom personas', () => {
  const corruptedPayload: Partial<AiAssistantSettings> = {
    enabled: true,
    activePersonaId: 'yemeni-adeni-noor',
    voiceName: 'Kore',
    dialect: 'hadhrami',
    defaultRate: 0.7,
    defaultPitch: 1.0,
    personas: [
      {
        id: 'yemeni-sanaani-hakim',
        name: 'أبو ريدان الصنعاني',
        roleTitle: 'مستشار السوق والتجارة',
        gender: 'male',
        dialect: 'sanaani',
        voiceName: 'Fenrir',
        speechRate: 0.8,
        pitch: 0.88,
        ttsStylePrompt: 'تجربة',
        systemPromptAddon: 'تجربة',
        greetingText: 'أهلاً بك',
      },
      {
        id: 'yemeni-adeni-noor',
        name: 'نور',
        roleTitle: 'مستشارة تسوق',
        gender: 'female',
        dialect: 'hadhrami',
        voiceName: 'Fenrir', // Wrong male voice & wrong dialect!
        speechRate: 0.9,
        pitch: 1.15,
        ttsStylePrompt: 'تجربة',
        systemPromptAddon: 'تجربة',
        greetingText: 'أهلاً بك',
      },
      {
        id: 'yemeni-shabab-tariq',
        name: 'طارق (الشبابي التفاعلي)',
        roleTitle: 'مرشد التوصيل',
        gender: 'male',
        dialect: 'yemeni_balanced',
        voiceName: 'Puck',
        speechRate: 1.06,
        pitch: 0.78,
        ttsStylePrompt: 'تجربة',
        systemPromptAddon: 'تجربة',
        greetingText: 'أهلاً بك',
      },
      {
        id: 'custom-admin-voice-1',
        name: 'أبو طلال الحضرمي',
        roleTitle: 'مستشار جملة مخصص',
        gender: 'male',
        dialect: 'hadhrami',
        voiceName: 'Charon',
        speechRate: 0.97,
        pitch: 0.94,
        ttsStylePrompt: 'أسلوب حضرمي وقور',
        systemPromptAddon: 'تحدث بوضوح لعملاء الجملة.',
        greetingText: 'حياكم الله',
      },
    ],
  };

  const result = repairAndUpgradeAiAssistantSettings(corruptedPayload);
  assert.ok(result.repairedCount >= 2);
  assert.equal(result.addedBuiltInsCount, DEFAULT_AI_PERSONAS.length - 3);
  assert.equal(result.settings.personas.length, DEFAULT_AI_PERSONAS.length + 1);

  const repairedNoor = result.settings.personas.find((p) => p.id === 'yemeni-adeni-noor')!;
  assert.equal(repairedNoor.name, 'نور العدنية');
  assert.equal(repairedNoor.dialect, 'adeni');
  assert.equal(repairedNoor.voiceName, 'Kore');
  assert.equal(repairedNoor.gender, 'female');

  // Top-level active dialect & rate must follow repaired active persona instead of stale 0.7/hadhrami
  assert.equal(result.settings.dialect, 'adeni');
  assert.equal(result.settings.voiceName, 'Kore');
  assert.equal(result.settings.defaultRate, repairedNoor.speechRate);

  const customPreserved = result.settings.personas.find((p) => p.id === 'custom-admin-voice-1');
  assert.ok(customPreserved);
  assert.equal(customPreserved?.name, 'أبو طلال الحضرمي');
});

test('mergeTrainedRulesBatch deduplicates normalized questions and updates only when requested', () => {
  const base = buildComprehensiveTrainingEntries().slice(0, 3);
  const res1 = mergeTrainedRulesBatch({
    existing: base,
    idPrefix: 'sov-gem',
    incoming: [
      {
        domain: 'storefront',
        questionOrPrompt: 'هل يوجد توصيل سريع للزهور في إب؟',
        triggerKeywords: ['زهور إب', 'توصيل إب'],
        answerTemplate: 'نعم التوصيل متاح خلال 24 ساعة.',
        priority: 88,
      },
      {
        domain: 'storefront',
        questionOrPrompt: base[0].questionOrPrompt, // Duplicate normalized question!
        triggerKeywords: ['مكرر'],
        answerTemplate: 'نص مكرر',
        priority: 85,
      },
    ],
  });
  assert.equal(res1.addedCount, 1);
  assert.equal(res1.skippedCount, 1);
  assert.ok(res1.entries.some((e) => e.id.startsWith('sov-gem-')));
});

test('HTTP Integration: train-from-gemini & voices/repair enforce Admin RBAC, repair personas, and distill live curriculum', async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-gemini-train-http-'));
  const { app, db } = createPlatformApp({
    dbFilePath: path.join(tmpDir, 'db.json'),
    mediaDir: path.join(tmpDir, 'media'),
    sessionSecret: 'test-secret-key-32-chars-minimum!!',
    disableRateLimit: true,
  });

  // Inject persisted persona corruption like legacy DB
  db.config.aiAssistantSettings = {
    ...DEFAULT_AI_ASSISTANT_SETTINGS,
    ...(db.config.aiAssistantSettings || {}),
    activePersonaId: 'yemeni-adeni-noor',
    dialect: 'hadhrami',
    personas: [
      {
        id: 'yemeni-adeni-noor',
        name: 'نور',
        roleTitle: 'مستشارة تسوق',
        gender: 'female',
        dialect: 'hadhrami',
        voiceName: 'Kore',
        speechRate: 0.9,
        pitch: 1.15,
        ttsStylePrompt: 'تجربة',
        systemPromptAddon: 'تجربة',
        greetingText: 'أهلاً بك',
      },
    ],
  };

  const admin = db.users.find((u) => u.role === 'admin')!;
  admin.passwordHash = hashPassword('AdminTrain#2026');
  admin.mustResetPassword = false;

  const customer = db.users.find((u) => u.role === 'customer')!;
  customer.passwordHash = hashPassword('CustTrain#2026');
  customer.mustResetPassword = false;

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const login = async (id: string, pw: string) => {
      const r = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: id, password: pw }),
      });
      const j = (await r.json()) as { token: string };
      assert.equal(r.status, 200);
      return j.token;
    };

    const adminToken = await login(admin.phone, 'AdminTrain#2026');
    const custToken = await login(customer.phone, 'CustTrain#2026');

    // Customer forbidden from training or repairing voices
    const custTrainRes = await fetch(`${baseUrl}/api/ai/sovereign-training/train-from-gemini`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
      body: JSON.stringify({ domainScope: 'all' }),
    });
    assert.equal(custTrainRes.status, 403);

    const custRepairRes = await fetch(`${baseUrl}/api/ai/voices/repair`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${custToken}` },
    });
    assert.equal(custRepairRes.status, 403);

    // Admin repairs voices directly
    const repairRes = await fetch(`${baseUrl}/api/ai/voices/repair`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(repairRes.status, 200);
    const repairJson = (await repairRes.json()) as {
      success: boolean;
      repairedCount: number;
      addedBuiltInsCount: number;
      aiAssistantSettings: { dialect: string; personas: Array<{ id: string; dialect: string }> };
    };
    assert.equal(repairJson.success, true);
    assert.ok(repairJson.repairedCount >= 1);
    assert.equal(repairJson.aiAssistantSettings.personas.length, DEFAULT_AI_PERSONAS.length);
    assert.equal(repairJson.aiAssistantSettings.dialect, 'adeni');

    // Admin runs Gemini Live comprehensive training (distills live DB curriculum cleanly offline too)
    const trainRes = await fetch(`${baseUrl}/api/ai/sovereign-training/train-from-gemini`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ domainScope: 'all' }),
    });
    assert.equal(trainRes.status, 200);
    const trainJson = (await trainRes.json()) as {
      success: boolean;
      addedCount: number;
      source: string;
      summary: { personasCount: number; trainingRulesTotal: number; storesCount: number };
      entries: SovereignTrainingEntry[];
    };
    assert.equal(trainJson.success, true);
    assert.ok(trainJson.addedCount >= 3);
    assert.equal(trainJson.summary.personasCount, DEFAULT_AI_PERSONAS.length);
    assert.ok(trainJson.entries.some((e) => e.id.startsWith('sov-curr-') || e.id.startsWith('sov-gem-')));

    // Live Sovereign Assistant now answers voice personas roster dynamically
    const askVoices = await fetch(`${baseUrl}/api/ai/assistant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        interfaceDomain: 'admin_ops',
        mode: 'customer_chat',
        prompt: 'اذكر لي الشخصيات الصوتية المتوفرة في المنصة وإعدادات اللهجات',
        matchAllDomains: true,
      }),
    });
    assert.equal(askVoices.status, 200);
    const askJson = (await askVoices.json()) as { reply: string };
    assert.ok(askJson.reply.includes('نور العدنية'));
    assert.ok(askJson.reply.includes('عمّي صالح الصنعاني'));
  } finally {
    if (prevGemini !== undefined) {
      process.env.GEMINI_API_KEY = prevGemini;
    }
    await new Promise<void>((resolve) => {
      server.close(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        resolve();
      });
    });
  }
});
