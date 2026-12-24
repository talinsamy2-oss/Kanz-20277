import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Barcode,
  Copy,
  Eye,
  Minus,
  Package,
  Pencil,
  Plus,
  Search,
  Star,
  Store as StoreIcon,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type {
  PlatformCategory,
  ProductItem,
  StoreVendor,
} from '../../types/platform';
import {
  formatVariantCountLabel,
  getProductDisplayPriceRange,
} from '../../utils/productVariants';
import { resolveItemCategoryLabels } from '../../utils/categoryEngine';
import {
  deriveStoreCategoryFilters,
  sortStorefrontProducts,
} from '../../utils/merchantStorefrontHelpers';
import {
  LUXURY_HERO_BANNER_IMG,
  StorefrontTrustStrip,
} from '../storefront/KanzLuxuryChrome';
import { SocialVideoPlayer } from '../media/SocialVideoPlayer';

interface MerchantLuxuryCatalogViewProps {
  store: StoreVendor;
  products: ProductItem[];
  categories: PlatformCategory[];
  formatPrice: (yer: number) => string;
  onOpenCreateProduct: () => void;
  onEditProduct: (product: ProductItem) => void;
  onDuplicateProduct: (product: ProductItem) => void;
  onDeleteProduct: (productId: string) => Promise<void>;
  onToggleInStock: (product: ProductItem) => Promise<void>;
  onToggleFeatured: (product: ProductItem) => Promise<void>;
  onMoveProduct: (productId: string, direction: 'up' | 'down' | 'top') => Promise<void>;
  onQuickStockDelta?: (product: ProductItem, delta: 1 | -1) => Promise<void>;
  onOpenStoreSettings: () => void;
  onOpenBarcodeScannerForSearch?: () => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
}

