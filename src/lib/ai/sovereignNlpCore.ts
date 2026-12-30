import type { AiInterfaceDomain } from './privateModelCore';
import type { SovereignSynonymGroup } from './sovereignSpeechLexicon';

export interface SovereignTrainingEntry {
  id: string;
  domain: AiInterfaceDomain | 'all';
  triggerKeywords: string[];
  questionOrPrompt: string;
  answerTemplate: string;
  suggestedTitle?: string;
  promoHint?: string;
  active: boolean;
  priority: number;
  createdAt: string;
  updatedAt?: string;
}

export interface SovereignTrainingInput {
  domain?: AiInterfaceDomain | 'all';
  triggerKeywords?: string[] | string;
  questionOrPrompt?: string;
  answerTemplate?: string;
  suggestedTitle?: string;
  promoHint?: string;
  active?: boolean;
  priority?: number;
}

const VALID_DOMAINS = new Set<AiInterfaceDomain | 'all'>([
  'all',
  'storefront',
  'merchant_catalog',
  'craftsman_services',
  'business_erp',
  'media_studio',
  'admin_ops',
]);

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u0640]/g;
const ARABIC_STOPWORDS = new Set([
  'في',
  'من',
  'على',
  'الى',
  'إلى',
  'عن',
  'مع',
  'هذا',
  'هذه',
  'ذلك',
  'تلك',
  'التي',
  'الذي',
  'الذين',
  'ما',
  'ماذا',
  'كيف',
  'هل',
  'او',
  'أو',
  'ثم',
  'لا',
  'نعم',
  'ان',
  'إن',
  'أن',
  'كان',
  'يكون',
  'لي',
  'لك',
  'لنا',
  'عند',
  'عندي',
  'اريد',
  'أريد',
  'ابغى',
  'أبغى',
  'ممكن',
  'لو',
  'سمحت',
  'كم',
  'the',
  'a',
  'an',
  'and',
  'or',
  'for',
  'to',
  'of',
  'in',
  'is',
  'are',
]);

export function normalizeArabicDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function normalizeArabicText(raw: string): string {
  const clean = normalizeArabicDigits(String(raw || ''))
    .toLowerCase()
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}\s.+-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean;
}

