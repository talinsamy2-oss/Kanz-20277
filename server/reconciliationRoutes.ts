import type express from 'express';
import { desc, eq } from 'drizzle-orm';
import { db as sqlDb, isSqlConfigured } from '../src/db/index';
import { offlineOperations, settlementBatches } from '../src/db/schema';
import type { PermissionKey, PlatformUser, UserRole } from '../src/types/platform';
import type { PlatformDatabase } from './app';
import { hasPermission } from '../src/utils/permissions';
import { computeFinancialReconciliation } from '../src/utils/reconciliationEngine';

export interface ReconciliationRouteDeps {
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

interface SettlementBatchRecord {
  id: string;
  batchCode: string;
  periodStart: string;
  periodEnd: string;
  totalOrders: number;
  grossVolumeYer: number;
  platformCommissionYer: number;
  merchantNetYer: number;
  driverNetYer: number;
  discrepancyYer: number;
  discrepancyCount: number;
  status: 'draft' | 'approved' | 'paid' | 'discrepancy';
  notes?: string | null;
  createdByName?: string | null;
  createdAt: string;
  updatedAt: string;
}

const memoryBatches: SettlementBatchRecord[] = [];
const memoryOfflineOps = new Map<string, { status: string; responseSummary: Record<string, unknown>; createdAt: string }>();

export function registerReconciliationRoutes(deps: ReconciliationRouteDeps): void {
  const { app, db, requireActiveActor, enforcePermission, appendAudit } = deps;

  // Real-time financial & escrow reconciliation summary
  app.get('/api/admin/reconciliation/summary', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'manage_finance_wallets') && !hasPermission(actor, 'admin_dashboard')) {
      res.status(403).json({ error: 'صلاحية المالية أو الإدارة مطلوبة للمطابقة.' });
      return;
    }

    const stuckHours = Math.max(12, Math.min(720, Number(req.query.stuckHours) || 72));
    const summary = computeFinancialReconciliation({
      orders: db.orders,
      transactions: db.transactions,
      stuckEscrowHoursThreshold: stuckHours,
    });

    const totalDriverCustodyYer = Object.values(db.driverWallets || {}).reduce(
      (sum, w) => sum + (Number(w.currentCashCustody) || 0),
      0
    );
    const totalDriverEarningsYer = Object.values(db.driverWallets || {}).reduce(
      (sum, w) => sum + (Number(w.availableEarnings) || 0),
      0
    );

