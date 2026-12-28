import type {
  CommissionConfig,
  DisputeStatus,
  EscrowStage,
  OrderFinancials,
  OrderStatus,
  PlatformOrder,
  WalletProvider,
} from '../types/platform';

export const WALLET_LABELS: Record<WalletProvider, string> = {
  jaib: 'محفظة جيب (Jaib)',
  onecash: 'محفظة ون كاش (OneCash)',
  floosak: 'محفظة فلوسك (Floosak)',
  jawali: 'محفظة جوالي (Jawali)',
  sabacash: 'سبأ كاش (SabaCash)',
  kuraimi: 'كريمي إكسبريس (Kuraimi)',
  mobile_money: 'موبايل موني (Mobile Money)',
  beees: 'محفظة بيس (BEEES)',
  cod: 'الدفع نقداً عند الاستلام',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_review: 'قيد المراجعة والضمان',
  merchant_confirmed: 'تم تأكيد المتجر',
  awaiting_driver: 'بانتظار قبول السائق',
  driver_assigned: 'تم تعيين السائق',
  picked_up: 'تم الاستلام من المتجر',
  in_transit: 'السائق في الطريق إليك',
  delivered: 'تم التسليم والتسوية',
  cancelled: 'ملغي',
};

export const PICKUP_ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_review: 'قيد المراجعة والضمان',
  merchant_confirmed: 'قيد التجهيز للاستلام من المتجر',
  awaiting_driver: 'جاهز للاستلام من المتجر',
  driver_assigned: 'جاهز للاستلام من المتجر',
  picked_up: 'تم التسليم في المتجر',
  in_transit: 'جاهز للاستلام من المتجر',
  delivered: 'تم الاستلام من المتجر والتسوية',
  cancelled: 'ملغي',
};

export function isStorePickupOrder(
  order?: Pick<PlatformOrder, 'fulfillmentMode' | 'dropoffAddress'> | null
): boolean {
  if (!order) return false;
  if (order.fulfillmentMode === 'pickup') return true;
  const addr = (order.dropoffAddress || '').trim();
  return addr.startsWith('استلام مباشر من مقر المتجر');
}

export function getOrderStatusLabel(
  orderOrStatus:
    | OrderStatus
    | Pick<PlatformOrder, 'status' | 'fulfillmentMode' | 'dropoffAddress'>,
  fulfillmentMode?: 'delivery' | 'pickup'
): string {
  const status =
    typeof orderOrStatus === 'string' ? orderOrStatus : orderOrStatus.status;
  const isPickup =
    fulfillmentMode === 'pickup' ||
    (typeof orderOrStatus !== 'string' && isStorePickupOrder(orderOrStatus));
  if (isPickup) {
    return (
      PICKUP_ORDER_STATUS_LABELS[status] ||
      ORDER_STATUS_LABELS[status] ||
      status
    );
  }
  return ORDER_STATUS_LABELS[status] || status;
}

export const ESCROW_STAGE_LABELS: Record<EscrowStage, string> = {
  awaiting_payment_verification: 'بانتظار مطابقة حوالة العميل في الضمان',
  held_in_escrow: 'محفوظ ومضمون في وسيط المنصة (Escrow)',
  cod_pending_collection: 'دفع نقدي عند الاستلام (بانتظار التحصيل)',
  cod_awaiting_settlement: 'تم التسليم نقداً · بانتظار تصفية السائق',
  released_to_all: 'تم تحرير وتوزيع المستحقات للأطراف الأربعة',
  disputed: 'مجمد مؤقتاً لوجود نزاع قيد التحكيم الإداري',
  refunded: 'تم إرجاع كامل المبلغ لمحفظة العميل',
};

export const DISPUTE_STATUS_LABELS: Record<DisputeStatus, string> = {
  none: 'سليم (لا يوجد نزاع)',
  open: 'نزاع مفتوح — الضمان مجمد',
  resolved_refund: 'تم الحل: استرجاع المبلغ للعميل',
  resolved_release: 'تم الحل: تحرير المستحقات للتاجر والسائق',
};

