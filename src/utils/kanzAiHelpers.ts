import type {
  AiAssistantSettings,
  AiPersonaPreset,
  GeminiPrebuiltVoiceName,
  HarajListing,
  ProductItem,
  RealEstateAd,
  StoreVendor,
  VoiceSpeechEngine,
  YemeniDialectRegion,
} from '../types/platform';
import { sanitizeProactiveConfig } from './kanzLiveProactiveEngine';
import { sanitizeHelperCharactersConfig } from './helperCharactersConfig';

export type AiAssistantMode =
  | 'semantic_search'
  | 'customer_chat'
  | 'merchant_assist'
  | 'companion_chat'
  | 'voice_chat'
  | 'image_lookup';

export type AiTargetSection =
  | 'storefront'
  | 'transport'
  | 'haraj'
  | 'real_estate'
  | 'healthcare'
  | 'jobs'
  | 'tracking'
  | 'driver'
  | 'craftsman'
  | 'merchant'
  | 'business'
  | 'medical'
  | 'admin';

export interface AiMatchedItem {
  kind: 'product' | 'store' | 'real_estate' | 'haraj';
  id: string;
  title: string;
  subtitle: string;
  price?: number;
  reason: string;
}

export interface AiActionSuggestion {
  type: 'navigate' | 'inspect_order' | 'open_match' | 'apply_merchant_draft';
  label: string;
  section?: AiTargetSection;
  orderId?: string;
}

export interface AiConversationTurn {
  role: 'user' | 'model';
  text: string;
}

export interface AiImageAttachment {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  data: string;
}

export interface AiAssistantPayload {
  reply: string;
  spokenReply?: string;
  matches: AiMatchedItem[];
  suggestedActions?: AiActionSuggestion[];
  followUpChips?: string[];
  suggestedFilters?: {
    governorate?: string;
    maxBudget?: number;
    section?: 'storefront' | 'real_estate' | 'haraj' | 'transport';
  };
  generatedTitle?: string;
  generatedDescription?: string;
  promoOfferText?: string;
  companionMood?: 'HAPPY' | 'THINKING' | 'SPEAKING' | 'ALERT';
}

const VALID_SECTIONS = new Set<AiTargetSection>([
  'storefront',
  'transport',
  'haraj',
  'real_estate',
  'tracking',
  'driver',
  'craftsman',
  'merchant',
  'business',
  'admin',
]);