function lightStemArabicToken(token: string): string {
  if (token.length <= 3) return token;
  let stem = token;
  for (const prefix of ['وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'و', 'ب', 'ل', 'ف']) {
    if (stem.startsWith(prefix) && stem.length - prefix.length >= 3) {
      stem = stem.slice(prefix.length);
      break;
    }
  }
  for (const suffix of ['ات', 'ون', 'ين', 'ان', 'ها', 'هم', 'هن', 'كم', 'يه', 'ه']) {
    if (stem.endsWith(suffix) && stem.length - suffix.length >= 3) {
      stem = stem.slice(0, stem.length - suffix.length);
      break;
    }
  }
  return stem;
}

const ARABIC_SYNONYM_GROUPS: string[][] = [
  ['عمله', 'عملات', 'صرف', 'مصارفه', 'تصريف', 'تحويل', 'سعودي', 'سعوديه', 'دولار', 'درهم', 'يمني', 'sar', 'usd', 'aed', 'yer'],
  ['لايف', 'مباشر', 'live', 'تفاعلي', 'حوار', 'جيمناي', 'جمني', 'جيمني', 'gemini'],
  ['ميسر', 'سهل', 'بسيط', 'قراءه', 'اميه', 'كبار'],
  ['تخزين', 'مخزون', 'مستودع', 'رفوف', 'جرد'],
  ['مراجعه', 'مراجعات', 'تقييم', 'تقييمات', 'نجوم', 'اراء'],
  ['تقرير', 'تقارير', 'احصائيات', 'ارباح', 'مبيعات'],
  ['جيتهب', 'github', 'vscodroid', 'مستودع', 'تحديثات', 'مزامنه', 'رفع'],
  ['صوت', 'نطق', 'لهجه', 'لهجات', 'نبره', 'lahgtna', 'omnivoice', 'معايره', 'شخصيه', 'شخصيات', 'رجل', 'فتاه', 'نسائي', 'رجالي'],
  ['سيادي', 'تدريب', 'قاعده', 'قواعد', 'معلومات', 'بيانات', 'تعليم', 'مختبر', 'تطوير'],
  ['محافظات', 'محافظه', 'صنعاء', 'عدن', 'تعز', 'حضرموت', 'المكلا', 'اب', 'الحديده', 'ذمار', 'مارب', 'شحن', 'توصيل', 'نقل'],
  ['ضمان', 'وسيط', 'اسكرو', 'escrow', 'فحص', 'صندوق', 'استرجاع', 'استرداد', 'مرتجع', 'نزاع', 'تجميد', 'حمايه'],
  ['محفظه', 'جيب', 'جوالي', 'فلوسك', 'ون كاش', 'كريمي', 'سبأ كاش', 'دفع', 'سداد', 'شحن رصيد', 'qr', 'رمز دفع', 'حواله'],
  ['فاتوره', 'فواتير', 'باركود', 'كاشير', 'pos', 'ذمم', 'اجل', 'مصروفات', 'مشتريات'],
  ['عموله', 'عمولات', 'ضريبه', 'رسوم', 'اعدادات'],
  ['حرفي', 'مهني', 'فني', 'صيانه', 'طاقه', 'شمسيه', 'كهرباء', 'سباكه', 'تكييف', 'عرض سعر', 'معاينه'],
  ['حراج', 'مستعمل', 'عقار', 'عقارات', 'شقه', 'ارض', 'فيلا', 'جمله', 'b2b'],
  ['مستشفي', 'مستشفيات', 'عياده', 'عيادات', 'دكتور', 'طبيب', 'اطباء', 'صيدليه', 'صيدليات', 'مختبر', 'اسنان', 'اشعه', 'طوارئ', 'صحي', 'طبي', 'حجز طبي', 'كشفيه'],
  ['وظيفه', 'وظائف', 'توظيف', 'شاغر', 'شواغر', 'راتب', 'رواتب', 'دوام', 'تقديم', 'سيره ذاتيه', 'cv', 'منظمه', 'شركه', 'يمن اتش ار', 'yemenhr', 'اعلان وظيفي'],
  ['خريطه', 'خرائط', 'قريب', 'قريبه', 'اقرب', 'موقع', 'عنوان', 'اتجاهات', 'gps', 'احداثيات', 'لوكيشن', 'حولي', 'مجاور', 'دبوس'],
];

const TOKEN_SYNONYM_INDEX = new Map<string, string[]>();
ARABIC_SYNONYM_GROUPS.forEach((group, idx) => {
  const synTag = `@syn${idx}`;
  for (const raw of group) {
    const norm = raw
      .toLowerCase()
      .replace(ARABIC_DIACRITICS_REGEX, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه');
    const existing = TOKEN_SYNONYM_INDEX.get(norm) || [];
    if (!existing.includes(synTag)) {
      existing.push(synTag);
      TOKEN_SYNONYM_INDEX.set(norm, existing);
    }
  }
});

const DYNAMIC_SYNONYM_INDEX = new Map<string, string[]>();

export function registerDynamicSovereignSynonyms(
  groups: SovereignSynonymGroup[]
): void {
  DYNAMIC_SYNONYM_INDEX.clear();
  (Array.isArray(groups) ? groups : []).forEach((group, idx) => {
    if (!group || group.active === false || !Array.isArray(group.terms)) return;
    const synTag = `@dsyn_${idx}`;
    for (const rawTerm of group.terms) {
      const normPhrase = normalizeArabicText(String(rawTerm || ''));
      if (!normPhrase) continue;
      for (const word of normPhrase.split(' ')) {
        if (word.length < 2 || ARABIC_STOPWORDS.has(word)) continue;
        const targets = new Set([word, lightStemArabicToken(word)]);
        for (const t of targets) {
          const existing = DYNAMIC_SYNONYM_INDEX.get(t) || [];
          if (!existing.includes(synTag)) {
            existing.push(synTag);
            DYNAMIC_SYNONYM_INDEX.set(t, existing);
          }
        }
      }
    }
  });
}

export function tokenizeArabicCorpus(text: string): string[] {
  const norm = normalizeArabicText(text);
  if (!norm) return [];
  const rawTokens = norm.split(' ').filter((w) => w.length >= 2);
  const terms: string[] = [];
  for (const tok of rawTokens) {
    if (ARABIC_STOPWORDS.has(tok)) continue;
    terms.push(tok);
    const stemmed = lightStemArabicToken(tok);
    if (stemmed !== tok && stemmed.length >= 2) {
      terms.push(stemmed);
    }
    const synTags =
      TOKEN_SYNONYM_INDEX.get(tok) || TOKEN_SYNONYM_INDEX.get(stemmed);
    if (synTags) {
      for (const st of synTags) {
        terms.push(st);
      }
    }
    const dynTags =
      DYNAMIC_SYNONYM_INDEX.get(tok) || DYNAMIC_SYNONYM_INDEX.get(stemmed);
    if (dynTags) {
      for (const dt of dynTags) {
        terms.push(dt);
      }
    }
    if (tok.length >= 4) {
      for (let i = 0; i <= tok.length - 3 && i < 8; i += 1) {
        terms.push(`#${tok.slice(i, i + 3)}`);
      }
    }
  }
  return terms;
}

export interface RelevanceExplanation {
  score: number;
  exactPhrase: boolean;
  matchedTerms: string[];
  matchedKeywords: string[];
  confidencePercent: number;
}

export function explainTextRelevance(
  query: string,
  candidateDoc: string,
  extraKeywords: string[] = []
): RelevanceExplanation {
  const queryNorm = normalizeArabicText(query);
  const docNorm = normalizeArabicText(
    `${candidateDoc} ${extraKeywords.join(' ')}`
  );
  if (!queryNorm || !docNorm) {
    return {
      score: 0,
      exactPhrase: false,
      matchedTerms: [],
      matchedKeywords: [],
      confidencePercent: 0,
    };
  }

  let score = 0;
  const exactPhrase = docNorm.includes(queryNorm) && queryNorm.length >= 4;
  if (exactPhrase) {
    score += 3.5;
  }

  const qTerms = new Set(tokenizeArabicCorpus(query));
  const dTerms = tokenizeArabicCorpus(`${candidateDoc} ${extraKeywords.join(' ')}`);
  if (qTerms.size === 0 || dTerms.length === 0) {
    const rounded = Number(score.toFixed(4));
    return {
      score: rounded,
      exactPhrase,
      matchedTerms: [],
      matchedKeywords: [],
      confidencePercent: exactPhrase ? 92 : 0,
    };
  }

  const dFreq = new Map<string, number>();
  for (const t of dTerms) {
    dFreq.set(t, (dFreq.get(t) || 0) + 1);
  }

  let matchedFullWords = 0;
  let weightedOverlap = 0;
  const matchedTerms: string[] = [];
  for (const qt of qTerms) {
    const freq = dFreq.get(qt) || 0;
    if (freq > 0) {
      const isTrigram = qt.startsWith('#');
      const isSynonym = qt.startsWith('@');
      if (!isTrigram && !isSynonym) {
        matchedFullWords += 1;
        if (!matchedTerms.includes(qt)) matchedTerms.push(qt);
      }
      const weight = isTrigram ? 0.35 : isSynonym ? 0.65 : 1.4;
      weightedOverlap += weight * (1 + Math.log1p(Math.min(freq, 4)));
    }
  }

  // Bigram phrase boost for multi-word Arabic queries
  const qWords = queryNorm.split(' ').filter((w) => w.length >= 2 && !ARABIC_STOPWORDS.has(w));
  for (let i = 0; i < qWords.length - 1; i += 1) {
    const bigram = `${qWords[i]} ${qWords[i + 1]}`;
    if (docNorm.includes(bigram)) {
      score += 1.4;
    }
  }

  const matchedKeywords: string[] = [];
  for (const kw of extraKeywords) {
    const kwNorm = normalizeArabicText(kw);
    if (kwNorm && kwNorm.length >= 2 && queryNorm.includes(kwNorm)) {
      score += 2.2;
      matchedKeywords.push(kw);
    }
  }

  const coverageRatio = matchedFullWords / Math.max(1, qTerms.size * 0.45);
  const finalScore = Number((score + weightedOverlap + coverageRatio * 1.5).toFixed(4));
  // Smooth calibrated confidence derived directly from score (0..99)
  const confidencePercent =
    finalScore <= 0.4
      ? 0
      : Math.min(99, Math.max(15, Math.round((1 - Math.exp(-finalScore / 5.2)) * 100)));

  return {
    score: finalScore,
    exactPhrase,
    matchedTerms: matchedTerms.slice(0, 10),
    matchedKeywords: Array.from(new Set(matchedKeywords)).slice(0, 8),
    confidencePercent,
  };
}

export function scoreTextRelevance(
  query: string,
  candidateDoc: string,
  extraKeywords: string[] = []
): number {
  return explainTextRelevance(query, candidateDoc, extraKeywords).score;
}

export interface CurrencyRateHints {
  SAR?: number;
  USD?: number;
  AED?: number;
}

export function extractBudgetAmountYer(
  text: string,
  rates: CurrencyRateHints = {}
): number | undefined {
  const norm = normalizeArabicDigits(text).toLowerCase();
  const sarRate = rates.SAR && rates.SAR > 0 ? rates.SAR : 142;
  const usdRate = rates.USD && rates.USD > 0 ? rates.USD : 535;
  const aedRate = rates.AED && rates.AED > 0 ? rates.AED : 145;

  const usdMatch =
    /(\d{1,6}(?:[.,]\d+)?)\s*(?:دولار(?:\s*أمريكي|\s*امريكي)?|usd|\$)/i.exec(
      norm
    );
  if (usdMatch) {
    const usdVal = Number(usdMatch[1].replace(',', '.'));
    if (Number.isFinite(usdVal) && usdVal >= 1 && usdVal <= 1_000_000) {
      return Math.round(usdVal * usdRate);
    }
  }

  const sarMatch =
    /(\d{1,7}(?:[.,]\d+)?)\s*(?:ريال\s*سعودي|سعودي|ر\.س|sar)/i.exec(norm);
  if (sarMatch) {
    const sarVal = Number(sarMatch[1].replace(',', '.'));
    if (Number.isFinite(sarVal) && sarVal >= 1 && sarVal <= 3_000_000) {
      return Math.round(sarVal * sarRate);
    }
  }

  const aedMatch =
    /(\d{1,7}(?:[.,]\d+)?)\s*(?:درهم(?:\s*إماراتي|\s*اماراتي)?|د\.إ|aed)/i.exec(
      norm
    );
  if (aedMatch) {
    const aedVal = Number(aedMatch[1].replace(',', '.'));
    if (Number.isFinite(aedVal) && aedVal >= 1 && aedVal <= 3_000_000) {
      return Math.round(aedVal * aedRate);
    }
  }

  const thousandMatch =
    /(\d{1,5}(?:[.,]\d+)?)\s*(?:الف|ألف|الاف|آلاف|k)\b/i.exec(norm);
  if (thousandMatch) {
    const val = Math.round(Number(thousandMatch[1].replace(',', '.')) * 1000);
    if (Number.isFinite(val) && val >= 100 && val <= 500_000_000) return val;
  }

  const currencyMatch =
    /(?:بميزانيه|ميزانيه|بحدود|اقل من|تحت|بسعر|حوالي|تقريبا)?\s*(\d{3,9})\s*(?:ريال|ر\.ي|yer)?/i.exec(
      norm
    );
  if (currencyMatch) {
    const val = Number(currencyMatch[1]);
    if (Number.isFinite(val) && val >= 200 && val <= 500_000_000) return val;
  }
  return undefined;
}

export function evaluateSafeArithmetic(text: string): {
  matched: boolean;
  expression?: string;
  result?: number;
} {
  const norm = normalizeArabicDigits(text)
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/٪/g, '%');

  // Arabic percentage, discount, commission & markup expressions
  // e.g. "خصم 15% من 20000", "زيادة 10% على 50000", "كم 5% من 30000"
  const pctMatch =
    /(خصم|تخفيض|زيادة|زياده|اضافه|إضافة|عمولة|عموله|نسبة|نسبه|ضريبة|ضريبه)?\s*(\d+(?:\.\d+)?)\s*%\s*(?:من|على|علي)\s*(\d+(?:\.\d+)?)/i.exec(
      norm
    );
  if (pctMatch) {
    const keyword = (pctMatch[1] || '').trim();
    const pct = Number(pctMatch[2]);
    const base = Number(pctMatch[3]);
    if (Number.isFinite(pct) && Number.isFinite(base) && pct >= 0 && pct <= 1000 && base >= 0) {
      const part = (base * pct) / 100;
      if (/خصم|تخفيض/.test(keyword)) {
        return {
          matched: true,
          expression: `${base} - ${pct}% (${Number(part.toFixed(2))})`,
          result: Number((base - part).toFixed(2)),
        };
      }
      if (/زيادة|زياده|اضافه|إضافة|ضريبة|ضريبه/.test(keyword)) {
        return {
          matched: true,
          expression: `${base} + ${pct}% (${Number(part.toFixed(2))})`,
          result: Number((base + part).toFixed(2)),
        };
      }
      return {
        matched: true,
        expression: `${pct}% × ${base}`,
        result: Number(part.toFixed(2)),
      };
    }
  }

  // Extract binary/ternary/chained arithmetic expression with real precedence (* / before + -)
  const match =
    /(?:^|[^\d.])(\d+(?:\.\d+)?(?:\s*[+\-*/]\s*\d+(?:\.\d+)?){1,5})(?:[^\d.]|$)/.exec(
      norm
    );
  if (!match) return { matched: false };

  const exprRaw = match[1].trim();
  const tokens = exprRaw.match(/\d+(?:\.\d+)?|[+\-*/]/g);
  if (!tokens || tokens.length < 3 || tokens.length % 2 === 0) {
    return { matched: false };
  }

  // First pass: resolve * and /
  const pass1: Array<number | string> = [Number(tokens[0])];
  if (!Number.isFinite(pass1[0] as number)) return { matched: false };
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const rhs = Number(tokens[i + 1]);
    if (!Number.isFinite(rhs)) return { matched: false };
    if (op === '*' || op === '/') {
      const lhs = pass1.pop() as number;
      if (op === '/' && rhs === 0) return { matched: false };
      const val = op === '*' ? lhs * rhs : lhs / rhs;
      if (!Number.isFinite(val)) return { matched: false };
      pass1.push(val);
    } else {
      pass1.push(op, rhs);
    }
  }

  // Second pass: resolve + and -
  let acc = pass1[0] as number;
  for (let i = 1; i < pass1.length; i += 2) {
    const op = pass1[i];
    const rhs = pass1[i + 1] as number;
    acc = op === '+' ? acc + rhs : acc - rhs;
    if (!Number.isFinite(acc)) return { matched: false };
  }

  return {
    matched: true,
    expression: exprRaw.replace(/\s+/g, ' '),
    result: Number(acc.toFixed(2)),
  };
}

