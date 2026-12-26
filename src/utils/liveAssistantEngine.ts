import type {
  CurrencyConfig,
  SupportedCurrencyCode,
  TransportVehicleType,
  WalletProvider,
} from '../types/platform';
import {
  DEFAULT_CURRENCY_CONFIG,
  convertFromBaseYer,
  formatCurrencyAmount,
} from './currencyEngine';
import {
  parseLiveUiCommand,
  type LiveUiActionDirective,
} from './liveUiAgent';

export type LiveConnectionState =
  | 'idle'
  | 'connecting'
  | 'live'
  | 'reconnecting'
  | 'error';

export function computeLiveReconnectDelay(attempt: number): number {
  const safeAttempt = Math.max(0, Math.min(10, Math.floor(Number(attempt) || 0)));
  return Math.min(30_000, 1_000 * 2 ** safeAttempt);
}

export type LiveWorkflowStage =
  | 'intent'
  | 'draft_review'
  | 'confirming'
  | 'tracking';

export type LiveMilestoneId =
  | 'request'
  | 'measure_prep'
  | 'approval'
  | 'details'
  | 'execution'
  | 'paid';

export interface LiveMilestoneStepDef {
  id: LiveMilestoneId;
  stepNumber: number;
  labelAr: string;
}

export const LIVE_MILESTONE_STEPS: LiveMilestoneStepDef[] = [
  { id: 'request', stepNumber: 1, labelAr: 'طلب' },
  { id: 'measure_prep', stepNumber: 2, labelAr: 'تجهيز' },
  { id: 'approval', stepNumber: 3, labelAr: 'موافقة' },
  { id: 'details', stepNumber: 4, labelAr: 'تفاصيل' },
  { id: 'execution', stepNumber: 5, labelAr: 'تنفيذ' },
  { id: 'paid', stepNumber: 6, labelAr: 'مؤكد' },
];

export type LiveTaskCategory =
  | 'daily_briefing'
  | 'browse_marketplace'
  | 'schedule_appointment'
  | 'accept_craft_quote'
  | 'send_craft_quote'
  | 'advance_order'
  | 'accept_driver_job'
  | 'payment_reminder'
  | 'navigate_section'
  | 'search_healthcare'
  | 'search_jobs'
  | 'find_nearby'
  | 'ask_knowledge'
  | 'admin_overview'
  | 'record_dev_note'
  | 'list_dev_notes'
  | 'ui_interact'
  | 'purchase'
  | 'craft_booking'
  | 'transport_booking'
  | 'wallet_topup'
  | 'order_tracking'
  | 'confirm'
  | 'unknown';

export type LiveBrowseItemKind =
  | 'product'
  | 'store'
  | 'craftsman'
  | 'haraj'
  | 'real_estate'
  | 'healthcare'
  | 'job'
  | 'dev_note'
  | 'admin_stat';

export interface LiveBrowseItem {
  kind: LiveBrowseItemKind;
  id: string;
  title: string;
  subtitle: string;
  priceYer?: number;
  image?: string;
  storeId?: string;
  governorate?: string;
  rating?: number;
  badge?: string;
  adminTab?: string;
  section?: LiveNavigationTarget['section'];
  actionType:
    | 'buy'
    | 'book_craft'
    | 'open_store'
    | 'open_haraj'
    | 'open_real_estate'
    | 'open_healthcare'
    | 'open_job'
    | 'open_admin_tab'
    | 'open_dev_note';
}

export interface LiveBriefingItem {
  id: string;
  kind: 'order' | 'craft_quote' | 'transport' | 'wallet';
  title: string;
  subtitle: string;
  statusLabelAr: string;
  badge: string;
  amountYer?: number;
  trackingCode?: string;
  suggestedPrompt?: string;
  suggestedLabelAr?: string;
}

export interface LivePaymentReminderInfo {
  id: string;
  targetName: string;
  trackingCode: string;
  amountYer: number;
  currencyCode: SupportedCurrencyCode;
  displayAmount: number;
  paymentLink: string;
  messageTextAr: string;
}

export interface LiveNavigationTarget {
  section:
    | 'storefront'
    | 'transport'
    | 'haraj'
    | 'real_estate'
    | 'healthcare'
    | 'jobs'
    | 'tracking'
    | 'craftsman'
    | 'merchant'
    | 'business'
    | 'medical'
    | 'doctor'
    | 'driver'
    | 'admin';
  adminTab?: string;
  storeId?: string;
  labelAr: string;
}

export interface LiveAdminTabDescriptor {
  id: string;
  labelAr: string;
  pattern: RegExp;
}

