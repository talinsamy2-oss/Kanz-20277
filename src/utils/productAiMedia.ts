export const PRODUCT_AI_IMAGE_MODEL = 'gemini-3.1-flash-lite-image';
export const PRODUCT_AI_IMAGE_HQ_MODEL = 'gemini-nano-banana-3';
export const PRODUCT_AI_VIDEO_MODEL = 'gemini-omni-1.2-flash';
export const MAX_AI_REFERENCE_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB

export type AllowedReferenceImageMime =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp';

export type ProductAiStylePresetId =
  | 'studio_clean'
  | 'luxury_gold'
  | 'yemeni_heritage'
  | 'natural_lifestyle'
  | 'modern_tech'
  | 'podium_3d';

export type ProductAiImageAspectRatio = '1:1' | '4:3' | '3:4' | '16:9' | '9:16';
export type ProductAiImageQuality = 'standard' | 'hd_2k';
export type ProductAiVideoAspectRatio = '9:16' | '16:9';
export type ProductAiVideoDuration = '5s' | '10s' | '15s';
export type ProductAiVideoResolution = '720p' | '1080p';
export type ProductAiMediaSubjectType =
  | 'product'
  | 'category'
  | 'blog_post'
  | 'ad_text';

export interface ProductAiStylePreset {
  id: ProductAiStylePresetId;
  labelAr: string;
  descriptionAr: string;
  promptDirective: string;
}

export const PRODUCT_AI_STYLE_PRESETS: ProductAiStylePreset[] = [
  {
    id: 'studio_clean',
    labelAr: 'استوديو تجاري نظيف',
    descriptionAr: 'خلفية محايدة وإضاءة متوازنة تبرز الصنف بوضوح',
    promptDirective:
      'Clean minimalist studio tabletop, neutral warm ivory backdrop, crisp balanced softbox lighting, natural soft shadow.',
  },
  {
    id: 'luxury_gold',
    labelAr: 'فخامة ذهبية راقية',
    descriptionAr: 'إضاءة دافئة مع لمسات رخامية وذهبية لعرض فاخر',
    promptDirective:
      'High-end luxury editorial commercial photography, dark travertine or honed marble surface, subtle warm golden rim lighting, rich specular highlights.',
  },
  {
    id: 'yemeni_heritage',
    labelAr: 'أصالة وتراث يمني',
    descriptionAr: 'طابع دافئ مستوحى من الحجر والخشب التراثي الأصيل',
    promptDirective:
      'Authentic artisanal Yemeni atmosphere, carved natural sandstone and warm aged cedar wood surface, golden sunlight beams, earthy tactile backdrop.',
  },
  {
    id: 'natural_lifestyle',
    labelAr: 'طبيعي وإضاءة نهارية',
    descriptionAr: 'مشهد يومي طبيعي يناسب الأغذية والمنتجات الطازجة',
    promptDirective:
      'Fresh organic daylight lifestyle scene, soft sunlit morning window glow, natural stone or linen surface, subtle botanical depth bokeh.',
  },
  {
    id: 'modern_tech',
    labelAr: 'عصري متألق (تك)',
    descriptionAr: 'مناسب للإلكترونيات والأجهزة والأدوات الحديثة',
    promptDirective:
      'Sleek modern industrial commercial backdrop, matte slate surface with refined cool-white architectural studio rim lighting, sharp precision detail.',
  },
  {
    id: 'podium_3d',
    labelAr: 'منصة عرض بارزة',
    descriptionAr: 'منصة هندسية ناعمة تضع الصنف في مركز الانتباه',
    promptDirective:
      'Sculpted architectural matte geometric pedestal in center frame, soft pastel neutral studio cyclorama background, dramatic hero spotlight.',
  },
];

const STYLE_PRESET_MAP = new Map<ProductAiStylePresetId, ProductAiStylePreset>(
  PRODUCT_AI_STYLE_PRESETS.map((p) => [p.id, p])
);

const ALLOWED_IMAGE_ASPECTS = new Set<ProductAiImageAspectRatio>([
  '1:1',
  '4:3',
  '3:4',
  '16:9',
  '9:16',
]);

