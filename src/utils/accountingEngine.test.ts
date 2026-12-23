import test from 'node:test';
import assert from 'node:assert/strict';
import type { WalletTransaction } from '../types/platform';
import {
  INITIAL_ORDERS,
  INITIAL_STORES,
  INITIAL_TRANSACTIONS,
  INITIAL_USERS,
} from '../data/seedData';
import {
  buildOrderRouteCoordinates,
  buildWalletAccountRegister,
  calculateDistanceKm,
  computePlatformLedgerSummary,
  distributeDriverRemittedSettlement,
  estimateDeliveryEtaMinutes,
  getTransactionsForAccount,
  getTransactionsForUser,
  refundCancelledOrder,
  settleOrderOnDelivery,
  settleOrderTransfer,
  validateDriverBalanceForOrder,
} from './accountingEngine';

test('calculateDistanceKm and buildOrderRouteCoordinates return realistic Yemeni inter-gov & intra-city routes', () => {
  const intraSanaa = buildOrderRouteCoordinates({
    pickupGovernorate: 'أمانة العاصمة',
    pickupDistrict: 'صنعاء القديمة',
    dropoffGovernorate: 'أمانة العاصمة',
    dropoffDistrict: 'السبعين',
  });
  const sanaaKm = calculateDistanceKm(
    intraSanaa.pickupLat,
    intraSanaa.pickupLng,
    intraSanaa.dropoffLat,
    intraSanaa.dropoffLng
  );
  assert.ok(sanaaKm >= 0.8 && sanaaKm < 20, `Expected intra-city km < 20, got ${sanaaKm}`);

  const sanaaToAden = buildOrderRouteCoordinates({
    pickupGovernorate: 'أمانة العاصمة',
    pickupDistrict: 'السبعين',
    dropoffGovernorate: 'عدن',
    dropoffDistrict: 'صيرة',
  });
  const interGovKm = calculateDistanceKm(
    sanaaToAden.pickupLat,
    sanaaToAden.pickupLng,
    sanaaToAden.dropoffLat,
    sanaaToAden.dropoffLng
  );
  assert.ok(interGovKm > 200 && interGovKm < 450, `Expected Sanaa-Aden km ~290, got ${interGovKm}`);
});

test('estimateDeliveryEtaMinutes returns 0 when delivered or cancelled and positive when active', () => {
  const activeOrder = structuredClone(INITIAL_ORDERS[0]);
  const eta = estimateDeliveryEtaMinutes({ order: activeOrder });
  assert.ok(eta >= 4);

  activeOrder.status = 'delivered';
  assert.equal(estimateDeliveryEtaMinutes({ order: activeOrder }), 0);

  activeOrder.status = 'cancelled';
  assert.equal(estimateDeliveryEtaMinutes({ order: activeOrder }), 0);
});

