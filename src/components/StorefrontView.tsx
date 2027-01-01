import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { UnifiedFilterBar } from './UnifiedFilterBar';
import {
  ShoppingBag,
  MapPin,
  ShieldCheck,
  Plus,
  Minus,
  Trash2,
  X,
  Wallet,
  Share2,
  LocateFixed,
  Heart,
  Wrench,
  CalendarClock,
  FileText,
  Film,
  Video,
  Clock,
  Tag,
  BadgeCheck,
  Store,
  Search,
  Check,
  Eye,
  Bell,
  SlidersHorizontal,
  MoreHorizontal,
  Star,
  ArrowRight,
  Coins,
  ChevronLeft,
  ChevronRight,
  Layers,
  Sparkles,
  RotateCcw,
  Columns3,
  LayoutGrid,
  Flag,
  Box,
  Navigation,
  Package,
  Percent,
  Truck,
  Info,
} from 'lucide-react';
import { ExpressiveMascot } from './common/ExpressiveMascot';
import { CharacterDialogueBanner } from './common/CharacterDialogueBanner';
import {
  LUXURY_HERO_BANNER_IMG,
  LuxuryHeroCarousel,
  StorefrontTrustStrip,
  type LuxuryHeroSlide,
} from './storefront/KanzLuxuryChrome';
import {
  FlashOfferCountdownStrip,
  PromoVideosStrip,
} from './storefront/PromoVideosStrip';
import { formatCategoryLabel, formatStoreName } from '../utils/arabicTextHelper';
import { sortStorefrontProducts } from '../utils/merchantStorefrontHelpers';
import {
  formatVariantCountLabel,
  getCardVariantChips,
  getProductDisplayPriceRange,
  isVariantAvailable,
  resolveCartLineKey,
} from '../utils/productVariants';
import { hasReal3DModel } from '../utils/product3dShowcase';
import type { NearbyPlaceItem } from './maps/NearbyDiscoveryMapModal';
import {
  buildGoogleMapsDirectionsUrl,
  doesGovernorateMatch,
  formatDistanceAr,
  getGovernorateCenter,
  haversineDistanceKm,
  isValidLatLng,
  requestBrowserGeoPosition,
  resolveNearestGovernorate,
  sortItemsByNearestLocation,
  type GeoPoint,
} from '../utils/geoLocationEngine';
import type { HealthcareFacility } from '../utils/communityHubEngine';
import {
  isSectionVisible,
  sanitizeCardElements,
  sanitizeGridColumns,
  sanitizeStorefrontSectionOrder,
} from '../utils/uiLayoutControlEngine';
const HERO_IMAGE_URL = '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';

