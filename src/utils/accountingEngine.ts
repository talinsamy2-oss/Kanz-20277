import { GOVERNORATE_COORDS } from '../data/yemenLocations';
import { validateRealTransferReference } from './paymentMethodsEngine';
import type {
  CustomerTrustScore,
  DriverTier,
  DriverWallet,
  DriverWalletStatus,
  EscrowStage,
  PaymentVerificationStatus,
  PlatformOrder,
  PlatformUser,
  StoreVendor,
  UserRole,
  WalletProvider,
  WalletTransaction,
} from '../types/platform';

function hashStringOffset(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) % 1000;
  }
  return (hash / 1000 - 0.5) * 0.035;
}

export function buildOrderRouteCoordinates(params: {
  pickupGovernorate: string;
  pickupDistrict: string;
  dropoffGovernorate: string;
  dropoffDistrict: string;
  driverProgress?: number;
  dropoffLat?: number;
  dropoffLng?: number;
}): PlatformOrder['coordinates'] {
  const fallbackCoord = { lat: 15.3694, lng: 44.191 };
  const pickupBase =
    GOVERNORATE_COORDS[params.pickupGovernorate] ||
    GOVERNORATE_COORDS['أمانة العاصمة'] ||
    fallbackCoord;
  const dropoffBase =
    GOVERNORATE_COORDS[params.dropoffGovernorate] || pickupBase || fallbackCoord;

  const pLatOff = hashStringOffset(`${params.pickupDistrict}:lat`);
  const pLngOff = hashStringOffset(`${params.pickupDistrict}:lng`);
  const dLatOff = hashStringOffset(`${params.dropoffDistrict}:lat`) + 0.012;
  const dLngOff = hashStringOffset(`${params.dropoffDistrict}:lng`) - 0.012;

  const hasCustomDropoff =
    typeof params.dropoffLat === 'number' &&
    typeof params.dropoffLng === 'number' &&
    Number.isFinite(params.dropoffLat) &&
    Number.isFinite(params.dropoffLng);

  return {
    pickupLat: Number((pickupBase.lat + pLatOff).toFixed(5)),
    pickupLng: Number((pickupBase.lng + pLngOff).toFixed(5)),
    dropoffLat: hasCustomDropoff
      ? Number(params.dropoffLat!.toFixed(6))
      : Number((dropoffBase.lat + dLatOff).toFixed(5)),
    dropoffLng: hasCustomDropoff
      ? Number(params.dropoffLng!.toFixed(6))
      : Number((dropoffBase.lng + dLngOff).toFixed(5)),
    driverProgress: Math.min(100, Math.max(0, params.driverProgress ?? 12)),
    dropoffSource: hasCustomDropoff ? 'gps' : 'district',
    locationSource: 'estimated',
  };
}

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const km = R * c;
  return Number(Math.max(0.8, km).toFixed(1));
}

export function calculateExactDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export function computeLiveDriverProgressAndRemainingKm(params: {
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  driverLat?: number;
  driverLng?: number;
  fallbackProgress?: number;
}): {
  progressPercent: number;
  totalKm: number;
  remainingKm: number;
  isLiveGps: boolean;
} {
  const totalKm = Math.max(
    0.5,
    calculateExactDistanceKm(
      params.pickupLat,
      params.pickupLng,
      params.dropoffLat,
      params.dropoffLng
    )
  );
  const hasLiveGps =
    typeof params.driverLat === 'number' &&
    typeof params.driverLng === 'number' &&
    Number.isFinite(params.driverLat) &&
    Number.isFinite(params.driverLng);

  if (hasLiveGps) {
    const remainingKm = calculateExactDistanceKm(
      params.driverLat!,
      params.driverLng!,
      params.dropoffLat,
      params.dropoffLng
    );
    const ratio = totalKm > 0 ? (totalKm - remainingKm) / totalKm : 0.5;
    const progressPercent = Math.min(
      99,
      Math.max(5, Math.round(ratio * 100))
    );
    return {
      progressPercent,
      totalKm: Number(totalKm.toFixed(1)),
      remainingKm: Number(remainingKm.toFixed(1)),
      isLiveGps: true,
    };
  }

  const fallback = Math.min(100, Math.max(0, params.fallbackProgress ?? 12));
  const remainingKm = Number(
    Math.max(0.2, totalKm * ((100 - fallback) / 100)).toFixed(1)
  );
  return {
    progressPercent: fallback,
    totalKm: Number(totalKm.toFixed(1)),
    remainingKm,
    isLiveGps: false,
  };
}

export function getInterpolatedDriverPosition(
  coords: PlatformOrder['coordinates']
): { lat: number; lng: number; isLiveGps: boolean } {
  if (
    typeof coords.driverLat === 'number' &&
    typeof coords.driverLng === 'number' &&
    Number.isFinite(coords.driverLat) &&
    Number.isFinite(coords.driverLng)
  ) {
    return { lat: coords.driverLat, lng: coords.driverLng, isLiveGps: true };
  }
  const t = Math.min(1, Math.max(0, (coords.driverProgress || 0) / 100));
  return {
    lat: Number(
      (coords.pickupLat + (coords.dropoffLat - coords.pickupLat) * t).toFixed(6)
    ),
    lng: Number(
      (coords.pickupLng + (coords.dropoffLng - coords.pickupLng) * t).toFixed(6)
    ),
    isLiveGps: false,
  };
}

export function estimateDeliveryEtaMinutes(params: {
  order: PlatformOrder;
}): number {
  if (params.order.status === 'delivered' || params.order.status === 'cancelled') {
    return 0;
  }
  const {
    pickupLat,
    pickupLng,
    dropoffLat,
    dropoffLng,
    driverLat,
    driverLng,
    driverProgress,
  } = params.order.coordinates;
  const isInterGov =
    params.order.pickupGovernorate !== params.order.dropoffGovernorate;
  const speedKmPerHour = isInterGov ? 60 : 28;
  const prepBuffer =
    params.order.status === 'pending_review' ||
    params.order.status === 'merchant_confirmed' ||
    params.order.status === 'awaiting_driver'
      ? 15
      : 0;

  if (
    typeof driverLat === 'number' &&
    typeof driverLng === 'number' &&
    Number.isFinite(driverLat) &&
    Number.isFinite(driverLng)
  ) {
    const remainingKm = calculateExactDistanceKm(
      driverLat,
      driverLng,
      dropoffLat,
      dropoffLng
    );
    const transitMins = Math.round((remainingKm / speedKmPerHour) * 60);
    return Math.max(2, transitMins + prepBuffer);
  }

  const totalKm = calculateDistanceKm(pickupLat, pickupLng, dropoffLat, dropoffLng);
  const totalTransitMinutes = Math.max(15, Math.round((totalKm / speedKmPerHour) * 60));
  const remainingFactor = Math.max(0.08, (100 - driverProgress) / 100);
  return Math.max(4, Math.round(totalTransitMinutes * remainingFactor + prepBuffer));
}

export function generateSecurityPin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function validateDriverBalanceForOrder(
  driver: PlatformUser | undefined
): { allowed: boolean; error?: string } {
  if (!driver || driver.walletBalance <= 0) {
    return {
      allowed: false,
      error: 'عزز رصيدك في الموقع لاستلام الطلب',
    };
  }
  return { allowed: true };
}

