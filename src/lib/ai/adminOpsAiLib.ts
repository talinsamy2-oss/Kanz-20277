import {
  invokeInterfaceAiAssistant,
  readAiClientAuthHeaders,
  type AiInterfaceDomain,
  type DomainAssistantResponse,
  type InterfaceAiLibraryDescriptor,
  type PrivateAiConfigUpdateInput,
  type PrivateAiPublicConfig,
} from './privateModelCore';
import type {
  SovereignEvaluationSummary,
  SovereignTrainingEntry,
  SovereignTrainingInput,
} from './sovereignNlpCore';

import type {
  GeminiMentorState,
  SovereignPronunciationRule,
  SovereignSynonymGroup,
  SovereignVoiceScriptEntry,
} from './sovereignSpeechLexicon';
import type { YemeniDialectRegion } from '../../types/platform';

export const ADMIN_OPS_AI_DOMAIN = 'admin_ops' as const;

export interface SovereignTrainingSummary {
  modelId: string;
  externalDependencies: number;
  offlineCapable: boolean;
  indexedDocumentsCount: number;
  trainingRulesTotal: number;
  trainingRulesActive: number;
  geminiTrainedRulesCount?: number;
  pronunciationsCount?: number;
  synonymsCount?: number;
  voiceScriptsCount?: number;
  voiceBankClipsCount?: number;
  mentorEnabled?: boolean;
  mentorLastCycleAt?: string;
  mentorTotalCycles?: number;
  personasCount?: number;
  activePersonaName?: string;
  storesCount?: number;
  productsCount?: number;
  capabilities: string[];
}

export interface GeminiMentorStatusResponse {
  mentorState: GeminiMentorState;
  cloudGeminiConfigured: boolean;
  pronunciationRules: SovereignPronunciationRule[];
  synonymGroups: SovereignSynonymGroup[];
  voiceLibrary: SovereignVoiceScriptEntry[];
  voiceBankStats: { clipsCount: number; totalBytes: number };
  summary: SovereignTrainingSummary;
}

export interface GeminiMentorRunCycleResponse {
  success: boolean;
  status: 'success' | 'partial' | 'cooldown' | 'disabled';
  modelUsed: string;
  repliesAdded: number;
  pronunciationsAdded: number;
  synonymsAdded: number;
  voiceScriptsAdded: number;
  voiceClipsCached: number;
  gapsResolved: number;
  summaryAr: string;
  mentorState: GeminiMentorState;
  pronunciationRules: SovereignPronunciationRule[];
  synonymGroups: SovereignSynonymGroup[];
  voiceLibrary: SovereignVoiceScriptEntry[];
  voiceBankStats: { clipsCount: number; totalBytes: number };
  summary: SovereignTrainingSummary;
  trainingEntries?: SovereignTrainingEntry[];
}

export interface PrivateAiStatusResponse {
  config: PrivateAiPublicConfig;
  libraries: InterfaceAiLibraryDescriptor[];
  envPrivateKeyConfigured: boolean;
  cloudGeminiConfigured: boolean;
  trainingEntries?: SovereignTrainingEntry[];
  trainingSummary?: SovereignTrainingSummary;
}

export interface PrivateAiProbeResponse {
  reachable: boolean;
  latencyMs: number;
  modelId: string;
  protocol: string;
  replyPreview?: string;
  error?: string;
}

