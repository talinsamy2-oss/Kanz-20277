import test from 'node:test';
import assert from 'node:assert/strict';
import type { PlatformOrder, PlatformUser, StoreVendor } from '../types/platform';
import {
  buildLiveGreetingContext,
  getAuthorizedTasksForSection,
  matchVoiceTaskCommand,
  parseDirectSearchIntent,
} from './liveCharacterActions';

function makeUser(overrides: Partial<PlatformUser>): PlatformUser {
  return {
    id: 'u1',
    name: 'أحمد علي',
    phone: '777000111',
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
    id: 'ord-1',
    trackingCode: 'TRK-1001',
    customerId: 'u1',
    storeId: 's1',
    status: 'awaiting_driver',
    items: [],
    dropoffGovernorate: 'أمانة العاصمة',
    dropoffDistrict: 'السبعين',
    dropoffAddress: 'شارع حدة',
    createdAt: new Date().toISOString(),
    ...overrides,
  } as PlatformOrder;
}

const sampleStore = {
  id: 's1',
  ownerId: 'm1',
  name: 'متجر الخير',
  governorate: 'أمانة العاصمة',
} as StoreVendor;

test('parseDirectSearchIntent extracts Arabic and English search queries', () => {
  assert.equal(parseDirectSearchIntent('ابحث عن عسل سدر'), 'عسل سدر');
  assert.equal(parseDirectSearchIntent('دور لي على بجامة نوم؟'), 'بجامة نوم');
  assert.equal(parseDirectSearchIntent('أبغى سيارة في الحراج'), 'سيارة في الحراج');
  assert.equal(parseDirectSearchIntent('find coffee beans'), 'coffee beans');
  assert.equal(parseDirectSearchIntent('مرحبا كيف حالك'), null);
});

test('customer cannot see driver accept or admin tasks', () => {
  const customer = makeUser({ role: 'customer', id: 'cust-1' });
  const order = makeOrder({ customerId: 'cust-1', status: 'awaiting_driver' });
  const driverTasks = getAuthorizedTasksForSection('driver', customer, {
    orders: [order],
    stores: [sampleStore],
  });
  assert.equal(driverTasks.some((t) => t.kind === 'accept_order'), false);

  const adminTasks = getAuthorizedTasksForSection('admin', customer, {
    orders: [order],
    stores: [sampleStore],
  });
  assert.equal(adminTasks.some((t) => t.kind === 'admin_tab'), false);

  const storefrontTasks = getAuthorizedTasksForSection('storefront', customer, {
    orders: [order],
    stores: [sampleStore],
  });
  assert.equal(storefrontTasks.some((t) => t.kind === 'inspect_order'), true);
});

test('driver sees accept_order for unassigned non-pickup ready orders only', () => {
  const driver = makeUser({ role: 'driver', id: 'drv-1' });
  const pickupOrder = makeOrder({
    id: 'ord-pick',
    fulfillmentMode: 'pickup' as PlatformOrder['fulfillmentMode'],
    status: 'awaiting_driver',
  });
  const deliveryOrder = makeOrder({
    id: 'ord-del',
    trackingCode: 'TRK-2044',
    status: 'awaiting_driver',
  });

  const tasks = getAuthorizedTasksForSection('driver', driver, {
    orders: [pickupOrder, deliveryOrder],
    stores: [sampleStore],
  });
  const accept = tasks.find((t) => t.kind === 'accept_order');
  assert.ok(accept);
  assert.equal(accept.orderId, 'ord-del');
});

test('merchant sees confirm_order for own pending store order only', () => {
  const merchant = makeUser({ role: 'merchant', id: 'm1' });
  const pendingOwn = makeOrder({ id: 'o-own', storeId: 's1', status: 'pending_review' });
  const pendingOther = makeOrder({ id: 'o-oth', storeId: 's2', status: 'pending_review' });

  const tasks = getAuthorizedTasksForSection('merchant', merchant, {
    orders: [pendingOther, pendingOwn],
    stores: [sampleStore],
  });
  const confirmTask = tasks.find((t) => t.kind === 'confirm_order');
  assert.ok(confirmTask);
  assert.equal(confirmTask.orderId, 'o-own');
});

