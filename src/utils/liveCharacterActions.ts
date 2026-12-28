import type {
  DriverWallet,
  OrderStatus,
  PermissionKey,
  PlatformOrder,
  PlatformSectionId,
  PlatformUser,
  StoreVendor,
} from '../types/platform';
import { isStorePickupOrder } from './commissionEngine';
import { hasPermission } from './permissions';
import type { CharacterSectionKey } from './sectionCharacters';

export type LiveTaskKind =
  | 'navigate'
  | 'admin_tab'
  | 'inspect_order'
  | 'accept_order'
  | 'confirm_order'
  | 'mark_ready'
  | 'search_live'
  | 'refresh_state'
  | 'open_auth'
  | 'open_cart'
  | 'show_offers'
  | 'select_governorate'
  | 'sort_results'
  | 'read_cart_summary';

export interface LiveExecutableTask {
  id: string;
  labelAr: string;
  descriptionAr: string;
  kind: LiveTaskKind;
  requiredPermission?: PermissionKey;
  targetSection?: PlatformSectionId;
  adminTab?: string;
  orderId?: string;
  orderStatus?: OrderStatus;
  searchQuery?: string;
  governorateName?: string;
  sortMode?: 'default' | 'price_asc' | 'price_desc' | 'rating' | 'nearest';
  tone?: 'primary' | 'amber' | 'neutral';
}

export interface LiveCharacterSnapshot {
  orders: PlatformOrder[];
  stores: StoreVendor[];
  driverWallet?: DriverWallet;
  pendingApprovalsCount?: number;
  roleEntryOverrides?: Partial<Record<PlatformUser['role'], PermissionKey[]>>;
  productsCount?: number;
  offersCount?: number;
  cartCount?: number;
  selectedGovernorate?: string;
  topOfferTitle?: string;
  topOfferPrice?: number;
  cheapestProductTitle?: string;
  cheapestProductPrice?: number;
}

function getCustomerActiveOrders(
  user: PlatformUser | null | undefined,
  orders: PlatformOrder[]
): PlatformOrder[] {
  if (!user) return [];
  return orders.filter(
    (o) =>
      o.customerId === user.id &&
      o.status !== 'delivered' &&
      o.status !== 'cancelled'
  );
}

function getDriverAvailableOrders(orders: PlatformOrder[]): PlatformOrder[] {
  return orders.filter(
    (o) =>
      !o.driverId &&
      !isStorePickupOrder(o) &&
      (o.status === 'awaiting_driver' || o.status === 'merchant_confirmed') &&
      o.paymentVerificationStatus !== 'pending_transfer_check' &&
      o.paymentVerificationStatus !== 'rejected'
  );
}

function getDriverAssignedActiveOrders(
  user: PlatformUser | null | undefined,
  orders: PlatformOrder[]
): PlatformOrder[] {
  if (!user) return [];
  return orders.filter(
    (o) =>
      o.driverId === user.id &&
      o.status !== 'delivered' &&
      o.status !== 'cancelled'
  );
}

function getMerchantOwnedStoreIds(
  user: PlatformUser | null | undefined,
  stores: StoreVendor[]
): Set<string> {
  if (!user) return new Set();
  return new Set(
    stores.filter((s) => s.ownerId === user.id).map((s) => s.id)
  );
}

function getMerchantPendingOrders(
  user: PlatformUser | null | undefined,
  orders: PlatformOrder[],
  stores: StoreVendor[]
): PlatformOrder[] {
  if (!user) return [];
  const owned = getMerchantOwnedStoreIds(user, stores);
  if (owned.size === 0 && user.role !== 'admin') return [];
  return orders.filter((o) => {
    if (o.status !== 'pending_review' && o.status !== 'merchant_confirmed') {
      return false;
    }
    return user.role === 'admin' || owned.has(o.storeId);
  });
}

