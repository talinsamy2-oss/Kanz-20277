import type { BusinessOffer, ProductItem, StoreVendor } from '../types/platform';
import { isSupportedSocialVideoUrl } from './imageHelpers';

export interface WhatsAppCatalogDraft {
  title: string;
  description: string;
  price: number;
  offerPrice?: number;
}

export interface WhatsAppParsedGroupItem {
  id: string;
  title: string;
  description: string;
  price: number;
  offerPrice?: number;
  unitLabel: string;
  barcode?: string;
  itemMode: 'product' | 'product_and_offer';
  adHeadline?: string;
  senderName?: string;
  timestampLabel?: string;
  attachedFilenames: string[];
  imageUrls: string[];
  videoUrls: string[];
  rawBlock: string;
}

export interface WhatsAppExportEntry {
  kind: 'product' | 'offer';
  product: ProductItem;
  offer?: BusinessOffer;
}

const IMAGE_EXT_REGEX = /\.(?:jpe?g|png|webp|gif)(?:[?#].*)?$/i;
const VIDEO_EXT_REGEX = /\.(?:mp4|webm|ogg|mov|m4v|3gp)(?:[?#].*)?$/i;

const UNIT_KEYWORDS = [
  'نصف كيلو',
  'نص كيلو',
  'كيلو',
  'كجم',
  'جرام',
  'جم',
  'رطل',
  'أوقية',
  'اوقية',
  'تولة',
  'كرتون',
  'درزن',
  'صندوق',
  'رزمة',
  'ربطة',
  'علبة',
  'عبوة',
  'قارورة',
  'برطمان',
  'دبة',
  'جالون',
  'قطعة',
  'حبة',
  'طقم',
  'مجموعة',
  'زوج',
  'شنطة',
  'كيس',
  'باكت',
  'باكيت',
  'بكت',
  'طرد',
  'سلة',
  'لوح',
  'نفر',
  'وجبة',
  'صحن',
  'لتر',
  'مل',
  'متر',
  'خدمة',
];

function stripBidiMarks(value: string): string {
  return value
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u00a0\u202f]/g, ' ');
}

function normalizeDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

function stripWhatsAppMarkdown(value: string): string {
  return value.replace(/[*_~`]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

function stripLeadingDecorations(value: string): string {
  return value
    .replace(/^[\s*_~`•▪▫▸►◆◇🔹🔸🔥✨💥🎉🎁🛍️🛒📢📣📌⭐🌟✅☑️✔️💯🏷️💰💵💎📦🧴🍯☕📱⚡🆕❗️‼️]+/gu, '')
    .replace(/^(?:\d{1,2}\s*[).\-–—:]\s+)/, '')
    .replace(/[\s*_~`🔥✨💥🎉🎁🛍️🛒📢📣📌⭐🌟✅☑️✔️💯🏷️💰💵💎📦]+$/gu, '')
    .trim();
}

const CURRENCY_TOKEN_RE = /(?:ريال(?:\s*يمني|\s*سعودي)?|ر\.?\s*ي|ر\.?\s*س|يمني|سعودي|دولار|yer|sar|usd|\$)/i;
const PHONE_NUMBER_RE = /(?:\+?967[\s-]?)?7[01378]\d{7}|(?:\+?966[\s-]?)?0?5\d{8}/g;
const BARCODE_INLINE_RE =
  /(?:باركود|الباركود|رمز\s*الصنف|كود\s*الصنف|رقم\s*الصنف|barcode|sku)\s*[:#-]?\s*[A-Za-z0-9-]{4,24}/gi;
const DATE_INLINE_RE = /\b\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}\b/g;
const PERCENT_INLINE_RE = /\d{1,3}(?:[.,]\d+)?\s*[%٪]/g;
const SPEC_NUMBER_RE =
  /\d{1,6}(?:[,.٬]\d{1,3})?\s*(?:ملي\s*أمبير|ملي\s*امبير|أمبير|امبير|كيلو\s*واط|كيلو\s*وات|جيجا\s*بايت|قيقا\s*بايت|تيرا\s*بايت|ميجا\s*بيكسل|ميجا\s*بكسل|ميجابكسل|جرام|كيلو|كجم|غ(?=$|[\s/،.,:])|مل|واط|وات|فولت|جيجا|قيقا|تيرا|ميجا|بوصة|انش|إنش|متر|سم|مم|لتر|ليتر|قطعة|قطع|حبة|حبات|علبة|عبوة|دقيقة|دقائق|ساعة|ساعات|يوم|أيام|ايام|شهر|أشهر|سنة|سنوات|mAh|mah|GB|TB|MB|GHz|MHz|MP|Hz|px|fps|kg|gm|ml|cm|mm|W|V)(?=$|[\s/،.,:)\-–*])/gi;
const LABELED_META_NUM_RE =
  /(?:موديل|إصدار|اصدار|انتاج|إنتاج|سنة|الكمية|كمية|عدد|متبقي|الضمان|ضمان|model|year|qty|quantity|warranty)\s*[:#-]?\s*\d{1,6}(?!\d)/gi;

function maskSpan(text: string, re: RegExp): string {
  return text.replace(re, (m) => ' '.repeat(m.length));
}

function maskNonPriceTokens(line: string): string {
  let masked = line;
  masked = maskSpan(masked, PHONE_NUMBER_RE);
  masked = maskSpan(masked, BARCODE_INLINE_RE);
  masked = maskSpan(masked, DATE_INLINE_RE);
  masked = maskSpan(masked, PERCENT_INLINE_RE);
  masked = maskSpan(masked, SPEC_NUMBER_RE);
  masked = maskSpan(masked, LABELED_META_NUM_RE);
  return masked;
}

interface PriceCandidate {
  value: number;
  index: number;
  endIndex: number;
  before: string;
  after: string;
  isStrikethrough: boolean;
  hasCurrency: boolean;
  isOriginalCue: boolean;
  isOfferCue: boolean;
  isStrongOfferCue: boolean;
}

function isPureContactOrMetaLine(line: string): boolean {
  if (CURRENCY_TOKEN_RE.test(line) || /(?:السعر|سعر|بسعر|قبل|بعد|الآن|الان|عرض|خصم)/i.test(line)) {
    return false;
  }
  return /^(?:للتواصل|تواصل|اتصال|للطلب|واتس\s*اب|واتساب|جوال|موبايل|هاتف|تلفون|باركود|الباركود|العنوان|الموقع|رابط|whatsapp|tel|phone|call|sku|barcode)(?=$|[\s:|\-–—،,])/i.test(
    stripLeadingDecorations(line)
  );
}

function extractPriceCandidates(line: string): PriceCandidate[] {
  if (isPureContactOrMetaLine(line)) return [];
  const masked = maskNonPriceTokens(line);
  const candidates: PriceCandidate[] = [];
  const seenRanges: Array<[number, number]> = [];

  const pushCandidate = (
    value: number,
    index: number,
    endIndex: number,
    requireCurrencyIfSmall: boolean
  ) => {
    if (!Number.isFinite(value) || value <= 0 || value > 100_000_000) return;
    if (seenRanges.some(([s, e]) => index < e && endIndex > s)) return;

    const beforeRaw = line.slice(Math.max(0, index - 30), index);
    const afterRaw = line.slice(endIndex, Math.min(line.length, endIndex + 22));
    const hasCurrency =
      CURRENCY_TOKEN_RE.test(afterRaw.slice(0, 14)) ||
      /(?:\$|usd|sar|yer)\s*$/i.test(beforeRaw);

    if (requireCurrencyIfSmall && value < 100 && !hasCurrency) return;
    if (!requireCurrencyIfSmall && value < 10) return;

    const rounded = Math.round(value);
    const charBefore = line[index - 1] || '';
    const charAfter = line[endIndex] || '';
    const isStrikethrough =
      (charBefore === '~' && (charAfter === '~' || /~[^~]{0,12}$/.test(afterRaw.slice(0, 14)))) ||
      (/~[^~]{0,12}$/.test(beforeRaw.slice(-14)) && /^[^~]{0,12}~/.test(afterRaw.slice(0, 14)));

    const beforeClean = beforeRaw.replace(/[*_~`]/g, ' ');
    const afterClean = afterRaw.replace(/[*_~`]/g, ' ');

    const isOriginalCue =
      isStrikethrough ||
      /(?:قبل(?:\s*الخصم)?|سابق(?:اً|ا)?|كان|الأصلي|الاصلي|بدل(?:اً|ا)?(?:\s*من)?|original|was|old)\s*[:\-–—]?\s*$/i.test(
        beforeClean
      ) ||
      /(?:قبل|سابق|كان|الأصلي|الاصلي|بدل(?:اً|ا)?\s*من|original|was)/i.test(
        beforeClean.slice(-26)
      );

    const isStrongOfferCue =
      !isOriginalCue &&
      (/(?:بعد(?:\s*الخصم)?|الآن|الان|حاليا|حالياً|عرض\s*خاص|سعر\s*العرض|السعر\s*الجديد|السعر\s*بعد|فقط|now|after|only|offer)\s*[:\-–—]?\s*$/i.test(
        beforeClean
      ) ||
        /(?:بعد|الآن|الان|حاليا|حالياً|عرض\s*خاص|سعر\s*العرض|السعر\s*الجديد|now|after|only)/i.test(
          beforeClean.slice(-22)
        ) ||
        /^\s*(?:فقط|بعد\s*الخصم|بدل(?:اً|ا)?\s*من)/i.test(afterClean));

    const isOfferCue =
      isStrongOfferCue ||
      (!isOriginalCue &&
        (/(?:بسعر|السعر|سعر|مقابل|للبيع\s*ب|بـ|price)\s*[:\-–—]?\s*$/i.test(
          beforeClean.slice(-18)
        ) ||
          /^\s*(?:ريال|ر\.?\s*ي|ر\.?\s*س|دولار)/.test(afterClean) && hasCurrency));

    seenRanges.push([index, endIndex]);
    candidates.push({
      value: rounded,
      index,
      endIndex,
      before: beforeClean,
      after: afterClean,
      isStrikethrough,
      hasCurrency,
      isOriginalCue,
      isOfferCue,
      isStrongOfferCue,
    });
  };

  // 1) Shorthand thousands (e.g., 15 ألف, 12.5 الف, 15k)
  const shorthandPattern =
    /(?:^|[^\d])(\d{1,4}(?:[.,٬]\d{1,2})?)\s*(?:ألف|الف|الاف|آلاف|k)(?=$|[^\w\u0600-\u06ff])/gi;
  for (const match of masked.matchAll(shorthandPattern)) {
    const rawNum = match[1];
    const startIdx = (match.index ?? 0) + match[0].indexOf(rawNum);
    const endIdx = (match.index ?? 0) + match[0].length;
    const numeric = Number(rawNum.replace(/[٬,]/g, '.'));
    if (Number.isFinite(numeric) && numeric > 0 && numeric < 10000) {
      pushCandidate(numeric * 1000, startIdx, endIdx, false);
    }
  }

  // 2) Standard numbers (supports commas, Arabic thousands separator, dots, spaces, and 2-digit currency amounts)
  const pattern =
    /(?:^|[^\d])(\d{1,3}(?:[,.٬]\d{3})+|\d{1,3}(?:\s\d{3})+|\d{2,9})(?=$|[^\d])/g;
  for (const match of masked.matchAll(pattern)) {
    const rawValue = match[1];
    const startIdx = (match.index ?? 0) + match[0].indexOf(rawValue);
    const endIdx = startIdx + rawValue.length;
    const value = Number(rawValue.replace(/[,.٬\s]/g, ''));
    pushCandidate(value, startIdx, endIdx, true);
  }

  return candidates.sort((a, b) => a.index - b.index);
}

const PROMO_ONLY_LINE_RE =
  /^(?:عرض|عروض|خصم|خصومات|تخفيض|تخفيضات|إعلان|اعلان|حصري|حصرياً|حصريا|جديد|وصل\s*حديثاً|تصفية|فرصة|لفترة\s*محدودة|محدود|متوفر\s*لدينا|متوفر\s*الآن|اطلب\s*الآن|لا\s*يفوتكم|بشرى\s*سارة|أهلاً|اهلا|السلام\s*عليكم)/i;

const PRICE_ONLY_OR_META_LINE_RE =
  /^(?:السعر|سعر|قبل|بعد|كان|بسعر|الآن|الان|فقط|ريال|ر\.?\s*ي|ر\.?\s*س|واتساب|باركود|الباركود|للتواصل|تواصل|اتصال|للطلب|التوصيل|الشحن|الدفع|العنوان|الموقع|الكمية|كمية|متبقي|الضمان|ضمان|بدل(?:اً|ا)?\s*من|سابق(?:اً|ا)?)/i;

function extractCleanTitleFromLine(rawLine: string): string {
  const noUrls = rawLine.replace(/https?:\/\/\S+/gi, ' ');
  let cleaned = stripLeadingDecorations(noUrls);

  // If the line starts with a promo label followed by a colon/dash (e.g. "عرض خاص: عسل سدر ..."), keep what's after the label
  cleaned = cleaned.replace(
    /^(?:عرض(?:\s*(?:خاص|اليوم|حصري|محدود|الجمعة|نهاية\s*الأسبوع))?|خصم(?:\s*\d+%?)?|تخفيض|إعلان(?:\s*خاص)?|اعلان(?:\s*خاص)?|حصري(?:اً|ا)?|جديد(?:\s*وصلنا)?|متوفر\s*(?:لدينا|الآن)?|فرصة|تصفية)\s*[:\-–—|•]+\s*/i,
    ''
  );

  // Cut off inline price/contact tail
  cleaned = cleaned
    .replace(
      /\s*(?:[-–—|•،,]\s*)?(?:السعر(?:\s*(?:قبل|بعد|الآن|الان|الأصلي|الجديد|الخاص))?|سعر(?:\s*(?:العرض|البيع))?|بسعر|قبل(?:\s*الخصم)?|بعد(?:\s*الخصم)?|كان|الآن|الان|بدل(?:اً|ا)?\s*من|فقط|للتواصل|للطلب|باركود|الباركود|wat?sapp|واتساب)(?=$|[\s:|\-–—،,]).*$/i,
      ''
    )
    .replace(
      /\s*(?:[-–—|•،,]\s*)?(?:بـ\s*)?~?\d[\d,.٬\s]*(?:ألف|الف|k)?\s*(?:ريال(?:\s*يمني|\s*سعودي)?|ر\.?\s*ي|ر\.?\s*س|دولار|\$|yer|sar|usd).*$/i,
      ''
    )
    .replace(/\s*\+\s*$/g, '')
    .replace(/[\s\-–—:|•،,]+$/g, '');

  return stripLeadingDecorations(stripWhatsAppMarkdown(cleaned)).slice(0, 140);
}

export function parseWhatsAppCatalogPost(input: string): WhatsAppCatalogDraft {
  const source = stripBidiMarks(input).trim();
  const normalized = normalizeDigits(source);
  const lines = normalized
    .split(/\r?\n/)
    .map((line) => line.replace(/https?:\/\/\S+/gi, '').trim())
    .filter(Boolean);

  const candidates = lines.flatMap((line, lineIndex) =>
    extractPriceCandidates(line).map((candidate) => ({ ...candidate, line, lineIndex }))
  );

  const originalCandidate =
    candidates.find((c) => c.isStrikethrough) ||
    candidates.find((c) => c.isOriginalCue);

  const remainingAfterOriginal = originalCandidate
    ? candidates.filter((c) => c !== originalCandidate)
    : candidates;

  const offerCandidate =
    remainingAfterOriginal.find((c) => c.isStrongOfferCue) ||
    remainingAfterOriginal.find((c) => c.isOfferCue) ||
    (originalCandidate
      ? remainingAfterOriginal
          .filter((c) => c.value < originalCandidate.value)
          .sort((a, b) => Number(b.hasCurrency) - Number(a.hasCurrency))[0]
      : undefined);

  let originalPrice = originalCandidate?.value;
  let offerPrice = offerCandidate?.value;

  const hasOfferLanguage = /(?:عرض|خصم|تخفيض|بدل|بدلاً|تصفية|فرصة|قبل|بعد)/i.test(normalized);
  if ((!originalPrice || !offerPrice) && hasOfferLanguage && candidates.length > 1) {
    const currencyPool = candidates.filter((c) => c.hasCurrency);
    const pool = currencyPool.length >= 2 ? currencyPool : candidates;
    const amounts = pool.map(({ value }) => value);
    if (amounts.length >= 2) {
      const maxVal = Math.max(...amounts);
      const minVal = Math.min(...amounts);
      if (minVal < maxVal) {
        originalPrice = originalPrice || maxVal;
        offerPrice = offerPrice || minVal;
      }
    }
  }

  const validOfferPrice =
    originalPrice && offerPrice && offerPrice > 0 && offerPrice < originalPrice
      ? offerPrice
      : undefined;

  const primarySinglePrice =
    candidates.find((c) => c.isStrongOfferCue || c.isOfferCue)?.value ||
    candidates.find((c) => c.hasCurrency)?.value ||
    candidates[0]?.value ||
    0;

  const price = validOfferPrice
    ? originalPrice!
    : originalPrice || offerPrice || primarySinglePrice;

  // 1st priority: clean descriptive line with no price/promo header
  const cleanLine = lines.find((line) => {
    const stripped = stripLeadingDecorations(stripWhatsAppMarkdown(line));
    if (!stripped || !/[A-Za-z\u0600-\u06ff]/.test(stripped)) return false;
    if (PRICE_ONLY_OR_META_LINE_RE.test(stripped)) return false;
    if (PROMO_ONLY_LINE_RE.test(stripped)) {
      // Allow promo line only if it contains a colon/dash followed by an actual product name
      const extracted = extractCleanTitleFromLine(line);
      return Boolean(extracted && extracted.length >= 3 && !PROMO_ONLY_LINE_RE.test(extracted));
    }
    if (CURRENCY_TOKEN_RE.test(stripped) || /(?:السعر|قبل|بعد|كان|بسعر|فقط)/i.test(stripped)) {
      return false;
    }
    return true;
  });

  let title = '';
  if (cleanLine) {
    title = extractCleanTitleFromLine(cleanLine);
  }

  // 2nd priority: extract product name from single-line ads that include price/promo inline
  if (!title) {
    for (const line of lines) {
      const stripped = stripLeadingDecorations(stripWhatsAppMarkdown(line));
      if (!stripped || PRICE_ONLY_OR_META_LINE_RE.test(stripped)) continue;
      const candidateTitle = extractCleanTitleFromLine(line);
      if (
        candidateTitle &&
        candidateTitle.length >= 3 &&
        /[A-Za-z\u0600-\u06ff]/.test(candidateTitle) &&
        !PROMO_ONLY_LINE_RE.test(candidateTitle) &&
        !PRICE_ONLY_OR_META_LINE_RE.test(candidateTitle)
      ) {
        title = candidateTitle;
        break;
      }
    }
  }

  return {
    title: title.slice(0, 140),
    description: source.slice(0, 3000),
    price,
    offerPrice: validOfferPrice,
  };
}

const IOS_WA_HEADER_RE =
  /^\[(\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}[,،]?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm]|\s*[صم]|\s*صباحاً|\s*مساءً)?)\]\s*([^:]+):\s*(.*)$/;
const ANDROID_WA_HEADER_RE =
  /^(\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}[,،]?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm]|\s*[صم]|\s*صباحاً|\s*مساءً)?)\s*[-–—]\s*([^:]+):\s*(.*)$/;

const ATTACHMENT_TAG_RE =
  /(?:<(?:\s*(?:attached|المرفق|مرفق)\s*:\s*)([^>]+)>|([^\s<>()]+?\.(?:jpe?g|png|webp|gif|mp4|webm|ogg|mov|m4v|3gp))\s*\(\s*(?:file attached|تم إرفاق الملف|ملف مرفق)\s*\))/gi;

const SYSTEM_LINE_RE =
  /^(?:Messages and calls are end-to-end encrypted|الرسائل والمكالمات محمية|تمت إضافة|أضاف|غادر|أنشأ المجموعة|غير صورة|غيّر موضوع|<Media omitted>|<تم استبعاد الوسائط>|This message was deleted|تم حذف هذه الرسالة)/i;

const MANUAL_DIVIDER_RE = /\n\s*(?:[-=─━═_•*➖▪—–]{3,})\s*\n/g;

function extractAttachmentFilenames(text: string): string[] {
  const found: string[] = [];
  const clean = stripBidiMarks(text);
  for (const match of clean.matchAll(ATTACHMENT_TAG_RE)) {
    const rawName = (match[1] || match[2] || '').trim();
    if (!rawName) continue;
    const base = rawName.split('/').pop()?.trim() || rawName;
    if (base && !found.includes(base)) {
      found.push(base);
    }
  }
  return found;
}

function stripAttachmentMarkers(text: string): string {
  return stripBidiMarks(text)
    .replace(ATTACHMENT_TAG_RE, '')
    .replace(/<Media omitted>/gi, '')
    .replace(/<تم استبعاد الوسائط>/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractMediaUrlsFromText(text: string): {
  imageUrls: string[];
  videoUrls: string[];
} {
  const imageUrls: string[] = [];
  const videoUrls: string[] = [];
  const matches = stripBidiMarks(text).match(/(?:https?:\/\/|\/api\/media\/)[^\s<>)"']+/gi) || [];

  for (const rawUrl of matches) {
    const url = rawUrl.replace(/[.,!?;:،]+$/, '');
    if (url.startsWith('/api/media/')) {
      if (VIDEO_EXT_REGEX.test(url)) {
        if (!videoUrls.includes(url)) videoUrls.push(url);
      } else if (IMAGE_EXT_REGEX.test(url)) {
        if (!imageUrls.includes(url)) imageUrls.push(url);
      }
      continue;
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:') continue;
      if (isSupportedSocialVideoUrl(url) || VIDEO_EXT_REGEX.test(parsed.pathname)) {
        if (!videoUrls.includes(url)) videoUrls.push(url);
      } else if (IMAGE_EXT_REGEX.test(parsed.pathname)) {
        if (!imageUrls.includes(url)) imageUrls.push(url);
      }
    } catch {
      // ignore invalid URLs
    }
  }

  return { imageUrls, videoUrls };
}

function extractBarcodeFromText(text: string): string | undefined {
  const normalized = normalizeDigits(text);
  const labeledMatch = normalized.match(
    /(?:باركود|الباركود|رمز\s*الصنف|كود\s*الصنف|barcode|sku)\s*[:#-]?\s*([A-Za-z0-9-]{6,20})/i
  );
  if (labeledMatch?.[1]) {
    return labeledMatch[1].trim();
  }
  return undefined;
}

function extractUnitLabel(text: string): string {
  const normalized = normalizeDigits(text);
  const unitRegex = new RegExp(
    `(?:^|[\\s/،.,:])(?:لل?|بال|ال)?(${UNIT_KEYWORDS.join('|')})(?=$|[\\s/،.,:])`,
    'i'
  );
  const match = normalized.match(unitRegex);
  if (match?.[1]) return match[1];
  return 'قطعة';
}

function extractAdHeadline(text: string, offerPrice?: number): string | undefined {
  const lines = stripBidiMarks(text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const promoLine = lines.find((line) =>
    /(?:عرض|خصم|تخفيض|إعلان|اعلان|حصري|تصفية|فرصة|محدود)/i.test(line)
  );
  if (promoLine) return promoLine.slice(0, 90);
  if (offerPrice) return 'عرض ترويجي مستورد من واتساب';
  return undefined;
}

interface RawChatEntry {
  senderName?: string;
  timestampLabel?: string;
  body: string;
  attachedFilenames: string[];
}

function splitBlankLineProducts(text: string): string[] {
  const paragraphs = text
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length < 2) return [text];

  const hasPriceInParagraph = (p: string) => {
    const draft = parseWhatsAppCatalogPost(p);
    return draft.price > 0;
  };
  const pricedCount = paragraphs.filter(hasPriceInParagraph).length;
  if (pricedCount < 2) return [text];

  // Merge leading promo-only paragraphs (with no price) into the next priced paragraph
  const grouped: string[] = [];
  let pendingHeader = '';
  for (const p of paragraphs) {
    const hasPrice = hasPriceInParagraph(p);
    const hasAttach = extractAttachmentFilenames(p).length > 0;
    if (!hasPrice && !hasAttach && p.split(/\r?\n/).length <= 2) {
      pendingHeader = pendingHeader ? `${pendingHeader}\n${p}` : p;
      continue;
    }
    grouped.push(pendingHeader ? `${pendingHeader}\n${p}` : p);
    pendingHeader = '';
  }
  if (pendingHeader) {
    if (grouped.length > 0) {
      grouped[grouped.length - 1] = `${grouped[grouped.length - 1]}\n${pendingHeader}`;
    } else {
      grouped.push(pendingHeader);
    }
  }
  return grouped;
}

function splitInputIntoBlocks(input: string): RawChatEntry[] {
  const clean = stripBidiMarks(input).trim();
  if (!clean) return [];

  const lines = clean.split(/\r?\n/);
  const chatEntries: RawChatEntry[] = [];
  let hasChatTimestamps = false;
  let current: RawChatEntry | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const normalizedLine = normalizeDigits(line);
    const iosMatch = normalizedLine.match(IOS_WA_HEADER_RE);
    const androidMatch = iosMatch ? null : normalizedLine.match(ANDROID_WA_HEADER_RE);
    const header = iosMatch || androidMatch;

    if (header) {
      hasChatTimestamps = true;
      if (current) chatEntries.push(current);
      const timestampLabel = header[1].trim();
      const senderName = header[2].replace(/^~\s*/, '').trim();
      const body = header[3] || '';
      current = {
        timestampLabel,
        senderName,
        body,
        attachedFilenames: [],
      };
    } else if (current) {
      current.body = current.body ? `${current.body}\n${line}` : line;
    }
  }
  if (current) chatEntries.push(current);

  if (hasChatTimestamps && chatEntries.length > 0) {
    const filtered = chatEntries
      .map((entry) => ({
        ...entry,
        attachedFilenames: extractAttachmentFilenames(entry.body),
        cleanBody: stripAttachmentMarkers(entry.body),
      }))
      .filter(
        (entry) =>
          (entry.cleanBody || entry.attachedFilenames.length > 0) &&
          !SYSTEM_LINE_RE.test(entry.cleanBody || entry.body.trim())
      );

    // Merge consecutive media-only messages sent by the same sender adjacent to a text message
    const hasMediaKind = (names: string[], kind: 'image' | 'video') =>
      names.some((n) => (kind === 'video' ? VIDEO_EXT_REGEX.test(n) : IMAGE_EXT_REGEX.test(n)));

    const merged: RawChatEntry[] = [];
    for (let i = 0; i < filtered.length; i += 1) {
      const curr = filtered[i];
      const isMediaOnly = !curr.cleanBody && curr.attachedFilenames.length > 0;
      if (isMediaOnly) {
        const prev = merged[merged.length - 1];
        const next = filtered[i + 1];
        const currHasVideo = hasMediaKind(curr.attachedFilenames, 'video');
        const currHasImage = hasMediaKind(curr.attachedFilenames, 'image');
        const prevNeedsVideo =
          Boolean(prev && prev.senderName === curr.senderName && currHasVideo && !hasMediaKind(prev.attachedFilenames, 'video'));
        const prevNeedsImage =
          Boolean(prev && prev.senderName === curr.senderName && currHasImage && !hasMediaKind(prev.attachedFilenames, 'image'));

        if (prev && (prevNeedsVideo || prevNeedsImage) && (!next || next.attachedFilenames.length > 0 || prev.attachedFilenames.length > 0)) {
          prev.attachedFilenames = Array.from(
            new Set([...prev.attachedFilenames, ...curr.attachedFilenames])
          );
          continue;
        }
        if (next && next.senderName === curr.senderName && next.cleanBody) {
          next.attachedFilenames = Array.from(
            new Set([...curr.attachedFilenames, ...next.attachedFilenames])
          );
          continue;
        }
        if (prev && prev.senderName === curr.senderName) {
          prev.attachedFilenames = Array.from(
            new Set([...prev.attachedFilenames, ...curr.attachedFilenames])
          );
          continue;
        }
      }
      merged.push({
        senderName: curr.senderName,
        timestampLabel: curr.timestampLabel,
        body: curr.cleanBody,
        attachedFilenames: curr.attachedFilenames,
      });
    }
    const expanded: RawChatEntry[] = [];
    for (const entry of merged) {
      const dividerParts = entry.body
        ? entry.body
            .split(MANUAL_DIVIDER_RE)
            .map((b) => b.trim())
            .filter(Boolean)
        : [];
      const subBodies =
        dividerParts.length > 1
          ? dividerParts
          : entry.body
            ? splitBlankLineProducts(entry.body)
            : [];
      if (subBodies.length <= 1) {
        expanded.push(entry);
      } else {
        subBodies.forEach((subBody, subIdx) => {
          const subAttachments = extractAttachmentFilenames(subBody);
          expanded.push({
            senderName: entry.senderName,
            timestampLabel: entry.timestampLabel,
            body: stripAttachmentMarkers(subBody),
            attachedFilenames:
              subIdx === 0 && subAttachments.length === 0
                ? entry.attachedFilenames
                : subAttachments,
          });
        });
      }
    }
    return expanded;
  }

  // Fallback: manual divider-separated multi-post paste (---, ===, ***, ➖➖➖, ═══, •••)
  const dividerBlocks = clean
    .split(MANUAL_DIVIDER_RE)
    .map((b) => b.trim())
    .filter(Boolean);

  const manualBlocks =
    dividerBlocks.length > 1 ? dividerBlocks : splitBlankLineProducts(clean);

  return manualBlocks.map((block) => ({
    body: stripAttachmentMarkers(block),
    attachedFilenames: extractAttachmentFilenames(block),
  }));
}

export function parseWhatsAppGroupMessages(input: string): WhatsAppParsedGroupItem[] {
  const blocks = splitInputIntoBlocks(input);
  const items: WhatsAppParsedGroupItem[] = [];

  blocks.forEach((block, index) => {
    const body = block.body.trim();
    const hasAttachment = block.attachedFilenames.length > 0;
    const { imageUrls, videoUrls } = extractMediaUrlsFromText(body);
    const hasMediaUrl = imageUrls.length > 0 || videoUrls.length > 0;

    if (!body && !hasAttachment) return;

    const draft = parseWhatsAppCatalogPost(body);
    const hasProductSignal =
      draft.price > 0 ||
      hasAttachment ||
      hasMediaUrl ||
      Boolean(draft.title && body.split(/\r?\n/).length >= 1 && blocks.length === 1);

    if (!hasProductSignal) return;

    const fallbackTitle =
      draft.title ||
      stripLeadingDecorations(
        stripWhatsAppMarkdown(
          body
            .split(/\r?\n/)
            .map((l) => l.trim())
            .find((l) => /[A-Za-z\u0600-\u06ff]/.test(l)) || ''
        )
      ).slice(0, 120) ||
      (block.attachedFilenames[0]
        ? `منتج مرفق (${block.attachedFilenames[0]})`
        : `منتج من واتساب #${index + 1}`);

    const barcode = extractBarcodeFromText(body);
    const unitLabel = extractUnitLabel(body);
    const adHeadline = extractAdHeadline(body, draft.offerPrice);
    const isPromoOffer =
      typeof draft.offerPrice === 'number' &&
      draft.offerPrice > 0 &&
      draft.offerPrice < draft.price;

    items.push({
      id: `wa-item-${index + 1}-${Date.now()}`,
      title: fallbackTitle,
      description: draft.description || fallbackTitle,
      price: draft.price,
      offerPrice: draft.offerPrice,
      unitLabel,
      barcode,
      itemMode: isPromoOffer ? 'product_and_offer' : 'product',
      adHeadline,
      senderName: block.senderName,
      timestampLabel: block.timestampLabel,
      attachedFilenames: block.attachedFilenames,
      imageUrls,
      videoUrls,
      rawBlock: body,
    });
  });

  return items;
}

export interface MediaFileLike {
  name: string;
  type?: string;
}

export function isImageMediaFile(file: MediaFileLike): boolean {
  if (file.type?.startsWith('image/')) return true;
  return IMAGE_EXT_REGEX.test(file.name);
}

export function isVideoMediaFile(file: MediaFileLike): boolean {
  if (file.type?.startsWith('video/')) return true;
  return VIDEO_EXT_REGEX.test(file.name);
}

export interface MatchedMediaResult<TFile extends MediaFileLike> {
  matchedByIndex: Record<
    number,
    {
      imageFile?: TFile;
      videoFile?: TFile;
      extraFiles: TFile[];
    }
  >;
  unmatchedFiles: TFile[];
}

export function matchWhatsAppMediaFiles<TFile extends MediaFileLike>(
  items: WhatsAppParsedGroupItem[],
  files: TFile[]
): MatchedMediaResult<TFile> {
  const matchedByIndex: MatchedMediaResult<TFile>['matchedByIndex'] = {};
  const usedIndexes = new Set<number>();

  const normalizeName = (name: string) =>
    stripBidiMarks(name).split('/').pop()?.trim().toLowerCase() || '';

  items.forEach((item, itemIdx) => {
    const targetNames = new Set(item.attachedFilenames.map(normalizeName));
    if (targetNames.size === 0) return;

    let imageFile: TFile | undefined;
    let videoFile: TFile | undefined;
    const extraFiles: TFile[] = [];

    files.forEach((file, fileIdx) => {
      if (usedIndexes.has(fileIdx)) return;
      const cleanFileName = normalizeName(file.name);
      if (!targetNames.has(cleanFileName)) return;

      usedIndexes.add(fileIdx);
      if (isVideoMediaFile(file) && !videoFile) {
        videoFile = file;
      } else if (isImageMediaFile(file) && !imageFile) {
        imageFile = file;
      } else {
        extraFiles.push(file);
      }
    });

    if (imageFile || videoFile || extraFiles.length > 0) {
      matchedByIndex[itemIdx] = { imageFile, videoFile, extraFiles };
    }
  });

  // If there is only 1 parsed item and it lacks media, automatically pair the first unmatched image/video
  if (items.length === 1) {
    const slot = matchedByIndex[0] || { extraFiles: [] };
    files.forEach((file, fileIdx) => {
      if (usedIndexes.has(fileIdx)) return;
      if (isImageMediaFile(file) && !slot.imageFile) {
        slot.imageFile = file;
        usedIndexes.add(fileIdx);
      } else if (isVideoMediaFile(file) && !slot.videoFile) {
        slot.videoFile = file;
        usedIndexes.add(fileIdx);
      }
    });
    if (slot.imageFile || slot.videoFile || slot.extraFiles.length > 0) {
      matchedByIndex[0] = slot;
    }
  }

  const unmatchedFiles = files.filter((_, idx) => !usedIndexes.has(idx));
  return { matchedByIndex, unmatchedFiles };
}

export function sanitizeWhatsAppGroupUrl(rawUrl: string | undefined | null): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    const host = parsed.hostname.toLowerCase();
    const isWhatsAppDomain =
      host === 'chat.whatsapp.com' ||
      host === 'wa.me' ||
      host === 'whatsapp.com' ||
      host === 'www.whatsapp.com' ||
      host === 'api.whatsapp.com';
    return isWhatsAppDomain ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function resolveShareableMediaUrl(
  mediaUrl: string | undefined | null,
  originUrl?: string
): string | undefined {
  if (!mediaUrl || typeof mediaUrl !== 'string') return undefined;
  const trimmed = mediaUrl.trim();
  if (!trimmed || trimmed.startsWith('data:')) return undefined;
  if (trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('/')) {
    const cleanOrigin = (originUrl || '').replace(/\/+$/, '');
    return cleanOrigin ? `${cleanOrigin}${trimmed}` : trimmed;
  }
  return undefined;
}

export function buildWhatsAppGroupExportText(params: {
  store: Pick<StoreVendor, 'id' | 'name' | 'governorate' | 'district'>;
  entries: WhatsAppExportEntry[];
  originUrl?: string;
  customHeader?: string;
  groupName?: string;
  includeMediaLinks?: boolean;
}): string {
  const {
    store,
    entries,
    originUrl = '',
    customHeader,
    groupName,
    includeMediaLinks = true,
  } = params;

  const cleanOrigin = originUrl.replace(/\/+$/, '');
  const headerLine =
    customHeader?.trim() ||
    `🛍️ *تشكيلة وعروض ${store.name}*${groupName ? ` — (${groupName.trim()})` : ''}`;

  const sections: string[] = [
    headerLine,
    `📍 ${store.governorate} · ${store.district}`,
  ];

  entries.forEach((entry, idx) => {
    const { product, offer, kind } = entry;
    const isOffer = kind === 'offer' && offer && offer.offerPrice < offer.originalPrice;
    const lines: string[] = [];

    if (isOffer && offer) {
      const discountPct = Math.max(
        1,
        Math.round(((offer.originalPrice - offer.offerPrice) / offer.originalPrice) * 100)
      );
      lines.push(
        `🔥 *${offer.title || product.title}* (خصم ${discountPct}%)`
      );
      if (offer.title && offer.title !== product.title) {
        lines.push(`الصنف: ${product.title}`);
      }
      lines.push(
        `السعر الآن: *${offer.offerPrice.toLocaleString('en-US')} ر.ي* (بدلاً من ~${offer.originalPrice.toLocaleString('en-US')} ر.ي~)`
      );
      const remaining = Math.max(0, offer.maxQuantity - offer.soldQuantity);
      lines.push(`الكمية المتبقية بالعرض: ${remaining} ${product.unitLabel || 'قطعة'}`);
    } else {
      lines.push(`${idx + 1}. *${product.title}*`);
      lines.push(
        `السعر: *${product.price.toLocaleString('en-US')} ر.ي* / ${product.unitLabel || 'قطعة'}`
      );
    }

    const desc = (isOffer && offer?.description ? offer.description : product.description || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (desc) {
      lines.push(desc.slice(0, 220));
    }

    if (includeMediaLinks) {
      const shareImg = resolveShareableMediaUrl(product.image, cleanOrigin);
      const shareVid = resolveShareableMediaUrl(product.videoUrl, cleanOrigin);
      if (shareImg) lines.push(`🖼️ صورة المنتج: ${shareImg}`);
      if (shareVid) lines.push(`🎬 فيديو المنتج: ${shareVid}`);
    }

    sections.push(lines.join('\n'));
  });

  if (cleanOrigin) {
    sections.push(
      `🛒 *للطلب المباشر من متجرنا عبر المنصة:*\n${cleanOrigin}/?section=storefront&store=${encodeURIComponent(store.id)}`
    );
  }

  return sections.join('\n\n────────────────\n\n');
}

export function buildWhatsAppGroupShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}