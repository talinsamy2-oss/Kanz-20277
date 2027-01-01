import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LATEST_PLATFORM_DEVELOPMENTS,
  computeLogisticsHubSummary,
  countBidsForRequest,
  filterTransportRequestsByGovernorate,
} from './logisticsHubStats.ts';
import type {
  DirectTransportRequest,
  DriverWallet,
  PlatformOrder,
  PlatformUser,
  StoreVendor,
  TransportDriverBid,
} from '../types/platform.ts';

function makeOrder(partial: Partial<PlatformOrder>): PlatformOrder {
  return {
    id: partial.id || 'ord-1',
    trackingCode: partial.trackingCode || 'KNZ-1',
    storeId: partial.storeId || 'store-1',
    storeName: partial.storeName || 'متجر النور',
    customerId: partial.customerId || 'cust-1',
    customerName: partial.customerName || 'عميل',
    customerPhone: partial.customerPhone || '770000001',
    pickupGovernorate: partial.pickupGovernorate || 'صنعاء',
    dropoffGovernorate: partial.dropoffGovernorate || 'صنعاء',
    status: partial.status || 'awaiting_driver',
    driverId: partial.driverId,
    fulfillmentMode: partial.fulfillmentMode,
    disputeStatus: partial.disputeStatus,
  } as PlatformOrder;
}

function makeTransport(partial: Partial<DirectTransportRequest>): DirectTransportRequest {
  return {
    id: partial.id || 'tr-1',
    trackingCode: partial.trackingCode || 'TR-1',
    customerId: partial.customerId || 'cust-1',
    customerName: partial.customerName || 'عميل',
    customerPhone: partial.customerPhone || '770000001',
    pickupGovernorate: partial.pickupGovernorate || 'صنعاء',
    dropoffGovernorate: partial.dropoffGovernorate || 'عدن',
    transportType: partial.transportType || 'cargo',
    status: partial.status || 'open',
    driverId: partial.driverId,
  } as unknown as DirectTransportRequest;
}

test('computeLogisticsHubSummary aggregates deliveries, transport, bids, drivers, and COD health', () => {
  const orders: PlatformOrder[] = [
    makeOrder({ id: 'o1', status: 'awaiting_driver' }),
    makeOrder({ id: 'o2', status: 'in_transit', driverId: 'd1', disputeStatus: 'open' }),
    makeOrder({ id: 'o3', status: 'merchant_confirmed', fulfillmentMode: 'pickup' }),
    makeOrder({ id: 'o4', status: 'delivered', driverId: 'd2' }),
    makeOrder({ id: 'o5', status: 'cancelled' }),
  ];

  const transportRequests: DirectTransportRequest[] = [
    makeTransport({ id: 't1', status: 'open', transportType: 'passenger' }),
    makeTransport({ id: 't2', status: 'in_transit', transportType: 'cargo', driverId: 'd2' }),
    makeTransport({ id: 't3', status: 'delivered', transportType: 'cargo' }),
    makeTransport({ id: 't4', status: 'cancelled', transportType: 'passenger' }),
  ];

  const transportBids: TransportDriverBid[] = [
    { id: 'b1', requestId: 't1', status: 'pending' } as TransportDriverBid,
    { id: 'b2', requestId: 't1', status: 'pending' } as TransportDriverBid,
    { id: 'b3', requestId: 't3', status: 'pending' } as TransportDriverBid,
    { id: 'b4', requestId: 't1', status: 'rejected' } as TransportDriverBid,
  ];

  const users: PlatformUser[] = [
    { id: 'd1', role: 'driver', accountStatus: 'active', isOnline: true } as PlatformUser,
    { id: 'd2', role: 'driver', accountStatus: 'active', isOnline: true } as PlatformUser,
    { id: 'd3', role: 'driver', accountStatus: 'active', isOnline: true } as PlatformUser,
    { id: 'd4', role: 'driver', accountStatus: 'active', isOnline: false } as PlatformUser,
    { id: 'c1', role: 'customer', accountStatus: 'active', isOnline: true } as PlatformUser,
  ];

  const stores: StoreVendor[] = [
    { id: 's1', isOpen: true } as StoreVendor,
    { id: 's2', isOpen: false } as StoreVendor,
    { id: 's3' } as StoreVendor,
  ];

  const driverWallets: DriverWallet[] = [
    { driverId: 'd1', currentCashCustody: 80000, creditLimit: 100000 } as unknown as DriverWallet,
    { driverId: 'd2', currentCashCustody: 100000, creditLimit: 100000 } as unknown as DriverWallet,
    { driverId: 'd3', currentCashCustody: 20000, creditLimit: 100000 } as unknown as DriverWallet,
  ];

  const summary = computeLogisticsHubSummary({
    orders,
    transportRequests,
    transportBids,
    users,
    stores,
    driverWallets,
  });

  assert.equal(summary.availableOrdersCount, 1);
  assert.equal(summary.activeDeliveryOrdersCount, 3);
  assert.equal(summary.deliveredOrdersCount, 1);
  assert.equal(summary.storePickupOrdersCount, 1);
  assert.equal(summary.disputedOrdersCount, 1);

  assert.equal(summary.openTransportCount, 1);
  assert.equal(summary.activeTransportCount, 1);
  assert.equal(summary.completedTransportCount, 1);
  assert.equal(summary.cancelledTransportCount, 1);
  assert.equal(summary.passengerTransportCount, 2);
  assert.equal(summary.cargoTransportCount, 2);
  assert.equal(summary.pendingBidsCount, 2);

  assert.equal(summary.onlineDriversCount, 3);
  assert.equal(summary.busyDriversCount, 2);
  assert.equal(summary.idleDriversCount, 1);
  assert.equal(summary.codWarningDriversCount, 1);
  assert.equal(summary.codBlockedDriversCount, 1);

  assert.equal(summary.openStoresCount, 2);
  assert.equal(summary.totalStoresCount, 3);
  assert.equal(summary.totalActiveJobsCount, 5);
});

