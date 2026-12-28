import React, { useEffect, useMemo, useState } from 'react';
import {
  Truck,
  Bike,
  Car,
  Package,
  MapPin,
  LocateFixed,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Navigation,
  X,
  Star,
  AlertCircle,
  Wallet,
  Columns,
  Layers,
  Bus,
  Users,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { ExpressiveMascot } from './common/ExpressiveMascot';
import { CharacterDialogueBanner } from './common/CharacterDialogueBanner';
import type {
  CommissionConfig,
  DirectTransportRequest,
  PlatformUser,
  RealEstateAd,
  TransportDriverBid,
  TransportLayoutModeId,
  TransportPricingMode,
  TransportVehicleType,
  WalletProvider,
  YemenGovernorate,
  SupportedCurrencyCode,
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
import {
  getActivePaymentMethods,
  validateRealTransferReference,
} from '../utils/paymentMethodsEngine';
import { mergeSiteContent, sanitizeSafeMediaUrl } from '../utils/siteContentEngine';
import {
  TRANSPORT_LAYOUT_PRESETS,
  resolveAppShellMode,
  resolveTransportLayoutMode,
} from '../utils/storefrontLayoutEngine';
import { InterfacePromoBanners } from './SiteChromeBanners';
import {
  UnifiedFilterBar,
  type UnifiedCategoryCard,
  type UnifiedFilterChip,
} from './UnifiedFilterBar';
import harajCarImg from '../assets/images/haraj_sedan_car_1795634363287.jpg';
import harajLaptopImg from '../assets/images/haraj_laptop_pro_1795634363580.jpg';
import heroCommerceImg from '../assets/images/hero_yemen_commerce_1794956798825.jpg';
import storeTechCraftImg from '../assets/images/store_tech_craft_1794956799799.jpg';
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

const ALL_VEHICLES: TransportVehicleType[] = [
  'motorcycle',
  'sedan',
  'taxi',
  'suv',
  'van',
  'bus',
  'luxury',
  'pickup',
  'truck',
];

const PASSENGER_VEHICLES: TransportVehicleType[] = [
  'motorcycle',
  'sedan',
  'taxi',
  'suv',
  'van',
  'bus',
  'luxury',
];

const CARGO_VEHICLES: TransportVehicleType[] = [
  'motorcycle',
  'sedan',
  'pickup',
  'truck',
  'van',
];

function VehicleIcon({
  type,
  className = 'w-5 h-5',
}: {
  type: TransportVehicleType;
  className?: string;
}) {
  if (type === 'motorcycle') return <Bike className={className} />;
  if (type === 'sedan' || type === 'taxi') return <Car className={className} />;
  if (type === 'suv') return <Car className={`${className} stroke-[2.5]`} />;
  if (type === 'van' || type === 'bus') return <Bus className={className} />;
  if (type === 'luxury') return <Sparkles className={className} />;
  if (type === 'pickup' || type === 'truck') return <Truck className={className} />;
  return <Package className={className} />;
}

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
  const transportCover = sanitizeSafeMediaUrl(siteContent.transportBannerImage, '');
  const shellMode = resolveAppShellMode(siteContent.appShellMode).id;
  const adminTransportLayout = resolveTransportLayoutMode(
    siteContent.transportLayoutMode
  ).id;
  const allowVisitorLayoutSwitch =
    siteContent.allowVisitorLayoutSwitch !== false;
  const [visitorTransportLayout, setVisitorTransportLayout] =
    useState<TransportLayoutModeId | null>(null);
  useEffect(() => {
    setVisitorTransportLayout(null);
  }, [adminTransportLayout]);
  const activeTransportLayout: TransportLayoutModeId = allowVisitorLayoutSwitch
    ? visitorTransportLayout || adminTransportLayout
    : adminTransportLayout;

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

  const [recipientName, setRecipientName] = useState(currentUser?.name || '');
  const [recipientPhone, setRecipientPhone] = useState(currentUser?.phone || '');
  const [transportType, setTransportType] = useState<'passenger' | 'cargo'>('passenger');
  const [passengerCount, setPassengerCount] = useState<number>(1);
  const [isSelfPassenger, setIsSelfPassenger] = useState(true);
  const [vehicleCategoryFilter, setVehicleCategoryFilter] = useState<'passenger' | 'cargo' | 'all'>('passenger');
  const [vehicleType, setVehicleType] = useState<TransportVehicleType>('sedan');
  const [cargoTitle, setCargoTitle] = useState('');
  const [cargoDescription, setCargoDescription] = useState('');
  const [estimatedWeightKg, setEstimatedWeightKg] = useState('');
  const [fragile, setFragile] = useState(false);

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

  useEffect(() => {
    if (successMsg) notifySystem(successMsg, 'success');
  }, [successMsg]);
  const [requestFilter, setRequestFilter] = useState<
    'all' | 'open' | 'active' | 'done'
  >('all');
  const [transportSearchQuery, setTransportSearchQuery] = useState('');

  useEffect(() => {
    if (harajShippingDraft) {
      setPickupGovernorate(harajShippingDraft.pickupGovernorate);
      setPickupDistrict(harajShippingDraft.pickupDistrict);
      setPickupAddress(harajShippingDraft.pickupAddress);
      setVehicleType(harajShippingDraft.vehicleType);
      setCargoTitle(harajShippingDraft.cargoTitle);
      setCargoDescription(harajShippingDraft.cargoDescription);
      setPricingMode('bidding');
      if (currentUser) {
        setRecipientName(currentUser.name);
        setRecipientPhone(currentUser.phone);
        setDropoffGovernorate(currentUser.governorate);
        setDropoffDistrict(currentUser.district);
      }
      setErrorMsg('');
      setSuccessMsg(
        'تم تعبئة بيانات الشحن من سوق الحراج تلقائياً — حدد وجهة الاستلام ثم أرسل الطلب للسائقين.'
      );
    }
  }, [harajShippingDraft, currentUser]);

  useEffect(() => {
    if (realEstateTransportDraft) {
      setDropoffGovernorate(realEstateTransportDraft.governorate);
      setDropoffDistrict(realEstateTransportDraft.district);
      setDropoffAddress(realEstateTransportDraft.address);
      if (realEstateTransportDraft.lat && realEstateTransportDraft.lng) {
        setDropoffCoords({
          lat: realEstateTransportDraft.lat,
          lng: realEstateTransportDraft.lng,
        });
      }
      setVehicleType('pickup');
      setCargoTitle(`نقل عفش / بضائع لعقار: ${realEstateTransportDraft.title}`);
      setCargoDescription(
        `نقل أثاث أو بضائع إلى العقار (${realEstateTransportDraft.trackingCode}) في ${realEstateTransportDraft.governorate} - ${realEstateTransportDraft.district}`
      );
      if (currentUser) {
        setRecipientName(currentUser.name);
        setRecipientPhone(currentUser.phone);
        setPickupGovernorate(currentUser.governorate);
        setPickupDistrict(currentUser.district);
      }
      setErrorMsg('');
      setSuccessMsg(
        'تم تعبئة عنوان العقار تلقائياً كوجهة توصيل — حدد موقع التحميل وأرسل طلب الدينا أو النقل.'
      );
      if (onClearRealEstateDraft) {
        onClearRealEstateDraft();
      }
    }
  }, [realEstateTransportDraft, currentUser, onClearRealEstateDraft]);

  const pickupDistricts = useMemo(() => {
    const gov = activeGovs.find((g) => g.name === pickupGovernorate);
    return gov?.districts || [];
  }, [activeGovs, pickupGovernorate]);

  const dropoffDistricts = useMemo(() => {
    const gov = activeGovs.find((g) => g.name === dropoffGovernorate);
    return gov?.districts || [];
  }, [activeGovs, dropoffGovernorate]);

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
    ALL_VEHICLES.forEach((v) => {
      map[v] = calculateDirectTransportEstimate({
        baseGovernorateFee: pickupGovObj ? pickupGovObj.baseDeliveryFee : 1200,
        pickupGovernorate,
        pickupDistrict,
        dropoffGovernorate,
        dropoffDistrict,
        vehicleType: v,
        config,
      }).estimatedTariff;
    });
    return map;
  }, [
    pickupGovObj,
    pickupGovernorate,
    pickupDistrict,
    dropoffGovernorate,
    dropoffDistrict,
    config,
  ]);

  const displayedVehicles = useMemo(() => {
    const base =
      vehicleCategoryFilter === 'passenger'
        ? PASSENGER_VEHICLES
        : vehicleCategoryFilter === 'cargo'
          ? CARGO_VEHICLES
          : ALL_VEHICLES;
    const q = transportSearchQuery.trim().toLowerCase();
    if (!q) return base;
    const matched = base.filter((v) => {
      const details = TRANSPORT_VEHICLE_DETAILS[v];
      const hay = `${TRANSPORT_VEHICLE_LABELS[v]} ${details.capacityHint} ${details.bestFor}`.toLowerCase();
      return hay.includes(q);
    });
    return matched.length > 0 ? matched : base;
  }, [vehicleCategoryFilter, transportSearchQuery]);

  const myRequests = useMemo(() => {
    const mine = currentUser
      ? requests.filter((r) => r.customerId === currentUser.id)
      : [];
    const q = transportSearchQuery.trim().toLowerCase();
    const sorted = [...mine].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    const byStatus = sorted.filter((r) => {
      if (requestFilter === 'open') return r.status === 'open';
      if (requestFilter === 'active') {
        return (
          r.status === 'driver_assigned' ||
          r.status === 'picked_up' ||
          r.status === 'in_transit'
        );
      }
      if (requestFilter === 'done') {
        return r.status === 'delivered' || r.status === 'cancelled';
      }
      return true;
    });
    if (!q) return byStatus;
    return byStatus.filter((r) => {
      const hay = `${r.trackingCode} ${r.cargoTitle} ${r.cargoDescription} ${r.pickupGovernorate} ${r.pickupDistrict} ${r.dropoffGovernorate} ${r.dropoffDistrict} ${TRANSPORT_VEHICLE_LABELS[r.vehicleType]}`.toLowerCase();
      return hay.includes(q);
    });
  }, [requests, currentUser, requestFilter, transportSearchQuery]);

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
        setErrorMsg('تعذر التقاط إحداثيات الموقع — تأكد من تفعيل صلاحية الموقع.');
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

    const parsedBudget = Number(customBudget);
    const effectiveBudget =
      Number.isFinite(parsedBudget) && parsedBudget > 0
        ? Math.round(parsedBudget)
        : estimate.estimatedTariff;

    const useWallet = paymentMethod !== 'cod' && payFromWallet;
    let validatedRef: string | undefined;
    if (!useWallet && paymentMethod !== 'cod') {
      const refCheck = validateRealTransferReference(paymentReference);
      if (!refCheck.ok) {
        setErrorMsg(refCheck.error);
        return;
      }
      validatedRef = refCheck.reference;
    }

    setSubmitting(true);
    try {
      const finalPassengerName =
        transportType === 'passenger' && isSelfPassenger && currentUser
          ? currentUser.name
          : recipientName.trim() || currentUser?.name || 'الراكب';
      const finalPassengerPhone =
        transportType === 'passenger' && isSelfPassenger && currentUser
          ? currentUser.phone
          : recipientPhone.trim() || currentUser?.phone || '770000000';
      const defaultTitle =
        transportType === 'passenger'
          ? `مشوار توصيل شخصي (${passengerCount} ${passengerCount > 10 ? 'راكب' : 'ركاب'})`
          : 'طلب نقل وشحن بضائع';

      const created = await onCreateRequest({
        recipientName: finalPassengerName,
        recipientPhone: finalPassengerPhone,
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
        passengerCount: transportType === 'passenger' ? passengerCount : undefined,
        cargoTitle: cargoTitle.trim() || defaultTitle,
        cargoDescription: (cargoDescription || cargoTitle || defaultTitle).trim(),
        estimatedWeightKg:
          transportType === 'cargo' && estimatedWeightKg
            ? Number(estimatedWeightKg)
            : undefined,
        fragile: transportType === 'cargo' ? fragile : false,
        pricingMode,
        customerBudget: effectiveBudget,
        paymentMethod,
        paymentReference: validatedRef,
        payFromWallet: useWallet,
        linkedHarajId: harajShippingDraft?.linkedHarajId,
      });
      setCargoTitle('');
      setCargoDescription('');
      setEstimatedWeightKg('');
      setCustomBudget('');
      setPaymentReference('');
      setFragile(false);
      onClearHarajDraft?.();
      setSuccessMsg(
        pricingMode === 'instant'
          ? `تم نشر طلب النقل الفوري (${created.trackingCode}) بسعر ${formatYER(created.customerBudget)} وهو متاح الآن لقبول السائقين.`
          : `تم نشر طلب الشحن (${created.trackingCode}) لاستقبال عروض السائقين التنافسية.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر إرسال طلب النقل المباشر.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const transportCategoryCards: UnifiedCategoryCard[] = [
    {
      id: 'passenger',
      label: 'سيارات ركاب ومشاوير',
      count: PASSENGER_VEHICLES.length,
      countLabel: 'مركبة',
      image: harajCarImg,
      active: vehicleCategoryFilter === 'passenger',
      testId: 'transport-cat-passenger',
      onClick: () => {
        setVehicleCategoryFilter((prev) =>
          prev === 'passenger' ? 'all' : 'passenger'
        );
        setTransportType('passenger');
      },
    },
    {
      id: 'cargo',
      label: 'بضائع وعفش وشحن',
      count: CARGO_VEHICLES.length,
      countLabel: 'مركبة',
      image: storeTechCraftImg,
      active: vehicleCategoryFilter === 'cargo',
      testId: 'transport-cat-cargo',
      onClick: () => {
        setVehicleCategoryFilter((prev) =>
          prev === 'cargo' ? 'all' : 'cargo'
        );
        setTransportType('cargo');
      },
    },
    {
      id: 'heavy',
      label: 'شاحنات ونقل ثقيل',
      count: 4,
      countLabel: 'مركبة',
      image: heroCommerceImg,
      active: vehicleType === 'truck' || vehicleType === 'pickup',
      testId: 'transport-cat-heavy',
      onClick: () => {
        setVehicleCategoryFilter('cargo');
        setTransportType('cargo');
        setVehicleType('truck');
      },
    },
    {
      id: 'express',
      label: 'دباب وتوصيل طرود',
      count: 2,
      countLabel: 'مركبة',
      image: harajLaptopImg,
      active: vehicleType === 'motorcycle',
      testId: 'transport-cat-express',
      onClick: () => {
        setVehicleCategoryFilter('cargo');
        setTransportType('cargo');
        setVehicleType('motorcycle');
      },
    },
  ];

  const transportActiveFilterChips: UnifiedFilterChip[] = [
    ...(transportSearchQuery.trim()
      ? [
          {
            id: 'search',
            label: `بحث: "${transportSearchQuery.trim()}"`,
            onRemove: () => setTransportSearchQuery(''),
          },
        ]
      : []),
    ...(requestFilter !== 'all'
      ? [
          {
            id: 'req',
            label: `الطلبات: ${
              requestFilter === 'open'
                ? 'مفتوحة للعروض'
                : requestFilter === 'active'
                  ? 'قيد التنفيذ'
                  : 'مكتملة / ملغية'
            }`,
            onRemove: () => setRequestFilter('all'),
          },
        ]
      : []),
    ...(vehicleCategoryFilter !== 'all'
      ? [
          {
            id: 'veh',
            label: `الفئة: ${
              vehicleCategoryFilter === 'passenger'
                ? 'ركاب ومشاوير'
                : 'بضائع وعفش'
            }`,
            onRemove: () => setVehicleCategoryFilter('all'),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Unified Compact Sticky Top Control Bar right at top of window */}
      <UnifiedFilterBar
        testId="transport-unified-filter-bar"
        ariaLabel="شريط البحث والفرز للنقل المباشر"
        shellMode={shellMode}
        colorPalette={config.siteContent?.storefrontColorPalette || 'royal_mocha'}
        searchInputId="transport-search"
        searchValue={transportSearchQuery}
        onSearchChange={setTransportSearchQuery}
        searchPlaceholder="ابحث في المركبات أو كود/تفاصيل طلبات النقل..."
        categoryCards={transportCategoryCards}
        activeFilterChips={transportActiveFilterChips}
        activeFilterCount={
          (transportSearchQuery.trim() ? 1 : 0) +
          (requestFilter !== 'all' ? 1 : 0) +
          (vehicleCategoryFilter !== 'all' ? 1 : 0)
        }
        onResetFilters={() => {
          setTransportSearchQuery('');
          setRequestFilter('all');
          setVehicleCategoryFilter('all');
        }}
        resultCount={currentUser ? myRequests.length : displayedVehicles.length}
        resultLabel={currentUser ? 'طلب' : 'مركبة'}
        primaryControls={
          <select
            aria-label="تصفية طلبات النقل"
            value={requestFilter}
            onChange={(e) =>
              setRequestFilter(
                e.target.value as 'all' | 'open' | 'active' | 'done'
              )
            }
            className="h-9 px-2 sm:px-2.5 text-[11px] sm:text-xs font-semibold rounded-lg bg-[rgba(255,255,255,0.12)] text-white border border-[rgba(253,230,138,0.30)] cursor-pointer"
          >
            <option value="all" className="text-[#121619] bg-white">
              كل الطلبات
            </option>
            <option value="open" className="text-[#121619] bg-white">
              مفتوح للعروض
            </option>
            <option value="active" className="text-[#121619] bg-white">
              قيد التنفيذ
            </option>
            <option value="done" className="text-[#121619] bg-white">
              مكتمل / ملغى
            </option>
          </select>
        }
        quickToggles={[
          {
            id: 'all_veh',
            label: 'كل المركبات',
            active: vehicleCategoryFilter === 'all',
            testId: 'transport-quick-all',
            onClick: () => setVehicleCategoryFilter('all'),
          },
          {
            id: 'passenger',
            label: 'ركاب ومشاوير',
            active: vehicleCategoryFilter === 'passenger',
            testId: 'transport-quick-passenger',
            onClick: () => {
              setVehicleCategoryFilter('passenger');
              setTransportType('passenger');
            },
          },
          {
            id: 'cargo',
            label: 'بضائع وعفش',
            active: vehicleCategoryFilter === 'cargo',
            testId: 'transport-quick-cargo',
            onClick: () => {
              setVehicleCategoryFilter('cargo');
              setTransportType('cargo');
            },
          },
          {
            id: 'instant',
            label: 'تسعير فوري',
            active: pricingMode === 'instant',
            onClick: () => setPricingMode('instant'),
          },
        ]}
        trailingActions={
          <span className="hidden md:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg bg-[#92400E]/30 border border-[#FDE68A]/30 text-amber-200 text-[11px] font-bold whitespace-nowrap">
            <span>التقدير:</span>
            <strong className="font-mono-num tabular-nums text-white">
              {formatYER(estimate.estimatedTariff)}
            </strong>
          </span>
        }
      />

      <section className="max-w-[1320px] mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-6">
      {/* Page Header */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden">
        {transportCover && (
          <div className="h-40 sm:h-52 w-full overflow-hidden border-b border-[#E2DFD7]">
            <img
              src={transportCover}
              alt={siteContent.transportTitle}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        )}
        <div className="px-5 sm:px-6 pt-5">
          <CharacterDialogueBanner section="transport" />
        </div>
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#0E7C5B]">
                {siteContent.transportKicker}
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-[#121619]">
                {siteContent.transportTitle}
              </h1>
              <p className="text-sm text-[#4B5563]">
                {siteContent.transportSubtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm text-[#4B5563] border-t lg:border-t-0 pt-3 lg:pt-0 border-[#E2DFD7]">
            <div>
              <span className="block text-xs text-[#6B7280]">نطاق المسار الحالي</span>
              <span className="font-bold text-[#121619]">
                {TRANSPORT_SCOPE_LABELS[estimate.scope]}
              </span>
            </div>
            <div className="border-r border-[#E2DFD7] pr-4">
              <span className="block text-xs text-[#6B7280]">التسعيرة التقديرية</span>
              <span className="font-bold text-[#0E7C5B] font-mono-num tabular-nums">
                {formatYER(estimate.estimatedTariff)}
              </span>
            </div>

            {allowVisitorLayoutSwitch && (
              <div
                className="inline-flex items-center gap-1 p-1 rounded-xl border border-[#E2DFD7] bg-[#F7F6F2]"
                role="group"
                aria-label="نمط عرض النقل"
              >
                {TRANSPORT_LAYOUT_PRESETS.map((preset) => {
                  const isActive = activeTransportLayout === preset.id;
                  const Icon =
                    preset.id === 'compact_dispatch' ? Layers : Columns;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setVisitorTransportLayout(preset.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#0E7C5B] text-white'
                          : 'text-[#4B5563] hover:text-[#121619]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{preset.shortAr}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <InterfacePromoBanners
        config={config}
        placement="transport"
        onNavigateSection={onNavigateSection}
        compact
      />

      {/* Prefill banner from Haraj */}
      {harajShippingDraft && (
        <div className="bg-[#FDF8EE] border border-[#E6CE9A] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Truck className="w-5 h-5 text-[#9A6F22] shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-bold text-[#121619]">
                شحن سلعة من سوق الحراج: {harajShippingDraft.cargoTitle}
              </p>
              <p className="text-xs text-[#4B5563] mt-0.5">
                نقطة الاستلام من البائع ({harajShippingDraft.sellerName}):{' '}
                {harajShippingDraft.pickupGovernorate} · {harajShippingDraft.pickupDistrict}
              </p>
            </div>
          </div>
          {onClearHarajDraft && (
            <button
              type="button"
              onClick={onClearHarajDraft}
              className="self-end sm:self-center inline-flex items-center gap-1.5 text-xs font-semibold text-[#4B5563] hover:text-[#121619] px-3 py-2 min-h-[44px] rounded-xl border border-[#E2DFD7] bg-white cursor-pointer"
            >
              <X className="w-4 h-4" />
              إلغاء الربط بالحراج
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3.5 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Workspace (Split Cockpit OR Focused Express Dispatch) */}
      <div
        data-testid={`transport-layout-${activeTransportLayout}`}
        className={
          activeTransportLayout === 'compact_dispatch'
            ? 'max-w-4xl mx-auto space-y-6'
            : 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
        }
      >
        {/* Right Column (7 cols or Full): Create Transport Request Form */}
        <form
          onSubmit={handleSubmit}
          className={`${
            activeTransportLayout === 'compact_dispatch' ? '' : 'lg:col-span-7'
          } bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-6 space-y-6`}
        >
          <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
            <h2 className="text-base sm:text-lg font-bold text-[#121619]">
              {transportType === 'passenger'
                ? 'طلب توصيل شخصي ونقل ركاب'
                : 'طلب نقل وشحن بضائع وعفش'}
            </h2>
            <span className="text-xs text-[#6B7280]">
              سيارة · دراجة نارية · باص · شاحنة
            </span>
          </div>

          {/* Mode Switcher: Personal Passenger Ride vs Cargo / Goods */}
          <div className="bg-[#F7F6F2] p-1.5 rounded-2xl border border-[#E2DFD7] grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setTransportType('passenger');
                setVehicleCategoryFilter('passenger');
                if (!PASSENGER_VEHICLES.includes(vehicleType)) {
                  setVehicleType('sedan');
                }
              }}
              className={`flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                transportType === 'passenger'
                  ? 'bg-[#0E7C5B] text-white shadow-sm'
                  : 'text-[#4B5563] hover:text-[#121619] bg-transparent'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>توصيل شخصي / نقل ركاب</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTransportType('cargo');
                setVehicleCategoryFilter('cargo');
                if (!CARGO_VEHICLES.includes(vehicleType)) {
                  setVehicleType('pickup');
                }
              }}
              className={`flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                transportType === 'cargo'
                  ? 'bg-[#0E7C5B] text-white shadow-sm'
                  : 'text-[#4B5563] hover:text-[#121619] bg-transparent'
              }`}
            >
              <Truck className="w-4 h-4 shrink-0" />
              <span>نقل وشحن بضائع وطرود</span>
            </button>
          </div>

          {/* Passenger count & quick trip chips */}
          {transportType === 'passenger' ? (
            <div className="bg-[#ECFDF5]/60 border border-[#A7F3D0] rounded-xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#065F46] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#0E7C5B]" />
                  عدد الركاب المسافرين:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { cnt: 1, label: '1 راكب (دراجة أو سيارة)' },
                    { cnt: 2, label: '2 ركاب' },
                    { cnt: 4, label: '4 ركاب (سيدان / تكسي)' },
                    { cnt: 6, label: '6 ركاب (جيب عائلي)' },
                    { cnt: 12, label: 'فان (حتى 14 راكب)' },
                    { cnt: 25, label: 'باص كبير (حتى 30 راكب)' },
                  ].map((item) => (
                    <button
                      key={item.cnt}
                      type="button"
                      onClick={() => {
                        setPassengerCount(item.cnt);
                        if (item.cnt === 1 && (vehicleType === 'pickup' || vehicleType === 'truck')) {
                          setVehicleType('motorcycle');
                        } else if (item.cnt <= 4 && (vehicleType === 'bus' || vehicleType === 'truck')) {
                          setVehicleType('sedan');
                        } else if (item.cnt === 6) {
                          setVehicleType('suv');
                        } else if (item.cnt === 12) {
                          setVehicleType('van');
                        } else if (item.cnt === 25) {
                          setVehicleType('bus');
                        }
                      }}
                      className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
                        passengerCount === item.cnt
                          ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                          : 'bg-white text-[#121619] border-[#D1CEC5] hover:bg-[#F7F6F2]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#A7F3D0]/50">
                <span className="text-[11px] font-semibold text-[#065F46]">مشاوير سريعة:</span>
                {[
                  { label: 'مشوار شخصي سريع 🛵', v: 'motorcycle' as TransportVehicleType, count: 1, title: 'مشوار شخصي سريع بدراجة' },
                  { label: 'تكسي مشوار خاص 🚕', v: 'taxi' as TransportVehicleType, count: 2, title: 'مشوار تكسي أجرة خاص' },
                  { label: 'توصيل عائلة مريح 🚗', v: 'sedan' as TransportVehicleType, count: 4, title: 'مشوار توصيل عائلة' },
                  { label: 'جيب دفع رباعي عائلي 🚙', v: 'suv' as TransportVehicleType, count: 6, title: 'مشوار عائلي دفع رباعي' },
                  { label: 'فان عائلي كبير 🚐', v: 'van' as TransportVehicleType, count: 12, title: 'مشوار فان عائلي' },
                  { label: 'باص نقل جماعي 🚌', v: 'bus' as TransportVehicleType, count: 25, title: 'رحلة باص نقل جماعي' },
                  { label: 'سيارة فاخرة VIP ✨', v: 'luxury' as TransportVehicleType, count: 2, title: 'مشوار سيارة فاخرة VIP' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setVehicleType(preset.v);
                      setPassengerCount(preset.count);
                      setCargoTitle(preset.title);
                    }}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg border cursor-pointer transition-colors ${
                      vehicleType === preset.v && cargoTitle === preset.title
                        ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                        : 'bg-white text-[#065F46] border-[#A7F3D0] hover:bg-[#ECFDF5]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl p-3.5 space-y-2">
              <span className="text-xs font-bold text-[#121619] block">
                نماذج شحن سريعة:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'طرود ومستندات 📦', v: 'motorcycle' as TransportVehicleType, title: 'توصيل طرد ومستندات' },
                  { label: 'مقاضي وأجهزة خفيفة 🛍️', v: 'sedan' as TransportVehicleType, title: 'نقل مقاضي وأغراض خفيفة' },
                  { label: 'أثاث وأجهزة (بيك أب) 🛋️', v: 'pickup' as TransportVehicleType, title: 'نقل أثاث وأجهزة منزلية' },
                  { label: 'عفش كامل أو بضائع (دينا) 🚛', v: 'truck' as TransportVehicleType, title: 'شحن عفش كامل وبضائع تجارية' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setVehicleType(preset.v);
                      setCargoTitle(preset.title);
                    }}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg border cursor-pointer transition-colors ${
                      vehicleType === preset.v && cargoTitle === preset.title
                        ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                        : 'bg-white text-[#4B5563] border-[#D1CEC5] hover:bg-[#EEECE6]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 1. Pickup & Dropoff Route */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Pickup Box */}
            <div className="bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0E7C5B] flex items-center gap-1.5">
                  <MapPin className="w-4 h-4" />
                  1. نقطة الاستلام (الانطلاق)
                </span>
                <button
                  type="button"
                  onClick={() => handleCaptureGps('pickup')}
                  disabled={gpsLoadingFor === 'pickup'}
                  className="text-xs font-semibold text-[#0E7C5B] hover:underline inline-flex items-center gap-1 min-h-[36px] cursor-pointer"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  {gpsLoadingFor === 'pickup'
                    ? 'جاري الالتقاط...'
                    : pickupCoords
                      ? 'تم التقاط GPS ✓'
                      : 'موقعي GPS'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  aria-label="محافظة الاستلام"
                  value={pickupGovernorate}
                  onChange={(e) => {
                    const nextGov = e.target.value;
                    setPickupGovernorate(nextGov);
                    const nextDist =
                      activeGovs.find((g) => g.name === nextGov)?.districts[0] ||
                      '';
                    setPickupDistrict(nextDist);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
                >
                  {activeGovs.map((gov) => (
                    <option key={gov.id} value={gov.name}>
                      {gov.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="مديرية الاستلام"
                  value={pickupDistrict}
                  onChange={(e) => setPickupDistrict(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
                >
                  {pickupDistricts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                required
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                placeholder="عنوان الاستلام التفصيلي (الشارع، المعلم القريب)"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
              />
            </div>

            {/* Dropoff Box */}
            <div className="bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#121619] flex items-center gap-1.5">
                  <Navigation className="w-4 h-4 text-[#D4A459]" />
                  2. نقطة التسليم (الوجهة)
                </span>
                <button
                  type="button"
                  onClick={() => handleCaptureGps('dropoff')}
                  disabled={gpsLoadingFor === 'dropoff'}
                  className="text-xs font-semibold text-[#0E7C5B] hover:underline inline-flex items-center gap-1 min-h-[36px] cursor-pointer"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  {gpsLoadingFor === 'dropoff'
                    ? 'جاري الالتقاط...'
                    : dropoffCoords
                      ? 'تم التقاط GPS ✓'
                      : 'التقاط GPS'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  aria-label="محافظة التسليم"
                  value={dropoffGovernorate}
                  onChange={(e) => {
                    const nextGov = e.target.value;
                    setDropoffGovernorate(nextGov);
                    const nextDist =
                      activeGovs.find((g) => g.name === nextGov)?.districts[0] ||
                      '';
                    setDropoffDistrict(nextDist);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
                >
                  {activeGovs.map((gov) => (
                    <option key={gov.id} value={gov.name}>
                      {gov.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="مديرية التسليم"
                  value={dropoffDistrict}
                  onChange={(e) => setDropoffDistrict(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
                >
                  {dropoffDistricts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                required
                value={dropoffAddress}
                onChange={(e) => setDropoffAddress(e.target.value)}
                placeholder="عنوان الوجهة التفصيلي (الحي، المبنى، الدور)"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
              />
            </div>
          </div>

          {/* 2. Vehicle Selection */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-sm font-bold text-[#121619]">
                {transportType === 'passenger'
                  ? '3. اختر وسيلة التوصيل المناسبة للركاب والرحلة'
                  : '3. اختر وسيلة النقل المناسبة لحجم الشحنة'}
              </label>
              <div className="flex items-center gap-1 bg-[#F7F6F2] p-1 rounded-lg border border-[#E2DFD7] text-xs">
                <button
                  type="button"
                  onClick={() => setVehicleCategoryFilter('all')}
                  className={`px-2.5 py-1 rounded cursor-pointer transition-colors ${
                    vehicleCategoryFilter === 'all'
                      ? 'bg-white font-bold text-[#121619] shadow-xs'
                      : 'text-[#6B7280] hover:text-[#121619]'
                  }`}
                >
                  الكل ({ALL_VEHICLES.length})
                </button>
                <button
                  type="button"
                  onClick={() => setVehicleCategoryFilter('passenger')}
                  className={`px-2.5 py-1 rounded cursor-pointer transition-colors ${
                    vehicleCategoryFilter === 'passenger'
                      ? 'bg-white font-bold text-[#0E7C5B] shadow-xs'
                      : 'text-[#6B7280] hover:text-[#121619]'
                  }`}
                >
                  ركاب ({PASSENGER_VEHICLES.length})
                </button>
                <button
                  type="button"
                  onClick={() => setVehicleCategoryFilter('cargo')}
                  className={`px-2.5 py-1 rounded cursor-pointer transition-colors ${
                    vehicleCategoryFilter === 'cargo'
                      ? 'bg-white font-bold text-[#0E7C5B] shadow-xs'
                      : 'text-[#6B7280] hover:text-[#121619]'
                  }`}
                >
                  بضائع وعفش ({CARGO_VEHICLES.length})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-2.5">
              {displayedVehicles.map((vType) => {
                const selected = vehicleType === vType;
                const details = TRANSPORT_VEHICLE_DETAILS[vType];
                return (
                  <button
                    key={vType}
                    type="button"
                    onClick={() => setVehicleType(vType)}
                    className={`text-right p-3 rounded-xl border transition-all min-h-[44px] flex flex-col justify-between gap-2 cursor-pointer ${
                      selected
                        ? 'border-[#0E7C5B] bg-[#ECFDF5]/60 ring-2 ring-[#0E7C5B]'
                        : 'border-[#E2DFD7] bg-white hover:border-[#0E7C5B]/50 hover:bg-[#FAF9F5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5">
                        <VehicleIcon
                          type={vType}
                          className={`w-5 h-5 ${
                            selected ? 'text-[#0E7C5B]' : 'text-[#4B5563]'
                          }`}
                        />
                        <span className="text-xs font-bold text-[#121619]">
                          {TRANSPORT_VEHICLE_LABELS[vType]}
                        </span>
                      </div>
                      <span className="text-xs font-bold font-mono-num tabular-nums text-[#0E7C5B]">
                        {formatYER(vehicleEstimates[vType])}
                      </span>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#6B7280]">
                        {details.capacityHint}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#6B7280] bg-[#F7F6F2] p-2.5 rounded-lg border border-[#E2DFD7]">
              <span className="font-bold text-[#121619]">
                {TRANSPORT_VEHICLE_LABELS[vehicleType]}:
              </span>{' '}
              {TRANSPORT_VEHICLE_DETAILS[vehicleType].bestFor}
            </p>
          </div>

          {/* 3. Passenger or Cargo Details */}
          {transportType === 'passenger' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-[#FAF9F5] p-4 rounded-xl border border-[#E2DFD7]">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                  تفاصيل المشوار أو الوجهة
                </label>
                <input
                  type="text"
                  required
                  value={cargoTitle}
                  onChange={(e) => setCargoTitle(e.target.value)}
                  placeholder="مثال: مشوار عائلي، مشوار خاص، توصيل للجامعة أو المطار..."
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="flex items-center gap-2 p-3 rounded-xl border border-[#D1CEC5] bg-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isSelfPassenger}
                    onChange={(e) => setIsSelfPassenger(e.target.checked)}
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-[#121619] block">
                      أنا الراكب بنفسي
                    </span>
                    <span className="text-[#6B7280]">
                      {currentUser
                        ? `سيتم تزويد الكابتن برقمك واسمك (${currentUser.name} - ${currentUser.phone}) للتواصل عند الوصول`
                        : 'استخدام بيانات حسابك المسجلة للتواصل مع السائق'}
                    </span>
                  </div>
                </label>
              </div>

              {!isSelfPassenger && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                      اسم الراكب (أو المسؤول عن الرحلة)
                    </label>
                    <input
                      type="text"
                      required={!isSelfPassenger}
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      placeholder="اسم الراكب"
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                      رقم جوال الراكب للتواصل (يمني)
                    </label>
                    <input
                      type="tel"
                      required={!isSelfPassenger}
                      dir="ltr"
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                      placeholder="77xxxxxxx"
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] font-mono-num text-right focus:outline-none focus:border-[#0E7C5B]"
                    />
                  </div>
                </>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                  ملاحظات إضافية للكابتن
                </label>
                <textarea
                  rows={2}
                  value={cargoDescription}
                  onChange={(e) => setCargoDescription(e.target.value)}
                  placeholder="اذكر أي تفاصيل إضافية (أمتعة سفر، تكييف، وجود أطفال أو كبار سن، نقطة تجمع محددة...)"
                  className="w-full px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                  اسم الشحنة / الغرض المنقول
                </label>
                <input
                  type="text"
                  required
                  value={cargoTitle}
                  onChange={(e) => setCargoTitle(e.target.value)}
                  placeholder="مثال: نقل ثلاجة وغسالة، طرد مستعجل، بضاعة..."
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                    الوزن التقديري (كجم)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={estimatedWeightKg}
                    onChange={(e) => setEstimatedWeightKg(e.target.value)}
                    placeholder="اختياري"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] font-mono-num focus:outline-none focus:border-[#0E7C5B]"
                  />
                </div>
                <div className="flex items-end">
                  <label className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-[#F7F6F2] flex items-center gap-2 text-xs font-semibold text-[#121619] cursor-pointer">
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

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                  وصف وملاحظات السائق
                </label>
                <textarea
                  rows={2}
                  value={cargoDescription}
                  onChange={(e) => setCargoDescription(e.target.value)}
                  placeholder="اذكر الأبعاد أو أوقات التواجد المناسبة أو تعليمات التحميل والتنزيل"
                  className="w-full px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                  اسم المستلم في الوجهة
                </label>
                <input
                  type="text"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="اسم الشخص أو الجهة المستلمة"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                  رقم جوال المستلم (يمني)
                </label>
                <input
                  type="tel"
                  required
                  dir="ltr"
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  placeholder="77xxxxxxx"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] font-mono-num text-right focus:outline-none focus:border-[#0E7C5B]"
                />
              </div>
            </div>
          )}

          {/* 4. Dual Pricing Mode + Payment */}
          <div className="border-t border-[#E2DFD7] pt-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPricingMode('instant')}
                className={`text-right p-3.5 rounded-xl border min-h-[44px] cursor-pointer transition-colors ${
                  pricingMode === 'instant'
                    ? 'border-[#0E7C5B] bg-[#ECFDF5]/60'
                    : 'border-[#E2DFD7] bg-white'
                }`}
              >
                <div className="text-sm font-bold text-[#121619]">
                  تسعير فوري مباشر
                </div>
                <p className="text-xs text-[#4B5563] mt-1">
                  اعتماد التعرفة التقديرية أو ميزانيتك، وينطلق أول سائق متاح فوراً.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setPricingMode('bidding')}
                className={`text-right p-3.5 rounded-xl border min-h-[44px] cursor-pointer transition-colors ${
                  pricingMode === 'bidding'
                    ? 'border-[#0E7C5B] bg-[#ECFDF5]/60'
                    : 'border-[#E2DFD7] bg-white'
                }`}
              >
                <div className="text-sm font-bold text-[#121619]">
                  استقبال عروض السائقين
                </div>
                <p className="text-xs text-[#4B5563] mt-1">
                  يتنافس الكباتن بتقديم عروض الأسعار ووقت الوصول وتختار الأنسب.
                </p>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                  {pricingMode === 'instant'
                    ? 'الأجرة المعتمدة للرحلة (ر.ي)'
                    : 'السعر الإرشادي للعرض (ر.ي)'}
                </label>
                <input
                  type="number"
                  min={400}
                  value={customBudget}
                  onChange={(e) => setCustomBudget(e.target.value)}
                  placeholder={`${estimate.estimatedTariff} (التسعيرة التقديرية)`}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] font-mono-num focus:outline-none focus:border-[#0E7C5B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                  وسيلة الدفع
                </label>
                <select
                  aria-label="وسيلة الدفع"
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as WalletProvider)
                  }
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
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
              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F7F6F2] border border-[#E2DFD7] text-xs cursor-pointer">
                <span className="flex items-center gap-2 font-semibold text-[#121619]">
                  <Wallet className="w-4 h-4 text-[#0E7C5B]" />
                  حجز المبلغ من رصيد محفظتك في المنصة (الرصيد المتاح:{' '}
                  <span className="font-mono-num tabular-nums text-[#0E7C5B]">
                    {formatYER(currentUser.walletBalance)}
                  </span>
                  )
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
              <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-2">
                {(() => {
                  const selectedPm = activePaymentMethods.find(
                    (m) => m.code === paymentMethod
                  );
                  const account =
                    selectedPm?.accountNumber ||
                    (paymentMethod === 'onecash'
                      ? config.platformOneCashAccount || '770338281'
                      : config.platformJaibAccount || '770338281');
                  return (
                    <div className="text-[11px] text-[#4B5563] space-y-1">
                      <div>
                        حول أجرة التوصيل إلى حساب ضمان المنصة رقم{' '}
                        <strong className="font-mono-num text-[#121619]">
                          {account}
                        </strong>{' '}
                        ثم أدخل رقم إشعار الحوالة الحقيقي قبل النشر:
                      </div>
                      {selectedPm?.instructions && (
                        <div className="text-[#0E7C5B] font-medium">
                          {selectedPm.instructions}
                        </div>
                      )}
                    </div>
                  );
                })()}
                <input
                  id="transport-payment-ref"
                  type="text"
                  aria-label="رقم مرجع الحوالة لطلب النقل"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="رقم الحوالة / الإشعار الحقيقي (مثال: JB-992140)"
                  className="w-full min-h-[42px] px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                />
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <div className="text-xs text-[#4B5563] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#0E7C5B] shrink-0" />
              <span>
                يُنشأ رمز تحقق للمرسل والمستلم وتُتابع الرحلة مباشرة على الخريطة
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer shrink-0"
            >
              {!currentUser
                ? 'سجل الدخول لإرسال الطلب'
                : submitting
                  ? 'جاري إرسال الطلب...'
                  : pricingMode === 'instant'
                    ? 'إرسال طلب النقل الفوري'
                    : 'نشر طلب النقل واستقبال العروض'}
            </button>
          </div>
        </form>

        {/* Left Column (5 cols or Full): Active Requests & Driver Bids Comparison */}
        <div
          className={`${
            activeTransportLayout === 'compact_dispatch' ? '' : 'lg:col-span-5'
          } space-y-4`}
        >
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DFD7] pb-3">
              <h2 className="text-base font-bold text-[#121619]">
                طلبات النقل والشحن الخاصة بك ({myRequests.length})
              </h2>
              <div className="flex items-center gap-1 text-xs">
                {(
                  [
                    ['all', 'الكل'],
                    ['open', 'مفتوح'],
                    ['active', 'جاري'],
                    ['done', 'مكتمل'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRequestFilter(key)}
                    className={`px-2.5 py-1.5 min-h-[36px] rounded-lg font-semibold cursor-pointer transition-colors ${
                      requestFilter === key
                        ? 'bg-[#0E7C5B] text-white'
                        : 'text-[#4B5563] hover:bg-[#F7F6F2]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {!currentUser ? (
              <div className="text-center py-8 space-y-3">
                <p className="text-sm text-[#4B5563]">
                  سجل الدخول لمتابعة طلبات النقل المباشر ومقارنة عروض السائقين.
                </p>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0E7C5B] text-white text-sm font-semibold cursor-pointer"
                >
                  تسجيل الدخول
                </button>
              </div>
            ) : myRequests.length === 0 ? (
              <div className="text-center py-8 text-sm text-[#6B7280]">
                لا توجد طلبات نقل مطابقة حالياً — أنشئ طلبك الأول من النموذج.
              </div>
            ) : (
              <div className="space-y-3.5">
                {myRequests.map((reqItem) => {
                  const reqBids = bids.filter((b) => b.requestId === reqItem.id);
                  const pendingBids = reqBids.filter(
                    (b) => b.status === 'pending'
                  );

                  return (
                    <div
                      key={reqItem.id}
                      className="border border-[#E2DFD7] rounded-xl p-3.5 space-y-3 bg-[#FCFBF8]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs text-[#6B7280] font-mono-num flex flex-wrap items-center gap-2">
                            <span>
                              {reqItem.trackingCode} ·{' '}
                              {TRANSPORT_SCOPE_LABELS[reqItem.scope]}
                            </span>
                            {reqItem.transportType === 'passenger' ? (
                              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-md font-sans text-[10px] font-bold">
                                مشوار توصيل ركاب ({reqItem.passengerCount || 1} {((reqItem.passengerCount || 1) > 10) ? 'راكب' : 'ركاب'})
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded-md font-sans text-[10px] font-bold">
                                شحن ونقل بضائع
                              </span>
                            )}
                            {reqItem.linkedOrderId && (
                              <span className="px-2 py-0.5 bg-[#0E7C5B]/15 text-[#0E7C5B] rounded-md font-sans text-[10px] font-bold">
                                توصيل متجر تلقائي
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-bold text-[#121619] mt-0.5">
                            {reqItem.cargoTitle}
                          </h3>
                        </div>
                        <span className="text-xs font-bold text-[#0E7C5B] whitespace-nowrap">
                          {DIRECT_TRANSPORT_STATUS_LABELS[reqItem.status]}
                        </span>
                      </div>

                      <div className="text-xs text-[#4B5563] space-y-1">
                        <div>
                          من: {reqItem.pickupGovernorate} — {reqItem.pickupDistrict}
                        </div>
                        <div>
                          إلى: {reqItem.dropoffGovernorate} —{' '}
                          {reqItem.dropoffDistrict}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 text-[#121619] font-medium pt-0.5">
                          <span>
                            {TRANSPORT_VEHICLE_LABELS[reqItem.vehicleType]}
                          </span>
                          <span>·</span>
                          <span className="font-mono-num tabular-nums font-bold text-[#0E7C5B]">
                            {formatYER(
                              reqItem.agreedPrice || reqItem.customerBudget
                            )}
                          </span>
                          <span>·</span>
                          <span>
                            {reqItem.pricingMode === 'instant'
                              ? 'تسعير فوري'
                              : 'عروض سائقين'}
                          </span>
                        </div>
                      </div>

                      {reqItem.driverName && (
                        <div className="text-xs bg-white border border-[#E2DFD7] rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                          <span>
                            الكابتن: <strong>{reqItem.driverName}</strong> (
                            <span dir="ltr" className="font-mono-num">
                              {reqItem.driverPhone}
                            </span>
                            )
                          </span>
                        </div>
                      )}

                      {/* Incoming Bids for Bidding Mode */}
                      {reqItem.status === 'open' &&
                        reqItem.pricingMode === 'bidding' && (
                          <div className="space-y-2 pt-1 border-t border-[#E2DFD7]">
                            <div className="text-xs font-bold text-[#121619] flex items-center justify-between">
                              <span>
                                عروض السائقين الواردة ({pendingBids.length})
                              </span>
                              {pendingBids.length === 0 && (
                                <span className="text-[#6B7280] font-normal flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  بانتظار العروض
                                </span>
                              )}
                            </div>

                            {pendingBids.map((bid) => (
                              <div
                                key={bid.id}
                                className="bg-white border border-[#E2DFD7] rounded-xl p-3 space-y-2"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <div className="text-xs font-bold text-[#121619] flex items-center gap-1.5">
                                      <span>{bid.driverName}</span>
                                      <span className="inline-flex items-center gap-0.5 text-[#D4A459]">
                                        <Star className="w-3 h-3 fill-current" />
                                        {bid.driverRating}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-[#6B7280]">
                                      {bid.vehicleLabel} · الوصول خلال{' '}
                                      {bid.etaMinutes} دقيقة
                                    </div>
                                  </div>
                                  <div className="text-sm font-bold font-mono-num tabular-nums text-[#0E7C5B]">
                                    {formatYER(bid.bidAmount)}
                                  </div>
                                </div>

                                {bid.note && (
                                  <p className="text-xs text-[#4B5563]">
                                    {bid.note}
                                  </p>
                                )}

                                <button
                                  type="button"
                                  disabled={busyBidId === bid.id}
                                  onClick={async () => {
                                    setBusyBidId(bid.id);
                                    setErrorMsg('');
                                    try {
                                      await onAcceptBid(reqItem.id, bid.id);
                                      setSuccessMsg(
                                        `تم اعتماد عرض الكابتن ${bid.driverName} وفتح تتبع الرحلة.`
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
                                  className="w-full min-h-[44px] py-2 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                >
                                  {busyBidId === bid.id
                                    ? 'جاري الاعتماد...'
                                    : 'اعتماد العرض والانطلاق'}
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                      {/* Actions */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {reqItem.linkedOrderId && (
                          <button
                            type="button"
                            onClick={() => onInspectOrder(reqItem.linkedOrderId!)}
                            className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold cursor-pointer hover:bg-[#0B6449]"
                          >
                            تتبع الشحنة والضمان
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
                                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer disabled:opacity-60"
                              >
                                {busyCancelId === reqItem.id
                                  ? 'جاري الإلغاء...'
                                  : 'تأكيد الإلغاء'}
                              </button>
                              <button
                                type="button"
                                disabled={busyCancelId === reqItem.id}
                                onClick={() => setConfirmCancelReqId(null)}
                                className="min-h-[44px] px-3 py-2 rounded-xl border border-[#E2DFD7] bg-white text-xs font-semibold text-[#121619] hover:bg-[#F7F6F2] cursor-pointer disabled:opacity-60"
                              >
                                تراجع
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busyCancelId === reqItem.id}
                              onClick={() => setConfirmCancelReqId(reqItem.id)}
                              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2DFD7] bg-white text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-60"
                            >
                              إلغاء الطلب
                            </button>
                          ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  </div>
);
};

export default DirectTransportView;
