import type express from 'express';
import crypto from 'node:crypto';
import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { db as sqlDb, isSqlConfigured } from '../src/db/index';
import {
  analyticsEvents,
  engagementMissions,
  entityFollows,
  flashDeals,
  loyaltyLedger,
  merchantStories,
  notifications,
  products as sqlProducts,
  recentlyViewed,
  savedSearches,
  stores as sqlStores,
  storyInteractions,
  userEngagementStreaks,
  userFavorites,
  userMissionProgress,
} from '../src/db/schema';
import type { PermissionKey, PlatformUser, UserRole } from '../src/types/platform';
import type { PlatformDatabase } from './app';
import {
  BADGE_CATALOG,
  buildEngagementFunnel,
  computeNextStreak,
  detectPriceDrop,
  resolveEarnedBadges,
  resolvePeriodKey,
  scorePersonalizedProduct,
} from '../src/utils/engagementEngine';

export interface EngagementRouteDeps {
  app: express.Express;
  db: PlatformDatabase;
  requireActiveActor: (req: express.Request, res: express.Response) => PlatformUser | null;
  getOptionalActor?: (req: express.Request) => PlatformUser | null;
  enforcePermission: (
    req: express.Request,
    res: express.Response,
    permission: PermissionKey
  ) => PlatformUser | null;
  appendAudit: (
    actorName: string,
    actorRole: UserRole,
    action: string,
    target: string,
    severity?: 'info' | 'warning' | 'critical'
  ) => void;
  dispatchNotification?: (params: {
    userId: string;
    type: string;
    title: string;
    body: string;
    section?: string;
    storeId?: string;
  }) => void;
}

const ALLOWED_ANALYTICS_EVENTS = new Set([
  'guest_visit',
  'guest_converted',
  'storefront_visit',
  'category_view',
  'search_submit',
  'product_view',
  'story_view',
  'story_like',
  'flash_deal_click',
  'favorite_add',
  'follow_store',
  'mission_claim',
  'add_to_cart',
  'cart_open',
  'checkout_open',
  'checkout_error',
  'order_created',
]);

const DEFAULT_MISSIONS = [
  {
    id: 'ms-daily-checkin',
    code: 'daily_checkin',
    title: 'حضور اليوم في السوق',
    description: 'سجّل حضورك اليومي وحافظ على سلسلة النشاط المتتالية.',
    cadence: 'daily' as const,
    actionType: 'check_in' as const,
    targetCount: 1,
    rewardPoints: 15,
    badgeCode: 'explorer',
    active: true,
    sortOrder: 1,
  },
  {
    id: 'ms-daily-stories',
    code: 'daily_watch_story',
    title: 'شاهد قصص المتاجر',
    description: 'استعرض قصتين من أحدث عروض التجار والحرفيين اليوم.',
    cadence: 'daily' as const,
    actionType: 'view_story' as const,
    targetCount: 2,
    rewardPoints: 25,
    badgeCode: 'explorer',
    active: true,
    sortOrder: 2,
  },
  {
    id: 'ms-daily-favorite',
    code: 'daily_save_favorite',
    title: 'احفظ عرضاً يهمّك',
    description: 'أضف منتجاً أو إعلاناً للمفضلة لتصلك تنبيهات هبوط السعر.',
    cadence: 'daily' as const,
    actionType: 'save_favorite' as const,
    targetCount: 1,
    rewardPoints: 20,
    badgeCode: 'curator',
    active: true,
    sortOrder: 3,
  },
  {
    id: 'ms-weekly-follow',
    code: 'weekly_follow_store',
    title: 'تابع متجراً موثوقاً',
    description: 'تابع متجراً أو حرفياً هذا الأسبوع ليصلك جديده أولاً بأول.',
    cadence: 'weekly' as const,
    actionType: 'follow_store' as const,
    targetCount: 1,
    rewardPoints: 40,
    badgeCode: 'follower',
    active: true,
    sortOrder: 4,
  },
  {
    id: 'ms-weekly-order',
    code: 'weekly_complete_order',
    title: 'أتمم طلباً في السوق',
    description: 'نفّذ طلباً مؤكداً هذا الأسبوع واحصل على مكافأة ولاء إضافية.',
    cadence: 'weekly' as const,
    actionType: 'complete_order' as const,
    targetCount: 1,
    rewardPoints: 100,
    badgeCode: 'champion',
    active: true,
    sortOrder: 5,
  },
];

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

function resolveActorKey(actor: PlatformUser | null, sessionIdRaw?: unknown): string {
  if (actor?.id) return `u:${actor.id}`;
  const cleanSession = String(sessionIdRaw || '').trim().slice(0, 80);
  if (cleanSession) return `g:${cleanSession}`;
  return 'g:anonymous';
}

export async function recordAnalyticsEventSql(params: {
  name: string;
  sessionId?: string | null;
  userId?: string | null;
  storeId?: string | null;
  productId?: string | null;
  categoryId?: string | null;
  storyId?: string | null;
  dealId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  searchQuery?: string | null;
  resultCount?: number | null;
  qty?: number | null;
  value?: number | null;
  reason?: string | null;
  occurredAt?: string | null;
}): Promise<void> {
  if (!ALLOWED_ANALYTICS_EVENTS.has(params.name)) return;
  if (!isSqlConfigured()) return;
  try {
    await sqlDb.insert(analyticsEvents).values({
      id: makeId('ev'),
      name: params.name,
      sessionId: params.sessionId ? String(params.sessionId).slice(0, 80) : null,
      userId: params.userId ? String(params.userId).slice(0, 80) : null,
      isGuest: !params.userId,
      storeId: params.storeId ? String(params.storeId).slice(0, 80) : null,
      productId: params.productId ? String(params.productId).slice(0, 80) : null,
      categoryId: params.categoryId ? String(params.categoryId).slice(0, 80) : null,
      storyId: params.storyId ? String(params.storyId).slice(0, 80) : null,
      dealId: params.dealId ? String(params.dealId).slice(0, 80) : null,
      entityType: params.entityType ? String(params.entityType).slice(0, 40) : null,
      entityId: params.entityId ? String(params.entityId).slice(0, 80) : null,
      searchQuery: params.searchQuery ? String(params.searchQuery).slice(0, 80) : null,
      resultCount: typeof params.resultCount === 'number' ? Math.round(params.resultCount) : null,
      qty: typeof params.qty === 'number' ? Math.round(params.qty) : null,
      value: typeof params.value === 'number' ? params.value : null,
      reason: params.reason ? String(params.reason).slice(0, 120) : null,
      occurredAt: params.occurredAt || new Date().toISOString(),
    });
  } catch {
    // Analytics writes must never break user flows
  }
}

async function ensureDefaultMissionsSeeded(): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    const existing = await sqlDb.select({ id: engagementMissions.id }).from(engagementMissions).limit(1);
    if (existing.length > 0) return;
    await sqlDb
      .insert(engagementMissions)
      .values(DEFAULT_MISSIONS)
      .onConflictDoNothing();
  } catch {
    // Ignore transient seed race
  }
}