export function getAuthorizedTasksForSection(
  section: CharacterSectionKey,
  user: PlatformUser | null | undefined,
  snapshot: LiveCharacterSnapshot
): LiveExecutableTask[] {
  const overrides = snapshot.roleEntryOverrides;
  const can = (perm: PermissionKey) => hasPermission(user, perm, overrides);

  if (!user) {
    if (section === 'auth' || section === 'pending') {
      return [];
    }
    return [
      {
        id: 'guest-open-auth',
        labelAr: 'تسجيل الدخول لتنفيذ المهام',
        descriptionAr: 'افتح تسجيل الدخول لتفعيل المحاورة المباشرة وتنفيذ المهام حسب حسابك.',
        kind: 'open_auth',
        tone: 'primary',
      },
    ];
  }

  if (user.accountStatus !== 'active') {
    return [
      {
        id: 'pending-refresh',
        labelAr: 'تحديث حالة الحساب',
        descriptionAr: 'تحقق من آخر حالة لمراجعة حسابك الآن.',
        kind: 'refresh_state',
        tone: 'primary',
      },
    ];
  }

  const tasks: LiveExecutableTask[] = [];
  const customerActive = getCustomerActiveOrders(user, snapshot.orders);
  const driverAvailable = getDriverAvailableOrders(snapshot.orders);
  const driverAssigned = getDriverAssignedActiveOrders(user, snapshot.orders);
  const merchantPending = getMerchantPendingOrders(user, snapshot.orders, snapshot.stores);

  if (section === 'driver' && can('driver_portal')) {
    if (driverAvailable.length > 0) {
      const next = driverAvailable[0];
      tasks.push({
        id: `driver-accept-${next.id}`,
        labelAr: `قبول الطلب #${next.trackingCode || next.id.slice(-4)}`,
        descriptionAr: `قبول مباشر للطلب الجاهز وإسناده لحسابك (${next.dropoffGovernorate || ''}).`,
        kind: 'accept_order',
        requiredPermission: 'driver_portal',
        orderId: next.id,
        orderStatus: 'driver_assigned',
        tone: 'primary',
      });
    }
    if (driverAssigned.length > 0) {
      const active = driverAssigned[0];
      tasks.push({
        id: `driver-inspect-${active.id}`,
        labelAr: `تتبع مهمتي #${active.trackingCode || active.id.slice(-4)}`,
        descriptionAr: 'افتح تفاصيل المهمة النشطة ورمز التسليم مباشرة.',
        kind: 'inspect_order',
        requiredPermission: 'driver_portal',
        orderId: active.id,
        tone: 'amber',
      });
    }
    tasks.push({
      id: 'driver-refresh',
      labelAr: 'تحديث الطلبات المتاحة',
      descriptionAr: 'إعادة مزامنة قائمة الطلبات الجاهزة والعهدة النقدية الآن.',
      kind: 'refresh_state',
      requiredPermission: 'driver_portal',
      tone: 'neutral',
    });
    return tasks;
  }

  if ((section === 'merchant' || section === 'business') && can('merchant_portal')) {
    if (merchantPending.length > 0) {
      const nextOrder = merchantPending[0];
      const isAwaitingConfirm = nextOrder.status === 'pending_review';
      const pickup = isStorePickupOrder(nextOrder);
      tasks.push({
        id: `merchant-act-${nextOrder.id}`,
        labelAr: isAwaitingConfirm
          ? `تأكيد الطلب #${nextOrder.trackingCode || nextOrder.id.slice(-4)}`
          : pickup
          ? `تجهيز استلام #${nextOrder.trackingCode || nextOrder.id.slice(-4)}`
          : `جاهز للكابتن #${nextOrder.trackingCode || nextOrder.id.slice(-4)}`,
        descriptionAr: isAwaitingConfirm
          ? 'تأكيد مباشر للطلب لبدء التجهيز دون مغادرة الشاشة.'
          : pickup
          ? 'تحديد الطلب جاهزاً لاستلام العميل من المتجر مباشرة.'
          : 'تحديد الطلب جاهزاً لإرساله إلى السائقين.',
        kind: isAwaitingConfirm ? 'confirm_order' : 'mark_ready',
        requiredPermission: 'merchant_portal',
        orderId: nextOrder.id,
        orderStatus: isAwaitingConfirm
          ? 'merchant_confirmed'
          : pickup
          ? 'merchant_confirmed'
          : 'awaiting_driver',
        tone: 'primary',
      });
    }
    if (section === 'merchant' && can('business_erp')) {
      tasks.push({
        id: 'go-business',
        labelAr: 'افتح المحاسبة والأعمال',
        descriptionAr: 'انتقل مباشرة لتقارير الأرباح والمخزون والفواتير.',
        kind: 'navigate',
        requiredPermission: 'business_erp',
        targetSection: 'business',
        tone: 'amber',
      });
    } else if (section === 'business') {
      tasks.push({
        id: 'go-merchant',
        labelAr: 'العودة لتجهيز الطلبات',
        descriptionAr: 'ارجع لإدارة المنتجات وتجهيز الطلبات الجديدة.',
        kind: 'navigate',
        requiredPermission: 'merchant_portal',
        targetSection: 'merchant',
        tone: 'amber',
      });
    }
    tasks.push({
      id: 'merchant-refresh',
      labelAr: 'تحديث بيانات المتجر',
      descriptionAr: 'مزامنة الطلبات الجديدة والمخزون فوراً.',
      kind: 'refresh_state',
      requiredPermission: 'merchant_portal',
      tone: 'neutral',
    });
    return tasks;
  }

  if (section === 'admin' && can('admin_dashboard')) {
    tasks.push({
      id: 'admin-ops',
      labelAr: 'العمليات الحية',
      descriptionAr: 'افتح متابعة الطلبات الحية والسائقين الآن.',
      kind: 'admin_tab',
      requiredPermission: 'admin_dashboard',
      adminTab: 'operations',
      tone: 'primary',
    });
    if (can('approve_accounts')) {
      const pendingCount = snapshot.pendingApprovalsCount || 0;
      tasks.push({
        id: 'admin-users',
        labelAr: pendingCount > 0 ? `طلبات التفعيل (${pendingCount})` : 'إدارة المستخدمين',
        descriptionAr: 'انتقل مباشرة لمراجعة الحسابات والصلاحيات.',
        kind: 'admin_tab',
        requiredPermission: 'approve_accounts',
        adminTab: 'users',
        tone: pendingCount > 0 ? 'amber' : 'neutral',
      });
    }
    if (can('manage_moderation')) {
      tasks.push({
        id: 'admin-disputes',
        labelAr: 'مركز النزاعات',
        descriptionAr: 'مراجعة الشكاوى والنزاعات المفتوحة وحسمها.',
        kind: 'admin_tab',
        requiredPermission: 'manage_moderation',
        adminTab: 'disputes',
        tone: 'neutral',
      });
    }
    tasks.push({
      id: 'admin-refresh',
      labelAr: 'تحديث شامل للوحة',
      descriptionAr: 'مزامنة فورية لجميع مؤشرات المنصة.',
      kind: 'refresh_state',
      requiredPermission: 'admin_dashboard',
      tone: 'neutral',
    });
    return tasks;
  }

  if (section === 'craftsman' && can('craftsman_portal')) {
    tasks.push({
      id: 'craft-refresh',
      labelAr: 'تحديث طلبات الصيانة',
      descriptionAr: 'جلب أحدث طلبات العملاء وعروض الأسعار.',
      kind: 'refresh_state',
      requiredPermission: 'craftsman_portal',
      tone: 'primary',
    });
    if (can('track_orders')) {
      tasks.push({
        id: 'craft-track',
        labelAr: 'متابعة الطلبات',
        descriptionAr: 'افتح قائمة الطلبات المرتبطة بحسابك.',
        kind: 'navigate',
        requiredPermission: 'track_orders',
        targetSection: 'tracking',
        tone: 'neutral',
      });
    }
    return tasks;
  }

  if ((section === 'medical' || section === 'doctor') && (can('medical_portal') || can('doctor_portal'))) {
    tasks.push({
      id: 'med-refresh',
      labelAr: 'تحديث جدول المواعيد',
      descriptionAr: 'مزامنة الحجوزات الجديدة وحالات المراجعين.',
      kind: 'refresh_state',
      tone: 'primary',
    });
    if (can('healthcare_directory')) {
      tasks.push({
        id: 'med-dir',
        labelAr: 'دليل الرعاية الصحية',
        descriptionAr: 'عرض المنشآت والعيادات المتاحة في المنصة.',
        kind: 'navigate',
        requiredPermission: 'healthcare_directory',
        targetSection: 'healthcare',
        tone: 'neutral',
      });
    }
    return tasks;
  }

  // Shared browsing / customer / discovery views
  if (section === 'storefront' && can('view_storefront')) {
    tasks.push({
      id: 'sf-search-honey',
      labelAr: 'ابحث عن عسل سدر',
      descriptionAr: 'تصفية المتجر الحي مباشرة لعرض منتجات العسل.',
      kind: 'search_live',
      requiredPermission: 'view_storefront',
      searchQuery: 'عسل',
      tone: 'neutral',
    });
  } else if (section === 'haraj' && can('haraj_market')) {
    tasks.push({
      id: 'hr-search-car',
      labelAr: 'ابحث عن سيارات',
      descriptionAr: 'تصفية إعلانات الحراج الحية مباشرة.',
      kind: 'search_live',
      requiredPermission: 'haraj_market',
      searchQuery: 'سيارة',
      tone: 'neutral',
    });
  } else if (section === 'real_estate' && can('real_estate_market')) {
    tasks.push({
      id: 're-search-apt',
      labelAr: 'ابحث عن شقق',
      descriptionAr: 'تصفية العروض العقارية الحية مباشرة.',
      kind: 'search_live',
      requiredPermission: 'real_estate_market',
      searchQuery: 'شقة',
      tone: 'neutral',
    });
  }

  if (customerActive.length > 0 && can('track_orders')) {
    const latest = customerActive[0];
    tasks.push({
      id: `cust-inspect-${latest.id}`,
      labelAr: `تابع طلبي #${latest.trackingCode || latest.id.slice(-4)}`,
      descriptionAr: 'الانتقال مباشرة لمتابعة خط سير الطلب ورمز الاستلام.',
      kind: 'inspect_order',
      requiredPermission: 'track_orders',
      orderId: latest.id,
      tone: 'primary',
    });
  } else if (section !== 'tracking' && can('track_orders')) {
    tasks.push({
      id: 'cust-tracking',
      labelAr: 'افتح طلباتي',
      descriptionAr: 'استعرض جميع طلباتك ورموز الاستلام النشطة.',
      kind: 'navigate',
      requiredPermission: 'track_orders',
      targetSection: 'tracking',
      tone: 'primary',
    });
  }

  if (section !== 'transport' && can('direct_transport')) {
    tasks.push({
      id: 'cust-transport',
      labelAr: 'اطلب نقل مباشر',
      descriptionAr: 'انتقل لطلب كابتن لنقل غرض أو طرد بين المواقع.',
      kind: 'navigate',
      requiredPermission: 'direct_transport',
      targetSection: 'transport',
      tone: 'neutral',
    });
  }

  if (section === 'tracking') {
    tasks.push({
      id: 'tk-refresh',
      labelAr: 'تحديث مواقع الشحنات',
      descriptionAr: 'جلب آخر حالة لكل شحنة وسائق الآن.',
      kind: 'refresh_state',
      requiredPermission: 'track_orders',
      tone: 'amber',
    });
  }

  return tasks.slice(0, 4);
}

