import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Clock,
  Eye,
  Heart,
  ImagePlus,
  LayoutGrid,
  List,
  MapPin,
  Navigation,
  Plus,
  Share2,
  ShieldCheck,
  Star,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import type {
  CommissionConfig,
  HarajCategory,
  HarajListing,
  SupportedCurrencyCode,
  YemenGovernorate,
} from '../../types/platform';
import {
  HARAJ_CATEGORY_LABELS,
  HARAJ_CONDITION_LABELS,
  HARAJ_STATUS_LABELS,
} from '../../utils/transportHarajEngine';
import {
  CURRENCY_META,
  SUPPORTED_CURRENCY_CODES,
} from '../../utils/currencyEngine';
import { SimilarOffersSection } from '../ui/SimilarOffersSection';
import { rankSimilarOffers } from '../../utils/similarOffers';
import { resolveHarajImageSrc } from '../../utils/harajMedia';
import {
  HARAJ_FAVORITES_STORAGE_KEY,
  formatHarajPrice,
  formatRelativeTimeAr,
  getHarajCategoryCounts,
  getHarajGovernorateCounts,
  getHarajShortCode,
  getSellerAvatarTone,
  getSellerInitials,
  isListingFresh,
  matchesHarajSearch,
  toggleFavoriteId,
} from '../../utils/harajUiHelpers';
import { notifySystem } from '../../utils/systemNotifications';
import {
  doesGovernorateMatch,
  getGovernorateCenter,
  requestBrowserGeoPosition,
  resolveNearestGovernorate,
  sortItemsByNearestLocation,
  type GeoPoint,
} from '../../utils/geoLocationEngine';
import { HarajSidebar } from './HarajSidebar';
import { mergeSiteContent } from '../../utils/siteContentEngine';
import { sanitizeCardElements, sanitizeGridColumns } from '../../utils/uiLayoutControlEngine';

interface GuestHarajSectionProps {
  listings: HarajListing[];
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortBy?: string;
  externalGovFilter?: string;
  onExternalGovChange?: (gov: string) => void;
  userGeoPoint?: GeoPoint | null;
  onUserGeoPointChange?: (pt: GeoPoint) => void;
  onOpenAuthPrompt: (action: 'post_haraj' | 'message_seller', label: string) => void;
  onNavigateSection: (next: 'storefront' | 'real_estate') => void;
}

