import type express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { PlatformUser, StoreVendor, UserRole } from '../src/types/platform';
import {
  computeMedicalDocCompletion,
  generateWholesaleOrderCode,
  isMedicalRole,
  sanitizeMedicalDocs,
  validateWholesaleOrderInput,
  type MedicalEntityRole,
  type MedicalWholesaleOrder,
  type WholesaleOrderStatus,
} from '../src/utils/medicalSubscriptionEngine';
import { syncMedicalFacilityStatus } from './communityHubRoutes';

export interface MedicalSubscriptionRouteDeps {
  app: express.Express;
  db: { users: PlatformUser[]; stores: StoreVendor[] };
  withDbLock: <T>(fn: () => Promise<T> | T) => Promise<T>;
  saveDb: () => void;
  requireActiveActor: (req: express.Request, res: express.Response) => PlatformUser | null;
  enforcePermission: (
    req: express.Request,
    res: express.Response,
    permission: 'approve_accounts'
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
    title: string;
    body: string;
    type?: string;
  }) => void;
}

const VALID_WHOLESALE_STATUS = new Set<string>([
  'requested',
  'quoted',
  'approved',
  'dispatched',
  'delivered',
  'cancelled',
]);

const WHOLESALE_STORE_FILE = path.resolve(process.cwd(), 'server', 'data', 'medical_wholesale_orders.json');

function loadWholesaleOrders(): MedicalWholesaleOrder[] {
  try {
    if (!fs.existsSync(WHOLESALE_STORE_FILE)) return [];
    const raw = fs.readFileSync(WHOLESALE_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MedicalWholesaleOrder[]) : [];
  } catch {
    return [];
  }
}

function saveWholesaleOrders(orders: MedicalWholesaleOrder[]): void {
  try {
    const dir = path.dirname(WHOLESALE_STORE_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${WHOLESALE_STORE_FILE}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(orders, null, 2), 'utf8');
    fs.renameSync(tmpPath, WHOLESALE_STORE_FILE);
  } catch {
    // Keep memory state active even if filesystem is read-only
  }
}

