import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRoleOrderFinancialView,
  computeOrderCounts,
  filterAccountOrders,
  getAvailableRelationCounts,
  getItemsCountLabelAr,
  getOrderProgressPercent,
  getScopedAccountOrders,
  getSimplifiedProgressIndex,
  resolveOrderViewerRelation,
} from './orderTrackingViewModel';
import type { PlatformOrder, PlatformUser, StoreVendor } from '../types/platform';

const makeUser = (overrides: Partial<PlatformUser>): PlatformUser => ({
  id: 'u-customer',
  name: 'عمر المقطري',
  phone: '771223344',
  role: 'customer',
  governorate: 'أمانة العاصمة',
  district: 'السبعين',
  whatsappVerified: true,
  accountStatus: 'active',
  walletBalance: 50000,
  preferredWallet: 'jaib',
  walletNumber: '771223344',
  rating: 5,
  createdAt: '2026-11-01T00:00:00Z',
  ...overrides,
});

const STORES: StoreVendor[] = [
  {
    id: 'st-1',
    ownerId: 'u-merchant',
    name: 'محمصة حراز',
    vendorType: 'store',
    category: 'بن',
    governorate: 'أمانة العاصمة',
    district: 'التحرير',
    description: '',
    image: '',
    rating: 4.9,
    deliveryMinutes: 30,
    verified: true,
    isOpen: true,
  },
];

const makeOrder = (overrides: Partial<PlatformOrder>): PlatformOrder => ({
  id: 'ord-1',
  trackingCode: 'WAS-1001',
  customerId: 'u-customer',
  customerName: 'عمر',
  customerPhone: '771223344',
  storeId: 'st-1',
  storeName: 'محمصة حراز',
  vendorType: 'store',
  pickupGovernorate: 'أمانة العاصمة',
  pickupDistrict: 'التحرير',
  dropoffGovernorate: 'أمانة العاصمة',
  dropoffDistrict: 'السبعين',
  dropoffAddress: 'شارع الخمسين',
  coordinates: {
    pickupLat: 15.36,
    pickupLng: 44.19,
    dropoffLat: 15.32,
    dropoffLng: 44.21,
    driverProgress: 40,
  },
  items: [
    { productId: 'p1', title: 'بن حرازي فاخر', qty: 2, unitPrice: 5000 },
  ],
  paymentMethod: 'jaib',
  paidFromWallet: true,
  status: 'in_transit',
  driverId: 'u-driver',
  driverName: 'كابتن طارق',
  driverPhone: '775889900',
  financials: {
    orderSubtotal: 10000,
    deliveryFee: 1500,
    totalCustomerPayable: 11500,
    platformCommissionRate: 8,
    deliveryCommissionRate: 15,
    platformOrderCommission: 800,
    platformDeliveryShare: 225,
    totalPlatformRevenue: 1025,
    merchantNetPayout: 9200,
    driverNetEarnings: 1275,
  },
  settlementStatus: 'pending',
  deliveryPin: '4821',
  createdAt: '2026-11-15T09:00:00Z',
  updatedAt: '2026-11-15T09:10:00Z',
  ...overrides,
});

test('Customers only see their own orders and never unrelated orders', () => {
  const customer = makeUser({ id: 'u-customer', role: 'customer' });
  const orders = [
    makeOrder({ id: 'o1', customerId: 'u-customer' }),
    makeOrder({ id: 'o2', customerId: 'u-other' }),
    makeOrder({ id: 'o3', customerId: 'u-third', driverId: undefined, status: 'awaiting_driver' }),
  ];
  const scoped = getScopedAccountOrders(customer, orders, STORES);
  assert.deepEqual(
    scoped.map((o) => o.id),
    ['o1']
  );
  assert.equal(resolveOrderViewerRelation(customer, orders[1], STORES), 'unrelated');
});

test('Drivers only see orders actually assigned to them or their personal purchases (no unassigned pool clutter)', () => {
  const driver = makeUser({ id: 'u-driver', role: 'driver' });
  const orders = [
    makeOrder({ id: 'o-assigned', customerId: 'u-other', driverId: 'u-driver' }),
    makeOrder({ id: 'o-pool', customerId: 'u-other', driverId: undefined, status: 'awaiting_driver' }),
    makeOrder({ id: 'o-own-buy', customerId: 'u-driver', driverId: 'u-other-driver' }),
  ];
  const scoped = getScopedAccountOrders(driver, orders, STORES);
  assert.deepEqual(
    scoped.map((o) => o.id).sort(),
    ['o-assigned', 'o-own-buy']
  );
  assert.equal(resolveOrderViewerRelation(driver, orders[1], STORES), 'unrelated');
});