const GuestListingThumb: React.FC<{
  src?: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = 'w-full h-full object-cover' }) => {
  const [failed, setFailed] = useState(false);
  const resolved = resolveHarajImageSrc(src);
  if (!resolved || failed) {
    return (
      <div className="w-full h-full bg-[#EFECE4] flex flex-col items-center justify-center text-[#6B7280] gap-1 p-3 text-center">
        <ImagePlus className="w-6 h-6 text-[#9CA3AF]" />
        <span className="text-[10px] font-medium">صورة الإعلان</span>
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

export const GuestHarajSection: React.FC<GuestHarajSectionProps> = ({
  listings,
  governorates,
  config,
  searchQuery,
  onSearchChange,
  sortBy = 'default',
  externalGovFilter,
  onExternalGovChange,
  userGeoPoint,
  onUserGeoPointChange,
  onOpenAuthPrompt,
  onNavigateSection,
}) => {
  const activeGovs = useMemo(
    () => governorates.filter((g) => g.active),
    [governorates]
  );

  const siteContent = useMemo(() => mergeSiteContent(config.siteContent), [config.siteContent]);
  const cardEl = useMemo(() => sanitizeCardElements(siteContent.cardElements), [siteContent.cardElements]);
  const adminGridCols = sanitizeGridColumns(siteContent.gridColumns, 3);
  const adminViewMode: 'list' | 'grid' = siteContent.harajLayoutMode === 'compact_list' ? 'list' : 'grid';

  const [categoryFilter, setCategoryFilter] = useState<'all' | HarajCategory>('all');
  const [localGovFilter, setLocalGovFilter] = useState<string>('all');
  const govFilter = externalGovFilter !== undefined ? externalGovFilter : localGovFilter;
  const setGovFilter = onExternalGovChange || setLocalGovFilter;
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(adminViewMode);
  useEffect(() => {
    setViewMode(adminViewMode);
  }, [adminViewMode]);
  const [displayCurrency, setDisplayCurrency] = useState<SupportedCurrencyCode>('YER');
  const [selectedListing, setSelectedListing] = useState<HarajListing | null>(null);
  const detailScrollRef = useRef<HTMLDivElement>(null);
  const [nearbyBusy, setNearbyBusy] = useState(false);

  const similarListings = useMemo(() => {
    if (!selectedListing) return [];
    return rankSimilarOffers({
      currentId: selectedListing.id,
      items: listings,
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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        HARAJ_FAVORITES_STORAGE_KEY,
        JSON.stringify(favoriteIds)
      );
    } catch {
      // ignore storage errors
    }
  }, [favoriteIds]);

  const categoryCounts = useMemo(
    () => getHarajCategoryCounts(listings),
    [listings]
  );
  const governorateCounts = useMemo(
    () => getHarajGovernorateCounts(listings, activeGovs),
    [listings, activeGovs]
  );
  const totalActiveCount = useMemo(
    () => Object.values(categoryCounts).reduce((acc, n) => acc + n, 0),
    [categoryCounts]
  );

  const filtered = useMemo(() => {
    const matched = listings.filter((item) => {
      if (item.status === 'suspended') return false;
      if (onlyFavorites && !favoriteIds.includes(item.id)) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (govFilter !== 'all' && !doesGovernorateMatch(item.governorate, govFilter)) {
        return false;
      }
      if (!matchesHarajSearch(item, searchQuery)) return false;
      return true;
    });

    if (sortBy === 'nearest') {
      const origin =
        userGeoPoint ||
        (govFilter !== 'all' ? getGovernorateCenter(govFilter) : null);
      if (origin) {
        return sortItemsByNearestLocation(matched, origin);
      }
    }

    return [...matched].sort((a, b) => {
      if (sortBy === 'price_asc') return (a.price || 0) - (b.price || 0);
      if (sortBy === 'price_desc') return (b.price || 0) - (a.price || 0);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [
    listings,
    onlyFavorites,
    favoriteIds,
    categoryFilter,
    govFilter,
    searchQuery,
    sortBy,
    userGeoPoint,
  ]);

  const handleToggleFav = (listingId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const wasFav = favoriteIds.includes(listingId);
    setFavoriteIds((prev) => toggleFavoriteId(prev, listingId));
    notifySystem(
      wasFav ? 'تمت إزالة الإعلان من المفضلة' : 'تم حفظ الإعلان في المفضلة',
      'info'
    );
  };

  const handleNearby = async () => {
    setNearbyBusy(true);
    const res = await requestBrowserGeoPosition({ timeoutMs: 10000 });
    setNearbyBusy(false);
    if (!res.ok) {
      notifySystem(res.message, 'info');
      return;
    }
    onUserGeoPointChange?.(res.coords);
    const resolved = resolveNearestGovernorate(
      res.coords,
      activeGovs.length > 0 ? activeGovs : governorates
    );
    setGovFilter(resolved.governorate);
    notifySystem(
      resolved.insideYemen
        ? `تم تحديد منطقتك الفعلية: ${resolved.governorate}`
        : `موقعك خارج اليمن — عرض أقرب محافظة: ${resolved.governorate}`,
      'success'
    );
  };

  const handleShare = async (listing: HarajListing) => {
    const code = getHarajShortCode(listing.id);
    const priceInfo = formatHarajPrice(
      listing.price,
      displayCurrency,
      config.currencyConfig
    );
    const text = `${listing.title} (${code}) - ${priceInfo.primary}`;
    try {
      const url = `${window.location.origin}${window.location.pathname}?section=haraj&haraj=${encodeURIComponent(listing.id)}`;
      await navigator.clipboard?.writeText(`${text}\n${url}`);
      notifySystem('تم نسخ رابط الإعلان ورمزه للمشاركة', 'success');
    } catch {
      notifySystem(`رمز الإعلان: ${code}`, 'info');
    }
  };

  return (
    <section
      className="space-y-3"
      aria-label="سوق الحراج"
      data-testid="guest-haraj-view"
    >
      {/* Compact Emerald Hero Banner */}
      <div className="rounded-2xl bg-[#0E5B3A] text-white p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex-1 min-w-0 text-right space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FDE68A]">
            <Tag className="w-4 h-4" />
            <span>{siteContent.harajKicker || 'سوق الحراج المباشر في كنز اليمن'}</span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold leading-tight text-balance">
            {siteContent.harajTitle || 'بيع وشراء مباشر بين المستخدمين بكل ثقة'}
          </h1>
          <p className="text-xs text-emerald-50/90 leading-relaxed">
            {siteContent.harajSubtitle || 'سيارات، جوالات، طاقة شمسية، أثاث منزلي، ومعدات مهنية في جميع المحافظات اليمنية مع تفاوض مباشر وإمكانية حفظ المبلغ بالضمان.'}
          </p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-[11px] sm:text-xs font-semibold text-[#FDE68A] font-mono-num tabular-nums">
            <span>{filtered.length} إعلان نشط</span>
            <span aria-hidden="true" className="opacity-60">·</span>
            <span>أول إعلان مجاني فقط</span>
            <span aria-hidden="true" className="opacity-60">·</span>
            <span>
              ثم {(config.harajAdFee ?? config.harajMonthlySubscriptionFee ?? 2000).toLocaleString('en-US')} ر.ي ({config.harajAdDurationDays ?? config.harajSubscriptionDurationDays ?? 30} يوماً)
            </span>
            <span aria-hidden="true" className="opacity-60">·</span>
            <span>{activeGovs.length || 22} محافظة</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            onOpenAuthPrompt('post_haraj', 'نشر إعلان في الحراج')
          }
          className="w-full md:w-auto min-h-[44px] px-4 sm:px-5 rounded-xl bg-[#D4A459] hover:bg-[#E0B56E] text-[#121619] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Plus className="w-4 h-4" />
          <span>أضف إعلان حراج</span>
        </button>
      </div>

      {/* Compact Full-Width Categories & Regions Strip */}
      <div id="guest-haraj-keywords" className="scroll-mt-20">
        <HarajSidebar
          categoryCounts={categoryCounts}
          totalActiveCount={totalActiveCount}
          selectedCategory={categoryFilter}
          onSelectCategory={setCategoryFilter}
          governorateCounts={governorateCounts}
          selectedGov={govFilter}
          onSelectGov={setGovFilter}
          onAddListing={() =>
            onOpenAuthPrompt('post_haraj', 'نشر إعلان في الحراج')
          }
          onNavigateSection={(sec) => {
            if (sec === 'storefront' || sec === 'real_estate') {
              onNavigateSection(sec);
            } else {
              onOpenAuthPrompt('post_haraj', 'طلب ناقل أو تصفح الخدمات');
            }
          }}
          subscriptionFeeYer={
            config.harajAdFee ?? config.harajMonthlySubscriptionFee ?? 2000
          }
          subscriptionDays={
            config.harajAdDurationDays ?? config.harajSubscriptionDurationDays ?? 30
          }
        />
      </div>

          {/* Latest Ads Toolbar (clean single-row hairline strip) */}
          <div className="border-b border-[#E2DFD7] pb-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center justify-between sm:justify-start gap-2">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm sm:text-base font-bold text-[#121619]">
                  أحدث الإعلانات
                </h2>
                <span className="text-xs font-mono-num tabular-nums text-[#6B7280]">
                  · {filtered.length} نتيجة
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={handleNearby}
                disabled={nearbyBusy}
                className="min-h-[36px] px-2.5 sm:px-3 py-1 rounded-xl border border-[#E2DFD7] bg-[#FAF9F5] text-[11px] sm:text-xs font-semibold text-[#374151] hover:border-[#0E5B3A]/50 inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Navigation className="w-3.5 h-3.5 text-[#0E5B3A]" />
                <span>{nearbyBusy ? 'جاري التحديد...' : 'القريب'}</span>
              </button>

              <button
                type="button"
                data-testid="guest-haraj-favorites-toggle"
                aria-pressed={onlyFavorites}
                onClick={() => setOnlyFavorites((v) => !v)}
                className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-xl border text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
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
                data-testid="guest-haraj-currency-select"
                value={displayCurrency}
                onChange={(e) =>
                  setDisplayCurrency(e.target.value as SupportedCurrencyCode)
                }
                className="min-h-[36px] px-2 py-1 rounded-xl border border-[#E2DFD7] bg-[#FAF9F5] text-[11px] sm:text-xs font-semibold text-[#121619] cursor-pointer shrink-0"
              >
                {SUPPORTED_CURRENCY_CODES.map((code) => (
                  <option key={code} value={code}>
                    {CURRENCY_META[code].shortAr}
                  </option>
                ))}
              </select>

              <div
                className="inline-flex items-center gap-0.5 p-0.5 rounded-xl border border-[#E2DFD7] bg-[#FAF9F5] shrink-0"
                role="group"
                aria-label="تبديل نمط العرض"
              >
                <button
                  type="button"
                  aria-label="عرض قائمة"
                  aria-pressed={viewMode === 'list'}
                  onClick={() => setViewMode('list')}
                  className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
                    viewMode === 'list'
                      ? 'bg-[#0E5B3A] text-white'
                      : 'text-[#4B5563]'
                  }`}
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="عرض شبكة"
                  aria-pressed={viewMode === 'grid'}
                  onClick={() => setViewMode('grid')}
                  className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-[#0E5B3A] text-white'
                      : 'text-[#4B5563]'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Empty State or Listings */}
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-[#E2DFD7] bg-white p-8 sm:p-12 text-center space-y-4">
              <Tag className="w-8 h-8 mx-auto text-[#0E5B3A]" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#121619]">
                  {onlyFavorites
                    ? 'لا توجد إعلانات في المفضلة بعد'
                    : searchQuery || categoryFilter !== 'all' || govFilter !== 'all'
                      ? 'لا توجد إعلانات مطابقة لخيارات التصفية الحالية'
                      : 'سوق الحراج جاهز لاستقبال أول إعلان'}
                </h3>
                <p className="text-xs sm:text-sm text-[#4B5563] max-w-md mx-auto leading-relaxed">
                  {onlyFavorites
                    ? 'اضغط على أيقونة القلب في أي إعلان لحفظه والرجوع إليه لاحقاً.'
                    : 'انشر سيارتك، هاتفك، أو معداتك مجاناً ووصلها لآلاف المشترين الموثقين في محافظتك.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onOpenAuthPrompt('post_haraj', 'نشر إعلان في الحراج')
                  }
                  className="min-h-[42px] px-5 rounded-xl bg-[#0E5B3A] hover:bg-[#0B4A2F] text-white text-xs font-bold cursor-pointer"
                >
                  + نشر إعلان الآن
                </button>
                {(onlyFavorites || categoryFilter !== 'all' || govFilter !== 'all' || searchQuery) ? (
                  <button
                    type="button"
                    onClick={() => {
                      setOnlyFavorites(false);
                      setCategoryFilter('all');
                      setGovFilter('all');
                      onSearchChange('');
                    }}
                    className="min-h-[42px] px-5 rounded-xl border border-[#D1CEC5] text-[#374151] text-xs font-semibold hover:bg-[#FAF9F5] cursor-pointer"
                  >
                    إعادة ضبط الفلاتر
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onSearchChange('');
                      onNavigateSection('storefront');
                    }}
                    className="min-h-[42px] px-5 rounded-xl border border-[#D1CEC5] text-[#374151] text-xs font-semibold hover:bg-[#FAF9F5] cursor-pointer"
                  >
                    تصفح المتاجر المعتمدة
                  </button>
                )}
              </div>
            </div>
          ) : viewMode === 'list' ? (
            <div className="flex flex-col gap-3">
              {filtered.map((item) => {
                const isFav = favoriteIds.includes(item.id);
                const priceInfo = formatHarajPrice(
                  item.price,
                  displayCurrency,
                  config.currencyConfig
                );
                const shortCode = getHarajShortCode(item.id);
                const fresh = isListingFresh(item.createdAt) || item.condition === 'new';
                const photoCount = item.images?.length || 0;

                return (
                  <article
                    key={item.id}
                    onClick={() => setSelectedListing(item)}
                    className="bg-white border border-[#CFC8BA] rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-stretch justify-between gap-3.5 hover:border-[#0E7C5B] shadow-[0_1px_3px_rgba(18,22,25,0.05)] hover:shadow-[0_8px_18px_rgba(14,124,91,0.09)] transition-all cursor-pointer group"
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      {cardEl.showImage && (
                        <div className="w-28 h-24 sm:w-36 sm:h-28 rounded-xl bg-[#EFECE4] overflow-hidden relative shrink-0">
                          <GuestListingThumb src={item.images?.[0]} alt={item.title} />
                          {photoCount > 0 && (
                            <span className="absolute bottom-1.5 right-1.5 bg-[#121619]/75 text-white text-[10px] font-mono-num tabular-nums px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                              <Camera className="w-3 h-3" />
                              {photoCount}
                            </span>
                          )}
                        </div>
                      )}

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
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6B7280]">
                          {cardEl.showLocation && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[#0E5B3A]" />
                              {item.governorate} · {item.district}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatRelativeTimeAr(item.createdAt)}
                          </span>
                          {cardEl.showRatingOrViews && (
                            <span className="inline-flex items-center gap-1 font-mono-num tabular-nums">
                              <Eye className="w-3 h-3" />
                              {item.viewsCount || 0}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 border-t sm:border-t-0 pt-2.5 sm:pt-0 border-[#E2DFD7]">
                      <div className="sm:text-left">
                        <div className="text-base sm:text-lg font-bold font-mono-num tabular-nums text-[#0E5B3A] whitespace-nowrap">
                          {priceInfo.primary}
                        </div>
                        {cardEl.showSecondaryPrice && priceInfo.secondary && (
                          <div className="text-[10px] font-mono-num tabular-nums text-[#6B7280]">
                            ≈ {priceInfo.secondary}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] text-[#4B5563]">
                          <span
                            className={`w-6 h-6 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${getSellerAvatarTone(item.sellerId)}`}
                          >
                            {getSellerInitials(item.sellerName)}
                          </span>
                          <span className="max-w-[90px] truncate">{item.sellerName}</span>
                        </span>
                        {cardEl.showQuickAction && (
                          <button
                            type="button"
                            aria-label={isFav ? `إزالة ${item.title} من المفضلة` : `حفظ ${item.title} في المفضلة`}
                            aria-pressed={isFav}
                            onClick={(e) => handleToggleFav(item.id, e)}
                            className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                              isFav
                                ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#DC2626]'
                                : 'bg-[#FAF9F5] border-[#E2DFD7] text-[#6B7280] hover:text-[#DC2626]'
                            }`}
                          >
                            <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 ${
                adminGridCols === 4
                  ? 'xl:grid-cols-4'
                  : adminGridCols === 2
                    ? 'xl:grid-cols-2'
                    : 'xl:grid-cols-3'
              } gap-3.5 sm:gap-4`}
            >
              {filtered.map((item) => {
                const isFav = favoriteIds.includes(item.id);
                const priceInfo = formatHarajPrice(
                  item.price,
                  displayCurrency,
                  config.currencyConfig
                );
                const photoCount = item.images?.length || 0;
                const shortCode = getHarajShortCode(item.id);
                return (
                  <article
                    key={item.id}
                    onClick={() => setSelectedListing(item)}
                    className="bg-white border border-[#CFC8BA] rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[#0E7C5B] shadow-[0_1px_3px_rgba(18,22,25,0.06)] hover:shadow-[0_10px_22px_rgba(14,124,91,0.10)] transition-all duration-200 cursor-pointer group"
                  >
                    <div>
                      {cardEl.showImage && (
                        <div className="aspect-[4/3] bg-[#EFECE4] overflow-hidden relative">
                          <GuestListingThumb src={item.images?.[0]} alt={item.title} />
                          {cardEl.showQuickAction && (
                            <button
                              type="button"
                              aria-label={isFav ? `إزالة ${item.title} من المفضلة` : `حفظ ${item.title} في المفضلة`}
                              aria-pressed={isFav}
                              onClick={(e) => handleToggleFav(item.id, e)}
                              className={`absolute top-2 left-2 w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                                isFav
                                  ? 'bg-[#DC2626] text-white'
                                  : 'bg-[#121619]/60 text-white hover:bg-[#121619]/80'
                              }`}
                            >
                              <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                            </button>
                          )}
                          {photoCount > 0 && (
                            <span className="absolute bottom-2 right-2 bg-[#121619]/75 text-white text-[10px] font-mono-num tabular-nums px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                              <Camera className="w-3 h-3" />
                              {photoCount}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="p-4 space-y-1.5">
                        <div className="text-[11px] text-[#6B7280] flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[#0E7C5B]">
                            {HARAJ_CONDITION_LABELS[item.condition]}
                          </span>
                          <span>·</span>
                          <span className="font-mono-num">{shortCode}</span>
                          {cardEl.showLocation && (
                            <>
                              <span>·</span>
                              <span>{item.governorate}</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-[#121619] line-clamp-2">
                          {item.title}
                        </h3>
                      </div>
                    </div>
                    <div className="px-4 pb-4 pt-2.5 border-t border-[#E2DFD7] flex items-center justify-between gap-2">
                      <div>
                        <div className="text-base font-bold font-mono-num tabular-nums text-[#0E5B3A]">
                          {priceInfo.primary}
                        </div>
                        {cardEl.showSecondaryPrice && priceInfo.secondary && (
                          <div className="text-[10px] font-mono-num tabular-nums text-[#6B7280]">
                            ≈ {priceInfo.secondary}
                          </div>
                        )}
                      </div>
                      <span className="text-[11px] text-[#6B7280]">
                        {formatRelativeTimeAr(item.createdAt)}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

      {/* Guest Listing Quick Preview Modal */}
      {selectedListing && (
        <div
          className="fixed inset-0 z-50 bg-[#121619]/65 backdrop-blur-xs flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label={selectedListing.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedListing(null);
          }}
        >
          <div className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2DFD7] flex items-center justify-between gap-3 bg-[#FCFBF8]">
              <div className="min-w-0">
                <div className="text-xs text-[#6B7280] flex flex-wrap items-center gap-1.5">
                  <span className="font-mono-num font-bold text-[#0E5B3A]">
                    {getHarajShortCode(selectedListing.id)}
                  </span>
                  <span>·</span>
                  <span>{HARAJ_STATUS_LABELS[selectedListing.status]}</span>
                  <span>·</span>
                  <span>{formatRelativeTimeAr(selectedListing.createdAt)}</span>
                </div>
                <h2 className="text-base font-bold text-[#121619] truncate">
                  {selectedListing.title}
                </h2>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleFav(selectedListing.id)}
                  aria-label="حفظ في المفضلة"
                  className="w-9 h-9 rounded-xl border border-[#E2DFD7] flex items-center justify-center cursor-pointer"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      favoriteIds.includes(selectedListing.id)
                        ? 'fill-current text-[#DC2626]'
                        : 'text-[#4B5563]'
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare(selectedListing)}
                  aria-label="نسخ رابط الإعلان"
                  className="w-9 h-9 rounded-xl border border-[#E2DFD7] flex items-center justify-center text-[#4B5563] cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedListing(null)}
                  aria-label="إغلاق"
                  className="w-9 h-9 rounded-xl hover:bg-[#F7F6F2] flex items-center justify-center text-[#4B5563] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div ref={detailScrollRef} className="overflow-y-auto p-5 space-y-4">
              <div className="aspect-[16/10] rounded-2xl overflow-hidden bg-[#121619]">
                <GuestListingThumb
                  src={selectedListing.images?.[0]}
                  alt={selectedListing.title}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E2DFD7] pb-3">
                <div>
                  <div className="text-2xl font-bold font-mono-num tabular-nums text-[#0E5B3A]">
                    {
                      formatHarajPrice(
                        selectedListing.price,
                        displayCurrency,
                        config.currencyConfig
                      ).primary
                    }
                  </div>
                  <div className="text-xs text-[#6B7280]">
                    {selectedListing.negotiable ? 'قابل للتفاوض' : 'سعر نهائي'} ·{' '}
                    {selectedListing.governorate} · {selectedListing.district}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#121619]">
                  <span
                    className={`w-6 h-6 rounded-full text-[10px] inline-flex items-center justify-center ${getSellerAvatarTone(selectedListing.sellerId)}`}
                  >
                    {getSellerInitials(selectedListing.sellerName)}
                  </span>
                  <span>{selectedListing.sellerName}</span>
                  <Star className="w-3.5 h-3.5 text-[#D4A459] fill-current" />
                  <span>{selectedListing.sellerRating}</span>
                </div>
              </div>
              <p className="text-sm text-[#374151] leading-relaxed whitespace-pre-line">
                {selectedListing.description}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const title = selectedListing.title;
                    setSelectedListing(null);
                    onOpenAuthPrompt('message_seller', `التفاوض حول "${title}"`);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#0E5B3A] hover:bg-[#0B4A2F] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>سجّل الدخول للتفاوض والشراء بالضمان</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const title = selectedListing.title;
                    setSelectedListing(null);
                    onOpenAuthPrompt('post_haraj', `طلب ناقل لشحن "${title}"`);
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-[#0E5B3A] text-[#0E5B3A] hover:bg-[#ECFDF5] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Truck className="w-4 h-4" />
                  <span>طلب ناقل للشحن</span>
                </button>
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
                  const next = listings.find((l) => l.id === id);
                  if (next) {
                    setSelectedListing(next);
                    detailScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                onHashtagClick={() => {
                  setCategoryFilter(selectedListing.category);
                  setGovFilter(selectedListing.governorate);
                  setSelectedListing(null);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
