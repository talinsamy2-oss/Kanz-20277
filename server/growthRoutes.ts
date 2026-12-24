import type express from 'express';
import { desc, eq } from 'drizzle-orm';
import { db as sqlDb, isSqlConfigured } from '../src/db/index';
import { couponRedemptions, coupons, loyaltyLedger } from '../src/db/schema';
import type { PermissionKey, PlatformUser, UserRole } from '../src/types/platform';
import type { PlatformDatabase } from './app';
import { hasPermission } from '../src/utils/permissions';
import {
  calculateEarnedLoyaltyPoints,
  calculateLoyaltyRedemption,
  evaluateCouponEligibility,
  normalizeCouponCode,
  rankSmartRecommendations,
  resolveLoyaltyTier,
  type CouponRecord,
} from '../src/utils/growthAndLoyalty';

export interface GrowthRouteDeps {
  app: express.Express;
  db: PlatformDatabase;
  requireActiveActor: (req: express.Request, res: express.Response) => PlatformUser | null;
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
}

const memoryCoupons = new Map<string, CouponRecord>();
const memoryRedemptions: Array<{
  id: string;
  couponId: string;
  code: string;
  orderId?: string | null;
  userId: string;
  discountAppliedYer: number;
  createdAt: string;
}> = [];
const memoryLoyalty = new Map<
  string,
  Array<{
    id: string;
    operationId?: string | null;
    userId: string;
    orderId?: string | null;
    entryType: 'earn' | 'redeem' | 'expire' | 'adjust';
    points: number;
    balanceAfter: number;
    note?: string | null;
    createdAt: string;
  }>
>();

function seedDefaultWelcomeCoupon(): void {
  if (memoryCoupons.size > 0) return;
  const now = new Date().toISOString();
  const nextYear = new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString();
  memoryCoupons.set('KANZ10', {
    id: 'cp-welcome-kanz10',
    code: 'KANZ10',
    storeId: null,
    title: 'خصم ترحيبي 10% على طلبك',
    discountType: 'percent',
    discountValue: 10,
    maxDiscountYer: 3000,
    minSubtotalYer: 3000,
    usageLimitTotal: 1000,
    usageLimitPerUser: 2,
    usedCount: 0,
    active: true,
    startsAt: now,
    expiresAt: nextYear,
    createdByUserId: 'system',
    createdAt: now,
    updatedAt: now,
  });
}

async function listCouponsSafe(): Promise<CouponRecord[]> {
  if (isSqlConfigured()) {
    try {
      const rows = await sqlDb.select().from(coupons).orderBy(desc(coupons.createdAt));
      if (rows.length > 0) {
        return rows.map((r) => ({
          ...r,
          discountType: r.discountType === 'fixed' ? 'fixed' : 'percent',
        }));
      }
    } catch {
      // Fall back to in-memory seed if table not yet pushed
    }
  }
  seedDefaultWelcomeCoupon();
  return Array.from(memoryCoupons.values());
}

async function findCouponByCodeSafe(code: string): Promise<CouponRecord | null> {
  const normalized = normalizeCouponCode(code);
  if (!normalized) return null;
  if (isSqlConfigured()) {
    try {
      const [row] = await sqlDb
        .select()
        .from(coupons)
        .where(eq(coupons.code, normalized))
        .limit(1);
      if (row) {
        return {
          ...row,
          discountType: row.discountType === 'fixed' ? 'fixed' : 'percent',
        };
      }
    } catch {
      // Fallback below
    }
  }
  seedDefaultWelcomeCoupon();
  return memoryCoupons.get(normalized) ?? null;
}

async function countUserCouponUsageSafe(couponId: string, userId: string): Promise<number> {
  if (isSqlConfigured()) {
    try {
      const rows = await sqlDb
        .select()
        .from(couponRedemptions)
        .where(eq(couponRedemptions.couponId, couponId));
      return rows.filter((r) => r.userId === userId).length;
    } catch {
      // Fallback below
    }
  }
  return memoryRedemptions.filter((r) => r.couponId === couponId && r.userId === userId).length;
}