const ALLOWED_VIDEO_ASPECTS = new Set<ProductAiVideoAspectRatio>(['9:16', '16:9']);
const ALLOWED_VIDEO_DURATIONS = new Set<ProductAiVideoDuration>(['5s', '10s', '15s']);
const ALLOWED_VIDEO_RESOLUTIONS = new Set<ProductAiVideoResolution>(['720p', '1080p']);
const ALLOWED_SUBJECT_TYPES = new Set<ProductAiMediaSubjectType>([
  'product',
  'category',
  'blog_post',
  'ad_text',
]);

const ALLOWED_REFERENCE_MIMES = new Set<AllowedReferenceImageMime>([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export interface ProductAiReferenceImage {
  mimeType: AllowedReferenceImageMime;
  data: string; // base64 without data: prefix
  byteLength: number;
}

export interface ValidatedProductAiMediaInput {
  title: string;
  description: string;
  category: string;
  price?: number;
  refinePrompt: string;
  stylePreset: ProductAiStylePresetId;
  aspectRatio: ProductAiImageAspectRatio;
  imageQuality: ProductAiImageQuality;
  videoAspectRatio: ProductAiVideoAspectRatio;
  videoDuration: ProductAiVideoDuration;
  videoResolution: ProductAiVideoResolution;
  subjectType: ProductAiMediaSubjectType;
  referenceImage?: ProductAiReferenceImage;
  localGeneratedFilename?: string;
}

export interface RawProductAiMediaRequest {
  title?: unknown;
  description?: unknown;
  category?: unknown;
  price?: unknown;
  refinePrompt?: unknown;
  stylePreset?: unknown;
  aspectRatio?: unknown;
  imageQuality?: unknown;
  videoAspectRatio?: unknown;
  videoDuration?: unknown;
  videoResolution?: unknown;
  subjectType?: unknown;
  referenceImageDataUrl?: unknown;
  referenceImageBase64?: unknown;
  referenceImageMimeType?: unknown;
  referenceImageUrl?: unknown;
}

export function sanitizeMediaPromptField(raw: unknown, maxLen: number): string {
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

export function resolveImageModelForQuality(
  quality: ProductAiImageQuality
): typeof PRODUCT_AI_IMAGE_MODEL | typeof PRODUCT_AI_IMAGE_HQ_MODEL {
  return quality === 'hd_2k' ? PRODUCT_AI_IMAGE_HQ_MODEL : PRODUCT_AI_IMAGE_MODEL;
}

export function isValidGeneratedMediaFilename(filename: unknown): filename is string {
  if (typeof filename !== 'string') return false;
  return /^[a-zA-Z0-9_-]{8,96}\.(png|jpg|jpeg|webp|svg|mp4|pdf)$/.test(filename);
}

export function extractLocalGeneratedMediaFilename(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  const prefix = '/api/media/generated/';
  if (!trimmed.startsWith(prefix)) return null;
  const candidate = trimmed.slice(prefix.length).split(/[?#]/)[0];
  return isValidGeneratedMediaFilename(candidate) ? candidate : null;
}

export function extensionFromMimeType(mime: string): 'png' | 'jpg' | 'webp' | 'svg' | 'mp4' | 'pdf' {
  const lower = mime.trim().toLowerCase();
  if (lower === 'image/jpeg' || lower === 'image/jpg') return 'jpg';
  if (lower === 'image/webp') return 'webp';
  if (lower === 'image/svg+xml') return 'svg';
  if (lower === 'application/pdf') return 'pdf';
  if (lower.startsWith('video/')) return 'mp4';
  return 'png';
}

export function mimeTypeFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  return 'image/png';
}

export function parseReferenceImagePayload(params: {
  dataUrl?: unknown;
  base64?: unknown;
  mimeType?: unknown;
}):
  | { valid: true; referenceImage?: ProductAiReferenceImage }
  | { valid: false; error: string } {
  const rawDataUrl =
    typeof params.dataUrl === 'string' ? params.dataUrl.trim() : '';
  const rawBase64 =
    typeof params.base64 === 'string' ? params.base64.trim() : '';
  const rawMime =
    typeof params.mimeType === 'string'
      ? params.mimeType.trim().toLowerCase()
      : '';

  if (!rawDataUrl && !rawBase64) {
    return { valid: true, referenceImage: undefined };
  }

  let mime = rawMime;
  let strippedBase64 = rawBase64;

  if (rawDataUrl) {
    if (!rawDataUrl.startsWith('data:')) {
      return {
        valid: false,
        error: 'صيغة الصورة المرجعية غير صالحة (يلزم Data URL بصيغة JPG/PNG/WebP).',
      };
    }
    const commaIdx = rawDataUrl.indexOf(',');
    if (commaIdx <= 5) {
      return {
        valid: false,
        error: 'تعذر قراءة بيانات الصورة المرجعية.',
      };
    }
    const header = rawDataUrl.slice(5, commaIdx);
    const body = rawDataUrl.slice(commaIdx + 1);
    const headerMatch = /^([^;]+);base64$/i.exec(header.trim());
    if (!headerMatch) {
      return {
        valid: false,
        error: 'نوع ترميز الصورة المرجعية غير مدعوم — يلزم Base64 صالح.',
      };
    }
    mime = headerMatch[1].trim().toLowerCase();
    strippedBase64 = body;
  }

  if (mime === 'image/jpg') {
    mime = 'image/jpeg';
  }

  if (!ALLOWED_REFERENCE_MIMES.has(mime as AllowedReferenceImageMime)) {
    return {
      valid: false,
      error:
        'نوع الصورة المرجعية غير مدعوم — يُسمح فقط بصور JPG أو PNG أو WebP.',
    };
  }

  const normalizedBase64 = strippedBase64.replace(/\s+/g, '');
  if (
    normalizedBase64.length < 24 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(normalizedBase64) ||
    normalizedBase64.length % 4 !== 0
  ) {
    return {
      valid: false,
      error: 'بيانات الصورة المرجعية تالفة أو ليست بترميز Base64 صحيح.',
    };
  }

  const padding = normalizedBase64.endsWith('==')
    ? 2
    : normalizedBase64.endsWith('=')
      ? 1
      : 0;
  const byteLength = Math.floor((normalizedBase64.length * 3) / 4) - padding;

  if (byteLength <= 0 || byteLength > MAX_AI_REFERENCE_IMAGE_BYTES) {
    return {
      valid: false,
      error:
        'حجم الصورة المرجعية كبير جداً (الحد الأقصى 3 ميجابايت). يرجى تصغير الصورة ثم المحاولة.',
    };
  }

  return {
    valid: true,
    referenceImage: {
      mimeType: mime as AllowedReferenceImageMime,
      data: normalizedBase64,
      byteLength,
    },
  };
}

export function validateProductAiMediaInput(
  raw: RawProductAiMediaRequest
):
  | { valid: true; data: ValidatedProductAiMediaInput }
  | { valid: false; error: string } {
  const rawSubjectType =
    typeof raw.subjectType === 'string'
      ? (raw.subjectType.trim() as ProductAiMediaSubjectType)
      : 'product';
  const subjectType: ProductAiMediaSubjectType = ALLOWED_SUBJECT_TYPES.has(
    rawSubjectType
  )
    ? rawSubjectType
    : 'product';

  const title = sanitizeMediaPromptField(raw.title, 140);
  if (title.length < 2) {
    return {
      valid: false,
      error:
        'العنوان مطلوب (اسم الصنف أو عنوان المنشور أو الحملة الإعلانية — حرفان على الأقل).',
    };
  }

  const maxDescriptionLength =
    subjectType === 'blog_post' || subjectType === 'ad_text' ? 2500 : 800;
  const description = sanitizeMediaPromptField(
    raw.description,
    maxDescriptionLength
  );
  if (
    (subjectType === 'blog_post' || subjectType === 'ad_text') &&
    description.length < 10
  ) {
    return {
      valid: false,
      error:
        'يرجى إدخال نص المنشور أو المقال أو النص الإعلاني (10 أحرف على الأقل) ليتم تحويله إلى فيديو أو صورة إبداعية.',
    };
  }

  const category = sanitizeMediaPromptField(raw.category, 80);
  const refinePrompt = sanitizeMediaPromptField(raw.refinePrompt, 400);

  const rawPreset =
    typeof raw.stylePreset === 'string'
      ? (raw.stylePreset.trim() as ProductAiStylePresetId)
      : 'studio_clean';
  const stylePreset: ProductAiStylePresetId = STYLE_PRESET_MAP.has(rawPreset)
    ? rawPreset
    : 'studio_clean';

  const rawAspect =
    typeof raw.aspectRatio === 'string'
      ? (raw.aspectRatio.trim() as ProductAiImageAspectRatio)
      : '1:1';
  const aspectRatio: ProductAiImageAspectRatio = ALLOWED_IMAGE_ASPECTS.has(rawAspect)
    ? rawAspect
    : '1:1';

  const imageQuality: ProductAiImageQuality =
    raw.imageQuality === 'hd_2k' ? 'hd_2k' : 'standard';

  const rawVideoAspect =
    typeof raw.videoAspectRatio === 'string'
      ? (raw.videoAspectRatio.trim() as ProductAiVideoAspectRatio)
      : '9:16';
  const videoAspectRatio: ProductAiVideoAspectRatio = ALLOWED_VIDEO_ASPECTS.has(
    rawVideoAspect
  )
    ? rawVideoAspect
    : '9:16';

  const rawVideoDuration =
    typeof raw.videoDuration === 'string'
      ? (raw.videoDuration.trim() as ProductAiVideoDuration)
      : '5s';
  const videoDuration: ProductAiVideoDuration = ALLOWED_VIDEO_DURATIONS.has(
    rawVideoDuration
  )
    ? rawVideoDuration
    : '5s';

  const rawVideoResolution =
    typeof raw.videoResolution === 'string'
      ? (raw.videoResolution.trim() as ProductAiVideoResolution)
      : '720p';
  const videoResolution: ProductAiVideoResolution = ALLOWED_VIDEO_RESOLUTIONS.has(
    rawVideoResolution
  )
    ? rawVideoResolution
    : '720p';

  let price: number | undefined;
  if (raw.price !== undefined && raw.price !== null && raw.price !== '') {
    const parsedPrice = Number(raw.price);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      return {
        valid: false,
        error: 'سعر الصنف المدخل غير صالح.',
      };
    }
    price = Math.round(parsedPrice);
  }

  const refCheck = parseReferenceImagePayload({
    dataUrl: raw.referenceImageDataUrl,
    base64: raw.referenceImageBase64,
    mimeType: raw.referenceImageMimeType,
  });
  if (!refCheck.valid) {
    return { valid: false, error: refCheck.error };
  }

  let localGeneratedFilename: string | undefined;
  if (
    !refCheck.referenceImage &&
    typeof raw.referenceImageUrl === 'string' &&
    raw.referenceImageUrl.trim()
  ) {
    const localName = extractLocalGeneratedMediaFilename(raw.referenceImageUrl);
    if (localName && !localName.endsWith('.mp4')) {
      localGeneratedFilename = localName;
    }
  }

  return {
    valid: true,
    data: {
      title,
      description,
      category,
      price,
      refinePrompt,
      stylePreset,
      aspectRatio,
      imageQuality,
      videoAspectRatio,
      videoDuration,
      videoResolution,
      subjectType,
      referenceImage: refCheck.referenceImage,
      localGeneratedFilename,
    },
  };
}

export function buildProductAdImagePrompt(
  input: Pick<
    ValidatedProductAiMediaInput,
    'title' | 'description' | 'category' | 'price' | 'refinePrompt'
  > &
    Partial<
      Pick<
        ValidatedProductAiMediaInput,
        'stylePreset' | 'aspectRatio' | 'subjectType'
      >
    >,
  hasReferenceImage: boolean
): string {
  const subjectType = input.subjectType || 'product';
  const isCategory = subjectType === 'category';
  const isBlogPost = subjectType === 'blog_post';
  const isAdText = subjectType === 'ad_text';
  const aspect = input.aspectRatio || '1:1';
  const style =
    STYLE_PRESET_MAP.get(input.stylePreset || 'studio_clean') ||
    PRODUCT_AI_STYLE_PRESETS[0];

  const subjectLabel = isBlogPost
    ? 'Blog post / article title'
    : isAdText
      ? 'Advertising campaign headline'
      : isCategory
        ? 'Category name'
        : 'Product name';

  const bodyLabel = isBlogPost
    ? 'Blog post narrative & key ideas to visualize'
    : isAdText
      ? 'Marketing ad copy & key selling points to visualize'
      : 'Merchant description';

  const productFacts = [
    `${subjectLabel}: ${input.title}`,
    input.category && !isCategory ? `Niche / Category: ${input.category}` : '',
    input.description ? `${bodyLabel}: ${input.description}` : '',
    input.price && !isCategory && !isBlogPost
      ? `Price tier context (do NOT print in image): ${input.price} YER`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const referenceInstructions = hasReferenceImage
    ? 'Use the attached reference product image as the exact hero subject. Preserve its shape, proportions, color, packaging, texture, and authentic details as closely as possible inside the elevated visual scene.'
    : isBlogPost
      ? 'Visualize the central story, atmosphere, and key themes from the blog post above into one cohesive editorial hero visual worthy of a high-converting social advertisement or article cover.'
      : isAdText
        ? 'Translate the advertising copy above into a vivid, persuasive commercial campaign photograph highlighting the main subject, emotion, and lifestyle benefit.'
        : isCategory
          ? 'Create a curated, iconic commercial e-commerce category showcase photograph artfully displaying representative hero items belonging strictly to the named category above.'
          : 'Create an accurate, realistic commercial e-commerce studio photograph matching the exact product name and description above. Do not substitute a different item and do not invent extra features, accessories, or unmentioned items.';

  const refineLine = input.refinePrompt
    ? `Advertiser visual adjustment notes: ${input.refinePrompt}.`
    : '';

  const goalHeader = isBlogPost
    ? `Generate one clean, high-resolution ${aspect} editorial promotional visual inspired by an advertiser blog post.`
    : isAdText
      ? `Generate one clean, high-resolution ${aspect} commercial advertising campaign visual based on marketing copy.`
      : `Generate one clean, high-resolution ${aspect} commercial ${isCategory ? 'storefront category banner' : 'product photograph'} suitable for an online marketplace.`;

  return [
    goalHeader,
    productFacts,
    referenceInstructions,
    `Visual scene & lighting direction: ${style.promptDirective} Sharp focus, crisp natural shadows, realistic materials.`,
    refineLine,
    'STRICT PROHIBITIONS: Do NOT render any text, letters, numbers, price tags, currency symbols, discount badges, watermarks, or invented brand logos inside the image. Pure commercial photography only.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function buildProductAdVideoPrompt(
  input: Pick<
    ValidatedProductAiMediaInput,
    'title' | 'description' | 'category' | 'price' | 'refinePrompt'
  > &
    Partial<
      Pick<
        ValidatedProductAiMediaInput,
        'stylePreset' | 'videoAspectRatio' | 'videoDuration' | 'subjectType'
      >
    >,
  hasReferenceImage: boolean
): string {
  const subjectType = input.subjectType || 'product';
  const isBlogPost = subjectType === 'blog_post';
  const isAdText = subjectType === 'ad_text';
  const isCategory = subjectType === 'category';
  const aspect = input.videoAspectRatio || '9:16';
  const duration = input.videoDuration || '5s';
  const isVertical = aspect === '9:16';
  const style =
    STYLE_PRESET_MAP.get(input.stylePreset || 'studio_clean') ||
    PRODUCT_AI_STYLE_PRESETS[0];

  const subjectLabel = isBlogPost
    ? 'Blog post / article headline'
    : isAdText
      ? 'Marketing ad copy headline'
      : isCategory
        ? 'Storefront category showcase'
        : 'Product name';

  const bodyLabel = isBlogPost
    ? 'Blog post narrative & key talking points to turn into visual scenes'
    : isAdText
      ? 'Marketing copy & call-to-action visual essence'
      : 'Merchant description';

  const productFacts = [
    `${subjectLabel}: ${input.title}`,
    input.category ? `Niche / Category: ${input.category}` : '',
    input.description ? `${bodyLabel}: ${input.description}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const referenceInstructions = hasReferenceImage
    ? 'Animate and showcase the exact subject shown in the attached reference image, preserving its shape, colors, packaging, and details faithfully across smooth camera motion.'
    : isBlogPost
      ? `Transform the blog post narrative above into a cohesive ${isVertical ? 'vertical 9:16 social reel' : 'widescreen 16:9 promotional video'} told through expressive real-world visual scenes.`
      : isAdText
        ? `Turn the marketing copy above into an engaging ${isVertical ? 'vertical 9:16' : 'widescreen 16:9'} commercial short video with dynamic visual storytelling.`
        : `Create a faithful ${isVertical ? 'vertical 9:16' : 'widescreen 16:9'} commercial product showcase video matching only the described product, without substituting another product or inventing unmentioned features.`;

  const pacingLine =
    duration === '15s'
      ? 'Pacing (15s multi-beat story): open with a captivating 3-second atmospheric hook, transition smoothly into rich close-up detail and real-world use, and conclude with a clean hero composition.'
      : duration === '10s'
        ? 'Pacing (10s): smooth establishing glide followed by a detailed hero close-up highlighting material craftsmanship and lighting.'
        : 'Pacing (5s): punchy, crisp hero camera push-in or gentle turntable reveal with immediate visual impact.';

  const refineLine = input.refinePrompt
    ? `Advertiser visual style & cinematography preference: ${input.refinePrompt}.`
    : '';

  return [
    `Create a crisp, engaging ${aspect} (${duration}) promotional commercial short video.`,
    productFacts,
    referenceInstructions,
    `Visual scene, motion & lighting: ${style.promptDirective} Smooth cinematic camera motion showcasing authentic texture, atmosphere, and highlights. ${pacingLine}`,
    refineLine,
    'STRICT PROHIBITIONS: Do NOT add any invented text overlays, captions, price tags, fake claims, discount badges, or invented logos inside the video frames.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function mapAiMediaError(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();

  if (
    lower.includes('missing_api_key') ||
    lower.includes('gemini_api_key') ||
    lower.includes('api key must be set') ||
    lower.includes('no api key')
  ) {
    return {
      status: 503,
      code: 'MISSING_API_KEY',
      message:
        'مفتاح Gemini AI غير مضبوط على الخادم (GEMINI_API_KEY). يرجى إعداده في إعدادات الأسرار مع مفتاح مدفوع لتوليد الصور والفيديو.',
    };
  }

  if (
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('aborterror') ||
    lower.includes('deadline_exceeded')
  ) {
    return {
      status: 504,
      code: 'AI_TIMEOUT',
      message:
        'انتهت مهلة الاستجابة من نموذج التوليد بالذكاء الاصطناعي. يرجى المحاولة مرة أخرى.',
    };
  }

  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    const isFreeTierBlocked =
      lower.includes('limit: 0') ||
      lower.includes('free_tier') ||
      lower.includes('free tier') ||
      lower.includes('billing details');
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message: isFreeTierBlocked
        ? 'يتطلب نموذج توليد الصور والفيديو بالذكاء الاصطناعي مفتاح API مدفوعاً ومفعّلاً بالفوترة (Paid API Key) في Google AI Studio، لأن الحصة المجانية لهذه النماذج تساوي 0 أو تم استهلاكها.'
        : 'تم بلوغ حد الحصة أو معدل الطلبات المتاح لنموذج التوليد حالياً. يرجى مراجعة حصة الحساب والفوترة أو الانتظار قليلاً ثم المحاولة.',
    };
  }

  if (
    lower.includes('not_found') ||
    lower.includes('404') ||
    lower.includes('model not found') ||
    lower.includes('unsupported model') ||
    lower.includes('not supported for')
  ) {
    return {
      status: 422,
      code: 'MODEL_UNAVAILABLE',
      message:
        'نموذج التوليد المطلوب غير متاح لهذا الحساب أو المفتاح حالياً. تأكد من تفعيل نماذج الصور والفيديو المدفوعة في AI Studio.',
    };
  }

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('permission_denied') ||
    lower.includes('billing')
  ) {
    return {
      status: 502,
      code: 'API_KEY_OR_BILLING_ERROR',
      message:
        'تعذر قبول مفتاح Gemini AI أو يتطلب النموذج حساباً مفعّلاً بالفوترة (Paid API Key) في Google AI Studio.',
    };
  }

  const cleanDetails = sanitizeMediaPromptField(raw, 180);
  return {
    status: 502,
    code: 'AI_GENERATION_FAILED',
    message: cleanDetails
      ? `تعذر توليد المادة الإعلانية من نموذج الذكاء الاصطناعي: ${cleanDetails}`
      : 'تعذر توليد المادة الإعلانية من نموذج الذكاء الاصطناعي حالياً.',
  };
}
