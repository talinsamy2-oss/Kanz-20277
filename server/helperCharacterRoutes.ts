import type express from 'express';
import crypto from 'node:crypto';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db as sqlDb, isSqlConfigured, withPgRetry } from '../src/db/index';
import {
  helperCharacterEvents,
  helperCharacterKnowledge,
  helperCharacterMemories,
  helperCharacterProfiles,
} from '../src/db/schema';
import type { PermissionKey, PlatformUser } from '../src/types/platform';
import type { PlatformDatabase } from './app';
import {
  ALL_CHARACTER_SECTIONS,
  DEFAULT_HELPER_CHARACTERS_CONFIG,
  sanitizeHelperCharactersConfig,
  type HelperCharactersAdminConfig,
  type HelperKnowledgeRule,
  type SectionCharacterOverride,
} from '../src/utils/helperCharactersConfig';
import {
  ALL_EXPRESSIVE_MASCOT_IDS,
  SECTION_CHARACTER_PROFILES,
  type CharacterSectionKey,
  type ExpressiveMascotId,
} from '../src/utils/sectionCharacters';
import { sanitizePlainText } from './security';

export interface HelperCharacterRouteDeps {
  app: express.Express;
  db: PlatformDatabase;
  withDbLock?: <T>(fn: () => T | Promise<T>) => Promise<T>;
  saveDb?: () => void;
  requireActiveActor: (req: express.Request, res: express.Response) => PlatformUser | null;
  enforcePermission: (
    req: express.Request,
    res: express.Response,
    permission: PermissionKey
  ) => PlatformUser | null;
  checkRateLimit: (
    req: express.Request,
    res: express.Response,
    bucket: string,
    maxRequests: number,
    windowMs: number,
    actorId?: string
  ) => boolean;
  appendAudit: (
    actorName: string,
    actorRole: PlatformUser['role'],
    action: string,
    target: string,
    severity?: 'info' | 'warning' | 'critical'
  ) => void;
}

const VALID_SECTIONS = new Set<string>(ALL_CHARACTER_SECTIONS);
const VALID_SECTIONS_OR_ALL = new Set<string>(['all', ...ALL_CHARACTER_SECTIONS]);
const VALID_MASCOTS = new Set<string>(ALL_EXPRESSIVE_MASCOT_IDS);
const VALID_EVENT_KINDS = new Set<string>([
  'voice_command',
  'instant_rule',
  'ai_reply',
  'proactive_tip',
  'section_greet',
  'order_alert',
  'pause_toggle',
  'error',
]);
const VALID_ACTION_KINDS = new Set<string>([
  'reply_only',
  'navigate_section',
  'open_cart',
  'accept_order',
  'pause_voice',
]);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

interface ConfigCacheEntry {
  expiresAt: number;
  profiles: Record<string, SectionCharacterOverride>;
  rules: HelperKnowledgeRule[];
  sqlBacked: boolean;
}

let cachedBundle: ConfigCacheEntry | null = null;
const CACHE_TTL_MS = 30_000;

export function invalidateHelperCharacterCache(): void {
  cachedBundle = null;
}

function readGlobalConfigFromDb(db: PlatformDatabase): HelperCharactersAdminConfig {
  const aiSettings = db.config?.aiAssistantSettings;
  return sanitizeHelperCharactersConfig(
    aiSettings?.helperCharactersConfig || DEFAULT_HELPER_CHARACTERS_CONFIG
  );
}

function mergeDbProfilesIntoConfig(
  base: HelperCharactersAdminConfig,
  dbProfiles: Record<string, SectionCharacterOverride>
): HelperCharactersAdminConfig {
  const mergedOverrides: Partial<Record<CharacterSectionKey, SectionCharacterOverride>> = {
    ...(base.sectionOverrides || {}),
  };
  for (const [sec, ov] of Object.entries(dbProfiles)) {
    if (!VALID_SECTIONS.has(sec)) continue;
    mergedOverrides[sec as CharacterSectionKey] = {
      ...(mergedOverrides[sec as CharacterSectionKey] || {}),
      ...ov,
    };
  }
  return sanitizeHelperCharactersConfig({
    ...base,
    sectionOverrides: mergedOverrides,
  });
}