async function getUserLoyaltyStateSafe(userId: string, orders: PlatformDatabase['orders']) {
  let entries: Array<{
    id: string;
    operationId?: string | null;
    userId: string;
    orderId?: string | null;
    entryType: 'earn' | 'redeem' | 'expire' | 'adjust';
    points: number;
    balanceAfter: number;
    note?: string | null;
    createdAt: string;
  }> = [];

  if (isSqlConfigured()) {
    try {
      entries = await sqlDb
        .select()
        .from(loyaltyLedger)
        .where(eq(loyaltyLedger.userId, userId))
        .orderBy(desc(loyaltyLedger.createdAt));
    } catch {
      entries = memoryLoyalty.get(userId) ?? [];
    }
  } else {
    entries = memoryLoyalty.get(userId) ?? [];
  }

  // Derive earned baseline from delivered orders if no ledger entries exist yet
  const completedOrders = orders.filter(
    (o) => o.customerId === userId && o.status === 'delivered'
  );
  const derivedEarned = completedOrders.reduce(
    (sum, order) => sum + calculateEarnedLoyaltyPoints(order.financials?.orderSubtotal || 0, 0),
    0
  );

  const ledgerNet = entries.reduce((sum, e) => sum + e.points, 0);
  const ledgerLifetimeEarned = entries
    .filter((e) => e.entryType === 'earn')
    .reduce((sum, e) => sum + Math.max(0, e.points), 0);

  const lifetimeEarned = Math.max(derivedEarned, ledgerLifetimeEarned);
  const availablePoints = entries.length > 0 ? Math.max(0, ledgerNet) : derivedEarned;
  const tier = resolveLoyaltyTier(lifetimeEarned);

  return {
    availablePoints,
    lifetimeEarnedPoints: lifetimeEarned,
    tier,
    recentEntries: entries.slice(0, 15),
    completedOrdersCount: completedOrders.length,
  };
}

