import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  GoogleGenAI,
  Type,
  type Content,
  type FunctionDeclaration,
  type Part,
} from '@google/genai';
import type express from 'express';
import {
  YEMENI_DIALECT_LABELS,
  buildCatalogSummaryForAi,
  buildTtsStyleDirective,
  parseAiAssistantJson,
  repairAndUpgradeAiAssistantSettings,
  resolveActiveAiPersona,
  sanitizeAiConversationHistory,
  sanitizeAiPromptText,
  splitArabicTextForTts,
  validateAiImageAttachment,
  type AiAssistantMode,
} from '../src/utils/kanzAiHelpers';
import { YEMEN_GOVERNORATES } from '../src/data/yemenLocations';
import {
  PRODUCT_AI_IMAGE_MODEL,
  PRODUCT_AI_VIDEO_MODEL,
  buildProductAdImagePrompt,
  buildProductAdVideoPrompt,
  extensionFromMimeType,
  isValidGeneratedMediaFilename,
  mapAiMediaError,
  mimeTypeFromFilename,
  resolveImageModelForQuality,
  validateProductAiMediaInput,
  type ProductAiReferenceImage,
  type ValidatedProductAiMediaInput,
} from '../src/utils/productAiMedia';
import type {
  GeminiPrebuiltVoiceName,
  PlatformUser,
  YemeniDialectRegion,
} from '../src/types/platform';
import {
  computePlatformLedgerSummary,
  estimateDeliveryEtaMinutes,
} from '../src/utils/accountingEngine';
import { hasStorePermission } from '../src/utils/businessEngine';
import { getVisibleOrdersForUser, hasPermission } from '../src/utils/permissions';
import type { PlatformDatabase } from './app';
import { sanitizePlainText } from './security';
import {
  createDevNote,
  deleteDevNote,
  getDevNotesSummary,
  listDevNotes,
  updateDevNote,
} from './devNotesStore';
import type {
  DevNoteCategory,
  DevNotePriority,
  DevNoteStatus,
} from '../src/lib/devNotesCore';
import {
  INTERFACE_AI_LIBRARIES,
  mapScreenToAiInterfaceDomain,
  sanitizePrivateAiConfigUpdate,
  toPublicPrivateAiConfig,
  type AiInterfaceDomain,
  type PrivateAiConfigUpdateInput,
} from '../src/lib/ai/privateModelCore';
import {
  invokePrivateAiChat,
  invokePrivateAiMediaImage,
  probePrivateAiModelConnection,
  resolveEffectivePrivateAiState,
  resolveRoutingDecisionForDomain,
} from './privateAiEngine';
import {
  mergeTrainedRulesBatch,
  sanitizeSovereignTrainingInput,
  validateImportedTrainingEntries,
  type SovereignTrainingInput,
} from '../src/lib/ai/sovereignNlpCore';
import { mergeSovereignTrainingPack } from '../src/lib/ai/sovereignTrainingPacks';
import type { HealthcareFacility, JobListing } from '../src/utils/communityHubEngine';
import {
  dismissSovereignKnowledgeGap,
  evaluateSovereignModelAccuracy,
  findTopSovereignKnowledgeContext,
  generateSovereignAdPoster,
  generateSovereignAdVideo,
  getSovereignModelSummary,
  listSovereignKnowledgeGaps,
  recordSovereignKnowledgeGap,
  runSovereignLocalAssistant,
  SOVEREIGN_MODEL_ID,
} from './sovereignAiEngine';
import {
  formatReplyForVoiceSpeech,
  runLahgtnaVoiceCalibrationAudit,
} from '../src/lib/ai/lahgtnaOmniVoiceCore';
import {
  DEFAULT_CURRENCY_CONFIG,
  sanitizeCurrencyConfig,
} from '../src/utils/currencyEngine';

const INITIAL_AUDIO_AI_KEY = process.env.GEMINI_API_KEY?.trim() || '';
// Module-scope v1beta client for Gemini 3.8 TTS & audio transcription
export const audioAi = new GoogleGenAI({
  apiKey: INITIAL_AUDIO_AI_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

let cachedAudioAiOverride: { key: string; client: GoogleGenAI } | null = null;
function getAudioAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) return null;
  if (apiKey === INITIAL_AUDIO_AI_KEY) return audioAi;
  if (!cachedAudioAiOverride || cachedAudioAiOverride.key !== apiKey) {
    cachedAudioAiOverride = {
      key: apiKey,
      client: new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    };
  }
  return cachedAudioAiOverride.client;
}

export interface ProductAiMediaGenerator {
  generateProductImage(params: {
    input: ValidatedProductAiMediaInput;
    prompt: string;
    referenceImage?: ProductAiReferenceImage;
  }): Promise<{ bytes: Buffer; mimeType: string; model: string }>;

  startProductVideoJob(params: {
    input: ValidatedProductAiMediaInput;
    prompt: string;
    referenceImage?: ProductAiReferenceImage;
  }): Promise<
    | { status: 'processing'; interactionId: string; model: string }
    | {
        status: 'completed';
        interactionId: string;
        bytes: Buffer;
        mimeType: string;
        model: string;
      }
  >;

  pollProductVideoJob(params: {
    interactionId: string;
  }): Promise<
    | { status: 'processing'; upstreamStatus?: string }
    | { status: 'completed'; bytes: Buffer; mimeType: string; model: string }
    | { status: 'failed'; error: string }
  >;
}

interface RegisterAiRoutesDeps {
  app: express.Express;
  db: PlatformDatabase;
  withDbLock?: <T>(fn: () => T | Promise<T>) => Promise<T>;
  saveDb?: () => void;
  requireActiveActor: (
    req: express.Request,
    res: express.Response
  ) => PlatformUser | null;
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
  mediaDir?: string;
  mediaGenerator?: ProductAiMediaGenerator;
  getCommunitySnapshot?: () => Promise<{
    facilities: HealthcareFacility[];
    jobs: JobListing[];
  }>;
}

const VALID_MODES = new Set<AiAssistantMode>([
  'semantic_search',
  'customer_chat',
  'merchant_assist',
  'companion_chat',
  'voice_chat',
  'image_lookup',
]);

const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

function resolveGeminiModel(): string {
  const raw = process.env.GEMINI_MODEL?.trim();
  if (!raw) return DEFAULT_GEMINI_MODEL;
  const lower = raw.toLowerCase();
  if (
    lower.includes('gemini-1.5') ||
    lower.includes('gemini-2.0') ||
    lower.includes('gemini-pro')
  ) {
    return DEFAULT_GEMINI_MODEL;
  }
  return raw;
}

function buildRoleAwareOperationalContext(
  db: PlatformDatabase,
  actor: PlatformUser,
  activeScreen?: string
): Record<string, unknown> {
  const todayPrefix = new Date().toISOString().slice(0, 10);

  if (actor.role === 'driver') {
    const wallet = db.driverWallets?.find((w) => w.driverId === actor.id);
    const creditLimit = wallet?.creditLimit ?? 50000;
    const cashCustody = wallet?.currentCashCustody ?? 0;
    const activeOrders = db.orders
      .filter(
        (o) =>
          o.driverId === actor.id &&
          o.status !== 'delivered' &&
          o.status !== 'cancelled'
      )
      .slice(0, 8)
      .map((o) => ({
        id: o.id,
        trackingCode: o.trackingCode,
        status: o.status,
        paymentMethod: o.paymentMethod,
        totalPayable: o.financials.totalCustomerPayable,
        driverNetEarnings: o.financials.driverNetEarnings,
        dropoff: `${o.dropoffGovernorate} - ${o.dropoffDistrict}`,
        etaMinutes: estimateDeliveryEtaMinutes({ order: o }),
      }));

    return {
      roleContext: 'driver',
      activeScreen: activeScreen || 'driver',
      driverWallet: {
        creditLimit,
        currentCashCustody: cashCustody,
        remainingCredit: Math.max(0, creditLimit - cashCustody),
        availableEarnings: wallet?.availableEarnings ?? actor.walletBalance,
        status: wallet?.status || 'ACTIVE',
        tier: wallet?.tier || 'BRONZE',
        totalOrdersDelivered: wallet?.totalOrdersDelivered || 0,
      },
      activeAssignedOrders: activeOrders,
      pickupDeliveryOtpGuide:
        'الاستلام من التاجر يتطلب Pickup PIN، والتسليم النقدي للعميل يتطلب Delivery PIN أو سداد QR الرقمي.',
    };
  }

  if (actor.role === 'merchant' || actor.role === 'craftsman') {
    const myStores = db.stores.filter((s) => s.ownerId === actor.id);
    const myStoreIds = new Set(myStores.map((s) => s.id));
    const myProducts = db.products.filter((p) => myStoreIds.has(p.storeId));
    const lowStockItems = myProducts
      .filter(
        (p) =>
          p.trackInventory !== false &&
          !p.isService &&
          (p.stockQty ?? 0) <= (p.minStock ?? 5)
      )
      .slice(0, 10)
      .map((p) => ({
        id: p.id,
        title: p.title,
        stockQty: p.stockQty ?? 0,
        minStock: p.minStock ?? 5,
      }));
    const myOrders = db.orders.filter((o) => myStoreIds.has(o.storeId));
    const todayOrders = myOrders.filter(
      (o) => o.createdAt.startsWith(todayPrefix) && o.status !== 'cancelled'
    );
    const todaySalesTotal = todayOrders.reduce(
      (sum, o) => sum + Math.round(o.financials.orderSubtotal),
      0
    );

    return {
      roleContext: actor.role,
      activeScreen: activeScreen || actor.role,
      stores: myStores.map((s) => ({
        id: s.id,
        name: s.name,
        verified: s.verified,
      })),
      walletBalance: actor.walletBalance,
      todayOrdersCount: todayOrders.length,
      todaySalesTotalYer: todaySalesTotal,
      lowStockItems,
      pendingOrdersCount: myOrders.filter(
        (o) =>
          o.status === 'pending_review' || o.status === 'merchant_confirmed'
      ).length,
    };
  }

  if (actor.role === 'admin' || actor.role === 'staff') {
    const ledger = computePlatformLedgerSummary({
      orders: db.orders,
      transactions: db.transactions,
      users: db.users,
    });
    const pendingAccounts = db.users.filter(
      (u) => u.accountStatus === 'pending_approval'
    ).length;
    const disputedOrders = db.orders
      .filter((o) => o.disputeStatus === 'open')
      .map((o) => ({
        id: o.id,
        trackingCode: o.trackingCode,
        reason: o.disputeReason,
      }));
    const highRiskCodUsers = (db.customerTrustScores || [])
      .filter((t) => t.isCodBlocked || t.rejectedCodCount >= 2)
      .map((t) => ({
        customerId: t.customerId,
        phone: t.phone,
        rejectedCodCount: t.rejectedCodCount,
      }));

    return {
      roleContext: actor.role,
      activeScreen: activeScreen || 'admin',
      ledgerSummary: ledger,
      pendingMerchantOrDriverApprovals: pendingAccounts,
      openDisputesCount: disputedOrders.length,
      openDisputes: disputedOrders.slice(0, 5),
      highRiskCodAccountsCount: highRiskCodUsers.length,
      highRiskCodUsers: highRiskCodUsers.slice(0, 5),
    };
  }

  const trustScore = db.customerTrustScores?.find(
    (t) => t.customerId === actor.id
  );
  const myRecentOrders = db.orders
    .filter((o) => o.customerId === actor.id)
    .slice(0, 6)
    .map((o) => ({
      id: o.id,
      trackingCode: o.trackingCode,
      storeName: o.storeName,
      status: o.status,
      escrowStage: o.escrowStage,
      deliveryPin: o.status === 'in_transit' ? o.deliveryPin : undefined,
      totalPayable: o.financials.totalCustomerPayable,
      etaMinutes: estimateDeliveryEtaMinutes({ order: o }),
      openBoxDisputeAllowedUntil: o.openBoxDisputeAllowedUntil,
    }));

  return {
    roleContext: 'customer',
    activeScreen: activeScreen || 'storefront',
    walletBalance: actor.walletBalance,
    trustScore: trustScore || {
      completedOrdersCount: 0,
      rejectedCodCount: 0,
      isCodBlocked: false,
    },
    recentOrders: myRecentOrders,
    openBoxPolicy:
      'يحق للعميل فحص الشحنة عند الاستلام (Open-Box) وفتح بلاغ عيب أو إرجاع خلال 24 ساعة من التسليم لتجميد تسوية التاجر.',
  };
}

const COMPANION_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'search_kanz_marketplace',
    description:
      'Search live Kanz Al-Yemen marketplace stores, products, craftsmen services, real estate ads, and haraj listings by Arabic query, governorate, maxBudget, or kind.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Search keywords in Arabic or English',
        },
        governorate: {
          type: Type.STRING,
          description: 'Optional Yemeni governorate filter (e.g., صنعاء, عدن, تعز)',
        },
        maxBudget: {
          type: Type.NUMBER,
          description: 'Optional maximum budget in YER',
        },
        kind: {
          type: Type.STRING,
          description:
            'Optional category filter: all, product, store, real_estate, or haraj',
        },
      },
    },
  },
  {
    name: 'inspect_my_orders_and_escrow',
    description:
      'Inspect live authorized orders, escrow hold status, delivery ETA, and Open-Box 24h protection window for the signed-in user.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        orderIdOrCode: {
          type: Type.STRING,
          description: 'Optional specific order ID or tracking code like KNZ-101',
        },
      },
    },
  },
  {
    name: 'check_wallet_and_credit_health',
    description:
      'Check live role-scoped wallet balance, driver COD credit limit and tier, merchant low stock and today sales, or admin platform ledger and open disputes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        focus: {
          type: Type.STRING,
          description: 'Focus area: wallet, stock, disputes, or escrow_rules',
        },
      },
    },
  },
];

