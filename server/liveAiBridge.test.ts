import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { WebSocket } from 'ws';
import { createPlatformApp } from './app';
import { LIVE_TOOL_DECLARATIONS } from './liveAiBridge';

function createTempDbPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-live-ai-test-'));
  return { dir, dbFilePath: path.join(dir, 'platform-db.json') };
}

test('Gemini can prepare purchases and bookings but cannot execute final confirmations', () => {
  const toolNames = new Set(LIVE_TOOL_DECLARATIONS.map((tool) => tool.name));

  for (const draftTool of [
    'prepare_purchase_draft',
    'prepare_craft_draft',
    'prepare_transport_draft',
  ]) {
    assert.equal(toolNames.has(draftTool), true, `${draftTool} should remain available`);
  }

  for (const confirmationTool of [
    'confirm_purchase',
    'confirm_craft_booking',
    'confirm_transport_booking',
  ]) {
    assert.equal(toolNames.has(confirmationTool), false, `${confirmationTool} must require UI confirmation`);
  }
});

async function startTestServer() {
  const { dir, dbFilePath } = createTempDbPath();
  const { app, db, sessionManager, handleLiveAiUpgrade } = createPlatformApp({
    dbFilePath,
    disableRateLimit: true,
  });

  const server = http.createServer(app);
  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws/ai-live') {
      handleLiveAiUpgrade(req, socket, head);
    } else {
      socket.destroy();
    }
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsBaseUrl = `ws://127.0.0.1:${addr.port}`;

  const customer = db.users.find((u) => u.role === 'customer');
  assert.ok(customer, 'Expected seeded customer user');
  customer.walletBalance = 200_000;
  const { token } = sessionManager.createSession(
    customer.id,
    customer.tokenVersion ?? 1
  );

  const cleanup = async () => {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await new Promise((r) => setTimeout(r, 60));
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  };

  return { baseUrl, wsBaseUrl, token, customer, db, sessionManager, cleanup };
}

test('Live AI Bridge enforces authentication on HTTP and WebSocket /ws/ai-live', async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'interpret_and_prepare', command: 'عسل سدر' }),
    });
    assert.equal(res.status, 401);

    // Unauthenticated WS must reject with 401
    const wsStatus = await new Promise<number>((resolve, reject) => {
      const ws = new WebSocket(`${ctx.wsBaseUrl}/ws/ai-live`);
      ws.on('unexpected-response', (_req, incoming) => {
        resolve(incoming.statusCode || 0);
      });
      ws.on('open', () => reject(new Error('Expected unauthenticated WS to fail')));
      ws.on('error', () => {
        // unexpected-response fires before close/error when status != 101
      });
    });
    assert.equal(wsStatus, 401);

    // Query string ?token= alone (without session cookie) must also reject with 401
    const queryOnlyStatus = await new Promise<number>((resolve, reject) => {
      const ws = new WebSocket(`${ctx.wsBaseUrl}/ws/ai-live?token=${encodeURIComponent(ctx.token)}`);
      ws.on('unexpected-response', (_req, incoming) => {
        resolve(incoming.statusCode || 0);
      });
      ws.on('open', () => reject(new Error('Expected query-token WS to fail without cookie')));
      ws.on('error', () => {
        // unexpected-response fires before close/error when status != 101
      });
    });
    assert.equal(queryOnlyStatus, 401);

    // Authenticated WS via HTTP-only session cookie connects and sends honest session_info
    const firstMsg = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const ws = new WebSocket(`${ctx.wsBaseUrl}/ws/ai-live`, {
        headers: { Cookie: `wasla_session=${ctx.token}` },
      });
      ws.on('message', (raw) => {
        const parsed = JSON.parse(raw.toString()) as Record<string, unknown>;
        if (parsed.type === 'session_info') {
          ws.close();
          resolve(parsed);
        }
      });
      ws.on('error', reject);
    });
    assert.equal(firstMsg.type, 'session_info');
    assert.equal(firstMsg.model, 'gemini-4-live');
  } finally {
    await ctx.cleanup();
  }
});