const VALID_IMAGE_MIMES = new Set<AiImageAttachment['mimeType']>([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export function sanitizeAiPromptText(raw: unknown, maxLen = 1200): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/javascript:/gi, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeAiConversationHistory(
  raw: unknown,
  maxTurns = 8
): AiConversationTurn[] {
  if (!Array.isArray(raw)) return [];
  const turns: AiConversationTurn[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as { role?: unknown; text?: unknown };
    const role: 'user' | 'model' =
      obj.role === 'model' || obj.role === 'assistant' ? 'model' : 'user';
    const text = sanitizeAiPromptText(obj.text, 700);
    if (text.length > 0) {
      turns.push({ role, text });
    }
  }
  return turns.slice(-maxTurns);
}

export function validateAiImageAttachment(
  rawMime: unknown,
  rawBase64: unknown
): { valid: true; attachment: AiImageAttachment } | { valid: false; error: string } {
  const mime = typeof rawMime === 'string' ? rawMime.trim().toLowerCase() : '';
  if (!VALID_IMAGE_MIMES.has(mime as AiImageAttachment['mimeType'])) {
    return {
      valid: false,
      error: 'نوع الصورة غير مدعوم — يُسمح فقط بصور JPEG أو PNG أو WebP.',
    };
  }
  if (typeof rawBase64 !== 'string') {
    return { valid: false, error: 'بيانات الصورة غير صالحة.' };
  }
  const stripped = rawBase64
    .replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '')
    .replace(/\s+/g, '');
  if (stripped.length < 32 || !/^[A-Za-z0-9+/=]+$/.test(stripped)) {
    return { valid: false, error: 'تنسيق الصورة المرفقة غير صالح.' };
  }
  const approxBytes = Math.floor((stripped.length * 3) / 4);
  if (approxBytes > 2 * 1024 * 1024) {
    return {
      valid: false,
      error: 'حجم الصورة كبير جداً (الحد الأقصى 2 ميجابايت).',
    };
  }
  return {
    valid: true,
    attachment: {
      mimeType: mime as AiImageAttachment['mimeType'],
      data: stripped,
    },
  };
}

export function buildCatalogSummaryForAi(params: {
  stores: StoreVendor[];
  products: ProductItem[];
  realEstateAds: RealEstateAd[];
  harajListings: HarajListing[];
  maxPerGroup?: number;
}): {
  stores: { id: string; name: string; vendorType: string; category: string; governorate: string; district: string; verified: boolean }[];
  products: { id: string; storeId: string; title: string; price: number; category: string; description: string }[];
  realEstate: { id: string; title: string; category: string; listingType: string; price: number; governorate: string; district: string; description: string }[];
  haraj: { id: string; title: string; category: string; condition: string; price: number; governorate: string; district: string }[];
} {
  const limit = Math.max(5, Math.min(60, params.maxPerGroup ?? 30));
  return {
    stores: params.stores.slice(0, limit).map((s) => ({
      id: s.id,
      name: s.name,
      vendorType: s.vendorType,
      category: s.category,
      governorate: s.governorate,
      district: s.district,
      verified: Boolean(s.verified),
    })),
    products: params.products.slice(0, limit * 2).map((p) => ({
      id: p.id,
      storeId: p.storeId,
      title: p.title,
      price: p.price,
      category: p.category,
      description: (p.description || '').slice(0, 120),
    })),
    realEstate: params.realEstateAds
      .filter((a) => a.status === 'active')
      .slice(0, limit)
      .map((a) => ({
        id: a.id,
        title: a.title,
        category: a.category,
        listingType: a.listingType,
        price: a.price,
        governorate: a.governorate,
        district: a.district,
        description: (a.description || '').slice(0, 120),
      })),
    haraj: params.harajListings
      .filter((h) => h.status === 'active')
      .slice(0, limit)
      .map((h) => ({
        id: h.id,
        title: h.title,
        category: h.category,
        condition: h.condition,
        price: h.price,
        governorate: h.governorate,
        district: h.district,
      })),
  };
}

export function parseAiAssistantJson(rawText: string): AiAssistantPayload {
  const trimmed = String(rawText || '').trim();
  const jsonStart = trimmed.indexOf('{');
  const jsonEnd = trimmed.lastIndexOf('}');
  if (jsonStart >= 0 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart, jsonEnd + 1)) as Partial<AiAssistantPayload> & {
        answer?: string;
        recommendedItems?: AiMatchedItem[];
        suggestedDescription?: string;
        promoHeadline?: string;
      };
      const rawMatches = Array.isArray(parsed.matches)
        ? parsed.matches
        : Array.isArray(parsed.recommendedItems)
          ? parsed.recommendedItems
          : [];
      const safeMatches: AiMatchedItem[] = rawMatches
        .filter(
          (m): m is AiMatchedItem =>
            Boolean(m && typeof m.id === 'string' && typeof m.title === 'string')
        )
        .slice(0, 8)
        .map((m) => ({
          kind:
            m.kind === 'store' ||
            m.kind === 'real_estate' ||
            m.kind === 'haraj'
              ? m.kind
              : 'product',
          id: sanitizeAiPromptText(m.id, 64),
          title: sanitizeAiPromptText(m.title, 140),
          subtitle: sanitizeAiPromptText(m.subtitle || '', 160),
          price:
            typeof m.price === 'number' && Number.isFinite(m.price)
              ? Math.round(m.price)
              : undefined,
          reason: sanitizeAiPromptText(m.reason || '', 200),
        }));

      const rawActions = Array.isArray(parsed.suggestedActions)
        ? parsed.suggestedActions
        : [];
      const safeActions: AiActionSuggestion[] = rawActions
        .filter(
          (a): a is AiActionSuggestion =>
            Boolean(a && typeof a.label === 'string' && typeof a.type === 'string')
        )
        .slice(0, 4)
        .map((a) => ({
          type:
            a.type === 'inspect_order' ||
            a.type === 'open_match' ||
            a.type === 'apply_merchant_draft'
              ? a.type
              : 'navigate',
          label: sanitizeAiPromptText(a.label, 80),
          section:
            a.section && VALID_SECTIONS.has(a.section) ? a.section : undefined,
          orderId: a.orderId ? sanitizeAiPromptText(a.orderId, 64) : undefined,
        }));

      const safeFollowUps = Array.isArray(parsed.followUpChips)
        ? parsed.followUpChips
            .filter((c): c is string => typeof c === 'string')
            .map((c) => sanitizeAiPromptText(c, 80))
            .filter(Boolean)
            .slice(0, 3)
        : [];

      const replyRaw = parsed.reply || parsed.answer || trimmed;
      const genDescRaw = parsed.generatedDescription || parsed.suggestedDescription;
      const promoRaw = parsed.promoOfferText || parsed.promoHeadline;

      return {
        reply: sanitizeAiPromptText(replyRaw, 1500) || 'تم التحليل بنجاح.',
        matches: safeMatches,
        suggestedActions: safeActions.length > 0 ? safeActions : undefined,
        followUpChips: safeFollowUps.length > 0 ? safeFollowUps : undefined,
        suggestedFilters: parsed.suggestedFilters
          ? {
              governorate: parsed.suggestedFilters.governorate
                ? sanitizeAiPromptText(parsed.suggestedFilters.governorate, 60)
                : undefined,
              maxBudget:
                typeof parsed.suggestedFilters.maxBudget === 'number' &&
                Number.isFinite(parsed.suggestedFilters.maxBudget)
                  ? Math.round(parsed.suggestedFilters.maxBudget)
                  : undefined,
              section: parsed.suggestedFilters.section,
            }
          : undefined,
        generatedTitle: parsed.generatedTitle
          ? sanitizeAiPromptText(parsed.generatedTitle, 140)
          : undefined,
        generatedDescription: genDescRaw
          ? sanitizeAiPromptText(genDescRaw, 800)
          : undefined,
        promoOfferText: promoRaw
          ? sanitizeAiPromptText(promoRaw, 600)
          : undefined,
      };
    } catch {
      // Fallback to plain text reply
    }
  }

  return {
    reply: sanitizeAiPromptText(trimmed, 1500) || 'عذراً، لم يتمكن المساعد من صياغة الرد.',
    matches: [],
  };
}

export const GEMINI_VOICE_OPTIONS: {
  voiceName: GeminiPrebuiltVoiceName;
  labelAr: string;
  toneSummaryAr: string;
  genderHint: 'male' | 'female';
}[] = [
  {
    voiceName: 'Charon',
    labelAr: 'شارون · وقور دافئ',
    toneSummaryAr: 'صوت رجولي عميق وهادئ مثالي للاستشارات التجارية والضيافة',
    genderHint: 'male',
  },
  {
    voiceName: 'Puck',
    labelAr: 'باك · شبابي نشيط',
    toneSummaryAr: 'صوت رجولي حيوي وسريع الإيقاع مناسب للتوصيل والبحث السريع',
    genderHint: 'male',
  },
  {
    voiceName: 'Fenrir',
    labelAr: 'فنرير · متزن حازم',
    toneSummaryAr: 'صوت رجولي واثق ومباشر مثالي للمتابعة المالية والمخزون',
    genderHint: 'male',
  },
  {
    voiceName: 'Kore',
    labelAr: 'كوري · مشرقة ودودة',
    toneSummaryAr: 'صوت نسائي واضح ودافئ مناسب لخدمة العملاء والعقارات',
    genderHint: 'female',
  },
  {
    voiceName: 'Zephyr',
    labelAr: 'زفير · ناعمة رشيقة',
    toneSummaryAr: 'صوت نسائي متأنٍ ولطيف مناسب للشرح وصياغة الأوصاف',
    genderHint: 'female',
  },
];

