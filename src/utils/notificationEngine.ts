import type {
  FollowedNotificationTarget,
  NotificationEventType,
  NotificationSection,
  PlatformUser,
  ProductItem,
  RealtimeNotification,
  StoreVendor,
  UserNotificationPreferences,
  UserRole,
} from '../types/platform';
import { hasPermission } from './permissions';

export interface NotificationSectionMeta {
  id: NotificationSection;
  label: string;
  description: string;
}

export interface NotificationEventTypeMeta {
  id: NotificationEventType;
  label: string;
  description: string;
}

export const ALL_NOTIFICATION_SECTIONS: NotificationSectionMeta[] = [
  {
    id: 'storefront',
    label: 'المتاجر والمنتجات والمهن',
    description: 'المنتجات الجديدة، العروض، وتحديثات الأسعار للمتاجر والسلع.',
  },
  {
    id: 'haraj',
    label: 'سوق الحراج',
    description: 'الإعلانات الجديدة، المساومات، والرسائل على معروضات الحراج.',
  },
  {
    id: 'real_estate',
    label: 'سوق العقارات',
    description: 'العقارات والشقق والأراضي المضافة أو المعتمدة حديثاً.',
  },
  {
    id: 'transport',
    label: 'النقل والشحن المباشر',
    description: 'طلبات الشحن المباشر وعروض الأسعار من الكباتن.',
  },
  {
    id: 'tracking',
    label: 'تتبع الطلبات والضمان',
    description: 'حالة الطلب، رموز الاستلام، والضمان المالي والنزاعات.',
  },
  {
    id: 'healthcare',
    label: 'المستشفيات والعيادات',
    description: 'حجوزات المواعيد، تأكيدات الدفع، الاستشارات الطبية، وطلبات التوريد الدوائي.',
  },
  {
    id: 'doctor',
    label: 'بوابة الطبيب',
    description: 'المواعيد المسندة للطبيب، مكالمات الفيديو المباشرة، ورسائل المرضى.',
  },
  {
    id: 'merchant',
    label: 'بوابة التاجر',
    description: 'الطلبات الواردة للمتجر وتأكيدات الدفع والتسوية.',
  },
  {
    id: 'craftsman',
    label: 'بوابة أصحاب المهن',
    description: 'طلبات المعاينة وعروض الأسعار الفنية الجديدة.',
  },
  {
    id: 'driver',
    label: 'بوابة الكابتن والسائق',
    description: 'رحلات التوصيل الجاهزة وطلبات الشحن القريبة.',
  },
  {
    id: 'business',
    label: 'كنز أعمال',
    description: 'طلبات الجملة، الفواتير، وحركات المخزون والعروض.',
  },
  {
    id: 'admin',
    label: 'إدارة المنصة والرقابة',
    description: 'مراجعة الحوالات، العقارات، البلاغات، والحسابات الجديدة.',
  },
];

export const ALL_NOTIFICATION_EVENT_TYPES: NotificationEventTypeMeta[] = [
  {
    id: 'new_product',
    label: 'منتجات أو خدمات جديدة',
    description: 'إضافة صنف أو خدمة جديدة في المتاجر.',
  },
  {
    id: 'offer_discount',
    label: 'العروض والتخفيضات',
    description: 'نشر عروض ترويجية أو خصومات جديدة.',
  },
  {
    id: 'price_update',
    label: 'تحديثات الأسعار والتوفر',
    description: 'تعديل سعر سلعة أو عودتها للمخزون من جديد.',
  },
  {
    id: 'order_status',
    label: 'حالة الطلبات والتوصيل',
    description: 'تأكيد الطلب، شحنه، وصول الكابتن، وتسليم الأمانة.',
  },
  {
    id: 'haraj_activity',
    label: 'نشاط سوق الحراج',
    description: 'إعلانات حراج جديدة، عروض شراء، ومساومات.',
  },
  {
    id: 'real_estate_activity',
    label: 'نشاط سوق العقارات',
    description: 'إعلانات عقارية جديدة وتوثيق العقارات.',
  },
  {
    id: 'transport_activity',
    label: 'طلبات وعروض النقل',
    description: 'رحلات النقل المباشر وعروض السائقين.',
  },
  {
    id: 'healthcare_activity',
    label: 'المواعيد والاستشارات الطبية',
    description: 'حجوزات المستشفيات والعيادات، مكالمات الفيديو، وتوريدات الصيدليات.',
  },
  {
    id: 'craft_quotes',
    label: 'طلبات وتسعيرات المهن',
    description: 'طلبات الصيانة وعروض الأسعار المهنية.',
  },
  {
    id: 'chat_message',
    label: 'الرسائل والمحادثات',
    description: 'رسائل الدردشة في الطلبات والحراج والتفاوض والاستشارات.',
  },
  {
    id: 'system_alert',
    label: 'تنبيهات النظام والأمان',
    description: 'إشعارات الإدارة والتنبيهات الهامة للحساب.',
  },
];