export function validateDriverCodCreditLimit(params: {
  wallet: DriverWallet | undefined;
  orderTotalAmount: number;
}): { allowed: boolean; error?: string; remainingCredit: number } {
  if (!params.wallet) {
    return {
      allowed: true,
      remainingCredit: 50000,
    };
  }
  const currentCustody = Math.max(0, params.wallet.currentCashCustody || 0);
  const creditLimit = Math.max(10000, params.wallet.creditLimit || 50000);
  const remainingCredit = Math.max(0, creditLimit - currentCustody);

  if (
    params.wallet.status === 'SETTLEMENT_REQUIRED' ||
    params.wallet.status === 'BLOCKED_CREDIT_EXCEEDED'
  ) {
    return {
      allowed: false,
      error: `تم تجاوز سقف العهدة النقدية المسموح به (${creditLimit.toLocaleString('en-US')} ر.ي). يُرجى توريد المبالغ المحصلة لإتاحة استقبال طلبات جديدة.`,
      remainingCredit,
    };
  }

  if (currentCustody + params.orderTotalAmount > creditLimit) {
    return {
      allowed: false,
      error: `قيمة هذا الطلب (${params.orderTotalAmount.toLocaleString('en-US')} ر.ي) تتجاوز الحد الائتماني المتبقي لك (${remainingCredit.toLocaleString('en-US')} ر.ي). سقف العهدة: ${creditLimit.toLocaleString('en-US')} ر.ي — توريد النقد مطلوب.`,
      remainingCredit,
    };
  }

  return { allowed: true, remainingCredit };
}

export function computeDriverTier(wallet: Pick<DriverWallet, 'totalOrdersDelivered' | 'onTimeDeliveryRate' | 'remittanceComplianceScore'>): DriverTier {
  const delivered = wallet.totalOrdersDelivered || 0;
  const onTime = wallet.onTimeDeliveryRate ?? 100;
  const compliance = wallet.remittanceComplianceScore ?? 100;
  if (delivered >= 50 && onTime >= 95 && compliance >= 95) return 'DIAMOND';
  if (delivered >= 25 && onTime >= 90 && compliance >= 90) return 'GOLD';
  if (delivered >= 10 && onTime >= 85 && compliance >= 85) return 'SILVER';
  return 'BRONZE';
}

export function confirmPickupWithCustodyTransfer(params: {
  order: PlatformOrder;
  pickupPinInput: string;
  driverId: string;
  driverName?: string;
  driverLat?: number;
  driverLng?: number;
  now?: string;
}): { ok: boolean; error?: string } {
  const now = params.now || new Date().toISOString();
  if (params.order.status === 'in_transit' || params.order.status === 'delivered') {
    return { ok: false, error: 'تم تأكيد استلام الشحنة مسبقاً.' };
  }
  const expectedPin = (params.order.pickupPin || '').trim();
  const inputPin = (params.pickupPinInput || '').trim();
  if (expectedPin && inputPin !== expectedPin) {
    return {
      ok: false,
      error:
        'رمز استلام التاجر (Pickup PIN) غير صحيح — اطلب الرمز المكون من 4 أرقام من التاجر عند استلام الشحنة.',
    };
  }

  params.order.status = 'in_transit';
  params.order.coordinates.driverProgress = 50;
  params.order.custodyTransferredAt = now;
  if (typeof params.driverLat === 'number' && typeof params.driverLng === 'number') {
    params.order.custodyGps = { lat: params.driverLat, lng: params.driverLng };
    params.order.coordinates.driverLat = params.driverLat;
    params.order.coordinates.driverLng = params.driverLng;
  }
  params.order.updatedAt = now;
  return { ok: true };
}

export function evaluateCustomerCodEligibility(params: {
  trustScore?: CustomerTrustScore;
  orderTotal: number;
}): {
  isCodAllowed: boolean;
  isHighValueOrder: boolean;
  requiresHighValueConfirmation: boolean;
  reason?: string;
} {
  const isBlocked = Boolean(
    params.trustScore?.isCodBlocked ||
      (params.trustScore && params.trustScore.rejectedCodCount >= 2)
  );
  const isHighValue = params.orderTotal >= 50000;

  if (isBlocked) {
    return {
      isCodAllowed: false,
      isHighValueOrder: isHighValue,
      requiresHighValueConfirmation: false,
      reason:
        'تم إيقاف خيار الدفع عند الاستلام لحسابك مؤقتاً لتكرار تعذر الاستلام عند الباب. يمكنك إتمام الطلب بالدفع المسبق الآمن عبر المحافظ الإلكترونية اليمنية.',
    };
  }

  return {
    isCodAllowed: true,
    isHighValueOrder: isHighValue,
    requiresHighValueConfirmation: isHighValue,
    reason: isHighValue
      ? 'هذا الطلب يتجاوز 50,000 ر.ي ويتطلب تأكيداً سريعاً لضمان أولوية التجهيز والتوصيل.'
      : undefined,
  };
}

export function resolveOrderEscrowStage(order: PlatformOrder): EscrowStage {
  if (order.settlementStatus === 'refunded') return 'refunded';
  if (order.disputeStatus === 'open') return 'disputed';
  if (order.settlementStatus === 'driver_remitted') return 'cod_awaiting_settlement';
  if (order.escrowStage) return order.escrowStage;
  if (order.paymentVerificationStatus === 'pending_transfer_check') {
    return 'awaiting_payment_verification';
  }
  const isCod = order.paymentMethod === 'cod' && !order.paidFromWallet;
  if (
    order.settlementStatus === 'transferred' ||
    order.settlementStatus === 'verified'
  ) {
    return 'released_to_all';
  }
  if (isCod) {
    return order.status === 'delivered'
      ? 'cod_awaiting_settlement'
      : 'cod_pending_collection';
  }
  return 'held_in_escrow';
}

export interface FourPartyBreakdown {
  stage: EscrowStage;
  isPrepaidEscrow: boolean;
  isPaymentVerified: boolean;
  isDisputed: boolean;
  isSettled: boolean;
  mathInvariantValid: boolean;
  customer: {
    amountPaidOrDue: number;
    statusLabel: string;
    protected: boolean;
  };
  platform: {
    escrowHeldAmount: number;
    commissionAmount: number;
    statusLabel: string;
    secured: boolean;
  };
  merchant: {
    netPayout: number;
    statusLabel: string;
    guaranteed: boolean;
  };
  driver: {
    netEarnings: number;
    codCollectionDueToParties: number;
    statusLabel: string;
    guaranteed: boolean;
  };
}

