import test from 'node:test';
import assert from 'node:assert/strict';
import type { HarajListing, HarajMessage, YemenGovernorate } from '../types/platform';
import {
  formatHarajPrice,
  formatRelativeTimeAr,
  getHarajCategoryCounts,
  getHarajGovernorateCounts,
  getHarajMessageCounts,
  getHarajShortCode,
  getSellerInitials,
  isListingFresh,
  matchesHarajSearch,
  toggleFavoriteId,
} from './harajUiHelpers';

function makeListing(overrides: Partial<HarajListing>): HarajListing {
  return {
    id: 'hrj-1001',
    sellerId: 'usr-1',
    sellerName: 'أحمد اليماني',
    sellerPhone: '771234567',
    sellerRating: 4.8,
    title: 'تويوتا هايلكس 2019 نظيف',
    description: 'سيارة بحالة ممتازة ومفحوصة بالكامل في صنعاء',
    category: 'cars',
    condition: 'used_like_new',
    price: 535000,
    negotiable: true,
    governorate: 'أمانة العاصمة',
    district: 'السبعين',
    images: ['asset://haraj_sedan_car'],
    suggestedVehicle: 'pickup',
    status: 'active',
    viewsCount: 25,
    reportsCount: 0,
    createdAt: '2026-12-25T10:00:00.000Z',
    updatedAt: '2026-12-25T10:00:00.000Z',
    ...overrides,
  };
}

test('getHarajShortCode produces compact searchable codes', () => {
  assert.equal(getHarajShortCode('hrj-1001'), '#1001');
  assert.equal(getHarajShortCode('hrj-custom-89'), '#89');
  assert.equal(getHarajShortCode(''), '#0');
});

test('formatRelativeTimeAr renders natural Arabic intervals', () => {
  const now = Date.parse('2026-12-25T12:00:00.000Z');
  assert.equal(formatRelativeTimeAr('2026-12-25T11:59:45.000Z', now), 'الآن');
  assert.equal(formatRelativeTimeAr('2026-12-25T11:59:00.000Z', now), 'منذ دقيقة');
  assert.equal(formatRelativeTimeAr('2026-12-25T11:54:00.000Z', now), 'منذ 6 دقائق');
  assert.equal(formatRelativeTimeAr('2026-12-25T10:00:00.000Z', now), 'منذ ساعتين');
  assert.equal(formatRelativeTimeAr('2026-12-22T12:00:00.000Z', now), 'منذ 3 أيام');
  assert.equal(isListingFresh('2026-12-25T10:00:00.000Z', now), true);
  assert.equal(isListingFresh('2026-12-20T10:00:00.000Z', now), false);
});

test('getSellerInitials handles single and multi-word Arabic names', () => {
  assert.equal(getSellerInitials('أحمد اليماني'), 'أا');
  assert.equal(getSellerInitials('محمد'), 'م');
  assert.equal(getSellerInitials(''), 'ب');
});

test('category, governorate, and message counters aggregate active listings accurately', () => {
  const govs: YemenGovernorate[] = [
    { id: 'sanaa', code: 'SA', name: 'أمانة العاصمة', baseDeliveryFee: 1000, active: true, districts: ['السبعين'] },
    { id: 'aden', code: 'AD', name: 'عدن', baseDeliveryFee: 1200, active: true, districts: ['كريتر'] },
    { id: 'taiz', code: 'TZ', name: 'تعز', baseDeliveryFee: 1300, active: true, districts: ['المظفر'] },
  ];
  const listings = [
    makeListing({ id: 'hrj-1', category: 'cars', governorate: 'أمانة العاصمة', status: 'active' }),
    makeListing({ id: 'hrj-2', category: 'cars', governorate: 'عدن', status: 'reserved' }),
    makeListing({ id: 'hrj-3', category: 'furniture', governorate: 'عدن', status: 'active' }),
    makeListing({ id: 'hrj-4', category: 'electronics', governorate: 'تعز', status: 'sold' }),
    makeListing({ id: 'hrj-5', category: 'cars', governorate: 'تعز', status: 'suspended', sellerId: 'other' }),
  ];

  const catCounts = getHarajCategoryCounts(listings, 'usr-1');
  assert.equal(catCounts.cars, 2);
  assert.equal(catCounts.furniture, 1);
  assert.equal(catCounts.electronics, 0);

  const govCounts = getHarajGovernorateCounts(listings, govs, 'usr-1');
  assert.equal(govCounts[0].name, 'عدن');
  assert.equal(govCounts[0].count, 2);
  assert.equal(govCounts[1].name, 'أمانة العاصمة');
  assert.equal(govCounts[1].count, 1);
  assert.equal(govCounts[2].name, 'تعز');
  assert.equal(govCounts[2].count, 0);

  const messages: HarajMessage[] = [
    { id: 'm1', listingId: 'hrj-1', senderId: 'u2', senderName: 'سالم', senderRole: 'customer', text: 'كم السعر', createdAt: '' },
    { id: 'm2', listingId: 'hrj-1', senderId: 'u1', senderName: 'أحمد', senderRole: 'customer', text: 'نهائي', createdAt: '' },
    { id: 'm3', listingId: 'hrj-3', senderId: 'u3', senderName: 'خالد', senderRole: 'customer', text: 'موجود؟', createdAt: '' },
  ];
  const msgCounts = getHarajMessageCounts(messages);
  assert.equal(msgCounts['hrj-1'], 2);
  assert.equal(msgCounts['hrj-3'], 1);
});

test('matchesHarajSearch supports listing short codes and Arabic text', () => {
  const item = makeListing({ id: 'hrj-89', title: 'طقم كنب صالة', governorate: 'عدن' });
  assert.equal(matchesHarajSearch(item, '#89'), true);
  assert.equal(matchesHarajSearch(item, '89'), true);
  assert.equal(matchesHarajSearch(item, 'كنب'), true);
  assert.equal(matchesHarajSearch(item, 'عدن'), true);
  assert.equal(matchesHarajSearch(item, 'هايلكس'), false);
});

test('toggleFavoriteId and formatHarajPrice work deterministically', () => {
  assert.deepEqual(toggleFavoriteId([], 'hrj-1'), ['hrj-1']);
  assert.deepEqual(toggleFavoriteId(['hrj-1', 'hrj-2'], 'hrj-1'), ['hrj-2']);

  const yer = formatHarajPrice(142000, 'YER');
  assert.match(yer.primary, /142/);
  assert.equal(yer.secondary, undefined);

  const sar = formatHarajPrice(142000, 'SAR', { ratesToBaseYer: { YER: 1, SAR: 142, USD: 535, AED: 145 } });
  assert.match(sar.primary, /1,000|1000/);
  assert.ok(sar.secondary);
});