export function sanitizeSovereignTrainingInput(
  raw: SovereignTrainingInput
): {
  valid: boolean;
  entry?: Omit<SovereignTrainingEntry, 'id' | 'createdAt'>;
  error?: string;
} {
  const domain: AiInterfaceDomain | 'all' =
    raw.domain && VALID_DOMAINS.has(raw.domain) ? raw.domain : 'all';

  const questionOrPrompt =
    typeof raw.questionOrPrompt === 'string'
      ? raw.questionOrPrompt.trim().slice(0, 600)
      : '';
  const answerTemplate =
    typeof raw.answerTemplate === 'string'
      ? raw.answerTemplate.trim().slice(0, 3000)
      : '';

  if (questionOrPrompt.length < 3) {
    return {
      valid: false,
      error: 'أدخل صيغة السؤال أو نية المستخدم (3 أحرف على الأقل).',
    };
  }
  if (answerTemplate.length < 5) {
    return {
      valid: false,
      error: 'أدخل نص الإجابة المعتمد لتدريب النموذج المستقل (5 أحرف على الأقل).',
    };
  }

  let keywords: string[] = [];
  if (Array.isArray(raw.triggerKeywords)) {
    keywords = raw.triggerKeywords
      .map((k) => String(k || '').trim())
      .filter(Boolean);
  } else if (typeof raw.triggerKeywords === 'string') {
    keywords = raw.triggerKeywords
      .split(/[,،\n]+/)
      .map((k) => k.trim())
      .filter(Boolean);
  }
  keywords = Array.from(new Set(keywords.map((k) => k.slice(0, 60)))).slice(0, 20);

  const priority =
    typeof raw.priority === 'number' && Number.isFinite(raw.priority)
      ? Math.max(1, Math.min(100, Math.round(raw.priority)))
      : 10;

  return {
    valid: true,
    entry: {
      domain,
      triggerKeywords: keywords,
      questionOrPrompt,
      answerTemplate,
      suggestedTitle:
        typeof raw.suggestedTitle === 'string' && raw.suggestedTitle.trim()
          ? raw.suggestedTitle.trim().slice(0, 140)
          : undefined,
      promoHint:
        typeof raw.promoHint === 'string' && raw.promoHint.trim()
          ? raw.promoHint.trim().slice(0, 300)
          : undefined,
      active: typeof raw.active === 'boolean' ? raw.active : true,
      priority,
    },
  };
}