    res.json({
      ...summary,
      driverWallets: {
        activeWalletsCount: Object.keys(db.driverWallets || {}).length,
        totalCashCustodyYer: Math.round(totalDriverCustodyYer),
        totalAvailableEarningsYer: Math.round(totalDriverEarningsYer),
      },
      generatedAt: new Date().toISOString(),
    });
  });

  // List settlement batches
  app.get('/api/admin/reconciliation/batches', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_finance_wallets');
    if (!actor) return;
    if (isSqlConfigured()) {
      try {
        const rows = await sqlDb
          .select()
          .from(settlementBatches)
          .orderBy(desc(settlementBatches.createdAt));
        res.json({ batches: rows });
        return;
      } catch {
        // fallback below
      }
    }
    res.json({ batches: memoryBatches });
  });

  // Create periodic settlement batch snapshot
  app.post('/api/admin/reconciliation/batches', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_finance_wallets');
    if (!actor) return;
    const now = new Date().toISOString();
    const periodEnd = String(req.body?.periodEnd || now).slice(0, 10);
    const periodStart = String(
      req.body?.periodStart || new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString()
    ).slice(0, 10);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 500) : null;

    const summary = computeFinancialReconciliation({
      orders: db.orders,
      transactions: db.transactions,
    });

    const record: SettlementBatchRecord = {
      id: `stl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      batchCode: `STL-${periodEnd.replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`,
      periodStart,
      periodEnd,
      totalOrders: summary.completedOrdersCount,
      grossVolumeYer: summary.grossVolumeYer,
      platformCommissionYer: summary.platformCommissionYer,
      merchantNetYer: summary.merchantNetYer,
      driverNetYer: summary.driverNetYer,
      discrepancyYer: summary.discrepancyYer,
      discrepancyCount: summary.discrepancyCount,
      status: summary.discrepancyCount > 0 ? 'discrepancy' : 'draft',
      notes,
      createdByName: actor.name,
      createdAt: now,
      updatedAt: now,
    };

    if (isSqlConfigured()) {
      try {
        await sqlDb.insert(settlementBatches).values(record);
      } catch {
        memoryBatches.unshift(record);
      }
    } else {
      memoryBatches.unshift(record);
    }

    appendAudit(actor.name, actor.role, 'إنشاء دفعة تسوية مالية', record.batchCode, 'info');
    res.status(201).json({ batch: record });
  });

  // Update batch status (enforces valid state transitions and locks paid batches)
  app.patch('/api/admin/reconciliation/batches/:id', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_finance_wallets');
    if (!actor) return;
    const id = String(req.params.id);
    const statusRaw = String(req.body?.status || '');
    if (!['draft', 'approved', 'paid', 'discrepancy'].includes(statusRaw)) {
      res.status(400).json({ error: 'حالة الدفعة غير صالحة.' });
      return;
    }
    const status = statusRaw as SettlementBatchRecord['status'];
    const allowedTransitions: Record<
      SettlementBatchRecord['status'],
      SettlementBatchRecord['status'][]
    > = {
      draft: ['draft', 'approved', 'discrepancy'],
      approved: ['approved', 'paid', 'discrepancy'],
      discrepancy: ['discrepancy', 'draft', 'approved'],
      paid: ['paid'],
    };
    const now = new Date().toISOString();

    if (isSqlConfigured()) {
      try {
        const [existing] = await sqlDb
          .select()
          .from(settlementBatches)
          .where(eq(settlementBatches.id, id))
          .limit(1);
        if (!existing) {
          res.status(404).json({ error: 'دفعة التسوية غير موجودة.' });
          return;
        }
        const currentStatus = existing.status as SettlementBatchRecord['status'];
        if (!allowedTransitions[currentStatus]?.includes(status)) {
          res.status(409).json({
            error:
              currentStatus === 'paid'
                ? 'لا يمكن تعديل دفعة تسوية مدفوعة ومقفلة مالياً.'
                : `لا يمكن نقل دفعة التسوية من (${currentStatus}) إلى (${status}).`,
          });
          return;
        }
        const updated = await sqlDb
          .update(settlementBatches)
          .set({ status, updatedAt: now })
          .where(eq(settlementBatches.id, id))
          .returning();
        if (updated.length === 0) {
          res.status(404).json({ error: 'دفعة التسوية غير موجودة.' });
          return;
        }
        appendAudit(actor.name, actor.role, `تحديث حالة دفعة تسوية إلى ${status}`, id, 'info');
        res.json({ ok: true, id, status });
        return;
      } catch {
        // Fallback below
      }
    }

    const found = memoryBatches.find((b) => b.id === id);
    if (!found) {
      res.status(404).json({ error: 'دفعة التسوية غير موجودة.' });
      return;
    }
    if (!allowedTransitions[found.status]?.includes(status)) {
      res.status(409).json({
        error:
          found.status === 'paid'
            ? 'لا يمكن تعديل دفعة تسوية مدفوعة ومقفلة مالياً.'
            : `لا يمكن نقل دفعة التسوية من (${found.status}) إلى (${status}).`,
      });
      return;
    }
    found.status = status;
    found.updatedAt = now;
    appendAudit(actor.name, actor.role, `تحديث حالة دفعة تسوية إلى ${status}`, id, 'info');
    res.json({ ok: true, id, status });
  });

  // Server-side idempotency endpoint for offline queue replay (scoped to actor.id)
  app.post('/api/offline/replay', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const operationId = String(req.body?.operationId || req.header('X-Idempotency-Key') || '').trim();
    const actionType = String(req.body?.type || 'UNKNOWN').trim().slice(0, 64);
    const endpoint = String(req.body?.endpoint || '').trim().slice(0, 160);
    if (!operationId || operationId.length < 4 || operationId.length > 128) {
      res.status(400).json({ error: 'معرّف العملية (operationId) مطلوب لمنع التكرار.' });
      return;
    }

    if (isSqlConfigured()) {
      try {
        const [existing] = await sqlDb
          .select()
          .from(offlineOperations)
          .where(eq(offlineOperations.operationId, operationId))
          .limit(1);
        if (existing) {
          if (existing.userId !== actor.id) {
            res.status(409).json({
              error: 'معرّف العملية مستخدم مسبقاً لحساب آخر؛ يرجى توليد معرّف فريد.',
            });
            return;
          }
          res.json({
            duplicate: true,
            operationId,
            status: existing.status,
            summary: existing.responseSummary ?? {},
          });
          return;
        }
        const now = new Date().toISOString();
        const responseSummary = { acceptedAt: now, actionType, endpoint };
        await sqlDb.insert(offlineOperations).values({
          operationId,
          userId: actor.id,
          actionType,
          endpoint,
          status: 'applied',
          responseSummary,
          createdAt: now,
        });
        res.status(201).json({ duplicate: false, operationId, status: 'applied', summary: responseSummary });
        return;
      } catch {
        // Fallback below
      }
    }

    const mem = memoryOfflineOps.get(operationId);
    if (mem) {
      if ((mem as { userId?: string }).userId && (mem as { userId?: string }).userId !== actor.id) {
        res.status(409).json({
          error: 'معرّف العملية مستخدم مسبقاً لحساب آخر؛ يرجى توليد معرّف فريد.',
        });
        return;
      }
      res.json({
        duplicate: true,
        operationId,
        status: mem.status,
        summary: mem.responseSummary,
      });
      return;
    }
    const record = {
      userId: actor.id,
      status: 'applied',
      responseSummary: { acceptedAt: new Date().toISOString(), actionType, endpoint },
      createdAt: new Date().toISOString(),
    };
    memoryOfflineOps.set(operationId, record as typeof memoryOfflineOps extends Map<string, infer V> ? V : never);
    res.status(201).json({
      duplicate: false,
      operationId,
      status: record.status,
      summary: record.responseSummary,
    });
  });
}
