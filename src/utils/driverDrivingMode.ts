import type {
  DirectTransportRequest,
  OrderStatus,
  PlatformOrder,
  RealtimeNotification,
} from '../types/platform';
import { isValidGeoCoordinate } from './authPersistence';
import { formatYER } from './commissionEngine';
import {
  formatDistanceAr,
  getGovernorateCenter,
  haversineDistanceKm,
  isValidLatLng,
  type GeoPoint,
} from './geoLocationEngine';

export interface DriverNextStepMeta {
  nextStatus: OrderStatus | null;
  labelAr: string;
  stageTitleAr: string;
  needsPickupPin: boolean;
  needsDeliveryPin: boolean;
  destinationType: 'pickup' | 'dropoff' | 'done';
  destinationLabelAr: string;
}

export interface NearbyOrderMatch {
  order: PlatformOrder;
  pickupDistanceKm: number;
  tripDistanceKm: number;
  distanceLabelAr: string;
  isExactGps: boolean;
  withinRadius: boolean;
}

export interface NearbyDirectMatch {
  request: DirectTransportRequest;
  pickupDistanceKm: number;
  distanceLabelAr: string;
  isExactGps: boolean;
  withinRadius: boolean;
}

export type DeliveryUrgencyLevel = 'on_track' | 'hurry' | 'overdue';

export interface DeliveryTimerEvaluation {
  elapsedSeconds: number;
  targetSeconds: number;
  remainingSeconds: number;
  overdueSeconds: number;
  elapsedClock: string;
  remainingClock: string;
  progressPct: number;
  urgencyLevel: DeliveryUrgencyLevel;
  badgeLabelAr: string;
  speedAlertHeadlineAr: string;
  speedAlertVoiceAr: string;
}

export function isDriverRoadAlert(notif: RealtimeNotification): boolean {
  if (!notif) return false;
  if (
    notif.section === 'driver' ||
    notif.section === 'transport' ||
    notif.section === 'tracking'
  ) {
    return true;
  }
  const kind = notif.kind || '';
  return (
    kind.startsWith('order') ||
    kind.startsWith('transport') ||
    kind === 'chat:message' ||
    kind === 'dispute' ||
    kind === 'dispute:updated' ||
    kind === 'escrow' ||
    kind === 'system:alert' ||
    Boolean(notif.orderId) ||
    Boolean(notif.transportId)
  );
}

function getPriorityRank(notif: RealtimeNotification): number {
  if (notif.priority === 'urgent') return 4;
  if (notif.priority === 'high') return 3;
  if (isDriverRoadAlert(notif)) return 2;
  return 1;
}

export function prioritizeDriverRoadNotifications(
  notifications: RealtimeNotification[],
  options?: { onlyUnread?: boolean; limit?: number }
): RealtimeNotification[] {
  const onlyUnread = Boolean(options?.onlyUnread);
  const filtered = (notifications || []).filter((n) => {
    if (!n) return false;
    if (onlyUnread && n.read) return false;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    const readDiff = Number(Boolean(a.read)) - Number(Boolean(b.read));
    if (readDiff !== 0) return readDiff;
    const prioDiff = getPriorityRank(b) - getPriorityRank(a);
    if (prioDiff !== 0) return prioDiff;
    const tA = new Date(a.createdAt || 0).getTime() || 0;
    const tB = new Date(b.createdAt || 0).getTime() || 0;
    return tB - tA;
  });

  if (options?.limit && options.limit > 0) {
    return sorted.slice(0, options.limit);
  }
  return sorted;
}