test('suspended user receives no privileged executable actions', () => {
  const suspended = makeUser({ role: 'driver', accountStatus: 'suspended' });
  const tasks = getAuthorizedTasksForSection('driver', suspended, {
    orders: [makeOrder({})],
    stores: [sampleStore],
  });
  assert.equal(tasks.some((t) => t.kind === 'accept_order'), false);
});

test('buildLiveGreetingContext incorporates real active counts', () => {
  const driver = makeUser({ role: 'driver', id: 'drv-1', name: 'رامي محمد' });
  const greeting = buildLiveGreetingContext(
    'driver',
    driver,
    {
      orders: [makeOrder({ status: 'awaiting_driver' }), makeOrder({ id: 'o2', status: 'awaiting_driver' })],
      stores: [sampleStore],
    },
    'افتراضي'
  );
  assert.match(greeting, /رامي/);
  assert.match(greeting, /2/);
});

test('matchVoiceTaskCommand handles stop, live search, authorized task, and blocks unauthorized', () => {
  const stopCmd = matchVoiceTaskCommand('توقف', 'storefront', null, {
    orders: [],
    stores: [],
  });
  assert.deepEqual(stopCmd, { type: 'stop' });

  const searchCmd = matchVoiceTaskCommand('ابحث عن عسل سدر', 'storefront', null, {
    orders: [],
    stores: [],
  });
  assert.deepEqual(searchCmd, { type: 'search', query: 'عسل سدر' });

  const driver = makeUser({ role: 'driver', id: 'd1' });
  const delivery = makeOrder({ id: 'ord-9', trackingCode: 'TRK-9', status: 'awaiting_driver' });
  const acceptMatch = matchVoiceTaskCommand('اقبل الطلب', 'driver', driver, {
    orders: [delivery],
    stores: [sampleStore],
  });
  assert.equal(acceptMatch?.type, 'task');
  if (acceptMatch?.type === 'task') {
    assert.equal(acceptMatch.task.kind, 'accept_order');
    assert.equal(acceptMatch.task.orderId, 'ord-9');
  }

  const customer = makeUser({ role: 'customer', id: 'c1' });
  const blockedAccept = matchVoiceTaskCommand('اقبل الطلب', 'driver', customer, {
    orders: [delivery],
    stores: [sampleStore],
  });
  assert.equal(blockedAccept, null);
});

test('matchVoiceTaskCommand supports guest public navigation and live shopping commands', () => {
  const empty = { orders: [], stores: [] };

  const harajNav = matchVoiceTaskCommand('افتح الحراج', 'storefront', null, empty);
  assert.equal(harajNav?.type, 'task');
  if (harajNav?.type === 'task') {
    assert.equal(harajNav.task.kind, 'navigate');
    assert.equal(harajNav.task.targetSection, 'haraj');
  }

  // Private portals remain blocked for guests
  const adminBlocked = matchVoiceTaskCommand('افتح لوحة التحكم', 'storefront', null, empty);
  assert.equal(adminBlocked, null);

  const offers = matchVoiceTaskCommand('وريني العروض', 'storefront', null, empty);
  assert.equal(offers?.type, 'task');
  if (offers?.type === 'task') assert.equal(offers.task.kind, 'show_offers');

  const sortAsc = matchVoiceTaskCommand('رتب بالأرخص', 'storefront', null, empty);
  assert.equal(sortAsc?.type, 'task');
  if (sortAsc?.type === 'task') assert.equal(sortAsc.task.kind, 'sort_results');

  const govFilter = matchVoiceTaskCommand('في محافظة عدن', 'storefront', null, empty);
  assert.equal(govFilter?.type, 'task');
  if (govFilter?.type === 'task') {
    assert.equal(govFilter.task.kind, 'select_governorate');
    assert.equal(govFilter.task.governorateName, 'عدن');
  }

  const cartRead = matchVoiceTaskCommand('كم في السلة', 'storefront', null, empty);
  assert.equal(cartRead?.type, 'task');
  if (cartRead?.type === 'task') assert.equal(cartRead.task.kind, 'read_cart_summary');

  const faster = matchVoiceTaskCommand('أسرع الصوت', 'storefront', null, empty);
  assert.deepEqual(faster, { type: 'speed', delta: 0.12 });
});