const SEARCH_PREFIX_REGEX =
  /^(?:ابحث(?:\s+لي)?\s+(?:عن|على|في)?|دور(?:\s+لي)?\s+(?:على|عن)?|ابغى|أبغى|اريد|أريد|اعرض(?:\s+لي)?|وريني|فرجني|جد(?:\s+لي)?|عندكم|في\s+عندكم|search(?:\s+for)?|find)\s+(.+)$/i;

export function parseDirectSearchIntent(rawText: string): string | null {
  const cleaned = rawText.trim().replace(/[؟?.!,،]+$/g, '').trim();
  if (cleaned.length < 3) return null;
  const match = cleaned.match(SEARCH_PREFIX_REGEX);
  if (!match || !match[1]) return null;
  const query = match[1].trim().slice(0, 60);
  if (query.length < 2) return null;
  return query;
}

export function buildLiveGreetingContext(
  section: CharacterSectionKey,
  user: PlatformUser | null | undefined,
  snapshot: LiveCharacterSnapshot,
  defaultGreeting: string
): string {
  // Rich guest greeting for storefront using live catalog numbers
  if (!user || user.accountStatus !== 'active') {
    if (section === 'storefront') {
      const offersCount = snapshot.offersCount || 0;
      const productsCount = snapshot.productsCount || 0;
      if (offersCount > 0) {
        return `أهلاً بك في كنز اليمن! يوجد الآن ${offersCount} ${offersCount === 1 ? 'عرض فلاش' : 'عروض فلاش'} و${productsCount} منتج جاهز للتسوق. قل اسم أي منتج أو قل «وريني العروض»!`;
      }
      if (productsCount > 0) {
        return `أهلاً بك! لديك الآن ${productsCount} منتج من متاجر اليمن الموثقة. قل لي ماذا تبحث عنه أو اختر محافظتك وسأرافقك صوتياً!`;
      }
    }
    return defaultGreeting;
  }

  const overrides = snapshot.roleEntryOverrides;
  const can = (perm: PermissionKey) => hasPermission(user, perm, overrides);
  const firstName = (user.name || '').trim().split(/\s+/)[0] || 'بك';

  if (section === 'driver' && can('driver_portal')) {
    const avail = getDriverAvailableOrders(snapshot.orders).length;
    const assigned = getDriverAssignedActiveOrders(user, snapshot.orders).length;
    const custodyPct =
      snapshot.driverWallet && snapshot.driverWallet.creditLimit > 0
        ? Math.round(
            (snapshot.driverWallet.currentCashCustody /
              snapshot.driverWallet.creditLimit) *
              100
          )
        : null;
    const custodyNote = custodyPct !== null ? ` وعهدتك ${custodyPct}% من السقف` : '';
    if (avail > 0) {
      return `يا ${firstName}، لديك الآن ${avail} ${avail === 1 ? 'طلب جاهز' : 'طلبات جاهزة'} للانطلاق و${assigned} مهمة نشطة${custodyNote}. قل «اقبل الطلب» لأقبله لك فوراً!`;
    }
    return `يا ${firstName}، تتابع ${assigned} مهمة نشطة حالياً${custodyNote}. يمكنك تحديث القائمة أو التحدث معي مباشرة.`;
  }

  if ((section === 'merchant' || section === 'business') && can('merchant_portal')) {
    const pending = getMerchantPendingOrders(user, snapshot.orders, snapshot.stores).length;
    if (pending > 0) {
      return `أهلاً يا ${firstName}، لديك ${pending} ${pending === 1 ? 'طلب بانتظار' : 'طلبات بانتظار'} التأكيد أو التجهيز الآن. قل «أكد الطلب» وسأنفذه معك مباشرة!`;
    }
    return `أهلاً يا ${firstName}، متجرك مستقر الآن ولا توجد طلبات معلقة. قل «افتح المحاسبة» أو اسألني عن أي مهمة.`;
  }

  if (section === 'admin' && can('admin_dashboard')) {
    const activeOrders = snapshot.orders.filter(
      (o) => o.status !== 'delivered' && o.status !== 'cancelled'
    ).length;
    const pendingUsers = snapshot.pendingApprovalsCount || 0;
    return `مرحباً ${firstName}، تتابع الآن ${activeOrders} طلباً نشطاً${pendingUsers > 0 ? ` و${pendingUsers} حساب بانتظار التفعيل` : ''}. قل لي أي قسم أو مهمة أنفذها مباشرة!`;
  }

  if (section === 'tracking' || section === 'storefront' || section === 'easy_mode') {
    const active = getCustomerActiveOrders(user, snapshot.orders).length;
    const offers = snapshot.offersCount || 0;
    const cartCount = snapshot.cartCount || 0;
    if (active > 0) {
      return `أهلاً يا ${firstName}! لديك الآن ${active} ${active === 1 ? 'طلب نشط' : 'طلبات نشطة'}${cartCount > 0 ? ` و${cartCount} في السلة` : ''}. قل «وين طلبي» أو ابحث بصوتك عن أي منتج!`;
    }
    if (cartCount > 0) {
      return `أهلاً يا ${firstName}! لديك ${cartCount} منتجات في السلة جاهزة للإتمام. قل «افتح السلة» أو أكمل التسوق معي!`;
    }
    if (offers > 0 && section === 'storefront') {
      return `أهلاً يا ${firstName}! توجد الآن ${offers} عروض حية في المتجر. قل «أفضل العروض» أو اسم المنتج الذي تحتاجه!`;
    }
  }

  return defaultGreeting;
}

