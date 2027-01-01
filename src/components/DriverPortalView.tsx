import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ArrowLeftRight,
  MapPin,
  Wallet,
  Settings,
  Radio,
  LocateFixed,
  Navigation,
  ShieldCheck,
  AlertTriangle,
  FileText,
  QrCode,
  Award,
  WifiOff,
  XCircle,
  ArrowLeft,
  Bell,
  Clock,
  Radar,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ExpressiveMascot } from './common/ExpressiveMascot';
import { CharacterDialogueBanner } from './common/CharacterDialogueBanner';
import { Portal3DVisual } from './common/Portal3DVisual';
import type {
  CommissionConfig,
  DirectTransportRequest,
  DriverTier,
  DriverWallet,
  OrderStatus,
  PlatformOrder,
  PlatformSectionId,
  PlatformUser,
  RealtimeNotification,
  TransportDriverBid,
  TransportScope,
  TransportVehicleType,
  WalletProvider,
  WalletTransaction,
  YemenGovernorate,
  SupportedCurrencyCode,
} from '../types/platform';
import { notifySystem } from '../utils/systemNotifications';
import {
  buildDriverAlertsVoiceSummary,
  buildNearbyOrdersVoiceAlert,
  evaluateDeliveryTimer,
  findNearbyDirectRequestsForDriver,
  findNearbyOrdersForDriver,
  prioritizeDriverRoadNotifications,
} from '../utils/driverDrivingMode';
import { requestBrowserGeoPosition } from '../utils/geoLocationEngine';
import {
  enqueueNotificationVoiceAnnouncement,
  playNotificationChime,
  testVoiceNotificationReadout,
} from '../utils/storeNotificationEngine';
import { DriverDrivingModeOverlay } from './driver/DriverDrivingModeOverlay';
import {
  DISPUTE_STATUS_LABELS,
  ESCROW_STAGE_LABELS,
  ORDER_STATUS_LABELS,
  WALLET_LABELS,
  computeDriverSettlementDue,
  formatYER,
  isStorePickupOrder,
} from '../utils/commissionEngine';
import {
  DIRECT_TRANSPORT_STATUS_LABELS,
  TRANSPORT_SCOPE_LABELS,
  TRANSPORT_VEHICLE_LABELS,
} from '../utils/transportHarajEngine';
import {
  resolveOrderEscrowStage,
  validateDriverCodCreditLimit,
} from '../utils/accountingEngine';
import { enqueueOfflineAction } from '../utils/offlineQueue';
import { isValidGeoCoordinate } from '../utils/authPersistence';
import { validateRealTransferReference } from '../utils/paymentMethodsEngine';
import {
  buildDriverReportPdfSpec,
  buildPlatformOrderPdfSpec,
  buildWalletStatementPdfSpec,
  type PdfDocumentSpec,
} from '../utils/pdfExport';
import { FourPartyEscrowCard } from './FourPartyEscrowCard';
import { DocumentExportModal } from './business/DocumentExportModal';
import { BarcodeCameraModal } from './BarcodeCameraModal';
import {
  getDriverCreditHealth,
  parsePinQrPayload,
  partitionDriverOrders,
  suggestDriverOrderBatches,
  type PinQrKind,
} from '../utils/fulfillmentEnhancements';

interface DriverPortalViewProps {
  orders: PlatformOrder[];
  users: PlatformUser[];
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  currentUser: PlatformUser | null;
  onAcceptOrder: (orderId: string, driver: PlatformUser) => Promise<void>;
  onUpdateStatus: (
    orderId: string,
    status: OrderStatus,
    extra?: { deliveryPin?: string; pickupPin?: string }
  ) => Promise<void>;
  onUpdateOrderLocation?: (
    orderId: string,
    payload: {
      lat: number;
      lng: number;
      heading?: number;
      accuracy?: number;
      source?: 'gps' | 'manual';
    }
  ) => Promise<void>;
  onSettleTransfer: (
    orderId: string,
    walletProvider: WalletProvider,
    referenceCode: string,
    actorName: string
  ) => Promise<void>;
  onToggleOnline: (driverId: string, isOnline: boolean) => Promise<void>;
  onUpdateDriverProfile: (
    driverId: string,
    payload: Partial<PlatformUser>
  ) => Promise<void>;
  onWithdrawPayout: (
    driverId: string,
    amount: number,
    walletProvider: WalletProvider,
    walletNumber: string
  ) => Promise<void>;
  onTopupWallet?: (
    driverId: string,
    amount: number,
    walletProvider: WalletProvider,
    referenceCode: string
  ) => Promise<void>;
  onInspectTracking: (orderId: string) => void;
  transactions?: WalletTransaction[];
  driverWallet?: DriverWallet;
  onConfirmPickup?: (
    orderId: string,
    pickupPin: string,
    coords?: { lat?: number; lng?: number }
  ) => Promise<void>;
  onRequestDoorstepQr?: (
    orderId: string,
    provider: WalletProvider
  ) => Promise<{
    providerNameAr: string;
    amountYer: number;
    merchantAccount: string;
    paymentReference: string;
    qrText: string;
    expiresAt: string;
  }>;
  onConfirmDoorstepWebhook?: (
    orderId: string,
    provider: WalletProvider,
    reference: string
  ) => Promise<void>;
  onRejectCodOrder?: (orderId: string) => Promise<void>;
  directRequests?: DirectTransportRequest[];
  transportBids?: TransportDriverBid[];
  onAcceptDirectTransport?: (requestId: string) => Promise<void>;
  onSubmitTransportBid?: (
    requestId: string,
    payload: {
      bidAmount: number;
      etaMinutes: number;
      note?: string;
      vehicleLabel?: string;
    }
  ) => Promise<void>;
  onNavigateSection?: (section: PlatformSectionId) => void;
  activeCurrency?: SupportedCurrencyCode;
  onChangeCurrency?: (currency: SupportedCurrencyCode) => void;
  notifications?: RealtimeNotification[];
  voiceAlertsEnabled?: boolean;
  voiceReadoutRate?: number;
  onToggleVoiceAlerts?: () => void;
  onMarkNotificationRead?: (notificationId: string) => Promise<void>;
  onMarkAllNotificationsRead?: () => Promise<void>;
  onOpenNotificationsCenter?: () => void;
}

const DOORSTEP_QR_WALLETS: { code: WalletProvider; label: string }[] = [
  { code: 'jawali', label: 'جوالي (Jawali)' },
  { code: 'floosak', label: 'فلوسك (Floosak)' },
  { code: 'mobile_money', label: 'موبايل موني (Mobile Money)' },
  { code: 'beees', label: 'بييس (BEEES)' },
  { code: 'jaib', label: 'جيب (Jaib)' },
  { code: 'onecash', label: 'ون كاش (OneCash)' },
];

const DRIVER_TIER_META: Record<
  DriverTier,
  { labelAr: string; badgeClass: string }