export const LIVE_ADMIN_TAB_REGISTRY: LiveAdminTabDescriptor[] = [
  { id: 'dev_notes', labelAr: 'ملاحظات التطوير', pattern: /ملاحظات التطوير|سجل التطوير|تذاكر التطوير|dev.?notes/i },
  { id: 'overview', labelAr: 'نظرة عامة', pattern: /نظره عامه|نظرة عامة|الرئيسيه للاداره|رئيسية الإدارة|ملخص لوحه|ملخص لوحة/i },
  { id: 'live_ops', labelAr: 'مركز العمليات الحية', pattern: /العمليات الحيه|العمليات الحية|مركز العمليات|التشغيل المباشر/i },
  { id: 'moderation', labelAr: 'حماية المحتوى والرقابة', pattern: /حمايه المحتوى|حماية المحتوى|الرقابه|الرقابة|البلاغات|المخالفات/i },
  { id: 'community_hub', labelAr: 'المستشفيات والوظائف', pattern: /اداره المستشفيات|إدارة المستشفيات|اداره الوظائف|إدارة الوظائف|تبويب الوظائف|تبويب الصحه/i },
  { id: 'vscodroid_sync', labelAr: 'الربط مع VsCodroid والتحديثات', pattern: /vscodroid|التحديثات|المزامنه|المزامنة/i },
  { id: 'marketplace_styles', labelAr: 'هندسة الواجهات والأنماط', pattern: /هندسه الواجهات|هندسة الواجهات|الأنماط|الانماط|تصميم السوق/i },
  { id: 'content', labelAr: 'الواجهات والإعلانات', pattern: /الواجهات والاعلانات|الواجهات والإعلانات|المحتوى|البانرات/i },
  { id: 'ai_voice', labelAr: 'أصوات وشخصيات الذكاء', pattern: /اصوات الذكاء|أصوات الذكاء|شخصيات الذكاء|استوديو الصوت|اللهجات/i },
  { id: 'ai_libraries', labelAr: 'مكتبات الذكاء والنموذج السيادي', pattern: /مكتبات الذكاء|النموذج السيادي|النموذج الخاص|فجوات المعرفه|فجوات المعرفة|تدريب النموذج|قياس الدقه|قياس الدقة/i },
  { id: 'commissions', labelAr: 'العمولات والمحافظ الرسمية', pattern: /العمولات|المحافظ الرسميه|المحافظ الرسمية|الرسوم|أسعار الصرف الإدارية/i },
  { id: 'categories', labelAr: 'الأقسام الرئيسية والفرعية', pattern: /الاقسام الرئيسيه|الأقسام الرئيسية|التصنيفات|الاقسام الفرعيه|الأقسام الفرعية/i },
  { id: 'catalog', labelAr: 'المتاجر والمنتجات والطلبات', pattern: /اداره المتاجر|إدارة المتاجر|الكتالوج|المنتجات والطلبات|مراجعه المتاجر/i },
  { id: 'finance', labelAr: 'المالية والحوالات', pattern: /الماليه|المالية|الحوالات|شحن المحافظ|التحويلات الماليه|التحويلات المالية/i },
  { id: 'reconciliation', labelAr: 'المطابقة والتسويات', pattern: /المطابقه|المطابقة|التسويات|الجرد المالي/i },
  { id: 'engagement', labelAr: 'تحليلات التفاعل', pattern: /تحليلات التفاعل|الاحصائيات|الإحصائيات|التقارير التفاعليه/i },
  { id: 'disputes', labelAr: 'إدارة النزاعات والتحكيم', pattern: /النزاعات|التحكيم|الشكاوى|الاعتراضات/i },
  { id: 'payment_methods', labelAr: 'بوابات الدفع والتقارير', pattern: /بوابات الدفع|طرق الدفع|وسائل الدفع/i },
  { id: 'accounts', labelAr: 'الموظفون والحسابات', pattern: /الموظفين|الموظفون|الحسابات|الموافقات|اعتماد الحسابات|الصلاحيات|rbac/i },
  { id: 'locations', labelAr: 'محافظات ومديريات اليمن', pattern: /المحافظات|المديريات|المناطق|المواقع الجغرافيه/i },
  { id: 'security', labelAr: 'الأمان والدردشة', pattern: /الامان|الأمان|الدردشه|الدردشة|سجل التدقيق|الرقابه الامنيه|otp/i },
  { id: 'database', labelAr: 'قاعدة البيانات والنسخ', pattern: /قاعده البيانات|قاعدة البيانات|النسخ الاحتياطي|الاستعاده|الاستعادة|backup/i },
];

export function extractAdminTabTarget(text: string): { id: string; labelAr: string } | undefined {
  const norm = normalizeArabicDigits(text).trim();
  for (const tab of LIVE_ADMIN_TAB_REGISTRY) {
    if (tab.pattern.test(norm)) {
      return { id: tab.id, labelAr: tab.labelAr };
    }
  }
  return undefined;
}

export interface LivePaymentOptionSummary {
  code: WalletProvider;
  nameAr: string;
  requiresReference: boolean;
  accountNumber?: string;
  instructions?: string;
}

export interface LiveOrderDraft {
  kind: 'order';
  draftId: string;
  storeId: string;
  storeName: string;
  vendorType: string;
  items: {
    productId: string;
    title: string;
    qty: number;
    unitPriceYer: number;
    image?: string;
    unitLabel?: string;
  }[];
  subtotalYer: number;
  deliveryFeeYer: number;
  totalPayableYer: number;
  pickupGovernorate: string;
  pickupDistrict: string;
  dropoffGovernorate: string;
  dropoffDistrict: string;
  dropoffAddress: string;
  currencyCode: SupportedCurrencyCode;
  displayTotal: number;
  exchangeRate: number;
  codEligible: boolean;
  codReason?: string;
  walletBalanceYer: number;
  canPayFromWallet: boolean;
  availablePaymentMethods: LivePaymentOptionSummary[];
}

export interface LiveCraftQuoteDraft {
  kind: 'craft_quote';
  draftId: string;
  storeId: string;
  storeName: string;
  serviceCategory: string;
  problemTitle: string;
  problemDescription: string;
  governorate: string;
  district: string;
  address: string;
  preferredDate?: string;
  preferredSlot?: string;
  urgency: 'normal' | 'urgent' | 'emergency';
  estimatedInspectionFeeYer?: number;
  currencyCode: SupportedCurrencyCode;
}

export interface LiveTransportDraft {
  kind: 'transport';
  draftId: string;
  transportType: 'cargo' | 'passenger';
  vehicleType: TransportVehicleType;
  cargoTitle: string;
  cargoDescription: string;
  pickupGovernorate: string;
  pickupDistrict: string;
  pickupAddress: string;
  dropoffGovernorate: string;
  dropoffDistrict: string;
  dropoffAddress: string;
  recipientName: string;
  recipientPhone: string;
  estimatedTariffYer: number;
  customerBudgetYer: number;
  currencyCode: SupportedCurrencyCode;
  displayTotal: number;
  walletBalanceYer: number;
  canPayFromWallet: boolean;
  availablePaymentMethods: LivePaymentOptionSummary[];
}

export interface LiveWalletTopupDraft {
  kind: 'wallet_topup';
  draftId: string;
  amountYer: number;
  currencyCode: SupportedCurrencyCode;
  displayAmount: number;
  walletProvider: WalletProvider;
  referenceCode?: string;
  availablePaymentMethods: LivePaymentOptionSummary[];
}