export const NOTIFICATION_PREFS_SCHEMA_VERSION = 2;

const VALID_SECTIONS = new Set<NotificationSection>(
  ALL_NOTIFICATION_SECTIONS.map((s) => s.id)
);

const VALID_EVENT_TYPES = new Set<NotificationEventType>(
  ALL_NOTIFICATION_EVENT_TYPES.map((e) => e.id)
);

export function clampVoiceReadoutRate(value: unknown, fallback = 1.1): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(1.4, Math.max(0.85, Math.round(num * 20) / 20));
}

export function mapLegacyNotificationEventType(
  rawType?: string | null
): NotificationEventType {
  const t = String(rawType || '').trim().toLowerCase();
  if (VALID_EVENT_TYPES.has(t as NotificationEventType)) {
    return t as NotificationEventType;
  }
  if (t.includes('healthcare_message') || t.includes('chat') || t.includes('message')) {
    return 'chat_message';
  }
  if (t.includes('healthcare') || t.includes('medical') || t.includes('appointment') || t.includes('doctor')) {
    return 'healthcare_activity';
  }
  if (t.includes('price')) return 'price_update';
  if (t.includes('offer') || t.includes('discount')) return 'offer_discount';
  if (t.includes('order')) return 'order_status';
  if (t.includes('transport') || t.includes('driver')) return 'transport_activity';
  if (t.includes('haraj')) return 'haraj_activity';
  if (t.includes('real_estate') || t.includes('property')) return 'real_estate_activity';
  if (t.includes('craft')) return 'craft_quotes';
  if (t.includes('product')) return 'new_product';
  return 'system_alert';
}