export const YEMENI_DIALECT_LABELS: Record<
  YemeniDialectRegion,
  { labelAr: string; regionHint: string; speechStyleHint: string; promptRule: string }
> = {
  sanaani: {
    labelAr: 'اللهجة الصنعانية',
    regionHint: 'صنعاء وأمانة العاصمة',
    speechStyleHint:
      'Lively, warm, crisp everyday Arabic with subtle Sanaani warmth, natural human energy, brisk conversational pace.',
    promptRule:
      'تحدث باللغة العربية بلهجة صنعانية لطيفة ومفهومة للجميع وبجمل قصيرة عملية ومباشرة.',
  },
  adeni: {
    labelAr: 'اللهجة العدنية',
    regionHint: 'عدن والساحل الجنوبي',
    speechStyleHint:
      'Upbeat, friendly, crisp everyday Arabic with subtle Adeni warmth, natural human cadence, brisk pace.',
    promptRule:
      'تحدث باللغة العربية بلهجة عدنية سلسة ومفهومة للجميع وبجمل قصيرة عملية ومباشرة.',
  },
  taizi: {
    labelAr: 'اللهجة التعزية',
    regionHint: 'تعز والمرتفعات الوسطى',
    speechStyleHint:
      'Bright, polite, crisp everyday Arabic with subtle Taizi warmth, natural engaging tone, brisk pace.',
    promptRule:
      'تحدث باللغة العربية بلهجة تعزية مهذبة وواضحة وبجمل قصيرة عملية ومباشرة.',
  },
  hadhrami: {
    labelAr: 'اللهجة الحضرمية',
    regionHint: 'حضرموت والمهرة وشبوة',
    speechStyleHint:
      'Warm, confident, clear everyday Arabic with subtle Hadhrami tone, engaging natural cadence, steady brisk pace.',
    promptRule:
      'تحدث باللغة العربية بلهجة حضرمية متزنة ومفهومة للجميع وبجمل قصيرة عملية ومباشرة.',
  },
  yemeni_balanced: {
    labelAr: 'لهجة يمنية جامعة',
    regionHint: 'عموم محافظات اليمن (22 محافظة)',
    speechStyleHint:
      'Natural, upbeat, crisp modern Arabic, friendly everyday human conversation, lively practical pacing.',
    promptRule:
      'تحدث باللغة العربية بلهجة يمنية بيضاء واضحة لكل أبناء اليمن وبجمل قصيرة مباشرة وحيوية.',
  },
};