test('Merchants see their store orders and personal purchases, sorted newest first', () => {
  const merchant = makeUser({ id: 'u-merchant', role: 'merchant' });
  const orders = [
    makeOrder({ id: 'o-old', storeId: 'st-1', customerId: 'u-other', createdAt: '2026-11-10T09:00:00Z' }),
    makeOrder({ id: 'o-buy', storeId: 'st-other', customerId: 'u-merchant', createdAt: '2026-11-16T09:00:00Z' }),
    makeOrder({ id: 'o-unrelated', storeId: 'st-other', customerId: 'u-other', createdAt: '2026-11-17T09:00:00Z' }),
  ];
  const scoped = getScopedAccountOrders(merchant, orders, STORES);
  assert.deepEqual(
    scoped.map((o) => o.id),
    ['o-buy', 'o-old']
  );
  const relCounts = getAvailableRelationCounts(merchant, scoped, STORES);
  assert.deepEqual(relCounts, { buying: 1, selling: 1, driving: 0 });
});

test('Admins default to personal orders unless includeAllForAdmin is enabled', () => {
  const admin = makeUser({ id: 'u-admin', role: 'admin' });
  const orders = [
    makeOrder({ id: 'o-other', customerId: 'u-customer' }),
    makeOrder({ id: 'o-admin-own', customerId: 'u-admin' }),
  ];
  assert.deepEqual(
    getScopedAccountOrders(admin, orders, STORES, false).map((o) => o.id),
    ['o-admin-own']
  );
  assert.equal(getScopedAccountOrders(admin, orders, STORES, true).length, 2);
});

test('Role financial summary strictly hides unrelated parties commission and payout data', () => {
  const order = makeOrder({
    financials: {
      orderSubtotal: 10000,
      discountAmount: 500,
      deliveryFee: 1500,
      totalCustomerPayable: 11000,
      platformCommissionRate: 8,
      deliveryCommissionRate: 15,
      platformOrderCommission: 800,
      platformDeliveryShare: 225,
      totalPlatformRevenue: 1025,
      merchantNetPayout: 9200,
      driverNetEarnings: 1275,
    },
  });

  const customerView = buildRoleOrderFinancialView(order, 'customer');
  assert.equal(customerView.showFourPartyAdminDetails, false);
  const customerIds = customerView.lines.map((l) => l.id);
  assert.deepEqual(customerIds, ['subtotal', 'discount', 'delivery_fee', 'total']);

  const sellerView = buildRoleOrderFinancialView(order, 'seller');
  assert.equal(sellerView.showFourPartyAdminDetails, false);
  assert.deepEqual(
    sellerView.lines.map((l) => l.id),
    ['subtotal', 'platform_fee', 'merchant_net']
  );

  const driverView = buildRoleOrderFinancialView(order, 'driver');
  assert.equal(driverView.showFourPartyAdminDetails, false);
  assert.deepEqual(
    driverView.lines.map((l) => l.id),
    ['delivery_fee', 'driver_share_fee', 'driver_net']
  );

  const adminView = buildRoleOrderFinancialView(order, 'admin');
  assert.equal(adminView.showFourPartyAdminDetails, true);
});

test('Filter, counts, progress steps, and item count labels work accurately', () => {
  const customer = makeUser({ id: 'u-customer' });
  const orders = [
    makeOrder({ id: 'o1', trackingCode: 'WAS-1001', status: 'in_transit' }),
    makeOrder({
      id: 'o2',
      trackingCode: 'WAS-1002',
      storeName: 'مناحل دوعن',
      items: [{ productId: 'p2', title: 'عسل سدر', qty: 1, unitPrice: 38000 }],
      status: 'delivered',
    }),
    makeOrder({ id: 'o3', trackingCode: 'WAS-1003', status: 'cancelled' }),
  ];

  assert.deepEqual(computeOrderCounts(orders), {
    all: 3,
    active: 1,
    delivered: 1,
    cancelled: 1,
  });

  assert.equal(
    filterAccountOrders(customer, orders, STORES, {
      statusFilter: 'all',
      searchQuery: 'عسل',
    }).length,
    1
  );
  assert.equal(
    filterAccountOrders(customer, orders, STORES, {
      statusFilter: 'active',
      searchQuery: '',
    }).length,
    1
  );

  assert.equal(getSimplifiedProgressIndex('pending_review'), 0);
  assert.equal(getSimplifiedProgressIndex('awaiting_driver'), 1);
  assert.equal(getSimplifiedProgressIndex('in_transit'), 2);
  assert.equal(getSimplifiedProgressIndex('delivered'), 3);
  assert.equal(getSimplifiedProgressIndex('cancelled'), -1);

  assert.equal(getOrderProgressPercent('delivered', 10), 100);
  assert.equal(getOrderProgressPercent('cancelled', 50), 0);
  assert.equal(getItemsCountLabelAr(orders[0]), 'منتجان');
  assert.equal(getItemsCountLabelAr(orders[1]), 'منتج واحد');
});
