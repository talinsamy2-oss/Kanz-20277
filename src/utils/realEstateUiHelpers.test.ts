import test from 'node:test';
import assert from 'node:assert/strict';
import type { RealEstateAd, YemenGovernorate } from '../types/platform';
import {
  getRealEstateCategoryCounts,
  getRealEstateGovernorateCounts,
  getRealEstateListingTypeCounts,
  getRealEstateShortCode,
  matchesRealEstateSearch,
} from './realEstateUiHelpers';

const govs: YemenGovernorate[] = [
  { id: 'g1', name: 'صنعاء', code: 'SA', districts: ['حدة'], active: true, baseDeliveryFee: 1000 },
  { id: 'g2', name: 'عدن', code: 'AD', districts: ['المنصورة'], active: true, baseDeliveryFee: 1000 },
  { id: 'g3', name: 'تعز', code: 'TZ', districts: ['المظفر'], active: false, baseDeliveryFee: 1000 },
];

const makeAd = (overrides: Partial<RealEstateAd>): RealEstateAd => ({
  id: 're-1001',
  trackingCode: 'RE-4821',
  publisherId: 'u1',
  publisherName: 'أحمد اليماني',
  publisherPhone: '777123456',
  title: 'شقة سوبر ديلوكس في حدة',
  description: '4 غرف مع منظومة طاقة شمسية',
  category: 'apartment',
  listingType: 'rent_monthly',
  price: 150000,
  currency: 'YER',
  amenities: ['طاقة شمسية'],
  governorate: 'صنعاء',
  district: 'حدة',
  address: 'شارع حدة العام',
  images: [],
  listingFee: 0,
  feeWalletProvider: 'jaib',
  feePaymentReference: 'FREE-FIRST-AD',
  durationDays: 30,
  status: 'active',
  expiresAt: '2027-01-01T00:00:00.000Z',
  renewedCount: 0,
  viewsCount: 12,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...overrides,
});

test('getRealEstateShortCode formats tracking code or falls back to id', () => {
  assert.equal(getRealEstateShortCode({ id: 're-99', trackingCode: 'RE-4821' }), '#RE-4821');
  assert.equal(getRealEstateShortCode({ id: 're-123456', trackingCode: '' }), '#RE-3456');
});

test('category, listingType, and governorate counters exclude expired/inactive ads', () => {
  const now = Date.parse('2026-12-10T00:00:00.000Z');
  const ads = [
    makeAd({ id: 'a1', category: 'apartment', listingType: 'rent_monthly', governorate: 'صنعاء' }),
    makeAd({ id: 'a2', category: 'villa', listingType: 'sale', governorate: 'عدن' }),
    makeAd({
      id: 'a3',
      category: 'villa',
      listingType: 'sale',
      governorate: 'عدن',
      expiresAt: '2026-12-05T00:00:00.000Z', // expired
    }),
    makeAd({
      id: 'a4',
      category: 'land',
      listingType: 'sale',
      governorate: 'صنعاء',
      status: 'pending_payment_approval',
    }),
  ];

  const catCounts = getRealEstateCategoryCounts(ads, now);
  assert.equal(catCounts.apartment, 1);
  assert.equal(catCounts.villa, 1);
  assert.equal(catCounts.land, 0);

  const typeCounts = getRealEstateListingTypeCounts(ads, now);
  assert.equal(typeCounts.rent_monthly, 1);
  assert.equal(typeCounts.sale, 1);

  const govCounts = getRealEstateGovernorateCounts(ads, govs, now);
  assert.equal(govCounts.length, 2); // inactive تعز excluded
  assert.equal(govCounts[0].count, 1);
});

test('matchesRealEstateSearch matches short code, amenities, and address', () => {
  const ad = makeAd({});
  assert.equal(matchesRealEstateSearch(ad, '#RE-4821'), true);
  assert.equal(matchesRealEstateSearch(ad, 'طاقة شمسية'), true);
  assert.equal(matchesRealEstateSearch(ad, 'شارع حدة'), true);
  assert.equal(matchesRealEstateSearch(ad, 'مزرعة'), false);
});
