import type {
  GeminiPrebuiltVoiceName,
  YemeniDialectRegion,
} from '../../types/platform';
import type { CharacterSectionKey } from '../../utils/sectionCharacters';
import type { AiInterfaceDomain } from './privateModelCore';

export type PronunciationCategory =
  | 'dialect'
  | 'brand'
  | 'medical'
  | 'currency'
  | 'tech'
  | 'place';

export interface SovereignPronunciationRule {
  id: string;
  pattern: string;
  replacement: string;
  dialect: YemeniDialectRegion | 'all';
  category: PronunciationCategory;
  ipaOrHintAr?: string;
  source: 'builtin' | 'gemini_mentor' | 'admin';
  active: boolean;
  priority: number;
  createdAt: string;
}

export interface SovereignSynonymGroup {
  id: string;
  labelAr: string;
  terms: string[];
  domain: AiInterfaceDomain | 'all';
  source: 'builtin' | 'gemini_mentor' | 'admin';
  active: boolean;
  createdAt: string;
}

export type VoiceScriptIntent =
  | 'greeting'
  | 'helpful_tip'
  | 'order_alert'
  | 'voice_confirm'
  | 'faq_spoken'
  | 'promo';

export interface SovereignVoiceScriptEntry {
  id: string;
  section: CharacterSectionKey | 'all';
  dialect: YemeniDialectRegion;
  intent: VoiceScriptIntent;
  voiceName: GeminiPrebuiltVoiceName;
  textAr: string;
  stylePrompt: string;
  cachedClipKey?: string;
  audioEngine?: string;
  usageCount: number;
  source: 'builtin' | 'gemini_mentor' | 'admin';
  active: boolean;
  createdAt: string;
}

export interface GeminiMentorLogEntry {
  id: string;
  timestamp: string;
  trigger: 'manual' | 'scheduled' | 'live_interaction' | 'startup';
  status: 'success' | 'partial' | 'cooldown' | 'disabled';
  modelUsed: string;
  repliesAdded: number;
  pronunciationsAdded: number;
  synonymsAdded: number;
  voiceScriptsAdded: number;
  voiceClipsCached: number;
  gapsResolved: number;
  summaryAr: string;
}

export interface GeminiMentorState {
  enabled: boolean;
  autoTrainFromGaps: boolean;
  autoDistillCloudReplies: boolean;
  autoSynthesizeVoiceBank: boolean;
  intervalMinutes: number;
  targetDialects: YemeniDialectRegion[];
  lastCycleAt?: string;
  lastCycleStatus?: 'success' | 'partial' | 'cooldown' | 'disabled';
  lastCycleSummaryAr?: string;
  totalCyclesCompleted: number;
  totalRepliesLearned: number;
  totalPronunciationsLearned: number;
  totalSynonymsLearned: number;
  totalVoiceClipsCached: number;
  logs: GeminiMentorLogEntry[];
}

export const DEFAULT_GEMINI_MENTOR_STATE: GeminiMentorState = {
  enabled: true,
  autoTrainFromGaps: true,
  autoDistillCloudReplies: true,
  autoSynthesizeVoiceBank: true,
  intervalMinutes: 45,
  targetDialects: ['yemeni_balanced', 'sanaani', 'adeni', 'taizi', 'hadhrami'],
  totalCyclesCompleted: 0,
  totalRepliesLearned: 0,
  totalPronunciationsLearned: 0,
  totalSynonymsLearned: 0,
  totalVoiceClipsCached: 0,
  logs: [],
};

const VALID_DIALECTS = new Set<YemeniDialectRegion | 'all'>([
  'all',
  'sanaani',
  'adeni',
  'taizi',
  'hadhrami',
  'yemeni_balanced',
]);

const VALID_CATEGORIES = new Set<PronunciationCategory>([
  'dialect',
  'brand',
  'medical',
  'currency',
  'tech',
  'place',
]);

const VALID_DOMAINS = new Set<AiInterfaceDomain | 'all'>([
  'all',
  'storefront',
  'merchant_catalog',
  'craftsman_services',
  'business_erp',
  'media_studio',
  'admin_ops',
]);

const VALID_VOICES = new Set<GeminiPrebuiltVoiceName>([
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Zephyr',
]);

