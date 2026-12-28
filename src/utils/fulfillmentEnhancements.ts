import type {
  DriverWallet,
  PlatformOrder,
  PlatformUser,
  WalletTransaction,
} from '../types/platform';
import { isStorePickupOrder } from './commissionEngine';

export type PinQrKind = 'pickup' | 'delivery';

export function encodePinQrPayload(
  kind: PinQrKind,
  trackingCode: string,
  pin: string
): string {
  const cleanCode = (trackingCode || '').trim().toUpperCase();
  const cleanPin = (pin || '').replace(/\D/g, '').slice(0, 6);
  if (!cleanPin) return '';
  return `KNZPIN:${kind}:${cleanCode || 'ORDER'}:${cleanPin}`;
}

export function parsePinQrPayload(
  rawText: string,
  expectedKind?: PinQrKind
): string | null {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;

  if (trimmed.toUpperCase().startsWith('KNZPIN:')) {
    const parts = trimmed.split(':');
    if (parts.length >= 4) {
      const kind = parts[1]?.toLowerCase() as PinQrKind;
      if (expectedKind && kind !== expectedKind) {
        return null;
      }
      const digits = (parts[parts.length - 1] || '').replace(/\D/g, '');
      return digits.length >= 4 && digits.length <= 6 ? digits : null;
    }
  }

  // Fallback for raw 4-6 digit numeric QR codes
  const numericOnly = trimmed.replace(/\s+/g, '');
  if (/^\d{4,6}$/.test(numericOnly)) {
    return numericOnly;
  }
  return null;
}

export interface DriverCreditHealth {
  custody: number;
  creditLimit: number;
  pct: number;
  remainingCredit: number;
  level: 'ok' | 'warning' | 'blocked';
}

export function getDriverCreditHealth(
  wallet?: Partial<DriverWallet> | null
): DriverCreditHealth {
  const custody = Math.max(0, Number(wallet?.currentCashCustody || 0));
  const creditLimit = Math.max(10000, Number(wallet?.creditLimit || 50000));
  const pct = Math.min(100, Math.round((custody / creditLimit) * 100));
  const remainingCredit = Math.max(0, creditLimit - custody);
  const blocked =
    wallet?.status === 'SETTLEMENT_REQUIRED' ||
    wallet?.status === 'BLOCKED_CREDIT_EXCEEDED' ||
    custody >= creditLimit;
  const level: 'ok' | 'warning' | 'blocked' = blocked
    ? 'blocked'
    : pct >= 75
      ? 'warning'
      : 'ok';

  return {
    custody,
    creditLimit,
    pct,
    remainingCredit,
    level,
  };
}

export function partitionDriverOrders(
  orders: PlatformOrder[],
  driverId: string
) {
  const activeStatuses = new Set(['driver_assigned', 'picked_up', 'in_transit']);
  const myOrders = orders.filter((o) => o.driverId === driverId);
  const activeTrips = myOrders.filter((o) => activeStatuses.has(o.status));
  const primaryTrip =
    activeTrips.find((o) => o.status === 'in_transit') ||
    activeTrips.find((o) => o.status === 'picked_up') ||
    activeTrips[0] ||
    null;
  const completedOrders = myOrders.filter(
    (o) => o.status === 'delivered' || o.status === 'cancelled'
  );
  const availableOrders = orders.filter(
    (o) =>
      !o.driverId &&
      !isStorePickupOrder(o) &&
      (o.status === 'awaiting_driver' || o.status === 'merchant_confirmed')
  );

  return {
    activeTrips,
    primaryTrip,
    availableOrders,
    completedOrders,
  };
}

export interface DriverOrderBatchSuggestion {
  routeKey: string;
  pickupGovernorate: string;
  pickupDistrict: string;
  dropoffGovernorate: string;
  dropoffDistrict: string;
  orders: PlatformOrder[];
  totalDriverEarnings: number;
  totalDeliveryFee: number;
  totalOrderSubtotal: number;
}

/**
 * Groups unassigned orders sharing the same pickup and dropoff governorate/district
 * so captains can accept multiple orders along a single route and save fuel.
 */
