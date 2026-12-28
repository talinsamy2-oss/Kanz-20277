import { getAuthSessionToken } from './localAppStorage';
import type {
  HelperCharactersAdminConfig,
  HelperKnowledgeRule,
} from '../utils/helperCharactersConfig';
import type { CharacterSectionKey } from '../utils/sectionCharacters';

export interface HelperCharacterConfigBundle {
  ok: boolean;
  sqlBacked: boolean;
  config: HelperCharactersAdminConfig;
  rules: HelperKnowledgeRule[];
  profilesCount: number;
}

export interface HelperCharacterAnalytics {
  ok: boolean;
  sqlBacked: boolean;
  totalEvents: number;
  last24hEvents: number;
  successRate: number;
  avgLatencyMs: number;
  topSections: Array<{ sectionKey: string; count: number }>;
  eventKinds: Array<{ eventKind: string; count: number }>;
  topRules: Array<{ id: string; triggerPhrase: string; sectionKey: string; hitCount: number }>;
  recentEvents: Array<{
    id: string;
    userRole: string;
    sectionKey: string;
    eventKind: string;
    spokenText: string | null;
    actionKind: string | null;
    success: boolean;
    latencyMs: number | null;
    createdAt: string;
  }>;
}

export interface HelperCharacterMemory {
  preferredPaused: boolean;
  posX: number | null;
  posY: number | null;
  lastGreetingAt: string | null;
  frequentCommands: string[];
  updatedAt: string;
}

function authHeaders(json = false): Record<string, string> {
  const headers: Record<string, string> = {};
  const token = (getAuthSessionToken() || '').trim();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}

let cachedRules: HelperKnowledgeRule[] = [];
let rulesExpiresAt = 0;

export async function fetchHelperCharacterBundle(
  forceRefresh = false
): Promise<HelperCharacterConfigBundle | null> {
  try {
    const res = await fetch('/api/helper-characters/config', {
      headers: authHeaders(false),
      cache: forceRefresh ? 'no-store' : 'default',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as HelperCharacterConfigBundle;
    if (Array.isArray(data.rules)) {
      cachedRules = data.rules;
      rulesExpiresAt = Date.now() + 60_000;
    }
    return data;
  } catch {
    return null;
  }
}

export async function getCachedInstantRules(
  forceRefresh = false
): Promise<HelperKnowledgeRule[]> {
  if (!forceRefresh && rulesExpiresAt > Date.now() && cachedRules.length > 0) {
    return cachedRules;
  }
  const bundle = await fetchHelperCharacterBundle(forceRefresh);
  return bundle?.rules || cachedRules;
}

export function invalidateLocalRulesCache(): void {
  rulesExpiresAt = 0;
}

export async function syncHelperCharacterConfigToSql(
  config: HelperCharactersAdminConfig
): Promise<{ ok: boolean; syncedProfiles?: number; error?: string }> {
  try {
    const res = await fetch('/api/helper-characters/config', {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify({ config }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      syncedProfiles?: number;
      error?: string;
    };
    invalidateLocalRulesCache();
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'تعذر مزامنة قاعدة البيانات.' };
    }
    return { ok: true, syncedProfiles: data.syncedProfiles || 0 };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم لمزامنة الإعدادات.' };
  }
}

export async function fetchAdminKnowledgeRules(): Promise<{
  ok: boolean;
  rules: HelperKnowledgeRule[];
  sqlBacked: boolean;
  error?: string;
}> {
  try {
    const res = await fetch('/api/helper-characters/rules', {
      headers: authHeaders(false),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      rules?: HelperKnowledgeRule[];
      sqlBacked?: boolean;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, rules: [], sqlBacked: false, error: data.error };
    }
    return {
      ok: true,
      rules: Array.isArray(data.rules) ? data.rules : [],
      sqlBacked: Boolean(data.sqlBacked),
    };
  } catch {
    return { ok: false, rules: [], sqlBacked: false, error: 'تعذر الاتصال بالخادم.' };
  }
}

export async function createKnowledgeRule(payload: {
  sectionKey: CharacterSectionKey | 'all';
  triggerPhrase: string;
  replyAr: string;
  actionKind?: string;
  targetSection?: CharacterSectionKey | null;
  requiredPermission?: string | null;
  priority?: number;
  enabled?: boolean;
}): Promise<{ ok: boolean; rule?: HelperKnowledgeRule; error?: string }> {
  try {
    const res = await fetch('/api/helper-characters/rules', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      rule?: HelperKnowledgeRule;
      error?: string;
    };
    if (!res.ok || !data.ok) return { ok: false, error: data.error };
    invalidateLocalRulesCache();
    return { ok: true, rule: data.rule };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم.' };
  }
}

export async function updateKnowledgeRule(
  id: string,
  patch: Partial<{
    sectionKey: CharacterSectionKey | 'all';
    triggerPhrase: string;
    replyAr: string;
    actionKind: string;
    targetSection: CharacterSectionKey | null;
    priority: number;
    enabled: boolean;
  }>
): Promise<{ ok: boolean; rule?: HelperKnowledgeRule; error?: string }> {
  try {
    const res = await fetch(`/api/helper-characters/rules/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: authHeaders(true),
      body: JSON.stringify(patch),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      rule?: HelperKnowledgeRule;
      error?: string;
    };
    if (!res.ok || !data.ok) return { ok: false, error: data.error };
    invalidateLocalRulesCache();
    return { ok: true, rule: data.rule };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم.' };
  }
}

export async function deleteKnowledgeRule(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/helper-characters/rules/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(false),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) return { ok: false, error: data.error };
    invalidateLocalRulesCache();
    return { ok: true };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم.' };
  }
}

export function recordRuleHitFireAndForget(ruleId: string): void {
  if (!getAuthSessionToken()) return;
  void fetch(`/api/helper-characters/rules/${encodeURIComponent(ruleId)}/hit`, {
    method: 'POST',
    headers: authHeaders(false),
  }).catch(() => undefined);
}

export function recordCharacterEventFireAndForget(payload: {
  sectionKey: CharacterSectionKey;
  eventKind:
    | 'voice_command'
    | 'instant_rule'
    | 'ai_reply'
    | 'proactive_tip'
    | 'section_greet'
    | 'order_alert'
    | 'pause_toggle'
    | 'error';
  spokenText?: string;
  actionKind?: string;
  success?: boolean;
  latencyMs?: number;
}): void {
  if (!getAuthSessionToken()) return;
  void fetch('/api/helper-characters/events', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  }).catch(() => undefined);
}

export async function fetchHelperCharacterAnalytics(): Promise<HelperCharacterAnalytics | null> {
  try {
    const res = await fetch('/api/helper-characters/analytics', {
      headers: authHeaders(false),
    });
    if (!res.ok) return null;
    return (await res.json()) as HelperCharacterAnalytics;
  } catch {
    return null;
  }
}

export async function fetchUserCharacterMemory(): Promise<HelperCharacterMemory | null> {
  if (!getAuthSessionToken()) return null;
  try {
    const res = await fetch('/api/helper-characters/memory', {
      headers: authHeaders(false),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      memory?: HelperCharacterMemory | null;
    };
    return data.memory || null;
  } catch {
    return null;
  }
}

export function saveUserCharacterMemoryFireAndForget(payload: {
  preferredPaused: boolean;
  posX: number | null;
  posY: number | null;
  frequentCommands?: string[];
}): void {
  if (!getAuthSessionToken()) return;
  void fetch('/api/helper-characters/memory', {
    method: 'PUT',
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  }).catch(() => undefined);
}