export interface SovereignKnowledgeGap {
  id: string;
  query: string;
  domain: AiInterfaceDomain | 'all';
  source: 'low_confidence' | 'kanz_live' | 'user_feedback';
  confidencePercent?: number;
  lastReplyPreview?: string;
  occurrences: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface SovereignImportResult {
  success: boolean;
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  summary?: SovereignTrainingSummary;
  entries: SovereignTrainingEntry[];
}

export interface SovereignExportPayload {
  schemaVersion: number;
  modelId: string;
  exportedAt: string;
  entries: SovereignTrainingEntry[];
}

interface SovereignTrainingPayload {
  entries?: SovereignTrainingEntry[];
  entry?: SovereignTrainingEntry;
  summary?: SovereignTrainingSummary;
  addedCount?: number;
  updatedCount?: number;
  skippedCount?: number;
  error?: string;
}

function extractEntries(data: unknown): SovereignTrainingEntry[] {
  if (Array.isArray(data)) return data as SovereignTrainingEntry[];
  if (data && typeof data === 'object' && Array.isArray((data as SovereignTrainingPayload).entries)) {
    return (data as SovereignTrainingPayload).entries as SovereignTrainingEntry[];
  }
  return [];
}

export const adminOpsAiLib = {
  domain: ADMIN_OPS_AI_DOMAIN,

  async fetchPrivateAiStatus(
    signal?: AbortSignal
  ): Promise<PrivateAiStatusResponse> {
    const res = await fetch('/api/ai/private-model', {
      method: 'GET',
      credentials: 'include',
      signal,
      headers: readAiClientAuthHeaders(),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<PrivateAiStatusResponse> & {
      error?: string;
    };
    if (!res.ok || !data.config) {
      throw new Error(
        data.error || 'تعذر جلب إعدادات النموذج السيادي من الخادم.'
      );
    }
    return {
      config: data.config,
      libraries: Array.isArray(data.libraries) ? data.libraries : [],
      envPrivateKeyConfigured: Boolean(data.envPrivateKeyConfigured),
      cloudGeminiConfigured: Boolean(data.cloudGeminiConfigured),
      trainingEntries: Array.isArray(data.trainingEntries) ? data.trainingEntries : undefined,
      trainingSummary: data.trainingSummary,
    };
  },

  async savePrivateAiConfig(
    input: PrivateAiConfigUpdateInput
  ): Promise<PrivateAiStatusResponse> {
    const res = await fetch('/api/ai/private-model', {
      method: 'PUT',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<PrivateAiStatusResponse> & {
      error?: string;
    };
    if (!res.ok || !data.config) {
      throw new Error(
        data.error || 'تعذر حفظ إعدادات النموذج السيادي.'
      );
    }
    return {
      config: data.config,
      libraries: Array.isArray(data.libraries) ? data.libraries : [],
      envPrivateKeyConfigured: Boolean(data.envPrivateKeyConfigured),
      cloudGeminiConfigured: Boolean(data.cloudGeminiConfigured),
      trainingEntries: Array.isArray(data.trainingEntries) ? data.trainingEntries : undefined,
      trainingSummary: data.trainingSummary,
    };
  },

  async fetchTrainingEntries(signal?: AbortSignal): Promise<SovereignTrainingEntry[]> {
    const res = await fetch('/api/ai/sovereign-training', {
      method: 'GET',
      credentials: 'include',
      signal,
      headers: readAiClientAuthHeaders(),
    });
    const data = (await res.json().catch(() => ({}))) as SovereignTrainingPayload | SovereignTrainingEntry[];
    if (!res.ok) {
      throw new Error((data as SovereignTrainingPayload)?.error || 'تعذر جلب قواعد التدريب للنموذج السيادي.');
    }
    return extractEntries(data);
  },

  async saveTrainingEntry(input: SovereignTrainingInput): Promise<SovereignTrainingEntry[]> {
    const res = await fetch('/api/ai/sovereign-training', {
      method: 'POST',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => ({}))) as SovereignTrainingPayload | SovereignTrainingEntry[];
    if (!res.ok) {
      throw new Error((data as SovereignTrainingPayload)?.error || 'تعذر حفظ قاعدة التدريب السيادية.');
    }
    const entries = extractEntries(data);
    return entries.length > 0 ? entries : this.fetchTrainingEntries();
  },

  async updateTrainingEntry(
    id: string,
    patch: SovereignTrainingInput
  ): Promise<SovereignTrainingEntry[]> {
    const res = await fetch(`/api/ai/sovereign-training/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify(patch),
    });
    const data = (await res.json().catch(() => ({}))) as SovereignTrainingPayload | SovereignTrainingEntry[];
    if (!res.ok) {
      throw new Error((data as SovereignTrainingPayload)?.error || 'تعذر تحديث قاعدة التدريب السيادية.');
    }
    return extractEntries(data);
  },

  async deleteTrainingEntry(id: string): Promise<SovereignTrainingEntry[]> {
    const res = await fetch(`/api/ai/sovereign-training/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
    });
    const data = (await res.json().catch(() => ({}))) as SovereignTrainingPayload | SovereignTrainingEntry[];
    if (!res.ok) {
      throw new Error((data as SovereignTrainingPayload)?.error || 'تعذر حذف قاعدة التدريب السيادية.');
    }
    return extractEntries(data);
  },

  async loadComprehensiveTrainingPack(options?: {
    domainFilter?: AiInterfaceDomain | 'all';
    overwriteBuiltIn?: boolean;
  }): Promise<{
    entries: SovereignTrainingEntry[];
    addedCount: number;
    updatedCount: number;
  }> {
    const res = await fetch('/api/ai/sovereign-training/load-defaults', {
      method: 'POST',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify(options || {}),
    });
    const data = (await res.json().catch(() => ({}))) as SovereignTrainingPayload;
    if (!res.ok) {
      throw new Error(data.error || 'تعذر تحميل حزمة القواعد التدريبية الشاملة.');
    }
    return {
      entries: extractEntries(data),
      addedCount: Number(data.addedCount || 0),
      updatedCount: Number(data.updatedCount || 0),
    };
  },

  async trainSovereignFromGeminiLive(options?: {
    domainScope?: AiInterfaceDomain | 'all';
    overwriteExisting?: boolean;
    customTrainingRequest?: string;
  }): Promise<{
    entries: SovereignTrainingEntry[];
    addedCount: number;
    updatedCount: number;
    personasRepaired: number;
    source: 'gemini_live_distilled' | 'live_catalog_curriculum';
    modelUsed: string;
    geminiErrorNote?: string;
    summary?: SovereignTrainingSummary;
  }> {
    const res = await fetch('/api/ai/sovereign-training/train-from-gemini', {
      method: 'POST',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify(options || {}),
    });
    const data = (await res.json().catch(() => ({}))) as SovereignTrainingPayload & {
      source?: 'gemini_live_distilled' | 'live_catalog_curriculum';
      modelUsed?: string;
      personasRepaired?: number;
      geminiErrorNote?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || 'تعذر تنفيذ التدريب الشامل من قوقل جيمناي لايف.');
    }
    return {
      entries: extractEntries(data),
      addedCount: Number(data.addedCount || 0),
      updatedCount: Number(data.updatedCount || 0),
      personasRepaired: Number(data.personasRepaired || 0),
      source: data.source || 'live_catalog_curriculum',
      modelUsed: String(data.modelUsed || 'kanz-sovereign-arabic-v1'),
      geminiErrorNote: data.geminiErrorNote,
      summary: data.summary,
    };
  },

  async repairVoicePersonas(): Promise<{
    repairedCount: number;
    addedBuiltInsCount: number;
  }> {
    const res = await fetch('/api/ai/voices/repair', {
      method: 'POST',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      repairedCount?: number;
      addedBuiltInsCount?: number;
    };
    if (!res.ok) {
      throw new Error(data.error || 'تعذر تصحيح الشخصيات الصوتية.');
    }
    return {
      repairedCount: Number(data.repairedCount || 0),
      addedBuiltInsCount: Number(data.addedBuiltInsCount || 0),
    };
  },

  async probePrivateAiEndpoint(
    overrideInput?: PrivateAiConfigUpdateInput
  ): Promise<PrivateAiProbeResponse> {
    const res = await fetch('/api/ai/private-model/probe', {
      method: 'POST',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify(overrideInput || {}),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<PrivateAiProbeResponse> & {
      error?: string;
    };
    if (!res.ok) {
      throw new Error(
        data.error || 'تعذر اختبار استجابة النموذج السيادي.'
      );
    }
    return {
      reachable: Boolean(data.reachable),
      latencyMs: Number(data.latencyMs || 0),
      modelId: String(data.modelId || 'kanz-sovereign-arabic-v1'),
      protocol: String(data.protocol || 'sovereign_local'),
      replyPreview: data.replyPreview,
      error: data.error,
    };
  },

  async fetchKnowledgeGaps(signal?: AbortSignal): Promise<SovereignKnowledgeGap[]> {
    const res = await fetch('/api/ai/sovereign/gaps', {
      method: 'GET',
      credentials: 'include',
      signal,
      headers: readAiClientAuthHeaders(),
    });
    const data = (await res.json().catch(() => ({}))) as {
      gaps?: SovereignKnowledgeGap[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || 'تعذر جلب قائمة الأسئلة غير المغطاة.');
    }
    return Array.isArray(data.gaps) ? data.gaps : [];
  },

  async dismissKnowledgeGap(id: string): Promise<SovereignKnowledgeGap[]> {
    const res = await fetch(`/api/ai/sovereign/gaps/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
    });
    const data = (await res.json().catch(() => ({}))) as {
      gaps?: SovereignKnowledgeGap[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || 'تعذر إزالة الملاحظة من قائمة الفجوات.');
    }
    return Array.isArray(data.gaps) ? data.gaps : [];
  },

  async evaluateSovereignModel(): Promise<SovereignEvaluationSummary> {
    const res = await fetch('/api/ai/sovereign/evaluate', {
      method: 'POST',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<SovereignEvaluationSummary> & {
      error?: string;
    };
    if (!res.ok || typeof data.passRatePercent !== 'number') {
      throw new Error(data.error || 'تعذر تشغيل الاختبار المعياري للنموذج السيادي.');
    }
    return data as SovereignEvaluationSummary;
  },

  async exportTrainingEntries(): Promise<SovereignExportPayload> {
    const res = await fetch('/api/ai/sovereign/export', {
      method: 'GET',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<SovereignExportPayload> & {
      error?: string;
    };
    if (!res.ok || !Array.isArray(data.entries)) {
      throw new Error(data.error || 'تعذر تصدير قواعد التدريب بصيغة JSON.');
    }
    return {
      schemaVersion: Number(data.schemaVersion || 1),
      modelId: String(data.modelId || 'kanz-sovereign-arabic-v1'),
      exportedAt: String(data.exportedAt || new Date().toISOString()),
      entries: data.entries,
    };
  },

  async importTrainingEntries(
    payload: unknown,
    overwrite = false
  ): Promise<SovereignImportResult> {
    const res = await fetch('/api/ai/sovereign/import', {
      method: 'POST',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify({ payload, overwrite }),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<SovereignImportResult> & {
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || 'تعذر استيراد ملف القواعد التدريبية.');
    }
    return {
      success: Boolean(data.success ?? true),
      addedCount: Number(data.addedCount || 0),
      updatedCount: Number(data.updatedCount || 0),
      skippedCount: Number(data.skippedCount || 0),
      summary: data.summary,
      entries: extractEntries(data),
    };
  },

  async fetchGeminiMentorStatus(
    signal?: AbortSignal
  ): Promise<GeminiMentorStatusResponse> {
    const res = await fetch('/api/ai/gemini-mentor/status', {
      method: 'GET',
      credentials: 'include',
      signal,
      headers: readAiClientAuthHeaders(),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<GeminiMentorStatusResponse> & {
      error?: string;
    };
    if (!res.ok || !data.mentorState) {
      throw new Error(data.error || 'تعذر جلب حالة المدرب الدائم والمكتبات الصوتية.');
    }
    return data as GeminiMentorStatusResponse;
  },

  async updateGeminiMentorConfig(
    patch: Partial<GeminiMentorState>
  ): Promise<{ mentorState: GeminiMentorState; summary?: SovereignTrainingSummary }> {
    const res = await fetch('/api/ai/gemini-mentor/config', {
      method: 'PUT',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify(patch),
    });
    const data = (await res.json().catch(() => ({}))) as {
      mentorState?: GeminiMentorState;
      summary?: SovereignTrainingSummary;
      error?: string;
    };
    if (!res.ok || !data.mentorState) {
      throw new Error(data.error || 'تعذر حفظ إعدادات المدرب الدائم.');
    }
    return { mentorState: data.mentorState, summary: data.summary };
  },

  async runGeminiMentorCycle(options?: {
    domainScope?: AiInterfaceDomain | 'all';
    customFocusPrompt?: string;
    synthesizeVoiceClips?: boolean;
  }): Promise<GeminiMentorRunCycleResponse> {
    const res = await fetch('/api/ai/gemini-mentor/run-cycle', {
      method: 'POST',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify(options || {}),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<GeminiMentorRunCycleResponse> & {
      error?: string;
    };
    if (!res.ok || !data.mentorState) {
      throw new Error(data.error || 'تعذر تنفيذ دورة تطوير المدرب الدائم.');
    }
    return data as GeminiMentorRunCycleResponse;
  },

  async addPronunciationRule(
    input: Partial<SovereignPronunciationRule>
  ): Promise<SovereignPronunciationRule[]> {
    const res = await fetch('/api/ai/sovereign-pronunciations', {
      method: 'POST',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => ({}))) as {
      pronunciationRules?: SovereignPronunciationRule[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || 'تعذر حفظ قاعدة النطق الصوتي.');
    }
    return Array.isArray(data.pronunciationRules) ? data.pronunciationRules : [];
  },

  async deletePronunciationRule(id: string): Promise<SovereignPronunciationRule[]> {
    const res = await fetch(
      `/api/ai/sovereign-pronunciations/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: readAiClientAuthHeaders(),
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      pronunciationRules?: SovereignPronunciationRule[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || 'تعذر حذف قاعدة النطق.');
    }
    return Array.isArray(data.pronunciationRules) ? data.pronunciationRules : [];
  },

  async previewPronunciation(
    text: string,
    dialect: YemeniDialectRegion
  ): Promise<{ normalizedText: string; naturalTtsText: string }> {
    const res = await fetch('/api/ai/sovereign-pronunciations/preview', {
      method: 'POST',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify({ text, dialect }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      normalizedText?: string;
      naturalTtsText?: string;
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || 'تعذر معاينة النطق.');
    }
    return {
      normalizedText: String(data.normalizedText || text),
      naturalTtsText: String(data.naturalTtsText || text),
    };
  },

  async addSynonymGroup(
    input: Partial<SovereignSynonymGroup>
  ): Promise<SovereignSynonymGroup[]> {
    const res = await fetch('/api/ai/sovereign-synonyms', {
      method: 'POST',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => ({}))) as {
      synonymGroups?: SovereignSynonymGroup[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || 'تعذر حفظ مجموعة المرادفات.');
    }
    return Array.isArray(data.synonymGroups) ? data.synonymGroups : [];
  },

  async deleteSynonymGroup(id: string): Promise<SovereignSynonymGroup[]> {
    const res = await fetch(
      `/api/ai/sovereign-synonyms/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: readAiClientAuthHeaders(),
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      synonymGroups?: SovereignSynonymGroup[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || 'تعذر حذف مجموعة المرادفات.');
    }
    return Array.isArray(data.synonymGroups) ? data.synonymGroups : [];
  },

  async addVoiceScript(
    input: Partial<SovereignVoiceScriptEntry> & { synthesizeClip?: boolean }
  ): Promise<{
    voiceLibrary: SovereignVoiceScriptEntry[];
    voiceBankStats?: { clipsCount: number; totalBytes: number };
  }> {
    const res = await fetch('/api/ai/sovereign-voice-scripts', {
      method: 'POST',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => ({}))) as {
      voiceLibrary?: SovereignVoiceScriptEntry[];
      voiceBankStats?: { clipsCount: number; totalBytes: number };
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || 'تعذر حفظ النص الصوتي.');
    }
    return {
      voiceLibrary: Array.isArray(data.voiceLibrary) ? data.voiceLibrary : [],
      voiceBankStats: data.voiceBankStats,
    };
  },

  async deleteVoiceScript(id: string): Promise<SovereignVoiceScriptEntry[]> {
    const res = await fetch(
      `/api/ai/sovereign-voice-scripts/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: readAiClientAuthHeaders(),
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      voiceLibrary?: SovereignVoiceScriptEntry[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || 'تعذر حذف النص الصوتي.');
    }
    return Array.isArray(data.voiceLibrary) ? data.voiceLibrary : [];
  },

  askOpsAdvisor(params: {
    prompt: string;
    interfaceDomain?: AiInterfaceDomain;
    matchAllDomains?: boolean;
    personaId?: string;
    history?: Array<{ role: 'user' | 'model'; text: string }>;
    signal?: AbortSignal;
  }): Promise<DomainAssistantResponse> {
    return invokeInterfaceAiAssistant({
      interfaceDomain: params.interfaceDomain || ADMIN_OPS_AI_DOMAIN,
      mode: 'customer_chat',
      prompt: params.prompt,
      activeScreen: 'admin',
      personaId: params.personaId,
      history: params.history,
      matchAllDomains: params.matchAllDomains,
      signal: params.signal,
    });
  },
};