export function computeFourPartyEscrowState(
  order: PlatformOrder
): FourPartyBreakdown {
  const stage = resolveOrderEscrowStage(order);
  const isPrepaidEscrow =
    order.paymentMethod !== 'cod' || Boolean(order.paidFromWallet);
  const isPaymentVerified =
    order.paymentVerificationStatus !== 'pending_transfer_check' &&
    order.paymentVerificationStatus !== 'rejected';
  const isDisputed = stage === 'disputed' || order.disputeStatus === 'open';
  const isSettled = stage === 'released_to_all';

  const merchantNet = Math.round(order.financials.merchantNetPayout);
  const driverNet = Math.round(order.financials.driverNetEarnings);
  const platformRev = Math.round(order.financials.totalPlatformRevenue);
  const totalPayable = Math.round(order.financials.totalCustomerPayable);
  const mathInvariantValid =
    merchantNet + driverNet + platformRev === totalPayable;

  let customerLabel = 'محمي بضمان الاستلام';
  let platformLabel = 'الوسيط الضامن للأموال';
  let merchantLabel = 'مضمون في حساب الوسيط';
  let driverLabel = 'أجرة التوصيل مضمونة';

  if (stage === 'awaiting_payment_verification') {
    customerLabel = 'تم إرسال الحوالة — قيد التحقق';
    platformLabel = 'بانتظار مطابقة إشعار الحوالة';
    merchantLabel = 'موقوف لحين تأكيد الحوالة';
    driverLabel = 'موقوف لحين تأكيد الحوالة';
  } else if (stage === 'refunded' || order.status === 'cancelled') {
    customerLabel = 'تم استرداد 100% إلى محفظتك';
    platformLabel = 'تمت تسوية الإرجاع بنجاح';
    merchantLabel = 'ملغي قبل التحرير';
    driverLabel = 'ملغي قبل التسليم';
  } else if (stage === 'disputed') {
    customerLabel = 'المبلغ مجمد لحماية حقك أثناء التحكيم';
    platformLabel = 'تحكيم عادل معلق';
    merchantLabel = 'مجمد مؤقتاً لحين فصل الإدارة';
    driverLabel = 'مجمد مؤقتاً لحين فصل الإدارة';
  } else if (stage === 'released_to_all') {
    customerLabel = 'تم الاستلام وتأكيد الرضا';
    platformLabel = 'تم استلام العمولة والتصفية';
    merchantLabel = 'تم تحويل الصافي إلى محفظتك';
    driverLabel = isPrepaidEscrow
      ? 'تم تحويل أجرة التوصيل لمحفظتك'
      : 'احتفظ بأجرة التوصيل وتم التوريد';
  } else if (stage === 'cod_pending_collection') {
    customerLabel = 'الدفع نقداً عند الاستلام بعد الفحص';
    platformLabel = 'تتبع تحصيل الدفع النقدي';
    merchantLabel = 'سيُورد الصافي من السائق بعد التسليم';
    driverLabel = 'تحصيل المبلغ والاحتفاظ بالأجرة نقداً';
  } else if (stage === 'cod_awaiting_settlement') {
    if (order.settlementStatus === 'driver_remitted') {
      customerLabel = 'تم الاستلام والدفع نقداً';
      platformLabel = `تم خصم ${merchantNet + platformRev} ر.ي من السائق · بانتظار تسوية الدفع للجميع`;
      merchantLabel = 'المبلغ في صندوق تسوية الموقع · بانتظار التوزيع لمحفظتك';
      driverLabel = `تم خصم ${merchantNet + platformRev} ر.ي من رصيدك في الموقع`;
    } else {
      customerLabel = 'تم الاستلام والدفع نقداً';
      platformLabel = 'بانتظار توريد الحصة من السائق';
      merchantLabel = 'بانتظار توريد السائق للصافي';
      driverLabel = `مطلوب توريد ${merchantNet + platformRev} ر.ي`;
    }
  } else {
    // held_in_escrow
    customerLabel = 'مبلغك محفوظ بالضمان حتى تسليم الرمز أو تأكيد الاستلام';
    platformLabel = 'محتجز بأمان لحين إتمام التسليم';
    merchantLabel = 'مضمون بالوسيط · يُحرر فور التسليم';
    driverLabel = 'مضمون بالوسيط · يُحرر برمز العميل';
  }

  return {
    stage,
    isPrepaidEscrow,
    isPaymentVerified,
    isDisputed,
    isSettled,
    mathInvariantValid,
    customer: {
      amountPaidOrDue: totalPayable,
      statusLabel: customerLabel,
      protected: stage !== 'awaiting_payment_verification',
    },
    platform: {
      escrowHeldAmount:
        isPrepaidEscrow && isPaymentVerified && !isSettled && stage !== 'refunded'
          ? totalPayable
          : 0,
      commissionAmount: platformRev,
      statusLabel: platformLabel,
      secured: isPaymentVerified || stage === 'cod_pending_collection' || stage === 'cod_awaiting_settlement',
    },
    merchant: {
      netPayout: merchantNet,
      statusLabel: merchantLabel,
      guaranteed:
        (isPrepaidEscrow && isPaymentVerified && !isDisputed && stage !== 'refunded') ||
        isSettled,
    },
    driver: {
      netEarnings: driverNet,
      codCollectionDueToParties: !isPrepaidEscrow ? merchantNet + platformRev : 0,
      statusLabel: driverLabel,
      guaranteed:
        (isPrepaidEscrow && isPaymentVerified && !isDisputed && stage !== 'refunded') ||
        isSettled ||
        stage === 'cod_pending_collection',
    },
  };
}

export function settleOrderOnDelivery(params: {
  order: PlatformOrder;
  users: PlatformUser[];
  stores: StoreVendor[];
  now?: string;
}): {
  settled: boolean;
  transactions: WalletTransaction[];
} {
  const { order, users, stores } = params;
  const now = params.now || new Date().toISOString();
  const isPrepaidEscrow =
    order.paymentMethod !== 'cod' || Boolean(order.paidFromWallet);

  if (
    !isPrepaidEscrow ||
    order.settlementStatus !== 'pending' ||
    order.disputeStatus === 'open' ||
    order.paymentVerificationStatus === 'pending_transfer_check' ||
    order.paymentVerificationStatus === 'rejected'
  ) {
    return { settled: false, transactions: [] };
  }

  const store = stores.find((s) => s.id === order.storeId);
  const merchant = store
    ? users.find((u) => u.id === store.ownerId)
    : order.sellerUserId
      ? users.find((u) => u.id === order.sellerUserId)
      : undefined;
  const driver = order.driverId
    ? users.find((u) => u.id === order.driverId)
    : undefined;
  const adminUser = users.find((u) => u.role === 'admin');

  const merchantPayout = Math.round(order.financials.merchantNetPayout);
  const driverPayout = Math.round(order.financials.driverNetEarnings);
  const appCommission = Math.round(order.financials.totalPlatformRevenue);

  if (merchant && merchantPayout > 0) {
    merchant.walletBalance = Math.round(merchant.walletBalance + merchantPayout);
  }
  if (driver && driverPayout > 0) {
    driver.walletBalance = Math.round(driver.walletBalance + driverPayout);
  }
  if (adminUser && appCommission > 0) {
    adminUser.walletBalance = Math.round(adminUser.walletBalance + appCommission);
  }

  order.settlementStatus = 'transferred';
  order.escrowStage = 'released_to_all';
  order.escrowReleasedAt = now;
  const baseRef = order.paymentReference || order.trackingCode;
  const ts = Date.now();

  const createdTxs: WalletTransaction[] = [];
  if (merchantPayout > 0) {
    createdTxs.push({
      id: `tx-esc-mrc-${ts}`,
      orderId: order.id,
      actorUserId: order.customerId,
      targetUserId: merchant?.id || order.sellerUserId,
      fromUser: 'حساب ضمان كنز اليمن',
      toUser: store?.name || merchant?.name || order.storeName,
      walletProvider: order.paymentMethod,
      referenceCode: `${baseRef}-MRC`,
      amount: merchantPayout,
      txType: 'merchant_payout',
      status: 'verified',
      note: `تحرير صافي مبيعات طلب ${order.trackingCode} بعد التسليم`,
      createdAt: now,
    });
  }
  if (driverPayout > 0) {
    createdTxs.push({
      id: `tx-esc-drv-${ts + 1}`,
      orderId: order.id,
      actorUserId: order.customerId,
      targetUserId: driver?.id,
      fromUser: 'حساب ضمان كنز اليمن',
      toUser: driver?.name || order.driverName || 'كابتن التوصيل',
      walletProvider: order.paymentMethod,
      referenceCode: `${baseRef}-DRV`,
      amount: driverPayout,
      txType: 'driver_settlement',
      status: 'verified',
      note: `تحرير صافي أجرة توصيل طلب ${order.trackingCode}`,
      createdAt: now,
    });
  }
  if (appCommission > 0) {
    createdTxs.push({
      id: `tx-esc-app-${ts + 2}`,
      orderId: order.id,
      actorUserId: order.customerId,
      targetUserId: adminUser?.id,
      fromUser: 'حساب ضمان كنز اليمن',
      toUser: 'خزينة عمولات كنز اليمن',
      walletProvider: order.paymentMethod,
      referenceCode: `${baseRef}-APP`,
      amount: appCommission,
      txType: 'order_commission',
      status: 'verified',
      note: `استقطاع عمولة المنصة من طلب ${order.trackingCode}`,
      createdAt: now,
    });
  }

  return { settled: true, transactions: createdTxs };
}

