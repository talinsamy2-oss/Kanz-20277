import { GoogleGenAI, Modality, ThinkingLevel, Type, type FunctionDeclaration } from '@google/genai';
import type express from 'express';
import type http from 'http';
import type { Duplex } from 'stream';
import { WebSocketServer, type WebSocket } from 'ws';
import type {
  CraftQuote,
  DirectTransportRequest,
  PlatformOrder,
  PlatformUser,
  SupportedCurrencyCode,
  TransportVehicleType,
  WalletProvider,
  WalletTransaction,
} from '../src/types/platform';
import type { DispatchNotificationInput, PlatformDatabase } from './app';
import { parseCookies, SESSION_COOKIE_NAME, SessionManager, generateChallengeId, sanitizePlainText, validateMoneyAmount } from './security';
import {
  buildOrderRouteCoordinates,
  evaluateCustomerCodEligibility,
  generateSecurityPin,
} from '../src/utils/accountingEngine';
import {
  calculateDeliveryFee,
  calculateOrderFinancials,
  isValidYemeniMobile,
  normalizeYemeniPhone,
} from '../src/utils/commissionEngine';
import {
  DEFAULT_CURRENCY_CONFIG,
  convertFromBaseYer,
  convertToBaseYer,
  formatCurrencyAmount,
  getCurrencyRateToBaseYer,
  normalizeCurrencyCode,
  sanitizeCurrencyConfig,
} from '../src/utils/currencyEngine';
import {
  findDuplicateTransferReference,
  getActivePaymentMethods,
  mergePaymentMethods,
  validateRealTransferReference,
} from '../src/utils/paymentMethodsEngine';
import { applyStockMovementToProduct, evaluateOfferEffectiveStatus } from '../src/utils/businessEngine';
import { validateCraftQuoteRequest } from '../src/utils/craftEngine';
import {
  TRANSPORT_VEHICLE_LABELS,
  calculateDirectTransportEstimate,
  validateDirectTransportPayload,
} from '../src/utils/transportHarajEngine';
import { isValidGeoCoordinate } from '../src/utils/authPersistence';
import { hasPermission } from '../src/utils/permissions';
import { canUserAccessSection } from '../src/utils/roleArchitecture';
import {
  repairAndUpgradeAiAssistantSettings,
  resolveActiveAiPersona,
  YEMENI_DIALECT_LABELS,
} from '../src/utils/kanzAiHelpers';
import {
  LIVE_ADMIN_TAB_REGISTRY,
  extractAdminTabTarget,
  extractNavigationTarget,
  extractSchedulePreference,
  mapLiveOrderStatusArabic,
  parseLiveCommandToActionIntent,
  sanitizeBase64AudioClip,
  type LiveActionDraft,
  type LiveBriefingItem,
  type LiveBrowseItem,
  type LiveCompletedReceipt,
  type LiveCraftQuoteDraft,
  type LiveNavigationTarget,
  type LiveOrderDraft,
  type LivePaymentOptionSummary,
  type LivePaymentReminderInfo,
  type LiveTransportDraft,
  type LiveWalletTopupDraft,
} from '../src/utils/liveAssistantEngine';
import { audioAi } from './aiRoutes';
import { listSovereignKnowledgeGaps, runSovereignLocalAssistant } from './sovereignAiEngine';
import {
  createDevNote,
  getDevNotesSummary,
  listDevNotes,
  updateDevNote,
} from './devNotesStore';
import {
  DEV_NOTE_CATEGORY_LABELS,
  DEV_NOTE_PRIORITY_LABELS,
  DEV_NOTE_STATUS_LABELS,
  extractDevNoteFromVoiceCommand,
  type DevNoteStatus,
} from '../src/lib/devNotesCore';
import type { HealthcareFacility, JobListing } from '../src/utils/communityHubEngine';
import type { LiveUiActionDirective, LiveUiOperation } from '../src/utils/liveUiAgent';

export const LIVE_GEMINI_MODEL = 'gemini-4-live';

// Module-scope GoogleGenAI Live client explicitly pinned to v1beta
// as required by @google/genai >= 3.x for BidiGenerateContent.
const INITIAL_LIVE_API_KEY = process.env.GEMINI_API_KEY?.trim() || '';
export const liveAi = new GoogleGenAI({
  apiKey: INITIAL_LIVE_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

let cachedLiveAiOverride: { key: string; client: GoogleGenAI } | null = null;
export function getLiveAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) return null;
  if (apiKey === INITIAL_LIVE_API_KEY) return liveAi;
  if (!cachedLiveAiOverride || cachedLiveAiOverride.key !== apiKey) {
    cachedLiveAiOverride = {
      key: apiKey,
      client: new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      }),
    };
  }
  return cachedLiveAiOverride.client;
}

export function hasGeminiLiveKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export interface LiveAiBridgeDeps {
  app: express.Express;
  db: PlatformDatabase;
  sessionManager: SessionManager;
  withDbLock: <T>(fn: () => Promise<T> | T) => Promise<T>;
  saveDb: () => void;
  requireActiveActor: (req: express.Request, res: express.Response) => PlatformUser | null;
  checkRateLimit: (
    req: express.Request,
    res: express.Response,
    bucket: string,
    maxRequests: number,
    windowMs: number,
    suffix?: string
  ) => boolean;
  appendAudit: (
    actorName: string,
    actorRole: PlatformUser['role'],
    action: string,
    target: string,
    severity?: 'info' | 'warning' | 'critical'
  ) => void;
  getOrCreateCustomerTrustScore: (customer: PlatformUser) => {
    customerId: string;
    phone: string;
    completedOrdersCount: number;
    rejectedCodCount: number;
    isCodBlocked: boolean;
    trustScore: number;
    lastHighValueOtpVerifiedAt?: string;
    updatedAt: string;
  };
  sanitizeOrderForActor: (order: PlatformOrder, actor: PlatformUser | null) => PlatformOrder;
  dispatchNotification: (input: DispatchNotificationInput) => unknown;
  getCommunitySnapshot?: () => Promise<{
    facilities: HealthcareFacility[];
    jobs: JobListing[];
  }>;
}

const LIVE_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'search_marketplace',
    description:
      'البحث في المتاجر والمنتجات والمهنيين المتاحين في منصة كنز اليمن لتحديد المنتج أو الفني قبل تجهيز المسودة.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'كلمة البحث بالعربية مثل عسل سدر أو بن أو فني تكييف' },
        categoryHint: { type: Type.STRING, description: 'retail | craftsman | all' },
      },
      required: ['query'],
    },
  },
  {
    name: 'prepare_purchase_draft',
    description:
      'تجهيز مسودة طلب شراء مع احتساب الإجمالي ورسوم التوصيل وخيارات الدفع المتاحة قبل التأكيد النهائي من العميل.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        productId: { type: Type.STRING, description: 'معرف المنتج مثل prd-201' },
        query: { type: Type.STRING, description: 'اسم المنتج إذا لم يتوفر المعرف' },
        quantity: { type: Type.NUMBER, description: 'الكمية المطلوبة' },
        dropoffGovernorate: { type: Type.STRING },
        dropoffDistrict: { type: Type.STRING },
        dropoffAddress: { type: Type.STRING },
        currencyCode: { type: Type.STRING, description: 'YER | SAR | USD | AED' },
      },
    },
  },
  {
    name: 'confirm_purchase',
    description:
      'تأكيد وإتمام طلب الشراء فعلياً وحجز المبلغ وإصدار رمز التسليم (deliveryPin) بعد موافقة العميل الصريحة.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        storeId: { type: Type.STRING },
        productId: { type: Type.STRING },
        quantity: { type: Type.NUMBER },
        dropoffGovernorate: { type: Type.STRING },
        dropoffDistrict: { type: Type.STRING },
        dropoffAddress: { type: Type.STRING },
        paymentMethod: { type: Type.STRING, description: 'cod | jaib | onecash | floosak | jawali | kuraimi' },
        paymentReference: { type: Type.STRING, description: 'رقم الحوالة الحقيقي إذا كان الدفع عبر محفظة خارجية' },
        payFromWallet: { type: Type.BOOLEAN, description: 'true للدفع المباشر من محفظة المنصة' },
        currencyCode: { type: Type.STRING },
      },
      required: ['productId'],
    },
  },
  {
    name: 'prepare_craft_draft',
    description: 'تجهيز مسودة حجز فني صيانة أو معاينة مهنية قبل إرسال الطلب.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        storeId: { type: Type.STRING },
        query: { type: Type.STRING },
        problemTitle: { type: Type.STRING },
        problemDescription: { type: Type.STRING },
        governorate: { type: Type.STRING },
        district: { type: Type.STRING },
        address: { type: Type.STRING },
        urgency: { type: Type.STRING, description: 'normal | urgent | emergency' },
        currencyCode: { type: Type.STRING },
      },
    },
  },
  {
    name: 'confirm_craft_booking',
    description: 'إتمام وتأكيد حجز خدمة الصيانة / المعاينة المهنية بعد موافقة العميل.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        storeId: { type: Type.STRING },
        problemTitle: { type: Type.STRING },
        problemDescription: { type: Type.STRING },
        governorate: { type: Type.STRING },
        district: { type: Type.STRING },
        address: { type: Type.STRING },
        urgency: { type: Type.STRING },
      },
      required: ['storeId', 'problemTitle'],
    },
  },
  {
    name: 'prepare_transport_draft',
    description: 'تجهيز مسودة حجز نقل مباشر أو توصيل طرود مع احتساب التعرفة التقديرية.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        cargoTitle: { type: Type.STRING },
        vehicleType: { type: Type.STRING, description: 'motorcycle | sedan | pickup | van | truck | bus | taxi' },
        transportType: { type: Type.STRING, description: 'cargo | passenger' },
        pickupGovernorate: { type: Type.STRING },
        pickupDistrict: { type: Type.STRING },
        pickupAddress: { type: Type.STRING },
        dropoffGovernorate: { type: Type.STRING },
        dropoffDistrict: { type: Type.STRING },
        dropoffAddress: { type: Type.STRING },
        currencyCode: { type: Type.STRING },
      },
    },
  },
  {
    name: 'confirm_transport_booking',
    description: 'إتمام حجز النقل المباشر وإصدار كود التتبع TR-XXXX بعد تأكيد العميل.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        cargoTitle: { type: Type.STRING },
        cargoDescription: { type: Type.STRING },
        vehicleType: { type: Type.STRING },
        transportType: { type: Type.STRING },
        pickupGovernorate: { type: Type.STRING },
        pickupDistrict: { type: Type.STRING },
        pickupAddress: { type: Type.STRING },
        dropoffGovernorate: { type: Type.STRING },
        dropoffDistrict: { type: Type.STRING },
        dropoffAddress: { type: Type.STRING },
        recipientName: { type: Type.STRING },
        recipientPhone: { type: Type.STRING },
        customerBudgetYer: { type: Type.NUMBER },
        paymentMethod: { type: Type.STRING },
        paymentReference: { type: Type.STRING },
        payFromWallet: { type: Type.BOOLEAN },
        currencyCode: { type: Type.STRING },
      },
      required: ['cargoTitle'],
    },
  },
  {
    name: 'check_live_status',
    description: 'الاستعلام عن حالة أحدث طلب أو حجز مهني أو طلب توصيل للعميل وإظهار رمز الاستلام PIN.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        trackingCode: { type: Type.STRING, description: 'اختياري مثل KNZ-1234 أو TR-1234' },
        entityId: { type: Type.STRING },
      },
    },
  },
  {
    name: 'get_daily_briefing',
    description: 'عرض ملخص اليوم والمهام الجديدة (عند سؤال المستخدم: في شي جديد؟ أو وش الجديد؟) للعميل أو التاجر أو المهني أو السائق.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'browse_marketplace',
    description: 'استعراض المنتجات أو المتاجر أو المهنيين أو الحراج أو العقارات بصرياً مع الأسعار لإتاحة الاختيار المباشر.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'نص البحث أو التصنيف' },
        scope: { type: Type.STRING, description: 'all | product | store | craftsman | haraj | real_estate' },
      },
    },
  },
  {
    name: 'schedule_appointment',
    description: 'تحديد أو تحديث موعد الزيارة والمعاينة (التاريخ والوقت) لحجز صيانة أو معاينة مهنية.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        quoteId: { type: Type.STRING },
        preferredDate: { type: Type.STRING },
        preferredSlot: { type: Type.STRING },
        scheduleText: { type: Type.STRING },
      },
    },
  },
  {
    name: 'accept_craft_quote',
    description: 'قبول تسعيرة الفني وحجز الضمان لموعد الصيانة.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        quoteId: { type: Type.STRING },
      },
    },
  },
  {
    name: 'send_craft_quote',
    description: 'إرسال تسعيرة معاينة من حساب المهني للعميل.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        quoteId: { type: Type.STRING },
        quotedAmount: { type: Type.NUMBER },
        notes: { type: Type.STRING },
      },
      required: ['quotedAmount'],
    },
  },
  {
    name: 'advance_merchant_order',
    description: 'تأكيد وتجهيز طلب وارد في متجر التاجر ليصبح جاهزاً للاستلام والتوصيل.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderId: { type: Type.STRING },
        trackingCode: { type: Type.STRING },
      },
    },
  },
  {
    name: 'accept_driver_job',
    description: 'قبول الكابتن لأقرب رحلة نقل مباشر أو طلب توصيل جاهز.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        jobId: { type: Type.STRING },
      },
    },
  },
  {
    name: 'send_payment_reminder',
    description: 'إرسال تذكير سداد لطيف مع رابط التتبع والدفع لطلب أو حجز قائم.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        trackingCode: { type: Type.STRING },
        targetName: { type: Type.STRING },
      },
    },
  },
  {
    name: 'navigate_platform_section',
    description: 'فتح قسم معين في التطبيق أو تبويب محدد داخل لوحة تحكم الإدارة (بحسب صلاحيات المستخدم).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        section: {
          type: Type.STRING,
          description: 'storefront | transport | haraj | real_estate | healthcare | jobs | tracking | craftsman | merchant | business | medical | driver | admin',
        },
        adminTab: {
          type: Type.STRING,
          description: 'اختياري عند section=admin: overview | live_ops | moderation | community_hub | vscodroid_sync | marketplace_styles | content | ai_voice | ai_libraries | commissions | categories | catalog | finance | reconciliation | engagement | disputes | payment_methods | accounts | locations | security | database | dev_notes',
        },
        storeId: { type: Type.STRING },
      },
      required: ['section'],
    },
  },
  {
    name: 'search_healthcare_facilities',
    description: 'البحث عن المستشفيات والعيادات والمختبرات والصيدليات المتاحة في منصة كنز اليمن مع عرض رسوم الكشف وحالة الطوارئ 24 ساعة.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'التخصص أو نوع المنشأة أو المدينة مثل أسنان صنعاء أو طوارئ عدن' },
      },
    },
  },
  {
    name: 'search_jobs',
    description: 'البحث عن الوظائف الشاغرة المفتوحة في بوابة الوظائف (يمن إتش آر) مع عرض الشركة والراتب وآخر موعد للتقديم.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'المسمى الوظيفي أو التخصص أو المحافظة مثل محاسب عدن أو مبرمج صنعاء' },
      },
    },
  },
  {
    name: 'ask_sovereign_knowledge',
    description: 'الإجابة عن الأسئلة العامة وسياسات المنصة (ضمان 24 ساعة، العمولات، أسعار الصرف وتحويل العملات، الحسابات الرياضية، المحافظ المعتمدة، الخرائط والوظائف والرعاية الصحية) من محرك المعرفة السيادي المحلي.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        question: { type: Type.STRING, description: 'سؤال المستخدم بالعربية' },
      },
      required: ['question'],
    },
  },
  {
    name: 'get_admin_live_overview',
    description: 'ملخص فوري لمدير النظام والموظفين المخولين يعرض الحسابات المعلقة، الحوالات بانتظار المراجعة، النزاعات المفتوحة، الطلبات النشطة، فجوات المعرفة، وملاحظات التطوير مع بطاقات انتقال مباشر لتبويبات الإدارة.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'record_dev_note',
    description: 'تسجيل ملاحظة تطوير أو بلاغ عطل أو اقتراح ميزة مع ربطه بالشاشة أو تبويب لوحة التحكم الحالي.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        content: { type: Type.STRING, description: 'نص ملاحظة التطوير بالتفصيل' },
        title: { type: Type.STRING, description: 'عنوان مختصر للملاحظة (اختياري)' },
        category: { type: Type.STRING, description: 'bug | feature | ui_ux | performance | security | ai_live | general' },
        priority: { type: Type.STRING, description: 'low | medium | high | critical' },
        section: { type: Type.STRING },
        adminTab: { type: Type.STRING },
      },
      required: ['content'],
    },
  },
  {
    name: 'list_dev_notes',
    description: 'استعراض ملاحظات التطوير المسجلة (للإدارة: جميع الملاحظات؛ لغير الإدارة: ملاحظات المستخدم نفسه فقط).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: { type: Type.STRING, description: 'open | in_progress | done | archived' },
      },
    },
  },
  {
    name: 'update_dev_note_status',
    description: 'تحديث حالة ملاحظة تطوير (مخصص لمدير النظام والموظفين المخولين فقط).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        noteId: { type: Type.STRING },
        status: { type: Type.STRING, description: 'open | in_progress | done | archived' },
      },
      required: ['noteId', 'status'],
    },
  },
  {
    name: 'interact_with_live_ui',
    description:
      'التفاعل المباشر مع الواجهات الحية داخل التطبيق أمام المستخدم: الانتقال لقسم ثم البحث في الشاشة، ضغط أي زر أو تبويب، تعبئة حقل، التمرير، أو عرض الأزرار الظاهرة مع الالتزام الكامل بصلاحيات المستخدم.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        operation: {
          type: Type.STRING,
          description: 'search | click_button | fill_field | scroll | list_controls',
        },
        section: {
          type: Type.STRING,
          description:
            'اختياري: القسم المراد الانتقال إليه قبل التنفيذ مثل storefront | healthcare | jobs | haraj | real_estate | tracking | craftsman | merchant | business | medical | driver | admin',
        },
        adminTab: { type: Type.STRING, description: 'اختياري عند section=admin' },
        searchQuery: { type: Type.STRING, description: 'عبارة البحث داخل الشاشة عند operation=search' },
        targetLabel: { type: Type.STRING, description: 'اسم الزر أو التبويب المراد ضغطه عند operation=click_button' },
        fieldLabel: { type: Type.STRING, description: 'اسم الحقل عند operation=fill_field' },
        value: { type: Type.STRING, description: 'القيمة المراد كتابتها في الحقل' },
        scrollDirection: { type: Type.STRING, description: 'down | up | top | bottom' },
      },
      required: ['operation'],
    },
  },
  {
    name: 'find_nearby_places',
    description:
      'البحث عن أقرب المتاجر والمستشفيات والعيادات والمهنيين المتاحين حول المستخدم أو في محافظته.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'نوع المكان أو التخصص المطلوب مثل مستشفى أو عسل أو كهربائي' },
      },
    },
  },
];

