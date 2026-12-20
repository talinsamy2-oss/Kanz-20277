import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  LogIn,
  MapPin,
  Search,
  ShoppingBag,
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
import { getMainCategories } from '../../utils/categoryEngine';
import { BentoEngagementHub } from './BentoEngagementHub';
import { GuestAuthSheet } from './GuestAuthModal';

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
  onAuthSuccess: (user: PlatformUser, updatedConfig?: CommissionConfig, token?: string) => void;
  AuthGatewayComponent: React.ComponentType<{
    governorates: YemenGovernorate[];
    config: CommissionConfig;
    onLoginSuccess: (user: PlatformUser, updatedConfig?: CommissionConfig, token?: string) => void;
    onRegisterSuccess: (user: PlatformUser, token?: string) => void;
  }>;
}

const FALLBACK_IMG = '/src/assets/images/store_mocha_coffee_1794956799801.jpg';

const formatYer = (value: number) => `${Math.round(Number(value || 0)).toLocaleString('en-US')} ر.ي`;

export const GuestMarketplaceShell: React.FC<GuestMarketplaceShellProps> = ({
  governorates,
  config,
  onAuthSuccess,
  AuthGatewayComponent,
}) => {
  const [catalog, setCatalog] = useState<PublicCatalogPayload>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<'storefront' | 'haraj' | 'real_estate'>('storefront');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [authSheetOpen, setAuthSheetOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingGuestAction | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [carouselPaused, setCarouselPaused] = useState(false);

  const fetchCatalog = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/public/catalog?sections=all');
      if (!res.ok) throw new Error('تعذر تحميل الكتالوج العام');
      const data = (await res.json()) as PublicCatalogPayload;
      setCatalog(data);
    } catch {
      setError('تعذر الاتصال بالسوق حالياً. تحقق من الاتصال وأعد المحاولة.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchCatalog();
    trackEngagementEvent('guest_visit', { categoryId: 'entry' });
  }, []);

  const categories = useMemo(
    () => getMainCategories(catalog.categories || []),
    [catalog.categories]
  );

  // Preserve the user's top auto-scrolling categories carousel behavior
  useEffect(() => {
    if (section !== 'storefront' || carouselPaused || categories.length === 0) return;
    const id = window.setInterval(() => {
      const el = carouselRef.current;
      if (!el) return;
      if (Math.abs(el.scrollLeft) >= el.scrollWidth - el.clientWidth - 20) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: -240, behavior: 'smooth' });
      }
    }, 3200);
    return () => window.clearInterval(id);
  }, [section, carouselPaused, categories.length]);

  const stores = catalog.stores || [];
  const products = catalog.products || [];
  const harajListings = catalog.harajListings || [];
  const realEstateAds = catalog.realEstateAds || [];
  const resolvedGovernorates = catalog.governorates?.length ? catalog.governorates : governorates;
  const resolvedConfig = catalog.config || config;

  const storeById = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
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
  }, [products, searchQuery, selectedCategory, storeById]);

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
        <div className="max-w-[1380px] mx-auto px-3.5 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => {
              setSection('storefront');
              setSelectedCategory(null);
              setSearchQuery('');
            }}
            className="text-lg font-extrabold tracking-tight text-amber-800 dark:text-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            كنز اليمن
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-stone-600 dark:text-stone-300">
            <button
              type="button"
              onClick={() => setSection('storefront')}
              className={`min-h-[40px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'storefront'
                  ? 'border-amber-700 text-stone-900 dark:text-stone-100'
                  : 'border-transparent hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              السوق والمتاجر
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
              الحراج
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
              العقارات
            </button>
          </nav>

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
      </header>

      <main className="max-w-[1380px] mx-auto px-3.5 sm:px-6 pt-4 space-y-5">
        {/* Search Row */}
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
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

        {/* Top Auto-Scrolling Categories Carousel (Storefront) */}
        {section === 'storefront' && categories.length > 0 && (
          <div
            className="relative"
            onMouseEnter={() => setCarouselPaused(true)}
            onMouseLeave={() => setCarouselPaused(false)}
            onTouchStart={() => setCarouselPaused(true)}
            onTouchEnd={() => setCarouselPaused(false)}
            data-testid="guest-categories-carousel"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-stone-600 dark:text-stone-400">
                الأقسام والأنشطة الرئيسية
              </span>
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="تمرير الأقسام لليمين"
                  onClick={() => carouselRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
                  className="w-9 h-9 rounded-full border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 flex items-center justify-center hover:bg-stone-100 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="تمرير الأقسام لليسار"
                  onClick={() => carouselRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
                  className="w-9 h-9 rounded-full border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 flex items-center justify-center hover:bg-stone-100 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div ref={carouselRef} className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedCategory === null
                    ? 'bg-stone-900 dark:bg-amber-700 text-white border-transparent'
                    : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300'
                }`}
              >
                الكل
              </button>
              {categories.map((cat) => {
                const active = selectedCategory === cat.name || selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(active ? null : cat.name);
                      trackEngagementEvent('category_view', { categoryId: cat.id });
                    }}
                    className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-700 text-white border-transparent'
                        : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-200 hover:border-amber-600/50'
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>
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
              products={products}
              stores={stores}
              harajCount={harajListings.length}
              realEstateCount={realEstateAds.length}
              onSelectProduct={(pid) => {
                const found = products.find((p) => p.id === pid);
                if (found) setSelectedProduct(found);
              }}
              onNavigateSection={(sec) => setSection(sec)}
              onRequireAuth={(kind, labelAr) => openAuthPrompt(kind, labelAr)}
              formatPrice={formatYer}
            />

            {/* Full Catalog Grid */}
            <section className="space-y-3.5" aria-label="جميع المنتجات والعروض">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100">
                  {selectedCategory ? `منتجات قسم: ${selectedCategory}` : 'أحدث منتجات السوق'}
                </h2>
                <span className="text-xs text-stone-500 tabular-nums">
                  {filteredProducts.length} منتج
                </span>
              </div>

              {loading && products.length === 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 h-64 animate-pulse" />
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 p-8 text-center text-sm text-stone-500">
                  لا توجد منتجات مطابقة لبحثك حالياً.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
                        <div className="p-3.5 flex flex-col flex-1 justify-between gap-2.5">
                          <div>
                            <div className="text-[11px] text-stone-500 truncate">
                              {store?.name || 'متجر كنز'} · {product.category}
                            </div>
                            <h3 className="mt-1 text-sm font-bold text-stone-900 dark:text-stone-100 line-clamp-1">
                              {product.title}
                            </h3>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                            <span className="text-sm font-bold tabular-nums">{formatYer(product.price)}</span>
                            <button
                              type="button"
                              onClick={() => setSelectedProduct(product)}
                              className="min-h-[38px] px-3 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-amber-700 hover:text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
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
          <section className="space-y-4" aria-label="سوق الحراج" data-testid="guest-haraj-view">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg sm:text-xl font-bold">سوق الحراج المباشر</h1>
                <p className="text-xs text-stone-500">تصفّح الإعلانات بحرية · سجّل دخولك عند التفاوض أو النشر</p>
              </div>
              <button
                type="button"
                onClick={() => openAuthPrompt('post_haraj', 'نشر إعلان في الحراج')}
                className="min-h-[44px] px-4 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                + أضف إعلان حراج
              </button>
            </div>
            {filteredHaraj.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 p-10 text-center space-y-2">
                <Tag className="w-7 h-7 mx-auto text-stone-400" />
                <p className="text-sm text-stone-500">لا توجد إعلانات حراج نشطة حالياً.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredHaraj.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden flex flex-col"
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
                          <MapPin className="w-3 h-3" />
                          <span>{item.governorate} · {item.district}</span>
                        </div>
                        <h3 className="mt-1 text-sm font-bold line-clamp-1">{item.title}</h3>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                        <span className="text-sm font-bold text-amber-800 dark:text-amber-400 tabular-nums whitespace-nowrap">
                          {formatYer(item.price)}
                        </span>
                        <button
                          type="button"
                          onClick={() => openAuthPrompt('message_seller', `التفاوض حول "${item.title}"`)}
                          className="min-h-[40px] px-3 rounded-lg bg-stone-100 dark:bg-stone-800 text-xs font-semibold hover:bg-amber-700 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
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
          <section className="space-y-4" aria-label="سوق العقارات" data-testid="guest-real-estate-view">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg sm:text-xl font-bold">العقارات في اليمن</h1>
                <p className="text-xs text-stone-500">شقق، أراضٍ، محلات ومخازن موثّقة</p>
              </div>
              <button
                type="button"
                onClick={() => openAuthPrompt('post_real_estate', 'إضافة إعلان عقاري')}
                className="min-h-[44px] px-4 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                + أضف عقار
              </button>
            </div>
            {filteredRealEstate.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 p-10 text-center space-y-2">
                <Building2 className="w-7 h-7 mx-auto text-stone-400" />
                <p className="text-sm text-stone-500">لا توجد إعلانات عقارية نشطة حالياً.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredRealEstate.map((ad) => (
                  <article
                    key={ad.id}
                    className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden flex flex-col"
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
                      <div>
                        <div className="text-[11px] text-stone-500">
                          {ad.governorate} · {ad.district}
                          {ad.areaSquareMeters ? ` · ${ad.areaSquareMeters} م²` : ''}
                        </div>
                        <h3 className="mt-1 text-sm font-bold line-clamp-1">{ad.title}</h3>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                        <span className="text-sm font-bold text-emerald-800 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                          {Math.round(ad.price).toLocaleString('en-US')} {ad.currency || 'YER'}
                        </span>
                        <button
                          type="button"
                          onClick={() => openAuthPrompt('message_seller', `التواصل حول "${ad.title}"`)}
                          className="min-h-[40px] px-3 rounded-lg bg-stone-100 dark:bg-stone-800 text-xs font-semibold hover:bg-amber-700 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                        >
                          تواصل ←
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Mobile Fixed Bottom Nav (<= 64px height) */}
      <nav
        aria-label="التنقل السفلي للضيف"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border-t border-stone-200 dark:border-stone-800 grid grid-cols-4 h-16"
      >
        <button
          type="button"
          onClick={() => setSection('storefront')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            section === 'storefront' ? 'text-amber-700 dark:text-amber-400' : 'text-stone-500'
          }`}
        >
          <Store className="w-5 h-5" />
          <span>السوق</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('haraj')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            section === 'haraj' ? 'text-amber-700 dark:text-amber-400' : 'text-stone-500'
          }`}
        >
          <Tag className="w-5 h-5" />
          <span>الحراج</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('real_estate')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            section === 'real_estate' ? 'text-amber-700 dark:text-amber-400' : 'text-stone-500'
          }`}
        >
          <Building2 className="w-5 h-5" />
          <span>العقارات</span>
        </button>
        <button
          type="button"
          onClick={() => openAuthPrompt()}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-stone-500 hover:text-amber-700 cursor-pointer"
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
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-[16/10] bg-stone-100">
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
            <div className="p-5 space-y-3">
              <div className="text-xs text-stone-500">
                {storeById.get(selectedProduct.storeId)?.name || 'متجر كنز'} · {selectedProduct.category}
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
        onClose={() => setAuthSheetOpen(false)}
        onAuthSuccess={(user, updatedConfig, token) => {
          setAuthSheetOpen(false);
          onAuthSuccess(user, updatedConfig, token);
        }}
        AuthGatewayComponent={AuthGatewayComponent}
      />
    </div>
  );
};