export function resolveDriverNextStepMeta(order: PlatformOrder): DriverNextStepMeta {
  if (order.status === 'driver_assigned') {
    return {
      nextStatus: 'picked_up',
      labelAr: 'تأكيد الاستلام من المتجر',
      stageTitleAr: 'التوجه للمتجر للاستلام',
      needsPickupPin: true,
      needsDeliveryPin: false,
      destinationType: 'pickup',
      destinationLabelAr: `${order.storeName} — ${order.pickupGovernorate} (${order.pickupDistrict})`,
    };
  }
  if (order.status === 'picked_up') {
    return {
      nextStatus: 'in_transit',
      labelAr: 'بدء التوصيل (في الطريق للعميل)',
      stageTitleAr: 'تم الاستلام — انطلق للعميل',
      needsPickupPin: false,
      needsDeliveryPin: false,
      destinationType: 'dropoff',
      destinationLabelAr: `${order.customerName} — ${order.dropoffGovernorate} (${order.dropoffDistrict})`,
    };
  }
  if (order.status === 'in_transit') {
    return {
      nextStatus: 'delivered',
      labelAr: 'تأكيد التسليم للعميل',
      stageTitleAr: 'الوصول للعميل وإتمام التسليم',
      needsPickupPin: false,
      needsDeliveryPin: true,
      destinationType: 'dropoff',
      destinationLabelAr: `${order.customerName} — ${order.dropoffAddress || `${order.dropoffGovernorate} - ${order.dropoffDistrict}`}`,
    };
  }
  return {
    nextStatus: null,
    labelAr: 'الرحلة مكتملة',
    stageTitleAr: 'مكتملة',
    needsPickupPin: false,
    needsDeliveryPin: false,
    destinationType: 'done',
    destinationLabelAr: `${order.dropoffGovernorate} (${order.dropoffDistrict})`,
  };
}

