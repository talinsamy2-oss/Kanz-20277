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
  MicOff,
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
import { trackEngagementEvent } from '../../utils/engagementClient';
import {
  DEFAULT_CATEGORY_FALLBACK_IMAGE,
  getMainCategories,
  getSubCategories,
  matchesCategorySelection,
  resolveCategoryLiveImage,
} from '../../utils/categoryEngine';
import { mergeSiteContent, sanitizeSafeMediaUrl } from '../../utils/siteContentEngine';
import {
  resolveAppShellMode,
  resolvePlatformCardStyle,
  resolvePlatformSurfaceTheme,
} from '../../utils/storefrontLayoutEngine';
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
import type { NearbyPlaceItem } from '../maps/NearbyDiscoveryMapModal';
import { ProductDetailModal } from '../storefront/ProductDetailModal';
import {
  KanzGoldEmblem,
  LUXURY_HERO_BANNER_IMG,
  LuxuryHeroCarousel,
  StorefrontTrustStrip,
  type LuxuryHeroSlide,
} from '../storefront/KanzLuxuryChrome';
import {
  formatVariantCountLabel,
  getProductDisplayPriceRange,
} from '../../utils/productVariants';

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

interface GuestSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface GuestSpeechRecognitionWindow extends Window {
  SpeechRecognition?: new () => GuestSpeechRecognition;
  webkitSpeechRecognition?: new () => GuestSpeechRecognition;
}

