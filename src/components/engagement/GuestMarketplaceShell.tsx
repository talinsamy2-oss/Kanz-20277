import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  BadgeCheck,
  Bell,
  Briefcase,
  Building2,
  ChevronLeft,
  ChevronRight,
  Columns3,
  HelpCircle,
  LayoutGrid,
  LocateFixed,
  LogIn,
  MapPin,
  Mic,
  Percent,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Stethoscope,
  Store,
  Tag,
  X,
} from 'lucide-react';
import type {
  BusinessOffer,
  CommissionConfig,
  HarajListing,
  PlatformCategory,
  PlatformUser,
  ProductItem,
  RealEstateAd,
  StoreVendor,
  YemenGovernorate,
} from '../../types/platform';
import type { PendingGuestAction, ProtectedActionKind } from '../../utils/engagementEngine';
import { trackEngagementEvent, type FlashDealItem } from '../../utils/engagementClient';
import { mergeMarketFlashDeals } from '../../utils/offersShowcaseEngine';
import { syncRuntimeSpeechLexicon } from '../../lib/ai/sovereignSpeechLexicon';
import {
  DEFAULT_CATEGORY_FALLBACK_IMAGE,
  getMainCategories,
  getSubCategories,
  matchesCategorySelection,
  resolveCategoryLiveImage,
} from '../../utils/categoryEngine';
import {
  getActiveHeroSlides,
  getActivePromoVideos,
  mergeSiteContent,
  sanitizeSafeMediaUrl,
} from '../../utils/siteContentEngine';
import {
  resolveAppShellMode,
  resolvePlatformCardStyle,
  resolvePlatformSurfaceTheme,
} from '../../utils/storefrontLayoutEngine';
import {
  isCustomFloatingButtonColor,
  resolveFloatingButtonPlacement,
  sanitizeFloatingButtonsSettings,
} from '../../utils/floatingButtonsConfig';
import {
  isSectionVisible,
  resolveComprehensiveThemePreset,
  sanitizeCardElements,
  sanitizeGridColumns,
  sanitizeStorefrontSectionOrder,
  sanitizeUiDensity,
} from '../../utils/uiLayoutControlEngine';
import { GlobalAnnouncementBar, InterfacePromoBanners } from '../SiteChromeBanners';
import { BentoEngagementHub } from './BentoEngagementHub';
import { GuestAuthSheet } from './GuestAuthModal';
import { AppManualUpdateControl, AppUpdateButton } from '../PWAInstallButton';
import { getCartDraftItemCount } from '../../utils/kanzLiveProactiveEngine';
import type { NearbyPlaceItem } from '../maps/NearbyDiscoveryMapModal';
import { ProductDetailModal } from '../storefront/ProductDetailModal';
import { ExclusiveOffersModal } from '../storefront/ExclusiveOffersModal';
import {
  KanzGoldEmblem,
  LUXURY_HERO_BANNER_IMG,
  LuxuryHeroCarousel,
  StorefrontTrustStrip,
  type LuxuryHeroSlide,
} from '../storefront/KanzLuxuryChrome';
import {
  FlashOfferCountdownStrip,
  PromoVideosStrip,
} from '../storefront/PromoVideosStrip';
import {
  formatVariantCountLabel,
  getCardVariantChips,
  getProductDisplayPriceRange,
} from '../../utils/productVariants';
import { hasReal3DModel } from '../../utils/product3dShowcase';
import { LiveCharacterProvider } from '../../contexts/LiveCharacterContext';
import { FloatingVoiceCharacter } from '../common/FloatingVoiceCharacter';

const LazyGuestHealthcareView = lazy(() =>
  import('../HealthcareView').then((m) => ({ default: m.HealthcareView }))
);
const LazyGuestJobsView = lazy(() =>
  import('../JobsView').then((m) => ({ default: m.JobsView }))
);
const LazyGuestNearbyMapModal = lazy(() =>
  import('../maps/NearbyDiscoveryMapModal').then((m) => ({ default: m.NearbyDiscoveryMapModal }))
);
const LazyGuestRoleGuideDrawer = lazy(() =>
  import('../guide/RoleGuideDrawer').then((m) => ({ default: m.RoleGuideDrawer }))
);
const LazyThreeDProductModelViewer = lazy(() =>
  import('../ThreeDProductModelViewer').then((m) => ({ default: m.ThreeDProductModelViewer }))
);
import { ContextualGuideStrip } from '../guide/ContextualGuideStrip';
import {
  buildDismissedTipsStorageKey,
  type GuideTabId,
} from '../../utils/roleGuideEngine';
import type { PlatformSectionId } from '../../types/platform';
import type { HealthcareFacility } from '../../utils/communityHubEngine';
import {
  buildGoogleMapsDirectionsUrl,
  doesGovernorateMatch,
  getGovernorateCenter,
  requestBrowserGeoPosition,
  resolveNearestGovernorate,
  sortItemsByNearestLocation,
  type GeoPoint,
} from '../../utils/geoLocationEngine';
import { notifySystem } from '../../utils/systemNotifications';
import {
  formatCategoryLabel,
  formatStoreName,
  PORTAL_LABELS,
} from '../../utils/arabicTextHelper';
import {
  getPreferredGridColumns,
  LOCAL_SNAPSHOT_KEYS,
  readLocalSnapshot,
  setPreferredGridColumns,
  writeLocalSnapshot,
} from '../../services/localAppStorage';
import { GuestHarajSection } from '../haraj/GuestHarajSection';
import { GuestRealEstateSection } from '../realEstate/GuestRealEstateSection';

interface PublicCatalogPayload {
  categories?: PlatformCategory[];
  stores?: StoreVendor[];
  products?: ProductItem[];
  publishedOffers?: BusinessOffer[];
  harajListings?: HarajListing[];
  realEstateAds?: RealEstateAd[];
  governorates?: YemenGovernorate[];
  config?: CommissionConfig;
}

interface GuestMarketplaceShellProps {
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  mapsApiKey?: string;
  onAuthSuccess: (user: PlatformUser, updatedConfig?: CommissionConfig, token?: string) => void;
  AuthGatewayComponent: React.ComponentType<{
    governorates: YemenGovernorate[];
    config: CommissionConfig;
    embedded?: boolean;
    mapsApiKey?: string;
    onLoginSuccess: (user: PlatformUser, updatedConfig?: CommissionConfig, token?: string) => void;
    onRegisterSuccess: (user: PlatformUser, token?: string) => void;
  }>;
}

const FALLBACK_IMG = '/src/assets/images/store_mocha_coffee_1794956799801.jpg';
const HERO_ALL_CATEGORIES_IMG = '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';

const formatYer = (value: number) => `${Math.round(Number(value || 0)).toLocaleString('en-US')} ر.ي`;

