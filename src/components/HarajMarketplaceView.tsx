import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CharacterDialogueBanner } from './common/CharacterDialogueBanner';
import {
  Plus,
  MapPin,
  ShieldCheck,
  Truck,
  MessageSquare,
  Flag,
  Phone,
  X,
  ImagePlus,
  Trash2,
  Edit3,
  CheckCircle2,
  AlertCircle,
  Star,
  Wallet,
  Wrench,
  LayoutGrid,
  List,
  LayoutTemplate,
  Camera,
  Heart,
  Eye,
  Share2,
  Clock,
  Navigation,
} from 'lucide-react';
import type {
  CommissionConfig,
  HarajCategory,
  HarajCondition,
  HarajLayoutModeId,
  HarajListing,
  HarajMessage,
  PlatformOrder,
  PlatformUser,
  TransportVehicleType,
  WalletProvider,
  YemenGovernorate,
  SupportedCurrencyCode,
} from '../types/platform';
import { notifySystem } from '../utils/systemNotifications';
import {
  HARAJ_CATEGORY_LABELS,
  HARAJ_CONDITION_LABELS,
  HARAJ_STATUS_LABELS,
  TRANSPORT_VEHICLE_LABELS,
  buildHarajShippingDraft,
  type HarajShippingDraft,
} from '../utils/transportHarajEngine';
import {
  WALLET_LABELS,
  calculateDeliveryFee,
  formatYER,
} from '../utils/commissionEngine';
import {
  getActivePaymentMethods,
  validateRealTransferReference,
} from '../utils/paymentMethodsEngine';
import { SimilarOffersSection } from './ui/SimilarOffersSection';
import { rankSimilarOffers } from '../utils/similarOffers';
import { compressImageToDataUrl } from '../utils/imageHelpers';
import { resolveHarajImageSrc } from '../utils/harajMedia';
import { mergeSiteContent, sanitizeSafeMediaUrl } from '../utils/siteContentEngine';
import {
  HARAJ_LAYOUT_PRESETS,
  resolveAppShellMode,
  resolveHarajLayoutMode,
} from '../utils/storefrontLayoutEngine';
import {
  doesGovernorateMatch,
  getGovernorateCenter,
  requestBrowserGeoPosition,
  resolveNearestGovernorate,
  sortItemsByNearestLocation,
  type GeoPoint,
} from '../utils/geoLocationEngine';
import {
  CURRENCY_META,
  SUPPORTED_CURRENCY_CODES,
} from '../utils/currencyEngine';
import {
  HARAJ_FAVORITES_STORAGE_KEY,
  formatHarajPrice,
  formatRelativeTimeAr,
  getHarajCategoryCounts,
  getHarajGovernorateCounts,
  getHarajMessageCounts,
  getHarajShortCode,
  getSellerAvatarTone,
  getSellerInitials,
  isListingFresh,
  matchesHarajSearch,
  toggleFavoriteId,
} from '../utils/harajUiHelpers';
import {
  countUserHarajListings,
  getHarajPostingEligibility,
} from '../utils/harajSubscriptionEngine';
import { HarajSidebar } from './haraj/HarajSidebar';
import { InterfacePromoBanners } from './SiteChromeBanners';
import {
  UnifiedFilterBar,
  type UnifiedCategoryCard,
  type UnifiedFilterChip,
} from './UnifiedFilterBar';
import harajCarImg from '../assets/images/haraj_sedan_car_1795634363287.jpg';
import harajSofaImg from '../assets/images/haraj_wooden_sofa_1795634362983.jpg';
import harajLaptopImg from '../assets/images/haraj_laptop_pro_1795634363580.jpg';
import harajSolarImg from '../assets/images/haraj_solar_inverter_1795634364843.jpg';
import storeTechCraftImg from '../assets/images/store_tech_craft_1794956799799.jpg';
import type { AppSection } from './TopNavbar';

interface HarajMarketplaceViewProps {
  listings: HarajListing[];
  messages: HarajMessage[];
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  currentUser: PlatformUser | null;
  onOpenAuth: () => void;
  onCreateListing: (payload: {
    title: string;
    description: string;
    category: HarajCategory;
    condition: HarajCondition;
    price: number;
    negotiable: boolean;
    governorate: string;
    district: string;
    address?: string;
    images: string[];
    suggestedVehicle: TransportVehicleType;
  }) => Promise<HarajListing>;
  onUpdateListing: (
    listingId: string,
    payload: Partial<HarajListing>
  ) => Promise<HarajListing>;
  onDeleteListing: (listingId: string) => Promise<void>;
  onSendMessage: (
    listingId: string,
    payload: { text: string; offerAmount?: number }
  ) => Promise<HarajMessage>;
  onReportListing: (
    listingId: string,
    payload: { reason: string; details?: string }
  ) => Promise<void>;
  onCreateEscrowOrder: (
    listingId: string,
    payload: {
      dropoffGovernorate: string;
      dropoffDistrict: string;
      dropoffAddress: string;
      customerPhone?: string;
      paymentMethod: WalletProvider;
      paymentReference?: string;
      payFromWallet?: boolean;
    }
  ) => Promise<{ listing: HarajListing; order: PlatformOrder }>;
  onRequestDriverForListing: (draft: HarajShippingDraft) => void;
  onRequestCraftsmanService?: (draft: {
    title: string;
    description: string;
    governorate: string;
    district: string;
    address?: string;
    sourceLabel: string;
  }) => void;
  onInspectOrder: (orderId: string) => void;
  onNavigateSection?: (section: AppSection) => void;
  onActivateSubscription?: () => Promise<void>;
  activeCurrency?: SupportedCurrencyCode;
  onChangeCurrency?: (currency: SupportedCurrencyCode) => void;
}

const HARAJ_CATEGORIES: HarajCategory[] = [
  'cars',
  'furniture',
  'electronics',
  'appliances',
  'equipment',
  'general',
];

const HARAJ_CONDITIONS: HarajCondition[] = ['new', 'used_like_new', 'used'];