interface LiveToolResult {
  ok: boolean;
  statusCode?: number;
  error?: string;
  reply: string;
  draft?: LiveActionDraft;
  receipt?: LiveCompletedReceipt;
  order?: PlatformOrder;
  quote?: CraftQuote;
  transportRequest?: DirectTransportRequest;
  transaction?: WalletTransaction;
  walletBalance?: number;
  matches?: { kind: 'product' | 'store'; id: string; title: string; subtitle: string; price?: number; storeId?: string }[];
  browseItems?: LiveBrowseItem[];
  briefingItems?: LiveBriefingItem[];
  reminderInfo?: LivePaymentReminderInfo;
  navigationTarget?: LiveNavigationTarget;
  uiAction?: LiveUiActionDirective;
}

function normalizeArabicMatchText(input: string): string {
  return (input || '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u0652]/g, '')
    .trim();
}

function buildPaymentMethodOptions(db: PlatformDatabase): LivePaymentOptionSummary[] {
  const active = getActivePaymentMethods(
    mergePaymentMethods(db.config.paymentMethods, db.config),
    db.config
  );
  return active.map((m) => ({
    code: m.code as WalletProvider,
    nameAr: m.nameAr,
    requiresReference: m.requiresReference !== false && m.code !== 'cod',
    accountNumber: m.accountNumber,
    instructions: m.instructions,
  }));
}

function resolveUserAddressDefaults(db: PlatformDatabase, user: PlatformUser) {
  const govObj =
    db.governorates.find((g) => g.name === user.governorate) ||
    db.governorates[0];
  const gov = govObj?.name || 'أمانة العاصمة';
  const dist =
    user.district && govObj?.districts.includes(user.district)
      ? user.district
      : govObj?.districts[0] || 'السبعين';
  const addr =
    (user.savedAddress && user.savedAddress.trim().length >= 4
      ? user.savedAddress.trim()
      : `${gov} - ${dist} - العنوان المسجل`) || `${gov} - ${dist}`;
  return { gov, dist, addr };
}

function findMatchingProducts(db: PlatformDatabase, query: string, limit = 5) {
  const norm = normalizeArabicMatchText(query);
  const stopWords = new Set(['اريد', 'شراء', 'اشتري', 'اطلب', 'طلب', 'ابغى', 'ابي', 'من', 'في', 'على', 'الدفع', 'عند', 'الاستلام', 'محفظتي', 'كم', 'سعر', 'لو', 'سمحت', 'عاجل']);
  const tokens = norm
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stopWords.has(t) && !/^\d+$/.test(t));

  const storeById = new Map(db.stores.map((s) => [s.id, s]));
  const scored = db.products
    .map((p) => {
      const store = storeById.get(p.storeId);
      if (!store || !store.isOpen) return null;
      const hay = normalizeArabicMatchText(`${p.title} ${p.description} ${p.category} ${store.name}`);
      let score = 0;
      if (norm && hay.includes(norm)) score += 10;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 3;
      }
      if (p.inStock) score += 1;
      return { product: p, store, score };
    })
    .filter((x): x is { product: (typeof db.products)[number]; store: (typeof db.stores)[number]; score: number } => Boolean(x))
    .sort((a, b) => b.score - a.score);

  const matched = tokens.length > 0 ? scored.filter((s) => s.score >= 3) : scored;
  if (tokens.length > 0 && matched.length === 0) {
    return [];
  }
  return matched.slice(0, limit);
}

function findMatchingCraftStore(db: PlatformDatabase, query: string, storeId?: string) {
  if (storeId) {
    const exact = db.stores.find((s) => s.id === storeId && s.isOpen);
    if (exact) return exact;
  }
  const craftStores = db.stores.filter((s) => s.isOpen && s.vendorType === 'craftsman');
  if (craftStores.length === 0) return null;
  const norm = normalizeArabicMatchText(query);
  const tokens = norm.split(/\s+/).filter((t) => t.length >= 2);
  let best: (typeof craftStores)[number] | null = null;
  let bestScore = 0;
  for (const st of craftStores) {
    const hay = normalizeArabicMatchText(`${st.name} ${st.category} ${st.subCategory || ''} ${st.description}`);
    let score = 0;
    for (const t of tokens) {
      if (hay.includes(t)) score += 3;
    }
    if (score > bestScore) {
      bestScore = score;
      best = st;
    }
  }
  if (best && bestScore > 0) return best;
  const isGenericCraftRequest =
    tokens.length === 0 || /فني|صيانه|معاينه|مهني|اصلاح|تصليح|عطل/i.test(norm);
  return isGenericCraftRequest ? craftStores[0] : null;
}

type CommunitySnapshotData = {
  facilities: HealthcareFacility[];
  jobs: JobListing[];
};

const COMMUNITY_SNAPSHOT_TTL_MS = 6_000;
const communitySnapshotCacheByDb = new WeakMap<
  PlatformDatabase,
  {
    data: CommunitySnapshotData;
    expiresAt: number;
    inFlight?: Promise<CommunitySnapshotData>;
  }
>();

async function getCachedCommunitySnapshot(
  deps: LiveAiBridgeDeps
): Promise<CommunitySnapshotData> {
  if (!deps.getCommunitySnapshot) {
    return { facilities: [], jobs: [] };
  }
  const now = Date.now();
  const cached = communitySnapshotCacheByDb.get(deps.db);
  if (cached && now < cached.expiresAt) {
    return cached.data;
  }
  if (cached?.inFlight) {
    return cached.inFlight;
  }
  const loadPromise = deps
    .getCommunitySnapshot()
    .then((data) => {
      communitySnapshotCacheByDb.set(deps.db, {
        data,
        expiresAt: Date.now() + COMMUNITY_SNAPSHOT_TTL_MS,
      });
      return data;
    })
    .catch(() => ({ facilities: [], jobs: [] }));

  communitySnapshotCacheByDb.set(deps.db, {
    data: cached?.data || { facilities: [], jobs: [] },
    expiresAt: cached?.expiresAt || 0,
    inFlight: loadPromise,
  });
  return loadPromise;
}

