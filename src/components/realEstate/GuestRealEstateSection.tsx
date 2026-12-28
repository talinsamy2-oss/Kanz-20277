import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  Camera,
  Clock,
  Eye,
  Heart,
  LayoutGrid,
  List,
  MapPin,
  Maximize2,
  Navigation,
  Phone,
  Plus,
  Share2,
  Truck,
  Video,
  X,
} from 'lucide-react';
import type {
  CommissionConfig,
  RealEstateAd,
  RealEstateCategory,
  RealEstateListingType,
  SupportedCurrencyCode,
  YemenGovernorate,
} from '../../types/platform';
import {
  REAL_ESTATE_CATEGORY_LABELS,
  REAL_ESTATE_FURNISHING_LABELS,
  REAL_ESTATE_LISTING_TYPE_LABELS,
  formatRealEstateSpecsSummary,
  isRealEstateAdExpired,
} from '../../utils/realEstateEngine';
import { SimilarOffersSection } from '../ui/SimilarOffersSection';
import { rankSimilarOffers } from '../../utils/similarOffers';
import {
  CURRENCY_META,
  SUPPORTED_CURRENCY_CODES,
} from '../../utils/currencyEngine';
import { sanitizeSafeMediaUrl } from '../../utils/siteContentEngine';
import {
  REAL_ESTATE_FAVORITES_STORAGE_KEY,
  formatRealEstatePrice,
  formatRelativeTimeAr,
  getRealEstateCategoryCounts,
  getRealEstateGovernorateCounts,
  getRealEstateListingTypeCounts,
  getRealEstateShortCode,
  getSellerAvatarTone,
  getSellerInitials,
  isListingFresh,
  matchesRealEstateSearch,
  toggleFavoriteId,
} from '../../utils/realEstateUiHelpers';
import { resolveRealEstateSubscriptionConfig } from '../../utils/realEstateSubscriptionEngine';
import { notifySystem } from '../../utils/systemNotifications';
import {
  doesGovernorateMatch,
  getGovernorateCenter,
  requestBrowserGeoPosition,
  resolveNearestGovernorate,
  sortItemsByNearestLocation,
  type GeoPoint,
} from '../../utils/geoLocationEngine';
import { RealEstateSidebar } from './RealEstateSidebar';
import { mergeSiteContent } from '../../utils/siteContentEngine';
import { sanitizeCardElements, sanitizeGridColumns } from '../../utils/uiLayoutControlEngine';

interface GuestRealEstateSectionProps {
  ads: RealEstateAd[];
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortBy?: string;
  externalGovFilter?: string;
  onExternalGovChange?: (gov: string) => void;
  userGeoPoint?: GeoPoint | null;
  onUserGeoPointChange?: (pt: GeoPoint) => void;
  onOpenAuthPrompt: (
    action: 'post_real_estate' | 'message_seller',
    label: string
  ) => void;
  onNavigateSection: (next: 'storefront' | 'haraj') => void;
}

