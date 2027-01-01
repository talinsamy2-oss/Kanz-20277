import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  QrCode,
  Radar,
  Radio,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  DirectTransportRequest,
  OrderStatus,
  PlatformOrder,
  PlatformUser,
  RealtimeNotification,
} from '../../types/platform';
import { formatYER, ORDER_STATUS_LABELS, WALLET_LABELS } from '../../utils/commissionEngine';
import { TRANSPORT_VEHICLE_LABELS } from '../../utils/transportHarajEngine';
import {
  buildDirectTransportMapsUrl,
  buildDriverAlertsVoiceSummary,
  buildDriverMapsUrl,
  buildDriverOrderVoiceBriefing,
  buildNearbyOrdersVoiceAlert,
  evaluateDeliveryTimer,
  prioritizeDriverRoadNotifications,
  resolveDriverNextStepMeta,
  type NearbyDirectMatch,
  type NearbyOrderMatch,
} from '../../utils/driverDrivingMode';
import {
  enqueueNotificationVoiceAnnouncement,
  testVoiceNotificationReadout,
} from '../../utils/storeNotificationEngine';
import type { PinQrKind } from '../../utils/fulfillmentEnhancements';

interface DriverDrivingModeOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  activeDriver: PlatformUser | null | undefined;
  activeDeliveries: PlatformOrder[];
  availablePool: PlatformOrder[];
  openDirectRequests: DirectTransportRequest[];
  notifications: RealtimeNotification[];
  voiceAlertsEnabled?: boolean;
  voiceReadoutRate?: number;
  gpsBroadcasting: boolean;
  lastDriverGps: { lat: number; lng: number; accuracy?: number; updatedAt: string } | null;
  gpsError?: string;
  busyId: string | null;
  pickupPinByOrder: Record<string, string>;
  pinByOrder: Record<string, string>;
  onChangePickupPin: (orderId: string, value: string) => void;
  onChangeDeliveryPin: (orderId: string, value: string) => void;
  onScanPinQr: (target: { orderId: string; kind: PinQrKind; trackingCode: string }) => void;
  onConfirmPickup: (order: PlatformOrder) => Promise<void>;
  onProgressOrder: (orderId: string, nextStatus: OrderStatus) => Promise<void>;
  onAcceptOrder: (orderId: string) => Promise<void>;
  onAcceptDirectTransport?: (requestId: string) => Promise<void>;
  onToggleOnline: (driverId: string, nextOnline: boolean) => Promise<void>;
  onToggleGpsBroadcast: () => void;
  onSingleGpsPush: (order: PlatformOrder) => void;
  onInspectTracking: (orderId: string) => void;
  onToggleVoiceAlerts?: () => void;
  onMarkNotificationRead?: (notificationId: string) => Promise<void>;
  onMarkAllNotificationsRead?: () => Promise<void>;
  onOpenNotificationsCenter?: () => void;
  nearbyOrderMatches: NearbyOrderMatch[];
  nearbyDirectMatches: NearbyDirectMatch[];
  nearbyRadiusKm: number;
  onChangeNearbyRadius: (km: number) => void;
  gpsChecking: boolean;
  onCheckDriverLocation: () => Promise<void>;
  liveClockMs: number;
}

type DrivingModeTab = 'active' | 'available' | 'direct';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

