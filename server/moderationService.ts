import { GoogleGenAI } from '@google/genai';
import type {
  ContentReportTargetType,
  ModerationSettings,
  PlatformUser,
} from '../src/types/platform';
import {
  evaluateContentSafety,
  mergeModerationSettings,
  type ContentModerationResult,
} from '../src/utils/contentModerationEngine';

let cachedAiClient: GoogleGenAI | null = null;
let cachedAiKey = '';

function getServerGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!cachedAiClient || cachedAiKey !== apiKey) {
    cachedAiKey = apiKey;
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAiClient;
}

function parseDataImageUri(
  image?: string
): { mimeType: string; data: string } | null {
  if (!image || typeof image !== 'string') return null;
  const match = image
    .trim()
    .match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  if (match[2].length > 2_800_000) return null;
  return {
    mimeType: match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase(),
    data: match[2],
  };
}

export function isUserPostingRestricted(user: PlatformUser): {
  restricted: boolean;
  message?: string;
} {
  if (user.accountStatus !== 'active') {
    return {
      restricted: true,
      message: 'حسابك غير نشط حالياً ولا يمكنه النشر.',
    };
  }
  if (user.postingRestrictedUntil) {
    const untilMs = new Date(user.postingRestrictedUntil).getTime();
    if (Number.isFinite(untilMs) && untilMs > Date.now()) {
      return {
        restricted: true,
        message: `تم تقييد صلاحية النشر مؤقتاً لهذا الحساب حتى ${new Date(untilMs).toLocaleString('ar-YE')} بسبب مخالفات سابقة.`,
      };
    }
  }
  return { restricted: false };
}

export function applyOwnerWarningAndSanction(
  users: PlatformUser[],
  ownerUserId: string | undefined,
  options: { issueWarning?: boolean; suspendOwner?: boolean }
): { owner?: PlatformUser; sanctionApplied?: string } {
  if (!ownerUserId) return {};
  const owner = users.find((u) => u.id === ownerUserId);
  if (!owner || owner.role === 'admin') return { owner };

  if (options.suspendOwner) {
    owner.warningsCount = (owner.warningsCount || 0) + 1;
    owner.accountStatus = 'suspended';
    owner.postingRestrictedUntil = undefined;
    return {
      owner,
      sanctionApplied: 'تم تعليق حساب الناشر لمخالفة سياسات المنصة.',
    };
  }

  if (options.issueWarning) {
    const nextWarnings = (owner.warningsCount || 0) + 1;
    owner.warningsCount = nextWarnings;
    if (nextWarnings >= 3) {
      owner.accountStatus = 'suspended';
      return {
        owner,
        sanctionApplied: `تم تسجيل الإنذار رقم (${nextWarnings}) وتعليق الحساب تلقائياً.`,
      };
    }
    if (nextWarnings === 2) {
      owner.postingRestrictedUntil = new Date(
        Date.now() + 24 * 60 * 60 * 1000
      ).toISOString();
      return {
        owner,
        sanctionApplied: 'تم تسجيل الإنذار الثاني وتقييد النشر لمدة 24 ساعة.',
      };
    }
    return {
      owner,
      sanctionApplied: 'تم تسجيل إنذار أول في سجل الناشر.',
    };
  }

  return { owner };
}

export async function screenPublishedContent(params: {
  targetType: ContentReportTargetType | 'store';
  title: string;
  description?: string;
  price?: number;
  category?: string;
  image?: string;
  settings?: Partial<ModerationSettings> | null;
  isVerifiedPublisher?: boolean;
  useAiWhenAvailable?: boolean;
}): Promise<ContentModerationResult> {
  const cfg = mergeModerationSettings(params.settings);
  const baseResult = evaluateContentSafety({
    targetType: params.targetType,
    title: params.title,
    description: params.description,
    price: params.price,
    category: params.category,
    image: params.image,
    settings: cfg,
    isVerifiedPublisher: params.isVerifiedPublisher,
  });

  if (
    !cfg.enabled ||
    baseResult.decision === 'reject' ||
    !cfg.aiVisionModerationEnabled ||
    params.useAiWhenAvailable === false
  ) {
    return baseResult;
  }

  const ai = getServerGeminiClient();
  if (!ai) {
    return baseResult;
  }

  try {
    const inlineImage = parseDataImageUri(params.image);
    const promptText =
      `افحص هذا المحتوى قبل نشره في سوق إلكتروني يمني عام:\n` +
      `- النوع: ${params.targetType}\n` +
      `- العنوان: ${params.title}\n` +
      `- الوصف: ${params.description || 'غير متوفر'}\n` +
      `- الفئة: ${params.category || 'عام'}\n` +
      `- السعر: ${params.price ?? 'غير محدد'} ر.ي\n\n` +
      `حدد هل يحتوي النص أو الصورة على محتوى غير أخلاقي/إباحي، سلاح أو مخدرات أو مواد ممنوعة، احتيال، أو إدخال عبثي غير حقيقي.`;

    const inputPayload = inlineImage
      ? [
          {
            type: 'image' as const,
            mime_type: inlineImage.mimeType,
            data: inlineImage.data,
          },
          {
            type: 'text' as const,
            text: promptText,
          },
        ]
      : promptText;

    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-helium',
        input: inputPayload,
        system_instruction:
          'You are a strict marketplace trust & safety classifier for a Yemeni e-commerce app. Return JSON only with verdict ("approve" | "review" | "reject"), reasonAr (concise Arabic explanation), and flags (string array). Reject explicit, adult, drugs, weapons, scams, or obvious gibberish.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              verdict: {
                type: 'string',
                enum: ['approve', 'review', 'reject'],
              },
              reasonAr: { type: 'string' },
              flags: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['verdict', 'reasonAr', 'flags'],
          },
        },
      }),
      new Promise<null>((resolve) => {
        timeoutHandle = setTimeout(() => resolve(null), 3500);
      }),
    ]).finally(() => {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    });

    if (!interaction) return baseResult;

    const raw = (interaction.output_text || '').trim();
    if (!raw) return baseResult;

    const parsed = JSON.parse(raw) as {
      verdict?: 'approve' | 'review' | 'reject';
      reasonAr?: string;
      flags?: string[];
    };

    if (parsed.verdict === 'reject') {
      return {
        decision: 'reject',
        moderationStatus: 'rejected',
        severity: 'high',
        category: 'unethical_or_prohibited',
        reason:
          parsed.reasonAr?.trim() ||
          'تم رفض المحتوى آلياً لمخالفة ضوابط الأمان والأخلاق العامة.',
        flags:
          Array.isArray(parsed.flags) && parsed.flags.length > 0
            ? parsed.flags.slice(0, 5)
            : ['رفض آلي من فاحص السلامة'],
      };
    }

    if (parsed.verdict === 'review') {
      const mergedFlags = Array.from(
        new Set([
          ...baseResult.flags,
          ...(Array.isArray(parsed.flags) ? parsed.flags.slice(0, 4) : []),
        ])
      );
      return {
        decision: 'review',
        moderationStatus: 'pending_review',
        severity: 'medium',
        category: 'absurd_or_spam',
        reason:
          parsed.reasonAr?.trim() ||
          'تم تحويل العنصر للمراجعة الإدارية للتحقق من سلامته وجودته.',
        flags:
          mergedFlags.length > 0 ? mergedFlags : ['اشتباه يتطلب مراجعة إدارية'],
      };
    }
  } catch {
    // Fall back safely to deterministic rules if upstream AI is temporarily unavailable
  }

  return baseResult;
}
