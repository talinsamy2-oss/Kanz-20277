import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMultiStoreCart,
  prepareShipmentOrderPayloads,
  type MultiStoreCartEntry,
} from './multiStoreCartEngine';
import type {
  StoreVendor,
  YemenGovernorate,
  CommissionConfig,
  ProductItem,
} from '../types/platform';

const mockConfig: CommissionConfig = {
  merchantCommissionPercent: 10,
  craftsmanCommissionPercent: 8,
  driverDeliveryCommissionPercent: 15,
  interGovernorateSurcharge: 2500,
  interDistrictSurcharge: 300,
  requireWhatsappOtp: true,
  escrowAutoHold: true,
  supportWhatsappNumber: '967770338281',
  platformJaibAccount: '770338281',
  platformOneCashAccount: '770338281',
  currencyConfig: {
    baseCurrency: 'YER',
    defaultDisplayCurrency: 'YER',
    enabledCurrencies: ['YER', 'SAR', 'USD'],
    ratesToBaseYer: {
      YER: 1,
      SAR: 142,
      USD: 535,
      AED: 145,
    },
    updatedAt: '2026-01-01',
  },
};

const mockGovernorates: YemenGovernorate[] = [
  {
    id: 'gov-sanaa',
    name: 'صنعاء',
    code: 'SAN',
    baseDeliveryFee: 1200,
    districts: ['السبعين', 'الوحدة', 'التحرير'],
    active: true,
  },
  {
    id: 'gov-aden',
    name: 'عدن',
    code: 'ADE',
    baseDeliveryFee: 1500,
    districts: ['المنصورة', 'كريتر', 'الشيخ عثمان'],
    active: true,
  },
  {
    id: 'gov-taiz',
    name: 'تعز',
    code: 'TAI',
    baseDeliveryFee: 1400,
    districts: ['المظفر', 'القاهرة', 'صالة'],
    active: true,
  },
];

const mockStoreSanaa: StoreVendor = {
  id: 'store-sanaa-1',
  name: 'متجر عقيق صنعاء',
  ownerId: 'owner-1',
  governorate: 'صنعاء',
  district: 'السبعين',
  address: 'شارع حدة',
  vendorType: 'store',
  isOpen: true,
  rating: 4.8,
  category: 'fashion',
  description: 'متجر عقيق وفضة صنعاني',
  image: '/img/sanaa.jpg',
  deliveryMinutes: 30,
  verified: true,
};

const mockStoreAden: StoreVendor = {
  id: 'store-aden-1',
  name: 'بهارات ولوازم عدن',
  ownerId: 'owner-2',
  governorate: 'عدن',
  district: 'المنصورة',
  address: 'الشارع الرئيسي',
  vendorType: 'store',
  isOpen: true,
  rating: 4.9,
  category: 'spices',
  description: 'متجر بهارات وبخور عدني',
  image: '/img/aden.jpg',
  deliveryMinutes: 45,
  verified: true,
};

const mockProductSanaa: ProductItem = {
  id: 'prod-sanaa-1',
  storeId: 'store-sanaa-1',
  title: 'خاتم فضة يماني مع عقيق كبدي',
  price: 18000,
  inStock: true,
  category: 'crafts',
  description: 'خاتم فضة أصلي عيار 925',
  unitLabel: 'قطعة',
  image: '/img/ring.jpg',
};

const mockProductAden: ProductItem = {
  id: 'prod-aden-1',
  storeId: 'store-aden-1',
  title: 'بخور وبكج عطور عدنية فاخرة',
  price: 9500,
  inStock: true,
  category: 'perfumes',
  description: 'بخور دوسري وعدني فاخر',
  unitLabel: 'علبة',
  image: '/img/bakhoor.jpg',
};

test('Multi-store cart from different governorates calculates separate delivery fees and total', () => {
  const cart: MultiStoreCartEntry[] = [
    {
      product: mockProductSanaa,
      qty: 1,
      effectiveUnitPrice: 18000,
    },
    {
      product: mockProductAden,
      qty: 2,
      effectiveUnitPrice: 9500,
    },
  ];

  const result = computeMultiStoreCart({
    cart,
    stores: [mockStoreSanaa, mockStoreAden],
    governorates: mockGovernorates,
    config: mockConfig,
    dropoffGov: 'صنعاء',
    dropoffDistrict: 'الوحدة',
    fulfillmentMode: 'delivery',
  });

  // Verify multi-store and multi-governorate detection
  assert.equal(result.isMultiStore, true, 'Should detect multiple stores');
  assert.equal(result.isMultiGov, true, 'Should detect multiple governorates');
  assert.equal(result.shipments.length, 2, 'Should create 2 distinct shipments');

  // Shipment 1: Sana'a (السبعين) -> Sana'a (الوحدة)
  const sanaaShipment = result.shipments.find((s) => s.storeId === 'store-sanaa-1');
  assert.ok(sanaaShipment, 'Sanaa shipment exists');
  assert.equal(sanaaShipment.isInterGov, false);
  assert.equal(sanaaShipment.isInterDistrict, true);
  // Base 1200 + Inter-district 300 = 1500
  assert.equal(sanaaShipment.deliveryFee, 1500);
  assert.equal(sanaaShipment.rawSubtotal, 18000);

  // Shipment 2: Aden (المنصورة) -> Sana'a (الوحدة)
  const adenShipment = result.shipments.find((s) => s.storeId === 'store-aden-1');
  assert.ok(adenShipment, 'Aden shipment exists');
  assert.equal(adenShipment.isInterGov, true);
  // Aden Base 1500 + Inter-gov surcharge 2500 = 4000
  assert.equal(adenShipment.deliveryFee, 4000);
  assert.equal(adenShipment.rawSubtotal, 19000);

  // Total delivery fee is the sum of both: 1500 + 4000 = 5500
  assert.equal(result.totalDeliveryFee, 5500);
  // Total subtotal = 18000 + 19000 = 37000
  assert.equal(result.totalSubtotal, 37000);
  // Total payable = 37000 + 5500 = 42500
  assert.equal(result.totalCustomerPayable, 42500);

  // Breakdown summary contains 2 items with detailed driver assignment notes
  assert.equal(result.deliveryBreakdownSummary.length, 2);
  assert.match(result.multiShipmentNoticeAr, /سائق توصيل مستقل/);
});

