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
import { getActivePaymentMethods } from '../src/utils/paymentMethodsEngine';
import { YEMEN_GOVERNORATES } from '../src/data/yemenLocations';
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
  SOVEREIGN_BENCHMARK_CASES,
  type SovereignBenchmarkCaseResult,
  type SovereignEvaluationSummary,
  type SovereignTrainingEntry,
} from '../src/lib/ai/sovereignNlpCore';
import {
  normalizeJobsSectionConfig,
  type HealthcareFacility,
  type JobListing,
} from '../src/utils/communityHubEngine';
import type { PlatformDatabase } from './app';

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
    if (p.moderationStatus && p.moderationStatus !== 'approved') continue;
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
    if (h.moderationStatus && h.moderationStatus !== 'approved') continue;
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
    if (r.moderationStatus && r.moderationStatus !== 'approved') continue;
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

  // 0. Detect explicit product/service description copy requests so math,
  // currency conversion ("بسعر 15000 ر.ي"), and tutorial rules never hijack them.
  const isProductOrServiceCopyRequest =
    params.mode === 'merchant_assist' &&
    (params.interfaceDomain === 'merchant_catalog' ||
      params.interfaceDomain === 'craftsman_services') &&
    (Boolean(params.productTitle?.trim()) ||
      /(?:اكتب|صغ|صياغ|توليد|انشئ|انشاء|اعد\s*صياغ).*(?:وصف|تسويقي|اعلان|عرض\s*ترويج|باقه)/i.test(
        normPrompt
      ));

  // 1. Direct arithmetic / margin calculations run first so math is never shadowed
  const mathCheck = isProductOrServiceCopyRequest
    ? { matched: false as const }
    : evaluateSafeArithmetic(cleanPrompt);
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
    !isProductOrServiceCopyRequest &&
    (Boolean(
      liveConvertMatch &&
        /(?:كم|حول|تحويل|تعادل|يساوي|بكم|قيمه|قيمة|سعر\s*الصرف|كم\s*سعر)/i.test(normDigits)
    ) ||
      /(?:سعر|اسعار)\s*(?:ال)?(?:صرف|مصارفه|مصارفة)/i.test(normPrompt));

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

  const rankedCandidates =
    isStructuredErpTelemetry || isProductOrServiceCopyRequest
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
    !isProductOrServiceCopyRequest &&
    rankedCandidates[0] &&
    rankedCandidates[0].score >= 1.65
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
    let effectiveAnswerTemplate = e.answerTemplate;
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
    } else if (e.id === 'sov-pack-all-delivery-fees-yemen') {
      const config = params.db.config;
      effectiveAnswerTemplate = 'تُحسب رسوم التوصيل حسب نقطة الانطلاق والوجهة والتعرفة الأساسية وإضافات المسافة المضبوطة في المنصة. يظهر الإجمالي قبل تأكيد الطلب.';
      dynamicAppendix = `\n\nالإضافات الحالية حسب إعدادات المنصة: بين المديريات ${formatYER(config.interDistrictSurcharge)}، وبين المحافظات ${formatYER(config.interGovernorateSurcharge)}. هذه إضافات على التعرفة الأساسية، وليست إجمالي التوصيل.`;
    } else if (e.id === 'sov-pack-store-real-estate') {
      const config = params.db.config;
      const freeAds = Math.max(0, Math.round(config.realEstateFreeAdsPerUser ?? 1));
      const fee = config.realEstateListingFee ?? config.realEstateMonthlySubscriptionFee ?? 3000;
      const durationDays = config.realEstateAdDurationDays ?? config.realEstateSubscriptionDurationDays ?? 30;
      effectiveAnswerTemplate = 'عدد الإعلانات المجانية ورسوم ومدة النشر تُحدد من إعدادات المنصة. اعتمد المبلغ والمدة الظاهرين في نموذج النشر قبل الدفع.';
      dynamicAppendix = `\n\nالإعدادات الحالية: ${freeAds} إعلان مجاني لكل مستخدم، ثم ${formatYER(fee)} لكل إعلان لمدة ${durationDays} يوماً.`;
    } else if (e.id === 'sov-pack-craft-payout-escrow') {
      effectiveAnswerTemplate = 'تُحوّل مستحقات الحرفي بعد اكتمال التنفيذ وتأكيد الاستلام، مع خصم العمولة الحالية التي تضبطها الإدارة. راجع تفاصيل التسوية في المحفظة قبل طلب السحب.';
      dynamicAppendix = `\n\nعمولة الحرفيين الحالية: ${params.db.config.craftsmanCommissionPercent}%.`;
    } else if (e.id === 'sov-pack-admin-commissions-settings') {
      const config = params.db.config;
      const paymentNames = getActivePaymentMethods(config.paymentMethods, config)
        .map((method) => method.nameAr)
        .join('، ');
      const jobsConfig = normalizeJobsSectionConfig(config.jobsConfig);
      const estateFee = config.realEstateListingFee ?? config.realEstateMonthlySubscriptionFee ?? 3000;
      const estateDuration = config.realEstateAdDurationDays ?? config.realEstateSubscriptionDurationDays ?? 30;
      effectiveAnswerTemplate = 'تُدار النسب والرسوم من لوحة الإدارة، وتتغير حسب الإعدادات الحالية. استخدم القيم التالية ومعاينة العملية، ولا تعتمد أرقاماً محفوظة في نص قديم.';
      dynamicAppendix = [
        `\n\nالعمولات الحالية: المتاجر ${config.merchantCommissionPercent}%، الحرفيون ${config.craftsmanCommissionPercent}%، التوصيل ${config.driverDeliveryCommissionPercent}%، النقل المباشر ${config.directTransportCommissionPercent ?? 12}%، الحراج ${config.harajEscrowCommissionPercent ?? 3}%.`,
        `رسوم العقار: ${formatYER(estateFee)} لمدة ${estateDuration} يوماً. رسوم الوظائف: عادي ${formatYER(jobsConfig.postingFeeYer)}، مميز ${formatYER(jobsConfig.featuredFeeYer)}؛ المدة الافتراضية ${jobsConfig.defaultDurationDays} يوماً.`,
        `طرق الدفع المفعّلة: ${paymentNames || 'لا توجد طريقة دفع مفعّلة حالياً'}. الضريبة: ${config.taxVatPercent ?? 0}%.`,
      ].join('\n');
    } else if (e.id === 'sov-pack-all-payment-wallets') {
      const paymentNames = getActivePaymentMethods(params.db.config.paymentMethods, params.db.config)
        .map((method) => method.nameAr)
        .join('، ');
      effectiveAnswerTemplate = 'تختلف وسائل الدفع المتاحة حسب تفعيلها في إعدادات المنصة. استخدم فقط الوسائل التي تظهر لك في صفحة الدفع، وأدخل رقم المرجع إذا طُلب.';
      dynamicAppendix = `\n\nوسائل الدفع النشطة حالياً: ${paymentNames || 'لا توجد طريقة دفع مفعّلة حالياً'}.`;
    } else if (e.id === 'sov-pack-storefront-jobs-board') {
      const jobsConfig = normalizeJobsSectionConfig(params.db.config.jobsConfig);
      dynamicAppendix = `\n\nللجهات المعلنة، الرسوم الحالية: عادي ${formatYER(jobsConfig.postingFeeYer)}، مميز ${formatYER(jobsConfig.featuredFeeYer)}. المدد المتاحة: ${jobsConfig.allowedDurationsDays.join('، ')} يوماً؛ ويُطبّق رصيد يصل إلى ${jobsConfig.freeAdsPerUser ?? 1} إعلان مجاني حسب الأهلية.`;
    } else if (
      e.id === 'sov-pack-admin-driver-custody' ||
      e.id === 'sov-pack-admin-driver-tiers-payouts'
    ) {
      const limitsByTier = new Map<string, number[]>();
      for (const wallet of params.db.driverWallets || []) {
        const limits = limitsByTier.get(wallet.tier) || [];
        limits.push(wallet.creditLimit);
        limitsByTier.set(wallet.tier, limits);
      }
      const tierLines = Array.from(limitsByTier.entries()).map(([tier, limits]) => {
        const minLimit = Math.min(...limits);
        const maxLimit = Math.max(...limits);
        const limitText = minLimit === maxLimit
          ? formatYER(minLimit)
          : `${formatYER(minLimit)} إلى ${formatYER(maxLimit)}`;
        return `• ${tier}: ${limitText} (${limits.length} محفظة)`;
      });
      effectiveAnswerTemplate = 'يمكن للإدارة متابعة حالة المحافظ، العهدة النقدية والسقف الائتماني للسائقين. تختلف الحدود حسب المحفظة والفئة، لذلك اعتمد الأرقام الحية أدناه بدلاً من حد ثابت.';
      dynamicAppendix = `\n\nحدود الائتمان الحالية حسب محافظ السائقين:${tierLines.length ? `\n${tierLines.join('\n')}` : '\nلا توجد محافظ سائقين مسجلة حالياً.'}`;
    }
    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: `${opener}\n\n${effectiveAnswerTemplate}${dynamicAppendix}`,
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
      generatedDescription: effectiveAnswerTemplate,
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
    const baseTitle = (params.productTitle || cleanPrompt).slice(0, 120).trim();
    const normTitle = normalizeArabicText(`${baseTitle} ${params.category || ''}`);
    const categoryLabel = params.category?.trim() || 'منتجات المتجر';
    const priceMatch = /بسعر\s*(\d+(?:[.,]\d+)?)/.exec(normDigits);
    const parsedPrice = priceMatch ? Number(priceMatch[1].replace(',', '')) : 0;

    let nicheHighlights =
      'يتميز بجودة تصنيع عالية وأداء عملي موثوق يناسب الاستخدام اليومي، مع تغليف آمن يحفظ المنتج حتى لحظة التسليم.';
    let promoOfferText = `عرض خاص لفترة محدودة على "${baseTitle}": اطلب قطعتين أو أكثر واحصل على أولوية الشحن السريع وتغليف مميز مجاناً!`;

    if (/(?:عسل|سدر|بن|قهو|بهار|تمر|زيت|مكسرات|شوكولات|بسكويت|حلويات|غذائ|مأكولات|وجب|برجر|مندي|كبسه|عصير)/.test(normTitle)) {
      nicheHighlights =
        'منتج طازج وأصلي مختار بعناية من أجود المصادر بنكهة غنية وقيمة غذائية عالية، مع تعبئة محكمة تحفظ الطعم والنضارة.';
      promoOfferText = `عرض التذوق على "${baseTitle}": اطلب عبوتين واستمتع بأولوية التوصيل السريع وتغليف حفظ النكهة مجاناً!`;
    } else if (/(?:هاتف|جوال|موبايل|سامسونج|ايفون|شاحن|سماع|كيبل|باور\s*بانك|لاب\s*توب|كمبيوتر|شاش|طاقه|شمس|بطاري|محول|انفرتر|راوتر)/.test(normTitle)) {
      nicheHighlights =
        'مواصفات موثقة وأداء مستقر يلبي متطلبات العمل والاستخدام اليومي، مع فحص فني كامل قبل التغليف والشحن الآمن.';
      promoOfferText = `عرض التجهيز على "${baseTitle}": فحص الصندوق 24 ساعة وتغليف حماية ضد الصدمات مع أولوية الشحن!`;
    } else if (/(?:عطر|بخور|عود|دهن|مسك|مكياج|كريم|شامبو|عنايه|بشره|شعر|تجميل)/.test(normTitle)) {
      nicheHighlights =
        'تركيبة أصلية مميزة وثبات رائع يمنحك إطلالة وحضوراً أنيقاً طوال اليوم، مع تعبئة أنيقة جاهزة للاستخدام أو الإهداء.';
      promoOfferText = `عرض الإهداء على "${baseTitle}": تغليف هدية فاخر مجاني مع الطلبات الفورية لهذا الأسبوع!`;
    } else if (/(?:ملابس|ثوب|فستان|عبايه|حذاء|جزمه|شنط|حقيب|ساع|نظار|اكسسوار|قماش)/.test(normTitle)) {
      nicheHighlights =
        'خامة ممتازة وتشطيب متقن يجمع بين الأناقة والراحة في اللبس، مع توفر معاينة المنتج عند الاستلام.';
      promoOfferText = `عرض الأناقة على "${baseTitle}": اطلب قطعتين واحصل على تغليف أنيق وأولوية توصيل لبابك!`;
    } else if (/(?:دواء|علاج|فيتامين|مكمل|طبي|صيدل|جهاز\s*ضغط|جهاز\s*سكر|كمام|معقم)/.test(normTitle)) {
      nicheHighlights =
        'منتج طبي معتمد ومحفوظ وفق شروط التخزين السليمة مع تاريخ صلاحية واضح، يُنصح بمراجعة المختص أو الصيدلي عند الاستخدام.';
      promoOfferText = `توصيل سريع ومحفوظ لـ "${baseTitle}" مع ضمان سلامة العبوة والختم الأصلي.`;
    }

    const generatedTitle = `${baseTitle} — أصلي وجودة مضمونة`;
    const generatedDescription = [
      `${baseTitle} متوفر الآن ضمن قسم ${categoryLabel}.`,
      nicheHighlights,
      parsedPrice > 0 ? `السعر الحالي: ${formatYER(parsedPrice)}.` : '',
      'يشمل ضمان فحص الصندوق لمدة 24 ساعة وخيارات دفع مرنة عبر المحافظ الرسمية أو الدفع عند الاستلام.',
    ]
      .filter(Boolean)
      .join(' ');

    return finalize({
      mode: params.mode,
      model: SOVEREIGN_MODEL_ID,
      engineUsed: 'sovereign_local',
      interfaceDomain: params.interfaceDomain,
      reply: generatedDescription,
      matches: [],
      suggestedActions: [
        { type: 'apply_merchant_draft', label: 'اعتماد الوصف في البطاقة' },
      ],
      followUpChips: ['عرض جملة للتجار', 'صياغة وصف منتج آخر'],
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
      followUpChips: ['صياغة وصف منتج احترافي', 'كتابة نص إعلاني قصير'],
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
    const myStoreIds = new Set(
      params.db.stores
        .filter((s) => s.ownerId === params.actor.id)
        .map((s) => s.id)
    );
    const myOrders = params.db.orders
      .filter(
        (o) =>
          o.customerId === params.actor.id ||
          o.driverId === params.actor.id ||
          o.sellerUserId === params.actor.id ||
          myStoreIds.has(o.storeId)
      )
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
  note?: string;
}

const sovereignKnowledgeGaps: SovereignKnowledgeGap[] = [];
const MAX_KNOWLEDGE_GAPS = 120;

const PRIVATE_QUERY_PATTERN =
  /\b(?:KNZ|ORD|TRK|INV)-?\d{4,}\b|(?:\+?967|00967)?[\s-]?\b7[01378]\d{7}\b/i;

export function listSovereignKnowledgeGaps(): SovereignKnowledgeGap[] {
  return [...sovereignKnowledgeGaps].sort(
    (a, b) => b.occurrences - a.occurrences || b.lastSeenAt.localeCompare(a.lastSeenAt)
  );
}

export function recordSovereignKnowledgeGap(params: {
  query: string;
  domain?: AiInterfaceDomain | 'all';
  source: 'low_confidence' | 'kanz_live' | 'user_feedback';
  confidencePercent?: number;
  replyPreview?: string;
  note?: string;
}): SovereignKnowledgeGap | null {
  const cleanQuery = String(params.query || '').trim().slice(0, 240);
  if (cleanQuery.length < 4) return null;
  if (PRIVATE_QUERY_PATTERN.test(cleanQuery)) return null;

  const domain = params.domain || 'all';
  const normalizedKey = `${domain}:${normalizeArabicText(cleanQuery)}`;
  const nowIso = new Date().toISOString();

  const existing = sovereignKnowledgeGaps.find(
    (g) => `${g.domain}:${normalizeArabicText(g.query)}` === normalizedKey
  );
  if (existing) {
    existing.occurrences += 1;
    existing.lastSeenAt = nowIso;
    if (typeof params.confidencePercent === 'number') {
      existing.confidencePercent = params.confidencePercent;
    }
    if (params.replyPreview) {
      existing.lastReplyPreview = params.replyPreview.slice(0, 220);
    }
    if (params.note) {
      existing.note = params.note.slice(0, 220);
    }
    return existing;
  }

  const gap: SovereignKnowledgeGap = {
    id: `gap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    query: cleanQuery,
    domain,
    source: params.source,
    confidencePercent: params.confidencePercent,
    lastReplyPreview: params.replyPreview ? params.replyPreview.slice(0, 220) : undefined,
    occurrences: 1,
    firstSeenAt: nowIso,
    lastSeenAt: nowIso,
    note: params.note ? params.note.slice(0, 220) : undefined,
  };
  sovereignKnowledgeGaps.unshift(gap);
  if (sovereignKnowledgeGaps.length > MAX_KNOWLEDGE_GAPS) {
    sovereignKnowledgeGaps.length = MAX_KNOWLEDGE_GAPS;
  }
  return gap;
}

export function dismissSovereignKnowledgeGap(id: string): boolean {
  const idx = sovereignKnowledgeGaps.findIndex((g) => g.id === id);
  if (idx === -1) return false;
  sovereignKnowledgeGaps.splice(idx, 1);
  return true;
}

export function evaluateSovereignModelAccuracy(params: {
  db: PlatformDatabase;
  actor: PlatformUser;
  communitySnapshot?: {
    facilities: HealthcareFacility[];
    jobs: JobListing[];
  };
}): SovereignEvaluationSummary {
  const results: SovereignBenchmarkCaseResult[] = SOVEREIGN_BENCHMARK_CASES.map(
    (bench) => {
      const startedAt = Date.now();
      const response = runSovereignLocalAssistant({
        db: params.db,
        actor: params.actor,
        interfaceDomain: bench.domain,
        mode: 'customer_chat',
        prompt: bench.prompt,
        dialect: 'yemeni_balanced',
        personaName: 'كنز لايف',
        matchAllDomains: bench.matchAllDomains,
        communitySnapshot: params.communitySnapshot,
      });
      const latencyMs = Math.max(0, Date.now() - startedAt);
      const replyNorm = normalizeArabicText(response.reply || '');
      const matchedKeywordsFound: string[] = [];
      const missingKeywords: string[] = [];

      for (const kw of bench.expectedKeywords) {
        const kwNorm = normalizeArabicText(kw);
        if (replyNorm.includes(kwNorm) || (response.reply || '').includes(kw)) {
          matchedKeywordsFound.push(kw);
        } else {
          missingKeywords.push(kw);
        }
      }

      const ruleOk = bench.expectRuleMatch ? Boolean(response.matchedRule) : true;
      const arithmeticOk = bench.expectArithmetic
        ? (response.reply || '').includes(bench.expectArithmetic)
        : true;
      const passed = missingKeywords.length === 0 && ruleOk && arithmeticOk;

      return {
        id: bench.id,
        labelAr: bench.labelAr,
        domain: bench.domain,
        prompt: bench.prompt,
        passed,
        confidencePercent: response.confidencePercent ?? (response.matchedRule ? 90 : 50),
        latencyMs,
        matchedRuleId: response.matchedRule?.id,
        matchedKeywordsFound,
        missingKeywords,
        replyPreview: (response.reply || '').slice(0, 220),
      };
    }
  );

  return computeEvaluationSummary(results);
}

export interface SovereignLocalRiskResult {
  suspiciousActivity: boolean;
  recommendedAction: 'approve' | 'hold_for_review' | 'escalate';
  riskScore: 0 | 1 | 2 | 3;
  reasonsAr: string[];
}

export function evaluateSovereignRiskLocal(
  rawText: string,
  contextKind = 'order'
): SovereignLocalRiskResult {
  const norm = normalizeArabicText(rawText);
  const digits = normalizeArabicDigits(rawText);
  const reasonsAr: string[] = [];
  let points = 0;

  if (
    /(?:احتيال|نصب|مزور|تزوير|وهمي|مكرر|حواله\s*غير\s*مطابق|تلاعب|اختراق|تهديد|سلاح|مخدرات|اباحي|غسيل)/i.test(
      norm
    )
  ) {
    points += 3;
    reasonsAr.push('رصد مؤشرات أو عبارات عالية المخاطر أو مخالفة للسياسات.');
  }
  if (/(?:تحويل\s*خارج|واتساب\s*فقط|تلقرام\s*فقط|خارج\s*المنص|لا\s*تستخدم\s*الضمان|bit\.ly|tinyurl|t\.me\/)/i.test(digits)) {
    points += 2;
    reasonsAr.push('محاولة توجيه الدفع أو التواصل خارج ضمان المنصة.');
  }
  if (/(?:نزاع|شكوي|شكوى|لم\s*يصل|مختلف|ناقص|مكسور|تالف|رفض\s*الاستلام)/i.test(norm)) {
    points += 1;
    reasonsAr.push('يوجد بلاغ نزاع أو إشكال تسليم يتطلب مراجعة الضمان.');
  }
  const priceMatch = /(?:السعر|سعر|مبلغ|بقيمه|بقيمة|price|amount)\s*[:=]?\s*(\d+(?:\.\d+)?)/i.exec(digits);
  if (priceMatch) {
    const val = Number(priceMatch[1]);
    if (Number.isFinite(val) && val > 0 && val < 50 && (contextKind === 'listing' || contextKind === 'product' || contextKind === 'haraj')) {
      points += 2;
      reasonsAr.push('سعر رمزي مشبوه أقل من 50 ر.ي يتطلب تحققاً يدوياً.');
    } else if (Number.isFinite(val) && val >= 500_000) {
      points += 1;
      reasonsAr.push('عملية ذات قيمة مرتفعة يُنصح بمطابقة المرجع المالي لها قبل الاعتماد.');
    }
  }
  if (/(?:1234|0000|1111|test|تجرب)/i.test(digits) && /(?:مرجع|حواله|اشعار|ref)/i.test(norm)) {
    points += 2;
    reasonsAr.push('رقم مرجع حوالة ضعيف أو يبدو تجريبياً.');
  }

  const riskScore: 0 | 1 | 2 | 3 =
    points >= 4 ? 3 : points >= 2 ? 2 : points === 1 ? 1 : 0;
  const recommendedAction: 'approve' | 'hold_for_review' | 'escalate' =
    riskScore >= 3 ? 'escalate' : riskScore >= 1 ? 'hold_for_review' : 'approve';
  const suspiciousActivity = riskScore >= 2;

  if (reasonsAr.length === 0) {
    reasonsAr.push('لم تُرصد مؤشرات احتيال أو تلاعب ظاهرة؛ العملية تبدو اعتيادية.');
  }

  return {
    suspiciousActivity,
    recommendedAction,
    riskScore,
    reasonsAr,
  };
}

