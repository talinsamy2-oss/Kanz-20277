import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createPlatformApp } from '../../server/app';
import { hashPassword } from '../../server/security';

async function startBusinessTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasla-biz-test-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const sessionSecret = 'wasla-biz-test-secret-minimum-32-bytes-key!!';

  const { app, db } = createPlatformApp({
    dbFilePath,
    sessionSecret,
    disableRateLimit: true,
  });

  // Set deterministic test credentials
  const merch1 = db.users.find((u) => u.id === 'usr-merchant-1');
  if (merch1) {
    merch1.passwordHash = hashPassword('Merch1Pass#2026');
    merch1.mustResetPassword = false;
  }
  const cust1 = db.users.find((u) => u.id === 'usr-customer-1');
  if (cust1) {
    cust1.passwordHash = hashPassword('Cust1Pass#2026');
    cust1.mustResetPassword = false;
  }

  // Create a second independent store + merchant for Store Isolation (IDOR) & Wholesale tests
  const merch2Id = 'usr-merchant-b2b';
  db.users.push({
    id: merch2Id,
    name: 'تاجر متجر النخبة',
    phone: '774455667',
    email: 'merch2@wasla-dev.local',
    role: 'merchant',
    permissions: [
      'view_storefront',
      'place_orders',
      'merchant_portal',
      'manage_merchant_categories',
    ],
    governorate: 'عدن',
    district: 'كريتر',
    whatsappVerified: true,
    accountStatus: 'active',
    walletBalance: 50000,
    preferredWallet: 'jaib',
    walletNumber: '774455667',
    rating: 5,
    passwordHash: hashPassword('Merch2Pass#2026'),
    mustResetPassword: false,
    tokenVersion: 1,
    createdAt: new Date().toISOString(),
  });
  db.stores.push({
    id: 'st-b2b-2',
    ownerId: merch2Id,
    vendorType: 'store',
    name: 'متجر النخبة بالجملة',
    category: 'بقالة ومواد غذائية',
    governorate: 'عدن',
    district: 'كريتر',
    description: 'متجر جملة مستقل',
    image: '',
    rating: 5,
    deliveryMinutes: 30,
    verified: true,
    isOpen: true,
  });

  // Also create an ordinary user account to assign as store cashier
  db.users.push({
    id: 'usr-cashier-1',
    name: 'أمين صندوق 1',
    phone: '778899001',
    role: 'customer',
    permissions: ['view_storefront', 'place_orders'],
    governorate: 'صنعاء',
    district: 'السبعين',
    whatsappVerified: true,
    accountStatus: 'active',
    walletBalance: 0,
    preferredWallet: 'jaib',
    walletNumber: '778899001',
    rating: 5,
    passwordHash: hashPassword('CashierPass#2026'),
    mustResetPassword: false,
    tokenVersion: 1,
    createdAt: new Date().toISOString(),
  });

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  async function loginAs(identifier: string, password: string) {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });
    const data = await res.json();
    assert.equal(res.status, 200, `Login failed for ${identifier}: ${JSON.stringify(data)}`);
    return data.token as string;
  }

  return {
    baseUrl,
    db,
    loginAs,
    cleanup: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          fs.rmSync(tmpDir, { recursive: true, force: true });
          resolve();
        });
      }),
  };
}