test('finance permission receives all account and transaction data without exposing unrelated orders', async () => {
  const ctx = await startTestServer();
  try {
    const financeStaff = {
      ...ctx.customer,
      id: 'usr-finance-ledger-test',
      name: 'موظف دفتر المالية',
      phone: '777000123',
      role: 'customer' as const,
      permissions: ['manage_finance_wallets' as const],
      tokenVersion: 1,
      walletBalance: 0,
    };
    ctx.db.users.push(financeStaff);
    ctx.db.transactions.unshift({
      id: 'tx-finance-ledger-only-test',
      actorUserId: financeStaff.id,
      fromUser: financeStaff.name,
      toUser: 'منصة كنز اليمن',
      walletProvider: 'jaib',
      referenceCode: 'FINANCE-LEDGER-ONLY',
      amount: 25,
      txType: 'order_commission',
      status: 'verified',
      createdAt: new Date().toISOString(),
    });
    const financeToken = ctx.sessionManager.createSession(financeStaff.id, 1).token;
    const res = await fetch(`${ctx.baseUrl}/api/state?sections=admin`, {
      headers: { Authorization: `Bearer ${financeToken}` },
    });
    assert.equal(res.status, 200);
    const state = (await res.json()) as {
      users: Array<{ id: string }>;
      transactions: Array<{ id: string }>;
      orders: Array<{ customerId: string }>;
    };

    assert.equal(state.users.length, ctx.db.users.length);
    assert.equal(state.transactions.length, ctx.db.transactions.length);
    assert.equal(state.orders.length, 0);

    const accountsRes = await fetch(`${ctx.baseUrl}/api/admin/finance/accounts`, {
      headers: { Authorization: `Bearer ${financeToken}` },
    });
    assert.equal(accountsRes.status, 200);
    const accountsBody = (await accountsRes.json()) as {
      accounts: Array<{ userId: string }>;
      totalAccounts: number;
      totalTransactions: number;
    };
    assert.equal(accountsBody.totalAccounts, ctx.db.users.length);
    assert.equal(accountsBody.accounts.length, ctx.db.users.length);
    assert.equal(accountsBody.totalTransactions, ctx.db.transactions.length);

    const statementRes = await fetch(
      `${ctx.baseUrl}/api/admin/finance/accounts/${encodeURIComponent(financeStaff.id)}/transactions`,
      { headers: { Authorization: `Bearer ${financeToken}` } }
    );
    assert.equal(statementRes.status, 200);
    const statementBody = (await statementRes.json()) as {
      transactions: Array<{ id: string }>;
    };
    assert.ok(statementBody.transactions.some((tx) => tx.id === 'tx-finance-ledger-only-test'));

    const deniedAccountsRes = await fetch(`${ctx.baseUrl}/api/admin/finance/accounts`, {
      headers: { Authorization: `Bearer ${ctx.token}` },
    });
    assert.equal(deniedAccountsRes.status, 403);

    const customerRes = await fetch(`${ctx.baseUrl}/api/state?sections=admin`, {
      headers: { Authorization: `Bearer ${ctx.token}` },
    });
    const customerState = (await customerRes.json()) as {
      users: Array<{ id: string }>;
      transactions: Array<{ id: string }>;
    };
    assert.equal(customerState.users.length, 1);
    assert.ok(customerState.transactions.length < ctx.db.transactions.length);
  } finally {
    await ctx.cleanup();
  }
});