export type LiveActionDraft =
  | LiveOrderDraft
  | LiveCraftQuoteDraft
  | LiveTransportDraft
  | LiveWalletTopupDraft;

export interface LiveCompletedReceipt {
  kind: 'order' | 'craft_quote' | 'transport' | 'wallet_topup';
  id: string;
  trackingCode?: string;
  deliveryPin?: string;
  status: string;
  statusLabelAr: string;
  totalYer?: number;
  currencyCode?: SupportedCurrencyCode;
  displayTotal?: number;
  summaryAr: string;
  createdAt: string;
}

export interface LiveTranscriptEntry {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: string;
  interim?: boolean;
}

export interface LiveWorkflowStepDef {
  stage: LiveWorkflowStage;
  stepNumber: number;
  labelAr: string;
  shortDescAr: string;
}

export const LIVE_WORKFLOW_STEPS: LiveWorkflowStepDef[] = [
  {
    stage: 'intent',
    stepNumber: 1,
    labelAr: 'التحديد',
    shortDescAr: 'افهم طلبك وحدد المنتج أو الحجز',
  },
  {
    stage: 'draft_review',
    stepNumber: 2,
    labelAr: 'الدفع',
    shortDescAr: 'مراجعة الفاتورة والعنوان وطريقة السداد',
  },
  {
    stage: 'confirming',
    stepNumber: 3,
    labelAr: 'التأكيد',
    shortDescAr: 'اعتماد العملية وحجز الضمان',
  },
  {
    stage: 'tracking',
    stepNumber: 4,
    labelAr: 'التتبع',
    shortDescAr: 'متابعة التوصيل ورمز الاستلام',
  },
];

export function computeLiveWorkflowStage(input: {
  hasDraft: boolean;
  isSubmitting: boolean;
  hasReceipt: boolean;
}): LiveWorkflowStage {
  if (input.hasReceipt) return 'tracking';
  if (input.isSubmitting) return 'confirming';
  if (input.hasDraft) return 'draft_review';
  return 'intent';
}

export function computeLiveMilestoneCompletedCount(input: {
  hasBriefingOrBrowse: boolean;
  hasDraft: boolean;
  isSubmitting: boolean;
  hasReceipt: boolean;
  hasReminder?: boolean;
  receiptStatus?: string;
}): number {
  if (input.hasReceipt) {
    const st = (input.receiptStatus || '').toLowerCase();
    if (
      st === 'delivered' ||
      st === 'verified' ||
      st === 'completed' ||
      st === 'accepted' ||
      st === 'awaiting_driver'
    ) {
      return 6;
    }
    return 5;
  }
  if (input.hasReminder) return 6;
  if (input.isSubmitting) return 4;
  if (input.hasDraft) return 3;
  if (input.hasBriefingOrBrowse) return 2;
  return 1;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const clean = (base64 || '').trim();
  if (!clean) return new Uint8Array(0);
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(clean, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(clean);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Encodes Float32 PCM samples [-1, 1] into little-endian signed 16-bit PCM base64
 * for Gemini Live API (`audio/pcm;rate=16000`).
 */
export function pcm16FloatToBase64(float32: Float32Array): string {
  if (!float32 || float32.length === 0) return '';
  const bytes = new Uint8Array(float32.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < float32.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, float32[i]));
    const int16 = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff);
    view.setInt16(i * 2, int16, true);
  }
  return bytesToBase64(bytes);
}

/**
 * Decodes little-endian signed 16-bit PCM base64 from Gemini Live API (`24kHz`)
 * into Float32 samples [-1, 1] for Web Audio playback.
 */
export function base64ToPcm16Float32(base64: string): Float32Array {
  const bytes = base64ToBytes(base64);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  if (sampleCount <= 0) return new Float32Array(0);
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    const int16 = view.getInt16(i * 2, true);
    out[i] = int16 / 32768;
  }
  return out;
}

export interface ParsedLiveIntent {
  kind: LiveTaskCategory;
  query: string;
  quantity: number;
  paymentHint?: WalletProvider | 'wallet';
  trackingCode?: string;
  urgency?: 'normal' | 'urgent' | 'emergency';
  amountYer?: number;
  vehicleType?: TransportVehicleType;
  preferredDate?: string;
  preferredSlot?: string;
  browseScope?: 'all' | 'product' | 'store' | 'craftsman' | 'haraj' | 'real_estate';
  navigationSection?: LiveNavigationTarget['section'];
  adminTab?: string;
  uiDirective?: LiveUiActionDirective;
}

const ARABIC_DIGIT_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function normalizeArabicDigits(text: string): string {
  return (text || '').replace(/[٠-٩]/g, (d) => ARABIC_DIGIT_MAP[d] ?? d);
}

export function extractSchedulePreference(text: string): {
  preferredDate: string;
  preferredSlot: string;
} {
  const norm = normalizeArabicDigits(text);
  const now = new Date();
  let dateStr = now.toISOString().slice(0, 10);
  if (/بعد\s*بكره|بعد\s*بكرة|بعد\s*غد/i.test(norm)) {
    const d = new Date(now.getTime() + 2 * 86_400_000);
    dateStr = d.toISOString().slice(0, 10);
  } else if (/بكره|بكرة|غدا|غداً/i.test(norm)) {
    const d = new Date(now.getTime() + 86_400_000);
    dateStr = d.toISOString().slice(0, 10);
  }

  const timeMatch = norm.match(
    /(?:الساعه|الساعة|ساعة|at)?\s*(\d{1,2})(?::(\d{2}))?\s*(صباحاً|صباحا|الصباح|ظهراً|ظهر|الظهر|عصراً|عصر|العصر|مساءً|مساء|المساء)?/i
  );
  let slotStr = '02:30 العصر';
  if (timeMatch && timeMatch[1]) {
    const hr = timeMatch[1];
    const min = timeMatch[2] || '00';
    const period =
      timeMatch[3] ||
      (/صباح/i.test(norm)
        ? 'صباحاً'
        : /ظهر/i.test(norm)
          ? 'ظهراً'
          : /عصر/i.test(norm)
            ? 'العصر'
            : /مساء/i.test(norm)
              ? 'مساءً'
              : '');
    slotStr = `${hr}:${min}${period ? ` ${period}` : ''}`.trim();
  } else if (/صباح/i.test(norm)) {
    slotStr = '09:30 صباحاً';
  } else if (/ظهر/i.test(norm)) {
    slotStr = '12:30 ظهراً';
  } else if (/عصر/i.test(norm)) {
    slotStr = '03:30 العصر';
  } else if (/مساء/i.test(norm)) {
    slotStr = '06:30 مساءً';
  }

  return { preferredDate: dateStr, preferredSlot: slotStr };
}