export function mergeTrainedRulesBatch(params: {
  existing: SovereignTrainingEntry[];
  incoming: Array<SovereignTrainingInput & { id?: string }>;
  idPrefix?: string;
  overwriteMatchedQuestions?: boolean;
  now?: string;
}): {
  entries: SovereignTrainingEntry[];
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
} {
  const timestamp = params.now || new Date().toISOString();
  const prefix = params.idPrefix || 'sov-gem';
  const result = [...(Array.isArray(params.existing) ? params.existing : [])];
  const byId = new Map<string, number>();
  const byQuestionNorm = new Map<string, number>();

  result.forEach((entry, idx) => {
    byId.set(entry.id, idx);
    byQuestionNorm.set(normalizeArabicText(entry.questionOrPrompt), idx);
  });

  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < (params.incoming || []).length; i += 1) {
    const raw = params.incoming[i];
    const checked = sanitizeSovereignTrainingInput(raw);
    if (!checked.valid || !checked.entry) {
      skippedCount += 1;
      continue;
    }

    const qNorm = normalizeArabicText(checked.entry.questionOrPrompt);
    const cleanId =
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
        : `${prefix}-${Date.now().toString(36)}-${i + 1}`;

    const existingIdIdx = byId.get(cleanId);
    if (existingIdIdx !== undefined) {
      if (params.overwriteMatchedQuestions) {
        result[existingIdIdx] = {
          ...result[existingIdIdx],
          ...checked.entry,
          updatedAt: timestamp,
        };
        updatedCount += 1;
      } else {
        skippedCount += 1;
      }
      continue;
    }

    const existingQIdx = byQuestionNorm.get(qNorm);
    if (existingQIdx !== undefined) {
      if (params.overwriteMatchedQuestions && !result[existingQIdx].id.startsWith('sov-pack-')) {
        result[existingQIdx] = {
          ...result[existingQIdx],
          ...checked.entry,
          updatedAt: timestamp,
        };
        updatedCount += 1;
      } else {
        skippedCount += 1;
      }
      continue;
    }

    const created: SovereignTrainingEntry = {
      id: cleanId,
      ...checked.entry,
      createdAt: timestamp,
    };
    result.unshift(created);
    // Rebuild map indices because unshift shifted indices
    byId.clear();
    byQuestionNorm.clear();
    result.forEach((entry, idx) => {
      byId.set(entry.id, idx);
      byQuestionNorm.set(normalizeArabicText(entry.questionOrPrompt), idx);
    });
    addedCount += 1;
  }

  return {
    entries: result,
    addedCount,
    updatedCount,
    skippedCount,
  };
}