export function settleOrderTransfer(params: {
  order: PlatformOrder;
  users: PlatformUser[];
  stores: StoreVendor[];
  walletProvider: WalletProvider;
  referenceCode: string;
  actorName: string;
  now?: string;
}): {
  alreadySettled: boolean;
  error?: string;
  transactions: WalletTransaction[];
} {
  const { order, users, stores, walletProvider, referenceCode, actorName } =
    params;
  const now = params.now || new Date().toISOString();

  if (
    order.settlementStatus === 'verified' ||
    order.settlementStatus === 'refunded'
  ) {
    return { alreadySettled: true, transactions: [] };
  }

  if (order.status === 'cancelled') {
    return {
      alreadySettled: false,
      error: 'لا يمكن تسوية طلب ملغي.',
      transactions: [],
    };
  }

  if (order.disputeStatus === 'open' || order.escrowStage === 'disputed') {
    return {
      alreadySettled: false,
      error: 'الطلب مجمد لوجود نزاع مفتوح — يرجى انتظار قرار التحكيم الإداري.',
      transactions: [],
    };
  }

  if (
    order.paymentVerificationStatus === 'pending_transfer_check' ||
    order.paymentVerificationStatus === 'rejected'
  ) {
    return {
      alreadySettled: false,
      error: 'لا يمكن تسوية الطلب قبل مطابقة واعتماد حوالة العميل من قسم المالية.',
      transactions: [],
    };
  }

  if (order.settlementStatus === 'driver_remitted') {
    return {
      alreadySettled: true,
      error: 'تم خصم المبلغ من حساب السائق مسبقاً وهو بانتظار تسوية الموقع للجميع.',
      transactions: [],
    };
  }

  // Prepaid escrow order that already credited balances when delivered
  if (order.settlementStatus === 'transferred') {
    order.settlementStatus = 'verified';
    order.updatedAt = now;
    return { alreadySettled: false, transactions: [] };
  }

  const isCod = order.paymentMethod === 'cod' && !order.paidFromWallet;
  const driver = order.driverId
    ? users.find((u) => u.id === order.driverId)
    : undefined;

  if (!isCod) {
    // Prepaid order being manually verified/settled before delivered callback
    const res = settleOrderOnDelivery({ order, users, stores, now });
    order.settlementStatus = 'verified';
    order.updatedAt = now;
    return { alreadySettled: false, transactions: res.transactions };
  }

  // COD settlement: driver collected cash from customer, keeps driverNetEarnings in cash,
  // and totalDueFromDriver (merchantNetPayout + totalPlatformRevenue) is deducted from
  // the driver's site wallet balance and routed to the Site Clearing Queue for settling everyone.
  const merchantPayout = Math.round(order.financials.merchantNetPayout);
  const appCommission = Math.round(order.financials.totalPlatformRevenue);
  const totalDueFromDriver = merchantPayout + appCommission;

  const balanceCheck = validateDriverBalanceForOrder(driver);
  if (!balanceCheck.allowed) {
    return {
      alreadySettled: false,
      error: 'عزز رصيدك في الموقع لاستلام الطلب',
      transactions: [],
    };
  }

  if (driver!.walletBalance < totalDueFromDriver) {
    return {
      alreadySettled: false,
      error: `رصيدك في الموقع (${Math.round(driver!.walletBalance).toLocaleString('en-US')} ر.ي) لا يكفي لخصم مبلغ التحويل (${totalDueFromDriver.toLocaleString('en-US')} ر.ي) — عزز رصيدك في الموقع لإتمام التحويل.`,
      transactions: [],
    };
  }

  driver!.walletBalance = Math.round(driver!.walletBalance - totalDueFromDriver);
  order.settlementStatus = 'driver_remitted';
  order.escrowStage = 'cod_awaiting_settlement';
  order.updatedAt = now;

  const tx: WalletTransaction = {
    id: `tx-remit-${Date.now()}`,
    orderId: order.id,
    actorUserId: driver!.id,
    fromUser: actorName || driver!.name || order.driverName || 'السائق',
    toUser: 'صندوق تسوية كنز اليمن (بانتظار التوزيع للجميع)',
    walletProvider,
    referenceCode,
    amount: totalDueFromDriver,
    txType: 'delivery_transfer',
    status: 'pending',
    note: `خصم ${totalDueFromDriver} ر.ي من رصيد السائق لطلب ${order.trackingCode} — بانتظار تسوية الموقع (تاجر: ${merchantPayout} ر.ي + عمولة الموقع: ${appCommission} ر.ي)`,
    createdAt: now,
  };

  return { alreadySettled: false, transactions: [tx] };
}