const VALID_INTENTS = new Set<VoiceScriptIntent>([
  'greeting',
  'helpful_tip',
  'order_alert',
  'voice_confirm',
  'faq_spoken',
  'promo',
]);

const BUILTIN_CREATED_AT = '2026-01-01T00:00:00.000Z';

export const BUILTIN_PRONUNCIATION_RULES: SovereignPronunciationRule[] = [
  {
    id: 'pron-builtin-kanz',
    pattern: 'Kanz Al-Yemen',
    replacement: 'كَنْزُ اليَمَن',
    dialect: 'all',
    category: 'brand',
    ipaOrHintAr: 'نطق عربي واضح للاسم التجاري',
    source: 'builtin',
    active: true,
    priority: 95,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-pos',
    pattern: 'POS',
    replacement: 'نِقْطَة البَيْع',
    dialect: 'all',
    category: 'tech',
    ipaOrHintAr: 'تحويل الاختصار الإنجليزي لنطق عربي مفهوم',
    source: 'builtin',
    active: true,
    priority: 92,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-erp',
    pattern: 'ERP',
    replacement: 'نِظَام إِدَارَة الأَعْمَال',
    dialect: 'all',
    category: 'tech',
    ipaOrHintAr: 'توضيح اختصار كنز أعمال صوتياً',
    source: 'builtin',
    active: true,
    priority: 92,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-ibb',
    pattern: 'إب',
    replacement: 'إِبّ',
    dialect: 'all',
    category: 'place',
    ipaOrHintAr: 'تشديد الباء لنطق اسم محافظة إب الصحيح',
    source: 'builtin',
    active: true,
    priority: 90,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-hodeidah',
    pattern: 'الحديدة',
    replacement: 'الحُدَيْدَة',
    dialect: 'all',
    category: 'place',
    ipaOrHintAr: 'تشكيل الحُدَيْدَة لتفادي نطقها كحديد',
    source: 'builtin',
    active: true,
    priority: 90,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-seera',
    pattern: 'صيرة',
    replacement: 'صِيرَة',
    dialect: 'all',
    category: 'place',
    ipaOrHintAr: 'مديرية صِيرَة في عدن',
    source: 'builtin',
    active: true,
    priority: 88,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-dyna',
    pattern: 'دينا',
    replacement: 'شاحنة دِينَا',
    dialect: 'all',
    category: 'dialect',
    ipaOrHintAr: 'توضيح مركبة النقل دينا صوتياً',
    source: 'builtin',
    active: true,
    priority: 86,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-escrow',
    pattern: 'Escrow',
    replacement: 'الضمان المالي',
    dialect: 'all',
    category: 'currency',
    ipaOrHintAr: 'تعريب مصطلح الضمان المالي',
    source: 'builtin',
    active: true,
    priority: 90,
    createdAt: BUILTIN_CREATED_AT,
  },

  {
    id: 'pron-builtin-yer',
    pattern: 'YER',
    replacement: 'ريال يمني',
    dialect: 'all',
    category: 'currency',
    ipaOrHintAr: 'العملة اليمنية',
    source: 'builtin',
    active: true,
    priority: 91,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-sar',
    pattern: 'SAR',
    replacement: 'ريال سعودي',
    dialect: 'all',
    category: 'currency',
    ipaOrHintAr: 'ريال سعودي',
    source: 'builtin',
    active: true,
    priority: 91,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-jaib',
    pattern: 'Jaib',
    replacement: 'جيب',
    dialect: 'all',
    category: 'tech',
    ipaOrHintAr: 'محفظة جيب الإلكترونية',
    source: 'builtin',
    active: true,
    priority: 88,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-jawali',
    pattern: 'Jawali',
    replacement: 'جَوَالي',
    dialect: 'all',
    category: 'tech',
    ipaOrHintAr: 'محفظة جوالي',
    source: 'builtin',
    active: true,
    priority: 88,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-floosak',
    pattern: 'Floosak',
    replacement: 'فُلُوسَك',
    dialect: 'all',
    category: 'tech',
    ipaOrHintAr: 'محفظة فلوسك',
    source: 'builtin',
    active: true,
    priority: 88,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-sanaa',
    pattern: 'صنعاء',
    replacement: 'صَنْعَاء',
    dialect: 'all',
    category: 'place',
    ipaOrHintAr: 'تشكيل صنعاء بوضوح',
    source: 'builtin',
    active: true,
    priority: 89,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-taiz',
    pattern: 'تعز',
    replacement: 'تَعِزّ',
    dialect: 'all',
    category: 'place',
    ipaOrHintAr: 'نطق تعز الصحيح',
    source: 'builtin',
    active: true,
    priority: 89,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-aden',
    pattern: 'عدن',
    replacement: 'عَدَن',
    dialect: 'all',
    category: 'place',
    ipaOrHintAr: 'نطق عدن',
    source: 'builtin',
    active: true,
    priority: 89,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-haraj',
    pattern: 'الحراج',
    replacement: 'الحَرَاج',
    dialect: 'all',
    category: 'dialect',
    ipaOrHintAr: 'سوق الحراج',
    source: 'builtin',
    active: true,
    priority: 85,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-wasla',
    pattern: 'وصلة',
    replacement: 'وَصْلَة',
    dialect: 'all',
    category: 'brand',
    ipaOrHintAr: 'اسم خدمة التوصيل إن وُجد',
    source: 'builtin',
    active: true,
    priority: 84,
    createdAt: BUILTIN_CREATED_AT,
  },

  {
    id: 'pron-builtin-taiz',
    pattern: 'تعز',
    replacement: 'تَعِزّ',
    dialect: 'all',
    category: 'place',
    ipaOrHintAr: 'ضبط مخارج تعز صوتياً',
    source: 'builtin',
    active: true,
    priority: 88,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'pron-builtin-mukalla',
    pattern: 'المكلا',
    replacement: 'المُكَلَّا',
    dialect: 'all',
    category: 'place',
    ipaOrHintAr: 'ضبط نطق مدينة المكلا',
    source: 'builtin',
    active: true,
    priority: 88,
    createdAt: BUILTIN_CREATED_AT,
  },
];

