import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  DirectTransportRequest,
  PlatformOrder,
  RealtimeNotification,
} from '../types/platform';
import {
  buildDriverAlertsVoiceSummary,
  buildDriverMapsUrl,
  buildDriverOrderVoiceBriefing,
  buildNearbyOrdersVoiceAlert,
  evaluateDeliveryTimer,
  findNearbyDirectRequestsForDriver,
  findNearbyOrdersForDriver,
  formatDurationClock,
  prioritizeDriverRoadNotifications,
  resolveDriverNextStepMeta,
} from './driverDrivingMode';

function makeOrder(overrides: Partial<PlatformOrder> = {}): PlatformOrder {
  return {
    id: 'ord-1',
    trackingCode: 'WAS-2027-01',
    customerId: 'cust-1',
    customerName: 'أحمد العولقي',
    customerPhone: '777123456',
    storeId: 'store-1',
    storeName: 'مطعم ومخبازة السعيد',
    vendorType: 'store',
    pickupGovernorate: 'صنعاء',
    pickupDistrict: 'السبعين',
    dropoffGovernorate: 'صنعاء',
    dropoffDistrict: 'حدة',
    dropoffAddress: 'شارع حدة جولة المصباحي',
    coordinates: {
      pickupLat: 15.331,
      pickupLng: 44.205,
      dropoffLat: 15.318,
      dropoffLng: 44.191,
      driverProgress: 10,
    },
    items: [],
    paymentMethod: 'cod',
    status: 'driver_assigned',
    financials: {
      orderSubtotal: 8000,
      deliveryFee: 1500,
      totalCustomerPayable: 9500,
      platformCommissionRate: 5,
      deliveryCommissionRate: 10,
      platformOrderCommission: 400,
      platformDeliveryShare: 150,
      totalPlatformRevenue: 550,
      merchantNetPayout: 7600,
      driverNetEarnings: 1350,
    },
    settlementStatus: 'pending',
    createdAt: '2027-01-01T10:00:00.000Z',
    updatedAt: '2027-01-01T10:00:00.000Z',
    ...overrides,
  };
}

test('resolveDriverNextStepMeta handles each active order status accurately', () => {
  const pickupStep = resolveDriverNextStepMeta(makeOrder({ status: 'driver_assigned' }));
  assert.equal(pickupStep.nextStatus, 'picked_up');
  assert.equal(pickupStep.needsPickupPin, true);
  assert.equal(pickupStep.destinationType, 'pickup');

  const transitStep = resolveDriverNextStepMeta(makeOrder({ status: 'picked_up' }));
  assert.equal(transitStep.nextStatus, 'in_transit');
  assert.equal(transitStep.needsPickupPin, false);
  assert.equal(transitStep.destinationType, 'dropoff');

  const deliverStep = resolveDriverNextStepMeta(makeOrder({ status: 'in_transit' }));
  assert.equal(deliverStep.nextStatus, 'delivered');
  assert.equal(deliverStep.needsDeliveryPin, true);
  assert.equal(deliverStep.destinationType, 'dropoff');

  const doneStep = resolveDriverNextStepMeta(makeOrder({ status: 'delivered' }));
  assert.equal(doneStep.nextStatus, null);
  assert.equal(doneStep.destinationType, 'done');
});

test('buildDriverMapsUrl switches between pickup and dropoff coordinates', () => {
  const toStore = buildDriverMapsUrl(makeOrder({ status: 'driver_assigned' }));
  assert.ok(toStore.includes('15.331,44.205'));

  const toCustomer = buildDriverMapsUrl(makeOrder({ status: 'in_transit' }));
  assert.ok(toCustomer.includes('15.318,44.191'));
});

test('prioritizeDriverRoadNotifications puts unread urgent driver alerts first', () => {
  const list: RealtimeNotification[] = [
    {
      id: 'n1',
      title: 'عرض متجر',
      body: 'تخفيضات اليوم',
      kind: 'offer:created',
      section: 'storefront',
      read: true,
      createdAt: '2027-01-01T12:00:00.000Z',
    },
    {
      id: 'n2',
      title: 'تحديث نظام',
      body: 'معلومة عامة',
      kind: 'system',
      read: false,
      priority: 'normal',
      createdAt: '2027-01-01T11:00:00.000Z',
    },
    {
      id: 'n3',
      title: 'طلب توصيل عاجل',
      body: 'طلب جديد جاهز للاستلام',
      kind: 'transport:dispatched',
      section: 'driver',
      priority: 'urgent',
      read: false,
      createdAt: '2027-01-01T10:30:00.000Z',
    },
  ];

  const sorted = prioritizeDriverRoadNotifications(list);
  assert.equal(sorted[0].id, 'n3');
  assert.equal(sorted[1].id, 'n2');
  assert.equal(sorted[2].id, 'n1');

  const unreadOnly = prioritizeDriverRoadNotifications(list, { onlyUnread: true });
  assert.equal(unreadOnly.length, 2);
});

