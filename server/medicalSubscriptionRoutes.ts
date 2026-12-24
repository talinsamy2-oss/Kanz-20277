import type express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  CommissionConfig,
  PlatformUser,
  StoreMember,
  StoreVendor,
  UserRole,
} from '../src/types/platform';
import {
  buildMedicalSubAccountSummary,
  computeMedicalDocCompletion,
  generateWholesaleOrderCode,
  getFacilityTypeForMedicalRole,
  isMedicalCareProviderRole,
  isMedicalCommerceRole,
  isMedicalRole,
  MEDICAL_SUB_ACCOUNT_PRESETS,
  resolveSafeMedicalSubPermissions,
  sanitizeMedicalDocs,
  shouldCreateMarketplaceStoreForMedicalRole,
  validateWholesaleOrderInput,
  type MedicalEntityRole,
  type MedicalSubscriptionStatus,
  type MedicalWholesaleOrder,
  type WholesaleOrderStatus,
} from '../src/utils/medicalSubscriptionEngine';
import { isValidYemeniMobile, normalizeYemeniPhone } from '../src/utils/commissionEngine';
import { getDefaultPermissionsForRole } from '../src/utils/permissions';
import { sanitizePermissionList } from '../src/utils/roleArchitecture';
import { getDefaultStorePermissions } from '../src/utils/businessEngine';
import { hashPassword, validateStrongPassword } from './security';
import {
  getFacilityByOwnerId,
  syncMedicalFacilityProfile,
  syncMedicalFacilityStatus,
  upsertMedicalEntityFacilityDraft,
} from './communityHubRoutes';

export interface MedicalSubscriptionRouteDeps {
  app: express.Express;
  db: {
    users: PlatformUser[];
    stores: StoreVendor[];
    storeMembers?: StoreMember[];
    config?: CommissionConfig;
  };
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