test('Wasla Business Phase 1 Integration: Profile Edit Fix, Unified Inventory, Atomic Invoices, Stocktake, RBAC & Cross-Store Isolation', async (t) => {
  const ctx = await startBusinessTestServer();
  t.after(async () => {
    await ctx.cleanup();
  });

  const merch1Token = await ctx.loginAs('773445566', 'Merch1Pass#2026');
  const merch2Token = await ctx.loginAs('774455667', 'Merch2Pass#2026');
  const cust1Token = await ctx.loginAs('771223344', 'Cust1Pass#2026');
  const cashierToken = await ctx.loginAs('778899001', 'CashierPass#2026');

  // 1. Profile Edit Save Fix: validates name >= 2 chars & persists across state reloads
  const badProfRes = await fetch(`${ctx.baseUrl}/api/users/usr-customer-1/profile`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cust1Token}`,
    },
    body: JSON.stringify({ name: 'أ' }),
  });
  assert.equal(badProfRes.status, 400);

  const okProfRes = await fetch(`${ctx.baseUrl}/api/users/usr-customer-1/profile`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cust1Token}`,
    },
    body: JSON.stringify({
      name: 'يحيى المنصور المحدّث',
      email: 'yahya.updated@wasla-dev.local',
      district: 'حدة',
    }),
  });
  assert.equal(okProfRes.status, 200);
  const okProfData = await okProfRes.json();
  assert.equal(okProfData.user.name, 'يحيى المنصور المحدّث');
  assert.equal(okProfData.user.email, 'yahya.updated@wasla-dev.local');

  // 2. Store 1 Manager Settings & Policies
  const settingsRes = await fetch(`${ctx.baseUrl}/api/business/st-1/settings`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      businessSettings: {
        allowNegativeStock: false,
        taxRateBps: 500, // 5%
        defaultInvoiceFee: 100,
        wholesaleEnabled: true,
      },
    }),
  });
  assert.equal(settingsRes.status, 200);

  // 3. Create Product with Unit Conversions (قطعة + كرتون x12) & Opening Stock = 30
  const createProdRes = await fetch(`${ctx.baseUrl}/api/business/st-1/products`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      title: 'حليب مجفف ممتاز',
      barcode: '6299998887771',
      price: 2000,
      purchasePrice: 1600,
      baseUnit: 'قطعة',
      initialStockQty: 30,
      minStock: 10,
      unitConversions: [
        { unitName: 'كرتون', factorToBase: 12, salePrice: 23000 },
      ],
    }),
  });
  assert.equal(createProdRes.status, 201);
  const { product: milkProd } = await createProdRes.json();
  assert.equal(milkProd.stockQty, 30);

  // Forbid direct stockQty tampering via PATCH
  const directStockEdit = await fetch(
    `${ctx.baseUrl}/api/business/st-1/products/${milkProd.id}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({ stockQty: 999 }),
    }
  );
  assert.equal(directStockEdit.status, 400);

  // 4. Create Sales Invoice using Carton unit (1 carton = 12 pcs -> stock drops 30 -> 18)
  // Also verifies idempotency via operationId & atomic invoice numbering INV-00001
  const opId = 'op-pos-sale-001';
  const invPayload = {
    invoiceType: 'sale',
    contactName: 'بقالة النصر',
    items: [
      {
        productId: milkProd.id,
        unitName: 'كرتون',
        qty: 1,
        // Try sending tampered price from client (server must ignore & use 23000!)
        unitPrice: 1,
      },
    ],
    paidAmount: 10000,
    paymentMethod: 'cod',
    dueDate: '2026-12-30',
    operationId: opId,
  };
  const invRes1 = await fetch(`${ctx.baseUrl}/api/business/st-1/invoices`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify(invPayload),
  });
  assert.equal(invRes1.status, 201);
  const invData1 = await invRes1.json();
  assert.equal(invData1.invoice.invoiceNumber, 'INV-00001');
  // 23000 + 5% (1150) + 100 fee = 24250
  assert.equal(invData1.invoice.grandTotal, 24250);
  assert.equal(invData1.invoice.status, 'partial');
  assert.equal(invData1.invoice.dueAmount, 14250);

  // Duplicate retry with same operationId must deduplicate without double deducting!
  const invResDup = await fetch(`${ctx.baseUrl}/api/business/st-1/invoices`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify(invPayload),
  });
  assert.equal(invResDup.status, 200);
  const invDupData = await invResDup.json();
  assert.equal(invDupData.deduplicated, true);

  // Verify stock is strictly 18 (30 - 12, not 6!)
  const wsAfterInv = await (
    await fetch(`${ctx.baseUrl}/api/business/st-1/workspace`, {
      headers: { Authorization: `Bearer ${merch1Token}` },
    })
  ).json();
  const milkAfterInv = wsAfterInv.products.find((p: any) => p.id === milkProd.id);
  assert.equal(milkAfterInv.stockQty, 18);

  // 5. Finalized invoice cannot be silently edited (405), must use payment or credit note
  const silentPatchInv = await fetch(
    `${ctx.baseUrl}/api/business/st-1/invoices/${invData1.invoice.id}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({ grandTotal: 100 }),
    }
  );
  assert.equal(silentPatchInv.status, 405);

  // 6. Unified Inventory Check: Public Storefront /api/orders shares the SAME stockQty=18!
  // Customer tries ordering 20 pieces when only 18 exist -> 409 rejected!
  const oversellOrder = await fetch(`${ctx.baseUrl}/api/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cust1Token}`,
    },
    body: JSON.stringify({
      storeId: 'st-1',
      dropoffGovernorate: 'صنعاء',
      dropoffDistrict: 'السبعين',
      dropoffAddress: 'حي السبعين شارع 14',
      items: [{ productId: milkProd.id, title: milkProd.title, qty: 20, unitPrice: 2000 }],
      paymentMethod: 'cod',
    }),
  });
  assert.equal(oversellOrder.status, 409);

  // Ordering 5 pieces succeeds & reduces unified stock from 18 to 13!
  const validOrder = await fetch(`${ctx.baseUrl}/api/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cust1Token}`,
    },
    body: JSON.stringify({
      storeId: 'st-1',
      dropoffGovernorate: 'صنعاء',
      dropoffDistrict: 'السبعين',
      dropoffAddress: 'حي السبعين شارع 14',
      items: [{ productId: milkProd.id, title: milkProd.title, qty: 5, unitPrice: 2000 }],
      paymentMethod: 'cod',
    }),
  });
  assert.equal(validOrder.status, 201);

  const wsAfterOrder = await (
    await fetch(`${ctx.baseUrl}/api/business/st-1/workspace`, {
      headers: { Authorization: `Bearer ${merch1Token}` },
    })
  ).json();
  assert.equal(
    wsAfterOrder.products.find((p: any) => p.id === milkProd.id).stockQty,
    13
  );

  // 7. Credit Note / Return restores stock (13 + 12 = 25) & marks original invoice returned
  const returnRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/invoices/${invData1.invoice.id}/return`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({ reason: 'إرجاع كرتون من العميل' }),
    }
  );
  assert.equal(returnRes.status, 201);
  const retData = await returnRes.json();
  assert.equal(retData.creditNote.invoiceType, 'credit_note');
  assert.equal(retData.creditNote.originalInvoiceId, invData1.invoice.id);

  // 8. Stocktake Session Approval: recorded 25 -> actual 24 -> variance -1
  const stRes = await fetch(`${ctx.baseUrl}/api/business/st-1/stocktakes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      approveImmediately: true,
      notes: 'جرد مسائي',
      counts: [{ productId: milkProd.id, actualQty: 24, reason: 'عجز عبوة' }],
    }),
  });
  assert.equal(stRes.status, 201);
  const stData = await stRes.json();
  assert.equal(stData.session.status, 'approved');
  assert.equal(stData.session.items[0].varianceQty, -1);
  assert.ok(stData.session.approvedByName);

  // 9. Store Staff RBAC Least-Privilege + Cross-Store IDOR Protection
  const ownerAssignBlocked = await fetch(`${ctx.baseUrl}/api/business/st-1/staff`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      phone: '778899001',
      storeRole: 'owner',
    }),
  });
  assert.equal(ownerAssignBlocked.status, 403);

  const addCashierRes = await fetch(`${ctx.baseUrl}/api/business/st-1/staff`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      phone: '778899001',
      storeRole: 'cashier',
    }),
  });
  assert.equal(addCashierRes.status, 201);

  // Cashier CAN see Store 1 in /api/business/my-stores
  const cashierStores = await (
    await fetch(`${ctx.baseUrl}/api/business/my-stores`, {
      headers: { Authorization: `Bearer ${cashierToken}` },
    })
  ).json();
  assert.equal(cashierStores.stores.length, 1);
  assert.equal(cashierStores.stores[0].store.id, 'st-1');

  // Cashier CANNOT approve stocktakes or manage store staff (403)
  const cashierStocktake = await fetch(`${ctx.baseUrl}/api/business/st-1/stocktakes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cashierToken}`,
    },
    body: JSON.stringify({
      approveImmediately: true,
      counts: [{ productId: milkProd.id, actualQty: 20 }],
    }),
  });
  assert.equal(cashierStocktake.status, 403);

  // Cross-Store IDOR: Merchant 2 (owner of st-2) gets 403 on ALL Store 1 endpoints
  const idorWorkspace = await fetch(`${ctx.baseUrl}/api/business/st-1/workspace`, {
    headers: { Authorization: `Bearer ${merch2Token}` },
  });
  assert.equal(idorWorkspace.status, 403);

  const idorInvoice = await fetch(`${ctx.baseUrl}/api/business/st-1/invoices`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch2Token}`,
    },
    body: JSON.stringify(invPayload),
  });
  assert.equal(idorInvoice.status, 403);

  // 10. CSV Contact Import & Formula-Safe Export
  const csvImportRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/contacts/import`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({
        csvText: 'name,phone,contactType\nمورد الخير,772233445,supplier\n=1+1,773344556,customer',
      }),
    }
  );
  assert.equal(csvImportRes.status, 201);
  const csvExportRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/contacts/export`,
    {
      headers: { Authorization: `Bearer ${merch1Token}` },
    }
  );
  assert.equal(csvExportRes.status, 200);
  const exportedText = await csvExportRes.text();
  assert.ok(exportedText.includes("'=1+1"), 'Formula cell must be escaped on export');
});

test('Wasla Business Phase 2 & 3 Integration: Expenses, Financial Reports, Offers Lifecycle & Storefront Checkout, B2B Wholesale & Linked Delivery', async (t) => {
  const ctx = await startBusinessTestServer();
  t.after(async () => {
    await ctx.cleanup();
  });

  const merch1Token = await ctx.loginAs('773445566', 'Merch1Pass#2026');
  const merch2Token = await ctx.loginAs('774455667', 'Merch2Pass#2026');
  const cust1Token = await ctx.loginAs('771223344', 'Cust1Pass#2026');

  // Create product on st-1 with initialStockQty=25, price=5000, purchasePrice=3500
  const prodRes = await fetch(`${ctx.baseUrl}/api/business/st-1/products`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      title: 'بن يافعي فاخر 1 كجم',
      price: 5000,
      purchasePrice: 3500,
      baseUnit: 'كيس',
      initialStockQty: 25,
      unitConversions: [
        { unitName: 'ربطة 5 أكياس', factorToBase: 5, salePrice: 24000 },
      ],
    }),
  });
  assert.equal(prodRes.status, 201);
  const { product: coffeeProd } = await prodRes.json();

  // 1. Phase 2: Expense + Date-Range Financial Report (honest COGS + platform commission separation)
  const expRes = await fetch(`${ctx.baseUrl}/api/business/st-1/expenses`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      category: 'إيجار وكهرباء',
      title: 'فاتورة كهرباء المحمصة',
      amount: 4500,
      paymentMethod: 'cod',
    }),
  });
  assert.equal(expRes.status, 201);

  const reportRes = await fetch(`${ctx.baseUrl}/api/business/st-1/reports`, {
    headers: { Authorization: `Bearer ${merch1Token}` },
  });
  assert.equal(reportRes.status, 200);
  const { summary } = await reportRes.json();
  assert.equal(summary.expensesTotal, 4500);
  assert.ok(typeof summary.platformOrdersCommission === 'number');
  assert.ok(typeof summary.platformOrdersDeliveryFees === 'number');
  assert.ok(typeof summary.platformOrdersMerchantNet === 'number');
  assert.ok(summary.documentedGrossMarginNote.length > 10);

  // 2. Phase 2: Promotional Offer validations, draft -> publish, Storefront purchase & auto-depletion
  const invalidOfferPriceRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/offers`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({
        productId: coffeeProd.id,
        title: 'عرض غير صالح بالسعر',
        offerPrice: 6000,
        maxQuantity: 2,
        endsAt: new Date(Date.now() + 86400_000).toISOString(),
        publishedToStorefront: false,
      }),
    }
  );
  assert.equal(invalidOfferPriceRes.status, 400);

  const overStockOfferRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/offers`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({
        productId: coffeeProd.id,
        title: 'عرض كمية زائدة عن المخزون',
        offerPrice: 4000,
        maxQuantity: 50,
        endsAt: new Date(Date.now() + 86400_000).toISOString(),
        publishedToStorefront: false,
      }),
    }
  );
  assert.equal(overStockOfferRes.status, 409);

  // Create valid offer as draft first (explicit consent check: NOT published yet!)
  const createOfferRes = await fetch(`${ctx.baseUrl}/api/business/st-1/offers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      productId: coffeeProd.id,
      title: 'عرض الأسبوع الذهبي على البن اليافعي',
      offerPrice: 4200,
      maxQuantity: 3,
      endsAt: new Date(Date.now() + 86400_000).toISOString(),
      publishedToStorefront: false,
      terms: 'الحد الأقصى 3 أكياس للعرض',
    }),
  });
  assert.equal(createOfferRes.status, 201);
  const { offer: createdOffer } = await createOfferRes.json();
  assert.equal(createdOffer.status, 'draft');

  // Verify NOT exposed publicly while draft
  const pubOffersBefore = await (
    await fetch(`${ctx.baseUrl}/api/public/offers`)
  ).json();
  assert.ok(!pubOffersBefore.offers.some((o: any) => o.id === createdOffer.id));

  // Explicitly publish offer
  const pubToggleRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/offers/${createdOffer.id}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({ publishedToStorefront: true }),
    }
  );
  assert.equal(pubToggleRes.status, 200);

  const pubOffersAfter = await (
    await fetch(`${ctx.baseUrl}/api/public/offers`)
  ).json();
  assert.ok(pubOffersAfter.offers.some((o: any) => o.id === createdOffer.id));

  // Customer buys all 3 units of the offer via public storefront /api/orders
  // Pass tampered unitPrice=100 to verify server enforces offer.offerPrice (4200)!
  const offerOrderRes = await fetch(`${ctx.baseUrl}/api/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cust1Token}`,
    },
    body: JSON.stringify({
      storeId: 'st-1',
      dropoffGovernorate: 'أمانة العاصمة',
      dropoffDistrict: 'السبعين',
      dropoffAddress: 'شارع حدة جولة المصباحي',
      items: [
        {
          productId: coffeeProd.id,
          title: coffeeProd.title,
          qty: 3,
          unitPrice: 100,
          offerId: createdOffer.id,
        },
      ],
      paymentMethod: 'cod',
    }),
  });
  assert.equal(offerOrderRes.status, 201);
  const { order: offerOrd } = await offerOrderRes.json();
  // 3 * 4200 = 12600 subtotal
  assert.equal(offerOrd.financials.orderSubtotal, 12600);

  // Verify unified stock dropped 25 -> 22 and offer auto-transitioned to 'depleted'
  const wsAfterOffer = await (
    await fetch(`${ctx.baseUrl}/api/business/st-1/workspace`, {
      headers: { Authorization: `Bearer ${merch1Token}` },
    })
  ).json();
  const prodAfterOffer = wsAfterOffer.products.find(
    (p: any) => p.id === coffeeProd.id
  );
  const offerAfterDepletion = wsAfterOffer.offers.find(
    (o: any) => o.id === createdOffer.id
  );
  assert.equal(prodAfterOffer.stockQty, 22);
  assert.equal(offerAfterDepletion.soldQuantity, 3);
  assert.equal(offerAfterDepletion.status, 'depleted');

  // 3. Phase 3: «وصلة جملة» Wholesale Listing, Bulk Tier Pricing, Chat & Linked Delivery Order
  const listingRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/wholesale/listings`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({
        productId: coffeeProd.id,
        unitName: 'ربطة 5 أكياس',
        minOrderQty: 1,
        baseWholesalePrice: 22000,
        tiers: [{ minQty: 2, unitPrice: 20000 }],
        notes: 'توصيل لجميع المحافظات',
      }),
    }
  );
  assert.equal(listingRes.status, 201);
  const { listing } = await listingRes.json();
  assert.equal(listing.conversionFactor, 5);

  // Buyer Store 2 checks wholesale catalog & orders 2 bundles (10 base units) with delivery
  const catalogRes = await fetch(
    `${ctx.baseUrl}/api/business/wholesale/catalog`,
    {
      headers: { Authorization: `Bearer ${merch2Token}` },
    }
  );
  assert.equal(catalogRes.status, 200);
  const { listings } = await catalogRes.json();
  assert.ok(listings.some((l: any) => l.id === listing.id));

  const merch1WalletBefore =
    ctx.db.users.find((u) => u.id === 'usr-merchant-1')?.walletBalance ?? 0;

  const wOrderRes = await fetch(
    `${ctx.baseUrl}/api/business/st-b2b-2/wholesale/orders`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch2Token}`,
      },
      body: JSON.stringify({
        sellerStoreId: 'st-1',
        items: [{ listingId: listing.id, qty: 2 }],
        requiresDelivery: true,
        notes: 'التسليم خلال يومين إلى عدن - كريتر',
      }),
    }
  );
  assert.equal(wOrderRes.status, 201);
  const { wholesaleOrder } = await wOrderRes.json();
  // Tier minQty=2 -> unitPrice=20000 * 2 = 40000 subtotal
  assert.equal(wholesaleOrder.subtotal, 40000);
  assert.ok(wholesaleOrder.deliveryFee > 0);
  assert.ok(wholesaleOrder.platformCommissionAmount > 0);
  assert.equal(
    wholesaleOrder.sellerNetPayout,
    wholesaleOrder.subtotal - wholesaleOrder.platformCommissionAmount
  );

  // Buyer exchanges B2B chat message
  const msgRes = await fetch(
    `${ctx.baseUrl}/api/business/st-b2b-2/wholesale/orders/${wholesaleOrder.id}/messages`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch2Token}`,
      },
      body: JSON.stringify({ text: 'يرجى تأكيد توفر الكمية والشحن لعدن' }),
    }
  );
  assert.equal(msgRes.status, 201);

  // Buyer CANNOT accept their own wholesale order (403)
  const buyerAcceptBlocked = await fetch(
    `${ctx.baseUrl}/api/business/st-b2b-2/wholesale/orders/${wholesaleOrder.id}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch2Token}`,
      },
      body: JSON.stringify({ status: 'accepted' }),
    }
  );
  assert.equal(buyerAcceptBlocked.status, 403);

  // Seller accepts wholesale order -> atomically deducts 10 base units (22 -> 12)
  // AND creates linked PlatformOrder for Wasla delivery without mutating real wallet balances
  const sellerAcceptRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/wholesale/orders/${wholesaleOrder.id}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({ status: 'accepted' }),
    }
  );
  assert.equal(sellerAcceptRes.status, 200);
  const acceptedData = await sellerAcceptRes.json();
  assert.equal(acceptedData.wholesaleOrder.status, 'in_delivery');
  assert.ok(acceptedData.linkedPlatformOrder);
  assert.equal(
    acceptedData.wholesaleOrder.linkedPlatformOrderId,
    acceptedData.linkedPlatformOrder.id
  );
  assert.equal(acceptedData.linkedPlatformOrder.status, 'awaiting_driver');

  // Verify unified stock on Store 1 dropped 22 -> 12
  const wsAfterB2B = await (
    await fetch(`${ctx.baseUrl}/api/business/st-1/workspace`, {
      headers: { Authorization: `Bearer ${merch1Token}` },
    })
  ).json();
  assert.equal(
    wsAfterB2B.products.find((p: any) => p.id === coffeeProd.id).stockQty,
    12
  );

  // Verify no fake wallet payout/transfer occurred on B2B order acceptance
  const merch1WalletAfter =
    ctx.db.users.find((u) => u.id === 'usr-merchant-1')?.walletBalance ?? 0;
  assert.equal(merch1WalletAfter, merch1WalletBefore);
});

test('Wasla Business Phase 4 Completion: Draft Stocktake Approve, Contact Edit & Settle, Purchase Payment RBAC, Offer Edit & Wholesale Custom Quoting', async (t) => {
  const ctx = await startBusinessTestServer();
  t.after(async () => {
    await ctx.cleanup();
  });

  const merch1Token = await ctx.loginAs('773445566', 'Merch1Pass#2026');
  const merch2Token = await ctx.loginAs('774455667', 'Merch2Pass#2026');
  const invStaffToken = await ctx.loginAs('778899001', 'CashierPass#2026');

  // Assign usr-cashier-1 as inventory_manager (has manage_purchase_invoices but NOT manage_sales_invoices)
  const addStaffRes = await fetch(`${ctx.baseUrl}/api/business/st-1/staff`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      phone: '778899001',
      storeRole: 'inventory_manager',
    }),
  });
  assert.equal(addStaffRes.status, 201);

  // Create product & supplier contact
  const prodRes = await fetch(`${ctx.baseUrl}/api/business/st-1/products`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      title: 'زيت طبخ 4 لتر',
      price: 6000,
      purchasePrice: 4800,
      baseUnit: 'جالون',
      initialStockQty: 10,
    }),
  });
  const { product: oilProd } = await prodRes.json();

  const supRes = await fetch(`${ctx.baseUrl}/api/business/st-1/contacts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      contactType: 'supplier',
      name: 'شركة المروة للتوريد',
      phone: '775544332',
    }),
  });
  assert.equal(supRes.status, 201);
  const { contact: supplier } = await supRes.json();

  // Edit contact via PATCH
  const editContactRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/contacts/${supplier.id}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({
        companyName: 'مجموعة المروة التجارية',
        creditLimit: 500000,
      }),
    }
  );
  assert.equal(editContactRes.status, 200);
  const { contact: updatedSup } = await editContactRes.json();
  assert.equal(updatedSup.companyName, 'مجموعة المروة التجارية');
  assert.equal(updatedSup.creditLimit, 500000);

  // Inventory manager creates credit purchase invoice (5 * 4800 = 24000) and pays installment
  const purchRes = await fetch(`${ctx.baseUrl}/api/business/st-1/invoices`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${invStaffToken}`,
    },
    body: JSON.stringify({
      invoiceType: 'purchase',
      contactId: supplier.id,
      contactName: supplier.name,
      contactPhone: supplier.phone,
      items: [{ productId: oilProd.id, unitName: 'جالون', qty: 5, unitPrice: 4800 }],
      paidAmount: 4000,
      paymentMethod: 'cod',
    }),
  });
  assert.equal(purchRes.status, 201);
  const { invoice: purchInv } = await purchRes.json();
  assert.equal(purchInv.dueAmount, 20000);

  // RBAC Fix check: inventory_manager (with manage_purchase_invoices) CAN record payment on purchase invoice!
  const payPurchRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/invoices/${purchInv.id}/payments`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${invStaffToken}`,
      },
      body: JSON.stringify({ amount: 5000, paymentMethod: 'cod', note: 'دفعة من المحاسب' }),
    }
  );
  assert.equal(payPurchRes.status, 200);
  const { invoice: afterPartialPay } = await payPurchRes.json();
  assert.equal(afterPartialPay.dueAmount, 15000);

  // Quick settle remaining 15000 via POST /contacts/:id/settle
  const settleRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/contacts/${supplier.id}/settle`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({ direction: 'pay', amount: 15000, paymentMethod: 'jaib', operationId: 'settle-supplier-15000' }),
    }
  );
  assert.equal(settleRes.status, 200);
  const settleData = await settleRes.json();
  assert.equal(settleData.contact.payableBalance, 0);
  assert.equal(settleData.updatedInvoices[0].status, 'paid');

  const settleRetryRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/contacts/${supplier.id}/settle`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({ direction: 'pay', amount: 15000, paymentMethod: 'jaib', operationId: 'settle-supplier-15000' }),
    }
  );
  assert.equal(settleRetryRes.status, 200);
  const settleRetryData = await settleRetryRes.json();
  assert.equal(settleRetryData.deduplicated, true);
  assert.equal(settleRetryData.contact.payableBalance, 0);

  // Draft stocktake -> approve via POST /stocktakes/:sessionId/approve (stock 15 -> 13)
  const draftStkRes = await fetch(`${ctx.baseUrl}/api/business/st-1/stocktakes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      approveImmediately: false,
      notes: 'مسودة جرد أولية',
      counts: [{ productId: oilProd.id, actualQty: 13, reason: 'جرد فعلي' }],
    }),
  });
  assert.equal(draftStkRes.status, 201);
  const { session: draftSession } = await draftStkRes.json();
  assert.equal(draftSession.status, 'draft');

  const approveStkRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/stocktakes/${draftSession.id}/approve`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${merch1Token}` },
    }
  );
  assert.equal(approveStkRes.status, 200);
  const { session: approvedSession } = await approveStkRes.json();
  assert.equal(approvedSession.status, 'approved');
  assert.equal(approvedSession.items[0].varianceQty, -2);

  // Offer full edit + Wholesale listing edit + Wholesale custom quoting
  const offerRes = await fetch(`${ctx.baseUrl}/api/business/st-1/offers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      productId: oilProd.id,
      title: 'عرض الزيت الأولي',
      offerPrice: 5500,
      maxQuantity: 4,
      endsAt: new Date(Date.now() + 86400_000).toISOString(),
      publishedToStorefront: true,
    }),
  });
  const { offer } = await offerRes.json();

  const editOfferRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/offers/${offer.id}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({ title: 'عرض الزيت المحدث', offerPrice: 5200, maxQuantity: 6 }),
    }
  );
  assert.equal(editOfferRes.status, 200);
  const { offer: editedOffer } = await editOfferRes.json();
  assert.equal(editedOffer.title, 'عرض الزيت المحدث');
  assert.equal(editedOffer.offerPrice, 5200);
  assert.equal(editedOffer.maxQuantity, 6);

  const wsListRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/wholesale/listings`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({
        productId: oilProd.id,
        unitName: 'جالون',
        minOrderQty: 2,
        baseWholesalePrice: 5300,
      }),
    }
  );
  const { listing } = await wsListRes.json();

  const patchListRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/wholesale/listings/${listing.id}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({ baseWholesalePrice: 5100 }),
    }
  );
  assert.equal(patchListRes.status, 200);
  const { listing: patchedListing } = await patchListRes.json();
  assert.equal(patchedListing.baseWholesalePrice, 5100);

  const wOrdRes = await fetch(
    `${ctx.baseUrl}/api/business/st-b2b-2/wholesale/orders`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch2Token}`,
      },
      body: JSON.stringify({
        sellerStoreId: 'st-1',
        items: [{ listingId: listing.id, qty: 3 }],
        requiresDelivery: false,
      }),
    }
  );
  const { wholesaleOrder } = await wOrdRes.json();

  const quoteRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/wholesale/orders/${wholesaleOrder.id}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({
        status: 'quoted',
        quotedUnitPrices: { [listing.id]: 4950 },
        notes: 'سعر خاص لكمية الجملة',
      }),
    }
  );
  assert.equal(quoteRes.status, 200);
  const { wholesaleOrder: quotedOrder } = await quoteRes.json();
  assert.equal(quotedOrder.status, 'quoted');
  assert.equal(quotedOrder.subtotal, 4950 * 3);
});

test('Wasla Business Phase 4 Integration: Custom Invoice Items, VAT/Returns Trial Balance, Product Video Media & Main-App Document Dispatch', async (t) => {
  const ctx = await startBusinessTestServer();
  t.after(async () => {
    await ctx.cleanup();
  });

  const adminUser = ctx.db.users.find((u) => u.id === 'usr-admin-1');
  assert.ok(adminUser);
  adminUser.passwordHash = hashPassword('AdminPass#2026');
  adminUser.mustResetPassword = false;

  const merch1Token = await ctx.loginAs('773445566', 'Merch1Pass#2026');
  const cust1Token = await ctx.loginAs('771223344', 'Cust1Pass#2026');
  const adminToken = await ctx.loginAs('770338281', 'AdminPass#2026');

  // 1. Product creation & edit with image + videoUrl + barcode catalog sync
  const mediaImg = 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=80';
  const mediaVid = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
  const createProdRes = await fetch(`${ctx.baseUrl}/api/business/st-1/products`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      title: 'قهوة مختصة بالفيديو التوضيحي',
      barcode: '6291999888777',
      price: 5000,
      purchasePrice: 3500,
      baseUnit: 'عبوة',
      initialStockQty: 20,
      image: mediaImg,
      videoUrl: mediaVid,
    }),
  });
  assert.equal(createProdRes.status, 201);
  const { product: createdProd } = await createProdRes.json();
  assert.equal(createdProd.image, mediaImg);
  assert.equal(createdProd.videoUrl, mediaVid);

  const patchProdRes = await fetch(`${ctx.baseUrl}/api/products/${createdProd.id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
      description: 'شرح كامل بالصورة والفيديو',
    }),
  });
  assert.equal(patchProdRes.status, 200);
  const { product: updatedProd } = await patchProdRes.json();
  assert.equal(updatedProd.videoUrl, 'https://youtu.be/dQw4w9WgXcQ');
  const syncedCat = ctx.db.barcodeCatalog.find((b) => b.barcode === '6291999888777');
  assert.equal(syncedCat?.videoUrl, 'https://youtu.be/dQw4w9WgXcQ');

  // 2. Enable 5% VAT on store settings
  const settingsRes = await fetch(`${ctx.baseUrl}/api/business/st-1/settings`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({ businessSettings: { taxRateBps: 500 } }),
  });
  assert.equal(settingsRes.status, 200);

  // 3. Create Sale Invoice mixing catalog item + custom/manual item (`isCustomItem: true` without productId)
  const saleRes = await fetch(`${ctx.baseUrl}/api/business/st-1/invoices`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      invoiceType: 'sale',
      contactName: 'عميل تجزئة',
      contactPhone: '771223344',
      items: [
        {
          productId: createdProd.id,
          unitName: 'عبوة',
          qty: 2,
          unitPrice: 5000,
        },
        {
          isCustomItem: true,
          title: 'تغليف هدية فاخر (بند يدوي)',
          unitName: 'خدمة',
          qty: 1,
          unitPrice: 2000,
        },
      ],
      taxRateBps: 500, // 5% of 12000 = 600 -> grandTotal = 12600
      paidAmount: 12600,
      paymentMethod: 'cod',
    }),
  });
  assert.equal(saleRes.status, 201);
  const { invoice: saleInv } = await saleRes.json();
  assert.equal(saleInv.items.length, 2);
  assert.equal(saleInv.items[1].isCustomItem, true);
  assert.equal(saleInv.taxAmount, 600);
  assert.equal(saleInv.grandTotal, 12600);

  // Verify double-entry VAT split & balanced Trial Balance
  const wsAfterSaleRes = await fetch(`${ctx.baseUrl}/api/business/st-1/workspace`, {
    headers: { Authorization: `Bearer ${merch1Token}` },
  });
  assert.equal(wsAfterSaleRes.status, 200);
  const wsAfterSale = await wsAfterSaleRes.json();
  assert.equal(wsAfterSale.trialBalance.isBalanced, true);
  assert.equal(wsAfterSale.trialBalance.difference, 0);
  const vatAcc = wsAfterSale.accounts.find((a: { code: string }) => a.code === '2200');
  assert.ok(vatAcc);
  assert.equal(vatAcc.balance, 600);

  // 4. Credit Note (Sale Return) + Purchase + Purchase Return preserve strict accounting balance
  const creditNoteRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/invoices/${saleInv.id}/return`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({
        reason: 'استرجاع الفاتورة كاملة للاختبار',
        operationId: 'credit-note-sale-001',
      }),
    }
  );
  assert.equal(creditNoteRes.status, 201);

  const creditNoteRetryRes = await fetch(
    `${ctx.baseUrl}/api/business/st-1/invoices/${saleInv.id}/return`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merch1Token}`,
      },
      body: JSON.stringify({
        reason: 'استرجاع الفاتورة كاملة للاختبار',
        operationId: 'credit-note-sale-001',
      }),
    }
  );
  assert.equal(creditNoteRetryRes.status, 200);
  const creditNoteRetryData = await creditNoteRetryRes.json();
  assert.equal(creditNoteRetryData.deduplicated, true);

  const wsAfterReturnRes = await fetch(`${ctx.baseUrl}/api/business/st-1/workspace`, {
    headers: { Authorization: `Bearer ${merch1Token}` },
  });
  const wsAfterReturn = await wsAfterReturnRes.json();
  assert.equal(wsAfterReturn.trialBalance.isBalanced, true);
  assert.equal(wsAfterReturn.trialBalance.difference, 0);
  const vatAfterReturn = wsAfterReturn.accounts.find((a: { code: string }) => a.code === '2200');
  assert.equal(vatAfterReturn.balance, 0);

  // 5. Platform Document Dispatch to Main App System + Order Chat + Admin Acknowledge
  const dispatchRes = await fetch(`${ctx.baseUrl}/api/documents/dispatch`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      docNumber: saleInv.invoiceNumber,
      docType: 'invoice',
      title: `فاتورة مبيعات رقم ${saleInv.invoiceNumber}`,
      issuerName: 'محمصة حراز للبن اليمني',
      recipientName: 'عميل تجزئة',
      recipientPhone: '771223344',
      storeId: 'st-1',
      totalAmount: 12600,
      summaryText: 'إرسال فاتورة من نظام المحاسبة إلى نظام التطبيق الأساسي',
    }),
  });
  assert.equal(dispatchRes.status, 201);
  const { dispatch } = await dispatchRes.json();
  assert.equal(dispatch.status, 'sent');
  assert.equal(dispatch.docType, 'invoice');
  assert.equal(dispatch.docNumber, saleInv.invoiceNumber);

  // Non-admin cannot acknowledge dispatched documents
  const deniedAckRes = await fetch(
    `${ctx.baseUrl}/api/documents/${dispatch.id}/acknowledge`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${cust1Token}` },
    }
  );
  assert.equal(deniedAckRes.status, 403);

  // Admin lists & acknowledges dispatched document
  const listDocsRes = await fetch(`${ctx.baseUrl}/api/documents/dispatches`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(listDocsRes.status, 200);
  const { dispatches } = await listDocsRes.json();
  assert.ok(dispatches.some((d: { id: string }) => d.id === dispatch.id));

  const ackRes = await fetch(
    `${ctx.baseUrl}/api/documents/${dispatch.id}/acknowledge`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
    }
  );
  assert.equal(ackRes.status, 200);
  const { dispatch: acked } = await ackRes.json();
  assert.equal(acked.status, 'acknowledged');
  assert.equal(acked.acknowledgedByName, 'مدير النظام التجريبي');
});

test('Database Control Panel: status reporting, 24 tables, export, snapshots, import, restore and security', async (t) => {
  const ctx = await startBusinessTestServer();
  t.after(async () => {
    await ctx.cleanup();
  });

  const adminUser = ctx.db.users.find((u) => u.role === 'admin')!;
  adminUser.passwordHash = hashPassword('AdminPass#2026');
  adminUser.mustResetPassword = false;

  const adminToken = await ctx.loginAs('770338281', 'AdminPass#2026');
  const merchToken = await ctx.loginAs('773445566', 'Merch1Pass#2026');

  // 1. Non-admin is strictly forbidden
  const deniedStatus = await fetch(`${ctx.baseUrl}/api/admin/database/status`, {
    headers: { Authorization: `Bearer ${merchToken}` },
  });
  assert.equal(deniedStatus.status, 403);

  // 2. Admin retrieves status with database file path, file size, and 24 table counts
  const statusRes = await fetch(`${ctx.baseUrl}/api/admin/database/status`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(statusRes.status, 200);
  const status = await statusRes.json();
  assert.equal(status.ok, true);
  assert.ok(status.databaseFilePath.endsWith('platform-db.json'));
  assert.ok(status.tableCounts.users >= 2);
  assert.ok(status.tableCounts.products >= 1);
  assert.equal(status.firestoreConfig.projectId, 'kanz-194f7');

  // 3. Export backup payload
  const exportRes = await fetch(`${ctx.baseUrl}/api/admin/database/export`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(exportRes.status, 200);
  const exported = await exportRes.json();
  assert.ok(Array.isArray(exported.data.users));
  assert.ok(Array.isArray(exported.data.stores));
  assert.ok(Array.isArray(exported.data.products));
  assert.ok(Array.isArray(exported.data.businessInvoices));
  assert.ok(exported.exportedAt);

  // 4. Create snapshot point with custom description
  const createSnapRes = await fetch(`${ctx.baseUrl}/api/admin/database/snapshots`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ description: 'نقطة استعادة تجريبية لاختبار المنصة' }),
  });
  assert.equal(createSnapRes.status, 201);
  const snapData = await createSnapRes.json();
  assert.equal(snapData.ok, true);
  assert.ok(snapData.snapshot.filename.endsWith('.json'));
  assert.equal(snapData.snapshot.description, 'نقطة استعادة تجريبية لاختبار المنصة');

  // 5. List snapshots includes the newly created snapshot
  const listSnapRes = await fetch(`${ctx.baseUrl}/api/admin/database/snapshots`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(listSnapRes.status, 200);
  const { snapshots } = await listSnapRes.json();
  assert.ok(snapshots.length >= 1);
  const foundSnap = snapshots.find(
    (s: { filename: string }) => s.filename === snapData.snapshot.filename
  );
  assert.ok(foundSnap);
  assert.equal(foundSnap.description, 'نقطة استعادة تجريبية لاختبار المنصة');

  // 6. Download snapshot file
  const dlSnapRes = await fetch(
    `${ctx.baseUrl}/api/admin/database/snapshots/${snapData.snapshot.filename}/download`,
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );
  assert.equal(dlSnapRes.status, 200);
  const dlContent = await dlSnapRes.json();
  assert.ok(Array.isArray(dlContent.data.users));

  // 7. Restore from snapshot
  const restoreRes = await fetch(
    `${ctx.baseUrl}/api/admin/database/snapshots/${snapData.snapshot.filename}/restore`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    }
  );
  assert.equal(restoreRes.status, 200);
  const restored = await restoreRes.json();
  assert.equal(restored.ok, true);
  assert.ok(restored.message.includes('تم استرجاع'));

  // 8. Delete snapshot
  const delSnapRes = await fetch(
    `${ctx.baseUrl}/api/admin/database/snapshots/${snapData.snapshot.filename}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    }
  );
  assert.equal(delSnapRes.status, 200);
  const delData = await delSnapRes.json();
  assert.equal(delData.ok, true);
});