// ---------------------------------------------------------------------------
// Pure TypeScript Arabic Presentation Forms-B Reshaper + Visual Order Helper
// Used by the local ImageMagick poster rasterizer so Arabic letters connect
// properly even without libraqm/harfbuzz compiled into ImageMagick.
// Forms tuple: [isolated, final, initial, medial]
// ---------------------------------------------------------------------------
type GlyphForms = [string, string, string | null, string | null];

const ARABIC_FORMS_MAP: Record<string, GlyphForms> = {
  '\u0621': ['\uFE80', '\uFE80', null, null], // ء
  '\u0622': ['\uFE81', '\uFE82', null, null], // آ
  '\u0623': ['\uFE83', '\uFE84', null, null], // أ
  '\u0624': ['\uFE85', '\uFE86', null, null], // ؤ
  '\u0625': ['\uFE87', '\uFE88', null, null], // إ
  '\u0626': ['\uFE89', '\uFE8A', '\uFE8B', '\uFE8C'], // ئ
  '\u0627': ['\uFE8D', '\uFE8E', null, null], // ا
  '\u0628': ['\uFE8F', '\uFE90', '\uFE91', '\uFE92'], // ب
  '\u0629': ['\uFE93', '\uFE94', null, null], // ة
  '\u062A': ['\uFE95', '\uFE96', '\uFE97', '\uFE98'], // ت
  '\u062B': ['\uFE99', '\uFE9A', '\uFE9B', '\uFE9C'], // ث
  '\u062C': ['\uFE9D', '\uFE9E', '\uFE9F', '\uFEA0'], // ج
  '\u062D': ['\uFEA1', '\uFEA2', '\uFEA3', '\uFEA4'], // ح
  '\u062E': ['\uFEA5', '\uFEA6', '\uFEA7', '\uFEA8'], // خ
  '\u062F': ['\uFEA9', '\uFEAA', null, null], // د
  '\u0630': ['\uFEAB', '\uFEAC', null, null], // ذ
  '\u0631': ['\uFEAD', '\uFEAE', null, null], // ر
  '\u0632': ['\uFEAF', '\uFEB0', null, null], // ز
  '\u0633': ['\uFEB1', '\uFEB2', '\uFEB3', '\uFEB4'], // س
  '\u0634': ['\uFEB5', '\uFEB6', '\uFEB7', '\uFEB8'], // ش
  '\u0635': ['\uFEB9', '\uFEBA', '\uFEBB', '\uFEBC'], // ص
  '\u0636': ['\uFEBD', '\uFEBE', '\uFEBF', '\uFEC0'], // ض
  '\u0637': ['\uFEC1', '\uFEC2', '\uFEC3', '\uFEC4'], // ط
  '\u0638': ['\uFEC5', '\uFEC6', '\uFEC7', '\uFEC8'], // ظ
  '\u0639': ['\uFEC9', '\uFECA', '\uFECB', '\uFECC'], // ع
  '\u063A': ['\uFECD', '\uFECE', '\uFECF', '\uFED0'], // غ
  '\u0641': ['\uFED1', '\uFED2', '\uFED3', '\uFED4'], // ف
  '\u0642': ['\uFED5', '\uFED6', '\uFED7', '\uFED8'], // ق
  '\u0643': ['\uFED9', '\uFEDA', '\uFEDB', '\uFEDC'], // ك
  '\u0644': ['\uFEDD', '\uFEDE', '\uFEDF', '\uFEE0'], // ل
  '\u0645': ['\uFEE1', '\uFEE2', '\uFEE3', '\uFEE4'], // م
  '\u0646': ['\uFEE5', '\uFEE6', '\uFEE7', '\uFEE8'], // ن
  '\u0647': ['\uFEE9', '\uFEEA', '\uFEEB', '\uFEEC'], // ه
  '\u0648': ['\uFEED', '\uFEEE', null, null], // و
  '\u0649': ['\uFEEF', '\uFEF0', null, null], // ى
  '\u064A': ['\uFEF1', '\uFEF2', '\uFEF3', '\uFEF4'], // ي
};

