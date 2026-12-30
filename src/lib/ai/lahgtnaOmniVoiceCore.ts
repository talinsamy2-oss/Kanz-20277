import type {
  VoiceGender,
  YemeniDialectRegion,
} from '../../types/platform';
import { applyDynamicPronunciationRules } from './sovereignSpeechLexicon';

/**
 * Lahgtna-OmniVoice Core Engine:
 * Inspired by the open-source Lahgtna-OmniVoice (Oddadmix/Lahgtna-OmniVoice)
 * dialect TTS and zero-shot voice cloning framework.
 *
 * Implements:
 * 1. Phonetic dialect normalization & prosody mapping for Yemeni regional accents
 * 2. Natural rhythm & micro-pause contouring to eliminate mechanical monotony
 * 3. Timbre acoustic conditioning (formant resonance, pitch detuning, vocal tract warmth)
 */

export interface LahgtnaTimbreProfile {
  id: string;
  nameAr: string;
  gender: VoiceGender;
  dialect: YemeniDialectRegion;
  pitch: number; // 0.60 to 1.35
  detuneCents: number; // -600 to +450 cents
  speechRate: number; // 0.75 to 1.30
  bassWarmthGainDb: number; // +1.5 to +6.5 dB
  lowShelfFreqHz: number; // 140 to 220 Hz
  highDampingGainDb: number; // -4.5 to -2.0 dB
  presenceGainDb?: number; // +1.0 to +2.8 dB at 1.9 kHz for Arabic consonant clarity
  descriptionAr: string;
}