function executeToolCall(
  name: string,
  args: Record<string, unknown>,
  db: PlatformDatabase,
  actor: PlatformUser,
  activeScreen?: string
): Record<string, unknown> {
  if (name === 'search_kanz_marketplace') {
    const queryRaw = sanitizeAiPromptText(args.query, 120).toLowerCase();
    const tokens = queryRaw.split(/\s+/).filter((t) => t.length >= 2);
    const govFilter = sanitizeAiPromptText(args.governorate, 60).toLowerCase();
    const maxBudget =
      typeof args.maxBudget === 'number' && Number.isFinite(args.maxBudget) && args.maxBudget > 0
        ? Math.round(args.maxBudget)
        : undefined;
    const kind =
      typeof args.kind === 'string' ? args.kind.trim().toLowerCase() : 'all';

    const matchesText = (haystack: string): boolean => {
      if (tokens.length === 0) return true;
      const lower = haystack.toLowerCase();
      return tokens.some((t) => lower.includes(t));
    };

    const results: {
      kind: 'product' | 'store' | 'real_estate' | 'haraj';
      id: string;
      title: string;
      subtitle: string;
      price?: number;
      governorate?: string;
    }[] = [];

    if (kind === 'all' || kind === 'product') {
      for (const p of db.products) {
        if (!p.inStock) continue;
        if (maxBudget !== undefined && p.price > maxBudget) continue;
        const st = db.stores.find((s) => s.id === p.storeId);
        if (
          govFilter &&
          st &&
          !st.governorate.toLowerCase().includes(govFilter) &&
          !st.district.toLowerCase().includes(govFilter)
        ) {
          continue;
        }
        const hay = `${p.title} ${p.category} ${p.description || ''} ${st?.name || ''} ${st?.governorate || ''}`;
        if (matchesText(hay)) {
          results.push({
            kind: 'product',
            id: p.id,
            title: p.title,
            subtitle: `${st?.name || 'متجر'} · ${st?.governorate || 'اليمن'}`,
            price: p.price,
            governorate: st?.governorate,
          });
        }
        if (results.length >= 12) break;
      }
    }

    if ((kind === 'all' || kind === 'store') && results.length < 12) {
      for (const s of db.stores) {
        if (
          govFilter &&
          !s.governorate.toLowerCase().includes(govFilter) &&
          !s.district.toLowerCase().includes(govFilter)
        ) {
          continue;
        }
        const hay = `${s.name} ${s.category} ${s.subCategory || ''} ${s.governorate} ${s.district}`;
        if (matchesText(hay)) {
          results.push({
            kind: 'store',
            id: s.id,
            title: s.name,
            subtitle: `${s.category} · ${s.governorate} - ${s.district}`,
            governorate: s.governorate,
          });
        }
        if (results.length >= 12) break;
      }
    }

    if ((kind === 'all' || kind === 'real_estate') && results.length < 12) {
      for (const ad of db.realEstateAds || []) {
        if (ad.status !== 'active') continue;
        if (maxBudget !== undefined && ad.price > maxBudget) continue;
        if (
          govFilter &&
          !ad.governorate.toLowerCase().includes(govFilter) &&
          !ad.district.toLowerCase().includes(govFilter)
        ) {
          continue;
        }
        const hay = `${ad.title} ${ad.category} ${ad.listingType} ${ad.description || ''} ${ad.governorate} ${ad.district}`;
        if (matchesText(hay)) {
          results.push({
            kind: 'real_estate',
            id: ad.id,
            title: ad.title,
            subtitle: `${ad.listingType} · ${ad.governorate} - ${ad.district}`,
            price: ad.price,
            governorate: ad.governorate,
          });
        }
        if (results.length >= 12) break;
      }
    }

    if ((kind === 'all' || kind === 'haraj') && results.length < 12) {
      for (const h of db.harajListings || []) {
        if (h.status !== 'active') continue;
        if (maxBudget !== undefined && h.price > maxBudget) continue;
        if (
          govFilter &&
          !h.governorate.toLowerCase().includes(govFilter) &&
          !h.district.toLowerCase().includes(govFilter)
        ) {
          continue;
        }
        const hay = `${h.title} ${h.category} ${h.condition} ${h.description || ''} ${h.governorate} ${h.district}`;
        if (matchesText(hay)) {
          results.push({
            kind: 'haraj',
            id: h.id,
            title: h.title,
            subtitle: `حراج (${h.condition}) · ${h.governorate}`,
            price: h.price,
            governorate: h.governorate,
          });
        }
        if (results.length >= 12) break;
      }
    }

    return {
      totalFound: results.length,
      results,
    };
  }

  if (name === 'inspect_my_orders_and_escrow') {
    const filterCode = sanitizeAiPromptText(args.orderIdOrCode, 64).toLowerCase();
    const visible = getVisibleOrdersForUser(actor, db.orders, db.stores);
    const filtered = filterCode
      ? visible.filter(
          (o) =>
            o.id.toLowerCase().includes(filterCode) ||
            o.trackingCode.toLowerCase().includes(filterCode)
        )
      : visible;

    const ordersSummary = filtered.slice(0, 8).map((o) => ({
      id: o.id,
      trackingCode: o.trackingCode,
      storeName: o.storeName,
      status: o.status,
      escrowStage: o.escrowStage,
      paymentMethod: o.paymentMethod,
      totalPayable: o.financials.totalCustomerPayable,
      etaMinutes: estimateDeliveryEtaMinutes({ order: o }),
      disputeStatus: o.disputeStatus || 'none',
      openBoxDisputeAllowedUntil: o.openBoxDisputeAllowedUntil,
      deliveryPin:
        actor.id === o.customerId && o.status === 'in_transit'
          ? o.deliveryPin
          : undefined,
    }));

    return {
      ordersCount: filtered.length,
      orders: ordersSummary,
    };
  }

  return buildRoleAwareOperationalContext(db, actor, activeScreen);
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'تم الوصول للحد المؤقت لطلبات الذكاء الاصطناعي حالياً. يرجى الانتظار قليلاً ثم المحاولة مجدداً.',
    };
  }
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('permission_denied')
  ) {
    return {
      status: 502,
      message:
        'مفتاح Gemini AI على الخادم غير صالح أو يفتقر للصلاحية. يرجى مراجعة إعداد GEMINI_API_KEY في الإعدادات السرية.',
    };
  }
  return {
    status: 502,
    message: `تعذر إكمال طلب الذكاء الاصطناعي حالياً: ${sanitizePlainText(raw, 180) || 'خطأ في الاتصال بالنموذج'}`,
  };
}

async function resolveInteractionVideoBytes(
  interaction: {
    output_video?: { data?: string; uri?: string; mime_type?: string };
    steps?: Array<{
      type?: string;
      content?: Array<{
        type?: string;
        data?: string;
        uri?: string;
        mime_type?: string;
      }>;
    }>;
  },
  apiKey: string
): Promise<{ bytes: Buffer; mimeType: string } | null> {
  let videoPart = interaction.output_video;
  if (!videoPart && Array.isArray(interaction.steps)) {
    for (const step of interaction.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        const found = step.content.find((c) => c?.type === 'video');
        if (found) {
          videoPart = found;
          break;
        }
      }
    }
  }
  if (!videoPart) return null;

  const mimeType = videoPart.mime_type || 'video/mp4';
  if (typeof videoPart.data === 'string' && videoPart.data.length > 0) {
    const bytes = Buffer.from(videoPart.data, 'base64');
    if (bytes.length > 256) {
      return { bytes, mimeType };
    }
  }

  if (typeof videoPart.uri === 'string' && videoPart.uri.startsWith('https://')) {
    const parsedUrl = new URL(videoPart.uri);
    const allowedHost =
      parsedUrl.hostname === 'generativelanguage.googleapis.com' ||
      parsedUrl.hostname.endsWith('.googleapis.com');
    if (!allowedHost) {
      throw new Error('UNSAFE_VIDEO_URI_HOST');
    }
    const dlRes = await fetch(videoPart.uri, {
      method: 'GET',
      headers: {
        'x-goog-api-key': apiKey,
        'User-Agent': 'aistudio-build',
      },
      signal: AbortSignal.timeout(60_000),
    });
    if (!dlRes.ok) {
      throw new Error(`VIDEO_DOWNLOAD_HTTP_${dlRes.status}`);
    }
    const arrBuf = await dlRes.arrayBuffer();
    const bytes = Buffer.from(arrBuf);
    if (bytes.length > 256) {
      return { bytes, mimeType: dlRes.headers.get('content-type') || mimeType };
    }
  }

  return null;
}

function isFreeTierZeroLimitError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  return (
    lower.includes('limit: 0') ||
    lower.includes('free_tier') ||
    lower.includes('free tier') ||
    lower.includes('billing details')
  );
}

function isTransientRateOrServerError(err: unknown): boolean {
  if (isFreeTierZeroLimitError(err)) return false;
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  return (
    lower.includes('429') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('503') ||
    lower.includes('overloaded') ||
    lower.includes('unavailable')
  );
}

async function withTransientRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (!isTransientRateOrServerError(err)) {
      throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, 1200));
    return await fn();
  }
}

function createDefaultGeminiProductMediaGenerator(): ProductAiMediaGenerator {
  const getClient = () => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error('MISSING_API_KEY');
    }
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    const interactionsAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        apiVersion: 'v1beta',
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    return { ai, interactionsAi, apiKey };
  };

  return {
    async generateProductImage({ input, prompt, referenceImage }) {
      const { ai } = getClient();
      const parts: Part[] = [];
      if (referenceImage) {
        parts.push({
          inlineData: {
            data: referenceImage.data,
            mimeType: referenceImage.mimeType,
          },
        });
      }
      parts.push({ text: prompt });

      const selectedModel = resolveImageModelForQuality(input.imageQuality);

      const invokeImageModel = async (modelToUse: string) => {
        const imageConfig: { aspectRatio: string; imageSize?: string } = {
          aspectRatio: input.aspectRatio || '1:1',
        };
        if (modelToUse !== PRODUCT_AI_IMAGE_MODEL && input.imageQuality === 'hd_2k') {
          imageConfig.imageSize = '2K';
        }
        const response = await withTransientRetry(() =>
          ai.models.generateContent({
            model: modelToUse,
            contents: { parts },
            config: {
              abortSignal: AbortSignal.timeout(90_000),
              imageConfig,
            },
          })
        );
        const responseParts = response.candidates?.[0]?.content?.parts ?? [];
        for (const part of responseParts) {
          if ((part as { thought?: boolean }).thought) continue;
          if (part.inlineData?.data) {
            const mimeType = part.inlineData.mimeType || 'image/png';
            const bytes = Buffer.from(part.inlineData.data, 'base64');
            if (bytes.length >= 128) {
              return {
                bytes,
                mimeType,
                model: modelToUse,
              };
            }
          }
        }
        throw new Error('لم يُرجع نموذج الذكاء الاصطناعي بيانات صورة صالحة.');
      };

      try {
        return await invokeImageModel(selectedModel);
      } catch (primaryErr) {
        if (
          selectedModel !== PRODUCT_AI_IMAGE_MODEL &&
          !isFreeTierZeroLimitError(primaryErr)
        ) {
          return await invokeImageModel(PRODUCT_AI_IMAGE_MODEL);
        }
        throw primaryErr;
      }
    },

    async startProductVideoJob({ input, prompt, referenceImage }) {
      const { interactionsAi, apiKey } = getClient();
      const inputPayload = referenceImage
        ? [
            {
              type: 'image' as const,
              mime_type: referenceImage.mimeType,
              data: referenceImage.data,
            },
            {
              type: 'text' as const,
              text: prompt,
            },
          ]
        : prompt;

      const interaction = await withTransientRetry(() =>
        interactionsAi.interactions.create(
          {
            model: PRODUCT_AI_VIDEO_MODEL,
            input: inputPayload,
            background: true,
            store: true,
            stream: false,
            response_format: {
              type: 'video',
              aspect_ratio: input.videoAspectRatio || '9:16',
              duration: input.videoDuration || '5s',
              resolution: input.videoResolution || '720p',
            },
          },
          { timeout: 60_000 }
        )
      );

      if (interaction.status === 'failed' || interaction.status === 'cancelled') {
        throw new Error(`فشل بدء توليد الفيديو (${interaction.status}).`);
      }

      const immediateVideo = await resolveInteractionVideoBytes(interaction, apiKey);
      if (immediateVideo) {
        return {
          status: 'completed',
          interactionId: interaction.id,
          bytes: immediateVideo.bytes,
          mimeType: immediateVideo.mimeType,
          model: PRODUCT_AI_VIDEO_MODEL,
        };
      }

      if (!interaction.id) {
        throw new Error('لم يُرجع نموذج الفيديو معرف متابعة للعملية غير المتزامنة.');
      }

      return {
        status: 'processing',
        interactionId: interaction.id,
        model: PRODUCT_AI_VIDEO_MODEL,
      };
    },

    async pollProductVideoJob({ interactionId }) {
      const { interactionsAi, apiKey } = getClient();
      const interaction = await interactionsAi.interactions.get(
        interactionId,
        {},
        { timeout: 45_000 }
      );

      if (interaction.status === 'failed' || interaction.status === 'cancelled') {
        return {
          status: 'failed',
          error: 'فشل توليد الفيديو الإعلاني في نموذج الذكاء الاصطناعي. يرجى المحاولة مرة أخرى.',
        };
      }

      const resolvedVideo = await resolveInteractionVideoBytes(interaction, apiKey);
      if (resolvedVideo) {
        return {
          status: 'completed',
          bytes: resolvedVideo.bytes,
          mimeType: resolvedVideo.mimeType,
          model: PRODUCT_AI_VIDEO_MODEL,
        };
      }

      if (interaction.status === 'completed') {
        return {
          status: 'failed',
          error: 'اكتملت عملية توليد الفيديو لكن النموذج لم يُرجع ملف فيديو صالحاً.',
        };
      }

      return {
        status: 'processing',
        upstreamStatus: interaction.status,
      };
    },
  };
}