export function buildFallbackCoBrowseReply(
  section: CharacterSectionKey,
  text: string,
  user: PlatformUser | null | undefined,
  snapshot: LiveCharacterSnapshot
): string {
  const searchQuery = parseDirectSearchIntent(text);
  if (searchQuery) {
    return `بحثت لك مباشرة داخل الواجهة عن «${searchQuery}». تصفح النتائج المعروضة أو قل «رتب بالأقل سعراً».`;
  }
  if (/(سعر التوصيل|كم التوصيل|رسوم الشحن|الشحن)/.test(text)) {
    return 'نحسب سعر التوصيل تلقائياً حسب محافظة كل متجر، وإن طلبت من أكثر من محافظة نفصل لك السائق والتكلفة لكل منتج بوضوح.';
  }
  if (/(عروض|خصم|تخفيض|فلاش)/.test(text)) {
    const count = snapshot.offersCount || 0;
    if (count > 0 && snapshot.topOfferTitle) {
      return `يوجد الآن ${count} عروض حية، أبرزها «${snapshot.topOfferTitle}»${snapshot.topOfferPrice ? ` بسعر ${Math.round(snapshot.topOfferPrice)} ريال` : ''}.`;
    }
    return 'يمكنك استكشاف العروض الحالية أو قل «رتب بالأقل سعراً» لأظهر لك أفضل الأسعار فوراً.';
  }
  if (/(ارخص|أرخص|اقل سعر|أقل سعر)/.test(text)) {
    if (snapshot.cheapestProductTitle) {
      return `أرخص منتج ظاهر حالياً هو «${snapshot.cheapestProductTitle}»${snapshot.cheapestProductPrice ? ` بسعر ${Math.round(snapshot.cheapestProductPrice)} ريال` : ''}.`;
    }
    return 'قل «رتب بالأقل سعراً» وسأرتب لك القائمة من الأرخص للأعلى فوراً.';
  }
  if (!user) {
    return 'أنا معك مباشرة في التصفح! قل اسم أي منتج للبحث، أو «افتح الحراج» أو «العقارات» أو «أفضل العروض» وسأنفذه فوراً.';
  }
  const tasks = getAuthorizedTasksForSection(section, user, snapshot);
  if (tasks.length > 0) {
    return `حاضر! يمكنك أن تقول «${tasks[0].labelAr}» أو اسم أي منتج أو قسم وسأنفذه لك فوراً.`;
  }
  return 'أنا معك مباشرة بالصوت في هذه الواجهة. قل اسم أي منتج أو قسم أو مهمة وسأنفذها لك فوراً.';
}

