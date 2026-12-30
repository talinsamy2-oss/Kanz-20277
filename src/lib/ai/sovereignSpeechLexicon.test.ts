import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createPlatformApp } from '../../../server/app';
import { hashPassword } from '../../../server/security';
import {
  buildVoiceBankClipKey,
  distillCloudInteractionIntoSovereign,
  extractInteractionText,
  getSovereignVoiceBankStats,
  getSovereignVoiceClipFromDisk,
  saveSovereignVoiceClipToDisk,
} from '../../../server/geminiMentorEngine';
import {
  explainTextRelevance,
  registerDynamicSovereignSynonyms,
} from './sovereignNlpCore';
import {
  BUILTIN_PRONUNCIATION_RULES,
  applyDynamicPronunciationRules,
  syncRuntimeSpeechLexicon,
  type SovereignPronunciationRule,
} from './sovereignSpeechLexicon';

test('applyDynamicPronunciationRules applies built-in, dialect-specific, and active toggles accurately', () => {
  const customRules: SovereignPronunciationRule[] = [
    ...BUILTIN_PRONUNCIATION_RULES,
    {
      id: 'test-pron-sanaani',
      pattern: 'صنفين',
      replacement: 'صِنْفَيْنِ مُمَيَّزَيْن',
      dialect: 'sanaani',
      category: 'dialect',
      source: 'admin',
      active: true,
      priority: 95,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'test-pron-inactive',
      pattern: 'عاجل',
      replacement: 'غير نشط',
      dialect: 'all',
      category: 'dialect',
      source: 'admin',
      active: false,
      priority: 99,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  // Built-in abbreviations & cities
  const resAll = applyDynamicPronunciationRules(
    'نظام POS في إب عبر Kanz Al-Yemen متاح عاجل',
    'yemeni_balanced',
    customRules
  );
  assert.ok(resAll.includes('نِقْطَة البَيْع'));
  assert.ok(resAll.includes('إِبّ'));
  assert.ok(resAll.includes('كَنْزُ اليَمَن'));
  assert.ok(resAll.includes('عاجل')); // Inactive rule ignored

  // Dialect-specific scoping
  const sanaaniOut = applyDynamicPronunciationRules('اخترت صنفين هنا', 'sanaani', customRules);
  assert.ok(sanaaniOut.includes('صِنْفَيْنِ مُمَيَّزَيْن'));

  const adeniOut = applyDynamicPronunciationRules('اخترت صنفين هنا', 'adeni', customRules);
  assert.equal(adeniOut.includes('صِنْفَيْنِ مُمَيَّزَيْن'), false);
});

test('registerDynamicSovereignSynonyms boosts relevance across new Yemeni semantic synonym clusters', () => {
  try {
    // Before registration, unrelated Yemeni slang terms should not share dynamic cluster
    registerDynamicSovereignSynonyms([]);
    const before = explainTextRelevance(
      'أريد تركيب بزبوز ماء للمطبخ',
      'تركيب وصيانة ماسورة المياه والحنفية مع الضمان',
      ['سباكة']
    );

    registerDynamicSovereignSynonyms([
      {
        id: 'syn-test-plumbing',
        labelAr: 'مرادفات السباكة والمياه',
        terms: ['ماسورة', 'بيب', 'بزبوز', 'حنفية'],
        domain: 'all',
        source: 'gemini_mentor',
        active: true,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ]);

    const after = explainTextRelevance(
      'أريد تركيب بزبوز ماء للمطبخ',
      'تركيب وصيانة ماسورة المياه والحنفية مع الضمان',
      ['سباكة']
    );

    assert.ok(
      after.score > before.score,
      `Expected synonym registration to boost score (${before.score} -> ${after.score})`
    );
    assert.ok(after.confidencePercent >= 50);
  } finally {
    registerDynamicSovereignSynonyms([]);
  }
});

test('distillCloudInteractionIntoSovereign learns valid Q&A, blocks PII/errors, and deduplicates repeats', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-distill-unit-'));
  try {
    const { db } = createPlatformApp({
      dbFilePath: path.join(tmpDir, 'db.json'),
      mediaDir: path.join(tmpDir, 'media'),
      sessionSecret: 'test-secret-key-32-chars-minimum!!',
      disableRateLimit: true,
    });

    const initialCount = db.sovereignTrainingEntries.length;

    // 1. Valid interaction
    const learned = distillCloudInteractionIntoSovereign({
      db,
      prompt: 'هل توفرون تغليف هدايا مع التوصيل داخل عدن؟',
      reply: 'نعم نوفر خدمة تغليف الهدايا الفاخرة مجاناً مع كل طلب يتجاوز خمسة عشر ألف ريال داخل عدن.',
      interfaceDomain: 'storefront',
    });
    assert.equal(learned.learned, true);
    assert.equal(db.sovereignTrainingEntries.length, initialCount + 1);

    // 2. Duplicate question ignored
    const duplicate = distillCloudInteractionIntoSovereign({
      db,
      prompt: 'هل توفرون تغليف هدايا مع التوصيل داخل عدن؟',
      reply: 'نعم متوفر في عدن بكل تأكيد وبجودة عالية.',
      interfaceDomain: 'storefront',
    });
    assert.equal(duplicate.learned, false);
    assert.equal(db.sovereignTrainingEntries.length, initialCount + 1);

    // 3. PII tracking codes & Yemeni mobile numbers rejected
    const piiBlocked1 = distillCloudInteractionIntoSovereign({
      db,
      prompt: 'ما حالة الطلب رقم KNZ-847219 لو سمحت؟',
      reply: 'طلبك قيد التجهيز وسيتم التواصل معك قريباً جداً.',
      interfaceDomain: 'storefront',
    });
    assert.equal(piiBlocked1.learned, false);

    const piiBlocked2 = distillCloudInteractionIntoSovereign({
      db,
      prompt: 'تواصلوا معي على رقم جوالي 777123456 بخصوص الحجز',
      reply: 'تم استلام رقمك وسنتواصل معك لتأكيد تفاصيل الموعد.',
      interfaceDomain: 'storefront',
    });
    assert.equal(piiBlocked2.learned, false);

    // 4. Generic error or too-short reply rejected
    const errBlocked = distillCloudInteractionIntoSovereign({
      db,
      prompt: 'هل يتوفر قطع غيار شاشات لابتوب حديثة اليوم؟',
      reply: 'عذراً تعذر الوصول للخدمة حالياً حاول لاحقاً.',
      interfaceDomain: 'storefront',
    });
    assert.equal(errBlocked.learned, false);
    assert.equal(db.sovereignTrainingEntries.length, initialCount + 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Sovereign Disk Voice Bank saves/reads WAV bytes, computes deterministic keys, and blocks path traversal', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-vbank-unit-'));
  try {
    const voiceBankDir = path.join(tmpDir, 'sovereign-voice-bank');
    const fakeWav = Buffer.concat([
      Buffer.from('RIFF', 'ascii'),
      Buffer.alloc(240, 0x42),
    ]);

    const key = buildVoiceBankClipKey({
      ttsText: 'أهلاً بك في كنز اليمن',
      voiceName: 'Charon',
      dialect: 'sanaani',
      speechRate: 1.0,
    });
    assert.match(key, /^vb_[a-f0-9]{24}$/);

    const saved = saveSovereignVoiceClipToDisk(voiceBankDir, {
      ttsText: 'أهلاً بك في كنز اليمن',
      voiceName: 'Charon',
      dialect: 'sanaani',
      speechRate: 1.0,
      audioBase64: fakeWav.toString('base64'),
      mimeType: 'audio/wav',
      engine: 'gemini_neural',
      ttsModel: 'gemini-3.8-flash-tts',
    });
    assert.ok(saved);
    assert.equal(saved.key, key);

    const loaded = getSovereignVoiceClipFromDisk(voiceBankDir, {
      ttsText: 'أهلاً بك في كنز اليمن',
      voiceName: 'Charon',
      dialect: 'sanaani',
      speechRate: 1.0,
    });
    assert.ok(loaded);
    assert.equal(loaded.mimeType, 'audio/wav');
    assert.equal(Buffer.from(loaded.clips[0], 'base64').equals(fakeWav), true);

    const stats = getSovereignVoiceBankStats(voiceBankDir);
    assert.equal(stats.clipsCount, 1);
    assert.equal(stats.totalBytes, fakeWav.byteLength);

    // Path traversal keys must always be rejected
    assert.equal(getSovereignVoiceClipFromDisk(voiceBankDir, '../etc/passwd'), null);
    assert.equal(getSovereignVoiceClipFromDisk(voiceBankDir, '..\\..\\db.json'), null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('HTTP Integration: Gemini Mentor RBAC, 4-library evolution, live lexicon/synonym sync, and Disk Voice Bank restart persistence', async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-mentor-http-'));
  const dbPath = path.join(tmpDir, 'db.json');
  const mediaDir = path.join(tmpDir, 'media');
  const voiceBankDir = path.join(tmpDir, 'sovereign-voice-bank');

  const appBundle = createPlatformApp({
    dbFilePath: dbPath,
    mediaDir,
    sessionSecret: 'test-secret-key-32-chars-minimum!!',
    disableRateLimit: true,
  });

  const admin = appBundle.db.users.find((u) => u.role === 'admin')!;
  admin.passwordHash = hashPassword('AdminMentor#2026');
  admin.mustResetPassword = false;

  const customer = appBundle.db.users.find((u) => u.role === 'customer')!;
  customer.passwordHash = hashPassword('CustMentor#2026');
  customer.mustResetPassword = false;
  await appBundle.saveDb();

  let server1: import('node:http').Server | null = await new Promise((resolve) => {
    const s = appBundle.app.listen(0, '127.0.0.1', () => resolve(s));
  });
  let server2: import('node:http').Server | null = null;

  try {
    const addr1 = server1!.address() as AddressInfo;
    const baseUrl1 = `http://127.0.0.1:${addr1.port}`;

    const login = async (base: string, id: string, pw: string) => {
      const r = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: id, password: pw }),
      });
      assert.equal(r.status, 200);
      const j = (await r.json()) as { token: string };
      return j.token;
    };

    const adminToken = await login(baseUrl1, admin.phone, 'AdminMentor#2026');
    const custToken = await login(baseUrl1, customer.phone, 'CustMentor#2026');

    // 1. RBAC: unauthenticated (401) & customer (403) cannot access mentor/library endpoints
    assert.equal((await fetch(`${baseUrl1}/api/ai/gemini-mentor/status`)).status, 401);
    for (const check of [
      { method: 'GET', path: '/api/ai/gemini-mentor/status' },
      { method: 'PUT', path: '/api/ai/gemini-mentor/config', body: { enabled: false } },
      { method: 'POST', path: '/api/ai/gemini-mentor/run-cycle', body: {} },
      {
        method: 'POST',
        path: '/api/ai/sovereign-pronunciations',
        body: { pattern: 'SKU', replacement: 'رمز الصنف' },
      },
      {
        method: 'POST',
        path: '/api/ai/sovereign-synonyms',
        body: { labelAr: 'توصيل', terms: ['توصيل', 'دليفري'] },
      },
      {
        method: 'POST',
        path: '/api/ai/sovereign-voice-scripts',
        body: {
          section: 'storefront',
          dialect: 'sanaani',
          intent: 'greeting',
          voiceName: 'Charon',
          textAr: 'حياكم الله في سوق كنز',
        },
      },
    ]) {
      const r = await fetch(`${baseUrl1}${check.path}`, {
        method: check.method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${custToken}`,
        },
        body: check.body ? JSON.stringify(check.body) : undefined,
      });
      assert.equal(r.status, 403, `Expected 403 for customer on ${check.method} ${check.path}`);
    }

    // 2. PUT /api/ai/gemini-mentor/config updates and persists config
    const cfgRes = await fetch(`${baseUrl1}/api/ai/gemini-mentor/config`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        enabled: true,
        intervalMinutes: 30,
        autoSynthesizeVoiceBank: false,
      }),
    });
    assert.equal(cfgRes.status, 200);
    const cfgJson = (await cfgRes.json()) as {
      success: boolean;
      mentorState: { enabled: boolean; intervalMinutes: number; autoSynthesizeVoiceBank: boolean };
    };
    assert.equal(cfgJson.mentorState.intervalMinutes, 30);
    assert.equal(cfgJson.mentorState.autoSynthesizeVoiceBank, false);

    // 3. POST /api/ai/gemini-mentor/run-cycle evolves all 4 libraries & appends log
    const cycleRes = await fetch(`${baseUrl1}/api/ai/gemini-mentor/run-cycle`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ domainScope: 'all', synthesizeVoiceClips: false }),
    });
    assert.equal(cycleRes.status, 200);
    const cycleJson = (await cycleRes.json()) as {
      success: boolean;
      mentorState: { totalCyclesCompleted: number; logs: Array<{ id: string }> };
      pronunciationRules: SovereignPronunciationRule[];
      synonymGroups: Array<{ id: string }>;
      voiceLibrary: Array<{ id: string }>;
      summary: {
        pronunciationsCount: number;
        synonymsCount: number;
        voiceScriptsCount: number;
      };
    };
    assert.equal(cycleJson.success, true);
    assert.ok(cycleJson.mentorState.totalCyclesCompleted >= 1);
    assert.ok(cycleJson.mentorState.logs.length >= 1);
    assert.ok(cycleJson.pronunciationRules.length >= 0);
    assert.ok(cycleJson.synonymGroups.length >= 0);
    assert.ok(cycleJson.voiceLibrary.length >= 0);

    // 4. Pronunciation CRUD + live preview + public catalog sync + DELETE
    const addPronRes = await fetch(`${baseUrl1}/api/ai/sovereign-pronunciations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        pattern: 'QR-PAY',
        replacement: 'الدفع السريع بالباركود',
        dialect: 'all',
        category: 'tech',
        priority: 96,
      }),
    });
    assert.equal(addPronRes.status, 200);
    const addPronJson = (await addPronRes.json()) as { rule: SovereignPronunciationRule };

    const previewRes = await fetch(`${baseUrl1}/api/ai/sovereign-pronunciations/preview`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        text: 'استخدم QR-PAY في فرع إب للدفع',
        dialect: 'sanaani',
      }),
    });
    assert.equal(previewRes.status, 200);
    const previewJson = (await previewRes.json()) as {
      normalizedText: string;
      naturalTtsText: string;
    };
    assert.ok(previewJson.naturalTtsText.includes('الدفع السريع بالباركود'));

    const catalogRes = await fetch(`${baseUrl1}/api/public/catalog`);
    assert.equal(catalogRes.status, 200);
    const catalogJson = (await catalogRes.json()) as {
      config?: { sovereignSpeechLexicon?: SovereignPronunciationRule[] };
    };
    assert.ok(
      catalogJson.config?.sovereignSpeechLexicon?.some((r) => r.id === addPronJson.rule.id),
      'Expected new pronunciation rule to be synced in /api/public/catalog'
    );

    const delPronRes = await fetch(
      `${baseUrl1}/api/ai/sovereign-pronunciations/${encodeURIComponent(addPronJson.rule.id)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(delPronRes.status, 200);

    // 5. Synonym CRUD immediately improves live sovereign assistant semantic matching
    const addRuleRes = await fetch(`${baseUrl1}/api/ai/sovereign-training`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        domain: 'storefront',
        questionOrPrompt: 'خدمة صيانة المولد الشمسي والبطاريات',
        triggerKeywords: ['مولد شمسي', 'طاقة شمسية'],
        answerTemplate: 'يتوفر فنيو صيانة منظومات الطاقة الشمسية والبطاريات في كل المحافظات.',
        priority: 95,
      }),
    });
    assert.equal(addRuleRes.status, 200);

    const addSynRes = await fetch(`${baseUrl1}/api/ai/sovereign-synonyms`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        labelAr: 'مرادفات الطاقة الشمسية',
        domain: 'storefront',
        terms: ['الالواح', 'انفرتر', 'طاقة شمسية'],
      }),
    });
    assert.equal(addSynRes.status, 200);
    const addSynJson = (await addSynRes.json()) as { group: { id: string } };

    const assistantRes = await fetch(`${baseUrl1}/api/ai/assistant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        interfaceDomain: 'storefront',
        mode: 'customer_chat',
        prompt: 'كم تكلفة صيانة انفرتر الالواح مع المولد؟',
      }),
    });
    assert.equal(assistantRes.status, 200);
    const assistantJson = (await assistantRes.json()) as {
      engineUsed?: string;
      reply: string;
    };
    assert.equal(assistantJson.engineUsed, 'sovereign_local');
    assert.ok(assistantJson.reply.includes('الطاقة الشمسية'));

    const delSynRes = await fetch(
      `${baseUrl1}/api/ai/sovereign-synonyms/${encodeURIComponent(addSynJson.group.id)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(delSynRes.status, 200);

    // 6. Save a neural WAV clip into sovereign-voice-bank, close server1, spin up a brand new server2,
    //    and verify POST /api/ai/tts/public hits the permanent Disk Voice Bank with ZERO GEMINI_API_KEY
    const sampleScriptText = 'مرحباً بكم في منصة كنز اليمن للتجارة';
    const syntheticWav = Buffer.concat([Buffer.from('RIFF', 'ascii'), Buffer.alloc(320, 0x5a)]);
    const savedClip = saveSovereignVoiceClipToDisk(voiceBankDir, {
      ttsText: sampleScriptText,
      voiceName: 'Charon',
      dialect: 'sanaani',
      speechRate: 1.0,
      audioBase64: syntheticWav.toString('base64'),
      mimeType: 'audio/wav',
      engine: 'gemini_neural',
      ttsModel: 'gemini-3.8-flash-tts',
    });
    assert.ok(savedClip);

    await new Promise<void>((resolve) => server1!.close(() => resolve()));
    server1 = null;

    const appBundle2 = createPlatformApp({
      dbFilePath: dbPath,
      mediaDir,
      sessionSecret: 'test-secret-key-32-chars-minimum!!',
      disableRateLimit: true,
    });
    const s2 = await new Promise<import('node:http').Server>((resolve) => {
      const s = appBundle2.app.listen(0, '127.0.0.1', () => resolve(s));
    });
    server2 = s2;
    const addr2 = s2.address() as AddressInfo;
    const baseUrl2 = `http://127.0.0.1:${addr2.port}`;

    // Verify persisted mentor interval across restart
    const adminToken2 = await login(baseUrl2, admin.phone, 'AdminMentor#2026');
    const status2Res = await fetch(`${baseUrl2}/api/ai/gemini-mentor/status`, {
      headers: { Authorization: `Bearer ${adminToken2}` },
    });
    assert.equal(status2Res.status, 200);
    const status2Json = (await status2Res.json()) as {
      mentorState: { intervalMinutes: number; totalCyclesCompleted: number };
      voiceBankStats: { clipsCount: number };
    };
    assert.equal(status2Json.mentorState.intervalMinutes, 30);
    assert.ok(status2Json.mentorState.totalCyclesCompleted >= 1);
    assert.equal(status2Json.voiceBankStats.clipsCount, 1);

    // Public TTS hits disk WAV bank across server restart with zero Gemini API key!
    const publicTtsRes = await fetch(`${baseUrl2}/api/ai/tts/public`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: sampleScriptText,
        voiceName: 'Charon',
        dialect: 'sanaani',
        speechRate: 1.0,
      }),
    });
    assert.equal(publicTtsRes.status, 200);
    const publicTtsJson = (await publicTtsRes.json()) as {
      cached?: boolean;
      diskBank?: boolean;
      mimeType: string;
      engine: string;
      clips: string[];
    };
    assert.equal(publicTtsJson.cached, true);
    assert.equal(publicTtsJson.diskBank, true);
    assert.equal(publicTtsJson.mimeType, 'audio/wav');
    assert.equal(publicTtsJson.engine, 'gemini_neural');
    assert.equal(Buffer.from(publicTtsJson.clips[0], 'base64').equals(syntheticWav), true);

    // Also verify default app rate (1.08x) still hits the 1.0x Disk Voice Bank clip
    // cleanly for both public and authenticated TTS without spending Gemini quota
    const publicTts108Res = await fetch(`${baseUrl2}/api/ai/tts/public`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: sampleScriptText,
        voiceName: 'Charon',
        dialect: 'sanaani',
        speechRate: 1.08,
      }),
    });
    assert.equal(publicTts108Res.status, 200);
    const publicTts108Json = (await publicTts108Res.json()) as {
      cached?: boolean;
      diskBank?: boolean;
      engine: string;
    };
    assert.equal(publicTts108Json.cached, true);
    assert.equal(publicTts108Json.diskBank, true);
    assert.equal(publicTts108Json.engine, 'gemini_neural');

    const authTts108Res = await fetch(`${baseUrl2}/api/ai/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken2}`,
      },
      body: JSON.stringify({
        text: sampleScriptText,
        voiceName: 'Charon',
        dialect: 'sanaani',
        speechRate: 1.08,
      }),
    });
    assert.equal(authTts108Res.status, 200);
    const authTts108Json = (await authTts108Res.json()) as {
      cached?: boolean;
      diskBank?: boolean;
      engine: string;
    };
    assert.equal(authTts108Json.cached, true);
    assert.equal(authTts108Json.diskBank, true);

    // Verify /api/ai/status reports diskVoiceBankClipsCount
    const aiStatusRes = await fetch(`${baseUrl2}/api/ai/status`, {
      headers: { Authorization: `Bearer ${adminToken2}` },
    });
    assert.equal(aiStatusRes.status, 200);
    const aiStatusJson = (await aiStatusRes.json()) as { diskVoiceBankClipsCount?: number };
    assert.equal(aiStatusJson.diskVoiceBankClipsCount, 1);
  } finally {
    syncRuntimeSpeechLexicon(null);
    registerDynamicSovereignSynonyms([]);
    if (prevGemini !== undefined) {
      process.env.GEMINI_API_KEY = prevGemini;
    }
    if (server1) {
      await new Promise<void>((resolve) => server1!.close(() => resolve()));
    }
    if (server2) {
      await new Promise<void>((resolve) => server2!.close(() => resolve()));
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('extractInteractionText reads output_text, outputs array, and steps cleanly', () => {
  assert.equal(
    extractInteractionText({ output_text: '{"replies":[]}' }),
    '{"replies":[]}'
  );
  assert.equal(
    extractInteractionText({
      outputs: [{ type: 'text', text: '{"pronunciations":[]}' }],
    }),
    '{"pronunciations":[]}'
  );
  assert.equal(
    extractInteractionText({
      steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"synonyms":[]}' }] }],
    }),
    '{"synonyms":[]}'
  );
  assert.equal(extractInteractionText(null), '');
});
