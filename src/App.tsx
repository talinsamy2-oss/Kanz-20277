/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { YEMEN_GOVERNORATES } from './data/yemenLocations';
import { INITIAL_CATEGORIES } from './data/seedData';
import { OfflineStatusBanner } from './components/OfflineStatusBanner';
import { GuestMarketplaceShell } from './components/engagement/GuestMarketplaceShell';
import { LiveCharacterProvider } from './contexts/LiveCharacterContext';
import { FloatingVoiceCharacter } from './components/common/FloatingVoiceCharacter';
import { dispatchOpenCharacterDialogue } from './utils/sectionCharacters';
import { getOrCreateGuestSessionId } from './utils/engagementClient';
import { syncRuntimeSpeechLexicon } from './lib/ai/sovereignSpeechLexicon';
import type {
  BarcodeCatalogItem,
  BusinessOffer,
  ChatMessage,
  CommissionConfig,
  ContentReport,
  ContentReportTargetType,
  CraftQuote,
  CraftQuoteStatus,
  CustomerTrustScore,
  CustomPaymentMethod,
  DirectTransportRequest,
  DriverWallet,
  FavoriteStore,
  HarajCategory,
  HarajCondition,
  HarajListing,
  HarajMessage,
  HarajReport,
  ModerationSettings,
  OrderStatus,
  PendingWhatsappOtp,
  PermissionKey,
  PlatformCategory,
  PlatformDocumentDispatch,
  PlatformOrder,
  PlatformUser,
  ProductItem,
  QuickReview,
  RealEstateAd,
  RealEstateCategory,
  RealEstateListingType,
  RealtimeNotification,
  ReviewTargetType,
  SecurityAuditLog,
  StockMovementType,
  StorageRequest,
  StorageRequestPriority,
  StorageRequestStatus,
  StorageRequestType,
  StoreMember,
  StoreVendor,
  SupportedCurrencyCode,
  TransportDriverBid,
  TransportPricingMode,
  TransportVehicleType,
  UserNotificationPreferences,
  UserRole,
  WalletProvider,
  WalletTransaction,
  YemenGovernorate,
} from './types/platform';
import {
  DEFAULT_CURRENCY_CONFIG,
  loadCurrencyPreference,
  normalizeCurrencyCode,
  saveCurrencyPreference,
} from './utils/currencyEngine';
import { canUserEnterApp, hasPermission } from './utils/permissions';
import {
  canUserAccessSection,
  resolveDefaultSectionForUser,
} from './utils/roleArchitecture';
import { clearSavedLogin } from './utils/authPersistence';
import {
  parseRetryAfterMs,
  preserveStableReference,
  shouldSyncForRevision,
} from './utils/syncHelper';
import {
  DEFAULT_VEHICLE_MULTIPLIERS,
  type HarajShippingDraft,
} from './utils/transportHarajEngine';
import {
  DEFAULT_SITE_CONTENT,
  mergeSiteContent,
} from './utils/siteContentEngine';
import {
  resolveAppShellMode,
  resolvePlatformCardStyle,
  resolvePlatformSurfaceTheme,
} from './utils/storefrontLayoutEngine';
import {
  buildDefaultDisplayPreferences,
  computeRootFontSizePx,
  sanitizeUserDisplayPreferences,
  type UserDisplayPreferences,
} from './utils/displayPreferences';
import {
  DEFAULT_AI_ASSISTANT_SETTINGS,
  type AiMatchedItem,
} from './utils/kanzAiHelpers';
import {
  buildNotificationDeepLinkUrl,
  createDefaultNotificationPreferences,
} from './utils/notificationEngine';
import {
  enqueueNotificationVoiceAnnouncement,
  playNotificationChime,
  resolveNotificationTone,
  shouldSpeakNotification,
  showMobileServiceWorkerNotification,
  stopNotificationVoiceQueue,
  testVoiceNotificationReadout,
} from './utils/storeNotificationEngine';
import { type AppSection } from './components/TopNavbar';
import { AppWorkspaceShell } from './components/AppWorkspaceShell';
import { notifySystem } from './utils/systemNotifications';
import { MobileBottomNav } from './components/MobileBottomNav';
import { AppAutoUpdateWatcher, OfflineIndicator } from './components/PWAInstallButton';
import { GlobalAnnouncementBar, SiteFooter } from './components/SiteChromeBanners';
import { useAppSync } from './hooks/useAppSync';
import {
  LazyAdminDashboardView,
  LazyAiAssistantWidget,
  LazyAuthGatewayView,
  LazyAuthOtpModal,
  LazyCraftsmanPortalView,
  LazyDirectTransportView,
  LazyDriverPortalView,
  LazyEasyModeView,
  LazyHarajMarketplaceView,
  LazyKanzAICompanion,
  LazyMerchantPortalView,
  LazyMedicalPortalView,
  LazyDoctorPortalView,
  LazyOrderTrackingView,
  LazyPendingApprovalView,
  LazyPlatformEnhancementsModal,
  LazyRealEstateView,
  LazyHealthcareView,
  LazyJobsView,
  LazyRoleGuideDrawer,
  LazyStoreNotificationPrefsModal,
  LazyStorefrontView,
  preloadSectionBundle,
} from './utils/sectionLoader';
import { ContextualGuideStrip } from './components/guide/ContextualGuideStrip';
import {
  buildDismissedTipsStorageKey,
  type GuideTabId,
} from './utils/roleGuideEngine';
import {
  buildScopedStateQuery,
  clearCachedUserBootstrap,
  detectLowBandwidthConnection,
  mergeScopedPlatformState,
  readCachedStaticGeo,
  readCachedUserBootstrap,
  resolveScopesForUiView,
  writeCachedStaticGeo,
  writeCachedUserBootstrap,
  type ClientStateScope,
} from './services/platformDataClient';
import { setAuthSessionToken } from './services/localAppStorage';

function syncSessionTokenStorage(token: string | null) {
  setAuthSessionToken(token);
}

const SectionLoadingFallback = () => (
  <div
    dir="rtl"
    className="max-w-[1320px] mx-auto px-4 sm:px-6 py-16 text-center text-sm text-[#4B5563]"
  >
    جاري تجهيز الواجهة...
  </div>
);

interface PlatformState {
  users: PlatformUser[];
  categories: PlatformCategory[];
  stores: StoreVendor[];
  products: ProductItem[];
  publishedOffers: BusinessOffer[];
  storeMemberships: StoreMember[];
  barcodeCatalog: BarcodeCatalogItem[];
  orders: PlatformOrder[];
  craftQuotes: CraftQuote[];
  favoriteStores: FavoriteStore[];
  transactions: WalletTransaction[];
  chatMessages: ChatMessage[];
  auditLogs: SecurityAuditLog[];
  platformDocuments?: PlatformDocumentDispatch[];
  directTransportRequests: DirectTransportRequest[];
  transportBids: TransportDriverBid[];
  harajListings: HarajListing[];
  harajMessages: HarajMessage[];
  harajReports: HarajReport[];
  contentReports: ContentReport[];
  realEstateAds: RealEstateAd[];
  driverWallet?: DriverWallet;
  driverWallets?: DriverWallet[];
  customerTrustScore?: CustomerTrustScore;
  customerTrustScores?: CustomerTrustScore[];
  notifications?: RealtimeNotification[];
  notificationPreferences?: UserNotificationPreferences;
  reviews: QuickReview[];
  storageRequests: StorageRequest[];
  config: CommissionConfig;
  governorates: YemenGovernorate[];
}

const DEFAULT_PUBLIC_CONFIG: CommissionConfig = {
  merchantCommissionPercent: 8,
  craftsmanCommissionPercent: 10,
  driverDeliveryCommissionPercent: 15,
  directTransportCommissionPercent: 12,
  harajEscrowCommissionPercent: 3,
  realEstateListingFee: 3000,
  realEstateAdDurationDays: 30,
  transportVehicleMultipliers: DEFAULT_VEHICLE_MULTIPLIERS,
  interDistrictSurcharge: 300,
  interGovernorateSurcharge: 1800,
  requireWhatsappOtp: true,
  requireAdminApprovalForAll: true,
  escrowAutoHold: true,
  supportWhatsappNumber: '967770338281',
  platformJaibAccount: '770338281',
  platformOneCashAccount: '770338281',
  siteContent: DEFAULT_SITE_CONTENT,
  aiAssistantSettings: DEFAULT_AI_ASSISTANT_SETTINGS,
  currencyConfig: DEFAULT_CURRENCY_CONFIG,
};

const EMPTY_PLATFORM_STATE: PlatformState = {
  users: [],
  categories: INITIAL_CATEGORIES,
  stores: [],
  products: [],
  publishedOffers: [],
  storeMemberships: [],
  barcodeCatalog: [],
  orders: [],
  craftQuotes: [],
  favoriteStores: [],
  transactions: [],
  chatMessages: [],
  auditLogs: [],
  platformDocuments: [],
  directTransportRequests: [],
  transportBids: [],
  harajListings: [],
  harajMessages: [],
  harajReports: [],
  contentReports: [],
  realEstateAds: [],
  driverWallet: undefined,
  driverWallets: [],
  customerTrustScore: undefined,
  customerTrustScores: [],
  notifications: [],
  notificationPreferences: undefined,
  reviews: [],
  storageRequests: [],
  config: DEFAULT_PUBLIC_CONFIG,
  governorates: YEMEN_GOVERNORATES,
};

function defaultSectionForUser(user: PlatformUser | null): AppSection {
  return resolveDefaultSectionForUser(user);
}

function canAccessSection(
  user: PlatformUser | null,
  section: AppSection,
  hasBusinessAccess = false
): boolean {
  return canUserAccessSection(user, section, hasBusinessAccess);
}