export const DriverDrivingModeOverlay: React.FC<DriverDrivingModeOverlayProps> = ({
  isOpen,
  onClose,
  activeDriver,
  activeDeliveries,
  availablePool,
  openDirectRequests,
  notifications,
  voiceAlertsEnabled = false,
  voiceReadoutRate = 1.1,
  gpsBroadcasting,
  lastDriverGps,
  gpsError,
  busyId,
  pickupPinByOrder,
  pinByOrder,
  onChangePickupPin,
  onChangeDeliveryPin,
  onScanPinQr,
  onConfirmPickup,
  onProgressOrder,
  onAcceptOrder,
  onAcceptDirectTransport,
  onToggleOnline,
  onToggleGpsBroadcast,
  onSingleGpsPush,
  onInspectTracking,
  onToggleVoiceAlerts,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onOpenNotificationsCenter,
  nearbyOrderMatches,
  nearbyDirectMatches,
  nearbyRadiusKm,
  onChangeNearbyRadius,
  gpsChecking,
  onCheckDriverLocation,
  liveClockMs,
}) => {
  const [tab, setTab] = useState<DrivingModeTab>(() =>
    activeDeliveries.length > 0 ? 'active' : 'available'
  );
  const [tripIndex, setTripIndex] = useState(0);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  // Switch cleanly to active trip view if a new active delivery arrives while none was selected
  useEffect(() => {
    if (!isOpen) return;
    if (activeDeliveries.length > 0 && tripIndex >= activeDeliveries.length) {
      setTripIndex(0);
    }
  }, [isOpen, activeDeliveries.length, tripIndex]);

  // Keep screen awake during active Driving Mode where supported
  useEffect(() => {
    if (!isOpen || typeof navigator === 'undefined') {
      setWakeLockActive(false);
      return;
    }

    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const requestWakeLock = async () => {
      try {
        const navWithWakeLock = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        };
        if (!navWithWakeLock.wakeLock) return;
        const nextSentinel = await navWithWakeLock.wakeLock.request('screen');
        if (cancelled) {
          await nextSentinel.release().catch(() => {});
          return;
        }
        sentinel = nextSentinel;
        setWakeLockActive(true);
      } catch {
        setWakeLockActive(false);
      }
    };

    void requestWakeLock();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !sentinel) {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (sentinel) {
        void sentinel.release().catch(() => {});
        sentinel = null;
      }
      setWakeLockActive(false);
    };
  }, [isOpen]);

  const prioritizedAlerts = useMemo(
    () => prioritizeDriverRoadNotifications(notifications, { limit: 4 }),
    [notifications]
  );

  const unreadAlertsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const focusedTrip = activeDeliveries[tripIndex] || activeDeliveries[0] || null;
  const focusedStep = focusedTrip ? resolveDriverNextStepMeta(focusedTrip) : null;
  const focusedTimer = useMemo(
    () => (focusedTrip ? evaluateDeliveryTimer(focusedTrip, liveClockMs) : null),
    [focusedTrip, liveClockMs]
  );

  const nearbyOrdersCount = useMemo(
    () => nearbyOrderMatches.filter((m) => m.withinRadius).length,
    [nearbyOrderMatches]
  );
  const nearbyDirectCount = useMemo(
    () => nearbyDirectMatches.filter((m) => m.withinRadius).length,
    [nearbyDirectMatches]
  );
  const totalNearbyCount = nearbyOrdersCount + nearbyDirectCount;

  const nearbyOrderMap = useMemo(() => {
    const map = new Map<string, NearbyOrderMatch>();
    for (const m of nearbyOrderMatches) map.set(m.order.id, m);
    return map;
  }, [nearbyOrderMatches]);

  const nearbyDirectMap = useMemo(() => {
    const map = new Map<string, NearbyDirectMatch>();
    for (const m of nearbyDirectMatches) map.set(m.request.id, m);
    return map;
  }, [nearbyDirectMatches]);

  if (!isOpen) return null;

  const speakTextNow = (message: string) => {
    void testVoiceNotificationReadout({
      role: 'driver',
      rate: voiceReadoutRate,
      message,
    });
  };

  const speakNotificationItem = (notif: RealtimeNotification) => {
    enqueueNotificationVoiceAnnouncement(
      {
        id: notif.id,
        title: notif.title,
        body: notif.body,
        priority: notif.priority,
        kind: notif.kind,
        section: notif.section,
      },
      { rate: voiceReadoutRate, force: true }
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="وضع القيادة الآمن لمتابعة الطلبات والتنبيهات"
      data-testid="driver-driving-mode-overlay"
      dir="rtl"
      className="fixed inset-0 z-[48] bg-[#0B0F13] text-white overflow-y-auto"
    >
      <div className="max-w-3xl mx-auto px-3 sm:px-5 py-4 pb-24 space-y-4">
        {/* Top Driving HUD Bar */}
        <header className="bg-[#141B21] border border-white/15 rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#0E7C5B] flex items-center justify-center shrink-0">
              <Navigation className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white">
                  وضع القيادة الآمن
                </h2>
                {wakeLockActive && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold">
                    الشاشة نشطة
                  </span>
                )}
              </div>
              <p className="text-xs text-[#94A3B8] truncate">
                أزرار كبيرة ومختصرة مع قراءة صوتية وتنبيهات فورية على الطريق
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="exit-driving-mode-btn"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-4 py-3 min-h-[48px] bg-white/10 hover:bg-white/20 text-white text-sm font-bold rounded-xl cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>إنهاء وضع القيادة</span>
          </button>
        </header>

        {/* Big Quick Controls Row: Duty, GPS, Voice Auto-Read */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {activeDriver && (
            <button
              type="button"
              onClick={() => void onToggleOnline(activeDriver.id, !activeDriver.isOnline)}
              className={`min-h-[54px] px-4 py-3 rounded-2xl border text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                activeDriver.isOnline
                  ? 'bg-[#0E7C5B] border-[#34D399]/50 text-white'
                  : 'bg-[#1D242B] border-white/15 text-[#CBD5E1]'
              }`}
            >
              <span
                className={`w-3 h-3 rounded-full ${
                  activeDriver.isOnline ? 'bg-emerald-300 animate-pulse' : 'bg-slate-400'
                }`}
              />
              <span>{activeDriver.isOnline ? 'متصل — جاهز للطلبات' : 'غير متصل (تفعيل)'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleGpsBroadcast}
            className={`min-h-[54px] px-4 py-3 rounded-2xl border text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              gpsBroadcasting
                ? 'bg-amber-600 border-amber-400/60 text-white'
                : 'bg-[#1D242B] border-white/15 text-white hover:bg-[#252E37]'
            }`}
          >
            <Radio className={`w-4 h-4 ${gpsBroadcasting ? 'animate-pulse' : 'text-[#6EE7B7]'}`} />
            <span>{gpsBroadcasting ? 'إيقاف البث الحي GPS' : 'تفعيل بث الموقع الحي'}</span>
          </button>

          {onToggleVoiceAlerts && (
            <button
              type="button"
              data-testid="driving-mode-voice-toggle"
              onClick={onToggleVoiceAlerts}
              className={`min-h-[54px] px-4 py-3 rounded-2xl border text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                voiceAlertsEnabled
                  ? 'bg-indigo-600 border-indigo-400/60 text-white'
                  : 'bg-[#1D242B] border-white/15 text-[#CBD5E1] hover:bg-[#252E37]'
              }`}
            >
              {voiceAlertsEnabled ? (
                <Volume2 className="w-5 h-5 text-white" />
              ) : (
                <VolumeX className="w-5 h-5 text-slate-400" />
              )}
              <span>
                {voiceAlertsEnabled ? 'القراءة الصوتية التلقائية: مفعّلة' : 'تفعيل القراءة الصوتية'}
              </span>
            </button>
          )}
        </div>

        {(gpsError || lastDriverGps) && (
          <div className="text-xs px-3.5 py-2.5 rounded-xl bg-[#141B21] border border-white/10 flex flex-wrap items-center justify-between gap-2">
            {gpsError ? (
              <span className="text-amber-300 font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {gpsError}
              </span>
            ) : (
              <span className="text-emerald-300 font-mono-num">
                موقعك الحالي: {lastDriverGps!.lat.toFixed(4)}, {lastDriverGps!.lng.toFixed(4)} ({lastDriverGps!.updatedAt})
              </span>
            )}
          </div>
        )}

        {/* Proximity Radar Card: Check Driver GPS & Nearby Requests */}
        <section
          aria-label="فحص موقع السائق والطلبات القريبة"
          data-testid="driving-mode-nearby-radar"
          className={`kanz-driver-radar-card overflow-hidden rounded-2xl p-4 sm:p-5 space-y-3.5 border ${
            totalNearbyCount > 0 || gpsChecking
              ? 'kanz-driver-radar-card--alert bg-gradient-to-br from-[#0F241E] via-[#131F21] to-[#141B21] border-emerald-400/75'
              : 'bg-[#141B21] border-emerald-400/35'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              {/* Pulsing Radar Beacon */}
              <div className="relative w-12 h-12 rounded-2xl bg-[#0E7C5B]/30 border border-emerald-400/50 flex items-center justify-center shrink-0">
                {(totalNearbyCount > 0 || gpsChecking || lastDriverGps) && (
                  <>
                    <span
                      aria-hidden="true"
                      className="kanz-radar-ring absolute inset-0 rounded-2xl border-2 border-emerald-400/70 pointer-events-none"
                    />
                    <span
                      aria-hidden="true"
                      className="kanz-radar-ring-delayed absolute inset-0 rounded-2xl border border-emerald-300/50 pointer-events-none"
                    />
                  </>
                )}
                <Radar
                  className={`w-6 h-6 text-emerald-300 relative z-10 ${
                    gpsChecking
                      ? 'animate-spin'
                      : totalNearbyCount > 0
                        ? 'kanz-radar-sweep'
                        : ''
                  }`}
                />
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
                    رادار الطلبات القريبة من موقعك
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs sm:text-sm font-bold font-mono-num border ${
                      totalNearbyCount > 0
                        ? 'bg-emerald-500 text-[#071510] border-emerald-200 shadow-sm'
                        : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        totalNearbyCount > 0
                          ? 'bg-[#071510] animate-ping'
                          : 'bg-emerald-300/70'
                      }`}
                    />
                    <span>
                      {totalNearbyCount > 0
                        ? `${totalNearbyCount} طلب قريب الآن (${nearbyRadiusKm} كم)`
                        : `${totalNearbyCount} ضمن ${nearbyRadiusKm} كم`}
                    </span>
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#CBD5E1]">
                  {totalNearbyCount > 0
                    ? 'طلبات جاهزة بالقرب من مسارك الحالي — اضغط على أي بطاقة أدناه للقبول السريع'
                    : lastDriverGps
                      ? 'موقعك مفعّل الآن وتُرتب الطلبات الجديدة تلقائياً حسب الأقرب إليك'
                      : 'اضغط فحص موقعي لتحديد أقرب الطلبات والرحلات حولك وتنبيهك بصرياً وصوتياً'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={nearbyRadiusKm}
                onChange={(e) => onChangeNearbyRadius(Number(e.target.value))}
                aria-label="نطاق البحث بالكيلومتر"
                className="min-h-[46px] px-3 py-2 bg-[#0B0F13] border border-white/25 rounded-xl text-xs sm:text-sm font-bold text-white cursor-pointer"
              >
                <option value={3}>نطاق 3 كم</option>
                <option value={5}>نطاق 5 كم</option>
                <option value={10}>نطاق 10 كم</option>
                <option value={20}>نطاق 20 كم</option>
              </select>

              <button
                type="button"
                data-testid="driving-mode-check-location-btn"
                disabled={gpsChecking}
                onClick={() => void onCheckDriverLocation()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[46px] bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-50 text-white text-xs sm:text-sm font-bold rounded-xl cursor-pointer"
              >
                <LocateFixed className="w-4 h-4" />
                <span>{gpsChecking ? 'جاري الفحص...' : 'فحص موقعي الآن'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  speakTextNow(
                    buildNearbyOrdersVoiceAlert({
                      nearbyOrders: nearbyOrderMatches,
                      nearbyDirectRequests: nearbyDirectMatches,
                      radiusKm: nearbyRadiusKm,
                    })
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[46px] bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-bold rounded-xl cursor-pointer"
              >
                <Volume2 className="w-4 h-4 text-[#F0D78C]" />
                <span>سماع القريب</span>
              </button>
            </div>
          </div>

          {totalNearbyCount > 0 && (
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {nearbyOrderMatches
                .filter((m) => m.withinRadius)
                .slice(0, 2)
                .map((m) => (
                  <button
                    key={m.order.id}
                    type="button"
                    onClick={() => setTab('available')}
                    className="kanz-radar-chip-pulse inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-emerald-500/20 border border-emerald-300/60 text-xs sm:text-sm text-white font-bold hover:bg-emerald-500/30 cursor-pointer"
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-300 animate-pulse shrink-0" />
                    <span>{m.order.storeName}</span>
                    <span className="px-2 py-0.5 rounded bg-black/35 text-emerald-200 font-mono-num text-xs">
                      {m.distanceLabelAr}
                    </span>
                  </button>
                ))}
              {nearbyDirectMatches
                .filter((m) => m.withinRadius)
                .slice(0, 1)
                .map((m) => (
                  <button
                    key={m.request.id}
                    type="button"
                    onClick={() => setTab('direct')}
                    className="kanz-radar-chip-pulse inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-amber-500/20 border border-amber-300/60 text-xs sm:text-sm text-white font-bold hover:bg-amber-500/30 cursor-pointer"
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-300 animate-pulse shrink-0" />
                    <span>{m.request.cargoTitle}</span>
                    <span className="px-2 py-0.5 rounded bg-black/35 text-amber-200 font-mono-num text-xs">
                      {m.distanceLabelAr}
                    </span>
                  </button>
                ))}
            </div>
          )}
        </section>

        {/* Live Driver Notifications & Voice Readout Panel */}
        <section
          aria-label="تنبيهات وإشعارات السائق أثناء القيادة"
          className="bg-[#141B21] border border-amber-400/30 rounded-2xl p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-[#F59E0B]" />
              <h3 className="text-sm sm:text-base font-bold text-white">
                التنبيهات المباشرة
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold font-mono-num">
                {unreadAlertsCount} غير مقروء
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="driving-mode-read-alerts-btn"
                onClick={() => speakTextNow(buildDriverAlertsVoiceSummary(notifications))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] bg-[#D4A459] text-[#121619] text-xs sm:text-sm font-bold rounded-xl hover:bg-[#E2B870] cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>قراءة التنبيهات صوتياً</span>
              </button>

              {unreadAlertsCount > 0 && onMarkAllNotificationsRead && (
                <button
                  type="button"
                  onClick={() => void onMarkAllNotificationsRead()}
                  className="inline-flex items-center gap-1 px-3 py-2.5 min-h-[44px] bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-xl cursor-pointer"
                >
                  <CheckCheck className="w-4 h-4 text-emerald-300" />
                  <span>تمت قراءة الكل</span>
                </button>
              )}

              {onOpenNotificationsCenter && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenNotificationsCenter();
                  }}
                  className="px-3 py-2.5 min-h-[44px] bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  مركز التنبيهات
                </button>
              )}
            </div>
          </div>

          {prioritizedAlerts.length === 0 ? (
            <p className="text-xs text-[#94A3B8]">
              لا توجد إشعارات أو تنبيهات في السجل حتى الآن. ستظهر وتُقرأ هنا تلقائياً عند ورود طلبات أو رسائل جديدة.
            </p>
          ) : (
            <div className="space-y-2">
              {prioritizedAlerts.slice(0, 3).map((notif) => (
                <div
                  key={notif.id}
                  className={`rounded-xl p-3 border flex flex-wrap items-center justify-between gap-2.5 ${
                    !notif.read
                      ? 'bg-[#1E2933] border-amber-400/50'
                      : 'bg-[#10161B] border-white/10 opacity-80'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {!notif.read && (
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
                      )}
                      <span className="text-sm font-bold text-white">{notif.title}</span>
                      {notif.priority === 'urgent' && (
                        <span className="px-2 py-0.5 bg-red-500/25 border border-red-400/50 text-red-200 text-[10px] font-bold rounded">
                          عاجل
                        </span>
                      )}
                    </div>
                    {notif.body && (
                      <p className="text-xs sm:text-sm text-[#CBD5E1] leading-snug">
                        {notif.body}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => speakNotificationItem(notif)}
                      aria-label={`قراءة تنبيه ${notif.title}`}
                      className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-lg cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4 text-[#F0D78C]" />
                      <span>سماع</span>
                    </button>
                    {!notif.read && onMarkNotificationRead && (
                      <button
                        type="button"
                        onClick={() => void onMarkNotificationRead(notif.id)}
                        className="px-3 py-2 min-h-[40px] bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold rounded-lg cursor-pointer"
                      >
                        تم
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 3 Giant Tabs for Driver Workflow */}
        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => setTab('active')}
            className={`min-h-[58px] px-3 py-3 rounded-2xl border text-center transition-colors cursor-pointer ${
              tab === 'active'
                ? 'bg-[#0E7C5B] border-[#34D399] text-white'
                : 'bg-[#141B21] border-white/10 text-[#CBD5E1] hover:border-white/30'
            }`}
          >
            <div className="text-lg font-bold font-mono-num">{activeDeliveries.length}</div>
            <div className="text-xs font-bold">رحلتي الجارية</div>
          </button>

          <button
            type="button"
            onClick={() => setTab('available')}
            className={`min-h-[58px] px-3 py-3 rounded-2xl border text-center transition-colors cursor-pointer ${
              tab === 'available'
                ? 'bg-[#0E7C5B] border-[#34D399] text-white'
                : 'bg-[#141B21] border-white/10 text-[#CBD5E1] hover:border-white/30'
            }`}
          >
            <div className="text-lg font-bold font-mono-num">{availablePool.length}</div>
            <div className="text-xs font-bold">طلبات متاحة</div>
          </button>

          <button
            type="button"
            onClick={() => setTab('direct')}
            className={`min-h-[58px] px-3 py-3 rounded-2xl border text-center transition-colors cursor-pointer ${
              tab === 'direct'
                ? 'bg-[#B4741E] border-[#F0D78C] text-white'
                : 'bg-[#141B21] border-white/10 text-[#CBD5E1] hover:border-white/30'
            }`}
          >
            <div className="text-lg font-bold font-mono-num">{openDirectRequests.length}</div>
            <div className="text-xs font-bold">نقل مباشر</div>
          </button>
        </div>

        {/* TAB 1: FOCUSED ACTIVE TRIP COCKPIT */}
        {tab === 'active' && (
          <section className="space-y-4">
            {!focusedTrip || !focusedStep ? (
              <div className="bg-[#141B21] border border-white/10 rounded-2xl p-8 text-center space-y-3">
                <p className="text-base font-bold text-white">لا توجد رحلة جارية حالياً</p>
                <p className="text-sm text-[#94A3B8]">
                  انتقل إلى تبويب «طلبات متاحة» أو «نقل مباشر» لقبول طلب جديد والانطلاق فوراً.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('available')}
                  className="px-6 py-3.5 min-h-[52px] bg-[#0E7C5B] text-white font-bold rounded-xl text-sm cursor-pointer"
                >
                  عرض الطلبات المتاحة ({availablePool.length})
                </button>
              </div>
            ) : (
              <div className="bg-[#141B21] border border-[#0E7C5B]/60 rounded-2xl p-4 sm:p-5 space-y-4">
                {/* Multi-trip pager if driver holds multiple active orders */}
                {activeDeliveries.length > 1 && (
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                    <button
                      type="button"
                      onClick={() =>
                        setTripIndex((prev) =>
                          prev === 0 ? activeDeliveries.length - 1 : prev - 1
                        )
                      }
                      className="inline-flex items-center gap-1 px-4 py-2.5 min-h-[46px] bg-white/10 hover:bg-white/20 rounded-xl text-xs sm:text-sm font-bold cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                      <span>الرحلة السابقة</span>
                    </button>
                    <span className="text-sm font-mono-num font-bold text-[#F0D78C]">
                      رحلة {tripIndex + 1} من {activeDeliveries.length}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setTripIndex((prev) => (prev + 1) % activeDeliveries.length)
                      }
                      className="inline-flex items-center gap-1 px-4 py-2.5 min-h-[46px] bg-white/10 hover:bg-white/20 rounded-xl text-xs sm:text-sm font-bold cursor-pointer"
                    >
                      <span>الرحلة التالية</span>
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Trip Identity & Voice Readout */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-3 py-1 rounded-lg bg-[#0E7C5B] text-white text-xs font-bold">
                        {ORDER_STATUS_LABELS[focusedTrip.status]}
                      </span>
                      <span className="text-sm font-mono-num font-bold text-[#F0D78C]">
                        {focusedTrip.trackingCode}
                      </span>
                    </div>
                    <h3 className="text-lg sm:text-xl font-bold text-white">
                      {focusedStep.stageTitleAr}
                    </h3>
                  </div>

                  <button
                    type="button"
                    data-testid="driving-mode-speak-trip-btn"
                    onClick={() => speakTextNow(buildDriverOrderVoiceBriefing(focusedTrip))}
                    className="inline-flex items-center gap-2 px-4 py-3 min-h-[48px] bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold rounded-xl cursor-pointer"
                  >
                    <Volume2 className="w-5 h-5" />
                    <span>اقرأ تفاصيل الرحلة</span>
                  </button>
                </div>

                {/* Live Delivery Countdown Timer & Speed-Up Alert Box */}
                {focusedTimer && (
                  <div
                    data-testid="driving-mode-delivery-timer"
                    className={`rounded-2xl p-4 border space-y-3 ${
                      focusedTimer.urgencyLevel === 'overdue'
                        ? 'bg-red-950/60 border-red-400/70'
                        : focusedTimer.urgencyLevel === 'hurry'
                          ? 'bg-amber-950/50 border-amber-400/60'
                          : 'bg-[#0B0F13] border-emerald-400/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Clock
                          className={`w-5 h-5 ${
                            focusedTimer.urgencyLevel === 'overdue'
                              ? 'text-red-300 animate-pulse'
                              : focusedTimer.urgencyLevel === 'hurry'
                                ? 'text-amber-300'
                                : 'text-emerald-300'
                          }`}
                        />
                        <span className="text-sm font-bold text-white">
                          تايمر توقيت التوصيل الحالي
                        </span>
                      </div>

                      <span
                        className={`px-3 py-1 rounded-lg text-xs font-bold ${
                          focusedTimer.urgencyLevel === 'overdue'
                            ? 'bg-red-500 text-white animate-pulse'
                            : focusedTimer.urgencyLevel === 'hurry'
                              ? 'bg-amber-500 text-[#121619]'
                              : 'bg-emerald-500/25 border border-emerald-400/40 text-emerald-200'
                        }`}
                      >
                        {focusedTimer.badgeLabelAr}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-center bg-black/30 rounded-xl p-3">
                      <div>
                        <div className="text-[11px] text-[#94A3B8]">الوقت المنقضي</div>
                        <div className="text-2xl sm:text-3xl font-bold font-mono-num text-white">
                          {focusedTimer.elapsedClock}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#94A3B8]">
                          {focusedTimer.overdueSeconds > 0 ? 'تأخير عن الهدف' : 'المتبقي على الهدف'}
                        </div>
                        <div
                          className={`text-2xl sm:text-3xl font-bold font-mono-num ${
                            focusedTimer.overdueSeconds > 0
                              ? 'text-red-300'
                              : focusedTimer.urgencyLevel === 'hurry'
                                ? 'text-amber-300'
                                : 'text-emerald-300'
                          }`}
                        >
                          {focusedTimer.remainingClock}
                        </div>
                      </div>
                    </div>

                    <svg
                      className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden block"
                      viewBox="0 0 100 10"
                      preserveAspectRatio="none"
                      aria-label={`نسبة الوقت المستغرق ${focusedTimer.progressPct}%`}
                    >
                      <rect
                        x="0"
                        y="0"
                        height="10"
                        width={focusedTimer.progressPct}
                        fill={
                          focusedTimer.urgencyLevel === 'overdue'
                            ? '#ef4444'
                            : focusedTimer.urgencyLevel === 'hurry'
                              ? '#f59e0b'
                              : '#10b981'
                        }
                      />
                    </svg>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          focusedTimer.urgencyLevel === 'overdue'
                            ? 'text-red-200'
                            : focusedTimer.urgencyLevel === 'hurry'
                              ? 'text-amber-200'
                              : 'text-[#CBD5E1]'
                        }`}
                      >
                        {focusedTimer.speedAlertHeadlineAr}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakTextNow(focusedTimer.speedAlertVoiceAr)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[#F0D78C]" />
                        <span>تنبيه الوقت صوتياً</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Big Route Destination Strip */}
                <div className="bg-[#0B0F13] border border-white/15 rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs text-[#94A3B8]">
                        {focusedStep.destinationType === 'pickup'
                          ? 'نقطة الاستلام الحالية (المتجر)'
                          : 'وجهة التسليم الحالية (العميل)'}
                      </div>
                      <div className="text-base sm:text-lg font-bold text-white">
                        {focusedStep.destinationLabelAr}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-sm">
                    <div>
                      {focusedTrip.paymentMethod === 'cod' && !focusedTrip.paidFromWallet ? (
                        <span className="inline-flex items-center gap-1.5 text-amber-300 font-bold">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          تحصيل نقدي:{' '}
                          <span className="font-mono-num">
                            {formatYER(
                              focusedTrip.financials.orderSubtotal +
                                focusedTrip.financials.deliveryFee
                            )}
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-emerald-300 font-bold">
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          مدفوع مسبقاً ({WALLET_LABELS[focusedTrip.paymentMethod] || focusedTrip.paymentMethod})
                        </span>
                      )}
                    </div>

                    <div className="font-mono-num font-bold text-emerald-300">
                      أجرك الصافي: {formatYER(focusedTrip.financials.driverNetEarnings)}
                    </div>
                  </div>
                </div>

                {/* Giant Navigation & Contact Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <a
                    href={buildDriverMapsUrl(focusedTrip)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[54px] px-3 py-3 bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-sm font-bold rounded-xl flex items-center justify-center gap-2"
                  >
                    <Navigation className="w-5 h-5" />
                    <span>افتح الخريطة</span>
                  </a>

                  <a
                    href={`tel:${focusedTrip.customerPhone}`}
                    className="min-h-[54px] px-3 py-3 bg-white text-[#121619] hover:bg-[#F7F6F2] text-sm font-bold rounded-xl flex items-center justify-center gap-2"
                  >
                    <Phone className="w-5 h-5 text-[#0E7C5B]" />
                    <span>اتصال بالعميل</span>
                  </a>

                  <button
                    type="button"
                    disabled={busyId === `gps-${focusedTrip.id}`}
                    onClick={() => onSingleGpsPush(focusedTrip)}
                    className="min-h-[54px] px-3 py-3 bg-white/10 hover:bg-white/20 text-white text-sm font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LocateFixed className="w-5 h-5 text-[#6EE7B7]" />
                    <span>تحديث GPS</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onInspectTracking(focusedTrip.id);
                    }}
                    className="min-h-[54px] px-3 py-3 bg-white/10 hover:bg-white/20 text-white text-sm font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>التتبع والدردشة</span>
                    <ArrowRight className="w-4 h-4 rotate-180" />
                  </button>
                </div>

                {/* Single Primary Action Step Box */}
                <div className="bg-[#0B0F13] border border-white/15 rounded-2xl p-4 space-y-3">
                  {focusedStep.needsPickupPin && (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={pickupPinByOrder[focusedTrip.id] || ''}
                        onChange={(e) => onChangePickupPin(focusedTrip.id, e.target.value)}
                        placeholder="رمز الاستلام من المتجر (4 أرقام)"
                        aria-label="رمز الاستلام من المتجر"
                        className="flex-1 min-w-[180px] min-h-[54px] px-4 bg-[#1B232B] border border-white/20 rounded-xl text-white text-lg font-mono-num text-center tracking-widest placeholder:text-xs placeholder:tracking-normal placeholder:text-[#94A3B8]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onScanPinQr({
                            orderId: focusedTrip.id,
                            kind: 'pickup',
                            trackingCode: focusedTrip.trackingCode,
                          })
                        }
                        className="min-h-[54px] px-4 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-sm font-bold text-white inline-flex items-center gap-2 cursor-pointer"
                      >
                        <QrCode className="w-5 h-5 text-[#6EE7B7]" />
                        <span>مسح QR</span>
                      </button>
                    </div>
                  )}

                  {focusedStep.needsDeliveryPin && (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={pinByOrder[focusedTrip.id] || ''}
                        onChange={(e) => onChangeDeliveryPin(focusedTrip.id, e.target.value)}
                        placeholder="رمز تسليم العميل (4 أرقام)"
                        aria-label="رمز تسليم العميل"
                        className="flex-1 min-w-[180px] min-h-[54px] px-4 bg-[#1B232B] border border-white/20 rounded-xl text-white text-lg font-mono-num text-center tracking-widest placeholder:text-xs placeholder:tracking-normal placeholder:text-[#94A3B8]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onScanPinQr({
                            orderId: focusedTrip.id,
                            kind: 'delivery',
                            trackingCode: focusedTrip.trackingCode,
                          })
                        }
                        className="min-h-[54px] px-4 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-sm font-bold text-white inline-flex items-center gap-2 cursor-pointer"
                      >
                        <QrCode className="w-5 h-5 text-[#6EE7B7]" />
                        <span>مسح QR</span>
                      </button>
                    </div>
                  )}

                  {focusedStep.nextStatus && (
                    <button
                      type="button"
                      data-testid="driving-mode-primary-action-btn"
                      disabled={busyId === focusedTrip.id}
                      onClick={() => {
                        if (focusedTrip.status === 'driver_assigned') {
                          void onConfirmPickup(focusedTrip);
                        } else if (focusedStep.nextStatus) {
                          void onProgressOrder(focusedTrip.id, focusedStep.nextStatus);
                        }
                      }}
                      className="w-full min-h-[60px] px-5 py-4 bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-50 text-white text-base sm:text-lg font-bold rounded-2xl transition-colors cursor-pointer"
                    >
                      {busyId === focusedTrip.id ? 'جاري التنفيذ...' : focusedStep.labelAr}
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 2: SIMPLIFIED AVAILABLE ORDERS */}
        {tab === 'available' && (
          <section className="space-y-3">
            {availablePool.length === 0 ? (
              <div className="bg-[#141B21] border border-white/10 rounded-2xl p-8 text-center text-sm text-[#94A3B8]">
                لا توجد طلبات متاحة في محيطك حالياً. عند وصول طلب جديد ستصلك إشارة صوتية وتظهر هنا فوراً.
              </div>
            ) : (
              (nearbyOrderMatches.length > 0
                ? nearbyOrderMatches.map((m) => m.order)
                : availablePool
              ).map((order) => {
                const prox = nearbyOrderMap.get(order.id);
                return (
                <article
                  key={order.id}
                  className={`bg-[#141B21] border rounded-2xl p-4 space-y-3 ${
                    prox?.withinRadius ? 'border-emerald-400/60' : 'border-white/15'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono-num text-[#F0D78C] font-bold">
                          {order.trackingCode}
                        </span>
                        {prox && (
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold font-mono-num ${
                              prox.withinRadius
                                ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200'
                                : 'bg-white/10 text-[#CBD5E1]'
                            }`}
                          >
                            {prox.withinRadius ? 'قريب منك · ' : ''}
                            {prox.distanceLabelAr}
                          </span>
                        )}
                      </div>
                      <h4 className="text-base sm:text-lg font-bold text-white">
                        {order.storeName}
                      </h4>
                    </div>
                    <div className="text-left">
                      <div className="text-[11px] text-[#94A3B8]">صافي ربحك</div>
                      <div className="text-lg font-bold font-mono-num text-emerald-300">
                        {formatYER(order.financials.driverNetEarnings)}
                      </div>
                    </div>
                  </div>

                  <div className="text-sm text-[#CBD5E1] space-y-1 bg-[#0B0F13] border border-white/10 rounded-xl p-3">
                    <div>من: {order.pickupGovernorate} — {order.pickupDistrict}</div>
                    <div>إلى: {order.dropoffGovernorate} — {order.dropoffDistrict}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => speakTextNow(buildDriverOrderVoiceBriefing(order))}
                      className="min-h-[52px] px-4 bg-white/10 hover:bg-white/20 text-white text-sm font-bold rounded-xl inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4 text-[#F0D78C]" />
                      <span>سماع</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={async () => {
                        await onAcceptOrder(order.id);
                        setTab('active');
                      }}
                      className="flex-1 min-h-[52px] px-5 bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-50 text-white text-base font-bold rounded-xl cursor-pointer"
                    >
                      {busyId === order.id ? 'جاري القبول...' : 'قبول الطلب والانطلاق'}
                    </button>
                  </div>
                </article>
                );
              })
            )}
          </section>
        )}

        {/* TAB 3: SIMPLIFIED DIRECT TRANSPORT */}
        {tab === 'direct' && (
          <section className="space-y-3">
            {openDirectRequests.length === 0 ? (
              <div className="bg-[#141B21] border border-white/10 rounded-2xl p-8 text-center text-sm text-[#94A3B8]">
                لا توجد رحلات نقل مباشر متاحة حالياً.
              </div>
            ) : (
              (nearbyDirectMatches.length > 0
                ? nearbyDirectMatches.map((m) => m.request)
                : openDirectRequests
              ).map((req) => {
                const prox = nearbyDirectMap.get(req.id);
                return (
                <article
                  key={req.id}
                  className={`bg-[#141B21] border rounded-2xl p-4 space-y-3 ${
                    prox?.withinRadius ? 'border-amber-400/60' : 'border-white/15'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono-num text-[#F0D78C] font-bold">
                          {req.trackingCode} · {TRANSPORT_VEHICLE_LABELS[req.vehicleType]}
                        </span>
                        {prox && (
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold font-mono-num ${
                              prox.withinRadius
                                ? 'bg-amber-500/20 border border-amber-400/50 text-amber-200'
                                : 'bg-white/10 text-[#CBD5E1]'
                            }`}
                          >
                            {prox.withinRadius ? 'قريب منك · ' : ''}
                            {prox.distanceLabelAr}
                          </span>
                        )}
                      </div>
                      <h4 className="text-base sm:text-lg font-bold text-white">
                        {req.cargoTitle}
                      </h4>
                    </div>
                    <div className="text-lg font-bold font-mono-num text-emerald-300">
                      {formatYER(req.customerBudget || req.estimatedTariff)}
                    </div>
                  </div>

                  <div className="text-sm text-[#CBD5E1] space-y-1 bg-[#0B0F13] border border-white/10 rounded-xl p-3">
                    <div>من: {req.pickupGovernorate} — {req.pickupDistrict}</div>
                    <div>إلى: {req.dropoffGovernorate} — {req.dropoffDistrict}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        speakTextNow(
                          `طلب نقل مباشر ${req.cargoTitle} من ${req.pickupDistrict} إلى ${req.dropoffDistrict}. المبلغ ${formatYER(req.customerBudget || req.estimatedTariff)}.`
                        )
                      }
                      className="min-h-[52px] px-4 bg-white/10 hover:bg-white/20 text-white text-sm font-bold rounded-xl inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4 text-[#F0D78C]" />
                      <span>سماع</span>
                    </button>
                    <a
                      href={buildDirectTransportMapsUrl(req)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[52px] px-4 bg-white/10 hover:bg-white/20 text-white text-sm font-bold rounded-xl inline-flex items-center gap-2"
                    >
                      <Navigation className="w-4 h-4 text-[#6EE7B7]" />
                      <span>المسار</span>
                    </a>
                    {req.pricingMode === 'instant' && onAcceptDirectTransport ? (
                      <button
                        type="button"
                        disabled={busyId === `direct-${req.id}`}
                        onClick={async () => {
                          await onAcceptDirectTransport(req.id);
                          setTab('active');
                        }}
                        className="flex-1 min-h-[52px] px-5 bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-50 text-white text-base font-bold rounded-xl cursor-pointer"
                      >
                        {busyId === `direct-${req.id}` ? 'جاري التثبيت...' : 'قبول الرحلة فوراً'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 min-h-[52px] px-5 bg-[#B4741E] hover:bg-[#9A6118] text-white text-sm font-bold rounded-xl cursor-pointer"
                      >
                        فتح تقديم العرض في اللوحة
                      </button>
                    )}
                  </div>
                </article>
                );
              })
            )}
          </section>
        )}
      </div>
    </div>
  );
};