test('Pickup mode sets delivery fees to 0 for all stores in multi-store cart', () => {
  const cart: MultiStoreCartEntry[] = [
    { product: mockProductSanaa, qty: 1, effectiveUnitPrice: 18000 },
    { product: mockProductAden, qty: 1, effectiveUnitPrice: 9500 },
  ];

  const result = computeMultiStoreCart({
    cart,
    stores: [mockStoreSanaa, mockStoreAden],
    governorates: mockGovernorates,
    config: mockConfig,
    dropoffGov: 'صنعاء',
    dropoffDistrict: 'السبعين',
    fulfillmentMode: 'pickup',
  });

  assert.equal(result.totalDeliveryFee, 0);
  assert.equal(result.shipments[0].deliveryFee, 0);
  assert.equal(result.shipments[1].deliveryFee, 0);
  assert.equal(result.totalCustomerPayable, 27500);
});

test('prepareShipmentOrderPayloads splits items into valid single-store order payloads', () => {
  const cart: MultiStoreCartEntry[] = [
    { product: mockProductSanaa, qty: 1, effectiveUnitPrice: 18000 },
    { product: mockProductAden, qty: 2, effectiveUnitPrice: 9500 },
  ];

  const calculation = computeMultiStoreCart({
    cart,
    stores: [mockStoreSanaa, mockStoreAden],
    governorates: mockGovernorates,
    config: mockConfig,
    dropoffGov: 'صنعاء',
    dropoffDistrict: 'الوحدة',
    fulfillmentMode: 'delivery',
  });

  const payloads = prepareShipmentOrderPayloads({
    calculation,
    customerName: 'محمد حميد الدين',
    customerPhone: '777000111',
    dropoffAddress: 'شارع حدة أمام مركز الكميم',
    dropoffLat: 15.345,
    dropoffLng: 44.205,
    fulfillmentMode: 'delivery',
    paymentMethod: 'jaib',
    payFromWallet: true,
  });

  assert.equal(payloads.length, 2);

  // Payload 1 for Sana'a store
  const p1 = payloads.find((p) => p.storeId === 'store-sanaa-1');
  assert.ok(p1);
  assert.equal(p1.items.length, 1);
  assert.equal(p1.items[0].productId, 'prod-sanaa-1');
  assert.equal(p1.pickupGovernorate, 'صنعاء');
  assert.equal(p1.shipmentDeliveryFee, 1500);

  // Payload 2 for Aden store
  const p2 = payloads.find((p) => p.storeId === 'store-aden-1');
  assert.ok(p2);
  assert.equal(p2.items.length, 1);
  assert.equal(p2.items[0].productId, 'prod-aden-1');
  assert.equal(p2.pickupGovernorate, 'عدن');
  assert.equal(p2.shipmentDeliveryFee, 4000);
});

test('prepareShipmentOrderPayloads derives unique shipment payment references for external transfers', () => {
  const cart: MultiStoreCartEntry[] = [
    { product: mockProductSanaa, qty: 1, effectiveUnitPrice: 18000 },
    { product: mockProductAden, qty: 1, effectiveUnitPrice: 9500 },
  ];

  const calculation = computeMultiStoreCart({
    cart,
    stores: [mockStoreSanaa, mockStoreAden],
    governorates: mockGovernorates,
    config: mockConfig,
    dropoffGov: 'صنعاء',
    dropoffDistrict: 'الوحدة',
    fulfillmentMode: 'delivery',
  });

  const payloads = prepareShipmentOrderPayloads({
    calculation,
    customerName: 'محمد حميد الدين',
    customerPhone: '777000111',
    dropoffAddress: 'شارع حدة أمام مركز الكميم',
    fulfillmentMode: 'delivery',
    paymentMethod: 'jaib',
    paymentReference: 'JB-992140',
    payFromWallet: false,
  });

  assert.equal(payloads.length, 2);
  assert.equal(payloads[0].paymentReference, 'JB-992140-S1');
  assert.equal(payloads[1].paymentReference, 'JB-992140-S2');
  assert.equal(payloads[0].dropoffGovernorate, 'صنعاء');
  assert.equal(payloads[1].dropoffGovernorate, 'صنعاء');
  assert.equal(payloads[0].dropoffDistrict, 'الوحدة');
  assert.equal(payloads[1].dropoffDistrict, 'الوحدة');
});