test('buildDriverOrderVoiceBriefing & buildDriverAlertsVoiceSummary produce clean Arabic briefings', () => {
  const orderText = buildDriverOrderVoiceBriefing(makeOrder({ status: 'in_transit' }));
  assert.ok(orderText.includes('WAS-2027-01'));
  assert.ok(orderText.includes('أحمد العولقي'));
  assert.ok(orderText.includes('نقدي'));

  const alertsText = buildDriverAlertsVoiceSummary([
    {
      id: 'n1',
      title: 'وصلت رسالة من العميل',
      body: 'أنا أمام البوابة الشرقية',
      kind: 'chat:message',
      section: 'tracking',
      priority: 'high',
      read: false,
      createdAt: '2027-01-01T12:05:00.000Z',
    },
  ]);
  assert.ok(alertsText.includes('لديك 1 تنبيه غير مقروء'));
  assert.ok(alertsText.includes('وصلت رسالة من العميل'));
});

test('findNearbyOrdersForDriver & direct proximity sort nearest-first and flag radius matches', () => {
  const driverPos = { lat: 15.332, lng: 44.206 }; // ~0.15 km from ord-near, >300 km from Aden
  const nearOrder = makeOrder({
    id: 'ord-near',
    storeName: 'متجر قريب',
    coordinates: {
      pickupLat: 15.331,
      pickupLng: 44.205,
      dropoffLat: 15.325,
      dropoffLng: 44.201,
      driverProgress: 0,
    },
  });
  const farOrder = makeOrder({
    id: 'ord-far',
    storeName: 'متجر عدن البعيد',
    pickupGovernorate: 'عدن',
    coordinates: {
      pickupLat: 12.7855,
      pickupLng: 45.0187,
      dropoffLat: 12.79,
      dropoffLng: 45.02,
      driverProgress: 0,
    },
  });

  const matched = findNearbyOrdersForDriver([farOrder, nearOrder], driverPos, 5);
  assert.equal(matched[0].order.id, 'ord-near');
  assert.equal(matched[0].withinRadius, true);
  assert.equal(matched[0].isExactGps, true);
  assert.equal(matched[1].order.id, 'ord-far');
  assert.equal(matched[1].withinRadius, false);

  const directReq: DirectTransportRequest = {
    id: 'dir-1',
    trackingCode: 'TRN-01',
    customerId: 'cust-1',
    customerName: 'سالم',
    customerPhone: '777000111',
    recipientName: 'محمد',
    recipientPhone: '777000222',
    pickupGovernorate: 'صنعاء',
    pickupDistrict: 'السبعين',
    pickupAddress: 'جولة المصباحي',
    pickupLat: 15.334,
    pickupLng: 44.208,
    dropoffGovernorate: 'صنعاء',
    dropoffDistrict: 'التحرير',
    dropoffAddress: 'التحرير',
    scope: 'inter_district',
    vehicleType: 'sedan',
    cargoTitle: 'طرد سريع',
    cargoDescription: 'وثائق',
    pricingMode: 'instant',
    estimatedTariff: 1500,
    customerBudget: 1500,
    paymentMethod: 'cod',
    status: 'open',
    createdAt: '2027-01-01T10:00:00.000Z',
    updatedAt: '2027-01-01T10:00:00.000Z',
  };

  const nearbyDirect = findNearbyDirectRequestsForDriver([directReq], driverPos, 5);
  assert.equal(nearbyDirect[0].withinRadius, true);

  const voiceAlert = buildNearbyOrdersVoiceAlert({
    nearbyOrders: matched,
    nearbyDirectRequests: nearbyDirect,
    radiusKm: 5,
  });
  assert.ok(voiceAlert.includes('متجر قريب'));
  assert.ok(voiceAlert.includes('طرد سريع'));
});

test('evaluateDeliveryTimer calculates elapsed clock, hurry warning, and overdue urgency alerts', () => {
  assert.equal(formatDurationClock(125), '02:05');
  assert.equal(formatDurationClock(3665), '1:01:05');

  const baseMs = new Date('2027-01-01T12:00:00.000Z').getTime();
  const order = makeOrder({
    status: 'in_transit',
    custodyTransferredAt: '2027-01-01T12:00:00.000Z',
    updatedAt: '2027-01-01T12:00:00.000Z',
  });

  // 10 min elapsed out of 35 min -> on_track
  const onTrack = evaluateDeliveryTimer(order, baseMs + 10 * 60 * 1000);
  assert.equal(onTrack.urgencyLevel, 'on_track');
  assert.equal(onTrack.elapsedClock, '10:00');
  assert.equal(onTrack.remainingClock, '25:00');

  // 28 min elapsed out of 35 min (80% >= 70%) -> hurry
  const hurry = evaluateDeliveryTimer(order, baseMs + 28 * 60 * 1000);
  assert.equal(hurry.urgencyLevel, 'hurry');
  assert.ok(hurry.speedAlertHeadlineAr.includes('7'));
  assert.ok(hurry.speedAlertVoiceAr.includes('تذكير بالوقت'));

  // 40 min elapsed out of 35 min -> overdue
  const overdue = evaluateDeliveryTimer(order, baseMs + 40 * 60 * 1000);
  assert.equal(overdue.urgencyLevel, 'overdue');
  assert.equal(overdue.overdueSeconds, 5 * 60);
  assert.ok(overdue.speedAlertVoiceAr.includes('تنبيه سرعة عاجل'));
});
