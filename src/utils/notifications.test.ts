import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createPlatformApp, type RealtimeBroadcastEvent } from '../../server/app';
import { hashPassword } from '../../server/security';
import {
  ALL_NOTIFICATION_EVENT_TYPES,
  ALL_NOTIFICATION_SECTIONS,
  buildNotificationDeepLinkUrl,
  canUserAccessNotificationSection,
  createDefaultNotificationPreferences,
  mapLegacyNotificationEventType,
  migrateNotificationPreferences,
  sanitizeNotificationPreferences,
  shouldNotifyUser,
  toggleFollowedTarget,
} from './notificationEngine';
import {
  buildSpokenNotificationText,
  getRoleNotificationSummary,
  resolveNotificationTone,
  shouldSpeakNotification,
} from './storeNotificationEngine';
import type {
  PlatformUser,
  ProductItem,
  RealtimeNotification,
  StoreVendor,
} from '../types/platform';

function makeDummyUser(overrides: Partial<PlatformUser> = {}): PlatformUser {
  return {
    id: 'usr-test-1',
    name: 'مستخدم تجريبي',
    phone: '770123456',
    role: 'customer',
    accountStatus: 'active',
    whatsappVerified: true,
    governorate: 'أمانة العاصمة',
    district: 'السبعين',
    walletBalance: 0,
    preferredWallet: 'jaib',
    walletNumber: '770123456',
    rating: 5,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

test('notificationEngine: default preferences include all sections and event types', () => {
  const prefs = createDefaultNotificationPreferences('usr-1', 'customer');
  assert.equal(prefs.enabled, true);
  assert.equal(prefs.mobilePushEnabled, true);
  assert.equal(prefs.soundEnabled, true);
  assert.equal(prefs.enabledSections.length, ALL_NOTIFICATION_SECTIONS.length);
  assert.equal(
    prefs.enabledEventTypes.length,
    ALL_NOTIFICATION_EVENT_TYPES.length
  );
  assert.deepEqual(prefs.followedStores, []);
  assert.deepEqual(prefs.followedProducts, []);
});

test('notificationEngine: sanitizeNotificationPreferences strips invalid entries and deduplicates follows', () => {
  const stores: StoreVendor[] = [
    {
      id: 'st-1',
      name: 'متجر سبأ',
      ownerId: 'usr-m',
      vendorType: 'store',
      category: 'إلكترونيات',
      governorate: 'أمانة العاصمة',
      district: 'السبعين',
      verified: true,
      rating: 4.9,
      deliveryMinutes: 30,
      isOpen: true,
      image: '',
      description: '',
    },
  ];
  const products: ProductItem[] = [
    {
      id: 'pr-1',
      storeId: 'st-1',
      title: 'شاحن طاقة شمسية',
      category: 'إلكترونيات',
      price: 15000,
      unitLabel: 'قطعة',
      image: '',
      inStock: true,
      description: '',
    },
  ];

  const sanitized = sanitizeNotificationPreferences(
    {
      enabled: true,
      mobilePushEnabled: false,
      enabledSections: ['storefront', 'haraj', 'invalid_sec' as never, 'haraj'],
      enabledEventTypes: ['new_product', 'bad_evt' as never, 'price_update'],
      followedStores: [
        { targetType: 'store', targetId: 'st-1', label: 'قديم', addedAt: '2026-01-01T00:00:00Z' },
        { targetType: 'store', targetId: 'st-1', label: 'مكرر', addedAt: '2026-01-02T00:00:00Z' },
      ],
      followedProducts: [
        { targetType: 'product', targetId: 'pr-1', label: 'old', addedAt: '2026-01-01T00:00:00Z' },
      ],
    },
    'usr-1',
    stores,
    products
  );

  assert.equal(sanitized.mobilePushEnabled, false);
  assert.deepEqual(sanitized.enabledSections, ['storefront', 'haraj']);
  assert.deepEqual(sanitized.enabledEventTypes, ['new_product', 'price_update']);
  assert.equal(sanitized.followedStores.length, 1);
  assert.equal(sanitized.followedStores[0].label, 'متجر سبأ');
  assert.equal(sanitized.followedProducts.length, 1);
  assert.equal(sanitized.followedProducts[0].label, 'شاحن طاقة شمسية');
  assert.equal(sanitized.followedProducts[0].storeId, 'st-1');
});

test('notificationEngine: toggleFollowedTarget supports toggle, follow, and unfollow', () => {
  const base = createDefaultNotificationPreferences('usr-1');
  const step1 = toggleFollowedTarget(
    base,
    { targetType: 'store', targetId: 'st-9', label: 'متجر الخير' },
    'toggle'
  );
  assert.equal(step1.following, true);
  assert.equal(step1.prefs.followedStores.length, 1);

  const step2 = toggleFollowedTarget(
    step1.prefs,
    { targetType: 'store', targetId: 'st-9', label: 'متجر الخير' },
    'follow'
  );
  assert.equal(step2.following, true);
  assert.equal(step2.prefs.followedStores.length, 1);

  const step3 = toggleFollowedTarget(
    step2.prefs,
    { targetType: 'store', targetId: 'st-9', label: 'متجر الخير' },
    'toggle'
  );
  assert.equal(step3.following, false);
  assert.equal(step3.prefs.followedStores.length, 0);
});

test('notificationEngine: shouldNotifyUser enforces priority order, event filters, and RBAC', () => {
  const customer = makeDummyUser({ id: 'cust-1', role: 'customer' });
  const admin = makeDummyUser({ id: 'adm-1', role: 'admin' });

  let custPrefs = createDefaultNotificationPreferences(customer.id, 'customer');
  // Turn off general storefront section broadcast, but follow specific product + store
  custPrefs = {
    ...custPrefs,
    enabledSections: ['haraj'],
    followedStores: [
      { targetType: 'store', targetId: 'st-follow', label: 'متجر متابع', addedAt: '2026-01-01' },
    ],
    followedProducts: [
      { targetType: 'product', targetId: 'pr-follow', label: 'سلعة متابعة', addedAt: '2026-01-01' },
    ],
  };

  // Followed product notifies even when general storefront section is unchecked
  const prodHit = shouldNotifyUser({
    user: customer,
    prefs: custPrefs,
    section: 'storefront',
    eventType: 'price_update',
    storeId: 'st-follow',
    productId: 'pr-follow',
    broadcastToSubscribers: true,
  });
  assert.equal(prodHit.notify, true);
  assert.equal(prodHit.reason, 'followed_product');

  // Followed store notifies for new products in that store
  const storeHit = shouldNotifyUser({
    user: customer,
    prefs: custPrefs,
    section: 'storefront',
    eventType: 'new_product',
    storeId: 'st-follow',
    broadcastToSubscribers: true,
  });
  assert.equal(storeHit.notify, true);
  assert.equal(storeHit.reason, 'followed_store');

  // Unfollowed store in disabled section does not notify
  const otherStore = shouldNotifyUser({
    user: customer,
    prefs: custPrefs,
    section: 'storefront',
    eventType: 'new_product',
    storeId: 'st-other',
    broadcastToSubscribers: true,
  });
  assert.equal(otherStore.notify, false);

  // Disabling the event type blocks even followed product
  const disabledEvent = shouldNotifyUser({
    user: customer,
    prefs: {
      ...custPrefs,
      enabledEventTypes: ['haraj_activity'],
    },
    section: 'storefront',
    eventType: 'price_update',
    productId: 'pr-follow',
    broadcastToSubscribers: true,
  });
  assert.equal(disabledEvent.notify, false);

  // Admin RBAC check
  assert.equal(canUserAccessNotificationSection(customer, 'admin'), false);
  assert.equal(canUserAccessNotificationSection(admin, 'admin'), true);
});

test('notificationEngine: buildNotificationDeepLinkUrl builds valid query string', () => {
  const url = buildNotificationDeepLinkUrl({
    section: 'storefront',
    storeId: 'store-1',
    productId: 'prod-2',
  });
  assert.equal(url, '/?section=storefront&store=store-1&product=prod-2');
});

test('HTTP integration: cross-section push preferences, store/product following, triggers, and inbox sync', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-notif-test-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const pushKeysFilePath = path.join(tmpDir, 'vapid-keys.json');
  const realtimeEvents: RealtimeBroadcastEvent[] = [];

  const { app, db } = createPlatformApp({
    dbFilePath,
    pushKeysFilePath,
    sessionSecret: 'kanz-notif-integration-secret-32chars!!',
    disableRateLimit: true,
    onRealtimeEvent: (evt) => {
      realtimeEvents.push(evt);
    },
  });

  const cust = db.users.find((u) => u.id === 'usr-customer-1')!;
  cust.passwordHash = hashPassword('CustPass#2026');
  cust.mustResetPassword = false;
  cust.accountStatus = 'active';

  const merch = db.users.find((u) => u.id === 'usr-merchant-1')!;
  merch.passwordHash = hashPassword('MerchPass#2026');
  merch.mustResetPassword = false;
  merch.accountStatus = 'active';

  const drv = db.users.find((u) => u.id === 'usr-driver-1')!;
  drv.passwordHash = hashPassword('DriverPass#2026');
  drv.mustResetPassword = false;
  drv.accountStatus = 'active';
  drv.isOnline = true;

  const adm = db.users.find((u) => u.role === 'admin')!;
  adm.passwordHash = hashPassword('AdminPass#2026');
  adm.mustResetPassword = false;
  adm.accountStatus = 'active';

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  async function loginAs(phone: string, password: string): Promise<string> {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: phone, password }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { token?: string };
    assert.ok(body.token);
    return body.token!;
  }

  try {
    const custToken = await loginAs(cust.phone, 'CustPass#2026');
    const merchToken = await loginAs(merch.phone, 'MerchPass#2026');
    const admToken = await loginAs(adm.phone, 'AdminPass#2026');
    await loginAs(drv.phone, 'DriverPass#2026');

    // 1. VAPID public key endpoint (authenticated)
    const keyRes = await fetch(`${baseUrl}/api/push/vapid-public-key`, {
      headers: { Authorization: `Bearer ${custToken}` },
    });
    assert.equal(keyRes.status, 200);
    const keyBody = (await keyRes.json()) as { enabled?: boolean; publicKey?: string };
    assert.equal(keyBody.enabled, true);
    assert.ok(typeof keyBody.publicKey === 'string' && keyBody.publicKey.length > 20);

    // 2. Push subscription save & remove
    const subRes = await fetch(`${baseUrl}/api/push/subscribe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        subscription: {
          endpoint: 'https://fcm.googleapis.com/fcm/send/test-device-1',
          keys: { p256dh: 'test-p256dh-key', auth: 'test-auth-key' },
        },
      }),
    });
    assert.equal(subRes.status, 201);
    const subData = (await subRes.json()) as {
      subscribed?: boolean;
      subscriptionsCount?: number;
    };
    assert.equal(subData.subscribed, true);
    assert.equal(subData.subscriptionsCount, 1);

    // 3. Follow a specific store and product, and customize notification types/sections
    const targetStore = db.stores.find((s) => s.ownerId === merch.id) || db.stores[0];
    assert.ok(targetStore);
    const targetProduct = db.products.find((p) => p.storeId === targetStore.id) || db.products[0];
    assert.ok(targetProduct);

    const followStoreRes = await fetch(`${baseUrl}/api/notifications/follow`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        targetType: 'store',
        targetId: targetStore.id,
        action: 'follow',
      }),
    });
    assert.equal(followStoreRes.status, 200);

    const followProdRes = await fetch(`${baseUrl}/api/notifications/follow`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        targetType: 'product',
        targetId: targetProduct.id,
        action: 'follow',
      }),
    });
    assert.equal(followProdRes.status, 200);
    const followProdData = (await followProdRes.json()) as {
      following?: boolean;
      preferences?: { followedStores: unknown[]; followedProducts: unknown[] };
    };
    assert.equal(followProdData.following, true);
    assert.equal(followProdData.preferences?.followedStores.length, 1);
    assert.equal(followProdData.preferences?.followedProducts.length, 1);

    // Disable general storefront broadcast while keeping haraj, real_estate, and followed targets
    const prefsRes = await fetch(`${baseUrl}/api/notifications/preferences`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        enabled: true,
        mobilePushEnabled: true,
        enabledSections: ['haraj', 'real_estate', 'transport', 'tracking'],
        enabledEventTypes: [
          'new_product',
          'price_update',
          'offer_discount',
          'haraj_activity',
          'real_estate_activity',
          'transport_activity',
          'system_alert',
        ],
      }),
    });
    assert.equal(prefsRes.status, 200);

    // 4. Merchant updates followed product price -> Customer should still get price_update with reason 'followed_product'
    const patchProdRes = await fetch(
      `${baseUrl}/api/products/${encodeURIComponent(targetProduct.id)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${merchToken}`,
        },
        body: JSON.stringify({
          price: Math.max(100, targetProduct.price - 500),
        }),
      }
    );
    assert.equal(patchProdRes.status, 200);

    // 5. Merchant adds a new product to followed store -> Customer receives 'followed_store' notification
    const createProdRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        storeId: targetStore.id,
        title: 'قهوة يافعية فاخرة درجة أولى',
        category: targetProduct.category,
        price: 8500,
        unitLabel: 'كيلو',
        image: targetProduct.image,
        inStock: true,
        description: 'منتج جديد للتجربة',
      }),
    });
    assert.equal(createProdRes.status, 201);

    // 6. Haraj listing created by merchant -> customer subscribed to 'haraj' receives notification
    const harajRes = await fetch(`${baseUrl}/api/haraj/listings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        title: 'مولد كهرباء يانمار نظيف جداً',
        category: 'equipment',
        condition: 'used_like_new',
        price: 280000,
        governorate: 'أمانة العاصمة',
        district: 'السبعين',
        description: 'بحالة ممتازة مع ضمان تشغيل كامل لمدة ستة أشهر',
        images: [targetProduct.image],
      }),
    });
    assert.equal(harajRes.status, 201);

    // 7. Admin publishes a Real Estate ad -> subscribers receive 'real_estate_activity'
    const reRes = await fetch(`${baseUrl}/api/real-estate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${admToken}`,
      },
      body: JSON.stringify({
        title: 'شقة حديثة للإيجار في حدة',
        category: 'apartment',
        listingType: 'rent_monthly',
        price: 180000,
        areaSqm: 140,
        rooms: 4,
        governorate: 'أمانة العاصمة',
        district: 'السبعين',
        address: 'شارع حدة السكني',
        contactPhone: adm.phone,
        description: 'تشطيب ديلوكس قريبة من جميع الخدمات والمدارس',
        images: [targetProduct.image],
        feeWalletProvider: 'jaib',
        feePaymentReference: 'ADMIN-FREE-1',
      }),
    });
    assert.equal(reRes.status, 201);

    // 8. Test notification endpoint
    const testRes = await fetch(`${baseUrl}/api/notifications/test`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(testRes.status, 201);

    // Verify customer's inbox contains all triggered cross-section notifications
    const inboxRes = await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${custToken}` },
    });
    assert.equal(inboxRes.status, 200);
    const inboxData = (await inboxRes.json()) as {
      notifications: RealtimeNotification[];
    };
    const notifs = inboxData.notifications;

    assert.ok(
      notifs.some(
        (n) =>
          n.eventType === 'price_update' &&
          n.matchReason === 'followed_product' &&
          n.productId === targetProduct.id
      ),
      'Expected followed_product price_update notification'
    );
    assert.ok(
      notifs.some(
        (n) =>
          n.eventType === 'new_product' &&
          n.matchReason === 'followed_store' &&
          n.storeId === targetStore.id
      ),
      'Expected followed_store new_product notification'
    );
    assert.ok(
      notifs.some((n) => n.section === 'haraj' && n.eventType === 'haraj_activity'),
      'Expected Haraj section notification'
    );
    assert.ok(
      notifs.some(
        (n) => n.section === 'real_estate' && n.eventType === 'real_estate_activity'
      ),
      'Expected Real Estate section notification'
    );
    assert.ok(
      notifs.some((n) => n.kind === 'system:alert'),
      'Expected Test system:alert notification'
    );

    // 9. Mark one read, mark all read, and delete one
    const firstId = notifs[0].id;
    const markOneRes = await fetch(`${baseUrl}/api/notifications/read`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({ notificationId: firstId }),
    });
    assert.equal(markOneRes.status, 200);

    const markAllRes = await fetch(`${baseUrl}/api/notifications/read-all`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(markAllRes.status, 200);

    const delRes = await fetch(
      `${baseUrl}/api/notifications/${encodeURIComponent(firstId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${custToken}` },
      }
    );
    assert.equal(delRes.status, 200);

    // Verify WebSocket broadcast events were emitted for real-time mobile sync
    assert.ok(
      realtimeEvents.some((e) => e.type === 'notification:new'),
      'Expected WebSocket notification:new events'
    );

    // Clean unsubscribe
    const unsubRes = await fetch(`${baseUrl}/api/push/unsubscribe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        endpoint: 'https://fcm.googleapis.com/fcm/send/test-device-1',
      }),
    });
    assert.equal(unsubRes.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('notificationEngine: migrates legacy v1 prefs to include healthcare/doctor/healthcare_activity and maps legacy event types', () => {
  const legacyPrefs = {
    userId: 'u-hospital-1',
    enabled: true,
    mobilePushEnabled: true,
    soundEnabled: true,
    enabledSections: ['storefront', 'tracking'] as any,
    enabledEventTypes: ['order_status', 'system_alert'] as any,
    followedStores: [],
    followedProducts: [],
    updatedAt: new Date().toISOString(),
  };

  const { prefs, migrated } = migrateNotificationPreferences(legacyPrefs);
  assert.equal(migrated, true);
  assert.ok(prefs.enabledSections.includes('healthcare'));
  assert.ok(prefs.enabledSections.includes('doctor'));
  assert.ok(prefs.enabledEventTypes.includes('healthcare_activity'));
  assert.equal(prefs.schemaVersion, 2);

  // Calling migrate again is idempotent
  const second = migrateNotificationPreferences(prefs);
  assert.equal(second.migrated, false);

  assert.equal(mapLegacyNotificationEventType('healthcare_call'), 'healthcare_activity');
  assert.equal(mapLegacyNotificationEventType('healthcare_appointment'), 'healthcare_activity');
  assert.equal(mapLegacyNotificationEventType('healthcare_message'), 'chat_message');
  assert.equal(mapLegacyNotificationEventType('price_drop'), 'price_update');
  assert.equal(mapLegacyNotificationEventType('new_offer'), 'offer_discount');

  // Verify doctor/hospital access to healthcare & doctor sections
  const doctorUser = {
    id: 'doc-1',
    role: 'doctor',
    accountStatus: 'active',
    permissions: [],
  } as any;
  assert.equal(canUserAccessNotificationSection(doctorUser, 'healthcare'), true);
  assert.equal(canUserAccessNotificationSection(doctorUser, 'doctor'), true);
});

test('storeNotificationEngine: resolves role tones, formats spoken Arabic alerts, and respects voice readout toggles', () => {
  const urgentCall = {
    id: 'n-call-1',
    section: 'doctor',
    eventType: 'healthcare_activity',
    kind: 'healthcare_call',
    priority: 'urgent' as const,
    title: 'مكالمة فيديو مباشرة',
    body: 'المريض أحمد يدعوك للدخول https://example.com/room',
  };
  assert.equal(resolveNotificationTone(urgentCall), 'urgent');
  const spoken = buildSpokenNotificationText(urgentCall);
  assert.ok(spoken.startsWith('تنبيه عاجل: '));
  assert.ok(!spoken.includes('https://'), 'URLs must be stripped from spoken text');

  const driverTrip = {
    id: 'n-trip-1',
    section: 'driver',
    eventType: 'transport_activity',
    kind: 'transport:dispatched',
    priority: 'high' as const,
    title: 'رحلة توصيل جاهزة',
    body: 'استلام من شارع حدة',
  };
  assert.equal(resolveNotificationTone(driverTrip), 'transport');
  assert.equal(
    shouldSpeakNotification(driverTrip, { enabled: true, voiceReadoutEnabled: false }),
    false
  );
  assert.equal(
    shouldSpeakNotification(driverTrip, {
      enabled: true,
      voiceReadoutEnabled: true,
      voiceReadoutUrgentOnly: true,
    }),
    true
  );

  const infoAlert = {
    id: 'n-info-1',
    section: 'storefront',
    eventType: 'new_product',
    priority: 'normal' as const,
    title: 'منتج جديد',
    body: 'تمت إضافة صنف',
  };
  assert.equal(
    shouldSpeakNotification(infoAlert, {
      enabled: true,
      voiceReadoutEnabled: true,
      voiceReadoutUrgentOnly: true,
    }),
    false
  );

  assert.equal(getRoleNotificationSummary('driver').badge, 'وضع السائق والكابتن');
  assert.equal(getRoleNotificationSummary('merchant').badge, 'وضع التاجر والمتجر');
  assert.equal(getRoleNotificationSummary('hospital').badge, 'الوضع الطبي والمستشفيات');
  assert.equal(getRoleNotificationSummary('customer').badge, 'وضع العميل والمتابعة');
});