export const LAHGTNA_OMNIVOICE_PRESETS: LahgtnaTimbreProfile[] = [
  {
    id: 'lahgtna-sanaani-elder-male',
    nameAr: 'صوت شيخ صنعاني وقور (رجالي رخيم)',
    gender: 'male',
    dialect: 'sanaani',
    pitch: 0.75,
    detuneCents: -498,
    speechRate: 0.94,
    bassWarmthGainDb: 5.5,
    lowShelfFreqHz: 160,
    highDampingGainDb: -3.8,
    presenceGainDb: 1.6,
    descriptionAr:
      'نبرة رجالية عميقة هادئة بنغمات وقورة دافئة وصدى صدري يلغي الرتابة والتكلف، مع مخارج حروف صنعانية أصيلة.',
  },
  {
    id: 'lahgtna-sanaani-arwa-female',
    nameAr: 'صوت أروى الصنعانية (نسائي دافئ ومضياف)',
    gender: 'female',
    dialect: 'sanaani',
    pitch: 1.13,
    detuneCents: 211,
    speechRate: 1.00,
    bassWarmthGainDb: 2.0,
    lowShelfFreqHz: 215,
    highDampingGainDb: -2.5,
    presenceGainDb: 2.1,
    descriptionAr:
      'نبرة أنثوية صنعانية دافئة ومضيافة مناسبة لمرشدة الأسر المنتجة والمنتجات التراثية.',
  },
  {
    id: 'lahgtna-adeni-karim-male',
    nameAr: 'صوت كريم العدني (رجالي ودود وسلس)',
    gender: 'male',
    dialect: 'adeni',
    pitch: 0.87,
    detuneCents: -241,
    speechRate: 1.03,
    bassWarmthGainDb: 3.8,
    lowShelfFreqHz: 195,
    highDampingGainDb: -3.0,
    presenceGainDb: 1.9,
    descriptionAr:
      'نبرة رجالية عدنية سلسة وعصرية مثالية لمستشار الحراج والصفقات السريعة.',
  },
  {
    id: 'lahgtna-adeni-noor-female',
    nameAr: 'صوت نور العدنية (نسائي مشرق ولطيف)',
    gender: 'female',
    dialect: 'adeni',
    pitch: 1.15,
    detuneCents: 242,
    speechRate: 1.02,
    bassWarmthGainDb: 1.8,
    lowShelfFreqHz: 220,
    highDampingGainDb: -2.4,
    presenceGainDb: 2.2,
    descriptionAr:
      'نبرة أنثوية مشرقة وعفوية بلكنة عدنية لطيفة وعذبة، واضحة ومرحبة في خدمة العملاء والتسوق.',
  },
  {
    id: 'lahgtna-taizi-majed-male',
    nameAr: 'صوت ماجد التعزي (رجالي متزن وواضح)',
    gender: 'male',
    dialect: 'taizi',
    pitch: 0.84,
    detuneCents: -302,
    speechRate: 0.98,
    bassWarmthGainDb: 4.2,
    lowShelfFreqHz: 185,
    highDampingGainDb: -3.2,
    presenceGainDb: 1.9,
    descriptionAr:
      'نبرة رجالية تعزية متزنة ومفصحة تناسب الإرشاد الهندسي ومقارنة الخدمات الحرفية.',
  },
  {
    id: 'lahgtna-taizi-sara-female',
    nameAr: 'صوت سارة التعزية (نسائي ودود ومهذب)',
    gender: 'female',
    dialect: 'taizi',
    pitch: 1.10,
    detuneCents: 165,
    speechRate: 1.00,
    bassWarmthGainDb: 2.1,
    lowShelfFreqHz: 215,
    highDampingGainDb: -2.6,
    presenceGainDb: 2.0,
    descriptionAr:
      'نبرة نسائية مهذبة ومتأنية بنطق تعزي فصيح وودود، ممتازة لتنسيق المهن والخدمات.',
  },
  {
    id: 'lahgtna-hadhrami-trader-male',
    nameAr: 'صوت تاجر حضرمي رزين (رجالي متزن)',
    gender: 'male',
    dialect: 'hadhrami',
    pitch: 0.80,
    detuneCents: -386,
    speechRate: 0.95,
    bassWarmthGainDb: 4.8,
    lowShelfFreqHz: 175,
    highDampingGainDb: -3.4,
    presenceGainDb: 1.8,
    descriptionAr:
      'نبرة رجالية موثوقة ومحسوبة الإيقاع، مثالية للمتابعة المالية والمخزون والصفقات.',
  },
  {
    id: 'lahgtna-hadhrami-amira-female',
    nameAr: 'صوت أميرة الحضرمية (نسائي رزين وأنيق)',
    gender: 'female',
    dialect: 'hadhrami',
    pitch: 1.12,
    detuneCents: 196,
    speechRate: 0.98,
    bassWarmthGainDb: 2.2,
    lowShelfFreqHz: 210,
    highDampingGainDb: -2.6,
    presenceGainDb: 2.1,
    descriptionAr:
      'نبرة نسائية حضرمية رزينة ودقيقة واضحة في استعراض العسل والتمور والمحافظ الموثقة.',
  },
  {
    id: 'lahgtna-yemeni-youth-male',
    nameAr: 'صوت كابتن يمني نشيط (رجالي شبابي)',
    gender: 'male',
    dialect: 'yemeni_balanced',
    pitch: 0.92,
    detuneCents: -144,
    speechRate: 1.06,
    bassWarmthGainDb: 3.4,
    lowShelfFreqHz: 210,
    highDampingGainDb: -2.8,
    presenceGainDb: 2.0,
    descriptionAr:
      'نبرة رجالية حيوية وسريعة الانطلاق تناسب التوصيل والبحث الذكي والردود المباشرة.',
  },
  {
    id: 'lahgtna-yemeni-layla-female',
    nameAr: 'صوت ليلى اليمنية (نسائي تفاعلي لايف)',
    gender: 'female',
    dialect: 'yemeni_balanced',
    pitch: 1.16,
    detuneCents: 257,
    speechRate: 1.04,
    bassWarmthGainDb: 1.7,
    lowShelfFreqHz: 225,
    highDampingGainDb: -2.3,
    presenceGainDb: 2.3,
    descriptionAr:
      'نبرة أنثوية جامعة مشرقة وسريعة الاستجابة مصممة لجلسات كنز لايف والوضع الميسّر.',
  },
];

/**
 * Phonetic prosody rules:
 * Cleans markdown/UI formatting, verbalizes currency codes and percentages cleanly,
 * applies natural Yemeni conversational rhythms, and inserts micro-pauses (،)
 * so speech sounds natural rather than robotic.
 */