export function extractNavigationTarget(
  text: string
): LiveNavigationTarget['section'] | undefined {
  const lower = normalizeArabicDigits(text).toLowerCase();
  if (/الحراج|حراج|مزاد|مستعمل/i.test(lower)) return 'haraj';
  if (/العقار|عقارات|شقه|شقة|ارض|أرض|بيت|فيلا/i.test(lower)) return 'real_estate';
  if (/المستشف|المستشفيات|مستشفى|العياد|عيادات|الصحه|الصحة|الرعايه الصحيه|الرعاية الصحية|صيدلي/i.test(lower)) return 'healthcare';
  if (/الوظائف|وظائف|وظيفه|وظيفة|شواغر|التوظيف|يمن اتش ار/i.test(lower)) return 'jobs';
  if (/بوابه السائق|بوابة السائق|لوحه السائق|لوحة السائق/i.test(lower)) return 'driver';
  if (/بوابه التاجر|بوابة التاجر|لوحه التاجر|لوحة التاجر/i.test(lower)) return 'merchant';
  if (/كنز اعمال|كنز أعمال|الفواتير|المحاسبه|المحاسبة|المخزون/i.test(lower)) return 'business';
  if (/البوابه الطبيه|البوابة الطبية|لوحه الطبيب|لوحة الطبيب|بوابه العياده|بوابة العيادة|المركز الطبي|بوابه المستشفى|بوابة المستشفى|بوابه الصيدليه|بوابة الصيدلية/i.test(lower)) return 'medical';
  if (/بوابه المهن|بوابة المهن|الحرفيين|الفنيين/i.test(lower)) return 'craftsman';
  if (/لوحه الاداره|لوحة الإدارة|لوحة التحكم|الاداره|الإدارة/i.test(lower)) return 'admin';
  if (/التتبع|تتبع الطلب/i.test(lower)) return 'tracking';
  if (/قسم النقل|النقل المباشر|الشحن المباشر/i.test(lower)) return 'transport';
  if (/المتاجر|السوق|الاقسام|الأقسام|الرئيسيه|الرئيسية/i.test(lower)) return 'storefront';
  return undefined;
}