function mapRuleRow(row: typeof helperCharacterKnowledge.$inferSelect): HelperKnowledgeRule {
  return {
    id: row.id,
    sectionKey: (VALID_SECTIONS_OR_ALL.has(row.sectionKey)
      ? row.sectionKey
      : 'all') as CharacterSectionKey | 'all',
    triggerPhrase: row.triggerPhrase,
    replyAr: row.replyAr,
    actionKind: row.actionKind,
    targetSection: (row.targetSection && VALID_SECTIONS.has(row.targetSection)
      ? row.targetSection
      : null) as CharacterSectionKey | null,
    requiredPermission: row.requiredPermission,
    priority: row.priority,
    enabled: row.enabled,
    hitCount: row.hitCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function loadBundleFromSql(): Promise<ConfigCacheEntry> {
  const now = Date.now();
  if (cachedBundle && cachedBundle.expiresAt > now) {
    return cachedBundle;
  }

  if (!isSqlConfigured()) {
    return { expiresAt: now + CACHE_TTL_MS, profiles: {}, rules: [], sqlBacked: false };
  }

  try {
    const [profileRows, ruleRows] = await withPgRetry(async () =>
      Promise.all([
        sqlDb.select().from(helperCharacterProfiles),
        sqlDb
          .select()
          .from(helperCharacterKnowledge)
          .where(eq(helperCharacterKnowledge.enabled, true))
          .orderBy(desc(helperCharacterKnowledge.priority)),
      ])
    );

    const profiles: Record<string, SectionCharacterOverride> = {};
    for (const row of profileRows) {
      if (!VALID_SECTIONS.has(row.sectionKey)) continue;
      const entry: SectionCharacterOverride = {
        enabled: row.enabled,
        nameAr: row.nameAr,
        greetingAr: row.greetingAr,
      };
      if (row.roleAr) entry.roleAr = row.roleAr;
      if (row.voiceHint) entry.voiceHint = row.voiceHint;
      if (VALID_MASCOTS.has(row.mascotId)) {
        entry.mascotId = row.mascotId as ExpressiveMascotId;
      }
      if (row.accentHex && HEX_COLOR_RE.test(row.accentHex)) {
        entry.accentHex = row.accentHex;
      }
      if (row.ringHex && HEX_COLOR_RE.test(row.ringHex)) {
        entry.ringHex = row.ringHex;
      }
      profiles[row.sectionKey] = entry;
    }

    const entry: ConfigCacheEntry = {
      expiresAt: now + CACHE_TTL_MS,
      profiles,
      rules: ruleRows.map(mapRuleRow),
      sqlBacked: true,
    };
    cachedBundle = entry;
    return entry;
  } catch (err) {
    console.warn(
      'helperCharacterRoutes: SQL bundle fallback used:',
      err instanceof Error ? err.message : String(err)
    );
    return { expiresAt: now + 5_000, profiles: {}, rules: [], sqlBacked: false };
  }
}

export function registerHelperCharacterRoutes(deps: HelperCharacterRouteDeps): void {
  const {
    app,
    db,
    withDbLock,
    saveDb,
    requireActiveActor,
    enforcePermission,
    checkRateLimit,
    appendAudit,
  } = deps;

  // 1. Public fast cached config + enabled instant rules bundle
  app.get('/api/helper-characters/config', async (req, res) => {
    if (!checkRateLimit(req, res, 'helper-char-config', 90, 60_000)) return;
    const bundle = await loadBundleFromSql();
    const baseConfig = readGlobalConfigFromDb(db);
    const config = mergeDbProfilesIntoConfig(baseConfig, bundle.profiles);
    res.setHeader('Cache-Control', 'private, max-age=15');
    return res.json({
      ok: true,
      sqlBacked: bundle.sqlBacked,
      config,
      rules: bundle.rules,
      profilesCount: Object.keys(bundle.profiles).length,
    });
  });

  // 2. Admin update global config + upsert per-section rows into PostgreSQL
  app.put('/api/helper-characters/config', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_ai_settings');
    if (!actor) return;
    if (!checkRateLimit(req, res, 'helper-char-config-write', 25, 60_000, actor.id)) return;

    const incoming = req.body?.config;
    if (!incoming || typeof incoming !== 'object') {
      return res.status(400).json({ ok: false, error: 'بيانات الإعدادات غير صالحة.' });
    }

    const sanitized = sanitizeHelperCharactersConfig(incoming as Partial<HelperCharactersAdminConfig>);
    const runSave = async () => {
      if (db.config?.aiAssistantSettings) {
        db.config.aiAssistantSettings = {
          ...db.config.aiAssistantSettings,
          helperCharactersConfig: sanitized,
        };
      }
      await saveDb?.();
    };
    if (withDbLock) {
      await withDbLock(runSave);
    } else {
      await runSave();
    }

    let syncedRows = 0;
    if (isSqlConfigured()) {
      try {
        const nowIso = new Date().toISOString();
        for (const sec of ALL_CHARACTER_SECTIONS) {
          const base = SECTION_CHARACTER_PROFILES[sec];
          const ov = sanitized.sectionOverrides?.[sec] || {};
          const mascotId = ov.mascotId && VALID_MASCOTS.has(ov.mascotId) ? ov.mascotId : base.mascotId;
          await withPgRetry(async () =>
            sqlDb
              .insert(helperCharacterProfiles)
              .values({
                sectionKey: sec,
                enabled: ov.enabled !== false,
                mascotId,
                nameAr: ov.nameAr || base.nameAr,
                roleAr: ov.roleAr || base.roleAr,
                greetingAr: ov.greetingAr || base.greetingAr,
                accentHex: ov.accentHex || base.accentHex,
                ringHex: ov.ringHex || base.ringHex,
                voiceHint: ov.voiceHint || null,
                updatedBy: actor.id,
                updatedAt: nowIso,
              })
              .onConflictDoUpdate({
                target: helperCharacterProfiles.sectionKey,
                set: {
                  enabled: ov.enabled !== false,
                  mascotId,
                  nameAr: ov.nameAr || base.nameAr,
                  roleAr: ov.roleAr || base.roleAr,
                  greetingAr: ov.greetingAr || base.greetingAr,
                  accentHex: ov.accentHex || base.accentHex,
                  ringHex: ov.ringHex || base.ringHex,
                  voiceHint: ov.voiceHint || null,
                  updatedBy: actor.id,
                  updatedAt: nowIso,
                },
              })
          );
          syncedRows += 1;
        }
      } catch (err) {
        console.warn(
          'helperCharacterRoutes: profile upsert error:',
          err instanceof Error ? err.message : String(err)
        );
      }
    }

    invalidateHelperCharacterCache();
    appendAudit(
      actor.name,
      actor.role,
      'تحديث إعدادات شخصيات المساعدة الصوتية 3D',
      `تم مزامنة ${syncedRows} واجهة`,
      'info'
    );

    return res.json({
      ok: true,
      config: sanitized,
      syncedProfiles: syncedRows,
    });
  });

  // 3. Admin CRUD for instant voice knowledge rules
  app.get('/api/helper-characters/rules', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_ai_settings');
    if (!actor) return;
    if (!isSqlConfigured()) {
      return res.json({ ok: true, rules: [], sqlBacked: false });
    }
    try {
      const rows = await withPgRetry(async () =>
        sqlDb
          .select()
          .from(helperCharacterKnowledge)
          .orderBy(desc(helperCharacterKnowledge.priority), desc(helperCharacterKnowledge.updatedAt))
      );
      return res.json({ ok: true, rules: rows.map(mapRuleRow), sqlBacked: true });
    } catch (err) {
      return res.status(503).json({
        ok: false,
        error: err instanceof Error ? err.message : 'تعذر قراءة قواعد الرد الفوري.',
      });
    }
  });

  app.post('/api/helper-characters/rules', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_ai_settings');
    if (!actor) return;
    if (!checkRateLimit(req, res, 'helper-char-rule-write', 30, 60_000, actor.id)) return;
    if (!isSqlConfigured()) {
      return res.status(503).json({ ok: false, error: 'قاعدة البيانات غير مهيأة حالياً.' });
    }

    const sectionKey = String(req.body?.sectionKey || 'all').trim();
    const triggerPhrase = sanitizePlainText(String(req.body?.triggerPhrase || '')).slice(0, 180);
    const replyAr = sanitizePlainText(String(req.body?.replyAr || '')).slice(0, 280);
    const actionKind = req.body?.actionKind ? String(req.body.actionKind).trim() : 'reply_only';
    const targetSection = req.body?.targetSection ? String(req.body.targetSection).trim() : null;
    const requiredPermission = req.body?.requiredPermission
      ? sanitizePlainText(String(req.body.requiredPermission)).slice(0, 64)
      : null;
    const priorityNum = Number(req.body?.priority ?? 10);
    const priority = Number.isFinite(priorityNum) ? Math.max(1, Math.min(100, Math.round(priorityNum))) : 10;
    const enabled = req.body?.enabled !== false;

    if (!VALID_SECTIONS_OR_ALL.has(sectionKey)) {
      return res.status(400).json({ ok: false, error: 'الواجهة المحددة غير صالحة.' });
    }
    if (triggerPhrase.length < 2 || replyAr.length < 2) {
      return res.status(400).json({ ok: false, error: 'أدخل عبارة التفعيل والرد الصوتي بشكل صحيح.' });
    }
    if (!VALID_ACTION_KINDS.has(actionKind)) {
      return res.status(400).json({ ok: false, error: 'نوع الإجراء غير صالح.' });
    }
    if (targetSection && !VALID_SECTIONS.has(targetSection)) {
      return res.status(400).json({ ok: false, error: 'الواجهة المستهدفة غير صالحة.' });
    }

    const id = `hkr_${crypto.randomBytes(6).toString('hex')}`;
    const nowIso = new Date().toISOString();

    try {
      const [inserted] = await withPgRetry(async () =>
        sqlDb
          .insert(helperCharacterKnowledge)
          .values({
            id,
            sectionKey,
            triggerPhrase,
            replyAr,
            actionKind,
            targetSection,
            requiredPermission: requiredPermission || null,
            priority,
            enabled,
            hitCount: 0,
            createdBy: actor.id,
            createdAt: nowIso,
            updatedAt: nowIso,
          })
          .returning()
      );
      invalidateHelperCharacterCache();
      appendAudit(actor.name, actor.role, 'إضافة قاعدة رد فوري للشخصيات', triggerPhrase, 'info');
      return res.status(201).json({ ok: true, rule: mapRuleRow(inserted) });
    } catch (err) {
      return res.status(503).json({
        ok: false,
        error: err instanceof Error ? err.message : 'تعذر حفظ القاعدة.',
      });
    }
  });

  app.patch('/api/helper-characters/rules/:id', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_ai_settings');
    if (!actor) return;
    if (!isSqlConfigured()) {
      return res.status(503).json({ ok: false, error: 'قاعدة البيانات غير مهيأة حالياً.' });
    }

    const ruleId = String(req.params.id || '').trim();
    if (!ruleId || ruleId.length > 64) {
      return res.status(400).json({ ok: false, error: 'معرف القاعدة غير صالح.' });
    }

    const patch: Partial<typeof helperCharacterKnowledge.$inferInsert> = {
      updatedAt: new Date().toISOString(),
    };
    if (typeof req.body?.sectionKey === 'string' && VALID_SECTIONS_OR_ALL.has(req.body.sectionKey)) {
      patch.sectionKey = req.body.sectionKey;
    }
    if (typeof req.body?.triggerPhrase === 'string') {
      const clean = sanitizePlainText(req.body.triggerPhrase).slice(0, 180);
      if (clean.length < 2) {
        return res.status(400).json({ ok: false, error: 'عبارة التفعيل قصيرة جداً.' });
      }
      patch.triggerPhrase = clean;
    }
    if (typeof req.body?.replyAr === 'string') {
      const clean = sanitizePlainText(req.body.replyAr).slice(0, 280);
      if (clean.length < 2) {
        return res.status(400).json({ ok: false, error: 'الرد الصوتي قصير جداً.' });
      }
      patch.replyAr = clean;
    }
    if (typeof req.body?.actionKind === 'string' && VALID_ACTION_KINDS.has(req.body.actionKind)) {
      patch.actionKind = req.body.actionKind;
    }
    if (req.body?.targetSection === null) {
      patch.targetSection = null;
    } else if (typeof req.body?.targetSection === 'string' && VALID_SECTIONS.has(req.body.targetSection)) {
      patch.targetSection = req.body.targetSection;
    }
    if (typeof req.body?.priority === 'number' && Number.isFinite(req.body.priority)) {
      patch.priority = Math.max(1, Math.min(100, Math.round(req.body.priority)));
    }
    if (typeof req.body?.enabled === 'boolean') {
      patch.enabled = req.body.enabled;
    }

    try {
      const [updated] = await withPgRetry(async () =>
        sqlDb
          .update(helperCharacterKnowledge)
          .set(patch)
          .where(eq(helperCharacterKnowledge.id, ruleId))
          .returning()
      );
      if (!updated) {
        return res.status(404).json({ ok: false, error: 'القاعدة غير موجودة.' });
      }
      invalidateHelperCharacterCache();
      return res.json({ ok: true, rule: mapRuleRow(updated) });
    } catch (err) {
      return res.status(503).json({
        ok: false,
        error: err instanceof Error ? err.message : 'تعذر تحديث القاعدة.',
      });
    }
  });

  app.delete('/api/helper-characters/rules/:id', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_ai_settings');
    if (!actor) return;
    if (!isSqlConfigured()) {
      return res.status(503).json({ ok: false, error: 'قاعدة البيانات غير مهيأة حالياً.' });
    }

    const ruleId = String(req.params.id || '').trim();
    if (!ruleId || ruleId.length > 64) {
      return res.status(400).json({ ok: false, error: 'معرف القاعدة غير صالح.' });
    }
    try {
      const deleted = await withPgRetry(async () =>
        sqlDb
          .delete(helperCharacterKnowledge)
          .where(eq(helperCharacterKnowledge.id, ruleId))
          .returning({ id: helperCharacterKnowledge.id })
      );
      if (deleted.length === 0) {
        return res.status(404).json({ ok: false, error: 'القاعدة غير موجودة.' });
      }
      invalidateHelperCharacterCache();
      appendAudit(actor.name, actor.role, 'حذف قاعدة رد فوري للشخصيات', ruleId, 'info');
      return res.json({ ok: true, id: ruleId });
    } catch (err) {
      return res.status(503).json({
        ok: false,
        error: err instanceof Error ? err.message : 'تعذر حذف القاعدة.',
      });
    }
  });

  // 4. Fire-and-forget hit counter when an instant rule answers
  app.post('/api/helper-characters/rules/:id/hit', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res, 'helper-char-hit', 60, 60_000, actor.id)) return;
    const ruleId = String(req.params.id || '').trim();
    if (!ruleId || ruleId.length > 64 || !isSqlConfigured()) {
      return res.json({ ok: true });
    }
    try {
      await sqlDb
        .update(helperCharacterKnowledge)
        .set({ hitCount: sql`${helperCharacterKnowledge.hitCount} + 1` })
        .where(eq(helperCharacterKnowledge.id, ruleId));
    } catch {
      // non-fatal telemetry
    }
    return res.json({ ok: true });
  });

  // 5. Authenticated lightweight event log
  app.post('/api/helper-characters/events', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res, 'helper-char-events', 80, 60_000, actor.id)) return;
    if (!isSqlConfigured()) {
      return res.json({ ok: true, stored: false });
    }

    const sectionKey = String(req.body?.sectionKey || 'storefront').trim();
    const eventKind = String(req.body?.eventKind || 'voice_command').trim();
    if (!VALID_SECTIONS.has(sectionKey) || !VALID_EVENT_KINDS.has(eventKind)) {
      return res.status(400).json({ ok: false, error: 'بيانات الحدث غير صالحة.' });
    }

    const spokenText = req.body?.spokenText
      ? sanitizePlainText(String(req.body.spokenText)).slice(0, 220)
      : null;
    const actionKind = req.body?.actionKind
      ? sanitizePlainText(String(req.body.actionKind)).slice(0, 48)
      : null;
    const success = req.body?.success !== false;
    const rawLatency = Number(req.body?.latencyMs);
    const latencyMs =
      Number.isFinite(rawLatency) && rawLatency >= 0 && rawLatency <= 60_000
        ? Math.round(rawLatency)
        : null;

    try {
      await sqlDb.insert(helperCharacterEvents).values({
        id: `hce_${crypto.randomBytes(6).toString('hex')}`,
        userId: actor.id,
        userRole: actor.role,
        sectionKey,
        eventKind,
        spokenText,
        actionKind,
        success,
        latencyMs,
        createdAt: new Date().toISOString(),
      });
      return res.json({ ok: true, stored: true });
    } catch {
      return res.json({ ok: true, stored: false });
    }
  });

  // 6. Admin Analytics Dashboard
  app.get('/api/helper-characters/analytics', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_ai_settings');
    if (!actor) return;
    if (!isSqlConfigured()) {
      return res.json({
        ok: true,
        sqlBacked: false,
        totalEvents: 0,
        last24hEvents: 0,
        successRate: 100,
        avgLatencyMs: 0,
        topSections: [],
        eventKinds: [],
        topRules: [],
        recentEvents: [],
      });
    }

    try {
      const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const [totalsRows, last24hRows, bySectionRows, byKindRows, recentRows, topRulesRows] =
        await withPgRetry(async () =>
          Promise.all([
            sqlDb
              .select({
                total: sql<number>`count(*)::int`,
                okCount: sql<number>`sum(case when ${helperCharacterEvents.success} then 1 else 0 end)::int`,
                avgLatency: sql<number>`coalesce(round(avg(${helperCharacterEvents.latencyMs})), 0)::int`,
              })
              .from(helperCharacterEvents),
            sqlDb
              .select({ count: sql<number>`count(*)::int` })
              .from(helperCharacterEvents)
              .where(gte(helperCharacterEvents.createdAt, sinceIso)),
            sqlDb
              .select({
                sectionKey: helperCharacterEvents.sectionKey,
                count: sql<number>`count(*)::int`,
              })
              .from(helperCharacterEvents)
              .groupBy(helperCharacterEvents.sectionKey)
              .orderBy(sql`count(*) desc`)
              .limit(8),
            sqlDb
              .select({
                eventKind: helperCharacterEvents.eventKind,
                count: sql<number>`count(*)::int`,
              })
              .from(helperCharacterEvents)
              .groupBy(helperCharacterEvents.eventKind)
              .orderBy(sql`count(*) desc`),
            sqlDb
              .select({
                id: helperCharacterEvents.id,
                userRole: helperCharacterEvents.userRole,
                sectionKey: helperCharacterEvents.sectionKey,
                eventKind: helperCharacterEvents.eventKind,
                spokenText: helperCharacterEvents.spokenText,
                actionKind: helperCharacterEvents.actionKind,
                success: helperCharacterEvents.success,
                latencyMs: helperCharacterEvents.latencyMs,
                createdAt: helperCharacterEvents.createdAt,
              })
              .from(helperCharacterEvents)
              .orderBy(desc(helperCharacterEvents.createdAt))
              .limit(20),
            sqlDb
              .select({
                id: helperCharacterKnowledge.id,
                triggerPhrase: helperCharacterKnowledge.triggerPhrase,
                sectionKey: helperCharacterKnowledge.sectionKey,
                hitCount: helperCharacterKnowledge.hitCount,
              })
              .from(helperCharacterKnowledge)
              .orderBy(desc(helperCharacterKnowledge.hitCount))
              .limit(6),
          ])
        );

      const total = Number(totalsRows[0]?.total || 0);
      const okCount = Number(totalsRows[0]?.okCount || 0);
      const avgLatencyMs = Number(totalsRows[0]?.avgLatency || 0);
      const successRate = total > 0 ? Math.round((okCount / total) * 100) : 100;

      return res.json({
        ok: true,
        sqlBacked: true,
        totalEvents: total,
        last24hEvents: Number(last24hRows[0]?.count || 0),
        successRate,
        avgLatencyMs,
        topSections: bySectionRows,
        eventKinds: byKindRows,
        topRules: topRulesRows,
        recentEvents: recentRows,
      });
    } catch (err) {
      return res.status(503).json({
        ok: false,
        error: err instanceof Error ? err.message : 'تعذر تحميل الإحصائيات.',
      });
    }
  });

  // 7. Authenticated per-user cross-device memory sync
  app.get('/api/helper-characters/memory', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!isSqlConfigured()) {
      return res.json({ ok: true, memory: null, sqlBacked: false });
    }
    try {
      const [row] = await withPgRetry(async () =>
        sqlDb
          .select()
          .from(helperCharacterMemories)
          .where(
            and(
              eq(helperCharacterMemories.userId, actor.id),
              eq(helperCharacterMemories.sectionKey, 'global')
            )
          )
          .limit(1)
      );
      return res.json({
        ok: true,
        sqlBacked: true,
        memory: row
          ? {
              preferredPaused: row.preferredPaused,
              posX: row.posX,
              posY: row.posY,
              lastGreetingAt: row.lastGreetingAt,
              frequentCommands: Array.isArray(row.frequentCommandsJson)
                ? row.frequentCommandsJson
                : [],
              updatedAt: row.updatedAt,
            }
          : null,
      });
    } catch {
      return res.json({ ok: true, memory: null, sqlBacked: false });
    }
  });

  app.put('/api/helper-characters/memory', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res, 'helper-char-memory', 40, 60_000, actor.id)) return;
    if (!isSqlConfigured()) {
      return res.json({ ok: true, stored: false });
    }

    const preferredPaused =
      typeof req.body?.preferredPaused === 'boolean' ? req.body.preferredPaused : false;
    const rawX = Number(req.body?.posX);
    const rawY = Number(req.body?.posY);
    const posX =
      req.body?.posX !== null && Number.isFinite(rawX)
        ? Math.max(0, Math.min(4000, Math.round(rawX)))
        : null;
    const posY =
      req.body?.posY !== null && Number.isFinite(rawY)
        ? Math.max(0, Math.min(4000, Math.round(rawY)))
        : null;
    const frequentCommands = Array.isArray(req.body?.frequentCommands)
      ? req.body.frequentCommands
          .filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0)
          .map((v: string) => sanitizePlainText(v).slice(0, 64))
          .slice(0, 8)
      : [];
    const nowIso = new Date().toISOString();
    const id = `hcm_${actor.id}_global`;

    try {
      await withPgRetry(async () =>
        sqlDb
          .insert(helperCharacterMemories)
          .values({
            id,
            userId: actor.id,
            sectionKey: 'global',
            preferredPaused,
            posX,
            posY,
            lastGreetingAt: nowIso,
            frequentCommandsJson: frequentCommands,
            updatedAt: nowIso,
          })
          .onConflictDoUpdate({
            target: [helperCharacterMemories.userId, helperCharacterMemories.sectionKey],
            set: {
              preferredPaused,
              posX,
              posY,
              lastGreetingAt: nowIso,
              frequentCommandsJson: frequentCommands,
              updatedAt: nowIso,
            },
          })
      );
      return res.json({ ok: true, stored: true });
    } catch {
      return res.json({ ok: true, stored: false });
    }
  });
}
