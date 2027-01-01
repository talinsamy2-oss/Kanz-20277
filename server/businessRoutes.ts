import path from 'node:path';
import type express from 'express';
import type {
  BusinessAuditEntry,
  BusinessContact,
  BusinessExpense,
  BusinessInvoice,
  BusinessInvoicePayment,
  BusinessOffer,
  PlatformOrder,
  PlatformUser,
  ProductItem,
  RealtimeNotification,
  StockMovement,
  StockMovementType,
  StocktakeSession,
  StoreAccount,
  StoreAccountEntry,
  StoreBusinessSettings,
  StoreMember,
  StorePermissionKey,
  StoreStaffRole,
  StoreVendor,
  WalletProvider,
  WholesaleListing,
  WholesaleOrder,
  WholesaleOrderItem,
  WholesaleOrderMessage,
} from '../src/types/platform';
import type { DispatchNotificationInput, PlatformDatabase } from './app';
import { normalizeProductVariants } from '../src/utils/productVariants';
import {
  DEFAULT_STORE_BUSINESS_SETTINGS,
  applyStockMovementToProduct,
  buildStocktakeItems,
  calculateBusinessInvoiceTotals,
  calculateWholesaleOrderBreakdown,
  computeStoreFinancialSummary,
  computeTrialBalance,
  createDefaultStoreAccounts,
  escapeCsvCell,
  evaluateOfferEffectiveStatus,
  getDefaultStorePermissions,
  hasStorePermission,
  minorToYerInt,
  parseMoneyToMinor,
  resolveProductUnit,
  resolveWholesaleTierUnitPrice,
  validateImportedContactsCsv,
} from '../src/utils/businessEngine';
import {
  isValidImagePayload,
  isValidVideoPayload,
} from '../src/utils/imageHelpers';
import {
  calculateDeliveryFee,
  calculateOrderFinancials,
  isValidYemeniMobile,
  normalizeYemeniPhone,
} from '../src/utils/commissionEngine';
import { buildOrderRouteCoordinates, generateSecurityPin } from '../src/utils/accountingEngine';
import { hydrateItemCategories } from '../src/utils/categoryEngine';
import { normalizeBarcode, upsertBarcodeCatalogItem } from '../src/utils/catalogBarcode';
import { getDefaultPermissionsForRole } from '../src/utils/permissions';
import { sanitizeWhatsAppGroupUrl } from '../src/utils/whatsappCatalogImport';
import { isValidStoreSectorId } from '../src/utils/accountingSectors';
import { hashPassword, validateStrongPassword } from './security';
import { externalizeMediaFieldToDisk } from './externalDbMediaGuard';

export interface BusinessRouteDeps {
  app: express.Express;
  db: PlatformDatabase;
  withDbLock: <T>(fn: () => Promise<T> | T) => Promise<T>;
  saveDb: () => Promise<void>;
  requireActiveActor: (
    req: express.Request,
    res: express.Response
  ) => PlatformUser | null;
  sanitizeUser: (u: PlatformUser) => PlatformUser;
  dispatchNotification?: (input: DispatchNotificationInput) => RealtimeNotification[];
  mediaDir?: string;
}

export function ensureStoreBusinessDefaults(
  db: PlatformDatabase,
  store: StoreVendor,
  now: string = new Date().toISOString()
): StoreVendor {
  if (!store.businessSettings) {
    store.businessSettings = { ...DEFAULT_STORE_BUSINESS_SETTINGS };
  }
  if (typeof store.invoiceSeq !== 'number') {
    store.invoiceSeq = 0;
  }
  if (typeof store.wholesaleSeq !== 'number') {
    store.wholesaleSeq = 0;
  }
  const defaults = createDefaultStoreAccounts(store.id, now);
  for (const def of defaults) {
    const exists = db.storeAccounts.some(
      (a) => a.storeId === store.id && (a.id === def.id || a.code === def.code)
    );
    if (!exists) {
      db.storeAccounts.push(def);
    }
  }
  return store;
}

export function getAccessibleBusinessStores(
  db: PlatformDatabase,
  actor: PlatformUser
): { store: StoreVendor; storeRole: StoreStaffRole | 'platform_admin'; permissions: StorePermissionKey[] }[] {
  const result: {
    store: StoreVendor;
    storeRole: StoreStaffRole | 'platform_admin';
    permissions: StorePermissionKey[];
  }[] = [];

  for (const store of db.stores) {
    if (store.ownerId === actor.id) {
      result.push({
        store,
        storeRole: 'owner',
        permissions: getDefaultStorePermissions('owner'),
      });
      continue;
    }
    const member = db.storeMembers.find(
      (m) => m.storeId === store.id && m.userId === actor.id && m.active
    );
    if (member) {
      result.push({
        store,
        storeRole: member.storeRole,
        permissions: member.permissions,
      });
      continue;
    }
    if (actor.role === 'admin') {
      result.push({
        store,
        storeRole: 'platform_admin',
        permissions: getDefaultStorePermissions('owner'),
      });
    }
  }
  return result;
}