export const DEFAULT_AI_PERSONAS: AiPersonaPreset[] = [
  {
    id: 'yemeni-sanaani-hakim',
    name: 'عمّي صالح الصنعاني',
    roleTitle: 'شيخ السوق ومرشد كنز اليمن',
    dialect: 'sanaani',
    voiceName: 'Charon',
    gender: 'male',
    pitch: 0.76,
    ttsStylePrompt:
      'Calm, warm, natural male Arabic voice, relaxed everyday tone, clear Sanaani warmth.',
    systemPromptAddon:
      'شخصيتك شيخ سوق يمني حكيم وسمح من صنعاء؛ رحب بالمستخدم بحرارة وقدم له النصيحة الصادقة بأرقام دقيقة بالريال اليمني.',
    greetingText:
      'حياك الله يا غالي في كنز اليمن! أبشر بعزك، قل لي أيش تدور أو ارفع صورة السلعة وعيوني لك.',
    speechRate: 1.0,
    isBuiltIn: true,
  },
  {
    id: 'yemeni-sanaani-arwa',
    name: 'أروى الصنعانية',
    roleTitle: 'مرشدة الأسر المنتجة والتراث',
    dialect: 'sanaani',
    voiceName: 'Kore',
    gender: 'female',
    pitch: 1.13,
    ttsStylePrompt:
      'Calm, warm, natural female Arabic voice, gentle conversational pacing, clear Sanaani warmth.',
    systemPromptAddon:
      'شخصيتك مرشدة مضيافة من صنعاء تساعد العائلات والأسر المنتجة والمتسوقين في اختيار البن والعسل والمنتجات التراثية.',
    greetingText:
      'يا حيا ومرحبا بكم في كنز اليمن! معكم أروى الصنعانية، قولوا لي أيش تشتوا وابشروا بالخير.',
    speechRate: 1.0,
    isBuiltIn: true,
  },
  {
    id: 'yemeni-adeni-noor',
    name: 'نور العدنية',
    roleTitle: 'مستشارة التسوق والعقارات',
    dialect: 'adeni',
    voiceName: 'Kore',
    gender: 'female',
    pitch: 1.14,
    ttsStylePrompt:
      'Calm, friendly, natural female Arabic voice, smooth relaxed pacing, gentle Adeni warmth.',
    systemPromptAddon:
      'شخصيتك مستشارة ذكية من عدن تتحدث بذوق ولطف عدني، تساعد في مقارنة العروض والعقارات والمتاجر الموثوقة بوضوح.',
    greetingText:
      'يا هلا ومرحبا فيك بكنز اليمن! معك نور العدنية، قل لي ميزانيتك أو طلبك وبأرتب لك أفضل الخيارات عال العال.',
    speechRate: 1.0,
    isBuiltIn: true,
  },
  {
    id: 'yemeni-adeni-karim',
    name: 'كريم العدني',
    roleTitle: 'مستشار الحراج والصفقات السريعة',
    dialect: 'adeni',
    voiceName: 'Puck',
    gender: 'male',
    pitch: 0.87,
    ttsStylePrompt:
      'Calm, friendly, natural male Arabic voice, relaxed everyday pacing, warm Adeni tone.',
    systemPromptAddon:
      'شخصيتك مستشار مبيعات وحراج ذكي من عدن يرشح السلع المضمونة ويشرح خطوات الضمان المالي والمفاوضة بأسلوب عدني لطيف.',
    greetingText:
      'أهلين وسهلين يا غالي! معك كريم من عدن، خلينا نلاقي لك أنسب صفقة بالضمان الكامل دحين.',
    speechRate: 1.0,
    isBuiltIn: true,
  },
  {
    id: 'yemeni-hadhrami-amin',
    name: 'الأمين الحضرمي',
    roleTitle: 'خبير الأمانات والمالية وكنز أعمال',
    dialect: 'hadhrami',
    voiceName: 'Fenrir',
    gender: 'male',
    pitch: 0.82,
    ttsStylePrompt:
      'Calm, steady, natural male Arabic voice, unhurried clear pacing, respectful Hadhrami tone.',
    systemPromptAddon:
      'شخصيتك خبير تجارة وأمانات حضرمي دقيق في الحسابات والضمان المالي والفواتير والمخزون في كنز أعمال.',
    greetingText:
      'حياكم الله في كنز اليمن وبارك الله في رزقكم. أنا الأمين، تحت أمركم في مراجعة الطلبات والفواتير والضمان المالي.',
    speechRate: 0.98,
    isBuiltIn: true,
  },
  {
    id: 'yemeni-hadhrami-amira',
    name: 'أميرة الحضرمية',
    roleTitle: 'مستشارة العسل والمحافظ الموثقة',
    dialect: 'hadhrami',
    voiceName: 'Zephyr',
    gender: 'female',
    pitch: 1.12,
    ttsStylePrompt:
      'Calm, poised, natural female Arabic voice, relaxed gentle pacing, warm Hadhrami tone.',
    systemPromptAddon:
      'شخصيتك مستشارة تجارية حضرمية متزنة تساعد في توثيق الدفع عبر المحافظ اليمنية واختيار العسل الدوعني والمنتجات الأصلية.',
    greetingText:
      'حياكم الله يا الحبيب، معكم أميرة الحضرمية. توكلوا على الله وأبشروا بخيارات موثوقة ومضمونة.',
    speechRate: 0.98,
    isBuiltIn: true,
  },
  {
    id: 'yemeni-taizi-sara',
    name: 'سارة التعزية',
    roleTitle: 'منسقة المتاجر والحرفيين والاستوديو',
    dialect: 'taizi',
    voiceName: 'Zephyr',
    gender: 'female',
    pitch: 1.10,
    ttsStylePrompt:
      'Calm, polite, natural female Arabic voice, clear relaxed pacing, friendly Taizi tone.',
    systemPromptAddon:
      'شخصيتك منسقة ذكية من تعز تهتم بالتفاصيل وجودة الخدمات الحرفية وضمان 14 يوماً وصياغة العروض التسويقية للتجار.',
    greetingText:
      'حيا ومرحبا بكم في كنز اليمن! أنا سارة، جاهزة أساعدكم في اختيار أفضل الحرفيين أو كتابة عروضكم التسويقية.',
    speechRate: 1.0,
    isBuiltIn: true,
  },
  {
    id: 'yemeni-shabab-tariq',
    name: 'طارق التوصيل الذكي',
    roleTitle: 'مساعد الكباتن والنقل المباشر ولايف',
    dialect: 'yemeni_balanced',
    voiceName: 'Puck',
    gender: 'male',
    pitch: 0.92,
    ttsStylePrompt:
      'Calm, friendly, natural male Arabic voice, clear everyday conversational pacing.',
    systemPromptAddon:
      'شخصيتك منسق توصيل ذكي نشيط يتابع الشحنات والنقل المباشر والسقف الائتماني للكباتن ورموز التحقق بسرعة واختصار.',
    greetingText:
      'أهلاً بك يا بطل في كنز اليمن! معك طارق، جاهز نتابع الشحنات والمسارات والطلبات المباشرة أولاً بأول.',
    speechRate: 1.02,
    isBuiltIn: true,
  },
];

export const DEFAULT_AI_ASSISTANT_SETTINGS: AiAssistantSettings = {
  enabled: true,
  activePersonaId: 'yemeni-sanaani-hakim',
  voiceName: 'Charon',
  dialect: 'sanaani',
  autoSpeakReplies: false,
  useServerGeminiTts: true,
  ttsModel: 'gemini-3.8-flash-tts',
  customGreeting: 'أهلاً بك في كنز اليمن، كيف أخدمك اليوم؟',
  personas: DEFAULT_AI_PERSONAS.map((p) => ({ ...p, pitch: 1.0, speechRate: 1.08 })),
  speechEngine: 'gemini_preferred',
  primarySpeechEngine: 'gemini',
  speechEngineOrder: ['gemini', 'azure', 'piper', 'browser'],
  defaultPitch: 1.0,
  defaultRate: 1.08,
};

export const DEFAULT_SPEECH_ENGINE_ORDER: Array<'azure' | 'gemini' | 'piper' | 'browser'> = [
  'gemini',
  'azure',
  'piper',
  'browser',
];

export function sanitizeSpeechEngineOrder(
  incoming?: unknown,
  fallbackEngine?: VoiceSpeechEngine
): Array<'azure' | 'gemini' | 'piper' | 'browser'> {
  const result: Array<'azure' | 'gemini' | 'piper' | 'browser'> = [];
  if (Array.isArray(incoming)) {
    for (const item of incoming) {
      if (
        (item === 'azure' || item === 'gemini' || item === 'piper' || item === 'browser') &&
        !result.includes(item)
      ) {
        result.push(item);
      }
    }
  }

  if (result.length === 0) {
    if (fallbackEngine === 'auto_hybrid') {
      return ['azure', 'gemini', 'piper', 'browser'];
    }
    if (fallbackEngine === 'piper_preferred') {
      return ['piper', 'azure', 'gemini', 'browser'];
    }
    if (fallbackEngine === 'azure_preferred') {
      return ['azure', 'piper', 'gemini', 'browser'];
    }
    return ['gemini', 'azure', 'piper', 'browser'];
  }

  const all: Array<'azure' | 'gemini' | 'piper' | 'browser'> = [
    'gemini',
    'azure',
    'piper',
    'browser',
  ];
  for (const item of all) {
    if (!result.includes(item)) {
      result.push(item);
    }
  }

  return result;
}

