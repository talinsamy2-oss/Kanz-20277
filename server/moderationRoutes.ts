import type { Express, Request, Response } from 'express';
import type {
  ContentReport,
  ContentReportTargetType,
  HarajReport,
  ModerationSettings,
  PlatformUser,
} from '../src/types/platform';
import {
  mergeModerationSettings,
  shouldAutoQuarantine,
} from '../src/utils/contentModerationEngine';
import { applyOwnerWarningAndSanction } from './moderationService';
import type { PlatformDatabase } from './app';

export interface ModerationRouteDeps {
  app: Express;
  db: PlatformDatabase;
  withDbLock: <T>(fn: () => Promise<T> | T) => Promise<T>;
  saveDb: () => Promise<void> | void;
  requireActiveActor: (req: Request, res: Response) => PlatformUser | null;
  hasPermission: (user: PlatformUser | null | undefined, perm: any) => boolean;
  appendAudit: (
    actorName: string,
    actorRole: PlatformUser['role'],
    action: string,
    target: string,
    severity?: 'info' | 'warning' | 'critical'
  ) => void;
  dispatchNotification?: (event: any) => void;
}

function canModerateContent(
  actor: PlatformUser,
  hasPermission: ModerationRouteDeps['hasPermission']
): boolean {
  return (
    actor.role === 'admin' ||
    hasPermission(actor, 'admin_dashboard') ||
    hasPermission(actor, 'manage_catalog') ||
    hasPermission(actor, 'manage_security')
  );
}