async function ensureEngagementShowcaseSeeded(db: PlatformDatabase): Promise<void> {
  if (!isSqlConfigured()) return;
  const now = Date.now();
  const expiresIso = new Date(now + 7 * 86_400_000).toISOString();
  const createdIso = new Date(now).toISOString();

  const HONEY_ASSET_URL = '/src/assets/images/store_sidr_honey_1794956799738.jpg';
  const BAD_HONEY_URL_FRAGMENT = 'photo-1587049352846-4a222e784d38';

  try {
    // Heal known mismatched watermelon URL on seeded Sidr honey store & product (both memory & SQL)
    for (const s of db.stores || []) {
      if (s.id === 'st-2' && (s.image || '').includes(BAD_HONEY_URL_FRAGMENT)) {
        s.image = HONEY_ASSET_URL;
      }
    }
    for (const p of db.products || []) {
      if (p.id === 'prd-201' && (p.image || '').includes(BAD_HONEY_URL_FRAGMENT)) {
        p.image = HONEY_ASSET_URL;
      }
    }
    const sqlHoneyStore = await sqlDb
      .select({ id: sqlStores.id, image: sqlStores.image })
      .from(sqlStores)
      .where(eq(sqlStores.id, 'st-2'))
      .limit(1);
    if (sqlHoneyStore[0] && (sqlHoneyStore[0].image || '').includes(BAD_HONEY_URL_FRAGMENT)) {
      await sqlDb
        .update(sqlStores)
        .set({ image: HONEY_ASSET_URL })
        .where(eq(sqlStores.id, 'st-2'));
    }
    const sqlHoneyProd = await sqlDb
      .select({ id: sqlProducts.id, image: sqlProducts.image })
      .from(sqlProducts)
      .where(eq(sqlProducts.id, 'prd-201'))
      .limit(1);
    if (sqlHoneyProd[0] && (sqlHoneyProd[0].image || '').includes(BAD_HONEY_URL_FRAGMENT)) {
      await sqlDb
        .update(sqlProducts)
        .set({ image: HONEY_ASSET_URL })
        .where(eq(sqlProducts.id, 'prd-201'));
    }

    const existingStories = await sqlDb.select({ id: merchantStories.id }).from(merchantStories).limit(1);
    if (existingStories.length === 0) {
      const seedStories: Array<typeof merchantStories.$inferInsert> = [];
      const openStores = (db.stores || []).filter((s) => s.isOpen).slice(0, 4);
      openStores.forEach((store, idx) => {
        const storeProds = (db.products || []).filter((p) => p.storeId === store.id);
        const linkedProd =
          storeProds.find((p) => p.id === 'prd-201' || p.id.startsWith('prd-')) ||
          storeProds[0];
        seedStories.push({
          id: `st-seed-${store.id}`,
          authorUserId: store.ownerId || 'system',
          storeId: store.id,
          authorName: store.name,
          authorAvatar: store.image || null,
          mediaType: 'image',
          mediaUrl: linkedProd?.image || store.image || '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
          caption: linkedProd
            ? `${linkedProd.title} — جاهز للطلب والتوصيل السريع من ${store.governorate}`
            : `تشكيلة اليوم الجديدة في ${store.name} · ${store.governorate}`,
          ctaLabel: linkedProd ? 'شاهد المنتج' : 'تصفح المتجر',
          linkedEntityType: linkedProd ? 'product' : 'store',
          linkedEntityId: linkedProd ? linkedProd.id : store.id,
          viewsCount: 18 + idx * 9,
          likesCount: 4 + idx * 2,
          active: true,
          expiresAt: expiresIso,
          createdAt: createdIso,
        });
      });
      const firstHaraj = (db.harajListings || []).find((h) => h.status === 'active');
      if (firstHaraj) {
        seedStories.push({
          id: `st-seed-haraj-${firstHaraj.id}`,
          authorUserId: firstHaraj.sellerId,
          storeId: null,
          authorName: 'حراج كنز المباشر',
          authorAvatar: firstHaraj.images?.[0] || null,
          mediaType: 'image',
          mediaUrl: firstHaraj.images?.[0] || '/src/assets/images/haraj_laptop_pro_1795634363580.jpg',
          caption: `${firstHaraj.title} · عرض مباشر قابل للتفاوض مع ضمان مالي`,
          ctaLabel: 'افتح الإعلان',
          linkedEntityType: 'haraj',
          linkedEntityId: firstHaraj.id,
          viewsCount: 24,
          likesCount: 7,
          active: true,
          expiresAt: expiresIso,
          createdAt: createdIso,
        });
      }
      if (seedStories.length > 0) {
        await sqlDb.insert(merchantStories).values(seedStories).onConflictDoNothing();
      }
    } else {
      // Heal known bad honey showcase story (mismatched watermelon avatar / facial tissue photo)
      const honeyStore = (db.stores || []).find((s) => s.id === 'st-2');
      const honeyProd = (db.products || []).find((p) => p.id === 'prd-201');
      if (honeyStore && honeyProd) {
        const currentHoneyStory = await sqlDb
          .select()
          .from(merchantStories)
          .where(eq(merchantStories.id, 'st-seed-st-2'))
          .limit(1);
        const row = currentHoneyStory[0];
        if (
          row &&
          (row.linkedEntityId === 'prod-1795906668846-576' ||
            (row.authorAvatar || '').includes(BAD_HONEY_URL_FRAGMENT) ||
            (row.mediaUrl || '').includes(BAD_HONEY_URL_FRAGMENT))
        ) {
          await sqlDb
            .update(merchantStories)
            .set({
              authorAvatar: HONEY_ASSET_URL,
              mediaUrl: HONEY_ASSET_URL,
              caption: `${honeyProd.title} — جاهز للطلب والتوصيل السريع من ${honeyStore.governorate}`,
              linkedEntityType: 'product',
              linkedEntityId: honeyProd.id,
              ctaLabel: 'شاهد المنتج',
            })
            .where(eq(merchantStories.id, 'st-seed-st-2'));
        }
      }
    }

    const nowIsoCheck = new Date(now).toISOString();
    const activeDeals = await sqlDb
      .select({ id: flashDeals.id })
      .from(flashDeals)
      .where(and(eq(flashDeals.active, true), gte(flashDeals.endsAt, nowIsoCheck)))
      .limit(1);

    if (activeDeals.length === 0) {
      const existingDeals = await sqlDb.select({ id: flashDeals.id }).from(flashDeals).limit(10);
      const storeMap = new Map((db.stores || []).map((s) => [s.id, s]));
      const candidateProducts = (db.products || [])
        .filter((p) => p.inStock !== false && p.price > 0)
        .slice(0, 3);
      if (existingDeals.length === 0) {
        const dealRows: Array<typeof flashDeals.$inferInsert> = candidateProducts.map((product, idx) => {
          const discountRate = idx === 0 ? 0.2 : idx === 1 ? 0.15 : 0.12;
          const dealPrice = Math.max(100, Math.round(product.price * (1 - discountRate)));
          return {
            id: `fd-seed-${product.id}`,
            storeId: product.storeId,
            storeName: storeMap.get(product.storeId)?.name || 'متجر كنز',
            productId: product.id,
            title: product.title,
            image: product.image,
            originalPrice: product.price,
            dealPrice,
            allocatedQty: 20 - idx * 4,
            claimedQty: 4 + idx * 2,
            startsAt: createdIso,
            endsAt: new Date(now + (36 + idx * 12) * 3600_000).toISOString(),
            active: true,
            createdAt: createdIso,
            updatedAt: createdIso,
          };
        });
        if (dealRows.length > 0) {
          await sqlDb.insert(flashDeals).values(dealRows).onConflictDoNothing();
        }
      } else {
        const seedRows = existingDeals.filter((d) => d.id.startsWith('fd-seed-'));
        for (let idx = 0; idx < seedRows.length; idx += 1) {
          await sqlDb
            .update(flashDeals)
            .set({
              active: true,
              startsAt: createdIso,
              endsAt: new Date(now + (36 + idx * 12) * 3600_000).toISOString(),
              claimedQty: 4 + idx * 2,
              updatedAt: createdIso,
            })
            .where(eq(flashDeals.id, seedRows[idx].id));
        }
      }
    }

    // Heal known watermelon image on seeded honey flash deal
    const currentHoneyDeal = await sqlDb
      .select()
      .from(flashDeals)
      .where(eq(flashDeals.id, 'fd-seed-prd-201'))
      .limit(1);
    const dealRow = currentHoneyDeal[0];
    if (dealRow && (dealRow.image || '').includes(BAD_HONEY_URL_FRAGMENT)) {
      await sqlDb
        .update(flashDeals)
        .set({
          image: HONEY_ASSET_URL,
          updatedAt: new Date(now).toISOString(),
        })
        .where(eq(flashDeals.id, 'fd-seed-prd-201'));
    }
  } catch {
    // Ignore seed failure gracefully
  }
}