const normalizeSearchText = (value: string) =>
  value
    .toLowerCase()
    .replace(/[أإآا]/g, 'ا')
    .replace(/[ىي]/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[_\-،,.؛:()[\]{}!؟]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const isCloseSearchMatch = (query: string, text: string) => {
  const normalizedQuery = normalizeSearchText(query);
  const normalizedText = normalizeSearchText(text);
  if (!normalizedQuery || normalizedText.includes(normalizedQuery)) return Boolean(normalizedQuery);

  const queryParts = normalizedQuery.split(' ').filter((part) => part.length >= 3);
  if (queryParts.length === 0) return false;

  return queryParts.every((part) =>
    normalizedText
      .split(' ')
      .some((word) => {
        if (word.includes(part) || part.includes(word)) return true;
        if (Math.abs(word.length - part.length) > 2) return false;
        let differences = 0;
        const length = Math.max(word.length, part.length);
        for (let index = 0; index < length; index += 1) {
          if (word[index] !== part[index]) differences += 1;
          if (differences > 1) return false;
        }
        return differences <= 1;
      })
  );
};
import type {
  BusinessOffer,
  CommissionConfig,
  ContentReportTargetType,
  CraftQuote,
  CustomerTrustScore,
  PlatformCategory,
  PlatformOrder,
  PlatformUser,
  ProductItem,
  ProductVariant,
  QuickReview,
  ReviewTargetType,
  StoreVendor,
  SupportedCurrencyCode,
  WalletProvider,
  WalletTransaction,
  YemenGovernorate,
} from '../types/platform';
import {
  ORDER_STATUS_LABELS,
  WALLET_LABELS,
  calculateDeliveryFee,
  calculateOrderFinancials,
  formatYER,
} from '../utils/commissionEngine';
import {
  computeMultiStoreCart,
  prepareShipmentOrderPayloads,
  type MultiStoreCartCalculation,
  type MultiStoreShipment,
} from '../utils/multiStoreCartEngine';
import {
  CURRENCY_META,
  DEFAULT_CURRENCY_CONFIG,
  formatCurrencyAmount,
  sanitizeCurrencyConfig,
} from '../utils/currencyEngine';
import { computeReviewStats } from '../utils/reviewsEngine';
import { calculateSmartZonedDelivery } from '../data/yemenLocations';
import { evaluateCustomerCodEligibility } from '../utils/accountingEngine';
import {
  getActivePaymentMethods,
  validateRealTransferReference,
} from '../utils/paymentMethodsEngine';
import {
  countMatchingItemsForCategory,
  DEFAULT_CATEGORY_FALLBACK_IMAGE,
  getMainCategories,
  getSubCategories,
  matchesCategorySelection,
  resolveCategoryLiveImage,
  resolveItemCategoryLabels,
} from '../utils/categoryEngine';
import {
  CRAFT_QUOTE_STATUS_LABELS,
  sortStoresByPreference,
  type StoreSortMode,
} from '../utils/craftEngine';
import { SocialVideoPlayer } from './media/SocialVideoPlayer';
import { GrowthOffersAndLoyaltyBar } from './growth/GrowthOffersAndLoyaltyBar';
import {
  buildCraftQuotePdfSpec,
  buildCustomerOrdersSummaryPdfSpec,
  buildWalletStatementPdfSpec,
  type PdfDocumentSpec,
} from '../utils/pdfExport';
import { evaluateOfferEffectiveStatus } from '../utils/businessEngine';
import {
  getActiveHeroSlides,
  getActivePromoVideos,
  mergeSiteContent,
  sanitizeSafeMediaUrl,
} from '../utils/siteContentEngine';
import { resolveStoreTheme, resolveStoreType } from '../utils/storeThemeEngine';
import {
  resolveStorefrontColorPalette,
  resolveStorefrontDisplayStyle,
} from '../utils/storefrontLayoutEngine';
import {
  isCustomFloatingButtonColor,
  resolveFloatingButtonPlacement,
  sanitizeFloatingButtonsSettings,
} from '../utils/floatingButtonsConfig';
import { InterfacePromoBanners } from './SiteChromeBanners';
import type { AppSection } from './TopNavbar';
import { notifySystem } from '../utils/systemNotifications';
import { trackStorefrontEvent } from '../utils/storefrontAnalytics';
import { BentoEngagementHub } from './engagement/BentoEngagementHub';
import { ProductDetailModal } from './storefront/ProductDetailModal';
import { ExclusiveOffersModal } from './storefront/ExclusiveOffersModal';
import { mergeMarketFlashDeals } from '../utils/offersShowcaseEngine';
import type { FlashDealItem } from '../utils/engagementClient';

const LazyDocumentExportModal = lazy(() =>
  import('./business/DocumentExportModal').then((m) => ({ default: m.DocumentExportModal }))
);
const LazyQuickReviewsModal = lazy(() =>
  import('./QuickReviewsModal').then((m) => ({ default: m.QuickReviewsModal }))
);
const LazyStorefrontHiddenOptionsDrawer = lazy(() =>
  import('./StorefrontHiddenOptionsDrawer').then((m) => ({ default: m.StorefrontHiddenOptionsDrawer }))
);
const LazyReportContentModal = lazy(() =>
  import('./ReportContentModal').then((m) => ({ default: m.ReportContentModal }))
);
const LazyThreeDProductModelViewer = lazy(() =>
  import('./ThreeDProductModelViewer').then((m) => ({ default: m.ThreeDProductModelViewer }))
);
const LazyNearbyDiscoveryMapModal = lazy(() =>
  import('./maps/NearbyDiscoveryMapModal').then((m) => ({ default: m.NearbyDiscoveryMapModal }))
);

interface CartEntry {
  product: ProductItem;
  qty: number;
  offerId?: string;
  variantId?: string;
  variantLabel?: string;
  variantImage?: string;
  effectiveUnitPrice: number;
}

interface StorefrontViewProps {
  categories?: PlatformCategory[];
  stores: StoreVendor[];
  products: ProductItem[];
  publishedOffers?: BusinessOffer[];
  orders: PlatformOrder[];
  transactions?: WalletTransaction[];
  harajCount?: number;
  realEstateCount?: number;
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  currentUser: PlatformUser | null;
  mapsApiKey?: string;
  customerTrustScore?: CustomerTrustScore;
  initialStoreId?: string | null;
  favoriteStoreIds?: string[];
  followedStoreIds?: string[];
  followedProductIds?: string[];
  craftQuotes?: CraftQuote[];
  reorderPayload?: {
    storeId: string;
    items: { productId: string; qty: number }[];
    token: number;
  } | null;
  onPlaceOrder: (payload: {
    customerName: string;
    customerPhone: string;
    storeId: string;
    dropoffGovernorate: string;
    dropoffDistrict: string;
    dropoffAddress: string;
    dropoffLat?: number;
    dropoffLng?: number;
    items: {
      productId: string;
      title: string;
      qty: number;
      unitPrice: number;
      offerId?: string;
      variantId?: string;
      variantLabel?: string;
    }[];
    paymentMethod: WalletProvider;
    paymentReference?: string;
    payFromWallet: boolean;
    highValueConfirmed?: boolean;
    promoCode?: string;
    scheduledDate?: string;
    scheduledSlot?: string;
    currencyCode?: SupportedCurrencyCode;
    fulfillmentMode?: 'delivery' | 'pickup';
    skipNavigation?: boolean;
  }) => Promise<PlatformOrder>;
  onToggleFavoriteStore?: (storeId: string) => Promise<void>;
  onToggleFollowStore?: (storeId: string) => Promise<void>;
  onToggleFollowProduct?: (productId: string) => Promise<void>;
  onRequestCraftQuote?: (payload: {
    storeId: string;
    problemTitle: string;
    problemDescription: string;
    governorate: string;
    district: string;
    address: string;
    urgency: 'normal' | 'urgent' | 'emergency';
    preferredDate?: string;
    preferredSlot?: string;
  }) => Promise<CraftQuote>;
  onAcceptCraftQuote?: (
    quoteId: string,
    payload: {
      paymentMethod: WalletProvider;
      paymentReference?: string;
      payFromWallet: boolean;
    }
  ) => Promise<void>;
  craftsmanServiceDraft?: {
    title: string;
    description: string;
    governorate: string;
    district: string;
    address?: string;
    sourceLabel: string;
  } | null;
  onClearCraftsmanServiceDraft?: () => void;
  onInspectOrder: (orderId: string) => void;
  onOpenAuth: () => void;
  onNavigateSection?: (section: AppSection) => void;
  reviews?: QuickReview[];
  activeCurrency?: SupportedCurrencyCode;
  onChangeCurrency?: (currency: SupportedCurrencyCode) => void;
  onSubmitQuickReview?: (payload: {
    targetType: ReviewTargetType;
    targetId: string;
    storeId: string;
    rating: number;
    comment: string;
  }) => Promise<QuickReview>;
  onReportContent?: (payload: {
    targetType: ContentReportTargetType;
    targetId: string;
    reason: string;
    details?: string;
  }) => Promise<{ quarantined?: boolean } | void>;
}

export const StorefrontView: React.FC<StorefrontViewProps> = ({
  categories = [],
  stores,
  products,
  publishedOffers = [],
  orders,
  transactions = [],
  harajCount = 0,
  realEstateCount = 0,
  governorates,
  config,
  currentUser,
  mapsApiKey = '',
  customerTrustScore,
  initialStoreId,
  favoriteStoreIds = [],
  followedStoreIds = [],
  followedProductIds = [],
  craftQuotes = [],
  reorderPayload,
  onPlaceOrder,
  onToggleFavoriteStore,
  onToggleFollowStore,
  onToggleFollowProduct,
  onRequestCraftQuote,
  onAcceptCraftQuote,
  craftsmanServiceDraft,
  onClearCraftsmanServiceDraft,
  onInspectOrder,
  onOpenAuth: _onOpenAuth,
  onNavigateSection,
  reviews = [],
  activeCurrency = 'YER',
  onChangeCurrency,
  onSubmitQuickReview,
  onReportContent,
}) => {
  const siteContent = useMemo(
    () => mergeSiteContent(config.siteContent),
    [config.siteContent]
  );
  const floatingButtons = useMemo(
    () => sanitizeFloatingButtonsSettings(siteContent.floatingButtons),
    [siteContent.floatingButtons]
  );
  const floatingCartConfig = floatingButtons.cart;
  const floatingCartPlacement = useMemo(
    () =>
      resolveFloatingButtonPlacement({
        button: 'cart',
        settings: floatingButtons,
        kanzLivePresent: false,
        hasMobileBottomNav: siteContent.defaultBottomNavEnabled !== false,
      }),
    [floatingButtons, siteContent.defaultBottomNavEnabled]
  );
  const heroImageUrl =
    sanitizeSafeMediaUrl(siteContent.storefrontHeroImage, HERO_IMAGE_URL) ||
    HERO_IMAGE_URL;
  const [selectedGov, setSelectedGov] = useState<string>('all');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('all');
  const [vendorFilter, setVendorFilter] = useState<'all' | 'store' | 'craftsman'>(
    'all'
  );
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyOpenNow, setOnlyOpenNow] = useState(false);
  const [sortMode, setSortMode] = useState<StoreSortMode>('default');
  const [gridColumns, setGridColumns] = useState<2 | 3 | 4>(() => {
    try {
      return window.localStorage.getItem('kanz_grid_columns') === '3' ? 3 : 4;
    } catch {
      return 4;
    }
  });
  const handleSetGridColumns = (cols: 2 | 3 | 4) => {
    setGridColumns(cols);
    try {
      window.localStorage.setItem('kanz_grid_columns', String(cols));
    } catch {
      // Ignore storage errors
    }
  };
  const [productSortMode, setProductSortMode] = useState<'default' | 'priceAsc' | 'priceDesc' | 'inStock' | 'nearest'>('default');
  const [nearbyBusy, setNearbyBusy] = useState(false);
  const [optionsDrawerOpen, setOptionsDrawerOpen] = useState(false);
  const [storeMoreMenuOpen, setStoreMoreMenuOpen] = useState(false);
  const [craftQuotesDrawerOpen, setCraftQuotesDrawerOpen] = useState(false);
  const [quickReviewTarget, setQuickReviewTarget] = useState<{
    targetType: ReviewTargetType;
    targetId: string;
    storeId: string;
    title: string;
  } | null>(null);
  const [quickReviewRating, setQuickReviewRating] = useState<number>(5);
  const [quickReviewComment, setQuickReviewComment] = useState<string>('');
  const [quickReviewBusy, setQuickReviewBusy] = useState<boolean>(false);
  const [quickReviewErr, setQuickReviewErr] = useState<string>('');
  const [quickReviewSuccess, setQuickReviewSuccess] = useState<string>('');
  const [reportingProduct, setReportingProduct] = useState<ProductItem | null>(null);
  const [selectedMainCategoryId, setSelectedMainCategoryId] =
    useState<string>('all');
  const [selectedSubCategoryId, setSelectedSubCategoryId] =
    useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllCuratedProducts, setShowAllCuratedProducts] = useState(false);
  const [flashDeals, setFlashDeals] = useState<FlashDealItem[]>([]);
  const [offersModalOpen, setOffersModalOpen] = useState(false);
  const [hubTabRequest, setHubTabRequest] = useState<
    { tab: 'recommended' | 'following' | 'deals' | 'recent'; seq: number } | undefined
  >(undefined);
  const [nearbyMapOpen, setNearbyMapOpen] = useState(false);
  const [nearbyHealthcare, setNearbyHealthcare] = useState<HealthcareFacility[]>([]);
  const [userGeoPoint, setUserGeoPoint] = useState<GeoPoint | null>(null);

  const handleLocateNearbyRegion = async () => {
    setNearbyBusy(true);
    const res = await requestBrowserGeoPosition({ timeoutMs: 10000 });
    setNearbyBusy(false);
    if (!res.ok) {
      notifySystem(res.message, 'info');
      return;
    }
    setUserGeoPoint(res.coords);
    const resolved = resolveNearestGovernorate(res.coords, governorates);
    setSelectedGov(resolved.governorate);
    setSelectedDistrict('all');
    setProductSortMode('nearest');
    notifySystem(
      resolved.insideYemen
        ? `تم تحديد منطقتك الفعلية: ${resolved.governorate} وفرز الأقرب`
        : `موقعك خارج اليمن — عرض أقرب محافظة: ${resolved.governorate}`,
      'success'
    );
  };

  const openUnifiedNearbyMap = () => {
    setNearbyMapOpen(true);
    if (nearbyHealthcare.length === 0) {
      fetch('/api/healthcare/facilities')
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { facilities?: HealthcareFacility[] } | null) => {
          if (Array.isArray(d?.facilities)) {
            setNearbyHealthcare(d.facilities);
          }
        })
        .catch(() => {});
    }
  };

  useEffect(() => {
    trackStorefrontEvent('storefront_visit', {
      storeId: initialStoreId || undefined,
    });
    let active = true;
    fetch('/api/engagement/flash-deals')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; flashDeals?: FlashDealItem[] } | null) => {
        if (active && data?.ok && Array.isArray(data.flashDeals)) {
          setFlashDeals(data.flashDeals);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const [activeStoreId, setActiveStoreId] = useState<string | null>(
    initialStoreId || null
  );
  const [storeInnerSearch, setStoreInnerSearch] = useState('');
  const [storeInnerCatId, setStoreInnerCatId] = useState<string>('all');

  const currencyConfig = useMemo(
    () => sanitizeCurrencyConfig(config.currencyConfig, DEFAULT_CURRENCY_CONFIG),
    [config.currencyConfig]
  );
  const enabledCurrencies = currencyConfig.enabledCurrencies || ['YER'];
  const currentCurrency: SupportedCurrencyCode = enabledCurrencies.includes(
    activeCurrency
  )
    ? activeCurrency
    : currencyConfig.defaultDisplayCurrency || 'YER';
  const fmtPrice = (amountYer: number) =>
    formatCurrencyAmount(amountYer, currentCurrency, currencyConfig, {
      compactDecimals: true,
    });

  const openDedicatedStore = (storeId: string) => {
    setActiveStoreId(storeId);
    setStoreInnerSearch('');
    setStoreInnerCatId('all');
    setSelectedMainCategoryId('all');
    setSelectedSubCategoryId('all');
    setSelectedGov('all');
    setSelectedDistrict('all');
    setVendorFilter('all');
    setOnlyFavorites(false);
    setOnlyOpenNow(false);
    setSearchQuery('');
    setStoreMoreMenuOpen(false);
    setOptionsDrawerOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openQuickReviewModal = (
    targetType: ReviewTargetType,
    targetId: string,
    storeId: string,
    title: string
  ) => {
    setQuickReviewTarget({ targetType, targetId, storeId, title });
    setQuickReviewRating(5);
    setQuickReviewComment('');
    setQuickReviewErr('');
    setQuickReviewSuccess('');
  };

  useEffect(() => {
    setStoreInnerSearch('');
    setStoreInnerCatId('all');
    setStoreMoreMenuOpen(false);
  }, [activeStoreId]);

  useEffect(() => {
    if (activeStoreId) {
      if (
        typeof window !== 'undefined' &&
        window.history.state?.storeId !== activeStoreId
      ) {
        window.history.pushState({ storeId: activeStoreId }, '');
      }
    }
  }, [activeStoreId]);

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      if (activeStoreId) {
        setActiveStoreId(null);
        e.preventDefault();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [activeStoreId]);

  // Quick View (العرض السريع) Modal State & Back-button interception
  const [quickViewProduct, setQuickViewProduct] = useState<ProductItem | null>(null);
  const [quickViewVariantId, setQuickViewVariantId] = useState<string | undefined>(undefined);
  const pendingQuickViewVariantIdRef = useRef<string | undefined>(undefined);

  const openQuickView = (product: ProductItem, variantId?: string) => {
    pendingQuickViewVariantIdRef.current = variantId;
    setQuickViewProduct(product);
  };

  useEffect(() => {
    if (!quickViewProduct) {
      pendingQuickViewVariantIdRef.current = undefined;
      setQuickViewVariantId(undefined);
      return;
    }
    const variants = quickViewProduct.variants || [];
    if (variants.length > 0) {
      const requestedId = pendingQuickViewVariantIdRef.current;
      pendingQuickViewVariantIdRef.current = undefined;
      const requested = requestedId ? variants.find((v) => v.id === requestedId) : undefined;
      const firstAvail = variants.find((v) => isVariantAvailable(v, quickViewProduct.inStock));
      setQuickViewVariantId((requested || firstAvail || variants[0]).id);
    } else {
      pendingQuickViewVariantIdRef.current = undefined;
      setQuickViewVariantId(undefined);
    }
  }, [quickViewProduct]);

  useEffect(() => {
    if (!quickViewProduct) return;
    trackStorefrontEvent('product_view', {
      storeId: quickViewProduct.storeId,
      productId: quickViewProduct.id,
    });
  }, [quickViewProduct]);

  useEffect(() => {
    if (quickViewProduct) {
      if (
        typeof window !== 'undefined' &&
        window.history.state?.quickViewProdId !== quickViewProduct.id
      ) {
        window.history.pushState({ quickViewProdId: quickViewProduct.id }, '');
      }
    }
  }, [quickViewProduct]);

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      if (quickViewProduct) {
        setQuickViewProduct(null);
        e.preventDefault();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [quickViewProduct]);

  useEffect(() => {
    if (!quickViewProduct) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQuickViewProduct(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickViewProduct]);

  const [shareNote, setShareNote] = useState('');
  const [orderConfirmations, setOrderConfirmations] = useState<PlatformOrder[]>([]);
  const orderConfirmation = orderConfirmations[0] || null;
  const setOrderConfirmation = (order: PlatformOrder | null) => {
    setOrderConfirmations(order ? [order] : []);
  };
  const [policyModalOpen, setPolicyModalOpen] = useState(false);

  useEffect(() => {
    if (shareNote) notifySystem(shareNote, 'success');
  }, [shareNote]);
  const cartStorageKey = currentUser
    ? `kanz_cart_draft_${currentUser.id}`
    : 'kanz_cart_draft_guest';
  const [cart, setCart] = useState<CartEntry[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = localStorage.getItem(cartStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [cartOpen, setCartOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(cartStorageKey, JSON.stringify(cart));
    } catch {}
  }, [cart, cartStorageKey]);

  // Quick View (العرض السريع) Modal State
  const [categoryModalMainId, setCategoryModalMainId] = useState<string | null>(null);

  useEffect(() => {
    if (!categoryModalMainId) return;
    trackStorefrontEvent('category_view', { categoryId: categoryModalMainId });
  }, [categoryModalMainId]);

  const [categoryModalSubId, setCategoryModalSubId] = useState<string>('all');
  const [categoryModalSearch, setCategoryModalSearch] = useState<string>('');
  const [categoryModalStoreId, setCategoryModalStoreId] = useState<string>('all');
  const [pendingSwitchProduct, setPendingSwitchProduct] = useState<{
    product: ProductItem;
    offer?: BusinessOffer;
  } | null>(null);

  // Craftsman Quote Modal State
  const [quoteStoreTarget, setQuoteStoreTarget] = useState<StoreVendor | null>(null);
  const [quoteTitle, setQuoteTitle] = useState('');
  const [quoteDesc, setQuoteDesc] = useState('');
  const [quoteGov, setQuoteGov] = useState(
    currentUser?.governorate || governorates[0]?.name || 'أمانة العاصمة'
  );
  const [quoteDist, setQuoteDist] = useState(
    currentUser?.district || governorates[0]?.districts[0] || 'السبعين'
  );
  const [quoteAddress, setQuoteAddress] = useState(
    currentUser?.savedAddress || ''
  );
  const [quoteUrgency, setQuoteUrgency] = useState<
    'normal' | 'urgent' | 'emergency'
  >('normal');
  const [quoteDate, setQuoteDate] = useState('');
  const [quoteSlot, setQuoteSlot] = useState('صباحاً (09:00 - 12:00)');
  const [quoteSaving, setQuoteSaving] = useState(false);
  const [quoteErr, setQuoteErr] = useState('');
  const [quoteAcceptBusyId, setQuoteAcceptBusyId] = useState<string | null>(null);
  const [acceptingQuoteId, setAcceptingQuoteId] = useState<string | null>(null);
  const [quotePayMethod, setQuotePayMethod] = useState<WalletProvider>(
    currentUser?.preferredWallet || 'jaib'
  );
  const [quotePayFromWallet, setQuotePayFromWallet] = useState(false);
  const [quotePaymentRef, setQuotePaymentRef] = useState('');
  const [quoteAcceptErr, setQuoteAcceptErr] = useState('');

  // Checkout state
  const [dropoffGov, setDropoffGov] = useState(
    currentUser?.governorate || governorates[0]?.name || 'أمانة العاصمة'
  );
  const [dropoffDistrict, setDropoffDistrict] = useState(
    currentUser?.district || governorates[0]?.districts[0] || 'السبعين'
  );
  const [dropoffAddress, setDropoffAddress] = useState(
    currentUser?.savedAddress || ''
  );
  const [fulfillmentMode, setFulfillmentMode] = useState<'delivery' | 'pickup'>(
    'delivery'
  );
  const [customerName, setCustomerName] = useState(currentUser?.name || '');
  const [customerPhone, setCustomerPhone] = useState(currentUser?.phone || '');
  const [paymentMethod, setPaymentMethod] = useState<WalletProvider>(
    currentUser?.preferredWallet || 'jaib'
  );
  const [payFromWallet, setPayFromWallet] = useState(false);
  const [highValueConfirmed, setHighValueConfirmed] = useState(false);
  const [paymentRef, setPaymentRef] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledSlot, setScheduledSlot] = useState('');
  const [dropoffLat, setDropoffLat] = useState<number | null>(null);
  const [dropoffLng, setDropoffLng] = useState<number | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsNote, setGpsNote] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);
  const [videoPreviewProduct, setVideoPreviewProduct] = useState<ProductItem | null>(null);
  const [threeDModalProduct, setThreeDModalProduct] = useState<ProductItem | null>(null);
  const [threeDModalVariantId, setThreeDModalVariantId] = useState<string>('');

  useEffect(() => {
    if (
      !pendingSwitchProduct &&
      !videoPreviewProduct &&
      !quoteStoreTarget &&
      !cartOpen &&
      !categoryModalMainId
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pendingSwitchProduct) {
        setPendingSwitchProduct(null);
      } else if (videoPreviewProduct) {
        setVideoPreviewProduct(null);
      } else if (quoteStoreTarget) {
        setQuoteStoreTarget(null);
      } else if (cartOpen) {
        setCartOpen(false);
      } else if (categoryModalMainId) {
        setCategoryModalMainId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingSwitchProduct, videoPreviewProduct, quoteStoreTarget, cartOpen, categoryModalMainId]);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const marketStyle = useMemo(
    () => resolveStorefrontDisplayStyle(siteContent.storefrontDisplayStyle),
    [siteContent.storefrontDisplayStyle]
  );
  const marketPalette = useMemo(
    () => resolveStorefrontColorPalette(siteContent.storefrontColorPalette),
    [siteContent.storefrontColorPalette]
  );
  const showHeroSection = isSectionVisible('hero', siteContent);
  const showCategoriesSection = isSectionVisible('categories', siteContent);
  const cardElements = useMemo(
    () => sanitizeCardElements(siteContent.cardElements),
    [siteContent.cardElements]
  );
  const orderedSections = useMemo(
    () => sanitizeStorefrontSectionOrder(siteContent.storefrontSectionOrder),
    [siteContent.storefrontSectionOrder]
  );
  const marketOffers = useMemo(
    () =>
      mergeMarketFlashDeals({
        flashDeals,
        publishedOffers,
        products,
        stores,
      }),
    [flashDeals, publishedOffers, products, stores]
  );
  const adminGridColumns = sanitizeGridColumns(siteContent.gridColumns, 4);
  useEffect(() => {
    if (siteContent.gridColumns) {
      setGridColumns(adminGridColumns);
    }
  }, [adminGridColumns, siteContent.gridColumns]);
  const gridColsClass =
    gridColumns === 2
      ? 'lg:grid-cols-2'
      : gridColumns === 3
        ? 'lg:grid-cols-3'
        : 'lg:grid-cols-4';

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (initialStoreId) {
      setActiveStoreId(initialStoreId);
      setStoreInnerSearch('');
      setStoreInnerCatId('all');
      setSelectedMainCategoryId('all');
      setSelectedSubCategoryId('all');
      setSelectedGov('all');
      setSelectedDistrict('all');
      setVendorFilter('all');
      setOnlyFavorites(false);
      setOnlyOpenNow(false);
      setSearchQuery('');
    }
  }, [initialStoreId]);

  useEffect(() => {
    if (!reorderPayload || reorderPayload.items.length === 0) return;
    const entries: CartEntry[] = [];
    for (const reqItem of reorderPayload.items) {
      const prod = products.find(
        (p) =>
          p.id === reqItem.productId &&
          p.storeId === reorderPayload.storeId &&
          p.inStock
      );
      if (prod) {
        entries.push({
          product: prod,
          qty: Math.max(1, reqItem.qty),
          effectiveUnitPrice: prod.price,
        });
      }
    }
    if (entries.length > 0) {
      setActiveStoreId(reorderPayload.storeId);
      setCart(entries);
      setCartOpen(true);
    }
  }, [reorderPayload, products]);

  const activePaymentMethods = useMemo(
    () => getActivePaymentMethods(config.paymentMethods, config),
    [config]
  );

  useEffect(() => {
    if (
      activePaymentMethods.length > 0 &&
      !activePaymentMethods.some((m) => m.code === paymentMethod)
    ) {
      setPaymentMethod(activePaymentMethods[0].code as WalletProvider);
    }
  }, [activePaymentMethods, paymentMethod]);

  useEffect(() => {
    if (!craftsmanServiceDraft) return;
    setVendorFilter('craftsman');
    setSelectedGov(craftsmanServiceDraft.governorate || 'all');
    setQuoteTitle(craftsmanServiceDraft.title);
    setQuoteDesc(craftsmanServiceDraft.description);
    if (craftsmanServiceDraft.governorate) setQuoteGov(craftsmanServiceDraft.governorate);
    if (craftsmanServiceDraft.district) setQuoteDist(craftsmanServiceDraft.district);
    if (craftsmanServiceDraft.address) setQuoteAddress(craftsmanServiceDraft.address);
    const matchingCraft =
      stores.find(
        (s) =>
          s.vendorType === 'craftsman' &&
          s.governorate === craftsmanServiceDraft.governorate
      ) || stores.find((s) => s.vendorType === 'craftsman');
    if (matchingCraft && onRequestCraftQuote && currentUser) {
      setQuoteStoreTarget(matchingCraft);
    }
  }, [craftsmanServiceDraft, stores, onRequestCraftQuote, currentUser]);

  const handleShareLink = async (store?: StoreVendor) => {
    const url = new URL(window.location.href);
    url.search = store ? `?store=${encodeURIComponent(store.id)}` : '';
    const shareUrl = url.toString();
    const title = store
      ? `${store.name} — كنز اليمن`
      : 'منصة كنز اليمن — التجارة والخدمات المتكاملة';
    try {
      if (navigator.share) {
        await navigator.share({ title, url: shareUrl });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setShareNote(
        store
          ? `تم نسخ رابط متجر "${store.name}" للمشاركة.`
          : 'تم نسخ رابط المنصة للمشاركة والنشر.'
      );
      window.setTimeout(() => setShareNote(''), 3500);
    } catch {
      setShareNote(`رابط المشاركة جاهز: ${shareUrl}`);
    }
  };

  const hydratedUserKeyRef = useRef<string>('');

  useEffect(() => {
    if (!currentUser) return;
    const nextKey = `${currentUser.id}:${currentUser.name}:${currentUser.phone}:${currentUser.governorate}:${currentUser.district}:${currentUser.savedAddress || ''}:${currentUser.preferredWallet}`;
    if (hydratedUserKeyRef.current === nextKey) return;
    hydratedUserKeyRef.current = nextKey;
    setCustomerName(currentUser.name);
    setCustomerPhone(currentUser.phone);
    setDropoffGov(currentUser.governorate);
    setDropoffDistrict(currentUser.district);
    if (currentUser.savedAddress) setDropoffAddress(currentUser.savedAddress);
    setPaymentMethod(currentUser.preferredWallet);
  }, [currentUser]);

  const allCustomerOrders = useMemo(() => {
    if (!currentUser) return [];
    return orders.filter((o) => o.customerId === currentUser.id);
  }, [orders, currentUser]);

  const myCustomerOrders = useMemo(
    () => allCustomerOrders.slice(0, 3),
    [allCustomerOrders]
  );

  const myCustomerTransactions = useMemo(() => {
    if (!currentUser) return [];
    return transactions.filter(
      (t) =>
        t.actorUserId === currentUser.id ||
        t.fromUser === currentUser.name ||
        t.toUser === currentUser.name
    );
  }, [transactions, currentUser]);

  const districtsForFilter = useMemo(() => {
    if (selectedGov === 'all') return [];
    return governorates.find((g) => g.name === selectedGov)?.districts || [];
  }, [governorates, selectedGov]);

  const districtsForCheckout = useMemo(() => {
    return (
      governorates.find((g) => g.name === dropoffGov)?.districts || ['السبعين']
    );
  }, [governorates, dropoffGov]);

  const storeById = useMemo(
    () => new Map(stores.map((s) => [s.id, s])),
    [stores]
  );

  const activeMainCategories = useMemo(
    () =>
      getMainCategories(categories, {
        activeOnly: true,
        vendorType: vendorFilter,
      }),
    [categories, vendorFilter]
  );

  const activeSubCategories = useMemo(
    () =>
      getSubCategories(categories, selectedMainCategoryId, {
        activeOnly: true,
      }),
    [categories, selectedMainCategoryId]
  );

  useEffect(() => {
    if (
      selectedMainCategoryId !== 'all' &&
      !activeMainCategories.some((c) => c.id === selectedMainCategoryId)
    ) {
      setSelectedMainCategoryId('all');
      setSelectedSubCategoryId('all');
    }
  }, [activeMainCategories, selectedMainCategoryId]);

  useEffect(() => {
    if (
      selectedSubCategoryId !== 'all' &&
      !activeSubCategories.some((c) => c.id === selectedSubCategoryId)
    ) {
      setSelectedSubCategoryId('all');
    }
  }, [activeSubCategories, selectedSubCategoryId]);

  const selectedMainCategoryObj = useMemo(
    () => activeMainCategories.find((c) => c.id === selectedMainCategoryId) || null,
    [activeMainCategories, selectedMainCategoryId]
  );

  // Top Categories Carousel Banner State
  const categoriesScrollRef = useRef<HTMLDivElement>(null);

  const scrollCategories = (direction: 'left' | 'right') => {
    if (!categoriesScrollRef.current) return;
    const scrollAmount = 280;
    const delta = direction === 'left' ? -scrollAmount : scrollAmount;
    categoriesScrollRef.current.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const categoryStatsMap = useMemo(() => {
    const map = new Map<string, { stores: number; products: number }>();
    for (const cat of activeMainCategories) {
      const storesCount = countMatchingItemsForCategory(
        stores,
        categories,
        cat.id
      );
      const prodsCount = countMatchingItemsForCategory(
        products,
        categories,
        cat.id,
        (p) => storeById.get(p.storeId)
      );
      map.set(cat.id, { stores: storesCount, products: prodsCount });
    }
    return map;
  }, [activeMainCategories, stores, products, categories, storeById]);

  useEffect(() => {
    if (!categoryModalMainId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCategoryModalMainId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [categoryModalMainId]);

  const handleSelectMainCategory = (catId: string) => {
    setSelectedMainCategoryId(catId);
    setSelectedSubCategoryId('all');
    if (activeStoreId) {
      const activeSt = storeById.get(activeStoreId);
      if (
        activeSt &&
        catId !== 'all' &&
        !matchesCategorySelection(activeSt, categories, catId, 'all')
      ) {
        setActiveStoreId(null);
      }
    }
  };

  const handleSelectSubCategory = (subId: string) => {
    setSelectedSubCategoryId(subId);
    if (activeStoreId && subId !== 'all') {
      const activeSt = storeById.get(activeStoreId);
      if (
        activeSt &&
        !matchesCategorySelection(
          activeSt,
          categories,
          selectedMainCategoryId,
          subId
        )
      ) {
        setActiveStoreId(null);
      }
    }
  };

  const favoriteSet = useMemo(
    () => new Set(favoriteStoreIds),
    [favoriteStoreIds]
  );

  const followedStoreSet = useMemo(
    () => new Set(followedStoreIds),
    [followedStoreIds]
  );

  const followedProductSet = useMemo(
    () => new Set(followedProductIds),
    [followedProductIds]
  );

  const handleBellFollowStore = async (store: StoreVendor) => {
    if (!currentUser) {
      _onOpenAuth();
      return;
    }
    if (!onToggleFollowStore) return;
    const wasFollowing = followedStoreSet.has(store.id);
    await onToggleFollowStore(store.id);
    setShareNote(
      wasFollowing
        ? `تم إيقاف تنبيهات متجر "${store.name}".`
        : `ستصلك إشعارات كل جديد وعروض متجر "${store.name}".`
    );
    window.setTimeout(() => setShareNote(''), 3500);
  };

  const handleBellFollowProduct = async (product: ProductItem) => {
    if (!currentUser) {
      _onOpenAuth();
      return;
    }
    if (!onToggleFollowProduct) return;
    const wasFollowing = followedProductSet.has(product.id);
    await onToggleFollowProduct(product.id);
    setShareNote(
      wasFollowing
        ? `تم إيقاف تنبيهات سلعة "${product.title}".`
        : `ستصلك إشعارات كل تحديث أو تخفيض لـ "${product.title}".`
    );
    window.setTimeout(() => setShareNote(''), 3500);
  };

  const filteredStores = useMemo(() => {
    const matched = stores.filter((s) => {
      if (vendorFilter !== 'all' && s.vendorType !== vendorFilter) return false;
      if (onlyFavorites && !favoriteSet.has(s.id)) return false;
      if (onlyOpenNow && !s.isOpen) return false;
      if (selectedGov !== 'all' && !doesGovernorateMatch(s.governorate, selectedGov)) return false;
      if (selectedDistrict !== 'all' && s.district !== selectedDistrict)
        return false;
      if (
        !matchesCategorySelection(
          s,
          categories,
          selectedMainCategoryId,
          selectedSubCategoryId
        )
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const searchableStoreText = [
          s.name,
          s.category,
          s.subCategory || '',
          s.craftSpecialty || '',
          s.description,
          s.governorate,
          s.district,
        ].join(' ');
        return isCloseSearchMatch(searchQuery, searchableStoreText);
      }
      return true;
    });
    if (productSortMode === 'nearest') {
      const origin =
        userGeoPoint ||
        (selectedGov !== 'all' ? getGovernorateCenter(selectedGov) : null);
      if (origin) {
        return sortItemsByNearestLocation(matched, origin);
      }
    }
    return sortStoresByPreference(matched, sortMode, favoriteSet);
  }, [
    stores,
    categories,
    vendorFilter,
    onlyFavorites,
    onlyOpenNow,
    favoriteSet,
    sortMode,
    productSortMode,
    userGeoPoint,
    selectedGov,
    selectedDistrict,
    selectedMainCategoryId,
    selectedSubCategoryId,
    searchQuery,
  ]);

  const activeStoreFilterCount =
    (searchQuery.trim() ? 1 : 0) +
    (selectedGov !== 'all' ? 1 : 0) +
    (selectedDistrict !== 'all' ? 1 : 0) +
    (vendorFilter !== 'all' ? 1 : 0) +
    (sortMode !== 'default' ? 1 : 0) +
    (onlyOpenNow ? 1 : 0) +
    (onlyFavorites ? 1 : 0) +
    (selectedMainCategoryId !== 'all' ? 1 : 0) +
    (selectedSubCategoryId !== 'all' ? 1 : 0);

  const handleResetStorefrontFilters = () => {
    setSearchQuery('');
    setSelectedGov('all');
    setSelectedDistrict('all');
    setVendorFilter('all');
    setSortMode('default');
    setProductSortMode('default');
    setOnlyOpenNow(false);
    setOnlyFavorites(false);
    setSelectedMainCategoryId('all');
    setSelectedSubCategoryId('all');
  };

  const displayedProducts = useMemo(() => {
    const filtered = products.filter((p) => {
      const parentStore = storeById.get(p.storeId);
      if (vendorFilter !== 'all' && parentStore && parentStore.vendorType !== vendorFilter) {
        return false;
      }
      if (selectedGov !== 'all' && parentStore && !doesGovernorateMatch(parentStore.governorate, selectedGov)) {
        return false;
      }
      if (selectedDistrict !== 'all' && parentStore && parentStore.district !== selectedDistrict) {
        return false;
      }
      if (activeStoreId && p.storeId !== activeStoreId) return false;
      if (
        activeStoreId &&
        storeInnerCatId !== 'all' &&
        p.categoryId !== storeInnerCatId &&
        p.subCategoryId !== storeInnerCatId &&
        p.category !== storeInnerCatId
      ) {
        return false;
      }
      if (
        !activeStoreId &&
        !matchesCategorySelection(
          p,
          categories,
          selectedMainCategoryId,
          selectedSubCategoryId,
          parentStore
        )
      ) {
        return false;
      }
      const q = (activeStoreId && storeInnerSearch.trim()
        ? storeInnerSearch
        : searchQuery
      )
        .trim()
        .toLowerCase();
      if (q) {
        const searchableProductText = [
          p.title,
          p.category,
          p.subCategory || '',
          p.description,
          p.unitLabel || '',
        ].join(' ');
        return isCloseSearchMatch(q, searchableProductText);
      }
      return true;
    });

    if (productSortMode === 'nearest') {
      const origin =
        userGeoPoint ||
        (selectedGov !== 'all' ? getGovernorateCenter(selectedGov) : null);
      if (origin) {
        const ranked = sortItemsByNearestLocation(
          filtered.map((p) => {
            const st = storeById.get(p.storeId);
            return {
              product: p,
              lat: st?.lat,
              lng: st?.lng,
              governorate: st?.governorate,
            };
          }),
          origin
        );
        return ranked.map((entry) => entry.product);
      }
    }

    if (productSortMode === 'default') {
      return sortStorefrontProducts(filtered);
    }

    return [...filtered].sort((a, b) => {
      if (productSortMode === 'priceAsc') return a.price - b.price;
      if (productSortMode === 'priceDesc') return b.price - a.price;
      if (productSortMode === 'inStock') {
        if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
        return a.title.localeCompare(b.title, 'ar');
      }
      return 0;
    });
  }, [
    products,
    storeById,
    categories,
    vendorFilter,
    selectedGov,
    selectedDistrict,
    selectedMainCategoryId,
    selectedSubCategoryId,
    activeStoreId,
    storeInnerCatId,
    storeInnerSearch,
    searchQuery,
    productSortMode,
    userGeoPoint,
  ]);

  useEffect(() => {
    const query = searchQuery.trim();
    if (!query) return;
    const timeout = window.setTimeout(() => {
      trackStorefrontEvent('search_submit', {
        searchQuery: query,
        resultCount: activeStoreId ? displayedProducts.length : filteredStores.length,
        storeId: activeStoreId || undefined,
      });
    }, 700);
    return () => window.clearTimeout(timeout);
  }, [searchQuery, activeStoreId, displayedProducts.length, filteredStores.length]);

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const activeOffersByStoreId = useMemo(() => {
    const map = new Map<string, BusinessOffer[]>();
    for (const offer of publishedOffers) {
      const prod = productById.get(offer.productId);
      const st = storeById.get(offer.storeId);
      if (!prod || !prod.inStock || (st && !st.isOpen)) continue;
      if (offer.maxQuantity - offer.soldQuantity <= 0) continue;
      if (evaluateOfferEffectiveStatus(offer, prod, nowTick) !== 'active') continue;
      const list = map.get(offer.storeId);
      if (list) list.push(offer);
      else map.set(offer.storeId, [offer]);
    }
    return map;
  }, [publishedOffers, productById, storeById, nowTick]);

  // عروض حصرية للمتجر المحدد فقط — لا تُدمج عروض المتاجر في واجهة عامة واحدة
  const visiblePublishedOffers = useMemo(() => {
    if (!activeStoreId) return [];
    return activeOffersByStoreId.get(activeStoreId) || [];
  }, [activeStoreId, activeOffersByStoreId]);

  const activeSelectedStore = useMemo(
    () => (activeStoreId ? storeById.get(activeStoreId) || null : null),
    [activeStoreId, storeById]
  );

  const activeStoreTheme = useMemo(
    () => resolveStoreTheme(activeSelectedStore?.displayTheme),
    [activeSelectedStore?.displayTheme]
  );

  const activeStoreType = useMemo(
    () =>
      activeSelectedStore
        ? resolveStoreType(
            activeSelectedStore.storeType,
            activeSelectedStore.vendorType
          )
        : null,
    [activeSelectedStore]
  );

  const storeReviewStatsById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeReviewStats>>();
    for (const s of stores) {
      map.set(s.id, computeReviewStats(reviews, { storeId: s.id }));
    }
    return map;
  }, [stores, reviews]);

  const handleQuickReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickReviewTarget) return;
    if (!currentUser) {
      _onOpenAuth();
      return;
    }
    if (!onSubmitQuickReview) return;
    setQuickReviewErr('');
    setQuickReviewSuccess('');
    setQuickReviewBusy(true);
    try {
      await onSubmitQuickReview({
        targetType: quickReviewTarget.targetType,
        targetId: quickReviewTarget.targetId,
        storeId: quickReviewTarget.storeId,
        rating: quickReviewRating,
        comment: quickReviewComment.trim(),
      });
      setQuickReviewComment('');
      setQuickReviewSuccess('تم حفظ مراجعتك السريعة وتحديث التقييم بنجاح.');
    } catch (err) {
      setQuickReviewErr(
        err instanceof Error ? err.message : 'تعذر حفظ المراجعة حالياً.'
      );
    } finally {
      setQuickReviewBusy(false);
    }
  };

  const formatOfferCountdown = (endsAtIso?: string) => {
    if (!endsAtIso) return null;
    const endMs = new Date(endsAtIso).getTime();
    if (!Number.isFinite(endMs)) return null;
    const diffMs = Math.max(0, endMs - nowTick);
    const totalMins = Math.floor(diffMs / 60_000);
    const days = Math.floor(totalMins / (60 * 24));
    const hours = Math.floor((totalMins % (60 * 24)) / 60);
    const mins = totalMins % 60;
    const exactDate = new Date(endMs).toLocaleString('ar-YE', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const remainingText =
      days > 0
        ? `${days} ي ${hours} س`
        : hours > 0
          ? `${hours} س ${mins} د`
          : `${mins} د`;
    return { exactDate, remainingText };
  };

  const rawCartSubtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) => sum + item.effectiveUnitPrice * item.qty,
        0
      ),
    [cart]
  );

  const promoDiscount = useMemo(() => {
    const code = promoCode.trim().toUpperCase();
    if (code === 'KANZ10' || code === 'WASLA10') {
      return Math.round(rawCartSubtotal * 0.1);
    }
    return 0;
  }, [promoCode, rawCartSubtotal]);

  const cartSubtotal = Math.max(0, rawCartSubtotal - promoDiscount);

  const multiStoreCalculation: MultiStoreCartCalculation = useMemo(() => {
    return computeMultiStoreCart({
      cart,
      stores,
      governorates,
      config,
      dropoffGov,
      dropoffDistrict,
      fulfillmentMode,
      promoDiscount,
    });
  }, [
    cart,
    stores,
    governorates,
    config,
    dropoffGov,
    dropoffDistrict,
    fulfillmentMode,
    promoDiscount,
  ]);

  const cartShipments = multiStoreCalculation.shipments;
  const cartStore = cartShipments[0]?.store || null;
  const cartStores = useMemo(
    () => cartShipments.map((s) => s.store).filter(Boolean) as StoreVendor[],
    [cartShipments]
  );
  const estimatedDeliveryFee = multiStoreCalculation.totalDeliveryFee;
  const zonePricing = cartShipments[0]?.zonePricing || null;
  const financialsPreview = multiStoreCalculation.combinedFinancials;

  const codEligibility = useMemo(
    () =>
      evaluateCustomerCodEligibility({
        trustScore: customerTrustScore,
        orderTotal: financialsPreview.totalCustomerPayable,
      }),
    [customerTrustScore, financialsPreview.totalCustomerPayable]
  );

  useEffect(() => {
    if (!codEligibility.isCodAllowed && paymentMethod === 'cod') {
      const firstPrepaid = activePaymentMethods.find((m) => m.code !== 'cod');
      setPaymentMethod((firstPrepaid?.code as WalletProvider) || 'jaib');
    }
  }, [codEligibility.isCodAllowed, paymentMethod, activePaymentMethods]);

  const addToCart = (
    product: ProductItem,
    offer?: BusinessOffer,
    options?: { openDrawer?: boolean; variant?: ProductVariant }
  ) => {
    const selectedVariant = options?.variant;
    if (selectedVariant) {
      if (!isVariantAvailable(selectedVariant, product.inStock)) return;
    } else if (!product.inStock) {
      return;
    }
    setCheckoutError('');
    const unitPrice = offer
      ? offer.offerPrice
      : selectedVariant
        ? selectedVariant.price
        : product.price;
    const offerId = offer?.id;
    const variantId = selectedVariant?.id;
    trackStorefrontEvent('add_to_cart', {
      storeId: product.storeId,
      productId: product.id,
      qty: 1,
      value: unitPrice,
    });
    setCart((prev) => {
      const existing = prev.find(
        (e) =>
          e.product.id === product.id &&
          e.offerId === offerId &&
          e.variantId === variantId
      );
      if (existing) {
        return prev.map((e) =>
          e.product.id === product.id &&
          e.offerId === offerId &&
          e.variantId === variantId
            ? { ...e, qty: e.qty + 1 }
            : e
        );
      }
      return [
        ...prev,
        {
          product,
          qty: 1,
          offerId,
          variantId,
          variantLabel: selectedVariant?.label,
          variantImage: selectedVariant?.image,
          effectiveUnitPrice: unitPrice,
        },
      ];
    });
    if (options?.openDrawer !== false) {
      setCartOpen(true);
    }
  };

  const updateCartQty = (
    productId: string,
    delta: number,
    offerId?: string,
    variantId?: string
  ) => {
    setCart((prev) =>
      prev
        .map((e) => {
          const matchesProduct = e.product.id === productId;
          const matchesOffer = offerId === undefined ? true : e.offerId === offerId;
          const matchesVariant =
            variantId === undefined ? true : (e.variantId || '') === (variantId || '');
          return matchesProduct && matchesOffer && matchesVariant
            ? { ...e, qty: e.qty + delta }
            : e;
        })
        .filter((e) => e.qty > 0)
    );
  };

  const getProductCartQty = (productId: string) =>
    cart
      .filter((e) => e.product.id === productId && !e.offerId)
      .reduce((sum, e) => sum + e.qty, 0);

  const renderProductCartControl = (
    product: ProductItem,
    storeClosed: boolean,
    ctaBg: string,
    options?: {
      addLabel?: string;
      closedLabel?: string;
      outLabel?: string;
      sizeClass?: string;
      fullWidthOnMobile?: boolean;
    }
  ) => {
    const inCartQty = getProductCartQty(product.id);
    const widthCls = options?.fullWidthOnMobile ? 'w-full sm:w-auto justify-between' : '';
    const btnWidthCls = options?.fullWidthOnMobile ? 'w-full sm:w-auto' : '';
    const hasVariants = Boolean(product.variants && product.variants.length > 0);
    if (hasVariants && product.inStock && !storeClosed) {
      return (
        <button
          type="button"
          data-testid={`card-cart-variants-${product.id}`}
          onClick={() => setQuickViewProduct(product)}
          className={`${
            options?.sizeClass || 'px-3.5 py-2 min-h-[38px]'
          } ${btnWidthCls} text-white text-xs font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors inline-flex items-center justify-center gap-1`}
          style={{ backgroundColor: ctaBg }}
        >
          <span>{inCartQty > 0 ? `الأحجام (${inCartQty})` : 'اختر الحجم'}</span>
        </button>
      );
    }

    if (inCartQty > 0 && product.inStock && !storeClosed) {
      return (
        <div
          data-testid={`card-cart-stepper-${product.id}`}
          className={`inline-flex items-center gap-1 bg-[#F7F6F2] border border-[#0E7C5B] rounded-lg p-0.5 shrink-0 ${widthCls}`}
        >
          <button
            type="button"
            data-testid={`card-cart-minus-${product.id}`}
            onClick={() => updateCartQty(product.id, -1)}
            aria-label={`إنقاص ${product.title}`}
            className="w-7 h-7 flex items-center justify-center rounded-md bg-white text-[#121619] hover:bg-[#ECEAE3] cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span
            data-testid={`card-cart-qty-${product.id}`}
            className="min-w-[20px] text-center text-xs font-bold font-mono-num text-[#0E7C5B]"
          >
            {inCartQty}
          </span>
          <button
            type="button"
            data-testid={`card-cart-plus-${product.id}`}
            onClick={() =>
              addToCart(product, undefined, { openDrawer: false })
            }
            aria-label={`زيادة ${product.title}`}
            className="w-7 h-7 flex items-center justify-center rounded-md text-white cursor-pointer"
            style={{ backgroundColor: ctaBg }}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      );
    }

    return (
      <button
        type="button"
        data-testid={`card-cart-add-${product.id}`}
        disabled={!product.inStock || storeClosed}
        onClick={() => addToCart(product, undefined, { openDrawer: false })}
        className={`${
          options?.sizeClass || 'px-3.5 py-2 min-h-[38px]'
        } ${btnWidthCls} text-white text-xs font-bold rounded-lg disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer transition-colors`}
        style={{ backgroundColor: ctaBg }}
      >
        {!product.inStock
          ? options?.outLabel || 'نفذت الكمية'
          : storeClosed
            ? options?.closedLabel || 'مغلق'
            : options?.addLabel || 'أضف للسلة'}
      </button>
    );
  };

  const handleModalQuickAdd = (product: ProductItem, offer?: BusinessOffer) => {
    if (!product.inStock) return;
    if (product.variants && product.variants.length > 0) {
      setQuickViewProduct(product);
      return;
    }
    const parentStore = storeById.get(product.storeId);
    if (parentStore && !parentStore.isOpen) return;
    addToCart(product, offer, { openDrawer: false });
  };

  const modalMainCategory = useMemo(
    () =>
      categoryModalMainId
        ? categories.find((c) => c.id === categoryModalMainId) || null
        : null,
    [categories, categoryModalMainId]
  );

  const modalSubCategories = useMemo(
    () =>
      categoryModalMainId
        ? getSubCategories(categories, categoryModalMainId, { activeOnly: true })
        : [],
    [categories, categoryModalMainId]
  );

  const modalAllCategoryProducts = useMemo(() => {
    if (!categoryModalMainId) return [];
    return products.filter((p) =>
      matchesCategorySelection(
        p,
        categories,
        categoryModalMainId,
        'all',
        storeById.get(p.storeId)
      )
    );
  }, [products, categories, categoryModalMainId, storeById]);

  const modalAvailableStores = useMemo(() => {
    const ids = new Set(modalAllCategoryProducts.map((p) => p.storeId));
    return stores.filter((s) => ids.has(s.id));
  }, [modalAllCategoryProducts, stores]);

  const modalFilteredProducts = useMemo(() => {
    if (!categoryModalMainId) return [];
    const q = categoryModalSearch.trim().toLowerCase();
    const filtered = modalAllCategoryProducts.filter((p) => {
      const parentStore = storeById.get(p.storeId);
      if (
        categoryModalSubId !== 'all' &&
        !matchesCategorySelection(
          p,
          categories,
          categoryModalMainId,
          categoryModalSubId,
          parentStore
        )
      ) {
        return false;
      }
      if (categoryModalStoreId !== 'all' && p.storeId !== categoryModalStoreId) {
        return false;
      }
      if (q) {
        return isCloseSearchMatch(q, [
          p.title,
          p.description,
          p.category,
          p.subCategory || '',
          p.unitLabel || '',
          parentStore?.name || '',
        ].join(' '));
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (productSortMode === 'priceAsc') return a.price - b.price;
      if (productSortMode === 'priceDesc') return b.price - a.price;
      if (productSortMode === 'inStock') {
        if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
        return a.title.localeCompare(b.title, 'ar');
      }
      return 0;
    });
  }, [
    categoryModalMainId,
    modalAllCategoryProducts,
    categoryModalSubId,
    categoryModalStoreId,
    categoryModalSearch,
    categories,
    storeById,
    productSortMode,
  ]);
  const quickViewOffer = useMemo(() => {
    if (!quickViewProduct) return null;
    return (
      (activeOffersByStoreId.get(quickViewProduct.storeId) || []).find(
        (o) => o.productId === quickViewProduct.id
      ) || null
    );
  }, [quickViewProduct, activeOffersByStoreId]);

  const quickViewSelectedVariant = useMemo(() => {
    if (!quickViewProduct?.variants || quickViewProduct.variants.length === 0) {
      return undefined;
    }
    return (
      quickViewProduct.variants.find((v) => v.id === quickViewVariantId) ||
      quickViewProduct.variants[0]
    );
  }, [quickViewProduct, quickViewVariantId]);

  const quickViewEffectivePrice = useMemo(() => {
    if (!quickViewProduct) return 0;
    if (quickViewOffer) return quickViewOffer.offerPrice;
    if (quickViewSelectedVariant) return quickViewSelectedVariant.price;
    return quickViewProduct.price;
  }, [quickViewProduct, quickViewOffer, quickViewSelectedVariant]);

  const quickViewCanAdd = useMemo(() => {
    if (!quickViewProduct) return false;
    if (quickViewSelectedVariant) {
      return isVariantAvailable(quickViewSelectedVariant, quickViewProduct.inStock);
    }
    return quickViewProduct.inStock;
  }, [quickViewProduct, quickViewSelectedVariant]);

  const quickViewCartEntry = useMemo(() => {
    if (!quickViewProduct) return null;
    return (
      cart.find(
        (e) =>
          e.product.id === quickViewProduct.id &&
          e.offerId === quickViewOffer?.id &&
          e.variantId === quickViewSelectedVariant?.id
      ) || null
    );
  }, [quickViewProduct, quickViewOffer, quickViewSelectedVariant, cart]);

  const quickViewCartQty = quickViewCartEntry?.qty || 0;

  const handleCaptureCheckoutGps = () => {
    setCheckoutError('');
    setGpsNote('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setCheckoutError('المتصفح الحالي لا يدعم تحديد الموقع الجغرافي (GPS).');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setDropoffLat(lat);
        setDropoffLng(lng);
        setGpsAccuracy(Math.round(pos.coords.accuracy || 0));
        setGpsNote(`تم تثبيت موقعك الفعلي بدقة ${Math.round(pos.coords.accuracy || 0)} متر.`);
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        setCheckoutError(
          'تعذر الوصول لموقع GPS من الجهاز. يرجى منح صلاحية الموقع أو إدخال العنوان يدوياً.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError('');
    if (cartShipments.length === 0 || cart.length === 0) {
      trackStorefrontEvent('checkout_error', { reason: 'empty_cart' });
      setCheckoutError('سلة الطلب فارغة.');
      return;
    }
    if (fulfillmentMode === 'delivery' && !dropoffAddress.trim()) {
      trackStorefrontEvent('checkout_error', { reason: 'missing_address' });
      setCheckoutError('يرجى تحديد عنوان الاستلام (الشارع والمعلم الأقرب).');
      return;
    }
    const totalPayable = financialsPreview.totalCustomerPayable;
    if (payFromWallet) {
      if (!currentUser || currentUser.walletBalance < totalPayable) {
        setCheckoutError(
          `رصيد محفظتك (${fmtPrice(currentUser?.walletBalance || 0)}) لا يكفي لتغطية إجمالي الطلبات والتوصيل (${fmtPrice(totalPayable)}).`
        );
        return;
      }
    }
    if (!payFromWallet && paymentMethod === 'cod' && !codEligibility.isCodAllowed) {
      setCheckoutError(
        codEligibility.reason ||
          'الدفع عند الاستلام موقوف مؤقتاً لهذا الحساب؛ يرجى استخدام إحدى المحافظ الإلكترونية.'
      );
      return;
    }
    if (
      !payFromWallet &&
      paymentMethod === 'cod' &&
      codEligibility.requiresHighValueConfirmation &&
      !highValueConfirmed
    ) {
      setCheckoutError(
        'الطلبات بقيمة 50,000 ر.ي فأكثر بنظام الدفع عند الاستلام تتطلب تأكيد الجدية قبل الإرسال.'
      );
      return;
    }
    const selectedPm = activePaymentMethods.find((m) => m.code === paymentMethod);
    const requiresRef =
      !payFromWallet &&
      paymentMethod !== 'cod' &&
      selectedPm?.requiresReference !== false;
    let normalizedRef: string | undefined = paymentRef.trim() || undefined;
    if (requiresRef) {
      const refCheck = validateRealTransferReference(paymentRef);
      if (!refCheck.ok) {
        setCheckoutError(refCheck.error);
        return;
      }
      normalizedRef = refCheck.reference;
    }

    setSubmitting(true);
    try {
      const payloads = prepareShipmentOrderPayloads({
        calculation: multiStoreCalculation,
        customerName: customerName.trim() || currentUser?.name || 'عميل كنز اليمن',
        customerPhone: customerPhone.trim() || currentUser?.phone || '',
        dropoffAddress: dropoffAddress.trim(),
        dropoffLat: dropoffLat ?? undefined,
        dropoffLng: dropoffLng ?? undefined,
        fulfillmentMode,
        paymentMethod,
        paymentReference: normalizedRef,
        payFromWallet,
        highValueConfirmed:
          paymentMethod === 'cod' && codEligibility.requiresHighValueConfirmation
            ? highValueConfirmed
            : undefined,
        promoCode: promoCode.trim() || undefined,
        scheduledDate: scheduledDate || undefined,
        scheduledSlot: scheduledSlot || undefined,
        currencyCode: currentCurrency,
      });

      const createdOrders: PlatformOrder[] = [];
      for (let i = 0; i < payloads.length; i++) {
        const payload = payloads[i];
        const createdOrder = await onPlaceOrder({
          customerName: payload.customerName,
          customerPhone: payload.customerPhone,
          storeId: payload.storeId,
          dropoffGovernorate: payload.dropoffGovernorate,
          dropoffDistrict: payload.dropoffDistrict,
          dropoffAddress: payload.dropoffAddress,
          dropoffLat: payload.dropoffLat,
          dropoffLng: payload.dropoffLng,
          items: payload.items,
          paymentMethod: payload.paymentMethod,
          paymentReference: payload.paymentReference,
          payFromWallet: payload.payFromWallet,
          highValueConfirmed: payload.highValueConfirmed,
          promoCode: payload.promoCode,
          scheduledDate: payload.scheduledDate,
          scheduledSlot: payload.scheduledSlot,
          currencyCode: payload.currencyCode,
          fulfillmentMode: payload.fulfillmentMode,
          skipNavigation: true,
        });
        createdOrders.push(createdOrder);
        trackStorefrontEvent('order_created', {
          storeId: createdOrder.storeId,
          qty: createdOrder.items.reduce((sum, item) => sum + item.qty, 0),
          value: createdOrder.financials.totalCustomerPayable,
        });
      }

      setOrderConfirmations(createdOrders);
      setCart([]);
      setCartOpen(false);
      setPaymentRef('');
      setHighValueConfirmed(false);
      setPromoCode('');
      setScheduledDate('');
      setScheduledSlot('');
      setDropoffLat(null);
      setDropoffLng(null);
      setGpsAccuracy(null);
      setGpsNote('');
    } catch (err) {
      setCheckoutError(
        err instanceof Error
          ? err.message
          : 'حدث خطأ في الاتصال بالخادم أثناء تثبيت الطلب.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const totalItemsInCart = cart.reduce((sum, item) => sum + item.qty, 0);

  useEffect(() => {
    if (!cartOpen) return;
    trackStorefrontEvent('cart_open', {
      storeId: cartStore?.id,
      qty: totalItemsInCart,
      value: cartSubtotal,
    });
    if (cart.length > 0) {
      trackStorefrontEvent('checkout_open', {
        storeId: cartStore?.id,
        qty: totalItemsInCart,
        value: cartSubtotal,
      });
    }
  }, [cartOpen]);
  const hasActiveStoreFilters =
    Boolean(searchQuery.trim()) ||
    selectedGov !== 'all' ||
    selectedDistrict !== 'all' ||
    vendorFilter !== 'all' ||
    onlyFavorites ||
    onlyOpenNow ||
    sortMode !== 'default' ||
    productSortMode !== 'default' ||
    selectedMainCategoryId !== 'all' ||
    selectedSubCategoryId !== 'all';

  const categoriesCarouselBanner = (
    <section
      id="categories-carousel-banner"
      data-testid="categories-carousel-banner"
      aria-label="شريط الأقسام والأنشطة الرئيسية"
      className="relative py-1"
    >
      <div className="mb-2.5 sm:mb-3 flex items-center justify-between gap-2" dir="rtl">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="kanz-chip kanz-chip-ai">واجهة العميل</span>
            <span className="kanz-chip kanz-chip-live">تسوق ذكي</span>
          </div>
          <div className="flex items-baseline gap-2 min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-[#1C1917] truncate font-display">
              الأقسام والأنشطة الرئيسية
            </h3>
            <span className="hidden sm:inline text-xs text-[#78716C] tabular-nums whitespace-nowrap">
              ({activeMainCategories.length} قسم)
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => scrollCategories('right')}
            aria-label="التمرير إلى السابق"
            className="w-8 h-8 rounded-full border border-[#E6DCCA] bg-[#FAF6EE] text-[#1C1917] flex items-center justify-center hover:bg-[#F1E8D8] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollCategories('left')}
            aria-label="التمرير إلى التالي"
            className="w-8 h-8 rounded-full border border-[#E6DCCA] bg-[#FAF6EE] text-[#1C1917] flex items-center justify-center hover:bg-[#F1E8D8] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Circular Photo Categories and Main Activities Strip */}
      <div
        ref={categoriesScrollRef}
        dir="rtl"
        className="overflow-x-auto overscroll-x-contain scroll-px-1 snap-x snap-mandatory py-1 px-0.5 no-scrollbar"
      >
        <div className="flex items-start justify-start sm:justify-center gap-3 sm:gap-5 w-max min-w-full">
        {/* Exclusive Offers Circle */}
        <button
          type="button"
          data-testid="storefront-exclusive-offers-btn"
          onClick={() => {
            setHubTabRequest({ tab: 'deals', seq: Date.now() });
            setOffersModalOpen(true);
          }}
          className="group w-[72px] sm:w-[86px] shrink-0 snap-start flex flex-col items-center gap-1.5 text-center cursor-pointer"
        >
          <span className="relative w-[62px] h-[62px] sm:w-[74px] sm:h-[74px] rounded-full p-[3px] border border-[#E6DCCA] bg-white group-hover:border-[#C8A24D] transition-colors flex items-center justify-center">
            <span className="w-full h-full rounded-full bg-gradient-to-br from-[#DFBE6A] to-[#C19A41] flex items-center justify-center text-[#FAF6EE] shadow-xs group-hover:scale-[1.04] transition-transform">
              <Percent className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.4]" />
            </span>
            {marketOffers.length > 0 && (
              <span className="absolute -top-1 -left-1 min-w-[20px] h-5 px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-black font-mono-num flex items-center justify-center border-2 border-white shadow-xs">
                {marketOffers.length}
              </span>
            )}
          </span>
          <span className="text-[11px] sm:text-xs font-bold text-[#1C1917] leading-tight line-clamp-2">
            عروض حصرية
          </span>
        </button>

        {/* "All Categories" Circle */}
        <button
          type="button"
          data-testid="carousel-cat-all"
          onClick={() => handleSelectMainCategory('all')}
          aria-pressed={selectedMainCategoryId === 'all'}
          className="group w-[72px] sm:w-[86px] shrink-0 snap-start flex flex-col items-center gap-1.5 text-center cursor-pointer"
        >
          <span
            className={`w-[62px] h-[62px] sm:w-[74px] sm:h-[74px] rounded-full p-[3px] transition-all flex items-center justify-center ${
              selectedMainCategoryId === 'all'
                ? 'border-2 border-[#C8A24D] bg-[#FAF6EE] ring-2 ring-[#C8A24D]/25'
                : 'border border-[#E6DCCA] bg-white group-hover:border-[#C8A24D]'
            }`}
          >
            <img
              src={HERO_IMAGE_URL}
              alt=""
              className="w-full h-full rounded-full object-cover group-hover:scale-[1.05] transition-transform duration-300"
              loading="eager"
              onError={(e) => {
                const target = e.currentTarget;
                if (!target.dataset.fbApplied) {
                  target.dataset.fbApplied = '1';
                  target.src = DEFAULT_CATEGORY_FALLBACK_IMAGE;
                }
              }}
            />
          </span>
          <span
            className={`text-[11px] sm:text-xs font-bold leading-tight line-clamp-2 ${
              selectedMainCategoryId === 'all'
                ? 'text-[#8C6D22]'
                : 'text-[#1C1917]'
            }`}
          >
            كافة الأقسام
          </span>
        </button>

        {/* Active Main Categories Circles */}
        {activeMainCategories.map((cat) => {
          const stats = categoryStatsMap.get(cat.id);
          const storesCount = stats?.stores ?? 0;
          const prodsCount = stats?.products ?? 0;
          const isSelected = selectedMainCategoryId === cat.id;
          const formattedName = formatCategoryLabel(cat.name);
          const liveImg =
            resolveCategoryLiveImage(
              cat,
              stores,
              products,
              categories
            ) || DEFAULT_CATEGORY_FALLBACK_IMAGE;

          return (
            <button
              type="button"
              key={cat.id}
              data-testid={`carousel-cat-${cat.id}`}
              aria-pressed={isSelected}
              title={`${formattedName} - ${storesCount} متجر و${prodsCount} منتج`}
              className="group w-[72px] sm:w-[86px] shrink-0 snap-start flex flex-col items-center gap-1.5 text-center cursor-pointer"
              onClick={() =>
                handleSelectMainCategory(isSelected ? 'all' : cat.id)
              }
            >
              <span
                className={`w-[62px] h-[62px] sm:w-[74px] sm:h-[74px] rounded-full p-[3px] transition-all flex items-center justify-center ${
                  isSelected
                    ? 'border-2 border-[#C8A24D] bg-[#FAF6EE] ring-2 ring-[#C8A24D]/25'
                    : 'border border-[#E6DCCA] bg-white group-hover:border-[#C8A24D]'
                }`}
              >
                <img
                  src={liveImg}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-full h-full rounded-full object-cover group-hover:scale-[1.05] transition-transform duration-300"
                  loading="eager"
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (!target.dataset.fbApplied) {
                      target.dataset.fbApplied = '1';
                      target.src = DEFAULT_CATEGORY_FALLBACK_IMAGE;
                    }
                  }}
                />
              </span>
              <span
                className={`text-[11px] sm:text-xs font-bold leading-tight line-clamp-2 ${
                  isSelected ? 'text-[#8C6D22]' : 'text-[#1C1917]'
                }`}
              >
                {formattedName}
              </span>
            </button>
          );
        })}
        </div>
      </div>

      {selectedMainCategoryId !== 'all' && activeSubCategories.length > 0 && (
        <div className="mt-3 pt-3 border-t border-[#EAE2D3]">
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={() => handleSelectSubCategory('all')}
              aria-pressed={selectedSubCategoryId === 'all'}
              className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                selectedSubCategoryId === 'all'
                  ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              كل تصنيفات {formatCategoryLabel(selectedMainCategoryObj?.name) || 'القسم'}
            </button>
            {activeSubCategories.map((subCategory) => {
              const isSelected = selectedSubCategoryId === subCategory.id;
              return (
                <button
                  key={subCategory.id}
                  type="button"
                  onClick={() => handleSelectSubCategory(subCategory.id)}
                  aria-pressed={isSelected}
                  className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {formatCategoryLabel(subCategory.name)}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );

  const storesSectionContent = (
    <div id="storefront-stores-section" className="space-y-5 scroll-mt-36">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#121619]">
            المتاجر والخدمات العامة
          </h2>
          <p className="text-xs sm:text-sm text-[#4B5563] mt-1 font-mono-num">
            {filteredStores.length} متجر وخدمة معتمدة · اضغط على صورة أي متجر لاستعراض أقسامه ومنتجاته
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="hidden lg:inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3F1EC] border border-[#E2DFD7]"
            role="group"
            aria-label="عدد المتاجر في الصف"
            data-testid="storefront-grid-density-toggle"
          >
            <button
              type="button"
              onClick={() => handleSetGridColumns(3)}
              aria-pressed={gridColumns === 3}
              className={`min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                gridColumns === 3
                  ? 'bg-white text-[#121619] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span>3 في الصف</span>
            </button>
            <button
              type="button"
              onClick={() => handleSetGridColumns(4)}
              aria-pressed={gridColumns === 4}
              className={`min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                gridColumns === 4
                  ? 'bg-white text-[#121619] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>4 في الصف</span>
            </button>
          </div>
          {onNavigateSection &&
            currentUser &&
            (currentUser.role === 'merchant' ||
              currentUser.role === 'craftsman' ||
              currentUser.role === 'admin' ||
              currentUser.role === 'staff') && (
              <button
                type="button"
                onClick={() => onNavigateSection('merchant')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-white text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer"
                style={{ backgroundColor: marketPalette.ctaBg }}
              >
                <Store className="w-3.5 h-3.5" />
                <span>بوابة متجري</span>
              </button>
            )}
        </div>
      </div>

      {filteredStores.length === 0 ? (
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-[#121619]">
            لا توجد متاجر أو خدمات مطابقة لخيارات البحث الحالية.
          </p>
          <button
            type="button"
            onClick={handleResetStorefrontFilters}
            className="px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer"
            style={{ backgroundColor: marketPalette.ctaBg }}
          >
            إظهار كافة المتاجر والخدمات
          </button>
        </div>
      ) : (
        <div
          data-testid="general-stores-grid"
          className={`grid grid-cols-2 md:grid-cols-3 ${gridColsClass} gap-2.5 sm:gap-3.5 lg:gap-4`}
        >
          {filteredStores.map((store) => {
            const storeCats = resolveItemCategoryLabels(store, categories);
            const storeActiveOffers = activeOffersByStoreId.get(store.id) || [];
            const stats = storeReviewStatsById.get(store.id);
            const effectiveRating =
              stats && stats.totalCount > 0 ? stats.averageRating : store.rating;
            const reviewsCount = stats?.totalCount || 0;
            const roleLabel =
              store.vendorType === 'craftsman' ? 'خدمات مهنية' : 'متجر';
            return (
              <article
                key={store.id}
                data-testid={`store-card-${store.id}`}
                className="cv-auto group bg-white border border-[#CFC8BA] hover:border-[#0E7C5B] rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 shadow-[0_1px_3px_rgba(18,22,25,0.05)] hover:shadow-[0_8px_18px_rgba(14,124,91,0.09)]"
              >
                <button
                  type="button"
                  data-testid={`open-store-image-${store.id}`}
                  onClick={() => openDedicatedStore(store.id)}
                  aria-label={`دخول ${formatStoreName(store.name)}`}
                  className="aspect-4/3 w-full bg-[#ECEAE3] overflow-hidden relative block text-right cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7C5B]"
                >
                  {!brokenImages[store.id] ? (
                    <img
                      src={sanitizeSafeMediaUrl(store.image, DEFAULT_CATEGORY_FALLBACK_IMAGE)}
                      alt={formatStoreName(store.name)}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (!target.dataset.fbApplied) {
                          target.dataset.fbApplied = '1';
                          const fallbackCat = categories.find((c) => c.id === store.categoryId);
                          target.src = fallbackCat
                            ? resolveCategoryLiveImage(fallbackCat, stores, products, categories)
                            : DEFAULT_CATEGORY_FALLBACK_IMAGE;
                          return;
                        }
                        setBrokenImages((prev) => ({
                          ...prev,
                          [store.id]: true,
                        }));
                      }}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-xs text-[#4B5563] p-3 text-center">
                      <Store className="w-6 h-6 text-[#0E7C5B]/70" />
                      <span className="line-clamp-2 font-semibold">{formatStoreName(store.name)}</span>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/70 to-transparent pointer-events-none" />
                  <div className="absolute bottom-2 right-2.5 left-2.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-white pointer-events-none">
                    <span className="truncate opacity-95">
                      {store.isOpen ? 'مفتوح الآن' : 'مغلق مؤقتاً'}
                    </span>
                    {storeActiveOffers.length > 0 && (
                      <span className="font-mono-num text-[#A7F3D0]">
                        {storeActiveOffers.length} عرض
                      </span>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => openDedicatedStore(store.id)}
                  className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between text-right gap-2 cursor-pointer"
                >
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#4B5563] flex items-center gap-1 truncate">
                      {store.verified && (
                        <BadgeCheck className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                      )}
                      <span className="truncate">
                        {roleLabel} · {store.governorate}
                      </span>
                    </div>
                    <h3 className="text-[13px] sm:text-sm font-bold text-[#121619] line-clamp-1 group-hover:text-[#0E7C5B] transition-colors">
                      {formatStoreName(store.name)}
                    </h3>
                    <div className="text-[11px] text-[#0E7C5B] font-medium truncate">
                      {formatCategoryLabel(storeCats.mainName)}
                      {storeCats.subName ? ` · ${formatCategoryLabel(storeCats.subName)}` : ''}
                    </div>
                    <p className="hidden sm:line-clamp-2 text-xs text-[#4B5563] leading-relaxed">
                      {store.tagline || store.description}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[#E2DFD7] flex items-center justify-between gap-2 text-[11px] sm:text-xs font-mono-num text-[#4B5563]">
                    <span className="font-semibold text-[#121619] whitespace-nowrap">
                      ★ {Number(effectiveRating ?? 0).toFixed(1)}
                      {reviewsCount > 0 ? ` (${reviewsCount})` : ''}
                    </span>
                    {isValidLatLng(store.lat, store.lng) && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#0E7C5B]">
                        <MapPin className="w-3 h-3 shrink-0" />
                        {userGeoPoint
                          ? formatDistanceAr(
                              haversineDistanceKm(
                                userGeoPoint.lat,
                                userGeoPoint.lng,
                                store.lat!,
                                store.lng!
                              )
                            )
                          : 'على الخريطة'}
                      </span>
                    )}
                    <span className="text-[#0E7C5B] font-semibold whitespace-nowrap">
                      تصفح المتجر ←
                    </span>
                  </div>
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );

  const stripStickyTopClass =
    siteContent.appShellMode === 'command_bar'
      ? 'top-12 md:top-[92px]'
      : siteContent.appShellMode === 'floating_dock'
        ? 'top-12 md:top-14'
        : 'top-14 md:top-16';

  return (
    <div className="pb-24">
      <div className="mx-3 sm:mx-6 mt-3 max-w-[1520px] xl:mx-auto">
        <CharacterDialogueBanner section="storefront" variant="compact" />
      </div>
      {orderConfirmations.length > 0 && (
        <section
          aria-label="تأكيد إنشاء الطلب"
          className="mx-3 sm:mx-6 mt-3 sm:mt-4 max-w-[1520px] xl:mx-auto bg-emerald-50 border border-emerald-300 rounded-2xl p-4 sm:p-5 text-[#121619]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-3 flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <ExpressiveMascot
                  id={orderConfirmations.length > 1 ? 'delivery_scooter' : 'tracking_package'}
                  size="sm"
                  motion={orderConfirmations.length > 1 ? 'cruise' : 'float'}
                />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm sm:text-base font-extrabold text-[#0B6449]">
                      {orderConfirmations.length === 1
                        ? 'تم تأكيد طلبك بنجاح'
                        : `تم تأكيد ${orderConfirmations.length} طلبات بنجاح من متاجر مختلفة`}
                    </span>
                    {orderConfirmations.length > 1 && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#0E7C5B] text-white text-[11px] font-bold">
                        سائق مستقل لكل شحنة
                      </span>
                    )}
                  </div>
                  {orderConfirmations.length > 1 && (
                    <p className="text-[11px] leading-relaxed text-[#2C4A3E]">
                      تم تفصيل رسوم التوصيل وتوزيع الطلبات حسب المتاجر والمحافظات مع تعيين سائق توصيل مستقل لكل مسار لتتبع كل سائق على حدة.
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {orderConfirmations.map((ord, idx) => (
                  <div
                    key={ord.id}
                    className="p-3.5 bg-white border border-emerald-200 rounded-xl space-y-2 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-[#F0F4F1] pb-2">
                      <span className="font-bold text-xs text-[#0B6449] flex items-center gap-1.5 truncate">
                        <Store className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">شحنة {idx + 1}: {ord.storeName}</span>
                      </span>
                      <span className="font-mono-num font-bold text-xs text-[#121619] shrink-0">
                        {ord.trackingCode}
                      </span>
                    </div>

                    <div className="text-xs text-[#4B5563] space-y-1">
                      <div className="flex justify-between">
                        <span>المسار:</span>
                        <span className="font-semibold text-[#121619]">
                          {ord.fulfillmentMode === 'pickup'
                            ? `استلام من المتجر (${ord.pickupGovernorate})`
                            : `${ord.pickupGovernorate} ← ${ord.dropoffGovernorate}`}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>قيمة المنتجات:</span>
                        <span className="font-mono-num font-semibold text-[#121619]">
                          {fmtPrice(ord.financials.orderSubtotal)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>رسوم التوصيل:</span>
                        <span className="font-mono-num font-semibold text-[#0E7C5B]">
                          {ord.fulfillmentMode === 'pickup' ? 'مجاني' : fmtPrice(ord.financials.deliveryFee)}
                          {ord.pickupGovernorate !== ord.dropoffGovernorate && ord.fulfillmentMode !== 'pickup' && (
                            <span className="text-[10px] text-amber-700 mr-1 font-normal">(بين المحافظات)</span>
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-gray-100 font-bold text-[#121619]">
                        <span>إجمالي الشحنة:</span>
                        <span className="font-mono-num text-[#0B6449]">
                          {fmtPrice(ord.financials.totalCustomerPayable)}
                        </span>
                      </div>
                    </div>

                    {ord.items.length > 0 && (
                      <div className="pt-1.5 border-t border-gray-100 space-y-1 text-[11px] text-[#66736C]">
                        {ord.items.map((it) => (
                          <div key={it.productId} className="flex justify-between truncate">
                            <span className="truncate">{it.title} × {it.qty}</span>
                            <span className="font-mono-num shrink-0 mr-2">{fmtPrice(it.unitPrice * it.qty)}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {onInspectOrder && (
                      <button
                        type="button"
                        onClick={() => onInspectOrder(ord.id)}
                        className="w-full mt-1.5 py-1.5 px-2 rounded-lg bg-[#EAF4EF] text-[#0E7C5B] hover:bg-[#D6ECE0] font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        <span>تتبع هذه الشحنة والكابتن</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {onNavigateSection && (
                  <button
                    type="button"
                    onClick={() => onNavigateSection('tracking')}
                    className="h-10 px-5 rounded-lg bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer transition-colors flex items-center gap-2"
                  >
                    <Truck className="w-4 h-4" />
                    <span>تتبع جميع الطلبات في لوحة التتبع</span>
                  </button>
                )}
                {orderConfirmations.length > 1 && (
                  <span className="text-xs text-[#66736C]">
                    الإجمالي الكلي: <strong className="font-mono-num text-[#0B6449] text-sm">{fmtPrice(orderConfirmations.reduce((sum, o) => sum + o.financials.totalCustomerPayable, 0))}</strong>
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setOrderConfirmations([])}
              aria-label="إغلاق تأكيد الطلب"
              className="w-9 h-9 shrink-0 flex items-center justify-center rounded-lg border border-emerald-300 bg-white text-[#4B5563] hover:bg-emerald-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}
      {/* Top Animated Categories & Activities Image Carousel */}
      {!activeStoreId && (showHeroSection || showCategoriesSection) && (
        <div className="bg-white border-b border-[#EAE2D3]">
          <div className="max-w-[1520px] mx-auto px-3 sm:px-6 pt-3 sm:pt-4 pb-3 sm:pb-4 space-y-4">
            {showHeroSection && !activeSelectedStore && (
              <>
                <LuxuryHeroCarousel
                  intervalMs={(siteContent.heroAutoplaySeconds ?? 6) * 1000}
                  slides={getActiveHeroSlides(siteContent).map((slide, idx) => ({
                    id: slide.id,
                    title: slide.title,
                    subtitle: slide.subtitle,
                    ctaLabel: slide.ctaLabel || 'تصفح الآن',
                    image:
                      sanitizeSafeMediaUrl(slide.imageUrl, LUXURY_HERO_BANNER_IMG) ||
                      LUXURY_HERO_BANNER_IMG,
                    imagePosition: idx === 0 ? 'object-left' : 'object-center',
                    onAction: () => {
                      if (slide.externalUrl) {
                        const safeUrl = sanitizeSafeMediaUrl(slide.externalUrl, '');
                        if (safeUrl) {
                          const anchor = document.createElement('a');
                          anchor.href = safeUrl;
                          anchor.target = '_blank';
                          anchor.rel = 'noopener noreferrer';
                          anchor.click();
                        }
                        return;
                      }
                      if (slide.searchQuery) {
                        setSelectedMainCategoryId('all');
                        setSelectedSubCategoryId('all');
                        setSearchQuery(slide.searchQuery);
                        (
                          document.getElementById('storefront-curated-products') ||
                          document.getElementById('catalog-section')
                        )?.scrollIntoView({ behavior: 'smooth' });
                        return;
                      }
                      if (slide.id === 'slide-offers') {
                        setHubTabRequest({ tab: 'deals', seq: Date.now() });
                        setOffersModalOpen(true);
                        return;
                      }
                      if (
                        slide.targetSection === 'haraj' ||
                        slide.targetSection === 'real_estate' ||
                        slide.targetSection === 'transport' ||
                        slide.targetSection === 'tracking'
                      ) {
                        onNavigateSection?.(slide.targetSection);
                        return;
                      }
                      (
                        document.getElementById('storefront-curated-products') ||
                        document.getElementById('catalog-section')
                      )?.scrollIntoView({ behavior: 'smooth' });
                    },
                  })) satisfies LuxuryHeroSlide[]}
                />
                <FlashOfferCountdownStrip
                  banner={siteContent.flashOfferBanner}
                  onAction={(target) => {
                    if (
                      target === 'haraj' ||
                      target === 'real_estate' ||
                      target === 'transport' ||
                      target === 'tracking'
                    ) {
                      onNavigateSection?.(target);
                    } else {
                      (
                        document.getElementById('storefront-curated-products') ||
                        document.getElementById('catalog-section')
                      )?.scrollIntoView({ behavior: 'smooth' });
                    }
                  }}
                />
              </>
            )}
            {showCategoriesSection && categoriesCarouselBanner}
          </div>
        </div>
      )}

      {/* Single-Row Compact Unified Filter Bar */}
      <UnifiedFilterBar
        testId="storefront-unified-filter-bar"
        ariaLabel="شريط البحث والفرز للمتاجر والخدمات"
        shellMode={stripStickyTopClass.includes('92px') ? 'command_bar' : undefined}
        colorPalette={config.siteContent?.storefrontColorPalette || 'royal_mocha'}
        searchInputId="store-search"
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="ابحث عن منتج أو متجر أو خدمة..."
        resultCount={activeStoreId ? displayedProducts.length : filteredStores.length}
        resultLabel={activeStoreId ? 'منتج' : 'متجر'}
        activeFilterCount={activeStoreFilterCount}
        onResetFilters={handleResetStorefrontFilters}
        primaryControls={
          <div className="flex items-center gap-1 shrink-0">
            <select
              aria-label="تصفية حسب المحافظة"
              value={selectedGov}
              onChange={(e) => setSelectedGov(e.target.value)}
              className="h-8 px-2 text-[11px] font-semibold rounded-lg border cursor-pointer max-w-[120px]"
              style={{
                backgroundColor: marketPalette.secondaryBtnBg,
                color: marketPalette.heroText,
                borderColor: marketPalette.secondaryBtnBorder,
              }}
            >
              <option value="all" className="text-[#121619] bg-white">كل المحافظات</option>
              {governorates.map((g) => (
                <option key={g.id} value={g.name} className="text-[#121619] bg-white">{g.name}</option>
              ))}
            </select>
          </div>
        }
        desktopExtraControls={
          <div className="flex items-center gap-1 shrink-0">
            <select
              aria-label="ترتيب المنتجات"
              value={productSortMode}
              onChange={(e) => setProductSortMode(e.target.value as any)}
              className="h-8 px-2 text-[11px] font-semibold rounded-lg border cursor-pointer max-w-[115px]"
              style={{
                backgroundColor: marketPalette.secondaryBtnBg,
                color: marketPalette.heroText,
                borderColor: marketPalette.secondaryBtnBorder,
              }}
            >
              <option value="default" className="text-[#121619] bg-white">ترتيب افتراضي</option>
              <option value="nearest" className="text-[#121619] bg-white">الأقرب</option>
              <option value="priceAsc" className="text-[#121619] bg-white">السعر الأقل</option>
              <option value="priceDesc" className="text-[#121619] bg-white">السعر الأعلى</option>
              <option value="inStock" className="text-[#121619] bg-white">المتوفر</option>
            </select>
            <select
              aria-label="العملة"
              value={currentCurrency}
              onChange={(e) => onChangeCurrency?.(e.target.value as any)}
              className="h-8 px-1.5 text-[11px] font-semibold rounded-lg border cursor-pointer max-w-[75px]"
              style={{
                backgroundColor: marketPalette.secondaryBtnBg,
                color: marketPalette.heroText,
                borderColor: marketPalette.secondaryBtnBorder,
              }}
            >
              {enabledCurrencies.map((code) => (
                <option key={code} value={code} className="text-[#121619] bg-white">
                  {code}
                </option>
              ))}
            </select>
          </div>
        }
        trailingActions={
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={openUnifiedNearbyMap}
              className="h-8 px-2 rounded-lg border border-[#0E7C5B]/35 bg-[#0E7C5B]/10 hover:bg-[#0E7C5B]/15 text-[#0E7C5B] text-[11px] font-bold whitespace-nowrap cursor-pointer shrink-0 inline-flex items-center gap-1"
              title="الخريطة القريبة"
            >
              <MapPin className="w-3 h-3" />
              <span className="hidden sm:inline">الخريطة</span>
            </button>
            <button
              type="button"
              onClick={() => setOptionsDrawerOpen(true)}
              aria-label="خيارات"
              className="h-8 px-2 rounded-lg border text-[11px] font-bold whitespace-nowrap cursor-pointer shrink-0 inline-flex items-center gap-1"
              style={{
                backgroundColor: activeStoreFilterCount > 0 ? marketPalette.ctaBg : marketPalette.secondaryBtnBg,
                color: activeStoreFilterCount > 0 ? marketPalette.ctaText : marketPalette.secondaryBtnText,
                borderColor: activeStoreFilterCount > 0 ? marketPalette.ctaBg : marketPalette.secondaryBtnBorder,
              }}
            >
              <span>خيارات</span>
              {activeStoreFilterCount > 0 && (
                <span className="px-1 rounded bg-black/25 text-[10px] leading-none">
                  {activeStoreFilterCount}
                </span>
              )}
            </button>
          </div>
        }
      />

        {sortMode !== 'default' && (
          <div className="max-w-[1520px] mx-auto px-3 sm:px-6 pt-2 flex items-center gap-2 justify-start">
            <button
              type="button"
              data-testid="active-sort-filter"
              onClick={() => setOptionsDrawerOpen(true)}
              className="inline-flex items-center gap-2 h-8 px-3 rounded-full border text-xs font-bold cursor-pointer transition-colors"
              style={{
                backgroundColor: marketPalette.ctaBg,
                color: marketPalette.ctaText,
                borderColor: marketPalette.ctaBg,
              }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>فرز مفعل:</span>
              <span>
                {sortMode === 'rating'
                  ? 'الأعلى تقييماً'
                  : sortMode === 'fast_delivery'
                    ? 'الأسرع توصيلاً'
                    : sortMode === 'verified'
                      ? 'المتاجر الموثقة'
                      : 'الافتراضي'}
              </span>
            </button>
          </div>
        )}


      {/* Engagement Hub, Trust Strip & Promo Banners controlled below in section order */}
      {showHeroSection && !activeStoreId && siteContent.storefrontTrustStats?.length > 0 && (
        <section
          data-testid="storefront-hero"
          data-market-style={marketStyle.id}
          data-market-palette={marketPalette.id}
          className="border-b border-[#EAE2D3] bg-[#FAF6EE]"
        >
          <div className="max-w-[1520px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-center sm:justify-between gap-x-6 gap-y-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono-num">
              {siteContent.storefrontTrustStats.map((stat, idx) => (
                <span key={`${stat.value}-${idx}`} className="inline-flex items-baseline gap-1.5 text-[#575046]">
                  <strong className="text-sm font-extrabold text-[#1C1917]">{stat.value}</strong>
                  <span>{stat.label}</span>
                </span>
              ))}
            </div>
            <span className="hidden md:inline text-[11px] font-bold text-[#9A7A2C]">
              {siteContent.storefrontKicker}
            </span>
          </div>
        </section>
      )}

      <div className="space-y-6 sm:space-y-8 pt-6 sm:pt-8">
        <GrowthOffersAndLoyaltyBar
          isAuthenticated={Boolean(currentUser)}
          governorate={selectedGov !== 'all' ? selectedGov : currentUser?.governorate}
          referralUserId={currentUser?.id}
          referralUserName={currentUser?.name}
          onSelectSearchQuery={(q) => {
            setSelectedMainCategoryId('all');
            setSelectedSubCategoryId('all');
            setSearchQuery(q);
            (
              document.getElementById('storefront-curated-products') ||
              document.getElementById('catalog-section')
            )?.scrollIntoView({ behavior: 'smooth' });
          }}
          onApplyCouponCode={(code) => {
            setShareNote(`تم نسخ كود الخصم ${code} بنجاح — يمكنك استخدامه عند إتمام الطلب.`);
            window.setTimeout(() => setShareNote(''), 4000);
          }}
        />

        {/* Section 2: General Marketplace OR Dedicated Upscale Store */}
        <section
          id="catalog-section"
          data-market-layout={marketStyle.id}
          className="max-w-[1520px] mx-auto px-4 sm:px-6 space-y-6"
        >
          {/* Cross-section Draft Banner from Real Estate / Haraj */}
          {craftsmanServiceDraft && (
            <div className="bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-[#0E7C5B]">
                  طلب خدمة حرفية مرتبط: {craftsmanServiceDraft.title}
                </div>
                <p className="text-xs text-[#121619]">
                  تم تصفية القسم على الحرفيين المعتمدين في{' '}
                  {craftsmanServiceDraft.governorate || 'جميع المحافظات'}. اختر فني صيانة أو نقل أثاث لإتمام الطلب.
                </p>
              </div>
              {onClearCraftsmanServiceDraft && (
                <button
                  type="button"
                  onClick={onClearCraftsmanServiceDraft}
                  className="px-3 py-1.5 bg-white border border-[#D1CEC5] text-xs font-semibold text-[#121619] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                >
                  إلغاء المسودة وإظهار الكل
                </button>
              )}
            </div>
          )}

          {!activeSelectedStore ? (
            <div className="space-y-8" data-testid="storefront-ordered-sections">
              {orderedSections.map((secId) => {
                if (!isSectionVisible(secId, siteContent)) return null;

                if (secId === 'products' && products.length > 0) {
                  return (
                    <section
                      key={secId}
                      data-section-id="products"
                      id="storefront-curated-products"
                      aria-label="مختارات كنز الأكثر مبيعاً"
                      className="space-y-3.5 scroll-mt-20"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-base sm:text-xl font-extrabold text-[#1C1917] truncate">
                          مختارات كنز | الأكثر مبيعاً
                        </h2>
                        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                          <button
                            type="button"
                            data-testid="storefront-toolbar-offers-btn"
                            onClick={() => {
                              setHubTabRequest({ tab: 'deals', seq: Date.now() });
                              setOffersModalOpen(true);
                            }}
                            className="min-h-[34px] px-2.5 sm:px-3 rounded-lg bg-[#FFF8E8] hover:bg-[#F5E6C4] border border-[#D4AF5A]/70 text-[#7A5B14] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                          >
                            <Percent className="w-3.5 h-3.5 text-[#9A782B]" />
                            <span>العروض</span>
                            <span className="font-mono-num tabular-nums">({marketOffers.length})</span>
                          </button>
                          <button
                            type="button"
                            data-testid="storefront-curated-view-all-btn"
                            onClick={() => {
                              if (hasActiveStoreFilters) {
                                handleResetStorefrontFilters();
                                setShowAllCuratedProducts(true);
                              } else {
                                setShowAllCuratedProducts((prev) => !prev);
                              }
                            }}
                            className="inline-flex items-center gap-0.5 text-xs sm:text-sm font-bold text-[#B38E3A] hover:text-[#8C6D22] cursor-pointer whitespace-nowrap"
                          >
                            <span>
                              {showAllCuratedProducts && !hasActiveStoreFilters ? 'عرض أقل' : 'عرض الكل'}
                            </span>
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <div
                        className={`grid grid-cols-2 md:grid-cols-3 ${gridColsClass} gap-3 sm:gap-4`}
                      >
                        {products
                          .filter((p) => {
                            if (p.moderationStatus === 'rejected') return false;
                            if (selectedMainCategoryId !== 'all') {
                              return matchesCategorySelection(
                                p,
                                categories,
                                selectedMainCategoryId,
                                selectedSubCategoryId,
                                storeById.get(p.storeId)
                              );
                            }
                            if (searchQuery.trim()) {
                              return isCloseSearchMatch(
                                searchQuery,
                                `${p.title} ${p.category} ${p.description || ''}`
                              );
                            }
                            return true;
                          })
                          .slice(0, showAllCuratedProducts || hasActiveStoreFilters ? undefined : 8)
                          .map((product) => {
                            const parentStore = storeById.get(product.storeId);
                            const storeClosed = Boolean(parentStore && !parentStore.isOpen);
                            const hasVariants = Boolean(product.variants && product.variants.length > 0);
                            const priceRange = getProductDisplayPriceRange(product);
                            const variantChips = hasVariants
                              ? getCardVariantChips(product.variants, product.inStock, 3)
                              : { chips: [], extraCount: 0 };
                            const inCartQty = getProductCartQty(product.id);
                            const ratingVal = Number(parentStore?.rating || 4.8).toFixed(1);
                            const isCraft =
                              parentStore?.vendorType === 'craftsman' ||
                              product.category.includes('حرف') ||
                              product.title.includes('يدو');
                            return (
                              <article
                                key={product.id}
                                className="group cv-auto rounded-2xl border border-[#CFC8BA] bg-white overflow-hidden flex flex-col hover:border-[#0E7C5B] hover:-translate-y-0.5 transition-all duration-200 shadow-[0_1px_3px_rgba(18,22,25,0.06)] hover:shadow-[0_10px_22px_rgba(14,124,91,0.10)]"
                              >
                                {cardElements.showImage && (
                                  <div
                                    onClick={() => openQuickView(product)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        openQuickView(product);
                                      }
                                    }}
                                    aria-label={`عرض تفاصيل ${product.title}`}
                                    className="relative aspect-[4/3] sm:aspect-square w-full bg-white border-b border-[#E5E0D6] p-3 sm:p-4 overflow-hidden cursor-pointer flex items-center justify-center"
                                  >
                                    <img
                                      src={sanitizeSafeMediaUrl(product.image, DEFAULT_CATEGORY_FALLBACK_IMAGE)}
                                      alt={product.title}
                                      loading="lazy"
                                      decoding="async"
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                                      onError={(e) => {
                                        const t = e.currentTarget;
                                        if (!t.dataset.fbApplied) {
                                          t.dataset.fbApplied = '1';
                                          t.src = DEFAULT_CATEGORY_FALLBACK_IMAGE;
                                        }
                                      }}
                                    />
                                    {cardElements.showVerifiedBadge && (
                                      <span
                                        className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-bold text-white shadow-xs ${
                                          hasVariants && !isCraft ? 'bg-[#0E7C5B]' : 'bg-[#121619]/90'
                                        }`}
                                      >
                                        {isCraft ? 'صنع يدوياً' : hasVariants ? 'خيارات متعددة' : 'حصري'}
                                      </span>
                                    )}
                                    {cardElements.showSecondaryPrice && hasVariants && (
                                      <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-white/95 text-[#121619] text-[10px] font-bold border border-[#CFC8BA]">
                                        {formatVariantCountLabel(product.variants)}
                                      </span>
                                    )}
                                  </div>
                                )}
                                <div className="p-3 sm:p-3.5 flex flex-col flex-1 justify-between gap-2 bg-white">
                                  <div className="space-y-1.5">
                                    <div className="flex items-start justify-between gap-2">
                                      <button
                                        type="button"
                                        onClick={() => openQuickView(product)}
                                        className="text-right flex-1 min-w-0 text-[13px] sm:text-sm font-extrabold text-[#121619] hover:text-[#0E7C5B] line-clamp-1 leading-snug cursor-pointer"
                                      >
                                        {product.title}
                                      </button>
                                      {cardElements.showRatingOrViews && (
                                        <span className="inline-flex items-center gap-0.5 text-[11px] font-bold tabular-nums text-[#3F4750] shrink-0 mt-0.5">
                                          <Star className="w-3 h-3 fill-[#C8A24D] text-[#C8A24D]" />
                                          {ratingVal}
                                        </span>
                                      )}
                                    </div>
                                    {cardElements.showSecondaryPrice && variantChips.chips.length > 0 && (
                                      <div
                                        data-testid={`curated-card-variants-strip-${product.id}`}
                                        className="flex items-center gap-1 overflow-hidden"
                                      >
                                        {variantChips.chips.map((chip) => (
                                          <button
                                            key={chip.id}
                                            type="button"
                                            onClick={() => openQuickView(product, chip.id)}
                                            title={`${chip.label} · ${fmtPrice(chip.price)}`}
                                            className="px-1.5 py-0.5 rounded-md border border-[#D8D2C6] bg-[#F7F6F2] hover:border-[#0E7C5B] hover:text-[#0A5C43] text-[10px] font-bold text-[#2F3740] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                                          >
                                            {chip.label}
                                          </button>
                                        ))}
                                        {variantChips.extraCount > 0 && (
                                          <span className="text-[10px] font-bold text-[#4A535E] whitespace-nowrap shrink-0 tabular-nums">
                                            +{variantChips.extraCount}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex items-center justify-between gap-2 pt-2 mt-auto border-t border-[#EAE5DC]">
                                    <div className="min-w-0 leading-tight">
                                      <div className="text-[13px] sm:text-[15px] font-extrabold text-[#0A5C43] tabular-nums whitespace-nowrap">
                                        {hasVariants && priceRange.hasRange
                                          ? `من ${fmtPrice(priceRange.min)}`
                                          : fmtPrice(hasVariants ? priceRange.min : product.price)}
                                      </div>
                                      {cardElements.showSecondaryPrice && hasVariants && priceRange.hasRange && (
                                        <div className="text-[10px] font-semibold text-[#4A535E] tabular-nums whitespace-nowrap mt-0.5">
                                          حتى {fmtPrice(priceRange.max)}
                                        </div>
                                      )}
                                    </div>
                                    {cardElements.showQuickAction && (
                                      <button
                                        type="button"
                                        disabled={!product.inStock || storeClosed}
                                        onClick={() => handleModalQuickAdd(product)}
                                        aria-label={hasVariants ? `اختيار أحجام ${product.title}` : `إضافة ${product.title} للسلة`}
                                        className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0E7C5B] hover:bg-[#095941] text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-45 shadow-xs"
                                      >
                                        {inCartQty > 0 ? (
                                          <span className="text-xs font-extrabold tabular-nums">{inCartQty}</span>
                                        ) : (
                                          <Plus className="w-4 h-4 stroke-[2.5]" />
                                        )}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                      </div>
                    </section>
                  );
                }

                if (secId === 'trust') {
                  return (
                    <div key={secId} data-section-id="trust">
                      <StorefrontTrustStrip />
                    </div>
                  );
                }

                if (secId === 'engagement_hub') {
                  return (
                    <div
                      key={secId}
                      data-section-id="engagement_hub"
                      id="storefront-engagement-hub"
                      className="scroll-mt-20"
                    >
                      <BentoEngagementHub
                        isGuest={!currentUser}
                        gridColumns={gridColumns === 2 ? 3 : gridColumns}
                        showSecondaryPrice={cardElements.showSecondaryPrice !== false}
                        todayPick={siteContent.todayPick}
                        publishedOffers={publishedOffers}
                        requestedTab={hubTabRequest}
                        products={products.map((p) => ({
                          id: p.id,
                          storeId: p.storeId,
                          title: p.title,
                          category: p.category,
                          price: p.price,
                          image: p.image,
                          unitLabel: p.unitLabel,
                          variants: p.variants,
                        }))}
                        stores={stores.map((s) => ({
                          id: s.id,
                          name: s.name,
                          category: s.category,
                          governorate: s.governorate,
                          image: s.image,
                          rating: s.rating,
                        }))}
                        harajCount={harajCount}
                        realEstateCount={realEstateCount}
                        heroImage={heroImageUrl}
                        onSelectProduct={(pid, sid, vid) => {
                          const found = productById.get(pid);
                          if (found) {
                            openQuickView(found, vid);
                            return;
                          }
                          if (sid) setActiveStoreId(sid);
                        }}
                        onSelectStore={(sid) => {
                          if (sid) setActiveStoreId(sid);
                        }}
                        onNavigateSection={(sec) => {
                          onNavigateSection?.(sec);
                        }}
                        onRequireAuth={() => {
                          _onOpenAuth?.();
                        }}
                      />
                    </div>
                  );
                }

                if (secId === 'promo_banners') {
                  return (
                    <div key={secId} data-section-id="promo_banners" className="space-y-4">
                      <InterfacePromoBanners
                        config={config}
                        placement="storefront"
                        onNavigateSection={onNavigateSection}
                        compact
                      />
                      <PromoVideosStrip
                        videos={getActivePromoVideos(siteContent)}
                        onNavigateSection={(target) => {
                          if (
                            target === 'haraj' ||
                            target === 'real_estate' ||
                            target === 'transport' ||
                            target === 'tracking'
                          ) {
                            onNavigateSection?.(target);
                          }
                        }}
                      />
                    </div>
                  );
                }

                if (secId === 'stores') {
                  return (
                    <div key={secId} data-section-id="stores">
                      {storesSectionContent}
                    </div>
                  );
                }

                return null;
              })}
            </div>
          ) : (
            <div className="space-y-6" data-testid="dedicated-store-view">
              {/* Upscale Store Header */}
              {(() => {
                const stats = storeReviewStatsById.get(activeSelectedStore.id);
                const effectiveRating =
                  stats && stats.totalCount > 0
                    ? stats.averageRating
                    : activeSelectedStore.rating;
                const reviewsCount = stats?.totalCount || 0;
                const isFav = favoriteSet.has(activeSelectedStore.id);
                const isFollow = followedStoreSet.has(activeSelectedStore.id);
                return (
                  <div
                    data-testid="active-store-header"
                    className="relative rounded-2xl overflow-visible border shadow-xs"
                    style={{
                      backgroundColor: activeStoreTheme.headerBg,
                      color: activeStoreTheme.headerText,
                      borderColor: activeStoreTheme.borderColor,
                    }}
                  >
                    {(activeSelectedStore.coverImage ||
                      activeStoreType?.defaultCoverImage) &&
                      !brokenImages[`cover-${activeSelectedStore.id}`] && (
                        <img
                          src={
                            activeSelectedStore.coverImage ||
                            activeStoreType?.defaultCoverImage
                          }
                          alt={activeSelectedStore.name}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({
                              ...prev,
                              [`cover-${activeSelectedStore.id}`]: true,
                            }))
                          }
                          className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none rounded-2xl"
                        />
                      )}
                    <div className="relative z-10 p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
                      <div className="flex items-start sm:items-center gap-4 min-w-0">
                        <div
                          className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border shrink-0 bg-white/10 flex items-center justify-center shadow-sm"
                          style={{ borderColor: activeStoreTheme.borderColor }}
                        >
                          {!brokenImages[`banner-logo-${activeSelectedStore.id}`] ? (
                            <img
                              src={activeSelectedStore.image}
                              alt={activeSelectedStore.name}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenImages((prev) => ({
                                  ...prev,
                                  [`banner-logo-${activeSelectedStore.id}`]: true,
                                }))
                              }
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Store className="w-7 h-7 opacity-80" />
                          )}
                        </div>
                        <div className="space-y-1.5 min-w-0">
                          <div
                            className="text-xs font-semibold flex flex-wrap items-center gap-x-2 gap-y-1"
                            style={{ color: activeStoreTheme.headerSubtext }}
                          >
                            <span>
                              {activeSelectedStore.vendorType === 'craftsman'
                                ? 'خدمات مهنية'
                                : 'متجر معتمد'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {activeSelectedStore.governorate} ({activeSelectedStore.district})
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num">
                              ★ {Number(effectiveRating ?? 0).toFixed(1)}
                              {reviewsCount > 0 ? ` (${reviewsCount})` : ''} · تجهيز {activeSelectedStore.deliveryMinutes} د
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                activeSelectedStore.isOpen
                                  ? 'text-emerald-300 font-bold'
                                  : 'text-rose-200 font-bold'
                              }
                            >
                              {activeSelectedStore.isOpen ? 'مفتوح الآن' : 'مغلق مؤقتاً'}
                            </span>
                          </div>
                          <h1 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2">
                            <span className="truncate">{activeSelectedStore.name}</span>
                            {activeSelectedStore.verified && (
                              <BadgeCheck className="w-5 h-5 text-[#34D399] shrink-0" />
                            )}
                          </h1>
                          <p
                            className="text-xs sm:text-sm max-w-2xl leading-relaxed"
                            style={{ color: activeStoreTheme.headerSubtext }}
                          >
                            {activeSelectedStore.tagline || activeSelectedStore.description}
                          </p>
                          {(isValidLatLng(activeSelectedStore.lat, activeSelectedStore.lng) ||
                            activeSelectedStore.address ||
                            activeSelectedStore.locationLabel) && (
                            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                              {(activeSelectedStore.locationLabel || activeSelectedStore.address) && (
                                <span
                                  className="inline-flex items-center gap-1"
                                  style={{ color: activeStoreTheme.headerSubtext }}
                                >
                                  <MapPin className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
                                  <span>
                                    {activeSelectedStore.locationLabel || activeSelectedStore.address}
                                  </span>
                                </span>
                              )}
                              {isValidLatLng(activeSelectedStore.lat, activeSelectedStore.lng) && (
                                <a
                                  href={buildGoogleMapsDirectionsUrl(
                                    activeSelectedStore.lat!,
                                    activeSelectedStore.lng!
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold"
                                >
                                  <Navigation className="w-3 h-3" />
                                  <span>
                                    الاتجاهات عبر خرائط جوجل
                                    {userGeoPoint
                                      ? ` (${formatDistanceAr(
                                          haversineDistanceKm(
                                            userGeoPoint.lat,
                                            userGeoPoint.lng,
                                            activeSelectedStore.lat!,
                                            activeSelectedStore.lng!
                                          )
                                        )})`
                                      : ''}
                                  </span>
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0 relative">
                        <button
                          type="button"
                          data-testid="back-to-general-market"
                          onClick={() => setActiveStoreId(null)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-xl text-xs font-bold text-white whitespace-nowrap cursor-pointer"
                          style={{ backgroundColor: activeStoreTheme.accentBg }}
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                          <span>العودة للسوق العام</span>
                        </button>

                        <button
                          type="button"
                          data-testid="open-store-quick-review"
                          onClick={() =>
                            openQuickReviewModal(
                              'store',
                              activeSelectedStore.id,
                              activeSelectedStore.id,
                              activeSelectedStore.name
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer bg-white/10 hover:bg-white/20"
                          style={{
                            borderColor: activeStoreTheme.borderColor,
                            color: activeStoreTheme.headerText,
                          }}
                        >
                          <Star className="w-3.5 h-3.5 text-[#FBBF24]" />
                          <span>مراجعة سريعة</span>
                        </button>

                        <div className="relative">
                          <button
                            type="button"
                            data-testid="store-more-menu-toggle"
                            aria-expanded={storeMoreMenuOpen}
                            aria-label="خيارات المتجر الإضافية"
                            onClick={() => setStoreMoreMenuOpen((prev) => !prev)}
                            className="inline-flex items-center justify-center w-[42px] h-[42px] rounded-xl border bg-white/10 hover:bg-white/20 cursor-pointer"
                            style={{
                              borderColor: activeStoreTheme.borderColor,
                              color: activeStoreTheme.headerText,
                            }}
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>

                          {storeMoreMenuOpen && (
                            <div
                              role="menu"
                              className="absolute left-0 top-full mt-2 w-56 bg-white text-[#121619] border border-[#E2DFD7] rounded-xl shadow-xl py-1.5 z-30 text-xs"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setStoreMoreMenuOpen(false);
                                  void handleShareLink(activeSelectedStore);
                                }}
                                className="w-full px-3.5 py-2.5 flex items-center gap-2 hover:bg-[#F7F6F2] text-right font-semibold cursor-pointer"
                              >
                                <Share2 className="w-3.5 h-3.5 text-[#0E7C5B]" />
                                <span>مشاركة رابط المتجر</span>
                              </button>

                              {onToggleFavoriteStore && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setStoreMoreMenuOpen(false);
                                    if (!currentUser) {
                                      _onOpenAuth();
                                      return;
                                    }
                                    void onToggleFavoriteStore(activeSelectedStore.id);
                                  }}
                                  className="w-full px-3.5 py-2.5 flex items-center gap-2 hover:bg-[#F7F6F2] text-right font-semibold cursor-pointer"
                                >
                                  <Heart
                                    className={`w-3.5 h-3.5 ${
                                      isFav ? 'fill-rose-500 text-rose-500' : 'text-[#0E7C5B]'
                                    }`}
                                  />
                                  <span>
                                    {isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                                  </span>
                                </button>
                              )}

                              {onToggleFollowStore && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setStoreMoreMenuOpen(false);
                                    void handleBellFollowStore(activeSelectedStore);
                                  }}
                                  className="w-full px-3.5 py-2.5 flex items-center gap-2 hover:bg-[#F7F6F2] text-right font-semibold cursor-pointer"
                                >
                                  <Bell
                                    className={`w-3.5 h-3.5 ${
                                      isFollow ? 'fill-[#0E7C5B] text-[#0E7C5B]' : 'text-[#0E7C5B]'
                                    }`}
                                  />
                                  <span>
                                    {isFollow
                                      ? 'إيقاف تنبيهات المتجر'
                                      : 'متابعة تنبيهات العروض'}
                                  </span>
                                </button>
                              )}

                              {activeSelectedStore.vendorType === 'craftsman' &&
                                onRequestCraftQuote && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setStoreMoreMenuOpen(false);
                                      if (!currentUser) {
                                        _onOpenAuth();
                                        return;
                                      }
                                      setQuoteStoreTarget(activeSelectedStore);
                                    }}
                                    className="w-full px-3.5 py-2.5 flex items-center gap-2 hover:bg-[#F7F6F2] text-right font-semibold cursor-pointer border-t border-[#E2DFD7]"
                                  >
                                    <Wrench className="w-3.5 h-3.5 text-[#0E7C5B]" />
                                    <span>طلب معاينة وتسعير</span>
                                  </button>
                                )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Store-Exclusive Promotional Offers */}
              {visiblePublishedOffers.length > 0 && (
                <div
                  id="store-offers-section"
                  className="bg-white border border-[#A7F3D0] rounded-2xl p-4 sm:p-5 space-y-3"
                >
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-[#121619] flex items-center gap-2">
                      <Tag className="w-4 h-4 text-[#0E7C5B]" />
                      <span>
                        عروض {activeSelectedStore.name} الحصرية ({visiblePublishedOffers.length})
                      </span>
                    </h2>
                  </div>
                  <div
                    className={`grid grid-cols-1 sm:grid-cols-2 ${
                      gridColumns === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-3 xl:grid-cols-4'
                    } gap-3 sm:gap-4`}
                  >
                    {visiblePublishedOffers.map((offer) => {
                      const offerProduct = productById.get(offer.productId);
                      if (!offerProduct) return null;
                      const remaining = Math.max(0, offer.maxQuantity - offer.soldQuantity);
                      const expiry = formatOfferCountdown(offer.endsAt);
                      return (
                        <article
                          key={offer.id}
                          className="p-4 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                              <span className="font-semibold text-[#0E7C5B]">
                                عرض حصري
                              </span>
                              {expiry && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-mono-num font-semibold">
                                  <Clock className="w-3 h-3" />
                                  <span>متبقي {expiry.remainingText}</span>
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-bold text-[#121619]">
                              {offer.title}
                            </h3>
                            <div className="text-xs text-[#4B5563]">
                              {offer.productTitle} · متاح {remaining}
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2DFD7]">
                            <div className="font-mono-num">
                              <span className="text-sm font-bold text-[#0E7C5B]">
                                {fmtPrice(offer.offerPrice)}
                              </span>
                              <span className="text-[11px] text-[#6B7280] line-through mr-1.5">
                                {fmtPrice(offer.originalPrice)}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={!offerProduct.inStock || !activeSelectedStore.isOpen}
                              onClick={() => addToCart(offerProduct, offer)}
                              className="px-3 py-1.5 bg-[#0E7C5B] text-white text-xs font-semibold rounded-lg hover:bg-[#0B6449] disabled:opacity-45 cursor-pointer"
                            >
                              أضف بسعر العرض
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Store Categories & Scoped Search */}
              {(() => {
                const storeAllProds = products.filter(
                  (p) => p.storeId === activeSelectedStore.id
                );
                const innerCats = Array.from(
                  new Set(
                    storeAllProds
                      .map((p) => p.subCategoryId || p.categoryId || p.category)
                      .filter(Boolean)
                  )
                );
                if (storeAllProds.length === 0) return null;
                return (
                  <div
                    data-testid="active-store-inner-toolbar"
                    className="bg-white border border-[#E2DFD7] rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="relative flex-1 sm:max-w-xs">
                      <Search className="w-3.5 h-3.5 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={storeInnerSearch}
                        onChange={(e) => setStoreInnerSearch(e.target.value)}
                        placeholder={`ابحث داخل أقسام ${activeSelectedStore.name}...`}
                        aria-label={`ابحث داخل ${activeSelectedStore.name}`}
                        className="w-full h-9 pr-8 pl-3 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg text-[#121619]"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      <button
                        type="button"
                        onClick={() => setStoreInnerCatId('all')}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border"
                        style={
                          storeInnerCatId === 'all'
                            ? {
                                backgroundColor: activeStoreTheme.accentBg,
                                color: '#FFFFFF',
                                borderColor: activeStoreTheme.accentBg,
                              }
                            : {
                                backgroundColor: '#F7F6F2',
                                color: '#121619',
                                borderColor: '#E2DFD7',
                              }
                        }
                      >
                        كل الأقسام ({storeAllProds.length})
                      </button>
                      {innerCats.map((catId) => {
                        const catName =
                          categories.find((c) => c.id === catId)?.name || catId;
                        const active = storeInnerCatId === catId;
                        return (
                          <button
                            key={catId}
                            type="button"
                            onClick={() => setStoreInnerCatId(catId)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border"
                            style={
                              active
                                ? {
                                    backgroundColor: activeStoreTheme.accentBg,
                                    color: '#FFFFFF',
                                    borderColor: activeStoreTheme.accentBg,
                                  }
                                : {
                                    backgroundColor: '#F7F6F2',
                                    color: '#121619',
                                    borderColor: '#E2DFD7',
                                  }
                            }
                          >
                            {catName}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Refined Store Product Catalog Grid */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3">
                    <h2 className="text-lg sm:text-xl font-bold text-[#121619]">
                      أصناف ومنتجات {activeSelectedStore.name}
                    </h2>
                    <span className="text-xs text-[#4B5563] font-mono-num">
                      {displayedProducts.length} صنف
                    </span>
                  </div>
                  <div
                    className="hidden lg:inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3F1EC] border border-[#E2DFD7]"
                    role="group"
                    aria-label="عدد المنتجات في الصف"
                  >
                    <button
                      type="button"
                      onClick={() => handleSetGridColumns(3)}
                      aria-pressed={gridColumns === 3}
                      className={`min-h-[32px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        gridColumns === 3
                          ? 'bg-white text-[#121619] shadow-xs'
                          : 'text-[#4B5563] hover:text-[#121619]'
                      }`}
                    >
                      <Columns3 className="w-3.5 h-3.5" />
                      <span>3 في الصف</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetGridColumns(4)}
                      aria-pressed={gridColumns === 4}
                      className={`min-h-[32px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        gridColumns === 4
                          ? 'bg-white text-[#121619] shadow-xs'
                          : 'text-[#4B5563] hover:text-[#121619]'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>4 في الصف</span>
                    </button>
                  </div>
                </div>

                {displayedProducts.length === 0 ? (
                  <div className="bg-white border border-[#E2DFD7] rounded-2xl p-10 text-center space-y-3">
                    <p className="text-sm font-bold text-[#121619]">
                      لم نجد تطابقاً قريباً لهذا البحث.
                    </p>
                    <p className="text-xs text-[#4B5563]">
                      جرّب اسمًا أقصر، تصفح التصنيف، أو امسح نص البحث.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setStoreInnerCatId('all');
                        setStoreInnerSearch('');
                      }}
                      className="px-4 py-2 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg cursor-pointer"
                    >
                      مسح البحث وعرض كل منتجات المتجر
                    </button>
                  </div>
                ) : (
                  <div
                    data-testid="store-products-grid"
                    className={`grid grid-cols-2 md:grid-cols-3 ${
                      gridColumns === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
                    } gap-2.5 sm:gap-3.5 lg:gap-4`}
                  >
                    {displayedProducts.map((product) => {
                      const storeClosed = !activeSelectedStore.isOpen;
                      const prodCats = resolveItemCategoryLabels(product, categories);
                      const ctaBg = activeStoreTheme.accentBg;
                      const prodRevStats = computeReviewStats(reviews, {
                        targetType: 'product',
                        targetId: product.id,
                      });
                      const activeOffer = visiblePublishedOffers.find(
                        (o) => o.productId === product.id
                      );
                      const effectivePrice = activeOffer
                        ? activeOffer.offerPrice
                        : product.price;
                      const hasVariants = Boolean(product.variants && product.variants.length > 0);
                      const storeCardPriceRange = getProductDisplayPriceRange(product);
                      const storeCardChips = hasVariants
                        ? getCardVariantChips(product.variants, product.inStock, 3)
                        : { chips: [], extraCount: 0 };
                      return (
                        <article
                          key={product.id}
                          data-testid={`store-product-card-${product.id}`}
                          className="cv-auto bg-white border border-[#CFC8BA] hover:border-[#0E7C5B] rounded-2xl overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 shadow-[0_1px_3px_rgba(18,22,25,0.06)] hover:shadow-[0_10px_22px_rgba(14,124,91,0.10)]"
                        >
                          <div>
                            <div
                              onClick={() => openQuickView(product)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  openQuickView(product);
                                }
                              }}
                              aria-label={`عرض تفاصيل ${product.title}`}
                              className="group aspect-4/3 bg-white border-b border-[#E5E0D6] overflow-hidden relative cursor-pointer p-2.5 flex items-center justify-center"
                            >
                              {!brokenImages[product.id] ? (
                                <img
                                  src={sanitizeSafeMediaUrl(product.image, DEFAULT_CATEGORY_FALLBACK_IMAGE)}
                                  alt={product.title}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  onError={(e) => {
                                    const target = e.currentTarget;
                                    if (!target.dataset.fbApplied) {
                                      target.dataset.fbApplied = '1';
                                      const fallbackCat = categories.find((c) => c.id === product.categoryId);
                                      target.src = fallbackCat
                                        ? resolveCategoryLiveImage(fallbackCat, stores, products, categories)
                                        : DEFAULT_CATEGORY_FALLBACK_IMAGE;
                                      return;
                                    }
                                    setBrokenImages((prev) => ({
                                      ...prev,
                                      [product.id]: true,
                                    }));
                                  }}
                                  className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                                />
                              ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-xs text-[#4B5563] p-3 text-center">
                                  <Package className="w-6 h-6 text-[#0E7C5B]/70" />
                                  <span className="line-clamp-2 font-semibold">{product.title}</span>
                                </div>
                              )}
                              <div className="absolute top-2.5 left-2.5 flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openQuickReviewModal(
                                      'product',
                                      product.id,
                                      product.storeId,
                                      product.title
                                    );
                                  }}
                                  aria-label={`مراجعة سريعة لـ ${product.title}`}
                                  title="مراجعة سريعة"
                                  className="p-1.5 rounded-lg bg-white/95 text-[#F59E0B] hover:bg-white border border-[#E5E0D6] shadow-xs cursor-pointer"
                                >
                                  <Star className="w-3.5 h-3.5 fill-[#F59E0B]" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openQuickView(product);
                                  }}
                                  aria-label={`عرض سريع لـ ${product.title}`}
                                  title="عرض التفاصيل والأحجام"
                                  className="p-1.5 rounded-lg bg-white/95 text-[#121619] hover:text-[#0E7C5B] border border-[#E5E0D6] shadow-xs hover:bg-white cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              {hasVariants && (
                                <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/95 text-[#121619] text-[10px] font-extrabold border border-[#CFC8BA] shadow-xs">
                                  <Layers className="w-3 h-3 text-[#0E7C5B]" />
                                  <span>{formatVariantCountLabel(product.variants)}</span>
                                </span>
                              )}
                              {product.videoUrl && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setVideoPreviewProduct(product);
                                  }}
                                  className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 bg-[#121619]/90 text-white text-[10px] font-bold rounded-lg hover:bg-[#0E7C5B] cursor-pointer"
                                >
                                  <Film className="w-3 h-3" />
                                  <span>فيديو</span>
                                </button>
                              )}
                            </div>

                            <div className="p-2.5 sm:p-3.5 space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-[11px] text-[#4A535E]">
                                <span className="truncate font-semibold text-[#0A5C43]">
                                  {prodCats.subName || prodCats.mainName} ·{' '}
                                  {hasVariants
                                    ? formatVariantCountLabel(product.variants)
                                    : product.unitLabel}
                                </span>
                                {prodRevStats.totalCount > 0 && (
                                  <span className="font-mono-num text-[#121619] shrink-0">
                                    ★ {prodRevStats.averageRating.toFixed(1)}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => openQuickView(product)}
                                className="text-right w-full text-[13px] sm:text-sm font-extrabold text-[#121619] hover:text-[#0E7C5B] line-clamp-2 sm:line-clamp-1 leading-snug cursor-pointer"
                              >
                                {product.title}
                              </button>
                              {storeCardChips.chips.length > 0 && (
                                <div className="flex items-center gap-1 overflow-hidden">
                                  {storeCardChips.chips.map((chip) => (
                                    <button
                                      key={chip.id}
                                      type="button"
                                      onClick={() => openQuickView(product, chip.id)}
                                      title={`${chip.label} · ${fmtPrice(chip.price)}`}
                                      className="px-1.5 py-0.5 rounded-md border border-[#D8D2C6] bg-[#F7F6F2] hover:border-[#0E7C5B] hover:text-[#0A5C43] text-[10px] font-bold text-[#2F3740] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                                    >
                                      {chip.label}
                                    </button>
                                  ))}
                                  {storeCardChips.extraCount > 0 && (
                                    <span className="text-[10px] font-bold text-[#4A535E] whitespace-nowrap shrink-0 tabular-nums">
                                      +{storeCardChips.extraCount}
                                    </span>
                                  )}
                                </div>
                              )}
                              <p className="hidden sm:line-clamp-2 text-xs text-[#4A535E] leading-relaxed">
                                {product.description}
                              </p>
                            </div>
                          </div>

                          <div className="px-2.5 sm:px-3.5 pb-2.5 sm:pb-3.5 pt-2 border-t border-[#EAE5DC] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <div className="font-mono-num whitespace-nowrap leading-tight">
                              <div className="text-[13px] sm:text-[15px] font-extrabold text-[#0A5C43]">
                                {!activeOffer && hasVariants
                                  ? storeCardPriceRange.hasRange
                                    ? `من ${fmtPrice(storeCardPriceRange.min)}`
                                    : fmtPrice(storeCardPriceRange.min)
                                  : fmtPrice(effectivePrice)}
                              </div>
                              {!activeOffer && hasVariants && storeCardPriceRange.hasRange && (
                                <div className="text-[10px] font-semibold text-[#4A535E] mt-0.5">
                                  حتى {fmtPrice(storeCardPriceRange.max)}
                                </div>
                              )}
                              {activeOffer && (
                                <div className="text-[11px] text-[#6B7280] line-through">
                                  {fmtPrice(product.price)}
                                </div>
                              )}
                            </div>
                            {renderProductCartControl(product, storeClosed, ctaBg, {
                              closedLabel: 'المتجر مغلق',
                              sizeClass: 'px-3 py-1.5 min-h-[40px]',
                              fullWidthOnMobile: true,
                            })}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Craft Quotes Tracker Modal (triggered from Hidden Options Drawer) */}
      {craftQuotesDrawerOpen && currentUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="طلبات المعاينة وعروض الأسعار"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCraftQuotesDrawerOpen(false);
          }}
          className="fixed inset-0 z-[65] bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div className="bg-white w-full max-w-2xl rounded-2xl border border-[#E2DFD7] shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-[#0E7C5B]" />
                <h2 className="text-base font-bold text-[#121619]">
                  طلبات المعاينة وعروض الأسعار ({craftQuotes.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCraftQuotesDrawerOpen(false)}
                aria-label="إغلاق عروض الأسعار"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#E2DFD7] bg-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3">
              {craftQuotes.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#4B5563]">
                  لا توجد طلبات معاينة حالياً.
                </div>
              ) : (
                craftQuotes.map((q) => (
                  <div
                    key={q.id}
                    className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#121619]">
                        {q.problemTitle}
                      </span>
                      <span className="px-2 py-0.5 bg-white border border-[#D1CEC5] rounded text-[11px] font-semibold text-[#0E7C5B]">
                        {CRAFT_QUOTE_STATUS_LABELS[q.status]}
                      </span>
                    </div>
                    <div className="text-[#4B5563]">
                      {q.storeName} · {q.governorate} ({q.district})
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2DFD7]">
                      <button
                        type="button"
                        onClick={() => setExportSpec(buildCraftQuotePdfSpec(q))}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-lg hover:bg-[#0E7C5B]/5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>عرض السعر PDF</span>
                      </button>
                      {q.quotedAmount ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num font-bold text-sm text-[#0E7C5B]">
                            {fmtPrice(q.quotedAmount)}
                          </span>
                          {q.status === 'quoted' && onAcceptCraftQuote && (
                            <button
                              type="button"
                              disabled={quoteAcceptBusyId === q.id}
                              onClick={() => {
                                if (acceptingQuoteId === q.id) {
                                  setAcceptingQuoteId(null);
                                  setQuoteAcceptErr('');
                                  return;
                                }
                                const quoteCodOk = evaluateCustomerCodEligibility({
                                  orderTotal: q.quotedAmount || 0,
                                  trustScore: customerTrustScore,
                                }).isCodAllowed;
                                const firstMethod =
                                  activePaymentMethods.find((m) =>
                                    quoteCodOk ? m.code === 'cod' : m.code !== 'cod'
                                  )?.code ||
                                  activePaymentMethods[0]?.code ||
                                  'jaib';
                                setQuotePayMethod(firstMethod as WalletProvider);
                                setQuotePayFromWallet(
                                  (currentUser.walletBalance || 0) >=
                                    (q.quotedAmount || 0)
                                );
                                setQuotePaymentRef('');
                                setQuoteAcceptErr('');
                                setAcceptingQuoteId(q.id);
                              }}
                              className="px-3 py-1.5 bg-[#0E7C5B] text-white font-semibold rounded-lg hover:bg-[#0B6449] cursor-pointer disabled:opacity-60"
                            >
                              {acceptingQuoteId === q.id
                                ? 'إغلاق الدفع'
                                : 'قبول وتحويل لطلب مضمون'}
                            </button>
                          )}
                          {q.orderId && (
                            <button
                              type="button"
                              onClick={() => {
                                setCraftQuotesDrawerOpen(false);
                                onInspectOrder(q.orderId!);
                              }}
                              className="px-3 py-1.5 bg-[#121619] text-white font-semibold rounded-lg cursor-pointer"
                            >
                              تتبع التنفيذ ←
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>
                    {q.status === 'quoted' &&
                      onAcceptCraftQuote &&
                      acceptingQuoteId === q.id &&
                      q.quotedAmount && (
                        <div className="mt-2 p-3 bg-white border border-[#0E7C5B]/30 rounded-xl space-y-2.5 text-xs">
                          <div className="font-bold text-[#121619]">
                            تأكيد سداد/حجز عرض السعر ({fmtPrice(q.quotedAmount)})
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <select
                              aria-label="طريقة دفع عرض الصيانة"
                              value={quotePayMethod}
                              onChange={(e) => {
                                const next = e.target.value as WalletProvider;
                                setQuotePayMethod(next);
                                if (next === 'cod') setQuotePayFromWallet(false);
                              }}
                              className="px-2.5 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-medium"
                            >
                              {activePaymentMethods.map((pm) => (
                                <option key={pm.code} value={pm.code}>
                                  {pm.nameAr ||
                                    WALLET_LABELS[pm.code as WalletProvider] ||
                                    pm.code}
                                </option>
                              ))}
                            </select>
                            {quotePayMethod !== 'cod' && (
                              <label className="flex items-center justify-between px-2.5 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg cursor-pointer">
                                <span>
                                  خصم من رصيدي ({fmtPrice(currentUser.walletBalance)})
                                </span>
                                <input
                                  type="checkbox"
                                  checked={quotePayFromWallet}
                                  onChange={(e) =>
                                    setQuotePayFromWallet(e.target.checked)
                                  }
                                  className="w-4 h-4 accent-[#0E7C5B]"
                                />
                              </label>
                            )}
                          </div>
                          {quotePayMethod !== 'cod' && !quotePayFromWallet && (
                            <input
                              type="text"
                              aria-label="رقم مرجع حوالة عرض الصيانة"
                              value={quotePaymentRef}
                              onChange={(e) => setQuotePaymentRef(e.target.value)}
                              placeholder="رقم إشعار الحوالة الحقيقي (مثال: JB-992140)"
                              className="w-full px-2.5 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                            />
                          )}
                          {quoteAcceptErr && (
                            <div
                              role="alert"
                              className="p-2 bg-red-50 border border-red-200 text-red-700 rounded-lg text-[11px]"
                            >
                              {quoteAcceptErr}
                            </div>
                          )}
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setAcceptingQuoteId(null);
                                setQuoteAcceptErr('');
                              }}
                              className="px-3 py-1.5 border border-[#D1CEC5] rounded-lg text-[#4B5563] cursor-pointer"
                            >
                              إلغاء
                            </button>
                            <button
                              type="button"
                              disabled={quoteAcceptBusyId === q.id}
                              onClick={async () => {
                                setQuoteAcceptErr('');
                                const useWallet =
                                  quotePayMethod !== 'cod' && quotePayFromWallet;
                                let validatedRef: string | undefined;
                                if (!useWallet && quotePayMethod !== 'cod') {
                                  const refCheck =
                                    validateRealTransferReference(quotePaymentRef);
                                  if (!refCheck.ok) {
                                    setQuoteAcceptErr(refCheck.error);
                                    return;
                                  }
                                  validatedRef = refCheck.reference;
                                }
                                setQuoteAcceptBusyId(q.id);
                                try {
                                  await onAcceptCraftQuote(q.id, {
                                    paymentMethod: quotePayMethod,
                                    payFromWallet: useWallet,
                                    paymentReference: validatedRef,
                                  });
                                  setAcceptingQuoteId(null);
                                  setQuotePaymentRef('');
                                } catch (err) {
                                  setQuoteAcceptErr(
                                    err instanceof Error
                                      ? err.message
                                      : 'تعذر اعتماد عرض السعر حالياً.'
                                  );
                                } finally {
                                  setQuoteAcceptBusyId(null);
                                }
                              }}
                              className="px-4 py-1.5 bg-[#0E7C5B] text-white font-semibold rounded-lg hover:bg-[#0B6449] cursor-pointer disabled:opacity-60"
                            >
                              {quoteAcceptBusyId === q.id
                                ? 'جاري الاعتماد...'
                                : 'تأكيد وتحويل لطلب مضمون'}
                            </button>
                          </div>
                        </div>
                      )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {policyModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="سياسات الشحن والاسترجاع والخصوصية"
          onClick={(event) => event.target === event.currentTarget && setPolicyModalOpen(false)}
          className="fixed inset-0 z-[78] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div className="w-full max-w-xl max-h-[88dvh] overflow-y-auto rounded-2xl border border-[#E2DFD7] bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[#E2DFD7] bg-white px-5 py-4">
              <div>
                <h2 className="text-base font-extrabold text-[#121619]">الشحن والاسترجاع والخصوصية</h2>
                <p className="mt-0.5 text-xs text-[#66736C]">راجع حقوقك ووسائل المساعدة قبل التأكيد</p>
              </div>
              <button type="button" onClick={() => setPolicyModalOpen(false)} aria-label="إغلاق السياسات" className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2DFD7] text-[#121619] cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-sm">
              <section className="rounded-xl border border-[#E2DFD7] p-4">
                <h3 className="font-bold text-[#121619]">الشحن والاستلام</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">تظهر رسوم التوصيل والوجهة والموعد المفضل قبل تأكيد الطلب. تأكد من المحافظة والمديرية والعنوان ونقطة المعلم الأقرب.</p>
              </section>
              <section className="rounded-xl border border-[#E2DFD7] p-4">
                <h3 className="font-bold text-[#121619]">فحص الصندوق والاستبدال والاسترجاع</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">افحص الشحنة عند التسليم ولا تسلم رمز الاستلام إلا بعد التأكد من المواصفات والحالة. لطلب الاستبدال أو الاسترجاع، تواصل مع الدعم واربط الطلب برقم تتبع واضح وسبب الطلب.</p>
              </section>
              <section className="rounded-xl border border-[#E2DFD7] p-4">
                <h3 className="font-bold text-[#121619]">الخصوصية وشروط الاستخدام</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">تستخدم بياناتك لتنفيذ الطلب والتوصيل والتتبع والدعم فقط. لا تشارك رمز الأمان أو رقم الحوالة مع أي جهة غير الرسمية.</p>
              </section>
              <section className="rounded-xl border border-[#0E7C5B]/30 bg-[#ECFDF5] p-4">
                <h3 className="font-bold text-[#0B6449]">خدمة العملاء</h3>
                <p className="mt-1 text-xs text-[#4B5563]">المساعدة متاحة يوميًا من 8 صباحًا حتى 10 مساءً بحسب جاهزية الفريق.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {config.supportWhatsappNumber && (
                    <a href={`https://wa.me/${config.supportWhatsappNumber}`} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#0E7C5B] px-3 py-2 text-xs font-bold text-white">محادثة واتساب</a>
                  )}
                  {currentUser?.phone && (
                    <span className="rounded-lg border border-[#0E7C5B] px-3 py-2 text-xs font-bold text-[#0B6449]">رقمك المسجل: {currentUser.phone}</span>
                  )}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* Cart & Enhanced Yemeni Payment Checkout Drawer */}
      {cartOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cart-drawer-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCartOpen(false);
          }}
          className="fixed inset-0 z-50 bg-[#101816]/60 backdrop-blur-sm flex justify-end"
        >
          <div className="bg-[#FCFCFA] w-full max-w-xl h-[100dvh] max-h-[100dvh] flex flex-col overflow-hidden border-l border-[#D8E3DD] shadow-2xl">
            <div className="px-5 sm:px-6 py-4 border-b border-[#D8E3DD] flex items-center justify-between gap-3 shrink-0 bg-[#0B6449] text-white">
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <ShoppingBag className="w-4 h-4 text-emerald-200 shrink-0" />
                  <span className="text-[10px] font-bold text-emerald-100">مراجعة الطلب والدفع</span>
                </div>
                <h2 id="cart-drawer-title" className="text-lg sm:text-xl font-extrabold truncate">
                  سلة الطلب
                </h2>
                {cartShipments.length > 0 && (
                  <p className="text-[11px] text-emerald-50/90 mt-1 truncate">
                    {cartShipments.length === 1
                      ? `${cartShipments[0].storeName} · ${cartShipments[0].pickupGovernorate}، ${cartShipments[0].pickupDistrict}`
                      : `${cartShipments.length} متاجر في ${multiStoreCalculation.distinctGovernorates.length} ${multiStoreCalculation.distinctGovernorates.length === 1 ? 'محافظة' : 'محافظات'} (شحنات متعددة)`}
                  </p>
                )}
              </div>
              {cart.length > 0 && (
                <span className="px-3 py-1.5 rounded-full bg-white/15 border border-white/20 text-xs font-bold whitespace-nowrap">
                  {totalItemsInCart} {totalItemsInCart === 1 ? 'صنف' : 'أصناف'}
                </span>
              )}
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="إغلاق السلة"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-white hover:bg-white/15 shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
              {cart.length === 0 ? (
                <div className="my-6 p-8 text-center flex flex-col items-center gap-3 bg-white border border-[#E2E9E4] rounded-2xl">
                  <ExpressiveMascot id="shopping_cart" size="xl" motion="wave" showGroundShadow />
                  <p className="text-base font-bold text-[#121619]">
                    سلة الطلبات فارغة حالياً
                  </p>
                  <p className="text-xs text-[#66736C] leading-relaxed max-w-xs mx-auto">
                    اختر منتجات أو خدمات من المتاجر لإضافتها وحساب رسوم التوصيل تلقائياً.
                  </p>
                </div>
              ) : (
                <>
                  {multiStoreCalculation.isMultiStore && (
                    <div className="p-3.5 bg-blue-50/90 border border-blue-200 rounded-xl flex items-center gap-3 text-xs text-blue-950">
                      <ExpressiveMascot id="delivery_scooter" size="sm" motion="cruise" />
                      <div className="space-y-1 min-w-0">
                        <div className="font-bold text-blue-900">
                          طلب متعدد الشحنات ({cartShipments.length} متاجر في {multiStoreCalculation.distinctGovernorates.length} {multiStoreCalculation.distinctGovernorates.length === 1 ? 'محافظة' : 'محافظات'})
                        </div>
                        <p className="text-[11px] text-blue-800 leading-relaxed">
                          نظراً لاختلاف مواقع المتاجر، تم تفصيل رسوم التوصيل لكل شحنة وسيتم تعيين <strong>سائق توصيل مستقل لكل متجر</strong> لضمان سرعة الاستلام والتوصيل المباشر، وستتمكن من تتبع كل سائق على حدة.
                        </p>
                      </div>
                    </div>
                  )}

                  <section aria-label="محتويات السلة" className="space-y-3">
                    <div className="flex items-center justify-between pb-1">
                      <h3 className="text-sm font-extrabold text-[#18231D]">
                        محتويات الطلب ({cartShipments.length} {cartShipments.length === 1 ? 'شحنة متجر' : 'شحنات متاجر'})
                      </h3>
                      <span className="text-[11px] text-[#66736C]">عدّل الكمية قبل المتابعة</span>
                    </div>

                    {cartShipments.map((shipment, sIdx) => (
                      <div
                        key={shipment.storeId}
                        className="bg-white border border-[#E2E9E4] rounded-xl p-3 space-y-2.5 shadow-[0_2px_8px_rgba(16,40,28,0.04)]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F0F4F1]">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-[#EAF4EF] text-[#0E7C5B] flex items-center justify-center font-bold text-[10px] shrink-0 font-mono-num">
                              {sIdx + 1}
                            </span>
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-[#18231D] truncate flex items-center gap-1">
                                <Store className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                                <span className="truncate">{shipment.storeName}</span>
                              </span>
                              <span className="text-[10px] text-[#66736C]">
                                {shipment.pickupGovernorate}، {shipment.pickupDistrict}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px]">
                            <span
                              className={`px-2 py-0.5 rounded font-bold ${
                                shipment.isInterGov
                                  ? 'bg-amber-100 text-amber-900 border border-amber-200'
                                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              }`}
                            >
                              {shipment.routeLabel}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[#F4F7F4] text-[#18231D] font-mono-num font-bold">
                              {fulfillmentMode === 'pickup' ? 'استلام مجاني' : fmtPrice(shipment.deliveryFee)}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2">
                          {shipment.items.map((entry) => (
                            <div
                              key={resolveCartLineKey(
                                entry.offerId ? `${entry.product.id}@${entry.offerId}` : entry.product.id,
                                entry.variantId
                              )}
                              className="flex items-center gap-3 p-2 bg-[#FAFBFA] border border-[#ECEFEA] rounded-lg"
                            >
                              <img
                                src={sanitizeSafeMediaUrl(entry.variantImage || entry.product.image, DEFAULT_CATEGORY_FALLBACK_IMAGE)}
                                alt=""
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(event) => {
                                  const target = event.currentTarget;
                                  if (!target.dataset.fbApplied) {
                                    target.dataset.fbApplied = '1';
                                    target.src = DEFAULT_CATEGORY_FALLBACK_IMAGE;
                                  }
                                }}
                                className="w-14 h-14 rounded-md object-cover bg-[#F1F4F1] border border-[#E7ECE8] shrink-0"
                              />
                              <div className="flex-1 min-w-0 flex flex-col justify-center gap-0.5">
                                <div className="text-xs font-bold text-[#18231D] leading-snug line-clamp-2">
                                  {entry.product.title}
                                  {entry.variantLabel && (
                                    <span className="inline-block mr-1.5 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold align-middle">
                                      {entry.variantLabel}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-[#66736C]">
                                  {entry.offerId && <span className="text-[#0E7C5B] font-semibold">سعر عرض · </span>}
                                  {fmtPrice(entry.effectiveUnitPrice)} / {entry.variantLabel || entry.product.unitLabel || 'وحدة'}
                                </div>
                                <div className="text-xs font-extrabold text-[#0B6449] font-mono-num">
                                  {fmtPrice(entry.effectiveUnitPrice * entry.qty)}
                                </div>
                              </div>
                              <div className="flex flex-col items-center gap-1 shrink-0">
                                <div className="flex items-center gap-1 rounded bg-[#F4F7F4] p-0.5 border border-[#E7ECE8]">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateCartQty(entry.product.id, -1, entry.offerId, entry.variantId)
                                    }
                                    aria-label={`إنقاص كمية ${entry.product.title}`}
                                    className="w-7 h-7 flex items-center justify-center bg-white border border-[#DFE7E1] rounded hover:bg-[#EAF4EF] cursor-pointer"
                                  >
                                    <Minus className="w-3 h-3 text-[#34443A]" />
                                  </button>
                                  <span className="w-6 text-center text-xs font-bold font-mono-num text-[#18231D]">
                                    {entry.qty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateCartQty(entry.product.id, 1, entry.offerId, entry.variantId)
                                    }
                                    aria-label={`زيادة كمية ${entry.product.title}`}
                                    className="w-7 h-7 flex items-center justify-center bg-white border border-[#DFE7E1] rounded hover:bg-[#EAF4EF] cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3 text-[#0E7C5B]" />
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCartQty(
                                      entry.product.id,
                                      -entry.qty,
                                      entry.offerId,
                                      entry.variantId
                                    )
                                  }
                                  aria-label={`حذف ${entry.product.title}`}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-semibold text-[#A13D32] hover:bg-red-50 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-2.5 h-2.5" />
                                  <span>حذف</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="pt-2 border-t border-[#F0F4F1] flex items-center justify-between text-[11px] text-[#66736C]">
                          <span>منتجات المتجر: <strong className="font-mono-num text-[#18231D]">{fmtPrice(shipment.subtotal)}</strong></span>
                          <span>التوصيل: <strong className="font-mono-num text-[#0E7C5B]">{fulfillmentMode === 'pickup' ? 'مجاني' : fmtPrice(shipment.deliveryFee)}</strong> (سائق مستقل)</span>
                        </div>
                      </div>
                    ))}
                  </section>

                  <form
                    id="checkout-form"
                    onSubmit={handleCheckoutSubmit}
                    className="space-y-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="chk-name"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          اسم المستلم
                        </label>
                        <input
                          id="chk-name"
                          type="text"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder={currentUser?.name || 'الاسم الكامل'}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="chk-phone"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          رقم الجوال / الواتساب
                        </label>
                        <input
                          id="chk-phone"
                          type="tel"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder={currentUser?.phone || '77xxxxxxx'}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <span className="block text-xs font-semibold text-[#121619] mb-1.5">
                          طريقة الاستلام
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            data-testid="fulfillment-delivery-btn"
                            onClick={() => setFulfillmentMode('delivery')}
                            className={`min-h-[42px] px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                              fulfillmentMode === 'delivery'
                                ? 'bg-[#ECFDF5] border-[#0E7C5B] text-[#065F46]'
                                : 'bg-white border-[#D1CEC5] text-[#4B5563]'
                            }`}
                          >
                            توصيل للعنوان
                          </button>
                          <button
                            type="button"
                            data-testid="fulfillment-pickup-btn"
                            onClick={() => setFulfillmentMode('pickup')}
                            className={`min-h-[42px] px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                              fulfillmentMode === 'pickup'
                                ? 'bg-[#ECFDF5] border-[#0E7C5B] text-[#065F46]'
                                : 'bg-white border-[#D1CEC5] text-[#4B5563]'
                            }`}
                          >
                            استلام من المتجر (مجاني)
                          </button>
                        </div>
                      </div>

                      {fulfillmentMode === 'pickup' && cartShipments.length > 0 && (
                        <div className="sm:col-span-2 p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46] space-y-1">
                          <p className="font-bold">
                            {cartShipments.length === 1
                              ? 'سيتم تجهيز طلبك للاستلام المباشر من مقر المتجر:'
                              : 'سيتم تجهيز طلباتك للاستلام المباشر من مقرات المتاجر التالية (بدون رسوم توصيل):'}
                          </p>
                          <div className="space-y-0.5 pr-2">
                            {cartShipments.map((s) => (
                              <div key={s.storeId}>
                                • <span className="font-bold">{s.storeName}</span> — {s.pickupGovernorate}، {s.pickupDistrict}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="chk-gov"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          محافظة التوصيل
                        </label>
                        <select
                          id="chk-gov"
                          value={dropoffGov}
                          onChange={(e) => {
                            const g = e.target.value;
                            setDropoffGov(g);
                            const firstDist =
                              governorates.find((x) => x.name === g)
                                ?.districts[0] || '';
                            setDropoffDistrict(firstDist);
                          }}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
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
                          htmlFor="chk-dist"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          مديرية التوصيل
                        </label>
                        <select
                          id="chk-dist"
                          value={dropoffDistrict}
                          onChange={(e) => setDropoffDistrict(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                        >
                          {districtsForCheckout.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor="chk-address"
                        className="block text-xs font-semibold text-[#121619]"
                      >
                        العنوان التفصيلي ونقطة الاستلام (GPS / المعلم الأقرب)
                      </label>
                      <input
                        id="chk-address"
                        type="text"
                        required={fulfillmentMode === 'delivery'}
                        value={dropoffAddress}
                        onChange={(e) => setDropoffAddress(e.target.value)}
                        placeholder={
                          fulfillmentMode === 'pickup'
                            ? 'اختياري: ملاحظة للتاجر عند الاستلام من المتجر'
                            : 'مثال: شارع حدة - أمام مركز الكميم التجاري'
                        }
                        className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg">
                        <button
                          type="button"
                          onClick={handleCaptureCheckoutGps}
                          disabled={gpsLoading}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] bg-[#121619] text-white text-xs font-semibold rounded-lg hover:bg-[#272D33] cursor-pointer"
                        >
                          <LocateFixed className="w-3.5 h-3.5 text-[#D4A459]" />
                          <span>
                            {gpsLoading
                              ? 'جاري تحديد إحداثيات GPS...'
                              : 'تحديد موقعي الفعلي (GPS)'}
                          </span>
                        </button>

                        {dropoffLat !== null && dropoffLng !== null ? (
                          <div className="flex items-center gap-2 text-[11px] font-mono-num text-[#0E7C5B] font-semibold">
                            <span>
                              {dropoffLat.toFixed(5)}, {dropoffLng.toFixed(5)}
                              {gpsAccuracy ? ` (±${gpsAccuracy}م)` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setDropoffLat(null);
                                setDropoffLng(null);
                                setGpsAccuracy(null);
                                setGpsNote('');
                              }}
                              className="text-red-700 underline font-sans cursor-pointer"
                            >
                              مسح
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#4B5563]">
                            {gpsNote || 'اختياري: ثبت موقعك بدقة لوصول السائق مباشرة'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="chk-wallet"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          وسيلة الدفع
                        </label>
                        <select
                          id="chk-wallet"
                          value={paymentMethod}
                          onChange={(e) =>
                            setPaymentMethod(e.target.value as WalletProvider)
                          }
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                        >
                          {activePaymentMethods.map((pm) => {
                            const codDisabled =
                              pm.code === 'cod' && !codEligibility.isCodAllowed;
                            return (
                              <option
                                key={pm.code}
                                value={pm.code}
                                disabled={codDisabled}
                              >
                                {pm.nameAr ||
                                  WALLET_LABELS[pm.code as WalletProvider] ||
                                  pm.code}
                                {codDisabled ? ' (موقوف مؤقتاً)' : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="chk-promo"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          كود الخصم (اختياري)
                        </label>
                        <input
                          id="chk-promo"
                          type="text"
                          value={promoCode}
                          onChange={(e) => setPromoCode(e.target.value)}
                          placeholder="جرب KANZ10"
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="chk-sched-date"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          تاريخ موعد الزيارة/التوصيل (اختياري)
                        </label>
                        <input
                          id="chk-sched-date"
                          type="date"
                          value={scheduledDate}
                          onChange={(e) => setScheduledDate(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="chk-sched-slot"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          الفترة الزمنية المفضلة
                        </label>
                        <select
                          id="chk-sched-slot"
                          value={scheduledSlot}
                          onChange={(e) => setScheduledSlot(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                        >
                          <option value="">فوري حسب الجاهزية</option>
                          <option value="صباحاً (09:00 - 12:00)">
                            صباحاً (09:00 - 12:00)
                          </option>
                          <option value="عصراً (03:00 - 06:00)">
                            عصراً (03:00 - 06:00)
                          </option>
                          <option value="مساءً (06:00 - 09:30)">
                            مساءً (06:00 - 09:30)
                          </option>
                        </select>
                      </div>
                    </div>

                    {!codEligibility.isCodAllowed && (
                      <div
                        data-testid="cod-blocked-notice"
                        className="p-3 bg-amber-50 border border-amber-300 text-amber-900 rounded-lg text-xs leading-relaxed"
                      >
                        {codEligibility.reason}
                      </div>
                    )}

                    {!payFromWallet &&
                      paymentMethod === 'cod' &&
                      codEligibility.requiresHighValueConfirmation && (
                        <label
                          htmlFor="chk-high-value-confirm"
                          className="flex items-start gap-2.5 p-3 bg-amber-50 border border-amber-300 rounded-lg text-xs cursor-pointer"
                        >
                          <input
                            id="chk-high-value-confirm"
                            type="checkbox"
                            checked={highValueConfirmed}
                            onChange={(e) =>
                              setHighValueConfirmed(e.target.checked)
                            }
                            className="w-4 h-4 mt-0.5 accent-[#0E7C5B] shrink-0"
                          />
                          <div className="space-y-0.5">
                            <div className="font-bold text-amber-950">
                              تأكيد طلب دفع عند الاستلام عالي القيمة (≥ 50,000 ر.ي)
                            </div>
                            <p className="text-[11px] text-amber-900 leading-relaxed">
                              أؤكد التزامي باستلام الشحنة وسداد كامل المبلغ للكابتن عند التسليم، أو الدفع الفوري عبر QR عند الباب.
                            </p>
                          </div>
                        </label>
                      )}

                    {/* Pay from Platform Wallet Balance option */}
                    {currentUser && currentUser.walletBalance > 0 && (
                      <label className="flex items-center justify-between p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg text-xs cursor-pointer">
                        <div>
                          <span className="font-semibold text-[#121619]">
                            خصم الإجمالي مباشرة من رصيد محفظتي في المنصة
                          </span>
                          <div className="text-[#4B5563] font-mono-num">
                            الرصيد المتاح: {fmtPrice(currentUser.walletBalance)}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={payFromWallet}
                          onChange={(e) => setPayFromWallet(e.target.checked)}
                          className="w-4 h-4 accent-[#0E7C5B]"
                        />
                      </label>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[#E2DFD7] bg-[#F7F6F2] px-3 py-2 text-[11px] text-[#4B5563]">
                      <span>قبل التأكيد:</span>
                      {onNavigateSection && (
                        <button type="button" onClick={() => onNavigateSection('tracking')} className="font-bold text-[#0E7C5B] underline cursor-pointer">
                          الشحن والاستلام والتتبع
                        </button>
                      )}
                      <span className="text-[#9CA3AF]">·</span>
                      <button type="button" onClick={() => setPolicyModalOpen(true)} className="font-bold text-[#0E7C5B] underline cursor-pointer">
                        السياسات والاسترجاع
                      </button>
                      <span className="text-[#9CA3AF]">·</span>
                      {config.supportWhatsappNumber ? (
                        <a href={`https://wa.me/${config.supportWhatsappNumber}`} target="_blank" rel="noopener noreferrer" className="font-bold text-[#0E7C5B] underline">
                          التواصل والدعم
                        </a>
                      ) : (
                        <button type="button" onClick={() => setPolicyModalOpen(true)} className="font-bold text-[#0E7C5B] underline cursor-pointer">
                          التواصل والدعم
                        </button>
                      )}
                    </div>

                    {!payFromWallet && paymentMethod !== 'cod' && (
                      <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg space-y-2">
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
                                حول المبلغ إلى حساب ضمان كنز اليمن رقم{' '}
                                <strong className="font-mono-num text-[#121619]">
                                  {account}
                                </strong>{' '}
                                ثم أدخل رقم الإشعار:
                              </div>
                              {selectedPm?.instructions && (
                                <div className="text-[11px] text-[#0E7C5B] font-medium">
                                  {selectedPm.instructions}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                        <div>
                          <label htmlFor="chk-ref" className="sr-only">
                            رقم الحوالة / الإشعار
                          </label>
                          <input
                            id="chk-ref"
                            type="text"
                            value={paymentRef}
                            onChange={(e) => setPaymentRef(e.target.value)}
                            placeholder="رقم الحوالة / الإشعار (مثال: JB-992140)"
                            className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                          />
                        </div>
                      </div>
                    )}

                    {/* Transparent Price + Delivery + Escrow Breakdown */}
                    <div className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-2 text-xs">
                      <div className="flex items-center justify-between text-[#4B5563]">
                        <span>ثمن المنتجات / الخدمة</span>
                        <span className="font-mono-num font-semibold text-[#121619]">
                          {fmtPrice(rawCartSubtotal)}
                        </span>
                      </div>
                      {promoDiscount > 0 && (
                        <div className="flex items-center justify-between text-[#0E7C5B]">
                          <span>خصم الكوبون الترويجي (10%)</span>
                          <span className="font-mono-num font-semibold">
                            -{fmtPrice(promoDiscount)}
                          </span>
                        </div>
                      )}
                      {/* Transparent Breakdown for Delivery Fees */}
                      <div className="pt-2 border-t border-[#E2DFD7] space-y-1.5">
                        <div className="flex items-center justify-between font-bold text-[#18231D]">
                          <span className="inline-flex items-center gap-1.5">
                            <Truck className="w-3.5 h-3.5 text-[#0E7C5B]" />
                            <span>
                              {fulfillmentMode === 'pickup'
                                ? 'الاستلام المباشر من المتجر:'
                                : cartShipments.length > 1
                                  ? `تفصيل رسوم التوصيل (${cartShipments.length} شحنات بسائقين منفصلين):`
                                  : 'رسوم التوصيل:'}
                            </span>
                          </span>
                          <span className="font-mono-num text-[#0E7C5B]">
                            {fulfillmentMode === 'pickup' ? 'مجاني' : fmtPrice(multiStoreCalculation.totalDeliveryFee)}
                          </span>
                        </div>

                        {fulfillmentMode === 'delivery' && (
                          <div className="space-y-1.5 pr-2 text-[11px] text-[#4B5563]">
                            {cartShipments.map((s, idx) => (
                              <div
                                key={s.storeId}
                                className="flex items-center justify-between p-2 bg-white rounded-lg border border-[#E2DFD7]"
                              >
                                <div className="min-w-0 pr-1">
                                  <div className="font-bold text-[#18231D] truncate">
                                    {idx + 1}. {s.storeName}
                                  </div>
                                  <div className="text-[10px] text-[#66736C]">
                                    المسار: {s.pickupGovernorate} ← {dropoffGov}
                                    {s.isInterGov && (
                                      <span className="mr-1 text-amber-700 font-semibold">(بين المحافظات)</span>
                                    )}
                                    {' '}· كابتن توصيل مستقل
                                  </div>
                                </div>
                                <span className="font-mono-num font-bold text-[#0E7C5B] shrink-0 mr-2">
                                  {fmtPrice(s.deliveryFee)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {fulfillmentMode === 'delivery' && cartShipments.length > 1 && (
                        <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-[10px] text-blue-900 flex items-start gap-1.5">
                          <Info className="w-3.5 h-3.5 text-blue-600 mt-0.5 shrink-0" />
                          <span>
                            سيتم تعيين <strong>سائق توصيل مستقل لكل متجر</strong> من محافظة المتجر لضمان سرعة الاستلام والتحرك الفوري، وستحصل على كود تتبع مستقل لكل سائق.
                          </span>
                        </div>
                      )}

                      {fulfillmentMode === 'delivery' && zonePricing && (
                        <div className="flex items-center justify-between text-[11px] text-[#0E7C5B] bg-white/70 border border-[#E2DFD7] rounded-lg px-2.5 py-1.5">
                          <span>{zonePricing.zoneDescriptionAr}</span>
                          <span className="font-mono-num font-semibold">
                            ~{zonePricing.estimatedMinutes} دقيقة
                          </span>
                        </div>
                      )}
                      <div className="pt-2 border-t border-[#E2DFD7] flex items-center justify-between text-sm font-bold text-[#121619]">
                        <span>الإجمالي المطلوب سداده</span>
                        <div className="text-left font-mono-num">
                          <div className="text-[#0E7C5B]">
                            {fmtPrice(financialsPreview.totalCustomerPayable)}
                          </div>
                          {currentCurrency !== 'YER' && (
                            <div className="text-[10px] font-normal text-[#6B7280]">
                              يعادل {formatYER(financialsPreview.totalCustomerPayable)}
                            </div>
                          )}
                        </div>
                      </div>
                      <div
                        data-testid="chk-trust-escrow-summary"
                        className="mt-1 p-3 bg-[#ECFDF5] border border-[#0E7C5B]/30 rounded-xl flex items-start gap-2 text-[11px] text-[#065F46]"
                      >
                        <ShieldCheck className="w-4 h-4 text-[#0E7C5B] shrink-0 mt-0.5" />
                        <div className="space-y-0.5 leading-relaxed">
                          <div className="font-bold text-[#0E7C5B]">
                            ضمان كنز اليمن المالي المعتمد (Escrow 2.0)
                          </div>
                          <p>
                            مبلغك محجوز بأمان ولا يُفرج للتاجر والكابتن إلا بعد
                            تسليم الطلب وتأكيدك برمز الأمان السري (PIN / QR).
                          </p>
                        </div>
                      </div>
                    </div>

                    {checkoutError && (
                      <div
                        role="alert"
                        className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-lg"
                      >
                        {checkoutError}
                      </div>
                    )}
                  </form>
                </>
              )}
            </div>

            {cart.length > 0 && (
              <div className="px-4 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[#D8E3DD] bg-white shrink-0 shadow-[0_-8px_24px_rgba(16,40,28,0.06)]">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div>
                    <div className="text-[11px] text-[#66736C]">الإجمالي مع التوصيل</div>
                    <div className="text-xl font-black text-[#0B6449] font-mono-num">
                      {fmtPrice(financialsPreview.totalCustomerPayable)}
                    </div>
                  </div>
                  <div className="text-left text-[10px] text-[#66736C]">
                    <div>{totalItemsInCart} قطعة</div>
                    <div>الدفع الآمن عبر كنز اليمن</div>
                  </div>
                </div>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting}
                  className="w-full min-h-12 py-3 bg-[#0B6449] text-white text-sm font-bold rounded-xl hover:bg-[#084E39] transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  <Wallet className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'جاري تأكيد وحفظ الطلب...'
                      : `تأكيد الطلب وإرساله (${fmtPrice(financialsPreview.totalCustomerPayable)})`}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Craftsman Custom Inspection & Quote Request Modal */}
      {quoteStoreTarget && onRequestCraftQuote && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="طلب معاينة وتسعير مهني"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuoteStoreTarget(null);
          }}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white w-full max-w-lg rounded-2xl border border-[#E2DFD7] p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#121619]">
                  طلب معاينة وتسعير مهني
                </h2>
                <p className="text-xs text-[#4B5563]">
                  {quoteStoreTarget.name} · رسوم المعاينة:{' '}
                  <span className="font-mono-num font-semibold text-[#0E7C5B]">
                    {fmtPrice(quoteStoreTarget.baseInspectionFee ?? 3000)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuoteStoreTarget(null)}
                aria-label="إغلاق نافذة المعاينة"
                className="p-2 rounded-lg text-[#4B5563] hover:bg-[#F7F6F2] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setQuoteErr('');
                setQuoteSaving(true);
                try {
                  await onRequestCraftQuote({
                    storeId: quoteStoreTarget.id,
                    problemTitle: quoteTitle,
                    problemDescription: quoteDesc,
                    governorate: quoteGov,
                    district: quoteDist,
                    address: quoteAddress,
                    urgency: quoteUrgency,
                    preferredDate: quoteDate || undefined,
                    preferredSlot: quoteSlot || undefined,
                  });
                  setQuoteStoreTarget(null);
                  setQuoteTitle('');
                  setQuoteDesc('');
                  setShareNote(
                    `تم إرسال طلب المعاينة والتسعير إلى ${quoteStoreTarget.name}.`
                  );
                } catch (err) {
                  setQuoteErr(
                    err instanceof Error
                      ? err.message
                      : 'تعذر إرسال طلب المعاينة.'
                  );
                } finally {
                  setQuoteSaving(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label
                  htmlFor="quote-title"
                  className="block font-semibold text-[#121619] mb-1"
                >
                  عنوان العطل أو الخدمة المطلوبة
                </label>
                <input
                  id="quote-title"
                  type="text"
                  required
                  value={quoteTitle}
                  onChange={(e) => setQuoteTitle(e.target.value)}
                  placeholder="مثال: صيانة إنفيرتر الطاقة الشمسية أو تسريب سباكة"
                  className="w-full px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div>
                <label
                  htmlFor="quote-desc"
                  className="block font-semibold text-[#121619] mb-1"
                >
                  وصف تفصيلي للمشكلة
                </label>
                <textarea
                  id="quote-desc"
                  rows={3}
                  required
                  value={quoteDesc}
                  onChange={(e) => setQuoteDesc(e.target.value)}
                  placeholder="اشرح الأعراض، نوع الجهاز، وأي قطع مطلوبة..."
                  className="w-full px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="quote-gov"
                    className="block font-semibold text-[#121619] mb-1"
                  >
                    المحافظة
                  </label>
                  <select
                    id="quote-gov"
                    value={quoteGov}
                    onChange={(e) => {
                      const g = e.target.value;
                      setQuoteGov(g);
                      setQuoteDist(
                        governorates.find((x) => x.name === g)?.districts[0] ||
                          ''
                      );
                    }}
                    className="w-full px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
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
                    htmlFor="quote-dist"
                    className="block font-semibold text-[#121619] mb-1"
                  >
                    المديرية
                  </label>
                  <select
                    id="quote-dist"
                    value={quoteDist}
                    onChange={(e) => setQuoteDist(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                  >
                    {(
                      governorates.find((g) => g.name === quoteGov)
                        ?.districts || ['السبعين']
                    ).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="quote-address"
                  className="block font-semibold text-[#121619] mb-1"
                >
                  العنوان التفصيلي
                </label>
                <input
                  id="quote-address"
                  type="text"
                  required
                  value={quoteAddress}
                  onChange={(e) => setQuoteAddress(e.target.value)}
                  placeholder="الحي، الشارع، وأقرب معلم"
                  className="w-full px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label
                    htmlFor="quote-urgency"
                    className="block font-semibold text-[#121619] mb-1.5"
                  >
                    الأولوية
                  </label>
                  <select
                    id="quote-urgency"
                    value={quoteUrgency}
                    onChange={(e) =>
                      setQuoteUrgency(
                        e.target.value as 'normal' | 'urgent' | 'emergency'
                      )
                    }
                    className="w-full min-h-[44px] px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                  >
                    <option value="normal">عادي</option>
                    <option value="urgent">عاجل</option>
                    <option value="emergency">طوارئ</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="quote-date"
                    className="block font-semibold text-[#121619] mb-1.5"
                  >
                    التاريخ المفضل
                  </label>
                  <input
                    id="quote-date"
                    type="date"
                    value={quoteDate}
                    onChange={(e) => setQuoteDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl font-mono-num"
                  />
                </div>
                <div>
                  <label
                    htmlFor="quote-slot"
                    className="block font-semibold text-[#121619] mb-1.5"
                  >
                    الفترة
                  </label>
                  <select
                    id="quote-slot"
                    value={quoteSlot}
                    onChange={(e) => setQuoteSlot(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                  >
                    <option value="صباحاً (09:00 - 12:00)">صباحاً</option>
                    <option value="عصراً (03:00 - 06:00)">عصراً</option>
                    <option value="مساءً (06:00 - 09:30)">مساءً</option>
                  </select>
                </div>
              </div>

              {quoteErr && (
                <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg">
                  {quoteErr}
                </div>
              )}

              <button
                type="submit"
                disabled={quoteSaving}
                className="w-full py-2.5 bg-[#0E7C5B] text-white font-semibold rounded-lg hover:bg-[#0B6449] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CalendarClock className="w-4 h-4" />
                <span>
                  {quoteSaving
                    ? 'جاري إرسال الطلب...'
                    : 'إرسال طلب المعاينة والتسعير'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Product Video Preview Modal */}
      {videoPreviewProduct && videoPreviewProduct.videoUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`فيديو ${videoPreviewProduct.title}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setVideoPreviewProduct(null);
          }}
          className="fixed inset-0 z-[70] bg-black/75 flex items-center justify-center p-2.5 sm:p-4"
        >
          <div className="bg-white w-full max-w-2xl rounded-2xl border border-[#E2DFD7] max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2DFD7] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Video className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                <h3 className="text-sm font-bold text-[#121619] truncate">
                  فيديو المنتج: {videoPreviewProduct.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVideoPreviewProduct(null)}
                aria-label="إغلاق عرض الفيديو"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-[#F7F6F2] shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 sm:p-4 bg-black flex-1 min-h-0 overflow-y-auto kanz-safe-bottom">
              <div className="w-full h-80 sm:h-96 rounded-xl overflow-hidden">
                <SocialVideoPlayer
                  url={videoPreviewProduct.videoUrl}
                  title={videoPreviewProduct.title}
                  autoPlay
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {exportSpec && (
        <Suspense fallback={null}>
          <LazyDocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />
        </Suspense>
      )}

      {/* Category Products Explorer & Multi-Item Quick-Add Modal */}
      {modalMainCategory && (
        <div
          data-testid="category-products-modal"
          role="dialog"
          aria-modal="true"
          aria-label={`منتجات قسم ${modalMainCategory.name}`}
          className="fixed inset-0 z-[65] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setCategoryModalMainId(null);
            }
          }}
        >
          <div className="bg-white w-full max-w-6xl rounded-2xl border border-[#E2DFD7] shadow-2xl flex flex-col h-[92dvh] max-h-[92dvh] overflow-hidden">
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-3.5 border-b border-[#E2DFD7] flex items-center justify-between gap-3 bg-[#FAF9F6] shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-11 sm:w-14 sm:h-12 rounded-xl overflow-hidden border border-[#D1CEC5] shrink-0 bg-white">
                  <img
                    src={resolveCategoryLiveImage(
                      modalMainCategory,
                      stores,
                      products,
                      categories
                    )}
                    alt={modalMainCategory.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const target = e.currentTarget;
                      if (!target.dataset.fbApplied) {
                        target.dataset.fbApplied = '1';
                        target.src = DEFAULT_CATEGORY_FALLBACK_IMAGE;
                      }
                    }}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-[#121619] truncate">
                      {modalMainCategory.name}
                    </h2>
                    <span className="px-2 py-0.5 rounded-md bg-[#E6F4EF] text-[#0E7C5B] text-[11px] font-bold font-mono-num">
                      {modalAllCategoryProducts.length} صنف
                    </span>
                  </div>
                  {modalMainCategory.description && (
                    <p className="text-xs text-[#4B5563] line-clamp-1 mt-0.5">
                      {modalMainCategory.description}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCategoryModalMainId(null)}
                aria-label="إغلاق نافذة منتجات القسم"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[#E2DFD7] bg-white text-[#121619] hover:bg-[#F7F6F2] shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Unified Scrollable Workspace (Filters + Products Grid) */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#F7F6F2] p-4 sm:p-6 space-y-4">
            {/* Modal Search, Subcategory & Store Filters */}
            <div className="p-3.5 rounded-2xl border border-[#E2DFD7] space-y-2.5 bg-white">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={categoryModalSearch}
                    onChange={(e) => setCategoryModalSearch(e.target.value)}
                    aria-label="البحث داخل منتجات القسم"
                    placeholder={`ابحث داخل قسم ${modalMainCategory.name}...`}
                    className="w-full pr-9 pl-3 py-2 text-xs sm:text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                <select
                  aria-label="ترتيب منتجات القسم"
                  value={productSortMode}
                  onChange={(e) => setProductSortMode(e.target.value as 'default' | 'priceAsc' | 'priceDesc' | 'inStock')}
                  className="px-3 py-2 text-xs font-semibold bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                >
                  <option value="default">ترتيب افتراضي</option>
                  <option value="priceAsc">السعر: الأقل أولاً</option>
                  <option value="priceDesc">السعر: الأعلى أولاً</option>
                  <option value="inStock">المتوفر أولاً</option>
                </select>
                {modalAvailableStores.length > 1 && (
                  <select
                    aria-label="تصفية حسب المتجر داخل القسم"
                    value={categoryModalStoreId}
                    onChange={(e) => setCategoryModalStoreId(e.target.value)}
                    className="px-3 py-2 text-xs font-semibold bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                  >
                    <option value="all">
                      كل المتاجر ({modalAvailableStores.length})
                    </option>
                    {modalAvailableStores.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {modalSubCategories.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => setCategoryModalSubId('all')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                      categoryModalSubId === 'all'
                        ? 'bg-[#121619] text-white border-[#121619]'
                        : 'bg-[#F7F6F2] text-[#121619] border-[#E2DFD7]'
                    }`}
                  >
                    الكل ({modalAllCategoryProducts.length})
                  </button>
                  {modalSubCategories.map((sub) => {
                    const subCount = countMatchingItemsForCategory(
                      modalAllCategoryProducts,
                      categories,
                      sub.id,
                      (p) => storeById.get(p.storeId)
                    );
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setCategoryModalSubId(sub.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                          categoryModalSubId === sub.id
                            ? 'bg-[#121619] text-white border-[#121619]'
                            : 'bg-[#F7F6F2] text-[#121619] border-[#E2DFD7]'
                        }`}
                      >
                        {sub.name}{' '}
                        <span className="font-mono-num opacity-80">
                          ({subCount})
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {pendingSwitchProduct && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-amber-950 font-medium">
                    سلتك الحالية تخص{' '}
                    <strong>{cartStore?.name || 'متجر آخر'}</strong>. هل تريد
                    استبدال السلة لبدء طلب جديد من{' '}
                    <strong>
                      {storeById.get(pendingSwitchProduct.product.storeId)?.name ||
                        'هذا المتجر'}
                    </strong>{' '}
                    وإضافة «{pendingSwitchProduct.product.title}»؟
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        addToCart(
                          pendingSwitchProduct.product,
                          pendingSwitchProduct.offer,
                          { openDrawer: false }
                        );
                        setPendingSwitchProduct(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0E7C5B] text-white font-bold cursor-pointer"
                    >
                      استبدال السلة وإضافة الصنف
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingSwitchProduct(null)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold cursor-pointer"
                    >
                      إبقاء السلة الحالية
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Products Grid */}
            <div>
              {modalFilteredProducts.length === 0 ? (
                <div className="bg-white border border-[#E2DFD7] rounded-2xl p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-[#121619]">
                    لا توجد أصناف مطابقة داخل هذا القسم حالياً
                  </p>
                  <p className="text-xs text-[#4B5563]">
                    جرّب مسح نص البحث أو اختيار «الكل» من الأقسام الفرعية أعلاه.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                  {modalFilteredProducts.map((prod) => {
                    const parentStore = storeById.get(prod.storeId);
                    const storeOpen = parentStore ? parentStore.isOpen : true;
                    const activeOffer = (
                      activeOffersByStoreId.get(prod.storeId) || []
                    ).find((o) => o.productId === prod.id);
                    const effectivePrice = activeOffer
                      ? activeOffer.offerPrice
                      : prod.price;
                    const inCartEntry = cart.find(
                      (e) =>
                        e.product.id === prod.id &&
                        e.offerId === activeOffer?.id
                    );
                    const inCartQty = inCartEntry?.qty || 0;
                    const prodLabels = resolveItemCategoryLabels(prod, categories);

                    return (
                      <article
                        key={prod.id}
                        data-testid={`category-modal-product-${prod.id}`}
                        className={`bg-white rounded-xl border overflow-hidden flex flex-col justify-between transition-colors ${
                          inCartQty > 0
                            ? 'border-[#0E7C5B] ring-1 ring-[#0E7C5B]/30'
                            : 'border-[#E2DFD7]'
                        }`}
                      >
                        <div>
                          <div
                            onClick={() => setQuickViewProduct(prod)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setQuickViewProduct(prod);
                              }
                            }}
                            aria-label={`عرض تفاصيل ${prod.title}`}
                            className="group relative h-40 bg-white border-b border-[#E2DFD7] overflow-hidden cursor-pointer p-1.5 flex items-center justify-center"
                          >
                            <img
                              src={
                                sanitizeSafeMediaUrl(prod.image, '') ||
                                resolveCategoryLiveImage(
                                  modalMainCategory,
                                  stores,
                                  products,
                                  categories
                                )
                              }
                              alt={prod.title}
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                const target = e.currentTarget;
                                if (!target.dataset.fbApplied) {
                                  target.dataset.fbApplied = '1';
                                  target.src = DEFAULT_CATEGORY_FALLBACK_IMAGE;
                                }
                              }}
                              className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                            />
                            {activeOffer && (
                              <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold">
                                عرض خاص
                              </span>
                            )}
                            {prod.variants && prod.variants.length > 0 && (
                              <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/95 text-[#0E7C5B] text-[10px] font-extrabold shadow-xs">
                                <Layers className="w-3 h-3" />
                                <span>{formatVariantCountLabel(prod.variants)}</span>
                              </span>
                            )}
                            <div className="absolute bottom-2 left-2 flex items-center gap-1">
                              {onToggleFollowProduct && currentUser && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleBellFollowProduct(prod);
                                  }}
                                  aria-label={
                                    followedProductSet.has(prod.id)
                                      ? `إيقاف تنبيهات ${prod.title}`
                                      : `متابعة تنبيهات ${prod.title}`
                                  }
                                  title={
                                    followedProductSet.has(prod.id)
                                      ? 'تتابع تنبيهات السلعة'
                                      : 'تنبيهات السلعة'
                                  }
                                  className={`p-1.5 rounded-lg shadow-xs backdrop-blur-xs transition-colors cursor-pointer ${
                                    followedProductSet.has(prod.id)
                                      ? 'bg-[#0E7C5B] text-white'
                                      : 'bg-white/90 text-[#121619] hover:text-[#0E7C5B] hover:bg-white'
                                  }`}
                                >
                                  <Bell
                                    className={`w-3.5 h-3.5 ${
                                      followedProductSet.has(prod.id) ? 'fill-white' : ''
                                    }`}
                                  />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setQuickViewProduct(prod);
                                }}
                                aria-label={`عرض سريع لـ ${prod.title}`}
                                title="عرض التفاصيل والأحجام"
                                className="p-1.5 rounded-lg bg-white/90 text-[#121619] hover:text-[#0E7C5B] shadow-xs hover:bg-white backdrop-blur-xs transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {inCartQty > 0 && (
                              <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0E7C5B] text-white text-[10px] font-bold font-mono-num">
                                <Check className="w-3 h-3" />
                                <span>في السلة ({inCartQty})</span>
                              </span>
                            )}
                          </div>

                          <div className="p-3.5 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-[11px] text-[#4B5563]">
                              <span className="font-semibold text-[#0E7C5B] truncate">
                                {parentStore?.name || 'متجر معتمد'}
                              </span>
                              <span
                                className={`shrink-0 font-semibold ${
                                  storeOpen ? 'text-[#0E7C5B]' : 'text-red-700'
                                }`}
                              >
                                {storeOpen ? 'مفتوح' : 'مغلق'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setQuickViewProduct(prod)}
                              className="text-right w-full text-sm font-bold text-[#121619] hover:text-[#0E7C5B] line-clamp-1 cursor-pointer"
                            >
                              {prod.title}
                            </button>
                            <div className="text-[11px] text-[#6B7280]">
                              {prodLabels.subName || prodLabels.mainName} ·{' '}
                              {prod.variants && prod.variants.length > 0
                                ? formatVariantCountLabel(prod.variants)
                                : prod.unitLabel || 'قطعة'}
                            </div>
                            {prod.variants && prod.variants.length > 0 && (() => {
                              const modalChips = getCardVariantChips(prod.variants, prod.inStock, 3);
                              return modalChips.chips.length > 0 ? (
                                <div className="flex items-center gap-1 overflow-hidden">
                                  {modalChips.chips.map((chip) => (
                                    <button
                                      key={chip.id}
                                      type="button"
                                      onClick={() => openQuickView(prod, chip.id)}
                                      className="px-1.5 py-0.5 rounded-md border border-[#D8D2C6] bg-[#F7F6F2] hover:border-[#0E7C5B] hover:text-[#0A5C43] text-[10px] font-bold text-[#2F3740] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                                    >
                                      {chip.label}
                                    </button>
                                  ))}
                                  {modalChips.extraCount > 0 && (
                                    <span className="text-[10px] font-bold text-[#4A535E] whitespace-nowrap shrink-0 tabular-nums">
                                      +{modalChips.extraCount}
                                    </span>
                                  )}
                                </div>
                              ) : null;
                            })()}
                            <p className="text-xs text-[#4B5563] line-clamp-2 leading-relaxed">
                              {prod.description}
                            </p>
                          </div>
                        </div>

                        <div className="px-3.5 py-3 border-t border-[#E2DFD7] flex items-center justify-between gap-2 bg-[#FAF9F6]">
                          <div className="font-mono-num leading-tight">
                            <div className="text-sm font-extrabold text-[#0A5C43]">
                              {(() => {
                                if (!activeOffer && prod.variants && prod.variants.length > 0) {
                                  const pr = getProductDisplayPriceRange(prod);
                                  return pr.hasRange ? `من ${fmtPrice(pr.min)}` : fmtPrice(pr.min);
                                }
                                return fmtPrice(effectivePrice);
                              })()}
                            </div>
                            {!activeOffer && prod.variants && prod.variants.length > 0 && (() => {
                              const pr = getProductDisplayPriceRange(prod);
                              return pr.hasRange ? (
                                <div className="text-[10px] font-semibold text-[#4A535E] mt-0.5">
                                  حتى {fmtPrice(pr.max)}
                                </div>
                              ) : null;
                            })()}
                            {activeOffer && (
                              <div className="text-[11px] text-[#6B7280] line-through">
                                {fmtPrice(prod.price)}
                              </div>
                            )}
                          </div>

                          {!prod.inStock || !storeOpen ? (
                            <span className="px-2.5 py-1.5 rounded-lg bg-[#E5E7EB] text-[#4B5563] text-[11px] font-semibold">
                              {!prod.inStock ? 'نفذت الكمية' : 'المتجر مغلق'}
                            </span>
                          ) : prod.variants && prod.variants.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => openQuickView(prod)}
                              aria-label={`اختر الحجم لـ ${prod.title}`}
                              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold text-white cursor-pointer"
                              style={{ backgroundColor: marketPalette.ctaBg }}
                            >
                              <span>{inCartQty > 0 ? `الأحجام (${inCartQty})` : 'اختر الحجم'}</span>
                            </button>
                          ) : inCartQty > 0 ? (
                            <div className="inline-flex items-center gap-1.5 bg-white border border-[#0E7C5B] rounded-lg p-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updateCartQty(prod.id, -1, activeOffer?.id)
                                }
                                aria-label={`إنقاص كمية ${prod.title}`}
                                className="w-7 h-7 flex items-center justify-center rounded-md bg-[#F7F6F2] text-[#121619] hover:bg-[#E2DFD7] cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="min-w-[24px] text-center text-xs font-bold font-mono-num text-[#121619]">
                                {inCartQty}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleModalQuickAdd(prod, activeOffer)}
                                aria-label={`زيادة كمية ${prod.title}`}
                                className="w-7 h-7 flex items-center justify-center rounded-md bg-[#0E7C5B] text-white hover:bg-[#0B6449] cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleModalQuickAdd(prod, activeOffer)}
                              aria-label={`إضافة ${prod.title} للسلة`}
                              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold text-white cursor-pointer"
                              style={{ backgroundColor: marketPalette.ctaBg }}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>أضف للسلة</span>
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
            </div>

            {/* Modal Sticky Multi-Add Cart Summary Footer */}
            <div className="px-4 sm:px-6 py-3.5 border-t border-[#E2DFD7] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                <ShoppingBag className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                {totalItemsInCart > 0 ? (
                  <>
                    <span className="font-bold text-[#121619] font-mono-num">
                      {totalItemsInCart} صنف في السلة
                    </span>
                    <span className="text-[#6B7280]">·</span>
                    <span className="font-bold text-[#0E7C5B] font-mono-num">
                      {fmtPrice(rawCartSubtotal)}
                    </span>
                    {cartStores.length > 0 && (
                      <span className="text-xs text-[#4B5563]">
                        ({cartStores.length === 1 ? cartStores[0].name : `${cartStores.length} متاجر`} · {multiStoreCalculation.distinctGovernorates.length === 1 ? multiStoreCalculation.distinctGovernorates[0] : `${multiStoreCalculation.distinctGovernorates.length} محافظات`})
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-[#4B5563]">
                    اضغط «أضف للسلة» على عدة أصناف لإضافتها متتالية قبل إتمام الطلب
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setCategoryModalMainId(null)}
                  className="px-3.5 py-2.5 min-h-[42px] text-xs font-semibold border border-[#D1CEC5] bg-[#F7F6F2] text-[#121619] rounded-xl cursor-pointer"
                >
                  متابعة التصفح
                </button>
                <button
                  type="button"
                  disabled={totalItemsInCart === 0}
                  onClick={() => {
                    setCategoryModalMainId(null);
                    setCartOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-bold text-white rounded-xl disabled:opacity-45 cursor-pointer"
                  style={{ backgroundColor: marketPalette.ctaBg }}
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span className="font-mono-num">
                    فتح السلة وإتمام الطلب ({totalItemsInCart})
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Advanced Product Details Modal */}
      {quickViewProduct && (
        <ProductDetailModal
          product={quickViewProduct}
          allProducts={products}
          onSwitchProduct={(nextProd) => setQuickViewProduct(nextProd)}
          store={storeById.get(quickViewProduct.storeId)}
          offer={quickViewOffer}
          categories={categories}
          formatPrice={fmtPrice}
          selectedVariantId={quickViewSelectedVariant?.id}
          onSelectVariantId={setQuickViewVariantId}
          cartQty={quickViewCartQty}
          storeClosed={Boolean(
            quickViewProduct.storeId &&
              storeById.get(quickViewProduct.storeId) &&
              !storeById.get(quickViewProduct.storeId)?.isOpen
          )}
          ctaColor={marketPalette.ctaBg}
          onIncrementCart={(variant) =>
            addToCart(quickViewProduct, quickViewOffer ?? undefined, {
              openDrawer: false,
              variant: variant || quickViewSelectedVariant,
            })
          }
          onDecrementCart={(variant) => {
            if (quickViewCartQty > 0) {
              updateCartQty(
                quickViewProduct.id,
                -1,
                quickViewOffer?.id,
                (variant || quickViewSelectedVariant)?.id
              );
            }
          }}
          onCheckoutWithProduct={(variant) => {
            if (quickViewCartQty === 0) {
              addToCart(quickViewProduct, quickViewOffer ?? undefined, {
                variant: variant || quickViewSelectedVariant,
              });
            }
            setQuickViewProduct(null);
            setCartOpen(true);
          }}
          isFollowed={followedProductSet.has(quickViewProduct.id)}
          onToggleFollow={
            onToggleFollowProduct && currentUser
              ? () => void handleBellFollowProduct(quickViewProduct)
              : undefined
          }
          reviewStats={computeReviewStats(reviews, {
            targetType: 'product',
            targetId: quickViewProduct.id,
          })}
          onOpenReview={() => {
            const target = quickViewProduct;
            setQuickViewProduct(null);
            openQuickReviewModal('product', target.id, target.storeId, target.title);
          }}
          onOpenStore={(storeId) => {
            setQuickViewProduct(null);
            openDedicatedStore(storeId);
          }}
          onOpen3D={
            hasReal3DModel(quickViewProduct)
              ? () => {
                  setThreeDModalVariantId(quickViewSelectedVariant?.id || '');
                  setThreeDModalProduct(quickViewProduct);
                }
              : undefined
          }
          onReport={
            onReportContent
              ? () => {
                  if (!currentUser) {
                    setQuickViewProduct(null);
                    _onOpenAuth();
                    return;
                  }
                  const target = quickViewProduct;
                  setQuickViewProduct(null);
                  setReportingProduct(target);
                }
              : undefined
          }
          onClose={() => setQuickViewProduct(null)}
        />
      )}

      {/* Hidden Options Drawer */}
      {optionsDrawerOpen && (
        <Suspense fallback={null}>
          <LazyStorefrontHiddenOptionsDrawer
            isOpen={optionsDrawerOpen}
            onClose={() => setOptionsDrawerOpen(false)}
            governorates={governorates}
            selectedGov={selectedGov}
            onChangeGov={setSelectedGov}
            districtsForFilter={districtsForFilter}
            selectedDistrict={selectedDistrict}
            onChangeDistrict={setSelectedDistrict}
            vendorFilter={vendorFilter}
            onChangeVendorFilter={setVendorFilter}
            activeMainCategories={activeMainCategories}
            selectedMainCategoryId={selectedMainCategoryId}
            onSelectMainCategory={handleSelectMainCategory}
            activeSubCategories={activeSubCategories}
            selectedSubCategoryId={selectedSubCategoryId}
            onSelectSubCategory={handleSelectSubCategory}
            sortMode={sortMode}
            onChangeSortMode={setSortMode}
            onlyOpenNow={onlyOpenNow}
            onToggleOpenNow={() => setOnlyOpenNow((v) => !v)}
            onlyFavorites={onlyFavorites}
            onToggleFavorites={() => setOnlyFavorites((v) => !v)}
            activeStoreFilterCount={activeStoreFilterCount}
            onResetFilters={handleResetStorefrontFilters}
            currentUser={currentUser}
            fmtPrice={fmtPrice}
            myCustomerOrders={myCustomerOrders}
            craftQuotesCount={craftQuotes.length}
            onInspectOrder={onInspectOrder}
            onExportOrdersPdf={() => {
              if (currentUser) {
                setExportSpec(
                  buildCustomerOrdersSummaryPdfSpec(currentUser, allCustomerOrders)
                );
              }
            }}
            onExportWalletPdf={() => {
              if (currentUser) {
                setExportSpec(
                  buildWalletStatementPdfSpec(currentUser, myCustomerTransactions)
                );
              }
            }}
            onOpenCraftQuotes={() => setCraftQuotesDrawerOpen(true)}
            onOpenAuth={_onOpenAuth}
            ctaBg={marketPalette.ctaBg}
          />
        </Suspense>
      )}

      {/* Quick Reviews Modal */}
      {quickReviewTarget && (
        <Suspense fallback={null}>
          <LazyQuickReviewsModal
            target={quickReviewTarget}
            reviews={reviews}
            currentUser={currentUser}
            rating={quickReviewRating}
            comment={quickReviewComment}
            busy={quickReviewBusy}
            error={quickReviewErr}
            success={quickReviewSuccess}
            onChangeRating={setQuickReviewRating}
            onChangeComment={setQuickReviewComment}
            onSubmit={handleQuickReviewSubmit}
            onOpenAuth={() => {
              setQuickReviewTarget(null);
              _onOpenAuth();
            }}
            onClose={() => setQuickReviewTarget(null)}
          />
        </Suspense>
      )}

      {/* Community Content Report Modal */}
      {reportingProduct && onReportContent && (
        <Suspense fallback={null}>
          <LazyReportContentModal
            isOpen={true}
            targetType="product"
            targetId={reportingProduct.id}
            targetTitle={reportingProduct.title}
            onClose={() => setReportingProduct(null)}
            onSubmitReport={onReportContent}
          />
        </Suspense>
      )}
      {threeDModalProduct && (
        <Suspense fallback={null}>
          <LazyThreeDProductModelViewer
            productTitle={threeDModalProduct.title}
            productPrice={threeDModalProduct.price}
            category={threeDModalProduct.category}
            model3dUrl={threeDModalProduct.model3dUrl}
            productImage={threeDModalProduct.image}
            storeName={storeById.get(threeDModalProduct.storeId)?.name}
            variants={threeDModalProduct.variants}
            initialVariantId={threeDModalVariantId}
            isService={threeDModalProduct.isService}
            inStock={threeDModalProduct.inStock}
            formatPrice={fmtPrice}
            onClose={() => {
              setThreeDModalProduct(null);
              setThreeDModalVariantId('');
            }}
            onAddToCart={(variant) => addToCart(threeDModalProduct, undefined, { variant })}
          />
        </Suspense>
      )}

      <ExclusiveOffersModal
        open={offersModalOpen}
        onClose={() => setOffersModalOpen(false)}
        offers={marketOffers}
        formatPrice={fmtPrice}
        flashOfferBanner={siteContent.flashOfferBanner}
        onSelectOfferProduct={(offer) => {
          const found = productById.get(offer.productId);
          if (found) {
            setQuickViewProduct(found);
          } else if (offer.storeId) {
            openDedicatedStore(offer.storeId);
          }
        }}
        onSelectOfferStore={(sid) => openDedicatedStore(sid)}
        onCopyCouponNotice={(code) => {
          setPromoCode(code);
          notifySystem(`تم نسخ وتطبيق كود الخصم: ${code}`, 'success');
        }}
      />

      {/* Floating Cart Button configured from Admin Control Panel */}
      {floatingCartPlacement.visible && (
        <div
          data-float-side={floatingCartPlacement.side}
          style={
            {
              '--kanz-float-bottom-mobile': `${floatingCartPlacement.mobileBottomPx}px`,
              '--kanz-float-bottom-desktop': `${floatingCartPlacement.desktopBottomPx}px`,
            } as React.CSSProperties
          }
          className={`kanz-floating-cart-anchor kanz-float-positioned fixed ${
            floatingCartPlacement.side === 'right'
              ? 'right-3 sm:right-5'
              : 'left-3 sm:left-5'
          } z-[45] ${floatingCartPlacement.visibilityClass} items-center`}
        >
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label={`${floatingCartConfig.label} العائمة`}
            data-testid="floating-cart-btn"
            className={`group relative inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 h-10 sm:h-11 ${
              isCustomFloatingButtonColor(floatingCartConfig.bgColor)
                ? 'hover:brightness-110 border-white/25'
                : 'bg-gradient-to-l from-[#0E7C5B] to-[#044732] hover:from-[#0B6449] hover:to-[#033726] text-white border-emerald-300/35'
            } rounded-full shadow-lg shadow-[#0E7C5B]/25 border text-xs font-bold transition-all hover:scale-[1.03] active:scale-[0.98] cursor-pointer backdrop-blur-md`}
            style={
              isCustomFloatingButtonColor(floatingCartConfig.bgColor)
                ? {
                    backgroundColor: floatingCartConfig.bgColor,
                    color: floatingCartConfig.textColor || '#FFFFFF',
                  }
                : marketPalette.ctaBg && marketPalette.ctaBg.toUpperCase() !== '#0E7C5B'
                  ? {
                      background: marketPalette.ctaBg,
                      color: marketPalette.ctaText || '#FFFFFF',
                    }
                  : undefined
            }
          >
            <ShoppingBag className="w-4 h-4 shrink-0 text-amber-300" />
            <span className="font-bold whitespace-nowrap">{floatingCartConfig.label}</span>
            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-[#121619] text-[10px] font-black font-mono-num tabular-nums flex items-center justify-center shadow-xs">
              {totalItemsInCart}
            </span>
          </button>
        </div>
      )}

      {nearbyMapOpen && (
        <Suspense fallback={null}>
          <LazyNearbyDiscoveryMapModal
            isOpen={nearbyMapOpen}
            onClose={() => setNearbyMapOpen(false)}
            apiKey={mapsApiKey}
            defaultFilter="all"
            defaultGovernorate={selectedGov !== 'all' ? selectedGov : currentUser?.governorate || 'أمانة العاصمة'}
        initialUserLocation={userGeoPoint}
        onUserLocationChange={(pt) => {
          setUserGeoPoint(pt);
          const matched = resolveNearestGovernorate(pt, governorates);
          if (matched.insideYemen) {
            setSelectedGov(matched.governorate);
            setSelectedDistrict('all');
          }
        }}
        items={[
          ...stores.map((s): NearbyPlaceItem => ({
            id: `store:${s.id}`,
            type: s.vendorType === 'craftsman' ? 'craftsman' : 'store',
            name: formatStoreName(s.name),
            subtitle:
              s.vendorType === 'craftsman'
                ? s.craftSpecialty || formatCategoryLabel(s.category)
                : formatCategoryLabel(s.category),
            governorate: s.governorate,
            district: s.district,
            address: s.locationLabel || s.address,
            workingHours: s.workingHours,
            lat: s.lat,
            lng: s.lng,
            verified: s.verified,
            rating: s.rating,
            actionLabel: s.vendorType === 'craftsman' ? 'عرض الملف' : 'دخول المتجر',
          })),
          ...nearbyHealthcare.map((fac): NearbyPlaceItem => ({
            id: `hc:${fac.id}`,
            type: fac.facilityType === 'pharmacy' ? 'pharmacy' : 'healthcare',
            name: fac.name,
            subtitle: fac.specialties[0] || 'منشأة طبية',
            governorate: fac.governorate,
            district: fac.district,
            address: fac.locationLabel || fac.address,
            workingHours: fac.workingHours,
            phone: fac.phone,
            lat: fac.lat,
            lng: fac.lng,
            verified: fac.verified,
            emergency24h: fac.emergency24h,
            rating: fac.rating,
            actionLabel: 'فتح القسم الطبي',
          })),
        ]}
        onSelectItem={(item) => {
          if (item.id.startsWith('store:')) {
            openDedicatedStore(item.id.slice('store:'.length));
          } else if (item.id.startsWith('hc:')) {
            onNavigateSection?.('healthcare');
          }
        }}
          />
        </Suspense>
      )}
    </div>
  );
};