export function registerModerationRoutes(deps: ModerationRouteDeps): void {
  const {
    app,
    db,
    withDbLock,
    saveDb,
    requireActiveActor,
    hasPermission,
    appendAudit,
    dispatchNotification,
  } = deps;

  const notifyAdminsModeration = (title: string, body: string, targetId: string) => {
    const adminIds = db.users
      .filter(
        (u) =>
          u.accountStatus === 'active' &&
          (u.role === 'admin' ||
            hasPermission(u, 'manage_catalog') ||
            hasPermission(u, 'admin_dashboard'))
      )
      .map((u) => u.id);
    if (adminIds.length === 0) return;
    dispatchNotification?.({
      section: 'admin',
      eventType: 'system_alert',
      kind: 'system:alert',
      title,
      body,
      entityType: 'moderation',
      entityId: targetId,
      targetUserIds: adminIds,
      allowSelf: false,
    });
  };

  // 1. User Community Report on Product / Haraj / Real Estate
  app.post('/api/moderation/reports', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const { targetType, targetId, reason, details } = req.body as {
        targetType?: ContentReportTargetType;
        targetId?: string;
        reason?: string;
        details?: string;
      };

      if (
        targetType !== 'product' &&
        targetType !== 'haraj' &&
        targetType !== 'real_estate'
      ) {
        res.status(400).json({ error: 'نوع العنصر المُبلَّغ عنه غير صالح.' });
        return;
      }
      if (!targetId || typeof targetId !== 'string') {
        res.status(400).json({ error: 'معرّف العنصر مطلوب لإرسال البلاغ.' });
        return;
      }
      if (!reason || typeof reason !== 'string' || reason.trim().length < 3) {
        res.status(400).json({ error: 'يرجى تحديد سبب واضح للبلاغ.' });
        return;
      }

      const duplicate = db.contentReports.some(
        (r) =>
          r.targetType === targetType &&
          r.targetId === targetId &&
          r.reporterId === actor.id &&
          r.status === 'open'
      );
      if (duplicate) {
        res.status(409).json({
          error: 'لقد أرسلت بلاغاً مسبقاً على هذا العنصر وهو قيد المراجعة.',
        });
        return;
      }

      let targetTitle = '';
      let storeId: string | undefined;
      let ownerUserId: string | undefined;
      let ownerName: string | undefined;
      let nextReportsCount = 0;
      let quarantinedNow = false;
      const now = new Date().toISOString();
      const settings = mergeModerationSettings(db.config.moderationSettings);

      if (targetType === 'product') {
        const product = db.products.find((p) => p.id === targetId);
        if (!product) {
          res.status(404).json({ error: 'المنتج غير موجود.' });
          return;
        }
        const store = db.stores.find((s) => s.id === product.storeId);
        targetTitle = product.title;
        storeId = product.storeId;
        ownerUserId = store?.ownerId;
        ownerName = store?.name;
        product.reportsCount = (product.reportsCount || 0) + 1;
        nextReportsCount = product.reportsCount;
        product.updatedAt = now;

        const openForTarget =
          db.contentReports.filter(
            (r) =>
              r.targetType === 'product' &&
              r.targetId === product.id &&
              r.status === 'open'
          ).length + 1;

        if (
          shouldAutoQuarantine(openForTarget, settings) &&
          product.moderationStatus !== 'rejected'
        ) {
          product.moderationStatus = 'quarantined';
          product.moderationReason =
            'تم عزل المنتج تلقائياً لتعدد البلاغات لحين المراجعة الإدارية.';
          quarantinedNow = true;
        }
      } else if (targetType === 'haraj') {
        const listing = db.harajListings.find((l) => l.id === targetId);
        if (!listing) {
          res.status(404).json({ error: 'إعلان الحراج غير موجود.' });
          return;
        }
        targetTitle = listing.title;
        ownerUserId = listing.sellerId;
        ownerName = listing.sellerName;
        listing.reportsCount = (listing.reportsCount || 0) + 1;
        nextReportsCount = listing.reportsCount;
        listing.updatedAt = now;

        const openForTarget =
          db.contentReports.filter(
            (r) =>
              r.targetType === 'haraj' &&
              r.targetId === listing.id &&
              r.status === 'open'
          ).length + 1;

        if (shouldAutoQuarantine(openForTarget, settings)) {
          listing.status = 'suspended';
          listing.moderationStatus = 'quarantined';
          listing.moderationNote =
            'تم عزل الإعلان تلقائياً لتعدد البلاغات لحين المراجعة الإدارية.';
          quarantinedNow = true;
        }

        // Keep legacy harajReports synced as well
        const harajRep: HarajReport = {
          id: `hrep-${Date.now()}-${Math.floor(Math.random() * 900)}`,
          listingId: listing.id,
          listingTitle: listing.title,
          reporterId: actor.id,
          reporterName: actor.name,
          reason: reason.trim().slice(0, 200),
          details: details?.trim().slice(0, 600) || undefined,
          status: 'open',
          createdAt: now,
        };
        db.harajReports.unshift(harajRep);
      } else {
        const ad = db.realEstateAds.find((a) => a.id === targetId);
        if (!ad) {
          res.status(404).json({ error: 'إعلان العقار غير موجود.' });
          return;
        }
        targetTitle = ad.title;
        ownerUserId = ad.publisherId;
        ownerName = ad.publisherName;
        ad.reportsCount = (ad.reportsCount || 0) + 1;
        nextReportsCount = ad.reportsCount;
        ad.updatedAt = now;

        const openForTarget =
          db.contentReports.filter(
            (r) =>
              r.targetType === 'real_estate' &&
              r.targetId === ad.id &&
              r.status === 'open'
          ).length + 1;

        if (shouldAutoQuarantine(openForTarget, settings)) {
          ad.moderationStatus = 'quarantined';
          ad.moderationNote =
            'تم عزل إعلان العقار تلقائياً لتعدد البلاغات لحين المراجعة الإدارية.';
          quarantinedNow = true;
        }
      }

      const report: ContentReport = {
        id: `crep-${Date.now()}-${Math.floor(Math.random() * 900)}`,
        targetType,
        targetId,
        targetTitle,
        storeId,
        ownerUserId,
        ownerName,
        reporterId: actor.id,
        reporterName: actor.name,
        reason: reason.trim().slice(0, 200),
        details: details?.trim().slice(0, 600) || undefined,
        status: 'open',
        createdAt: now,
      };
      db.contentReports.unshift(report);

      appendAudit(
        actor.name,
        actor.role,
        quarantinedNow
          ? `بلاغ وعزل تلقائي (${targetType}): ${targetTitle} — ${report.reason}`
          : `بلاغ محتوى (${targetType}): ${targetTitle} — ${report.reason}`,
        targetId,
        quarantinedNow ? 'critical' : 'warning'
      );

      notifyAdminsModeration(
        quarantinedNow
          ? `عزل تلقائي لعنصر مخالف: ${targetTitle}`
          : `بلاغ جديد على محتوى: ${targetTitle}`,
        `السبب: ${report.reason} (إجمالي البلاغات: ${nextReportsCount})`,
        targetId
      );

      saveDb();
      res.status(201).json({
        report,
        quarantined: quarantinedNow,
        reportsCount: nextReportsCount,
      });
    });
  });

  // 2. Admin: Unified Moderation Queue
  app.get('/api/admin/moderation/queue', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!canModerateContent(actor, hasPermission)) {
      res.status(403).json({ error: 'غير مصرح بالوصول إلى طابور الرقابة.' });
      return;
    }

    const flaggedProducts = db.products.filter(
      (p) =>
        p.moderationStatus === 'pending_review' ||
        p.moderationStatus === 'quarantined' ||
        p.moderationStatus === 'rejected' ||
        (p.reportsCount || 0) > 0
    );
    const flaggedHaraj = db.harajListings.filter(
      (l) =>
        l.status === 'suspended' ||
        l.moderationStatus === 'pending_review' ||
        l.moderationStatus === 'quarantined' ||
        l.moderationStatus === 'rejected' ||
        (l.reportsCount || 0) > 0
    );
    const flaggedRealEstate = (db.realEstateAds || []).filter(
      (a) =>
        a.moderationStatus === 'pending_review' ||
        a.moderationStatus === 'quarantined' ||
        a.moderationStatus === 'rejected' ||
        (a.reportsCount || 0) > 0
    );

    res.json({
      flaggedProducts,
      flaggedHaraj,
      flaggedRealEstate,
      contentReports: db.contentReports,
      moderationSettings: mergeModerationSettings(db.config.moderationSettings),
    });
  });

  // 3. Admin: Moderate Any Product / Haraj / Real Estate Item
  app.patch('/api/admin/moderation/items/:targetType/:targetId', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!canModerateContent(actor, hasPermission)) {
      res.status(403).json({ error: 'غير مصرح باتخاذ إجراءات الرقابة.' });
      return;
    }

    await withDbLock(() => {
      const { targetType, targetId } = req.params as {
        targetType: ContentReportTargetType;
        targetId: string;
      };
      const { action, moderationNote, issueWarning, suspendOwner } = req.body as {
        action?: 'approve' | 'quarantine' | 'reject';
        moderationNote?: string;
        issueWarning?: boolean;
        suspendOwner?: boolean;
      };

      if (action !== 'approve' && action !== 'quarantine' && action !== 'reject') {
        res.status(400).json({ error: 'إجراء الرقابة غير صالح.' });
        return;
      }

      const now = new Date().toISOString();
      const noteText = moderationNote?.trim().slice(0, 300) || undefined;
      let targetTitle = '';
      let ownerUserId: string | undefined;

      if (targetType === 'product') {
        const product = db.products.find((p) => p.id === targetId);
        if (!product) {
          res.status(404).json({ error: 'المنتج غير موجود.' });
          return;
        }
        const store = db.stores.find((s) => s.id === product.storeId);
        targetTitle = product.title;
        ownerUserId = store?.ownerId;
        product.moderationStatus =
          action === 'approve'
            ? 'approved'
            : action === 'quarantine'
              ? 'quarantined'
              : 'rejected';
        product.moderationReason =
          action === 'approve'
            ? undefined
            : noteText || 'تم الحجب من قبل فريق الرقابة لمخالفة سياسات المحتوى.';
        product.moderatedAt = now;
        product.moderatedByName = actor.name;
        product.updatedAt = now;
      } else if (targetType === 'haraj') {
        const listing = db.harajListings.find((l) => l.id === targetId);
        if (!listing) {
          res.status(404).json({ error: 'إعلان الحراج غير موجود.' });
          return;
        }
        targetTitle = listing.title;
        ownerUserId = listing.sellerId;
        listing.moderationStatus =
          action === 'approve'
            ? 'approved'
            : action === 'quarantine'
              ? 'quarantined'
              : 'rejected';
        listing.status = action === 'approve' ? 'active' : 'suspended';
        listing.moderationNote =
          action === 'approve'
            ? undefined
            : noteText || 'تم إيقاف الإعلان من قبل الرقابة.';
        listing.moderatedAt = now;
        listing.moderatedByName = actor.name;
        listing.updatedAt = now;
      } else if (targetType === 'real_estate') {
        const ad = db.realEstateAds.find((a) => a.id === targetId);
        if (!ad) {
          res.status(404).json({ error: 'إعلان العقار غير موجود.' });
          return;
        }
        targetTitle = ad.title;
        ownerUserId = ad.publisherId;
        ad.moderationStatus =
          action === 'approve'
            ? 'approved'
            : action === 'quarantine'
              ? 'quarantined'
              : 'rejected';
        if (action === 'reject') {
          ad.status = 'rejected';
          ad.rejectionReason = noteText || 'تم رفض الإعلان لمخالفة ضوابط المحتوى.';
        } else if (action === 'approve' && ad.status === 'rejected') {
          ad.status = 'active';
          ad.rejectionReason = undefined;
        }
        ad.moderationNote = action === 'approve' ? undefined : noteText;
        ad.moderatedAt = now;
        ad.moderatedByName = actor.name;
        ad.updatedAt = now;
      } else {
        res.status(400).json({ error: 'نوع العنصر غير مدعوم.' });
        return;
      }

      // Resolve any open reports on this target
      db.contentReports.forEach((rep) => {
        if (
          rep.targetType === targetType &&
          rep.targetId === targetId &&
          rep.status === 'open'
        ) {
          rep.status = action === 'approve' ? 'dismissed' : 'action_taken';
          rep.actionTaken =
            action === 'approve'
              ? 'restored'
              : action === 'quarantine'
                ? 'quarantined'
                : 'rejected';
          rep.moderationNote = noteText;
          rep.reviewedByName = actor.name;
          rep.reviewedAt = now;
        }
      });

      let sanctionApplied: string | undefined;
      if (action !== 'approve' && (issueWarning || suspendOwner)) {
        const sanction = applyOwnerWarningAndSanction(db.users, ownerUserId, {
          issueWarning,
          suspendOwner,
        });
        sanctionApplied = sanction.sanctionApplied;
      }

      if (ownerUserId) {
        dispatchNotification?.({
          section: targetType === 'haraj' ? 'haraj' : targetType === 'real_estate' ? 'real_estate' : 'merchant',
          eventType: 'system_alert',
          kind: 'system:alert',
          title:
            action === 'approve'
              ? `تم اعتماد ونشر: ${targetTitle}`
              : `تنبيه رقابة المحتوى بخصوص: ${targetTitle}`,
          body:
            action === 'approve'
              ? 'تمت مراجعة المحتوى واعتماده بنجاح.'
              : `${noteText || 'تم إخفاء العنصر لمخالفته ضوابط المنصة.'}${sanctionApplied ? ` (${sanctionApplied})` : ''}`,
          entityType: targetType,
          entityId: targetId,
          targetUserIds: [ownerUserId],
          allowSelf: true,
        });
      }

      appendAudit(
        actor.name,
        actor.role,
        `قرار رقابة (${action}) على (${targetType}): ${targetTitle}${sanctionApplied ? ` — ${sanctionApplied}` : ''}`,
        targetId,
        action === 'approve' ? 'info' : 'warning'
      );

      saveDb();
      res.json({
        ok: true,
        targetType,
        targetId,
        action,
        sanctionApplied,
        contentReports: db.contentReports,
      });
    });
  });

  // 4. Admin: Resolve Specific Report Directly
  app.patch('/api/admin/moderation/reports/:reportId', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!canModerateContent(actor, hasPermission)) {
      res.status(403).json({ error: 'غير مصرح بمعالجة بلاغات المحتوى.' });
      return;
    }

    await withDbLock(() => {
      const report = db.contentReports.find((r) => r.id === req.params.reportId);
      if (!report) {
        res.status(404).json({ error: 'البلاغ غير موجود.' });
        return;
      }

      const { action, moderationNote, issueWarning } = req.body as {
        action?: 'dismiss' | 'quarantine' | 'reject' | 'restore';
        moderationNote?: string;
        issueWarning?: boolean;
      };

      if (
        action !== 'dismiss' &&
        action !== 'quarantine' &&
        action !== 'reject' &&
        action !== 'restore'
      ) {
        res.status(400).json({ error: 'إجراء معالجة البلاغ غير صالح.' });
        return;
      }

      const now = new Date().toISOString();
      const noteText = moderationNote?.trim().slice(0, 300) || undefined;

      report.status = action === 'dismiss' || action === 'restore' ? 'dismissed' : 'action_taken';
      report.actionTaken =
        action === 'dismiss'
          ? 'none'
          : action === 'restore'
            ? 'restored'
            : action === 'quarantine'
              ? 'quarantined'
              : 'rejected';
      report.moderationNote = noteText;
      report.reviewedByName = actor.name;
      report.reviewedAt = now;

      if (action !== 'dismiss') {
        const nextModStatus =
          action === 'restore'
            ? 'approved'
            : action === 'quarantine'
              ? 'quarantined'
              : 'rejected';

        if (report.targetType === 'product') {
          const prod = db.products.find((p) => p.id === report.targetId);
          if (prod) {
            prod.moderationStatus = nextModStatus;
            prod.moderationReason = action === 'restore' ? undefined : noteText || report.reason;
            prod.moderatedAt = now;
            prod.moderatedByName = actor.name;
          }
        } else if (report.targetType === 'haraj') {
          const lst = db.harajListings.find((l) => l.id === report.targetId);
          if (lst) {
            lst.moderationStatus = nextModStatus;
            lst.status = action === 'restore' ? 'active' : 'suspended';
            lst.moderationNote = action === 'restore' ? undefined : noteText || report.reason;
            lst.moderatedAt = now;
            lst.moderatedByName = actor.name;
          }
        } else if (report.targetType === 'real_estate') {
          const ad = db.realEstateAds.find((a) => a.id === report.targetId);
          if (ad) {
            ad.moderationStatus = nextModStatus;
            if (action === 'reject') {
              ad.status = 'rejected';
              ad.rejectionReason = noteText || report.reason;
            } else if (action === 'restore' && ad.status === 'rejected') {
              ad.status = 'active';
              ad.rejectionReason = undefined;
            }
            ad.moderationNote = action === 'restore' ? undefined : noteText || report.reason;
            ad.moderatedAt = now;
            ad.moderatedByName = actor.name;
          }
        }
      }

      let sanctionApplied: string | undefined;
      if ((action === 'quarantine' || action === 'reject') && issueWarning) {
        const sanction = applyOwnerWarningAndSanction(db.users, report.ownerUserId, {
          issueWarning: true,
        });
        sanctionApplied = sanction.sanctionApplied;
      }

      appendAudit(
        actor.name,
        actor.role,
        `مراجعة بلاغ محتوى (${action}): ${report.targetTitle}`,
        report.targetId,
        action === 'reject' || action === 'quarantine' ? 'warning' : 'info'
      );
      saveDb();
      res.json({ report, sanctionApplied });
    });
  });

  // 5. Admin: Update Content Safety & Anti-Spam Settings
  app.put('/api/admin/moderation/settings', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      !hasPermission(actor, 'manage_security') &&
      !hasPermission(actor, 'manage_commissions') &&
      !hasPermission(actor, 'admin_dashboard')
    ) {
      res.status(403).json({ error: 'غير مصرح بتعديل إعدادات حماية المحتوى.' });
      return;
    }

    await withDbLock(() => {
      const nextSettings = mergeModerationSettings(
        req.body as Partial<ModerationSettings>
      );
      db.config.moderationSettings = nextSettings;
      appendAudit(
        actor.name,
        actor.role,
        `تحديث إعدادات حماية المحتوى (تفعيل: ${nextSettings.enabled ? 'نعم' : 'لا'}، عتبة العزل: ${nextSettings.autoQuarantineReportThreshold})`,
        'سياسة حماية المحتوى',
        'warning'
      );
      saveDb();
      res.json({ moderationSettings: nextSettings, config: db.config });
    });
  });
}
