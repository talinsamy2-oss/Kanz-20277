import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import type {
  GeminiPrebuiltVoiceName,
  PlatformUser,
  YemeniDialectRegion,
} from '../src/types/platform';
import {
  DEFAULT_AI_PERSONAS,
  buildGenderMatchedTtsStyle,
  repairAndUpgradeAiAssistantSettings,
} from '../src/utils/kanzAiHelpers';
import { formatNaturalArabicForTts } from '../src/lib/ai/lahgtnaOmniVoiceCore';
import {
  DEFAULT_CURRENCY_CONFIG,
  sanitizeCurrencyConfig,
} from '../src/utils/currencyEngine';
import type { AiInterfaceDomain } from '../src/lib/ai/privateModelCore';
import {
  mergeTrainedRulesBatch,
  normalizeArabicText,
  registerDynamicSovereignSynonyms,
  sanitizeSovereignTrainingInput,
  type SovereignTrainingInput,
} from '../src/lib/ai/sovereignNlpCore';
import {
  BUILTIN_PRONUNCIATION_RULES,
  BUILTIN_SYNONYM_GROUPS,
  BUILTIN_VOICE_SCRIPTS,
  DEFAULT_GEMINI_MENTOR_STATE,
  mergePronunciationRules,
  mergeSynonymGroups,
  mergeVoiceScripts,
  sanitizeGeminiMentorState,
  sanitizePronunciationRule,
  sanitizeSynonymGroup,
  sanitizeVoiceScriptEntry,
  syncRuntimeSpeechLexicon,
  type GeminiMentorLogEntry,
  type GeminiMentorState,
  type SovereignPronunciationRule,
  type SovereignSynonymGroup,
  type SovereignVoiceScriptEntry,
} from '../src/lib/ai/sovereignSpeechLexicon';
import { mergeSovereignTrainingPack } from '../src/lib/ai/sovereignTrainingPacks';
import type { PlatformDatabase } from './app';
import {
  dismissSovereignKnowledgeGap,
  listSovereignKnowledgeGaps,
} from './sovereignAiEngine';

export interface VoiceBankClipRecord {
  key: string;
  clips: string[];
  mimeType: 'audio/wav' | 'audio/mpeg';
  engine: string;
  ttsModel: string;
  ttsText: string;
  voiceName: GeminiPrebuiltVoiceName;
  dialect: YemeniDialectRegion;
  speechRate: number;
  createdAt: string;
  sizeBytes: number;
}

interface VoiceBankMetaFile {
  key: string;
  ttsText: string;
  voiceName: GeminiPrebuiltVoiceName;
  dialect: YemeniDialectRegion;
  speechRate: number;
  mimeType: 'audio/wav' | 'audio/mpeg';
  engine: string;
  ttsModel: string;
  createdAt: string;
  sizeBytes: number;
}

const VALID_CLIP_KEY_REGEX = /^vb_[a-f0-9]{24}$/;

export function buildVoiceBankClipKey(params: {
  ttsText: string;
  voiceName: string;
  dialect: string;
  speechRate?: number;
}): string {
  const rateStr =
    typeof params.speechRate === 'number' && Number.isFinite(params.speechRate)
      ? params.speechRate.toFixed(2)
      : '1.00';
  const digest = crypto
    .createHash('sha256')
    .update(
      `v1|${params.ttsText.trim()}|${params.voiceName}|${params.dialect}|${rateStr}`
    )
    .digest('hex')
    .slice(0, 24);
  return `vb_${digest}`;
}