export function registerGrowthRoutes(deps: GrowthRouteDeps): void {
  const { app, db, requireActiveActor, enforcePermission, appendAudit } = deps;

  // Public list of active storefront coupons
  app.get('/api/growth/coupons/active', async (_req, res) => {
    const all = await listCouponsSafe();
    const nowMs = Date.now();
    const active = all.filter((c) => {
      if (!c.active) return false;
      if (c.expiresAt && Date.parse(c.expiresAt) < nowMs) return false;
      if (c.startsAt && Date.parse(c.startsAt) > nowMs) return false;
      if (c.usageLimitTotal && c.usedCount >= c.usageLimitTotal) return false;
      return true;
    });
    res.json({ coupons: active.slice(0, 12) });
  });

  // Validate coupon against cart
  app.post('/api/growth/coupons/validate', async (req, res) => {
    const body = req.body as {
      code?: string;
      subtotalYer?: number;
      storeIds?: string[];
    };
    const code = normalizeCouponCode(body.code || '');
    if (!code) {
      res.status(400).json({ valid: false, reason: 'يرجى إدخال كود الخصم.' });
      return;
    }
    const rawSubtotal = Number(body.subtotalYer ?? 0);
    if (!Number.isFinite(rawSubtotal) || rawSubtotal < 0 || rawSubtotal > 100_000_000) {
      res.status(400).json({ valid: false, reason: 'قيمة السلة غير صالحة.' });
      return;
    }

    const coupon = await findCouponByCodeSafe(code);
    // Derive userId only from an authenticated request actor when available
    const maybeActor =
      req.header('authorization') || req.header('cookie')
        ? (() => {
            try {
              const fakeRes = {
                status: () => fakeRes,
                json: () => fakeRes,
              } as unknown as Parameters<typeof requireActiveActor>[1];
              return requireActiveActor(req, fakeRes);
            } catch {
              return null;
            }
          })()
        : null;
    const userUsageCount =
      coupon && maybeActor ? await countUserCouponUsageSafe(coupon.id, maybeActor.id) : 0;

    const result = evaluateCouponEligibility({
      coupon,
      subtotalYer: Math.round(rawSubtotal),
      storeIdsInCart: Array.isArray(body.storeIds) ? body.storeIds.map(String) : [],
      userUsageCount,
    });

    res.status(result.valid ? 200 : 400).json({
      ...result,
      couponTitle: coupon?.title ?? null,
    });
  });

  // Admin / merchant list & create coupons
  app.get('/api/growth/coupons', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'merchant') {
      res.status(403).json({ error: 'صلاحية غير كافية لعرض جميع الكوبونات.' });
      return;
    }
    const all = await listCouponsSafe();
    if (hasPermission(actor, 'admin_dashboard')) {
      res.json({ coupons: all });
      return;
    }
    const myStoreIds = new Set(db.stores.filter((s) => s.ownerId === actor.id).map((s) => s.id));
    res.json({ coupons: all.filter((c) => c.storeId && myStoreIds.has(c.storeId)) });
  });

  app.post('/api/growth/coupons', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const isAdmin = hasPermission(actor, 'admin_dashboard') || hasPermission(actor, 'manage_commissions');
    if (!isAdmin && actor.role !== 'merchant') {
      res.status(403).json({ error: 'غير مصرح لك بإنشاء كوبونات.' });
      return;
    }

    const body = req.body as Partial<CouponRecord>;
    const code = normalizeCouponCode(body.code || '');
    const title = String(body.title || '').trim();
    const discountValue = Number(body.discountValue);
    const discountType = body.discountType === 'fixed' ? 'fixed' : 'percent';

    if (!code || code.length < 3 || code.length > 24) {
      res.status(400).json({ error: 'يجب أن يكون كود الكوبون بين 3 و24 حرفاً أو رقماً.' });
      return;
    }
    if (
      !title ||
      !Number.isFinite(discountValue) ||
      discountValue <= 0 ||
      (discountType === 'percent' && discountValue > 90) ||
      (discountType === 'fixed' && discountValue > 10_000_000)
    ) {
      res.status(400).json({ error: 'بيانات قيمة الخصم أو العنوان غير صالحة.' });
      return;
    }

    const rawMaxDiscount = body.maxDiscountYer != null ? Number(body.maxDiscountYer) : null;
    const rawMinSubtotal = body.minSubtotalYer != null ? Number(body.minSubtotalYer) : 0;
    const rawLimitTotal = body.usageLimitTotal != null ? Number(body.usageLimitTotal) : null;
    const rawLimitPerUser = body.usageLimitPerUser != null ? Number(body.usageLimitPerUser) : 1;

    if (
      (rawMaxDiscount !== null && (!Number.isFinite(rawMaxDiscount) || rawMaxDiscount < 0 || rawMaxDiscount > 10_000_000)) ||
      !Number.isFinite(rawMinSubtotal) || rawMinSubtotal < 0 || rawMinSubtotal > 100_000_000 ||
      (rawLimitTotal !== null && (!Number.isFinite(rawLimitTotal) || rawLimitTotal < 1 || rawLimitTotal > 1_000_000)) ||
      !Number.isFinite(rawLimitPerUser) || rawLimitPerUser < 1 || rawLimitPerUser > 1000
    ) {
      res.status(400).json({ error: 'حدود استخدام الكوبون أو المبالغ غير صالحة.' });
      return;
    }

    let scopedStoreId: string | null = body.storeId ? String(body.storeId) : null;
    if (!isAdmin) {
      const ownStore = db.stores.find((s) => s.ownerId === actor.id && (!scopedStoreId || s.id === scopedStoreId));
      if (!ownStore) {
        res.status(403).json({ error: 'يمكن للتاجر إنشاء كوبونات لمتجره فقط.' });
        return;
      }
      scopedStoreId = ownStore.id;
    }

    const now = new Date().toISOString();
    const record: CouponRecord = {
      id: `cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code,
      storeId: scopedStoreId,
      title,
      discountType,
      discountValue: Math.round(discountValue),
      maxDiscountYer: rawMaxDiscount !== null ? Math.round(rawMaxDiscount) : null,
      minSubtotalYer: Math.round(rawMinSubtotal),
      usageLimitTotal: rawLimitTotal !== null ? Math.floor(rawLimitTotal) : null,
      usageLimitPerUser: Math.floor(rawLimitPerUser),
      usedCount: 0,
      active: body.active !== false,
      startsAt: body.startsAt || now,
      expiresAt: body.expiresAt || null,
      createdByUserId: actor.id,
      createdAt: now,
      updatedAt: now,
    };

    if (isSqlConfigured()) {
      try {
        await sqlDb.insert(coupons).values(record);
      } catch (err) {
        res.status(409).json({
          error: 'تعذر حفظ الكوبون (ربما الكود مستخدم مسبقاً).',
          details: err instanceof Error ? err.message : undefined,
        });
        return;
      }
    } else {
      memoryCoupons.set(code, record);
    }

    appendAudit(actor.name, actor.role, 'إنشاء كوبون خصم', code, 'info');
    res.status(201).json({ coupon: record });
  });

  app.patch('/api/growth/coupons/:id', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_commissions');
    if (!actor) return;
    const id = String(req.params.id);
    const active = typeof req.body?.active === 'boolean' ? req.body.active : undefined;
    const now = new Date().toISOString();

    if (isSqlConfigured()) {
      try {
        const updated = await sqlDb
          .update(coupons)
          .set({ ...(active !== undefined ? { active } : {}), updatedAt: now })
          .where(eq(coupons.id, id))
          .returning();
        if (updated.length === 0) {
          res.status(404).json({ error: 'الكوبون غير موجود.' });
          return;
        }
        res.json({ ok: true, id, active: updated[0].active });
        return;
      } catch {
        res.status(500).json({ error: 'تعذر تحديث حالة الكوبون.' });
        return;
      }
    }

    for (const [key, item] of memoryCoupons.entries()) {
      if (item.id === id) {
        memoryCoupons.set(key, {
          ...item,
          ...(active !== undefined ? { active } : {}),
          updatedAt: now,
        });
        res.json({ ok: true, id, active });
        return;
      }
    }
    res.status(404).json({ error: 'الكوبون غير موجود.' });
  });

  // Authenticated user's loyalty summary
  app.get('/api/growth/loyalty/me', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const state = await getUserLoyaltyStateSafe(actor.id, db.orders);
    res.json(state);
  });

  app.post('/api/growth/loyalty/preview-redeem', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const requestedPoints = Number(req.body?.requestedPoints ?? 0);
    const subtotalAfterCouponYer = Number(req.body?.subtotalAfterCouponYer ?? 0);
    if (
      !Number.isFinite(requestedPoints) ||
      requestedPoints < 0 ||
      !Number.isFinite(subtotalAfterCouponYer) ||
      subtotalAfterCouponYer < 0
    ) {
      res.status(400).json({ error: 'قيمة النقاط أو إجمالي الطلب غير صالحة.' });
      return;
    }
    const state = await getUserLoyaltyStateSafe(actor.id, db.orders);
    const result = calculateLoyaltyRedemption({
      availablePoints: state.availablePoints,
      requestedPoints: Math.floor(requestedPoints),
      subtotalAfterCouponYer: Math.round(subtotalAfterCouponYer),
    });
    res.json({ ...result, availablePoints: state.availablePoints, tier: state.tier });
  });

  // Smart recommendations
  app.get('/api/growth/recommendations', (req, res) => {
    const governorate = typeof req.query.governorate === 'string' ? req.query.governorate : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const cartIdsRaw = typeof req.query.excludeIds === 'string' ? req.query.excludeIds : '';
    const limit = Math.min(12, Math.max(1, Number(req.query.limit) || 6));

    const storeById = new Map(db.stores.map((s) => [s.id, s]));
    const candidates = db.products.map((p) => {
      const store = storeById.get(p.storeId);
      return {
        id: p.id,
        title: p.title,
        category: p.category,
        storeId: p.storeId,
        storeName: store?.name,
        governorate: store?.governorate,
        price: p.price,
        rating: store?.rating ?? 4.5,
        inStock: p.inStock !== false,
        description: p.description,
        image: p.image,
      };
    });

    const recommendations = rankSmartRecommendations({
      products: candidates,
      cartProductIds: cartIdsRaw ? cartIdsRaw.split(',').filter(Boolean) : [],
      preferredCategories: category ? [category] : [],
      preferredGovernorate: governorate,
      limit,
    });

    res.json({ recommendations });
  });
}