test('Live AI Bridge completes full prepare -> confirm purchase -> check_live_status flow', async () => {
  const ctx = await startTestServer();
  try {
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ctx.token}`,
    };

    const prepRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'interpret_and_prepare',
        command: 'أريد شراء ٢ عسل سدر دوعني',
        currencyCode: 'YER',
      }),
    });
    assert.equal(prepRes.status, 200);
    const prepJson = (await prepRes.json()) as {
      ok: boolean;
      draft: { kind: string; storeId: string; items: { productId: string; qty: number }[]; totalPayableYer: number };
    };
    assert.equal(prepJson.ok, true);
    assert.equal(prepJson.draft.kind, 'order');
    assert.equal(prepJson.draft.items[0].productId, 'prd-201');
    assert.equal(prepJson.draft.items[0].qty, 2);

    const beforeBalance = ctx.customer.walletBalance;
    const product = ctx.db.products.find((p) => p.id === 'prd-201');
    const beforeStock = product?.stockQty ?? 0;

    const confirmRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'confirm_purchase',
        storeId: prepJson.draft.storeId,
        items: prepJson.draft.items.map((i) => ({ productId: i.productId, qty: i.qty })),
        dropoffGovernorate: 'أمانة العاصمة',
        dropoffDistrict: 'السبعين',
        dropoffAddress: 'شارع الخمسين جوار المستشفى السعودي',
        paymentMethod: 'cod',
        payFromWallet: true,
        currencyCode: 'YER',
      }),
    });
    assert.equal(confirmRes.status, 200);
    const confirmJson = (await confirmRes.json()) as {
      ok: boolean;
      receipt: { kind: string; trackingCode: string; deliveryPin: string; id: string };
      walletBalance: number;
    };
    assert.equal(confirmJson.ok, true);
    assert.equal(confirmJson.receipt.kind, 'order');
    assert.match(confirmJson.receipt.trackingCode, /^KNZ-\d{4}$/);
    assert.ok(confirmJson.receipt.deliveryPin && confirmJson.receipt.deliveryPin.length >= 4);
    assert.equal(confirmJson.walletBalance, beforeBalance - prepJson.draft.totalPayableYer);
    assert.equal(product?.stockQty, beforeStock - 2);

    // Stage 4 status lookup returns trackingCode + deliveryPin
    const trackRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'check_live_status',
        trackingCode: confirmJson.receipt.trackingCode,
      }),
    });
    assert.equal(trackRes.status, 200);
    const trackJson = (await trackRes.json()) as {
      ok: boolean;
      receipt: { trackingCode: string; deliveryPin: string };
    };
    assert.equal(trackJson.receipt.trackingCode, confirmJson.receipt.trackingCode);
    assert.equal(trackJson.receipt.deliveryPin, confirmJson.receipt.deliveryPin);

    // Hands-free voice confirmation ("نعم اعتمد") directly confirms activeDraft without extra button clicks
    const voicePrepRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'interpret_and_prepare',
        command: 'أريد شراء عسل سدر دوعني',
        currencyCode: 'YER',
      }),
    });
    assert.equal(voicePrepRes.status, 200);
    const voicePrepJson = (await voicePrepRes.json()) as {
      draft: Record<string, unknown>;
    };
    const voiceConfirmRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'interpret_and_prepare',
        command: 'نعم اعتمد',
        activeDraftKind: 'order',
        activeDraft: {
          ...voicePrepJson.draft,
          dropoffGovernorate: 'أمانة العاصمة',
          dropoffDistrict: 'السبعين',
          dropoffAddress: 'شارع حدة جوار جولة المصباحي',
          paymentMethod: 'cod',
          payFromWallet: true,
        },
        currencyCode: 'YER',
      }),
    });
    assert.equal(voiceConfirmRes.status, 200);
    const voiceConfirmJson = (await voiceConfirmRes.json()) as {
      ok: boolean;
      receipt?: { kind: string; trackingCode: string; deliveryPin: string };
    };
    assert.equal(voiceConfirmJson.ok, true);
    assert.equal(voiceConfirmJson.receipt?.kind, 'order');
    assert.match(voiceConfirmJson.receipt?.trackingCode || '', /^KNZ-\d{4}$/);
  } finally {
    await ctx.cleanup();
  }
});

test('Live AI Bridge completes craft quote, transport booking, and rejects duplicate transfer references', async () => {
  const ctx = await startTestServer();
  try {
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ctx.token}`,
    };

    // Craft draft & confirm
    const craftPrep = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'interpret_and_prepare',
        command: 'احجز لي فني صيانة طاقة شمسية عاجل',
      }),
    });
    assert.equal(craftPrep.status, 200);
    const craftPrepJson = (await craftPrep.json()) as { draft: { kind: string; storeId: string; problemTitle: string } };
    assert.equal(craftPrepJson.draft.kind, 'craft_quote');

    const craftConfirm = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'confirm_craft_booking',
        ...craftPrepJson.draft,
      }),
    });
    assert.equal(craftConfirm.status, 200);
    const craftConfirmJson = (await craftConfirm.json()) as { receipt: { kind: string; status: string } };
    assert.equal(craftConfirmJson.receipt.kind, 'craft_quote');
    assert.equal(craftConfirmJson.receipt.status, 'pending_quote');

    // Transport draft & confirm
    const trPrep = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'interpret_and_prepare',
        command: 'أبغى توصيل طرد عاجل سيارة بيك اب',
      }),
    });
    assert.equal(trPrep.status, 200);
    const trPrepJson = (await trPrep.json()) as { draft: { kind: string; vehicleType: string; cargoTitle: string } };
    assert.equal(trPrepJson.draft.kind, 'transport');

    const trConfirm = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'confirm_transport_booking',
        ...trPrepJson.draft,
        paymentMethod: 'cod',
      }),
    });
    assert.equal(trConfirm.status, 200);
    const trConfirmJson = (await trConfirm.json()) as { receipt: { kind: string; trackingCode: string } };
    assert.equal(trConfirmJson.receipt.kind, 'transport');
    assert.match(trConfirmJson.receipt.trackingCode, /^TR-\d{4}$/);

    // Duplicate transfer reference must fail with 409
    const uniqueRef = 'JB-99887766';
    const topup1 = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'submit_wallet_topup',
        amount: 5000,
        walletProvider: 'jaib',
        referenceCode: uniqueRef,
      }),
    });
    assert.equal(topup1.status, 200);

    const topupDup = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'submit_wallet_topup',
        amount: 5000,
        walletProvider: 'jaib',
        referenceCode: uniqueRef,
      }),
    });
    assert.equal(topupDup.status, 409);
  } finally {
    await ctx.cleanup();
  }
});