test('settleOrderOnDelivery releases escrow once and prevents double credit', () => {
  const users = structuredClone(INITIAL_USERS);
  const stores = structuredClone(INITIAL_STORES);
  const order = structuredClone(INITIAL_ORDERS[0]); // jaib prepaid, pending settlement

  const merchantBefore = users.find((u) => u.id === 'usr-merchant-1')!.walletBalance;
  const driverBefore = users.find((u) => u.id === 'usr-driver-1')!.walletBalance;
  const adminBefore = users.find((u) => u.id === 'usr-admin-1')!.walletBalance;

  const first = settleOrderOnDelivery({ order, users, stores });
  assert.equal(first.settled, true);
  assert.equal(first.transactions.length, 3);
  assert.equal(order.settlementStatus, 'transferred');

  assert.equal(
    users.find((u) => u.id === 'usr-merchant-1')!.walletBalance,
    merchantBefore + order.financials.merchantNetPayout
  );
  assert.equal(
    users.find((u) => u.id === 'usr-driver-1')!.walletBalance,
    driverBefore + order.financials.driverNetEarnings
  );
  assert.equal(
    users.find((u) => u.id === 'usr-admin-1')!.walletBalance,
    adminBefore + order.financials.totalPlatformRevenue
  );

  // Idempotent repeat call must not double-credit
  const second = settleOrderOnDelivery({ order, users, stores });
  assert.equal(second.settled, false);
  assert.equal(second.transactions.length, 0);
  assert.equal(
    users.find((u) => u.id === 'usr-merchant-1')!.walletBalance,
    merchantBefore + order.financials.merchantNetPayout
  );

  // Calling settleOrderTransfer after delivered escrow release only upgrades status to verified without double-crediting
  const transferUpgrade = settleOrderTransfer({
    order,
    users,
    stores,
    walletProvider: 'jaib',
    referenceCode: 'VERIFY-1',
    actorName: 'المشرف',
  });
  assert.equal(transferUpgrade.alreadySettled, false);
  assert.equal(transferUpgrade.transactions.length, 0);
  assert.equal(order.settlementStatus, 'verified');
  assert.equal(
    users.find((u) => u.id === 'usr-merchant-1')!.walletBalance,
    merchantBefore + order.financials.merchantNetPayout
  );
});

test('validateDriverBalanceForOrder rejects zero or missing driver balance with required Arabic message', () => {
  const users = structuredClone(INITIAL_USERS);
  const driver = users.find((u) => u.id === 'usr-driver-1')!;
  assert.equal(validateDriverBalanceForOrder(driver).allowed, true);

  driver.walletBalance = 0;
  const zeroCheck = validateDriverBalanceForOrder(driver);
  assert.equal(zeroCheck.allowed, false);
  assert.equal(zeroCheck.error, 'عزز رصيدك في الموقع لاستلام الطلب');

  assert.equal(validateDriverBalanceForOrder(undefined).allowed, false);
});

