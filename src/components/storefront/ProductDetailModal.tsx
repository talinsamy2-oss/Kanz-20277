import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BadgeCheck,
  Barcode,
  Bell,
  Box,
  Check,
  Clock,
  Eye,
  Film,
  Flag,
  Image as ImageIcon,
  Layers,
  MapPin,
  Maximize2,
  Minus,
  PackageCheck,
  Plus,
  Ruler,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store as StoreIcon,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import type {
  BusinessOffer,
  PlatformCategory,
  ProductItem,
  ProductVariant,
  StoreVendor,
} from '../../types/platform';
import { formatCategoryLabel, formatStoreName } from '../../utils/arabicTextHelper';
import { resolveItemCategoryLabels, DEFAULT_CATEGORY_FALLBACK_IMAGE } from '../../utils/categoryEngine';
import { sanitizeSafeMediaUrl } from '../../utils/siteContentEngine';
import { SocialVideoPlayer } from '../media/SocialVideoPlayer';
import {
  findSiblingSizeProducts,
  formatVariantCountLabel,
  getProductDisplayPriceRange,
  isVariantAvailable,
} from '../../utils/productVariants';
import { SimilarOffersSection } from '../ui/SimilarOffersSection';
import { rankSimilarOffers } from '../../utils/similarOffers';
import { hasReal3DModel } from '../../utils/product3dShowcase';

export interface ProductDetailModalProps {
  product: ProductItem | null;
  allProducts?: ProductItem[];
  onSwitchProduct?: (product: ProductItem) => void;
  store?: StoreVendor;
  offer?: BusinessOffer | null;
  categories?: PlatformCategory[];
  formatPrice: (yerAmount: number) => string;
  selectedVariantId?: string;
  onSelectVariantId?: (variantId: string) => void;
  cartQty?: number;
  storeClosed?: boolean;
  ctaColor?: string;
  onIncrementCart?: (variant?: ProductVariant) => void;
  onDecrementCart?: (variant?: ProductVariant) => void;
  onCheckoutWithProduct?: (variant?: ProductVariant) => void;
  isFollowed?: boolean;
  onToggleFollow?: () => void;
  reviewStats?: { averageRating: number; totalCount: number };
  onOpenReview?: () => void;
  onOpenStore?: (storeId: string) => void;
  onOpen3D?: () => void;
  onReport?: () => void;
  isGuest?: boolean;
  onClose: () => void;
}