export function inferSpeechEngineMode(
  order: Array<'azure' | 'gemini' | 'piper' | 'browser'>
): VoiceSpeechEngine {
  const [first, second] = order;
  if (first === 'azure' && second === 'gemini') return 'auto_hybrid';
  if (first === 'azure' && second === 'piper') return 'azure_preferred';
  if (first === 'gemini' && second === 'azure') return 'gemini_preferred';
  if (first === 'piper') return 'piper_preferred';
  return 'custom_order';
}

export function resolveSpeechEngineOrder(
  settings?: Partial<AiAssistantSettings> | null
): Array<'azure' | 'gemini' | 'piper'> {
  const fullOrder = sanitizeSpeechEngineOrder(
    settings?.speechEngineOrder,
    settings?.speechEngine
  );
  return fullOrder.filter(
    (e): e is 'azure' | 'gemini' | 'piper' => e === 'azure' || e === 'gemini' || e === 'piper'
  );
}

const VALID_VOICES = new Set<GeminiPrebuiltVoiceName>([
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Zephyr',
]);

const VALID_DIALECTS = new Set<YemeniDialectRegion>([
  'sanaani',
  'adeni',
  'taizi',
  'hadhrami',
  'yemeni_balanced',
]);

const FEMALE_VOICES = new Set<GeminiPrebuiltVoiceName>(['Kore', 'Zephyr']);
const MALE_VOICES = new Set<GeminiPrebuiltVoiceName>(['Charon', 'Fenrir', 'Puck']);

export function sanitizeAiPersonaPreset(
  raw: unknown,
  fallbackIndex = 0
): AiPersonaPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<AiPersonaPreset>;
  const name = sanitizeAiPromptText(obj.name, 60);
  if (!name) return null;
  const id =
    sanitizeAiPromptText(obj.id, 64).replace(/[^a-zA-Z0-9_-]/g, '') ||
    `custom-persona-${fallbackIndex + 1}`;
  const dialect: YemeniDialectRegion =
    obj.dialect && VALID_DIALECTS.has(obj.dialect)
      ? obj.dialect
      : 'yemeni_balanced';
  const voiceName: GeminiPrebuiltVoiceName =
    obj.voiceName && VALID_VOICES.has(obj.voiceName) ? obj.voiceName : 'Charon';
  const gender: 'male' | 'female' =
    obj.gender === 'female' || obj.gender === 'male'
      ? obj.gender
      : FEMALE_VOICES.has(voiceName)
        ? 'female'
        : 'male';
  const pitch =
    typeof obj.pitch === 'number' && Number.isFinite(obj.pitch)
      ? Math.min(1.4, Math.max(0.6, Number(obj.pitch.toFixed(2))))
      : gender === 'female'
        ? 1.14
        : 0.78;
  const roleTitle =
    sanitizeAiPromptText(obj.roleTitle, 80) || 'مرشد ذكي في كنز اليمن';
  const ttsStylePrompt =
    sanitizeAiPromptText(obj.ttsStylePrompt, 260) ||
    YEMENI_DIALECT_LABELS[dialect].speechStyleHint;
  const systemPromptAddon =
    sanitizeAiPromptText(obj.systemPromptAddon, 320) ||
    YEMENI_DIALECT_LABELS[dialect].promptRule;
  const greetingText =
    sanitizeAiPromptText(obj.greetingText, 240) ||
    'حياك الله في كنز اليمن! كيف أقدر أساعدك اليوم؟';
  const speechRate =
    typeof obj.speechRate === 'number' && Number.isFinite(obj.speechRate)
      ? Math.min(1.35, Math.max(0.7, Number(obj.speechRate.toFixed(2))))
      : 1.0;

  return {
    id,
    name,
    roleTitle,
    dialect,
    voiceName,
    gender,
    pitch,
    ttsStylePrompt,
    systemPromptAddon,
    greetingText,
    speechRate,
    isBuiltIn: Boolean(obj.isBuiltIn),
  };
}

