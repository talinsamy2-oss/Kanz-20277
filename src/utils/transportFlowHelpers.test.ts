import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRANSPORT_CLASSES,
  buildDefaultTransportTitle,
  countOpenRequestsByFilter,
  getVehicle3DAssetKey,
  resolveClassFromVehicle,
  sortTransportBidsBestFirst,
  swapTransportRouteFields,
  validateTransportFormClient,
} from './transportFlowHelpers.ts';
import type {
  DirectTransportRequest,
  TransportDriverBid,
  TransportVehicleType,
} from '../types/platform.ts';

test('TRANSPORT_CLASSES covers all 4 distinct classes with valid default vehicles', () => {
  assert.equal(TRANSPORT_CLASSES.length, 4);
  const ids = new Set(TRANSPORT_CLASSES.map((c) => c.id));
  assert.equal(ids.size, 4);
  for (const cls of TRANSPORT_CLASSES) {
    assert.ok(cls.vehicles.includes(cls.defaultVehicle));
  }
  assert.equal(resolveClassFromVehicle('suv', 'passenger'), 'passenger');
  assert.equal(resolveClassFromVehicle('pickup', 'cargo'), 'heavy');
  assert.equal(resolveClassFromVehicle('truck', 'cargo'), 'heavy');
  assert.equal(resolveClassFromVehicle('motorcycle', 'cargo'), 'express');
  assert.equal(resolveClassFromVehicle('van', 'cargo'), 'delivery');
});

test('getVehicle3DAssetKey assigns a unique expressive visual to every vehicle type', () => {
  const allVehicles: TransportVehicleType[] = [
    'motorcycle',
    'sedan',
    'taxi',
    'suv',
    'van',
    'bus',
    'luxury',
    'pickup',
    'truck',
  ];
  const resolved = allVehicles.map((v) => getVehicle3DAssetKey(v));
  assert.equal(new Set(resolved).size, allVehicles.length);
  assert.equal(getVehicle3DAssetKey('taxi'), 'vehicleTaxi');
  assert.equal(getVehicle3DAssetKey('bus'), 'vehicleBus');
  assert.equal(getVehicle3DAssetKey('pickup'), 'vehiclePickup');
  assert.equal(getVehicle3DAssetKey('truck'), 'vehicleTruck');
});

test('swapTransportRouteFields exchanges pickup and dropoff completely including GPS coords', () => {
  const swapped = swapTransportRouteFields({
    pickupGovernorate: 'صنعاء',
    pickupDistrict: 'السبعين',
    pickupAddress: 'شارع حدة',
    pickupCoords: { lat: 15.33, lng: 44.2 },
    dropoffGovernorate: 'عدن',
    dropoffDistrict: 'كريتر',
    dropoffAddress: 'المعلا الرئيسي',
    dropoffCoords: { lat: 12.78, lng: 45.03 },
  });
  assert.equal(swapped.pickupGovernorate, 'عدن');
  assert.equal(swapped.pickupDistrict, 'كريتر');
  assert.equal(swapped.pickupAddress, 'المعلا الرئيسي');
  assert.deepEqual(swapped.pickupCoords, { lat: 12.78, lng: 45.03 });
  assert.equal(swapped.dropoffGovernorate, 'صنعاء');
  assert.equal(swapped.dropoffCoords?.lat, 15.33);
});

test('sortTransportBidsBestFirst orders by lowest bidAmount then shortest etaMinutes', () => {
  const bids = [
    { id: 'b1', bidAmount: 5000, etaMinutes: 20 } as TransportDriverBid,
    { id: 'b2', bidAmount: 4200, etaMinutes: 35 } as TransportDriverBid,
    { id: 'b3', bidAmount: 4200, etaMinutes: 15 } as TransportDriverBid,
  ];
  assert.deepEqual(
    sortTransportBidsBestFirst(bids).map((b) => b.id),
    ['b3', 'b2', 'b1']
  );
});

test('validateTransportFormClient honors wallet balance, requiresReference, and Yemeni phone rules', () => {
  const base = {
    pickupAddress: 'شارع حدة جولة المصباحي',
    dropoffAddress: 'شارع تعز جولة 45',
    transportType: 'cargo' as const,
    isSelfPassenger: false,
    recipientName: 'أحمد صالح',
    recipientPhone: '771234567',
    cargoTitle: 'كراتين بضاعة',
    pricingMode: 'instant' as const,
    effectiveBudget: 2500,
    paymentMethod: 'cod' as const,
    payFromWallet: false,
    walletBalance: 1000,
    requiresReference: true,
    paymentReference: '',
  };

  assert.equal(validateTransportFormClient(base).ok, true);

  // Invalid phone
  assert.equal(
    validateTransportFormClient({ ...base, recipientPhone: '12345' }).ok,
    false
  );

  // Wallet insufficient
  assert.equal(
    validateTransportFormClient({
      ...base,
      paymentMethod: 'jaib',
      payFromWallet: true,
      walletBalance: 1000,
      effectiveBudget: 2500,
    }).ok,
    false
  );

  // External transfer requiresReference === false allowed without reference
  assert.equal(
    validateTransportFormClient({
      ...base,
      paymentMethod: 'jaib',
      payFromWallet: false,
      requiresReference: false,
      paymentReference: '',
    }).ok,
    true
  );

  // External transfer requiresReference === true rejects empty reference
  assert.equal(
    validateTransportFormClient({
      ...base,
      paymentMethod: 'jaib',
      payFromWallet: false,
      requiresReference: true,
      paymentReference: '',
    }).ok,
    false
  );
});

test('buildDefaultTransportTitle and countOpenRequestsByFilter produce clean outputs', () => {
  assert.match(buildDefaultTransportTitle('passenger', 1, 'sedan'), /1 راكب/);
  assert.match(buildDefaultTransportTitle('cargo', 1, 'truck'), /أثاث|بضائع/);

  const counts = countOpenRequestsByFilter([
    { status: 'open' } as DirectTransportRequest,
    { status: 'in_transit' } as DirectTransportRequest,
    { status: 'delivered' } as DirectTransportRequest,
    { status: 'cancelled' } as DirectTransportRequest,
  ]);
  assert.deepEqual(counts, { all: 4, open: 1, active: 1, done: 2 });
});
