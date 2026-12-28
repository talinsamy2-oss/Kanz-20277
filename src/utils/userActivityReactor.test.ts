import test from 'node:test';
import assert from 'node:assert/strict';
import type { PlatformOrder, PlatformUser, StoreVendor } from '../types/platform';
import {
  buildDeepScrollNudge,
  buildIdleHelpNudge,
  detectApprovalDeltaAlert,
  detectOrderDeltaAlert,
  reactToClickedActionLabel,
  reactToFilterChange,
  reactToSearchInput,
  shouldTriggerCooldown,
} from './userActivityReactor';

function makeUser(overrides: Partial<PlatformUser>): PlatformUser {
  return {
    id: 'u1',
    name: 'سالم أحمد',
    phone: '777000222',
    role: 'customer',
    accountStatus: 'active',
    governorate: 'أمانة العاصمة',
    district: 'السبعين',
    createdAt: new Date().toISOString(),
    ...overrides,
  } as PlatformUser;
}

function makeOrder(overrides: Partial<PlatformOrder>): PlatformOrder {
  return {
    id: 'o1',
    trackingCode: 'TRK-500',
    customerId: 'c1',
    storeId: 's1',
    status: 'pending_review',
    dropoffGovernorate: 'عدن',
    dropoffDistrict: 'كريتر',
    dropoffAddress: 'الشارع العام',
    items: [],
    createdAt: new Date().toISOString(),
    ...overrides,
  } as PlatformOrder;
}

const store = { id: 's1', ownerId: 'm1', name: 'بن اليمن' } as StoreVendor;

test('shouldTriggerCooldown enforces cooldown window cleanly', () => {
  const map = new Map<string, number>();
  assert.equal(shouldTriggerCooldown(map, 'a', 1000, 5000), true);
  assert.equal(shouldTriggerCooldown(map, 'a', 3000, 5000), false);
  assert.equal(shouldTriggerCooldown(map, 'a', 6500, 5000), true);
});

test('detectOrderDeltaAlert alerts driver on new ready delivery order', () => {
  const driver = makeUser({ id: 'd1', role: 'driver' });
  const prev = [makeOrder({ id: 'o-old', status: 'delivered' })];
  const next = [...prev, makeOrder({ id: 'o-new', status: 'awaiting_driver' })];
  const alert = detectOrderDeltaAlert(prev, next, driver, [store]);
  assert.ok(alert);
  assert.match(alert.textAr, /عدن/);
});

test('detectOrderDeltaAlert alerts customer on status change', () => {
  const cust = makeUser({ id: 'c1', role: 'customer' });
  const prev = [makeOrder({ id: 'o1', customerId: 'c1', status: 'merchant_confirmed' })];
  const next = [makeOrder({ id: 'o1', customerId: 'c1', status: 'in_transit' })];
  const alert = detectOrderDeltaAlert(prev, next, cust, [store]);
  assert.ok(alert);
  assert.match(alert.textAr, /الطريق/);
});

test('detectApprovalDeltaAlert alerts admin when pending approvals increase', () => {
  const admin = makeUser({ id: 'a1', role: 'admin' });
  assert.equal(detectApprovalDeltaAlert(2, 2, admin), null);
  const alert = detectApprovalDeltaAlert(2, 3, admin);
  assert.ok(alert);
  assert.match(alert.textAr, /3/);
});

test('reactToClickedActionLabel and search/scroll/idle helpers return concise Arabic voice cues', () => {
  const addCart = reactToClickedActionLabel('أضف للسلة', 'storefront');
  assert.ok(addCart);
  assert.match(addCart.textAr, /للسلة|السلة/);
  assert.equal(reactToClickedActionLabel('إغلاق', 'storefront'), null);

  const search = reactToSearchInput('قهوة', 'storefront');
  assert.ok(search);
  assert.match(search.textAr, /قهوة/);

  const scroll = buildDeepScrollNudge('haraj');
  assert.match(scroll.textAr, /الحراج/);

  const idle = buildIdleHelpNudge('driver', makeUser({ name: 'رامي حسن', role: 'driver' }));
  assert.match(idle.textAr, /رامي/);
});

test('reactToFilterChange and expanded marketing clicks respond immediately', () => {
  const gov = reactToFilterChange('governorate', 'عدن', 'storefront');
  assert.ok(gov);
  assert.equal(gov.direct, true);
  assert.match(gov.textAr, /عدن/);

  const sort = reactToFilterChange('sort', 'الأقل سعراً', 'storefront');
  assert.ok(sort);
  assert.match(sort.textAr, /الأقل سعراً/);

  const offers = reactToClickedActionLabel('عروض الفلاش', 'storefront');
  assert.ok(offers);
  assert.equal(offers.direct, true);

  const coupon = reactToClickedActionLabel('KANZ10', 'storefront');
  assert.ok(coupon);
  assert.match(coupon.textAr, /الخصم/);
});