export function suggestDriverOrderBatches(
  availableOrders: PlatformOrder[]
): DriverOrderBatchSuggestion[] {
  const buckets = new Map<string, PlatformOrder[]>();
  const norm = (value?: string) => (value || '').trim().replace(/\s+/g, ' ');

  for (const order of availableOrders) {
    if (order.driverId) continue;
    const pGov = norm(order.pickupGovernorate);
    const pDist = norm(order.pickupDistrict);
    const dGov = norm(order.dropoffGovernorate);
    const dDist = norm(order.dropoffDistrict);
    if (!pGov || !dGov) continue;
    const key = `${pGov}|${pDist}=>${dGov}|${dDist}`;
    const list = buckets.get(key) || [];
    list.push(order);
    buckets.set(key, list);
  }

  const suggestions: DriverOrderBatchSuggestion[] = [];
  for (const [routeKey, orders] of buckets) {
    if (orders.length < 2) continue;
    const first = orders[0];
    suggestions.push({
      routeKey,
      pickupGovernorate: first.pickupGovernorate,
      pickupDistrict: first.pickupDistrict,
      dropoffGovernorate: first.dropoffGovernorate,
      dropoffDistrict: first.dropoffDistrict,
      orders,
      totalDriverEarnings: orders.reduce(
        (sum, o) => sum + Math.round(o.financials?.driverNetEarnings || 0),
        0
      ),
      totalDeliveryFee: orders.reduce(
        (sum, o) => sum + Math.round(o.financials?.deliveryFee || 0),
        0
      ),
      totalOrderSubtotal: orders.reduce(
        (sum, o) => sum + Math.round(o.financials?.orderSubtotal || 0),
        0
      ),
    });
  }

  return suggestions.sort(
    (a, b) =>
      b.orders.length - a.orders.length ||
      b.totalDriverEarnings - a.totalDriverEarnings
  );
}

export interface AdminUrgentTasksSummary {
  pendingAccountsCount: number;
  pendingEscrowCount: number;
  driverRemittedCount: number;
  openDisputesCount: number;
  pendingPayoutsCount: number;
  totalUrgentCount: number;
}

export function buildAdminUrgentTasks(params: {
  users: PlatformUser[];
  orders: PlatformOrder[];
  transactions: WalletTransaction[];
}): AdminUrgentTasksSummary {
  const pendingAccountsCount = params.users.filter(
    (u) => u.accountStatus === 'pending_approval'
  ).length;
  const pendingEscrowCount = params.orders.filter(
    (o) =>
      o.paymentVerificationStatus === 'pending_transfer_check' &&
      o.status !== 'cancelled'
  ).length;
  const driverRemittedCount = params.orders.filter(
    (o) =>
      o.settlementStatus === 'driver_remitted' && o.status !== 'cancelled'
  ).length;
  const openDisputesCount = params.orders.filter(
    (o) => o.disputeStatus === 'open' || o.escrowStage === 'disputed'
  ).length;
  const pendingPayoutsCount = params.transactions.filter(
    (t) =>
      (t.txType === 'merchant_payout' || t.txType === 'driver_settlement') &&
      t.status === 'pending'
  ).length;

  return {
    pendingAccountsCount,
    pendingEscrowCount,
    driverRemittedCount,
    openDisputesCount,
    pendingPayoutsCount,
    totalUrgentCount:
      pendingAccountsCount +
      pendingEscrowCount +
      driverRemittedCount +
      openDisputesCount +
      pendingPayoutsCount,
  };
}

export interface CraftQuotePresetTemplate {
  id: string;
  label: string;
  amount: number;
  notes: string;
}

export const CRAFT_QUOTE_TEMPLATES: CraftQuotePresetTemplate[] = [
  {
    id: 'tpl-inspect',
    label: 'فحص ومعاينة',
    amount: 5000,
    notes: 'زيارة ميدانية وفحص شامل للعطل مع تقرير التسعيرة النهائية.',
  },
  {
    id: 'tpl-standard',
    label: 'صيانة قياسية',
    amount: 12000,
    notes: 'أعمال صيانة وإصلاح قياسية شاملة الفحص والاختبار مع ضمان الخدمة.',
  },
  {
    id: 'tpl-install',
    label: 'تركيب وتشغيل',
    amount: 25000,
    notes: 'تركيب وتوصيل وتشغيل متكامل وفحص الأداء قبل التسليم.',
  },
  {
    id: 'tpl-emergency',
    label: 'تدخل طارئ سريع',
    amount: 18000,
    notes: 'استجابة فورية ومعالجة العطل الطارئ في نفس اليوم.',
  },
];