export type VoiceCommandMatch =
  | { type: 'stop' }
  | { type: 'search'; query: string }
  | { type: 'speed'; delta: number }
  | { type: 'task'; task: LiveExecutableTask };

const PUBLIC_GUEST_SECTIONS = new Set<PlatformSectionId>([
  'storefront',
  'haraj',
  'real_estate',
  'healthcare',
  'jobs',
]);

const KNOWN_GOVERNORATES = [
  'أمانة العاصمة',
  'صنعاء',
  'عدن',
  'تعز',
  'الحديدة',
  'حضرموت',
  'إب',
  'ذمار',
  'حجة',
  'لحج',
  'أبين',
  'شبوة',
  'مأرب',
  'المهرة',
  'صعدة',
  'عمران',
  'الضالع',
  'البيضاء',
  'المحويت',
  'الجوف',
  'ريمة',
  'سقطرى',
];

export function matchVoiceTaskCommand(
  rawText: string,
  section: CharacterSectionKey,
  user: PlatformUser | null | undefined,
  snapshot: LiveCharacterSnapshot
): VoiceCommandMatch | null {
  const text = rawText.trim().replace(/[؟?.!,،]+$/g, '').trim();
  if (text.length < 2) return null;

  // Voice stop command
  if (/^(توقف|اسكت|أصمت|اصمت|خلاص|يكفي|وقف|stop|quiet|mute)$/i.test(text)) {
    return { type: 'stop' };
  }

  // Voice speech speed controls
  if (/(اسرع|أسرع|سرع الصوت|بسرعة أكبر)/.test(text)) {
    return { type: 'speed', delta: 0.12 };
  }
  if (/(ابطئ|أبطئ|خفف السرعة|تكلم ببطء)/.test(text)) {
    return { type: 'speed', delta: -0.12 };
  }

  // Live shopping commands (checked BEFORE generic search prefix like "وريني"!)
  if (/(كم في السلة|اجمالي السلة|إجمالي السلة|وش في السلة|ماذا في السلة|عدد السلة)/.test(text)) {
    return {
      type: 'task',
      task: {
        id: 'voice-read-cart',
        labelAr: 'ملخص السلة',
        descriptionAr: 'قراءة عدد المنتجات في السلة',
        kind: 'read_cart_summary',
      },
    };
  }

  if (/(افتح السلة|وريني السلة|عرض السلة|أكمل الطلب|اكمل الطلب|اتمم الشراء|أتمم الشراء)/.test(text)) {
    return {
      type: 'task',
      task: {
        id: 'voice-open-cart',
        labelAr: 'فتح السلة',
        descriptionAr: 'فتح سلة المشتريات مباشرة',
        kind: 'open_cart',
      },
    };
  }

  if (/(أفضل العروض|افضل العروض|عروض الفلاش|وريني العروض|اعرض العروض|وش في عروض|في عروض)/.test(text)) {
    return {
      type: 'task',
      task: {
        id: 'voice-show-offers',
        labelAr: 'عرض العروض الحالية',
        descriptionAr: 'فتح وتصفية العروض والخصومات',
        kind: 'show_offers',
      },
    };
  }

  if (/(أقل سعرا|اقل سعرا|الأقل سعراً|الاقل سعرا|أرخص منتج|ارخص منتج|من الأرخص|رتب بالأرخص)/.test(text)) {
    return {
      type: 'task',
      task: {
        id: 'voice-sort-price-asc',
        labelAr: 'الأقل سعراً',
        descriptionAr: 'ترتيب المنتجات من الأقل سعراً',
        kind: 'sort_results',
        sortMode: 'price_asc',
      },
    };
  }

  if (/(الأعلى تقييماً|الاعلى تقييما|أفضل تقييم|افضل تقييم|رتب بالتقييم)/.test(text)) {
    return {
      type: 'task',
      task: {
        id: 'voice-sort-rating',
        labelAr: 'الأعلى تقييماً',
        descriptionAr: 'ترتيب المنتجات حسب أعلى تقييم',
        kind: 'sort_results',
        sortMode: 'rating',
      },
    };
  }

  if (/(الأقرب مني|الاقرب مني|الأقرب لموقعي|القريب مني)/.test(text)) {
    return {
      type: 'task',
      task: {
        id: 'voice-sort-nearest',
        labelAr: 'الأقرب لموقعي',
        descriptionAr: 'ترتيب المتاجر الأقرب لموقعك',
        kind: 'sort_results',
        sortMode: 'nearest',
      },
    };
  }

  // Live co-browsing search
  const searchQuery = parseDirectSearchIntent(text);
  if (searchQuery) {
    return { type: 'search', query: searchQuery };
  }

  // Governorate live filter command
  if (/(محافظة|فلتر|في|اختر|من)\s/.test(text) || KNOWN_GOVERNORATES.some((g) => text === g)) {
    for (const gov of KNOWN_GOVERNORATES) {
      const normalizedText = text.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
      const normalizedGov = gov.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
      if (normalizedText.includes(normalizedGov)) {
        return {
          type: 'task',
          task: {
            id: `voice-gov-${gov}`,
            labelAr: gov,
            descriptionAr: `تصفية النتائج داخل محافظة ${gov}`,
            kind: 'select_governorate',
            governorateName: gov,
          },
        };
      }
    }
  }

  const overrides = snapshot.roleEntryOverrides;
  const can = (perm: PermissionKey) => hasPermission(user, perm, overrides);
  const sectionTasks = getAuthorizedTasksForSection(section, user, snapshot);

  // Direct order actions (strictly permission checked via sectionTasks + hasPermission)
  if (/(اقبل|إقبل|استلم|خذ).*(طلب|مهمة|شحنة)|قبول الطلب/.test(text)) {
    const task = sectionTasks.find((t) => t.kind === 'accept_order');
    if (task) return { type: 'task', task };
  }

  if (/(أكد|اكد|تأكيد|وافق).*(طلب)/.test(text)) {
    const task = sectionTasks.find((t) => t.kind === 'confirm_order');
    if (task) return { type: 'task', task };
  }

  if (/(جاهز|جهز).*(طلب|للكابتن|للسائق|للاستلام)/.test(text)) {
    const task = sectionTasks.find((t) => t.kind === 'mark_ready');
    if (task) return { type: 'task', task };
  }

  // Refresh command
  if (/(حدث|حدّث|تحديث|اعمل تحديث|مزامنة)/.test(text)) {
    return {
      type: 'task',
      task: {
        id: 'voice-refresh',
        labelAr: 'تحديث البيانات',
        descriptionAr: 'تحديث البيانات الحية',
        kind: 'refresh_state',
      },
    };
  }

  // Login command for guests
  if (!user && /(سجل دخول|تسجيل الدخول|دخول)/.test(text)) {
    return {
      type: 'task',
      task: {
        id: 'voice-auth',
        labelAr: 'تسجيل الدخول',
        descriptionAr: 'فتح تسجيل الدخول',
        kind: 'open_auth',
      },
    };
  }

  // Admin tabs (strictly permission checked)
  if (can('admin_dashboard')) {
    if (/(العمليات الحية|عمليات حية)/.test(text)) {
      return {
        type: 'task',
        task: {
          id: 'voice-admin-ops',
          labelAr: 'العمليات الحية',
          descriptionAr: 'فتح العمليات الحية',
          kind: 'admin_tab',
          requiredPermission: 'admin_dashboard',
          adminTab: 'operations',
        },
      };
    }
    if (/(النزاعات|الشكاوى|خلاف)/.test(text) && can('manage_moderation')) {
      return {
        type: 'task',
        task: {
          id: 'voice-admin-disputes',
          labelAr: 'مركز النزاعات',
          descriptionAr: 'فتح مركز النزاعات',
          kind: 'admin_tab',
          requiredPermission: 'manage_moderation',
          adminTab: 'disputes',
        },
      };
    }
    if (/(طلبات التفعيل|المستخدمين|الحسابات المعلقة)/.test(text) && can('approve_accounts')) {
      return {
        type: 'task',
        task: {
          id: 'voice-admin-users',
          labelAr: 'إدارة المستخدمين',
          descriptionAr: 'فتح مراجعة الحسابات',
          kind: 'admin_tab',
          requiredPermission: 'approve_accounts',
          adminTab: 'users',
        },
      };
    }
  }

  // Order tracking
  if (/(تابع طلبي|وين طلبي|أين طلبي|طلباتي|التتبع|تتبع)/.test(text)) {
    const inspect = sectionTasks.find((t) => t.kind === 'inspect_order');
    if (inspect) return { type: 'task', task: inspect };
    if (can('track_orders')) {
      return {
        type: 'task',
        task: {
          id: 'voice-nav-tracking',
          labelAr: 'طلباتي',
          descriptionAr: 'فتح تتبع الطلبات',
          kind: 'navigate',
          requiredPermission: 'track_orders',
          targetSection: 'tracking',
        },
      };
    }
  }

  const navMap: Array<{
    regex: RegExp;
    target: PlatformSectionId;
    label: string;
    perm?: PermissionKey;
  }> = [
    { regex: /(افتح المتجر|المتجر|السوق|الرئيسية|تسوق)/, target: 'storefront', label: 'المتجر', perm: 'view_storefront' },
    { regex: /(الحراج|مزاد|المزادات|بيع وشراء)/, target: 'haraj', label: 'الحراج', perm: 'haraj_market' },
    { regex: /(العقار|العقارات|شقق|أراضي)/, target: 'real_estate', label: 'العقارات', perm: 'real_estate_market' },
    { regex: /(النقل المباشر|نقل غرض|افتح النقل|مشوار)/, target: 'transport', label: 'النقل المباشر', perm: 'direct_transport' },
    { regex: /(الرعاية الصحية|الأطباء|العيادات|المستشفيات|صحة)/, target: 'healthcare', label: 'الرعاية الصحية', perm: 'healthcare_directory' },
    { regex: /(الوظائف|وظيفة|توظيف)/, target: 'jobs', label: 'الوظائف', perm: 'jobs_board' },
    { regex: /(المحاسبة|الأعمال|الأرباح|المالية)/, target: 'business', label: 'الأعمال والمحاسبة', perm: 'business_erp' },
    { regex: /(بوابة التاجر|متجري|تجهيز الطلبات)/, target: 'merchant', label: 'بوابة التاجر', perm: 'merchant_portal' },
    { regex: /(بوابة السائق|الكابتن|مهام التوصيل)/, target: 'driver', label: 'بوابة السائق', perm: 'driver_portal' },
    { regex: /(لوحة التحكم|الإدارة|الأدمن)/, target: 'admin', label: 'لوحة التحكم', perm: 'admin_dashboard' },
    { regex: /(بوابة الحرفي|الحرفيين|الصيانة)/, target: 'craftsman', label: 'بوابة الحرفيين', perm: 'craftsman_portal' },
    { regex: /(بوابة الطبيب|استشاراتي)/, target: 'doctor', label: 'بوابة الطبيب', perm: 'doctor_portal' },
  ];

  for (const item of navMap) {
    if (!item.regex.test(text)) continue;
    const isGuestPublic = !user && PUBLIC_GUEST_SECTIONS.has(item.target);
    if (isGuestPublic || !item.perm || can(item.perm)) {
      return {
        type: 'task',
        task: {
          id: `voice-nav-${item.target}`,
          labelAr: item.label,
          descriptionAr: `الانتقال إلى ${item.label}`,
          kind: 'navigate',
          requiredPermission: isGuestPublic ? undefined : item.perm,
          targetSection: item.target,
        },
      };
    }
  }

  return null;
}