test('settleOrderTransfer for COD deducts driver wallet into site clearing, then distributeDriverRemittedSettlement pays merchant and platform', () => {
  const users = structuredClone(INITIAL_USERS);
  const stores = structuredClone(INITIAL_STORES);
  const txs = structuredClone(INITIAL_TRANSACTIONS);
  const codOrder = structuredClone(INITIAL_ORDERS[1]); // ord-1002: merchant 34960 + platform 3295 = 38255
  codOrder.driverId = 'usr-driver-2';
  codOrder.driverName = 'كابتن ياسر باوزير';

  const driver = users.find((u) => u.id === 'usr-driver-2')!;
  const merchant = users.find((u) => u.id === 'usr-merchant-2')!;
  const admin = users.find((u) => u.id === 'usr-admin-1')!;

  const dueTotal =
    codOrder.financials.merchantNetPayout +
    codOrder.financials.totalPlatformRevenue; // 38255

  // 1. Zero balance rejected
  driver.walletBalance = 0;
  const zeroRes = settleOrderTransfer({
    order: codOrder,
    users,
    stores,
    walletProvider: 'onecash',
    referenceCode: 'OC-COD-ZERO',
    actorName: driver.name,
  });
  assert.equal(zeroRes.error, 'عزز رصيدك في الموقع لاستلام الطلب');
  assert.equal(codOrder.settlementStatus, 'pending');

  // 2. Insufficient balance rejected (31500 < 38255)
  driver.walletBalance = 31500;
  const lowRes = settleOrderTransfer({
    order: codOrder,
    users,
    stores,
    walletProvider: 'onecash',
    referenceCode: 'OC-COD-LOW',
    actorName: driver.name,
  });
  assert.ok(lowRes.error && lowRes.error.includes('لا يكفي'));
  assert.equal(driver.walletBalance, 31500);
  assert.equal(codOrder.settlementStatus, 'pending');

  // 3. Sufficient balance deducts from driver wallet and queues for site settlement
  driver.walletBalance = 45000;
  const merchantBefore = merchant.walletBalance;
  const adminBefore = admin.walletBalance;

  const remitRes = settleOrderTransfer({
    order: codOrder,
    users,
    stores,
    walletProvider: 'onecash',
    referenceCode: 'OC-COD-77',
    actorName: driver.name,
  });

  assert.equal(remitRes.alreadySettled, false);
  assert.equal(remitRes.error, undefined);
  assert.equal(remitRes.transactions.length, 1);
  assert.equal(remitRes.transactions[0].status, 'pending');
  assert.equal(remitRes.transactions[0].txType, 'delivery_transfer');
  assert.equal(remitRes.transactions[0].amount, dueTotal);
  assert.equal(codOrder.settlementStatus, 'driver_remitted');
  assert.equal(codOrder.escrowStage, 'cod_awaiting_settlement');
  assert.equal(driver.walletBalance, 45000 - dueTotal);
  assert.equal(merchant.walletBalance, merchantBefore, 'Merchant waits for site distribution');
  assert.equal(admin.walletBalance, adminBefore, 'Admin waits for site distribution');

  txs.unshift(...remitRes.transactions);
  const pendingSummary = computePlatformLedgerSummary({
    orders: [codOrder],
    users,
    transactions: txs,
  });
  assert.equal(pendingSummary.driverRemittedPendingCount, 1);
  assert.equal(pendingSummary.driverRemittedPendingAmount, dueTotal);

  // Repeat transfer call does not deduct twice
  const repeatRemit = settleOrderTransfer({
    order: codOrder,
    users,
    stores,
    walletProvider: 'onecash',
    referenceCode: 'OC-COD-77',
    actorName: driver.name,
  });
  assert.equal(repeatRemit.alreadySettled, true);
  assert.equal(driver.walletBalance, 45000 - dueTotal);

  // 4. Site Admin settles payment for everyone
  const distRes = distributeDriverRemittedSettlement({
    order: codOrder,
    users,
    stores,
    transactions: txs,
    actorName: admin.name,
  });
  assert.equal(distRes.ok, true);
  assert.equal(distRes.transactions.length, 2);
  assert.equal(codOrder.settlementStatus, 'verified');
  assert.equal(codOrder.escrowStage, 'released_to_all');
  assert.equal(remitRes.transactions[0].status, 'verified');
  assert.equal(merchant.walletBalance, merchantBefore + codOrder.financials.merchantNetPayout);
  assert.equal(admin.walletBalance, adminBefore + codOrder.financials.totalPlatformRevenue);

  // Repeat distribution cannot double credit
  const secondDist = distributeDriverRemittedSettlement({
    order: codOrder,
    users,
    stores,
    transactions: txs,
    actorName: admin.name,
  });
  assert.equal(secondDist.ok, false);
  assert.equal(merchant.walletBalance, merchantBefore + codOrder.financials.merchantNetPayout);
});

test('refundCancelledOrder refunds prepaid customer balance once and skips COD orders', () => {
  const users = structuredClone(INITIAL_USERS);
  const prepaid = structuredClone(INITIAL_ORDERS[0]);
  const customerBefore = users.find((u) => u.id === prepaid.customerId)!.walletBalance;

  const ref1 = refundCancelledOrder({ order: prepaid, users });
  assert.equal(ref1.refunded, true);
  assert.equal(prepaid.settlementStatus, 'refunded');
  assert.equal(ref1.transaction?.txType, 'order_refund');
  assert.equal(
    users.find((u) => u.id === prepaid.customerId)!.walletBalance,
    customerBefore + prepaid.financials.totalCustomerPayable
  );

  const ref2 = refundCancelledOrder({ order: prepaid, users });
  assert.equal(ref2.refunded, false);

  const cod = structuredClone(INITIAL_ORDERS[1]);
  const refCod = refundCancelledOrder({ order: cod, users });
  assert.equal(refCod.refunded, false);
});

