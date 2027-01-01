import type {
  DirectTransportRequest,
  DriverWallet,
  PlatformOrder,
  PlatformSectionId,
  PlatformUser,
  StoreVendor,
  TransportDriverBid,
} from '../types/platform';

export interface LogisticsHubSummary {
  // Store delivery orders
  availableOrdersCount: number;
  activeDeliveryOrdersCount: number;
  deliveredOrdersCount: number;
  storePickupOrdersCount: number;
  disputedOrdersCount: number;

  // Direct transport & rides
  openTransportCount: number;
  activeTransportCount: number;
  completedTransportCount: number;
  cancelledTransportCount: number;
  passengerTransportCount: number;
  cargoTransportCount: number;
  pendingBidsCount: number;

  // Fleet & stores
  onlineDriversCount: number;
  busyDriversCount: number;
  idleDriversCount: number;
  codWarningDriversCount: number;
  codBlockedDriversCount: number;
  openStoresCount: number;
  totalStoresCount: number;

  // Combined live workload
  totalActiveJobsCount: number;
}

export interface PlatformDevelopmentItem {
  id: string;
  categoryAr: string;
  titleAr: string;
  summaryAr: string;
  actionLabelAr: string;
  targetAdminTab?: 'live_ops' | 'reconciliation' | 'finance' | 'catalog' | 'dev_notes';
  targetSection?: PlatformSectionId;
  visualKey: 'driverHero' | 'deliveryBox' | 'transportPassenger' | 'transportCargo' | 'expressMoto' | 'adminFleet';
}

export const LATEST_PLATFORM_DEVELOPMENTS: PlatformDevelopmentItem[] = [
  {
    id: 'driver_delivery_3d',
    categoryAr: 'السائق والتوصيل',
    titleAr: 'بوابة الكابتن والتوصيل السريع بواجهة 3D مبسطة',
    summaryAr:
      'تم تبسيط قبول طلبات المتاجر والطرود مع بطاقات وصول سريعة، متابعة سقف العهدة النقدية، مسح رمز الاستلام/التسليم (QR)، والبث الحي للموقع.',
    actionLabelAr: 'فتح بوابة السائق',
    targetSection: 'driver',
    visualKey: 'driverHero',
  },
  {
    id: 'transport_portal_3d',
    categoryAr: 'النقل والمشاوير',
    titleAr: 'بوابة النقل المباشر للركاب والبضائع بصور 3D متحركة',
    summaryAr:
      'تم فصل ووضوح مسارات نقل الركاب، الشحن والبضائع، الشاحنات الثقيلة، والدباب السريع مع تحديث صور المركبات وربط المزايدة والتسعير الفوري مباشرة بالكباتن.',
    actionLabelAr: 'فتح بوابة النقل',
    targetSection: 'transport',
    visualKey: 'transportPassenger',
  },
  {
    id: 'admin_fleet_live',
    categoryAr: 'لوحة التحكم والعمليات',
    titleAr: 'مركز العمليات الموحد للتوصيل والنقل المباشر',
    summaryAr:
      'تم ربط رحلات النقل المباشر وعروض أسعار السائقين جنباً إلى جنب مع طلبات المتاجر الحية وحالة الكباتن والمحافظات في شاشة واحدة.',
    actionLabelAr: 'فتح العمليات الحية',
    targetAdminTab: 'live_ops',
    visualKey: 'adminFleet',
  },
  {
    id: 'accounting_invoices_v2',
    categoryAr: 'المحاسبة والفواتير',
    titleAr: 'نظام المحاسبة القطاعي والفواتير متعددة طرق العرض',
    summaryAr:
      'دعم 8 قطاعات متاجر، بدء الإدخال بالباركود، 4 طرق عرض لفاتورة البيع والشراء، تعديل السعر والكميات العشرية، وحاسبة الباقي النقدي واختصارات لوحة المفاتيح.',
    actionLabelAr: 'فتح بوابة الأعمال',
    targetSection: 'business',
    visualKey: 'deliveryBox',
  },
  {
    id: 'wallet_reconciliation_cod',
    categoryAr: 'المالية والمطابقة',
    titleAr: 'ضبط العهد النقدية ومطابقة المحافظ والتحويلات',
    summaryAr:
      'متابعة سقف العهدة لكل كابتن مع تنبيه استباقي، دعم الدفع عبر الكريمي وسبأ كاش، وتوثيق توريدات التحصيل والمحافظ إلكترونياً.',
    actionLabelAr: 'فتح المطابقة المالية',
    targetAdminTab: 'reconciliation',
    visualKey: 'transportCargo',
  },
];

const ACTIVE_TRANSPORT_STATUSES = new Set<DirectTransportRequest['status']>([
  'driver_assigned',
  'picked_up',
  'in_transit',
]);