export function normalizeLahgtnaPhonetics(
  text: string,
  dialect: YemeniDialectRegion = 'yemeni_balanced'
): string {
  if (!text || typeof text !== 'string') return '';

  let out = text
    .replace(/<[^>]+>/g, ' ')
    .replace(/https?:\/\/\S+/gi, 'الرابط المتاح')
    .replace(/[*_`~#]/g, ' ')
    .replace(/[•▪◦]/g, '، ')
    .replace(/(\d+)\s*[.،)]\s+(?=[\u0600-\u06FF])/g, '، ')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // strip redundant diacritics before applying vetted lexicon
    .replace(/(^|[\s،.(])ر\.ي(?=$|[\s،.)!?])|\bYER\b/gi, '$1 ريال يمني ')
    .replace(/(^|[\s،.(])ر\.س(?=$|[\s،.)!?])|\bSAR\b/gi, '$1 ريال سعودي ')
    .replace(/(^|[\s،.(])د\.إ(?=$|[\s،.)!?])|\bAED\b/gi, '$1 درهم إماراتي ')
    .replace(/\$\s*(\d+(?:[.,]\d+)?)/g, '$1 دولار أمريكي ')
    .replace(/\bUSD\b|\$/gi, ' دولار أمريكي ')
    .replace(/(\d+(?:[.,]\d+)?)\s*%/g, '$1 بالمئة ')
    .replace(/\s+/g, ' ')
    .trim();

  // Apply learned & custom pronunciation rules BEFORE generic fallback expansions so compound tokens (e.g. QR-PAY) win
  out = applyDynamicPronunciationRules(out, dialect);

  out = out
    .replace(/\bOTP\b/gi, 'رمز التحقق')
    .replace(/\bPIN\b/gi, 'الرمز السري')
    .replace(/\bQR\b/gi, 'كيو آر')
    .replace(/\bGPS\b/gi, 'الموقع الجغرافي')
    .replace(/\bVIP\b/gi, 'كبار الشخصيات')
    .replace(/\bPDF\b/gi, 'ملف بي دي إف')
    .replace(/\bSMS\b/gi, 'رسالة نصية')
    .replace(/\b3D\b/gi, 'ثلاثي الأبعاد')
    .replace(/\bAI\b/gi, 'الذكاء الاصطناعي')
    .replace(/\s+/g, ' ')
    .trim();

  const arBoundary = (phrase: string) =>
    new RegExp(`(^|[\\s،])(${phrase})(?=$|[\\s،.!؟?])`, 'g');

  // Dialect-specific phonetic naturalizations
  if (dialect === 'sanaani') {
    out = out
      .replace(arBoundary('ماذا تريد'), '$1أيش تدور،')
      .replace(arBoundary('ماذا تحتاج'), '$1أيش تشتي يا غالي،')
      .replace(arBoundary('الآن'), '$1ذلحين')
      .replace(arBoundary('كثيرا|كثيراً'), '$1خيرات')
      .replace(arBoundary('جميل جدا|جميل جداً'), '$1حالي قوي')
      .replace(arBoundary('حسنا|حسناً'), '$1أبشر بعزك،')
      .replace(arBoundary('أهلا وسهلا|أهلاً وسهلاً'), '$1حياك الله يا غالي،');
  } else if (dialect === 'adeni') {
    out = out
      .replace(arBoundary('ماذا تريد'), '$1إيش تحب،')
      .replace(arBoundary('الآن'), '$1دحين')
      .replace(arBoundary('ممتاز'), '$1عال العال')
      .replace(arBoundary('أهلا وسهلا|أهلاً وسهلاً'), '$1يا هلا ومرحبا فيك،')
      .replace(arBoundary('بكل سرور'), '$1من عيوني يا طيب،');
  } else if (dialect === 'hadhrami') {
    out = out
      .replace(arBoundary('أهلا وسهلا|أهلاً وسهلاً'), '$1حياكم الله يا الحبيب،')
      .replace(arBoundary('لا مشكلة'), '$1ما شي باس،')
      .replace(arBoundary('حسنا|حسناً'), '$1توكل على الله،')
      .replace(arBoundary('بالتوفيق'), '$1بارك الله في رزقكم،');
  } else if (dialect === 'taizi') {
    out = out
      .replace(arBoundary('أهلا وسهلا|أهلاً وسهلاً'), '$1حيا ومرحبا بكم،')
      .replace(arBoundary('شكرا لك|شكراً لك'), '$1تسلم يا طيب،')
      .replace(arBoundary('تحت أمرك'), '$1على الراس والعين،');
  } else {
    out = out.replace(arBoundary('أهلا وسهلا|أهلاً وسهلاً'), '$1حياك الله،');
  }

  // Clean natural punctuation spacing without forcing choppy pauses before every conjunction
  out = out
    .replace(/(\d[\d,]*)\s*(ريال يمني|ريال سعودي|دولار أمريكي|ريال|دينار)/g, '$1 $2')
    .replace(/([.!?؟])\s*/g, '$1 ')
    .replace(/\s*،\s*،+/g, '، ')
    .replace(/\s+،/g, '،')
    .replace(/^[،\s]+|[،\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return out;
}

/**
 * Natural Arabic text preparation for neural TTS models (e.g., gemini-3.8-flash-tts).
 * Strips UI/markdown noise and verbalizes codes/currencies cleanly WITHOUT forcing
 * unnatural word swaps or artificial pauses so prosody stays relaxed and lifelike.
 */
export function formatNaturalArabicForTts(
  rawReply: string,
  maxChars = 560,
  dialect: YemeniDialectRegion = 'yemeni_balanced'
): string {
  if (!rawReply || typeof rawReply !== 'string') return '';
  let cleaned = rawReply
    .replace(/<[^>]+>/g, ' ')
    .replace(/https?:\/\/\S+/gi, 'الرابط المتاح')
    .replace(/[*_`~#]/g, ' ')
    .replace(/[•▪◦]/g, '، ')
    .replace(/[«»""]/g, ' ')
    .replace(/(^|[\s،.(])ر\.ي(?=$|[\s،.)!?])|\bYER\b/gi, '$1ريال يمني')
    .replace(/(^|[\s،.(])ر\.س(?=$|[\s،.)!?])|\bSAR\b/gi, '$1ريال سعودي')
    .replace(/(^|[\s،.(])د\.إ(?=$|[\s،.)!?])|\bAED\b/gi, '$1درهم إماراتي')
    .replace(/\$\s*(\d+(?:[.,]\d+)?)/g, '$1 دولار')
    .replace(/\bUSD\b|\$/gi, 'دولار')
    .replace(/(\d+(?:[.,]\d+)?)\s*%/g, '$1 بالمئة')
    .replace(/\s+/g, ' ')
    .trim();

  cleaned = applyDynamicPronunciationRules(cleaned, dialect);

  cleaned = cleaned
    .replace(/\bOTP\b/gi, 'رمز التحقق')
    .replace(/\bPIN\b/gi, 'الرمز السري')
    .replace(/\bQR\b/gi, 'كيو آر')
    .replace(/\bGPS\b/gi, 'الموقع الجغرافي')
    .replace(/\bVIP\b/gi, 'كبار الشخصيات')
    .replace(/\bPDF\b/gi, 'ملف بي دي إف')
    .replace(/\bSMS\b/gi, 'رسالة نصية')
    .replace(/\b3D\b/gi, 'ثلاثي الأبعاد')
    .replace(/\bAI\b/gi, 'الذكاء الاصطناعي')
    .replace(/\s+،/g, '،')
    .replace(/([.!؟،])\s*([.!؟،])+/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= maxChars) return cleaned;
  const sliced = cleaned.slice(0, maxChars);
  const lastStop = Math.max(
    sliced.lastIndexOf('.'),
    sliced.lastIndexOf('!'),
    sliced.lastIndexOf('؟'),
    sliced.lastIndexOf('،')
  );
  if (lastStop > maxChars * 0.45) {
    return sliced.slice(0, lastStop + 1).trim();
  }
  return sliced.trim();
}

/**
 * Formats any multi-line AI reply into a concise, clean spoken script
 * capped at a natural sentence boundary for instant audio playback.
 */
export function formatReplyForVoiceSpeech(
  rawReply: string,
  dialect: YemeniDialectRegion = 'yemeni_balanced',
  maxChars = 560
): string {
  const normalized =
    dialect === 'yemeni_balanced'
      ? formatNaturalArabicForTts(rawReply, maxChars, dialect)
      : normalizeLahgtnaPhonetics(rawReply, dialect);
  if (normalized.length <= maxChars) return normalized;
  const sliced = normalized.slice(0, maxChars);
  const lastStop = Math.max(
    sliced.lastIndexOf('.'),
    sliced.lastIndexOf('!'),
    sliced.lastIndexOf('؟'),
    sliced.lastIndexOf('،')
  );
  if (lastStop > maxChars * 0.45) {
    return sliced.slice(0, lastStop + 1).trim();
  }
  return sliced.trim();
}

/**
 * Calculates calibrated timbre acoustic parameters for a given gender, pitch, and rate
 */
export function resolveLahgtnaTimbre(
  gender: VoiceGender,
  targetPitch?: number,
  targetRate?: number,
  dialect?: YemeniDialectRegion
): {
  pitch: number;
  detuneCents: number;
  speechRate: number;
  bassWarmthGainDb: number;
  lowShelfFreqHz: number;
  highDampingGainDb: number;
  presenceGainDb: number;
} {
  const preset = dialect
    ? LAHGTNA_OMNIVOICE_PRESETS.find(
        (p) => p.gender === gender && p.dialect === dialect
      )
    : undefined;

  const isMale = gender === 'male';
  const pitch =
    typeof targetPitch === 'number' && Number.isFinite(targetPitch)
      ? Math.min(1.45, Math.max(0.55, Number(targetPitch.toFixed(2))))
      : preset?.pitch ?? (isMale ? 0.76 : 1.14);

  const detuneCents = Math.round(1200 * Math.log2(pitch));
  const speechRate =
    typeof targetRate === 'number' && Number.isFinite(targetRate)
      ? Math.min(1.35, Math.max(0.7, Number(targetRate.toFixed(2))))
      : preset?.speechRate ?? (isMale ? 0.96 : 1.02);

  return {
    pitch,
    detuneCents,
    speechRate,
    bassWarmthGainDb: preset?.bassWarmthGainDb ?? (isMale ? 5.5 : 1.8),
    lowShelfFreqHz: preset?.lowShelfFreqHz ?? (isMale ? 165 : 220),
    highDampingGainDb: preset?.highDampingGainDb ?? (isMale ? -3.6 : -2.5),
    presenceGainDb: preset?.presenceGainDb ?? (isMale ? 1.7 : 2.1),
  };
}

export interface VoiceCalibrationAuditResult {
  ok: boolean;
  presetCount: number;
  dialectCoverage: YemeniDialectRegion[];
  malePresetCount: number;
  femalePresetCount: number;
  dialectGenderPairsComplete: boolean;
  issues: string[];
  summaryAr: string;
}

/**
 * Self-tests and validates all Lahgtna-OmniVoice dialect presets, mathematical pitch/detune consistency,
 * and DSP equalizer bounds.
 */
export function runLahgtnaVoiceCalibrationAudit(): VoiceCalibrationAuditResult {
  const issues: string[] = [];
  const coveredDialects = new Set<YemeniDialectRegion>();
  const coveredPairs = new Set<string>();
  let malePresetCount = 0;
  let femalePresetCount = 0;

  for (const preset of LAHGTNA_OMNIVOICE_PRESETS) {
    coveredDialects.add(preset.dialect);
    coveredPairs.add(`${preset.dialect}:${preset.gender}`);
    if (preset.gender === 'male') malePresetCount += 1;
    else femalePresetCount += 1;

    if (preset.pitch < 0.55 || preset.pitch > 1.45) {
      issues.push(`${preset.id}: pitch ${preset.pitch} out of bounds`);
    }
    const expectedCents = Math.round(1200 * Math.log2(preset.pitch));
    if (Math.abs(preset.detuneCents - expectedCents) > 25) {
      issues.push(
        `${preset.id}: detuneCents ${preset.detuneCents} drifted from expected ${expectedCents}`
      );
    }
    if (preset.speechRate < 0.7 || preset.speechRate > 1.35) {
      issues.push(`${preset.id}: speechRate ${preset.speechRate} out of bounds`);
    }
    if (preset.lowShelfFreqHz < 120 || preset.lowShelfFreqHz > 260) {
      issues.push(`${preset.id}: lowShelfFreqHz ${preset.lowShelfFreqHz} out of bounds`);
    }
  }

  const requiredDialects: YemeniDialectRegion[] = [
    'sanaani',
    'adeni',
    'taizi',
    'hadhrami',
    'yemeni_balanced',
  ];
  let dialectGenderPairsComplete = true;
  for (const d of requiredDialects) {
    if (!coveredDialects.has(d)) {
      issues.push(`Missing dialect preset: ${d}`);
      dialectGenderPairsComplete = false;
    }
    for (const g of ['male', 'female'] as const) {
      if (!coveredPairs.has(`${d}:${g}`)) {
        issues.push(`Missing ${g} preset for dialect: ${d}`);
        dialectGenderPairsComplete = false;
      }
    }
  }

  const ok =
    issues.length === 0 &&
    malePresetCount >= 5 &&
    femalePresetCount >= 5 &&
    dialectGenderPairsComplete;
  return {
    ok,
    presetCount: LAHGTNA_OMNIVOICE_PRESETS.length,
    dialectCoverage: Array.from(coveredDialects),
    malePresetCount,
    femalePresetCount,
    dialectGenderPairsComplete,
    issues,
    summaryAr: ok
      ? `المعايرة الصوتية سليمة 100%: ${LAHGTNA_OMNIVOICE_PRESETS.length} قوالب (${malePresetCount} رجالي · ${femalePresetCount} نسائي) تغطي 5 لهجات يمنية بتكافؤ كامل.`
      : `توجد ${issues.length} ملاحظات في معايرة المكتبة الصوتية.`,
  };
}