export function registerAiRoutes({
  app,
  db,
  withDbLock,
  saveDb,
  requireActiveActor,
  checkRateLimit,
  appendAudit,
  mediaDir,
  mediaGenerator,
  getCommunitySnapshot,
}: RegisterAiRoutesDeps): void {
  const runLocked = async <T>(fn: () => T | Promise<T>): Promise<T> => {
    if (withDbLock) {
      return await withDbLock(fn);
    }
    return await fn();
  };
  const resolvedMediaDir = path.resolve(
    mediaDir || path.resolve(process.cwd(), 'data', 'generated-media')
  );
  const activeMediaGenerator =
    mediaGenerator || createDefaultGeminiProductMediaGenerator();

  interface TrackedVideoJob {
    jobId: string;
    ownerId: string;
    interactionId: string;
    status: 'processing' | 'completed' | 'failed';
    model: string;
    title: string;
    videoUrl?: string;
    mimeType?: string;
    sizeBytes?: number;
    error?: string;
    createdAt: number;
    updatedAt: number;
  }

  const videoJobs = new Map<string, TrackedVideoJob>();

  function persistGeneratedMediaFile(
    bytes: Buffer,
    mimeType: string,
    prefix: 'img' | 'vid'
  ): { filename: string; url: string; sizeBytes: number; mimeType: string } {
    if (!fs.existsSync(resolvedMediaDir)) {
      fs.mkdirSync(resolvedMediaDir, { recursive: true });
    }
    const ext = extensionFromMimeType(mimeType);
    const filename = `${prefix}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const targetPath = path.resolve(resolvedMediaDir, filename);
    if (!targetPath.startsWith(resolvedMediaDir + path.sep)) {
      throw new Error('مسار حفظ الوسائط غير صالح.');
    }
    const tmpPath = `${targetPath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, bytes);
    fs.renameSync(tmpPath, targetPath);
    return {
      filename,
      url: `/api/media/generated/${filename}`,
      sizeBytes: bytes.length,
      mimeType: mimeTypeFromFilename(filename),
    };
  }

  function resolveStoredReferenceImage(
    validated: ValidatedProductAiMediaInput
  ): ProductAiReferenceImage | undefined {
    if (validated.referenceImage) {
      return validated.referenceImage;
    }
    if (!validated.localGeneratedFilename) return undefined;
    const candidatePath = path.resolve(
      resolvedMediaDir,
      validated.localGeneratedFilename
    );
    if (
      !candidatePath.startsWith(resolvedMediaDir + path.sep) ||
      !fs.existsSync(candidatePath)
    ) {
      return undefined;
    }
    const buf = fs.readFileSync(candidatePath);
    if (buf.length === 0 || buf.length > 3 * 1024 * 1024) {
      return undefined;
    }
    const mime = mimeTypeFromFilename(validated.localGeneratedFilename);
    if (mime !== 'image/jpeg' && mime !== 'image/png' && mime !== 'image/webp') {
      return undefined;
    }
    return {
      mimeType: mime,
      data: buf.toString('base64'),
      byteLength: buf.length,
    };
  }

  function requireMerchantOrAdminMediaActor(
    req: express.Request,
    res: express.Response
  ): PlatformUser | null {
    const actor = requireActiveActor(req, res);
    if (!actor) return null;
    const hasStoreInventoryAccess = (db.storeMembers || []).some(
      (m) =>
        m.userId === actor.id &&
        m.active &&
        (m.storeRole === 'owner' ||
          m.storeRole === 'manager' ||
          hasStorePermission(m, 'manage_inventory'))
    );
    const allowed =
      actor.role === 'merchant' ||
      actor.role === 'craftsman' ||
      actor.role === 'admin' ||
      actor.role === 'staff' ||
      hasStoreInventoryAccess ||
      hasPermission(actor, 'merchant_portal') ||
      hasPermission(actor, 'craftsman_portal') ||
      hasPermission(actor, 'admin_dashboard');
    if (!allowed) {
      res.status(403).json({
        error:
          'توليد المواد الإعلانية بالذكاء الاصطناعي مخصص لحسابات التجار وموظفي المخزون وأصحاب المهن والإدارة.',
      });
      return null;
    }
    return actor;
  }
  app.get('/api/ai/status', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const { settings, persona, voiceName, dialect } = resolveActiveAiPersona(
      db.config?.aiAssistantSettings
    );
    const privateState = resolveEffectivePrivateAiState({
      config: db.config,
      dbSecret: db.privateAiSecret,
    });
    const aiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    const voiceCalibration = runLahgtnaVoiceCalibrationAudit();
    res.json({
      aiConfigured,
      geminiTtsAvailable: aiConfigured && settings.useServerGeminiTts !== false,
      privateModelEnabled: privateState.publicConfig.enabled,
      privateModelConfigured: Boolean(
        privateState.publicConfig.baseUrl && privateState.publicConfig.modelId
      ),
      arabicFallbackAvailable: true,
      model: resolveGeminiModel(),
      ttsModel: settings.ttsModel,
      enabled: settings.enabled,
      activePersonaId: persona.id,
      activePersonaName: persona.name,
      activeVoiceName: voiceName,
      activeDialect: dialect,
      speechEngine: settings.speechEngine || 'auto_hybrid',
      voiceLibraries: {
        engine: 'Lahgtna-OmniVoice',
        calibration: voiceCalibration,
      },
      sovereignSummary: getSovereignModelSummary(db),
    });
  });

  app.get('/api/ai/private-model', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const state = resolveEffectivePrivateAiState({
      config: db.config,
      dbSecret: db.privateAiSecret,
    });
    res.json({
      config: state.publicConfig,
      libraries: INTERFACE_AI_LIBRARIES,
      envPrivateKeyConfigured: state.envKeyPresent,
      cloudGeminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      trainingEntries: db.sovereignTrainingEntries || [],
      trainingSummary: getSovereignModelSummary(db),
    });
  });

  app.put('/api/ai/private-model', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      !hasPermission(actor, 'admin_dashboard') &&
      !hasPermission(actor, 'manage_security')
    ) {
      res.status(403).json({
        error: 'تعديل إعدادات النموذج الذكي الخاص ومكتبات الواجهات مخصص للإدارة فقط.',
      });
      return;
    }

    const incoming = (req.body || {}) as PrivateAiConfigUpdateInput;
    const result = sanitizePrivateAiConfigUpdate(incoming, {
      ...toPublicPrivateAiConfig(db.config?.privateAiConfig),
      apiKey: db.privateAiSecret,
    });
    if (!result.valid || !result.config) {
      res.status(400).json({ error: result.error || 'بيانات النموذج الخاص غير صالحة.' });
      return;
    }

    const { apiKey: newSecret, ...publicOnlyConfig } = result.config;

    await runLocked(() => {
      db.config = {
        ...db.config,
        privateAiConfig: publicOnlyConfig,
      };
      if (incoming.clearApiKey) {
        db.privateAiSecret = undefined;
      } else if (newSecret) {
        db.privateAiSecret = newSecret;
      }
      appendAudit(
        actor.name,
        actor.role,
        `تحديث إعدادات النموذج الذكي الخاص ومكتبات الواجهات (${publicOnlyConfig.enabled ? 'مفعّل' : 'متوقف'})`,
        publicOnlyConfig.modelId || publicOnlyConfig.providerName,
        'info'
      );
      saveDb?.();
    });

    const refreshed = resolveEffectivePrivateAiState({
      config: db.config,
      dbSecret: db.privateAiSecret,
    });
    res.json({
      config: refreshed.publicConfig,
      libraries: INTERFACE_AI_LIBRARIES,
      envPrivateKeyConfigured: refreshed.envKeyPresent,
      cloudGeminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post('/api/ai/private-model/probe', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      !hasPermission(actor, 'admin_dashboard') &&
      !hasPermission(actor, 'manage_security')
    ) {
      res.status(403).json({
        error: 'اختبار الاتصال بالنموذج الخاص مخصص للإدارة فقط.',
      });
      return;
    }

    const body = (req.body || {}) as PrivateAiConfigUpdateInput;
    const hasOverride = Object.keys(body).length > 0;
    let probeState = resolveEffectivePrivateAiState({
      config: db.config,
      dbSecret: db.privateAiSecret,
    });

    if (hasOverride) {
      const sanitized = sanitizePrivateAiConfigUpdate(body, {
        ...probeState.publicConfig,
        apiKey: probeState.resolvedApiKey,
      });
      if (!sanitized.valid || !sanitized.config) {
        res.status(400).json({ error: sanitized.error || 'بيانات الاتصال غير صالحة.' });
        return;
      }
      const { apiKey: overrideKey, ...overridePublic } = sanitized.config;
      probeState = {
        publicConfig: { ...overridePublic, enabled: true },
        resolvedApiKey: overrideKey || probeState.resolvedApiKey,
        envKeyPresent: probeState.envKeyPresent,
      };
    }

    try {
      if (probeState.publicConfig.protocol === 'sovereign_local') {
        const sovSummary = getSovereignModelSummary(db);
        res.json({
          reachable: true,
          latencyMs: 1,
          modelId: sovSummary.modelId,
          protocol: 'sovereign_local',
          replyPreview: `النموذج السيادي المستقل جاهز تماماً (فهرس: ${sovSummary.indexedDocumentsCount} وثيقة، قواعد تدريب: ${sovSummary.trainingRulesActive})`,
        });
        return;
      }
      const probeResult = await probePrivateAiModelConnection(probeState);
      res.json(probeResult);
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'تعذر الاتصال بخادم النموذج الخاص.',
      });
    }
  });

  app.get('/api/ai/sovereign-training', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    res.json({
      summary: getSovereignModelSummary(db),
      entries: db.sovereignTrainingEntries || [],
    });
  });

  app.post('/api/ai/sovereign-training/load-defaults', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      !hasPermission(actor, 'admin_dashboard') &&
      !hasPermission(actor, 'manage_security')
    ) {
      res.status(403).json({
        error: 'تحميل حزمة القواعد التدريبية الشاملة مخصص للإدارة فقط.',
      });
      return;
    }

    const body = (req.body || {}) as {
      domainFilter?: AiInterfaceDomain | 'all';
      overwriteBuiltIn?: boolean;
    };
    const validDomainFilters = new Set<string>([
      'all',
      'storefront',
      'merchant_catalog',
      'craftsman_services',
      'business_erp',
      'media_studio',
      'admin_ops',
    ]);
    const domainFilter =
      typeof body.domainFilter === 'string' && validDomainFilters.has(body.domainFilter)
        ? (body.domainFilter as AiInterfaceDomain | 'all')
        : undefined;

    let addedCount = 0;
    let updatedCount = 0;

    await runLocked(() => {
      const merged = mergeSovereignTrainingPack({
        existing: Array.isArray(db.sovereignTrainingEntries)
          ? db.sovereignTrainingEntries
          : [],
        domainFilter,
        overwriteBuiltIn: Boolean(body.overwriteBuiltIn),
      });
      db.sovereignTrainingEntries = merged.entries;
      addedCount = merged.addedCount;
      updatedCount = merged.updatedCount;
      appendAudit(
        actor.name,
        actor.role,
        'مزامنة حزمة القواعد التدريبية الشاملة للنموذج السيادي',
        `إضافة: ${addedCount} · تحديث: ${updatedCount}`,
        'info'
      );
      saveDb?.();
    });

    res.json({
      success: true,
      addedCount,
      updatedCount,
      summary: getSovereignModelSummary(db),
      entries: db.sovereignTrainingEntries || [],
    });
  });

  function buildLiveCatalogDistilledRules(database: PlatformDatabase): SovereignTrainingInput[] {
    const currencyCfg = sanitizeCurrencyConfig(
      database.config?.currencyConfig,
      DEFAULT_CURRENCY_CONFIG
    );
    const repaired = repairAndUpgradeAiAssistantSettings(
      database.config?.aiAssistantSettings
    ).settings;
    const activeStores = (database.stores || []).filter((s) => s.isOpen !== false);
    const topStoresText = activeStores
      .slice(0, 6)
      .map((s) => `${s.name} (${s.category} - ${s.governorate})`)
      .join('، ');
    const topProductsText = (database.products || [])
      .slice(0, 8)
      .map((p) => `${p.title} (${p.price} ر.ي)`)
      .join('، ');
    const activeWallets = (database.config?.paymentMethods || [])
      .filter((pm) => pm.active)
      .map((pm) => pm.nameAr)
      .join('، ');
    const personasList = repaired.personas
      .map((p) => `${p.name} [${YEMENI_DIALECT_LABELS[p.dialect]?.labelAr || p.dialect}]`)
      .join('، ');

    return [
      {
        domain: 'storefront',
        questionOrPrompt: 'ما هي المتاجر والمنتجات المتوفرة حالياً في قاعدة بيانات كنز اليمن؟',
        triggerKeywords: ['المتاجر الحالية', 'المنتجات المتوفرة', 'كتالوج', 'سوق كنز', 'كم متجر'],
        suggestedTitle: 'خريطة المتاجر والمنتجات الحية في كنز اليمن',
        answerTemplate: `تضم قاعدة بيانات كنز اليمن حالياً ${activeStores.length} متجراً ومنشأة نشطة و${(database.products || []).length} منتجاً وخدمة عبر ${YEMEN_GOVERNORATES.length} محافظة يمنية. أبرز المتاجر: ${topStoresText || 'متاجر العسل والبن والتقنية والحرفيين'}. ومن أبرز السلع: ${topProductsText || 'البن اليمني، العسل الدوعني، مستلزمات الطاقة والأجهزة'}.`,
        promoHint: 'شحن مضمون وضمان فحص الصندوق لمدة 24 ساعة.',
        priority: 94,
        active: true,
      },
      {
        domain: 'all',
        questionOrPrompt: 'كيف تتكامل قدرات قوقل جيمناي لايف مع النموذج السيادي المحلي؟',
        triggerKeywords: ['جيمناي لايف', 'تكامل لايف', 'المساعد المباشر', 'أدوات لايف', 'صوت مباشر'],
        suggestedTitle: 'منظومة التكامل بين جيمناي لايف والنموذج السيادي',
        answerTemplate: `يدعم مساعد كنز لايف 14 أداة تنفيذية صوتية (ملخص المستجدات، تصفح السلع، مسودات الشراء والحجز والنقل المباشر، شحن المحفظة، جدولة المواعيد، تسعير الحرفيين، تجهيز طلبات التجار، تذكير الدفع اللطيف)، وتُقطّر قواعده ومعرفته إلى النموذج السيادي المستقل (${getSovereignModelSummary(database).modelId}) ليعمل محلياً بأقل تكلفة وبخصوصية تامة.`,
        priority: 95,
        active: true,
      },
      {
        domain: 'admin_ops',
        questionOrPrompt: 'ما هي الشخصيات الصوتية المعايرة وإعدادات اللهجات اليمنية المعتمدة؟',
        triggerKeywords: ['الشخصيات الصوتية', 'لهجات صوتية', 'عدنية', 'صنعانية', 'حضرمية', 'تعزية', 'لاهجتنا'],
        suggestedTitle: 'سجل الشخصيات الصوتية الثماني ومكتبة Lahgtna-OmniVoice',
        answerTemplate: `تمت معايرة 8 شخصيات يمنية أصلية متصلة بـ 10 قوالب صوتية (رجل + فتاة في 5 لهجات): ${personasList}. كما تعمل آلية الإصلاح التلقائي على حماية تطابق الجنس واللهجة وسرعة النطق وطبقة الصوت عبر السحابة والمحرك المحلي.`,
        priority: 93,
        active: true,
      },
      {
        domain: 'all',
        questionOrPrompt: 'ما هي المحافظ وطرق الدفع والعمولات وأسعار الصرف المفعّلة اليوم؟',
        triggerKeywords: ['طرق الدفع', 'العمولات', 'أسعار الصرف', 'المحافظ المعتمدة', 'الدفع عند الاستلام'],
        suggestedTitle: 'دليل المحافظ الرسمية والعمولات وأسعار الصرف المعتمدة',
        answerTemplate: `طرق الدفع المفعّلة حالياً: ${activeWallets || 'الدفع عند الاستلام ومحافظ جيب وجوالي وون كاش وكريمي'}. أسعار الصرف المرجعية: 1 ر.س = ${currencyCfg.ratesToBaseYer.SAR} ر.ي · 1 دولار = ${currencyCfg.ratesToBaseYer.USD} ر.ي · 1 درهم = ${currencyCfg.ratesToBaseYer.AED} ر.ي. عمولة المتاجر ${database.config.merchantCommissionPercent}% والحرفيين ${database.config.craftsmanCommissionPercent}% والسائقين ${database.config.driverDeliveryCommissionPercent}%.`,
        priority: 92,
        active: true,
      },
    ];
  }

  app.post('/api/ai/sovereign-training/train-from-gemini', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      actor.role !== 'staff' &&
      !hasPermission(actor, 'admin_dashboard') &&
      !hasPermission(actor, 'manage_security')
    ) {
      res.status(403).json({
        error: 'التدريب الشامل للنموذج السيادي من جيمناي لايف مخصص للإدارة فقط.',
      });
      return;
    }

    if (!checkRateLimit(req, res, 'ai-sovereign-gemini-train', 8, 60_000, actor.id)) {
      return;
    }

    const body = (req.body || {}) as {
      domainScope?: AiInterfaceDomain | 'all';
      overwriteExisting?: boolean;
      customTrainingRequest?: string;
    };
    const customTrainingRequest = typeof body.customTrainingRequest === 'string' ? body.customTrainingRequest.trim() : '';
    const validDomains = new Set<string>([
      'all',
      'storefront',
      'merchant_catalog',
      'craftsman_services',
      'business_erp',
      'media_studio',
      'admin_ops',
    ]);
    const domainScope =
      typeof body.domainScope === 'string' && validDomains.has(body.domainScope)
        ? (body.domainScope as AiInterfaceDomain | 'all')
        : 'all';

    // Step 1: Build rich live platform context for Gemini distillation
    const repairedVoicesInfo = repairAndUpgradeAiAssistantSettings(
      db.config?.aiAssistantSettings
    );
    const liveDistilledRules = buildLiveCatalogDistilledRules(db);
    let geminiDistilledRules: SovereignTrainingInput[] = [];
    let source: 'gemini_live_distilled' | 'live_catalog_curriculum' = 'live_catalog_curriculum';
    let modelUsed = SOVEREIGN_MODEL_ID;
    let geminiErrorNote = '';

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (apiKey) {
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });
        const targetModel = resolveGeminiModel();
        const catalogSnapshot = buildCatalogSummaryForAi({
          stores: db.stores,
          products: db.products,
          realEstateAds: db.realEstateAds || [],
          harajListings: db.harajListings || [],
          maxPerGroup: 10,
        });
        const currencyCfg = sanitizeCurrencyConfig(
          db.config?.currencyConfig,
          DEFAULT_CURRENCY_CONFIG
        );
        const trainingPrompt = [
          'أنت مدرب الذكاء الاصطناعي السيادي لمنصة «كنز اليمن» (Kanz Al-Yemen)، وتنقل خبرة وقدرات «قوقل جيمناي لايف» إلى قاعدة المعرفة المحلية للنموذج السيادي المستقل.',
          `النطاق المطلوب: ${domainScope === 'all' ? 'جميع واجهات المنصة (all, storefront, merchant_catalog, craftsman_services, business_erp, media_studio, admin_ops)' : domainScope}.`,
          `الشخصيات الصوتية الثماني المعتمدة: ${repairedVoicesInfo.settings.personas.map((p) => `${p.name} (${p.dialect}, ${p.gender})`).join(' | ')}`,
          `العملات وأسعار الصرف: ${JSON.stringify(currencyCfg.ratesToBaseYer)}`,
          `إحصاءات المنصة الحية: ${db.stores.length} متاجر، ${db.products.length} منتجات، 22 محافظة يمنية، ضمان فحص الصندوق 24 ساعة، نقل مباشر وحراج وعقارات وكنز أعمال ووضع ميسّر ومساعد لايف بأدواته التنفيذية.`,
          `ملخص الكتالوج: ${JSON.stringify(catalogSnapshot)}`,
          customTrainingRequest ? `طلب التدريب الخاص الجديد المقدم من الإدارة:\n${customTrainingRequest}\nيجب تضمين قواعد تدريبية إضافية مخصصة تلبي هذا الطلب بدقة في النتائج.` : '',
          'أنتج مصفوفة JSON صالحة تحتوي على 10 قواعد تدريبية جديدة ومخصصة باللغة العربية وبنكهة يمنية واضحة (بدون تكرار بديهي)، بحيث يلتزم كل عنصر بالشكل التالي:',
          '[',
          '  {',
          '    "domain": "all | storefront | merchant_catalog | craftsman_services | business_erp | media_studio | admin_ops",',
          '    "questionOrPrompt": "سؤال حقيقي قد يطرحه العميل أو التاجر أو الحرفي أو المدير",',
          '    "triggerKeywords": ["كلمة1", "كلمة2", "كلمة3", "كلمة4"],',
          '    "suggestedTitle": "عنوان عربي موجز للقاعدة",',
          '    "answerTemplate": "إجابة عربية عملية مفصلة مستندة لبيانات كنز اليمن وقدرات جيمناي لايف",',
          '    "promoHint": "نصيحة أو عرض ترويجي قصير اختياري",',
          '    "priority": 90',
          '  }',
          ']',
        ].filter(Boolean).join('\n');

        let timerId: ReturnType<typeof setTimeout> | undefined;
        const response = await Promise.race([
          ai.models.generateContent({
            model: targetModel,
            contents: trainingPrompt,
            config: {
              responseMimeType: 'application/json',
              temperature: 0.35,
            },
          }),
          new Promise<never>((_, reject) => {
            timerId = setTimeout(() => {
              reject(new Error('GEMINI_TRAIN_TIMEOUT'));
            }, 10_000);
          }),
        ]).finally(() => {
          if (timerId) clearTimeout(timerId);
        });

        const rawJson = (response.text || '').trim();
        const fenced = rawJson.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
        const parsedArray = JSON.parse(fenced);
        if (Array.isArray(parsedArray) && parsedArray.length > 0) {
          geminiDistilledRules = parsedArray
            .slice(0, 14)
            .map((item) => {
              const sanitized = sanitizeSovereignTrainingInput(item);
              return sanitized.valid ? sanitized.entry : null;
            })
            .filter((item): item is NonNullable<typeof item> => Boolean(item))
            .map((e) => ({
              domain: domainScope !== 'all' ? domainScope : e.domain,
              questionOrPrompt: e.questionOrPrompt,
              triggerKeywords: e.triggerKeywords,
              suggestedTitle: e.suggestedTitle,
              answerTemplate: e.answerTemplate,
              promoHint: e.promoHint,
              priority: Math.max(82, Math.min(98, e.priority || 88)),
              active: true,
            }));
          if (geminiDistilledRules.length > 0) {
            source = 'gemini_live_distilled';
            modelUsed = targetModel;
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        geminiErrorNote = /429|resource_exhausted|quota|limit/i.test(msg)
          ? 'تم بلوغ حد حصة Gemini السحابية، فتم استخدام منهج الكتالوج الحي والتدريب المقطّر المحلي فوراً بدون توقف.'
          : 'تعذر الوصول الفوري لسحابة Gemini، فتم تنفيذ التدريب من المنهج الحي المحلي داخل قاعدة البيانات.';
      }
    } else {
      geminiErrorNote = 'تم التدريب الشامل من المنهج الحي للكتالوج والشخصيات والعمليات لعدم ضبط مفتاح Gemini السحابي.';
    }

    let packAddedCount = 0;
    let addedCount = 0;
    let updatedCount = 0;
    let personasRepaired = 0;

    await runLocked(() => {
      // Repair voice personas if needed
      const voiceRepair = repairAndUpgradeAiAssistantSettings(
        db.config?.aiAssistantSettings
      );
      if (voiceRepair.repairedCount > 0 || voiceRepair.addedBuiltInsCount > 0) {
        db.config.aiAssistantSettings = voiceRepair.settings;
        personasRepaired = voiceRepair.repairedCount + voiceRepair.addedBuiltInsCount;
      }

      // Sync built-in expanded comprehensive pack first
      const packMerge = mergeSovereignTrainingPack({
        existing: Array.isArray(db.sovereignTrainingEntries)
          ? db.sovereignTrainingEntries
          : [],
        domainFilter: domainScope === 'all' ? undefined : domainScope,
        overwriteBuiltIn: Boolean(body.overwriteExisting),
      });
      packAddedCount = packMerge.addedCount;

      // Merge live curriculum + Gemini distilled rules cleanly without duplicates
      const combinedNewRules = [...liveDistilledRules, ...geminiDistilledRules];
      const batchResult = mergeTrainedRulesBatch({
        existing: packMerge.entries,
        incoming: combinedNewRules,
        idPrefix: source === 'gemini_live_distilled' ? 'sov-gem' : 'sov-curr',
        overwriteMatchedQuestions: Boolean(body.overwriteExisting),
      });

      db.sovereignTrainingEntries = batchResult.entries;
      addedCount = batchResult.addedCount + packMerge.addedCount;
      updatedCount = batchResult.updatedCount + packMerge.updatedCount;

      appendAudit(
        actor.name,
        actor.role,
        `تدريب شامل للنموذج السيادي (${source === 'gemini_live_distilled' ? 'من قوقل جيمناي لايف' : 'منهج حي محلي'})`,
        `إضافة: ${addedCount} · تحديث: ${updatedCount} · إصلاح شخصيات: ${personasRepaired}`,
        'info'
      );
      saveDb?.();
    });

    res.json({
      success: true,
      source,
      modelUsed,
      addedCount,
      updatedCount,
      packAddedCount,
      personasRepaired,
      geminiErrorNote: geminiErrorNote || undefined,
      summary: getSovereignModelSummary(db),
      entries: db.sovereignTrainingEntries || [],
    });
  });

  app.post('/api/ai/voices/repair', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      actor.role !== 'staff' &&
      !hasPermission(actor, 'admin_dashboard') &&
      !hasPermission(actor, 'manage_security')
    ) {
      res.status(403).json({
        error: 'تصحيح ومزامنة الشخصيات الصوتية مخصص للإدارة فقط.',
      });
      return;
    }

    let repairedCount = 0;
    let addedBuiltInsCount = 0;

    await runLocked(() => {
      const result = repairAndUpgradeAiAssistantSettings(
        db.config?.aiAssistantSettings
      );
      db.config.aiAssistantSettings = result.settings;
      repairedCount = result.repairedCount;
      addedBuiltInsCount = result.addedBuiltInsCount;
      appendAudit(
        actor.name,
        actor.role,
        'تصحيح ومعايرة الشخصيات الصوتية واللهجات اليمنية',
        `مصحّحة: ${repairedCount} · مضافة: ${addedBuiltInsCount}`,
        'info'
      );
      saveDb?.();
    });

    res.json({
      success: true,
      repairedCount,
      addedBuiltInsCount,
      aiAssistantSettings: db.config.aiAssistantSettings,
      calibration: runLahgtnaVoiceCalibrationAudit(),
      sovereignSummary: getSovereignModelSummary(db),
    });
  });

  app.post('/api/ai/sovereign-training', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      !hasPermission(actor, 'admin_dashboard') &&
      !hasPermission(actor, 'manage_security')
    ) {
      res.status(403).json({
        error: 'إضافة قواعد تدريب النموذج السيادي المستقل مخصصة للإدارة فقط.',
      });
      return;
    }

    const validation = sanitizeSovereignTrainingInput(req.body || {});
    if (!validation.valid || !validation.entry) {
      res.status(400).json({ error: validation.error || 'بيانات قاعدة التدريب غير صالحة.' });
      return;
    }

    const newEntry = {
      id: `sov-rule-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      ...validation.entry,
      createdAt: new Date().toISOString(),
    };

    await runLocked(() => {
      if (!Array.isArray(db.sovereignTrainingEntries)) {
        db.sovereignTrainingEntries = [];
      }
      db.sovereignTrainingEntries.unshift(newEntry);
      appendAudit(
        actor.name,
        actor.role,
        'إضافة قاعدة تدريب جديدة للنموذج السيادي المستقل',
        newEntry.questionOrPrompt.slice(0, 80),
        'info'
      );
      saveDb?.();
    });

    res.json({
      success: true,
      entry: newEntry,
      summary: getSovereignModelSummary(db),
      entries: db.sovereignTrainingEntries || [],
    });
  });

  app.patch('/api/ai/sovereign-training/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      !hasPermission(actor, 'admin_dashboard') &&
      !hasPermission(actor, 'manage_security')
    ) {
      res.status(403).json({
        error: 'تعديل قواعد تدريب النموذج السيادي مخصص للإدارة فقط.',
      });
      return;
    }

    const targetId = req.params.id;
    const entries = Array.isArray(db.sovereignTrainingEntries)
      ? db.sovereignTrainingEntries
      : [];
    const existing = entries.find((e) => e.id === targetId);
    if (!existing) {
      res.status(404).json({ error: 'قاعدة التدريب المطلوبة غير موجودة.' });
      return;
    }

    const body = (req.body || {}) as SovereignTrainingInput;
    const validation = sanitizeSovereignTrainingInput({
      domain: body.domain ?? existing.domain,
      questionOrPrompt: body.questionOrPrompt ?? existing.questionOrPrompt,
      answerTemplate: body.answerTemplate ?? existing.answerTemplate,
      triggerKeywords: body.triggerKeywords ?? existing.triggerKeywords,
      suggestedTitle: body.suggestedTitle ?? existing.suggestedTitle,
      promoHint: body.promoHint ?? existing.promoHint,
      priority: body.priority ?? existing.priority,
      active: typeof body.active === 'boolean' ? body.active : existing.active,
    });

    if (!validation.valid || !validation.entry) {
      res.status(400).json({ error: validation.error || 'بيانات التحديث غير صالحة.' });
      return;
    }

    const updatedEntry = {
      ...existing,
      ...validation.entry,
      updatedAt: new Date().toISOString(),
    };

    await runLocked(() => {
      db.sovereignTrainingEntries = (db.sovereignTrainingEntries || []).map((e) =>
        e.id === targetId ? updatedEntry : e
      );
      appendAudit(
        actor.name,
        actor.role,
        `تحديث قاعدة تدريب سيادية (${updatedEntry.active ? 'مفعّلة' : 'معطّلة'})`,
        updatedEntry.questionOrPrompt.slice(0, 80),
        'info'
      );
      saveDb?.();
    });

    res.json({
      success: true,
      entry: updatedEntry,
      summary: getSovereignModelSummary(db),
      entries: db.sovereignTrainingEntries || [],
    });
  });

  app.delete('/api/ai/sovereign-training/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      !hasPermission(actor, 'admin_dashboard') &&
      !hasPermission(actor, 'manage_security')
    ) {
      res.status(403).json({
        error: 'حذف قواعد تدريب النموذج السيادي مخصص للإدارة فقط.',
      });
      return;
    }

    const targetId = req.params.id;
    await runLocked(() => {
      db.sovereignTrainingEntries = (db.sovereignTrainingEntries || []).filter(
        (e) => e.id !== targetId
      );
      appendAudit(
        actor.name,
        actor.role,
        'حذف قاعدة تدريب من النموذج السيادي المستقل',
        targetId,
        'warning'
      );
      saveDb?.();
    });

    res.json({
      success: true,
      summary: getSovereignModelSummary(db),
      entries: db.sovereignTrainingEntries || [],
    });
  });

  app.get('/api/ai/sovereign/gaps', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      actor.role !== 'staff' &&
      !hasPermission(actor, 'admin_dashboard') &&
      !hasPermission(actor, 'manage_security')
    ) {
      res.status(403).json({
        error: 'مراجعة فجوات المعرفة للنموذج السيادي مخصصة للإدارة فقط.',
      });
      return;
    }
    res.json({
      gaps: listSovereignKnowledgeGaps(),
    });
  });

  app.post('/api/ai/sovereign/gaps/report', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res, 'ai-sovereign-gap-report', 15, 60_000, actor.id)) {
      return;
    }
    const body = (req.body || {}) as {
      query?: string;
      domain?: AiInterfaceDomain | 'all';
      replyPreview?: string;
      note?: string;
      source?: 'user_feedback' | 'kanz_live';
    };
    const query = sanitizePlainText(String(body.query || ''), 240);
    if (query.length < 4) {
      res.status(400).json({ error: 'يرجى تحديد السؤال أو الرسالة المطلوب تحسين إجابتها.' });
      return;
    }
    const gap = recordSovereignKnowledgeGap({
      query,
      domain: body.domain || 'all',
      source: body.source === 'kanz_live' ? 'kanz_live' : 'user_feedback',
      confidencePercent: 25,
      replyPreview: typeof body.replyPreview === 'string' ? body.replyPreview.slice(0, 220) : undefined,
      note: typeof body.note === 'string' ? sanitizePlainText(body.note, 220) : `بلاغ تحسين من ${actor.role}`,
    });
    res.json({ ok: true, gap });
  });

  app.delete('/api/ai/sovereign/gaps/:id', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      actor.role !== 'staff' &&
      !hasPermission(actor, 'admin_dashboard') &&
      !hasPermission(actor, 'manage_security')
    ) {
      res.status(403).json({ error: 'حذف فجوات المعرفة مخصص للإدارة فقط.' });
      return;
    }
    dismissSovereignKnowledgeGap(req.params.id);
    res.json({ ok: true, gaps: listSovereignKnowledgeGaps() });
  });

  app.post('/api/ai/sovereign/evaluate', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      actor.role !== 'staff' &&
      !hasPermission(actor, 'admin_dashboard') &&
      !hasPermission(actor, 'manage_security')
    ) {
      res.status(403).json({
        error: 'تشغيل اختبار الدقة المعياري للنموذج السيادي مخصص للإدارة فقط.',
      });
      return;
    }
    if (!checkRateLimit(req, res, 'ai-sovereign-eval', 12, 60_000, actor.id)) {
      return;
    }
    const communitySnapshot = getCommunitySnapshot
      ? await getCommunitySnapshot().catch(() => ({ facilities: [], jobs: [] }))
      : undefined;
    const evaluation = evaluateSovereignModelAccuracy({
      db,
      actor,
      communitySnapshot,
    });
    appendAudit(
      actor.name,
      actor.role,
      `تشغيل اختبار الدقة المعياري للنموذج السيادي (${evaluation.passedCases}/${evaluation.totalCases})`,
      `نسبة النجاح ${evaluation.passRatePercent}%`,
      'info'
    );
    res.json(evaluation);
  });

  app.get('/api/ai/sovereign/export', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      actor.role !== 'staff' &&
      !hasPermission(actor, 'admin_dashboard') &&
      !hasPermission(actor, 'manage_security')
    ) {
      res.status(403).json({
        error: 'تصدير قواعد التدريب السيادية مخصص للإدارة فقط.',
      });
      return;
    }
    res.json({
      schemaVersion: 1,
      modelId: SOVEREIGN_MODEL_ID,
      exportedAt: new Date().toISOString(),
      entries: db.sovereignTrainingEntries || [],
    });
  });

  app.post('/api/ai/sovereign/import', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      actor.role !== 'staff' &&
      !hasPermission(actor, 'admin_dashboard') &&
      !hasPermission(actor, 'manage_security')
    ) {
      res.status(403).json({
        error: 'استيراد قواعد التدريب السيادية مخصص للإدارة فقط.',
      });
      return;
    }
    const bodyObj =
      req.body && typeof req.body === 'object'
        ? (req.body as { payload?: unknown; overwrite?: boolean })
        : {};
    const importPayload = 'payload' in bodyObj ? bodyObj.payload : req.body;
    const check = validateImportedTrainingEntries(importPayload);
    if (!check.valid) {
      res.status(400).json({ error: check.error || 'ملف الاستيراد غير صالح.' });
      return;
    }
    const overwrite = Boolean(bodyObj.overwrite);
    let addedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    await runLocked(() => {
      const merged = mergeTrainedRulesBatch({
        existing: Array.isArray(db.sovereignTrainingEntries)
          ? db.sovereignTrainingEntries
          : [],
        incoming: check.entries,
        idPrefix: 'sov-imp',
        overwriteMatchedQuestions: overwrite,
      });
      db.sovereignTrainingEntries = merged.entries;
      addedCount = merged.addedCount;
      updatedCount = merged.updatedCount;
      skippedCount = merged.skippedCount;
      appendAudit(
        actor.name,
        actor.role,
        'استيراد قواعد تدريب للنموذج السيادي من ملف JSON',
        `إضافة: ${addedCount} · تحديث: ${updatedCount} · متخطى: ${skippedCount + check.rejectedCount}`,
        'info'
      );
      saveDb?.();
    });
    res.json({
      success: true,
      addedCount,
      updatedCount,
      skippedCount: skippedCount + check.rejectedCount,
      summary: getSovereignModelSummary(db),
      entries: db.sovereignTrainingEntries || [],
    });
  });

  const geminiTtsCooldownUntil = new Map<string, number>();
  const isGeminiTtsRateLimited = (err: unknown): boolean => {
    const raw = err instanceof Error ? err.message : String(err || '');
    return /429|resource_exhausted|rate limit|quota|limit:\s*0/i.test(raw);
  };

  interface ServerTtsCacheEntry {
    clips: string[];
    mimeType: string;
    engine: string;
    ttsModel?: string;
    expiresAt: number;
  }
  const SERVER_TTS_CACHE_MAX = 120;
  const SERVER_TTS_CACHE_TTL_MS = 30 * 60_000;
  const serverTtsAudioCache = new Map<string, ServerTtsCacheEntry>();

  function getCachedServerTts(key: string): ServerTtsCacheEntry | null {
    const hit = serverTtsAudioCache.get(key);
    if (!hit) return null;
    if (Date.now() > hit.expiresAt) {
      serverTtsAudioCache.delete(key);
      return null;
    }
    // Refresh LRU order
    serverTtsAudioCache.delete(key);
    serverTtsAudioCache.set(key, hit);
    return hit;
  }

  function setCachedServerTts(key: string, entry: Omit<ServerTtsCacheEntry, 'expiresAt'>): void {
    if (serverTtsAudioCache.size >= SERVER_TTS_CACHE_MAX) {
      const oldestKey = serverTtsAudioCache.keys().next().value;
      if (oldestKey) serverTtsAudioCache.delete(oldestKey);
    }
    serverTtsAudioCache.set(key, {
      ...entry,
      expiresAt: Date.now() + SERVER_TTS_CACHE_TTL_MS,
    });
  }

  async function synthesizeGeminiSpeech(params: {
    text: string;
    ttsModel: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
    voiceName: GeminiPrebuiltVoiceName;
    styleDirective: string;
  }): Promise<string | null> {
    const client = getAudioAiClient();
    if (!client) return null;
    const now = Date.now();
    const candidateModels: ('gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts')[] =
      params.ttsModel === 'gemini-3.8-flash-tts'
        ? ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']
        : ['gemini-3.8-flash-lite-tts'];

    for (const modelId of candidateModels) {
      const blockedUntil = geminiTtsCooldownUntil.get(modelId) || 0;
      if (now < blockedUntil) continue;
      try {
        const interaction = await client.interactions.create(
          {
            model: modelId,
            input: [
              {
                type: 'text',
                text: params.text,
                annotations: [
                  {
                    type: 'speech_metadata',
                    style: params.styleDirective,
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [
                {
                  language: 'ar-YE',
                  voice: params.voiceName,
                },
              ],
            },
            store: false,
          } as Parameters<typeof client.interactions.create>[0],
          { timeout: 2_800 }
        );
        const wavData = (
          interaction as unknown as { output_audio?: { data?: string } }
        )?.output_audio?.data;
        if (typeof wavData === 'string' && wavData.length > 64) {
          return wavData;
        }
      } catch (err) {
        if (isGeminiTtsRateLimited(err)) {
          geminiTtsCooldownUntil.set(modelId, Date.now() + 15 * 60_000);
          continue;
        }
        // Briefly cooldown transient 503/timeout/unsupported errors to avoid multi-second stalls on subsequent turns
        geminiTtsCooldownUntil.set(modelId, Date.now() + 90_000);
        continue;
      }
    }
    return null;
  }

  async function synthesizeArabicCloudSpeech(text: string): Promise<string[]> {
    const chunks = splitArabicTextForTts(text, 180);
    if (chunks.length === 0) {
      return [];
    }
    return Promise.all(
      chunks.map(async (chunk) => {
        const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
          chunk
        )}&tl=ar&client=tw-ob`;
        const upstream = await fetch(ttsUrl, {
          method: 'GET',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            Accept: 'audio/mpeg, audio/*;q=0.9',
            Referer: 'https://translate.google.com/',
          },
          signal: AbortSignal.timeout(4000),
        });
        if (!upstream.ok) {
          throw new Error(`HTTP ${upstream.status}`);
        }
        const arrayBuf = await upstream.arrayBuffer();
        if (!arrayBuf || arrayBuf.byteLength < 512) {
          throw new Error('Empty audio payload');
        }
        return Buffer.from(arrayBuf).toString('base64');
      })
    );
  }

  app.post('/api/ai/tts', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    if (!checkRateLimit(req, res, 'ai-tts', 30, 60_000, actor.id)) {
      return;
    }

    const body = (req.body || {}) as {
      text?: string;
      personaId?: string;
      voiceName?: string;
      dialect?: string;
      stylePrompt?: string;
      ttsModel?: string;
      speechRate?: number;
    };

    const rawText = sanitizeAiPromptText(body.text, 650);
    if (rawText.length < 2) {
      res.status(400).json({
        error: 'يرجى إدخال نص عربي واضح لتحويله إلى صوت.',
      });
      return;
    }

    const isAdminOrStaff = actor.role === 'admin' || actor.role === 'staff';
    const requestedPersonaId =
      typeof body.personaId === 'string'
        ? sanitizeAiPromptText(body.personaId, 64)
        : undefined;
    const { settings, persona, voiceName, dialect } = resolveActiveAiPersona(
      db.config?.aiAssistantSettings,
      requestedPersonaId
    );

    const validVoices = new Set<GeminiPrebuiltVoiceName>([
      'Puck',
      'Charon',
      'Kore',
      'Fenrir',
      'Zephyr',
    ]);
    const validDialects = new Set<YemeniDialectRegion>([
      'sanaani',
      'adeni',
      'taizi',
      'hadhrami',
      'yemeni_balanced',
    ]);

    const resolvedVoice: GeminiPrebuiltVoiceName =
      isAdminOrStaff &&
      typeof body.voiceName === 'string' &&
      validVoices.has(body.voiceName as GeminiPrebuiltVoiceName)
        ? (body.voiceName as GeminiPrebuiltVoiceName)
        : voiceName;

    const resolvedDialect: YemeniDialectRegion =
      typeof body.dialect === 'string' &&
      validDialects.has(body.dialect as YemeniDialectRegion)
        ? (body.dialect as YemeniDialectRegion)
        : dialect;

    const resolvedRate =
      typeof body.speechRate === 'number' && Number.isFinite(body.speechRate)
        ? Math.min(1.35, Math.max(0.7, Number(body.speechRate.toFixed(2))))
        : persona.speechRate ?? 1.0;

    const ttsText =
      formatReplyForVoiceSpeech(rawText, resolvedDialect, 640) || rawText;

    const resolvedTtsModel: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts' =
      body.ttsModel === 'gemini-3.8-flash-lite-tts' ||
      body.ttsModel === 'gemini-3.8-flash-tts'
        ? body.ttsModel
        : settings.ttsModel || 'gemini-3.8-flash-lite-tts';

    const styleDirective = buildTtsStyleDirective({
      dialect: resolvedDialect,
      personaStylePrompt:
        isAdminOrStaff && typeof body.stylePrompt === 'string'
          ? body.stylePrompt
          : persona.ttsStylePrompt,
    });

    const ttsCacheKey = `${ttsText}|${resolvedTtsModel}|${resolvedVoice}|${resolvedDialect}|${settings.useServerGeminiTts !== false ? 'g' : 'c'}`;
    const cachedHit = getCachedServerTts(ttsCacheKey);
    if (cachedHit) {
      res.json({
        audioBase64: cachedHit.clips[0],
        clips: cachedHit.clips,
        mimeType: cachedHit.mimeType,
        engine: cachedHit.engine,
        ttsModel: cachedHit.ttsModel,
        voiceName: resolvedVoice,
        dialect: resolvedDialect,
        personaName: persona.name,
        speechRate: resolvedRate,
        cached: true,
      });
      return;
    }

    if (settings.useServerGeminiTts !== false && process.env.GEMINI_API_KEY?.trim()) {
      try {
        const geminiWav = await synthesizeGeminiSpeech({
          text: ttsText,
          ttsModel: resolvedTtsModel,
          voiceName: resolvedVoice,
          styleDirective,
        });
        if (geminiWav) {
          setCachedServerTts(ttsCacheKey, {
            clips: [geminiWav],
            mimeType: 'audio/wav',
            engine: 'gemini_neural',
            ttsModel: resolvedTtsModel,
          });
          res.json({
            audioBase64: geminiWav,
            clips: [geminiWav],
            mimeType: 'audio/wav',
            engine: 'gemini_neural',
            ttsModel: resolvedTtsModel,
            voiceName: resolvedVoice,
            dialect: resolvedDialect,
            personaName: persona.name,
            speechRate: resolvedRate,
          });
          return;
        }
      } catch {
        // Fall through cleanly to Arabic cloud speech synthesis
      }
    }

    try {
      const clips = await synthesizeArabicCloudSpeech(ttsText);
      if (clips.length === 0) {
        throw new Error('Empty audio synthesis payload');
      }

      setCachedServerTts(ttsCacheKey, {
        clips,
        mimeType: 'audio/mpeg',
        engine: 'sovereign_yemeni_tts',
      });
      res.json({
        audioBase64: clips[0],
        clips,
        mimeType: 'audio/mpeg',
        engine: 'sovereign_yemeni_tts',
        voiceName: resolvedVoice,
        dialect: resolvedDialect,
        personaName: persona.name,
        speechRate: resolvedRate,
      });
    } catch (err) {
      res.status(502).json({
        error:
          'تعذر توليد النطق العربي من محرك الصوت حالياً، يرجى إعادة المحاولة.',
        details: err instanceof Error ? err.message : undefined,
      });
    }
  });

  app.post('/api/ai/tts/arabic', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    if (!checkRateLimit(req, res, 'ai-tts-arabic', 40, 60_000, actor.id)) {
      return;
    }

    const body = (req.body || {}) as {
      text?: string;
      personaId?: string;
      dialect?: string;
      speechRate?: number;
    };

    const rawText = sanitizeAiPromptText(body.text, 650);
    if (rawText.length < 2) {
      res.status(400).json({
        error: 'يرجى إدخال نص عربي واضح لتحويله إلى صوت.',
      });
      return;
    }

    const requestedPersonaId =
      typeof body.personaId === 'string'
        ? sanitizeAiPromptText(body.personaId, 64)
        : undefined;
    const { persona, dialect } = resolveActiveAiPersona(
      db.config?.aiAssistantSettings,
      requestedPersonaId
    );

    const validDialects = new Set<YemeniDialectRegion>([
      'sanaani',
      'adeni',
      'taizi',
      'hadhrami',
      'yemeni_balanced',
    ]);
    const resolvedDialect: YemeniDialectRegion =
      typeof body.dialect === 'string' &&
      validDialects.has(body.dialect as YemeniDialectRegion)
        ? (body.dialect as YemeniDialectRegion)
        : dialect;

    const resolvedRate =
      typeof body.speechRate === 'number' && Number.isFinite(body.speechRate)
        ? Math.min(1.35, Math.max(0.7, Number(body.speechRate.toFixed(2))))
        : persona.speechRate ?? 1.0;

    const ttsText =
      formatReplyForVoiceSpeech(rawText, resolvedDialect, 640) || rawText;

    const cloudCacheKey = `cloud|${ttsText}`;
    const cachedCloud = getCachedServerTts(cloudCacheKey);
    if (cachedCloud) {
      res.json({
        audioBase64: cachedCloud.clips[0],
        clips: cachedCloud.clips,
        mimeType: cachedCloud.mimeType,
        engine: 'arabic_cloud_tts',
        voiceName: persona.voiceName,
        dialect: resolvedDialect,
        personaName: persona.name,
        speechRate: resolvedRate,
        cached: true,
      });
      return;
    }

    try {
      const clips = await synthesizeArabicCloudSpeech(ttsText);
      if (clips.length === 0) {
        res.status(400).json({
          error: 'النص المطلوب نطقه غير صالح.',
        });
        return;
      }

      setCachedServerTts(cloudCacheKey, {
        clips,
        mimeType: 'audio/mpeg',
        engine: 'arabic_cloud_tts',
      });
      res.json({
        audioBase64: clips[0],
        clips,
        mimeType: 'audio/mpeg',
        engine: 'arabic_cloud_tts',
        voiceName: persona.voiceName,
        dialect: resolvedDialect,
        personaName: persona.name,
        speechRate: resolvedRate,
      });
    } catch (err) {
      res.status(502).json({
        error:
          'تعذر توليد النطق العربي من محرك الصوت السحابي حالياً، يرجى إعادة المحاولة.',
        details: err instanceof Error ? err.message : undefined,
      });
    }
  });

  app.post('/api/ai/assistant', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    if (!checkRateLimit(req, res, 'ai-assistant', 25, 60_000, actor.id)) {
      return;
    }

    const body = (req.body || {}) as {
      mode?: string;
      prompt?: string;
      budget?: number;
      storeId?: string;
      productTitle?: string;
      category?: string;
      activeScreen?: string;
      personaId?: string;
      history?: unknown;
      imageBase64?: unknown;
      imageMimeType?: unknown;
      interfaceDomain?: string;
      matchAllDomains?: boolean;
    };

    const { settings: aiSettings, persona: activePersona, dialect: activeDialect } =
      resolveActiveAiPersona(
        db.config?.aiAssistantSettings,
        typeof body.personaId === 'string'
          ? sanitizeAiPromptText(body.personaId, 64)
          : undefined
      );

    if (
      !aiSettings.enabled &&
      actor.role !== 'admin' &&
      actor.role !== 'staff'
    ) {
      res.status(403).json({
        error: 'خدمة المساعد الذكي متوقفة مؤقتاً من لوحة تحكم الإدارة.',
      });
      return;
    }

    const mode: AiAssistantMode = VALID_MODES.has(body.mode as AiAssistantMode)
      ? (body.mode as AiAssistantMode)
      : 'customer_chat';

    const hasImageInput =
      body.imageBase64 !== undefined || body.imageMimeType !== undefined;
    let imageAttachment: { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string } | undefined;
    if (hasImageInput) {
      const checked = validateAiImageAttachment(body.imageMimeType, body.imageBase64);
      if (!checked.valid) {
        res.status(400).json({ error: checked.error });
        return;
      }
      imageAttachment = checked.attachment;
    }

    let cleanPrompt = sanitizeAiPromptText(body.prompt, 2500);
    if (cleanPrompt.length < 2) {
      if (imageAttachment) {
        cleanPrompt =
          mode === 'merchant_assist'
            ? 'حلل صورة المنتج المرفقة واكتب عنواناً ووصفاً تسويقياً وعرضاً ترويجياً احترافياً بالريال اليمني.'
            : 'حلل هذه الصورة واقترح أقرب المنتجات أو المتاجر أو الخدمات المطابقة في كنز اليمن.';
      } else {
        res.status(400).json({
          error: 'يرجى كتابة سؤال أو وصف واضح للمساعد الذكي.',
        });
        return;
      }
    }

    if (mode === 'merchant_assist') {
      const canMerchantAssist =
        actor.role === 'merchant' ||
        actor.role === 'craftsman' ||
        actor.role === 'admin' ||
        actor.role === 'staff';
      if (!canMerchantAssist) {
        res.status(403).json({
          error:
            'أداة صياغة العروض والأوصاف الذكية مخصصة للتجار والحرفيين والإدارة.',
        });
        return;
      }
    }

    const validDomains = new Set<AiInterfaceDomain>([
      'storefront',
      'merchant_catalog',
      'craftsman_services',
      'business_erp',
      'media_studio',
      'admin_ops',
    ]);
    const cleanScreen = sanitizePlainText(body.activeScreen, 50);
    const interfaceDomain: AiInterfaceDomain =
      typeof body.interfaceDomain === 'string' &&
      validDomains.has(body.interfaceDomain as AiInterfaceDomain)
        ? (body.interfaceDomain as AiInterfaceDomain)
        : mapScreenToAiInterfaceDomain(cleanScreen);

    const privateAiState = resolveEffectivePrivateAiState({
      config: db.config,
      dbSecret: db.privateAiSecret,
    });
    const routingDecision = resolveRoutingDecisionForDomain({
      state: privateAiState,
      domain: interfaceDomain,
    });

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (routingDecision.requirePrivateOnly && !routingDecision.privateConfigured) {
      res.status(503).json({
        error:
          'تم ضبط هذه الواجهة للعمل عبر النموذج الذكي الخاص فقط، لكن إعدادات النموذج الخاص غير مكتملة أو غير مفعلة.',
        aiConfigured: false,
      });
      return;
    }
    if (!routingDecision.useSovereignLocal && !routingDecision.usePrivateModel && !apiKey) {
      res.status(503).json({
        error:
          'خدمة المساعد الذكي (Gemini AI) غير مفعّلة على الخادم حالياً لعدم ضبط مفتاح GEMINI_API_KEY.',
        aiConfigured: false,
      });
      return;
    }

    const budgetNum =
      typeof body.budget === 'number' &&
      Number.isFinite(body.budget) &&
      body.budget > 0
        ? Math.round(body.budget)
        : undefined;
    const cleanTitle = sanitizePlainText(body.productTitle, 140);
    const cleanCategory = sanitizePlainText(body.category, 80);
    const conversationHistory = sanitizeAiConversationHistory(body.history, 8);

    const catalogContext = buildCatalogSummaryForAi({
      stores: db.stores,
      products: db.products,
      realEstateAds: db.realEstateAds || [],
      harajListings: db.harajListings || [],
      maxPerGroup: 14,
    });
    const operationalContext = buildRoleAwareOperationalContext(
      db,
      actor,
      cleanScreen
    );
    const activeCurrencies = sanitizeCurrencyConfig(
      db.config?.currencyConfig,
      DEFAULT_CURRENCY_CONFIG
    );
    const sovereignKnowledge = findTopSovereignKnowledgeContext({
      entries: db.sovereignTrainingEntries || [],
      domain: interfaceDomain,
      prompt: cleanPrompt,
      limit: 3,
    });

    const dialectMeta = YEMENI_DIALECT_LABELS[activeDialect];
    const systemInstruction = [
      `أنت «${activePersona.name}» (${activePersona.roleTitle}) — المساعد الذكي الرسمي لمنصة «كنز اليمن» (Kanz Al-Yemen).`,
      `نطاق الواجهة النشطة: ${interfaceDomain}`,
      dialectMeta.promptRule,
      activePersona.systemPromptAddon,
      'التزم بالوضوح والاحترام والأرقام الدقيقة بالريال اليمني (ر.ي) مع إمكانية التحويل الفوري للريال السعودي والدولار الأمريكي، واجعل جملك طبيعية وسلسة ومناسبة للنطق الصوتي عبر مكتبة Lahgtna-OmniVoice.',
      'لديك أدوات حية (Function Calling) للبحث في السوق وفحص الطلبات والضمان وفحص المحافظ والمخزون؛ استخدمها عند الحاجة لبيانات أدق من الكتالوج المختصر.',
      'عند إرفاق صورة، حلل محتوى الصورة بدقة: للعملاء رشّح أقرب السلع/الخدمات من الكتالوج، وللتجار صُغ عنواناً ووصفاً وعرضاً ترويجياً جاهزاً.',
      'يجب أن يكون ردك النهائي بصيغة JSON صالحة فقط بدون أي نص خارج JSON، وفق الهيكل التالي:',
      '{',
      '  "reply": "إجابة نصية واضحة ومفيدة ومباشرة للمستخدم باللهجة اليمنية المختارة",',
      '  "matches": [',
      '    { "kind": "product|store|real_estate|haraj", "id": "معرّف من الكتالوج", "title": "الاسم", "subtitle": "السعر والمحافظة", "price": 0, "reason": "سبب الترشيح" }',
      '  ],',
      '  "suggestedActions": [',
      '    { "type": "navigate|inspect_order|apply_merchant_draft", "label": "اسم زر قصير", "section": "storefront|transport|haraj|real_estate|tracking|driver|craftsman|merchant|business|admin", "orderId": "معرف الطلب إن وجد" }',
      '  ],',
      '  "followUpChips": ["سؤال متابعة مقترح 1", "سؤال متابعة مقترح 2"],',
      '  "generatedTitle": "عنوان تسويقي قصير اختياري",',
      '  "generatedDescription": "وصف تسويقي احترافي جاهز للنسخ (عند طلب التاجر/الحرفي فقط أو اختياري)",',
      '  "promoOfferText": "نص عرض ترويجي جذاب قصير (اختياري)"',
      '}',
      'التزم فقط بالمعرفات الحقيقية الموجودة في الكتالوج أو نتائج الأدوات ولا تخترع أرقاماً أو معرفات وهمية.',
    ].join('\n');

    const userMessageText = [
      `الوضع المطلوب: ${mode}`,
      `نطاق الواجهة: ${interfaceDomain}`,
      `المستخدم: ${actor.name} · الدور: ${actor.role} (${actor.governorate} - ${actor.district})`,
      budgetNum ? `الميزانية التقريبية: ${budgetNum} ر.ي` : '',
      cleanTitle ? `اسم المنتج/الخدمة: ${cleanTitle}` : '',
      cleanCategory ? `التصنيف: ${cleanCategory}` : '',
      imageAttachment ? 'ملاحظة: أرفق المستخدم صورة لتحليلها بصرياً.' : '',
      `استفسار المستخدم: ${cleanPrompt}`,
      '',
      'السياق التشغيلي المصرح للمستخدم:',
      JSON.stringify(operationalContext),
      '',
      'إعدادات العملات وأسعار الصرف الحية:',
      JSON.stringify({
        enabledCurrencies: activeCurrencies.enabledCurrencies,
        defaultDisplayCurrency: activeCurrencies.defaultDisplayCurrency,
        ratesToBaseYer: activeCurrencies.ratesToBaseYer,
      }),
      sovereignKnowledge.length > 0 ? '\nقواعد المعرفة ذات الصلة من قاعدة الذكاء الاصطناعي:' : '',
      sovereignKnowledge.length > 0 ? JSON.stringify(sovereignKnowledge) : '',
      '',
      'ملخص الكتالوج الحي في كنز اليمن:',
      JSON.stringify(catalogContext),
    ]
      .filter(Boolean)
      .join('\n');

    if (routingDecision.useSovereignLocal) {
      const canTestAllDomains =
        Boolean(body.matchAllDomains) &&
        (actor.role === 'admin' ||
          actor.role === 'staff' ||
          hasPermission(actor, 'admin_dashboard'));
      const communitySnapshot = getCommunitySnapshot
        ? await getCommunitySnapshot().catch(() => ({ facilities: [], jobs: [] }))
        : undefined;
      const sovRes = runSovereignLocalAssistant({
        db,
        actor,
        interfaceDomain,
        mode,
        prompt: cleanPrompt,
        productTitle: cleanTitle || undefined,
        category: cleanCategory || undefined,
        budget: budgetNum,
        activeScreen: cleanScreen,
        dialect: activeDialect,
        personaName: activePersona.name,
        hasImageAttachment: Boolean(imageAttachment),
        matchAllDomains: canTestAllDomains,
        communitySnapshot,
      });
      // Automatically record low-confidence queries so Admin can close knowledge gaps
      if (
        !sovRes.matchedRule &&
        (sovRes.confidencePercent ?? 0) < 40 &&
        interfaceDomain === 'storefront' &&
        mode === 'customer_chat' &&
        cleanPrompt.length >= 6
      ) {
        recordSovereignKnowledgeGap({
          query: cleanPrompt,
          domain: interfaceDomain,
          source: 'low_confidence',
          confidencePercent: sovRes.confidencePercent ?? 0,
          replyPreview: sovRes.reply.slice(0, 200),
        });
      }
      appendAudit(
        actor.name,
        actor.role,
        `استخدام النموذج السيادي المستقل (${interfaceDomain} · ${mode})`,
        cleanPrompt.slice(0, 80),
        'info'
      );
      res.json(sovRes);
      return;
    }

    if (routingDecision.usePrivateModel) {
      try {
        const privRes = await invokePrivateAiChat({
          state: privateAiState,
          systemInstruction,
          userMessage: userMessageText,
          history: conversationHistory,
          imageAttachment,
        });
        const parsedPrivate = parseAiAssistantJson(privRes.rawText);
        appendAudit(
          actor.name,
          actor.role,
          `استخدام النموذج الخاص (${interfaceDomain} · ${mode})`,
          cleanPrompt.slice(0, 80),
          'info'
        );
        res.json({
          mode,
          model: privRes.modelId,
          engineUsed: 'private_ai_model',
          interfaceDomain,
          ...parsedPrivate,
          spokenReply: formatReplyForVoiceSpeech(parsedPrivate.reply, activeDialect, 580),
        });
        return;
      } catch (privateErr) {
        if (routingDecision.requirePrivateOnly || !apiKey) {
          res.status(502).json({
            error:
              privateErr instanceof Error
                ? privateErr.message
                : 'تعذر الاستجابة من النموذج الذكي الخاص.',
          });
          return;
        }
      }
    }

    try {
      const ai = new GoogleGenAI({
        apiKey: apiKey || '',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const modelName = resolveGeminiModel();

      const currentParts: Part[] = [{ text: userMessageText }];
      if (imageAttachment) {
        currentParts.push({
          inlineData: {
            mimeType: imageAttachment.mimeType,
            data: imageAttachment.data,
          },
        });
      }

      const contents: Content[] = [
        ...conversationHistory.map((turn) => ({
          role: turn.role,
          parts: [{ text: turn.text }],
        })),
        {
          role: 'user',
          parts: currentParts,
        },
      ];

      let response = await ai.models.generateContent({
        model: modelName,
        contents,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          tools: [{ functionDeclarations: COMPANION_TOOL_DECLARATIONS }],
        },
      });

      for (let round = 0; round < 3; round += 1) {
        const calls = response.functionCalls;
        if (!calls || calls.length === 0) break;

        const modelContent = response.candidates?.[0]?.content;
        if (modelContent) {
          contents.push(modelContent);
        } else {
          contents.push({
            role: 'model',
            parts: calls.map((call) => ({ functionCall: call })),
          });
        }

        const functionResponseParts: Part[] = calls.map((call) => {
          const toolName = call.name || 'check_wallet_and_credit_health';
          const toolArgs = (call.args || {}) as Record<string, unknown>;
          const toolResult = executeToolCall(
            toolName,
            toolArgs,
            db,
            actor,
            cleanScreen
          );
          return {
            functionResponse: {
              name: toolName,
              response: { result: toolResult },
            },
          };
        });

        contents.push({
          role: 'user',
          parts: functionResponseParts,
        });

        response = await ai.models.generateContent({
          model: modelName,
          contents,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            tools: [{ functionDeclarations: COMPANION_TOOL_DECLARATIONS }],
          },
        });
      }

      const rawText = response.text || '';
      const parsed = parseAiAssistantJson(rawText);

      appendAudit(
        actor.name,
        actor.role,
        `استخدام رفيق كنز الذكي (${mode})`,
        cleanPrompt.slice(0, 80),
        'info'
      );

      res.json({
        mode,
        model: modelName,
        engineUsed: 'gemini_cloud',
        interfaceDomain,
        ...parsed,
        spokenReply: formatReplyForVoiceSpeech(parsed.reply, activeDialect, 580),
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({
        error: mapped.message,
      });
    }
  });

  app.post('/api/ai/generate-product-image', async (req, res) => {
    const actor = requireMerchantOrAdminMediaActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res, 'ai_product_image', 12, 60_000, actor.id)) {
      return;
    }

    const validation = validateProductAiMediaInput(req.body || {});
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    try {
      const refImage = resolveStoredReferenceImage(validation.data);
      const prompt = buildProductAdImagePrompt(
        validation.data,
        Boolean(refImage)
      );

      const privateAiState = resolveEffectivePrivateAiState({
        config: db.config,
        dbSecret: db.privateAiSecret,
      });
      const mediaRouting = resolveRoutingDecisionForDomain({
        state: privateAiState,
        domain: 'media_studio',
      });

      let generated: { bytes: Buffer; mimeType: string; model: string };
      let engineUsed: 'sovereign_local' | 'private_ai_model' | 'gemini_cloud' = 'gemini_cloud';

      if (!mediaGenerator && mediaRouting.useSovereignLocal) {
        generated = await generateSovereignAdPoster({
          title: validation.data.title,
          description: validation.data.description,
          category: validation.data.category,
          price: validation.data.price,
          stylePreset: validation.data.stylePreset,
          aspectRatio: validation.data.aspectRatio,
          referenceImage: refImage,
        });
        engineUsed = 'sovereign_local';
      } else if (
        mediaRouting.usePrivateModel &&
        privateAiState.publicConfig.imageEndpointPath
      ) {
        try {
          generated = await invokePrivateAiMediaImage({
            state: privateAiState,
            prompt,
            aspectRatio: validation.data.aspectRatio,
          });
          engineUsed = 'private_ai_model';
        } catch (privImgErr) {
          if (mediaRouting.requirePrivateOnly) {
            throw privImgErr;
          }
          generated = await activeMediaGenerator.generateProductImage({
            input: validation.data,
            prompt,
            referenceImage: refImage,
          });
        }
      } else {
        if (mediaRouting.requirePrivateOnly) {
          res.status(503).json({
            error:
              'تم تقييد الاستوديو الإبداعي بالنموذج الخاص فقط، لكن مسار توليد الصور (Image Endpoint Path) غير مضبوط في إعدادات النموذج الخاص.',
          });
          return;
        }
        generated = await activeMediaGenerator.generateProductImage({
          input: validation.data,
          prompt,
          referenceImage: refImage,
        });
      }

      const saved = persistGeneratedMediaFile(
        generated.bytes,
        generated.mimeType,
        'img'
      );

      appendAudit(
        actor.name,
        actor.role,
        'توليد صورة إعلانية بالذكاء الاصطناعي',
        validation.data.title.slice(0, 80),
        'info'
      );

      res.json({
        success: true,
        imageUrl: saved.url,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        model: generated.model,
        engineUsed,
        aspectRatio: validation.data.aspectRatio,
        imageQuality: validation.data.imageQuality,
        stylePreset: validation.data.stylePreset,
        usedReferenceImage: Boolean(refImage),
      });
    } catch (err) {
      const mapped = mapAiMediaError(err);
      res.status(mapped.status).json({
        error: mapped.message,
        code: mapped.code,
      });
    }
  });

  app.post('/api/ai/generate-product-video', async (req, res) => {
    const actor = requireMerchantOrAdminMediaActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res, 'ai_product_video', 6, 60_000, actor.id)) {
      return;
    }

    const validation = validateProductAiMediaInput(req.body || {});
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    try {
      const refImage = resolveStoredReferenceImage(validation.data);
      const privateAiState = resolveEffectivePrivateAiState({
        config: db.config,
        dbSecret: db.privateAiSecret,
      });
      const mediaRouting = resolveRoutingDecisionForDomain({
        state: privateAiState,
        domain: 'media_studio',
      });

      const jobId = `vidjob-${Date.now()}-${crypto.randomBytes(5).toString('hex')}`;
      const now = Date.now();

      if (!mediaGenerator && mediaRouting.useSovereignLocal) {
        const generatedVid = await generateSovereignAdVideo({
          title: validation.data.title,
          description: validation.data.description,
          category: validation.data.category,
          price: validation.data.price,
          stylePreset: validation.data.stylePreset,
          videoAspectRatio: validation.data.videoAspectRatio,
          videoDuration: validation.data.videoDuration,
          videoResolution: validation.data.videoResolution,
          referenceImage: refImage,
        });

        const saved = persistGeneratedMediaFile(
          generatedVid.bytes,
          generatedVid.mimeType,
          'vid'
        );
        const completedJob: TrackedVideoJob = {
          jobId,
          ownerId: actor.id,
          interactionId: 'sov-video-sync',
          status: 'completed',
          model: generatedVid.model,
          title: validation.data.title,
          videoUrl: saved.url,
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
          createdAt: now,
          updatedAt: now,
        };
        videoJobs.set(jobId, completedJob);

        appendAudit(
          actor.name,
          actor.role,
          'توليد فيديو إعلاني بالنموذج السيادي المحلي',
          validation.data.title.slice(0, 80),
          'info'
        );

        res.json({
          success: true,
          jobId,
          status: 'completed',
          videoUrl: saved.url,
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
          model: generatedVid.model,
          engineUsed: 'sovereign_local',
          videoAspectRatio: validation.data.videoAspectRatio,
          videoDuration: validation.data.videoDuration,
          videoResolution: validation.data.videoResolution,
          subjectType: validation.data.subjectType,
          stylePreset: validation.data.stylePreset,
          usedReferenceImage: Boolean(refImage),
        });
        return;
      }

      const prompt = buildProductAdVideoPrompt(
        validation.data,
        Boolean(refImage)
      );
      const started = await activeMediaGenerator.startProductVideoJob({
        input: validation.data,
        prompt,
        referenceImage: refImage,
      });

      if (started.status === 'completed') {
        const saved = persistGeneratedMediaFile(
          started.bytes,
          started.mimeType,
          'vid'
        );
        const completedJob: TrackedVideoJob = {
          jobId,
          ownerId: actor.id,
          interactionId: started.interactionId,
          status: 'completed',
          model: started.model,
          title: validation.data.title,
          videoUrl: saved.url,
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
          createdAt: now,
          updatedAt: now,
        };
        videoJobs.set(jobId, completedJob);

        appendAudit(
          actor.name,
          actor.role,
          'توليد فيديو إعلاني بالذكاء الاصطناعي',
          validation.data.title.slice(0, 80),
          'info'
        );

        res.json({
          success: true,
          jobId,
          status: 'completed',
          videoUrl: saved.url,
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
          model: started.model,
          videoAspectRatio: validation.data.videoAspectRatio,
          videoDuration: validation.data.videoDuration,
          videoResolution: validation.data.videoResolution,
          subjectType: validation.data.subjectType,
          stylePreset: validation.data.stylePreset,
          usedReferenceImage: Boolean(refImage),
        });
        return;
      }

      const job: TrackedVideoJob = {
        jobId,
        ownerId: actor.id,
        interactionId: started.interactionId,
        status: 'processing',
        model: started.model,
        title: validation.data.title,
        createdAt: now,
        updatedAt: now,
      };
      videoJobs.set(jobId, job);

      res.status(202).json({
        success: true,
        jobId,
        status: 'processing',
        model: started.model,
        videoAspectRatio: validation.data.videoAspectRatio,
        videoDuration: validation.data.videoDuration,
        videoResolution: validation.data.videoResolution,
        subjectType: validation.data.subjectType,
        stylePreset: validation.data.stylePreset,
        usedReferenceImage: Boolean(refImage),
        message: `جارٍ توليد الفيديو الإعلاني (${validation.data.videoAspectRatio} · ${validation.data.videoDuration} · ${validation.data.videoResolution}) بالذكاء الاصطناعي...`,
      });
    } catch (err) {
      const mapped = mapAiMediaError(err);
      res.status(mapped.status).json({
        error: mapped.message,
        code: mapped.code,
      });
    }
  });

  app.get('/api/ai/video-jobs/:jobId', async (req, res) => {
    const actor = requireMerchantOrAdminMediaActor(req, res);
    if (!actor) return;

    const job = videoJobs.get(req.params.jobId);
    if (!job) {
      res.status(404).json({
        error: 'مهمة توليد الفيديو غير موجودة أو انتهت صلاحيتها.',
      });
      return;
    }

    if (
      job.ownerId !== actor.id &&
      actor.role !== 'admin' &&
      actor.role !== 'staff'
    ) {
      res.status(403).json({
        error: 'غير مصرح بمتابعة مهمة توليد الفيديو هذه.',
      });
      return;
    }

    if (job.status === 'completed') {
      res.json({
        success: true,
        jobId: job.jobId,
        status: 'completed',
        videoUrl: job.videoUrl,
        mimeType: job.mimeType || 'video/mp4',
        sizeBytes: job.sizeBytes,
        model: job.model,
      });
      return;
    }

    if (job.status === 'failed') {
      res.status(502).json({
        jobId: job.jobId,
        status: 'failed',
        error: job.error || 'فشل توليد الفيديو الإعلاني.',
      });
      return;
    }

    if (Date.now() - job.createdAt > 6 * 60_000) {
      job.status = 'failed';
      job.error = 'انتهت المهلة الزمنية لتوليد الفيديو الإعلاني. يرجى المحاولة مجدداً.';
      job.updatedAt = Date.now();
      res.status(504).json({
        jobId: job.jobId,
        status: 'failed',
        code: 'AI_TIMEOUT',
        error: job.error,
      });
      return;
    }

    try {
      const polled = await activeMediaGenerator.pollProductVideoJob({
        interactionId: job.interactionId,
      });

      if (polled.status === 'processing') {
        job.updatedAt = Date.now();
        res.json({
          success: true,
          jobId: job.jobId,
          status: 'processing',
          upstreamStatus: polled.upstreamStatus,
          model: job.model,
        });
        return;
      }

      if (polled.status === 'failed') {
        job.status = 'failed';
        job.error = polled.error;
        job.updatedAt = Date.now();
        res.status(502).json({
          jobId: job.jobId,
          status: 'failed',
          error: job.error,
        });
        return;
      }

      const saved = persistGeneratedMediaFile(
        polled.bytes,
        polled.mimeType,
        'vid'
      );
      job.status = 'completed';
      job.videoUrl = saved.url;
      job.mimeType = saved.mimeType;
      job.sizeBytes = saved.sizeBytes;
      job.updatedAt = Date.now();

      appendAudit(
        actor.name,
        actor.role,
        'اكتمال توليد فيديو إعلاني بالذكاء الاصطناعي',
        job.title.slice(0, 80),
        'info'
      );

      res.json({
        success: true,
        jobId: job.jobId,
        status: 'completed',
        videoUrl: saved.url,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        model: polled.model,
      });
    } catch (err) {
      const mapped = mapAiMediaError(err);
      job.status = 'failed';
      job.error = mapped.message;
      job.updatedAt = Date.now();
      res.status(mapped.status).json({
        jobId: job.jobId,
        status: 'failed',
        code: mapped.code,
        error: mapped.message,
      });
    }
  });

  app.get('/api/dev-notes', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const isAdminOrStaff =
      actor.role === 'admin' ||
      actor.role === 'staff' ||
      hasPermission(actor, 'admin_dashboard');

    const status = typeof req.query.status === 'string' && req.query.status !== 'all'
      ? (req.query.status as DevNoteStatus)
      : undefined;
    const category = typeof req.query.category === 'string' && req.query.category !== 'all'
      ? (req.query.category as DevNoteCategory)
      : undefined;
    const priority = typeof req.query.priority === 'string' && req.query.priority !== 'all'
      ? (req.query.priority as DevNotePriority)
      : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;

    const notes = listDevNotes({
      authorId: isAdminOrStaff ? undefined : actor.id,
      status,
      category,
      priority,
      search,
    });
    const summary = getDevNotesSummary(isAdminOrStaff ? undefined : actor.id);
    res.json({ notes, summary, canManageAll: isAdminOrStaff });
  });

  app.post('/api/dev-notes', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res, 'dev-note-create', 25, 60_000, actor.id)) {
      return;
    }
    const created = createDevNote({
      input: req.body,
      authorId: actor.id,
      authorName: actor.name,
      authorRole: actor.role,
    });
    if (!created.ok) {
      res.status(400).json({ error: created.error });
      return;
    }
    appendAudit(
      actor.name,
      actor.role,
      `تسجيل ملاحظة تطوير: ${created.note.title.slice(0, 60)}`,
      created.note.category,
      'info'
    );
    const isAdminOrStaff =
      actor.role === 'admin' ||
      actor.role === 'staff' ||
      hasPermission(actor, 'admin_dashboard');
    res.status(201).json({
      note: created.note,
      notes: isAdminOrStaff ? created.notes : listDevNotes({ authorId: actor.id }),
      summary: getDevNotesSummary(isAdminOrStaff ? undefined : actor.id),
    });
  });

  app.patch('/api/dev-notes/:id', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      actor.role !== 'staff' &&
      !hasPermission(actor, 'admin_dashboard')
    ) {
      res.status(403).json({ error: 'تحديث حالة ملاحظات التطوير مخصص لمدير النظام والموظفين المخوّلين فقط.' });
      return;
    }
    const id = sanitizePlainText(String(req.params.id || ''), 80);
    const result = updateDevNote(id, req.body);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    appendAudit(
      actor.name,
      actor.role,
      `تحديث ملاحظة تطوير: ${result.note.title.slice(0, 50)} -> ${result.note.status}`,
      result.note.id,
      'info'
    );
    res.json({ note: result.note, notes: result.notes, summary: result.summary });
  });

  app.delete('/api/dev-notes/:id', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      actor.role !== 'staff' &&
      !hasPermission(actor, 'admin_dashboard')
    ) {
      res.status(403).json({ error: 'حذف ملاحظات التطوير مخصص لمدير النظام فقط.' });
      return;
    }
    const id = sanitizePlainText(String(req.params.id || ''), 80);
    const result = deleteDevNote(id);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    appendAudit(
      actor.name,
      actor.role,
      `حذف ملاحظة تطوير (${id})`,
      id,
      'info'
    );
    res.json({ ok: true, notes: result.notes, summary: result.summary });
  });

  app.get('/api/media/generated/:filename', (req, res) => {
    const { filename } = req.params;
    if (!isValidGeneratedMediaFilename(filename)) {
      res.status(400).json({ error: 'اسم ملف الوسائط غير صالح.' });
      return;
    }

    const filePath = path.resolve(resolvedMediaDir, filename);
    if (!filePath.startsWith(resolvedMediaDir + path.sep)) {
      res.status(403).json({ error: 'مسار غير مصرح به.' });
      return;
    }

    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'ملف الوسائط غير موجود.' });
      return;
    }

    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size === 0) {
      res.status(404).json({ error: 'ملف الوسائط غير صالح.' });
      return;
    }

    const contentType = mimeTypeFromFilename(filename);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const rangeHeader = req.headers.range;
    if (rangeHeader && typeof rangeHeader === 'string') {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
        return;
      }
      const start = match[1] ? Number.parseInt(match[1], 10) : 0;
      const end = match[2]
        ? Math.min(stat.size - 1, Number.parseInt(match[2], 10))
        : stat.size - 1;
      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        end < start ||
        start >= stat.size
      ) {
        res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
        return;
      }
      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', String(chunkSize));
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(stat.size));
    fs.createReadStream(filePath).pipe(res);
  });
}