    const isAdminActor = actor.role === 'admin' || actor.role === 'staff';
    if (
      !isAdminActor &&
      (actor.accountStatus !== 'active' ||
        actor.medicalSubscriptionStatus === 'under_review' ||
        actor.medicalSubscriptionStatus === 'rejected')
    ) {
      res.status(403).json({
        error: 'لا يمكن إنشاء طلب توريد بالجملة قبل اعتماد وتفعيل اشتراك المنشأة الطبية من الإدارة.',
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
        u.accountStatus === 'active' &&
        u.medicalSubscriptionStatus !== 'under_review' &&
        u.medicalSubscriptionStatus !== 'rejected'
    );
    if (!supplier) {
      res.status(404).json({ error: 'تاجر الجملة المحدد غير متاح أو لم يتم اعتماد اشتراكه بعد.' });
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

    if (order.status === 'delivered' || order.status === 'cancelled') {
      res.status(400).json({ error: 'لا يمكن تعديل طلب توريد منتهي (مسلّم أو ملغي).' });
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
    } else if (isSupplier && !isAdmin) {
      const allowedSupplierNext =
        (order.status === 'requested' && (nextStatus === 'quoted' || nextStatus === 'cancelled')) ||
        (order.status === 'quoted' && (nextStatus === 'quoted' || nextStatus === 'cancelled')) ||
        (order.status === 'approved' && (nextStatus === 'dispatched' || nextStatus === 'cancelled')) ||
        (order.status === 'dispatched' && nextStatus === 'delivered');
      if (!allowedSupplierNext) {
        res.status(400).json({
          error: 'لا يمكن تجاوز مراحل طلب التوريد — يجب التسعير ثم اعتماد المشتري قبل الشحن أو التسليم.',
        });
        return;
      }
    }

    if (isSupplier || isAdmin) {
      const rawQuote = Number(body.supplierQuoteYer);
      const quoteEditable = order.status === 'requested' || order.status === 'quoted';
      if (Number.isFinite(rawQuote) && rawQuote > 0) {
        if (!quoteEditable) {
          res.status(400).json({
            error: 'لا يمكن تعديل السعر المعتمد بعد موافقة المشتري على عرض السعر.',
          });
          return;
        }
        order.supplierQuoteYer = Math.min(500_000_000, Math.round(rawQuote));
      }
      if (
        nextStatus === 'quoted' &&
        (!Number.isFinite(Number(order.supplierQuoteYer)) || Number(order.supplierQuoteYer) <= 0)
      ) {
        res.status(400).json({
          error: 'يجب تحديد سعر توريد نهائي صحيح (أكبر من صفر) قبل إرسال التسعيرة للمشتري.',
        });
        return;
      }
    }

    if (
      nextStatus === 'approved' &&
      (!Number.isFinite(Number(order.supplierQuoteYer)) || Number(order.supplierQuoteYer) <= 0)
    ) {
      res.status(400).json({
        error: 'لا يمكن اعتماد طلب التوريد قبل صدور تسعيرة صالحة من المورّد.',
      });
      return;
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

  // Admin: List all medical entity subscriptions with legal documents, linked facilities/stores & sub-account counts
  app.get('/api/admin/medical/subscriptions', async (req, res) => {
    const actor = enforcePermission(req, res, 'approve_accounts');
    if (!actor) return;

    const medicalUsers = db.users.filter((u) => isMedicalRole(u.role));
    const subscriptions = await Promise.all(
      medicalUsers.map(async (u) => {
        const docs = sanitizeMedicalDocs(u.medicalDocs);
        const completion = computeMedicalDocCompletion(u.role, docs);
        const linkedStore = db.stores.find((s) => s.ownerId === u.id);
        const linkedFacility = isMedicalCareProviderRole(u.role)
          ? await getFacilityByOwnerId(u.id)
          : null;
        const doctorsCount = linkedFacility?.doctors?.length || 0;
        const linkedFacilityDoctorUsers = linkedFacility
          ? db.users.filter(
              (sub) => sub.role === 'doctor' && sub.doctorFacilityId === linkedFacility.id
            )
          : [];
        const storeMemberUserIds = new Set(
          linkedStore && Array.isArray(db.storeMembers)
            ? db.storeMembers
                .filter((m) => m.storeId === linkedStore.id && m.userId !== u.id)
                .map((m) => m.userId)
            : []
        );
        const staffUsers = db.users.filter(
          (sub) =>
            sub.id !== u.id &&
            sub.role !== 'admin' &&
            (sub.parentMedicalUserId === u.id || storeMemberUserIds.has(sub.id))
        );
        const uniqueSubUserIds = new Set([
          ...linkedFacilityDoctorUsers.map((d) => d.id),
          ...staffUsers.map((s) => s.id),
        ]);

        return {
          id: u.id,
          name: u.name,
          username: u.username || '',
          phone: u.phone,
          email: u.email || '',
          role: u.role as MedicalEntityRole,
          governorate: u.governorate,
          district: u.district,
          savedAddress: u.savedAddress || '',
          accountStatus: u.accountStatus,
          walletBalance: u.walletBalance || 0,
          isVerified: Boolean(u.isVerified),
          rating: u.rating || 5.0,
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
          linkedStoreName: linkedStore?.name || null,
          linkedStoreOpen: Boolean(linkedStore?.isOpen),
          linkedFacilityId: linkedFacility?.id || null,
          linkedFacilityName: linkedFacility?.name || null,
          linkedFacilityVerified: Boolean(linkedFacility?.verified),
          linkedFacilityActive: Boolean(linkedFacility?.active),
          doctorsCount,
          subAccountsCount: uniqueSubUserIds.size,
          staffCount: staffUsers.length,
          createdAt: u.createdAt,
        };
      })
    );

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

  // Admin: Create a new Medical Entity Account (Hospital, Clinic, Pharmacy, Medical Wholesaler)
  app.post('/api/admin/medical/accounts', async (req, res) => {
    const actor = enforcePermission(req, res, 'approve_accounts');
    if (!actor) return;

    const body = (req.body || {}) as Record<string, unknown>;
    const role = String(body.role || '').trim();
    if (!isMedicalRole(role)) {
      res.status(400).json({ error: 'يرجى تحديد نوع الحساب الطبي بشكل صحيح (مستشفى، عيادة، صيدلية، أو تاجر جملة).' });
      return;
    }

    const name = String(body.name || '').trim().slice(0, 100);
    const medicalEntityName = String(body.medicalEntityName || name).trim().slice(0, 120);
    if (name.length < 3 || medicalEntityName.length < 3) {
      res.status(400).json({ error: 'يرجى إدخال اسم المسؤول والاسم الرسمي للمنشأة (3 أحرف على الأقل).' });
      return;
    }

    const rawPhone = String(body.phone || '').trim();
    if (!isValidYemeniMobile(rawPhone)) {
      res.status(400).json({ error: 'يرجى إدخال رقم جوال يمني صحيح للحساب.' });
      return;
    }
    const normalizedPhone = normalizeYemeniPhone(rawPhone);

    const password = String(body.password || '');
    const pwCheck = validateStrongPassword(password);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.error || 'كلمة المرور غير قوية.' });
      return;
    }

    const rawUsername = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    if (rawUsername && !/^[a-zA-Z0-9_.-]{3,32}$/.test(rawUsername)) {
      res.status(400).json({ error: 'اسم المستخدم يجب أن يتكون من 3 إلى 32 حرفاً إنجليزياً وأرقاماً.' });
      return;
    }

    await withDbLock(async () => {
      if (db.users.some((u) => u.phone === normalizedPhone)) {
        res.status(409).json({ error: 'رقم الجوال مسجل مسبقاً لحساب آخر.' });
        return;
      }
      if (rawUsername && db.users.some((u) => (u.username || '').toLowerCase() === rawUsername)) {
        res.status(409).json({ error: 'اسم المستخدم محجوز لحساب آخر.' });
        return;
      }

      const autoApprove = body.autoApprove !== false;
      const governorate = String(body.governorate || 'أمانة العاصمة').trim().slice(0, 60) || 'أمانة العاصمة';
      const district = String(body.district || 'السبعين').trim().slice(0, 60) || 'السبعين';
      const savedAddress = String(body.savedAddress || `${governorate} - ${district}`).trim().slice(0, 200);
      const medicalEntityPhoneRaw = String(body.medicalEntityPhone || '').trim();
      const medicalEntityPhone =
        medicalEntityPhoneRaw && isValidYemeniMobile(medicalEntityPhoneRaw)
          ? normalizeYemeniPhone(medicalEntityPhoneRaw)
          : medicalEntityPhoneRaw.slice(0, 30) || normalizedPhone;
      const medicalSpecialties = String(body.medicalSpecialties || '').trim().slice(0, 260);
      const medicalWorkingHours = String(body.medicalWorkingHours || 'يومياً 8:00 ص - 10:00 م').trim().slice(0, 120);
      const medicalHasEmergency24h = Boolean(body.medicalHasEmergency24h);
      const medicalLicenseNumber = String(body.medicalLicenseNumber || '').trim().slice(0, 80);
      const medicalCommercialRegisterNumber = String(body.medicalCommercialRegisterNumber || '').trim().slice(0, 80);
      const medicalTaxNumber = String(body.medicalTaxNumber || '').trim().slice(0, 80);
      const medicalDirectorName = String(body.medicalDirectorName || name).trim().slice(0, 100);
      const medicalLicenseExpiry = String(body.medicalLicenseExpiry || '').trim().slice(0, 20);
      const medicalVerificationNote = String(
        body.medicalVerificationNote ||
          (autoApprove ? 'تم إنشاء واعتماد الحساب من قبل الإدارة.' : 'حساب جديد قيد المراجعة الإدارية.')
      )
        .trim()
        .slice(0, 400);

      const perms = sanitizePermissionList(
        db.config?.roleEntryPermissions?.[role] || getDefaultPermissionsForRole(role, db.config?.roleEntryPermissions)
      );

      const now = new Date().toISOString();
      const newUser: PlatformUser = {
        id: `usr-med-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        name,
        ...(rawUsername ? { username: rawUsername } : {}),
        phone: normalizedPhone,
        ...(typeof body.email === 'string' && body.email.trim() ? { email: body.email.trim().slice(0, 120) } : {}),
        passwordHash: hashPassword(password.trim()),
        mustResetPassword: false,
        tokenVersion: 1,
        role,
        permissions: perms,
        governorate,
        district,
        savedAddress,
        whatsappVerified: true,
        accountStatus: autoApprove ? 'active' : 'pending_approval',
        walletBalance: 0,
        preferredWallet: 'jaib',
        walletNumber: normalizedPhone,
        medicalEntityName,
        medicalEntityPhone,
        medicalSpecialties,
        medicalWorkingHours,
        medicalHasEmergency24h,
        medicalCommercialRegisterNumber,
        medicalTaxNumber,
        medicalLicenseNumber,
        medicalDirectorName,
        medicalLicenseExpiry,
        medicalSubscriptionStatus: autoApprove ? 'approved' : 'under_review',
        medicalVerificationNote,
        isVerified: autoApprove,
        rating: 5.0,
        createdAt: now,
      };

      db.users.unshift(newUser);

      let linkedStore: StoreVendor | null = null;
      if (shouldCreateMarketplaceStoreForMedicalRole(role)) {
        const isWholesaler = role === 'medical_wholesaler';
        linkedStore = {
          id: `store-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          ownerId: newUser.id,
          name: medicalEntityName,
          vendorType: 'store',
          storeType: isWholesaler ? 'wholesale_hub' : 'retail_market',
          displayLayout: isWholesaler ? 'table_wholesale' : undefined,
          category: isWholesaler ? 'جملة أدوية ومستلزمات طبية' : 'صيدليات ومستلزمات طبية',
          governorate,
          district,
          address: savedAddress,
          description: isWholesaler
            ? medicalSpecialties
              ? `مورد جملة أدوية ومستلزمات طبية معتمد. التخصصات: ${medicalSpecialties}`
              : 'مورد جملة أدوية ومستلزمات طبية معتمد للصيدليات والمستشفيات والعيادات.'
            : medicalSpecialties
              ? `صيدلية مرخصة مرتبطة بالسوق العام. الخدمات: ${medicalSpecialties}`
              : 'صيدلية مرخصة ومرتبطة بالسوق العام لبيع المستلزمات والمنتجات الطبية.',
          workingHours: medicalWorkingHours,
          emergencyService: medicalHasEmergency24h,
          image: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
          rating: 5.0,
          deliveryMinutes: 40,
          verified: autoApprove,
          isOpen: autoApprove,
        };
        db.stores.unshift(linkedStore);
      }

      let linkedFacilityId: string | null = null;
      if (isMedicalCareProviderRole(role)) {
        const facType = getFacilityTypeForMedicalRole(role);
        if (facType) {
          const parsedSpecs = medicalSpecialties
            .split(/[,،]+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 12);
          const createdFac = await upsertMedicalEntityFacilityDraft({
            ownerId: newUser.id,
            name: medicalEntityName,
            facilityType: facType,
            governorate,
            district,
            address: savedAddress,
            phone: medicalEntityPhone,
            specialties: parsedSpecs.length > 0 ? parsedSpecs : undefined,
            workingHours: medicalWorkingHours,
            emergency24h: medicalHasEmergency24h,
            description: medicalSpecialties
              ? `منشأة طبية مسجلة عبر منصة كنز اليمن — التخصصات والأقسام: ${medicalSpecialties}`
              : undefined,
          });
          if (createdFac) {
            linkedFacilityId = createdFac.id;
            if (autoApprove) {
              await syncMedicalFacilityStatus(newUser.id, { active: true, verified: true });
            }
          }
        }
      }

      saveDb();
      appendAudit(
        actor.name,
        actor.role,
        `إنشاء حساب قطاع طبي جديد من لوحة التحكم: ${medicalEntityName} (${role})`,
        normalizedPhone,
        'info'
      );

      res.status(201).json({
        ok: true,
        account: {
          id: newUser.id,
          name: newUser.name,
          username: newUser.username || '',
          phone: newUser.phone,
          role: newUser.role,
          medicalEntityName: newUser.medicalEntityName,
          accountStatus: newUser.accountStatus,
          medicalSubscriptionStatus: newUser.medicalSubscriptionStatus,
          linkedStoreId: linkedStore?.id || null,
          linkedFacilityId,
        },
      });
    });
  });

  // Admin: Edit an existing Medical Entity Account and sync linked store / facility
  app.patch('/api/admin/medical/accounts/:userId', async (req, res) => {
    const actor = enforcePermission(req, res, 'approve_accounts');
    if (!actor) return;

    const userId = String(req.params.userId || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;

    await withDbLock(async () => {
      const user = db.users.find((u) => u.id === userId && isMedicalRole(u.role));
      if (!user) {
        res.status(404).json({ error: 'حساب المنشأة الطبية غير موجود.' });
        return;
      }

      if (body.phone !== undefined) {
        const rawPhone = String(body.phone || '').trim();
        if (!isValidYemeniMobile(rawPhone)) {
          res.status(400).json({ error: 'يرجى إدخال رقم جوال يمني صحيح.' });
          return;
        }
        const normalizedPhone = normalizeYemeniPhone(rawPhone);
        if (db.users.some((u) => u.id !== user.id && u.phone === normalizedPhone)) {
          res.status(409).json({ error: 'رقم الجوال مستخدم لحساب آخر بالفعل.' });
          return;
        }
        user.phone = normalizedPhone;
      }

      if (body.username !== undefined) {
        const cleanUsername = String(body.username || '').trim().toLowerCase();
        if (cleanUsername) {
          if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(cleanUsername)) {
            res.status(400).json({ error: 'اسم المستخدم يجب أن يتكون من 3 إلى 32 حرفاً إنجليزياً وأرقاماً.' });
            return;
          }
          if (db.users.some((u) => u.id !== user.id && (u.username || '').toLowerCase() === cleanUsername)) {
            res.status(409).json({ error: 'اسم المستخدم محجوز لحساب آخر.' });
            return;
          }
          user.username = cleanUsername;
        } else {
          delete user.username;
        }
      }

      if (typeof body.password === 'string' && body.password.trim()) {
        const pwCheck = validateStrongPassword(body.password);
        if (!pwCheck.valid) {
          res.status(400).json({ error: pwCheck.error || 'كلمة المرور الجديدة غير قوية.' });
          return;
        }
        user.passwordHash = hashPassword(body.password.trim());
        delete user.password;
        user.tokenVersion = (user.tokenVersion ?? 1) + 1;
      }

      if (typeof body.name === 'string' && body.name.trim().length >= 2) {
        user.name = body.name.trim().slice(0, 100);
      }
      if (typeof body.email === 'string') {
        user.email = body.email.trim().slice(0, 120) || undefined;
      }
      if (typeof body.governorate === 'string' && body.governorate.trim()) {
        user.governorate = body.governorate.trim().slice(0, 60);
      }
      if (typeof body.district === 'string' && body.district.trim()) {
        user.district = body.district.trim().slice(0, 60);
      }
      if (typeof body.savedAddress === 'string') {
        user.savedAddress = body.savedAddress.trim().slice(0, 200);
      }
      if (typeof body.medicalEntityName === 'string' && body.medicalEntityName.trim().length >= 2) {
        user.medicalEntityName = body.medicalEntityName.trim().slice(0, 120);
      }
      if (typeof body.medicalEntityPhone === 'string') {
        user.medicalEntityPhone = body.medicalEntityPhone.trim().slice(0, 30);
      }
      if (typeof body.medicalLicenseNumber === 'string') {
        user.medicalLicenseNumber = body.medicalLicenseNumber.trim().slice(0, 80);
      }
      if (typeof body.medicalCommercialRegisterNumber === 'string') {
        user.medicalCommercialRegisterNumber = body.medicalCommercialRegisterNumber.trim().slice(0, 80);
      }
      if (typeof body.medicalTaxNumber === 'string') {
        user.medicalTaxNumber = body.medicalTaxNumber.trim().slice(0, 80);
      }
      if (typeof body.medicalDirectorName === 'string') {
        user.medicalDirectorName = body.medicalDirectorName.trim().slice(0, 100);
      }
      if (typeof body.medicalLicenseExpiry === 'string') {
        user.medicalLicenseExpiry = body.medicalLicenseExpiry.trim().slice(0, 20);
      }
      if (typeof body.medicalSpecialties === 'string') {
        user.medicalSpecialties = body.medicalSpecialties.trim().slice(0, 260);
      }
      if (typeof body.medicalWorkingHours === 'string') {
        user.medicalWorkingHours = body.medicalWorkingHours.trim().slice(0, 120);
      }
      if (typeof body.medicalHasEmergency24h === 'boolean') {
        user.medicalHasEmergency24h = body.medicalHasEmergency24h;
      }
      if (typeof body.medicalVerificationNote === 'string') {
        user.medicalVerificationNote = body.medicalVerificationNote.trim().slice(0, 400);
      }

      if (
        body.accountStatus === 'active' ||
        body.accountStatus === 'pending_approval' ||
        body.accountStatus === 'suspended'
      ) {
        user.accountStatus = body.accountStatus;
        if (body.accountStatus === 'suspended') {
          user.tokenVersion = (user.tokenVersion ?? 1) + 1;
        }
      }

      if (
        body.medicalSubscriptionStatus === 'pending_docs' ||
        body.medicalSubscriptionStatus === 'under_review' ||
        body.medicalSubscriptionStatus === 'approved' ||
        body.medicalSubscriptionStatus === 'rejected'
      ) {
        user.medicalSubscriptionStatus = body.medicalSubscriptionStatus as MedicalSubscriptionStatus;
        user.isVerified = body.medicalSubscriptionStatus === 'approved';
      }

      const isApproved =
        user.accountStatus === 'active' &&
        user.medicalSubscriptionStatus === 'approved';

      for (const s of db.stores) {
        if (s.ownerId === user.id) {
          s.name = user.medicalEntityName || user.name;
          s.governorate = user.governorate;
          s.district = user.district;
          if (user.savedAddress) s.address = user.savedAddress;
          if (user.medicalWorkingHours) s.workingHours = user.medicalWorkingHours;
          s.emergencyService = Boolean(user.medicalHasEmergency24h);
          s.verified = isApproved;
          s.isOpen = isApproved;
        }
      }

      if (isMedicalCareProviderRole(user.role)) {
        const parsedSpecs = (user.medicalSpecialties || '')
          .split(/[,،]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 12);
        await syncMedicalFacilityProfile(user.id, {
          name: user.medicalEntityName || user.name,
          governorate: user.governorate,
          district: user.district,
          address: user.savedAddress || `${user.governorate} - ${user.district}`,
          phone: user.medicalEntityPhone || user.phone,
          workingHours: user.medicalWorkingHours,
          emergency24h: Boolean(user.medicalHasEmergency24h),
          ...(parsedSpecs.length > 0 ? { specialties: parsedSpecs } : {}),
          verified: isApproved,
          active: isApproved,
        });
      }

      saveDb();
      appendAudit(
        actor.name,
        actor.role,
        `تحديث بيانات الحساب الطبي: ${user.medicalEntityName || user.name}`,
        user.phone,
        'info'
      );

      res.json({
        ok: true,
        account: {
          id: user.id,
          name: user.name,
          username: user.username || '',
          phone: user.phone,
          email: user.email || '',
          role: user.role,
          governorate: user.governorate,
          district: user.district,
          savedAddress: user.savedAddress || '',
          accountStatus: user.accountStatus,
          medicalEntityName: user.medicalEntityName || user.name,
          medicalEntityPhone: user.medicalEntityPhone || '',
          medicalLicenseNumber: user.medicalLicenseNumber || '',
          medicalCommercialRegisterNumber: user.medicalCommercialRegisterNumber || '',
          medicalTaxNumber: user.medicalTaxNumber || '',
          medicalDirectorName: user.medicalDirectorName || '',
          medicalLicenseExpiry: user.medicalLicenseExpiry || '',
          medicalSpecialties: user.medicalSpecialties || '',
          medicalWorkingHours: user.medicalWorkingHours || '',
          medicalHasEmergency24h: Boolean(user.medicalHasEmergency24h),
          medicalSubscriptionStatus: user.medicalSubscriptionStatus,
          medicalVerificationNote: user.medicalVerificationNote || '',
          isVerified: Boolean(user.isVerified),
        },
      });
    });
  });

  // Admin: Inspect Doctors + Staff Sub-Accounts linked to a Medical Entity Account
  app.get('/api/admin/medical/accounts/:userId/subaccounts', async (req, res) => {
    const actor = enforcePermission(req, res, 'approve_accounts');
    if (!actor) return;

    const userId = String(req.params.userId || '').trim();
    const entity = db.users.find((u) => u.id === userId && isMedicalRole(u.role));
    if (!entity) {
      res.status(404).json({ error: 'حساب المنشأة الطبية غير موجود.' });
      return;
    }

    const linkedFacility = isMedicalCareProviderRole(entity.role)
      ? await getFacilityByOwnerId(entity.id)
      : null;
    const linkedStore = db.stores.find((s) => s.ownerId === entity.id) || null;

    const doctors = (linkedFacility?.doctors || []).map((doc) => {
      const docUser = doc.linkedUserId
        ? db.users.find((u) => u.id === doc.linkedUserId)
        : db.users.find(
            (u) => u.role === 'doctor' && u.doctorFacilityId === linkedFacility?.id && u.doctorProfileId === doc.id
          );
      return {
        ...doc,
        accountStatus: docUser?.accountStatus || (doc.portalAccountActive ? 'active' : 'suspended'),
        loginPhone: docUser?.phone || doc.loginPhone || '',
        loginUsername: docUser?.username || doc.loginUsername || '',
      };
    });

    const storeMembersMap = new Map<string, StoreMember>();
    if (linkedStore && Array.isArray(db.storeMembers)) {
      for (const m of db.storeMembers) {
        if (m.storeId === linkedStore.id && m.userId !== entity.id) {
          storeMembersMap.set(m.userId, m);
        }
      }
    }

    const staffSubAccounts = db.users
      .filter(
        (u) =>
          u.id !== entity.id &&
          u.role !== 'admin' &&
          u.role !== 'doctor' &&
          (u.parentMedicalUserId === entity.id || storeMembersMap.has(u.id))
      )
      .map((u) => buildMedicalSubAccountSummary(u, storeMembersMap.get(u.id)));

    res.json({
      ok: true,
      entity: {
        id: entity.id,
        role: entity.role,
        name: entity.name,
        medicalEntityName: entity.medicalEntityName || entity.name,
        linkedFacilityId: linkedFacility?.id || null,
        linkedFacilityName: linkedFacility?.name || null,
        linkedStoreId: linkedStore?.id || null,
        linkedStoreName: linkedStore?.name || null,
      },
      doctors,
      staffSubAccounts,
      presets: MEDICAL_SUB_ACCOUNT_PRESETS.filter((p) =>
        p.applicableRoles.includes(entity.role as MedicalEntityRole)
      ),
    });
  });

  // Admin: Create a Staff Sub-Account under a Hospital, Clinic, Pharmacy, or Wholesaler
  app.post('/api/admin/medical/accounts/:userId/staff', async (req, res) => {
    const actor = enforcePermission(req, res, 'approve_accounts');
    if (!actor) return;

    const userId = String(req.params.userId || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;

    const name = String(body.name || '').trim().slice(0, 100);
    if (name.length < 2) {
      res.status(400).json({ error: 'يرجى إدخال الاسم الكامل للموظف الفرعي.' });
      return;
    }

    const rawPhone = String(body.phone || '').trim();
    if (!isValidYemeniMobile(rawPhone)) {
      res.status(400).json({ error: 'يرجى إدخال رقم جوال يمني صحيح للموظف الفرعي.' });
      return;
    }
    const normalizedPhone = normalizeYemeniPhone(rawPhone);

    const password = String(body.password || '');
    const pwCheck = validateStrongPassword(password);
    if (!pwCheck.valid) {
      res.status(400).json({ error: pwCheck.error || 'كلمة المرور غير قوية.' });
      return;
    }

    const rawUsername = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    if (rawUsername && !/^[a-zA-Z0-9_.-]{3,32}$/.test(rawUsername)) {
      res.status(400).json({ error: 'اسم المستخدم يجب أن يتكون من 3 إلى 32 حرفاً إنجليزياً وأرقاماً.' });
      return;
    }

    await withDbLock(() => {
      const entity = db.users.find((u) => u.id === userId && isMedicalRole(u.role));
      if (!entity) {
        res.status(404).json({ error: 'حساب المنشأة الطبية غير موجود.' });
        return;
      }
      if (db.users.some((u) => u.phone === normalizedPhone)) {
        res.status(409).json({ error: 'رقم الجوال مسجل مسبقاً لحساب آخر.' });
        return;
      }
      if (rawUsername && db.users.some((u) => (u.username || '').toLowerCase() === rawUsername)) {
        res.status(409).json({ error: 'اسم المستخدم محجوز لحساب آخر.' });
        return;
      }

      const entityRole = entity.role as MedicalEntityRole;
      const presetKey = typeof body.presetKey === 'string' ? body.presetKey : undefined;
      const preset = MEDICAL_SUB_ACCOUNT_PRESETS.find((p) => p.key === presetKey);
      const safePerms = resolveSafeMedicalSubPermissions(entityRole, body.permissions, presetKey);
      const titleLabel = String(
        body.titleLabel || preset?.label || 'موظف تابع للمنشأة'
      )
        .trim()
        .slice(0, 80);

      const now = new Date().toISOString();
      const subUser: PlatformUser = {
        id: `usr-medstf-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        name,
        ...(rawUsername ? { username: rawUsername } : {}),
        phone: normalizedPhone,
        passwordHash: hashPassword(password.trim()),
        mustResetPassword: false,
        tokenVersion: 1,
        role: 'staff',
        staffTitle: `${titleLabel} — ${entity.medicalEntityName || entity.name}`,
        medicalSubAccountTitle: titleLabel,
        parentMedicalUserId: entity.id,
        medicalEntityName: entity.medicalEntityName || entity.name,
        permissions: safePerms,
        governorate: entity.governorate,
        district: entity.district,
        whatsappVerified: true,
        accountStatus: body.active === false ? 'suspended' : 'active',
        walletBalance: 0,
        preferredWallet: 'jaib',
        walletNumber: normalizedPhone,
        rating: 5.0,
        createdAt: now,
      };
      db.users.unshift(subUser);

      const linkedStore = db.stores.find((s) => s.ownerId === entity.id);
      let createdMember: StoreMember | undefined;
      if (linkedStore && Array.isArray(db.storeMembers)) {
        const storeRole = preset?.storeRole || 'cashier';
        createdMember = {
          id: `sm-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          storeId: linkedStore.id,
          userId: subUser.id,
          userName: subUser.name,
          userPhone: subUser.phone,
          storeRole,
          permissions: getDefaultStorePermissions(storeRole),
          active: subUser.accountStatus === 'active',
          addedByUserId: actor.id,
          createdAt: now,
          updatedAt: now,
        };
        db.storeMembers.unshift(createdMember);
      }

      saveDb();
      appendAudit(
        actor.name,
        actor.role,
        `إضافة حساب موظف فرعي تحت ${entity.medicalEntityName || entity.name}: ${subUser.name}`,
        subUser.phone,
        'info'
      );

      res.status(201).json({
        ok: true,
        subAccount: buildMedicalSubAccountSummary(subUser, createdMember),
      });
    });
  });

  // Admin: Update a Medical Sub-Account (Doctor User Account or Entity Staff Sub-Account)
  app.patch('/api/admin/medical/subaccounts/:subUserId', async (req, res) => {
    const actor = enforcePermission(req, res, 'approve_accounts');
    if (!actor) return;

    const subUserId = String(req.params.subUserId || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;

    await withDbLock(() => {
      const subUser = db.users.find(
        (u) =>
          u.id === subUserId &&
          u.role !== 'admin' &&
          (u.role === 'doctor' || Boolean(u.parentMedicalUserId))
      );
      if (!subUser) {
        res.status(404).json({ error: 'الحساب الفرعي غير موجود.' });
        return;
      }

      if (body.phone !== undefined) {
        const rawPhone = String(body.phone || '').trim();
        if (!isValidYemeniMobile(rawPhone)) {
          res.status(400).json({ error: 'يرجى إدخال رقم جوال يمني صحيح.' });
          return;
        }
        const normalizedPhone = normalizeYemeniPhone(rawPhone);
        if (db.users.some((u) => u.id !== subUser.id && u.phone === normalizedPhone)) {
          res.status(409).json({ error: 'رقم الجوال مستخدم لحساب آخر.' });
          return;
        }
        subUser.phone = normalizedPhone;
      }

      if (body.username !== undefined) {
        const cleanUsername = String(body.username || '').trim().toLowerCase();
        if (cleanUsername) {
          if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(cleanUsername)) {
            res.status(400).json({ error: 'اسم المستخدم غير صالح.' });
            return;
          }
          if (db.users.some((u) => u.id !== subUser.id && (u.username || '').toLowerCase() === cleanUsername)) {
            res.status(409).json({ error: 'اسم المستخدم محجوز لحساب آخر.' });
            return;
          }
          subUser.username = cleanUsername;
        } else {
          delete subUser.username;
        }
      }

      if (typeof body.password === 'string' && body.password.trim()) {
        const pwCheck = validateStrongPassword(body.password);
        if (!pwCheck.valid) {
          res.status(400).json({ error: pwCheck.error || 'كلمة المرور غير قوية.' });
          return;
        }
        subUser.passwordHash = hashPassword(body.password.trim());
        delete subUser.password;
        subUser.tokenVersion = (subUser.tokenVersion ?? 1) + 1;
      }

      if (typeof body.name === 'string' && body.name.trim().length >= 2) {
        subUser.name = body.name.trim().slice(0, 100);
      }
      if (typeof body.titleLabel === 'string' && body.titleLabel.trim()) {
        subUser.medicalSubAccountTitle = body.titleLabel.trim().slice(0, 80);
        subUser.staffTitle = `${subUser.medicalSubAccountTitle} — ${subUser.medicalEntityName || ''}`.trim();
      }
      if (body.accountStatus === 'active' || body.accountStatus === 'suspended') {
        subUser.accountStatus = body.accountStatus;
        if (body.accountStatus === 'suspended') {
          subUser.tokenVersion = (subUser.tokenVersion ?? 1) + 1;
        }
      }

      if (subUser.role !== 'doctor' && (body.permissions !== undefined || body.presetKey !== undefined)) {
        const parentEntity = subUser.parentMedicalUserId
          ? db.users.find((u) => u.id === subUser.parentMedicalUserId)
          : null;
        const parentRole: MedicalEntityRole =
          parentEntity && isMedicalRole(parentEntity.role) ? parentEntity.role : 'hospital';
        subUser.permissions = resolveSafeMedicalSubPermissions(
          parentRole,
          body.permissions,
          body.presetKey
        );
      }

      let linkedMember: StoreMember | undefined;
      if (Array.isArray(db.storeMembers)) {
        linkedMember = db.storeMembers.find((m) => m.userId === subUser.id);
        if (linkedMember) {
          linkedMember.userName = subUser.name;
          linkedMember.userPhone = subUser.phone;
          linkedMember.active = subUser.accountStatus === 'active';
          linkedMember.updatedAt = new Date().toISOString();
        }
      }

      saveDb();
      appendAudit(
        actor.name,
        actor.role,
        `تعديل بيانات الحساب الفرعي: ${subUser.name}`,
        subUser.phone,
        'info'
      );

      res.json({
        ok: true,
        subAccount: buildMedicalSubAccountSummary(subUser, linkedMember),
      });
    });
  });

  // Admin: Delete a Medical Entity Staff Sub-Account
  app.delete('/api/admin/medical/subaccounts/:subUserId', async (req, res) => {
    const actor = enforcePermission(req, res, 'approve_accounts');
    if (!actor) return;

    const subUserId = String(req.params.subUserId || '').trim();

    await withDbLock(() => {
      const idx = db.users.findIndex(
        (u) =>
          u.id === subUserId &&
          u.role !== 'admin' &&
          (u.role === 'doctor' || Boolean(u.parentMedicalUserId))
      );
      if (idx < 0) {
        res.status(404).json({ error: 'الحساب الفرعي غير موجود.' });
        return;
      }
      const target = db.users[idx];
      target.tokenVersion = (target.tokenVersion ?? 1) + 1;
      db.users.splice(idx, 1);

      if (Array.isArray(db.storeMembers)) {
        for (let i = db.storeMembers.length - 1; i >= 0; i--) {
          if (db.storeMembers[i].userId === subUserId) {
            db.storeMembers.splice(i, 1);
          }
        }
      }

      saveDb();
      appendAudit(
        actor.name,
        actor.role,
        `حذف الحساب الفرعي: ${target.name}`,
        target.phone,
        'warning'
      );
      res.json({ ok: true });
    });
  });
}