export const BUILTIN_SYNONYM_GROUPS: SovereignSynonymGroup[] = [
  {
    id: 'syn-builtin-yemeni-slang',
    labelAr: 'مفردات التسوق اليمنية الشائعة',
    terms: ['حالي', 'قوي', 'ممتاز', 'اصلي', 'مضمون', 'توب', 'درجة اولى'],
    domain: 'storefront',
    source: 'builtin',
    active: true,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'syn-builtin-time-words',
    labelAr: 'تعبيرات السرعة والوقت باللهجات اليمنية',
    terms: ['الان', 'ذلحين', 'دحين', 'هسا', 'فورا', 'مستعجل', 'سريع'],
    domain: 'all',
    source: 'builtin',
    active: true,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'syn-builtin-vehicles',
    labelAr: 'مركبات النقل والشحن اليمني',
    terms: ['توصيل', 'نقل', 'شحن', 'دباب', 'سياره', 'دينا', 'شاص', 'قاطر', 'شاحنه'],
    domain: 'storefront',
    source: 'builtin',
    active: true,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'syn-builtin-solar-craft',
    labelAr: 'أعطال الكهرباء والطاقة الشمسية',
    terms: ['كهرباء', 'طاقه شمسيه', 'الواح', 'انفرتر', 'بطاريه', 'سباك', 'مكيف', 'صيانه'],
    domain: 'craftsman_services',
    source: 'builtin',
    active: true,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'syn-builtin-accounting',
    labelAr: 'عمليات المحاسبة والجرد والفواتير',
    terms: ['فاتوره', 'صرف', 'سند', 'جرد', 'مخزن', 'باركود', 'رصيد', 'اجل', 'ذمه'],
    domain: 'business_erp',
    source: 'builtin',
    active: true,
    createdAt: BUILTIN_CREATED_AT,
  },
];