const LAM_ALEF_LIGATURES: Record<string, [string, string]> = {
  '\u0622': ['\uFEF5', '\uFEF6'], // لآ
  '\u0623': ['\uFEF7', '\uFEF8'], // لأ
  '\u0625': ['\uFEF9', '\uFEFA'], // لإ
  '\u0627': ['\uFEFB', '\uFEFC'], // لا
};

function isArabicLetter(ch: string): boolean {
  return Boolean(ARABIC_FORMS_MAP[ch]);
}

function connectsLeft(ch: string): boolean {
  const entry = ARABIC_FORMS_MAP[ch];
  return Boolean(entry && entry[2] !== null);
}

function shapeArabicWord(word: string): string {
  const clean = word.replace(ARABIC_DIACRITICS_REGEX, '');
  const chars = Array.from(clean);
  const out: string[] = [];

  for (let i = 0; i < chars.length; i += 1) {
    const cur = chars[i];
    if (!isArabicLetter(cur)) {
      out.push(cur);
      continue;
    }

    const prev = i > 0 ? chars[i - 1] : '';
    const next = i + 1 < chars.length ? chars[i + 1] : '';
    const prevConnects = isArabicLetter(prev) && connectsLeft(prev);

    if (cur === '\u0644' && LAM_ALEF_LIGATURES[next]) {
      const [isoLig, finLig] = LAM_ALEF_LIGATURES[next];
      out.push(prevConnects ? finLig : isoLig);
      i += 1;
      continue;
    }

    const forms = ARABIC_FORMS_MAP[cur];
    const nextIsArabic = isArabicLetter(next);
    const canJoinLeft = forms[2] !== null && nextIsArabic;

    if (prevConnects && canJoinLeft && forms[3]) {
      out.push(forms[3]);
    } else if (prevConnects && !canJoinLeft) {
      out.push(forms[1]);
    } else if (!prevConnects && canJoinLeft && forms[2]) {
      out.push(forms[2]);
    } else {
      out.push(forms[0]);
    }
  }

  return out.reverse().join('');
}