export function saveSovereignVoiceClipToDisk(
  voiceBankDir: string,
  params: {
    ttsText: string;
    voiceName: GeminiPrebuiltVoiceName;
    dialect: YemeniDialectRegion;
    speechRate?: number;
    audioBase64: string;
    mimeType: 'audio/wav' | 'audio/mpeg';
    engine: string;
    ttsModel: string;
  }
): VoiceBankMetaFile | null {
  if (!voiceBankDir || !params.audioBase64 || params.audioBase64.length < 32) {
    return null;
  }
  try {
    const resolvedDir = path.resolve(voiceBankDir);
    fs.mkdirSync(resolvedDir, { recursive: true });
    const key = buildVoiceBankClipKey({
      ttsText: params.ttsText,
      voiceName: params.voiceName,
      dialect: params.dialect,
      speechRate: params.speechRate,
    });
    if (!VALID_CLIP_KEY_REGEX.test(key)) return null;

    const audioPath = path.resolve(resolvedDir, `${key}.audio`);
    const metaPath = path.resolve(resolvedDir, `${key}.json`);
    if (
      !audioPath.startsWith(resolvedDir + path.sep) ||
      !metaPath.startsWith(resolvedDir + path.sep)
    ) {
      return null;
    }

    const buf = Buffer.from(params.audioBase64, 'base64');
    if (buf.byteLength < 64) return null;

    const meta: VoiceBankMetaFile = {
      key,
      ttsText: params.ttsText.slice(0, 650),
      voiceName: params.voiceName,
      dialect: params.dialect,
      speechRate:
        typeof params.speechRate === 'number' && Number.isFinite(params.speechRate)
          ? Number(params.speechRate.toFixed(2))
          : 1.0,
      mimeType: params.mimeType,
      engine: params.engine,
      ttsModel: params.ttsModel,
      createdAt: new Date().toISOString(),
      sizeBytes: buf.byteLength,
    };

    const tmpAudio = `${audioPath}.${process.pid}.tmp`;
    const tmpMeta = `${metaPath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpAudio, buf);
    fs.renameSync(tmpAudio, audioPath);
    fs.writeFileSync(tmpMeta, JSON.stringify(meta), 'utf-8');
    fs.renameSync(tmpMeta, metaPath);
    return meta;
  } catch {
    return null;
  }
}

export function getSovereignVoiceClipFromDisk(
  voiceBankDir: string,
  keyOrParams:
    | string
    | {
        ttsText: string;
        voiceName: string;
        dialect: string;
        speechRate?: number;
      }
): VoiceBankClipRecord | null {
  if (!voiceBankDir) return null;
  try {
    const resolvedDir = path.resolve(voiceBankDir);
    const key =
      typeof keyOrParams === 'string'
        ? keyOrParams.trim()
        : buildVoiceBankClipKey(keyOrParams);
    if (!VALID_CLIP_KEY_REGEX.test(key)) return null;

    const audioPath = path.resolve(resolvedDir, `${key}.audio`);
    const metaPath = path.resolve(resolvedDir, `${key}.json`);
    if (
      !audioPath.startsWith(resolvedDir + path.sep) ||
      !metaPath.startsWith(resolvedDir + path.sep)
    ) {
      return null;
    }
    if (!fs.existsSync(audioPath) || !fs.existsSync(metaPath)) {
      return null;
    }

    const metaRaw = fs.readFileSync(metaPath, 'utf-8');
    const meta = JSON.parse(metaRaw) as VoiceBankMetaFile;
    const buf = fs.readFileSync(audioPath);
    if (!buf || buf.byteLength < 64) return null;

    return {
      key: meta.key,
      clips: [buf.toString('base64')],
      mimeType: meta.mimeType === 'audio/mpeg' ? 'audio/mpeg' : 'audio/wav',
      engine: meta.engine || 'sovereign_voice_bank',
      ttsModel: meta.ttsModel || 'gemini-3.8-flash-tts',
      ttsText: meta.ttsText,
      voiceName: meta.voiceName,
      dialect: meta.dialect,
      speechRate: meta.speechRate,
      createdAt: meta.createdAt,
      sizeBytes: buf.byteLength,
    };
  } catch {
    return null;
  }
}

export function getSovereignVoiceBankStats(voiceBankDir: string): {
  clipsCount: number;
  totalBytes: number;
} {
  if (!voiceBankDir) return { clipsCount: 0, totalBytes: 0 };
  try {
    const resolvedDir = path.resolve(voiceBankDir);
    if (!fs.existsSync(resolvedDir)) return { clipsCount: 0, totalBytes: 0 };
    const entries = fs.readdirSync(resolvedDir, { withFileTypes: true });
    let clipsCount = 0;
    let totalBytes = 0;
    for (const ent of entries) {
      if (!ent.isFile()) continue;
      if (ent.name.endsWith('.audio') && ent.name.startsWith('vb_')) {
        const st = fs.statSync(path.join(resolvedDir, ent.name));
        if (st.size >= 64) {
          clipsCount += 1;
          totalBytes += st.size;
        }
      }
    }
    return { clipsCount, totalBytes };
  } catch {
    return { clipsCount: 0, totalBytes: 0 };
  }
}

const PRIVATE_PII_REGEX =
  /\b(?:KNZ|ORD|TRK|INV)-?\d{4,}\b|(?:\+?967|00967)?[\s-]?\b7[01378]\d{7}\b/i;

const GENERIC_ERROR_REPLY_REGEX =
  /(?:تعذر|خطأ|غير متاح|حاول لاحقاً|لا تتوفر معلومات|يرجى إعادة المحاولة)/i;

export function distillCloudInteractionIntoSovereign(params: {
  db: PlatformDatabase;
  prompt: string;
  reply: string;
  interfaceDomain: AiInterfaceDomain;
  generatedTitle?: string;
  promoHint?: string;
}): { learned: boolean; ruleId?: string } {
  const mentor = sanitizeGeminiMentorState(params.db.geminiMentorState);
  if (!mentor.enabled || !mentor.autoDistillCloudReplies) {
    return { learned: false };
  }

  const cleanPrompt = String(params.prompt || '').replace(/\s+/g, ' ').trim();
  const cleanReply = String(params.reply || '').replace(/\s+/g, ' ').trim();
  if (cleanPrompt.length < 10 || cleanPrompt.length > 320) {
    return { learned: false };
  }
  if (cleanReply.length < 28 || cleanReply.length > 2200) {
    return { learned: false };
  }
  if (PRIVATE_PII_REGEX.test(cleanPrompt) || PRIVATE_PII_REGEX.test(cleanReply)) {
    return { learned: false };
  }
  if (GENERIC_ERROR_REPLY_REGEX.test(cleanReply)) {
    return { learned: false };
  }

  const normWords = normalizeArabicText(cleanPrompt)
    .split(' ')
    .filter((w) => w.length >= 3);
  const triggerKeywords = Array.from(new Set(normWords)).slice(0, 6);
  if (triggerKeywords.length < 2) {
    return { learned: false };
  }

  const candidate: SovereignTrainingInput = {
    domain: params.interfaceDomain || 'all',
    questionOrPrompt: cleanPrompt,
    triggerKeywords,
    answerTemplate: cleanReply,
    suggestedTitle: params.generatedTitle?.trim().slice(0, 100) || cleanPrompt.slice(0, 65),
    promoHint: params.promoHint?.trim().slice(0, 220),
    priority: 82,
    active: true,
  };

  const merged = mergeTrainedRulesBatch({
    existing: Array.isArray(params.db.sovereignTrainingEntries)
      ? params.db.sovereignTrainingEntries
      : [],
    incoming: [candidate],
    idPrefix: 'sov-gem-live',
    overwriteMatchedQuestions: false,
  });

  if (merged.addedCount === 0) {
    return { learned: false };
  }

  params.db.sovereignTrainingEntries = merged.entries;
  params.db.geminiMentorState = {
    ...mentor,
    totalRepliesLearned: mentor.totalRepliesLearned + merged.addedCount,
  };

  return {
    learned: true,
    ruleId: merged.entries[0]?.id,
  };
}

const GEMINI_MENTOR_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    replies: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          domain: {
            type: 'string',
            enum: [
              'all',
              'storefront',
              'merchant_catalog',
              'craftsman_services',
              'business_erp',
              'media_studio',
              'admin_ops',
            ],
          },
          questionOrPrompt: { type: 'string' },
          triggerKeywords: {
            type: 'array',
            items: { type: 'string' },
          },
          suggestedTitle: { type: 'string' },
          answerTemplate: { type: 'string' },
          promoHint: { type: 'string' },
          priority: { type: 'number' },
        },
        required: [
          'domain',
          'questionOrPrompt',
          'triggerKeywords',
          'answerTemplate',
        ],
      },
    },
    pronunciations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          pattern: { type: 'string' },
          replacement: { type: 'string' },
          dialect: {
            type: 'string',
            enum: [
              'all',
              'sanaani',
              'adeni',
              'taizi',
              'hadhrami',
              'yemeni_balanced',
            ],
          },
          category: {
            type: 'string',
            enum: ['dialect', 'brand', 'medical', 'currency', 'tech', 'place'],
          },
          ipaOrHintAr: { type: 'string' },
          priority: { type: 'number' },
        },
        required: ['pattern', 'replacement', 'dialect', 'category'],
      },
    },
    synonyms: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          labelAr: { type: 'string' },
          domain: {
            type: 'string',
            enum: [
              'all',
              'storefront',
              'merchant_catalog',
              'craftsman_services',
              'business_erp',
              'media_studio',
              'admin_ops',
            ],
          },
          terms: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: ['labelAr', 'domain', 'terms'],
      },
    },
    voiceScripts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          section: { type: 'string' },
          dialect: {
            type: 'string',
            enum: [
              'sanaani',
              'adeni',
              'taizi',
              'hadhrami',
              'yemeni_balanced',
            ],
          },
          intent: {
            type: 'string',
            enum: [
              'greeting',
              'helpful_tip',
              'order_alert',
              'voice_confirm',
              'faq_spoken',
              'promo',
            ],
          },
          voiceName: {
            type: 'string',
            enum: ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'],
          },
          textAr: { type: 'string' },
          stylePrompt: { type: 'string' },
        },
        required: ['section', 'dialect', 'intent', 'voiceName', 'textAr'],
      },
    },
  },
  required: ['replies', 'pronunciations', 'synonyms', 'voiceScripts'],
};

function buildOfflineCatalogCurriculum(db: PlatformDatabase): {
  replies: SovereignTrainingInput[];
  pronunciations: SovereignPronunciationRule[];
  synonyms: SovereignSynonymGroup[];
  voiceScripts: SovereignVoiceScriptEntry[];
} {
  const nowIso = new Date().toISOString();
  const currencyCfg = sanitizeCurrencyConfig(
    db.config?.currencyConfig,
    DEFAULT_CURRENCY_CONFIG
  );
  const storeNames = db.stores.slice(0, 6).map((s) => `${s.name} (${s.governorate})`);
  const categoryNames = Array.from(
    new Set((db.categories || []).slice(0, 10).map((c) => c.name))
  );

  const replies: SovereignTrainingInput[] = [
    {
      domain: 'storefront',
      questionOrPrompt: 'ما هي المتاجر والتصنيفات النشطة المتاحة حالياً في كنز اليمن؟',
      triggerKeywords: ['المتاجر النشطة', 'التصنيفات', 'أقسام السوق', 'ماذا تبيعون'],
      suggestedTitle: 'خريطة المتاجر والتصنيفات المتوفرة',
      answerTemplate: `يضم السوق حالياً ${db.stores.length} متاجر و${db.products.length} منتجاً في تصنيفات مثل: ${categoryNames.join('، ') || 'الإلكترونيات والأغذية والملابس والحرف'}. أبرز المتاجر: ${storeNames.join(' · ') || 'متاجر كنز الموثقة'}.`,
      priority: 87,
      active: true,
    },
    {
      domain: 'all',
      questionOrPrompt: 'كم أسعار الصرف المعتمدة في المنصة اليوم وهل تدعم التحويل الفوري؟',
      triggerKeywords: ['سعر الصرف اليوم', 'تحويل العملة', 'الريال السعودي', 'الدولار الأمريكي'],
      suggestedTitle: 'نشرة أسعار الصرف المعتمدة في المنصة',
      answerTemplate: `نعم، يدعم النموذج السيادي التحويل الفوري بأسعار الصرف المعتمدة: 1 ر.س = ${currencyCfg.ratesToBaseYer.SAR} ر.ي، و1 دولار = ${currencyCfg.ratesToBaseYer.USD} ر.ي، و1 درهم = ${currencyCfg.ratesToBaseYer.AED} ر.ي.`,
      priority: 89,
      active: true,
    },
  ];

  const dynamicPronunciations: SovereignPronunciationRule[] = [];
  for (const cat of (db.categories || []).slice(0, 4)) {
    if (cat.name && /^[a-zA-Z0-9\s-]+$/.test(cat.name) && cat.name.trim().length >= 3) {
      dynamicPronunciations.push(
        sanitizePronunciationRule({
          id: `pron-curr-${cat.id}`,
          pattern: cat.name.trim(),
          replacement: cat.name.trim(),
          dialect: 'all',
          category: 'brand',
          source: 'gemini_mentor',
          priority: 80,
          createdAt: nowIso,
        })!
      );
    }
  }

  const dynamicSynonyms: SovereignSynonymGroup[] = [];
  if (categoryNames.length >= 2) {
    const synGroup = sanitizeSynonymGroup({
      id: 'syn-curr-catalog-categories',
      labelAr: 'تصنيفات المتاجر والسلع المتوفرة',
      terms: [...categoryNames.slice(0, 6), 'منتجات', 'بضاعة', 'سوق'],
      domain: 'storefront',
      source: 'gemini_mentor',
      createdAt: nowIso,
    });
    if (synGroup) dynamicSynonyms.push(synGroup);
  }

  const voiceScripts: SovereignVoiceScriptEntry[] = [
    sanitizeVoiceScriptEntry({
      id: 'vscript-curr-merchant-sanaani',
      section: 'merchant',
      dialect: 'sanaani',
      intent: 'helpful_tip',
      voiceName: 'Charon',
      textAr: 'تقدر تضيف أصنافك بالصورة والوصف التسويقي، وبيتم تنسيقها والرد على زبائنك آلياً.',
      stylePrompt: 'Warm trustworthy Sanaani merchant mentor, relaxed natural Arabic.',
      source: 'gemini_mentor',
      createdAt: nowIso,
    })!,
    sanitizeVoiceScriptEntry({
      id: 'vscript-curr-haraj-adeni',
      section: 'haraj',
      dialect: 'adeni',
      intent: 'greeting',
      voiceName: 'Fenrir',
      textAr: 'يا هلا في حراج كنز، صور سلعتك وحدد السعر والمدينة وبنعرضها للمشترين بضمان كامل.',
      stylePrompt: 'Friendly modern Adeni advisor tone, crisp natural Arabic.',
      source: 'gemini_mentor',
      createdAt: nowIso,
    })!,
    sanitizeVoiceScriptEntry({
      id: 'vscript-curr-business-taizi',
      section: 'business',
      dialect: 'taizi',
      intent: 'helpful_tip',
      voiceName: 'Puck',
      textAr: 'امسح الباركود أو اسألني عن المبيعات والمخزون، وسأحسب لك صافي الأرباح والتنبيهات فوراً.',
      stylePrompt: 'Crisp organized Taizi business assistant, natural pacing.',
      source: 'gemini_mentor',
      createdAt: nowIso,
    })!,
  ].filter(Boolean);

  return {
    replies,
    pronunciations: [...BUILTIN_PRONUNCIATION_RULES, ...dynamicPronunciations],
    synonyms: [...BUILTIN_SYNONYM_GROUPS, ...dynamicSynonyms],
    voiceScripts: [...BUILTIN_VOICE_SCRIPTS, ...voiceScripts],
  };
}

export function extractInteractionText(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';
  const obj = interaction as {
    output_text?: unknown;
    outputs?: Array<{ type?: string; text?: string }>;
    steps?: Array<{
      type?: string;
      text?: string;
      content?: string | Array<{ type?: string; text?: string }>;
    }>;
  };
  if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text.trim();
  }
  if (Array.isArray(obj.outputs)) {
    for (let i = obj.outputs.length - 1; i >= 0; i -= 1) {
      const out = obj.outputs[i];
      if (out && out.type === 'text' && typeof out.text === 'string' && out.text.trim()) {
        return out.text.trim();
      }
    }
  }
  if (Array.isArray(obj.steps)) {
    for (let i = obj.steps.length - 1; i >= 0; i -= 1) {
      const step = obj.steps[i];
      if (!step) continue;
      if (typeof step.text === 'string' && step.text.trim()) {
        return step.text.trim();
      }
      if (typeof step.content === 'string' && step.content.trim()) {
        return step.content.trim();
      }
      if (Array.isArray(step.content)) {
        for (let j = step.content.length - 1; j >= 0; j -= 1) {
          const part = step.content[j];
          if (part && typeof part.text === 'string' && part.text.trim()) {
            return part.text.trim();
          }
        }
      }
    }
  }
  return '';
}

export interface RunGeminiMentorCycleParams {
  db: PlatformDatabase;
  trigger: 'manual' | 'scheduled' | 'live_interaction' | 'startup';
  domainScope?: AiInterfaceDomain | 'all';
  customFocusPrompt?: string;
  synthesizeVoiceClips?: boolean;
  voiceBankDir: string;
  withDbLock?: <T>(fn: () => T | Promise<T>) => Promise<T>;
  saveDb?: () => void | Promise<void>;
  resolveGeminiModel: () => string;
  synthesizeGeminiVoiceClip?: (opts: {
    text: string;
    ttsModel: string;
    voiceName: GeminiPrebuiltVoiceName;
    styleDirective: string;
  }) => Promise<{ wavData: string; modelUsed: string } | null>;
  appendAudit?: (
    actorName: string,
    actorRole: PlatformUser['role'],
    action: string,
    target: string,
    severity?: 'info' | 'warning' | 'critical'
  ) => void;
  actor?: PlatformUser;
}

export interface RunGeminiMentorCycleResult {
  success: boolean;
  status: GeminiMentorLogEntry['status'];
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
}

export async function runGeminiMentorTrainingCycle(
  params: RunGeminiMentorCycleParams
): Promise<RunGeminiMentorCycleResult> {
  const { db, voiceBankDir } = params;
  const runLocked =
    params.withDbLock ||
    (async <T>(fn: () => T | Promise<T>) => Promise.resolve(fn()));

  const existingMentor = sanitizeGeminiMentorState(db.geminiMentorState);
  const openGaps = existingMentor.autoTrainFromGaps
    ? listSovereignKnowledgeGaps().slice(0, 5)
    : [];

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const targetModel = params.resolveGeminiModel();
  const domainScope = params.domainScope || 'all';
  const focusPrompt = String(params.customFocusPrompt || '').trim().slice(0, 500);

  let aiReplies: SovereignTrainingInput[] = [];
  let aiPronunciations: SovereignPronunciationRule[] = [];
  let aiSynonyms: SovereignSynonymGroup[] = [];
  let aiVoiceScripts: SovereignVoiceScriptEntry[] = [];
  let status: GeminiMentorLogEntry['status'] = 'partial';
  let modelUsed = 'kanz-sovereign-curriculum';
  let geminiNote = '';

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const personasList = (
        db.config?.aiAssistantSettings?.personas || DEFAULT_AI_PERSONAS
      )
        .map((p) => `${p.name} (${p.dialect}, ${p.gender}, voice=${p.voiceName})`)
        .join(' | ');
      const existingPronPatterns = (db.sovereignPronunciationRules || [])
        .slice(0, 20)
        .map((r) => r.pattern)
        .join('، ');
      const gapLines = openGaps.map((g, i) => `${i + 1}. [${g.domain}] ${g.query}`);

      const mentorPrompt = [
        'أنت «المدرب الدائم لذكاء كنز الاصطناعي» (Permanent Gemini Sovereign Mentor) لمنصة كنز اليمن للتجارة والخدمات والطب والوظائف.',
        'مهمتك تطوير 4 مكتبات سيادية محلية بشكل متكامل لتعمل لاحقاً بدون إنترنت أو حصة:',
        '1) replies: 6 إلى 8 قواعد ردود ومعرفة جديدة باللغة العربية (واحدة لكل فجوة مفتوحة إن وجدت، والباقي يغطي تفاصيل المتاجر والصحة والوظائف والنقل والمحاسبة واللهجات اليمنية).',
        '2) pronunciations: 5 قواعد نطق ومخارج حروف وصوتيات (تشكيل أسماء المدن والمناطق اليمنية، تعريب الاختصارات الإنجليزية والتجارية والطبية، وتحسين النطق السلس). تجنب تكرار هذه الأنماط الموجودة: ' +
          (existingPronPatterns || 'لا يوجد'),
        '3) synonyms: 4 مجموعات مرادفات ومفردات لهجة يمنية وتقنية وطبية ومهنية لتوسيع محرك البحث السيادي.',
        '4) voiceScripts: 5 عبارات صوتية قصيرة جاهزة للنطق بلهجات يمنية طبيعية عبر مكتبة الصوت.',
        `النطاق المستهدف: ${domainScope}`,
        `الشخصيات الصوتية الحالية: ${personasList}`,
        `ملخص السوق الحي: ${db.stores.length} متاجر، ${db.products.length} منتجاً، ${(db.harajListings || []).length} إعلان حراج، ${(db.realEstateAds || []).length} إعلان عقار.`,
        gapLines.length > 0
          ? `فجوات المعرفة المفتوحة التي سألها المستخدمون وتحتاج ردوداً معتمدة:\n${gapLines.join('\n')}`
          : '',
        focusPrompt
          ? `توجيه الإدارة الخاص لهذه الدورة:\n${focusPrompt}`
          : '',
        'التزم بصيغة JSON المطابقة للـ Schema بالضبط وبعربية طبيعية واضحة بدون حشو أو مقدمات.',
      ]
        .filter(Boolean)
        .join('\n\n');

      const timeoutMs = 14_000;
      const reqSignal = AbortSignal.timeout(timeoutMs);
      let timerId: ReturnType<typeof setTimeout> | undefined;

      const interaction = await Promise.race([
        ai.interactions.create(
          {
            model: targetModel,
            system_instruction:
              'أنت مدرب ذكاء اصطناعي سيادي لمنصة كنز اليمن. أجب حصراً بكائن JSON مطابق للـ Schema بدقة وإيجاز عملي دون مقدمات أو نصوص إضافية.',
            input: mentorPrompt,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: GEMINI_MENTOR_RESPONSE_SCHEMA,
            },
            store: false,
          } as Parameters<typeof ai.interactions.create>[0],
          { timeout: timeoutMs, maxRetries: 0, signal: reqSignal } as Parameters<
            typeof ai.interactions.create
          >[1]
        ),
        new Promise<never>((_, reject) => {
          timerId = setTimeout(() => reject(new Error('GEMINI_MENTOR_TIMEOUT')), timeoutMs + 500);
        }),
      ]).finally(() => {
        if (timerId) clearTimeout(timerId);
      });

      const rawText = extractInteractionText(interaction);
      const fenced = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      const firstBrace = fenced.indexOf('{');
      const lastBrace = fenced.lastIndexOf('}');
      const jsonCandidate =
        firstBrace >= 0 && lastBrace > firstBrace
          ? fenced.slice(firstBrace, lastBrace + 1)
          : fenced;
      const parsed = JSON.parse(jsonCandidate) as {
        replies?: Array<SovereignTrainingInput>;
        pronunciations?: Array<Partial<SovereignPronunciationRule>>;
        synonyms?: Array<Partial<SovereignSynonymGroup>>;
        voiceScripts?: Array<Partial<SovereignVoiceScriptEntry>>;
      };

      const nowIso = new Date().toISOString();
      if (Array.isArray(parsed.replies)) {
        aiReplies = parsed.replies
          .slice(0, 10)
          .map((item) => sanitizeSovereignTrainingInput(item))
          .filter((r) => r.valid && r.entry)
          .map((r) => ({
            ...r.entry!,
            domain: domainScope !== 'all' ? domainScope : r.entry!.domain,
            priority: Math.max(82, Math.min(98, r.entry!.priority || 88)),
          }));
      }

      if (Array.isArray(parsed.pronunciations)) {
        aiPronunciations = parsed.pronunciations
          .slice(0, 10)
          .map((p, idx) =>
            sanitizePronunciationRule(
              {
                ...p,
                source: 'gemini_mentor',
                createdAt: nowIso,
              },
              `pron-gem-${Date.now().toString(36)}-${idx}`
            )
          )
          .filter((p): p is SovereignPronunciationRule => Boolean(p));
      }

      if (Array.isArray(parsed.synonyms)) {
        aiSynonyms = parsed.synonyms
          .slice(0, 8)
          .map((s, idx) =>
            sanitizeSynonymGroup(
              {
                ...s,
                domain: domainScope !== 'all' ? domainScope : s.domain,
                source: 'gemini_mentor',
                createdAt: nowIso,
              },
              `syn-gem-${Date.now().toString(36)}-${idx}`
            )
          )
          .filter((s): s is SovereignSynonymGroup => Boolean(s));
      }

      if (Array.isArray(parsed.voiceScripts)) {
        aiVoiceScripts = parsed.voiceScripts
          .slice(0, 8)
          .map((v, idx) =>
            sanitizeVoiceScriptEntry(
              {
                ...v,
                source: 'gemini_mentor',
                createdAt: nowIso,
              },
              `vscript-gem-${Date.now().toString(36)}-${idx}`
            )
          )
          .filter((v): v is SovereignVoiceScriptEntry => Boolean(v));
      }

      if (
        aiReplies.length > 0 ||
        aiPronunciations.length > 0 ||
        aiSynonyms.length > 0 ||
        aiVoiceScripts.length > 0
      ) {
        status = 'success';
        modelUsed = targetModel;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const isQuota = /429|resource_exhausted|quota|limit/i.test(msg);
      status = isQuota ? 'cooldown' : 'partial';
      geminiNote = isQuota
        ? 'تم بلوغ حد حصة Gemini السحابية مؤقتاً، ونُفّذ الإثراء من المنهج السيادي الحي للكتالوج.'
        : 'تعذر الوصول الفوري لسحابة Gemini، ونُفّذ الإثراء المحلي من الكتالوج والقواميس المدمجة.';
    }
  } else {
    status = 'partial';
    geminiNote =
      'مفتاح Gemini السحابي غير مضبوط في البيئة؛ نُفّذ إثراء القواميس والردود والنصوص من الكتالوج الحي.';
  }

  const offlineCurriculum = buildOfflineCatalogCurriculum(db);

  let repliesAdded = 0;
  let pronunciationsAdded = 0;
  let synonymsAdded = 0;
  let voiceScriptsAdded = 0;
  let voiceClipsCached = 0;
  let gapsResolved = 0;

  await runLocked(() => {
    // 1. Repair built-in personas if drifted
    const voiceRepair = repairAndUpgradeAiAssistantSettings(
      db.config?.aiAssistantSettings
    );
    if (voiceRepair.repairedCount > 0 || voiceRepair.addedBuiltInsCount > 0) {
      db.config.aiAssistantSettings = voiceRepair.settings;
    }

    // 2. Sync base pack + curriculum + Gemini distilled replies
    const packMerge = mergeSovereignTrainingPack({
      existing: Array.isArray(db.sovereignTrainingEntries)
        ? db.sovereignTrainingEntries
        : [],
      domainFilter: domainScope === 'all' ? undefined : domainScope,
      overwriteBuiltIn: false,
    });

    const batchReplies = mergeTrainedRulesBatch({
      existing: packMerge.entries,
      incoming: [...offlineCurriculum.replies, ...aiReplies],
      idPrefix: status === 'success' ? 'sov-gem' : 'sov-curr',
      overwriteMatchedQuestions: false,
    });
    db.sovereignTrainingEntries = batchReplies.entries;
    repliesAdded = packMerge.addedCount + batchReplies.addedCount;

    // 3. Merge Pronunciation Rules and sync live runtime
    const pronMerge = mergePronunciationRules(
      Array.isArray(db.sovereignPronunciationRules)
        ? db.sovereignPronunciationRules
        : [],
      [...offlineCurriculum.pronunciations, ...aiPronunciations]
    );
    db.sovereignPronunciationRules = pronMerge.rules;
    pronunciationsAdded = pronMerge.addedCount;
    syncRuntimeSpeechLexicon(db.sovereignPronunciationRules);

    // 4. Merge Synonym Groups and sync live runtime NLP engine
    const synMerge = mergeSynonymGroups(
      Array.isArray(db.sovereignSynonymGroups) ? db.sovereignSynonymGroups : [],
      [...offlineCurriculum.synonyms, ...aiSynonyms]
    );
    db.sovereignSynonymGroups = synMerge.groups;
    synonymsAdded = synMerge.addedCount;
    registerDynamicSovereignSynonyms(db.sovereignSynonymGroups);

    // 5. Merge Voice Scripts Library
    const scriptMerge = mergeVoiceScripts(
      Array.isArray(db.sovereignVoiceLibrary) ? db.sovereignVoiceLibrary : [],
      [...offlineCurriculum.voiceScripts, ...aiVoiceScripts]
    );
    db.sovereignVoiceLibrary = scriptMerge.scripts;
    voiceScriptsAdded = scriptMerge.addedCount;

    // 6. Mark open gaps as resolved if replies were added for them during Gemini cycle
    if (status === 'success' && openGaps.length > 0 && aiReplies.length > 0) {
      for (const gap of openGaps) {
        const qNorm = normalizeArabicText(gap.query);
        const matched = db.sovereignTrainingEntries.some((r) => {
          const rNorm = normalizeArabicText(r.questionOrPrompt);
          return (
            rNorm.includes(qNorm.slice(0, 18)) ||
            qNorm.includes(rNorm.slice(0, 18))
          );
        });
        if (matched && dismissSovereignKnowledgeGap(gap.id)) {
          gapsResolved += 1;
        }
      }
    }
  });

  // Step 7: Optional Gemini Neural WAV Voice Bank caching (outside DB lock due to network I/O)
  const clipUpdates = new Map<string, { key: string; engine: string }>();
  const shouldCacheClips =
    Boolean(params.synthesizeVoiceClips) &&
    existingMentor.autoSynthesizeVoiceBank !== false &&
    Boolean(apiKey) &&
    typeof params.synthesizeGeminiVoiceClip === 'function';

  if (shouldCacheClips && params.synthesizeGeminiVoiceClip) {
    const scriptsToCache = (db.sovereignVoiceLibrary || [])
      .filter((s) => s.active && !s.cachedClipKey)
      .slice(0, 3);

    const ttsModel =
      db.config?.aiAssistantSettings?.ttsModel || 'gemini-3.8-flash-lite-tts';

    for (const script of scriptsToCache) {
      const spokenTtsText =
        formatNaturalArabicForTts(script.textAr, 240, script.dialect) || script.textAr;

      // Skip if already present on disk (check both natural formatted text and raw text)
      const preExisting =
        getSovereignVoiceClipFromDisk(voiceBankDir, {
          ttsText: spokenTtsText,
          voiceName: script.voiceName,
          dialect: script.dialect,
          speechRate: 1.0,
        }) ||
        getSovereignVoiceClipFromDisk(voiceBankDir, {
          ttsText: script.textAr,
          voiceName: script.voiceName,
          dialect: script.dialect,
          speechRate: 1.0,
        });
      if (preExisting) {
        clipUpdates.set(script.id, {
          key: preExisting.key,
          engine: preExisting.engine,
        });
        continue;
      }

      const styleDirective = buildGenderMatchedTtsStyle({
        voiceName: script.voiceName,
        dialect: script.dialect,
        personaGender:
          script.voiceName === 'Kore' || script.voiceName === 'Zephyr'
            ? 'female'
            : 'male',
        personaStylePrompt: script.stylePrompt,
      });

      const synth = await params
        .synthesizeGeminiVoiceClip({
          text: spokenTtsText,
          ttsModel,
          voiceName: script.voiceName,
          styleDirective,
        })
        .catch(() => null);

      if (!synth) break; // Respect rate-limit / cooldown cleanly

      const savedMeta = saveSovereignVoiceClipToDisk(voiceBankDir, {
        ttsText: spokenTtsText,
        voiceName: script.voiceName,
        dialect: script.dialect,
        speechRate: 1.0,
        audioBase64: synth.wavData,
        mimeType: 'audio/wav',
        engine: 'gemini_neural',
        ttsModel: synth.modelUsed,
      });
      if (savedMeta) {
        clipUpdates.set(script.id, {
          key: savedMeta.key,
          engine: synth.modelUsed,
        });
        voiceClipsCached += 1;
      }
    }
  }

  const nowIso = new Date().toISOString();
  const summaryAr =
    geminiNote ||
    `دورة تدريب مكتملة (${modelUsed}): +${repliesAdded} ردود · +${pronunciationsAdded} نطق · +${synonymsAdded} مرادفات · +${voiceScriptsAdded} نصوص صوتية · +${voiceClipsCached} ملف WAV مخزّن.`;

  const logEntry: GeminiMentorLogEntry = {
    id: `glog-${Date.now().toString(36)}`,
    timestamp: nowIso,
    trigger: params.trigger,
    status,
    modelUsed,
    repliesAdded,
    pronunciationsAdded,
    synonymsAdded,
    voiceScriptsAdded,
    voiceClipsCached,
    gapsResolved,
    summaryAr: summaryAr.slice(0, 240),
  };

  const bankStatsAfterSynth = getSovereignVoiceBankStats(voiceBankDir);

  await runLocked(async () => {
    if (clipUpdates.size > 0 && Array.isArray(db.sovereignVoiceLibrary)) {
      db.sovereignVoiceLibrary = db.sovereignVoiceLibrary.map((item) => {
        const upd = clipUpdates.get(item.id);
        return upd
          ? { ...item, cachedClipKey: upd.key, audioEngine: upd.engine }
          : item;
      });
    }

    const latestMentor = sanitizeGeminiMentorState(db.geminiMentorState);
    db.geminiMentorState = {
      ...latestMentor,
      lastCycleAt: nowIso,
      lastCycleStatus: status,
      lastCycleSummaryAr: summaryAr.slice(0, 240),
      totalCyclesCompleted: latestMentor.totalCyclesCompleted + 1,
      totalRepliesLearned: latestMentor.totalRepliesLearned + repliesAdded,
      totalPronunciationsLearned:
        latestMentor.totalPronunciationsLearned + pronunciationsAdded,
      totalSynonymsLearned: latestMentor.totalSynonymsLearned + synonymsAdded,
      totalVoiceClipsCached: Math.max(
        latestMentor.totalVoiceClipsCached + voiceClipsCached,
        bankStatsAfterSynth.clipsCount
      ),
      logs: [logEntry, ...latestMentor.logs].slice(0, 30),
    };

    if (params.appendAudit && params.actor) {
      params.appendAudit(
        params.actor.name,
        params.actor.role,
        `دورة المدرب الدائم لذكاء كنز (${status})`,
        summaryAr.slice(0, 120),
        'info'
      );
    }

    await params.saveDb?.();
  });

  const bankStats = bankStatsAfterSynth;

  return {
    success: true,
    status,
    modelUsed,
    repliesAdded,
    pronunciationsAdded,
    synonymsAdded,
    voiceScriptsAdded,
    voiceClipsCached,
    gapsResolved,
    summaryAr,
    mentorState: db.geminiMentorState!,
    pronunciationRules: db.sovereignPronunciationRules || [],
    synonymGroups: db.sovereignSynonymGroups || [],
    voiceLibrary: db.sovereignVoiceLibrary || [],
    voiceBankStats: bankStats,
  };
}

export function startGeminiMentorScheduler(params: {
  db: PlatformDatabase;
  voiceBankDir: string;
  withDbLock?: <T>(fn: () => T | Promise<T>) => Promise<T>;
  saveDb?: () => void | Promise<void>;
  resolveGeminiModel: () => string;
  synthesizeGeminiVoiceClip?: (opts: {
    text: string;
    ttsModel: string;
    voiceName: GeminiPrebuiltVoiceName;
    styleDirective: string;
  }) => Promise<{ wavData: string; modelUsed: string } | null>;
  disabled?: boolean;
}): { stop: () => void } {
  if (params.disabled) {
    return { stop: () => {} };
  }

  let running = false;

  const tick = async () => {
    if (running) return;
    const state = sanitizeGeminiMentorState(params.db.geminiMentorState);
    if (!state.enabled) return;

    const lastMs = state.lastCycleAt ? Date.parse(state.lastCycleAt) : 0;
    const intervalMs = Math.max(10, state.intervalMinutes) * 60_000;
    if (lastMs && Date.now() - lastMs < intervalMs) {
      return;
    }

    running = true;
    try {
      await runGeminiMentorTrainingCycle({
        db: params.db,
        trigger: state.lastCycleAt ? 'scheduled' : 'startup',
        domainScope: 'all',
        synthesizeVoiceClips: state.autoSynthesizeVoiceBank,
        voiceBankDir: params.voiceBankDir,
        withDbLock: params.withDbLock,
        saveDb: params.saveDb,
        resolveGeminiModel: params.resolveGeminiModel,
        synthesizeGeminiVoiceClip: params.synthesizeGeminiVoiceClip,
      });
    } catch {
      // Never crash host server on background mentor cycle failure
    } finally {
      running = false;
    }
  };

  // Run initial bootstrap micro-check shortly after startup, then check every 5 minutes
  const startupTimer = setTimeout(() => {
    void tick();
  }, 15_000);
  startupTimer.unref();

  const intervalTimer = setInterval(() => {
    void tick();
  }, 5 * 60_000);
  intervalTimer.unref();

  return {
    stop: () => {
      clearTimeout(startupTimer);
      clearInterval(intervalTimer);
    },
  };
}
