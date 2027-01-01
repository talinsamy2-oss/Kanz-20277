import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import pkg from 'pg';
const { Pool } = pkg;
import { YEMEN_GOVERNORATES } from '../src/data/yemenLocations';
import {
  isVariantAvailable,
  normalizeProductVariants,
  resolveProductVariant,
} from '../src/utils/productVariants';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_BARCODE_CATALOG,
  INITIAL_CATEGORIES,
  INITIAL_CHAT_MESSAGES,
  INITIAL_COMMISSION_CONFIG,
  INITIAL_CRAFT_QUOTES,
  INITIAL_DIRECT_TRANSPORT_REQUESTS,
  INITIAL_FAVORITE_STORES,
  INITIAL_HARAJ_LISTINGS,
  INITIAL_HARAJ_MESSAGES,
  INITIAL_HARAJ_REPORTS,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_REAL_ESTATE_ADS,
  INITIAL_SECURITY_AUDIT_LOGS,
  INITIAL_STORES,
  INITIAL_TRANSACTIONS,
  INITIAL_TRANSPORT_BIDS,
  INITIAL_USERS,
} from '../src/data/seedData';
import type {
  BarcodeCatalogItem,
  BusinessAuditEntry,
  BusinessContact,
  BusinessExpense,
  BusinessInvoice,
  BusinessOffer,
  ChatMessage,
  CommissionConfig,
  ContentReport,
  CraftQuote,
  CraftQuoteStatus,
  CustomerTrustScore,
  DirectTransportRequest,
  DriverWallet,
  FavoriteStore,
  HarajListing,
  HarajMessage,
  HarajReport,
  NotificationEventType,
  NotificationSection,
  OrderStatus,
  OtpDeliveryMode,
  OtpGatewaySettings,
  PendingWhatsappOtp,
  PermissionKey,
  PlatformCategory,
  PlatformDocumentDispatch,
  PlatformOrder,
  PlatformPushSubscription,
  PlatformUser,
  ProductItem,
  QuickReview,
  RealEstateAd,
  RealtimeNotification,
  SecurityAuditLog,
  StockMovement,
  StocktakeSession,
  StorageRequest,
  StorageRequestPriority,
  StorageRequestStatus,
  StorageRequestType,
  StoreAccount,
  StoreAccountEntry,
  StoreMember,
  StoreVendor,
  SupportedCurrencyCode,
  TransportDriverBid,
  TransportVehicleType,
  UserNotificationPreferences,
  UserRole,
  WalletProvider,
  WalletTransaction,
  WholesaleListing,
  WholesaleOrder,
  WholesaleOrderMessage,
  YemenGovernorate,
} from '../src/types/platform';
import {
  registerDynamicSovereignSynonyms,
  type SovereignTrainingEntry,
} from '../src/lib/ai/sovereignNlpCore';
import {
  BUILTIN_PRONUNCIATION_RULES,
  BUILTIN_SYNONYM_GROUPS,
  BUILTIN_VOICE_SCRIPTS,
  DEFAULT_GEMINI_MENTOR_STATE,
  mergePronunciationRules,
  mergeSynonymGroups,
  mergeVoiceScripts,
  sanitizeGeminiMentorState,
  syncRuntimeSpeechLexicon,
  type GeminiMentorState,
  type SovereignPronunciationRule,
  type SovereignSynonymGroup,
  type SovereignVoiceScriptEntry,
} from '../src/lib/ai/sovereignSpeechLexicon';
import {
  buildComprehensiveTrainingEntries,
  mergeSovereignTrainingPack,
} from '../src/lib/ai/sovereignTrainingPacks';
import { createDefaultInterfaceRouting } from '../src/lib/ai/privateModelCore';
import { DEFAULT_VEHICLE_MULTIPLIERS } from '../src/utils/transportHarajEngine';
import {
  resolveStoreType,
  sanitizeStoreStyleInput,
} from '../src/utils/storeThemeEngine';
import {
  buildAdminWhatsappReplyUrl,
  buildWhatsappChallengeUrl,
  calculateDeliveryFee,
  calculateOrderFinancials,
  canTransitionOrderStatus,
  isStorePickupOrder,
  isValidYemeniMobile,
  normalizeYemeniPhone,
} from '../src/utils/commissionEngine';
import {
  ALL_PERMISSIONS,
  findUserByIdentifier,
  getDefaultPermissionsForRole,
  getEffectivePermissions,
  getVisibleOrdersForUser,
  hasPermission,
} from '../src/utils/permissions';
import {
  ROLE_ORDER,
  mergeMissingBaselinePermissions,
  sanitizePermissionList,
} from '../src/utils/roleArchitecture';
import {
  lookupBarcodeInCatalog,
  normalizeBarcode,
  upsertBarcodeCatalogItem,
  validateDriverRegistrationDocs,
} from '../src/utils/catalogBarcode';
import {
  getFacilityTypeForMedicalRole,
  isMedicalRole,
  sanitizeMedicalDocs,
  shouldCreateMarketplaceStoreForMedicalRole,
  validateMedicalRegistrationDocs,
} from '../src/utils/medicalSubscriptionEngine';
import {
  isValidOptionalEmail,
  parseCommaSeparatedSpecialties,
  sanitizeMerchantStoreType,
  sanitizeOptionalInt,
  sanitizeOptionalPhotoDataUrl,
  sanitizeRegistrationText,
} from '../src/utils/registrationValidation';
import {
  buildOrderRouteCoordinates,
  computeDriverTier,
  computeLiveDriverProgressAndRemainingKm,
  confirmDeliveryWithEscrowRelease,
  confirmPickupWithCustodyTransfer,
  distributeDriverRemittedSettlement,
  evaluateCustomerCodEligibility,
  generateSecurityPin,
  getTransactionsForUser,
  openOrderDispute,
  refundCancelledOrder,
  resolveOrderDispute,
  resolveOrderEscrowStage,
  settleOrderTransfer,
  validateDriverBalanceForOrder,
  validateDriverCodCreditLimit,
  verifyIncomingEscrowPayment,
} from '../src/utils/accountingEngine';
import {
  createDoorstepQrPayload,
  getWalletWebhookSecret,
  normalizeYemeniWalletProvider,
  verifyYemeniWalletWebhookSignature,
} from './yemeniWallets';
import { isValidGeoCoordinate } from '../src/utils/authPersistence';
import {
  KANZ_APK_PACKAGE_ID,
  KANZ_APK_VERSION,
  isValidApkDownloadUrl,
  isValidApkMagicHeader,
  normalizeApkDownloadUrl,
  resolveApkDownloadState,
} from '../src/utils/apkHelper';
import {
  findDuplicateTransferReference,
  getActivePaymentMethods,
  mergePaymentMethods,
  sanitizePaymentMethodForPublic,
  validatePaymentMethodInput,
  validateRealTransferReference,
} from '../src/utils/paymentMethodsEngine';
import {
  BREACHED_WEAK_PASSWORDS,
  SessionManager,
  SlidingWindowRateLimiter,
  clearSessionCookie,
  extractBearerOrCookieToken,
  generateChallengeId,
  generateOtpCode,
  hashOtpCode,
  hashPassword,
  hashPasswordAsync,
  sanitizeInputDeep,
  sanitizePlainText,
  setSessionCookie,
  validateMoneyAmount,
  validateStrongPassword,
  verifyFirebaseIdTokenServer,
  verifyMetaWebhookSignature,
  verifyOtpCodeHash,
  verifyPassword,
  verifyPasswordAsync,
} from './security';
import {
  buildIdIndex,
  escapeSqlComment,
  escapeSqlIdentifier,
  escapeSqlLiteral,
  isAllowedMutationOrigin,
  resolveSafeBackupPath,
  tailLinesFromFile,
  validateSqlRestoreScript,
} from './hardening';
import {
  buildAdminOtpCodeReplyUrl,
  buildTelegramBotStartUrl,
  dispatchFreeOtpNotification,
  dispatchOrderOtpNotification,
  doesFirebasePhoneMatchYemeniPhone,
  getFreeOtpProviderStatus,
  getOtpGatewayAdminSummary,
  isAutomatedWhatsappDelivery,
  mergeOtpEnv,
  sendTelegramBotMessage,
  validateFreeGatewayUrl,
} from './otpProviders';

import {
  hydrateItemCategories,
  normalizeCategoryText,
  sortCategories,
  validateCategoryPayload,
} from '../src/utils/categoryEngine';
import {
  buildCraftQuoteOrderDraft,
  canTransitionCraftQuoteStatus,
  validateCraftQuoteRequest,
} from '../src/utils/craftEngine';
import {
  DEFAULT_STORE_BUSINESS_SETTINGS,
  applyStockMovementToProduct,
  evaluateOfferEffectiveStatus,
  hasStorePermission,
} from '../src/utils/businessEngine';
import {
  ensureStoreBusinessDefaults,
  getAccessibleBusinessStores,
  registerBusinessRoutes,
} from './businessRoutes';
import { registerTransportHarajRoutes } from './transportHarajRoutes';
import { registerRealEstateRoutes } from './realEstateRoutes';
import { registerAiRoutes } from './aiRoutes';
import {
  createLiveAiUpgradeHandler,
  registerLiveAiRoutes,
} from './liveAiBridge';
import { registerVsCodroidSyncRoutes } from './vscodroidSyncRoutes';
import { registerGrowthRoutes } from './growthRoutes';
import { registerReconciliationRoutes } from './reconciliationRoutes';
import { registerAiIntelligenceRoutes } from './aiIntelligenceRoutes';
import { registerHelperCharacterRoutes } from './helperCharacterRoutes';
import { registerEngagementRoutes, recordAnalyticsEventSql } from './engagementRoutes';
import { registerModerationRoutes } from './moderationRoutes';
import { registerMediaSearchRoutes } from './mediaSearchRoutes';
import {
  canUserAccessTelehealthRoom,
  getCommunityLiveSnapshot,
  purgeExpiredJobs,
  registerCommunityHubRoutes,
  syncMedicalFacilityStatus,
  upsertMedicalEntityFacilityDraft,
} from './communityHubRoutes';
import { partitionExpiredAds } from '../src/utils/adLifecycleEngine';
import { createTelehealthUpgradeHandler } from './telehealthSignaling';
import { normalizeGeoCoords } from '../src/utils/geoLocationEngine';
import {
  DEFAULT_JOBS_SECTION_CONFIG,
  normalizeJobsSectionConfig,
} from '../src/utils/communityHubEngine';
import { registerMedicalSubscriptionRoutes } from './medicalSubscriptionRoutes';
import { globalInlineMediaStore, registerInlineMediaRoutes } from './inlineMediaOptimizer';
import {
  isUserPostingRestricted,
  screenPublishedContent,
} from './moderationService';
import {
  detectDuplicateTitleInList,
  mergeModerationSettings,
  type ContentModerationResult,
} from '../src/utils/contentModerationEngine';
import {
  isValidImagePayload,
  isValidVideoPayload,
} from '../src/utils/imageHelpers';
import {
  extensionFromMimeType,
  mimeTypeFromFilename,
} from './mediaFileHelpers';
import {
  externalizeMediaFieldToDisk,
  sanitizeSnapshotForExternalDb,
} from './externalDbMediaGuard';
import { sanitizeWhatsAppGroupUrl } from '../src/utils/whatsappCatalogImport';
import {
  DEFAULT_SITE_CONTENT,
  mergeSiteContent,
  sanitizeSafeMediaUrl,
  sanitizeSiteContentInput,
} from '../src/utils/siteContentEngine';
import {
  mergeAiAssistantSettings,
  repairAndUpgradeAiAssistantSettings,
  sanitizeAiAssistantSettingsInput,
} from '../src/utils/kanzAiHelpers';
import {
  DEFAULT_CURRENCY_CONFIG,
  convertFromBaseYer,
  convertToBaseYer,
  getCurrencyRateToBaseYer,
  normalizeCurrencyCode,
  sanitizeCurrencyConfig,
} from '../src/utils/currencyEngine';
import {
  computeReviewStats,
  hasCustomerVerifiedPurchase,
  recomputeStoreRatingFromReviews,
  sanitizeReviewInput,
} from '../src/utils/reviewsEngine';
import { toPublicPrivateAiConfig } from '../src/lib/ai/privateModelCore';
import { createPool, isSqlConfigured, resetPostgresPool } from '../src/db/index';
import { IdempotencyRegistry } from './idempotency';
import {
  buildPgSslOptions,
  inspectPemCertificateServer,
  resolveSqlCaCertificate,
} from './sqlSslServer';
import { normalizeSqlSslMode } from '../src/utils/sqlSslHelper';
import {
  isSafeHttpsUrl,
  normalizeMediaProvider,
  type MediaServerProvider,
} from '../src/utils/connectionProfileHelper';
import {
  loadPlatformStateFromSql,
  SqlStateSyncTracker,
  upsertUserByUid,
  type SqlPlatformSnapshot,
} from '../src/db/repository';
import { getWebPushPublicKey, sendWebPushNotification } from './pushNotifications';
import {
  buildNotificationDeepLinkUrl,
  createDefaultNotificationPreferences,
  mapLegacyNotificationEventType,
  migrateNotificationPreferences,
  sanitizeNotificationPreferences,
  shouldNotifyUser,
  toggleFollowedTarget,
} from '../src/utils/notificationEngine';
import {
  RevisionPayloadCache,
  applyLiteHarajProjection,
  applyLiteProductProjection,
  applyLiteRealEstateProjection,
  applyLiteStoreProjection,
  buildScopedStateResponse,
  compactPlatformDatabase,
  negotiateAndSendCachedPayload,
  parseRequestedSections,
  readSnapshotFileSync,
  resolveSectionsForUiRoute,
  writeCompressedSnapshotSync,
} from './dbPerformanceEngine';

export interface PlatformDatabase {
  users: PlatformUser[];
  categories: PlatformCategory[];
  stores: StoreVendor[];
  products: ProductItem[];
  barcodeCatalog: BarcodeCatalogItem[];
  orders: PlatformOrder[];
  craftQuotes: CraftQuote[];
  favoriteStores: FavoriteStore[];
  transactions: WalletTransaction[];
  chatMessages: ChatMessage[];
  auditLogs: SecurityAuditLog[];
  config: CommissionConfig;
  governorates: YemenGovernorate[];
  otpGatewaySettings?: OtpGatewaySettings;
  storeMembers: StoreMember[];
  stockMovements: StockMovement[];
  businessContacts: BusinessContact[];
  businessInvoices: BusinessInvoice[];
  stocktakeSessions: StocktakeSession[];
  storeAccounts: StoreAccount[];
  storeAccountEntries: StoreAccountEntry[];
  businessExpenses: BusinessExpense[];
  businessOffers: BusinessOffer[];
  wholesaleListings: WholesaleListing[];
  wholesaleOrders: WholesaleOrder[];
  wholesaleMessages: WholesaleOrderMessage[];
  businessAuditLogs: BusinessAuditEntry[];
  platformDocuments: PlatformDocumentDispatch[];
  directTransportRequests: DirectTransportRequest[];
  transportBids: TransportDriverBid[];
  harajListings: HarajListing[];
  harajMessages: HarajMessage[];
  harajReports: HarajReport[];
  contentReports: ContentReport[];
  realEstateAds: RealEstateAd[];
  driverWallets: DriverWallet[];
  customerTrustScores: CustomerTrustScore[];
  notifications: RealtimeNotification[];
  notificationPreferences: Record<string, UserNotificationPreferences>;
  sovereignTrainingEntries: SovereignTrainingEntry[];
  sovereignPronunciationRules?: SovereignPronunciationRule[];
  sovereignSynonymGroups?: SovereignSynonymGroup[];
  sovereignVoiceLibrary?: SovereignVoiceScriptEntry[];
  geminiMentorState?: GeminiMentorState;
  reviews: QuickReview[];
  storageRequests: StorageRequest[];
  privateAiSecret?: string;
}

interface OtpEntry {
  codeHash: string;
  phone: string;
  role: UserRole;
  name: string;
  purpose: 'register' | 'reset' | 'login';
  challengeId: string;
  deliveryMode: OtpDeliveryMode;
  whatsappMessageDispatched: boolean;
  whatsappDispatchedAt?: string;
  telegramChatId?: number | string;
  expiresAt: number;
  attempts: number;
  verified: boolean;
  createdAt: string;
}

export interface RealtimeBroadcastEvent {
  type: string;
  targetUserIds?: string[];
  targetRoles?: UserRole[];
  payload: unknown;
}

export interface DispatchNotificationInput {
  section: NotificationSection;
  eventType: NotificationEventType;
  title: string;
  body: string;
  priority?: RealtimeNotification['priority'];
  kind?: RealtimeNotification['kind'];
  entityType?: RealtimeNotification['entityType'];
  entityId?: string;
  storeId?: string;
  productId?: string;
  orderId?: string;
  transportId?: string;
  url?: string;
  actorUserId?: string;
  targetUserIds?: string[];
  targetRoles?: UserRole[];
  broadcastToSubscribers?: boolean;
  allowSelf?: boolean;
}

export interface CreatePlatformAppOptions {
  dbFilePath?: string;
  pushKeysFilePath?: string;
  apkPublicDir?: string;
  mediaDir?: string;
  sessionSecret?: string;
  firebaseTokenVerifier?: (idToken: string) => Promise<{
    uid: string;
    email?: string;
    email_verified?: boolean;
    phone_number?: string;
  } | null>;
  otpFetchImpl?: typeof fetch;
  disableRateLimit?: boolean;
  onRealtimeEvent?: (event: RealtimeBroadcastEvent) => void;
}

type RequestWithRawBody = express.Request & { rawBody?: Buffer };

function createInitialDb(): PlatformDatabase {
  return {
    users: structuredClone(INITIAL_USERS),
    categories: structuredClone(INITIAL_CATEGORIES),
    stores: structuredClone(INITIAL_STORES),
    products: structuredClone(INITIAL_PRODUCTS),
    barcodeCatalog: structuredClone(INITIAL_BARCODE_CATALOG),
    orders: structuredClone(INITIAL_ORDERS),
    craftQuotes: structuredClone(INITIAL_CRAFT_QUOTES),
    favoriteStores: structuredClone(INITIAL_FAVORITE_STORES),
    transactions: structuredClone(INITIAL_TRANSACTIONS),
    chatMessages: structuredClone(INITIAL_CHAT_MESSAGES),
    auditLogs: structuredClone(INITIAL_SECURITY_AUDIT_LOGS),
    config: structuredClone(INITIAL_COMMISSION_CONFIG),
    governorates: structuredClone(YEMEN_GOVERNORATES),
    storeMembers: [],
    stockMovements: [],
    businessContacts: [],
    businessInvoices: [],
    stocktakeSessions: [],
    storeAccounts: [],
    storeAccountEntries: [],
    businessExpenses: [],
    businessOffers: [],
    wholesaleListings: [],
    wholesaleOrders: [],
    wholesaleMessages: [],
    businessAuditLogs: [],
    platformDocuments: [],
    directTransportRequests: structuredClone(INITIAL_DIRECT_TRANSPORT_REQUESTS),
    transportBids: structuredClone(INITIAL_TRANSPORT_BIDS),
    harajListings: structuredClone(INITIAL_HARAJ_LISTINGS),
    harajMessages: structuredClone(INITIAL_HARAJ_MESSAGES),
    harajReports: structuredClone(INITIAL_HARAJ_REPORTS),
    contentReports: [],
    realEstateAds: structuredClone(INITIAL_REAL_ESTATE_ADS),
    driverWallets: INITIAL_USERS.filter((u) => u.role === 'driver').map((d) => ({
      driverId: d.id,
      driverName: d.name,
      driverPhone: d.phone,
      creditLimit: 50000,
      currentCashCustody: 0,
      availableEarnings: d.walletBalance || 0,
      status: 'ACTIVE' as const,
      tier: 'BRONZE' as const,
      onTimeDeliveryRate: 98,
      remittanceComplianceScore: 100,
      totalOrdersDelivered: 0,
      updatedAt: new Date().toISOString(),
    })),
    customerTrustScores: [],
    notifications: [],
    notificationPreferences: {},
    sovereignTrainingEntries: buildComprehensiveTrainingEntries(),
    sovereignPronunciationRules: structuredClone(BUILTIN_PRONUNCIATION_RULES),
    sovereignSynonymGroups: structuredClone(BUILTIN_SYNONYM_GROUPS),
    sovereignVoiceLibrary: structuredClone(BUILTIN_VOICE_SCRIPTS),
    geminiMentorState: structuredClone(DEFAULT_GEMINI_MENTOR_STATE),
    reviews: [],
    storageRequests: [],
  };
}

function saveDbAtomic(dbFile: string, database: PlatformDatabase): void {
  const dir = path.dirname(dbFile);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpFile = `${dbFile}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(database), 'utf-8');
  fs.renameSync(tmpFile, dbFile);
}

function saveDbAtomicAsync(
  dbFile: string,
  serialized: string,
  chainRef: { current: Promise<void> }
): Promise<void> {
  const task = chainRef.current.then(async () => {
    const dir = path.dirname(dbFile);
    const tmpFile = `${dbFile}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`;
    try {
      await fs.promises.mkdir(dir, { recursive: true });
      await fs.promises.writeFile(tmpFile, serialized, 'utf-8');
      await fs.promises.rename(tmpFile, dbFile);
    } catch (err: any) {
      await fs.promises.unlink(tmpFile).catch(() => {});
      if (err?.code === 'ENOENT') return;
      console.error('Async DB write failed:', err);
    }
  });
  chainRef.current = task;
  return task;
}

function healLegacyAssetUrl(
  rawUrl: string | undefined,
  hintText = ''
): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
  const trimmed = rawUrl.trim();
  if (
    trimmed.includes('akinoncloudcdn.com') &&
    trimmed.includes('_size3840_cropCenter') &&
    fs.existsSync(path.resolve(process.cwd(), 'public', 'assets', 'products', 'indomie-chicken.jpg'))
  ) {
    return '/assets/products/indomie-chicken.jpg';
  }
  if (!trimmed.startsWith('/assets/aistudio/')) return rawUrl;
  const filename = trimmed.slice('/assets/aistudio/'.length);
  if (filename === 'store_craft_janbiya_1794956828552.jpg') {
    const isHoneyOrFood =
      hintText.includes('عسل') ||
      hintText.includes('دوعني') ||
      hintText.includes('غذائ');
    return isHoneyOrFood
      ? '/src/assets/images/store_sidr_honey_1794956799738.jpg'
      : '/src/assets/images/store_tech_craft_1794956799799.jpg';
  }
  const candidate = path.resolve(process.cwd(), 'src', 'assets', 'images', filename);
  if (fs.existsSync(candidate)) {
    return `/src/assets/images/${filename}`;
  }
  return '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';
}

const LEGACY_CATEGORY_NAMES: Record<string, string[]> = {
  'cat-honey-food': ['عسل وتموينات غذائية'],
  'cat-crafts': ['حرف وصناعات تقليدية'],
  'cat-electronics': ['إلكترونيات وطاقة شمسية'],
  'cat-computers': ['كمبيوترات'],
  'cat-accessories': ['إكسسوارات'],
  'cat-mobile': ['موبايل'],
  'cat-home-kitchen': ['بيت ومطبخ'],
  'cat-kids': ['أطفال'],
  'cat-gaming': ['ألعاب كمبيوتر'],
  'cat-headphones': ['سماعات'],
  'cat-cars': ['سيارات'],
  'cat-sports': ['رياضة'],
  'cat-clothing': ['ملابس'],
  'cat-library': ['مكتبة'],
};

function migrateAndSanitizeDb(parsed: PlatformDatabase): PlatformDatabase {
  const seedById = new Map(INITIAL_CATEGORIES.map((c) => [c.id, c]));
  if (!Array.isArray(parsed.categories) || parsed.categories.length === 0) {
    parsed.categories = structuredClone(INITIAL_CATEGORIES);
  } else {
    const existingIds = new Set<string>();
    parsed.categories = parsed.categories.map((cat) => {
      existingIds.add(cat.id);
      const healed = healLegacyAssetUrl(cat.imageUrl, cat.name);
      const seedCat = seedById.get(cat.id);
      const legacyNames = LEGACY_CATEGORY_NAMES[cat.id];
      const isUntouchedLegacy =
        Boolean(seedCat) &&
        Boolean(legacyNames) &&
        legacyNames.includes(cat.name.trim());
      if (isUntouchedLegacy && seedCat) {
        return {
          ...cat,
          name: seedCat.name,
          description: seedCat.description,
          sortOrder: seedCat.sortOrder,
          imageUrl: seedCat.imageUrl || healed,
        };
      }
      if (seedCat && !healed && seedCat.imageUrl) {
        return { ...cat, imageUrl: seedCat.imageUrl };
      }
      return healed !== cat.imageUrl ? { ...cat, imageUrl: healed } : cat;
    });
    for (const seedCat of INITIAL_CATEGORIES) {
      if (!existingIds.has(seedCat.id)) {
        parsed.categories.push(structuredClone(seedCat));
        existingIds.add(seedCat.id);
      }
    }
  }
  if (!Array.isArray(parsed.barcodeCatalog) || parsed.barcodeCatalog.length === 0) {
    parsed.barcodeCatalog = structuredClone(INITIAL_BARCODE_CATALOG);
  }
  parsed.stores = (parsed.stores || []).map((s) => {
    const healedImg = healLegacyAssetUrl(s.image, `${s.name} ${s.category}`);
    const healedCover = healLegacyAssetUrl(s.coverImage, `${s.name} ${s.category}`);
    const baseStore =
      healedImg !== s.image || healedCover !== s.coverImage
        ? {
            ...s,
            ...(healedImg ? { image: healedImg } : {}),
            ...(healedCover ? { coverImage: healedCover } : {}),
          }
        : s;
    if (baseStore.categoryId) return baseStore;
    const seedMatch = INITIAL_STORES.find((ss) => ss.id === baseStore.id);
    if (seedMatch) {
      return {
        ...baseStore,
        categoryId: seedMatch.categoryId,
        subCategoryId: baseStore.subCategoryId || seedMatch.subCategoryId,
        subCategory: baseStore.subCategory || seedMatch.subCategory,
      };
    }
    const matchedMain = parsed.categories.find(
      (c) =>
        !c.parentId &&
        normalizeCategoryText(c.name) === normalizeCategoryText(baseStore.category)
    );
    return matchedMain ? { ...baseStore, categoryId: matchedMain.id } : baseStore;
  });
  parsed.products = (parsed.products || []).map((p) => {
    const seedMatch = INITIAL_PRODUCTS.find((sp) => sp.id === p.id);
    const healedProdImg = healLegacyAssetUrl(p.image, `${p.title} ${p.category}`);
    const pWithImg =
      healedProdImg && healedProdImg !== p.image ? { ...p, image: healedProdImg } : p;
    const withBarcode =
      pWithImg.barcode || !seedMatch?.barcode
        ? pWithImg
        : { ...pWithImg, barcode: seedMatch.barcode };
    const parentStore = parsed.stores.find((s) => s.id === withBarcode.storeId);
    const isSvc = Boolean(withBarcode.isService ?? parentStore?.vendorType === 'craftsman');
    const trackInventory =
      typeof withBarcode.trackInventory === 'boolean' ? withBarcode.trackInventory : !isSvc;
    const stockQty = isSvc
      ? typeof withBarcode.stockQty === 'number'
        ? Math.round(withBarcode.stockQty)
        : 0
      : typeof withBarcode.stockQty === 'number'
        ? Math.round(withBarcode.stockQty)
        : withBarcode.inStock
          ? 100
          : 0;
    const baseInv = {
      ...withBarcode,
      variants:
        Array.isArray(withBarcode.variants) && withBarcode.variants.length > 0
          ? withBarcode.variants
          : seedMatch?.variants
            ? structuredClone(seedMatch.variants)
            : undefined,
      unitConversions:
        Array.isArray(withBarcode.unitConversions) && withBarcode.unitConversions.length > 0
          ? withBarcode.unitConversions
          : seedMatch?.unitConversions
            ? structuredClone(seedMatch.unitConversions)
            : withBarcode.unitConversions,
      isService: isSvc,
      trackInventory,
      baseUnit: withBarcode.baseUnit || withBarcode.unitLabel || (isSvc ? 'خدمة' : 'قطعة'),
      stockQty,
      minStock: typeof withBarcode.minStock === 'number' ? withBarcode.minStock : 5,
    };

    if (baseInv.categoryId) return baseInv;
    if (seedMatch) {
      return {
        ...baseInv,
        categoryId: seedMatch.categoryId,
        subCategoryId: baseInv.subCategoryId || seedMatch.subCategoryId,
        subCategory: baseInv.subCategory || seedMatch.subCategory,
      };
    }
    return parentStore?.categoryId
      ? {
          ...baseInv,
          categoryId: parentStore.categoryId,
          subCategoryId: baseInv.subCategoryId || parentStore.subCategoryId,
          subCategory: baseInv.subCategory || parentStore.subCategory,
        }
      : baseInv;
  });

  if (!Array.isArray(parsed.craftQuotes)) {
    parsed.craftQuotes = structuredClone(INITIAL_CRAFT_QUOTES);
  }
  if (!Array.isArray(parsed.favoriteStores)) {
    parsed.favoriteStores = structuredClone(INITIAL_FAVORITE_STORES);
  }
  if (!Array.isArray(parsed.storeMembers)) parsed.storeMembers = [];
  if (!Array.isArray(parsed.stockMovements)) parsed.stockMovements = [];
  if (!Array.isArray(parsed.businessContacts)) parsed.businessContacts = [];
  if (!Array.isArray(parsed.businessInvoices)) parsed.businessInvoices = [];
  if (!Array.isArray(parsed.stocktakeSessions)) parsed.stocktakeSessions = [];
  if (!Array.isArray(parsed.storeAccounts)) parsed.storeAccounts = [];
  if (!Array.isArray(parsed.storeAccountEntries)) parsed.storeAccountEntries = [];
  if (!Array.isArray(parsed.businessExpenses)) parsed.businessExpenses = [];
  if (!Array.isArray(parsed.businessOffers)) parsed.businessOffers = [];
  if (!Array.isArray(parsed.wholesaleListings)) parsed.wholesaleListings = [];
  if (!Array.isArray(parsed.wholesaleOrders)) parsed.wholesaleOrders = [];
  if (!Array.isArray(parsed.wholesaleMessages)) parsed.wholesaleMessages = [];
  if (!Array.isArray(parsed.businessAuditLogs)) parsed.businessAuditLogs = [];
  if (!Array.isArray(parsed.platformDocuments)) parsed.platformDocuments = [];
  if (!Array.isArray(parsed.reviews)) parsed.reviews = [];
  if (!Array.isArray(parsed.storageRequests)) parsed.storageRequests = [];
  if (!Array.isArray(parsed.directTransportRequests)) {
    parsed.directTransportRequests = structuredClone(
      INITIAL_DIRECT_TRANSPORT_REQUESTS
    );
  }
  if (!Array.isArray(parsed.transportBids)) {
    parsed.transportBids = structuredClone(INITIAL_TRANSPORT_BIDS);
  }
  const needsHarajInitialSeed = parsed.config?.harajInitialSeeded !== true;
  if (!Array.isArray(parsed.harajListings)) {
    parsed.harajListings = structuredClone(INITIAL_HARAJ_LISTINGS);
  } else if (needsHarajInitialSeed && parsed.harajListings.length === 0) {
    parsed.harajListings = structuredClone(INITIAL_HARAJ_LISTINGS);
  }
  if (!Array.isArray(parsed.harajMessages)) {
    parsed.harajMessages = structuredClone(INITIAL_HARAJ_MESSAGES);
  }
  if (!Array.isArray(parsed.harajReports)) {
    parsed.harajReports = structuredClone(INITIAL_HARAJ_REPORTS);
  }
  if (!Array.isArray(parsed.contentReports)) {
    parsed.contentReports = [];
  }
  if (!Array.isArray(parsed.realEstateAds)) {
    parsed.realEstateAds = structuredClone(INITIAL_REAL_ESTATE_ADS);
  }
  if (!Array.isArray(parsed.driverWallets)) {
    parsed.driverWallets = [];
  }
  if (!Array.isArray(parsed.customerTrustScores)) {
    parsed.customerTrustScores = [];
  }
  if (!Array.isArray(parsed.notifications)) {
    parsed.notifications = [];
  }
  if (!parsed.notificationPreferences || typeof parsed.notificationPreferences !== 'object') {
    parsed.notificationPreferences = {};
  }
  if (
    !Array.isArray(parsed.sovereignTrainingEntries) ||
    parsed.sovereignTrainingEntries.length === 0
  ) {
    parsed.sovereignTrainingEntries = buildComprehensiveTrainingEntries();
  } else {
    parsed.sovereignTrainingEntries = mergeSovereignTrainingPack({
      existing: parsed.sovereignTrainingEntries,
      overwriteBuiltIn: false,
    }).entries;
  }
  parsed.sovereignPronunciationRules = mergePronunciationRules(
    Array.isArray(parsed.sovereignPronunciationRules)
      ? parsed.sovereignPronunciationRules
      : [],
    BUILTIN_PRONUNCIATION_RULES
  ).rules;
  parsed.sovereignSynonymGroups = mergeSynonymGroups(
    Array.isArray(parsed.sovereignSynonymGroups)
      ? parsed.sovereignSynonymGroups
      : [],
    BUILTIN_SYNONYM_GROUPS
  ).groups;
  parsed.sovereignVoiceLibrary = mergeVoiceScripts(
    Array.isArray(parsed.sovereignVoiceLibrary)
      ? parsed.sovereignVoiceLibrary
      : [],
    BUILTIN_VOICE_SCRIPTS
  ).scripts;
  parsed.geminiMentorState = sanitizeGeminiMentorState(parsed.geminiMentorState);
  for (const drv of parsed.users || []) {
    if (drv.role === 'driver' && !parsed.driverWallets.some((w) => w.driverId === drv.id)) {
      parsed.driverWallets.push({
        driverId: drv.id,
        driverName: drv.name,
        driverPhone: drv.phone,
        creditLimit: 50000,
        currentCashCustody: 0,
        availableEarnings: drv.walletBalance || 0,
        status: 'ACTIVE',
        tier: 'BRONZE',
        onTimeDeliveryRate: 98,
        remittanceComplianceScore: 100,
        totalOrdersDelivered: 0,
        updatedAt: new Date().toISOString(),
      });
    }
  }
  if (!parsed.stores.some((s) => s.id === 'st-3')) {
    const seedCraftUser = INITIAL_USERS.find((u) => u.id === 'usr-craftsman-1');
    const seedCraftStore = INITIAL_STORES.find((s) => s.id === 'st-3');
    if (seedCraftUser && !parsed.users.some((u) => u.id === seedCraftUser.id)) {
      parsed.users.push(structuredClone(seedCraftUser));
    }
    if (seedCraftStore) {
      parsed.stores.push(structuredClone(seedCraftStore));
    }
    for (const seedProd of INITIAL_PRODUCTS.filter((p) => p.storeId === 'st-3')) {
      if (!parsed.products.some((p) => p.id === seedProd.id)) {
        parsed.products.push(structuredClone(seedProd));
      }
    }
  }

  const needsMerchantCatSeed =
    parsed.config?.merchantCategoriesPermissionSeeded !== true;
  const needsTransportHarajSeed =
    parsed.config?.transportHarajPermissionSeeded !== true;
  const needsRealEstateSeed =
    parsed.config?.realEstatePermissionSeeded !== true;
  const needsGranularV2Seed =
    parsed.config?.granularPermissionsV2Seeded !== true;
  const entryPerms = {
    ...INITIAL_COMMISSION_CONFIG.roleEntryPermissions,
    ...(parsed.config?.roleEntryPermissions || {}),
  };
  if (needsMerchantCatSeed) {
    (['merchant', 'craftsman'] as const).forEach((r) => {
      const curr = entryPerms[r] || [];
      if (!curr.includes('manage_merchant_categories')) {
        entryPerms[r] = [...curr, 'manage_merchant_categories'];
      }
    });
  }
  if (needsTransportHarajSeed) {
    (['customer', 'driver', 'merchant', 'craftsman', 'admin'] as const).forEach(
      (r) => {
        const curr = entryPerms[r] || [];
        const next = [...curr];
        if (!next.includes('direct_transport')) next.push('direct_transport');
        if (!next.includes('haraj_market')) next.push('haraj_market');
        entryPerms[r] = next;
      }
    );
  }
  if (needsRealEstateSeed) {
    (['customer', 'driver', 'merchant', 'craftsman', 'admin', 'staff'] as const).forEach(
      (r) => {
        const curr = entryPerms[r] || [];
        const next = [...curr];
        if (!next.includes('real_estate_market')) next.push('real_estate_market');
        entryPerms[r] = next;
      }
    );
  }
  if (!entryPerms.craftsman?.includes('craftsman_portal')) {
    entryPerms.craftsman = [
      ...(entryPerms.craftsman || []),
      'craftsman_portal',
    ];
  }
  if (!entryPerms.doctor?.includes('doctor_portal')) {
    entryPerms.doctor = [
      ...(entryPerms.doctor || getDefaultPermissionsForRole('doctor')),
    ];
    if (!entryPerms.doctor.includes('doctor_portal')) {
      entryPerms.doctor.push('doctor_portal');
    }
  }
  const V2_GRANULAR_KEYS: PermissionKey[] = [
    'healthcare_directory',
    'jobs_board',
    'jobs_post',
    'business_erp',
    'manage_moderation',
    'manage_ai_settings',
    'doctor_portal',
  ];
  for (const r of ROLE_ORDER) {
    entryPerms[r] = needsGranularV2Seed
      ? mergeMissingBaselinePermissions(entryPerms[r], r, V2_GRANULAR_KEYS)
      : sanitizePermissionList(entryPerms[r]);
    if (entryPerms[r]!.length === 0) {
      entryPerms[r] = getDefaultPermissionsForRole(r);
    }
  }
  if (needsGranularV2Seed) {
    parsed.users.forEach((u) => {
      if (u.role === 'admin') {
        u.permissions = [...ALL_PERMISSIONS];
      } else {
        u.permissions = mergeMissingBaselinePermissions(
          u.permissions,
          u.role,
          V2_GRANULAR_KEYS
        );
      }
    });
  }
  const defaultMultipliers: Record<TransportVehicleType, number> =
    INITIAL_COMMISSION_CONFIG.transportVehicleMultipliers ||
    DEFAULT_VEHICLE_MULTIPLIERS;
  parsed.config = {
    ...INITIAL_COMMISSION_CONFIG,
    ...(parsed.config || {}),
    realEstateListingFee:
      typeof parsed.config?.realEstateListingFee === 'number'
        ? parsed.config.realEstateListingFee
        : 3000,
    realEstateAdDurationDays:
      typeof parsed.config?.realEstateAdDurationDays === 'number'
        ? parsed.config.realEstateAdDurationDays
        : 30,
    jobsConfig: normalizeJobsSectionConfig(
      parsed.config?.jobsConfig || DEFAULT_JOBS_SECTION_CONFIG
    ),
    transportVehicleMultipliers: {
      ...defaultMultipliers,
      ...(parsed.config?.transportVehicleMultipliers || {}),
    },
    roleEntryPermissions: entryPerms,
    merchantCategoriesPermissionSeeded: true,
    transportHarajPermissionSeeded: true,
    harajInitialSeeded: true,
    realEstatePermissionSeeded: true,
    granularPermissionsV2Seeded: true,
    taxVatPercent:
      typeof parsed.config?.taxVatPercent === 'number'
        ? Math.min(30, Math.max(0, parsed.config.taxVatPercent))
        : 0,
    supportWhatsappNumber:
      !parsed.config?.supportWhatsappNumber ||
      parsed.config.supportWhatsappNumber === '967770000001'
        ? '967770338281'
        : parsed.config.supportWhatsappNumber,
    platformJaibAccount:
      !parsed.config?.platformJaibAccount ||
      parsed.config.platformJaibAccount === '770000001'
        ? '770338281'
        : parsed.config.platformJaibAccount,
    platformOneCashAccount:
      !parsed.config?.platformOneCashAccount ||
      parsed.config.platformOneCashAccount === '770000001'
        ? '770338281'
        : parsed.config.platformOneCashAccount,
    paymentMethods: mergePaymentMethods(parsed.config?.paymentMethods, {
      platformJaibAccount:
        !parsed.config?.platformJaibAccount ||
        parsed.config.platformJaibAccount === '770000001'
          ? '770338281'
          : parsed.config.platformJaibAccount,
      platformOneCashAccount:
        !parsed.config?.platformOneCashAccount ||
        parsed.config.platformOneCashAccount === '770000001'
          ? '770338281'
          : parsed.config.platformOneCashAccount,
    }),
    siteContent: (() => {
      const merged = mergeSiteContent(parsed.config?.siteContent);
      if (merged.siteName === 'وصلة اليمن' || !merged.siteName) {
        merged.siteName = DEFAULT_SITE_CONTENT.siteName;
      }
      if (merged.authHeadline === 'وصلة اليمن' || !merged.authHeadline) {
        merged.authHeadline = DEFAULT_SITE_CONTENT.authHeadline;
      }
      if (merged.authSubtitle?.includes('وصلة')) {
        merged.authSubtitle = DEFAULT_SITE_CONTENT.authSubtitle;
      }
      if (merged.footerCopyright === '© 2026 وصلة اليمن — جميع الحقوق محفوظة') {
        merged.footerCopyright = DEFAULT_SITE_CONTENT.footerCopyright;
      }
      if (merged.footerAboutText?.includes('منصة وصلة اليمن')) {
        merged.footerAboutText = merged.footerAboutText.replace(/منصة وصلة اليمن/g, 'منصة كنز اليمن');
      }
      if (merged.supportPhone === '770000001' || !merged.supportPhone) {
        merged.supportPhone = DEFAULT_SITE_CONTENT.supportPhone;
      }
      if (
        !merged.supportEmail ||
        merged.supportEmail.includes('wasla') ||
        merged.supportEmail.toLowerCase().includes('abraheemz2007@gmail.com')
      ) {
        merged.supportEmail = DEFAULT_SITE_CONTENT.supportEmail;
      }
      if (merged.storefrontPromoBadgeText?.includes('WASLA10')) {
        merged.storefrontPromoBadgeText = merged.storefrontPromoBadgeText.replace(
          /WASLA10/g,
          'KANZ10'
        );
      }
      if (merged.announcementText?.includes('WASLA10')) {
        merged.announcementText = merged.announcementText.replace(/WASLA10/g, 'KANZ10');
      }
      if (merged.harajKicker?.includes('وصلة اليمن')) {
        merged.harajKicker = merged.harajKicker.replace(/وصلة اليمن/g, 'كنز اليمن');
      }
      if (merged.transportKicker?.includes('وصلة اليمن')) {
        merged.transportKicker = merged.transportKicker.replace(/وصلة اليمن/g, 'كنز اليمن');
      }
      if (merged.storefrontKicker?.includes('وصلة اليمن')) {
        merged.storefrontKicker = merged.storefrontKicker.replace(/وصلة اليمن/g, 'كنز اليمن');
      }
      if (Array.isArray(merged.authShowcaseSlides)) {
        merged.authShowcaseSlides = merged.authShowcaseSlides.map((slide) => ({
          ...slide,
          caption: slide.caption
            ? slide.caption
                .replace(/سوق وصلة اليمن/g, 'كنز اليمن')
                .replace(/وصلة اليمن/g, 'كنز اليمن')
            : slide.caption,
        }));
      }
      return merged;
    })(),
    aiAssistantSettings: repairAndUpgradeAiAssistantSettings(
      parsed.config?.aiAssistantSettings
    ).settings,
    currencyConfig: sanitizeCurrencyConfig(
      parsed.config?.currencyConfig,
      DEFAULT_CURRENCY_CONFIG
    ),
    privateAiConfig: (() => {
      const normalized = toPublicPrivateAiConfig(parsed.config?.privateAiConfig);
      const hasCustomExternal =
        Boolean(normalized.baseUrl) ||
        Object.values(normalized.interfaceRouting || {}).some(
          (mode) => mode === 'private_only' || mode === 'cloud_gemini'
        );
      if (
        !hasCustomExternal &&
        !normalized.enabled &&
        normalized.protocol === 'openai_compatible'
      ) {
        const routing = createDefaultInterfaceRouting();
        (Object.keys(routing) as Array<keyof typeof routing>).forEach((k) => {
          routing[k] = 'sovereign_only';
        });
        return {
          ...normalized,
          enabled: true,
          providerName: 'نموذج كنز السيادي المستقل v1',
          protocol: 'sovereign_local' as const,
          modelId: 'kanz-sovereign-arabic-v1',
          interfaceRouting: routing,
        };
      }
      return normalized;
    })(),
  };

  if (process.env.SUPPORT_WHATSAPP_NUMBER?.trim() && !parsed.config.supportWhatsappNumber) {
    parsed.config.supportWhatsappNumber = process.env.SUPPORT_WHATSAPP_NUMBER.trim();
  }

  const adminBootPass = process.env.ADMIN_BOOT_PASSWORD?.trim();
  const demoSeedPass = process.env.DEMO_SEED_PASSWORD?.trim();
  const legacyAdminIdentifier = ['abraheemz', '245222'].join('');

  parsed.users = (parsed.users || []).map((u) => {
    const rawLegacyPassword = u.password?.trim();
    const isExposedLegacyAdmin =
      u.id === 'usr-admin-1' &&
      (u.email === 'abraheemz2007@gmail.com' ||
        u.username === legacyAdminIdentifier ||
        rawLegacyPassword === legacyAdminIdentifier);

    const { password: _removedPlaintext, ...rest } = u;

    let nextPasswordHash = rest.passwordHash;
    let mustResetPassword = rest.mustResetPassword;

    if (isExposedLegacyAdmin || rest.role === 'admin') {
      rest.username = rest.username === 'admin.demo' ? 'Abraheemz' : (rest.username || 'Abraheemz');
      if (!rest.email || rest.email.toLowerCase() === 'abraheemz2007@gmail.com') {
        rest.email = 'admin@kanz-ye.local';
      }
      if (!rest.phone || rest.phone === '770000001') {
        rest.phone = '770338281';
      }
      if (!rest.walletNumber || rest.walletNumber === '770000001') {
        rest.walletNumber = '770338281';
      }
      if (adminBootPass && validateStrongPassword(adminBootPass).valid) {
        nextPasswordHash = hashPassword(adminBootPass);
        mustResetPassword = false;
      } else if (rawLegacyPassword === legacyAdminIdentifier) {
        nextPasswordHash = undefined;
        mustResetPassword = true;
      }
    } else if (!nextPasswordHash) {
      if (
        rawLegacyPassword &&
        !BREACHED_WEAK_PASSWORDS.has(rawLegacyPassword.toLowerCase()) &&
        rawLegacyPassword.length >= 8
      ) {
        nextPasswordHash = hashPassword(rawLegacyPassword);
        mustResetPassword = false;
      } else if (demoSeedPass && validateStrongPassword(demoSeedPass).valid) {
        nextPasswordHash = hashPassword(demoSeedPass);
        mustResetPassword = false;
      } else {
        mustResetPassword = true;
      }
    }

    const basePerms: PermissionKey[] =
      Array.isArray(rest.permissions) && rest.permissions.length > 0
        ? rest.permissions
        : getDefaultPermissionsForRole(
            rest.role,
            parsed.config.roleEntryPermissions
          );
    let perms: PermissionKey[] = [...basePerms];
    if (
      needsMerchantCatSeed &&
      (rest.role === 'merchant' || rest.role === 'craftsman') &&
      !perms.includes('manage_merchant_categories')
    ) {
      perms.push('manage_merchant_categories');
    }
    if (needsTransportHarajSeed && rest.role !== 'staff') {
      if (!perms.includes('direct_transport')) {
        perms.push('direct_transport');
      }
      if (!perms.includes('haraj_market')) {
        perms.push('haraj_market');
      }
    }
    if (needsRealEstateSeed) {
      if (!perms.includes('real_estate_market')) {
        perms.push('real_estate_market');
      }
    }
    if (rest.role === 'craftsman' && !perms.includes('craftsman_portal')) {
      perms.push('craftsman_portal');
    }

    return {
      ...rest,
      passwordHash: nextPasswordHash,
      mustResetPassword,
      tokenVersion: typeof rest.tokenVersion === 'number' ? rest.tokenVersion : 1,
      permissions: perms,
    };
  });

  parsed.orders = (parsed.orders || []).map((o) => ({
    ...o,
    deliveryPin: o.deliveryPin || generateSecurityPin(),
    pickupPin: o.pickupPin || generateSecurityPin(),
    escrowStage: resolveOrderEscrowStage(o),
    paymentVerificationStatus:
      o.paymentVerificationStatus ||
      (o.paidFromWallet
        ? 'verified_wallet'
        : o.paymentMethod === 'cod'
          ? 'cod_cash'
          : 'verified_transfer'),
    disputeStatus: o.disputeStatus || 'none',
  }));

  parsed.auditLogs = (parsed.auditLogs || []).map((log) => ({
    ...log,
    action: (log.action || '')
      .replaceAll(legacyAdminIdentifier, 'admin.demo')
      .replaceAll('abraheemz2007@gmail.com', 'admin@kanz-ye.local'),
    target: (log.target || '')
      .replaceAll(legacyAdminIdentifier, 'admin.demo')
      .replaceAll('abraheemz2007@gmail.com', 'admin@kanz-ye.local'),
  }));

  parsed.transactions = (parsed.transactions || []).map((tx) => ({
    ...tx,
    toUser: tx.toUser?.includes('وصلة اليمن')
      ? tx.toUser.replace(/وصلة اليمن/g, 'كنز اليمن')
      : tx.toUser,
  }));

  parsed.stores.forEach((store) => {
    ensureStoreBusinessDefaults(parsed, store);
    if (store.businessSettings?.receiptFooterNote?.includes('وصلة')) {
      store.businessSettings.receiptFooterNote =
        store.businessSettings.receiptFooterNote
          .replace(/وصلة اليمن/g, 'كنز اليمن')
          .replace(/وصلة أعمال/g, 'كنز أعمال');
    }
  });

  return parsed;
}

function loadDb(dbFile: string): PlatformDatabase {
  try {
    if (fs.existsSync(dbFile)) {
      const raw = fs.readFileSync(dbFile, 'utf-8');
      const parsed = JSON.parse(raw) as PlatformDatabase;
      if (parsed && Array.isArray(parsed.governorates) && parsed.config) {
        const migrated = migrateAndSanitizeDb(parsed);
        saveDbAtomic(dbFile, migrated);
        return migrated;
      }
    }
  } catch (err) {
    console.error('Failed to read DB file, resetting to clean seed:', err);
  }
  const initial = migrateAndSanitizeDb(createInitialDb());
  saveDbAtomic(dbFile, initial);
  return initial;
}


export function createPlatformApp(options: CreatePlatformAppOptions = {}) {
  const dbFile =
    options.dbFilePath || path.resolve(process.cwd(), 'data', 'platform-db.json');
  const storefrontAnalyticsFile = path.resolve(path.dirname(dbFile), 'storefront-analytics.jsonl');
  const backupPathConfigFile = path.resolve(path.dirname(dbFile), 'backup-path.json');
  const defaultBackupsDir = path.resolve(path.dirname(dbFile), 'backups');
  const getBackupsDir = (): string => {
    try {
      if (fs.existsSync(backupPathConfigFile)) {
        const content = JSON.parse(fs.readFileSync(backupPathConfigFile, 'utf-8'));
        if (content && typeof content.path === 'string' && content.path.trim()) {
          const check = resolveSafeBackupPath(content.path.trim(), defaultBackupsDir);
          if (check.ok) {
            if (!fs.existsSync(check.resolved)) {
              fs.mkdirSync(check.resolved, { recursive: true });
            }
            return check.resolved;
          }
        }
      }
    } catch {}
    if (!fs.existsSync(defaultBackupsDir)) {
      try {
        fs.mkdirSync(defaultBackupsDir, { recursive: true });
      } catch {}
    }
    return defaultBackupsDir;
  };
  const backupsDir = getBackupsDir();
  const hadExistingDbFile = fs.existsSync(dbFile);
  const db: PlatformDatabase = loadDb(dbFile);
  syncRuntimeSpeechLexicon(db.sovereignPronunciationRules);
  registerDynamicSovereignSynonyms(db.sovereignSynonymGroups || []);
  const sessionManager = new SessionManager(options.sessionSecret);
  const rateLimiter = new SlidingWindowRateLimiter();
  const otpStore = new Map<string, OtpEntry>();
  const verifyFirebaseIdToken =
    options.firebaseTokenVerifier || verifyFirebaseIdTokenServer;

  function getOrCreateDriverWallet(driver: PlatformUser): DriverWallet {
    let wallet = db.driverWallets.find((w) => w.driverId === driver.id);
    if (!wallet) {
      wallet = {
        driverId: driver.id,
        driverName: driver.name,
        driverPhone: driver.phone,
        creditLimit: 50000,
        currentCashCustody: 0,
        availableEarnings: driver.walletBalance || 0,
        status: 'ACTIVE',
        tier: 'BRONZE',
        onTimeDeliveryRate: 98,
        remittanceComplianceScore: 100,
        totalOrdersDelivered: 0,
        updatedAt: new Date().toISOString(),
      };
      db.driverWallets.push(wallet);
    }
    return wallet;
  }

  function getOrCreateCustomerTrustScore(customer: PlatformUser): CustomerTrustScore {
    let score = db.customerTrustScores.find((s) => s.customerId === customer.id);
    if (!score) {
      score = {
        customerId: customer.id,
        phone: customer.phone,
        completedOrdersCount: 0,
        rejectedCodCount: 0,
        isCodBlocked: false,
        trustScore: 100,
        updatedAt: new Date().toISOString(),
      };
      db.customerTrustScores.push(score);
    }
    return score;
  }

  const responseCache = new RevisionPayloadCache(180);
  let lastAutoSnapshotMs = 0;
  function writeAutoSafetySnapshot(reason: string): void {
    try {
      if (!fs.existsSync(backupsDir)) {
        fs.mkdirSync(backupsDir, { recursive: true });
      }
      const filename = `auto-${Date.now()}.json.gz`;
      const targetPath = path.join(backupsDir, filename);
      writeCompressedSnapshotSync(targetPath, {
        schemaVersion: 2,
        snapshotType: 'auto',
        createdAt: new Date().toISOString(),
        createdBy: 'النظام التلقائي (حماية البيانات الدائمة)',
        description: reason,
        data: structuredClone(db),
      });
      lastAutoSnapshotMs = Date.now();
      const autoFiles = fs
        .readdirSync(backupsDir)
        .filter(
          (f) =>
            f.startsWith('auto-') && (f.endsWith('.json') || f.endsWith('.json.gz'))
        )
        .sort();
      while (autoFiles.length > 10) {
        const oldest = autoFiles.shift();
        if (oldest) {
          try {
            fs.unlinkSync(path.join(backupsDir, oldest));
          } catch {}
        }
      }
    } catch {}
  }

  if (hadExistingDbFile && !options.disableRateLimit) {
    const startupSnapshotTimer = setTimeout(() => {
      writeAutoSafetySnapshot('نسخة أمان تلقائية عند تشغيل الخادم');
    }, 15_000);
    startupSnapshotTimer.unref?.();
  }

  let lockChain: Promise<void> = Promise.resolve();
  function withDbLock<T>(fn: () => Promise<T> | T): Promise<T> {
    const run = lockChain.then(() => fn());
    lockChain = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  function resolveServerBuildId(): string {
    const envBuildId = process.env.APP_BUILD_ID?.trim();
    if (envBuildId) return envBuildId;
    if (process.env.NODE_ENV === 'production') {
      try {
        const metaPath = path.resolve(process.cwd(), 'dist', 'build-meta.json');
        if (fs.existsSync(metaPath)) {
          const raw = fs.readFileSync(metaPath, 'utf8');
          const parsed = JSON.parse(raw) as { buildId?: unknown };
          if (typeof parsed?.buildId === 'string' && parsed.buildId.trim()) {
            return parsed.buildId.trim();
          }
        }
      } catch {
        // Fallback to index.html digest below
      }
      try {
        const indexPath = path.resolve(process.cwd(), 'dist', 'index.html');
        if (fs.existsSync(indexPath)) {
          const html = fs.readFileSync(indexPath);
          return crypto.createHash('sha1').update(html).digest('hex').slice(0, 12);
        }
      } catch {
        // Fallback to boot timestamp
      }
    }
    return Math.floor(Date.now() / 1000).toString(36);
  }

  const serverBuildId = resolveServerBuildId();
  let stateRevision = 1;
  const sseClients = new Set<express.Response>();

  function emitRealtimeEvent(event: RealtimeBroadcastEvent) {
    try {
      options.onRealtimeEvent?.(event);
    } catch {
      // Ignore realtime broadcast errors
    }
  }

  function getOrCreateNotificationPrefs(user: PlatformUser): UserNotificationPreferences {
    if (!db.notificationPreferences || typeof db.notificationPreferences !== 'object') {
      db.notificationPreferences = {};
    }
    const existing = db.notificationPreferences[user.id];
    if (existing) {
      const { prefs, migrated } = migrateNotificationPreferences(existing);
      if (migrated) {
        db.notificationPreferences[user.id] = prefs;
      }
      return prefs;
    }
    const created = createDefaultNotificationPreferences(user.id, user.role);
    db.notificationPreferences[user.id] = created;
    return created;
  }

  function resolveNotificationPriority(input: DispatchNotificationInput): NonNullable<RealtimeNotification['priority']> {
    if (input.priority) return input.priority;
    if (
      input.kind === 'healthcare:call' ||
      input.kind === 'healthcare_call' ||
      input.kind === 'dispute:updated'
    ) {
      return 'urgent';
    }
    if (
      input.kind === 'order:created' ||
      input.kind === 'transport:dispatched' ||
      input.kind === 'transport:created' ||
      input.kind === 'healthcare:appointment'
    ) {
      return 'high';
    }
    return 'normal';
  }

  function dispatchPlatformNotification(input: DispatchNotificationInput): RealtimeNotification[] {
    if (!Array.isArray(db.notifications)) {
      db.notifications = [];
    }
    const now = new Date().toISOString();
    const resolvedPriority = resolveNotificationPriority(input);
    const targetUrl =
      input.url ||
      buildNotificationDeepLinkUrl({
        section: input.section,
        storeId: input.storeId,
        productId: input.productId,
        orderId: input.orderId,
      });
    const created: RealtimeNotification[] = [];

    for (const user of db.users) {
      const prefs = getOrCreateNotificationPrefs(user);
      const match = shouldNotifyUser({
        user,
        prefs,
        section: input.section,
        eventType: input.eventType,
        storeId: input.storeId,
        productId: input.productId,
        actorUserId: input.actorUserId,
        targetUserIds: input.targetUserIds,
        targetRoles: input.targetRoles,
        broadcastToSubscribers: input.broadcastToSubscribers,
        allowSelf: input.allowSelf,
      });

      if (!match.notify) continue;

      const notification: RealtimeNotification = {
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        userId: user.id,
        section: input.section,
        eventType: input.eventType,
        priority: resolvedPriority,
        kind: input.kind || 'system:alert',
        type: input.kind || input.eventType,
        title: input.title,
        body: input.body,
        entityType: input.entityType,
        entityId: input.entityId,
        storeId: input.storeId,
        productId: input.productId,
        orderId: input.orderId,
        transportId: input.transportId,
        url: targetUrl,
        read: false,
        matchReason:
          match.reason === 'excluded' ? 'direct_recipient' : match.reason,
        createdAt: now,
      };

      db.notifications.unshift(notification);
      created.push(notification);

      emitRealtimeEvent({
        type: 'notification:new',
        targetUserIds: [user.id],
        payload: {
          ...notification,
          type:
            input.kind === 'transport:dispatched'
              ? 'transport:dispatched'
              : notification.type,
        },
      });

      if (
        prefs.mobilePushEnabled &&
        Array.isArray(user.pushSubscriptions) &&
        user.pushSubscriptions.length > 0
      ) {
        const subs = user.pushSubscriptions;
        void sendWebPushNotification(
          subs,
          {
            title: notification.title,
            body: notification.body,
            url: targetUrl,
            tag: `kanz-${notification.section}-${notification.entityId || notification.id}`,
            icon: '/pwa-192x192.png',
            section: notification.section,
            storeId: notification.storeId,
            productId: notification.productId,
            orderId: notification.orderId,
          },
          options.pushKeysFilePath
        )
          .then((expired) => {
            if (expired.length > 0 && Array.isArray(user.pushSubscriptions)) {
              user.pushSubscriptions = user.pushSubscriptions.filter(
                (s) => !expired.includes(s.endpoint)
              );
            }
          })
          .catch(() => {});
      }
    }

    if (db.notifications.length > 600) {
      db.notifications.length = 600;
    }

    return created;
  }

  function broadcastSyncRevision() {
    emitRealtimeEvent({
      type: 'sync',
      payload: {
        revision: stateRevision,
        buildId: serverBuildId,
      },
    });
    if (sseClients.size === 0) return;
    const payload = `event: sync\ndata: ${JSON.stringify({
      revision: stateRevision,
      buildId: serverBuildId,
    })}\n\n`;
    for (const client of sseClients) {
      try {
        if (client.writableEnded || client.destroyed) {
          sseClients.delete(client);
          continue;
        }
        client.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  const useSql = isSqlConfigured() && !options.dbFilePath;
  const sqlSyncTracker = new SqlStateSyncTracker();
  const idempotencyRegistry = new IdempotencyRegistry();
  let sqlSyncChain: Promise<void> = Promise.resolve();
  let sqlHydrated = false;
  let sqlHydrationPromise: Promise<void> | null = null;

  const resolvedMediaDir = path.resolve(
    options.mediaDir || path.resolve(process.cwd(), 'data', 'generated-media')
  );

  function toSqlSnapshot(source: PlatformDatabase): SqlPlatformSnapshot {
    const rawSnapshot: SqlPlatformSnapshot = {
      users: source.users,
      categories: source.categories,
      stores: source.stores,
      products: source.products,
      barcodeCatalog: source.barcodeCatalog,
      orders: source.orders,
      craftQuotes: source.craftQuotes,
      favoriteStores: source.favoriteStores,
      transactions: source.transactions,
      chatMessages: source.chatMessages,
      auditLogs: source.auditLogs,
      config: source.config,
      governorates: source.governorates,
      otpGatewaySettings: source.otpGatewaySettings,
      storeMembers: source.storeMembers,
      stockMovements: source.stockMovements,
      businessContacts: source.businessContacts,
      businessInvoices: source.businessInvoices,
      stocktakeSessions: source.stocktakeSessions,
      storeAccounts: source.storeAccounts,
      storeAccountEntries: source.storeAccountEntries,
      businessExpenses: source.businessExpenses,
      businessOffers: source.businessOffers,
      wholesaleListings: source.wholesaleListings,
      wholesaleOrders: source.wholesaleOrders,
      wholesaleMessages: source.wholesaleMessages,
      businessAuditLogs: source.businessAuditLogs,
      platformDocuments: source.platformDocuments,
      directTransportRequests: source.directTransportRequests,
      transportBids: source.transportBids,
      harajListings: source.harajListings,
      harajMessages: source.harajMessages,
      harajReports: source.harajReports,
      contentReports: source.contentReports || [],
      realEstateAds: source.realEstateAds || [],
    };
    return sanitizeSnapshotForExternalDb(rawSnapshot, {
      mediaDir: resolvedMediaDir,
    }).snapshot;
  }

  async function ensureSqlHydrated(): Promise<void> {
    if (!useSql || sqlHydrated) return;
    if (sqlHydrationPromise) {
      await sqlHydrationPromise;
      return;
    }
    sqlHydrationPromise = withDbLock(async () => {
      if (sqlHydrated) return;
      const sqlState = await loadPlatformStateFromSql();
      if (sqlState && sqlState.users.length > 0) {
        const merged = migrateAndSanitizeDb({
          ...createInitialDb(),
          ...sqlState,
        });
        Object.assign(db, merged);
        saveDbAtomic(dbFile, db);
        sqlSyncTracker.seedHashes(toSqlSnapshot(db));
        stateRevision += 1;
      } else {
        await sqlSyncTracker.syncChanges(structuredClone(toSqlSnapshot(db)), true);
      }
      sqlHydrated = true;
    });
    try {
      await sqlHydrationPromise;
    } finally {
      sqlHydrationPromise = null;
    }
  }

  const dbWriteChainRef = { current: Promise.resolve() };
  async function saveDb(): Promise<void> {
    const serialized = JSON.stringify(db);
    stateRevision += 1;
    broadcastSyncRevision();
    await saveDbAtomicAsync(dbFile, serialized, dbWriteChainRef);
    if (!options.disableRateLimit && Date.now() - lastAutoSnapshotMs >= 6 * 3600_000) {
      writeAutoSafetySnapshot('نسخة احتياطية دورية تلقائية (كل 6 ساعات)');
    }
    if (useSql) {
      const snapshot = structuredClone(toSqlSnapshot(db));
      const syncTask = sqlSyncChain.then(() => sqlSyncTracker.syncChanges(snapshot));
      sqlSyncChain = syncTask.catch((err) => {
        console.error('SQL sync failed:', err);
      });
      await syncTask;
    }
  }

  function getEffectiveOtpEnv() {
    return mergeOtpEnv(process.env, db.otpGatewaySettings);
  }

  function sanitizeUser(user: PlatformUser): PlatformUser {
    const {
      password: _password,
      passwordHash: _passwordHash,
      ...safeUser
    } = user;
    return safeUser;
  }

  function sanitizeOrderForActor(
    order: PlatformOrder,
    actor: PlatformUser | null,
    storesById?: Map<string, StoreVendor>
  ): PlatformOrder {
    const isAdminOrStaff =
      actor?.role === 'admin' ||
      actor?.role === 'staff' ||
      hasPermission(actor, 'manage_finance_wallets') ||
      hasPermission(actor, 'admin_dashboard');
    const isCustomerOwner = actor?.id === order.customerId;
    const store = storesById
      ? storesById.get(order.storeId)
      : db.stores.find((s) => s.id === order.storeId);
    const isMerchantOwner = Boolean(
      actor && (store?.ownerId === actor.id || order.sellerUserId === actor.id)
    );
    const isAssignedDriver = Boolean(actor && actor.id === order.driverId);

    const canSeeDeliveryPin = Boolean(isCustomerOwner || isAdminOrStaff);
    const canSeePickupPin = Boolean(
      isMerchantOwner || isAdminOrStaff || isAssignedDriver
    );

    const isUnassignedDriverPoolView =
      !isAdminOrStaff &&
      !isCustomerOwner &&
      !isMerchantOwner &&
      actor?.role === 'driver' &&
      !order.driverId;

    return {
      ...order,
      customerName: isUnassignedDriverPoolView
        ? 'عميل كنز اليمن'
        : order.customerName,
      customerPhone: isUnassignedDriverPoolView ? '***' : order.customerPhone,
      deliveryPin: canSeeDeliveryPin ? order.deliveryPin : undefined,
      pickupPin: canSeePickupPin ? order.pickupPin : undefined,
    };
  }

  function syncLinkedOrderLifecycle(
    order: PlatformOrder,
    nextStatus: OrderStatus,
    now: string
  ): void {
    if (order.linkedTransportId) {
      const tr = db.directTransportRequests.find(
        (r) => r.id === order.linkedTransportId
      );
      if (tr) {
        if (
          nextStatus === 'picked_up' ||
          nextStatus === 'in_transit' ||
          nextStatus === 'delivered' ||
          nextStatus === 'cancelled'
        ) {
          tr.status = nextStatus;
          tr.updatedAt = now;
        }
      }
    }
    if (order.sourceKind === 'haraj' && order.linkedHarajId) {
      const listing = db.harajListings.find((l) => l.id === order.linkedHarajId);
      if (listing) {
        if (nextStatus === 'delivered') {
          listing.status = 'sold';
          listing.updatedAt = now;
        } else if (nextStatus === 'cancelled') {
          if (listing.status === 'reserved') {
            listing.status = 'active';
          }
          listing.escrowOrderId = undefined;
          listing.updatedAt = now;
        }
      }
    }
  }

  function restockCancelledOrder(
    order: PlatformOrder,
    actor: PlatformUser,
    reason: string,
    now: string
  ): void {
    if (order.sourceKind === 'haraj' || order.sourceKind === 'direct_transport') {
      return;
    }
    const alreadyRestocked = db.stockMovements.some(
      (m) =>
        m.referenceType === 'storefront_order' &&
        m.referenceId === order.id &&
        m.movementType === 'return'
    );
    if (alreadyRestocked) return;

    for (const item of order.items) {
      const product = db.products.find((p) => p.id === item.productId);
      if (product && product.trackInventory !== false && !product.isService) {
        const applied = applyStockMovementToProduct({
          product,
          movementType: 'return',
          unitQty: item.qty,
          conversionFactor: 1,
          unitName: product.baseUnit || product.unitLabel || 'قطعة',
          allowNegativeStock: true,
          referenceType: 'storefront_order',
          referenceId: order.id,
          reason: `${reason} — ${order.trackingCode}`,
          actorUserId: actor.id,
          actorName: actor.name,
          now,
        });
        if (applied.ok) {
          product.stockQty = applied.nextStockQty;
          product.inStock = applied.nextInStock;
          db.stockMovements.unshift(applied.movement);
        }
      }
      if (item.offerId) {
        const offer = db.businessOffers.find((o) => o.id === item.offerId);
        if (offer) {
          offer.soldQuantity = Math.max(0, offer.soldQuantity - item.qty);
          offer.status = evaluateOfferEffectiveStatus(offer, product, Date.now());
          offer.updatedAt = now;
        }
      }
    }
  }

  function appendAudit(
    actorName: string,
    actorRole: UserRole,
    action: string,
    target: string,
    severity: 'info' | 'warning' | 'critical' = 'info'
  ) {
    db.auditLogs.unshift({
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      actorName,
      actorRole,
      action,
      target,
      severity,
      createdAt: new Date().toISOString(),
    });
    db.auditLogs = db.auditLogs.slice(0, 120);
  }

  function checkRateLimit(
    req: express.Request,
    res: express.Response,
    bucket: string,
    maxRequests: number,
    windowMs: number,
    suffix = ''
  ): boolean {
    if (options.disableRateLimit) return true;
    const ip =
      req.ip ||
      req.header('x-forwarded-for')?.split(',')[0].trim() ||
      'unknown';
    const key = `${bucket}:${ip}:${suffix}`;
    if (!rateLimiter.consume(key, maxRequests, windowMs)) {
      res.status(429).json({
        error: 'تم تجاوز الحد المسموح من المحاولات. يرجى الانتظار دقيقة ثم المحاولة مجدداً.',
      });
      return false;
    }
    return true;
  }

  // Strictly verifies HMAC-signed Bearer/Cookie session token (NEVER trusts x-actor-id!)
  function resolveActor(req: express.Request): PlatformUser | null {
    const token = extractBearerOrCookieToken(req);
    if (!token) return null;
    const session = sessionManager.verifyToken(token);
    if (!session) return null;
    const user = db.users.find((u) => u.id === session.userId);
    if (!user) return null;
    if ((user.tokenVersion ?? 1) !== session.tokenVersion) return null;
    if (user.accountStatus === 'suspended') return null;
    return user;
  }

  function requireActiveActor(
    req: express.Request,
    res: express.Response
  ): PlatformUser | null {
    const actor = resolveActor(req);
    if (!actor) {
      res.status(401).json({
        error: 'يرجى تسجيل الدخول بحساب موثق للوصول إلى هذا الإجراء.',
      });
      return null;
    }
    if (actor.accountStatus !== 'active') {
      res.status(403).json({
        error: 'حسابك قيد المراجعة الإدارية أو غير نشط حالياً.',
      });
      return null;
    }
    return actor;
  }

  function enforcePermission(
    req: express.Request,
    res: express.Response,
    permission: PermissionKey
  ): PlatformUser | null {
    const actor = requireActiveActor(req, res);
    if (!actor) return null;
    if (!hasPermission(actor, permission, db.config.roleEntryPermissions)) {
      appendAudit(
        actor.name,
        actor.role,
        `محاولة وصول غير مصرح بها إلى صلاحية (${permission})`,
        req.path,
        'critical'
      );
      saveDb();
      res.status(403).json({
        error: `غير مصرح لحسابك (${actor.name}) بتنفيذ هذا الإجراء وفق نظام الصلاحيات.`,
      });
      return null;
    }
    return actor;
  }

  function issueSessionResponse(
    req: express.Request,
    res: express.Response,
    user: PlatformUser
  ) {
    const { token } = sessionManager.createSession(
      user.id,
      user.tokenVersion ?? 1
    );
    setSessionCookie(req, res, token);
    return { token, user: sanitizeUser(user) };
  }

  const app = express();
  app.set('trust proxy', true);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=(self)');
    next();
  });
  app.use(
    express.json({
      limit: '25mb',
      verify: (req, _res, buf) => {
        (req as RequestWithRawBody).rawBody = buf;
      },
    })
  );
  const configuredAllowedOrigins = [
    process.env.APP_URL,
    process.env.SHARED_APP_URL,
  ]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean);
  app.use('/api', (req, res, next) => {
    const isMutation =
      req.method === 'POST' ||
      req.method === 'PUT' ||
      req.method === 'PATCH' ||
      req.method === 'DELETE';
    if (isMutation && !req.path.startsWith('/webhooks/')) {
      const hasBearerOrCustomHeader = Boolean(
        req.header('authorization') || req.header('x-requested-with')
      );
      const allowed = isAllowedMutationOrigin({
        origin: req.header('origin'),
        referer: req.header('referer'),
        host: req.header('host'),
        forwardedHost: req.header('x-forwarded-host'),
        hasCustomHeader: hasBearerOrCustomHeader,
        extraAllowedOrigins: configuredAllowedOrigins,
      });
      if (!allowed) {
        res.status(403).json({ error: 'تم رفض الطلب لعدم تطابق مصدر الطلب.' });
        return;
      }
    }
    if (
      req.body &&
      typeof req.body === 'object' &&
      req.method !== 'GET' &&
      req.method !== 'HEAD' &&
      !req.path.startsWith('/webhooks/')
    ) {
      const rawPassword =
        typeof (req.body as Record<string, unknown>).password === 'string'
          ? (req.body as Record<string, unknown>).password
          : undefined;
      const rawNewPassword =
        typeof (req.body as Record<string, unknown>).newPassword === 'string'
          ? (req.body as Record<string, unknown>).newPassword
          : undefined;
      req.body = sanitizeInputDeep(req.body);
      if (rawPassword !== undefined) {
        (req.body as Record<string, unknown>).password = rawPassword;
      }
      if (rawNewPassword !== undefined) {
        (req.body as Record<string, unknown>).newPassword = rawNewPassword;
      }
    }
    next();
  });
  app.use('/api', (req, res, next) => {
    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    const supportsBr = acceptEncoding.includes('br');
    const supportsGzip = acceptEncoding.includes('gzip');
    if (
      (!supportsBr && !supportsGzip) ||
      req.path === '/events/stream' ||
      req.path === '/app/download.apk' ||
      req.path.startsWith('/media/')
    ) {
      next();
      return;
    }
    const origJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (res.headersSent) {
        return origJson(body);
      }
      let serialized = '';
      try {
        serialized = JSON.stringify(body);
      } catch {
        return origJson(body);
      }
      if (!serialized || serialized.length < 512) {
        return origJson(body);
      }
      try {
        const rawBuf = Buffer.from(serialized, 'utf-8');
        if (supportsBr) {
          zlib.brotliCompress(
            rawBuf,
            {
              params: {
                [zlib.constants.BROTLI_PARAM_QUALITY]: 3,
              },
            },
            (err, compressed) => {
              if (res.headersSent) return;
              if (err || !compressed || compressed.length >= rawBuf.length) {
                origJson(body);
                return;
              }
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.setHeader('Content-Encoding', 'br');
              res.setHeader('Vary', 'Accept-Encoding');
              res.send(compressed);
            }
          );
          return res;
        }
        zlib.gzip(rawBuf, { level: 4 }, (err, compressed) => {
          if (res.headersSent) return;
          if (err || !compressed || compressed.length >= rawBuf.length) {
            origJson(body);
            return;
          }
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          res.send(compressed);
        });
        return res;
      } catch {
        return origJson(body);
      }
    }) as typeof res.json;
    next();
  });
  app.use('/api', (req, _res, next) => {
    if (!useSql || sqlHydrated || req.path === '/health') {
      next();
      return;
    }
    ensureSqlHydrated()
      .then(() => next())
      .catch((err) => {
        console.error('SQL initial hydration warning:', err);
        sqlHydrated = true;
        next();
      });
  });

  // Serve local static platform artwork so production dist/ resolves /src/assets/images/* cleanly
  // (bypass Vite dev module requests like ?import / ?url / ?raw / ?inline so vite.middlewares handles them)
  const staticAssetsImagesDir = path.resolve(process.cwd(), 'src', 'assets', 'images');
  if (fs.existsSync(staticAssetsImagesDir)) {
    const staticAssetsMiddleware = express.static(staticAssetsImagesDir, {
      maxAge: '30d',
      immutable: true,
    });
    app.use('/src/assets/images', (req, res, next) => {
      if (
        process.env.NODE_ENV !== 'production' &&
        ('import' in req.query ||
          'url' in req.query ||
          'raw' in req.query ||
          'inline' in req.query)
      ) {
        return next();
      }
      return staticAssetsMiddleware(req, res, next);
    });
  }

  // Health & Public Maps/Location endpoints
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'kanz-al-yemen',
      governoratesCount: db.governorates.length,
    });
  });

  app.post('/api/analytics/events', (req, res) => {
    try {
      const allowedNames = new Set([
        'storefront_visit', 'category_view', 'search_submit', 'product_view',
        'add_to_cart', 'cart_open', 'checkout_open', 'checkout_error', 'order_created',
      ]);
      const name = typeof req.body?.name === 'string' ? req.body.name : '';
      if (!allowedNames.has(name)) {
        res.status(400).json({ error: 'اسم حدث غير مدعوم.' });
        return;
      }
      const properties = req.body?.properties && typeof req.body.properties === 'object'
        ? req.body.properties
        : {};
      const record = {
        name,
        occurredAt: typeof req.body?.occurredAt === 'string' ? req.body.occurredAt : new Date().toISOString(),
        properties: {
          storeId: typeof properties.storeId === 'string' ? properties.storeId.slice(0, 80) : undefined,
          productId: typeof properties.productId === 'string' ? properties.productId.slice(0, 80) : undefined,
          categoryId: typeof properties.categoryId === 'string' ? properties.categoryId.slice(0, 80) : undefined,
          searchQuery: typeof properties.searchQuery === 'string' ? properties.searchQuery.slice(0, 80) : undefined,
          resultCount: typeof properties.resultCount === 'number' ? properties.resultCount : undefined,
          qty: typeof properties.qty === 'number' ? properties.qty : undefined,
          value: typeof properties.value === 'number' ? properties.value : undefined,
          reason: typeof properties.reason === 'string' ? properties.reason.slice(0, 120) : undefined,
        },
      };
      fs.mkdirSync(path.dirname(storefrontAnalyticsFile), { recursive: true });
      fs.appendFileSync(storefrontAnalyticsFile, `${JSON.stringify(record)}\n`, 'utf8');
      const actor = resolveActor(req);
      void recordAnalyticsEventSql({
        name: record.name,
        sessionId: typeof req.body?.sessionId === 'string' ? req.body.sessionId : null,
        userId: actor?.id || null,
        storeId: record.properties.storeId || null,
        productId: record.properties.productId || null,
        categoryId: record.properties.categoryId || null,
        searchQuery: record.properties.searchQuery || null,
        resultCount: record.properties.resultCount ?? null,
        qty: record.properties.qty ?? null,
        value: record.properties.value ?? null,
        reason: record.properties.reason || null,
        occurredAt: record.occurredAt,
      });
      res.status(202).json({ ok: true });
    } catch {
      res.status(500).json({ error: 'تعذر حفظ حدث التجربة.' });
    }
  });

  app.get('/api/admin/analytics/storefront', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح بالاطلاع على تحليلات المتجر.' });
      return;
    }
    try {
      if (!fs.existsSync(storefrontAnalyticsFile)) {
        res.json({ ok: true, events: {}, searches: [], totalEvents: 0, lastUpdatedAt: null });
        return;
      }
      const lines = await tailLinesFromFile(storefrontAnalyticsFile, 5000);
      const eventCounts: Record<string, number> = {};
      const searchCounts: Record<string, number> = {};
      let lastUpdatedAt: string | null = null;
      let totalEvents = 0;
      for (const line of lines) {
        try {
          const record = JSON.parse(line);
          if (!record?.name) continue;
          eventCounts[record.name] = (eventCounts[record.name] || 0) + 1;
          totalEvents += 1;
          if (typeof record.occurredAt === 'string') lastUpdatedAt = record.occurredAt;
          if (record.name === 'search_submit' && record.properties?.searchQuery) {
            const query = String(record.properties.searchQuery);
            searchCounts[query] = (searchCounts[query] || 0) + 1;
          }
        } catch {}
      }
      const searches = Object.entries(searchCounts)
        .map(([query, count]) => ({ query, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 20);
      res.json({ ok: true, events: eventCounts, searches, totalEvents, lastUpdatedAt });
    } catch {
      res.status(500).json({ error: 'تعذر قراءة تحليلات المتجر.' });
    }
  });

  app.get('/api/database/links', (req, res) => {
    const proto = req.header('x-forwarded-proto')?.split(',')[0].trim() || req.protocol || 'https';
    const host = req.header('x-forwarded-host')?.split(',')[0].trim() || req.get('host') || '';
    const baseUrl = host ? `${proto}://${host}` : '';
    res.json({
      service: 'kanz-al-yemen-shared-db',
      revision: stateRevision,
      sqlConfigured: isSqlConfigured(),
      endpoints: {
        health: `${baseUrl}/api/health`,
        publicCatalog: `${baseUrl}/api/public/catalog`,
        authenticatedState: `${baseUrl}/api/state`,
        syncVersion: `${baseUrl}/api/sync/version`,
        realtimeSse: `${baseUrl}/api/events/stream`,
        adminDatabaseStatus: `${baseUrl}/api/admin/database/status`,
        adminDatabaseExport: `${baseUrl}/api/admin/database/export`,
      },
      firestore: {
        projectId: 'kanz-194f7',
        databaseId: '(default)',
        restBaseUrl:
          'https://firestore.googleapis.com/v1/projects/kanz-194f7/databases/(default)/documents',
      },
    });
  });

  app.get('/api/locations/yemen', (req, res) => {
    const entry = responseCache.getOrCompute('locations:yemen', stateRevision, () => ({
      governorates: db.governorates,
    }));
    negotiateAndSendCachedPayload(
      req,
      res,
      entry,
      responseCache,
      'public, max-age=300, must-revalidate'
    );
  });

  app.get('/api/maps/config', (_req, res) => {
    res.json({
      apiKey:
        process.env.VITE_GOOGLE_MAPS_API_KEY ||
        process.env.GOOGLE_MAPS_API_KEY ||
        '',
    });
  });

  const apkPublicRoot = options.apkPublicDir
    ? path.resolve(options.apkPublicDir)
    : path.resolve(process.cwd(), 'public');

  function hasValidApkBinaryAtPath(filePath: string): boolean {
    let fd: number | null = null;
    try {
      const stat = fs.statSync(filePath);
      if (!stat.isFile() || stat.size <= 100) return false;
      const header = Buffer.alloc(4);
      fd = fs.openSync(filePath, 'r');
      const bytesRead = fs.readSync(fd, header, 0, 4, 0);
      return bytesRead === 4 && isValidApkMagicHeader(header);
    } catch {
      return false;
    } finally {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {
          // Ignore close error
        }
      }
    }
  }

  function findValidLocalApkDiskFile(): { disk: string; url: string; fileName: string } | null {
    const candidateFiles = [
      {
        disk: path.join(apkPublicRoot, 'kanz-al-yemen.apk'),
        url: '/api/app/download.apk',
        fileName: 'kanz-al-yemen.apk',
      },
      {
        disk: path.join(apkPublicRoot, 'downloads', 'kanz-al-yemen.apk'),
        url: '/api/app/download.apk',
        fileName: 'kanz-al-yemen.apk',
      },
      {
        disk: path.join(apkPublicRoot, 'waslat-al-yemen.apk'),
        url: '/api/app/download.apk',
        fileName: 'waslat-al-yemen.apk',
      },
      {
        disk: path.join(apkPublicRoot, 'downloads', 'waslat-al-yemen.apk'),
        url: '/api/app/download.apk',
        fileName: 'waslat-al-yemen.apk',
      },
    ];
    for (const candidate of candidateFiles) {
      if (hasValidApkBinaryAtPath(candidate.disk)) {
        return candidate;
      }
    }
    return null;
  }

  function getResolvedApkInfo() {
    const localDiskMatch = findValidLocalApkDiskFile();
    return resolveApkDownloadState({
      adminConfigUrl: db.config.apkDownloadUrl,
      envUrl: process.env.APK_DOWNLOAD_URL || process.env.VITE_APK_DOWNLOAD_URL || null,
      localStaticPath: localDiskMatch ? localDiskMatch.url : null,
    });
  }

  app.get('/api/app/apk-info', (_req, res) => {
    const info = getResolvedApkInfo();
    const localFile = findValidLocalApkDiskFile();
    let fileSizeBytes: number | null = null;
    let fileModifiedAt: string | null = null;
    if (localFile) {
      try {
        const st = fs.statSync(localFile.disk);
        fileSizeBytes = st.size;
        fileModifiedAt = st.mtime.toISOString();
      } catch {
        // ignore
      }
    }
    res.json({
      ...info,
      revision: stateRevision,
      versionName: KANZ_APK_VERSION,
      packageId: KANZ_APK_PACKAGE_ID,
      fileSizeBytes,
      fileModifiedAt,
      localFilePresent: Boolean(localFile),
      buildInstructions: {
        githubActions: 'Actions → Build Kanz Al-Yemen Android APK → Run workflow',
        localScript: './scripts/build-apk.sh https://your-domain.com',
        docs: '/ANDROID.md',
      },
    });
  });

  // Admin-only: trigger GitHub Actions workflow to build a fresh APK (optional)
  app.post('/api/admin/apk/trigger-build', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (actor.role !== 'admin' && !hasPermission(actor, 'admin_dashboard')) {
      res.status(403).json({ error: 'هذه العملية مخصصة للإدارة فقط.' });
      return;
    }
    const token = process.env.GITHUB_TOKEN?.trim() || process.env.GH_PAT?.trim() || '';
    const repo = process.env.GITHUB_REPO?.trim() || 'talinsamy2-oss/Kanz-202';
    if (!token) {
      res.status(400).json({
        error: 'لم يتم إعداد GITHUB_TOKEN أو GH_PAT في بيئة الخادم. استخدم GitHub Actions يدوياً أو ارفع APK جاهزاً إلى public/kanz-al-yemen.apk',
        manual: 'Actions → Build Kanz Al-Yemen Android APK → Run workflow',
      });
      return;
    }
    const liveUrl =
      (typeof req.body?.liveUrl === 'string' && req.body.liveUrl.trim()) ||
      process.env.APP_URL?.trim() ||
      `https://${req.get('host') || 'localhost'}`;
    try {
      const ghRes = await fetch(
        `https://api.github.com/repos/${repo}/actions/workflows/build-android-apk.yml/dispatches`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'Content-Type': 'application/json',
            'User-Agent': 'KanzAlYemen-Admin',
          },
          body: JSON.stringify({
            ref: 'main',
            inputs: { live_url: liveUrl.replace(/\/+$/, '') },
          }),
        }
      );
      if (ghRes.status === 204 || ghRes.ok) {
        res.json({
          ok: true,
          message: 'تم إرسال طلب بناء APK عبر GitHub Actions. بعد اكتمال البناء حمّل الـ Artifact وضع الملف في public/kanz-al-yemen.apk',
          liveUrl,
          repo,
        });
        return;
      }
      const errText = await ghRes.text().catch(() => '');
      res.status(502).json({
        error: 'تعذر تشغيل مسار البناء على GitHub',
        details: errText.slice(0, 400),
        status: ghRes.status,
      });
    } catch (err) {
      res.status(502).json({
        error: 'فشل الاتصال بـ GitHub API',
        details: err instanceof Error ? err.message : undefined,
      });
    }
  });

  app.get('/api/app/download.apk', (_req, res) => {
    const apkInfo = getResolvedApkInfo();
    const localDiskFile = findValidLocalApkDiskFile();

    if (
      apkInfo.available &&
      apkInfo.downloadUrl &&
      (apkInfo.source === 'admin_config' || apkInfo.source === 'env_url')
    ) {
      if (
        apkInfo.downloadUrl.startsWith('https://') ||
        apkInfo.downloadUrl.startsWith('http://')
      ) {
        res.redirect(302, apkInfo.downloadUrl);
        return;
      }
      if (
        apkInfo.downloadUrl.startsWith('/') &&
        apkInfo.downloadUrl !== '/api/app/download.apk'
      ) {
        const relPath = apkInfo.downloadUrl.replace(/^\/+/, '');
        const resolvedDisk = path.resolve(apkPublicRoot, relPath);
        if (
          resolvedDisk.startsWith(apkPublicRoot + path.sep) &&
          hasValidApkBinaryAtPath(resolvedDisk)
        ) {
          res.setHeader(
            'Content-Type',
            'application/vnd.android.package-archive'
          );
          res.setHeader('Cache-Control', 'no-cache');
          res.download(resolvedDisk, path.basename(resolvedDisk));
          return;
        }
      }
    }

    if (localDiskFile) {
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Cache-Control', 'no-cache');
      res.download(localDiskFile.disk, localDiskFile.fileName);
      return;
    }

    res.status(404).json({
      error: 'لم يتم إرفاق ملف APK موقّع بعد في الخادم أو إعدادات الإدارة.',
      packageId: KANZ_APK_PACKAGE_ID,
      webApkReady: true,
    });
  });

  app.get('/api/sync/version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json({
      revision: stateRevision,
      buildId: serverBuildId,
      appVersion: KANZ_APK_VERSION,
      timestamp: Date.now(),
    });
  });

  app.get('/api/events/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const initialPayload = `event: sync\ndata: ${JSON.stringify({
      revision: stateRevision,
      buildId: serverBuildId,
    })}\n\n`;

    if (sseClients.size >= 200) {
      res.write(initialPayload);
      res.end();
      return;
    }

    sseClients.add(res);
    res.write(initialPayload);

    const keepAlive = setInterval(() => {
      if (res.writableEnded || res.destroyed) {
        clearInterval(keepAlive);
        sseClients.delete(res);
        return;
      }
      res.write(': keepalive\n\n');
    }, 25_000);
    keepAlive.unref?.();

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  function getActivePublicCategories(): PlatformCategory[] {
    const activeMainIds = new Set(
      db.categories.filter((c) => !c.parentId && c.active).map((c) => c.id)
    );
    return sortCategories(
      db.categories.filter(
        (c) => c.active && (!c.parentId || activeMainIds.has(c.parentId))
      )
    );
  }

  function getActivePublishedOffers(): BusinessOffer[] {
    const nowMs = Date.now();
    const openStoreIds = new Set(db.stores.filter((s) => s.isOpen).map((s) => s.id));
    return db.businessOffers
      .map((o) => {
        const prod = db.products.find((p) => p.id === o.productId);
        return {
          ...o,
          status: evaluateOfferEffectiveStatus(o, prod, nowMs),
        };
      })
      .filter(
        (o) => {
          const prod = db.products.find((p) => p.id === o.productId);
          const isApprovedProd =
            !prod?.moderationStatus || prod.moderationStatus === 'approved';
          return (
            isApprovedProd &&
            o.publishedToStorefront &&
            o.status === 'active' &&
            openStoreIds.has(o.storeId) &&
            o.maxQuantity - o.soldQuantity > 0
          );
        }
      );
  }

  function sanitizeProductForViewer(
    product: ProductItem,
    includePrivateFields: boolean
  ): ProductItem {
    if (includePrivateFields) return product;
    const {
      purchasePrice: _purchasePrice,
      supplierId: _supplierId,
      sku: _sku,
      stockQty: _stockQty,
      minStock: _minStock,
      trackInventory: _trackInventory,
      ...publicProduct
    } = product;
    if (Array.isArray(publicProduct.unitConversions)) {
      publicProduct.unitConversions = publicProduct.unitConversions.map(
        ({ purchasePrice: _unitPurchase, ...safeUnit }) => safeUnit
      );
    }
    if (Array.isArray(publicProduct.variants)) {
      publicProduct.variants = publicProduct.variants.map(
        ({ purchasePrice: _varPurchase, ...safeVar }) => safeVar
      );
    }
    return publicProduct;
  }

  function sanitizeStoreForPublic(store: StoreVendor): StoreVendor {
    const {
      businessSettings: _settings,
      invoiceSeq: _invoiceSeq,
      wholesaleSeq: _wholesaleSeq,
      ...safeStore
    } = store;
    return safeStore;
  }

  // Public Catalog ONLY (Zero PII, Zero Merchant Cost/Stock/Supplier, Zero Orders, Zero Transactions)
  app.get('/api/public/catalog', (req, res) => {
    const lite = req.query.lite === '1' || req.query.lite === 'true';
    const omitStatic =
      req.query.omitStatic === '1' || req.query.omitStatic === 'true';
    const sections = parseRequestedSections(req.query.sections);

    const cacheKey = `public:${lite ? 'lite' : 'full'}:${omitStatic ? 'nostatic' : 'static'}:${sections ? Array.from(sections).sort().join(',') : 'all'}`;
    const entry = responseCache.getOrCompute(cacheKey, stateRevision, () => {
      const apkInfo = getResolvedApkInfo();
      const rawStores = db.stores.filter((s) => s.isOpen).map(sanitizeStoreForPublic);
      const rawProducts = db.products
        .filter((p) => !p.moderationStatus || p.moderationStatus === 'approved')
        .map((p) => sanitizeProductForViewer(p, false));
      const rawHaraj = db.harajListings.filter(
        (l) =>
          l.status !== 'suspended' &&
          (!l.moderationStatus || l.moderationStatus === 'approved')
      );
      const rawRealEstate = (db.realEstateAds || []).filter(
        (a) =>
          a.status === 'active' &&
          (!a.moderationStatus || a.moderationStatus === 'approved') &&
          (!a.expiresAt || new Date(a.expiresAt).getTime() > Date.now())
      );

      const includeStorefront = !sections || sections.has('all') || sections.has('storefront');
      const includeHaraj = !sections || sections.has('all') || sections.has('haraj');
      const includeRealEstate = !sections || sections.has('all') || sections.has('real_estate');

      const rawCatalogPayload = {
        revision: stateRevision,
        lite,
        categories: omitStatic ? undefined : getActivePublicCategories(),
        stores: includeStorefront
          ? lite
            ? rawStores.map(applyLiteStoreProjection)
            : rawStores
          : [],
        products: includeStorefront
          ? lite
            ? rawProducts.map(applyLiteProductProjection)
            : rawProducts
          : [],
        publishedOffers: includeStorefront ? getActivePublishedOffers() : [],
        reviews: includeStorefront
          ? (db.reviews || []).slice(0, 300).map((r) => ({
              id: r.id,
              targetType: r.targetType,
              targetId: r.targetId,
              storeId: r.storeId,
              authorId: r.authorId,
              authorName: r.authorName,
              rating: r.rating,
              comment: r.comment,
              verifiedPurchase: Boolean(r.verifiedPurchase),
              createdAt: r.createdAt,
              updatedAt: r.updatedAt,
            }))
          : [],
        harajListings: includeHaraj
          ? lite
            ? rawHaraj.map(applyLiteHarajProjection)
            : rawHaraj
          : [],
        realEstateAds: includeRealEstate
          ? lite
            ? rawRealEstate.map(applyLiteRealEstateProjection)
            : rawRealEstate
          : [],
        governorates: omitStatic ? undefined : db.governorates,
        config: {
          merchantCommissionPercent: db.config.merchantCommissionPercent,
          craftsmanCommissionPercent: db.config.craftsmanCommissionPercent,
          driverDeliveryCommissionPercent:
            db.config.driverDeliveryCommissionPercent,
          directTransportCommissionPercent:
            db.config.directTransportCommissionPercent ?? 12,
          harajEscrowCommissionPercent:
            db.config.harajEscrowCommissionPercent ?? 3,
          harajFreeAdsPerUser: db.config.harajFreeAdsPerUser ?? 1,
          harajAdFee:
            db.config.harajAdFee ?? db.config.harajMonthlySubscriptionFee ?? 2000,
          harajAdDurationDays:
            db.config.harajAdDurationDays ??
            db.config.harajSubscriptionDurationDays ??
            30,
          harajMonthlySubscriptionFee:
            db.config.harajAdFee ?? db.config.harajMonthlySubscriptionFee ?? 2000,
          harajSubscriptionDurationDays:
            db.config.harajAdDurationDays ??
            db.config.harajSubscriptionDurationDays ??
            30,
          realEstateListingFee:
            db.config.realEstateListingFee ??
            db.config.realEstateMonthlySubscriptionFee ??
            3000,
          realEstateAdDurationDays:
            db.config.realEstateAdDurationDays ??
            db.config.realEstateSubscriptionDurationDays ??
            30,
          realEstateFreeAdsPerUser: db.config.realEstateFreeAdsPerUser ?? 1,
          realEstateMonthlySubscriptionFee:
            db.config.realEstateListingFee ??
            db.config.realEstateMonthlySubscriptionFee ??
            3000,
          realEstateSubscriptionDurationDays:
            db.config.realEstateAdDurationDays ??
            db.config.realEstateSubscriptionDurationDays ??
            30,
          jobsConfig: normalizeJobsSectionConfig(
            db.config.jobsConfig || DEFAULT_JOBS_SECTION_CONFIG
          ),
          transportVehicleMultipliers: db.config.transportVehicleMultipliers,
          interDistrictSurcharge: db.config.interDistrictSurcharge,
          interGovernorateSurcharge: db.config.interGovernorateSurcharge,
          requireWhatsappOtp: db.config.requireWhatsappOtp,
          requireAdminApprovalForAll: db.config.requireAdminApprovalForAll,
          escrowAutoHold: db.config.escrowAutoHold,
          supportWhatsappNumber: db.config.supportWhatsappNumber,
          platformJaibAccount: db.config.platformJaibAccount,
          platformOneCashAccount: db.config.platformOneCashAccount,
          apkDownloadUrl: apkInfo.downloadUrl || '',
          taxVatPercent: db.config.taxVatPercent ?? 0,
          paymentMethods: getActivePaymentMethods(
            mergePaymentMethods(db.config.paymentMethods, db.config),
            db.config
          ).map(sanitizePaymentMethodForPublic),
          roleEntryPermissions: db.config.roleEntryPermissions,
          siteContent: mergeSiteContent(db.config.siteContent),
          aiAssistantSettings: mergeAiAssistantSettings(db.config.aiAssistantSettings),
          sovereignSpeechLexicon: (db.sovereignPronunciationRules || []).filter(
            (r) => r.active
          ),
          currencyConfig: sanitizeCurrencyConfig(
            db.config.currencyConfig,
            DEFAULT_CURRENCY_CONFIG
          ),
        },
      };
      return globalInlineMediaStore.externalizeInValue(rawCatalogPayload).value;
    });

    negotiateAndSendCachedPayload(req, res, entry, responseCache);
  });

  function buildAuthenticatedStateForActor(
    actor: PlatformUser,
    optionsSlice: {
      limit: number;
      offset: number;
      sectionsRaw?: unknown;
      lite?: boolean;
      omitStatic?: boolean;
    }
  ) {
    const { limit, offset, sectionsRaw, lite = false, omitStatic = false } = optionsSlice;
    const requestedScopes = parseRequestedSections(sectionsRaw);
    const scopesKey = requestedScopes
      ? Array.from(requestedScopes).sort().join(',')
      : 'full';
    const cacheKey = `state:${actor.id}:${actor.role}:${actor.tokenVersion ?? 1}:${limit}:${offset}:${scopesKey}:${lite ? '1' : '0'}:${omitStatic ? '1' : '0'}`;

    return responseCache.getOrCompute(cacheKey, stateRevision, () => {
      const isAdminOrStaff =
        actor.role === 'admin' ||
        actor.role === 'staff' ||
        hasPermission(actor, 'admin_dashboard');

      const storesById = buildIdIndex(db.stores);
      const visibleOrdersAll = isAdminOrStaff
        ? db.orders
        : getVisibleOrdersForUser(actor, db.orders, db.stores);
      const pagedOrders = visibleOrdersAll
        .slice(offset, offset + limit)
        .map((o) => sanitizeOrderForActor(o, actor, storesById));

      const visibleOrderIds = new Set(visibleOrdersAll.map((o) => o.id));
      const scopedTransactions = (
        isAdminOrStaff
          ? db.transactions
          : getTransactionsForUser(actor, db.transactions, db.stores)
      ).slice(offset, offset + limit);

      const scopedChatMessages = isAdminOrStaff
        ? db.chatMessages.slice(-limit)
        : db.chatMessages.filter((m) => visibleOrderIds.has(m.orderId));

      const scopedUsers = isAdminOrStaff
        ? db.users.map(sanitizeUser)
        : [sanitizeUser(actor)];

      const canViewAuditLogs =
        actor.role === 'admin' ||
        hasPermission(actor, 'manage_security') ||
        hasPermission(actor, 'admin_dashboard');

      const canViewAllCategories =
        actor.role === 'admin' ||
        hasPermission(actor, 'manage_catalog') ||
        hasPermission(actor, 'admin_dashboard');

      const scopedCraftQuotes = isAdminOrStaff
        ? db.craftQuotes
        : db.craftQuotes.filter(
            (q) => q.customerId === actor.id || q.craftsmanUserId === actor.id
          );
      const scopedFavoriteStores = db.favoriteStores.filter(
        (f) => f.userId === actor.id
      );
      const accessibleStoreIds = new Set(
        getAccessibleBusinessStores(db, actor).map((s) => s.store.id)
      );
      const scopedPlatformDocuments = isAdminOrStaff
        ? db.platformDocuments.slice(0, limit)
        : db.platformDocuments
            .filter(
              (doc) =>
                doc.sentByUserId === actor.id ||
                (doc.storeId && accessibleStoreIds.has(doc.storeId)) ||
                (doc.orderId && visibleOrderIds.has(doc.orderId))
            )
            .slice(0, limit);

      const scopedDirectRequests = isAdminOrStaff
        ? db.directTransportRequests
        : actor.role === 'driver'
          ? db.directTransportRequests.filter(
              (r) =>
                r.status === 'open' ||
                r.driverId === actor.id ||
                r.customerId === actor.id
            )
          : db.directTransportRequests.filter((r) => r.customerId === actor.id);
      const visibleRequestIds = new Set(scopedDirectRequests.map((r) => r.id));
      const scopedTransportBids = isAdminOrStaff
        ? db.transportBids
        : db.transportBids.filter(
            (b) => b.driverId === actor.id || visibleRequestIds.has(b.requestId)
          );
      const scopedHarajListings = isAdminOrStaff
        ? db.harajListings
        : db.harajListings.filter(
            (l) =>
              l.sellerId === actor.id ||
              (l.status !== 'suspended' &&
                (!l.moderationStatus || l.moderationStatus === 'approved'))
          );
      const visibleHarajIds = new Set(scopedHarajListings.map((l) => l.id));
      const scopedHarajMessages = db.harajMessages.filter((m) =>
        visibleHarajIds.has(m.listingId)
      );
      const scopedHarajReports = isAdminOrStaff
        ? db.harajReports
        : db.harajReports.filter((r) => r.reporterId === actor.id);

      const scopedRealEstateAds = isAdminOrStaff
        ? db.realEstateAds || []
        : (db.realEstateAds || []).filter(
            (a) =>
              a.publisherId === actor.id ||
              (a.status === 'active' &&
                (!a.moderationStatus || a.moderationStatus === 'approved') &&
                (!a.expiresAt || new Date(a.expiresAt).getTime() > Date.now()))
          );

      const rawFullData = {
        users: scopedUsers,
        categories: canViewAllCategories
          ? sortCategories(db.categories)
          : getActivePublicCategories(),
        stores: isAdminOrStaff
          ? db.stores
          : db.stores.map((s) =>
              accessibleStoreIds.has(s.id) ? s : sanitizeStoreForPublic(s)
            ),
        products: db.products
          .filter(
            (p) =>
              isAdminOrStaff ||
              accessibleStoreIds.has(p.storeId) ||
              !p.moderationStatus ||
              p.moderationStatus === 'approved'
          )
          .map((p) =>
            sanitizeProductForViewer(
              p,
              isAdminOrStaff || accessibleStoreIds.has(p.storeId)
            )
          ),
        publishedOffers: getActivePublishedOffers(),
        reviews: (db.reviews || []).slice(0, 400).map((r) => ({
          id: r.id,
          targetType: r.targetType,
          targetId: r.targetId,
          storeId: r.storeId,
          authorId: r.authorId,
          authorName: r.authorName,
          rating: r.rating,
          comment: r.comment,
          verifiedPurchase: Boolean(r.verifiedPurchase),
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        })),
        storageRequests: isAdminOrStaff
          ? db.storageRequests || []
          : (db.storageRequests || []).filter((sr) =>
              accessibleStoreIds.has(sr.storeId)
            ),
        storeMemberships: db.storeMembers.filter(
          (m) => m.userId === actor.id && m.active
        ),
        barcodeCatalog: db.barcodeCatalog,
        orders: pagedOrders,
        craftQuotes: scopedCraftQuotes,
        favoriteStores: scopedFavoriteStores,
        transactions: scopedTransactions,
        chatMessages: scopedChatMessages,
        auditLogs: canViewAuditLogs ? db.auditLogs.slice(0, limit) : [],
        platformDocuments: scopedPlatformDocuments,
        directTransportRequests: scopedDirectRequests,
        transportBids: scopedTransportBids,
        harajListings: scopedHarajListings,
        harajMessages: scopedHarajMessages,
        harajReports: scopedHarajReports,
        contentReports:
          canViewAllCategories || canViewAuditLogs
            ? db.contentReports || []
            : (db.contentReports || []).filter(
                (r) => r.reporterId === actor.id || r.ownerUserId === actor.id
              ),
        realEstateAds: scopedRealEstateAds,
        driverWallet:
          actor.role === 'driver' ? getOrCreateDriverWallet(actor) : undefined,
        driverWallets: isAdminOrStaff ? db.driverWallets : undefined,
        customerTrustScore:
          actor.role === 'customer'
            ? getOrCreateCustomerTrustScore(actor)
            : undefined,
        customerTrustScores: isAdminOrStaff ? db.customerTrustScores : undefined,
        notifications: (db.notifications || [])
          .filter((n) => n.userId === actor.id)
          .slice(0, 80),
        notificationPreferences: getOrCreateNotificationPrefs(actor),
        config: {
          ...db.config,
          sovereignSpeechLexicon: (db.sovereignPronunciationRules || []).filter(
            (r) => r.active
          ),
        },
        governorates: db.governorates,
      };

      if (!requestedScopes && !lite && !omitStatic) {
        return {
          revision: stateRevision,
          ...rawFullData,
        };
      }

      return buildScopedStateResponse({
        revision: stateRevision,
        scopes: requestedScopes,
        lite,
        omitStatic,
        data: globalInlineMediaStore.externalizeInValue(rawFullData).value,
      });
    });
  }

  // Authenticated, Role-Scoped State Snapshot (Strictly Requires Valid Session & Active Account)
  // Supports ?sections=core,storefront,... &lite=1 &omitStatic=1 &sinceRevision=N + ETag 304
  app.get('/api/state', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const sinceRevRaw = req.query.sinceRevision;
    if (
      sinceRevRaw !== undefined &&
      Number(sinceRevRaw) === stateRevision
    ) {
      responseCache.stats.notModifiedHits += 1;
      res.status(304).end();
      return;
    }

    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
    const offset = Math.max(0, Number(req.query.offset || 0));
    const lite = req.query.lite === '1' || req.query.lite === 'true';
    const omitStatic =
      req.query.omitStatic === '1' || req.query.omitStatic === 'true';

    const entry = buildAuthenticatedStateForActor(actor, {
      limit,
      offset,
      sectionsRaw: req.query.sections,
      lite,
      omitStatic,
    });
    negotiateAndSendCachedPayload(req, res, entry, responseCache);
  });

  // Decoupled Bootstrap State (Lightweight core shell + active user profile + initial view)
  app.get('/api/state/bootstrap', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const uiSection = String(req.query.section || 'storefront');
    const lite = req.query.lite === '1' || req.query.lite === 'true';
    const omitStatic =
      req.query.omitStatic === '1' || req.query.omitStatic === 'true';
    const scopes = resolveSectionsForUiRoute(uiSection).join(',');

    const entry = buildAuthenticatedStateForActor(actor, {
      limit: 80,
      offset: 0,
      sectionsRaw: scopes,
      lite,
      omitStatic,
    });
    negotiateAndSendCachedPayload(req, res, entry, responseCache);
  });

  // Decoupled Section State (On-demand slice per UI section)
  app.get('/api/state/section/:section', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const uiSection = String(req.params.section || 'storefront');
    const lite = req.query.lite === '1' || req.query.lite === 'true';
    const omitStatic =
      req.query.omitStatic !== '0' && req.query.omitStatic !== 'false';
    const scopes = resolveSectionsForUiRoute(uiSection).join(',');

    const entry = buildAuthenticatedStateForActor(actor, {
      limit: 100,
      offset: 0,
      sectionsRaw: scopes,
      lite,
      omitStatic,
    });
    negotiateAndSendCachedPayload(req, res, entry, responseCache);
  });

  // Web Push & Synchronized Cross-Section Notifications
  app.get('/api/push/vapid-public-key', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const publicKey = getWebPushPublicKey(options.pushKeysFilePath);
    res.json({
      enabled: Boolean(publicKey),
      publicKey,
    });
  });

  app.post('/api/push/subscribe', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const { subscription } = (req.body || {}) as {
        subscription?: PlatformPushSubscription;
      };
      if (
        !subscription ||
        typeof subscription.endpoint !== 'string' ||
        !subscription.endpoint.startsWith('https://') ||
        !subscription.keys?.p256dh ||
        !subscription.keys?.auth
      ) {
        res.status(400).json({ error: 'بيانات اشتراك إشعارات الجوال غير صالحة.' });
        return;
      }
      const user = db.users.find((u) => u.id === actor.id);
      if (!user) {
        res.status(404).json({ error: 'المستخدم غير موجود.' });
        return;
      }
      const existing = Array.isArray(user.pushSubscriptions)
        ? user.pushSubscriptions.filter((s) => s.endpoint !== subscription.endpoint)
        : [];
      user.pushSubscriptions = [
        {
          endpoint: subscription.endpoint.trim(),
          expirationTime: subscription.expirationTime ?? null,
          keys: {
            p256dh: subscription.keys.p256dh,
            auth: subscription.keys.auth,
          },
          createdAt: new Date().toISOString(),
        },
        ...existing,
      ].slice(0, 10);

      const prefs = getOrCreateNotificationPrefs(user);
      prefs.mobilePushEnabled = true;
      prefs.updatedAt = new Date().toISOString();

      saveDb();
      res.status(201).json({
        subscribed: true,
        subscriptionsCount: user.pushSubscriptions.length,
        preferences: prefs,
      });
    });
  });

  const handleUnsubscribePush = async (req: express.Request, res: express.Response) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const endpoint =
        typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
      const user = db.users.find((u) => u.id === actor.id);
      if (!user) {
        res.status(404).json({ error: 'المستخدم غير موجود.' });
        return;
      }
      if (endpoint) {
        user.pushSubscriptions = (user.pushSubscriptions || []).filter(
          (s) => s.endpoint !== endpoint
        );
      } else {
        user.pushSubscriptions = [];
      }
      saveDb();
      res.json({
        subscribed: (user.pushSubscriptions || []).length > 0,
        subscriptionsCount: (user.pushSubscriptions || []).length,
      });
    });
  };
  app.post('/api/push/unsubscribe', handleUnsubscribePush);
  app.delete('/api/push/unsubscribe', handleUnsubscribePush);

  app.get('/api/notifications', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const sectionFilter =
      typeof req.query.section === 'string' ? req.query.section.trim() : '';
    const unreadOnly = req.query.unreadOnly === 'true';

    const userNotifications = (db.notifications || []).filter(
      (n) => n.userId === actor.id
    );
    const filtered = userNotifications.filter((n) => {
      if (sectionFilter && n.section !== sectionFilter) return false;
      if (unreadOnly && n.read) return false;
      return true;
    });

    res.json({
      notifications: filtered.slice(0, 100),
      unreadCount: userNotifications.filter((n) => !n.read).length,
      preferences: getOrCreateNotificationPrefs(actor),
    });
  });

  app.put('/api/notifications/preferences', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const existing = getOrCreateNotificationPrefs(actor);
      const next = sanitizeNotificationPreferences(
        req.body as Partial<UserNotificationPreferences>,
        actor.id,
        db.stores,
        db.products,
        existing
      );
      db.notificationPreferences[actor.id] = next;
      emitRealtimeEvent({
        type: 'notification:prefs_updated',
        targetUserIds: [actor.id],
        payload: { preferences: next },
      });
      saveDb();
      res.json({ preferences: next });
    });
  });

  app.post('/api/notifications/follow', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const { targetType, targetId, action } = (req.body || {}) as {
        targetType?: 'store' | 'product';
        targetId?: string;
        action?: 'follow' | 'unfollow' | 'toggle';
      };

      if (
        (targetType !== 'store' && targetType !== 'product') ||
        typeof targetId !== 'string' ||
        !targetId.trim()
      ) {
        res.status(400).json({ error: 'يرجى تحديد نوع ومعرف المتجر أو السلعة.' });
        return;
      }

      const cleanId = targetId.trim();
      let label = '';
      let storeId: string | undefined;

      if (targetType === 'store') {
        const store = db.stores.find((s) => s.id === cleanId);
        if (!store) {
          res.status(404).json({ error: 'المتجر المحدد غير موجود.' });
          return;
        }
        label = store.name;
        storeId = store.id;
      } else {
        const product = db.products.find((p) => p.id === cleanId);
        if (!product) {
          res.status(404).json({ error: 'السلعة المحددة غير موجودة.' });
          return;
        }
        label = product.title;
        storeId = product.storeId;
      }

      const existing = getOrCreateNotificationPrefs(actor);
      const mode =
        action === 'follow' || action === 'unfollow' ? action : 'toggle';
      const result = toggleFollowedTarget(
        existing,
        { targetType, targetId: cleanId, label, storeId },
        mode
      );
      db.notificationPreferences[actor.id] = result.prefs;

      emitRealtimeEvent({
        type: 'notification:prefs_updated',
        targetUserIds: [actor.id],
        payload: { preferences: result.prefs },
      });
      saveDb();
      res.json({
        following: result.following,
        preferences: result.prefs,
      });
    });
  });

  app.post('/api/notifications/read', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const notificationId =
        typeof req.body?.notificationId === 'string'
          ? req.body.notificationId.trim()
          : '';
      let changed = false;
      for (const n of db.notifications) {
        if (n.userId !== actor.id) continue;
        if (!notificationId || n.id === notificationId) {
          if (!n.read) {
            n.read = true;
            changed = true;
          }
        }
      }
      if (changed) {
        emitRealtimeEvent({
          type: 'notification:read_updated',
          targetUserIds: [actor.id],
          payload: { notificationId: notificationId || null },
        });
        saveDb();
      }
      const unreadCount = db.notifications.filter(
        (n) => n.userId === actor.id && !n.read
      ).length;
      res.json({ ok: true, unreadCount });
    });
  });

  app.post('/api/notifications/read-all', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      let changed = false;
      for (const n of db.notifications) {
        if (n.userId === actor.id && !n.read) {
          n.read = true;
          changed = true;
        }
      }
      if (changed) {
        emitRealtimeEvent({
          type: 'notification:read_updated',
          targetUserIds: [actor.id],
          payload: { notificationId: null },
        });
        saveDb();
      }
      res.json({ ok: true, unreadCount: 0 });
    });
  });

  app.delete('/api/notifications/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const before = db.notifications.length;
      db.notifications = db.notifications.filter(
        (n) => !(n.id === req.params.id && n.userId === actor.id)
      );
      if (db.notifications.length !== before) {
        saveDb();
      }
      res.json({ ok: true });
    });
  });

  app.post('/api/notifications/test', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const prefs = getOrCreateNotificationPrefs(actor);
      const section: NotificationSection =
        prefs.enabledSections[0] || 'storefront';
      const eventType: NotificationEventType =
        prefs.enabledEventTypes[0] || 'system_alert';
      const created = dispatchPlatformNotification({
        section,
        eventType,
        kind: 'system:alert',
        title: 'تنبيه تجريبي متزامن من كنز اليمن',
        body: 'الإشعارات مفعلة ومتزامنة بنجاح على هذا الجهاز وفي جميع الأقسام.',
        targetUserIds: [actor.id],
        allowSelf: true,
        url: `/?section=${section}`,
      });
      saveDb();
      res.status(201).json({ notification: created[0] || null });
    });
  });

  // Bootstrap Status (Preview First-Run Admin Password Setup)
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    const adminUsers = db.users.filter((u) => u.role === 'admin');
    const hasAdminWithPassword = adminUsers.some((u) =>
      Boolean(u.passwordHash && u.passwordHash.startsWith('scrypt$'))
    );
    res.json({
      needsAdminBootstrap: !hasAdminWithPassword,
      hasAdminAccount: adminUsers.length > 0,
      adminIdentifierHint: !hasAdminWithPassword
        ? adminUsers[0]?.username || adminUsers[0]?.phone || 'admin.demo'
        : undefined,
    });
  });

  // Reset Admin Bootstrap State (Restricted to authenticated admin with manage_security)
  app.post('/api/auth/reset-bootstrap', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_security');
    if (!actor) return;
    if (actor.role !== 'admin') {
      res.status(403).json({
        error: 'هذا الإجراء محصور بحساب المدير العام فقط.',
      });
      return;
    }
    if (!checkRateLimit(req, res, 'reset-bootstrap', 4, 60_000, actor.id)) return;
    await withDbLock(() => {
      for (const u of db.users) {
        if (u.role === 'admin') {
          u.passwordHash = undefined;
          u.mustResetPassword = true;
        }
      }
      appendAudit(
        actor.name,
        actor.role,
        'إعادة تعيين حالة تهيئة كلمة مرور الإدارة',
        actor.phone,
        'critical'
      );
      saveDb();
      res.json({ ok: true, message: 'تمت إعادة تعيين رسالة وضبط الإدارة لمرة واحدة بنجاح.' });
    });
  });

  // One-Time Initial Admin Password Setup (Permanently locks after first admin password exists)
  app.post('/api/auth/bootstrap-admin', async (req, res) => {
    if (!checkRateLimit(req, res, 'bootstrap', 10, 60_000)) return;
    await withDbLock(() => {
      const hasAdminWithPassword = db.users.some(
        (u) =>
          u.role === 'admin' &&
          Boolean(u.passwordHash && u.passwordHash.startsWith('scrypt$'))
      );
      if (hasAdminWithPassword) {
        res.status(403).json({
          error: 'تم إعداد كلمة مرور المدير العام مسبقاً ولا يمكن إعادة تعيينها عبر هذا المسار.',
        });
        return;
      }

      const { password, identifier } = req.body as {
        password?: string;
        identifier?: string;
      };
      const passCheck = validateStrongPassword(password);
      if (!passCheck.valid) {
        res.status(400).json({ error: passCheck.error });
        return;
      }

      let adminUser = db.users.find((u) => u.role === 'admin');
      if (!adminUser) {
        adminUser = {
          id: `usr-admin-${Date.now()}`,
          username: (identifier || 'admin.demo').trim(),
          name: 'مدير النظام العام',
          phone: '770338281',
          email: 'admin@kanz-ye.local',
          role: 'admin',
          staffTitle: 'المدير العام والمالك',
          permissions: [...ALL_PERMISSIONS],
          governorate: 'أمانة العاصمة',
          district: 'السبعين',
          whatsappVerified: true,
          accountStatus: 'active',
          walletBalance: 0,
          preferredWallet: 'jaib',
          walletNumber: '770338281',
          rating: 5,
          tokenVersion: 1,
          createdAt: new Date().toISOString(),
        };
        db.users.unshift(adminUser);
      } else if (identifier && identifier.trim().length >= 3) {
        adminUser.username = identifier.trim();
      }

      adminUser.passwordHash = hashPassword(password!.trim());
      adminUser.mustResetPassword = false;
      adminUser.tokenVersion = (adminUser.tokenVersion ?? 1) + 1;
      adminUser.accountStatus = 'active';
      sessionManager.revokeAllForUser(adminUser.id);

      appendAudit(
        adminUser.name,
        'admin',
        'تفعيل كلمة المرور المشفرة للوحة الإدارة عند التشغيل الأول',
        adminUser.username || adminUser.phone,
        'warning'
      );
      saveDb();

      const session = issueSessionResponse(req, res, adminUser);
      res.json({
        user: session.user,
        token: session.token,
        config: db.config,
      });
    });
  });

  // Current Authenticated Session Info (Works for active AND pending_approval users)
  app.get('/api/auth/me', (req, res) => {
    const presentedToken = extractBearerOrCookieToken(req);
    const spoofHeader = req.header('x-actor-id');
    const actor = resolveActor(req);
    if (!actor) {
      if (presentedToken || spoofHeader) {
        res.status(401).json({ error: 'جلسة غير صالحة أو منتهية.' });
        return;
      }
      const apkInfo = getResolvedApkInfo();
      res.json({
        authenticated: false,
        user: null,
        config: {
          merchantCommissionPercent: db.config.merchantCommissionPercent,
          craftsmanCommissionPercent: db.config.craftsmanCommissionPercent,
          driverDeliveryCommissionPercent:
            db.config.driverDeliveryCommissionPercent,
          interDistrictSurcharge: db.config.interDistrictSurcharge,
          interGovernorateSurcharge: db.config.interGovernorateSurcharge,
          requireWhatsappOtp: db.config.requireWhatsappOtp,
          requireAdminApprovalForAll: db.config.requireAdminApprovalForAll,
          escrowAutoHold: db.config.escrowAutoHold,
          supportWhatsappNumber: db.config.supportWhatsappNumber,
          platformJaibAccount: db.config.platformJaibAccount,
          platformOneCashAccount: db.config.platformOneCashAccount,
          apkDownloadUrl: apkInfo.downloadUrl || '',
          roleEntryPermissions: db.config.roleEntryPermissions,
          siteContent: mergeSiteContent(db.config.siteContent),
        },
      });
      return;
    }
    const apkInfo = getResolvedApkInfo();
    res.json({
      authenticated: true,
      user: sanitizeUser(actor),
      config: {
        ...db.config,
        apkDownloadUrl: db.config.apkDownloadUrl || apkInfo.downloadUrl || '',
        siteContent: mergeSiteContent(db.config.siteContent),
      },
    });
  });

  // Logout & Revoke Session
  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerOrCookieToken(req);
    const actor = resolveActor(req);
    if (req.body?.allDevices && actor) {
      sessionManager.revokeAllForUser(actor.id);
    } else if (token) {
      sessionManager.revokeSession(token);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Hardened Login (Password via scrypt OR verified 'login' OTP; NEVER trusts googleVerified or hardcoded passwords)
  app.post('/api/auth/login', async (req, res) => {
    const { identifier, password, otpCode, challengeId } = req.body as {
      identifier?: string;
      password?: string;
      otpCode?: string;
      challengeId?: string;
    };

    if (
      !checkRateLimit(
        req,
        res,
        'login',
        15,
        60_000,
        (identifier || '').trim().toLowerCase()
      )
    ) {
      return;
    }

    await withDbLock(async () => {
      if (!identifier || !identifier.trim()) {
        res.status(401).json({
          error: 'بيانات المصادقة غير مكتملة. يرجى إدخال اسم المستخدم أو رقم الجوال وكلمة المرور.',
        });
        return;
      }

      const user = findUserByIdentifier(db.users, identifier, normalizeYemeniPhone);
      if (!user) {
        res.status(401).json({
          error: 'بيانات الدخول غير صحيحة. يرجى التحقق والمحاولة مجدداً.',
        });
        return;
      }

      if (user.accountStatus === 'suspended') {
        res.status(403).json({
          error: 'هذا الحساب موقوف من الإدارة ولا يمكنه تسجيل الدخول.',
        });
        return;
      }

      let authenticated = false;

      if (otpCode && otpCode.trim()) {
        const cleanChallengeId = challengeId?.trim();
        if (!cleanChallengeId) {
          res.status(400).json({
            error: 'مرجع تحدي التحقق مطلوب لتأكيد تسجيل الدخول.',
          });
          return;
        }
        const otpEntry = otpStore.get(user.phone);
        if (
          !otpEntry ||
          otpEntry.purpose !== 'login' ||
          Date.now() > otpEntry.expiresAt ||
          otpEntry.challengeId !== cleanChallengeId
        ) {
          res.status(401).json({
            error: 'كود التحقق غير صحيح أو منتهي الصلاحية.',
          });
          return;
        }
        if (otpEntry.attempts >= 5) {
          res.status(429).json({
            error: 'تم تجاوز عدد محاولات التحقق المسموح بها.',
          });
          return;
        }
        otpEntry.attempts += 1;
        const codeValid = verifyOtpCodeHash({
          phone: otpEntry.phone,
          purpose: 'login',
          challengeId: otpEntry.challengeId,
          code: otpCode.trim(),
          expectedHash: otpEntry.codeHash,
          secret: options.sessionSecret,
        });
        if (!codeValid) {
          res.status(401).json({
            error: 'كود التحقق غير صحيح أو منتهي الصلاحية.',
          });
          return;
        }
        otpStore.delete(user.phone);
        authenticated = true;
      } else if (password && password.trim()) {
        const candidatePass = password.trim();
        authenticated = await verifyPasswordAsync(candidatePass, user.passwordHash);
        if (!authenticated) {
          if (!user.passwordHash) {
            res.status(401).json({
              error:
                'كلمة مرور هذا الحساب غير مفعلة بعد. استخدم بوابة "نسيت كلمة المرور" أو الإعداد الأول لتعيين كلمة مرور قوية.',
            });
            return;
          }
          appendAudit(
            user.name,
            user.role,
            `محاولة دخول بكلمة مرور غير صحيحة (${user.username || user.phone})`,
            user.phone,
            'warning'
          );
          saveDb();
          res.status(401).json({
            error: 'كلمة المرور غير صحيحة. يرجى التأكد والمحاولة مجدداً.',
          });
          return;
        }
      } else {
        res.status(401).json({
          error: 'يرجى إدخال كلمة المرور أو رمز التحقق الموثق.',
        });
        return;
      }

      if (!authenticated) {
        res.status(401).json({ error: 'فشل التحقق من الهوية.' });
        return;
      }

      if (!Array.isArray(user.permissions) || user.permissions.length === 0) {
        user.permissions = getDefaultPermissionsForRole(
          user.role,
          db.config.roleEntryPermissions
        );
      }

      appendAudit(
        user.name,
        user.role,
        `تسجيل دخول موثق للحساب (${user.accountStatus})`,
        user.username || user.phone,
        user.accountStatus === 'active' ? 'info' : 'warning'
      );
      saveDb();

      const session = issueSessionResponse(req, res, user);
      res.json({
        user: session.user,
        token: session.token,
        config: db.config,
      });
    });
  });

  // Firebase ID Token Login (Cryptographically Verified Server-Side via firebase-admin)
  app.post('/api/auth/firebase-login', async (req, res) => {
    if (!checkRateLimit(req, res, 'firebase-login', 15, 60_000)) return;
    const { idToken } = req.body as { idToken?: string };
    if (!idToken || typeof idToken !== 'string') {
      res.status(401).json({ error: 'رمز Firebase ID غير صالح أو مفقود.' });
      return;
    }

    const decoded = await verifyFirebaseIdToken(idToken);
    if (!decoded || !decoded.uid) {
      res.status(401).json({ error: 'فشل التحقق من رمز Firebase ID.' });
      return;
    }

    await withDbLock(() => {
      let user = db.users.find((u) => u.uid === decoded.uid);
      if (!user && decoded.email && decoded.email_verified === true) {
        const matchedByEmail = db.users.find(
          (u) =>
            u.email &&
            u.email.toLowerCase() === decoded.email!.trim().toLowerCase()
        );
        if (matchedByEmail && matchedByEmail.role !== 'admin') {
          matchedByEmail.uid = decoded.uid;
          user = matchedByEmail;
        }
      }

      if (!user) {
        res.status(404).json({
          error: 'لا يوجد حساب مرتبط بهوية Firebase هذه بعد.',
        });
        return;
      }
      if (user.accountStatus === 'suspended') {
        res.status(403).json({
          error: 'هذا الحساب موقوف من الإدارة ولا يمكنه تسجيل الدخول.',
        });
        return;
      }

      appendAudit(
        user.name,
        user.role,
        'تسجيل دخول عبر Firebase ID Token الموثق',
        user.uid || user.phone,
        'info'
      );
      saveDb();
      if (useSql) {
        void upsertUserByUid(
          decoded.uid,
          decoded.email || user.email || '',
          user
        ).catch((err) => {
          console.error('SQL user upsert warning:', err);
        });
      }

      const session = issueSessionResponse(req, res, user);
      res.json({
        user: session.user,
        token: session.token,
        config: db.config,
      });
    });
  });

  // WhatsApp Webhook Verification & Fail-Closed HMAC Inbound Handler
  app.get('/api/webhooks/whatsapp', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const expectedToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() || '';
    if (mode === 'subscribe' && expectedToken && token === expectedToken) {
      res.status(200).send(challenge);
      return;
    }
    res.sendStatus(403);
  });

  app.post('/api/webhooks/whatsapp', async (req, res) => {
    const rawBody = (req as RequestWithRawBody).rawBody;
    const signature = req.header('x-hub-signature-256');
    const appSecret = process.env.META_WHATSAPP_APP_SECRET;

    if (!verifyMetaWebhookSignature(rawBody, signature, appSecret)) {
      res.status(401).json({
        error: 'توقيع Meta Webhook غير صالح أو سر التحقق غير مهيأ.',
      });
      return;
    }

    await withDbLock(() => {
      try {
        const entries = (req.body?.entry || []) as Array<{
          changes?: Array<{
            value?: {
              messages?: Array<{
                from?: string;
                text?: { body?: string };
              }>;
            };
          }>;
        }>;
        for (const entry of entries) {
          for (const change of entry.changes || []) {
            for (const msg of change.value?.messages || []) {
              const fromPhone = normalizeYemeniPhone(msg.from || '');
              const textBody = msg.text?.body || '';
              const otp = otpStore.get(fromPhone);
              if (
                otp &&
                Date.now() <= otp.expiresAt &&
                textBody.includes(otp.challengeId)
              ) {
                otp.whatsappMessageDispatched = true;
                otp.whatsappDispatchedAt = new Date().toISOString();
                otp.verified = true;
                appendAudit(
                  otp.name,
                  otp.role,
                  `تأكيد تلقائي عبر رسالة واتساب موقعة من ${fromPhone}`,
                  otp.challengeId,
                  'info'
                );
                saveDb();
              }
            }
          }
        }
      } catch (err) {
        console.warn('WhatsApp webhook processing error:', err);
      }
      res.sendStatus(200);
    });
  });

  // Free Telegram Bot Webhook (Fail-Closed Secret Header + Contact Phone Ownership Check)
  app.post('/api/webhooks/telegram', async (req, res) => {
    const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim() || '';
    const providedSecret = req.header('x-telegram-bot-api-secret-token') || '';
    if (!expectedSecret || !providedSecret) {
      res.status(401).json({ error: 'توقيع بوت تيليجرام مفقود أو غير مهيأ.' });
      return;
    }
    const expectedBuf = Buffer.from(expectedSecret, 'utf8');
    const providedBuf = Buffer.from(providedSecret, 'utf8');
    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      res.status(401).json({ error: 'توقيع بوت تيليجرام غير صالح.' });
      return;
    }

    const effectiveEnv = getEffectiveOtpEnv();
    const botToken = effectiveEnv.TELEGRAM_BOT_TOKEN?.trim() || '';
    await withDbLock(async () => {
      try {
        const message = req.body?.message as
          | {
              text?: string;
              chat?: { id?: number | string };
              from?: { id?: number; first_name?: string };
              contact?: { phone_number?: string; user_id?: number };
            }
          | undefined;
        const chatId = message?.chat?.id;
        if (!chatId) {
          res.sendStatus(200);
          return;
        }

        const text = (message?.text || '').trim();
        if (text.startsWith('/start')) {
          const parts = text.split(/\s+/);
          const challengeId = (parts[1] || '').trim();
          let matched: OtpEntry | undefined;
          for (const entry of otpStore.values()) {
            if (
              entry.challengeId === challengeId &&
              Date.now() <= entry.expiresAt
            ) {
              matched = entry;
              break;
            }
          }
          if (matched) {
            matched.telegramChatId = chatId;
            if (botToken) {
              await sendTelegramBotMessage({
                botToken,
                chatId,
                text: `أهلاً ${matched.name} في بوت التحقق المجاني لمنصة كنز اليمن (المرجع: ${matched.challengeId}).\nاضغط الزر بالأسفل لمشاركة رقم هاتفك وتأكيد الحساب فوراً ومجاناً.`,
                requestContactButton: true,
                fetchImpl: options.otpFetchImpl,
              });
            }
          } else if (botToken) {
            await sendTelegramBotMessage({
              botToken,
              chatId,
              text: 'يرجى بدء التحقق من داخل تطبيق كنز اليمن أولاً للحصول على رابط تفعيل صالح.',
              fetchImpl: options.otpFetchImpl,
            });
          }
          res.sendStatus(200);
          return;
        }

        if (message?.contact?.phone_number) {
          const senderId = message.from?.id;
          const contactUserId = message.contact.user_id;
          if (!senderId || !contactUserId || senderId !== contactUserId) {
            if (botToken) {
              await sendTelegramBotMessage({
                botToken,
                chatId,
                text: 'يرجى مشاركة رقم هاتفك الشخصي عبر الزر المخصص وليس جهة اتصال أخرى.',
                fetchImpl: options.otpFetchImpl,
              });
            }
            res.sendStatus(200);
            return;
          }

          let matchedEntry: OtpEntry | undefined;
          for (const entry of otpStore.values()) {
            if (
              Date.now() <= entry.expiresAt &&
              (entry.telegramChatId === chatId ||
                doesFirebasePhoneMatchYemeniPhone(
                  message.contact.phone_number,
                  entry.phone
                ))
            ) {
              if (
                doesFirebasePhoneMatchYemeniPhone(
                  message.contact.phone_number,
                  entry.phone
                )
              ) {
                matchedEntry = entry;
                break;
              }
            }
          }

          if (matchedEntry) {
            matchedEntry.whatsappMessageDispatched = true;
            matchedEntry.whatsappDispatchedAt = new Date().toISOString();
            matchedEntry.deliveryMode = 'telegram_bot';
            matchedEntry.verified = true;
            appendAudit(
              matchedEntry.name,
              matchedEntry.role,
              `توثيق رقم الجوال مجاناً عبر بوت تيليجرام (${matchedEntry.challengeId})`,
              matchedEntry.phone,
              'info'
            );
            saveDb();
            if (botToken) {
              await sendTelegramBotMessage({
                botToken,
                chatId,
                text: '✅ تم توثيق رقم هاتفك بنجاح! يمكنك العودة الآن إلى تطبيق كنز اليمن لإكمال العملية.',
                removeKeyboard: true,
                fetchImpl: options.otpFetchImpl,
              });
            }
          } else if (botToken) {
            await sendTelegramBotMessage({
              botToken,
              chatId,
              text: 'رقم الهاتف المشارك لا يطابق رقم الطلب النشط في التطبيق أو انتهت صلاحية الطلب.',
              removeKeyboard: true,
              fetchImpl: options.otpFetchImpl,
            });
          }
        }
      } catch {
        // Ignore malformed Telegram payload safely
      }
      res.sendStatus(200);
    });
  });

  // Public Free OTP Provider Status (Zero secrets exposed)
  app.get('/api/otp/provider-info', (_req, res) => {
    const status = getFreeOtpProviderStatus(getEffectiveOtpEnv());
    res.json({
      ...status,
      supportWhatsappNumber: db.config.supportWhatsappNumber,
      requireWhatsappOtp: db.config.requireWhatsappOtp,
    });
  });

  // Admin: Inspect & Update Free OTP Gateway Settings (Never returns raw API keys/tokens)
  app.get('/api/admin/otp-settings', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'manage_security') && !hasPermission(actor, 'admin_dashboard')) {
      res.status(403).json({ error: 'غير مصرح بالوصول لإعدادات بوابات التحقق.' });
      return;
    }
    res.json(getOtpGatewayAdminSummary(getEffectiveOtpEnv()));
  });

  app.put('/api/admin/otp-settings', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'manage_security')) {
      res.status(403).json({ error: 'غير مصرح بتعديل إعدادات بوابات التحقق.' });
      return;
    }

    const body = (req.body || {}) as Partial<OtpGatewaySettings> & {
      clearTextMeBotApiKey?: boolean;
      clearCallMeBotApiKey?: boolean;
      clearFreeGatewayUrl?: boolean;
      clearFreeGatewayKey?: boolean;
      clearTelegramBotToken?: boolean;
    };

    if (typeof body.freeGatewayUrl === 'string' && body.freeGatewayUrl.trim()) {
      const safeUrl = validateFreeGatewayUrl(body.freeGatewayUrl);
      if (!safeUrl) {
        res.status(400).json({
          error:
            'رابط بوابة واتساب غير صالح. استخدم https:// للخوادم البعيدة أو http://localhost محلياً.',
        });
        return;
      }
    }

    await withDbLock(() => {
      const current: OtpGatewaySettings = { ...(db.otpGatewaySettings || {}) };

      if (body.clearTextMeBotApiKey) delete current.textMeBotApiKey;
      else if (typeof body.textMeBotApiKey === 'string' && body.textMeBotApiKey.trim()) {
        current.textMeBotApiKey = body.textMeBotApiKey.trim();
      }

      if (body.clearCallMeBotApiKey) delete current.callMeBotApiKey;
      else if (typeof body.callMeBotApiKey === 'string' && body.callMeBotApiKey.trim()) {
        current.callMeBotApiKey = body.callMeBotApiKey.trim();
      }

      if (body.clearFreeGatewayUrl) delete current.freeGatewayUrl;
      else if (typeof body.freeGatewayUrl === 'string') {
        const cleanUrl = validateFreeGatewayUrl(body.freeGatewayUrl);
        if (cleanUrl) current.freeGatewayUrl = cleanUrl;
        else if (!body.freeGatewayUrl.trim()) delete current.freeGatewayUrl;
      }

      if (body.clearFreeGatewayKey) delete current.freeGatewayKey;
      else if (typeof body.freeGatewayKey === 'string' && body.freeGatewayKey.trim()) {
        current.freeGatewayKey = body.freeGatewayKey.trim();
      }

      if (typeof body.freeGatewaySession === 'string') {
        const cleanSess = body.freeGatewaySession.trim();
        if (cleanSess) current.freeGatewaySession = cleanSess;
        else delete current.freeGatewaySession;
      }

      if (body.clearTelegramBotToken) delete current.telegramBotToken;
      else if (typeof body.telegramBotToken === 'string' && body.telegramBotToken.trim()) {
        current.telegramBotToken = body.telegramBotToken.trim();
      }

      if (typeof body.telegramBotUsername === 'string') {
        const cleanUser = body.telegramBotUsername.trim().replace(/^@+/, '');
        if (cleanUser) current.telegramBotUsername = cleanUser;
        else delete current.telegramBotUsername;
      }

      if (typeof body.telegramAdminChatId === 'string') {
        const cleanChat = body.telegramAdminChatId.trim();
        if (cleanChat) current.telegramAdminChatId = cleanChat;
        else delete current.telegramAdminChatId;
      }

      db.otpGatewaySettings = current;
      appendAudit(
        actor.name,
        actor.role,
        'تحديث إعدادات مزودات التحقق المجانية (OTP Gateways)',
        'إعدادات الأمان',
        'warning'
      );
      saveDb();
      res.json(getOtpGatewayAdminSummary(getEffectiveOtpEnv()));
    });
  });

  // Instant Free SMS Verification via Firebase Phone Auth ID Token
  app.post('/api/otp/firebase-phone-verify', async (req, res) => {
    const { idToken, phone, challengeId, purpose, name, role } = req.body as {
      idToken?: string;
      phone?: string;
      challengeId?: string;
      purpose?: 'register' | 'reset' | 'login';
      name?: string;
      role?: UserRole;
    };
    const normalized = normalizeYemeniPhone(phone || '');
    if (!normalized || !isValidYemeniMobile(normalized)) {
      res.status(400).json({ error: 'رقم الجوال اليمني غير صالح.' });
      return;
    }
    if (!checkRateLimit(req, res, 'otp-fb-verify', 10, 60_000, normalized)) {
      return;
    }
    if (!idToken || typeof idToken !== 'string') {
      res.status(401).json({ error: 'رمز التحقق من الهاتف مفقود.' });
      return;
    }

    const decoded = await verifyFirebaseIdToken(idToken);
    if (
      !decoded ||
      !doesFirebasePhoneMatchYemeniPhone(decoded.phone_number, normalized)
    ) {
      res.status(401).json({
        error:
          'تعذر مطابقة رقم الهاتف في رمز Firebase مع الرقم المدخل. تأكد من إدخال نفس الرقم.',
      });
      return;
    }

    await withDbLock(() => {
      const cleanChallenge = challengeId?.trim();
      if (!cleanChallenge) {
        res.status(400).json({ error: 'مرجع التحدي مطلوب للتحقق عبر Firebase.' });
        return;
      }

      const expectedPurpose: 'register' | 'reset' | 'login' =
        purpose === 'reset' || purpose === 'login' ? purpose : 'register';
      const entry = otpStore.get(normalized);

      if (!entry) {
        res.status(400).json({ error: 'لا يوجد تحدٍّ نشط لهذا الرقم.' });
        return;
      }
      if (entry.purpose !== expectedPurpose) {
        res.status(400).json({ error: 'غرض التحقق لا يطابق الطلب النشط.' });
        return;
      }
      if (entry.challengeId !== cleanChallenge) {
        res.status(400).json({ error: 'مرجع التحدي غير متطابق.' });
        return;
      }

      if (role && ['customer', 'driver', 'merchant', 'craftsman'].includes(role)) {
        entry.role = role;
      }
      if (name?.trim()) {
        entry.name = name.trim().slice(0, 80);
      }
      entry.whatsappMessageDispatched = true;
      entry.whatsappDispatchedAt =
        entry.whatsappDispatchedAt || new Date().toISOString();
      entry.verified = true;

      appendAudit(
        entry.name,
        entry.role,
        `توثيق رقم الجوال مجاناً عبر Firebase Phone SMS (${entry.challengeId})`,
        normalized,
        'info'
      );
      saveDb();

      res.json({
        verified: true,
        phone: normalized,
        challengeId: entry.challengeId,
      });
    });
  });

  // WhatsApp & Free OTP Request (CSPRNG + HMAC-Hashed, Never Leaks Plaintext Code)
  app.post('/api/otp/request', async (req, res) => {
    const { phone, name, role, purpose } = req.body as {
      phone?: string;
      name?: string;
      role?: UserRole;
      purpose?: 'register' | 'login';
    };

    if (!phone || !isValidYemeniMobile(phone)) {
      res.status(400).json({
        error:
          'يرجى إدخال رقم جوال يمني صحيح يبدأ بـ 77 أو 78 أو 73 أو 71 أو 70 (9 أرقام).',
      });
      return;
    }

    const normalized = normalizeYemeniPhone(phone);
    if (!checkRateLimit(req, res, 'otp-request', 6, 60_000, normalized)) return;

    const cleanName = (name || 'مستخدم جديد').trim().slice(0, 80);
    const otpPurpose: 'register' | 'login' =
      purpose === 'login' ? 'login' : 'register';
    const safeRole: UserRole =
      role && ['customer', 'driver', 'merchant', 'craftsman'].includes(role)
        ? role
        : 'customer';

    const code = generateOtpCode();
    const challengeId = generateChallengeId(otpPurpose === 'login' ? 'WL' : 'WA');
    const codeHash = hashOtpCode({
      phone: normalized,
      purpose: otpPurpose,
      challengeId,
      code,
      secret: options.sessionSecret,
    });

    const effectiveEnv = getEffectiveOtpEnv();
    const { deliveryMode, providerLabelAr } = await dispatchFreeOtpNotification({
      phone: normalized,
      code,
      userName: cleanName,
      purpose: otpPurpose,
      challengeId,
      role: safeRole,
      env: effectiveEnv,
      fetchImpl: options.otpFetchImpl,
    });

    const autoDispatched = isAutomatedWhatsappDelivery(deliveryMode);
    const providerStatus = getFreeOtpProviderStatus(effectiveEnv);
    const telegramUrl = providerStatus.telegramEnabled
      ? buildTelegramBotStartUrl(providerStatus.telegramBotUsername, challengeId)
      : null;

    await withDbLock(() => {
      const nowIso = new Date().toISOString();
      otpStore.set(normalized, {
        codeHash,
        phone: normalized,
        role: safeRole,
        name: cleanName,
        purpose: otpPurpose,
        challengeId,
        deliveryMode,
        whatsappMessageDispatched: autoDispatched,
        whatsappDispatchedAt: autoDispatched ? nowIso : undefined,
        expiresAt: Date.now() + 10 * 60 * 1000,
        attempts: 0,
        verified: false,
        createdAt: nowIso,
      });

      const roleMap: Record<string, string> = {
        customer: 'عميل',
        driver: 'سائق',
        merchant: 'تاجر',
        craftsman: 'صاحب مهنة',
      };

      const whatsappUrl = buildWhatsappChallengeUrl({
        supportNumber: db.config.supportWhatsappNumber,
        userPhone: normalized,
        userName: cleanName,
        roleLabel: roleMap[safeRole] || 'عميل',
        challengeId,
        purpose: otpPurpose === 'login' ? 'register' : otpPurpose,
      });

      appendAudit(
        cleanName,
        safeRole,
        `طلب تحقق (${challengeId}) للرقم ${normalized} عبر ${providerLabelAr}`,
        'بوابة التحقق الأمني',
        'info'
      );
      saveDb();

      res.json({
        phone: normalized,
        challengeId,
        deliveryMode,
        providerLabelAr,
        autoDispatched,
        whatsappUrl,
        telegramUrl,
        firebasePhoneEnabled: providerStatus.firebasePhoneEnabled,
        supportNumber: db.config.supportWhatsappNumber,
        expiresInSeconds: 600,
      });
    });
  });

  // Telemetry Only: Marks outgoing WhatsApp link as opened; NEVER verifies ownership
  app.post('/api/otp/dispatch-confirm', (req, res) => {
    const { phone, challengeId } = req.body as {
      phone?: string;
      challengeId?: string;
    };
    const normalized = normalizeYemeniPhone(phone || '');
    const entry = otpStore.get(normalized);
    if (!entry || Date.now() > entry.expiresAt) {
      res.status(404).json({ error: 'طلب التحقق غير موجود أو انتهت صلاحيته.' });
      return;
    }
    if (!challengeId || entry.challengeId !== challengeId.trim()) {
      res.status(400).json({ error: 'مرجع طلب التحقق غير متطابق.' });
      return;
    }
    entry.whatsappMessageDispatched = true;
    entry.whatsappDispatchedAt = new Date().toISOString();
    res.json({
      ok: true,
      whatsappMessageDispatched: true,
      verified: entry.verified,
      challengeId: entry.challengeId,
    });
  });

  // Poll WhatsApp Verification Status (Never leaks OTP code or codeHash)
  app.get('/api/otp/status', (req, res) => {
    const phone = normalizeYemeniPhone(String(req.query.phone || ''));
    const entry = otpStore.get(phone);
    if (!entry || Date.now() > entry.expiresAt) {
      res.json({
        exists: false,
        verified: false,
        whatsappMessageDispatched: false,
      });
      return;
    }
    res.json({
      exists: true,
      verified: entry.verified,
      whatsappMessageDispatched: entry.whatsappMessageDispatched,
      deliveryMode: entry.deliveryMode,
      challengeId: entry.challengeId,
      purpose: entry.purpose,
    });
  });

  // Admin: Inspect Live WhatsApp OTP Queue (NEVER exposes plaintext OTP code)
  app.get('/api/admin/otp-queue', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      !hasPermission(actor, 'manage_security') &&
      !hasPermission(actor, 'approve_accounts') &&
      !hasPermission(actor, 'admin_dashboard')
    ) {
      res.status(403).json({ error: 'غير مصرح بعرض طابور التحقق عبر واتساب.' });
      return;
    }
    const now = Date.now();
    const queue: PendingWhatsappOtp[] = [];
    for (const [key, entry] of otpStore.entries()) {
      if (now > entry.expiresAt) {
        otpStore.delete(key);
        continue;
      }
      queue.push({
        phone: entry.phone,
        name: entry.name,
        role: entry.role,
        purpose: entry.purpose,
        challengeId: entry.challengeId,
        deliveryMode: entry.deliveryMode,
        whatsappMessageDispatched: entry.whatsappMessageDispatched,
        whatsappDispatchedAt: entry.whatsappDispatchedAt,
        verified: entry.verified,
        replyWhatsappUrl: buildAdminWhatsappReplyUrl({
          userPhone: entry.phone,
          userName: entry.name,
          challengeId: entry.challengeId,
          purpose: entry.purpose === 'reset' ? 'reset' : 'register',
        }),
        expiresAt: entry.expiresAt,
        createdAt: entry.createdAt,
      });
    }
    queue.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    res.json({ queue });
  });

  // Admin: Confirm Genuine Incoming WhatsApp Message Matching ChallengeId
  app.post('/api/admin/otp/:phone/confirm', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      !hasPermission(actor, 'manage_security') &&
      !hasPermission(actor, 'approve_accounts') &&
      !hasPermission(actor, 'admin_dashboard')
    ) {
      res.status(403).json({ error: 'غير مصرح بتأكيد رسائل التحقق.' });
      return;
    }

    await withDbLock(() => {
      const normalized = normalizeYemeniPhone(req.params.phone || '');
      const entry = otpStore.get(normalized);
      if (!entry || Date.now() > entry.expiresAt) {
        res.status(404).json({ error: 'لا يوجد طلب تحقق نشط لهذا الرقم.' });
        return;
      }
      const { challengeId } = (req.body || {}) as { challengeId?: string };
      if (challengeId && entry.challengeId !== challengeId.trim()) {
        res.status(400).json({ error: 'مرجع التحدي لا يطابق الطلب النشط.' });
        return;
      }
      entry.whatsappMessageDispatched = true;
      entry.whatsappDispatchedAt =
        entry.whatsappDispatchedAt || new Date().toISOString();
      entry.verified = true;
      appendAudit(
        actor.name,
        actor.role,
        `تأكيد استلام رسالة الواتساب وتوثيق الرقم ${normalized} (${entry.challengeId})`,
        normalized,
        'info'
      );
      saveDb();
      res.json({
        ok: true,
        phone: normalized,
        challengeId: entry.challengeId,
        verified: true,
      });
    });
  });

  // Admin: Issue & Return One-Time 6-Digit Activation Code + Pre-filled WhatsApp Reply URL (Admin Only)
  app.post('/api/admin/otp/:phone/issue-code', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      !hasPermission(actor, 'manage_security') &&
      !hasPermission(actor, 'approve_accounts') &&
      !hasPermission(actor, 'admin_dashboard')
    ) {
      res.status(403).json({ error: 'غير مصرح بإصدار أكواد التفعيل.' });
      return;
    }

    await withDbLock(() => {
      const normalized = normalizeYemeniPhone(req.params.phone || '');
      const entry = otpStore.get(normalized);
      if (!entry || Date.now() > entry.expiresAt) {
        res.status(404).json({ error: 'لا يوجد طلب تحقق نشط لهذا الرقم.' });
        return;
      }

      const freshCode = generateOtpCode();
      entry.codeHash = hashOtpCode({
        phone: entry.phone,
        purpose: entry.purpose,
        challengeId: entry.challengeId,
        code: freshCode,
        secret: options.sessionSecret,
      });
      entry.attempts = 0;
      entry.whatsappMessageDispatched = true;
      entry.whatsappDispatchedAt =
        entry.whatsappDispatchedAt || new Date().toISOString();

      const replyWithCodeWhatsappUrl = buildAdminOtpCodeReplyUrl({
        userPhone: entry.phone,
        userName: entry.name,
        code: freshCode,
        challengeId: entry.challengeId,
        purpose: entry.purpose,
      });

      appendAudit(
        actor.name,
        actor.role,
        `إصدار كود تفعيل مكون من 6 أرقام للرقم ${normalized} (${entry.challengeId})`,
        normalized,
        'info'
      );
      saveDb();

      res.json({
        ok: true,
        phone: normalized,
        challengeId: entry.challengeId,
        code: freshCode,
        replyWithCodeWhatsappUrl,
      });
    });
  });

  // ==========================================
  // Admin Database Management & Backup / Restore Routes
  // ==========================================

  app.get('/api/admin/database/status', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح بالوصول إلى إدارة قاعدة البيانات.' });
      return;
    }

    let fileSizeBytes = 0;
    let fileModifiedAt = new Date().toISOString();
    try {
      if (fs.existsSync(dbFile)) {
        const stats = fs.statSync(dbFile);
        fileSizeBytes = stats.size;
        fileModifiedAt = stats.mtime.toISOString();
      }
    } catch {}

    const tableCounts: Record<string, number> = {
      users: db.users.length,
      stores: db.stores.length,
      products: db.products.length,
      categories: db.categories.length,
      barcodeCatalog: db.barcodeCatalog.length,
      orders: db.orders.length,
      craftQuotes: db.craftQuotes.length,
      transactions: db.transactions.length,
      chatMessages: db.chatMessages.length,
      auditLogs: db.auditLogs.length,
      platformDocuments: db.platformDocuments.length,
      businessInvoices: db.businessInvoices.length,
      stockMovements: db.stockMovements.length,
      businessContacts: db.businessContacts.length,
      stocktakeSessions: db.stocktakeSessions.length,
      storeAccounts: db.storeAccounts.length,
      storeAccountEntries: db.storeAccountEntries.length,
      businessExpenses: db.businessExpenses.length,
      businessOffers: db.businessOffers.length,
      wholesaleListings: db.wholesaleListings.length,
      wholesaleOrders: db.wholesaleOrders.length,
      storeMembers: db.storeMembers.length,
      businessAuditLogs: db.businessAuditLogs.length,
      favoriteStores: db.favoriteStores.length,
    };

    const totalRecords = Object.values(tableCounts).reduce((a, b) => a + b, 0);
    const rawJsonBuf = Buffer.from(JSON.stringify(db), 'utf-8');
    const gzipJsonBuf = zlib.gzipSync(rawJsonBuf, { level: 6 });
    const compressionSavingsPercent =
      rawJsonBuf.length > 0
        ? Math.max(
            0,
            Math.round(((rawJsonBuf.length - gzipJsonBuf.length) / rawJsonBuf.length) * 100)
          )
        : 0;

    res.json({
      ok: true,
      databaseFilePath: dbFile,
      backupsDirectory: backupsDir,
      fileSizeBytes,
      fileModifiedAt,
      stateRevision,
      sqlConfigured: isSqlConfigured(),
      sqlEngine: isSqlConfigured()
        ? 'PostgreSQL (Cloud SQL Europe)'
        : 'المحرك فائق السرعة المتزامن (JSON + Memory Buffer + Brotli/Gzip)',
      firestoreConfig: {
        projectId: 'kanz-194f7',
        databaseId: '(default)',
        storageBucket: 'kanz-194f7.firebasestorage.app',
        status: 'connected',
      },
      tableCounts,
      totalRecords,
      performance: {
        rawBytes: rawJsonBuf.length,
        compressedBytes: gzipJsonBuf.length,
        compressionSavingsPercent,
        cacheStats: responseCache.getSummary(),
      },
    });
  });

  app.get('/api/admin/database/performance', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح بالاطلاع على إحصائيات الأداء.' });
      return;
    }
    const rawBuf = Buffer.from(JSON.stringify(db), 'utf-8');
    const gzipBuf = zlib.gzipSync(rawBuf, { level: 6 });
    res.json({
      ok: true,
      stateRevision,
      rawBytes: rawBuf.length,
      compressedBytes: gzipBuf.length,
      compressionSavingsPercent:
        rawBuf.length > 0
          ? Math.max(
              0,
              Math.round(((rawBuf.length - gzipBuf.length) / rawBuf.length) * 100)
            )
          : 0,
      cacheStats: responseCache.getSummary(),
    });
  });

  app.post('/api/admin/database/compact', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح بضغط قاعدة البيانات.' });
      return;
    }

    await withDbLock(() => {
      const report = compactPlatformDatabase(db as unknown as Record<string, any>);
      let convertedSnapshots = 0;
      let snapshotBytesSaved = 0;
      try {
        if (fs.existsSync(backupsDir)) {
          const files = fs.readdirSync(backupsDir);
          for (const f of files) {
            if (f.startsWith('auto-') && f.endsWith('.json')) {
              const oldPath = path.join(backupsDir, f);
              const gzPath = `${oldPath}.gz`;
              const beforeSize = fs.statSync(oldPath).size;
              const parsed = readSnapshotFileSync(oldPath);
              const afterSize = writeCompressedSnapshotSync(gzPath, parsed);
              fs.unlinkSync(oldPath);
              convertedSnapshots += 1;
              snapshotBytesSaved += Math.max(0, beforeSize - afterSize);
            }
          }
        }
      } catch {
        // Non-fatal backup compaction error
      }

      appendAudit(
        actor.name,
        actor.role,
        `ضغط وتحسين قاعدة البيانات (${report.totalTrimmedRecords} سجل منتهي، نسبة الضغط ${report.compressionRatioPercent}%)`,
        'قاعدة البيانات',
        'info'
      );
      saveDb();

      res.json({
        ok: true,
        message: `تم ضغط وتحسين قاعدة البيانات بنجاح (حجم النقل المضغوط ${Math.round(report.afterGzipBytes / 1024)} ك.ب، وتنظيف ${report.totalTrimmedRecords} سجل فائض).`,
        report,
        convertedSnapshots,
        snapshotBytesSaved,
      });
    });
  });

  app.get('/api/admin/database/export', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح بتصدير قاعدة البيانات.' });
      return;
    }

    const tableCounts: Record<string, number> = {
      users: db.users.length,
      stores: db.stores.length,
      products: db.products.length,
      categories: db.categories.length,
      barcodeCatalog: db.barcodeCatalog.length,
      orders: db.orders.length,
      craftQuotes: db.craftQuotes.length,
      transactions: db.transactions.length,
      chatMessages: db.chatMessages.length,
      auditLogs: db.auditLogs.length,
      platformDocuments: db.platformDocuments.length,
      businessInvoices: db.businessInvoices.length,
      stockMovements: db.stockMovements.length,
      businessContacts: db.businessContacts.length,
      stocktakeSessions: db.stocktakeSessions.length,
      storeAccounts: db.storeAccounts.length,
      storeAccountEntries: db.storeAccountEntries.length,
      businessExpenses: db.businessExpenses.length,
      businessOffers: db.businessOffers.length,
      wholesaleListings: db.wholesaleListings.length,
      wholesaleOrders: db.wholesaleOrders.length,
      storeMembers: db.storeMembers.length,
      businessAuditLogs: db.businessAuditLogs.length,
      favoriteStores: db.favoriteStores.length,
    };

    const exportPayload = {
      schemaVersion: 2,
      platform: 'Kanz Al-Yemen',
      exportedAt: new Date().toISOString(),
      exportedBy: `${actor.name} (${actor.phone})`,
      environment: {
        sqlConfigured: isSqlConfigured(),
        firestoreProject: 'kanz-194f7',
        revision: stateRevision,
      },
      tableCounts,
      totalRecords: Object.values(tableCounts).reduce((a, b) => a + b, 0),
      data: (() => {
        const cloned = structuredClone(db);
        delete cloned.privateAiSecret;
        return cloned;
      })(),
    };

    appendAudit(
      actor.name,
      actor.role,
      `تصدير وتنزيل نسخة احتياطية شاملة لقاعدة البيانات (${exportPayload.totalRecords} سجل)`,
      'قاعدة البيانات',
      'info'
    );

    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `kanz-database-backup-${ts}.json`;

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(JSON.stringify(exportPayload, null, 2));
  });

  app.get('/api/admin/database/export-sql', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (actor.role !== 'admin') {
      res.status(403).json({ error: 'تصدير قاعدة بيانات SQL متاح للمدير الرئيسي فقط.' });
      return;
    }

    let sqlDump = `-- ==========================================================\n`;
    sqlDump += `-- Kanz Al-Yemen Complete SQL Database Dump\n`;
    sqlDump += `-- Exported At: ${escapeSqlComment(new Date().toISOString())}\n`;
    sqlDump += `-- Exported By: ${escapeSqlComment(actor.name)} (${escapeSqlComment(actor.phone)})\n`;
    sqlDump += `-- ==========================================================\n\n`;

    const tablesToDump = [
      { name: 'users', rows: db.users },
      { name: 'stores', rows: db.stores },
      { name: 'products', rows: db.products },
      { name: 'categories', rows: db.categories },
      { name: 'barcode_catalog', rows: db.barcodeCatalog },
      { name: 'orders', rows: db.orders },
      { name: 'craft_quotes', rows: db.craftQuotes },
      { name: 'favorite_stores', rows: db.favoriteStores },
      { name: 'wallet_transactions', rows: db.transactions },
      { name: 'chat_messages', rows: db.chatMessages },
      { name: 'audit_logs', rows: db.auditLogs },
      { name: 'governorates', rows: db.governorates },
      { name: 'store_members', rows: db.storeMembers },
      { name: 'stock_movements', rows: db.stockMovements },
      { name: 'business_contacts', rows: db.businessContacts },
      { name: 'business_invoices', rows: db.businessInvoices },
      { name: 'stocktake_sessions', rows: db.stocktakeSessions },
      { name: 'store_accounts', rows: db.storeAccounts },
      { name: 'store_account_entries', rows: db.storeAccountEntries },
      { name: 'business_expenses', rows: db.businessExpenses },
      { name: 'business_offers', rows: db.businessOffers },
      { name: 'wholesale_listings', rows: db.wholesaleListings },
      { name: 'wholesale_orders', rows: db.wholesaleOrders },
      { name: 'wholesale_messages', rows: db.wholesaleMessages },
      { name: 'business_audit_logs', rows: db.businessAuditLogs },
      { name: 'platform_documents', rows: db.platformDocuments },
      { name: 'direct_transport_requests', rows: db.directTransportRequests },
      { name: 'transport_bids', rows: db.transportBids },
      { name: 'haraj_listings', rows: db.harajListings },
      { name: 'haraj_messages', rows: db.harajMessages },
      { name: 'haraj_reports', rows: db.harajReports },
      { name: 'real_estate_ads', rows: db.realEstateAds },
      { name: 'driver_wallets', rows: db.driverWallets },
      { name: 'customer_trust_scores', rows: db.customerTrustScores },
    ];

    for (const t of tablesToDump) {
      if (!Array.isArray(t.rows) || t.rows.length === 0) continue;
      const safeTable = escapeSqlIdentifier(t.name);
      sqlDump += `-- Table: ${escapeSqlComment(t.name)} (${t.rows.length} rows)\n`;
      sqlDump += `DELETE FROM ${safeTable};\n`;
      for (const row of t.rows) {
        const entries = Object.entries(row as object);
        const cols = entries.map(([k]) => escapeSqlIdentifier(k));
        const vals = entries.map(([, v]) => escapeSqlLiteral(v));
        sqlDump += `INSERT INTO ${safeTable} (${cols.join(', ')}) VALUES (${vals.join(', ')});\n`;
      }
      sqlDump += `\n`;
    }

    appendAudit(
      actor.name,
      actor.role,
      `تصدير ملف تفريغ SQL كامل لقاعدة البيانات (${tablesToDump.reduce((acc, t) => acc + (t.rows?.length || 0), 0)} سجل)`,
      'قاعدة البيانات',
      'info'
    );
    await saveDb();

    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `kanz-database-dump-${ts}.sql`;

    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(sqlDump);
  });

  app.post('/api/admin/database/import-sql', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (actor.role !== 'admin') {
      res.status(403).json({ error: 'استعادة قاعدة بيانات SQL متاحة للمدير الرئيسي فقط.' });
      return;
    }
    if (!isSqlConfigured()) {
      res.status(400).json({ error: 'قاعدة PostgreSQL الخارجية غير مفعلة. اضبط إعدادات SQL أولاً.' });
      return;
    }

    const sqlText = typeof req.body?.sql === 'string' ? req.body.sql : '';
    const filename = typeof req.body?.filename === 'string' ? path.basename(req.body.filename) : 'restore.sql';
    if (!sqlText.trim()) {
      res.status(400).json({ error: 'ملف SQL فارغ أو غير صالح.' });
      return;
    }
    if (Buffer.byteLength(sqlText, 'utf8') > 10 * 1024 * 1024) {
      res.status(413).json({ error: 'ملف SQL يتجاوز الحد الآمن 10 ميغابايت.' });
      return;
    }

    const validation = validateSqlRestoreScript(sqlText);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    await withDbLock(async () => {
      let preRestoreFile: string | undefined;
      try {
        preRestoreFile = `pre-sql-restore-${Date.now()}.json`;
        await fs.promises.writeFile(
          path.join(backupsDir, preRestoreFile),
          JSON.stringify({
            schemaVersion: 2,
            snapshotType: 'pre-restore',
            createdAt: new Date().toISOString(),
            createdBy: actor.name,
            description: `نسخة أمان تلقائية قبل استعادة SQL ${filename}`,
            data: db,
          }),
          'utf-8'
        );
      } catch (error) {
        console.warn('Could not write pre-SQL-restore snapshot:', error);
      }

      const pool = createPool();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query("SET LOCAL statement_timeout = '60s'");
        for (const stmt of validation.statements) {
          await client.query(stmt);
        }
        await client.query('COMMIT');

        const restoredState = await loadPlatformStateFromSql();
        if (restoredState) {
          const merged = migrateAndSanitizeDb({
            ...createInitialDb(),
            ...restoredState,
          } as PlatformDatabase);
          Object.keys(db).forEach((key) => delete (db as any)[key]);
          Object.assign(db, merged);
          stateRevision += 1;
          await saveDb();
        }

        appendAudit(
          actor.name,
          actor.role,
          `استعادة قاعدة بيانات PostgreSQL من ملف SQL (${filename})`,
          'قاعدة البيانات',
          'warning'
        );
        await saveDb();

        res.json({
          ok: true,
          message: 'تمت استعادة قاعدة بيانات SQL بنجاح.',
          filename,
          safetySnapshot: preRestoreFile,
        });
      } catch (error: any) {
        await client.query('ROLLBACK').catch(() => {});
        res.status(400).json({
          error: `تعذر تنفيذ ملف SQL؛ تم التراجع عن التغييرات: ${error?.message || 'خطأ غير معروف'}`,
        });
      } finally {
        client.release();
      }
    });
  });

  app.post('/api/admin/database/import', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح باستيراد قاعدة البيانات.' });
      return;
    }

    const raw = req.body;
    if (!raw || typeof raw !== 'object') {
      res.status(400).json({ error: 'ملف أو حزمة النسخة الاحتياطية غير صالحة.' });
      return;
    }

    const candidate = (raw.data && typeof raw.data === 'object' ? raw.data : raw) as Partial<PlatformDatabase>;

    if (
      !Array.isArray(candidate.users) ||
      !Array.isArray(candidate.categories) ||
      !Array.isArray(candidate.stores) ||
      !Array.isArray(candidate.products)
    ) {
      res.status(400).json({
        error:
          'حزمة النسخة الاحتياطية غير مكتملة، يجب أن تحتوي على مصفوفات المستخدمين والمتاجر والمنتجات والأقسام.',
      });
      return;
    }

    await withDbLock(async () => {
      // 1. Create safety pre-restore snapshot
      let preRestoreFile: string | undefined;
      try {
        preRestoreFile = `pre-restore-${Date.now()}.json`;
        const snapPath = path.join(backupsDir, preRestoreFile);
        fs.writeFileSync(
          snapPath,
          JSON.stringify(
            {
              schemaVersion: 2,
              snapshotType: 'pre-restore',
              createdAt: new Date().toISOString(),
              createdBy: actor.name,
              description: `نقطة استعادة أمان تلقائية قبل استيراد خارجي من قِبل ${actor.name}`,
              data: structuredClone(db),
            },
            null,
            2
          ),
          'utf-8'
        );
      } catch (snapErr) {
        console.warn('Could not write pre-restore snapshot:', snapErr);
      }

      // 2. Normalize and migrate incoming DB
      const merged = migrateAndSanitizeDb({
        ...createInitialDb(),
        ...candidate,
      } as PlatformDatabase);

      // Keep active admin account valid if missing in import
      if (!merged.users.some((u) => u.id === actor.id)) {
        merged.users.push(actor);
      }

      // Assign to in-memory db
      Object.keys(db).forEach((k) => delete (db as any)[k]);
      Object.assign(db, merged);

      appendAudit(
        actor.name,
        actor.role,
        `استرجاع وتطبيق نسخة احتياطية شاملة على قاعدة البيانات (${merged.users.length} مستخدم، ${merged.stores.length} متجر، ${merged.products.length} صنف)`,
        'قاعدة البيانات',
        'warning'
      );

      saveDb();

      res.json({
        ok: true,
        message: 'تم استرجاع واستيراد قاعدة البيانات بنجاح وتحديث النظام بالكامل.',
        preRestoreBackup: preRestoreFile,
        counts: {
          users: db.users.length,
          stores: db.stores.length,
          products: db.products.length,
          orders: db.orders.length,
          invoices: db.businessInvoices.length,
        },
      });
    });
  });

  // External SQL Server Connector Configuration & Testing
  const sqlConfigFile = path.resolve(path.dirname(dbFile), 'sql-connection.json');
  const sqlCaFile = path.resolve(path.dirname(dbFile), 'sql-ca.pem');
  const mediaConfigFile = path.resolve(path.dirname(dbFile), 'media-config.json');

  interface StoredMediaConfig {
    provider: MediaServerProvider;
    publicBaseUrl: string;
    endpoint: string;
    bucket: string;
    region: string;
    accessKeyId: string;
    secretKey?: string;
    updatedAt: string;
    updatedBy: string;
  }

  function readRawMediaConfig(): StoredMediaConfig {
    let raw: Record<string, any> = {};
    try {
      if (fs.existsSync(mediaConfigFile)) {
        raw = JSON.parse(fs.readFileSync(mediaConfigFile, 'utf-8')) || {};
      }
    } catch {}
    const provider = normalizeMediaProvider(raw.provider);
    const publicBaseUrl = String(raw.publicBaseUrl || process.env.MEDIA_CDN_PUBLIC_BASE_URL || '')
      .trim()
      .replace(/\/+$/, '');
    const endpoint = String(raw.endpoint || '')
      .trim()
      .replace(/\/+$/, '');
    return {
      provider,
      publicBaseUrl: isSafeHttpsUrl(publicBaseUrl) ? publicBaseUrl : '',
      endpoint: isSafeHttpsUrl(endpoint) ? endpoint : '',
      bucket: String(raw.bucket || '').trim().slice(0, 128),
      region: String(raw.region || '').trim().slice(0, 64),
      accessKeyId: String(raw.accessKeyId || '').trim().slice(0, 256),
      secretKey: typeof raw.secretKey === 'string' && raw.secretKey.length > 0 ? raw.secretKey : undefined,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
      updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : '',
    };
  }

  function toPublicMediaConfig(cfg: StoredMediaConfig) {
    return {
      provider: cfg.provider,
      publicBaseUrl: cfg.publicBaseUrl,
      endpoint: cfg.endpoint,
      bucket: cfg.bucket,
      region: cfg.region,
      accessKeyId: cfg.accessKeyId,
      hasSecretKey: Boolean(cfg.secretKey),
      updatedAt: cfg.updatedAt,
      updatedBy: cfg.updatedBy,
      configured: cfg.provider !== 'local' && Boolean(cfg.publicBaseUrl || cfg.endpoint),
    };
  }

  // Hydrate external media CDN base URL on startup when valid
  try {
    const bootMediaCfg = readRawMediaConfig();
    if (bootMediaCfg.provider !== 'local' && bootMediaCfg.publicBaseUrl && isSafeHttpsUrl(bootMediaCfg.publicBaseUrl)) {
      process.env.MEDIA_CDN_PUBLIC_BASE_URL = bootMediaCfg.publicBaseUrl;
    }
  } catch {}

  function getStoredSqlConfig() {
    let fileCfg: Record<string, any> = {};
    try {
      if (fs.existsSync(sqlConfigFile)) {
        fileCfg = JSON.parse(fs.readFileSync(sqlConfigFile, 'utf-8')) || {};
      }
    } catch {}
    return {
      driver: fileCfg.driver || 'postgresql',
      host: fileCfg.host || process.env.SQL_HOST || '',
      port: String(fileCfg.port || process.env.SQL_PORT || '5432'),
      database: fileCfg.database || process.env.SQL_DB_NAME || '',
      user: fileCfg.user || process.env.SQL_USER || '',
      sslMode: normalizeSqlSslMode(fileCfg.sslMode || process.env.SQL_SSL_MODE || 'disable'),
    };
  }

  function getStoredSqlCaSummary(caFilePath = sqlCaFile) {
    const resolvedCa = resolveSqlCaCertificate({ caFilePath });
    if (!resolvedCa) {
      return {
        hasSslCa: false,
        sslCa: '',
        sslCaSubject: '',
        sslCaIssuer: '',
        sslCaValidTo: '',
        sslCaFingerprint: '',
        sslCaExpired: false,
      };
    }
    const inspected = inspectPemCertificateServer(resolvedCa);
    if (!inspected.valid) {
      return {
        hasSslCa: false,
        sslCa: '',
        sslCaSubject: '',
        sslCaIssuer: '',
        sslCaValidTo: '',
        sslCaFingerprint: '',
        sslCaExpired: false,
      };
    }
    return {
      hasSslCa: true,
      sslCa: inspected.pem,
      sslCaSubject: inspected.metadata.subject,
      sslCaIssuer: inspected.metadata.issuer,
      sslCaValidTo: inspected.metadata.validTo,
      sslCaFingerprint: inspected.metadata.fingerprint256,
      sslCaExpired: inspected.metadata.expired,
    };
  }

  // Hydrate SQL SSL settings from stored connection config on startup when present
  try {
    if (fs.existsSync(sqlConfigFile)) {
      const bootSqlCfg = getStoredSqlConfig();
      if (bootSqlCfg.port) process.env.SQL_PORT = bootSqlCfg.port;
      if (bootSqlCfg.sslMode) process.env.SQL_SSL_MODE = bootSqlCfg.sslMode;
    }
    const bootCa = resolveSqlCaCertificate({ caFilePath: sqlCaFile });
    if (bootCa && !process.env.SQL_SSL_CA) {
      process.env.SQL_SSL_CA = bootCa;
    }
  } catch {}

  app.get('/api/admin/database/sql-config', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح بالوصول إلى إعدادات قواعد البيانات الخارجية.' });
      return;
    }
    const cfg = getStoredSqlConfig();
    const caSummary = getStoredSqlCaSummary();
    res.json({
      ok: true,
      config: {
        driver: cfg.driver || 'postgresql',
        host: cfg.host || '',
        port: cfg.port || '5432',
        database: cfg.database || '',
        user: cfg.user || '',
        sslMode: cfg.sslMode || 'disable',
        configured: Boolean(cfg.host && cfg.database && cfg.user),
        ...caSummary,
      },
    });
  });

  app.post('/api/admin/database/sql-test', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح باختبار اتصال قاعدة البيانات.' });
      return;
    }

    const { driver, host, port, database, user, password, sslMode, sslCa, clearSslCa } = req.body || {};
    if (!host || !database || !user) {
      res.status(400).json({ error: 'يرجى إدخال عنوان السيرفر (Host) واسم قاعدة البيانات واسم المستخدم.' });
      return;
    }

    const trimmedHost = String(host).trim().toLowerCase();
    const parsedPort = Number.parseInt(String(port ?? '5432'), 10);
    if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      res.status(400).json({ error: 'رقم المنفذ (Port) غير صالح. يجب أن يكون بين 1 و 65535.' });
      return;
    }

    const normalizedMode = normalizeSqlSslMode(sslMode);
    let resolvedCa: string | undefined;
    if (typeof sslCa === 'string' && sslCa.trim()) {
      const inspected = inspectPemCertificateServer(sslCa);
      if (!inspected.valid) {
        res.status(400).json({ ok: false, error: inspected.error });
        return;
      }
      if (inspected.metadata.expired) {
        res.status(400).json({ ok: false, error: 'شهادة الاتصال المقدمة منتهية الصلاحية.' });
        return;
      }
      resolvedCa = inspected.pem;
    } else if (!clearSslCa) {
      resolvedCa = resolveSqlCaCertificate({ caFilePath: sqlCaFile }) || undefined;
    }

    const allowPrivateHost = process.env.ALLOW_PRIVATE_DB_TEST === 'true';
    const isBlockedHost =
      !allowPrivateHost &&
      (trimmedHost === 'localhost' ||
        trimmedHost === '::1' ||
        trimmedHost === '0.0.0.0' ||
        trimmedHost.endsWith('.local') ||
        trimmedHost.endsWith('.internal') ||
        trimmedHost === 'metadata.google.internal' ||
        /^127\./.test(trimmedHost) ||
        /^169\.254\./.test(trimmedHost) ||
        /^10\./.test(trimmedHost) ||
        /^192\.168\./.test(trimmedHost) ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(trimmedHost) ||
        /^fc00:|^fd[0-9a-f]{2}:|^fe80:/i.test(trimmedHost));

    if (isBlockedHost) {
      res.status(400).json({
        error: 'عنوان السيرفر يشير إلى شبكة محلية أو داخلية محظورة لأسباب أمنية.',
      });
      return;
    }

    const start = performance.now();
    try {
      const sslOptions = buildPgSslOptions({
        sslMode: normalizedMode,
        sslCa: resolvedCa,
        caFilePath: clearSslCa ? undefined : sqlCaFile,
      });

      const testPool = new Pool({
        host: String(host).trim(),
        port: parsedPort,
        database: String(database).trim(),
        user: String(user).trim(),
        password: password !== undefined && String(password).trim() !== '' ? String(password) : process.env.SQL_PASSWORD,
        ssl: sslOptions,
        connectionTimeoutMillis: 8000,
      });

      const client = await testPool.connect();
      const testRes = await client.query('SELECT version(), current_database()');
      client.release();
      await testPool.end();

      const pingMs = Math.round(performance.now() - start);
      res.json({
        ok: true,
        pingMs,
        driver: driver || 'postgresql',
        serverVersion: testRes.rows[0]?.version || 'PostgreSQL Compatible',
        connectedDb: testRes.rows[0]?.current_database || database,
        message: `تم الاتصال بنجاح بقاعدة البيانات الخارجية (${database}) خلال ${pingMs} مللي ثانية.`,
      });
    } catch (err: any) {
      const pingMs = Math.round(performance.now() - start);
      const errMsg = String(err?.message || '');
      const sslHint =
        /certificate|ssl|tls|self-signed/i.test(errMsg)
          ? ' يرجى التأكد من لصق شهادة الاتصال (CA Certificate) الصحيحة ومطابقة وضع SSL.'
          : '';
      res.status(400).json({
        ok: false,
        pingMs,
        error: `فشل الاتصال بالسيرفر الخارجي: يرجى التحقق من بيانات الاعتماد وإعدادات الشبكة أو شهادة SSL.${sslHint}`,
      });
    }
  });

  app.post('/api/admin/database/sql-config', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح بحفظ إعدادات قاعدة البيانات الخارجية.' });
      return;
    }

    const { driver, host, port, database, user, password, sslMode, sslCa, clearSslCa } = req.body || {};
    if (!host || !database || !user) {
      res.status(400).json({ error: 'يرجى ملء الحقول الإلزامية: العنوان، اسم قاعدة البيانات، واسم المستخدم.' });
      return;
    }

    const normalizedMode = normalizeSqlSslMode(sslMode);
    let normalizedCaToWrite: string | null = null;
    if (typeof sslCa === 'string' && sslCa.trim()) {
      const inspected = inspectPemCertificateServer(sslCa);
      if (!inspected.valid) {
        res.status(400).json({ error: inspected.error });
        return;
      }
      if (inspected.metadata.expired) {
        res.status(400).json({ error: 'شهادة الاتصال المقدمة منتهية الصلاحية ولا يمكن اعتمادها.' });
        return;
      }
      normalizedCaToWrite = inspected.pem;
    }

    try {
      if (clearSslCa) {
        if (fs.existsSync(sqlCaFile)) {
          fs.unlinkSync(sqlCaFile);
        }
        delete process.env.SQL_SSL_CA;
      } else if (normalizedCaToWrite) {
        fs.writeFileSync(sqlCaFile, normalizedCaToWrite, { encoding: 'utf-8', mode: 0o600 });
        process.env.SQL_SSL_CA = normalizedCaToWrite;
      }

      const hasCaNow = Boolean(resolveSqlCaCertificate({ caFilePath: sqlCaFile }));
      const configRecord = {
        driver: driver || 'postgresql',
        host: String(host).trim(),
        port: String(port || '5432').trim(),
        database: String(database).trim(),
        user: String(user).trim(),
        password: password !== undefined && String(password).trim() !== '' ? String(password) : undefined,
        sslMode: normalizedMode,
        hasSslCa: hasCaNow,
        updatedAt: new Date().toISOString(),
        updatedBy: actor.name,
      };

      fs.writeFileSync(sqlConfigFile, JSON.stringify(configRecord, null, 2), 'utf-8');

      process.env.SQL_HOST = configRecord.host;
      process.env.SQL_PORT = configRecord.port;
      process.env.SQL_DB_NAME = configRecord.database;
      process.env.SQL_USER = configRecord.user;
      process.env.SQL_SSL_MODE = configRecord.sslMode;
      if (configRecord.password) {
        process.env.SQL_PASSWORD = configRecord.password;
      }
      const resetTask = sqlSyncChain
        .catch(() => undefined)
        .then(() => resetPostgresPool());
      sqlSyncChain = resetTask.catch((err) => {
        console.error('SQL pool reset failed:', err);
      });
      await resetTask;

      appendAudit(
        actor.name,
        actor.role,
        `تحديث إعدادات ربط قاعدة البيانات الخارجية (${configRecord.host}:${configRecord.port}/${configRecord.database} · SSL: ${configRecord.sslMode})`,
        'قاعدة البيانات',
        'warning'
      );
      await saveDb();

      const caSummary = getStoredSqlCaSummary();
      res.json({
        ok: true,
        message: 'تم حفظ وتطبيق إعدادات ربط قاعدة البيانات الخارجية بنجاح.',
        config: {
          driver: configRecord.driver,
          host: configRecord.host,
          port: configRecord.port,
          database: configRecord.database,
          user: configRecord.user,
          sslMode: configRecord.sslMode,
          configured: true,
          ...caSummary,
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: `تعذر حفظ إعدادات قاعدة البيانات: ${err.message}` });
    }
  });

  app.get('/api/admin/database/media-config', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح بالوصول إلى إعدادات سيرفر الصور والفيديوهات.' });
      return;
    }
    const cfg = readRawMediaConfig();
    res.json({
      ok: true,
      config: toPublicMediaConfig(cfg),
    });
  });

  app.post('/api/admin/database/media-config', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (actor.role !== 'admin') {
      res.status(403).json({ error: 'تعديل إعدادات سيرفر الصور والفيديوهات محصور بالمدير العام فقط.' });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const provider = normalizeMediaProvider(body.provider);
    const publicBaseUrl = String(body.publicBaseUrl || '').trim().replace(/\/+$/, '');
    const endpoint = String(body.endpoint || '').trim().replace(/\/+$/, '');
    const bucket = String(body.bucket || '').trim().slice(0, 128);
    const region = String(body.region || '').trim().slice(0, 64);
    const accessKeyId = String(body.accessKeyId || '').trim().slice(0, 256);
    const clearSecretKey = Boolean(body.clearSecretKey);
    const incomingSecret = typeof body.secretKey === 'string' ? body.secretKey.trim() : '';

    if (publicBaseUrl && !isSafeHttpsUrl(publicBaseUrl)) {
      res.status(400).json({ error: 'رابط العرض العام (Public Base URL) يجب أن يبدأ بـ https:// ولا يحتوي بيانات دخول.' });
      return;
    }
    if (endpoint && !isSafeHttpsUrl(endpoint)) {
      res.status(400).json({ error: 'رابط نقطة الاتصال (Endpoint) يجب أن يبدأ بـ https:// ولا يحتوي بيانات دخول.' });
      return;
    }
    if (publicBaseUrl.length > 512 || endpoint.length > 512) {
      res.status(400).json({ error: 'طول الرابط يتجاوز الحد المسموح.' });
      return;
    }
    if (incomingSecret.length > 512) {
      res.status(400).json({ error: 'طول المفتاح السري يتجاوز الحد المسموح.' });
      return;
    }
    if (provider !== 'local' && !publicBaseUrl && !endpoint) {
      res.status(400).json({ error: 'يرجى إدخال رابط العرض العام أو رابط نقطة الاتصال لمزود التخزين الخارجي.' });
      return;
    }

    try {
      const existing = readRawMediaConfig();
      const nextSecret = clearSecretKey
        ? undefined
        : incomingSecret.length > 0
          ? incomingSecret
          : existing.secretKey;

      const record: StoredMediaConfig = {
        provider,
        publicBaseUrl,
        endpoint,
        bucket,
        region,
        accessKeyId,
        ...(nextSecret ? { secretKey: nextSecret } : {}),
        updatedAt: new Date().toISOString(),
        updatedBy: actor.name,
      };

      const targetDir = path.dirname(mediaConfigFile);
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      fs.writeFileSync(mediaConfigFile, JSON.stringify(record, null, 2), { encoding: 'utf-8', mode: 0o600 });
      try {
        fs.chmodSync(mediaConfigFile, 0o600);
      } catch {}

      if (record.provider !== 'local' && record.publicBaseUrl) {
        process.env.MEDIA_CDN_PUBLIC_BASE_URL = record.publicBaseUrl;
      } else {
        delete process.env.MEDIA_CDN_PUBLIC_BASE_URL;
      }

      appendAudit(
        actor.name,
        actor.role,
        `تحديث إعدادات سيرفر الصور والفيديوهات (المزود: ${record.provider}${record.bucket ? ` · الحاوية: ${record.bucket}` : ''})`,
        'قاعدة البيانات',
        'warning'
      );
      await saveDb();

      res.json({
        ok: true,
        message: 'تم حفظ إعدادات سيرفر الصور والفيديوهات بنجاح.',
        config: toPublicMediaConfig(record),
      });
    } catch (err: any) {
      res.status(500).json({ error: `تعذر حفظ إعدادات سيرفر الوسائط: ${err?.message || 'خطأ غير متوقع'}` });
    }
  });

  app.get('/api/admin/database/backup-path', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح بالوصول إلى مسار النسخ الاحتياطية.' });
      return;
    }
    res.json({
      ok: true,
      backupPath: getBackupsDir(),
      dbFilePath: dbFile,
    });
  });

  app.post('/api/admin/database/backup-path', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (actor.role !== 'admin') {
      res.status(403).json({ error: 'تعديل مسار النسخ الاحتياطية متاح للمدير الرئيسي فقط.' });
      return;
    }
    const { path: newPath } = (req.body || {}) as { path?: string };
    const safeCheck = resolveSafeBackupPath(String(newPath || ''), defaultBackupsDir);
    if (!safeCheck.ok) {
      res.status(400).json({ error: safeCheck.error });
      return;
    }
    try {
      const resolved = safeCheck.resolved;
      await fs.promises.mkdir(resolved, { recursive: true });
      await fs.promises.writeFile(
        backupPathConfigFile,
        JSON.stringify({ path: resolved, updatedAt: new Date().toISOString() }, null, 2),
        'utf-8'
      );
      appendAudit(actor.name, actor.role, `تحديث مسار حفظ النسخ الاحتياطية إلى: ${resolved}`, 'قاعدة البيانات', 'info');
      res.json({
        ok: true,
        message: `تم تحديث واعتماد مسار حفظ النسخ الاحتياطية بنجاح إلى: ${resolved}`,
        backupPath: resolved,
      });
    } catch (err: any) {
      res.status(400).json({ error: `تعذر إنشاء أو اعتماد المسار المحدد: ${err.message}` });
    }
  });

  app.get('/api/admin/database/snapshots', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح بالاطلاع على النسخ الاحتياطية.' });
      return;
    }

    const snapshots: {
      id: string;
      filename: string;
      sizeBytes: number;
      createdAt: string;
      description: string;
      recordCounts?: Record<string, number>;
    }[] = [];

    try {
      if (fs.existsSync(backupsDir)) {
        const files = fs
          .readdirSync(backupsDir)
          .filter((f) => f.endsWith('.json') || f.endsWith('.json.gz'));
        for (const file of files) {
          try {
            const filePath = path.join(backupsDir, file);
            const stat = fs.statSync(filePath);
            let desc = 'نسخة احتياطية';
            let counts: Record<string, number> | undefined;
            let created = stat.mtime.toISOString();
            try {
              const content = readSnapshotFileSync(filePath);
              if (content.description) desc = content.description;
              if (content.createdAt) created = content.createdAt;
              if (content.data) {
                counts = {
                  users: content.data.users?.length || 0,
                  stores: content.data.stores?.length || 0,
                  products: content.data.products?.length || 0,
                  orders: content.data.orders?.length || 0,
                  invoices: content.data.businessInvoices?.length || 0,
                };
              }
            } catch {}
            snapshots.push({
              id: file,
              filename: file,
              sizeBytes: stat.size,
              createdAt: created,
              description: desc,
              recordCounts: counts,
            });
          } catch {}
        }
      }
    } catch {}

    snapshots.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    res.json({ snapshots });
  });

  app.post('/api/admin/database/snapshots', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح بإنشاء نسخ احتياطية.' });
      return;
    }

    const { description, compressed } = (req.body || {}) as {
      description?: string;
      compressed?: boolean;
    };
    const desc = (description || '').trim() || `نسخة احتياطية يدوية - ${new Date().toLocaleDateString('ar-YE')}`;

    await withDbLock(() => {
      const filename = compressed
        ? `manual-${Date.now()}.json.gz`
        : `manual-${Date.now()}.json`;
      const filePath = path.join(backupsDir, filename);
      const snapData = {
        schemaVersion: 2,
        snapshotType: 'manual',
        createdAt: new Date().toISOString(),
        createdBy: `${actor.name} (${actor.phone})`,
        description: desc,
        data: structuredClone(db),
      };
      const sizeBytes = writeCompressedSnapshotSync(filePath, snapData);

      appendAudit(
        actor.name,
        actor.role,
        `إنشاء نقطة استعادة احتياطية يدوية (${filename}): ${desc}`,
        'قاعدة البيانات',
        'info'
      );
      saveDb();

      res.status(201).json({
        ok: true,
        snapshot: {
          id: filename,
          filename,
          sizeBytes,
          createdAt: snapData.createdAt,
          description: desc,
        },
      });
    });
  });

  app.get('/api/admin/database/snapshots/:filename/download', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح بتنزيل النسخ الاحتياطية.' });
      return;
    }

    const cleanFilename = path.basename(req.params.filename);
    if (!/\.(json|json\.gz)$/i.test(cleanFilename) || cleanFilename.includes('\0')) {
      res.status(400).json({ error: 'اسم ملف النسخة الاحتياطية غير صالح.' });
      return;
    }
    const resolvedBackupsDir = path.resolve(backupsDir);
    const targetPath = path.resolve(backupsDir, cleanFilename);
    if (!targetPath.startsWith(resolvedBackupsDir + path.sep)) {
      res.status(403).json({ error: 'مسار النسخة الاحتياطية غير مسموح به.' });
      return;
    }
    if (!fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'ملف النسخة الاحتياطية غير موجود.' });
      return;
    }

    res.download(targetPath, cleanFilename);
  });

  app.post('/api/admin/database/snapshots/:filename/restore', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح باسترجاع النسخ الاحتياطية.' });
      return;
    }

    const cleanFilename = path.basename(req.params.filename);
    if (!/\.(json|json\.gz)$/i.test(cleanFilename) || cleanFilename.includes('\0')) {
      res.status(400).json({ error: 'اسم ملف النسخة الاحتياطية غير صالح.' });
      return;
    }
    const resolvedBackupsDir = path.resolve(backupsDir);
    const targetPath = path.resolve(backupsDir, cleanFilename);
    if (!targetPath.startsWith(resolvedBackupsDir + path.sep)) {
      res.status(403).json({ error: 'مسار النسخة الاحتياطية غير مسموح به.' });
      return;
    }
    if (!fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'ملف النسخة الاحتياطية غير موجود.' });
      return;
    }

    await withDbLock(() => {
      let rawContent: any;
      try {
        rawContent = readSnapshotFileSync(targetPath);
      } catch (err) {
        res.status(400).json({ error: 'تعذر قراءة ملف النسخة الاحتياطية المحدد.' });
        return;
      }

      const candidate = (rawContent.data && typeof rawContent.data === 'object'
        ? rawContent.data
        : rawContent) as Partial<PlatformDatabase>;

      // Save pre-restore safety snapshot (compressed gzip)
      try {
        const safetyName = `pre-restore-${Date.now()}.json.gz`;
        writeCompressedSnapshotSync(path.join(backupsDir, safetyName), {
          schemaVersion: 2,
          snapshotType: 'pre-restore',
          createdAt: new Date().toISOString(),
          createdBy: actor.name,
          description: `نقطة استعادة أمان تلقائية قبل استرجاع النسخة ${cleanFilename}`,
          data: structuredClone(db),
        });
      } catch {}

      const merged = migrateAndSanitizeDb({
        ...createInitialDb(),
        ...candidate,
      } as PlatformDatabase);

      if (!merged.users.some((u) => u.id === actor.id)) {
        merged.users.push(actor);
      }

      Object.keys(db).forEach((k) => delete (db as any)[k]);
      Object.assign(db, merged);

      appendAudit(
        actor.name,
        actor.role,
        `استرجاع وتطبيق النسخة الاحتياطية (${cleanFilename}) على قاعدة البيانات`,
        'قاعدة البيانات',
        'warning'
      );
      saveDb();

      res.json({
        ok: true,
        message: `تم استرجاع قاعدة البيانات بنجاح من النسخة (${cleanFilename}).`,
      });
    });
  });

  app.delete('/api/admin/database/snapshots/:filename', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!hasPermission(actor, 'admin_dashboard') && actor.role !== 'admin') {
      res.status(403).json({ error: 'غير مصرح بحذف النسخ الاحتياطية.' });
      return;
    }

    const cleanFilename = path.basename(req.params.filename);
    if (!/\.(json|json\.gz)$/i.test(cleanFilename) || cleanFilename.includes('\0')) {
      res.status(400).json({ error: 'اسم ملف النسخة الاحتياطية غير صالح.' });
      return;
    }
    const resolvedBackupsDir = path.resolve(backupsDir);
    const targetPath = path.resolve(backupsDir, cleanFilename);
    if (!targetPath.startsWith(resolvedBackupsDir + path.sep)) {
      res.status(403).json({ error: 'مسار النسخة الاحتياطية غير مسموح به.' });
      return;
    }
    if (!fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'الملف غير موجود.' });
      return;
    }

    try {
      fs.unlinkSync(targetPath);
      appendAudit(
        actor.name,
        actor.role,
        `حذف النسخة الاحتياطية (${cleanFilename})`,
        'قاعدة البيانات',
        'info'
      );
      res.json({ ok: true, message: 'تم حذف النسخة الاحتياطية بنجاح.' });
    } catch (err) {
      res.status(500).json({ error: 'تعذر حذف ملف النسخة الاحتياطية.' });
    }
  });

  // Verify WhatsApp OTP (Strictly binds Phone + Purpose + ChallengeId + Code Hash)
  app.post('/api/otp/verify', (req, res) => {
    const { phone, code, challengeId, purpose } = req.body as {
      phone?: string;
      code?: string;
      challengeId?: string;
      purpose?: 'register' | 'reset' | 'login';
    };
    const normalized = normalizeYemeniPhone(phone || '');
    if (!checkRateLimit(req, res, 'otp-verify', 10, 60_000, normalized)) return;

    const entry = otpStore.get(normalized);
    if (!entry) {
      res.status(404).json({
        error: 'لم يتم طلب كود تحقق لهذا الرقم بعد. اطلب الكود أولاً.',
      });
      return;
    }
    if (Date.now() > entry.expiresAt) {
      otpStore.delete(normalized);
      res.status(400).json({
        error: 'انتهت صلاحية كود التحقق. يرجى طلب كود جديد.',
      });
      return;
    }

    const expectedPurpose = purpose || 'register';
    if (entry.purpose !== expectedPurpose) {
      res.status(400).json({
        error: 'غرض كود التحقق لا يطابق هذه العملية.',
      });
      return;
    }
    if (challengeId && entry.challengeId !== challengeId.trim()) {
      res.status(400).json({
        error: 'مرجع التحدي (Challenge ID) غير متطابق.',
      });
      return;
    }

    if (entry.verified) {
      res.json({
        verified: true,
        phone: normalized,
        challengeId: entry.challengeId,
      });
      return;
    }
    if (entry.attempts >= 5) {
      res.status(429).json({
        error: 'تجاوزت عدد المحاولات المسموح بها. اطلب كود تحقق جديد.',
      });
      return;
    }

    entry.attempts += 1;
    const isValid = verifyOtpCodeHash({
      phone: entry.phone,
      purpose: entry.purpose,
      challengeId: entry.challengeId,
      code: String(code || '').trim(),
      expectedHash: entry.codeHash,
      secret: options.sessionSecret,
    });
    if (!isValid) {
      res.status(400).json({
        error: 'كود التحقق غير صحيح. تأكد من رسالة الواتساب وحاول مجدداً.',
      });
      return;
    }

    entry.verified = true;
    res.json({
      verified: true,
      phone: normalized,
      challengeId: entry.challengeId,
    });
  });

  // Register New Account (Blocks admin/staff self-signup, hashes password with scrypt, strict allowlist)
  app.post('/api/auth/register', async (req, res) => {
    if (!checkRateLimit(req, res, 'register', 8, 60_000)) return;

    const body = req.body as Partial<PlatformUser> & {
      otpCode?: string;
      challengeId?: string;
      password?: string;
    };

    if (body.role === 'admin' || body.role === 'staff') {
      res.status(403).json({
        error: 'لا يمكن إنشاء حساب إداري أو موظف عبر التسجيل العام.',
      });
      return;
    }

    const normalizedPhone = normalizeYemeniPhone(body.phone || '');
    if (!body.name || body.name.trim().length < 2) {
      res.status(400).json({ error: 'يرجى إدخال الاسم الكامل.' });
      return;
    }
    if (!isValidYemeniMobile(normalizedPhone)) {
      res.status(400).json({ error: 'رقم الجوال اليمني غير صالح.' });
      return;
    }

    const passCheck = validateStrongPassword(body.password);
    if (!passCheck.valid) {
      res.status(400).json({ error: passCheck.error });
      return;
    }

    await withDbLock(async () => {
      const cleanUsername = body.username?.trim();
      if (
        cleanUsername &&
        db.users.some(
          (u) => u.username?.toLowerCase() === cleanUsername.toLowerCase()
        )
      ) {
        res.status(409).json({
          error: 'اسم المستخدم مسجل مسبقاً، يرجى اختيار اسم مستخدم آخر.',
        });
        return;
      }

      if (db.users.some((u) => u.phone === normalizedPhone)) {
        res.status(409).json({
          error: 'رقم الجوال مسجل مسبقاً، يرجى التوجه لتسجيل الدخول.',
        });
        return;
      }

      const otpEntry = otpStore.get(normalizedPhone);
      let otpVerified = false;
      if (db.config.requireWhatsappOtp) {
        if (
          !otpEntry ||
          otpEntry.purpose !== 'register' ||
          Date.now() > otpEntry.expiresAt ||
          (body.challengeId && otpEntry.challengeId !== body.challengeId.trim())
        ) {
          res.status(403).json({
            error: 'يجب طلب كود التحقق عبر واتساب وتوثيقه أولاً.',
          });
          return;
        }

        let otpValid = Boolean(otpEntry.verified);
        if (!otpValid && body.otpCode && body.otpCode.trim()) {
          if (otpEntry.attempts >= 5) {
            res.status(429).json({
              error: 'تجاوزت عدد المحاولات المسموح بها لكود التحقق.',
            });
            return;
          }
          otpEntry.attempts += 1;
          otpValid = verifyOtpCodeHash({
            phone: otpEntry.phone,
            purpose: 'register',
            challengeId: otpEntry.challengeId,
            code: body.otpCode.trim(),
            expectedHash: otpEntry.codeHash,
            secret: options.sessionSecret,
          });
        }

        if (!otpValid) {
          res.status(403).json({
            error:
              'يجب إتمام التحقق الفعلي عبر كود واتساب أو تأكيد الإدارة قبل إنشاء الحساب.',
          });
          return;
        }
        otpVerified = true;
      }

      const allowedRole: UserRole =
        body.role &&
        [
          'customer',
          'driver',
          'merchant',
          'craftsman',
          'hospital',
          'clinic',
          'pharmacy',
          'medical_wholesaler',
        ].includes(body.role)
          ? body.role
          : 'customer';

      const docValidation = validateDriverRegistrationDocs({
        role: allowedRole,
        nationalIdPhoto: body.nationalIdPhoto,
        vehicleDocsPhoto: body.vehicleDocsPhoto,
      });
      if (!docValidation.valid) {
        res.status(400).json({ error: docValidation.error });
        return;
      }

      const medicalValidation = validateMedicalRegistrationDocs({
        role: allowedRole,
        medicalEntityName: body.medicalEntityName,
        medicalLicenseNumber: body.medicalLicenseNumber,
        medicalDirectorName: body.medicalDirectorName,
        medicalDocs: body.medicalDocs,
      });
      if (!medicalValidation.valid) {
        res.status(400).json({ error: medicalValidation.error });
        return;
      }

      const rawEmail = typeof body.email === 'string' ? body.email.trim() : '';
      if (!isValidOptionalEmail(rawEmail)) {
        res.status(400).json({ error: 'صيغة البريد الإلكتروني غير صحيحة.' });
        return;
      }

      const isMedicalEntity = isMedicalRole(allowedRole);
      const needsAdminApproval =
        isMedicalEntity ||
        db.config.requireAdminApprovalForAll !== false ||
        allowedRole !== 'customer';

      const sanitizedMedDocs = isMedicalEntity
        ? sanitizeMedicalDocs(body.medicalDocs)
        : undefined;

      const cleanStoreName =
        allowedRole === 'merchant'
          ? sanitizeRegistrationText(body.storeName, 120)
          : undefined;
      const cleanStoreCategory =
        allowedRole === 'merchant'
          ? sanitizeRegistrationText(body.storeCategory, 80)
          : undefined;
      const cleanStoreType =
        allowedRole === 'merchant'
          ? sanitizeMerchantStoreType(body.storeType)
          : undefined;
      const cleanStoreDesc =
        allowedRole === 'merchant'
          ? sanitizeRegistrationText(body.storeDescription, 400)
          : undefined;
      const cleanCommercialReg =
        allowedRole === 'merchant'
          ? sanitizeRegistrationText(body.commercialRegisterNumber, 60)
          : undefined;
      const cleanWorkingHours =
        allowedRole === 'merchant'
          ? sanitizeRegistrationText(body.workingHours, 80)
          : undefined;
      const cleanStoreDelivery =
        allowedRole === 'merchant' && typeof body.storeDeliveryAvailable === 'boolean'
          ? body.storeDeliveryAvailable
          : undefined;

      const cleanNationalIdNumber =
        allowedRole === 'driver' || allowedRole === 'craftsman'
          ? sanitizeRegistrationText(body.nationalIdNumber, 40)
          : undefined;
      const cleanPlateNumber =
        allowedRole === 'driver'
          ? sanitizeRegistrationText(body.vehiclePlateNumber, 40)
          : undefined;
      const cleanDrivingLicense =
        allowedRole === 'driver'
          ? sanitizeRegistrationText(body.drivingLicenseNumber, 50)
          : undefined;
      const cleanVehicleModel =
        allowedRole === 'driver'
          ? sanitizeRegistrationText(body.vehicleModel, 60)
          : undefined;

      const cleanWorkshopName =
        allowedRole === 'craftsman'
          ? sanitizeRegistrationText(body.workshopName, 100)
          : undefined;
      const cleanCraftBio =
        allowedRole === 'craftsman'
          ? sanitizeRegistrationText(body.craftBio, 400)
          : undefined;
      const cleanCraftExpYears =
        allowedRole === 'craftsman'
          ? sanitizeOptionalInt(body.craftExperienceYears, 0, 60)
          : undefined;
      const cleanCraftWarrantyDays =
        allowedRole === 'craftsman'
          ? sanitizeOptionalInt(body.craftWarrantyDays, 0, 365)
          : undefined;
      const cleanCraftWorkingHours =
        allowedRole === 'craftsman'
          ? sanitizeRegistrationText(body.craftWorkingHours, 80)
          : undefined;
      const cleanCraftEmergency =
        allowedRole === 'craftsman' && typeof body.craftEmergencyAvailable === 'boolean'
          ? body.craftEmergencyAvailable
          : undefined;
      const cleanCraftIdPhoto =
        allowedRole === 'craftsman'
          ? sanitizeOptionalPhotoDataUrl(body.nationalIdPhoto)
          : undefined;

      const cleanMedicalPhone = isMedicalEntity
        ? sanitizeRegistrationText(body.medicalEntityPhone, 24)
        : undefined;
      const cleanMedicalSpecialties = isMedicalEntity
        ? sanitizeRegistrationText(body.medicalSpecialties, 260)
        : undefined;
      const cleanMedicalHours = isMedicalEntity
        ? sanitizeRegistrationText(body.medicalWorkingHours, 80)
        : undefined;
      const cleanMedicalEmergency =
        isMedicalEntity && typeof body.medicalHasEmergency24h === 'boolean'
          ? body.medicalHasEmergency24h
          : undefined;
      const cleanMedicalCommReg = isMedicalEntity
        ? sanitizeRegistrationText(body.medicalCommercialRegisterNumber, 60)
        : undefined;
      const cleanMedicalTax = isMedicalEntity
        ? sanitizeRegistrationText(body.medicalTaxNumber, 60)
        : undefined;

      const newUser: PlatformUser = {
        id: `usr-${Date.now()}`,
        username: cleanUsername || undefined,
        passwordHash: await hashPasswordAsync(body.password!.trim()),
        mustResetPassword: false,
        tokenVersion: 1,
        name: body.name!.trim(),
        phone: normalizedPhone,
        email: rawEmail || undefined,
        role: allowedRole,
        permissions: getDefaultPermissionsForRole(
          allowedRole,
          db.config.roleEntryPermissions
        ),
        governorate: body.governorate || 'أمانة العاصمة',
        district: body.district || 'السبعين',
        savedAddress:
          typeof body.savedAddress === 'string'
            ? body.savedAddress.trim()
            : undefined,
        whatsappVerified: otpVerified,
        accountStatus: needsAdminApproval ? 'pending_approval' : 'active',
        walletBalance: 0,
        preferredWallet: body.preferredWallet || 'jaib',
        walletNumber: body.walletNumber || normalizedPhone,
        isOnline: allowedRole === 'driver',
        vehicleType:
          allowedRole === 'driver'
            ? sanitizeRegistrationText(body.vehicleType, 80)
            : undefined,
        vehiclePlateNumber: cleanPlateNumber,
        vehicleModel: cleanVehicleModel,
        nationalIdNumber: cleanNationalIdNumber,
        drivingLicenseNumber: cleanDrivingLicense,
        nationalIdPhoto:
          allowedRole === 'driver'
            ? sanitizeOptionalPhotoDataUrl(body.nationalIdPhoto)
            : cleanCraftIdPhoto,
        vehicleDocsPhoto:
          allowedRole === 'driver'
            ? sanitizeOptionalPhotoDataUrl(body.vehicleDocsPhoto)
            : undefined,
        storeName: cleanStoreName,
        storeCategory: cleanStoreCategory,
        storeType: cleanStoreType,
        storeDescription: cleanStoreDesc,
        commercialRegisterNumber: cleanCommercialReg,
        workingHours: cleanWorkingHours,
        storeDeliveryAvailable: cleanStoreDelivery,
        workshopName: cleanWorkshopName,
        craftSpecialty:
          allowedRole === 'craftsman'
            ? sanitizeRegistrationText(body.craftSpecialty, 100)
            : undefined,
        craftBio: cleanCraftBio,
        craftExperienceYears: cleanCraftExpYears,
        craftWarrantyDays: cleanCraftWarrantyDays,
        craftWorkingHours: cleanCraftWorkingHours,
        craftEmergencyAvailable: cleanCraftEmergency,
        medicalEntityName: isMedicalEntity
          ? String(body.medicalEntityName || body.name).trim()
          : undefined,
        medicalEntityPhone: cleanMedicalPhone,
        medicalSpecialties: cleanMedicalSpecialties,
        medicalWorkingHours: cleanMedicalHours,
        medicalHasEmergency24h: cleanMedicalEmergency,
        medicalCommercialRegisterNumber: cleanMedicalCommReg,
        medicalTaxNumber: cleanMedicalTax,
        medicalLicenseNumber: isMedicalEntity
          ? String(body.medicalLicenseNumber || '').trim()
          : undefined,
        medicalDirectorName: isMedicalEntity
          ? String(body.medicalDirectorName || '').trim()
          : undefined,
        medicalLicenseExpiry:
          isMedicalEntity && typeof body.medicalLicenseExpiry === 'string'
            ? body.medicalLicenseExpiry.trim()
            : undefined,
        medicalDocs: sanitizedMedDocs,
        medicalSubscriptionStatus: isMedicalEntity ? 'under_review' : undefined,
        ...(() => {
          const coords = normalizeGeoCoords(body.lat, body.lng);
          const locLabel = sanitizeRegistrationText(body.locationLabel, 140);
          return coords
            ? {
                lat: coords.lat,
                lng: coords.lng,
                locationLabel: locLabel || undefined,
                locationPinnedAt: new Date().toISOString(),
              }
            : locLabel
              ? { locationLabel: locLabel }
              : {};
        })(),
        rating: 5.0,
        createdAt: new Date().toISOString(),
      };

      db.users.unshift(newUser);

      if (
        allowedRole === 'merchant' ||
        allowedRole === 'craftsman' ||
        (isMedicalEntity && shouldCreateMarketplaceStoreForMedicalRole(allowedRole))
      ) {
        const isWholesaler = allowedRole === 'medical_wholesaler';
        const isPharmacy = allowedRole === 'pharmacy';
        const newStore: StoreVendor = {
          id: `store-${Date.now()}`,
          ownerId: newUser.id,
          name: isMedicalEntity
            ? newUser.medicalEntityName || newUser.name
            : allowedRole === 'craftsman'
              ? newUser.workshopName ||
                `${newUser.name} — ${newUser.craftSpecialty || 'خدمات مهنية'}`
              : newUser.storeName || `متجر ${newUser.name}`,
          vendorType: allowedRole === 'craftsman' ? 'craftsman' : 'store',
          storeType: isWholesaler
            ? 'wholesale_hub'
            : isPharmacy
              ? 'retail_market'
              : allowedRole === 'merchant'
                ? newUser.storeType
                : undefined,
          displayLayout:
            isWholesaler || newUser.storeType === 'wholesale_hub'
              ? 'table_wholesale'
              : newUser.storeType === 'restaurant_cafe'
                ? 'compact_menu'
                : undefined,
          category: isWholesaler
            ? 'جملة أدوية ومستلزمات طبية'
            : isPharmacy
              ? 'صيدليات ومستلزمات طبية'
              : allowedRole === 'craftsman'
                ? newUser.craftSpecialty || 'صيانة ومهن تقنية'
                : newUser.storeCategory || 'تجارة عامة',
          governorate: newUser.governorate,
          district: newUser.district,
          address: newUser.savedAddress || newUser.locationLabel,
          lat: newUser.lat,
          lng: newUser.lng,
          locationLabel: newUser.locationLabel,
          locationPinnedAt: newUser.locationPinnedAt,
          description: isWholesaler
            ? cleanMedicalSpecialties
              ? `مورد جملة أدوية ومستلزمات طبية معتمد. التخصصات: ${cleanMedicalSpecialties}`
              : 'مورد جملة أدوية ومستلزمات طبية معتمد للصيدليات والمستشفيات والعيادات.'
            : isPharmacy
              ? cleanMedicalSpecialties
                ? `صيدلية مرخصة مرتبطة بالسوق العام. الخدمات: ${cleanMedicalSpecialties}`
                : 'صيدلية مرخصة ومرتبطة بالسوق العام لبيع المستلزمات والمنتجات الطبية.'
              : allowedRole === 'craftsman'
                ? newUser.craftBio ||
                  `خدمات ${newUser.craftSpecialty || 'صيانة ومهن تقنية'} في ${newUser.governorate} - ${newUser.district}.`
                : newUser.storeDescription ||
                  'حساب تجاري مسجل عبر منصة كنز اليمن — جاهز لاستقبال الطلبات.',
          craftSpecialty:
            allowedRole === 'craftsman' ? newUser.craftSpecialty : undefined,
          experienceYears:
            allowedRole === 'craftsman' ? newUser.craftExperienceYears : undefined,
          warrantyDays:
            allowedRole === 'craftsman' ? newUser.craftWarrantyDays : undefined,
          workingHours:
            allowedRole === 'craftsman'
              ? newUser.craftWorkingHours
              : isMedicalEntity
                ? newUser.medicalWorkingHours
                : newUser.workingHours,
          emergencyService:
            allowedRole === 'craftsman'
              ? newUser.craftEmergencyAvailable
              : isMedicalEntity
                ? newUser.medicalHasEmergency24h
                : undefined,
          image: isMedicalEntity
            ? '/src/assets/images/hero_yemen_commerce_1794956798825.jpg'
            : allowedRole === 'craftsman'
              ? '/src/assets/images/store_tech_craft_1794956799799.jpg'
              : '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
          rating: 5.0,
          deliveryMinutes: 40,
          verified: false,
          isOpen: !isMedicalEntity,
        };
        db.stores.unshift(newStore);
      }

      if (isMedicalEntity) {
        const facType = getFacilityTypeForMedicalRole(allowedRole);
        if (facType) {
          const parsedSpecs = parseCommaSeparatedSpecialties(cleanMedicalSpecialties);
          void upsertMedicalEntityFacilityDraft({
            ownerId: newUser.id,
            name: newUser.medicalEntityName || newUser.name,
            facilityType: facType,
            governorate: newUser.governorate,
            district: newUser.district,
            address: newUser.savedAddress,
            phone: newUser.medicalEntityPhone || newUser.phone,
            specialties: parsedSpecs.length > 0 ? parsedSpecs : undefined,
            workingHours: newUser.medicalWorkingHours,
            emergency24h: newUser.medicalHasEmergency24h,
            lat: newUser.lat,
            lng: newUser.lng,
            locationLabel: newUser.locationLabel,
            description: cleanMedicalSpecialties
              ? `منشأة طبية مسجلة عبر منصة كنز اليمن — التخصصات والأقسام: ${cleanMedicalSpecialties}`
              : undefined,
          });
        }
      }

      appendAudit(
        newUser.name,
        newUser.role,
        otpVerified
          ? `تسجيل حساب جديد موثق عبر واتساب (${newUser.governorate} - ${newUser.district})`
          : `تسجيل حساب جديد بدون تحقق واتساب (${newUser.governorate} - ${newUser.district})`,
        newUser.phone,
        'info'
      );
      otpStore.delete(normalizedPhone);
      saveDb();

      const session = issueSessionResponse(req, res, newUser);
      res.status(201).json({ user: session.user, token: session.token });
    });
  });

  // Forgot Password Step 1: Request Recovery Code via WhatsApp
  app.post('/api/auth/forgot-password/request', async (req, res) => {
    const { identifier } = req.body as { identifier?: string };
    const clean = (identifier || '').trim();
    if (!clean) {
      res.status(400).json({ error: 'يرجى إدخال اسم المستخدم أو رقم الجوال.' });
      return;
    }
    if (!checkRateLimit(req, res, 'forgot-req', 6, 60_000, clean.toLowerCase())) {
      return;
    }

    const user = findUserByIdentifier(db.users, clean, normalizeYemeniPhone);
    if (!user) {
      res.status(404).json({
        error: 'لم يتم العثور على حساب مطابق لاسم المستخدم أو رقم الجوال.',
      });
      return;
    }
    if (user.accountStatus === 'suspended') {
      res.status(403).json({ error: 'هذا الحساب موقوف من الإدارة.' });
      return;
    }

    const code = generateOtpCode();
    const challengeId = generateChallengeId('WR');
    const codeHash = hashOtpCode({
      phone: user.phone,
      purpose: 'reset',
      challengeId,
      code,
      secret: options.sessionSecret,
    });

    const effectiveEnv = getEffectiveOtpEnv();
    const { deliveryMode, providerLabelAr } = await dispatchFreeOtpNotification({
      phone: user.phone,
      code,
      userName: user.name,
      purpose: 'reset',
      challengeId,
      role: user.role,
      env: effectiveEnv,
      fetchImpl: options.otpFetchImpl,
    });

    const autoDispatched = isAutomatedWhatsappDelivery(deliveryMode);
    const providerStatus = getFreeOtpProviderStatus(effectiveEnv);
    const telegramUrl = providerStatus.telegramEnabled
      ? buildTelegramBotStartUrl(providerStatus.telegramBotUsername, challengeId)
      : null;

    await withDbLock(() => {
      const nowIso = new Date().toISOString();
      otpStore.set(user.phone, {
        codeHash,
        phone: user.phone,
        role: user.role,
        name: user.name,
        purpose: 'reset',
        challengeId,
        deliveryMode,
        whatsappMessageDispatched: autoDispatched,
        whatsappDispatchedAt: autoDispatched ? nowIso : undefined,
        expiresAt: Date.now() + 10 * 60 * 1000,
        attempts: 0,
        verified: false,
        createdAt: nowIso,
      });

      const whatsappUrl = buildWhatsappChallengeUrl({
        supportNumber: db.config.supportWhatsappNumber,
        userPhone: user.phone,
        userName: user.name,
        roleLabel: 'استعادة كلمة المرور',
        challengeId,
        purpose: 'reset',
      });

      const maskedPhone =
        user.phone.length >= 6
          ? `${user.phone.slice(0, 3)}***${user.phone.slice(-3)}`
          : user.phone;

      appendAudit(
        user.name,
        user.role,
        `طلب استعادة كلمة المرور (${challengeId}) عبر ${providerLabelAr}`,
        maskedPhone,
        'warning'
      );
      saveDb();

      res.json({
        ok: true,
        phone: user.phone,
        maskedPhone,
        challengeId,
        deliveryMode,
        providerLabelAr,
        autoDispatched,
        whatsappUrl,
        telegramUrl,
        firebasePhoneEnabled: providerStatus.firebasePhoneEnabled,
        supportNumber: db.config.supportWhatsappNumber,
      });
    });
  });

  // Forgot Password Step 2: Verify 'reset' OTP + ChallengeId & Hash New Password + Revoke Sessions
  app.post('/api/auth/forgot-password/reset', async (req, res) => {
    const { identifier, otpCode, challengeId, newPassword } = req.body as {
      identifier?: string;
      otpCode?: string;
      challengeId?: string;
      newPassword?: string;
    };

    if (
      !checkRateLimit(
        req,
        res,
        'forgot-reset',
        8,
        60_000,
        (identifier || '').trim().toLowerCase()
      )
    ) {
      return;
    }

    const passCheck = validateStrongPassword(newPassword);
    if (!passCheck.valid) {
      res.status(400).json({ error: passCheck.error });
      return;
    }

    await withDbLock(() => {
      const user = findUserByIdentifier(
        db.users,
        identifier || '',
        normalizeYemeniPhone
      );
      if (!user) {
        res.status(404).json({ error: 'الحساب غير موجود.' });
        return;
      }

      const entry = otpStore.get(user.phone);
      if (!entry || entry.purpose !== 'reset') {
        res.status(404).json({
          error: 'يرجى طلب كود استعادة كلمة المرور أولاً.',
        });
        return;
      }
      if (Date.now() > entry.expiresAt) {
        otpStore.delete(user.phone);
        res.status(400).json({
          error: 'انتهت صلاحية كود الاستعادة. اطلب كوداً جديداً.',
        });
        return;
      }
      if (challengeId && entry.challengeId !== challengeId.trim()) {
        res.status(400).json({ error: 'مرجع طلب الاستعادة غير متطابق.' });
        return;
      }
      if (!entry.whatsappMessageDispatched && !entry.verified) {
        res.status(400).json({
          error:
            'يرجى أولاً إرسال رسالة طلب الاستعادة عبر واتساب لتأكيد هويتك.',
        });
        return;
      }
      if (!entry.verified) {
        if (entry.attempts >= 5) {
          res.status(429).json({ error: 'تم تجاوز عدد المحاولات المسموح بها.' });
          return;
        }
        entry.attempts += 1;
        const ok = verifyOtpCodeHash({
          phone: entry.phone,
          purpose: 'reset',
          challengeId: entry.challengeId,
          code: String(otpCode || '').trim(),
          expectedHash: entry.codeHash,
          secret: options.sessionSecret,
        });
        if (!ok) {
          res.status(400).json({
            error: 'كود الاستعادة غير صحيح. تأكد من رسالة الواتساب وأعد المحاولة.',
          });
          return;
        }
      }

      user.passwordHash = hashPassword(newPassword!.trim());
      user.mustResetPassword = false;
      user.tokenVersion = (user.tokenVersion ?? 1) + 1;
      sessionManager.revokeAllForUser(user.id);
      otpStore.delete(user.phone);

      appendAudit(
        user.name,
        user.role,
        'تغيير كلمة المرور عبر بوابة استعادة الحساب وإلغاء الجلسات القديمة',
        user.username || user.phone,
        'warning'
      );
      saveDb();

      res.json({
        ok: true,
        message: 'تم تحديث كلمة المرور بنجاح. يمكنك تسجيل الدخول الآن.',
      });
    });
  });

  // Update Own Profile & Wallet Data (Allowlisted fields ONLY, phone uniqueness enforced)
  app.patch('/api/users/:id/profile', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const targetUser = db.users.find((u) => u.id === req.params.id);
      if (!targetUser) {
        res.status(404).json({ error: 'الحساب غير موجود.' });
        return;
      }
      const isAdminEditor =
        actor.id !== targetUser.id && hasPermission(actor, 'edit_any_user');
      if (actor.id !== targetUser.id && !isAdminEditor) {
        res.status(403).json({ error: 'لا تملك صلاحية تعديل بيانات هذا الحساب.' });
        return;
      }
      if (
        targetUser.role === 'admin' &&
        actor.id !== targetUser.id &&
        actor.role !== 'admin'
      ) {
        res.status(403).json({ error: 'لا يمكن لغير المدير العام تعديل حساب المدير.' });
        return;
      }

      const {
        name,
        phone,
        email,
        governorate,
        district,
        savedAddress,
        preferredWallet,
        walletNumber,
        vehicleType,
        vehiclePlateNumber,
        vehicleModel,
        nationalIdNumber,
        drivingLicenseNumber,
        storeName,
        storeCategory,
        storeType,
        storeDescription,
        commercialRegisterNumber,
        workingHours,
        storeDeliveryAvailable,
        workshopName,
        craftSpecialty,
        craftBio,
        craftExperienceYears,
        craftWarrantyDays,
        craftWorkingHours,
        craftEmergencyAvailable,
        medicalEntityPhone,
        medicalSpecialties,
        medicalWorkingHours,
        medicalHasEmergency24h,
        medicalCommercialRegisterNumber,
        medicalTaxNumber,
        lat,
        lng,
        locationLabel,
      } = req.body as Partial<PlatformUser>;

      if (phone) {
        if (!isValidYemeniMobile(phone)) {
          res.status(400).json({ error: 'رقم الجوال اليمني غير صالح.' });
          return;
        }
        const normalizedPhone = normalizeYemeniPhone(phone);
        if (
          db.users.some(
            (u) => u.id !== targetUser.id && u.phone === normalizedPhone
          )
        ) {
          res.status(409).json({
            error: 'رقم الجوال مستخدم بالفعل لحساب آخر.',
          });
          return;
        }
        targetUser.phone = normalizedPhone;
      }

      if (name !== undefined) {
        if (typeof name !== 'string' || name.trim().length < 2) {
          res.status(400).json({ error: 'الاسم الكامل يجب أن يكون حرفين على الأقل.' });
          return;
        }
        targetUser.name = name.trim();
      }
      if (email !== undefined) {
        const trimmedEmail = typeof email === 'string' ? email.trim() : '';
        if (!isValidOptionalEmail(trimmedEmail)) {
          res.status(400).json({ error: 'صيغة البريد الإلكتروني غير صحيحة.' });
          return;
        }
        targetUser.email = trimmedEmail || undefined;
      }
      if (governorate) targetUser.governorate = governorate;
      if (district) targetUser.district = district;
      if (savedAddress !== undefined) {
        targetUser.savedAddress = sanitizeRegistrationText(savedAddress, 240);
      }
      if (preferredWallet) targetUser.preferredWallet = preferredWallet;
      if (walletNumber !== undefined) {
        targetUser.walletNumber = typeof walletNumber === 'string' ? walletNumber.trim() : '';
      }
      if (vehicleType !== undefined) {
        targetUser.vehicleType = sanitizeRegistrationText(vehicleType, 80);
      }
      if (vehiclePlateNumber !== undefined) {
        targetUser.vehiclePlateNumber = sanitizeRegistrationText(vehiclePlateNumber, 40);
      }
      if (vehicleModel !== undefined) {
        targetUser.vehicleModel = sanitizeRegistrationText(vehicleModel, 60);
      }
      if (nationalIdNumber !== undefined) {
        targetUser.nationalIdNumber = sanitizeRegistrationText(nationalIdNumber, 40);
      }
      if (drivingLicenseNumber !== undefined) {
        targetUser.drivingLicenseNumber = sanitizeRegistrationText(drivingLicenseNumber, 50);
      }
      if (storeName !== undefined) {
        targetUser.storeName = sanitizeRegistrationText(storeName, 120);
      }
      if (storeCategory !== undefined) {
        targetUser.storeCategory = sanitizeRegistrationText(storeCategory, 80);
      }
      if (storeType !== undefined) {
        targetUser.storeType = sanitizeMerchantStoreType(storeType);
      }
      if (storeDescription !== undefined) {
        targetUser.storeDescription = sanitizeRegistrationText(storeDescription, 400);
      }
      if (commercialRegisterNumber !== undefined) {
        targetUser.commercialRegisterNumber = sanitizeRegistrationText(commercialRegisterNumber, 60);
      }
      if (workingHours !== undefined) {
        targetUser.workingHours = sanitizeRegistrationText(workingHours, 80);
      }
      if (typeof storeDeliveryAvailable === 'boolean') {
        targetUser.storeDeliveryAvailable = storeDeliveryAvailable;
      }
      if (workshopName !== undefined) {
        targetUser.workshopName = sanitizeRegistrationText(workshopName, 100);
      }
      if (craftSpecialty !== undefined) {
        targetUser.craftSpecialty = sanitizeRegistrationText(craftSpecialty, 100);
      }
      if (craftBio !== undefined) {
        targetUser.craftBio = sanitizeRegistrationText(craftBio, 400);
      }
      if (typeof craftExperienceYears === 'number') {
        targetUser.craftExperienceYears = sanitizeOptionalInt(craftExperienceYears, 0, 60);
      }
      if (typeof craftWarrantyDays === 'number') {
        targetUser.craftWarrantyDays = sanitizeOptionalInt(craftWarrantyDays, 0, 365);
      }
      if (craftWorkingHours !== undefined) {
        targetUser.craftWorkingHours = sanitizeRegistrationText(craftWorkingHours, 80);
      }
      if (typeof craftEmergencyAvailable === 'boolean') {
        targetUser.craftEmergencyAvailable = craftEmergencyAvailable;
      }
      if (medicalEntityPhone !== undefined) {
        targetUser.medicalEntityPhone = sanitizeRegistrationText(medicalEntityPhone, 24);
      }
      if (medicalSpecialties !== undefined) {
        targetUser.medicalSpecialties = sanitizeRegistrationText(medicalSpecialties, 260);
      }
      if (medicalWorkingHours !== undefined) {
        targetUser.medicalWorkingHours = sanitizeRegistrationText(medicalWorkingHours, 80);
      }
      if (typeof medicalHasEmergency24h === 'boolean') {
        targetUser.medicalHasEmergency24h = medicalHasEmergency24h;
      }
      if (medicalCommercialRegisterNumber !== undefined) {
        targetUser.medicalCommercialRegisterNumber = sanitizeRegistrationText(
          medicalCommercialRegisterNumber,
          60
        );
      }
      if (medicalTaxNumber !== undefined) {
        targetUser.medicalTaxNumber = sanitizeRegistrationText(medicalTaxNumber, 60);
      }
      if (lat === null || lng === null) {
        delete targetUser.lat;
        delete targetUser.lng;
        delete targetUser.locationPinnedAt;
      } else if (lat !== undefined || lng !== undefined) {
        const coords = normalizeGeoCoords(lat, lng);
        if (coords) {
          targetUser.lat = coords.lat;
          targetUser.lng = coords.lng;
          targetUser.locationPinnedAt = new Date().toISOString();
        }
      }
      if (locationLabel !== undefined) {
        targetUser.locationLabel = sanitizeRegistrationText(locationLabel, 140) || undefined;
      }
      // Keep owned store location synchronized with owner profile
      const ownedStore = db.stores.find((s) => s.ownerId === targetUser.id);
      if (ownedStore) {
        if (lat === null || lng === null) {
          delete ownedStore.lat;
          delete ownedStore.lng;
          delete ownedStore.locationPinnedAt;
        } else if (targetUser.lat !== undefined && targetUser.lng !== undefined) {
          ownedStore.lat = targetUser.lat;
          ownedStore.lng = targetUser.lng;
          ownedStore.locationPinnedAt = targetUser.locationPinnedAt;
        }
        if (locationLabel !== undefined) {
          ownedStore.locationLabel = targetUser.locationLabel;
        }
        if (savedAddress !== undefined) {
          ownedStore.address = targetUser.savedAddress;
        }
      }

      appendAudit(
        actor.name,
        actor.role,
        `تعديل البيانات الشخصية والمحفظة للحساب ${targetUser.name}`,
        targetUser.phone,
        'info'
      );
      saveDb();
      res.json({ user: sanitizeUser(targetUser) });
    });
  });

  // Admin: Full User & RBAC Editor (Strict RBAC escalation prevention)
  app.patch('/api/users/:id', async (req, res) => {
    const actor = enforcePermission(req, res, 'edit_any_user');
    if (!actor) return;

    await withDbLock(() => {
      const targetUser = db.users.find((u) => u.id === req.params.id);
      if (!targetUser) {
        res.status(404).json({ error: 'المستخدم غير موجود.' });
        return;
      }
      if (targetUser.role === 'admin' && actor.role !== 'admin') {
        res.status(403).json({
          error: 'غير مصرح للموظفين بتعديل حساب المدير العام.',
        });
        return;
      }

      const {
        name,
        username,
        password,
        phone,
        role,
        staffTitle,
        permissions,
        governorate,
        district,
        preferredWallet,
        walletNumber,
        walletBalance,
        accountStatus,
      } = req.body as Partial<PlatformUser>;

      if (role && role !== targetUser.role) {
        if (!hasPermission(actor, 'manage_staff_rbac')) {
          res.status(403).json({
            error: 'تغيير دور الحساب يتطلب صلاحية إدارة الصلاحيات (manage_staff_rbac).',
          });
          return;
        }
        if (role === 'admin' && actor.role !== 'admin') {
          res.status(403).json({
            error: 'لا يمكن ترقية حساب إلى مدير عام إلا بواسطة المدير العام.',
          });
          return;
        }
      }

      if (Array.isArray(permissions)) {
        if (!hasPermission(actor, 'manage_staff_rbac')) {
          res.status(403).json({
            error: 'تعديل مصفوفة الصلاحيات يتطلب صلاحية manage_staff_rbac.',
          });
          return;
        }
        if (actor.role !== 'admin') {
          const actorPerms = new Set(getEffectivePermissions(actor));
          const unauthorizedPerm = permissions.find((p) => !actorPerms.has(p));
          if (unauthorizedPerm) {
            res.status(403).json({
              error: `لا يمكنك منح صلاحية (${unauthorizedPerm}) غير متوفرة في حسابك.`,
            });
            return;
          }
        }
      }

      if (phone) {
        if (!isValidYemeniMobile(phone)) {
          res.status(400).json({ error: 'رقم الجوال غير صالح.' });
          return;
        }
        const normalizedPhone = normalizeYemeniPhone(phone);
        if (
          db.users.some(
            (u) => u.id !== targetUser.id && u.phone === normalizedPhone
          )
        ) {
          res.status(409).json({ error: 'رقم الجوال مسجل لحساب آخر.' });
          return;
        }
        targetUser.phone = normalizedPhone;
      }

      if (username !== undefined) {
        const cleanU = username.trim() || undefined;
        if (
          cleanU &&
          db.users.some(
            (u) =>
              u.id !== targetUser.id &&
              u.username?.toLowerCase() === cleanU.toLowerCase()
          )
        ) {
          res.status(409).json({ error: 'اسم المستخدم مسجل لحساب آخر.' });
          return;
        }
        targetUser.username = cleanU;
      }

      if (password && password.trim()) {
        const passCheck = validateStrongPassword(password);
        if (!passCheck.valid) {
          res.status(400).json({ error: passCheck.error });
          return;
        }
        targetUser.passwordHash = hashPassword(password.trim());
        targetUser.mustResetPassword = false;
        targetUser.tokenVersion = (targetUser.tokenVersion ?? 1) + 1;
        sessionManager.revokeAllForUser(targetUser.id);
      }

      if (name && name.trim().length >= 2) targetUser.name = name.trim();
      if (role) {
        targetUser.role = role;
        if (!permissions) {
          targetUser.permissions = getDefaultPermissionsForRole(
            role,
            db.config.roleEntryPermissions
          );
        }
      }
      if (staffTitle !== undefined) targetUser.staffTitle = staffTitle;
      if (Array.isArray(permissions)) {
        targetUser.permissions = sanitizePermissionList(permissions);
      }
      if (governorate) targetUser.governorate = governorate;
      if (district) targetUser.district = district;
      if (preferredWallet) targetUser.preferredWallet = preferredWallet;
      if (walletNumber !== undefined) targetUser.walletNumber = walletNumber;
      if (
        typeof walletBalance === 'number' &&
        Number.isFinite(walletBalance) &&
        hasPermission(actor, 'manage_finance_wallets')
      ) {
        targetUser.walletBalance = Math.max(0, Math.round(walletBalance));
      }
      if (
        typeof req.body?.isVerified === 'boolean' &&
        (actor.role === 'admin' || hasPermission(actor, 'approve_accounts'))
      ) {
        targetUser.isVerified = Boolean(req.body.isVerified);
      }
      if (accountStatus) {
        targetUser.accountStatus = accountStatus;
        if (accountStatus === 'suspended') {
          targetUser.tokenVersion = (targetUser.tokenVersion ?? 1) + 1;
          sessionManager.revokeAllForUser(targetUser.id);
        }
        if (accountStatus === 'active') {
          db.stores.forEach((s) => {
            if (s.ownerId === targetUser.id) s.verified = true;
          });
        }
      }

      appendAudit(
        actor.name,
        actor.role,
        `تعديل شامل لبيانات وصلاحيات ${targetUser.name} (${targetUser.role})`,
        targetUser.phone,
        'warning'
      );
      saveDb();
      res.json({ user: sanitizeUser(targetUser) });
    });
  });

  // Admin/Staff: Approve / Suspend User
  app.patch('/api/users/:id/status', async (req, res) => {
    const actor = enforcePermission(req, res, 'approve_accounts');
    if (!actor) return;

    await withDbLock(() => {
      const user = db.users.find((u) => u.id === req.params.id);
      if (!user) {
        res.status(404).json({ error: 'المستخدم غير موجود.' });
        return;
      }
      if (user.role === 'admin' && actor.role !== 'admin') {
        res.status(403).json({
          error: 'لا يمكن تغيير حالة حساب المدير العام إلا بواسطة المدير العام.',
        });
        return;
      }

      const { accountStatus, role, staffTitle, permissions } = req.body as {
        accountStatus?: PlatformUser['accountStatus'];
        role?: UserRole;
        staffTitle?: string;
        permissions?: PermissionKey[];
      };

      if (role) {
        if (!hasPermission(actor, 'manage_staff_rbac')) {
          res.status(403).json({ error: 'غير مصرح بتغيير الدور الوظيفي.' });
          return;
        }
        if (role === 'admin' && actor.role !== 'admin') {
          res.status(403).json({ error: 'غير مصرح بتعيين مدير عام.' });
          return;
        }
        user.role = role;
        user.permissions = getDefaultPermissionsForRole(
          role,
          db.config.roleEntryPermissions
        );
      }

      if (Array.isArray(permissions)) {
        if (!hasPermission(actor, 'manage_staff_rbac')) {
          res.status(403).json({ error: 'غير مصرح بتعديل الصلاحيات.' });
          return;
        }
        if (actor.role !== 'admin') {
          const actorPerms = new Set(getEffectivePermissions(actor));
          if (permissions.some((p) => !actorPerms.has(p))) {
            res.status(403).json({
              error: 'لا يمكنك منح صلاحية لا يمتلكها حسابك.',
            });
            return;
          }
        }
        user.permissions = [...permissions];
      }

      if (accountStatus) {
        user.accountStatus = accountStatus;
        if (accountStatus === 'suspended') {
          user.tokenVersion = (user.tokenVersion ?? 1) + 1;
          sessionManager.revokeAllForUser(user.id);
        }
      }
      if (staffTitle !== undefined) user.staffTitle = staffTitle;
      if (accountStatus === 'active') {
        if (isMedicalRole(user.role)) {
          user.medicalSubscriptionStatus = 'approved';
          user.isVerified = true;
          void syncMedicalFacilityStatus(user.id, { active: true, verified: true });
        }
        db.stores.forEach((s) => {
          if (s.ownerId === user.id) {
            s.verified = true;
            if (isMedicalRole(user.role)) s.isOpen = true;
          }
        });
      } else if (accountStatus === 'suspended' && isMedicalRole(user.role)) {
        user.medicalSubscriptionStatus = 'rejected';
        user.isVerified = false;
        void syncMedicalFacilityStatus(user.id, { active: false, verified: false });
        db.stores.forEach((s) => {
          if (s.ownerId === user.id) s.isOpen = false;
        });
      }

      appendAudit(
        actor.name,
        actor.role,
        `تحديث حالة حساب ${user.name} إلى ${user.accountStatus}`,
        user.phone,
        accountStatus === 'suspended' ? 'critical' : 'info'
      );
      saveDb();
      res.json({ user: sanitizeUser(user) });
    });
  });

  // Wallet Topup Request (ALWAYS creates 'pending' transaction; Finance/Admin credits balance after verification)
  app.post('/api/wallets/topup', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res, 'wallet-topup', 20, 60_000, actor.id)) return;

    await withDbLock(() => {
      const { userId, amount, currencyCode, walletProvider, referenceCode } = req.body as {
        userId?: string;
        amount?: number;
        currencyCode?: SupportedCurrencyCode;
        walletProvider?: WalletProvider;
        referenceCode?: string;
      };

      const targetId =
        userId && hasPermission(actor, 'manage_finance_wallets')
          ? userId
          : actor.id;
      if (
        userId &&
        userId !== actor.id &&
        !hasPermission(actor, 'manage_finance_wallets')
      ) {
        res.status(403).json({ error: 'غير مصرح بشحن محفظة حساب آخر.' });
        return;
      }

      const user = db.users.find((u) => u.id === targetId);
      if (!user) {
        res.status(404).json({ error: 'الحساب غير موجود.' });
        return;
      }

      const currCfg = sanitizeCurrencyConfig(
        db.config.currencyConfig,
        DEFAULT_CURRENCY_CONFIG
      );
      const reqCurrency = normalizeCurrencyCode(currencyCode);
      const resolvedCurrency: SupportedCurrencyCode =
        currCfg.enabledCurrencies.includes(reqCurrency) ? reqCurrency : 'YER';
      const exchangeRateToYer = getCurrencyRateToBaseYer(
        resolvedCurrency,
        currCfg
      );

      const rawAmountCheck = validateMoneyAmount(amount, {
        min: resolvedCurrency === 'YER' ? 500 : 1,
        max: resolvedCurrency === 'YER' ? 10_000_000 : 100_000,
        integer: resolvedCurrency === 'YER',
        label: 'مبلغ الشحن',
      });
      if (!rawAmountCheck.valid) {
        res.status(400).json({
          error:
            resolvedCurrency === 'YER'
              ? 'يجب أن يكون مبلغ الشحن بين 500 ر.ي و 10,000,000 ر.ي.'
              : rawAmountCheck.error,
        });
        return;
      }
      const originalAmount = rawAmountCheck.value;
      const cleanAmount = convertToBaseYer(
        originalAmount,
        resolvedCurrency,
        currCfg
      );
      if (cleanAmount < 500 || cleanAmount > 10_000_000) {
        res.status(400).json({
          error: 'يجب أن يعادل مبلغ الشحن بين 500 ر.ي و 10,000,000 ر.ي.',
        });
        return;
      }

      const activePaymentMethods = getActivePaymentMethods(
        mergePaymentMethods(db.config.paymentMethods, db.config),
        db.config
      );
      const selectedTopupProvider = walletProvider || user.preferredWallet;
      if (
        walletProvider &&
        !activePaymentMethods.some((m) => m.code === selectedTopupProvider)
      ) {
        res.status(400).json({
          error: 'وسيلة الدفع المختارة معطلة مؤقتاً من قبل الإدارة.',
        });
        return;
      }

      const refCheck = validateRealTransferReference(referenceCode);
      if (!refCheck.ok) {
        res.status(400).json({ error: refCheck.error });
        return;
      }
      const cleanRef = refCheck.reference;

      if (
        findDuplicateTransferReference({
          reference: cleanRef,
          orders: db.orders,
          transactions: db.transactions,
          transportRequests: db.directTransportRequests,
          realEstateAds: db.realEstateAds,
        })
      ) {
        res.status(409).json({
          error: 'رقم الإشعار المرجعي مسجل مسبقاً في السجل المالي. يرجى إدخال رقم حوالة حقيقي جديد.',
        });
        return;
      }

      const tx: WalletTransaction = {
        id: `tx-topup-${Date.now()}`,
        actorUserId: actor.id,
        targetUserId: user.id,
        fromUser: `${user.name} (${selectedTopupProvider})`,
        toUser: `محفظة ${user.name} في المنصة`,
        walletProvider: selectedTopupProvider,
        referenceCode: cleanRef,
        amount: cleanAmount,
        currencyCode: resolvedCurrency,
        originalAmount,
        exchangeRateToYer,
        txType: 'wallet_topup',
        status: 'pending',
        note: `طلب شحن رصيد محفظة ${user.name} (${originalAmount} ${resolvedCurrency}) — بانتظار مطابقة قسم المالية`,
        createdAt: new Date().toISOString(),
      };
      db.transactions.unshift(tx);
      appendAudit(
        actor.name,
        actor.role,
        `تسجيل طلب شحن رصيد بمبلغ ${cleanAmount} ر.ي قيد المراجعة (${cleanRef})`,
        tx.referenceCode,
        'info'
      );
      saveDb();
      res.status(201).json({
        user: sanitizeUser(user),
        transaction: tx,
        pendingVerification: true,
      });
    });
  });

  // Wallet Payout Withdrawal Request
  app.post('/api/wallets/payout', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res, 'wallet-payout', 20, 60_000, actor.id)) return;

    await withDbLock(() => {
      const { userId, amount, currencyCode, walletProvider, walletNumber } = req.body as {
        userId?: string;
        amount?: number;
        currencyCode?: SupportedCurrencyCode;
        walletProvider?: WalletProvider;
        walletNumber?: string;
      };
      const targetId =
        userId && hasPermission(actor, 'manage_finance_wallets')
          ? userId
          : actor.id;
      if (
        userId &&
        userId !== actor.id &&
        !hasPermission(actor, 'manage_finance_wallets')
      ) {
        res.status(403).json({ error: 'غير مصرح بطلب سحب من هذا الحساب.' });
        return;
      }
      const user = db.users.find((u) => u.id === targetId);
      if (!user) {
        res.status(404).json({ error: 'الحساب غير موجود.' });
        return;
      }

      const currCfg = sanitizeCurrencyConfig(
        db.config.currencyConfig,
        DEFAULT_CURRENCY_CONFIG
      );
      const reqCurrency = normalizeCurrencyCode(currencyCode);
      const resolvedCurrency: SupportedCurrencyCode =
        currCfg.enabledCurrencies.includes(reqCurrency) ? reqCurrency : 'YER';
      const exchangeRateToYer = getCurrencyRateToBaseYer(
        resolvedCurrency,
        currCfg
      );

      const rawCheck = validateMoneyAmount(amount, {
        min: resolvedCurrency === 'YER' ? 500 : 1,
        max: resolvedCurrency === 'YER' ? Math.max(500, Math.floor(user.walletBalance)) : 100_000,
        integer: resolvedCurrency === 'YER',
        label: 'مبلغ السحب',
      });
      if (!rawCheck.valid) {
        res.status(400).json({
          error: 'المبلغ المطلوب سحبه غير صالح أو يتجاوز رصيد المحفظة المتاح.',
        });
        return;
      }
      const originalAmount = rawCheck.value;
      const cleanAmount = convertToBaseYer(
        originalAmount,
        resolvedCurrency,
        currCfg
      );
      if (cleanAmount < 500 || cleanAmount > user.walletBalance) {
        res.status(400).json({
          error: 'المبلغ المطلوب سحبه غير صالح أو يتجاوز رصيد المحفظة المتاح.',
        });
        return;
      }

      user.walletBalance = Math.round(user.walletBalance - cleanAmount);
      const provider = walletProvider || user.preferredWallet;
      const ref = `WD-${generateChallengeId('WA').slice(3)}`;
      const tx: WalletTransaction = {
        id: `tx-wd-${Date.now()}`,
        actorUserId: user.id,
        targetUserId: user.id,
        fromUser: 'خزينة كنز اليمن',
        toUser: `${user.name} (${walletNumber || user.walletNumber})`,
        walletProvider: provider,
        referenceCode: ref,
        amount: cleanAmount,
        currencyCode: resolvedCurrency,
        originalAmount,
        exchangeRateToYer,
        txType: user.role === 'driver' ? 'driver_settlement' : 'merchant_payout',
        status: 'pending',
        note: `طلب سحب أرباح لحساب ${user.name} (${originalAmount} ${resolvedCurrency}) على ${walletNumber || user.walletNumber}`,
        createdAt: new Date().toISOString(),
      };
      db.transactions.unshift(tx);
      appendAudit(
        actor.name,
        actor.role,
        `طلب سحب أرباح بمبلغ ${cleanAmount} ر.ي (${originalAmount} ${resolvedCurrency}) إلى محفظة ${provider}`,
        ref,
        'info'
      );
      saveDb();
      res.status(201).json({ user: sanitizeUser(user), transaction: tx });
    });
  });

  // Create Order (Strictly derives customer identity from authenticated actor)
  app.post('/api/orders', async (req, res) => {
    const actor = enforcePermission(req, res, 'place_orders');
    if (!actor) return;

    await withDbLock(() => {
      const {
        operationId,
        customerName,
        customerPhone,
        storeId,
        dropoffGovernorate,
        dropoffDistrict,
        dropoffAddress,
        dropoffLat,
        dropoffLng,
        items,
        paymentMethod,
        paymentReference,
        payFromWallet,
        promoCode,
        scheduledDate,
        scheduledSlot,
        craftInspectionNotes,
        currencyCode,
        fulfillmentMode,
      } = req.body as {
        operationId?: string;
        customerName?: string;
        customerPhone?: string;
        storeId?: string;
        dropoffGovernorate?: string;
        dropoffDistrict?: string;
        dropoffAddress?: string;
        dropoffLat?: number;
        dropoffLng?: number;
        items?: {
          productId: string;
          title: string;
          qty: number;
          unitPrice: number;
          offerId?: string;
          variantId?: string;
          variantLabel?: string;
        }[];
        paymentMethod?: WalletProvider;
        paymentReference?: string;
        payFromWallet?: boolean;
        promoCode?: string;
        scheduledDate?: string;
        scheduledSlot?: string;
        craftInspectionNotes?: string;
        currencyCode?: SupportedCurrencyCode;
        fulfillmentMode?: 'delivery' | 'pickup';
      };

      const cleanOpId = operationId?.trim();
      if (cleanOpId) {
        const existingOrder = db.orders.find(
          (o) => o.customerId === actor.id && o.operationId === cleanOpId
        );
        if (existingOrder) {
          res.status(200).json({
            order: sanitizeOrderForActor(existingOrder, actor),
            deduplicated: true,
          });
          return;
        }
      }

      const store = db.stores.find((s) => s.id === storeId);
      if (!store) {
        res.status(404).json({ error: 'المتجر أو مقدم الخدمة غير موجود.' });
        return;
      }
      if (!store.isOpen) {
        res.status(400).json({
          error: 'هذا المتجر مغلق حالياً ولا يستقبل طلبات جديدة.',
        });
        return;
      }
      if (!items || items.length === 0) {
        res.status(400).json({ error: 'السلة فارغة، أضف منتجاً واحداً على الأقل.' });
        return;
      }
      const isStorePickup = fulfillmentMode === 'pickup';
      if (!isStorePickup && (!dropoffAddress || dropoffAddress.trim().length < 4)) {
        res.status(400).json({ error: 'يرجى إدخال عنوان التوصيل التفصيلي.' });
        return;
      }

      const now = new Date().toISOString();
      const allowNegativeStock = Boolean(store.businessSettings?.allowNegativeStock);
      const requestedStockByProduct = new Map<string, number>();
      const requestedOfferQtyByOffer = new Map<string, number>();
      const verifiedItems: PlatformOrder['items'] = [];

      for (const item of items) {
        const product = db.products.find((p) => p.id === item.productId);
        if (!product || product.storeId !== store.id) {
          res.status(400).json({
            error: 'أحد المنتجات في السلة لم يعد متاحاً لدى هذا المتجر.',
          });
          return;
        }
        if (!product.inStock && !allowNegativeStock) {
          res.status(400).json({
            error: `الصنف (${product.title}) نفذت كميته حالياً.`,
          });
          return;
        }
        const rawQty = item.qty === undefined ? 1 : Number(item.qty);
        if (!Number.isFinite(rawQty) || rawQty <= 0) {
          res.status(400).json({
            error: `الكمية المطلوبة للصنف (${product.title}) غير صالحة.`,
          });
          return;
        }
        const cleanQty = Math.min(99, Math.max(1, Math.round(rawQty)));

        if (product.trackInventory !== false && !product.isService) {
          const prevReq = requestedStockByProduct.get(product.id) || 0;
          const totalReq = prevReq + cleanQty;
          const avail = Math.round(product.stockQty ?? (product.inStock ? 100 : 0));
          if (avail - totalReq < 0 && !allowNegativeStock) {
            res.status(409).json({
              error: `الكمية المطلوبة من (${product.title}) تتجاوز المخزون المتاح (${avail}).`,
            });
            return;
          }
          requestedStockByProduct.set(product.id, totalReq);
        }

        let unitPrice = product.price;
        let verifiedOfferId: string | undefined;
        let verifiedVariantId: string | undefined;
        let verifiedVariantLabel: string | undefined;
        let verifiedImage = product.image;
        let verifiedUnitLabel = product.unitLabel;

        if (item.variantId && Array.isArray(product.variants) && product.variants.length > 0) {
          const matchedVariant = resolveProductVariant(product, item.variantId);
          if (!matchedVariant) {
            res.status(400).json({
              error: `الحجم أو المقاس المختار للصنف (${product.title}) غير متاح حالياً.`,
            });
            return;
          }
          if (!isVariantAvailable(matchedVariant, product.inStock) && !allowNegativeStock) {
            res.status(400).json({
              error: `المقاس/الحجم (${matchedVariant.label}) من الصنف (${product.title}) نفذت كميته حالياً.`,
            });
            return;
          }
          unitPrice = matchedVariant.price;
          verifiedVariantId = matchedVariant.id;
          verifiedVariantLabel = matchedVariant.label;
          verifiedUnitLabel = matchedVariant.label;
          if (matchedVariant.image) verifiedImage = matchedVariant.image;
        }

        if (item.offerId) {
          const offer = db.businessOffers.find(
            (o) => o.id === item.offerId && o.storeId === store.id && o.productId === product.id
          );
          if (!offer || !offer.publishedToStorefront) {
            res.status(400).json({ error: `العرض المختار للصنف (${product.title}) غير متاح حالياً.` });
            return;
          }
          const effStatus = evaluateOfferEffectiveStatus(offer, product, Date.now());
          if (effStatus !== 'active') {
            offer.status = effStatus;
            res.status(400).json({ error: `انتهى العرض أو نفذت كميته للصنف (${product.title}).` });
            return;
          }
          const prevOfferReq = requestedOfferQtyByOffer.get(offer.id) || 0;
          const totalOfferReq = prevOfferReq + cleanQty;
          if (offer.soldQuantity + totalOfferReq > offer.maxQuantity) {
            res.status(409).json({
              error: `الكمية المتبقية في العرض (${offer.maxQuantity - offer.soldQuantity}) لا تكفي للطلب.`,
            });
            return;
          }
          requestedOfferQtyByOffer.set(offer.id, totalOfferReq);
          unitPrice = offer.offerPrice;
          verifiedOfferId = offer.id;
        }

        verifiedItems.push({
          productId: product.id,
          title: verifiedVariantLabel ? `${product.title} (${verifiedVariantLabel})` : product.title,
          qty: cleanQty,
          unitPrice,
          offerId: verifiedOfferId,
          variantId: verifiedVariantId,
          variantLabel: verifiedVariantLabel,
          image: verifiedImage,
          unitLabel: verifiedUnitLabel,
        });
      }

      const rawSubtotal = verifiedItems.reduce(
        (acc, item) => acc + item.unitPrice * item.qty,
        0
      );

      const normalizedPromo = promoCode?.trim().toUpperCase();
      const discountAmount =
        normalizedPromo === 'KANZ10' || normalizedPromo === 'WASLA10'
          ? Math.round(rawSubtotal * 0.1)
          : 0;
      const subtotal = Math.max(0, rawSubtotal - discountAmount);

      const pickupGovObj = db.governorates.find(
        (g) => g.name === store.governorate
      );
      const baseFee = pickupGovObj ? pickupGovObj.baseDeliveryFee : 1200;

      const targetGov = isStorePickup ? store.governorate : (dropoffGovernorate || store.governorate);
      const targetDist = isStorePickup ? store.district : (dropoffDistrict || store.district);

      const deliveryFee = isStorePickup
        ? 0
        : calculateDeliveryFee({
            baseGovernorateFee: baseFee,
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
      financials.discountAmount = discountAmount;

      const activePaymentMethods = getActivePaymentMethods(
        mergePaymentMethods(db.config.paymentMethods, db.config),
        db.config
      );
      const method: WalletProvider = paymentMethod || 'jaib';
      const selectedPm = activePaymentMethods.find((m) => m.code === method);
      if (!payFromWallet && !selectedPm) {
        res.status(400).json({
          error: 'وسيلة الدفع المختارة معطلة مؤقتاً أو غير متاحة، يرجى اختيار وسيلة دفع نشطة.',
        });
        return;
      }

      const customerUser = db.users.find((u) => u.id === actor.id) || actor;
      const customerTrust = getOrCreateCustomerTrustScore(customerUser);
      const codEligibility = evaluateCustomerCodEligibility({
        trustScore: customerTrust,
        orderTotal: financials.totalCustomerPayable,
      });

      if (method === 'cod' && !payFromWallet && !codEligibility.isCodAllowed) {
        res.status(403).json({
          error:
            codEligibility.reason ||
            'تم إيقاف خيار الدفع عند الاستلام مؤقتاً لحسابك — يرجى السداد عبر المحافظ الإلكترونية.',
          isCodBlocked: true,
        });
        return;
      }

      const isCodOrder = method === 'cod' && !payFromWallet;
      const isExternalTransfer = !isCodOrder && !payFromWallet;
      let validatedExternalRef: string | undefined;

      if (isExternalTransfer) {
        if (selectedPm?.requiresReference !== false) {
          const refCheck = validateRealTransferReference(paymentReference);
          if (!refCheck.ok) {
            res.status(400).json({ error: refCheck.error });
            return;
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
            res.status(409).json({
              error:
                'رقم الحوالة / الإشعار المرجعي مستخدم مسبقاً في طلب أو عملية أخرى. يرجى إدخال رقم الإشعار الحقيقي.',
            });
            return;
          }
          validatedExternalRef = refCheck.reference;
        } else {
          validatedExternalRef = paymentReference?.trim() || undefined;
        }
      }

      if (payFromWallet) {
        if (customerUser.walletBalance < financials.totalCustomerPayable) {
          res.status(400).json({
            error: 'رصيد محفظتك داخل المنصة لا يكفي لتغطية قيمة الطلب والتوصيل.',
          });
          return;
        }
        customerUser.walletBalance = Math.round(
          customerUser.walletBalance - financials.totalCustomerPayable
        );
      }

      const newOrderId = `ord-${Date.now()}`;
      const trackingCode = `KNZ-${Math.floor(1000 + Math.random() * 9000)}`;

      // Commit unified stock balance & offer usage atomically with order creation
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
            reason: `طلب متجر عام ${trackingCode}`,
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
        if (item.offerId) {
          const offer = db.businessOffers.find((o) => o.id === item.offerId);
          if (offer) {
            offer.soldQuantity += item.qty;
            offer.status = evaluateOfferEffectiveStatus(offer, product, Date.now());
            offer.updatedAt = now;
          }
        }
      }
      const refCode = payFromWallet
        ? `WLT-${generateChallengeId('WA').slice(3)}`
        : validatedExternalRef;

      const hasValidDropoffGps = isValidGeoCoordinate(dropoffLat, dropoffLng);
      const routeCoords = buildOrderRouteCoordinates({
        pickupGovernorate: store.governorate,
        pickupDistrict: store.district,
        dropoffGovernorate: targetGov,
        dropoffDistrict: targetDist,
        driverProgress: 12,
        dropoffLat: hasValidDropoffGps ? dropoffLat : undefined,
        dropoffLng: hasValidDropoffGps ? dropoffLng : undefined,
      });

      const requiresHighValueOtp =
        isCodOrder && codEligibility.requiresHighValueConfirmation;
      const deliveryPin = generateSecurityPin();
      const pickupPin = generateSecurityPin();

      const validContactPhone =
        customerPhone && isValidYemeniMobile(customerPhone)
          ? normalizeYemeniPhone(customerPhone)
          : customerUser.phone;

      const newOrder: PlatformOrder = {
        id: newOrderId,
        operationId: cleanOpId || undefined,
        trackingCode,
        customerId: customerUser.id,
        customerName:
          (customerName && customerName.trim()) || customerUser.name,
        customerPhone: validContactPhone,
        storeId: store.id,
        storeName: store.name,
        vendorType: store.vendorType,
        fulfillmentMode: isStorePickup ? 'pickup' : 'delivery',
        pickupGovernorate: store.governorate,
        pickupDistrict: store.district,
        dropoffGovernorate: targetGov,
        dropoffDistrict: targetDist,
        dropoffAddress: isStorePickup
          ? `استلام مباشر من مقر المتجر — ${store.name} (${store.district})`
          : String(dropoffAddress || '').trim(),
        coordinates: routeCoords,
        items: verifiedItems,
        paymentMethod: method,
        paymentReference: refCode,
        paidFromWallet: Boolean(payFromWallet),
        status:
          isExternalTransfer || requiresHighValueOtp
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
        highValueConfirmed: isCodOrder && codEligibility.isHighValueOrder ? !requiresHighValueOtp : undefined,
        disputeStatus: 'none',
        escrowVerifiedAt: payFromWallet ? now : undefined,
        scheduledDate: scheduledDate?.trim() || undefined,
        scheduledSlot: scheduledSlot?.trim() || undefined,
        craftInspectionNotes: craftInspectionNotes?.trim() || undefined,
        ...(() => {
          const activeCurrCfg = sanitizeCurrencyConfig(
            db.config.currencyConfig,
            DEFAULT_CURRENCY_CONFIG
          );
          const candidate = normalizeCurrencyCode(currencyCode);
          const resolvedCode: SupportedCurrencyCode =
            activeCurrCfg.enabledCurrencies.includes(candidate)
              ? candidate
              : 'YER';
          const rateAtOrder = getCurrencyRateToBaseYer(
            resolvedCode,
            activeCurrCfg
          );
          const displayTotal = convertFromBaseYer(
            financials.totalCustomerPayable,
            resolvedCode,
            activeCurrCfg
          );
          return {
            currencyCode: resolvedCode,
            exchangeRateAtOrder: rateAtOrder,
            displayTotal,
          };
        })(),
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
          currencyCode: newOrder.currencyCode || 'YER',
          originalAmount:
            newOrder.displayTotal ?? financials.totalCustomerPayable,
          exchangeRateToYer: newOrder.exchangeRateAtOrder ?? 1,
          txType: 'customer_payment',
          status: payFromWallet ? 'verified' : 'pending',
          note: payFromWallet
            ? `خصم وحجز فوري في الضمان المالي لطلب ${trackingCode}`
            : `حوالة ${newOrder.paymentMethod} لطلب ${trackingCode} — بانتظار مطابقة المالية وتثبيت الضمان`,
          createdAt: now,
        });
      }

      db.chatMessages.push({
        id: `msg-${Date.now()}`,
        orderId: newOrder.id,
        senderId: 'system',
        senderName: 'مركز الضمان المالي — كنز اليمن',
        senderRole: 'staff',
        text: isStorePickup
          ? payFromWallet
            ? `تم حجز مبلغ ${financials.totalCustomerPayable} ر.ي بأمان في ضمان المنصة لطلب الاستلام المباشر ${trackingCode}. المتجر يجهّز طلبك الآن وسنبلغك فور جاهزيته للاستلام من مقر المتجر.`
            : isCodOrder
              ? `تم إنشاء طلب الاستلام المباشر ${trackingCode} (بدون توصيل / سداد عند الاستلام من المتجر). المتجر يجهّز طلبك الآن.`
              : `تم تسجيل طلب الاستلام المباشر ${trackingCode} برقم إشعار (${refCode}). سيتم البدء بتجهيزه في المتجر فور مطابقة الحوالة.`
          : payFromWallet
            ? `تم حجز مبلغ ${financials.totalCustomerPayable} ر.ي بأمان في ضمان المنصة لطلب ${trackingCode}. رمز تأكيد الاستلام للعميل فقط: لا تسلمه للسائق إلا بعد فحص طلبك.`
            : isCodOrder
              ? `تم إنشاء الطلب النقدي ${trackingCode} وإشعار الكباتن القريبين. رمز أمان التسليم الخاص بك جاهز في صفحة التتبع.`
              : `تم تسجيل طلب ${trackingCode} برقم إشعار (${refCode}). سيتم طرح الطلب للتجهيز والتوصيل فور مطابقة الحوالة في حساب الضمان.`,
        createdAt: now,
      });

      appendAudit(
        newOrder.customerName,
        actor.role,
        `إنشاء طلب جديد ${trackingCode} بقيمة ${financials.totalCustomerPayable} ر.ي (${newOrder.escrowStage})`,
        store.name,
        'info'
      );
      dispatchPlatformNotification({
        section: 'merchant',
        eventType: 'order_status',
        priority: 'high',
        kind: 'order:created',
        title: isStorePickup
          ? `طلب استلام مباشر من المتجر ${trackingCode}`
          : `طلب جديد ${trackingCode}`,
        body: isStorePickup
          ? `طلب استلام مباشر (بدون توصيل) من ${newOrder.customerName} لمتجر ${store.name} بقيمة ${financials.totalCustomerPayable.toLocaleString()} ر.ي.`
          : `طلب جديد من ${newOrder.customerName} لمتجر ${store.name} بقيمة ${financials.totalCustomerPayable.toLocaleString()} ر.ي.`,
        entityType: 'order',
        entityId: newOrder.id,
        storeId: store.id,
        orderId: newOrder.id,
        actorUserId: actor.id,
        targetUserIds: [store.ownerId],
        targetRoles: ['admin', 'staff'],
      });
      dispatchPlatformNotification({
        section: 'tracking',
        eventType: 'order_status',
        priority: 'normal',
        kind: 'order:created',
        title: `تم تسجيل طلبك ${trackingCode}`,
        body: isStorePickup
          ? `وصل طلب الاستلام المباشر إلى متجر ${store.name} وسيتم تأكيده وتجهيزه قريباً.`
          : `وصل طلبك إلى متجر ${store.name} بقيمة ${financials.totalCustomerPayable.toLocaleString()} ر.ي، وسنوافيك بكل تحديث فوراً.`,
        entityType: 'order',
        entityId: newOrder.id,
        storeId: store.id,
        orderId: newOrder.id,
        targetUserIds: [newOrder.customerId],
        allowSelf: true,
      });
      saveDb();

      res.status(201).json({ order: sanitizeOrderForActor(newOrder, actor) });
    });
  });

  // Finance / Admin: Verify or Reject External Customer Payment into Escrow
  app.post('/api/orders/:id/verify-payment', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      !hasPermission(actor, 'manage_finance_wallets') &&
      !hasPermission(actor, 'admin_dashboard')
    ) {
      res.status(403).json({ error: 'غير مصرح باعتماد حوالات الضمان المالي.' });
      return;
    }

    await withDbLock(() => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }

      const approved = req.body?.approved !== false;
      const now = new Date().toISOString();
      const result = verifyIncomingEscrowPayment({
        order,
        transactions: db.transactions,
        approved,
        verifiedByName: actor.name,
        now,
      });

      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }

      db.chatMessages.push({
        id: `msg-escrow-${Date.now()}`,
        orderId: order.id,
        senderId: 'system',
        senderName: 'مركز الضمان المالي — كنز اليمن',
        senderRole: 'staff',
        text: approved
          ? `تم اعتماد استلام الحوالة (${order.paymentReference || order.trackingCode}) في حساب الضمان! مستحق التاجر والسائق مضمون الآن وجاهز للتسليم.`
          : `تم رفض الحوالة المرجعية للطلب ${order.trackingCode} لعدم المطابقة وإلغاء الطلب.`,
        createdAt: now,
      });

      if (!approved) {
        syncLinkedOrderLifecycle(order, 'cancelled', now);
        restockCancelledOrder(order, actor, 'رفض حوالة الضمان', now);
      }

      appendAudit(
        actor.name,
        actor.role,
        approved
          ? `اعتماد حوالة الضمان لطلب ${order.trackingCode} (${order.financials.totalCustomerPayable} ر.ي)`
          : `رفض حوالة غير مطابقة للطلب ${order.trackingCode}`,
        order.trackingCode,
        approved ? 'info' : 'warning'
      );
      const paymentStore = db.stores.find((s) => s.id === order.storeId);
      dispatchPlatformNotification({
        section: 'tracking',
        eventType: 'order_status',
        kind: 'order:updated',
        title: approved
          ? `تم اعتماد حوالة الطلب ${order.trackingCode}`
          : `تم رفض حوالة الطلب ${order.trackingCode}`,
        body: approved
          ? `تم توثيق المبلغ في حساب الضمان للطلب ${order.trackingCode} (${order.storeName}).`
          : `تعذر مطابقة الحوالة للطلب ${order.trackingCode} وتم إلغاؤه.`,
        entityType: 'order',
        entityId: order.id,
        storeId: order.storeId,
        orderId: order.id,
        actorUserId: actor.id,
        targetUserIds: [
          order.customerId,
          paymentStore?.ownerId || '',
          order.sellerUserId || '',
        ].filter(Boolean),
      });
      saveDb();
      res.json({ order: sanitizeOrderForActor(order, actor) });
    });
  });

  // Update Order Status / Driver Acceptance (Strict Role Binding + Terminal Locks + Zero-Balance Guard)
  app.patch('/api/orders/:id/status', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }

      if (order.status === 'delivered' || order.status === 'cancelled') {
        res.status(400).json({
          error: 'الطلب في حالة نهائية مغلقة ولا يمكن تعديل حالته.',
        });
        return;
      }

      const { status, deliveryPin, pickupPin } = req.body as {
        status: OrderStatus;
        deliveryPin?: string;
        pickupPin?: string;
      };

      const store = db.stores.find((s) => s.id === order.storeId);
      const isPickupOrder = isStorePickupOrder(order);
      const isAdminOrStaff =
        hasPermission(actor, 'manage_catalog') ||
        hasPermission(actor, 'admin_dashboard');
      const isMerchantOwner = Boolean(
        (store && store.ownerId === actor.id) || order.sellerUserId === actor.id
      );
      const isDriverRole = actor.role === 'driver';
      const isAssignedDriver = Boolean(order.driverId && order.driverId === actor.id);
      const isCustomerCancel =
        actor.id === order.customerId &&
        status === 'cancelled' &&
        (order.status === 'pending_review' ||
          order.status === 'awaiting_driver' ||
          (isPickupOrder && order.status === 'merchant_confirmed'));

      if (isDriverRole && !isAdminOrStaff && isPickupOrder) {
        res.status(400).json({
          error: 'هذا الطلب للاستلام المباشر من المتجر ولا يحتاج كابتن توصيل.',
        });
        return;
      }

      let roleAuthorized = isAdminOrStaff;

      if (!roleAuthorized && isMerchantOwner) {
        roleAuthorized =
          status === 'merchant_confirmed' ||
          status === 'awaiting_driver' ||
          (status === 'picked_up' && order.status === 'driver_assigned') ||
          (isPickupOrder &&
            status === 'delivered' &&
            (order.status === 'merchant_confirmed' ||
              order.status === 'awaiting_driver')) ||
          (status === 'cancelled' &&
            (order.status === 'pending_review' ||
              order.status === 'merchant_confirmed' ||
              order.status === 'awaiting_driver'));
      }

      if (!roleAuthorized && isCustomerCancel) {
        roleAuthorized = true;
      }

      if (!roleAuthorized && isDriverRole) {
        if (status === 'driver_assigned') {
          if (order.driverId && order.driverId !== actor.id) {
            res.status(409).json({
              error: 'تم قبول هذا الطلب مسبقاً من كابتن آخر.',
            });
            return;
          }
          roleAuthorized =
            !order.driverId &&
            (order.status === 'awaiting_driver' ||
              order.status === 'merchant_confirmed');
        } else if (
          status === 'picked_up' ||
          status === 'in_transit' ||
          status === 'delivered'
        ) {
          roleAuthorized = isAssignedDriver;
        }
      }

      if (!roleAuthorized) {
        res.status(403).json({
          error: 'غير مصرح لحسابك بتحديث حالة هذا الطلب أو تعديل طلب لم تستلمه.',
        });
        return;
      }

      if (
        !canTransitionOrderStatus(
          order.status,
          status,
          isPickupOrder ? 'pickup' : 'delivery'
        )
      ) {
        res.status(400).json({
          error: `لا يمكن تغيير حالة الطلب من ${order.status} إلى ${status}.`,
        });
        return;
      }

      if (
        status !== 'cancelled' &&
        order.disputeStatus === 'open' &&
        !isAdminOrStaff
      ) {
        res.status(400).json({
          error: 'الطلب مجمد لوجود نزاع مفتوح — يرجى انتظار قرار الإدارة.',
        });
        return;
      }

      if (
        status !== 'cancelled' &&
        (order.paymentVerificationStatus === 'pending_transfer_check' ||
          order.paymentVerificationStatus === 'rejected' ||
          (order.paymentMethod !== 'cod' &&
            !order.paidFromWallet &&
            !validateRealTransferReference(order.paymentReference).ok))
      ) {
        res.status(400).json({
          error:
            'لا يمكن تجهيز الطلب أو تسليمه قبل اعتماد حوالة العميل الحقيقية من قسم المالية لضمان حق التاجر والسائق.',
        });
        return;
      }

      if (
        status !== 'cancelled' &&
        order.paymentMethod === 'cod' &&
        !order.paidFromWallet &&
        order.highValueConfirmed === false
      ) {
        res.status(400).json({
          error:
            'الطلب النقدي مرتفع القيمة بانتظار تأكيد واعتماد الإدارة أو التحقق قبل بدء التجهيز والتوصيل.',
        });
        return;
      }

      if (
        status === 'picked_up' &&
        pickupPin &&
        pickupPin.trim() &&
        order.pickupPin &&
        pickupPin.trim() !== order.pickupPin
      ) {
        res.status(400).json({
          error: 'رمز تسليم المتجر (Pickup PIN) غير صحيح.',
        });
        return;
      }

      const now = new Date().toISOString();

      if (status === 'driver_assigned') {
        const driverObj = isAdminOrStaff
          ? db.users.find((u) => u.id === req.body?.driverId) || actor
          : actor;
        if (driverObj.role === 'driver') {
          const balanceCheck = validateDriverBalanceForOrder(driverObj);
          if (!balanceCheck.allowed) {
            appendAudit(
              driverObj.name,
              driverObj.role,
              `رفض استلام الطلب ${order.trackingCode} بسبب رصيد صفر في الموقع`,
              order.trackingCode,
              'warning'
            );
            saveDb();
            res.status(400).json({ error: balanceCheck.error });
            return;
          }
          if (order.paymentMethod === 'cod' && !order.paidFromWallet) {
            const drvWallet = getOrCreateDriverWallet(driverObj);
            const creditCheck = validateDriverCodCreditLimit({
              wallet: drvWallet,
              orderTotalAmount: order.financials.totalCustomerPayable,
            });
            if (!creditCheck.allowed) {
              appendAudit(
                driverObj.name,
                driverObj.role,
                `تجاوز سقف العهدة النقدية للطلب ${order.trackingCode}`,
                order.trackingCode,
                'warning'
              );
              saveDb();
              res.status(400).json({
                error: creditCheck.error,
                remainingCredit: creditCheck.remainingCredit,
              });
              return;
            }
          }
        }
        // Always bind driver fields strictly from server DB record (never client body!)
        order.driverId = driverObj.id;
        order.driverName = driverObj.name;
        order.driverPhone = driverObj.phone;
        order.coordinates.driverProgress = 35;
      }

      if (status === 'picked_up' && actor.role === 'driver') {
        const balanceCheck = validateDriverBalanceForOrder(actor);
        if (!balanceCheck.allowed) {
          res.status(400).json({ error: balanceCheck.error });
          return;
        }
        if (order.paymentMethod === 'cod' && !order.paidFromWallet) {
          const creditCheck = validateDriverCodCreditLimit({
            wallet: getOrCreateDriverWallet(actor),
            orderTotalAmount: order.financials.totalCustomerPayable,
          });
          if (!creditCheck.allowed) {
            res.status(400).json({ error: creditCheck.error });
            return;
          }
        }
        if (pickupPin && pickupPin.trim() === order.pickupPin) {
          order.custodyTransferredAt = now;
        }
      }

      if (status === 'delivered') {
        const isCodOrder =
          order.paymentMethod === 'cod' &&
          !order.paidFromWallet &&
          !order.doorstepPaymentMethod;
        if (
          actor.role === 'driver' &&
          isCodOrder &&
          order.deliveryPin &&
          (!deliveryPin || deliveryPin.trim() !== order.deliveryPin)
        ) {
          res.status(400).json({
            error:
              'لا يمكن تسليم الطلب النقدي وتحصيل المبلغ قبل إدخال رمز تسليم العميل (Delivery OTP) الصحيح المكون من 4 أرقام.',
          });
          return;
        }

        const assignedDriverUser = order.driverId
          ? db.users.find((u) => u.id === order.driverId)
          : undefined;
        const drvWallet = assignedDriverUser
          ? getOrCreateDriverWallet(assignedDriverUser)
          : undefined;

        const deliveryResult = confirmDeliveryWithEscrowRelease({
          order,
          users: db.users,
          stores: db.stores,
          driverWallet: drvWallet,
          deliveryPinInput: deliveryPin,
          actorRole: actor.role,
          now,
        });

        if (!deliveryResult.ok) {
          res.status(400).json({ error: deliveryResult.error });
          return;
        }

        const custUser = db.users.find((u) => u.id === order.customerId);
        if (custUser) {
          const trust = getOrCreateCustomerTrustScore(custUser);
          trust.completedOrdersCount += 1;
          trust.trustScore = Math.min(100, trust.trustScore + 2);
          trust.updatedAt = now;
        }

        if (deliveryResult.transactions.length > 0) {
          db.transactions.unshift(...deliveryResult.transactions);
          appendAudit(
            actor.name,
            actor.role,
            `تسليم طلب ${order.trackingCode} وتأكيد رمز الاستلام وتحرير الضمان للأطراف الأربعة`,
            order.trackingCode,
            'info'
          );
        } else if (deliveryResult.awaitingCustomerConfirm) {
          db.chatMessages.push({
            id: `msg-deliv-${Date.now()}`,
            orderId: order.id,
            senderId: 'system',
            senderName: 'مركز الضمان المالي — كنز اليمن',
            senderRole: 'staff',
            text: isPickupOrder
              ? `سجل المتجر تسليم طلب الاستلام المباشر ${order.trackingCode} للعميل. بانتظار ضغط العميل على "تأكيد الاستلام" لتحرير المبلغ للتاجر.`
              : `سجل الكابتن وصول الطلب ${order.trackingCode}. بانتظار ضغط العميل على "تأكيد الاستلام" لتحرير المبلغ للتاجر والسائق.`,
            createdAt: now,
          });
          appendAudit(
            actor.name,
            actor.role,
            `تسجيل وصول الطلب ${order.trackingCode} — الضمان محجوز لحين تأكيد العميل`,
            order.trackingCode,
            'info'
          );
        }

        if ((order.status as OrderStatus) === 'delivered') {
          syncLinkedOrderLifecycle(order, 'delivered', now);
        }

        saveDb();
        res.json({
          order: sanitizeOrderForActor(order, actor),
          released: deliveryResult.released,
          awaitingCustomerConfirm: deliveryResult.awaitingCustomerConfirm,
        });
        return;
      }

      order.status = status;
      order.updatedAt = now;

      let autoDispatchedTransport: DirectTransportRequest | undefined;
      let autoMatchedDriverName: string | undefined;

      if (status === 'merchant_confirmed' || status === 'awaiting_driver') {
        order.coordinates.driverProgress = status === 'awaiting_driver' && isPickupOrder ? 65 : 20;

        if (status === 'awaiting_driver' && isPickupOrder) {
          db.chatMessages.push({
            id: `msg-pickup-ready-${Date.now()}`,
            orderId: order.id,
            senderId: 'system',
            senderName: 'مركز تجهيز المتجر — كنز اليمن',
            senderRole: 'staff',
            text: `🛍️ طلبك ${order.trackingCode} أصبح جاهزاً للاستلام المباشر من مقر متجر ${order.storeName} (${order.pickupGovernorate} - ${order.pickupDistrict}). لا يحتاج سائق توصيل.`,
            createdAt: now,
          });

          dispatchPlatformNotification({
            section: 'tracking',
            eventType: 'order_status',
            kind: 'order:updated',
            title: `طلبك جاهز للاستلام من المتجر (${order.trackingCode})`,
            body: `جهّز متجر ${order.storeName} طلبك للاستلام المباشر من مقر المتجر (${order.pickupGovernorate} - ${order.pickupDistrict}).`,
            entityType: 'order',
            entityId: order.id,
            storeId: order.storeId,
            orderId: order.id,
            actorUserId: actor.id,
            targetUserIds: [order.customerId],
          });
        } else if (
          status === 'awaiting_driver' &&
          !isPickupOrder &&
          !order.linkedTransportId &&
          !order.driverId
        ) {
          const onlineDrivers = db.users.filter(
            (u) =>
              u.role === 'driver' &&
              u.accountStatus === 'active' &&
              Boolean(u.isOnline)
          );
          const nearestDriver =
            onlineDrivers.find(
              (d) =>
                d.governorate === order.pickupGovernorate &&
                d.district === order.pickupDistrict
            ) ||
            onlineDrivers.find(
              (d) => d.governorate === order.pickupGovernorate
            ) ||
            onlineDrivers[0];

          const trId = `tr-auto-${Date.now()}-${Math.floor(Math.random() * 900)}`;
          const trCode = `TR-${Math.floor(1000 + Math.random() * 9000)}`;
          const sameGov = order.pickupGovernorate === order.dropoffGovernorate;
          const sameDist = sameGov && order.pickupDistrict === order.dropoffDistrict;
          const scope = sameDist
            ? 'same_district'
            : sameGov
              ? 'inter_district'
              : 'inter_governorate';

          autoMatchedDriverName = nearestDriver?.name;
          autoDispatchedTransport = {
            id: trId,
            trackingCode: trCode,
            customerId: order.customerId,
            customerName: order.customerName,
            customerPhone: order.customerPhone,
            recipientName: order.customerName,
            recipientPhone: order.customerPhone,
            scope,
            vehicleType: 'motorcycle',
            pricingMode: 'instant',
            cargoTitle: `توصيل طلب متجر (${order.storeName}) — ${order.trackingCode}`,
            cargoDescription: `${order.items.length} أصناف جاهزة للاستلام من ${order.storeName} (${order.pickupGovernorate} - ${order.pickupDistrict}) إلى ${order.dropoffAddress}`,
            pickupGovernorate: order.pickupGovernorate,
            pickupDistrict: order.pickupDistrict,
            pickupAddress: `${order.storeName} — ${order.pickupDistrict}`,
            pickupLat: order.coordinates.pickupLat,
            pickupLng: order.coordinates.pickupLng,
            dropoffGovernorate: order.dropoffGovernorate,
            dropoffDistrict: order.dropoffDistrict,
            dropoffAddress: order.dropoffAddress,
            dropoffLat: order.coordinates.dropoffLat,
            dropoffLng: order.coordinates.dropoffLng,
            estimatedTariff: order.financials.deliveryFee,
            customerBudget: order.financials.deliveryFee,
            paymentMethod: order.paymentMethod,
            paymentReference: order.paymentReference,
            paidFromWallet: order.paidFromWallet,
            status: 'open',
            linkedOrderId: order.id,
            notes: nearestDriver
              ? `إسناد تلقائي لأقرب كابتن متاح: ${nearestDriver.name} (${nearestDriver.governorate} - ${nearestDriver.district})`
              : `طرح فوري في شبكة النقل المباشر لأقرب كابتن متاح في ${order.pickupGovernorate}`,
            createdAt: now,
            updatedAt: now,
          };

          db.directTransportRequests.unshift(autoDispatchedTransport);
          order.linkedTransportId = trId;

          db.chatMessages.push({
            id: `msg-auto-disp-${Date.now()}`,
            orderId: order.id,
            senderId: 'system',
            senderName: 'مركز النقل المباشر — كنز اليمن',
            senderRole: 'staff',
            text: nearestDriver
              ? `🚚 اكتمل تجهيز الطلب ${order.trackingCode} وتم إشعار وإسناد رحلة النقل (${trCode}) تلقائياً لأقرب كابتن متاح: ${nearestDriver.name}.`
              : `🚚 اكتمل تجهيز الطلب ${order.trackingCode} وتم نشر رحلة النقل المباشر (${trCode}) تلقائياً لجميع الكباتن المتصلين في ${order.pickupGovernorate}.`,
            createdAt: now,
          });

          appendAudit(
            actor.name,
            actor.role,
            `ربط وإسناد تلقائي لطلب ${order.trackingCode} إلى النقل المباشر (${trCode})${nearestDriver ? ` — أقرب كابتن: ${nearestDriver.name}` : ''}`,
            order.trackingCode,
            'info'
          );

          dispatchPlatformNotification({
            section: 'driver',
            eventType: 'transport_activity',
            priority: 'high',
            kind: 'transport:dispatched',
            title: `طلب توصيل جاهز للاستلام (${order.trackingCode})`,
            body: nearestDriver
              ? `متجر ${order.storeName} جهّز الطلب ${order.trackingCode} — تم إشعار الكابتن ${nearestDriver.name}.`
              : `متجر ${order.storeName} جهّز الطلب ${order.trackingCode} في ${order.pickupGovernorate} - ${order.pickupDistrict}.`,
            entityType: 'transport',
            entityId: trId,
            storeId: order.storeId,
            orderId: order.id,
            transportId: trId,
            actorUserId: actor.id,
            targetRoles: ['driver', 'admin'],
            targetUserIds: nearestDriver
              ? [nearestDriver.id, order.customerId]
              : [order.customerId],
          });
        }
      } else if (status === 'picked_up') {
        order.coordinates.driverProgress = 58;
      } else if (status === 'in_transit') {
        order.coordinates.driverProgress = 82;
        if (!order.deliveryPin) {
          order.deliveryPin = generateSecurityPin();
        }
        void dispatchOrderOtpNotification({
          phone: order.customerPhone,
          recipientName: order.customerName,
          trackingCode: order.trackingCode,
          otpType: 'delivery_otp',
          pinCode: order.deliveryPin,
          fetchImpl: options.otpFetchImpl,
        });
      } else if (status === 'cancelled') {
        order.coordinates.driverProgress = 0;
        const refund = refundCancelledOrder({
          order,
          users: db.users,
          actorName: actor.name,
          now,
        });
        if (refund.refunded && refund.transaction) {
          db.transactions.unshift(refund.transaction);
          appendAudit(
            actor.name,
            actor.role,
            `إلغاء طلب ${order.trackingCode} واسترجاع ${refund.transaction.amount} ر.ي لمحفظة العميل`,
            order.trackingCode,
            'warning'
          );
        } else {
          order.settlementStatus = 'refunded';
          order.escrowStage = 'refunded';
          appendAudit(
            actor.name,
            actor.role,
            `إلغاء الطلب ${order.trackingCode}`,
            order.trackingCode,
            'warning'
          );
        }
        restockCancelledOrder(order, actor, 'إلغاء الطلب', now);
      }

      syncLinkedOrderLifecycle(order, status, now);

      const statusLabelMap: Record<string, string> = isPickupOrder
        ? {
            merchant_confirmed: 'أكد التاجر الطلب وبدأ التجهيز للاستلام من المتجر',
            awaiting_driver: 'الطلب جاهز للاستلام المباشر من المتجر',
            delivered: 'تم تسليم الطلب للعميل في المتجر بنجاح',
            cancelled: 'تم إلغاء الطلب',
          }
        : {
            merchant_confirmed: 'أكد التاجر استلام الطلب',
            awaiting_driver: 'الطلب جاهز وبانتظار الكابتن',
            picked_up: 'استلم الكابتن الطلب',
            in_transit: 'الطلب في الطريق إليك',
            delivered: 'تم تسليم الطلب بنجاح',
            cancelled: 'تم إلغاء الطلب',
          };
      if (status !== 'awaiting_driver' || (!isPickupOrder && !autoDispatchedTransport)) {
        dispatchPlatformNotification({
          section: 'tracking',
          eventType: 'order_status',
          kind: 'order:updated',
          title: `تحديث الطلب ${order.trackingCode}`,
          body: `${statusLabelMap[status] || status} · ${order.storeName}`,
          entityType: 'order',
          entityId: order.id,
          storeId: order.storeId,
          orderId: order.id,
          actorUserId: actor.id,
          targetUserIds: [
            order.customerId,
            store?.ownerId || '',
            order.sellerUserId || '',
            order.driverId || '',
          ].filter(Boolean),
        });
      }

      saveDb();
      res.json({
        order: sanitizeOrderForActor(order, actor),
        autoDispatchedTransport,
        nearestDriverName: autoMatchedDriverName,
      });
    });
  });

  // Live Driver GPS Order Location Broadcast (Assigned Driver or Admin ONLY)
  app.patch('/api/orders/:id/location', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }

      const isAdminOrStaff =
        hasPermission(actor, 'manage_catalog') ||
        hasPermission(actor, 'admin_dashboard');
      const isAssignedDriver = Boolean(
        order.driverId && order.driverId === actor.id
      );

      if (!isAssignedDriver && !isAdminOrStaff) {
        res.status(403).json({
          error: 'غير مصرح بتحديث موقع هذا الطلب لغير الكابتن المعيّن عليه.',
        });
        return;
      }

      if (order.status === 'delivered' || order.status === 'cancelled') {
        res.status(400).json({ error: 'لا يمكن تحديث موقع طلب منتهٍ أو ملغي.' });
        return;
      }

      const { lat, lng, heading, accuracy, source } = req.body as {
        lat?: number;
        lng?: number;
        heading?: number;
        accuracy?: number;
        source?: 'gps' | 'manual';
      };

      if (!isValidGeoCoordinate(lat, lng)) {
        res.status(400).json({ error: 'إحداثيات الموقع الجغرافي غير صالحة.' });
        return;
      }

      const cleanLat = Number(Number(lat).toFixed(6));
      const cleanLng = Number(Number(lng).toFixed(6));
      const now = new Date().toISOString();

      const liveMetrics = computeLiveDriverProgressAndRemainingKm({
        pickupLat: order.coordinates.pickupLat,
        pickupLng: order.coordinates.pickupLng,
        dropoffLat: order.coordinates.dropoffLat,
        dropoffLng: order.coordinates.dropoffLng,
        driverLat: cleanLat,
        driverLng: cleanLng,
        fallbackProgress: order.coordinates.driverProgress,
      });

      order.coordinates = {
        ...order.coordinates,
        driverLat: cleanLat,
        driverLng: cleanLng,
        driverHeading:
          typeof heading === 'number' && Number.isFinite(heading)
            ? Math.round(heading)
            : order.coordinates.driverHeading,
        driverAccuracyMeters:
          typeof accuracy === 'number' && Number.isFinite(accuracy)
            ? Math.round(accuracy)
            : order.coordinates.driverAccuracyMeters,
        locationUpdatedAt: now,
        locationSource: source === 'manual' ? 'manual' : 'gps',
        driverProgress: liveMetrics.progressPercent,
      };
      order.updatedAt = now;

      saveDb();
      res.json({ order: sanitizeOrderForActor(order, actor), liveMetrics });
    });
  });

  // Customer Confirm Receipt & Rate Order
  app.post('/api/orders/:id/confirm-receipt', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }
      const isAdminOrStaff =
        hasPermission(actor, 'manage_catalog') ||
        hasPermission(actor, 'manage_finance_wallets');
      if (actor.id !== order.customerId && !isAdminOrStaff) {
        res.status(403).json({ error: 'غير مصرح بتأكيد استلام هذا الطلب.' });
        return;
      }
      if (order.status === 'cancelled') {
        res.status(400).json({ error: 'لا يمكن تأكيد استلام طلب ملغي.' });
        return;
      }
      const allowPickupConfirm =
        isStorePickupOrder(order) &&
        (order.status === 'merchant_confirmed' || order.status === 'awaiting_driver');
      if (
        !isAdminOrStaff &&
        !allowPickupConfirm &&
        order.status !== 'picked_up' &&
        order.status !== 'in_transit' &&
        order.status !== 'delivered'
      ) {
        res.status(400).json({
          error: 'لا يمكن تأكيد الاستلام قبل تسليم المتجر للطلب وانطلاق السائق.',
        });
        return;
      }

      const { rating } = req.body as { rating?: number };
      const cleanRating = Math.min(5, Math.max(1, Number(rating || 5)));
      const now = new Date().toISOString();

      const releaseResult = confirmDeliveryWithEscrowRelease({
        order,
        users: db.users,
        stores: db.stores,
        customerConfirmed: true,
        actorRole: actor.role,
        now,
      });

      if (!releaseResult.ok) {
        res.status(400).json({ error: releaseResult.error });
        return;
      }

      order.customerConfirmedReceipt = true;
      order.customerRating = cleanRating;
      order.updatedAt = now;

      if (releaseResult.transactions.length > 0) {
        db.transactions.unshift(...releaseResult.transactions);
      }

      const store = db.stores.find((s) => s.id === order.storeId);
      if (store) {
        store.rating = Number(((store.rating + cleanRating) / 2).toFixed(1));
      }
      const driver = db.users.find((u) => u.id === order.driverId);
      if (driver) {
        driver.rating = Number(((driver.rating + cleanRating) / 2).toFixed(1));
      }

      if (order.status === 'delivered') {
        syncLinkedOrderLifecycle(order, 'delivered', now);
      }

      appendAudit(
        actor.name,
        actor.role,
        `تأكيد استلام الطلب ${order.trackingCode} وتقييم ${cleanRating}/5 وتحرير الضمان المالي`,
        order.storeName,
        'info'
      );
      dispatchPlatformNotification({
        section: 'tracking',
        eventType: 'order_status',
        kind: 'order:updated',
        title: `تأكيد استلام الطلب ${order.trackingCode}`,
        body: `أكد العميل استلام الطلب بتقييم ${cleanRating}/5 وتم تحرير المستحقات من الضمان.`,
        entityType: 'order',
        entityId: order.id,
        storeId: order.storeId,
        orderId: order.id,
        actorUserId: actor.id,
        targetUserIds: [
          store?.ownerId || '',
          order.sellerUserId || '',
          order.driverId || '',
        ].filter(Boolean),
      });
      saveDb();
      res.json({ order: sanitizeOrderForActor(order, actor) });
    });
  });

  // Open Dispute & Freeze Escrow
  app.post('/api/orders/:id/dispute', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }
      const store = db.stores.find((s) => s.id === order.storeId);
      const isRelatedParty =
        actor.id === order.customerId ||
        actor.id === order.driverId ||
        actor.id === order.sellerUserId ||
        actor.id === store?.ownerId ||
        hasPermission(actor, 'manage_finance_wallets') ||
        hasPermission(actor, 'admin_dashboard');

      if (!isRelatedParty) {
        res.status(403).json({ error: 'غير مصرح بفتح نزاع على هذا الطلب.' });
        return;
      }

      const reason = String(req.body?.reason || '').trim();
      if (reason.length < 4) {
        res.status(400).json({
          error: 'يرجى كتابة سبب واضح لفتح النزاع (4 أحرف على الأقل).',
        });
        return;
      }

      const now = new Date().toISOString();
      const resDispute = openOrderDispute({
        order,
        reason,
        openedByName: actor.name,
        now,
      });
      if (!resDispute.ok) {
        res.status(400).json({ error: resDispute.error });
        return;
      }

      db.chatMessages.push({
        id: `msg-disp-${Date.now()}`,
        orderId: order.id,
        senderId: 'system',
        senderName: 'لجنة التحكيم والضمان — كنز اليمن',
        senderRole: 'staff',
        text: `تم تجميد الضمان المالي للطلب ${order.trackingCode} بسبب فتح نزاع من (${actor.name}): "${reason}". ستراجع الإدارة الحالة وتفصل بين الأطراف بعدالة.`,
        createdAt: now,
      });

      appendAudit(
        actor.name,
        actor.role,
        `فتح نزاع وتجميد الضمان المالي للطلب ${order.trackingCode}: ${reason}`,
        order.trackingCode,
        'warning'
      );
      dispatchPlatformNotification({
        section: 'tracking',
        eventType: 'system_alert',
        kind: 'dispute:updated',
        title: `فتح نزاع على الطلب ${order.trackingCode}`,
        body: `تم تجميد الضمان المالي للطلب ${order.trackingCode}: ${reason}`,
        entityType: 'order',
        entityId: order.id,
        storeId: order.storeId,
        orderId: order.id,
        actorUserId: actor.id,
        targetUserIds: [
          order.customerId,
          store?.ownerId || '',
          order.sellerUserId || '',
          order.driverId || '',
        ].filter(Boolean),
        targetRoles: ['admin', 'staff'],
      });
      saveDb();
      res.json({ order: sanitizeOrderForActor(order, actor) });
    });
  });

  // Admin / Finance Arbitration: Resolve Open Dispute
  app.post('/api/orders/:id/resolve-dispute', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      !hasPermission(actor, 'manage_finance_wallets') &&
      !hasPermission(actor, 'admin_dashboard')
    ) {
      res.status(403).json({ error: 'غير مصرح بالفصل في النزاعات المالية.' });
      return;
    }

    await withDbLock(() => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }

      const resolution =
        req.body?.resolution === 'refund_customer'
          ? 'refund_customer'
          : 'release_to_parties';
      const note = req.body?.note ? String(req.body.note) : undefined;
      const now = new Date().toISOString();

      const resolved = resolveOrderDispute({
        order,
        users: db.users,
        stores: db.stores,
        resolution,
        actorName: actor.name,
        note,
        now,
      });

      if (!resolved.ok) {
        res.status(400).json({ error: resolved.error });
        return;
      }

      if (resolved.transactions.length > 0) {
        db.transactions.unshift(...resolved.transactions);
      }

      db.chatMessages.push({
        id: `msg-res-${Date.now()}`,
        orderId: order.id,
        senderId: 'system',
        senderName: 'لجنة التحكيم والضمان — كنز اليمن',
        senderRole: 'staff',
        text:
          resolution === 'refund_customer'
            ? `قرار التحكيم للطلب ${order.trackingCode}: تم اعتماد إرجاع كامل المبلغ لمحفظة العميل.`
            : `قرار التحكيم للطلب ${order.trackingCode}: تم اعتماد تحرير المستحقات للتاجر والسائق والموقع.`,
        createdAt: now,
      });

      appendAudit(
        actor.name,
        actor.role,
        resolution === 'refund_customer'
          ? `حل نزاع الطلب ${order.trackingCode}: إرجاع المبلغ للعميل`
          : `حل نزاع الطلب ${order.trackingCode}: تحرير الضمان للتاجر والسائق`,
        order.trackingCode,
        'warning'
      );
      const disputedStore = db.stores.find((s) => s.id === order.storeId);
      dispatchPlatformNotification({
        section: 'tracking',
        eventType: 'system_alert',
        kind: 'dispute:updated',
        title: `قرار التحكيم للطلب ${order.trackingCode}`,
        body:
          resolution === 'refund_customer'
            ? `تم اعتماد إرجاع المبلغ لمحفظة العميل للطلب ${order.trackingCode}.`
            : `تم اعتماد تحرير المستحقات للأطراف للطلب ${order.trackingCode}.`,
        entityType: 'order',
        entityId: order.id,
        storeId: order.storeId,
        orderId: order.id,
        actorUserId: actor.id,
        targetUserIds: [
          order.customerId,
          disputedStore?.ownerId || '',
          order.sellerUserId || '',
          order.driverId || '',
        ].filter(Boolean),
      });
      saveDb();
      res.json({
        order: sanitizeOrderForActor(order, actor),
        transactions: resolved.transactions,
      });
    });
  });

  // Driver or Admin Settlement Transfer
  app.post('/api/orders/:id/settle-transfer', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }
      if (
        actor.id !== order.driverId &&
        !hasPermission(actor, 'manage_finance_wallets') &&
        !hasPermission(actor, 'admin_dashboard')
      ) {
        res.status(403).json({ error: 'غير مصرح بتسوية هذا الطلب مالياً.' });
        return;
      }

      const { walletProvider, referenceCode, operationId } = req.body as {
        walletProvider?: WalletProvider;
        referenceCode?: string;
        operationId?: string;
      };

      const rawIdemKey = req.header('X-Idempotency-Key') || operationId;
      const idemScope = `${actor.id}:settle-transfer:${order.id}`;
      const idemCheck = idempotencyRegistry.check(idemScope, rawIdemKey, {
        orderId: order.id,
        walletProvider: walletProvider || 'jaib',
        referenceCode: (referenceCode || '').trim(),
      });
      if (idemCheck?.state === 'replay') {
        res.status(idemCheck.record.statusCode).json(idemCheck.record.responseBody);
        return;
      }
      if (idemCheck?.state === 'conflict') {
        res.status(409).json({ error: idemCheck.error });
        return;
      }

      const provider = walletProvider || 'jaib';
      const isCodOrder = order.paymentMethod === 'cod' && !order.paidFromWallet;
      const rawRef = (referenceCode || '').trim();
      let ref = `SITE-WALLET-${order.trackingCode}`;

      if (rawRef) {
        const refCheck = validateRealTransferReference(rawRef);
        if (!refCheck.ok) {
          res.status(400).json({ error: refCheck.error });
          return;
        }
        if (
          findDuplicateTransferReference({
            reference: refCheck.reference,
            orders: db.orders,
            transactions: db.transactions,
            transportRequests: db.directTransportRequests,
            realEstateAds: db.realEstateAds,
            excludeOrderId: order.id,
          })
        ) {
          res.status(409).json({
            error: 'رقم مرجع التسوية المدخل مسجل مسبقاً لعملية أخرى.',
          });
          return;
        }
        ref = refCheck.reference;
      } else if (!isCodOrder && order.settlementStatus === 'pending') {
        res.status(400).json({
          error: 'يرجى إدخال رقم مرجع التحويل الحقيقي لإتمام تسوية هذا الطلب.',
        });
        return;
      }

      const now = new Date().toISOString();

      const result = settleOrderTransfer({
        order,
        users: db.users,
        stores: db.stores,
        walletProvider: provider,
        referenceCode: ref,
        actorName: actor.name,
        now,
      });

      if (result.error) {
        res.status(400).json({ error: result.error });
        return;
      }
      if (result.alreadySettled) {
        res.status(400).json({
          error: 'تمت تسوية هذا الطلب ومطابقته مالياً مسبقاً.',
        });
        return;
      }

      if (result.transactions.length > 0) {
        db.transactions.unshift(...result.transactions);
      }

      if (order.settlementStatus === 'driver_remitted') {
        const remittedTotal =
          Math.round(order.financials.merchantNetPayout) +
          Math.round(order.financials.totalPlatformRevenue);
        db.chatMessages.push({
          id: `msg-remit-${Date.now()}`,
          orderId: order.id,
          senderId: 'system',
          senderName: 'مركز التسوية المالية — كنز اليمن',
          senderRole: 'staff',
          text: `تم خصم مبلغ ${remittedTotal} ر.ي من رصيد السائق للطلب ${order.trackingCode}، وهو ظاهر الآن لدى الإدارة لتسوية الدفع للجميع.`,
          createdAt: now,
        });
      }

      appendAudit(
        actor.name,
        actor.role,
        order.settlementStatus === 'driver_remitted'
          ? `خصم ${order.financials.merchantNetPayout + order.financials.totalPlatformRevenue} ر.ي من رصيد السائق لطلب ${order.trackingCode} وإظهاره لتسوية الدفع للجميع`
          : `تحويل وتصفية مالية لطلب ${order.trackingCode} (عمولة التطبيق ${order.financials.totalPlatformRevenue} ر.ي + صافي التاجر ${order.financials.merchantNetPayout} ر.ي)`,
        ref,
        'info'
      );
      saveDb();

      const responsePayload = {
        order: sanitizeOrderForActor(order, actor),
        transactions: result.transactions,
      };
      if (idemCheck?.state === 'fresh') {
        idempotencyRegistry.record(
          idemScope,
          idemCheck.key,
          idemCheck.payloadHash,
          200,
          responsePayload
        );
      }
      res.json(responsePayload);
    });
  });

  // Admin / Finance: Settle & Distribute Driver-Remitted Payment to All Parties
  app.post('/api/orders/:id/distribute-settlement', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      !hasPermission(actor, 'manage_finance_wallets') &&
      !hasPermission(actor, 'admin_dashboard')
    ) {
      res.status(403).json({ error: 'غير مصرح بتسوية وتوزيع المبالغ للجميع.' });
      return;
    }

    await withDbLock(() => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }

      const rawDistKey =
        req.header('X-Idempotency-Key') || (req.body as { operationId?: string })?.operationId;
      const distScope = `${actor.id}:distribute-settlement:${order.id}`;
      const distCheck = idempotencyRegistry.check(distScope, rawDistKey, {
        orderId: order.id,
      });
      if (distCheck?.state === 'replay') {
        res.status(distCheck.record.statusCode).json(distCheck.record.responseBody);
        return;
      }
      if (distCheck?.state === 'conflict') {
        res.status(409).json({ error: distCheck.error });
        return;
      }

      const now = new Date().toISOString();
      const dist = distributeDriverRemittedSettlement({
        order,
        users: db.users,
        stores: db.stores,
        transactions: db.transactions,
        actorName: actor.name,
        now,
      });

      if (!dist.ok) {
        res.status(400).json({ error: dist.error });
        return;
      }

      if (dist.transactions.length > 0) {
        db.transactions.unshift(...dist.transactions);
      }

      db.chatMessages.push({
        id: `msg-dist-${Date.now()}`,
        orderId: order.id,
        senderId: 'system',
        senderName: 'مركز التسوية المالية — كنز اليمن',
        senderRole: 'staff',
        text: `تمت تسوية الدفع للجميع للطلب ${order.trackingCode}: تم تحويل ${order.financials.merchantNetPayout} ر.ي للتاجر و ${order.financials.totalPlatformRevenue} ر.ي عمولة للموقع.`,
        createdAt: now,
      });

      appendAudit(
        actor.name,
        actor.role,
        `تسوية الدفع للجميع لطلب ${order.trackingCode} (تاجر ${order.financials.merchantNetPayout} ر.ي + عمولة الموقع ${order.financials.totalPlatformRevenue} ر.ي)`,
        order.trackingCode,
        'info'
      );
      saveDb();
      const distResponse = {
        order: sanitizeOrderForActor(order, actor),
        transactions: dist.transactions,
      };
      if (distCheck?.state === 'fresh') {
        idempotencyRegistry.record(
          distScope,
          distCheck.key,
          distCheck.payloadHash,
          200,
          distResponse
        );
      }
      res.json(distResponse);
    });
  });

  // Module 2: Driver Dual OTP Custody Transfer (Merchant -> Driver with GPS + Timestamp)
  app.post('/api/orders/:id/confirm-pickup', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(async () => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }
      const isAuthorized =
        actor.id === order.driverId ||
        hasPermission(actor, 'admin_dashboard') ||
        hasPermission(actor, 'manage_catalog');
      if (!isAuthorized) {
        res.status(403).json({ error: 'فقط الكابتن المعين لهذا الطلب مخوّل بتأكيد الاستلام من المتجر.' });
        return;
      }
      if (isStorePickupOrder(order)) {
        res.status(400).json({
          error: 'هذا الطلب للاستلام المباشر من المتجر ولا يتم تسليمه لسائق توصيل.',
        });
        return;
      }

      const { pickupPin, lat, lng } = (req.body || {}) as {
        pickupPin?: string;
        lat?: number;
        lng?: number;
      };

      if (actor.role === 'driver' && order.paymentMethod === 'cod' && !order.paidFromWallet) {
        const creditCheck = validateDriverCodCreditLimit({
          wallet: getOrCreateDriverWallet(actor),
          orderTotalAmount: order.financials.totalCustomerPayable,
        });
        if (!creditCheck.allowed) {
          res.status(400).json({ error: creditCheck.error });
          return;
        }
      }

      const now = new Date().toISOString();
      const pickupRes = confirmPickupWithCustodyTransfer({
        order,
        pickupPinInput: pickupPin || '',
        driverId: order.driverId || actor.id,
        driverName: actor.name,
        driverLat: typeof lat === 'number' && Number.isFinite(lat) ? lat : undefined,
        driverLng: typeof lng === 'number' && Number.isFinite(lng) ? lng : undefined,
        now,
      });

      if (!pickupRes.ok) {
        res.status(400).json({ error: pickupRes.error });
        return;
      }

      if (!order.deliveryPin) {
        order.deliveryPin = generateSecurityPin();
      }
      const otpDispatch = await dispatchOrderOtpNotification({
        phone: order.customerPhone,
        recipientName: order.customerName,
        trackingCode: order.trackingCode,
        otpType: 'delivery_otp',
        pinCode: order.deliveryPin,
        fetchImpl: options.otpFetchImpl,
      });

      db.chatMessages.push({
        id: `msg-custody-${Date.now()}`,
        orderId: order.id,
        senderId: 'system',
        senderName: 'مركز تتبع العهدة — كنز اليمن',
        senderRole: 'staff',
        text: `استلم الكابتن ${actor.name} الشحنة ${order.trackingCode} من التاجر برمز التسليم (Pickup OTP) وأصبح في الطريق إليك. رمز تسليم العميل جاهز: ${order.deliveryPin}`,
        createdAt: now,
      });

      appendAudit(
        actor.name,
        actor.role,
        `تأكيد نقل عهدة الشحنة ${order.trackingCode} برمز Pickup OTP`,
        order.trackingCode,
        'info'
      );
      syncLinkedOrderLifecycle(order, 'in_transit', now);
      saveDb();

      res.json({
        order: sanitizeOrderForActor(order, actor),
        otpChannel: otpDispatch.channel,
      });
    });
  });

  // Module 3: Confirm High-Value COD Order (> 50,000 YER)
  app.post('/api/orders/:id/confirm-high-value', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }
      const isAdmin =
        hasPermission(actor, 'admin_dashboard') ||
        hasPermission(actor, 'manage_finance_wallets');
      if (!isAdmin) {
        res.status(403).json({
          error: 'اعتماد الطلب النقدي المرتفع القيمة يتطلب موافقة الإدارة أو المالية بعد التحقق من جدية الطلب.',
        });
        return;
      }

      if (order.status === 'cancelled') {
        res.status(400).json({ error: 'لا يمكن تأكيد طلب ملغي.' });
        return;
      }

      const now = new Date().toISOString();
      order.highValueConfirmed = true;
      if (order.status === 'pending_review' && order.paymentMethod === 'cod') {
        order.status = isStorePickupOrder(order) ? 'merchant_confirmed' : 'awaiting_driver';
      }
      order.updatedAt = now;
      const cust = db.users.find((u) => u.id === order.customerId);
      if (cust) {
        const trust = getOrCreateCustomerTrustScore(cust);
        trust.lastHighValueOtpVerifiedAt = now;
        trust.updatedAt = now;
      }

      appendAudit(
        actor.name,
        actor.role,
        `تأكيد الطلب النقدي المرتفع القيمة ${order.trackingCode}`,
        order.trackingCode,
        'info'
      );
      saveDb();
      res.json({ order: sanitizeOrderForActor(order, actor) });
    });
  });

  // Module 3: Record Unexcused Doorstep COD Rejection (Auto-blocks COD after >= 2 rejections)
  app.post('/api/orders/:id/reject-cod', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }
      const isAuthorized =
        actor.id === order.driverId ||
        hasPermission(actor, 'admin_dashboard') ||
        hasPermission(actor, 'manage_finance_wallets');
      if (!isAuthorized) {
        res.status(403).json({ error: 'غير مصرح بتسجيل رفض الاستلام.' });
        return;
      }

      const now = new Date().toISOString();
      const cust = db.users.find((u) => u.id === order.customerId);
      let updatedTrust: CustomerTrustScore | undefined;
      if (cust) {
        updatedTrust = getOrCreateCustomerTrustScore(cust);
        updatedTrust.rejectedCodCount += 1;
        updatedTrust.trustScore = Math.max(0, updatedTrust.trustScore - 35);
        if (updatedTrust.rejectedCodCount >= 2) {
          updatedTrust.isCodBlocked = true;
        }
        updatedTrust.updatedAt = now;
      }

      order.status = 'cancelled';
      order.escrowStage = 'refunded';
      order.settlementStatus = 'refunded';
      order.updatedAt = now;

      appendAudit(
        actor.name,
        actor.role,
        `تسجيل رفض استلام COD عند الباب للطلب ${order.trackingCode} (إجمالي الرفض: ${updatedTrust?.rejectedCodCount ?? 1})`,
        order.customerName,
        'warning'
      );
      saveDb();
      res.json({
        order: sanitizeOrderForActor(order, actor),
        customerTrustScore: updatedTrust,
      });
    });
  });

  // Module 4: Initiate Doorstep Hybrid QR Digital Payment (Driver / Customer)
  app.post('/api/orders/:id/doorstep-qr-pay', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!checkRateLimit(req, res, 'doorstep-qr', 20, 60_000, actor.id)) return;

    await withDbLock(() => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }
      const isAuthorized =
        actor.id === order.driverId ||
        actor.id === order.customerId ||
        hasPermission(actor, 'admin_dashboard');
      if (!isAuthorized) {
        res.status(403).json({ error: 'غير مصرح بإنشاء رمز سداد QR لهذا الطلب.' });
        return;
      }
      if (order.status === 'cancelled' || order.settlementStatus === 'verified') {
        res.status(400).json({ error: 'الطلب ملغي أو تمت تسويته بالفعل.' });
        return;
      }
      if (order.disputeStatus === 'open' || order.escrowStage === 'disputed') {
        res.status(400).json({
          error: 'الطلب مجمد لوجود نزاع مفتوح ولا يمكن إنشاء رمز سداد جديد حالياً.',
        });
        return;
      }
      if (
        order.paymentVerificationStatus === 'pending_transfer_check' ||
        order.paymentVerificationStatus === 'rejected'
      ) {
        res.status(400).json({
          error: 'لا يمكن توليد سداد QR عند الباب لطلب بانتظار مطابقة حوالة العميل أو مرفوض مالياً.',
        });
        return;
      }

      const rawProvider = String((req.body as { provider?: string })?.provider || 'jawali');
      const normalized = normalizeYemeniWalletProvider(rawProvider);
      if (!normalized) {
        res.status(400).json({ error: 'مزود المحفظة غير مدعوم للدفع الرقمي.' });
        return;
      }

      const configuredMethod = mergePaymentMethods(
        db.config.paymentMethods,
        db.config
      ).find((m) => m.code === normalized);
      const resolvedAccount =
        configuredMethod?.accountNumber?.trim() ||
        (normalized === 'onecash'
          ? db.config.platformOneCashAccount
          : db.config.platformJaibAccount) ||
        '770338281';

      const qrPayload = createDoorstepQrPayload({
        orderId: order.id,
        trackingCode: order.trackingCode,
        provider: normalized,
        amountYer: Math.round(order.financials.totalCustomerPayable),
        merchantAccount: resolvedAccount,
      });

      order.doorstepPaymentRef = qrPayload.paymentReference;
      order.doorstepPaymentMethod = normalized;
      order.updatedAt = new Date().toISOString();
      saveDb();

      res.json({ qrPayload });
    });
  });

  // Module 4: Yemeni E-Wallets Webhook Handler (Jawali, Floosak, Mobile Money, BEEES, Jeeb, OneCash)
  app.post('/api/payments/webhooks/:provider', async (req, res) => {
    const provider = normalizeYemeniWalletProvider(req.params.provider);
    if (!provider) {
      res.status(400).json({ error: 'مزود محفظة غير معروف.' });
      return;
    }

    const secret = getWalletWebhookSecret(req.params.provider);
    const sigHeader =
      req.header('x-wallet-signature') ||
      req.header('x-hub-signature-256') ||
      req.header(`x-${req.params.provider}-signature`);

    const rawBody =
      (req as RequestWithRawBody).rawBody ||
      Buffer.from(JSON.stringify(req.body || {}), 'utf-8');

    let fallbackActor: PlatformUser | null = null;
    if (secret) {
      const validSig = verifyYemeniWalletWebhookSignature({
        provider: req.params.provider,
        rawBody,
        signatureHeader: sigHeader,
        secret,
      });
      if (!validSig) {
        res.status(401).json({ error: 'توقيع Webhook غير صالح.' });
        return;
      }
    } else {
      // If no webhook secret configured in env, require authorized driver/finance actor
      const actor = requireActiveActor(req, res);
      if (!actor) return;
      fallbackActor = actor;
    }

    await withDbLock(() => {
      const body = (req.body || {}) as {
        orderId?: string;
        trackingCode?: string;
        reference?: string;
        amount?: number;
        status?: string;
      };
      const order = db.orders.find(
        (o) =>
          (body.orderId && o.id === body.orderId) ||
          (body.trackingCode && o.trackingCode === body.trackingCode) ||
          (body.reference && o.doorstepPaymentRef === body.reference)
      );

      if (!order) {
        res.status(404).json({ error: 'لم يتم العثور على طلب مطابق لمرجع الدفع.' });
        return;
      }

      if (fallbackActor) {
        const isAllowedActor =
          fallbackActor.id === order.driverId ||
          hasPermission(fallbackActor, 'manage_finance_wallets') ||
          hasPermission(fallbackActor, 'admin_dashboard');
        if (!isAllowedActor) {
          res.status(403).json({
            error: 'غير مصرح بتأكيد السداد الرقمي عند الباب لغير الكابتن المعين أو الإدارة المالية.',
          });
          return;
        }
      }

      if (order.status === 'cancelled' || order.settlementStatus === 'verified') {
        res.status(400).json({ error: 'هذا الطلب ملغي أو تمت تسويته بالفعل.' });
        return;
      }

      if (order.disputeStatus === 'open' || order.escrowStage === 'disputed') {
        res.status(400).json({ error: 'الطلب مجمد لوجود نزاع مفتوح ولا يمكن تسويته حالياً.' });
        return;
      }

      if (
        order.paymentVerificationStatus === 'pending_transfer_check' ||
        order.paymentVerificationStatus === 'rejected'
      ) {
        res.status(400).json({
          error: 'الطلب بانتظار مطابقة حوالة مالية أو مرفوض ولا يمكن تسويته عبر بوابة الباب.',
        });
        return;
      }

      if (body.amount !== undefined) {
        if (
          typeof body.amount !== 'number' ||
          !Number.isFinite(body.amount) ||
          body.amount <= 0 ||
          Math.round(body.amount) < Math.round(order.financials.totalCustomerPayable)
        ) {
          res.status(400).json({
            error: 'المبلغ المسدد عبر البوابة غير صالح أو أقل من قيمة الطلب المستحقة.',
          });
          return;
        }
      }

      if (
        order.doorstepPaymentRef &&
        body.reference &&
        body.reference.trim() !== order.doorstepPaymentRef
      ) {
        res.status(400).json({
          error: 'المرجع المرسل من بوابة الدفع لا يطابق مرجع السداد المسجل للطلب.',
        });
        return;
      }

      const normalizedWebhookStatus = String(body.status || '').trim().toUpperCase();
      const ALLOWED_SUCCESS_WEBHOOK_STATUSES = new Set([
        'PAID',
        'COMPLETED',
        'SUCCESS',
        'SUCCEEDED',
        'VERIFIED',
      ]);
      if (!ALLOWED_SUCCESS_WEBHOOK_STATUSES.has(normalizedWebhookStatus)) {
        res.status(400).json({
          error: 'حالة عملية الدفع الواردة من البوابة غير مؤكدة أو لم تكتمل بنجاح.',
        });
        return;
      }

      const now = new Date().toISOString();
      const ref =
        (body.reference || order.doorstepPaymentRef || '').trim() ||
        `WH-${provider.toUpperCase().slice(0, 3)}-${Date.now()}`;

      const assignedDriverUser = order.driverId
        ? db.users.find((u) => u.id === order.driverId)
        : undefined;
      const drvWallet = assignedDriverUser
        ? getOrCreateDriverWallet(assignedDriverUser)
        : undefined;

      const prevVerificationStatus = order.paymentVerificationStatus;
      order.paymentVerificationStatus = 'verified_transfer';
      const release = confirmDeliveryWithEscrowRelease({
        order,
        users: db.users,
        stores: db.stores,
        driverWallet: drvWallet,
        customerConfirmed: true,
        actorRole: 'admin',
        now,
      });

      if (!release.ok) {
        order.paymentVerificationStatus = prevVerificationStatus;
        res.status(400).json({
          error: release.error || 'تعذر تحرير الضمان وتسوية الطلب عبر بوابة الدفع.',
        });
        return;
      }

      order.doorstepPaymentMethod = provider;
      order.doorstepPaymentRef = ref;
      order.customerConfirmedReceipt = true;

      if (release.transactions.length > 0) {
        db.transactions.unshift(...release.transactions);
      }

      db.chatMessages.push({
        id: `msg-qrpay-${Date.now()}`,
        orderId: order.id,
        senderId: 'system',
        senderName: 'بوابة الدفع الإلكتروني — كنز اليمن',
        senderRole: 'staff',
        text: `تم تأكيد السداد الرقمي عند الباب عبر ${provider} (مرجع ${ref}). تم تسوية مستحقات التاجر والكابتن دون احتساب عهدة نقدية على الكابتن.`,
        createdAt: now,
      });

      appendAudit(
        'نظام الدفع الإلكتروني',
        'admin',
        `تأكيد سداد رقمي فوري (${provider}) للطلب ${order.trackingCode} — تجاوز العهدة النقدية`,
        ref,
        'info'
      );
      syncLinkedOrderLifecycle(order, 'delivered', now);
      saveDb();

      emitRealtimeEvent({
        type: 'order:updated',
        targetUserIds: [order.customerId, order.driverId || ''].filter(Boolean),
        payload: { orderId: order.id, status: order.status, doorstepPaymentMethod: provider },
      });

      res.json({
        ok: true,
        orderId: order.id,
        doorstepPaymentMethod: provider,
        doorstepPaymentRef: ref,
        driverCashCustody: drvWallet?.currentCashCustody ?? 0,
      });
    });
  });

  // Module 5: 24-Hour Post-Delivery Open-Box Return / Dispute
  app.post('/api/orders/:id/open-box-dispute', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }
      const isAdmin =
        hasPermission(actor, 'admin_dashboard') ||
        hasPermission(actor, 'manage_finance_wallets');
      if (actor.id !== order.customerId && !isAdmin) {
        res.status(403).json({ error: 'فقط صاحب الطلب مخول بفتح بلاغ فحص ما بعد الاستلام.' });
        return;
      }

      const nowMs = Date.now();
      const deadlineMs = order.openBoxDisputeAllowedUntil
        ? new Date(order.openBoxDisputeAllowedUntil).getTime()
        : order.status === 'delivered'
          ? new Date(order.updatedAt).getTime() + 24 * 3600 * 1000
          : 0;

      if (order.status === 'delivered' && deadlineMs > 0 && nowMs > deadlineMs && !isAdmin) {
        res.status(400).json({
          error: 'انتهت مهلة الـ 24 ساعة لفتح بلاغ فحص الصندوق — يرجى التواصل مع الدعم الإداري.',
        });
        return;
      }

      const reason = String((req.body as { reason?: string })?.reason || '').trim();
      if (reason.length < 4) {
        res.status(400).json({ error: 'يرجى توضيح سبب البلاغ أو العيب (4 أحرف على الأقل).' });
        return;
      }

      const now = new Date().toISOString();
      order.disputeStatus = 'open';
      order.disputeReason = reason;
      order.disputeOpenedBy = actor.name;
      order.disputeOpenedAt = now;
      order.escrowStage = 'disputed';
      order.updatedAt = now;

      db.chatMessages.push({
        id: `msg-openbox-${Date.now()}`,
        orderId: order.id,
        senderId: 'system',
        senderName: 'لجنة حماية المشتري — كنز اليمن',
        senderRole: 'staff',
        text: `تم تجميد مستحقات التاجر والسائق للطلب ${order.trackingCode} بناءً على بلاغ فحص الصندوق (24 ساعة): "${reason}".`,
        createdAt: now,
      });

      appendAudit(
        actor.name,
        actor.role,
        `بلاغ إرجاع / فحص صندوق خلال 24 ساعة للطلب ${order.trackingCode}`,
        reason,
        'warning'
      );
      saveDb();
      res.json({ order: sanitizeOrderForActor(order, actor) });
    });
  });

  // Module 1: Admin Verify Driver Cash Custody Remittance & Restore Credit Limit
  app.post('/api/admin/driver-wallets/:driverId/verify-remittance', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      !hasPermission(actor, 'manage_finance_wallets') &&
      !hasPermission(actor, 'admin_dashboard')
    ) {
      res.status(403).json({ error: 'غير مصرح بتصفية عهدة السائقين.' });
      return;
    }

    await withDbLock(() => {
      const driver = db.users.find((u) => u.id === req.params.driverId && u.role === 'driver');
      if (!driver) {
        res.status(404).json({ error: 'حساب الكابتن غير موجود.' });
        return;
      }
      const wallet = getOrCreateDriverWallet(driver);
      const currentCustody = Math.max(0, Math.round(wallet.currentCashCustody || 0));
      if (currentCustody <= 0) {
        res.status(400).json({ error: 'لا توجد عهدة نقدية مستحقة على هذا الكابتن للتصفية.' });
        return;
      }
      const body = (req.body || {}) as { remittedAmount?: number; newCreditLimit?: number };
      if (
        body.remittedAmount !== undefined &&
        (typeof body.remittedAmount !== 'number' ||
          !Number.isFinite(body.remittedAmount) ||
          body.remittedAmount <= 0 ||
          Math.round(body.remittedAmount) > currentCustody)
      ) {
        res.status(400).json({
          error: 'مبلغ التوريد غير صالح أو يتجاوز العهدة النقدية المسجلة على الكابتن.',
        });
        return;
      }
      const remitted =
        typeof body.remittedAmount === 'number'
          ? Math.round(body.remittedAmount)
          : currentCustody;
      const now = new Date().toISOString();

      wallet.currentCashCustody = Math.max(0, Math.round(currentCustody - remitted));
      if (typeof body.newCreditLimit === 'number' && Number.isFinite(body.newCreditLimit) && body.newCreditLimit >= 10000) {
        wallet.creditLimit = Math.round(body.newCreditLimit);
      }
      wallet.status =
        wallet.currentCashCustody >= wallet.creditLimit ? 'SETTLEMENT_REQUIRED' : 'ACTIVE';
      wallet.remittanceComplianceScore = Math.min(100, (wallet.remittanceComplianceScore || 95) + 2);
      wallet.tier = computeDriverTier(wallet);
      wallet.lastRemittanceAt = now;
      wallet.updatedAt = now;

      appendAudit(
        actor.name,
        actor.role,
        `اعتماد توريد عهدة نقدية للكابتن ${driver.name} بمبلغ ${remitted} ر.ي`,
        driver.id,
        'info'
      );
      saveDb();
      res.json({ driverWallet: wallet });
    });
  });

  // In-App Order & Support Chat (Strictly requires active participant or admin/staff, derives sender from DB)
  app.post('/api/chat', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const { orderId, text } = req.body as {
      orderId?: string;
      text?: string;
    };

    if (!text || !text.trim()) {
      res.status(400).json({ error: 'لا يمكن إرسال رسالة فارغة.' });
      return;
    }

    const targetOrderId = (orderId || 'support-general').trim();
    const isAdminOrStaff =
      actor.role === 'admin' ||
      actor.role === 'staff' ||
      hasPermission(actor, 'admin_dashboard');

    if (targetOrderId !== 'support-general') {
      const order = db.orders.find((o) => o.id === targetOrderId);
      if (!order) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }
      const store = db.stores.find((s) => s.id === order.storeId);
      const isParticipant =
        isAdminOrStaff ||
        actor.id === order.customerId ||
        actor.id === order.driverId ||
        actor.id === store?.ownerId;
      if (!isParticipant) {
        res.status(403).json({
          error: 'غير مصرح بإرسال رسائل في محادثة هذا الطلب.',
        });
        return;
      }
    }

    await withDbLock(() => {
      const msg: ChatMessage = {
        id: `msg-${Date.now()}`,
        orderId: targetOrderId,
        senderId: actor.id,
        senderName: actor.name,
        senderRole: actor.role,
        text: text.trim().slice(0, 1000),
        createdAt: new Date().toISOString(),
      };
      db.chatMessages.push(msg);
      if (targetOrderId !== 'support-general') {
        const order = db.orders.find((o) => o.id === targetOrderId);
        const orderStore = order
          ? db.stores.find((s) => s.id === order.storeId)
          : undefined;
        if (order) {
          dispatchPlatformNotification({
            section: 'tracking',
            eventType: 'chat_message',
            kind: 'chat:message',
            title: `رسالة جديدة على الطلب ${order.trackingCode}`,
            body: `${actor.name}: ${msg.text.slice(0, 100)}`,
            entityType: 'order',
            entityId: order.id,
            storeId: order.storeId,
            orderId: order.id,
            actorUserId: actor.id,
            targetUserIds: [
              order.customerId,
              orderStore?.ownerId || '',
              order.sellerUserId || '',
              order.driverId || '',
            ].filter(Boolean),
          });
        }
      } else {
        dispatchPlatformNotification({
          section: 'admin',
          eventType: 'chat_message',
          kind: 'chat:message',
          title: `رسالة دعم فني من ${actor.name}`,
          body: msg.text.slice(0, 100),
          actorUserId: actor.id,
          targetRoles: ['admin', 'staff'],
        });
      }
      saveDb();
      res.status(201).json({ message: msg });
    });
  });

  // Admin: Update Role Entry Permissions Matrix
  app.put('/api/config/role-permissions', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_staff_rbac');
    if (!actor) return;

    await withDbLock(() => {
      const {
        roleEntryPermissions,
        requireAdminApprovalForAll,
        applyToExisting,
      } = req.body as {
        roleEntryPermissions?: Partial<Record<UserRole, PermissionKey[]>>;
        requireAdminApprovalForAll?: boolean;
        applyToExisting?: boolean;
      };

      if (roleEntryPermissions && typeof roleEntryPermissions === 'object') {
        const sanitizedMatrix: Partial<Record<UserRole, PermissionKey[]>> = {};
        const actorPerms = new Set(getEffectivePermissions(actor));
        for (const r of ROLE_ORDER) {
          if (r === 'admin') {
            sanitizedMatrix.admin = [...ALL_PERMISSIONS];
            continue;
          }
          const incoming = roleEntryPermissions[r];
          if (!Array.isArray(incoming)) continue;
          const clean = sanitizePermissionList(incoming);
          if (actor.role !== 'admin') {
            const disallowed = clean.find((p) => !actorPerms.has(p));
            if (disallowed) {
              res.status(403).json({
                error: `لا يمكنك منح صلاحية (${disallowed}) لدور (${r}) لأنها غير متوفرة في حسابك.`,
              });
              return;
            }
          }
          sanitizedMatrix[r] = clean;
        }
        db.config.roleEntryPermissions = {
          ...db.config.roleEntryPermissions,
          ...sanitizedMatrix,
        };
        if (applyToExisting) {
          db.users.forEach((u) => {
            if (u.role !== 'admin' && sanitizedMatrix[u.role]) {
              u.permissions = [...(sanitizedMatrix[u.role] || [])];
            }
          });
        }
      }
      if (typeof requireAdminApprovalForAll === 'boolean') {
        db.config.requireAdminApprovalForAll = requireAdminApprovalForAll;
      }

      appendAudit(
        actor.name,
        actor.role,
        'تحديث مصفوفة صلاحيات بداية الدخول وسياسة موافقة الحسابات',
        'نظام الصلاحيات RBAC',
        'warning'
      );
      saveDb();
      res.json({ config: db.config, users: db.users.map(sanitizeUser) });
    });
  });

  // Admin: Update Commission, Security & Site Content Config
  app.put('/api/config', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const canFullConfig =
      hasPermission(actor, 'manage_commissions') ||
      hasPermission(actor, 'manage_security');
    const canSiteContentOnly =
      hasPermission(actor, 'admin_dashboard') ||
      hasPermission(actor, 'manage_catalog');
    if (!canFullConfig && !canSiteContentOnly) {
      res.status(403).json({ error: 'غير مصرح بتعديل إعدادات المنصة.' });
      return;
    }

    const incoming = req.body as Partial<CommissionConfig>;
    const incomingKeys = Object.keys(incoming || {});
    const isSiteOrAiContentOnlyPayload =
      incomingKeys.length > 0 &&
      incomingKeys.every(
        (k) => k === 'siteContent' || k === 'aiAssistantSettings'
      );

    if (!canFullConfig && !isSiteOrAiContentOnlyPayload) {
      res.status(403).json({
        error: 'صلاحيتك تتيح تعديل واجهات الموقع وإعدادات صوت المساعد فقط دون نسب العمولات والأمان.',
      });
      return;
    }

    if (typeof incoming.apkDownloadUrl === 'string') {
      const trimmedApkUrl = incoming.apkDownloadUrl.trim();
      if (trimmedApkUrl && !isValidApkDownloadUrl(trimmedApkUrl)) {
        res.status(400).json({
          error:
            'رابط ملف APK غير صالح. يجب أن يبدأ بـ https:// أو يكون مساراً محلياً آمناً يبدأ بـ /.',
        });
        return;
      }
    }

    await withDbLock(async () => {
      if (isSiteOrAiContentOnlyPayload) {
        db.config = {
          ...db.config,
          ...(incoming.siteContent !== undefined
            ? {
                siteContent: sanitizeSiteContentInput(
                  incoming.siteContent,
                  db.config.siteContent
                ),
              }
            : {}),
          ...(incoming.aiAssistantSettings !== undefined
            ? {
                aiAssistantSettings: sanitizeAiAssistantSettingsInput(
                  incoming.aiAssistantSettings,
                  db.config.aiAssistantSettings
                ),
              }
            : {}),
        };
        appendAudit(
          actor.name,
          actor.role,
          incoming.aiAssistantSettings !== undefined
            ? 'تحديث إعدادات أصوات وشخصيات المساعد الذكي ومحتوى الموقع'
            : 'تحديث محتوى الواجهات والإعلانات والصور ومعلومات الموقع',
          'إدارة الواجهات والذكاء الاصطناعي',
          'info'
        );
        await saveDb();
        res.json({ config: db.config });
        return;
      }

      const nextApkUrl =
        typeof incoming.apkDownloadUrl === 'string'
          ? normalizeApkDownloadUrl(incoming.apkDownloadUrl)
          : db.config.apkDownloadUrl;
      const nextSiteContent =
        incoming.siteContent !== undefined
          ? sanitizeSiteContentInput(incoming.siteContent, db.config.siteContent)
          : mergeSiteContent(db.config.siteContent);
      const nextAiSettings =
        incoming.aiAssistantSettings !== undefined
          ? sanitizeAiAssistantSettingsInput(
              incoming.aiAssistantSettings,
              db.config.aiAssistantSettings
            )
          : mergeAiAssistantSettings(db.config.aiAssistantSettings);
      const finiteOr = (val: unknown, fallback: number): number => {
        if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
          return fallback;
        }
        const parsed = Number(val);
        return Number.isFinite(parsed) ? parsed : fallback;
      };
      db.config = {
        ...db.config,
        ...incoming,
        siteContent: nextSiteContent,
        aiAssistantSettings: nextAiSettings,
        privateAiConfig: toPublicPrivateAiConfig(db.config.privateAiConfig),
        apkDownloadUrl: nextApkUrl,
        merchantCommissionPercent: Math.min(
          50,
          Math.max(
            0,
            finiteOr(
              incoming.merchantCommissionPercent,
              db.config.merchantCommissionPercent
            )
          )
        ),
        craftsmanCommissionPercent: Math.min(
          50,
          Math.max(
            0,
            finiteOr(
              incoming.craftsmanCommissionPercent,
              db.config.craftsmanCommissionPercent
            )
          )
        ),
        driverDeliveryCommissionPercent: Math.min(
          50,
          Math.max(
            0,
            finiteOr(
              incoming.driverDeliveryCommissionPercent,
              db.config.driverDeliveryCommissionPercent
            )
          )
        ),
        directTransportCommissionPercent: Math.min(
          40,
          Math.max(
            0,
            finiteOr(
              incoming.directTransportCommissionPercent,
              db.config.directTransportCommissionPercent ?? 12
            )
          )
        ),
        harajEscrowCommissionPercent: Math.min(
          25,
          Math.max(
            0,
            finiteOr(
              incoming.harajEscrowCommissionPercent,
              db.config.harajEscrowCommissionPercent ?? 3
            )
          )
        ),
        harajFreeAdsPerUser: Math.max(
          0,
          Math.min(
            20,
            Math.round(
              finiteOr(
                incoming.harajFreeAdsPerUser,
                db.config.harajFreeAdsPerUser ?? 1
              )
            )
          )
        ),
        harajAdFee: Math.max(
          0,
          Math.min(
            1000000,
            Math.round(
              finiteOr(
                incoming.harajAdFee ?? incoming.harajMonthlySubscriptionFee,
                db.config.harajAdFee ??
                  db.config.harajMonthlySubscriptionFee ??
                  2000
              )
            )
          )
        ),
        harajAdDurationDays: Math.max(
          1,
          Math.min(
            365,
            Math.round(
              finiteOr(
                incoming.harajAdDurationDays ??
                  incoming.harajSubscriptionDurationDays,
                db.config.harajAdDurationDays ??
                  db.config.harajSubscriptionDurationDays ??
                  30
              )
            )
          )
        ),
        harajMonthlySubscriptionFee: Math.max(
          0,
          Math.min(
            1000000,
            Math.round(
              finiteOr(
                incoming.harajAdFee ?? incoming.harajMonthlySubscriptionFee,
                db.config.harajAdFee ??
                  db.config.harajMonthlySubscriptionFee ??
                  2000
              )
            )
          )
        ),
        harajSubscriptionDurationDays: Math.max(
          1,
          Math.min(
            365,
            Math.round(
              finiteOr(
                incoming.harajAdDurationDays ??
                  incoming.harajSubscriptionDurationDays,
                db.config.harajAdDurationDays ??
                  db.config.harajSubscriptionDurationDays ??
                  30
              )
            )
          )
        ),
        realEstateFreeAdsPerUser: Math.max(
          0,
          Math.min(
            20,
            Math.round(
              finiteOr(
                incoming.realEstateFreeAdsPerUser,
                db.config.realEstateFreeAdsPerUser ?? 1
              )
            )
          )
        ),
        realEstateMonthlySubscriptionFee: Math.max(
          0,
          Math.min(
            1000000,
            Math.round(
              finiteOr(
                incoming.realEstateListingFee ??
                  incoming.realEstateMonthlySubscriptionFee,
                db.config.realEstateListingFee ??
                  db.config.realEstateMonthlySubscriptionFee ??
                  3000
              )
            )
          )
        ),
        realEstateSubscriptionDurationDays: Math.max(
          1,
          Math.min(
            365,
            Math.round(
              finiteOr(
                incoming.realEstateAdDurationDays ??
                  incoming.realEstateSubscriptionDurationDays,
                db.config.realEstateAdDurationDays ??
                  db.config.realEstateSubscriptionDurationDays ??
                  30
              )
            )
          )
        ),
        realEstateListingFee: Math.max(
          0,
          Math.min(
            1000000,
            Math.round(
              finiteOr(
                incoming.realEstateListingFee ??
                  incoming.realEstateMonthlySubscriptionFee,
                db.config.realEstateListingFee ??
                  db.config.realEstateMonthlySubscriptionFee ??
                  3000
              )
            )
          )
        ),
        realEstateAdDurationDays: Math.max(
          1,
          Math.min(
            365,
            Math.round(
              finiteOr(
                incoming.realEstateAdDurationDays ??
                  incoming.realEstateSubscriptionDurationDays,
                db.config.realEstateAdDurationDays ??
                  db.config.realEstateSubscriptionDurationDays ??
                  30
              )
            )
          )
        ),
        ...(incoming.jobsConfig
          ? {
              jobsConfig: normalizeJobsSectionConfig({
                ...normalizeJobsSectionConfig(
                  db.config.jobsConfig || DEFAULT_JOBS_SECTION_CONFIG
                ),
                ...incoming.jobsConfig,
              }),
            }
          : {}),
        transportVehicleMultipliers: incoming.transportVehicleMultipliers
          ? (
              Object.keys(DEFAULT_VEHICLE_MULTIPLIERS) as TransportVehicleType[]
            ).reduce((acc, vKey) => {
              const val = Number(
                incoming.transportVehicleMultipliers?.[vKey] ??
                  db.config.transportVehicleMultipliers?.[vKey] ??
                  DEFAULT_VEHICLE_MULTIPLIERS[vKey]
              );
              acc[vKey] = Math.min(
                10,
                Math.max(
                  0.5,
                  Number.isFinite(val) ? val : DEFAULT_VEHICLE_MULTIPLIERS[vKey]
                )
              );
              return acc;
            }, {} as Record<TransportVehicleType, number>)
          : db.config.transportVehicleMultipliers,
        interDistrictSurcharge: Math.max(
          0,
          Math.round(
            finiteOr(
              incoming.interDistrictSurcharge,
              db.config.interDistrictSurcharge
            )
          )
        ),
        interGovernorateSurcharge: Math.max(
          0,
          Math.round(
            finiteOr(
              incoming.interGovernorateSurcharge,
              db.config.interGovernorateSurcharge
            )
          )
        ),
        taxVatPercent: Math.min(
          25,
          Math.max(
            0,
            finiteOr(incoming.taxVatPercent, db.config.taxVatPercent ?? 0)
          )
        ),
        paymentMethods: Array.isArray(incoming.paymentMethods)
          ? mergePaymentMethods(incoming.paymentMethods, db.config)
          : mergePaymentMethods(db.config.paymentMethods, db.config),
        currencyConfig:
          incoming.currencyConfig !== undefined
            ? sanitizeCurrencyConfig(
                {
                  ...incoming.currencyConfig,
                  updatedAt: new Date().toISOString(),
                },
                db.config.currencyConfig || DEFAULT_CURRENCY_CONFIG
              )
            : sanitizeCurrencyConfig(
                db.config.currencyConfig,
                DEFAULT_CURRENCY_CONFIG
              ),
        moderationSettings:
          incoming.moderationSettings !== undefined
            ? mergeModerationSettings(incoming.moderationSettings)
            : mergeModerationSettings(db.config.moderationSettings),
      };

      appendAudit(
        actor.name,
        actor.role,
        `تحديث نسب العمولات والضرائب والأمان (تجار ${db.config.merchantCommissionPercent}% · مهن ${db.config.craftsmanCommissionPercent}% · توصيل ${db.config.driverDeliveryCommissionPercent}% · ضريبة ${db.config.taxVatPercent ?? 0}%)`,
        'إعدادات العمولات والأمان',
        'warning'
      );
      await saveDb();
      res.json({ config: db.config });
    });
  });

  // Payment Methods Catalog & Admin Management
  app.get('/api/payment-methods', (req, res) => {
    const actor = resolveActor(req);
    const isAdminOrFinance = Boolean(
      actor &&
        (actor.role === 'admin' ||
          hasPermission(actor, 'manage_finance_wallets') ||
          hasPermission(actor, 'manage_commissions') ||
          hasPermission(actor, 'admin_dashboard'))
    );
    const merged = mergePaymentMethods(db.config.paymentMethods, db.config);
    const active = getActivePaymentMethods(merged, db.config).map(
      sanitizePaymentMethodForPublic
    );
    res.json({
      paymentMethods: isAdminOrFinance ? merged : active,
      activeMethods: active,
    });
  });

  app.post('/api/admin/payment-methods', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      !hasPermission(actor, 'manage_finance_wallets') &&
      !hasPermission(actor, 'manage_commissions') &&
      !hasPermission(actor, 'admin_dashboard')
    ) {
      res.status(403).json({ error: 'غير مصرح بإدارة وسائل الدفع.' });
      return;
    }

    await withDbLock(() => {
      const existingList = mergePaymentMethods(
        db.config.paymentMethods,
        db.config
      );
      const validation = validatePaymentMethodInput(req.body || {}, {
        existingMethods: existingList,
      });
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const nextList = [...existingList, validation.method];
      db.config = {
        ...db.config,
        paymentMethods: nextList,
      };
      appendAudit(
        actor.name,
        actor.role,
        `إضافة وسيلة دفع جديدة: ${validation.method.nameAr} (${validation.method.code})`,
        validation.method.code,
        'info'
      );
      emitRealtimeEvent({
        type: 'payment_method:updated',
        payload: { code: validation.method.code, active: validation.method.active },
      });
      saveDb();
      res.status(201).json({
        method: validation.method,
        paymentMethods: nextList,
      });
    });
  });

  app.patch('/api/admin/payment-methods/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      !hasPermission(actor, 'manage_finance_wallets') &&
      !hasPermission(actor, 'manage_commissions') &&
      !hasPermission(actor, 'admin_dashboard')
    ) {
      res.status(403).json({ error: 'غير مصرح بتعديل وسائل الدفع.' });
      return;
    }

    await withDbLock(() => {
      const existingList = mergePaymentMethods(
        db.config.paymentMethods,
        db.config
      );
      const targetIdx = existingList.findIndex(
        (m) => m.id === req.params.id || m.code === req.params.id
      );
      if (targetIdx === -1) {
        res.status(404).json({ error: 'وسيلة الدفع غير موجودة.' });
        return;
      }

      const current = existingList[targetIdx];
      const mergedInput = {
        ...current,
        ...(req.body || {}),
        id: current.id,
        code: current.code,
        isCore: current.isCore,
      };
      const validation = validatePaymentMethodInput(mergedInput, {
        isEdit: true,
        existingMethods: existingList,
      });
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const updatedList = [...existingList];
      updatedList[targetIdx] = validation.method;
      db.config = {
        ...db.config,
        paymentMethods: updatedList,
      };

      appendAudit(
        actor.name,
        actor.role,
        `${validation.method.active ? 'تفعيل' : 'إيقاف/صيانة'} أو تعديل وسيلة الدفع: ${validation.method.nameAr}`,
        validation.method.code,
        'warning'
      );
      emitRealtimeEvent({
        type: 'payment_method:updated',
        payload: { code: validation.method.code, active: validation.method.active },
      });
      saveDb();
      res.json({
        method: validation.method,
        paymentMethods: updatedList,
      });
    });
  });

  app.delete('/api/admin/payment-methods/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      actor.role !== 'admin' &&
      !hasPermission(actor, 'manage_finance_wallets') &&
      !hasPermission(actor, 'admin_dashboard')
    ) {
      res.status(403).json({ error: 'غير مصرح بحذف وسائل الدفع.' });
      return;
    }

    await withDbLock(() => {
      const existingList = mergePaymentMethods(
        db.config.paymentMethods,
        db.config
      );
      const target = existingList.find(
        (m) => m.id === req.params.id || m.code === req.params.id
      );
      if (!target) {
        res.status(404).json({ error: 'وسيلة الدفع غير موجودة.' });
        return;
      }
      if (target.isCore) {
        res.status(400).json({
          error: 'لا يمكن حذف الوسائل الأساسية؛ يمكنك إيقافها مؤقتاً بمفتاح التشغيل.',
        });
        return;
      }

      const nextList = existingList.filter((m) => m.id !== target.id);
      db.config = {
        ...db.config,
        paymentMethods: nextList,
      };
      appendAudit(
        actor.name,
        actor.role,
        `حذف وسيلة الدفع المخصصة: ${target.nameAr} (${target.code})`,
        target.code,
        'warning'
      );
      saveDb();
      res.json({ ok: true, paymentMethods: nextList });
    });
  });

  // Admin: Create Governorate
  app.post('/api/governorates', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_locations');
    if (!actor) return;

    await withDbLock(() => {
      const { name, code, baseDeliveryFee, active, districts } = req.body as {
        name?: string;
        code?: string;
        baseDeliveryFee?: number;
        active?: boolean;
        districts?: string[];
      };
      if (!name || !code) {
        res.status(400).json({ error: 'اسم المحافظة والرمز مطلوبان.' });
        return;
      }
      const id = code.toLowerCase().trim().replace(/\s+/g, '-');
      if (db.governorates.some((g) => g.id === id || g.code === code.trim().toUpperCase())) {
        res.status(400).json({ error: 'المحافظة أو الرمز موجود مسبقاً.' });
        return;
      }
      const newGov = {
        id,
        name: name.trim(),
        code: code.trim().toUpperCase(),
        baseDeliveryFee: typeof baseDeliveryFee === 'number' ? Math.max(0, Math.round(baseDeliveryFee)) : 2000,
        active: active !== false,
        districts: Array.isArray(districts) ? districts.filter(Boolean) : ['المركز الرئيسي'],
      };
      db.governorates.push(newGov);
      appendAudit(
        actor.name,
        actor.role,
        `إضافة محافظة جديدة: ${newGov.name} (${newGov.districts.length} مديرية)`,
        newGov.code,
        'info'
      );
      saveDb();
      res.json({ governorate: newGov, governorates: db.governorates });
    });
  });

  // Admin: Update Governorate Name, Code, Base Fee, Districts & Active Status
  app.patch('/api/governorates/:id', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_locations');
    if (!actor) return;

    await withDbLock(() => {
      const gov = db.governorates.find((g) => g.id === req.params.id);
      if (!gov) {
        res.status(404).json({ error: 'المحافظة غير موجودة.' });
        return;
      }
      const { name, code, baseDeliveryFee, active, districts } = req.body as {
        name?: string;
        code?: string;
        baseDeliveryFee?: number;
        active?: boolean;
        districts?: string[];
      };
      if (name && typeof name === 'string') gov.name = name.trim();
      if (code && typeof code === 'string') gov.code = code.trim().toUpperCase();
      if (typeof baseDeliveryFee === 'number') {
        gov.baseDeliveryFee = Math.max(0, Math.round(baseDeliveryFee));
      }
      if (typeof active === 'boolean') {
        gov.active = active;
      }
      if (Array.isArray(districts)) {
        gov.districts = districts.filter(Boolean);
      }
      appendAudit(
        actor.name,
        actor.role,
        `تعديل محافظة ${gov.name} (رسوم: ${gov.baseDeliveryFee} ر.ي، مديريات: ${gov.districts.length})`,
        gov.code,
        'info'
      );
      saveDb();
      res.json({ governorate: gov, governorates: db.governorates });
    });
  });

  // Admin: Add Staff Member
  app.post('/api/staff', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_staff_rbac');
    if (!actor) return;

    await withDbLock(() => {
      const {
        name,
        phone,
        password,
        staffTitle,
        governorate,
        district,
        permissions,
      } = req.body as {
        name?: string;
        phone?: string;
        password?: string;
        staffTitle?: string;
        governorate?: string;
        district?: string;
        permissions?: PermissionKey[];
      };
      if (!name || !phone || !isValidYemeniMobile(phone)) {
        res.status(400).json({ error: 'بيانات الموظف أو رقم الجوال غير مكتملة.' });
        return;
      }
      const normalizedPhone = normalizeYemeniPhone(phone);
      if (db.users.some((u) => u.phone === normalizedPhone)) {
        res.status(409).json({ error: 'رقم الجوال مسجل مسبقاً لحساب آخر.' });
        return;
      }

      if (password && password.trim()) {
        const passCheck = validateStrongPassword(password);
        if (!passCheck.valid) {
          res.status(400).json({ error: passCheck.error });
          return;
        }
      }

      let resolvedPermissions =
        Array.isArray(permissions) && permissions.length > 0
          ? sanitizePermissionList(permissions)
          : getDefaultPermissionsForRole('staff', db.config.roleEntryPermissions);
      if (actor.role !== 'admin') {
        const actorPerms = new Set(getEffectivePermissions(actor));
        if (resolvedPermissions.some((p) => !actorPerms.has(p))) {
          res.status(403).json({
            error: 'لا يمكنك منح الموظف صلاحية لا يمتلكها حسابك.',
          });
          return;
        }
      }

      const staffUser: PlatformUser = {
        id: `usr-staff-${Date.now()}`,
        name: name.trim(),
        phone: normalizedPhone,
        passwordHash:
          password && password.trim()
            ? hashPassword(password.trim())
            : undefined,
        mustResetPassword: !(password && password.trim()),
        tokenVersion: 1,
        role: 'staff',
        staffTitle: staffTitle || 'موظف عمليات ومراقبة',
        permissions: resolvedPermissions,
        governorate: governorate || 'أمانة العاصمة',
        district: district || 'التحرير',
        whatsappVerified: true,
        accountStatus: 'active',
        walletBalance: 0,
        preferredWallet: 'jaib',
        walletNumber: normalizedPhone,
        rating: 5.0,
        createdAt: new Date().toISOString(),
      };
      db.users.unshift(staffUser);
      appendAudit(
        actor.name,
        actor.role,
        `إضافة موظف جديد: ${staffUser.name} (${staffUser.staffTitle})`,
        staffUser.phone,
        'info'
      );
      saveDb();
      res.status(201).json({ user: sanitizeUser(staffUser) });
    });
  });

  // Categories System (Main Categories & Subcategories)
  app.get('/api/categories', (req, res) => {
    const actor = resolveActor(req);
    const includeInactive =
      req.query.activeOnly !== 'true' &&
      Boolean(
        actor &&
          actor.accountStatus === 'active' &&
          (actor.role === 'admin' ||
            hasPermission(actor, 'manage_catalog') ||
            hasPermission(actor, 'admin_dashboard'))
      );

    res.json({
      categories: includeInactive
        ? sortCategories(db.categories)
        : getActivePublicCategories(),
    });
  });

  app.post('/api/categories', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const isCatalogAdmin = hasPermission(
      actor,
      'manage_catalog',
      db.config.roleEntryPermissions
    );
    const canMerchantCreateCategory = hasPermission(
      actor,
      'manage_merchant_categories',
      db.config.roleEntryPermissions
    );
    if (!isCatalogAdmin && !canMerchantCreateCategory) {
      appendAudit(
        actor.name,
        actor.role,
        'محاولة وصول غير مصرح بها لإضافة قسم جديد',
        req.path,
        'critical'
      );
      saveDb();
      res.status(403).json({
        error: `غير مصرح لحسابك (${actor.name}) بإضافة أقسام جديدة وفق نظام الصلاحيات.`,
      });
      return;
    }

    await withDbLock(async () => {
      const { name, parentId, description, imageUrl, vendorType, sortOrder, active } =
        req.body as Partial<PlatformCategory>;

      const check = validateCategoryPayload(db.categories, {
        name,
        parentId: parentId ?? null,
        vendorType,
        sortOrder,
      });
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }

      const siblingsCount = db.categories.filter(
        (c) => (c.parentId || null) === check.normalizedParentId
      ).length;
      const now = new Date().toISOString();
      const prefix = check.normalizedParentId ? 'sub' : 'cat';
      const resolvedVendorType: 'all' | 'store' | 'craftsman' =
        vendorType === 'store' || vendorType === 'craftsman'
          ? vendorType
          : !isCatalogAdmin && actor.role === 'craftsman'
            ? 'craftsman'
            : 'all';
      const safeImageUrl = sanitizeSafeMediaUrl(imageUrl, '') || undefined;
      const newCategory: PlatformCategory = {
        id: `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: name!.trim(),
        parentId: check.normalizedParentId,
        description: description?.trim() || undefined,
        ...(safeImageUrl ? { imageUrl: safeImageUrl } : {}),
        vendorType: resolvedVendorType,
        sortOrder:
          typeof sortOrder === 'number' && Number.isFinite(sortOrder)
            ? Math.max(1, Math.round(sortOrder))
            : siblingsCount + 1,
        active: isCatalogAdmin && typeof active === 'boolean' ? active : true,
        createdAt: now,
        updatedAt: now,
      };

      db.categories.push(newCategory);
      appendAudit(
        actor.name,
        actor.role,
        check.normalizedParentId
          ? `إضافة قسم فرعي جديد: ${newCategory.name}`
          : `إضافة قسم رئيسي جديد: ${newCategory.name}`,
        newCategory.id,
        'info'
      );
      await saveDb();
      res.status(201).json({
        category: newCategory,
        categories: sortCategories(db.categories),
      });
    });
  });

  const handleUpdateCategoryRoute: express.RequestHandler = async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_catalog');
    if (!actor) return;

    await withDbLock(async () => {
      const existing = db.categories.find((c) => c.id === req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'القسم المطلوب غير موجود.' });
        return;
      }

      const { name, parentId, description, imageUrl, vendorType, sortOrder, active } =
        req.body as Partial<PlatformCategory>;

      const nextName = typeof name === 'string' ? name : existing.name;
      const nextParentId =
        parentId !== undefined ? parentId : existing.parentId;

      const check = validateCategoryPayload(
        db.categories,
        {
          name: nextName,
          parentId: nextParentId,
          vendorType: vendorType ?? existing.vendorType,
          sortOrder: sortOrder ?? existing.sortOrder,
        },
        existing.id
      );
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }

      const trimmedName = nextName.trim();
      const nameChanged = trimmedName !== existing.name;
      existing.name = trimmedName;
      existing.parentId = check.normalizedParentId;
      if (description !== undefined) {
        existing.description = description.trim() || undefined;
      }
      if (imageUrl !== undefined) {
        existing.imageUrl = sanitizeSafeMediaUrl(imageUrl, '') || undefined;
      }
      if (
        vendorType === 'all' ||
        vendorType === 'store' ||
        vendorType === 'craftsman'
      ) {
        existing.vendorType = vendorType;
      }
      if (typeof sortOrder === 'number' && Number.isFinite(sortOrder)) {
        existing.sortOrder = Math.max(1, Math.round(sortOrder));
      }
      if (typeof active === 'boolean') {
        existing.active = active;
      }
      existing.updatedAt = new Date().toISOString();

      if (nameChanged) {
        db.stores.forEach((s) => {
          if (s.categoryId === existing.id) s.category = existing.name;
          if (s.subCategoryId === existing.id) s.subCategory = existing.name;
        });
        db.products.forEach((p) => {
          if (p.categoryId === existing.id) p.category = existing.name;
          if (p.subCategoryId === existing.id) p.subCategory = existing.name;
        });
      }

      appendAudit(
        actor.name,
        actor.role,
        `تحديث بيانات القسم: ${existing.name}`,
        existing.id,
        'info'
      );
      await saveDb();
      res.json({
        category: existing,
        categories: sortCategories(db.categories),
      });
    });
  };

  app.patch('/api/categories/:id', handleUpdateCategoryRoute);
  app.put('/api/categories/:id', handleUpdateCategoryRoute);

  app.delete('/api/categories/:id', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_catalog');
    if (!actor) return;

    await withDbLock(async () => {
      const target = db.categories.find((c) => c.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'القسم المطلوب غير موجود.' });
        return;
      }

      const childIds = db.categories
        .filter((c) => c.parentId === target.id)
        .map((c) => c.id);
      const deletedSet = new Set([target.id, ...childIds]);

      db.categories = db.categories.filter((c) => !deletedSet.has(c.id));

      db.stores.forEach((s) => {
        if (s.categoryId && deletedSet.has(s.categoryId)) {
          s.categoryId = undefined;
        }
        if (s.subCategoryId && deletedSet.has(s.subCategoryId)) {
          s.subCategoryId = undefined;
          s.subCategory = undefined;
        }
      });
      db.products.forEach((p) => {
        if (p.categoryId && deletedSet.has(p.categoryId)) {
          p.categoryId = undefined;
        }
        if (p.subCategoryId && deletedSet.has(p.subCategoryId)) {
          p.subCategoryId = undefined;
          p.subCategory = undefined;
        }
      });

      appendAudit(
        actor.name,
        actor.role,
        target.parentId
          ? `حذف قسم فرعي: ${target.name}`
          : `حذف قسم رئيسي مع فروعه: ${target.name}`,
        target.id,
        'warning'
      );
      await saveDb();
      res.json({
        deleted: true,
        deletedIds: Array.from(deletedSet),
        categories: sortCategories(db.categories),
      });
    });
  });

  // Merchant / Craftsman / Admin: Create New Store with Type, Theme & Layout
  app.post('/api/stores', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const canCreateStore =
      actor.role === 'merchant' ||
      actor.role === 'craftsman' ||
      actor.role === 'admin' ||
      actor.role === 'staff' ||
      hasPermission(actor, 'merchant_portal', db.config.roleEntryPermissions) ||
      hasPermission(actor, 'craftsman_portal', db.config.roleEntryPermissions) ||
      hasPermission(actor, 'manage_catalog', db.config.roleEntryPermissions);

    if (!canCreateStore) {
      res.status(403).json({
        error: 'إنشاء المتاجر متاح لحسابات التجار والحرفيين والإدارة.',
      });
      return;
    }

    await withDbLock(() => {
      const body = (req.body || {}) as Partial<StoreVendor>;
      const cleanName = sanitizePlainText(body.name, 90);
      if (cleanName.length < 2) {
        res.status(400).json({
          error: 'يرجى إدخال اسم واضح للمتجر (حرفان على الأقل).',
        });
        return;
      }

      const rawStoreType =
        typeof body.storeType === 'string' ? body.storeType.trim() : undefined;
      const requestedVendorType: 'store' | 'craftsman' =
        body.vendorType === 'craftsman' ||
        rawStoreType === 'craft_services' ||
        (actor.role === 'craftsman' && body.vendorType !== 'store')
          ? 'craftsman'
          : 'store';

      const style = sanitizeStoreStyleInput({
        storeType: body.storeType,
        displayTheme: body.displayTheme,
        displayLayout: body.displayLayout,
        tagline: body.tagline,
        vendorType: requestedVendorType,
      });
      const typePreset = resolveStoreType(style.storeType, requestedVendorType);

      let resolvedImage = typePreset.defaultCoverImage;
      if (typeof body.image === 'string' && body.image.trim().length > 0) {
        const extImg = externalizeMediaFieldToDisk(
          body.image,
          resolvedMediaDir,
          'image'
        );
        const safeImg = sanitizeSafeMediaUrl(extImg || body.image, '');
        if (!safeImg && !isValidImagePayload(body.image)) {
          res.status(400).json({
            error:
              'صيغة أو حجم شعار/صورة المتجر غير صالح. اختر صورة صالحة أو رابطاً آمناً.',
          });
          return;
        }
        resolvedImage = safeImg || extImg || typePreset.defaultCoverImage;
      }

      let resolvedCover = resolvedImage;
      if (
        typeof body.coverImage === 'string' &&
        body.coverImage.trim().length > 0
      ) {
        const extCover = externalizeMediaFieldToDisk(
          body.coverImage,
          resolvedMediaDir,
          'image'
        );
        const safeCover = sanitizeSafeMediaUrl(extCover || body.coverImage, '');
        if (!safeCover && !isValidImagePayload(body.coverImage)) {
          res.status(400).json({
            error:
              'صيغة أو حجم صورة غلاف المتجر غير صالح. اختر صورة صالحة أو رابطاً آمناً.',
          });
          return;
        }
        resolvedCover = safeCover || extCover || resolvedImage;
      }

      const cleanGov =
        sanitizePlainText(body.governorate, 60) ||
        actor.governorate ||
        'أمانة العاصمة';
      const cleanDist =
        sanitizePlainText(body.district, 60) || actor.district || 'السبعين';
      const cleanDesc =
        sanitizePlainText(body.description, 320) ||
        `${typePreset.labelAr} في ${cleanGov} - ${cleanDist} جاهز لاستقبال الطلبات عبر كنز اليمن.`;

      const hydrated = hydrateItemCategories(db.categories, {
        category:
          sanitizePlainText(body.category, 80) || typePreset.defaultCategoryHint,
        subCategory: sanitizePlainText(body.subCategory, 80) || undefined,
        categoryId:
          typeof body.categoryId === 'string' ? body.categoryId.trim() : undefined,
        subCategoryId:
          typeof body.subCategoryId === 'string'
            ? body.subCategoryId.trim()
            : undefined,
      });

      const deliveryMinutes =
        typeof body.deliveryMinutes === 'number' &&
        Number.isFinite(body.deliveryMinutes)
          ? Math.min(240, Math.max(10, Math.round(body.deliveryMinutes)))
          : 35;

      const storeId = `store-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const nowIso = new Date().toISOString();

      const newStore: StoreVendor = {
        id: storeId,
        ownerId: actor.id,
        name: cleanName,
        vendorType: requestedVendorType,
        storeType: style.storeType,
        displayTheme: style.displayTheme,
        displayLayout: style.displayLayout,
        coverImage: resolvedCover,
        tagline: style.tagline || typePreset.labelAr,
        category: hydrated.category || typePreset.defaultCategoryHint,
        subCategory: hydrated.subCategory,
        categoryId: hydrated.categoryId,
        subCategoryId: hydrated.subCategoryId,
        governorate: cleanGov,
        district: cleanDist,
        description: cleanDesc,
        image: resolvedImage,
        rating: 5.0,
        deliveryMinutes,
        verified: actor.role === 'admin' || actor.role === 'staff',
        isOpen: typeof body.isOpen === 'boolean' ? body.isOpen : true,
        craftSpecialty:
          requestedVendorType === 'craftsman'
            ? sanitizePlainText(body.craftSpecialty, 80) || actor.craftSpecialty
            : undefined,
        experienceYears:
          typeof body.experienceYears === 'number'
            ? Math.max(0, Math.round(body.experienceYears))
            : undefined,
        warrantyDays:
          typeof body.warrantyDays === 'number'
            ? Math.max(0, Math.round(body.warrantyDays))
            : undefined,
        workingHours: sanitizePlainText(body.workingHours, 80) || undefined,
        emergencyService:
          typeof body.emergencyService === 'boolean'
            ? body.emergencyService
            : undefined,
        baseInspectionFee:
          typeof body.baseInspectionFee === 'number'
            ? Math.max(0, Math.round(body.baseInspectionFee))
            : undefined,
      };

      db.stores.unshift(newStore);

      const hasOwnerMember = db.storeMembers.some(
        (m) => m.storeId === newStore.id && m.userId === actor.id
      );
      if (!hasOwnerMember) {
        db.storeMembers.unshift({
          id: `sm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          storeId: newStore.id,
          userId: actor.id,
          userName: actor.name,
          userPhone: actor.phone,
          storeRole: 'owner',
          permissions: [
            'view_business_overview',
            'pos_sale',
            'manage_inventory',
            'adjust_stock',
            'manage_sales_invoices',
            'manage_purchase_invoices',
            'return_credit_note',
            'manage_stocktake',
            'manage_contacts',
            'view_financial_reports',
            'manage_store_accounting',
            'manage_expenses',
            'manage_offers',
            'manage_wholesale',
            'manage_store_settings',
            'manage_store_categories',
            'manage_store_staff',
            'import_export_data',
          ],
          active: true,
          addedByUserId: actor.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      appendAudit(
        actor.name,
        actor.role,
        `إنشاء متجر جديد: ${newStore.name} (${typePreset.labelAr})`,
        newStore.id,
        'info'
      );
      saveDb();
      res.status(201).json({ store: newStore });
    });
  });

  // Merchant/Craftsman or Admin: Update Store Info
  app.patch('/api/stores/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const store = db.stores.find((s) => s.id === req.params.id);
      if (!store) {
        res.status(404).json({ error: 'المتجر غير موجود.' });
        return;
      }
      const allowed =
        store.ownerId === actor.id || hasPermission(actor, 'manage_catalog');
      if (!allowed) {
        res.status(403).json({ error: 'غير مصرح بتعديل بيانات هذا المتجر.' });
        return;
      }
      const {
        name,
        description,
        image,
        coverImage,
        tagline,
        storeType,
        displayTheme,
        displayLayout,
        vendorType,
        category,
        subCategory,
        categoryId,
        subCategoryId,
        governorate,
        district,
        deliveryMinutes,
        isOpen,
        verified,
        commissionOverridePercent,
        craftSpecialty,
        experienceYears,
        warrantyDays,
        workingHours,
        emergencyService,
        baseInspectionFee,
        portfolioImages,
        businessSettings,
        address,
        lat,
        lng,
        locationLabel,
      } = req.body as Partial<StoreVendor>;

      if (name && name.trim().length >= 2) store.name = name.trim();
      if (description !== undefined) store.description = description.trim();
      if (typeof image === 'string') {
        const extImg = externalizeMediaFieldToDisk(image, resolvedMediaDir, 'image');
        const safeImg = sanitizeSafeMediaUrl(extImg || image, '');
        if (image.trim().length > 0 && !safeImg && !isValidImagePayload(image)) {
          res.status(400).json({
            error: 'صيغة أو حجم صورة المتجر غير صالح. اختر صورة صالحة أو رابطاً آمناً.',
          });
          return;
        }
        if (safeImg || extImg) {
          store.image = safeImg || extImg || store.image;
        }
      }
      if (typeof coverImage === 'string') {
        const extCover = externalizeMediaFieldToDisk(
          coverImage,
          resolvedMediaDir,
          'image'
        );
        const safeCover = sanitizeSafeMediaUrl(extCover || coverImage, '');
        if (
          coverImage.trim().length > 0 &&
          !safeCover &&
          !isValidImagePayload(coverImage)
        ) {
          res.status(400).json({
            error:
              'صيغة أو حجم صورة غلاف المتجر غير صالح. اختر صورة صالحة أو رابطاً آمناً.',
          });
          return;
        }
        store.coverImage = safeCover || extCover || undefined;
      }
      if (
        storeType !== undefined ||
        displayTheme !== undefined ||
        displayLayout !== undefined ||
        tagline !== undefined
      ) {
        const nextStyle = sanitizeStoreStyleInput({
          storeType: storeType !== undefined ? storeType : store.storeType,
          displayTheme:
            displayTheme !== undefined ? displayTheme : store.displayTheme,
          displayLayout:
            displayLayout !== undefined ? displayLayout : store.displayLayout,
          tagline: tagline !== undefined ? tagline : store.tagline,
          vendorType:
            vendorType === 'craftsman' || vendorType === 'store'
              ? vendorType
              : store.vendorType,
        });
        if (storeType !== undefined) store.storeType = nextStyle.storeType;
        if (displayTheme !== undefined) store.displayTheme = nextStyle.displayTheme;
        if (displayLayout !== undefined) {
          store.displayLayout = nextStyle.displayLayout;
        }
        if (tagline !== undefined) store.tagline = nextStyle.tagline;
      }
      if (
        category !== undefined ||
        subCategory !== undefined ||
        categoryId !== undefined ||
        subCategoryId !== undefined
      ) {
        const hydrated = hydrateItemCategories(db.categories, {
          category: category !== undefined ? category : store.category,
          subCategory: subCategory !== undefined ? subCategory : store.subCategory,
          categoryId: categoryId !== undefined ? categoryId : store.categoryId,
          subCategoryId:
            subCategoryId !== undefined ? subCategoryId : store.subCategoryId,
        });
        store.category = hydrated.category;
        store.subCategory = hydrated.subCategory;
        store.categoryId = hydrated.categoryId;
        store.subCategoryId = hydrated.subCategoryId;
      }
      if (governorate) store.governorate = governorate;
      if (district) store.district = district;
      if (address !== undefined) {
        store.address = sanitizeRegistrationText(address, 200) || undefined;
      }
      if (lat === null || lng === null) {
        delete store.lat;
        delete store.lng;
        delete store.locationPinnedAt;
      } else if (lat !== undefined || lng !== undefined) {
        const coords = normalizeGeoCoords(lat, lng);
        if (coords) {
          store.lat = coords.lat;
          store.lng = coords.lng;
          store.locationPinnedAt = new Date().toISOString();
        }
      }
      if (locationLabel !== undefined) {
        store.locationLabel = sanitizeRegistrationText(locationLabel, 140) || undefined;
      }
      if (typeof deliveryMinutes === 'number') {
        store.deliveryMinutes = Math.max(10, Math.round(deliveryMinutes));
      }
      const wasOpen = store.isOpen;
      if (typeof isOpen === 'boolean') store.isOpen = isOpen;
      if (
        typeof verified === 'boolean' &&
        hasPermission(actor, 'manage_catalog')
      ) {
        store.verified = verified;
      }
      if (
        commissionOverridePercent !== undefined &&
        hasPermission(actor, 'manage_commissions')
      ) {
        store.commissionOverridePercent = commissionOverridePercent;
      }
      if (craftSpecialty !== undefined) {
        store.craftSpecialty = craftSpecialty.trim();
      }
      if (typeof experienceYears === 'number') {
        store.experienceYears = Math.max(0, Math.round(experienceYears));
      }
      if (typeof warrantyDays === 'number') {
        store.warrantyDays = Math.max(0, Math.round(warrantyDays));
      }
      if (workingHours !== undefined) {
        store.workingHours = workingHours.trim();
      }
      if (typeof emergencyService === 'boolean') {
        store.emergencyService = emergencyService;
      }
      if (typeof baseInspectionFee === 'number') {
        store.baseInspectionFee = Math.max(0, Math.round(baseInspectionFee));
      }
      if (Array.isArray(portfolioImages)) {
        store.portfolioImages = portfolioImages
          .filter((img): img is string => typeof img === 'string' && img.trim().length > 0)
          .slice(0, 8);
      }
      if (businessSettings && typeof businessSettings === 'object') {
        const curr = store.businessSettings || {
          ...DEFAULT_STORE_BUSINESS_SETTINGS,
        };
        store.businessSettings = {
          ...curr,
          whatsappGroupName:
            businessSettings.whatsappGroupName !== undefined
              ? businessSettings.whatsappGroupName.trim().slice(0, 120) || undefined
              : curr.whatsappGroupName,
          whatsappGroupInviteUrl:
            businessSettings.whatsappGroupInviteUrl !== undefined
              ? sanitizeWhatsAppGroupUrl(businessSettings.whatsappGroupInviteUrl)
              : curr.whatsappGroupInviteUrl,
        };
      }

      appendAudit(
        actor.name,
        actor.role,
        `تحديث بيانات المتجر: ${store.name}`,
        store.id,
        'info'
      );
      if (!wasOpen && store.isOpen) {
        dispatchPlatformNotification({
          section: 'storefront',
          eventType: 'price_update',
          kind: 'store:updated',
          title: `متجر ${store.name} مفتوح الآن`,
          body: `أصبح متجر ${store.name} متاحاً الآن لاستقبال الطلبات في ${store.governorate}.`,
          entityType: 'store',
          entityId: store.id,
          storeId: store.id,
          actorUserId: actor.id,
        });
      } else {
        dispatchPlatformNotification({
          section: 'storefront',
          eventType: 'price_update',
          kind: 'store:updated',
          title: `تحديث جديد في متجر ${store.name}`,
          body: `تم تحديث بيانات أو خدمات متجر ${store.name}.`,
          entityType: 'store',
          entityId: store.id,
          storeId: store.id,
          actorUserId: actor.id,
        });
      }
      saveDb();
      res.json({ store });
    });
  });

  // Barcode Lookup
  app.get('/api/barcodes/:code', (req, res) => {
    const cleanCode = normalizeBarcode(req.params.code);
    if (!cleanCode) {
      res.status(400).json({ error: 'يرجى إدخال رقم باركود صحيح.' });
      return;
    }
    const found = lookupBarcodeInCatalog(
      cleanCode,
      db.barcodeCatalog,
      db.products
    );
    if (!found) {
      res.status(404).json({
        found: false,
        error:
          'هذا الباركود غير مسجل بعد في قاعدة البيانات — يمكنك إدخال بياناته وحفظه.',
      });
      return;
    }
    res.json({ found: true, item: found });
  });

  // Merchant/Craftsman: Add Product
  app.post('/api/products', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const isAdminPre =
      actor.role === 'admin' || hasPermission(actor, 'manage_catalog');
    if (!isAdminPre) {
      const restriction = isUserPostingRestricted(actor);
      if (restriction.restricted) {
        res.status(403).json({ error: restriction.message });
        return;
      }
    }

    const preBody = req.body as Partial<ProductItem>;
    const preStore = db.stores.find((s) => s.id === preBody.storeId);
    if (!preStore) {
      res.status(404).json({ error: 'المتجر غير موجود.' });
      return;
    }
    const allowedPre =
      preStore.ownerId === actor.id || hasPermission(actor, 'manage_catalog');
    if (!allowedPre) {
      res.status(403).json({ error: 'غير مصرح بإضافة منتجات لهذا المتجر.' });
      return;
    }
    if (!preBody.title || !preBody.price || preBody.price <= 0) {
      res.status(400).json({
        error: 'يرجى إدخال اسم المنتج/الخدمة والسعر الصحيح.',
      });
      return;
    }
    if (
      typeof preBody.image === 'string' &&
      preBody.image.trim().length > 0 &&
      !isValidImagePayload(preBody.image)
    ) {
      res.status(400).json({
        error: 'صيغة أو حجم الصورة غير صالح. اختر صورة JPG/PNG/WebP أو رابطاً آمناً.',
      });
      return;
    }
    if (
      typeof preBody.videoUrl === 'string' &&
      preBody.videoUrl.trim().length > 0 &&
      !isValidVideoPayload(preBody.videoUrl)
    ) {
      res.status(400).json({
        error: 'صيغة أو رابط الفيديو غير صالح. ارفع فيديو MP4/WebM (حتى 12 ميجابايت) أو ألصق رابط https.',
      });
      return;
    }

    const screening = await screenPublishedContent({
      targetType: 'product',
      title: preBody.title || '',
      description: preBody.description || '',
      price: Number(preBody.price || 0),
      category: preBody.category || preStore.category,
      image: preBody.image,
      settings: db.config.moderationSettings,
      isVerifiedPublisher: Boolean(preStore.verified || actor.whatsappVerified),
    });

    if (screening.decision === 'reject') {
      appendAudit(
        actor.name,
        actor.role,
        `منع إضافة منتج مخالف: ${String(preBody.title || '').slice(0, 60)} (${screening.reason})`,
        preStore.id,
        'warning'
      );
      saveDb();
      res.status(400).json({
        error: screening.reason,
        moderationFlags: screening.flags,
      });
      return;
    }

    await withDbLock(() => {
      const {
        storeId,
        barcode,
        sku,
        title,
        description,
        price,
        purchasePrice,
        unitLabel,
        baseUnit,
        unitConversions,
        variants,
        stockQty,
        minStock,
        supplierId,
        trackInventory,
        category,
        subCategory,
        categoryId,
        subCategoryId,
        image,
        videoUrl,
        isService,
        estimatedDurationMinutes,
        warrantyIncluded,
      } = preBody;
      const store = db.stores.find((s) => s.id === storeId);
      if (!store) {
        res.status(404).json({ error: 'المتجر غير موجود.' });
        return;
      }
      const allowed =
        store.ownerId === actor.id || hasPermission(actor, 'manage_catalog');
      if (!allowed) {
        res.status(403).json({ error: 'غير مصرح بإضافة منتجات لهذا المتجر.' });
        return;
      }
      if (!title || !price || price <= 0) {
        res.status(400).json({
          error: 'يرجى إدخال اسم المنتج/الخدمة والسعر الصحيح.',
        });
        return;
      }
      if (
        detectDuplicateTitleInList(
          title,
          db.products.filter((p) => p.storeId === store.id).map((p) => p.title)
        )
      ) {
        res.status(409).json({
          error: 'يوجد منتج بنفس الاسم مسجل مسبقاً في هذا المتجر.',
        });
        return;
      }
      const cleanBarcode = normalizeBarcode(barcode);
      const resolvedImage =
        (typeof image === 'string' && image.trim().length > 0
          ? externalizeMediaFieldToDisk(image, resolvedMediaDir, 'image')
          : undefined) || store.image;
      const resolvedVideoUrl =
        typeof videoUrl === 'string' && videoUrl.trim().length > 0
          ? externalizeMediaFieldToDisk(videoUrl, resolvedMediaDir, 'video')
          : undefined;

      const hydratedCat = hydrateItemCategories(db.categories, {
        category: category || store.category,
        subCategory: subCategory ?? store.subCategory,
        categoryId: categoryId ?? store.categoryId,
        subCategoryId: subCategoryId ?? store.subCategoryId,
      });

      const isSvc = Boolean(isService ?? store.vendorType === 'craftsman');
      const shouldTrack =
        typeof trackInventory === 'boolean' ? trackInventory : !isSvc;
      const resolvedBaseUnit = (
        baseUnit ||
        unitLabel ||
        (isSvc ? 'خدمة' : 'قطعة')
      ).trim();
      const initialStock = isSvc
        ? 0
        : typeof stockQty === 'number' && Number.isFinite(stockQty)
          ? Math.max(0, Math.round(stockQty))
          : 100;

      const priceCheck = validateMoneyAmount(price, {
        min: 1,
        max: 100_000_000,
        integer: true,
        label: 'سعر المنتج',
      });
      if (!priceCheck.valid) {
        res.status(400).json({ error: priceCheck.error });
        return;
      }
      const nowIso = new Date().toISOString();
      const requiresReview = screening.decision === 'review';
      const product: ProductItem = {
        id: `prod-${Date.now()}`,
        storeId: store.id,
        barcode: cleanBarcode || undefined,
        sku: sku?.trim() || undefined,
        title: title.trim(),
        description: (description || 'منتج موثوق بضمان منصة كنز اليمن.').trim(),
        price: priceCheck.value,
        purchasePrice:
          typeof purchasePrice === 'number' && purchasePrice >= 0
            ? Math.round(purchasePrice)
            : undefined,
        unitLabel: unitLabel || resolvedBaseUnit,
        baseUnit: resolvedBaseUnit,
        unitConversions: Array.isArray(unitConversions) ? unitConversions : undefined,
        variants: Array.isArray(variants)
          ? (() => {
              const normalized = normalizeProductVariants(variants, priceCheck.value).map(
                (v) => ({
                  ...v,
                  image: v.image
                    ? externalizeMediaFieldToDisk(
                        v.image,
                        resolvedMediaDir,
                        'image'
                      ) || v.image
                    : undefined,
                })
              );
              return normalized.length > 0 ? normalized : undefined;
            })()
          : undefined,
        stockQty: initialStock,
        minStock:
          typeof minStock === 'number' && minStock >= 0
            ? Math.round(minStock)
            : store.businessSettings?.lowStockThresholdDefault ?? 5,
        supplierId: supplierId?.trim() || undefined,
        trackInventory: shouldTrack,
        category: hydratedCat.category,
        subCategory: hydratedCat.subCategory,
        categoryId: hydratedCat.categoryId,
        subCategoryId: hydratedCat.subCategoryId,
        image: resolvedImage,
        videoUrl: resolvedVideoUrl,
        inStock: isSvc || !shouldTrack ? true : initialStock > 0,
        isService: isSvc,
        estimatedDurationMinutes:
          typeof estimatedDurationMinutes === 'number'
            ? Math.max(15, Math.round(estimatedDurationMinutes))
            : undefined,
        warrantyIncluded:
          typeof warrantyIncluded === 'boolean' ? warrantyIncluded : undefined,
        sortOrder:
          typeof preBody.sortOrder === 'number' && Number.isFinite(preBody.sortOrder)
            ? Math.max(0, Math.round(preBody.sortOrder))
            : db.products.filter((p) => p.storeId === store.id).length + 1,
        isFeatured: Boolean(preBody.isFeatured),
        moderationStatus: screening.moderationStatus,
        moderationReason: requiresReview ? screening.reason : undefined,
        moderationFlags: screening.flags.length ? screening.flags : undefined,
        reportsCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.products.unshift(product);

      if (shouldTrack && !isSvc && initialStock > 0) {
        db.stockMovements.unshift({
          id: `stk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          storeId: store.id,
          productId: product.id,
          productTitle: product.title,
          movementType: 'adjustment',
          qtyDelta: initialStock,
          qtyBefore: 0,
          qtyAfter: initialStock,
          unitName: resolvedBaseUnit,
          unitQty: initialStock,
          conversionFactor: 1,
          referenceType: 'manual',
          reason: 'رصيد افتتاحي عند إضافة الصنف',
          createdByUserId: actor.id,
          createdByName: actor.name,
          createdAt: nowIso,
        });
      }

      if (cleanBarcode) {
        db.barcodeCatalog = upsertBarcodeCatalogItem(db.barcodeCatalog, {
          barcode: cleanBarcode,
          title: product.title,
          description: product.description,
          defaultPrice: product.price,
          unitLabel: product.baseUnit || product.unitLabel,
          category: product.category,
          subCategory: product.subCategory,
          categoryId: product.categoryId,
          subCategoryId: product.subCategoryId,
          image: product.image,
          videoUrl: product.videoUrl,
        });
      }

      if (requiresReview) {
        const adminIds = db.users
          .filter(
            (u) =>
              u.accountStatus === 'active' &&
              (u.role === 'admin' || hasPermission(u, 'manage_catalog'))
          )
          .map((u) => u.id);
        if (adminIds.length > 0) {
          dispatchPlatformNotification({
            section: 'admin',
            eventType: 'system_alert',
            kind: 'system:alert',
            title: `منتج بانتظار المراجعة: ${product.title}`,
            body: `${store.name}: ${screening.reason}`,
            entityType: 'product',
            entityId: product.id,
            storeId: store.id,
            productId: product.id,
            targetUserIds: adminIds,
            allowSelf: false,
          });
        }
      } else {
        dispatchPlatformNotification({
          section: 'storefront',
          eventType: 'new_product',
          kind: 'product:created',
          title: `منتج جديد من ${store.name}`,
          body: `تمت إضافة "${product.title}" بسعر ${product.price.toLocaleString()} ر.ي.`,
          entityType: 'product',
          entityId: product.id,
          storeId: store.id,
          productId: product.id,
          actorUserId: actor.id,
          broadcastToSubscribers: true,
        });
      }

      saveDb();
      res.status(201).json({
        product,
        barcodeCatalog: db.barcodeCatalog,
        requiresReview,
        moderationMessage: requiresReview ? screening.reason : undefined,
      });
    });
  });

  // Merchant/Admin: Upload Image/Video File to local shareable /api/media/generated/* storage
  app.post('/api/media/upload', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const { dataUrl } = (req.body || {}) as { dataUrl?: unknown };
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
      res.status(400).json({ error: 'بيانات الملف المرفوع غير صالحة.' });
      return;
    }

    const isImage = isValidImagePayload(dataUrl);
    const isVideo = !isImage && isValidVideoPayload(dataUrl);
    if (!isImage && !isVideo) {
      res.status(400).json({
        error: 'يسمح برفع صور (JPG/PNG/WebP حتى 3.5MB) أو فيديو (MP4/WebM/MOV حتى 12MB) فقط.',
      });
      return;
    }

    const headerMatch = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl.trim());
    if (!headerMatch) {
      res.status(400).json({ error: 'صيغة الترميز Base64 غير صالحة.' });
      return;
    }

    const mime = headerMatch[1].toLowerCase();
    const buf = Buffer.from(headerMatch[2].replace(/\s+/g, ''), 'base64');
    const maxBytes = isVideo ? 12 * 1024 * 1024 : 3_500_000;
    if (buf.length === 0 || buf.length > maxBytes) {
      res.status(400).json({
        error: isVideo
          ? 'حجم الفيديو يتجاوز الحد الأقصى (12 ميجابايت).'
          : 'حجم الصورة يتجاوز الحد الأقصى (3.5 ميجابايت).',
      });
      return;
    }

    const resolvedMediaDir = path.resolve(
      options.mediaDir || path.resolve(process.cwd(), 'data', 'generated-media')
    );
    if (!fs.existsSync(resolvedMediaDir)) {
      fs.mkdirSync(resolvedMediaDir, { recursive: true });
    }
    const ext = extensionFromMimeType(mime);
    const prefix = isVideo ? 'vid' : 'img';
    const filename = `${prefix}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const targetPath = path.resolve(resolvedMediaDir, filename);
    if (!targetPath.startsWith(resolvedMediaDir + path.sep)) {
      res.status(400).json({ error: 'مسار حفظ الوسائط غير صالح.' });
      return;
    }

    const tmpPath = `${targetPath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, buf);
    fs.renameSync(tmpPath, targetPath);

    res.status(201).json({
      url: `/api/media/generated/${filename}`,
      filename,
      mimeType: mimeTypeFromFilename(filename),
      sizeBytes: buf.length,
    });
  });

  // Merchant/Store Manager: Batch Import Products & Promo Ads from WhatsApp Group
  app.post('/api/stores/:storeId/whatsapp-import', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    if (actor.role !== 'admin' && !hasPermission(actor, 'manage_catalog')) {
      const restriction = isUserPostingRestricted(actor);
      if (restriction.restricted) {
        res.status(403).json({ error: restriction.message });
        return;
      }
    }

    await withDbLock(async () => {
      const store = db.stores.find((s) => s.id === req.params.storeId);
      if (!store) {
        res.status(404).json({ error: 'المتجر غير موجود.' });
        return;
      }
      const member = db.storeMembers.find(
        (m) => m.storeId === store.id && m.userId === actor.id && m.active
      );
      const allowed =
        store.ownerId === actor.id ||
        hasPermission(actor, 'manage_catalog') ||
        (member && hasStorePermission(member, 'manage_inventory'));
      if (!allowed) {
        res.status(403).json({
          error: 'غير مصرح باستيراد المنتجات والعروض لهذا المتجر.',
        });
        return;
      }

      const {
        items,
        whatsappGroupName,
        whatsappGroupInviteUrl,
      } = (req.body || {}) as {
        items?: Array<{
          title?: string;
          description?: string;
          price?: number;
          offerPrice?: number;
          unitLabel?: string;
          barcode?: string;
          categoryId?: string;
          subCategoryId?: string;
          image?: string;
          videoUrl?: string;
          stockQty?: number;
          createOffer?: boolean;
          offerTitle?: string;
          offerMaxQuantity?: number;
          offerHours?: number;
          publishOfferNow?: boolean;
        }>;
        whatsappGroupName?: string;
        whatsappGroupInviteUrl?: string;
      };

      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'أضف منتجاً أو إعلاناً واحداً على الأقل للاستيراد.' });
        return;
      }
      if (items.length > 50) {
        res.status(400).json({ error: 'الحد الأقصى للاستيراد في الدفعة الواحدة هو 50 صنفاً.' });
        return;
      }

      if (whatsappGroupName !== undefined || whatsappGroupInviteUrl !== undefined) {
        const curr = store.businessSettings || {
          ...DEFAULT_STORE_BUSINESS_SETTINGS,
        };
        store.businessSettings = {
          ...curr,
          whatsappGroupName:
            whatsappGroupName !== undefined
              ? whatsappGroupName.trim().slice(0, 120) || undefined
              : curr.whatsappGroupName,
          whatsappGroupInviteUrl:
            whatsappGroupInviteUrl !== undefined
              ? sanitizeWhatsAppGroupUrl(whatsappGroupInviteUrl)
              : curr.whatsappGroupInviteUrl,
        };
      }

      const createdProducts: ProductItem[] = [];
      const createdOffers: BusinessOffer[] = [];
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      const preScreenings: ContentModerationResult[] = [];
      for (let i = 0; i < items.length; i += 1) {
        const raw = items[i];
        const cleanTitle = sanitizePlainText(raw.title || '', 140);
        const priceCheck = validateMoneyAmount(raw.price, {
          min: 1,
          max: 100_000_000,
          integer: true,
          label: `سعر الصنف #${i + 1}`,
        });
        if (!cleanTitle) {
          res.status(400).json({
            error: `يرجى إدخال اسم الصنف رقم ${i + 1}.`,
          });
          return;
        }
        if (!priceCheck.valid) {
          res.status(400).json({
            error: priceCheck.error,
          });
          return;
        }
        if (typeof raw.image === 'string' && raw.image.trim().length > 0 && !isValidImagePayload(raw.image)) {
          res.status(400).json({
            error: `صيغة صورة الصنف "${cleanTitle}" غير صالحة.`,
          });
          return;
        }
        if (typeof raw.videoUrl === 'string' && raw.videoUrl.trim().length > 0 && !isValidVideoPayload(raw.videoUrl)) {
          res.status(400).json({
            error: `صيغة أو رابط فيديو الصنف "${cleanTitle}" غير صالح.`,
          });
          return;
        }

        const itemScreen = await screenPublishedContent({
          targetType: 'product',
          title: cleanTitle,
          description: sanitizePlainText(raw.description || cleanTitle, 3000) || cleanTitle,
          price: priceCheck.value,
          category: store.category,
          image: raw.image,
          settings: db.config.moderationSettings,
          isVerifiedPublisher: Boolean(store.verified || actor.whatsappVerified),
          useAiWhenAvailable: false,
        });
        if (itemScreen.decision === 'reject') {
          res.status(400).json({
            error: `تم رفض الصنف رقم ${i + 1} ("${cleanTitle}"): ${itemScreen.reason}`,
            moderationFlags: itemScreen.flags,
          });
          return;
        }
        preScreenings.push(itemScreen);
      }

      for (let i = 0; i < items.length; i += 1) {
        const raw = items[i];
        const itemScreen = preScreenings[i];
        const cleanTitle = sanitizePlainText(raw.title || '', 140);
        const priceCheck = validateMoneyAmount(raw.price, {
          min: 1,
          max: 100_000_000,
          integer: true,
          label: `سعر الصنف #${i + 1}`,
        });
        if (!priceCheck.valid) continue;

        const isSvc = store.vendorType === 'craftsman';
        const cleanBaseUnit = sanitizePlainText(raw.unitLabel || (isSvc ? 'خدمة' : 'قطعة'), 40) || 'قطعة';
        const offerQty = Math.max(1, Math.round(Number(raw.offerMaxQuantity) || 20));
        const desiredStock =
          typeof raw.stockQty === 'number' && Number.isFinite(raw.stockQty)
            ? Math.max(0, Math.round(raw.stockQty))
            : raw.createOffer
              ? Math.max(offerQty, 25)
              : 25;
        const cleanBarcode = normalizeBarcode(raw.barcode);
        const hydratedCat = hydrateItemCategories(db.categories, {
          category: store.category,
          subCategory: store.subCategory,
          categoryId: raw.categoryId || store.categoryId,
          subCategoryId: raw.subCategoryId || store.subCategoryId,
        });

        const product: ProductItem = {
          id: `prod-${nowMs}-${i}-${Math.floor(Math.random() * 1000)}`,
          storeId: store.id,
          barcode: cleanBarcode || undefined,
          title: cleanTitle,
          description: sanitizePlainText(raw.description || cleanTitle, 3000) || cleanTitle,
          price: priceCheck.value,
          unitLabel: cleanBaseUnit,
          baseUnit: cleanBaseUnit,
          stockQty: isSvc ? 0 : desiredStock,
          minStock: store.businessSettings?.lowStockThresholdDefault ?? 5,
          trackInventory: !isSvc,
          category: hydratedCat.category,
          subCategory: hydratedCat.subCategory,
          categoryId: hydratedCat.categoryId,
          subCategoryId: hydratedCat.subCategoryId,
          image: raw.image?.trim() || store.image,
          videoUrl: raw.videoUrl?.trim() || undefined,
          inStock: isSvc ? true : desiredStock > 0,
          isService: isSvc,
          moderationStatus: itemScreen.moderationStatus,
          moderationReason:
            itemScreen.decision === 'review' ? itemScreen.reason : undefined,
          moderationFlags: itemScreen.flags.length ? itemScreen.flags : undefined,
          reportsCount: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        db.products.unshift(product);
        createdProducts.push(product);

        if (!isSvc && desiredStock > 0) {
          db.stockMovements.unshift({
            id: `stk-${nowMs}-${i}-${Math.floor(Math.random() * 1000)}`,
            storeId: store.id,
            productId: product.id,
            productTitle: product.title,
            movementType: 'adjustment',
            qtyDelta: desiredStock,
            qtyBefore: 0,
            qtyAfter: desiredStock,
            unitName: cleanBaseUnit,
            unitQty: desiredStock,
            conversionFactor: 1,
            referenceType: 'manual',
            reason: 'استيراد من مجموعة واتساب المتجر',
            createdByUserId: actor.id,
            createdByName: actor.name,
            createdAt: nowIso,
          });
        }

        if (cleanBarcode) {
          db.barcodeCatalog = upsertBarcodeCatalogItem(db.barcodeCatalog, {
            barcode: cleanBarcode,
            title: product.title,
            description: product.description,
            defaultPrice: product.price,
            unitLabel: product.baseUnit || product.unitLabel,
            category: product.category,
            subCategory: product.subCategory,
            categoryId: product.categoryId,
            subCategoryId: product.subCategoryId,
            image: product.image,
            videoUrl: product.videoUrl,
          });
        }

        const cleanOfferPrice = Math.round(Number(raw.offerPrice) || 0);
        if (
          raw.createOffer &&
          !isSvc &&
          cleanOfferPrice > 0 &&
          cleanOfferPrice < product.price
        ) {
          const durationHours = Math.max(1, Math.min(24 * 60, Math.round(Number(raw.offerHours) || 168)));
          const publishOfferNow = raw.publishOfferNow !== false;
          const offer: BusinessOffer = {
            id: `boff-${nowMs}-${i}-${Math.floor(Math.random() * 1000)}`,
            storeId: store.id,
            productId: product.id,
            productTitle: product.title,
            title:
              sanitizePlainText(raw.offerTitle || `عرض ${product.title}`, 140) ||
              `عرض ${product.title}`,
            description: product.description,
            offerPrice: cleanOfferPrice,
            originalPrice: product.price,
            maxQuantity: Math.min(desiredStock, offerQty),
            soldQuantity: 0,
            startsAt: nowIso,
            endsAt: new Date(nowMs + durationHours * 3600_000).toISOString(),
            status: publishOfferNow ? 'active' : 'draft',
            publishedToStorefront: publishOfferNow,
            createdByUserId: actor.id,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          offer.status = evaluateOfferEffectiveStatus(offer, product);
          db.businessOffers.unshift(offer);
          createdOffers.push(offer);
        }
      }

      appendAudit(
        actor.name,
        actor.role,
        `استيراد ${createdProducts.length} صنف و${createdOffers.length} إعلان/عرض من مجموعة واتساب`,
        store.id,
        'info'
      );

      dispatchPlatformNotification({
        section: 'storefront',
        eventType: createdOffers.length > 0 ? 'offer_discount' : 'new_product',
        kind: createdOffers.length > 0 ? 'offer:created' : 'product:created',
        title: `تحديث تشكيلة ${store.name}`,
        body: `تمت إضافة ${createdProducts.length} صنف${createdOffers.length > 0 ? ` و${createdOffers.length} عرض ترويجي` : ''} جديد من متجر ${store.name}.`,
        entityType: 'store',
        entityId: store.id,
        storeId: store.id,
        actorUserId: actor.id,
        broadcastToSubscribers: true,
      });

      saveDb();
      res.status(201).json({
        createdProducts,
        createdOffers,
        store,
        barcodeCatalog: db.barcodeCatalog,
      });
    });
  });

  // Merchant/Craftsman or Admin: Edit Product
  app.patch('/api/products/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const existingProd = db.products.find((p) => p.id === req.params.id);
    if (!existingProd) {
      res.status(404).json({ error: 'المنتج غير موجود.' });
      return;
    }
    const existingStore = db.stores.find((s) => s.id === existingProd.storeId);
    const isAdminOrCatalogPre = hasPermission(actor, 'manage_catalog');
    const allowedPre =
      existingStore?.ownerId === actor.id || isAdminOrCatalogPre;
    if (!allowedPre) {
      res.status(403).json({ error: 'غير مصرح بتعديل هذا الصنف.' });
      return;
    }
    if (!isAdminOrCatalogPre) {
      const restriction = isUserPostingRestricted(actor);
      if (restriction.restricted) {
        res.status(403).json({ error: restriction.message });
        return;
      }
    }

    const bodyRecordPre = req.body as Partial<ProductItem>;
    const editTouchesContent =
      typeof bodyRecordPre.title === 'string' ||
      typeof bodyRecordPre.description === 'string' ||
      typeof bodyRecordPre.price === 'number' ||
      typeof bodyRecordPre.image === 'string';

    const editScreening =
      !isAdminOrCatalogPre && editTouchesContent
        ? await screenPublishedContent({
            targetType: 'product',
            title: bodyRecordPre.title ?? existingProd.title,
            description: bodyRecordPre.description ?? existingProd.description,
            price:
              typeof bodyRecordPre.price === 'number'
                ? bodyRecordPre.price
                : existingProd.price,
            category: bodyRecordPre.category ?? existingProd.category,
            image: bodyRecordPre.image ?? existingProd.image,
            settings: db.config.moderationSettings,
            isVerifiedPublisher: Boolean(
              existingStore?.verified || actor.whatsappVerified
            ),
          })
        : null;

    if (editScreening && editScreening.decision === 'reject') {
      res.status(400).json({
        error: editScreening.reason,
        moderationFlags: editScreening.flags,
      });
      return;
    }

    await withDbLock(() => {
      const product = db.products.find((p) => p.id === req.params.id);
      if (!product) {
        res.status(404).json({ error: 'المنتج غير موجود.' });
        return;
      }
      const store = db.stores.find((s) => s.id === product.storeId);
      const allowed =
        store?.ownerId === actor.id || hasPermission(actor, 'manage_catalog');
      if (!allowed) {
        res.status(403).json({ error: 'غير مصرح بتعديل هذا الصنف.' });
        return;
      }
      const bodyRecord = bodyRecordPre;
      if (bodyRecord.stockQty !== undefined) {
        res.status(400).json({
          error: 'يُمنع تعديل رصيد المخزون مباشرة؛ استخدم حركات المخزون أو جلسة الجرد.',
        });
        return;
      }
      const {
        title,
        description,
        price,
        purchasePrice,
        sku,
        minStock,
        supplierId,
        unitLabel,
        baseUnit,
        unitConversions,
        variants,
        inStock,
        barcode,
        image,
        videoUrl,
        category,
        subCategory,
        categoryId,
        subCategoryId,
        estimatedDurationMinutes,
        warrantyIncluded,
      } = bodyRecord;
      if (typeof image === 'string' && image.trim().length > 0 && !isValidImagePayload(image)) {
        res.status(400).json({
          error: 'صيغة أو حجم الصورة غير صالح. اختر صورة JPG/PNG/WebP أو رابطاً آمناً.',
        });
        return;
      }
      if (typeof videoUrl === 'string' && videoUrl.trim().length > 0 && !isValidVideoPayload(videoUrl)) {
        res.status(400).json({
          error: 'صيغة أو رابط الفيديو غير صالح. ارفع فيديو MP4/WebM (حتى 12 ميجابايت) أو ألصق رابط https.',
        });
        return;
      }
      const previousPrice = product.price;
      const previousInStock = product.inStock;
      if (title && title.trim()) product.title = title.trim();
      if (description !== undefined) product.description = description.trim();
      if (typeof price === 'number' && price > 0) product.price = Math.round(price);
      if (typeof purchasePrice === 'number' && purchasePrice >= 0) {
        product.purchasePrice = Math.round(purchasePrice);
      }
      if (sku !== undefined) product.sku = sku.trim() || undefined;
      if (typeof minStock === 'number' && minStock >= 0) {
        product.minStock = Math.round(minStock);
      }
      if (supplierId !== undefined) product.supplierId = supplierId.trim() || undefined;
      if (unitLabel) product.unitLabel = unitLabel.trim();
      if (baseUnit) product.baseUnit = baseUnit.trim();
      if (Array.isArray(unitConversions)) product.unitConversions = unitConversions;
      if (variants !== undefined) {
        const normalized = normalizeProductVariants(variants, product.price).map(
          (v) => ({
            ...v,
            image: v.image
              ? externalizeMediaFieldToDisk(v.image, resolvedMediaDir, 'image') ||
                v.image
              : undefined,
          })
        );
        product.variants = normalized.length > 0 ? normalized : undefined;
      }
      if (typeof inStock === 'boolean') product.inStock = inStock;
      if (typeof estimatedDurationMinutes === 'number') {
        product.estimatedDurationMinutes = Math.max(
          15,
          Math.round(estimatedDurationMinutes)
        );
      }
      if (typeof warrantyIncluded === 'boolean') {
        product.warrantyIncluded = warrantyIncluded;
      }
      if (
        typeof bodyRecord.sortOrder === 'number' &&
        Number.isFinite(bodyRecord.sortOrder)
      ) {
        product.sortOrder = Math.max(0, Math.round(bodyRecord.sortOrder));
      }
      if (typeof bodyRecord.isFeatured === 'boolean') {
        product.isFeatured = bodyRecord.isFeatured;
      }
      if (barcode !== undefined) {
        product.barcode = normalizeBarcode(barcode) || undefined;
      }
      if (image !== undefined) {
        const extImg =
          typeof image === 'string' && image.trim().length > 0
            ? externalizeMediaFieldToDisk(image, resolvedMediaDir, 'image')
            : undefined;
        product.image = extImg || store?.image || product.image;
      }
      if (videoUrl !== undefined) {
        product.videoUrl =
          typeof videoUrl === 'string' && videoUrl.trim().length > 0
            ? externalizeMediaFieldToDisk(videoUrl, resolvedMediaDir, 'video')
            : undefined;
      }
      if (
        category !== undefined ||
        subCategory !== undefined ||
        categoryId !== undefined ||
        subCategoryId !== undefined
      ) {
        const hydrated = hydrateItemCategories(db.categories, {
          category: category !== undefined ? category : product.category,
          subCategory:
            subCategory !== undefined ? subCategory : product.subCategory,
          categoryId: categoryId !== undefined ? categoryId : product.categoryId,
          subCategoryId:
            subCategoryId !== undefined ? subCategoryId : product.subCategoryId,
        });
        product.category = hydrated.category;
        product.subCategory = hydrated.subCategory;
        product.categoryId = hydrated.categoryId;
        product.subCategoryId = hydrated.subCategoryId;
      }

      if (editScreening && !isAdminOrCatalogPre) {
        product.moderationStatus = editScreening.moderationStatus;
        product.moderationReason =
          editScreening.decision === 'review' ? editScreening.reason : undefined;
        product.moderationFlags = editScreening.flags.length
          ? editScreening.flags
          : undefined;
      }
      product.updatedAt = new Date().toISOString();

      if (product.barcode) {
        db.barcodeCatalog = upsertBarcodeCatalogItem(db.barcodeCatalog, {
          barcode: product.barcode,
          title: product.title,
          description: product.description,
          defaultPrice: product.price,
          unitLabel: product.baseUnit || product.unitLabel,
          category: product.category,
          subCategory: product.subCategory,
          categoryId: product.categoryId,
          subCategoryId: product.subCategoryId,
          image: product.image,
          videoUrl: product.videoUrl,
        });
      }

      const priceChanged = product.price !== previousPrice;
      const restocked = !previousInStock && product.inStock;
      if (priceChanged || restocked) {
        dispatchPlatformNotification({
          section: 'storefront',
          eventType: 'price_update',
          kind: 'product:updated',
          title: restocked
            ? `توفر الصنف من جديد: ${product.title}`
            : `تحديث سعر: ${product.title}`,
          body: restocked
            ? `عادت السلعة "${product.title}" للتوفر في ${store?.name || 'المتجر'} بسعر ${product.price.toLocaleString()} ر.ي.`
            : `أصبح سعر "${product.title}" لدى ${store?.name || 'المتجر'} الآن ${product.price.toLocaleString()} ر.ي (بدلاً من ${previousPrice.toLocaleString()} ر.ي).`,
          entityType: 'product',
          entityId: product.id,
          storeId: product.storeId,
          productId: product.id,
          actorUserId: actor.id,
        });
      }
      saveDb();
      res.json({ product, barcodeCatalog: db.barcodeCatalog });
    });
  });

  // Merchant/Craftsman or Admin: Delete Product
  app.delete('/api/products/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const idx = db.products.findIndex((p) => p.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'المنتج غير موجود.' });
        return;
      }
      const product = db.products[idx];
      const store = db.stores.find((s) => s.id === product.storeId);
      const allowed =
        store?.ownerId === actor.id || hasPermission(actor, 'manage_catalog');
      if (!allowed) {
        res.status(403).json({ error: 'غير مصرح بحذف هذا الصنف.' });
        return;
      }
      db.products.splice(idx, 1);
      saveDb();
      res.json({ deleted: true });
    });
  });

  // Finance / Admin: Verify Pending Transaction (Idempotent + Atomically credits verified wallet_topup)
  app.patch('/api/transactions/:id/verify', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_finance_wallets');
    if (!actor) return;

    await withDbLock(() => {
      const tx = db.transactions.find((t) => t.id === req.params.id);
      if (!tx) {
        res.status(404).json({ error: 'المعاملة المالية غير موجودة.' });
        return;
      }
      if (tx.status === 'rejected') {
        res.status(400).json({ error: 'لا يمكن اعتماد معاملة مرفوضة مسبقاً.' });
        return;
      }
      if (tx.status !== 'pending') {
        res.status(400).json({ error: 'تم اعتماد هذه المعاملة المالية مسبقاً.' });
        return;
      }

      const now = new Date().toISOString();
      let creditedUser: PlatformUser | undefined;
      if (tx.txType === 'wallet_topup') {
        if (!Number.isFinite(tx.amount) || tx.amount <= 0) {
          res.status(400).json({ error: 'قيمة طلب الشحن غير صالحة.' });
          return;
        }
        const refCheck = validateRealTransferReference(tx.referenceCode);
        if (!refCheck.ok) {
          res.status(400).json({
            error: 'لا يمكن اعتماد طلب شحن بدون رقم حوالة مرجعي حقيقي.',
          });
          return;
        }
        const targetId = tx.targetUserId || tx.actorUserId;
        creditedUser = db.users.find((u) => u.id === targetId);
        if (!creditedUser) {
          res.status(404).json({ error: 'حساب المستفيد من الشحن غير موجود.' });
          return;
        }
        creditedUser.walletBalance = Math.round(
          creditedUser.walletBalance + tx.amount
        );
      } else if (tx.txType === 'customer_payment' && tx.orderId) {
        const ord = db.orders.find((o) => o.id === tx.orderId);
        if (!ord) {
          res.status(404).json({ error: 'الطلب المرتبط بهذه الحوالة غير موجود.' });
          return;
        }
        if (ord.status === 'cancelled' || ord.settlementStatus === 'refunded') {
          res.status(400).json({ error: 'لا يمكن اعتماد حوالة لطلب ملغي أو مسترد.' });
          return;
        }
        if (ord.paymentVerificationStatus === 'rejected') {
          res.status(400).json({ error: 'تم رفض التحقق من حوالة هذا الطلب مسبقاً.' });
          return;
        }
        if (ord.paymentVerificationStatus === 'pending_transfer_check') {
          const escRes = verifyIncomingEscrowPayment({
            order: ord,
            transactions: db.transactions,
            approved: true,
            verifiedByName: actor.name,
            now,
          });
          if (!escRes.ok) {
            res.status(400).json({ error: escRes.error });
            return;
          }
        }
      } else if (tx.txType === 'delivery_transfer' && tx.orderId) {
        const ord = db.orders.find((o) => o.id === tx.orderId);
        if (!ord) {
          res.status(404).json({ error: 'الطلب المرتبط بتحويل التوصيل غير موجود.' });
          return;
        }
        if (ord.status === 'cancelled' || ord.settlementStatus === 'refunded') {
          res.status(400).json({ error: 'لا يمكن اعتماد تسوية لطلب ملغي أو مسترد.' });
          return;
        }
        if (ord.settlementStatus === 'driver_remitted') {
          const dist = distributeDriverRemittedSettlement({
            order: ord,
            users: db.users,
            stores: db.stores,
            transactions: db.transactions,
            actorName: actor.name,
            now,
          });
          if (!dist.ok) {
            res.status(400).json({ error: dist.error || 'تعذر توزيع مستحقات التسوية.' });
            return;
          }
          if (dist.transactions.length > 0) {
            db.transactions.unshift(...dist.transactions);
          }
        }
      }

      tx.status = 'verified';
      appendAudit(
        actor.name,
        actor.role,
        `اعتماد ومطابقة الحوالة المالية ${tx.referenceCode}`,
        `${tx.amount} ر.ي`,
        'info'
      );
      saveDb();
      res.json({
        transaction: tx,
        creditedUser: creditedUser ? sanitizeUser(creditedUser) : undefined,
      });
    });
  });

  // Finance / Admin: Reject Pending Transaction & Refund Withdrawal Only
  app.patch('/api/transactions/:id/reject', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_finance_wallets');
    if (!actor) return;

    await withDbLock(() => {
      const tx = db.transactions.find((t) => t.id === req.params.id);
      if (!tx) {
        res.status(404).json({ error: 'المعاملة المالية غير موجودة.' });
        return;
      }
      if (tx.status !== 'pending') {
        res.status(400).json({
          error: 'يمكن رفض وإرجاع المعاملات المعلقة فقط.',
        });
        return;
      }

      const now = new Date().toISOString();
      if (tx.txType === 'customer_payment' && tx.orderId) {
        const ord = db.orders.find((o) => o.id === tx.orderId);
        if (ord && ord.status !== 'cancelled') {
          verifyIncomingEscrowPayment({
            order: ord,
            transactions: db.transactions,
            approved: false,
            verifiedByName: actor.name,
            now,
          });
          syncLinkedOrderLifecycle(ord, 'cancelled', now);
          restockCancelledOrder(ord, actor, 'رفض الحوالة من الدفتر المالي', now);
        }
      }

      tx.status = 'rejected';
      let refundedUser: PlatformUser | undefined;
      if (
        tx.txType === 'driver_settlement' ||
        tx.txType === 'merchant_payout'
      ) {
        refundedUser =
          db.users.find((u) => u.id === (tx.actorUserId || tx.targetUserId)) ||
          db.users.find((u) => tx.toUser.startsWith(u.name));
        if (refundedUser) {
          refundedUser.walletBalance = Math.round(
            refundedUser.walletBalance + tx.amount
          );
        }
      }

      appendAudit(
        actor.name,
        actor.role,
        tx.txType === 'wallet_topup'
          ? `رفض طلب شحن المحفظة ${tx.referenceCode}`
          : `رفض طلب السحب ${tx.referenceCode} وإرجاع ${tx.amount} ر.ي لمحفظة المستفيد`,
        tx.toUser,
        'warning'
      );
      saveDb();
      res.json({
        transaction: tx,
        refundedUser: refundedUser ? sanitizeUser(refundedUser) : undefined,
      });
    });
  });

  // Driver Online Toggle
  app.patch('/api/users/:id/online', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const user = db.users.find((u) => u.id === req.params.id);
      if (!user) {
        res.status(404).json({ error: 'المستخدم غير موجود.' });
        return;
      }
      if (actor.id !== user.id && !hasPermission(actor, 'edit_any_user')) {
        res.status(403).json({
          error: 'غير مصرح بتغيير حالة التوفر لهذا الحساب.',
        });
        return;
      }
      user.isOnline = Boolean(req.body?.isOnline);
      saveDb();
      res.json({ user: sanitizeUser(user) });
    });
  });

  // Craftsman Quotes: Create Custom Inspection / Quote Request
  app.post('/api/craft-quotes', async (req, res) => {
    const actor = enforcePermission(req, res, 'place_orders');
    if (!actor) return;

    await withDbLock(() => {
      const body = req.body as {
        storeId?: string;
        problemTitle?: string;
        problemDescription?: string;
        governorate?: string;
        district?: string;
        address?: string;
        urgency?: 'normal' | 'urgent' | 'emergency';
        preferredDate?: string;
        preferredSlot?: string;
      };
      const targetStore = db.stores.find((s) => s.id === body.storeId);
      const validation = validateCraftQuoteRequest(body, targetStore);
      if (!validation.valid || !targetStore) {
        res.status(400).json({ error: validation.error || 'بيانات طلب المعاينة غير مكتملة.' });
        return;
      }
      const now = new Date().toISOString();
      const newQuote: CraftQuote = {
        id: `qt-${Date.now()}`,
        customerId: actor.id,
        customerName: actor.name,
        customerPhone: actor.phone,
        craftsmanUserId: targetStore.ownerId,
        storeId: targetStore.id,
        storeName: targetStore.name,
        serviceCategory: targetStore.subCategory || targetStore.category,
        problemTitle: body.problemTitle!.trim(),
        problemDescription: body.problemDescription!.trim(),
        governorate: body.governorate!.trim(),
        district: body.district!.trim(),
        address: body.address!.trim(),
        preferredDate: body.preferredDate?.trim() || undefined,
        preferredSlot: body.preferredSlot?.trim() || undefined,
        urgency: body.urgency || 'normal',
        status: 'pending_quote',
        createdAt: now,
        updatedAt: now,
      };
      db.craftQuotes.unshift(newQuote);
      appendAudit(
        actor.name,
        actor.role,
        `طلب معاينة وتسعير مهني (${newQuote.problemTitle}) لدى ${targetStore.name}`,
        newQuote.id,
        'info'
      );
      dispatchPlatformNotification({
        section: 'craftsman',
        eventType: 'craft_quotes',
        kind: 'craft:quote',
        title: `طلب معاينة جديد: ${newQuote.problemTitle}`,
        body: `أرسل ${actor.name} طلب معاينة مهنية لمتجر ${targetStore.name} في ${newQuote.governorate}.`,
        entityType: 'craft_quote',
        entityId: newQuote.id,
        storeId: targetStore.id,
        actorUserId: actor.id,
        targetUserIds: [targetStore.ownerId],
      });
      saveDb();
      res.status(201).json({ quote: newQuote });
    });
  });

  // Craftsman Quotes: Craftsman Quotes Price / Updates Execution Status or Customer Cancels
  app.patch('/api/craft-quotes/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const quote = db.craftQuotes.find((q) => q.id === req.params.id);
      if (!quote) {
        res.status(404).json({ error: 'طلب المعاينة غير موجود.' });
        return;
      }
      const isAdmin =
        actor.role === 'admin' || hasPermission(actor, 'manage_catalog');
      const isCraftsmanOwner = quote.craftsmanUserId === actor.id;
      const isCustomerOwner = quote.customerId === actor.id;

      if (!isAdmin && !isCraftsmanOwner && !isCustomerOwner) {
        res.status(403).json({ error: 'غير مصرح بتعديل طلب المعاينة هذا.' });
        return;
      }

      const body = req.body as {
        status?: CraftQuoteStatus;
        quotedAmount?: number;
        currencyCode?: SupportedCurrencyCode;
        estimatedDurationMinutes?: number;
        warrantyDays?: number;
        craftsmanNotes?: string;
      };

      const actorType = isAdmin
        ? 'admin'
        : isCraftsmanOwner
          ? 'craftsman'
          : 'customer';

      if (body.status && !canTransitionCraftQuoteStatus(quote.status, body.status, actorType)) {
        res.status(400).json({
          error: `لا يمكن نقل طلب المعاينة من (${quote.status}) إلى (${body.status}).`,
        });
        return;
      }

      if (isCraftsmanOwner || isAdmin) {
        if (typeof body.quotedAmount === 'number') {
          const currCfg = sanitizeCurrencyConfig(
            db.config.currencyConfig,
            DEFAULT_CURRENCY_CONFIG
          );
          const reqCurr = normalizeCurrencyCode(body.currencyCode);
          const resolvedCurr: SupportedCurrencyCode =
            currCfg.enabledCurrencies.includes(reqCurr) ? reqCurr : 'YER';
          const amountYer =
            resolvedCurr === 'YER'
              ? Math.round(body.quotedAmount)
              : convertToBaseYer(body.quotedAmount, resolvedCurr, currCfg);
          if (amountYer < 500) {
            res.status(400).json({ error: 'يرجى إدخال قيمة تسعير صالحة (500 ر.ي فأكثر).' });
            return;
          }
          quote.quotedAmount = amountYer;
          quote.currencyCode = resolvedCurr;
          quote.originalAmount = body.quotedAmount;
        }
        if (typeof body.estimatedDurationMinutes === 'number') {
          quote.estimatedDurationMinutes = Math.max(
            15,
            Math.round(body.estimatedDurationMinutes)
          );
        }
        if (typeof body.warrantyDays === 'number') {
          quote.warrantyDays = Math.max(0, Math.round(body.warrantyDays));
        }
        if (body.craftsmanNotes !== undefined) {
          quote.craftsmanNotes = body.craftsmanNotes.trim();
        }
      }

      if (body.status) {
        if (body.status === 'quoted' && !quote.quotedAmount) {
          res.status(400).json({ error: 'يرجى تحديد السعر المقترح قبل إرسال العرض.' });
          return;
        }
        quote.status = body.status;
      }
      quote.updatedAt = new Date().toISOString();

      appendAudit(
        actor.name,
        actor.role,
        `تحديث طلب المعاينة #${quote.id} إلى (${quote.status})`,
        quote.storeName,
        'info'
      );
      dispatchPlatformNotification({
        section: isCraftsmanOwner ? 'storefront' : 'craftsman',
        eventType: 'craft_quotes',
        kind: 'craft:quote',
        title:
          quote.status === 'quoted'
            ? `وصل تسعير مهني من ${quote.storeName}`
            : `تحديث طلب المعاينة (${quote.problemTitle})`,
        body:
          quote.status === 'quoted' && quote.quotedAmount
            ? `سعّر ${quote.storeName} طلبك بمبلغ ${quote.quotedAmount.toLocaleString()} ر.ي.`
            : `تم تحديث حالة طلب المعاينة لدى ${quote.storeName}.`,
        entityType: 'craft_quote',
        entityId: quote.id,
        storeId: quote.storeId,
        actorUserId: actor.id,
        targetUserIds: [quote.customerId, quote.craftsmanUserId],
      });
      saveDb();
      res.json({ quote });
    });
  });

  // Customer Accepts Craftsman Quote -> Converts into Guaranteed Escrow Order
  app.post('/api/craft-quotes/:id/accept', async (req, res) => {
    const actor = enforcePermission(req, res, 'place_orders');
    if (!actor) return;

    await withDbLock(() => {
      const quote = db.craftQuotes.find((q) => q.id === req.params.id);
      if (!quote) {
        res.status(404).json({ error: 'عرض السعر غير موجود.' });
        return;
      }
      if (quote.customerId !== actor.id && actor.role !== 'admin') {
        res.status(403).json({ error: 'غير مصرح بقبول عرض سعر لمستخدم آخر.' });
        return;
      }
      if (quote.status !== 'quoted' || !quote.quotedAmount) {
        res.status(400).json({ error: 'هذا الطلب غير متاح للقبول حالياً.' });
        return;
      }
      const store = db.stores.find((s) => s.id === quote.storeId);
      if (!store) {
        res.status(404).json({ error: 'مقدم الخدمة غير موجود.' });
        return;
      }

      const { paymentMethod, paymentReference, payFromWallet } = req.body as {
        paymentMethod?: WalletProvider;
        paymentReference?: string;
        payFromWallet?: boolean;
      };
      const method: WalletProvider = paymentMethod || 'jaib';
      const activePaymentMethods = getActivePaymentMethods(
        mergePaymentMethods(db.config.paymentMethods, db.config),
        db.config
      );
      const selectedPm = activePaymentMethods.find((m) => m.code === method);
      if (!payFromWallet && !selectedPm) {
        res.status(400).json({
          error: 'وسيلة الدفع المختارة معطلة مؤقتاً أو غير متاحة.',
        });
        return;
      }

      const useWallet = Boolean(payFromWallet) && method !== 'cod';
      const isCodOrder = method === 'cod' && !useWallet;
      const isExternalTransfer = !isCodOrder && !useWallet;

      const customerUser = db.users.find((u) => u.id === quote.customerId) || actor;
      if (isCodOrder) {
        const customerTrust = getOrCreateCustomerTrustScore(customerUser);
        const codEligibility = evaluateCustomerCodEligibility({
          trustScore: customerTrust,
          orderTotal: quote.quotedAmount,
        });
        if (!codEligibility.isCodAllowed) {
          res.status(403).json({
            error:
              codEligibility.reason ||
              'تم إيقاف خيار الدفع عند الاستلام مؤقتاً لحسابك — يرجى الدفع عبر المحافظ الإلكترونية.',
            isCodBlocked: true,
          });
          return;
        }
      }

      let validatedExternalRef: string | undefined;
      if (isExternalTransfer) {
        if (selectedPm?.requiresReference !== false) {
          const refCheck = validateRealTransferReference(paymentReference);
          if (!refCheck.ok) {
            res.status(400).json({ error: refCheck.error });
            return;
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
            res.status(409).json({
              error:
                'رقم الحوالة / الإشعار المرجعي مستخدم مسبقاً في عملية أخرى. يرجى إدخال رقم الإشعار الحقيقي.',
            });
            return;
          }
          validatedExternalRef = refCheck.reference;
        } else {
          validatedExternalRef = paymentReference?.trim() || undefined;
        }
      }

      const draft = buildCraftQuoteOrderDraft({
        quote,
        store,
        governorates: db.governorates,
        commissionConfig: db.config,
        paymentMethod: method,
        paymentReference: validatedExternalRef,
        paidFromWallet: useWallet,
        customerPhone: quote.customerPhone,
      });

      if (useWallet) {
        if (customerUser.walletBalance < draft.financials.totalCustomerPayable) {
          res.status(400).json({
            error: 'رصيد محفظتك داخل المنصة لا يكفي لتغطية قيمة عرض السعر والزيارة.',
          });
          return;
        }
        customerUser.walletBalance = Math.round(
          customerUser.walletBalance - draft.financials.totalCustomerPayable
        );
      }

      const now = new Date().toISOString();
      const trackingCode = `WSL-${Math.floor(1000 + Math.random() * 9000)}`;
      const refCode = useWallet
        ? `WLT-${generateChallengeId('WL').slice(3)}`
        : validatedExternalRef;

      const routeCoords = buildOrderRouteCoordinates({
        pickupGovernorate: store.governorate,
        pickupDistrict: store.district,
        dropoffGovernorate: quote.governorate,
        dropoffDistrict: quote.district,
        driverProgress: 12,
      });

      const newOrder: PlatformOrder = {
        id: `ord-${Date.now()}`,
        trackingCode,
        customerId: customerUser.id,
        customerName: quote.customerName,
        customerPhone: quote.customerPhone,
        storeId: store.id,
        storeName: store.name,
        vendorType: 'craftsman',
        pickupGovernorate: store.governorate,
        pickupDistrict: store.district,
        dropoffGovernorate: quote.governorate,
        dropoffDistrict: quote.district,
        dropoffAddress: quote.address,
        coordinates: routeCoords,
        items: draft.items,
        paymentMethod: method,
        paymentReference: refCode,
        paidFromWallet: Boolean(payFromWallet),
        status: isExternalTransfer ? 'pending_review' : 'awaiting_driver',
        financials: draft.financials,
        settlementStatus: 'pending',
        paymentVerificationStatus: draft.paymentVerificationStatus,
        escrowStage: draft.escrowStage,
        deliveryPin: generateSecurityPin(),
        pickupPin: generateSecurityPin(),
        disputeStatus: 'none',
        escrowVerifiedAt: payFromWallet ? now : undefined,
        scheduledDate: draft.scheduledDate,
        scheduledSlot: draft.scheduledSlot,
        craftInspectionNotes: draft.craftInspectionNotes,
        createdAt: now,
        updatedAt: now,
      };

      db.orders.unshift(newOrder);
      quote.status = 'accepted';
      quote.orderId = newOrder.id;
      quote.updatedAt = now;

      if (newOrder.paymentMethod !== 'cod' || payFromWallet) {
        db.transactions.unshift({
          id: `tx-${Date.now()}`,
          orderId: newOrder.id,
          actorUserId: customerUser.id,
          fromUser: newOrder.customerName,
          toUser: 'حساب ضمان كنز اليمن',
          walletProvider: newOrder.paymentMethod,
          referenceCode: refCode || 'QUOTE-TX',
          amount: draft.financials.totalCustomerPayable,
          txType: 'customer_payment',
          status: payFromWallet ? 'verified' : 'pending',
          note: `حجز ضمان عرض سعر مهني #${quote.id} للطلب ${trackingCode}`,
          createdAt: now,
        });
      }

      db.chatMessages.push({
        id: `msg-${Date.now()}`,
        orderId: newOrder.id,
        senderId: 'system',
        senderName: 'مركز الضمان المهني — كنز اليمن',
        senderRole: 'staff',
        text: `تم تحويل عرض السعر المعتمد (${quote.problemTitle}) إلى حجز مضمون برقم تتبع ${trackingCode}${quote.warrantyDays ? ` وضمان ${quote.warrantyDays} يوماً` : ''}.`,
        createdAt: now,
      });

      appendAudit(
        actor.name,
        actor.role,
        `قبول عرض السعر المهني #${quote.id} وإنشاء طلب ${trackingCode}`,
        store.name,
        'info'
      );
      dispatchPlatformNotification({
        section: 'craftsman',
        eventType: 'craft_quotes',
        kind: 'order:created',
        title: `اعتماد عرض السعر وتحويله لطلب ${trackingCode}`,
        body: `اعتمد ${quote.customerName} تسعيرة ${quote.problemTitle} بمبلغ ${draft.financials.totalCustomerPayable.toLocaleString()} ر.ي.`,
        entityType: 'order',
        entityId: newOrder.id,
        storeId: store.id,
        orderId: newOrder.id,
        actorUserId: actor.id,
        targetUserIds: [quote.craftsmanUserId],
      });
      saveDb();
      res.status(201).json({
        quote,
        order: sanitizeOrderForActor(newOrder, actor),
      });
    });
  });

  // Favorite Stores Toggle
  app.post('/api/favorites/:storeId', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const store = db.stores.find((s) => s.id === req.params.storeId);
      if (!store) {
        res.status(404).json({ error: 'المتجر غير موجود.' });
        return;
      }
      const existingIdx = db.favoriteStores.findIndex(
        (f) => f.userId === actor.id && f.storeId === store.id
      );
      if (existingIdx !== -1) {
        const [removed] = db.favoriteStores.splice(existingIdx, 1);
        saveDb();
        res.json({ favorited: false, favorite: removed });
        return;
      }
      const favorite: FavoriteStore = {
        id: `fav-${actor.id}-${store.id}`,
        userId: actor.id,
        storeId: store.id,
        createdAt: new Date().toISOString(),
      };
      db.favoriteStores.unshift(favorite);
      saveDb();
      res.status(201).json({ favorited: true, favorite });
    });
  });

  app.delete('/api/favorites/:storeId', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      db.favoriteStores = db.favoriteStores.filter(
        (f) => !(f.userId === actor.id && f.storeId === req.params.storeId)
      );
      saveDb();
      res.json({ favorited: false });
    });
  });

  // Document Dispatch to Main App System («إرسال لنظام التطبيق الأساسي»)
  app.get('/api/documents/dispatches', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const isAdminOrStaff =
      actor.role === 'admin' ||
      actor.role === 'staff' ||
      hasPermission(actor, 'admin_dashboard');
    const storeIdFilter =
      typeof req.query.storeId === 'string' ? req.query.storeId.trim() : '';

    const accessibleStoreIds = new Set(
      getAccessibleBusinessStores(db, actor).map((s) => s.store.id)
    );
    const visibleOrderIds = new Set(
      (isAdminOrStaff ? db.orders : getVisibleOrdersForUser(actor, db.orders, db.stores)).map(
        (o) => o.id
      )
    );

    const list = db.platformDocuments.filter((doc) => {
      if (storeIdFilter && doc.storeId !== storeIdFilter) return false;
      if (isAdminOrStaff) return true;
      return (
        doc.sentByUserId === actor.id ||
        (doc.storeId && accessibleStoreIds.has(doc.storeId)) ||
        (doc.orderId && visibleOrderIds.has(doc.orderId))
      );
    });

    res.json({ dispatches: list.slice(0, 200) });
  });

  app.post('/api/documents/dispatch', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const {
        docNumber,
        docType,
        docKind,
        title,
        issuerName,
        storeId,
        orderId,
        recipientName,
        recipientPhone,
        totalAmount,
        summaryText,
        targetChannel,
      } = req.body as Partial<PlatformDocumentDispatch> & {
        docKind?: string;
        targetChannel?: PlatformDocumentDispatch['targetChannel'];
      };

      if (!docNumber?.trim() || !title?.trim() || !summaryText?.trim()) {
        res.status(400).json({
          error: 'بيانات المستند غير مكتملة (رقم المستند والعنوان والملخص مطلوبة).',
        });
        return;
      }

      const isAdminOrStaff =
        actor.role === 'admin' ||
        actor.role === 'staff' ||
        hasPermission(actor, 'admin_dashboard');

      let resolvedStore: StoreVendor | undefined;
      if (storeId) {
        resolvedStore = db.stores.find((s) => s.id === storeId);
        if (!resolvedStore) {
          res.status(404).json({ error: 'المتجر المحدد غير موجود.' });
          return;
        }
        const accessible = getAccessibleBusinessStores(db, actor).some(
          (s) => s.store.id === resolvedStore!.id
        );
        if (!isAdminOrStaff && !accessible) {
          res.status(403).json({
            error: 'غير مصرح بإرسال مستندات باسم هذا المتجر.',
          });
          return;
        }
      }

      let resolvedOrder: PlatformOrder | undefined;
      if (orderId) {
        resolvedOrder = db.orders.find((o) => o.id === orderId);
        if (!resolvedOrder) {
          res.status(404).json({ error: 'الطلب المرتبط غير موجود.' });
          return;
        }
        const visible = getVisibleOrdersForUser(actor, [resolvedOrder], db.stores);
        if (!isAdminOrStaff && visible.length === 0) {
          res.status(403).json({
            error: 'غير مصرح بإرفاق مستندات على هذا الطلب.',
          });
          return;
        }
      }

      const now = new Date().toISOString();
      const channel: PlatformDocumentDispatch['targetChannel'] =
        targetChannel || (resolvedOrder ? 'order_chat' : resolvedStore ? 'all' : 'admin_archive');
      const rawKind = (docType || docKind || 'report').trim();
      const normalizedDocType: PlatformDocumentDispatch['docType'] =
        rawKind === 'invoice' || rawKind === 'statement' ? rawKind : 'report';

      const dispatch: PlatformDocumentDispatch = {
        id: `docd-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        docNumber: docNumber.trim(),
        docType: normalizedDocType,
        title: title.trim(),
        issuerName:
          issuerName?.trim() || resolvedStore?.name || actor.name || 'منصة كنز اليمن',
        sentByUserId: actor.id,
        sentByName: actor.name,
        sentByRole: actor.role,
        storeId: resolvedStore?.id || resolvedOrder?.storeId,
        orderId: resolvedOrder?.id,
        recipientName: recipientName?.trim() || resolvedOrder?.customerName || undefined,
        recipientPhone: recipientPhone?.trim() || resolvedOrder?.customerPhone || undefined,
        totalAmount:
          typeof totalAmount === 'number' && Number.isFinite(totalAmount)
            ? Math.round(totalAmount)
            : undefined,
        summaryText: summaryText.trim().slice(0, 1500),
        targetChannel: channel,
        status: 'sent',
        createdAt: now,
      };

      db.platformDocuments.unshift(dispatch);
      if (db.platformDocuments.length > 1000) {
        db.platformDocuments.length = 1000;
      }

      if (resolvedOrder && (channel === 'order_chat' || channel === 'all')) {
        db.chatMessages.push({
          id: `msg-doc-${Date.now()}`,
          orderId: resolvedOrder.id,
          senderId: actor.id,
          senderName: actor.name,
          senderRole: actor.role,
          text: `📄 [مستند نظام مرسل: ${dispatch.title} #${dispatch.docNumber}]\n${dispatch.summaryText.slice(0, 420)}`,
          createdAt: now,
        });
      }

      appendAudit(
        actor.name,
        actor.role,
        `إرسال مستند لنظام التطبيق الأساسي: ${dispatch.title} (${dispatch.docNumber})`,
        resolvedStore?.name || resolvedOrder?.trackingCode || 'الأرشيف المركزي',
        'info'
      );

      if (dispatch.storeId) {
        db.businessAuditLogs.unshift({
          id: `baud-doc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          storeId: dispatch.storeId,
          actorUserId: actor.id,
          actorName: actor.name,
          actorStoreRole: isAdminOrStaff ? 'platform_admin' : 'owner',
          action: 'dispatch_document_to_platform',
          entityType: 'invoice',
          entityId: dispatch.id,
          summary: `إرسال (${dispatch.title} #${dispatch.docNumber}) إلى نظام كنز اليمن الأساسي`,
          amountImpact: dispatch.totalAmount,
          createdAt: now,
        });
      }

      saveDb();
      res.status(201).json({ dispatch });
    });
  });

  app.patch('/api/documents/:id/acknowledge', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const dispatch = db.platformDocuments.find((d) => d.id === req.params.id);
      if (!dispatch) {
        res.status(404).json({ error: 'المستند غير موجود.' });
        return;
      }
      const isAdminOrStaff =
        actor.role === 'admin' ||
        actor.role === 'staff' ||
        hasPermission(actor, 'admin_dashboard');
      const isStoreOwner = Boolean(
        dispatch.storeId &&
          db.stores.some((s) => s.id === dispatch.storeId && s.ownerId === actor.id)
      );
      if (!isAdminOrStaff && !isStoreOwner) {
        res.status(403).json({
          error: 'غير مصرح باعتماد استلام هذا المستند.',
        });
        return;
      }
      dispatch.status = 'acknowledged';
      dispatch.acknowledgedByName = actor.name;
      dispatch.acknowledgedAt = new Date().toISOString();
      saveDb();
      res.json({ dispatch });
    });
  });

  // Quick Reviews System (Store & Product ratings with server-verified purchase flag)
  app.get('/api/reviews', (req, res) => {
    const storeId = typeof req.query.storeId === 'string' ? req.query.storeId.trim() : undefined;
    const targetType =
      req.query.targetType === 'product'
        ? 'product'
        : req.query.targetType === 'store'
          ? 'store'
          : undefined;
    const targetId =
      typeof req.query.targetId === 'string' ? req.query.targetId.trim() : undefined;

    const list = (db.reviews || []).filter((r) => {
      if (storeId && r.storeId !== storeId) return false;
      if (targetType && r.targetType !== targetType) return false;
      if (targetId && r.targetId !== targetId) return false;
      return true;
    });
    const stats = computeReviewStats(db.reviews || [], {
      storeId,
      targetType,
      targetId,
    });
    res.json({ reviews: list, stats });
  });

  app.post('/api/reviews', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const validation = sanitizeReviewInput(req.body || {});
    if (!validation.ok || !validation.targetType || !validation.targetId || !validation.rating) {
      res.status(400).json({ error: validation.error || 'بيانات المراجعة غير مكتملة.' });
      return;
    }

    await withDbLock(() => {
      let resolvedStoreId = validation.storeId || '';
      if (validation.targetType === 'store') {
        const store = db.stores.find((s) => s.id === validation.targetId);
        if (!store) {
          res.status(404).json({ error: 'المتجر غير موجود.' });
          return;
        }
        resolvedStoreId = store.id;
      } else {
        const product = db.products.find((p) => p.id === validation.targetId);
        if (!product) {
          res.status(404).json({ error: 'المنتج غير موجود.' });
          return;
        }
        resolvedStoreId = product.storeId;
      }

      const store = db.stores.find((s) => s.id === resolvedStoreId);
      if (!store) {
        res.status(404).json({ error: 'المتجر المرتبط غير موجود.' });
        return;
      }

      const verifiedPurchase = hasCustomerVerifiedPurchase({
        userId: actor.id,
        storeId: store.id,
        productId: validation.targetType === 'product' ? validation.targetId : undefined,
        orders: db.orders,
      });

      const now = new Date().toISOString();
      const existing = db.reviews.find(
        (r) =>
          r.authorId === actor.id &&
          r.targetType === validation.targetType &&
          r.targetId === validation.targetId
      );

      let reviewRecord: QuickReview;
      if (existing) {
        existing.rating = validation.rating!;
        existing.comment = validation.comment || '';
        existing.verifiedPurchase = existing.verifiedPurchase || verifiedPurchase;
        existing.authorName = actor.name;
        existing.updatedAt = now;
        reviewRecord = existing;
      } else {
        reviewRecord = {
          id: `rev-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          targetType: validation.targetType!,
          targetId: validation.targetId!,
          storeId: store.id,
          authorId: actor.id,
          authorName: actor.name,
          rating: validation.rating!,
          comment: validation.comment || '',
          verifiedPurchase,
          createdAt: now,
          updatedAt: now,
        };
        db.reviews.unshift(reviewRecord);
      }

      const nextStoreRating = recomputeStoreRatingFromReviews(store, db.reviews);
      store.rating = nextStoreRating;

      appendAudit(
        actor.name,
        actor.role,
        `تقييم سريع (${validation.rating}/5) على ${store.name}`,
        validation.targetId!,
        'info'
      );

      if (store.ownerId && store.ownerId !== actor.id) {
        dispatchPlatformNotification({
          section: 'merchant',
          eventType: 'system_alert',
          kind: 'store:updated',
          title: `مراجعة جديدة (${validation.rating}★) لـ ${store.name}`,
          body: validation.comment
            ? `${actor.name}: ${validation.comment.slice(0, 120)}`
            : `أضاف ${actor.name} تقييماً سريعاً بنجاح.`,
          entityType: 'store',
          entityId: store.id,
          storeId: store.id,
          actorUserId: actor.id,
          targetUserIds: [store.ownerId],
        });
      }

      saveDb();
      const stats = computeReviewStats(db.reviews, {
        targetType: validation.targetType,
        targetId: validation.targetId,
      });
      res.status(existing ? 200 : 201).json({
        review: reviewRecord,
        storeRating: nextStoreRating,
        stats,
      });
    });
  });

  // Storage Requests Assignment & Real Stock Adjustments
  function canManageStoreStockAndStorage(
    actor: PlatformUser,
    store: StoreVendor
  ): boolean {
    if (store.ownerId === actor.id) return true;
    if (actor.role === 'admin' || hasPermission(actor, 'admin_dashboard')) return true;
    const member = db.storeMembers.find(
      (m) => m.storeId === store.id && m.userId === actor.id && m.active
    );
    if (!member) return false;
    return (
      hasStorePermission(member, 'manage_inventory') ||
      hasStorePermission(member, 'adjust_stock')
    );
  }

  app.get('/api/storage-requests', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const isAdminOrStaff =
      actor.role === 'admin' ||
      actor.role === 'staff' ||
      hasPermission(actor, 'admin_dashboard');
    const accessibleIds = new Set(
      getAccessibleBusinessStores(db, actor).map((s) => s.store.id)
    );
    const list = (db.storageRequests || []).filter(
      (sr) => isAdminOrStaff || accessibleIds.has(sr.storeId)
    );
    res.json({ storageRequests: list });
  });

  app.get('/api/stores/:storeId/storage-requests', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const store = db.stores.find((s) => s.id === req.params.storeId);
    if (!store) {
      res.status(404).json({ error: 'المتجر غير موجود.' });
      return;
    }
    if (!canManageStoreStockAndStorage(actor, store)) {
      res.status(403).json({ error: 'غير مصرح بالوصول إلى طلبات التخزين لهذا المتجر.' });
      return;
    }
    const list = (db.storageRequests || []).filter((sr) => sr.storeId === store.id);
    res.json({ storageRequests: list });
  });

  app.post('/api/stores/:storeId/storage-requests', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const store = db.stores.find((s) => s.id === req.params.storeId);
      if (!store) {
        res.status(404).json({ error: 'المتجر غير موجود.' });
        return;
      }
      if (!canManageStoreStockAndStorage(actor, store)) {
        res.status(403).json({ error: 'غير مصرح بإنشاء طلبات تخزين لهذا المتجر.' });
        return;
      }

      const {
        productId,
        requestType,
        requestedQty,
        warehouseZone,
        assignedToUserId,
        assignedToName,
        priority,
        notes,
      } = req.body as {
        productId?: string;
        requestType?: StorageRequestType;
        requestedQty?: number;
        warehouseZone?: string;
        assignedToUserId?: string;
        assignedToName?: string;
        priority?: StorageRequestPriority;
        notes?: string;
      };

      const product = db.products.find(
        (p) => p.id === productId && p.storeId === store.id
      );
      if (!product) {
        res.status(404).json({ error: 'الصنف المحدد غير موجود في هذا المتجر.' });
        return;
      }
      if (product.isService) {
        res.status(400).json({ error: 'لا يمكن إنشاء طلب تخزين لخدمة غير مخزنية.' });
        return;
      }

      const qtyCheck = validateMoneyAmount(requestedQty, {
        min: 1,
        max: 1_000_000,
        integer: true,
        label: 'الكمية المطلوبة للتخزين',
      });
      if (!qtyCheck.valid) {
        res.status(400).json({ error: qtyCheck.error });
        return;
      }

      let resolvedAssigneeId: string | undefined;
      let resolvedAssigneeName: string | undefined;
      if (assignedToUserId && assignedToUserId.trim()) {
        const assigneeUser = db.users.find((u) => u.id === assignedToUserId.trim());
        if (!assigneeUser) {
          res.status(400).json({ error: 'الموظف المعين لاستلام طلب التخزين غير موجود.' });
          return;
        }
        resolvedAssigneeId = assigneeUser.id;
        resolvedAssigneeName = assigneeUser.name;
      } else if (assignedToName && assignedToName.trim()) {
        resolvedAssigneeName = sanitizePlainText(assignedToName, 80);
      }

      const validTypes: StorageRequestType[] = [
        'restock',
        'warehouse_allocation',
        'transfer',
        'warehouse_transfer',
        'shelf_allocation',
      ];
      const resolvedType: StorageRequestType = validTypes.includes(requestType as StorageRequestType)
        ? (requestType as StorageRequestType)
        : 'restock';
      const resolvedPriority: StorageRequestPriority =
        priority === 'urgent' ? 'urgent' : 'normal';
      const resolvedZone = warehouseZone ? sanitizePlainText(warehouseZone, 80) : 'المستودع الرئيسي';
      const resolvedNotes = notes ? sanitizePlainText(notes, 300) : undefined;
      const now = new Date().toISOString();

      const storageRequest: StorageRequest = {
        id: `strq-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        storeId: store.id,
        storeName: store.name,
        productId: product.id,
        productTitle: product.title,
        requestType: resolvedType,
        requestedQty: qtyCheck.value,
        approvedQty: undefined,
        warehouseZone: resolvedZone,
        assignedToUserId: resolvedAssigneeId,
        assignedToName: resolvedAssigneeName,
        status: resolvedAssigneeName ? 'assigned' : 'pending',
        priority: resolvedPriority,
        notes: resolvedNotes,
        requestedByUserId: actor.id,
        requestedByName: actor.name,
        createdAt: now,
        updatedAt: now,
      };

      db.storageRequests.unshift(storageRequest);
      appendAudit(
        actor.name,
        actor.role,
        `إنشاء طلب تخزين (${qtyCheck.value} ${product.baseUnit || 'قطعة'}) للصنف ${product.title}`,
        store.name,
        resolvedPriority === 'urgent' ? 'warning' : 'info'
      );

      if (resolvedAssigneeId && resolvedAssigneeId !== actor.id) {
        dispatchPlatformNotification({
          section: 'merchant',
          eventType: 'system_alert',
          kind: 'system:alert',
          title: `تعيين طلب تخزين جديد — ${store.name}`,
          body: `تم تعيينك على طلب تخزين ${qtyCheck.value} وحدة من (${product.title}) في ${resolvedZone}.`,
          entityType: 'store',
          entityId: store.id,
          storeId: store.id,
          productId: product.id,
          actorUserId: actor.id,
          targetUserIds: [resolvedAssigneeId],
        });
      }

      saveDb();
      res.status(201).json({ storageRequest });
    });
  });

  app.patch('/api/stores/:storeId/storage-requests/:requestId', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const store = db.stores.find((s) => s.id === req.params.storeId);
      if (!store) {
        res.status(404).json({ error: 'المتجر غير موجود.' });
        return;
      }
      if (!canManageStoreStockAndStorage(actor, store)) {
        res.status(403).json({ error: 'غير مصرح بتعديل أو تعيين طلبات التخزين لهذا المتجر.' });
        return;
      }

      const sr = db.storageRequests.find(
        (r) => r.id === req.params.requestId && r.storeId === store.id
      );
      if (!sr) {
        res.status(404).json({ error: 'طلب التخزين غير موجود.' });
        return;
      }

      const {
        status,
        approvedQty,
        fulfilledQty,
        warehouseZone,
        assignedToUserId,
        assignedToName,
        priority,
        notes,
      } = req.body as {
        status?: StorageRequestStatus;
        approvedQty?: number;
        fulfilledQty?: number;
        warehouseZone?: string;
        assignedToUserId?: string;
        assignedToName?: string;
        priority?: StorageRequestPriority;
        notes?: string;
      };

      const validStatuses: StorageRequestStatus[] = [
        'pending',
        'assigned',
        'approved',
        'fulfilled',
        'rejected',
      ];
      if (status !== undefined && !validStatuses.includes(status)) {
        res.status(400).json({ error: 'حالة طلب التخزين غير صالحة.' });
        return;
      }
      if (sr.status === 'fulfilled' && status && status !== 'fulfilled') {
        res.status(400).json({ error: 'لا يمكن تغيير حالة طلب تخزين تم تنفيذه وترحيله للمخزون.' });
        return;
      }

      if (assignedToUserId !== undefined) {
        if (assignedToUserId.trim()) {
          const assigneeUser = db.users.find((u) => u.id === assignedToUserId.trim());
          if (!assigneeUser) {
            res.status(400).json({ error: 'الموظف المعين غير موجود.' });
            return;
          }
          sr.assignedToUserId = assigneeUser.id;
          sr.assignedToName = assigneeUser.name;
        } else {
          sr.assignedToUserId = undefined;
          sr.assignedToName = undefined;
        }
      } else if (assignedToName !== undefined) {
        sr.assignedToName = assignedToName.trim()
          ? sanitizePlainText(assignedToName, 80)
          : undefined;
      }

      if (warehouseZone !== undefined && warehouseZone.trim()) {
        sr.warehouseZone = sanitizePlainText(warehouseZone, 80);
      }
      if (priority === 'urgent' || priority === 'normal') {
        sr.priority = priority;
      }
      if (notes !== undefined) {
        sr.notes = notes.trim() ? sanitizePlainText(notes, 300) : undefined;
      }
      const nextApprovedRaw = approvedQty ?? fulfilledQty;
      if (nextApprovedRaw !== undefined) {
        const appCheck = validateMoneyAmount(nextApprovedRaw, {
          min: 1,
          max: 1_000_000,
          integer: true,
          label: 'الكمية المعتمدة للتخزين',
        });
        if (!appCheck.valid) {
          res.status(400).json({ error: appCheck.error });
          return;
        }
        sr.approvedQty = appCheck.value;
      }

      const now = new Date().toISOString();
      const prevStatus = sr.status;
      if (status) {
        sr.status = status;
      } else if ((assignedToUserId || assignedToName) && sr.status === 'pending') {
        sr.status = 'assigned';
      }

      let updatedProduct: ProductItem | undefined;
      if (sr.status === 'fulfilled' && prevStatus !== 'fulfilled') {
        const product = db.products.find(
          (p) => p.id === sr.productId && p.storeId === store.id
        );
        if (!product) {
          res.status(404).json({ error: 'الصنف المرتبط بطلب التخزين غير موجود.' });
          return;
        }
        const qtyToAdd = sr.approvedQty ?? sr.requestedQty;
        sr.approvedQty = qtyToAdd;
        const applied = applyStockMovementToProduct({
          product,
          movementType:
            sr.requestType === 'warehouse_transfer' ? 'transfer' : 'purchase',
          unitQty: qtyToAdd,
          signedDeltaOverride: qtyToAdd,
          conversionFactor: 1,
          unitName: product.baseUnit || product.unitLabel || 'قطعة',
          allowNegativeStock: Boolean(store.businessSettings?.allowNegativeStock),
          referenceType: 'stocktake',
          referenceId: sr.id,
          reason: `تنفيذ طلب تخزين (${sr.warehouseZone})`,
          actorUserId: actor.id,
          actorName: actor.name,
          now,
        });
        if (!applied.ok) {
          res.status(400).json({ error: applied.error });
          return;
        }
        product.stockQty = applied.nextStockQty;
        product.inStock = true;
        product.trackInventory = true;
        db.stockMovements.unshift(applied.movement);
        sr.fulfilledAt = now;
        updatedProduct = product;
      }

      sr.updatedAt = now;
      appendAudit(
        actor.name,
        actor.role,
        `تحديث طلب تخزين ${sr.productTitle} -> ${sr.status}`,
        store.name,
        'info'
      );

      saveDb();
      res.json({
        storageRequest: sr,
        product: updatedProduct ? sanitizeProductForViewer(updatedProduct, true) : undefined,
      });
    });
  });

  app.post('/api/stores/:storeId/stock-adjust', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const store = db.stores.find((s) => s.id === req.params.storeId);
      if (!store) {
        res.status(404).json({ error: 'المتجر غير موجود.' });
        return;
      }
      if (!canManageStoreStockAndStorage(actor, store)) {
        res.status(403).json({ error: 'غير مصرح بتعديل مخزون هذا المتجر.' });
        return;
      }

      const {
        productId,
        mode,
        quantity,
        qty,
        minStock,
        reason,
      } = req.body as {
        productId?: string;
        mode?: 'add' | 'deduct' | 'set';
        quantity?: number;
        qty?: number;
        minStock?: number;
        reason?: string;
      };

      const product = db.products.find(
        (p) => p.id === productId && p.storeId === store.id
      );
      if (!product) {
        res.status(404).json({ error: 'الصنف غير موجود في هذا المتجر.' });
        return;
      }
      if (product.isService) {
        res.status(400).json({ error: 'الخدمات لا تستخدم رصيد مخزون كمي.' });
        return;
      }

      const currentQty = Math.round(product.stockQty ?? 0);
      const rawQty = Number(quantity ?? qty);
      if (!Number.isFinite(rawQty) || rawQty < 0 || rawQty > 1_000_000) {
        res.status(400).json({ error: 'الكمية المدخلة غير صالحة.' });
        return;
      }
      const cleanQty = Math.round(rawQty);

      let movementType: 'purchase' | 'damage' | 'adjustment' = 'adjustment';
      let unitQty = cleanQty;
      let signedDelta = 0;
      if (mode === 'add') {
        if (cleanQty <= 0) {
          res.status(400).json({ error: 'أدخل كمية موجبة للإضافة.' });
          return;
        }
        movementType = 'purchase';
        unitQty = cleanQty;
        signedDelta = cleanQty;
      } else if (mode === 'deduct') {
        if (cleanQty <= 0) {
          res.status(400).json({ error: 'أدخل كمية موجبة للخصم.' });
          return;
        }
        movementType = 'damage';
        unitQty = cleanQty;
        signedDelta = -cleanQty;
      } else {
        // mode === 'set': calculate signed delta
        const delta = cleanQty - currentQty;
        if (delta === 0 && minStock === undefined) {
          res.json({ product: sanitizeProductForViewer(product, true) });
          return;
        }
        movementType = 'adjustment';
        unitQty = Math.abs(delta);
        signedDelta = delta;
      }

      const now = new Date().toISOString();
      if (typeof minStock === 'number' && Number.isFinite(minStock) && minStock >= 0) {
        product.minStock = Math.round(minStock);
      }

      if (signedDelta !== 0) {
        const applied = applyStockMovementToProduct({
          product,
          movementType,
          unitQty,
          signedDeltaOverride: signedDelta,
          conversionFactor: 1,
          unitName: product.baseUnit || product.unitLabel || 'قطعة',
          allowNegativeStock: Boolean(store.businessSettings?.allowNegativeStock),
          referenceType: 'manual',
          referenceId: `adj-${Date.now()}`,
          reason: reason ? sanitizePlainText(reason, 200) : 'تعديل مخزون مباشر من التاجر',
          actorUserId: actor.id,
          actorName: actor.name,
          now,
        });
        if (!applied.ok) {
          res.status(400).json({ error: applied.error });
          return;
        }
        product.stockQty = applied.nextStockQty;
        product.inStock = applied.nextInStock;
        product.trackInventory = true;
        db.stockMovements.unshift(applied.movement);
      }

      appendAudit(
        actor.name,
        actor.role,
        `ضبط مخزون (${product.title}) إلى ${product.stockQty}`,
        store.name,
        'info'
      );

      saveDb();
      res.json({ product: sanitizeProductForViewer(product, true) });
    });
  });

  // Merchant/Store Manager: Batch Reorder Store Products for Customer Storefront Display
  app.patch('/api/stores/:storeId/products/reorder', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const store = db.stores.find((s) => s.id === req.params.storeId);
      if (!store) {
        res.status(404).json({ error: 'المتجر غير موجود.' });
        return;
      }
      const member = db.storeMembers.find(
        (m) => m.storeId === store.id && m.userId === actor.id && m.active
      );
      const allowed =
        store.ownerId === actor.id ||
        hasPermission(actor, 'manage_catalog') ||
        Boolean(member && (member.permissions.includes('manage_inventory') || member.storeRole === 'owner' || member.storeRole === 'manager'));
      if (!allowed) {
        res.status(403).json({ error: 'غير مصرح بإعادة ترتيب أصناف هذا المتجر.' });
        return;
      }

      const body = (req.body || {}) as {
        orderedProductIds?: unknown;
        featuredProductId?: unknown;
      };
      if (!Array.isArray(body.orderedProductIds) || body.orderedProductIds.length === 0) {
        res.status(400).json({ error: 'يرجى إرسال قائمة الأصناف المرتبة.' });
        return;
      }

      const cleanIds = body.orderedProductIds
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
      const orderIndexMap = new Map<string, number>();
      cleanIds.forEach((id, idx) => {
        if (!orderIndexMap.has(id)) {
          orderIndexMap.set(id, idx + 1);
        }
      });

      const storeProds = db.products.filter((p) => p.storeId === store.id);
      let overflowSeq = orderIndexMap.size + 1;
      for (const prod of storeProds) {
        if (orderIndexMap.has(prod.id)) {
          prod.sortOrder = orderIndexMap.get(prod.id)!;
        } else {
          prod.sortOrder = overflowSeq++;
        }
        if (typeof body.featuredProductId === 'string' && body.featuredProductId.trim()) {
          prod.isFeatured = prod.id === body.featuredProductId.trim();
        }
      }

      saveDb();
      const updated = db.products
        .filter((p) => p.storeId === store.id)
        .map((p) => sanitizeProductForViewer(p, true));
      res.json({ products: updated });
    });
  });

  registerBusinessRoutes({
    app,
    db,
    withDbLock,
    saveDb,
    requireActiveActor,
    sanitizeUser,
    dispatchNotification: dispatchPlatformNotification,
    mediaDir: resolvedMediaDir,
  });

  registerTransportHarajRoutes({
    app,
    db,
    withDbLock,
    saveDb,
    requireActiveActor,
    enforcePermission,
    appendAudit,
    sanitizeOrderForActor,
    dispatchNotification: dispatchPlatformNotification,
  });

  registerRealEstateRoutes({
    app,
    db,
    withDbLock,
    saveDb,
    requireActiveActor,
    enforcePermission,
    appendAudit,
    dispatchNotification: dispatchPlatformNotification,
  });

  registerModerationRoutes({
    app,
    db,
    withDbLock,
    saveDb,
    requireActiveActor,
    hasPermission,
    appendAudit,
    dispatchNotification: dispatchPlatformNotification,
  });

  registerAiRoutes({
    app,
    db,
    withDbLock,
    saveDb,
    requireActiveActor,
    checkRateLimit,
    appendAudit,
    mediaDir: options.mediaDir,
    voiceBankDir: path.join(path.dirname(dbFile), 'sovereign-voice-bank'),
    disableBackgroundScheduler:
      Boolean(options.disableRateLimit) || process.env.NODE_ENV === 'test',
    getCommunitySnapshot: getCommunityLiveSnapshot,
  });

  registerInlineMediaRoutes(app, globalInlineMediaStore);

  registerMediaSearchRoutes({
    app,
    requireActiveActor,
    checkRateLimit,
  });

  registerCommunityHubRoutes({
    app,
    mediaDir: options.mediaDir,
    requireActiveActor,
    getOptionalActor: resolveActor,
    manageDoctorUserAccount: async (params) => {
      return withDbLock(() => {
        const normalizedPhone = params.phone ? normalizeYemeniPhone(params.phone) : '';
        const cleanUsername = (params.username || '').trim().toLowerCase();

        if (params.existingUserId) {
          const existingUser = db.users.find((u) => u.id === params.existingUserId);
          if (!existingUser) {
            return { ok: false as const, error: 'تعذر العثور على حساب الطبيب المرتبط.' };
          }
          const finalPhone = normalizedPhone || existingUser.phone;
          if (!finalPhone) {
            return { ok: false as const, error: 'يرجى إدخال رقم جوال يمني صحيح لحساب الطبيب.' };
          }
          const phoneClash = db.users.find(
            (u) => u.id !== existingUser.id && u.phone === finalPhone
          );
          if (phoneClash) {
            return { ok: false as const, error: 'رقم الجوال مستخدم لحساب آخر بالفعل.' };
          }
          const finalUsername = cleanUsername || existingUser.username;
          if (!finalUsername || !/^[a-zA-Z0-9_.-]{3,32}$/.test(finalUsername)) {
            return {
              ok: false as const,
              error: 'اسم المستخدم يجب أن يتكون من 3 إلى 32 حرفاً (حروف وأرقام إنجليزية).',
            };
          }
          const userClash = db.users.find(
            (u) => u.id !== existingUser.id && (u.username || '').toLowerCase() === finalUsername
          );
          if (userClash) {
            return { ok: false as const, error: 'اسم المستخدم محجوز لحساب آخر.' };
          }

          if (params.password && params.password.trim()) {
            const pwCheck = validateStrongPassword(params.password);
            if (!pwCheck.valid) {
              return { ok: false as const, error: pwCheck.error || 'كلمة المرور غير قوية.' };
            }
            existingUser.passwordHash = hashPassword(params.password.trim());
            delete existingUser.password;
            existingUser.tokenVersion = (existingUser.tokenVersion ?? 1) + 1;
          }

          existingUser.name = `${params.title} ${params.name}`.trim();
          existingUser.phone = finalPhone;
          existingUser.username = finalUsername;
          existingUser.medicalEntityName = params.facilityName;
          existingUser.medicalSpecialties = params.specialty;
          existingUser.doctorFacilityId = params.facilityId;
          existingUser.doctorProfileId = params.doctorId;
          if (typeof params.portalAccountActive === 'boolean') {
            existingUser.accountStatus = params.portalAccountActive ? 'active' : 'suspended';
            if (!params.portalAccountActive) {
              existingUser.tokenVersion = (existingUser.tokenVersion ?? 1) + 1;
            }
          }
          saveDb();
          return {
            ok: true as const,
            userId: existingUser.id,
            loginPhone: existingUser.phone,
            loginUsername: existingUser.username || finalUsername,
            portalAccountActive: existingUser.accountStatus === 'active',
          };
        }

        if (!normalizedPhone) {
          return { ok: false as const, error: 'يرجى إدخال رقم جوال يمني صحيح لدخول الطبيب.' };
        }
        if (db.users.some((u) => u.phone === normalizedPhone)) {
          return { ok: false as const, error: 'رقم الجوال هذا مسجل مسبقاً في المنصة.' };
        }

        const fallbackUsername = `dr_${params.doctorId.replace(/[^a-zA-Z0-9]/g, '').slice(-8)}`;
        const finalUsername = cleanUsername || fallbackUsername;
        if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(finalUsername)) {
          return {
            ok: false as const,
            error: 'اسم المستخدم للطبيب يجب أن يكون 3 - 32 حرفاً (أحرف إنجليزية وأرقام فقط).',
          };
        }
        if (db.users.some((u) => (u.username || '').toLowerCase() === finalUsername)) {
          return { ok: false as const, error: 'اسم المستخدم المدخل للطبيب مستخدم مسبقاً.' };
        }

        const pwCheck = validateStrongPassword(params.password);
        if (!pwCheck.valid) {
          return {
            ok: false as const,
            error: pwCheck.error || 'يرجى إدخال كلمة مرور قوية لحساب الطبيب (8 أحرف تشمل حرف ورقم).',
          };
        }

        const portalActive = params.portalAccountActive !== false;
        const rolePerms = sanitizePermissionList(
          db.config.roleEntryPermissions?.doctor || getDefaultPermissionsForRole('doctor')
        );
        const newDoctorUser: PlatformUser = {
          id: `usr-doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: `${params.title} ${params.name}`.trim(),
          username: finalUsername,
          phone: normalizedPhone,
          passwordHash: hashPassword(String(params.password).trim()),
          role: 'doctor',
          permissions: rolePerms.includes('doctor_portal')
            ? rolePerms
            : [...rolePerms, 'doctor_portal'],
          accountStatus: portalActive ? 'active' : 'suspended',
          medicalEntityName: params.facilityName,
          medicalSpecialties: params.specialty,
          doctorFacilityId: params.facilityId,
          doctorProfileId: params.doctorId,
          governorate: 'أمانة العاصمة',
          district: 'السبعين',
          whatsappVerified: true,
          preferredWallet: 'jawali',
          walletNumber: normalizedPhone,
          rating: 4.9,
          tokenVersion: 1,
          walletBalance: 0,
          createdAt: new Date().toISOString(),
        };
        db.users.push(newDoctorUser);
        saveDb();
        return {
          ok: true as const,
          userId: newDoctorUser.id,
          loginPhone: newDoctorUser.phone,
          loginUsername: finalUsername,
          portalAccountActive: portalActive,
        };
      });
    },
    deleteDoctorUserAccount: async (userId) => {
      await withDbLock(() => {
        const user = db.users.find((u) => u.id === userId && u.role === 'doctor');
        if (user) {
          user.accountStatus = 'suspended';
          user.tokenVersion = (user.tokenVersion ?? 1) + 1;
          saveDb();
        }
      });
    },
    getJobsConfig: () =>
      normalizeJobsSectionConfig(
        db.config.jobsConfig || DEFAULT_JOBS_SECTION_CONFIG
      ),
    saveJobsConfig: (next) => {
      db.config.jobsConfig = normalizeJobsSectionConfig(next);
      saveDb();
    },
    getUserJobsQuota: (userId) => {
      const user = db.users.find((u) => u.id === userId);
      return {
        publishedCount:
          typeof user?.jobsPublishedCount === 'number' &&
          Number.isFinite(user.jobsPublishedCount)
            ? Math.max(0, Math.floor(user.jobsPublishedCount))
            : 0,
        freeAdConsumedAt: user?.jobsFreeAdConsumedAt,
      };
    },
    markUserJobPublished: async ({
      userId,
      publishedCount,
      consumedFreeSlot,
      nowIso,
    }) => {
      await withDbLock(() => {
        const user = db.users.find((u) => u.id === userId);
        if (!user) return;
        user.jobsPublishedCount = Math.max(
          user.jobsPublishedCount || 0,
          publishedCount
        );
        if (consumedFreeSlot && !user.jobsFreeAdConsumedAt) {
          user.jobsFreeAdConsumedAt = nowIso;
        }
        saveDb();
      });
    },
    chargeJobPostingFee: async ({ userId, amountYer, referenceCode, note }) => {
      return withDbLock(() => {
        const payer = db.users.find((u) => u.id === userId);
        if (!payer) {
          return { ok: false as const, error: 'تعذر العثور على حساب المعلن.' };
        }
        const safeAmount = Math.max(0, Math.round(amountYer));
        if ((payer.walletBalance || 0) < safeAmount) {
          return {
            ok: false as const,
            error: `رصيد المحفظة غير كافٍ (${Math.round(payer.walletBalance || 0).toLocaleString('en-US')} ر.ي). الرسوم المطلوبة: ${safeAmount.toLocaleString('en-US')} ر.ي.`,
          };
        }
        payer.walletBalance = Math.round((payer.walletBalance || 0) - safeAmount);
        db.transactions.unshift({
          id: `tx-job-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          actorUserId: payer.id,
          fromUser: payer.name,
          toUser: 'منصة كنز اليمن (رسوم وظائف)',
          walletProvider: payer.preferredWallet || 'jaib',
          referenceCode,
          amount: safeAmount,
          txType: 'order_commission',
          status: 'verified',
          note,
          createdAt: new Date().toISOString(),
        });
        saveDb();
        return { ok: true as const, newBalance: payer.walletBalance };
      });
    },
    appendAudit,
    dispatchNotification: (n) => {
      const rawType = String(n.type || '').trim().toLowerCase();
      const targetSection = n.section === 'doctor' ? 'doctor' : 'healthcare';
      const isCall = rawType === 'healthcare_call';
      const isPayment = rawType === 'healthcare_payment';
      const isMessage = rawType === 'healthcare_message';
      dispatchPlatformNotification({
        section: targetSection,
        eventType: mapLegacyNotificationEventType(n.type),
        priority: isCall ? 'urgent' : isPayment ? 'high' : 'high',
        kind: isCall
          ? 'healthcare_call'
          : isPayment
            ? 'healthcare:payment'
            : isMessage
              ? 'chat:message'
              : 'healthcare:appointment',
        entityType: 'appointment',
        title: n.title,
        body: n.body,
        targetUserIds: [n.userId],
        url: `/?section=${targetSection}`,
      });
    },
  });

  const handleTelehealthUpgrade = createTelehealthUpgradeHandler({
    db,
    sessionManager,
    canAccessAppointmentRoom: canUserAccessTelehealthRoom,
  });

  registerMedicalSubscriptionRoutes({
    app,
    db,
    withDbLock,
    saveDb,
    requireActiveActor,
    enforcePermission,
    appendAudit,
    dispatchNotification: (n) => {
      dispatchPlatformNotification({
        section: 'healthcare',
        eventType: 'healthcare_activity',
        priority: 'high',
        kind: 'healthcare:appointment',
        entityType: 'facility',
        title: n.title,
        body: n.body,
        targetUserIds: [n.userId],
        url: '/?section=healthcare',
      });
    },
  });

  const liveBridgeDeps = {
    app,
    db,
    sessionManager,
    withDbLock,
    saveDb,
    requireActiveActor,
    checkRateLimit,
    appendAudit,
    getOrCreateCustomerTrustScore,
    sanitizeOrderForActor,
    dispatchNotification: dispatchPlatformNotification,
    getCommunitySnapshot: getCommunityLiveSnapshot,
  };
  registerLiveAiRoutes(liveBridgeDeps);
  const handleLiveAiUpgrade = createLiveAiUpgradeHandler(liveBridgeDeps);

  registerVsCodroidSyncRoutes({
    app,
    db,
    withDbLock,
    saveDb,
    requireActiveActor,
    appendAudit,
    dispatchNotification: dispatchPlatformNotification,
  });

  registerGrowthRoutes({
    app,
    db,
    requireActiveActor,
    enforcePermission,
    appendAudit,
  });

  registerReconciliationRoutes({
    app,
    db,
    requireActiveActor,
    enforcePermission,
    appendAudit,
  });

  registerAiIntelligenceRoutes({
    app,
    db,
    requireActiveActor,
    enforcePermission,
    checkRateLimit,
  });

  registerHelperCharacterRoutes({
    app,
    db,
    withDbLock,
    saveDb,
    requireActiveActor,
    enforcePermission,
    checkRateLimit,
    appendAudit,
  });

  registerEngagementRoutes({
    app,
    db,
    requireActiveActor,
    getOptionalActor: resolveActor,
    enforcePermission,
    appendAudit,
    dispatchNotification: (n) => {
      dispatchPlatformNotification({
        section: 'storefront',
        eventType: mapLegacyNotificationEventType(n.type),
        kind: 'system:alert',
        title: n.title,
        body: n.body,
        storeId: n.storeId,
        targetUserIds: [n.userId],
        allowSelf: false,
      });
    },
  });

  const runExpiredAdsCleanupSweep = async () => {
    try {
      const nowMs = Date.now();
      let deletedHaraj = 0;
      let deletedRealEstate = 0;

      await withDbLock(() => {
        const harajPart = partitionExpiredAds(db.harajListings, {
          nowMs,
          // Never auto-delete listings locked in an active escrow order
          shouldPreserve: (item) => Boolean(item.escrowOrderId),
        });
        if (harajPart.expired.length > 0) {
          db.harajListings = harajPart.kept;
          deletedHaraj = harajPart.expired.length;
        }

        const rePart = partitionExpiredAds(db.realEstateAds, { nowMs });
        if (rePart.expired.length > 0) {
          db.realEstateAds = rePart.kept;
          deletedRealEstate = rePart.expired.length;
        }

        if (deletedHaraj > 0 || deletedRealEstate > 0) {
          appendAudit(
            'نظام الصيانة التلقائي',
            'admin',
            `حذف تلقائي للإعلانات المنتهية (الحراج: ${deletedHaraj}، العقارات: ${deletedRealEstate}) لعدم التجديد خلال المدة المحددة`,
            'auto-expiry-sweep',
            'info'
          );
          saveDb();
        }
      });

      const deletedJobs = await purgeExpiredJobs(nowMs);
      if (deletedJobs > 0) {
        appendAudit(
          'نظام الصيانة التلقائي',
          'admin',
          `حذف تلقائي لإعلانات الوظائف المنتهية (${deletedJobs}) لعدم التجديد خلال المدة المحددة`,
          'auto-expiry-sweep',
          'info'
        );
        saveDb();
      }
    } catch {
      // Non-fatal periodic sweep error
    }
  };

  const startupSweepTimer = setTimeout(() => {
    void runExpiredAdsCleanupSweep();
  }, 5000);
  startupSweepTimer.unref?.();

  const hourlySweepTimer = setInterval(() => {
    void runExpiredAdsCleanupSweep();
  }, 60 * 60 * 1000);
  hourlySweepTimer.unref?.();

  return {
    app,
    db,
    sessionManager,
    saveDb,
    handleLiveAiUpgrade,
    handleTelehealthUpgrade,
    serverBuildId,
  };
}
