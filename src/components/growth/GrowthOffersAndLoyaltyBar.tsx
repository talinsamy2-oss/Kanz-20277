import React, { useEffect, useState } from 'react';
import { Award, Check, Copy, Search, Share2, Tag } from 'lucide-react';
import type { CouponRecord, LoyaltyTierInfo } from '../../utils/growthAndLoyalty';
import {
  buildReferralShareText,
  buildWhatsAppProductShareText,
  generateReferralCode,
} from '../../utils/growthAndLoyalty';
import { BottomSheetModal } from '../ui/BottomSheetModal';

interface GrowthOffersAndLoyaltyBarProps {
  isAuthenticated: boolean;
  governorate?: string;
  referralUserId?: string;
  referralUserName?: string;
  onSelectSearchQuery?: (query: string) => void;
  onApplyCouponCode?: (code: string) => void;
}

interface LoyaltyStateResponse {
  availablePoints?: number;
  pointsBalance?: number;
  lifetimeEarnedPoints?: number;
  tier?: Partial<LoyaltyTierInfo> | string;
}

const FALLBACK_TIER_LABELS: Record<string, string> = {
  bronze: 'برونزي',
  silver: 'فضي',
  gold: 'ذهبي',
  platinum: 'بلاتيني',
};

function resolveTierLabel(tier: LoyaltyStateResponse['tier']): string {
  if (typeof tier === 'string') return FALLBACK_TIER_LABELS[tier] || tier;
  return tier?.labelAr || 'برونزي';
}

function resolveTierMultiplier(tier: LoyaltyStateResponse['tier']): number {
  if (typeof tier === 'object' && typeof tier?.earnRateMultiplier === 'number') {
    return tier.earnRateMultiplier;
  }
  return 1;
}

function resolvePoints(loyalty: LoyaltyStateResponse): number {
  if (typeof loyalty.availablePoints === 'number') return loyalty.availablePoints;
  if (typeof loyalty.pointsBalance === 'number') return loyalty.pointsBalance;
  return 0;
}

interface SemanticHit {
  id: string;
  title: string;
  price: number;
  storeName: string;
  governorate: string;
  score: number;
}