test('Merchant Isolation & Global Shared Barcode Master Catalog', async (t) => {
  const ctx = await startBusinessTestServer();
  t.after(async () => {
    await ctx.cleanup();
  });

  const merch1Token = await ctx.loginAs('773445566', 'Merch1Pass#2026');
  const merch2Token = await ctx.loginAs('774455667', 'Merch2Pass#2026');

  // Create a private supplier contact belonging strictly to st-1
  const supRes = await fetch(`${ctx.baseUrl}/api/business/st-1/contacts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      name: 'مورد سري خاص بالمتجر الأول',
      phone: '779112233',
      contactType: 'supplier',
    }),
  });
  assert.equal(supRes.status, 201);
  const { contact: st1Supplier } = await supRes.json();

  const mainCat = ctx.db.categories.find((c) => !c.parentId);
  const subCat = mainCat
    ? ctx.db.categories.find((c) => c.parentId === mainCat.id)
    : undefined;

  const testBarcode = '6281000999888';

  // Merchant 1 creates an item with private inventory, cost, SKU, and supplier info
  const createRes = await fetch(`${ctx.baseUrl}/api/business/st-1/products`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      barcode: testBarcode,
      title: 'أرز بسمتي هندي 5 كجم',
      description: 'أرز بسمتي حبة طويلة فاخر',
      price: 5800,
      purchasePrice: 4450,
      initialStockQty: 35,
      minStock: 7,
      sku: 'PRIV-RICE-01',
      supplierId: st1Supplier.id,
      baseUnit: 'كيس',
      unitLabel: 'كيس',
      category: mainCat?.name || 'مواد غذائية',
      subCategory: subCat?.name,
      categoryId: mainCat?.id,
      subCategoryId: subCat?.id,
    }),
  });
  assert.equal(createRes.status, 201);
  const { product: m1Product } = await createRes.json();
  assert.equal(m1Product.purchasePrice, 4450);
  assert.equal(m1Product.stockQty, 35);

  // 1. Global barcode master catalog exposes ONLY shared product metadata
  const barcodeRes = await fetch(`${ctx.baseUrl}/api/barcodes/${testBarcode}`);
  assert.equal(barcodeRes.status, 200);
  const barcodeData = await barcodeRes.json();
  assert.equal(barcodeData.found, true);
  assert.equal(barcodeData.item.title, 'أرز بسمتي هندي 5 كجم');
  assert.equal(barcodeData.item.unitLabel, 'كيس');
  assert.equal(barcodeData.item.categoryId, mainCat?.id);
  if (subCat) {
    assert.equal(barcodeData.item.subCategoryId, subCat.id);
  }
  assert.equal(barcodeData.item.purchasePrice, undefined);
  assert.equal(barcodeData.item.stockQty, undefined);
  assert.equal(barcodeData.item.supplierId, undefined);
  assert.equal(barcodeData.item.sku, undefined);
  assert.equal(barcodeData.item.minStock, undefined);

  // 2. Public catalog strips private cost, stockQty, supplierId, and sku
  const pubRes = await fetch(`${ctx.baseUrl}/api/public/catalog`);
  assert.equal(pubRes.status, 200);
  const pubCatalog = await pubRes.json();
  const pubItem = pubCatalog.products.find((p: { id: string }) => p.id === m1Product.id);
  assert.ok(pubItem);
  assert.equal(pubItem.inStock, true);
  assert.equal(pubItem.purchasePrice, undefined);
  assert.equal(pubItem.stockQty, undefined);
  assert.equal(pubItem.supplierId, undefined);
  assert.equal(pubItem.sku, undefined);
  assert.equal(pubItem.minStock, undefined);

  // 3. Cross-store /api/state hides Merchant 1 private fields from Merchant 2
  const m2StateRes = await fetch(`${ctx.baseUrl}/api/state`, {
    headers: { Authorization: `Bearer ${merch2Token}` },
  });
  assert.equal(m2StateRes.status, 200);
  const m2State = await m2StateRes.json();
  const m1ViewedByM2 = m2State.products.find((p: { id: string }) => p.id === m1Product.id);
  assert.ok(m1ViewedByM2);
  assert.equal(m1ViewedByM2.purchasePrice, undefined);
  assert.equal(m1ViewedByM2.stockQty, undefined);
  assert.equal(m1ViewedByM2.supplierId, undefined);

  // 4. Merchant 1 retains full private fields in its own /api/state
  const m1StateRes = await fetch(`${ctx.baseUrl}/api/state`, {
    headers: { Authorization: `Bearer ${merch1Token}` },
  });
  assert.equal(m1StateRes.status, 200);
  const m1State = await m1StateRes.json();
  const m1ViewedByM1 = m1State.products.find((p: { id: string }) => p.id === m1Product.id);
  assert.equal(m1ViewedByM1.purchasePrice, 4450);
  assert.equal(m1ViewedByM1.stockQty, 35);
  assert.equal(m1ViewedByM1.supplierId, st1Supplier.id);

  // 5. Merchant 2 uses shared barcode metadata to create its own independent item without touching Merchant 1 stock
  const m2CreateRes = await fetch(`${ctx.baseUrl}/api/business/st-b2b-2/products`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch2Token}`,
    },
    body: JSON.stringify({
      barcode: testBarcode,
      title: barcodeData.item.title,
      description: barcodeData.item.description,
      price: 5500,
      purchasePrice: 4100,
      initialStockQty: 90,
      baseUnit: barcodeData.item.unitLabel,
      unitLabel: barcodeData.item.unitLabel,
      category: barcodeData.item.category,
    }),
  });
  assert.equal(m2CreateRes.status, 201);
  const { product: m2Product } = await m2CreateRes.json();
  assert.equal(m2Product.storeId, 'st-b2b-2');
  assert.equal(m2Product.stockQty, 90);
  assert.equal(ctx.db.products.find((p) => p.id === m1Product.id)?.stockQty, 35);
});