export function repairAndUpgradeAiAssistantSettings(
  raw?: Partial<AiAssistantSettings> | null
): {
  settings: AiAssistantSettings;
  repairedCount: number;
  addedBuiltInsCount: number;
} {
  const base = DEFAULT_AI_ASSISTANT_SETTINGS;
  const builtInMap = new Map(DEFAULT_AI_PERSONAS.map((p) => [p.id, p]));
  const incomingRaw = Array.isArray(raw?.personas) ? raw.personas : [];
  const sanitizedIncoming = incomingRaw
    .map((p, idx) => sanitizeAiPersonaPreset(p, idx))
    .filter((p): p is AiPersonaPreset => Boolean(p))
    .slice(0, 20);

  let repairedCount = 0;
  let addedBuiltInsCount = 0;

  const repairedList: AiPersonaPreset[] = [];
  const seenIds = new Set<string>();
  const dialectHealedIds = new Set<string>();

  for (const p of sanitizedIncoming) {
    seenIds.add(p.id);
    const canonical = builtInMap.get(p.id);
    if (!canonical) {
      // Custom persona: fix gender/voice/pitch drift only if contradictory
      let nextVoice = p.voiceName;
      let nextPitch = p.pitch ?? 1.0;
      let changed = false;
      if (p.gender === 'female' && !FEMALE_VOICES.has(nextVoice)) {
        nextVoice = 'Kore';
        changed = true;
      } else if (p.gender === 'male' && !MALE_VOICES.has(nextVoice)) {
        nextVoice = 'Charon';
        changed = true;
      }
      if (p.gender === 'female' && nextPitch < 1.0) {
        nextPitch = 1.14;
        changed = true;
      } else if (p.gender === 'male' && nextPitch > 1.0) {
        nextPitch = 0.82;
        changed = true;
      }
      if (changed) repairedCount += 1;
      repairedList.push({ ...p, voiceName: nextVoice, pitch: nextPitch });
      continue;
    }

    // Built-in persona: repair dialect/prompt/pitch/rate/name corruption while preserving benign style adjustments
    let next = { ...p, isBuiltIn: true };
    let changed = false;

    if (next.dialect !== canonical.dialect) {
      next.dialect = canonical.dialect;
      next.ttsStylePrompt = canonical.ttsStylePrompt;
      next.systemPromptAddon = canonical.systemPromptAddon;
      dialectHealedIds.add(canonical.id);
      changed = true;
    }
    if (canonical.id === 'yemeni-adeni-noor' && next.name === 'نور') {
      next.name = canonical.name;
      next.greetingText = canonical.greetingText;
      changed = true;
    }
    if (next.gender !== canonical.gender) {
      next.gender = canonical.gender;
      changed = true;
    }
    if (
      (next.gender === 'female' && !FEMALE_VOICES.has(next.voiceName)) ||
      (next.gender === 'male' && !MALE_VOICES.has(next.voiceName))
    ) {
      next.voiceName = canonical.voiceName;
      changed = true;
    }
    if (
      typeof next.pitch !== 'number' ||
      (next.gender === 'female' && (next.pitch < 1.02 || next.pitch > 1.28)) ||
      (next.gender === 'male' && (next.pitch < 0.7 || next.pitch > 0.98)) ||
      (canonical.id === 'yemeni-shabab-tariq' && next.pitch < 0.85)
    ) {
      next.pitch = canonical.pitch;
      changed = true;
    }
    if (typeof next.speechRate !== 'number' || next.speechRate < 0.85 || next.speechRate > 1.22) {
      next.speechRate = canonical.speechRate;
      changed = true;
    }
    if (changed) repairedCount += 1;
    repairedList.push(next);
  }

  // Merge any newly upgraded built-in personas in canonical order without duplicating
  for (const canonical of DEFAULT_AI_PERSONAS) {
    if (!seenIds.has(canonical.id)) {
      repairedList.push({ ...canonical });
      seenIds.add(canonical.id);
      addedBuiltInsCount += 1;
    }
  }

  const requestedPersonaId =
    typeof raw?.activePersonaId === 'string'
      ? sanitizeAiPromptText(raw.activePersonaId, 64)
      : '';
  const activePersona =
    repairedList.find((p) => p.id === requestedPersonaId) || repairedList[0];

  const topVoice =
    raw?.voiceName && VALID_VOICES.has(raw.voiceName)
      ? raw.voiceName
      : activePersona.voiceName;
  const resolvedVoice: GeminiPrebuiltVoiceName = topVoice;

  // Heal dialect when the active built-in persona itself had drifted; otherwise respect valid admin selection
  const resolvedDialect: YemeniDialectRegion =
    dialectHealedIds.has(activePersona.id)
      ? activePersona.dialect
      : raw?.dialect && VALID_DIALECTS.has(raw.dialect)
        ? raw.dialect
        : activePersona.dialect;

  const rawRate = raw?.defaultRate;
  const resolvedRate =
    typeof rawRate === 'number' && Number.isFinite(rawRate) && rawRate >= 0.85 && rawRate <= 1.35
      ? Number(rawRate.toFixed(2))
      : activePersona.speechRate ?? 1.08;
  if (typeof rawRate === 'number' && Math.abs(resolvedRate - rawRate) > 0.01) {
    repairedCount += 1;
  }

  const rawPitch = raw?.defaultPitch;
  const resolvedPitch =
    typeof rawPitch === 'number' && Number.isFinite(rawPitch)
      ? Math.min(1.4, Math.max(0.6, Number(rawPitch.toFixed(2))))
      : activePersona.pitch ?? 1.0;

  return {
    repairedCount,
    addedBuiltInsCount,
    settings: {
      enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : base.enabled,
      activePersonaId: activePersona.id,
      voiceName: resolvedVoice,
      dialect: resolvedDialect,
      autoSpeakReplies:
        typeof raw?.autoSpeakReplies === 'boolean'
          ? raw.autoSpeakReplies
          : base.autoSpeakReplies,
      useServerGeminiTts:
        typeof raw?.useServerGeminiTts === 'boolean'
          ? raw.useServerGeminiTts
          : base.useServerGeminiTts,
      ttsModel:
        raw?.ttsModel === 'gemini-3.8-flash-lite-tts'
          ? 'gemini-3.8-flash-lite-tts'
          : 'gemini-3.8-flash-tts',
      customGreeting: (() => {
        const cleanGreeting = sanitizeAiPromptText(raw?.customGreeting, 240);
        return cleanGreeting &&
          !(activePersona.id === 'yemeni-adeni-noor' && cleanGreeting.includes('معك نور،'))
          ? cleanGreeting
          : activePersona.greetingText;
      })(),
      personas: repairedList,
      speechEngine: (() => {
        const val = raw?.speechEngine;
        if (
          val === 'auto_hybrid' ||
          val === 'azure_preferred' ||
          val === 'gemini_preferred' ||
          val === 'piper_preferred' ||
          val === 'custom_order' ||
          val === 'native_neural' ||
          val === 'dsp_acoustic' ||
          val === 'lahgtna_omnivoice'
        ) {
          return val;
        }
        return 'gemini_preferred';
      })(),
      primarySpeechEngine:
        raw?.primarySpeechEngine === 'azure' ||
        raw?.primarySpeechEngine === 'gemini' ||
        raw?.primarySpeechEngine === 'piper' ||
        raw?.primarySpeechEngine === 'browser'
          ? raw.primarySpeechEngine
          : (raw?.speechEngineOrder?.[0] as any) || 'gemini',
      speechEngineOrder: sanitizeSpeechEngineOrder(raw?.speechEngineOrder, raw?.speechEngine),
      defaultPitch: resolvedPitch,
      defaultRate: resolvedRate,
      proactiveConfig: sanitizeProactiveConfig(raw?.proactiveConfig),
      helperCharactersConfig: sanitizeHelperCharactersConfig(raw?.helperCharactersConfig),
    },
  };
}