const GuestPropertyThumb: React.FC<{
  src?: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = 'w-full h-full object-cover' }) => {
  const [failed, setFailed] = useState(false);
  const resolved = sanitizeSafeMediaUrl(src, '');
  if (!resolved || failed) {
    return (
      <div className="w-full h-full bg-[#EFECE4] flex flex-col items-center justify-center text-[#0E5B3A] gap-1 p-3 text-center">
        <Building2 className="w-6 h-6 opacity-70" />
        <span className="text-[10px] font-medium text-[#6B7280]">صورة العقار</span>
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

export const GuestRealEstateSection: React.FC<GuestRealEstateSectionProps> = ({
  ads,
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
  const subCfg = useMemo(
    () => resolveRealEstateSubscriptionConfig(config),
    [config]
  );

  const siteContent = useMemo(() => mergeSiteContent(config.siteContent), [config.siteContent]);
  const cardEl = useMemo(() => sanitizeCardElements(siteContent.cardElements), [siteContent.cardElements]);
  const adminGridCols = sanitizeGridColumns(siteContent.gridColumns, 3);
  const adminViewMode: 'list' | 'grid' = siteContent.realEstateLayoutMode === 'comparison_rows' ? 'list' : 'grid';

  const [categoryFilter, setCategoryFilter] = useState<'all' | RealEstateCategory>('all');
  const [listingTypeFilter, setListingTypeFilter] = useState<'all' | RealEstateListingType>('all');
  const [localGovFilter, setLocalGovFilter] = useState<string>('all');
  const govFilter = externalGovFilter !== undefined ? externalGovFilter : localGovFilter;
  const setGovFilter = onExternalGovChange || setLocalGovFilter;
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(adminViewMode);
  useEffect(() => {
    setViewMode(adminViewMode);
  }, [adminViewMode]);
  const [displayCurrency, setDisplayCurrency] = useState<SupportedCurrencyCode>('YER');
  const [selectedAd, setSelectedAd] = useState<RealEstateAd | null>(null);
  const detailScrollRef = useRef<HTMLDivElement>(null);
  const [nearbyBusy, setNearbyBusy] = useState(false);

  const similarAds = useMemo(() => {
    if (!selectedAd) return [];
    const activePool = ads.filter((a) => !isRealEstateAdExpired(a));
    return rankSimilarOffers({
      currentId: selectedAd.id,
      items: activePool,
      getId: (a) => a.id,
      getTitle: (a) => a.title,
      getCategory: (a) => a.category,
      getGovernorate: (a) => a.governorate,
      getPrice: (a) => a.price,
      currentCategory: selectedAd.category,
      currentGovernorate: selectedAd.governorate,
      currentTitle: selectedAd.title,
      currentPrice: selectedAd.price,
      limit: 9,
    });
  }, [selectedAd, ads]);

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(REAL_ESTATE_FAVORITES_STORAGE_KEY);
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
        REAL_ESTATE_FAVORITES_STORAGE_KEY,
        JSON.stringify(favoriteIds)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [favoriteIds]);

  const activeAds = useMemo(
    () => ads.filter((a) => a.status === 'active' && !isRealEstateAdExpired(a)),
    [ads]
  );

  const categoryCounts = useMemo(
    () => getRealEstateCategoryCounts(activeAds),
    [activeAds]
  );
  const listingTypeCounts = useMemo(
    () => getRealEstateListingTypeCounts(activeAds),
    [activeAds]
  );
  const governorateCounts = useMemo(
    () => getRealEstateGovernorateCounts(activeAds, activeGovs),
    [activeAds, activeGovs]
  );
  const totalActiveCount = activeAds.length;

  const filtered = useMemo(() => {
    const matched = activeAds.filter((ad) => {
      if (onlyFavorites && !favoriteIds.includes(ad.id)) return false;
      if (categoryFilter !== 'all' && ad.category !== categoryFilter) return false;
      if (listingTypeFilter !== 'all' && ad.listingType !== listingTypeFilter) return false;
      if (govFilter !== 'all' && !doesGovernorateMatch(ad.governorate, govFilter)) {
        return false;
      }
      if (!matchesRealEstateSearch(ad, searchQuery)) return false;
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
    activeAds,
    onlyFavorites,
    favoriteIds,
    categoryFilter,
    listingTypeFilter,
    govFilter,
    searchQuery,
    sortBy,
    userGeoPoint,
  ]);

  const handleToggleFav = (adId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const wasFav = favoriteIds.includes(adId);
    setFavoriteIds((prev) => toggleFavoriteId(prev, adId));
    notifySystem(
      wasFav ? 'تمت إزالة العقار من المفضلة' : 'تم حفظ العقار في المفضلة',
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

  const handleShare = async (ad: RealEstateAd) => {
    const code = getRealEstateShortCode(ad);
    const priceInfo = formatRealEstatePrice(
      ad.price,
      displayCurrency,
      config.currencyConfig
    );
    const text = `${ad.title} (${code}) - ${priceInfo.primary}`;
    try {
      const url = `${window.location.origin}${window.location.pathname}?section=real_estate&ad=${encodeURIComponent(ad.id)}`;
      await navigator.clipboard?.writeText(`${text}\n${url}`);
      notifySystem('تم نسخ رابط العقار ورمزه للمشاركة', 'success');
    } catch {
      notifySystem(`رمز العقار: ${code}`, 'info');
    }
  };

  return (
    <section
      className="space-y-3"
      aria-label="سوق العقارات"
      data-testid="guest-real-estate-view"
    >
      {/* Compact Emerald Hero Banner matching Haraj */}
      <div className="rounded-2xl bg-[#0E5B3A] text-white p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex-1 min-w-0 text-right space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FDE68A]">
            <Building2 className="w-4 h-4" />
            <span>{siteContent.realEstateKicker || 'بوابة العقارات الموثّقة في كنز اليمن'}</span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold leading-tight text-balance">
            {siteContent.realEstateTitle || 'شقق، أراضٍ، فلل، ومحلات تجارية في جميع المحافظات'}
          </h1>
          <p className="text-xs text-emerald-50/90 leading-relaxed max-w-2xl">
            {siteContent.realEstateSubtitle || 'استعرض عروض البيع والإيجار مع المساحة والغرف والموقع الجغرافي والتواصل المباشر مع الملاك والمكاتب العقارية.'}
          </p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-[11px] sm:text-xs font-semibold text-[#FDE68A] font-mono-num tabular-nums">
            <span>{filtered.length} عقار معروض</span>
            <span aria-hidden="true" className="opacity-60">·</span>
            <span>أول إعلان مجاني فقط</span>
            <span aria-hidden="true" className="opacity-60">·</span>
            <span>
              ثم {subCfg.monthlyFeeYer.toLocaleString('en-US')} ر.ي ({subCfg.durationDays} يوماً)
            </span>
            <span aria-hidden="true" className="opacity-60">·</span>
            <span>{activeGovs.length || 22} محافظة</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            onOpenAuthPrompt('post_real_estate', 'إضافة إعلان عقاري')
          }
          className="w-full md:w-auto min-h-[44px] px-4 sm:px-5 rounded-xl bg-[#D4A459] hover:bg-[#E0B56E] text-[#121619] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Plus className="w-4 h-4" />
          <span>أضف إعلان عقار</span>
        </button>
      </div>

      {/* Compact Full-Width Categories, Listing Types & Popular Regions Strip */}
      <div id="guest-real-estate-filters" className="scroll-mt-20">
        <RealEstateSidebar
          categoryCounts={categoryCounts}
          listingTypeCounts={listingTypeCounts}
          totalActiveCount={totalActiveCount}
          selectedCategory={categoryFilter}
          onSelectCategory={setCategoryFilter}
          selectedListingType={listingTypeFilter}
          onSelectListingType={setListingTypeFilter}
          governorateCounts={governorateCounts}
          selectedGov={govFilter}
          onSelectGov={setGovFilter}
          onAddAd={() =>
            onOpenAuthPrompt('post_real_estate', 'إضافة إعلان عقاري')
          }
          onNavigateSection={(sec) => {
            if (sec === 'storefront' || sec === 'haraj') {
              onNavigateSection(sec);
            } else {
              onOpenAuthPrompt('post_real_estate', 'طلب ناقل لنقل الأثاث');
            }
          }}
          subscriptionFeeYer={subCfg.monthlyFeeYer}
          subscriptionDays={subCfg.durationDays}
        />
      </div>

          {/* Latest Properties Toolbar (clean single-row hairline strip) */}
          <div className="border-b border-[#E2DFD7] pb-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm sm:text-base font-bold text-[#121619]">
                أحدث العقارات
              </h2>
              <span className="text-xs font-mono-num tabular-nums text-[#6B7280]">
                · {filtered.length} نتيجة
              </span>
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
                data-testid="guest-real-estate-favorites-toggle"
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
                aria-label="العملة المعروضة في العقارات"
                data-testid="guest-real-estate-currency-select"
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

          {/* Empty State or Property Cards */}
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-[#E2DFD7] bg-white p-8 sm:p-12 text-center space-y-4">
              <Building2 className="w-8 h-8 mx-auto text-[#0E5B3A]" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#121619]">
                  {onlyFavorites
                    ? 'لا توجد عقارات في المفضلة بعد'
                    : searchQuery || categoryFilter !== 'all' || listingTypeFilter !== 'all' || govFilter !== 'all'
                      ? 'لا توجد عقارات مطابقة لخيارات التصفية الحالية'
                      : 'قسم العقارات جاهز لاستقبال أول إعلان'}
                </h3>
                <p className="text-xs sm:text-sm text-[#4B5563] max-w-md mx-auto leading-relaxed">
                  {onlyFavorites
                    ? 'اضغط على أيقونة القلب في أي عقار لحفظه والرجوع إليه لاحقاً.'
                    : 'انشر شقتك أو أرضك أو محلك التجاري مجاناً لأول إعلان ووصله لآلاف الباحثين في محافظتك.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onOpenAuthPrompt('post_real_estate', 'إضافة إعلان عقاري')
                  }
                  className="min-h-[42px] px-5 rounded-xl bg-[#0E5B3A] hover:bg-[#0B4A2F] text-white text-xs font-bold cursor-pointer"
                >
                  + نشر إعلان عقاري الآن
                </button>
                {(onlyFavorites || categoryFilter !== 'all' || listingTypeFilter !== 'all' || govFilter !== 'all' || searchQuery) ? (
                  <button
                    type="button"
                    onClick={() => {
                      setOnlyFavorites(false);
                      setCategoryFilter('all');
                      setListingTypeFilter('all');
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
                      onNavigateSection('haraj');
                    }}
                    className="min-h-[42px] px-5 rounded-xl border border-[#D1CEC5] text-[#374151] text-xs font-semibold hover:bg-[#FAF9F5] cursor-pointer"
                  >
                    تصفح سوق الحراج
                  </button>
                )}
              </div>
            </div>
          ) : viewMode === 'list' ? (
            <div className="flex flex-col gap-3">
              {filtered.map((ad) => {
                const isFav = favoriteIds.includes(ad.id);
                const priceInfo = formatRealEstatePrice(
                  ad.price,
                  displayCurrency,
                  config.currencyConfig
                );
                const shortCode = getRealEstateShortCode(ad);
                const specs = formatRealEstateSpecsSummary(ad);
                const fresh = isListingFresh(ad.createdAt);
                const photoCount = ad.images?.length || 0;

                return (
                  <article
                    key={ad.id}
                    onClick={() => setSelectedAd(ad)}
                    className="bg-white border border-[#E2DFD7] rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-stretch justify-between gap-3.5 hover:border-[#0E5B3A]/60 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      {cardEl.showImage && (
                        <div className="w-28 h-24 sm:w-36 sm:h-28 rounded-xl bg-[#EFECE4] overflow-hidden relative shrink-0">
                          <GuestPropertyThumb src={ad.images?.[0]} alt={ad.title} />
                          {photoCount > 0 && (
                            <span className="absolute bottom-1.5 right-1.5 bg-[#121619]/75 text-white text-[10px] font-mono-num tabular-nums px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                              <Camera className="w-3 h-3" />
                              {photoCount}
                            </span>
                          )}
                          {ad.videoUrl && (
                            <span className="absolute top-1.5 right-1.5 bg-[#121619]/75 text-[#FDE68A] text-[10px] px-1.5 py-0.5 rounded inline-flex items-center gap-0.5">
                              <Video className="w-3 h-3" />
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
                          <span className="font-semibold text-[#9A6F22]">
                            {REAL_ESTATE_LISTING_TYPE_LABELS[ad.listingType]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{REAL_ESTATE_CATEGORY_LABELS[ad.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span dir="ltr" className="font-mono-num inline-block">{shortCode}</span>
                          {cardEl.showVerifiedBadge && ad.verified && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-0.5 text-[#0E7C5B] font-semibold">
                                <BadgeCheck className="w-3 h-3" />
                                موثق
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-[#121619] line-clamp-1">
                          {ad.title}
                        </h3>
                        {specs ? (
                          <p className="text-xs text-[#374151] inline-flex items-center gap-1 line-clamp-1">
                            <Maximize2 className="w-3 h-3 text-[#0E7C5B] shrink-0" />
                            <span>{specs}</span>
                          </p>
                        ) : (
                          <p className="text-xs text-[#4B5563] line-clamp-1">
                            {ad.description}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6B7280]">
                          {cardEl.showLocation && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[#0E5B3A]" />
                              {ad.governorate} · {ad.district}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatRelativeTimeAr(ad.createdAt)}
                          </span>
                          {cardEl.showRatingOrViews && (
                            <span className="inline-flex items-center gap-1 font-mono-num tabular-nums">
                              <Eye className="w-3 h-3" />
                              {ad.viewsCount || 0}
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
                        {ad.periodLabel && (
                          <div className="text-[10px] text-[#6B7280]">
                            / {ad.periodLabel}
                          </div>
                        )}
                        {cardEl.showSecondaryPrice && priceInfo.secondary && (
                          <div className="text-[10px] font-mono-num tabular-nums text-[#6B7280]">
                            ≈ {priceInfo.secondary}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] text-[#4B5563]">
                          <span
                            className={`w-6 h-6 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${getSellerAvatarTone(ad.publisherId)}`}
                          >
                            {getSellerInitials(ad.publisherName)}
                          </span>
                          <span className="max-w-[90px] truncate">{ad.publisherName}</span>
                        </span>
                        {cardEl.showQuickAction && (
                          <button
                            type="button"
                            aria-label={
                              isFav
                                ? `إزالة ${ad.title} من المفضلة`
                                : `حفظ ${ad.title} في المفضلة`
                            }
                            aria-pressed={isFav}
                            onClick={(e) => handleToggleFav(ad.id, e)}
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
              {filtered.map((ad) => {
                const isFav = favoriteIds.includes(ad.id);
                const priceInfo = formatRealEstatePrice(
                  ad.price,
                  displayCurrency,
                  config.currencyConfig
                );
                const shortCode = getRealEstateShortCode(ad);
                const specs = formatRealEstateSpecsSummary(ad);
                const photoCount = ad.images?.length || 0;
                return (
                  <article
                    key={ad.id}
                    onClick={() => setSelectedAd(ad)}
                    className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[#0E5B3A]/60 transition-colors cursor-pointer group"
                  >
                    <div>
                      {cardEl.showImage && (
                        <div className="aspect-[4/3] bg-[#EFECE4] overflow-hidden relative">
                          <GuestPropertyThumb src={ad.images?.[0]} alt={ad.title} />
                          {cardEl.showQuickAction && (
                            <button
                              type="button"
                              aria-label={
                                isFav
                                  ? `إزالة ${ad.title} من المفضلة`
                                  : `حفظ ${ad.title} في المفضلة`
                              }
                              aria-pressed={isFav}
                              onClick={(e) => handleToggleFav(ad.id, e)}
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
                          <span className="font-semibold text-[#9A6F22]">
                            {REAL_ESTATE_LISTING_TYPE_LABELS[ad.listingType]}
                          </span>
                          <span>·</span>
                          <span dir="ltr" className="font-mono-num inline-block">{shortCode}</span>
                          {cardEl.showLocation && (
                            <>
                              <span>·</span>
                              <span>{ad.governorate}</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-[#121619] line-clamp-2">
                          {ad.title}
                        </h3>
                        {specs && (
                          <p className="text-[11px] text-[#4B5563] line-clamp-1">
                            {specs}
                          </p>
                        )}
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
                        {formatRelativeTimeAr(ad.createdAt)}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

      {/* Guest Property Quick Preview Modal */}
      {selectedAd && (
        <div
          className="fixed inset-0 z-50 bg-[#121619]/65 backdrop-blur-xs flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label={selectedAd.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedAd(null);
          }}
        >
          <div className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2DFD7] flex items-center justify-between gap-3 bg-[#FCFBF8]">
              <div className="min-w-0">
                <div className="text-xs text-[#6B7280] flex flex-wrap items-center gap-1.5">
                  <span dir="ltr" className="font-mono-num font-bold text-[#0E5B3A] inline-block">
                    {getRealEstateShortCode(selectedAd)}
                  </span>
                  <span>·</span>
                  <span>{REAL_ESTATE_LISTING_TYPE_LABELS[selectedAd.listingType]}</span>
                  <span>·</span>
                  <span>{formatRelativeTimeAr(selectedAd.createdAt)}</span>
                </div>
                <h2 className="text-base font-bold text-[#121619] truncate">
                  {selectedAd.title}
                </h2>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleFav(selectedAd.id)}
                  aria-label="حفظ في المفضلة"
                  className="w-9 h-9 rounded-xl border border-[#E2DFD7] flex items-center justify-center cursor-pointer"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      favoriteIds.includes(selectedAd.id)
                        ? 'fill-current text-[#DC2626]'
                        : 'text-[#4B5563]'
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare(selectedAd)}
                  aria-label="نسخ رابط العقار"
                  className="w-9 h-9 rounded-xl border border-[#E2DFD7] flex items-center justify-center text-[#4B5563] cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedAd(null)}
                  aria-label="إغلاق"
                  className="w-9 h-9 rounded-xl hover:bg-[#F7F6F2] flex items-center justify-center text-[#4B5563] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div ref={detailScrollRef} className="overflow-y-auto p-5 space-y-4">
              <div className="aspect-[16/10] rounded-2xl overflow-hidden bg-[#121619]">
                <GuestPropertyThumb
                  src={selectedAd.images?.[0]}
                  alt={selectedAd.title}
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E2DFD7] pb-3">
                <div>
                  <div className="text-2xl font-bold font-mono-num tabular-nums text-[#0E5B3A]">
                    {
                      formatRealEstatePrice(
                        selectedAd.price,
                        displayCurrency,
                        config.currencyConfig
                      ).primary
                    }
                  </div>
                  <div className="text-xs text-[#6B7280]">
                    {selectedAd.periodLabel ? `${selectedAd.periodLabel} · ` : ''}
                    {selectedAd.governorate} · {selectedAd.district} · {selectedAd.address}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#121619]">
                  <span
                    className={`w-6 h-6 rounded-full text-[10px] inline-flex items-center justify-center ${getSellerAvatarTone(selectedAd.publisherId)}`}
                  >
                    {getSellerInitials(selectedAd.publisherName)}
                  </span>
                  <span>{selectedAd.publisherName}</span>
                  {selectedAd.verified && (
                    <BadgeCheck className="w-4 h-4 text-[#0E7C5B]" />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-[#FAF9F5] border border-[#E2DFD7] rounded-xl p-3 text-xs">
                <div>
                  <span className="text-[#6B7280] block">المساحة</span>
                  <span className="font-bold text-[#121619]">
                    {selectedAd.areaSquareMeters
                      ? `${selectedAd.areaSquareMeters} م²`
                      : selectedAd.areaLocalMeasure || 'غير محدد'}
                  </span>
                </div>
                <div>
                  <span className="text-[#6B7280] block">الغرف</span>
                  <span className="font-bold text-[#121619]">
                    {selectedAd.roomsCount ? `${selectedAd.roomsCount} غرف` : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#6B7280] block">دورات المياه</span>
                  <span className="font-bold text-[#121619]">
                    {selectedAd.bathroomsCount ? `${selectedAd.bathroomsCount} حمام` : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#6B7280] block">التأثيث</span>
                  <span className="font-bold text-[#121619]">
                    {selectedAd.furnishingStatus
                      ? REAL_ESTATE_FURNISHING_LABELS[selectedAd.furnishingStatus]
                      : '—'}
                  </span>
                </div>
              </div>

              <p className="text-sm text-[#374151] leading-relaxed whitespace-pre-line">
                {selectedAd.description}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const title = selectedAd.title;
                    setSelectedAd(null);
                    onOpenAuthPrompt('message_seller', `التواصل حول "${title}"`);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#0E5B3A] hover:bg-[#0B4A2F] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Phone className="w-4 h-4" />
                  <span>سجّل الدخول للتواصل مع المعلن</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const title = selectedAd.title;
                    setSelectedAd(null);
                    onOpenAuthPrompt('post_real_estate', `طلب نقل عفش لعقار "${title}"`);
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-[#0E5B3A] text-[#0E5B3A] hover:bg-[#ECFDF5] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Truck className="w-4 h-4" />
                  <span>طلب ناقل لنقل العفش</span>
                </button>
              </div>

              <SimilarOffersSection
                scope="real_estate"
                heading="عقارات مشابهة"
                categoryKey={selectedAd.category}
                categoryLabel={REAL_ESTATE_CATEGORY_LABELS[selectedAd.category]}
                governorate={selectedAd.governorate}
                items={similarAds.map((item) => ({
                  id: item.id,
                  title: item.title,
                  image: item.images?.[0],
                  category: item.category,
                  governorate: item.governorate,
                  price: item.price,
                }))}
                onSelectItem={(id) => {
                  const next = ads.find((a) => a.id === id);
                  if (next) {
                    setSelectedAd(next);
                    detailScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                onHashtagClick={() => {
                  setCategoryFilter(selectedAd.category);
                  setGovFilter(selectedAd.governorate);
                  setSelectedAd(null);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