export const MerchantLuxuryCatalogView: React.FC<MerchantLuxuryCatalogViewProps> = ({
  store,
  products,
  categories,
  formatPrice,
  onOpenCreateProduct,
  onEditProduct,
  onDuplicateProduct,
  onDeleteProduct,
  onToggleInStock,
  onToggleFeatured,
  onMoveProduct,
  onQuickStockDelta,
  onOpenStoreSettings,
  searchQuery,
  onSearchQueryChange,
}) => {
  const [selectedCircleCat, setSelectedCircleCat] = useState<string>('all');
  const [sortView, setSortView] = useState<
    'custom' | 'lowStock' | 'priceAsc' | 'priceDesc'
  >('custom');
  const [customerModePreview, setCustomerModePreview] = useState(false);
  const [previewProduct, setPreviewProduct] = useState<ProductItem | null>(null);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const orderedBaseProducts = useMemo(
    () => sortStorefrontProducts(products),
    [products]
  );

  const circleCategories = useMemo(
    () => deriveStoreCategoryFilters(orderedBaseProducts, categories),
    [orderedBaseProducts, categories]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = orderedBaseProducts.filter((p) => {
      if (selectedCircleCat === '__featured__') {
        if (!p.isFeatured) return false;
      } else if (selectedCircleCat !== 'all') {
        const key =
          p.subCategoryId || p.categoryId || p.subCategory || p.category || 'general';
        if (key !== selectedCircleCat) return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
      );
    });

    if (sortView === 'lowStock') {
      return [...list].sort((a, b) => (a.stockQty ?? 0) - (b.stockQty ?? 0));
    }
    if (sortView === 'priceAsc') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortView === 'priceDesc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [orderedBaseProducts, selectedCircleCat, searchQuery, sortView]);

  const canReorderNow =
    sortView === 'custom' && selectedCircleCat === 'all' && !searchQuery.trim();

  const heroImg =
    (store.coverImage && !brokenImages[`store-cover-${store.id}`]
      ? store.coverImage
      : '') ||
    (store.image && !brokenImages[`store-img-${store.id}`] ? store.image : '') ||
    LUXURY_HERO_BANNER_IMG;

  const runBusyAction = async (productId: string, fn: () => Promise<void>) => {
    setBusyProductId(productId);
    try {
      await fn();
    } finally {
      setBusyProductId((prev) => (prev === productId ? null : prev));
    }
  };

  return (
    <div className="space-y-5" dir="rtl" data-testid="merchant-luxury-catalog">
      {/* Luxury Ivory Storefront Hero Showcase (matching customer storefront design) */}
      <section
        aria-label="واجهة عرض المتجر"
        className="relative overflow-hidden rounded-2xl border border-[#E6DCCA] bg-[#F3ECE1] min-h-[172px] sm:min-h-[205px] flex items-center"
      >
        <img
          src={heroImg}
          alt={store.name}
          referrerPolicy="no-referrer"
          onError={() =>
            setBrokenImages((prev) => ({
              ...prev,
              [`store-cover-${store.id}`]: true,
              [`store-img-${store.id}`]: true,
            }))
          }
          className="absolute inset-y-0 left-0 h-full w-[62%] sm:w-[54%] object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to left, #F3ECE1 0%, #F3ECE1 40%, rgba(243,236,225,0.92) 55%, rgba(243,236,225,0.34) 74%, rgba(243,236,225,0) 90%)',
          }}
        />
        <div className="relative z-10 w-full max-w-[74%] sm:max-w-[58%] px-5 sm:px-8 py-5 sm:py-6 space-y-2.5 text-right">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold text-[#7A6438]">
            <span>{store.isOpen ? 'مفتوح ويستقبل الطلبات' : 'مغلق مؤقتاً'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{products.length} صنف منشور</span>
          </div>
          <h2 className="text-xl sm:text-2xl lg:text-[28px] font-extrabold text-[#1C1917] leading-snug text-balance">
            {store.name}
          </h2>
          <p className="text-xs sm:text-sm font-medium text-[#575046] leading-relaxed line-clamp-2">
            {store.tagline ||
              store.description ||
              'استعرض أصنافك تماماً كما يراها العميل، ورتّب واجهة متجرك وحدّث المخزون بلمسة واحدة.'}
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="merchant-add-product-hero-btn"
              onClick={onOpenCreateProduct}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-5 rounded-xl bg-[#C8A24D] hover:bg-[#B89038] text-[#171614] text-xs sm:text-sm font-extrabold shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة صنف جديد</span>
            </button>
            <button
              type="button"
              data-testid="merchant-toggle-customer-preview"
              onClick={() => setCustomerModePreview((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                customerModePreview
                  ? 'bg-[#1C1917] text-[#F7F3EA] border-[#1C1917]'
                  : 'bg-white/90 text-[#1C1917] border-[#D8CDB8] hover:bg-white'
              }`}
            >
              <Eye className="w-4 h-4 text-[#C8A24D]" />
              <span>{customerModePreview ? 'إظهار أدوات التاجر' : 'معاينة كما يراها العميل'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenStoreSettings}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl border border-[#D8CDB8] bg-white/80 hover:bg-white text-[#4A4236] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <StoreIcon className="w-4 h-4 text-[#8C703B]" />
              <span>غلاف المتجر</span>
            </button>
          </div>
        </div>
      </section>

      {/* Circular Category Filter Strip (matching Luxury Storefront Reference) */}
      {circleCategories.length > 0 && (
        <section aria-label="أقسام أصناف المتجر" className="space-y-2">
          <div className="flex items-center gap-3 overflow-x-auto pb-1.5 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedCircleCat('all')}
              className="group flex flex-col items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <span
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 flex items-center justify-center transition-all ${
                  selectedCircleCat === 'all'
                    ? 'border-[#1C1917] bg-[#1C1917] text-[#D4AF5A] shadow-xs'
                    : 'border-[#E5DEC9] bg-[#FAF6EE] text-[#575046] group-hover:border-[#C8A24D]'
                }`}
              >
                <Package className="w-5 h-5" />
              </span>
              <span
                className={`text-xs font-bold whitespace-nowrap ${
                  selectedCircleCat === 'all' ? 'text-[#1C1917]' : 'text-[#6B6255]'
                }`}
              >
                كل الأصناف
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedCircleCat('__featured__')}
              className="group flex flex-col items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <span
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 flex items-center justify-center transition-all ${
                  selectedCircleCat === '__featured__'
                    ? 'border-[#C8A24D] bg-[#C8A24D] text-[#171614] shadow-xs'
                    : 'border-[#E5DEC9] bg-[#FAF6EE] text-[#B48A30] group-hover:border-[#C8A24D]'
                }`}
              >
                <Star className="w-5 h-5" />
              </span>
              <span
                className={`text-xs font-bold whitespace-nowrap ${
                  selectedCircleCat === '__featured__' ? 'text-[#1C1917]' : 'text-[#6B6255]'
                }`}
              >
                المميزة بالأعلى
              </span>
            </button>

            {circleCategories.map((cat) => {
              const active = selectedCircleCat === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCircleCat(cat.id)}
                  className="group flex flex-col items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <span
                    className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 overflow-hidden flex items-center justify-center transition-all bg-[#FAF6EE] ${
                      active
                        ? 'border-[#1C1917] ring-2 ring-[#C8A24D]/40'
                        : 'border-[#E5DEC9] group-hover:border-[#C8A24D]'
                    }`}
                  >
                    {cat.thumbnail && !brokenImages[`cat-${cat.id}`] ? (
                      <img
                        src={cat.thumbnail}
                        alt={cat.label}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [`cat-${cat.id}`]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package className="w-5 h-5 text-[#9A8C72]" />
                    )}
                  </span>
                  <span
                    className={`text-xs font-bold whitespace-nowrap max-w-[116px] truncate ${
                      active ? 'text-[#1C1917]' : 'text-[#6B6255]'
                    }`}
                  >
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Search & Display Sort Bar */}
      <div className="bg-white border border-[#EAE2D3] rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#8B8171] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="ابحث بالاسم أو الباركود أو الرمز..."
            aria-label="بحث في أصناف المتجر"
            className="w-full min-h-[44px] pr-10 pl-3.5 text-sm bg-[#FAF8F4] border border-[#E5DEC9] rounded-xl text-[#1C1917] placeholder:text-[#8B8171] focus:outline-none focus:border-[#C8A24D]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="ترتيب عرض المنتجات"
            value={sortView}
            onChange={(e) =>
              setSortView(
                e.target.value as 'custom' | 'lowStock' | 'priceAsc' | 'priceDesc'
              )
            }
            className="min-h-[44px] px-3.5 text-xs font-bold bg-[#FAF8F4] border border-[#E5DEC9] rounded-xl text-[#1C1917] cursor-pointer"
          >
            <option value="custom">ترتيب واجهة العميل (المخصص)</option>
            <option value="lowStock">الأقل مخزوناً أولاً</option>
            <option value="priceAsc">السعر: الأقل أولاً</option>
            <option value="priceDesc">السعر: الأعلى أولاً</option>
          </select>

          <button
            type="button"
            onClick={onOpenCreateProduct}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#1C1917] hover:bg-[#312C28] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#D4AF5A]" />
            <span>صنف جديد</span>
          </button>
        </div>
      </div>

      {/* Product Grid — Customer-Replica Luxury Cards */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white border border-[#EAE2D3] rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FAF6EE] border border-[#E5DEC9] text-[#8C703B] flex items-center justify-center mx-auto">
            <Package className="w-6 h-6" />
          </div>
          <h3 className="text-base font-extrabold text-[#1C1917]">
            لا توجد أصناف مطابقة للبحث الحالي
          </h3>
          <p className="text-xs text-[#6B6255]">
            أضف أول صنف لمتجرك أو امسح كلمة البحث لعرض جميع الأصناف.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={onOpenCreateProduct}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-5 rounded-xl bg-[#C8A24D] hover:bg-[#B89038] text-[#171614] text-xs font-extrabold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة صنف الآن</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          data-testid="merchant-catalog-grid"
          className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-5"
        >
          {filteredProducts.map((p, idx) => {
            const pr = getProductDisplayPriceRange(p);
            const catLabels = resolveItemCategoryLabels(p, categories);
            const isLowStock =
              !p.isService &&
              p.trackInventory !== false &&
              (p.stockQty ?? 0) > 0 &&
              (p.stockQty ?? 0) <= (p.minStock ?? 5);
            const isOutOfStock =
              !p.inStock ||
              (!p.isService && p.trackInventory !== false && (p.stockQty ?? 0) <= 0);
            const isBusy = busyProductId === p.id;
            const imgBroken = Boolean(brokenImages[p.id]);

            // At most ONE clean corner tag per card matching luxury discipline
            const cornerTag = !p.inStock
              ? { label: 'متوقف مؤقتاً', cls: 'bg-[#1C1917]/85 text-white' }
              : isOutOfStock
                ? { label: 'نفذت الكمية', cls: 'bg-red-700/90 text-white' }
                : p.isFeatured
                  ? { label: 'مثبت بالأعلى', cls: 'bg-[#C8A24D] text-[#171614]' }
                  : isLowStock
                    ? { label: 'مخزون منخفض', cls: 'bg-amber-600 text-white' }
                    : p.videoUrl
                      ? { label: 'فيديو عرض', cls: 'bg-[#1C1917]/80 text-[#F7F3EA]' }
                      : null;

            return (
              <article
                key={p.id}
                data-testid={`merchant-product-card-${p.id}`}
                className="group bg-white border border-[#EAE2D3] hover:border-[#C8A24D] rounded-2xl overflow-hidden flex flex-col transition-all"
              >
                {/* Product Image Stage (#F8F4ED matching reference card frame) */}
                <div className="relative aspect-[4/3] bg-[#F8F4ED] overflow-hidden">
                  {p.image && !imgBroken ? (
                    <img
                      src={p.image}
                      alt={p.title}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [p.id]: true }))
                      }
                      className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
                        !p.inStock ? 'opacity-65 grayscale-[30%]' : ''
                      }`}
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[#9A8C72] p-3 text-center">
                      <Package className="w-7 h-7 opacity-70" />
                      <span className="text-[11px] font-semibold line-clamp-1">
                        {p.title}
                      </span>
                    </div>
                  )}

                  {cornerTag && (
                    <span
                      className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold shadow-xs ${cornerTag.cls}`}
                    >
                      {cornerTag.label}
                    </span>
                  )}

                  {/* Quick preview button */}
                  <button
                    type="button"
                    aria-label={`معاينة ${p.title} كعميل`}
                    onClick={() => setPreviewProduct(p)}
                    className="absolute top-2.5 left-2.5 w-9 h-9 rounded-xl bg-white/90 hover:bg-white border border-[#EAE2D3] text-[#1C1917] flex items-center justify-center shadow-xs cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>

                {/* Clean Card Body */}
                <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#7A7062] flex items-center gap-1.5 truncate">
                      <span className="truncate">{catLabels.mainName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0">{p.unitLabel}</span>
                      {p.variants && p.variants.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0 font-semibold text-[#575046]">
                            {formatVariantCountLabel(p.variants)}
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="text-sm sm:text-[15px] font-extrabold text-[#1C1917] leading-snug line-clamp-2">
                      {p.title}
                    </h3>

                    <div className="flex items-baseline justify-between gap-2 pt-0.5">
                      <span className="text-[15px] sm:text-base font-black text-[#1C1917] font-mono-num">
                        {pr.hasRange
                          ? `${formatPrice(pr.min)} – ${formatPrice(pr.max)}`
                          : formatPrice(pr.min)}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#8C703B]">
                        <Star className="w-3.5 h-3.5 fill-[#C8A24D] text-[#C8A24D]" />
                        <span className="font-mono-num">{(store.rating || 4.8).toFixed(1)}</span>
                      </span>
                    </div>

                    {p.moderationStatus && p.moderationStatus !== 'approved' && (
                      <div className="text-[11px] font-bold text-amber-800 pt-0.5">
                        {p.moderationStatus === 'pending_review'
                          ? 'قيد مراجعة الرقابة'
                          : p.moderationStatus === 'quarantined'
                            ? 'معزول مؤقتاً'
                            : 'مرفوض من النشر'}
                      </div>
                    )}
                  </div>

                  {/* Merchant Controls (Hidden when Customer Mode Preview is active) */}
                  {customerModePreview ? (
                    <div className="pt-2 border-t border-[#F1ECE0] flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold ${
                          p.inStock ? 'text-[#0E7C5B]' : 'text-red-600'
                        }`}
                      >
                        {p.inStock ? 'متاح للطلب' : 'غير متاح حالياً'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPreviewProduct(p)}
                        className="w-9 h-9 rounded-xl bg-[#1D1B18] text-white flex items-center justify-center cursor-pointer"
                        aria-label={`استعراض ${p.title}`}
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="pt-2.5 border-t border-[#F1ECE0] space-y-2">
                      {/* Stock Stepper + Availability Toggle */}
                      <div className="flex items-center justify-between gap-1.5">
                        {!p.isService && onQuickStockDelta ? (
                          <div className="inline-flex items-center rounded-xl border border-[#E5DEC9] bg-[#FAF8F4] overflow-hidden">
                            <button
                              type="button"
                              disabled={isBusy || (p.stockQty ?? 0) <= 0}
                              aria-label={`إنقاص مخزون ${p.title}`}
                              onClick={() =>
                                void runBusyAction(p.id, () =>
                                  onQuickStockDelta(p, -1)
                                )
                              }
                              className="w-8 h-8 flex items-center justify-center text-[#1C1917] hover:bg-[#EFE8D8] disabled:opacity-35 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span
                              title="الكمية المتاحة بالمخزون"
                              className="px-2 text-xs font-extrabold font-mono-num text-[#1C1917]"
                            >
                              {p.stockQty ?? 0}
                            </span>
                            <button
                              type="button"
                              disabled={isBusy}
                              aria-label={`زيادة مخزون ${p.title}`}
                              onClick={() =>
                                void runBusyAction(p.id, () =>
                                  onQuickStockDelta(p, 1)
                                )
                              }
                              className="w-8 h-8 flex items-center justify-center text-[#1C1917] hover:bg-[#EFE8D8] disabled:opacity-35 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] font-semibold text-[#6B6255]">
                            خدمة مباشرة
                          </span>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runBusyAction(p.id, () => onToggleInStock(p))
                          }
                          className={`min-h-[32px] px-2.5 rounded-xl border text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                            p.inStock
                              ? 'border-[#D5E7DD] bg-[#F2FBF8] text-[#0E7C5B] hover:bg-[#E1F6EE]'
                              : 'border-[#E5DEC9] bg-[#FAF8F4] text-[#575046] hover:bg-[#EFE8D8]'
                          }`}
                        >
                          {p.inStock ? 'متوفر' : 'تفعيل'}
                        </button>
                      </div>

                      {/* Order Arrows + Feature + Edit + Duplicate + Delete */}
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy || !canReorderNow || idx === 0}
                            title={
                              canReorderNow
                                ? 'تقديم للأمام في واجهة العميل'
                                : 'اختر الترتيب المخصص وألغ البحث لإعادة الترتيب'
                            }
                            aria-label={`تقديم ${p.title} للأعلى`}
                            onClick={() =>
                              void runBusyAction(p.id, () =>
                                onMoveProduct(p.id, 'up')
                              )
                            }
                            className="w-8 h-8 rounded-lg border border-[#EAE2D3] bg-white hover:bg-[#FAF6EE] text-[#1C1917] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={
                              isBusy ||
                              !canReorderNow ||
                              idx === filteredProducts.length - 1
                            }
                            title={
                              canReorderNow
                                ? 'تأخير للخلف في واجهة العميل'
                                : 'اختر الترتيب المخصص وألغ البحث لإعادة الترتيب'
                            }
                            aria-label={`تأخير ${p.title} للأسفل`}
                            onClick={() =>
                              void runBusyAction(p.id, () =>
                                onMoveProduct(p.id, 'down')
                              )
                            }
                            className="w-8 h-8 rounded-lg border border-[#EAE2D3] bg-white hover:bg-[#FAF6EE] text-[#1C1917] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            title={
                              p.isFeatured
                                ? 'إزالة التثبيت بالأعلى'
                                : 'تثبيت الصنف كأبرز منتج بالأعلى'
                            }
                            aria-label={
                              p.isFeatured
                                ? `إزالة تمييز ${p.title}`
                                : `تثبيت ${p.title} بالأعلى`
                            }
                            onClick={() =>
                              void runBusyAction(p.id, () => onToggleFeatured(p))
                            }
                            className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer ${
                              p.isFeatured
                                ? 'border-[#C8A24D] bg-[#FBF4E3] text-[#B48A30]'
                                : 'border-[#EAE2D3] bg-white hover:bg-[#FAF6EE] text-[#7A7062]'
                            }`}
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                p.isFeatured ? 'fill-[#C8A24D]' : ''
                              }`}
                            />
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title="تعديل الصنف"
                            aria-label={`تعديل ${p.title}`}
                            onClick={() => onEditProduct(p)}
                            className="w-8 h-8 rounded-lg border border-[#EAE2D3] bg-white hover:bg-[#FAF6EE] text-[#1C1917] flex items-center justify-center cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="نسخ كحجم أو مقاس آخر"
                            aria-label={`نسخ ${p.title} كحجم أو مقاس آخر`}
                            onClick={() => onDuplicateProduct(p)}
                            className="w-8 h-8 rounded-lg border border-[#EAE2D3] bg-white hover:bg-[#E6F4EF] text-[#0E7C5B] flex items-center justify-center cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="حذف الصنف"
                            aria-label={`حذف ${p.title}`}
                            disabled={isBusy}
                            onClick={() =>
                              void runBusyAction(p.id, () => onDeleteProduct(p.id))
                            }
                            className="w-8 h-8 rounded-lg border border-[#EAE2D3] bg-white hover:bg-red-50 text-red-600 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Trust Footer matching Customer Luxury Storefront */}
      <StorefrontTrustStrip />

      {/* Customer PDP Quick Preview Modal */}
      {previewProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`معاينة الصنف للعميل: ${previewProduct.title}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewProduct(null);
          }}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          dir="rtl"
        >
          <div className="bg-white border border-[#E5DEC9] rounded-2xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto overscroll-contain shadow-2xl">
            <div className="px-5 py-4 border-b border-[#EAE2D3] bg-[#FAF6EE] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#8C703B]">
                  معاينة بطاقة الصنف كما يظهر للعميل
                </div>
                <h3 className="text-base font-extrabold text-[#1C1917] truncate">
                  {previewProduct.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="إغلاق المعاينة"
                onClick={() => setPreviewProduct(null)}
                className="w-10 h-10 rounded-xl bg-white border border-[#E5DEC9] flex items-center justify-center text-[#1C1917] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-start">
                <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#F8F4ED] border border-[#EAE2D3]">
                  <img
                    src={previewProduct.image || store.image}
                    alt={previewProduct.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-[#7A7062]">
                    {resolveItemCategoryLabels(previewProduct, categories).mainName} ·{' '}
                    {previewProduct.unitLabel}
                  </div>
                  <div className="text-2xl font-black text-[#1C1917] font-mono-num">
                    {formatPrice(previewProduct.price)}
                  </div>
                  <p className="text-xs sm:text-sm text-[#4B5563] leading-relaxed">
                    {previewProduct.description || 'صنف متوفر للطلب المباشر عبر منصة كنز اليمن.'}
                  </p>
                  {previewProduct.barcode && (
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono-num text-[#0E7C5B] font-semibold">
                      <Barcode className="w-4 h-4" />
                      <span>{previewProduct.barcode}</span>
                    </div>
                  )}
                  {previewProduct.variants && previewProduct.variants.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="text-xs font-bold text-[#1C1917]">
                        الأحجام / الخيارات المتاحة:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {previewProduct.variants.map((v) => (
                          <span
                            key={v.id}
                            className="px-2.5 py-1 rounded-lg border border-[#E5DEC9] bg-[#FAF8F4] text-xs font-semibold text-[#1C1917]"
                          >
                            {v.label} · {formatPrice(v.price)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {previewProduct.videoUrl && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#1C1917] flex items-center gap-1.5">
                    <Video className="w-4 h-4 text-[#0E7C5B]" />
                    <span>فيديو المنتج داخل المشغل المباشر</span>
                  </div>
                  <div className="h-64 rounded-2xl overflow-hidden border border-[#EAE2D3] bg-black">
                    <SocialVideoPlayer
                      url={previewProduct.videoUrl}
                      title={previewProduct.title}
                    />
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-[#EAE2D3] flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = previewProduct;
                    setPreviewProduct(null);
                    onEditProduct(target);
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                  <span>تعديل الصنف الآن</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewProduct(null)}
                  className="min-h-[42px] px-4 rounded-xl border border-[#D1CEC5] bg-white text-xs font-semibold text-[#4B5563] cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
