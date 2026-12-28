import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CharacterDialogueBanner } from './common/CharacterDialogueBanner';
import {
  Building2,
  Home,
  Plus,
  MapPin,
  ShieldCheck,
  Truck,
  Phone,
  X,
  ImagePlus,
  Video,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Calendar,
  Layers,
  Sparkles,
  Maximize2,
  Trash2,
  Ban,
  Clock,
  Compass,
  ArrowRight,
  Wrench,
  BadgeCheck,
  LayoutGrid,
  Columns,
  Table2,
  Flag,
  Heart,
  List,
  Navigation,
  Share2,
  Wallet,
  Camera,
} from 'lucide-react';
import type {
  CommissionConfig,
  ContentReportTargetType,
  PlatformUser,
  RealEstateAd,
  RealEstateCategory,
  RealEstateLayoutModeId,
  RealEstateListingType,
  WalletProvider,
  YemenGovernorate,
  SupportedCurrencyCode,
} from '../types/platform';
import {
  POPULAR_REAL_ESTATE_AMENITIES,
  REAL_ESTATE_CATEGORY_LABELS,
  REAL_ESTATE_FURNISHING_LABELS,
  REAL_ESTATE_LISTING_TYPE_LABELS,
  REAL_ESTATE_STATUS_LABELS,
  formatRealEstateSpecsSummary,
  isRealEstateAdExpired,
} from '../utils/realEstateEngine';
import { SimilarOffersSection } from './ui/SimilarOffersSection';
import { rankSimilarOffers } from '../utils/similarOffers';
import {
  WALLET_LABELS,
  formatYER,
  normalizeYemeniPhone,
} from '../utils/commissionEngine';
import {
  getActivePaymentMethods,
  validateRealTransferReference,
} from '../utils/paymentMethodsEngine';
import {
  CURRENCY_META,
  SUPPORTED_CURRENCY_CODES,
} from '../utils/currencyEngine';
import {
  countUserRealEstateAds,
  getRealEstatePostingEligibility,
} from '../utils/realEstateSubscriptionEngine';
import {
  doesGovernorateMatch,
  requestBrowserGeoPosition,
  resolveNearestGovernorate,
  sortItemsByNearestLocation,
  type GeoPoint,
} from '../utils/geoLocationEngine';
import {
  REAL_ESTATE_FAVORITES_STORAGE_KEY,
  formatRealEstatePrice,
  formatRelativeTimeAr,
  getRealEstateCategoryCounts,
  getRealEstateGovernorateCounts,
  getRealEstateListingTypeCounts,
  getRealEstateShortCode,
  getSellerAvatarTone,
  getSellerInitials,
  isListingFresh,
  matchesRealEstateSearch,
  toggleFavoriteId,
} from '../utils/realEstateUiHelpers';
import { notifySystem } from '../utils/systemNotifications';
import {
  compressImageToDataUrl,
  readVideoToDataUrl,
} from '../utils/imageHelpers';
import { SocialVideoPlayer } from './media/SocialVideoPlayer';
import { mergeSiteContent, sanitizeSafeMediaUrl } from '../utils/siteContentEngine';
import {
  REAL_ESTATE_LAYOUT_PRESETS,
  resolveAppShellMode,
  resolveRealEstateLayoutMode,
} from '../utils/storefrontLayoutEngine';
import { InterfacePromoBanners } from './SiteChromeBanners';
import {
  UnifiedFilterBar,
  type UnifiedCategoryCard,
  type UnifiedFilterChip,
} from './UnifiedFilterBar';
import { ReportContentModal } from './ReportContentModal';
import { RealEstateSidebar } from './realEstate/RealEstateSidebar';
import type { AppSection } from './TopNavbar';

interface RealEstateViewProps {
  ads: RealEstateAd[];
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  currentUser: PlatformUser | null;
  onOpenAuth: () => void;
  onCreateAd: (payload: {
    title: string;
    description: string;
    category: RealEstateCategory;
    listingType: RealEstateListingType;
    price: number;
    periodLabel?: string;
    areaSquareMeters?: number;
    areaLocalMeasure?: string;
    roomsCount?: number;
    bathroomsCount?: number;
    floorsCount?: number;
    furnishingStatus?: 'furnished' | 'unfurnished' | 'semi_furnished';
    amenities: string[];
    governorate: string;
    district: string;
    address: string;
    lat?: number;
    lng?: number;
    contactPhone?: string;
    images: string[];
    videoUrl?: string;
    feeWalletProvider?: WalletProvider;
    feePaymentReference?: string;
    paymentReceiptPhoto?: string;
  }) => Promise<void>;
  onRenewAd: (
    adId: string,
    payload: {
      paymentMethod?: 'wallet' | 'transfer_ref';
      feeWalletProvider?: WalletProvider;
      feePaymentReference?: string;
      paymentReceiptPhoto?: string;
    }
  ) => Promise<void>;
  onTerminateAd: (adId: string) => Promise<void>;
  onDeleteAd?: (adId: string) => Promise<void>;
  onBookTransportForProperty?: (ad: RealEstateAd) => void;
  onRequestCraftsmanService?: (draft: {
    title: string;
    description: string;
    governorate: string;
    district: string;
    address?: string;
    sourceLabel: string;
  }) => void;
  onNavigateSection?: (section: AppSection) => void;
  onReportContent?: (payload: {
    targetType: ContentReportTargetType;
    targetId: string;
    reason: string;
    details?: string;
  }) => Promise<{ quarantined?: boolean } | void>;
  onActivateSubscription?: () => Promise<void>;
  activeCurrency?: SupportedCurrencyCode;
  onChangeCurrency?: (currency: SupportedCurrencyCode) => void;
}