export const GuestMarketplaceShell: React.FC<GuestMarketplaceShellProps> = ({
  governorates,
  config,
  mapsApiKey = '',
  onAuthSuccess,
  AuthGatewayComponent,
}) => {
  const [catalog, setCatalog] = useState<PublicCatalogPayload>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<'storefront' | 'haraj' | 'real_estate' | 'healthcare' | 'jobs'>(() => {
    if (typeof window === 'undefined') return 'storefront';
    const q = new URLSearchParams(window.location.search).get('section');
    if (q === 'haraj' || q === 'real_estate' || q === 'healthcare' || q === 'jobs') {
      return q;
    }
    return 'storefront';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGov, setSelectedGov] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('default');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedSubCategoryId, setSelectedSubCategoryId] = useState<string>('all');
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [gridColumns, setGridColumns] = useState<2 | 3 | 4>(() => getPreferredGridColumns(4));
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [selectedProductVariantId, setSelectedProductVariantId] = useState<string>('');
  const [threeDProduct, setThreeDProduct] = useState<ProductItem | null>(null);
  const openGuestProductModal = (product: ProductItem, variantId = '') => {
    setSelectedProductVariantId(variantId);
    setSelectedProduct(product);
  };
  const [authSheetOpen, setAuthSheetOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingGuestAction | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [nearbyMapOpen, setNearbyMapOpen] = useState(false);
  const [nearbyFacilities, setNearbyFacilities] = useState<HealthcareFacility[]>([]);
  const [userGeoPoint, setUserGeoPoint] = useState<GeoPoint | null>(null);
  const [nearbyBusy, setNearbyBusy] = useState(false);
  const [roleGuideOpen, setRoleGuideOpen] = useState(false);
  const [roleGuideTab, setRoleGuideTab] = useState<GuideTabId>('current');
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [flashDeals, setFlashDeals] = useState<FlashDealItem[]>([]);
  const [offersModalOpen, setOffersModalOpen] = useState(false);
  const [hubTabRequest, setHubTabRequest] = useState<
    { tab: 'recommended' | 'following' | 'deals' | 'recent'; seq: number } | undefined
  >(undefined);
  const navigateToSection = (next: 'storefront' | 'haraj' | 'real_estate' | 'healthcare' | 'jobs') => {
    setSection(next);
    setSortBy((prev) => (prev === 'nearest' ? 'nearest' : 'default'));
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };
  const [dismissedGuideSections, setDismissedGuideSections] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(buildDismissedTipsStorageKey());
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const openGuestGuide = (tab: GuideTabId = 'current') => {
    setRoleGuideTab(tab);
    setRoleGuideOpen(true);
  };

  const dismissCurrentGuideStrip = () => {
    setDismissedGuideSections((prev) => {
      if (prev.includes(section)) return prev;
      const next = [...prev, section];
      try {
        window.localStorage.setItem(buildDismissedTipsStorageKey(), JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const restoreGuestGuideStrips = () => {
    setDismissedGuideSections([]);
    try {
      window.localStorage.removeItem(buildDismissedTipsStorageKey());
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      setRoleGuideTab('current');
      setRoleGuideOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleOpenNearbyMap = () => {
    setNearbyMapOpen(true);
    if (nearbyFacilities.length === 0) {
      fetch('/api/healthcare/facilities')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.ok && Array.isArray(data.facilities)) {
            setNearbyFacilities(data.facilities);
          }
        })
        .catch(() => {});
    }
  };

  const handleLocateNearbyRegion = async () => {
    setNearbyBusy(true);
    const res = await requestBrowserGeoPosition({ timeoutMs: 10000 });
    setNearbyBusy(false);
    if (!res.ok) {
      notifySystem(res.message, 'info');
      return;
    }
    setUserGeoPoint(res.coords);
    const resolved = resolveNearestGovernorate(res.coords, resolvedActiveGovs);
    setSelectedGov(resolved.governorate);
    setSortBy('nearest');
    notifySystem(
      resolved.insideYemen
        ? `تم تحديد منطقتك الفعلية: ${resolved.governorate} وفرز الأقرب`
        : `موقعك خارج اليمن — تم تحديد أقرب محافظة: ${resolved.governorate}`,
      'success'
    );
  };

  const handleSetGridColumns = (cols: 2 | 3 | 4) => {
    setGridColumns(cols);
    if (cols === 3 || cols === 4) {
      setPreferredGridColumns(cols);
    }
  };

  const fetchCatalog = async (hasCachedSnapshot = false) => {
    if (!hasCachedSnapshot) {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await fetch('/api/public/catalog?sections=all');
      if (!res.ok) throw new Error('تعذر تحميل الكتالوج العام');
      const data = (await res.json()) as PublicCatalogPayload;
      if (Array.isArray(data.config?.sovereignSpeechLexicon)) {
        syncRuntimeSpeechLexicon(data.config.sovereignSpeechLexicon);
      }
      setCatalog(data);
      void writeLocalSnapshot(LOCAL_SNAPSHOT_KEYS.publicCatalog, data, 15 * 60 * 1000);
    } catch {
      if (!hasCachedSnapshot) {
        setError('تعذر الاتصال بالسوق حالياً. تحقق من الاتصال وأعد المحاولة.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const cached = await readLocalSnapshot<PublicCatalogPayload>(LOCAL_SNAPSHOT_KEYS.publicCatalog);
      if (active && cached?.data) {
        setCatalog(cached.data);
        setLoading(false);
        void fetchCatalog(true);
      } else {
        void fetchCatalog(false);
      }
    })();
    trackEngagementEvent('guest_visit', { categoryId: 'entry' });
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

  const categories = useMemo(
    () => getMainCategories(catalog.categories || []),
    [catalog.categories]
  );

  const activeSubCategories = useMemo(
    () => getSubCategories(catalog.categories || [], selectedCategoryId, { activeOnly: true }),
    [catalog.categories, selectedCategoryId]
  );

  const selectedCategoryObj = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) || null,
    [categories, selectedCategoryId]
  );

  useEffect(() => {
    if (
      selectedSubCategoryId !== 'all' &&
      !activeSubCategories.some((sc) => sc.id === selectedSubCategoryId)
    ) {
      setSelectedSubCategoryId('all');
    }
  }, [activeSubCategories, selectedSubCategoryId]);

  const hasActiveGuestFilter =
    selectedCategoryId !== 'all' ||
    selectedSubCategoryId !== 'all' ||
    selectedStoreId !== null ||
    selectedGov !== 'all' ||
    Boolean(searchQuery.trim());

  // Preserve the user's top auto-scrolling categories carousel behavior without clipping or fighting active filters
  useEffect(() => {
    if (section !== 'storefront' || carouselPaused || hasActiveGuestFilter || categories.length === 0) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    let intervalId: number | undefined;
    const startDelay = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        const el = carouselRef.current;
        if (!el) return;
        if (Math.abs(el.scrollLeft) >= el.scrollWidth - el.clientWidth - 20) {
          el.scrollTo({ left: 0, behavior: 'smooth' });
        } else {
          el.scrollBy({ left: -240, behavior: 'smooth' });
        }
      }, 4500);
    }, 9000);
    return () => {
      window.clearTimeout(startDelay);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [section, carouselPaused, hasActiveGuestFilter, categories.length]);

  const stores = catalog.stores || [];
  const products = catalog.products || [];
  const harajListings = catalog.harajListings || [];
  const realEstateAds = catalog.realEstateAds || [];
  const resolvedGovernorates = catalog.governorates?.length ? catalog.governorates : governorates;
  const resolvedConfig = catalog.config || config;
  const marketOffers = useMemo(
    () =>
      mergeMarketFlashDeals({
        flashDeals,
        publishedOffers: catalog.publishedOffers || [],
        products,
        stores,
      }),
    [flashDeals, catalog.publishedOffers, products, stores]
  );
  const resolvedSiteContent = useMemo(
    () => mergeSiteContent(resolvedConfig.siteContent),
    [resolvedConfig.siteContent]
  );
  const floatingButtons = useMemo(
    () => sanitizeFloatingButtonsSettings(resolvedSiteContent.floatingButtons),
    [resolvedSiteContent.floatingButtons]
  );
  const floatingCartConfig = floatingButtons.cart;
  const floatingCartPlacement = useMemo(
    () =>
      resolveFloatingButtonPlacement({
        button: 'cart',
        settings: floatingButtons,
        kanzLivePresent: false,
        hasMobileBottomNav: resolvedSiteContent.defaultBottomNavEnabled !== false,
      }),
    [floatingButtons, resolvedSiteContent.defaultBottomNavEnabled]
  );
  const activeComprehensiveTheme = useMemo(
    () => resolveComprehensiveThemePreset(resolvedSiteContent.activeComprehensiveTheme),
    [resolvedSiteContent.activeComprehensiveTheme]
  );
  const activeSurfaceTheme = useMemo(
    () => resolvePlatformSurfaceTheme(resolvedSiteContent.platformSurfaceTheme),
    [resolvedSiteContent.platformSurfaceTheme]
  );
  const activeCardStyle = useMemo(
    () => resolvePlatformCardStyle(resolvedSiteContent.platformCardStyle),
    [resolvedSiteContent.platformCardStyle]
  );
  const activeShellMode = useMemo(
    () => resolveAppShellMode(resolvedSiteContent.appShellMode),
    [resolvedSiteContent.appShellMode]
  );
  const uiDensity = sanitizeUiDensity(resolvedSiteContent.uiDensity, 'balanced');
  const adminGridCols = sanitizeGridColumns(resolvedSiteContent.gridColumns, 4);
  const cardElements = useMemo(
    () => sanitizeCardElements(resolvedSiteContent.cardElements),
    [resolvedSiteContent.cardElements]
  );
  const orderedStorefrontSections = useMemo(
    () => sanitizeStorefrontSectionOrder(resolvedSiteContent.storefrontSectionOrder),
    [resolvedSiteContent.storefrontSectionOrder]
  );

  useEffect(() => {
    if (resolvedSiteContent.gridColumns) {
      setGridColumns(adminGridCols);
    }
  }, [adminGridCols, resolvedSiteContent.gridColumns]);

  const resolvedActiveGovs = useMemo(() => {
    const active = resolvedGovernorates.filter((g) => g.active !== false);
    return active.length > 0 ? active : resolvedGovernorates;
  }, [resolvedGovernorates]);

  const storeById = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);

  const filteredStores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const allCats = catalog.categories || [];
    const matched = stores.filter((s) => {
      if (selectedGov !== 'all' && !doesGovernorateMatch(s.governorate, selectedGov)) {
        return false;
      }
      if (
        !matchesCategorySelection(
          s,
          allCats,
          selectedCategoryId,
          selectedSubCategoryId
        )
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.governorate || '').toLowerCase().includes(q) ||
        (s.tagline || s.description || '').toLowerCase().includes(q)
      );
    });
    if (sortBy === 'nearest') {
      const origin =
        userGeoPoint ||
        (selectedGov !== 'all' ? getGovernorateCenter(selectedGov) : null);
      if (origin) {
        return sortItemsByNearestLocation(matched, origin);
      }
    }
    return matched;
  }, [stores, catalog.categories, searchQuery, selectedGov, selectedCategoryId, selectedSubCategoryId, sortBy, userGeoPoint]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const allCats = catalog.categories || [];
    const list = products.filter((p) => {
      if (selectedStoreId && p.storeId !== selectedStoreId) {
        return false;
      }
      const parentStore = storeById.get(p.storeId);
      if (selectedGov !== 'all' && !doesGovernorateMatch(parentStore?.governorate, selectedGov)) {
        return false;
      }
      if (
        !matchesCategorySelection(
          p,
          allCats,
          selectedCategoryId,
          selectedSubCategoryId,
          parentStore
        )
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (parentStore?.name || '').toLowerCase().includes(q)
      );
    });
    if (sortBy === 'nearest') {
      const origin =
        userGeoPoint ||
        (selectedGov !== 'all' ? getGovernorateCenter(selectedGov) : null);
      if (origin) {
        const ranked = sortItemsByNearestLocation(
          list.map((p) => {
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
    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => (a.price || 0) - (b.price || 0));
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => (b.price || 0) - (a.price || 0));
    }
    if (sortBy === 'rating') {
      return [...list].sort(
        (a, b) =>
          (storeById.get(b.storeId)?.rating || 0) - (storeById.get(a.storeId)?.rating || 0)
      );
    }
    return list;
  }, [products, catalog.categories, searchQuery, selectedGov, sortBy, selectedCategoryId, selectedSubCategoryId, selectedStoreId, storeById, userGeoPoint]);

  const activeFilterStore = selectedStoreId ? storeById.get(selectedStoreId) || null : null;

  const filteredHaraj = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return harajListings.filter((item) => {
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.governorate.toLowerCase().includes(q)
      );
    });
  }, [harajListings, searchQuery]);

  const filteredRealEstate = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return realEstateAds.filter((ad) => {
      if (!q) return true;
      return (
        ad.title.toLowerCase().includes(q) ||
        ad.description.toLowerCase().includes(q) ||
        ad.governorate.toLowerCase().includes(q)
      );
    });
  }, [realEstateAds, searchQuery]);

  const nearbyDiscoveryItems = useMemo<NearbyPlaceItem[]>(() => {
    const storeItems: NearbyPlaceItem[] = stores.map((s) => ({
      id: s.id,
      type: s.vendorType === 'craftsman' ? 'craftsman' : 'store',
      name: formatStoreName(s.name),
      subtitle: formatCategoryLabel(s.category),
      governorate: s.governorate,
      district: s.locationLabel || '',
      address: s.address || s.locationLabel,
      lat: s.lat,
      lng: s.lng,
      verified: s.verified,
      rating: s.rating,
      actionLabel: 'عرض المنتجات',
    }));
    const facItems: NearbyPlaceItem[] = nearbyFacilities.map((f) => ({
      id: f.id,
      type: f.facilityType === 'pharmacy' ? 'pharmacy' : 'healthcare',
      name: f.name,
      subtitle: f.facilityType === 'pharmacy' ? 'صيدلية' : 'منشأة طبية',
      governorate: f.governorate,
      district: f.district,
      address: f.address,
      workingHours: f.workingHours,
      phone: f.phone,
      lat: f.lat,
      lng: f.lng,
      verified: f.verified,
      emergency24h: f.emergency24h,
      rating: f.rating,
      actionLabel: 'فتح القسم الطبي',
    }));
    return [...storeItems, ...facItems];
  }, [stores, nearbyFacilities]);

  const openAuthPrompt = (kind?: ProtectedActionKind, labelAr?: string) => {
    if (kind) {
      setPendingAction({ kind, labelAr: labelAr || 'تسجيل الدخول للمتابعة', section });
    } else {
      setPendingAction(null);
    }
    setAuthSheetOpen(true);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    const count =
      section === 'storefront'
        ? filteredProducts.length
        : section === 'haraj'
          ? filteredHaraj.length
          : filteredRealEstate.length;
    trackEngagementEvent('search_submit', { searchQuery: q, resultCount: count, categoryId: section });
  };

  const activePromoVideos = useMemo(
    () => getActivePromoVideos(resolvedSiteContent),
    [resolvedSiteContent]
  );

  const heroSlides = useMemo<LuxuryHeroSlide[]>(() => {
    const scrollToCatalog = () => {
      document.getElementById('guest-products-section')?.scrollIntoView({ behavior: 'smooth' });
    };
    const scrollToOffers = () => {
      setHubTabRequest({ tab: 'deals', seq: Date.now() });
      setOffersModalOpen(true);
    };
    const configured = getActiveHeroSlides(resolvedSiteContent);
    if (configured.length === 0) return [];
    return configured.map((slide, idx) => ({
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
          setSelectedCategoryId('all');
          setSelectedSubCategoryId('all');
          setSelectedStoreId(null);
          setSearchQuery(slide.searchQuery);
          scrollToCatalog();
          return;
        }
        if (slide.id === 'slide-offers') {
          scrollToOffers();
          return;
        }
        if (slide.targetSection === 'haraj' || slide.targetSection === 'real_estate') {
          navigateToSection(slide.targetSection);
          return;
        }
        if (slide.targetSection === 'transport' || slide.targetSection === 'tracking') {
          openAuthPrompt();
          return;
        }
        scrollToCatalog();
      },
    }));
  }, [resolvedSiteContent]);

  const getProductEditorialTag = (product: ProductItem, store?: StoreVendor): { label: string; tone: 'gold' | 'emerald' } | null => {
    const hasVariants = Boolean(product.variants && product.variants.length > 0);
    if (store?.vendorType === 'craftsman' || product.category.includes('حرف') || product.title.includes('يدو')) {
      return { label: 'صنع يدوياً', tone: 'gold' };
    }
    if (hasVariants) {
      return { label: 'خيارات متعددة', tone: 'emerald' };
    }
    if (store?.verified) {
      return { label: 'حصري', tone: 'gold' };
    }
    return { label: 'جديد', tone: 'emerald' };
  };

  const gridColsClass =
    gridColumns === 2
      ? 'lg:grid-cols-2'
      : gridColumns === 3
        ? 'lg:grid-cols-3'
        : 'lg:grid-cols-4';

  const cheapestProduct = useMemo(() => {
    if (products.length === 0) return null;
    let best = products[0];
    let bestPrice = Number(best.price || Infinity);
    for (const p of products) {
      const val = Number(p.price || Infinity);
      if (val > 0 && val < bestPrice) {
        best = p;
        bestPrice = val;
      }
    }
    return Number.isFinite(bestPrice) ? { title: best.title, price: bestPrice } : null;
  }, [products]);

  const topOffer = useMemo(() => {
    if (marketOffers.length === 0) return null;
    const first = marketOffers[0];
    return {
      title: first.title || '',
      price: Number(first.dealPrice || 0),
    };
  }, [marketOffers]);

  return (
    <LiveCharacterProvider
      currentUser={null}
      activeSection={section}
      easyMode={false}
      orders={[]}
      stores={stores}
      governorates={resolvedGovernorates}
      helperCharactersConfig={resolvedConfig.aiAssistantSettings?.helperCharactersConfig}
      aiAssistantSettings={resolvedConfig.aiAssistantSettings}
      productsCount={products.length}
      offersCount={marketOffers.length}
      cartCount={getCartDraftItemCount(undefined)}
      selectedGovernorate={selectedGov}
      topOfferTitle={topOffer?.title}
      topOfferPrice={topOffer?.price}
      cheapestProductTitle={cheapestProduct?.title}
      cheapestProductPrice={cheapestProduct?.price}
      onNavigateSection={(sec) => {
        if (
          sec === 'storefront' ||
          sec === 'haraj' ||
          sec === 'real_estate' ||
          sec === 'healthcare' ||
          sec === 'jobs'
        ) {
          navigateToSection(sec);
        } else {
          openAuthPrompt();
        }
      }}
      onNavigateAdminTab={() => openAuthPrompt()}
      onInspectOrder={() => openAuthPrompt()}
      onSelectMatch={(item) => {
        if (item.kind === 'haraj') navigateToSection('haraj');
        else if (item.kind === 'real_estate') navigateToSection('real_estate');
        else if (item.kind === 'store') {
          setSelectedStoreId(item.id);
          navigateToSection('storefront');
        } else {
          const found = products.find((p) => p.id === item.id);
          if (found) openGuestProductModal(found);
        }
      }}
      onUpdateOrderStatus={async () => {
        openAuthPrompt();
      }}
      onRefreshState={async () => {
        setLoading(true);
        try {
          const res = await fetch('/api/public/catalog');
          if (res.ok) {
            const data = (await res.json()) as PublicCatalogPayload;
            if (Array.isArray(data.config?.sovereignSpeechLexicon)) {
              syncRuntimeSpeechLexicon(data.config.sovereignSpeechLexicon);
            }
            setCatalog(data);
          }
        } finally {
          setLoading(false);
        }
      }}
      onOpenAuth={() => openAuthPrompt()}
      onOpenCart={() => openAuthPrompt('checkout', 'فتح سلة المشتريات وإتمام الطلب')}
      onShowOffers={() => {
        setOffersModalOpen(true);
      }}
      onSelectGovernorate={(gov) => {
        setSelectedGov(gov);
      }}
      onSortChange={(nextSort) => {
        setSortBy(nextSort);
      }}
    >
    <div
      dir="rtl"
      data-comprehensive-theme={activeComprehensiveTheme.id}
      data-platform-theme={activeSurfaceTheme.id}
      data-card-style={activeCardStyle.id}
      data-app-shell={activeShellMode.id}
      data-density={uiDensity}
      data-display-fit={resolvedSiteContent.defaultDisplayFit || 'auto_fit'}
      className="min-h-screen kanz-theme-root pb-32 lg:pb-12 transition-colors duration-200"
      data-testid="guest-marketplace-shell"
    >
      <GlobalAnnouncementBar
        config={resolvedConfig}
        onNavigateSection={(target) => {
          if (target === 'storefront' || target === 'haraj' || target === 'real_estate') {
            navigateToSection(target);
          } else {
            openAuthPrompt();
          }
        }}
      />
      {/* Theme-Adaptive Top Header */}
      <header
        className="sticky top-0 z-40 border-b transition-colors duration-200"
        style={{
          backgroundColor: 'var(--kanz-guest-header-bg, #0B4B30)',
          borderColor: 'var(--kanz-guest-header-border, #093A25)',
          color: 'var(--kanz-guest-header-text, #FFFFFF)',
        }}
      >
        <div className="max-w-[1520px] mx-auto px-3.5 sm:px-6 h-[60px] flex items-center justify-between gap-3 lg:gap-6">
          <button
            type="button"
            onClick={() => {
              setSection('storefront');
              setSelectedCategoryId('all');
              setSelectedSubCategoryId('all');
              setSelectedStoreId(null);
              setSearchQuery('');
            }}
            className="min-h-[38px] inline-flex items-center gap-2.5 text-right whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D4AF5A] rounded-lg"
          >
            <KanzGoldEmblem className="w-7 h-7 shrink-0" />
            <span className="flex flex-col leading-none">
              <span className="text-[17px] font-extrabold tracking-tight text-[#D4AF5A]">
                {resolvedSiteContent.siteName || 'كنز اليمن'}
              </span>
              <span className="hidden sm:inline text-[9px] font-medium tracking-[0.18em] text-[#C8B894] mt-0.5">
                KANZ AL-YEMEN
              </span>
            </span>
          </button>

          <nav className="hidden lg:flex items-center gap-3.5 xl:gap-6 text-xs xl:text-sm font-semibold text-[#D6CEC0]">
            <button
              type="button"
              onClick={() => navigateToSection('storefront')}
              className={`min-h-[40px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'storefront'
                  ? 'border-[#D4AF5A] text-[#FAF6EE]'
                  : 'border-transparent hover:text-[#FAF6EE]'
              }`}
            >
              <span className="xl:hidden">{PORTAL_LABELS.storefront.short}</span>
              <span className="hidden xl:inline">{PORTAL_LABELS.storefront.full}</span>
            </button>
            <button
              type="button"
              onClick={() => navigateToSection('haraj')}
              className={`min-h-[40px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'haraj'
                  ? 'border-[#D4AF5A] text-[#FAF6EE]'
                  : 'border-transparent hover:text-[#FAF6EE]'
              }`}
            >
              {PORTAL_LABELS.haraj.full}
            </button>
            <button
              type="button"
              onClick={() => navigateToSection('real_estate')}
              className={`min-h-[40px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'real_estate'
                  ? 'border-[#D4AF5A] text-[#FAF6EE]'
                  : 'border-transparent hover:text-[#FAF6EE]'
              }`}
            >
              {PORTAL_LABELS.realEstate.full}
            </button>
            <button
              type="button"
              data-testid="guest-nav-healthcare"
              onClick={() => navigateToSection('healthcare')}
              className={`min-h-[40px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'healthcare'
                  ? 'border-[#D4AF5A] text-[#FAF6EE]'
                  : 'border-transparent hover:text-[#FAF6EE]'
              }`}
            >
              <span className="xl:hidden">الصحة والعيادات</span>
              <span className="hidden xl:inline">{PORTAL_LABELS.healthcare.full}</span>
            </button>
            <button
              type="button"
              data-testid="guest-nav-jobs"
              onClick={() => navigateToSection('jobs')}
              className={`min-h-[40px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'jobs'
                  ? 'border-[#D4AF5A] text-[#FAF6EE]'
                  : 'border-transparent hover:text-[#FAF6EE]'
              }`}
            >
              {PORTAL_LABELS.jobs.full}
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openAuthPrompt('favorite', 'الإشعارات وتنبيهات العروض')}
              aria-label="الإشعارات والتنبيهات"
              title="الإشعارات والتنبيهات"
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-[#EAE2D3] hover:text-[#D4AF5A] hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <Bell className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              data-testid="guest-open-role-guide-btn"
              onClick={() => openGuestGuide('current')}
              title="دليل التصفح والأقسام (اضغط ?)"
              aria-label="دليل التصفح"
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#3B352B] bg-[#221F1B] hover:bg-[#2C2822] text-[#F2ECE1] px-2.5 sm:px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D4AF5A]"
            >
              <HelpCircle className="w-4 h-4 text-[#D4AF5A] shrink-0" />
              <span className="hidden xl:inline">دليل التصفح</span>
              <span className="hidden sm:inline xl:hidden">دليل</span>
            </button>
            <AppUpdateButton compactMobile />
            <button
              type="button"
              onClick={() => openAuthPrompt()}
              data-testid="guest-login-btn"
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#C8A24D] hover:bg-[#B89038] text-[#171614] px-3 sm:px-4 text-xs sm:text-sm font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>دخول / حسابي</span>
            </button>
          </div>
        </div>
      </header>

      {/* Sticky Theme-Adaptive Top Search, Governorate & Sort Bar for ALL sections */}
      <div
        data-testid="guest-top-search-sort-bar"
        className="sticky top-[60px] z-30 backdrop-blur-md border-b shadow-sm transition-colors duration-200"
        style={{
          backgroundColor: 'var(--kanz-guest-header-bg, #0B4B30)',
          borderColor: 'var(--kanz-guest-header-border, #093A25)',
        }}
      >
        <div className="max-w-[1520px] mx-auto px-2.5 sm:px-6 pb-2.5 pt-2 flex flex-col sm:flex-row sm:flex-nowrap sm:items-center gap-2">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full sm:flex-1 min-w-0">
            <div className="relative flex-1 min-w-0 flex items-center bg-white rounded-xl shadow-xs ring-1 ring-white/10 focus-within:ring-2 focus-within:ring-[#C8A24D]">
              <Search className="w-4 h-4 text-[#78716C] absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  section === 'storefront'
                    ? 'ابحث عن منتج، متجر...'
                    : section === 'haraj'
                      ? 'ابحث في الحراج...'
                      : section === 'real_estate'
                        ? 'ابحث عن شقة، أرض...'
                        : section === 'healthcare'
                          ? 'ابحث عن مستشفى أو طبيب...'
                          : 'ابحث عن وظيفة أو جهة...'
                }
                aria-label="بحث في السوق"
                className={`kanz-light-input w-full min-h-[40px] sm:min-h-[44px] rounded-xl bg-transparent pr-8 sm:pr-9 ${
                  searchQuery ? 'pl-[34px]' : 'pl-3'
                } sm:pl-[78px] text-xs sm:text-sm text-[#1C1917] placeholder:text-[#8C8478] focus:outline-none truncate`}
              />
              <div className="absolute left-1 sm:left-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="مسح البحث"
                    className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[#78716C] hover:text-[#1C1917] hover:bg-stone-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  data-testid="guest-search-filter-btn"
                  onClick={() => {
                    const targetId =
                      section === 'storefront'
                        ? 'guest-categories-strip'
                        : section === 'haraj'
                          ? 'guest-haraj-keywords'
                          : section === 'real_estate'
                            ? 'guest-real-estate-filters'
                            : section === 'healthcare'
                              ? 'healthcare-filters-bar'
                              : 'jobs-filters-bar';
                    document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  aria-label="تصفية سريعة"
                  title="تصفية سريعة"
                  className="hidden sm:inline-flex w-8 h-8 rounded-lg items-center justify-center text-[#575046] hover:text-[#1C1917] hover:bg-stone-100 cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openAuthPrompt(
                      'save_search',
                      searchQuery.trim()
                        ? `حفظ البحث "${searchQuery.trim()}" وتفعيل التنبيهات`
                        : 'تسجيل الدخول لتفعيل البحث الصوتي الذكي وحفظ التنبيهات'
                    )
                  }
                  aria-label="بحث صوتي وحفظ التنبيه"
                  title="بحث صوتي وحفظ التنبيه"
                  className="hidden sm:inline-flex w-8 h-8 rounded-lg items-center justify-center text-[#575046] hover:text-[#C8A24D] hover:bg-stone-100 cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                </button>
              </div>
            </div>
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => openAuthPrompt('save_search', `حفظ البحث "${searchQuery.trim()}" وتفعيل التنبيهات`)}
                className="min-h-[44px] rounded-xl border border-[#C8A24D]/60 bg-[#25211A] px-3.5 text-xs font-bold text-[#E5C97B] hover:bg-[#312B22] cursor-pointer whitespace-nowrap shrink-0 hidden md:inline-flex items-center"
              >
                احفظ البحث
              </button>
            )}
          </form>

          {/* Integrated Governorate Filter Select + Nearby GPS Locate + Sort Row */}
          <div className="flex items-center gap-1.5 w-full sm:w-auto shrink-0">
            <div className="relative flex items-center flex-1 sm:flex-none min-w-0">
              <MapPin className="w-3.5 h-3.5 text-[#D4AF5A] absolute right-2 sm:right-2.5 pointer-events-none" />
              <select
                data-testid="guest-top-gov-select"
                aria-label="فرز حسب المحافظة"
                value={selectedGov}
                onChange={(e) => setSelectedGov(e.target.value)}
                className="w-full sm:w-auto min-h-[38px] sm:min-h-[44px] sm:max-w-[160px] rounded-xl border border-[#3B352B] bg-[#221F1B] hover:bg-[#2C2822] text-[#F2ECE1] pr-6 sm:pr-7 pl-2 sm:pl-3 text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#C8A24D]"
              >
                <option value="all" className="text-[#121619] bg-white">المحافظات</option>
                {resolvedActiveGovs.map((g) => (
                  <option key={g.id} value={g.name} className="text-[#121619] bg-white">
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              data-testid="guest-top-nearby-btn"
              onClick={handleLocateNearbyRegion}
              disabled={nearbyBusy}
              aria-label="تحديد الأقرب مني"
              title="تحديد منطقتي الحالية (الأقرب مني)"
              className="min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-[#C8A24D]/45 bg-[#25211A] hover:bg-[#312B22] text-[#E5C97B] text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#C8A24D]"
            >
              <LocateFixed className={`w-3.5 h-3.5 shrink-0 ${nearbyBusy ? 'animate-spin' : ''}`} />
              <span className="whitespace-nowrap">الأقرب</span>
            </button>
            <div className="relative flex items-center flex-1 sm:flex-none min-w-0">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#D4AF5A] absolute right-2 sm:right-3 pointer-events-none" />
              <select
                data-testid="guest-top-sort-select"
                aria-label="ترتيب وفرز النتائج"
                value={sortBy}
                onChange={(e) => {
                  const next = e.target.value;
                  setSortBy(next);
                  if (next === 'nearest' && !userGeoPoint) {
                    void handleLocateNearbyRegion();
                  }
                }}
                className="w-full sm:w-auto min-h-[38px] sm:min-h-[44px] rounded-xl border border-[#3B352B] bg-[#221F1B] hover:bg-[#2C2822] text-[#F2ECE1] pr-6 sm:pr-8 pl-2 sm:pl-3 text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#C8A24D]"
              >
              {section === 'storefront' && (
                <>
                  <option value="default" className="text-[#121619] bg-white">الافتراضي</option>
                  <option value="nearest" className="text-[#121619] bg-white">الأقرب لموقعي</option>
                  <option value="price_asc" className="text-[#121619] bg-white">الأقل سعراً</option>
                  <option value="price_desc" className="text-[#121619] bg-white">الأعلى سعراً</option>
                  <option value="rating" className="text-[#121619] bg-white">الأعلى تقييماً</option>
                </>
              )}
              {(section === 'haraj' || section === 'real_estate') && (
                <>
                  <option value="default" className="text-[#121619] bg-white">الأحدث</option>
                  <option value="nearest" className="text-[#121619] bg-white">الأقرب لموقعي</option>
                  <option value="price_asc" className="text-[#121619] bg-white">الأقل سعراً</option>
                  <option value="price_desc" className="text-[#121619] bg-white">الأعلى سعراً</option>
                </>
              )}
              {section === 'healthcare' && (
                <>
                  <option value="default" className="text-[#121619] bg-white">الافتراضي</option>
                  <option value="nearest" className="text-[#121619] bg-white">الأقرب لموقعي</option>
                  <option value="rating" className="text-[#121619] bg-white">الأعلى تقييماً</option>
                  <option value="emergency" className="text-[#121619] bg-white">الطوارئ أولاً</option>
                </>
              )}
              {section === 'jobs' && (
                <>
                  <option value="default" className="text-[#121619] bg-white">الأحدث</option>
                  <option value="nearest" className="text-[#121619] bg-white">الأقرب لموقعي</option>
                  <option value="deadline" className="text-[#121619] bg-white">الأقرب إغلاقاً</option>
                  <option value="salary" className="text-[#121619] bg-white">الأعلى راتباً</option>
                </>
              )}
              </select>
            </div>
          </div>

          {(Boolean(searchQuery.trim()) ||
            selectedGov !== 'all' ||
            sortBy !== 'default' ||
            (section === 'storefront' &&
              (selectedCategoryId !== 'all' || selectedSubCategoryId !== 'all' || Boolean(selectedStoreId)))) && (
            <button
              type="button"
              data-testid="guest-reset-filters-btn"
              onClick={() => {
                setSearchQuery('');
                setSelectedGov('all');
                setSortBy('default');
                setSelectedCategoryId('all');
                setSelectedSubCategoryId('all');
                setSelectedStoreId(null);
              }}
              aria-label="إعادة ضبط الفرز"
              title="إعادة ضبط الفرز"
              className="min-h-[42px] sm:min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 rounded-xl bg-[#C8A24D] text-[#171614] hover:bg-[#B89038] text-xs font-extrabold whitespace-nowrap transition-colors shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">إعادة ضبط الفرز</span>
            </button>
          )}
        </div>
      </div>

      <ContextualGuideStrip
        activeSection={section}
        currentUser={null}
        hasBusinessAccess={false}
        isDismissed={dismissedGuideSections.includes(section)}
        onDismiss={dismissCurrentGuideStrip}
        onOpenGuide={openGuestGuide}
        onNavigateSection={(target: PlatformSectionId) => {
          if (
            target === 'storefront' ||
            target === 'haraj' ||
            target === 'real_estate' ||
            target === 'healthcare' ||
            target === 'jobs'
          ) {
            navigateToSection(target);
          } else {
            openAuthPrompt();
          }
        }}
      />

      <main className="max-w-[1520px] mx-auto px-3.5 sm:px-6 pt-4 space-y-6">
        {error && (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-4 flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-rose-800 dark:text-rose-200">{error}</span>
            <button
              type="button"
              onClick={() => void fetchCatalog()}
              className="min-h-[40px] px-4 rounded-xl bg-rose-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* Dynamic Ordered Storefront Sections Controlled by Admin Layout Studio */}
        {section === 'storefront' && (
          <div className="space-y-6" data-testid="guest-storefront-ordered-sections">
            {orderedStorefrontSections.map((secId) => {
              if (!isSectionVisible(secId, resolvedSiteContent)) return null;

              if (secId === 'hero') {
                return (
                  <div key={secId} data-section-id="hero" className="scroll-mt-20 space-y-3">
                    <LuxuryHeroCarousel
                      slides={heroSlides}
                      intervalMs={(resolvedSiteContent.heroAutoplaySeconds ?? 6) * 1000}
                    />
                    <FlashOfferCountdownStrip
                      banner={resolvedSiteContent.flashOfferBanner}
                      onAction={(target) => {
                        if (target === 'haraj' || target === 'real_estate') {
                          navigateToSection(target);
                        } else if (target === 'transport' || target === 'tracking') {
                          openAuthPrompt();
                        } else {
                          document.getElementById('guest-products-section')?.scrollIntoView({ behavior: 'smooth' });
                        }
                      }}
                    />
                  </div>
                );
              }

              if (secId === 'categories') {
                if (categories.length === 0) return null;
                return (
                  <section
                    key={secId}
                    data-section-id="categories"
                    id="guest-categories-strip"
                    className="relative"
                    aria-label="شريط الأقسام والأنشطة الرئيسية"
                    onMouseEnter={() => setCarouselPaused(true)}
                    onMouseLeave={() => setCarouselPaused(false)}
                    onTouchStart={() => setCarouselPaused(true)}
                    onTouchEnd={() => setCarouselPaused(false)}
                    data-testid="guest-categories-carousel"
                  >
            <div className="flex items-center justify-between gap-2 mb-2.5 sm:mb-3">
              <div className="flex items-baseline gap-2 min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-[#1C1917] dark:text-stone-100 truncate">
                  الأقسام والأنشطة الرئيسية
                </h2>
                <span className="hidden sm:inline text-xs text-[#78716C] dark:text-stone-400 tabular-nums whitespace-nowrap">
                  ({categories.length} قسم)
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label="تمرير الأقسام لليمين"
                  onClick={() => carouselRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
                  className="w-8 h-8 rounded-full border border-[#E6DCCA] dark:border-stone-700 bg-[#FAF6EE] dark:bg-stone-800 text-[#1C1917] dark:text-stone-200 flex items-center justify-center hover:bg-[#F1E8D8] dark:hover:bg-stone-700 transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="تمرير الأقسام لليسار"
                  onClick={() => carouselRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
                  className="w-8 h-8 rounded-full border border-[#E6DCCA] dark:border-stone-700 bg-[#FAF6EE] dark:bg-stone-800 text-[#1C1917] dark:text-stone-200 flex items-center justify-center hover:bg-[#F1E8D8] dark:hover:bg-stone-700 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              ref={carouselRef}
              dir="rtl"
              className="overflow-x-auto overscroll-x-contain scroll-px-1 snap-x snap-mandatory py-1 px-0.5 no-scrollbar"
            >
              <div className="flex items-start justify-start sm:justify-center gap-3 sm:gap-5 w-max min-w-full">
              {/* Exclusive Offers Circle */}
              <button
                type="button"
                data-testid="guest-exclusive-offers-btn"
                onClick={() => {
                  setHubTabRequest({ tab: 'deals', seq: Date.now() });
                  setOffersModalOpen(true);
                }}
                className="group w-[72px] sm:w-[86px] shrink-0 snap-start flex flex-col items-center gap-1.5 text-center cursor-pointer"
              >
                <span className="relative w-[62px] h-[62px] sm:w-[74px] sm:h-[74px] rounded-full p-[3px] border border-[#E6DCCA] bg-white dark:bg-stone-900 group-hover:border-[#C8A24D] transition-colors flex items-center justify-center">
                  <span className="w-full h-full rounded-full bg-gradient-to-br from-[#DFBE6A] to-[#C19A41] flex items-center justify-center text-[#FAF6EE] shadow-xs group-hover:scale-[1.04] transition-transform">
                    <Percent className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.4]" />
                  </span>
                  {marketOffers.length > 0 && (
                    <span className="absolute -top-1 -left-1 min-w-[20px] h-5 px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-black font-mono-num flex items-center justify-center border-2 border-white dark:border-stone-900 shadow-xs">
                      {marketOffers.length}
                    </span>
                  )}
                </span>
                <span className="text-[11px] sm:text-xs font-bold text-[#1C1917] dark:text-stone-100 leading-tight line-clamp-2">
                  عروض حصرية
                </span>
              </button>

              {/* All Categories Circle */}
              <button
                type="button"
                onClick={() => {
                  setSelectedCategoryId('all');
                  setSelectedSubCategoryId('all');
                }}
                aria-pressed={selectedCategoryId === 'all'}
                className="group w-[72px] sm:w-[86px] shrink-0 snap-start flex flex-col items-center gap-1.5 text-center cursor-pointer"
              >
                <span
                  className={`w-[62px] h-[62px] sm:w-[74px] sm:h-[74px] rounded-full p-[3px] transition-all flex items-center justify-center ${
                    selectedCategoryId === 'all'
                      ? 'border-2 border-[#C8A24D] bg-[#FAF6EE] ring-2 ring-[#C8A24D]/25'
                      : 'border border-[#E6DCCA] dark:border-stone-700 bg-white dark:bg-stone-900 group-hover:border-[#C8A24D]'
                  }`}
                >
                  <img
                    src={HERO_ALL_CATEGORIES_IMG}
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
                    selectedCategoryId === 'all'
                      ? 'text-[#8C6D22] dark:text-[#D4AF5A]'
                      : 'text-[#1C1917] dark:text-stone-100'
                  }`}
                >
                  كافة الأقسام
                </span>
              </button>

              {categories.map((cat) => {
                const active = selectedCategoryId === cat.id;
                const formattedName = formatCategoryLabel(cat.name);
                const liveImg =
                  resolveCategoryLiveImage(
                    cat,
                    stores,
                    products,
                    catalog.categories || []
                  ) || DEFAULT_CATEGORY_FALLBACK_IMAGE;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-testid={`guest-carousel-cat-${cat.id}`}
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedCategoryId(active ? 'all' : cat.id);
                      setSelectedSubCategoryId('all');
                      trackEngagementEvent('category_view', { categoryId: cat.id });
                    }}
                    className="group w-[72px] sm:w-[86px] shrink-0 snap-start flex flex-col items-center gap-1.5 text-center cursor-pointer"
                  >
                    <span
                      className={`w-[62px] h-[62px] sm:w-[74px] sm:h-[74px] rounded-full p-[3px] transition-all flex items-center justify-center ${
                        active
                          ? 'border-2 border-[#C8A24D] bg-[#FAF6EE] ring-2 ring-[#C8A24D]/25'
                          : 'border border-[#E6DCCA] dark:border-stone-700 bg-white dark:bg-stone-900 group-hover:border-[#C8A24D]'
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
                        active
                          ? 'text-[#8C6D22] dark:text-[#D4AF5A]'
                          : 'text-[#1C1917] dark:text-stone-100'
                      }`}
                    >
                      {formattedName}
                    </span>
                  </button>
                );
              })}
              </div>
            </div>

            {selectedCategoryId !== 'all' && activeSubCategories.length > 0 && (
              <div className="mt-3 pt-3 border-t border-[#EAE2D3] dark:border-stone-800">
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setSelectedSubCategoryId('all')}
                    aria-pressed={selectedSubCategoryId === 'all'}
                    className={`min-h-[36px] px-3.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      selectedSubCategoryId === 'all'
                        ? 'bg-[#171614] text-[#D4AF5A] border-[#171614]'
                        : 'bg-[#FAF6EE] dark:bg-stone-800 text-[#2D271E] dark:text-stone-200 border-[#E6DCCA] dark:border-stone-700 hover:border-[#C8A24D]'
                    }`}
                  >
                    كل تصنيفات {formatCategoryLabel(selectedCategoryObj?.name) || 'القسم'}
                  </button>
                  {activeSubCategories.map((subCategory) => {
                    const isSubActive = selectedSubCategoryId === subCategory.id;
                    return (
                      <button
                        key={subCategory.id}
                        type="button"
                        onClick={() => setSelectedSubCategoryId(subCategory.id)}
                        aria-pressed={isSubActive}
                        className={`min-h-[36px] px-3.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          isSubActive
                            ? 'bg-[#171614] text-[#D4AF5A] border-[#171614]'
                            : 'bg-[#FAF6EE] dark:bg-stone-800 text-[#2D271E] dark:text-stone-200 border-[#E6DCCA] dark:border-stone-700 hover:border-[#C8A24D]'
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
              }

              if (secId === 'products') {
                return (
                  <section
                    key={secId}
                    data-section-id="products"
                    id="guest-products-section"
                    className="space-y-3.5 scroll-mt-32"
                    aria-label="جميع المنتجات والعروض"
                  >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <h2 className="text-base sm:text-xl font-extrabold text-[#1C1917] dark:text-stone-100">
                    {activeFilterStore
                      ? `منتجات: ${formatStoreName(activeFilterStore.name)}`
                      : selectedCategoryObj
                        ? `منتجات قسم: ${formatCategoryLabel(selectedCategoryObj.name)}`
                        : 'مختارات كنز | الأكثر مبيعاً'}
                  </h2>
                  {activeFilterStore && (
                    <button
                      type="button"
                      onClick={() => setSelectedStoreId(null)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF6EE] border border-[#E6DCCA] text-[11px] font-semibold text-[#1C1917] hover:border-[#C8A24D] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      <span>عرض كل المتاجر</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  <button
                    type="button"
                    data-testid="guest-toolbar-offers-btn"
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
                  <span className="hidden sm:inline text-xs text-[#78716C] tabular-nums">
                    {filteredProducts.length} منتج
                  </span>
                  <button
                    type="button"
                    data-testid="guest-products-view-all-btn"
                    onClick={() => {
                      if (hasActiveGuestFilter) {
                        setSelectedCategoryId('all');
                        setSelectedSubCategoryId('all');
                        setSelectedStoreId(null);
                        setSearchQuery('');
                        setShowAllProducts(true);
                      } else {
                        setShowAllProducts((prev) => !prev);
                      }
                    }}
                    className="min-h-[32px] px-2 rounded-lg inline-flex items-center gap-0.5 text-xs sm:text-sm font-bold text-[#9A782B] hover:text-[#785C1B] hover:bg-[#FAF6EE] dark:text-[#D4AF5A] cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#C8A24D]"
                  >
                    <span>
                      {showAllProducts && !hasActiveGuestFilter ? 'عرض أقل' : 'عرض الكل'}
                    </span>
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {loading && products.length === 0 ? (
                <div
                  className={`grid grid-cols-2 md:grid-cols-3 ${gridColsClass} gap-3 sm:gap-4`}
                >
                  {Array.from({ length: gridColumns }).map((_, i) => (
                    <div key={i} className="rounded-2xl border border-[#EAE2D3] bg-[#FAF6EE] h-72 animate-pulse" />
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#D6C9B2] dark:border-stone-700 bg-[#FAF6EE]/50 dark:bg-stone-900 p-8 text-center text-sm text-[#575046]">
                  لا توجد منتجات مطابقة لبحثك حالياً.
                </div>
              ) : (
                <div
                  data-testid="guest-products-grid"
                  className={`grid grid-cols-2 md:grid-cols-3 ${gridColsClass} gap-3 sm:gap-4`}
                >
                  {(showAllProducts || hasActiveGuestFilter
                    ? filteredProducts
                    : filteredProducts.slice(0, 8)
                  ).map((product) => {
                    const store = storeById.get(product.storeId);
                    const hasVariants = Boolean(product.variants && product.variants.length > 0);
                    const priceRange = getProductDisplayPriceRange(product);
                    const variantChips = hasVariants
                      ? getCardVariantChips(product.variants, product.inStock, 3)
                      : { chips: [], extraCount: 0 };
                    const tag = getProductEditorialTag(product, store);
                    const displayRating = Number(store?.rating || 4.8).toFixed(1);
                    return (
                      <article
                        key={product.id}
                        className="group cv-auto rounded-2xl border border-[#CFC8BA] dark:border-stone-700 bg-white dark:bg-stone-900 overflow-hidden flex flex-col hover:border-[#0E7C5B] hover:-translate-y-0.5 transition-all duration-200 shadow-[0_1px_3px_rgba(18,22,25,0.06)] hover:shadow-[0_10px_22px_rgba(14,124,91,0.10)]"
                      >
                        {cardElements.showImage && (
                          <div
                            onClick={() => openGuestProductModal(product)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openGuestProductModal(product);
                              }
                            }}
                            aria-label={`عرض تفاصيل ${product.title}`}
                            className="relative aspect-[4/3] sm:aspect-square w-full bg-white dark:bg-stone-950 border-b border-[#E5E0D6] dark:border-stone-800 p-3 sm:p-4 overflow-hidden cursor-pointer flex items-center justify-center"
                          >
                            <img
                              src={sanitizeSafeMediaUrl(product.image, FALLBACK_IMG)}
                              alt={product.title}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (!img.dataset.fbApplied) {
                                  img.dataset.fbApplied = '1';
                                  img.src = FALLBACK_IMG;
                                }
                              }}
                            />
                            {cardElements.showVerifiedBadge && tag && (
                              <span
                                className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-bold shadow-xs ${
                                  tag.tone === 'emerald'
                                    ? 'bg-[#0E7C5B] text-white'
                                    : 'bg-[#121619]/90 text-white'
                                }`}
                              >
                                {tag.label}
                              </span>
                            )}
                            {cardElements.showSecondaryPrice && hasVariants && (
                              <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-white/95 dark:bg-stone-900/95 text-[#121619] dark:text-[#D4AF5A] text-[10px] font-bold border border-[#CFC8BA]">
                                {formatVariantCountLabel(product.variants)}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="p-3 sm:p-3.5 flex flex-col flex-1 justify-between gap-2 bg-white dark:bg-stone-900">
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => openGuestProductModal(product)}
                                className="text-right flex-1 min-w-0 text-[13px] sm:text-sm font-extrabold text-[#121619] dark:text-stone-100 hover:text-[#0E7C5B] dark:hover:text-emerald-400 line-clamp-1 leading-snug cursor-pointer"
                              >
                                {product.title}
                              </button>
                              {cardElements.showRatingOrViews && (
                                <span className="inline-flex items-center gap-0.5 text-[11px] font-bold tabular-nums text-[#3F4750] dark:text-stone-300 shrink-0 mt-0.5">
                                  <Star className="w-3 h-3 fill-[#C8A24D] text-[#C8A24D]" />
                                  {displayRating}
                                </span>
                              )}
                            </div>

                            {cardElements.showSecondaryPrice && variantChips.chips.length > 0 && (
                              <div
                                data-testid={`guest-card-variants-strip-${product.id}`}
                                className="flex items-center gap-1 overflow-hidden"
                              >
                                {variantChips.chips.map((chip) => (
                                  <button
                                    key={chip.id}
                                    type="button"
                                    onClick={() => openGuestProductModal(product, chip.id)}
                                    title={`${chip.label} · ${formatYer(chip.price)}`}
                                    className="px-1.5 py-0.5 rounded-md border border-[#D8D2C6] dark:border-stone-700 bg-[#F7F6F2] dark:bg-stone-800 hover:border-[#0E7C5B] hover:text-[#0A5C43] text-[10px] font-bold text-[#2F3740] dark:text-stone-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                                  >
                                    {chip.label}
                                  </button>
                                ))}
                                {variantChips.extraCount > 0 && (
                                  <span className="text-[10px] font-bold text-[#4A535E] dark:text-stone-400 whitespace-nowrap shrink-0 tabular-nums">
                                    +{variantChips.extraCount}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 mt-auto border-t border-[#EAE5DC] dark:border-stone-800">
                            <div className="min-w-0 leading-tight">
                              <div className="text-[13px] sm:text-[15px] font-extrabold text-[#0A5C43] dark:text-emerald-400 tabular-nums whitespace-nowrap">
                                {hasVariants && priceRange.hasRange
                                  ? `من ${formatYer(priceRange.min)}`
                                  : formatYer(hasVariants ? priceRange.min : product.price)}
                              </div>
                              {cardElements.showSecondaryPrice && hasVariants && priceRange.hasRange && (
                                <div className="text-[10px] font-semibold text-[#4A535E] dark:text-stone-400 tabular-nums whitespace-nowrap mt-0.5">
                                  حتى {formatYer(priceRange.max)}
                                </div>
                              )}
                            </div>
                            {cardElements.showQuickAction && (
                              <button
                                type="button"
                                onClick={() => openGuestProductModal(product)}
                                aria-label={hasVariants ? `اختيار أحجام ${product.title}` : `عرض وطلب ${product.title}`}
                                title={hasVariants ? 'الأحجام والأسعار' : 'التفاصيل والطلب'}
                                className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0E7C5B] hover:bg-[#095941] text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-xs"
                              >
                                <Plus className="w-4 h-4 stroke-[2.5]" />
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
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
                  <div key={secId} data-section-id="engagement_hub" id="guest-engagement-hub" className="scroll-mt-20">
                    <BentoEngagementHub
                      isGuest
                      gridColumns={gridColumns === 2 ? 3 : gridColumns}
                      showSecondaryPrice={cardElements.showSecondaryPrice !== false}
                      todayPick={resolvedSiteContent.todayPick}
                      publishedOffers={catalog.publishedOffers || []}
                      requestedTab={hubTabRequest}
                      products={products}
                      stores={stores}
                      harajCount={harajListings.length}
                      realEstateCount={realEstateAds.length}
                      onSelectProduct={(pid, sid, vid) => {
                        const found = products.find((p) => p.id === pid);
                        if (found) {
                          openGuestProductModal(found, vid || '');
                        } else if (sid) {
                          setSelectedStoreId(sid);
                          document.getElementById('guest-products-section')?.scrollIntoView({ behavior: 'smooth' });
                        }
                      }}
                      onSelectStore={(sid) => {
                        setSelectedStoreId(sid);
                        document.getElementById('guest-products-section')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      onNavigateSection={(sec) => navigateToSection(sec)}
                      onRequireAuth={(kind, labelAr) => openAuthPrompt(kind, labelAr)}
                      formatPrice={formatYer}
                    />
                  </div>
                );
              }

              if (secId === 'promo_banners') {
                return (
                  <div key={secId} data-section-id="promo_banners" className="space-y-4">
                    <InterfacePromoBanners
                      config={resolvedConfig}
                      placement="storefront"
                      onNavigateSection={(target) => {
                        if (target === 'storefront' || target === 'haraj' || target === 'real_estate') {
                          navigateToSection(target);
                        } else {
                          openAuthPrompt();
                        }
                      }}
                      compact
                    />
                    <PromoVideosStrip
                      videos={activePromoVideos}
                      onNavigateSection={(target) => {
                        if (target === 'storefront' || target === 'haraj' || target === 'real_estate') {
                          navigateToSection(target);
                        } else {
                          openAuthPrompt();
                        }
                      }}
                    />
                  </div>
                );
              }

              if (secId === 'stores') {
                return (
                  <section key={secId} data-section-id="stores" className="space-y-3.5 scroll-mt-20" aria-label="المتاجر والخدمات المعتمدة" data-testid="guest-stores-section">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#1C1917] dark:text-stone-100">
                    {selectedCategoryObj
                      ? `متاجر قسم: ${formatCategoryLabel(selectedCategoryObj.name)}`
                      : 'المتاجر والخدمات المعتمدة'}
                  </h2>
                  <p className="text-xs text-[#78716C] tabular-nums mt-0.5">
                    {filteredStores.length} متجر وخدمة · اضغط على أي متجر لتصفية منتجاته
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="guest-open-nearby-map"
                    onClick={handleOpenNearbyMap}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#1D1B18] hover:bg-[#C8A24D] text-[#FAF6EE] hover:text-[#171614] px-3.5 text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>الخريطة والقريب مني</span>
                  </button>

                  {/* Desktop 3 / 4 Columns Switcher */}
                  <div
                    className="hidden lg:inline-flex items-center gap-1 p-1 rounded-xl bg-[#FAF6EE] dark:bg-stone-800 border border-[#E6DCCA] dark:border-stone-700"
                    role="group"
                    aria-label="عدد البطاقات في الصف"
                    data-testid="guest-grid-density-toggle"
                  >
                    <button
                      type="button"
                      onClick={() => handleSetGridColumns(3)}
                      aria-pressed={gridColumns === 3}
                      className={`min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        gridColumns === 3
                          ? 'bg-white dark:bg-stone-900 text-[#1C1917] dark:text-stone-100 shadow-xs'
                          : 'text-[#78716C] dark:text-stone-400 hover:text-[#1C1917] dark:hover:text-stone-100'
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
                          ? 'bg-white dark:bg-stone-900 text-[#1C1917] dark:text-stone-100 shadow-xs'
                          : 'text-[#78716C] dark:text-stone-400 hover:text-[#1C1917] dark:hover:text-stone-100'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>4 في الصف</span>
                    </button>
                  </div>
                </div>
              </div>

              {loading && stores.length === 0 ? (
                <div
                  className={`grid grid-cols-2 md:grid-cols-3 ${gridColsClass} gap-2.5 sm:gap-3.5 lg:gap-4`}
                >
                  {Array.from({ length: gridColumns }).map((_, i) => (
                    <div key={i} className="rounded-2xl border border-[#EAE2D3] bg-[#FAF6EE] h-60 animate-pulse" />
                  ))}
                </div>
              ) : filteredStores.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#D6C9B2] dark:border-stone-700 p-6 text-center text-sm text-[#78716C]">
                  لا توجد متاجر مطابقة لخيارات البحث الحالية.
                </div>
              ) : (
                <div
                  data-testid="guest-stores-grid"
                  className={`grid grid-cols-2 md:grid-cols-3 ${gridColsClass} gap-2.5 sm:gap-3.5 lg:gap-4`}
                >
                  {filteredStores.map((store) => {
                    const isActiveStore = selectedStoreId === store.id;
                    const roleLabel = store.vendorType === 'craftsman' ? 'خدمات مهنية' : 'متجر';
                    return (
                      <article
                        key={store.id}
                        className={`cv-auto group rounded-2xl border bg-white dark:bg-stone-900 overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 shadow-[0_1px_3px_rgba(18,22,25,0.06)] hover:shadow-[0_10px_22px_rgba(14,124,91,0.10)] ${
                          isActiveStore
                            ? 'border-[#0E7C5B] ring-1 ring-[#0E7C5B]/35'
                            : 'border-[#CFC8BA] dark:border-stone-700 hover:border-[#0E7C5B]'
                        }`}
                      >
                        {cardElements.showImage && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStoreId(isActiveStore ? null : store.id);
                              if (!isActiveStore) {
                                document.getElementById('guest-products-section')?.scrollIntoView({ behavior: 'smooth' });
                              }
                            }}
                            className="relative aspect-[4/3] w-full bg-[#F8F4ED] dark:bg-stone-800 overflow-hidden text-right cursor-pointer"
                          >
                            <img
                              src={sanitizeSafeMediaUrl(store.image, FALLBACK_IMG)}
                              alt={formatStoreName(store.name)}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (!img.dataset.fbApplied) {
                                  img.dataset.fbApplied = '1';
                                  img.src = FALLBACK_IMG;
                                }
                              }}
                            />
                            <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/70 to-transparent pointer-events-none" />
                            <span className="absolute bottom-2 right-2.5 text-[11px] font-semibold text-white pointer-events-none">
                              {store.isOpen ? 'مفتوح الآن' : 'مغلق مؤقتاً'}
                            </span>
                          </button>
                        )}
                        <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between text-right gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStoreId(isActiveStore ? null : store.id);
                              if (!isActiveStore) {
                                document.getElementById('guest-products-section')?.scrollIntoView({ behavior: 'smooth' });
                              }
                            }}
                            className="space-y-0.5 text-right cursor-pointer"
                          >
                            <div className="text-[11px] text-[#78716C] dark:text-stone-400 flex items-center gap-1 truncate">
                              {cardElements.showVerifiedBadge && store.verified && (
                                <BadgeCheck className="w-3.5 h-3.5 text-[#C8A24D] shrink-0" />
                              )}
                              <span className="truncate">
                                {roleLabel}
                                {cardElements.showLocation ? ` · ${store.governorate}` : ''}
                              </span>
                            </div>
                            <h3 className="text-[13px] sm:text-sm font-bold text-[#1C1917] dark:text-stone-100 line-clamp-1 group-hover:text-[#9A7A2C] dark:group-hover:text-[#D4AF5A] transition-colors">
                              {formatStoreName(store.name)}
                            </h3>
                            <p className="text-[11px] text-[#9A7A2C] dark:text-[#D4AF5A] font-medium truncate">
                              {formatCategoryLabel(store.category)}
                            </p>
                          </button>
                          <div className="pt-2 border-t border-[#F0EAE0] dark:border-stone-800 flex items-center justify-between gap-2 text-[11px] sm:text-xs">
                            {cardElements.showRatingOrViews ? (
                              <span className="inline-flex items-center gap-0.5 font-semibold tabular-nums text-[#1C1917] dark:text-stone-200">
                                <Star className="w-3 h-3 fill-[#C8A24D] text-[#C8A24D]" />
                                {Number(store.rating || 0).toFixed(1)}
                              </span>
                            ) : <span />}
                            <div className="flex items-center gap-2">
                              {cardElements.showLocation && typeof store.lat === 'number' && typeof store.lng === 'number' && (
                                <a
                                  href={buildGoogleMapsDirectionsUrl(store.lat, store.lng)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#3FA374] hover:underline whitespace-nowrap"
                                >
                                  <MapPin className="w-3 h-3 shrink-0" />
                                  <span>خريطة</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStoreId(isActiveStore ? null : store.id);
                                  if (!isActiveStore) {
                                    document.getElementById('guest-products-section')?.scrollIntoView({ behavior: 'smooth' });
                                  }
                                }}
                                className="font-bold text-[#9A7A2C] dark:text-[#D4AF5A] whitespace-nowrap cursor-pointer hover:underline"
                              >
                                {isActiveStore ? 'عرض الكل' : 'المنتجات ←'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
                  </section>
                );
              }

              return null;
            })}
          </div>
        )}

        {/* Guest Haraj Section (upgraded haraji.com-inspired layout) */}
        {section === 'haraj' && (
          <GuestHarajSection
            listings={harajListings}
            governorates={catalog.governorates?.length ? catalog.governorates : governorates}
            config={catalog.config || config}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            sortBy={sortBy}
            externalGovFilter={selectedGov}
            onExternalGovChange={setSelectedGov}
            userGeoPoint={userGeoPoint}
            onUserGeoPointChange={setUserGeoPoint}
            onOpenAuthPrompt={(action, label) => openAuthPrompt(action, label)}
            onNavigateSection={(next) => navigateToSection(next)}
          />
        )}

        {/* Guest Real Estate Section */}
        {section === 'real_estate' && (
          <GuestRealEstateSection
            ads={catalog.realEstateAds || []}
            governorates={catalog.governorates?.length ? catalog.governorates : governorates}
            config={catalog.config || config}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            sortBy={sortBy}
            externalGovFilter={selectedGov}
            onExternalGovChange={setSelectedGov}
            userGeoPoint={userGeoPoint}
            onUserGeoPointChange={setUserGeoPoint}
            onOpenAuthPrompt={(action, label) => openAuthPrompt(action, label)}
            onNavigateSection={(next) => navigateToSection(next)}
          />
        )}
        {section === 'healthcare' && (
          <div className="-mx-3.5 sm:-mx-6 -mt-4">
            <Suspense fallback={<div className="py-16 text-center text-sm text-stone-500">جاري تحميل بوابة المستشفيات والعيادات...</div>}>
              <LazyGuestHealthcareView
                currentUser={null}
                governorates={resolvedGovernorates}
                mapsApiKey={mapsApiKey}
                externalSearchQuery={searchQuery}
                onExternalSearchChange={setSearchQuery}
                externalSortBy={
                  sortBy === 'rating' || sortBy === 'emergency' || sortBy === 'nearest'
                    ? sortBy
                    : 'default'
                }
                onExternalSortChange={(s) => setSortBy(s)}
                externalGov={selectedGov}
                onExternalGovChange={setSelectedGov}
                userGeoPoint={userGeoPoint}
                onUserGeoPointChange={setUserGeoPoint}
                hideInnerSearch
                hideInnerGovFilter
                onOpenAuth={() => openAuthPrompt('checkout', 'تسجيل الدخول لحجز موعد أو إضافة منشأة طبية')}
              />
            </Suspense>
          </div>
        )}

        {section === 'jobs' && (
          <div className="-mx-3.5 sm:-mx-6 -mt-4">
            <Suspense fallback={<div className="py-16 text-center text-sm text-stone-500">جاري تحميل بوابة الوظائف...</div>}>
              <LazyGuestJobsView
                currentUser={null}
                governorates={resolvedGovernorates}
                externalSearchQuery={searchQuery}
                onExternalSearchChange={setSearchQuery}
                externalSortBy={
                  sortBy === 'deadline' || sortBy === 'salary' || sortBy === 'nearest'
                    ? sortBy
                    : 'newest'
                }
                onExternalSortChange={(s) => setSortBy(s === 'newest' ? 'default' : s)}
                externalGov={selectedGov}
                onExternalGovChange={setSelectedGov}
                userGeoPoint={userGeoPoint}
                onUserGeoPointChange={setUserGeoPoint}
                hideInnerSearch
                hideInnerGovFilter
                onOpenAuth={() => openAuthPrompt('checkout', 'تسجيل الدخول للتقديم على الوظيفة أو نشر إعلان')}
              />
            </Suspense>
          </div>
        )}

        <div className="pt-2 pb-2">
          <AppManualUpdateControl mode="card" compact />
        </div>
      </main>

      {/* Mobile Fixed Bottom Nav (<= 64px height, Admin controlled visibility) */}
      {resolvedSiteContent.defaultBottomNavEnabled !== false && (
      <nav
        aria-label="التنقل السفلي للضيف"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border-t border-stone-200 dark:border-stone-800 grid grid-cols-6 h-16"
      >
        <button
          type="button"
          onClick={() => navigateToSection('storefront')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            section === 'storefront' ? 'text-amber-700 dark:text-amber-400' : 'text-stone-500'
          }`}
        >
          <Store className="w-4 h-4" />
          <span className="truncate max-w-full px-0.5">{PORTAL_LABELS.storefront.short}</span>
        </button>
        <button
          type="button"
          onClick={() => navigateToSection('haraj')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            section === 'haraj' ? 'text-amber-700 dark:text-amber-400' : 'text-stone-500'
          }`}
        >
          <Tag className="w-4 h-4" />
          <span className="truncate max-w-full px-0.5">حراج</span>
        </button>
        <button
          type="button"
          onClick={() => navigateToSection('real_estate')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            section === 'real_estate' ? 'text-amber-700 dark:text-amber-400' : 'text-stone-500'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span className="truncate max-w-full px-0.5">{PORTAL_LABELS.realEstate.short}</span>
        </button>
        <button
          type="button"
          onClick={() => navigateToSection('healthcare')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            section === 'healthcare' ? 'text-emerald-700 dark:text-emerald-400' : 'text-stone-500'
          }`}
        >
          <Stethoscope className="w-4 h-4" />
          <span className="truncate max-w-full px-0.5">{PORTAL_LABELS.healthcare.short}</span>
        </button>
        <button
          type="button"
          onClick={() => navigateToSection('jobs')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            section === 'jobs' ? 'text-blue-700 dark:text-blue-400' : 'text-stone-500'
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span className="truncate max-w-full px-0.5">{PORTAL_LABELS.jobs.short}</span>
        </button>
        <button
          type="button"
          onClick={() => openAuthPrompt()}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-stone-500 hover:text-amber-700 cursor-pointer"
        >
          <LogIn className="w-5 h-5" />
          <span>دخول</span>
        </button>
      </nav>
      )}

      {/* Guest Advanced Product Details Modal */}
      {selectedProduct && (
        <ProductDetailModal
          isGuest
          product={selectedProduct}
          allProducts={products}
          onSwitchProduct={(nextProd) => openGuestProductModal(nextProd, '')}
          store={storeById.get(selectedProduct.storeId)}
          categories={categories}
          formatPrice={formatYer}
          selectedVariantId={selectedProductVariantId}
          onSelectVariantId={setSelectedProductVariantId}
          ctaColor="#B45309"
          onOpenStore={(sid) => {
            setSelectedProduct(null);
            setSelectedProductVariantId('');
            setSelectedStoreId(sid);
            document.getElementById('guest-products-section')?.scrollIntoView({ behavior: 'smooth' });
          }}
          onOpen3D={
            hasReal3DModel(selectedProduct)
              ? () => setThreeDProduct(selectedProduct)
              : undefined
          }
          onCheckoutWithProduct={(variant) => {
            const p = selectedProduct;
            setSelectedProduct(null);
            setSelectedProductVariantId('');
            openAuthPrompt(
              'checkout',
              variant ? `إتمام طلب "${p.title}" (${variant.label})` : `إتمام طلب "${p.title}"`
            );
          }}
          onClose={() => {
            setSelectedProduct(null);
            setSelectedProductVariantId('');
          }}
        />
      )}

      {threeDProduct && (
        <Suspense fallback={null}>
          <LazyThreeDProductModelViewer
            productTitle={threeDProduct.title}
            productPrice={threeDProduct.price}
            category={threeDProduct.category}
            model3dUrl={threeDProduct.model3dUrl}
            productImage={threeDProduct.image}
            storeName={storeById.get(threeDProduct.storeId)?.name}
            variants={threeDProduct.variants}
            initialVariantId={selectedProductVariantId}
            isService={threeDProduct.isService}
            inStock={threeDProduct.inStock}
            formatPrice={formatYer}
            ctaLabel="سجّل لطلب هذا المنتج"
            onClose={() => setThreeDProduct(null)}
            onAddToCart={(variant) => {
              const p = threeDProduct;
              setThreeDProduct(null);
              setSelectedProduct(null);
              setSelectedProductVariantId('');
              openAuthPrompt(
                'checkout',
                variant ? `إتمام طلب "${p.title}" (${variant.label})` : `إتمام طلب "${p.title}"`
              );
            }}
          />
        </Suspense>
      )}

      {/* On-Demand Sign-In Sheet */}
      <GuestAuthSheet
        open={authSheetOpen}
        pendingAction={pendingAction}
        governorates={resolvedGovernorates}
        config={resolvedConfig}
        mapsApiKey={mapsApiKey}
        onClose={() => setAuthSheetOpen(false)}
        onAuthSuccess={(user, updatedConfig, token) => {
          setAuthSheetOpen(false);
          onAuthSuccess(user, updatedConfig, token);
        }}
        AuthGatewayComponent={AuthGatewayComponent}
      />

      {nearbyMapOpen && (
        <Suspense fallback={null}>
          <LazyGuestNearbyMapModal
            isOpen={nearbyMapOpen}
            onClose={() => setNearbyMapOpen(false)}
            apiKey={mapsApiKey}
            defaultFilter="all"
            defaultGovernorate={selectedGov !== 'all' ? selectedGov : resolvedActiveGovs[0]?.name}
            initialUserLocation={userGeoPoint}
            onUserLocationChange={(pt) => {
              setUserGeoPoint(pt);
              const matched = resolveNearestGovernorate(pt, resolvedActiveGovs);
              if (matched.insideYemen) {
                setSelectedGov(matched.governorate);
              }
            }}
            items={nearbyDiscoveryItems}
            onSelectItem={(item) => {
              setNearbyMapOpen(false);
              if (item.type === 'healthcare' || item.type === 'pharmacy') {
                setSection('healthcare');
              } else {
                setSection('storefront');
                setSelectedStoreId(item.id);
                setTimeout(() => {
                  document.getElementById('guest-products-section')?.scrollIntoView({ behavior: 'smooth' });
                }, 80);
              }
            }}
          />
        </Suspense>
      )}

      {roleGuideOpen && (
        <Suspense fallback={null}>
          <LazyGuestRoleGuideDrawer
            isOpen={roleGuideOpen}
            onClose={() => setRoleGuideOpen(false)}
            activeSection={section}
            initialTab={roleGuideTab}
            currentUser={null}
            hasBusinessAccess={false}
            dismissedStripsCount={dismissedGuideSections.length}
            onRestoreDismissedStrips={restoreGuestGuideStrips}
            onNavigateSection={(target: PlatformSectionId) => {
              if (
                target === 'storefront' ||
                target === 'haraj' ||
                target === 'real_estate' ||
                target === 'healthcare' ||
                target === 'jobs'
              ) {
                navigateToSection(target);
              } else {
                openAuthPrompt();
              }
            }}
            onRequestAuth={(reason) => openAuthPrompt('save_search', reason)}
          />
        </Suspense>
      )}

      <ExclusiveOffersModal
        open={offersModalOpen}
        onClose={() => setOffersModalOpen(false)}
        offers={marketOffers}
        formatPrice={formatYer}
        flashOfferBanner={resolvedSiteContent.flashOfferBanner}
        onSelectOfferProduct={(offer) => {
          const found = products.find((p) => p.id === offer.productId);
          if (found) {
            setSelectedProduct(found);
          } else if (offer.storeId) {
            setSelectedStoreId(offer.storeId);
            document.getElementById('guest-products-section')?.scrollIntoView({ behavior: 'smooth' });
          }
        }}
        onSelectOfferStore={(sid) => {
          setSelectedStoreId(sid);
          document.getElementById('guest-products-section')?.scrollIntoView({ behavior: 'smooth' });
        }}
        onCopyCouponNotice={(code) => notifySystem(`تم نسخ كود الخصم: ${code}`, 'success')}
      />

      {/* Floating Cart Button configured from Admin Control Panel — shown on Storefront or when cart has items */}
      {floatingCartPlacement.visible && (section === 'storefront' || getCartDraftItemCount(undefined) > 0) && (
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
            onClick={() => openAuthPrompt('checkout', 'فتح سلة المشتريات وإتمام الطلب')}
            aria-label={`${floatingCartConfig.label} العائمة`}
            data-testid="floating-cart-btn"
            style={
              isCustomFloatingButtonColor(floatingCartConfig.bgColor)
                ? {
                    backgroundColor: floatingCartConfig.bgColor,
                    color: floatingCartConfig.textColor || '#FFFFFF',
                  }
                : undefined
            }
            className={`group relative inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 h-10 sm:h-11 ${
              isCustomFloatingButtonColor(floatingCartConfig.bgColor)
                ? 'hover:brightness-110 border-white/25'
                : 'bg-gradient-to-l from-[#0E7C5B] to-[#044732] hover:from-[#0B6449] hover:to-[#033726] text-white border-emerald-300/35'
            } rounded-full shadow-lg shadow-[#0E7C5B]/25 border text-xs font-bold transition-all hover:scale-[1.03] active:scale-[0.98] cursor-pointer backdrop-blur-md`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0 text-amber-300" />
            <span className="font-bold whitespace-nowrap">{floatingCartConfig.label}</span>
            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-[#121619] text-[10px] font-black font-mono-num flex items-center justify-center shadow-xs tabular-nums">
              {getCartDraftItemCount(undefined)}
            </span>
          </button>
        </div>
      )}
      <FloatingVoiceCharacter storageKey="kanz_floating_voice_guest_v1" />
    </div>
    </LiveCharacterProvider>
  );
};