export function distributeDriverRemittedSettlement(params: {
  order: PlatformOrder;
  users: PlatformUser[];
  stores: StoreVendor[];
  transactions: WalletTransaction[];
  actorName: string;
  now?: string;
}): {
  ok: boolean;
  error?: string;
  transactions: WalletTransaction[];
} {
  const { order, users, stores, transactions, actorName } = params;
  const now = params.now || new Date().toISOString();

  if (order.settlementStatus !== 'driver_remitted') {
    return {
      ok: false,
      error: 'هذا الطلب ليس في حالة انتظار تسوية مبلغ السائق.',
      transactions: [],
    };
  }

  const store = stores.find((s) => s.id === order.storeId);
  const merchant = store
    ? users.find((u) => u.id === store.ownerId)
    : order.sellerUserId
      ? users.find((u) => u.id === order.sellerUserId)
      : undefined;
  const driver = order.driverId
    ? users.find((u) => u.id === order.driverId)
    : undefined;
  const adminUser = users.find((u) => u.role === 'admin');

  const merchantPayout = Math.round(order.financials.merchantNetPayout);
  const appCommission = Math.round(order.financials.totalPlatformRevenue);

  // Mark pending driver remittance transaction(s) for this order as verified
  let baseRef = `SET-${order.trackingCode}`;
  transactions.forEach((t) => {
    if (
      t.orderId === order.id &&
      t.txType === 'delivery_transfer' &&
      t.status === 'pending'
    ) {
      t.status = 'verified';
      baseRef = t.referenceCode || baseRef;
      t.note = `${t.note || ''} · تمت تسوية الدفع للجميع بواسطة ${actorName}`.trim();
    }
  });

  if (merchant && merchantPayout > 0) {
    merchant.walletBalance = Math.round(merchant.walletBalance + merchantPayout);
  }
  if (adminUser && appCommission > 0) {
    adminUser.walletBalance = Math.round(adminUser.walletBalance + appCommission);
  }

  order.settlementStatus = 'verified';
  order.escrowStage = 'released_to_all';
  order.escrowReleasedAt = now;
  order.updatedAt = now;

  const ts = Date.now();
  const createdTxs: WalletTransaction[] = [];
  if (appCommission > 0) {
    createdTxs.push({
      id: `tx-dist-app-${ts}`,
      orderId: order.id,
      actorUserId: driver?.id,
      targetUserId: adminUser?.id,
      fromUser: 'صندوق تسوية كنز اليمن',
      toUser: 'خزينة عمولات كنز اليمن',
      walletProvider: order.paymentMethod,
      referenceCode: `${baseRef}-APP`,
      amount: appCommission,
      txType: 'order_commission',
      status: 'verified',
      note: `تسوية عمولة التطبيق من تحصيل طلب ${order.trackingCode}`,
      createdAt: now,
    });
  }
  if (merchantPayout > 0) {
    createdTxs.push({
      id: `tx-dist-mrc-${ts + 1}`,
      orderId: order.id,
      actorUserId: driver?.id,
      targetUserId: merchant?.id || order.sellerUserId,
      fromUser: 'صندوق تسوية كنز اليمن',
      toUser: store?.name || merchant?.name || order.storeName,
      walletProvider: order.paymentMethod,
      referenceCode: `${baseRef}-MRC`,
      amount: merchantPayout,
      txType: 'merchant_payout',
      status: 'verified',
      note: `تسوية وتوزيع صافي البائع لطلب ${order.trackingCode} (${actorName})`,
      createdAt: now,
    });
  }

  return { ok: true, transactions: createdTxs };
}

export function refundCancelledOrder(params: {
  order: PlatformOrder;
  users: PlatformUser[];
  actorName?: string;
  now?: string;
}): {
  refunded: boolean;
  transaction?: WalletTransaction;
} {
  const { order, users } = params;
  const now = params.now || new Date().toISOString();
  const isPrepaidEscrow =
    order.paymentMethod !== 'cod' || Boolean(order.paidFromWallet);

  if (!isPrepaidEscrow || order.settlementStatus !== 'pending') {
    return { refunded: false };
  }

  if (
    order.paymentVerificationStatus === 'pending_transfer_check' ||
    order.paymentVerificationStatus === 'rejected'
  ) {
    order.settlementStatus = 'refunded';
    order.escrowStage = 'refunded';
    order.updatedAt = now;
    return { refunded: false };
  }

  const refundAmount = Math.round(order.financials.totalCustomerPayable);
  const customer = users.find((u) => u.id === order.customerId);
  if (customer) {
    customer.walletBalance = Math.round(customer.walletBalance + refundAmount);
  }
  order.settlementStatus = 'refunded';
  order.escrowStage = 'refunded';
  order.updatedAt = now;

  const tx: WalletTransaction = {
    id: `tx-ref-${Date.now()}`,
    orderId: order.id,
    targetUserId: customer?.id || order.customerId,
    fromUser: 'حساب ضمان كنز اليمن',
    toUser: customer?.name || order.customerName,
    walletProvider: order.paymentMethod,
    referenceCode: `REF-${order.trackingCode}`,
    amount: refundAmount,
    txType: 'order_refund',
    status: 'verified',
    note: `استرجاع كامل مبلغ الطلب الملغي ${order.trackingCode} إلى محفظة العميل`,
    createdAt: now,
  };

  return { refunded: true, transaction: tx };
}

export function verifyIncomingEscrowPayment(params: {
  order: PlatformOrder;
  transactions: WalletTransaction[];
  approved: boolean;
  verifiedByName: string;
  now?: string;
}): {
  ok: boolean;
  error?: string;
  escrowStage: EscrowStage;
  paymentVerificationStatus: PaymentVerificationStatus;
} {
  const { order, transactions, approved, verifiedByName } = params;
  const now = params.now || new Date().toISOString();

  if (order.paymentMethod === 'cod' && !order.paidFromWallet) {
    return {
      ok: false,
      error: 'هذا الطلب نقدي عند الاستلام ولا يحتاج إلى مطابقة حوالة مسبقة.',
      escrowStage: resolveOrderEscrowStage(order),
      paymentVerificationStatus: 'cod_cash',
    };
  }

  if (order.status === 'cancelled' || order.settlementStatus === 'refunded') {
    return {
      ok: false,
      error: 'هذا الطلب ملغي ولا يمكن اعتماد حوالته.',
      escrowStage: resolveOrderEscrowStage(order),
      paymentVerificationStatus: order.paymentVerificationStatus || 'rejected',
    };
  }

  if (order.paymentVerificationStatus === 'verified_wallet' || order.paymentVerificationStatus === 'verified_transfer') {
    return {
      ok: false,
      error: 'تم التحقق من دفعة الضمان لهذا الطلب مسبقاً.',
      escrowStage: resolveOrderEscrowStage(order),
      paymentVerificationStatus: order.paymentVerificationStatus,
    };
  }

  const incomingTx = transactions.find(
    (t) => t.orderId === order.id && t.txType === 'customer_payment'
  );

  if (approved) {
    if (!order.paidFromWallet) {
      const refCheck = validateRealTransferReference(order.paymentReference);
      if (!refCheck.ok) {
        return {
          ok: false,
          error:
            'لا يمكن اعتماد هذا الطلب مالياً بدون رقم حوالة مرجعي حقيقي من العميل.',
          escrowStage: 'awaiting_payment_verification',
          paymentVerificationStatus: 'pending_transfer_check',
        };
      }
      order.paymentReference = refCheck.reference;
    }

    order.paymentVerificationStatus = 'verified_transfer';
    order.escrowStage = 'held_in_escrow';
    order.escrowVerifiedAt = now;
    if (order.status === 'pending_review') {
      const hasAssignedTransportDriver =
        Boolean(order.driverId) && order.sourceKind === 'direct_transport';
      order.status = hasAssignedTransportDriver
        ? 'driver_assigned'
        : 'awaiting_driver';
      order.coordinates.driverProgress = hasAssignedTransportDriver ? 35 : 20;
    }
    order.updatedAt = now;
    if (incomingTx) {
      incomingTx.status = 'verified';
      incomingTx.note = `${incomingTx.note || ''} · معتمد بالضمان بواسطة ${verifiedByName}`.trim();
    }
    return {
      ok: true,
      escrowStage: 'held_in_escrow',
      paymentVerificationStatus: 'verified_transfer',
    };
  }

  order.paymentVerificationStatus = 'rejected';
  order.escrowStage = 'refunded';
  order.settlementStatus = 'refunded';
  order.status = 'cancelled';
  order.coordinates.driverProgress = 0;
  order.updatedAt = now;
  if (incomingTx) {
    incomingTx.status = 'rejected';
    incomingTx.note = `${incomingTx.note || ''} · مرفوض لعدم مطابقة الحوالة (${verifiedByName})`.trim();
  }
  return {
    ok: true,
    escrowStage: 'refunded',
    paymentVerificationStatus: 'rejected',
  };
}