export function registerBusinessRoutes(deps: BusinessRouteDeps) {
  const { app, db, withDbLock, saveDb, requireActiveActor, sanitizeUser } = deps;
  const resolvedMediaDir = path.resolve(
    deps.mediaDir || path.resolve(process.cwd(), 'data', 'generated-media')
  );

  function resolveStoreAccess(
    req: express.Request,
    res: express.Response,
    storeId: string,
    requiredPermission?: StorePermissionKey
  ): {
    actor: PlatformUser;
    store: StoreVendor;
    storeRole: StoreStaffRole | 'platform_admin';
    permissions: StorePermissionKey[];
  } | null {
    const actor = requireActiveActor(req, res);
    if (!actor) return null;

    const store = db.stores.find((s) => s.id === storeId);
    if (!store) {
      res.status(404).json({ error: 'المتجر غير موجود.' });
      return null;
    }

    ensureStoreBusinessDefaults(db, store);

    if (store.ownerId === actor.id) {
      return {
        actor,
        store,
        storeRole: 'owner',
        permissions: getDefaultStorePermissions('owner'),
      };
    }

    const member = db.storeMembers.find(
      (m) => m.storeId === store.id && m.userId === actor.id && m.active
    );
    if (member) {
      if (requiredPermission && !hasStorePermission(member, requiredPermission)) {
        res.status(403).json({
          error: `لا تملك صلاحية المتجر المطلوبة (${requiredPermission}).`,
        });
        return null;
      }
      return {
        actor,
        store,
        storeRole: member.storeRole,
        permissions: member.permissions,
      };
    }

    if (actor.role === 'admin') {
      return {
        actor,
        store,
        storeRole: 'platform_admin',
        permissions: getDefaultStorePermissions('owner'),
      };
    }

    res.status(403).json({
      error: 'غير مصرح بالوصول إلى بيانات متجر آخر (عزل المتاجر).',
    });
    return null;
  }

  function appendBusinessAudit(params: {
    storeId: string;
    actor: PlatformUser;
    storeRole: StoreStaffRole | 'platform_admin';
    action: string;
    entityType: BusinessAuditEntry['entityType'];
    entityId: string;
    summary: string;
    amountImpact?: number;
  }) {
    db.businessAuditLogs.unshift({
      id: `baud-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      storeId: params.storeId,
      actorUserId: params.actor.id,
      actorName: params.actor.name,
      actorStoreRole: params.storeRole,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      summary: params.summary,
      amountImpact: params.amountImpact,
      createdAt: new Date().toISOString(),
    });
    if (db.businessAuditLogs.length > 2000) {
      db.businessAuditLogs.length = 2000;
    }
  }

  function postAccountEntry(params: {
    storeId: string;
    accountCode: string;
    direction: 'debit' | 'credit';
    amount: number;
    sourceType: StoreAccountEntry['sourceType'];
    sourceId: string;
    description: string;
    actor: PlatformUser;
    now: string;
  }) {
    if (params.amount <= 0) return;
    let account = db.storeAccounts.find(
      (a) => a.storeId === params.storeId && a.code === params.accountCode
    );
    if (!account) {
      const defaults = createDefaultStoreAccounts(params.storeId, params.now);
      for (const d of defaults) {
        if (!db.storeAccounts.some((a) => a.id === d.id)) {
          db.storeAccounts.push(d);
        }
      }
      account = db.storeAccounts.find(
        (a) => a.storeId === params.storeId && a.code === params.accountCode
      );
    }
    if (!account) return;

    const currentMinor = parseMoneyToMinor(account.balance);
    const deltaMinor = parseMoneyToMinor(params.amount);
    const isDebitIncrease =
      account.accountType === 'asset' || account.accountType === 'expense';
    const nextMinor =
      (params.direction === 'debit') === isDebitIncrease
        ? currentMinor + deltaMinor
        : currentMinor - deltaMinor;
    account.balance = minorToYerInt(nextMinor);

    db.storeAccountEntries.unshift({
      id: `acce-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      storeId: params.storeId,
      accountId: account.id,
      accountName: account.name,
      direction: params.direction,
      amount: Math.round(params.amount),
      sourceType: params.sourceType,
      sourceId: params.sourceId,
      description: params.description,
      createdByUserId: params.actor.id,
      createdByName: params.actor.name,
      createdAt: params.now,
    });
  }

  function nextStoreInvoiceNumber(store: StoreVendor, prefix: string): string {
    store.invoiceSeq = (store.invoiceSeq || 0) + 1;
    return `${prefix}-${String(store.invoiceSeq).padStart(5, '0')}`;
  }

  // Public published offers endpoint (safe non-PII, open stores & active timestamps only)
  app.get('/api/public/offers', (_req, res) => {
    const nowMs = Date.now();
    const openStoreIds = new Set(db.stores.filter((s) => s.isOpen).map((s) => s.id));
    const activeOffers = db.businessOffers
      .map((o) => {
        const product = db.products.find((p) => p.id === o.productId);
        const eff = evaluateOfferEffectiveStatus(o, product, nowMs);
        return { offer: o, product, eff };
      })
      .filter(
        ({ offer, eff }) =>
          offer.publishedToStorefront &&
          eff === 'active' &&
          openStoreIds.has(offer.storeId)
      )
      .map(({ offer }) => offer);
    res.json({ offers: activeOffers });
  });

  // Get accessible stores & roles for current user
  app.get('/api/business/my-stores', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const accessible = getAccessibleBusinessStores(db, actor);
    res.json({
      stores: accessible.map((a) => ({
        store: a.store,
        storeRole: a.storeRole,
        permissions: a.permissions,
      })),
    });
  });

  // Full store workspace snapshot (strictly scoped to one storeId)
  app.get('/api/business/:storeId/workspace', (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'view_business_overview'
    );
    if (!access) return;

    const { store, storeRole, permissions } = access;
    const nowMs = Date.now();

    const storeProducts = db.products.filter((p) => p.storeId === store.id);
    const storeMovements = db.stockMovements.filter((m) => m.storeId === store.id);
    const storeContacts = db.businessContacts.filter((c) => c.storeId === store.id);
    const storeInvoices = db.businessInvoices.filter((i) => i.storeId === store.id);
    const storeStocktakes = db.stocktakeSessions.filter((s) => s.storeId === store.id);
    const storeAccountsList = db.storeAccounts.filter((a) => a.storeId === store.id);
    const storeEntries = db.storeAccountEntries.filter((e) => e.storeId === store.id);
    const storeExpenses = db.businessExpenses.filter((ex) => ex.storeId === store.id);
    const storeMembersList = db.storeMembers.filter((m) => m.storeId === store.id);
    const storeAudit = db.businessAuditLogs.filter((b) => b.storeId === store.id);
    const storeOffers = db.businessOffers
      .filter((o) => o.storeId === store.id)
      .map((o) => {
        const prod = storeProducts.find((p) => p.id === o.productId);
        const eff = evaluateOfferEffectiveStatus(o, prod, nowMs);
        if (o.status !== eff) {
          o.status = eff;
        }
        return o;
      });
    const storeOrders = db.orders.filter((o) => o.storeId === store.id);
    const myWholesaleListings = db.wholesaleListings.filter(
      (wl) => wl.sellerStoreId === store.id
    );
    const myWholesaleOrders = db.wholesaleOrders.filter(
      (wo) => wo.sellerStoreId === store.id || wo.buyerStoreId === store.id
    );
    const myWholesaleOrderIds = new Set(myWholesaleOrders.map((o) => o.id));
    const myWholesaleMessages = db.wholesaleMessages.filter((wm) =>
      myWholesaleOrderIds.has(wm.wholesaleOrderId)
    );

    const lowStockProducts = storeProducts.filter(
      (p) =>
        !p.isService &&
        p.trackInventory !== false &&
        (p.stockQty ?? 0) <=
          (p.minStock ?? store.businessSettings?.lowStockThresholdDefault ?? 5)
    );

    const summary = computeStoreFinancialSummary({
      store,
      invoices: storeInvoices,
      expenses: storeExpenses,
      platformOrders: storeOrders,
      products: storeProducts,
      contacts: storeContacts,
    });
    const trialBalance = computeTrialBalance(storeAccountsList, storeEntries);
    const storeDispatches = db.platformDocuments
      .filter((d) => d.storeId === store.id)
      .slice(0, 100);

    res.json({
      store,
      storeRole,
      permissions,
      products: storeProducts,
      lowStockProducts,
      stockMovements: storeMovements.slice(0, 300),
      contacts: storeContacts,
      invoices: storeInvoices.slice(0, 300),
      stocktakes: storeStocktakes.slice(0, 100),
      accounts: storeAccountsList,
      accountEntries: storeEntries.slice(0, 300),
      expenses: storeExpenses.slice(0, 200),
      offers: storeOffers,
      storeMembers: storeMembersList,
      members: storeMembersList,
      auditLogs: storeAudit.slice(0, 200),
      wholesaleListings: myWholesaleListings,
      wholesaleOrders: myWholesaleOrders,
      wholesaleMessages: myWholesaleMessages,
      platformOrders: storeOrders,
      dispatches: storeDispatches,
      trialBalance,
      summary,
    });
  });

  // Store Manager Control Panel: Update Store Info & Business Policies
  app.patch('/api/business/:storeId/settings', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_store_settings'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const {
        name,
        description,
        governorate,
        district,
        deliveryMinutes,
        isOpen,
        categoryId,
        subCategoryId,
        businessSettings,
      } = req.body as {
        name?: string;
        description?: string;
        governorate?: string;
        district?: string;
        deliveryMinutes?: number;
        isOpen?: boolean;
        categoryId?: string;
        subCategoryId?: string;
        businessSettings?: Partial<StoreBusinessSettings>;
      };

      if (name !== undefined && name.trim().length >= 2) store.name = name.trim();
      if (description !== undefined) store.description = description.trim();
      if (governorate) store.governorate = governorate;
      if (district) store.district = district;
      if (typeof deliveryMinutes === 'number') {
        store.deliveryMinutes = Math.max(10, Math.round(deliveryMinutes));
      }
      if (typeof isOpen === 'boolean') store.isOpen = isOpen;
      if (categoryId !== undefined || subCategoryId !== undefined) {
        const hydrated = hydrateItemCategories(db.categories, {
          category: store.category,
          subCategory: store.subCategory,
          categoryId: categoryId ?? store.categoryId,
          subCategoryId: subCategoryId ?? store.subCategoryId,
        });
        store.category = hydrated.category;
        store.subCategory = hydrated.subCategory;
        store.categoryId = hydrated.categoryId;
        store.subCategoryId = hydrated.subCategoryId;
      }
      if (businessSettings) {
        const curr = store.businessSettings || {
          ...DEFAULT_STORE_BUSINESS_SETTINGS,
        };
        store.businessSettings = {
          ...curr,
          allowNegativeStock:
            typeof businessSettings.allowNegativeStock === 'boolean'
              ? businessSettings.allowNegativeStock
              : curr.allowNegativeStock,
          taxRateBps:
            typeof businessSettings.taxRateBps === 'number'
              ? Math.max(0, Math.min(5000, Math.round(businessSettings.taxRateBps)))
              : curr.taxRateBps,
          defaultInvoiceFee:
            typeof businessSettings.defaultInvoiceFee === 'number'
              ? Math.max(0, Math.round(businessSettings.defaultInvoiceFee))
              : curr.defaultInvoiceFee,
          currencyCode: 'YER',
          invoicePrefix:
            typeof businessSettings.invoicePrefix === 'string' &&
            businessSettings.invoicePrefix.trim()
              ? businessSettings.invoicePrefix.trim().toUpperCase().slice(0, 8)
              : curr.invoicePrefix,
          lowStockThresholdDefault:
            typeof businessSettings.lowStockThresholdDefault === 'number'
              ? Math.max(
                  0,
                  Math.round(businessSettings.lowStockThresholdDefault)
                )
              : curr.lowStockThresholdDefault,
          receiptFooterNote:
            businessSettings.receiptFooterNote !== undefined
              ? businessSettings.receiptFooterNote.trim()
              : curr.receiptFooterNote,
          wholesaleEnabled:
            typeof businessSettings.wholesaleEnabled === 'boolean'
              ? businessSettings.wholesaleEnabled
              : curr.wholesaleEnabled,
          whatsappGroupName:
            businessSettings.whatsappGroupName !== undefined
              ? businessSettings.whatsappGroupName.trim().slice(0, 120) || undefined
              : curr.whatsappGroupName,
          whatsappGroupInviteUrl:
            businessSettings.whatsappGroupInviteUrl !== undefined
              ? sanitizeWhatsAppGroupUrl(businessSettings.whatsappGroupInviteUrl)
              : curr.whatsappGroupInviteUrl,
          businessSector:
            businessSettings.businessSector !== undefined
              ? isValidStoreSectorId(businessSettings.businessSector)
                ? businessSettings.businessSector
                : curr.businessSector
              : curr.businessSector,
        };
      }

      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'update_store_settings',
        entityType: 'settings',
        entityId: store.id,
        summary: `تحديث بيانات المتجر وسياسات كنز أعمال (${store.name})`,
      });
      saveDb();
      res.json({ store });
    });
  });

  // Store Staff RBAC Management
  app.post('/api/business/:storeId/staff', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_store_staff'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole, permissions: actorPerms } = access;
      const { name, phone, password, storeRole: assignedRole, permissions } =
        req.body as {
          name?: string;
          phone?: string;
          password?: string;
          storeRole?: StoreStaffRole;
          permissions?: StorePermissionKey[];
        };

      if (!assignedRole || assignedRole === 'owner') {
        res.status(403).json({
          error: 'لا يمكن تعيين دور مالك المتجر لموظف؛ اختر دوراً وظيفياً مناسباً.',
        });
        return;
      }

      if (!phone || !isValidYemeniMobile(phone)) {
        res.status(400).json({ error: 'يرجى إدخال رقم جوال يمني صحيح للموظف.' });
        return;
      }
      const normalizedPhone = normalizeYemeniPhone(phone);

      let targetUser = db.users.find((u) => u.phone === normalizedPhone);
      const now = new Date().toISOString();

      if (!targetUser) {
        if (!name || name.trim().length < 2) {
          res.status(400).json({
            error: 'يرجى إدخال اسم الموظف الكامل لإنشاء حسابه في المتجر.',
          });
          return;
        }
        if (!password) {
          res.status(400).json({
            error: 'يرجى تعيين كلمة مرور قوية (8 أحرف فأكثر) لحساب الموظف الجديد.',
          });
          return;
        }
        const passCheck = validateStrongPassword(password);
        if (!passCheck.valid) {
          res.status(400).json({ error: passCheck.error });
          return;
        }

        targetUser = {
          id: `usr-stf-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          name: name.trim(),
          phone: normalizedPhone,
          passwordHash: hashPassword(password),
          mustResetPassword: false,
          tokenVersion: 1,
          role: 'customer',
          staffTitle: `موظف متجر (${store.name})`,
          permissions: getDefaultPermissionsForRole(
            'customer',
            db.config.roleEntryPermissions
          ),
          governorate: store.governorate,
          district: store.district,
          whatsappVerified: true,
          accountStatus: 'active',
          walletBalance: 0,
          preferredWallet: 'jaib',
          walletNumber: normalizedPhone,
          rating: 5,
          createdAt: now,
        };
        db.users.push(targetUser);
      }

      if (targetUser.id === store.ownerId) {
        res.status(400).json({ error: 'هذا المستخدم هو مالك المتجر بالفعل.' });
        return;
      }

      const defaultPerms = getDefaultStorePermissions(assignedRole);
      const requestedPerms =
        Array.isArray(permissions) && permissions.length > 0
          ? permissions
          : defaultPerms;

      // Prevent privilege escalation: non-owner cannot grant permissions they lack
      if (storeRole !== 'owner' && storeRole !== 'platform_admin') {
        const actorSet = new Set(actorPerms);
        const disallowed = requestedPerms.find((p) => !actorSet.has(p));
        if (disallowed) {
          res.status(403).json({
            error: `لا يمكنك منح صلاحية (${disallowed}) غير متوفرة في صلاحياتك.`,
          });
          return;
        }
      }

      const existing = db.storeMembers.find(
        (m) => m.storeId === store.id && m.userId === targetUser!.id
      );
      if (existing) {
        existing.storeRole = assignedRole;
        existing.permissions = requestedPerms;
        existing.active = true;
        existing.updatedAt = now;
        appendBusinessAudit({
          storeId: store.id,
          actor,
          storeRole,
          action: 'update_store_staff',
          entityType: 'staff',
          entityId: existing.id,
          summary: `تحديث صلاحيات الموظف ${existing.userName} (${assignedRole})`,
        });
        saveDb();
        res.json({ member: existing, user: sanitizeUser(targetUser) });
        return;
      }

      const member: StoreMember = {
        id: `smem-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        storeId: store.id,
        userId: targetUser.id,
        userName: targetUser.name,
        userPhone: targetUser.phone,
        storeRole: assignedRole,
        permissions: requestedPerms,
        active: true,
        addedByUserId: actor.id,
        createdAt: now,
        updatedAt: now,
      };
      db.storeMembers.unshift(member);
      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'add_store_staff',
        entityType: 'staff',
        entityId: member.id,
        summary: `إضافة الموظف ${member.userName} بدور ${assignedRole}`,
      });
      saveDb();
      res.status(201).json({ member, user: sanitizeUser(targetUser) });
    });
  });

  app.patch('/api/business/:storeId/staff/:memberId', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_store_staff'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole, permissions: actorPerms } = access;
      const member = db.storeMembers.find(
        (m) => m.id === req.params.memberId && m.storeId === store.id
      );
      if (!member) {
        res.status(404).json({ error: 'عضو الفريق غير موجود في هذا المتجر.' });
        return;
      }
      const { storeRole: nextRole, permissions, active } = req.body as {
        storeRole?: StoreStaffRole;
        permissions?: StorePermissionKey[];
        active?: boolean;
      };
      if (nextRole === 'owner') {
        res.status(403).json({ error: 'لا يمكن ترقية موظف إلى مالك متجر.' });
        return;
      }
      if (Array.isArray(permissions)) {
        if (storeRole !== 'owner' && storeRole !== 'platform_admin') {
          const actorSet = new Set(actorPerms);
          const disallowed = permissions.find((p) => !actorSet.has(p));
          if (disallowed) {
            res.status(403).json({
              error: `لا يمكنك منح صلاحية (${disallowed}) غير متوفرة في صلاحياتك.`,
            });
            return;
          }
        }
        member.permissions = permissions;
      }
      if (nextRole) {
        member.storeRole = nextRole;
        if (!Array.isArray(permissions)) {
          member.permissions = getDefaultStorePermissions(nextRole);
        }
      }
      if (typeof active === 'boolean') member.active = active;
      member.updatedAt = new Date().toISOString();

      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'update_store_staff',
        entityType: 'staff',
        entityId: member.id,
        summary: `تحديث حالة/صلاحيات ${member.userName}`,
      });
      saveDb();
      res.json({ member });
    });
  });

  // Inventory-backed Products CRUD (Forbids direct stock balance mutation!)
  app.post('/api/business/:storeId/products', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_inventory'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const {
        barcode,
        sku,
        title,
        description,
        price,
        purchasePrice,
        baseUnit,
        unitConversions,
        initialStockQty,
        minStock,
        supplierId,
        trackInventory,
        category,
        subCategory,
        categoryId,
        subCategoryId,
        image,
        videoUrl,
      } = req.body as {
        barcode?: string;
        sku?: string;
        title?: string;
        description?: string;
        price?: number;
        purchasePrice?: number;
        baseUnit?: string;
        unitConversions?: ProductItem['unitConversions'];
        variants?: ProductItem['variants'];
        initialStockQty?: number;
        minStock?: number;
        supplierId?: string;
        trackInventory?: boolean;
        category?: string;
        subCategory?: string;
        categoryId?: string;
        subCategoryId?: string;
        image?: string;
        videoUrl?: string;
      };

      if (!title || title.trim().length < 2 || !price || Number(price) <= 0) {
        res.status(400).json({ error: 'يرجى إدخال اسم الصنف وسعر البيع الصحيح.' });
        return;
      }
      if (typeof image === 'string' && image.trim().length > 0 && !isValidImagePayload(image)) {
        res.status(400).json({ error: 'صيغة أو حجم صورة الصنف غير صالح.' });
        return;
      }
      if (typeof videoUrl === 'string' && videoUrl.trim().length > 0 && !isValidVideoPayload(videoUrl)) {
        res.status(400).json({ error: 'صيغة أو رابط فيديو الصنف غير صالح.' });
        return;
      }

      const cleanBaseUnit = (baseUnit || 'قطعة').trim();
      const allowNeg = Boolean(store.businessSettings?.allowNegativeStock);
      const openingQty = Math.max(0, Math.round(Number(initialStockQty) || 0));
      const cleanTrack = trackInventory !== false && store.vendorType !== 'craftsman';

      if (supplierId) {
        const sup = db.businessContacts.find(
          (c) => c.id === supplierId && c.storeId === store.id
        );
        if (!sup) {
          res.status(400).json({ error: 'المورد المحدد غير تابع لهذا المتجر.' });
          return;
        }
      }

      const hydratedCat = hydrateItemCategories(db.categories, {
        category: category || store.category,
        subCategory: subCategory ?? store.subCategory,
        categoryId: categoryId ?? store.categoryId,
        subCategoryId: subCategoryId ?? store.subCategoryId,
      });

      const cleanBarcode = normalizeBarcode(barcode);
      const cleanConversions = Array.isArray(unitConversions)
        ? unitConversions
            .filter((u) => u && u.unitName?.trim() && Number(u.factorToBase) >= 1)
            .map((u) => ({
              unitName: u.unitName.trim(),
              factorToBase: Math.round(Number(u.factorToBase)),
              salePrice:
                typeof u.salePrice === 'number' && u.salePrice > 0
                  ? Math.round(u.salePrice)
                  : undefined,
              purchasePrice:
                typeof u.purchasePrice === 'number' && u.purchasePrice >= 0
                  ? Math.round(u.purchasePrice)
                  : undefined,
              barcode: u.barcode ? normalizeBarcode(u.barcode) : undefined,
            }))
        : undefined;

      const externalizedProductImage =
        typeof image === 'string' && image.trim().length > 0
          ? externalizeMediaFieldToDisk(image, resolvedMediaDir, 'image')
          : undefined;
      const externalizedProductVideo =
        typeof videoUrl === 'string' && videoUrl.trim().length > 0
          ? externalizeMediaFieldToDisk(videoUrl, resolvedMediaDir, 'video')
          : undefined;
      const rawBodyObj = (req.body || {}) as {
        variants?: unknown;
        sortOrder?: unknown;
        isFeatured?: unknown;
      };
      const existingStoreProds = db.products.filter((p) => p.storeId === store.id);
      const nextSortOrder =
        typeof rawBodyObj.sortOrder === 'number' && Number.isFinite(rawBodyObj.sortOrder)
          ? Math.max(0, Math.round(rawBodyObj.sortOrder))
          : existingStoreProds.length + 1;

      const product: ProductItem = {
        id: `prod-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        storeId: store.id,
        barcode: cleanBarcode || undefined,
        sku: sku?.trim() || undefined,
        title: title.trim(),
        description: (description || 'صنف مسجل عبر كنز أعمال').trim(),
        price: Math.round(Number(price)),
        purchasePrice:
          typeof purchasePrice === 'number' && purchasePrice >= 0
            ? Math.round(purchasePrice)
            : undefined,
        unitLabel: cleanBaseUnit,
        baseUnit: cleanBaseUnit,
        unitConversions: cleanConversions,
        variants: (() => {
          const rawVariants = rawBodyObj.variants;
          if (!Array.isArray(rawVariants)) return undefined;
          const normalized = normalizeProductVariants(rawVariants, Math.round(Number(price))).map(
            (v) => ({
              ...v,
              image: v.image
                ? externalizeMediaFieldToDisk(v.image, resolvedMediaDir, 'image') ||
                  v.image
                : undefined,
            })
          );
          return normalized.length > 0 ? normalized : undefined;
        })(),
        stockQty: cleanTrack ? openingQty : 0,
        minStock: Math.max(0, Math.round(Number(minStock ?? store.businessSettings?.lowStockThresholdDefault ?? 5))),
        supplierId: supplierId || undefined,
        trackInventory: cleanTrack,
        category: hydratedCat.category,
        subCategory: hydratedCat.subCategory,
        categoryId: hydratedCat.categoryId,
        subCategoryId: hydratedCat.subCategoryId,
        image: externalizedProductImage || store.image,
        videoUrl: externalizedProductVideo,
        sortOrder: nextSortOrder,
        isFeatured: Boolean(rawBodyObj.isFeatured),
        inStock: !cleanTrack || allowNeg || openingQty > 0,
        isService: store.vendorType === 'craftsman',
      };

      db.products.unshift(product);

      if (cleanTrack && openingQty > 0) {
        const now = new Date().toISOString();
        const mov: StockMovement = {
          id: `stk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          storeId: store.id,
          productId: product.id,
          productTitle: product.title,
          movementType: 'adjustment',
          qtyDelta: openingQty,
          qtyBefore: 0,
          qtyAfter: openingQty,
          unitName: cleanBaseUnit,
          unitQty: openingQty,
          conversionFactor: 1,
          unitCost: product.purchasePrice,
          referenceType: 'manual',
          reason: 'رصيد افتتاحي عند إنشاء الصنف',
          createdByUserId: actor.id,
          createdByName: actor.name,
          createdAt: now,
        };
        db.stockMovements.unshift(mov);
      }

      if (cleanBarcode) {
        db.barcodeCatalog = upsertBarcodeCatalogItem(db.barcodeCatalog, {
          barcode: cleanBarcode,
          title: product.title,
          description: product.description,
          defaultPrice: product.price,
          unitLabel: product.baseUnit || product.unitLabel,
          category: product.category,
          subCategory: product.subCategory,
          categoryId: product.categoryId,
          subCategoryId: product.subCategoryId,
          image: product.image,
          videoUrl: product.videoUrl,
        });
      }

      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'create_product',
        entityType: 'product',
        entityId: product.id,
        summary: `إضافة صنف ${product.title} برصيد افتتاحي ${openingQty} ${cleanBaseUnit}`,
      });
      deps.dispatchNotification?.({
        section: 'storefront',
        eventType: 'new_product',
        kind: 'product:created',
        title: `صنف جديد في ${store.name}`,
        body: `أضاف متجر ${store.name} "${product.title}" بسعر ${product.price.toLocaleString()} ر.ي.`,
        entityType: 'product',
        entityId: product.id,
        storeId: store.id,
        productId: product.id,
        actorUserId: actor.id,
        broadcastToSubscribers: true,
      });
      saveDb();
      res.status(201).json({ product, barcodeCatalog: db.barcodeCatalog });
    });
  });

  app.patch('/api/business/:storeId/products/:productId', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_inventory'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const product = db.products.find(
        (p) => p.id === req.params.productId && p.storeId === store.id
      );
      if (!product) {
        res.status(404).json({ error: 'الصنف غير موجود في هذا المتجر.' });
        return;
      }

      if ('stockQty' in (req.body || {})) {
        res.status(400).json({
          error:
            'يُمنع تعديل رصيد المخزون مباشرة! سجّل حركة مخزون موثقة (شراء، تلف، تسوية، أو جرد).',
        });
        return;
      }

      const {
        title,
        description,
        barcode,
        sku,
        price,
        purchasePrice,
        baseUnit,
        unitConversions,
        variants,
        minStock,
        supplierId,
        categoryId,
        subCategoryId,
        image,
        videoUrl,
      } = req.body as Partial<ProductItem>;

      if (typeof image === 'string' && image.trim().length > 0 && !isValidImagePayload(image)) {
        res.status(400).json({ error: 'صيغة أو حجم صورة الصنف غير صالح.' });
        return;
      }
      if (typeof videoUrl === 'string' && videoUrl.trim().length > 0 && !isValidVideoPayload(videoUrl)) {
        res.status(400).json({ error: 'صيغة أو رابط فيديو الصنف غير صالح.' });
        return;
      }

      const previousPrice = product.price;
      if (title && title.trim().length >= 2) product.title = title.trim();
      if (description !== undefined) product.description = description.trim();
      if (barcode !== undefined) product.barcode = normalizeBarcode(barcode) || undefined;
      if (sku !== undefined) product.sku = sku.trim() || undefined;
      if (typeof price === 'number' && price > 0) product.price = Math.round(price);
      if (typeof purchasePrice === 'number' && purchasePrice >= 0) {
        product.purchasePrice = Math.round(purchasePrice);
      }
      if (baseUnit && baseUnit.trim()) {
        product.baseUnit = baseUnit.trim();
        product.unitLabel = baseUnit.trim();
      }
      if (Array.isArray(unitConversions)) {
        product.unitConversions = unitConversions
          .filter((u) => u && u.unitName?.trim() && Number(u.factorToBase) >= 1)
          .map((u) => ({
            unitName: u.unitName.trim(),
            factorToBase: Math.round(Number(u.factorToBase)),
            salePrice:
              typeof u.salePrice === 'number' && u.salePrice > 0
                ? Math.round(u.salePrice)
                : undefined,
            purchasePrice:
              typeof u.purchasePrice === 'number' && u.purchasePrice >= 0
                ? Math.round(u.purchasePrice)
                : undefined,
            barcode: u.barcode ? normalizeBarcode(u.barcode) : undefined,
          }));
      }
      if (variants !== undefined) {
        const normalized = normalizeProductVariants(variants, product.price).map(
          (v) => ({
            ...v,
            image: v.image
              ? externalizeMediaFieldToDisk(v.image, resolvedMediaDir, 'image') ||
                v.image
              : undefined,
          })
        );
        product.variants = normalized.length > 0 ? normalized : undefined;
      }
      if (typeof minStock === 'number' && minStock >= 0) {
        product.minStock = Math.round(minStock);
      }
      if (supplierId !== undefined) product.supplierId = supplierId || undefined;
      if (image !== undefined) {
        const extImg =
          typeof image === 'string' && image.trim().length > 0
            ? externalizeMediaFieldToDisk(image, resolvedMediaDir, 'image')
            : undefined;
        product.image = extImg || store.image;
      }
      if (videoUrl !== undefined) {
        product.videoUrl =
          typeof videoUrl === 'string' && videoUrl.trim().length > 0
            ? externalizeMediaFieldToDisk(videoUrl, resolvedMediaDir, 'video')
            : undefined;
      }
      const patchExtra = req.body as Partial<ProductItem>;
      if (typeof patchExtra.sortOrder === 'number' && Number.isFinite(patchExtra.sortOrder)) {
        product.sortOrder = Math.max(0, Math.round(patchExtra.sortOrder));
      }
      if (typeof patchExtra.isFeatured === 'boolean') {
        product.isFeatured = patchExtra.isFeatured;
      }
      if (categoryId !== undefined || subCategoryId !== undefined) {
        const hydrated = hydrateItemCategories(db.categories, {
          category: product.category,
          subCategory: product.subCategory,
          categoryId: categoryId ?? product.categoryId,
          subCategoryId: subCategoryId ?? product.subCategoryId,
        });
        product.category = hydrated.category;
        product.subCategory = hydrated.subCategory;
        product.categoryId = hydrated.categoryId;
        product.subCategoryId = hydrated.subCategoryId;
      }

      if (product.barcode) {
        db.barcodeCatalog = upsertBarcodeCatalogItem(db.barcodeCatalog, {
          barcode: product.barcode,
          title: product.title,
          description: product.description,
          defaultPrice: product.price,
          unitLabel: product.baseUnit || product.unitLabel,
          category: product.category,
          subCategory: product.subCategory,
          categoryId: product.categoryId,
          subCategoryId: product.subCategoryId,
          image: product.image,
          videoUrl: product.videoUrl,
        });
      }

      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'update_product',
        entityType: 'product',
        entityId: product.id,
        summary: `تعديل بيانات الصنف ${product.title}`,
      });
      if (product.price !== previousPrice) {
        deps.dispatchNotification?.({
          section: 'storefront',
          eventType: 'price_update',
          kind: 'product:updated',
          title: `تحديث سعر: ${product.title}`,
          body: `تغيّر سعر "${product.title}" في ${store.name} إلى ${product.price.toLocaleString()} ر.ي (كان ${previousPrice.toLocaleString()} ر.ي).`,
          entityType: 'product',
          entityId: product.id,
          storeId: store.id,
          productId: product.id,
          actorUserId: actor.id,
        });
      }
      saveDb();
      res.json({ product, barcodeCatalog: db.barcodeCatalog });
    });
  });

  // Explicit Stock Movement Ledger Entry (damage, adjustment, transfer, purchase, return)
  app.post('/api/business/:storeId/stock-movements', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'adjust_stock'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const {
        productId,
        movementType,
        unitName,
        unitQty,
        direction,
        reason,
        operationId,
      } = req.body as {
        productId?: string;
        movementType?: StockMovementType;
        unitName?: string;
        unitQty?: number;
        direction?: 'in' | 'out';
        reason?: string;
        operationId?: string;
      };

      if (operationId) {
        const dup = db.stockMovements.find(
          (m) => m.storeId === store.id && m.operationId === operationId
        );
        if (dup) {
          const prod = db.products.find((p) => p.id === dup.productId);
          res.json({ movement: dup, product: prod, deduplicated: true });
          return;
        }
      }

      const product = db.products.find(
        (p) => p.id === productId && p.storeId === store.id
      );
      if (!product) {
        res.status(404).json({ error: 'الصنف غير موجود في هذا المتجر.' });
        return;
      }
      if (!movementType || !unitQty || Number(unitQty) <= 0) {
        res.status(400).json({ error: 'يرجى تحديد نوع الحركة والكمية الصحيحة.' });
        return;
      }
      if (!reason || reason.trim().length < 2) {
        res.status(400).json({ error: 'يرجى كتابة سبب الحركة المخزنية للتوثيق.' });
        return;
      }

      const unitInfo = resolveProductUnit(product, unitName);
      const allowNeg = Boolean(store.businessSettings?.allowNegativeStock);
      const cleanQty = Math.round(Number(unitQty));
      const signedOverride =
        movementType === 'adjustment'
          ? (direction === 'out' ? -1 : 1) * cleanQty * unitInfo.factorToBase
          : undefined;

      const applied = applyStockMovementToProduct({
        product,
        movementType,
        unitQty: cleanQty,
        conversionFactor: unitInfo.factorToBase,
        unitName: unitInfo.unitName,
        signedDeltaOverride: signedOverride,
        allowNegativeStock: allowNeg,
        unitCost: product.purchasePrice,
        referenceType: 'manual',
        reason: reason.trim(),
        operationId,
        actorUserId: actor.id,
        actorName: actor.name,
        now: new Date().toISOString(),
      });

      if (!applied.ok) {
        res.status(409).json({ error: applied.error });
        return;
      }

      const wasInStock = product.inStock;
      product.stockQty = applied.nextStockQty;
      product.inStock = applied.nextInStock;
      db.stockMovements.unshift(applied.movement);

      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: `stock_${movementType}`,
        entityType: 'stock',
        entityId: product.id,
        summary: `حركة (${movementType}) على ${product.title}: ${applied.movement.qtyDelta > 0 ? '+' : ''}${applied.movement.qtyDelta} (${reason.trim()})`,
      });
      if (!wasInStock && product.inStock) {
        deps.dispatchNotification?.({
          section: 'storefront',
          eventType: 'price_update',
          kind: 'product:updated',
          title: `توفر الصنف من جديد: ${product.title}`,
          body: `عادت سلعة "${product.title}" للتوفر لدى ${store.name} بسعر ${product.price.toLocaleString()} ر.ي.`,
          entityType: 'product',
          entityId: product.id,
          storeId: store.id,
          productId: product.id,
          actorUserId: actor.id,
        });
      }
      saveDb();
      res.status(201).json({ movement: applied.movement, product });
    });
  });

  // Store-isolated Contacts (Customers & Suppliers)
  app.post('/api/business/:storeId/contacts', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_contacts'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const { contactType, name, phone, companyName, address, taxNumber, creditLimit, notes } =
        req.body as Partial<BusinessContact>;

      if (!name || name.trim().length < 2 || !phone || phone.trim().length < 7) {
        res.status(400).json({ error: 'يرجى إدخال الاسم ورقم الهاتف الصحيح.' });
        return;
      }
      const now = new Date().toISOString();
      const contact: BusinessContact = {
        id: `cnt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        storeId: store.id,
        contactType: contactType || 'customer',
        name: name.trim(),
        phone: phone.trim(),
        companyName: companyName?.trim() || undefined,
        address: address?.trim() || undefined,
        taxNumber: taxNumber?.trim() || undefined,
        creditLimit:
          typeof creditLimit === 'number' && creditLimit >= 0
            ? Math.round(creditLimit)
            : undefined,
        receivableBalance: 0,
        payableBalance: 0,
        notes: notes?.trim() || undefined,
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      db.businessContacts.unshift(contact);
      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'create_contact',
        entityType: 'contact',
        entityId: contact.id,
        summary: `إضافة جهة تعامل (${contact.contactType}): ${contact.name}`,
      });
      saveDb();
      res.status(201).json({ contact });
    });
  });

  app.patch('/api/business/:storeId/contacts/:contactId', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_contacts'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const contact = db.businessContacts.find(
        (c) => c.id === req.params.contactId && c.storeId === store.id
      );
      if (!contact) {
        res.status(404).json({ error: 'جهة التعامل غير موجودة في هذا المتجر.' });
        return;
      }
      const {
        contactType,
        name,
        phone,
        companyName,
        address,
        taxNumber,
        creditLimit,
        notes,
        active,
      } = req.body as Partial<BusinessContact>;

      if (name !== undefined) {
        if (!name.trim() || name.trim().length < 2) {
          res.status(400).json({ error: 'الاسم يجب أن يكون حرفين على الأقل.' });
          return;
        }
        contact.name = name.trim();
      }
      if (phone !== undefined) {
        if (!phone.trim() || phone.trim().length < 7) {
          res.status(400).json({ error: 'رقم الهاتف غير صحيح.' });
          return;
        }
        contact.phone = phone.trim();
      }
      if (contactType) contact.contactType = contactType;
      if (companyName !== undefined) contact.companyName = companyName.trim() || undefined;
      if (address !== undefined) contact.address = address.trim() || undefined;
      if (taxNumber !== undefined) contact.taxNumber = taxNumber.trim() || undefined;
      if (creditLimit !== undefined) {
        contact.creditLimit =
          creditLimit === null || Number.isNaN(Number(creditLimit))
            ? undefined
            : Math.max(0, Math.round(Number(creditLimit)));
      }
      if (notes !== undefined) contact.notes = notes.trim() || undefined;
      if (typeof active === 'boolean') contact.active = active;
      contact.updatedAt = new Date().toISOString();

      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'update_contact',
        entityType: 'contact',
        entityId: contact.id,
        summary: `تحديث بيانات جهة التعامل: ${contact.name}`,
      });
      saveDb();
      res.json({ contact });
    });
  });

  app.post('/api/business/:storeId/contacts/:contactId/settle', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_contacts'
    );
    if (!access) return;

    await withDbLock(async () => {
      const { store, actor, storeRole } = access;
      const contact = db.businessContacts.find(
        (c) => c.id === req.params.contactId && c.storeId === store.id
      );
      if (!contact) {
        res.status(404).json({ error: 'جهة التعامل غير موجودة.' });
        return;
      }

      const { direction, amount, paymentMethod, referenceCode, note, operationId } = req.body as {
        direction?: 'collect' | 'pay';
        amount?: number;
        paymentMethod?: WalletProvider;
        referenceCode?: string;
        note?: string;
        operationId?: string;
      };

      if (operationId) {
        const alreadySettled = db.businessInvoices.some((inv) =>
          inv.storeId === store.id &&
          inv.contactId === contact.id &&
          inv.payments.some((payment) => payment.operationId === operationId)
        );
        if (alreadySettled) {
          const updatedInvoices = db.businessInvoices.filter((inv) =>
            inv.storeId === store.id &&
            inv.contactId === contact.id &&
            inv.payments.some((payment) => payment.operationId === operationId)
          );
          res.json({ contact, updatedInvoices, deduplicated: true });
          return;
        }
      }
      const parsedAmt = Number(amount);
      if (!Number.isFinite(parsedAmt)) {
        res.status(400).json({ error: 'قيمة مبلغ التسوية غير صالحة.' });
        return;
      }
      const cleanAmt = Math.round(parsedAmt);
      const dir = direction || (contact.contactType === 'supplier' ? 'pay' : 'collect');
      const currentBal =
        dir === 'collect' ? contact.receivableBalance : contact.payableBalance;

      if (cleanAmt <= 0 || cleanAmt > currentBal) {
        res.status(400).json({
          error:
            currentBal <= 0
              ? 'لا يوجد رصيد مستحق مفتوح لهذه الجهة في هذا الاتجاه.'
              : `المبلغ يجب أن يكون بين 1 و ${currentBal} ر.ي.`,
        });
        return;
      }

      const targetInvoiceType = dir === 'collect' ? 'sale' : 'purchase';
      const openInvoices = db.businessInvoices
        .filter(
          (inv) =>
            inv.storeId === store.id &&
            inv.contactId === contact.id &&
            inv.invoiceType === targetInvoiceType &&
            inv.dueAmount > 0 &&
            inv.status !== 'cancelled' &&
            inv.status !== 'returned'
        )
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

      const now = new Date().toISOString();
      const method: WalletProvider = paymentMethod || 'cod';
      let remaining = cleanAmt;
      const updatedInvoices: BusinessInvoice[] = [];

      for (const inv of openInvoices) {
        if (remaining <= 0) break;
        const payAmt = Math.min(remaining, inv.dueAmount);
        inv.payments.push({
          id: `bpay-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          operationId,
          amount: payAmt,
          paymentMethod: method,
          referenceCode: referenceCode?.trim() || undefined,
          note: note?.trim() || `تسوية مجمعة لحساب ${contact.name}`,
          recordedByUserId: actor.id,
          recordedByName: actor.name,
          createdAt: now,
        });
        const paidMinor =
          parseMoneyToMinor(inv.paidAmount) + parseMoneyToMinor(payAmt);
        const dueMinor = parseMoneyToMinor(inv.grandTotal) - paidMinor;
        inv.paidAmount = minorToYerInt(paidMinor);
        inv.dueAmount = Math.max(0, minorToYerInt(dueMinor));
        inv.status = inv.dueAmount === 0 ? 'paid' : 'partial';
        inv.updatedAt = now;
        updatedInvoices.push(inv);
        remaining -= payAmt;
      }

      if (dir === 'collect') {
        contact.receivableBalance = Math.max(
          0,
          minorToYerInt(
            parseMoneyToMinor(contact.receivableBalance) - parseMoneyToMinor(cleanAmt)
          )
        );
      } else {
        contact.payableBalance = Math.max(
          0,
          minorToYerInt(
            parseMoneyToMinor(contact.payableBalance) - parseMoneyToMinor(cleanAmt)
          )
        );
      }
      contact.updatedAt = now;

      const cashCode = method === 'cod' ? '1010' : '1020';
      if (dir === 'collect') {
        postAccountEntry({
          storeId: store.id,
          accountCode: cashCode,
          direction: 'debit',
          amount: cleanAmt,
          sourceType: 'invoice_payment',
          sourceId: contact.id,
          description: `تحصيل دفعة حساب عميل: ${contact.name}`,
          actor,
          now,
        });
        postAccountEntry({
          storeId: store.id,
          accountCode: '1200',
          direction: 'credit',
          amount: cleanAmt,
          sourceType: 'invoice_payment',
          sourceId: contact.id,
          description: `تخفيض ذمة عميل: ${contact.name}`,
          actor,
          now,
        });
      } else {
        postAccountEntry({
          storeId: store.id,
          accountCode: '2010',
          direction: 'debit',
          amount: cleanAmt,
          sourceType: 'invoice_payment',
          sourceId: contact.id,
          description: `سداد مستحق مورد: ${contact.name}`,
          actor,
          now,
        });
        postAccountEntry({
          storeId: store.id,
          accountCode: cashCode,
          direction: 'credit',
          amount: cleanAmt,
          sourceType: 'invoice_payment',
          sourceId: contact.id,
          description: `صرف لمورد: ${contact.name}`,
          actor,
          now,
        });
      }

      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: dir === 'collect' ? 'settle_receivable' : 'settle_payable',
        entityType: 'contact',
        entityId: contact.id,
        summary: `${dir === 'collect' ? 'تحصيل' : 'سداد'} مبلغ ${cleanAmt} ر.ي لحساب ${contact.name}`,
        amountImpact: dir === 'collect' ? cleanAmt : -cleanAmt,
      });
      await saveDb();
      res.json({ contact, updatedInvoices });
    });
  });

  app.post('/api/business/:storeId/contacts/import', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'import_export_data'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const { csvText } = req.body as { csvText?: string };
      const validated = validateImportedContactsCsv(csvText || '');
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }
      const now = new Date().toISOString();
      const created: BusinessContact[] = [];
      for (const item of validated.contacts) {
        const c: BusinessContact = {
          id: `cnt-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
          storeId: store.id,
          contactType: item.contactType,
          name: item.name,
          phone: item.phone,
          companyName: item.companyName,
          address: item.address,
          receivableBalance: 0,
          payableBalance: 0,
          active: true,
          createdAt: now,
          updatedAt: now,
        };
        db.businessContacts.unshift(c);
        created.push(c);
      }
      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'import_contacts',
        entityType: 'contact',
        entityId: store.id,
        summary: `استيراد ${created.length} سجل عملاء/موردين بعد التحقق من الملف`,
      });
      saveDb();
      res.status(201).json({ importedCount: created.length, contacts: created });
    });
  });

  app.get('/api/business/:storeId/contacts/export', (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'import_export_data'
    );
    if (!access) return;
    const rows = db.businessContacts.filter((c) => c.storeId === access.store.id);
    const header = ['name', 'phone', 'type', 'company', 'address', 'receivable', 'payable'];
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [
          escapeCsvCell(r.name),
          escapeCsvCell(r.phone),
          escapeCsvCell(r.contactType),
          escapeCsvCell(r.companyName || ''),
          escapeCsvCell(r.address || ''),
          escapeCsvCell(r.receivableBalance),
          escapeCsvCell(r.payableBalance),
        ].join(',')
      ),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.send('\uFEFF' + lines.join('\n'));
  });

  // Create Atomic Sales / Purchase Invoice (also used by POS & Offline Sync)
  app.post('/api/business/:storeId/invoices', async (req, res) => {
    const reqType = (req.body?.invoiceType as 'sale' | 'purchase') || 'sale';
    const requiredPerm: StorePermissionKey =
      reqType === 'purchase' ? 'manage_purchase_invoices' : 'manage_sales_invoices';

    const access = resolveStoreAccess(req, res, req.params.storeId, requiredPerm);
    if (!access) return;

    await withDbLock(async () => {
      const { store, actor, storeRole } = access;
      const {
        invoiceType = 'sale',
        contactId,
        contactName,
        contactPhone,
        items,
        invoiceDiscount,
        extraFee,
        paidAmount,
        paymentMethod,
        dueDate,
        notes,
        operationId,
      } = req.body as {
        invoiceType?: 'sale' | 'purchase';
        contactId?: string;
        contactName?: string;
        contactPhone?: string;
        items?: {
          productId: string;
          unitName?: string;
          qty: number;
          unitPrice?: number;
          allowPriceOverride?: boolean;
          discount?: number;
        }[];
        invoiceDiscount?: number;
        extraFee?: number;
        paidAmount?: number;
        paymentMethod?: WalletProvider;
        dueDate?: string;
        notes?: string;
        operationId?: string;
      };

      if (invoiceType !== 'sale' && invoiceType !== 'purchase') {
        res.status(400).json({ error: 'نوع الفاتورة يجب أن يكون بيع أو شراء.' });
        return;
      }

      if (operationId) {
        const existingInv = db.businessInvoices.find(
          (i) => i.storeId === store.id && i.operationId === operationId
        );
        if (existingInv) {
          res.json({ invoice: existingInv, deduplicated: true });
          return;
        }
      }

      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'أضف صنفاً واحداً على الأقل للفاتورة.' });
        return;
      }

      let resolvedContact: BusinessContact | undefined;
      if (contactId) {
        resolvedContact = db.businessContacts.find(
          (c) => c.id === contactId && c.storeId === store.id
        );
        if (!resolvedContact) {
          res.status(403).json({ error: 'جهة التعامل المحددة غير تابعة لهذا المتجر.' });
          return;
        }
      }

      const allowNeg = Boolean(store.businessSettings?.allowNegativeStock);
      const calcInputs: Parameters<typeof calculateBusinessInvoiceTotals>[0]['items'] =
        [];
      const stockStaging: {
        product: ProductItem;
        unitName: string;
        factor: number;
        qty: number;
        unitPrice: number;
      }[] = [];

      // Validate all items & stock BEFORE mutating any balances (atomic rollback safety!)
      const simulatedStockDelta = new Map<string, number>();

      for (let idx = 0; idx < items.length; idx += 1) {
        const rawItem = items[idx] as {
          productId?: string;
          isCustomItem?: boolean;
          title?: string;
          unitName?: string;
          qty?: number;
          unitPrice?: number;
          allowPriceOverride?: boolean;
          discount?: number;
          expiryDate?: string;
        };
        const cleanExpiry =
          typeof rawItem.expiryDate === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(rawItem.expiryDate.trim())
            ? rawItem.expiryDate.trim()
            : undefined;

        if (rawItem.isCustomItem) {
          const customTitle = (rawItem.title || '').trim();
          const parsedCustomQty = Number(rawItem.qty);
          const parsedCustomDiscount = Number(rawItem.discount ?? 0);
          if (
            !Number.isFinite(parsedCustomQty) ||
            parsedCustomQty <= 0 ||
            parsedCustomQty > 100000 ||
            !Number.isFinite(parsedCustomDiscount) ||
            parsedCustomDiscount < 0
          ) {
            res.status(400).json({
              error: `الكمية أو الخصم غير صالح في السطر رقم ${idx + 1}.`,
            });
            return;
          }
          const cleanQty = Math.round(parsedCustomQty * 1000) / 1000;
          if (cleanQty <= 0) {
            res.status(400).json({
              error: `الكمية يجب أن تكون أكبر من صفر في السطر رقم ${idx + 1}.`,
            });
            return;
          }
          const cleanUnitPrice = Math.round(Number(rawItem.unitPrice));
          if (!customTitle || !Number.isFinite(cleanUnitPrice) || cleanUnitPrice < 0 || cleanUnitPrice > 100_000_000) {
            res.status(400).json({
              error: `يرجى إدخال اسم البند الحر وسعره بشكل صحيح في السطر رقم ${idx + 1}.`,
            });
            return;
          }
          const customUnit = (rawItem.unitName || 'بند').trim() || 'بند';
          calcInputs.push({
            productId: rawItem.productId?.trim() || `custom-${Date.now()}-${idx}`,
            title: customTitle,
            isCustomItem: true,
            unitName: customUnit,
            conversionFactor: 1,
            qty: cleanQty,
            unitPrice: cleanUnitPrice,
            discount: Math.round(parsedCustomDiscount),
            ...(cleanExpiry ? { expiryDate: cleanExpiry } : {}),
          });
          continue;
        }

        const product = db.products.find(
          (p) => p.id === rawItem.productId && p.storeId === store.id
        );
        if (!product) {
          res.status(400).json({
            error: 'أحد الأصناف المختارة غير موجود ضمن أصناف هذا المتجر. يمكنك استخدام «بند حر» للبند غير المسجل.',
          });
          return;
        }
        const parsedQty = Number(rawItem.qty);
        const parsedDiscount = Number(rawItem.discount ?? 0);
        if (
          !Number.isFinite(parsedQty) ||
          parsedQty <= 0 ||
          parsedQty > 100000 ||
          !Number.isFinite(parsedDiscount) ||
          parsedDiscount < 0
        ) {
          res.status(400).json({
            error: `الكمية أو الخصم غير صالح للصنف (${product.title}).`,
          });
          return;
        }
        const cleanQty = Math.round(parsedQty * 1000) / 1000;
        if (cleanQty <= 0) {
          res.status(400).json({
            error: `الكمية يجب أن تكون أكبر من صفر للصنف (${product.title}).`,
          });
          return;
        }
        const unitInfo = resolveProductUnit(product, rawItem.unitName);
        const baseQty = Math.round(cleanQty * unitInfo.factorToBase * 1000) / 1000;

        // Server-authoritative pricing:
        // - Purchase invoices accept validated supplier unit cost.
        // - Sales invoices enforce catalog unitInfo.salePrice by default to prevent
        //   client price tampering; explicit negotiated override requires
        //   allowPriceOverride === true and owner/manager/accountant role.
        const hasValidPriceInput =
          typeof rawItem.unitPrice === 'number' &&
          Number.isFinite(rawItem.unitPrice) &&
          rawItem.unitPrice >= 0 &&
          rawItem.unitPrice <= 100_000_000;
        const canOverrideSalePrice =
          rawItem.allowPriceOverride === true &&
          (storeRole === 'owner' ||
            storeRole === 'manager' ||
            storeRole === 'accountant');
        const serverUnitPrice =
          invoiceType === 'purchase'
            ? hasValidPriceInput
              ? Math.round(rawItem.unitPrice as number)
              : unitInfo.purchasePrice || unitInfo.salePrice
            : hasValidPriceInput && canOverrideSalePrice
              ? Math.round(rawItem.unitPrice as number)
              : unitInfo.salePrice;

        if (
          invoiceType === 'sale' &&
          product.trackInventory !== false &&
          !product.isService
        ) {
          const prevDelta = simulatedStockDelta.get(product.id) || 0;
          const currentStock = Math.round((product.stockQty ?? 0) * 1000) / 1000;
          const projected = Math.round((currentStock + prevDelta - baseQty) * 1000) / 1000;
          if (projected < 0 && !allowNeg) {
            res.status(409).json({
              error: `الكمية المطلوبة من (${product.title}) غير متوفرة في المخزون (المتاح: ${currentStock} ${product.baseUnit || product.unitLabel}).`,
            });
            return;
          }
          simulatedStockDelta.set(product.id, prevDelta - baseQty);
        }

        calcInputs.push({
          productId: product.id,
          title: product.title,
          barcode: product.barcode,
          isCustomItem: false,
          unitName: unitInfo.unitName,
          conversionFactor: unitInfo.factorToBase,
          qty: cleanQty,
          unitPrice: serverUnitPrice,
          discount: Math.max(0, Math.round(Number(rawItem.discount) || 0)),
          ...(cleanExpiry ? { expiryDate: cleanExpiry } : {}),
        });
        if (product.trackInventory !== false && !product.isService) {
          stockStaging.push({
            product,
            unitName: unitInfo.unitName,
            factor: unitInfo.factorToBase,
            qty: cleanQty,
            unitPrice: serverUnitPrice,
          });
        }
      }

      const taxRateBps = store.businessSettings?.taxRateBps ?? 0;
      const defaultFee = store.businessSettings?.defaultInvoiceFee ?? 0;

      const safeDiscount = Number(invoiceDiscount ?? 0);
      const safeExtraFee = extraFee !== undefined ? Number(extraFee) : defaultFee;
      if (
        !Number.isFinite(safeDiscount) ||
        safeDiscount < 0 ||
        !Number.isFinite(safeExtraFee) ||
        safeExtraFee < 0
      ) {
        res.status(400).json({ error: 'قيمة الخصم أو الرسوم الإضافية غير صالحة.' });
        return;
      }

      // Preliminary total to resolve default paidAmount when omitted
      const prelim = calculateBusinessInvoiceTotals({
        items: calcInputs,
        invoiceDiscount: safeDiscount,
        taxRateBps,
        extraFee: safeExtraFee,
        paidAmount: paidAmount !== undefined ? 0 : 999999999,
      });

      let actualPaid = prelim.grandTotal;
      if (paidAmount !== undefined) {
        const parsedPaid = Number(paidAmount);
        if (!Number.isFinite(parsedPaid) || parsedPaid < 0) {
          res.status(400).json({ error: 'المبلغ المدفوع غير صالح.' });
          return;
        }
        actualPaid = Math.min(prelim.grandTotal, Math.round(parsedPaid));
      }

      const totals = calculateBusinessInvoiceTotals({
        items: calcInputs,
        invoiceDiscount: safeDiscount,
        taxRateBps,
        extraFee: safeExtraFee,
        paidAmount: actualPaid,
      });

      const now = new Date().toISOString();
      const prefix =
        invoiceType === 'purchase'
          ? 'PUR'
          : store.businessSettings?.invoicePrefix || 'INV';
      const invoiceNumber = nextStoreInvoiceNumber(store, prefix);
      const method: WalletProvider = paymentMethod || 'cod';
      const invId = `binv-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

      const payments: BusinessInvoicePayment[] =
        totals.paidAmount > 0
          ? [
              {
                id: `bpay-${Date.now()}`,
                amount: totals.paidAmount,
                paymentMethod: method,
                note: 'دفعة عند إنشاء الفاتورة',
                recordedByUserId: actor.id,
                recordedByName: actor.name,
                createdAt: now,
              },
            ]
          : [];

      const invoice: BusinessInvoice = {
        id: invId,
        storeId: store.id,
        invoiceNumber,
        invoiceType,
        contactId: resolvedContact?.id,
        contactName:
          resolvedContact?.name ||
          (contactName && contactName.trim()) ||
          (invoiceType === 'purchase' ? 'مورد نقدي' : 'عميل نقدي'),
        contactPhone: resolvedContact?.phone || contactPhone?.trim() || undefined,
        items: totals.items,
        subtotal: totals.subtotal,
        discountTotal: totals.discountTotal,
        taxRateBps: totals.taxRateBps,
        taxAmount: totals.taxAmount,
        extraFee: totals.extraFee,
        grandTotal: totals.grandTotal,
        paidAmount: totals.paidAmount,
        dueAmount: totals.dueAmount,
        paymentMethod: method,
        dueDate: dueDate || undefined,
        status: totals.status,
        notes: notes?.trim() || undefined,
        operationId,
        payments,
        createdByUserId: actor.id,
        createdByName: actor.name,
        createdAt: now,
        updatedAt: now,
      };

      // Commit stock movements
      for (const st of stockStaging) {
        const applied = applyStockMovementToProduct({
          product: st.product,
          movementType: invoiceType === 'purchase' ? 'purchase' : 'sale',
          unitQty: st.qty,
          conversionFactor: st.factor,
          unitName: st.unitName,
          allowNegativeStock: allowNeg,
          unitCost: invoiceType === 'purchase' ? st.unitPrice : st.product.purchasePrice,
          referenceType: 'invoice',
          referenceId: invoice.id,
          reason: `فاتورة ${invoiceType === 'purchase' ? 'شراء' : 'بيع'} رقم ${invoiceNumber}`,
          operationId: operationId ? `${operationId}-${st.product.id}` : undefined,
          actorUserId: actor.id,
          actorName: actor.name,
          now,
        });
        if (!applied.ok) {
          res.status(409).json({ error: applied.error });
          return;
        }
        st.product.stockQty = applied.nextStockQty;
        st.product.inStock = applied.nextInStock;
        if (invoiceType === 'purchase' && st.factor === 1 && st.unitPrice >= 0) {
          st.product.purchasePrice = st.unitPrice;
        }
        db.stockMovements.unshift(applied.movement);
      }

      // Update contact receivable / payable balances using integer minor math
      if (resolvedContact && totals.dueAmount > 0) {
        if (invoiceType === 'sale') {
          resolvedContact.receivableBalance = minorToYerInt(
            parseMoneyToMinor(resolvedContact.receivableBalance) +
              parseMoneyToMinor(totals.dueAmount)
          );
        } else {
          resolvedContact.payableBalance = minorToYerInt(
            parseMoneyToMinor(resolvedContact.payableBalance) +
              parseMoneyToMinor(totals.dueAmount)
          );
        }
        resolvedContact.updatedAt = now;
      }

      // Post accounting entries
      const cashAccCode = method === 'cod' ? '1010' : '1020';
      if (invoiceType === 'sale') {
        postAccountEntry({
          storeId: store.id,
          accountCode: cashAccCode,
          direction: 'debit',
          amount: totals.paidAmount,
          sourceType: 'invoice',
          sourceId: invoice.id,
          description: `تحصيل فاتورة بيع ${invoiceNumber}`,
          actor,
          now,
        });
        postAccountEntry({
          storeId: store.id,
          accountCode: '1200',
          direction: 'debit',
          amount: totals.dueAmount,
          sourceType: 'invoice',
          sourceId: invoice.id,
          description: `ذمم آجل فاتورة بيع ${invoiceNumber}`,
          actor,
          now,
        });
        const netRevenueCredit = Math.max(0, totals.grandTotal - (totals.taxAmount || 0));
        postAccountEntry({
          storeId: store.id,
          accountCode: '4010',
          direction: 'credit',
          amount: netRevenueCredit,
          sourceType: 'invoice',
          sourceId: invoice.id,
          description: `إيراد فاتورة بيع ${invoiceNumber}`,
          actor,
          now,
        });
        if ((totals.taxAmount || 0) > 0) {
          postAccountEntry({
            storeId: store.id,
            accountCode: '2200',
            direction: 'credit',
            amount: totals.taxAmount,
            sourceType: 'invoice',
            sourceId: invoice.id,
            description: `ضريبة مبيعات فاتورة ${invoiceNumber}`,
            actor,
            now,
          });
        }
      } else {
        postAccountEntry({
          storeId: store.id,
          accountCode: '5010',
          direction: 'debit',
          amount: totals.grandTotal,
          sourceType: 'invoice',
          sourceId: invoice.id,
          description: `مشتريات فاتورة ${invoiceNumber}`,
          actor,
          now,
        });
        postAccountEntry({
          storeId: store.id,
          accountCode: cashAccCode,
          direction: 'credit',
          amount: totals.paidAmount,
          sourceType: 'invoice',
          sourceId: invoice.id,
          description: `سداد فاتورة شراء ${invoiceNumber}`,
          actor,
          now,
        });
        postAccountEntry({
          storeId: store.id,
          accountCode: '2010',
          direction: 'credit',
          amount: totals.dueAmount,
          sourceType: 'invoice',
          sourceId: invoice.id,
          description: `مستحق مورد فاتورة شراء ${invoiceNumber}`,
          actor,
          now,
        });
      }

      db.businessInvoices.unshift(invoice);
      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: `create_${invoiceType}_invoice`,
        entityType: 'invoice',
        entityId: invoice.id,
        summary: `إصدار فاتورة ${invoiceNumber} (${invoice.contactName}) بإجمالي ${invoice.grandTotal} ر.ي`,
        amountImpact: invoice.grandTotal,
      });
      await saveDb();
      res.status(201).json({ invoice });
    });
  });

  // Forbid silent edit/delete of finalized invoices!
  app.patch('/api/business/:storeId/invoices/:invoiceId', (req, res) => {
    const access = resolveStoreAccess(req, res, req.params.storeId);
    if (!access) return;
    res.status(405).json({
      error:
        'لا يُسمح بتعديل الفاتورة النهائية بصمت! يمكنك تسجيل دفعة تحصيل أو إصدار إشعار دائن / مرتجع مرتبط بالفاتورة.',
    });
  });

  // Record installment / payment on an existing due/partial invoice
  app.post('/api/business/:storeId/invoices/:invoiceId/payments', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole, permissions } = access;
      const invoice = db.businessInvoices.find(
        (i) => i.id === req.params.invoiceId && i.storeId === store.id
      );
      if (!invoice) {
        res.status(404).json({ error: 'الفاتورة غير موجودة.' });
        return;
      }
      const neededPerm: StorePermissionKey =
        invoice.invoiceType === 'purchase'
          ? 'manage_purchase_invoices'
          : 'manage_sales_invoices';
      if (
        storeRole !== 'owner' &&
        storeRole !== 'platform_admin' &&
        !permissions.includes(neededPerm)
      ) {
        res.status(403).json({
          error: `لا تملك صلاحية المتجر المطلوبة (${neededPerm}).`,
        });
        return;
      }
      if (invoice.status === 'cancelled' || invoice.status === 'returned') {
        res.status(400).json({ error: 'لا يمكن سداد فاتورة ملغاة أو مرتجعة بالكامل.' });
        return;
      }
      if (invoice.dueAmount <= 0) {
        res.status(400).json({ error: 'هذه الفاتورة مسددة بالكامل بالفعل.' });
        return;
      }

      const { amount, paymentMethod, referenceCode, note, operationId } = req.body as {
        amount?: number;
        paymentMethod?: WalletProvider;
        referenceCode?: string;
        note?: string;
        operationId?: string;
      };
      const cleanOpId = operationId?.trim();
      if (cleanOpId && invoice.payments.some((p) => p.operationId === cleanOpId)) {
        res.json({ invoice, deduplicated: true });
        return;
      }
      const parsedAmt = Number(amount);
      if (!Number.isFinite(parsedAmt)) {
        res.status(400).json({ error: 'مبلغ الدفعة غير صالح.' });
        return;
      }
      const cleanAmt = Math.round(parsedAmt);
      if (cleanAmt <= 0 || cleanAmt > invoice.dueAmount) {
        res.status(400).json({
          error: `مبلغ الدفعة يجب أن يكون بين 1 و ${invoice.dueAmount} ر.ي.`,
        });
        return;
      }

      const now = new Date().toISOString();
      const method: WalletProvider = paymentMethod || 'cod';
      invoice.payments.push({
        id: `bpay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        operationId: cleanOpId || undefined,
        amount: cleanAmt,
        paymentMethod: method,
        referenceCode: referenceCode?.trim() || undefined,
        note: note?.trim() || undefined,
        recordedByUserId: actor.id,
        recordedByName: actor.name,
        createdAt: now,
      });

      const paidMinor =
        parseMoneyToMinor(invoice.paidAmount) + parseMoneyToMinor(cleanAmt);
      const dueMinor = parseMoneyToMinor(invoice.grandTotal) - paidMinor;
      invoice.paidAmount = minorToYerInt(paidMinor);
      invoice.dueAmount = Math.max(0, minorToYerInt(dueMinor));
      invoice.status = invoice.dueAmount === 0 ? 'paid' : 'partial';
      invoice.updatedAt = now;

      if (invoice.contactId) {
        const contact = db.businessContacts.find(
          (c) => c.id === invoice.contactId && c.storeId === store.id
        );
        if (contact) {
          if (invoice.invoiceType === 'sale') {
            contact.receivableBalance = Math.max(
              0,
              minorToYerInt(
                parseMoneyToMinor(contact.receivableBalance) -
                  parseMoneyToMinor(cleanAmt)
              )
            );
          } else if (invoice.invoiceType === 'purchase') {
            contact.payableBalance = Math.max(
              0,
              minorToYerInt(
                parseMoneyToMinor(contact.payableBalance) -
                  parseMoneyToMinor(cleanAmt)
              )
            );
          }
          contact.updatedAt = now;
        }
      }

      const cashCode = method === 'cod' ? '1010' : '1020';
      if (invoice.invoiceType === 'sale') {
        postAccountEntry({
          storeId: store.id,
          accountCode: cashCode,
          direction: 'debit',
          amount: cleanAmt,
          sourceType: 'invoice_payment',
          sourceId: invoice.id,
          description: `تحصيل دفعة فاتورة ${invoice.invoiceNumber}`,
          actor,
          now,
        });
        postAccountEntry({
          storeId: store.id,
          accountCode: '1200',
          direction: 'credit',
          amount: cleanAmt,
          sourceType: 'invoice_payment',
          sourceId: invoice.id,
          description: `سداد ذمة فاتورة ${invoice.invoiceNumber}`,
          actor,
          now,
        });
      } else if (invoice.invoiceType === 'purchase') {
        postAccountEntry({
          storeId: store.id,
          accountCode: '2010',
          direction: 'debit',
          amount: cleanAmt,
          sourceType: 'invoice_payment',
          sourceId: invoice.id,
          description: `سداد مستحق مورد فاتورة ${invoice.invoiceNumber}`,
          actor,
          now,
        });
        postAccountEntry({
          storeId: store.id,
          accountCode: cashCode,
          direction: 'credit',
          amount: cleanAmt,
          sourceType: 'invoice_payment',
          sourceId: invoice.id,
          description: `دفع لمورد فاتورة ${invoice.invoiceNumber}`,
          actor,
          now,
        });
      }

      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'invoice_payment',
        entityType: 'invoice',
        entityId: invoice.id,
        summary: `تسجيل دفعة ${cleanAmt} ر.ي على الفاتورة ${invoice.invoiceNumber}`,
        amountImpact: cleanAmt,
      });
      saveDb();
      res.json({ invoice });
    });
  });

  // Issue Linked Credit Note / Return (Never silently alters original invoice!)
  app.post('/api/business/:storeId/invoices/:invoiceId/return', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'return_credit_note'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const orig = db.businessInvoices.find(
        (i) => i.id === req.params.invoiceId && i.storeId === store.id
      );
      if (!orig) {
        res.status(404).json({ error: 'الفاتورة الأصلية غير موجودة.' });
        return;
      }
      if (orig.invoiceType !== 'sale' && orig.invoiceType !== 'purchase') {
        res.status(400).json({ error: 'لا يمكن عمل مرتجع لإشعار دائن مسبق.' });
        return;
      }

      const { reason, operationId } = req.body as { reason?: string; operationId?: string };

      if (operationId) {
        const duplicateNote = db.businessInvoices.find((inv) =>
          inv.storeId === store.id &&
          inv.originalInvoiceId === orig.id &&
          inv.operationId === operationId
        );
        if (duplicateNote) {
          res.json({ invoice: duplicateNote, deduplicated: true });
          return;
        }
      }

      if (orig.status === 'returned' || orig.status === 'cancelled') {
        res.status(400).json({ error: 'تم إرجاع أو إلغاء هذه الفاتورة مسبقاً.' });
        return;
      }

      const now = new Date().toISOString();
      const cnType = orig.invoiceType === 'sale' ? 'credit_note' : 'return_purchase';
      const cnNumber = nextStoreInvoiceNumber(
        store,
        orig.invoiceType === 'sale' ? 'CN' : 'RPR'
      );
      const allowNeg = Boolean(store.businessSettings?.allowNegativeStock);

      // Reverse stock movements via 'return' (or 'adjustment' out for purchase return)
      for (const item of orig.items) {
        const product = db.products.find(
          (p) => p.id === item.productId && p.storeId === store.id
        );
        if (!product) continue;
        const delta =
          orig.invoiceType === 'sale'
            ? item.baseQty
            : -item.baseQty;
        const applied = applyStockMovementToProduct({
          product,
          movementType: 'return',
          unitQty: item.qty,
          conversionFactor: item.conversionFactor,
          unitName: item.unitName,
          signedDeltaOverride: delta,
          allowNegativeStock: allowNeg,
          referenceType: 'invoice',
          referenceId: orig.id,
          reason: `مرتجع فاتورة ${orig.invoiceNumber} (${cnNumber}): ${reason?.trim() || 'إشعار دائن'}`,
          actorUserId: actor.id,
          actorName: actor.name,
          now,
        });
        if (!applied.ok) {
          res.status(409).json({ error: applied.error });
          return;
        }
        product.stockQty = applied.nextStockQty;
        product.inStock = applied.nextInStock;
        db.stockMovements.unshift(applied.movement);
      }

      const creditNote: BusinessInvoice = {
        id: `binv-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        storeId: store.id,
        invoiceNumber: cnNumber,
        invoiceType: cnType,
        originalInvoiceId: orig.id,
        contactId: orig.contactId,
        contactName: orig.contactName,
        contactPhone: orig.contactPhone,
        items: structuredClone(orig.items),
        subtotal: orig.subtotal,
        discountTotal: orig.discountTotal,
        taxRateBps: orig.taxRateBps,
        taxAmount: orig.taxAmount,
        extraFee: orig.extraFee,
        grandTotal: orig.grandTotal,
        paidAmount: orig.paidAmount,
        dueAmount: 0,
        paymentMethod: orig.paymentMethod,
        status: 'returned',
        notes: reason?.trim() || `إشعار دائن / مرتجع مرتبط بالفاتورة ${orig.invoiceNumber}`,
        operationId,
        payments: [],
        createdByUserId: actor.id,
        createdByName: actor.name,
        createdAt: now,
        updatedAt: now,
      };

      orig.status = 'returned';
      orig.updatedAt = now;

      if (orig.contactId && orig.dueAmount > 0) {
        const contact = db.businessContacts.find(
          (c) => c.id === orig.contactId && c.storeId === store.id
        );
        if (contact) {
          if (orig.invoiceType === 'sale') {
            contact.receivableBalance = Math.max(
              0,
              minorToYerInt(
                parseMoneyToMinor(contact.receivableBalance) -
                  parseMoneyToMinor(orig.dueAmount)
              )
            );
          } else {
            contact.payableBalance = Math.max(
              0,
              minorToYerInt(
                parseMoneyToMinor(contact.payableBalance) -
                  parseMoneyToMinor(orig.dueAmount)
              )
            );
          }
          contact.updatedAt = now;
        }
      }

      // Reverse accounting ledger entries cleanly (double-entry balanced)
      const origCashCode = orig.paymentMethod === 'cod' ? '1010' : '1020';
      if (orig.invoiceType === 'sale') {
        const netRevenueDebit = Math.max(0, orig.grandTotal - (orig.taxAmount || 0));
        postAccountEntry({
          storeId: store.id,
          accountCode: '4010',
          direction: 'debit',
          amount: netRevenueDebit,
          sourceType: 'credit_note',
          sourceId: creditNote.id,
          description: `عكس إيراد بمرتجع ${cnNumber} للفاتورة ${orig.invoiceNumber}`,
          actor,
          now,
        });
        if ((orig.taxAmount || 0) > 0) {
          postAccountEntry({
            storeId: store.id,
            accountCode: '2200',
            direction: 'debit',
            amount: orig.taxAmount,
            sourceType: 'credit_note',
            sourceId: creditNote.id,
            description: `عكس ضريبة مبيعات بمرتجع ${cnNumber}`,
            actor,
            now,
          });
        }
        if (orig.dueAmount > 0) {
          postAccountEntry({
            storeId: store.id,
            accountCode: '1200',
            direction: 'credit',
            amount: orig.dueAmount,
            sourceType: 'credit_note',
            sourceId: creditNote.id,
            description: `إسقاط ذمة بمرتجع ${cnNumber}`,
            actor,
            now,
          });
        }
        if (orig.paidAmount > 0) {
          postAccountEntry({
            storeId: store.id,
            accountCode: origCashCode,
            direction: 'credit',
            amount: orig.paidAmount,
            sourceType: 'credit_note',
            sourceId: creditNote.id,
            description: `رد مبلغ مدفوع بمرتجع ${cnNumber}`,
            actor,
            now,
          });
        }
      } else {
        if (orig.dueAmount > 0) {
          postAccountEntry({
            storeId: store.id,
            accountCode: '2010',
            direction: 'debit',
            amount: orig.dueAmount,
            sourceType: 'credit_note',
            sourceId: creditNote.id,
            description: `تخفيض مستحق مورد بمرتجع شراء ${cnNumber}`,
            actor,
            now,
          });
        }
        if (orig.paidAmount > 0) {
          postAccountEntry({
            storeId: store.id,
            accountCode: origCashCode,
            direction: 'debit',
            amount: orig.paidAmount,
            sourceType: 'credit_note',
            sourceId: creditNote.id,
            description: `استرداد نقدي من مورد لمرتجع شراء ${cnNumber}`,
            actor,
            now,
          });
        }
        postAccountEntry({
          storeId: store.id,
          accountCode: '5010',
          direction: 'credit',
          amount: orig.grandTotal,
          sourceType: 'credit_note',
          sourceId: creditNote.id,
          description: `عكس مشتريات بمرتجع ${cnNumber} للفاتورة ${orig.invoiceNumber}`,
          actor,
          now,
        });
      }

      db.businessInvoices.unshift(creditNote);
      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'create_credit_note',
        entityType: 'invoice',
        entityId: creditNote.id,
        summary: `إصدار ${cnNumber} كمرتجع مرتبط بالفاتورة ${orig.invoiceNumber}`,
        amountImpact: -creditNote.grandTotal,
      });
      saveDb();
      res.status(201).json({ creditNote, originalInvoice: orig });
    });
  });

  // Stocktake Sessions
  app.post('/api/business/:storeId/stocktakes', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_stocktake'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const { counts, notes, approveImmediately, operationId } = req.body as {
        counts?: { productId: string; actualQty: number; reason?: string }[];
        notes?: string;
        approveImmediately?: boolean;
        operationId?: string;
      };

      if (operationId) {
        const dup = db.stocktakeSessions.find(
          (s) => s.storeId === store.id && s.operationId === operationId
        );
        if (dup) {
          res.json({ session: dup, deduplicated: true });
          return;
        }
      }

      if (!Array.isArray(counts) || counts.length === 0) {
        res.status(400).json({ error: 'أدخل جرد صنف واحد على الأقل.' });
        return;
      }

      const storeProducts = db.products.filter((p) => p.storeId === store.id);
      const items = buildStocktakeItems(storeProducts, counts);
      if (items.length === 0) {
        res.status(400).json({ error: 'لا توجد أصناف مخزنية صالحة في الجرد.' });
        return;
      }

      const now = new Date().toISOString();
      const countForNum =
        db.stocktakeSessions.filter((s) => s.storeId === store.id).length + 1;
      const session: StocktakeSession = {
        id: `stks-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        storeId: store.id,
        sessionNumber: `STK-${String(countForNum).padStart(4, '0')}`,
        status: approveImmediately ? 'approved' : 'draft',
        notes: notes?.trim() || undefined,
        items,
        createdByUserId: actor.id,
        createdByName: actor.name,
        approvedByUserId: approveImmediately ? actor.id : undefined,
        approvedByName: approveImmediately ? actor.name : undefined,
        approvedAt: approveImmediately ? now : undefined,
        operationId,
        createdAt: now,
      };

      if (approveImmediately) {
        const allowNeg = Boolean(store.businessSettings?.allowNegativeStock);
        for (const row of items) {
          if (row.varianceQty === 0) continue;
          const product = db.products.find(
            (p) => p.id === row.productId && p.storeId === store.id
          );
          if (!product) continue;
          const applied = applyStockMovementToProduct({
            product,
            movementType: 'stocktake',
            unitQty: Math.abs(row.varianceQty),
            conversionFactor: 1,
            unitName: row.baseUnit,
            signedDeltaOverride: row.varianceQty,
            allowNegativeStock: allowNeg,
            referenceType: 'stocktake',
            referenceId: session.id,
            reason: row.reason || `تسوية جرد ${session.sessionNumber}`,
            actorUserId: actor.id,
            actorName: actor.name,
            now,
          });
          if (!applied.ok) {
            res.status(409).json({ error: applied.error });
            return;
          }
          product.stockQty = applied.nextStockQty;
          product.inStock = applied.nextInStock;
          db.stockMovements.unshift(applied.movement);
        }
      }

      db.stocktakeSessions.unshift(session);
      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: approveImmediately ? 'approve_stocktake' : 'draft_stocktake',
        entityType: 'stocktake',
        entityId: session.id,
        summary: `${approveImmediately ? 'اعتماد' : 'حفظ مسودة'} جلسة الجرد ${session.sessionNumber} (${items.length} أصناف)`,
      });
      saveDb();
      res.status(201).json({ session });
    });
  });

  app.post('/api/business/:storeId/stocktakes/:sessionId/approve', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_stocktake'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const session = db.stocktakeSessions.find(
        (s) => s.id === req.params.sessionId && s.storeId === store.id
      );
      if (!session) {
        res.status(404).json({ error: 'جلسة الجرد غير موجودة.' });
        return;
      }
      if (session.status !== 'draft') {
        res.status(400).json({ error: 'يمكن اعتماد مسودات الجرد فقط.' });
        return;
      }

      const now = new Date().toISOString();
      const allowNeg = Boolean(store.businessSettings?.allowNegativeStock);

      // Refresh variance against current stock before posting adjustments
      for (const row of session.items) {
        const product = db.products.find(
          (p) => p.id === row.productId && p.storeId === store.id
        );
        if (!product) {
          res.status(404).json({ error: `الصنف ${row.productTitle} لم يعد موجوداً.` });
          return;
        }
        const currentQty = Math.round(product.stockQty ?? 0);
        row.recordedQty = currentQty;
        row.varianceQty = row.actualQty - currentQty;
        if (
          row.varianceQty < 0 &&
          product.trackInventory !== false &&
          !product.isService &&
          currentQty + row.varianceQty < 0 &&
          !allowNeg
        ) {
          res.status(409).json({
            error: `لا يمكن اعتماد الجرد لأن الرصيد سيصبح سالباً للصنف (${product.title}).`,
          });
          return;
        }
      }

      for (const row of session.items) {
        if (row.varianceQty === 0) continue;
        const product = db.products.find(
          (p) => p.id === row.productId && p.storeId === store.id
        );
        if (!product) continue;
        const applied = applyStockMovementToProduct({
          product,
          movementType: 'stocktake',
          unitQty: Math.abs(row.varianceQty),
          conversionFactor: 1,
          unitName: row.baseUnit,
          signedDeltaOverride: row.varianceQty,
          allowNegativeStock: allowNeg,
          referenceType: 'stocktake',
          referenceId: session.id,
          reason: row.reason || `اعتماد جرد ${session.sessionNumber}`,
          actorUserId: actor.id,
          actorName: actor.name,
          now,
        });
        if (!applied.ok) {
          res.status(409).json({ error: applied.error });
          return;
        }
        product.stockQty = applied.nextStockQty;
        product.inStock = applied.nextInStock;
        db.stockMovements.unshift(applied.movement);
      }

      session.status = 'approved';
      session.approvedByUserId = actor.id;
      session.approvedByName = actor.name;
      session.approvedAt = now;

      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'approve_stocktake',
        entityType: 'stocktake',
        entityId: session.id,
        summary: `اعتماد مسودة الجرد ${session.sessionNumber} وترحيل الفروقات للمخزون`,
      });
      saveDb();
      res.json({ session });
    });
  });

  // Store Manager Panel: Accounting (Chart of Accounts + Manual Journal Entries)
  app.post('/api/business/:storeId/accounts', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_store_accounting'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const { code, name, accountType } = req.body as Partial<StoreAccount>;
      if (!code?.trim() || !name?.trim() || !accountType) {
        res.status(400).json({ error: 'أدخل رمز الحساب واسمه ونوعه.' });
        return;
      }
      if (
        db.storeAccounts.some(
          (a) => a.storeId === store.id && a.code === code.trim()
        )
      ) {
        res.status(409).json({ error: 'رمز الحساب مستخدم مسبقاً في هذا المتجر.' });
        return;
      }
      const account: StoreAccount = {
        id: `acc-${store.id}-${code.trim()}`,
        storeId: store.id,
        code: code.trim(),
        name: name.trim(),
        accountType,
        balance: 0,
        isSystem: false,
        active: true,
        createdAt: new Date().toISOString(),
      };
      db.storeAccounts.push(account);
      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'create_account',
        entityType: 'account',
        entityId: account.id,
        summary: `إضافة حساب محاسبي ${account.code} - ${account.name}`,
      });
      saveDb();
      res.status(201).json({ account });
    });
  });

  app.post('/api/business/:storeId/accounts/journal', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_store_accounting'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const { debitAccountCode, creditAccountCode, amount, description } = req.body as {
        debitAccountCode?: string;
        creditAccountCode?: string;
        amount?: number;
        description?: string;
      };
      const cleanAmt = Math.round(Number(amount) || 0);
      if (
        !debitAccountCode ||
        !creditAccountCode ||
        debitAccountCode === creditAccountCode ||
        cleanAmt <= 0 ||
        !description?.trim()
      ) {
        res.status(400).json({
          error: 'يرجى تحديد حساب مدين وحساب دائن مختلفين ومبلغ صحيح ووصف للقيد.',
        });
        return;
      }

      const dAcc = db.storeAccounts.find(
        (a) => a.storeId === store.id && a.code === debitAccountCode
      );
      const cAcc = db.storeAccounts.find(
        (a) => a.storeId === store.id && a.code === creditAccountCode
      );
      if (!dAcc || !cAcc) {
        res.status(404).json({ error: 'أحد الحسابات المختارة غير موجود.' });
        return;
      }

      const now = new Date().toISOString();
      const jId = `jrn-${Date.now()}`;
      postAccountEntry({
        storeId: store.id,
        accountCode: dAcc.code,
        direction: 'debit',
        amount: cleanAmt,
        sourceType: 'manual_journal',
        sourceId: jId,
        description: description.trim(),
        actor,
        now,
      });
      postAccountEntry({
        storeId: store.id,
        accountCode: cAcc.code,
        direction: 'credit',
        amount: cleanAmt,
        sourceType: 'manual_journal',
        sourceId: jId,
        description: description.trim(),
        actor,
        now,
      });

      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'manual_journal',
        entityType: 'account',
        entityId: jId,
        summary: `قيد محاسبي (${dAcc.name} ← ${cAcc.name}): ${cleanAmt} ر.ي — ${description.trim()}`,
        amountImpact: cleanAmt,
      });
      saveDb();
      res.status(201).json({ ok: true, accounts: db.storeAccounts.filter((a) => a.storeId === store.id) });
    });
  });

  // Phase 2: Expenses & Date-Range Financial Reports
  app.post('/api/business/:storeId/expenses', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_expenses'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const {
        category,
        title,
        amount,
        paymentMethod,
        referenceCode,
        expenseDate,
        notes,
        operationId,
      } = req.body as Partial<BusinessExpense>;

      if (operationId) {
        const dup = db.businessExpenses.find(
          (e) => e.storeId === store.id && e.operationId === operationId
        );
        if (dup) {
          res.json({ expense: dup, deduplicated: true });
          return;
        }
      }

      const cleanAmt = Math.round(Number(amount) || 0);
      if (!title?.trim() || cleanAmt <= 0) {
        res.status(400).json({ error: 'أدخل بيان المصروف والمبلغ الصحيح.' });
        return;
      }

      const now = new Date().toISOString();
      const method: WalletProvider = paymentMethod || 'cod';
      const cashCode = method === 'cod' ? '1010' : '1020';
      const exp: BusinessExpense = {
        id: `exp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        storeId: store.id,
        category: (category || 'مصروف تشغيلي').trim(),
        title: title.trim(),
        amount: cleanAmt,
        accountId: `acc-${store.id}-5020`,
        paymentMethod: method,
        referenceCode: referenceCode?.trim() || undefined,
        expenseDate: expenseDate || now.slice(0, 10),
        notes: notes?.trim() || undefined,
        operationId,
        createdByUserId: actor.id,
        createdByName: actor.name,
        createdAt: now,
      };

      db.businessExpenses.unshift(exp);
      postAccountEntry({
        storeId: store.id,
        accountCode: '5020',
        direction: 'debit',
        amount: cleanAmt,
        sourceType: 'expense',
        sourceId: exp.id,
        description: `مصروف (${exp.category}): ${exp.title}`,
        actor,
        now,
      });
      postAccountEntry({
        storeId: store.id,
        accountCode: cashCode,
        direction: 'credit',
        amount: cleanAmt,
        sourceType: 'expense',
        sourceId: exp.id,
        description: `سداد مصروف: ${exp.title}`,
        actor,
        now,
      });

      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'create_expense',
        entityType: 'expense',
        entityId: exp.id,
        summary: `تسجيل مصروف (${exp.title}) بمبلغ ${cleanAmt} ر.ي`,
        amountImpact: -cleanAmt,
      });
      saveDb();
      res.status(201).json({ expense: exp });
    });
  });

  app.get('/api/business/:storeId/reports', (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'view_financial_reports'
    );
    if (!access) return;
    const fromIso = typeof req.query.from === 'string' ? req.query.from : undefined;
    const toIso = typeof req.query.to === 'string' ? req.query.to : undefined;

    const summary = computeStoreFinancialSummary({
      store: access.store,
      invoices: db.businessInvoices.filter((i) => i.storeId === access.store.id),
      expenses: db.businessExpenses.filter((e) => e.storeId === access.store.id),
      platformOrders: db.orders.filter((o) => o.storeId === access.store.id),
      products: db.products.filter((p) => p.storeId === access.store.id),
      contacts: db.businessContacts.filter((c) => c.storeId === access.store.id),
      fromIso,
      toIso,
    });
    res.json({ summary });
  });

  // Phase 2: Promotional Offers backed by unified store inventory
  app.post('/api/business/:storeId/offers', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_offers'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const {
        productId,
        title,
        description,
        offerPrice,
        maxQuantity,
        startsAt,
        endsAt,
        publishedToStorefront,
        terms,
      } = req.body as Partial<BusinessOffer>;

      const product = db.products.find(
        (p) => p.id === productId && p.storeId === store.id
      );
      if (!product) {
        res.status(404).json({ error: 'المنتج المحدد غير تابع لهذا المتجر.' });
        return;
      }
      const cleanOfferPrice = Math.round(Number(offerPrice) || 0);
      const cleanMaxQty = Math.round(Number(maxQuantity) || 0);
      if (!title?.trim() || cleanOfferPrice <= 0 || cleanMaxQty <= 0) {
        res.status(400).json({ error: 'أدخل عنوان العرض وسعر العرض والكمية المتاحة.' });
        return;
      }
      if (cleanOfferPrice >= product.price) {
        res.status(400).json({
          error: `سعر العرض (${cleanOfferPrice}) يجب أن يكون أقل من السعر الأصلي (${product.price}).`,
        });
        return;
      }
      if (
        product.trackInventory !== false &&
        !product.isService &&
        Math.round(product.stockQty ?? 0) < cleanMaxQty
      ) {
        res.status(409).json({
          error: `الرصيد المتوفر من (${product.title}) هو ${Math.round(product.stockQty ?? 0)} فقط ولا يكفي لكمية العرض (${cleanMaxQty}).`,
        });
        return;
      }

      const nowMs = Date.now();
      const sAt = startsAt || new Date(nowMs).toISOString();
      const eAt = endsAt || new Date(nowMs + 7 * 86400_000).toISOString();
      const parsedStart = Date.parse(sAt);
      const parsedEnd = Date.parse(eAt);
      if (!Number.isFinite(parsedStart) || !Number.isFinite(parsedEnd)) {
        res.status(400).json({ error: 'صيغة تاريخ ووقت انتهاء العرض غير صالحة.' });
        return;
      }
      if (parsedEnd <= parsedStart) {
        res.status(400).json({ error: 'تاريخ ووقت انتهاء العرض يجب أن يكون بعد تاريخ بدايته.' });
        return;
      }
      if (parsedEnd <= nowMs) {
        res.status(400).json({ error: 'تاريخ ووقت انتهاء العرض يجب أن يكون في المستقبل.' });
        return;
      }

      const now = new Date().toISOString();
      const offer: BusinessOffer = {
        id: `boff-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        storeId: store.id,
        productId: product.id,
        productTitle: product.title,
        title: title.trim(),
        description: description?.trim() || undefined,
        offerPrice: cleanOfferPrice,
        originalPrice: product.price,
        maxQuantity: cleanMaxQty,
        soldQuantity: 0,
        startsAt: sAt,
        endsAt: eAt,
        status: publishedToStorefront ? 'active' : 'draft',
        publishedToStorefront: Boolean(publishedToStorefront),
        terms: terms?.trim() || undefined,
        createdByUserId: actor.id,
        createdAt: now,
        updatedAt: now,
      };
      offer.status = evaluateOfferEffectiveStatus(offer, product);

      db.businessOffers.unshift(offer);
      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'create_offer',
        entityType: 'offer',
        entityId: offer.id,
        summary: `إنشاء عرض (${offer.title}) على ${product.title} بسعر ${offer.offerPrice} ر.ي`,
      });
      if (offer.publishedToStorefront && offer.status === 'active') {
        deps.dispatchNotification?.({
          section: 'storefront',
          eventType: 'offer_discount',
          kind: 'offer:created',
          title: `عرض وتخفيض جديد: ${offer.title}`,
          body: `${store.name}: "${product.title}" بسعر العرض ${offer.offerPrice.toLocaleString()} ر.ي بدلاً من ${offer.originalPrice.toLocaleString()} ر.ي!`,
          entityType: 'offer',
          entityId: offer.id,
          storeId: store.id,
          productId: product.id,
          actorUserId: actor.id,
          broadcastToSubscribers: true,
        });
      }
      saveDb();
      res.status(201).json({ offer });
    });
  });

  app.patch('/api/business/:storeId/offers/:offerId', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_offers'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const offer = db.businessOffers.find(
        (o) => o.id === req.params.offerId && o.storeId === store.id
      );
      if (!offer) {
        res.status(404).json({ error: 'العرض غير موجود.' });
        return;
      }
      const {
        title,
        description,
        offerPrice,
        maxQuantity,
        endsAt,
        terms,
        publishedToStorefront,
        status,
      } = req.body as Partial<BusinessOffer>;
      const product = db.products.find((p) => p.id === offer.productId);
      if (title !== undefined) {
        if (!title.trim()) {
          res.status(400).json({ error: 'أدخل عنوان العرض.' });
          return;
        }
        offer.title = title.trim();
      }
      if (description !== undefined) offer.description = description.trim() || undefined;
      if (terms !== undefined) offer.terms = terms.trim() || undefined;
      if (offerPrice !== undefined) {
        const cleanPrice = Math.round(Number(offerPrice) || 0);
        if (cleanPrice <= 0 || (product && cleanPrice >= product.price)) {
          res.status(400).json({
            error: product
              ? `سعر العرض (${cleanPrice}) يجب أن يكون أقل من السعر الأصلي (${product.price}).`
              : 'سعر العرض غير صالح.',
          });
          return;
        }
        offer.offerPrice = cleanPrice;
      }
      if (maxQuantity !== undefined) {
        const cleanMax = Math.round(Number(maxQuantity) || 0);
        if (cleanMax < offer.soldQuantity || cleanMax <= 0) {
          res.status(400).json({
            error: `الكمية القصوى يجب ألا تقل عن الكمية المباعة (${offer.soldQuantity}).`,
          });
          return;
        }
        const remainingNeeded = cleanMax - offer.soldQuantity;
        if (
          product &&
          product.trackInventory !== false &&
          !product.isService &&
          Math.round(product.stockQty ?? 0) < remainingNeeded
        ) {
          res.status(409).json({
            error: `المخزون المتاح (${Math.round(product.stockQty ?? 0)}) لا يكفي لتغطية الزيادة.`,
          });
          return;
        }
        offer.maxQuantity = cleanMax;
      }
      if (endsAt !== undefined) {
        const parsedEnd = Date.parse(endsAt);
        if (!Number.isFinite(parsedEnd)) {
          res.status(400).json({ error: 'صيغة تاريخ ووقت انتهاء العرض غير صالحة.' });
          return;
        }
        if (parsedEnd <= Date.parse(offer.startsAt) || parsedEnd <= Date.now()) {
          res.status(400).json({
            error: 'تاريخ ووقت انتهاء العرض يجب أن يكون في المستقبل وبعد تاريخ بدايته.',
          });
          return;
        }
        offer.endsAt = new Date(parsedEnd).toISOString();
      }
      if (typeof publishedToStorefront === 'boolean') {
        if (publishedToStorefront && Date.parse(offer.endsAt) <= Date.now()) {
          res.status(400).json({
            error: 'انتهى وقت هذا العرض؛ يرجى تمديد تاريخ ووقت الانتهاء أولاً قبل إعادة النشر.',
          });
          return;
        }
        offer.publishedToStorefront = publishedToStorefront;
        offer.status = publishedToStorefront ? 'active' : 'paused';
      }
      if (status) {
        if (status === 'active' && Date.parse(offer.endsAt) <= Date.now()) {
          res.status(400).json({
            error: 'انتهى وقت هذا العرض؛ يرجى تمديد وقت الانتهاء قبل استئنافه.',
          });
          return;
        }
        offer.status = status;
      }
      offer.status = evaluateOfferEffectiveStatus(offer, product);
      offer.updatedAt = new Date().toISOString();

      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'update_offer',
        entityType: 'offer',
        entityId: offer.id,
        summary: `تحديث العرض (${offer.title}) — الحالة: ${offer.status}`,
      });
      if (offer.publishedToStorefront && offer.status === 'active') {
        deps.dispatchNotification?.({
          section: 'storefront',
          eventType: 'offer_discount',
          kind: 'offer:created',
          title: `تحديث عرض: ${offer.title}`,
          body: `${store.name}: "${offer.productTitle}" بسعر ${offer.offerPrice.toLocaleString()} ر.ي.`,
          entityType: 'offer',
          entityId: offer.id,
          storeId: store.id,
          productId: offer.productId,
          actorUserId: actor.id,
          broadcastToSubscribers: true,
        });
      }
      saveDb();
      res.json({ offer });
    });
  });

  // Phase 3: «كنز جملة» (B2B Wholesale Directory, RFQs, Quotes & Delivery Integration)
  app.get('/api/business/wholesale/catalog', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const accessible = getAccessibleBusinessStores(db, actor);
    if (accessible.length === 0) {
      res.status(403).json({ error: 'هذا القسم متاح للتجار والموظفين المصرح لهم فقط.' });
      return;
    }
    const listings = db.wholesaleListings.filter((l) => l.active);
    res.json({ listings });
  });

  app.post('/api/business/:storeId/wholesale/listings', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_wholesale'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const {
        productId,
        unitName,
        minOrderQty,
        baseWholesalePrice,
        tiers,
        notes,
      } = req.body as Partial<WholesaleListing>;

      const product = db.products.find(
        (p) => p.id === productId && p.storeId === store.id
      );
      if (!product) {
        res.status(404).json({ error: 'المنتج المحدد غير تابع لمتجرك.' });
        return;
      }
      const unitInfo = resolveProductUnit(product, unitName);
      const cleanBasePrice = Math.round(Number(baseWholesalePrice) || 0);
      const cleanMinQty = Math.max(1, Math.round(Number(minOrderQty) || 1));
      if (cleanBasePrice <= 0) {
        res.status(400).json({ error: 'أدخل سعر الجملة الأساسي الصحيح.' });
        return;
      }
      const cleanTiers = Array.isArray(tiers)
        ? tiers
            .filter((t) => Number(t.minQty) >= 1 && Number(t.unitPrice) > 0)
            .map((t) => ({
              minQty: Math.round(Number(t.minQty)),
              unitPrice: Math.round(Number(t.unitPrice)),
            }))
        : [];

      const now = new Date().toISOString();
      const listing: WholesaleListing = {
        id: `wl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        sellerStoreId: store.id,
        sellerStoreName: store.name,
        productId: product.id,
        productTitle: product.title,
        productImage: product.image,
        unitName: unitInfo.unitName,
        conversionFactor: unitInfo.factorToBase,
        minOrderQty: cleanMinQty,
        baseWholesalePrice: cleanBasePrice,
        tiers: cleanTiers,
        notes: notes?.trim() || undefined,
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      db.wholesaleListings.unshift(listing);
      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'create_wholesale_listing',
        entityType: 'wholesale',
        entityId: listing.id,
        summary: `نشر صنف جملة: ${listing.productTitle} بسعر ${listing.baseWholesalePrice} ر.ي`,
      });
      saveDb();
      res.status(201).json({ listing });
    });
  });

  app.patch('/api/business/:storeId/wholesale/listings/:listingId', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_wholesale'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const listing = db.wholesaleListings.find(
        (l) => l.id === req.params.listingId && l.sellerStoreId === store.id
      );
      if (!listing) {
        res.status(404).json({ error: 'عرض الجملة غير موجود في متجرك.' });
        return;
      }
      const { minOrderQty, baseWholesalePrice, tiers, notes, active } =
        req.body as Partial<WholesaleListing>;

      if (minOrderQty !== undefined) {
        listing.minOrderQty = Math.max(1, Math.round(Number(minOrderQty) || 1));
      }
      if (baseWholesalePrice !== undefined) {
        const cleanPrice = Math.round(Number(baseWholesalePrice) || 0);
        if (cleanPrice <= 0) {
          res.status(400).json({ error: 'أدخل سعر الجملة الصحيح.' });
          return;
        }
        listing.baseWholesalePrice = cleanPrice;
      }
      if (Array.isArray(tiers)) {
        listing.tiers = tiers
          .filter((t) => Number(t.minQty) >= 1 && Number(t.unitPrice) > 0)
          .map((t) => ({
            minQty: Math.round(Number(t.minQty)),
            unitPrice: Math.round(Number(t.unitPrice)),
          }));
      }
      if (notes !== undefined) listing.notes = notes.trim() || undefined;
      if (typeof active === 'boolean') listing.active = active;
      listing.updatedAt = new Date().toISOString();

      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'update_wholesale_listing',
        entityType: 'wholesale',
        entityId: listing.id,
        summary: `تحديث عرض جملة: ${listing.productTitle} (${listing.active ? 'نشط' : 'موقوف'})`,
      });
      saveDb();
      res.json({ listing });
    });
  });

  app.post('/api/business/:storeId/wholesale/orders', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_wholesale'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store: buyerStore, actor, storeRole } = access;
      const {
        sellerStoreId,
        items,
        requiresDelivery,
        notes,
        operationId,
      } = req.body as {
        sellerStoreId?: string;
        items?: { listingId: string; qty: number }[];
        requiresDelivery?: boolean;
        notes?: string;
        operationId?: string;
      };

      if (operationId) {
        const dup = db.wholesaleOrders.find(
          (wo) => wo.buyerStoreId === buyerStore.id && wo.operationId === operationId
        );
        if (dup) {
          res.json({ wholesaleOrder: dup, deduplicated: true });
          return;
        }
      }

      const sellerStore = db.stores.find((s) => s.id === sellerStoreId);
      if (!sellerStore || sellerStore.id === buyerStore.id) {
        res.status(400).json({ error: 'اختر متجر بائع جملة آخر غير متجرك.' });
        return;
      }
      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'أضف صنفاً واحداً على الأقل لطلب الجملة.' });
        return;
      }

      const resolvedItems: WholesaleOrderItem[] = [];
      let subtotalMinor = 0n;
      for (const reqItem of items) {
        const listing = db.wholesaleListings.find(
          (l) =>
            l.id === reqItem.listingId &&
            l.sellerStoreId === sellerStore.id &&
            l.active
        );
        if (!listing) {
          res.status(400).json({ error: 'أحد أصناف الجملة غير متاح لدى البائع.' });
          return;
        }
        const parsedQty = Number(reqItem.qty);
        if (!Number.isFinite(parsedQty) || parsedQty <= 0 || parsedQty > 100000) {
          res.status(400).json({
            error: `الكمية المطلوبة للصنف (${listing.productTitle}) غير صالحة.`,
          });
          return;
        }
        const cleanQty = Math.round(parsedQty);
        if (cleanQty < listing.minOrderQty) {
          res.status(400).json({
            error: `الحد الأدنى لطلب (${listing.productTitle}) هو ${listing.minOrderQty} ${listing.unitName}.`,
          });
          return;
        }
        const unitPrice = resolveWholesaleTierUnitPrice(listing, cleanQty);
        const lineMinor = parseMoneyToMinor(unitPrice) * BigInt(cleanQty);
        subtotalMinor += lineMinor;
        resolvedItems.push({
          listingId: listing.id,
          productId: listing.productId,
          title: listing.productTitle,
          unitName: listing.unitName,
          conversionFactor: listing.conversionFactor,
          qty: cleanQty,
          unitPrice,
          lineTotal: minorToYerInt(lineMinor),
        });
      }

      const pickupGov = db.governorates.find(
        (g) => g.name === sellerStore.governorate
      );
      const deliveryFee = requiresDelivery
        ? calculateDeliveryFee({
            baseGovernorateFee: pickupGov?.baseDeliveryFee || 1500,
            pickupGovernorate: sellerStore.governorate,
            pickupDistrict: sellerStore.district,
            dropoffGovernorate: buyerStore.governorate,
            dropoffDistrict: buyerStore.district,
            config: db.config,
          })
        : 0;

      const commissionPct =
        sellerStore.commissionOverridePercent ?? db.config.merchantCommissionPercent;
      const breakdown = calculateWholesaleOrderBreakdown({
        subtotal: minorToYerInt(subtotalMinor),
        requiresDelivery: Boolean(requiresDelivery),
        deliveryFee,
        commissionPercent: commissionPct,
      });

      buyerStore.wholesaleSeq = (buyerStore.wholesaleSeq || 0) + 1;
      const orderNumber = `WSL-B2B-${String(buyerStore.wholesaleSeq).padStart(4, '0')}`;
      const now = new Date().toISOString();

      const wholesaleOrder: WholesaleOrder = {
        id: `word-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        orderNumber,
        sellerStoreId: sellerStore.id,
        sellerStoreName: sellerStore.name,
        buyerStoreId: buyerStore.id,
        buyerStoreName: buyerStore.name,
        buyerUserId: actor.id,
        items: resolvedItems,
        subtotal: breakdown.subtotal,
        requiresDelivery: Boolean(requiresDelivery),
        deliveryFee: breakdown.deliveryFee,
        platformCommissionPercent: breakdown.platformCommissionPercent,
        platformCommissionAmount: breakdown.platformCommissionAmount,
        sellerNetPayout: breakdown.sellerNetPayout,
        buyerTotalPayable: breakdown.buyerTotalPayable,
        status: 'requested',
        notes: notes?.trim() || undefined,
        operationId,
        createdAt: now,
        updatedAt: now,
      };

      db.wholesaleOrders.unshift(wholesaleOrder);
      appendBusinessAudit({
        storeId: buyerStore.id,
        actor,
        storeRole,
        action: 'create_wholesale_order',
        entityType: 'wholesale',
        entityId: wholesaleOrder.id,
        summary: `إرسال طلب جملة ${orderNumber} إلى ${sellerStore.name} بإجمالي ${wholesaleOrder.buyerTotalPayable} ر.ي`,
      });
      saveDb();
      res.status(201).json({ wholesaleOrder });
    });
  });

  app.patch(
    '/api/business/:storeId/wholesale/orders/:orderId/status',
    async (req, res) => {
      const access = resolveStoreAccess(
        req,
        res,
        req.params.storeId,
        'manage_wholesale'
      );
      if (!access) return;

      await withDbLock(() => {
        const { store, actor, storeRole } = access;
        const order = db.wholesaleOrders.find(
          (wo) =>
            wo.id === req.params.orderId &&
            (wo.sellerStoreId === store.id || wo.buyerStoreId === store.id)
        );
        if (!order) {
          res.status(404).json({ error: 'طلب الجملة غير موجود.' });
          return;
        }

        const { status, notes, quotedUnitPrices } = req.body as {
          status?: WholesaleOrder['status'];
          notes?: string;
          quotedUnitPrices?: Record<string, number>;
        };
        if (!status) {
          res.status(400).json({ error: 'حدد الحالة الجديدة للطلب.' });
          return;
        }

        const isSeller = order.sellerStoreId === store.id;
        const isBuyer = order.buyerStoreId === store.id;

        if ((status === 'accepted' || status === 'rejected' || status === 'quoted' || status === 'completed') && !isSeller) {
          res.status(403).json({ error: 'فقط متجر البائع يمكنه تسعير أو قبول/إتمام طلب الجملة.' });
          return;
        }
        if (status === 'cancelled' && !isBuyer && !isSeller) {
          res.status(403).json({ error: 'غير مصرح بإلغاء الطلب.' });
          return;
        }

        const now = new Date().toISOString();

        // Allow seller custom pricing when setting status to 'quoted'
        if (status === 'quoted' && quotedUnitPrices && typeof quotedUnitPrices === 'object') {
          let newSubtotalMinor = 0n;
          for (const item of order.items) {
            const custom =
              quotedUnitPrices[item.listingId] ?? quotedUnitPrices[item.productId];
            if (typeof custom === 'number' && custom > 0) {
              item.unitPrice = Math.round(custom);
              item.lineTotal = minorToYerInt(
                parseMoneyToMinor(item.unitPrice) * BigInt(item.qty)
              );
            }
            newSubtotalMinor += parseMoneyToMinor(item.lineTotal);
          }
          const recomputed = calculateWholesaleOrderBreakdown({
            subtotal: minorToYerInt(newSubtotalMinor),
            requiresDelivery: order.requiresDelivery,
            deliveryFee: order.deliveryFee,
            commissionPercent: order.platformCommissionPercent,
          });
          order.subtotal = recomputed.subtotal;
          order.platformCommissionAmount = recomputed.platformCommissionAmount;
          order.sellerNetPayout = recomputed.sellerNetPayout;
          order.buyerTotalPayable = recomputed.buyerTotalPayable;
        }

        // Upon seller acceptance: verify & deduct unified inventory from seller store,
        // and if requiresDelivery is true, spawn a linked official Kanz Al-Yemen delivery PlatformOrder!
        let linkedPlatformOrder: PlatformOrder | undefined;
        if (status === 'accepted' && order.status !== 'accepted') {
          const sellerStore = db.stores.find((s) => s.id === order.sellerStoreId);
          const buyerStore = db.stores.find((s) => s.id === order.buyerStoreId);
          const allowNeg = Boolean(sellerStore?.businessSettings?.allowNegativeStock);

          // Pre-check all items stock first
          for (const item of order.items) {
            const product = db.products.find(
              (p) => p.id === item.productId && p.storeId === order.sellerStoreId
            );
            if (!product) {
              res.status(400).json({ error: `الصنف ${item.title} لم يعد موجوداً.` });
              return;
            }
            const baseQty = item.qty * item.conversionFactor;
            if (
              product.trackInventory !== false &&
              !product.isService &&
              Math.round(product.stockQty ?? 0) - baseQty < 0 &&
              !allowNeg
            ) {
              res.status(409).json({
                error: `المخزون الموحد للصنف (${product.title}) غير كافٍ لتأكيد طلب الجملة.`,
              });
              return;
            }
          }

          // Commit unified stock deductions on seller store
          for (const item of order.items) {
            const product = db.products.find(
              (p) => p.id === item.productId && p.storeId === order.sellerStoreId
            );
            if (!product) continue;
            const applied = applyStockMovementToProduct({
              product,
              movementType: 'sale',
              unitQty: item.qty,
              conversionFactor: item.conversionFactor,
              unitName: item.unitName,
              allowNegativeStock: allowNeg,
              referenceType: 'wholesale_order',
              referenceId: order.id,
              reason: `طلب جملة معتمد ${order.orderNumber} للمتجر ${order.buyerStoreName}`,
              actorUserId: actor.id,
              actorName: actor.name,
              now,
            });
            if (!applied.ok) {
              res.status(409).json({ error: applied.error });
              return;
            }
            product.stockQty = applied.nextStockQty;
            product.inStock = applied.nextInStock;
            db.stockMovements.unshift(applied.movement);
          }

          if (order.requiresDelivery && sellerStore && buyerStore) {
            const trackingCode = `WSL-B2B-${Math.floor(1000 + Math.random() * 9000)}`;
            const financials = calculateOrderFinancials({
              orderSubtotal: order.subtotal,
              deliveryFee: order.deliveryFee,
              vendorType: sellerStore.vendorType,
              config: db.config,
              commissionOverridePercent: sellerStore.commissionOverridePercent,
            });
            const buyerUser =
              db.users.find((u) => u.id === order.buyerUserId) || actor;

            linkedPlatformOrder = {
              id: `ord-b2b-${Date.now()}`,
              trackingCode,
              customerId: buyerUser.id,
              customerName: `${buyerStore.name} (${buyerUser.name})`,
              customerPhone: buyerUser.phone,
              storeId: sellerStore.id,
              storeName: `${sellerStore.name} (جملة)`,
              vendorType: sellerStore.vendorType,
              pickupGovernorate: sellerStore.governorate,
              pickupDistrict: sellerStore.district,
              dropoffGovernorate: buyerStore.governorate,
              dropoffDistrict: buyerStore.district,
              dropoffAddress: `توصيل جملة B2B إلى متجر ${buyerStore.name} - ${buyerStore.district}`,
              coordinates: buildOrderRouteCoordinates({
                pickupGovernorate: sellerStore.governorate,
                pickupDistrict: sellerStore.district,
                dropoffGovernorate: buyerStore.governorate,
                dropoffDistrict: buyerStore.district,
                driverProgress: 10,
              }),
              items: order.items.map((it) => ({
                productId: it.productId,
                title: `${it.title} (${it.unitName})`,
                qty: it.qty,
                unitPrice: it.unitPrice,
              })),
              paymentMethod: 'cod',
              paidFromWallet: false,
              status: 'awaiting_driver',
              financials,
              settlementStatus: 'pending',
              paymentVerificationStatus: 'cod_cash',
              escrowStage: 'cod_pending_collection',
              deliveryPin: generateSecurityPin(),
              pickupPin: generateSecurityPin(),
              disputeStatus: 'none',
              createdAt: now,
              updatedAt: now,
            };
            db.orders.unshift(linkedPlatformOrder);
            order.linkedPlatformOrderId = linkedPlatformOrder.id;
            order.status = 'in_delivery';
          } else {
            order.status = 'accepted';
          }
        } else {
          order.status = status;
        }

        if (notes !== undefined) order.notes = notes.trim();
        order.updatedAt = now;

        appendBusinessAudit({
          storeId: store.id,
          actor,
          storeRole,
          action: `wholesale_status_${order.status}`,
          entityType: 'wholesale',
          entityId: order.id,
          summary: `تحديث طلب الجملة ${order.orderNumber} إلى ${order.status}${linkedPlatformOrder ? ` وربطه برحلة توصيل ${linkedPlatformOrder.trackingCode}` : ''}`,
        });
        saveDb();
        res.json({ wholesaleOrder: order, linkedPlatformOrder });
      });
    }
  );

  app.post(
    '/api/business/:storeId/wholesale/orders/:orderId/messages',
    async (req, res) => {
      const access = resolveStoreAccess(
        req,
        res,
        req.params.storeId,
        'manage_wholesale'
      );
      if (!access) return;

      await withDbLock(() => {
        const { store, actor } = access;
        const order = db.wholesaleOrders.find(
          (wo) =>
            wo.id === req.params.orderId &&
            (wo.sellerStoreId === store.id || wo.buyerStoreId === store.id)
        );
        if (!order) {
          res.status(404).json({ error: 'طلب الجملة غير موجود.' });
          return;
        }
        const { text } = req.body as { text?: string };
        if (!text || !text.trim()) {
          res.status(400).json({ error: 'أدخل نص الرسالة.' });
          return;
        }
        const msg: WholesaleOrderMessage = {
          id: `wmsg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          wholesaleOrderId: order.id,
          senderStoreId: store.id,
          senderUserId: actor.id,
          senderName: `${store.name} · ${actor.name}`,
          text: text.trim(),
          createdAt: new Date().toISOString(),
        };
        db.wholesaleMessages.push(msg);
        saveDb();
        res.status(201).json({ message: msg });
      });
    }
  );

  // Vouchers: سند توريد (Deposit/Receipt) and سند سحب (Withdrawal/Payment)
  app.post('/api/business/:storeId/vouchers', async (req, res) => {
    const access = resolveStoreAccess(
      req,
      res,
      req.params.storeId,
      'manage_store_accounting'
    );
    if (!access) return;

    await withDbLock(() => {
      const { store, actor, storeRole } = access;
      const {
        voucherType,
        partyName,
        amount,
        paymentMethod,
        contraAccountCode,
        description,
        referenceCode,
      } = req.body as {
        voucherType?: 'receipt' | 'payment';
        partyName?: string;
        amount?: number;
        paymentMethod?: WalletProvider;
        contraAccountCode?: string;
        description?: string;
        referenceCode?: string;
      };

      const parsedAmt = Number(amount);
      if (
        !voucherType ||
        !['receipt', 'payment'].includes(voucherType) ||
        !partyName?.trim() ||
        !Number.isFinite(parsedAmt) ||
        parsedAmt <= 0 ||
        parsedAmt > 100_000_000 ||
        !description?.trim()
      ) {
        res.status(400).json({
          error: 'يرجى تحديد نوع السند (توريد أو سحب)، اسم الجهة، مبلغ صحيح، ووصف العملية.',
        });
        return;
      }
      const cleanAmt = Math.round(parsedAmt);

      const method: WalletProvider = paymentMethod || 'cod';
      const cashCode = method === 'cod' ? '1010' : '1020';
      const contraCode = contraAccountCode?.trim() || (voucherType === 'receipt' ? '4010' : '2010');
      if (contraCode === cashCode) {
        res.status(400).json({
          error: 'لا يمكن تسجيل سند مالي يكون فيه الحساب المقابل مطابقاً لحساب الصندوق أو المحفظة.',
        });
        return;
      }
      const storeAccounts = db.storeAccounts.filter((a) => a.storeId === store.id);
      if (storeAccounts.length > 0 && !storeAccounts.some((a) => a.code === contraCode)) {
        res.status(400).json({
          error: 'الحساب المقابل المحدد غير موجود ضمن دليل حسابات المتجر.',
        });
        return;
      }

      const dAccCode = voucherType === 'receipt' ? cashCode : contraCode;
      const cAccCode = voucherType === 'receipt' ? contraCode : cashCode;
      const cleanRef = referenceCode?.trim() ? ` [مرجع: ${referenceCode.trim().slice(0, 64)}]` : '';

      const now = new Date().toISOString();
      const vId = `vch-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

      postAccountEntry({
        storeId: store.id,
        accountCode: dAccCode,
        direction: 'debit',
        amount: cleanAmt,
        sourceType: 'manual_journal',
        sourceId: vId,
        description: `${voucherType === 'receipt' ? 'سند توريد' : 'سند سحب'} (${partyName.trim()}): ${description.trim()}${cleanRef}`,
        actor,
        now,
      });

      postAccountEntry({
        storeId: store.id,
        accountCode: cAccCode,
        direction: 'credit',
        amount: cleanAmt,
        sourceType: 'manual_journal',
        sourceId: vId,
        description: `${voucherType === 'receipt' ? 'سند توريد' : 'سند سحب'} (${partyName.trim()}): ${description.trim()}`,
        actor,
        now,
      });

      appendBusinessAudit({
        storeId: store.id,
        actor,
        storeRole,
        action: 'manual_journal',
        entityType: 'account',
        entityId: vId,
        summary: `${voucherType === 'receipt' ? 'سند توريد قبض' : 'سند سحب صرف'} إلى/من (${partyName.trim()}): ${cleanAmt} ر.ي — ${description.trim()}`,
        amountImpact: voucherType === 'receipt' ? cleanAmt : -cleanAmt,
      });

      saveDb();
      res.status(201).json({ ok: true, voucherId: vId });
    });
  });
}
