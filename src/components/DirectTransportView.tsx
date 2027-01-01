import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpDown,
  Banknote,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  LocateFixed,
  MapPin,
  Package,
  Phone,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Portal3DVisual, type Portal3DAssetKey } from './common/Portal3DVisual';
import type {
  CommissionConfig,
  DirectTransportRequest,
  PlatformUser,
  RealEstateAd,
  SupportedCurrencyCode,
  TransportDriverBid,
  TransportPricingMode,
  TransportVehicleType,
  WalletProvider,
  YemenGovernorate,
} from '../types/platform';
import { notifySystem } from '../utils/systemNotifications';
import {
  DIRECT_TRANSPORT_STATUS_LABELS,
  TRANSPORT_SCOPE_LABELS,
  TRANSPORT_VEHICLE_DETAILS,
  TRANSPORT_VEHICLE_LABELS,
  calculateDirectTransportEstimate,
  type HarajShippingDraft,
} from '../utils/transportHarajEngine';
import { WALLET_LABELS, formatYER } from '../utils/commissionEngine';
import { getActivePaymentMethods } from '../utils/paymentMethodsEngine';
import { mergeSiteContent } from '../utils/siteContentEngine';
import {
  TRANSPORT_CLASSES,
  buildDefaultTransportTitle,
  countOpenRequestsByFilter,
  getVehicle3DAssetKey,
  resolveClassFromVehicle,
  sortTransportBidsBestFirst,
  swapTransportRouteFields,
  validateTransportFormClient,
  type TransportClassId,
} from '../utils/transportFlowHelpers';
import type { AppSection } from './TopNavbar';

interface DirectTransportViewProps {
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  currentUser: PlatformUser | null;
  requests: DirectTransportRequest[];
  bids: TransportDriverBid[];
  harajShippingDraft?: HarajShippingDraft | null;
  onClearHarajDraft?: () => void;
  realEstateTransportDraft?: RealEstateAd | null;
  onClearRealEstateDraft?: () => void;
  onOpenAuth: () => void;
  onInspectOrder: (orderId: string) => void;
  onCreateRequest: (payload: {
    recipientName: string;
    recipientPhone: string;
    pickupGovernorate: string;
    pickupDistrict: string;
    pickupAddress: string;
    pickupLat?: number;
    pickupLng?: number;
    dropoffGovernorate: string;
    dropoffDistrict: string;
    dropoffAddress: string;
    dropoffLat?: number;
    dropoffLng?: number;
    vehicleType: TransportVehicleType;
    transportType?: 'cargo' | 'passenger';
    passengerCount?: number;
    cargoTitle: string;
    cargoDescription: string;
    estimatedWeightKg?: number;
    fragile?: boolean;
    pricingMode: TransportPricingMode;
    customerBudget: number;
    paymentMethod: WalletProvider;
    paymentReference?: string;
    payFromWallet?: boolean;
    linkedHarajId?: string;
  }) => Promise<DirectTransportRequest>;
  onAcceptBid: (requestId: string, bidId: string) => Promise<void>;
  onCancelRequest: (requestId: string) => Promise<void>;
  onNavigateSection?: (section: AppSection) => void;
  activeCurrency?: SupportedCurrencyCode;
  onChangeCurrency?: (currency: SupportedCurrencyCode) => void;
}

const CLASS_3D_ASSET: Record<TransportClassId, Portal3DAssetKey> = {
  passenger: 'vehicleSuv',
  delivery: 'vehicleVan',
  heavy: 'vehiclePickup',
  express: 'vehicleMotorcycle',
};

const SHORT_VEHICLE_LABELS: Record<TransportVehicleType, string> = {
  motorcycle: 'دباب سريع',
  sedan: 'سيدان شخصية',
  taxi: 'تكسي أجرة',
  suv: 'جيب عائلي 4×4',
  van: 'فان / ميني باص',
  bus: 'باص جماعي',
  luxury: 'سيارة VIP',
  pickup: 'بيك أب / شاص',
  truck: 'شاحنة / دينا',
};

const PASSENGER_COUNTS = [
  { cnt: 1, label: '1', vehicle: 'sedan' as TransportVehicleType },
  { cnt: 2, label: '2', vehicle: 'sedan' as TransportVehicleType },
  { cnt: 4, label: '4', vehicle: 'taxi' as TransportVehicleType },
  { cnt: 6, label: '6', vehicle: 'suv' as TransportVehicleType },
  { cnt: 12, label: '12+', vehicle: 'van' as TransportVehicleType },
  { cnt: 25, label: '25+', vehicle: 'bus' as TransportVehicleType },
];