export function confirmDeliveryWithEscrowRelease(params: {
  order: PlatformOrder;
  users: PlatformUser[];
  stores: StoreVendor[];
  driverWallet?: DriverWallet;
  deliveryPinInput?: string;
  customerConfirmed?: boolean;
  actorRole:
    | 'customer'
    | 'driver'
    | 'admin'
    | 'staff'
    | 'merchant'
    | 'craftsman'
    | 'hospital'
    | 'clinic'
    | 'pharmacy'
    | 'medical_wholesaler'
    | 'doctor';
  now?: string;
}): {
  ok: boolean;
  released: boolean;
  awaitingCustomerConfirm: boolean;
  error?: string;
  transactions: WalletTransaction[];
  driverWallet?: DriverWallet;
} {
  const {
    order,
    users,
    stores,
    deliveryPinInput,
    customerConfirmed,
    actorRole,
  } = params;
  const now = params.now || new Date().toISOString();

  if (order.disputeStatus === 'open' || order.escrowStage === 'disputed') {
    return {
      ok: false,
      released: false,
      awaitingCustomerConfirm: false,
      error: 'الطلب مجمد لوجود نزاع مفتوح — يرجى انتظار قرار التحكيم الإداري.',
      transactions: [],
    };
  }

  if (order.status === 'cancelled') {
    return {
      ok: false,
      released: false,
      awaitingCustomerConfirm: false,
      error: 'لا يمكن تأكيد تسليم طلب ملغي.',
      transactions: [],
    };
  }

  if (
    order.paymentVerificationStatus === 'pending_transfer_check' ||
    order.paymentVerificationStatus === 'rejected'
  ) {
    return {
      ok: false,
      released: false,
      awaitingCustomerConfirm: false,
      error: 'لا يمكن تسليم الطلب أو تحرير الضمان قبل مطابقة واعتماد حوالة العميل من المالية.',
      transactions: [],
    };
  }

  if (
    order.paymentMethod === 'cod' &&
    !order.paidFromWallet &&
    order.highValueConfirmed === false
  ) {
    return {
      ok: false,
      released: false,
      awaitingCustomerConfirm: false,
      error: 'لا يمكن تسليم الطلب النقدي المرتفع القيمة قبل تأكيد التحقق المطلوب.',
      transactions: [],
    };
  }

  if (
    order.settlementStatus === 'verified' &&
    order.escrowStage === 'released_to_all'
  ) {
    return {
      ok: true,
      released: false,
      awaitingCustomerConfirm: false,
      transactions: [],
    };
  }

  const trimmedPin = (deliveryPinInput || '').trim();
  const hasOrderPin = Boolean(order.deliveryPin && order.deliveryPin.trim().length > 0);
  const pinMatches = hasOrderPin && trimmedPin === order.deliveryPin;

  if (trimmedPin.length > 0 && hasOrderPin && !pinMatches) {
    return {
      ok: false,
      released: false,
      awaitingCustomerConfirm: false,
      error: 'رمز أمان التسليم (PIN) غير صحيح — اطلب الرمز المكون من 4 أرقام من العميل بعد فحصه للطلب.',
      transactions: [],
    };
  }

  const isCod = order.paymentMethod === 'cod' && !order.paidFromWallet;
  const isAuthorizedForImmediateRelease =
    Boolean(customerConfirmed) ||
    pinMatches ||
    actorRole === 'admin' ||
    actorRole === 'staff' ||
    !hasOrderPin;

  order.status = 'delivered';
  order.coordinates.driverProgress = 100;
  order.openBoxDisputeAllowedUntil = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  order.updatedAt = now;
  if (customerConfirmed || pinMatches) {
    order.customerConfirmedReceipt = true;
  }

  if (isCod) {
    const isDigitalDoorstep = Boolean(
      order.doorstepPaymentMethod && order.doorstepPaymentMethod !== 'cod'
    );
    const orderTotal = Math.round(order.financials.totalCustomerPayable);
    const driverNetFee = Math.round(order.financials.driverNetEarnings);
    const merchantPayout = Math.round(order.financials.merchantNetPayout);
    const appCommission = Math.round(order.financials.totalPlatformRevenue);

    if (params.driverWallet) {
      if (!isDigitalDoorstep) {
        params.driverWallet.currentCashCustody = Math.round(
          params.driverWallet.currentCashCustody + orderTotal
        );
        if (params.driverWallet.currentCashCustody >= params.driverWallet.creditLimit) {
          params.driverWallet.status = 'SETTLEMENT_REQUIRED';
        }
      }
      params.driverWallet.availableEarnings = Math.round(
        params.driverWallet.availableEarnings + driverNetFee
      );
      params.driverWallet.totalOrdersDelivered =
        (params.driverWallet.totalOrdersDelivered || 0) + 1;
      params.driverWallet.tier = computeDriverTier(params.driverWallet);
      params.driverWallet.updatedAt = now;
    }

    const createdTxs: WalletTransaction[] = [];
    if (order.settlementStatus === 'pending') {
      order.escrowStage = isDigitalDoorstep ? 'released_to_all' : 'cod_awaiting_settlement';
      if (isDigitalDoorstep) {
        order.settlementStatus = 'verified';
        order.escrowReleasedAt = now;
        const store = stores.find((s) => s.id === order.storeId);
        const merchant = store
          ? users.find((u) => u.id === store.ownerId)
          : order.sellerUserId
            ? users.find((u) => u.id === order.sellerUserId)
            : undefined;
        const driver = order.driverId
          ? users.find((u) => u.id === order.driverId)
          : undefined;
        const adminUser = users.find((u) => u.role === 'admin');

        if (merchant && merchantPayout > 0) {
          merchant.walletBalance = Math.round(merchant.walletBalance + merchantPayout);
          createdTxs.push({
            id: `tx-qr-mrc-${Date.now()}-${Math.floor(Math.random() * 90)}`,
            orderId: order.id,
            actorUserId: order.customerId,
            targetUserId: merchant.id,
            fromUser: 'بوابة الدفع عند الباب (QR)',
            toUser: store?.name || merchant.name || order.storeName,
            walletProvider: order.doorstepPaymentMethod || order.paymentMethod,
            referenceCode: order.doorstepPaymentRef || `QR-${order.trackingCode}`,
            amount: merchantPayout,
            txType: 'merchant_payout',
            status: 'verified',
            note: `تحويل فوري لمستحق التاجر عبر سداد QR عند الباب للطلب ${order.trackingCode}`,
            createdAt: now,
          });
        }
        if (driver && driverNetFee > 0) {
          driver.walletBalance = Math.round(driver.walletBalance + driverNetFee);
          createdTxs.push({
            id: `tx-qr-drv-${Date.now() + 1}-${Math.floor(Math.random() * 90)}`,
            orderId: order.id,
            actorUserId: order.customerId,
            targetUserId: driver.id,
            fromUser: 'بوابة الدفع عند الباب (QR)',
            toUser: driver.name,
            walletProvider: order.doorstepPaymentMethod || order.paymentMethod,
            referenceCode: order.doorstepPaymentRef || `QR-${order.trackingCode}`,
            amount: driverNetFee,
            txType: 'driver_settlement',
            status: 'verified',
            note: `إضافة أجرة التوصيل لمحفظة الكابتن عبر سداد QR للطلب ${order.trackingCode}`,
            createdAt: now,
          });
        }
        if (adminUser && appCommission > 0) {
          adminUser.walletBalance = Math.round(adminUser.walletBalance + appCommission);
          createdTxs.push({
            id: `tx-qr-app-${Date.now() + 2}-${Math.floor(Math.random() * 90)}`,
            orderId: order.id,
            actorUserId: order.customerId,
            targetUserId: adminUser.id,
            fromUser: 'بوابة الدفع عند الباب (QR)',
            toUser: 'خزينة عمولات كنز اليمن',
            walletProvider: order.doorstepPaymentMethod || order.paymentMethod,
            referenceCode: order.doorstepPaymentRef || `QR-${order.trackingCode}`,
            amount: appCommission,
            txType: 'order_commission',
            status: 'verified',
            note: `عمولة المنصة من سداد QR عند الباب للطلب ${order.trackingCode}`,
            createdAt: now,
          });
        }
      }
    }
    return {
      ok: true,
      released: isDigitalDoorstep,
      awaitingCustomerConfirm: false,
      transactions: createdTxs,
      driverWallet: params.driverWallet,
    };
  }

  if (!isAuthorizedForImmediateRelease) {
    order.escrowStage = 'held_in_escrow';
    return {
      ok: true,
      released: false,
      awaitingCustomerConfirm: true,
      transactions: [],
    };
  }

  const res = settleOrderOnDelivery({ order, users, stores, now });
  if (params.driverWallet && res.settled) {
    params.driverWallet.availableEarnings = Math.round(
      params.driverWallet.availableEarnings + Math.round(order.financials.driverNetEarnings)
    );
    params.driverWallet.totalOrdersDelivered =
      (params.driverWallet.totalOrdersDelivered || 0) + 1;
    params.driverWallet.tier = computeDriverTier(params.driverWallet);
    params.driverWallet.updatedAt = now;
  }
  return {
    ok: true,
    released: res.settled,
    awaitingCustomerConfirm: false,
    transactions: res.transactions,
    driverWallet: params.driverWallet,
  };
}

