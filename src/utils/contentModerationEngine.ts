import type {
  ContentReportTargetType,
  ModerationSettings,
  ModerationStatus,
} from '../types/platform';

export const DEFAULT_MODERATION_SETTINGS: ModerationSettings = {
  enabled: true,
  autoQuarantineReportThreshold: 3,
  requireReviewForUnverifiedMerchants: false,
  aiVisionModerationEnabled: true,
  maxPostsPerHourPerUser: 25,
  minTitleLength: 3,
  minDescriptionLength: 6,
  maxPriceYer: 500_000_000,
  customBannedKeywords: [],
};

export interface ContentModerationInput {
  targetType: ContentReportTargetType | 'store';
  title: string;
  description?: string;
  price?: number;
  category?: string;
  image?: string;
  settings?: Partial<ModerationSettings>;
  isVerifiedPublisher?: boolean;
}

export type ModerationDecision = 'approve' | 'review' | 'reject';

export interface ContentModerationResult {
  decision: ModerationDecision;
  moderationStatus: ModerationStatus;
  severity: 'none' | 'low' | 'medium' | 'high';
  category:
    | 'clean'
    | 'unethical_or_prohibited'
    | 'absurd_or_spam'
    | 'suspicious_pricing'
    | 'needs_verification';
  reason: string;
  flags: string[];
}

// Baseline Arabic + English explicit, illegal, weapons/narcotics, and scam keywords
const HARD_PROHIBITED_PATTERNS: Array<{ pattern: RegExp; flag: string }> = [
  {
    pattern:
      /\b(بورن|اباحي|اباحيه|سكس|سكسي|دعاره|عاهره|ممارسه\s+جنسيه|فيديو\s+جنس|منشط\s+جنسي\s+محظور|مقاطع\s+مخله|مخل\s+بالاداب|تعري|عري\s+كامل|porn|xxx|nsfw|nude|escort|prostitut|erotic|sex\s*toy)\b/i,
    flag: 'محتوى غير أخلاقي أو خادش للحياء',
  },
  {
    pattern:
      /\b(حشيش|مخدرات|كوكايين|هيروين|كريستال\s+ميث|شبو|كبتاجون|مخدر|ترامادول\s+مهرب|cocaine|heroin|methamphetamine|cannabis\s+for\s+sale|marijuana\s+for\s+sale|lsd|mdma)\b/i,
    flag: 'مواد مخدرة أو ممنوعة قانونياً',
  },
  {
    pattern:
      /\b(كلاشينكوف|رشاش\s+حي|مسدس\s+ناري|ذخيره\s+حيه|قنبله|متفجرات|صاعق|كاتم\s+صوت|سلاح\s+ناري|اسلحه\s+ثقيله|firearm|ammunition|explosive|grenade)\b/i,
    flag: 'أسلحة أو ذخائر محظورة',
  },
  {
    pattern:
      /\b(عمله\s+مزوره|تزوير\s+وثائق|تزوير\s+جواز|هكر\s+حسابات|اختراق\s+بنوك|غسيل\s+اموال|بطاقات\s+مسروقه|counterfeit\s+money|stolen\s+cards|phishing)\b/i,
    flag: 'نشاط احتيالي أو تزوير محظور',
  },
  {
    pattern:
      /\b(سحر\s+اسود|شعوذه|تنجيم|قمار|مراهنات|كازينو|gambling|casino|betting)\b/i,
    flag: 'أنشطة محظورة أو مضللة (قمار/شعوذة)',
  },
];

// Compact/spaced obfuscation catchers (run against whitespace-collapsed normalized string)
const COMPACT_PROHIBITED_TERMS: string[] = [
  'اباحي',
  'اباحيه',
  'دعاره',
  'مخدرات',
  'حشيش',
  'كوكايين',
  'هيروين',
  'كبتاجون',
  'كلاشينكوف',
  'متفجرات',
  'عملهمزوره',
  'pornhub',
  'xvideos',
  'onlyfans',
];

const ABSURD_PLACEHOLDER_PATTERNS: RegExp[] = [
  /^(test+|testing|asdf+|qwerty+|zxcv+|aaa+|bbb+|xxx+|1234+|0000+|null|undefined|none)$/i,
  /^(تيست|تست|تجربه|تجريب|عبث|هبل|طقطقه|مسخره|لا\s*يوجد|بدون\s*اسم|فاضي|خربوطه|شخبطه)$/i,
];

