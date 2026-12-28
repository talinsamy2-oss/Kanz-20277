import type {
  OrderStatus,
  PlatformOrder,
  PlatformUser,
  StoreVendor,
} from '../types/platform';
import { isStorePickupOrder } from './commissionEngine';

export type OrderViewerRelation =
  | 'customer'
  | 'seller'
  | 'driver'
  | 'admin'
  | 'unrelated';

export type OrderStatusFilter = 'all' | 'active' | 'delivered' | 'cancelled';

export type OrderRelationFilter = 'all' | 'buying' | 'selling' | 'driving';

export interface OrderCounts {
  all: number;
  active: number;
  delivered: number;
  cancelled: number;
}

export interface OrderFilterOptions {
  statusFilter: OrderStatusFilter;
  searchQuery: string;
  relationFilter?: OrderRelationFilter;
}

export interface OrderProgressStep {
  id: 'received' | 'preparing' | 'on_the_way' | 'delivered';
  label: string;
}

export const SIMPLIFIED_PROGRESS_STEPS: OrderProgressStep[] = [
  { id: 'received', label: 'استلام الطلب' },
  { id: 'preparing', label: 'التجهيز والتأكيد' },
  { id: 'on_the_way', label: 'في الطريق إليك' },
  { id: 'delivered', label: 'تم التسليم' },
];

export const PICKUP_PROGRESS_STEPS: OrderProgressStep[] = [
  { id: 'received', label: 'استلام الطلب' },
  { id: 'preparing', label: 'التجهيز بالمتجر' },
  { id: 'on_the_way', label: 'جاهز للاستلام' },
  { id: 'delivered', label: 'تم الاستلام' },
];

export interface RoleFinancialSummaryLine {
  id: string;
  label: string;
  amount: number;
  tone?: 'default' | 'positive' | 'negative' | 'accent';
  emphasize?: boolean;
}

export interface RoleOrderFinancialView {
  heading: string;
  lines: RoleFinancialSummaryLine[];
  escrowMessage: string;
  escrowTone: 'safe' | 'warning' | 'danger' | 'neutral';
  showFourPartyAdminDetails: boolean;
}

export function isActiveOrderStatus(status: OrderStatus): boolean {
  return status !== 'delivered' && status !== 'cancelled';
}

export function getOwnedStoreIds(
  user: PlatformUser | null | undefined,
  stores: StoreVendor[]
): Set<string> {
  if (!user) return new Set();
  return new Set(
    stores.filter((s) => s.ownerId === user.id).map((s) => s.id)
  );
}

/**
 * Determines how the signed-in account relates to a specific order.
 * Unassigned marketplace pool orders are intentionally marked "unrelated"
 * so they never clutter a user's personal "My Orders" screen.
 */
export function resolveOrderViewerRelation(
  user: PlatformUser | null | undefined,
  order: PlatformOrder,
  stores: StoreVendor[]
): OrderViewerRelation {
  if (!user || user.accountStatus !== 'active') {
    return 'unrelated';
  }
  if (order.customerId === user.id) {
    return 'customer';
  }
  const ownedStoreIds = getOwnedStoreIds(user, stores);
  if (order.sellerUserId === user.id || ownedStoreIds.has(order.storeId)) {
    return 'seller';
  }
  if (order.driverId && order.driverId === user.id) {
    return 'driver';
  }
  if (user.role === 'admin' || user.role === 'staff') {
    return 'admin';
  }
  return 'unrelated';
}

/**
 * Returns only orders strictly relevant to the account owner in "My Orders".
 * Admins/staff can optionally inspect all platform orders via includeAllForAdmin.
 */
export function getScopedAccountOrders(
  user: PlatformUser | null | undefined,
  orders: PlatformOrder[],
  stores: StoreVendor[],
  includeAllForAdmin = false
): PlatformOrder[] {
  if (!user || user.accountStatus !== 'active') return [];

  const ownedStoreIds = getOwnedStoreIds(user, stores);
  const isAdminOrStaff = user.role === 'admin' || user.role === 'staff';

  const relevant = orders.filter((order) => {
    const isPersonalOrOwned =
      order.customerId === user.id ||
      order.sellerUserId === user.id ||
      ownedStoreIds.has(order.storeId) ||
      Boolean(order.driverId && order.driverId === user.id);

    if (isPersonalOrOwned) return true;
    return isAdminOrStaff && includeAllForAdmin;
  });

  return [...relevant].sort((a, b) => {
    const timeA = Date.parse(a.createdAt || a.updatedAt || '') || 0;
    const timeB = Date.parse(b.createdAt || b.updatedAt || '') || 0;
    return timeB - timeA;
  });
}

export function getAvailableRelationCounts(
  user: PlatformUser | null | undefined,
  orders: PlatformOrder[],
  stores: StoreVendor[]
): { buying: number; selling: number; driving: number } {
  let buying = 0;
  let selling = 0;
  let driving = 0;
  for (const order of orders) {
    const rel = resolveOrderViewerRelation(user, order, stores);
    if (rel === 'customer') buying += 1;
    else if (rel === 'seller') selling += 1;
    else if (rel === 'driver') driving += 1;
  }
  return { buying, selling, driving };
}