export function shapeArabicTextForRaster(rawLine: string): string {
  const safe = String(rawLine || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  if (!safe) return '';

  // Split into Arabic vs LTR/numeric runs and reverse run order for LTR raster draw
  const tokens = safe.split(/\s+/).filter(Boolean);
  const visualRuns: string[] = [];

  for (const tok of tokens) {
    const hasArabic = /[\u0600-\u06FF]/.test(tok);
    if (hasArabic) {
      visualRuns.push(shapeArabicWord(tok));
    } else {
      visualRuns.push(tok);
    }
  }

  return visualRuns.reverse().join(' ');
}

export interface SovereignBenchmarkCase {
  id: string;
  labelAr: string;
  domain: AiInterfaceDomain;
  prompt: string;
  matchAllDomains?: boolean;
  expectedKeywords: string[];
  expectRuleMatch?: boolean;
  expectArithmetic?: string;
}

export const SOVEREIGN_BENCHMARK_CASES: SovereignBenchmarkCase[] = [
  {
    id: 'bench-escrow-24h',
    labelAr: 'ضمان فحص الصندوق 24 ساعة',
    domain: 'storefront',
    prompt: 'كيف تحميني سياسة فحص الصندوق 24 ساعة؟',
    matchAllDomains: true,
    expectedKeywords: ['24', 'الضمان', 'فحص'],
    expectRuleMatch: true,
  },
  {
    id: 'bench-healthcare',
    labelAr: 'دليل المستشفيات والعيادات',
    domain: 'storefront',
    prompt: 'كيف أحجز موعداً في مستشفى أو عيادة قريبة؟',
    matchAllDomains: true,
    expectedKeywords: ['مستشف', 'عياد', 'موعد'],
    expectRuleMatch: false,
  },
  {
    id: 'bench-jobs-board',
    labelAr: 'بوابة الوظائف الشاغرة',
    domain: 'storefront',
    prompt: 'كيف أنشر وظيفة شاغرة في كنز اليمن وما هي الرسوم وتاريخ الانتهاء؟',
    matchAllDomains: true,
    expectedKeywords: ['وظيف', 'رسوم', 'انتهاء'],
    expectRuleMatch: true,
  },
  {
    id: 'bench-nearby-maps',
    labelAr: 'الخريطة والبحث عن القريبين',
    domain: 'storefront',
    prompt: 'كيف أبحث عن المتاجر والمستشفيات والمهنيين القريبين مني على الخريطة؟',
    matchAllDomains: true,
    expectedKeywords: ['خريط', 'قريب', 'موقع'],
    expectRuleMatch: true,
  },
  {
    id: 'bench-currency-convert',
    labelAr: 'تحويل العملات الحي',
    domain: 'storefront',
    prompt: 'كم يعادل 100 دولار بالريال اليمني؟',
    matchAllDomains: true,
    expectedKeywords: ['دولار', 'يمني'],
    expectRuleMatch: false,
  },
  {
    id: 'bench-math-calc',
    labelAr: 'الحساب الدقيق للهامش',
    domain: 'business_erp',
    prompt: 'احسب 12500 + 3500',
    matchAllDomains: true,
    expectedKeywords: ['16,000'],
    expectArithmetic: '16,000',
  },
  {
    id: 'bench-erp-barcode',
    labelAr: 'فواتير الباركود في كنز أعمال',
    domain: 'business_erp',
    prompt: 'كيف أستخدم ماسح الباركود في الفواتير المتعددة؟',
    matchAllDomains: false,
    expectedKeywords: ['باركود', 'فواتير'],
    expectRuleMatch: true,
  },
  {
    id: 'bench-merchant-b2b',
    labelAr: 'سوق الجملة B2B',
    domain: 'merchant_catalog',
    prompt: 'كيف يعمل سوق الجملة بين التجار B2B؟',
    matchAllDomains: false,
    expectedKeywords: ['جملة', 'B2B'],
    expectRuleMatch: true,
  },
  {
    id: 'bench-craft-warranty',
    labelAr: 'ضمان الصيانة 14 يوماً',
    domain: 'craftsman_services',
    prompt: 'ما هي سياسة ضمان الصيانة للحرفيين لمدة 14 يوماً؟',
    matchAllDomains: false,
    expectedKeywords: ['14', 'ضمان', 'صيان'],
    expectRuleMatch: true,
  },
  {
    id: 'bench-kanz-live-v2',
    labelAr: 'قدرات مساعد كنز لايف',
    domain: 'admin_ops',
    prompt: 'ما هي أدوات وقدرات مساعد كنز لايف الصوتي المباشر؟',
    matchAllDomains: true,
    expectedKeywords: ['لايف', 'صوت'],
    expectRuleMatch: true,
  },
  {
    id: 'bench-media-poster',
    labelAr: 'توليد بوستر وفيديو محلي',
    domain: 'media_studio',
    prompt: 'كيف أولد بوستر إعلاني PNG محلياً؟',
    matchAllDomains: false,
    expectedKeywords: ['بوستر', 'PNG', 'محلي'],
    expectRuleMatch: true,
  },
  {
    id: 'bench-wallets',
    labelAr: 'المحافظ اليمنية الرسمية',
    domain: 'storefront',
    prompt: 'ما هي المحافظ الإلكترونية المعتمدة مثل جيب وجوالي؟',
    matchAllDomains: true,
    expectedKeywords: ['جيب', 'جوالي'],
    expectRuleMatch: false,
  },
];

export interface SovereignBenchmarkCaseResult {
  id: string;
  labelAr: string;
  domain: AiInterfaceDomain;
  prompt: string;
  passed: boolean;
  confidencePercent: number;
  latencyMs: number;
  matchedRuleId?: string;
  matchedKeywordsFound: string[];
  missingKeywords: string[];
  replyPreview: string;
}

export interface SovereignEvaluationSummary {
  executedAt: string;
  totalCases: number;
  passedCases: number;
  passRatePercent: number;
  avgLatencyMs: number;
  avgConfidencePercent: number;
  results: SovereignBenchmarkCaseResult[];
}

export function computeEvaluationSummary(
  results: SovereignBenchmarkCaseResult[],
  executedAt = new Date().toISOString()
): SovereignEvaluationSummary {
  const totalCases = results.length;
  const passedCases = results.filter((r) => r.passed).length;
  const passRatePercent =
    totalCases > 0 ? Math.round((passedCases / totalCases) * 100) : 0;
  const avgLatencyMs =
    totalCases > 0
      ? Number(
          (
            results.reduce((sum, r) => sum + Math.max(0, r.latencyMs), 0) /
            totalCases
          ).toFixed(1)
        )
      : 0;
  const avgConfidencePercent =
    totalCases > 0
      ? Math.round(
          results.reduce((sum, r) => sum + Math.max(0, r.confidencePercent), 0) /
            totalCases
        )
      : 0;

  return {
    executedAt,
    totalCases,
    passedCases,
    passRatePercent,
    avgLatencyMs,
    avgConfidencePercent,
    results,
  };
}

export function validateImportedTrainingEntries(rawPayload: unknown): {
  valid: boolean;
  entries: Array<SovereignTrainingInput & { id?: string }>;
  rejectedCount: number;
  error?: string;
} {
  const rawList = Array.isArray(rawPayload)
    ? rawPayload
    : rawPayload &&
        typeof rawPayload === 'object' &&
        Array.isArray((rawPayload as { entries?: unknown[] }).entries)
      ? (rawPayload as { entries: unknown[] }).entries
      : null;

  if (!rawList) {
    return {
      valid: false,
      entries: [],
      rejectedCount: 0,
      error: 'ملف الاستيراد يجب أن يكون مصفوفة قواعد أو كائناً يحتوي على الحقل entries.',
    };
  }
  if (rawList.length === 0) {
    return {
      valid: false,
      entries: [],
      rejectedCount: 0,
      error: 'ملف الاستيراد فارغ ولا يحتوي على أي قواعد تدريبية.',
    };
  }

  const capped = rawList.slice(0, 250);
  const accepted: Array<SovereignTrainingInput & { id?: string }> = [];
  let rejectedCount = 0;

  for (const item of capped) {
    if (!item || typeof item !== 'object') {
      rejectedCount += 1;
      continue;
    }
    const obj = item as Record<string, unknown>;
    const check = sanitizeSovereignTrainingInput({
      domain: obj.domain as AiInterfaceDomain | 'all' | undefined,
      questionOrPrompt:
        typeof obj.questionOrPrompt === 'string' ? obj.questionOrPrompt : undefined,
      answerTemplate:
        typeof obj.answerTemplate === 'string' ? obj.answerTemplate : undefined,
      triggerKeywords: obj.triggerKeywords as string[] | string | undefined,
      suggestedTitle:
        typeof obj.suggestedTitle === 'string' ? obj.suggestedTitle : undefined,
      promoHint: typeof obj.promoHint === 'string' ? obj.promoHint : undefined,
      active: typeof obj.active === 'boolean' ? obj.active : true,
      priority: typeof obj.priority === 'number' ? obj.priority : 80,
    });
    if (!check.valid || !check.entry) {
      rejectedCount += 1;
      continue;
    }
    accepted.push({
      id: typeof obj.id === 'string' ? obj.id : undefined,
      ...check.entry,
    });
  }

  if (accepted.length === 0) {
    return {
      valid: false,
      entries: [],
      rejectedCount,
      error: 'لم يتم قبول أي قاعدة من الملف لعدم استيفاء الحقول المطلوبة.',
    };
  }

  return {
    valid: true,
    entries: accepted,
    rejectedCount,
  };
}