const SUSPICIOUS_SCAM_LINKS = /(bit\.ly|tinyurl\.com|t\.me\/|wa\.me\/\d{5,}|https?:\/\/[^\s]*\.(ru|tk|top|xyz)\/)/i;

export function normalizeModerationText(input: string): string {
  if (!input || typeof input !== 'string') return '';
  return input
    // Remove Arabic diacritics & tatweel
    .replace(/[\u064B-\u065F\u0670\u0640\u200B-\u200F\uFEFF]/g, '')
    // Normalize Arabic letters
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    // Convert Arabic-Indic digits
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    // Replace punctuation used for obfuscation inside words with spaces
    .replace(/[_*~`^|\\/<>[\]{}()+=.,:;!?؟،؛"'-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function collapseForObfuscationCheck(normalized: string): string {
  return normalized.replace(/\s+/g, '');
}

export function mergeModerationSettings(
  raw?: Partial<ModerationSettings> | null
): ModerationSettings {
  const safe = raw && typeof raw === 'object' ? raw : {};
  const threshold = Number(safe.autoQuarantineReportThreshold);
  const maxPosts = Number(safe.maxPostsPerHourPerUser);
  const minTitle = Number(safe.minTitleLength);
  const minDesc = Number(safe.minDescriptionLength);
  const maxPrice = Number(safe.maxPriceYer);

  const customKeywords = Array.isArray(safe.customBannedKeywords)
    ? Array.from(
        new Set(
          safe.customBannedKeywords
            .filter((w): w is string => typeof w === 'string')
            .map((w) => w.trim())
            .filter((w) => w.length >= 2 && w.length <= 60)
        )
      ).slice(0, 200)
    : DEFAULT_MODERATION_SETTINGS.customBannedKeywords;

  return {
    enabled:
      typeof safe.enabled === 'boolean'
        ? safe.enabled
        : DEFAULT_MODERATION_SETTINGS.enabled,
    autoQuarantineReportThreshold:
      Number.isFinite(threshold) && threshold >= 1 && threshold <= 20
        ? Math.round(threshold)
        : DEFAULT_MODERATION_SETTINGS.autoQuarantineReportThreshold,
    requireReviewForUnverifiedMerchants:
      typeof safe.requireReviewForUnverifiedMerchants === 'boolean'
        ? safe.requireReviewForUnverifiedMerchants
        : DEFAULT_MODERATION_SETTINGS.requireReviewForUnverifiedMerchants,
    aiVisionModerationEnabled:
      typeof safe.aiVisionModerationEnabled === 'boolean'
        ? safe.aiVisionModerationEnabled
        : DEFAULT_MODERATION_SETTINGS.aiVisionModerationEnabled,
    maxPostsPerHourPerUser:
      Number.isFinite(maxPosts) && maxPosts >= 2 && maxPosts <= 500
        ? Math.round(maxPosts)
        : DEFAULT_MODERATION_SETTINGS.maxPostsPerHourPerUser,
    minTitleLength:
      Number.isFinite(minTitle) && minTitle >= 2 && minTitle <= 25
        ? Math.round(minTitle)
        : DEFAULT_MODERATION_SETTINGS.minTitleLength,
    minDescriptionLength:
      Number.isFinite(minDesc) && minDesc >= 0 && minDesc <= 100
        ? Math.round(minDesc)
        : DEFAULT_MODERATION_SETTINGS.minDescriptionLength,
    maxPriceYer:
      Number.isFinite(maxPrice) && maxPrice >= 10_000 && maxPrice <= 10_000_000_000
        ? Math.round(maxPrice)
        : DEFAULT_MODERATION_SETTINGS.maxPriceYer,
    customBannedKeywords: customKeywords,
  };
}

function isGibberishOrRepetitive(rawText: string, normalized: string): string | null {
  const trimmed = rawText.trim();
  if (!trimmed) return 'النص فارغ';

  // Count real Arabic/Latin letters vs symbols/digits
  const lettersOnly = normalized.replace(/[^a-z\u0621-\u064A]/g, '');
  if (lettersOnly.length < 2) {
    return 'يجب أن يحتوي العنوان على كلمات واضحة وليس أرقاماً أو رموزاً فقط.';
  }

  // Excessive repeated single character (e.g., "ههههههه" or "aaaaa" or "111111")
  if (/(.)\1{4,}/.test(trimmed) || /(.)\1{4,}/.test(normalized.replace(/\s+/g, ''))) {
    return 'تم اكتشاف تكرار عشوائي للحروف أو الرموز.';
  }

  // Excessive punctuation/symbol ratio
  const symbolMatches = trimmed.match(/[^\p{L}\p{N}\s]/gu) || [];
  if (trimmed.length >= 6 && symbolMatches.length / trimmed.length > 0.45) {
    return 'نسبة الرموز في النص مرتفعة جداً وتبدو كإدخال عبثي.';
  }

  // Placeholder / test / nonsense words as standalone title
  for (const pat of ABSURD_PLACEHOLDER_PATTERNS) {
    if (pat.test(normalized)) {
      return 'الاسم المدخل يبدو تجريبياً أو عبثياً؛ يرجى كتابة اسم حقيقي واضح.';
    }
  }

  // Extremely low character diversity for medium-length text (e.g., "اباباباباب")
  const collapsed = normalized.replace(/\s+/g, '');
  if (collapsed.length >= 10) {
    const uniqueChars = new Set(collapsed.split(''));
    if (uniqueChars.size <= 2) {
      return 'المحتوى متكرر وغير مفهوم.';
    }
  }

  return null;
}

export function evaluateContentSafety(
  input: ContentModerationInput
): ContentModerationResult {
  const cfg = mergeModerationSettings(input.settings);
  if (!cfg.enabled) {
    return {
      decision: 'approve',
      moderationStatus: 'approved',
      severity: 'none',
      category: 'clean',
      reason: 'نظام الحماية معطل من الإعدادات.',
      flags: [],
    };
  }

  const rawTitle = (input.title || '').trim();
  const rawDescription = (input.description || '').trim();
  const rawCombined = `${rawTitle} ${rawDescription}`.trim();
  const normTitle = normalizeModerationText(rawTitle);
  const normDesc = normalizeModerationText(rawDescription);
  const normCombined = `${normTitle} ${normDesc}`.trim();
  const compactCombined = collapseForObfuscationCheck(normCombined);

  const flags: string[] = [];

  // 1. Minimum length check on title
  if (normTitle.length < cfg.minTitleLength) {
    return {
      decision: 'reject',
      moderationStatus: 'rejected',
      severity: 'medium',
      category: 'absurd_or_spam',
      reason: `عنوان العنصر قصير جداً (الحد الأدنى ${cfg.minTitleLength} أحرف واضحة).`,
      flags: ['عنوان قصير أو غير مكتمل'],
    };
  }

  // 2. Hard unethical / prohibited terms check
  for (const rule of HARD_PROHIBITED_PATTERNS) {
    if (rule.pattern.test(normCombined)) {
      return {
        decision: 'reject',
        moderationStatus: 'rejected',
        severity: 'high',
        category: 'unethical_or_prohibited',
        reason: `تم حظر النشر لمخالفة ضوابط المحتوى: ${rule.flag}.`,
        flags: [rule.flag],
      };
    }
  }

  // 3. Compact obfuscation scan (e.g. spaces/dots inserted between letters)
  for (const term of COMPACT_PROHIBITED_TERMS) {
    if (compactCombined.includes(term)) {
      return {
        decision: 'reject',
        moderationStatus: 'rejected',
        severity: 'high',
        category: 'unethical_or_prohibited',
        reason: 'تم حظر النشر لاكتشاف محاولة تحايل بكلمات محظورة أو غير أخلاقية.',
        flags: ['محتوى مخالف أو غير أخلاقي'],
      };
    }
  }

  // 4. Admin custom banned keywords
  for (const kw of cfg.customBannedKeywords) {
    const normKw = normalizeModerationText(kw);
    if (normKw && (normCombined.includes(normKw) || compactCombined.includes(collapseForObfuscationCheck(normKw)))) {
      return {
        decision: 'reject',
        moderationStatus: 'rejected',
        severity: 'high',
        category: 'unethical_or_prohibited',
        reason: `يحتوي المحتوى على عبارة محظورة وفق سياسة الإدارة (${kw}).`,
        flags: [`عبارة محظورة: ${kw}`],
      };
    }
  }

  // 5. Gibberish / spam / absurd title check
  const titleGibberishReason = isGibberishOrRepetitive(rawTitle, normTitle);
  if (titleGibberishReason) {
    return {
      decision: 'reject',
      moderationStatus: 'rejected',
      severity: 'medium',
      category: 'absurd_or_spam',
      reason: titleGibberishReason,
      flags: ['مدخلات عبثية في العنوان'],
    };
  }

  // 6. Description gibberish check (when provided)
  if (rawDescription.length > 0) {
    const descGibberishReason = isGibberishOrRepetitive(rawDescription, normDesc);
    if (descGibberishReason && rawDescription.length > 3) {
      flags.push('وصف غير واضح أو متكرر');
    }
  }

  // 7. Short or missing description for listings that require details
  if (
    (input.targetType === 'haraj' || input.targetType === 'real_estate') &&
    normDesc.length < cfg.minDescriptionLength
  ) {
    return {
      decision: 'reject',
      moderationStatus: 'rejected',
      severity: 'medium',
      category: 'absurd_or_spam',
      reason: `يرجى كتابة وصف حقيقي ومفصل (على الأقل ${cfg.minDescriptionLength} أحرف).`,
      flags: ['وصف ناقص أو عبثي'],
    };
  }

  // 8. Price plausibility check (only reject blatantly absurd prices for products/haraj/real_estate)
  if (typeof input.price === 'number' && Number.isFinite(input.price)) {
    if (input.price <= 0) {
      return {
        decision: 'reject',
        moderationStatus: 'rejected',
        severity: 'medium',
        category: 'suspicious_pricing',
        reason: 'يجب تحديد سعر صحيح أكبر من صفر.',
        flags: ['سعر غير صالح'],
      };
    }
    if (input.price > cfg.maxPriceYer) {
      return {
        decision: 'reject',
        moderationStatus: 'rejected',
        severity: 'medium',
        category: 'suspicious_pricing',
        reason: `السعر المدخل (${input.price.toLocaleString()} ر.ي) يتجاوز الحد المنطقي المسموح به.`,
        flags: ['سعر عبثي مرتفع جداً'],
      };
    }
    // Nominal 1-9 YER pricing on Haraj or Real Estate is typically spam/clickbait
    if (
      (input.targetType === 'haraj' || input.targetType === 'real_estate') &&
      input.price < 50
    ) {
      flags.push('سعر رمزي مشبوه أقل من 50 ر.ي');
    }
    if (input.targetType === 'product' && input.price < 50) {
      flags.push('سعر منتج رمزي مشبوه أقل من 50 ر.ي');
    }
  }

  // 9. Suspicious off-platform redirect/phishing links
  if (SUSPICIOUS_SCAM_LINKS.test(rawCombined)) {
    flags.push('روابط خارجية مشبوهة');
  }

  // 10. Strict unverified merchant review policy or suspicious flags -> queue for admin review
  if (
    flags.length > 0 ||
    (cfg.requireReviewForUnverifiedMerchants &&
      input.targetType === 'product' &&
      input.isVerifiedPublisher === false)
  ) {
    const reason =
      flags.length > 0
        ? `تم تحويل العنصر للمراجعة الإدارية: ${flags.join('، ')}.`
        : 'تم تعليق النشر مؤقتاً لحين مراجعة الإدارة لتاجر غير موثق.';
    return {
      decision: 'review',
      moderationStatus: 'pending_review',
      severity: 'low',
      category: flags.length > 0 ? 'suspicious_pricing' : 'needs_verification',
      reason,
      flags:
        flags.length > 0
          ? flags
          : ['يتطلب اعتماد الإدارة للناشر الجديد'],
    };
  }

  return {
    decision: 'approve',
    moderationStatus: 'approved',
    severity: 'none',
    category: 'clean',
    reason: 'محتوى سليم ومطابق لضوابط المنصة.',
    flags: [],
  };
}

export function detectDuplicateTitleInList(
  candidateTitle: string,
  existingTitles: string[]
): boolean {
  const normCandidate = normalizeModerationText(candidateTitle);
  if (!normCandidate) return false;
  return existingTitles.some((t) => normalizeModerationText(t) === normCandidate);
}

export function shouldAutoQuarantine(
  openReportsCount: number,
  settings?: Partial<ModerationSettings> | null
): boolean {
  const cfg = mergeModerationSettings(settings);
  if (!cfg.enabled) return false;
  return openReportsCount >= cfg.autoQuarantineReportThreshold;
}