function mergeDealsWithCatalogFallbacks(
  db: PlatformDatabase,
  sqlDeals: Array<typeof flashDeals.$inferSelect>,
  storeIdFilter?: string
): Array<typeof flashDeals.$inferSelect> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const storeMap = new Map((db.stores || []).map((s) => [s.id, s]));
  const productMap = new Map((db.products || []).map((p) => [p.id, p]));
  const result = [...sqlDeals];
  const seenProductIds = new Set(result.map((d) => d.productId));

  for (const offer of db.businessOffers || []) {
    if (!offer || !offer.publishedToStorefront || offer.status !== 'active') continue;
    if (storeIdFilter && offer.storeId !== storeIdFilter) continue;
    const endMs = offer.endsAt ? Date.parse(offer.endsAt) : NaN;
    if (Number.isFinite(endMs) && endMs <= nowMs) continue;
    if (offer.maxQuantity > 0 && offer.soldQuantity >= offer.maxQuantity) continue;
    if (seenProductIds.has(offer.productId)) continue;
    const prod = productMap.get(offer.productId);
    const store = storeMap.get(offer.storeId);
    if (prod && prod.inStock === false) continue;
    if (store && store.isOpen === false) continue;
    seenProductIds.add(offer.productId);
    result.push({
      id: offer.id,
      storeId: offer.storeId,
      storeName: store?.name || 'متجر كنز',
      productId: offer.productId,
      title: offer.title || offer.productTitle || prod?.title || 'عرض خاص',
      image: prod?.image || '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
      originalPrice: Math.max(offer.originalPrice || prod?.price || 0, offer.offerPrice || 0),
      dealPrice: Math.max(1, offer.offerPrice),
      allocatedQty: Math.max(1, offer.maxQuantity || 15),
      claimedQty: Math.max(0, offer.soldQuantity || 0),
      startsAt: offer.startsAt || nowIso,
      endsAt: offer.endsAt || new Date(nowMs + 36 * 3600_000).toISOString(),
      active: true,
      createdAt: offer.createdAt || nowIso,
      updatedAt: offer.updatedAt || nowIso,
    });
  }

  if (result.length === 0) {
    const candidates = (db.products || [])
      .filter((p) => {
        if (storeIdFilter && p.storeId !== storeIdFilter) return false;
        if (p.inStock === false || !p.price || p.price <= 0) return false;
        const st = storeMap.get(p.storeId);
        return !st || st.isOpen !== false;
      })
      .slice(0, 3);
    candidates.forEach((product, idx) => {
      const discountRate = idx === 0 ? 0.18 : idx === 1 ? 0.14 : 0.1;
      result.push({
        id: `fd-catalog-${product.id}`,
        storeId: product.storeId,
        storeName: storeMap.get(product.storeId)?.name || 'متجر كنز',
        productId: product.id,
        title: product.title,
        image: product.image || '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
        originalPrice: product.price,
        dealPrice: Math.max(100, Math.round(product.price * (1 - discountRate))),
        allocatedQty: 20 - idx * 4,
        claimedQty: 5 + idx * 2,
        startsAt: nowIso,
        endsAt: new Date(nowMs + (36 + idx * 12) * 3600_000).toISOString(),
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    });
  }

  return result;
}

async function advanceMissionProgress(
  userId: string,
  actionType: 'check_in' | 'view_story' | 'save_favorite' | 'follow_store' | 'search' | 'complete_order',
  delta: number = 1
): Promise<void> {
  if (!isSqlConfigured() || !userId) return;
  try {
    await ensureDefaultMissionsSeeded();
    const matching = await sqlDb
      .select()
      .from(engagementMissions)
      .where(and(eq(engagementMissions.active, true), eq(engagementMissions.actionType, actionType)));

    const now = new Date();
    for (const mission of matching) {
      const periodKey = resolvePeriodKey(mission.cadence, now);
      const [existing] = await sqlDb
        .select()
        .from(userMissionProgress)
        .where(
          and(
            eq(userMissionProgress.userId, userId),
            eq(userMissionProgress.missionCode, mission.code),
            eq(userMissionProgress.periodKey, periodKey)
          )
        )
        .limit(1);

      if (existing) {
        const nextCount = Math.min(mission.targetCount, existing.progressCount + delta);
        const completed = nextCount >= mission.targetCount;
        await sqlDb
          .update(userMissionProgress)
          .set({
            progressCount: nextCount,
            completed,
            updatedAt: now.toISOString(),
          })
          .where(eq(userMissionProgress.id, existing.id));
      } else {
        const nextCount = Math.min(mission.targetCount, delta);
        await sqlDb
          .insert(userMissionProgress)
          .values({
            id: makeId('mp'),
            userId,
            missionCode: mission.code,
            periodKey,
            progressCount: nextCount,
            completed: nextCount >= mission.targetCount,
            claimed: false,
            updatedAt: now.toISOString(),
          })
          .onConflictDoNothing();
      }
    }
  } catch {
    // Ignore non-critical progress write errors
  }
}

async function awardLoyaltyPointsIdempotent(params: {
  operationId: string;
  userId: string;
  points: number;
  note: string;
}): Promise<number | null> {
  if (!isSqlConfigured() || params.points <= 0) return null;
  try {
    const existingOp = await sqlDb
      .select({ id: loyaltyLedger.id, balanceAfter: loyaltyLedger.balanceAfter })
      .from(loyaltyLedger)
      .where(eq(loyaltyLedger.operationId, params.operationId))
      .limit(1);
    if (existingOp.length > 0) return existingOp[0].balanceAfter;

    const entries = await sqlDb
      .select({ points: loyaltyLedger.points })
      .from(loyaltyLedger)
      .where(eq(loyaltyLedger.userId, params.userId));
    const currentBalance = Math.max(0, entries.reduce((sum, e) => sum + e.points, 0));
    const nextBalance = currentBalance + params.points;

    await sqlDb.insert(loyaltyLedger).values({
      id: makeId('loy'),
      operationId: params.operationId,
      userId: params.userId,
      orderId: null,
      entryType: 'earn',
      points: params.points,
      balanceAfter: nextBalance,
      note: params.note,
      createdAt: new Date().toISOString(),
    });
    return nextBalance;
  } catch {
    return null;
  }
}

export async function notifyPriceDropSubscribers(params: {
  entityType: 'product' | 'haraj' | 'real_estate';
  entityId: string;
  title: string;
  newPrice: number;
  dispatchNotification?: EngagementRouteDeps['dispatchNotification'];
}): Promise<number> {
  if (!isSqlConfigured()) return 0;
  let notified = 0;
  try {
    const favs = await sqlDb
      .select()
      .from(userFavorites)
      .where(
        and(
          eq(userFavorites.entityType, params.entityType),
          eq(userFavorites.entityId, params.entityId)
        )
      );
    const nowIso = new Date().toISOString();
    for (const fav of favs) {
      const check = detectPriceDrop(fav.savedPrice, params.newPrice, fav.lastNotifiedPrice);
      if (!check.dropped) continue;
      const body = `انخفض سعر "${params.title}" بنسبة ${check.dropPercent}% ليصبح ${params.newPrice.toLocaleString('en-US')} ر.ي.`;
      await sqlDb.insert(notifications).values({
        id: makeId('ntf'),
        userId: fav.userId,
        type: 'price_drop',
        title: 'تنبيه هبوط سعر',
        body,
        section: params.entityType === 'haraj' ? 'haraj' : params.entityType === 'real_estate' ? 'real_estate' : 'storefront',
        entityType: params.entityType,
        entityId: params.entityId,
        read: false,
        createdAt: nowIso,
      });
      await sqlDb
        .update(userFavorites)
        .set({ lastNotifiedPrice: params.newPrice })
        .where(eq(userFavorites.id, fav.id));
      params.dispatchNotification?.({
        userId: fav.userId,
        type: 'price_drop',
        title: 'تنبيه هبوط سعر',
        body,
      });
      notified += 1;
    }
  } catch {
    // Non-fatal
  }
  return notified;
}

export function registerEngagementRoutes(deps: EngagementRouteDeps): void {
  const { app, db, requireActiveActor, getOptionalActor, enforcePermission, appendAudit, dispatchNotification } = deps;

  // 1. Public Bento Engagement Feed (Stories, Flash Deals, Trending & Personalized Picks)
  app.get('/api/engagement/feed', async (req, res) => {
    const actor = getOptionalActor ? getOptionalActor(req) : null;
    const sessionId = String(req.query.sessionId || '').trim().slice(0, 80);
    const actorKey = resolveActorKey(actor, sessionId);
    const nowIso = new Date().toISOString();

    await Promise.all([
      ensureDefaultMissionsSeeded(),
      ensureEngagementShowcaseSeeded(db),
    ]);

    let stories: Array<typeof merchantStories.$inferSelect> = [];
    let deals: Array<typeof flashDeals.$inferSelect> = [];
    let likedStoryIds = new Set<string>();
    let viewedStoryIds = new Set<string>();
    let followedStoreIds = new Set<string>();
    let favoriteProductIds = new Set<string>();
    let recentItems: Array<typeof recentlyViewed.$inferSelect> = [];
    let favoriteCount = 0;
    let followCount = 0;
    let savedSearchCount = 0;

    if (isSqlConfigured()) {
      try {
        stories = await sqlDb
          .select()
          .from(merchantStories)
          .where(and(eq(merchantStories.active, true), gte(merchantStories.expiresAt, nowIso)))
          .orderBy(desc(merchantStories.createdAt))
          .limit(20);

        deals = await sqlDb
          .select()
          .from(flashDeals)
          .where(and(eq(flashDeals.active, true), gte(flashDeals.endsAt, nowIso)))
          .orderBy(flashDeals.endsAt)
          .limit(8);

        if (stories.length > 0 && actorKey !== 'g:anonymous') {
          const storyIds = stories.map((s) => s.id);
          const interactions = await sqlDb
            .select()
            .from(storyInteractions)
            .where(
              and(
                inArray(storyInteractions.storyId, storyIds),
                eq(storyInteractions.actorKey, actorKey)
              )
            );
          for (const inter of interactions) {
            if (inter.interactionType === 'like') likedStoryIds.add(inter.storyId);
            if (inter.interactionType === 'view') viewedStoryIds.add(inter.storyId);
          }
        }

        if (actorKey !== 'g:anonymous') {
          recentItems = await sqlDb
            .select()
            .from(recentlyViewed)
            .where(eq(recentlyViewed.actorKey, actorKey))
            .orderBy(desc(recentlyViewed.viewedAt))
            .limit(12);
        }

        if (actor?.id) {
          const [favs, follows, searches] = await Promise.all([
            sqlDb.select().from(userFavorites).where(eq(userFavorites.userId, actor.id)),
            sqlDb.select().from(entityFollows).where(eq(entityFollows.userId, actor.id)),
            sqlDb.select({ id: savedSearches.id }).from(savedSearches).where(eq(savedSearches.userId, actor.id)),
          ]);
          favoriteCount = favs.length;
          followCount = follows.length;
          savedSearchCount = searches.length;
          for (const f of favs) {
            if (f.entityType === 'product') favoriteProductIds.add(f.entityId);
          }
          for (const fl of follows) {
            if (fl.entityType === 'store' || fl.entityType === 'craftsman') {
              followedStoreIds.add(fl.entityId);
            }
          }
        }
      } catch {
        // Fallback gracefully to catalog-derived preview
      }
    }

    const recentCategories = new Map<string, number>();
    const recentProductIds = new Set<string>();
    for (const r of recentItems) {
      if (r.category) {
        recentCategories.set(r.category, (recentCategories.get(r.category) || 0) + 1);
      }
      if (r.entityType === 'product') {
        recentProductIds.add(r.entityId);
      }
    }

    const mergedDeals = mergeDealsWithCatalogFallbacks(db, deals);
    const flashDealProductIds = new Set(mergedDeals.map((d) => d.productId));
    const reviewCounts = new Map<string, number>();
    for (const rv of db.reviews || []) {
      if (rv.targetType === 'product') {
        reviewCounts.set(rv.targetId, (reviewCounts.get(rv.targetId) || 0) + 1);
      }
    }

    const rankedProducts = (db.products || [])
      .filter((p) => p.inStock !== false)
      .map((p) => ({
        productId: p.id,
        storeId: p.storeId,
        score: scorePersonalizedProduct({
          product: p,
          followedStoreIds,
          recentCategories,
          recentProductIds,
          favoriteProductIds,
          flashDealProductIds,
          reviewCount: reviewCounts.get(p.id) || 0,
        }),
      }))
      .sort((a, b) => b.score - a.score);

    res.json({
      ok: true,
      stories: stories.map((s) => ({
        ...s,
        likedByMe: likedStoryIds.has(s.id),
        viewedByMe: viewedStoryIds.has(s.id),
      })),
      flashDeals: mergedDeals,
      recentlyViewed: recentItems,
      recommendedProductIds: rankedProducts.slice(0, 12).map((r) => r.productId),
      followedProductIds: rankedProducts
        .filter((r) => followedStoreIds.has(r.storeId))
        .slice(0, 12)
        .map((r) => r.productId),
      summary: {
        favoritesCount: favoriteCount,
        followsCount: followCount,
        savedSearchesCount: savedSearchCount,
      },
    });
  });

  // 2. Story View (Guest or Member, Idempotent)
  app.post('/api/engagement/stories/:id/view', async (req, res) => {
    const storyId = String(req.params.id || '').trim();
    const actor = getOptionalActor ? getOptionalActor(req) : null;
    const sessionId = String(req.body?.sessionId || '').trim().slice(0, 80);
    const actorKey = resolveActorKey(actor, sessionId);
    if (!storyId || !isSqlConfigured()) {
      res.json({ ok: true });
      return;
    }

    try {
      const inserted = await sqlDb
        .insert(storyInteractions)
        .values({
          id: makeId('si'),
          storyId,
          actorKey,
          userId: actor?.id || null,
          interactionType: 'view',
          createdAt: new Date().toISOString(),
        })
        .onConflictDoNothing()
        .returning({ id: storyInteractions.id });

      if (inserted.length > 0) {
        await sqlDb
          .update(merchantStories)
          .set({ viewsCount: sql`${merchantStories.viewsCount} + 1` })
          .where(eq(merchantStories.id, storyId));
      }

      void recordAnalyticsEventSql({
        name: 'story_view',
        sessionId: sessionId || null,
        userId: actor?.id || null,
        storyId,
      });

      if (actor?.id && inserted.length > 0) {
        void advanceMissionProgress(actor.id, 'view_story', 1);
      }
      res.json({ ok: true, counted: inserted.length > 0 });
    } catch {
      res.json({ ok: true, counted: false });
    }
  });

  // 3. Story Like Toggle (Member Only — triggers Guest Sign-In Sheet)
  app.post('/api/engagement/stories/:id/like', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const storyId = String(req.params.id || '').trim();
    const actorKey = `u:${actor.id}`;
    if (!storyId || !isSqlConfigured()) {
      res.status(400).json({ error: 'معرف القصة غير صالح.' });
      return;
    }

    try {
      const existing = await sqlDb
        .select()
        .from(storyInteractions)
        .where(
          and(
            eq(storyInteractions.storyId, storyId),
            eq(storyInteractions.actorKey, actorKey),
            eq(storyInteractions.interactionType, 'like')
          )
        )
        .limit(1);

      let liked = false;
      if (existing.length > 0) {
        await sqlDb.delete(storyInteractions).where(eq(storyInteractions.id, existing[0].id));
        await sqlDb
          .update(merchantStories)
          .set({ likesCount: sql`GREATEST(0, ${merchantStories.likesCount} - 1)` })
          .where(eq(merchantStories.id, storyId));
      } else {
        await sqlDb.insert(storyInteractions).values({
          id: makeId('si'),
          storyId,
          actorKey,
          userId: actor.id,
          interactionType: 'like',
          createdAt: new Date().toISOString(),
        });
        await sqlDb
          .update(merchantStories)
          .set({ likesCount: sql`${merchantStories.likesCount} + 1` })
          .where(eq(merchantStories.id, storyId));
        liked = true;
        void recordAnalyticsEventSql({ name: 'story_like', userId: actor.id, storyId });
      }
      const [updated] = await sqlDb
        .select({ likesCount: merchantStories.likesCount })
        .from(merchantStories)
        .where(eq(merchantStories.id, storyId))
        .limit(1);
      res.json({ ok: true, liked, likesCount: updated?.likesCount ?? 0 });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث الإعجاب.' });
    }
  });

  // 4. Create Story (Merchant / Craftsman / Admin)
  app.post('/api/engagement/stories', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!['admin', 'staff', 'merchant', 'craftsman'].includes(actor.role)) {
      res.status(403).json({ error: 'نشر القصص متاح للتجار وأصحاب المهن والإدارة.' });
      return;
    }
    const caption = String(req.body?.caption || '').trim().slice(0, 180);
    const mediaUrl = String(req.body?.mediaUrl || '').trim();
    const storeId = req.body?.storeId ? String(req.body.storeId).trim() : null;
    if (!caption || !mediaUrl) {
      res.status(400).json({ error: 'يرجى إدخال وصف القصة ورابط الوسائط.' });
      return;
    }
    if (!isSqlConfigured()) {
      res.status(503).json({ error: 'قاعدة البيانات غير مهيأة حالياً.' });
      return;
    }
    const hours = Math.min(168, Math.max(6, Number(req.body?.durationHours) || 24));
    const nowIso = new Date().toISOString();
    const expiresIso = new Date(Date.now() + hours * 3600_000).toISOString();
    const store = storeId ? db.stores.find((s) => s.id === storeId) : undefined;
    const isAdmin = ['admin', 'staff'].includes(actor.role);
    if (store && !isAdmin && store.ownerId !== actor.id) {
      res.status(403).json({ error: 'غير مصرح لك بنشر قصة باسم هذا المتجر.' });
      return;
    }
    const story: typeof merchantStories.$inferInsert = {
      id: makeId('st'),
      authorUserId: actor.id,
      storeId: store?.id || null,
      authorName: store?.name || actor.name,
      authorAvatar: store?.image || null,
      mediaType: req.body?.mediaType === 'video' ? 'video' : 'image',
      mediaUrl,
      caption,
      ctaLabel: req.body?.ctaLabel ? String(req.body.ctaLabel).slice(0, 40) : 'استعرض العرض',
      linkedEntityType: req.body?.linkedEntityType || (store ? 'store' : null),
      linkedEntityId: req.body?.linkedEntityId ? String(req.body.linkedEntityId) : (store?.id || null),
      viewsCount: 0,
      likesCount: 0,
      active: true,
      expiresAt: expiresIso,
      createdAt: nowIso,
    };

    try {
      await sqlDb.insert(merchantStories).values(story);
      if (store?.id) {
        const followers = await sqlDb
          .select({ userId: entityFollows.userId })
          .from(entityFollows)
          .where(and(eq(entityFollows.entityId, store.id), eq(entityFollows.notifyOnNewOffer, true)));
        for (const fl of followers) {
          await sqlDb.insert(notifications).values({
            id: makeId('ntf'),
            userId: fl.userId,
            type: 'story_published',
            title: `قصة جديدة من ${store.name}`,
            body: caption,
            section: 'storefront',
            storeId: store.id,
            entityType: 'story',
            entityId: story.id,
            read: false,
            createdAt: nowIso,
          });
          dispatchNotification?.({
            userId: fl.userId,
            type: 'story_published',
            title: `قصة جديدة من ${store.name}`,
            body: caption,
            storeId: store.id,
          });
        }
      }
      appendAudit(actor.name, actor.role, 'نشر قصة تفاعلية', story.authorName, 'info');
      res.status(201).json({ ok: true, story });
    } catch {
      res.status(500).json({ error: 'تعذر نشر القصة.' });
    }
  });

  // 4b. List Stories (Management / Admin / Merchant)
  app.get('/api/engagement/stories', async (req, res) => {
    const storeId = req.query.storeId ? String(req.query.storeId).trim() : null;
    const wantsInactive = req.query.all === 'true' || req.query.includeInactive === 'true';
    const actor = getOptionalActor ? getOptionalActor(req) : null;
    const isAdmin = Boolean(actor && ['admin', 'staff'].includes(actor.role));
    const store = storeId ? db.stores.find((s) => s.id === storeId) : undefined;
    const isStoreOwner = Boolean(actor && store && store.ownerId === actor.id);
    const includeInactive = wantsInactive && (isAdmin || isStoreOwner);

    if (!isSqlConfigured()) {
      res.json({ ok: true, stories: [] });
      return;
    }

    try {
      const nowIso = new Date().toISOString();
      const conditions = [];
      if (storeId) {
        conditions.push(eq(merchantStories.storeId, storeId));
      }
      if (!includeInactive) {
        conditions.push(eq(merchantStories.active, true));
        conditions.push(gte(merchantStories.expiresAt, nowIso));
      }

      const rows = await sqlDb
        .select()
        .from(merchantStories)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(merchantStories.createdAt))
        .limit(100);

      res.json({ ok: true, stories: rows });
    } catch (err) {
      console.error('Failed to list stories:', err);
      res.status(500).json({ error: 'تعذر جلب القصص.' });
    }
  });

  // 4c. Delete Story (Merchant / Admin)
  app.delete('/api/engagement/stories/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const storyId = String(req.params.id || '').trim();
    if (!storyId || !isSqlConfigured()) {
      res.status(400).json({ error: 'معرف القصة غير صالح.' });
      return;
    }

    try {
      const [story] = await sqlDb
        .select()
        .from(merchantStories)
        .where(eq(merchantStories.id, storyId))
        .limit(1);

      if (!story) {
        res.status(404).json({ error: 'القصة غير موجودة.' });
        return;
      }

      const isAdmin = ['admin', 'staff'].includes(actor.role);
      const isAuthor = story.authorUserId === actor.id;
      const store = story.storeId ? db.stores.find((s) => s.id === story.storeId) : undefined;
      const isStoreOwner = store && store.ownerId === actor.id;

      if (!isAdmin && !isAuthor && !isStoreOwner) {
        res.status(403).json({ error: 'غير مصرح لك بحذف هذه القصة.' });
        return;
      }

      await sqlDb.delete(storyInteractions).where(eq(storyInteractions.storyId, storyId));
      await sqlDb.delete(merchantStories).where(eq(merchantStories.id, storyId));

      appendAudit(actor.name, actor.role, 'حذف قصة تفاعلية', story.caption.slice(0, 40), 'info');
      res.json({ ok: true, deletedId: storyId });
    } catch (err) {
      console.error('Failed to delete story:', err);
      res.status(500).json({ error: 'تعذر حذف القصة.' });
    }
  });

  // 4d. Toggle Story Active (Merchant / Admin)
  app.patch('/api/engagement/stories/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const storyId = String(req.params.id || '').trim();
    if (!storyId || !isSqlConfigured()) {
      res.status(400).json({ error: 'معرف القصة غير صالح.' });
      return;
    }

    try {
      const [story] = await sqlDb
        .select()
        .from(merchantStories)
        .where(eq(merchantStories.id, storyId))
        .limit(1);

      if (!story) {
        res.status(404).json({ error: 'القصة غير موجودة.' });
        return;
      }

      const isAdmin = ['admin', 'staff'].includes(actor.role);
      const isAuthor = story.authorUserId === actor.id;
      const store = story.storeId ? db.stores.find((s) => s.id === story.storeId) : undefined;
      const isStoreOwner = store && store.ownerId === actor.id;

      if (!isAdmin && !isAuthor && !isStoreOwner) {
        res.status(403).json({ error: 'غير مصرح لك بتعديل هذه القصة.' });
        return;
      }

      const nextActive = typeof req.body?.active === 'boolean' ? req.body.active : !story.active;
      await sqlDb
        .update(merchantStories)
        .set({ active: nextActive })
        .where(eq(merchantStories.id, storyId));

      res.json({ ok: true, story: { ...story, active: nextActive } });
    } catch (err) {
      console.error('Failed to toggle story:', err);
      res.status(500).json({ error: 'تعذر تعديل القصة.' });
    }
  });

  // 4e. List Flash Deals (Management / Admin / Merchant)
  app.get('/api/engagement/flash-deals', async (req, res) => {
    const storeId = req.query.storeId ? String(req.query.storeId).trim() : null;
    const wantsInactive = req.query.all === 'true' || req.query.includeInactive === 'true';
    const actor = getOptionalActor ? getOptionalActor(req) : null;
    const isAdmin = Boolean(actor && ['admin', 'staff'].includes(actor.role));
    const store = storeId ? db.stores.find((s) => s.id === storeId) : undefined;
    const isStoreOwner = Boolean(actor && store && store.ownerId === actor.id);
    const includeInactive = wantsInactive && (isAdmin || isStoreOwner);

    if (!isSqlConfigured()) {
      res.json({ ok: true, flashDeals: mergeDealsWithCatalogFallbacks(db, [], storeId || undefined) });
      return;
    }

    try {
      await ensureEngagementShowcaseSeeded(db);
      const nowIso = new Date().toISOString();
      const conditions = [];
      if (storeId) {
        conditions.push(eq(flashDeals.storeId, storeId));
      }
      if (!includeInactive) {
        conditions.push(eq(flashDeals.active, true));
        conditions.push(gte(flashDeals.endsAt, nowIso));
      }

      const rows = await sqlDb
        .select()
        .from(flashDeals)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(flashDeals.createdAt))
        .limit(100);

      res.json({
        ok: true,
        flashDeals: includeInactive
          ? rows
          : mergeDealsWithCatalogFallbacks(db, rows, storeId || undefined),
      });
    } catch (err) {
      console.error('Failed to list flash deals:', err);
      res.status(500).json({ error: 'تعذر جلب عروض الفلاش.' });
    }
  });

  // 4f. Create Flash Deal (Merchant / Admin)
  app.post('/api/engagement/flash-deals', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!['admin', 'staff', 'merchant', 'craftsman'].includes(actor.role)) {
      res.status(403).json({ error: 'إضافة عروض الفلاش متاحة للتجار والإدارة.' });
      return;
    }

    if (!isSqlConfigured()) {
      res.status(503).json({ error: 'قاعدة البيانات غير مهيأة حالياً.' });
      return;
    }

    const isAdmin = ['admin', 'staff'].includes(actor.role);
    const productId = String(req.body?.productId || '').trim();
    let storeId = req.body?.storeId ? String(req.body.storeId).trim() : null;
    const dealPrice = Number(req.body?.dealPrice);
    const allocatedQty = Math.max(1, Math.min(1000, Number(req.body?.allocatedQty) || 20));
    const hours = Math.max(1, Math.min(168, Number(req.body?.durationHours) || 24));

    if (!Number.isFinite(dealPrice) || dealPrice <= 0) {
      res.status(400).json({ error: 'يرجى تحديد سعر العرض الترويجي بشكل صحيح.' });
      return;
    }

    const product = productId ? db.products.find((p) => p.id === productId) : undefined;
    if (!isAdmin && !product) {
      res.status(400).json({ error: 'يرجى تحديد منتج صالح من متجرك.' });
      return;
    }

    const customTitle = req.body?.title ? String(req.body.title).trim().slice(0, 120) : '';
    const customImage = req.body?.image ? String(req.body.image).trim() : '';
    const customOriginalPrice = Number(req.body?.originalPrice);

    if (!product && (!customTitle || !customImage)) {
      res.status(400).json({ error: 'يرجى إدخال عنوان العرض وصورته وسعره الترويجي.' });
      return;
    }

    if (!storeId && product) {
      storeId = product.storeId;
    }

    const store = storeId ? db.stores.find((s) => s.id === storeId) : undefined;
    const isStoreOwner = Boolean(store && store.ownerId === actor.id);

    if (!isAdmin && !isStoreOwner) {
      res.status(403).json({ error: 'غير مصرح لك بإضافة عرض فلاش لهذا المتجر.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const endsIso = new Date(Date.now() + hours * 3600_000).toISOString();
    const resolvedOriginalPrice = product
      ? product.price
      : Number.isFinite(customOriginalPrice) && customOriginalPrice > 0
        ? customOriginalPrice
        : Math.round(dealPrice * 1.25);

    const newDeal: typeof flashDeals.$inferInsert = {
      id: makeId('fd'),
      storeId: store?.id || product?.storeId || 'platform-official',
      storeName: store?.name || 'إدارة كنز اليمن',
      productId: product?.id || `custom-${Date.now().toString(36)}`,
      title: customTitle || product?.title || 'عرض فلاش حصري',
      image: customImage || product?.image || '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
      originalPrice: resolvedOriginalPrice,
      dealPrice,
      allocatedQty,
      claimedQty: 0,
      startsAt: nowIso,
      endsAt: endsIso,
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    try {
      await sqlDb.insert(flashDeals).values(newDeal);
      appendAudit(actor.name, actor.role, 'إنشاء عرض فلاش', newDeal.title, 'info');
      res.status(201).json({ ok: true, flashDeal: newDeal });
    } catch (err) {
      console.error('Failed to create flash deal:', err);
      res.status(500).json({ error: 'تعذر إنشاء عرض الفلاش.' });
    }
  });

  // 4g. Delete Flash Deal (Merchant / Admin)
  app.delete('/api/engagement/flash-deals/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const dealId = String(req.params.id || '').trim();
    if (!dealId || !isSqlConfigured()) {
      res.status(400).json({ error: 'معرف عرض الفلاش غير صالح.' });
      return;
    }

    try {
      const [deal] = await sqlDb
        .select()
        .from(flashDeals)
        .where(eq(flashDeals.id, dealId))
        .limit(1);

      if (!deal) {
        res.status(404).json({ error: 'عرض الفلاش غير موجود.' });
        return;
      }

      const isAdmin = ['admin', 'staff'].includes(actor.role);
      const store = db.stores.find((s) => s.id === deal.storeId);
      const isStoreOwner = store && store.ownerId === actor.id;

      if (!isAdmin && !isStoreOwner) {
        res.status(403).json({ error: 'غير مصرح لك بحذف هذا العرض.' });
        return;
      }

      await sqlDb.delete(flashDeals).where(eq(flashDeals.id, dealId));
      appendAudit(actor.name, actor.role, 'حذف عرض فلاش', deal.title, 'info');
      res.json({ ok: true, deletedId: dealId });
    } catch (err) {
      console.error('Failed to delete flash deal:', err);
      res.status(500).json({ error: 'تعذر حذف عرض الفلاش.' });
    }
  });

  // 4h. Toggle Flash Deal Active (Merchant / Admin)
  app.patch('/api/engagement/flash-deals/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const dealId = String(req.params.id || '').trim();
    if (!dealId || !isSqlConfigured()) {
      res.status(400).json({ error: 'معرف عرض الفلاش غير صالح.' });
      return;
    }

    try {
      const [deal] = await sqlDb
        .select()
        .from(flashDeals)
        .where(eq(flashDeals.id, dealId))
        .limit(1);

      if (!deal) {
        res.status(404).json({ error: 'عرض الفلاش غير موجود.' });
        return;
      }

      const isAdmin = ['admin', 'staff'].includes(actor.role);
      const store = db.stores.find((s) => s.id === deal.storeId);
      const isStoreOwner = store && store.ownerId === actor.id;

      if (!isAdmin && !isStoreOwner) {
        res.status(403).json({ error: 'غير مصرح لك بتعديل هذا العرض.' });
        return;
      }

      const nextActive = typeof req.body?.active === 'boolean' ? req.body.active : !deal.active;
      const nowIso = new Date().toISOString();
      await sqlDb
        .update(flashDeals)
        .set({ active: nextActive, updatedAt: nowIso })
        .where(eq(flashDeals.id, dealId));

      res.json({ ok: true, flashDeal: { ...deal, active: nextActive, updatedAt: nowIso } });
    } catch (err) {
      console.error('Failed to update flash deal:', err);
      res.status(500).json({ error: 'تعذر تعديل عرض الفلاش.' });
    }
  });

  // 5. Record & Read Recently Viewed + Guest-to-Member Merge
  app.post('/api/engagement/recently-viewed', async (req, res) => {
    const actor = getOptionalActor ? getOptionalActor(req) : null;
    const sessionId = String(req.body?.sessionId || '').trim().slice(0, 80);
    const actorKey = resolveActorKey(actor, sessionId);
    const entityType = req.body?.entityType;
    const entityId = String(req.body?.entityId || '').trim().slice(0, 80);
    const title = String(req.body?.title || '').trim().slice(0, 120);
    if (!['product', 'store', 'haraj', 'real_estate'].includes(entityType) || !entityId || !title) {
      res.status(400).json({ error: 'بيانات العنصر غير مكتملة.' });
      return;
    }
    if (!isSqlConfigured() || actorKey === 'g:anonymous') {
      res.json({ ok: true });
      return;
    }
    try {
      const nowIso = new Date().toISOString();
      await sqlDb
        .insert(recentlyViewed)
        .values({
          id: makeId('rv'),
          actorKey,
          userId: actor?.id || null,
          entityType,
          entityId,
          title,
          image: req.body?.image ? String(req.body.image).slice(0, 500) : null,
          price: typeof req.body?.price === 'number' ? req.body.price : null,
          category: req.body?.category ? String(req.body.category).slice(0, 80) : null,
          viewedAt: nowIso,
        })
        .onConflictDoUpdate({
          target: [recentlyViewed.actorKey, recentlyViewed.entityType, recentlyViewed.entityId],
          set: {
            title,
            image: req.body?.image ? String(req.body.image).slice(0, 500) : null,
            price: typeof req.body?.price === 'number' ? req.body.price : null,
            viewedAt: nowIso,
          },
        });
      res.json({ ok: true });
    } catch {
      res.json({ ok: true });
    }
  });

  app.post('/api/engagement/guest-merge', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const guestSessionId = String(req.body?.sessionId || '').trim().slice(0, 80);
    if (!guestSessionId || !isSqlConfigured()) {
      res.json({ ok: true, mergedCount: 0 });
      return;
    }
    try {
      const guestKey = `g:${guestSessionId}`;
      const userKey = `u:${actor.id}`;
      const guestViews = await sqlDb
        .select()
        .from(recentlyViewed)
        .where(eq(recentlyViewed.actorKey, guestKey));

      let mergedCount = 0;
      for (const item of guestViews) {
        await sqlDb
          .insert(recentlyViewed)
          .values({
            id: makeId('rv'),
            actorKey: userKey,
            userId: actor.id,
            entityType: item.entityType,
            entityId: item.entityId,
            title: item.title,
            image: item.image,
            price: item.price,
            category: item.category,
            viewedAt: item.viewedAt,
          })
          .onConflictDoNothing();
        mergedCount += 1;
      }

      void recordAnalyticsEventSql({
        name: 'guest_converted',
        sessionId: guestSessionId,
        userId: actor.id,
        value: mergedCount,
      });

      res.json({ ok: true, mergedCount });
    } catch {
      res.json({ ok: true, mergedCount: 0 });
    }
  });

  // 6. Unified Favorites, Follows & Saved Searches (Member Only)
  app.get('/api/engagement/collections', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!isSqlConfigured()) {
      res.json({ ok: true, favorites: [], follows: [], savedSearches: [] });
      return;
    }
    try {
      const [favorites, follows, searches] = await Promise.all([
        sqlDb
          .select()
          .from(userFavorites)
          .where(eq(userFavorites.userId, actor.id))
          .orderBy(desc(userFavorites.createdAt)),
        sqlDb
          .select()
          .from(entityFollows)
          .where(eq(entityFollows.userId, actor.id))
          .orderBy(desc(entityFollows.createdAt)),
        sqlDb
          .select()
          .from(savedSearches)
          .where(eq(savedSearches.userId, actor.id))
          .orderBy(desc(savedSearches.createdAt)),
      ]);
      res.json({ ok: true, favorites, follows, savedSearches: searches });
    } catch {
      res.status(500).json({ error: 'تعذر تحميل المفضلة والمتابعات.' });
    }
  });

  app.post('/api/engagement/favorites/toggle', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const entityType = req.body?.entityType;
    const entityId = String(req.body?.entityId || '').trim().slice(0, 80);
    const title = String(req.body?.title || '').trim().slice(0, 140);
    if (!['product', 'haraj', 'real_estate', 'store'].includes(entityType) || !entityId || !title) {
      res.status(400).json({ error: 'بيانات العنصر المفضل غير مكتملة.' });
      return;
    }
    try {
      const existing = await sqlDb
        .select()
        .from(userFavorites)
        .where(
          and(
            eq(userFavorites.userId, actor.id),
            eq(userFavorites.entityType, entityType),
            eq(userFavorites.entityId, entityId)
          )
        )
        .limit(1);

      if (existing.length > 0) {
        await sqlDb.delete(userFavorites).where(eq(userFavorites.id, existing[0].id));
        res.json({ ok: true, saved: false });
        return;
      }

      const savedPrice = typeof req.body?.price === 'number' && req.body.price > 0 ? req.body.price : null;
      await sqlDb.insert(userFavorites).values({
        id: makeId('fav'),
        userId: actor.id,
        entityType,
        entityId,
        title,
        image: req.body?.image ? String(req.body.image).slice(0, 500) : null,
        savedPrice,
        lastNotifiedPrice: savedPrice,
        createdAt: new Date().toISOString(),
      });

      void recordAnalyticsEventSql({
        name: 'favorite_add',
        userId: actor.id,
        entityType,
        entityId,
        value: savedPrice,
      });
      void advanceMissionProgress(actor.id, 'save_favorite', 1);
      res.json({ ok: true, saved: true });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث المفضلة.' });
    }
  });

  app.post('/api/engagement/follows/toggle', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const entityType = req.body?.entityType;
    const entityId = String(req.body?.entityId || '').trim().slice(0, 80);
    const entityName = String(req.body?.entityName || '').trim().slice(0, 120);
    if (!['store', 'craftsman', 'seller'].includes(entityType) || !entityId || !entityName) {
      res.status(400).json({ error: 'بيانات المتجر أو البائع غير مكتملة.' });
      return;
    }
    try {
      const existing = await sqlDb
        .select()
        .from(entityFollows)
        .where(
          and(
            eq(entityFollows.userId, actor.id),
            eq(entityFollows.entityType, entityType),
            eq(entityFollows.entityId, entityId)
          )
        )
        .limit(1);

      if (existing.length > 0) {
        await sqlDb.delete(entityFollows).where(eq(entityFollows.id, existing[0].id));
        res.json({ ok: true, following: false });
        return;
      }

      await sqlDb.insert(entityFollows).values({
        id: makeId('flw'),
        userId: actor.id,
        entityType,
        entityId,
        entityName,
        notifyOnNewOffer: true,
        createdAt: new Date().toISOString(),
      });
      void recordAnalyticsEventSql({
        name: 'follow_store',
        userId: actor.id,
        entityType,
        entityId,
        storeId: entityType === 'store' ? entityId : null,
      });
      void advanceMissionProgress(actor.id, 'follow_store', 1);
      res.json({ ok: true, following: true });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث المتابعة.' });
    }
  });

  app.post('/api/engagement/saved-searches', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const query = String(req.body?.query || '').trim().slice(0, 100);
    const section = ['storefront', 'haraj', 'real_estate'].includes(req.body?.section)
      ? req.body.section
      : 'storefront';
    if (!query) {
      res.status(400).json({ error: 'يرجى إدخال عبارة البحث لحفظها.' });
      return;
    }
    try {
      const row: typeof savedSearches.$inferInsert = {
        id: makeId('ss'),
        userId: actor.id,
        query,
        section,
        categoryFilter: req.body?.categoryFilter ? String(req.body.categoryFilter).slice(0, 80) : null,
        governorateFilter: req.body?.governorateFilter ? String(req.body.governorateFilter).slice(0, 80) : null,
        maxPrice: typeof req.body?.maxPrice === 'number' && req.body.maxPrice > 0 ? req.body.maxPrice : null,
        alertEnabled: req.body?.alertEnabled !== false,
        createdAt: new Date().toISOString(),
      };
      await sqlDb.insert(savedSearches).values(row);
      res.status(201).json({ ok: true, savedSearch: row });
    } catch {
      res.status(500).json({ error: 'تعذر حفظ البحث.' });
    }
  });

  app.delete('/api/engagement/saved-searches/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const id = String(req.params.id || '').trim();
    try {
      await sqlDb
        .delete(savedSearches)
        .where(and(eq(savedSearches.id, id), eq(savedSearches.userId, actor.id)));
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'تعذر حذف البحث المحفوظ.' });
    }
  });

  app.patch('/api/engagement/saved-searches/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const id = String(req.params.id || '').trim();
    const alertEnabled = Boolean(req.body?.alertEnabled);
    try {
      await sqlDb
        .update(savedSearches)
        .set({ alertEnabled })
        .where(and(eq(savedSearches.id, id), eq(savedSearches.userId, actor.id)));
      res.json({ ok: true, alertEnabled });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث إعداد التنبيه.' });
    }
  });

  // 7. Missions, Daily Check-In, Streaks & Badges (Member Only)
  app.get('/api/engagement/missions', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    await ensureDefaultMissionsSeeded();
    const now = new Date();
    const dailyKey = resolvePeriodKey('daily', now);
    const weeklyKey = resolvePeriodKey('weekly', now);

    try {
      const [missions, progressRows, streakRows, favs, follows, loyRows] = await Promise.all([
        sqlDb
          .select()
          .from(engagementMissions)
          .where(eq(engagementMissions.active, true))
          .orderBy(engagementMissions.sortOrder),
        sqlDb
          .select()
          .from(userMissionProgress)
          .where(
            and(
              eq(userMissionProgress.userId, actor.id),
              inArray(userMissionProgress.periodKey, [dailyKey, weeklyKey])
            )
          ),
        sqlDb
          .select()
          .from(userEngagementStreaks)
          .where(eq(userEngagementStreaks.userId, actor.id))
          .limit(1),
        sqlDb.select({ id: userFavorites.id }).from(userFavorites).where(eq(userFavorites.userId, actor.id)),
        sqlDb.select({ id: entityFollows.id }).from(entityFollows).where(eq(entityFollows.userId, actor.id)),
        sqlDb.select({ points: loyaltyLedger.points }).from(loyaltyLedger).where(eq(loyaltyLedger.userId, actor.id)),
      ]);

      const progressMap = new Map(progressRows.map((p) => [`${p.missionCode}:${p.periodKey}`, p]));
      const streak = streakRows[0] || {
        userId: actor.id,
        currentStreak: 0,
        longestStreak: 0,
        lastCheckInDate: null,
        badges: [],
        totalMissionsCompleted: 0,
      };
      const earnedBadges = resolveEarnedBadges({
        existingBadges: Array.isArray(streak.badges) ? streak.badges : [],
        currentStreak: streak.currentStreak,
        totalMissionsCompleted: streak.totalMissionsCompleted,
        favoritesCount: favs.length,
        followsCount: follows.length,
      });

      const items = missions.map((m) => {
        const periodKey = m.cadence === 'weekly' ? weeklyKey : dailyKey;
        const p = progressMap.get(`${m.code}:${periodKey}`);
        return {
          ...m,
          periodKey,
          progressCount: p?.progressCount ?? 0,
          completed: Boolean(p?.completed),
          claimed: Boolean(p?.claimed),
        };
      });

      res.json({
        ok: true,
        streak: {
          currentStreak: streak.currentStreak,
          longestStreak: streak.longestStreak,
          lastCheckInDate: streak.lastCheckInDate,
          checkedInToday: streak.lastCheckInDate === dailyKey,
          totalMissionsCompleted: streak.totalMissionsCompleted,
        },
        badges: earnedBadges.map((code) => BADGE_CATALOG[code]).filter(Boolean),
        allBadges: Object.values(BADGE_CATALOG),
        pointsBalance: Math.max(0, loyRows.reduce((sum, e) => sum + e.points, 0)),
        missions: items,
      });
    } catch {
      res.status(500).json({ error: 'تعذر تحميل المهام اليومية.' });
    }
  });

  app.post('/api/engagement/missions/check-in', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    await ensureDefaultMissionsSeeded();
    const todayKey = resolvePeriodKey('daily', new Date());
    const nowIso = new Date().toISOString();

    try {
      const [existing] = await sqlDb
        .select()
        .from(userEngagementStreaks)
        .where(eq(userEngagementStreaks.userId, actor.id))
        .limit(1);

      const next = computeNextStreak({
        lastCheckInDate: existing?.lastCheckInDate ?? null,
        currentStreak: existing?.currentStreak ?? 0,
        longestStreak: existing?.longestStreak ?? 0,
        todayKey,
      });

      const earnedBadges = resolveEarnedBadges({
        existingBadges: Array.isArray(existing?.badges) ? existing.badges : [],
        currentStreak: next.currentStreak,
        totalMissionsCompleted: (existing?.totalMissionsCompleted ?? 0) + (next.isNewCheckIn ? 1 : 0),
        favoritesCount: 0,
        followsCount: 0,
      });

      if (existing) {
        await sqlDb
          .update(userEngagementStreaks)
          .set({
            currentStreak: next.currentStreak,
            longestStreak: next.longestStreak,
            lastCheckInDate: todayKey,
            badges: earnedBadges,
            totalMissionsCompleted: existing.totalMissionsCompleted + (next.isNewCheckIn ? 1 : 0),
            updatedAt: nowIso,
          })
          .where(eq(userEngagementStreaks.userId, actor.id));
      } else {
        await sqlDb.insert(userEngagementStreaks).values({
          userId: actor.id,
          currentStreak: next.currentStreak,
          longestStreak: next.longestStreak,
          lastCheckInDate: todayKey,
          badges: earnedBadges,
          totalMissionsCompleted: 1,
          updatedAt: nowIso,
        });
      }

      let pointsAwarded = 0;
      let newBalance: number | null = null;
      if (next.isNewCheckIn) {
        pointsAwarded = next.currentStreak >= 7 ? 35 : next.currentStreak >= 3 ? 25 : 15;
        newBalance = await awardLoyaltyPointsIdempotent({
          operationId: `checkin:${actor.id}:${todayKey}`,
          userId: actor.id,
          points: pointsAwarded,
          note: `مكافأة حضور اليوم (${next.currentStreak} يوم متتالي)`,
        });
        await advanceMissionProgress(actor.id, 'check_in', 1);
        void recordAnalyticsEventSql({ name: 'mission_claim', userId: actor.id, value: pointsAwarded });
      }

      res.json({
        ok: true,
        ...next,
        pointsAwarded,
        pointsBalance: newBalance,
        badges: earnedBadges.map((code) => BADGE_CATALOG[code]).filter(Boolean),
      });
    } catch {
      res.status(500).json({ error: 'تعذر تسجيل الحضور اليومي.' });
    }
  });

  app.post('/api/engagement/missions/:code/claim', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const code = String(req.params.code || '').trim();
    try {
      const [mission] = await sqlDb
        .select()
        .from(engagementMissions)
        .where(eq(engagementMissions.code, code))
        .limit(1);
      if (!mission) {
        res.status(404).json({ error: 'المهمة غير موجودة.' });
        return;
      }
      const periodKey = resolvePeriodKey(mission.cadence, new Date());
      const [progress] = await sqlDb
        .select()
        .from(userMissionProgress)
        .where(
          and(
            eq(userMissionProgress.userId, actor.id),
            eq(userMissionProgress.missionCode, code),
            eq(userMissionProgress.periodKey, periodKey)
          )
        )
        .limit(1);
      if (!progress || !progress.completed) {
        res.status(400).json({ error: 'لم تكتمل متطلبات هذه المهمة بعد.' });
        return;
      }
      if (progress.claimed) {
        res.json({ ok: true, alreadyClaimed: true, pointsAwarded: 0 });
        return;
      }

      const nowIso = new Date().toISOString();
      await sqlDb
        .update(userMissionProgress)
        .set({ claimed: true, claimedAt: nowIso, updatedAt: nowIso })
        .where(eq(userMissionProgress.id, progress.id));

      const balance = await awardLoyaltyPointsIdempotent({
        operationId: `mission:${actor.id}:${code}:${periodKey}`,
        userId: actor.id,
        points: mission.rewardPoints,
        note: `مكافأة مهمة: ${mission.title}`,
      });

      const [streak] = await sqlDb
        .select()
        .from(userEngagementStreaks)
        .where(eq(userEngagementStreaks.userId, actor.id))
        .limit(1);
      if (streak) {
        const badges = Array.from(
          new Set([...(streak.badges || []), ...(mission.badgeCode ? [mission.badgeCode] : [])])
        );
        await sqlDb
          .update(userEngagementStreaks)
          .set({
            totalMissionsCompleted: streak.totalMissionsCompleted + 1,
            badges,
            updatedAt: nowIso,
          })
          .where(eq(userEngagementStreaks.userId, actor.id));
      }

      void recordAnalyticsEventSql({ name: 'mission_claim', userId: actor.id, value: mission.rewardPoints });
      res.json({
        ok: true,
        pointsAwarded: mission.rewardPoints,
        pointsBalance: balance,
      });
    } catch {
      res.status(500).json({ error: 'تعذر استلام مكافأة المهمة.' });
    }
  });

  // 8. Persistent SQL Notifications
  app.get('/api/engagement/notifications', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!isSqlConfigured()) {
      res.json({ ok: true, notifications: [], unreadCount: 0 });
      return;
    }
    try {
      const rows = await sqlDb
        .select()
        .from(notifications)
        .where(eq(notifications.userId, actor.id))
        .orderBy(desc(notifications.createdAt))
        .limit(80);
      res.json({
        ok: true,
        notifications: rows,
        unreadCount: rows.filter((r) => !r.read).length,
      });
    } catch {
      res.status(500).json({ error: 'تعذر جلب الإشعارات.' });
    }
  });

  app.post('/api/engagement/notifications/read-all', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    try {
      await sqlDb
        .update(notifications)
        .set({ read: true, readAt: new Date().toISOString() })
        .where(and(eq(notifications.userId, actor.id), eq(notifications.read, false)));
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث حالة الإشعارات.' });
    }
  });

  // 9. Persistent Analytics Ingestion (Guest + Member)
  app.post('/api/engagement/events', async (req, res) => {
    const actor = getOptionalActor ? getOptionalActor(req) : null;
    const name = typeof req.body?.name === 'string' ? req.body.name : '';
    if (!ALLOWED_ANALYTICS_EVENTS.has(name)) {
      res.status(400).json({ error: 'اسم حدث غير مدعوم.' });
      return;
    }
    const p = req.body?.properties && typeof req.body.properties === 'object' ? req.body.properties : {};
    await recordAnalyticsEventSql({
      name,
      sessionId: req.body?.sessionId || p.sessionId,
      userId: actor?.id || null,
      storeId: p.storeId,
      productId: p.productId,
      categoryId: p.categoryId,
      storyId: p.storyId,
      dealId: p.dealId,
      entityType: p.entityType,
      entityId: p.entityId,
      searchQuery: p.searchQuery,
      resultCount: typeof p.resultCount === 'number' ? p.resultCount : null,
      qty: typeof p.qty === 'number' ? p.qty : null,
      value: typeof p.value === 'number' ? p.value : null,
      reason: p.reason,
      occurredAt: typeof req.body?.occurredAt === 'string' ? req.body.occurredAt : new Date().toISOString(),
    });
    res.status(202).json({ ok: true });
  });

  // 10. Admin Engagement Analytics Dashboard (Real PostgreSQL Aggregations)
  app.get('/api/admin/analytics/engagement', async (req, res) => {
    const actor = enforcePermission(req, res, 'admin_dashboard');
    if (!actor) return;

    const days = Math.min(90, Math.max(1, Number(req.query.days) || 7));
    const sinceIso = new Date(Date.now() - days * 86_400_000).toISOString();

    if (!isSqlConfigured()) {
      res.json({
        ok: true,
        days,
        totalEvents: 0,
        guestVisits: 0,
        memberVisits: 0,
        conversions: 0,
        funnel: buildEngagementFunnel({}),
        eventCounts: {},
        topSearches: [],
        zeroResultSearches: [],
        topStories: [],
        activeDeals: [],
        totals: { favorites: 0, follows: 0, savedSearches: 0, missionsCompleted: 0, notificationsSent: 0 },
      });
      return;
    }

    try {
      const [
        eventsRows,
        storiesRows,
        dealsRows,
        favCountRow,
        followCountRow,
        savedCountRow,
        missionCountRow,
        notifCountRow,
      ] = await Promise.all([
        sqlDb
          .select()
          .from(analyticsEvents)
          .where(gte(analyticsEvents.occurredAt, sinceIso))
          .orderBy(desc(analyticsEvents.occurredAt))
          .limit(5000),
        sqlDb
          .select()
          .from(merchantStories)
          .orderBy(desc(merchantStories.viewsCount))
          .limit(8),
        sqlDb
          .select()
          .from(flashDeals)
          .orderBy(desc(flashDeals.claimedQty))
          .limit(8),
        sqlDb.select({ c: sql<number>`count(*)::int` }).from(userFavorites),
        sqlDb.select({ c: sql<number>`count(*)::int` }).from(entityFollows),
        sqlDb.select({ c: sql<number>`count(*)::int` }).from(savedSearches),
        sqlDb
          .select({ c: sql<number>`count(*)::int` })
          .from(userMissionProgress)
          .where(eq(userMissionProgress.completed, true)),
        sqlDb.select({ c: sql<number>`count(*)::int` }).from(notifications),
      ]);

      const eventCounts: Record<string, number> = {};
      const searchCounts = new Map<string, number>();
      const zeroSearches = new Map<string, number>();
      let guestVisits = 0;
      let memberVisits = 0;
      let conversions = 0;

      for (const ev of eventsRows) {
        eventCounts[ev.name] = (eventCounts[ev.name] || 0) + 1;
        if (ev.name === 'guest_visit') guestVisits += 1;
        if (ev.name === 'storefront_visit' && !ev.isGuest) memberVisits += 1;
        if (ev.name === 'guest_converted') conversions += 1;
        if (ev.name === 'search_submit' && ev.searchQuery) {
          const q = ev.searchQuery.trim();
          searchCounts.set(q, (searchCounts.get(q) || 0) + 1);
          if (ev.resultCount === 0) {
            zeroSearches.set(q, (zeroSearches.get(q) || 0) + 1);
          }
        }
      }

      const topSearches = Array.from(searchCounts.entries())
        .map(([query, count]) => ({ query, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 12);

      const zeroResultSearches = Array.from(zeroSearches.entries())
        .map(([query, count]) => ({ query, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

      res.json({
        ok: true,
        days,
        totalEvents: eventsRows.length,
        guestVisits,
        memberVisits,
        conversions,
        funnel: buildEngagementFunnel(eventCounts),
        eventCounts,
        topSearches,
        zeroResultSearches,
        topStories: storiesRows.map((s) => ({
          id: s.id,
          authorName: s.authorName,
          caption: s.caption,
          viewsCount: s.viewsCount,
          likesCount: s.likesCount,
          active: s.active,
        })),
        activeDeals: dealsRows.map((d) => ({
          id: d.id,
          title: d.title,
          storeName: d.storeName,
          originalPrice: d.originalPrice,
          dealPrice: d.dealPrice,
          allocatedQty: d.allocatedQty,
          claimedQty: d.claimedQty,
          active: d.active,
        })),
        totals: {
          favorites: favCountRow[0]?.c ?? 0,
          follows: followCountRow[0]?.c ?? 0,
          savedSearches: savedCountRow[0]?.c ?? 0,
          missionsCompleted: missionCountRow[0]?.c ?? 0,
          notificationsSent: notifCountRow[0]?.c ?? 0,
        },
      });
    } catch {
      res.status(500).json({ error: 'تعذر قراءة تحليلات التفاعل.' });
    }
  });
}