test('Live AI Bridge supports Jex-style daily briefing, visual browse, scheduling, payment reminder, and navigation', async () => {
  const {
    parseLiveCommandToActionIntent,
    extractSchedulePreference,
    computeLiveMilestoneCompletedCount,
  } = await import('../src/utils/liveAssistantEngine');

  assert.equal(parseLiveCommandToActionIntent('في شي جديد؟').kind, 'daily_briefing');
  const combinedBrowse = parseLiveCommandToActionIntent('استعرض المتاجر والمنتجات');
  assert.equal(combinedBrowse.kind, 'browse_marketplace');
  assert.equal(combinedBrowse.browseScope, 'all');
  assert.equal(parseLiveCommandToActionIntent('استعرض المتاجر فقط').browseScope, 'store');
  assert.equal(parseLiveCommandToActionIntent('أرسل تذكير دفع').kind, 'payment_reminder');
  const schedIntent = parseLiveCommandToActionIntent('حدد موعد بكرة الساعة 2:30 العصر');
  assert.equal(schedIntent.kind, 'schedule_appointment');
  assert.match(schedIntent.preferredSlot || '', /2:30/);
  assert.equal(extractSchedulePreference('غداً الساعة 4 مساءً').preferredSlot, '4:00 مساءً');
  assert.equal(
    computeLiveMilestoneCompletedCount({
      hasBriefingOrBrowse: true,
      hasDraft: false,
      isSubmitting: false,
      hasReceipt: true,
      receiptStatus: 'awaiting_driver',
    }),
    6
  );

  const ctx = await startTestServer();
  try {
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ctx.token}`,
    };

    // 1. Browse marketplace visually
    const browseRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'interpret_and_prepare',
        command: 'استعرض المتاجر والمنتجات',
        currencyCode: 'YER',
      }),
    });
    assert.equal(browseRes.status, 200);
    const browseJson = (await browseRes.json()) as {
      ok: boolean;
      browseItems: { id: string; kind: string; title: string }[];
    };
    assert.equal(browseJson.ok, true);
    assert.ok(Array.isArray(browseJson.browseItems) && browseJson.browseItems.length >= 2);
    assert.ok(browseJson.browseItems.some((b) => b.kind === 'product'));

    // 2. Book a craft inspection then schedule an appointment on it
    const craftConfirmRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'confirm_craft_booking',
        storeId: ctx.db.stores.find((s) => s.vendorType === 'craftsman')?.id || 'str-301',
        problemTitle: 'صيانة وتنظيف مكيف',
        problemDescription: 'المكيف يحتاج تنظيف وفحص غاز التبريد في الموقع',
      }),
    });
    assert.equal(craftConfirmRes.status, 200);

    const schedRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'interpret_and_prepare',
        command: 'حدد موعد بكرة الساعة 2:30 العصر',
      }),
    });
    assert.equal(schedRes.status, 200);
    const schedJson = (await schedRes.json()) as {
      ok: boolean;
      quote?: { preferredDate?: string; preferredSlot?: string };
    };
    assert.equal(schedJson.ok, true);
    assert.ok(schedJson.quote?.preferredDate);
    assert.match(schedJson.quote?.preferredSlot || '', /2:30/);

    // 3. Daily briefing returns active craft/order items
    const briefRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'interpret_and_prepare',
        command: 'وش الجديد؟',
      }),
    });
    assert.equal(briefRes.status, 200);
    const briefJson = (await briefRes.json()) as {
      ok: boolean;
      briefingItems: { id: string; kind: string }[];
    };
    assert.equal(briefJson.ok, true);
    assert.ok(Array.isArray(briefJson.briefingItems) && briefJson.briefingItems.length >= 1);

    // 4. Create an order then send polite payment reminder
    const orderRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'confirm_purchase',
        productId: 'prd-201',
        quantity: 1,
        dropoffAddress: 'شارع الزبيري جوار الجوازات',
        paymentMethod: 'cod',
      }),
    });
    assert.equal(orderRes.status, 200);
    const orderJson = (await orderRes.json()) as {
      receipt: { trackingCode: string };
    };

    const reminderRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'interpret_and_prepare',
        command: `أرسل تذكير دفع ${orderJson.receipt.trackingCode}`,
      }),
    });
    assert.equal(reminderRes.status, 200);
    const reminderJson = (await reminderRes.json()) as {
      ok: boolean;
      reminderInfo: { trackingCode: string; paymentLink: string; messageTextAr: string };
    };
    assert.equal(reminderJson.ok, true);
    assert.equal(reminderJson.reminderInfo.trackingCode, orderJson.receipt.trackingCode);
    assert.ok(reminderJson.reminderInfo.paymentLink.includes(orderJson.receipt.trackingCode));

    // 5. Navigate section
    const navRes = await fetch(`${ctx.baseUrl}/api/ai/live/action`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'interpret_and_prepare',
        command: 'افتح سوق الحراج',
      }),
    });
    assert.equal(navRes.status, 200);
    const navJson = (await navRes.json()) as {
      ok: boolean;
      navigationTarget?: { section: string };
    };
    assert.equal(navJson.navigationTarget?.section, 'haraj');
  } finally {
    await ctx.cleanup();
  }
});

test('Live AI Bridge validates auth & payload on /api/ai/live/transcribe and handles WS narrate frames cleanly', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Unauthenticated transcribe must fail with 401
    const unauthRes = await fetch(`${ctx.baseUrl}/api/ai/live/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64: 'invalid', mimeType: 'audio/webm' }),
    });
    assert.equal(unauthRes.status, 401);

    // 2. Invalid/short base64 audio must fail with 400
    const badRes = await fetch(`${ctx.baseUrl}/api/ai/live/transcribe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ctx.token}`,
      },
      body: JSON.stringify({ audioBase64: 'abc', mimeType: 'audio/webm' }),
    });
    assert.equal(badRes.status, 400);

    // 3. Authenticated WS accepts narrate frame cleanly without throwing or duplicating database orders
    const orderCountBefore = ctx.db.orders.length;
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`${ctx.wsBaseUrl}/ws/ai-live`, {
        headers: { Cookie: `wasla_session=${ctx.token}` },
      });
      const timer = setTimeout(() => {
        ws.close();
        resolve();
      }, 2500);

      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as { type?: string };
        if (msg.type === 'session_info') {
          ws.send(
            JSON.stringify({
              type: 'narrate',
              text: 'تم استعراض المنتجات المتوفرة بنجاح.',
            })
          );
        } else if (msg.type === 'live_ready' || msg.type === 'fallback_mode') {
          clearTimeout(timer);
          ws.send(JSON.stringify({ type: 'stop' }));
          ws.close();
          resolve();
        }
      });
      ws.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    assert.equal(ctx.db.orders.length, orderCountBefore);
  } finally {
    await ctx.cleanup();
  }
});