test('Store-Exclusive Offers & Exact Expiration Timestamp Enforcement', async (t) => {
  const ctx = await startBusinessTestServer();
  t.after(async () => {
    await ctx.cleanup();
  });

  const merch1Token = await ctx.loginAs('773445566', 'Merch1Pass#2026');
  const cust1Token = await ctx.loginAs('771223344', 'Cust1Pass#2026');

  const prod = ctx.db.products.find((p) => p.storeId === 'st-1')!;
  const pastIso = new Date(Date.now() - 3600_000).toISOString();
  const futureStartIso = new Date(Date.now() + 2 * 3600_000).toISOString();
  const futureIso = new Date(Date.now() + 2 * 3600_000).toISOString();

  // 1. Reject creating a published offer with a past expiration timestamp
  const expiredCreateRes = await fetch(`${ctx.baseUrl}/api/business/st-1/offers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      productId: prod.id,
      title: 'عرض منتهي مرفوض',
      offerPrice: Math.max(100, prod.price - 500),
      maxQuantity: 5,
      endsAt: pastIso,
      publishedToStorefront: true,
    }),
  });
  assert.equal(expiredCreateRes.status, 400);

  // 2. Create valid published store-exclusive offer with future exact timestamp
  const validOfferRes = await fetch(`${ctx.baseUrl}/api/business/st-1/offers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      productId: prod.id,
      title: 'عرض حصري ساعتين',
      offerPrice: Math.max(100, prod.price - 500),
      maxQuantity: 5,
      endsAt: futureIso,
      publishedToStorefront: true,
    }),
  });
  assert.equal(validOfferRes.status, 201);
  const { offer } = await validOfferRes.json();
  assert.equal(offer.storeId, 'st-1');
  assert.equal(offer.status, 'active');
  assert.equal(offer.publishedToStorefront, true);

  // 3. Published active offer appears in /api/public/offers scoped to st-1
  const pubOffersRes = await fetch(`${ctx.baseUrl}/api/public/offers`);
  assert.equal(pubOffersRes.status, 200);
  const pubOffersData = await pubOffersRes.json();
  assert.ok(pubOffersData.offers.some((o: { id: string; storeId: string }) => o.id === offer.id && o.storeId === 'st-1'));

  // 3a. A published offer with a future start time stays hidden and cannot be purchased.
  const scheduledOfferRes = await fetch(`${ctx.baseUrl}/api/business/st-1/offers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      productId: prod.id,
      title: 'عرض يبدأ لاحقاً',
      offerPrice: Math.max(100, prod.price - 600),
      maxQuantity: 5,
      startsAt: futureStartIso,
      endsAt: new Date(Date.now() + 4 * 3600_000).toISOString(),
      publishedToStorefront: true,
      isFlashDeal: true,
    }),
  });
  assert.equal(scheduledOfferRes.status, 201);
  const { offer: scheduledOffer } = await scheduledOfferRes.json();
  assert.equal(scheduledOffer.status, 'scheduled');

  const scheduledPublicRes = await fetch(`${ctx.baseUrl}/api/public/offers`);
  const scheduledPublicData = await scheduledPublicRes.json();
  assert.ok(!scheduledPublicData.offers.some((o: { id: string }) => o.id === scheduledOffer.id));
  const scheduledFeedRes = await fetch(`${ctx.baseUrl}/api/engagement/feed`);
  const scheduledFeedData = await scheduledFeedRes.json();
  assert.ok(!scheduledFeedData.flashDeals.some((deal: { id: string }) => deal.id === scheduledOffer.id));

  const scheduledOrderRes = await fetch(`${ctx.baseUrl}/api/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cust1Token}`,
    },
    body: JSON.stringify({
      customerName: 'عميل تجربة',
      customerPhone: '771223344',
      storeId: 'st-1',
      dropoffGovernorate: 'صنعاء',
      dropoffDistrict: 'السبعين',
      dropoffAddress: 'شارع تعز',
      items: [{
        productId: prod.id,
        title: prod.title,
        qty: 1,
        unitPrice: scheduledOffer.offerPrice,
        offerId: scheduledOffer.id,
      }],
      paymentMethod: 'cod',
      payFromWallet: false,
    }),
  });
  assert.equal(scheduledOrderRes.status, 400);
  assert.match((await scheduledOrderRes.json()).error, /لم يبدأ العرض بعد/);

  const scheduledDbOffer = ctx.db.businessOffers.find((o) => o.id === scheduledOffer.id)!;
  scheduledDbOffer.startsAt = pastIso;
  const startedPublicRes = await fetch(`${ctx.baseUrl}/api/public/offers`);
  const startedPublicData = await startedPublicRes.json();
  assert.ok(startedPublicData.offers.some((o: { id: string }) => o.id === scheduledOffer.id));
  const startedFeedRes = await fetch(`${ctx.baseUrl}/api/engagement/feed`);
  const startedFeedData = await startedFeedRes.json();
  const startedDeal = startedFeedData.flashDeals.find((deal: { id: string }) => deal.id === scheduledOffer.id);
  assert.equal(startedDeal?.dealPrice, scheduledOffer.offerPrice);

  // 4. Customer cannot apply Store 1 offer when ordering under Store 2
  const st2ProdRes = await fetch(`${ctx.baseUrl}/api/business/st-b2b-2/products`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${await ctx.loginAs('774455667', 'Merch2Pass#2026')}`,
    },
    body: JSON.stringify({
      title: 'صنف المتجر الثاني',
      price: 2000,
      initialStockQty: 10,
      unitLabel: 'حبة',
    }),
  });
  assert.equal(st2ProdRes.status, 201);
  const { product: st2Prod } = await st2ProdRes.json();

  const crossStoreOrderRes = await fetch(`${ctx.baseUrl}/api/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cust1Token}`,
    },
    body: JSON.stringify({
      customerName: 'عميل تجربة',
      customerPhone: '771223344',
      storeId: 'st-b2b-2',
      dropoffGovernorate: 'عدن',
      dropoffDistrict: 'كريتر',
      dropoffAddress: 'شارع التواهي',
      items: [
        {
          productId: st2Prod.id,
          title: st2Prod.title,
          qty: 1,
          unitPrice: st2Prod.price,
          offerId: offer.id,
        },
      ],
      paymentMethod: 'cod',
      payFromWallet: false,
    }),
  });
  assert.equal(crossStoreOrderRes.status, 400);

  // 5. Reject resuming/updating offer with a past endsAt
  const badPatchRes = await fetch(`${ctx.baseUrl}/api/business/st-1/offers/${offer.id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({ publishedToStorefront: true, endsAt: pastIso }),
  });
  assert.equal(badPatchRes.status, 400);

  // 6. Simulate offer expiration clock passing -> excluded from /api/public/offers & rejected in POST /api/orders
  const dbOffer = ctx.db.businessOffers.find((o) => o.id === offer.id)!;
  dbOffer.endsAt = pastIso;

  const expiredPubRes = await fetch(`${ctx.baseUrl}/api/public/offers`);
  assert.equal(expiredPubRes.status, 200);
  const expiredPubData = await expiredPubRes.json();
  assert.equal(
    expiredPubData.offers.some((o: { id: string }) => o.id === offer.id),
    false
  );

  const expiredOrderRes = await fetch(`${ctx.baseUrl}/api/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cust1Token}`,
    },
    body: JSON.stringify({
      customerName: 'عميل تجربة',
      customerPhone: '771223344',
      storeId: 'st-1',
      dropoffGovernorate: 'صنعاء',
      dropoffDistrict: 'السبعين',
      dropoffAddress: 'شارع تعز',
      items: [
        {
          productId: prod.id,
          title: prod.title,
          qty: 1,
          unitPrice: offer.offerPrice,
          offerId: offer.id,
        },
      ],
      paymentMethod: 'cod',
      payFromWallet: false,
    }),
  });
  assert.equal(expiredOrderRes.status, 400);
});

test('Merchant Business Vouchers: Receipt (سند توريد) and Withdrawal (سند سحب) double-entry accounting & audit logs', async (t) => {
  const ctx = await startBusinessTestServer();
  t.after(async () => {
    await ctx.cleanup();
  });

  const merch1Token = await ctx.loginAs('773445566', 'Merch1Pass#2026');
  const cust1Token = await ctx.loginAs('771223344', 'Cust1Pass#2026');

  // 1. Customer cannot issue vouchers for a store (403 Forbidden)
  const forbiddenRes = await fetch(`${ctx.baseUrl}/api/business/st-1/vouchers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cust1Token}`,
    },
    body: JSON.stringify({
      voucherType: 'receipt',
      partyName: 'مؤسسة الأمل',
      amount: 15000,
      description: 'دفعة توريد',
    }),
  });
  assert.equal(forbiddenRes.status, 403);

  // 2. Reject missing or invalid parameters
  const invalidRes = await fetch(`${ctx.baseUrl}/api/business/st-1/vouchers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      voucherType: 'receipt',
      partyName: '',
      amount: -100,
      description: '',
    }),
  });
  assert.equal(invalidRes.status, 400);

  // 3. Issue Receipt Voucher (سند توريد - قبض)
  const receiptRes = await fetch(`${ctx.baseUrl}/api/business/st-1/vouchers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      voucherType: 'receipt',
      partyName: 'مؤسسة الخير التجارية',
      amount: 60000,
      paymentMethod: 'cod',
      contraAccountCode: '4010',
      description: 'توريد دفعة نقدية تحت الحساب للمتجر',
      referenceCode: 'REC-2026-001',
    }),
  });
  assert.equal(receiptRes.status, 201);
  const receiptData = (await receiptRes.json()) as { ok: boolean; voucherId: string };
  assert.ok(receiptData.voucherId);

  // Verify journal entries in DB: Debit cash (1010), Credit revenue/contra (4010)
  const receiptEntries = ctx.db.storeAccountEntries.filter(
    (e) => e.sourceId === receiptData.voucherId
  );
  assert.equal(receiptEntries.length, 2);
  const debitEntry = receiptEntries.find((e) => e.direction === 'debit')!;
  const creditEntry = receiptEntries.find((e) => e.direction === 'credit')!;
  assert.equal(debitEntry.amount, 60000);
  assert.equal(creditEntry.amount, 60000);
  assert.ok(debitEntry.description.includes('سند توريد'));

  // 4. Issue Withdrawal Voucher (سند سحب - صرف)
  const withdrawRes = await fetch(`${ctx.baseUrl}/api/business/st-1/vouchers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${merch1Token}`,
    },
    body: JSON.stringify({
      voucherType: 'payment',
      partyName: 'شركة الوادي للتموين',
      amount: 25000,
      paymentMethod: 'cod',
      contraAccountCode: '2010',
      description: 'صرف مستحقات المورد نقداً',
      referenceCode: 'PAY-2026-092',
    }),
  });
  assert.equal(withdrawRes.status, 201);
  const withdrawData = (await withdrawRes.json()) as { ok: boolean; voucherId: string };
  assert.ok(withdrawData.voucherId);

  const withdrawEntries = ctx.db.storeAccountEntries.filter(
    (e) => e.sourceId === withdrawData.voucherId
  );
  assert.equal(withdrawEntries.length, 2);
  const wDebit = withdrawEntries.find((e) => e.direction === 'debit')!;
  const wCredit = withdrawEntries.find((e) => e.direction === 'credit')!;
  assert.equal(wDebit.amount, 25000);
  assert.equal(wCredit.amount, 25000);
  assert.ok(wDebit.description.includes('سند سحب'));

  // 5. Verify audit logs recorded both vouchers
  const auditLogs = ctx.db.businessAuditLogs.filter(
    (a) => a.entityId === receiptData.voucherId || a.entityId === withdrawData.voucherId
  );
  assert.equal(auditLogs.length, 2);
  assert.ok(auditLogs[0].summary.includes('سند توريد') || auditLogs[0].summary.includes('سند سحب'));
});