export const BUILTIN_VOICE_SCRIPTS: SovereignVoiceScriptEntry[] = [
  {
    id: 'vscript-builtin-storefront-bal',
    section: 'storefront',
    dialect: 'yemeni_balanced',
    intent: 'greeting',
    voiceName: 'Charon',
    textAr: 'أهلاً بك في كنز اليمن، قل لي ماذا تبحث عنه وسأساعدك فوراً.',
    stylePrompt: 'Warm, helpful Yemeni marketplace concierge, crisp natural Arabic.',
    usageCount: 0,
    source: 'builtin',
    active: true,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'vscript-builtin-transport-bal',
    section: 'transport',
    dialect: 'yemeni_balanced',
    intent: 'helpful_tip',
    voiceName: 'Puck',
    textAr: 'حدد نقطة الانطلاق والوصول وسنحسب لك أفضل سعر توصيل مع أقرب سائق موثق.',
    stylePrompt: 'Brisk, friendly transport coordinator, crisp Arabic.',
    usageCount: 0,
    source: 'builtin',
    active: true,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'vscript-builtin-healthcare-bal',
    section: 'healthcare',
    dialect: 'yemeni_balanced',
    intent: 'helpful_tip',
    voiceName: 'Zephyr',
    textAr: 'يمكنك حجز أقرب مستشفى أو عيادة أو صيدلية ومراجعة مواعيدك بسهولة.',
    stylePrompt: 'Warm, reassuring medical coordinator, clear everyday Arabic.',
    usageCount: 0,
    source: 'builtin',
    active: true,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'vscript-builtin-jobs-bal',
    section: 'jobs',
    dialect: 'yemeni_balanced',
    intent: 'helpful_tip',
    voiceName: 'Kore',
    textAr: 'تصفح الوظائف المتاحة أو قدّم ملفك مباشرة، ونتمنى لك كل التوفيق.',
    stylePrompt: 'Bright, encouraging career advisor, crisp Arabic.',
    usageCount: 0,
    source: 'builtin',
    active: true,
    createdAt: BUILTIN_CREATED_AT,
  },
  {
    id: 'vscript-builtin-order-confirm',
    section: 'tracking',
    dialect: 'sanaani',
    intent: 'order_alert',
    voiceName: 'Charon',
    textAr: 'تم تحديث حالة طلبك بنجاح، وأموالك محفوظة في الضمان حتى الفحص والاستلام.',
    stylePrompt: 'Confident reassuring Sanaani tone, clear Arabic.',
    usageCount: 0,
    source: 'builtin',
    active: true,
    createdAt: BUILTIN_CREATED_AT,
  },
];

// Active runtime pronunciation rules (populated on server boot and browser catalog load)
let runtimePronunciationRules: SovereignPronunciationRule[] = [
  ...BUILTIN_PRONUNCIATION_RULES,
];

export function syncRuntimeSpeechLexicon(
  rules?: SovereignPronunciationRule[] | null
): void {
  if (!Array.isArray(rules) || rules.length === 0) {
    runtimePronunciationRules = [...BUILTIN_PRONUNCIATION_RULES];
    return;
  }
  const merged = mergePronunciationRules(BUILTIN_PRONUNCIATION_RULES, rules).rules;
  runtimePronunciationRules = merged.filter((r) => r.active);
}

export function getRuntimeSpeechLexicon(): SovereignPronunciationRule[] {
  return runtimePronunciationRules;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function applyDynamicPronunciationRules(
  text: string,
  dialect: YemeniDialectRegion = 'yemeni_balanced',
  customRules?: SovereignPronunciationRule[]
): string {
  if (!text || typeof text !== 'string') return '';
  const sourceRules = customRules || runtimePronunciationRules;
  if (!sourceRules || sourceRules.length === 0) return text;

  const eligible = sourceRules
    .filter(
      (r) =>
        r.active &&
        r.pattern.trim().length >= 2 &&
        (r.dialect === 'all' || r.dialect === dialect)
    )
    .sort((a, b) => b.priority - a.priority || b.pattern.length - a.pattern.length);

  let out = text;
  for (const rule of eligible) {
    const cleanPattern = rule.pattern.trim();
    const cleanReplacement = rule.replacement.trim();
    if (!cleanPattern || !cleanReplacement) continue;
    const isAsciiOnly = /^[a-zA-Z0-9._-]+$/.test(cleanPattern);
    const escaped = escapeRegExp(cleanPattern);
    const regex = isAsciiOnly
      ? new RegExp(`\\b${escaped}\\b`, 'gi')
      : new RegExp(`(^|[\\s،.(«"])${escaped}(?=$|[\\s،.!؟?»")])`, 'g');
    out = out.replace(regex, (full, prefix = '') =>
      isAsciiOnly ? cleanReplacement : `${prefix}${cleanReplacement}`
    );
  }
  return out.replace(/\s+/g, ' ').trim();
}

function cleanStr(val: unknown, maxLen: number): string {
  return typeof val === 'string'
    ? val.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, maxLen)
    : '';
}