export function parseLiveCommandToActionIntent(rawCommand: string): ParsedLiveIntent {
  const normalized = normalizeArabicDigits(rawCommand).trim();
  const lower = normalized.toLowerCase();

  if (!normalized) {
    return { kind: 'unknown', query: '', quantity: 1 };
  }

  const trackingMatch = normalized.match(/\b(KNZ-\d{3,6}|TR-\d{3,6})\b/i);

  // Payment reminder / invoice link (checked before generic trackingMatch so "تذكير دفع KNZ-1234" routes correctly)
  if (
    /تذكير دفع|تذكير سداد|ارسل تذكير|أرسل تذكير|ارسال تذكير|رابط الدفع|ارسل الفاتور|أرسل الفاتور|مطالبه سداد|مطالبة سداد|فاتوره سداد|فاتورة سداد/i.test(
      lower
    )
  ) {
    return {
      kind: 'payment_reminder',
      query: normalized,
      quantity: 1,
      trackingCode: trackingMatch ? trackingMatch[1].toUpperCase() : undefined,
    };
  }

  // Tracking code detection (KNZ-1234 or TR-1234)
  if (
    trackingMatch ||
    /تتبع|وين طلبي|حالة الطلب|شحنتي|رمز الاستلام|pin/i.test(lower)
  ) {
    return {
      kind: 'order_tracking',
      query: normalized,
      quantity: 1,
      trackingCode: trackingMatch ? trackingMatch[1].toUpperCase() : undefined,
    };
  }

  // Explicit confirmation command
  if (
    /^(نعم|أكد|تاكيد|تأكيد|اعتمد|موافق|نفذ|نفّذ|خلاص تم|اتمام|إتمام|confirm|yes)(?=$|\s|[،.!؟])/i.test(
      normalized
    ) &&
    normalized.length <= 40
  ) {
    return { kind: 'confirm', query: normalized, quantity: 1 };
  }

  // Daily briefing ("في شي جديد؟" / "وش الجديد؟" / "ملخص اليوم")
  if (
    /وش الجديد|ايش الجديد|في شي جديد|شي جديد|هل يوجد جديد|ملخص اليوم|التقرير اليومي|الاشعارات|الإشعارات|اخبار الطلبات|أخبار الطلبات|المستجدات|مهامي اليوم|ما الجديد/i.test(
      lower
    )
  ) {
    return { kind: 'daily_briefing', query: normalized, quantity: 1 };
  }

  // Accept craft quote
  if (/وافق على التسعير|اقبل التسعير|اعتماد التسعير|قبول العرض|اقبل عرض الفني/i.test(lower)) {
    return { kind: 'accept_craft_quote', query: normalized, quantity: 1 };
  }

  // Craftsman sending quote price
  if (/سعر المعاين|ارسل تسعير|أرسل تسعير|تسعير الطلب|حدد سعر/i.test(lower)) {
    const numMatch = normalized.match(/\b(\d{3,7})\b/);
    return {
      kind: 'send_craft_quote',
      query: normalized,
      quantity: 1,
      amountYer: numMatch ? Number(numMatch[1]) : undefined,
    };
  }

  // Merchant advancing order
  if (/جهز الطلب|تجهيز الطلب|اكد الطلب كتاجر|تأكيد طلب العميل|مرر الطلب|ترقيه الطلب/i.test(lower)) {
    return { kind: 'advance_order', query: normalized, quantity: 1 };
  }

  // Driver accepting open job
  if (/اقبل المشوار|اقبل التوصيل|اقبل الشحنه|اقبل الشحنة|خذ الطلب|استلم المهمه/i.test(lower)) {
    return { kind: 'accept_driver_job', query: normalized, quantity: 1 };
  }

  // Development note recording ("سجل ملاحظة تطوير..." / "دوّن ملاحظة...")
  if (
    /^(?:لو\s+سمحت\s+)?(?:سجل|سجّل|أضف|اضف|اكتب|دوّن|دون|احفظ|ارسل|أرسل)\s+(?:لي\s+)?(?:ملاحظة\s+تطوير|ملاحظه\s+تطوير|ملاحظة\s+للتطوير|ملاحظه\s+للتطوير|ملاحظة|ملاحظه|فكرة\s+تطوير|بلاغ\s+تطوير|مهمة\s+تطوير|تذكرة\s+تطوير)/i.test(
      normalized
    )
  ) {
    return { kind: 'record_dev_note', query: normalized, quantity: 1 };
  }

  // Listing development notes
  if (
    /ملاحظات التطوير|سجل الملاحظات|تذاكر التطوير|اعرض الملاحظات|اظهر الملاحظات|مهام التطوير/i.test(
      lower
    ) &&
    !/^(?:افتح|انتقل|ودني|اذهب|خذني|روح)\s+/i.test(lower)
  ) {
    return { kind: 'list_dev_notes', query: normalized, quantity: 1 };
  }

  // Admin live overview / pending approvals / disputes summary
  if (
    /ملخص لوحة|ملخص لوحه|حالة العمليات|حاله العمليات|ملخص الإدارة|ملخص الادارة|الموافقات المعلقة|الموافقات المعلقه|الحسابات المعلقة|الحسابات المعلقه|النزاعات المفتوحة|النزاعات المفتوحه|مهام المدير|وضع المنصة|وضع المنصه|إحصائيات المنصة|احصائيات المنصة/i.test(
      lower
    )
  ) {
    return { kind: 'admin_overview', query: normalized, quantity: 1 };
  }

  // Live UI control commands (compound navigate+search/click, in-screen search, click button, fill field, scroll, list controls)
  const uiDirective = parseLiveUiCommand(normalized, (areaText) => {
    const lowerArea = normalizeArabicDigits(areaText).toLowerCase();
    const adminTab = extractAdminTabTarget(areaText);
    if (
      adminTab &&
      !(/المستشفيات والعيادات|الوظائف الشاغرة/.test(lowerArea) && !/إدارة|ادارة|لوحة|لوحه|تبويب/.test(lowerArea))
    ) {
      return { section: 'admin', adminTab: adminTab.id };
    }
    const navSec = extractNavigationTarget(areaText);
    return navSec ? { section: navSec } : null;
  });
  if (uiDirective) {
    return {
      kind: 'ui_interact',
      query: normalized,
      quantity: 1,
      navigationSection: uiDirective.section,
      adminTab: uiDirective.adminTab,
      uiDirective,
    };
  }

  // Section & Admin tab navigation commands
  if (/^(?:افتح|انتقل|ودني|اذهب|اظهر|اعرض|خذني|روح)(?=$|\s)/i.test(lower)) {
    const adminTab = extractAdminTabTarget(normalized);
    if (adminTab && !(/المستشفيات والعيادات|الوظائف الشاغرة/.test(lower) && !/إدارة|ادارة|لوحة|لوحه|تبويب/.test(lower))) {
      return {
        kind: 'navigate_section',
        query: normalized,
        quantity: 1,
        navigationSection: 'admin',
        adminTab: adminTab.id,
      };
    }
    const navTarget = extractNavigationTarget(normalized);
    if (navTarget) {
      return {
        kind: 'navigate_section',
        query: normalized,
        quantity: 1,
        navigationSection: navTarget,
      };
    }
  }

  // Appointment scheduling ("حدد موعد" / "بكرة الساعة 2:30 العصر") — exclude delivery ETA questions
  if (
    (/حدد\s*موعد|تحديد\s*موعد|احجز\s*موعد|حجز\s*موعد|جدول\s*زيار|جدولة\s*زيار|موعد\s*(?:ال)?معاين|موعد\s*(?:ال)?فحص|تغيير\s*(?:ال)?موعد|بكره الساعه|بكرة الساعة|غدا الساعه|غداً الساعة|تحديد وقت|الزياره الساعه|الزيارة الساعة/i.test(
      lower
    ) ||
      (/موعد/i.test(lower) &&
        /(?:الساعه|الساعة|عصر|صباح|مساء|ظهر|بكر|غد)/i.test(lower))) &&
    !/^(?:كم|متى|ما هو|ما هي|ايش|وش)\s+موعد\s+(?:التوصيل|الشحن|التسليم)/i.test(lower)
  ) {
    const sched = extractSchedulePreference(normalized);
    return {
      kind: 'schedule_appointment',
      query: normalized,
      quantity: 1,
      preferredDate: sched.preferredDate,
      preferredSlot: sched.preferredSlot,
    };
  }

  let paymentHint: WalletProvider | 'wallet' | undefined;
  if (/محفظتي|من الرصيد|رصيدي/i.test(lower)) {
    paymentHint = 'wallet';
  } else if (/عند الاستلام|كاش|نقد|cod/i.test(lower)) {
    paymentHint = 'cod';
  } else if (/جيب|jaib/i.test(lower)) {
    paymentHint = 'jaib';
  } else if (/ون كاش|onecash/i.test(lower)) {
    paymentHint = 'onecash';
  } else if (/فلوسك|floosak/i.test(lower)) {
    paymentHint = 'floosak';
  } else if (/جوالي|jawali/i.test(lower)) {
    paymentHint = 'jawali';
  } else if (/سبأ|sabacash/i.test(lower)) {
    paymentHint = 'sabacash';
  } else if (/كريمي|kuraimi/i.test(lower)) {
    paymentHint = 'kuraimi';
  }

  // Wallet topup
  if (/شحن المحفظة|شحن محفظتي|ايداع|إيداع|تغذية الرصيد|تعبئة الرصيد/i.test(lower)) {
    const numMatch = normalized.match(/\b(\d{3,7})\b/);
    return {
      kind: 'wallet_topup',
      query: normalized,
      quantity: 1,
      amountYer: numMatch ? Number(numMatch[1]) : 10000,
      paymentHint,
    };
  }

  // Direct arithmetic expressions route to Sovereign Q&A calculator
  if (/^\s*(?:احسب|كم)?\s*\d+(?:\.\d+)?\s*[+\-*/×÷]\s*\d+/i.test(normalized)) {
    return { kind: 'ask_knowledge', query: normalized, quantity: 1 };
  }

  // Healthcare facilities & medical booking search
  if (
    /مستشف|مستشفيات|عياد|دكتور|طبيب|صيدلي|مختبر|اسنان|أسنان|طوارئ\s*طبي|موعد\s*طبي|حجز\s*طبي|كشفي|كشف\s*طبي/i.test(
      lower
    ) &&
    !/^(?:كيف|ما هي|ما هو|اشرح|وضّح|وضح)/i.test(lower)
  ) {
    return { kind: 'search_healthcare', query: normalized, quantity: 1 };
  }

  // Jobs / YemenHR-style vacancies search
  if (
    /وظائف|وظيفه|وظيفة|شواغر|شاغر|توظيف|تقديم\s*على\s*وظيف|يمن\s*اتش\s*ار|اعلانات\s*عمل/i.test(
      lower
    ) &&
    !/^(?:كيف|ما هي|ما هو|كم رسوم|رسوم نشر|اشرح)/i.test(lower)
  ) {
    return { kind: 'search_jobs', query: normalized, quantity: 1 };
  }

  // Nearby / map discovery intent
  if (
    /قريب\s*مني|اقرب|أقرب|حولي|على\s*الخريط|بالخريط|خريطه|خريطة|خرائط|موقعي/i.test(
      lower
    ) &&
    !/^(?:كيف|ما هي|ما هو|اشرح)/i.test(lower)
  ) {
    return { kind: 'find_nearby', query: normalized, quantity: 1 };
  }

  // General Q&A / currency conversion / policy / Sovereign knowledge queries
  if (
    /^(?:كيف|ما هي|ما هو|ماهي|ماهو|ايش هي|ايش هو|وش هي|وش هو|اشرح|وضّح|وضح|هل يمكن|هل يوجد|كم سعر الصرف|اسعار الصرف|أسعار الصرف|حول\s+\d|كم\s+يعادل|كم\s+يساوي|كم\s+عمول|كم\s+رسوم|كم\s+المتبقي|ما\s+حالة|أين\s+|كم\s+\d+(?:\.\d+)?\s*(?:دولار|ريال|سعودي|درهم|يورو))/i.test(
      lower
    ) ||
    /سياسه|سياسة|فحص الصندوق|24 ساعه|24 ساعة|اسعار الصرف|أسعار الصرف|سعر الصرف|العمولات|سقف العهدة|العهدة النقدية|الوضع الميسر|الوضع الميسّر|النموذج السيادي|ضمان الصيانة|المكاتب الصوتية|اللهجات اليمنية|بالريال اليمني/i.test(
      lower
    )
  ) {
    return { kind: 'ask_knowledge', query: normalized, quantity: 1 };
  }

  // Browse & catalog search (products, stores, craftsmen, haraj, real estate)
  if (
    /^(استعرض|اعرض|وريني|ورني|تصفح|شوف|ابحث عن|ابحث لي عن|بحث عن|دور على|دوّر على|وش المتوفر|ما المتوفر|وش عندكم|عندكم|هل يوجد|قائمه|قائمة)(?=$|\s)/i.test(
      lower
    ) ||
    /(متاجر|محلات|منتجات|خدمات|عقارات|شقق|حراج|مزادات)\s*(متاح|مفتوح|الكل|جديد)?/i.test(lower)
  ) {
    let browseScope: ParsedLiveIntent['browseScope'] = 'all';
    const hasStoreWord = /متجر|متاجر|محل|محلات/i.test(lower);
    const hasProductWord = /منتج|منتجات|سلع|عسل|بن|قهو|قشر|بهار/i.test(lower);
    if (hasStoreWord && hasProductWord) browseScope = 'all';
    else if (hasStoreWord) browseScope = 'store';
    else if (/فني|مهني|صيانه|صيانة|خدمات/i.test(lower)) browseScope = 'craftsman';
    else if (/حراج|مستعمل/i.test(lower)) browseScope = 'haraj';
    else if (/عقار|شقه|شقة|بيت|ارض|أرض/i.test(lower)) browseScope = 'real_estate';
    else if (/^(?:ابحث عن|ابحث لي عن|بحث عن|دور على|دوّر على|وش عندكم|عندكم|هل يوجد)\s+/i.test(lower) || hasProductWord) browseScope = 'product';
    return {
      kind: 'browse_marketplace',
      query: normalized,
      quantity: 1,
      browseScope,
      paymentHint,
    };
  }

  // Craft / maintenance booking
  if (
    /فني|صيانة|كهرباء|سباكة|تكييف|طاقة شمسية|معاينة|مهني|إصلاح|اصلاح|تصليح|عطل|سباك|كهربائي/i.test(
      lower
    )
  ) {
    const urgency: 'normal' | 'urgent' | 'emergency' = /طوارئ|فوري جدا/i.test(
      lower
    )
      ? 'emergency'
      : /عاجل|مستعجل|اليوم/i.test(lower)
        ? 'urgent'
        : 'normal';
    const sched = /بكره|بكرة|غد|ساعة|الساعة|عصر|صباح|مساء/i.test(lower)
      ? extractSchedulePreference(normalized)
      : undefined;
    return {
      kind: 'craft_booking',
      query: normalized,
      quantity: 1,
      urgency,
      paymentHint,
      preferredDate: sched?.preferredDate,
      preferredSlot: sched?.preferredSlot,
    };
  }

  // Direct transport booking
  if (
    /توصيل|نقل|شحن|دينا|دباب|موتور|باص|سيارة|سائق|طرد|كراتين|رحلة|حجز مشوار/i.test(
      lower
    )
  ) {
    let vehicleType: TransportVehicleType = 'sedan';
    if (/دينا|شاحنة|نقل ثقيل|تريلا/i.test(lower)) vehicleType = 'truck';
    else if (/دباب|موتور|دراجة/i.test(lower)) vehicleType = 'motorcycle';
    else if (/بيك اب|هايلوكس|شاص/i.test(lower)) vehicleType = 'pickup';
    else if (/باص|حافلة|فان/i.test(lower)) vehicleType = 'van';

    return {
      kind: 'transport_booking',
      query: normalized,
      quantity: 1,
      vehicleType,
      paymentHint,
    };
  }

  // Quantity extraction for purchase
  let quantity = 1;
  const qtyMatch = normalized.match(/\b(\d{1,2})\b/);
  if (qtyMatch) {
    quantity = Math.max(1, Math.min(20, Number(qtyMatch[1])));
  } else if (/حبتين|علبتين|عبوتين|اثنين|ثنتين/i.test(lower)) {
    quantity = 2;
  } else if (/ثلاث|ثلاثة/i.test(lower)) {
    quantity = 3;
  }

  // Explicit purchase intent only — never force general conversation or unclear phrases into random product drafts
  if (
    /شراء|اشتري|أشتري|شري|اطلب|أطلب|جهز طلب|ابي\s+اطلب|ابغى\s+اطلب|ابغى\s+اشتري|ابي\s+اشتري|عايز\s+اشتري|عسل|بن\s+حرازي|بن\s+يمني|قشر|بهارات|(?:ابي|أبي|ابغى|أبغى|عايز|ودي\s+ب|هات|جب\s+لي)\s+(?:\d+\s+)?(?:عسل|بن|قشر|قهو|كيلو|علب|عبو|حبه|حب)/i.test(
      lower
    )
  ) {
    return {
      kind: 'purchase',
      query: normalized,
      quantity,
      paymentHint,
    };
  }

  return { kind: 'unknown', query: normalized, quantity: 1, paymentHint };
}