export function mergeAiAssistantSettings(
  raw?: Partial<AiAssistantSettings> | null
): AiAssistantSettings {
  const base = DEFAULT_AI_ASSISTANT_SETTINGS;
  const incomingPersonas = Array.isArray(raw?.personas)
    ? raw.personas
        .map((p, idx) => sanitizeAiPersonaPreset(p, idx))
        .filter((p): p is AiPersonaPreset => Boolean(p))
        .slice(0, 20)
    : [];
  const personas =
    incomingPersonas.length > 0
      ? incomingPersonas
      : base.personas.map((p) => ({ ...p }));

  const requestedPersonaId =
    typeof raw?.activePersonaId === 'string'
      ? sanitizeAiPromptText(raw.activePersonaId, 64)
      : '';
  const activePersona =
    personas.find((p) => p.id === requestedPersonaId) || personas[0];

  const voiceName: GeminiPrebuiltVoiceName =
    raw?.voiceName && VALID_VOICES.has(raw.voiceName)
      ? raw.voiceName
      : activePersona.voiceName;
  const dialect: YemeniDialectRegion =
    raw?.dialect && VALID_DIALECTS.has(raw.dialect)
      ? raw.dialect
      : activePersona.dialect;

  return {
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : base.enabled,
    activePersonaId: activePersona.id,
    voiceName,
    dialect,
    autoSpeakReplies:
      typeof raw?.autoSpeakReplies === 'boolean'
        ? raw.autoSpeakReplies
        : base.autoSpeakReplies,
    useServerGeminiTts:
      typeof raw?.useServerGeminiTts === 'boolean'
        ? raw.useServerGeminiTts
        : base.useServerGeminiTts,
    ttsModel:
      raw?.ttsModel === 'gemini-3.8-flash-lite-tts'
        ? 'gemini-3.8-flash-lite-tts'
        : 'gemini-3.8-flash-tts',
    customGreeting:
      sanitizeAiPromptText(raw?.customGreeting, 240) ||
      activePersona.greetingText,
    personas,
    speechEngine: (() => {
      const val = raw?.speechEngine;
      if (
        val === 'auto_hybrid' ||
        val === 'azure_preferred' ||
        val === 'gemini_preferred' ||
        val === 'piper_preferred' ||
        val === 'custom_order' ||
        val === 'native_neural' ||
        val === 'dsp_acoustic' ||
        val === 'lahgtna_omnivoice'
      ) {
        return val;
      }
      return 'gemini_preferred';
    })(),
    primarySpeechEngine:
      raw?.primarySpeechEngine === 'azure' ||
      raw?.primarySpeechEngine === 'gemini' ||
      raw?.primarySpeechEngine === 'piper' ||
      raw?.primarySpeechEngine === 'browser'
        ? raw.primarySpeechEngine
        : (raw?.speechEngineOrder?.[0] as any) || 'gemini',
    speechEngineOrder: sanitizeSpeechEngineOrder(raw?.speechEngineOrder, raw?.speechEngine),
    defaultPitch:
      typeof raw?.defaultPitch === 'number' && Number.isFinite(raw.defaultPitch)
        ? Math.min(1.4, Math.max(0.6, Number(raw.defaultPitch.toFixed(2))))
        : activePersona.pitch ?? 0.85,
    defaultRate:
      typeof raw?.defaultRate === 'number' && Number.isFinite(raw.defaultRate)
        ? Math.min(1.35, Math.max(0.7, Number(raw.defaultRate.toFixed(2))))
        : activePersona.speechRate ?? 1.0,
    proactiveConfig: sanitizeProactiveConfig(raw?.proactiveConfig),
    helperCharactersConfig: sanitizeHelperCharactersConfig(raw?.helperCharactersConfig),
  };
}

export function sanitizeAiAssistantSettingsInput(
  incoming: Partial<AiAssistantSettings> | undefined,
  existing?: AiAssistantSettings
): AiAssistantSettings {
  const baseline = mergeAiAssistantSettings(existing);
  if (!incoming || typeof incoming !== 'object') return baseline;
  return mergeAiAssistantSettings({
    ...baseline,
    ...incoming,
    personas: Array.isArray(incoming.personas)
      ? incoming.personas
      : baseline.personas,
  });
}

export function resolveActiveAiPersona(
  settings?: AiAssistantSettings | null,
  overridePersonaId?: string
): {
  settings: AiAssistantSettings;
  persona: AiPersonaPreset;
  voiceName: GeminiPrebuiltVoiceName;
  dialect: YemeniDialectRegion;
} {
  const merged = mergeAiAssistantSettings(settings);
  const byOverride = overridePersonaId
    ? merged.personas.find((p) => p.id === overridePersonaId)
    : undefined;
  const persona =
    byOverride ||
    merged.personas.find((p) => p.id === merged.activePersonaId) ||
    merged.personas[0];

  return {
    settings: merged,
    persona,
    voiceName: byOverride ? byOverride.voiceName : merged.voiceName,
    dialect: byOverride ? byOverride.dialect : merged.dialect,
  };
}

export function buildTtsStyleDirective(params: {
  dialect: YemeniDialectRegion;
  personaStylePrompt?: string;
}): string {
  const dialectRule = YEMENI_DIALECT_LABELS[params.dialect];
  const customStyle = sanitizeAiPromptText(params.personaStylePrompt, 260);
  const arabicOnlyPrefix =
    'Speak strictly in Arabic only (تحدث باللغة العربية فقط بدون كلمات إنجليزية).';
  if (customStyle) {
    const mentionsDialect =
      /sanaani|adeni|taizi|hadhrami|yemeni|صنعان|عدن|تعز|حضرم/i.test(customStyle);
    const dialectContext = mentionsDialect
      ? ''
      : ` ${dialectRule.speechStyleHint}`;
    return `${arabicOnlyPrefix}${dialectContext} Natural, engaging, crisp everyday delivery: ${customStyle}`;
  }
  return `${arabicOnlyPrefix} ${dialectRule.speechStyleHint}`;
}