export function sanitizePronunciationRule(
  raw: unknown,
  fallbackId?: string
): SovereignPronunciationRule | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SovereignPronunciationRule>;
  const pattern = cleanStr(obj.pattern, 80);
  const replacement = cleanStr(obj.replacement, 120);
  if (pattern.length < 2 || replacement.length < 1) return null;
  if (/^https?:/i.test(pattern) || /script/i.test(pattern)) return null;

  const dialect = VALID_DIALECTS.has(obj.dialect as YemeniDialectRegion | 'all')
    ? (obj.dialect as YemeniDialectRegion | 'all')
    : 'all';
  const category = VALID_CATEGORIES.has(obj.category as PronunciationCategory)
    ? (obj.category as PronunciationCategory)
    : 'dialect';
  const source =
    obj.source === 'builtin' || obj.source === 'gemini_mentor' || obj.source === 'admin'
      ? obj.source
      : 'admin';
  const priority =
    typeof obj.priority === 'number' && Number.isFinite(obj.priority)
      ? Math.min(100, Math.max(1, Math.round(obj.priority)))
      : 85;

  return {
    id:
      cleanStr(obj.id, 64) ||
      fallbackId ||
      `pron-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    pattern,
    replacement,
    dialect,
    category,
    ipaOrHintAr: cleanStr(obj.ipaOrHintAr, 140) || undefined,
    source,
    active: obj.active !== false,
    priority,
    createdAt: cleanStr(obj.createdAt, 40) || new Date().toISOString(),
  };
}

export function sanitizeSynonymGroup(
  raw: unknown,
  fallbackId?: string
): SovereignSynonymGroup | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SovereignSynonymGroup>;
  const labelAr = cleanStr(obj.labelAr, 100);
  const rawTerms = Array.isArray(obj.terms)
    ? obj.terms
    : typeof obj.terms === 'string'
      ? String(obj.terms).split(/[,،\n]+/)
      : [];
  const terms = Array.from(
    new Set(
      rawTerms
        .map((t) => cleanStr(t, 48))
        .filter((t) => t.length >= 2)
    )
  ).slice(0, 18);
  if (terms.length < 2) return null;

  const domain = VALID_DOMAINS.has(obj.domain as AiInterfaceDomain | 'all')
    ? (obj.domain as AiInterfaceDomain | 'all')
    : 'all';
  const source =
    obj.source === 'builtin' || obj.source === 'gemini_mentor' || obj.source === 'admin'
      ? obj.source
      : 'admin';

  return {
    id:
      cleanStr(obj.id, 64) ||
      fallbackId ||
      `syn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    labelAr: labelAr || terms.slice(0, 3).join(' / '),
    terms,
    domain,
    source,
    active: obj.active !== false,
    createdAt: cleanStr(obj.createdAt, 40) || new Date().toISOString(),
  };
}

