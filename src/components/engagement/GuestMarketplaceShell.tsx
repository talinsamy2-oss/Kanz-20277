import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  ChevronLeft,
  ChevronRight,
  Columns3,
  LayoutGrid,
  LogIn,
  MapPin,
  RotateCcw,
  Search,
  ShoppingBag,
  Stethoscope,
  Store,
  Tag,
  X,
} from 'lucide-react';
import type {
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
  resolveCategoryLiveImage,
} from '../../utils/categoryEngine';
import { BentoEngagementHub } from './BentoEngagementHub';
import { GuestAuthSheet } from './GuestAuthModal';
import { AppManualUpdateControl, AppUpdateButton } from '../PWAInstallButton';
import { HealthcareView } from '../HealthcareView';
import { JobsView } from '../JobsView';
import {
  NearbyDiscoveryMapModal,
  type NearbyPlaceItem,
} from '../maps/NearbyDiscoveryMapModal';
import type { HealthcareFacility } from '../../utils/communityHubEngine';
import { buildGoogleMapsDirectionsUrl } from '../../utils/geoLocationEngine';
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

interface PublicCatalogPayload {
  categories?: PlatformCategory[];
  stores?: StoreVendor[];
  products?: ProductItem[];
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
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [gridColumns, setGridColumns] = useState<3 | 4>(() => getPreferredGridColumns(4));
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [authSheetOpen, setAuthSheetOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingGuestAction | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [nearbyMapOpen, setNearbyMapOpen] = useState(false);
  const [nearbyFacilities, setNearbyFacilities] = useState<HealthcareFacility[]>([]);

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

  const handleSetGridColumns = (cols: 3 | 4) => {
    setGridColumns(cols);
    setPreferredGridColumns(cols);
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
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(
    () => getMainCategories(catalog.categories || []),
    [catalog.categories]
  );

  // Preserve the user's top auto-scrolling categories carousel behavior without clipping initial load
  useEffect(() => {
    if (carouselRef.current) {
      carouselRef.current.scrollLeft = 0;
    }
    if (section !== 'storefront' || carouselPaused || categories.length === 0) return;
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
  }, [section, carouselPaused, categories.length]);

  const stores = catalog.stores || [];
  const products = catalog.products || [];
  const harajListings = catalog.harajListings || [];
  const realEstateAds = catalog.realEstateAds || [];
  const resolvedGovernorates = catalog.governorates?.length ? catalog.governorates : governorates;
  const resolvedConfig = catalog.config || config;

  const storeById = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);

  const filteredStores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stores.filter((s) => {
      if (selectedCategory && s.category !== selectedCategory && s.categoryId !== selectedCategory) {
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
  }, [stores, searchQuery, selectedCategory]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedStoreId && p.storeId !== selectedStoreId) {
        return false;
      }
      if (selectedCategory && p.category !== selectedCategory && p.categoryId !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const store = storeById.get(p.storeId);
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (store?.name || '').toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery, selectedCategory, selectedStoreId, storeById]);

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

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 pb-24 lg:pb-10"
      data-testid="guest-marketplace-shell"
    >
      {/* Top 3-Zone Header Contract */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border-b border-stone-200 dark:border-stone-800">
        <div className="max-w-[1520px] mx-auto px-3.5 sm:px-6 h-16 flex items-center justify-between gap-3 lg:gap-6">
          <button
            type="button"
            onClick={() => {
              setSection('storefront');
              setSelectedCategory(null);
              setSelectedStoreId(null);
              setSearchQuery('');
            }}
            className="text-lg font-extrabold tracking-tight text-amber-800 dark:text-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            كنز اليمن
          </button>

          <nav className="hidden md:flex items-center gap-3.5 lg:gap-6 text-xs lg:text-sm font-semibold text-stone-600 dark:text-stone-300 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSection('storefront')}
              className={`min-h-[40px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'storefront'
                  ? 'border-amber-700 text-stone-900 dark:text-stone-100'
                  : 'border-transparent hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              {PORTAL_LABELS.storefront.full}
            </button>
            <button
              type="button"
              onClick={() => setSection('haraj')}
              className={`min-h-[40px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'haraj'
                  ? 'border-amber-700 text-stone-900 dark:text-stone-100'
                  : 'border-transparent hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              {PORTAL_LABELS.haraj.full}
            </button>
            <button
              type="button"
              onClick={() => setSection('real_estate')}
              className={`min-h-[40px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'real_estate'
                  ? 'border-amber-700 text-stone-900 dark:text-stone-100'
                  : 'border-transparent hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              {PORTAL_LABELS.realEstate.full}
            </button>
            <button
              type="button"
              data-testid="guest-nav-healthcare"
              onClick={() => setSection('healthcare')}
              className={`min-h-[40px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'healthcare'
                  ? 'border-amber-700 text-stone-900 dark:text-stone-100'
                  : 'border-transparent hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              {PORTAL_LABELS.healthcare.full}
            </button>
            <button
              type="button"
              data-testid="guest-nav-jobs"
              onClick={() => setSection('jobs')}
              className={`min-h-[40px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'jobs'
                  ? 'border-amber-700 text-stone-900 dark:text-stone-100'
                  : 'border-transparent hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              {PORTAL_LABELS.jobs.full}
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <AppUpdateButton compactMobile />
            <button
              type="button"
              onClick={() => openAuthPrompt()}
              data-testid="guest-login-btn"
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white px-4 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>دخول / حسابي</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1520px] mx-auto px-3.5 sm:px-6 pt-4 space-y-5">
        {/* Search Row + External Reset Sort Control (Marketplace sections only) */}
        {(section === 'storefront' || section === 'haraj' || section === 'real_estate') && (
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 min-w-[240px]">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  section === 'storefront'
                    ? 'ابحث عن منتج، متجر، عسل، بن يمني...'
                    : section === 'haraj'
                      ? 'ابحث في إعلانات الحراج...'
                      : 'ابحث عن شقة، أرض، محل تجاري...'
                }
                aria-label="بحث في السوق"
                className="w-full min-h-[46px] rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 pr-10 pl-4 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => openAuthPrompt('save_search', `حفظ البحث "${searchQuery.trim()}" وتفعيل التنبيهات`)}
                className="min-h-[46px] rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3.5 text-xs font-semibold text-amber-800 dark:text-amber-400 hover:bg-stone-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                احفظ البحث
              </button>
            )}
          </form>
          {(Boolean(searchQuery.trim()) || Boolean(selectedCategory) || Boolean(selectedStoreId)) && (
            <button
              type="button"
              data-testid="guest-reset-filters-btn"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory(null);
                setSelectedStoreId(null);
              }}
              aria-label="إعادة ضبط الفرز"
              className="min-h-[46px] inline-flex items-center justify-center gap-1.5 px-3.5 rounded-2xl border text-xs font-bold whitespace-nowrap transition-colors shrink-0 bg-amber-700 border-amber-700 text-white hover:bg-amber-800 cursor-pointer shadow-xs"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>إعادة ضبط الفرز</span>
            </button>
          )}
        </div>
        )}

        {/* Top Auto-Scrolling Categories Photo Carousel (Storefront) */}
        {section === 'storefront' && categories.length > 0 && (
          <section
            className="relative rounded-2xl bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 p-3 sm:p-4"
            aria-label="شريط الأقسام والأنشطة الرئيسية"
            onMouseEnter={() => setCarouselPaused(true)}
            onMouseLeave={() => setCarouselPaused(false)}
            onTouchStart={() => setCarouselPaused(true)}
            onTouchEnd={() => setCarouselPaused(false)}
            data-testid="guest-categories-carousel"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-baseline gap-2 min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100 truncate">
                  الأقسام والأنشطة الرئيسية
                </h2>
                <span className="hidden sm:inline text-xs text-stone-500 dark:text-stone-400 tabular-nums whitespace-nowrap">
                  ({categories.length} قسم)
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  aria-label="تمرير الأقسام لليمين"
                  onClick={() => carouselRef.current?.scrollBy({ left: 260, behavior: 'smooth' })}
                  className="w-8 h-8 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200 flex items-center justify-center hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="تمرير الأقسام لليسار"
                  onClick={() => carouselRef.current?.scrollBy({ left: -260, behavior: 'smooth' })}
                  className="w-8 h-8 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-200 flex items-center justify-center hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div
              ref={carouselRef}
              dir="rtl"
              className="flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto overscroll-x-contain scroll-px-1 snap-x snap-mandatory pb-1 no-scrollbar"
            >
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                aria-pressed={selectedCategory === null}
                className={`group w-[112px] sm:w-[136px] lg:w-[148px] shrink-0 snap-start rounded-xl overflow-hidden border transition-all flex flex-col items-stretch text-center cursor-pointer ${
                  selectedCategory === null
                    ? 'border-amber-700 ring-1 ring-amber-700 bg-amber-50/70 dark:bg-amber-950/30'
                    : 'border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900 hover:border-amber-600/50'
                }`}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-stone-100 dark:bg-stone-800 shrink-0">
                  <img
                    src={HERO_ALL_CATEGORIES_IMG}
                    alt=""
                    className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                    loading="eager"
                  />
                </div>
                <div className="flex-1 min-h-[46px] px-2 py-2 flex items-center justify-center">
                  <span
                    className={`text-[12px] sm:text-[13px] font-bold leading-[1.35] line-clamp-2 ${
                      selectedCategory === null
                        ? 'text-amber-900 dark:text-amber-300'
                        : 'text-stone-900 dark:text-stone-100'
                    }`}
                  >
                    كافة الأقسام
                  </span>
                </div>
              </button>
              {categories.map((cat) => {
                const active = selectedCategory === cat.name || selectedCategory === cat.id;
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
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedCategory(active ? null : cat.name);
                      trackEngagementEvent('category_view', { categoryId: cat.id });
                    }}
                    className={`group w-[112px] sm:w-[136px] lg:w-[148px] shrink-0 snap-start rounded-xl overflow-hidden border transition-all flex flex-col items-stretch text-center cursor-pointer ${
                      active
                        ? 'border-amber-700 ring-1 ring-amber-700 bg-amber-50/70 dark:bg-amber-950/30'
                        : 'border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900 hover:border-amber-600/50'
                    }`}
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-stone-100 dark:bg-stone-800 shrink-0">
                      <img
                        src={liveImg}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                        loading="eager"
                        onError={(e) => {
                          const target = e.currentTarget;
                          if (target.src !== DEFAULT_CATEGORY_FALLBACK_IMAGE) {
                            target.src = DEFAULT_CATEGORY_FALLBACK_IMAGE;
                          }
                        }}
                      />
                    </div>
                    <div className="flex-1 min-h-[46px] px-2 py-2 flex items-center justify-center">
                      <span
                        className={`text-[12px] sm:text-[13px] font-bold leading-[1.35] line-clamp-2 ${
                          active
                            ? 'text-amber-900 dark:text-amber-300'
                            : 'text-stone-900 dark:text-stone-100'
                        }`}
                      >
                        {formattedName}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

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

        {/* Storefront View with Modern Bento Engagement Hub */}
        {section === 'storefront' && (
          <div className="space-y-7">
            <BentoEngagementHub
              isGuest
              gridColumns={gridColumns}
              todayPick={config.siteContent?.todayPick}
              products={products}
              stores={stores}
              harajCount={harajListings.length}
              realEstateCount={realEstateAds.length}
              onSelectProduct={(pid) => {
                const found = products.find((p) => p.id === pid);
                if (found) setSelectedProduct(found);
              }}
              onSelectStore={(sid) => {
                setSelectedStoreId(sid);
                document.getElementById('guest-products-section')?.scrollIntoView({ behavior: 'smooth' });
              }}
              onNavigateSection={(sec) => setSection(sec)}
              onRequireAuth={(kind, labelAr) => openAuthPrompt(kind, labelAr)}
              formatPrice={formatYer}
            />

            {/* Featured Stores & Services Showcase (3 or 4 per row) */}
            <section className="space-y-3.5 scroll-mt-20" aria-label="المتاجر والخدمات المعتمدة" data-testid="guest-stores-section">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100">
                    {selectedCategory
                      ? `متاجر قسم: ${formatCategoryLabel(selectedCategory)}`
                      : 'المتاجر والخدمات المعتمدة'}
                  </h2>
                  <p className="text-xs text-stone-500 tabular-nums mt-0.5">
                    {filteredStores.length} متجر وخدمة · اضغط على أي متجر لتصفية منتجاته
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="guest-open-nearby-map"
                    onClick={handleOpenNearbyMap}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>الخريطة والقريب مني</span>
                  </button>

                  {/* Desktop 3 / 4 Columns Switcher */}
                  <div
                    className="hidden lg:inline-flex items-center gap-1 p-1 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700"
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
                        ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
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
                        ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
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
                  className={`grid grid-cols-2 md:grid-cols-3 ${
                    gridColumns === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
                  } gap-2.5 sm:gap-3.5 lg:gap-4`}
                >
                  {Array.from({ length: gridColumns }).map((_, i) => (
                    <div key={i} className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 h-60 animate-pulse" />
                  ))}
                </div>
              ) : filteredStores.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 p-6 text-center text-sm text-stone-500">
                  لا توجد متاجر مطابقة لخيارات البحث الحالية.
                </div>
              ) : (
                <div
                  data-testid="guest-stores-grid"
                  className={`grid grid-cols-2 md:grid-cols-3 ${
                    gridColumns === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
                  } gap-2.5 sm:gap-3.5 lg:gap-4`}
                >
                  {filteredStores.map((store) => {
                    const isActiveStore = selectedStoreId === store.id;
                    const roleLabel = store.vendorType === 'craftsman' ? 'خدمات مهنية' : 'متجر';
                    return (
                      <article
                        key={store.id}
                        className={`group rounded-2xl border bg-white dark:bg-stone-900 overflow-hidden flex flex-col transition-all duration-150 hover:-translate-y-0.5 ${
                          isActiveStore
                            ? 'border-amber-600 ring-1 ring-amber-600/30'
                            : 'border-stone-200/80 dark:border-stone-800 hover:border-amber-600/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStoreId(isActiveStore ? null : store.id);
                            if (!isActiveStore) {
                              document.getElementById('guest-products-section')?.scrollIntoView({ behavior: 'smooth' });
                            }
                          }}
                          className="relative aspect-[4/3] w-full bg-stone-100 dark:bg-stone-800 overflow-hidden text-right cursor-pointer"
                        >
                          <img
                            src={store.image || FALLBACK_IMG}
                            alt={formatStoreName(store.name)}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG;
                            }}
                          />
                          <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/70 to-transparent pointer-events-none" />
                          <span className="absolute bottom-2 right-2.5 text-[11px] font-semibold text-white pointer-events-none">
                            {store.isOpen ? 'مفتوح الآن' : 'مغلق مؤقتاً'}
                          </span>
                        </button>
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
                            <div className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center gap-1 truncate">
                              {store.verified && (
                                <BadgeCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                              )}
                              <span className="truncate">
                                {roleLabel} · {store.governorate}
                              </span>
                            </div>
                            <h3 className="text-[13px] sm:text-sm font-bold text-stone-900 dark:text-stone-100 line-clamp-1 group-hover:text-amber-800 dark:group-hover:text-amber-400 transition-colors">
                              {formatStoreName(store.name)}
                            </h3>
                            <p className="text-[11px] text-amber-800 dark:text-amber-400 font-medium truncate">
                              {formatCategoryLabel(store.category)}
                            </p>
                          </button>
                          <div className="pt-2 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between gap-2 text-[11px] sm:text-xs">
                            <span className="font-semibold tabular-nums text-stone-800 dark:text-stone-200">
                              ★ {Number(store.rating || 0).toFixed(1)}
                            </span>
                            <div className="flex items-center gap-2">
                              {typeof store.lat === 'number' && typeof store.lng === 'number' && (
                                <a
                                  href={buildGoogleMapsDirectionsUrl(store.lat, store.lng)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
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
                                className="font-semibold text-amber-800 dark:text-amber-400 whitespace-nowrap cursor-pointer hover:underline"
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

            {/* Full Catalog Grid (3 or 4 per row) */}
            <section
              id="guest-products-section"
              className="space-y-3.5 scroll-mt-20"
              aria-label="جميع المنتجات والعروض"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100">
                    {activeFilterStore
                      ? `منتجات: ${formatStoreName(activeFilterStore.name)}`
                      : selectedCategory
                        ? `منتجات قسم: ${formatCategoryLabel(selectedCategory)}`
                        : 'أحدث منتجات السوق'}
                  </h2>
                  {activeFilterStore && (
                    <button
                      type="button"
                      onClick={() => setSelectedStoreId(null)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-200 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      <span>عرض كل المتاجر</span>
                    </button>
                  )}
                </div>
                <span className="text-xs text-stone-500 tabular-nums">
                  {filteredProducts.length} منتج
                </span>
              </div>

              {loading && products.length === 0 ? (
                <div
                  className={`grid grid-cols-2 md:grid-cols-3 ${
                    gridColumns === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
                  } gap-2.5 sm:gap-3.5 lg:gap-4`}
                >
                  {Array.from({ length: gridColumns }).map((_, i) => (
                    <div key={i} className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 h-64 animate-pulse" />
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 p-8 text-center text-sm text-stone-500">
                  لا توجد منتجات مطابقة لبحثك حالياً.
                </div>
              ) : (
                <div
                  data-testid="guest-products-grid"
                  className={`grid grid-cols-2 md:grid-cols-3 ${
                    gridColumns === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
                  } gap-2.5 sm:gap-3.5 lg:gap-4`}
                >
                  {filteredProducts.map((product) => {
                    const store = storeById.get(product.storeId);
                    return (
                      <article
                        key={product.id}
                        className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden flex flex-col hover:-translate-y-0.5 transition-transform duration-150"
                      >
                        <img
                          src={product.image || FALLBACK_IMG}
                          alt={product.title}
                          referrerPolicy="no-referrer"
                          onClick={() => setSelectedProduct(product)}
                          className="aspect-[4/3] w-full object-cover bg-stone-100 dark:bg-stone-800 cursor-pointer"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG;
                          }}
                        />
                        <div className="p-2.5 sm:p-3.5 flex flex-col flex-1 justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="text-[11px] text-stone-500 truncate">
                              {store ? formatStoreName(store.name) : 'متجر كنز'} · {formatCategoryLabel(product.category)}
                            </div>
                            <h3 className="text-[13px] sm:text-sm font-bold text-stone-900 dark:text-stone-100 line-clamp-2 sm:line-clamp-1 leading-snug">
                              {product.title}
                            </h3>
                          </div>
                          <div className="flex flex-col min-[460px]:flex-row min-[460px]:items-center min-[460px]:justify-between gap-1.5 pt-2 border-t border-stone-100 dark:border-stone-800">
                            <span className="text-[13px] sm:text-sm font-bold tabular-nums whitespace-nowrap">
                              {formatYer(product.price)}
                            </span>
                            <button
                              type="button"
                              onClick={() => setSelectedProduct(product)}
                              className="w-full min-[460px]:w-auto min-h-[36px] px-2.5 sm:px-3 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-amber-700 hover:text-white text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                            >
                              اطلب الآن
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Guest Haraj Section */}
        {section === 'haraj' && (
          <section className="space-y-5" aria-label="سوق الحراج" data-testid="guest-haraj-view">
            <div className="rounded-2xl bg-gradient-to-l from-[#0E171D] via-[#0B2E26] to-[#0E7C5B] text-white p-5 sm:p-7 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Tag className="w-4 h-4" />
                  <span>سوق الحراج المباشر في كنز اليمن</span>
                </div>
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold leading-tight text-balance">
                  بيع وشراء مباشر بين المستخدمين بكل ثقة
                </h1>
                <p className="text-xs sm:text-sm text-emerald-50/90 leading-relaxed">
                  سيارات، جوالات، طاقة شمسية، أثاث منزلي، ومعدات مهنية في جميع المحافظات اليمنية مع تفاوض مباشر وإمكانية حفظ المبلغ بالضمان.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-semibold text-amber-100 tabular-nums">
                  <span>{filteredHaraj.length} إعلان نشط</span>
                  <span aria-hidden="true" className="text-white/40">·</span>
                  <span>فحص قبل التسليم</span>
                  <span aria-hidden="true" className="text-white/40">·</span>
                  <span>تغطية 22 محافظة</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openAuthPrompt('post_haraj', 'نشر إعلان في الحراج')}
                className="min-h-[46px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#121619] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer shadow-xs whitespace-nowrap"
              >
                + أضف إعلان حراج
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {['سيارات', 'جوالات', 'طاقة شمسية', 'أثاث', 'لابتوب'].map((kw) => (
                <button
                  key={kw}
                  type="button"
                  onClick={() => setSearchQuery(searchQuery === kw ? '' : kw)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    searchQuery === kw
                      ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                      : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:border-[#0E7C5B]/50'
                  }`}
                >
                  {kw}
                </button>
              ))}
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="min-h-[38px] px-3 rounded-xl text-xs font-semibold text-amber-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  عرض الكل
                </button>
              )}
            </div>

            {filteredHaraj.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 sm:p-12 text-center space-y-4">
                <Tag className="w-8 h-8 mx-auto text-[#0E7C5B]" />
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                    {searchQuery ? 'لا توجد إعلانات مطابقة لبحثك حالياً' : 'سوق الحراج جاهز لاستقبال أول إعلان'}
                  </h2>
                  <p className="text-xs sm:text-sm text-stone-500 max-w-md mx-auto leading-relaxed">
                    {searchQuery
                      ? 'جرّب مسح البحث أو اختيار تصنيف آخر، أو أضف طلبك أو سلعتك للبيع مباشرة.'
                      : 'انشر سيارتك، هاتفك، أو معداتك مجاناً ووصلها لآلاف المشترين الموثقين في محافظتك.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => openAuthPrompt('post_haraj', 'نشر إعلان في الحراج')}
                    className="min-h-[42px] px-5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer"
                  >
                    + نشر إعلان الآن
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSection('storefront');
                    }}
                    className="min-h-[42px] px-5 rounded-xl border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 text-xs font-semibold hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer"
                  >
                    تصفح المتاجر المعتمدة
                  </button>
                </div>
              </div>
            ) : (
              <div
                className={`grid grid-cols-2 md:grid-cols-3 ${
                  gridColumns === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
                } gap-2.5 sm:gap-3.5 lg:gap-4`}
              >
                {filteredHaraj.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden flex flex-col hover:border-[#0E7C5B]/50 transition-colors"
                  >
                    <img
                      src={item.images?.[0] || FALLBACK_IMG}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="aspect-[4/3] w-full object-cover bg-stone-100"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG;
                      }}
                    />
                    <div className="p-4 flex flex-col flex-1 justify-between gap-2.5">
                      <div>
                        <div className="text-[11px] text-stone-500 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#0E7C5B]" />
                          <span>{item.governorate} · {item.district}</span>
                        </div>
                        <h3 className="mt-1 text-sm font-bold line-clamp-1">{item.title}</h3>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                        <span className="text-sm font-bold text-[#0E7C5B] dark:text-emerald-400 tabular-nums whitespace-nowrap">
                          {formatYer(item.price)}
                        </span>
                        <button
                          type="button"
                          onClick={() => openAuthPrompt('message_seller', `التفاوض حول "${item.title}"`)}
                          className="min-h-[40px] px-3 rounded-lg bg-stone-100 dark:bg-stone-800 text-xs font-semibold hover:bg-[#0E7C5B] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                        >
                          تفاوض ←
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Guest Real Estate Section */}
        {section === 'real_estate' && (
          <section className="space-y-5" aria-label="سوق العقارات" data-testid="guest-real-estate-view">
            <div className="rounded-2xl bg-gradient-to-l from-[#0E171D] via-[#0B2E26] to-[#0E7C5B] text-white p-5 sm:p-7 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Building2 className="w-4 h-4" />
                  <span>بوابة العقارات الموثّقة في كنز اليمن</span>
                </div>
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold leading-tight text-balance">
                  شقق، أراضٍ، فلل، ومحلات تجارية في جميع المحافظات
                </h1>
                <p className="text-xs sm:text-sm text-emerald-50/90 leading-relaxed">
                  استعرض عروض البيع والإيجار مع المساحة والموقع الجغرافي والتواصل المباشر مع الملاك والمكاتب العقارية المعتمدة.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-semibold text-amber-100 tabular-nums">
                  <span>{filteredRealEstate.length} عقار معروض حالياً</span>
                  <span aria-hidden="true" className="text-white/40">·</span>
                  <span>مواقع جغرافية واضحة</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openAuthPrompt('post_real_estate', 'إضافة إعلان عقاري')}
                className="min-h-[46px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#121619] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer shadow-xs whitespace-nowrap"
              >
                + أضف عقار
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {['شقة', 'أرض', 'فيلا', 'محل', 'مخزن'].map((kw) => (
                <button
                  key={kw}
                  type="button"
                  onClick={() => setSearchQuery(searchQuery === kw ? '' : kw)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    searchQuery === kw
                      ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                      : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:border-[#0E7C5B]/50'
                  }`}
                >
                  {kw}
                </button>
              ))}
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="min-h-[38px] px-3 rounded-xl text-xs font-semibold text-amber-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  عرض الكل
                </button>
              )}
            </div>

            {filteredRealEstate.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 sm:p-12 text-center space-y-4">
                <Building2 className="w-8 h-8 mx-auto text-[#0E7C5B]" />
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                    لا توجد إعلانات عقارية مطابقة حالياً
                  </h2>
                  <p className="text-xs sm:text-sm text-stone-500 max-w-md mx-auto leading-relaxed">
                    جرّب البحث بنوع عقار آخر أو أضف عرضك العقاري ليظهر للباحثين عن الشراء أو الإيجار.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openAuthPrompt('post_real_estate', 'إضافة إعلان عقاري')}
                  className="min-h-[42px] px-5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer"
                >
                  + إضافة إعلان عقاري
                </button>
              </div>
            ) : (
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 ${
                  gridColumns === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
                } gap-3 sm:gap-4`}
              >
                {filteredRealEstate.map((ad) => {
                  const currencyLabel =
                    !ad.currency || ad.currency === 'YER'
                      ? 'ر.ي'
                      : ad.currency === 'SAR'
                        ? 'ر.س'
                        : ad.currency === 'USD'
                          ? '$'
                          : ad.currency;
                  return (
                    <article
                      key={ad.id}
                      className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden flex flex-col hover:border-[#0E7C5B]/50 transition-colors"
                    >
                      <img
                        src={ad.images?.[0] || FALLBACK_IMG}
                        alt={ad.title}
                        referrerPolicy="no-referrer"
                        className="aspect-[4/3] w-full object-cover bg-stone-100"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG;
                        }}
                      />
                      <div className="p-4 flex flex-col flex-1 justify-between gap-2.5">
                        <div className="space-y-1">
                          <div className="text-[11px] text-stone-500 flex flex-wrap items-center gap-1.5">
                            <MapPin className="w-3 h-3 text-[#0E7C5B] shrink-0" />
                            <span>{ad.governorate} · {ad.district}</span>
                            {ad.areaSquareMeters ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{ad.areaSquareMeters} م²</span>
                              </>
                            ) : null}
                          </div>
                          <h3 className="text-sm font-bold line-clamp-1">{ad.title}</h3>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                          <span className="text-sm font-bold text-[#0E7C5B] dark:text-emerald-400 tabular-nums whitespace-nowrap">
                            {Math.round(ad.price).toLocaleString('en-US')} {currencyLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => openAuthPrompt('message_seller', `التواصل حول "${ad.title}"`)}
                            className="min-h-[40px] px-3 rounded-lg bg-stone-100 dark:bg-stone-800 text-xs font-semibold hover:bg-[#0E7C5B] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                          >
                            تواصل ←
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
        {section === 'healthcare' && (
          <div className="-mx-3.5 sm:-mx-6 -mt-4">
            <HealthcareView
              currentUser={null}
              governorates={resolvedGovernorates}
              mapsApiKey={mapsApiKey}
              onOpenAuth={() => openAuthPrompt('checkout', 'تسجيل الدخول لحجز موعد أو إضافة منشأة طبية')}
            />
          </div>
        )}

        {section === 'jobs' && (
          <div className="-mx-3.5 sm:-mx-6 -mt-4">
            <JobsView
              currentUser={null}
              governorates={resolvedGovernorates}
              onOpenAuth={() => openAuthPrompt('checkout', 'تسجيل الدخول للتقديم على الوظيفة أو نشر إعلان')}
            />
          </div>
        )}

        <div className="pt-2 pb-2">
          <AppManualUpdateControl mode="card" compact />
        </div>
      </main>

      {/* Mobile Fixed Bottom Nav (<= 64px height) */}
      <nav
        aria-label="التنقل السفلي للضيف"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border-t border-stone-200 dark:border-stone-800 grid grid-cols-6 h-16"
      >
        <button
          type="button"
          onClick={() => setSection('storefront')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            section === 'storefront' ? 'text-amber-700 dark:text-amber-400' : 'text-stone-500'
          }`}
        >
          <Store className="w-4 h-4" />
          <span className="truncate max-w-full px-0.5">{PORTAL_LABELS.storefront.short}</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('haraj')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            section === 'haraj' ? 'text-amber-700 dark:text-amber-400' : 'text-stone-500'
          }`}
        >
          <Tag className="w-4 h-4" />
          <span className="truncate max-w-full px-0.5">حراج</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('real_estate')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            section === 'real_estate' ? 'text-amber-700 dark:text-amber-400' : 'text-stone-500'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span className="truncate max-w-full px-0.5">{PORTAL_LABELS.realEstate.short}</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('healthcare')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            section === 'healthcare' ? 'text-emerald-700 dark:text-emerald-400' : 'text-stone-500'
          }`}
        >
          <Stethoscope className="w-4 h-4" />
          <span className="truncate max-w-full px-0.5">{PORTAL_LABELS.healthcare.short}</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('jobs')}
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

      {/* Guest Product Quick View Modal */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            className="w-full max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-[16/10] max-h-[42dvh] w-full bg-stone-100 shrink-0">
              <img
                src={selectedProduct.image || FALLBACK_IMG}
                alt={selectedProduct.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG;
                }}
              />
              <button
                type="button"
                aria-label="إغلاق المعاينة"
                onClick={() => setSelectedProduct(null)}
                className="absolute top-3 left-3 min-w-[44px] min-h-[44px] rounded-full bg-black/50 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1 min-h-0 overscroll-contain kanz-safe-bottom">
              <div className="text-xs text-stone-500">
                {formatStoreName(storeById.get(selectedProduct.storeId)?.name || 'متجر كنز')} · {formatCategoryLabel(selectedProduct.category)}
              </div>
              <h3 className="text-lg font-bold">{selectedProduct.title}</h3>
              <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                {selectedProduct.description || 'منتج متوفر للطلب عبر كنز اليمن مع ضمان التوصيل الآمن.'}
              </p>
              <div className="flex items-center justify-between pt-2">
                <span className="text-xl font-extrabold text-amber-800 dark:text-amber-400 tabular-nums">
                  {formatYer(selectedProduct.price)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const p = selectedProduct;
                    setSelectedProduct(null);
                    openAuthPrompt('checkout', `إتمام طلب "${p.title}"`);
                  }}
                  className="min-h-[46px] inline-flex items-center gap-2 px-5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>سجّل لإتمام الطلب</span>
                </button>
              </div>
            </div>
          </div>
        </div>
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

      <NearbyDiscoveryMapModal
        isOpen={nearbyMapOpen}
        onClose={() => setNearbyMapOpen(false)}
        apiKey={mapsApiKey}
        defaultFilter="all"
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
    </div>
  );
};