export function computeOrderCounts(orders: PlatformOrder[]): OrderCounts {
  let active = 0;
  let delivered = 0;
  let cancelled = 0;
  for (const o of orders) {
    if (o.status === 'delivered') delivered += 1;
    else if (o.status === 'cancelled') cancelled += 1;
    else active += 1;
  }
  return {
    all: orders.length,
    active,
    delivered,
    cancelled,
  };
}

export function filterAccountOrders(
  user: PlatformUser | null | undefined,
  orders: PlatformOrder[],
  stores: StoreVendor[],
  options: OrderFilterOptions
): PlatformOrder[] {
  const query = options.searchQuery.trim().toLowerCase();
  const relFilter = options.relationFilter || 'all';

  return orders.filter((order) => {
    if (options.statusFilter === 'active' && !isActiveOrderStatus(order.status)) {
      return false;
    }
    if (options.statusFilter === 'delivered' && order.status !== 'delivered') {
      return false;
    }
    if (options.statusFilter === 'cancelled' && order.status !== 'cancelled') {
      return false;
    }

    if (relFilter !== 'all') {
      const rel = resolveOrderViewerRelation(user, order, stores);
      if (relFilter === 'buying' && rel !== 'customer') return false;
      if (relFilter === 'selling' && rel !== 'seller') return false;
      if (relFilter === 'driving' && rel !== 'driver') return false;
    }

    if (query) {
      const itemTitles = order.items.map((it) => it.title).join(' ');
      const haystack = [
        order.trackingCode,
        order.storeName,
        order.dropoffDistrict,
        order.dropoffGovernorate,
        itemTitles,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

export function getSimplifiedProgressIndex(
  status: OrderStatus,
  isPickup = false
): number {
  if (isPickup) {
    switch (status) {
      case 'cancelled':
        return -1;
      case 'pending_review':
        return 0;
      case 'merchant_confirmed':
        return 1;
      case 'awaiting_driver':
      case 'driver_assigned':
      case 'picked_up':
      case 'in_transit':
        return 2;
      case 'delivered':
        return 3;
      default:
        return 0;
    }
  }
  switch (status) {
    case 'cancelled':
      return -1;
    case 'pending_review':
      return 0;
    case 'merchant_confirmed':
    case 'awaiting_driver':
      return 1;
    case 'driver_assigned':
    case 'picked_up':
    case 'in_transit':
      return 2;
    case 'delivered':
      return 3;
    default:
      return 0;
  }
}

export function getOrderProgressPercent(
  status: OrderStatus,
  fallbackProgress = 0
): number {
  if (status === 'cancelled') return 0;
  if (status === 'delivered') return 100;
  const clamped = Math.max(0, Math.min(95, Math.round(fallbackProgress || 0)));
  if (clamped > 0) return clamped;
  const idx = getSimplifiedProgressIndex(status);
  return idx === 0 ? 15 : idx === 1 ? 35 : idx === 2 ? 65 : 100;
}

export function formatOrderShortDateAr(isoDate?: string): string {
  if (!isoDate) return '';
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return '';
  try {
    return new Intl.DateTimeFormat('ar-YE-u-nu-latn', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleDateString('en-GB');
  }
}

/**
 * Produces strictly role-scoped financial lines so customers never see
 * platform commission, merchant net payout, or driver earnings, and merchants
 * never see driver private earnings.
 */
export function buildRoleOrderFinancialView(
  order: PlatformOrder,
  relation: OrderViewerRelation
): RoleOrderFinancialView {
  const f = order.financials;
  const isCodUnpaid = order.paymentMethod === 'cod' && !order.paidFromWallet;
  const isPendingTransfer =
    order.paymentVerificationStatus === 'pending_transfer_check';
  const isRejectedTransfer = order.paymentVerificationStatus === 'rejected';

  if (relation === 'seller') {
    const lines: RoleFinancialSummaryLine[] = [
      { id: 'subtotal', label: 'قيمة الأصناف', amount: f.orderSubtotal },
      {
        id: 'platform_fee',
        label: 'عمولة المنصة',
        amount: -Math.abs(f.platformOrderCommission),
        tone: 'negative',
      },
      {
        id: 'merchant_net',
        label: 'صافي مستحق متجرك',
        amount: f.merchantNetPayout,
        tone: 'positive',
        emphasize: true,
      },
    ];
    const escrowMessage =
      order.settlementStatus === 'refunded'
        ? 'تم إلغاء الطلب وإرجاع المبلغ للعميل.'
        : order.settlementStatus === 'verified' ||
            order.settlementStatus === 'transferred'
          ? 'تم تحويل مستحقات هذا الطلب إلى حسابك.'
          : isPendingTransfer
            ? 'بانتظار تأكيد الحوالة المالية من الإدارة قبل التسليم.'
            : 'يُحوّل صافي المستحق إلى حسابك بعد تأكيد العميل للاستلام.';
    return {
      heading: 'ملخص مستحقات متجرك',
      lines,
      escrowMessage,
      escrowTone:
        order.settlementStatus === 'refunded'
          ? 'neutral'
          : isPendingTransfer
            ? 'warning'
            : 'safe',
      showFourPartyAdminDetails: false,
    };
  }

  if (relation === 'driver') {
    const lines: RoleFinancialSummaryLine[] = [
      { id: 'delivery_fee', label: 'رسوم التوصيل', amount: f.deliveryFee },
      {
        id: 'driver_share_fee',
        label: 'عمولة التشغيل',
        amount: -Math.abs(f.platformDeliveryShare),
        tone: 'negative',
      },
      {
        id: 'driver_net',
        label: 'صافي أرباحك من التوصيلة',
        amount: f.driverNetEarnings,
        tone: 'positive',
        emphasize: true,
      },
    ];
    if (isCodUnpaid && order.status !== 'cancelled') {
      lines.push({
        id: 'cod_collect',
        label: 'المبلغ المطلوب تحصيله نقداً من العميل',
        amount: f.totalCustomerPayable,
        tone: 'accent',
      });
    }
    return {
      heading: 'ملخص أرباح التوصيل',
      lines,
      escrowMessage:
        order.settlementStatus === 'verified' ||
        order.settlementStatus === 'transferred'
          ? 'تم إضافة أرباح التوصيلة إلى محفظتك.'
          : isCodUnpaid
            ? 'تحصيل نقدي عند التسليم — لا تسلّم الطلب قبل التحقق.'
            : 'تُضاف أرباحك تلقائياً بعد إدخال رمز التسليم أو تأكيد العميل.',
      escrowTone: isCodUnpaid ? 'warning' : 'safe',
      showFourPartyAdminDetails: false,
    };
  }

  // Customer (default safest scope) and Admin (admin gets optional expandable 4-party view)
  const isPickup = isStorePickupOrder(order);
  const lines: RoleFinancialSummaryLine[] = [
    { id: 'subtotal', label: 'قيمة المنتجات', amount: f.orderSubtotal },
  ];
  if (f.discountAmount && f.discountAmount > 0) {
    lines.push({
      id: 'discount',
      label: 'خصم الكوبون',
      amount: -Math.abs(f.discountAmount),
      tone: 'positive',
    });
  }
  lines.push({
    id: 'delivery_fee',
    label: isPickup ? 'الاستلام من المتجر (بدون توصيل)' : 'رسوم التوصيل',
    amount: f.deliveryFee,
  });
  lines.push({
    id: 'total',
    label: 'الإجمالي النهائي',
    amount: f.totalCustomerPayable,
    tone: 'positive',
    emphasize: true,
  });

  let escrowMessage =
    'مبلغك محمي بالضمان حتى تستلم الطلب وتؤكد استلامك.';
  let escrowTone: RoleOrderFinancialView['escrowTone'] = 'safe';

  if (order.status === 'cancelled') {
    escrowMessage =
      order.settlementStatus === 'refunded'
        ? 'تم إلغاء الطلب وإرجاع المبلغ كاملاً إلى محفظتك.'
        : 'تم إلغاء الطلب ولا يوجد أي مبلغ مستحق عليك.';
    escrowTone = 'neutral';
  } else if (isRejectedTransfer) {
    escrowMessage = 'لم يتم اعتماد الحوالة المالية لهذا الطلب.';
    escrowTone = 'danger';
  } else if (isPendingTransfer) {
    escrowMessage = isPickup
      ? 'الطلب بانتظار تأكيد الحوالة المالية قبل تجهيزه للاستلام من المتجر.'
      : 'الطلب بانتظار تأكيد الحوالة المالية قبل بدء التوصيل.';
    escrowTone = 'warning';
  } else if (order.customerConfirmedReceipt) {
    escrowMessage = 'تم تأكيد استلام الطلب وإغلاق عملية الدفع بنجاح.';
    escrowTone = 'safe';
  } else if (isCodUnpaid) {
    escrowMessage = 'الدفع نقداً عند الاستلام بعد فحص الطلب.';
    escrowTone = 'neutral';
  } else if (order.disputeStatus === 'open') {
    escrowMessage = 'المبلغ مجمّد مؤقتاً لحين البت في البلاغ المرفوع.';
    escrowTone = 'danger';
  }

  return {
    heading: 'ملخص الفاتورة',
    lines,
    escrowMessage,
    escrowTone,
    showFourPartyAdminDetails: relation === 'admin',
  };
}

export function getRelationLabelAr(relation: OrderViewerRelation): string {
  switch (relation) {
    case 'customer':
      return 'مشترياتي';
    case 'seller':
      return 'طلب متجري';
    case 'driver':
      return 'مهمة توصيل';
    case 'admin':
      return 'متابعة إدارية';
    default:
      return '';
  }
}

export function getItemsCountLabelAr(order: PlatformOrder): string {
  const totalQty = order.items.reduce((sum, it) => sum + (it.qty || 0), 0);
  if (totalQty <= 0) return 'بدون أصناف';
  if (totalQty === 1) return 'منتج واحد';
  if (totalQty === 2) return 'منتجان';
  if (totalQty <= 10) return `${totalQty} منتجات`;
  return `${totalQty} منتج`;
}
