import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminUrgentTasks,
  CRAFT_QUOTE_TEMPLATES,
  encodePinQrPayload,
  getDriverCreditHealth,
  parsePinQrPayload,
  partitionDriverOrders,
  suggestDriverOrderBatches,
} from './fulfillmentEnhancements';
import { INITIAL_ORDERS, INITIAL_TRANSACTIONS, INITIAL_USERS } from '../data/seedData';

test('PIN QR payload encodes and parses pickup and delivery PINs safely', () => {
  const deliveryQr = encodePinQrPayload('delivery', 'KNZ-1002', '5678');
  assert.equal(deliveryQr, 'KNZPIN:delivery:KNZ-1002:5678');
  assert.equal(parsePinQrPayload(deliveryQr, 'delivery'), '5678');
  assert.equal(parsePinQrPayload(deliveryQr, 'pickup'), null);

  const pickupQr = encodePinQrPayload('pickup', 'KNZ-1001', '1234');
  assert.equal(parsePinQrPayload(pickupQr, 'pickup'), '1234');
  assert.equal(parsePinQrPayload('4321', 'delivery'), '4321');
  assert.equal(parsePinQrPayload('invalid-code', 'delivery'), null);
});

test('getDriverCreditHealth detects ok, proactive warning (>=75%), and blocked states', () => {
  const ok = getDriverCreditHealth({ currentCashCustody: 10000, creditLimit: 50000, status: 'ACTIVE' });
  assert.equal(ok.level, 'ok');
  assert.equal(ok.pct, 20);
  assert.equal(ok.remainingCredit, 40000);

  const warn = getDriverCreditHealth({ currentCashCustody: 40000, creditLimit: 50000, status: 'ACTIVE' });
  assert.equal(warn.level, 'warning');
  assert.equal(warn.pct, 80);

  const blocked = getDriverCreditHealth({ currentCashCustody: 50000, creditLimit: 50000, status: 'SETTLEMENT_REQUIRED' });
  assert.equal(blocked.level, 'blocked');
  assert.equal(blocked.remainingCredit, 0);
});

test('partitionDriverOrders separates primary active trip from available and completed orders', () => {
  const result = partitionDriverOrders(INITIAL_ORDERS, 'usr-driver-2');
  assert.ok(result.primaryTrip);
  assert.equal(result.primaryTrip?.id, 'ord-1003');
  assert.ok(result.availableOrders.some((o) => o.id === 'ord-1002'));
  assert.equal(result.activeTrips.length, 1);
});

test('buildAdminUrgentTasks summarizes real pending approvals, escrow checks, disputes, and payouts', () => {
  const users = INITIAL_USERS.map((u, idx) =>
    idx === 0 ? { ...u, accountStatus: 'pending_approval' as const } : u
  );
  const summary = buildAdminUrgentTasks({
    users,
    orders: INITIAL_ORDERS,
    transactions: INITIAL_TRANSACTIONS,
  });
  assert.equal(summary.pendingAccountsCount, 1);
  assert.equal(summary.totalUrgentCount >= 1, true);
  assert.equal(CRAFT_QUOTE_TEMPLATES.length >= 4, true);
});

test('suggestDriverOrderBatches groups unassigned orders with matching pickup and dropoff districts', () => {
  const baseOrder = INITIAL_ORDERS[0];
  const samplePool = [
    {
      ...baseOrder,
      id: 'batch-1',
      driverId: undefined,
      pickupGovernorate: 'صنعاء',
      pickupDistrict: 'حدة',
      dropoffGovernorate: 'صنعاء',
      dropoffDistrict: 'التحرير',
      financials: { ...baseOrder.financials, driverNetEarnings: 1200, deliveryFee: 1500, orderSubtotal: 8000 },
    },
    {
      ...baseOrder,
      id: 'batch-2',
      driverId: undefined,
      pickupGovernorate: 'صنعاء',
      pickupDistrict: 'حدة',
      dropoffGovernorate: 'صنعاء',
      dropoffDistrict: 'التحرير',
      financials: { ...baseOrder.financials, driverNetEarnings: 1000, deliveryFee: 1200, orderSubtotal: 5000 },
    },
    {
      ...baseOrder,
      id: 'solo-3',
      driverId: undefined,
      pickupGovernorate: 'عدن',
      pickupDistrict: 'كريتر',
      dropoffGovernorate: 'عدن',
      dropoffDistrict: 'المنصورة',
    },
  ];
  const batches = suggestDriverOrderBatches(samplePool);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].orders.length, 2);
  assert.equal(batches[0].totalDriverEarnings, 2200);
  assert.equal(batches[0].totalDeliveryFee, 2700);
  assert.equal(batches[0].totalOrderSubtotal, 13000);
});