const FALLBACK_PRODUCT_IMG =
  DEFAULT_CATEGORY_FALLBACK_IMAGE || '/src/assets/images/store_mocha_coffee_1794956799801.jpg';

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  allProducts = [],
  onSwitchProduct,
  store,
  offer,
  categories = [],
  formatPrice,
  selectedVariantId,
  onSelectVariantId,
  cartQty = 0,
  storeClosed = false,
  ctaColor = '#0E7C5B',
  onIncrementCart,
  onDecrementCart,
  onCheckoutWithProduct,
  isFollowed = false,
  onToggleFollow,
  reviewStats,
  onOpenReview,
  onOpenStore,
  onOpen3D,
  onReport,
  isGuest = false,
  onClose,
}) => {
  const [internalVariantId, setInternalVariantId] = useState<string>('');
  const [mediaMode, setMediaMode] = useState<'image' | 'video'>('image');
  const [activeThumbUrl, setActiveThumbUrl] = useState<string>('');
  const [brokenGalleryUrls, setBrokenGalleryUrls] = useState<Record<string, boolean>>({});
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const bodyScrollRef = useRef<HTMLDivElement>(null);

  const variants = useMemo(() => product?.variants || [], [product]);

  // Reset local gallery state whenever opened product changes
  useEffect(() => {
    if (!product) return;
    setMediaMode('image');
    setActiveThumbUrl('');
    setBrokenGalleryUrls({});
    setLightboxOpen(false);
    const firstAvailable =
      (product.variants || []).find((v) => isVariantAvailable(v, product.inStock)) ||
      (product.variants || [])[0];
    setInternalVariantId(firstAvailable?.id || '');
    bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [product?.id]);

  // Close lightbox first or modal on Escape
  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxOpen) {
          setLightboxOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, lightboxOpen, onClose]);

  const effectiveVariantId =
    selectedVariantId !== undefined && selectedVariantId !== ''
      ? selectedVariantId
      : internalVariantId;

  const selectedVariant = useMemo(() => {
    if (variants.length === 0) return undefined;
    return variants.find((v) => v.id === effectiveVariantId) || variants[0];
  }, [variants, effectiveVariantId]);

  const handleChooseVariant = (variant: ProductVariant) => {
    if (onSelectVariantId) {
      onSelectVariantId(variant.id);
    } else {
      setInternalVariantId(variant.id);
    }
    if (variant.image) {
      setActiveThumbUrl(variant.image);
      setMediaMode('image');
    } else {
      setActiveThumbUrl('');
    }
  };

  const siblingSizes = useMemo(() => {
    if (!product) return [];
    return findSiblingSizeProducts(product, allProducts);
  }, [product, allProducts]);

  const similarProducts = useMemo(() => {
    if (!product || allProducts.length <= 1) return [];
    return rankSimilarOffers({
      currentId: product.id,
      items: allProducts,
      getId: (p) => p.id,
      getTitle: (p) => p.title,
      getCategory: (p) => p.categoryId || p.category,
      getPrice: (p) => p.price,
      currentCategory: product.categoryId || product.category,
      currentTitle: product.title,
      currentPrice: product.price,
      limit: 9,
    });
  }, [product, allProducts]);

  const galleryItems = useMemo(() => {
    if (!product) return [];
    const items: Array<{ url: string; label: string; variantId?: string }> = [];
    const seen = new Set<string>();

    const mainSafe = sanitizeSafeMediaUrl(product.image, '');
    if (mainSafe) {
      seen.add(mainSafe);
      items.push({ url: mainSafe, label: product.unitLabel || 'الرئيسية' });
    }

    for (const v of variants) {
      const vImg = sanitizeSafeMediaUrl(v.image, '');
      if (vImg && !seen.has(vImg)) {
        seen.add(vImg);
        items.push({ url: vImg, label: v.label, variantId: v.id });
      }
    }
    return items;
  }, [product, variants]);

  const mainDisplayImage = useMemo(() => {
    if (!product) return FALLBACK_PRODUCT_IMG;
    const candidate =
      activeThumbUrl ||
      selectedVariant?.image ||
      product.image ||
      FALLBACK_PRODUCT_IMG;
    const safe = sanitizeSafeMediaUrl(candidate, FALLBACK_PRODUCT_IMG);
    return brokenGalleryUrls[safe] ? FALLBACK_PRODUCT_IMG : safe;
  }, [product, activeThumbUrl, selectedVariant, brokenGalleryUrls]);

  if (!product) return null;

  const catLabels = resolveItemCategoryLabels(product, categories);
  const priceRange = getProductDisplayPriceRange(product);
  const hasVariants = variants.length > 0;
  const variantGroupLabel = selectedVariant?.group || variants[0]?.group || 'الحجم / المقاس';

  const activeBasePrice = selectedVariant ? selectedVariant.price : product.price;
  const effectiveUnitPrice = offer ? offer.offerPrice : activeBasePrice;
  const discountPercent =
    offer && activeBasePrice > offer.offerPrice
      ? Math.round(((activeBasePrice - offer.offerPrice) / activeBasePrice) * 100)
      : 0;

  const canOrder = storeClosed
    ? false
    : selectedVariant
      ? isVariantAvailable(selectedVariant, product.inStock)
      : product.inStock;

  const activeStockQty =
    selectedVariant?.stockQty !== undefined ? selectedVariant.stockQty : product.stockQty;
  const activeBarcode = selectedVariant?.barcode || product.barcode || product.sku;
  const hasVideo = Boolean(product.videoUrl && product.videoUrl.trim());
  const unitConversions = Array.isArray(product.unitConversions) ? product.unitConversions : [];

  return (
    <div
      data-testid="product-quick-view-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`تفاصيل المنتج: ${product.title}`}
      dir="rtl"
      className="fixed inset-0 z-[150] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-4xl max-h-[94dvh] bg-white dark:bg-stone-900 text-[#121619] dark:text-stone-100 rounded-t-3xl sm:rounded-3xl border border-[#E2DFD7] dark:border-stone-800 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <header className="px-4 sm:px-6 py-3 border-b border-[#E2DFD7] dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-950/60 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#E6F4EF] dark:bg-emerald-950/60 text-[#0E7C5B] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Eye className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#4B5563] dark:text-stone-400">
                <span className="font-bold text-[#0E7C5B] dark:text-emerald-400 truncate max-w-[160px] sm:max-w-[240px]">
                  {store ? formatStoreName(store.name) : 'متجر معتمد'}
                </span>
                {store?.verified && (
                  <BadgeCheck className="w-3.5 h-3.5 text-[#0E7C5B] dark:text-emerald-400 shrink-0" />
                )}
                <span>·</span>
                <span className="truncate">
                  {formatCategoryLabel(catLabels.mainName || product.category)}
                  {catLabels.subName ? ` / ${formatCategoryLabel(catLabels.subName)}` : ''}
                </span>
              </div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#121619] dark:text-stone-100 truncate">
                {product.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق تفاصيل المنتج"
            data-testid="product-detail-close-btn"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#E2DFD7] dark:border-stone-700 bg-white dark:bg-stone-800 text-[#121619] dark:text-stone-200 hover:bg-[#F7F6F2] dark:hover:bg-stone-700 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div
          ref={bodyScrollRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
            {/* Media & Store Column (5 cols on lg) */}
            <div className="lg:col-span-5 space-y-3">
              {/* Uncropped Full-Clarity Visual Viewer (Zero overlays covering photo corners) */}
              <div className="rounded-2xl border border-[#E2DFD7] dark:border-stone-800 bg-white dark:bg-stone-950 overflow-hidden">
                <div className="relative w-full h-[240px] sm:h-[310px] lg:h-[360px] flex items-center justify-center bg-white dark:bg-stone-950 p-2">
                  {mediaMode === 'video' && hasVideo && product.videoUrl ? (
                    <div className="w-full h-full rounded-xl overflow-hidden">
                      <SocialVideoPlayer
                        url={product.videoUrl}
                        title={`فيديو ${product.title}`}
                        autoPlay
                        compact
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      aria-label="عرض صورة المنتج بالحجم الكامل"
                      data-testid="product-detail-image-zoom-trigger"
                      className="w-full h-full flex items-center justify-center cursor-zoom-in group"
                    >
                      <img
                        src={mainDisplayImage}
                        alt={selectedVariant ? `${product.title} - ${selectedVariant.label}` : product.title}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenGalleryUrls((prev) => ({
                            ...prev,
                            [mainDisplayImage]: true,
                          }))
                        }
                        className="max-w-full max-h-full w-auto h-auto object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    </button>
                  )}
                </div>

                {/* Clean Status & Media Actions Bar BELOW Image */}
                <div className="px-3 py-2 border-t border-[#E2DFD7] dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-900/70 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                        canOrder ? 'bg-[#0E7C5B] text-white' : 'bg-red-600 text-white'
                      }`}
                    >
                      {storeClosed ? 'المتجر مغلق' : canOrder ? 'متوفر للطلب' : 'غير متوفر'}
                    </span>
                    {offer && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        <span>عرض خاص{discountPercent > 0 ? ` -${discountPercent}%` : ''}</span>
                      </span>
                    )}
                    {hasVariants && (
                      <span className="px-2 py-0.5 rounded-md bg-[#E6F4EF] dark:bg-emerald-950/70 text-[#0E7C5B] dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1">
                        <Layers className="w-3 h-3" />
                        <span>{formatVariantCountLabel(variants)}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {mediaMode === 'image' && (
                      <button
                        type="button"
                        onClick={() => setLightboxOpen(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#D1CEC5] dark:border-stone-700 bg-white dark:bg-stone-800 text-[#121619] dark:text-stone-200 hover:border-[#0E7C5B] text-[11px] font-bold cursor-pointer"
                      >
                        <Maximize2 className="w-3 h-3 text-[#0E7C5B]" />
                        <span>تكبير</span>
                      </button>
                    )}
                    {onOpen3D && hasReal3DModel(product) && (
                      <button
                        type="button"
                        onClick={onOpen3D}
                        data-testid="product-detail-open-3d-btn"
                        aria-label="معاينة المنتج ثلاثية الأبعاد 3D"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Box className="w-3 h-3" />
                        <span>عرض 3D</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Media Switcher (Images vs Video) & Gallery Thumbnails */}
              {(hasVideo || galleryItems.length > 1) && (
                <div className="space-y-2">
                  {hasVideo && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setMediaMode('image')}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          mediaMode === 'image'
                            ? 'bg-[#121619] dark:bg-emerald-700 text-white border-[#121619] dark:border-emerald-700'
                            : 'bg-white dark:bg-stone-800 text-[#121619] dark:text-stone-200 border-[#E2DFD7] dark:border-stone-700'
                        }`}
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>الصور ({Math.max(1, galleryItems.length)})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMediaMode('video')}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          mediaMode === 'video'
                            ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                            : 'bg-white dark:bg-stone-800 text-[#121619] dark:text-stone-200 border-[#E2DFD7] dark:border-stone-700 hover:border-[#0E7C5B]'
                        }`}
                      >
                        <Film className="w-3.5 h-3.5" />
                        <span>تشغيل فيديو المنتج</span>
                      </button>
                    </div>
                  )}

                  {galleryItems.length > 1 && mediaMode === 'image' && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {galleryItems.map((thumb) => {
                        const isActive = mainDisplayImage === thumb.url;
                        return (
                          <button
                            key={thumb.url}
                            type="button"
                            onClick={() => {
                              setActiveThumbUrl(thumb.url);
                              if (thumb.variantId) {
                                const v = variants.find((item) => item.id === thumb.variantId);
                                if (v) handleChooseVariant(v);
                              }
                            }}
                            title={thumb.label}
                            className={`relative w-16 h-16 rounded-xl overflow-hidden border-2 bg-white dark:bg-stone-900 p-0.5 shrink-0 cursor-pointer transition-all ${
                              isActive
                                ? 'border-[#0E7C5B] ring-2 ring-[#0E7C5B]/25'
                                : 'border-[#E2DFD7] dark:border-stone-700 opacity-85 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={thumb.url}
                              alt={thumb.label}
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (!img.dataset.fbApplied) {
                                  img.dataset.fbApplied = '1';
                                  img.src = FALLBACK_PRODUCT_IMG;
                                }
                              }}
                              className="w-full h-full object-contain"
                            />
                            <span className="absolute inset-x-0 bottom-0 bg-black/70 text-white text-[9px] font-semibold px-1 py-0.5 truncate text-center">
                              {thumb.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Store Trust Card */}
              {store && (
                <div className="p-3.5 rounded-2xl bg-[#FAF9F6] dark:bg-stone-950/60 border border-[#E2DFD7] dark:border-stone-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={sanitizeSafeMediaUrl(store.image, FALLBACK_PRODUCT_IMG)}
                        alt={store.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (!img.dataset.fbApplied) {
                            img.dataset.fbApplied = '1';
                            img.src = FALLBACK_PRODUCT_IMG;
                          }
                        }}
                        className="w-10 h-10 rounded-xl object-cover border border-[#E2DFD7] dark:border-stone-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="text-xs font-extrabold text-[#121619] dark:text-stone-100 truncate">
                            {formatStoreName(store.name)}
                          </span>
                          {store.verified && (
                            <BadgeCheck className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-[#4B5563] dark:text-stone-400">
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="w-3 h-3 text-[#0E7C5B]" />
                            {store.governorate}
                            {store.district ? ` - ${store.district}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>
                    {onOpenStore && (
                      <button
                        type="button"
                        onClick={() => {
                          const sid = store.id;
                          onClose();
                          onOpenStore(sid);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 border border-[#D1CEC5] dark:border-stone-700 text-[11px] font-bold text-[#0E7C5B] dark:text-emerald-400 hover:bg-[#E6F4EF] cursor-pointer shrink-0"
                      >
                        <StoreIcon className="w-3.5 h-3.5" />
                        <span>المتجر</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E2DFD7] dark:border-stone-800 text-[11px] text-[#4B5563] dark:text-stone-400">
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                      <strong className="text-[#121619] dark:text-stone-200">
                        {(store.rating || 4.8).toFixed(1)}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Truck className="w-3.5 h-3.5 text-[#0E7C5B]" />
                      <span>التوصيل ~ {store.deliveryMinutes || 35} دقيقة</span>
                    </span>
                    <span
                      className={`font-semibold ${
                        store.isOpen ? 'text-[#0E7C5B]' : 'text-red-600'
                      }`}
                    >
                      {store.isOpen ? 'مفتوح الآن' : 'مغلق حالياً'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Product Info, Variants & Prices Column (7 cols on lg) */}
            <div className="lg:col-span-7 space-y-4">
              {/* Title + Review Rating + Active Price Card */}
              <div className="p-4 rounded-2xl bg-[#FAF9F6] dark:bg-stone-950/60 border border-[#E2DFD7] dark:border-stone-800 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0 flex-1">
                    <h1 className="text-lg sm:text-xl font-extrabold text-[#121619] dark:text-stone-100 leading-snug">
                      {product.title}
                    </h1>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B5563] dark:text-stone-400">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#0E7C5B] dark:text-emerald-400">
                        <Tag className="w-3.5 h-3.5" />
                        <span>الوحدة: {product.baseUnit || product.unitLabel || 'قطعة'}</span>
                      </span>
                      {reviewStats && reviewStats.totalCount > 0 && (
                        <>
                          <span>·</span>
                          <button
                            type="button"
                            onClick={() => {
                              if (onOpenReview) {
                                onClose();
                                onOpenReview();
                              }
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                            <span className="font-mono-num">
                              {reviewStats.averageRating.toFixed(1)} ({reviewStats.totalCount} مراجعة)
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Live Selected Price */}
                <div className="flex flex-wrap items-baseline justify-between gap-3 pt-2 border-t border-[#E2DFD7] dark:border-stone-800">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span
                      data-testid="product-detail-active-price"
                      className="text-2xl sm:text-3xl font-extrabold font-mono-num text-[#0E7C5B] dark:text-emerald-400"
                    >
                      {formatPrice(effectiveUnitPrice)}
                    </span>
                    {offer && (
                      <span className="text-sm text-[#6B7280] line-through font-mono-num">
                        {formatPrice(activeBasePrice)}
                      </span>
                    )}
                    {selectedVariant && (
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#E6F4EF] dark:bg-emerald-950/70 text-[#0E7C5B] dark:text-emerald-300 text-xs font-bold">
                        سعر: {selectedVariant.label}
                      </span>
                    )}
                  </div>

                  {hasVariants && priceRange.hasRange && !offer && (
                    <span
                      data-testid="product-detail-price-range"
                      className="text-[11px] font-semibold text-[#4A535E] dark:text-stone-400 font-mono-num"
                    >
                      نطاق الأسعار: {formatPrice(priceRange.min)} — {formatPrice(priceRange.max)}
                    </span>
                  )}
                </div>
              </div>

              {/* ALWAYS VISIBLE: Sizes, Measurements, Wholesale Units & Sibling Product Prices */}
              <section
                data-testid="product-detail-variants-section"
                aria-label="الأحجام والمقاسات والأسعار المتاحة"
                className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-[#D1CEC5] dark:border-stone-700 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Ruler className="w-4 h-4 text-[#0E7C5B]" />
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#121619] dark:text-stone-100">
                      الأحجام والمقاسات والأسعار المتاحة
                    </h3>
                  </div>
                  {hasVariants && (
                    <span className="px-2 py-0.5 rounded-md bg-[#E6F4EF] dark:bg-emerald-950/60 text-[#0E7C5B] dark:text-emerald-300 text-[11px] font-bold">
                      {variants.length} خيارات ({variantGroupLabel})
                    </span>
                  )}
                </div>

                {/* Case 1: Product has multiple variants */}
                {hasVariants && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {variants.map((variant) => {
                        const selected = selectedVariant?.id === variant.id;
                        const available = isVariantAvailable(variant, product.inStock);
                        const vEffectivePrice = offer ? offer.offerPrice : variant.price;
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            disabled={!available}
                            data-testid={`detail-variant-btn-${variant.id}`}
                            onClick={() => handleChooseVariant(variant)}
                            className={`p-2.5 rounded-xl border text-right transition-all flex flex-col justify-between gap-1 ${
                              selected
                                ? 'bg-[#E6F4EF] dark:bg-emerald-950/60 border-[#0E7C5B] ring-2 ring-[#0E7C5B]/25 cursor-pointer'
                                : available
                                  ? 'bg-[#FAF9F6] dark:bg-stone-800/70 border-[#E2DFD7] dark:border-stone-700 hover:border-[#0E7C5B] cursor-pointer'
                                  : 'bg-stone-100 dark:bg-stone-800/30 border-stone-200 dark:border-stone-800 opacity-55 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5 w-full">
                              <span
                                className={`text-xs sm:text-sm font-extrabold truncate ${
                                  selected
                                    ? 'text-[#0E7C5B] dark:text-emerald-300'
                                    : available
                                      ? 'text-[#121619] dark:text-stone-100'
                                      : 'text-stone-400 line-through'
                                }`}
                              >
                                {variant.label}
                              </span>
                              {selected && (
                                <span className="w-4 h-4 rounded-full bg-[#0E7C5B] text-white flex items-center justify-center shrink-0">
                                  <Check className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </div>
                            <div className="flex items-baseline justify-between gap-x-2 gap-y-0.5 flex-wrap w-full">
                              <span className="text-xs font-extrabold font-mono-num text-[#0A5C43] dark:text-emerald-400 whitespace-nowrap">
                                {formatPrice(vEffectivePrice)}
                              </span>
                              <span
                                className={`text-[10px] font-semibold whitespace-nowrap ${
                                  available ? 'text-[#4A535E] dark:text-stone-400' : 'text-red-600'
                                }`}
                              >
                                {!available
                                  ? 'نافذ'
                                  : typeof variant.stockQty === 'number'
                                    ? `متوفر ${variant.stockQty}`
                                    : 'متوفر'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Always-Visible Sizes & Prices Comparison Table when > 1 variant */}
                    {variants.length > 1 && (
                      <div className="overflow-x-auto rounded-xl border border-[#E2DFD7] dark:border-stone-800">
                        <table className="w-full text-right text-xs">
                          <thead className="bg-[#FAF9F6] dark:bg-stone-800 text-[#4B5563] dark:text-stone-300">
                            <tr>
                              <th className="px-3 py-2 font-bold">{variantGroupLabel}</th>
                              <th className="px-3 py-2 font-bold">السعر</th>
                              <th className="px-3 py-2 font-bold">التوفر</th>
                              {variants.some((v) => Boolean(v.barcode)) && (
                                <th className="px-3 py-2 font-bold">الباركود</th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2DFD7] dark:divide-stone-800">
                            {variants.map((variant) => {
                              const available = isVariantAvailable(variant, product.inStock);
                              const selected = selectedVariant?.id === variant.id;
                              return (
                                <tr
                                  key={`tbl-${variant.id}`}
                                  onClick={() => {
                                    if (available) handleChooseVariant(variant);
                                  }}
                                  className={`${
                                    selected
                                      ? 'bg-[#E6F4EF]/70 dark:bg-emerald-950/35 font-bold'
                                      : 'hover:bg-[#FAF9F6] dark:hover:bg-stone-800/40'
                                  } ${available ? 'cursor-pointer' : 'opacity-60'}`}
                                >
                                  <td className="px-3 py-2 text-[#121619] dark:text-stone-100">
                                    {variant.label}
                                  </td>
                                  <td className="px-3 py-2 font-mono-num text-[#0E7C5B] dark:text-emerald-400">
                                    {formatPrice(offer ? offer.offerPrice : variant.price)}
                                  </td>
                                  <td className="px-3 py-2">
                                    <span className={available ? 'text-[#0E7C5B]' : 'text-red-600'}>
                                      {available
                                        ? variant.stockQty !== undefined
                                          ? `${variant.stockQty} متوفر`
                                          : 'متوفر'
                                        : 'غير متوفر'}
                                    </span>
                                  </td>
                                  {variants.some((v) => Boolean(v.barcode)) && (
                                    <td className="px-3 py-2 font-mono-num text-[#6B7280]">
                                      {variant.barcode || '—'}
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* Case 2: Matching sibling size products in the same store */}
                {siblingSizes.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="text-[11px] font-bold text-[#4B5563] dark:text-stone-400">
                      مقاسات وأحجام أخرى لنفس الصنف في المتجر ({siblingSizes.length + 1}):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {/* Current product highlighted */}
                      <div className="p-2.5 rounded-xl border-2 border-[#0E7C5B] bg-[#E6F4EF]/60 dark:bg-emerald-950/50 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[#0E7C5B] dark:text-emerald-300 truncate">
                            {product.unitLabel || product.title} (المعروض حالياً)
                          </div>
                          <div className="text-[11px] text-[#4B5563] dark:text-stone-400 truncate">
                            {product.title}
                          </div>
                        </div>
                        <span className="text-xs font-extrabold font-mono-num text-[#0E7C5B] dark:text-emerald-300 shrink-0">
                          {formatPrice(effectiveUnitPrice)}
                        </span>
                      </div>

                      {siblingSizes.map((sib) => (
                        <button
                          key={sib.product.id}
                          type="button"
                          onClick={() => onSwitchProduct?.(sib.product)}
                          className="p-2.5 rounded-xl border border-[#E2DFD7] dark:border-stone-700 bg-[#FAF9F6] dark:bg-stone-800/70 hover:border-[#0E7C5B] flex items-center justify-between gap-2 text-right cursor-pointer transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-[#121619] dark:text-stone-100 truncate">
                              {sib.sizeLabel}
                            </div>
                            <div className="text-[11px] text-[#4B5563] dark:text-stone-400 truncate">
                              {sib.product.title}
                            </div>
                          </div>
                          <span className="text-xs font-extrabold font-mono-num text-[#0E7C5B] dark:text-emerald-400 shrink-0">
                            {formatPrice(sib.product.price)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Case 3: Single standard size fallback */}
                {!hasVariants && siblingSizes.length === 0 && (
                  <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-stone-800/60 border border-[#E2DFD7] dark:border-stone-700 flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-xs font-extrabold text-[#121619] dark:text-stone-100">
                        القياس المتاح: {product.baseUnit || product.unitLabel || 'قطعة'}
                      </div>
                      <div className="text-[11px] text-[#6B7280] dark:text-stone-400">
                        يتوفر هذا الصنف حالياً بالحجم القياسي الموضح أدناه.
                      </div>
                    </div>
                    <div className="text-left font-mono-num">
                      <div className="text-sm font-extrabold text-[#0E7C5B] dark:text-emerald-400">
                        {formatPrice(effectiveUnitPrice)}
                      </div>
                      {offer && (
                        <div className="text-[11px] text-[#6B7280] line-through">
                          {formatPrice(product.price)}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Wholesale / Extra Selling Units */}
                {unitConversions.length > 0 && (
                  <div className="pt-2 border-t border-[#E2DFD7] dark:border-stone-800 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#121619] dark:text-stone-100">
                      <PackageCheck className="w-4 h-4 text-[#0E7C5B]" />
                      <span>عبوات الجملة ووحدات البيع الإضافية ({unitConversions.length})</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {unitConversions.map((unit, idx) => (
                        <div
                          key={`${unit.unitName}-${idx}`}
                          className="p-2.5 rounded-xl bg-[#FAF9F6] dark:bg-stone-800/60 border border-[#E2DFD7] dark:border-stone-700 flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-bold text-[#121619] dark:text-stone-100">
                              {unit.unitName}
                            </div>
                            <div className="text-[11px] text-[#4B5563] dark:text-stone-400">
                              يعادل {unit.factorToBase} × {product.baseUnit || product.unitLabel || 'قطعة'}
                            </div>
                          </div>
                          <div className="text-left font-mono-num shrink-0">
                            <div className="font-extrabold text-[#0A5C43] dark:text-emerald-400 whitespace-nowrap">
                              {formatPrice(unit.salePrice ?? product.price * unit.factorToBase)}
                            </div>
                            {unit.barcode && (
                              <div dir="ltr" className="text-[10px] text-[#4A535E] dark:text-stone-400 whitespace-nowrap">
                                {unit.barcode}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Product Description */}
              <div className="p-3.5 rounded-2xl bg-[#FAF9F6] dark:bg-stone-950/60 border border-[#E2DFD7] dark:border-stone-800 space-y-1.5">
                <h3 className="text-xs font-extrabold text-[#121619] dark:text-stone-200">
                  الوصف والمواصفات الكاملة
                </h3>
                <p className="text-xs sm:text-sm text-[#4B5563] dark:text-stone-300 leading-relaxed whitespace-pre-line">
                  {product.description || 'منتج متوفر للطلب المباشر مع ضمان مطابقة المواصفات وجودة التعبئة.'}
                </p>
              </div>

              {/* Structured Specs Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                <div className="p-2.5 rounded-xl border border-[#E2DFD7] dark:border-stone-800 bg-white dark:bg-stone-900">
                  <span className="block text-[#6B7280] dark:text-stone-400 mb-0.5">
                    حالة المخزون
                  </span>
                  <strong className={canOrder ? 'text-[#0E7C5B] dark:text-emerald-400' : 'text-red-600'}>
                    {canOrder
                      ? activeStockQty != null
                        ? `${activeStockQty} متوفرة حالياً`
                        : 'متوفر للطلب'
                      : 'غير متوفر حالياً'}
                  </strong>
                </div>

                <div className="p-2.5 rounded-xl border border-[#E2DFD7] dark:border-stone-800 bg-white dark:bg-stone-900">
                  <span className="block text-[#6B7280] dark:text-stone-400 mb-0.5">
                    الضمان والفحص
                  </span>
                  <strong className="inline-flex items-center gap-1 text-[#121619] dark:text-stone-100">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                    <span>
                      {product.warrantyIncluded ? 'ضمان مشمول + 24س فحص' : 'فحص الصندوق 24س'}
                    </span>
                  </strong>
                </div>

                <div className="p-2.5 rounded-xl border border-[#E2DFD7] dark:border-stone-800 bg-white dark:bg-stone-900">
                  <span className="block text-[#6B7280] dark:text-stone-400 mb-0.5">
                    وحدة البيع
                  </span>
                  <strong className="text-[#121619] dark:text-stone-100">
                    {selectedVariant
                      ? `${variantGroupLabel}: ${selectedVariant.label}`
                      : product.baseUnit || product.unitLabel || 'قطعة'}
                  </strong>
                </div>

                {activeBarcode && (
                  <div className="p-2.5 rounded-xl border border-[#E2DFD7] dark:border-stone-800 bg-white dark:bg-stone-900">
                    <span className="block text-[#6B7280] dark:text-stone-400 mb-0.5">
                      الباركود / الرمز
                    </span>
                    <strong className="inline-flex items-center gap-1 font-mono-num text-[#121619] dark:text-stone-100">
                      <Barcode className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                      <span className="truncate">{activeBarcode}</span>
                    </strong>
                  </div>
                )}

                {product.estimatedDurationMinutes != null && (
                  <div className="p-2.5 rounded-xl border border-[#E2DFD7] dark:border-stone-800 bg-white dark:bg-stone-900">
                    <span className="block text-[#6B7280] dark:text-stone-400 mb-0.5">
                      المدة المتوقعة
                    </span>
                    <strong className="inline-flex items-center gap-1 text-[#121619] dark:text-stone-100">
                      <Clock className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                      <span>{product.estimatedDurationMinutes} دقيقة</span>
                    </strong>
                  </div>
                )}
              </div>
            </div>
          </div>

          {onSwitchProduct && similarProducts.length > 0 && (
            <SimilarOffersSection
              scope="product"
              heading="عروض ومنتجات مشابهة"
              categoryKey={product.categoryId || product.category}
              categoryLabel={formatCategoryLabel(catLabels.mainName || product.category)}
              governorate={store?.governorate}
              fallbackImage={FALLBACK_PRODUCT_IMG}
              items={similarProducts.map((item) => ({
                id: item.id,
                title: item.title,
                image: item.image,
                category: item.category,
                price: item.price,
              }))}
              onSelectItem={(id) => {
                const next = allProducts.find((p) => p.id === id);
                if (next) onSwitchProduct(next);
              }}
            />
          )}
        </div>

        {/* Sticky Order & Action Footer */}
        <footer className="px-4 sm:px-6 py-3 border-t border-[#E2DFD7] dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-950/80 shrink-0 kanz-safe-bottom space-y-2.5">
          {!isGuest && onIncrementCart && onDecrementCart && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-[#121619] dark:text-stone-200">
                الكمية المطلوبة{selectedVariant ? ` (${selectedVariant.label})` : ''}:
              </span>
              <div className="flex items-center gap-1.5 bg-white dark:bg-stone-800 border border-[#D1CEC5] dark:border-stone-700 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => onDecrementCart(selectedVariant)}
                  disabled={cartQty === 0}
                  aria-label="تقليل الكمية"
                  className="w-8 h-8 flex items-center justify-center font-bold text-[#121619] dark:text-stone-100 rounded-lg bg-[#F7F6F2] dark:bg-stone-900 disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 text-center text-xs font-bold font-mono-num text-[#121619] dark:text-stone-100">
                  {cartQty}
                </span>
                <button
                  type="button"
                  onClick={() => onIncrementCart(selectedVariant)}
                  disabled={!canOrder}
                  aria-label="زيادة الكمية"
                  className="w-8 h-8 flex items-center justify-center font-bold text-[#121619] dark:text-stone-100 rounded-lg bg-[#F7F6F2] dark:bg-stone-900 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {onCheckoutWithProduct && (
              <button
                type="button"
                disabled={!canOrder && !isGuest}
                data-testid="product-detail-checkout-btn"
                onClick={() => onCheckoutWithProduct(selectedVariant)}
                className="flex-1 min-w-[190px] min-h-[44px] py-2.5 px-4 text-xs sm:text-sm font-extrabold text-white rounded-xl shadow-xs transition-opacity hover:opacity-95 flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
                style={{ backgroundColor: ctaColor }}
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {isGuest
                    ? selectedVariant
                      ? `سجّل لطلب (${selectedVariant.label}) · ${formatPrice(effectiveUnitPrice)}`
                      : `سجّل لإتمام الطلب · ${formatPrice(effectiveUnitPrice)}`
                    : storeClosed
                      ? 'المتجر مغلق حالياً'
                      : !canOrder
                        ? hasVariants
                          ? 'هذا المقاس غير متوفر'
                          : 'غير متوفر حالياً'
                        : cartQty > 0
                          ? `إتمام الطلب (${cartQty})`
                          : selectedVariant
                            ? `إضافة (${selectedVariant.label}) للسلة والطلب`
                            : 'إضافة للسلة والطلب'}
                </span>
              </button>
            )}

            {onToggleFollow && (
              <button
                type="button"
                onClick={onToggleFollow}
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[42px] text-xs font-bold rounded-xl border whitespace-nowrap cursor-pointer transition-colors ${
                  isFollowed
                    ? 'bg-[#0E7C5B] border-[#0E7C5B] text-white'
                    : 'border-[#D1CEC5] dark:border-stone-700 bg-white dark:bg-stone-800 hover:bg-[#E2DFD7] text-[#121619] dark:text-stone-200'
                }`}
              >
                <Bell className={`w-3.5 h-3.5 ${isFollowed ? 'fill-white' : ''}`} />
                <span>{isFollowed ? 'تتابع ✓' : 'تنبيه الجديد'}</span>
              </button>
            )}

            {onOpenReview && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenReview();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[42px] text-xs font-bold rounded-xl border border-[#D1CEC5] dark:border-stone-700 bg-white dark:bg-stone-800 hover:bg-[#E2DFD7] text-[#121619] dark:text-stone-200 whitespace-nowrap cursor-pointer"
              >
                <Star className="w-3.5 h-3.5 text-[#F59E0B] fill-[#F59E0B]" />
                <span>تقييم</span>
              </button>
            )}

            {onReport && (
              <button
                type="button"
                data-testid="quickview-report-product-btn"
                onClick={onReport}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[42px] text-xs font-bold rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 text-red-700 dark:text-red-400 whitespace-nowrap cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>إبلاغ</span>
              </button>
            )}
          </div>
        </footer>
      </div>

      {/* Full-Screen Uncropped Image Lightbox */}
      {lightboxOpen && (
        <div
          data-testid="product-image-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`صورة كاملة: ${product.title}`}
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-[200] bg-black/92 backdrop-blur-sm flex flex-col items-center justify-center p-3 sm:p-6"
        >
          <div className="w-full max-w-5xl flex items-center justify-between gap-3 pb-3 text-white">
            <span className="text-xs sm:text-sm font-bold truncate">
              {product.title}
              {selectedVariant ? ` — ${selectedVariant.label}` : ''}
            </span>
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="إغلاق تكبير الصورة"
              className="min-w-[40px] min-h-[40px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex-1 w-full max-w-5xl flex items-center justify-center overflow-hidden rounded-2xl bg-black/40 p-2"
          >
            <img
              src={mainDisplayImage}
              alt={product.title}
              referrerPolicy="no-referrer"
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.fbApplied) {
                  img.dataset.fbApplied = '1';
                  img.src = FALLBACK_PRODUCT_IMG;
                }
              }}
              className="max-w-full max-h-[82dvh] w-auto h-auto object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};