interface GuestMarketplaceShellProps {
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  mapsApiKey?: string;
  onAuthSuccess: (
    user: PlatformUser,
    updatedConfig?: CommissionConfig,
    token?: string,
    pendingAction?: PendingGuestAction | null
  ) => void;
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
  const [initialGuestRoute] = useState(() => {
    const params = typeof window === 'undefined'
      ? new URLSearchParams()
      : new URLSearchParams(window.location.search);
    const sectionParam = params.get('section');
    const hasEntityLink = Boolean(params.get('store') || params.get('product'));
    const section = hasEntityLink
      ? 'storefront'
      : sectionParam === 'haraj' || sectionParam === 'real_estate' ||
          sectionParam === 'healthcare' || sectionParam === 'jobs'
        ? sectionParam
        : 'storefront';
    return {
      section: section as 'storefront' | 'haraj' | 'real_estate' | 'healthcare' | 'jobs',
      storeId: params.get('store'),
      productId: params.get('product'),
    };
  });
  const [section, setSection] = useState(initialGuestRoute.section);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGov, setSelectedGov] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('default');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedSubCategoryId, setSelectedSubCategoryId] = useState<string>('all');
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(initialGuestRoute.storeId);
  const [gridColumns, setGridColumns] = useState<2 | 3 | 4>(() => getPreferredGridColumns(4));
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [authSheetOpen, setAuthSheetOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingGuestAction | null>(null);
  const [voiceSearchActive, setVoiceSearchActive] = useState(false);
  const voiceRecognitionRef = useRef<GuestSpeechRecognition | null>(null);
  const loadedCatalogSectionsRef = useRef(new Set<string>());
  const inFlightCatalogSectionsRef = useRef(new Set<string>());
  const appliedInitialGuestRouteRef = useRef(false);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [nearbyMapOpen, setNearbyMapOpen] = useState(false);
  const [nearbyFacilities, setNearbyFacilities] = useState<HealthcareFacility[]>([]);
  const [userGeoPoint, setUserGeoPoint] = useState<GeoPoint | null>(null);
  const [nearbyBusy, setNearbyBusy] = useState(false);
  const [roleGuideOpen, setRoleGuideOpen] = useState(false);
  const [roleGuideTab, setRoleGuideTab] = useState<GuideTabId>('current');
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [hubTabRequest, setHubTabRequest] = useState<
    { tab: 'recommended' | 'following' | 'deals' | 'recent'; seq: number } | undefined
  >(undefined);
  const navigateToSection = (next: 'storefront' | 'haraj' | 'real_estate' | 'healthcare' | 'jobs') => {
    setSection(next);
    setSortBy((prev) => (prev === 'nearest' ? 'nearest' : 'default'));
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('section', next);
      if (next !== 'storefront') {
        url.searchParams.delete('store');
        url.searchParams.delete('product');
        setSelectedStoreId(null);
        setSelectedProduct(null);
      }
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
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

  const fetchCatalog = async (
    hasCachedSnapshot = false,
    requestedSection: 'storefront' | 'haraj' | 'real_estate' = 'storefront'
  ) => {
    if (!hasCachedSnapshot) {
      setLoading(true);
    }
    setError(null);
    inFlightCatalogSectionsRef.current.add(requestedSection);
    try {
      const connection = (navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }).connection;
      const useLiteCatalog = Boolean(
        connection?.saveData ||
        connection?.effectiveType === 'slow-2g' ||
        connection?.effectiveType === '2g'
      );
      const params = new URLSearchParams({ sections: requestedSection });
      if (useLiteCatalog) params.set('lite', '1');
      const res = await fetch(`/api/public/catalog?${params.toString()}`);
      if (!res.ok) throw new Error('تعذر تحميل الكتالوج العام');
      const data = (await res.json()) as PublicCatalogPayload;
      setCatalog((prev) => ({
        ...prev,
        ...data,
        categories: data.categories || prev.categories,
        governorates: data.governorates || prev.governorates,
        config: data.config || prev.config,
        stores: requestedSection === 'storefront' ? data.stores || [] : prev.stores || [],
        products: requestedSection === 'storefront' ? data.products || [] : prev.products || [],
        publishedOffers: requestedSection === 'storefront'
          ? data.publishedOffers || []
          : prev.publishedOffers || [],
        harajListings: requestedSection === 'haraj'
          ? data.harajListings || []
          : prev.harajListings || [],
        realEstateAds: requestedSection === 'real_estate'
          ? data.realEstateAds || []
          : prev.realEstateAds || [],
      }));
      loadedCatalogSectionsRef.current.add(requestedSection);
      if (requestedSection === 'storefront') {
        void writeLocalSnapshot(LOCAL_SNAPSHOT_KEYS.publicCatalog, data, 15 * 60 * 1000);
      }
    } catch {
      if (!hasCachedSnapshot) {
        setError('تعذر الاتصال بالسوق حالياً. تحقق من الاتصال وأعد المحاولة.');
      }
    } finally {
      inFlightCatalogSectionsRef.current.delete(requestedSection);
      if (inFlightCatalogSectionsRef.current.size === 0) setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const initialCatalogSection = section === 'storefront' || section === 'haraj' || section === 'real_estate'
      ? section
      : null;
    if (initialCatalogSection === 'storefront') {
      inFlightCatalogSectionsRef.current.add('storefront');
      void (async () => {
        const cached = await readLocalSnapshot<PublicCatalogPayload>(LOCAL_SNAPSHOT_KEYS.publicCatalog);
        if (active && cached?.data) {
          setCatalog(cached.data);
          loadedCatalogSectionsRef.current.add('storefront');
          setLoading(false);
        }
        if (active) void fetchCatalog(Boolean(cached?.data), 'storefront');
      })();
    } else if (initialCatalogSection) {
      void fetchCatalog(false, initialCatalogSection);
    } else {
      setLoading(false);
    }
    trackEngagementEvent('guest_visit', { categoryId: 'entry' });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (section !== 'storefront' && section !== 'haraj' && section !== 'real_estate') return;
    if (
      loadedCatalogSectionsRef.current.has(section) ||
      inFlightCatalogSectionsRef.current.has(section)
    ) {
      return;
    }
    void fetchCatalog(false, section);
  }, [section]);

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
  const resolvedSiteContent = useMemo(
    () => mergeSiteContent(resolvedConfig.siteContent),
    [resolvedConfig.siteContent]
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

  useEffect(() => {
    if (appliedInitialGuestRouteRef.current) return;
    if (initialGuestRoute.productId) {
      const product = products.find((item) => item.id === initialGuestRoute.productId);
      if (!product) return;
      appliedInitialGuestRouteRef.current = true;
      setSection('storefront');
      setSelectedStoreId(product.storeId);
      setSelectedProduct(product);
      return;
    }
    if (initialGuestRoute.storeId) {
      if (!storeById.has(initialGuestRoute.storeId)) return;
      appliedInitialGuestRouteRef.current = true;
      setSection('storefront');
      setSelectedStoreId(initialGuestRoute.storeId);
      return;
    }
    appliedInitialGuestRouteRef.current = true;
  }, [initialGuestRoute, products, storeById]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (selectedStoreId) url.searchParams.set('store', selectedStoreId);
    else url.searchParams.delete('store');
    if (selectedProduct) {
      url.searchParams.set('section', 'storefront');
      url.searchParams.set('store', selectedProduct.storeId);
      url.searchParams.set('product', selectedProduct.id);
      trackEngagementEvent('product_view', {
        productId: selectedProduct.id,
        storeId: selectedProduct.storeId,
      });
    } else {
      url.searchParams.delete('product');
    }
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }, [selectedProduct, selectedStoreId]);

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

  const openAuthPrompt = (
    kind?: ProtectedActionKind,
    labelAr?: string,
    details?: Pick<PendingGuestAction, 'entityType' | 'entityId' | 'payload'>
  ) => {
    if (kind) {
      setPendingAction({ kind, labelAr: labelAr || 'تسجيل الدخول للمتابعة', section, ...details });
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

  const shareGuestProduct = async (product: ProductItem) => {
    const url = new URL(window.location.href);
    url.searchParams.set('section', 'storefront');
    url.searchParams.set('store', product.storeId);
    url.searchParams.set('product', product.id);
    try {
      if (navigator.share) {
        await navigator.share({ title: `${product.title} | كنز اليمن`, url: url.toString() });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(url.toString());
        notifySystem('تم نسخ رابط المنتج للمشاركة.', 'success');
      } else {
        notifySystem(`رابط المنتج: ${url.toString()}`, 'info');
      }
    } catch {
      notifySystem(`رابط المنتج: ${url.toString()}`, 'info');
    }
  };

  const toggleVoiceSearch = () => {
    const currentRecognition = voiceRecognitionRef.current;
    if (currentRecognition) {
      currentRecognition.stop();
      return;
    }

    const speechWindow = window as GuestSpeechRecognitionWindow;
    const SpeechRecognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      notifySystem('الإملاء الصوتي غير مدعوم في هذا المتصفح. يمكنك كتابة البحث.', 'info');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'ar-YE';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results[event.resultIndex]?.[0]?.transcript?.trim();
      if (transcript) {
        setSearchQuery(transcript);
        trackEngagementEvent('search_submit', {
          searchQuery: transcript,
          categoryId: section,
        });
      }
    };
    recognition.onerror = (event) => {
      const message = event.error === 'not-allowed'
        ? 'لم يُسمح باستخدام الميكروفون. تحقق من صلاحيات المتصفح.'
        : 'تعذر التعرف على الصوت. حاول مرة أخرى أو اكتب البحث.';
      notifySystem(message, 'info');
    };
    recognition.onend = () => {
      if (voiceRecognitionRef.current === recognition) {
        voiceRecognitionRef.current = null;
        setVoiceSearchActive(false);
      }
    };

    voiceRecognitionRef.current = recognition;
    setVoiceSearchActive(true);
    try {
      recognition.start();
    } catch {
      voiceRecognitionRef.current = null;
      setVoiceSearchActive(false);
      notifySystem('تعذر بدء الميكروفون. حاول مرة أخرى.', 'info');
    }
  };

  useEffect(() => () => {
    voiceRecognitionRef.current?.stop();
    voiceRecognitionRef.current = null;
  }, []);

  const heroSlides = useMemo<LuxuryHeroSlide[]>(() => {
    const scrollToCatalog = () => {
      document.getElementById('guest-products-section')?.scrollIntoView({ behavior: 'smooth' });
    };
    const scrollToOffers = () => {
      setHubTabRequest({ tab: 'deals', seq: Date.now() });
      document.getElementById('guest-engagement-hub')?.scrollIntoView({ behavior: 'smooth' });
    };
    const baseSlides: LuxuryHeroSlide[] = [
      {
        id: 'slide-main',
        title: resolvedSiteContent.storefrontHeadline || 'كنز اليمن الإلكتروني',
        subtitle:
          resolvedSiteContent.storefrontDescription ||
          'أصالة التراث، جودة الحاضر — تسوّق بثقة مع ضمان كامل.',
        ctaLabel: resolvedSiteContent.storefrontPrimaryCta || 'تصفح الآن',
        image:
          sanitizeSafeMediaUrl(resolvedSiteContent.storefrontHeroImage, LUXURY_HERO_BANNER_IMG) ||
          LUXURY_HERO_BANNER_IMG,
        imagePosition: 'object-left',
        onAction: scrollToCatalog,
      },
      {
        id: 'slide-honey',
        title: 'عسل سدر وبن يمني أصيل',
        subtitle: 'منتجات طبيعية مختارة مباشرة من المزارع والمناحل الموثّقة.',
        ctaLabel: 'استكشف المختارات',
        image: '/src/assets/images/store_sidr_honey_1794956799738.jpg',
        imagePosition: 'object-center',
        onAction: () => {
          setSelectedCategoryId('all');
          setSelectedSubCategoryId('all');
          setSelectedStoreId(null);
          setSearchQuery('عسل');
          scrollToCatalog();
        },
      },
      {
        id: 'slide-mocha',
        title: 'محاصيل البن والمشروبات',
        subtitle: 'تحميص طازج من أجود مزارع اليمن مع توصيل سريع لجميع المحافظات.',
        ctaLabel: 'تسوّق البن',
        image: '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
        imagePosition: 'object-center',
        onAction: () => {
          setSelectedCategoryId('all');
          setSelectedSubCategoryId('all');
          setSelectedStoreId(null);
          setSearchQuery('بن');
          scrollToCatalog();
        },
      },
      {
        id: 'slide-offers',
        title: 'عروض حصرية وخصومات يومية',
        subtitle: 'تابع القصص الحية وعروض الفلاش من المتاجر المعتمدة.',
        ctaLabel: 'شاهد العروض',
        image: '/src/assets/images/cat_yemen_perfume_1797884523899.jpg',
        imagePosition: 'object-center',
        onAction: scrollToOffers,
      },
    ];
    return baseSlides;
  }, [
    resolvedSiteContent.storefrontHeadline,
    resolvedSiteContent.storefrontDescription,
    resolvedSiteContent.storefrontPrimaryCta,
    resolvedSiteContent.storefrontHeroImage,
  ]);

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

  return (
    <div
      dir="rtl"
      data-comprehensive-theme={activeComprehensiveTheme.id}
      data-platform-theme={activeSurfaceTheme.id}
      data-card-style={activeCardStyle.id}
      data-app-shell={activeShellMode.id}
      data-density={uiDensity}
      data-display-fit={resolvedSiteContent.defaultDisplayFit || 'auto_fit'}
      className="min-h-screen kanz-theme-root pb-24 lg:pb-10 transition-colors duration-200"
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
            className="inline-flex items-center gap-2.5 text-right whitespace-nowrap shrink-0 cursor-pointer"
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

          <nav className="hidden md:flex items-center gap-4 lg:gap-6 text-xs lg:text-sm font-semibold text-[#D6CEC0] overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => navigateToSection('storefront')}
              className={`min-h-[40px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'storefront'
                  ? 'border-[#D4AF5A] text-[#FAF6EE]'
                  : 'border-transparent hover:text-[#FAF6EE]'
              }`}
            >
              {PORTAL_LABELS.storefront.full}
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
              {PORTAL_LABELS.healthcare.full}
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
              <span className="hidden sm:inline">دليل التصفح</span>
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
        <div className="max-w-[1520px] mx-auto px-2.5 sm:px-6 pb-2.5 pt-2 flex flex-nowrap items-center gap-1.5 sm:gap-2">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 min-w-0">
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
                className="kanz-light-input w-full min-h-[42px] sm:min-h-[44px] rounded-xl bg-transparent pr-8 sm:pr-9 pl-[64px] sm:pl-[78px] text-xs sm:text-sm text-[#1C1917] placeholder:text-[#8C8478] focus:outline-none truncate"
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
                  onClick={toggleVoiceSearch}
                  aria-label={voiceSearchActive ? 'إيقاف البحث الصوتي' : 'البحث بالصوت'}
                  aria-pressed={voiceSearchActive}
                  title={voiceSearchActive ? 'إيقاف البحث الصوتي' : 'البحث بالصوت'}
                  className={`inline-flex w-7 h-7 sm:w-8 sm:h-8 rounded-lg items-center justify-center shrink-0 cursor-pointer ${voiceSearchActive ? 'text-red-600 bg-red-50' : 'text-[#575046] hover:text-[#C8A24D] hover:bg-stone-100'}`}
                >
                  {voiceSearchActive ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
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

          {/* Integrated Governorate Filter Select + Nearby GPS Locate beside Search & Sort */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative flex items-center shrink-0">
              <MapPin className="w-3.5 h-3.5 text-[#D4AF5A] absolute right-2 sm:right-2.5 pointer-events-none" />
              <select
                data-testid="guest-top-gov-select"
                aria-label="فرز حسب المحافظة"
                value={selectedGov}
                onChange={(e) => setSelectedGov(e.target.value)}
                className="min-h-[42px] sm:min-h-[44px] max-w-[92px] sm:max-w-[160px] rounded-xl border border-[#3B352B] bg-[#221F1B] hover:bg-[#2C2822] text-[#F2ECE1] pr-6 sm:pr-7 pl-1.5 sm:pl-3 text-[11px] sm:text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#C8A24D]"
              >
                <option value="all" className="text-[#121619] bg-white">كل المحافظات</option>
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
              className="min-h-[42px] sm:min-h-[44px] w-[38px] sm:w-auto sm:px-3 rounded-xl border border-[#C8A24D]/45 bg-[#25211A] hover:bg-[#312B22] text-[#E5C97B] text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#C8A24D]"
            >
              <LocateFixed className={`w-3.5 h-3.5 shrink-0 ${nearbyBusy ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline whitespace-nowrap">الأقرب</span>
            </button>
          </div>

          {/* Integrated Single-Row Sort Select */}
          <div className="relative flex items-center shrink-0">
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
              className="min-h-[42px] sm:min-h-[44px] max-w-[84px] sm:max-w-none rounded-xl border border-[#3B352B] bg-[#221F1B] hover:bg-[#2C2822] text-[#F2ECE1] pr-6 sm:pr-8 pl-1.5 sm:pl-3 text-[11px] sm:text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#C8A24D]"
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
              onClick={() => {
                if (section === 'haraj' || section === 'real_estate') {
                  void fetchCatalog(false, section);
                } else if (section === 'storefront') {
                  void fetchCatalog(false, 'storefront');
                }
              }}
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
                  <div key={secId} data-section-id="hero" className="scroll-mt-20">
                    <LuxuryHeroCarousel slides={heroSlides} />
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
              <div className="flex items-start justify-center gap-3 sm:gap-5 w-max min-w-full">
              {/* Exclusive Offers Circle */}
              <button
                type="button"
                data-testid="guest-exclusive-offers-btn"
                onClick={() => {
                  setHubTabRequest({ tab: 'deals', seq: Date.now() });
                  document.getElementById('guest-engagement-hub')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="group w-[72px] sm:w-[86px] shrink-0 snap-start flex flex-col items-center gap-1.5 text-center cursor-pointer"
              >
                <span className="w-[62px] h-[62px] sm:w-[74px] sm:h-[74px] rounded-full p-[3px] border border-[#E6DCCA] bg-white dark:bg-stone-900 group-hover:border-[#C8A24D] transition-colors flex items-center justify-center">
                  <span className="w-full h-full rounded-full bg-gradient-to-br from-[#DFBE6A] to-[#C19A41] flex items-center justify-center text-[#FAF6EE] shadow-xs group-hover:scale-[1.04] transition-transform">
                    <Percent className="w-6 h-6 sm:w-7 sm:h-7 stroke-[2.4]" />
                  </span>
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

              {categories.map((cat, index) => {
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
                        loading={index < 2 ? 'eager' : 'lazy'}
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
                    className="space-y-3.5 scroll-mt-20"
                    aria-label="جميع المنتجات والعروض"
                  >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <h2 className="text-base sm:text-xl font-extrabold text-[#1C1917] dark:text-stone-100 truncate">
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
                <div className="flex items-center gap-3 shrink-0">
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
                    className="inline-flex items-center gap-0.5 text-xs sm:text-sm font-bold text-[#B38E3A] hover:text-[#8C6D22] dark:text-[#D4AF5A] cursor-pointer whitespace-nowrap"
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
                    const tag = getProductEditorialTag(product, store);
                    const displayRating = Number(store?.rating || 4.8).toFixed(1);
                    return (
                      <article
                        key={product.id}
                        className="group cv-auto rounded-2xl border border-[#EAE2D3] dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden flex flex-col hover:border-[#C8A24D]/70 hover:-translate-y-0.5 transition-all duration-150 shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
                      >
                        {cardElements.showImage && (
                          <div
                            onClick={() => setSelectedProduct(product)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedProduct(product);
                              }
                            }}
                            aria-label={`عرض تفاصيل ${product.title}`}
                            className="relative aspect-[4/3] sm:aspect-square w-full bg-[#F8F4ED] dark:bg-stone-950 p-2.5 sm:p-4 overflow-hidden cursor-pointer flex items-center justify-center"
                          >
                            <img
                              src={sanitizeSafeMediaUrl(product.image, FALLBACK_IMG)}
                              alt={product.title}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain rounded-lg transition-transform duration-300 group-hover:scale-105"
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
                                className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-md text-[10px] sm:text-[11px] font-bold shadow-xs ${
                                  tag.tone === 'emerald'
                                    ? 'bg-[#3FA374] text-white'
                                    : 'bg-[#C8A24D] text-white'
                                }`}
                              >
                                {tag.label}
                              </span>
                            )}
                            {cardElements.showSecondaryPrice && hasVariants && (
                              <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-white/95 dark:bg-stone-900/95 text-[#1C1917] dark:text-[#D4AF5A] text-[10px] font-bold border border-[#EAE2D3]">
                                {formatVariantCountLabel(product.variants)}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="p-2.5 sm:p-3.5 flex flex-col flex-1 justify-between gap-2.5 bg-white dark:bg-stone-900">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedProduct(product)}
                              className="text-right flex-1 min-w-0 text-[13px] sm:text-sm font-extrabold text-[#1C1917] dark:text-stone-100 hover:text-[#9A7A2C] dark:hover:text-[#D4AF5A] line-clamp-1 leading-snug cursor-pointer"
                            >
                              {product.title}
                            </button>
                            {cardElements.showRatingOrViews && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold tabular-nums text-[#575046] dark:text-stone-300 shrink-0 mt-0.5">
                                <Star className="w-3 h-3 fill-[#C8A24D] text-[#C8A24D]" />
                                {displayRating}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span className="text-[13px] sm:text-[15px] font-extrabold text-[#1C1917] dark:text-stone-100 tabular-nums whitespace-nowrap">
                              {hasVariants && priceRange.hasRange
                                ? `من ${formatYer(priceRange.min)}`
                                : formatYer(hasVariants ? priceRange.min : product.price)}
                            </span>
                            {cardElements.showQuickAction && (
                              <button
                                type="button"
                                onClick={() => setSelectedProduct(product)}
                                aria-label={hasVariants ? `اختيار أحجام ${product.title}` : `عرض وطلب ${product.title}`}
                                title={hasVariants ? 'الأحجام والأسعار' : 'التفاصيل والطلب'}
                                className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#1D1B18] hover:bg-[#C8A24D] text-white hover:text-[#171614] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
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
                      todayPick={resolvedSiteContent.todayPick}
                      requestedTab={hubTabRequest}
                      products={products}
                      stores={stores}
                      harajCount={harajListings.length}
                      realEstateCount={realEstateAds.length}
                      onSelectProduct={(pid, sid) => {
                        const found = products.find((p) => p.id === pid);
                        if (found) {
                          setSelectedProduct(found);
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
                  <div key={secId} data-section-id="promo_banners">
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
                        className={`cv-auto group rounded-2xl border bg-white dark:bg-stone-900 overflow-hidden flex flex-col transition-all duration-150 hover:-translate-y-0.5 ${
                          isActiveStore
                            ? 'border-[#C8A24D] ring-1 ring-[#C8A24D]/40'
                            : 'border-[#EAE2D3] dark:border-stone-800 hover:border-[#C8A24D]/60'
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
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border-t border-stone-200 dark:border-stone-800 grid grid-cols-6 h-16"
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
          onSwitchProduct={(nextProd) => setSelectedProduct(nextProd)}
          store={storeById.get(selectedProduct.storeId)}
          categories={categories}
          formatPrice={formatYer}
          ctaColor="#B45309"
          onOpenStore={(sid) => {
            setSelectedProduct(null);
            setSelectedStoreId(sid);
            document.getElementById('guest-products-section')?.scrollIntoView({ behavior: 'smooth' });
          }}
          onCheckoutWithProduct={(variant) => {
            const p = selectedProduct;
            trackEngagementEvent('checkout_open', {
              productId: p.id,
              storeId: p.storeId,
            });
            openAuthPrompt(
              'checkout',
              variant ? `إتمام طلب "${p.title}" (${variant.label})` : `إتمام طلب "${p.title}"`,
              {
                entityType: 'product',
                entityId: p.id,
                payload: { storeId: p.storeId, variantId: variant?.id },
              }
            );
          }}
          onShareProduct={() => void shareGuestProduct(selectedProduct)}
          onClose={() => setSelectedProduct(null)}
        />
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
            onAuthSuccess(user, updatedConfig, token, pendingAction);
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
    </div>
  );
};