export default function App() {
  const initialUrlParams =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search)
      : null;
  const initialTrackCode = initialUrlParams?.get('track') || null;
  const initialStoreParam = initialUrlParams?.get('store') || null;
  const initialSectionParam = initialUrlParams?.get('section') as AppSection | null;
  const initialProductParam = initialUrlParams?.get('product') || null;

  const [state, setState] = useState<PlatformState>(EMPTY_PLATFORM_STATE);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSectionRaw] = useState<AppSection>(() => {
    if (initialTrackCode) return 'tracking';
    if (initialSectionParam === 'business') return 'merchant';
    return initialSectionParam || 'storefront';
  });
  const [merchantInitialTab, setMerchantInitialTab] = useState<
    'catalog' | 'inventory_storage' | 'reports' | 'accounting'
  >(() => (initialSectionParam === 'business' ? 'accounting' : 'catalog'));
  const setActiveSection = useCallback((sec: AppSection) => {
    if (sec === 'business') {
      setMerchantInitialTab('accounting');
      setActiveSectionRaw('merchant');
      return;
    }
    if (sec === 'merchant') {
      setMerchantInitialTab('catalog');
    }
    setActiveSectionRaw(sec);
  }, []);
  const [activeAdminTab, setActiveAdminTab] = useState<string>('overview');
  const [adminTabRequest, setAdminTabRequest] = useState<{
    tab: string;
    token: number;
  } | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [deepLinkStoreId, setDeepLinkStoreId] = useState<string | null>(
    initialStoreParam
  );
  const [reorderPayload, setReorderPayload] = useState<{
    storeId: string;
    items: { productId: string; qty: number }[];
    token: number;
  } | null>(null);
  const [harajShippingDraft, setHarajShippingDraft] =
    useState<HarajShippingDraft | null>(null);
  const [realEstateTransportDraft, setRealEstateTransportDraft] =
    useState<RealEstateAd | null>(null);
  const [craftsmanServiceDraft, setCraftsmanServiceDraft] = useState<{
    title: string;
    description: string;
    governorate: string;
    district: string;
    address?: string;
    sourceLabel: string;
  } | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [liteMode, setLiteMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const saved = window.localStorage.getItem('kanz_lite_mode');
      if (saved !== null) return saved === '1';
      return detectLowBandwidthConnection();
    } catch {
      return false;
    }
  });
  const [easyMode, setEasyMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('kanz_easy_mode') === '1';
    } catch {
      return false;
    }
  });
  const [activeCurrency, setActiveCurrency] = useState<SupportedCurrencyCode>(() =>
    loadCurrencyPreference(DEFAULT_CURRENCY_CONFIG)
  );
  const [hasCustomDisplayPrefs, setHasCustomDisplayPrefs] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return Boolean(window.localStorage.getItem('kanz_display_prefs_v1'));
    } catch {
      return false;
    }
  });
  const [displayPrefs, setDisplayPrefs] = useState<UserDisplayPreferences>(() => {
    if (typeof window === 'undefined') {
      return buildDefaultDisplayPreferences(DEFAULT_SITE_CONTENT);
    }
    try {
      const raw = window.localStorage.getItem('kanz_display_prefs_v1');
      if (raw) {
        return sanitizeUserDisplayPreferences(
          JSON.parse(raw),
          DEFAULT_SITE_CONTENT
        );
      }
    } catch {
      // fallback cleanly
    }
    return buildDefaultDisplayPreferences(DEFAULT_SITE_CONTENT);
  });
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<PlatformUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [storeNotificationsOpen, setStoreNotificationsOpen] = useState(false);
  const [enhancementsModalOpen, setEnhancementsModalOpen] = useState(false);
  const [roleGuideOpen, setRoleGuideOpen] = useState(false);
  const [roleGuideTab, setRoleGuideTab] = useState<GuideTabId>('current');
  const [dismissedGuideSections, setDismissedGuideSections] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(buildDismissedTipsStorageKey());
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const handleOpenRoleGuide = useCallback((tab: GuideTabId = 'current') => {
    setRoleGuideTab(tab);
    setRoleGuideOpen(true);
  }, []);
  const handleDismissGuideStrip = useCallback((sectionId: AppSection) => {
    setDismissedGuideSections((prev) => {
      if (prev.includes(sectionId)) return prev;
      const next = [...prev, sectionId];
      try {
        window.localStorage.setItem(buildDismissedTipsStorageKey(), JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);
  const handleRestoreGuideStrips = useCallback(() => {
    setDismissedGuideSections([]);
    try {
      window.localStorage.removeItem(buildDismissedTipsStorageKey());
    } catch {
      // ignore storage errors
    }
  }, []);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      setRoleGuideTab('current');
      setRoleGuideOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const [companionOpenRequest, setCompanionOpenRequest] = useState<{
    mode: 'chat' | 'live';
    token: number;
  } | null>(null);
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    () => import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
  );
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [gmpBannerDismissed, setGmpBannerDismissed] = useState(false);
  const sessionTokenRef = useRef<string | null>(null);
  const lastSyncRevisionRef = useRef<number | null>(null);
  const notificationPrefsRef = useRef<UserNotificationPreferences | undefined>(
    undefined
  );
  const currentUserRef = useRef<PlatformUser | null>(null);
  const seenNotificationIdsRef = useRef<Set<string>>(new Set());
  const hasHydratedNotificationsRef = useRef(false);
  const handleNavigateNotificationRef = useRef<
    ((notif: RealtimeNotification) => void) | null
  >(null);
  const appliedDeepLinkRef = useRef(false);
  const loadedScopeRevisionRef = useRef<Map<string, number>>(new Map());
  const etagByRequestKeyRef = useRef<Map<string, string>>(new Map());
  const rateLimitedUntilRef = useRef<number>(0);
  const inFlightStateScopeRef = useRef<Map<string, Promise<void>>>(new Map());

  useEffect(() => {
    notificationPrefsRef.current = state.notificationPreferences;
  }, [state.notificationPreferences]);

  useEffect(() => {
    currentUserRef.current = currentUser;
    if (!currentUser) {
      seenNotificationIdsRef.current.clear();
      hasHydratedNotificationsRef.current = false;
      stopNotificationVoiceQueue();
    }
  }, [currentUser]);

  const triggerLiveNotificationFeedback = useCallback(
    (notif: RealtimeNotification) => {
      if (!notif?.id) return;
      if (seenNotificationIdsRef.current.has(notif.id)) return;
      seenNotificationIdsRef.current.add(notif.id);
      if (seenNotificationIdsRef.current.size > 300) {
        const first = seenNotificationIdsRef.current.values().next().value;
        if (first) seenNotificationIdsRef.current.delete(first);
      }

      const prefs = notificationPrefsRef.current;
      if (prefs?.enabled === false) return;

      const tone = resolveNotificationTone(notif);
      const isUrgent = tone === 'urgent';
      const isImportant = tone === 'order' || tone === 'transport' || tone === 'healthcare';

      notifySystem(
        `${notif.title}: ${notif.body}`,
        isUrgent ? 'warning' : isImportant ? 'info' : 'info',
        isUrgent ? 10000 : isImportant ? 7000 : 5500,
        {
          actionLabel: 'فتح',
          onAction: () => handleNavigateNotificationRef.current?.(notif),
          onSpeak: () => {
            void enqueueNotificationVoiceAnnouncement(notif, {
              force: true,
              rate: prefs?.voiceReadoutRate,
            });
          },
        }
      );

      if (!prefs || prefs.soundEnabled !== false) {
        playNotificationChime(tone);
      }
      if (shouldSpeakNotification(notif, prefs)) {
        void enqueueNotificationVoiceAnnouncement(notif, {
          rate: prefs?.voiceReadoutRate,
        });
      }
      if (prefs?.mobilePushEnabled !== false) {
        void showMobileServiceWorkerNotification({
          title: notif.title,
          body: notif.body,
          url: buildNotificationDeepLinkUrl(notif),
          tag: `kanz-${notif.id}`,
        });
      }
    },
    []
  );
  const hasStaticGeoCachedRef = useRef<boolean>(Boolean(readCachedStaticGeo()));
  const activeSectionRef = useRef<AppSection>(activeSection);
  activeSectionRef.current = activeSection;
  const easyModeRef = useRef<boolean>(easyMode);
  easyModeRef.current = easyMode;
  const liteModeRef = useRef<boolean>(liteMode);
  liteModeRef.current = liteMode;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('kanz-lite-mode', liteMode);
    try {
      window.localStorage.setItem('kanz_lite_mode', liteMode ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [liteMode]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('kanz-easy-mode', easyMode);
    try {
      window.localStorage.setItem('kanz_easy_mode', easyMode ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [easyMode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [easyMode, activeSection]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const computedPx = computeRootFontSizePx(displayPrefs.zoomPercent, easyMode);
    document.documentElement.style.fontSize = `${computedPx}px`;
  }, [displayPrefs.zoomPercent, easyMode]);

  useEffect(() => {
    if (hasCustomDisplayPrefs) return;
    const nextDefaults = buildDefaultDisplayPreferences(state.config.siteContent);
    setDisplayPrefs(nextDefaults);
  }, [hasCustomDisplayPrefs, state.config.siteContent]);

  useEffect(() => {
    const cfg = state.config.currencyConfig;
    if (!cfg) return;
    setActiveCurrency((prev) => {
      if (cfg.enabledCurrencies?.includes(prev)) return prev;
      const fallback = normalizeCurrencyCode(cfg.defaultDisplayCurrency || 'YER');
      saveCurrencyPreference(fallback);
      return fallback;
    });
  }, [state.config.currencyConfig]);

  const handleChangeCurrency = useCallback(
    (next: SupportedCurrencyCode) => {
      const normalized = normalizeCurrencyCode(next);
      setActiveCurrency(normalized);
      saveCurrencyPreference(normalized);
    },
    []
  );

  const handleChangeDisplayPrefs = useCallback(
    (next: UserDisplayPreferences) => {
      const sanitized = sanitizeUserDisplayPreferences(
        next,
        state.config.siteContent
      );
      setHasCustomDisplayPrefs(true);
      setDisplayPrefs(sanitized);
      try {
        window.localStorage.setItem(
          'kanz_display_prefs_v1',
          JSON.stringify(sanitized)
        );
      } catch {
        // ignore storage errors
      }
    },
    [state.config.siteContent]
  );

  const handleResetDisplayPrefs = useCallback(() => {
    const defaults = buildDefaultDisplayPreferences(state.config.siteContent);
    setHasCustomDisplayPrefs(false);
    setDisplayPrefs(defaults);
    try {
      window.localStorage.removeItem('kanz_display_prefs_v1');
    } catch {
      // ignore storage errors
    }
  }, [state.config.siteContent]);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () =>
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const content = state.config.siteContent;
    if (content?.siteName) {
      document.title = content.siteTagline
        ? `${content.siteName} | ${content.siteTagline}`
        : content.siteName;
    }
  }, [state.config.siteContent]);

  useEffect(() => {
    if (Array.isArray(state.config.sovereignSpeechLexicon)) {
      syncRuntimeSpeechLexicon(state.config.sovereignSpeechLexicon);
    }
  }, [state.config.sovereignSpeechLexicon]);

  useEffect(() => {
    if (mapsApiKey) return;
    let active = true;
    fetch('/api/maps/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { apiKey?: string } | null) => {
        if (active && data?.apiKey) {
          setMapsApiKey((prev) => prev || data.apiKey || '');
        }
      })
      .catch(() => {
        // Fallback silently if offline
      });
    return () => {
      active = false;
    };
  }, [mapsApiKey]);

  // Sync Tailwind v4 `.dark` class with admin-selected platform surface theme (must run before any early return)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const themeId = mergeSiteContent(state.config.siteContent).platformSurfaceTheme;
    const themeInfo = resolvePlatformSurfaceTheme(themeId);
    document.documentElement.classList.toggle('dark', Boolean(themeInfo.isDark));
    document.documentElement.dataset.platformTheme = themeInfo.id;
  }, [state.config.siteContent]);

  const authHeaders = useCallback(
    (extra?: HeadersInit, tokenOverride?: string | null): Headers => {
      const headers = new Headers(extra || {});
      const token = tokenOverride ?? sessionTokenRef.current;
      if (token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      return headers;
    },
    []
  );

  // Public catalog pre-fetch removed from initial mount; authenticated state loads via /api/state

  const fetchScopedState = useCallback(
    async (opts?: {
      tokenOverride?: string | null;
      targetSection?: AppSection;
      forceScopes?: ClientStateScope[];
      bypassIfSameRevision?: boolean;
    }) => {
      if (Date.now() < rateLimitedUntilRef.current) {
        return;
      }
      const targetSec = opts?.targetSection || activeSectionRef.current;
      const scopes =
        opts?.forceScopes ||
        resolveScopesForUiView(targetSec, easyModeRef.current);
      const scopeKey = scopes.slice().sort().join(',');
      if (
        opts?.bypassIfSameRevision &&
        lastSyncRevisionRef.current !== null &&
        loadedScopeRevisionRef.current.get(scopeKey) ===
          lastSyncRevisionRef.current
      ) {
        return;
      }

      const inFlightKey = `${scopeKey}:${opts?.tokenOverride || ''}`;
      const existingInFlight = inFlightStateScopeRef.current.get(inFlightKey);
      if (existingInFlight) {
        await existingInFlight;
        return;
      }

      const task = (async () => {
        try {
          const omitStatic = hasStaticGeoCachedRef.current;
          const url = buildScopedStateQuery({
            scopes,
            lite: liteModeRef.current,
            omitStatic,
          });
          const headers = authHeaders(undefined, opts?.tokenOverride);
          const cachedEtag = etagByRequestKeyRef.current.get(url);
          if (cachedEtag) {
            headers.set('If-None-Match', cachedEtag);
          }

          let res: Response | null = null;
          let fetchErr: unknown = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              res = await fetch(url, {
                credentials: 'include',
                headers,
              });
              break;
            } catch (e) {
              fetchErr = e;
              if (attempt < 2) {
                await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
              }
            }
          }
          if (!res) {
            if (fetchErr) throw fetchErr;
            return;
          }

          if (res.status === 429) {
            rateLimitedUntilRef.current =
              Date.now() + parseRetryAfterMs(res.headers.get('Retry-After'));
            return;
          }
          if (res.status === 401) {
            sessionTokenRef.current = null;
            syncSessionTokenStorage(null);
            setCurrentUser(null);
            return;
          }
          if (res.status === 304) {
            if (lastSyncRevisionRef.current !== null) {
              loadedScopeRevisionRef.current.set(
                scopeKey,
                lastSyncRevisionRef.current
              );
            }
            setLastSyncedAt(
              new Date().toLocaleTimeString('en-GB', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })
            );
            return;
          }
          if (res.ok) {
            const responseEtag = res.headers.get('ETag');
            if (responseEtag) {
              etagByRequestKeyRef.current.set(url, responseEtag);
            }
            const data = (await res.json()) as Partial<PlatformState> & {
              revision?: number;
              scoped?: boolean;
            };
            if (typeof data.revision === 'number') {
              lastSyncRevisionRef.current = data.revision;
              loadedScopeRevisionRef.current.set(scopeKey, data.revision);
            }
            if (
              Array.isArray(data.governorates) &&
              data.governorates.length > 0
            ) {
              writeCachedStaticGeo({
                governorates: data.governorates,
                categories: data.categories,
              });
              hasStaticGeoCachedRef.current = true;
            }

            setState((prev) =>
              mergeScopedPlatformState(
                prev,
                data as Record<string, any>,
                scopes,
                preserveStableReference
              )
            );
            if (Array.isArray(data.notifications)) {
              const incomingList = data.notifications as RealtimeNotification[];
              if (!hasHydratedNotificationsRef.current) {
                incomingList.forEach((n) => {
                  if (n?.id) seenNotificationIdsRef.current.add(n.id);
                });
                hasHydratedNotificationsRef.current = true;
              } else {
                const newlyArrived = incomingList
                  .filter((n) => n?.id && !n.read && !seenNotificationIdsRef.current.has(n.id))
                  .slice(0, 3);
                newlyArrived.reverse().forEach((n) => {
                  triggerLiveNotificationFeedback(n);
                });
              }
            }
            if (data.notificationPreferences) {
              notificationPrefsRef.current = data.notificationPreferences;
            }

            setLastSyncedAt(
              new Date().toLocaleTimeString('en-GB', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })
            );
            const ordersList = Array.isArray(data.orders) ? data.orders : [];
            if (initialTrackCode && ordersList.length > 0) {
              const matched = ordersList.find(
                (o) =>
                  o.trackingCode.toLowerCase() === initialTrackCode.toLowerCase()
              );
              if (matched) setSelectedOrderId(matched.id);
            } else if (ordersList.length > 0) {
              setSelectedOrderId((prev) =>
                prev && ordersList.some((o) => o.id === prev)
                  ? prev
                  : ordersList[0]?.id || null
              );
            }
            setCurrentUser((prev) => {
              if (!prev) return prev;
              const fresh = Array.isArray(data.users)
                ? data.users.find((u) => u.id === prev.id)
                : undefined;
              if (fresh) {
                writeCachedUserBootstrap(fresh.id, data as Record<string, unknown>);
                return preserveStableReference(prev, fresh);
              }
              return prev;
            });
          }
        } catch (err) {
          if (
            err instanceof TypeError &&
            (err.message.includes('fetch') ||
              err.message.includes('Failed to fetch') ||
              err.message.includes('network'))
          ) {
            console.warn('Network unavailable while fetching platform state, preserving local cache state.');
          } else {
            console.error('Failed to load platform state:', err);
          }
        } finally {
          inFlightStateScopeRef.current.delete(inFlightKey);
          setLoading(false);
        }
      })();

      inFlightStateScopeRef.current.set(inFlightKey, task);
      await task;
    },
    [authHeaders, initialTrackCode]
  );

  const refreshState = useCallback(
    async (tokenOverride?: string | null) => {
      await fetchScopedState({ tokenOverride });
    },
    [fetchScopedState]
  );

  const handlePrefetchSection = useCallback(
    (section: AppSection) => {
      preloadSectionBundle(section);
      if (currentUser?.accountStatus === 'active') {
        void fetchScopedState({
          targetSection: section,
          bypassIfSameRevision: true,
        });
      }
    },
    [currentUser?.accountStatus, fetchScopedState]
  );

  const refreshCurrentSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', {
        credentials: 'include',
        headers: authHeaders(),
      });
      if (!res.ok) {
        if (res.status === 401) {
          sessionTokenRef.current = null;
          syncSessionTokenStorage(null);
          setCurrentUser(null);
        }
        return null;
      }
      const data = (await res.json()) as {
        authenticated?: boolean;
        user?: PlatformUser | null;
        config?: CommissionConfig;
      };
      if (data.config) {
        setState((prev) => ({ ...prev, config: data.config! }));
      }
      if (data.user) {
        // Hydrate immediately from cached user bootstrap for zero-flicker instant UI
        const cachedBoot = readCachedUserBootstrap(data.user.id);
        const cachedGeo = readCachedStaticGeo();
        if (cachedBoot || cachedGeo) {
          setState((prev) => ({
            ...prev,
            ...(cachedGeo?.governorates ? { governorates: cachedGeo.governorates } : {}),
            ...(cachedGeo?.categories ? { categories: cachedGeo.categories } : {}),
            ...(cachedBoot || {}),
          }));
          setLoading(false);
        }
        setCurrentUser(data.user);
        if (data.user.accountStatus === 'active') {
          await fetchScopedState({
            targetSection: defaultSectionForUser(data.user),
          });
        }
        return data.user;
      }
      setCurrentUser(null);
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
    return null;
  }, [authHeaders, fetchScopedState]);

  useAppSync({
    enabled: Boolean(currentUser),
    pollIntervalMs: 10000,
    lastRevisionRef: lastSyncRevisionRef,
    onRealtimeEvent: (evt) => {
      if (evt.type === 'notification:new') {
        const notif = evt.payload as RealtimeNotification | undefined;
        if (notif && notif.id) {
          setState((prev) => {
            const currentList = prev.notifications || [];
            if (currentList.some((n) => n.id === notif.id)) {
              return prev;
            }
            return {
              ...prev,
              notifications: [notif, ...currentList].slice(0, 120),
            };
          });
          triggerLiveNotificationFeedback(notif);
          return;
        }
      }
      if (
        evt.type === 'notification:prefs_updated' ||
        evt.type === 'notification:read_updated'
      ) {
        if (currentUser?.accountStatus === 'active') {
          void refreshState();
        }
        return;
      }

      const payload =
        evt.payload && typeof evt.payload === 'object'
          ? (evt.payload as { type?: string; title?: string; body?: string })
          : null;
      if (
        evt.type === 'transport:dispatched' ||
        (evt.type === 'notification:new' && payload?.type === 'transport:dispatched')
      ) {
        notifySystem(
          payload?.body ||
            payload?.title ||
            'تم إسناد طلب توصيل تلقائي لأقرب سائق متاح في نفس المنطقة.',
          'success'
        );
      } else if (evt.type === 'payment_method:updated') {
        notifySystem('تم تحديث طرق الدفع المتاحة في منصة كنز اليمن.', 'info');
      } else if (evt.type === 'dispute:updated') {
        notifySystem('تم تحديث حالة النزاع المالي عبر مركز إدارة النزاعات.', 'info');
      }
    },
    onSync: async (reason) => {
      if (Date.now() < rateLimitedUntilRef.current) {
        return;
      }
      if (reason !== 'sse' && lastSyncRevisionRef.current !== null) {
        try {
          const verRes = await fetch('/api/sync/version', {
            cache: 'no-store',
          });
          if (verRes.status === 429) {
            rateLimitedUntilRef.current =
              Date.now() + parseRetryAfterMs(verRes.headers.get('Retry-After'));
            return;
          }
          if (verRes.ok) {
            const verData = (await verRes.json()) as { revision?: number };
            if (
              typeof verData.revision === 'number' &&
              !shouldSyncForRevision(
                lastSyncRevisionRef.current,
                verData.revision
              )
            ) {
              return;
            }
          }
        } catch {
          // Proceed with regular sync attempt on transient version endpoint failure
        }
      }

      if (!currentUser) {
        return;
      }
      if (currentUser.accountStatus !== 'active') {
        await refreshCurrentSession();
        return;
      }
      await refreshState();
    },
  });

  useEffect(() => {
    const onDocDispatched = () => {
      if (currentUser?.accountStatus === 'active') {
        void refreshState();
      }
    };
    window.addEventListener('kanz:document-dispatched', onDocDispatched);
    window.addEventListener('wasla:document-dispatched', onDocDispatched);
    return () => {
      window.removeEventListener('kanz:document-dispatched', onDocDispatched);
      window.removeEventListener('wasla:document-dispatched', onDocDispatched);
    };
  }, [currentUser, refreshState]);

  useEffect(() => {
    refreshCurrentSession().then((user) => {
      if (user) {
        setActiveSection(
          initialTrackCode && canAccessSection(user, 'tracking')
            ? 'tracking'
            : initialSectionParam && canAccessSection(user, initialSectionParam)
              ? initialSectionParam
              : defaultSectionForUser(user)
        );
      }
    });
  }, [initialTrackCode, initialSectionParam, refreshCurrentSession]);

  // Fetch section-specific data whenever navigating to an unloaded section or toggling lite/easy mode
  useEffect(() => {
    if (!currentUser || currentUser.accountStatus !== 'active') return;
    void fetchScopedState({
      targetSection: activeSection,
      bypassIfSameRevision: true,
    });
  }, [activeSection, easyMode, liteMode, currentUser, fetchScopedState]);

  // Apply URL ?track=, ?store=, ?product=, or ?section= deep-link once orders/stores are available
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !currentUser ||
      appliedDeepLinkRef.current
    ) {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const trackParam = params.get('track');
    const storeParam = params.get('store');
    const productParam = params.get('product') || initialProductParam;
    const sectionParam = params.get('section') as AppSection | null;

    if (trackParam) {
      const matchedOrder = state.orders.find(
        (o) =>
          o.trackingCode.toLowerCase() === trackParam.trim().toLowerCase() ||
          o.id === trackParam.trim()
      );
      if (matchedOrder && canAccessSection(currentUser, 'tracking')) {
        appliedDeepLinkRef.current = true;
        setSelectedOrderId(matchedOrder.id);
        setActiveSection('tracking');
      }
    } else if (storeParam && canAccessSection(currentUser, 'storefront')) {
      appliedDeepLinkRef.current = true;
      setDeepLinkStoreId(storeParam);
      setActiveSection('storefront');
    } else if (productParam && state.products.length > 0) {
      const matchedProd = state.products.find((p) => p.id === productParam);
      if (matchedProd) {
        appliedDeepLinkRef.current = true;
        setDeepLinkStoreId(matchedProd.storeId);
        setActiveSection('storefront');
      }
    } else if (
      sectionParam &&
      canAccessSection(currentUser, sectionParam)
    ) {
      appliedDeepLinkRef.current = true;
      setActiveSection(sectionParam);
    }
  }, [currentUser, initialProductParam, state.orders, state.products]);

  // Handle Service Worker mobile notification click navigation
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        section?: AppSection;
        storeId?: string;
        productId?: string;
        orderId?: string;
      } | null;
      if (!data || data.type !== 'KANZ_NOTIFICATION_CLICK') return;
      if (data.orderId) {
        setSelectedOrderId(data.orderId);
        setActiveSection('tracking');
        return;
      }
      if (data.storeId) {
        setDeepLinkStoreId(data.storeId);
        setActiveSection('storefront');
        return;
      }
      if (data.productId) {
        const matchedProd = state.products.find((p) => p.id === data.productId);
        if (matchedProd) {
          setDeepLinkStoreId(matchedProd.storeId);
        }
        setActiveSection('storefront');
        return;
      }
      if (data.section) {
        setActiveSection(data.section);
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [state.products]);

  const apiFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const headers = authHeaders(options.headers);
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, {
        ...options,
        credentials: 'include',
        headers,
      });
      if (!res.ok) {
        let message = 'تعذر تنفيذ العملية.';
        try {
          const errData = (await res.json()) as { error?: string };
          if (errData?.error) message = errData.error;
        } catch {
          // keep fallback message
        }
        throw new Error(message);
      }
      return res;
    },
    [authHeaders]
  );

  const handlePlaceOrder = async (payload: {
    customerName: string;
    customerPhone: string;
    storeId: string;
    dropoffGovernorate: string;
    dropoffDistrict: string;
    dropoffAddress: string;
    dropoffLat?: number;
    dropoffLng?: number;
    items: {
      productId: string;
      title: string;
      qty: number;
      unitPrice: number;
      offerId?: string;
      variantId?: string;
      variantLabel?: string;
    }[];
    paymentMethod: WalletProvider;
    paymentReference?: string;
    payFromWallet: boolean;
    highValueConfirmed?: boolean;
    promoCode?: string;
    scheduledDate?: string;
    scheduledSlot?: string;
    currencyCode?: SupportedCurrencyCode;
    fulfillmentMode?: 'delivery' | 'pickup';
    skipNavigation?: boolean;
  }) => {
    const res = await apiFetch('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        currencyCode: payload.currencyCode || activeCurrency,
      }),
    });
    const data = (await res.json()) as { order: PlatformOrder };
    setState((prev) => ({
      ...prev,
      orders: [data.order, ...prev.orders.filter((o) => o.id !== data.order.id)],
    }));
    setSelectedOrderId(data.order.id);
    if (!payload.skipNavigation) {
      setActiveSection('tracking');
    }
    await refreshState();
    return data.order;
  };

  const handleSubmitQuickReview = async (payload: {
    targetType: ReviewTargetType;
    targetId: string;
    storeId: string;
    rating: number;
    comment: string;
  }): Promise<QuickReview> => {
    const res = await apiFetch('/api/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      review: QuickReview;
      updatedStoreRating?: number;
    };
    setState((prev) => ({
      ...prev,
      reviews: [
        data.review,
        ...(prev.reviews || []).filter((r) => r.id !== data.review.id),
      ],
      stores:
        typeof data.updatedStoreRating === 'number'
          ? prev.stores.map((s) =>
              s.id === payload.storeId
                ? { ...s, rating: data.updatedStoreRating! }
                : s
            )
          : prev.stores,
    }));
    await refreshState();
    return data.review;
  };

  const handleCreateStorageRequest = async (
    storeId: string,
    payload: {
      productId: string;
      requestType: StorageRequestType;
      requestedQty: number;
      warehouseZone?: string;
      assignedToUserId?: string;
      assignedToName?: string;
      priority?: StorageRequestPriority;
      notes?: string;
    }
  ): Promise<StorageRequest> => {
    const res = await apiFetch(
      `/api/stores/${encodeURIComponent(storeId)}/storage-requests`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    const data = (await res.json()) as { storageRequest: StorageRequest };
    setState((prev) => ({
      ...prev,
      storageRequests: [data.storageRequest, ...(prev.storageRequests || [])],
    }));
    await refreshState();
    return data.storageRequest;
  };

  const handleUpdateStorageRequest = async (
    storeId: string,
    requestId: string,
    payload: {
      status?: StorageRequestStatus;
      assignedToUserId?: string;
      assignedToName?: string;
      warehouseZone?: string;
      priority?: StorageRequestPriority;
      approvedQty?: number;
      fulfilledQty?: number;
      notes?: string;
    }
  ): Promise<StorageRequest> => {
    const res = await apiFetch(
      `/api/stores/${encodeURIComponent(storeId)}/storage-requests/${encodeURIComponent(requestId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    const data = (await res.json()) as {
      storageRequest: StorageRequest;
      product?: ProductItem;
    };
    setState((prev) => ({
      ...prev,
      storageRequests: (prev.storageRequests || []).map((r) =>
        r.id === requestId ? data.storageRequest : r
      ),
      products: data.product
        ? prev.products.map((p) => (p.id === data.product!.id ? data.product! : p))
        : prev.products,
    }));
    await refreshState();
    return data.storageRequest;
  };

  const handleAdjustProductStock = async (
    storeId: string,
    payload: {
      productId: string;
      mode: 'add' | 'deduct' | 'set';
      qty: number;
      minStock?: number;
      movementType?: StockMovementType;
      reason?: string;
    }
  ): Promise<ProductItem> => {
    const res = await apiFetch(
      `/api/stores/${encodeURIComponent(storeId)}/stock-adjust`,
      {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          quantity: payload.qty,
        }),
      }
    );
    const data = (await res.json()) as { product: ProductItem };
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === data.product.id ? data.product : p
      ),
    }));
    await refreshState();
    return data.product;
  };

  const handleAcceptOrder = async (orderId: string, _driver: PlatformUser) => {
    await apiFetch(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'driver_assigned',
      }),
    });
    await refreshState();
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    status: OrderStatus,
    extra?: { deliveryPin?: string; pickupPin?: string }
  ) => {
    await apiFetch(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        deliveryPin: extra?.deliveryPin,
        pickupPin: extra?.pickupPin,
      }),
    });
    await refreshState();
  };

  const handleUpdateOrderLocation = async (
    orderId: string,
    payload: {
      lat: number;
      lng: number;
      heading?: number;
      accuracy?: number;
      source?: 'gps' | 'manual';
    }
  ) => {
    await apiFetch(`/api/orders/${orderId}/location`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleConfirmAdminOtp = async (phone: string) => {
    await apiFetch(`/api/admin/otp/${encodeURIComponent(phone)}/confirm`, {
      method: 'POST',
    });
  };

  const handleFetchOtpQueue = useCallback(async (): Promise<
    PendingWhatsappOtp[]
  > => {
    const res = await apiFetch('/api/admin/otp-queue');
    const data = (await res.json()) as { queue?: PendingWhatsappOtp[] };
    return data.queue || [];
  }, [apiFetch]);

  const handleConfirmReceipt = async (orderId: string, rating: number) => {
    await apiFetch(`/api/orders/${orderId}/confirm-receipt`, {
      method: 'POST',
      body: JSON.stringify({ rating }),
    });
    await refreshState();
  };

  const handleVerifyOrderPayment = async (
    orderId: string,
    approved: boolean
  ) => {
    await apiFetch(`/api/orders/${orderId}/verify-payment`, {
      method: 'POST',
      body: JSON.stringify({ approved }),
    });
    await refreshState();
  };

  const handleDisputeOrder = async (orderId: string, reason: string) => {
    await apiFetch(`/api/orders/${orderId}/dispute`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    await refreshState();
  };

  const handleResolveOrderDispute = async (
    orderId: string,
    resolution: 'refund_customer' | 'release_to_parties',
    note?: string
  ) => {
    await apiFetch(`/api/orders/${orderId}/resolve-dispute`, {
      method: 'POST',
      body: JSON.stringify({ resolution, note }),
    });
    await refreshState();
  };

  const handleCancelOrder = async (orderId: string) => {
    await apiFetch(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'cancelled' }),
    });
    await refreshState();
  };

  const handleSettleTransfer = async (
    orderId: string,
    walletProvider: WalletProvider,
    referenceCode: string,
    _actorName: string
  ) => {
    await apiFetch(`/api/orders/${orderId}/settle-transfer`, {
      method: 'POST',
      body: JSON.stringify({ walletProvider, referenceCode }),
    });
    await refreshState();
  };

  const handleDistributeSettlement = async (orderId: string) => {
    await apiFetch(`/api/orders/${orderId}/distribute-settlement`, {
      method: 'POST',
    });
    await refreshState();
  };

  const handleConfirmPickup = async (
    orderId: string,
    pickupPin: string,
    coords?: { lat?: number; lng?: number }
  ) => {
    await apiFetch(`/api/orders/${orderId}/confirm-pickup`, {
      method: 'POST',
      body: JSON.stringify({
        pickupPin,
        lat: coords?.lat,
        lng: coords?.lng,
      }),
    });
    await refreshState();
  };

  const handleRequestDoorstepQr = async (
    orderId: string,
    provider: WalletProvider
  ) => {
    const res = await apiFetch(`/api/orders/${orderId}/doorstep-qr-pay`, {
      method: 'POST',
      body: JSON.stringify({ provider }),
    });
    const data = (await res.json()) as {
      qrPayload: {
        providerNameAr: string;
        amountYer: number;
        merchantAccount: string;
        paymentReference: string;
        qrText: string;
        expiresAt: string;
      };
    };
    return data.qrPayload;
  };

  const handleConfirmDoorstepWebhook = async (
    orderId: string,
    provider: WalletProvider,
    reference: string
  ) => {
    await apiFetch(`/api/payments/webhooks/${provider}`, {
      method: 'POST',
      body: JSON.stringify({
        orderId,
        reference,
        status: 'PAID',
      }),
    });
    await refreshState();
  };

  const handleRejectCodOrder = async (orderId: string) => {
    await apiFetch(`/api/orders/${orderId}/reject-cod`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    await refreshState();
  };

  const handleOpenBoxDispute = async (orderId: string, reason: string) => {
    await apiFetch(`/api/orders/${orderId}/open-box-dispute`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    await refreshState();
  };

  const handleVerifyDriverRemittance = async (
    driverId: string,
    remittedAmount?: number
  ) => {
    await apiFetch(`/api/admin/driver-wallets/${driverId}/verify-remittance`, {
      method: 'POST',
      body: JSON.stringify({ remittedAmount }),
    });
    await refreshState();
  };

  const handleToggleOnline = async (driverId: string, isOnline: boolean) => {
    await apiFetch(`/api/users/${driverId}/online`, {
      method: 'PATCH',
      body: JSON.stringify({ isOnline }),
    });
    await refreshState();
  };

  const handleUpdateProfile = async (
    userId: string,
    payload: Partial<PlatformUser>
  ) => {
    const res = await apiFetch(`/api/users/${userId}/profile`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { user?: PlatformUser };
    if (data.user) {
      const updatedUser = data.user;
      setCurrentUser((prev) =>
        prev && prev.id === updatedUser.id ? updatedUser : prev
      );
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === updatedUser.id ? updatedUser : u)),
      }));
    }
    await refreshState();
  };

  const handleTopupWallet = async (
    userId: string,
    amount: number,
    walletProvider: WalletProvider,
    referenceCode: string,
    currencyCode?: SupportedCurrencyCode
  ) => {
    await apiFetch('/api/wallets/topup', {
      method: 'POST',
      body: JSON.stringify({
        userId,
        amount,
        currencyCode: currencyCode || 'YER',
        walletProvider,
        referenceCode,
      }),
    });
    await refreshState();
  };

  const handleWithdrawPayout = async (
    userId: string,
    amount: number,
    walletProvider: WalletProvider,
    walletNumber: string,
    currencyCode?: SupportedCurrencyCode
  ) => {
    await apiFetch('/api/wallets/payout', {
      method: 'POST',
      body: JSON.stringify({
        userId,
        amount,
        currencyCode: currencyCode || 'YER',
        walletProvider,
        walletNumber,
      }),
    });
    await refreshState();
  };

  const handleSendMessage = async (orderId: string, text: string) => {
    await apiFetch('/api/chat', {
      method: 'POST',
      body: JSON.stringify({
        orderId,
        text,
      }),
    });
    await refreshState();
  };

  const handleAddProduct = async (payload: {
    storeId: string;
    barcode?: string;
    title: string;
    description: string;
    price: number;
    unitLabel: string;
    stockQty?: number;
    minStock?: number;
    category?: string;
    subCategory?: string;
    categoryId?: string;
    subCategoryId?: string;
    image?: string;
    videoUrl?: string;
    variants?: ProductItem['variants'];
    isFeatured?: boolean;
    isService: boolean;
    estimatedDurationMinutes?: number;
    warrantyIncluded?: boolean;
  }) => {
    await apiFetch('/api/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleAcknowledgeDocument = async (docId: string) => {
    await apiFetch(`/api/documents/${encodeURIComponent(docId)}/acknowledge`, {
      method: 'PATCH',
    });
    await refreshState();
  };

  const handleUpdateProduct = async (
    productId: string,
    payload: Partial<ProductItem>
  ) => {
    await apiFetch(`/api/products/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleReorderStoreProducts = async (
    storeId: string,
    orderedProductIds: string[],
    featuredProductId?: string
  ) => {
    await apiFetch(`/api/stores/${encodeURIComponent(storeId)}/products/reorder`, {
      method: 'PATCH',
      body: JSON.stringify({ orderedProductIds, featuredProductId }),
    });
    await refreshState();
  };

  const handleDeleteProduct = async (productId: string) => {
    await apiFetch(`/api/products/${productId}`, {
      method: 'DELETE',
    });
    await refreshState();
  };

  const handleUpdateStore = async (
    storeId: string,
    payload: Partial<StoreVendor>
  ) => {
    await apiFetch(`/api/stores/${storeId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleCreateStore = async (
    payload: Partial<StoreVendor>
  ): Promise<StoreVendor | undefined> => {
    const res = await apiFetch('/api/stores', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { store?: StoreVendor };
    await refreshState();
    return data.store;
  };

  const handleCreateCategory = async (payload: {
    name: string;
    parentId: string | null;
    description?: string;
    imageUrl?: string;
    vendorType?: 'all' | 'store' | 'craftsman';
    sortOrder?: number;
    active?: boolean;
  }): Promise<PlatformCategory | undefined> => {
    const res = await apiFetch('/api/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { category?: PlatformCategory };
    await refreshState();
    return data.category;
  };

  const handleToggleFavoriteStore = async (storeId: string) => {
    const alreadyFavorite = state.favoriteStores.some(
      (f) => f.storeId === storeId && f.userId === currentUser?.id
    );
    await apiFetch(`/api/favorites/${encodeURIComponent(storeId)}`, {
      method: alreadyFavorite ? 'DELETE' : 'POST',
    });
    await refreshState();
  };

  const handleSaveNotificationPreferences = async (
    prefsPatch: Partial<UserNotificationPreferences>
  ) => {
    const res = await apiFetch('/api/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(prefsPatch),
    });
    const data = (await res.json()) as {
      preferences?: UserNotificationPreferences;
    };
    if (data.preferences) {
      notificationPrefsRef.current = data.preferences;
      setState((prev) => ({
        ...prev,
        notificationPreferences: data.preferences,
      }));
    }
  };

  const handleToggleVoiceAlerts = async () => {
    const current = notificationPrefsRef.current;
    const nextEnabled = !current?.voiceReadoutEnabled;
    if (!nextEnabled) {
      stopNotificationVoiceQueue();
    } else {
      void testVoiceNotificationReadout({
        role: currentUserRef.current?.role,
        rate: current?.voiceReadoutRate,
        message: 'تم تفعيل القراءة الصوتية الفورية للتنبيهات.',
        authHeaders: () => authHeaders(),
      });
    }
    try {
      await handleSaveNotificationPreferences({
        enabled: true,
        soundEnabled: true,
        voiceReadoutEnabled: nextEnabled,
      });
      notifySystem(
        nextEnabled
          ? 'تم تفعيل القراءة الصوتية الفورية للتنبيهات ومزامنتها.'
          : 'تم إيقاف القراءة الصوتية التلقائية للتنبيهات.',
        nextEnabled ? 'success' : 'info',
        3500
      );
    } catch {
      notifySystem('تعذر حفظ إعداد الصوت حالياً.', 'error');
    }
  };

  const handleToggleFollowNotificationTarget = async (
    targetType: 'store' | 'product',
    targetId: string,
    action: 'follow' | 'unfollow' | 'toggle' = 'toggle'
  ) => {
    const res = await apiFetch('/api/notifications/follow', {
      method: 'POST',
      body: JSON.stringify({ targetType, targetId, action }),
    });
    const data = (await res.json()) as {
      preferences?: UserNotificationPreferences;
    };
    if (data.preferences) {
      setState((prev) => ({
        ...prev,
        notificationPreferences: data.preferences,
      }));
    }
  };

  const handleToggleFollowStore = async (storeId: string) => {
    await handleToggleFollowNotificationTarget('store', storeId, 'toggle');
  };

  const handleToggleFollowProduct = async (productId: string) => {
    await handleToggleFollowNotificationTarget('product', productId, 'toggle');
  };

  const handleMarkNotificationRead = async (notificationId: string) => {
    await apiFetch('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ notificationId }),
    });
    setState((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).map((n) =>
        n.id === notificationId ? { ...n, read: true } : n
      ),
    }));
  };

  const handleMarkAllNotificationsRead = async () => {
    await apiFetch('/api/notifications/read-all', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    setState((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).map((n) => ({ ...n, read: true })),
    }));
  };

  const handleDeleteNotification = async (notificationId: string) => {
    await apiFetch(`/api/notifications/${encodeURIComponent(notificationId)}`, {
      method: 'DELETE',
    });
    setState((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).filter(
        (n) => n.id !== notificationId
      ),
    }));
  };

  const handleSendTestNotification = async () => {
    const res = await apiFetch('/api/notifications/test', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const data = (await res.json()) as { notification?: RealtimeNotification };
    if (data.notification) {
      setState((prev) => {
        const curr = prev.notifications || [];
        if (curr.some((n) => n.id === data.notification!.id)) return prev;
        return {
          ...prev,
          notifications: [data.notification!, ...curr].slice(0, 120),
        };
      });
    }
  };

  const handleNavigateNotification = (notif: RealtimeNotification) => {
    if (notif.orderId && canAccessSection(currentUser, 'tracking')) {
      setSelectedOrderId(notif.orderId);
      setActiveSection('tracking');
      return;
    }
    if (notif.storeId && notif.section === 'storefront') {
      setDeepLinkStoreId(notif.storeId);
      setActiveSection('storefront');
      return;
    }
    if (notif.productId) {
      const prod = state.products.find((p) => p.id === notif.productId);
      if (prod) {
        setDeepLinkStoreId(prod.storeId);
        setActiveSection('storefront');
        return;
      }
    }
    const targetSection: AppSection = notif.section || 'storefront';
    if (canAccessSection(currentUser, targetSection, hasBusinessAccess)) {
      setActiveSection(targetSection);
    }
  };
  handleNavigateNotificationRef.current = handleNavigateNotification;

  const handleRequestCraftQuote = async (payload: {
    storeId: string;
    problemTitle: string;
    problemDescription: string;
    governorate: string;
    district: string;
    address: string;
    urgency: 'normal' | 'urgent' | 'emergency';
    preferredDate?: string;
    preferredSlot?: string;
  }): Promise<CraftQuote> => {
    const res = await apiFetch('/api/craft-quotes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { quote: CraftQuote };
    await refreshState();
    return data.quote;
  };

  const handleUpdateCraftQuote = async (
    quoteId: string,
    payload: {
      status?: CraftQuoteStatus;
      quotedAmount?: number;
      currencyCode?: SupportedCurrencyCode;
      estimatedDurationMinutes?: number;
      warrantyDays?: number;
      craftsmanNotes?: string;
    }
  ) => {
    await apiFetch(`/api/craft-quotes/${encodeURIComponent(quoteId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleAcceptCraftQuote = async (
    quoteId: string,
    payload: {
      paymentMethod: WalletProvider;
      paymentReference?: string;
      payFromWallet: boolean;
    }
  ) => {
    const res = await apiFetch(
      `/api/craft-quotes/${encodeURIComponent(quoteId)}/accept`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    const data = (await res.json()) as { order?: PlatformOrder };
    if (data.order) {
      setSelectedOrderId(data.order.id);
      setActiveSection('tracking');
    }
    await refreshState();
  };

  const handleReorder = (order: PlatformOrder) => {
    setReorderPayload({
      storeId: order.storeId,
      items: order.items.map((item) => ({
        productId: item.productId,
        qty: item.qty,
      })),
      token: Date.now(),
    });
    setActiveSection('storefront');
  };

  const handleUpdateCategory = async (
    categoryId: string,
    payload: Partial<PlatformCategory>
  ) => {
    const liveRes = await apiFetch('/api/categories');
    const liveData = (await liveRes.json()) as { categories?: PlatformCategory[] };
    if (
      Array.isArray(liveData.categories) &&
      !liveData.categories.some((category) => category.id === categoryId)
    ) {
      await refreshState();
      throw new Error('القسم لم يعد موجوداً. تم تحديث الأقسام؛ أعد فتح الصفحة وحاول مجدداً.');
    }

    let res: Response;
    try {
      res = await apiFetch(`/api/categories/${encodeURIComponent(categoryId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'القسم المطلوب غير موجود.') {
        await refreshState();
        throw new Error('القسم لم يعد موجوداً. تم تحديث الأقسام؛ أعد فتح الصفحة وحاول مجدداً.');
      }
      throw err;
    }
    const data = (await res.json()) as {
      category?: PlatformCategory;
      categories?: PlatformCategory[];
    };
    if (Array.isArray(data.categories) || data.category) {
      setState((prev) => {
        const nextCategories = Array.isArray(data.categories)
          ? data.categories
          : prev.categories.map((category) =>
              category.id === categoryId ? { ...category, ...payload } : category
            );
        const unique = new Map(nextCategories.map((category) => [category.id, category]));
        return { ...prev, categories: [...unique.values()] };
      });
    }
    await refreshState();
  };

  const handleDeleteCategory = async (categoryId: string) => {
    const res = await apiFetch(`/api/categories/${encodeURIComponent(categoryId)}`, {
      method: 'DELETE',
    });
    const data = (await res.json()) as {
      deletedIds?: string[];
      categories?: PlatformCategory[];
    };
    const deletedIds = new Set(data.deletedIds || [categoryId]);
    setState((prev) => {
      const nextCategories = Array.isArray(data.categories)
        ? data.categories
        : prev.categories.filter((category) => !deletedIds.has(category.id));
      const unique = new Map(nextCategories.map((category) => [category.id, category]));
      return { ...prev, categories: [...unique.values()] };
    });
    await refreshState();
  };

  const handleSaveConfig = async (next: Partial<CommissionConfig>) => {
    await apiFetch('/api/config', {
      method: 'PUT',
      body: JSON.stringify(next),
    });
    await refreshState();
  };

  const handleUpdateGovernorate = async (
    id: string,
    payload: {
      name?: string;
      code?: string;
      baseDeliveryFee?: number;
      active?: boolean;
      districts?: string[];
    }
  ) => {
    await apiFetch(`/api/governorates/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleAddGovernorate = async (payload: {
    name: string;
    code: string;
    baseDeliveryFee: number;
    active: boolean;
    districts: string[];
  }) => {
    await apiFetch('/api/governorates', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleUpdateUserStatus = async (
    id: string,
    accountStatus: PlatformUser['accountStatus']
  ) => {
    await apiFetch(`/api/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ accountStatus }),
    });
    await refreshState();
  };

  const handleEditUserFull = async (
    id: string,
    payload: Partial<PlatformUser>
  ) => {
    await apiFetch(`/api/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleAddStaff = async (payload: {
    name: string;
    phone: string;
    password?: string;
    staffTitle: string;
    governorate: string;
    district: string;
    permissions?: PermissionKey[];
  }) => {
    await apiFetch('/api/staff', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleVerifyTransaction = async (txId: string) => {
    await apiFetch(`/api/transactions/${txId}/verify`, {
      method: 'PATCH',
    });
    await refreshState();
  };

  const handleRejectTransaction = async (txId: string) => {
    await apiFetch(`/api/transactions/${txId}/reject`, {
      method: 'PATCH',
    });
    await refreshState();
  };

  const handleSaveRoleEntryPermissions = async (payload: {
    roleEntryPermissions: Partial<Record<UserRole, PermissionKey[]>>;
    requireAdminApprovalForAll: boolean;
    applyToExisting: boolean;
  }) => {
    await apiFetch('/api/config/role-permissions', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  // --- Direct Driver Transport & Shipping Handlers ---
  const handleCreateDirectTransport = async (payload: {
    recipientName: string;
    recipientPhone: string;
    pickupGovernorate: string;
    pickupDistrict: string;
    pickupAddress: string;
    pickupLat?: number;
    pickupLng?: number;
    dropoffGovernorate: string;
    dropoffDistrict: string;
    dropoffAddress: string;
    dropoffLat?: number;
    dropoffLng?: number;
    vehicleType: TransportVehicleType;
    transportType?: 'cargo' | 'passenger';
    passengerCount?: number;
    cargoTitle: string;
    cargoDescription: string;
    estimatedWeightKg?: number;
    fragile?: boolean;
    pricingMode: TransportPricingMode;
    customerBudget: number;
    paymentMethod: WalletProvider;
    paymentReference?: string;
    payFromWallet?: boolean;
    linkedHarajId?: string;
    currencyCode?: SupportedCurrencyCode;
  }): Promise<DirectTransportRequest> => {
    const res = await apiFetch('/api/transport/requests', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        currencyCode: payload.currencyCode || activeCurrency,
      }),
    });
    const data = (await res.json()) as { request: DirectTransportRequest };
    setHarajShippingDraft(null);
    await refreshState();
    return data.request;
  };

  const handleAcceptDirectTransportInstant = async (requestId: string) => {
    await apiFetch(
      `/api/transport/requests/${encodeURIComponent(requestId)}/accept-instant`,
      { method: 'POST' }
    );
    await refreshState();
  };

  const handleSubmitTransportBid = async (
    requestId: string,
    payload: {
      bidAmount: number;
      etaMinutes: number;
      note?: string;
      vehicleLabel?: string;
    }
  ) => {
    await apiFetch(
      `/api/transport/requests/${encodeURIComponent(requestId)}/bids`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    await refreshState();
  };

  const handleAcceptTransportBid = async (requestId: string, bidId: string) => {
    const res = await apiFetch(
      `/api/transport/requests/${encodeURIComponent(requestId)}/bids/${encodeURIComponent(bidId)}/accept`,
      { method: 'POST' }
    );
    const data = (await res.json()) as { order?: PlatformOrder };
    await refreshState();
    if (data.order) {
      setSelectedOrderId(data.order.id);
    }
  };

  const handleCancelDirectTransport = async (requestId: string) => {
    await apiFetch(
      `/api/transport/requests/${encodeURIComponent(requestId)}/cancel`,
      { method: 'PATCH' }
    );
    await refreshState();
  };

  // --- Haraj Marketplace Handlers ---
  const handleCreateHarajListing = async (payload: {
    title: string;
    description: string;
    category: HarajCategory;
    condition: HarajCondition;
    price: number;
    negotiable: boolean;
    governorate: string;
    district: string;
    address?: string;
    images: string[];
    suggestedVehicle: TransportVehicleType;
    currencyCode?: SupportedCurrencyCode;
  }): Promise<HarajListing> => {
    const res = await apiFetch('/api/haraj/listings', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        currencyCode: payload.currencyCode || activeCurrency,
      }),
    });
    const data = (await res.json()) as { listing: HarajListing };
    await refreshState();
    return data.listing;
  };

  const handleActivateHarajSubscription = async () => {
    const res = await apiFetch('/api/haraj/subscription/activate', {
      method: 'POST',
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    await refreshState();
    notifySystem(
      data.message || 'تم تفعيل اشتراك نشر إعلانات الحراج بنجاح.',
      'success'
    );
  };

  const handleUpdateHarajListing = async (
    listingId: string,
    payload: Partial<HarajListing>
  ): Promise<HarajListing> => {
    const res = await apiFetch(
      `/api/haraj/listings/${encodeURIComponent(listingId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    const data = (await res.json()) as { listing: HarajListing };
    await refreshState();
    return data.listing;
  };

  const handleDeleteHarajListing = async (listingId: string) => {
    await apiFetch(`/api/haraj/listings/${encodeURIComponent(listingId)}`, {
      method: 'DELETE',
    });
    await refreshState();
  };

  const handleSendHarajMessage = async (
    listingId: string,
    payload: { text: string; offerAmount?: number }
  ): Promise<HarajMessage> => {
    const res = await apiFetch(
      `/api/haraj/listings/${encodeURIComponent(listingId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    const data = (await res.json()) as { message: HarajMessage };
    await refreshState();
    return data.message;
  };

  const handleReportHarajListing = async (
    listingId: string,
    payload: { reason: string; details?: string }
  ) => {
    await apiFetch(
      `/api/haraj/listings/${encodeURIComponent(listingId)}/reports`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    await refreshState();
  };

  const handleCreateHarajEscrowOrder = async (
    listingId: string,
    payload: {
      dropoffGovernorate: string;
      dropoffDistrict: string;
      dropoffAddress: string;
      customerPhone?: string;
      paymentMethod: WalletProvider;
      paymentReference?: string;
      payFromWallet?: boolean;
      currencyCode?: SupportedCurrencyCode;
    }
  ): Promise<{ listing: HarajListing; order: PlatformOrder }> => {
    const res = await apiFetch(
      `/api/haraj/listings/${encodeURIComponent(listingId)}/escrow-order`,
      {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          currencyCode: payload.currencyCode || activeCurrency,
        }),
      }
    );
    const data = (await res.json()) as {
      listing: HarajListing;
      order: PlatformOrder;
    };
    await refreshState();
    return data;
  };

  const handleModerateHarajReport = async (
    reportId: string,
    payload: {
      action: 'dismiss' | 'suspend_listing' | 'restore_listing';
      moderationNote?: string;
    }
  ) => {
    await apiFetch(
      `/api/admin/haraj/reports/${encodeURIComponent(reportId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    await refreshState();
  };

  const handleToggleHarajListingStatus = async (
    listingId: string,
    status: HarajListing['status'],
    moderationNote?: string
  ) => {
    await apiFetch(`/api/haraj/listings/${encodeURIComponent(listingId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, moderationNote }),
    });
    await refreshState();
  };

  const handleActivateRealEstateSubscription = async () => {
    const res = await apiFetch('/api/real-estate/subscription/activate', {
      method: 'POST',
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    await refreshState();
    notifySystem(
      data.message || 'تم تفعيل اشتراك نشر إعلانات العقارات بنجاح.',
      'success'
    );
  };

  const handleCreateRealEstateAd = async (payload: {
    title: string;
    description: string;
    category: RealEstateCategory;
    listingType: RealEstateListingType;
    price: number;
    periodLabel?: string;
    areaSquareMeters?: number;
    areaLocalMeasure?: string;
    roomsCount?: number;
    bathroomsCount?: number;
    floorsCount?: number;
    furnishingStatus?: 'furnished' | 'unfurnished' | 'semi_furnished';
    amenities: string[];
    governorate: string;
    district: string;
    address: string;
    lat?: number;
    lng?: number;
    contactPhone?: string;
    images: string[];
    videoUrl?: string;
    feeWalletProvider?: WalletProvider;
    feePaymentReference?: string;
    paymentReceiptPhoto?: string;
    currencyCode?: SupportedCurrencyCode;
  }) => {
    await apiFetch('/api/real-estate', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        currencyCode: payload.currencyCode || activeCurrency,
      }),
    });
    await refreshState();
  };

  const handleRenewRealEstateAd = async (
    adId: string,
    payload: {
      paymentMethod?: 'wallet' | 'transfer_ref';
      feeWalletProvider?: WalletProvider;
      feePaymentReference?: string;
      paymentReceiptPhoto?: string;
    }
  ) => {
    await apiFetch(`/api/real-estate/${encodeURIComponent(adId)}/renew`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleTerminateRealEstateAd = async (adId: string) => {
    await apiFetch(`/api/real-estate/${encodeURIComponent(adId)}/terminate`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
    await refreshState();
  };

  const handleDeleteRealEstateAd = async (adId: string) => {
    await apiFetch(`/api/real-estate/${encodeURIComponent(adId)}`, {
      method: 'DELETE',
    });
    await refreshState();
  };

  const handleApproveRealEstateAd = async (adId: string) => {
    await apiFetch(
      `/api/admin/real-estate/${encodeURIComponent(adId)}/approve`,
      {
        method: 'PATCH',
        body: JSON.stringify({}),
      }
    );
    await refreshState();
  };

  const handleRejectRealEstateAd = async (adId: string, reason: string) => {
    await apiFetch(
      `/api/admin/real-estate/${encodeURIComponent(adId)}/reject`,
      {
        method: 'PATCH',
        body: JSON.stringify({ reason }),
      }
    );
    await refreshState();
  };

  const handleToggleVerifyRealEstateAd = async (
    adId: string,
    verified: boolean
  ) => {
    await apiFetch(
      `/api/admin/real-estate/${encodeURIComponent(adId)}/verify`,
      {
        method: 'PATCH',
        body: JSON.stringify({ verified }),
      }
    );
    await refreshState();
  };

  const handleCreatePaymentMethod = async (
    method: Partial<CustomPaymentMethod>
  ) => {
    await apiFetch('/api/admin/payment-methods', {
      method: 'POST',
      body: JSON.stringify(method),
    });
    await refreshState();
  };

  const handleUpdatePaymentMethod = async (
    id: string,
    patch: Partial<CustomPaymentMethod>
  ) => {
    await apiFetch(`/api/admin/payment-methods/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await refreshState();
  };

  const handleDeletePaymentMethod = async (id: string) => {
    await apiFetch(`/api/admin/payment-methods/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    await refreshState();
  };

  const handleReportContent = async (payload: {
    targetType: ContentReportTargetType;
    targetId: string;
    reason: string;
    details?: string;
  }) => {
    const res = await apiFetch('/api/moderation/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await refreshState();
    return res as { quarantined?: boolean };
  };

  const handleModerateContentItem = async (
    targetType: ContentReportTargetType,
    targetId: string,
    payload: {
      action: 'approve' | 'quarantine' | 'reject';
      moderationNote?: string;
      issueWarning?: boolean;
      suspendOwner?: boolean;
    }
  ) => {
    await apiFetch(
      `/api/admin/moderation/items/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    await refreshState();
  };

  const handleResolveContentReport = async (
    reportId: string,
    payload: {
      action: 'dismiss' | 'quarantine' | 'reject' | 'restore';
      moderationNote?: string;
      issueWarning?: boolean;
    }
  ) => {
    await apiFetch(
      `/api/admin/moderation/reports/${encodeURIComponent(reportId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    await refreshState();
  };

  const handleSaveModerationSettings = async (next: ModerationSettings) => {
    await apiFetch('/api/admin/moderation/settings', {
      method: 'PUT',
      body: JSON.stringify(next),
    });
    await refreshState();
  };

  const handleLogout = async (forgetSavedCredentials?: boolean) => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(),
      });
    } catch {
      // Clear local session regardless
    }
    if (forgetSavedCredentials) {
      clearSavedLogin();
    }
    clearCachedUserBootstrap(currentUser?.id);
    loadedScopeRevisionRef.current.clear();
    etagByRequestKeyRef.current.clear();
    sessionTokenRef.current = null;
    syncSessionTokenStorage(null);
    setCurrentUser(null);
    setAuthModalOpen(false);
    setAiDrawerOpen(false);
    setHarajShippingDraft(null);
    setRealEstateTransportDraft(null);
    setCraftsmanServiceDraft(null);
    setState((prev) => ({
      ...prev,
      users: [],
      storeMemberships: [],
      orders: [],
      craftQuotes: [],
      favoriteStores: [],
      transactions: [],
      chatMessages: [],
      auditLogs: [],
      platformDocuments: [],
      directTransportRequests: [],
      transportBids: [],
      harajMessages: [],
      harajReports: [],
      contentReports: [],
      driverWallet: undefined,
      driverWallets: [],
      customerTrustScore: undefined,
      customerTrustScores: [],
      notifications: [],
      notificationPreferences: undefined,
      storageRequests: [],
    }));
  };

  const gmpQuotaBanner =
    gmpQuotaExceeded && !gmpBannerDismissed ? (
      <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm flex items-center justify-center gap-3">
        <span>
          Google Maps Platform quota reached. If you are the app owner, visit{' '}
          <a
            href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
            target="_blank"
            rel="noopener noreferrer"
            className="underline font-semibold text-amber-950 hover:text-amber-800"
          >
            maps developer site
          </a>{' '}
          for instructions to update your account.
        </span>
        <button
          type="button"
          onClick={() => setGmpBannerDismissed(true)}
          aria-label="إغلاق التنبيه"
          className="text-amber-900 hover:text-amber-700 font-bold px-2 py-0.5 rounded cursor-pointer"
        >
          ×
        </button>
      </div>
    ) : null;

  if (!currentUser) {
    const handleGuestAuthComplete = (
      user: PlatformUser,
      updatedConfig?: CommissionConfig,
      token?: string
    ) => {
      if (token) {
        sessionTokenRef.current = token;
        syncSessionTokenStorage(token);
      }
      setCurrentUser(user);
      if (updatedConfig) {
        setState((prev) => ({ ...prev, config: updatedConfig }));
      }
      const nextSec =
        initialTrackCode && canAccessSection(user, 'tracking')
          ? 'tracking'
          : defaultSectionForUser(user);
      setActiveSection(nextSec);
      const guestSid = getOrCreateGuestSessionId();
      if (guestSid && user.accountStatus === 'active') {
        void fetch('/api/engagement/guest-merge', {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }, token || null),
          credentials: 'include',
          body: JSON.stringify({ sessionId: guestSid }),
        }).catch(() => {});
      }
      if (user.accountStatus === 'active') {
        void fetchScopedState({
          tokenOverride: token || null,
          targetSection: nextSec,
        });
      }
    };

    return (
      <>
        {gmpQuotaBanner}
        <Suspense
          fallback={
            <div
              dir="rtl"
              className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-700 dark:text-stone-300 flex items-center justify-center text-sm"
            >
              جاري فتح السوق...
            </div>
          }
        >
          <GuestMarketplaceShell
            governorates={state.governorates}
            config={state.config}
            mapsApiKey={mapsApiKey}
            onAuthSuccess={handleGuestAuthComplete}
            AuthGatewayComponent={LazyAuthGatewayView}
          />
        </Suspense>
        <AppAutoUpdateWatcher enableGuestStream />
        <OfflineIndicator />
      </>
    );
  }

  const entryCheck = canUserEnterApp(currentUser);
  if (!entryCheck.allowed) {
    return (
      <>
        {gmpQuotaBanner}
        <Suspense fallback={<SectionLoadingFallback />}>
          <LazyPendingApprovalView
            user={currentUser}
            supportWhatsappNumber={state.config.supportWhatsappNumber}
            apkDownloadUrl={state.config.apkDownloadUrl}
            siteContent={state.config.siteContent}
            onRefreshStatus={async () => {
              await refreshCurrentSession();
            }}
            onLogout={() => {
              handleLogout(false);
            }}
          />
        </Suspense>
        <AppAutoUpdateWatcher enableGuestStream />
        <OfflineIndicator />
      </>
    );
  }

  const hasBusinessAccess = Boolean(
    currentUser &&
      (hasPermission(currentUser, 'business_erp') ||
        (hasPermission(currentUser, 'merchant_portal') &&
          currentUser.role !== 'craftsman') ||
        (state.storeMemberships && state.storeMemberships.length > 0) ||
        hasPermission(currentUser, 'admin_dashboard'))
  );

  const sectionPermitted = canAccessSection(
    currentUser,
    activeSection,
    hasBusinessAccess
  );

  const mergedSiteContent = mergeSiteContent(state.config.siteContent);
  const activeShellMode = resolveAppShellMode(mergedSiteContent.appShellMode);
  const activeSurfaceTheme = resolvePlatformSurfaceTheme(
    mergedSiteContent.platformSurfaceTheme
  );
  const activeCardStyle = resolvePlatformCardStyle(
    mergedSiteContent.platformCardStyle
  );

  return (
    <LiveCharacterProvider
      currentUser={currentUser}
      activeSection={activeSection}
      easyMode={easyMode}
      orders={state.orders}
      stores={state.stores}
      governorates={state.governorates}
      driverWallet={state.driverWallet}
      pendingApprovalsCount={
        state.users.filter((u) => u.accountStatus === 'pending_approval').length
      }
      roleEntryOverrides={state.config.roleEntryPermissions}
      helperCharactersConfig={state.config.aiAssistantSettings?.helperCharactersConfig}
      aiAssistantSettings={state.config.aiAssistantSettings}
      productsCount={state.products.length}
      cheapestProductTitle={
        state.products.length > 0
          ? state.products.reduce((min, p) => (p.price > 0 && p.price < min.price ? p : min)).title
          : undefined
      }
      cheapestProductPrice={
        state.products.length > 0
          ? state.products.reduce((min, p) => (p.price > 0 && p.price < min.price ? p : min)).price
          : undefined
      }
      onNavigateSection={(sec) => {
        if (easyMode) setEasyMode(false);
        setActiveSection(sec);
      }}
      onNavigateAdminTab={(tabId) => {
        if (easyMode) setEasyMode(false);
        setActiveSection('admin');
        setActiveAdminTab(tabId);
        setAdminTabRequest({ tab: tabId, token: Date.now() });
      }}
      onInspectOrder={(orderId) => {
        if (easyMode) setEasyMode(false);
        setSelectedOrderId(orderId);
        setActiveSection('tracking');
      }}
      onSelectMatch={(item) => {
        if (easyMode) setEasyMode(false);
        if (item.kind === 'real_estate') {
          setActiveSection('real_estate');
        } else if (item.kind === 'haraj') {
          setActiveSection('haraj');
        } else if (item.kind === 'store') {
          setDeepLinkStoreId(item.id);
          setActiveSection('storefront');
        } else {
          const matchedProd = state.products.find((p) => p.id === item.id);
          if (matchedProd) {
            setDeepLinkStoreId(matchedProd.storeId);
          }
          setActiveSection('storefront');
        }
      }}
      onUpdateOrderStatus={async (orderId, status) => {
        await handleUpdateOrderStatus(orderId, status);
      }}
      onRefreshState={async () => {
        await refreshState();
      }}
      onOpenAuth={() => setAuthModalOpen(true)}
    >
    <div
      dir="rtl"
      data-app-shell={activeShellMode.id}
      data-platform-theme={activeSurfaceTheme.id}
      data-comprehensive-theme={mergedSiteContent.activeComprehensiveTheme || 'yemen_emerald_clean'}
      data-density={mergedSiteContent.uiDensity || 'balanced'}
      data-card-style={activeCardStyle.id}
      data-display-fit={displayPrefs.displayFit}
      data-bottom-nav={displayPrefs.bottomNavEnabled ? 'on' : 'off'}
      className="min-h-screen kanz-theme-root transition-colors duration-200"
    >
      {gmpQuotaBanner}
      {easyMode ? (
        <Suspense fallback={<SectionLoadingFallback />}>
          <LazyEasyModeView
            stores={state.stores}
            products={state.products}
            orders={state.orders}
            craftQuotes={state.craftQuotes}
            harajListings={state.harajListings}
            governorates={state.governorates}
            config={state.config}
            currentUser={currentUser}
            customerTrustScore={state.customerTrustScore}
            onExitEasyMode={() => setEasyMode(false)}
            onNavigateFullSection={(sec: AppSection) => {
              setEasyMode(false);
              setActiveSection(sec);
            }}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenStoreNotifications={() => setStoreNotificationsOpen(true)}
            onOpenAiAssistant={() => setAiDrawerOpen(true)}
            onOpenLiveAssistant={() =>
              dispatchOpenCharacterDialogue({ mode: 'live' })
            }
            unreadNotificationsCount={
              (state.notifications || []).filter((n) => !n.read).length
            }
            apkDownloadUrl={state.config.apkDownloadUrl}
            onPlaceOrder={handlePlaceOrder}
            onConfirmReceipt={handleConfirmReceipt}
            onRequestCraftQuote={handleRequestCraftQuote}
            onCreateDirectTransport={handleCreateDirectTransport}
            activeCurrency={activeCurrency}
            onChangeCurrency={handleChangeCurrency}
            realEstateAds={state.realEstateAds}
            transactions={state.transactions}
            onTopupWallet={handleTopupWallet}
            onWithdrawPayout={handleWithdrawPayout}
          />
        </Suspense>
      ) : (
        <AppWorkspaceShell
          shellMode={activeShellMode.id}
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          onPrefetchSection={handlePrefetchSection}
          currentUser={currentUser}
          hasBusinessAccess={hasBusinessAccess}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenAiAssistant={() => setAiDrawerOpen(true)}
          onOpenStoreNotifications={() => setStoreNotificationsOpen(true)}
          unreadNotificationsCount={
            (state.notifications || []).filter((n) => !n.read).length
          }
          voiceAlertsEnabled={Boolean(state.notificationPreferences?.voiceReadoutEnabled)}
          onToggleVoiceAlerts={() => void handleToggleVoiceAlerts()}
          onOpenRoleGuide={handleOpenRoleGuide}
          liteMode={liteMode}
          onToggleLiteMode={() => setLiteMode((v) => !v)}
          easyMode={easyMode}
          onToggleEasyMode={() => setEasyMode((v) => !v)}
          apkDownloadUrl={state.config.apkDownloadUrl}
          siteContent={mergedSiteContent}
          displayPrefs={displayPrefs}
          onChangeDisplayPrefs={handleChangeDisplayPrefs}
          onResetDisplayPrefs={handleResetDisplayPrefs}
          currencyConfig={state.config.currencyConfig}
          activeCurrency={activeCurrency}
          onChangeCurrency={handleChangeCurrency}
          announcementBar={
            <>
              <OfflineStatusBanner />
              <GlobalAnnouncementBar
                config={state.config}
                onNavigateSection={setActiveSection}
              />
            </>
          }
        >
      <main
        className={
          displayPrefs.bottomNavEnabled
            ? displayPrefs.bottomNavDesktopVisible &&
              activeShellMode.id !== 'floating_dock'
              ? 'pb-32 lg:pb-24'
              : 'pb-32 lg:pb-12'
            : 'pb-20 lg:pb-10'
        }
      >
        {loading && state.stores.length === 0 ? (
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-5" aria-busy="true" aria-label="جاري تحميل البيانات">
            <div className="h-28 rounded-2xl kanz-skeleton" />
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                <div key={i} className="space-y-2.5">
                  <div className="aspect-[4/3] rounded-2xl kanz-skeleton" />
                  <div className="h-3.5 w-3/4 rounded kanz-skeleton" />
                  <div className="h-3 w-1/2 rounded kanz-skeleton" />
                </div>
              ))}
            </div>
          </div>
        ) : !sectionPermitted ? (
          <div className="max-w-xl mx-auto px-6 py-16 text-center">
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-8 space-y-4">
              <h1 className="text-xl font-bold text-[#121619]">
                الوصول مقيد وفق نظام الصلاحيات (RBAC)
              </h1>
              <p className="text-sm text-[#4B5563]">
                الحساب الحالي ({currentUser?.name}) لا يمتلك صلاحية الدخول إلى
                هذا القسم. يمكنك الانتقال إلى بوابتك المخصصة أو تبديل الحساب.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setActiveSection(defaultSectionForUser(currentUser))
                  }
                  className="px-5 py-2.5 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg cursor-pointer"
                >
                  الانتقال إلى بوابتك المصرح بها
                </button>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="px-5 py-2.5 text-xs font-semibold border border-[#D1CEC5] bg-white rounded-lg cursor-pointer"
                >
                  تبديل الحساب / تعديل البيانات
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <ContextualGuideStrip
              activeSection={activeSection}
              currentUser={currentUser}
              hasBusinessAccess={hasBusinessAccess}
              isDismissed={dismissedGuideSections.includes(activeSection)}
              onDismiss={() => handleDismissGuideStrip(activeSection)}
              onOpenGuide={handleOpenRoleGuide}
              onNavigateSection={setActiveSection}
            />
            <Suspense fallback={<SectionLoadingFallback />}>
            {activeSection === 'storefront' && (
              <LazyStorefrontView
                categories={state.categories}
                stores={state.stores}
                products={state.products}
                publishedOffers={state.publishedOffers}
                orders={state.orders}
                transactions={state.transactions}
                harajCount={state.harajListings.length}
                realEstateCount={state.realEstateAds.length}
                governorates={state.governorates}
                config={state.config}
                currentUser={currentUser}
                mapsApiKey={mapsApiKey}
                customerTrustScore={state.customerTrustScore}
                initialStoreId={deepLinkStoreId}
                favoriteStoreIds={state.favoriteStores
                  .filter((f) => f.userId === currentUser.id)
                  .map((f) => f.storeId)}
                followedStoreIds={(
                  state.notificationPreferences?.followedStores || []
                ).map((f) => f.targetId)}
                followedProductIds={(
                  state.notificationPreferences?.followedProducts || []
                ).map((f) => f.targetId)}
                craftQuotes={state.craftQuotes}
                reorderPayload={reorderPayload}
                onPlaceOrder={handlePlaceOrder}
                onToggleFavoriteStore={handleToggleFavoriteStore}
                onToggleFollowStore={handleToggleFollowStore}
                onToggleFollowProduct={handleToggleFollowProduct}
                onRequestCraftQuote={handleRequestCraftQuote}
                onAcceptCraftQuote={handleAcceptCraftQuote}
                craftsmanServiceDraft={craftsmanServiceDraft}
                onClearCraftsmanServiceDraft={() =>
                  setCraftsmanServiceDraft(null)
                }
                onInspectOrder={(orderId: string) => {
                  setSelectedOrderId(orderId);
                  setActiveSection('tracking');
                }}
                onOpenAuth={() => setAuthModalOpen(true)}
                onNavigateSection={setActiveSection}
                reviews={state.reviews || []}
                activeCurrency={activeCurrency}
                onChangeCurrency={handleChangeCurrency}
                onSubmitQuickReview={handleSubmitQuickReview}
                onReportContent={handleReportContent}
              />
            )}

            {activeSection === 'transport' && (
              <LazyDirectTransportView
                governorates={state.governorates}
                config={state.config}
                currentUser={currentUser}
                requests={state.directTransportRequests}
                bids={state.transportBids}
                harajShippingDraft={harajShippingDraft}
                onClearHarajDraft={() => setHarajShippingDraft(null)}
                realEstateTransportDraft={realEstateTransportDraft}
                onClearRealEstateDraft={() => setRealEstateTransportDraft(null)}
                onOpenAuth={() => setAuthModalOpen(true)}
                onInspectOrder={(orderId: string) => {
                  setSelectedOrderId(orderId);
                  setActiveSection('tracking');
                }}
                onCreateRequest={handleCreateDirectTransport}
                onAcceptBid={handleAcceptTransportBid}
                onCancelRequest={handleCancelDirectTransport}
                onNavigateSection={setActiveSection}
                activeCurrency={activeCurrency}
                onChangeCurrency={handleChangeCurrency}
              />
            )}

            {activeSection === 'haraj' && (
              <LazyHarajMarketplaceView
                listings={state.harajListings}
                messages={state.harajMessages}
                governorates={state.governorates}
                config={state.config}
                currentUser={currentUser}
                onOpenAuth={() => setAuthModalOpen(true)}
                onCreateListing={handleCreateHarajListing}
                onActivateSubscription={handleActivateHarajSubscription}
                onUpdateListing={handleUpdateHarajListing}
                onDeleteListing={handleDeleteHarajListing}
                onSendMessage={handleSendHarajMessage}
                onReportListing={handleReportHarajListing}
                onCreateEscrowOrder={handleCreateHarajEscrowOrder}
                onRequestDriverForListing={(draft: any) => {
                  setHarajShippingDraft(draft);
                  setActiveSection('transport');
                }}
                onRequestCraftsmanService={(draft: any) => {
                  setCraftsmanServiceDraft(draft);
                  setActiveSection('storefront');
                }}
                onInspectOrder={(orderId: string) => {
                  setSelectedOrderId(orderId);
                  setActiveSection('tracking');
                }}
                onNavigateSection={setActiveSection}
                activeCurrency={activeCurrency}
                onChangeCurrency={handleChangeCurrency}
              />
            )}

            {activeSection === 'real_estate' && (
              <LazyRealEstateView
                ads={state.realEstateAds}
                governorates={state.governorates}
                config={state.config}
                currentUser={currentUser}
                onOpenAuth={() => setAuthModalOpen(true)}
                onCreateAd={handleCreateRealEstateAd}
                onRenewAd={handleRenewRealEstateAd}
                onTerminateAd={handleTerminateRealEstateAd}
                onDeleteAd={handleDeleteRealEstateAd}
                onBookTransportForProperty={(ad: any) => {
                  setRealEstateTransportDraft(ad);
                  setActiveSection('transport');
                }}
                onRequestCraftsmanService={(draft: any) => {
                  setCraftsmanServiceDraft(draft);
                  setActiveSection('storefront');
                }}
                onNavigateSection={setActiveSection}
                onReportContent={handleReportContent}
                onActivateSubscription={handleActivateRealEstateSubscription}
                activeCurrency={activeCurrency}
                onChangeCurrency={handleChangeCurrency}
              />
            )}

            {activeSection === 'healthcare' && (
              <LazyHealthcareView
                currentUser={currentUser}
                governorates={state.governorates}
                mapsApiKey={mapsApiKey}
                onOpenAuth={() => setAuthModalOpen(true)}
              />
            )}

            {activeSection === 'jobs' && (
              <LazyJobsView
                currentUser={currentUser}
                governorates={state.governorates}
                onOpenAuth={() => setAuthModalOpen(true)}
              />
            )}

            {activeSection === 'tracking' && (
              <LazyOrderTrackingView
                orders={state.orders}
                stores={state.stores}
                config={state.config}
                selectedOrderId={selectedOrderId}
                onSelectOrder={setSelectedOrderId}
                chatMessages={state.chatMessages}
                currentUser={currentUser}
                supportNumber={state.config.supportWhatsappNumber}
                mapsApiKey={mapsApiKey}
                onSendMessage={handleSendMessage}
                onConfirmReceipt={handleConfirmReceipt}
                onDisputeOrder={handleDisputeOrder}
                onOpenBoxDispute={handleOpenBoxDispute}
                onCancelOrder={handleCancelOrder}
                onReorder={handleReorder}
                onRefreshNow={() => refreshState()}
                lastSyncedAt={lastSyncedAt}
                activeCurrency={activeCurrency}
                onChangeCurrency={handleChangeCurrency}
              />
            )}

            {activeSection === 'driver' && (
              <LazyDriverPortalView
                orders={state.orders}
                users={state.users}
                transactions={state.transactions}
                driverWallet={state.driverWallet}
                governorates={state.governorates}
                config={state.config}
                currentUser={currentUser}
                directRequests={state.directTransportRequests}
                transportBids={state.transportBids}
                onAcceptOrder={handleAcceptOrder}
                onUpdateStatus={handleUpdateOrderStatus}
                onConfirmPickup={handleConfirmPickup}
                onRequestDoorstepQr={handleRequestDoorstepQr}
                onConfirmDoorstepWebhook={handleConfirmDoorstepWebhook}
                onRejectCodOrder={handleRejectCodOrder}
                onUpdateOrderLocation={handleUpdateOrderLocation}
                onSettleTransfer={handleSettleTransfer}
                onToggleOnline={handleToggleOnline}
                onUpdateDriverProfile={handleUpdateProfile}
                onWithdrawPayout={handleWithdrawPayout}
                onTopupWallet={handleTopupWallet}
                onAcceptDirectTransport={handleAcceptDirectTransportInstant}
                onSubmitTransportBid={handleSubmitTransportBid}
                onInspectTracking={(orderId: string) => {
                  setSelectedOrderId(orderId);
                  setActiveSection('tracking');
                }}
                onNavigateSection={setActiveSection}
                activeCurrency={activeCurrency}
                onChangeCurrency={handleChangeCurrency}
                notifications={state.notifications || []}
                voiceAlertsEnabled={Boolean(state.notificationPreferences?.voiceReadoutEnabled)}
                voiceReadoutRate={state.notificationPreferences?.voiceReadoutRate}
                onToggleVoiceAlerts={() => void handleToggleVoiceAlerts()}
                onMarkNotificationRead={handleMarkNotificationRead}
                onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
                onOpenNotificationsCenter={() => setStoreNotificationsOpen(true)}
              />
            )}

            {activeSection === 'craftsman' && (
              <LazyCraftsmanPortalView
                categories={state.categories}
                stores={state.stores}
                products={state.products}
                orders={state.orders}
                craftQuotes={state.craftQuotes}
                users={state.users}
                transactions={state.transactions}
                governorates={state.governorates}
                config={state.config}
                currentUser={currentUser}
                onAddProduct={handleAddProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
                onUpdateStore={handleUpdateStore}
                onUpdateUserProfile={handleUpdateProfile}
                onCreateCategory={handleCreateCategory}
                onUpdateCraftQuote={handleUpdateCraftQuote}
                onUpdateOrderStatus={handleUpdateOrderStatus}
                onWithdrawPayout={handleWithdrawPayout}
                activeCurrency={activeCurrency}
                onChangeCurrency={handleChangeCurrency}
              />
            )}

            {activeSection === 'medical' && (
              <LazyMedicalPortalView
                currentUser={currentUser}
                governorates={state.governorates}
                onNavigateSection={(sec: AppSection) => setActiveSection(sec)}
              />
            )}

            {activeSection === 'doctor' && (
              <LazyDoctorPortalView
                currentUser={currentUser}
                notify={(
                  title: string,
                  body?: string,
                  type?: 'success' | 'info' | 'warning' | 'error'
                ) => {
                  notifySystem(body ? `${title}: ${body}` : title, type || 'info');
                }}
              />
            )}

            {(activeSection === 'merchant' ||
              (activeSection === 'business' && hasBusinessAccess)) && (
              <LazyMerchantPortalView
                categories={state.categories}
                stores={state.stores}
                products={state.products}
                businessOffers={state.publishedOffers}
                barcodeCatalog={state.barcodeCatalog || []}
                orders={state.orders}
                users={state.users}
                transactions={state.transactions}
                governorates={state.governorates}
                config={state.config}
                currentUser={currentUser}
                authHeaders={authHeaders}
                initialTab={
                  activeSection === 'business' ? 'accounting' : merchantInitialTab
                }
                storeMemberships={state.storeMemberships || []}
                hasBusinessAccess={hasBusinessAccess}
                onAddProduct={handleAddProduct}
                onUpdateProduct={handleUpdateProduct}
                onReorderProducts={handleReorderStoreProducts}
                onDeleteProduct={handleDeleteProduct}
                onCreateStore={handleCreateStore}
                onUpdateStore={handleUpdateStore}
                onCreateCategory={handleCreateCategory}
                onUpdateOrderStatus={handleUpdateOrderStatus}
                onWithdrawPayout={handleWithdrawPayout}
                onRefreshState={refreshState}
                onInspectOrder={(orderId: string) => {
                  setSelectedOrderId(orderId);
                  setActiveSection('tracking');
                }}
                storageRequests={state.storageRequests || []}
                activeCurrency={activeCurrency}
                onChangeCurrency={handleChangeCurrency}
                onCreateStorageRequest={handleCreateStorageRequest}
                onUpdateStorageRequest={handleUpdateStorageRequest}
                onAdjustProductStock={handleAdjustProductStock}
              />
            )}

            {activeSection === 'admin' && (
              <LazyAdminDashboardView
                currentUser={currentUser}
                categories={state.categories}
                users={state.users}
                stores={state.stores}
                products={state.products}
                orders={state.orders}
                craftQuotes={state.craftQuotes}
                transactions={state.transactions}
                chatMessages={state.chatMessages}
                auditLogs={state.auditLogs}
                platformDocuments={state.platformDocuments || []}
                config={state.config}
                governorates={state.governorates}
                onSaveConfig={handleSaveConfig}
                onUpdateGovernorate={handleUpdateGovernorate}
                onAddGovernorate={handleAddGovernorate}
                onUpdateUserStatus={handleUpdateUserStatus}
                onEditUserFull={handleEditUserFull}
                onAddStaff={handleAddStaff}
                onCreateCategory={handleCreateCategory}
                onUpdateCategory={handleUpdateCategory}
                onDeleteCategory={handleDeleteCategory}
                onUpdateStore={handleUpdateStore}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
                onAdminUpdateOrderStatus={handleUpdateOrderStatus}
                onSaveRoleEntryPermissions={handleSaveRoleEntryPermissions}
                onVerifyTransaction={handleVerifyTransaction}
                onRejectTransaction={handleRejectTransaction}
                onVerifyOrderPayment={handleVerifyOrderPayment}
                onDistributeSettlement={handleDistributeSettlement}
                onResolveOrderDispute={handleResolveOrderDispute}
                onSendSupportChat={handleSendMessage}
                onConfirmWhatsappOtp={handleConfirmAdminOtp}
                onFetchOtpQueue={handleFetchOtpQueue}
                onAcknowledgeDocument={handleAcknowledgeDocument}
                directTransportRequests={state.directTransportRequests}
                transportBids={state.transportBids}
                harajListings={state.harajListings}
                harajReports={state.harajReports}
                onModerateHarajReport={handleModerateHarajReport}
                onToggleHarajListingStatus={handleToggleHarajListingStatus}
                realEstateAds={state.realEstateAds}
                onApproveRealEstateAd={handleApproveRealEstateAd}
                onRejectRealEstateAd={handleRejectRealEstateAd}
                onTerminateRealEstateAd={handleTerminateRealEstateAd}
                onToggleVerifyRealEstateAd={handleToggleVerifyRealEstateAd}
                onCreatePaymentMethod={handleCreatePaymentMethod}
                onUpdatePaymentMethod={handleUpdatePaymentMethod}
                onDeletePaymentMethod={handleDeletePaymentMethod}
                driverWallets={state.driverWallets || []}
                customerTrustScores={state.customerTrustScores || []}
                onVerifyDriverRemittance={handleVerifyDriverRemittance}
                onInspectOrder={(orderId: string) => {
                  setSelectedOrderId(orderId);
                  setActiveSection('tracking');
                }}
                onPreviewStorefront={() => setActiveSection('storefront')}
                storageRequests={state.storageRequests || []}
                activeCurrency={activeCurrency}
                onChangeCurrency={handleChangeCurrency}
                onCreateStorageRequest={handleCreateStorageRequest}
                onUpdateStorageRequest={handleUpdateStorageRequest}
                onAdjustProductStock={handleAdjustProductStock}
                contentReports={state.contentReports || []}
                onModerateContentItem={handleModerateContentItem}
                onResolveContentReport={handleResolveContentReport}
                onSaveModerationSettings={handleSaveModerationSettings}
                externalTabRequest={adminTabRequest}
                onActiveTabChange={setActiveAdminTab}
                onNavigateSection={setActiveSection}
              />
            )}
            </Suspense>
          </>
        )}
        <SiteFooter config={state.config} onNavigateSection={setActiveSection} />
      </main>
      </AppWorkspaceShell>
      )}

      {!easyMode && (
        <MobileBottomNav
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          onPrefetchSection={handlePrefetchSection}
          currentUser={currentUser}
          hasBusinessAccess={hasBusinessAccess}
          siteContent={mergedSiteContent}
          displayPrefs={displayPrefs}
          shellMode={activeShellMode.id}
          activeOrdersCount={
            state.orders.filter(
              (o) =>
                o.customerId === currentUser.id &&
                o.status !== 'delivered' &&
                o.status !== 'cancelled'
            ).length
          }
        />
      )}

      <AppAutoUpdateWatcher />
      <OfflineIndicator />

      {/* Kanz Live replaced by the persistent pure-voice FloatingVoiceCharacter */}

      {aiDrawerOpen && (
        <Suspense fallback={null}>
          <LazyAiAssistantWidget
            open={aiDrawerOpen}
            onClose={() => setAiDrawerOpen(false)}
            currentUser={currentUser}
            aiSettings={state.config.aiAssistantSettings}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenLiveAssistant={() => {
              setAiDrawerOpen(false);
              dispatchOpenCharacterDialogue({ mode: 'live' });
            }}
            onNavigateSection={setActiveSection}
            onInspectOrder={(orderId: string) => {
              setSelectedOrderId(orderId);
              setActiveSection('tracking');
            }}
            onSelectMatch={(item: AiMatchedItem) => {
              if (item.kind === 'real_estate') {
                setActiveSection('real_estate');
              } else if (item.kind === 'haraj') {
                setActiveSection('haraj');
              } else if (item.kind === 'store') {
                setDeepLinkStoreId(item.id);
                setActiveSection('storefront');
              } else {
                const matchedProd = state.products.find((p) => p.id === item.id);
                if (matchedProd) {
                  setDeepLinkStoreId(matchedProd.storeId);
                }
                setActiveSection('storefront');
              }
            }}
          />
        </Suspense>
      )}

      {authModalOpen && (
        <Suspense fallback={null}>
          <LazyAuthOtpModal
            isOpen={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            governorates={state.governorates}
            currentUser={currentUser}
            mapsApiKey={mapsApiKey}
            transactions={state.transactions}
            stores={state.stores}
            paymentMethods={state.config.paymentMethods}
            liteMode={liteMode}
            onToggleLiteMode={() => setLiteMode((v) => !v)}
            hasBusinessAccess={hasBusinessAccess}
            onNavigateSection={(sec: AppSection) => setActiveSection(sec)}
            supportNumber={state.config.supportWhatsappNumber}
            onUpdateProfile={handleUpdateProfile}
            onTopupWallet={handleTopupWallet}
            onLogout={(forgetSavedCredentials?: boolean) => {
              handleLogout(forgetSavedCredentials);
            }}
          />
        </Suspense>
      )}

      {storeNotificationsOpen && (
        <Suspense fallback={null}>
          <LazyStoreNotificationPrefsModal
            isOpen={storeNotificationsOpen}
            onClose={() => setStoreNotificationsOpen(false)}
            stores={state.stores}
            products={state.products}
            favoriteStoreIds={state.favoriteStores
              .filter((f) => currentUser && f.userId === currentUser.id)
              .map((f) => f.storeId)}
            currentUser={currentUser}
            notifications={state.notifications || []}
            preferences={
              state.notificationPreferences ||
              (currentUser
                ? createDefaultNotificationPreferences(
                    currentUser.id,
                    currentUser.role
                  )
                : null)
            }
            authHeaders={() => authHeaders()}
            onSavePreferences={handleSaveNotificationPreferences}
            onToggleFollowTarget={handleToggleFollowNotificationTarget}
            onMarkNotificationRead={handleMarkNotificationRead}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            onDeleteNotification={handleDeleteNotification}
            onSendTestNotification={handleSendTestNotification}
            onNavigateNotification={handleNavigateNotification}
          />
        </Suspense>
      )}

      {enhancementsModalOpen && (
        <Suspense fallback={null}>
          <LazyPlatformEnhancementsModal
            isOpen={enhancementsModalOpen}
            onClose={() => setEnhancementsModalOpen(false)}
            currentUser={currentUser}
            governorates={state.governorates}
            onVoiceSearch={(transcript: string) => {
              setEnhancementsModalOpen(false);
              setActiveSection('storefront');
            }}
          />
        </Suspense>
      )}

      {roleGuideOpen && (
        <Suspense fallback={null}>
          <LazyRoleGuideDrawer
            isOpen={roleGuideOpen}
            onClose={() => setRoleGuideOpen(false)}
            activeSection={activeSection}
            initialTab={roleGuideTab}
            currentUser={currentUser}
            hasBusinessAccess={hasBusinessAccess}
            onNavigateSection={setActiveSection}
            onRequestAuth={() => setAuthModalOpen(true)}
            dismissedStripsCount={dismissedGuideSections.length}
            onRestoreDismissedStrips={handleRestoreGuideStrips}
          />
        </Suspense>
      )}
      <FloatingVoiceCharacter />
    </div>
    </LiveCharacterProvider>
  );
}
