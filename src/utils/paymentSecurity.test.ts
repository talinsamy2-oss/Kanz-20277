import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createPlatformApp } from '../../server/app';
import { hashPassword } from '../../server/security';
import {
  confirmDeliveryWithEscrowRelease,
  refundCancelledOrder,
  resolveOrderDispute,
  settleOrderTransfer,
} from './accountingEngine';
import type { PlatformOrder, PlatformUser, StoreVendor } from '../types/platform';
import { getDefaultPermissionsForRole } from './permissions';

function makeUser(overrides: Partial<PlatformUser> = {}): PlatformUser {
  const role = overrides.role || 'customer';
  return {
    id: 'usr-test-cust',
    name: 'عميل تجريبي',
    phone: '771000111',
    passwordHash: 'hash',
    role,
    accountStatus: 'active',
    governorate: 'صنعاء',
    district: 'السبعين',
    walletBalance: 50000,
    preferredWallet: 'jawali',
    walletNumber: '771000111',
    rating: 5,
    whatsappVerified: true,
    permissions: getDefaultPermissionsForRole(role),
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeOrder(overrides: Partial<PlatformOrder> = {}): PlatformOrder {
  return {
    id: 'ord-sec-1',
    trackingCode: 'KZ-9001',
    customerId: 'usr-test-cust',
    customerName: 'عميل تجريبي',
    customerPhone: '771000111',
    storeId: 'store-test-1',
    storeName: 'متجر تجريبي',
    vendorType: 'store',
    pickupGovernorate: 'صنعاء',
    pickupDistrict: 'السبعين',
    dropoffGovernorate: 'صنعاء',
    dropoffDistrict: 'حدة',
    dropoffAddress: 'شارع حدة',
    coordinates: {
      pickupLat: 15.35,
      pickupLng: 44.2,
      dropoffLat: 15.34,
      dropoffLng: 44.21,
      driverLat: 15.35,
      driverLng: 44.2,
      driverProgress: 10,
    },
    items: [{ productId: 'p1', title: 'منتج', qty: 1, unitPrice: 10000 }],
    paymentMethod: 'jawali',
    paymentReference: 'JWL99887766',
    paidFromWallet: true,
    status: 'in_transit',
    financials: {
      orderSubtotal: 10000,
      discountAmount: 0,
      platformCommissionRate: 0.1,
      deliveryCommissionRate: 0.1,
      platformOrderCommission: 1000,
      platformDeliveryShare: 100,
      merchantNetPayout: 9000,
      deliveryFee: 1000,
      driverNetEarnings: 900,
      totalPlatformRevenue: 1100,
      totalCustomerPayable: 11000,
    },
    settlementStatus: 'pending',
    paymentVerificationStatus: 'verified_wallet',
    escrowStage: 'held_in_escrow',
    deliveryPin: '4321',
    pickupPin: '1234',
    disputeStatus: 'none',
    driverId: 'usr-test-drv',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeStore(): StoreVendor {
  return {
    id: 'store-test-1',
    ownerId: 'usr-test-mrc',
    name: 'متجر تجريبي',
    vendorType: 'store',
    category: 'مواد غذائية',
    governorate: 'صنعاء',
    district: 'السبعين',
    address: 'السبعين',
    description: 'متجر تجريبي للاختبار',
    image: '',
    rating: 4.8,
    deliveryMinutes: 30,
    verified: true,
    isOpen: true,
    commissionOverridePercent: 10,
  };
}

test('accountingEngine blocks settling cancelled, disputed, and unverified orders', () => {
  const users = [
    makeUser({ id: 'usr-test-cust' }),
    makeUser({ id: 'usr-test-mrc', role: 'merchant', walletBalance: 0 }),
    makeUser({ id: 'usr-test-drv', role: 'driver', walletBalance: 30000 }),
    makeUser({ id: 'usr-test-adm', role: 'admin', walletBalance: 0 }),
  ];
  const stores = [makeStore()];

  const cancelled = makeOrder({ status: 'cancelled' });
  const r1 = settleOrderTransfer({
    order: cancelled,
    users,
    stores,
    walletProvider: 'jawali',
    referenceCode: 'JWL123456',
    actorName: 'مدير',
  });
  assert.ok(r1.error);
  assert.equal(r1.transactions.length, 0);

  const disputed = makeOrder({ disputeStatus: 'open', escrowStage: 'disputed' });
  const r2 = settleOrderTransfer({
    order: disputed,
    users,
    stores,
    walletProvider: 'jawali',
    referenceCode: 'JWL123456',
    actorName: 'مدير',
  });
  assert.ok(r2.error);
  assert.equal(r2.transactions.length, 0);

  const pendingTransfer = makeOrder({
    paidFromWallet: false,
    paymentVerificationStatus: 'pending_transfer_check',
  });
  const r3 = settleOrderTransfer({
    order: pendingTransfer,
    users,
    stores,
    walletProvider: 'jawali',
    referenceCode: 'JWL123456',
    actorName: 'مدير',
  });
  assert.ok(r3.error);
  assert.equal(r3.transactions.length, 0);

  const rejectedTransfer = makeOrder({
    paidFromWallet: false,
    paymentVerificationStatus: 'rejected',
  });
  const r4 = settleOrderTransfer({
    order: rejectedTransfer,
    users,
    stores,
    walletProvider: 'jawali',
    referenceCode: 'JWL123456',
    actorName: 'مدير',
  });
  assert.ok(r4.error);
  assert.equal(r4.transactions.length, 0);
});

test('accountingEngine blocks delivery escrow release on cancelled, rejected, or unconfirmed high-value COD orders and prevents double release', () => {
  const users = [
    makeUser({ id: 'usr-test-cust' }),
    makeUser({ id: 'usr-test-mrc', role: 'merchant', walletBalance: 0 }),
    makeUser({ id: 'usr-test-drv', role: 'driver', walletBalance: 0 }),
    makeUser({ id: 'usr-test-adm', role: 'admin', walletBalance: 0 }),
  ];
  const stores = [makeStore()];

  const rejected = makeOrder({
    paidFromWallet: false,
    paymentVerificationStatus: 'rejected',
  });
  assert.equal(
    confirmDeliveryWithEscrowRelease({
      order: rejected,
      users,
      stores,
      deliveryPinInput: '4321',
      actorRole: 'driver',
    }).ok,
    false
  );

  const cancelled = makeOrder({ status: 'cancelled' });
  assert.equal(
    confirmDeliveryWithEscrowRelease({
      order: cancelled,
      users,
      stores,
      deliveryPinInput: '4321',
      actorRole: 'driver',
    }).ok,
    false
  );

  const unconfirmedHighCod = makeOrder({
    paymentMethod: 'cod',
    paidFromWallet: false,
    paymentVerificationStatus: 'cod_cash',
    highValueConfirmed: false,
  });
  assert.equal(
    confirmDeliveryWithEscrowRelease({
      order: unconfirmedHighCod,
      users,
      stores,
      deliveryPinInput: '4321',
      actorRole: 'driver',
    }).ok,
    false
  );

  const alreadyReleased = makeOrder({
    status: 'delivered',
    settlementStatus: 'verified',
    escrowStage: 'released_to_all',
  });
  const doubleRes = confirmDeliveryWithEscrowRelease({
    order: alreadyReleased,
    users,
    stores,
    customerConfirmed: true,
    actorRole: 'customer',
  });
  assert.equal(doubleRes.ok, true);
  assert.equal(doubleRes.released, false);
  assert.equal(doubleRes.transactions.length, 0);
});

test('accountingEngine blocks dispute release on unverified external transfer and prevents double refund', () => {
  const customer = makeUser({ id: 'usr-test-cust', walletBalance: 10000 });
  const users = [
    customer,
    makeUser({ id: 'usr-test-mrc', role: 'merchant', walletBalance: 0 }),
    makeUser({ id: 'usr-test-drv', role: 'driver', walletBalance: 0 }),
    makeUser({ id: 'usr-test-adm', role: 'admin', walletBalance: 0 }),
  ];
  const stores = [makeStore()];

  const disputedUnverified = makeOrder({
    paidFromWallet: false,
    paymentVerificationStatus: 'pending_transfer_check',
    disputeStatus: 'open',
    escrowStage: 'disputed',
  });
  const relRes = resolveOrderDispute({
    order: disputedUnverified,
    users,
    stores,
    resolution: 'release_to_parties',
    actorName: 'محكّم',
  });
  assert.equal(relRes.ok, false);
  assert.equal(relRes.transactions.length, 0);

  const paidOrder = makeOrder({
    paidFromWallet: true,
    paymentVerificationStatus: 'verified_wallet',
    settlementStatus: 'pending',
  });
  const ref1 = refundCancelledOrder({ order: paidOrder, users, actorName: 'إدارة' });
  assert.equal(ref1.refunded, true);
  assert.equal(customer.walletBalance, 21000);

  const ref2 = refundCancelledOrder({ order: paidOrder, users, actorName: 'إدارة' });
  assert.equal(ref2.refunded, false);
  assert.equal(customer.walletBalance, 21000);
});

test('API guards prevent payment, webhook, remittance, wholesale, and telehealth bypasses', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-pay-sec-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const sessionSecret = 'kanz-payment-security-test-secret-32+!!';
  const prevWebhookSecret = process.env.JAWALI_WEBHOOK_SECRET;
  const whSecret = 'jawali-sec-test-key-12345';
  process.env.JAWALI_WEBHOOK_SECRET = whSecret;

  const { app, db } = createPlatformApp({
    dbFilePath,
    sessionSecret,
    disableRateLimit: true,
  });

  const admin = db.users.find((u) => u.role === 'admin')!;
  admin.passwordHash = hashPassword('AdminPay#2026');
  admin.mustResetPassword = false;
  const cust = db.users.find((u) => u.id === 'usr-customer-1')!;
  cust.passwordHash = hashPassword('CustPay#2026');
  cust.mustResetPassword = false;
  const drv = db.users.find((u) => u.role === 'driver')!;
  drv.passwordHash = hashPassword('DrvPay#2026');
  drv.mustResetPassword = false;
  drv.walletBalance = 100000;
  drv.isOnline = true;
  drv.governorate = db.stores[0].governorate;
  drv.district = db.stores[0].district;

  const pendingHospital = makeUser({
    id: 'usr-hosp-pending',
    phone: '774111222',
    passwordHash: hashPassword('HospPay#2026'),
    role: 'hospital',
    accountStatus: 'active',
    medicalSubscriptionStatus: 'under_review',
    medicalEntityName: 'مستشفى قيد المراجعة',
  });
  const activeHospital = makeUser({
    id: 'usr-hosp-active',
    phone: '774333444',
    passwordHash: hashPassword('HospAct#2026'),
    role: 'hospital',
    accountStatus: 'active',
    medicalSubscriptionStatus: 'approved',
    medicalEntityName: 'مستشفى معتمد',
  });
  const wholesaler = makeUser({
    id: 'usr-med-whole',
    phone: '774555666',
    passwordHash: hashPassword('WholePay#2026'),
    role: 'medical_wholesaler',
    accountStatus: 'active',
    medicalSubscriptionStatus: 'approved',
    medicalEntityName: 'مستودع أدوية معتمد',
  });
  db.users.push(pendingHospital, activeHospital, wholesaler);

  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const login = async (identifier: string, password: string) => {
    const r = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });
    assert.equal(r.status, 200);
    const data = (await r.json()) as { token: string };
    return data.token;
  };

  try {
    const adminToken = await login(admin.phone, 'AdminPay#2026');
    const custToken = await login(cust.phone, 'CustPay#2026');
    const drvToken = await login(drv.phone, 'DrvPay#2026');
    const pendingHospToken = await login(pendingHospital.phone, 'HospPay#2026');
    const activeHospToken = await login(activeHospital.phone, 'HospAct#2026');
    const wholesalerToken = await login(wholesaler.phone, 'WholePay#2026');

    // 1. High-value COD order cannot bypass pending_review via client highValueConfirmed: true
    const store = db.stores[0];
    const product = db.products.find((p) => p.storeId === store.id)!;
    const highQty = Math.max(2, Math.ceil(60000 / Math.max(1, product.price)));
    product.stockQty = Math.max(product.stockQty || 0, highQty + 5);
    product.inStock = true;

    const hvRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
      body: JSON.stringify({
        customerName: cust.name,
        customerPhone: cust.phone,
        storeId: store.id,
        dropoffGovernorate: store.governorate,
        dropoffDistrict: store.district,
        dropoffAddress: 'السبعين',
        items: [{ productId: product.id, title: product.title, qty: highQty, unitPrice: product.price }],
        paymentMethod: 'cod',
        payFromWallet: false,
        highValueConfirmed: true,
      }),
    });
    assert.equal(hvRes.status, 201);
    const { order: hvOrder } = (await hvRes.json()) as { order: PlatformOrder };
    assert.equal(hvOrder.status, 'pending_review');
    assert.equal(hvOrder.highValueConfirmed, false);

    // Customer cannot self-confirm high-value COD order
    const custConfirm = await fetch(`${baseUrl}/api/orders/${hvOrder.id}/confirm-high-value`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${custToken}` },
    });
    assert.equal(custConfirm.status, 403);

    // Driver cannot advance unconfirmed high-value COD order (blocked both in pending_review and awaiting_driver)
    const drvAdvanceBlocked = await fetch(`${baseUrl}/api/orders/${hvOrder.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${drvToken}` },
      body: JSON.stringify({ status: 'driver_assigned' }),
    });
    assert.ok(drvAdvanceBlocked.status === 400 || drvAdvanceBlocked.status === 403);

    const rawHvOrder = db.orders.find((o) => o.id === hvOrder.id)!;
    rawHvOrder.status = 'awaiting_driver';
    const drvAdvanceUnconfirmed = await fetch(`${baseUrl}/api/orders/${hvOrder.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${drvToken}` },
      body: JSON.stringify({ status: 'driver_assigned' }),
    });
    assert.equal(drvAdvanceUnconfirmed.status, 400);
    rawHvOrder.status = 'pending_review';

    // Admin confirms high-value COD order
    const admConfirm = await fetch(`${baseUrl}/api/orders/${hvOrder.id}/confirm-high-value`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(admConfirm.status, 200);
    const { order: confirmedHv } = (await admConfirm.json()) as { order: PlatformOrder };
    assert.equal(confirmedHv.status, 'awaiting_driver');
    assert.equal(confirmedHv.highValueConfirmed, true);

    // 2. Webhook rejects PENDING status, underpayment, mismatched reference, and disputed order
    const rawOrderForWh = makeOrder({
      id: 'ord-wh-sec',
      trackingCode: 'KZ-WH1',
      customerId: cust.id,
      driverId: drv.id,
      paymentMethod: 'cod',
      paidFromWallet: false,
      paymentVerificationStatus: 'cod_cash',
      doorstepPaymentRef: 'QR-VALID-REF-1',
      status: 'in_transit',
      settlementStatus: 'pending',
    });
    db.orders.unshift(rawOrderForWh);

    const postSignedWebhook = async (payload: Record<string, unknown>) => {
      const bodyStr = JSON.stringify(payload);
      const sig = crypto.createHmac('sha256', whSecret).update(bodyStr).digest('hex');
      return fetch(`${baseUrl}/api/payments/webhooks/jawali`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Jawali-Signature': `sha256=${sig}`,
        },
        body: bodyStr,
      });
    };

    assert.equal(
      (await postSignedWebhook({ orderId: rawOrderForWh.id, reference: 'QR-VALID-REF-1', status: 'PENDING' })).status,
      400
    );
    assert.equal(
      (await postSignedWebhook({ orderId: rawOrderForWh.id, reference: 'QR-VALID-REF-1', status: 'PAID', amount: 100 })).status,
      400
    );
    assert.equal(
      (await postSignedWebhook({ orderId: rawOrderForWh.id, reference: 'QR-WRONG-REF', status: 'PAID' })).status,
      400
    );
    rawOrderForWh.disputeStatus = 'open';
    assert.equal(
      (await postSignedWebhook({ orderId: rawOrderForWh.id, reference: 'QR-VALID-REF-1', status: 'PAID' })).status,
      400
    );

    // 3. Driver remittance rejects when custody is 0 or amount exceeds custody
    const drvWallet = db.driverWallets.find((w) => w.driverId === drv.id);
    if (drvWallet) {
      drvWallet.currentCashCustody = 0;
    }
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/driver-wallets/${drv.id}/verify-remittance`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ remittedAmount: 5000 }),
        })
      ).status,
      400
    );
    if (drvWallet) {
      drvWallet.currentCashCustody = 10000;
    }
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/driver-wallets/${drv.id}/verify-remittance`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ remittedAmount: 25000 }),
        })
      ).status,
      400
    );

    // 4. Transaction verify refuses to mark customer_payment verified when linked order is cancelled
    const cancelledOrd = makeOrder({
      id: 'ord-tx-cancelled',
      status: 'cancelled',
      settlementStatus: 'refunded',
      paymentVerificationStatus: 'pending_transfer_check',
    });
    db.orders.unshift(cancelledOrd);
    const pendingTx = {
      id: 'tx-sec-cancelled',
      orderId: cancelledOrd.id,
      actorUserId: cust.id,
      fromUser: cust.name,
      toUser: 'الضمان',
      walletProvider: 'jawali' as const,
      referenceCode: 'JWL77665544',
      amount: 11000,
      txType: 'customer_payment' as const,
      status: 'pending' as const,
      note: 'test',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    db.transactions.unshift(pendingTx);
    const txRes = await fetch(`${baseUrl}/api/transactions/${pendingTx.id}/verify`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(txRes.status, 400);
    assert.equal(pendingTx.status, 'pending');

    // 5. Medical wholesale order guards: under-review buyer blocked, skip states blocked, quote tamper after approval blocked
    const blockedWholesale = await fetch(`${baseUrl}/api/medical/wholesale-orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pendingHospToken}` },
      body: JSON.stringify({
        supplierUserId: wholesaler.id,
        items: [{ name: 'محلول ملحي', qty: 10, unitPriceYer: 1500 }],
      }),
    });
    assert.equal(blockedWholesale.status, 403);

    const okWholesale = await fetch(`${baseUrl}/api/medical/wholesale-orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${activeHospToken}` },
      body: JSON.stringify({
        supplierUserId: wholesaler.id,
        items: [{ name: 'محلول ملحي', qty: 10, unitPriceYer: 1500 }],
      }),
    });
    assert.equal(okWholesale.status, 201);
    const { order: wOrder } = (await okWholesale.json()) as { order: { id: string } };

    // Supplier cannot skip requested -> delivered
    assert.equal(
      (
        await fetch(`${baseUrl}/api/medical/wholesale-orders/${wOrder.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${wholesalerToken}` },
          body: JSON.stringify({ status: 'delivered' }),
        })
      ).status,
      400
    );

    // Supplier quotes valid price
    assert.equal(
      (
        await fetch(`${baseUrl}/api/medical/wholesale-orders/${wOrder.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${wholesalerToken}` },
          body: JSON.stringify({ status: 'quoted', supplierQuoteYer: 14000 }),
        })
      ).status,
      200
    );

    // Buyer approves quote
    assert.equal(
      (
        await fetch(`${baseUrl}/api/medical/wholesale-orders/${wOrder.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${activeHospToken}` },
          body: JSON.stringify({ status: 'approved' }),
        })
      ).status,
      200
    );

    // Supplier cannot tamper with price after buyer approved
    assert.equal(
      (
        await fetch(`${baseUrl}/api/medical/wholesale-orders/${wOrder.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${wholesalerToken}` },
          body: JSON.stringify({ status: 'dispatched', supplierQuoteYer: 99000 }),
        })
      ).status,
      400
    );

    // Supplier dispatches cleanly without changing price -> buyer confirms delivery -> locked
    assert.equal(
      (
        await fetch(`${baseUrl}/api/medical/wholesale-orders/${wOrder.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${wholesalerToken}` },
          body: JSON.stringify({ status: 'dispatched' }),
        })
      ).status,
      200
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/medical/wholesale-orders/${wOrder.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${activeHospToken}` },
          body: JSON.stringify({ status: 'delivered' }),
        })
      ).status,
      200
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/medical/wholesale-orders/${wOrder.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${wholesalerToken}` },
          body: JSON.stringify({ status: 'cancelled' }),
        })
      ).status,
      400
    );

    // 6. Paid telehealth appointment blocks call & completion before payment confirmation
    const facRes = await fetch(`${baseUrl}/api/healthcare/facilities`);
    assert.equal(facRes.status, 200);
    const { facilities } = (await facRes.json()) as {
      facilities: Array<{ id: string; specialty?: string; specialties?: string[]; consultationFeeYer: number; remoteConsultationEnabled?: boolean; remoteConsultationFeeYer?: number | null }>;
    };
    const paidFac = facilities.find((f) => (f.consultationFeeYer || 0) > 0);
    assert.ok(paidFac, 'Expected at least one paid healthcare facility');

    const apptRes = await fetch(`${baseUrl}/api/healthcare/appointments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
      body: JSON.stringify({
        facilityId: paidFac.id,
        patientName: cust.name,
        patientPhone: cust.phone,
        specialty: paidFac.specialties?.[0] || paidFac.specialty || 'باطنية',
        serviceName: 'استشارة طبية',
        consultationType: paidFac.remoteConsultationEnabled ? 'remote_video' : 'in_person',
        appointmentDate: '2026-12-30',
        timeSlot: 'morning',
      }),
    });
    assert.equal(apptRes.status, 201);
    const { appointment: appt } = (await apptRes.json()) as {
      appointment: { id: string; feeYer: number; paymentStatus?: string };
    };
    assert.ok(appt.feeYer > 0);
    assert.equal(appt.paymentStatus, 'pending_payment');

    // Call blocked before payment confirmation
    assert.equal(
      (
        await fetch(`${baseUrl}/api/healthcare/appointments/${appt.id}/call`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
          body: JSON.stringify({ action: 'ring' }),
        })
      ).status,
      403
    );

    // Completion blocked before payment confirmation
    assert.equal(
      (
        await fetch(`${baseUrl}/api/healthcare/appointments/${appt.id}/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ diagnosisSummary: 'ملخص تشخيص تجريبي كامل', prescriptionNotes: 'راحة' }),
        })
      ).status,
      400
    );

    // Patient cannot self-confirm payment
    assert.equal(
      (
        await fetch(`${baseUrl}/api/healthcare/appointments/${appt.id}/confirm-payment`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
          body: JSON.stringify({ paymentReference: 'SELF-PAY-9999' }),
        })
      ).status,
      403
    );

    // Admin confirms payment with reference -> call & completion now allowed
    const payConfirmRes = await fetch(`${baseUrl}/api/healthcare/appointments/${appt.id}/confirm-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ paymentReference: 'MED-REC-778899' }),
    });
    assert.equal(payConfirmRes.status, 200);
    const { appointment: paidAppt } = (await payConfirmRes.json()) as {
      appointment: { paymentStatus?: string; status: string };
    };
    assert.equal(paidAppt.paymentStatus, 'paid');
    assert.equal(paidAppt.status, 'confirmed');

    assert.equal(
      (
        await fetch(`${baseUrl}/api/healthcare/appointments/${appt.id}/call`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
          body: JSON.stringify({ action: 'ring' }),
        })
      ).status,
      200
    );
  } finally {
    server.close();
    if (prevWebhookSecret === undefined) {
      delete process.env.JAWALI_WEBHOOK_SECRET;
    } else {
      process.env.JAWALI_WEBHOOK_SECRET = prevWebhookSecret;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