export function createDefaultNotificationPreferences(
  userId: string,
  _role?: UserRole
): UserNotificationPreferences {
  return {
    userId,
    enabled: true,
    mobilePushEnabled: true,
    soundEnabled: true,
    voiceReadoutEnabled: false,
    voiceReadoutUrgentOnly: false,
    voiceReadoutRate: 1.1,
    schemaVersion: NOTIFICATION_PREFS_SCHEMA_VERSION,
    enabledSections: ALL_NOTIFICATION_SECTIONS.map((s) => s.id),
    enabledEventTypes: ALL_NOTIFICATION_EVENT_TYPES.map((e) => e.id),
    followedStores: [],
    followedProducts: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Idempotently upgrades legacy notification preferences (schemaVersion < 2)
 * so existing hospitals, doctors, merchants, drivers, and customers start
 * receiving healthcare/doctor alerts without wiping any existing choices.
 */
export function migrateNotificationPreferences(
  prefs: UserNotificationPreferences
): { prefs: UserNotificationPreferences; migrated: boolean } {
  const version = Number(prefs.schemaVersion || 1);
  if (version >= NOTIFICATION_PREFS_SCHEMA_VERSION) {
    return { prefs, migrated: false };
  }
  const nextSections = Array.from(
    new Set<NotificationSection>([
      ...(Array.isArray(prefs.enabledSections) ? prefs.enabledSections : []),
      'healthcare',
      'doctor',
    ])
  ).filter((s) => VALID_SECTIONS.has(s));

  const nextEventTypes = Array.from(
    new Set<NotificationEventType>([
      ...(Array.isArray(prefs.enabledEventTypes) ? prefs.enabledEventTypes : []),
      'healthcare_activity',
    ])
  ).filter((e) => VALID_EVENT_TYPES.has(e));

  return {
    migrated: true,
    prefs: {
      ...prefs,
      voiceReadoutEnabled:
        typeof prefs.voiceReadoutEnabled === 'boolean'
          ? prefs.voiceReadoutEnabled
          : false,
      voiceReadoutUrgentOnly:
        typeof prefs.voiceReadoutUrgentOnly === 'boolean'
          ? prefs.voiceReadoutUrgentOnly
          : false,
      voiceReadoutRate: clampVoiceReadoutRate(prefs.voiceReadoutRate, 1.1),
      schemaVersion: NOTIFICATION_PREFS_SCHEMA_VERSION,
      enabledSections: nextSections,
      enabledEventTypes: nextEventTypes,
      updatedAt: new Date().toISOString(),
    },
  };
}

function sanitizeFollowedTargets(
  rawList: unknown,
  targetType: 'store' | 'product',
  stores: StoreVendor[],
  products: ProductItem[]
): FollowedNotificationTarget[] {
  if (!Array.isArray(rawList)) return [];
  const storeMap = new Map(stores.map((s) => [s.id, s]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const seen = new Set<string>();
  const result: FollowedNotificationTarget[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rawId =
      typeof (item as { targetId?: unknown }).targetId === 'string'
        ? (item as { targetId: string }).targetId.trim()
        : '';
    if (!rawId || seen.has(rawId)) continue;

    if (targetType === 'store') {
      const store = storeMap.get(rawId);
      const label =
        store?.name ||
        (typeof (item as { label?: unknown }).label === 'string'
          ? (item as { label: string }).label.trim()
          : '');
      if (!label) continue;
      seen.add(rawId);
      result.push({
        targetType: 'store',
        targetId: rawId,
        label,
        addedAt:
          typeof (item as { addedAt?: unknown }).addedAt === 'string'
            ? (item as { addedAt: string }).addedAt
            : new Date().toISOString(),
      });
    } else {
      const product = productMap.get(rawId);
      const label =
        product?.title ||
        (typeof (item as { label?: unknown }).label === 'string'
          ? (item as { label: string }).label.trim()
          : '');
      if (!label) continue;
      seen.add(rawId);
      result.push({
        targetType: 'product',
        targetId: rawId,
        label,
        storeId:
          product?.storeId ||
          (typeof (item as { storeId?: unknown }).storeId === 'string'
            ? (item as { storeId: string }).storeId
            : undefined),
        addedAt:
          typeof (item as { addedAt?: unknown }).addedAt === 'string'
            ? (item as { addedAt: string }).addedAt
            : new Date().toISOString(),
      });
    }
    if (result.length >= 100) break;
  }

  return result;
}

export function sanitizeNotificationPreferences(
  input: Partial<UserNotificationPreferences> | undefined | null,
  userId: string,
  stores: StoreVendor[] = [],
  products: ProductItem[] = [],
  existing?: UserNotificationPreferences
): UserNotificationPreferences {
  const base = existing || createDefaultNotificationPreferences(userId);
  if (!input || typeof input !== 'object') {
    return {
      ...base,
      userId,
    };
  }

  const enabledSections = Array.isArray(input.enabledSections)
    ? Array.from(
        new Set(
          input.enabledSections.filter((s): s is NotificationSection =>
            VALID_SECTIONS.has(s as NotificationSection)
          )
        )
      )
    : base.enabledSections;

  const enabledEventTypes = Array.isArray(input.enabledEventTypes)
    ? Array.from(
        new Set(
          input.enabledEventTypes.filter((e): e is NotificationEventType =>
            VALID_EVENT_TYPES.has(e as NotificationEventType)
          )
        )
      )
    : base.enabledEventTypes;

  const followedStores =
    input.followedStores !== undefined
      ? sanitizeFollowedTargets(input.followedStores, 'store', stores, products)
      : base.followedStores;

  const followedProducts =
    input.followedProducts !== undefined
      ? sanitizeFollowedTargets(
          input.followedProducts,
          'product',
          stores,
          products
        )
      : base.followedProducts;

  return {
    userId,
    enabled: typeof input.enabled === 'boolean' ? input.enabled : base.enabled,
    mobilePushEnabled:
      typeof input.mobilePushEnabled === 'boolean'
        ? input.mobilePushEnabled
        : base.mobilePushEnabled,
    soundEnabled:
      typeof input.soundEnabled === 'boolean'
        ? input.soundEnabled
        : base.soundEnabled,
    voiceReadoutEnabled:
      typeof input.voiceReadoutEnabled === 'boolean'
        ? input.voiceReadoutEnabled
        : Boolean(base.voiceReadoutEnabled),
    voiceReadoutUrgentOnly:
      typeof input.voiceReadoutUrgentOnly === 'boolean'
        ? input.voiceReadoutUrgentOnly
        : Boolean(base.voiceReadoutUrgentOnly),
    voiceReadoutRate: clampVoiceReadoutRate(
      input.voiceReadoutRate !== undefined
        ? input.voiceReadoutRate
        : base.voiceReadoutRate,
      1.1
    ),
    schemaVersion: NOTIFICATION_PREFS_SCHEMA_VERSION,
    enabledSections,
    enabledEventTypes,
    followedStores,
    followedProducts,
    updatedAt: new Date().toISOString(),
  };
}

export function toggleFollowedTarget(
  prefs: UserNotificationPreferences,
  target: {
    targetType: 'store' | 'product';
    targetId: string;
    label: string;
    storeId?: string;
  },
  action: 'follow' | 'unfollow' | 'toggle' = 'toggle'
): { prefs: UserNotificationPreferences; following: boolean } {
  const listKey =
    target.targetType === 'store' ? 'followedStores' : 'followedProducts';
  const current = prefs[listKey] || [];
  const exists = current.some((entry) => entry.targetId === target.targetId);

  const shouldFollow =
    action === 'follow' ? true : action === 'unfollow' ? false : !exists;

  let nextList: FollowedNotificationTarget[];
  if (shouldFollow) {
    if (exists) {
      nextList = current.map((entry) =>
        entry.targetId === target.targetId
          ? {
              ...entry,
              label: target.label || entry.label,
              storeId: target.storeId ?? entry.storeId,
            }
          : entry
      );
    } else {
      nextList = [
        {
          targetType: target.targetType,
          targetId: target.targetId,
          label: target.label,
          storeId: target.storeId,
          addedAt: new Date().toISOString(),
        },
        ...current,
      ].slice(0, 100);
    }
  } else {
    nextList = current.filter((entry) => entry.targetId !== target.targetId);
  }

  return {
    following: shouldFollow,
    prefs: {
      ...prefs,
      [listKey]: nextList,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function canUserAccessNotificationSection(
  user: PlatformUser,
  section: NotificationSection
): boolean {
  switch (section) {
    case 'storefront':
      return hasPermission(user, 'view_storefront') || user.role === 'admin';
    case 'haraj':
      return hasPermission(user, 'haraj_market') || user.role === 'admin';
    case 'real_estate':
      return hasPermission(user, 'real_estate_market') || user.role === 'admin';
    case 'transport':
      return hasPermission(user, 'direct_transport') || user.role === 'admin';
    case 'tracking':
      return hasPermission(user, 'track_orders') || user.role === 'admin';
    case 'healthcare':
      return (
        hasPermission(user, 'view_storefront') ||
        user.role === 'hospital' ||
        user.role === 'clinic' ||
        user.role === 'doctor' ||
        user.role === 'pharmacy' ||
        user.role === 'medical_wholesaler' ||
        user.role === 'admin'
      );
    case 'doctor':
      return (
        user.role === 'doctor' ||
        user.role === 'hospital' ||
        user.role === 'clinic' ||
        user.role === 'admin' ||
        user.role === 'staff'
      );
    case 'merchant':
      return (
        (hasPermission(user, 'merchant_portal') && user.role !== 'craftsman') ||
        user.role === 'admin'
      );
    case 'craftsman':
      return (
        hasPermission(user, 'craftsman_portal') ||
        user.role === 'craftsman' ||
        user.role === 'admin'
      );
    case 'driver':
      return hasPermission(user, 'driver_portal') || user.role === 'admin';
    case 'business':
      return (
        user.role === 'merchant' ||
        user.role === 'admin' ||
        user.role === 'staff'
      );
    case 'admin':
      return (
        hasPermission(user, 'admin_dashboard') ||
        user.role === 'admin' ||
        user.role === 'staff'
      );
    default:
      return true;
  }
}

export function shouldNotifyUser(params: {
  user: PlatformUser;
  prefs: UserNotificationPreferences;
  section: NotificationSection;
  eventType: NotificationEventType;
  storeId?: string;
  productId?: string;
  actorUserId?: string;
  targetUserIds?: string[];
  targetRoles?: UserRole[];
  broadcastToSubscribers?: boolean;
  allowSelf?: boolean;
}): {
  notify: boolean;
  reason:
    | 'followed_product'
    | 'followed_store'
    | 'direct_recipient'
    | 'section_subscription'
    | 'excluded';
} {
  const {
    user,
    prefs,
    section,
    eventType,
    storeId,
    productId,
    actorUserId,
    targetUserIds,
    targetRoles,
    broadcastToSubscribers,
    allowSelf,
  } = params;

  if (user.accountStatus !== 'active') {
    return { notify: false, reason: 'excluded' };
  }
  if (!prefs.enabled) {
    return { notify: false, reason: 'excluded' };
  }
  if (!allowSelf && actorUserId && actorUserId === user.id) {
    return { notify: false, reason: 'excluded' };
  }

  const eventAllowed = prefs.enabledEventTypes.includes(eventType);
  if (!eventAllowed) {
    return { notify: false, reason: 'excluded' };
  }

  // 1. Specific product subscription takes highest priority
  if (
    productId &&
    prefs.followedProducts.some((item) => item.targetId === productId)
  ) {
    return { notify: true, reason: 'followed_product' };
  }

  // 2. Specific store subscription takes second highest priority
  if (
    storeId &&
    prefs.followedStores.some((item) => item.targetId === storeId)
  ) {
    return { notify: true, reason: 'followed_store' };
  }

  // 3. Direct recipient user or role target
  const isDirectUser = Boolean(
    targetUserIds && targetUserIds.includes(user.id)
  );
  const isTargetRole = Boolean(targetRoles && targetRoles.includes(user.role));

  if (isDirectUser) {
    if (!prefs.enabledSections.includes(section)) {
      return { notify: false, reason: 'excluded' };
    }
    return { notify: true, reason: 'direct_recipient' };
  }

  if (isTargetRole) {
    if (
      !canUserAccessNotificationSection(user, section) ||
      !prefs.enabledSections.includes(section)
    ) {
      return { notify: false, reason: 'excluded' };
    }
    return { notify: true, reason: 'direct_recipient' };
  }

  // 4. General section broadcast (only for users subscribed to this section who have permission)
  if (broadcastToSubscribers) {
    if (
      canUserAccessNotificationSection(user, section) &&
      prefs.enabledSections.includes(section)
    ) {
      return { notify: true, reason: 'section_subscription' };
    }
  }

  return { notify: false, reason: 'excluded' };
}

export function buildNotificationDeepLinkUrl(
  notification: Partial<RealtimeNotification>
): string {
  const params = new URLSearchParams();
  if (notification.section) {
    params.set('section', notification.section);
  }
  if (notification.storeId) {
    params.set('store', notification.storeId);
  }
  if (notification.productId) {
    params.set('product', notification.productId);
  }
  if (notification.orderId) {
    params.set('track', notification.orderId);
  }
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}