test('filterTransportRequestsByGovernorate filters live status and route endpoints', () => {
  const reqs = [
    makeTransport({ id: 't1', status: 'open', pickupGovernorate: 'صنعاء', dropoffGovernorate: 'عدن' }),
    makeTransport({ id: 't2', status: 'delivered', pickupGovernorate: 'صنعاء', dropoffGovernorate: 'تعز' }),
    makeTransport({ id: 't3', status: 'in_transit', pickupGovernorate: 'إب', dropoffGovernorate: 'ذمار' }),
  ];

  assert.deepEqual(
    filterTransportRequestsByGovernorate(reqs, 'الكل', 'live').map((r) => r.id),
    ['t1', 't3']
  );
  assert.deepEqual(
    filterTransportRequestsByGovernorate(reqs, 'عدن', 'live').map((r) => r.id),
    ['t1']
  );
  assert.deepEqual(
    filterTransportRequestsByGovernorate(reqs, 'صنعاء', 'all').map((r) => r.id),
    ['t1', 't2']
  );
});

test('countBidsForRequest counts only pending bids for target request', () => {
  const bids = [
    { id: '1', requestId: 'r1', status: 'pending' } as TransportDriverBid,
    { id: '2', requestId: 'r1', status: 'accepted' } as TransportDriverBid,
    { id: '3', requestId: 'r2', status: 'pending' } as TransportDriverBid,
  ];
  assert.equal(countBidsForRequest(bids, 'r1'), 1);
  assert.equal(countBidsForRequest(bids, 'r2'), 1);
  assert.equal(countBidsForRequest(bids, 'missing'), 0);
});

test('LATEST_PLATFORM_DEVELOPMENTS contains valid unique entries with actionable targets', () => {
  assert.ok(LATEST_PLATFORM_DEVELOPMENTS.length >= 4);
  const ids = new Set(LATEST_PLATFORM_DEVELOPMENTS.map((d) => d.id));
  assert.equal(ids.size, LATEST_PLATFORM_DEVELOPMENTS.length);
  for (const item of LATEST_PLATFORM_DEVELOPMENTS) {
    assert.ok(item.titleAr.trim().length > 0);
    assert.ok(Boolean(item.targetAdminTab || item.targetSection));
  }
});