export function buildDriverMapsUrl(order: PlatformOrder): string {
  const step = resolveDriverNextStepMeta(order);
  const coords = order.coordinates;
  if (step.destinationType === 'pickup') {
    if (coords && isValidGeoCoordinate(coords.pickupLat, coords.pickupLng)) {
      return `https://www.google.com/maps/dir/?api=1&destination=${coords.pickupLat},${coords.pickupLng}`;
    }
    const query = [order.storeName, order.pickupDistrict, order.pickupGovernorate, 'اليمن']
      .filter(Boolean)
      .join(' ');
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }

  if (coords && isValidGeoCoordinate(coords.dropoffLat, coords.dropoffLng)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${coords.dropoffLat},${coords.dropoffLng}`;
  }
  const query = [order.dropoffAddress, order.dropoffDistrict, order.dropoffGovernorate, 'اليمن']
    .filter(Boolean)
    .join(' ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function buildDirectTransportMapsUrl(req: DirectTransportRequest): string {
  if (isValidLatLng(req.pickupLat, req.pickupLng)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${req.pickupLat},${req.pickupLng}`;
  }
  const query = [
    req.pickupAddress,
    req.pickupDistrict,
    req.pickupGovernorate,
    'إلى',
    req.dropoffAddress,
    req.dropoffDistrict,
    req.dropoffGovernorate,
  ]
    .filter(Boolean)
    .join(' ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function buildDriverOrderVoiceBriefing(order: PlatformOrder): string {
  const step = resolveDriverNextStepMeta(order);
  const isCodUnpaid = order.paymentMethod === 'cod' && !order.paidFromWallet;
  const totalToCollect =
    (order.financials?.orderSubtotal || 0) + (order.financials?.deliveryFee || 0);
  const driverProfit = order.financials?.driverNetEarnings || 0;

  const paymentPhrase = isCodUnpaid
    ? `الدفع نقدي عند التسليم بمبلغ ${formatYER(totalToCollect)}.`
    : 'الطلب مدفوع مسبقاً عبر المحفظة الإلكترونية.';

  if (step.destinationType === 'pickup') {
    return `طلب رقم ${order.trackingCode}. الخطوة الحالية: التوجه للاستلام من ${order.storeName} في ${order.pickupDistrict} بمحافظة ${order.pickupGovernorate}. الوجهة النهائية: ${order.dropoffDistrict}. ${paymentPhrase} صافي ربحك ${formatYER(driverProfit)}.`;
  }

  if (order.status === 'picked_up' || order.status === 'in_transit') {
    return `طلب رقم ${order.trackingCode}. الخطوة الحالية: ${step.stageTitleAr}. العميل ${order.customerName} في ${order.dropoffGovernorate}، ${order.dropoffDistrict}، العنوان: ${order.dropoffAddress || 'غير محدد'}. ${paymentPhrase} صافي ربحك ${formatYER(driverProfit)}.`;
  }

  return `طلب رقم ${order.trackingCode} من ${order.storeName} إلى ${order.dropoffDistrict} مكتمل. صافي ربحك ${formatYER(driverProfit)}.`;
}

export function buildDriverAlertsVoiceSummary(
  notifications: RealtimeNotification[],
  maxItems = 3
): string {
  const unread = prioritizeDriverRoadNotifications(notifications, {
    onlyUnread: true,
    limit: maxItems,
  });
  if (unread.length === 0) {
    return 'لا توجد تنبيهات جديدة غير مقروءة حالياً. طريقك آمن.';
  }
  const totalUnread = notifications.filter((n) => !n.read).length;
  const parts = unread.map((n, idx) => {
    const label = idx === 0 ? 'الأول' : idx === 1 ? 'الثاني' : 'الثالث';
    const body = (n.body || '').trim();
    return `${label}: ${n.title}${body ? `، ${body}` : ''}`;
  });
  return `لديك ${totalUnread} ${totalUnread === 1 ? 'تنبيه غير مقروء' : 'تنبيهات غير مقروءة'}. ${parts.join('. ')}.`;
}

/**
 * Evaluates distance from driver's current coordinates (or fallback governorate center)
 * to each available order pickup location and flags those within `radiusKm`.
 */
export function findNearbyOrdersForDriver(
  orders: PlatformOrder[],
  driverOrigin: GeoPoint | null,
  radiusKm = 5,
  fallbackGovernorate?: string
): NearbyOrderMatch[] {
  const effectiveOrigin =
    driverOrigin && isValidLatLng(driverOrigin.lat, driverOrigin.lng)
      ? driverOrigin
      : fallbackGovernorate
        ? getGovernorateCenter(fallbackGovernorate)
        : null;

  if (!effectiveOrigin) return [];

  const usingRealOrigin = Boolean(
    driverOrigin && isValidLatLng(driverOrigin.lat, driverOrigin.lng)
  );

  return orders
    .map((order): NearbyOrderMatch => {
      const hasPickupGps = isValidLatLng(
        order.coordinates?.pickupLat,
        order.coordinates?.pickupLng
      );
      const pickupPoint = hasPickupGps
        ? { lat: order.coordinates.pickupLat, lng: order.coordinates.pickupLng }
        : getGovernorateCenter(order.pickupGovernorate);

      const hasDropoffGps = isValidLatLng(
        order.coordinates?.dropoffLat,
        order.coordinates?.dropoffLng
      );
      const dropoffPoint = hasDropoffGps
        ? { lat: order.coordinates.dropoffLat, lng: order.coordinates.dropoffLng }
        : getGovernorateCenter(order.dropoffGovernorate);

      const pickupDistanceKm = haversineDistanceKm(
        effectiveOrigin.lat,
        effectiveOrigin.lng,
        pickupPoint.lat,
        pickupPoint.lng
      );
      const tripDistanceKm = haversineDistanceKm(
        pickupPoint.lat,
        pickupPoint.lng,
        dropoffPoint.lat,
        dropoffPoint.lng
      );

      const isExactGps = usingRealOrigin && hasPickupGps;
      const distLabel = formatDistanceAr(pickupDistanceKm) || `${pickupDistanceKm} كم`;

      return {
        order,
        pickupDistanceKm,
        tripDistanceKm,
        distanceLabelAr: isExactGps ? `على بُعد ${distLabel}` : `قرابة ${distLabel} (تقديري)`,
        isExactGps,
        withinRadius: pickupDistanceKm <= Math.max(0.5, radiusKm),
      };
    })
    .sort((a, b) => a.pickupDistanceKm - b.pickupDistanceKm);
}

export function findNearbyDirectRequestsForDriver(
  requests: DirectTransportRequest[],
  driverOrigin: GeoPoint | null,
  radiusKm = 8,
  fallbackGovernorate?: string
): NearbyDirectMatch[] {
  const effectiveOrigin =
    driverOrigin && isValidLatLng(driverOrigin.lat, driverOrigin.lng)
      ? driverOrigin
      : fallbackGovernorate
        ? getGovernorateCenter(fallbackGovernorate)
        : null;

  if (!effectiveOrigin) return [];

  const usingRealOrigin = Boolean(
    driverOrigin && isValidLatLng(driverOrigin.lat, driverOrigin.lng)
  );

  return requests
    .map((request): NearbyDirectMatch => {
      const hasPickupGps = isValidLatLng(request.pickupLat, request.pickupLng);
      const pickupPoint = hasPickupGps
        ? { lat: request.pickupLat!, lng: request.pickupLng! }
        : getGovernorateCenter(request.pickupGovernorate);

      const pickupDistanceKm = haversineDistanceKm(
        effectiveOrigin.lat,
        effectiveOrigin.lng,
        pickupPoint.lat,
        pickupPoint.lng
      );

      const isExactGps = usingRealOrigin && hasPickupGps;
      const distLabel = formatDistanceAr(pickupDistanceKm) || `${pickupDistanceKm} كم`;

      return {
        request,
        pickupDistanceKm,
        distanceLabelAr: isExactGps ? `على بُعد ${distLabel}` : `قرابة ${distLabel} (تقديري)`,
        isExactGps,
        withinRadius: pickupDistanceKm <= Math.max(0.5, radiusKm),
      };
    })
    .sort((a, b) => a.pickupDistanceKm - b.pickupDistanceKm);
}

export function buildNearbyOrdersVoiceAlert(params: {
  nearbyOrders: NearbyOrderMatch[];
  nearbyDirectRequests?: NearbyDirectMatch[];
  radiusKm: number;
}): string {
  const inRadiusOrders = params.nearbyOrders.filter((m) => m.withinRadius);
  const inRadiusDirect = (params.nearbyDirectRequests || []).filter(
    (m) => m.withinRadius
  );
  const totalCount = inRadiusOrders.length + inRadiusDirect.length;

  if (totalCount === 0) {
    return `تم فحص موقعك الحالي. لا توجد طلبات قريبة ضمن نطاق ${params.radiusKm} كيلومتر حالياً.`;
  }

  const closestOrder = inRadiusOrders[0];
  const closestDirect = inRadiusDirect[0];
  const closestParts: string[] = [];

  if (closestOrder) {
    closestParts.push(
      `أقرب طلب متجر من ${closestOrder.order.storeName} ${closestOrder.distanceLabelAr} بصافي ربح ${formatYER(closestOrder.order.financials.driverNetEarnings)}`
    );
  }
  if (closestDirect) {
    closestParts.push(
      `وأقرب رحلة نقل ${closestDirect.request.cargoTitle} ${closestDirect.distanceLabelAr}`
    );
  }

  return `تنبيه طلبات قريبة من موقعك: يوجد ${totalCount} ${totalCount === 1 ? 'طلب قريب' : 'طلبات قريبة'} ضمن نطاق ${params.radiusKm} كيلومتر. ${closestParts.join('، ')}.`;
}

export function formatDurationClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function resolveOrderTargetMinutes(order: PlatformOrder): number {
  const interGov =
    order.pickupGovernorate &&
    order.dropoffGovernorate &&
    order.pickupGovernorate !== order.dropoffGovernorate;
  if (order.status === 'driver_assigned') {
    return interGov ? 25 : 15;
  }
  return interGov ? 90 : 35;
}

/**
 * Computes real-time elapsed timer, remaining SLA countdown, and urgency
 * alert messages to prompt drivers to speed up deliveries safely on time.
 */
export function evaluateDeliveryTimer(
  order: PlatformOrder,
  nowMs: number = Date.now(),
  customTargetMinutes?: number
): DeliveryTimerEvaluation {
  const startIso =
    order.status === 'picked_up' || order.status === 'in_transit'
      ? order.custodyTransferredAt || order.updatedAt || order.createdAt
      : order.updatedAt || order.createdAt;
  const parsedStartMs = new Date(startIso).getTime();
  const startMs = Number.isFinite(parsedStartMs) ? parsedStartMs : nowMs;
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - startMs) / 1000));

  const targetMinutes =
    typeof customTargetMinutes === 'number' && customTargetMinutes > 0
      ? customTargetMinutes
      : resolveOrderTargetMinutes(order);
  const targetSeconds = Math.max(60, Math.round(targetMinutes * 60));

  const remainingSeconds = Math.max(0, targetSeconds - elapsedSeconds);
  const overdueSeconds = Math.max(0, elapsedSeconds - targetSeconds);
  const progressPct = Math.min(
    100,
    Math.round((elapsedSeconds / targetSeconds) * 100)
  );

  let urgencyLevel: DeliveryUrgencyLevel = 'on_track';
  let badgeLabelAr = 'ضمن الوقت المثالي';
  let speedAlertHeadlineAr = 'الرحلة تسير وفق التوقيت المستهدف';
  let speedAlertVoiceAr = '';

  const stageSubject =
    order.status === 'driver_assigned'
      ? `استلام الطلب رقم ${order.trackingCode} من ${order.storeName}`
      : `توصيل الطلب رقم ${order.trackingCode} للعميل ${order.customerName}`;

  if (overdueSeconds > 0) {
    urgencyLevel = 'overdue';
    const lateMins = Math.max(1, Math.ceil(overdueSeconds / 60));
    badgeLabelAr = `متأخر ${lateMins} د — أسرع!`;
    speedAlertHeadlineAr = `تأخير بـ ${lateMins} ${lateMins === 1 ? 'دقيقة' : 'دقائق'} عن الوقت المستهدف — يرجى الإسراع في إتمام التسليم`;
    speedAlertVoiceAr = `تنبيه سرعة عاجل: تجاوزت الوقت المستهدف لـ ${stageSubject} بـ ${lateMins} ${lateMins === 1 ? 'دقيقة' : 'دقائق'}. يرجى الإسراع وإنهاء الخطوة الحالية.`;
  } else if (elapsedSeconds >= targetSeconds * 0.7) {
    urgencyLevel = 'hurry';
    const leftMins = Math.max(1, Math.ceil(remainingSeconds / 60));
    badgeLabelAr = `أسرع — متبقي ${leftMins} د`;
    speedAlertHeadlineAr = `اقترب موعد التسليم (متبقي ${leftMins} ${leftMins === 1 ? 'دقيقة' : 'دقائق'}) — حافظ على وتيرة سريعة`;
    speedAlertVoiceAr = `تذكير بالوقت: بقي ${leftMins} ${leftMins === 1 ? 'دقيقة' : 'دقائق'} فقط لإتمام ${stageSubject}. يرجى الإسراع لتفادي التأخير.`;
  } else {
    const leftMins = Math.max(1, Math.ceil(remainingSeconds / 60));
    speedAlertVoiceAr = `الوقت المتاح لـ ${stageSubject} هو ${leftMins} ${leftMins === 1 ? 'دقيقة' : 'دقائق'}.`;
  }

  return {
    elapsedSeconds,
    targetSeconds,
    remainingSeconds,
    overdueSeconds,
    elapsedClock: formatDurationClock(elapsedSeconds),
    remainingClock: formatDurationClock(remainingSeconds),
    progressPct,
    urgencyLevel,
    badgeLabelAr,
    speedAlertHeadlineAr,
    speedAlertVoiceAr,
  };
}