export const DirectTransportView: React.FC<DirectTransportViewProps> = ({
  governorates,
  config,
  currentUser,
  requests,
  bids,
  harajShippingDraft,
  onClearHarajDraft,
  realEstateTransportDraft,
  onClearRealEstateDraft,
  onOpenAuth,
  onInspectOrder,
  onCreateRequest,
  onAcceptBid,
  onCancelRequest,
  onNavigateSection,
}) => {
  const siteContent = useMemo(
    () => mergeSiteContent(config.siteContent),
    [config.siteContent]
  );

  const activeGovs = useMemo(
    () => governorates.filter((g) => g.active),
    [governorates]
  );

  const defaultGov =
    currentUser?.governorate || activeGovs[0]?.name || 'أمانة العاصمة';
  const defaultDist =
    currentUser?.district ||
    activeGovs.find((g) => g.name === defaultGov)?.districts[0] ||
    'السبعين';

  // Top-level calm view toggle: Book vs My Trips
  const [viewMode, setViewMode] = useState<'book' | 'trips'>('book');

  // Primary booking state
  const [selectedClassId, setSelectedClassId] =
    useState<TransportClassId>('passenger');
  const [vehicleType, setVehicleType] = useState<TransportVehicleType>('sedan');
  const [passengerCount, setPassengerCount] = useState<number>(1);
  const [isSelfPassenger, setIsSelfPassenger] = useState(true);

  const selectedClass = useMemo(
    () =>
      TRANSPORT_CLASSES.find((c) => c.id === selectedClassId) ||
      TRANSPORT_CLASSES[0],
    [selectedClassId]
  );
  const transportType = selectedClass.transportType;

  // Route fields
  const [pickupGovernorate, setPickupGovernorate] = useState(defaultGov);
  const [pickupDistrict, setPickupDistrict] = useState(defaultDist);
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupCoords, setPickupCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  const [dropoffGovernorate, setDropoffGovernorate] = useState(defaultGov);
  const [dropoffDistrict, setDropoffDistrict] = useState(defaultDist);
  const [dropoffAddress, setDropoffAddress] = useState(
    currentUser?.savedAddress || ''
  );
  const [dropoffCoords, setDropoffCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  // Progressive disclosure — hidden until user taps or cargo/transfer needs it
  const [showMoreOptions, setShowMoreOptions] = useState(false);

  // Details
  const [recipientName, setRecipientName] = useState(currentUser?.name || '');
  const [recipientPhone, setRecipientPhone] = useState(currentUser?.phone || '');
  const [cargoTitle, setCargoTitle] = useState('');
  const [cargoDescription, setCargoDescription] = useState('');
  const [estimatedWeightKg, setEstimatedWeightKg] = useState('');
  const [fragile, setFragile] = useState(false);

  // Sync user defaults once signed in
  useEffect(() => {
    if (!currentUser) return;
    setRecipientName((prev) => prev || currentUser.name || '');
    setRecipientPhone((prev) => prev || currentUser.phone || '');
    setDropoffAddress((prev) => prev || currentUser.savedAddress || '');
  }, [currentUser]);

  // Pricing & Payment
  const activePaymentMethods = useMemo(
    () => getActivePaymentMethods(config.paymentMethods, config),
    [config]
  );
  const [pricingMode, setPricingMode] = useState<TransportPricingMode>('instant');
  const [customBudget, setCustomBudget] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<WalletProvider>('cod');
  const [payFromWallet, setPayFromWallet] = useState(false);
  const [paymentReference, setPaymentReference] = useState('');

  useEffect(() => {
    if (
      activePaymentMethods.length > 0 &&
      !activePaymentMethods.some((m) => m.code === paymentMethod)
    ) {
      setPaymentMethod(activePaymentMethods[0].code as WalletProvider);
    }
  }, [activePaymentMethods, paymentMethod]);

  const selectedPm = useMemo(
    () => activePaymentMethods.find((m) => m.code === paymentMethod),
    [activePaymentMethods, paymentMethod]
  );
  const requiresReference = selectedPm?.requiresReference !== false;

  // UI & Async state
  const [gpsLoadingFor, setGpsLoadingFor] = useState<
    'pickup' | 'dropoff' | null
  >(null);
  const [submitting, setSubmitting] = useState(false);
  const [busyBidId, setBusyBidId] = useState<string | null>(null);
  const [busyCancelId, setBusyCancelId] = useState<string | null>(null);
  const [confirmCancelReqId, setConfirmCancelReqId] = useState<string | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [requestFilter, setRequestFilter] = useState<
    'all' | 'open' | 'active' | 'done'
  >('all');
  const [requestSearch, setRequestSearch] = useState('');

  useEffect(() => {
    if (successMsg) notifySystem(successMsg, 'success');
  }, [successMsg]);

  // Auto-apply Haraj draft
  useEffect(() => {
    if (!harajShippingDraft) return;
    setViewMode('book');
    const nextClass = resolveClassFromVehicle(
      harajShippingDraft.vehicleType,
      'cargo'
    );
    setSelectedClassId(nextClass);
    setVehicleType(harajShippingDraft.vehicleType);
    setPickupGovernorate(harajShippingDraft.pickupGovernorate);
    setPickupDistrict(harajShippingDraft.pickupDistrict);
    setPickupAddress(harajShippingDraft.pickupAddress);
    setCargoTitle(harajShippingDraft.cargoTitle);
    setCargoDescription(harajShippingDraft.cargoDescription);
    setPricingMode('bidding');
    setShowMoreOptions(true);
    if (currentUser) {
      setRecipientName(currentUser.name);
      setRecipientPhone(currentUser.phone);
      setDropoffGovernorate(currentUser.governorate);
      setDropoffDistrict(currentUser.district);
    }
    setErrorMsg('');
    setSuccessMsg('تمت تعبئة بيانات شحن الحراج — راجع الوجهة واضغط نشر.');
  }, [harajShippingDraft, currentUser]);

  // Auto-apply Real Estate draft
  useEffect(() => {
    if (!realEstateTransportDraft) return;
    setViewMode('book');
    setSelectedClassId('heavy');
    setVehicleType('pickup');
    setDropoffGovernorate(realEstateTransportDraft.governorate);
    setDropoffDistrict(realEstateTransportDraft.district);
    setDropoffAddress(realEstateTransportDraft.address);
    if (realEstateTransportDraft.lat && realEstateTransportDraft.lng) {
      setDropoffCoords({
        lat: realEstateTransportDraft.lat,
        lng: realEstateTransportDraft.lng,
      });
    }
    setCargoTitle(`نقل عفش لعقار: ${realEstateTransportDraft.title}`);
    setCargoDescription(
      `نقل أثاث أو بضائع إلى العقار (${realEstateTransportDraft.trackingCode})`
    );
    setShowMoreOptions(true);
    if (currentUser) {
      setRecipientName(currentUser.name);
      setRecipientPhone(currentUser.phone);
      setPickupGovernorate(currentUser.governorate);
      setPickupDistrict(currentUser.district);
    }
    setErrorMsg('');
    setSuccessMsg('تمت تعبئة عنوان العقار كوجهة — حدد موقع التحميل وأرسل الطلب.');
    onClearRealEstateDraft?.();
  }, [realEstateTransportDraft, currentUser, onClearRealEstateDraft]);

  const pickupDistricts = useMemo(
    () => activeGovs.find((g) => g.name === pickupGovernorate)?.districts || [],
    [activeGovs, pickupGovernorate]
  );
  const dropoffDistricts = useMemo(
    () => activeGovs.find((g) => g.name === dropoffGovernorate)?.districts || [],
    [activeGovs, dropoffGovernorate]
  );
  const pickupGovObj = useMemo(
    () => activeGovs.find((g) => g.name === pickupGovernorate),
    [activeGovs, pickupGovernorate]
  );

  const estimate = useMemo(
    () =>
      calculateDirectTransportEstimate({
        baseGovernorateFee: pickupGovObj ? pickupGovObj.baseDeliveryFee : 1200,
        pickupGovernorate,
        pickupDistrict,
        dropoffGovernorate,
        dropoffDistrict,
        vehicleType,
        config,
      }),
    [
      pickupGovObj,
      pickupGovernorate,
      pickupDistrict,
      dropoffGovernorate,
      dropoffDistrict,
      vehicleType,
      config,
    ]
  );

  const vehicleEstimates = useMemo(() => {
    const map = {} as Record<TransportVehicleType, number>;
    for (const v of selectedClass.vehicles) {
      map[v] = calculateDirectTransportEstimate({
        baseGovernorateFee: pickupGovObj ? pickupGovObj.baseDeliveryFee : 1200,
        pickupGovernorate,
        pickupDistrict,
        dropoffGovernorate,
        dropoffDistrict,
        vehicleType: v,
        config,
      }).estimatedTariff;
    }
    return map;
  }, [
    selectedClass.vehicles,
    pickupGovObj,
    pickupGovernorate,
    pickupDistrict,
    dropoffGovernorate,
    dropoffDistrict,
    config,
  ]);

  const parsedBudget = Number(customBudget);
  const effectiveBudget =
    Number.isFinite(parsedBudget) && parsedBudget > 0
      ? Math.round(parsedBudget)
      : estimate.estimatedTariff;

  const isWalletInsufficient =
    Boolean(currentUser) &&
    paymentMethod !== 'cod' &&
    payFromWallet &&
    (currentUser?.walletBalance || 0) < effectiveBudget;

  const myAllRequests = useMemo(() => {
    if (!currentUser) return [];
    return [...requests]
      .filter((r) => r.customerId === currentUser.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [requests, currentUser]);

  const requestCounts = useMemo(
    () => countOpenRequestsByFilter(myAllRequests),
    [myAllRequests]
  );

  const latestActiveRequest = useMemo(
    () =>
      myAllRequests.find(
        (r) =>
          r.status === 'open' ||
          r.status === 'driver_assigned' ||
          r.status === 'picked_up' ||
          r.status === 'in_transit'
      ) || null,
    [myAllRequests]
  );

  const latestActivePendingBidsCount = useMemo(() => {
    if (!latestActiveRequest) return 0;
    return bids.filter(
      (b) => b.requestId === latestActiveRequest.id && b.status === 'pending'
    ).length;
  }, [bids, latestActiveRequest]);

  const visibleRequests = useMemo(() => {
    const q = requestSearch.trim().toLowerCase();
    return myAllRequests.filter((r) => {
      if (requestFilter === 'open' && r.status !== 'open') return false;
      if (
        requestFilter === 'active' &&
        r.status !== 'driver_assigned' &&
        r.status !== 'picked_up' &&
        r.status !== 'in_transit'
      ) {
        return false;
      }
      if (
        requestFilter === 'done' &&
        r.status !== 'delivered' &&
        r.status !== 'cancelled'
      ) {
        return false;
      }
      if (!q) return true;
      const hay = `${r.trackingCode} ${r.cargoTitle} ${r.pickupGovernorate} ${r.pickupDistrict} ${r.dropoffGovernorate} ${r.dropoffDistrict} ${TRANSPORT_VEHICLE_LABELS[r.vehicleType]}`.toLowerCase();
      return hay.includes(q);
    });
  }, [myAllRequests, requestFilter, requestSearch]);

  const handleSelectClass = (classId: TransportClassId) => {
    const cls = TRANSPORT_CLASSES.find((c) => c.id === classId);
    if (!cls) return;
    setSelectedClassId(classId);
    if (!cls.vehicles.includes(vehicleType)) {
      setVehicleType(cls.defaultVehicle);
    }
    setErrorMsg('');
  };

  const handleSwapRoute = () => {
    const swapped = swapTransportRouteFields({
      pickupGovernorate,
      pickupDistrict,
      pickupAddress,
      pickupCoords,
      dropoffGovernorate,
      dropoffDistrict,
      dropoffAddress,
      dropoffCoords,
    });
    setPickupGovernorate(swapped.pickupGovernorate);
    setPickupDistrict(swapped.pickupDistrict);
    setPickupAddress(swapped.pickupAddress);
    setPickupCoords(swapped.pickupCoords);
    setDropoffGovernorate(swapped.dropoffGovernorate);
    setDropoffDistrict(swapped.dropoffDistrict);
    setDropoffAddress(swapped.dropoffAddress);
    setDropoffCoords(swapped.dropoffCoords);
  };

  const handleCaptureGps = (target: 'pickup' | 'dropoff') => {
    if (!navigator.geolocation) {
      setErrorMsg('المتصفح لا يدعم تحديد الموقع الجغرافي GPS.');
      return;
    }
    setGpsLoadingFor(target);
    setErrorMsg('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        if (target === 'pickup') setPickupCoords(coords);
        else setDropoffCoords(coords);
        setGpsLoadingFor(null);
      },
      () => {
        setGpsLoadingFor(null);
        setErrorMsg('تعذر التقاط الموقع — تأكد من تفعيل صلاحية GPS.');
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!currentUser) {
      onOpenAuth();
      return;
    }

    const useWallet = paymentMethod !== 'cod' && payFromWallet;
    const effectiveCargoTitle =
      cargoTitle.trim() ||
      buildDefaultTransportTitle(transportType, passengerCount, vehicleType);

    const validation = validateTransportFormClient({
      pickupAddress,
      dropoffAddress,
      transportType,
      isSelfPassenger,
      recipientName: recipientName || currentUser.name,
      recipientPhone: recipientPhone || currentUser.phone,
      cargoTitle: effectiveCargoTitle,
      pricingMode,
      effectiveBudget,
      paymentMethod,
      payFromWallet: useWallet,
      walletBalance: currentUser.walletBalance,
      requiresReference,
      paymentReference,
    });
    if (!validation.ok) {
      setErrorMsg(validation.error);
      if (
        validation.focusField === 'phone' ||
        validation.focusField === 'ref' ||
        validation.focusField === 'budget'
      ) {
        setShowMoreOptions(true);
      }
      return;
    }

    setSubmitting(true);
    try {
      const finalName =
        transportType === 'passenger' && isSelfPassenger
          ? currentUser.name
          : recipientName.trim() || currentUser.name;
      const finalPhone =
        transportType === 'passenger' && isSelfPassenger
          ? currentUser.phone
          : recipientPhone.trim() || currentUser.phone;

      const created = await onCreateRequest({
        recipientName: finalName,
        recipientPhone: finalPhone,
        pickupGovernorate,
        pickupDistrict,
        pickupAddress: pickupAddress.trim(),
        pickupLat: pickupCoords?.lat,
        pickupLng: pickupCoords?.lng,
        dropoffGovernorate,
        dropoffDistrict,
        dropoffAddress: dropoffAddress.trim(),
        dropoffLat: dropoffCoords?.lat,
        dropoffLng: dropoffCoords?.lng,
        vehicleType,
        transportType,
        passengerCount:
          transportType === 'passenger' ? passengerCount : undefined,
        cargoTitle: effectiveCargoTitle,
        cargoDescription: (cargoDescription.trim() || effectiveCargoTitle).slice(
          0,
          600
        ),
        estimatedWeightKg:
          transportType === 'cargo' && estimatedWeightKg
            ? Number(estimatedWeightKg)
            : undefined,
        fragile: transportType === 'cargo' ? fragile : false,
        pricingMode,
        customerBudget: effectiveBudget,
        paymentMethod,
        paymentReference: useWallet ? undefined : validation.validatedRef,
        payFromWallet: useWallet,
        linkedHarajId: harajShippingDraft?.linkedHarajId,
      });

      setCargoTitle('');
      setCargoDescription('');
      setEstimatedWeightKg('');
      setCustomBudget('');
      setPaymentReference('');
      setFragile(false);
      setShowMoreOptions(false);
      onClearHarajDraft?.();
      setSuccessMsg(
        pricingMode === 'instant'
          ? `تم إرسال طلبك (${created.trackingCode}) بسعر ${formatYER(created.customerBudget)}.`
          : `تم نشر طلبك (${created.trackingCode}) لاستقبال عروض الكباتن.`
      );
      setViewMode('trips');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر إرسال طلب النقل المباشر.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activePaymentLabel =
    selectedPm?.nameAr ||
    WALLET_LABELS[paymentMethod] ||
    'الدفع عند الاستلام';

  return (
    <section
      data-testid="transport-studio-v2"
      className="max-w-[1200px] mx-auto px-3 sm:px-6 py-4 sm:py-7 space-y-4"
    >
      {/* Slim Editorial Top Bar — Title + Primary Switch (Book / My Trips) + Driver Link */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold font-display text-[#121619]">
            {siteContent.transportTitle || 'اطلب توصيلاً أو رحلة'}
          </h1>
          <p className="text-xs text-[#4B5563] mt-0.5">
            {TRANSPORT_SCOPE_LABELS[estimate.scope]} · حجز سريع مع تتبع حي وضمان
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="tablist"
            aria-label="أقسام النقل"
            className="inline-flex items-center bg-white border border-[#E2DFD7] rounded-xl p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'book'}
              onClick={() => setViewMode('book')}
              className={`px-3.5 py-1.5 min-h-[36px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                viewMode === 'book'
                  ? 'bg-[#121619] text-white'
                  : 'text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              حجز جديد
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'trips'}
              onClick={() => setViewMode('trips')}
              className={`px-3.5 py-1.5 min-h-[36px] rounded-lg text-xs font-bold transition-colors cursor-pointer font-mono-num ${
                viewMode === 'trips'
                  ? 'bg-[#121619] text-white'
                  : 'text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              طلباتي ({requestCounts.all})
            </button>
          </div>

          {onNavigateSection && (
            <button
              type="button"
              onClick={() => onNavigateSection('driver')}
              className="hidden sm:inline-flex items-center gap-1 px-3 py-2 min-h-[42px] rounded-xl text-xs font-bold text-[#0E7C5B] hover:bg-[#ECFDF5] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>بوابة السائق</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* Live 1-line active trip banner when on booking view */}
      {viewMode === 'book' && latestActiveRequest && (
        <button
          type="button"
          onClick={() => setViewMode('trips')}
          className="w-full text-right bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:border-[#0E7C5B] transition-colors cursor-pointer"
        >
          <span className="font-bold text-[#065F46]">
            رحلة نشطة الآن: {latestActiveRequest.trackingCode} ·{' '}
            <span className="font-normal">
              {DIRECT_TRANSPORT_STATUS_LABELS[latestActiveRequest.status]}
              {latestActivePendingBidsCount > 0 &&
                ` · ${latestActivePendingBidsCount} عروض سائقين بانتظارك`}
            </span>
          </span>
          <span className="text-[#0E7C5B] font-bold inline-flex items-center gap-1">
            عرض الطلب
            <ArrowLeft className="w-3.5 h-3.5" />
          </span>
        </button>
      )}

      {/* Haraj draft notice */}
      {viewMode === 'book' && harajShippingDraft && (
        <div className="bg-[#FDF8EE] border border-[#E6CE9A] rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
          <span className="text-[#121619] font-semibold">
            <Truck className="w-4 h-4 inline-block ml-1.5 text-[#9A6F22]" />
            شحن من الحراج: {harajShippingDraft.cargoTitle}
          </span>
          {onClearHarajDraft && (
            <button
              type="button"
              onClick={onClearHarajDraft}
              className="text-[#4B5563] hover:text-[#121619] inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              إلغاء
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs sm:text-sm flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* ────────────────── VIEW 1: CALM SPLIT BOOKING STUDIO (ABOVE THE FOLD) ────────────────── */}
      {viewMode === 'book' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Primary Booking Sheet — Immediately usable, zero nested boxes */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-white border border-[#E2DFD7] rounded-3xl overflow-hidden"
          >
            {/* Clean underline service tabs with mini vehicle thumbnails */}
            <div
              role="group"
              aria-label="نوع الخدمة"
              className="grid grid-cols-4 border-b border-[#E2DFD7] bg-[#FCFBF8]"
            >
              {TRANSPORT_CLASSES.map((cls) => {
                const isActive = selectedClassId === cls.id;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    data-testid={cls.testId}
                    aria-pressed={isActive}
                    onClick={() => handleSelectClass(cls.id)}
                    className={`py-3 px-1.5 sm:px-3 text-center transition-colors border-b-2 cursor-pointer flex items-center justify-center gap-2 ${
                      isActive
                        ? 'border-[#0E7C5B] text-[#0E7C5B] bg-white'
                        : 'border-transparent text-[#4B5563] hover:text-[#121619] hover:bg-white/60'
                    }`}
                  >
                    <div className="hidden md:block w-8 shrink-0">
                      <Portal3DVisual
                        asset={CLASS_3D_ASSET[cls.id]}
                        alt={cls.titleAr}
                        aspectClassName="aspect-[4/3]"
                        roundedClassName="rounded-lg"
                        imageClassName="scale-100"
                        floatVariant="none"
                        interactiveTilt={false}
                        showFloorGlow={false}
                      />
                    </div>
                    <div className="min-w-0 text-center md:text-right">
                      <div className="text-[11px] sm:text-xs font-bold whitespace-nowrap">
                        {cls.id === 'heavy' ? (
                          <>
                            <span className="sm:hidden">عفش وبضائع</span>
                            <span className="hidden sm:inline">عفش وبضائع</span>
                          </>
                        ) : cls.id === 'passenger' ? (
                          'ركاب'
                        ) : cls.id === 'delivery' ? (
                          'طرود'
                        ) : (
                          'دباب'
                        )}
                      </div>
                      <div className="hidden md:block text-[10px] text-[#6B7280] font-normal truncate max-w-[115px]">
                        {cls.id === 'passenger'
                          ? 'سيدان · تاكسي · باص'
                          : cls.id === 'delivery'
                            ? 'فان · طرود سريعة'
                            : cls.id === 'heavy'
                              ? 'بيك أب · شاحنة'
                              : 'توصيل فوري'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="p-4 sm:p-6 space-y-5">
              {/* Connected Route Block */}
              <div className="relative bg-[#F7F6F2] rounded-2xl p-3.5 sm:p-4 space-y-3 border border-[#E2DFD7]/80">
                {/* Floating Swap Button */}
                <button
                  type="button"
                  onClick={handleSwapRoute}
                  aria-label="عكس المسار"
                  title="عكس المسار"
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white border border-[#E2DFD7] hover:border-[#0E7C5B] flex items-center justify-center text-[#0E7C5B] shadow-xs transition-colors cursor-pointer"
                >
                  <ArrowUpDown className="w-4 h-4" />
                </button>

                {/* Origin Row */}
                <div className="flex items-start gap-3 pl-10">
                  <div className="flex flex-col items-center pt-3 shrink-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#0E7C5B]" />
                    <span className="w-px h-10 bg-[#D1CEC5] mt-1" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        required
                        aria-label="موقع الانطلاق"
                        value={pickupAddress}
                        onChange={(e) => setPickupAddress(e.target.value)}
                        placeholder="من أين نتحرك؟ (الشارع أو المعلم)"
                        className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-[#121619] placeholder:text-[#6B7280] placeholder:font-normal py-1.5 border-b border-[#D1CEC5] focus:border-[#0E7C5B] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleCaptureGps('pickup')}
                        disabled={gpsLoadingFor === 'pickup'}
                        title="تحديد موقعي بـ GPS"
                        className={`shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                          pickupCoords
                            ? 'bg-[#ECFDF5] text-[#0E7C5B]'
                            : 'text-[#4B5563] hover:text-[#0E7C5B] hover:bg-white'
                        }`}
                      >
                        <LocateFixed className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">
                          {gpsLoadingFor === 'pickup'
                            ? '...'
                            : pickupCoords
                              ? 'محدد'
                              : 'GPS'}
                        </span>
                      </button>
                      {pickupCoords && (
                        <button
                          type="button"
                          aria-label="مسح إحداثيات الانطلاق"
                          onClick={() => setPickupCoords(null)}
                          className="text-[#6B7280] hover:text-red-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <select
                        aria-label="محافظة الانطلاق"
                        value={pickupGovernorate}
                        onChange={(e) => {
                          const nextGov = e.target.value;
                          setPickupGovernorate(nextGov);
                          setPickupDistrict(
                            activeGovs.find((g) => g.name === nextGov)
                              ?.districts[0] || ''
                          );
                        }}
                        className="max-w-[140px] px-2 py-1 rounded-lg bg-white/85 border border-[#E2DFD7]/80 hover:border-[#0E7C5B]/50 text-[#121619] font-medium focus:outline-none focus:border-[#0E7C5B] cursor-pointer"
                      >
                        {activeGovs.map((gov) => (
                          <option key={gov.id} value={gov.name}>
                            {gov.name}
                          </option>
                        ))}
                      </select>
                      <span className="text-[#9CA3AF]">/</span>
                      <select
                        aria-label="مديرية الانطلاق"
                        value={pickupDistrict}
                        onChange={(e) => setPickupDistrict(e.target.value)}
                        className="max-w-[140px] px-2 py-1 rounded-lg bg-white/85 border border-[#E2DFD7]/80 hover:border-[#0E7C5B]/50 text-[#4B5563] font-medium focus:outline-none focus:border-[#0E7C5B] cursor-pointer"
                      >
                        {pickupDistricts.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Destination Row */}
                <div className="flex items-start gap-3 pl-10">
                  <div className="flex flex-col items-center pt-3 shrink-0">
                    <MapPin className="w-4 h-4 text-[#D4A459]" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        required
                        aria-label="موقع الوجهة"
                        value={dropoffAddress}
                        onChange={(e) => setDropoffAddress(e.target.value)}
                        placeholder="إلى أين الوجهة؟ (الحي أو المبنى)"
                        className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-[#121619] placeholder:text-[#6B7280] placeholder:font-normal py-1.5 border-b border-[#D1CEC5] focus:border-[#0E7C5B] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleCaptureGps('dropoff')}
                        disabled={gpsLoadingFor === 'dropoff'}
                        title="التقاط إحداثيات الوجهة"
                        className={`shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                          dropoffCoords
                            ? 'bg-[#ECFDF5] text-[#0E7C5B]'
                            : 'text-[#4B5563] hover:text-[#0E7C5B] hover:bg-white'
                        }`}
                      >
                        <LocateFixed className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">
                          {gpsLoadingFor === 'dropoff'
                            ? '...'
                            : dropoffCoords
                              ? 'محدد'
                              : 'GPS'}
                        </span>
                      </button>
                      {dropoffCoords && (
                        <button
                          type="button"
                          aria-label="مسح إحداثيات الوجهة"
                          onClick={() => setDropoffCoords(null)}
                          className="text-[#6B7280] hover:text-red-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <select
                        aria-label="محافظة الوجهة"
                        value={dropoffGovernorate}
                        onChange={(e) => {
                          const nextGov = e.target.value;
                          setDropoffGovernorate(nextGov);
                          setDropoffDistrict(
                            activeGovs.find((g) => g.name === nextGov)
                              ?.districts[0] || ''
                          );
                        }}
                        className="max-w-[140px] px-2 py-1 rounded-lg bg-white/85 border border-[#E2DFD7]/80 hover:border-[#0E7C5B]/50 text-[#121619] font-medium focus:outline-none focus:border-[#0E7C5B] cursor-pointer"
                      >
                        {activeGovs.map((gov) => (
                          <option key={gov.id} value={gov.name}>
                            {gov.name}
                          </option>
                        ))}
                      </select>
                      <span className="text-[#9CA3AF]">/</span>
                      <select
                        aria-label="مديرية الوجهة"
                        value={dropoffDistrict}
                        onChange={(e) => setDropoffDistrict(e.target.value)}
                        className="max-w-[140px] px-2 py-1 rounded-lg bg-white/85 border border-[#E2DFD7]/80 hover:border-[#0E7C5B]/50 text-[#4B5563] font-medium focus:outline-none focus:border-[#0E7C5B] cursor-pointer"
                      >
                        {dropoffDistricts.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2DFD7]/70 text-[11px] text-[#4B5563]">
                  <span className="font-semibold text-[#121619]">
                    نطاق المسار: {TRANSPORT_SCOPE_LABELS[estimate.scope]}
                  </span>
                  {(pickupCoords || dropoffCoords) && (
                    <span className="font-mono-num text-[#0E7C5B]">
                      {pickupCoords ? 'تم تثبيت نقطة الانطلاق GPS' : ''}{' '}
                      {pickupCoords && dropoffCoords ? '· ' : ''}
                      {dropoffCoords ? 'تم تثبيت الوجهة GPS' : ''}
                    </span>
                  )}
                </div>
              </div>

              {/* Essential Cargo Title (only when shipping goods/parcels) */}
              {transportType === 'cargo' && (
                <div>
                  <input
                    type="text"
                    required
                    aria-label="وصف الشحنة"
                    value={cargoTitle}
                    onChange={(e) => setCargoTitle(e.target.value)}
                    placeholder="ماذا تريد شحنه؟ (مثال: طرد مستعجل، ثلاجة، أثاث منزل)"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#F7F6F2] text-sm text-[#121619] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]/30"
                  />
                </div>
              )}

              {/* Expressive Vehicle Fleet Grid (All options visible with dedicated 3D visuals) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-[#121619]">اختر نوع المركبة المناسبة</span>
                    <span className="text-[#6B7280] text-[11px] mr-1.5">
                      ({selectedClass.subtitleAr})
                    </span>
                  </div>
                  {transportType === 'passenger' && (
                    <div className="flex items-center gap-1 text-[11px] text-[#4B5563]">
                      <Users className="w-3.5 h-3.5 text-[#0E7C5B]" />
                      <span>الركاب:</span>
                      {PASSENGER_COUNTS.map((item) => (
                        <button
                          key={item.cnt}
                          type="button"
                          onClick={() => {
                            setPassengerCount(item.cnt);
                            if (selectedClass.vehicles.includes(item.vehicle)) {
                              setVehicleType(item.vehicle);
                            }
                          }}
                          className={`min-w-[26px] h-6 px-1.5 rounded-md font-mono-num font-bold cursor-pointer transition-colors ${
                            passengerCount === item.cnt
                              ? 'bg-[#121619] text-white'
                              : 'hover:bg-[#F7F6F2] text-[#4B5563]'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  data-testid="transport-vehicle-grid"
                  className={`grid gap-2.5 ${
                    selectedClass.vehicles.length === 1
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : selectedClass.vehicles.length === 2
                        ? 'grid-cols-2'
                        : 'grid-cols-2 sm:grid-cols-3'
                  }`}
                >
                  {selectedClass.vehicles.map((vType) => {
                    const isSelected = vehicleType === vType;
                    const priceVal =
                      vehicleEstimates[vType] || estimate.estimatedTariff;
                    return (
                      <button
                        key={vType}
                        type="button"
                        data-testid={`vehicle-card-${vType}`}
                        aria-pressed={isSelected}
                        onClick={() => setVehicleType(vType)}
                        className={`group relative text-right rounded-2xl p-2.5 border transition-all cursor-pointer flex flex-col ${
                          isSelected
                            ? 'bg-[#ECFDF5] border-[#0E7C5B] ring-1 ring-[#0E7C5B]/25'
                            : 'bg-[#FCFBF8] border-[#E2DFD7] hover:border-[#0E7C5B]/55 hover:bg-white'
                        }`}
                      >
                        <div className="relative w-full mb-2">
                          <Portal3DVisual
                            asset={getVehicle3DAssetKey(vType)}
                            alt={TRANSPORT_VEHICLE_LABELS[vType]}
                            aspectClassName="aspect-[4/3]"
                            roundedClassName="rounded-xl"
                            imageClassName="scale-100 group-hover:scale-[1.04] transition-transform duration-300"
                            floatVariant={isSelected ? 'primary' : 'none'}
                            interactiveTilt={false}
                            showFloorGlow={false}
                          />
                          {isSelected && (
                            <span
                              aria-hidden="true"
                              className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-[#0E7C5B] text-white flex items-center justify-center shadow-xs"
                            >
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-[#121619] truncate">
                          {SHORT_VEHICLE_LABELS[vType]}
                        </div>
                        <div className="text-[10px] text-[#6B7280] truncate mt-0.5">
                          {TRANSPORT_VEHICLE_DETAILS[vType].capacityHint}
                        </div>
                        <div className="text-xs font-mono-num tabular-nums font-bold text-[#0E7C5B] mt-1.5 pt-1.5 border-t border-[#E2DFD7]/70 flex items-center justify-between gap-1">
                          <span>{formatYER(priceVal)}</span>
                          <span className="text-[10px] font-sans font-normal text-[#4B5563]">
                            {isSelected ? 'مختارة' : 'تقديري'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Visible Pricing Mode Switcher */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPricingMode('instant')}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    pricingMode === 'instant'
                      ? 'bg-[#121619] text-white border-[#121619]'
                      : 'bg-[#FCFBF8] text-[#121619] border-[#E2DFD7] hover:border-[#0E7C5B]/50'
                  }`}
                >
                  سعر فوري ثابت
                </button>
                <button
                  type="button"
                  onClick={() => setPricingMode('bidding')}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    pricingMode === 'bidding'
                      ? 'bg-[#121619] text-white border-[#121619]'
                      : 'bg-[#FCFBF8] text-[#121619] border-[#E2DFD7] hover:border-[#0E7C5B]/50'
                  }`}
                >
                  استقبال عروض السائقين
                </button>
              </div>

              {/* Quiet Summary Row + Progressive Disclosure Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-b border-[#E2DFD7] py-3 text-xs">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#4B5563]">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#121619]">
                    {paymentMethod === 'cod' ? (
                      <Banknote className="w-3.5 h-3.5 text-[#0E7C5B]" />
                    ) : (
                      <Wallet className="w-3.5 h-3.5 text-[#0E7C5B]" />
                    )}
                    {payFromWallet && paymentMethod !== 'cod'
                      ? 'من المحفظة'
                      : activePaymentLabel}
                  </span>
                  <span className="text-[#D1CEC5]">·</span>
                  <span>
                    {pricingMode === 'instant' ? 'حجز بسعر فوري' : 'مفتوح لعروض الكباتن'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowMoreOptions((v) => !v)}
                  className="inline-flex items-center gap-1 text-[#0E7C5B] font-bold hover:underline cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{showMoreOptions ? 'إخفاء الخيارات' : 'تخصيص الدفع والتفاصيل'}</span>
                  {showMoreOptions ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {/* Progressive Disclosure Drawer (only shown when user opens it or required) */}
              {showMoreOptions && (
                <div className="space-y-3.5 bg-[#FCFBF8] rounded-2xl p-4 border border-[#E2DFD7]/70">

                  {/* Budget & Payment */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-[#4B5563] mb-1">
                        <span>
                          {pricingMode === 'instant' ? 'الأجرة (ر.ي)' : 'ميزانية إرشادية (ر.ي)'}
                        </span>
                        {customBudget && (
                          <button
                            type="button"
                            onClick={() => setCustomBudget('')}
                            className="text-[#0E7C5B] font-bold hover:underline cursor-pointer"
                          >
                            التقديري
                          </button>
                        )}
                      </div>
                      <input
                        type="number"
                        min={400}
                        value={customBudget}
                        onChange={(e) => setCustomBudget(e.target.value)}
                        placeholder={`${estimate.estimatedTariff}`}
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm font-mono-num focus:outline-none focus:border-[#0E7C5B]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#4B5563] mb-1">
                        طريقة الدفع
                      </label>
                      <select
                        aria-label="طريقة الدفع"
                        value={paymentMethod}
                        onChange={(e) => {
                          const next = e.target.value as WalletProvider;
                          setPaymentMethod(next);
                          if (next === 'cod') setPayFromWallet(false);
                        }}
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm focus:outline-none focus:border-[#0E7C5B]"
                      >
                        {activePaymentMethods.map((pm) => (
                          <option key={pm.code} value={pm.code}>
                            {pm.nameAr || WALLET_LABELS[pm.code as WalletProvider] || pm.code}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {paymentMethod !== 'cod' && currentUser && (
                    <label
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs cursor-pointer ${
                        isWalletInsufficient
                          ? 'bg-red-50 border-red-200'
                          : 'bg-white border-[#E2DFD7]'
                      }`}
                    >
                      <span className="font-semibold text-[#121619]">
                        خصم من المحفظة ({formatYER(currentUser.walletBalance)})
                        {isWalletInsufficient && (
                          <span className="text-red-700 font-normal"> · غير كافٍ</span>
                        )}
                      </span>
                      <input
                        type="checkbox"
                        checked={payFromWallet}
                        onChange={(e) => setPayFromWallet(e.target.checked)}
                        className="w-4 h-4 accent-[#0E7C5B]"
                      />
                    </label>
                  )}

                  {paymentMethod !== 'cod' && !payFromWallet && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] text-[#4B5563]">
                        حول لحساب الضمان{' '}
                        <strong className="font-mono-num text-[#121619]">
                          {selectedPm?.accountNumber ||
                            (paymentMethod === 'onecash'
                              ? config.platformOneCashAccount || '770338281'
                              : config.platformJaibAccount || '770338281')}
                        </strong>
                      </p>
                      <input
                        type="text"
                        aria-label="رقم مرجع الحوالة"
                        required={requiresReference}
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        placeholder={
                          requiresReference ? 'رقم الحوالة / الإشعار (إلزامي)' : 'رقم الحوالة (اختياري)'
                        }
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-xs font-mono-num focus:outline-none focus:border-[#0E7C5B]"
                      />
                    </div>
                  )}

                  {/* Passenger vs Cargo optional fields */}
                  {transportType === 'passenger' ? (
                    <div className="space-y-2.5 pt-1 border-t border-[#E2DFD7]">
                      <input
                        type="text"
                        value={cargoTitle}
                        onChange={(e) => setCargoTitle(e.target.value)}
                        placeholder="وصف المشوار (اختياري — مثال: توصيل للمطار)"
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-xs focus:outline-none focus:border-[#0E7C5B]"
                      />
                      <label className="flex items-center gap-2 text-xs font-semibold text-[#121619] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSelfPassenger}
                          onChange={(e) => setIsSelfPassenger(e.target.checked)}
                          className="w-4 h-4 accent-[#0E7C5B]"
                        />
                        أنا الراكب بنفسي
                      </label>
                      {!isSelfPassenger && (
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={recipientName}
                            onChange={(e) => setRecipientName(e.target.value)}
                            placeholder="اسم الراكب"
                            className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-xs focus:outline-none focus:border-[#0E7C5B]"
                          />
                          <input
                            type="tel"
                            dir="ltr"
                            value={recipientPhone}
                            onChange={(e) => setRecipientPhone(e.target.value)}
                            placeholder="77xxxxxxx"
                            className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-xs font-mono-num text-right focus:outline-none focus:border-[#0E7C5B]"
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5 pt-1 border-t border-[#E2DFD7]">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={recipientName}
                          onChange={(e) => setRecipientName(e.target.value)}
                          placeholder="اسم المستلم"
                          className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-xs focus:outline-none focus:border-[#0E7C5B]"
                        />
                        <input
                          type="tel"
                          dir="ltr"
                          value={recipientPhone}
                          onChange={(e) => setRecipientPhone(e.target.value)}
                          placeholder="جوال المستلم (77xxxxxxx)"
                          className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-xs font-mono-num text-right focus:outline-none focus:border-[#0E7C5B]"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          min={1}
                          value={estimatedWeightKg}
                          onChange={(e) => setEstimatedWeightKg(e.target.value)}
                          placeholder="الوزن كجم (اختياري)"
                          className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-xs font-mono-num focus:outline-none focus:border-[#0E7C5B]"
                        />
                        <label className="min-h-[40px] px-3 rounded-xl border border-[#E2DFD7] bg-white flex items-center gap-2 text-xs font-semibold text-[#121619] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={fragile}
                            onChange={(e) => setFragile(e.target.checked)}
                            className="w-4 h-4 accent-[#0E7C5B]"
                          />
                          قابل للكسر
                        </label>
                      </div>
                    </div>
                  )}

                  <textarea
                    rows={2}
                    value={cargoDescription}
                    onChange={(e) => setCargoDescription(e.target.value)}
                    placeholder="ملاحظات إضافية للكابتن (اختياري)"
                    className="w-full px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-xs focus:outline-none focus:border-[#0E7C5B]"
                  />
                </div>
              )}

              {/* Primary CTA */}
              <button
                type="submit"
                disabled={submitting || isWalletInsufficient}
                className="w-full min-h-[50px] px-6 py-3 rounded-2xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-sm sm:text-base font-bold transition-colors disabled:opacity-55 cursor-pointer font-mono-num"
              >
                {!currentUser
                  ? `سجل الدخول واحجز · ${formatYER(effectiveBudget)}`
                  : submitting
                    ? 'جاري إرسال الطلب...'
                    : pricingMode === 'instant'
                      ? `احجز الآن · ${formatYER(effectiveBudget)}`
                      : 'انشر واستقبل عروض الكباتن'}
              </button>
            </div>
          </form>

          {/* Calm Dark Obsidian 3D Preview Stage — Single Visual Anchor */}
          <aside className="lg:col-span-5 lg:sticky lg:top-20 bg-[#121619] text-white rounded-3xl p-4 sm:p-5 space-y-4">
            <Portal3DVisual
              asset={getVehicle3DAssetKey(vehicleType) || CLASS_3D_ASSET[selectedClassId]}
              alt={TRANSPORT_VEHICLE_LABELS[vehicleType]}
              aspectClassName="aspect-[4/3]"
              imageClassName="scale-100"
              darkSurface
              eager
              floatVariant="primary"
              showFloorGlow
            />

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#F0D78C]">
                {selectedClass.titleAr} · {TRANSPORT_VEHICLE_DETAILS[vehicleType].capacityHint}
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-bold font-display">
                  {TRANSPORT_VEHICLE_LABELS[vehicleType]}
                </h2>
                <span className="text-xl font-bold font-mono-num tabular-nums text-emerald-300 shrink-0">
                  {formatYER(effectiveBudget)}
                </span>
              </div>
              <p className="text-xs text-[#CBD5E1] leading-relaxed">
                {TRANSPORT_VEHICLE_DETAILS[vehicleType].bestFor}
              </p>
            </div>

            {/* Transparent Fare Breakdown Strip */}
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between text-[#CBD5E1]">
                <span>التعرفة الأساسية للمسار</span>
                <span className="font-mono-num tabular-nums">
                  {formatYER(estimate.baseRouteFee)}
                </span>
              </div>
              {estimate.multiplier !== 1 && (
                <div className="flex items-center justify-between text-[#CBD5E1]">
                  <span>معامل المركبة المختارة</span>
                  <span className="font-mono-num tabular-nums text-[#F0D78C]">
                    ×{estimate.multiplier}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between pt-2 border-t border-white/10 font-bold text-white">
                <span>
                  {pricingMode === 'instant' ? 'الأجرة الفورية المقترحة' : 'الميزانية الإرشادية'}
                </span>
                <span className="font-mono-num tabular-nums text-emerald-300">
                  {formatYER(effectiveBudget)}
                </span>
              </div>
            </div>

            <div className="border-t border-white/10 pt-4 space-y-2.5 text-xs text-[#CBD5E1]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>رمز تحقق عند الاستلام والتسليم مع حماية الضمان</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#F0D78C] shrink-0" />
                <span>
                  {pickupGovernorate} ({pickupDistrict}) ← {dropoffGovernorate} ({dropoffDistrict})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{TRANSPORT_SCOPE_LABELS[estimate.scope]}</span>
              </div>
            </div>

            {onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection('driver')}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold text-white flex items-center justify-between cursor-pointer transition-colors sm:hidden"
              >
                <span>هل أنت كابتن؟ افتح بوابة السائق</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
          </aside>
        </div>
      ) : (
        /* ────────────────── VIEW 2: MY REQUESTS & SORTED DRIVER BIDS ────────────────── */
        <div className="bg-white border border-[#E2DFD7] rounded-3xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DFD7] pb-3.5">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  ['all', `الكل (${requestCounts.all})`],
                  ['open', `مفتوح (${requestCounts.open})`],
                  ['active', `جاري (${requestCounts.active})`],
                  ['done', `مكتمل (${requestCounts.done})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRequestFilter(key)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-xl font-bold cursor-pointer transition-colors font-mono-num ${
                    requestFilter === key
                      ? 'bg-[#0E7C5B] text-white'
                      : 'text-[#4B5563] hover:bg-[#F7F6F2]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {myAllRequests.length > 0 && (
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={requestSearch}
                  onChange={(e) => setRequestSearch(e.target.value)}
                  placeholder="بحث برقم التتبع أو المدينة..."
                  className="w-full min-h-[38px] pr-9 pl-3 py-1.5 rounded-xl bg-[#F7F6F2] text-xs text-[#121619] focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]/30"
                />
              </div>
            )}
          </div>

          {!currentUser ? (
            <div className="text-center py-12 space-y-3">
              <p className="text-sm text-[#4B5563]">
                سجل الدخول لمتابعة طلباتك ومقارنة عروض السائقين.
              </p>
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[42px] px-6 py-2 rounded-xl bg-[#0E7C5B] text-white text-sm font-bold cursor-pointer"
              >
                تسجيل الدخول
              </button>
            </div>
          ) : visibleRequests.length === 0 ? (
            <div className="text-center py-12 space-y-3">
              <p className="text-sm text-[#4B5563]">
                {myAllRequests.length === 0
                  ? 'لا توجد طلبات نقل حتى الآن.'
                  : 'لا توجد طلبات مطابقة للفلتر المحدد.'}
              </p>
              {myAllRequests.length === 0 && (
                <button
                  type="button"
                  onClick={() => setViewMode('book')}
                  className="min-h-[40px] px-5 py-2 rounded-xl bg-[#121619] text-white text-xs font-bold cursor-pointer"
                >
                  إنشاء طلب جديد
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleRequests.map((reqItem) => {
                const reqBids = sortTransportBidsBestFirst(
                  bids.filter(
                    (b) => b.requestId === reqItem.id && b.status === 'pending'
                  )
                );
                const isPassenger = reqItem.transportType === 'passenger';

                return (
                  <article
                    key={reqItem.id}
                    className="bg-[#FCFBF8] border border-[#E2DFD7] rounded-2xl p-4 space-y-3 flex flex-col"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-20 sm:w-24 shrink-0">
                        <Portal3DVisual
                          asset={getVehicle3DAssetKey(reqItem.vehicleType)}
                          alt={TRANSPORT_VEHICLE_LABELS[reqItem.vehicleType]}
                          aspectClassName="aspect-[4/3]"
                          roundedClassName="rounded-xl"
                          imageClassName="scale-100"
                          floatVariant="none"
                          interactiveTilt={false}
                          showFloorGlow={false}
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-[11px] text-[#4B5563] font-mono-num truncate">
                            {reqItem.trackingCode} ·{' '}
                            {isPassenger
                              ? `ركاب (${reqItem.passengerCount || 1})`
                              : 'شحن'}
                            {reqItem.fragile ? ' · قابل للكسر' : ''}
                            {reqItem.estimatedWeightKg
                              ? ` · ${reqItem.estimatedWeightKg} كجم`
                              : ''}
                          </div>
                          <span className="text-[11px] font-bold text-[#0E7C5B] shrink-0">
                            {DIRECT_TRANSPORT_STATUS_LABELS[reqItem.status] || 'قيد المتابعة'}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-[#121619] truncate">
                          {reqItem.cargoTitle}
                        </h3>
                        <div className="text-xs text-[#4B5563] truncate">
                          {reqItem.pickupGovernorate} ({reqItem.pickupDistrict}) ←{' '}
                          {reqItem.dropoffGovernorate} ({reqItem.dropoffDistrict})
                        </div>
                        <div className="flex items-center gap-2 text-xs text-[#121619]">
                          <span>{SHORT_VEHICLE_LABELS[reqItem.vehicleType]}</span>
                          <span className="text-[#D1CEC5]">·</span>
                          <strong className="font-mono-num tabular-nums text-[#0E7C5B]">
                            {formatYER(reqItem.agreedPrice || reqItem.customerBudget)}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {reqItem.status !== 'cancelled' && (
                      <div className="grid grid-cols-4 gap-1.5 pt-1" aria-label="تقدم الطلب">
                        {(['open', 'driver_assigned', 'in_transit', 'delivered'] as const).map(
                          (stepStatus, stepIdx) => {
                            const statusOrder: Record<string, number> = {
                              open: 0,
                              driver_assigned: 1,
                              picked_up: 2,
                              in_transit: 2,
                              delivered: 3,
                            };
                            const currentRank = statusOrder[reqItem.status] ?? 0;
                            const isDoneStep = currentRank >= stepIdx;
                            return (
                              <div key={stepStatus} className="space-y-1">
                                <div
                                  className={`h-1.5 rounded-full transition-colors ${
                                    isDoneStep ? 'bg-[#0E7C5B]' : 'bg-[#E2DFD7]'
                                  }`}
                                />
                                <div
                                  className={`text-[10px] text-center truncate ${
                                    isDoneStep ? 'text-[#0E7C5B] font-bold' : 'text-[#6B7280]'
                                  }`}
                                >
                                  {stepIdx === 0
                                    ? 'مفتوح'
                                    : stepIdx === 1
                                      ? 'تم الاعتماد'
                                      : stepIdx === 2
                                        ? 'في الطريق'
                                        : 'تم التسليم'}
                                </div>
                              </div>
                            );
                          }
                        )}
                      </div>
                    )}

                    {reqItem.driverName && (
                      <div className="bg-white border border-[#E2DFD7] rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <span>
                          الكابتن: <strong>{reqItem.driverName}</strong>
                        </span>
                        {reqItem.driverPhone && (
                          <a
                            href={`tel:${reqItem.driverPhone}`}
                            className="inline-flex items-center gap-1 text-[#0E7C5B] font-bold font-mono-num hover:underline"
                            dir="ltr"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            {reqItem.driverPhone}
                          </a>
                        )}
                      </div>
                    )}

                    {/* Incoming sorted bids */}
                    {reqItem.status === 'open' &&
                      reqItem.pricingMode === 'bidding' && (
                        <div className="space-y-2 pt-2 border-t border-[#E2DFD7]">
                          <div className="text-xs font-bold text-[#121619] flex items-center justify-between">
                            <span>عروض السائقين ({reqBids.length})</span>
                            {reqBids.length === 0 ? (
                              <span className="text-[#6B7280] font-normal inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5" />
                                بانتظار العروض
                              </span>
                            ) : (
                              <span className="text-[11px] font-normal text-[#4B5563]">
                                الأقل سعراً أولاً
                              </span>
                            )}
                          </div>

                          {reqBids.map((bid, idx) => (
                            <div
                              key={bid.id}
                              className={`bg-white border rounded-xl p-3 space-y-2 ${
                                idx === 0
                                  ? 'border-[#0E7C5B]/60'
                                  : 'border-[#E2DFD7]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="text-xs font-bold text-[#121619] flex items-center gap-1.5">
                                    <span>{bid.driverName}</span>
                                    <span className="inline-flex items-center gap-0.5 text-[#D4A459] font-mono-num">
                                      <Star className="w-3 h-3 fill-current" />
                                      {bid.driverRating}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-[#4B5563]">
                                    {bid.vehicleLabel} · الوصول خلال{' '}
                                    <span className="font-mono-num">{bid.etaMinutes}</span> د
                                  </div>
                                </div>
                                <div className="text-sm font-bold font-mono-num tabular-nums text-[#0E7C5B]">
                                  {formatYER(bid.bidAmount)}
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={busyBidId === bid.id}
                                onClick={async () => {
                                  setBusyBidId(bid.id);
                                  setErrorMsg('');
                                  try {
                                    await onAcceptBid(reqItem.id, bid.id);
                                    setSuccessMsg(
                                      `تم اعتماد عرض الكابتن ${bid.driverName}.`
                                    );
                                  } catch (err) {
                                    setErrorMsg(
                                      err instanceof Error
                                        ? err.message
                                        : 'تعذر اعتماد العرض.'
                                    );
                                  } finally {
                                    setBusyBidId(null);
                                  }
                                }}
                                className="w-full min-h-[38px] py-1.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                              >
                                {busyBidId === bid.id
                                  ? 'جاري الاعتماد...'
                                  : 'اعتماد العرض'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                    <div className="flex flex-wrap items-center gap-2 pt-1 mt-auto">
                      {reqItem.linkedOrderId && (
                        <button
                          type="button"
                          onClick={() => onInspectOrder(reqItem.linkedOrderId!)}
                          className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer"
                        >
                          تتبع الرحلة
                        </button>
                      )}
                      {reqItem.status === 'open' &&
                        (confirmCancelReqId === reqItem.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyCancelId === reqItem.id}
                              onClick={async () => {
                                setBusyCancelId(reqItem.id);
                                setErrorMsg('');
                                try {
                                  await onCancelRequest(reqItem.id);
                                  setConfirmCancelReqId(null);
                                  setSuccessMsg(
                                    `تم إلغاء الطلب ${reqItem.trackingCode}.`
                                  );
                                } catch (err) {
                                  setErrorMsg(
                                    err instanceof Error
                                      ? err.message
                                      : 'تعذر إلغاء الطلب.'
                                  );
                                } finally {
                                  setBusyCancelId(null);
                                }
                              }}
                              className="min-h-[40px] px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer disabled:opacity-60"
                            >
                              {busyCancelId === reqItem.id ? '...' : 'تأكيد'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelReqId(null)}
                              className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E2DFD7] bg-white text-xs font-semibold text-[#121619] cursor-pointer"
                            >
                              تراجع
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelReqId(reqItem.id)}
                            className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E2DFD7] bg-white text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            إلغاء
                          </button>
                        ))}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default DirectTransportView;