export const TX_TYPE_LABELS: Record<
  | 'customer_payment'
  | 'order_commission'
  | 'delivery_transfer'
  | 'merchant_payout'
  | 'driver_settlement'
  | 'wallet_topup'
  | 'order_refund',
  string
> = {
  customer_payment: 'سداد طلب للضمان',
  order_commission: 'عمولة المنصة',
  delivery_transfer: 'تحويل توصيل',
  merchant_payout: 'مستحق / سحب تاجر',
  driver_settlement: 'مستحق / سحب سائق',
  wallet_topup: 'شحن رصيد محفظة',
  order_refund: 'استرجاع مبلغ ملغي',
};

export function normalizeYemeniPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00967')) {
    return digits.slice(5);
  }
  if (digits.startsWith('967') && digits.length >= 12) {
    return digits.slice(3);
  }
  if (digits.startsWith('0') && digits.length === 10) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidYemeniMobile(raw: string): boolean {
  const normalized = normalizeYemeniPhone(raw);
  return /^(77|78|73|71|70)\d{7}$/.test(normalized);
}

export function formatYER(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toLocaleString('en-US')} ر.ي`;
}

export function calculateDeliveryFee(params: {
  baseGovernorateFee: number;
  pickupGovernorate: string;
  pickupDistrict: string;
  dropoffGovernorate: string;
  dropoffDistrict: string;
  config: CommissionConfig;
}): number {
  const base = Math.max(0, Math.round(params.baseGovernorateFee));
  if (params.pickupGovernorate !== params.dropoffGovernorate) {
    return base + Math.max(0, Math.round(params.config.interGovernorateSurcharge));
  }
  if (params.pickupDistrict !== params.dropoffDistrict) {
    return base + Math.max(0, Math.round(params.config.interDistrictSurcharge));
  }
  return base;
}

export function calculateOrderFinancials(params: {
  orderSubtotal: number;
  deliveryFee: number;
  vendorType: 'store' | 'craftsman';
  config: CommissionConfig;
  commissionOverridePercent?: number;
}): OrderFinancials {
  const subtotal = Math.max(0, Math.round(params.orderSubtotal));
  const deliveryFee = Math.max(0, Math.round(params.deliveryFee));

  const baseRate =
    typeof params.commissionOverridePercent === 'number'
      ? params.commissionOverridePercent
      : params.vendorType === 'craftsman'
        ? params.config.craftsmanCommissionPercent
        : params.config.merchantCommissionPercent;

  const platformCommissionRate = Math.min(50, Math.max(0, baseRate));
  const deliveryCommissionRate = Math.min(
    50,
    Math.max(0, params.config.driverDeliveryCommissionPercent)
  );

  const platformOrderCommission = Math.round(
    subtotal * (platformCommissionRate / 100)
  );
  const platformDeliveryShare = Math.round(
    deliveryFee * (deliveryCommissionRate / 100)
  );

  const merchantNetPayout = Math.max(0, subtotal - platformOrderCommission);
  const driverNetEarnings = Math.max(0, deliveryFee - platformDeliveryShare);
  const totalPlatformRevenue = platformOrderCommission + platformDeliveryShare;
  const totalCustomerPayable = subtotal + deliveryFee;

  return {
    orderSubtotal: subtotal,
    deliveryFee,
    totalCustomerPayable,
    platformCommissionRate,
    deliveryCommissionRate,
    platformOrderCommission,
    platformDeliveryShare,
    totalPlatformRevenue,
    merchantNetPayout,
    driverNetEarnings,
  };
}

export function computeDriverSettlementDue(params: {
  paymentMethod: WalletProvider;
  financials: OrderFinancials;
}): {
  collectedFromCustomer: number;
  driverKeeps: number;
  transferToPlatform: number;
  transferToMerchant: number;
} {
  if (params.paymentMethod === 'cod') {
    return {
      collectedFromCustomer: params.financials.totalCustomerPayable,
      driverKeeps: params.financials.driverNetEarnings,
      transferToPlatform: params.financials.totalPlatformRevenue,
      transferToMerchant: params.financials.merchantNetPayout,
    };
  }
  // Paid electronically via Jaib/OneCash/Floosak/Jawali into platform escrow
  return {
    collectedFromCustomer: 0,
    driverKeeps: params.financials.driverNetEarnings,
    transferToPlatform: 0,
    transferToMerchant: 0,
  };
}

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending_review: ['merchant_confirmed', 'awaiting_driver', 'cancelled'],
  merchant_confirmed: ['awaiting_driver', 'driver_assigned', 'cancelled'],
  awaiting_driver: ['driver_assigned', 'cancelled'],
  driver_assigned: ['picked_up', 'cancelled'],
  picked_up: ['in_transit'],
  in_transit: ['delivered'],
  delivered: [],
  cancelled: [],
};

const PICKUP_VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending_review: ['merchant_confirmed', 'awaiting_driver', 'cancelled'],
  merchant_confirmed: ['awaiting_driver', 'delivered', 'cancelled'],
  awaiting_driver: ['delivered', 'cancelled'],
  driver_assigned: ['delivered', 'cancelled'],
  picked_up: ['delivered'],
  in_transit: ['delivered'],
  delivered: [],
  cancelled: [],
};

export function canTransitionOrderStatus(
  from: OrderStatus,
  to: OrderStatus,
  fulfillmentMode: 'delivery' | 'pickup' = 'delivery'
): boolean {
  if (fulfillmentMode === 'pickup') {
    return PICKUP_VALID_TRANSITIONS[from]?.includes(to) ?? false;
  }
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export function buildWhatsappVerificationUrl(params: {
  supportNumber: string;
  userPhone: string;
  userName: string;
  roleLabel: string;
  otpCode: string;
}): string {
  const cleanSupport = params.supportNumber.replace(/\D/g, '');
  const message = `مرحباً فريق كنز اليمن، أرغب في تفعيل حساب (${params.roleLabel}) للرقم ${params.userPhone} باسم ${params.userName}. كود التحقق: ${params.otpCode}`;
  return `https://wa.me/${cleanSupport}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsappChallengeUrl(params: {
  supportNumber: string;
  userPhone: string;
  userName: string;
  roleLabel: string;
  challengeId: string;
  purpose?: 'register' | 'reset';
}): string {
  const cleanSupport = params.supportNumber.replace(/\D/g, '');
  const actionText =
    params.purpose === 'reset'
      ? 'استعادة كلمة مرور حسابي'
      : `تفعيل حساب (${params.roleLabel})`;
  const message = `مرحباً فريق كنز اليمن، أطلب ${actionText} للرقم ${params.userPhone} باسم ${params.userName}. مرجع الطلب: ${params.challengeId}`;
  return `https://wa.me/${cleanSupport}?text=${encodeURIComponent(message)}`;
}

export function buildAdminWhatsappReplyUrl(params: {
  userPhone: string;
  userName: string;
  challengeId: string;
  purpose?: 'register' | 'reset' | 'login';
}): string {
  const normalized = normalizeYemeniPhone(params.userPhone);
  const fullNumber = normalized.startsWith('967')
    ? normalized
    : `967${normalized}`;
  const actionLabel =
    params.purpose === 'reset' ? 'استعادة كلمة المرور' : 'تفعيل حسابك';
  const message = `أهلاً ${params.userName}، تم استلام طلب ${actionLabel} في منصة كنز اليمن (مرجع الطلب: ${params.challengeId}) وتأكيد رقمك. يمكنك الآن إكمال الخطوة في التطبيق.`;
  return `https://wa.me/${fullNumber}?text=${encodeURIComponent(message)}`;
}

