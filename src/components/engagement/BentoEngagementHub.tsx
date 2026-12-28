import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  Clock,
  Flame,
  Heart,
  Play,
  Sparkles,
  Store,
  Trophy,
  X,
  Bookmark,
  Bell,
  CheckCircle2,
  Trash2,
  Eye,
  Compass,
} from 'lucide-react';
import type { BusinessOffer, ProductVariant, TodayPickConfig } from '../../types/platform';
import {
  mergeMarketFlashDeals,
  toFlashDealItem,
} from '../../utils/offersShowcaseEngine';
import type {
  EngagementFeedResponse,
  EngagementStoryItem,
  FlashDealItem,
} from '../../utils/engagementClient';
import {
  getOrCreateGuestSessionId,
  trackEngagementEvent,
} from '../../utils/engagementClient';
import {
  evaluateFlashDealCountdown,
  type ProtectedActionKind,
} from '../../utils/engagementEngine';
import { notifySystem } from '../../utils/systemNotifications';
import { formatCategoryLabel, formatStoreName } from '../../utils/arabicTextHelper';
import {
  formatVariantCountLabel,
  getCardVariantChips,
  getProductDisplayPriceRange,
} from '../../utils/productVariants';
import { sanitizeSafeMediaUrl } from '../../utils/siteContentEngine';

export interface BentoProductLite {
  id: string;
  storeId: string;
  title: string;
  category: string;
  price: number;
  image: string;
  unitLabel?: string;
  variants?: ProductVariant[];
}

export interface BentoStoreLite {
  id: string;
  name: string;
  category: string;
  governorate: string;
  image: string;
  rating?: number;
}

interface BentoEngagementHubProps {
  isGuest: boolean;
  authToken?: string | null;
  products: BentoProductLite[];
  stores: BentoStoreLite[];
  harajCount: number;
  realEstateCount: number;
  heroImage?: string;
  onSelectProduct?: (productId: string, storeId: string, variantId?: string) => void;
  onSelectStore?: (storeId: string) => void;
  onNavigateSection?: (section: 'storefront' | 'haraj' | 'real_estate') => void;
  onRequireAuth?: (kind: ProtectedActionKind, labelAr: string, retry?: () => void) => void;
  formatPrice?: (amountYer: number) => string;
  gridColumns?: 3 | 4;
  showSecondaryPrice?: boolean;
  todayPick?: TodayPickConfig;
  publishedOffers?: BusinessOffer[];
  requestedTab?: {
    tab: 'recommended' | 'following' | 'deals' | 'recent';
    seq: number;
  };
}

interface MissionItem {
  id: string;
  code: string;
  title: string;
  description: string;
  cadence: 'daily' | 'weekly';
  targetCount: number;
  rewardPoints: number;
  progressCount: number;
  completed: boolean;
  claimed: boolean;
}

interface MissionsState {
  streak: {
    currentStreak: number;
    longestStreak: number;
    checkedInToday: boolean;
    totalMissionsCompleted: number;
  };
  badges: Array<{ code: string; labelAr: string; descriptionAr: string }>;
  allBadges: Array<{ code: string; labelAr: string; descriptionAr: string }>;
  pointsBalance: number;
  missions: MissionItem[];
}

interface CollectionsState {
  favorites: Array<{
    id: string;
    entityType: 'product' | 'haraj' | 'real_estate' | 'store';
    entityId: string;
    title: string;
    image: string | null;
    savedPrice: number | null;
  }>;
  follows: Array<{
    id: string;
    entityType: 'store' | 'craftsman' | 'seller';
    entityId: string;
    entityName: string;
  }>;
  savedSearches: Array<{
    id: string;
    query: string;
    section: string;
    alertEnabled: boolean;
  }>;
}

const FALLBACK_STORY_IMG = '/src/assets/images/store_mocha_coffee_1794956799801.jpg';

const defaultFormatPrice = (n: number) => `${Math.round(n).toLocaleString('en-US')} ر.ي`;