test('computePlatformLedgerSummary & getTransactionsForUser report accurate escrow, revenue, and user statement', () => {
  const users = structuredClone(INITIAL_USERS);
  const orders = structuredClone(INITIAL_ORDERS);
  const stores = structuredClone(INITIAL_STORES);
  const txs = structuredClone(INITIAL_TRANSACTIONS);

  const summary = computePlatformLedgerSummary({
    orders,
    users,
    transactions: txs,
  });

  // ord-1001 (20400 jaib) + ord-1003 (13500 onecash) are in pending escrow
  assert.equal(summary.escrowHeldBalance, 20400 + 13500);
  assert.equal(summary.totalGmv, 20400 + 39700 + 13500);
  assert.equal(summary.realizedPlatformRevenue, 0);
  assert.equal(summary.projectedPlatformRevenue, 1730 + 3295 + 1425);

  const customerTxs = getTransactionsForUser(
    users.find((u) => u.id === 'usr-customer-1'),
    txs,
    stores
  );
  assert.equal(customerTxs.length, 2);
  assert.equal(customerTxs[0].id, 'tx-1');
  assert.deepEqual(
    getTransactionsForAccount(
      users.find((u) => u.id === 'usr-customer-1')!,
      txs,
      stores
    ).map((tx) => tx.id),
    customerTxs.map((tx) => tx.id)
  );
});

test('buildWalletAccountRegister lists all roles and keeps pending movements separate from verified totals', () => {
  const customer = {
    ...structuredClone(INITIAL_USERS.find((user) => user.role === 'customer')!),
    walletBalance: 1200,
  };
  const hospital = {
    ...customer,
    id: 'usr-hospital-ledger',
    name: 'مستشفى النور',
    role: 'hospital' as const,
    walletBalance: 5000,
  };
  const transactions: WalletTransaction[] = [
    {
      id: 'ledger-customer-payment',
      actorUserId: customer.id,
      fromUser: customer.name,
      toUser: 'منصة كنز اليمن',
      walletProvider: 'jaib',
      referenceCode: 'MED-101',
      amount: 500,
      txType: 'customer_payment',
      status: 'verified',
      createdAt: '2026-12-20T10:00:00.000Z',
    },
    {
      id: 'ledger-customer-topup',
      actorUserId: customer.id,
      fromUser: 'جيب',
      toUser: customer.name,
      walletProvider: 'jaib',
      referenceCode: 'TOP-101',
      amount: 200,
      txType: 'wallet_topup',
      status: 'verified',
      createdAt: '2026-12-20T11:00:00.000Z',
    },
    {
      id: 'ledger-hospital-payout',
      targetUserId: hospital.id,
      fromUser: 'خزينة كنز اليمن',
      toUser: hospital.name,
      walletProvider: 'jaib',
      referenceCode: 'MED-PAYOUT-101',
      amount: 450,
      txType: 'merchant_payout',
      status: 'pending',
      createdAt: '2026-12-20T12:00:00.000Z',
    },
  ];

  const register = buildWalletAccountRegister({
    users: [customer, hospital],
    transactions,
  });
  const hospitalAccount = register.find((account) => account.userId === hospital.id)!;
  const customerAccount = register.find((account) => account.userId === customer.id)!;

  assert.equal(register.length, 2);
  assert.equal(hospitalAccount.role, 'hospital');
  assert.equal(hospitalAccount.walletBalance, 5000);
  assert.equal(hospitalAccount.pendingCount, 1);
  assert.equal(hospitalAccount.pendingAmount, 450);
  assert.equal(hospitalAccount.verifiedCredits, 0);
  assert.equal(customerAccount.walletBalance, 1200);
  assert.equal(customerAccount.verifiedDebits, 500);
  assert.equal(customerAccount.verifiedCredits, 200);
  assert.equal(customerAccount.transactionCount, 2);
});