export async function executeLiveAction(
  deps: LiveAiBridgeDeps,
  actor: PlatformUser,
  action: string,
  payload: Record<string, unknown> = {}
): Promise<LiveToolResult> {
  const {
    db,
    withDbLock,
    saveDb,
    appendAudit,
    getOrCreateCustomerTrustScore,
    sanitizeOrderForActor,
    dispatchNotification,
  } = deps;

  const currCfg = sanitizeCurrencyConfig(db.config.currencyConfig, DEFAULT_CURRENCY_CONFIG);
  const requestedCurr = normalizeCurrencyCode(typeof payload.currencyCode === 'string' ? payload.currencyCode : currCfg.defaultDisplayCurrency);
  const activeCurrency: SupportedCurrencyCode = currCfg.enabledCurrencies.includes(requestedCurr)
    ? requestedCurr
    : currCfg.defaultDisplayCurrency;

  // 0. Interpret free-form command (from text bar / voice transcript)
  if (action === 'interpret_and_prepare') {
    const command = sanitizePlainText(String(payload.command || payload.text || ''), 400);
    const activeDraftKind = typeof payload.activeDraftKind === 'string' ? payload.activeDraftKind : '';
    const intent = parseLiveCommandToActionIntent(command);

    if (intent.kind === 'daily_briefing') {
      return executeLiveAction(deps, actor, 'get_daily_briefing', {
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'browse_marketplace') {
      return executeLiveAction(deps, actor, 'browse_marketplace', {
        query: command,
        scope: intent.browseScope || 'all',
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'schedule_appointment') {
      return executeLiveAction(deps, actor, 'schedule_appointment', {
        scheduleText: command,
        preferredDate: intent.preferredDate,
        preferredSlot: intent.preferredSlot,
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'accept_craft_quote') {
      return executeLiveAction(deps, actor, 'accept_craft_quote', {
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'send_craft_quote') {
      return executeLiveAction(deps, actor, 'send_craft_quote', {
        quotedAmount: intent.amountYer || 15000,
        notes: command,
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'advance_order') {
      return executeLiveAction(deps, actor, 'advance_merchant_order', {
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'accept_driver_job') {
      return executeLiveAction(deps, actor, 'accept_driver_job', {
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'payment_reminder') {
      return executeLiveAction(deps, actor, 'send_payment_reminder', {
        trackingCode: intent.trackingCode,
        query: command,
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'ui_interact' && intent.uiDirective) {
      return executeLiveAction(deps, actor, 'interact_with_live_ui', {
        ...intent.uiDirective,
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'navigate_section' && intent.navigationSection) {
      return executeLiveAction(deps, actor, 'navigate_platform_section', {
        section: intent.navigationSection,
        adminTab: intent.adminTab,
        query: command,
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'admin_overview') {
      return executeLiveAction(deps, actor, 'get_admin_live_overview', {
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'record_dev_note') {
      const extracted = extractDevNoteFromVoiceCommand(command);
      return executeLiveAction(deps, actor, 'record_dev_note', {
        content: extracted?.content || command,
        title: extracted?.title,
        category: extracted?.category,
        priority: extracted?.priority,
        section: typeof payload.activeScreen === 'string' ? payload.activeScreen : undefined,
        adminTab: typeof payload.activeAdminTab === 'string' ? payload.activeAdminTab : undefined,
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'list_dev_notes') {
      return executeLiveAction(deps, actor, 'list_dev_notes', {
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'search_healthcare') {
      return executeLiveAction(deps, actor, 'search_healthcare_facilities', {
        query: command,
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'search_jobs') {
      return executeLiveAction(deps, actor, 'search_jobs', {
        query: command,
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'find_nearby') {
      return executeLiveAction(deps, actor, 'find_nearby_places', {
        query: command,
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'ask_knowledge') {
      return executeLiveAction(deps, actor, 'ask_sovereign_knowledge', {
        question: command,
        personaId: payload.personaId,
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'order_tracking') {
      return executeLiveAction(deps, actor, 'check_live_status', {
        trackingCode: intent.trackingCode,
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'wallet_topup') {
      const amountYer = Math.max(500, intent.amountYer || 10000);
      const pmOptions = buildPaymentMethodOptions(db).filter((m) => m.code !== 'cod');
      const provider = (intent.paymentHint && intent.paymentHint !== 'wallet' && intent.paymentHint !== 'cod'
        ? intent.paymentHint
        : pmOptions[0]?.code || 'jaib') as WalletProvider;
      const draft: LiveWalletTopupDraft = {
        kind: 'wallet_topup',
        draftId: `dr-top-${Date.now()}`,
        amountYer,
        currencyCode: activeCurrency,
        displayAmount: convertFromBaseYer(amountYer, activeCurrency, currCfg),
        walletProvider: provider,
        availablePaymentMethods: pmOptions,
      };
      return {
        ok: true,
        draft,
        reply: `جهزت لك طلب شحن المحفظة بمبلغ ${formatCurrencyAmount(draft.displayAmount, activeCurrency)} عبر ${provider}. أدخل رقم الحوالة الحقيقي واضغط تأكيد لإرسال الطلب.`,
      };
    }
    if (intent.kind === 'craft_booking') {
      return executeLiveAction(deps, actor, 'prepare_craft_draft', {
        query: command,
        urgency: intent.urgency,
        preferredDate: intent.preferredDate,
        preferredSlot: intent.preferredSlot,
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'transport_booking') {
      return executeLiveAction(deps, actor, 'prepare_transport_draft', {
        cargoTitle: command,
        vehicleType: intent.vehicleType || 'sedan',
        currencyCode: activeCurrency,
      });
    }
    if (intent.kind === 'confirm') {
      const activeDraft = payload.activeDraft as Record<string, unknown> | undefined;
      if (activeDraft && typeof activeDraft.kind === 'string') {
        if (activeDraft.kind === 'order') {
          return executeLiveAction(deps, actor, 'confirm_purchase', {
            ...activeDraft,
            ...payload,
            currencyCode: activeCurrency,
          });
        }
        if (activeDraft.kind === 'craft_quote') {
          return executeLiveAction(deps, actor, 'confirm_craft_booking', {
            ...activeDraft,
            ...payload,
            currencyCode: activeCurrency,
          });
        }
        if (activeDraft.kind === 'transport') {
          return executeLiveAction(deps, actor, 'confirm_transport_booking', {
            ...activeDraft,
            ...payload,
            currencyCode: activeCurrency,
          });
        }
      }
      if (!activeDraftKind) {
        return {
          ok: false,
          statusCode: 400,
          error: 'لا توجد مسودة جاهزة للتأكيد بعد — أخبرني بما تريد شراءه أو حجزه أولاً.',
          reply: 'أخبرني بما تريد شراءه أو حجزه أولاً وسأجهزه لك فوراً.',
        };
      }
    }
    if (intent.kind === 'purchase') {
      return executeLiveAction(deps, actor, 'prepare_purchase_draft', {
        query: command,
        quantity: intent.quantity,
        currencyCode: activeCurrency,
      });
    }

    // Fast greeting / capability / conversational routing (never creates bogus drafts)
    const normUnknown = normalizeArabicMatchText(command);
    const firstName = actor.name.split(' ')[0] || 'عزيزي';
    if (
      /^(?:اهلا|أهلا|مرحبا|هلا|السلام عليكم|وعليكم السلام|صباح الخير|مساء الخير|كيف حالك|كيفك|شلونك|اخبارك|من انت|وش تسوي|ايش تسوي|تقدر تساعدني|ساعدني|شكرا|يعطيك العافيه|تسلم|مشكور)/i.test(
        normUnknown
      ) &&
      normUnknown.length <= 65
    ) {
      return {
        ok: true,
        reply: `أهلاً بك يا ${firstName}! أنا كنز لايف، جاهز لخدمتك فوراً: قل لي مثلاً «ابحث عن عسل سدر»، «وش الجديد؟»، «احجز لي فني صيانة»، أو «افتح سوق الحراج».`,
      };
    }

    // Check Sovereign NLP knowledge/catalog before optional cloud conversational answer
    const { persona, dialect } = resolveActiveAiPersona(
      db.config?.aiAssistantSettings,
      typeof payload.personaId === 'string' ? payload.personaId : undefined
    );
    const snapshot = deps.getCommunitySnapshot
      ? await getCachedCommunitySnapshot(deps)
      : undefined;
    const sovRes = runSovereignLocalAssistant({
      db,
      actor,
      interfaceDomain: 'storefront',
      mode: 'customer_chat',
      prompt: command,
      dialect,
      personaName: persona.name,
      matchAllDomains: true,
      communitySnapshot: snapshot,
    });
    if ((sovRes.confidencePercent ?? 0) >= 50 && sovRes.reply) {
      return {
        ok: true,
        reply: sovRes.reply,
      };
    }

    const aiClient = getLiveAiClient();
    if (aiClient) {
      let timerId: ReturnType<typeof setTimeout> | undefined;
      try {
        const llmRes = await Promise.race([
          aiClient.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `أنت (${persona.name}) مساعد «كنز لايف» في منصة كنز اليمن. دور المستخدم: ${actor.role}.\nأجب باختصار شديد (جملتان كحد أقصى) وبوضوح عن سؤال المستخدم دون اختلاق أسعار أو إنشاء طلبات:\n${command}`,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              maxOutputTokens: 160,
              temperature: 0.3,
            },
          }),
          new Promise<never>((_, reject) => {
            timerId = setTimeout(() => reject(new Error('LIVE_TEXT_TIMEOUT')), 3000);
          }),
        ]).finally(() => {
          if (timerId) clearTimeout(timerId);
        });
        const textReply = sanitizePlainText(llmRes.text || '', 380);
        if (textReply.length >= 6) {
          return {
            ok: true,
            reply: textReply,
          };
        }
      } catch {
        // Fall through cleanly to local clarification reply
      }
    }

    return {
      ok: true,
      reply:
        (sovRes.confidencePercent ?? 0) >= 40 && sovRes.reply
          ? sovRes.reply
          : `لم أفهم قصدك بدقة في «${command.slice(0, 48)}». يمكنك قول: «ابحث عن عسل سدر»، «تتبع طلبي»، «وش الجديد؟»، أو «احجز فني تكييف».`,
    };
  }

  // 1. Search marketplace
  if (action === 'search_marketplace') {
    const query = sanitizePlainText(String(payload.query || ''), 200);
    const hits = findMatchingProducts(db, query, 5);
    return {
      ok: true,
      matches: hits.map((h) => ({
        kind: 'product',
        id: h.product.id,
        title: h.product.title,
        subtitle: `${h.store.name} · ${h.store.governorate}`,
        price: h.product.price,
        storeId: h.store.id,
      })),
      reply:
        hits.length > 0
          ? `وجدت لك: ${hits
              .slice(0, 3)
              .map((h) => `${h.product.title} من ${h.store.name} (${formatCurrencyAmount(convertFromBaseYer(h.product.price, activeCurrency, currCfg), activeCurrency)})`)
              .join('، ')}. هل تحب أجهز لك طلب شراء؟`
          : 'لم أجد منتجاً مطابقاً، جرب اسم منتج آخر مثل عسل سدر أو بن حرازي.',
    };
  }

  // 2. Prepare Purchase Draft
  if (action === 'prepare_purchase_draft') {
    const productId = typeof payload.productId === 'string' ? payload.productId.trim() : '';
    const query = sanitizePlainText(String(payload.query || ''), 200);
    const qty = Math.min(99, Math.max(1, Math.round(Number(payload.quantity || 1))));

    if (!productId && !query) {
      return {
        ok: false,
        statusCode: 400,
        error: 'يرجى تحديد اسم المنتج المطلوب شراؤه.',
        reply: 'ما المنتج الذي ترغب في شرائه؟ قل مثلاً: «أريد شراء عسل سدر».',
      };
    }

    let product = productId ? db.products.find((p) => p.id === productId) : undefined;
    const initStoreId = product ? product.storeId : '';
    let store = initStoreId ? db.stores.find((s) => s.id === initStoreId) : undefined;
    if (!product || !store) {
      const hit = findMatchingProducts(db, query, 1)[0];
      if (!hit) {
        return {
          ok: false,
          statusCode: 404,
          error: 'لم أتمكن من العثور على منتج متاح مطابق لطلبك.',
          reply: 'لم أجد هذا المنتج متوفراً الآن، يمكنك قول اسم منتج متاح مثل عسل سدر أو بن حرازي، أو طلب استعراض المنتجات.',
        };
      }
      product = hit.product;
      store = hit.store;
    }
    if (!store.isOpen) {
      return {
        ok: false,
        statusCode: 400,
        error: `المتجر (${store.name}) مغلق حالياً.`,
        reply: `متجر ${store.name} مغلق حالياً، دعني أرشح لك متجراً مفتوحاً بدلاً منه.`,
      };
    }

    const userDefaults = resolveUserAddressDefaults(db, actor);
    const dropoffGovernorate = String(payload.dropoffGovernorate || userDefaults.gov).trim() || userDefaults.gov;
    const dropoffDistrict = String(payload.dropoffDistrict || userDefaults.dist).trim() || userDefaults.dist;
    const dropoffAddress = String(payload.dropoffAddress || userDefaults.addr).trim() || userDefaults.addr;

    const unitPriceYer = product.price;
    const subtotalYer = unitPriceYer * qty;
    const pickupGovObj = db.governorates.find((g) => g.name === store!.governorate);
    const baseFee = pickupGovObj ? pickupGovObj.baseDeliveryFee : 1200;
    const deliveryFeeYer = calculateDeliveryFee({
      baseGovernorateFee: baseFee,
      pickupGovernorate: store.governorate,
      pickupDistrict: store.district,
      dropoffGovernorate,
      dropoffDistrict,
      config: db.config,
    });
    const financials = calculateOrderFinancials({
      orderSubtotal: subtotalYer,
      deliveryFee: deliveryFeeYer,
      vendorType: store.vendorType,
      config: db.config,
      commissionOverridePercent: store.commissionOverridePercent,
    });

    const customerTrust = getOrCreateCustomerTrustScore(actor);
    const codEligibility = evaluateCustomerCodEligibility({
      trustScore: customerTrust,
      orderTotal: financials.totalCustomerPayable,
    });
    const paymentMethods = buildPaymentMethodOptions(db);
    const displayTotal = convertFromBaseYer(financials.totalCustomerPayable, activeCurrency, currCfg);
    const exchangeRate = getCurrencyRateToBaseYer(activeCurrency, currCfg);

    const draft: LiveOrderDraft = {
      kind: 'order',
      draftId: `dr-ord-${Date.now()}`,
      storeId: store.id,
      storeName: store.name,
      vendorType: store.vendorType,
      items: [
        {
          productId: product.id,
          title: product.title,
          qty,
          unitPriceYer,
          image: product.image,
          unitLabel: product.unitLabel,
        },
      ],
      subtotalYer,
      deliveryFeeYer,
      totalPayableYer: financials.totalCustomerPayable,
      pickupGovernorate: store.governorate,
      pickupDistrict: store.district,
      dropoffGovernorate,
      dropoffDistrict,
      dropoffAddress,
      currencyCode: activeCurrency,
      displayTotal,
      exchangeRate,
      codEligible: codEligibility.isCodAllowed,
      codReason: codEligibility.reason,
      walletBalanceYer: actor.walletBalance,
      canPayFromWallet: actor.walletBalance >= financials.totalCustomerPayable,
      availablePaymentMethods: paymentMethods,
    };

    return {
      ok: true,
      draft,
      reply: `جهزت لك مسودة شراء ${product.title} (الكمية ${qty}) من ${store.name}. الإجمالي شامل التوصيل ${formatCurrencyAmount(displayTotal, activeCurrency)}. راجع العنوان وطريقة الدفع ثم اضغط تأكيد وإتمام العملية.`,
    };
  }

  // 3. Confirm Purchase (Real PlatformOrder inside withDbLock)
  if (action === 'confirm_purchase') {
    if (!hasPermission(actor, 'place_orders')) {
      return {
        ok: false,
        statusCode: 403,
        error: 'حسابك لا يمتلك صلاحية إنشاء الطلبات.',
        reply: 'حسابك الحالي لا يملك صلاحية تنفيذ طلبات الشراء.',
      };
    }

    return withDbLock(() => {
      const productId = String(payload.productId || '').trim();
      const rawItems = Array.isArray(payload.items)
        ? (payload.items as { productId: string; qty: number; offerId?: string }[])
        : productId
          ? [{ productId, qty: Number(payload.quantity || 1) }]
          : [];

      if (rawItems.length === 0) {
        return {
          ok: false,
          statusCode: 400,
          error: 'يرجى تحديد منتج واحد على الأقل لتأكيد الشراء.',
          reply: 'لم يتحدد المنتج بعد، يرجى اختيار المنتج أولاً.',
        };
      }

      const firstProd = db.products.find((p) => p.id === rawItems[0].productId);
      const store = db.stores.find((s) => s.id === (payload.storeId || firstProd?.storeId));
      if (!store) {
        return { ok: false, statusCode: 404, error: 'المتجر غير موجود.', reply: 'المتجر غير موجود.' };
      }
      if (!store.isOpen) {
        return { ok: false, statusCode: 400, error: 'المتجر مغلق حالياً.', reply: 'هذا المتجر مغلق حالياً.' };
      }

      const defaults = resolveUserAddressDefaults(db, actor);
      const isStorePickup =
        payload.fulfillmentMode === 'pickup' ||
        String(payload.dropoffAddress || '').trim().startsWith('استلام مباشر من مقر المتجر');
      const targetGov = isStorePickup
        ? store.governorate
        : String(payload.dropoffGovernorate || defaults.gov).trim() || defaults.gov;
      const targetDist = isStorePickup
        ? store.district
        : String(payload.dropoffDistrict || defaults.dist).trim() || defaults.dist;
      const dropoffAddress = isStorePickup
        ? `استلام مباشر من مقر المتجر — ${store.name} (${store.district})`
        : String(payload.dropoffAddress || defaults.addr).trim();
      if (!isStorePickup && dropoffAddress.length < 4) {
        return {
          ok: false,
          statusCode: 400,
          error: 'يرجى إدخال عنوان التوصيل التفصيلي (4 أحرف على الأقل).',
          reply: 'أحتاج عنوان التوصيل التفصيلي لإتمام الطلب.',
        };
      }

      const now = new Date().toISOString();
      const allowNegativeStock = Boolean(store.businessSettings?.allowNegativeStock);
      const verifiedItems: PlatformOrder['items'] = [];

      for (const item of rawItems) {
        const product = db.products.find((p) => p.id === item.productId && p.storeId === store.id);
        if (!product) {
          return {
            ok: false,
            statusCode: 400,
            error: 'أحد المنتجات لم يعد متاحاً في المتجر.',
            reply: 'أحد المنتجات لم يعد متاحاً في المتجر.',
          };
        }
        if (!product.inStock && !allowNegativeStock) {
          return {
            ok: false,
            statusCode: 400,
            error: `الصنف (${product.title}) نفذت كميته حالياً.`,
            reply: `عذراً، الصنف ${product.title} نفذت كميته حالياً.`,
          };
        }
        const cleanQty = Math.min(99, Math.max(1, Math.round(Number(item.qty || 1))));
        if (product.trackInventory !== false && !product.isService) {
          const avail = Math.round(product.stockQty ?? (product.inStock ? 100 : 0));
          if (avail - cleanQty < 0 && !allowNegativeStock) {
            return {
              ok: false,
              statusCode: 409,
              error: `الكمية المطلوبة من (${product.title}) تتجاوز المخزون المتاح (${avail}).`,
              reply: `الكمية المتاحة من ${product.title} هي ${avail} فقط.`,
            };
          }
        }
        let unitPrice = product.price;
        let verifiedOfferId: string | undefined;
        if (item.offerId) {
          const offer = db.businessOffers.find(
            (o) => o.id === item.offerId && o.storeId === store.id && o.productId === product.id
          );
          if (offer && offer.publishedToStorefront && evaluateOfferEffectiveStatus(offer, product, Date.now()) === 'active') {
            unitPrice = offer.offerPrice;
            verifiedOfferId = offer.id;
          }
        }
        verifiedItems.push({
          productId: product.id,
          title: product.title,
          qty: cleanQty,
          unitPrice,
          offerId: verifiedOfferId,
          image: product.image,
          unitLabel: product.unitLabel,
        });
      }

      const subtotal = verifiedItems.reduce((acc, i) => acc + i.unitPrice * i.qty, 0);
      const pickupGovObj = db.governorates.find((g) => g.name === store.governorate);
      const deliveryFee = isStorePickup
        ? 0
        : calculateDeliveryFee({
            baseGovernorateFee: pickupGovObj ? pickupGovObj.baseDeliveryFee : 1200,
            pickupGovernorate: store.governorate,
            pickupDistrict: store.district,
            dropoffGovernorate: targetGov,
            dropoffDistrict: targetDist,
            config: db.config,
          });
      const financials = calculateOrderFinancials({
        orderSubtotal: subtotal,
        deliveryFee,
        vendorType: store.vendorType,
        config: db.config,
        commissionOverridePercent: store.commissionOverridePercent,
      });

      const activePaymentMethods = getActivePaymentMethods(
        mergePaymentMethods(db.config.paymentMethods, db.config),
        db.config
      );
      const payFromWallet = Boolean(payload.payFromWallet);
      const method: WalletProvider =
        typeof payload.paymentMethod === 'string' && payload.paymentMethod.trim()
          ? (payload.paymentMethod.trim() as WalletProvider)
          : 'cod';
      const selectedPm = activePaymentMethods.find((m) => m.code === method);
      if (!payFromWallet && !selectedPm) {
        return {
          ok: false,
          statusCode: 400,
          error: 'وسيلة الدفع المختارة معطلة مؤقتاً أو غير متاحة.',
          reply: 'وسيلة الدفع المختارة غير متاحة حالياً، اختر وسيلة أخرى.',
        };
      }

      const customerUser = db.users.find((u) => u.id === actor.id) || actor;
      const customerTrust = getOrCreateCustomerTrustScore(customerUser);
      const codEligibility = evaluateCustomerCodEligibility({
        trustScore: customerTrust,
        orderTotal: financials.totalCustomerPayable,
      });
      if (method === 'cod' && !payFromWallet && !codEligibility.isCodAllowed) {
        return {
          ok: false,
          statusCode: 403,
          error: codEligibility.reason || 'تم إيقاف الدفع عند الاستلام مؤقتاً لحسابك.',
          reply: codEligibility.reason || 'الدفع عند الاستلام غير متاح لهذا الطلب؛ يمكنك السداد بالمحفظة.',
        };
      }

      const isCodOrder = method === 'cod' && !payFromWallet;
      const isExternalTransfer = !isCodOrder && !payFromWallet;
      let validatedExternalRef: string | undefined;

      if (isExternalTransfer) {
        if (selectedPm?.requiresReference !== false) {
          const refCheck = validateRealTransferReference(
            typeof payload.paymentReference === 'string' ? payload.paymentReference : ''
          );
          if (!refCheck.ok) {
            return { ok: false, statusCode: 400, error: refCheck.error, reply: refCheck.error };
          }
          if (
            findDuplicateTransferReference({
              reference: refCheck.reference,
              orders: db.orders,
              transactions: db.transactions,
              transportRequests: db.directTransportRequests,
              realEstateAds: db.realEstateAds,
            })
          ) {
            const dupMsg = 'رقم الحوالة / الإشعار المرجعي مستخدم مسبقاً في طلب أو عملية أخرى.';
            return { ok: false, statusCode: 409, error: dupMsg, reply: dupMsg };
          }
          validatedExternalRef = refCheck.reference;
        }
      }

      if (payFromWallet) {
        if (customerUser.walletBalance < financials.totalCustomerPayable) {
          const lowMsg = 'رصيد محفظتك داخل المنصة لا يكفي لتغطية قيمة الطلب والتوصيل.';
          return { ok: false, statusCode: 400, error: lowMsg, reply: lowMsg };
        }
        customerUser.walletBalance = Math.round(
          customerUser.walletBalance - financials.totalCustomerPayable
        );
      }

      const newOrderId = `ord-${Date.now()}`;
      const trackingCode = `KNZ-${Math.floor(1000 + Math.random() * 9000)}`;

      for (const item of verifiedItems) {
        const product = db.products.find((p) => p.id === item.productId);
        if (product && product.trackInventory !== false && !product.isService) {
          const applied = applyStockMovementToProduct({
            product,
            movementType: 'sale',
            unitQty: item.qty,
            conversionFactor: 1,
            unitName: product.baseUnit || product.unitLabel || 'قطعة',
            allowNegativeStock,
            referenceType: 'storefront_order',
            referenceId: newOrderId,
            reason: `طلب مساعد لايف ${trackingCode}`,
            actorUserId: customerUser.id,
            actorName: customerUser.name,
            now,
          });
          if (applied.ok) {
            product.stockQty = applied.nextStockQty;
            product.inStock = applied.nextInStock;
            db.stockMovements.unshift(applied.movement);
          }
        }
      }

      const refCode = payFromWallet
        ? `WLT-${generateChallengeId('WA').slice(3)}`
        : validatedExternalRef;
      const dropoffLat = typeof payload.dropoffLat === 'number' ? payload.dropoffLat : undefined;
      const dropoffLng = typeof payload.dropoffLng === 'number' ? payload.dropoffLng : undefined;
      const hasValidGps = isValidGeoCoordinate(dropoffLat, dropoffLng);
      const routeCoords = buildOrderRouteCoordinates({
        pickupGovernorate: store.governorate,
        pickupDistrict: store.district,
        dropoffGovernorate: targetGov,
        dropoffDistrict: targetDist,
        driverProgress: 12,
        dropoffLat: hasValidGps ? dropoffLat : undefined,
        dropoffLng: hasValidGps ? dropoffLng : undefined,
      });

      const deliveryPin = generateSecurityPin();
      const pickupPin = generateSecurityPin();
      const rateAtOrder = getCurrencyRateToBaseYer(activeCurrency, currCfg);
      const displayTotal = convertFromBaseYer(financials.totalCustomerPayable, activeCurrency, currCfg);

      const newOrder: PlatformOrder = {
        id: newOrderId,
        trackingCode,
        customerId: customerUser.id,
        customerName: customerUser.name,
        customerPhone: customerUser.phone,
        storeId: store.id,
        storeName: store.name,
        vendorType: store.vendorType,
        pickupGovernorate: store.governorate,
        pickupDistrict: store.district,
        dropoffGovernorate: targetGov,
        dropoffDistrict: targetDist,
        dropoffAddress,
        fulfillmentMode: isStorePickup ? 'pickup' : 'delivery',
        coordinates: routeCoords,
        items: verifiedItems,
        paymentMethod: method,
        paymentReference: refCode,
        paidFromWallet: payFromWallet,
        status: isExternalTransfer
          ? 'pending_review'
          : isStorePickup
            ? 'merchant_confirmed'
            : 'awaiting_driver',
        financials,
        settlementStatus: 'pending',
        paymentVerificationStatus: payFromWallet
          ? 'verified_wallet'
          : isCodOrder
            ? 'cod_cash'
            : 'pending_transfer_check',
        escrowStage: payFromWallet
          ? 'held_in_escrow'
          : isCodOrder
            ? 'cod_pending_collection'
            : 'awaiting_payment_verification',
        deliveryPin,
        pickupPin,
        disputeStatus: 'none',
        escrowVerifiedAt: payFromWallet ? now : undefined,
        currencyCode: activeCurrency,
        exchangeRateAtOrder: rateAtOrder,
        displayTotal,
        createdAt: now,
        updatedAt: now,
      };

      db.orders.unshift(newOrder);

      if (newOrder.paymentMethod !== 'cod' || payFromWallet) {
        db.transactions.unshift({
          id: `tx-${Date.now()}`,
          orderId: newOrder.id,
          actorUserId: customerUser.id,
          fromUser: newOrder.customerName,
          toUser: 'حساب ضمان كنز اليمن',
          walletProvider: newOrder.paymentMethod,
          referenceCode: refCode || 'WALLET-TX',
          amount: financials.totalCustomerPayable,
          currencyCode: activeCurrency,
          originalAmount: displayTotal,
          exchangeRateToYer: rateAtOrder,
          txType: 'customer_payment',
          status: payFromWallet ? 'verified' : 'pending',
          note: payFromWallet
            ? `خصم وحجز فوري في الضمان عبر المساعد لايف لطلب ${trackingCode}`
            : `حوالة ${newOrder.paymentMethod} لطلب ${trackingCode} — بانتظار المراجعة`,
          createdAt: now,
        });
      }

      db.chatMessages.push({
        id: `msg-${Date.now()}`,
        orderId: newOrder.id,
        senderId: 'system',
        senderName: 'المساعد لايف — ضمان كنز اليمن',
        senderRole: 'staff',
        text: `تم إنشاء الطلب ${trackingCode} عبر المساعد لايف. رمز تأكيد الاستلام السري الخاص بك: ${deliveryPin}.`,
        createdAt: now,
      });

      appendAudit(
        customerUser.name,
        customerUser.role,
        `إتمام شراء عبر المساعد لايف ${trackingCode} بقيمة ${financials.totalCustomerPayable} ر.ي`,
        store.name,
        'info'
      );
      dispatchNotification({
        section: 'merchant',
        eventType: 'order_status',
        kind: 'order:created',
        title: `طلب جديد ${trackingCode}`,
        body: `طلب جديد من ${customerUser.name} لمتجر ${store.name}.`,
        entityType: 'order',
        entityId: newOrder.id,
        storeId: store.id,
        orderId: newOrder.id,
        actorUserId: customerUser.id,
        targetUserIds: [store.ownerId],
      });
      saveDb();

      const sanitized = sanitizeOrderForActor(newOrder, customerUser);
      const receipt: LiveCompletedReceipt = {
        kind: 'order',
        id: newOrder.id,
        trackingCode: newOrder.trackingCode,
        deliveryPin: newOrder.deliveryPin,
        status: newOrder.status,
        statusLabelAr: mapLiveOrderStatusArabic(newOrder.status, 'order'),
        totalYer: financials.totalCustomerPayable,
        currencyCode: activeCurrency,
        displayTotal,
        summaryAr: isStorePickup
          ? `تم تأكيد طلب الاستلام المباشر ${trackingCode} من ${store.name} بنجاح (بدون توصيل). رمز الاستلام الخاص بك هو ${deliveryPin}، وسيتم تجهيز طلبك للاستلام من المتجر.`
          : `تم تأكيد طلبك ${trackingCode} من ${store.name} بنجاح. رمز تأكيد الاستلام الخاص بك هو ${deliveryPin}، وسأبقى معك حتى يصلك الكابتن.`,
        createdAt: now,
      };

      return {
        ok: true,
        receipt,
        order: sanitized,
        walletBalance: customerUser.walletBalance,
        reply: receipt.summaryAr,
      };
    });
  }

  // 4. Prepare Craft Quote Draft
  if (action === 'prepare_craft_draft') {
    const query = sanitizePlainText(String(payload.query || payload.problemTitle || ''), 200);
    const store = findMatchingCraftStore(
      db,
      query,
      typeof payload.storeId === 'string' ? payload.storeId : undefined
    );
    if (!store) {
      return {
        ok: false,
        statusCode: 404,
        error: 'لا يوجد فني صيانة متاح حالياً.',
        reply: 'لم أجد فني صيانة مفتوحاً حالياً في المنصة.',
      };
    }
    const defaults = resolveUserAddressDefaults(db, actor);
    const urgency: 'normal' | 'urgent' | 'emergency' =
      payload.urgency === 'emergency' || payload.urgency === 'urgent'
        ? payload.urgency
        : 'normal';

    const problemTitle = sanitizePlainText(
      String(payload.problemTitle || query || `طلب صيانة لدى ${store.name}`),
      100
    );
    const problemDescription = sanitizePlainText(
      String(
        payload.problemDescription ||
          `طلب معاينة وإصلاح عاجل: ${problemTitle} في ${defaults.gov} - ${defaults.dist}`
      ),
      400
    );

    const draft: LiveCraftQuoteDraft = {
      kind: 'craft_quote',
      draftId: `dr-craft-${Date.now()}`,
      storeId: store.id,
      storeName: store.name,
      serviceCategory: store.subCategory || store.category,
      problemTitle: problemTitle.length >= 4 ? problemTitle : `معاينة ${store.category}`,
      problemDescription:
        problemDescription.length >= 10
          ? problemDescription
          : `${problemTitle} — نرجو إرسال الفني للمعاينة والتسعير`,
      governorate: String(payload.governorate || defaults.gov),
      district: String(payload.district || defaults.dist),
      address: String(payload.address || defaults.addr),
      preferredDate: typeof payload.preferredDate === 'string' ? payload.preferredDate : undefined,
      preferredSlot: typeof payload.preferredSlot === 'string' ? payload.preferredSlot : undefined,
      urgency,
      currencyCode: activeCurrency,
    };

    const schedText = draft.preferredSlot
      ? ` ليوم ${draft.preferredDate || 'الغد'} (${draft.preferredSlot})`
      : '';

    return {
      ok: true,
      draft,
      reply: `جهزت لك مسودة حجز فني لدى (${store.name}) لمشكلة: ${draft.problemTitle}${schedText}. راجع الموقع واضغط تأكيد لإرسال طلب المعاينة فوراً.`,
    };
  }

  // 5. Confirm Craft Booking
  if (action === 'confirm_craft_booking') {
    if (!hasPermission(actor, 'place_orders')) {
      return { ok: false, statusCode: 403, error: 'غير مصرح بحجز الخدمات المهنية.', reply: 'غير مصرح.' };
    }
    return withDbLock(() => {
      const store = db.stores.find((s) => s.id === payload.storeId);
      const defaults = resolveUserAddressDefaults(db, actor);
      const body = {
        storeId: store?.id || String(payload.storeId || ''),
        problemTitle: sanitizePlainText(String(payload.problemTitle || ''), 120),
        problemDescription: sanitizePlainText(
          String(
            payload.problemDescription ||
              `${String(payload.problemTitle || 'طلب صيانة')} — معاينة وتنفيذ في الموقع`
          ),
          500
        ),
        governorate: String(payload.governorate || defaults.gov),
        district: String(payload.district || defaults.dist),
        address: String(payload.address || defaults.addr),
        urgency: (payload.urgency === 'emergency' || payload.urgency === 'urgent'
          ? payload.urgency
          : 'normal') as 'normal' | 'urgent' | 'emergency',
      };
      const validation = validateCraftQuoteRequest(body, store);
      if (!validation.valid || !store) {
        const err = validation.error || 'بيانات حجز الفني غير مكتملة.';
        return { ok: false, statusCode: 400, error: err, reply: err };
      }

      const now = new Date().toISOString();
      const preferredDate =
        typeof payload.preferredDate === 'string' && payload.preferredDate.trim()
          ? payload.preferredDate.trim()
          : undefined;
      const preferredSlot =
        typeof payload.preferredSlot === 'string' && payload.preferredSlot.trim()
          ? payload.preferredSlot.trim()
          : undefined;

      const newQuote: CraftQuote = {
        id: `qt-${Date.now()}`,
        customerId: actor.id,
        customerName: actor.name,
        customerPhone: actor.phone,
        craftsmanUserId: store.ownerId,
        storeId: store.id,
        storeName: store.name,
        serviceCategory: store.subCategory || store.category,
        problemTitle: body.problemTitle,
        problemDescription: body.problemDescription,
        governorate: body.governorate,
        district: body.district,
        address: body.address,
        preferredDate,
        preferredSlot,
        urgency: body.urgency,
        status: 'pending_quote',
        createdAt: now,
        updatedAt: now,
      };
      db.craftQuotes.unshift(newQuote);
      appendAudit(
        actor.name,
        actor.role,
        `حجز خدمة مهنية عبر المساعد لايف (${newQuote.problemTitle}) لدى ${store.name}`,
        newQuote.id,
        'info'
      );
      dispatchNotification({
        section: 'craftsman',
        eventType: 'craft_quotes',
        kind: 'craft:quote',
        title: `طلب معاينة جديد: ${newQuote.problemTitle}`,
        body: `أرسل ${actor.name} طلب معاينة مهنية لمتجر ${store.name}.`,
        entityType: 'craft_quote',
        entityId: newQuote.id,
        storeId: store.id,
        actorUserId: actor.id,
        targetUserIds: [store.ownerId],
      });
      saveDb();

      const receipt: LiveCompletedReceipt = {
        kind: 'craft_quote',
        id: newQuote.id,
        trackingCode: newQuote.id.toUpperCase(),
        status: newQuote.status,
        statusLabelAr: mapLiveOrderStatusArabic(newQuote.status, 'craft_quote'),
        summaryAr: `تم إرسال حجز المعاينة إلى ${store.name} بنجاح برقم ${newQuote.id}. سيتم إشعارك فور تسعيرة الفني.`,
        createdAt: now,
      };

      return {
        ok: true,
        receipt,
        quote: newQuote,
        reply: receipt.summaryAr,
      };
    });
  }

  // 6. Prepare Direct Transport Draft
  if (action === 'prepare_transport_draft') {
    const defaults = resolveUserAddressDefaults(db, actor);
    const pickupGov = String(payload.pickupGovernorate || defaults.gov);
    const pickupDist = String(payload.pickupDistrict || defaults.dist);
    const pickupAddr = String(payload.pickupAddress || defaults.addr);
    const dropoffGov = String(payload.dropoffGovernorate || defaults.gov);
    const dropoffDist = String(payload.dropoffDistrict || defaults.dist);
    const dropoffAddr = String(payload.dropoffAddress || `${dropoffGov} - ${dropoffDist} - نقطة التسليم`);

    const vehicleType: TransportVehicleType = (
      ['motorcycle', 'sedan', 'suv', 'bus', 'van', 'taxi', 'luxury', 'pickup', 'truck'].includes(String(payload.vehicleType || ''))
        ? payload.vehicleType
        : 'sedan'
    ) as TransportVehicleType;

    const pickupGovObj = db.governorates.find((g) => g.name === pickupGov);
    const estimate = calculateDirectTransportEstimate({
      baseGovernorateFee: pickupGovObj ? pickupGovObj.baseDeliveryFee : 1200,
      pickupGovernorate: pickupGov,
      pickupDistrict: pickupDist,
      dropoffGovernorate: dropoffGov,
      dropoffDistrict: dropoffDist,
      vehicleType,
      config: db.config,
    });

    const cargoTitle = sanitizePlainText(
      String(payload.cargoTitle || 'توصيل طرد مباشر'),
      120
    );
    const displayTotal = convertFromBaseYer(estimate.estimatedTariff, activeCurrency, currCfg);
    const pmOptions = buildPaymentMethodOptions(db);

    const draft: LiveTransportDraft = {
      kind: 'transport',
      draftId: `dr-tr-${Date.now()}`,
      transportType: payload.transportType === 'passenger' ? 'passenger' : 'cargo',
      vehicleType,
      cargoTitle: cargoTitle.length >= 3 ? cargoTitle : 'توصيل شحنة مباشرة',
      cargoDescription: sanitizePlainText(
        String(payload.cargoDescription || `${cargoTitle} (${TRANSPORT_VEHICLE_LABELS[vehicleType]})`),
        300
      ),
      pickupGovernorate: pickupGov,
      pickupDistrict: pickupDist,
      pickupAddress: pickupAddr,
      dropoffGovernorate: dropoffGov,
      dropoffDistrict: dropoffDist,
      dropoffAddress: dropoffAddr,
      recipientName: String(payload.recipientName || actor.name),
      recipientPhone: String(payload.recipientPhone || actor.phone),
      estimatedTariffYer: estimate.estimatedTariff,
      customerBudgetYer: estimate.estimatedTariff,
      currencyCode: activeCurrency,
      displayTotal,
      walletBalanceYer: actor.walletBalance,
      canPayFromWallet: actor.walletBalance >= estimate.estimatedTariff,
      availablePaymentMethods: pmOptions,
    };

    return {
      ok: true,
      draft,
      reply: `جهزت لك مسودة حجز توصيل (${TRANSPORT_VEHICLE_LABELS[vehicleType]}) بتعرفة تقديرية ${formatCurrencyAmount(displayTotal, activeCurrency)}. راجع العناوين وطريقة الدفع ثم اضغط تأكيد لإرسالها للكباتن.`,
    };
  }

  // 7. Confirm Transport Booking
  if (action === 'confirm_transport_booking') {
    if (!hasPermission(actor, 'direct_transport')) {
      return { ok: false, statusCode: 403, error: 'حسابك لا يملك صلاحية النقل المباشر.', reply: 'غير مصرح.' };
    }
    return withDbLock(() => {
      const defaults = resolveUserAddressDefaults(db, actor);
      const vehicleType = (
        ['motorcycle', 'sedan', 'suv', 'bus', 'van', 'taxi', 'luxury', 'pickup', 'truck'].includes(String(payload.vehicleType || ''))
          ? payload.vehicleType
          : 'sedan'
      ) as TransportVehicleType;

      const pickupGovernorate = String(payload.pickupGovernorate || defaults.gov);
      const pickupDistrict = String(payload.pickupDistrict || defaults.dist);
      const dropoffGovernorate = String(payload.dropoffGovernorate || defaults.gov);
      const dropoffDistrict = String(payload.dropoffDistrict || defaults.dist);

      const pickupGovObj = db.governorates.find((g) => g.name === pickupGovernorate);
      const estimate = calculateDirectTransportEstimate({
        baseGovernorateFee: pickupGovObj ? pickupGovObj.baseDeliveryFee : 1200,
        pickupGovernorate,
        pickupDistrict,
        dropoffGovernorate,
        dropoffDistrict,
        vehicleType,
        config: db.config,
      });

      const customerBudgetYer = Math.max(
        400,
        Math.round(Number(payload.customerBudgetYer || estimate.estimatedTariff))
      );

      const body = {
        recipientName: String(payload.recipientName || actor.name).trim(),
        recipientPhone:
          typeof payload.recipientPhone === 'string' && isValidYemeniMobile(payload.recipientPhone)
            ? normalizeYemeniPhone(payload.recipientPhone)
            : actor.phone,
        pickupGovernorate,
        pickupDistrict,
        pickupAddress: String(payload.pickupAddress || defaults.addr),
        dropoffGovernorate,
        dropoffDistrict,
        dropoffAddress: String(payload.dropoffAddress || `${defaults.gov} - ${defaults.dist} - وجهة التسليم`),
        vehicleType,
        transportType: (payload.transportType === 'passenger' ? 'passenger' : 'cargo') as 'cargo' | 'passenger',
        cargoTitle: sanitizePlainText(String(payload.cargoTitle || 'توصيل شحنة عبر المساعد لايف'), 120),
        cargoDescription: sanitizePlainText(
          String(payload.cargoDescription || payload.cargoTitle || 'توصيل شحنة عبر المساعد لايف'),
          400
        ),
        pricingMode: 'instant' as const,
        customerBudget: customerBudgetYer,
      };

      const validation = validateDirectTransportPayload(body, db.governorates);
      if (!validation.ok) {
        return {
          ok: false,
          statusCode: 400,
          error: validation.error || 'بيانات النقل غير مكتملة.',
          reply: validation.error || 'بيانات النقل غير مكتملة.',
        };
      }
      const payFromWallet = Boolean(payload.payFromWallet);
      const method: WalletProvider =
        typeof payload.paymentMethod === 'string' && payload.paymentMethod.trim()
          ? (payload.paymentMethod.trim() as WalletProvider)
          : 'cod';
      const activeMethods = getActivePaymentMethods(
        mergePaymentMethods(db.config.paymentMethods, db.config),
        db.config
      );
      const selectedPm = activeMethods.find((m) => m.code === method);
      if (!payFromWallet && !selectedPm) {
        return { ok: false, statusCode: 400, error: 'وسيلة الدفع غير متاحة حالياً.', reply: 'وسيلة الدفع غير متاحة.' };
      }

      let validatedExternalRef: string | undefined;
      if (!payFromWallet && method !== 'cod' && selectedPm?.requiresReference !== false) {
        const refCheck = validateRealTransferReference(
          typeof payload.paymentReference === 'string' ? payload.paymentReference : ''
        );
        if (!refCheck.ok) {
          return { ok: false, statusCode: 400, error: refCheck.error, reply: refCheck.error };
        }
        if (
          findDuplicateTransferReference({
            reference: refCheck.reference,
            orders: db.orders,
            transactions: db.transactions,
            transportRequests: db.directTransportRequests,
            realEstateAds: db.realEstateAds,
          })
        ) {
          const dupMsg = 'رقم الحوالة مستخدم مسبقاً في عملية أخرى.';
          return { ok: false, statusCode: 409, error: dupMsg, reply: dupMsg };
        }
        validatedExternalRef = refCheck.reference;
      }

      const customerUser = db.users.find((u) => u.id === actor.id) || actor;
      if (payFromWallet) {
        if (customerUser.walletBalance < customerBudgetYer) {
          const err = 'رصيد محفظتك داخل المنصة لا يكفي لتغطية قيمة الرحلة.';
          return { ok: false, statusCode: 400, error: err, reply: err };
        }
        customerUser.walletBalance = Math.round(customerUser.walletBalance - customerBudgetYer);
      }

      const now = new Date().toISOString();
      const trackingCode = `TR-${Math.floor(1000 + Math.random() * 9000)}`;
      const displayTotal = convertFromBaseYer(customerBudgetYer, activeCurrency, currCfg);
      const requestItem: DirectTransportRequest = {
        id: `tr-${Date.now()}-${Math.floor(Math.random() * 900)}`,
        trackingCode,
        customerId: customerUser.id,
        customerName: customerUser.name,
        customerPhone: customerUser.phone,
        recipientName: body.recipientName,
        recipientPhone: validation.normalizedRecipientPhone,
        pickupGovernorate: body.pickupGovernorate,
        pickupDistrict: body.pickupDistrict,
        pickupAddress: body.pickupAddress,
        dropoffGovernorate: body.dropoffGovernorate,
        dropoffDistrict: body.dropoffDistrict,
        dropoffAddress: body.dropoffAddress,
        scope: estimate.scope,
        vehicleType,
        transportType: body.transportType,
        cargoTitle: body.cargoTitle,
        cargoDescription: body.cargoDescription,
        pricingMode: 'instant',
        estimatedTariff: estimate.estimatedTariff,
        customerBudget: customerBudgetYer,
        currencyCode: activeCurrency,
        originalAmount: displayTotal,
        paymentMethod: method,
        paymentReference: payFromWallet
          ? `WLT-${generateChallengeId('WL').slice(3)}`
          : validatedExternalRef,
        paidFromWallet: payFromWallet,
        status: 'open',
        createdAt: now,
        updatedAt: now,
      };

      db.directTransportRequests.unshift(requestItem);
      appendAudit(
        customerUser.name,
        customerUser.role,
        `حجز نقل مباشر عبر المساعد لايف ${trackingCode}`,
        trackingCode,
        'info'
      );
      dispatchNotification({
        section: 'transport',
        eventType: 'transport_activity',
        kind: 'transport:created',
        title: `طلب نقل جديد ${trackingCode}`,
        body: `${requestItem.cargoTitle} (${requestItem.pickupGovernorate} ← ${requestItem.dropoffGovernorate}).`,
        entityType: 'transport',
        entityId: requestItem.id,
        actorUserId: customerUser.id,
        targetRoles: ['driver', 'admin'],
        broadcastToSubscribers: true,
      });
      saveDb();

      const receipt: LiveCompletedReceipt = {
        kind: 'transport',
        id: requestItem.id,
        trackingCode,
        status: requestItem.status,
        statusLabelAr: mapLiveOrderStatusArabic(requestItem.status, 'transport'),
        totalYer: customerBudgetYer,
        currencyCode: activeCurrency,
        displayTotal,
        summaryAr: `تم نشر طلب التوصيل المباشر برقم ${trackingCode} بنجاح. يمكنك متابعة قبول الكابتن من هذه الشاشة.`,
        createdAt: now,
      };

      return {
        ok: true,
        receipt,
        transportRequest: requestItem,
        walletBalance: customerUser.walletBalance,
        reply: receipt.summaryAr,
      };
    });
  }

  // 8. Submit Wallet Topup
  if (action === 'submit_wallet_topup') {
    return withDbLock(() => {
      const user = db.users.find((u) => u.id === actor.id);
      if (!user) return { ok: false, statusCode: 404, error: 'الحساب غير موجود.', reply: 'الحساب غير موجود.' };

      const rawAmountCheck = validateMoneyAmount(payload.amount, {
        min: activeCurrency === 'YER' ? 500 : 1,
        max: activeCurrency === 'YER' ? 10_000_000 : 100_000,
        integer: activeCurrency === 'YER',
        label: 'مبلغ الشحن',
      });
      if (!rawAmountCheck.valid) {
        return { ok: false, statusCode: 400, error: rawAmountCheck.error, reply: rawAmountCheck.error };
      }
      const originalAmount = rawAmountCheck.value;
      const cleanAmount = convertToBaseYer(originalAmount, activeCurrency, currCfg);
      const exchangeRateToYer = getCurrencyRateToBaseYer(activeCurrency, currCfg);
      const provider = (typeof payload.walletProvider === 'string' && payload.walletProvider.trim()
        ? payload.walletProvider.trim()
        : 'jaib') as WalletProvider;

      const refCheck = validateRealTransferReference(
        typeof payload.referenceCode === 'string' ? payload.referenceCode : ''
      );
      if (!refCheck.ok) {
        return { ok: false, statusCode: 400, error: refCheck.error, reply: refCheck.error };
      }
      if (
        findDuplicateTransferReference({
          reference: refCheck.reference,
          orders: db.orders,
          transactions: db.transactions,
          transportRequests: db.directTransportRequests,
          realEstateAds: db.realEstateAds,
        })
      ) {
        const dupMsg = 'رقم الحوالة مستخدم مسبقاً في عملية أخرى.';
        return { ok: false, statusCode: 409, error: dupMsg, reply: dupMsg };
      }

      const now = new Date().toISOString();
      const tx: WalletTransaction = {
        id: `tx-${Date.now()}`,
        actorUserId: user.id,
        fromUser: user.name,
        toUser: 'محفظتي في كنز اليمن',
        walletProvider: provider,
        referenceCode: refCheck.reference,
        amount: cleanAmount,
        currencyCode: activeCurrency,
        originalAmount,
        exchangeRateToYer,
        txType: 'wallet_topup',
        status: 'pending',
        note: `طلب شحن رصيد عبر المساعد لايف (${refCheck.reference})`,
        createdAt: now,
      };
      db.transactions.unshift(tx);
      appendAudit(user.name, user.role, `طلب شحن محفظة عبر المساعد لايف ${cleanAmount} ر.ي`, tx.id, 'info');
      saveDb();

      const receipt: LiveCompletedReceipt = {
        kind: 'wallet_topup',
        id: tx.id,
        trackingCode: refCheck.reference,
        status: tx.status,
        statusLabelAr: mapLiveOrderStatusArabic(tx.status, 'wallet_topup'),
        totalYer: cleanAmount,
        currencyCode: activeCurrency,
        displayTotal: originalAmount,
        summaryAr: `تم تسجيل طلب شحن المحفظة برقم الإشعار ${refCheck.reference} وبانتظار الاعتماد المالي.`,
        createdAt: now,
      };
      return { ok: true, receipt, transaction: tx, reply: receipt.summaryAr };
    });
  }

  // 9. Check Live Status
  if (action === 'check_live_status') {
    const trackingCode = typeof payload.trackingCode === 'string' ? payload.trackingCode.trim().toUpperCase() : '';
    const entityId = typeof payload.entityId === 'string' ? payload.entityId.trim() : '';

    const matchedOrder =
      db.orders.find(
        (o) =>
          o.customerId === actor.id &&
          ((trackingCode && o.trackingCode.toUpperCase() === trackingCode) ||
            (entityId && o.id === entityId))
      ) ||
      (!trackingCode && !entityId
        ? db.orders.find((o) => o.customerId === actor.id && o.status !== 'cancelled')
        : undefined);

    if (matchedOrder) {
      const sanitized = sanitizeOrderForActor(matchedOrder, actor);
      const statusLabelAr = mapLiveOrderStatusArabic(sanitized.status, 'order');
      const pinNote = sanitized.deliveryPin ? ` رمز الاستلام (PIN): ${sanitized.deliveryPin}.` : '';
      const receipt: LiveCompletedReceipt = {
        kind: 'order',
        id: sanitized.id,
        trackingCode: sanitized.trackingCode,
        deliveryPin: sanitized.deliveryPin,
        status: sanitized.status,
        statusLabelAr,
        totalYer: sanitized.financials.totalCustomerPayable,
        currencyCode: sanitized.currencyCode || 'YER',
        displayTotal: sanitized.displayTotal ?? sanitized.financials.totalCustomerPayable,
        summaryAr: `حالة الطلب ${sanitized.trackingCode}: ${statusLabelAr}.${pinNote}`,
        createdAt: sanitized.createdAt,
      };
      return { ok: true, receipt, order: sanitized, reply: receipt.summaryAr };
    }

    const matchedTransport =
      db.directTransportRequests.find(
        (t) =>
          t.customerId === actor.id &&
          ((trackingCode && t.trackingCode.toUpperCase() === trackingCode) ||
            (entityId && t.id === entityId))
      ) ||
      (!trackingCode && !entityId
        ? db.directTransportRequests.find((t) => t.customerId === actor.id)
        : undefined);

    if (matchedTransport) {
      const statusLabelAr = mapLiveOrderStatusArabic(matchedTransport.status, 'transport');
      const receipt: LiveCompletedReceipt = {
        kind: 'transport',
        id: matchedTransport.id,
        trackingCode: matchedTransport.trackingCode,
        status: matchedTransport.status,
        statusLabelAr,
        totalYer: matchedTransport.customerBudget,
        currencyCode: matchedTransport.currencyCode || 'YER',
        displayTotal: matchedTransport.originalAmount ?? matchedTransport.customerBudget,
        summaryAr: `حالة التوصيل المباشر ${matchedTransport.trackingCode}: ${statusLabelAr}.`,
        createdAt: matchedTransport.createdAt,
      };
      return { ok: true, receipt, transportRequest: matchedTransport, reply: receipt.summaryAr };
    }

    const matchedQuote =
      db.craftQuotes.find(
        (q) =>
          q.customerId === actor.id &&
          ((entityId && q.id === entityId) || (trackingCode && q.id.toUpperCase() === trackingCode))
      ) ||
      (!trackingCode && !entityId
        ? db.craftQuotes.find((q) => q.customerId === actor.id)
        : undefined);

    if (matchedQuote) {
      const statusLabelAr = mapLiveOrderStatusArabic(matchedQuote.status, 'craft_quote');
      const receipt: LiveCompletedReceipt = {
        kind: 'craft_quote',
        id: matchedQuote.id,
        trackingCode: matchedQuote.id.toUpperCase(),
        status: matchedQuote.status,
        statusLabelAr,
        summaryAr: `حالة حجز الصيانة (${matchedQuote.problemTitle}): ${statusLabelAr}.`,
        createdAt: matchedQuote.createdAt,
      };
      return { ok: true, receipt, quote: matchedQuote, reply: receipt.summaryAr };
    }

    return {
      ok: true,
      reply: 'لا توجد لديك طلبات أو حجوزات نشطة حالياً. أخبرني بما تريد شراءه أو حجزه وسأبدأ معك فوراً.',
    };
  }

  // 10. Daily Briefing ("في شي جديد؟" / "وش الجديد؟")
  if (action === 'get_daily_briefing') {
    const items: LiveBriefingItem[] = [];
    const role = actor.role;

    const myOwnedStores = db.stores.filter((s) => s.ownerId === actor.id).map((s) => s.id);

    // Merchant / Admin incoming orders
    if (role === 'merchant' || role === 'admin' || myOwnedStores.length > 0) {
      const pendingMerchantOrders = db.orders.filter(
        (o) =>
          (role === 'admin' || myOwnedStores.includes(o.storeId)) &&
          (o.status === 'pending_review' || o.status === 'merchant_confirmed')
      );
      for (const ord of pendingMerchantOrders.slice(0, 3)) {
        items.push({
          id: ord.id,
          kind: 'order',
          title: `طلب جديد ${ord.trackingCode} — ${ord.customerName}`,
          subtitle: `${ord.storeName} · ${ord.items.map((i) => `${i.title}×${i.qty}`).join('، ')}`,
          statusLabelAr: mapLiveOrderStatusArabic(ord.status, 'order'),
          badge: ord.status === 'pending_review' ? 'بانتظار التأكيد' : 'قيد التجهيز',
          amountYer: ord.financials.totalCustomerPayable,
          trackingCode: ord.trackingCode,
          suggestedPrompt: `جهز الطلب ${ord.trackingCode}`,
          suggestedLabelAr: 'تجهيز وتأكيد',
        });
      }
    }

    // Craftsman / Admin pending quotes
    if (role === 'craftsman' || role === 'admin' || myOwnedStores.length > 0) {
      const craftJobs = db.craftQuotes.filter(
        (q) =>
          (role === 'admin' || q.craftsmanUserId === actor.id || myOwnedStores.includes(q.storeId)) &&
          (q.status === 'pending_quote' || q.status === 'accepted' || q.status === 'quoted')
      );
      for (const qt of craftJobs.slice(0, 3)) {
        items.push({
          id: qt.id,
          kind: 'craft_quote',
          title: `${qt.problemTitle} — ${qt.customerName}`,
          subtitle: `${qt.governorate} · ${qt.preferredDate ? `${qt.preferredDate} ${qt.preferredSlot || ''}` : 'بانتظار تحديد موعد'}`,
          statusLabelAr: mapLiveOrderStatusArabic(qt.status, 'craft_quote'),
          badge: qt.status === 'pending_quote' ? 'معاينة جديدة' : qt.status === 'quoted' ? 'بانتظار الموافقة' : 'مجدول',
          amountYer: qt.quotedAmount,
          suggestedPrompt: qt.status === 'pending_quote' ? 'حدد موعد بكرة الساعة 2:30 العصر' : 'أرسل تذكير دفع',
          suggestedLabelAr: qt.status === 'pending_quote' ? 'حدد موعد' : 'تذكير دفع',
        });
      }
    }

    // Driver open jobs
    if (role === 'driver' || role === 'admin') {
      const openTrans = db.directTransportRequests.filter((t) => t.status === 'open').slice(0, 2);
      for (const tr of openTrans) {
        items.push({
          id: tr.id,
          kind: 'transport',
          title: `مشوار متاح ${tr.trackingCode}: ${tr.cargoTitle}`,
          subtitle: `${tr.pickupGovernorate} ← ${tr.dropoffGovernorate}`,
          statusLabelAr: mapLiveOrderStatusArabic(tr.status, 'transport'),
          badge: 'متاح للقبول',
          amountYer: tr.customerBudget,
          trackingCode: tr.trackingCode,
          suggestedPrompt: 'اقبل المشوار',
          suggestedLabelAr: 'قبول الرحلة',
        });
      }
    }

    // Customer active orders, quotes needing approval, and transport
    const myActiveOrders = db.orders.filter(
      (o) => o.customerId === actor.id && o.status !== 'delivered' && o.status !== 'cancelled'
    );
    for (const ord of myActiveOrders.slice(0, 2)) {
      items.push({
        id: ord.id,
        kind: 'order',
        title: `طلبك ${ord.trackingCode} من ${ord.storeName}`,
        subtitle: `${ord.items.map((i) => `${i.title}×${i.qty}`).join('، ')}`,
        statusLabelAr: mapLiveOrderStatusArabic(ord.status, 'order'),
        badge: ord.deliveryPin ? `PIN: ${ord.deliveryPin}` : 'نشط',
        amountYer: ord.financials.totalCustomerPayable,
        trackingCode: ord.trackingCode,
        suggestedPrompt: `تتبع ${ord.trackingCode}`,
        suggestedLabelAr: 'متابعة التوصيل',
      });
    }

    const myQuotedCrafts = db.craftQuotes.filter(
      (q) => q.customerId === actor.id && (q.status === 'quoted' || q.status === 'pending_quote')
    );
    for (const qt of myQuotedCrafts.slice(0, 2)) {
      items.push({
        id: qt.id,
        kind: 'craft_quote',
        title: `صيانة: ${qt.problemTitle} (${qt.storeName})`,
        subtitle: qt.preferredSlot
          ? `الموعد: ${qt.preferredDate || ''} ${qt.preferredSlot}`
          : 'يمكنك تحديد موعد مناسب للمعاينة',
        statusLabelAr: mapLiveOrderStatusArabic(qt.status, 'craft_quote'),
        badge: qt.status === 'quoted' ? 'تسعيرة جاهزة' : 'قيد المراجعة',
        amountYer: qt.quotedAmount,
        suggestedPrompt:
          qt.status === 'quoted' ? 'وافق على التسعيرة' : 'حدد موعد بكرة الساعة 2:30 العصر',
        suggestedLabelAr: qt.status === 'quoted' ? 'اعتماد التسعيرة' : 'جدولة موعد',
      });
    }

    const summaryText =
      items.length > 0
        ? `لديك ${items.length} مستجدات مهمة الآن: ${items
            .slice(0, 3)
            .map((x) => `${x.title} (${x.statusLabelAr})`)
            .join('، ')}. تحب أبدأ بأي واحدة منها؟`
        : 'الأمور هادئة تماماً ولا توجد مهام متأخرة الآن. تحب نستعرض المتاجر والمنتجات أو ننشئ طلباً جديداً؟';

    return {
      ok: true,
      briefingItems: items,
      reply: summaryText,
    };
  }

  // 11. Browse Marketplace (Products, Stores, Craftsmen, Haraj, Real Estate)
  if (action === 'browse_marketplace') {
    const scope = String(payload.scope || 'all');
    const query = sanitizePlainText(String(payload.query || ''), 200);
    const cleanedQuery = query
      .replace(
        /^(استعرض|اعرض|وريني|ورني|تصفح|شوف|ابحث لي عن|ابحث عن|بحث عن|دور على|دوّر على|وش المتوفر|ما المتوفر|وش عندكم|عندكم|هل يوجد|قائمة|قائمه|لي)\s+/gi,
        ''
      )
      .replace(/(?:^|\s)(?:و)?(?:ال)?(?:متاجر|منتجات|محلات|خدمات|فنيين|مهنيين|عقارات|حراج|المتاحه|المتاح|المتوفره|المتوفر)(?=$|\s|[،.؟!])/gi, ' ')
      .replace(/(?:^|\s)و(?=$|\s)/g, ' ')
      .trim();

    const browseItems: LiveBrowseItem[] = [];

    if (scope === 'all' || scope === 'product') {
      const hits = findMatchingProducts(db, cleanedQuery, scope === 'product' ? 6 : 3);
      for (const h of hits) {
        browseItems.push({
          kind: 'product',
          id: h.product.id,
          title: h.product.title,
          subtitle: `${h.store.name} · ${h.store.governorate}`,
          priceYer: h.product.price,
          image: h.product.image,
          storeId: h.store.id,
          governorate: h.store.governorate,
          badge: h.product.inStock ? 'متوفر' : 'نفذ',
          actionType: 'buy',
        });
      }
    }

    if (scope === 'all' || scope === 'store' || scope === 'craftsman') {
      const normQ = normalizeArabicMatchText(cleanedQuery);
      const qTokens = normQ.split(/\s+/).filter((t) => t.length >= 2);
      const baseStores = db.stores
        .filter((s) => s.isOpen)
        .filter((s) => (scope === 'craftsman' ? s.vendorType === 'craftsman' : scope === 'store' ? s.vendorType === 'store' : true));
      const filteredStores = qTokens.length > 0
        ? baseStores.filter((s) => {
            const hay = normalizeArabicMatchText(`${s.name} ${s.category} ${s.subCategory || ''} ${s.governorate}`);
            return qTokens.some((t) => hay.includes(t));
          })
        : baseStores;

      const stores = (qTokens.length === 0 ? baseStores : filteredStores).slice(0, scope === 'all' ? 3 : 6);

      for (const st of stores) {
        const isCraft = st.vendorType === 'craftsman';
        browseItems.push({
          kind: isCraft ? 'craftsman' : 'store',
          id: st.id,
          title: st.name,
          subtitle: `${st.category}${st.subCategory ? ` · ${st.subCategory}` : ''} · ${st.governorate}`,
          image: st.image,
          storeId: st.id,
          governorate: st.governorate,
          rating: st.rating,
          badge: isCraft ? 'خدمة مهنية' : 'متجر موثوق',
          actionType: isCraft ? 'book_craft' : 'open_store',
        });
      }
    }

    if (scope === 'haraj' || (scope === 'all' && browseItems.length < 4)) {
      const harajList = (db.harajListings || []).filter((h) => h.status === 'active').slice(0, scope === 'haraj' ? 6 : 2);
      for (const h of harajList) {
        browseItems.push({
          kind: 'haraj',
          id: h.id,
          title: h.title,
          subtitle: `${h.category} · ${h.governorate}`,
          priceYer: h.price,
          image: h.images?.[0],
          governorate: h.governorate,
          badge: 'حراج',
          actionType: 'open_haraj',
        });
      }
    }

    if (scope === 'real_estate' || (scope === 'all' && browseItems.length < 5)) {
      const reList = (db.realEstateAds || []).filter((r) => r.status === 'active').slice(0, scope === 'real_estate' ? 6 : 2);
      for (const r of reList) {
        browseItems.push({
          kind: 'real_estate',
          id: r.id,
          title: r.title,
          subtitle: `${r.category} · ${r.governorate} - ${r.district}`,
          priceYer: r.price,
          image: r.images?.[0],
          governorate: r.governorate,
          badge: r.listingType === 'sale' ? 'تمليك' : 'إيجار',
          actionType: 'open_real_estate',
        });
      }
    }

    return {
      ok: true,
      browseItems,
      matches: browseItems
        .filter((b) => b.kind === 'product' || b.kind === 'store')
        .map((b) => ({
          kind: b.kind === 'store' ? 'store' : 'product',
          id: b.id,
          title: b.title,
          subtitle: b.subtitle,
          price: b.priceYer,
          storeId: b.storeId,
        })),
      reply:
        browseItems.length > 0
          ? `عرضت لك ${browseItems.length} خيارات متاحة على الشاشة الآن، أبرزها: ${browseItems
              .slice(0, 3)
              .map((b) => `${b.title}${b.priceYer ? ` (${formatCurrencyAmount(convertFromBaseYer(b.priceYer, activeCurrency, currCfg), activeCurrency)})` : ''}`)
              .join('، ')}. يمكنك اختيار أي بطاقة مباشرة أو إخباري بالاسم لأجهز الطلب فوراً.`
          : 'لم أجد نتائج مطابقة حالياً، جرّب اسم منتج أو قسم آخر وسأعرضه لك فوراً.',
    };
  }

  // 12. Schedule Craft Visit / Inspection Appointment
  if (action === 'schedule_appointment') {
    const schedText = sanitizePlainText(String(payload.scheduleText || ''), 200);
    const extracted = extractSchedulePreference(schedText);
    const preferredDate = String(payload.preferredDate || extracted.preferredDate);
    const preferredSlot = String(payload.preferredSlot || extracted.preferredSlot);

    return withDbLock(() => {
      const targetQuoteId = typeof payload.quoteId === 'string' ? payload.quoteId.trim() : '';
      const quote =
        (targetQuoteId ? db.craftQuotes.find((q) => q.id === targetQuoteId) : undefined) ||
        db.craftQuotes.find(
          (q) =>
            (q.customerId === actor.id || q.craftsmanUserId === actor.id || actor.role === 'admin') &&
            q.status !== 'completed' &&
            q.status !== 'cancelled' &&
            q.status !== 'declined'
        );

      if (!quote) {
        const normSched = normalizeArabicMatchText(schedText);
        if (/فني|صيان|كهرب|سباك|تكييف|معاين|عطل|اصلاح/i.test(normSched)) {
          return executeLiveAction(deps, actor, 'prepare_craft_draft', {
            query: schedText,
            preferredDate,
            preferredSlot,
            currencyCode: activeCurrency,
          });
        }
        return {
          ok: true,
          reply: 'لا يوجد لديك طلب صيانة نشط لتحديد موعده حالياً. يمكنك قول: «احجز فني تكييف بكرة الساعة 2:30 العصر» لإنشاء طلب جديد.',
        };
      }

      quote.preferredDate = preferredDate;
      quote.preferredSlot = preferredSlot;
      quote.updatedAt = new Date().toISOString();

      const recipientUserId = quote.customerId === actor.id ? quote.craftsmanUserId : quote.customerId;
      dispatchNotification({
        section: quote.customerId === actor.id ? 'craftsman' : 'storefront',
        eventType: 'craft_quotes',
        kind: 'craft:quote',
        title: `تحديد موعد معاينة (${preferredDate})`,
        body: `تم تحديد الموعد الساعة ${preferredSlot} للطلب: ${quote.problemTitle}.`,
        entityType: 'craft_quote',
        entityId: quote.id,
        storeId: quote.storeId,
        actorUserId: actor.id,
        targetUserIds: [recipientUserId],
      });
      appendAudit(actor.name, actor.role, `تحديد موعد معاينة ${preferredDate} ${preferredSlot}`, quote.id, 'info');
      saveDb();

      const receipt: LiveCompletedReceipt = {
        kind: 'craft_quote',
        id: quote.id,
        trackingCode: quote.id.toUpperCase(),
        status: quote.status,
        statusLabelAr: `مجدول ليوم ${preferredDate} (${preferredSlot})`,
        summaryAr: `تم تحديد موعد المعاينة بنجاح يوم ${preferredDate} الساعة ${preferredSlot} لدى ${quote.storeName}.`,
        createdAt: quote.updatedAt,
      };
      return {
        ok: true,
        quote,
        receipt,
        reply: receipt.summaryAr,
      };
    });
  }

  // 13. Accept Quoted Craft Inspection
  if (action === 'accept_craft_quote') {
    return withDbLock(() => {
      const targetQuoteId = typeof payload.quoteId === 'string' ? payload.quoteId.trim() : '';
      const quote =
        (targetQuoteId ? db.craftQuotes.find((q) => q.id === targetQuoteId) : undefined) ||
        db.craftQuotes.find((q) => q.customerId === actor.id && q.status === 'quoted') ||
        db.craftQuotes.find((q) => q.customerId === actor.id && q.status === 'pending_quote');

      if (!quote) {
        return {
          ok: false,
          statusCode: 404,
          error: 'لا توجد تسعيرة صيانة جاهزة للاعتماد حالياً.',
          reply: 'لا توجد تسعيرة فنية بانتظار موافقتك حالياً.',
        };
      }

      quote.status = 'accepted';
      quote.updatedAt = new Date().toISOString();
      dispatchNotification({
        section: 'craftsman',
        eventType: 'craft_quotes',
        kind: 'craft:quote',
        title: `وافق العميل على تسعيرة ${quote.problemTitle}`,
        body: `اعتمد ${actor.name} التسعيرة وبإمكانك البدء حسب الموعد.`,
        entityType: 'craft_quote',
        entityId: quote.id,
        storeId: quote.storeId,
        actorUserId: actor.id,
        targetUserIds: [quote.craftsmanUserId],
      });
      saveDb();

      const receipt: LiveCompletedReceipt = {
        kind: 'craft_quote',
        id: quote.id,
        trackingCode: quote.id.toUpperCase(),
        status: quote.status,
        statusLabelAr: mapLiveOrderStatusArabic(quote.status, 'craft_quote'),
        totalYer: quote.quotedAmount,
        summaryAr: `تمت الموافقة على عرض الصيانة لدى ${quote.storeName} بنجاح.`,
        createdAt: quote.updatedAt,
      };
      return { ok: true, quote, receipt, reply: receipt.summaryAr };
    });
  }

  // 14. Craftsman Send Price Quote
  if (action === 'send_craft_quote') {
    return withDbLock(() => {
      const myStores = db.stores.filter((s) => s.ownerId === actor.id).map((s) => s.id);
      const quote = db.craftQuotes.find(
        (q) =>
          (actor.role === 'admin' || q.craftsmanUserId === actor.id || myStores.includes(q.storeId)) &&
          q.status === 'pending_quote'
      );
      if (!quote) {
        return {
          ok: false,
          statusCode: 404,
          error: 'لا توجد طلبات معاينة بانتظار التسعير.',
          reply: 'لا توجد طلبات معاينة جديدة بانتظار التسعير حالياً.',
        };
      }
      const amount = Math.max(1000, Math.round(Number(payload.quotedAmount || 15000)));
      quote.quotedAmount = amount;
      quote.currencyCode = activeCurrency;
      quote.craftsmanNotes = sanitizePlainText(String(payload.notes || 'تسعيرة معاينة وإصلاح شاملة'), 300);
      quote.status = 'quoted';
      quote.updatedAt = new Date().toISOString();
      dispatchNotification({
        section: 'storefront',
        eventType: 'craft_quotes',
        kind: 'craft:quote',
        title: `وصلتك تسعيرة الصيانة (${quote.problemTitle})`,
        body: `عرض ${quote.storeName} تسعيرة ${formatCurrencyAmount(convertFromBaseYer(amount, activeCurrency, currCfg), activeCurrency)}.`,
        entityType: 'craft_quote',
        entityId: quote.id,
        storeId: quote.storeId,
        actorUserId: actor.id,
        targetUserIds: [quote.customerId],
      });
      saveDb();

      const receipt: LiveCompletedReceipt = {
        kind: 'craft_quote',
        id: quote.id,
        trackingCode: quote.id.toUpperCase(),
        status: quote.status,
        statusLabelAr: mapLiveOrderStatusArabic(quote.status, 'craft_quote'),
        totalYer: amount,
        summaryAr: `تم إرسال تسعيرة بقيمة ${formatCurrencyAmount(convertFromBaseYer(amount, activeCurrency, currCfg), activeCurrency)} للعميل ${quote.customerName}.`,
        createdAt: quote.updatedAt,
      };
      return { ok: true, quote, receipt, reply: receipt.summaryAr };
    });
  }

  // 15. Merchant Advance Pending Order
  if (action === 'advance_merchant_order') {
    return withDbLock(() => {
      const myStores = db.stores.filter((s) => s.ownerId === actor.id).map((s) => s.id);
      const order = db.orders.find(
        (o) =>
          (actor.role === 'admin' || myStores.includes(o.storeId)) &&
          (o.status === 'pending_review' || o.status === 'merchant_confirmed')
      );
      if (!order) {
        return {
          ok: false,
          statusCode: 404,
          error: 'لا توجد طلبات بانتظار التجهيز في متجرك حالياً.',
          reply: 'لا توجد طلبات جديدة بانتظار التجهيز في متجرك الآن.',
        };
      }
      order.status = 'awaiting_driver';
      order.updatedAt = new Date().toISOString();
      dispatchNotification({
        section: 'tracking',
        eventType: 'order_status',
        kind: 'order:status',
        title: `تم تجهيز طلبك ${order.trackingCode}`,
        body: `أكّد متجر ${order.storeName} طلبك وهو الآن جاهز لاستلام الكابتن.`,
        entityType: 'order',
        entityId: order.id,
        storeId: order.storeId,
        orderId: order.id,
        actorUserId: actor.id,
        targetUserIds: [order.customerId],
      });
      saveDb();

      const sanitized = sanitizeOrderForActor(order, actor);
      const receipt: LiveCompletedReceipt = {
        kind: 'order',
        id: sanitized.id,
        trackingCode: sanitized.trackingCode,
        status: sanitized.status,
        statusLabelAr: mapLiveOrderStatusArabic(sanitized.status, 'order'),
        summaryAr: `تم تجهيز وتمرير الطلب ${sanitized.trackingCode} إلى الكباتن بنجاح.`,
        createdAt: sanitized.updatedAt,
      };
      return { ok: true, order: sanitized, receipt, reply: receipt.summaryAr };
    });
  }

  // 16. Driver Accept Open Delivery/Transport Job
  if (action === 'accept_driver_job') {
    if (actor.role !== 'driver' && actor.role !== 'admin') {
      return {
        ok: false,
        statusCode: 403,
        error: 'هذا الإجراء مخصص لحسابات الكباتن فقط.',
        reply: 'هذا الإجراء مخصص لحسابات الكباتن وسائقي التوصيل.',
      };
    }
    return withDbLock(() => {
      const openTrans = db.directTransportRequests.find((t) => t.status === 'open');
      if (openTrans) {
        openTrans.status = 'driver_assigned';
        openTrans.driverId = actor.id;
        openTrans.driverName = actor.name;
        openTrans.driverPhone = actor.phone;
        openTrans.updatedAt = new Date().toISOString();
        dispatchNotification({
          section: 'transport',
          eventType: 'transport_activity',
          kind: 'transport:updated',
          title: `تم تعيين الكابتن ${actor.name} للرحلة ${openTrans.trackingCode}`,
          body: `الكابتن في طريقه لنقطة الاستلام.`,
          entityType: 'transport',
          entityId: openTrans.id,
          actorUserId: actor.id,
          targetUserIds: [openTrans.customerId],
        });
        saveDb();
        const receipt: LiveCompletedReceipt = {
          kind: 'transport',
          id: openTrans.id,
          trackingCode: openTrans.trackingCode,
          status: openTrans.status,
          statusLabelAr: mapLiveOrderStatusArabic(openTrans.status, 'transport'),
          totalYer: openTrans.customerBudget,
          summaryAr: `تم قبول رحلة النقل ${openTrans.trackingCode} (${openTrans.cargoTitle}) بنجاح.`,
          createdAt: openTrans.updatedAt,
        };
        return { ok: true, transportRequest: openTrans, receipt, reply: receipt.summaryAr };
      }

      const openOrder = db.orders.find((o) => o.status === 'awaiting_driver' && !o.driverId);
      if (openOrder) {
        openOrder.status = 'driver_assigned';
        openOrder.driverId = actor.id;
        openOrder.driverName = actor.name;
        openOrder.updatedAt = new Date().toISOString();
        saveDb();
        const sanitized = sanitizeOrderForActor(openOrder, actor);
        const receipt: LiveCompletedReceipt = {
          kind: 'order',
          id: sanitized.id,
          trackingCode: sanitized.trackingCode,
          status: sanitized.status,
          statusLabelAr: mapLiveOrderStatusArabic(sanitized.status, 'order'),
          summaryAr: `تم استلام مهمة توصيل الطلب ${sanitized.trackingCode} من ${sanitized.storeName}.`,
          createdAt: sanitized.updatedAt,
        };
        return { ok: true, order: sanitized, receipt, reply: receipt.summaryAr };
      }

      return {
        ok: false,
        statusCode: 404,
        error: 'لا توجد طلبات توصيل أو مشاوير متاحة حالياً.',
        reply: 'لا توجد طلبات توصيل متاحة للقبول الآن.',
      };
    });
  }

  // 17. Send Polite Payment Reminder + Shareable Link
  if (action === 'send_payment_reminder') {
    const trackingCode = typeof payload.trackingCode === 'string' ? payload.trackingCode.trim().toUpperCase() : '';
    const myStores = db.stores.filter((s) => s.ownerId === actor.id).map((s) => s.id);
    const targetOrder =
      (trackingCode ? db.orders.find((o) => o.trackingCode.toUpperCase() === trackingCode) : undefined) ||
      db.orders.find(
        (o) =>
          (actor.role === 'admin' || myStores.includes(o.storeId) || o.customerId === actor.id) &&
          o.status !== 'cancelled'
      );

    if (!targetOrder) {
      return {
        ok: false,
        statusCode: 404,
        error: 'لم أجد طلباً نشطاً لإرسال تذكير الدفع له.',
        reply: 'لم أجد طلباً نشطاً لإصدار تذكير الدفع الخاص به.',
      };
    }

    const amountYer = targetOrder.financials.totalCustomerPayable;
    const displayAmount = convertFromBaseYer(amountYer, activeCurrency, currCfg);
    const formattedAmt = formatCurrencyAmount(displayAmount, activeCurrency);
    const paymentLink = `/?track=${encodeURIComponent(targetOrder.trackingCode)}`;
    const messageTextAr = `أهلاً ${targetOrder.customerName}، نذكركم بلطف بتأكيد سداد الطلب رقم ${targetOrder.trackingCode} من ${targetOrder.storeName} بقيمة ${formattedAmt} عبر منصة كنز اليمن من خلال الرابط: ${paymentLink}`;

    dispatchNotification({
      section: 'tracking',
      eventType: 'order_status',
      kind: 'order:status',
      title: `تذكير لطيف بسداد الطلب ${targetOrder.trackingCode}`,
      body: `قيمة الطلب ${formattedAmt} — اضغط للمتابعة والسداد الآمن.`,
      entityType: 'order',
      entityId: targetOrder.id,
      storeId: targetOrder.storeId,
      orderId: targetOrder.id,
      actorUserId: actor.id,
      targetUserIds: [targetOrder.customerId],
    });
    appendAudit(actor.name, actor.role, `إرسال تذكير سداد للطلب ${targetOrder.trackingCode}`, targetOrder.customerName, 'info');
    saveDb();

    const reminderInfo: LivePaymentReminderInfo = {
      id: targetOrder.id,
      targetName: targetOrder.customerName,
      trackingCode: targetOrder.trackingCode,
      amountYer,
      currencyCode: activeCurrency,
      displayAmount,
      paymentLink,
      messageTextAr,
    };

    return {
      ok: true,
      reminderInfo,
      reply: `أرسلت إشعار تذكير دفع لطيف للطلب ${targetOrder.trackingCode} بقيمة ${formattedAmt} وجهزت رسالة ورابط السداد للمشاركة الفورية.`,
    };
  }

  // 18. Navigate Platform Section (RBAC-enforced + exact Admin tab targeting)
  if (action === 'navigate_platform_section') {
    const rawSec = String(payload.section || '').trim();
    const rawAdminTab = typeof payload.adminTab === 'string' ? payload.adminTab.trim() : '';
    const queryStr = String(payload.query || '');
    const matchedAdminTab =
      rawAdminTab
        ? LIVE_ADMIN_TAB_REGISTRY.find((t) => t.id === rawAdminTab) || extractAdminTabTarget(rawAdminTab)
        : extractAdminTabTarget(queryStr);

    const resolvedSec = (
      rawSec ||
      (matchedAdminTab && rawSec === 'admin' ? 'admin' : extractNavigationTarget(queryStr)) ||
      'storefront'
    ) as LiveNavigationTarget['section'];

    const labels: Record<string, string> = {
      storefront: 'قسم المتاجر والمنتجات',
      transport: 'قسم النقل المباشر والتوصيل',
      haraj: 'سوق الحراج',
      real_estate: 'قسم العقارات',
      healthcare: 'دليل المستشفيات والعيادات',
      jobs: 'بوابة الوظائف الشاغرة',
      tracking: 'شاشة تتبع الطلبات',
      craftsman: 'بوابة المهن والصيانة',
      merchant: 'بوابة التاجر',
      business: 'نظام كنز أعمال والمحاسبة',
      medical: 'البوابة الطبية',
      driver: 'بوابة الكابتن والتوصيل',
      admin: 'لوحة التحكم الإدارية',
    };

    const safeSection = (labels[resolvedSec] ? resolvedSec : 'storefront') as LiveNavigationTarget['section'];
    const hasBusinessAccess =
      actor.role === 'merchant' ||
      actor.role === 'admin' ||
      hasPermission(actor, 'business_erp') ||
      db.storeMembers.some((m) => m.userId === actor.id && m.active);

    if (!canUserAccessSection(actor, safeSection, hasBusinessAccess)) {
      return {
        ok: false,
        statusCode: 403,
        error: `ليس لديك صلاحية فتح ${labels[safeSection] || safeSection} بحسابك الحالي (${actor.role}).`,
        reply: `عذراً، لا يمتلك حسابك الحالي صلاحية الوصول إلى ${labels[safeSection] || safeSection}. يمكنني مساعدتك في الأقسام المتاحة لك فقط.`,
      };
    }

    const adminTabId = safeSection === 'admin' ? matchedAdminTab?.id : undefined;
    const targetLabel =
      safeSection === 'admin' && matchedAdminTab
        ? `لوحة التحكم ← ${matchedAdminTab.labelAr}`
        : labels[safeSection] || 'المتاجر والمنتجات';

    const navigationTarget: LiveNavigationTarget = {
      section: safeSection,
      adminTab: adminTabId,
      storeId: typeof payload.storeId === 'string' ? payload.storeId : undefined,
      labelAr: targetLabel,
    };
    return {
      ok: true,
      navigationTarget,
      reply: `تم فتح ${navigationTarget.labelAr} مباشرة.`,
    };
  }

  // 19. Search Healthcare Facilities
  if (action === 'search_healthcare_facilities') {
    const query = sanitizePlainText(String(payload.query || ''), 160);
    const norm = normalizeArabicMatchText(query);
    const tokens = norm.split(/\s+/).filter((t) => t.length >= 2);
    const snapshot = await getCachedCommunitySnapshot(deps);

    const scored = snapshot.facilities
      .map((f) => {
        const hay = normalizeArabicMatchText(
          `${f.name} ${f.facilityType} ${f.governorate} ${f.district} ${(f.specialties || []).join(' ')} ${(f.services || []).join(' ')}`
        );
        let score = 0;
        for (const t of tokens) {
          if (hay.includes(t)) score += 3;
        }
        if (/طوارئ|24/.test(norm) && f.emergency24h) score += 4;
        if (f.verified) score += 1;
        return { f, score };
      })
      .sort((a, b) => b.score - a.score);
    const top = (scored.some((x) => x.score >= 3) ? scored.filter((x) => x.score >= 3) : scored).slice(0, 6);

    const browseItems: LiveBrowseItem[] = top.map(({ f }) => ({
      kind: 'healthcare',
      id: f.id,
      title: f.name,
      subtitle: `${f.governorate} - ${f.district}${f.emergency24h ? ' · طوارئ 24 ساعة' : ''}`,
      priceYer: f.consultationFeeYer || undefined,
      image: f.image,
      governorate: f.governorate,
      rating: f.rating,
      badge: f.emergency24h ? 'طوارئ 24س' : f.facilityType === 'pharmacy' ? 'صيدلية' : 'منشأة صحية',
      actionType: 'open_healthcare',
    }));

    return {
      ok: true,
      browseItems,
      reply:
        browseItems.length > 0
          ? `وجدت لك ${browseItems.length} منشأة صحية متاحة الآن، أبرزها: ${browseItems.slice(0, 3).map((x) => x.title).join('، ')}. اضغط «افتح» للوصول للحجز المباشر والخريطة.`
          : 'لا توجد منشآت صحية مطابقة حالياً، يمكنك فتح قسم الرعاية الصحية لاستعراض جميع العيادات والمستشفيات.',
    };
  }

  // 20. Search Open Jobs (YemenHR style)
  if (action === 'search_jobs') {
    const query = sanitizePlainText(String(payload.query || ''), 160);
    const norm = normalizeArabicMatchText(query);
    const tokens = norm.split(/\s+/).filter((t) => t.length >= 2);
    const snapshot = await getCachedCommunitySnapshot(deps);

    const nowMs = Date.now();
    const activeJobs = snapshot.jobs.filter((j) => {
      if (j.status !== 'open') return false;
      if (j.expiresAt && Date.parse(j.expiresAt) < nowMs) return false;
      return true;
    });

    const scored = activeJobs
      .map((j) => {
        const hay = normalizeArabicMatchText(
          `${j.title} ${j.companyName} ${j.category} ${j.governorate} ${j.district || ''} ${j.workType}`
        );
        let score = 0;
        for (const t of tokens) {
          if (hay.includes(t)) score += 3;
        }
        if (j.featured) score += 2;
        return { j, score };
      })
      .sort((a, b) => b.score - a.score);
    const top = (scored.some((x) => x.score >= 3) ? scored.filter((x) => x.score >= 3) : scored).slice(0, 6);

    const browseItems: LiveBrowseItem[] = top.map(({ j }) => ({
      kind: 'job',
      id: j.id,
      title: j.title,
      subtitle: `${j.companyName} · ${j.governorate}${j.deadline ? ` · حتى ${j.deadline}` : ''}`,
      priceYer: j.salaryMaxYer || j.salaryMinYer || undefined,
      governorate: j.governorate,
      badge: j.featured ? 'مميزة' : j.workType === 'remote' ? 'عن بُعد' : 'شاغرة',
      actionType: 'open_job',
    }));

    return {
      ok: true,
      browseItems,
      reply:
        browseItems.length > 0
          ? `إليك ${browseItems.length} وظيفة شاغرة مفتوحة حالياً: ${browseItems.slice(0, 3).map((x) => `${x.title} (${x.subtitle.split(' · ')[0]})`).join('، ')}. التقديم مجاني بالكامل.`
          : 'لا توجد وظائف شاغرة مطابقة لبحثك حالياً، يمكنك فتح بوابة الوظائف لتصفح أحدث الإعلانات.',
    };
  }

  // 21. Find Nearby Places (stores + healthcare + craftsmen with saved pins)
  if (action === 'find_nearby_places') {
    const query = sanitizePlainText(String(payload.query || ''), 120);
    const norm = normalizeArabicMatchText(query);
    const snapshot = await getCachedCommunitySnapshot(deps);

    const items: LiveBrowseItem[] = [];
    const wantHealth = /مستشف|عياد|صيدلي|طبي|صحي/i.test(norm);
    const wantCraft = /فني|مهني|صيان|كهرب|سباك/i.test(norm);

    if (wantHealth || !wantCraft) {
      for (const f of snapshot.facilities.slice(0, 3)) {
        items.push({
          kind: 'healthcare',
          id: f.id,
          title: f.name,
          subtitle: `${f.governorate} - ${f.district}${typeof f.lat === 'number' ? ' · مثبت على الخريطة' : ''}`,
          priceYer: f.consultationFeeYer || undefined,
          governorate: f.governorate,
          badge: f.emergency24h ? 'طوارئ 24س' : 'صحي',
          actionType: 'open_healthcare',
        });
      }
    }
    for (const s of db.stores.filter((st) => st.isOpen !== false).slice(0, wantCraft ? 6 : 3)) {
      if (wantCraft && s.vendorType !== 'craftsman') continue;
      items.push({
        kind: s.vendorType === 'craftsman' ? 'craftsman' : 'store',
        id: s.id,
        title: s.name,
        subtitle: `${s.governorate} - ${s.district}${typeof s.lat === 'number' ? ' · مثبت على الخريطة' : ''}`,
        storeId: s.id,
        governorate: s.governorate,
        rating: s.rating,
        badge: s.vendorType === 'craftsman' ? 'مهني' : 'متجر',
        actionType: s.vendorType === 'craftsman' ? 'book_craft' : 'open_store',
      });
    }

    return {
      ok: true,
      browseItems: items.slice(0, 6),
      reply:
        items.length > 0
          ? `جمعت لك ${Math.min(6, items.length)} موقعاً متاحاً من المتاجر والمنشآت الطبية والمهنيين في ${actor.governorate || 'محافظتك'}. يمكنك اختيار أي منها أو فتح خريطة «استكشاف القريبين».`
          : 'يمكنك فتح خريطة «استكشاف القريبين» في الشاشة الرئيسية لرؤية جميع المتاجر والمستشفيات والمهنيين حولك.',
    };
  }

  // 22. Ask Sovereign Knowledge Engine (Q&A, policies, currency, math, general help)
  if (action === 'ask_sovereign_knowledge') {
    const question = sanitizePlainText(String(payload.question || payload.command || ''), 360);
    if (!question) {
      return {
        ok: false,
        statusCode: 400,
        error: 'يرجى كتابة أو قول سؤالك أولاً.',
        reply: 'تفضل بطرح سؤالك وسأجيبك فوراً من ذاكرة كنز اليمن السيادية.',
      };
    }
    const { persona, dialect } = resolveActiveAiPersona(
      db.config?.aiAssistantSettings,
      typeof payload.personaId === 'string' ? payload.personaId : undefined
    );
    const snapshot = deps.getCommunitySnapshot
      ? await getCachedCommunitySnapshot(deps)
      : undefined;
    const sovRes = runSovereignLocalAssistant({
      db,
      actor,
      interfaceDomain: 'storefront',
      mode: 'customer_chat',
      prompt: question,
      dialect,
      personaName: persona.name,
      matchAllDomains: true,
      communitySnapshot: snapshot,
    });
    return {
      ok: true,
      reply: sovRes.reply,
    };
  }

  // 23. Admin Live Overview (RBAC: Admin / Staff only)
  if (action === 'get_admin_live_overview') {
    const isAdminOrStaff =
      actor.role === 'admin' ||
      actor.role === 'staff' ||
      hasPermission(actor, 'admin_dashboard');
    if (!isAdminOrStaff) {
      return {
        ok: false,
        statusCode: 403,
        error: 'ملخص لوحة التحكم الإدارية مخصص لمدير النظام والموظفين المخولين فقط.',
        reply: 'عذراً، ملخص لوحة التحكم الإدارية متاح فقط لحسابات الإدارة والموظفين المخولين. أستطيع عرض ملخص طلباتك الخاصة بدلاً من ذلك.',
      };
    }
    const pendingUsers = db.users.filter((u) => u.accountStatus === 'pending_approval').length;
    const pendingTransfers = db.transactions.filter((t) => t.status === 'pending').length;
    const openDisputes = db.orders.filter(
      (o) => o.disputeStatus === 'open' || o.escrowStage === 'disputed'
    ).length;
    const activeOrders = db.orders.filter(
      (o) => !['delivered', 'cancelled', 'settled', 'refunded'].includes(o.status)
    ).length;
    const pendingHarajReports = (db.harajReports || []).filter((r) => r.status === 'open').length;
    const gapsCount = listSovereignKnowledgeGaps().length;
    const devNotesSummary = getDevNotesSummary();
    const communitySnapshot = await getCachedCommunitySnapshot(deps);

    const items: LiveBrowseItem[] = [
      {
        kind: 'admin_stat',
        id: 'stat-accounts',
        title: `موافقات الحسابات (${pendingUsers})`,
        subtitle: pendingUsers > 0 ? 'تجار أو سائقون أو منشآت بانتظار الاعتماد' : 'لا توجد حسابات معلقة',
        badge: pendingUsers > 0 ? 'إجراء مطلوب' : 'مكتمل',
        section: 'admin',
        adminTab: 'accounts',
        actionType: 'open_admin_tab',
      },
      {
        kind: 'admin_stat',
        id: 'stat-finance',
        title: `الحوالات المعلقة (${pendingTransfers})`,
        subtitle: pendingTransfers > 0 ? 'تحويلات مالية بانتظار التحقق' : 'لا توجد حوالات معلقة',
        badge: pendingTransfers > 0 ? 'مالية' : 'مكتمل',
        section: 'admin',
        adminTab: 'finance',
        actionType: 'open_admin_tab',
      },
      {
        kind: 'admin_stat',
        id: 'stat-disputes',
        title: `النزاعات المفتوحة (${openDisputes})`,
        subtitle: openDisputes > 0 ? 'طلبات تحتاج قرار تحكيم' : 'لا توجد نزاعات مفتوحة',
        badge: openDisputes > 0 ? 'عاجل' : 'نظيف',
        section: 'admin',
        adminTab: 'disputes',
        actionType: 'open_admin_tab',
      },
      {
        kind: 'admin_stat',
        id: 'stat-dev-notes',
        title: `ملاحظات التطوير (${devNotesSummary.open + devNotesSummary.inProgress})`,
        subtitle: `حرجة/عالية: ${devNotesSummary.highOrCriticalOpen} · مكتملة: ${devNotesSummary.done}`,
        badge: devNotesSummary.highOrCriticalOpen > 0 ? 'أولوية' : 'تطوير',
        section: 'admin',
        adminTab: 'dev_notes',
        actionType: 'open_admin_tab',
      },
      {
        kind: 'admin_stat',
        id: 'stat-ai-gaps',
        title: `فجوات النموذج السيادي (${gapsCount})`,
        subtitle: 'أسئلة منخفضة الثقة أو بلاغات كنز لايف',
        badge: gapsCount > 0 ? 'تدريب' : 'ممتاز',
        section: 'admin',
        adminTab: 'ai_libraries',
        actionType: 'open_admin_tab',
      },
      {
        kind: 'admin_stat',
        id: 'stat-community',
        title: `الصحة (${communitySnapshot.facilities.length}) والوظائف (${communitySnapshot.jobs.length})`,
        subtitle: `طلبات نشطة: ${activeOrders} · بلاغات حراج: ${pendingHarajReports}`,
        badge: 'مراقبة',
        section: 'admin',
        adminTab: 'community_hub',
        actionType: 'open_admin_tab',
      },
    ];

    return {
      ok: true,
      browseItems: items,
      reply: `ملخص لوحة التحكم الآن: ${pendingUsers} حسابات معلقة، ${pendingTransfers} حوالات بانتظار المراجعة، ${openDisputes} نزاعات مفتوحة، ${activeOrders} طلبات نشطة، ${gapsCount} فجوات معرفة، و${devNotesSummary.open + devNotesSummary.inProgress} ملاحظات تطوير قيد المتابعة. اضغط على أي بطاقة للانتقال لتبويبها مباشرة.`,
    };
  }

  // 24. Record Development Note (available to any authenticated user, auto-linked to current screen/tab)
  if (action === 'record_dev_note') {
    const created = createDevNote({
      input: {
        title: typeof payload.title === 'string' ? payload.title : undefined,
        content: typeof payload.content === 'string' ? payload.content : '',
        category: typeof payload.category === 'string' ? payload.category : undefined,
        priority: typeof payload.priority === 'string' ? payload.priority : undefined,
        section: typeof payload.section === 'string' ? payload.section : undefined,
        adminTab: typeof payload.adminTab === 'string' ? payload.adminTab : undefined,
        source: 'live_voice',
      },
      authorId: actor.id,
      authorName: actor.name,
      authorRole: actor.role,
    });
    if (!created.ok) {
      return {
        ok: false,
        statusCode: 400,
        error: created.error,
        reply: created.error,
      };
    }
    const isAdminOrStaff =
      actor.role === 'admin' || actor.role === 'staff' || hasPermission(actor, 'admin_dashboard');
    const noteCard: LiveBrowseItem = {
      kind: 'dev_note',
      id: created.note.id,
      title: created.note.title,
      subtitle: `${DEV_NOTE_CATEGORY_LABELS[created.note.category]} · ${DEV_NOTE_PRIORITY_LABELS[created.note.priority]}${created.note.adminTab ? ` · تبويب ${created.note.adminTab}` : ''}`,
      badge: DEV_NOTE_STATUS_LABELS[created.note.status],
      section: isAdminOrStaff ? 'admin' : undefined,
      adminTab: isAdminOrStaff ? 'dev_notes' : undefined,
      actionType: 'open_dev_note',
    };
    return {
      ok: true,
      browseItems: [noteCard],
      reply: `تم تسجيل ملاحظة التطوير بنجاح بعنوان «${created.note.title}» (${DEV_NOTE_CATEGORY_LABELS[created.note.category]} · أولوية ${DEV_NOTE_PRIORITY_LABELS[created.note.priority]}).${isAdminOrStaff ? ' يمكنك فتح تبويب ملاحظات التطوير في لوحة التحكم لمتابعتها.' : ' ستصل مباشرة إلى سجل التطوير لدى مدير النظام.'}`,
    };
  }

  // 25. List Development Notes (Admin/Staff see all; others see their own)
  if (action === 'list_dev_notes') {
    const isAdminOrStaff =
      actor.role === 'admin' || actor.role === 'staff' || hasPermission(actor, 'admin_dashboard');
    const statusFilter =
      typeof payload.status === 'string' &&
      ['open', 'in_progress', 'done', 'archived'].includes(payload.status)
        ? (payload.status as DevNoteStatus)
        : undefined;
    const notes = listDevNotes({
      authorId: isAdminOrStaff ? undefined : actor.id,
      status: statusFilter,
    }).slice(0, 6);
    const summary = getDevNotesSummary(isAdminOrStaff ? undefined : actor.id);

    const items: LiveBrowseItem[] = notes.map((n) => ({
      kind: 'dev_note',
      id: n.id,
      title: n.title,
      subtitle: `${DEV_NOTE_CATEGORY_LABELS[n.category]} · ${DEV_NOTE_PRIORITY_LABELS[n.priority]} · ${n.authorName}`,
      badge: DEV_NOTE_STATUS_LABELS[n.status],
      section: isAdminOrStaff ? 'admin' : undefined,
      adminTab: isAdminOrStaff ? 'dev_notes' : undefined,
      actionType: 'open_dev_note',
    }));

    return {
      ok: true,
      browseItems: items,
      reply:
        notes.length > 0
          ? `لديك ${summary.open} ملاحظات مفتوحة و${summary.inProgress} قيد التنفيذ و${summary.done} مكتملة (منها ${summary.highOrCriticalOpen} عالية/حرجة).`
          : 'لا توجد ملاحظات تطوير مسجلة حالياً. قل مثلاً: «سجل ملاحظة تطوير لتحسين سرعة صفحة المنتجات».',
    };
  }

  // 26. Update Development Note Status (Admin/Staff only)
  if (action === 'update_dev_note_status') {
    const isAdminOrStaff =
      actor.role === 'admin' || actor.role === 'staff' || hasPermission(actor, 'admin_dashboard');
    if (!isAdminOrStaff) {
      return {
        ok: false,
        statusCode: 403,
        error: 'تحديث حالة ملاحظات التطوير مخصص لمدير النظام فقط.',
        reply: 'عذراً، تحديث حالة ملاحظات التطوير مخصص لمدير النظام والموظفين المخولين فقط.',
      };
    }
    const noteId = sanitizePlainText(String(payload.noteId || ''), 80);
    const nextStatus = String(payload.status || 'done');
    const updated = updateDevNote(noteId, { status: nextStatus });
    if (!updated.ok) {
      return {
        ok: false,
        statusCode: updated.status,
        error: updated.error,
        reply: updated.error,
      };
    }
    return {
      ok: true,
      reply: `تم تحديث حالة ملاحظة «${updated.note.title}» إلى: ${DEV_NOTE_STATUS_LABELS[updated.note.status]}.`,
    };
  }

  // 27. Interact directly with Live UI screens (search inputs, click buttons/tabs, fill fields, scroll, list visible controls)
  if (action === 'interact_with_live_ui') {
    const rawOp = String(payload.operation || '').trim() as LiveUiOperation;
    const allowedOps: LiveUiOperation[] = [
      'search',
      'click_button',
      'fill_field',
      'scroll',
      'list_controls',
      'navigate_and_act',
    ];
    const operation: LiveUiOperation = allowedOps.includes(rawOp) ? rawOp : 'list_controls';

    const rawSec = typeof payload.section === 'string' ? payload.section.trim() : '';
    const rawAdminTab = typeof payload.adminTab === 'string' ? payload.adminTab.trim() : '';
    let navigationTarget: LiveNavigationTarget | undefined;
    let resolvedSection: LiveNavigationTarget['section'] | undefined;
    let resolvedAdminTab: string | undefined;

    if (rawSec) {
      const hasBusinessAccess =
        actor.role === 'merchant' ||
        actor.role === 'admin' ||
        hasPermission(actor, 'business_erp') ||
        db.storeMembers.some((m) => m.userId === actor.id && m.active);
      const validSec = rawSec as LiveNavigationTarget['section'];
      if (!canUserAccessSection(actor, validSec, hasBusinessAccess)) {
        return {
          ok: false,
          statusCode: 403,
          error: `ليس لديك صلاحية تنفيذ أوامر داخل قسم ${rawSec} بحسابك الحالي (${actor.role}).`,
          reply: `عذراً، لا يملك حسابك صلاحية فتح قسم ${rawSec} أو التحكم به.`,
        };
      }
      resolvedSection = validSec;
      if (validSec === 'admin' && rawAdminTab) {
        const matchedTab =
          LIVE_ADMIN_TAB_REGISTRY.find((t) => t.id === rawAdminTab) ||
          extractAdminTabTarget(rawAdminTab);
        resolvedAdminTab = matchedTab?.id;
      }
      navigationTarget = {
        section: validSec,
        adminTab: resolvedAdminTab,
        labelAr:
          validSec === 'admin' && resolvedAdminTab
            ? `لوحة التحكم ← ${LIVE_ADMIN_TAB_REGISTRY.find((t) => t.id === resolvedAdminTab)?.labelAr || resolvedAdminTab}`
            : validSec,
      };
    }

    const searchQuery =
      typeof payload.searchQuery === 'string'
        ? sanitizePlainText(payload.searchQuery, 120)
        : undefined;
    const targetLabel =
      typeof payload.targetLabel === 'string'
        ? sanitizePlainText(payload.targetLabel, 100)
        : undefined;
    const fieldLabel =
      typeof payload.fieldLabel === 'string'
        ? sanitizePlainText(payload.fieldLabel, 80)
        : undefined;
    const value =
      typeof payload.value === 'string'
        ? sanitizePlainText(payload.value, 160)
        : undefined;
    const scrollDirRaw = typeof payload.scrollDirection === 'string' ? payload.scrollDirection : 'down';
    const scrollDirection = (
      ['down', 'up', 'top', 'bottom'].includes(scrollDirRaw) ? scrollDirRaw : 'down'
    ) as 'down' | 'up' | 'top' | 'bottom';

    const uiAction: LiveUiActionDirective = {
      operation,
      section: resolvedSection,
      adminTab: resolvedAdminTab,
      searchQuery,
      targetLabel,
      fieldLabel,
      value,
      scrollDirection,
      autoDock: true,
    };

    const actionReply =
      operation === 'search'
        ? searchQuery
          ? `جاري البحث مباشرة في الشاشة الحية عن «${searchQuery}»...`
          : 'جاري مسح مربع البحث في الشاشة الحية...'
        : operation === 'click_button'
          ? `جاري تحديد وضغط «${targetLabel || 'الزر'}» في الواجهة الحية...`
          : operation === 'fill_field'
            ? `جاري كتابة «${value || ''}» في حقل «${fieldLabel || ''}»...`
            : operation === 'scroll'
              ? 'جاري تمرير الشاشة الحية...'
              : 'جاري قراءة الأزرار وعناصر التحكم الظاهرة في الشاشة الحالية...';

    return {
      ok: true,
      navigationTarget,
      uiAction,
      reply: actionReply,
    };
  }

  return {
    ok: false,
    statusCode: 400,
    error: `إجراء غير معروف: ${action}`,
    reply: 'عذراً، لم أتعرف على هذا الإجراء.',
  };
}

export function registerLiveAiRoutes(deps: LiveAiBridgeDeps) {
  const { app, db, requireActiveActor, checkRateLimit } = deps;

  app.get('/api/ai/live/status', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const activeOrdersCount = db.orders.filter(
      (o) => o.customerId === actor.id && o.status !== 'delivered' && o.status !== 'cancelled'
    ).length;
    const activeQuotesCount = db.craftQuotes.filter(
      (q) =>
        q.customerId === actor.id &&
        q.status !== 'completed' &&
        q.status !== 'declined' &&
        q.status !== 'cancelled'
    ).length;
    const activeTransportCount = db.directTransportRequests.filter(
      (t) => t.customerId === actor.id && t.status !== 'delivered' && t.status !== 'cancelled'
    ).length;

    res.json({
      configured: hasGeminiLiveKey(),
      model: LIVE_GEMINI_MODEL,
      wsPath: '/ws/ai-live',
      activeOrdersCount,
      activeQuotesCount,
      activeTransportCount,
      walletBalanceYer: actor.walletBalance,
    });
  });

  app.post('/api/ai/live/action', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res, 'ai-live-action', 45, 60_000, actor.id)) return;

    const body = (req.body || {}) as { action?: string; [key: string]: unknown };
    const action = typeof body.action === 'string' ? body.action.trim() : 'interpret_and_prepare';
    const result = await executeLiveAction(deps, actor, action, body);
    if (!result.ok) {
      res.status(result.statusCode || 400).json({
        error: result.error || result.reply,
        reply: result.reply,
      });
      return;
    }
    res.json(result);
  });

  app.post('/api/ai/live/transcribe', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res, 'ai-live-transcribe', 20, 60_000, actor.id)) return;

    const body = (req.body || {}) as { audioBase64?: unknown; mimeType?: unknown };
    const checked = sanitizeBase64AudioClip(body.audioBase64, body.mimeType);
    if (!checked.valid) {
      res.status(400).json({ error: checked.error });
      return;
    }
    if (!hasGeminiLiveKey()) {
      res.status(503).json({
        error: 'خدمة تفريغ الصوت غير مفعلة حالياً لعدم توفر مفتاح الذكاء الاصطناعي.',
      });
      return;
    }

    try {
      const interaction = await audioAi.interactions.create(
        {
          model: 'gemini-3.5-transcribe',
          input: [
            {
              type: 'audio',
              data: checked.data,
              mime_type: checked.mimeType,
            },
            {
              type: 'text',
              text: 'فرّغ الكلام العربي المنطوق بدقة وبشكل مختصر ومباشر بدون شرح.',
            },
          ],
          generation_config: {
            thinking_level: 'minimal',
          },
          store: false,
        } as Parameters<typeof audioAi.interactions.create>[0],
        { timeout: 10_000 }
      );
      const interactionObj = interaction as {
        output_text?: string;
        outputs?: Array<{ text?: string }>;
      };
      const rawTranscriptText =
        interactionObj.output_text ||
        interactionObj.outputs?.map((o) => o?.text || '').join(' ') ||
        '';
      const transcript = sanitizePlainText(rawTranscriptText, 600);
      if (!transcript) {
        res.status(422).json({ error: 'لم أتمكن من التقاط كلمات واضحة في التسجيل الصوتي.' });
        return;
      }
      res.json({ ok: true, transcript });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const isQuota = /429|resource_exhausted|quota|limit/i.test(msg);
      res.status(isQuota ? 429 : 502).json({
        error: isQuota
          ? 'تم الوصول للحد اليومي لتفريغ الصوت، يمكنك الكتابة مباشرة أو إعادة المحاولة لاحقاً.'
          : 'تعذر تحويل المقطع الصوتي إلى نص حالياً.',
      });
    }
  });
}

function buildLiveSystemInstruction(
  deps: LiveAiBridgeDeps,
  user: PlatformUser,
  requestedPersonaId?: string,
  preRepairedSettings?: ReturnType<typeof repairAndUpgradeAiAssistantSettings>['settings']
): string {
  const repairedSettings =
    preRepairedSettings ||
    repairAndUpgradeAiAssistantSettings(deps.db.config.aiAssistantSettings).settings;
  const { persona, dialect } = resolveActiveAiPersona(repairedSettings, requestedPersonaId);
  const dialectInfo = YEMENI_DIALECT_LABELS[dialect];
  const sampleCatalog = deps.db.products
    .slice(0, 8)
    .map((p) => `${p.id}:${p.title}(${p.price})`)
    .join('، ');

  const adminGuidance =
    user.role === 'admin' || user.role === 'staff' || hasPermission(user, 'admin_dashboard')
      ? `الإدارة: استدعِ get_admin_live_overview للملخص، و navigate_platform_section لفتح section="admin" مع adminTab المناسب، و record_dev_note/list_dev_notes/update_dev_note_status لملاحظات التطوير.`
      : `الصلاحيات (${user.role}): التزم بصلاحيات الدور فقط ولا تفتح تبويبات الإدارة بدون صلاحية. يمكنك تسجيل ملاحظة عبر record_dev_note.`;

  return [
    `أنت (${persona.name}) — ${persona.roleTitle} في كنز لايف (منصة كنز اليمن). دور المستخدم: ${user.role}. اللهجة: ${dialectInfo.labelAr}.`,
    `اللغة الإلزامية: تحدث باللغة العربية فقط (${dialectInfo.labelAr}) ولا تتحدث بالإنجليزية أبداً مهما كان نوع المدخلات الصوتية.`,
    `السرعة والأسلوب: أجب فوراً بوضوح واختصار شديد (جملة أو جملتان) ونفّذ الأدوات مباشرة دون إطالة أو مقدمات مكررة.`,
    `الأدوات: get_daily_briefing للمستجدات، browse_marketplace/search_marketplace للعروض، search_healthcare_facilities/search_jobs للصحة والوظائف، ask_sovereign_knowledge للسياسات والصرف والحسابات، prepare_* ثم confirm_* للشراء والحجز والنقل، schedule_appointment/accept_craft_quote/send_craft_quote/advance_merchant_order/accept_driver_job/send_payment_reminder للإجراءات السريعة، check_live_status/navigate_platform_section/interact_with_live_ui للتنقل والتفاعل الحي في الواجهة.`,
    adminGuidance,
    `عيّنة سريعة: ${sampleCatalog}.`,
  ].join('\n');
}

export function createLiveAiUpgradeHandler(deps: LiveAiBridgeDeps) {
  const { db, sessionManager } = deps;
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', async (clientWs: WebSocket, req: http.IncomingMessage, user: PlatformUser) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const requestedPersonaId = reqUrl.searchParams.get('personaId')?.trim() || undefined;
    const repairedSettings = repairAndUpgradeAiAssistantSettings(
      db.config.aiAssistantSettings
    ).settings;
    const { persona, dialect, voiceName } = resolveActiveAiPersona(repairedSettings, requestedPersonaId);
    const sendToClient = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === 1) {
        try {
          clientWs.send(JSON.stringify(payload));
        } catch {
          // Ignore closed socket
        }
      }
    };

    sendToClient({
      type: 'session_info',
      liveConfigured: hasGeminiLiveKey(),
      model: LIVE_GEMINI_MODEL,
      personaId: persona.id,
      personaName: persona.name,
      dialectLabel: YEMENI_DIALECT_LABELS[dialect].labelAr,
      userName: user.name,
    });

    const activeLiveClient = getLiveAiClient();
    if (!activeLiveClient) {
      sendToClient({
        type: 'fallback_mode',
        reason: 'missing_key',
        message:
          'تم تفعيل الوضع المجاني المستمر عبر المساعد السيادي ومحرك النطق المدمج — جميع المهام متاحة بدون انقطاع.',
      });
      return;
    }

    let geminiSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;
    let openedReady = false;
    let fallbackNotified = false;
    let lastContextKey = '';

    const emitFallback = (reason: string, message: string) => {
      if (fallbackNotified || isClosing) return;
      fallbackNotified = true;
      sendToClient({
        type: 'fallback_mode',
        reason,
        message,
      });
    };

    try {
      const selectedVoice = voiceName || persona.voiceName || 'Puck';
      geminiSession = await activeLiveClient.live.connect({
        model: LIVE_GEMINI_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: selectedVoice },
            },
          },
          systemInstruction: buildLiveSystemInstruction(
            deps,
            user,
            requestedPersonaId,
            repairedSettings
          ),
          tools: [{ functionDeclarations: LIVE_TOOL_DECLARATIONS }],
        },
        callbacks: {
          onopen: () => {
            openedReady = true;
            sendToClient({ type: 'live_ready', model: LIVE_GEMINI_MODEL });
          },
          onmessage: async (message) => {
            if (isClosing) return;
            const sc = message.serverContent;
            if (sc?.interrupted) {
              sendToClient({ type: 'interrupted' });
            }
            if (sc?.inputTranscription?.text) {
              sendToClient({
                type: 'input_transcript',
                text: sc.inputTranscription.text,
              });
            }
            if (sc?.outputTranscription?.text) {
              sendToClient({
                type: 'output_transcript',
                text: sc.outputTranscription.text,
              });
            }
            if (sc?.modelTurn?.parts) {
              for (const part of sc.modelTurn.parts) {
                if (part.inlineData?.data) {
                  sendToClient({
                    type: 'audio',
                    data: part.inlineData.data,
                    mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                  });
                }
              }
            }
            if (sc?.turnComplete) {
              sendToClient({ type: 'turn_complete' });
            }
            if (message.toolCall?.functionCalls && geminiSession) {
              const responses = await Promise.all(
                message.toolCall.functionCalls.map(async (call) => {
                  const actionName = call.name || '';
                  const args = (call.args || {}) as Record<string, unknown>;
                  const result = await executeLiveAction(deps, user, actionName, args);
                  if (result.draft) {
                    sendToClient({ type: 'live_draft', draft: result.draft, reply: result.reply });
                  }
                  if (result.browseItems) {
                    sendToClient({ type: 'live_browse', browseItems: result.browseItems, reply: result.reply });
                  }
                  if (result.briefingItems) {
                    sendToClient({ type: 'live_briefing', briefingItems: result.briefingItems, reply: result.reply });
                  }
                  if (result.reminderInfo) {
                    sendToClient({ type: 'live_reminder', reminderInfo: result.reminderInfo, reply: result.reply });
                  }
                  if (result.uiAction) {
                    sendToClient({
                      type: 'live_ui_action',
                      uiAction: result.uiAction,
                      navigationTarget: result.navigationTarget,
                      reply: result.reply,
                    });
                  } else if (result.navigationTarget) {
                    sendToClient({ type: 'live_navigate', navigationTarget: result.navigationTarget, reply: result.reply });
                  }
                  if (result.receipt) {
                    sendToClient({
                      type: 'live_completed',
                      receipt: result.receipt,
                      order: result.order,
                      quote: result.quote,
                      transportRequest: result.transportRequest,
                      walletBalance: result.walletBalance,
                      reply: result.reply,
                    });
                  }
                  return {
                    id: call.id,
                    name: call.name,
                    response: {
                      ok: result.ok,
                      reply: result.reply,
                      error: result.error,
                      draft: result.draft,
                      receipt: result.receipt,
                      matches: result.matches,
                      browseItems: result.browseItems,
                      briefingItems: result.briefingItems,
                      reminderInfo: result.reminderInfo,
                      navigationTarget: result.navigationTarget,
                      uiAction: result.uiAction,
                    },
                  };
                })
              );
              try {
                geminiSession.sendToolResponse({ functionResponses: responses });
              } catch {
                // Ignore if Gemini session closed mid-call
              }
            }
          },
          onerror: (err) => {
            const rawMsg = err?.message || '';
            console.warn('[kanz-live-ws] gemini session error:', rawMsg || 'unknown');
            const isQuota = /429|resource_exhausted|quota|limit/i.test(rawMsg);
            emitFallback(
              isQuota ? 'quota_limit' : 'connection_lost',
              'تم التحويل تلقائياً إلى الوضع المجاني المستمر بدون توقف — جميع الأوامر والمهام تعمل مباشرة.'
            );
          },
          onclose: (event) => {
            const closeCode = typeof event?.code === 'number' ? event.code : 1000;
            const closeReason = typeof event?.reason === 'string' ? event.reason : '';
            if (!isClosing && (!openedReady || closeCode !== 1000)) {
              console.warn('[kanz-live-ws] gemini session closed abnormally:', closeCode, closeReason);
              const isQuota = /429|resource_exhausted|quota|limit/i.test(closeReason);
              emitFallback(
                isQuota ? 'quota_limit' : 'connection_closed',
                'تم التحويل تلقائياً إلى الوضع المجاني المستمر — جميع المهام متاحة بدون انقطاع.'
              );
            }
            sendToClient({ type: 'live_closed', code: closeCode });
          },
        },
      });

      if (geminiSession && !isClosing) {
        const firstName = user.name.split(' ')[0] || 'عزيزي';
        try {
          geminiSession.sendRealtimeInput({
            text: `رحّب بـ ${firstName} باختصار شديد الآن واسأله: بماذا أساعدك اليوم؟`,
          });
        } catch {
          // Ignore if session closed immediately
        }
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      console.warn('[kanz-live-ws] failed to connect live session:', rawMsg || 'unknown');
      const isQuota = /429|resource_exhausted|quota|limit/i.test(rawMsg);
      emitFallback(
        isQuota ? 'quota_limit' : 'connection_lost',
        'تم التحويل تلقائياً إلى الوضع المجاني المستمر — تحدث أو اكتب طلبك وسأنفذه فوراً بدون توقف.'
      );
    }

    clientWs.on('message', (raw) => {
      if (!geminiSession || isClosing) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          data?: string;
          text?: string;
          personaId?: string;
          activeSection?: string;
          activeAdminTab?: string;
        };
        if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
          geminiSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          geminiSession.sendRealtimeInput({
            text: msg.text.trim(),
          });
        } else if (msg.type === 'narrate' && typeof msg.text === 'string' && msg.text.trim()) {
          const safeSummary = sanitizePlainText(msg.text.trim(), 280);
          geminiSession.sendRealtimeInput({
            text: `أبلغ المستخدم بصوتك باختصار ودود دون استدعاء أدوات: ${safeSummary}`,
          });
        } else if (msg.type === 'switch_persona' && typeof msg.personaId === 'string') {
          const next = resolveActiveAiPersona(repairedSettings, msg.personaId);
          const nextDialect = YEMENI_DIALECT_LABELS[next.dialect]?.labelAr || next.dialect;
          try {
            geminiSession.sendContextUpdate({
              systemInstruction: buildLiveSystemInstruction(
                deps,
                user,
                next.persona.id,
                repairedSettings
              ),
            });
          } catch {
            // Fallback silently if session closed
          }
          sendToClient({
            type: 'persona_switched',
            personaId: next.persona.id,
            personaName: next.persona.name,
            dialectLabel: nextDialect,
          });
        } else if (msg.type === 'context_update' && typeof msg.activeSection === 'string') {
          const safeSec = sanitizePlainText(msg.activeSection, 40);
          const safeAdminTab =
            typeof msg.activeAdminTab === 'string' ? sanitizePlainText(msg.activeAdminTab, 40) : '';
          const nextKey = `${safeSec}:${safeAdminTab}`;
          if (nextKey === lastContextKey) return;
          const isInitialContext = !lastContextKey;
          lastContextKey = nextKey;
          // Skip redundant turn-polluting injection right after initial session connect;
          // use non-intrusive systemInstruction context update only when section switches later.
          if (!isInitialContext) {
            try {
              const baseInstr = buildLiveSystemInstruction(
                deps,
                user,
                requestedPersonaId,
                repairedSettings
              );
              geminiSession.sendContextUpdate({
                systemInstruction: `${baseInstr}\nالشاشة الحالية: (${safeSec})${safeAdminTab ? `/${safeAdminTab}` : ''}.`,
              });
            } catch {
              // Ignore if session closed
            }
          }
        } else if (msg.type === 'stop') {
          isClosing = true;
          try {
            geminiSession.close();
          } catch {}
        }
      } catch {
        // Ignore malformed frame or closed session
      }
    });

    const cleanup = () => {
      isClosing = true;
      try {
        geminiSession?.close();
      } catch {
        // Ignore close error
      }
      geminiSession = null;
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);
  });

  return (req: http.IncomingMessage, socket: Duplex, head: Buffer) => {
    try {
      const cookies = parseCookies(req.headers.cookie);
      const token = cookies[SESSION_COOKIE_NAME];
      if (!token) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      const session = sessionManager.verifyToken(token);
      if (!session) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      const user = db.users.find((u) => u.id === session.userId);
      if (
        !user ||
        user.accountStatus !== 'active' ||
        (user.tokenVersion ?? 1) !== session.tokenVersion
      ) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req, user);
      });
    } catch {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
    }
  };
}
