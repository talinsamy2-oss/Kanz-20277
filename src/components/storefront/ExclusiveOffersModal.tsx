import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Flame,
  Percent,
  ShoppingBag,
  Store,
  Tag,
  X,
} from 'lucide-react';
import type { FlashOfferBannerConfig } from '../../types/platform';
import type { MarketOfferItem } from '../../utils/offersShowcaseEngine';
import { sanitizeSafeMediaUrl } from '../../utils/siteContentEngine';

interface ExclusiveOffersModalProps {
  open: boolean;
  onClose: () => void;
  offers: MarketOfferItem[];
  formatPrice: (yerAmount: number) => string;
  flashOfferBanner?: FlashOfferBannerConfig;
  onSelectOfferProduct: (offer: MarketOfferItem) => void;
  onSelectOfferStore?: (storeId: string) => void;
  onCopyCouponNotice?: (code: string) => void;
}

const FALLBACK_IMG = '/src/assets/images/store_mocha_coffee_1794956799801.jpg';

function formatCountdownShort(endsAt: string | undefined, nowMs: number): string | null {
  if (!endsAt) return null;
  const endMs = Date.parse(endsAt);
  if (!Number.isFinite(endMs) || endMs <= nowMs) return null;
  const diffSec = Math.floor((endMs - nowMs) / 1000);
  const hours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export const ExclusiveOffersModal: React.FC<ExclusiveOffersModalProps> = ({
  open,
  onClose,
  offers,
  formatPrice,
  flashOfferBanner,
  onSelectOfferProduct,
  onSelectOfferStore,
  onCopyCouponNotice,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | 'flash_deal' | 'store_offer'>('all');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedCode, setCopiedCode] = useState('');

  useEffect(() => {
    if (!open) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const hasFlashDeals = useMemo(
    () => offers.some((o) => o.kind === 'flash_deal'),
    [offers]
  );
  const hasStoreOffers = useMemo(
    () => offers.some((o) => o.kind === 'store_offer'),
    [offers]
  );

  const visibleOffers = useMemo(() => {
    if (filterKind === 'all') return offers;
    return offers.filter((o) => o.kind === filterKind);
  }, [offers, filterKind]);

  if (!open) return null;

  const couponCode = flashOfferBanner?.couponCode?.trim();

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(''), 1800);
    } catch {
      // Ignore clipboard failure
    }
    onCopyCouponNotice?.(code);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="العروض الحصرية وعروض الفلاش"
      data-testid="exclusive-offers-modal"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
    >
      <div className="w-full max-w-4xl max-h-[88dvh] bg-white dark:bg-stone-900 border border-[#E6DCCA] dark:border-stone-800 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-[#1C1917] text-white border-b border-[#342F2A] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#DFBE6A] to-[#C19A41] text-[#171614] flex items-center justify-center shrink-0">
              <Percent className="w-5 h-5 stroke-[2.4]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold truncate">
                العروض الحصرية وعروض الفلاش
              </h2>
              <p className="text-xs text-[#CEC4B4] tabular-nums">
                {offers.length} عرض نشط الآن من متاجر كنز المعتمدة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة العروض"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter & Coupon Strip */}
        <div className="px-4 sm:px-6 py-3 bg-[#FAF6EE] dark:bg-stone-800/80 border-b border-[#EAE2D3] dark:border-stone-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setFilterKind('all')}
              className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                filterKind === 'all'
                  ? 'bg-[#1C1917] text-[#FAF6EE]'
                  : 'bg-white dark:bg-stone-900 text-[#575046] dark:text-stone-300 border border-[#E6DCCA] dark:border-stone-700'
              }`}
            >
              كل العروض ({offers.length})
            </button>
            {hasFlashDeals && (
              <button
                type="button"
                onClick={() => setFilterKind('flash_deal')}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  filterKind === 'flash_deal'
                    ? 'bg-[#C8A24D] text-[#171614]'
                    : 'bg-white dark:bg-stone-900 text-[#575046] dark:text-stone-300 border border-[#E6DCCA] dark:border-stone-700'
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>عروض الفلاش</span>
              </button>
            )}
            {hasStoreOffers && (
              <button
                type="button"
                onClick={() => setFilterKind('store_offer')}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  filterKind === 'store_offer'
                    ? 'bg-[#0E7C5B] text-white'
                    : 'bg-white dark:bg-stone-900 text-[#575046] dark:text-stone-300 border border-[#E6DCCA] dark:border-stone-700'
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                <span>عروض المتاجر</span>
              </button>
            )}
          </div>

          {couponCode && (
            <button
              type="button"
              onClick={() => void handleCopyCode(couponCode)}
              className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-stone-900 border border-[#C8A24D] text-xs font-bold text-[#1C1917] dark:text-stone-100 inline-flex items-center gap-2 cursor-pointer hover:bg-[#FAF6EE]"
            >
              {copiedCode === couponCode ? (
                <Check className="w-3.5 h-3.5 text-[#0E7C5B]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#C8A24D]" />
              )}
              <span>
                {copiedCode === couponCode
                  ? `تم نسخ الكود ${couponCode}`
                  : `كود خصم: ${couponCode}`}
              </span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {visibleOffers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D6C9B2] dark:border-stone-700 p-8 text-center space-y-2">
              <Flame className="w-7 h-7 mx-auto text-[#C8A24D]" />
              <p className="text-sm font-bold text-[#1C1917] dark:text-stone-100">
                جاري تحديث قائمة العروض اليومية...
              </p>
              <p className="text-xs text-[#78716C] dark:text-stone-400">
                تصفح المتاجر المعتمدة أو أعد المحاولة خلال لحظات.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {visibleOffers.map((offer) => {
                const countdown = formatCountdownShort(offer.endsAt, nowMs);
                const remainingQty = Math.max(1, offer.allocatedQty - offer.claimedQty);
                return (
                  <article
                    key={offer.id}
                    className="rounded-2xl border border-[#EAE2D3] dark:border-stone-800 bg-white dark:bg-stone-950 overflow-hidden flex flex-col justify-between hover:border-[#C8A24D] transition-colors"
                  >
                    <div>
                      <div className="relative aspect-[16/10] bg-[#F8F4ED] dark:bg-stone-900 p-2 overflow-hidden flex items-center justify-center">
                        <img
                          src={sanitizeSafeMediaUrl(offer.image, FALLBACK_IMG)}
                          alt={offer.title}
                          loading="lazy"
                          className="w-full h-full object-contain rounded-lg"
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (!img.dataset.fbApplied) {
                              img.dataset.fbApplied = '1';
                              img.src = FALLBACK_IMG;
                            }
                          }}
                        />
                        {offer.discountPercent > 0 && (
                          <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[11px] font-extrabold font-mono-num">
                            -{offer.discountPercent}%
                          </span>
                        )}
                        {countdown && (
                          <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-[#1C1917]/90 text-[#FAF6EE] text-[11px] font-mono-num font-bold inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-[#D4AF5A]" />
                            <span>{countdown}</span>
                          </span>
                        )}
                      </div>

                      <div className="p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#78716C] dark:text-stone-400">
                          <span className="truncate font-semibold inline-flex items-center gap-1">
                            <Store className="w-3 h-3 text-[#0E7C5B] shrink-0" />
                            <span>{offer.storeName}</span>
                          </span>
                          <span className="font-mono-num shrink-0">
                            متبقي {remainingQty}
                          </span>
                        </div>
                        <h3 className="text-sm font-extrabold text-[#1C1917] dark:text-stone-100 line-clamp-2 leading-snug">
                          {offer.title}
                        </h3>
                      </div>
                    </div>

                    <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[#F0EAE0] dark:border-stone-800 space-y-2.5">
                      <div className="flex items-baseline justify-between gap-2 font-mono-num">
                        <span className="text-sm font-extrabold text-[#0E7C5B] dark:text-emerald-400 whitespace-nowrap tabular-nums">
                          {formatPrice(offer.dealPrice)}
                        </span>
                        {offer.originalPrice > offer.dealPrice && (
                          <span className="text-[11px] text-[#78716C] line-through whitespace-nowrap tabular-nums">
                            {formatPrice(offer.originalPrice)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {onSelectOfferStore && offer.storeId && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectOfferStore(offer.storeId);
                              onClose();
                            }}
                            className="min-h-[38px] px-3 rounded-xl border border-[#E6DCCA] dark:border-stone-700 text-xs font-bold text-[#1C1917] dark:text-stone-200 hover:bg-[#FAF6EE] dark:hover:bg-stone-800 cursor-pointer shrink-0"
                          >
                            المتجر
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onSelectOfferProduct(offer);
                            onClose();
                          }}
                          className="min-h-[38px] flex-1 px-3 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                          <span>استعرض العرض</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