export function openOrderDispute(params: {
  order: PlatformOrder;
  reason: string;
  openedByName: string;
  now?: string;
}): { ok: boolean; error?: string } {
  const { order, reason, openedByName } = params;
  const now = params.now || new Date().toISOString();

  if (order.status === 'cancelled' || order.settlementStatus === 'refunded') {
    return { ok: false, error: 'الطلب ملغي ومسترد مسبقاً.' };
  }
  if (order.escrowStage === 'released_to_all' || order.settlementStatus === 'verified') {
    return { ok: false, error: 'تم تحرير الضمان وتصفية الطلب مسبقاً، تواصل مع الدعم الإداري.' };
  }
  if (order.disputeStatus === 'open') {
    return { ok: false, error: 'يوجد نزاع مفتوح بالفعل على هذا الطلب.' };
  }

  order.disputeStatus = 'open';
  order.disputeReason = reason.trim();
  order.disputeOpenedBy = openedByName;
  order.escrowStage = 'disputed';
  order.updatedAt = now;
  return { ok: true };
}

export function resolveOrderDispute(params: {
  order: PlatformOrder;
  users: PlatformUser[];
  stores: StoreVendor[];
  resolution: 'refund_customer' | 'release_to_parties';
  actorName: string;
  note?: string;
  now?: string;
}): {
  ok: boolean;
  error?: string;
  transactions: WalletTransaction[];
} {
  const { order, users, stores, resolution, actorName, note } = params;
  const now = params.now || new Date().toISOString();

  if (order.disputeStatus !== 'open' && order.escrowStage !== 'disputed') {
    return {
      ok: false,
      error: 'لا يوجد نزاع مفتوح على هذا الطلب.',
      transactions: [],
    };
  }

  if (resolution === 'refund_customer') {
    order.disputeStatus = 'resolved_refund';
    order.disputeResolvedNote =
      note?.trim() || `قرار تحكيم (${actorName}): إرجاع كامل المبلغ للعميل`;
    order.status = 'cancelled';
    order.coordinates.driverProgress = 0;

    const hasVerifiedHeldFunds =
      order.paymentVerificationStatus !== 'pending_transfer_check' &&
      order.paymentVerificationStatus !== 'rejected';
    const refund = hasVerifiedHeldFunds
      ? refundCancelledOrder({ order, users, actorName, now })
      : { refunded: false, transaction: undefined };
    order.settlementStatus = 'refunded';
    order.escrowStage = 'refunded';
    order.updatedAt = now;
    return {
      ok: true,
      transactions: refund.transaction ? [refund.transaction] : [],
    };
  }

  // release_to_parties
  const isCod = order.paymentMethod === 'cod' && !order.paidFromWallet;
  if (
    !isCod &&
    (order.paymentVerificationStatus === 'pending_transfer_check' ||
      order.paymentVerificationStatus === 'rejected')
  ) {
    return {
      ok: false,
      error: 'لا يمكن تحرير مستحقات نزاع لطلب لم تُعتمد حوالته المالية من قسم المالية بعد.',
      transactions: [],
    };
  }

  order.disputeStatus = 'resolved_release';
  order.disputeResolvedNote =
    note?.trim() || `قرار تحكيم (${actorName}): تحرير المستحقات للتاجر والسائق والموقع`;
  order.status = 'delivered';
  order.coordinates.driverProgress = 100;

  if (isCod) {
    order.escrowStage =
      order.settlementStatus === 'verified'
        ? 'released_to_all'
        : 'cod_awaiting_settlement';
    order.updatedAt = now;
    return { ok: true, transactions: [] };
  }

  const release = settleOrderOnDelivery({ order, users, stores, now });
  order.escrowStage = 'released_to_all';
  order.updatedAt = now;
  return { ok: true, transactions: release.transactions };
}

export interface PlatformLedgerSummary {
  totalGmv: number;
  escrowHeldBalance: number;
  realizedPlatformRevenue: number;
  projectedPlatformRevenue: number;
  totalUserWalletsLiability: number;
  adminTreasuryBalance: number;
  pendingPayoutsTotal: number;
  pendingPayoutsCount: number;
  verifiedPayoutsTotal: number;
  totalTopupsVerified: number;
  totalRefunded: number;
  driverRemittedPendingAmount: number;
  driverRemittedPendingCount: number;
}

export interface WalletAccountRegisterEntry {
  userId: string;
  name: string;
  phone: string;
  role: UserRole;
  accountStatus: PlatformUser['accountStatus'];
  walletBalance: number;
  transactionCount: number;
  verifiedCredits: number;
  verifiedDebits: number;
  pendingAmount: number;
  pendingCount: number;
  lastActivityAt?: string;
}