export function registerMedicalSubscriptionRoutes(deps: MedicalSubscriptionRouteDeps): void {
  const {
    app,
    db,
    withDbLock,
    saveDb,
    requireActiveActor,
    enforcePermission,
    appendAudit,
    dispatchNotification,
  } = deps;

  const orders: MedicalWholesaleOrder[] = loadWholesaleOrders();

  // Public/shared directory of verified medical wholesalers (no private legal documents exposed)
  app.get('/api/medical/wholesalers', (_req, res) => {
    const wholesalers = db.users
      .filter((u) => u.role === 'medical_wholesaler' && u.accountStatus === 'active')
      .map((u) => {
        const linkedStore = db.stores.find((s) => s.ownerId === u.id);
        return {
          userId: u.id,
          storeId: linkedStore?.id || null,
          name: u.medicalEntityName || u.name,
          directorName: u.medicalDirectorName || '',
          licenseNumber: u.medicalLicenseNumber || '',
          governorate: u.governorate,
          district: u.district,
          phone: u.medicalEntityPhone || u.phone,
          specialties: u.medicalSpecialties || '',
          workingHours: u.medicalWorkingHours || '',
          verified: Boolean(u.isVerified || u.medicalSubscriptionStatus === 'approved'),
          rating: u.rating || 5.0,
          storeName: linkedStore?.name || u.medicalEntityName || u.name,
        };
      });
    res.json({ ok: true, wholesalers });
  });

  // Partner counts summary for medical dashboards
  app.get('/api/medical/directory-stats', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const isAllowed =
      isMedicalRole(actor.role) || actor.role === 'admin' || actor.role === 'staff';
    if (!isAllowed) {
      res.status(403).json({ error: 'هذا الدليل مخصص للقطاع الطبي والإدارة.' });
      return;
    }
    const activeUsers = db.users.filter((u) => u.accountStatus === 'active');
    res.json({
      ok: true,
      stats: {
        hospitals: activeUsers.filter((u) => u.role === 'hospital').length,
        clinics: activeUsers.filter((u) => u.role === 'clinic').length,
        pharmacies: activeUsers.filter((u) => u.role === 'pharmacy').length,
        wholesalers: activeUsers.filter((u) => u.role === 'medical_wholesaler').length,
      },
    });
  });

  // List B2B wholesale supply orders (scoped to buyer/supplier or admin)
  app.get('/api/medical/wholesale-orders', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const isAdmin = actor.role === 'admin' || actor.role === 'staff';
    if (!isAdmin && !isMedicalRole(actor.role)) {
      res.status(403).json({ error: 'هذه الخدمة مخصصة للمنشآت الطبية والصيدليات وموردي الجملة.' });
      return;
    }

    const visible = isAdmin
      ? orders
      : orders.filter((o) => o.buyerUserId === actor.id || o.supplierUserId === actor.id);

    res.json({ ok: true, orders: visible });
  });

  // Create B2B wholesale supply order (hospital, clinic, pharmacy -> medical_wholesaler)
  app.post('/api/medical/wholesale-orders', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const canOrder =
      actor.role === 'hospital' ||
      actor.role === 'clinic' ||
      actor.role === 'pharmacy' ||
      actor.role === 'admin' ||
      actor.role === 'staff';
    if (!canOrder) {
      res.status(403).json({
        error: 'إنشاء طلبات التوريد بالجملة متاح للمستشفيات والعيادات والصيدليات المعتمدة.',
      });
      return;
    }

    const validated = validateWholesaleOrderInput(req.body || {});
    if (!validated.ok || !validated.data) {
      res.status(400).json({ error: validated.error || 'بيانات طلب التوريد غير مكتملة.' });
      return;
    }

    const supplier = db.users.find(
      (u) =>
        u.id === validated.data!.supplierUserId &&
        u.role === 'medical_wholesaler' &&
        u.accountStatus === 'active'
    );
    if (!supplier) {
      res.status(404).json({ error: 'تاجر الجملة المحدد غير متاح أو لم يتم اعتماده بعد.' });
      return;
    }

    const linkedStore = db.stores.find((s) => s.ownerId === supplier.id);
    const now = new Date().toISOString();
    const order: MedicalWholesaleOrder = {
      id: `mwo-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      orderCode: generateWholesaleOrderCode(),
      supplierUserId: supplier.id,
      supplierName: supplier.medicalEntityName || supplier.name,
      supplierStoreId: linkedStore?.id,
      buyerUserId: actor.id,
      buyerName: actor.medicalEntityName || actor.name,
      buyerRole: (isMedicalRole(actor.role) ? actor.role : 'hospital') as MedicalEntityRole,
      buyerGovernorate: actor.governorate,
      buyerPhone: actor.phone,
      items: validated.data.items,
      totalEstimateYer: validated.data.totalEstimateYer,
      supplierQuoteYer: null,
      notes: validated.data.notes || undefined,
      status: 'requested',
      createdAt: now,
      updatedAt: now,
    };

    orders.unshift(order);
    saveWholesaleOrders(orders);

    appendAudit(
      actor.name,
      actor.role,
      `إرسال طلب توريد طبي بالجملة ${order.orderCode} إلى ${order.supplierName}`,
      supplier.phone,
      'info'
    );
    dispatchNotification?.({
      userId: supplier.id,
      title: `طلب توريد طبي جديد (${order.orderCode})`,
      body: `من ${order.buyerName} — ${order.items.length} صنف`,
    });

    res.status(201).json({ ok: true, order });
  });

  // Update B2B wholesale supply order status / quote
  app.patch('/api/medical/wholesale-orders/:id/status', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    const order = orders.find((o) => o.id === id);
    if (!order) {
      res.status(404).json({ error: 'طلب التوريد غير موجود.' });
      return;
    }

    const isAdmin = actor.role === 'admin' || actor.role === 'staff';
    const isSupplier = order.supplierUserId === actor.id;
    const isBuyer = order.buyerUserId === actor.id;
    if (!isAdmin && !isSupplier && !isBuyer) {
      res.status(403).json({ error: 'غير مصرح لك بتعديل طلب التوريد هذا.' });
      return;
    }

    const body = (req.body || {}) as { status?: string; supplierQuoteYer?: unknown; notes?: string };
    const nextStatus = String(body.status || '').trim();
    if (!VALID_WHOLESALE_STATUS.has(nextStatus)) {
      res.status(400).json({ error: 'حالة طلب التوريد غير صالحة.' });
      return;
    }

    if (isBuyer && !isSupplier && !isAdmin) {
      const allowedBuyerNext =
        (order.status === 'requested' && nextStatus === 'cancelled') ||
        (order.status === 'quoted' && (nextStatus === 'approved' || nextStatus === 'cancelled')) ||
        (order.status === 'dispatched' && nextStatus === 'delivered');
      if (!allowedBuyerNext) {
        res.status(403).json({ error: 'لا يمكنك تنفيذ هذا التغيير على الطلب في حالته الحالية.' });
        return;
      }
    }

    if (isSupplier || isAdmin) {
      const rawQuote = Number(body.supplierQuoteYer);
      if (Number.isFinite(rawQuote) && rawQuote > 0) {
        order.supplierQuoteYer = Math.min(500_000_000, Math.round(rawQuote));
      }
    }

    order.status = nextStatus as WholesaleOrderStatus;
    if (typeof body.notes === 'string' && body.notes.trim()) {
      order.notes = body.notes.trim().slice(0, 500);
    }
    order.updatedAt = new Date().toISOString();
    saveWholesaleOrders(orders);

    const notifyTarget = isSupplier ? order.buyerUserId : order.supplierUserId;
    dispatchNotification?.({
      userId: notifyTarget,
      title: `تحديث طلب التوريد ${order.orderCode}`,
      body: `أصبحت حالة الطلب الآن: ${order.status}`,
    });

    res.json({ ok: true, order });
  });

  // Admin: List all medical entity subscriptions with legal document completion & previews
  app.get('/api/admin/medical/subscriptions', (req, res) => {
    const actor = enforcePermission(req, res, 'approve_accounts');
    if (!actor) return;

    const subscriptions = db.users
      .filter((u) => isMedicalRole(u.role))
      .map((u) => {
        const docs = sanitizeMedicalDocs(u.medicalDocs);
        const completion = computeMedicalDocCompletion(u.role, docs);
        const linkedStore = db.stores.find((s) => s.ownerId === u.id);
        return {
          id: u.id,
          name: u.name,
          phone: u.phone,
          role: u.role as MedicalEntityRole,
          governorate: u.governorate,
          district: u.district,
          accountStatus: u.accountStatus,
          medicalEntityName: u.medicalEntityName || u.name,
          medicalEntityPhone: u.medicalEntityPhone || '',
          medicalSpecialties: u.medicalSpecialties || '',
          medicalWorkingHours: u.medicalWorkingHours || '',
          medicalHasEmergency24h: Boolean(u.medicalHasEmergency24h),
          medicalCommercialRegisterNumber: u.medicalCommercialRegisterNumber || '',
          medicalTaxNumber: u.medicalTaxNumber || '',
          medicalLicenseNumber: u.medicalLicenseNumber || '',
          medicalDirectorName: u.medicalDirectorName || '',
          medicalLicenseExpiry: u.medicalLicenseExpiry || '',
          medicalSubscriptionStatus:
            u.medicalSubscriptionStatus ||
            (u.accountStatus === 'active' ? 'approved' : 'under_review'),
          medicalVerificationNote: u.medicalVerificationNote || '',
          medicalDocs: docs,
          docCompletion: completion,
          linkedStoreId: linkedStore?.id || null,
          linkedStoreOpen: Boolean(linkedStore?.isOpen),
          createdAt: u.createdAt,
        };
      });

    res.json({ ok: true, subscriptions });
  });

  // Admin: Approve or reject a medical subscription and sync marketplace store + healthcare hub
  app.patch('/api/admin/medical/subscriptions/:userId/review', async (req, res) => {
    const actor = enforcePermission(req, res, 'approve_accounts');
    if (!actor) return;

    const userId = String(req.params.userId || '').trim();
    const { decision, note } = (req.body || {}) as {
      decision?: 'approve' | 'reject';
      note?: string;
    };

    if (decision !== 'approve' && decision !== 'reject') {
      res.status(400).json({ error: 'يرجى تحديد القرار (approve أو reject).' });
      return;
    }

    await withDbLock(async () => {
      const user = db.users.find((u) => u.id === userId && isMedicalRole(u.role));
      if (!user) {
        res.status(404).json({ error: 'اشتراك المنشأة الطبية غير موجود.' });
        return;
      }

      const approved = decision === 'approve';
      user.accountStatus = approved ? 'active' : 'suspended';
      user.medicalSubscriptionStatus = approved ? 'approved' : 'rejected';
      user.isVerified = approved;
      user.medicalVerificationNote =
        typeof note === 'string' && note.trim()
          ? note.trim().slice(0, 400)
          : approved
            ? 'تم اعتماد الوثائق القانونية وتفعيل الاشتراك.'
            : 'يرجى مراجعة الوثائق المرفقة وإعادة التواصل مع الإدارة.';

      for (const s of db.stores) {
        if (s.ownerId === user.id) {
          s.verified = approved;
          s.isOpen = approved;
        }
      }

      await syncMedicalFacilityStatus(user.id, {
        active: approved,
        verified: approved,
      });

      appendAudit(
        actor.name,
        actor.role,
        approved
          ? `اعتماد اشتراك ووثائق ${user.medicalEntityName || user.name} (${user.role})`
          : `رفض/تعليق اشتراك ${user.medicalEntityName || user.name} (${user.role})`,
        user.phone,
        approved ? 'info' : 'warning'
      );

      dispatchNotification?.({
        userId: user.id,
        title: approved ? 'تم اعتماد اشتراكك الطبي وتفعيل حسابك' : 'ملاحظة بخصوص اشتراكك الطبي',
        body: user.medicalVerificationNote,
      });

      saveDb();
      res.json({
        ok: true,
        subscription: {
          id: user.id,
          accountStatus: user.accountStatus,
          medicalSubscriptionStatus: user.medicalSubscriptionStatus,
          medicalVerificationNote: user.medicalVerificationNote,
          isVerified: user.isVerified,
        },
      });
    });
  });
}