export function mapLiveOrderStatusArabic(
  status: string,
  kind: 'order' | 'craft_quote' | 'transport' | 'wallet_topup'
): string {
  if (kind === 'order') {
    const map: Record<string, string> = {
      pending_review: 'بانتظار مراجعة الدفع / التأكيد',
      merchant_confirmed: 'تم التأكيد من التاجر',
      awaiting_driver: 'جاهز — بانتظار قبول الكابتن',
      driver_assigned: 'تم تعيين الكابتن للتوصيل',
      picked_up: 'استلم الكابتن الطلب من المتجر',
      in_transit: 'الكابتن في الطريق إليك الآن',
      delivered: 'تم التسليم بنجاح',
      cancelled: 'تم إلغاء الطلب',
    };
    return map[status] || status;
  }
  if (kind === 'craft_quote') {
    const map: Record<string, string> = {
      pending_quote: 'تم إرسال الطلب — بانتظار تسعيرة الفني',
      quoted: 'تم تسعير المعاينة — بانتظار قبولك',
      accepted: 'تم القبول وحجز المبلغ بالضمان',
      accepted_escrow_locked: 'تم القبول وحجز المبلغ بالضمان',
      scheduled: 'تم تحديد موعد الزيارة',
      in_progress: 'الفني في موقع العمل الآن',
      completed: 'تم إنجاز العمل بنجاح',
      completed_pending_release: 'أُنجز العمل وبانتظار تأكيدك',
      completed_released: 'مكتمل ومؤكد',
      declined: 'معتذر من الفني',
      cancelled: 'ملغي',
    };
    return map[status] || status;
  }
  if (kind === 'transport') {
    const map: Record<string, string> = {
      open: 'طلب النقل مفتوح لاستقبال عروض الكباتن',
      bidding: 'تصل عروض الأسعار من الكباتن',
      assigned: 'تم تعيين السائق للرحلة',
      picked_up: 'تم استلام الشحنة / انطلاق الرحلة',
      in_transit: 'الرحلة جارية في الطريق',
      delivered: 'وصلت الشحنة / انتهت الرحلة',
      cancelled: 'ملغي',
    };
    return map[status] || status;
  }
  const map: Record<string, string> = {
    pending: 'قيد المراجعة المالية لإضافة الرصيد',
    verified: 'تم تأكيد الشحن وإضافة الرصيد',
    rejected: 'مرفوض — يرجى التحقق من رقم الإشعار',
  };
  return map[status] || status;
}