export function computeLogisticsHubSummary(params: {
  orders: PlatformOrder[];
  transportRequests: DirectTransportRequest[];
  transportBids?: TransportDriverBid[];
  users: PlatformUser[];
  stores: StoreVendor[];
  driverWallets?: DriverWallet[];
}): LogisticsHubSummary {
  const {
    orders,
    transportRequests,
    transportBids = [],
    users,
    stores,
    driverWallets = [],
  } = params;

  let availableOrdersCount = 0;
  let activeDeliveryOrdersCount = 0;
  let deliveredOrdersCount = 0;
  let storePickupOrdersCount = 0;
  let disputedOrdersCount = 0;

  const busyDriverIds = new Set<string>();

  for (const order of orders) {
    if (order.disputeStatus === 'open') {
      disputedOrdersCount += 1;
    }
    if (order.fulfillmentMode === 'pickup') {
      storePickupOrdersCount += 1;
    }
    if (order.status === 'delivered') {
      deliveredOrdersCount += 1;
      continue;
    }
    if (order.status === 'cancelled') {
      continue;
    }
    activeDeliveryOrdersCount += 1;
    if (
      !order.driverId &&
      order.fulfillmentMode !== 'pickup' &&
      (order.status === 'awaiting_driver' ||
        order.status === 'merchant_confirmed' ||
        order.status === 'pending_review')
    ) {
      availableOrdersCount += 1;
    }
    if (order.driverId) {
      busyDriverIds.add(order.driverId);
    }
  }

  let openTransportCount = 0;
  let activeTransportCount = 0;
  let completedTransportCount = 0;
  let cancelledTransportCount = 0;
  let passengerTransportCount = 0;
  let cargoTransportCount = 0;

  const openRequestIds = new Set<string>();

  for (const req of transportRequests) {
    if (req.transportType === 'passenger') {
      passengerTransportCount += 1;
    } else {
      cargoTransportCount += 1;
    }

    if (req.status === 'open') {
      openTransportCount += 1;
      openRequestIds.add(req.id);
    } else if (ACTIVE_TRANSPORT_STATUSES.has(req.status)) {
      activeTransportCount += 1;
      if (req.driverId) {
        busyDriverIds.add(req.driverId);
      }
    } else if (req.status === 'delivered') {
      completedTransportCount += 1;
    } else if (req.status === 'cancelled') {
      cancelledTransportCount += 1;
    }
  }

  const pendingBidsCount = transportBids.filter(
    (b) => b.status === 'pending' && openRequestIds.has(b.requestId)
  ).length;

  const onlineDrivers = users.filter(
    (u) => u.role === 'driver' && u.accountStatus === 'active' && u.isOnline !== false
  );
  const onlineDriversCount = onlineDrivers.length;
  let busyDriversCount = 0;
  for (const d of onlineDrivers) {
    if (busyDriverIds.has(d.id)) {
      busyDriversCount += 1;
    }
  }
  const idleDriversCount = Math.max(0, onlineDriversCount - busyDriversCount);

  let codWarningDriversCount = 0;
  let codBlockedDriversCount = 0;
  for (const w of driverWallets) {
    const limit = Math.max(0, w.creditLimit || 0);
    if (limit <= 0) continue;
    const ratio = (w.currentCashCustody || 0) / limit;
    if (ratio >= 1) {
      codBlockedDriversCount += 1;
    } else if (ratio >= 0.75) {
      codWarningDriversCount += 1;
    }
  }

  const totalStoresCount = stores.length;
  const openStoresCount = stores.filter((s) => s.isOpen !== false).length;

  return {
    availableOrdersCount,
    activeDeliveryOrdersCount,
    deliveredOrdersCount,
    storePickupOrdersCount,
    disputedOrdersCount,

    openTransportCount,
    activeTransportCount,
    completedTransportCount,
    cancelledTransportCount,
    passengerTransportCount,
    cargoTransportCount,
    pendingBidsCount,

    onlineDriversCount,
    busyDriversCount,
    idleDriversCount,
    codWarningDriversCount,
    codBlockedDriversCount,
    openStoresCount,
    totalStoresCount,

    totalActiveJobsCount:
      activeDeliveryOrdersCount + openTransportCount + activeTransportCount,
  };
}

export function filterTransportRequestsByGovernorate(
  requests: DirectTransportRequest[],
  selectedGovernorate: string,
  statusMode: 'live' | 'all' = 'live'
): DirectTransportRequest[] {
  return requests.filter((req) => {
    if (statusMode === 'live') {
      if (req.status !== 'open' && !ACTIVE_TRANSPORT_STATUSES.has(req.status)) {
        return false;
      }
    }
    if (selectedGovernorate && selectedGovernorate !== 'الكل') {
      return (
        req.pickupGovernorate === selectedGovernorate ||
        req.dropoffGovernorate === selectedGovernorate
      );
    }
    return true;
  });
}

export function countBidsForRequest(
  bids: TransportDriverBid[],
  requestId: string
): number {
  let count = 0;
  for (const bid of bids) {
    if (bid.requestId === requestId && bid.status === 'pending') {
      count += 1;
    }
  }
  return count;
}