export const BentoEngagementHub: React.FC<BentoEngagementHubProps> = React.memo(({
  isGuest,
  authToken,
  products,
  stores,
  harajCount,
  realEstateCount,
  heroImage = '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
  onSelectProduct,
  onSelectStore,
  onNavigateSection,
  onRequireAuth,
  formatPrice = defaultFormatPrice,
  gridColumns = 4,
  showSecondaryPrice = true,
  todayPick,
  publishedOffers = [],
  requestedTab,
}) => {
  const [feed, setFeed] = useState<EngagementFeedResponse | null>(null);
  const [feedLoading, setFeedLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'recommended' | 'following' | 'deals' | 'recent'>('recommended');

  useEffect(() => {
    if (requestedTab?.tab) {
      setActiveTab(requestedTab.tab);
    }
  }, [requestedTab?.seq, requestedTab?.tab]);
  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(null);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const [missionsData, setMissionsData] = useState<MissionsState | null>(null);
  const [collectionsData, setCollectionsData] = useState<CollectionsState | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [followedStoreIds, setFollowedStoreIds] = useState<Set<string>>(new Set());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [storyProgress, setStoryProgress] = useState(0);

  const authHeaders = () => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) h.Authorization = `Bearer ${authToken}`;
    return h;
  };

  const loadFeed = async () => {
    try {
      const sid = getOrCreateGuestSessionId();
      const res = await fetch(`/api/engagement/feed?sessionId=${encodeURIComponent(sid)}`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as EngagementFeedResponse;
        setFeed(data);
      }
    } catch {
      // Keep UI functional even offline
    } finally {
      setFeedLoading(false);
    }
  };

  const loadCollections = async () => {
    if (isGuest) return;
    try {
      const res = await fetch('/api/engagement/collections', {
        headers: authHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as CollectionsState;
        setCollectionsData(data);
        setFavoriteIds(new Set(data.favorites.map((f) => `${f.entityType}:${f.entityId}`)));
        setFollowedStoreIds(new Set(data.follows.map((fl) => fl.entityId)));
      }
    } catch {
      // Silent
    }
  };

  const loadMissions = async () => {
    if (isGuest) return;
    try {
      const res = await fetch('/api/engagement/missions', {
        headers: authHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as MissionsState;
        setMissionsData(data);
      }
    } catch {
      // Silent
    }
  };

  useEffect(() => {
    void loadFeed();
    if (!isGuest) {
      void loadCollections();
      void loadMissions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGuest, authToken]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const stories = feed?.stories || [];
  const deals = useMemo<FlashDealItem[]>(() => {
    const merged = mergeMarketFlashDeals({
      flashDeals: feed?.flashDeals || [],
      publishedOffers,
      products: products.map((p) => ({
        id: p.id,
        storeId: p.storeId,
        title: p.title,
        price: p.price,
        image: p.image,
        inStock: true,
        isFeatured: false,
      })),
      stores: stores.map((s) => ({
        id: s.id,
        name: s.name,
        isOpen: true,
      })),
      nowMs,
      maxItems: 8,
    });
    return merged.map((item) => toFlashDealItem(item));
  }, [feed?.flashDeals, publishedOffers, products, stores, nowMs]);
  const primaryDeal: FlashDealItem | null = deals[0] || null;
  const activeStory: EngagementStoryItem | null =
    activeStoryIndex !== null ? stories[activeStoryIndex] || null : null;

  useEffect(() => {
    if (!activeStory) return;
    setStoryProgress(0);
    const sid = getOrCreateGuestSessionId();
    void fetch(`/api/engagement/stories/${encodeURIComponent(activeStory.id)}/view`, {
      method: 'POST',
      headers: authHeaders(),
      credentials: 'include',
      body: JSON.stringify({ sessionId: sid }),
    }).then(async (res) => {
      if (res.ok) {
        const data = (await res.json()) as { counted?: boolean };
        if (data.counted) {
          setFeed((prev) =>
            prev
              ? {
                  ...prev,
                  stories: prev.stories.map((s) =>
                    s.id === activeStory.id
                      ? { ...s, viewsCount: s.viewsCount + 1, viewedByMe: true }
                      : s
                  ),
                }
              : prev
          );
        }
      }
    }).catch(() => {});

    const timer = window.setInterval(() => {
      setStoryProgress((prev) => {
        if (prev >= 100) {
          setActiveStoryIndex((idx) =>
            idx !== null && idx < stories.length - 1 ? idx + 1 : null
          );
          return 0;
        }
        return prev + 4;
      });
    }, 220);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStory?.id]);

  const handleToggleFavorite = async (product: BentoProductLite) => {
    if (isGuest) {
      onRequireAuth?.('favorite', `حفظ "${product.title}" في المفضلة`);
      return;
    }
    const key = `product:${product.id}`;
    const prevSaved = favoriteIds.has(key);
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (prevSaved) next.delete(key);
      else next.add(key);
      return next;
    });
    try {
      const res = await fetch('/api/engagement/favorites/toggle', {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          entityType: 'product',
          entityId: product.id,
          title: product.title,
          image: product.image,
          price: product.price,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { saved: boolean };
        notifySystem(
          data.saved ? 'تم الحفظ في المفضلة وتفعيل تنبيه هبوط السعر.' : 'تمت الإزالة من المفضلة.',
          'success'
        );
        void loadCollections();
        void loadMissions();
      } else {
        throw new Error('fail');
      }
    } catch {
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        if (prevSaved) next.add(key);
        else next.delete(key);
        return next;
      });
      notifySystem('تعذر تحديث المفضلة حالياً.', 'error');
    }
  };

  const handleToggleFollow = async (store: BentoStoreLite) => {
    if (isGuest) {
      onRequireAuth?.('follow', `متابعة ${store.name}`);
      return;
    }
    const prevFollowing = followedStoreIds.has(store.id);
    setFollowedStoreIds((prev) => {
      const next = new Set(prev);
      if (prevFollowing) next.delete(store.id);
      else next.add(store.id);
      return next;
    });
    try {
      const res = await fetch('/api/engagement/follows/toggle', {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          entityType: 'store',
          entityId: store.id,
          entityName: store.name,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { following: boolean };
        notifySystem(
          data.following ? `أصبحت تتابع ${store.name}.` : `تم إلغاء متابعة ${store.name}.`,
          'success'
        );
        void loadCollections();
        void loadFeed();
        void loadMissions();
      } else {
        throw new Error('fail');
      }
    } catch {
      setFollowedStoreIds((prev) => {
        const next = new Set(prev);
        if (prevFollowing) next.add(store.id);
        else next.delete(store.id);
        return next;
      });
      notifySystem('تعذر تحديث المتابعة.', 'error');
    }
  };

  const handleLikeStory = async (story: EngagementStoryItem) => {
    if (isGuest) {
      setActiveStoryIndex(null);
      onRequireAuth?.('like_story', `الإعجاب بقصة ${story.authorName}`);
      return;
    }
    try {
      const res = await fetch(`/api/engagement/stories/${encodeURIComponent(story.id)}/like`, {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as { liked: boolean; likesCount: number };
        setFeed((prev) =>
          prev
            ? {
                ...prev,
                stories: prev.stories.map((s) =>
                  s.id === story.id
                    ? { ...s, likedByMe: data.liked, likesCount: data.likesCount }
                    : s
                ),
              }
            : prev
        );
      }
    } catch {
      notifySystem('تعذر تحديث الإعجاب.', 'error');
    }
  };

  const handleDailyCheckIn = async () => {
    if (isGuest) {
      setMissionsOpen(false);
      onRequireAuth?.('claim_mission', 'تسجيل الحضور اليومي وجمع نقاط الولاء');
      return;
    }
    try {
      const res = await fetch('/api/engagement/missions/check-in', {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as { pointsAwarded?: number; isNewCheckIn?: boolean };
        notifySystem(
          data.isNewCheckIn
            ? `تم تسجيل حضور اليوم! +${data.pointsAwarded || 15} نقطة ولاء.`
            : 'تم تسجيل حضورك اليوم مسبقاً — واصل سلسلتك غداً.',
          'success'
        );
        void loadMissions();
      }
    } catch {
      notifySystem('تعذر تسجيل الحضور حالياً.', 'error');
    }
  };

  const handleClaimMission = async (code: string) => {
    try {
      const res = await fetch(`/api/engagement/missions/${encodeURIComponent(code)}/claim`, {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as { pointsAwarded?: number };
        notifySystem(
          data.pointsAwarded ? `مبروك! حصلت على +${data.pointsAwarded} نقطة ولاء.` : 'تم استلام المكافأة مسبقاً.',
          'success'
        );
        void loadMissions();
      }
    } catch {
      notifySystem('تعذر استلام المكافأة.', 'error');
    }
  };

  const handleOpenProduct = (product: BentoProductLite, variantId?: string) => {
    const sid = getOrCreateGuestSessionId();
    trackEngagementEvent(
      'product_view',
      { productId: product.id, storeId: product.storeId, categoryId: product.category, value: product.price },
      authToken
    );
    void fetch('/api/engagement/recently-viewed', {
      method: 'POST',
      headers: authHeaders(),
      credentials: 'include',
      body: JSON.stringify({
        sessionId: sid,
        entityType: 'product',
        entityId: product.id,
        title: product.title,
        image: product.image,
        price: product.price,
        category: product.category,
      }),
    }).catch(() => {});
    onSelectProduct?.(product.id, product.storeId, variantId);
  };

  const productById = new Map(products.map((p) => [p.id, p]));
  const storeById = new Map(stores.map((s) => [s.id, s]));

  const maxDiscoveryItems = gridColumns === 3 ? 6 : 8;

  const displayedProducts: BentoProductLite[] = (() => {
    if (activeTab === 'recommended') {
      const ids = feed?.recommendedProductIds || [];
      const ordered = ids.map((id) => productById.get(id)).filter((p): p is BentoProductLite => Boolean(p));
      return ordered.length > 0 ? ordered.slice(0, maxDiscoveryItems) : products.slice(0, maxDiscoveryItems);
    }
    if (activeTab === 'following') {
      const ids = feed?.followedProductIds || [];
      return ids.map((id) => productById.get(id)).filter((p): p is BentoProductLite => Boolean(p)).slice(0, maxDiscoveryItems);
    }
    if (activeTab === 'deals') {
      return deals
        .map((d) => productById.get(d.productId) || {
          id: d.productId,
          storeId: d.storeId,
          title: d.title,
          category: 'عرض فلاش',
          price: d.dealPrice,
          image: d.image,
        })
        .slice(0, maxDiscoveryItems);
    }
    return (feed?.recentlyViewed || [])
      .filter((r) => r.entityType === 'product')
      .map((r) => productById.get(r.entityId) || {
        id: r.entityId,
        storeId: '',
        title: r.title,
        category: r.category || 'متصفح مؤخراً',
        price: r.price || 0,
        image: r.image || FALLBACK_STORY_IMG,
      })
      .slice(0, maxDiscoveryItems);
  })();

  const dealCountdown = primaryDeal
    ? evaluateFlashDealCountdown(primaryDeal.endsAt, primaryDeal.allocatedQty, primaryDeal.claimedQty, nowMs)
    : null;

  const resolvedFeaturedProduct = useMemo(() => {
    if (todayPick?.enabled && todayPick.productId) {
      const match = products.find((p) => p.id === todayPick.productId);
      if (match) return match;
    }
    return products[0] || null;
  }, [todayPick, products]);

  const featuredProduct = resolvedFeaturedProduct;

  const featuredStore = useMemo(() => {
    if (todayPick?.enabled && todayPick.storeId) {
      const match =
        storeById.get(todayPick.storeId) ||
        stores.find((s) => s.id === todayPick.storeId);
      if (match) return match;
    }
    return (
      (featuredProduct && storeById.get(featuredProduct.storeId)) ||
      stores[0] ||
      null
    );
  }, [todayPick, featuredProduct, storeById, stores]);

  const showcaseBadge =
    (todayPick?.enabled && todayPick.badgeText) || 'مختارات كنز اليوم';
  const showcaseTitle =
    (todayPick?.enabled && todayPick.customTitle) ||
    featuredProduct?.title ||
    'سوق يمني حي يجمع المتاجر والحراج والعقار والمهن في مكان واحد';
  const showcaseDescription =
    (todayPick?.enabled && todayPick.customDescription) ||
    'تصفّح القصص والعروض اليومية، احفظ ما يعجبك لتصلك تنبيهات هبوط السعر، واطلب بثقة مع الضمان المالي.';
  const showcaseImage =
    (todayPick?.enabled && todayPick.customImage) ||
    featuredProduct?.image ||
    heroImage;
  const showcaseCtaLabel =
    (todayPick?.enabled && todayPick.ctaLabel) ||
    (featuredProduct ? 'استعرض العرض' : 'تصفح السوق');

  return (
    <section
      dir="rtl"
      className="space-y-5"
      aria-label="مركز الاستكشاف والتفاعل"
      data-testid="bento-engagement-hub"
    >
      {/* 1. Stories & Reels Ring Strip */}
      <div
        className="rounded-2xl border border-[#CFC8BA] dark:border-stone-700 bg-white dark:bg-stone-900 p-3.5 sm:p-4 shadow-[0_1px_3px_rgba(18,22,25,0.05)]"
        data-testid="stories-strip"
      >
        <div className={`flex items-start sm:items-center justify-between gap-2.5 sm:gap-3 flex-wrap ${stories.length > 0 || feedLoading ? 'mb-3' : ''}`}>
          <div className="min-w-0 flex-1 basis-[190px]">
            <h2 className="text-sm sm:text-base font-extrabold text-[#121619] dark:text-stone-100">
              القصص الحية والمقاطع القصيرة
            </h2>
            <p className="text-xs text-[#4A535E] dark:text-stone-400">
              {stories.length === 0 && !feedLoading
                ? 'لا توجد قصص نشطة حالياً · ستظهر أحدث العروض اليومية هنا.'
                : 'لقطات يومية من المتاجر والمهن وحراج كنز · اضغط للتصفح السريع'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (isGuest) {
                  onRequireAuth?.('favorite', 'عرض المفضلة والمتابعات وتنبيهات الأسعار');
                  return;
                }
                setCollectionsOpen(true);
                void loadCollections();
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              data-testid="open-collections-btn"
            >
              <Bookmark className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              <span>مفضلتي</span>
              {!isGuest && (feed?.summary?.favoritesCount || 0) > 0 && (
                <span className="tabular-nums text-[11px] font-bold text-amber-800 dark:text-amber-300">
                  {feed?.summary.favoritesCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                if (isGuest) {
                  onRequireAuth?.('claim_mission', 'فتح المهام اليومية وجمع نقاط الولاء');
                  return;
                }
                setMissionsOpen(true);
                void loadMissions();
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              data-testid="open-missions-btn"
            >
              <Trophy className="w-4 h-4" />
              <span>المهام</span>
            </button>
          </div>
        </div>

        {(feedLoading || stories.length > 0) && (
        <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-1">
          {feedLoading && stories.length === 0 ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="shrink-0 w-[76px] flex flex-col items-center gap-2 animate-pulse">
                <div className="w-16 h-16 rounded-full bg-stone-200 dark:bg-stone-800" />
                <div className="h-2.5 w-12 rounded bg-stone-200 dark:bg-stone-800" />
              </div>
            ))
          ) : (
            stories.map((story, idx) => (
              <button
                key={story.id}
                type="button"
                onClick={() => setActiveStoryIndex(idx)}
                className="group shrink-0 w-[96px] flex flex-col items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 rounded-xl p-1"
                aria-label={`مشاهدة قصة ${story.authorName}`}
              >
                <span
                  className={`relative block w-16 h-16 rounded-full p-[2.5px] transition-transform duration-150 group-hover:-translate-y-0.5 ${
                    story.viewedByMe
                      ? 'bg-stone-300 dark:bg-stone-700'
                      : 'bg-gradient-to-tr from-amber-700 via-amber-500 to-emerald-600'
                  }`}
                >
                  <span className="block w-full h-full rounded-full overflow-hidden bg-white dark:bg-stone-800 border-2 border-white dark:border-stone-900">
                    <img
                      src={sanitizeSafeMediaUrl(story.mediaUrl, FALLBACK_STORY_IMG)}
                      alt={story.authorName}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (!img.dataset.fbApplied) {
                          img.dataset.fbApplied = '1';
                          img.src = FALLBACK_STORY_IMG;
                        }
                      }}
                    />
                  </span>
                  {story.mediaType === 'video' && (
                    <span className="absolute bottom-0 left-0 w-5 h-5 rounded-full bg-stone-900 text-white flex items-center justify-center border border-white">
                      <Play className="w-2.5 h-2.5 fill-current" />
                    </span>
                  )}
                </span>
                <span className="w-full text-center text-[11px] font-semibold text-stone-800 dark:text-stone-200 line-clamp-2 leading-tight">
                  {formatStoreName(story.authorName)}
                </span>
              </button>
            ))
          )}
        </div>
        )}
      </div>

      {/* 2. Modern Asymmetric Bento Grid Showcase */}
      <div
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
        data-testid="bento-showcase"
      >
        {/* Primary Focal Anchor (7 cols desktop) */}
        <div className="lg:col-span-7 relative overflow-hidden rounded-2xl border border-stone-200/80 dark:border-stone-800 min-h-[215px] sm:min-h-[245px] flex flex-col justify-end">
          <img
            src={sanitizeSafeMediaUrl(showcaseImage, heroImage)}
            alt={showcaseTitle}
            fetchPriority="high"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.dataset.fbApplied) {
                img.dataset.fbApplied = '1';
                img.src = heroImage;
              }
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#090D10]/96 via-[#090D10]/78 to-[#090D10]/32 sm:bg-gradient-to-l sm:from-[#090D10]/95 sm:via-[#090D10]/78 sm:to-[#090D10]/28" />
          <div className="relative z-10 p-5 sm:p-6 text-white space-y-2.5">
            <div className="text-xs font-semibold text-amber-300 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{showcaseBadge}</span>
              <span aria-hidden="true">·</span>
              <span>{featuredStore?.governorate || 'اليمن'}</span>
              {isGuest && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>تصفح مباشر كضيف</span>
                </>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-[28px] font-bold leading-snug text-balance max-w-xl drop-shadow-sm">
              {showcaseTitle}
            </h1>
            <p className="text-xs sm:text-sm text-stone-100/95 max-w-lg leading-relaxed drop-shadow-sm">
              {showcaseDescription}
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (featuredProduct) handleOpenProduct(featuredProduct);
                  else if (featuredStore) onSelectStore?.(featuredStore.id);
                  else onNavigateSection?.('storefront');
                }}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white px-5 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{showcaseCtaLabel}</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
              {featuredStore && (
                <button
                  type="button"
                  onClick={() => void handleToggleFollow(featuredStore)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-sm border border-white/25 text-white px-4 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Store className="w-4 h-4" />
                  <span>
                    {followedStoreIds.has(featuredStore.id) ? 'تتابع المتجر' : `متابعة ${formatStoreName(featuredStore.name)}`}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Asymmetric Stack (5 cols desktop) */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          {/* Flash Deal Spotlight Tile */}
          <div className="rounded-2xl border border-[#CFC8BA] dark:border-stone-700 bg-white dark:bg-stone-900 p-4 flex flex-col justify-between gap-3 shadow-[0_1px_3px_rgba(18,22,25,0.05)]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#9A3412] dark:text-amber-400">
                  <Flame className="w-4 h-4 shrink-0" />
                  <span>عرض فلاش</span>
                  {primaryDeal && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate text-[#4A535E] dark:text-stone-300 font-semibold">{formatStoreName(primaryDeal.storeName)}</span>
                    </>
                  )}
                </div>
                <h3 className="mt-1 text-sm sm:text-base font-extrabold text-[#121619] dark:text-stone-100 line-clamp-1">
                  {primaryDeal ? primaryDeal.title : 'عروض يومية متجددة قريباً'}
                </h3>
              </div>
              {dealCountdown && !dealCountdown.expired && (
                <div
                  className="shrink-0 flex items-center gap-1 rounded-lg border border-[#D8D2C6] dark:border-stone-700 bg-[#F7F6F2] dark:bg-stone-800 px-2.5 py-1.5 text-xs font-mono-num font-bold text-[#121619] dark:text-stone-100 tabular-nums"
                  aria-label="الوقت المتبقي للعرض"
                >
                  <Clock className="w-3.5 h-3.5 text-[#9A3412] dark:text-amber-400" />
                  <span>
                    {dealCountdown.hours}:{dealCountdown.minutes}:{dealCountdown.seconds}
                  </span>
                </div>
              )}
            </div>

            {primaryDeal ? (
              <div className="flex items-center gap-3.5">
                <img
                  src={sanitizeSafeMediaUrl(primaryDeal.image, FALLBACK_STORY_IMG)}
                  alt={primaryDeal.title}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-18 h-18 rounded-xl object-cover shrink-0 bg-[#F7F6F2] border border-[#DFD9CC] dark:border-stone-700"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.dataset.fbApplied) {
                      img.dataset.fbApplied = '1';
                      img.src = FALLBACK_STORY_IMG;
                    }
                  }}
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <span className="text-base sm:text-lg font-extrabold text-[#0A5C43] dark:text-emerald-400 tabular-nums">
                      {formatPrice(primaryDeal.dealPrice)}
                    </span>
                    <span className="text-xs font-medium text-[#6B7280] line-through tabular-nums">
                      {formatPrice(primaryDeal.originalPrice)}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#ECE8E0] dark:bg-stone-800 overflow-hidden">
                    <div
                      className="h-full bg-[#C2410C] rounded-full transition-all"
                      style={{ width: `${Math.max(8, dealCountdown?.percentClaimed || 0)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs font-semibold text-[#4A535E] dark:text-stone-300 tabular-nums">
                    <span>المتبقي: {dealCountdown?.remainingQty ?? 0}</span>
                    <button
                      type="button"
                      onClick={() => {
                        trackEngagementEvent(
                          'flash_deal_click',
                          { dealId: primaryDeal.id, productId: primaryDeal.productId, storeId: primaryDeal.storeId },
                          authToken
                        );
                        onSelectProduct?.(primaryDeal.productId, primaryDeal.storeId);
                      }}
                      className="font-semibold text-amber-800 dark:text-amber-400 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      اطلب العرض ←
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-stone-500">تابع المتاجر المفضلة لتصلك تنبيهات عروض الفلاش فور إطلاقها.</p>
            )}
          </div>

          {/* Mini 2-up Bento Row: Missions Streak + Haraj & Real Estate Live */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                if (isGuest) {
                  onRequireAuth?.('claim_mission', 'بدء سلسلة المهام اليومية وجمع نقاط الولاء');
                  return;
                }
                setMissionsOpen(true);
                void loadMissions();
              }}
              className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 text-right hover:border-amber-600/50 transition-all cursor-pointer flex flex-col justify-between gap-2 min-h-[116px]"
            >
              <div className="flex items-center justify-between">
                <Trophy className="w-5 h-5 text-amber-700 dark:text-amber-400" />
                <span className="text-xs font-bold tabular-nums text-stone-900 dark:text-stone-100">
                  {isGuest ? '+15 نقطة' : `${missionsData?.streak.currentStreak || 0} يوم`}
                </span>
              </div>
              <div>
                <div className="text-sm font-bold text-stone-900 dark:text-stone-100">المهام والشارات</div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                  {isGuest
                    ? 'سجّل لجمع النقاط'
                    : `${missionsData?.pointsBalance || 0} نقطة ولاء`}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection?.('haraj')}
              className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 text-right hover:border-emerald-600/50 transition-all cursor-pointer flex flex-col justify-between gap-2 min-h-[116px]"
            >
              <div className="flex items-center justify-between">
                <Compass className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                <span className="text-xs font-bold tabular-nums text-stone-900 dark:text-stone-100">
                  {harajCount + realEstateCount}
                </span>
              </div>
              <div>
                <div className="text-sm font-bold text-stone-900 dark:text-stone-100">حراج وعقار حي</div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                  {harajCount} حراج · {realEstateCount} عقار
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* 3. Dynamic Personalized Discovery Tabs */}
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-100 dark:bg-stone-800 overflow-x-auto no-scrollbar max-w-full"
            role="tablist"
            aria-label="تبويبات الاكتشاف الشخصي"
          >
            {([
              { id: 'recommended', label: 'موصى لك' },
              { id: 'following', label: 'من متابَعيك' },
              { id: 'deals', label: 'عروض الفلاش' },
              { id: 'recent', label: 'شوهد مؤخراً' },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={activeTab === t.id}
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[40px] px-3.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-sm'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {activeTab === 'following' ? (
            <button
              type="button"
              onClick={() => {
                if (isGuest) onRequireAuth?.('follow', 'متابعة المتاجر لتخصيص هذا الموجز');
                else setCollectionsOpen(true);
              }}
              className="text-xs font-semibold text-amber-800 dark:text-amber-400 hover:underline cursor-pointer"
            >
              إدارة المتابَعات ←
            </button>
          ) : (
            <span className="hidden sm:inline text-xs text-stone-500 dark:text-stone-400 tabular-nums">
              {displayedProducts.length} عنصر · مرتبة حسب اهتماماتك
            </span>
          )}
        </div>

        {displayedProducts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 bg-white/60 dark:bg-stone-900/50 p-6 text-center space-y-2">
            <Sparkles className="w-6 h-6 mx-auto text-stone-400" />
            <p className="text-sm font-semibold text-stone-800 dark:text-stone-200">
              {activeTab === 'following'
                ? isGuest
                  ? 'سجّل دخولك وتابع متاجرك المفضلة ليظهر جديدها هنا.'
                  : 'لم تتابع أي متجر بعد — اضغط متابعة على أي متجر ليصلك جديده.'
                : activeTab === 'recent'
                  ? 'تصفح أي منتج أو عرض وسيظهر تلقائياً في سجل مشاهداتك.'
                  : 'لا توجد عروض مطابقة حالياً.'}
            </p>
          </div>
        ) : (
          <div
            data-testid="bento-discovery-grid"
            className={`grid grid-cols-2 md:grid-cols-3 ${
              gridColumns === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
            } gap-2.5 sm:gap-3.5 lg:gap-4`}
          >
            {displayedProducts.map((product) => {
              const store = storeById.get(product.storeId);
              const isFav = favoriteIds.has(`product:${product.id}`);
              const hasVariants = Boolean(product.variants && product.variants.length > 0);
              const priceRange = hasVariants
                ? getProductDisplayPriceRange({
                    price: product.price,
                    variants: product.variants,
                    inStock: true,
                  })
                : null;
              const variantChips = hasVariants
                ? getCardVariantChips(product.variants, true, 3)
                : { chips: [], extraCount: 0 };
              return (
                <article
                  key={product.id}
                  className="group rounded-2xl border border-[#CFC8BA] dark:border-stone-700 bg-white dark:bg-stone-900 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0E7C5B] shadow-[0_1px_3px_rgba(18,22,25,0.06)] hover:shadow-[0_10px_22px_rgba(14,124,91,0.10)] flex flex-col"
                >
                  <div className="relative aspect-[4/3] bg-white dark:bg-stone-950 border-b border-[#E5E0D6] dark:border-stone-800 p-2.5 overflow-hidden flex items-center justify-center">
                    <img
                      src={sanitizeSafeMediaUrl(product.image, FALLBACK_STORY_IMG)}
                      alt={product.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onClick={() => handleOpenProduct(product)}
                      className="w-full h-full object-contain cursor-pointer transition-transform duration-300 group-hover:scale-[1.04]"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (!img.dataset.fbApplied) {
                          img.dataset.fbApplied = '1';
                          img.src = FALLBACK_STORY_IMG;
                        }
                      }}
                    />
                    {showSecondaryPrice && hasVariants && (
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-[#121619]/85 text-white text-[10px] font-bold pointer-events-none">
                        {formatVariantCountLabel(product.variants)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleToggleFavorite(product)}
                      aria-label={isFav ? `إزالة ${product.title} من المفضلة` : `حفظ ${product.title} في المفضلة`}
                      className={`absolute top-2 left-2 w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center border transition-colors cursor-pointer shadow-xs ${
                        isFav
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white/95 dark:bg-stone-900/95 text-[#374151] dark:text-stone-200 border-[#D5CFC2] dark:border-stone-700 hover:border-rose-400 hover:text-rose-600'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                  <div className="p-3 sm:p-3.5 flex flex-col flex-1 gap-2">
                    <div className="space-y-1 flex-1">
                      <div className="text-[11px] font-medium text-[#4A535E] dark:text-stone-400 truncate">
                        {store ? `${formatCategoryLabel(product.category)} · ${formatStoreName(store.name)}` : formatCategoryLabel(product.category)}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenProduct(product)}
                        className="w-full text-right text-[13px] sm:text-sm font-extrabold text-[#121619] dark:text-stone-100 hover:text-[#0E7C5B] dark:hover:text-emerald-400 line-clamp-2 leading-snug min-h-[2.45rem] cursor-pointer"
                      >
                        {product.title}
                      </button>
                      {showSecondaryPrice && variantChips.chips.length > 0 && (
                        <div
                          data-testid={`card-variants-strip-${product.id}`}
                          className="flex items-center gap-1 overflow-hidden pt-0.5"
                        >
                          {variantChips.chips.map((chip) => (
                            <button
                              key={chip.id}
                              type="button"
                              onClick={() => handleOpenProduct(product, chip.id)}
                              title={`${chip.label} · ${formatPrice(chip.price)}`}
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
                    <div className="flex items-center justify-between gap-2 pt-2.5 mt-auto border-t border-[#EAE5DC] dark:border-stone-800">
                      <div className="min-w-0 leading-tight">
                        <div className="text-[13px] sm:text-[15px] font-extrabold text-[#0A5C43] dark:text-emerald-400 tabular-nums whitespace-nowrap">
                          {priceRange
                            ? priceRange.hasRange
                              ? `من ${formatPrice(priceRange.min)}`
                              : formatPrice(priceRange.min)
                            : formatPrice(product.price)}
                        </div>
                        {showSecondaryPrice && priceRange?.hasRange && (
                          <div className="text-[10px] font-semibold text-[#4A535E] dark:text-stone-400 tabular-nums whitespace-nowrap mt-0.5">
                            حتى {formatPrice(priceRange.max)}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenProduct(product)}
                        className="text-[11px] sm:text-xs font-bold text-[#121619] dark:text-stone-200 hover:text-[#0E7C5B] dark:hover:text-emerald-400 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {hasVariants ? 'الأحجام ←' : 'التفاصيل ←'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Story / Reel Viewer Modal */}
      {activeStory && (
        <div
          className="fixed inset-0 z-[160] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`قصة ${activeStory.authorName}`}
          data-testid="story-viewer-modal"
          onClick={() => setActiveStoryIndex(null)}
        >
          <div
            className="relative w-full max-w-md aspect-[9/16] max-h-[90dvh] rounded-3xl overflow-hidden bg-stone-950 border border-white/15 flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={sanitizeSafeMediaUrl(activeStory.mediaUrl, FALLBACK_STORY_IMG)}
              alt={activeStory.caption}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.fbApplied) {
                  img.dataset.fbApplied = '1';
                  img.src = FALLBACK_STORY_IMG;
                }
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/85" />

            {/* Top Progress + Author */}
            <div className="relative z-10 p-4 space-y-3">
              <div className="flex items-center gap-1.5">
                {stories.map((s, idx) => (
                  <div key={s.id} className="h-1 flex-1 rounded-full bg-white/30 overflow-hidden">
                    <div
                      className="h-full bg-white transition-all duration-150"
                      style={{
                        width:
                          idx < (activeStoryIndex || 0)
                            ? '100%'
                            : idx === activeStoryIndex
                              ? `${storyProgress}%`
                              : '0%',
                      }}
                    />
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 text-white">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full overflow-hidden border border-white/40 shrink-0 bg-stone-800">
                    <img
                      src={sanitizeSafeMediaUrl(activeStory.authorAvatar || activeStory.mediaUrl, FALLBACK_STORY_IMG)}
                      alt={activeStory.authorName}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (!img.dataset.fbApplied) {
                          img.dataset.fbApplied = '1';
                          img.src = FALLBACK_STORY_IMG;
                        }
                      }}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{formatStoreName(activeStory.authorName)}</div>
                    <div className="text-[11px] text-white/75 flex items-center gap-1 tabular-nums">
                      <Eye className="w-3 h-3" />
                      <span>{activeStory.viewsCount} مشاهدة</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="إغلاق القصة"
                  onClick={() => setActiveStoryIndex(null)}
                  className="min-w-[44px] min-h-[44px] rounded-full bg-black/40 hover:bg-black/60 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Bottom Caption & Actions */}
            <div className="relative z-10 p-5 text-white space-y-3">
              <p className="text-sm sm:text-base font-medium leading-relaxed">{activeStory.caption}</p>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const st = activeStory;
                    setActiveStoryIndex(null);
                    if (st.linkedEntityType === 'product' && st.linkedEntityId) {
                      onSelectProduct?.(st.linkedEntityId, st.storeId || '');
                    } else if (st.linkedEntityType === 'store' && st.linkedEntityId) {
                      onSelectStore?.(st.linkedEntityId);
                    } else if (st.linkedEntityType === 'haraj') {
                      onNavigateSection?.('haraj');
                    } else if (st.linkedEntityType === 'real_estate') {
                      onNavigateSection?.('real_estate');
                    }
                  }}
                  className="min-h-[44px] flex-1 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-semibold px-4 transition-colors cursor-pointer"
                >
                  {activeStory.ctaLabel || 'استعرض التفاصيل'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleLikeStory(activeStory)}
                  aria-label="إعجاب بالقصة"
                  className={`min-h-[44px] min-w-[44px] px-3 rounded-xl inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    activeStory.likedByMe
                      ? 'bg-rose-600 border-rose-500 text-white'
                      : 'bg-white/15 border-white/30 text-white hover:bg-white/25'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${activeStory.likedByMe ? 'fill-current' : ''}`} />
                  <span className="text-xs font-bold tabular-nums">{activeStory.likesCount}</span>
                </button>
              </div>
              {stories.length > 1 && (
                <div className="flex items-center justify-between text-xs text-white/80 pt-1">
                  <button
                    type="button"
                    disabled={activeStoryIndex === 0}
                    onClick={() => setActiveStoryIndex((i) => (i !== null && i > 0 ? i - 1 : 0))}
                    className="min-h-[36px] px-2 disabled:opacity-30 cursor-pointer"
                  >
                    → السابقة
                  </button>
                  <button
                    type="button"
                    disabled={activeStoryIndex === stories.length - 1}
                    onClick={() =>
                      setActiveStoryIndex((i) =>
                        i !== null && i < stories.length - 1 ? i + 1 : i
                      )
                    }
                    className="min-h-[36px] px-2 disabled:opacity-30 cursor-pointer"
                  >
                    التالية ←
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Missions & Badges Drawer */}
      {missionsOpen && !isGuest && (
        <div
          className="fixed inset-0 z-[150] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="المهام اليومية والشارات"
          data-testid="missions-drawer"
          onClick={() => setMissionsOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[88dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 space-y-5 kanz-safe-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">المهام اليومية والشارات</h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  رصيدك الحالي:{' '}
                  <strong className="text-amber-800 dark:text-amber-400 tabular-nums">
                    {missionsData?.pointsBalance || 0} نقطة ولاء
                  </strong>
                </p>
              </div>
              <button
                type="button"
                aria-label="إغلاق المهام"
                onClick={() => setMissionsOpen(false)}
                className="min-w-[44px] min-h-[44px] rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200/80 dark:border-stone-700 p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                  سلسلة الحضور: {missionsData?.streak.currentStreak || 0} يوم متتالي
                </div>
                <div className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                  أطول سلسلة: {missionsData?.streak.longestStreak || 0} يوم
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleDailyCheckIn()}
                disabled={missionsData?.streak.checkedInToday}
                className="min-h-[44px] px-4 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {missionsData?.streak.checkedInToday ? 'تم حضور اليوم ✓' : 'سجّل حضور اليوم'}
              </button>
            </div>

            <div className="space-y-2.5">
              {(missionsData?.missions || []).map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl border border-stone-200 dark:border-stone-800 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-stone-900 dark:text-stone-100">{m.title}</div>
                    <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">{m.description}</div>
                    <div className="mt-1.5 text-[11px] text-stone-500 tabular-nums">
                      {m.cadence === 'daily' ? 'يومية' : 'أسبوعية'} · التقدم: {m.progressCount}/{m.targetCount} · +{m.rewardPoints} نقطة
                    </div>
                  </div>
                  {m.claimed ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                  ) : m.completed ? (
                    <button
                      type="button"
                      onClick={() => void handleClaimMission(m.code)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      استلم +{m.rewardPoints}
                    </button>
                  ) : (
                    <span className="text-xs font-semibold text-stone-400 tabular-nums shrink-0">
                      +{m.rewardPoints}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {(missionsData?.allBadges?.length || 0) > 0 && (
              <div className="space-y-2">
                <h4 className="text-sm font-bold text-stone-900 dark:text-stone-100">الشارات</h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {missionsData?.allBadges.map((badge) => {
                    const earned = missionsData.badges.some((b) => b.code === badge.code);
                    return (
                      <div
                        key={badge.code}
                        className={`rounded-xl border p-2.5 text-center ${
                          earned
                            ? 'border-amber-500/60 bg-amber-50 dark:bg-amber-950/30 text-stone-900 dark:text-stone-100'
                            : 'border-stone-200 dark:border-stone-800 opacity-50 text-stone-500'
                        }`}
                      >
                        <div className="text-xs font-bold">{badge.labelAr}</div>
                        <div className="text-[10px] mt-0.5 leading-snug">{badge.descriptionAr}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Favorites, Follows & Saved Searches Drawer */}
      {collectionsOpen && !isGuest && (
        <div
          className="fixed inset-0 z-[150] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="المفضلة والمتابعات وتنبيهات البحث"
          data-testid="collections-drawer"
          onClick={() => setCollectionsOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[88dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 space-y-5 kanz-safe-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">مفضلتي وتنبيهاتي</h3>
              <button
                type="button"
                aria-label="إغلاق المفضلة"
                onClick={() => setCollectionsOpen(false)}
                className="min-w-[44px] min-h-[44px] rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-stone-500 dark:text-stone-400">
                العناصر المحفوظة ({collectionsData?.favorites.length || 0})
              </h4>
              {(collectionsData?.favorites.length || 0) === 0 ? (
                <p className="text-xs text-stone-500 py-2">اضغط أيقونة القلب على أي منتج لحفظه وتفعيل تنبيه هبوط السعر.</p>
              ) : (
                collectionsData?.favorites.map((fav) => (
                  <div
                    key={fav.id}
                    className="rounded-xl border border-stone-200 dark:border-stone-800 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                        {fav.title}
                      </div>
                      <div className="text-[11px] text-stone-500 tabular-nums">
                        {fav.savedPrice ? `السعر وقت الحفظ: ${formatPrice(fav.savedPrice)}` : fav.entityType}
                      </div>
                    </div>
                    <Bell className="w-4 h-4 text-amber-700 shrink-0" />
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-stone-500 dark:text-stone-400">
                المتاجر المتابَعة ({collectionsData?.follows.length || 0})
              </h4>
              {(collectionsData?.follows.length || 0) === 0 ? (
                <p className="text-xs text-stone-500 py-2">لا توجد متابعات بعد.</p>
              ) : (
                collectionsData?.follows.map((fl) => (
                  <div
                    key={fl.id}
                    className="rounded-xl border border-stone-200 dark:border-stone-800 p-3 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCollectionsOpen(false);
                        onSelectStore?.(fl.entityId);
                      }}
                      className="text-sm font-semibold text-stone-900 dark:text-stone-100 hover:text-amber-700 cursor-pointer"
                    >
                      {fl.entityName}
                    </button>
                    <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                      تنبيهات مفعّلة
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-stone-500 dark:text-stone-400">
                البحث المحفوظ وتنبيهاته ({collectionsData?.savedSearches.length || 0})
              </h4>
              {(collectionsData?.savedSearches.length || 0) === 0 ? (
                <p className="text-xs text-stone-500 py-2">احفظ أي بحث لتصلك إشعارات فور توفر عروض مطابقة.</p>
              ) : (
                collectionsData?.savedSearches.map((ss) => (
                  <div
                    key={ss.id}
                    className="rounded-xl border border-stone-200 dark:border-stone-800 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                      {ss.query}
                    </div>
                    <button
                      type="button"
                      aria-label={`حذف بحث ${ss.query}`}
                      onClick={async () => {
                        await fetch(`/api/engagement/saved-searches/${encodeURIComponent(ss.id)}`, {
                          method: 'DELETE',
                          headers: authHeaders(),
                          credentials: 'include',
                        });
                        void loadCollections();
                      }}
                      className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 text-stone-400 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
});