export function formatLiveDraftSummaryArabic(
  draft: LiveActionDraft,
  currencyConfig: CurrencyConfig = DEFAULT_CURRENCY_CONFIG
): string {
  if (draft.kind === 'order') {
    const itemLine = draft.items.map((i) => `${i.title} × ${i.qty}`).join(' + ');
    const displayStr = formatCurrencyAmount(
      convertFromBaseYer(draft.totalPayableYer, draft.currencyCode, currencyConfig),
      draft.currencyCode
    );
    const yerStr = formatCurrencyAmount(draft.totalPayableYer, 'YER');
    return `طلب شراء (${itemLine}) من ${draft.storeName} إلى ${draft.dropoffGovernorate} - ${draft.dropoffDistrict}. الإجمالي شامل التوصيل: ${displayStr}${draft.currencyCode !== 'YER' ? ` (${yerStr})` : ''}.`;
  }
  if (draft.kind === 'craft_quote') {
    return `طلب معاينة وحجز مهني (${draft.problemTitle}) لدى ${draft.storeName} في ${draft.governorate} - ${draft.district}.`;
  }
  if (draft.kind === 'transport') {
    const displayStr = formatCurrencyAmount(
      convertFromBaseYer(draft.customerBudgetYer, draft.currencyCode, currencyConfig),
      draft.currencyCode
    );
    return `حجز نقل مباشر (${draft.cargoTitle}) من ${draft.pickupGovernorate} إلى ${draft.dropoffGovernorate} بتعرفة تقديرية ${displayStr}.`;
  }
  const displayStr = formatCurrencyAmount(
    convertFromBaseYer(draft.amountYer, draft.currencyCode, currencyConfig),
    draft.currencyCode
  );
  return `طلب شحن محفظة بقيمة ${displayStr} عبر ${draft.walletProvider}.`;
}