const ListingPhoto: React.FC<{
  src?: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = 'w-full h-full object-cover' }) => {
  const [failed, setFailed] = useState(false);
  const resolved = resolveHarajImageSrc(src);

  if (!resolved || failed) {
    return (
      <div className="w-full h-full bg-[#EFECE4] flex flex-col items-center justify-center text-[#6B7280] gap-1.5 p-4 text-center">
        <ImagePlus className="w-7 h-7 text-[#9CA3AF]" />
        <span className="text-xs font-medium">صورة السلعة في الحراج</span>
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const HarajMarketplaceView: React.FC<HarajMarketplaceViewProps> = ({
  listings,
  messages,
  governorates,
  config,
  currentUser,
  onOpenAuth,
  onCreateListing,
  onUpdateListing,
  onDeleteListing,
  onSendMessage,
  onReportListing,
  onCreateEscrowOrder,
  onRequestDriverForListing,
  onRequestCraftsmanService,
  onInspectOrder,
  onNavigateSection,
  onActivateSubscription,
  activeCurrency: activeCurrencyProp,
  onChangeCurrency,
}) => {
  const [showSubModal, setShowSubModal] = useState(false);
  const [subBusy, setSubBusy] = useState(false);
  const [subError, setSubError] = useState('');

  const subscriptionEligibility = useMemo(
    () =>
      getHarajPostingEligibility({
        user: currentUser,
        existingListingsCount: currentUser
          ? countUserHarajListings(currentUser.id, listings)
          : 0,
        config,
        isAdminBypass: currentUser?.role === 'admin',
      }),
    [currentUser, listings, config]
  );
  const [localCurrency, setLocalCurrency] = useState<SupportedCurrencyCode>(
    activeCurrencyProp || 'YER'
  );
  useEffect(() => {
    if (activeCurrencyProp) {
      setLocalCurrency(activeCurrencyProp);
    }
  }, [activeCurrencyProp]);
  const displayCurrency: SupportedCurrencyCode =
    activeCurrencyProp || localCurrency;
  const handleCurrencyChange = (next: SupportedCurrencyCode) => {
    setLocalCurrency(next);
    onChangeCurrency?.(next);
  };
  const activePaymentMethods = useMemo(
    () => getActivePaymentMethods(config.paymentMethods, config),
    [config]
  );
  const siteContent = useMemo(
    () => mergeSiteContent(config.siteContent),
    [config.siteContent]
  );
  const harajCover = sanitizeSafeMediaUrl(siteContent.harajBannerImage, '');
  const activeGovs = useMemo(
    () => governorates.filter((g) => g.active),
    [governorates]
  );

  const shellMode = resolveAppShellMode(siteContent.appShellMode).id;
  const adminHarajLayout = resolveHarajLayoutMode(
    siteContent.harajLayoutMode
  ).id;
  const allowVisitorLayoutSwitch =
    siteContent.allowVisitorLayoutSwitch !== false;
  const [visitorLayoutOverride, setVisitorLayoutOverride] =
    useState<HarajLayoutModeId | null>(null);
  useEffect(() => {
    setVisitorLayoutOverride(null);
  }, [adminHarajLayout]);
  const activeHarajLayout: HarajLayoutModeId = allowVisitorLayoutSwitch
    ? visitorLayoutOverride || adminHarajLayout
    : adminHarajLayout;

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | HarajCategory>(
    'all'
  );
  const [conditionFilter, setConditionFilter] = useState<'all' | HarajCondition>(
    'all'
  );
  const [govFilter, setGovFilter] = useState<string>(
    currentUser?.governorate || 'all'
  );
  const lastUserGovRef = React.useRef<string>(currentUser?.governorate || '');
  useEffect(() => {
    const userGov = currentUser?.governorate || '';
    if (userGov && userGov !== lastUserGovRef.current) {
      lastUserGovRef.current = userGov;
      setGovFilter(userGov);
    }
  }, [currentUser?.id, currentUser?.governorate]);
  const [onlyMine, setOnlyMine] = useState(false);
  const [onlyNegotiable, setOnlyNegotiable] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [maxPriceCap, setMaxPriceCap] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc' | 'nearest'>(
    'newest'
  );
  const [userGeoPoint, setUserGeoPoint] = useState<GeoPoint | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(HARAJ_FAVORITES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string')
        : [];
    } catch {
      return [];
    }
  });
  const [nearbyBusy, setNearbyBusy] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        HARAJ_FAVORITES_STORAGE_KEY,
        JSON.stringify(favoriteIds)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [favoriteIds]);

  const handleToggleFavorite = (
    listingId: string,
    e?: React.MouseEvent
  ) => {
    e?.stopPropagation();
    const wasFav = favoriteIds.includes(listingId);
    setFavoriteIds((prev) => toggleFavoriteId(prev, listingId));
    notifySystem(
      wasFav ? 'تمت إزالة الإعلان من المفضلة' : 'تم حفظ الإعلان في المفضلة',
      'info'
    );
  };

  const handleNearbyFilter = async () => {
    setNearbyBusy(true);
    const res = await requestBrowserGeoPosition({ timeoutMs: 10000 });
    setNearbyBusy(false);
    if (res.ok) {
      setUserGeoPoint(res.coords);
      const resolved = resolveNearestGovernorate(
        res.coords,
        activeGovs.length > 0 ? activeGovs : governorates
      );
      setGovFilter(resolved.governorate);
      setSortBy('nearest');
      notifySystem(
        resolved.insideYemen
          ? `تم تحديد منطقتك الفعلية: ${resolved.governorate}`
          : `موقعك خارج اليمن — عرض أقرب محافظة: ${resolved.governorate}`,
        'success'
      );
      return;
    }
    if (currentUser?.governorate) {
      setGovFilter(currentUser.governorate);
      setSortBy('nearest');
      notifySystem(
        `تعذر قراءة GPS؛ تم الفرز حسب منطقتك المسجلة (${currentUser.governorate})`,
        'info'
      );
      return;
    }
    notifySystem(res.message, 'info');
  };

  const handleCopyShareLink = async (listing: HarajListing) => {
    const code = getHarajShortCode(listing.id);
    const priceInfo = formatHarajPrice(
      listing.price,
      displayCurrency,
      config.currencyConfig
    );
    const shareText = `${listing.title} (${code}) - ${priceInfo.primary} - ${listing.governorate}`;
    try {
      const url =
        typeof window !== 'undefined'
          ? `${window.location.origin}${window.location.pathname}?haraj=${encodeURIComponent(listing.id)}`
          : shareText;
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${shareText}\n${url}`);
      }
      notifySystem('تم نسخ رابط الإعلان ورمزه للمشاركة', 'success');
    } catch {
      notifySystem(`رمز الإعلان: ${code}`, 'info');
    }
  };

  // Modals
  const [selectedListingId, setSelectedListingId] = useState<string | null>(
    null
  );
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingListingId, setEditingListingId] = useState<string | null>(null);

  useEffect(() => {
    if ((!showCreateModal && !selectedListingId) || typeof window === 'undefined') {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showCreateModal) setShowCreateModal(false);
      else if (selectedListingId) setSelectedListingId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCreateModal, selectedListingId]);

  // Listing Form State
  const defaultGov =
    currentUser?.governorate || activeGovs[0]?.name || 'أمانة العاصمة';
  const defaultDist =
    currentUser?.district ||
    activeGovs.find((g) => g.name === defaultGov)?.districts[0] ||
    'السبعين';

  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formCategory, setFormCategory] = useState<HarajCategory>('furniture');
  const [formCondition, setFormCondition] =
    useState<HarajCondition>('used_like_new');
  const [formPrice, setFormPrice] = useState('');
  const [formNegotiable, setFormNegotiable] = useState(true);
  const [formGov, setFormGov] = useState(defaultGov);
  const [formDistrict, setFormDistrict] = useState(defaultDist);
  const [formAddress, setFormAddress] = useState('');
  const [formVehicle, setFormVehicle] =
    useState<TransportVehicleType>('pickup');
  const [formImages, setFormImages] = useState<string[]>([]);
  const [formBusy, setFormBusy] = useState(false);

  // Detail modal sub-states
  const [chatText, setChatText] = useState('');
  const [chatOffer, setChatOffer] = useState('');
  const [chatBusy, setChatBusy] = useState(false);

  const [showEscrowBox, setShowEscrowBox] = useState(false);
  const [escrowGov, setEscrowGov] = useState(defaultGov);
  const [escrowDist, setEscrowDist] = useState(defaultDist);
  const [escrowAddress, setEscrowAddress] = useState(
    currentUser?.savedAddress || ''
  );
  const [escrowPayMethod, setEscrowPayMethod] =
    useState<WalletProvider>('jaib');
  const [escrowPayFromWallet, setEscrowPayFromWallet] = useState(true);
  const [escrowPaymentRef, setEscrowPaymentRef] = useState('');
  const [escrowBusy, setEscrowBusy] = useState(false);

  const [showReportBox, setShowReportBox] = useState(false);
  const [reportReason, setReportReason] = useState(
    'مخالفة شروط النشر أو سعر مضلل'
  );
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (feedback) notifySystem(feedback, 'success');
  }, [feedback]);

  const categoryCounts = useMemo(
    () => getHarajCategoryCounts(listings, currentUser?.id),
    [listings, currentUser?.id]
  );

  const governorateCounts = useMemo(
    () => getHarajGovernorateCounts(listings, activeGovs, currentUser?.id),
    [listings, activeGovs, currentUser?.id]
  );

  const messageCounts = useMemo(
    () => getHarajMessageCounts(messages),
    [messages]
  );

  const totalActiveCount = useMemo(
    () => Object.values(categoryCounts).reduce((acc, n) => acc + n, 0),
    [categoryCounts]
  );

  const visibleListings = useMemo(() => {
    const list = listings.filter((item) => {
      if (item.status === 'suspended' && item.sellerId !== currentUser?.id) {
        return false;
      }
      if (onlyMine && (!currentUser || item.sellerId !== currentUser.id)) {
        return false;
      }
      if (onlyFavorites && !favoriteIds.includes(item.id)) {
        return false;
      }
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (conditionFilter !== 'all' && item.condition !== conditionFilter) {
        return false;
      }
      if (govFilter !== 'all' && !doesGovernorateMatch(item.governorate, govFilter)) {
        return false;
      }
      if (onlyNegotiable && !item.negotiable) {
        return false;
      }
      if (maxPriceCap !== null && item.price > maxPriceCap) {
        return false;
      }
      if (!matchesHarajSearch(item, searchQuery)) {
        return false;
      }
      return true;
    });

    if (sortBy === 'nearest') {
      const origin =
        userGeoPoint ||
        (govFilter !== 'all' ? getGovernorateCenter(govFilter) : null);
      if (origin) {
        return sortItemsByNearestLocation(list, origin);
      }
    }
    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [
    listings,
    currentUser,
    onlyMine,
    onlyFavorites,
    favoriteIds,
    onlyNegotiable,
    maxPriceCap,
    categoryFilter,
    conditionFilter,
    govFilter,
    searchQuery,
    sortBy,
    userGeoPoint,
  ]);

  const selectedListing = useMemo(
    () => listings.find((l) => l.id === selectedListingId) || null,
    [listings, selectedListingId]
  );
  const detailScrollRef = useRef<HTMLDivElement>(null);

  const similarListings = useMemo(() => {
    if (!selectedListing) return [];
    const activePool = listings.filter((l) => l.status === 'active' || l.status === 'reserved');
    return rankSimilarOffers({
      currentId: selectedListing.id,
      items: activePool,
      getId: (item) => item.id,
      getTitle: (item) => item.title,
      getCategory: (item) => item.category,
      getGovernorate: (item) => item.governorate,
      getPrice: (item) => item.price,
      currentCategory: selectedListing.category,
      currentGovernorate: selectedListing.governorate,
      currentTitle: selectedListing.title,
      currentPrice: selectedListing.price,
      limit: 9,
    });
  }, [selectedListing, listings]);

  const selectedMessages = useMemo(
    () =>
      selectedListing
        ? messages.filter((m) => m.listingId === selectedListing.id)
        : [],
    [messages, selectedListing]
  );

  const formDistricts = useMemo(
    () => activeGovs.find((g) => g.name === formGov)?.districts || [],
    [activeGovs, formGov]
  );

  const escrowDistricts = useMemo(
    () => activeGovs.find((g) => g.name === escrowGov)?.districts || [],
    [activeGovs, escrowGov]
  );

  const escrowDeliveryFee = useMemo(() => {
    if (!selectedListing) return 0;
    const pickupGov = activeGovs.find(
      (g) => g.name === selectedListing.governorate
    );
    return calculateDeliveryFee({
      baseGovernorateFee: pickupGov ? pickupGov.baseDeliveryFee : 1200,
      pickupGovernorate: selectedListing.governorate,
      pickupDistrict: selectedListing.district,
      dropoffGovernorate: escrowGov,
      dropoffDistrict: escrowDist,
      config,
    });
  }, [selectedListing, activeGovs, escrowGov, escrowDist, config]);

  const openCreateModal = () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    setEditingListingId(null);
    setFormTitle('');
    setFormDescription('');
    setFormCategory('furniture');
    setFormCondition('used_like_new');
    setFormPrice('');
    setFormNegotiable(true);
    setFormGov(currentUser.governorate || defaultGov);
    setFormDistrict(currentUser.district || defaultDist);
    setFormAddress(currentUser.savedAddress || '');
    setFormVehicle('pickup');
    setFormImages([]);
    setErrorMsg('');
    setShowCreateModal(true);
  };

  const openEditModal = (listing: HarajListing) => {
    setEditingListingId(listing.id);
    setFormTitle(listing.title);
    setFormDescription(listing.description);
    setFormCategory(listing.category);
    setFormCondition(listing.condition);
    setFormPrice(String(listing.price));
    setFormNegotiable(listing.negotiable);
    setFormGov(listing.governorate);
    setFormDistrict(listing.district);
    setFormAddress(listing.address || '');
    setFormVehicle(listing.suggestedVehicle);
    setFormImages(listing.images);
    setErrorMsg('');
    setShowCreateModal(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setErrorMsg('');
    try {
      const remaining = Math.max(0, 4 - formImages.length);
      const selectedFiles = files.slice(0, remaining);
      const compressed = await Promise.all(
        selectedFiles.map((f) => compressImageToDataUrl(f, 960, 0.78))
      );
      setFormImages((prev) => [...prev, ...compressed].slice(0, 4));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر ضغط الصورة المرفوعة.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmitListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');
    setFormBusy(true);
    try {
      const payload = {
        title: formTitle.trim(),
        description: formDescription.trim(),
        category: formCategory,
        condition: formCondition,
        price: Math.round(Number(formPrice)),
        negotiable: formNegotiable,
        governorate: formGov,
        district: formDistrict,
        address: formAddress.trim() || undefined,
        images: formImages,
        suggestedVehicle: formVehicle,
      };
      if (editingListingId) {
        const updated = await onUpdateListing(editingListingId, payload);
        setSelectedListingId(updated.id);
        setFeedback('تم تحديث إعلانك في الحراج بنجاح.');
      } else {
        const created = await onCreateListing(payload);
        setSelectedListingId(created.id);
        setActiveImageIdx(0);
        setFeedback('تم نشر إعلانك في سوق الحراج فوراً!');
      }
      setShowCreateModal(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر حفظ الإعلان.';
      setErrorMsg(msg);
      if (msg.includes('استهلكت إعلانك المجاني') || msg.includes('باقة الاشتراك')) {
        setShowCreateModal(false);
        setSubError(msg);
        setShowSubModal(true);
      }
    } finally {
      setFormBusy(false);
    }
  };

  const openListingDetail = (listing: HarajListing) => {
    setSelectedListingId(listing.id);
    setActiveImageIdx(0);
    setShowEscrowBox(false);
    setShowReportBox(false);
    setConfirmDeleteId(null);
    setChatText('');
    setChatOffer('');
    setErrorMsg('');
    if (currentUser) {
      setEscrowGov(currentUser.governorate);
      setEscrowDist(currentUser.district);
      setEscrowAddress(currentUser.savedAddress || '');
    }
  };

  const harajCategoryImages: Record<HarajCategory, string> = {
    cars: harajCarImg,
    furniture: harajSofaImg,
    electronics: harajLaptopImg,
    appliances: harajSolarImg,
    equipment: harajSolarImg,
    general: storeTechCraftImg,
  };

  const harajCategoryCards: UnifiedCategoryCard[] = (
    [
      'cars',
      'furniture',
      'electronics',
      'equipment',
      'appliances',
      'general',
    ] as HarajCategory[]
  ).map((cat) => {
    const count = listings.filter(
      (l) => l.status === 'active' && l.category === cat
    ).length;
    return {
      id: cat,
      label: HARAJ_CATEGORY_LABELS[cat],
      count,
      countLabel: 'إعلان',
      image: harajCategoryImages[cat],
      active: categoryFilter === cat,
      testId: `haraj-cat-${cat}`,
      onClick: () => {
        setCategoryFilter((prev) => (prev === cat ? 'all' : cat));
      },
    };
  });

  const harajActiveFilterChips: UnifiedFilterChip[] = [
    ...(searchQuery.trim()
      ? [
          {
            id: 'search',
            label: `بحث: "${searchQuery.trim()}"`,
            onRemove: () => setSearchQuery(''),
          },
        ]
      : []),
    ...(govFilter !== 'all'
      ? [
          {
            id: 'gov',
            label: `محافظة: ${govFilter}`,
            onRemove: () => setGovFilter('all'),
          },
        ]
      : []),
    ...(categoryFilter !== 'all'
      ? [
          {
            id: 'cat',
            label: `القسم: ${HARAJ_CATEGORY_LABELS[categoryFilter]}`,
            onRemove: () => setCategoryFilter('all'),
          },
        ]
      : []),
    ...(conditionFilter !== 'all'
      ? [
          {
            id: 'cond',
            label: `الحالة: ${HARAJ_CONDITION_LABELS[conditionFilter]}`,
            onRemove: () => setConditionFilter('all'),
          },
        ]
      : []),
    ...(onlyMine
      ? [
          {
            id: 'mine',
            label: 'إعلاناتي فقط',
            onRemove: () => setOnlyMine(false),
          },
        ]
      : []),
    ...(onlyNegotiable
      ? [
          {
            id: 'nego',
            label: 'قابل للتفاوض فقط',
            onRemove: () => setOnlyNegotiable(false),
          },
        ]
      : []),
    ...(onlyFavorites
      ? [
          {
            id: 'favorites',
            label: 'المفضلة فقط',
            onRemove: () => setOnlyFavorites(false),
          },
        ]
      : []),
    ...(maxPriceCap !== null
      ? [
          {
            id: 'price',
            label: `حتى ${formatYER(maxPriceCap)}`,
            onRemove: () => setMaxPriceCap(null),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <CharacterDialogueBanner section="haraj" className="mx-3.5 sm:mx-6 mt-3" />
      {/* Unified Compact Sticky Top Control Bar right at the top */}
      <UnifiedFilterBar
        testId="haraj-unified-filter-bar"
        ariaLabel="شريط البحث والفرز لسوق الحراج"
        shellMode={shellMode}
        colorPalette={config.siteContent?.storefrontColorPalette || 'royal_mocha'}
        searchInputId="haraj-search"
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="ابحث عن إعلان أو رقمه مثل #102 (سيارة، أثاث، طاقة شمسية...)"
        categoryCards={harajCategoryCards}
        hideCategoryCardsOnDesktop
        activeFilterChips={harajActiveFilterChips}
        activeFilterCount={
          (searchQuery.trim() ? 1 : 0) +
          (govFilter !== 'all' ? 1 : 0) +
          (categoryFilter !== 'all' ? 1 : 0) +
          (conditionFilter !== 'all' ? 1 : 0) +
          (sortBy !== 'newest' ? 1 : 0) +
          (onlyMine ? 1 : 0) +
          (onlyNegotiable ? 1 : 0) +
          (onlyFavorites ? 1 : 0) +
          (maxPriceCap !== null ? 1 : 0)
        }
        onResetFilters={() => {
          setSearchQuery('');
          setGovFilter('all');
          setCategoryFilter('all');
          setConditionFilter('all');
          setSortBy('newest');
          setOnlyMine(false);
          setOnlyNegotiable(false);
          setOnlyFavorites(false);
          setMaxPriceCap(null);
        }}
        resultCount={visibleListings.length}
        resultLabel="إعلان"
        primaryControls={
          <div className="flex items-center gap-1.5">
            <select
              aria-label="تصفية حسب المحافظة"
              value={govFilter}
              onChange={(e) => setGovFilter(e.target.value)}
              className="h-8 px-2 sm:px-2.5 text-[11px] sm:text-xs font-semibold rounded-lg bg-[rgba(255,255,255,0.12)] text-white border border-[rgba(253,230,138,0.30)] cursor-pointer max-w-[120px] sm:max-w-[150px]"
            >
              <option value="all" className="text-[#121619] bg-white">
                كل المحافظات
              </option>
              {activeGovs.map((g) => (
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
              aria-label="تصفية حسب الفئة"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'all' | HarajCategory)
              }
              className="h-9 px-2 text-xs font-semibold rounded-lg bg-[#1E252A] text-white border border-[#2F373E] cursor-pointer"
            >
              <option value="all" className="text-[#121619] bg-white">
                كل الفئات
              </option>
              {HARAJ_CATEGORIES.map((c) => (
                <option key={c} value={c} className="text-[#121619] bg-white">
                  {HARAJ_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>

            <select
              aria-label="تصفية حسب الحالة"
              value={conditionFilter}
              onChange={(e) =>
                setConditionFilter(e.target.value as 'all' | HarajCondition)
              }
              className="h-9 px-2 text-xs font-semibold rounded-lg bg-[#1E252A] text-white border border-[#2F373E] cursor-pointer"
            >
              <option value="all" className="text-[#121619] bg-white">
                جديد ومستخدم
              </option>
              {HARAJ_CONDITIONS.map((cond) => (
                <option key={cond} value={cond} className="text-[#121619] bg-white">
                  {HARAJ_CONDITION_LABELS[cond]}
                </option>
              ))}
            </select>

            <select
              aria-label="ترتيب الإعلانات"
              value={sortBy}
              onChange={(e) => {
                const next = e.target.value as 'newest' | 'price_asc' | 'price_desc' | 'nearest';
                setSortBy(next);
                if (next === 'nearest' && !userGeoPoint) {
                  void handleNearbyFilter();
                }
              }}
              className="h-9 px-2 text-xs font-semibold rounded-lg bg-[#1E252A] text-white border border-[#2F373E] cursor-pointer"
            >
              <option value="newest" className="text-[#121619] bg-white">
                الأحدث
              </option>
              <option value="nearest" className="text-[#121619] bg-white">
                الأقرب لموقعي
              </option>
              <option value="price_asc" className="text-[#121619] bg-white">
                الأقل سعراً
              </option>
              <option value="price_desc" className="text-[#121619] bg-white">
                الأعلى سعراً
              </option>
            </select>
          </>
        }
        quickToggles={[
          {
            id: 'negotiable',
            label: 'قابل للتفاوض',
            active: onlyNegotiable,
            testId: 'haraj-quick-negotiable',
            onClick: () => setOnlyNegotiable((v) => !v),
          },
          {
            id: 'under50k',
            label: 'تحت 50 ألف',
            active: maxPriceCap === 50000,
            testId: 'haraj-quick-under50k',
            onClick: () =>
              setMaxPriceCap((prev) => (prev === 50000 ? null : 50000)),
          },
          ...(currentUser?.governorate
            ? [
                {
                  id: 'mygov',
                  label: `في ${currentUser.governorate}`,
                  active: govFilter === currentUser.governorate,
                  testId: 'haraj-quick-mygov',
                  onClick: () =>
                    setGovFilter((prev) =>
                      prev === currentUser.governorate
                        ? 'all'
                        : currentUser.governorate
                    ),
                },
              ]
            : []),
        ]}
        trailingActions={
          allowVisitorLayoutSwitch ? (
            <div
              className="hidden sm:inline-flex items-center gap-0.5 p-0.5 rounded-lg border border-[#2F373E] bg-[#1E252A]"
              role="group"
              aria-label="نمط عرض الحراج"
            >
              {HARAJ_LAYOUT_PRESETS.map((preset) => {
                const isActive = activeHarajLayout === preset.id;
                const Icon =
                  preset.id === 'compact_list'
                    ? List
                    : preset.id === 'gallery_bento'
                      ? LayoutTemplate
                      : LayoutGrid;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.shortAr}
                    aria-label={preset.shortAr}
                    onClick={() => setVisitorLayoutOverride(preset.id)}
                    className={`inline-flex items-center justify-center w-8 h-7 rounded-md cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#0E7C5B] text-white'
                        : 'text-gray-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>
          ) : undefined
        }
      />

      <section className="max-w-[1360px] mx-auto px-3 sm:px-6 py-4 space-y-3">
        {/* Header Banner */}
        <div className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden">
          {harajCover && (
            <div className="h-32 sm:h-40 w-full overflow-hidden border-b border-[#E2DFD7]">
              <img
                src={harajCover}
                alt={siteContent.harajTitle}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className="p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#0E5B3A]">
                {siteContent.harajKicker}
              </p>
              <h1 className="text-lg sm:text-xl font-bold text-[#121619]">
                {siteContent.harajTitle}
              </h1>
              <p className="text-xs text-[#4B5563]">
                {siteContent.harajSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {currentUser && (
                <button
                  type="button"
                  onClick={() => setOnlyMine((v) => !v)}
                  className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    onlyMine
                      ? 'border-[#0E5B3A] bg-[#ECFDF5] text-[#0E5B3A]'
                      : 'border-[#E2DFD7] bg-white text-[#4B5563] hover:text-[#121619]'
                  }`}
                >
                  إعلاناتي ({listings.filter((l) => l.sellerId === currentUser.id).length})
                </button>
              )}
              <button
                type="button"
                onClick={openCreateModal}
                className="min-h-[40px] px-4 sm:px-5 py-2 rounded-xl bg-[#0E5B3A] hover:bg-[#0B4A2F] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                {subscriptionEligibility.isAdminBypass
                  ? 'أضف إعلانك في الحراج'
                  : subscriptionEligibility.canPublishFree
                    ? 'انشر إعلانك الأول مجاناً'
                    : `أضف إعلان (${subscriptionEligibility.monthlyFeeYer.toLocaleString('en-US')} ر.ي)`}
              </button>
            </div>
          </div>
          {currentUser && !subscriptionEligibility.isAdminBypass && (
            <div
              data-testid="haraj-subscription-banner"
              className={`px-4 sm:px-5 py-2 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
                subscriptionEligibility.canPublishFree
                  ? 'bg-[#ECFDF5]/60 border-[#E2DFD7] text-[#065F46]'
                  : 'bg-[#FDF8EE] border-[#E6CE9A] text-[#5B4636]'
              }`}
            >
              <span className="font-semibold">
                {subscriptionEligibility.canPublishFree
                  ? `رصيدك المتاح: إعلانك الأول مجاني بالكامل. بعد ذلك رسوم كل إعلان أو تجديد ${subscriptionEligibility.monthlyFeeYer.toLocaleString('en-US')} ر.ي لمدة ${subscriptionEligibility.durationDays} يوماً (يُحذف تلقائياً إن لم يُجدّد).`
                  : `تم استخدام الإعلان المجاني الأول — رسوم نشر الإعلان الجديد أو تجديده ${subscriptionEligibility.monthlyFeeYer.toLocaleString('en-US')} ر.ي من المحفظة لكل إعلان (مدة ${subscriptionEligibility.durationDays} يوماً ويُحذف تلقائياً إن لم يُجدّد).`}
              </span>
              <span className="font-bold font-mono-num tabular-nums text-[#0E5B3A]">
                رصيدك: {formatYER(currentUser.walletBalance || 0)}
              </span>
            </div>
          )}
        </div>

        <InterfacePromoBanners
          config={config}
          placement="haraj"
          onNavigateSection={onNavigateSection}
          compact
        />

        {/* Compact Horizontal Categories & Popular Regions Bar */}
        <HarajSidebar
          categoryCounts={categoryCounts}
          totalActiveCount={totalActiveCount}
          selectedCategory={categoryFilter}
          onSelectCategory={setCategoryFilter}
          governorateCounts={governorateCounts}
          selectedGov={govFilter}
          onSelectGov={setGovFilter}
          onAddListing={openCreateModal}
          onNavigateSection={onNavigateSection}
          subscriptionFeeYer={subscriptionEligibility.monthlyFeeYer}
          subscriptionDays={subscriptionEligibility.durationDays}
        />

            {/* Latest Ads Toolbar (inspired by haraji.com: Nearby, Favorites, Currency, List/Grid toggle) */}
            <div className="bg-white border border-[#E2DFD7] rounded-2xl px-3.5 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-[#121619]">
                  أحدث الإعلانات
                </h2>
                <span className="text-xs font-mono-num tabular-nums text-[#6B7280]">
                  · {visibleListings.length} نتيجة
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleNearbyFilter}
                  disabled={nearbyBusy}
                  aria-pressed={Boolean(currentUser?.governorate && govFilter === currentUser.governorate)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                    currentUser?.governorate && govFilter === currentUser.governorate
                      ? 'bg-[#ECFDF5] border-[#0E5B3A] text-[#0E5B3A]'
                      : 'bg-[#FAF9F5] border-[#E2DFD7] text-[#374151] hover:border-[#0E5B3A]/50'
                  }`}
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>{nearbyBusy ? 'جاري التحديد...' : 'القريب'}</span>
                </button>

                <button
                  type="button"
                  data-testid="haraj-favorites-toggle"
                  onClick={() => setOnlyFavorites((v) => !v)}
                  aria-pressed={onlyFavorites}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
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
                  aria-label="العملة المعروضة في الحراج"
                  data-testid="haraj-currency-select"
                  value={displayCurrency}
                  onChange={(e) =>
                    handleCurrencyChange(e.target.value as SupportedCurrencyCode)
                  }
                  className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#E2DFD7] bg-[#FAF9F5] text-xs font-semibold text-[#121619] cursor-pointer"
                >
                  {SUPPORTED_CURRENCY_CODES.map((code) => (
                    <option key={code} value={code}>
                      {CURRENCY_META[code].shortAr}
                    </option>
                  ))}
                </select>

                {allowVisitorLayoutSwitch && (
                  <div
                    className="inline-flex items-center gap-0.5 p-0.5 rounded-xl border border-[#E2DFD7] bg-[#FAF9F5]"
                    role="group"
                    aria-label="تبديل نمط عرض الإعلانات"
                  >
                    {HARAJ_LAYOUT_PRESETS.map((preset) => {
                      const isActive = activeHarajLayout === preset.id;
                      const Icon =
                        preset.id === 'compact_list'
                          ? List
                          : preset.id === 'gallery_bento'
                            ? LayoutTemplate
                            : LayoutGrid;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          data-testid={`haraj-view-${preset.id}`}
                          title={preset.shortAr}
                          aria-label={preset.shortAr}
                          aria-pressed={isActive}
                          onClick={() => setVisitorLayoutOverride(preset.id)}
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-lg cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-[#0E5B3A] text-white'
                              : 'text-[#4B5563] hover:text-[#121619]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

      {/* Listings View (Admin + Visitor Controlled) */}
      {visibleListings.length === 0 ? (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-10 text-center space-y-3">
          <p className="text-base font-bold text-[#121619]">
            {onlyFavorites
              ? 'لا توجد إعلانات في المفضلة بعد'
              : 'لا توجد إعلانات مطابقة لخيارات البحث الحالية'}
          </p>
          <p className="text-sm text-[#4B5563]">
            {onlyFavorites
              ? 'اضغط على أيقونة القلب في أي إعلان لحفظه والرجوع إليه لاحقاً.'
              : 'جرّب تغيير الفلتر أو بادر بنشر إعلانك الآن مجاناً.'}
          </p>
          {(onlyFavorites || categoryFilter !== 'all' || govFilter !== 'all' || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setOnlyFavorites(false);
                setCategoryFilter('all');
                setGovFilter('all');
                setSearchQuery('');
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0E5B3A] text-white text-xs font-bold cursor-pointer"
            >
              إعادة ضبط الفلاتر
            </button>
          )}
        </div>
      ) : activeHarajLayout === 'compact_list' ? (
        <div
          data-testid="haraj-layout-compact_list"
          className="flex flex-col gap-3"
        >
          {visibleListings.map((item) => {
            const isFav = favoriteIds.includes(item.id);
            const msgCount = messageCounts[item.id] || 0;
            const photoCount = item.images?.length || 0;
            const priceInfo = formatHarajPrice(
              item.price,
              displayCurrency,
              config.currencyConfig
            );
            const shortCode = getHarajShortCode(item.id);
            const fresh = isListingFresh(item.createdAt) || item.condition === 'new';

            return (
              <article
                key={item.id}
                onClick={() => openListingDetail(item)}
                className="bg-white border border-[#E2DFD7] rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-stretch justify-between gap-3.5 hover:border-[#0E5B3A]/60 transition-colors cursor-pointer group"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div className="w-28 h-24 sm:w-36 sm:h-28 rounded-xl bg-[#EFECE4] overflow-hidden relative shrink-0">
                    <ListingPhoto
                      src={item.images[0]}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    {photoCount > 0 && (
                      <span className="absolute bottom-1.5 right-1.5 bg-[#121619]/75 text-white text-[10px] font-mono-num tabular-nums px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                        <Camera className="w-3 h-3" />
                        {photoCount}
                      </span>
                    )}
                    {item.status !== 'active' && (
                      <div className="absolute inset-0 bg-[#121619]/60 flex items-center justify-center">
                        <span className="text-[10px] font-bold text-white px-2 py-0.5 rounded bg-[#121619]/80">
                          {HARAJ_STATUS_LABELS[item.status]}
                        </span>
                      </div>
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
                      <span className="font-semibold text-[#0E7C5B]">
                        {HARAJ_CONDITION_LABELS[item.condition]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{HARAJ_CATEGORY_LABELS[item.category]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{shortCode}</span>
                    </div>

                    <h3 className="text-sm sm:text-base font-bold text-[#121619] line-clamp-1">
                      {item.title}
                    </h3>

                    <p className="text-xs text-[#4B5563] line-clamp-1">
                      {item.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6B7280] pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#0E7C5B]" />
                        {item.governorate} - {item.district}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatRelativeTimeAr(item.createdAt)}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-num tabular-nums">
                        <MessageSquare className="w-3 h-3" />
                        {msgCount}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-num tabular-nums">
                        <Eye className="w-3 h-3" />
                        {item.viewsCount || 0}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 border-t sm:border-t-0 pt-2.5 sm:pt-0 border-[#E2DFD7]">
                  <div className="flex items-center gap-2 sm:flex-col sm:items-end">
                    <div className="text-base sm:text-lg font-bold font-mono-num tabular-nums text-[#0E5B3A] whitespace-nowrap">
                      {priceInfo.primary}
                    </div>
                    {priceInfo.secondary && (
                      <div className="text-[10px] font-mono-num tabular-nums text-[#6B7280]">
                        ≈ {priceInfo.secondary}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="hidden md:flex items-center gap-1.5 text-[11px] text-[#4B5563]">
                      <span
                        className={`w-6 h-6 rounded-full text-[10px] font-bold inline-flex items-center justify-center shrink-0 ${getSellerAvatarTone(item.sellerId)}`}
                      >
                        {getSellerInitials(item.sellerName)}
                      </span>
                      <span className="max-w-[90px] truncate">{item.sellerName}</span>
                    </div>
                    <button
                      type="button"
                      aria-label={isFav ? `إزالة ${item.title} من المفضلة` : `حفظ ${item.title} في المفضلة`}
                      aria-pressed={isFav}
                      onClick={(e) => handleToggleFavorite(item.id, e)}
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                        isFav
                          ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#DC2626]'
                          : 'bg-[#FAF9F5] border-[#E2DFD7] text-[#6B7280] hover:text-[#DC2626]'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : activeHarajLayout === 'gallery_bento' ? (
        <div
          data-testid="haraj-layout-gallery_bento"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4"
        >
          {visibleListings.map((item) => {
            const isFav = favoriteIds.includes(item.id);
            const msgCount = messageCounts[item.id] || 0;
            const photoCount = item.images?.length || 0;
            const priceInfo = formatHarajPrice(
              item.price,
              displayCurrency,
              config.currencyConfig
            );
            const fresh = isListingFresh(item.createdAt) || item.condition === 'new';

            return (
              <article
                key={item.id}
                onClick={() => openListingDetail(item)}
                className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[#0E5B3A]/60 transition-colors cursor-pointer group"
              >
                <div>
                  <div className="aspect-[4/3] w-full bg-[#EFECE4] overflow-hidden relative">
                    <ListingPhoto
                      src={item.images[0]}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    <button
                      type="button"
                      aria-label={isFav ? `إزالة ${item.title} من المفضلة` : `حفظ ${item.title} في المفضلة`}
                      aria-pressed={isFav}
                      onClick={(e) => handleToggleFavorite(item.id, e)}
                      className={`absolute top-2 left-2 w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                        isFav
                          ? 'bg-[#DC2626] text-white'
                          : 'bg-[#121619]/60 text-white hover:bg-[#121619]/80'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                    {photoCount > 0 && (
                      <span className="absolute bottom-2 right-2 bg-[#121619]/75 text-white text-[10px] font-mono-num tabular-nums px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                        <Camera className="w-3 h-3" />
                        {photoCount}
                      </span>
                    )}
                    {item.status !== 'active' && (
                      <div className="absolute inset-0 bg-[#121619]/55 flex items-center justify-center">
                        <span className="bg-white text-[#121619] text-xs font-bold px-3.5 py-1.5 rounded-lg">
                          {HARAJ_STATUS_LABELS[item.status]}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="p-4 space-y-1.5">
                    <div className="text-xs text-[#6B7280] flex flex-wrap items-center gap-x-1.5">
                      {fresh && (
                        <>
                          <span className="font-bold text-[#0E5B3A]">جديد</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span className="font-semibold text-[#0E7C5B]">
                        {HARAJ_CONDITION_LABELS[item.condition]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.governorate} - {item.district}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-[#121619] line-clamp-2 leading-snug">
                      {item.title}
                    </h3>

                    <p className="text-xs text-[#4B5563] line-clamp-2">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-2.5 border-t border-[#E2DFD7] space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <div className="text-base font-bold font-mono-num tabular-nums text-[#0E5B3A] whitespace-nowrap">
                        {priceInfo.primary}
                      </div>
                      {priceInfo.secondary && (
                        <div className="text-[10px] font-mono-num tabular-nums text-[#6B7280]">
                          ≈ {priceInfo.secondary}
                        </div>
                      )}
                    </div>
                    <span className="text-[11px] text-[#6B7280]">
                      {formatRelativeTimeAr(item.createdAt)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B7280]">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-full text-[9px] font-bold inline-flex items-center justify-center shrink-0 ${getSellerAvatarTone(item.sellerId)}`}
                      >
                        {getSellerInitials(item.sellerName)}
                      </span>
                      <span className="truncate">{item.sellerName}</span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0 font-mono-num tabular-nums">
                      <span className="inline-flex items-center gap-0.5">
                        <MessageSquare className="w-3 h-3" />
                        {msgCount}
                      </span>
                      <span className="inline-flex items-center gap-0.5">
                        <Eye className="w-3 h-3" />
                        {item.viewsCount || 0}
                      </span>
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div
          data-testid="haraj-layout-modern_cards"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4"
        >
          {visibleListings.map((item) => {
            const isFav = favoriteIds.includes(item.id);
            const msgCount = messageCounts[item.id] || 0;
            const photoCount = item.images?.length || 0;
            const priceInfo = formatHarajPrice(
              item.price,
              displayCurrency,
              config.currencyConfig
            );
            const shortCode = getHarajShortCode(item.id);
            const fresh = isListingFresh(item.createdAt) || item.condition === 'new';

            return (
              <article
                key={item.id}
                onClick={() => openListingDetail(item)}
                className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[#0E5B3A]/60 transition-colors cursor-pointer group"
              >
                <div>
                  <div className="aspect-[4/3] w-full bg-[#EFECE4] overflow-hidden relative">
                    <ListingPhoto
                      src={item.images[0]}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                    <button
                      type="button"
                      aria-label={isFav ? `إزالة ${item.title} من المفضلة` : `حفظ ${item.title} في المفضلة`}
                      aria-pressed={isFav}
                      onClick={(e) => handleToggleFavorite(item.id, e)}
                      className={`absolute top-2 left-2 w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                        isFav
                          ? 'bg-[#DC2626] text-white'
                          : 'bg-[#121619]/60 text-white hover:bg-[#121619]/80'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                    {photoCount > 0 && (
                      <span className="absolute bottom-2 right-2 bg-[#121619]/75 text-white text-[10px] font-mono-num tabular-nums px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                        <Camera className="w-3 h-3" />
                        {photoCount}
                      </span>
                    )}
                    {item.status !== 'active' && (
                      <div className="absolute inset-0 bg-[#121619]/55 flex items-center justify-center">
                        <span className="bg-white text-[#121619] text-xs font-bold px-3.5 py-1.5 rounded-lg">
                          {HARAJ_STATUS_LABELS[item.status]}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="p-4 space-y-2">
                    {/* Zero-pill plain metadata line */}
                    <div className="text-[11px] text-[#6B7280] flex flex-wrap items-center gap-x-1.5">
                      {fresh && (
                        <>
                          <span className="font-bold text-[#0E5B3A]">جديد</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span className="font-semibold text-[#0E7C5B]">
                        {HARAJ_CONDITION_LABELS[item.condition]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{HARAJ_CATEGORY_LABELS[item.category]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{shortCode}</span>
                    </div>

                    <h3 className="text-base font-bold text-[#121619] line-clamp-2 leading-snug">
                      {item.title}
                    </h3>

                    <p className="text-xs text-[#4B5563] line-clamp-2">
                      {item.description}
                    </p>

                    <div className="text-[11px] text-[#6B7280] flex items-center gap-2 pt-0.5">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 text-[#0E7C5B] shrink-0" />
                        {item.governorate} - {item.district}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">
                        {formatRelativeTimeAr(item.createdAt)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-2.5 border-t border-[#E2DFD7] flex flex-col gap-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <div className="text-base font-bold font-mono-num tabular-nums text-[#0E5B3A] whitespace-nowrap">
                        {priceInfo.primary}
                      </div>
                      {priceInfo.secondary && (
                        <div className="text-[10px] font-mono-num tabular-nums text-[#6B7280]">
                          ≈ {priceInfo.secondary}
                        </div>
                      )}
                    </div>
                    <span className="text-xs font-bold text-[#0E5B3A] group-hover:underline whitespace-nowrap shrink-0">
                      التفاصيل ←
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B7280]">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-full text-[9px] font-bold inline-flex items-center justify-center shrink-0 ${getSellerAvatarTone(item.sellerId)}`}
                      >
                        {getSellerInitials(item.sellerName)}
                      </span>
                      <span className="truncate">{item.sellerName}</span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0 font-mono-num tabular-nums">
                      <span className="inline-flex items-center gap-0.5">
                        <MessageSquare className="w-3 h-3" />
                        {msgCount}
                      </span>
                      <span className="inline-flex items-center gap-0.5">
                        <Eye className="w-3 h-3" />
                        {item.viewsCount || 0}
                      </span>
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Haraj Subscription Activation Modal */}
      {showSubModal && (
        <div
          className="fixed inset-0 z-[120] bg-[#121619]/65 backdrop-blur-xs flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label="تفعيل اشتراك نشر إعلانات الحراج"
          onClick={(e) => {
            if (e.target === e.currentTarget && !subBusy) setShowSubModal(false);
          }}
        >
          <div className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2DFD7] flex items-center justify-between bg-[#FCFBF8]">
              <h2 className="text-base font-bold text-[#121619]">
                باقة نشر إعلانات الحراج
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
                  تم استهلاك إعلانك المجاني الأول
                </div>
                <div className="text-2xl font-bold font-mono-num tabular-nums text-[#0E5B3A]">
                  {formatYER(subscriptionEligibility.monthlyFeeYer)}
                </div>
                <div className="text-xs text-[#4B5563]">
                  نشر إعلانات حراج مفتوحة لمدة {subscriptionEligibility.durationDays} يوماً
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
                يتم خصم رسوم الباقة مباشرة من رصيد محفظتك في المنصة وتفعيل الاشتراك فوراً. يمكنك بعدها نشر عدد غير محدود من الإعلانات طوال مدة الباقة.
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
                      setFeedback('تم تفعيل اشتراك الحراج بنجاح! يمكنك نشر إعلانك الآن.');
                      setEditingListingId(null);
                      setShowCreateModal(true);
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
                  className="min-h-[44px] px-5 rounded-xl bg-[#0E5B3A] hover:bg-[#0B4A2F] text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-60"
                >
                  {subBusy ? 'جاري التفعيل...' : 'تفعيل الاشتراك من المحفظة'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Listing Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-[#121619]/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingListingId ? 'تعديل إعلان الحراج' : 'إضافة إعلان حراج'}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCreateModal(false);
          }}
        >
          <div className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2DFD7] flex items-center justify-between bg-[#FCFBF8] shrink-0">
              <h2 className="text-base sm:text-lg font-bold text-[#121619]">
                {editingListingId
                  ? 'تعديل بيانات الإعلان'
                  : 'نشر إعلان جديد في سوق الحراج'}
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[#4B5563] hover:bg-[#F7F6F2] cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitListing}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4"
            >
              {errorMsg && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                  عنوان الإعلان (السلعة / الموديل)
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="مثال: سيارة هايلكس 2018 أو كنب صالة 6 مقاعد"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] text-sm text-[#121619]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                    الفئة
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) =>
                      setFormCategory(e.target.value as HarajCategory)
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm"
                  >
                    {HARAJ_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {HARAJ_CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                    الحالة
                  </label>
                  <select
                    value={formCondition}
                    onChange={(e) =>
                      setFormCondition(e.target.value as HarajCondition)
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm"
                  >
                    {HARAJ_CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {HARAJ_CONDITION_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                    السعر المطلوب (ر.ي)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    placeholder="مثال: 150000"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] text-sm font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                    المحافظة
                  </label>
                  <select
                    value={formGov}
                    onChange={(e) => {
                      const next = e.target.value;
                      setFormGov(next);
                      setFormDistrict(
                        activeGovs.find((g) => g.name === next)?.districts[0] ||
                          ''
                      );
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm"
                  >
                    {activeGovs.map((g) => (
                      <option key={g.id} value={g.name}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                    المديرية
                  </label>
                  <select
                    value={formDistrict}
                    onChange={(e) => setFormDistrict(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm"
                  >
                    {formDistricts.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                    مركبة الشحن المقترحة
                  </label>
                  <select
                    value={formVehicle}
                    onChange={(e) =>
                      setFormVehicle(e.target.value as TransportVehicleType)
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm"
                  >
                    {(
                      ['motorcycle', 'sedan', 'pickup', 'truck'] as const
                    ).map((v) => (
                      <option key={v} value={v}>
                        {TRANSPORT_VEHICLE_LABELS[v]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <input
                  type="text"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  placeholder="وصف الحي أو المعلم القريب للاستلام (اختياري)"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] text-sm"
                />
                <label className="min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-[#F7F6F2] flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formNegotiable}
                    onChange={(e) => setFormNegotiable(e.target.checked)}
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                  السعر قابل للتفاوض مع المشتري
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                  الوصف التفصيلي والمواصفات
                </label>
                <textarea
                  required
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="اشرح حالة السلعة، العيوب إن وجدت، والملحقات المشمولة..."
                  className="w-full px-3 py-2 rounded-xl border border-[#D1CEC5] text-sm"
                />
              </div>

              {/* Photo Upload */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#4B5563]">
                    صور السلعة (حتى 4 صور — التقاط بالكاميرا أو رفع من الاستوديو)
                  </span>
                  {formImages.length < 4 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="text-xs font-bold text-white bg-[#0E7C5B] hover:bg-[#0B6449] px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 cursor-pointer min-h-[44px] transition-colors whitespace-nowrap">
                        <Camera className="w-4 h-4 shrink-0" />
                        <span>تصوير بالكاميرا</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleImageUpload}
                          className="hidden"
                        />
                      </label>
                      <label className="text-xs font-bold text-[#121619] bg-[#F7F6F2] hover:bg-[#ECEAE3] border border-[#D1CEC5] px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 cursor-pointer min-h-[44px] transition-colors whitespace-nowrap">
                        <ImagePlus className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                        <span>من الاستوديو</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={handleImageUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {formImages.length > 0 && (
                  <div className="grid grid-cols-4 gap-2">
                    {formImages.map((img, i) => (
                      <div
                        key={i}
                        className="relative aspect-square rounded-xl overflow-hidden border border-[#E2DFD7] bg-[#121619] flex items-center justify-center"
                      >
                        <ListingPhoto src={img} alt={`صورة ${i + 1}`} className="w-full h-full object-contain" />
                        <button
                          type="button"
                          onClick={() =>
                            setFormImages((prev) =>
                              prev.filter((_, idx) => idx !== i)
                            )
                          }
                          className="absolute top-1 left-1 w-7 h-7 rounded-lg bg-[#121619]/85 text-white flex items-center justify-center cursor-pointer shadow-md"
                          aria-label="حذف الصورة"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Sticky Modal Footer */}
              <div className="sticky bottom-0 bg-white pt-3 border-t border-[#E2DFD7] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D1CEC5] text-sm font-semibold text-[#4B5563] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={formBusy}
                  className="min-h-[44px] px-6 py-2 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                >
                  {formBusy
                    ? 'جاري النشر...'
                    : editingListingId
                      ? 'حفظ التعديلات'
                      : 'نشر الإعلان فوراً'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Listing Detail Modal */}
      {selectedListing && (
        <div
          className="fixed inset-0 z-50 bg-[#121619]/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={selectedListing.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedListingId(null);
          }}
        >
          <div className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden">
            {/* Sticky Header */}
            <div className="px-5 py-3.5 border-b border-[#E2DFD7] flex items-center justify-between gap-3 bg-[#FCFBF8] shrink-0">
              <div className="min-w-0">
                <div className="text-xs text-[#6B7280] flex flex-wrap items-center gap-1.5">
                  <span className="font-mono-num font-bold text-[#0E5B3A]">
                    {getHarajShortCode(selectedListing.id)}
                  </span>
                  <span>·</span>
                  <span className="font-semibold text-[#0E7C5B]">
                    {HARAJ_CONDITION_LABELS[selectedListing.condition]}
                  </span>
                  <span>·</span>
                  <span>{HARAJ_CATEGORY_LABELS[selectedListing.category]}</span>
                  <span>·</span>
                  <span>{HARAJ_STATUS_LABELS[selectedListing.status]}</span>
                  <span>·</span>
                  <span>{formatRelativeTimeAr(selectedListing.createdAt)}</span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-[#121619] truncate">
                  {selectedListing.title}
                </h2>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleFavorite(selectedListing.id)}
                  aria-pressed={favoriteIds.includes(selectedListing.id)}
                  aria-label="حفظ الإعلان في المفضلة"
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                    favoriteIds.includes(selectedListing.id)
                      ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#DC2626]'
                      : 'bg-white border-[#E2DFD7] text-[#4B5563] hover:text-[#DC2626]'
                  }`}
                >
                  <Heart
                    className={`w-4 h-4 ${
                      favoriteIds.includes(selectedListing.id)
                        ? 'fill-current'
                        : ''
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyShareLink(selectedListing)}
                  aria-label="نسخ رابط ومشاركة الإعلان"
                  className="w-10 h-10 rounded-xl border border-[#E2DFD7] bg-white flex items-center justify-center text-[#4B5563] hover:text-[#0E5B3A] cursor-pointer transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedListingId(null)}
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-[#4B5563] hover:bg-[#F7F6F2] cursor-pointer"
                  aria-label="إغلاق التفاصيل"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div ref={detailScrollRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-6">
              {errorMsg && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                {/* Photos */}
                <div className="md:col-span-6 space-y-2.5">
                  <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-[#E2DFD7] bg-[#121619] flex items-center justify-center">
                    <ListingPhoto
                      src={selectedListing.images[activeImageIdx]}
                      alt={selectedListing.title}
                      className="w-full h-full object-contain"
                    />
                  </div>

                  {selectedListing.images.length > 1 && (
                    <div className="grid grid-cols-4 gap-2">
                      {selectedListing.images.map((img, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setActiveImageIdx(idx)}
                          className={`aspect-square rounded-xl overflow-hidden border cursor-pointer ${
                            activeImageIdx === idx
                              ? 'border-[#0E7C5B] ring-2 ring-[#0E7C5B]/30'
                              : 'border-[#E2DFD7]'
                          }`}
                        >
                          <ListingPhoto src={img} alt={`صورة ${idx + 1}`} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Details + Actions */}
                <div className="md:col-span-6 space-y-4">
                  <div className="flex items-baseline justify-between gap-2 border-b border-[#E2DFD7] pb-3">
                    <div>
                      {(() => {
                        const priceInfo = formatHarajPrice(
                          selectedListing.price,
                          displayCurrency,
                          config.currencyConfig
                        );
                        return (
                          <>
                            <div className="text-2xl font-bold font-mono-num tabular-nums text-[#0E5B3A]">
                              {priceInfo.primary}
                            </div>
                            {priceInfo.secondary && (
                              <div className="text-xs font-mono-num tabular-nums text-[#6B7280] mt-0.5">
                                يعادل تقريباً {priceInfo.secondary}
                              </div>
                            )}
                          </>
                        );
                      })()}
                      <div className="text-xs text-[#6B7280] mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span>
                          {selectedListing.negotiable
                            ? 'السعر قابل للتفاوض المباشر'
                            : 'سعر نهائي محدد'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono-num tabular-nums">
                          <Eye className="w-3.5 h-3.5" />
                          {selectedListing.viewsCount || 0} مشاهدة
                        </span>
                      </div>
                    </div>

                    <div className="text-left text-xs text-[#4B5563]">
                      <div className="font-bold text-[#121619] flex items-center justify-end gap-1.5">
                        <span
                          className={`w-6 h-6 rounded-full text-[10px] font-bold inline-flex items-center justify-center shrink-0 ${getSellerAvatarTone(selectedListing.sellerId)}`}
                        >
                          {getSellerInitials(selectedListing.sellerName)}
                        </span>
                        <span>{selectedListing.sellerName}</span>
                        <Star className="w-3.5 h-3.5 text-[#D4A459] fill-current" />
                        <span>{selectedListing.sellerRating}</span>
                      </div>
                      <div className="flex items-center justify-end gap-1 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-[#0E7C5B]" />
                        <span>
                          {selectedListing.governorate} ·{' '}
                          {selectedListing.district}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-[#121619] leading-relaxed whitespace-pre-line">
                    {selectedListing.description}
                  </p>

                  {selectedListing.address && (
                    <div className="text-xs text-[#4B5563] bg-[#F7F6F2] rounded-xl px-3 py-2 border border-[#E2DFD7]">
                      موقع المعاينة والاستلام: {selectedListing.address}
                    </div>
                  )}

                  <div className="text-xs text-[#4B5563] flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-[#0E7C5B]" />
                    <span>
                      مركبة الشحن المناسبة:{' '}
                      <strong>
                        {
                          TRANSPORT_VEHICLE_LABELS[
                            selectedListing.suggestedVehicle
                          ]
                        }
                      </strong>
                    </span>
                  </div>

                  <div
                    data-testid="haraj-escrow-steps-bar"
                    className="p-3 bg-[#ECFDF5]/80 border border-[#0E7C5B]/30 rounded-xl space-y-1.5"
                  >
                    <div className="text-[11px] font-bold text-[#065F46] flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                      <span>مسار الشراء الآمن في الحراج (الضمان الرباعي)</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] font-semibold text-[#121619] text-center">
                      <div className="bg-white border border-[#A7F3D0] rounded-lg px-2 py-1.5">
                        1. حجز الضمان
                      </div>
                      <div className="bg-white border border-[#A7F3D0] rounded-lg px-2 py-1.5">
                        2. طلب ناقل للشحن
                      </div>
                      <div className="bg-white border border-[#A7F3D0] rounded-lg px-2 py-1.5">
                        3. تأكيد الاستلام بـ PIN
                      </div>
                    </div>
                  </div>

                  {/* Primary Action Buttons */}
                  <div className="space-y-2.5 pt-1">
                    {/* Order Driver to Ship this Item */}
                    <button
                      type="button"
                      onClick={() => {
                        const draft = buildHarajShippingDraft(selectedListing);
                        setSelectedListingId(null);
                        onRequestDriverForListing(draft);
                      }}
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Truck className="w-4 h-4" />
                      اطلب سائقاً لشحن هذه السلعة
                    </button>

                    {/* Optional Escrow Buy Button */}
                    {selectedListing.status === 'active' &&
                      currentUser?.id !== selectedListing.sellerId && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!currentUser) {
                              onOpenAuth();
                              return;
                            }
                            setShowEscrowBox((v) => !v);
                          }}
                          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#0E7C5B] text-[#0E7C5B] hover:bg-[#ECFDF5] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          شراء بضمان المنصة المالي (حجز المبلغ حتى الاستلام)
                        </button>
                      )}

                    {onRequestCraftsmanService && (
                      <button
                        type="button"
                        onClick={() => {
                          onRequestCraftsmanService({
                            title: `فحص فني / صيانة أو نقل لسلعة حراج: ${selectedListing.title}`,
                            description: `طلب فني معاينة أو صيانة أو نقل أثاث ومعدات لسلعة الحراج "${selectedListing.title}" (${selectedListing.governorate} - ${selectedListing.district})`,
                            governorate: selectedListing.governorate,
                            district: selectedListing.district,
                            address: selectedListing.address,
                            sourceLabel: 'الحراج',
                          });
                          setSelectedListingId(null);
                        }}
                        className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#121619] hover:bg-[#232A2F] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <Wrench className="w-4 h-4 text-[#D4A459]" />
                        <span>طلب فني صيانة أو نقل أثاث من قسم الحرفيين</span>
                      </button>
                    )}

                    {selectedListing.escrowOrderId && (
                      <button
                        type="button"
                        onClick={() => {
                          const oid = selectedListing.escrowOrderId!;
                          setSelectedListingId(null);
                          onInspectOrder(oid);
                        }}
                        className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#FDF8EE] border border-[#E6CE9A] text-[#9A6F22] text-xs font-bold cursor-pointer"
                      >
                        عرض طلب الضمان المرتبط بهذا الإعلان ←
                      </button>
                    )}

                    {/* Direct Call + Report */}
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`tel:${selectedListing.sellerPhone}`}
                        className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-xs font-bold text-[#121619] hover:bg-[#F7F6F2] flex items-center justify-center gap-1.5"
                      >
                        <Phone className="w-4 h-4 text-[#0E7C5B]" />
                        <span dir="ltr" className="font-mono-num">
                          {selectedListing.sellerPhone}
                        </span>
                      </a>

                      {currentUser?.id !== selectedListing.sellerId && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!currentUser) {
                              onOpenAuth();
                              return;
                            }
                            setShowReportBox((v) => !v);
                          }}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E2DFD7] text-xs font-semibold text-[#4B5563] hover:text-red-600 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" />
                          إبلاغ للإدارة
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Seller Management Controls */}
                  {currentUser &&
                    (currentUser.id === selectedListing.sellerId ||
                      currentUser.role === 'admin') && (
                      <div className="border-t border-[#E2DFD7] pt-3 space-y-2">
                        <div className="text-xs font-bold text-[#4B5563]">
                          إدارة إعلانك
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(selectedListing)}
                            className="min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] text-xs font-semibold text-[#121619] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            تعديل
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await fetch(
                                  `/api/haraj/listings/${encodeURIComponent(selectedListing.id)}/renew`,
                                  {
                                    method: 'POST',
                                    credentials: 'include',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({}),
                                  }
                                );
                                const data = await res.json().catch(() => ({}));
                                if (!res.ok) {
                                  setErrorMsg(data.error || 'تعذر تجديد الإعلان. تأكد من كفاية رصيد المحفظة.');
                                  return;
                                }
                                setFeedback(
                                  data.message ||
                                    `تم تجديد الإعلان لمدة ${subscriptionEligibility.durationDays} يوماً.`
                                );
                                if (data.listing) {
                                  await onUpdateListing(selectedListing.id, {
                                    status: data.listing.status,
                                  });
                                }
                              } catch {
                                setErrorMsg('تعذر الاتصال بالخادم لتجديد الإعلان.');
                              }
                            }}
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#FDF8EE] border border-[#E6CE9A] text-xs font-bold text-[#5B4636] hover:bg-[#F5E9CE] cursor-pointer"
                          >
                            تجديد {subscriptionEligibility.durationDays} يوماً
                            {!subscriptionEligibility.isAdminBypass &&
                            subscriptionEligibility.monthlyFeeYer > 0
                              ? ` (${subscriptionEligibility.monthlyFeeYer.toLocaleString('en-US')} ر.ي)`
                              : ''}
                          </button>

                          {selectedListing.status === 'active' ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await onUpdateListing(selectedListing.id, {
                                  status: 'sold',
                                });
                                setFeedback('تم تحديث حالة الإعلان إلى: تم البيع.');
                              }}
                              className="min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] text-xs font-semibold text-[#0E7C5B] cursor-pointer"
                            >
                              تحديد كـ تم البيع
                            </button>
                          ) : selectedListing.status === 'sold' ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await onUpdateListing(selectedListing.id, {
                                  status: 'active',
                                });
                                setFeedback('تمت إعادة تفعيل الإعلان في الحراج.');
                              }}
                              className="min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] text-xs font-semibold text-[#0E7C5B] cursor-pointer"
                            >
                              إعادة تنشيط الإعلان
                            </button>
                          ) : null}

                          {selectedListing.status !== 'reserved' && (
                            confirmDeleteId === selectedListing.id ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteListing(selectedListing.id);
                                  setSelectedListingId(null);
                                  setFeedback('تم حذف الإعلان بنجاح.');
                                }}
                                className="min-h-[44px] px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
                              >
                                تأكيد الحذف النهائي
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDeleteId(selectedListing.id)
                                }
                                className="min-h-[44px] px-3 py-2 rounded-xl border border-red-200 text-xs font-semibold text-red-600 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                حذف
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    )}
                </div>
              </div>

              {/* Escrow Checkout Box */}
              {showEscrowBox && selectedListing.status === 'active' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setErrorMsg('');
                    const useWallet =
                      escrowPayMethod !== 'cod' && escrowPayFromWallet;
                    const needsRef =
                      !useWallet && escrowPayMethod !== 'cod';
                    let validatedRef: string | undefined;
                    if (needsRef) {
                      const refCheck =
                        validateRealTransferReference(escrowPaymentRef);
                      if (!refCheck.ok) {
                        setErrorMsg(refCheck.error);
                        return;
                      }
                      validatedRef = refCheck.reference;
                    }
                    setEscrowBusy(true);
                    try {
                      const res = await onCreateEscrowOrder(
                        selectedListing.id,
                        {
                          dropoffGovernorate: escrowGov,
                          dropoffDistrict: escrowDist,
                          dropoffAddress: escrowAddress.trim(),
                          paymentMethod: escrowPayMethod,
                          paymentReference: validatedRef,
                          payFromWallet: useWallet,
                        }
                      );
                      setEscrowPaymentRef('');
                      setSelectedListingId(null);
                      onInspectOrder(res.order.id);
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error
                          ? err.message
                          : 'تعذر فتح صفقة الضمان.'
                      );
                    } finally {
                      setEscrowBusy(false);
                    }
                  }}
                  className="bg-[#ECFDF5]/60 border border-[#A7F3D0] rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#121619] flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#0E7C5B]" />
                      إتمام الشراء بحماية الضمان المالي
                    </h3>
                    <span className="text-xs font-bold font-mono-num tabular-nums text-[#0E7C5B]">
                      الإجمالي: {formatYER(selectedListing.price + escrowDeliveryFee)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <select
                      value={escrowGov}
                      onChange={(e) => {
                        const next = e.target.value;
                        setEscrowGov(next);
                        setEscrowDist(
                          activeGovs.find((g) => g.name === next)
                            ?.districts[0] || ''
                        );
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm"
                    >
                      {activeGovs.map((g) => (
                        <option key={g.id} value={g.name}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={escrowDist}
                      onChange={(e) => setEscrowDist(e.target.value)}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm"
                    >
                      {escrowDistricts.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <select
                      value={escrowPayMethod}
                      onChange={(e) =>
                        setEscrowPayMethod(e.target.value as WalletProvider)
                      }
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm"
                    >
                      {activePaymentMethods.map((pm) => (
                        <option key={pm.code} value={pm.code}>
                          {pm.nameAr || WALLET_LABELS[pm.code as WalletProvider] || pm.code}
                        </option>
                      ))}
                    </select>
                  </div>

                  <input
                    type="text"
                    required
                    value={escrowAddress}
                    onChange={(e) => setEscrowAddress(e.target.value)}
                    placeholder="عنوان استلام السلعة بالتفصيل"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] bg-white text-sm"
                  />

                  {escrowPayMethod !== 'cod' && currentUser && (
                    <label className="flex items-center justify-between text-xs font-semibold text-[#121619] bg-white px-3 py-2 rounded-xl border border-[#E2DFD7] cursor-pointer">
                      <span className="flex items-center gap-1.5">
                        <Wallet className="w-4 h-4 text-[#0E7C5B]" />
                        الدفع من رصيد المحفظة بالمنصة ({formatYER(currentUser.walletBalance)})
                      </span>
                      <input
                        type="checkbox"
                        checked={escrowPayFromWallet}
                        onChange={(e) =>
                          setEscrowPayFromWallet(e.target.checked)
                        }
                        className="w-4 h-4 accent-[#0E7C5B]"
                      />
                    </label>
                  )}

                  {escrowPayMethod !== 'cod' && !escrowPayFromWallet && (
                    <div className="p-3 bg-white border border-[#E2DFD7] rounded-xl space-y-2">
                      {(() => {
                        const selectedPm = activePaymentMethods.find(
                          (m) => m.code === escrowPayMethod
                        );
                        const account =
                          selectedPm?.accountNumber ||
                          (escrowPayMethod === 'onecash'
                            ? config.platformOneCashAccount || '770338281'
                            : config.platformJaibAccount || '770338281');
                        return (
                          <div className="text-[11px] text-[#4B5563] space-y-1">
                            <div>
                              حول الإجمالي إلى حساب ضمان المنصة رقم{' '}
                              <strong className="font-mono-num text-[#121619]">
                                {account}
                              </strong>{' '}
                              ثم أدخل رقم إشعار الحوالة الحقيقي:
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
                        id="haraj-escrow-ref"
                        type="text"
                        required
                        aria-label="رقم مرجع الحوالة لصفقة الحراج"
                        value={escrowPaymentRef}
                        onChange={(e) => setEscrowPaymentRef(e.target.value)}
                        placeholder="رقم الحوالة / الإشعار الحقيقي (مثال: JB-992140)"
                        className="w-full min-h-[40px] px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-[#4B5563]">
                    <span>
                      قيمة السلعة: {formatYER(selectedListing.price)} + أجرة
                      التوصيل: {formatYER(escrowDeliveryFee)}
                    </span>
                    <button
                      type="submit"
                      disabled={escrowBusy}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0E7C5B] text-white font-bold cursor-pointer disabled:opacity-60"
                    >
                      {escrowBusy ? 'جاري الحجز...' : 'تأكيد الشراء بالضمان'}
                    </button>
                  </div>
                </form>
              )}

              {/* Report Listing Box */}
              {showReportBox && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setErrorMsg('');
                    setReportBusy(true);
                    try {
                      await onReportListing(selectedListing.id, {
                        reason: reportReason,
                        details: reportDetails.trim() || undefined,
                      });
                      setShowReportBox(false);
                      setReportDetails('');
                      setFeedback(
                        'تم إرسال البلاغ للإدارة وسيتم فحص الإعلان فوراً.'
                      );
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error
                          ? err.message
                          : 'تعذر إرسال البلاغ.'
                      );
                    } finally {
                      setReportBusy(false);
                    }
                  }}
                  className="bg-red-50/70 border border-red-200 rounded-2xl p-4 space-y-3"
                >
                  <div className="text-sm font-bold text-red-800">
                    إبلاغ الإدارة عن مخالفة في هذا الإعلان
                  </div>
                  <select
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-red-200 bg-white text-sm"
                  >
                    <option value="مخالفة شروط النشر أو سعر مضلل">
                      مخالفة شروط النشر أو سعر مضلل
                    </option>
                    <option value="سلعة محظورة أو غير مشروعة">
                      سلعة محظورة أو غير مشروعة
                    </option>
                    <option value="احتيال أو تواصل مريب">
                      احتيال أو تواصل مريب
                    </option>
                    <option value="إعلان مكرر أو غير واضح">
                      إعلان مكرر أو غير واضح
                    </option>
                  </select>
                  <textarea
                    rows={2}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="تفاصيل إضافية للإدارة (اختياري)"
                    className="w-full px-3 py-2 rounded-xl border border-red-200 bg-white text-sm"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowReportBox(false)}
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D1CEC5] bg-white text-xs font-semibold cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={reportBusy}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
                    >
                      {reportBusy ? 'جاري الإرسال...' : 'إرسال البلاغ'}
                    </button>
                  </div>
                </form>
              )}

              {/* Direct Negotiation & Price Offers */}
              <div className="border-t border-[#E2DFD7] pt-4 space-y-3">
                <h3 className="text-sm font-bold text-[#121619] flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-[#0E7C5B]" />
                  المفاوضة المباشرة وسومات السعر ({selectedMessages.length})
                </h3>

                <div className="space-y-2 max-h-60 overflow-y-auto bg-[#F7F6F2] rounded-xl p-3 border border-[#E2DFD7]">
                  {selectedMessages.length === 0 ? (
                    <p className="text-xs text-[#6B7280] text-center py-3">
                      لا توجد رسائل تفاوض بعد — ابدأ بسؤال البائع أو تقديم سومتك.
                    </p>
                  ) : (
                    selectedMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className="bg-white border border-[#E2DFD7] rounded-xl px-3 py-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#121619]">
                            {msg.senderName}
                            {msg.senderId === selectedListing.sellerId
                              ? ' (البائع)'
                              : ''}
                          </span>
                          {typeof msg.offerAmount === 'number' && (
                            <span className="font-bold font-mono-num tabular-nums text-[#0E7C5B]">
                              سومة: {formatYER(msg.offerAmount)}
                            </span>
                          )}
                        </div>
                        <p className="text-[#4B5563]">{msg.text}</p>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!currentUser) {
                      onOpenAuth();
                      return;
                    }
                    if (!chatText.trim()) return;
                    setChatBusy(true);
                    setErrorMsg('');
                    try {
                      await onSendMessage(selectedListing.id, {
                        text: chatText.trim(),
                        offerAmount: chatOffer
                          ? Math.round(Number(chatOffer))
                          : undefined,
                      });
                      setChatText('');
                      setChatOffer('');
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error
                          ? err.message
                          : 'تعذر إرسال الرسالة.'
                      );
                    } finally {
                      setChatBusy(false);
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2"
                >
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="اكتب رسالتك أو استفسارك للبائع..."
                    className="sm:col-span-7 min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    value={chatOffer}
                    onChange={(e) => setChatOffer(e.target.value)}
                    placeholder="سومة السعر (اختياري)"
                    className="sm:col-span-3 min-h-[44px] px-3 py-2 rounded-xl border border-[#D1CEC5] text-sm font-mono-num"
                  />
                  <button
                    type="submit"
                    disabled={chatBusy}
                    className="sm:col-span-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {chatBusy ? 'إرسال...' : 'إرسال'}
                  </button>
                </form>
              </div>

              <SimilarOffersSection
                scope="haraj"
                heading="إعلانات مشابهة"
                categoryKey={selectedListing.category}
                categoryLabel={HARAJ_CATEGORY_LABELS[selectedListing.category]}
                governorate={selectedListing.governorate}
                items={similarListings.map((item) => ({
                  id: item.id,
                  title: item.title,
                  image: item.images?.[0],
                  category: item.category,
                  governorate: item.governorate,
                  price: item.price,
                }))}
                onSelectItem={(id) => {
                  setActiveImageIdx(0);
                  setSelectedListingId(id);
                  detailScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  </div>
);
};