export const RealEstateView: React.FC<RealEstateViewProps> = ({
  ads,
  governorates,
  config,
  currentUser,
  onOpenAuth,
  onCreateAd,
  onRenewAd,
  onTerminateAd,
  onDeleteAd,
  onBookTransportForProperty,
  onRequestCraftsmanService,
  onNavigateSection,
  onReportContent,
  onActivateSubscription,
  activeCurrency,
  onChangeCurrency,
}) => {
  const activeDigitalMethods = useMemo(
    () =>
      getActivePaymentMethods(config.paymentMethods, config).filter(
        (m) => m.code !== 'cod'
      ),
    [config]
  );
  const siteContent = useMemo(
    () => mergeSiteContent(config.siteContent),
    [config.siteContent]
  );
  const realEstateCover = sanitizeSafeMediaUrl(siteContent.realEstateBannerImage, '');
  const adminReLayout = resolveRealEstateLayoutMode(
    siteContent.realEstateLayoutMode
  ).id;
  const allowVisitorLayoutSwitch =
    siteContent.allowVisitorLayoutSwitch !== false;
  const [visitorReLayout, setVisitorReLayout] =
    useState<RealEstateLayoutModeId | null>(null);
  useEffect(() => {
    setVisitorReLayout(null);
  }, [adminReLayout]);
  const shellMode = resolveAppShellMode(siteContent.appShellMode).id;
  const activeReLayout: RealEstateLayoutModeId = allowVisitorLayoutSwitch
    ? visitorReLayout || adminReLayout
    : adminReLayout;

  const [activeTab, setActiveTab] = useState<'market' | 'my_ads'>('market');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<
    RealEstateCategory | 'all'
  >('all');
  const [selectedListingType, setSelectedListingType] = useState<
    RealEstateListingType | 'all'
  >('all');
  const [selectedGovernorate, setSelectedGovernorate] = useState<string>(
    currentUser?.governorate || 'all'
  );
  const lastReUserGovRef = React.useRef<string>(currentUser?.governorate || '');
  useEffect(() => {
    const userGov = currentUser?.governorate || '';
    if (userGov && userGov !== lastReUserGovRef.current) {
      lastReUserGovRef.current = userGov;
      setSelectedGovernorate(userGov);
    }
  }, [currentUser?.id, currentUser?.governorate]);
  const [selectedFurnishing, setSelectedFurnishing] = useState<string>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [displayCurrency, setDisplayCurrency] = useState<SupportedCurrencyCode>(
    activeCurrency || 'YER'
  );
  const [harajViewMode, setHarajViewMode] = useState<'list' | 'grid'>('list');
  const [nearbyBusy, setNearbyBusy] = useState(false);
  const [userGeoPoint, setUserGeoPoint] = useState<GeoPoint | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(REAL_ESTATE_FAVORITES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string')
        : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (activeCurrency) setDisplayCurrency(activeCurrency);
  }, [activeCurrency]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        REAL_ESTATE_FAVORITES_STORAGE_KEY,
        JSON.stringify(favoriteIds)
      );
    } catch {
      // ignore storage errors
    }
  }, [favoriteIds]);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);
  const [subBusy, setSubBusy] = useState(false);
  const [subError, setSubError] = useState('');
  const [selectedAdForDetail, setSelectedAdForDetail] =
    useState<RealEstateAd | null>(null);
  const detailScrollRef = useRef<HTMLDivElement>(null);

  const similarAds = useMemo(() => {
    if (!selectedAdForDetail) return [];
    const activePool = ads.filter(
      (a) => a.status === 'active' && !isRealEstateAdExpired(a)
    );
    return rankSimilarOffers({
      currentId: selectedAdForDetail.id,
      items: activePool,
      getId: (a) => a.id,
      getTitle: (a) => a.title,
      getCategory: (a) => a.category,
      getGovernorate: (a) => a.governorate,
      getPrice: (a) => a.price,
      currentCategory: selectedAdForDetail.category,
      currentGovernorate: selectedAdForDetail.governorate,
      currentTitle: selectedAdForDetail.title,
      currentPrice: selectedAdForDetail.price,
      limit: 9,
    });
  }, [selectedAdForDetail, ads]);
  const [renewingAd, setRenewingAd] = useState<RealEstateAd | null>(null);
  const [reportingAd, setReportingAd] = useState<RealEstateAd | null>(null);

  useEffect(() => {
    if (
      (!isCreateModalOpen && !selectedAdForDetail && !renewingAd) ||
      typeof window === 'undefined'
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (renewingAd) setRenewingAd(null);
      else if (isCreateModalOpen) setIsCreateModalOpen(false);
      else if (selectedAdForDetail) setSelectedAdForDetail(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCreateModalOpen, selectedAdForDetail, renewingAd]);

  // Detail Modal Media State
  const [activeDetailPhotoIndex, setActiveDetailPhotoIndex] = useState(0);
  const [showDetailVideo, setShowDetailVideo] = useState(false);

  // Form states for creating ad
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<RealEstateCategory>('apartment');
  const [listingType, setListingType] =
    useState<RealEstateListingType>('rent_monthly');
  const [price, setPrice] = useState<number | ''>('');
  const [periodLabel, setPeriodLabel] = useState('');
  const [areaSquareMeters, setAreaSquareMeters] = useState<number | ''>('');
  const [areaLocalMeasure, setAreaLocalMeasure] = useState('');
  const [roomsCount, setRoomsCount] = useState<number | ''>('');
  const [bathroomsCount, setBathroomsCount] = useState<number | ''>('');
  const [floorsCount, setFloorsCount] = useState<number | ''>('');
  const [furnishingStatus, setFurnishingStatus] = useState<
    'furnished' | 'unfurnished' | 'semi_furnished'
  >('unfurnished');
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [govName, setGovName] = useState<string>(
    governorates[0]?.name || 'صنعاء (الأمانة)'
  );
  const [district, setDistrict] = useState<string>(
    governorates[0]?.districts[0] || ''
  );
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState<number | undefined>(undefined);
  const [lng, setLng] = useState<number | undefined>(undefined);
  const [contactPhone, setContactPhone] = useState(currentUser?.phone || '');
  const [uploadedPhotos, setUploadedPhotos] = useState<string[]>([]);
  const [videoDataUrl, setVideoDataUrl] = useState<string>('');
  const [externalVideoLink, setExternalVideoLink] = useState<string>('');
  const [feeWalletProvider, setFeeWalletProvider] =
    useState<WalletProvider>('jaib');
  const [feePaymentReference, setFeePaymentReference] = useState('');
  const [receiptPhoto, setReceiptPhoto] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Renewal form state
  const [renewWallet, setRenewWallet] = useState<WalletProvider>('jaib');
  const [renewRef, setRenewRef] = useState('');
  const [renewReceipt, setRenewReceipt] = useState('');
  const [renewError, setRenewError] = useState<string | null>(null);
  const [isRenewingSubmitting, setIsRenewingSubmitting] = useState(false);

  // Action status & inline confirmation states
  const [actionSuccessMessage, setActionSuccessMessage] = useState<
    string | null
  >(null);
  const [confirmTerminateId, setConfirmTerminateId] = useState<string | null>(
    null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeGovObj = useMemo(
    () => governorates.find((g) => g.name === govName),
    [governorates, govName]
  );

  const activePublicAds = useMemo(() => {
    return ads.filter(
      (a) => a.status === 'active' && !isRealEstateAdExpired(a)
    );
  }, [ads]);

  const userAds = useMemo(() => {
    if (!currentUser) return [];
    return ads.filter((a) => a.publisherId === currentUser.id);
  }, [ads, currentUser]);

  const subscriptionEligibility = useMemo(() => {
    const existingCount = currentUser
      ? countUserRealEstateAds(currentUser.id, ads)
      : 0;
    return getRealEstatePostingEligibility({
      user: currentUser,
      existingAdsCount: existingCount,
      config,
      isAdminBypass: currentUser?.role === 'admin',
    });
  }, [currentUser, ads, config]);

  const categoryCounts = useMemo(
    () => getRealEstateCategoryCounts(activePublicAds),
    [activePublicAds]
  );
  const listingTypeCounts = useMemo(
    () => getRealEstateListingTypeCounts(activePublicAds),
    [activePublicAds]
  );
  const governorateCounts = useMemo(
    () => getRealEstateGovernorateCounts(activePublicAds, governorates),
    [activePublicAds, governorates]
  );

  const filteredMarketAds = useMemo(() => {
    let list = activePublicAds;

    if (onlyFavorites) {
      list = list.filter((a) => favoriteIds.includes(a.id));
    }

    if (searchQuery.trim()) {
      list = list.filter((a) => matchesRealEstateSearch(a, searchQuery));
    }

    if (selectedCategory !== 'all') {
      list = list.filter((a) => a.category === selectedCategory);
    }

    if (selectedListingType !== 'all') {
      list = list.filter((a) => a.listingType === selectedListingType);
    }

    if (selectedGovernorate !== 'all') {
      list = list.filter((a) => doesGovernorateMatch(a.governorate, selectedGovernorate));
    }

    if (selectedFurnishing !== 'all') {
      list = list.filter((a) => a.furnishingStatus === selectedFurnishing);
    }

    if (userGeoPoint) {
      list = sortItemsByNearestLocation(list, userGeoPoint);
    }

    return list;
  }, [
    activePublicAds,
    onlyFavorites,
    favoriteIds,
    searchQuery,
    selectedCategory,
    selectedListingType,
    selectedGovernorate,
    selectedFurnishing,
    userGeoPoint,
  ]);

  const handleToggleFav = (adId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const wasFav = favoriteIds.includes(adId);
    setFavoriteIds((prev) => toggleFavoriteId(prev, adId));
    notifySystem(
      wasFav ? 'تمت إزالة العقار من المفضلة' : 'تم حفظ العقار في المفضلة',
      'info'
    );
  };

  const handleNearbyFilter = async () => {
    setNearbyBusy(true);
    const res = await requestBrowserGeoPosition({ timeoutMs: 10000 });
    setNearbyBusy(false);
    if (res.ok) {
      setUserGeoPoint(res.coords);
      const resolved = resolveNearestGovernorate(res.coords, governorates);
      setSelectedGovernorate(resolved.governorate);
      setActiveTab('market');
      notifySystem(
        resolved.insideYemen
          ? `تم تحديد منطقتك الفعلية: ${resolved.governorate}`
          : `موقعك خارج اليمن — عرض أقرب محافظة: ${resolved.governorate}`,
        'success'
      );
      return;
    }
    if (currentUser?.governorate) {
      setSelectedGovernorate(currentUser.governorate);
      setActiveTab('market');
      notifySystem(
        `تعذر قراءة GPS؛ عرض عقارات ${currentUser.governorate}`,
        'info'
      );
      return;
    }
    notifySystem(res.message, 'info');
  };

  const handleShareAd = async (ad: RealEstateAd) => {
    const code = getRealEstateShortCode(ad);
    const priceInfo = formatRealEstatePrice(
      ad.price,
      displayCurrency,
      config.currencyConfig
    );
    const text = `${ad.title} (${code}) - ${priceInfo.primary}`;
    try {
      const url = `${window.location.origin}${window.location.pathname}?section=real_estate&ad=${encodeURIComponent(ad.id)}`;
      await navigator.clipboard?.writeText(`${text}\n${url}`);
      notifySystem('تم نسخ رابط العقار ورمزه للمشاركة', 'success');
    } catch {
      notifySystem(`رمز العقار: ${code}`, 'info');
    }
  };

  const openCreateFormNow = () => {
    setFormError(null);
    setTitle('');
    setDescription('');
    setCategory('apartment');
    setListingType('rent_monthly');
    setPrice('');
    setPeriodLabel('شهرياً');
    setAreaSquareMeters('');
    setAreaLocalMeasure('');
    setRoomsCount(3);
    setBathroomsCount(2);
    setFloorsCount(1);
    setFurnishingStatus('unfurnished');
    setSelectedAmenities(['ماء حكومي مستمر', 'كهرباء عمومي']);
    setGovName(currentUser?.governorate || governorates[0]?.name || 'صنعاء (الأمانة)');
    const govMatch = governorates.find(
      (g) => g.name === (currentUser?.governorate || governorates[0]?.name)
    );
    setDistrict(govMatch?.districts[0] || governorates[0]?.districts[0] || 'السبعين');
    setAddress('');
    setLat(undefined);
    setLng(undefined);
    setContactPhone(currentUser?.phone || '');
    setUploadedPhotos([]);
    setVideoDataUrl('');
    setExternalVideoLink('');
    setFeeWalletProvider('jaib');
    setFeePaymentReference('');
    setReceiptPhoto('');
    setIsCreateModalOpen(true);
  };

  const handleOpenCreateModal = () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    openCreateFormNow();
  };

  const handleFetchCurrentGps = () => {
    if (!navigator.geolocation) {
      setFormError('خدمة تحديد المواقع غير مدعومة في متصفحك.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude);
        setLng(pos.coords.longitude);
        setFormError(null);
      },
      (err) => {
        setFormError('تعذر الحصول على الموقع الجغرافي: ' + err.message);
      },
      { timeout: 10000 }
    );
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (uploadedPhotos.length + files.length > 8) {
      setFormError('الحد الأقصى للصور هو 8 صور لكل إعلان عقاري.');
      return;
    }

    try {
      const compressedList: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.type.startsWith('image/')) {
          const compressed = await compressImageToDataUrl(file, 1200, 0.82);
          compressedList.push(compressed);
        }
      }
      setUploadedPhotos((prev) => [...prev, ...compressedList].slice(0, 8));
      setFormError(null);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'تعذر تحميل وضغط الصور'
      );
    }
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readVideoToDataUrl(file, 15 * 1024 * 1024);
      setVideoDataUrl(dataUrl);
      setExternalVideoLink('');
      setFormError(null);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'تعذر قراءة ملف الفيديو');
    }
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 1000, 0.75);
      setReceiptPhoto(compressed);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'تعذر تحميل صورة إشعار الحوالة'
      );
    }
  };

  const handleRenewReceiptUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 1000, 0.75);
      setRenewReceipt(compressed);
    } catch (err: unknown) {
      setRenewError(
        err instanceof Error ? err.message : 'تعذر تحميل صورة إشعار الحوالة'
      );
    }
  };

  const handleSubmitAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim() || title.trim().length < 4) {
      setFormError('يرجى إدخال عنوان واضح للعقار (4 أحرف على الأقل).');
      return;
    }
    if (!description.trim() || description.trim().length < 10) {
      setFormError('يرجى إدخال وصف وافٍ للعقار (10 أحرف على الأقل).');
      return;
    }
    if (!price || Number(price) < 500) {
      setFormError('يرجى تحديد السعر / الإيجار بشكل صالح (500 ر.ي كحد أدنى).');
      return;
    }
    const isFreeOrSubscribed =
      subscriptionEligibility.isAdminBypass ||
      subscriptionEligibility.canPublishFree ||
      subscriptionEligibility.hasActiveSubscription;

    let cleanFeeRef: string | undefined;
    if (!isFreeOrSubscribed) {
      const feeRefCheck = validateRealTransferReference(feePaymentReference);
      if (!feeRefCheck.ok) {
        setFormError(feeRefCheck.error);
        return;
      }
      cleanFeeRef = feeRefCheck.reference;
    }

    if (uploadedPhotos.length === 0) {
      setFormError('يرجى إرفاق صورة واحدة على الأقل للعقار.');
      return;
    }

    const finalVideo = videoDataUrl || externalVideoLink.trim() || undefined;

    try {
      setIsSubmitting(true);
      await onCreateAd({
        title: title.trim(),
        description: description.trim(),
        category,
        listingType,
        price: Number(price),
        periodLabel: periodLabel.trim() || undefined,
        areaSquareMeters: areaSquareMeters ? Number(areaSquareMeters) : undefined,
        areaLocalMeasure: areaLocalMeasure.trim() || undefined,
        roomsCount: roomsCount ? Number(roomsCount) : undefined,
        bathroomsCount: bathroomsCount ? Number(bathroomsCount) : undefined,
        floorsCount: floorsCount ? Number(floorsCount) : undefined,
        furnishingStatus,
        amenities: selectedAmenities,
        governorate: govName,
        district,
        address: address.trim() || district,
        lat,
        lng,
        contactPhone: contactPhone.trim() || currentUser?.phone,
        images: uploadedPhotos,
        videoUrl: finalVideo,
        feeWalletProvider: isFreeOrSubscribed ? 'jaib' : feeWalletProvider,
        feePaymentReference: cleanFeeRef,
        paymentReceiptPhoto: receiptPhoto || undefined,
      });

      setIsCreateModalOpen(false);
      setActiveTab('my_ads');
      setActionSuccessMessage(
        isFreeOrSubscribed
          ? 'تم نشر إعلانك العقاري بنجاح وتفعيله مباشرة!'
          : 'تم تسجيل إعلانك العقاري بنجاح! الإعلان الآن بانتظار مطابقة الحوالة من قبل الإدارة وسينشر فور الاعتماد.'
      );
      setTimeout(() => setActionSuccessMessage(null), 7000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'فشل تسجيل الإعلان العقاري';
      if (msg.includes('اشتراك') || msg.includes('المجاني')) {
        setIsCreateModalOpen(false);
        setSubError(msg);
        setShowSubModal(true);
      } else {
        setFormError(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmRenewal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewingAd) return;
    setRenewError(null);

    const hasManualRef = renewRef.trim().length > 0;
    if (hasManualRef) {
      const renewRefCheck = validateRealTransferReference(renewRef);
      if (!renewRefCheck.ok) {
        setRenewError(renewRefCheck.error);
        return;
      }
      try {
        setIsRenewingSubmitting(true);
        await onRenewAd(renewingAd.id, {
          paymentMethod: 'transfer_ref',
          feeWalletProvider: renewWallet,
          feePaymentReference: renewRefCheck.reference,
          paymentReceiptPhoto: renewReceipt || undefined,
        });
        setRenewingAd(null);
        setActionSuccessMessage(
          'تم إرسال طلب تجديد الإعلان بنجاح، وستتم مراجعته وتفعيله فوراً من قبل الإدارة.'
        );
        setTimeout(() => setActionSuccessMessage(null), 7000);
      } catch (err: unknown) {
        setRenewError(
          err instanceof Error ? err.message : 'تعذر إرسال طلب التجديد'
        );
      } finally {
        setIsRenewingSubmitting(false);
      }
      return;
    }

    try {
      setIsRenewingSubmitting(true);
      await onRenewAd(renewingAd.id, { paymentMethod: 'wallet' });
      setRenewingAd(null);
      setActionSuccessMessage(
        `تم تجديد الإعلان العقاري فوراً من المحفظة لمدة ${config.realEstateAdDurationDays || 30} يوماً.`
      );
      setTimeout(() => setActionSuccessMessage(null), 7000);
    } catch (err: unknown) {
      setRenewError(
        err instanceof Error ? err.message : 'تعذر تجديد الإعلان من المحفظة'
      );
    } finally {
      setIsRenewingSubmitting(false);
    }
  };

  const handleOpenDetailModal = (ad: RealEstateAd) => {
    setSelectedAdForDetail(ad);
    setActiveDetailPhotoIndex(0);
    setShowDetailVideo(false);
  };

  const reCategoryImages: Record<RealEstateCategory, string> = {
    apartment: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
    villa: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
    shop: '/src/assets/images/store_tech_craft_1794956799799.jpg',
    office: '/src/assets/images/haraj_laptop_pro_1795634363580.jpg',
    warehouse: '/src/assets/images/haraj_solar_inverter_1795634364843.jpg',
    farm: '/src/assets/images/store_sidr_honey_1794956799738.jpg',
    land: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
    general: '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
  };

  const reCategoryCards: UnifiedCategoryCard[] = (
    [
      'apartment',
      'shop',
      'villa',
      'office',
      'land',
      'warehouse',
      'farm',
    ] as RealEstateCategory[]
  ).map((cat) => {
    const count = activePublicAds.filter((a) => a.category === cat).length;
    return {
      id: cat,
      label: REAL_ESTATE_CATEGORY_LABELS[cat],
      count,
      countLabel: 'عقار',
      image: reCategoryImages[cat],
      active: selectedCategory === cat,
      testId: `re-cat-${cat}`,
      onClick: () => {
        setSelectedCategory((prev) => (prev === cat ? 'all' : cat));
        setActiveTab('market');
      },
    };
  });

  const reActiveFilterChips: UnifiedFilterChip[] = [
    ...(searchQuery.trim()
      ? [
          {
            id: 'search',
            label: `بحث: "${searchQuery.trim()}"`,
            onRemove: () => setSearchQuery(''),
          },
        ]
      : []),
    ...(selectedGovernorate !== 'all'
      ? [
          {
            id: 'gov',
            label: `محافظة: ${selectedGovernorate}`,
            onRemove: () => setSelectedGovernorate('all'),
          },
        ]
      : []),
    ...(selectedCategory !== 'all'
      ? [
          {
            id: 'cat',
            label: `القسم: ${REAL_ESTATE_CATEGORY_LABELS[selectedCategory]}`,
            onRemove: () => setSelectedCategory('all'),
          },
        ]
      : []),
    ...(selectedListingType !== 'all'
      ? [
          {
            id: 'type',
            label: `العرض: ${REAL_ESTATE_LISTING_TYPE_LABELS[selectedListingType]}`,
            onRemove: () => setSelectedListingType('all'),
          },
        ]
      : []),
    ...(selectedFurnishing !== 'all'
      ? [
          {
            id: 'furn',
            label: `التأثيث: ${REAL_ESTATE_FURNISHING_LABELS[selectedFurnishing as keyof typeof REAL_ESTATE_FURNISHING_LABELS] || selectedFurnishing}`,
            onRemove: () => setSelectedFurnishing('all'),
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen kanz-theme-root pb-24">
      <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 pt-3 pb-2">
        <CharacterDialogueBanner section="real_estate" />
      </div>
      {/* Unified Compact Sticky Top Control Bar right at top of window */}
      <UnifiedFilterBar
        testId="realestate-unified-filter-bar"
        ariaLabel="شريط البحث والفرز لسوق العقارات"
        shellMode={shellMode}
        colorPalette={config.siteContent?.storefrontColorPalette || 'royal_mocha'}
        searchInputId="re-search"
        searchValue={searchQuery}
        onSearchChange={(v) => {
          setSearchQuery(v);
          if (v) setActiveTab('market');
        }}
        searchPlaceholder="ابحث في العقارات (شقة، محل، شارع، حي)..."
        categoryCards={reCategoryCards}
        hideCategoryCardsOnDesktop
        activeFilterChips={reActiveFilterChips}
        activeFilterCount={
          (searchQuery.trim() ? 1 : 0) +
          (selectedGovernorate !== 'all' ? 1 : 0) +
          (selectedCategory !== 'all' ? 1 : 0) +
          (selectedListingType !== 'all' ? 1 : 0) +
          (selectedFurnishing !== 'all' ? 1 : 0)
        }
        onResetFilters={() => {
          setSearchQuery('');
          setSelectedGovernorate('all');
          setSelectedCategory('all');
          setSelectedListingType('all');
          setSelectedFurnishing('all');
        }}
        resultCount={filteredMarketAds.length}
        resultLabel="عقار"
        primaryControls={
          <div className="flex items-center gap-1.5">
            <select
              id="re-gov-filter"
              aria-label="تصفية حسب المحافظة"
              value={selectedGovernorate}
              onChange={(e) => {
                setSelectedGovernorate(e.target.value);
                setActiveTab('market');
              }}
              className="h-8 px-2 sm:px-2.5 text-[11px] sm:text-xs font-semibold rounded-lg bg-[rgba(255,255,255,0.12)] text-white border border-[rgba(253,230,138,0.30)] cursor-pointer max-w-[120px] sm:max-w-[150px]"
            >
              <option value="all" className="text-[#121619] bg-white">
                كل المحافظات
              </option>
              {governorates.map((g) => (
                <option key={g.id} value={g.name} className="text-[#121619] bg-white">
                  {g.name}
                </option>
              ))}
            </select>
          </div>
        }
        desktopExtraControls={
          <>
            <select
              id="re-category-filter"
              aria-label="تصفية حسب تصنيف العقار"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(
                  e.target.value as RealEstateCategory | 'all'
                );
                setActiveTab('market');
              }}
              className="h-9 px-2 text-xs font-semibold rounded-lg bg-[rgba(255,255,255,0.12)] text-white border border-[rgba(253,230,138,0.30)] cursor-pointer"
            >
              <option value="all" className="text-[#121619] bg-white">
                كل العقارات
              </option>
              {(
                [
                  'apartment',
                  'shop',
                  'warehouse',
                  'farm',
                  'land',
                  'villa',
                  'office',
                  'general',
                ] as RealEstateCategory[]
              ).map((cat) => (
                <option key={cat} value={cat} className="text-[#121619] bg-white">
                  {REAL_ESTATE_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>

            <select
              id="re-type-filter"
              aria-label="تصفية حسب نوع العرض"
              value={selectedListingType}
              onChange={(e) => {
                setSelectedListingType(
                  e.target.value as RealEstateListingType | 'all'
                );
                setActiveTab('market');
              }}
              className="h-9 px-2 text-xs font-semibold rounded-lg bg-[rgba(255,255,255,0.12)] text-white border border-[rgba(253,230,138,0.30)] cursor-pointer"
            >
              <option value="all" className="text-[#121619] bg-white">
                كل أنواع العروض
              </option>
              <option value="rent_monthly" className="text-[#121619] bg-white">
                إيجار شهري
              </option>
              <option value="rent_yearly" className="text-[#121619] bg-white">
                إيجار سنوي
              </option>
              <option value="rent_daily" className="text-[#121619] bg-white">
                إيجار يومي / سياحي
              </option>
              <option value="sale" className="text-[#121619] bg-white">
                للبيع
              </option>
            </select>

            <select
              id="re-furnishing-filter"
              aria-label="تصفية حسب التأثيث"
              value={selectedFurnishing}
              onChange={(e) => {
                setSelectedFurnishing(e.target.value);
                setActiveTab('market');
              }}
              className="h-9 px-2 text-xs font-semibold rounded-lg bg-[rgba(255,255,255,0.12)] text-white border border-[rgba(253,230,138,0.30)] cursor-pointer"
            >
              <option value="all" className="text-[#121619] bg-white">
                كل حالات التأثيث
              </option>
              <option value="furnished" className="text-[#121619] bg-white">
                مفروش
              </option>
              <option value="semi_furnished" className="text-[#121619] bg-white">
                شبه مفروش
              </option>
              <option value="unfurnished" className="text-[#121619] bg-white">
                غير مفروش
              </option>
            </select>
          </>
        }
        quickToggles={[
          {
            id: 'rent',
            label: 'إيجار شهري',
            active: selectedListingType === 'rent_monthly',
            testId: 're-quick-rent',
            onClick: () => {
              setSelectedListingType((prev) =>
                prev === 'rent_monthly' ? 'all' : 'rent_monthly'
              );
              setActiveTab('market');
            },
          },
          {
            id: 'sale',
            label: 'للبيع',
            active: selectedListingType === 'sale',
            testId: 're-quick-sale',
            onClick: () => {
              setSelectedListingType((prev) =>
                prev === 'sale' ? 'all' : 'sale'
              );
              setActiveTab('market');
            },
          },
          {
            id: 'furnished',
            label: 'مفروش',
            active: selectedFurnishing === 'furnished',
            testId: 're-quick-furnished',
            onClick: () => {
              setSelectedFurnishing((prev) =>
                prev === 'furnished' ? 'all' : 'furnished'
              );
              setActiveTab('market');
            },
          },
          ...(currentUser?.governorate
            ? [
                {
                  id: 'mygov',
                  label: `في ${currentUser.governorate}`,
                  active: selectedGovernorate === currentUser.governorate,
                  testId: 're-quick-mygov',
                  onClick: () => {
                    setSelectedGovernorate((prev) =>
                      prev === currentUser.governorate
                        ? 'all'
                        : currentUser.governorate
                    );
                    setActiveTab('market');
                  },
                },
              ]
            : []),
        ]}
      />

      {/* Haraj-Style Emerald Full-Width Workspace */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 space-y-3">
        {/* Compact Emerald Hero Banner matching Haraj */}
        <section
          data-testid="realestate-hero"
          className="relative rounded-2xl bg-[#0E5B3A] text-white overflow-hidden"
        >
          {realEstateCover && (
            <img
              src={realEstateCover}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-10 pointer-events-none"
            />
          )}
          <div className="relative p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex-1 min-w-0 text-right space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-[#FDE68A]">
                <Building2 className="w-4 h-4" />
                <span>{siteContent.realEstateKicker}</span>
              </div>
              <h1 className="text-lg sm:text-xl font-bold leading-tight">
                {siteContent.realEstateTitle}
              </h1>
              <p className="text-xs text-emerald-50/90 leading-relaxed max-w-2xl">
                {siteContent.realEstateSubtitle}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] sm:text-xs font-semibold text-[#FDE68A] font-mono-num tabular-nums">
                <span>{activePublicAds.length} عقار نشط</span>
                <span>أول إعلان مجاني فقط</span>
                <span>
                  ثم {subscriptionEligibility.monthlyFeeYer.toLocaleString('en-US')} ر.ي لكل إعلان أو تجديد ({subscriptionEligibility.durationDays} يوماً ويُحذف تلقائياً إن لم يُجدّد)
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="min-h-[42px] px-4 sm:px-5 rounded-xl bg-[#D4A459] hover:bg-[#E0B56E] text-[#121619] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>أضف إعلان عقار جديد</span>
            </button>
          </div>

          {currentUser && !subscriptionEligibility.isAdminBypass && (
            <div
              data-testid="real-estate-subscription-banner"
              className={`relative px-4 sm:px-5 py-2 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
                subscriptionEligibility.canPublishFree
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                  : 'bg-[#FDF8EE] border-[#E6CE9A] text-[#5B4636]'
              }`}
            >
              <span className="font-semibold">
                {subscriptionEligibility.canPublishFree
                  ? `رصيدك المتاح: إعلانك العقاري الأول مجاني بالكامل. بعد ذلك رسوم كل إعلان أو تجديد ${subscriptionEligibility.monthlyFeeYer.toLocaleString('en-US')} ر.ي لمدة ${subscriptionEligibility.durationDays} يوماً (يُحذف تلقائياً إن لم يُجدّد).`
                  : `تم استخدام الإعلان العقاري المجاني الأول — رسوم نشر الإعلان الجديد أو تجديده ${subscriptionEligibility.monthlyFeeYer.toLocaleString('en-US')} ر.ي لكل إعلان من المحفظة أو بحوالة (مدة ${subscriptionEligibility.durationDays} يوماً ويُحذف تلقائياً إن لم يُجدّد).`}
              </span>
              <span className="font-bold font-mono-num tabular-nums text-[#0E5B3A]">
                رصيدك: {formatYER(currentUser.walletBalance || 0)}
              </span>
            </div>
          )}
        </section>

        <InterfacePromoBanners
          config={config}
          placement="real_estate"
          onNavigateSection={onNavigateSection}
          compact
        />

        {/* Compact Horizontal Categories, Listing Types & Popular Regions Bar */}
        <RealEstateSidebar
          categoryCounts={categoryCounts}
          listingTypeCounts={listingTypeCounts}
          totalActiveCount={activePublicAds.length}
          selectedCategory={selectedCategory}
          onSelectCategory={(cat) => {
            setSelectedCategory(cat);
            setActiveTab('market');
          }}
          selectedListingType={selectedListingType}
          onSelectListingType={(type) => {
            setSelectedListingType(type);
            setActiveTab('market');
          }}
          governorateCounts={governorateCounts}
          selectedGov={selectedGovernorate}
          onSelectGov={(gov) => {
            setSelectedGovernorate(gov);
            setActiveTab('market');
          }}
          onAddAd={handleOpenCreateModal}
          onNavigateSection={onNavigateSection}
          subscriptionFeeYer={subscriptionEligibility.monthlyFeeYer}
          subscriptionDays={subscriptionEligibility.durationDays}
        />

        {/* Success Alert Banner */}
        {actionSuccessMessage && (
          <div className="bg-emerald-50 border border-emerald-300 text-emerald-800 p-4 rounded-xl flex items-center justify-between shadow-sm animate-fade-in">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
              <p className="text-sm font-semibold">{actionSuccessMessage}</p>
            </div>
            <button
              type="button"
              aria-label="إغلاق التنبيه"
              onClick={() => setActionSuccessMessage(null)}
              className="text-emerald-600 hover:text-emerald-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Navigation Tabs & Layout Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DFD7]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('market')}
              className={`flex items-center gap-2 px-4 sm:px-5 py-3 font-bold text-sm border-b-2 transition-colors cursor-pointer ${
                activeTab === 'market'
                  ? 'border-[#0E7C5B] text-[#0E7C5B]'
                  : 'border-transparent text-[#6B7280] hover:text-[#121619]'
              }`}
            >
              <Home className="w-4 h-4" />
              <span>عقارات للإيجار والاستثمار ({activePublicAds.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  onOpenAuth();
                  return;
                }
                setActiveTab('my_ads');
              }}
              className={`flex items-center gap-2 px-4 sm:px-5 py-3 font-bold text-sm border-b-2 transition-colors cursor-pointer ${
                activeTab === 'my_ads'
                  ? 'border-[#0E7C5B] text-[#0E7C5B]'
                  : 'border-transparent text-[#6B7280] hover:text-[#121619]'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>إعلاناتي العقارية ({userAds.length})</span>
            </button>
          </div>

          {activeTab === 'market' && allowVisitorLayoutSwitch && (
            <div
              className="inline-flex items-center gap-1 p-1 mb-1 rounded-xl border border-[#E2DFD7] bg-white"
              role="group"
              aria-label="نمط عرض العقارات"
            >
              {REAL_ESTATE_LAYOUT_PRESETS.map((preset) => {
                const isActive = activeReLayout === preset.id;
                const Icon =
                  preset.id === 'split_showcase'
                    ? Columns
                    : preset.id === 'comparison_rows'
                      ? Table2
                      : LayoutGrid;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setVisitorReLayout(preset.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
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

        {/* Tab 1: Market Ads View */}
        {activeTab === 'market' && (
          <div className="space-y-4">
            {/* Haraj-Style Latest Properties Toolbar */}
            <div className="bg-white border border-[#E2DFD7] rounded-2xl px-3 sm:px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm sm:text-base font-bold text-[#121619]">
                  أحدث العقارات
                </h2>
                <span className="text-xs font-mono-num tabular-nums text-[#6B7280]">
                  · {filteredMarketAds.length} نتيجة
                </span>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={handleNearbyFilter}
                  disabled={nearbyBusy}
                  className="min-h-[36px] px-2.5 sm:px-3 py-1 rounded-xl border border-[#E2DFD7] bg-[#FAF9F5] text-[11px] sm:text-xs font-semibold text-[#374151] hover:border-[#0E5B3A]/50 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Navigation className="w-3.5 h-3.5 text-[#0E5B3A]" />
                  <span>{nearbyBusy ? 'جاري التحديد...' : 'القريب'}</span>
                </button>

                <button
                  type="button"
                  data-testid="real-estate-favorites-toggle"
                  aria-pressed={onlyFavorites}
                  onClick={() => setOnlyFavorites((v) => !v)}
                  className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-xl border text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                    onlyFavorites
                      ? 'bg-[#FEF2F2] border-[#DC2626] text-[#B91C1C]'
                      : 'bg-[#FAF9F5] border-[#E2DFD7] text-[#374151] hover:border-[#DC2626]/50'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      onlyFavorites ? 'fill-current text-[#DC2626]' : ''
                    }`}
                  />
                  <span>المفضلة</span>
                  <span className="font-mono-num tabular-nums">
                    ({favoriteIds.length})
                  </span>
                </button>

                <select
                  aria-label="العملة المعروضة في العقارات"
                  value={displayCurrency}
                  onChange={(e) => {
                    const next = e.target.value as SupportedCurrencyCode;
                    setDisplayCurrency(next);
                    onChangeCurrency?.(next);
                  }}
                  className="min-h-[36px] px-2 py-1 rounded-xl border border-[#E2DFD7] bg-[#FAF9F5] text-[11px] sm:text-xs font-semibold text-[#121619] cursor-pointer shrink-0"
                >
                  {SUPPORTED_CURRENCY_CODES.map((code) => (
                    <option key={code} value={code}>
                      {CURRENCY_META[code].shortAr}
                    </option>
                  ))}
                </select>

                <div
                  className="inline-flex items-center gap-0.5 p-0.5 rounded-xl border border-[#E2DFD7] bg-[#FAF9F5] shrink-0"
                  role="group"
                  aria-label="عرض قائمة أو شبكة"
                >
                  <button
                    type="button"
                    aria-label="عرض قائمة"
                    aria-pressed={harajViewMode === 'list'}
                    onClick={() => {
                      setHarajViewMode('list');
                      setVisitorReLayout('split_showcase');
                    }}
                    className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
                      harajViewMode === 'list' && activeReLayout !== 'comparison_rows'
                        ? 'bg-[#0E5B3A] text-white'
                        : 'text-[#4B5563]'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="عرض شبكة"
                    aria-pressed={harajViewMode === 'grid'}
                    onClick={() => {
                      setHarajViewMode('grid');
                      setVisitorReLayout('property_grid');
                    }}
                    className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
                      harajViewMode === 'grid' && activeReLayout !== 'comparison_rows'
                        ? 'bg-[#0E5B3A] text-white'
                        : 'text-[#4B5563]'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Ads View (Admin + Visitor Controlled) */}
            {filteredMarketAds.length === 0 ? (
              <div className="bg-white rounded-2xl p-12 text-center border border-[#E2DFD7] space-y-3">
                <Building2 className="w-12 h-12 text-[#6B7280] mx-auto" />
                <h3 className="text-lg font-bold text-[#121619]">
                  {onlyFavorites
                    ? 'لا توجد عقارات في المفضلة بعد'
                    : 'لا توجد إعلانات عقارية مطابقة حالياً'}
                </h3>
                <p className="text-sm text-[#4B5563] max-w-md mx-auto">
                  جرب تغيير التصنيف أو المحافظة، أو كن أول من يضيف إعلاناً لهذا
                  النوع من العقارات.
                </p>
                <button
                  type="button"
                  onClick={handleOpenCreateModal}
                  className="mt-2 inline-flex items-center gap-2 bg-[#0E7C5B] text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:bg-[#0b6348] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>نشر إعلان عقار الآن</span>
                </button>
              </div>
            ) : activeReLayout === 'comparison_rows' ? (
              <div
                data-testid="realestate-layout-comparison_rows"
                className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden"
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-sm border-collapse min-w-[740px]">
                    <thead className="bg-[#F7F6F2] text-xs font-bold text-[#4B5563] border-b border-[#E2DFD7]">
                      <tr>
                        <th className="py-3 px-4">العقار والموقع</th>
                        <th className="py-3 px-3">الفئة والعرض</th>
                        <th className="py-3 px-3">المواصفات</th>
                        <th className="py-3 px-3">السعر</th>
                        <th className="py-3 px-4 text-left">إجراءات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2DFD7]">
                      {filteredMarketAds.map((ad) => {
                        const specsSummary = formatRealEstateSpecsSummary(ad);
                        const firstImage = ad.images[0] || '';
                        return (
                          <tr
                            key={ad.id}
                            className="hover:bg-[#F7F6F2]/60 transition-colors"
                          >
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <div className="w-16 h-12 rounded-lg bg-[#EFECE4] overflow-hidden shrink-0">
                                  {firstImage ? (
                                    <img
                                      src={sanitizeSafeMediaUrl(firstImage, '/src/assets/images/hero_yemen_commerce_1794956798825.jpg')}
                                      alt={ad.title}
                                      referrerPolicy="no-referrer"
                                      onError={(e) => {
                                        const img = e.currentTarget;
                                        if (!img.dataset.fbApplied) {
                                          img.dataset.fbApplied = '1';
                                          img.src = '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';
                                        }
                                      }}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center text-[#0E7C5B]">
                                      <Building2 className="w-5 h-5" />
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-[#121619] line-clamp-1">
                                    {ad.title}
                                  </div>
                                  <div className="text-xs text-[#6B7280] flex items-center gap-1 mt-0.5">
                                    <MapPin className="w-3 h-3 text-[#0E7C5B] shrink-0" />
                                    <span>
                                      {ad.governorate} · {ad.district}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-xs">
                              <div className="font-bold text-[#121619]">
                                {REAL_ESTATE_CATEGORY_LABELS[ad.category]}
                              </div>
                              <div className="text-[#0E7C5B] font-semibold">
                                {REAL_ESTATE_LISTING_TYPE_LABELS[ad.listingType]}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-xs text-[#4B5563]">
                              {specsSummary || 'تفاصيل متكاملة بالمعاينة'}
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-extrabold font-mono-num tabular-nums text-[#0E7C5B]">
                                {formatYER(ad.price)}
                              </div>
                              {ad.periodLabel && (
                                <div className="text-[11px] text-[#6B7280]">
                                  / {ad.periodLabel}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-left">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenDetailModal(ad)}
                                  className="px-3 py-1.5 rounded-lg bg-[#0E7C5B] text-white text-xs font-bold cursor-pointer"
                                >
                                  التفاصيل
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onBookTransportForProperty?.(ad)}
                                  className="px-2.5 py-1.5 rounded-lg border border-[#E2DFD7] text-xs font-bold text-[#121619] hover:border-[#0E7C5B] cursor-pointer"
                                >
                                  نقل
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : activeReLayout === 'split_showcase' ? (
              <div
                data-testid="realestate-layout-split_showcase"
                className="flex flex-col gap-3"
              >
                {filteredMarketAds.map((ad) => {
                  const specsSummary = formatRealEstateSpecsSummary(ad);
                  const firstImage = ad.images[0] || '';
                  const isFav = favoriteIds.includes(ad.id);
                  const priceInfo = formatRealEstatePrice(
                    ad.price,
                    displayCurrency,
                    config.currencyConfig
                  );
                  const shortCode = getRealEstateShortCode(ad);
                  const fresh = isListingFresh(ad.createdAt);
                  return (
                    <article
                      key={ad.id}
                      onClick={() => handleOpenDetailModal(ad)}
                      className="cv-auto bg-white border border-[#E2DFD7] rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-stretch justify-between gap-3.5 hover:border-[#0E5B3A]/60 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <div className="relative w-28 h-24 sm:w-36 sm:h-28 rounded-xl bg-[#EFECE4] overflow-hidden shrink-0">
                          {firstImage ? (
                            <img
                              src={sanitizeSafeMediaUrl(firstImage, '/src/assets/images/hero_yemen_commerce_1794956798825.jpg')}
                              alt={ad.title}
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (!img.dataset.fbApplied) {
                                  img.dataset.fbApplied = '1';
                                  img.src = '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';
                                }
                              }}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              loading="lazy"
                              decoding="async"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-[#0E5B3A] p-2">
                              <Building2 className="w-7 h-7 opacity-70" />
                              <span className="text-[10px] font-bold">{ad.governorate}</span>
                            </div>
                          )}
                          {ad.images.length > 0 && (
                            <span className="absolute bottom-1.5 right-1.5 bg-[#121619]/75 text-white text-[10px] font-mono-num tabular-nums px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                              <Camera className="w-3 h-3" />
                              {ad.images.length}
                            </span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="text-[11px] text-[#6B7280] flex flex-wrap items-center gap-x-1.5">
                            {fresh && (
                              <>
                                <span className="font-bold text-[#0E5B3A]">جديد</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span className="font-semibold text-[#9A6F22]">
                              {REAL_ESTATE_LISTING_TYPE_LABELS[ad.listingType]}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{REAL_ESTATE_CATEGORY_LABELS[ad.category]}</span>
                            <span aria-hidden="true">·</span>
                            <span dir="ltr" className="font-mono-num inline-block">{shortCode}</span>
                          </div>
                          <h3 className="font-bold text-sm sm:text-base text-[#121619] line-clamp-1">
                            {ad.title}
                          </h3>
                          <p className="text-xs text-[#4B5563] line-clamp-1">
                            {specsSummary || ad.description}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6B7280]">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[#0E5B3A]" />
                              {ad.governorate} · {ad.district}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatRelativeTimeAr(ad.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 border-t sm:border-t-0 pt-2.5 sm:pt-0 border-[#E2DFD7]">
                        <div className="sm:text-left">
                          <div className="text-base sm:text-lg font-bold font-mono-num tabular-nums text-[#0E5B3A] whitespace-nowrap">
                            {priceInfo.primary}
                          </div>
                          {ad.periodLabel && (
                            <div className="text-[10px] text-[#6B7280]">/ {ad.periodLabel}</div>
                          )}
                          {priceInfo.secondary && (
                            <div className="text-[10px] font-mono-num tabular-nums text-[#6B7280]">
                              ≈ {priceInfo.secondary}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-[#4B5563]">
                            <span
                              className={`w-6 h-6 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${getSellerAvatarTone(ad.publisherId)}`}
                            >
                              {getSellerInitials(ad.publisherName)}
                            </span>
                          </span>
                          <button
                            type="button"
                            aria-label={isFav ? `إزالة ${ad.title} من المفضلة` : `حفظ ${ad.title} في المفضلة`}
                            aria-pressed={isFav}
                            onClick={(e) => handleToggleFav(ad.id, e)}
                            className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer ${
                              isFav
                                ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#DC2626]'
                                : 'bg-[#FAF9F5] border-[#E2DFD7] text-[#6B7280] hover:text-[#DC2626]'
                            }`}
                          >
                            <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onBookTransportForProperty?.(ad);
                            }}
                            className="h-9 px-2.5 rounded-xl border border-[#E2DFD7] text-[11px] font-bold text-[#0E5B3A] inline-flex items-center gap-1 cursor-pointer hover:bg-[#ECFDF5]"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>نقل</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div
                data-testid="realestate-layout-property_grid"
                className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4"
              >
                {filteredMarketAds.map((ad) => {
                  const specsSummary = formatRealEstateSpecsSummary(ad);
                  const firstImage = ad.images[0] || '';

                  return (
                    <article
                      key={ad.id}
                      className="cv-auto bg-white rounded-2xl overflow-hidden border border-[#E2DFD7] transition-all flex flex-col group"
                    >
                      {/* Image & Badges */}
                      <div className="relative aspect-[16/10] bg-[#EFECE4] overflow-hidden">
                        {firstImage ? (
                          <img
                            src={sanitizeSafeMediaUrl(firstImage, '/src/assets/images/hero_yemen_commerce_1794956798825.jpg')}
                            alt={ad.title}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (!img.dataset.fbApplied) {
                                img.dataset.fbApplied = '1';
                                img.src = '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';
                              }
                            }}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            loading="lazy"
                            decoding="async"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#0E7C5B]">
                            <Building2 className="w-11 h-11 opacity-80" />
                            <span className="text-xs font-bold text-[#4B5563]">
                              {REAL_ESTATE_CATEGORY_LABELS[ad.category]} · {ad.governorate}
                            </span>
                          </div>
                        )}
                        <div className="absolute top-3 right-3 flex flex-wrap gap-1.5">
                          <span className="bg-[#0E7C5B] text-white text-xs font-bold px-2.5 py-1 rounded-lg">
                            {REAL_ESTATE_CATEGORY_LABELS[ad.category]}
                          </span>
                          <span className="bg-[#D4A459] text-[#121619] text-xs font-bold px-2.5 py-1 rounded-lg">
                            {REAL_ESTATE_LISTING_TYPE_LABELS[ad.listingType]}
                          </span>
                        </div>

                        {ad.videoUrl && (
                          <div className="absolute bottom-3 right-3 bg-black/60 text-white text-xs px-2 py-1 rounded-md backdrop-blur-sm flex items-center gap-1">
                            <Video className="w-3.5 h-3.5 text-amber-400" />
                            <span>فيديو متاح</span>
                          </div>
                        )}

                        <div className="absolute bottom-3 left-3 bg-black/60 text-white text-xs px-2 py-1 rounded-md backdrop-blur-sm flex items-center gap-1">
                          <ImagePlus className="w-3.5 h-3.5 text-white" />
                          <span>{ad.images.length} صور</span>
                        </div>
                      </div>

                      {/* Content */}
                      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1 text-xs text-[#6B7280] font-medium">
                              <MapPin className="w-3.5 h-3.5 text-[#0E7C5B] flex-shrink-0" />
                              <span className="truncate">
                                {ad.governorate} · {ad.district}
                              </span>
                            </div>
                            <span className="text-[11px] text-[#6B7280]">
                              {new Date(ad.createdAt).toLocaleDateString('ar-YE')}
                            </span>
                          </div>

                          <h3 className="font-bold text-base text-[#121619] group-hover:text-[#0E7C5B] transition-colors line-clamp-1">
                            {ad.title}
                          </h3>

                          {specsSummary && (
                            <p className="text-xs text-[#4B5563] bg-[#F7F6F2] py-1.5 px-2.5 rounded-lg font-medium">
                              {specsSummary}
                            </p>
                          )}

                          <p className="text-xs text-[#6B7280] line-clamp-2 leading-relaxed">
                            {ad.description}
                          </p>
                        </div>

                        {/* Price & Actions */}
                        <div className="pt-3 border-t border-[#E2DFD7] space-y-3">
                          <div className="flex items-baseline justify-between">
                            <div>
                              <span className="text-lg font-extrabold font-mono-num tabular-nums text-[#0E7C5B]">
                                {formatYER(ad.price)}
                              </span>
                              {ad.periodLabel && (
                                <span className="text-xs text-[#6B7280] mr-1">
                                  / {ad.periodLabel}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleOpenDetailModal(ad)}
                              className="w-full bg-[#F7F6F2] border border-[#E2DFD7] hover:border-[#0E7C5B] text-[#121619] text-xs font-bold py-2.5 px-3 rounded-xl transition-colors text-center cursor-pointer"
                            >
                              عرض التفاصيل
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (onBookTransportForProperty) {
                                  onBookTransportForProperty(ad);
                                }
                              }}
                              className="w-full bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#0E7C5B] text-xs font-bold py-2.5 px-2 rounded-xl transition-colors flex items-center justify-center gap-1 border border-[#A7F3D0] cursor-pointer"
                            >
                              <Truck className="w-3.5 h-3.5 text-[#0E7C5B]" />
                              <span className="truncate">اطلب دينا / نقل</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: My Real Estate Ads */}
        {activeTab === 'my_ads' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200">
              <div>
                <h2 className="text-base font-bold text-slate-800">
                  إعلاناتك المسجلة على المنصة
                </h2>
                <p className="text-xs text-slate-500">
                  يمكنك متابعة حالة الاعتماد، طلب التجديد بعد انتهاء المدة، أو
                  إنهاء الإعلان بعد التأجير.
                </p>
              </div>
              <button
                onClick={handleOpenCreateModal}
                className="inline-flex items-center gap-2 bg-[#0E7C5B] text-white text-xs font-bold px-4 py-2.5 rounded-xl hover:bg-[#0b6348]"
              >
                <Plus className="w-4 h-4" />
                <span>إعلان جديد</span>
              </button>
            </div>

            {userAds.length === 0 ? (
              <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 space-y-3">
                <Building2 className="w-12 h-12 text-slate-300 mx-auto" />
                <h3 className="text-base font-bold text-slate-700">
                  لم تقم بنشر أي إعلان عقاري حتى الآن
                </h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  انشر شقتك أو محلك أو مخزنك الآن ليصل إلى آلاف الباحثين في مدينتك.
                </p>
                <button
                  onClick={handleOpenCreateModal}
                  className="inline-flex items-center gap-2 bg-[#0E7C5B] text-white px-5 py-2.5 rounded-xl text-xs font-bold"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة إعلاني الأول</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {userAds.map((ad) => {
                  const isExpired = isRealEstateAdExpired(ad);
                  return (
                    <div
                      key={ad.id}
                      className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-4 items-start md:items-center justify-between"
                    >
                      <div className="flex items-start gap-4 flex-1">
                        {ad.images[0] ? (
                          <img
                            src={sanitizeSafeMediaUrl(ad.images[0], '/src/assets/images/hero_yemen_commerce_1794956798825.jpg')}
                            alt={ad.title}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (!img.dataset.fbApplied) {
                                img.dataset.fbApplied = '1';
                                img.src = '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';
                              }
                            }}
                            className="w-24 h-24 object-cover rounded-xl border border-slate-100 flex-shrink-0"
                          />
                        ) : (
                          <div className="w-24 h-24 rounded-xl border border-slate-200 bg-emerald-50/70 flex flex-col items-center justify-center text-[#0E7C5B] flex-shrink-0">
                            <Building2 className="w-8 h-8" />
                          </div>
                        )}
                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-extrabold text-[#0E7C5B]">
                              #{ad.trackingCode}
                            </span>
                            <span className="bg-slate-100 text-slate-700 text-[11px] font-bold px-2 py-0.5 rounded">
                              {REAL_ESTATE_CATEGORY_LABELS[ad.category]}
                            </span>
                            {/* Status badge */}
                            {ad.status === 'pending_payment_approval' && (
                              <span className="bg-amber-100 text-amber-800 text-[11px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                <span>بانتظار موافقة الإدارة على الحوالة</span>
                              </span>
                            )}
                            {ad.status === 'active' && !isExpired && (
                              <span className="bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>نشط ومنشور</span>
                              </span>
                            )}
                            {(ad.status === 'expired' || isExpired) && (
                              <span className="bg-red-100 text-red-800 text-[11px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                                <AlertCircle className="w-3 h-3" />
                                <span>منتهي الصلاحية</span>
                              </span>
                            )}
                            {ad.status === 'rejected' && (
                              <span className="bg-rose-100 text-rose-800 text-[11px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                                <Ban className="w-3 h-3" />
                                <span>مرفوض من الإدارة</span>
                              </span>
                            )}
                            {ad.status === 'terminated' && (
                              <span className="bg-slate-100 text-slate-600 text-[11px] font-bold px-2 py-0.5 rounded">
                                تم الإنهاء (مؤجر)
                              </span>
                            )}
                          </div>

                          <h4 className="font-bold text-sm text-slate-900">
                            {ad.title}
                          </h4>
                          <p className="text-xs text-slate-500">
                            {ad.governorate} · {ad.district} ·{' '}
                            <span className="font-bold text-emerald-700">
                              {formatYER(ad.price)} {ad.periodLabel || ''}
                            </span>
                          </p>

                          {/* Remittance & Expiration Info */}
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 pt-1">
                            <span>
                              {ad.feePaymentReference === 'FREE-FIRST-AD'
                                ? 'الباقة: إعلان أول مجاني بالكامل'
                                : ad.feePaymentReference?.startsWith('SUB-ACTIVE-')
                                  ? 'الباقة: ضمن اشتراك العقارات النشط'
                                  : ad.feePaymentReference?.startsWith('ADMIN-')
                                    ? 'الباقة: نشر مباشر من الإدارة'
                                    : `الحوالة: ${WALLET_LABELS[ad.feeWalletProvider]} (مرجع: ${ad.feePaymentReference})`}
                            </span>
                            {ad.expiresAt && (
                              <span>
                                تاريخ الانتهاء:{' '}
                                {new Date(ad.expiresAt).toLocaleDateString(
                                  'ar-YE'
                                )}
                              </span>
                            )}
                            {ad.rejectionReason && (
                              <span className="text-red-600 font-semibold">
                                سبب الرفض: {ad.rejectionReason}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap md:flex-col items-stretch gap-2 w-full md:w-40 flex-shrink-0">
                        <button
                          onClick={() => handleOpenDetailModal(ad)}
                          className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold py-2 px-3 rounded-lg text-center"
                        >
                          معاينة
                        </button>

                        {(ad.status === 'expired' || isExpired) && (
                          <button
                            onClick={() => {
                              setRenewingAd(ad);
                              setRenewRef('');
                              setRenewReceipt('');
                              setRenewError(null);
                            }}
                            className="flex-1 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold py-2 px-3 rounded-lg flex items-center justify-center gap-1 shadow-sm"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>تجديد الإعلان</span>
                          </button>
                        )}

                        {ad.status === 'active' && !isExpired && confirmTerminateId === ad.id && (
                          <div className="flex flex-col gap-1.5 bg-rose-50 border border-rose-200 p-2 rounded-lg">
                            <span className="text-[11px] font-bold text-rose-800 text-center">
                              تأكيد إنهاء الإعلان؟
                            </span>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onTerminateAd(ad.id);
                                  setConfirmTerminateId(null);
                                }}
                                className="flex-1 bg-rose-600 text-white text-[11px] font-bold py-1.5 rounded cursor-pointer"
                              >
                                نعم، إنهاء
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmTerminateId(null)}
                                className="flex-1 bg-white border border-slate-200 text-slate-700 text-[11px] font-semibold py-1.5 rounded cursor-pointer"
                              >
                                تراجع
                              </button>
                            </div>
                          </div>
                        )}

                        {ad.status === 'active' && !isExpired && confirmTerminateId !== ad.id && (
                          <button
                            type="button"
                            onClick={() => setConfirmTerminateId(ad.id)}
                            className="flex-1 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 text-xs font-medium py-2 px-3 rounded-lg border border-slate-200 cursor-pointer"
                          >
                            إنهاء (تم التأجير)
                          </button>
                        )}

                        {onDeleteAd &&
                          (ad.status === 'terminated' ||
                            ad.status === 'rejected') &&
                          confirmDeleteId === ad.id && (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteAd(ad.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="flex-1 bg-rose-600 text-white text-[11px] font-bold py-1.5 rounded cursor-pointer"
                              >
                                تأكيد الحذف
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="flex-1 bg-slate-100 text-slate-700 text-[11px] font-semibold py-1.5 rounded cursor-pointer"
                              >
                                تراجع
                              </button>
                            </div>
                          )}

                        {onDeleteAd &&
                          (ad.status === 'terminated' ||
                            ad.status === 'rejected') &&
                          confirmDeleteId !== ad.id && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(ad.id)}
                              className="text-xs text-rose-600 hover:underline py-1 cursor-pointer"
                            >
                              حذف الإعلان
                            </button>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selectedAdForDetail && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedAdForDetail.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedAdForDetail(null);
          }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            ref={detailScrollRef}
            className="bg-white rounded-3xl max-w-3xl w-full max-h-[92dvh] overflow-y-auto overscroll-contain shadow-2xl border border-slate-100 my-4"
          >
            {/* Modal Header */}
            <div className="sticky top-0 bg-white/95 backdrop-blur-md px-6 py-4 border-b border-slate-100 flex items-center justify-between z-10">
              <div className="flex items-center gap-2">
                <span className="bg-[#0E7C5B] text-white text-xs font-bold px-2.5 py-1 rounded-lg">
                  {REAL_ESTATE_CATEGORY_LABELS[selectedAdForDetail.category]}
                </span>
                <span className="bg-[#D4A459] text-slate-900 text-xs font-bold px-2.5 py-1 rounded-lg">
                  {
                    REAL_ESTATE_LISTING_TYPE_LABELS[
                      selectedAdForDetail.listingType
                    ]
                  }
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggleFav(selectedAdForDetail.id)}
                  aria-label="حفظ في المفضلة"
                  className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      favoriteIds.includes(selectedAdForDetail.id)
                        ? 'fill-current text-[#DC2626]'
                        : 'text-slate-600'
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareAd(selectedAdForDetail)}
                  aria-label="نسخ رابط العقار"
                  className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="إغلاق تفاصيل العقار"
                  onClick={() => setSelectedAdForDetail(null)}
                  className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {/* Media Gallery / Video Viewer */}
              <div className="space-y-3">
                <div className="relative h-56 sm:h-64 bg-slate-950 rounded-2xl overflow-hidden flex items-center justify-center">
                  {showDetailVideo && selectedAdForDetail.videoUrl ? (
                    <SocialVideoPlayer
                      url={selectedAdForDetail.videoUrl}
                      title="فيديو الإعلان العقاري"
                      autoPlay
                      compact
                    />
                  ) : selectedAdForDetail.images[activeDetailPhotoIndex] ? (
                    <img
                      src={sanitizeSafeMediaUrl(selectedAdForDetail.images[activeDetailPhotoIndex], '/src/assets/images/hero_yemen_commerce_1794956798825.jpg')}
                      alt={selectedAdForDetail.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (!img.dataset.fbApplied) {
                          img.dataset.fbApplied = '1';
                          img.src = '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';
                        }
                      }}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-emerald-200 bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950">
                      <Building2 className="w-16 h-16 opacity-80 text-[#D4A459]" />
                      <span className="text-sm font-bold text-white">
                        {REAL_ESTATE_CATEGORY_LABELS[selectedAdForDetail.category]} · {selectedAdForDetail.governorate}
                      </span>
                      <span className="text-xs text-slate-300">
                        لم يرفق المعلن صوراً إضافية بعد
                      </span>
                    </div>
                  )}

                  {selectedAdForDetail.videoUrl && (
                    <button
                      onClick={() => setShowDetailVideo(!showDetailVideo)}
                      className={`absolute bottom-4 left-4 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-lg backdrop-blur-md transition-all ${
                        showDetailVideo
                          ? 'bg-[#0E7C5B] text-white'
                          : 'bg-black/70 hover:bg-black/90 text-amber-300'
                      }`}
                    >
                      {showDetailVideo ? (
                        <>
                          <ImagePlus className="w-4 h-4" />
                          <span>عرض الصور</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 text-amber-400 fill-amber-400" />
                          <span>تشغيل فيديو العقار</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {/* Thumbnails row */}
                {selectedAdForDetail.images.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {selectedAdForDetail.images.map((img, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          setActiveDetailPhotoIndex(idx);
                          setShowDetailVideo(false);
                        }}
                        className={`w-16 h-16 rounded-xl overflow-hidden flex-shrink-0 border-2 transition-all ${
                          !showDetailVideo && activeDetailPhotoIndex === idx
                            ? 'border-[#0E7C5B] scale-105'
                            : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={sanitizeSafeMediaUrl(img, '/src/assets/images/hero_yemen_commerce_1794956798825.jpg')}
                          alt="صورة مصغرة"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const el = e.currentTarget;
                            if (!el.dataset.fbApplied) {
                              el.dataset.fbApplied = '1';
                              el.src = '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';
                            }
                          }}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Title, Location & Price */}
              <div className="space-y-3 pb-4 border-b border-slate-100">
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                  <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                    {selectedAdForDetail.title}
                  </h2>
                  <div className="text-right">
                    <span className="text-2xl font-black text-[#0E7C5B]">
                      {formatYER(selectedAdForDetail.price)}
                    </span>
                    {selectedAdForDetail.periodLabel && (
                      <span className="text-xs text-slate-500 mr-1.5 font-bold">
                        / {selectedAdForDetail.periodLabel}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium">
                  <MapPin className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span>
                    {selectedAdForDetail.governorate} ·{' '}
                    {selectedAdForDetail.district} ·{' '}
                    {selectedAdForDetail.address}
                  </span>
                </div>
              </div>

              {/* Specs Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <div className="space-y-1">
                  <span className="text-[11px] text-slate-500 font-medium">
                    المساحة
                  </span>
                  <p className="font-bold text-sm text-slate-800">
                    {selectedAdForDetail.areaSquareMeters
                      ? `${selectedAdForDetail.areaSquareMeters} م²`
                      : selectedAdForDetail.areaLocalMeasure || 'غير محدد'}
                  </p>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] text-slate-500 font-medium">
                    الغرف
                  </span>
                  <p className="font-bold text-sm text-slate-800">
                    {selectedAdForDetail.roomsCount
                      ? `${selectedAdForDetail.roomsCount} غرف`
                      : '—'}
                  </p>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] text-slate-500 font-medium">
                    دورات المياه
                  </span>
                  <p className="font-bold text-sm text-slate-800">
                    {selectedAdForDetail.bathroomsCount
                      ? `${selectedAdForDetail.bathroomsCount} حمام`
                      : '—'}
                  </p>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] text-slate-500 font-medium">
                    التأثيث
                  </span>
                  <p className="font-bold text-sm text-slate-800">
                    {selectedAdForDetail.furnishingStatus
                      ? REAL_ESTATE_FURNISHING_LABELS[
                          selectedAdForDetail.furnishingStatus
                        ]
                      : '—'}
                  </p>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-2">
                <h4 className="font-bold text-sm text-slate-900">
                  تفاصيل العقار
                </h4>
                <p className="text-sm text-slate-600 whitespace-pre-line leading-relaxed bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  {selectedAdForDetail.description}
                </p>
              </div>

              {/* Amenities */}
              {selectedAdForDetail.amenities.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-bold text-sm text-slate-900">
                    المميزات والخدمات المتاحة
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedAdForDetail.amenities.map((item, idx) => (
                      <span
                        key={idx}
                        className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold px-3 py-1.5 rounded-xl flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{item}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Location & Map Links */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <h4 className="font-bold text-xs text-slate-700">
                    موقع العقار الدقيق
                  </h4>
                  <p className="text-xs text-slate-500">
                    {selectedAdForDetail.address} ({selectedAdForDetail.district}
                    ، {selectedAdForDetail.governorate})
                  </p>
                </div>
                {selectedAdForDetail.lat && selectedAdForDetail.lng && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${selectedAdForDetail.lat},${selectedAdForDetail.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 bg-white border border-slate-300 hover:border-emerald-600 text-slate-700 hover:text-emerald-700 text-xs font-bold px-3 py-2 rounded-xl transition-all shadow-sm"
                  >
                    <Compass className="w-4 h-4 text-emerald-600" />
                    <span>عرض الموقع على Google Maps</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              {/* Integration CTA: Transport & Craftsmen */}
              <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Truck className="w-5 h-5 text-[#0E7C5B]" />
                    <h4 className="font-extrabold text-sm text-[#0E7C5B]">
                      نقل العفش أو طلب فني صيانة ومعاينة لهذا العقار
                    </h4>
                  </div>
                  <p className="text-xs text-slate-600">
                    اطلب دينا/نقل مباشر فوراً أو استدعِ فني سباكة/كهرباء/نجارة معتمد من قسم الحرفيين.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (onBookTransportForProperty) {
                        onBookTransportForProperty(selectedAdForDetail);
                        setSelectedAdForDetail(null);
                      }
                    }}
                    className="bg-[#0E7C5B] hover:bg-[#0b6348] text-white text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>طلب وسيلة نقل</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  {onRequestCraftsmanService && (
                    <button
                      type="button"
                      onClick={() => {
                        onRequestCraftsmanService({
                          title: `فحص / صيانة أو نقل أثاث لعقار: ${selectedAdForDetail.title}`,
                          description: `طلب خدمة فنية أو تجهيز/صيانة لعقار (${selectedAdForDetail.trackingCode}) في ${selectedAdForDetail.governorate} - ${selectedAdForDetail.district}`,
                          governorate: selectedAdForDetail.governorate,
                          district: selectedAdForDetail.district,
                          address: selectedAdForDetail.address,
                          sourceLabel: 'العقارات',
                        });
                        setSelectedAdForDetail(null);
                      }}
                      className="bg-[#121619] hover:bg-[#232A2F] text-white text-xs font-bold px-3.5 py-2.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Wrench className="w-3.5 h-3.5 text-[#D4A459]" />
                      <span>طلب فني صيانة أو نقل أثاث</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Publisher Contact Bar */}
              <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-emerald-100 text-[#0E7C5B] flex items-center justify-center font-bold text-lg">
                    {selectedAdForDetail.publisherName.charAt(0)}
                  </div>
                  <div>
                    <h5 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                      <span>{selectedAdForDetail.publisherName}</span>
                      {selectedAdForDetail.verified && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-[#0E7C5B] text-[10px] font-bold">
                          <BadgeCheck className="w-3 h-3" />
                          عقار موثق
                        </span>
                      )}
                    </h5>
                    <p className="text-xs text-slate-500">
                      معلن موثق في كنز اليمن
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <a
                    href={`tel:${normalizeYemeniPhone(selectedAdForDetail.publisherPhone)}`}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold px-4 py-3 rounded-xl transition-colors"
                  >
                    <Phone className="w-4 h-4 text-emerald-700" />
                    <span>اتصال: {selectedAdForDetail.publisherPhone}</span>
                  </a>
                  <a
                    href={`https://wa.me/967${selectedAdForDetail.publisherPhone.replace(/^0+/, '')}?text=${encodeURIComponent(
                      `مرحباً، أستفسر عن إعلانك العقاري في كنز اليمن: "${selectedAdForDetail.title}" (كود: ${selectedAdForDetail.trackingCode})`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-3 rounded-xl transition-colors shadow-sm"
                  >
                    <span>واتساب</span>
                  </a>
                  {onReportContent && (
                    <button
                      type="button"
                      data-testid="real-estate-report-btn"
                      onClick={() => {
                        if (!currentUser) {
                          setSelectedAdForDetail(null);
                          onOpenAuth();
                          return;
                        }
                        const adToReport = selectedAdForDetail;
                        setSelectedAdForDetail(null);
                        setReportingAd(adToReport);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold px-3.5 py-3 rounded-xl transition-colors cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>إبلاغ</span>
                    </button>
                  )}
                </div>
              </div>

              <SimilarOffersSection
                scope="real_estate"
                heading="عقارات مشابهة"
                categoryKey={selectedAdForDetail.category}
                categoryLabel={REAL_ESTATE_CATEGORY_LABELS[selectedAdForDetail.category]}
                governorate={selectedAdForDetail.governorate}
                items={similarAds.map((item) => ({
                  id: item.id,
                  title: item.title,
                  image: item.images?.[0],
                  category: item.category,
                  governorate: item.governorate,
                  price: item.price,
                }))}
                onSelectItem={(id) => {
                  const next = ads.find((a) => a.id === id);
                  if (next) {
                    setActiveDetailPhotoIndex(0);
                    setShowDetailVideo(false);
                    setSelectedAdForDetail(next);
                    detailScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Create Ad Modal */}
      {isCreateModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="إضافة إعلان عقار جديد"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsCreateModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92dvh] overflow-y-auto overscroll-contain shadow-2xl border border-slate-100 my-4">
            <div className="sticky top-0 bg-white/95 backdrop-blur-md px-6 py-4 border-b border-slate-100 flex items-center justify-between z-10">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#0E7C5B]" />
                <h3 className="font-extrabold text-base text-slate-900">
                  إضافة إعلان عقار جديد (إيجار / بيع)
                </h3>
              </div>
              <button
                type="button"
                aria-label="إغلاق نموذج إضافة العقار"
                onClick={() => setIsCreateModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitAd} className="p-6 space-y-6">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2 font-medium">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600" />
                  <span>{formError}</span>
                </div>
              )}

              {/* 1. Basic Info */}
              <div className="space-y-4">
                <h4 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                  1. معلومات الإعلان الأساسية
                </h4>

                <div>
                  <label
                    htmlFor="re-title"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    عنوان الإعلان *
                  </label>
                  <input
                    id="re-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: شقة سوبر ديلوكس 4 غرف للإيجار في شارع حدة"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="re-category"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      تصنيف العقار *
                    </label>
                    <select
                      id="re-category"
                      value={category}
                      onChange={(e) =>
                        setCategory(e.target.value as RealEstateCategory)
                      }
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]"
                    >
                      <option value="apartment">شقة سكنية</option>
                      <option value="shop">محل تجاري / معرض</option>
                      <option value="warehouse">مخزن / هنجر</option>
                      <option value="farm">مزرعة</option>
                      <option value="land">أرض / موقع</option>
                      <option value="villa">فيلا / عمارة</option>
                      <option value="office">مكتب / مقر تجاري</option>
                      <option value="general">عقار عام</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="re-listing-type"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      نوع العرض *
                    </label>
                    <select
                      id="re-listing-type"
                      value={listingType}
                      onChange={(e) =>
                        setListingType(e.target.value as RealEstateListingType)
                      }
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]"
                    >
                      <option value="rent_monthly">إيجار شهري</option>
                      <option value="rent_yearly">إيجار سنوي</option>
                      <option value="rent_daily">إيجار يومي / سياحي</option>
                      <option value="sale">للبيع</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="re-price"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      السعر / الإيجار (ر.ي) *
                    </label>
                    <input
                      id="re-price"
                      type="number"
                      required
                      min={500}
                      value={price}
                      onChange={(e) =>
                        setPrice(e.target.value ? Number(e.target.value) : '')
                      }
                      placeholder="مثال: 120000"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="re-period"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      توضيح الفترة (اختياري)
                    </label>
                    <input
                      id="re-period"
                      type="text"
                      value={periodLabel}
                      onChange={(e) => setPeriodLabel(e.target.value)}
                      placeholder="مثال: شهرياً / سنوياً / إجمالي للبيع"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="re-desc"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    الوصف التفصيلي للعقار *
                  </label>
                  <textarea
                    id="re-desc"
                    required
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="اكتب مواصفات العقار، شروط الإيجار، الخدمات القريبة، إلخ..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]"
                  />
                </div>
              </div>

              {/* 2. Specs */}
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <h4 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                  2. مواصفات العقار
                </h4>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label
                      htmlFor="re-area"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      المساحة (م²)
                    </label>
                    <input
                      id="re-area"
                      type="number"
                      value={areaSquareMeters}
                      onChange={(e) =>
                        setAreaSquareMeters(
                          e.target.value ? Number(e.target.value) : ''
                        )
                      }
                      placeholder="140"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="re-area-local"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      أو مقياس محلي
                    </label>
                    <input
                      id="re-area-local"
                      type="text"
                      value={areaLocalMeasure}
                      onChange={(e) => setAreaLocalMeasure(e.target.value)}
                      placeholder="4 لبن / 10 قصب"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="re-rooms"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      عدد الغرف
                    </label>
                    <input
                      id="re-rooms"
                      type="number"
                      value={roomsCount}
                      onChange={(e) =>
                        setRoomsCount(e.target.value ? Number(e.target.value) : '')
                      }
                      placeholder="4"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="re-baths"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      دورات المياه
                    </label>
                    <input
                      id="re-baths"
                      type="number"
                      value={bathroomsCount}
                      onChange={(e) =>
                        setBathroomsCount(
                          e.target.value ? Number(e.target.value) : ''
                        )
                      }
                      placeholder="2"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="re-floors"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      رقم الطابق
                    </label>
                    <input
                      id="re-floors"
                      type="number"
                      value={floorsCount}
                      onChange={(e) =>
                        setFloorsCount(e.target.value ? Number(e.target.value) : '')
                      }
                      placeholder="الدور 2"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="re-furnish"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      حالة التأثيث
                    </label>
                    <select
                      id="re-furnish"
                      value={furnishingStatus}
                      onChange={(e) =>
                        setFurnishingStatus(
                          e.target.value as
                            | 'furnished'
                            | 'unfurnished'
                            | 'semi_furnished'
                        )
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    >
                      <option value="unfurnished">غير مفروش (عادي)</option>
                      <option value="furnished">مفروش بالكامل</option>
                      <option value="semi_furnished">شبه مفروش</option>
                    </select>
                  </div>
                </div>

                {/* Popular amenities */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    المميزات والخدمات (اختر ما ينطبق)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {POPULAR_REAL_ESTATE_AMENITIES.map((amenity) => {
                      const isSelected = selectedAmenities.includes(amenity);
                      return (
                        <button
                          type="button"
                          key={amenity}
                          onClick={() => {
                            if (isSelected) {
                              setSelectedAmenities((prev) =>
                                prev.filter((a) => a !== amenity)
                              );
                            } else {
                              setSelectedAmenities((prev) => [...prev, amenity]);
                            }
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium text-right border transition-all flex items-center justify-between ${
                            isSelected
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <span className="truncate">{amenity}</span>
                          {isSelected && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 3. Media Upload (Photos & Video) */}
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <h4 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                  3. صور وفيديو العقار
                </h4>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    صور العقار (حتى 8 صور) *
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="w-20 h-20 rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#0E7C5B] bg-slate-50 flex flex-col items-center justify-center cursor-pointer transition-colors">
                      <ImagePlus className="w-6 h-6 text-slate-400" />
                      <span className="text-[10px] text-slate-500 font-bold mt-1">
                        إضافة صور
                      </span>
                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>

                    {uploadedPhotos.map((img, idx) => (
                      <div
                        key={idx}
                        className="relative w-20 h-20 rounded-2xl overflow-hidden border border-slate-200 group"
                      >
                        <img
                          src={sanitizeSafeMediaUrl(img, '/src/assets/images/hero_yemen_commerce_1794956798825.jpg')}
                          alt="العقار"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const el = e.currentTarget;
                            if (!el.dataset.fbApplied) {
                              el.dataset.fbApplied = '1';
                              el.src = '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';
                            }
                          }}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          aria-label={`حذف صورة العقار ${idx + 1}`}
                          onClick={() =>
                            setUploadedPhotos((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="absolute inset-0 bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 text-rose-300" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="re-video-file"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      رفع فيديو للعقار (MP4 / WebM)
                    </label>
                    <input
                      id="re-video-file"
                      type="file"
                      accept="video/*"
                      onChange={handleVideoUpload}
                      className="w-full text-xs text-slate-500 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
                    />
                    {videoDataUrl && (
                      <span className="text-[11px] text-emerald-600 font-bold mt-1 block">
                        ✓ تم اختيار ملف فيديو محلي
                      </span>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="re-video-url"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      أو رابط فيديو (YouTube / Vimeo)
                    </label>
                    <input
                      id="re-video-url"
                      type="url"
                      value={externalVideoLink}
                      onChange={(e) => {
                        setExternalVideoLink(e.target.value);
                        if (e.target.value) setVideoDataUrl('');
                      }}
                      placeholder="https://youtu.be/..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* 4. Location */}
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <h4 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
                  4. الموقع والعنوان والتواصل
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="re-gov"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      المحافظة *
                    </label>
                    <select
                      id="re-gov"
                      value={govName}
                      onChange={(e) => {
                        const nextGov = e.target.value;
                        setGovName(nextGov);
                        const match = governorates.find(
                          (g) => g.name === nextGov
                        );
                        if (match?.districts[0]) {
                          setDistrict(match.districts[0]);
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                    >
                      {governorates.map((g) => (
                        <option key={g.id} value={g.name}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="re-district"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      المديرية / المنطقة *
                    </label>
                    <select
                      id="re-district"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                    >
                      {(activeGovObj?.districts || []).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="re-address"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      العنوان التفصيلي / الشارع *
                    </label>
                    <input
                      id="re-address"
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="مثال: شارع حدة، بجوار بنك التضامن، خلف برج السلام"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="re-contact-phone"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      رقم التواصل / واتساب للمعلن *
                    </label>
                    <input
                      id="re-contact-phone"
                      type="tel"
                      required
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="مثال: 770338281"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono-num"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                  <div className="flex items-center gap-2">
                    <Compass className="w-4 h-4 text-emerald-600" />
                    <span>
                      {lat && lng
                        ? `الإحداثيات محددة: ${lat.toFixed(4)}, ${lng.toFixed(4)}`
                        : 'لم يتم تحديد موقع GPS بدقة'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleFetchCurrentGps}
                    className="bg-emerald-100 hover:bg-emerald-200 text-[#0E7C5B] font-bold px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                  >
                    تحديد موقعي الحالي GPS
                  </button>
                </div>
              </div>

              {/* 5. First-Ad-Free Notice OR Remittance Fee */}
              {subscriptionEligibility.isAdminBypass ||
              subscriptionEligibility.canPublishFree ||
              subscriptionEligibility.hasActiveSubscription ? (
                <div className="pt-2 border-t border-slate-100">
                  <div className="bg-[#ECFDF5] border border-[#A7F3D0] p-4 rounded-2xl flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-[#0E5B3A] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold text-sm text-[#065F46]">
                        {subscriptionEligibility.isAdminBypass
                          ? 'نشر مباشر بصلاحية الإدارة (بدون رسوم)'
                          : subscriptionEligibility.canPublishFree
                            ? 'إعلانك العقاري الأول مجاني بالكامل!'
                            : 'مغطى باشتراكك النشط في العقارات'}
                      </p>
                      <p className="text-xs text-[#047857] leading-relaxed">
                        {subscriptionEligibility.canPublishFree &&
                        !subscriptionEligibility.isAdminBypass
                          ? `لن يُخصم أي مبلغ عن هذا الإعلان الأول وسيتم تفعيله مباشرة. الإعلانات اللاحقة تتطلب اشتراكاً بقيمة ${formatYER(subscriptionEligibility.monthlyFeeYer)} / ${subscriptionEligibility.durationDays} يوماً.`
                          : subscriptionEligibility.hasActiveSubscription
                            ? `اشتراكك نشط حتى ${subscriptionEligibility.subscriptionExpiresAt?.slice(0, 10) || ''} ويمكنك النشر فوراً بدون حوالة.`
                            : 'سيتم نشر الإعلان فوراً للباحثين.'}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 pt-2 border-t border-slate-100">
                  <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 p-4 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-sm text-amber-900 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-amber-600" />
                        <span>رسوم نشر الإعلان وتأكيد الحوالة</span>
                      </span>
                      <span className="bg-amber-200 text-amber-900 text-xs font-bold px-2.5 py-1 rounded-lg">
                        {formatYER(subscriptionEligibility.monthlyFeeYer)} /{' '}
                        {subscriptionEligibility.durationDays} يوماً
                      </span>
                    </div>
                    <p className="text-xs text-amber-800 leading-relaxed">
                      تم استهلاك إعلانك المجاني الأول. يمكنك تفعيل الاشتراك الفوري من المحفظة أو تحويل الرسوم وإدخال مرجع الحوالة:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs pt-1">
                      <div className="bg-white/80 p-2 rounded-lg border border-amber-200 font-medium">
                        <span className="text-slate-500 block text-[10px]">
                          محفظة جيب (Jaib):
                        </span>
                        <span className="font-bold text-slate-800">
                          {config.platformJaibAccount || '777000111'}
                        </span>
                      </div>
                      <div className="bg-white/80 p-2 rounded-lg border border-amber-200 font-medium">
                        <span className="text-slate-500 block text-[10px]">
                          ون كاش (OneCash):
                        </span>
                        <span className="font-bold text-slate-800">
                          {config.platformOneCashAccount || '777000222'}
                        </span>
                      </div>
                      <div className="bg-white/80 p-2 rounded-lg border border-amber-200 font-medium">
                        <span className="text-slate-500 block text-[10px]">
                          الكريمي حاسب:
                        </span>
                        <span className="font-bold text-slate-800">777000333</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="re-wallet"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        المحفظة / الحساب المحول إليه *
                      </label>
                      <select
                        id="re-wallet"
                        value={feeWalletProvider}
                        onChange={(e) =>
                          setFeeWalletProvider(e.target.value as WalletProvider)
                        }
                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                      >
                        {activeDigitalMethods.map((pm) => (
                          <option key={pm.code} value={pm.code}>
                            {pm.nameAr || WALLET_LABELS[pm.code as WalletProvider] || pm.code}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="re-ref"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        رقم مرجع الحوالة / العملية *
                      </label>
                      <input
                        id="re-ref"
                        type="text"
                        required
                        value={feePaymentReference}
                        onChange={(e) => setFeePaymentReference(e.target.value)}
                        placeholder="مثال: REF-994827"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="re-receipt"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      صورة إشعار الحوالة (اختياري لتسريع التفعيل)
                    </label>
                    <input
                      id="re-receipt"
                      type="file"
                      accept="image/*"
                      onChange={handleReceiptUpload}
                      className="w-full text-xs text-slate-500 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
                    />
                    {receiptPhoto && (
                      <span className="text-[11px] text-emerald-600 font-bold mt-1 block">
                        ✓ تم إرفاق صورة إشعار الحوالة
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Submit Buttons */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-[#0E5B3A] hover:bg-[#0B4A2F] text-white text-xs font-bold px-6 py-2.5 rounded-xl shadow-lg transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting
                    ? 'جاري تسجيل الإعلان...'
                    : subscriptionEligibility.isAdminBypass ||
                        subscriptionEligibility.canPublishFree ||
                        subscriptionEligibility.hasActiveSubscription
                      ? 'نشر الإعلان العقاري الآن'
                      : 'إرسال الإعلان للمراجعة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Renewal Modal */}
      {renewingAd && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="طلب تجديد الإعلان العقاري"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRenewingAd(null);
          }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto overscroll-contain shadow-2xl border border-slate-100 p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-amber-600" />
                <h3 className="font-extrabold text-base text-slate-900">
                  طلب تجديد الإعلان العقاري
                </h3>
              </div>
              <button
                type="button"
                aria-label="إغلاق نافذة تجديد الإعلان"
                onClick={() => setRenewingAd(null)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              تجديد نشر إعلانك: <span className="font-bold">{renewingAd.title}</span>{' '}
              لمدة{' '}
              <span className="font-bold text-[#0E7C5B]">
                {config.realEstateAdDurationDays || 30} يوماً
              </span>{' '}
              إضافية مقابل رسوم رمزية قدرها{' '}
              <span className="font-bold text-[#0E7C5B]">
                {formatYER(config.realEstateListingFee || 3000)}
              </span>
              .
            </p>

            {renewError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl font-medium">
                {renewError}
              </div>
            )}

            <form onSubmit={handleConfirmRenewal} className="space-y-4">
              <div>
                <label
                  htmlFor="re-renew-wallet"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  المحفظة المحول إليها
                </label>
                <select
                  id="re-renew-wallet"
                  value={renewWallet}
                  onChange={(e) =>
                    setRenewWallet(e.target.value as WalletProvider)
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                >
                  {activeDigitalMethods.map((pm) => (
                    <option key={pm.code} value={pm.code}>
                      {pm.nameAr || WALLET_LABELS[pm.code as WalletProvider] || pm.code}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl text-xs text-[#065F46] space-y-1">
                <div className="font-bold">تجديد فوري من المحفظة (الافتراضي)</div>
                <div>
                  اترك رقم الحوالة فارغاً ليُخصم المبلغ ({formatYER(config.realEstateListingFee || 3000)}) فوراً من محفظتك ({formatYER(currentUser?.walletBalance || 0)}) وتتم إعادة تفعيل الإعلان مباشرة.
                </div>
              </div>

              <div>
                <label
                  htmlFor="re-renew-ref"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  رقم مرجع الحوالة اليدوية (اختياري)
                </label>
                <input
                  id="re-renew-ref"
                  type="text"
                  value={renewRef}
                  onChange={(e) => setRenewRef(e.target.value)}
                  placeholder="اتركه فارغاً للدفع الفوري من المحفظة"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div>
                <label
                  htmlFor="re-renew-receipt"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  إرفاق صورة إشعار الحوالة (اختياري)
                </label>
                <input
                  id="re-renew-receipt"
                  type="file"
                  accept="image/*"
                  onChange={handleRenewReceiptUpload}
                  className="w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRenewingAd(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isRenewingSubmitting}
                  className="bg-[#0E7C5B] hover:bg-[#0b6348] text-white text-xs font-bold px-5 py-2 rounded-xl shadow-md disabled:opacity-50"
                >
                  {isRenewingSubmitting
                    ? 'جاري التجديد...'
                    : renewRef.trim()
                      ? 'تأكيد طلب التجديد بالحوالة'
                      : `تجديد فوري من المحفظة (${formatYER(config.realEstateListingFee || 3000)})`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Real Estate Subscription Activation Modal */}
      {showSubModal && (
        <div
          className="fixed inset-0 z-[120] bg-[#121619]/65 backdrop-blur-xs flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label="تفعيل اشتراك نشر إعلانات العقارات"
          onClick={(e) => {
            if (e.target === e.currentTarget && !subBusy) setShowSubModal(false);
          }}
        >
          <div className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2DFD7] flex items-center justify-between bg-[#FCFBF8]">
              <h2 className="text-base font-bold text-[#121619]">
                باقة نشر إعلانات العقارات
              </h2>
              <button
                type="button"
                disabled={subBusy}
                onClick={() => setShowSubModal(false)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-[#4B5563] hover:bg-[#F7F6F2] cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="bg-[#FDF8EE] border border-[#E6CE9A] rounded-2xl p-4 space-y-1.5 text-center">
                <div className="text-xs font-semibold text-[#5B4636]">
                  تم استهلاك إعلانك العقاري المجاني الأول
                </div>
                <div className="text-2xl font-bold font-mono-num tabular-nums text-[#0E5B3A]">
                  {formatYER(subscriptionEligibility.monthlyFeeYer)}
                </div>
                <div className="text-xs text-[#4B5563]">
                  نشر إعلانات عقارية مفتوحة لمدة {subscriptionEligibility.durationDays} يوماً
                </div>
              </div>

              {currentUser && (
                <div className="flex items-center justify-between text-xs bg-[#FAF9F5] border border-[#E2DFD7] rounded-xl px-3.5 py-2.5">
                  <span className="text-[#4B5563] font-semibold flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-[#0E5B3A]" />
                    رصيد محفظتك الحالي
                  </span>
                  <span className="font-bold font-mono-num tabular-nums text-[#121619]">
                    {formatYER(currentUser.walletBalance || 0)}
                  </span>
                </div>
              )}

              {subError && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{subError}</span>
                </div>
              )}

              <p className="text-xs text-[#6B7280] leading-relaxed">
                يتم خصم رسوم الباقة مباشرة من رصيد محفظتك في المنصة وتفعيل الاشتراك فوراً. يمكنك بعدها نشر إعلانات عقارية إضافية طوال مدة الباقة.
              </p>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={subBusy}
                  onClick={() => setShowSubModal(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-[#D1CEC5] text-xs font-semibold text-[#4B5563] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={subBusy || !onActivateSubscription}
                  onClick={async () => {
                    if (!onActivateSubscription) return;
                    setSubError('');
                    setSubBusy(true);
                    try {
                      await onActivateSubscription();
                      setShowSubModal(false);
                      setActionSuccessMessage(
                        'تم تفعيل اشتراك العقارات بنجاح! يمكنك نشر إعلانك الآن.'
                      );
                      openCreateFormNow();
                    } catch (err) {
                      setSubError(
                        err instanceof Error
                          ? err.message
                          : 'تعذر تفعيل الاشتراك. تأكد من كفاية رصيد المحفظة.'
                      );
                    } finally {
                      setSubBusy(false);
                    }
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-[#0E5B3A] hover:bg-[#0B4A2F] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {subBusy
                    ? 'جاري التفعيل...'
                    : `تفعيل الاشتراك (${formatYER(subscriptionEligibility.monthlyFeeYer)})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {reportingAd && onReportContent && (
        <ReportContentModal
          isOpen={true}
          targetType="real_estate"
          targetId={reportingAd.id}
          targetTitle={reportingAd.title}
          onClose={() => setReportingAd(null)}
          onSubmitReport={onReportContent}
        />
      )}
    </div>
  );
};