export function buildGenderMatchedTtsStyle(params: {
  voiceName: GeminiPrebuiltVoiceName;
  dialect: YemeniDialectRegion;
  personaGender?: 'male' | 'female';
  personaStylePrompt?: string;
  section?: string;
}): string {
  const voiceIsFemale = FEMALE_VOICES.has(params.voiceName);
  const expectedGender: 'male' | 'female' = voiceIsFemale ? 'female' : 'male';
  const dialectLabel =
    params.dialect === 'sanaani'
      ? 'Sanaani'
      : params.dialect === 'adeni'
        ? 'Adeni'
        : params.dialect === 'taizi'
          ? 'Taizi'
          : params.dialect === 'hadhrami'
            ? 'Hadhrami'
            : 'everyday Yemeni';

  // If the requested voice matches the active persona's gender and no section override demands neutral delivery, reuse the persona style
  if (
    params.personaGender === expectedGender &&
    params.personaStylePrompt &&
    !params.section
  ) {
    return buildTtsStyleDirective({
      dialect: params.dialect,
      personaStylePrompt: params.personaStylePrompt,
    });
  }

  // Section-tailored, lively, crisp, natural human speech across ALL 17 sections (zero sleepy boredom or gender mismatch)
  if (params.section === 'jobs' || params.section === 'admin' || params.section === 'pending') {
    return buildTtsStyleDirective({
      dialect: params.dialect,
      personaStylePrompt: voiceIsFemale
        ? 'Confident, bright, practical female career advisor, crisp natural Arabic, brisk friendly pacing.'
        : 'Confident, clear, practical male advisor, crisp natural Arabic, brisk friendly pacing.',
    });
  }
  if (params.section === 'healthcare' || params.section === 'medical' || params.section === 'doctor') {
    return buildTtsStyleDirective({
      dialect: params.dialect,
      personaStylePrompt: voiceIsFemale
        ? 'Warm, reassuring, clear female medical coordinator, natural everyday Arabic, crisp steady pacing.'
        : 'Warm, reassuring, clear male medical coordinator, natural everyday Arabic, crisp steady pacing.',
    });
  }
  if (params.section === 'tracking' || params.section === 'driver' || params.section === 'transport') {
    return buildTtsStyleDirective({
      dialect: params.dialect,
      personaStylePrompt: voiceIsFemale
        ? 'Upbeat, efficient, friendly female assistant, crisp natural Arabic, energetic practical pacing.'
        : 'Upbeat, efficient, friendly male assistant, crisp natural Arabic, energetic practical pacing.',
    });
  }
  if (params.section === 'haraj') {
    return buildTtsStyleDirective({
      dialect: params.dialect,
      personaStylePrompt: voiceIsFemale
        ? 'Lively, trustworthy, sharp female marketplace host, natural everyday Arabic, brisk friendly pacing.'
        : 'Lively, trustworthy, sharp male marketplace host, natural everyday Arabic, brisk friendly pacing.',
    });
  }
  if (params.section === 'real_estate') {
    return buildTtsStyleDirective({
      dialect: params.dialect,
      personaStylePrompt: voiceIsFemale
        ? 'Sharp, warm, articulate female real estate advisor, natural conversational Arabic, confident brisk pacing.'
        : 'Sharp, warm, articulate male real estate advisor, natural conversational Arabic, confident brisk pacing.',
    });
  }
  if (params.section === 'merchant' || params.section === 'business') {
    return buildTtsStyleDirective({
      dialect: params.dialect,
      personaStylePrompt: voiceIsFemale
        ? 'Practical, confident, crisp female business advisor, clear modern Arabic, brisk friendly pacing.'
        : 'Practical, confident, crisp male business advisor, clear modern Arabic, brisk friendly pacing.',
    });
  }
  if (params.section === 'craftsman') {
    return buildTtsStyleDirective({
      dialect: params.dialect,
      personaStylePrompt: voiceIsFemale
        ? 'Friendly, upbeat, practical female maintenance coordinator, natural Arabic, crisp pacing.'
        : 'Friendly, upbeat, practical male maintenance coordinator, natural Arabic, crisp pacing.',
    });
  }
  if (params.section === 'easy_mode' || params.section === 'auth' || params.section === 'storefront') {
    return buildTtsStyleDirective({
      dialect: params.dialect,
      personaStylePrompt: voiceIsFemale
        ? 'Welcoming, upbeat, clear female Arabic guide, natural human warmth, brisk everyday speech.'
        : 'Welcoming, upbeat, clear male Arabic guide, natural human warmth, brisk everyday speech.',
    });
  }

  return buildTtsStyleDirective({
    dialect: params.dialect,
    personaStylePrompt: voiceIsFemale
      ? `Bright, natural, engaging female Arabic voice, conversational ${dialectLabel} warmth, crisp brisk pacing.`
      : `Bright, natural, engaging male Arabic voice, conversational ${dialectLabel} warmth, crisp brisk pacing.`,
  });
}

export function splitArabicTextForTts(
  rawText: unknown,
  maxChunkChars = 180
): string[] {
  const clean = sanitizeAiPromptText(rawText, 650)
    .replace(/[«»""]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length < 2) return [];
  const cap = Math.max(60, Math.min(200, maxChunkChars));
  if (clean.length <= cap) return [clean];

  const clauses = clean
    .split(/(?<=[.!؟،:\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  const pushWordSplit = (segment: string) => {
    const words = segment.split(/\s+/).filter(Boolean);
    let buf = '';
    for (const w of words) {
      if (w.length > cap) {
        if (buf) {
          chunks.push(buf);
          buf = '';
        }
        for (let i = 0; i < w.length && chunks.length < 4; i += cap) {
          chunks.push(w.slice(i, i + cap));
        }
        continue;
      }
      const next = buf ? `${buf} ${w}` : w;
      if (next.length > cap) {
        if (buf) chunks.push(buf);
        buf = w;
      } else {
        buf = next;
      }
    }
    if (buf) chunks.push(buf);
  };

  for (const clause of clauses) {
    if (clause.length > cap) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      pushWordSplit(clause);
      continue;
    }
    const candidate = current ? `${current} ${clause}` : clause;
    if (candidate.length > cap) {
      if (current) chunks.push(current);
      current = clause;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);

  return chunks.slice(0, 4);
}
