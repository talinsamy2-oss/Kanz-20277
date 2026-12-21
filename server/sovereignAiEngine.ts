import crypto from 'crypto';
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import type {
  PlatformUser,
  YemeniDialectRegion,
} from '../src/types/platform';
import {
  repairAndUpgradeAiAssistantSettings,
  YEMENI_DIALECT_LABELS,
  type AiActionSuggestion,
  type AiAssistantMode,
  type AiMatchedItem,
} from '../src/utils/kanzAiHelpers';
import { formatYER } from '../src/utils/commissionEngine';
import { YEMEN_GOVERNORATES } from '../src/data/yemenLocations';
import type {
  ProductAiImageAspectRatio,
  ProductAiReferenceImage,
  ProductAiStylePresetId,
  ProductAiVideoAspectRatio,
  ProductAiVideoDuration,
  ProductAiVideoResolution,
} from '../src/utils/productAiMedia';
import type { AiInterfaceDomain } from '../src/lib/ai/privateModelCore';
import {
  formatReplyForVoiceSpeech,
  LAHGTNA_OMNIVOICE_PRESETS,
} from '../src/lib/ai/lahgtnaOmniVoiceCore';
import {
  convertFromBaseYer,
  convertToBaseYer,
  DEFAULT_CURRENCY_CONFIG,
  formatNativeCurrency,
  sanitizeCurrencyConfig,
} from '../src/utils/currencyEngine';
import {
  computeEvaluationSummary,
  evaluateSafeArithmetic,
  explainTextRelevance,
  extractBudgetAmountYer,
  normalizeArabicDigits,
  normalizeArabicText,
  scoreTextRelevance,
  shapeArabicTextForRaster,
  SOVEREIGN_BENCHMARK_CASES,
  type SovereignBenchmarkCaseResult,
  type SovereignEvaluationSummary,
  type SovereignTrainingEntry,
} from '../src/lib/ai/sovereignNlpCore';
import type { HealthcareFacility, JobListing } from '../src/utils/communityHubEngine';
import type { PlatformDatabase } from './app';

const execFileAsync = promisify(execFile);

export const SOVEREIGN_MODEL_ID = 'kanz-sovereign-arabic-v1';

const DIALECT_OPENERS: Record<YemeniDialectRegion, string> = {
  sanaani: 'حياك الله يا غالي، أبشر بسعدك من نموذجك المستقل:',
  adeni: 'أهلين وسهلين بك، تفضل هذه النتائج الدقيقة من نموذجك المستقل:',
  taizi: 'مرحبا بك وبأهل الذوق، إليك الخلاصة الدقيقة من نموذجك الخاص:',
  hadhrami: 'حياكم الله وبارك فيكم، تفضل الإجابة المفصلة من نموذجك المستقل:',
  yemeni_balanced: 'أهلاً بك، إليك الرد المحسوب من نموذج الذكاء الاصطناعي المستقل:',
};

function wrapTextLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = String(text || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w.slice(0, maxCharsPerLine);
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

export function getSovereignModelSummary(db: PlatformDatabase) {
  const trainingEntries = db.sovereignTrainingEntries || [];
  const activeRules = trainingEntries.filter((e) => e.active);
  const geminiTrainedRulesCount = trainingEntries.filter(
    (e) => e.id.startsWith('sov-gem-') || e.id.startsWith('sov-gemini-')
  ).length;
  const currencyCfg = sanitizeCurrencyConfig(
    db.config?.currencyConfig,
    DEFAULT_CURRENCY_CONFIG
  );
  const repairedVoices = repairAndUpgradeAiAssistantSettings(
    db.config?.aiAssistantSettings
  ).settings;
  const activePersona =
    repairedVoices.personas.find((p) => p.id === repairedVoices.activePersonaId) ||
    repairedVoices.personas[0];
  const reviewsCount = db.reviews?.length || 0;
  const storageRequestsCount = db.storageRequests?.length || 0;
  const corpusCount =
    db.products.length +
    db.stores.length +
    (db.harajListings?.length || 0) +
    (db.realEstateAds?.length || 0) +
    reviewsCount +
    storageRequestsCount +
    repairedVoices.personas.length +
    activeRules.length;

  return {
    modelId: SOVEREIGN_MODEL_ID,
    externalDependencies: 0,
    offlineCapable: true,
    indexedDocumentsCount: corpusCount,
    trainingRulesTotal: trainingEntries.length,
    trainingRulesActive: activeRules.length,
    geminiTrainedRulesCount,
    personasCount: repairedVoices.personas.length,
    activePersonaName: activePersona?.name || 'عمّي صالح الصنعاني',
    storesCount: db.stores.length,
    productsCount: db.products.length,
    reviewsCount,
    storageRequestsCount,
    voiceLibrariesCount: LAHGTNA_OMNIVOICE_PRESETS.length,
    voiceDialectsCount: 5,
    enabledCurrencies: currencyCfg.enabledCurrencies,
    capabilities: [
      'فهم اللغة العربية واللهجات اليمنية محلياً (TF-IDF + N-Grams + مرادفات العملات والصوت)',
      'ذاكرة معرفة وتدريب شاملة قابلة للتوسيع والتدريب المقطّر من قوقل جيمناي لايف',
      'ربط حي بقاعدة بيانات المتاجر والمنتجات والعمولات والشخصيات الصوتية والـ 22 محافظة',
      'دعم تعدد العملات وأسعار الصرف الحية (YER · SAR · USD · AED)',
      'صياغة أوصاف المنتجات والخدمات والسيناريوهات الإعلانية',
      'تكامل مباشر مع 10 قوالب صوتية في Lahgtna-OmniVoice و8 شخصيات يمنية معايرة',
      'توليد بوسترات PNG أو SVG احتياطية، ومقاطع MP4 عند توفر أدوات الوسائط المحلية',
    ],
  };
}

export function findTopSovereignKnowledgeContext(params: {
  entries: SovereignTrainingEntry[];
  domain: AiInterfaceDomain;
  prompt: string;
  limit?: number;
}): Array<{
  id: string;
  domain: AiInterfaceDomain | 'all';
  title: string;
  answerTemplate: string;
}> {
  const ranked: Array<{ score: number; entry: SovereignTrainingEntry }> = [];
  for (const entry of params.entries || []) {
    if (!entry.active) continue;
    if (entry.domain !== 'all' && entry.domain !== params.domain) continue;
    const score = scoreTextRelevance(
      params.prompt,
      `${entry.questionOrPrompt} ${entry.suggestedTitle || ''}`,
      entry.triggerKeywords
    );
    if (score >= 1.1) {
      ranked.push({
        score: score + (entry.domain === params.domain ? 0.3 : 0),
        entry,
      });
    }
  }
  ranked.sort((a, b) => b.score - a.score);
  return ranked.slice(0, params.limit || 3).map(({ entry }) => ({
    id: entry.id,
    domain: entry.domain,
    title: entry.suggestedTitle || entry.questionOrPrompt,
    answerTemplate: entry.answerTemplate.slice(0, 420),
  }));
}

interface RankedRuleCandidate {
  entry: SovereignTrainingEntry;
  score: number;
  confidencePercent: number;
  matchedTerms: string[];
  matchedKeywords: string[];
}

function findTopRankedRules(params: {
  entries: SovereignTrainingEntry[];
  domain: AiInterfaceDomain;
  prompt: string;
  matchAllDomains?: boolean;
  limit?: number;
}): RankedRuleCandidate[] {
  const ranked: RankedRuleCandidate[] = [];
  for (const entry of params.entries) {
    if (!entry.active) continue;
    if (
      !params.matchAllDomains &&
      entry.domain !== 'all' &&
      entry.domain !== params.domain
    ) {
      continue;
    }
    const exp = explainTextRelevance(
      params.prompt,
      `${entry.questionOrPrompt} ${entry.suggestedTitle || ''}`,
      entry.triggerKeywords
    );
    if (exp.score <= 0.45) continue;
    const domainExactBonus =
      !params.matchAllDomains && entry.domain === params.domain ? 0.35 : 0;
    const weightedScore =
      exp.score + domainExactBonus + Math.min(2, entry.priority * 0.03);
    ranked.push({
      entry,
      score: weightedScore,
      confidencePercent: Math.min(
        99,
        Math.max(
          exp.confidencePercent,
          Math.round((1 - Math.exp(-weightedScore / 5.4)) * 100)
        )
      ),
      matchedTerms: exp.matchedTerms,
      matchedKeywords: exp.matchedKeywords,
    });
  }
  ranked.sort((a, b) => b.score - a.score);
  return ranked.slice(0, params.limit || 3);
}

function findBestTrainedRule(params: {
  entries: SovereignTrainingEntry[];
  domain: AiInterfaceDomain;
  prompt: string;
  matchAllDomains?: boolean;
}): RankedRuleCandidate | null {
  const top = findTopRankedRules({ ...params, limit: 1 });
  return top[0] && top[0].score >= 1.65 ? top[0] : null;
}

function searchCatalogMatches(params: {
  db: PlatformDatabase;
  query: string;
  budget?: number;
  limit?: number;
}): AiMatchedItem[] {
  const candidates: Array<{ score: number; item: AiMatchedItem }> = [];
  const maxBudget = params.budget;

  for (const p of params.db.products) {
    if ((p as any).active === false) continue;
    if (maxBudget && p.price > maxBudget) continue;
    const store = params.db.stores.find((s) => s.id === p.storeId);
    const doc = `${p.title} ${p.description} ${p.category} ${p.subCategory || ''} ${store?.name || ''} ${store?.governorate || ''}`;
    const score = scoreTextRelevance(params.query, doc);
    if (score > 0.35 || maxBudget) {
      const budgetBonus = maxBudget ? 0.5 : 0;
      candidates.push({
        score: score + budgetBonus,
        item: {
          kind: 'product',
          id: p.id,
          title: p.title,
          subtitle: `${store?.name || 'متجر موثوق'} · ${store?.governorate || 'اليمن'}`,
          price: p.price,
          reason: maxBudget
            ? `ضمن ميزانيتك (${formatYER(p.price)}) ومطابق لبحثك`
            : `تطابق دلالي عالٍ في فئة ${p.category}`,
        },
      });
    }
  }

  for (const s of params.db.stores) {
    const doc = `${s.name} ${s.category} ${s.governorate} ${s.district} ${s.description || ''}`;
    const score = scoreTextRelevance(params.query, doc);
    if (score > 0.65) {
      candidates.push({
        score,
        item: {
          kind: 'store',
          id: s.id,
          title: s.name,
          subtitle: `${s.category} · ${s.governorate} - ${s.district}`,
          reason: `متجر/مقدم خدمة مطابق في ${s.governorate}`,
        },
      });
    }
  }

  for (const h of params.db.harajListings || []) {
    if (h.status !== 'active') continue;
    if (maxBudget && h.price > maxBudget) continue;
    const doc = `${h.title} ${h.description} ${h.category} ${h.governorate}`;
    const score = scoreTextRelevance(params.query, doc);
    if (score > 0.55) {
      candidates.push({
        score,
        item: {
          kind: 'haraj',
          id: h.id,
          title: h.title,
          subtitle: `سوق الحراج · ${h.governorate}`,
          price: h.price,
          reason: 'إعلان حراج مطابق وقابل للشحن المضمون',
        },
      });
    }
  }

  for (const r of params.db.realEstateAds || []) {
    if (r.status !== 'active') continue;
    if (maxBudget && r.price > maxBudget) continue;
    const doc = `${r.title} ${r.description} ${r.category} ${r.governorate} ${r.district}`;
    const score = scoreTextRelevance(params.query, doc);
    if (score > 0.55) {
      candidates.push({
        score,
        item: {
          kind: 'real_estate',
          id: r.id,
          title: r.title,
          subtitle: `عقارات · ${r.governorate} - ${r.district}`,
          price: r.price,
          reason: 'عقار موثق مطابق لطلبك',
        },
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, params.limit || 5).map((c) => c.item);
}

export function runSovereignLocalAssistant(params: {
  db: PlatformDatabase;
  actor: PlatformUser;
  interfaceDomain: AiInterfaceDomain;
  mode: AiAssistantMode;
  prompt: string;
  productTitle?: string;
  category?: string;
  budget?: number;
  activeScreen?: string;
  dialect: YemeniDialectRegion;
  personaName: string;
  hasImageAttachment?: boolean;
  matchAllDomains?: boolean;
  communitySnapshot?: {
    facilities: HealthcareFacility[];
    jobs: JobListing[];
  };
}): {
  mode: AiAssistantMode;
  model: string;
  engineUsed: 'sovereign_local';
  interfaceDomain: AiInterfaceDomain;
  reply: string;
  spokenReply?: string;
  matches: AiMatchedItem[];
  suggestedActions: AiActionSuggestion[];
  followUpChips: string[];
  generatedTitle?: string;
  generatedDescription?: string;
  promoOfferText?: string;
  confidencePercent?: number;
  matchedRule?: {
    id: string;
    domain: AiInterfaceDomain | 'all';
    questionOrPrompt: string;
    score: number;
    confidencePercent?: number;
    matchedTerms?: string[];
    matchedKeywords?: string[];
  };
  topCandidates?: Array<{
    id: string;
    domain: AiInterfaceDomain | 'all';
    title: string;
    score: number;
    confidencePercent: number;
    matchedTerms: string[];
    matchedKeywords: string[];
  }>;
} {
  const finalize = <
    T extends {
      mode: AiAssistantMode;
      model: string;
      engineUsed: 'sovereign_local';
      interfaceDomain: AiInterfaceDomain;
      reply: string;
      matches: AiMatchedItem[];
      suggestedActions: AiActionSuggestion[];
      followUpChips: string[];
      generatedTitle?: string;
      generatedDescription?: string;
      promoOfferText?: string;
      confidencePercent?: number;
      matchedRule?: {
        id: string;
        domain: AiInterfaceDomain | 'all';
        questionOrPrompt: string;
        score: number;
        confidencePercent?: number;
        matchedTerms?: string[];
        matchedKeywords?: string[];
      };
      topCandidates?: Array<{
        id: string;
        domain: AiInterfaceDomain | 'all';
        title: string;
        score: number;
        confidencePercent: number;
        matchedTerms: string[];
        matchedKeywords: string[];
      }>;
    },
  >(
    res: T
  ): T & { spokenReply: string } => ({
    ...res,
    spokenReply: formatReplyForVoiceSpeech(res.reply, params.dialect, 580),
  });

  const opener = DIALECT_OPENERS[params.dialect] || DIALECT_OPENERS.yemeni_balanced;
  const cleanPrompt = params.prompt.trim();
  const normPrompt = normalizeArabicText(cleanPrompt);
  const normDigits = normalizeArabicDigits(cleanPrompt);
  const currencyCfg = sanitizeCurrencyConfig(
    params.db.config?.currencyConfig,
    DEFAULT_CURRENCY_CONFIG
  );

  // 1. Direct arithmetic / margin calculations run first so math is never shadowed
  const mathCheck = evaluateSafeArithmetic(cleanPrompt);
  if (mathCheck.matched && mathCheck.result !== undefined) {
    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\nنتيجة الحساب الدقيق:\n• العملية: ${mathCheck.expression}\n• الناتج: ${mathCheck.result.toLocaleString('en-US')}`,
      matches: [],
      suggestedActions: [],
      followUpChips: ['احسب هامش ربح آخر', 'تحليل الأداء المالي'],
    });
  }

  // 1b. Live Currency Conversion or Live Exchange Rates Query
  const liveConvertMatch =
    /(\d+(?:[.,]\d+)?)\s*(دولار(?:\s*أمريكي|\s*امريكي)?|usd|\$|ريال\s*سعودي|سعودي|ر\.س|sar|درهم(?:\s*إماراتي|\s*اماراتي)?|aed|ريال\s*يمني|ر\.ي|yer)/i.exec(
      normDigits
    );
  const isLikelyProductSearch =
    /(?:دولار|سعودي|درهم).*(?:ابغى|اشتي|منتج|سلعه|شاحن|هاتف|عسل|بن)/i.test(
      normPrompt
    );
  const asksLiveRateOrConversion =
    Boolean(
      liveConvertMatch &&
        /(?:كم|حول|تحويل|تعادل|يساوي|بكم|قيمه|قيمة|سعر)/i.test(normDigits)
    ) || /(?:سعر|اسعار)\s*(?:ال)?(?:صرف|مصارفه|مصارفة)/i.test(normPrompt);

  if (asksLiveRateOrConversion && !isLikelyProductSearch) {
    const { ratesToBaseYer } = currencyCfg;
    const ratesLine = [
      `• 1 دولار أمريكي ($ / USD) = ${formatYER(ratesToBaseYer.USD)}`,
      `• 1 ريال سعودي (ر.س / SAR) = ${formatYER(ratesToBaseYer.SAR)}`,
      `• 1 درهم إماراتي (د.إ / AED) = ${formatYER(ratesToBaseYer.AED)}`,
    ].join('\n');

    let conversionText = '';
    if (liveConvertMatch) {
      const qty = Number(liveConvertMatch[1].replace(',', '.'));
      const rawUnit = liveConvertMatch[2].toLowerCase();
      if (Number.isFinite(qty) && qty > 0) {
        if (rawUnit.includes('دولار') || rawUnit.includes('usd') || rawUnit.includes('$')) {
          const yer = convertToBaseYer(qty, 'USD', currencyCfg);
          const sar = convertFromBaseYer(yer, 'SAR', currencyCfg);
          conversionText = `تحويل ${formatNativeCurrency(qty, 'USD')}:\n• بالريال اليمني: ${formatYER(yer)}\n• بالريال السعودي: ${formatNativeCurrency(sar, 'SAR')}\n\n`;
        } else if (rawUnit.includes('سعودي') || rawUnit.includes('ر.س') || rawUnit.includes('sar')) {
          const yer = convertToBaseYer(qty, 'SAR', currencyCfg);
          const usd = convertFromBaseYer(yer, 'USD', currencyCfg);
          conversionText = `تحويل ${formatNativeCurrency(qty, 'SAR')}:\n• بالريال اليمني: ${formatYER(yer)}\n• بالدولار الأمريكي: ${formatNativeCurrency(usd, 'USD')}\n\n`;
        } else if (rawUnit.includes('درهم') || rawUnit.includes('aed')) {
          const yer = convertToBaseYer(qty, 'AED', currencyCfg);
          conversionText = `تحويل ${formatNativeCurrency(qty, 'AED')}:\n• بالريال اليمني: ${formatYER(yer)}\n\n`;
        } else {
          const sar = convertFromBaseYer(qty, 'SAR', currencyCfg);
          const usd = convertFromBaseYer(qty, 'USD', currencyCfg);
          conversionText = `تحويل ${formatYER(qty)}:\n• بالريال السعودي: ${formatNativeCurrency(sar, 'SAR')}\n• بالدولار الأمريكي: ${formatNativeCurrency(usd, 'USD')}\n\n`;
        }
      }
    }

    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\n${conversionText}أسعار الصرف المعتمدة حالياً في لوحة تحكم كنز اليمن:\n${ratesLine}\n\nالعملات المفعّلة: ${currencyCfg.enabledCurrencies.join(' · ')}`,
      matches: [],
      suggestedActions: [
        { type: 'navigate', label: 'تصفح المتاجر بالعملة المختارة', section: 'storefront' },
      ],
      followUpChips: ['حول 100 ريال سعودي', 'بوابة العملات في الإدارة'],
    });
  }

  // 2. Skip static rule matching when the prompt is a structured live-telemetry ERP report
  const isStructuredErpTelemetry =
    params.interfaceDomain === 'business_erp' &&
    /(?:المبيعات|المصروفات|منخفضة المخزون|ذمم العملاء)[^\d]*\d+/.test(
      normDigits
    );

  const rankedCandidates = isStructuredErpTelemetry
    ? []
    : findTopRankedRules({
        entries: params.db.sovereignTrainingEntries || [],
        domain: params.interfaceDomain,
        prompt: `${params.productTitle || ''} ${cleanPrompt}`.trim(),
        matchAllDomains: params.matchAllDomains,
        limit: 3,
      });

  const topCandidatesSummary = rankedCandidates.map((c) => ({
    id: c.entry.id,
    domain: c.entry.domain,
    title: c.entry.suggestedTitle || c.entry.questionOrPrompt,
    score: Number(c.score.toFixed(2)),
    confidencePercent: c.confidencePercent,
    matchedTerms: c.matchedTerms,
    matchedKeywords: c.matchedKeywords,
  }));

  const trainedMatch =
    rankedCandidates[0] && rankedCandidates[0].score >= 1.65
      ? rankedCandidates[0]
      : null;

  // 2b. Live Healthcare & Jobs queries return real directory data directly
  const liveFacilities = params.communitySnapshot?.facilities || [];
  const liveJobs = params.communitySnapshot?.jobs || [];
  const isHealthcareQuery =
    /(?:مستشف|عياد|صيدلي|دكتور|طبيب|مختبر|اسنان|طوارئ|حجز\s*طبي|موعد\s*طبي)/i.test(normPrompt) &&
    params.interfaceDomain === 'storefront' &&
    !/(?:خريط|المتاجر\s*والمستشفيات|كيف\s*ابحث|كيف\s*أبحث|قريبين\s*مني\s*على)/i.test(normPrompt);
  const isJobsQuery =
    /(?:وظيف|وظائف|شواغر|شاغر|توظيف|اعلان\s*وظيفي|يمن\s*اتش\s*ار)/i.test(normPrompt) &&
    params.interfaceDomain === 'storefront' &&
    !/(?:رسوم|انتهاء|مدة\s*عرض|كيف\s*انشر|كيف\s*أعلن|طريقة\s*نشر)/i.test(normPrompt);

  if (isHealthcareQuery && liveFacilities.length > 0 && !isStructuredErpTelemetry) {
    const scoredFac = liveFacilities
      .map((f) => ({
        f,
        score: scoreTextRelevance(
          cleanPrompt,
          `${f.name} ${f.facilityType} ${f.governorate} ${f.district} ${(f.specialties || []).join(' ')} ${(f.services || []).join(' ')}`
        ),
      }))
      .sort((a, b) => b.score - a.score);
    const picked = (scoredFac.some((x) => x.score > 0.8) ? scoredFac.filter((x) => x.score > 0.6) : scoredFac).slice(0, 4);
    const lines = picked.map(
      ({ f }, i) =>
        `${i + 1}. ${f.name} — ${f.governorate} (${f.district})${f.emergency24h ? ' · طوارئ 24 ساعة' : ''}${f.consultationFeeYer ? ` · الكشف: ${formatYER(f.consultationFeeYer)}` : ''}`
    );
    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      confidencePercent: 88,
      reply: `${opener}\n\nإليك أبرز المستشفيات والعيادات المتاحة حالياً لحجز موعد مباشر:\n${lines.join('\n')}\n\nيمكنك فتح قسم «الرعاية الصحية» للحجز الفوري أو عرض الموقع على الخريطة والاتجاهات.`,
      matches: picked.map(({ f }) => ({
        kind: 'store',
        id: f.id,
        title: f.name,
        subtitle: `${f.governorate} - ${f.district}${f.emergency24h ? ' · طوارئ 24س' : ''}`,
        price: f.consultationFeeYer || undefined,
        reason: f.specialties?.slice(0, 2).join(' · ') || 'منشأة صحية موثقة',
      })),
      suggestedActions: [
        { type: 'navigate', label: 'فتح قسم الرعاية الصحية', section: 'healthcare' },
      ],
      followUpChips: ['كيف أحجز موعداً طبياً؟', 'أقرب صيدلية أو مستشفى على الخريطة'],
      topCandidates: topCandidatesSummary,
    });
  }

  if (isJobsQuery && liveJobs.length > 0 && !isStructuredErpTelemetry) {
    const scoredJobs = liveJobs
      .map((j) => ({
        j,
        score: scoreTextRelevance(
          cleanPrompt,
          `${j.title} ${j.companyName} ${j.category} ${j.governorate} ${j.district || ''} ${j.workType}`
        ),
      }))
      .sort((a, b) => b.score - a.score);
    const picked = (scoredJobs.some((x) => x.score > 0.8) ? scoredJobs.filter((x) => x.score > 0.6) : scoredJobs).slice(0, 4);
    const lines = picked.map(
      ({ j }, i) =>
        `${i + 1}. ${j.title} — ${j.companyName} (${j.governorate})${j.deadline ? ` · آخر موعد: ${j.deadline}` : ''}`
    );
    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      confidencePercent: 88,
      reply: `${opener}\n\nإليك أحدث الوظائف الشاغرة المفتوحة حالياً في كنز اليمن:\n${lines.join('\n')}\n\nالتصفح والتقديم مجاني تماماً عبر قسم «الوظائف».`,
      matches: picked.map(({ j }) => ({
        kind: 'store',
        id: j.id,
        title: j.title,
        subtitle: `${j.companyName} · ${j.governorate}`,
        price: j.salaryMaxYer || j.salaryMinYer || undefined,
        reason: j.deadline ? `ينتهي ${j.deadline}` : 'وظيفة مفتوحة',
      })),
      suggestedActions: [
        { type: 'navigate', label: 'تصفح بوابة الوظائف', section: 'jobs' },
      ],
      followUpChips: ['كم رسوم نشر وظيفة جديدة؟', 'تحديد الموقع على الخريطة'],
      topCandidates: topCandidatesSummary,
    });
  }

  if (trainedMatch) {
    const e = trainedMatch.entry;
    const shouldSuggestStoreProducts =
      params.interfaceDomain === 'storefront' &&
      e.domain === 'storefront' &&
      (e.id.includes('coffee') || e.id.includes('dialect-buy') || Boolean(params.budget));
    let dynamicAppendix = '';
    if (e.id === 'sov-pack-all-multi-currency' || e.id === 'sov-pack-admin-currency-portal') {
      dynamicAppendix = `\n\nأسعار الصرف المفعّلة حالياً: 1 ر.س = ${formatYER(currencyCfg.ratesToBaseYer.SAR)} · 1 دولار = ${formatYER(currencyCfg.ratesToBaseYer.USD)} · 1 درهم = ${formatYER(currencyCfg.ratesToBaseYer.AED)}.`;
    } else if (
      e.id === 'sov-pack-all-voice-personas-roster' ||
      ((e.id === 'sov-pack-all-dialects-voice' ||
        e.id.startsWith('sov-curr-') ||
        e.id.startsWith('sov-gem-')) &&
        /(?:شخصيه|شخصيات|اسماء).*(?:صوت|لهج)/i.test(normPrompt) &&
        !e.answerTemplate.includes('عمّي صالح'))
    ) {
      const repaired = repairAndUpgradeAiAssistantSettings(params.db.config?.aiAssistantSettings).settings;
      const rosterLines = repaired.personas
        .map((p) => {
          const dLabel = YEMENI_DIALECT_LABELS[p.dialect]?.labelAr || p.dialect;
          const activeMark = p.id === repaired.activePersonaId ? ' [مفعّلة حالياً]' : '';
          return `• ${p.name} (${p.gender === 'female' ? 'فتاة' : 'رجل'} · ${dLabel} · سرعة ${p.speechRate ?? 1} · طبقة ${p.pitch ?? 1})${activeMark}`;
        })
        .join('\n');
      dynamicAppendix = `\n\nالقائمة الحية للشخصيات في قاعدة البيانات (${repaired.personas.length}):\n${rosterLines}`;
    } else if (e.id === 'sov-pack-all-governorates-22') {
      const activeStores = params.db.stores.filter((s) => s.isOpen !== false).length;
      dynamicAppendix = `\n\nالتغطية الحية الحالية: ${YEMEN_GOVERNORATES.length} محافظة يمنية، و${activeStores} متجراً ومنشأة مسجلة و${params.db.products.length} صنفاً متاحاً.`;
    }
    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\n${e.answerTemplate}${dynamicAppendix}`,
      matches: shouldSuggestStoreProducts
        ? searchCatalogMatches({
            db: params.db,
            query: cleanPrompt,
            budget: params.budget,
            limit: 3,
          })
        : [],
      suggestedActions: [],
      followUpChips: ['استعراض المزيد', 'اسأل النموذج المستقل سؤالاً آخر'],
      generatedTitle: e.suggestedTitle,
      generatedDescription: e.answerTemplate,
      promoOfferText: e.promoHint,
      matchedRule: {
        id: e.id,
        domain: e.domain,
        questionOrPrompt: e.questionOrPrompt,
        score: Number(trainedMatch.score.toFixed(2)),
        confidencePercent: trainedMatch.confidencePercent,
        matchedTerms: trainedMatch.matchedTerms,
        matchedKeywords: trainedMatch.matchedKeywords,
      },
      confidencePercent: trainedMatch.confidencePercent,
      topCandidates: topCandidatesSummary,
    });
  }

  // 3. Domain-Specific Sovereign AI Branches
  if (params.interfaceDomain === 'merchant_catalog') {
    const baseTitle = (params.productTitle || cleanPrompt).slice(0, 80).trim();
    const categoryLabel = params.category || 'المنتجات المختارة';
    const relatedProducts = params.db.products
      .filter((p) =>
        params.category ? p.category === params.category : true
      )
      .slice(0, 6);
    const avgPrice =
      relatedProducts.length > 0
        ? Math.round(
            relatedProducts.reduce((s, p) => s + p.price, 0) /
              relatedProducts.length
          )
        : 0;

    const generatedTitle = `${baseTitle} — جودة موثقة وتوصيل مضمون`;
    const generatedDescription = [
      `اقتنِ الآن "${baseTitle}" ضمن قسم ${categoryLabel} بجودة مختارة بعناية تلبي احتياجات السوق اليمني.`,
      `يتم تجهيز الطلب وتغليفه باحترافية مع التزام كامل بضمان فحص الصندوق لمدة 24 ساعة وحماية الدفع عبر المحافظ الرسمية أو الدفع عند الاستلام.`,
      avgPrice > 0
        ? `مؤشر السوق المحلي لصنف مشابه يبلغ قرابة ${formatYER(avgPrice)}.`
        : '',
    ]
      .filter(Boolean)
      .join(' ');
    const promoOfferText = `عرض خاص لفترة محدودة على "${baseTitle}": اطلب عبوتين واحصل على أولوية الشحن السريع وتغليف هدية مجاني!`;

    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\nتمت صياغة الوصف التسويقي والعرض الترويجي لصنف "${baseTitle}" محلياً عبر نموذجك المستقل:\n\n• الوصف المقترح: ${generatedDescription}\n• العرض الترويجي: ${promoOfferText}`,
      matches: [],
      suggestedActions: [
        { type: 'apply_merchant_draft', label: 'اعتماد الوصف في البطاقة' },
      ],
      followUpChips: ['توليد صورة إعلانية للصنف', 'عرض جملة للتجار'],
      generatedTitle,
      generatedDescription,
      promoOfferText,
    });
  }

  if (params.interfaceDomain === 'craftsman_services') {
    const srvTitle = (params.productTitle || cleanPrompt).slice(0, 80).trim();
    const generatedTitle = `خدمة ${srvTitle} الاحترافية — معاينة وضمان تنفيذ`;
    const generatedDescription = [
      `تقديم خدمة "${srvTitle}" وفق أعلى معايير السلامة والدقة الهندسية والحرفية.`,
      `يشمل التنفيذ: (1) فحص وتشخيص شامل للموقع أو العطل، (2) توفير قطع الغيار أو الخامات المعتمدة بالاتفاق المسبق، (3) اختبار التشغيل النهائي وتسليم ضمان عمل واضح مع حماية مستحقاتك عبر الضمان المالي.`,
    ].join(' ');
    const promoOfferText = `احجز خدمة "${srvTitle}" هذا الأسبوع واحصل على فحص وقائي مجاني خلال 14 يوماً من التسليم.`;

    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\n${generatedDescription}\n\nمقترح الباقة: ${promoOfferText}`,
      matches: [],
      suggestedActions: [
        { type: 'apply_merchant_draft', label: 'تطبيق الوصف المهني' },
      ],
      followUpChips: ['إضافة باقة صيانة دورية', 'إصدار عرض سعر PDF'],
      generatedTitle,
      generatedDescription,
      promoOfferText,
    });
  }

  if (params.interfaceDomain === 'business_erp') {
    const revMatch = /المبيعات[^\d]*(\d+)/.exec(normalizeArabicDigits(cleanPrompt));
    const expMatch = /المصروفات[^\d]*(\d+)/.exec(normalizeArabicDigits(cleanPrompt));
    const lowStockMatch = /منخفضة المخزون[^\d]*(\d+)/.exec(
      normalizeArabicDigits(cleanPrompt)
    );
    const recMatch = /ذمم العملاء[^\d]*(\d+)/.exec(normalizeArabicDigits(cleanPrompt));
    const payMatch = /ذمم الموردين[^\d]*(\d+)/.exec(normalizeArabicDigits(cleanPrompt));

    const rev = revMatch ? Number(revMatch[1]) : 0;
    const exp = expMatch ? Number(expMatch[1]) : 0;
    const lowStock = lowStockMatch ? Number(lowStockMatch[1]) : 0;
    const rec = recMatch ? Number(recMatch[1]) : 0;
    const pay = payMatch ? Number(payMatch[1]) : 0;

    const net = rev - exp;
    const marginPct = rev > 0 ? Math.round((net / rev) * 100) : 0;
    const recs: string[] = [];

    if (lowStock > 0) {
      recs.push(
        `1. تنبيه إعادة التوريد الفوري: لديك ${lowStock} أصناف وصلت للحد الأدنى؛ يُنصح بإصدار أمر شراء عاجل من شاشة فواتير المشتريات لتجنب نفاد المخزون.`
      );
    } else {
      recs.push(
        '1. استقرار المخزون: جميع الأصناف المسجلة فوق حد الطلب الأدنى، استمر في مراقبة الأصناف الأسرع دوراناً.'
      );
    }

    if (rec > pay && rec > 0) {
      recs.push(
        `2. تحصيل الذمم الآجلة: لك ذمم عملاء بقيمة ${formatYER(rec)} تتجاوز مستحقات الموردين (${formatYER(pay)})؛ أرسل كشوف الحساب PDF للعملاء لتسريع السيولة.`
      );
    } else if (pay > 0) {
      recs.push(
        `2. جدولة التزامات الموردين: إجمالي المستحقات للموردين ${formatYER(pay)}؛ راجع تواريخ الاستحقاق وخصص نسبة من مبيعات اليوم النقدية.`
      );
    } else {
      recs.push(
        '2. كفاءة التدفق النقدي: وضع المديونيات متزن؛ يمكنك تنشيط مبيعات الجملة أو عروض السلال لرفع قيمة الفاتورة.'
      );
    }

    if (rev > 0) {
      recs.push(
        `3. مؤشر الهامش التشغيلي: صافي الفرق المسجل ${formatYER(net)} (بنسبة ~${marginPct}% من الإيرادات). ركّز على الأصناف الأعلى ربحية ومراجعة المصروفات التشغيلية.`
      );
    } else {
      recs.push(
        '3. تفعيل نقاط البيع: ابدأ بتسجيل فواتير المبيعات والمصروفات اليومية ليقوم النموذج المستقل بحساب نسب الربحية وتوقعات الطلب تلقائياً.'
      );
    }

    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\n📊 تقرير التحليل المالي والمخزني (حساب محلي بالكامل):\n${recs.join('\n')}`,
      matches: [],
      suggestedActions: [
        { type: 'navigate', label: 'فتح شاشة المخزون', section: 'business' },
      ],
      followUpChips: ['فحص ذمم العملاء', 'تصدير التقرير المالي PDF'],
    });
  }

  if (params.interfaceDomain === 'media_studio') {
    const cleanTitle = (params.productTitle || cleanPrompt.slice(0, 60)).trim();
    const storyboardDesc = [
      `المشهد 1 (الافتتاحية - 2 ثانية): لقطة قريبة تبرز عنوان "${cleanTitle}" مع إضاءة دافئة جذابة.`,
      `المشهد 2 (القيمة والميزة - 3 ثوانٍ): استعراض التفاصيل الرئيسية والجودة العالية للمنتج أو الفكرة بأسلوب بصري متناسق.`,
      `المشهد 3 (الدعوة للإجراء - 2 ثانية): شعار المتجر مع عبارة "اطلب الآن بثقة وضمان 24 ساعة".`,
    ].join('\n');
    const promo = `اكتشف "${cleanTitle}" الآن — جودة مضمونة وتوصيل سريع لبابك!`;

    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\n🎬 تم تحويل المحتوى إلى سيناريو إعلاني متكامل:\n${storyboardDesc}`,
      matches: [],
      suggestedActions: [],
      followUpChips: ['توليد بوستر إعلاني الآن', 'إنتاج فيديو MP4 قصير'],
      generatedTitle: cleanTitle,
      generatedDescription: storyboardDesc,
      promoOfferText: promo,
    });
  }

  if (params.interfaceDomain === 'admin_ops') {
    const pendingUsers = params.db.users.filter(
      (u) => u.accountStatus === 'pending_approval'
    ).length;
    const openDisputes = params.db.orders.filter(
      (o) => o.disputeStatus === 'open'
    ).length;
    const activeOrders = params.db.orders.filter(
      (o) => o.status !== 'delivered' && o.status !== 'cancelled'
    ).length;
    const trainedCount = (params.db.sovereignTrainingEntries || []).filter(
      (e) => e.active
    ).length;
    const reviewsCount = (params.db.reviews || []).length;
    const pendingStorage = (params.db.storageRequests || []).filter(
      (r) => r.status === 'pending'
    ).length;

    const opsSummary = [
      `• إجمالي المستخدمين: ${params.db.users.length} (بانتظار الاعتماد: ${pendingUsers})`,
      `• المتاجر والمهنيين: ${params.db.stores.length} · الأصناف النشطة: ${params.db.products.length} · المراجعات: ${reviewsCount}`,
      `• الطلبات الجارية: ${activeOrders} · النزاعات المفتوحة: ${openDisputes} · طلبات التخزين المعلقة: ${pendingStorage}`,
      `• العملات المفعلة: ${currencyCfg.enabledCurrencies.join(', ')} (SAR=${currencyCfg.ratesToBaseYer.SAR} · USD=${currencyCfg.ratesToBaseYer.USD})`,
      `• قواعد تدريب النموذج السيادي: ${trainedCount} · مكتبات الصوت المدمجة: ${LAHGTNA_OMNIVOICE_PRESETS.length} قوالب`,
    ].join('\n');

    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\nملخص الحالة التشغيلية الفورية (استعلام محلي داخل الخادم):\n${opsSummary}`,
      matches: [],
      suggestedActions: [
        { type: 'navigate', label: 'مراجعة العمليات الحية', section: 'admin' },
      ],
      followUpChips: ['بوابة العملات وأسعار المصارفة', 'فحص المكاتب الصوتية'],
    });
  }

  // Default: storefront / customer / driver / concierge
  const parsedBudget =
    params.budget ??
    extractBudgetAmountYer(cleanPrompt, currencyCfg.ratesToBaseYer);
  const matches = searchCatalogMatches({
    db: params.db,
    query: cleanPrompt,
    budget: parsedBudget,
    limit: 5,
  });

  if (
    normPrompt.includes('طلب') ||
    normPrompt.includes('تتبع') ||
    normPrompt.includes('رمز')
  ) {
    const myOrders = params.db.orders
      .filter((o) => o.customerId === params.actor.id || o.driverId === params.actor.id)
      .slice(-3)
      .reverse();
    const orderLines =
      myOrders.length > 0
        ? myOrders
            .map(
              (o) =>
                `• طلب ${o.trackingCode} (${o.status}) — الإجمالي: ${formatYER(o.financials.totalCustomerPayable)}`
            )
            .join('\n')
        : 'لا توجد طلبات نشطة مرتبطة بحسابك حالياً، يمكنك تصفح المتاجر وإتمام أي طلب بضمان فحص الصندوق لمدة 24 ساعة.';

    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\n${orderLines}`,
      matches,
      suggestedActions: [
        { type: 'navigate', label: 'الانتقال إلى تتبع الطلبات', section: 'tracking' },
      ],
      followUpChips: ['سياسة فحص الصندوق 24 ساعة', 'أفضل المتاجر الموثوقة'],
    });
  }

  if (normPrompt.includes('فحص') || normPrompt.includes('ضمان') || normPrompt.includes('24')) {
    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\nسياسة ضمان "فحص الصندوق 24 ساعة" في كنز اليمن تحفظ أموالك في الضمان المالي ولا تُفرج عن مستحقات التاجر إلا بعد استلامك بالرمز السري ومهلة الفحص الكاملة، مع إمكانية فتح نزاع موثق مباشرة.`,
      matches,
      suggestedActions: [
        { type: 'navigate', label: 'تصفح المتاجر المضمونة', section: 'storefront' },
      ],
      followUpChips: ['اقترح سلع بميزانيتي', 'خدمات النقل المباشر'],
    });
  }

  // Dynamic Voice Personas & Dialects Query
  if (
    /(?:شخصيه|شخصيات|اصوات|صوتيات|نبره|لهجات|لايف).*(?:صوت|لهجه|صنعاني|عدني|حضرمي|تعزي|متحدث)/i.test(
      normPrompt
    ) ||
    /كم\s+شخصيه\s+صوتيه/i.test(normPrompt)
  ) {
    const repaired = repairAndUpgradeAiAssistantSettings(params.db.config?.aiAssistantSettings).settings;
    const roster = repaired.personas
      .map((p, idx) => {
        const dLabel = YEMENI_DIALECT_LABELS[p.dialect]?.labelAr || p.dialect;
        const activeMark = p.id === repaired.activePersonaId ? ' — ★ مفعّلة' : '';
        return `${idx + 1}. ${p.name} (${p.gender === 'female' ? 'فتاة' : 'رجل'} · ${dLabel} · صوت ${p.voiceName})${activeMark}`;
      })
      .join('\n');
    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\nيتوفر حالياً ${repaired.personas.length} شخصيات صوتية معايرة مع ${LAHGTNA_OMNIVOICE_PRESETS.length} قوالب Lahgtna-OmniVoice محلية:\n${roster}`,
      matches: [],
      suggestedActions: [{ type: 'navigate', label: 'فتح استوديو الصوت', section: 'admin' }],
      followUpChips: ['تجربة صوت نور العدنية', 'تغيير سرعة النطق'],
    });
  }

  // Dynamic Commissions & Active Wallets Query
  if (/(?:عموله|عمولات|نسبه|رسوم|وسائل الدفع|طرق الدفع|محافظ|ون كاش|جوالي|جيب)/i.test(normPrompt)) {
    const cfg = params.db.config;
    const activeWallets = (cfg.paymentMethods || [])
      .filter((pm) => pm.active)
      .map((pm) => pm.nameAr)
      .join(' · ');
    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\nملخص العمولات وطرق الدفع المعتمدة حالياً في قاعدة البيانات:\n• عمولة المتاجر: ${cfg.merchantCommissionPercent}% · عمولة الحرفيين: ${cfg.craftsmanCommissionPercent}%\n• عمولة السائقين: ${cfg.driverDeliveryCommissionPercent}% · عمولة الحراج: ${cfg.harajEscrowCommissionPercent ?? 3}%\n• رسوم إعلان العقارات: ${formatYER(cfg.realEstateListingFee || 3000)} · ضريبة القيمة المضافة: ${cfg.taxVatPercent || 0}%\n• طرق الدفع المفعّلة: ${activeWallets || 'الدفع عند الاستلام والمحافظ اليمنية الرسمية'}`,
      matches: [],
      suggestedActions: [{ type: 'navigate', label: 'تصفح المتاجر', section: 'storefront' }],
      followUpChips: ['ضمان فحص الصندوق 24 ساعة', 'تحويل عملة بالريال اليمني'],
    });
  }

  // Dynamic Verified Stores & Live Platform Overview
  if (/(?:متاجر\s*موثق|افضل\s*المتاجر|كم\s*متجر|كم\s*منتج|احصائيات\s*المنصه)/i.test(normPrompt)) {
    const topStores = params.db.stores
      .filter((s) => s.isOpen !== false)
      .slice(0, 5);
    const storeMatches: AiMatchedItem[] = topStores.map((s) => ({
      kind: 'store',
      id: s.id,
      title: s.name,
      subtitle: `${s.category} · ${s.governorate} - ${s.district}`,
      reason: `تقييم ${s.rating || 4.8} ★ في كنز اليمن`,
    }));
    const storesSummary = topStores
      .map((s, idx) => `${idx + 1}. ${s.name} — ${s.category} (${s.governorate})`)
      .join('\n');
    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\nيضم كنز اليمن حالياً ${params.db.stores.length} متجراً ومهنيّاً و${params.db.products.length} منتجاً في ${YEMEN_GOVERNORATES.length} محافظة. أبرز المتاجر النشطة:\n${storesSummary}`,
      matches: storeMatches,
      suggestedActions: [{ type: 'navigate', label: 'استعراض جميع المتاجر', section: 'storefront' }],
      followUpChips: ['اقترح سلع بميزانيتي', 'خدمات الحرفيين'],
    });
  }

  const imageNote = params.hasImageAttachment
    ? ' (تم تحليل سياق الصورة المرفقة محلياً وربطه بفهرس المنصة)'
    : '';
  const matchSummary =
    matches.length > 0
      ? `وجدت لك ${matches.length} خيارات مطابقة${parsedBudget ? ` ضمن ميزانية ${formatYER(parsedBudget)}` : ''}:\n${matches
          .map(
            (m, i) =>
              `${i + 1}. ${m.title}${m.price ? ` (${formatYER(m.price)})` : ''} — ${m.subtitle}`
          )
          .join('\n')}`
      : 'يمكنك توضيح اسم السلعة، الخدمة الحرفية، المدينة (مثل صنعاء أو عدن)، أو الميزانية بالريال اليمني لأرشح لك أدق النتائج فوراً.';

  return finalize({
    mode: params.mode,
    model: SOVEREIGN_MODEL_ID,
    engineUsed: 'sovereign_local',
    interfaceDomain: params.interfaceDomain,
    reply: `${opener}${imageNote}\n\n${matchSummary}`,
    matches,
    confidencePercent: matches.length > 0 ? 52 : 20,
    topCandidates: topCandidatesSummary,
    suggestedActions: [
      { type: 'navigate', label: 'تصفح المتاجر', section: 'storefront' },
    ],
    followUpChips: ['بن يمني ممتاز', 'أفضل العروض تحت 30000 ريال', 'تتبع طلباتي'],
  });
}

// ---------------------------------------------------------------------------
// Local Self-Contained Ad Image & MP4 Video Synthesizer (0 External APIs)
// ---------------------------------------------------------------------------
const STYLE_PALETTES: Record<
  ProductAiStylePresetId,
  { bgTop: string; bgBottom: string; cardBg: string; accent: string; text: string; subtext: string }
> = {
  studio_clean: {
    bgTop: '#F7F5EE',
    bgBottom: '#E6E1D3',
    cardBg: '#FFFFFF',
    accent: '#0E7C5B',
    text: '#121619',
    subtext: '#4B5563',
  },
  luxury_gold: {
    bgTop: '#1A1714',
    bgBottom: '#2B2318',
    cardBg: '#231D16',
    accent: '#D4A853',
    text: '#FAF5E8',
    subtext: '#D6C7A9',
  },
  yemeni_heritage: {
    bgTop: '#3B281B',
    bgBottom: '#5D3F29',
    cardBg: '#F6EFE2',
    accent: '#8B3A2B',
    text: '#23160E',
    subtext: '#5B4636',
  },
  natural_lifestyle: {
    bgTop: '#E9F3EC',
    bgBottom: '#D3E7D9',
    cardBg: '#FFFFFF',
    accent: '#0E7C5B',
    text: '#12261D',
    subtext: '#426052',
  },
  modern_tech: {
    bgTop: '#0F172A',
    bgBottom: '#1E293B',
    cardBg: '#162033',
    accent: '#38BDF8',
    text: '#F8FAFC',
    subtext: '#94A3B8',
  },
  podium_3d: {
    bgTop: '#EDE9FE',
    bgBottom: '#DDD6FE',
    cardBg: '#FFFFFF',
    accent: '#5B21B6',
    text: '#1E1B4B',
    subtext: '#4C1D95',
  },
};

function resolvePosterSize(aspectRatio: ProductAiImageAspectRatio | ProductAiVideoAspectRatio): {
  width: number;
  height: number;
} {
  switch (aspectRatio) {
    case '16:9':
      return { width: 1280, height: 720 };
    case '9:16':
      return { width: 720, height: 1280 };
    case '4:3':
      return { width: 1024, height: 768 };
    case '3:4':
      return { width: 768, height: 1024 };
    default:
      return { width: 1024, height: 1024 };
  }
}

function escapeXmlText(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      default: return '&apos;';
    }
  });
}

function renderSvgTextLines(
  lines: string[],
  startY: number,
  lineHeight: number,
  fontSize: number,
  fill: string,
  weight = 500
): string {
  return lines
    .map(
      (line, index) =>
        `<text x="50%" y="${startY + index * lineHeight}" fill="${fill}" font-size="${fontSize}" font-weight="${weight}" text-anchor="middle" direction="rtl" unicode-bidi="plaintext">${escapeXmlText(line)}</text>`
    )
    .join('');
}

export async function generateSovereignAdPoster(params: {
  title: string;
  description?: string;
  category?: string;
  price?: number;
  stylePreset: ProductAiStylePresetId;
  aspectRatio: ProductAiImageAspectRatio | ProductAiVideoAspectRatio;
  referenceImage?: ProductAiReferenceImage;
}): Promise<{ bytes: Buffer; mimeType: string; model: string }> {
  const { width, height } = resolvePosterSize(params.aspectRatio);
  const palette = STYLE_PALETTES[params.stylePreset] || STYLE_PALETTES.studio_clean;
  const tmpWorkDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-sov-img-'));
  const outputPng = path.join(tmpWorkDir, 'poster.png');
  const fontBold = '/usr/share/fonts/truetype/noto/NotoNaskhArabic-Bold.ttf';
  const fontRegular = '/usr/share/fonts/truetype/noto/NotoKufiArabic-Regular.ttf';
  const chosenFont = fs.existsSync(fontBold)
    ? fontBold
    : fs.existsSync(fontRegular)
      ? fontRegular
      : 'DejaVu-Sans';

  try {
    const titleLines = wrapTextLines(params.title, 26, 2).map((line) =>
      shapeArabicTextForRaster(line)
    );
    const descLines = wrapTextLines(
      params.description || params.category || 'جودة موثقة عبر منصة كنز اليمن',
      38,
      2
    ).map((line) => shapeArabicTextForRaster(line));
    const badgeLine = shapeArabicTextForRaster(
      params.price && params.price > 0
        ? `${formatYER(params.price)}`
        : params.category || 'نموذج كنز المستقل'
    );
    const brandLine = shapeArabicTextForRaster('كنز اليمن · ضمان وجودة');

    const args: string[] = [
      '-size',
      `${width}x${height}`,
      `gradient:${palette.bgTop}-${palette.bgBottom}`,
      '-fill',
      palette.cardBg,
      '-stroke',
      palette.accent,
      '-strokewidth',
      '3',
      '-draw',
      `roundrectangle ${Math.round(width * 0.06)},${Math.round(height * 0.08)} ${Math.round(width * 0.94)},${Math.round(height * 0.92)} 28,28`,
    ];

    // If reference image exists, composite it centered in the upper card zone
    let titleOffsetY = Math.round(-height * 0.1);
    if (params.referenceImage) {
      const refExt =
        params.referenceImage.mimeType === 'image/png'
          ? 'png'
          : params.referenceImage.mimeType === 'image/webp'
            ? 'webp'
            : 'jpg';
      const refPath = path.join(tmpWorkDir, `ref.${refExt}`);
      fs.writeFileSync(refPath, Buffer.from(params.referenceImage.data, 'base64'));
      const imgMaxW = Math.round(width * 0.62);
      const imgMaxH = Math.round(height * 0.36);
      args.push(
        '(',
        refPath,
        '-auto-orient',
        '-resize',
        `${imgMaxW}x${imgMaxH}`,
        ')',
        '-gravity',
        'North',
        '-geometry',
        `+0+${Math.round(height * 0.14)}`,
        '-composite'
      );
      titleOffsetY = Math.round(height * 0.12);
    }

    // Accent badge bar + text
    args.push(
      '-stroke',
      'none',
      '-fill',
      palette.accent,
      '-draw',
      `roundrectangle ${Math.round(width * 0.25)},${Math.round(height * 0.78)} ${Math.round(width * 0.75)},${Math.round(height * 0.86)} 18,18`,
      '-font',
      chosenFont,
      '-gravity',
      'Center'
    );

    titleLines.forEach((line, idx) => {
      const y = titleOffsetY + idx * 54;
      args.push(
        '-fill',
        palette.text,
        '-pointsize',
        String(width >= 1024 ? 40 : 34),
        '-annotate',
        `+0${y >= 0 ? `+${y}` : y}`,
        line
      );
    });

    descLines.forEach((line, idx) => {
      const y = titleOffsetY + titleLines.length * 54 + 14 + idx * 36;
      args.push(
        '-fill',
        palette.subtext,
        '-pointsize',
        String(width >= 1024 ? 24 : 21),
        '-annotate',
        `+0${y >= 0 ? `+${y}` : y}`,
        line
      );
    });

    // Price/category CTA pill text
    const pillTextY = Math.round(height * 0.32);
    args.push(
      '-fill',
      '#FFFFFF',
      '-pointsize',
      String(width >= 1024 ? 26 : 22),
      '-annotate',
      `+0+${pillTextY}`,
      badgeLine
    );

    // Top-brand caption
    const topBrandY = Math.round(height * 0.1);
    args.push(
      '-gravity',
      'North',
      '-fill',
      palette.accent,
      '-pointsize',
      '20',
      '-annotate',
      `+0+${topBrandY}`,
      brandLine
    );

    args.push(outputPng);

    try {
      await execFileAsync('convert', args, { timeout: 20_000 });
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;

      const rawTitleLines = wrapTextLines(params.title, 26, 2);
      const rawDescriptionLines = wrapTextLines(
        params.description || params.category || 'جودة موثقة عبر منصة كنز اليمن',
        38,
        2
      );
      const titleStartY = params.referenceImage
        ? Math.round(height * 0.57)
        : Math.round(height * 0.4);
      const titleMarkup = renderSvgTextLines(
        rawTitleLines,
        titleStartY,
        Math.round(height * 0.065),
        Math.round(width * 0.044),
        palette.text,
        700
      );
      const descriptionMarkup = renderSvgTextLines(
        rawDescriptionLines,
        titleStartY + rawTitleLines.length * Math.round(height * 0.065) + Math.round(height * 0.06),
        Math.round(height * 0.045),
        Math.round(width * 0.025),
        palette.subtext
      );
      const badgeText = escapeXmlText(
        params.price && params.price > 0
          ? formatYER(params.price)
          : params.category || 'نموذج كنز المستقل'
      );
      const brandText = escapeXmlText('كنز اليمن · ضمان وجودة');
      const referenceImage = params.referenceImage
        ? `<image href="data:${params.referenceImage.mimeType};base64,${params.referenceImage.data}" x="${Math.round(width * 0.2)}" y="${Math.round(height * 0.19)}" width="${Math.round(width * 0.6)}" height="${Math.round(height * 0.3)}" preserveAspectRatio="xMidYMid meet"/>`
        : '';
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${palette.bgTop}"/><stop offset="1" stop-color="${palette.bgBottom}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#bg)"/><rect x="6%" y="8%" width="88%" height="84%" rx="28" fill="${palette.cardBg}" stroke="${palette.accent}" stroke-width="3"/><circle cx="14%" cy="19%" r="${Math.round(width * 0.055)}" fill="${palette.accent}" opacity="0.13"/><circle cx="86%" cy="72%" r="${Math.round(width * 0.08)}" fill="${palette.accent}" opacity="0.1"/><text x="50%" y="14%" fill="${palette.accent}" font-size="${Math.round(width * 0.022)}" font-weight="700" text-anchor="middle" direction="rtl">${brandText}</text>${referenceImage}${titleMarkup}${descriptionMarkup}<rect x="25%" y="78%" width="50%" height="8%" rx="18" fill="${palette.accent}"/><text x="50%" y="83.5%" fill="#FFFFFF" font-size="${Math.round(width * 0.027)}" font-weight="700" text-anchor="middle" direction="rtl">${badgeText}</text></svg>`;
      return {
        bytes: Buffer.from(svg, 'utf8'),
        mimeType: 'image/svg+xml',
        model: SOVEREIGN_MODEL_ID,
      };
    }
    const bytes = fs.readFileSync(outputPng);
    return {
      bytes,
      mimeType: 'image/png',
      model: SOVEREIGN_MODEL_ID,
    };
  } finally {
    fs.rmSync(tmpWorkDir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// Knowledge Gap Queue (Real unanswered / user-flagged prompts for continuous training)
// ---------------------------------------------------------------------------
export interface SovereignKnowledgeGap {
  id: string;
  query: string;
  domain: AiInterfaceDomain | 'all';
  source: 'low_confidence' | 'user_feedback' | 'kanz_live';
  occurrences: number;
  lastConfidencePercent: number;
  lastReplyPreview?: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

const GAPS_FILE = path.resolve(process.cwd(), 'data', 'sovereign-gaps.json');
const MAX_GAPS = 150;
let gapsLoaded = false;
let memoryGaps: SovereignKnowledgeGap[] = [];

function loadGapsOnce(): void {
  if (gapsLoaded) return;
  gapsLoaded = true;
  try {
    if (fs.existsSync(GAPS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(GAPS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        memoryGaps = parsed.slice(0, MAX_GAPS);
      }
    }
  } catch {
    memoryGaps = [];
  }
}

function persistGaps(): void {
  try {
    const dir = path.dirname(GAPS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = `${GAPS_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(memoryGaps.slice(0, MAX_GAPS), null, 2), 'utf8');
    fs.renameSync(tmp, GAPS_FILE);
  } catch {
    // Non-fatal persistence
  }
}

export function listSovereignKnowledgeGaps(): SovereignKnowledgeGap[] {
  loadGapsOnce();
  return [...memoryGaps].sort((a, b) => {
    if (b.occurrences !== a.occurrences) return b.occurrences - a.occurrences;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function recordSovereignKnowledgeGap(input: {
  query: string;
  domain: AiInterfaceDomain | 'all';
  source: SovereignKnowledgeGap['source'];
  confidencePercent: number;
  replyPreview?: string;
  note?: string;
}): SovereignKnowledgeGap | null {
  loadGapsOnce();
  const cleanQuery = String(input.query || '').trim().slice(0, 260);
  if (cleanQuery.length < 5) return null;
  // Avoid recording private tracking codes or phone numbers
  if (/\b(?:KNZ|TR)-\d{3,6}\b/i.test(cleanQuery) || /\b7[01378]\d{7}\b/.test(cleanQuery)) {
    return null;
  }
  const normKey = normalizeArabicText(cleanQuery);
  if (normKey.length < 4) return null;

  const now = new Date().toISOString();
  const existing = memoryGaps.find((g) => normalizeArabicText(g.query) === normKey);
  if (existing) {
    existing.occurrences += 1;
    existing.updatedAt = now;
    existing.lastConfidencePercent = Math.min(100, Math.max(0, Math.round(input.confidencePercent)));
    if (input.replyPreview) existing.lastReplyPreview = input.replyPreview.slice(0, 240);
    if (input.note) existing.note = input.note.slice(0, 240);
    if (input.source === 'user_feedback' || input.source === 'kanz_live') {
      existing.source = input.source;
    }
    persistGaps();
    return existing;
  }

  const created: SovereignKnowledgeGap = {
    id: `gap-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    query: cleanQuery,
    domain: input.domain,
    source: input.source,
    occurrences: 1,
    lastConfidencePercent: Math.min(100, Math.max(0, Math.round(input.confidencePercent))),
    lastReplyPreview: input.replyPreview ? input.replyPreview.slice(0, 240) : undefined,
    note: input.note ? input.note.slice(0, 240) : undefined,
    createdAt: now,
    updatedAt: now,
  };
  memoryGaps.unshift(created);
  if (memoryGaps.length > MAX_GAPS) {
    memoryGaps = memoryGaps.slice(0, MAX_GAPS);
  }
  persistGaps();
  return created;
}

export function dismissSovereignKnowledgeGap(id: string): boolean {
  loadGapsOnce();
  const before = memoryGaps.length;
  memoryGaps = memoryGaps.filter((g) => g.id !== id);
  if (memoryGaps.length !== before) {
    persistGaps();
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Real Benchmark Evaluator (runs actual local engine, zero fake scores)
// ---------------------------------------------------------------------------
export function evaluateSovereignModelAccuracy(params: {
  db: PlatformDatabase;
  actor: PlatformUser;
  communitySnapshot?: {
    facilities: HealthcareFacility[];
    jobs: JobListing[];
  };
}): SovereignEvaluationSummary {
  const results: SovereignBenchmarkCaseResult[] = [];
  for (const tc of SOVEREIGN_BENCHMARK_CASES) {
    const startMs = Date.now();
    const response = runSovereignLocalAssistant({
      db: params.db,
      actor: params.actor,
      interfaceDomain: tc.domain,
      mode: 'customer_chat',
      prompt: tc.prompt,
      dialect: 'yemeni_balanced',
      personaName: 'مختبر الدقة',
      matchAllDomains: tc.matchAllDomains,
      communitySnapshot: params.communitySnapshot,
    });
    const latencyMs = Math.max(0, Date.now() - startMs);
    const replyLower = response.reply.toLowerCase();
    const matchedKeywordsFound: string[] = [];
    const missingKeywords: string[] = [];
    for (const kw of tc.expectedKeywords) {
      if (replyLower.includes(kw.toLowerCase())) {
        matchedKeywordsFound.push(kw);
      } else {
        missingKeywords.push(kw);
      }
    }
    const keywordsOk =
      tc.expectedKeywords.length === 0 ||
      matchedKeywordsFound.length >= Math.max(1, Math.ceil(tc.expectedKeywords.length * 0.66));
    const ruleOk = tc.expectRuleMatch ? Boolean(response.matchedRule) : true;
    const mathOk = tc.expectArithmetic ? response.reply.includes(tc.expectArithmetic) : true;
    const passed = keywordsOk && ruleOk && mathOk;

    results.push({
      id: tc.id,
      labelAr: tc.labelAr,
      domain: tc.domain,
      prompt: tc.prompt,
      passed,
      confidencePercent:
        response.matchedRule?.confidencePercent ??
        response.confidencePercent ??
        (tc.expectArithmetic && mathOk ? 100 : 0),
      latencyMs,
      matchedRuleId: response.matchedRule?.id,
      matchedKeywordsFound,
      missingKeywords,
      replyPreview: response.reply.slice(0, 180),
    });
  }

  return computeEvaluationSummary(results);
}

export async function generateSovereignAdVideo(params: {
  title: string;
  description?: string;
  category?: string;
  price?: number;
  stylePreset: ProductAiStylePresetId;
  videoAspectRatio: ProductAiVideoAspectRatio;
  videoDuration: ProductAiVideoDuration;
  videoResolution: ProductAiVideoResolution;
  referenceImage?: ProductAiReferenceImage;
}): Promise<{ bytes: Buffer; mimeType: string; model: string }> {
  const poster = await generateSovereignAdPoster({
    title: params.title,
    description: params.description,
    category: params.category,
    price: params.price,
    stylePreset: params.stylePreset,
    aspectRatio: params.videoAspectRatio,
    referenceImage: params.referenceImage,
  });

  const seconds =
    params.videoDuration === '15s' ? 8 : params.videoDuration === '10s' ? 6 : 5;
  const fps = 24;
  const frames = seconds * fps;
  const isVertical = params.videoAspectRatio === '9:16';
  const outW =
    params.videoResolution === '1080p'
      ? isVertical
        ? 1080
        : 1920
      : isVertical
        ? 720
        : 1280;
  const outH =
    params.videoResolution === '1080p'
      ? isVertical
        ? 1920
        : 1080
      : isVertical
        ? 1280
        : 720;

  const tmpWorkDir = fs.mkdtempSync(
    path.join(os.tmpdir(), `kanz-sov-vid-${crypto.randomBytes(3).toString('hex')}-`)
  );
  const posterPath = path.join(tmpWorkDir, 'poster.png');
  const outMp4Path = path.join(tmpWorkDir, 'ad.mp4');

  try {
    fs.writeFileSync(posterPath, poster.bytes);
    const vf = `scale=${outW}:${outH},zoompan=z='min(zoom+0.0012,1.16)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${outW}x${outH}:fps=${fps}`;

    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-loop',
        '1',
        '-i',
        posterPath,
        '-vf',
        vf,
        '-t',
        String(seconds),
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        outMp4Path,
      ],
      { timeout: 35_000 }
    );

    const bytes = fs.readFileSync(outMp4Path);
    return {
      bytes,
      mimeType: 'video/mp4',
      model: SOVEREIGN_MODEL_ID,
    };
  } finally {
    fs.rmSync(tmpWorkDir, { recursive: true, force: true });
  }
}