export const GrowthOffersAndLoyaltyBar: React.FC<GrowthOffersAndLoyaltyBarProps> = ({
  isAuthenticated,
  governorate,
  referralUserId,
  referralUserName,
  onSelectSearchQuery,
  onApplyCouponCode,
}) => {
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [loyalty, setLoyalty] = useState<LoyaltyStateResponse | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState('');
  const [semanticQuery, setSemanticQuery] = useState('');
  const [semanticLoading, setSemanticLoading] = useState(false);
  const [semanticHits, setSemanticHits] = useState<SemanticHit[]>([]);
  const [semanticMode, setSemanticMode] = useState<string>('');

  useEffect(() => {
    let active = true;
    fetch('/api/growth/coupons/active')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { coupons?: CouponRecord[] } | null) => {
        if (active && Array.isArray(data?.coupons)) setCoupons(data.coupons);
      })
      .catch(() => {});

    if (isAuthenticated) {
      fetch('/api/growth/loyalty/me', { credentials: 'include' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: LoyaltyStateResponse | null) => {
          if (active && data) setLoyalty(data);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const handleCopyCoupon = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(''), 1800);
    } catch {
      // ignore clipboard errors
    }
    onApplyCouponCode?.(code);
  };

  const handleShareCoupon = async (coupon: CouponRecord) => {
    const text = buildWhatsAppProductShareText({
      title: coupon.title,
      priceYer: coupon.minSubtotalYer || 0,
      governorate,
      couponCode: coupon.code,
      url: typeof window !== 'undefined' ? window.location.origin : undefined,
    });
    if (navigator.share) {
      try {
        await navigator.share({ title: coupon.title, text });
        return;
      } catch {
        // Fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(coupon.code);
      window.setTimeout(() => setCopiedCode(''), 1800);
    } catch {
      // Ignore
    }
  };

  const runSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = semanticQuery.trim();
    if (!q) return;
    setSemanticLoading(true);
    try {
      const res = await fetch('/api/ai/semantic-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, limit: 6 }),
      });
      if (res.ok) {
        const data = (await res.json()) as { mode?: string; results?: SemanticHit[] };
        setSemanticHits(data.results || []);
        setSemanticMode(data.mode || '');
      }
    } finally {
      setSemanticLoading(false);
    }
  };

  const leadCoupon = coupons[0];
  if (!leadCoupon && !loyalty) return null;

  const loyaltyLabel = loyalty ? resolveTierLabel(loyalty.tier) : '';
  const loyaltyPoints = loyalty ? resolvePoints(loyalty) : 0;
  const loyaltyMultiplier = loyalty ? resolveTierMultiplier(loyalty.tier) : 1;
  const referralCode = isAuthenticated
    ? generateReferralCode(referralUserId, referralUserName)
    : '';

  const handleShareReferral = async () => {
    if (!referralCode) return;
    const text = buildReferralShareText({
      referralCode,
      baseUrl: typeof window !== 'undefined' ? window.location.origin : undefined,
    });
    if (navigator.share) {
      try {
        await navigator.share({ title: 'دعوة إلى كنز اليمن', text });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(referralCode);
      window.setTimeout(() => setCopiedCode(''), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <>
      <section
        aria-label="العروض ونقاط الولاء"
        className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 py-2.5 px-4 rounded-2xl bg-white dark:bg-[#131920] border border-[#E2DFD7] dark:border-slate-800 text-xs shadow-2xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 min-w-0">
            {leadCoupon && (
              <div className="flex items-center gap-2 min-w-0">
                <Tag className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                  {leadCoupon.title}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <button
                  type="button"
                  onClick={() => void handleCopyCoupon(leadCoupon.code)}
                  className="min-h-[36px] font-mono-num font-bold text-[#0E7C5B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedCode === leadCoupon.code ? 'تم النسخ' : leadCoupon.code}
                </button>
              </div>
            )}
            {loyalty && (
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <Award className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>المستوى: {loyaltyLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                  {loyaltyPoints.toLocaleString('ar-YE')} نقطة
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
          >
            العروض والبحث الذكي
          </button>
        </div>
      </section>

      <BottomSheetModal
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="العروض النشطة والبحث الذكي"
        subtitle="ابحث باللهجة اليمنية أو انسخ كود الخصم مباشرة لسلتك"
        testId="growth-offers-sheet"
      >
        <div className="space-y-5">
          {/* Smart Semantic Search */}
          <form onSubmit={(e) => void runSemanticSearch(e)} className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              بحث ذكي يفهم اللهجة اليمنية والمرادفات
            </label>
            <div className="flex gap-2">
              <input
                type="search"
                value={semanticQuery}
                onChange={(e) => setSemanticQuery(e.target.value)}
                placeholder="مثال: عسل سدر أصلي، قهوة حرازية، شاحن سريع..."
                className="flex-1 px-3 py-2 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
              />
              <button
                type="submit"
                disabled={semanticLoading}
                className="px-4 py-2 min-h-[44px] rounded-xl bg-[#0E7C5B] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Search className="w-4 h-4" />
                <span>{semanticLoading ? '...' : 'بحث'}</span>
              </button>
            </div>
            {semanticHits.length > 0 && (
              <div className="pt-2 divide-y divide-slate-100 dark:divide-slate-800">
                <p className="text-[11px] text-slate-500 pb-1.5">
                  {semanticMode === 'embedding'
                    ? 'نتائج مرتبة بالدلالة الذكية'
                    : 'نتائج مطابقة للمرادفات اليمنية'}
                </p>
                {semanticHits.map((hit) => (
                  <button
                    key={hit.id}
                    type="button"
                    onClick={() => {
                      onSelectSearchQuery?.(hit.title);
                      setSheetOpen(false);
                    }}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-right hover:bg-slate-50 dark:hover:bg-slate-800/60 px-2 rounded-lg cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{hit.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {hit.storeName} · {hit.governorate}
                      </p>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-[#0E7C5B] shrink-0">
                      {Math.round(hit.price).toLocaleString('ar-YE')} ر.ي
                    </span>
                  </button>
                ))}
              </div>
            )}
          </form>

          {/* Active Coupons */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
              أكواد الخصم المتاحة
            </h3>
            {coupons.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">لا توجد كوبونات متاحة حالياً.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {coupons.map((coupon) => (
                  <div key={coupon.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {coupon.title}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                        {coupon.discountType === 'percent'
                          ? `خصم ${coupon.discountValue}%`
                          : `خصم ${coupon.discountValue.toLocaleString('ar-YE')} ر.ي`}{' '}
                        · حد أدنى {Math.round(coupon.minSubtotalYer).toLocaleString('ar-YE')} ر.ي
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleShareCoupon(coupon)}
                        aria-label={`مشاركة كود ${coupon.code}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyCoupon(coupon.code)}
                        className="min-h-[44px] px-3.5 rounded-xl bg-[#0E7C5B] text-white text-xs font-mono-num font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedCode === coupon.code ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{coupon.code}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Loyalty Summary */}
          {loyalty && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>برنامج ولاء كنز اليمن · {loyaltyLabel}</span>
                <span className="font-mono-num text-[#0E7C5B]">
                  {loyaltyPoints.toLocaleString('ar-YE')} نقطة
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                تساوي {Math.round(loyaltyPoints * 5).toLocaleString('ar-YE')} ر.ي عند
                الاستبدال (بحد أقصى 25% من قيمة الطلب). مضاعف الكسب الحالي:{' '}
                <span className="font-mono-num font-bold">{loyaltyMultiplier}x</span>
              </p>
            </div>
          )}

          {/* Share & Earn Referral */}
          {referralCode && (
            <div
              data-testid="growth-referral-card"
              className="p-4 rounded-2xl bg-[#ECFDF5] dark:bg-emerald-950/30 border border-[#A7F3D0] dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-bold text-[#065F46] dark:text-emerald-200">
                  شارك واكسب مع أصدقائك
                </p>
                <p className="text-[11px] text-[#047857] dark:text-emerald-300 font-mono-num">
                  رمز دعوتك الخاص: <span className="font-bold">{referralCode}</span>
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyCoupon(referralCode)}
                  className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-[#A7F3D0] text-[#065F46] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedCode === referralCode ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedCode === referralCode ? 'تم النسخ' : 'نسخ'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareReferral()}
                  className="min-h-[40px] px-3 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>مشاركة الدعوة</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </BottomSheetModal>
    </>
  );
};