test('Live AI Bridge executes parallel cached community queries rapidly and supports fast product matching', async () => {
  const ctx = await startTestServer();
  try {
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ctx.token}`,
    };

    const startedAt = Date.now();
    const responses = await Promise.all([
      fetch(`${ctx.baseUrl}/api/ai/live/action`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          action: 'interpret_and_prepare',
          command: 'أظهر لي المستشفيات والعيادات المتاحة',
        }),
      }),
      fetch(`${ctx.baseUrl}/api/ai/live/action`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          action: 'interpret_and_prepare',
          command: 'ما هي أحدث الوظائف الشاغرة المتوفرة؟',
        }),
      }),
      fetch(`${ctx.baseUrl}/api/ai/live/action`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          action: 'interpret_and_prepare',
          command: 'كم أسعار الصرف اليوم للريال السعودي والدولار؟',
        }),
      }),
      fetch(`${ctx.baseUrl}/api/ai/live/action`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          action: 'interpret_and_prepare',
          command: 'أريد شراء عسل سدر دوعني',
        }),
      }),
    ]);

    const elapsedMs = Date.now() - startedAt;
    for (const r of responses) {
      assert.equal(r.status, 200);
    }
    const [hcJson, jobsJson, qaJson, orderJson] = await Promise.all(
      responses.map((r) => r.json() as Promise<Record<string, unknown>>)
    );
    assert.equal(hcJson.ok, true);
    assert.equal(jobsJson.ok, true);
    assert.equal(qaJson.ok, true);
    assert.equal(orderJson.ok, true);
    assert.ok(elapsedMs < 2000, `Expected 4 parallel live actions under 2000ms, got ${elapsedMs}ms`);
  } finally {
    await ctx.cleanup();
  }
});