function normalizeAccountParty(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function buildWalletAccountRegister(params: {
  users: PlatformUser[];
  transactions: WalletTransaction[];
  stores?: StoreVendor[];
}): WalletAccountRegisterEntry[] {
  const { users, transactions, stores = [] } = params;
  const entries = new Map<string, WalletAccountRegisterEntry>();
  const aliases = new Map<string, Set<string>>();
  const addAlias = (name: string | undefined, userId: string) => {
    if (!name?.trim()) return;
    const key = normalizeAccountParty(name);
    const owners = aliases.get(key) || new Set<string>();
    owners.add(userId);
    aliases.set(key, owners);
  };

  for (const user of users) {
    entries.set(user.id, {
      userId: user.id,
      name: user.name,
      phone: user.phone,
      role: user.role,
      accountStatus: user.accountStatus,
      walletBalance: Math.max(0, Math.round(user.walletBalance || 0)),
      transactionCount: 0,
      verifiedCredits: 0,
      verifiedDebits: 0,
      pendingAmount: 0,
      pendingCount: 0,
    });
    addAlias(user.name, user.id);
    addAlias(user.storeName, user.id);
  }
  for (const store of stores) {
    if (entries.has(store.ownerId)) addAlias(store.name, store.ownerId);
  }

  for (const transaction of transactions) {
    const from = aliases.get(normalizeAccountParty(transaction.fromUser));
    const to = aliases.get(normalizeAccountParty(transaction.toUser));
    const relatedUserIds = new Set<string>();
    if (entries.has(transaction.actorUserId || '')) relatedUserIds.add(transaction.actorUserId!);
    if (entries.has(transaction.targetUserId || '')) relatedUserIds.add(transaction.targetUserId!);
    from?.forEach((userId) => relatedUserIds.add(userId));
    to?.forEach((userId) => relatedUserIds.add(userId));

    for (const userId of relatedUserIds) {
      const entry = entries.get(userId)!;
      const actorMatch = transaction.actorUserId === userId;
      const targetMatch = transaction.targetUserId === userId;
      const fromMatch = from?.has(userId) || false;
      const toMatch = to?.has(userId) || false;
      const actorCredits = actorMatch &&
        (transaction.txType === 'wallet_topup' || transaction.txType === 'order_refund');
      const actorDebits = actorMatch &&
        (transaction.txType === 'customer_payment' || transaction.txType === 'delivery_transfer');

      entry.transactionCount += 1;
      if (!entry.lastActivityAt || transaction.createdAt > entry.lastActivityAt) {
        entry.lastActivityAt = transaction.createdAt;
      }
      if (transaction.status === 'pending') {
        entry.pendingCount += 1;
        entry.pendingAmount += Math.round(transaction.amount);
      }
      if (transaction.status !== 'verified') continue;
      if (fromMatch || actorDebits) entry.verifiedDebits += Math.round(transaction.amount);
      if (toMatch || targetMatch || actorCredits) entry.verifiedCredits += Math.round(transaction.amount);
    }
  }

  return Array.from(entries.values()).sort(
    (a, b) => b.walletBalance - a.walletBalance || a.name.localeCompare(b.name, 'ar')
  );
}

export function computePlatformLedgerSummary(params: {
  orders: PlatformOrder[];
  users: PlatformUser[];
  transactions: WalletTransaction[];
}): PlatformLedgerSummary {
  const { orders, users, transactions } = params;

  const nonCancelled = orders.filter((o) => o.status !== 'cancelled');
  const totalGmv = nonCancelled.reduce(
    (sum, o) => sum + Math.round(o.financials.totalCustomerPayable),
    0
  );

  const escrowHeldBalance = nonCancelled
    .filter(
      (o) =>
        (o.paymentMethod !== 'cod' || Boolean(o.paidFromWallet)) &&
        o.settlementStatus === 'pending' &&
        o.paymentVerificationStatus !== 'pending_transfer_check' &&
        o.paymentVerificationStatus !== 'rejected'
    )
    .reduce((sum, o) => sum + Math.round(o.financials.totalCustomerPayable), 0);

  const realizedPlatformRevenue = nonCancelled
    .filter(
      (o) =>
        o.status === 'delivered' ||
        o.settlementStatus === 'transferred' ||
        o.settlementStatus === 'verified' ||
        o.settlementStatus === 'driver_remitted'
    )
    .reduce((sum, o) => sum + Math.round(o.financials.totalPlatformRevenue), 0);

  const projectedPlatformRevenue = nonCancelled
    .filter(
      (o) =>
        o.status !== 'delivered' &&
        o.settlementStatus !== 'transferred' &&
        o.settlementStatus !== 'verified' &&
        o.settlementStatus !== 'driver_remitted'
    )
    .reduce((sum, o) => sum + Math.round(o.financials.totalPlatformRevenue), 0);

  const driverRemittedOrders = nonCancelled.filter(
    (o) => o.settlementStatus === 'driver_remitted'
  );
  const driverRemittedPendingAmount = driverRemittedOrders.reduce(
    (sum, o) =>
      sum +
      Math.round(o.financials.merchantNetPayout) +
      Math.round(o.financials.totalPlatformRevenue),
    0
  );

  const totalUserWalletsLiability = users
    .filter((u) => u.role !== 'admin')
    .reduce((sum, u) => sum + Math.max(0, Math.round(u.walletBalance)), 0);

  const adminTreasuryBalance = users
    .filter((u) => u.role === 'admin')
    .reduce((sum, u) => sum + Math.max(0, Math.round(u.walletBalance)), 0);

  const pendingWithdrawals = transactions.filter(
    (t) =>
      t.status === 'pending' &&
      (t.txType === 'driver_settlement' || t.txType === 'merchant_payout')
  );
  const pendingPayoutsTotal = pendingWithdrawals.reduce(
    (sum, t) => sum + Math.round(t.amount),
    0
  );

  const verifiedPayoutsTotal = transactions
    .filter(
      (t) =>
        t.status === 'verified' &&
        t.fromUser === 'خزينة كنز اليمن' &&
        (t.txType === 'driver_settlement' || t.txType === 'merchant_payout')
    )
    .reduce((sum, t) => sum + Math.round(t.amount), 0);

  const totalTopupsVerified = transactions
    .filter((t) => t.status === 'verified' && t.txType === 'wallet_topup')
    .reduce((sum, t) => sum + Math.round(t.amount), 0);

  const totalRefunded = transactions
    .filter((t) => t.status === 'verified' && t.txType === 'order_refund')
    .reduce((sum, t) => sum + Math.round(t.amount), 0);

  return {
    totalGmv,
    escrowHeldBalance,
    realizedPlatformRevenue,
    projectedPlatformRevenue,
    totalUserWalletsLiability,
    adminTreasuryBalance,
    pendingPayoutsTotal,
    pendingPayoutsCount: pendingWithdrawals.length,
    verifiedPayoutsTotal,
    totalTopupsVerified,
    totalRefunded,
    driverRemittedPendingAmount,
    driverRemittedPendingCount: driverRemittedOrders.length,
  };
}

export function getTransactionsForUser(
  user: PlatformUser | null | undefined,
  transactions: WalletTransaction[],
  stores: StoreVendor[]
): WalletTransaction[] {
  if (!user) return [];
  if (user.role === 'admin' || user.role === 'staff') {
    return transactions;
  }
  return getTransactionsForAccount(user, transactions, stores);
}

export function getTransactionsForAccount(
  user: PlatformUser,
  transactions: WalletTransaction[],
  stores: StoreVendor[]
): WalletTransaction[] {
  const ownedStoreNames = new Set(
    stores.filter((s) => s.ownerId === user.id).map((s) => s.name)
  );
  return transactions.filter((tx) => {
    if (tx.actorUserId === user.id || tx.targetUserId === user.id) return true;
    if (tx.fromUser.includes(user.name) || tx.toUser.includes(user.name)) {
      return true;
    }
    for (const storeName of ownedStoreNames) {
      if (tx.fromUser.includes(storeName) || tx.toUser.includes(storeName)) {
        return true;
      }
    }
    return false;
  });
}