export function sanitizeVoiceScriptEntry(
  raw: unknown,
  fallbackId?: string
): SovereignVoiceScriptEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SovereignVoiceScriptEntry>;
  const textAr = cleanStr(obj.textAr, 240);
  if (textAr.length < 4) return null;

  const dialect =
    obj.dialect && obj.dialect !== ('all' as unknown) && VALID_DIALECTS.has(obj.dialect)
      ? obj.dialect
      : 'yemeni_balanced';
  const intent = VALID_INTENTS.has(obj.intent as VoiceScriptIntent)
    ? (obj.intent as VoiceScriptIntent)
    : 'helpful_tip';
  const voiceName = VALID_VOICES.has(obj.voiceName as GeminiPrebuiltVoiceName)
    ? (obj.voiceName as GeminiPrebuiltVoiceName)
    : 'Charon';
  const section = (cleanStr(obj.section, 32) || 'all') as CharacterSectionKey | 'all';
  const source =
    obj.source === 'builtin' || obj.source === 'gemini_mentor' || obj.source === 'admin'
      ? obj.source
      : 'gemini_mentor';

  return {
    id:
      cleanStr(obj.id, 64) ||
      fallbackId ||
      `vscript-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    section,
    dialect,
    intent,
    voiceName,
    textAr,
    stylePrompt:
      cleanStr(obj.stylePrompt, 200) ||
      'Warm, natural Yemeni conversational tone, crisp everyday Arabic.',
    cachedClipKey: cleanStr(obj.cachedClipKey, 120) || undefined,
    audioEngine: cleanStr(obj.audioEngine, 40) || undefined,
    usageCount:
      typeof obj.usageCount === 'number' && Number.isFinite(obj.usageCount) && obj.usageCount >= 0
        ? Math.round(obj.usageCount)
        : 0,
    source,
    active: obj.active !== false,
    createdAt: cleanStr(obj.createdAt, 40) || new Date().toISOString(),
  };
}

export function sanitizeGeminiMentorState(
  raw?: Partial<GeminiMentorState> | null
): GeminiMentorState {
  const base = DEFAULT_GEMINI_MENTOR_STATE;
  if (!raw || typeof raw !== 'object') {
    return { ...base, targetDialects: [...base.targetDialects], logs: [] };
  }
  const targetDialects = Array.isArray(raw.targetDialects)
    ? Array.from(
        new Set(
          raw.targetDialects.filter(
            (d): d is YemeniDialectRegion =>
              typeof d === 'string' &&
              (d as string) !== 'all' &&
              VALID_DIALECTS.has(d as YemeniDialectRegion)
          )
        )
      )
    : [...base.targetDialects];
  const logs: GeminiMentorLogEntry[] = Array.isArray(raw.logs)
    ? raw.logs
        .filter((l): l is GeminiMentorLogEntry => Boolean(l && typeof l === 'object' && l.summaryAr))
        .slice(0, 30)
        .map((l) => ({
          id: cleanStr(l.id, 64) || `glog-${Date.now().toString(36)}`,
          timestamp: cleanStr(l.timestamp, 40) || new Date().toISOString(),
          trigger:
            l.trigger === 'scheduled' ||
            l.trigger === 'live_interaction' ||
            l.trigger === 'startup'
              ? l.trigger
              : 'manual',
          status:
            l.status === 'success' || l.status === 'partial' || l.status === 'cooldown'
              ? l.status
              : 'disabled',
          modelUsed: cleanStr(l.modelUsed, 64) || 'kanz-sovereign-arabic-v1',
          repliesAdded: Math.max(0, Number(l.repliesAdded) || 0),
          pronunciationsAdded: Math.max(0, Number(l.pronunciationsAdded) || 0),
          synonymsAdded: Math.max(0, Number(l.synonymsAdded) || 0),
          voiceScriptsAdded: Math.max(0, Number(l.voiceScriptsAdded) || 0),
          voiceClipsCached: Math.max(0, Number(l.voiceClipsCached) || 0),
          gapsResolved: Math.max(0, Number(l.gapsResolved) || 0),
          summaryAr: cleanStr(l.summaryAr, 240),
        }))
    : [];

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    autoTrainFromGaps:
      typeof raw.autoTrainFromGaps === 'boolean'
        ? raw.autoTrainFromGaps
        : base.autoTrainFromGaps,
    autoDistillCloudReplies:
      typeof raw.autoDistillCloudReplies === 'boolean'
        ? raw.autoDistillCloudReplies
        : base.autoDistillCloudReplies,
    autoSynthesizeVoiceBank:
      typeof raw.autoSynthesizeVoiceBank === 'boolean'
        ? raw.autoSynthesizeVoiceBank
        : base.autoSynthesizeVoiceBank,
    intervalMinutes:
      typeof raw.intervalMinutes === 'number' && Number.isFinite(raw.intervalMinutes)
        ? Math.min(720, Math.max(10, Math.round(raw.intervalMinutes)))
        : base.intervalMinutes,
    targetDialects: targetDialects.length > 0 ? targetDialects : [...base.targetDialects],
    lastCycleAt: cleanStr(raw.lastCycleAt, 40) || undefined,
    lastCycleStatus:
      raw.lastCycleStatus === 'success' ||
      raw.lastCycleStatus === 'partial' ||
      raw.lastCycleStatus === 'cooldown' ||
      raw.lastCycleStatus === 'disabled'
        ? raw.lastCycleStatus
        : undefined,
    lastCycleSummaryAr: cleanStr(raw.lastCycleSummaryAr, 240) || undefined,
    totalCyclesCompleted: Math.max(0, Number(raw.totalCyclesCompleted) || 0),
    totalRepliesLearned: Math.max(0, Number(raw.totalRepliesLearned) || 0),
    totalPronunciationsLearned: Math.max(0, Number(raw.totalPronunciationsLearned) || 0),
    totalSynonymsLearned: Math.max(0, Number(raw.totalSynonymsLearned) || 0),
    totalVoiceClipsCached: Math.max(0, Number(raw.totalVoiceClipsCached) || 0),
    logs,
  };
}

export function mergePronunciationRules(
  existing: SovereignPronunciationRule[],
  incoming: SovereignPronunciationRule[]
): { rules: SovereignPronunciationRule[]; addedCount: number } {
  const byKey = new Map<string, SovereignPronunciationRule>();
  const list: SovereignPronunciationRule[] = [];
  for (const r of existing || []) {
    const clean = sanitizePronunciationRule(r, r.id);
    if (!clean) continue;
    const key = `${clean.dialect}:${clean.pattern.toLowerCase()}`;
    if (!byKey.has(key)) {
      byKey.set(key, clean);
      list.push(clean);
    }
  }
  let addedCount = 0;
  for (const r of incoming || []) {
    const clean = sanitizePronunciationRule(r, r.id);
    if (!clean) continue;
    const key = `${clean.dialect}:${clean.pattern.toLowerCase()}`;
    if (!byKey.has(key)) {
      byKey.set(key, clean);
      list.push(clean);
      addedCount += 1;
    }
  }
  return { rules: list.slice(0, 350), addedCount };
}

export function mergeSynonymGroups(
  existing: SovereignSynonymGroup[],
  incoming: SovereignSynonymGroup[]
): { groups: SovereignSynonymGroup[]; addedCount: number } {
  const list: SovereignSynonymGroup[] = [];
  const signatureSet = new Set<string>();
  const makeSig = (g: SovereignSynonymGroup) =>
    `${g.domain}:${[...g.terms].sort().slice(0, 4).join('|').toLowerCase()}`;

  for (const g of existing || []) {
    const clean = sanitizeSynonymGroup(g, g.id);
    if (!clean) continue;
    const sig = makeSig(clean);
    if (!signatureSet.has(sig)) {
      signatureSet.add(sig);
      list.push(clean);
    }
  }
  let addedCount = 0;
  for (const g of incoming || []) {
    const clean = sanitizeSynonymGroup(g, g.id);
    if (!clean) continue;
    const sig = makeSig(clean);
    if (!signatureSet.has(sig)) {
      signatureSet.add(sig);
      list.push(clean);
      addedCount += 1;
    }
  }
  return { groups: list.slice(0, 200), addedCount };
}

export function mergeVoiceScripts(
  existing: SovereignVoiceScriptEntry[],
  incoming: SovereignVoiceScriptEntry[]
): { scripts: SovereignVoiceScriptEntry[]; addedCount: number } {
  const list: SovereignVoiceScriptEntry[] = [];
  const seen = new Set<string>();
  const makeKey = (s: SovereignVoiceScriptEntry) =>
    `${s.section}:${s.dialect}:${s.textAr.toLowerCase()}`;

  for (const s of existing || []) {
    const clean = sanitizeVoiceScriptEntry(s, s.id);
    if (!clean) continue;
    const k = makeKey(clean);
    if (!seen.has(k)) {
      seen.add(k);
      list.push(clean);
    }
  }
  let addedCount = 0;
  for (const s of incoming || []) {
    const clean = sanitizeVoiceScriptEntry(s, s.id);
    if (!clean) continue;
    const k = makeKey(clean);
    if (!seen.has(k)) {
      seen.add(k);
      list.push(clean);
      addedCount += 1;
    }
  }
  return { scripts: list.slice(0, 250), addedCount };
}