export interface LiveVoiceErrorInfo {
  code: string;
  messageAr: string;
  hintAr: string;
  shouldFallbackToRecorder: boolean;
}

export function classifyLiveVoiceError(rawError?: string): LiveVoiceErrorInfo {
  const norm = (rawError || '').trim().toLowerCase();

  if (
    norm.includes('notallowederror') ||
    norm.includes('permissiondeniederror') ||
    norm === 'not-allowed' ||
    norm === 'permission-denied' ||
    norm === 'service-not-allowed'
  ) {
    return {
      code: 'mic_permission_denied',
      messageAr:
        'تم منع الوصول للميكروفون من المتصفح أو النافذة الحالية. فعّل إذن الميكروفون من شريط العنوان أو اكتب طلبك بالأسفل.',
      hintAr: 'إذن الميكروفون مرفوض — فعّله أو اكتب طلبك',
      shouldFallbackToRecorder: false,
    };
  }

  if (
    norm.includes('notfounderror') ||
    norm.includes('devicesnotfounderror') ||
    norm === 'audio-capture' ||
    norm === 'no_media_devices'
  ) {
    return {
      code: 'no_microphone',
      messageAr:
        'لم يتم العثور على ميكروفون متاح في هذا الجهاز أو المتصفح. يمكنك كتابة طلبك مباشرة أو اختيار أحد الأزرار السريعة بالأسفل.',
      hintAr: 'لا يوجد ميكروفون متاح — اكتب طلبك مباشرة',
      shouldFallbackToRecorder: false,
    };
  }

  if (norm === 'network' || norm === 'language-not-supported' || norm === 'no_speech_recognition') {
    return {
      code: 'speech_api_unavailable',
      messageAr:
        'خدمة التعرف الفوري في المتصفح غير متاحة حالياً — تم التحويل للتسجيل الصوتي الذكي عبر الخادم.',
      hintAr: 'جاري التسجيل الصوتي عبر الخادم...',
      shouldFallbackToRecorder: true,
    };
  }

  if (norm === 'no-speech') {
    return {
      code: 'no_speech',
      messageAr: 'لم أسمع صوتاً واضحاً؛ اضغط الميكروفون وتحدث قرب الجهاز أو اكتب طلبك.',
      hintAr: 'لم يُلتقط صوت — حاول مجدداً أو اكتب طلبك',
      shouldFallbackToRecorder: false,
    };
  }

  return {
    code: 'mic_unavailable',
    messageAr:
      'تعذر تشغيل الالتقاط الصوتي في هذا المتصفح، يمكنك كتابة طلبك أو اختيار أحد الأزرار السريعة وسيُنفذ فوراً.',
    hintAr: 'الوضع الذكي المستمر (مجاني) — اكتب أو أعد المحاولة',
    shouldFallbackToRecorder: false,
  };
}

export type LiveMicButtonAction =
  | 'mute_cloud'
  | 'unmute_cloud'
  | 'attach_mic_for_cloud'
  | 'stop_recorder'
  | 'stop_speech_rec'
  | 'start_speech_rec';

export function resolveLiveMicrophoneMode(params: {
  cloudLiveReady: boolean;
  hasMicStream: boolean;
  micMuted: boolean;
  isSpeechRecActive: boolean;
  isRecorderActive?: boolean;
}): LiveMicButtonAction {
  if (params.isRecorderActive) {
    return 'stop_recorder';
  }
  if (params.cloudLiveReady) {
    if (!params.hasMicStream) {
      return 'attach_mic_for_cloud';
    }
    return params.micMuted ? 'unmute_cloud' : 'mute_cloud';
  }
  if (params.isSpeechRecActive) {
    return 'stop_speech_rec';
  }
  return 'start_speech_rec';
}

const VALID_TRANSCRIBE_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
]);

export function sanitizeBase64AudioClip(
  rawBase64: unknown,
  rawMimeType?: unknown
): { valid: true; data: string; mimeType: string } | { valid: false; error: string } {
  if (typeof rawBase64 !== 'string') {
    return { valid: false, error: 'بيانات المقطع الصوتي غير صالحة.' };
  }
  let mimeType =
    typeof rawMimeType === 'string'
      ? rawMimeType.split(';')[0].trim().toLowerCase()
      : 'audio/webm';
  if (!VALID_TRANSCRIBE_MIMES.has(mimeType)) {
    mimeType = 'audio/webm';
  }

  const stripped = rawBase64
    .replace(/^data:audio\/[a-z0-9.+-]+(?:;[^,;]+)*;base64,/i, '')
    .replace(/\s+/g, '');

  if (stripped.length < 32 || !/^[A-Za-z0-9+/=]+$/.test(stripped)) {
    return { valid: false, error: 'بيانات الصوت فارغة أو غير صالحة للتحويل.' };
  }
  const approxBytes = Math.floor((stripped.length * 3) / 4);
  if (approxBytes > 2 * 1024 * 1024) {
    return { valid: false, error: 'حجم المقطع الصوتي يتجاوز الحد المسموح (2 ميجابايت).' };
  }
  return { valid: true, data: stripped, mimeType };
}