> = {
  BRONZE: {
    labelAr: 'برونزي',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  SILVER: {
    labelAr: 'فضي',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
  },
  GOLD: {
    labelAr: 'ذهبي',
    badgeClass: 'bg-yellow-100 text-yellow-900 border-yellow-400',
  },
  DIAMOND: {
    labelAr: 'ماسي',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-400',
  },
};

export const DriverPortalView: React.FC<DriverPortalViewProps> = ({
  orders,
  users,
  governorates,
  config,
  currentUser,
  onAcceptOrder,
  onUpdateStatus,
  onUpdateOrderLocation,
  onSettleTransfer,
  onToggleOnline,
  onUpdateDriverProfile,
  onWithdrawPayout,
  onTopupWallet,
  onInspectTracking,
  transactions = [],
  driverWallet,
  onConfirmPickup,
  onRequestDoorstepQr,
  onConfirmDoorstepWebhook,
  onRejectCodOrder,
  directRequests = [],
  transportBids = [],
  onAcceptDirectTransport,
  onSubmitTransportBid,
  onNavigateSection,
  notifications = [],
  voiceAlertsEnabled = false,
  voiceReadoutRate = 1.1,
  onToggleVoiceAlerts,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onOpenNotificationsCenter,
}) => {
  const drivers = useMemo(
    () => users.filter((u) => u.role === 'driver'),
    [users]
  );

  const isDriverAccount = currentUser?.role === 'driver';
  const [selectedDriverId, setSelectedDriverId] = useState<string>(
    isDriverAccount ? currentUser.id : drivers[0]?.id || 'usr-driver-1'
  );
  const [govFilter, setGovFilter] = useState<string>('all');
  const [payFilter, setPayFilter] = useState<'all' | 'ewallet' | 'cod'>('all');
  const [routeScope, setRouteScope] = useState<'all' | 'same_gov' | 'inter_gov'>('all');
  const [directScopeFilter, setDirectScopeFilter] = useState<
    'all' | TransportScope
  >('all');
  const [directTypeFilter, setDirectTypeFilter] = useState<
    'all' | 'passenger' | 'cargo'
  >('all');
  const [directVehicleFilter, setDirectVehicleFilter] = useState<
    'all' | TransportVehicleType
  >('all');
  const [directPricingFilter, setDirectPricingFilter] = useState<
    'all' | 'instant' | 'bidding'
  >('all');
  const [bidAmountByReq, setBidAmountByReq] = useState<Record<string, string>>(
    {}
  );
  const [bidEtaByReq, setBidEtaByReq] = useState<Record<string, string>>({});
  const [bidNoteByReq, setBidNoteByReq] = useState<Record<string, string>>({});
  const [transferWallet, setTransferWallet] = useState<WalletProvider>('jaib');
  const [transferRefByOrder, setTransferRefByOrder] = useState<
    Record<string, string>
  >({});
  const [driverTab, setDriverTab] = useState<
    'available' | 'direct_transport' | 'active' | 'earnings'
  >('available');
  const [drivingModeOpen, setDrivingModeOpen] = useState(false);
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);
  const [pinScanTarget, setPinScanTarget] = useState<{
    orderId: string;
    kind: PinQrKind;
    trackingCode: string;
  } | null>(null);
  const [showQuickTopup, setShowQuickTopup] = useState(false);
  const [topupAmountInput, setTopupAmountInput] = useState('25000');
  const [topupRefInput, setTopupRefInput] = useState('');
  const [vehicleInput, setVehicleInput] = useState('');
  const [walletNumInput, setWalletNumInput] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('10000');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (feedback) notifySystem(feedback, 'success');
  }, [feedback]);

  useEffect(() => {
    if (errorMsg) notifySystem(errorMsg, 'error');
  }, [errorMsg]);
  const [pinByOrder, setPinByOrder] = useState<Record<string, string>>({});
  const [pickupPinByOrder, setPickupPinByOrder] = useState<Record<string, string>>({});
  const [doorstepProviderByOrder, setDoorstepProviderByOrder] = useState<
    Record<string, WalletProvider>
  >({});
  const [doorstepQrByOrder, setDoorstepQrByOrder] = useState<
    Record<
      string,
      {
        provider: WalletProvider;
        providerNameAr: string;
        amountYer: number;
        merchantAccount: string;
        paymentReference: string;
        qrText: string;
        expiresAt: string;
      }
    >
  >({});
  const [confirmRejectOrderId, setConfirmRejectOrderId] = useState<string | null>(
    null
  );
  const [expandedEscrowOrderId, setExpandedEscrowOrderId] = useState<
    string | null
  >(null);
  const [gpsBroadcasting, setGpsBroadcasting] = useState(false);
  const [lastDriverGps, setLastDriverGps] = useState<{
    lat: number;
    lng: number;
    accuracy?: number;
    updatedAt: string;
  } | null>(null);
  const [gpsChecking, setGpsChecking] = useState(false);
  const [nearbyRadiusKm, setNearbyRadiusKm] = useState<number>(5);
  const [liveClockMs, setLiveClockMs] = useState<number>(() => Date.now());
  const [gpsError, setGpsError] = useState('');
  const [manualCoordOrderId, setManualCoordOrderId] = useState<string | null>(
    null
  );
  const [manualLat, setManualLat] = useState('15.3521');
  const [manualLng, setManualLng] = useState('44.2095');
  const watchIdRef = useRef<number | null>(null);
  const lastBroadcastMsRef = useRef<number>(0);
  const alertedNearbyIdsRef = useRef<Set<string>>(new Set());
  const alertedSlaStageRef = useRef<Set<string>>(new Set());

  const activeDriver = isDriverAccount
    ? drivers.find((d) => d.id === currentUser.id) || currentUser
    : drivers.find((d) => d.id === selectedDriverId) || drivers[0];

  useEffect(() => {
    if (!activeDriver) return;
    setVehicleInput(activeDriver.vehicleType || '');
    setWalletNumInput(activeDriver.walletNumber || '');
    setTransferWallet(activeDriver.preferredWallet || 'jaib');
  }, [activeDriver?.id, activeDriver?.vehicleType, activeDriver?.walletNumber, activeDriver?.preferredWallet]);

  const availablePool = useMemo(() => {
    return orders.filter((o) => {
      if (isStorePickupOrder(o)) return false;
      if (o.status !== 'awaiting_driver' && o.status !== 'merchant_confirmed')
        return false;
      if (
        o.paymentVerificationStatus === 'pending_transfer_check' ||
        o.paymentVerificationStatus === 'rejected' ||
        o.disputeStatus === 'open'
      ) {
        return false;
      }
      if (govFilter !== 'all' && o.pickupGovernorate !== govFilter)
        return false;
      if (payFilter === 'cod' && o.paymentMethod !== 'cod') return false;
      if (payFilter === 'ewallet' && o.paymentMethod === 'cod') return false;
      if (routeScope === 'same_gov' && o.pickupGovernorate !== o.dropoffGovernorate)
        return false;
      if (routeScope === 'inter_gov' && o.pickupGovernorate === o.dropoffGovernorate)
        return false;
      return true;
    });
  }, [orders, govFilter, payFilter, routeScope]);

  const batchSuggestions = useMemo(
    () => suggestDriverOrderBatches(availablePool),
    [availablePool]
  );

  const myDeliveries = useMemo(() => {
    if (!activeDriver) return [];
    return orders.filter((o) => o.driverId === activeDriver.id);
  }, [orders, activeDriver]);

  const completedNetEarnings = useMemo(
    () =>
      myDeliveries
        .filter((o) => o.status === 'delivered')
        .reduce((sum, o) => sum + o.financials.driverNetEarnings, 0),
    [myDeliveries]
  );

  const activeTrackingDeliveries = useMemo(() => {
    return myDeliveries.filter(
      (o) =>
        o.status === 'driver_assigned' ||
        o.status === 'picked_up' ||
        o.status === 'in_transit'
    );
  }, [myDeliveries]);

  const openDirectRequests = useMemo(() => {
    return directRequests.filter((r) => {
      if (r.status !== 'open') return false;
      if (govFilter !== 'all' && r.pickupGovernorate !== govFilter) return false;
      if (directScopeFilter !== 'all' && r.scope !== directScopeFilter)
        return false;
      if (directTypeFilter !== 'all' && (r.transportType || 'cargo') !== directTypeFilter)
        return false;
      if (directVehicleFilter !== 'all' && r.vehicleType !== directVehicleFilter)
        return false;
      if (directPricingFilter !== 'all' && r.pricingMode !== directPricingFilter)
        return false;
      return true;
    });
  }, [
    directRequests,
    govFilter,
    directScopeFilter,
    directTypeFilter,
    directVehicleFilter,
    directPricingFilter,
  ]);

  const myDirectRides = useMemo(() => {
    if (!activeDriver) return [];
    return directRequests.filter((r) => r.driverId === activeDriver.id);
  }, [directRequests, activeDriver]);

  const driverOriginCoords = useMemo(
    () => (lastDriverGps ? { lat: lastDriverGps.lat, lng: lastDriverGps.lng } : null),
    [lastDriverGps]
  );

  const nearbyOrderMatches = useMemo(
    () =>
      findNearbyOrdersForDriver(
        availablePool,
        driverOriginCoords,
        nearbyRadiusKm,
        activeDriver?.governorate
      ),
    [availablePool, driverOriginCoords, nearbyRadiusKm, activeDriver?.governorate]
  );

  const nearbyDirectMatches = useMemo(
    () =>
      findNearbyDirectRequestsForDriver(
        openDirectRequests,
        driverOriginCoords,
        nearbyRadiusKm,
        activeDriver?.governorate
      ),
    [openDirectRequests, driverOriginCoords, nearbyRadiusKm, activeDriver?.governorate]
  );

  const nearbyOrderMatchById = useMemo(() => {
    const map = new Map<string, (typeof nearbyOrderMatches)[number]>();
    for (const m of nearbyOrderMatches) map.set(m.order.id, m);
    return map;
  }, [nearbyOrderMatches]);

  // 1-second timer tick while driver has active deliveries
  useEffect(() => {
    if (activeTrackingDeliveries.length === 0) return;
    setLiveClockMs(Date.now());
    const id = window.setInterval(() => {
      setLiveClockMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeTrackingDeliveries.length]);

  const checkDriverLocationAndNearby = React.useCallback(
    async (silentIfDenied = false) => {
      setGpsChecking(true);
      setGpsError('');
      try {
        const res = await requestBrowserGeoPosition({ timeoutMs: 9000 });
        if (!res.ok) {
          if (!silentIfDenied) {
            setGpsError(res.message);
          }
          return;
        }
        const nowStr = new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setLastDriverGps({
          lat: res.coords.lat,
          lng: res.coords.lng,
          accuracy: res.accuracy,
          updatedAt: nowStr,
        });

        // Push fresh driver coordinates to active orders too
        if (onUpdateOrderLocation && activeTrackingDeliveries.length > 0) {
          void Promise.all(
            activeTrackingDeliveries.map((ord) =>
              onUpdateOrderLocation(ord.id, {
                lat: res.coords.lat,
                lng: res.coords.lng,
                accuracy: res.accuracy,
                source: 'gps',
              })
            )
          ).catch(() => {});
        }

        const freshOrders = findNearbyOrdersForDriver(
          availablePool,
          res.coords,
          nearbyRadiusKm,
          activeDriver?.governorate
        );
        const freshDirect = findNearbyDirectRequestsForDriver(
          openDirectRequests,
          res.coords,
          nearbyRadiusKm,
          activeDriver?.governorate
        );
        const inRangeCount =
          freshOrders.filter((m) => m.withinRadius).length +
          freshDirect.filter((m) => m.withinRadius).length;

        const alertSummary = buildNearbyOrdersVoiceAlert({
          nearbyOrders: freshOrders,
          nearbyDirectRequests: freshDirect,
          radiusKm: nearbyRadiusKm,
        });

        if (inRangeCount > 0) {
          for (const m of freshOrders.filter((o) => o.withinRadius)) {
            alertedNearbyIdsRef.current.add(m.order.id);
          }
          for (const d of freshDirect.filter((r) => r.withinRadius)) {
            alertedNearbyIdsRef.current.add(d.request.id);
          }
          playNotificationChime('transport');
          notifySystem(alertSummary, 'success', 6500);
          if (voiceAlertsEnabled || drivingModeOpen) {
            enqueueNotificationVoiceAnnouncement(
              { title: alertSummary, body: '', priority: 'high' },
              { rate: voiceReadoutRate, force: true }
            );
          }
        } else if (!silentIfDenied) {
          setFeedback(alertSummary);
        }
      } finally {
        setGpsChecking(false);
      }
    },
    [
      activeDriver?.governorate,
      activeTrackingDeliveries,
      availablePool,
      drivingModeOpen,
      nearbyRadiusKm,
      onUpdateOrderLocation,
      openDirectRequests,
      voiceAlertsEnabled,
      voiceReadoutRate,
    ]
  );

  // Silent initial location check when geolocation permission is already granted and driver is online
  useEffect(() => {
    if (!activeDriver?.isOnline || lastDriverGps || typeof navigator === 'undefined') {
      return;
    }
    const navPerms = (navigator as Navigator & {
      permissions?: { query: (desc: { name: PermissionName }) => Promise<{ state: string }> };
    }).permissions;
    if (!navPerms) return;
    void navPerms
      .query({ name: 'geolocation' })
      .then((perm) => {
        if (perm.state === 'granted') {
          void checkDriverLocationAndNearby(true);
        }
      })
      .catch(() => {});
  }, [activeDriver?.isOnline, lastDriverGps, checkDriverLocationAndNearby]);

  // Real-time alert when new nearby orders enter radius of driver's live GPS
  useEffect(() => {
    if (!lastDriverGps) return;
    const newlyNearbyOrders = nearbyOrderMatches.filter(
      (m) => m.withinRadius && !alertedNearbyIdsRef.current.has(m.order.id)
    );
    const newlyNearbyDirect = nearbyDirectMatches.filter(
      (m) => m.withinRadius && !alertedNearbyIdsRef.current.has(m.request.id)
    );
    if (newlyNearbyOrders.length === 0 && newlyNearbyDirect.length === 0) return;

    for (const m of newlyNearbyOrders) alertedNearbyIdsRef.current.add(m.order.id);
    for (const d of newlyNearbyDirect) alertedNearbyIdsRef.current.add(d.request.id);

    const msg = buildNearbyOrdersVoiceAlert({
      nearbyOrders: newlyNearbyOrders.length > 0 ? newlyNearbyOrders : nearbyOrderMatches,
      nearbyDirectRequests: newlyNearbyDirect.length > 0 ? newlyNearbyDirect : nearbyDirectMatches,
      radiusKm: nearbyRadiusKm,
    });
    playNotificationChime('transport');
    notifySystem(msg, 'info', 6500);
    if (voiceAlertsEnabled || drivingModeOpen) {
      enqueueNotificationVoiceAnnouncement(
        { title: msg, body: '', priority: 'high' },
        { rate: voiceReadoutRate, force: true }
      );
    }
  }, [
    lastDriverGps,
    nearbyOrderMatches,
    nearbyDirectMatches,
    nearbyRadiusKm,
    voiceAlertsEnabled,
    drivingModeOpen,
    voiceReadoutRate,
  ]);

  // Automatic speed-up urgency alert when current order enters hurry or overdue threshold
  useEffect(() => {
    if (activeTrackingDeliveries.length === 0) return;
    for (const trip of activeTrackingDeliveries) {
      const evalRes = evaluateDeliveryTimer(trip, liveClockMs);
      if (evalRes.urgencyLevel === 'on_track') continue;
      const key = `${trip.id}:${evalRes.urgencyLevel}`;
      if (alertedSlaStageRef.current.has(key)) continue;
      alertedSlaStageRef.current.add(key);

      playNotificationChime(evalRes.urgencyLevel === 'overdue' ? 'urgent' : 'transport');
      notifySystem(
        evalRes.speedAlertHeadlineAr,
        evalRes.urgencyLevel === 'overdue' ? 'error' : 'warning',
        7500
      );
      if (voiceAlertsEnabled || drivingModeOpen) {
        enqueueNotificationVoiceAnnouncement(
          {
            title: evalRes.speedAlertVoiceAr,
            body: '',
            priority: evalRes.urgencyLevel === 'overdue' ? 'urgent' : 'high',
          },
          { rate: voiceReadoutRate, force: true }
        );
      }
    }
  }, [
    activeTrackingDeliveries,
    liveClockMs,
    voiceAlertsEnabled,
    drivingModeOpen,
    voiceReadoutRate,
  ]);

  const stopGpsBroadcast = React.useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsBroadcasting(false);
  }, []);

  useEffect(() => {
    return () => {
      if (
        watchIdRef.current !== null &&
        typeof navigator !== 'undefined' &&
        navigator.geolocation
      ) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const pushCoordsToOrders = React.useCallback(
    async (
      targetOrders: PlatformOrder[],
      coords: {
        lat: number;
        lng: number;
        heading?: number;
        accuracy?: number;
        source?: 'gps' | 'manual';
      }
    ) => {
      if (!onUpdateOrderLocation || targetOrders.length === 0) return;
      await Promise.all(
        targetOrders.map((ord) => onUpdateOrderLocation(ord.id, coords))
      );
    },
    [onUpdateOrderLocation]
  );

  const toggleLiveGpsBroadcast = () => {
    setGpsError('');
    if (gpsBroadcasting) {
      stopGpsBroadcast();
      setFeedback('تم إيقاف البث الحي لموقعك.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('متصفح الجهاز لا يدعم بث GPS المباشر.');
      return;
    }
    if (activeTrackingDeliveries.length === 0) {
      setGpsError('اقبل طلباً جارياً أولاً لتفعيل بث موقعك للعميل.');
      return;
    }
    setGpsBroadcasting(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const nowMs = Date.now();
        if (nowMs - lastBroadcastMsRef.current < 4500) return;
        lastBroadcastMsRef.current = nowMs;
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Math.round(pos.coords.accuracy || 0);
        const heading =
          typeof pos.coords.heading === 'number' &&
          Number.isFinite(pos.coords.heading)
            ? pos.coords.heading
            : undefined;
        setLastDriverGps({
          lat,
          lng,
          accuracy,
          updatedAt: new Date().toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        });
        try {
          await pushCoordsToOrders(activeTrackingDeliveries, {
            lat,
            lng,
            heading,
            accuracy,
            source: 'gps',
          });
        } catch {
          // Keep watcher running smoothly
        }
      },
      () => {
        setGpsError(
          'تعذر قراءة إشارة GPS من الجهاز. يمكنك استخدام التحديث اليدوي للإحداثيات عند الحاجة.'
        );
        stopGpsBroadcast();
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  };

  const handleSingleGpsPush = (order: PlatformOrder) => {
    setGpsError('');
    if (!onUpdateOrderLocation) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setManualCoordOrderId(order.id);
      setGpsError('الجهاز لا يدعم GPS التلقائي، أدخل الإحداثيات يدوياً أدناه.');
      return;
    }
    setBusyId(`gps-${order.id}`);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Math.round(pos.coords.accuracy || 0);
        try {
          await onUpdateOrderLocation(order.id, {
            lat,
            lng,
            accuracy,
            source: 'gps',
          });
          setLastDriverGps({
            lat,
            lng,
            accuracy,
            updatedAt: new Date().toLocaleTimeString('en-GB', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
          });
          setFeedback(
            `تم تحديث موقعك الحي للطلب ${order.trackingCode} (${lat.toFixed(4)}, ${lng.toFixed(4)}).`
          );
        } finally {
          setBusyId(null);
        }
      },
      () => {
        setBusyId(null);
        setManualCoordOrderId(order.id);
        setManualLat(
          String(order.coordinates.driverLat ?? order.coordinates.pickupLat)
        );
        setManualLng(
          String(order.coordinates.driverLng ?? order.coordinates.pickupLng)
        );
        setGpsError(
          'تعذر الحصول على صلاحية GPS من المتصفح. يمكنك تثبيت موقعك يدوياً أدناه.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
    );
  };

  const handleManualCoordsSubmit = async (orderId: string) => {
    if (!onUpdateOrderLocation) return;
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (!isValidGeoCoordinate(lat, lng)) {
      setGpsError('يرجى إدخال إحداثيات صالحة (خط العرض -90..90 وخط الطول -180..180).');
      return;
    }
    setBusyId(`gps-${orderId}`);
    setGpsError('');
    try {
      await onUpdateOrderLocation(orderId, { lat, lng, source: 'manual' });
      setManualCoordOrderId(null);
      setFeedback(`تم تحديث إحداثيات المسار يدوياً (${lat.toFixed(5)}, ${lng.toFixed(5)}).`);
    } finally {
      setBusyId(null);
    }
  };

  const handleAccept = async (orderId: string) => {
    if (!activeDriver) return;
    setFeedback('');
    setErrorMsg('');
    if (activeDriver.walletBalance <= 0) {
      setErrorMsg('عزز رصيدك في الموقع لاستلام الطلب');
      return;
    }
    setBusyId(orderId);
    try {
      await onAcceptOrder(orderId, activeDriver);
      setFeedback('تم قبول الطلب بنجاح وتعيينك كابتن للتوصيل.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر قبول الطلب في الوقت الحالي.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleAcceptDirect = async (requestId: string) => {
    if (!activeDriver || !onAcceptDirectTransport) return;
    setFeedback('');
    setErrorMsg('');
    if (activeDriver.walletBalance <= 0) {
      setErrorMsg('عزز رصيدك في الموقع لاستلام الطلب');
      return;
    }
    setBusyId(`direct-${requestId}`);
    try {
      await onAcceptDirectTransport(requestId);
      setFeedback('تم قبول طلب النقل المباشر بنجاح وإنشاء رحلة التتبع الفوري.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر قبول طلب النقل المباشر.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleBidDirect = async (
    reqItem: DirectTransportRequest,
    e: React.FormEvent
  ) => {
    e.preventDefault();
    if (!activeDriver || !onSubmitTransportBid) return;
    setFeedback('');
    setErrorMsg('');
    if (activeDriver.walletBalance <= 0) {
      setErrorMsg('عزز رصيدك في الموقع لاستلام الطلب');
      return;
    }
    const rawAmount =
      bidAmountByReq[reqItem.id] ??
      String(reqItem.customerBudget || reqItem.estimatedTariff);
    const amount = Number(rawAmount);
    const eta = Number(bidEtaByReq[reqItem.id] || 45);
    if (!Number.isFinite(amount) || amount < 400) {
      setErrorMsg('يرجى إدخال قيمة عرض صحيحة لا تقل عن 400 ر.ي.');
      return;
    }
    setBusyId(`bid-${reqItem.id}`);
    try {
      await onSubmitTransportBid(reqItem.id, {
        bidAmount: amount,
        etaMinutes: Number.isFinite(eta) && eta >= 5 ? eta : 45,
        note: bidNoteByReq[reqItem.id]?.trim() || undefined,
        vehicleLabel:
          activeDriver.vehicleType || TRANSPORT_VEHICLE_LABELS[reqItem.vehicleType],
      });
      setFeedback(
        `تم إرسال عرض سعرك (${formatYER(amount)}) لطلب النقل ${reqItem.trackingCode} بنجاح.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر إرسال عرض النقل المباشر.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmPickupWithPin = async (order: PlatformOrder) => {
    setFeedback('');
    setErrorMsg('');
    if (activeDriver && activeDriver.walletBalance <= 0) {
      setErrorMsg('عزز رصيدك في الموقع لاستلام الطلب');
      return;
    }
    const pin = (pickupPinByOrder[order.id] || '').trim();
    if (onConfirmPickup && !pin) {
      setErrorMsg('أدخل رمز استلام التاجر المكون من 4 أرقام لتأكيد نقل العهدة.');
      return;
    }

    const lat = lastDriverGps?.lat ?? order.coordinates?.pickupLat;
    const lng = lastDriverGps?.lng ?? order.coordinates?.pickupLng;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueueOfflineAction({
        type: 'PICKUP_OTP_VERIFY',
        endpoint: `/api/orders/${order.id}/confirm-pickup`,
        method: 'POST',
        payload: { pickupPin: pin, lat, lng },
        operationId: `pickup-${order.id}-${pin}`,
      });
      setFeedback(
        'تم حفظ تأكيد الاستلام في طابور المزامنة المحلي وسيتم رفعه تلقائياً فور عودة الشبكة.'
      );
      return;
    }

    setBusyId(order.id);
    try {
      if (onConfirmPickup) {
        await onConfirmPickup(order.id, pin, { lat, lng });
        setPickupPinByOrder((prev) => {
          const next = { ...prev };
          delete next[order.id];
          return next;
        });
        setFeedback(
          'تم التحقق من رمز الاستلام (Pickup OTP) وتوثيق نقل العهدة وإرسال رمز التسليم للعميل.'
        );
      } else {
        await onUpdateStatus(order.id, 'picked_up', pin ? { pickupPin: pin } : undefined);
        setFeedback('تم تسجيل استلام الطلب من المتجر.');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر التحقق من رمز الاستلام.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateDoorstepQr = async (orderId: string) => {
    if (!onRequestDoorstepQr) return;
    setFeedback('');
    setErrorMsg('');
    const provider = doorstepProviderByOrder[orderId] || 'jawali';
    setBusyId(orderId);
    try {
      const payload = await onRequestDoorstepQr(orderId, provider);
      setDoorstepQrByOrder((prev) => ({
        ...prev,
        [orderId]: {
          ...payload,
          provider,
        },
      }));
      setFeedback(`تم توليد رمز الدفع الرقمي الفوري عبر ${payload.providerNameAr}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر توليد رمز الدفع عند الباب.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCompleteDoorstepQr = async (orderId: string) => {
    const qr = doorstepQrByOrder[orderId];
    if (!qr || !onConfirmDoorstepWebhook) return;
    setFeedback('');
    setErrorMsg('');
    setBusyId(orderId);
    try {
      await onConfirmDoorstepWebhook(orderId, qr.provider, qr.paymentReference);
      setDoorstepQrByOrder((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
      setFeedback(
        'تم تحويل الطلب للدفع الرقمي وتصفير عهدته النقدية من سقف الائتمان بنجاح.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تأكيد السداد الرقمي.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectCod = async (orderId: string) => {
    if (!onRejectCodOrder) return;
    setFeedback('');
    setErrorMsg('');
    setBusyId(orderId);
    try {
      await onRejectCodOrder(orderId);
      setConfirmRejectOrderId(null);
      setFeedback('تم تسجيل تعذر استلام العميل للطلب النقدي وتحديث تقييم الثقة.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تسجيل رفض الطلب.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleProgress = async (orderId: string, nextStatus: OrderStatus) => {
    setFeedback('');
    setErrorMsg('');
    if (
      nextStatus === 'picked_up' &&
      activeDriver &&
      activeDriver.walletBalance <= 0
    ) {
      setErrorMsg('عزز رصيدك في الموقع لاستلام الطلب');
      return;
    }

    const enteredPin = (pinByOrder[orderId] || '').trim();
    if (
      nextStatus === 'delivered' &&
      typeof navigator !== 'undefined' &&
      !navigator.onLine
    ) {
      enqueueOfflineAction({
        type: 'DELIVERY_OTP_VERIFY',
        endpoint: `/api/orders/${orderId}/status`,
        method: 'PATCH',
        payload: {
          status: 'delivered',
          deliveryPin: enteredPin || undefined,
        },
        operationId: `deliver-${orderId}-${enteredPin || 'nopin'}`,
      });
      setFeedback(
        'انقطع الاتصال — تم حفظ تأكيد التسليم في المزامنة التلقائية وسيُعتمد فور عودة الإنترنت.'
      );
      return;
    }

    setBusyId(orderId);
    try {
      await onUpdateStatus(
        orderId,
        nextStatus,
        nextStatus === 'delivered' && enteredPin
          ? { deliveryPin: enteredPin }
          : undefined
      );
      if (nextStatus === 'delivered') {
        setPinByOrder((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
        setFeedback(
          enteredPin
            ? 'تم التحقق من رمز التسليم (PIN) وتحرير مستحقات الضمان للجميع بنجاح.'
            : 'تم تسجيل التوصيل؛ تبقى المستحقات محمية بالضمان حتى تأكيد استلام العميل أو مطابقة التحصيل.'
        );
      } else {
        setFeedback(`تم تحديث حالة التوصيل إلى: ${ORDER_STATUS_LABELS[nextStatus]}`);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تحديث حالة الطلب.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSettle = async (orderId: string) => {
    if (!activeDriver) return;
    const targetOrder = orders.find((o) => o.id === orderId);
    const isCod =
      targetOrder?.paymentMethod === 'cod' && !targetOrder?.paidFromWallet;
    const rawRef = transferRefByOrder[orderId]?.trim() || '';
    let ref = rawRef;
    if (isCod) {
      if (rawRef) {
        const refCheck = validateRealTransferReference(rawRef);
        if (!refCheck.ok) {
          setErrorMsg(refCheck.error);
          return;
        }
        ref = refCheck.reference;
      }
    } else {
      const refCheck = validateRealTransferReference(rawRef);
      if (!refCheck.ok) {
        setErrorMsg(refCheck.error);
        return;
      }
      ref = refCheck.reference;
    }
    setBusyId(orderId);
    setFeedback('');
    setErrorMsg('');
    try {
      await onSettleTransfer(orderId, transferWallet, ref, activeDriver.name);
      setFeedback(
        isCod
          ? `تم خصم مبلغ التسوية من حسابك في الموقع بنجاح${ref ? ` (مرجع ${ref})` : ''}، وهو ظاهر الآن لدى الموقع لتسوية الدفع للجميع.`
          : `تم توثيق تسوية الطلب بنجاح برقم مرجعي ${ref}.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر توثيق التسوية المالية.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDriver || !onTopupWallet) return;
    const refCheck = validateRealTransferReference(topupRefInput);
    if (!refCheck.ok) {
      setErrorMsg(refCheck.error);
      return;
    }
    const ref = refCheck.reference;
    setBusyId('quick-topup');
    setErrorMsg('');
    setFeedback('');
    try {
      await onTopupWallet(
        activeDriver.id,
        Number(topupAmountInput),
        transferWallet,
        ref
      );
      setTopupRefInput('');
      setShowQuickTopup(false);
      setFeedback(
        `تم تقديم طلب تعزيز الرصيد بمبلغ ${formatYER(Number(topupAmountInput))} (مرجع ${ref}) — بانتظار مطابقة المالية لتفعيل الاستلام.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر إرسال طلب شحن الرصيد.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveDriverSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDriver) return;
    setBusyId('settings');
    setErrorMsg('');
    setFeedback('');
    try {
      await onUpdateDriverProfile(activeDriver.id, {
        vehicleType: vehicleInput || activeDriver.vehicleType,
        walletNumber: walletNumInput || activeDriver.walletNumber,
        preferredWallet: transferWallet,
      });
      setFeedback('تم تحديث بيانات المركبة والمحفظة بنجاح.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر حفظ تعديلات السائق.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDriver) return;
    setBusyId('payout');
    setFeedback('');
    try {
      await onWithdrawPayout(
        activeDriver.id,
        Number(payoutAmount),
        activeDriver.preferredWallet,
        activeDriver.walletNumber
      );
      setFeedback(
        `تم تقديم طلب سحب ${formatYER(Number(payoutAmount))} إلى محفظتك.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'تعذر تنفيذ السحب.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <CharacterDialogueBanner section="driver" />
      {/* Driver Header & Duty Control — Animated 3D Split Hero */}
      <div className="bg-[#121619] text-white rounded-2xl p-5 sm:p-6 border border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-7 space-y-4 min-w-0">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#F0D78C]">
              بوابة الكابتن والتوصيل · عمولة المنصة{' '}
              <span className="font-mono-num">{config.driverDeliveryCommissionPercent}%</span>{' '}
              · تتبع GPS حي
            </div>
            <h1 className="text-xl sm:text-2xl font-bold font-display">
              لوحة قبول طلبات التوصيل والنقل المباشر
            </h1>
            <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
              اقبل طلبات المتاجر أو رحلات النقل المباشر من مكان واحد، وورّد المستحقات لحساب ضمان جيب/ون كاش رقم{' '}
              <span className="font-mono-num text-white font-semibold">
                {config.platformJaibAccount || '770338281'}
              </span>
            </p>
          </div>

          {activeDriver && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white/[0.06] border border-white/10 p-3.5 rounded-xl">
              <div className="min-w-0">
                {!isDriverAccount ? (
                  <>
                    <label htmlFor="driver-switcher" className="sr-only">
                      اختيار حساب الكابتن
                    </label>
                    <select
                      id="driver-switcher"
                      value={activeDriver.id}
                      onChange={(e) => setSelectedDriverId(e.target.value)}
                      className="px-3 py-2 min-h-[42px] text-sm bg-[#1B2126] text-white border border-white/15 rounded-lg"
                    >
                      {drivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.governorate})
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <div className="text-sm font-bold text-white">
                    {activeDriver.name} ({activeDriver.governorate})
                  </div>
                )}
                <div className="text-xs text-[#94A3B8] mt-1 font-mono-num tabular-nums">
                  رصيد المحفظة: <strong className="text-white">{formatYER(activeDriver.walletBalance)}</strong> ·{' '}
                  {activeDriver.vehicleType || 'مركبة توصيل'}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onToggleOnline(activeDriver.id, !activeDriver.isOnline)
                  }
                  className={`px-4 py-2 min-h-[42px] text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeDriver.isOnline
                      ? 'bg-[#0E7C5B] text-white hover:bg-[#0B6449]'
                      : 'bg-white/10 text-[#CBD5E1] hover:bg-white/20'
                  }`}
                >
                  {activeDriver.isOnline
                    ? 'متاح لاستقبال الطلبات ✓'
                    : 'غير متصل (تفعيل العمل)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVehicleInput(activeDriver.vehicleType || '');
                    setWalletNumInput(activeDriver.walletNumber || '');
                    setDriverTab('earnings');
                  }}
                  aria-label="تعديل بيانات السائق والسحب"
                  className="min-w-[42px] min-h-[42px] flex items-center justify-center bg-white/10 rounded-lg hover:bg-white/20 cursor-pointer"
                >
                  <Settings className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  data-testid="launch-driving-mode-btn"
                  onClick={() => setDrivingModeOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-lg bg-[#D4A459] text-[#121619] hover:bg-[#E2B870] text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>وضع القيادة الآمن</span>
                </button>
                {onToggleVoiceAlerts && (
                  <button
                    type="button"
                    onClick={onToggleVoiceAlerts}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[42px] rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                      voiceAlertsEnabled
                        ? 'bg-indigo-600 text-white hover:bg-indigo-500'
                        : 'bg-white/10 text-[#CBD5E1] hover:bg-white/20'
                    }`}
                  >
                    {voiceAlertsEnabled ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                    <span>{voiceAlertsEnabled ? 'الصوت: مفعّل' : 'تفعيل الصوت'}</span>
                  </button>
                )}
                {onNavigateSection && (
                  <button
                    type="button"
                    onClick={() => onNavigateSection('transport')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[42px] rounded-lg bg-[#D4A459]/15 border border-[#D4A459]/35 text-[#F0D78C] hover:bg-[#D4A459]/25 text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    <span>بوابة النقل المباشر</span>
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          <Portal3DVisual
            asset="driverHero"
            alt="مركبة الكابتن ثلاثية الأبعاد مع مسار التتبع"
            aspectClassName="aspect-[16/9]"
            darkSurface
            eager
            floatVariant="primary"
            showFloorGlow
          />
        </div>
      </div>

      {/* Quick Driving Mode, GPS Proximity Radar & Delivery Timer Strip */}
      {(() => {
        const unreadRoadAlerts = prioritizeDriverRoadNotifications(notifications, {
          onlyUnread: true,
          limit: 2,
        });
        const totalUnread = notifications.filter((n) => !n.read).length;
        const nextTrip = activeTrackingDeliveries[0];
        const nextTripTimer = nextTrip
          ? evaluateDeliveryTimer(nextTrip, liveClockMs)
          : null;
        const nearbyInRadiusCount =
          nearbyOrderMatches.filter((m) => m.withinRadius).length +
          nearbyDirectMatches.filter((m) => m.withinRadius).length;
        return (
          <div
            data-testid="driver-road-alerts-strip"
            className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3"
          >
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#0E7C5B]/10 border border-[#0E7C5B]/25 flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5 text-[#0E7C5B]" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#121619]">
                      متابعة التنبيهات والطلبات القريبة وتوقيت التوصيل
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold font-mono-num">
                      {totalUnread} غير مقروء
                    </span>
                    <span
                      data-testid="driver-nearby-count-badge"
                      className="px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-[11px] font-bold font-mono-num"
                    >
                      {nearbyInRadiusCount} طلب قريب ({nearbyRadiusKm} كم)
                    </span>
                    {nextTripTimer && (
                      <span
                        data-testid="driver-strip-timer-badge"
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold font-mono-num ${
                          nextTripTimer.urgencyLevel === 'overdue'
                            ? 'bg-red-100 border border-red-300 text-red-900 animate-pulse'
                            : nextTripTimer.urgencyLevel === 'hurry'
                              ? 'bg-amber-100 border border-amber-300 text-amber-900'
                              : 'bg-emerald-100 border border-emerald-300 text-emerald-900'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>
                          {nextTripTimer.elapsedClock} · {nextTripTimer.badgeLabelAr}
                        </span>
                      </span>
                    )}
                  </div>
                  {nextTripTimer && nextTripTimer.urgencyLevel !== 'on_track' ? (
                    <p className="text-xs font-semibold text-red-700">
                      تنبيه سرعة التوصيل ({nextTrip.trackingCode}): {nextTripTimer.speedAlertHeadlineAr}
                    </p>
                  ) : unreadRoadAlerts.length > 0 ? (
                    <p className="text-xs text-[#4B5563] truncate">
                      أحدث تنبيه: <strong className="text-[#121619]">{unreadRoadAlerts[0].title}</strong>
                      {unreadRoadAlerts[0].body ? ` — ${unreadRoadAlerts[0].body}` : ''}
                    </p>
                  ) : nextTrip ? (
                    <p className="text-xs text-[#4B5563] truncate">
                      الرحلة الجارية ({nextTrip.trackingCode}): {nextTrip.storeName} ← {nextTrip.dropoffDistrict}
                    </p>
                  ) : (
                    <p className="text-xs text-[#4B5563]">
                      {lastDriverGps
                        ? `تم تحديد موقعك (${lastDriverGps.lat.toFixed(4)}, ${lastDriverGps.lng.toFixed(4)}) وترتيب الطلبات الأقرب لك.`
                        : 'افحص موقعك الحالي لفرز الطلبات القريبة وتنبيهك صوتياً فور توفرها.'}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={nearbyRadiusKm}
                  onChange={(e) => setNearbyRadiusKm(Number(e.target.value))}
                  aria-label="نطاق الطلبات القريبة"
                  className="min-h-[42px] px-2.5 py-2 bg-[#F7F6F2] border border-[#D1CEC5] text-[#121619] text-xs font-bold rounded-xl cursor-pointer"
                >
                  <option value={3}>3 كم</option>
                  <option value={5}>5 كم</option>
                  <option value={10}>10 كم</option>
                  <option value={20}>20 كم</option>
                </select>

                <button
                  type="button"
                  data-testid="check-driver-location-btn"
                  disabled={gpsChecking}
                  onClick={() => void checkDriverLocationAndNearby(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Radar className={`w-4 h-4 ${gpsChecking ? 'animate-spin' : ''}`} />
                  <span>{gpsChecking ? 'جاري الفحص...' : 'فحص موقعي والقريب'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void testVoiceNotificationReadout({
                      role: 'driver',
                      rate: voiceReadoutRate,
                      message: buildDriverAlertsVoiceSummary(notifications),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] bg-[#F7F6F2] hover:bg-[#ECEAE3] border border-[#D1CEC5] text-[#121619] text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Volume2 className="w-4 h-4 text-[#0E7C5B]" />
                  <span>قراءة التنبيهات صوتياً</span>
                </button>

                {onOpenNotificationsCenter && (
                  <button
                    type="button"
                    onClick={onOpenNotificationsCenter}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] bg-white hover:bg-[#F7F6F2] border border-[#D1CEC5] text-[#121619] text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    <Bell className="w-3.5 h-3.5 text-[#B4741E]" />
                    <span>كل الإشعارات</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setDrivingModeOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] bg-[#121619] hover:bg-[#272D33] text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Navigation className="w-4 h-4 text-[#D4A459]" />
                  <span>دخول وضع القيادة</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 3D Quick Mode Switcher — simplifies switching between Delivery, Direct Transport, and Active Trips */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <button
          type="button"
          onClick={() => setDriverTab('available')}
          className={`text-right rounded-2xl border p-3.5 flex items-center gap-3.5 transition-colors cursor-pointer ${
            driverTab === 'available'
              ? 'bg-[#ECFDF5] border-[#0E7C5B]'
              : 'bg-white border-[#E2DFD7] hover:border-[#0E7C5B]/60'
          }`}
        >
          <div className="w-24 shrink-0">
            <Portal3DVisual
              asset="deliveryBox"
              alt="توصيل طلبات المتاجر والطرود"
              aspectClassName="aspect-[4/3]"
              floatVariant="primary"
              interactiveTilt={false}
              showFloorGlow={false}
            />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-xs font-bold text-[#0E7C5B]">
              توصيل المتاجر والطرود
            </div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-[#121619]">
              {availablePool.length}
            </div>
            <div className="text-[11px] text-[#4B5563]">
              طلبات متاحة للقبول الفوري
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDriverTab('direct_transport')}
          className={`text-right rounded-2xl border p-3.5 flex items-center gap-3.5 transition-colors cursor-pointer ${
            driverTab === 'direct_transport'
              ? 'bg-[#FDF8EE] border-[#D4A459]'
              : 'bg-white border-[#E2DFD7] hover:border-[#D4A459]'
          }`}
        >
          <div className="w-24 shrink-0">
            <Portal3DVisual
              asset="transportPassenger"
              alt="رحلات النقل المباشر والركاب"
              aspectClassName="aspect-[4/3]"
              floatVariant="alt"
              interactiveTilt={false}
              showFloorGlow={false}
            />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-xs font-bold text-[#9A6F22]">
              النقل المباشر والشحن
            </div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-[#121619]">
              {openDirectRequests.length}
            </div>
            <div className="text-[11px] text-[#4B5563]">
              ركاب وبضائع (فوري / مزايدة)
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDriverTab('active')}
          className={`text-right rounded-2xl border p-3.5 flex items-center gap-3.5 transition-colors cursor-pointer ${
            driverTab === 'active'
              ? 'bg-[#ECFDF5] border-[#0E7C5B]'
              : 'bg-white border-[#E2DFD7] hover:border-[#0E7C5B]/60'
          }`}
        >
          <div className="w-24 shrink-0">
            <Portal3DVisual
              asset="expressMoto"
              alt="الرحلات الجارية وسجل التسليم"
              aspectClassName="aspect-[4/3]"
              floatVariant="primary"
              interactiveTilt={false}
              showFloorGlow={false}
            />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-xs font-bold text-[#0E7C5B]">
              رحلاتي الجارية الآن
            </div>
            <div className="text-xl font-bold font-mono-num tabular-nums text-[#121619]">
              {myDeliveries.filter((o) => o.status !== 'delivered').length}
            </div>
            <div className="text-[11px] text-[#4B5563] font-mono-num">
              مكتمل: {myDeliveries.filter((o) => o.status === 'delivered').length}
            </div>
          </div>
        </button>
      </div>

      {/* Dedicated Driver KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
          <div className="text-xs text-[#4B5563]">طلبات متاحة للقبول</div>
          <div className="text-xl font-bold text-[#0E7C5B] font-mono-num mt-1">
            {availablePool.length}
          </div>
        </div>
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
          <div className="text-xs text-[#4B5563]">رحلاتي النشطة</div>
          <div className="text-xl font-bold text-[#B4741E] font-mono-num mt-1">
            {myDeliveries.filter((o) => o.status !== 'delivered').length}
          </div>
        </div>
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
          <div className="text-xs text-[#4B5563]">رحلات مكتملة</div>
          <div className="text-xl font-bold text-[#121619] font-mono-num mt-1">
            {myDeliveries.filter((o) => o.status === 'delivered').length}
          </div>
          <div className="text-[11px] text-[#0E7C5B] font-mono-num mt-0.5">
            صافي الأرباح: {formatYER(completedNetEarnings)}
          </div>
        </div>
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
          <div className="text-xs text-[#4B5563]">رصيد محفظتك</div>
          <div
            className={`text-base sm:text-lg font-bold font-mono-num mt-1 ${
              (activeDriver?.walletBalance || 0) <= 0
                ? 'text-red-700'
                : 'text-[#0E7C5B]'
            }`}
          >
            {formatYER(activeDriver?.walletBalance || 0)}
          </div>
        </div>
      </div>

      {/* Driver COD Credit Limit & Tier Gauge */}
      {(() => {
        const health = getDriverCreditHealth(driverWallet);
        const custody = health.custody;
        const creditLimit = health.creditLimit;
        const pct = health.pct;
        const limitCheck = validateDriverCodCreditLimit({
          wallet: driverWallet,
          orderTotalAmount: 0,
        });
        const tier: DriverTier = driverWallet?.tier || 'BRONZE';
        const tierMeta = DRIVER_TIER_META[tier];
        const needsSettlement = health.level === 'blocked';
        const isProactiveWarning = health.level === 'warning';

        return (
          <div
            data-testid="driver-cod-wallet-card"
            className={`rounded-xl p-4 border space-y-3 ${
              needsSettlement
                ? 'bg-red-50 border-red-300'
                : isProactiveWarning
                  ? 'bg-amber-50/70 border-amber-300'
                  : 'bg-white border-[#E2DFD7]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Award className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-[#121619]">
                  سقف العهدة النقدية ومستوى الكابتن
                </span>
                <span
                  className={`px-2 py-0.5 text-[11px] font-bold rounded border whitespace-nowrap ${tierMeta.badgeClass}`}
                >
                  {tierMeta.labelAr}
                </span>
              </div>
              <div className="text-xs font-mono-num text-[#4B5563]">
                العهدة الحالية:{' '}
                <strong
                  className={
                    needsSettlement
                      ? 'text-red-700'
                      : isProactiveWarning
                        ? 'text-amber-800'
                        : 'text-[#121619]'
                  }
                >
                  {formatYER(custody)}
                </strong>{' '}
                / {formatYER(creditLimit)} · المتبقي:{' '}
                <strong className="text-[#0E7C5B]">
                  {formatYER(limitCheck.remainingCredit)}
                </strong>
              </div>
            </div>
            <svg
              className="w-full h-2.5 rounded-full bg-[#E2DFD7] overflow-hidden block"
              viewBox="0 0 100 10"
              preserveAspectRatio="none"
              aria-label={`نسبة العهدة النقدية ${pct}%`}
            >
              <rect
                x="0"
                y="0"
                height="10"
                width={pct}
                fill={pct >= 90 ? '#dc2626' : pct >= 75 ? '#B4741E' : '#0E7C5B'}
              />
            </svg>
            {isProactiveWarning && !needsSettlement && (
              <div
                data-testid="driver-cod-proactive-warning"
                className="flex items-center gap-2 text-xs text-amber-900 font-semibold"
              >
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  تنبيه استباقي: وصلت عهدتك النقدية إلى {pct}% من الحد الأقصى — يُنصح بتفعيل الدفع الرقمي عند الباب (QR) أو توريد التحصيل مبكراً لتفادي إيقاف استقبال الطلبات.
                </span>
              </div>
            )}
            {needsSettlement && (
              <div className="flex items-center gap-2 text-xs text-red-800 font-semibold">
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                <span>
                  {limitCheck.error ||
                    'وصلت العهدة النقدية للحد الأقصى — يرجى توريد المبالغ المحصلة للإدارة أو استخدام الدفع الرقمي عند الباب (QR).'}
                </span>
              </div>
            )}
          </div>
        );
      })()}

      {/* Zero-Balance Warning & Quick Topup */}
      {activeDriver && activeDriver.walletBalance <= 0 && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-red-900">
                  عزز رصيدك في الموقع لاستلام الطلب
                </div>
                <p className="text-xs text-red-800 mt-0.5">
                  رصيدك الحالي في الموقع (0 ر.ي)، ولضمان خصم مستحقات التجار والمنصة عند التحويل يرفض النظام استلام أي طلب جديد حتى تعزيز رصيدك.
                </p>
              </div>
            </div>
            {onTopupWallet && (
              <button
                type="button"
                onClick={() => setShowQuickTopup((v) => !v)}
                className="px-4 py-2 min-h-[44px] bg-red-700 text-white text-xs font-semibold rounded-lg hover:bg-red-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {showQuickTopup ? 'إغلاق الشحن' : 'تعزيز رصيد المحفظة الآن'}
              </button>
            )}
          </div>
        </div>
      )}

      {showQuickTopup && activeDriver && onTopupWallet && (
        <form
          onSubmit={handleQuickTopup}
          className="bg-white border border-[#0E7C5B]/40 rounded-xl p-4 sm:p-5 flex flex-wrap items-end gap-3"
        >
          <div>
            <label
              htmlFor="driver-quick-topup-amount"
              className="block text-xs font-semibold text-[#121619] mb-1"
            >
              مبلغ تعزيز الرصيد (ر.ي)
            </label>
            <input
              id="driver-quick-topup-amount"
              type="number"
              min={500}
              step={500}
              required
              value={topupAmountInput}
              onChange={(e) => setTopupAmountInput(e.target.value)}
              className="w-40 px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label
              htmlFor="driver-quick-topup-ref"
              className="block text-xs font-semibold text-[#121619] mb-1"
            >
              رقم إشعار الحوالة (إلزامي للمطابقة)
            </label>
            <input
              id="driver-quick-topup-ref"
              type="text"
              required
              minLength={4}
              value={topupRefInput}
              onChange={(e) => setTopupRefInput(e.target.value)}
              placeholder="رقم الحوالة من المحفظة"
              className="w-44 px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
            />
          </div>
          <button
            type="submit"
            disabled={busyId === 'quick-topup'}
            className="px-5 py-2 min-h-[40px] bg-[#0E7C5B] text-white text-xs font-semibold rounded-lg hover:bg-[#0B6449] cursor-pointer"
          >
            {busyId === 'quick-topup' ? 'جاري الإرسال...' : 'إرسال طلب تعزيز الرصيد'}
          </button>
        </form>
      )}

      {/* Clean 4-Tab Driver Workspace Navigation */}
      <div
        role="tablist"
        aria-label="أقسام بوابة الكابتن"
        className="flex items-center gap-1.5 bg-white border border-[#E2DFD7] rounded-xl p-1.5 overflow-x-auto no-scrollbar"
      >
        {(
          [
            {
              id: 'available',
              label: `الطلبات المتاحة (${availablePool.length})`,
            },
            {
              id: 'direct_transport',
              label: `النقل المباشر والشحن (${openDirectRequests.length})`,
            },
            {
              id: 'active',
              label: `رحلاتي الجارية والسجل (${myDeliveries.length})`,
            },
            {
              id: 'earnings',
              label: 'الأرباح والمحفظة والإعدادات',
            },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={driverTab === t.id}
            onClick={() => setDriverTab(t.id)}
            className={`flex-1 min-w-fit px-3.5 sm:px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              driverTab === t.id
                ? 'bg-[#121619] text-white'
                : 'text-[#4B5563] hover:bg-[#F7F6F2] hover:text-[#121619]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Explicit, Revocable Live GPS Sharing Control */}
      {driverTab !== 'earnings' && activeDriver && onUpdateOrderLocation && (
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-bold text-[#121619]">
              <Radio
                className={`w-4 h-4 ${
                  gpsBroadcasting ? 'text-[#0E7C5B]' : 'text-[#4B5563]'
                }`}
              />
              <span>البث المباشر لموقع الكابتن (GPS)</span>
            </div>
            <p className="text-xs text-[#4B5563]">
              {gpsBroadcasting
                ? `البث نشط لـ ${activeTrackingDeliveries.length} رحلة جارية${
                    lastDriverGps
                      ? ` · آخر إحداثيات (${lastDriverGps.lat.toFixed(5)}, ${lastDriverGps.lng.toFixed(5)}) الساعة ${lastDriverGps.updatedAt}`
                      : ''
                  }`
                : 'مشاركة موقعك اختيارية وتتوقف فوراً عند إيقاف البث أو إغلاق البوابة.'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleLiveGpsBroadcast}
            className={`px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer ${
              gpsBroadcasting
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-[#0E7C5B] text-white hover:bg-[#0B6449]'
            }`}
          >
            {gpsBroadcasting
              ? 'إيقاف البث الحي لموقعي'
              : 'تفعيل البث الحي لموقعي (GPS)'}
          </button>
        </div>
      )}

      {gpsError && (
        <div
          role="alert"
          className="p-3.5 bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm rounded-lg"
        >
          {gpsError}
        </div>
      )}

      {/* TAB 3: Earnings, PDF Reports, Vehicle Settings & Wallet */}
      {driverTab === 'earnings' && activeDriver && (
        <section className="space-y-5">
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#121619]">
                التقارير المالية وكشوفات الحساب (PDF / واتساب)
              </h2>
              <p className="text-xs text-[#4B5563] mt-0.5">
                صدّر ملخص أرباح التوصيل وعهدة الدفع النقدي (COD) أو كشف حساب محفظتك بصيغة PDF مع خيار الإرسال عبر الواتساب
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setExportSpec(
                    buildDriverReportPdfSpec(activeDriver, orders, transactions)
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] bg-[#0E7C5B] text-white text-xs font-bold rounded-xl hover:bg-[#0B6449] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>تقرير أرباح وعهدة الكابتن PDF / واتساب</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setExportSpec(
                    buildWalletStatementPdfSpec(activeDriver, transactions)
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] bg-[#121619] text-white text-xs font-bold rounded-xl hover:bg-[#272D33] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Wallet className="w-4 h-4 text-[#D4A459]" />
                <span>كشف حساب المحفظة PDF / واتساب</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white border border-[#E2DFD7] rounded-xl p-5">
            <form onSubmit={handleSaveDriverSettings} className="space-y-3">
              <h2 className="text-sm font-bold text-[#121619]">
                تعديل بيانات المركبة والمحفظة
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="drv-vehicle"
                    className="block text-xs font-semibold mb-1"
                  >
                    نوع المركبة
                  </label>
                  <input
                    id="drv-vehicle"
                    type="text"
                    value={vehicleInput}
                    onChange={(e) => setVehicleInput(e.target.value)}
                    className="w-full px-3 py-2 min-h-[40px] text-xs border border-[#D1CEC5] rounded-lg"
                  />
                </div>
                <div>
                  <label
                    htmlFor="drv-w-num"
                    className="block text-xs font-semibold mb-1"
                  >
                    رقم المحفظة للاستلام
                  </label>
                  <input
                    id="drv-w-num"
                    type="text"
                    value={walletNumInput}
                    onChange={(e) => setWalletNumInput(e.target.value)}
                    className="w-full px-3 py-2 min-h-[40px] text-xs border border-[#D1CEC5] rounded-lg font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="drv-pref-wallet"
                  className="block text-xs font-semibold mb-1"
                >
                  المحفظة الافتراضية
                </label>
                <select
                  id="drv-pref-wallet"
                  value={transferWallet}
                  onChange={(e) =>
                    setTransferWallet(e.target.value as WalletProvider)
                  }
                  className="w-full px-3 py-2 min-h-[40px] text-xs bg-white border border-[#D1CEC5] rounded-lg"
                >
                  <option value="jaib">محفظة جيب (Jaib)</option>
                  <option value="onecash">ون كاش (OneCash)</option>
                  <option value="floosak">فلوسك (Floosak)</option>
                  <option value="jawali">جوالي (Jawali)</option>
                  <option value="kuraimi">كريمي إكسبريس</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={busyId === 'settings'}
                className="px-4 py-2.5 min-h-[44px] bg-[#0E7C5B] text-white text-xs font-semibold rounded-lg hover:bg-[#0B6449] cursor-pointer"
              >
                حفظ تعديلات السائق
              </button>
            </form>

            <form onSubmit={handleRequestPayout} className="space-y-3">
              <h2 className="text-sm font-bold text-[#121619]">
                طلب سحب أرباح التوصيل لمحفظتك ({WALLET_LABELS[activeDriver.preferredWallet] || activeDriver.preferredWallet})
              </h2>
              <p className="text-xs text-[#4B5563] font-mono-num">
                الرصيد القابل للسحب: {formatYER(activeDriver.walletBalance)}
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={500}
                  max={Math.max(500, activeDriver.walletBalance)}
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  aria-label="مبلغ السحب"
                  className="flex-1 px-3 py-2 min-h-[44px] text-xs border border-[#D1CEC5] rounded-lg font-mono-num"
                />
                <button
                  type="submit"
                  disabled={busyId === 'payout' || activeDriver.walletBalance <= 0}
                  className="px-4 py-2.5 min-h-[44px] bg-[#121619] text-white text-xs font-semibold rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  سحب الرصيد
                </button>
              </div>
              {onTopupWallet && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowQuickTopup((v) => !v)}
                    className="text-xs font-semibold text-[#0E7C5B] hover:underline cursor-pointer"
                  >
                    {showQuickTopup
                      ? 'إخفاء نموذج تعزيز الرصيد'
                      : '+ تقديم طلب تعزيز رصيد المحفظة'}
                  </button>
                </div>
              )}
            </form>
          </div>
        </section>
      )}

      {/* TAB 1: Available Orders Broadcast Pool */}
      {driverTab === 'available' && (
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#121619]">
              الطلبات المتاحة للقبول الفوري ({availablePool.length})
            </h2>
            <p className="text-xs text-[#4B5563]">
              تُحسب رسوم التوصيل وصافي ربحك تلقائياً قبل قبول أي طلب
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-white border border-[#E2DFD7] rounded-lg text-xs">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'ewallet', label: 'دفع إلكتروني' },
                  { id: 'cod', label: 'نقدي عند الاستلام' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPayFilter(t.id)}
                  className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                    payFilter === t.id
                      ? 'bg-[#121619] text-white'
                      : 'text-[#4B5563]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 p-1 bg-white border border-[#E2DFD7] rounded-lg text-xs">
              {(
                [
                  { id: 'all', label: 'كل المسارات' },
                  { id: 'same_gov', label: 'داخل المحافظة' },
                  { id: 'inter_gov', label: 'بين المحافظات' },
                ] as const
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRouteScope(r.id)}
                  className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                    routeScope === r.id
                      ? 'bg-[#0E7C5B] text-white'
                      : 'text-[#4B5563]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <label htmlFor="driver-gov-filter" className="sr-only">
              تصفية حسب المحافظة
            </label>
            <select
              id="driver-gov-filter"
              value={govFilter}
              onChange={(e) => setGovFilter(e.target.value)}
              className="px-3.5 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
            >
              <option value="all">جميع المحافظات</option>
              {governorates.map((g) => (
                <option key={g.id} value={g.name}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {batchSuggestions.length > 0 && (
          <div
            data-testid="driver-batch-suggestions"
            className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl p-4 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold text-[#065F46]">
                اقتراحات تجميع الطلبات على نفس المسار ({batchSuggestions.length})
              </div>
              <span className="text-[11px] text-[#047857]">
                اقبل طلبين أو أكثر بنفس الوجهة لتوفير الوقود وزيادة صافي ربحك
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {batchSuggestions.slice(0, 4).map((batch) => (
                <div
                  key={batch.routeKey}
                  className="bg-white border border-[#A7F3D0] rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-bold text-[#121619] truncate">
                      {batch.pickupDistrict} ({batch.pickupGovernorate}) ←{' '}
                      {batch.dropoffDistrict} ({batch.dropoffGovernorate})
                    </div>
                    <div className="text-[#4B5563] font-mono-num">
                      {batch.orders.length} طلبات متطابقة · ربح مجموع:{' '}
                      <span className="font-bold text-[#0E7C5B]">
                        {formatYER(batch.totalDriverEarnings)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={async () => {
                      for (const o of batch.orders) {
                        await handleAccept(o.id);
                      }
                    }}
                    className="min-h-[38px] px-3 py-1.5 bg-[#0E7C5B] text-white font-semibold rounded-lg hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    قبول المجموعة ({batch.orders.length})
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {availablePool.length === 0 ? (
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-10 text-center flex flex-col items-center gap-3 text-sm text-[#4B5563]">
            <ExpressiveMascot id="delivery_scooter" size="lg" motion="cruise" showGroundShadow />
            <p className="font-semibold text-[#121619]">لا توجد طلبات مفتوحة مطابقة للتصفية حالياً.</p>
            <p className="text-xs text-[#6B7280] max-w-sm">
              ستظهر هنا الطلبات الجديدة فور جهوزيتها في منطقتك لتتمكن من قبولها والانطلاق مباشرة.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {(nearbyOrderMatches.length > 0
              ? nearbyOrderMatches.map((m) => m.order)
              : availablePool
            ).map((order) => {
              const prox = nearbyOrderMatchById.get(order.id);
              return (
              <article
                key={order.id}
                className={`bg-white border rounded-xl p-5 flex flex-col justify-between space-y-4 ${
                  prox?.withinRadius ? 'border-[#0E7C5B] ring-1 ring-[#0E7C5B]/20' : 'border-[#E2DFD7]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-[#4B5563]">
                    <span className="font-mono-num font-semibold text-[#121619]">
                      {order.trackingCode}
                    </span>
                    <span>{WALLET_LABELS[order.paymentMethod] || order.paymentMethod}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {prox && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold font-mono-num rounded border ${
                          prox.withinRadius
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#4B5563]'
                        }`}
                      >
                        <Radar className="w-3 h-3" />
                        <span>{prox.withinRadius ? `قريب منك · ${prox.distanceLabelAr}` : prox.distanceLabelAr}</span>
                      </span>
                    )}
                    {order.paymentMethod === 'cod' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#F7F6F2] border border-[#D1CEC5] text-[#4B5563] text-[11px] font-semibold rounded">
                        تحصيل نقدي عند التسليم
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0E7C5B] text-[11px] font-semibold rounded">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        أجرة مضمونة بالضمان
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-bold text-[#121619]">
                    {order.storeName}
                  </h3>

                  <div className="text-xs text-[#4B5563] space-y-1">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#B4741E] shrink-0" />
                      <span>
                        الاستلام: {order.pickupGovernorate} -{' '}
                        {order.pickupDistrict}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                      <span>
                        التسليم: {order.dropoffGovernorate} -{' '}
                        {order.dropoffDistrict}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#4B5563]">ثمن الطلب</span>
                      <span className="font-mono-num font-semibold">
                        {formatYER(order.financials.orderSubtotal)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#4B5563]">رسوم التوصيل الكلية</span>
                      <span className="font-mono-num font-semibold">
                        {formatYER(order.financials.deliveryFee)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-[#E2DFD7] font-bold text-[#0E7C5B]">
                      <span>صافي ربح السائق</span>
                      <span className="font-mono-num">
                        {formatYER(order.financials.driverNetEarnings)}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyId === order.id}
                  onClick={() => handleAccept(order.id)}
                  className="w-full py-2.5 bg-[#0E7C5B] text-white text-sm font-semibold rounded-lg hover:bg-[#0B6449] transition-colors cursor-pointer"
                >
                  {busyId === order.id ? 'جاري التثبيت...' : 'قبول الطلب والانطلاق'}
                </button>
              </article>
              );
            })}
          </div>
        )}
      </section>
      )}

      {/* TAB 1B: Direct Transport & Inter-Governorate Shipping */}
      {driverTab === 'direct_transport' && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-[#121619]">
                طلبات النقل المباشر والشحن بين المحافظات ({openDirectRequests.length})
              </h2>
              <p className="text-xs text-[#4B5563]">
                اقبل طلبات التسعير الفوري مباشرة أو قدّم عرض سعرك التنافسي على طلبات المزايدة
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={directScopeFilter}
                onChange={(e) =>
                  setDirectScopeFilter(e.target.value as 'all' | TransportScope)
                }
                aria-label="نطاق الرحلة"
                className="px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
              >
                <option value="all">كل النطاقات</option>
                <option value="same_district">داخل المديرية</option>
                <option value="inter_district">بين المديريات</option>
                <option value="inter_governorate">شحن بين المحافظات</option>
              </select>
              <select
                value={directTypeFilter}
                onChange={(e) =>
                  setDirectTypeFilter(
                    e.target.value as 'all' | 'passenger' | 'cargo'
                  )
                }
                aria-label="نوع الطلب (ركاب أو بضائع)"
                className="px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg font-semibold text-[#0E7C5B]"
              >
                <option value="all">كل الطلبات (ركاب وبضائع)</option>
                <option value="passenger">مشاوير ركاب فقط 👥</option>
                <option value="cargo">شحن وبضائع فقط 📦</option>
              </select>
              <select
                value={directVehicleFilter}
                onChange={(e) =>
                  setDirectVehicleFilter(
                    e.target.value as 'all' | TransportVehicleType
                  )
                }
                aria-label="فئة المركبة المطلوبة"
                className="px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
              >
                <option value="all">كل المركبات ({Object.keys(TRANSPORT_VEHICLE_LABELS).length} فئات)</option>
                {(Object.keys(TRANSPORT_VEHICLE_LABELS) as TransportVehicleType[]).map((vKey) => (
                  <option key={vKey} value={vKey}>
                    {TRANSPORT_VEHICLE_LABELS[vKey]}
                  </option>
                ))}
              </select>
              <select
                value={directPricingFilter}
                onChange={(e) =>
                  setDirectPricingFilter(
                    e.target.value as 'all' | 'instant' | 'bidding'
                  )
                }
                aria-label="نمط التسعير"
                className="px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
              >
                <option value="all">فوري ومزايدة</option>
                <option value="instant">قبول فوري فقط</option>
                <option value="bidding">مزايدة وعروض فقط</option>
              </select>
              <select
                value={govFilter}
                onChange={(e) => setGovFilter(e.target.value)}
                aria-label="محافظة الانطلاق"
                className="px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
              >
                <option value="all">جميع المحافظات</option>
                {governorates.map((g) => (
                  <option key={g.id} value={g.name}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {openDirectRequests.length === 0 ? (
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-10 text-center text-sm text-[#4B5563]">
              لا توجد طلبات نقل مباشر مفتوحة مطابقة للتصفية حالياً.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {openDirectRequests.map((reqItem) => {
                const myExistingBid = activeDriver
                  ? transportBids.find(
                      (b) =>
                        b.requestId === reqItem.id &&
                        b.driverId === activeDriver.id &&
                        b.status === 'pending'
                    )
                  : undefined;
                const bidVal =
                  bidAmountByReq[reqItem.id] ??
                  String(
                    myExistingBid?.bidAmount ??
                      reqItem.customerBudget ??
                      reqItem.estimatedTariff
                  );
                const etaVal =
                  bidEtaByReq[reqItem.id] ??
                  String(myExistingBid?.etaMinutes ?? 45);
                const noteVal =
                  bidNoteByReq[reqItem.id] ?? myExistingBid?.note ?? '';

                return (
                  <article
                    key={reqItem.id}
                    className="bg-white border border-[#E2DFD7] rounded-xl p-5 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#4B5563]">
                        <span className="font-mono-num font-bold text-[#121619]">
                          {reqItem.trackingCode} ·{' '}
                          {TRANSPORT_SCOPE_LABELS[reqItem.scope]}
                        </span>
                        <span className="font-semibold text-[#0E7C5B]">
                          {TRANSPORT_VEHICLE_LABELS[reqItem.vehicleType]}
                        </span>
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-[#121619]">
                            {reqItem.cargoTitle}
                          </h3>
                          {reqItem.transportType === 'passenger' && (
                            <span className="px-2 py-0.5 bg-emerald-100 border border-emerald-300 text-emerald-800 text-[11px] font-bold rounded">
                              مشوار ركاب ({reqItem.passengerCount || 1} {((reqItem.passengerCount || 1) > 10) ? 'راكب' : 'ركاب'})
                            </span>
                          )}
                          {reqItem.linkedOrderId && (
                            <span className="px-2 py-0.5 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0E7C5B] text-[11px] font-bold rounded">
                              توصيل متجر تلقائي
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#4B5563] mt-1">
                          {reqItem.cargoDescription}
                          {reqItem.transportType === 'cargo' && reqItem.estimatedWeightKg
                            ? ` · الوزن التقديري ${reqItem.estimatedWeightKg} كجم`
                            : ''}
                          {reqItem.transportType === 'cargo' && reqItem.fragile ? ' · قابل للكسر' : ''}
                        </p>
                      </div>

                      <div className="text-xs text-[#4B5563] space-y-1 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg p-3">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#B4741E] shrink-0" />
                          <span>
                            من: {reqItem.pickupGovernorate} -{' '}
                            {reqItem.pickupDistrict} ({reqItem.pickupAddress})
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                          <span>
                            إلى: {reqItem.dropoffGovernorate} -{' '}
                            {reqItem.dropoffDistrict} ({reqItem.dropoffAddress})
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg p-3">
                        <div>
                          <span className="text-[#4B5563]">التعرفة التقديرية: </span>
                          <span className="font-mono-num font-bold text-[#121619]">
                            {formatYER(reqItem.estimatedTariff)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#4B5563]">
                            {reqItem.pricingMode === 'instant'
                              ? 'الأجرة المعتمدة: '
                              : 'ميزانية العميل: '}
                          </span>
                          <span className="font-mono-num font-bold text-[#0E7C5B]">
                            {formatYER(reqItem.customerBudget)}
                          </span>
                        </div>
                        <div className="text-[#4B5563]">
                          الدفع: {WALLET_LABELS[reqItem.paymentMethod] || reqItem.paymentMethod}
                          {reqItem.paidFromWallet ? ' (محجوز بالضمان)' : ''}
                        </div>
                      </div>
                    </div>

                    {reqItem.pricingMode === 'instant' ? (
                      <button
                        type="button"
                        disabled={
                          busyId === `direct-${reqItem.id}` ||
                          !onAcceptDirectTransport
                        }
                        onClick={() => handleAcceptDirect(reqItem.id)}
                        className="w-full py-2.5 min-h-[44px] bg-[#0E7C5B] text-white text-sm font-semibold rounded-lg hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer"
                      >
                        {busyId === `direct-${reqItem.id}`
                          ? 'جاري تأكيد الاستلام...'
                          : `قبول الرحلة فوراً (${formatYER(reqItem.customerBudget)})`}
                      </button>
                    ) : (
                      <form
                        onSubmit={(e) => handleBidDirect(reqItem, e)}
                        className="space-y-2.5 pt-2 border-t border-[#E2DFD7]"
                      >
                        {myExistingBid && (
                          <div className="text-xs font-semibold text-[#0E7C5B] bg-[#0E7C5B]/10 border border-[#0E7C5B]/25 px-3 py-1.5 rounded-lg">
                            قدمت عرضاً حالياً بقيمة{' '}
                            <span className="font-mono-num">
                              {formatYER(myExistingBid.bidAmount)}
                            </span>{' '}
                            (وصول خلال {myExistingBid.etaMinutes} د) — يمكنك تعديله أدناه
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label
                              htmlFor={`bid-amt-${reqItem.id}`}
                              className="block text-[11px] font-semibold text-[#121619] mb-1"
                            >
                              سعرك المقترح (ر.ي)
                            </label>
                            <input
                              id={`bid-amt-${reqItem.id}`}
                              type="number"
                              min={400}
                              step={100}
                              required
                              value={bidVal}
                              onChange={(e) =>
                                setBidAmountByReq((prev) => ({
                                  ...prev,
                                  [reqItem.id]: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 min-h-[40px] text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`bid-eta-${reqItem.id}`}
                              className="block text-[11px] font-semibold text-[#121619] mb-1"
                            >
                              زمن الوصول (دقيقة)
                            </label>
                            <input
                              id={`bid-eta-${reqItem.id}`}
                              type="number"
                              min={5}
                              step={5}
                              required
                              value={etaVal}
                              onChange={(e) =>
                                setBidEtaByReq((prev) => ({
                                  ...prev,
                                  [reqItem.id]: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 min-h-[40px] text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                            />
                          </div>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={noteVal}
                            onChange={(e) =>
                              setBidNoteByReq((prev) => ({
                                ...prev,
                                [reqItem.id]: e.target.value,
                              }))
                            }
                            placeholder="ملاحظة للعميل (نوع المركبة، جاهز الآن...)"
                            aria-label="ملاحظة العرض"
                            className="flex-1 px-3 py-2 min-h-[40px] text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                          />
                          <button
                            type="submit"
                            disabled={
                              busyId === `bid-${reqItem.id}` ||
                              !onSubmitTransportBid
                            }
                            className="px-4 py-2 min-h-[40px] bg-[#121619] text-white text-xs font-semibold rounded-lg hover:bg-[#272D33] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {busyId === `bid-${reqItem.id}`
                              ? 'جاري الإرسال...'
                              : myExistingBid
                                ? 'تحديث العرض'
                                : 'إرسال عرض السعر'}
                          </button>
                        </div>
                      </form>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {myDirectRides.length > 0 && (
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-3">
              <h3 className="text-base font-bold text-[#121619]">
                رحلات النقل المباشر المعتمدة لك ({myDirectRides.length})
              </h3>
              <div className="divide-y divide-[#E2DFD7]">
                {myDirectRides.map((ride) => (
                  <div
                    key={ride.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="text-sm font-bold text-[#121619] flex items-center gap-1.5 flex-wrap">
                        <span>{ride.cargoTitle}</span>
                        {ride.transportType === 'passenger' && (
                          <span className="px-2 py-0.5 bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10px] font-bold rounded">
                            مشوار ركاب ({ride.passengerCount || 1})
                          </span>
                        )}
                        <span className="font-mono-num text-xs text-[#0E7C5B]">
                          · {ride.trackingCode}
                        </span>
                      </div>
                      <div className="text-xs text-[#4B5563]">
                        {ride.pickupGovernorate} ({ride.pickupDistrict}) ←{' '}
                        {ride.dropoffGovernorate} ({ride.dropoffDistrict}) ·{' '}
                        {DIRECT_TRANSPORT_STATUS_LABELS[ride.status]} ·{' '}
                        <span className="font-mono-num font-semibold">
                          {formatYER(ride.agreedPrice || ride.customerBudget)}
                        </span>
                      </div>
                    </div>
                    {ride.linkedOrderId && (
                      <button
                        type="button"
                        onClick={() => onInspectTracking(ride.linkedOrderId!)}
                        className="px-3.5 py-2 min-h-[40px] bg-[#121619] text-white text-xs font-semibold rounded-lg hover:bg-[#272D33] cursor-pointer"
                      >
                        تتبع وإدارة الرحلة
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: Active & Completed Deliveries + Commission Transfer Settlement */}
      {driverTab === 'active' && (
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#121619]">
              طلباتي الجارية وتسوية العمولات ({myDeliveries.length})
            </h2>
            <p className="text-xs text-[#4B5563]">
              تحديث مراحل التوصيل وتحويل ثمن الطلب وعمولة التطبيق ورسوم التوصيل عبر المحافظ
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="driver-settle-wallet"
              className="text-xs font-semibold text-[#121619]"
            >
              محفظة التحويل:
            </label>
            <select
              id="driver-settle-wallet"
              value={transferWallet}
              onChange={(e) =>
                setTransferWallet(e.target.value as WalletProvider)
              }
              className="px-3 py-1.5 text-xs bg-white border border-[#D1CEC5] rounded-lg"
            >
              <option value="jaib">محفظة جيب (Jaib)</option>
              <option value="onecash">ون كاش (OneCash)</option>
              <option value="floosak">فلوسك (Floosak)</option>
              <option value="jawali">جوالي (Jawali)</option>
              <option value="kuraimi">كريمي إكسبريس</option>
            </select>
          </div>
        </div>

        {(() => {
          const partitioned = partitionDriverOrders(
            orders,
            activeDriver?.id || ''
          );
          const trip = partitioned.primaryTrip;
          if (!trip) return null;
          const tripTimer = evaluateDeliveryTimer(trip, liveClockMs);
          return (
            <div
              data-testid="driver-active-trip-focus"
              className="bg-[#121619] text-white rounded-2xl p-4 sm:p-5 space-y-3 border border-[#0E7C5B]/50"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 bg-[#0E7C5B] text-white text-[11px] font-bold rounded-md">
                    وضع الرحلة النشطة
                  </span>
                  <span className="text-xs font-mono-num text-[#D4A459] font-bold">
                    {trip.trackingCode} · {ORDER_STATUS_LABELS[trip.status]}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold font-mono-num ${
                      tripTimer.urgencyLevel === 'overdue'
                        ? 'bg-red-600 text-white animate-pulse'
                        : tripTimer.urgencyLevel === 'hurry'
                          ? 'bg-amber-500 text-[#121619]'
                          : 'bg-white/10 text-emerald-300'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{tripTimer.elapsedClock} · {tripTimer.badgeLabelAr}</span>
                  </span>
                </div>
                <span className="text-xs text-[#CBD5E1] font-mono-num">
                  أجرك الصافي: {formatYER(trip.financials.driverNetEarnings)}
                </span>
              </div>
              <div
                className={`text-xs px-3 py-2 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                  tripTimer.urgencyLevel === 'overdue'
                    ? 'bg-red-950/60 border-red-400/50 text-red-200'
                    : tripTimer.urgencyLevel === 'hurry'
                      ? 'bg-amber-950/60 border-amber-400/50 text-amber-200'
                      : 'bg-white/5 border-white/10 text-[#CBD5E1]'
                }`}
              >
                <span className="font-semibold">
                  المنقضي: <strong className="font-mono-num">{tripTimer.elapsedClock}</strong> · المتبقي:{' '}
                  <strong className="font-mono-num">{tripTimer.remainingClock}</strong> — {tripTimer.speedAlertHeadlineAr}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void testVoiceNotificationReadout({
                      role: 'driver',
                      rate: voiceReadoutRate,
                      message: tripTimer.speedAlertVoiceAr,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white rounded-lg font-bold cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#F0D78C]" />
                  <span>تنبيه صوتي</span>
                </button>
              </div>
              <div className="text-sm sm:text-base font-bold">
                {trip.storeName} ← {trip.customerName} (
                <span className="font-mono-num">{trip.customerPhone}</span>)
              </div>
              <div className="text-xs text-[#CBD5E1]">
                {trip.dropoffGovernorate} - {trip.dropoffDistrict}: {trip.dropoffAddress}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={`tel:${trip.customerPhone}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white text-[#121619] text-xs font-bold rounded-lg hover:bg-[#F7F6F2]"
                >
                  <span>اتصال بالعميل</span>
                </a>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${trip.coordinates.dropoffLat},${trip.coordinates.dropoffLng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#0E7C5B] text-white text-xs font-bold rounded-lg hover:bg-[#0B6449]"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>التوجيه للوجهة</span>
                </a>
                {onUpdateOrderLocation && (
                  <button
                    type="button"
                    disabled={busyId === `gps-${trip.id}`}
                    onClick={() => handleSingleGpsPush(trip)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    <LocateFixed className="w-3.5 h-3.5 text-[#6EE7B7]" />
                    <span>تحديث GPS</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onInspectTracking(trip.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <span>خريطة التتبع والدردشة</span>
                </button>
              </div>
            </div>
          );
        })()}

        {myDeliveries.length === 0 ? (
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-8 text-center text-sm text-[#4B5563]">
            لم تقبل أي طلبات بعد. اختر طلباً من القائمة أعلاه للبدء.
          </div>
        ) : (
          <div className="space-y-4">
            {myDeliveries.map((order) => {
              const due = computeDriverSettlementDue({
                paymentMethod: order.paymentMethod,
                financials: order.financials,
              });
              return (
                <div
                  key={order.id}
                  className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B5563] font-mono-num">
                        <span>
                          {order.trackingCode} ·{' '}
                          {ORDER_STATUS_LABELS[order.status]} ·{' '}
                          {WALLET_LABELS[order.paymentMethod] || order.paymentMethod}
                        </span>
                        <span className="px-2 py-0.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded text-[11px] font-semibold text-[#121619]">
                          {ESCROW_STAGE_LABELS[resolveOrderEscrowStage(order)]}
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-[#121619] mt-0.5">
                        {order.storeName} ← {order.customerName} (
                        <span className="font-mono-num">{order.customerPhone}</span>)
                      </h3>
                      <p className="text-xs text-[#4B5563] mt-1">
                        {order.dropoffGovernorate} - {order.dropoffDistrict}:{' '}
                        {order.dropoffAddress}
                      </p>
                      {order.disputeStatus === 'open' && (
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {DISPUTE_STATUS_LABELS.open} — تحرير الضمان موقوف مؤقتاً للمراجعة
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExportSpec(buildPlatformOrderPdfSpec(order, 'driver'))
                        }
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0E7C5B] rounded-lg hover:bg-[#0E7C5B]/15 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>بيان التوصيل PDF / واتساب</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedEscrowOrderId((prev) =>
                            prev === order.id ? null : order.id
                          )
                        }
                        className="px-3 py-2 text-xs font-semibold border border-[#0E7C5B]/40 text-[#0E7C5B] rounded-lg hover:bg-[#0E7C5B]/5 cursor-pointer"
                      >
                        {expandedEscrowOrderId === order.id
                          ? 'إخفاء الضمان الرباعي'
                          : 'دورة الضمان الرباعي'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onInspectTracking(order.id)}
                        className="px-3 py-2 text-xs font-semibold border border-[#D1CEC5] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                      >
                        خريطة التتبع والدردشة
                      </button>

                      {order.status !== 'delivered' &&
                        order.status !== 'cancelled' && (
                          <a
                            href={`https://www.google.com/maps/dir/?api=1&destination=${order.coordinates.dropoffLat},${order.coordinates.dropoffLng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-[#121619] text-white rounded-lg hover:bg-[#272D33]"
                          >
                            <Navigation className="w-3.5 h-3.5 text-[#D4A459]" />
                            <span>التوجيه بالخريطة</span>
                          </a>
                        )}

                      {onUpdateOrderLocation &&
                        order.status !== 'delivered' &&
                        order.status !== 'cancelled' && (
                          <button
                            type="button"
                            disabled={busyId === `gps-${order.id}`}
                            onClick={() => handleSingleGpsPush(order)}
                            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-[#F7F6F2] border border-[#0E7C5B]/40 text-[#0E7C5B] rounded-lg hover:bg-[#0E7C5B]/10 cursor-pointer"
                          >
                            <LocateFixed className="w-3.5 h-3.5" />
                            <span>
                              {busyId === `gps-${order.id}`
                                ? 'جاري التحديد...'
                                : 'إرسال موقعي الآن (GPS)'}
                            </span>
                          </button>
                        )}

                      {onUpdateOrderLocation &&
                        order.status !== 'delivered' &&
                        order.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => {
                              if (manualCoordOrderId === order.id) {
                                setManualCoordOrderId(null);
                              } else {
                                setManualCoordOrderId(order.id);
                                setManualLat(
                                  String(
                                    order.coordinates.driverLat ??
                                      order.coordinates.pickupLat
                                  )
                                );
                                setManualLng(
                                  String(
                                    order.coordinates.driverLng ??
                                      order.coordinates.pickupLng
                                  )
                                );
                              }
                            }}
                            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border border-[#D1CEC5] text-[#4B5563] rounded-lg hover:text-[#121619] cursor-pointer"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                            <span>تحديث إحداثي</span>
                          </button>
                        )}

                      {order.status === 'driver_assigned' && (
                        <div className="flex flex-wrap items-center gap-2">
                          {onConfirmPickup && (
                            <>
                              <label
                                htmlFor={`pickup-pin-${order.id}`}
                                className="sr-only"
                              >
                                رمز استلام التاجر للطلب {order.trackingCode}
                              </label>
                              <input
                                id={`pickup-pin-${order.id}`}
                                data-testid={`pickup-pin-input-${order.id}`}
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                value={pickupPinByOrder[order.id] || ''}
                                onChange={(e) =>
                                  setPickupPinByOrder((prev) => ({
                                    ...prev,
                                    [order.id]: e.target.value,
                                  }))
                                }
                                placeholder="رمز التاجر (4 أرقام)"
                                className="w-36 px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                              />
                              <button
                                type="button"
                                data-testid={`scan-pickup-qr-${order.id}`}
                                onClick={() =>
                                  setPinScanTarget({
                                    orderId: order.id,
                                    kind: 'pickup',
                                    trackingCode: order.trackingCode,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-lg hover:bg-[#ECFDF5] cursor-pointer"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                <span>مسح QR</span>
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            data-testid={`confirm-pickup-btn-${order.id}`}
                            disabled={busyId === order.id}
                            onClick={() => handleConfirmPickupWithPin(order)}
                            className="px-4 py-2 text-xs font-semibold bg-[#121619] text-white rounded-lg hover:bg-[#272D33] cursor-pointer"
                          >
                            {onConfirmPickup
                              ? 'تأكيد استلام العهدة من المتجر (OTP)'
                              : 'تأكيد الاستلام من المتجر'}
                          </button>
                        </div>
                      )}
                      {order.status === 'picked_up' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleProgress(order.id, 'in_transit')}
                          className="px-4 py-2 text-xs font-semibold bg-[#121619] text-white rounded-lg hover:bg-[#272D33] cursor-pointer"
                        >
                          بدء التوصيل (في الطريق)
                        </button>
                      )}
                      {order.status === 'in_transit' && (
                        <div className="space-y-2.5 w-full sm:w-auto">
                          <div className="flex flex-wrap items-center gap-2">
                            <label
                              htmlFor={`delivery-pin-${order.id}`}
                              className="sr-only"
                            >
                              رمز تسليم العميل للطلب {order.trackingCode}
                            </label>
                            <input
                              id={`delivery-pin-${order.id}`}
                              data-testid={`delivery-pin-input-${order.id}`}
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={pinByOrder[order.id] || ''}
                              onChange={(e) =>
                                setPinByOrder((prev) => ({
                                  ...prev,
                                  [order.id]: e.target.value,
                                }))
                              }
                              aria-label={`رمز تسليم العميل للطلب ${order.trackingCode}`}
                              placeholder="رمز التسليم (4 أرقام)"
                              className="w-36 px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                            />
                            <button
                              type="button"
                              data-testid={`scan-delivery-qr-${order.id}`}
                              onClick={() =>
                                setPinScanTarget({
                                  orderId: order.id,
                                  kind: 'delivery',
                                  trackingCode: order.trackingCode,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-lg hover:bg-[#ECFDF5] cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>مسح QR</span>
                            </button>
                            <button
                              type="button"
                              data-testid={`confirm-delivery-btn-${order.id}`}
                              disabled={busyId === order.id}
                              onClick={() =>
                                handleProgress(order.id, 'delivered')
                              }
                              className="px-4 py-2 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] cursor-pointer"
                            >
                              تأكيد التسليم للعميل
                            </button>
                            {typeof navigator !== 'undefined' && !navigator.onLine && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-amber-800">
                                <WifiOff className="w-3.5 h-3.5" />
                                حفظ محلي تلقائي
                              </span>
                            )}
                          </div>

                          {/* Doorstep Hybrid QR & COD Rejection Controls */}
                          {order.paymentMethod === 'cod' &&
                            !order.paidFromWallet && (
                              <div
                                data-testid={`doorstep-qr-panel-${order.id}`}
                                className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-2.5 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold text-[#121619] inline-flex items-center gap-1.5">
                                    <QrCode className="w-4 h-4 text-[#0E7C5B]" />
                                    <span>الدفع الرقمي عند الباب (Hybrid QR) — يعفي من العهدة النقدية</span>
                                  </span>
                                  {onRejectCodOrder && (
                                    confirmRejectOrderId === order.id ? (
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          disabled={busyId === order.id}
                                          onClick={() => handleRejectCod(order.id)}
                                          className="px-2.5 py-1 bg-red-700 text-white rounded text-[11px] font-semibold cursor-pointer"
                                        >
                                          تأكيد رفض العميل
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmRejectOrderId(null)}
                                          className="px-2 py-1 border border-[#D1CEC5] bg-white rounded text-[11px] cursor-pointer"
                                        >
                                          إلغاء
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmRejectOrderId(order.id)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-red-700 border border-red-200 bg-white rounded hover:bg-red-50 cursor-pointer"
                                      >
                                        <XCircle className="w-3.5 h-3.5" />
                                        <span>رفض الاستلام (COD)</span>
                                      </button>
                                    )
                                  )}
                                </div>

                                {onRequestDoorstepQr && (
                                  <div className="flex flex-wrap items-center gap-2">
                                    <select
                                      value={doorstepProviderByOrder[order.id] || 'jawali'}
                                      onChange={(e) =>
                                        setDoorstepProviderByOrder((prev) => ({
                                          ...prev,
                                          [order.id]: e.target.value as WalletProvider,
                                        }))
                                      }
                                      className="px-2.5 py-1.5 bg-white border border-[#D1CEC5] rounded-lg text-xs"
                                    >
                                      {DOORSTEP_QR_WALLETS.map((w) => (
                                        <option key={w.code} value={w.code}>
                                          {w.label}
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      disabled={busyId === order.id}
                                      onClick={() => handleGenerateDoorstepQr(order.id)}
                                      className="px-3 py-1.5 bg-[#121619] text-white rounded-lg text-xs font-semibold hover:bg-[#272D33] cursor-pointer"
                                    >
                                      توليد رمز QR للدفع عند الباب
                                    </button>
                                  </div>
                                )}

                                {doorstepQrByOrder[order.id] && (
                                  <div className="p-3 bg-white border border-[#0E7C5B]/30 rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                    <div className="flex items-center gap-3">
                                      <div className="p-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg shrink-0">
                                        <QrCode className="w-12 h-12 text-[#121619]" />
                                      </div>
                                      <div className="space-y-0.5 text-[11px]">
                                        <div className="font-bold text-[#121619]">
                                          {doorstepQrByOrder[order.id].providerNameAr} ·{' '}
                                          <span className="font-mono-num text-[#0E7C5B]">
                                            {formatYER(doorstepQrByOrder[order.id].amountYer)}
                                          </span>
                                        </div>
                                        <div className="font-mono-num text-[#4B5563]">
                                          حساب التاجر: {doorstepQrByOrder[order.id].merchantAccount}
                                        </div>
                                        <div className="font-mono-num text-[#4B5563]">
                                          المرجع: {doorstepQrByOrder[order.id].paymentReference}
                                        </div>
                                      </div>
                                    </div>
                                    {onConfirmDoorstepWebhook && (
                                      <button
                                        type="button"
                                        disabled={busyId === order.id}
                                        onClick={() => handleCompleteDoorstepQr(order.id)}
                                        className="px-3 py-2 bg-[#0E7C5B] text-white rounded-lg text-xs font-semibold hover:bg-[#0B6449] whitespace-nowrap cursor-pointer"
                                      >
                                        تأكيد السداد الرقمي الفوري
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                        </div>
                      )}
                    </div>
                  </div>

                  {expandedEscrowOrderId === order.id && (
                    <FourPartyEscrowCard
                      order={order}
                      viewerRole="driver"
                      compact
                    />
                  )}

                  {isValidGeoCoordinate(
                    order.coordinates.driverLat,
                    order.coordinates.driverLng
                  ) && (
                    <div className="text-[11px] font-mono-num text-[#0E7C5B] bg-[#0E7C5B]/5 border border-[#0E7C5B]/20 px-3 py-1.5 rounded-lg">
                      آخر موقع مرسل للعميل: {order.coordinates.driverLat!.toFixed(5)},{' '}
                      {order.coordinates.driverLng!.toFixed(5)}
                      {order.coordinates.locationUpdatedAt
                        ? ` · الساعة ${new Date(
                            order.coordinates.locationUpdatedAt
                          ).toLocaleTimeString('en-GB', {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}`
                        : ''}
                    </div>
                  )}

                  {manualCoordOrderId === order.id && (
                    <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl flex flex-wrap items-end gap-2.5 text-xs">
                      <div>
                        <label
                          htmlFor={`mlat-${order.id}`}
                          className="block font-semibold mb-1"
                        >
                          خط العرض (Lat)
                        </label>
                        <input
                          id={`mlat-${order.id}`}
                          type="number"
                          step="any"
                          value={manualLat}
                          onChange={(e) => setManualLat(e.target.value)}
                          className="w-32 px-2.5 py-1.5 bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`mlng-${order.id}`}
                          className="block font-semibold mb-1"
                        >
                          خط الطول (Lng)
                        </label>
                        <input
                          id={`mlng-${order.id}`}
                          type="number"
                          step="any"
                          value={manualLng}
                          onChange={(e) => setManualLng(e.target.value)}
                          className="w-32 px-2.5 py-1.5 bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={busyId === `gps-${order.id}`}
                        onClick={() => handleManualCoordsSubmit(order.id)}
                        className="px-3.5 py-2 bg-[#0E7C5B] text-white font-semibold rounded-lg cursor-pointer"
                      >
                        تثبيت وإرسال الموقع
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 pt-3.5 border-t border-[#E2DFD7] text-xs">
                    <div>
                      <div className="text-[#4B5563]">ثمن الطلب</div>
                      <div className="font-mono-num font-bold text-sm text-[#121619] mt-0.5">
                        {formatYER(order.financials.orderSubtotal)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#4B5563]">رسوم التوصيل</div>
                      <div className="font-mono-num font-bold text-sm text-[#121619] mt-0.5">
                        {formatYER(order.financials.deliveryFee)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#4B5563]">
                        عمولة التطبيق ({order.financials.platformCommissionRate}% +{' '}
                        {order.financials.deliveryCommissionRate}%)
                      </div>
                      <div className="font-mono-num font-bold text-sm text-[#B4741E] mt-0.5">
                        {formatYER(order.financials.totalPlatformRevenue)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#4B5563]">صافي مستحق التاجر</div>
                      <div className="font-mono-num font-bold text-sm text-[#121619] mt-0.5">
                        {formatYER(order.financials.merchantNetPayout)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#4B5563]">صافي ربحك كسائق</div>
                      <div className="font-mono-num font-bold text-sm text-[#0E7C5B] mt-0.5">
                        {formatYER(order.financials.driverNetEarnings)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    {order.settlementStatus === 'verified' ? (
                      <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0E7C5B]">
                        <CheckCircle2 className="w-4 h-4" />
                        تمت تسوية الدفع للجميع وتوزيع مستحقات التاجر والموقع في الدفتر المالي.
                      </div>
                    ) : order.settlementStatus === 'driver_remitted' ? (
                      <div className="w-full p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 font-semibold flex items-center gap-2">
                        <Wallet className="w-4 h-4 text-[#B4741E] shrink-0" />
                        <span>
                          تم خصم{' '}
                          <span className="font-mono-num">
                            {formatYER(
                              due.transferToMerchant + due.transferToPlatform
                            )}
                          </span>{' '}
                          من حسابك في الموقع — ظاهر الآن لدى الموقع لتسوية الدفع للجميع (للتاجر:{' '}
                          {formatYER(due.transferToMerchant)} + عمولة الموقع:{' '}
                          {formatYER(due.transferToPlatform)}).
                        </span>
                      </div>
                    ) : (
                      <>
                        <div className="text-xs text-[#4B5563] space-y-1">
                          <div>
                            {order.paymentMethod === 'cod'
                              ? `تحصيل نقدي: تحتفظ بـ ${formatYER(due.driverKeeps)}، وسيُخصم ${formatYER(due.transferToMerchant + due.transferToPlatform)} من رصيدك في الموقع (${formatYER(due.transferToMerchant)} للتاجر + ${formatYER(due.transferToPlatform)} عمولة الموقع) لتسوية الدفع للجميع.`
                              : `مدفوع مسبقاً في الضمان: أتمم التوصيل لتحرير ${formatYER(order.financials.driverNetEarnings)} لمحفظتك وتحويل العمولة تلقائياً.`}
                          </div>
                          {order.paymentMethod === 'cod' &&
                            activeDriver &&
                            activeDriver.walletBalance <
                              due.transferToMerchant + due.transferToPlatform && (
                              <div className="text-red-700 font-semibold">
                                رصيدك في الموقع ({formatYER(activeDriver.walletBalance)}) غير كافٍ للتحويل — عزز رصيدك أولاً.
                              </div>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                          <label htmlFor={`ref-${order.id}`} className="sr-only">
                            رقم مرجع الحوالة
                          </label>
                          <input
                            id={`ref-${order.id}`}
                            type="text"
                            value={transferRefByOrder[order.id] || ''}
                            onChange={(e) =>
                              setTransferRefByOrder((prev) => ({
                                ...prev,
                                [order.id]: e.target.value,
                              }))
                            }
                            placeholder="مرجع الحوالة (اختياري لخصم رصيد الموقع)"
                            className="px-3 py-1.5 text-xs bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                          />
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handleSettle(order.id)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#121619] text-white text-xs font-semibold rounded-lg hover:bg-[#272D33] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            <span>تحويل وتسوية العمولة</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}

      <DriverDrivingModeOverlay
        isOpen={drivingModeOpen}
        onClose={() => setDrivingModeOpen(false)}
        activeDriver={activeDriver}
        activeDeliveries={activeTrackingDeliveries}
        availablePool={availablePool}
        openDirectRequests={openDirectRequests}
        notifications={notifications}
        voiceAlertsEnabled={voiceAlertsEnabled}
        voiceReadoutRate={voiceReadoutRate}
        gpsBroadcasting={gpsBroadcasting}
        lastDriverGps={lastDriverGps}
        gpsError={gpsError}
        busyId={busyId}
        pickupPinByOrder={pickupPinByOrder}
        pinByOrder={pinByOrder}
        onChangePickupPin={(orderId, value) =>
          setPickupPinByOrder((prev) => ({ ...prev, [orderId]: value }))
        }
        onChangeDeliveryPin={(orderId, value) =>
          setPinByOrder((prev) => ({ ...prev, [orderId]: value }))
        }
        onScanPinQr={(target) => setPinScanTarget(target)}
        onConfirmPickup={handleConfirmPickupWithPin}
        onProgressOrder={handleProgress}
        onAcceptOrder={handleAccept}
        onAcceptDirectTransport={onAcceptDirectTransport ? handleAcceptDirect : undefined}
        onToggleOnline={onToggleOnline}
        onToggleGpsBroadcast={toggleLiveGpsBroadcast}
        onSingleGpsPush={handleSingleGpsPush}
        onInspectTracking={onInspectTracking}
        onToggleVoiceAlerts={onToggleVoiceAlerts}
        onMarkNotificationRead={onMarkNotificationRead}
        onMarkAllNotificationsRead={onMarkAllNotificationsRead}
        onOpenNotificationsCenter={onOpenNotificationsCenter}
        nearbyOrderMatches={nearbyOrderMatches}
        nearbyDirectMatches={nearbyDirectMatches}
        nearbyRadiusKm={nearbyRadiusKm}
        onChangeNearbyRadius={setNearbyRadiusKm}
        gpsChecking={gpsChecking}
        onCheckDriverLocation={() => checkDriverLocationAndNearby(false)}
        liveClockMs={liveClockMs}
      />

      <BarcodeCameraModal
        isOpen={Boolean(pinScanTarget)}
        mode="pin"
        modalTitle={
          pinScanTarget?.kind === 'pickup'
            ? `مسح رمز استلام المتجر (${pinScanTarget?.trackingCode || ''})`
            : `مسح رمز تسليم العميل (${pinScanTarget?.trackingCode || ''})`
        }
        modalSubtitle="وجّه الكاميرا نحو رمز QR الظاهر لدى المتجر أو العميل، أو أدخل الرمز / السلسلة يدوياً."
        onClose={() => setPinScanTarget(null)}
        onBarcodeDetected={(rawCode) => {
          if (!pinScanTarget) return;
          const parsedPin = parsePinQrPayload(rawCode, pinScanTarget.kind);
          if (!parsedPin) {
            setErrorMsg(
              'الرمز المقروء لا يطابق رمز التحقق المطلوب لهذه الخطوة.'
            );
            return;
          }
          if (pinScanTarget.kind === 'pickup') {
            setPickupPinByOrder((prev) => ({
              ...prev,
              [pinScanTarget.orderId]: parsedPin,
            }));
          } else {
            setPinByOrder((prev) => ({
              ...prev,
              [pinScanTarget.orderId]: parsedPin,
            }));
          }
          setErrorMsg('');
        }}
      />

      <DocumentExportModal
        spec={exportSpec}
        onClose={() => setExportSpec(null)}
      />
    </div>
  );
};
