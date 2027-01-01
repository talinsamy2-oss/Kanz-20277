import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { AndroidApkPanel } from './admin/AndroidApkPanel';
import { CharacterDialogueBanner } from './common/CharacterDialogueBanner';
import { CollapsibleFormSection } from './ui/CollapsibleFormSection';
import {
  Shield,
  Sliders,
  Users,
  Wallet,
  Map,
  Lock,
  CheckCircle2,
  UserPlus,
  MessageCircle,
  PackageCheck,
  ClipboardList,
  Pencil,
  Trash2,
  X,
  ShieldCheck,
  AlertTriangle,
  KeyRound,
  Copy,
  FolderTree,
  Plus,
  Download,
  FileText,
  Send,
  Video,
  Database,
  Building2,
  LayoutTemplate,
  Activity,
  Scale,
  CreditCard,
  FileSpreadsheet,
  BadgeCheck,
  Volume2,
  Layers,
  Maximize2,
  Minimize2,
  Search,
  Upload,
  ImagePlus,
  Cpu,
  GitBranch,
  CloudDownload,
  BarChart3,
  ShieldAlert,
  Stethoscope,
  Megaphone,
} from 'lucide-react';
import { AssortmentMediaControls } from './media/AssortmentMediaControls';
import { ProductVariantsEditor } from './media/ProductVariantsEditor';
import { WebMediaSearchModal } from './media/WebMediaSearchModal';
import { normalizeProductVariants } from '../utils/productVariants';
import type { ProductVariant } from '../types/platform';

const LazyEngagementAnalyticsPanel = lazy(() =>
  import('./admin/EngagementAnalyticsPanel').then((m) => ({
    default: m.EngagementAnalyticsPanel,
  }))
);
const LazyContentModerationPanel = lazy(() =>
  import('./admin/ContentModerationPanel').then((m) => ({
    default: m.ContentModerationPanel,
  }))
);
const LazyAdminCommunityHubPanel = lazy(() =>
  import('./admin/AdminCommunityHubPanel').then((m) => ({
    default: m.AdminCommunityHubPanel,
  }))
);
import { LatestDevelopmentsCard } from './admin/LatestDevelopmentsCard';
import { computeLogisticsHubSummary } from '../utils/logisticsHubStats';
import type {
  ChatMessage,
  CommissionConfig,
  ContentReport,
  ContentReportTargetType,
  CraftQuote,
  CustomerTrustScore,
  CustomPaymentMethod,
  DirectTransportRequest,
  DriverWallet,
  HarajListing,
  HarajReport,
  ModerationSettings,
  OrderStatus,
  OtpGatewayAdminSummary,
  PendingWhatsappOtp,
  PermissionKey,
  PlatformCategory,
  PlatformDocumentDispatch,
  PlatformOrder,
  PlatformUser,
  ProductItem,
  PlatformSectionId,
  RealEstateAd,
  SecurityAuditLog,
  StockMovementType,
  StorageRequest,
  StorageRequestPriority,
  StorageRequestStatus,
  StorageRequestType,
  StoreVendor,
  StoreDisplayLayoutId,
  SupportedCurrencyCode,
  TransportDriverBid,
  TransportVehicleType,
  UserRole,
  WalletProvider,
  WalletTransaction,
  YemenGovernorate,
} from '../types/platform';
import {
  DISPUTE_STATUS_LABELS,
  ESCROW_STAGE_LABELS,
  ORDER_STATUS_LABELS,
  TX_TYPE_LABELS,
  WALLET_LABELS,
  formatYER,
  getOrderStatusLabel,
  isStorePickupOrder,
} from '../utils/commissionEngine';
import {
  CATEGORY_PRESET_IMAGES,
  countMatchingItemsForCategory,
  getMainCategories,
  getSubCategories,
  resolveCategoryLiveImage,
  resolveItemCategoryLabels,
} from '../utils/categoryEngine';
import { mergeSiteContent, sanitizeSafeMediaUrl } from '../utils/siteContentEngine';
import {
  computePlatformLedgerSummary,
  resolveOrderEscrowStage,
} from '../utils/accountingEngine';
import {
  ALL_PERMISSIONS,
  ALL_PERMISSION_LABELS,
  getDefaultPermissionsForRole,
  getEffectivePermissions,
  hasPermission,
} from '../utils/permissions';
import {
  NON_ADMIN_ROLES,
  PERMISSION_DESCRIPTIONS,
  PERMISSION_GROUPS,
  ROLE_CATALOG,
  ROLE_LABELS as ARCH_ROLE_LABELS,
  ROLE_ORDER,
  STAFF_ROLE_TEMPLATES,
  buildCompleteRoleMatrix,
} from '../utils/roleArchitecture';
import {
  getMedicalDocRequirements,
  isMedicalRole,
  MEDICAL_SUBSCRIPTION_STATUS_LABELS,
} from '../utils/medicalSubscriptionEngine';
import { CRAFT_QUOTE_STATUS_LABELS } from '../utils/craftEngine';
import {
  DEFAULT_VEHICLE_MULTIPLIERS,
  DIRECT_TRANSPORT_STATUS_LABELS,
  HARAJ_CATEGORY_LABELS,
  HARAJ_STATUS_LABELS,
  TRANSPORT_VEHICLE_LABELS,
} from '../utils/transportHarajEngine';
import {
  REAL_ESTATE_CATEGORY_LABELS,
  REAL_ESTATE_LISTING_TYPE_LABELS,
  REAL_ESTATE_STATUS_LABELS,
} from '../utils/realEstateEngine';
import {
  buildAdminPlatformReportPdfSpec,
  buildPlatformOrderPdfSpec,
  type PdfDocumentSpec,
} from '../utils/pdfExport';
import {
  compressImageToDataUrl,
  readVideoToDataUrl,
} from '../utils/imageHelpers';
import { FourPartyEscrowCard } from './FourPartyEscrowCard';

const LazyDocumentExportModal = lazy(() =>
  import('./business/DocumentExportModal').then((m) => ({
    default: m.DocumentExportModal,
  }))
);
const LazyDatabaseControlPanel = lazy(() =>
  import('./admin/DatabaseControlPanel').then((m) => ({
    default: m.DatabaseControlPanel,
  }))
);
const LazySiteContentManagerPanel = lazy(() =>
  import('./admin/SiteContentManagerPanel').then((m) => ({
    default: m.SiteContentManagerPanel,
  }))
);
const LazyStorefrontMarketingStudio = lazy(() =>
  import('./admin/StorefrontMarketingStudio').then((m) => ({
    default: m.StorefrontMarketingStudio,
  }))
);
const LazyLiveOperationsPanel = lazy(() =>
  import('./admin/LiveOperationsPanel').then((m) => ({
    default: m.LiveOperationsPanel,
  }))
);
const LazyDisputeResolutionHub = lazy(() =>
  import('./admin/DisputeResolutionHub').then((m) => ({
    default: m.DisputeResolutionHub,
  }))
);
const LazyPaymentMethodsManagerPanel = lazy(() =>
  import('./admin/PaymentMethodsManagerPanel').then((m) => ({
    default: m.PaymentMethodsManagerPanel,
  }))
);
const LazyAiVoiceControlPanel = lazy(() =>
  import('./admin/AiVoiceControlPanel').then((m) => ({
    default: m.AiVoiceControlPanel,
  }))
);
const LazyPrivateAiLibrariesPanel = lazy(() =>
  import('./admin/PrivateAiLibrariesPanel').then((m) => ({
    default: m.PrivateAiLibrariesPanel,
  }))
);
const LazyVsCodroidSyncPanel = lazy(() =>
  import('./admin/VsCodroidSyncPanel').then((m) => ({
    default: m.VsCodroidSyncPanel,
  }))
);
const LazyFinancialReconciliationPanel = lazy(() =>
  import('./admin/FinancialReconciliationPanel').then((m) => ({
    default: m.FinancialReconciliationPanel,
  }))
);
const LazyAdminStorageQueuePanel = lazy(() =>
  import('./admin/AdminStorageQueuePanel').then((m) => ({
    default: m.AdminStorageQueuePanel,
  }))
);
const LazyDevNotesPanel = lazy(() =>
  import('./admin/DevNotesPanel').then((m) => ({
    default: m.DevNotesPanel,
  }))
);
const LazyComprehensiveSalesReportPanel = lazy(() =>
  import('./business/ComprehensiveSalesReportPanel').then((m) => ({
    default: m.ComprehensiveSalesReportPanel,
  }))
);

const AdminPanelFallback: React.FC = () => (
  <div className="bg-white border border-[#E2DFD7] rounded-xl p-8 text-center text-sm text-[#5C666E]">
    جاري تحميل اللوحة...
  </div>
);
import { downloadFinancialExcelReport } from '../utils/excelExport';
import { resolveAdminWorkspaceMode } from '../utils/storefrontLayoutEngine';
import { buildAdminUrgentTasks } from '../utils/fulfillmentEnhancements';
import {
  CURRENCY_META,
  DEFAULT_CURRENCY_CONFIG,
  SUPPORTED_CURRENCY_CODES,
  sanitizeCurrencyConfig,
} from '../utils/currencyEngine';

type AdminTab =
  | 'overview'
  | 'live_ops'
  | 'vscodroid_sync'
  | 'marketplace_styles'
  | 'content'
  | 'marketing_studio'
  | 'ai_voice'
  | 'ai_libraries'
  | 'commissions'
  | 'accounts'
  | 'categories'
  | 'catalog'
  | 'finance'
  | 'reconciliation'
  | 'disputes'
  | 'payment_methods'
  | 'locations'
  | 'security'
  | 'database'
  | 'engagement'
  | 'moderation'
  | 'community_hub'
  | 'dev_notes';

interface AdminDashboardViewProps {
  currentUser: PlatformUser | null;
  categories?: PlatformCategory[];
  users: PlatformUser[];
  stores: StoreVendor[];
  products: ProductItem[];
  orders: PlatformOrder[];
  craftQuotes?: CraftQuote[];
  transactions: WalletTransaction[];
  chatMessages: ChatMessage[];
  auditLogs: SecurityAuditLog[];
  platformDocuments?: PlatformDocumentDispatch[];
  config: CommissionConfig;
  governorates: YemenGovernorate[];
  onSaveConfig: (next: Partial<CommissionConfig>) => Promise<void>;
  onUpdateGovernorate: (
    id: string,
    payload: {
      name?: string;
      code?: string;
      baseDeliveryFee?: number;
      active?: boolean;
      districts?: string[];
    }
  ) => Promise<void>;
  onAddGovernorate?: (payload: {
    name: string;
    code: string;
    baseDeliveryFee: number;
    active: boolean;
    districts: string[];
  }) => Promise<void>;
  onUpdateUserStatus: (
    id: string,
    accountStatus: PlatformUser['accountStatus']
  ) => Promise<void>;
  onEditUserFull: (
    id: string,
    payload: Partial<PlatformUser>
  ) => Promise<void>;
  onAddStaff: (payload: {
    name: string;
    phone: string;
    password?: string;
    staffTitle: string;
    governorate: string;
    district: string;
    permissions?: PermissionKey[];
  }) => Promise<void>;
  onCreateCategory?: (payload: {
    name: string;
    parentId: string | null;
    description?: string;
    imageUrl?: string;
    vendorType?: 'all' | 'store' | 'craftsman';
    sortOrder?: number;
    active?: boolean;
  }) => Promise<PlatformCategory | void | undefined>;
  onUpdateCategory?: (
    categoryId: string,
    payload: Partial<PlatformCategory>
  ) => Promise<void>;
  onDeleteCategory?: (categoryId: string) => Promise<void>;
  onUpdateStore: (
    storeId: string,
    payload: Partial<StoreVendor>
  ) => Promise<void>;
  onUpdateProduct: (
    productId: string,
    payload: Partial<ProductItem>
  ) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onAdminUpdateOrderStatus: (
    orderId: string,
    status: OrderStatus
  ) => Promise<void>;
  onSaveRoleEntryPermissions: (payload: {
    roleEntryPermissions: Partial<Record<UserRole, PermissionKey[]>>;
    requireAdminApprovalForAll: boolean;
    applyToExisting: boolean;
  }) => Promise<void>;
  onVerifyTransaction: (txId: string) => Promise<void>;
  onRejectTransaction?: (txId: string) => Promise<void>;
  onVerifyOrderPayment?: (orderId: string, approved: boolean) => Promise<void>;
  onDistributeSettlement?: (orderId: string) => Promise<void>;
  onResolveOrderDispute?: (
    orderId: string,
    resolution: 'refund_customer' | 'release_to_parties',
    note?: string
  ) => Promise<void>;
  onSendSupportChat: (orderId: string, text: string) => Promise<void>;
  onConfirmWhatsappOtp?: (phone: string) => Promise<void>;
  onFetchOtpQueue?: () => Promise<PendingWhatsappOtp[]>;
  onAcknowledgeDocument?: (docId: string) => Promise<void>;
  directTransportRequests?: DirectTransportRequest[];
  transportBids?: TransportDriverBid[];
  harajListings?: HarajListing[];
  harajReports?: HarajReport[];
  onModerateHarajReport?: (
    reportId: string,
    payload: {
      action: 'dismiss' | 'suspend_listing' | 'restore_listing';
      moderationNote?: string;
    }
  ) => Promise<void>;
  onToggleHarajListingStatus?: (
    listingId: string,
    status: HarajListing['status'],
    moderationNote?: string
  ) => Promise<void>;
  realEstateAds?: RealEstateAd[];
  onApproveRealEstateAd?: (adId: string) => Promise<void>;
  onRejectRealEstateAd?: (adId: string, reason: string) => Promise<void>;
  onTerminateRealEstateAd?: (adId: string) => Promise<void>;
  onToggleVerifyRealEstateAd?: (adId: string, verified: boolean) => Promise<void>;
  onCreatePaymentMethod?: (method: Partial<CustomPaymentMethod>) => Promise<void>;
  onUpdatePaymentMethod?: (
    id: string,
    patch: Partial<CustomPaymentMethod>
  ) => Promise<void>;
  onDeletePaymentMethod?: (id: string) => Promise<void>;
  onInspectOrder?: (orderId: string) => void;
  driverWallets?: DriverWallet[];
  customerTrustScores?: CustomerTrustScore[];
  onVerifyDriverRemittance?: (
    driverId: string,
    remittedAmount?: number
  ) => Promise<void>;
  onPreviewStorefront?: () => void;
  storageRequests?: StorageRequest[];
  activeCurrency?: SupportedCurrencyCode;
  onChangeCurrency?: (currency: SupportedCurrencyCode) => void;
  onCreateStorageRequest?: (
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
  ) => Promise<StorageRequest>;
  onUpdateStorageRequest?: (
    storeId: string,
    requestId: string,
    payload: {
      status?: StorageRequestStatus;
      assignedToUserId?: string;
      assignedToName?: string;
      warehouseZone?: string;
      priority?: StorageRequestPriority;
      approvedQty?: number;
      notes?: string;
    }
  ) => Promise<StorageRequest>;
  onAdjustProductStock?: (
    storeId: string,
    payload: {
      productId: string;
      mode: 'add' | 'deduct' | 'set';
      qty: number;
      minStock?: number;
      movementType?: StockMovementType;
      reason?: string;
    }
  ) => Promise<ProductItem>;
  contentReports?: ContentReport[];
  onModerateContentItem?: (
    targetType: ContentReportTargetType,
    targetId: string,
    payload: {
      action: 'approve' | 'quarantine' | 'reject';
      moderationNote?: string;
      issueWarning?: boolean;
      suspendOwner?: boolean;
    }
  ) => Promise<void>;
  onResolveContentReport?: (
    reportId: string,
    payload: {
      action: 'dismiss' | 'quarantine' | 'reject' | 'restore';
      moderationNote?: string;
      issueWarning?: boolean;
    }
  ) => Promise<void>;
  onSaveModerationSettings?: (next: ModerationSettings) => Promise<void>;
  externalTabRequest?: { tab: string; token: number } | null;
  onActiveTabChange?: (tab: string) => void;
  onNavigateSection?: (section: PlatformSectionId) => void;
}

const ROLE_LABELS: Record<UserRole, string> = ARCH_ROLE_LABELS;

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  currentUser,
  categories = [],
  users,
  stores,
  products,
  orders,
  craftQuotes = [],
  transactions,
  chatMessages,
  auditLogs,
  platformDocuments = [],
  config,
  governorates,
  onSaveConfig,
  onUpdateGovernorate,
  onAddGovernorate,
  onUpdateUserStatus,
  onEditUserFull,
  onAddStaff,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
  onUpdateStore,
  onUpdateProduct,
  onDeleteProduct,
  onAdminUpdateOrderStatus,
  onSaveRoleEntryPermissions,
  onVerifyTransaction,
  onRejectTransaction,
  onVerifyOrderPayment,
  onDistributeSettlement,
  onResolveOrderDispute,
  onSendSupportChat,
  onConfirmWhatsappOtp,
  onFetchOtpQueue,
  onAcknowledgeDocument,
  directTransportRequests = [],
  transportBids = [],
  harajListings = [],
  harajReports = [],
  onModerateHarajReport,
  onToggleHarajListingStatus,
  realEstateAds = [],
  onApproveRealEstateAd,
  onRejectRealEstateAd,
  onTerminateRealEstateAd,
  onToggleVerifyRealEstateAd,
  onCreatePaymentMethod,
  onUpdatePaymentMethod,
  onDeletePaymentMethod,
  onInspectOrder,
  onPreviewStorefront,
  driverWallets = [],
  customerTrustScores = [],
  onVerifyDriverRemittance,
  storageRequests = [],
  activeCurrency = 'YER',
  onChangeCurrency,
  onCreateStorageRequest,
  onUpdateStorageRequest,
  contentReports = [],
  onModerateContentItem,
  onResolveContentReport,
  onSaveModerationSettings,
  externalTabRequest,
  onActiveTabChange,
  onNavigateSection,
}) => {
  const canCommissions = hasPermission(currentUser, 'manage_commissions');
  const canStaffRbac = hasPermission(currentUser, 'manage_staff_rbac');
  const canApproveAccounts = hasPermission(currentUser, 'approve_accounts');
  const canEditAnyUser = hasPermission(currentUser, 'edit_any_user');
  const canCatalog = hasPermission(currentUser, 'manage_catalog');
  const canFinance = hasPermission(currentUser, 'manage_finance_wallets');
  const canLocations = hasPermission(currentUser, 'manage_locations');
  const canSecurity = hasPermission(currentUser, 'manage_security');
  const canManageSiteContent =
    hasPermission(currentUser, 'admin_dashboard') || canCommissions || canCatalog;

  const [storefrontAnalytics, setStorefrontAnalytics] = useState<{
    events: Record<string, number>;
    searches: Array<{ query: string; count: number }>;
    totalEvents: number;
    lastUpdatedAt: string | null;
  } | null>(null);

  useEffect(() => {
    if (!currentUser || (!hasPermission(currentUser, 'admin_dashboard') && currentUser.role !== 'admin')) return;
    let active = true;
    fetch('/api/admin/analytics/storefront', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.ok) setStorefrontAnalytics(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUser]);

  type AdminTabGroup = 'ops' | 'design' | 'commerce' | 'system';

  const ADMIN_GROUP_LABELS: Record<AdminTabGroup, string> = {
    ops: 'المراقبة والعمليات',
    design: 'هندسة الواجهات والمحتوى',
    commerce: 'التجارة والعمولات',
    system: 'المالية والأمان والبنية',
  };

  const availableTabs = useMemo(() => {
    const list: {
      id: AdminTab;
      label: string;
      group: AdminTabGroup;
      icon: React.ReactNode;
      allowed: boolean;
    }[] = [
      {
        id: 'overview',
        label: 'نظرة عامة',
        group: 'ops',
        icon: <Shield className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'admin_dashboard'),
      },
      {
        id: 'live_ops',
        label: 'مركز العمليات الحية',
        group: 'ops',
        icon: <Activity className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'admin_dashboard') || canCatalog,
      },
      {
        id: 'moderation',
        label: 'حماية المحتوى والرقابة',
        group: 'ops',
        icon: <ShieldAlert className="w-4 h-4 shrink-0" />,
        allowed:
          hasPermission(currentUser, 'admin_dashboard') ||
          hasPermission(currentUser, 'manage_moderation') ||
          canCatalog ||
          canSecurity,
      },
      {
        id: 'community_hub',
        label: 'المستشفيات والوظائف',
        group: 'ops',
        icon: <Stethoscope className="w-4 h-4 shrink-0" />,
        allowed:
          hasPermission(currentUser, 'admin_dashboard') ||
          hasPermission(currentUser, 'jobs_post') ||
          canCatalog,
      },
      {
        id: 'dev_notes',
        label: 'ملاحظات التطوير',
        group: 'ops',
        icon: <ClipboardList className="w-4 h-4 shrink-0" />,
        allowed:
          currentUser?.role === 'admin' ||
          currentUser?.role === 'staff' ||
          hasPermission(currentUser, 'admin_dashboard'),
      },
      {
        id: 'vscodroid_sync',
        label: 'الربط مع VsCodroid والتحديثات',
        group: 'ops',
        icon: <GitBranch className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'admin_dashboard'),
      },
      {
        id: 'marketplace_styles',
        label: 'تخصيص الواجهات والثيمات',
        group: 'design',
        icon: <Layers className="w-4 h-4 shrink-0" />,
        allowed: canManageSiteContent || hasPermission(currentUser, 'manage_ai_settings'),
      },
      {
        id: 'content',
        label: 'الواجهات والإعلانات',
        group: 'design',
        icon: <LayoutTemplate className="w-4 h-4 shrink-0" />,
        allowed: canManageSiteContent || hasPermission(currentUser, 'manage_ai_settings'),
      },
      {
        id: 'marketing_studio',
        label: 'السلايدر والكوبونات والفيديو',
        group: 'design',
        icon: <Megaphone className="w-4 h-4 shrink-0" />,
        allowed: canManageSiteContent || hasPermission(currentUser, 'manage_ai_settings'),
      },
      {
        id: 'ai_voice',
        label: 'أصوات وشخصيات الذكاء',
        group: 'design',
        icon: <Volume2 className="w-4 h-4 shrink-0" />,
        allowed:
          hasPermission(currentUser, 'manage_ai_settings') ||
          canCommissions ||
          canSecurity ||
          canManageSiteContent,
      },
      {
        id: 'ai_libraries',
        label: 'مكتبات الذكاء والنموذج الخاص',
        group: 'design',
        icon: <Cpu className="w-4 h-4 shrink-0" />,
        allowed:
          hasPermission(currentUser, 'admin_dashboard') ||
          hasPermission(currentUser, 'manage_ai_settings') ||
          canSecurity ||
          canCommissions,
      },
      {
        id: 'commissions',
        label: 'العمولات والمحافظ الرسمية',
        group: 'commerce',
        icon: <Sliders className="w-4 h-4 shrink-0" />,
        allowed: canCommissions,
      },
      {
        id: 'categories',
        label: 'الأقسام الرئيسية والفرعية',
        group: 'commerce',
        icon: <FolderTree className="w-4 h-4 shrink-0" />,
        allowed: canCatalog,
      },
      {
        id: 'catalog',
        label: 'المتاجر والمنتجات والطلبات',
        group: 'commerce',
        icon: <PackageCheck className="w-4 h-4 shrink-0" />,
        allowed: canCatalog,
      },
      {
        id: 'finance',
        label: 'المالية والحوالات',
        group: 'system',
        icon: <Wallet className="w-4 h-4 shrink-0" />,
        allowed: canFinance,
      },
      {
        id: 'reconciliation',
        label: 'المطابقة والتسويات',
        group: 'system',
        icon: <Scale className="w-4 h-4 shrink-0" />,
        allowed: canFinance || hasPermission(currentUser, 'admin_dashboard'),
      },
      {
        id: 'engagement',
        label: 'تحليلات التفاعل',
        group: 'ops',
        icon: <BarChart3 className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'admin_dashboard'),
      },
      {
        id: 'disputes',
        label: 'إدارة النزاعات والتحكيم',
        group: 'system',
        icon: <Scale className="w-4 h-4 shrink-0" />,
        allowed: canFinance || canSecurity,
      },
      {
        id: 'payment_methods',
        label: 'بوابات الدفع والتقارير',
        group: 'system',
        icon: <CreditCard className="w-4 h-4 shrink-0" />,
        allowed: canFinance || canCommissions,
      },
      {
        id: 'accounts',
        label: 'الموظفون والحسابات',
        group: 'system',
        icon: <Users className="w-4 h-4 shrink-0" />,
        allowed: canApproveAccounts || canStaffRbac || canEditAnyUser,
      },
      {
        id: 'locations',
        label: 'محافظات ومديريات اليمن',
        group: 'system',
        icon: <Map className="w-4 h-4 shrink-0" />,
        allowed: canLocations,
      },
      {
        id: 'security',
        label: 'الأمان والدردشة',
        group: 'system',
        icon: <Lock className="w-4 h-4 shrink-0" />,
        allowed: canSecurity,
      },
      {
        id: 'database',
        label: 'قاعدة البيانات والنسخ',
        group: 'system',
        icon: <Database className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'admin_dashboard'),
      },
    ];
    return list.filter((t) => t.allowed);
  }, [
    currentUser,
    canCommissions,
    canApproveAccounts,
    canStaffRbac,
    canEditAnyUser,
    canCatalog,
    canFinance,
    canLocations,
    canSecurity,
    canManageSiteContent,
  ]);

  const adminWorkspaceMode = resolveAdminWorkspaceMode(
    config.siteContent?.adminWorkspaceMode
  ).id;
  const [tab, setTab] = useState<AdminTab>('overview');
  const [adminFullWidth, setAdminFullWidth] = useState(false);
  const [adminTabQuery, setAdminTabQuery] = useState('');
  const [editUserModalMaximized, setEditUserModalMaximized] = useState(false);
  const [overviewOrderQuery, setOverviewOrderQuery] = useState('');
  const [catalogStoreSearch, setCatalogStoreSearch] = useState('');
  const [catalogStoreFilter, setCatalogStoreFilter] = useState<
    'all' | 'verified' | 'unverified' | 'closed'
  >('all');
  const [catalogProductSearch, setCatalogProductSearch] = useState('');
  const [catalogProductStockFilter, setCatalogProductStockFilter] = useState<
    'all' | 'in_stock' | 'out_of_stock'
  >('all');
  const [catalogOrderSearch, setCatalogOrderSearch] = useState('');
  const [catalogOrderStatusFilter, setCatalogOrderStatusFilter] = useState<string>('all');
  const [confirmCancelOrderId, setConfirmCancelOrderId] = useState<
    string | null
  >(null);
  const activeTabGroup = useMemo(
    () => availableTabs.find((t) => t.id === tab)?.group || 'ops',
    [availableTabs, tab]
  );
  const groupedAdminTabs = useMemo(() => {
    const order: AdminTabGroup[] = ['ops', 'design', 'commerce', 'system'];
    return order
      .map((g) => ({
        group: g,
        label: ADMIN_GROUP_LABELS[g],
        items: availableTabs.filter((t) => t.group === g),
      }))
      .filter((g) => g.items.length > 0);
  }, [availableTabs]);
  const [draftConfig, setDraftConfig] = useState<CommissionConfig>(config);
  const [saving, setSaving] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [errorNote, setErrorNote] = useState('');
  const [categoryActionError, setCategoryActionError] = useState('');
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);
  const [rejectingAdId, setRejectingAdId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);
  const [busyRealEstateId, setBusyRealEstateId] = useState<string | null>(null);

  const [matrixRole, setMatrixRole] = useState<UserRole>('customer');
  const [roleMatrix, setRoleMatrix] = useState<
    Partial<Record<UserRole, PermissionKey[]>>
  >(() => buildCompleteRoleMatrix(config.roleEntryPermissions));
  const [applyMatrixToExisting, setApplyMatrixToExisting] = useState(true);
  const lastConfigJsonRef = useRef<string>(JSON.stringify(config));
  const lastMatrixJsonRef = useRef<string>(
    JSON.stringify(buildCompleteRoleMatrix(config.roleEntryPermissions))
  );

  useEffect(() => {
    const incomingConfigJson = JSON.stringify(config);
    if (incomingConfigJson === lastConfigJsonRef.current) return;

    setDraftConfig((prev) =>
      JSON.stringify(prev) === lastConfigJsonRef.current ? config : prev
    );

    const nextMatrix = buildCompleteRoleMatrix(config.roleEntryPermissions);
    setRoleMatrix((prev) =>
      JSON.stringify(prev) === lastMatrixJsonRef.current ? nextMatrix : prev
    );

    lastConfigJsonRef.current = incomingConfigJson;
    lastMatrixJsonRef.current = JSON.stringify(nextMatrix);
  }, [config]);

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.id === tab)) {
      setTab(availableTabs[0].id);
    }
  }, [availableTabs, tab]);

  useEffect(() => {
    onActiveTabChange?.(tab);
  }, [tab, onActiveTabChange]);

  const lastExternalTabTokenRef = useRef<number | null>(null);

  useEffect(() => {
    if (!externalTabRequest?.tab) return;
    if (lastExternalTabTokenRef.current === externalTabRequest.token) return;
    const target = externalTabRequest.tab as AdminTab;
    if (availableTabs.some((t) => t.id === target)) {
      lastExternalTabTokenRef.current = externalTabRequest.token;
      setTab(target);
    }
  }, [externalTabRequest, availableTabs]);

  const pendingUsers = useMemo(
    () => users.filter((u) => u.accountStatus === 'pending_approval'),
    [users]
  );

  // Staff creation form
  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffTitle, setStaffTitle] = useState(STAFF_ROLE_TEMPLATES[0].title);
  const [staffGov, setStaffGov] = useState(
    governorates[0]?.name || 'أمانة العاصمة'
  );
  const [staffPermissions, setStaffPermissions] = useState<PermissionKey[]>(
    STAFF_ROLE_TEMPLATES[0].permissions
  );

  // User filter & Full Editor Modal
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<string>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<
    'all' | PlatformUser['accountStatus']
  >('all');
  const [inspectedDocImage, setInspectedDocImage] = useState<{
    title: string;
    src: string;
  } | null>(null);
  const [editingUser, setEditingUser] = useState<PlatformUser | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserUsername, setEditUserUsername] = useState('');
  const [editUserPassword, setEditUserPassword] = useState('');
  const [editUserPhone, setEditUserPhone] = useState('');
  const [editUserRole, setEditUserRole] = useState<UserRole>('customer');
  const [editUserTitle, setEditUserTitle] = useState('');
  const [editUserGov, setEditUserGov] = useState('');
  const [editUserDistrict, setEditUserDistrict] = useState('');
  const [editUserWallet, setEditUserWallet] = useState<WalletProvider>('jaib');
  const [editUserWalletNum, setEditUserWalletNum] = useState('');
  const [editUserBalance, setEditUserBalance] = useState('0');
  const [editUserStatus, setEditUserStatus] =
    useState<PlatformUser['accountStatus']>('active');
  const [editUserPermissions, setEditUserPermissions] = useState<PermissionKey[]>([]);

  // Categories Management state
  const allMainCategories = useMemo(
    () => getMainCategories(categories, { activeOnly: false }),
    [categories]
  );
  const allSubCategoriesCount = useMemo(
    () => categories.filter((c) => c.parentId !== null).length,
    [categories]
  );
  const [newMainCatName, setNewMainCatName] = useState('');
  const [newMainCatVendorType, setNewMainCatVendorType] = useState<
    'all' | 'store' | 'craftsman'
  >('all');
  const [newMainCatOrder, setNewMainCatOrder] = useState('1');
  const [newMainCatDesc, setNewMainCatDesc] = useState('');
  const [newMainCatImage, setNewMainCatImage] = useState('');

  const [newSubCatParentId, setNewSubCatParentId] = useState(
    () => allMainCategories[0]?.id || ''
  );
  const [newSubCatName, setNewSubCatName] = useState('');
  const [newSubCatOrder, setNewSubCatOrder] = useState('1');
  const [newSubCatDesc, setNewSubCatDesc] = useState('');
  const [newSubCatImage, setNewSubCatImage] = useState('');

  const [categorySearch, setCategorySearch] = useState('');
  const [categoryStatusFilter, setCategoryStatusFilter] = useState<
    'all' | 'active' | 'inactive'
  >('all');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null
  );
  const [editCatName, setEditCatName] = useState('');
  const [editCatParentId, setEditCatParentId] = useState<string>('');
  const [editCatVendorType, setEditCatVendorType] = useState<
    'all' | 'store' | 'craftsman'
  >('all');
  const [editCatOrder, setEditCatOrder] = useState('1');
  const [editCatDesc, setEditCatDesc] = useState('');
  const [editCatImage, setEditCatImage] = useState('');
  const [pendingDeleteCategoryId, setPendingDeleteCategoryId] = useState<
    string | null
  >(null);
  const [catMediaSearchTarget, setCatMediaSearchTarget] = useState<
    'newMain' | 'newSub' | 'edit' | null
  >(null);

  const updateCategorySafely = async (
    categoryId: string,
    payload: Partial<PlatformCategory>,
    successMessage: string
  ): Promise<boolean> => {
    if (!onUpdateCategory) return false;
    setSaving(true);
    setCategoryActionError('');
    setErrorNote('');
    setStatusNote('');
    try {
      await onUpdateCategory(categoryId, payload);
      setStatusNote(successMessage);
      return true;
    } catch (err) {
      setCategoryActionError(
        err instanceof Error ? err.message : 'تعذر تحديث القسم.'
      );
    } finally {
      setSaving(false);
    }
    return false;
  };

  const deleteCategorySafely = async (
    categoryId: string,
    successMessage: string
  ) => {
    if (!onDeleteCategory) return;
    setSaving(true);
    setErrorNote('');
    setStatusNote('');
    try {
      await onDeleteCategory(categoryId);
      setPendingDeleteCategoryId(null);
      setStatusNote(successMessage);
    } catch (err) {
      setErrorNote(
        err instanceof Error ? err.message : 'تعذر حذف القسم.'
      );
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (
      allMainCategories.length > 0 &&
      (!newSubCatParentId ||
        !allMainCategories.some((c) => c.id === newSubCatParentId))
    ) {
      setNewSubCatParentId(allMainCategories[0].id);
    }
  }, [allMainCategories, newSubCatParentId]);

  // Catalog inline edits
  const [editingStoreCatId, setEditingStoreCatId] = useState<string | null>(
    null
  );
  const [editStoreMainCatId, setEditStoreMainCatId] = useState('');
  const [editStoreSubCatId, setEditStoreSubCatId] = useState('');
  const [editingStoreDetailId, setEditingStoreDetailId] = useState<string | null>(
    null
  );
  const [editStoreName, setEditStoreName] = useState('');
  const [editStoreDesc, setEditStoreDesc] = useState('');
  const [editStoreImage, setEditStoreImage] = useState('');
  const [editStoreDeliveryMins, setEditStoreDeliveryMins] = useState('35');
  const [editStoreCommOverride, setEditStoreCommOverride] = useState('');
  const [editStoreDisplayLayout, setEditStoreDisplayLayout] = useState<StoreDisplayLayoutId>('grid_cards');
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editProdTitle, setEditProdTitle] = useState('');
  const [editProdPrice, setEditProdPrice] = useState('');
  const [editProdUnitLabel, setEditProdUnitLabel] = useState('قطعة');
  const [editProdDesc, setEditProdDesc] = useState('');
  const [editProdImage, setEditProdImage] = useState('');
  const [editProdVideoUrl, setEditProdVideoUrl] = useState('');
  const [editProdVariants, setEditProdVariants] = useState<ProductVariant[]>([]);
  const [editProdMainCatId, setEditProdMainCatId] = useState('');
  const [editProdSubCatId, setEditProdSubCatId] = useState('');
  const [docBusyId, setDocBusyId] = useState<string | null>(null);

  // Location search
  const [selectedGovForView, setSelectedGovForView] = useState<string>(
    governorates[0]?.id || 'amanat-al-asimah'
  );

  const inspectedGov =
    governorates.find((g) => g.id === selectedGovForView) || governorates[0];

  // Locations Management State
  const [editGovName, setEditGovName] = useState('');
  const [editGovCode, setEditGovCode] = useState('');
  const [editGovFee, setEditGovFee] = useState<number>(2000);
  const [editGovActive, setEditGovActive] = useState<boolean>(true);
  const [editGovDistricts, setEditGovDistricts] = useState<string[]>([]);
  const [newDistrictName, setNewDistrictName] = useState('');
  const [showAddGovModal, setShowAddGovModal] = useState(false);
  const [newGovName, setNewGovName] = useState('');
  const [newGovCode, setNewGovCode] = useState('');
  const [newGovFee, setNewGovFee] = useState<number>(2000);
  const [newGovDistrictsText, setNewGovDistrictsText] = useState('المركز الرئيسي, المديرية الأولى');
  const [locActionStatus, setLocActionStatus] = useState('');
  const [locActionError, setLocActionError] = useState('');

  useEffect(() => {
    if (inspectedGov) {
      setEditGovName(inspectedGov.name);
      setEditGovCode(inspectedGov.code);
      setEditGovFee(inspectedGov.baseDeliveryFee);
      setEditGovActive(inspectedGov.active);
      setEditGovDistricts([...inspectedGov.districts]);
      setLocActionStatus('');
    }
  }, [inspectedGov?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (inspectedDocImage) setInspectedDocImage(null);
      else if (receiptPreviewUrl) setReceiptPreviewUrl(null);
      else if (showAddGovModal) setShowAddGovModal(false);
      else if (editingUser) setEditingUser(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedDocImage, receiptPreviewUrl, showAddGovModal, editingUser]);

  // Admin chat reply
  const [replyOrderId, setReplyOrderId] = useState(
    orders[0]?.id || 'support-general'
  );
  const [replyText, setReplyText] = useState('');

  const [txStatusFilter, setTxStatusFilter] = useState<
    'all' | 'pending' | 'verified' | 'rejected'
  >('all');
  const [disputeNoteByOrder, setDisputeNoteByOrder] = useState<
    Record<string, string>
  >({});
  const [escrowInspectOrderId, setEscrowInspectOrderId] = useState<
    string | null
  >(null);
  const [escrowBusyId, setEscrowBusyId] = useState<string | null>(null);

  const [otpQueue, setOtpQueue] = useState<PendingWhatsappOtp[]>([]);
  const [otpQueueLoading, setOtpQueueLoading] = useState(false);
  const [otpProviderInfo, setOtpProviderInfo] = useState<{
    activeWhatsappProvider: string;
    providerLabelAr: string;
    whatsappAutoEnabled: boolean;
    telegramEnabled: boolean;
    telegramBotUsername: string | null;
    firebasePhoneEnabled: boolean;
  } | null>(null);
  const [otpSettingsSummary, setOtpSettingsSummary] =
    useState<OtpGatewayAdminSummary | null>(null);
  const [issuedOtpByPhone, setIssuedOtpByPhone] = useState<
    Record<string, { code: string; challengeId: string; replyUrl: string }>
  >({});
  const [issuingOtpPhone, setIssuingOtpPhone] = useState<string | null>(null);
  const [showOtpGatewayForm, setShowOtpGatewayForm] = useState(false);
  const [savingOtpSettings, setSavingOtpSettings] = useState(false);
  const [gwTextMeBotKey, setGwTextMeBotKey] = useState('');
  const [gwCallMeBotKey, setGwCallMeBotKey] = useState('');
  const [gwFreeUrl, setGwFreeUrl] = useState('');
  const [gwFreeKey, setGwFreeKey] = useState('');
  const [gwTelegramToken, setGwTelegramToken] = useState('');
  const [gwTelegramUsername, setGwTelegramUsername] = useState('');

  const loadOtpQueue = React.useCallback(async (silent = false) => {
    if (!currentUser?.id || (!canSecurity && !canApproveAccounts)) return;
    if (!silent) setOtpQueueLoading(true);
    try {
      if (onFetchOtpQueue) {
        const queue = await onFetchOtpQueue();
        setOtpQueue(queue);
      } else {
        const res = await fetch('/api/admin/otp-queue', {
          credentials: 'include',
        });
        if (res.ok) {
          const data = (await res.json()) as { queue?: PendingWhatsappOtp[] };
          setOtpQueue(data.queue || []);
        }
      }
      const providerRes = await fetch('/api/otp/provider-info');
      if (providerRes.ok) {
        const pData = await providerRes.json();
        setOtpProviderInfo(pData);
      }
      if (canSecurity) {
        const settingsRes = await fetch('/api/admin/otp-settings', {
          credentials: 'include',
        });
        if (settingsRes.ok) {
          const sData = (await settingsRes.json()) as OtpGatewayAdminSummary;
          setOtpSettingsSummary(sData);
          if (!silent) {
            setGwFreeUrl((prev) => prev || sData.freeGatewayUrl || '');
            setGwTelegramUsername(
              (prev) => prev || sData.telegramBotUsername || ''
            );
          }
        }
      }
    } catch {
      // Ignore transient network errors
    } finally {
      if (!silent) setOtpQueueLoading(false);
    }
  }, [currentUser?.id, canSecurity, canApproveAccounts, onFetchOtpQueue]);

  useEffect(() => {
    loadOtpQueue(false);
    if (tab !== 'security' && tab !== 'overview') return;
    const timer = window.setInterval(() => {
      void loadOtpQueue(true);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [loadOtpQueue, tab]);

  const handleIssueAdminOtpCode = async (targetPhone: string) => {
    setIssuingOtpPhone(targetPhone);
    try {
      const res = await fetch(
        `/api/admin/otp/${encodeURIComponent(targetPhone)}/issue-code`,
        {
          method: 'POST',
          credentials: 'include',
        }
      );
      const data = (await res.json()) as {
        code?: string;
        challengeId?: string;
        replyWithCodeWhatsappUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.code || !data.replyWithCodeWhatsappUrl) {
        setStatusNote(data.error || 'تعذر إصدار كود التفعيل لهذا الرقم.');
        return;
      }
      setIssuedOtpByPhone((prev) => ({
        ...prev,
        [targetPhone]: {
          code: data.code!,
          challengeId: data.challengeId || '',
          replyUrl: data.replyWithCodeWhatsappUrl!,
        },
      }));
      setStatusNote(
        `تم إصدار كود التفعيل ${data.code} للرقم ${targetPhone} — يمكنك إرساله للمستخدم عبر واتساب.`
      );
      await loadOtpQueue(true);
    } catch {
      setStatusNote('تعذر الاتصال بالخادم لإصدار كود التفعيل.');
    } finally {
      setIssuingOtpPhone(null);
    }
  };

  const handleSaveOtpGatewaySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingOtpSettings(true);
    try {
      const res = await fetch('/api/admin/otp-settings', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          textMeBotApiKey: gwTextMeBotKey.trim() || undefined,
          callMeBotApiKey: gwCallMeBotKey.trim() || undefined,
          freeGatewayUrl: gwFreeUrl.trim(),
          freeGatewayKey: gwFreeKey.trim() || undefined,
          telegramBotToken: gwTelegramToken.trim() || undefined,
          telegramBotUsername: gwTelegramUsername.trim(),
        }),
      });
      const data = (await res.json()) as OtpGatewayAdminSummary & {
        error?: string;
      };
      if (!res.ok) {
        setStatusNote(data.error || 'تعذر حفظ إعدادات بوابة التحقق.');
        return;
      }
      setOtpSettingsSummary(data);
      setGwTextMeBotKey('');
      setGwCallMeBotKey('');
      setGwFreeKey('');
      setGwTelegramToken('');
      setShowOtpGatewayForm(false);
      setStatusNote(
        `تم حفظ إعدادات بوابات التحقق المجانية (${data.providerLabelAr}).`
      );
      await loadOtpQueue(true);
    } catch {
      setStatusNote('تعذر الاتصال بالخادم لحفظ إعدادات بوابات التحقق.');
    } finally {
      setSavingOtpSettings(false);
    }
  };

  const ledger = useMemo(
    () => computePlatformLedgerSummary({ orders, users, transactions }),
    [orders, users, transactions]
  );

  const filteredTransactions = useMemo(() => {
    if (txStatusFilter === 'all') return transactions;
    return transactions.filter((t) => t.status === txStatusFilter);
  }, [transactions, txStatusFilter]);

  const pendingEscrowVerifications = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.paymentVerificationStatus === 'pending_transfer_check' &&
          o.status !== 'cancelled'
      ),
    [orders]
  );

  const openDisputeOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.disputeStatus === 'open' || o.escrowStage === 'disputed'
      ),
    [orders]
  );

  const driverRemittedOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.settlementStatus === 'driver_remitted' && o.status !== 'cancelled'
      ),
    [orders]
  );

  const metrics = useMemo(() => {
    const pendingApprovals = users.filter(
      (u) => u.accountStatus === 'pending_approval'
    ).length;
    return {
      gmv: ledger.totalGmv,
      realizedRevenue: ledger.realizedPlatformRevenue,
      projectedRevenue: ledger.projectedPlatformRevenue,
      escrowHeld: ledger.escrowHeldBalance,
      walletsLiability: ledger.totalUserWalletsLiability,
      treasuryBalance: ledger.adminTreasuryBalance,
      pendingApprovals,
    };
  }, [users, ledger]);

  const totalDistrictsCount = useMemo(
    () => governorates.reduce((acc, g) => acc + g.districts.length, 0),
    [governorates]
  );



  const tabBadges = useMemo<Partial<Record<AdminTab, number>>>(() => {
    const unverifiedOtp = otpQueue.filter((q) => !q.verified).length;
    const openReports = harajReports.filter((r) => r.status === 'open').length;
    const openContentReports = contentReports.filter((r) => r.status === 'open').length;
    const flaggedQueueCount =
      products.filter(
        (p) =>
          p.moderationStatus === 'pending_review' ||
          p.moderationStatus === 'quarantined'
      ).length +
      harajListings.filter(
        (h) =>
          h.moderationStatus === 'pending_review' ||
          h.moderationStatus === 'quarantined'
      ).length +
      realEstateAds.filter(
        (r) =>
          r.moderationStatus === 'pending_review' ||
          r.moderationStatus === 'quarantined'
      ).length;
    const pendingRe = realEstateAds.filter((a) => a.status === 'pending_payment_approval').length;
    return {
      accounts: pendingUsers.length,
      finance:
        pendingEscrowVerifications.length +
        driverRemittedOrders.length +
        ledger.pendingPayoutsCount,
      disputes: openDisputeOrders.length,
      security: unverifiedOtp,
      catalog: openReports + pendingRe,
      moderation: flaggedQueueCount + openContentReports,
    };
  }, [
    otpQueue,
    harajReports,
    contentReports,
    products,
    harajListings,
    realEstateAds,
    pendingUsers.length,
    pendingEscrowVerifications.length,
    driverRemittedOrders.length,
    ledger.pendingPayoutsCount,
    openDisputeOrders.length,
  ]);

  const filteredTabOptions = useMemo(() => {
    const normalizeAr = (txt: string) =>
      txt
        .trim()
        .toLowerCase()
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/(^|\s)ال(?=[^\s]{2,})/g, '$1');
    const q = normalizeAr(adminTabQuery);
    if (!q) return [];
    const keywordsByTab: Partial<Record<AdminTab, string>> = {
      overview: 'إحصائيات مبيعات ملخص طلبات موافقات',
      live_ops: 'عمليات مباشرة مراقبة طوارئ',
      moderation: 'حماية محتوى رقابة بلاغات حظر اخلاقية عبثية عزل انذار',
      vscodroid_sync: 'vscodroid github git مزامنة سحب تحديثات رابط سكربت',
      marketplace_styles: 'ثيم الوان واجهة شريط سفلي تكبير عرض',
      content: 'شعار بنرات نصوص محتوى ترويجي',
      marketing_studio: 'سلايدر صور كوبون خصم مهام تحديات اعلانات بنرات فيديو فلاش شريط',
      ai_voice: 'ذكاء اصطناعي صوت محادثة gemini',
      commissions: 'عمولة ضريبة vat محفظة توصيل رسوم',
      categories: 'تصنيف اقسام رئيسي فرعي',
      catalog: 'متاجر منتجات طلبات حراج عقارات',
      finance: 'ضمان حوالات محافظ تسوية سحوبات',
      disputes: 'نزاعات تحكيم شكاوى',
      payment_methods: 'طرق دفع بنوك جيب ون كاش تقارير',
      accounts: 'مستخدمين موظفين صلاحيات تفعيل',
      locations: 'محافظات مديريات مناطق توصيل',
      security: 'واتساب otp امان سجل مراجعة',
      database: 'نسخة احتياطية قاعدة بيانات استعادة',
      dev_notes: 'ملاحظات التطوير سجل تحسينات اخطاء ميزات كنز لايف',
    };
    return availableTabs.filter(
      (t) =>
        normalizeAr(t.label).includes(q) ||
        normalizeAr(keywordsByTab[t.id] || '').includes(q)
    );
  }, [adminTabQuery, availableTabs]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesRole =
        userRoleFilter === 'all' || u.role === userRoleFilter;
      const matchesStatus =
        userStatusFilter === 'all' || u.accountStatus === userStatusFilter;
      const q = userSearch.trim().toLowerCase();
      const matchesQ =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.phone.includes(q) ||
        u.governorate.includes(q);
      return matchesRole && matchesStatus && matchesQ;
    });
  }, [users, userRoleFilter, userStatusFilter, userSearch]);

  const openEditUserModal = (user: PlatformUser) => {
    setEditingUser(user);
    setEditUserName(user.name);
    setEditUserUsername(user.username || '');
    setEditUserPassword('');
    setEditUserPhone(user.phone);
    setEditUserRole(user.role);
    setEditUserTitle(user.staffTitle || '');
    setEditUserGov(user.governorate);
    setEditUserDistrict(user.district);
    setEditUserWallet(user.preferredWallet);
    setEditUserWalletNum(user.walletNumber);
    setEditUserBalance(String(user.walletBalance));
    setEditUserStatus(user.accountStatus);
    setEditUserPermissions(
      getEffectivePermissions(user, config.roleEntryPermissions)
    );
    setErrorNote('');
  };

  const toggleEditUserPermission = (perm: PermissionKey) => {
    setEditUserPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (editUserPassword.trim() && editUserPassword.trim().length < 8) {
      setErrorNote('كلمة المرور الجديدة يجب أن تتكون من 8 أحرف على الأقل.');
      return;
    }
    setSaving(true);
    setErrorNote('');
    setStatusNote('');
    try {
      await onEditUserFull(editingUser.id, {
        name: editUserName.trim(),
        username: editUserUsername.trim() || undefined,
        password: editUserPassword.trim() || undefined,
        phone: editUserPhone.trim(),
        role: editUserRole,
        staffTitle: editUserTitle.trim() || undefined,
        governorate: editUserGov,
        district: editUserDistrict,
        preferredWallet: editUserWallet,
        walletNumber: editUserWalletNum.trim(),
        walletBalance: Math.max(0, Number(editUserBalance) || 0),
        accountStatus: editUserStatus,
        permissions: editUserPermissions,
      });
      setStatusNote(`تم تحديث بيانات وصلاحيات ${editUserName} بنجاح.`);
      setEditingUser(null);
    } catch (err) {
      setErrorNote(
        err instanceof Error ? err.message : 'تعذر حفظ تعديلات المستخدم.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCommissionConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusNote('');
    setErrorNote('');
    try {
      await onSaveConfig(draftConfig);
      setStatusNote(
        'تم حفظ نسب العمولات وحسابات المنصة الرسمية وإعدادات التسعير والأمان.'
      );
    } catch (err) {
      setErrorNote(
        err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim() || !staffPhone.trim()) return;
    if (staffPassword.trim() && staffPassword.trim().length < 8) {
      setErrorNote('كلمة مرور الموظف يجب أن تتكون من 8 أحرف على الأقل.');
      return;
    }
    setSaving(true);
    setStatusNote('');
    setErrorNote('');
    try {
      const govObj = governorates.find((g) => g.name === staffGov);
      await onAddStaff({
        name: staffName.trim(),
        phone: staffPhone.trim(),
        password: staffPassword.trim() || undefined,
        staffTitle,
        governorate: staffGov,
        district: govObj?.districts[0] || 'التحرير',
        permissions: staffPermissions,
      });
      setStaffName('');
      setStaffPhone('');
      setStaffPassword('');
      setStatusNote('تمت إضافة الموظف ومنحه الصلاحيات المحددة بنجاح.');
    } catch (err) {
      setErrorNote(
        err instanceof Error ? err.message : 'تعذر إضافة الموظف.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    await onSendSupportChat(replyOrderId, replyText.trim());
    setReplyText('');
  };

  const handleExportOrdersCsv = () => {
    const escapeCsv = (val: string | number) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const headers = [
      'رقم التتبع',
      'العميل',
      'المتجر / المهني',
      'من المحافظة',
      'إلى المحافظة',
      'قيمة الطلب (ر.ي)',
      'رسوم التوصيل (ر.ي)',
      'عمولة المنصة (ر.ي)',
      'الحالة',
      'طريقة الدفع',
      'التاريخ',
    ];
    const rows = orders.map((o) =>
      [
        o.trackingCode,
        o.customerName,
        o.storeName,
        o.pickupGovernorate,
        o.dropoffGovernorate,
        o.financials.orderSubtotal,
        o.financials.deliveryFee,
        o.financials.totalPlatformRevenue,
        getOrderStatusLabel(o),
        WALLET_LABELS[o.paymentMethod] || o.paymentMethod,
        o.createdAt,
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kanz-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setStatusNote(`تم تصدير ${orders.length} سجل طلب إلى ملف CSV بنجاح.`);
  };

  const editGovObj =
    governorates.find((g) => g.name === editUserGov) || governorates[0];

  return (
    <div
      data-testid="admin-dashboard-shell"
      data-admin-workspace-mode={adminWorkspaceMode}
      data-admin-fullwidth={adminFullWidth ? 'on' : 'off'}
      className={`${
        adminFullWidth ? 'max-w-full' : 'max-w-[1360px]'
      } mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-24 space-y-6 transition-[max-width] duration-200`}
    >
      <CharacterDialogueBanner section="admin" />
      {/* Admin Header — signature elevated hero */}
      <div className="kanz-admin-hero flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="kanz-chip kanz-chip-ai">ذكاء سيادي</span>
              <span className="kanz-chip kanz-chip-live">RBAC نشط</span>
              <span className="kanz-chip kanz-chip-muted">{totalDistrictsCount} مديرية</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#121619] font-display">
              لوحة التحكم الشاملة لإدارة المنصة والصلاحيات
            </h1>
            <p className="text-xs sm:text-sm text-[#4B5563] mt-1 leading-relaxed">
              تحكم مركزي بالواجهات، الصلاحيات، الحسابات، المتاجر، العمولات، المالية، الصوت، الشخصيات المتحركة، والذكاء الاصطناعي — دون المساس بأي مسار تشغيلي قائم.
            </p>
          </div>
          {currentUser && (
            <div className="px-3.5 py-2.5 bg-white/90 border border-[#E2DFD7] rounded-xl text-xs shrink-0 self-start md:self-auto shadow-sm">
              <div className="font-bold text-[#121619]">
                {currentUser.name} · {currentUser.staffTitle || ROLE_LABELS[currentUser.role]}
              </div>
              <div className="text-[#0E7C5B] font-mono-num mt-0.5">
                الصلاحيات النشطة: {getEffectivePermissions(currentUser).length} / {ALL_PERMISSIONS.length}
              </div>
            </div>
          )}
        </div>

        {currentUser && (
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Admin Quick Jump Search */}
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-3.5 h-3.5 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                data-testid="admin-quick-search"
                value={adminTabQuery}
                onChange={(e) => setAdminTabQuery(e.target.value)}
                placeholder="بحث سريع في أقسام الإدارة..."
                aria-label="بحث سريع في أقسام الإدارة"
                className="w-full pr-8 pl-3 py-2 min-h-[40px] text-xs bg-white border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-none"
              />
              {filteredTabOptions.length > 0 && (
                <div className="absolute top-full right-0 left-0 mt-1.5 z-40 bg-white border border-[#D1CEC5] rounded-xl shadow-lg p-1.5 space-y-0.5 max-h-64 overflow-y-auto">
                  {filteredTabOptions.map((match) => (
                    <button
                      key={match.id}
                      type="button"
                      data-testid={`admin-search-result-${match.id}`}
                      onClick={() => {
                        setTab(match.id);
                        setAdminTabQuery('');
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#121619] hover:bg-[#ECFDF5] hover:text-[#0E7C5B] cursor-pointer text-right"
                    >
                      <span className="flex items-center gap-2">
                        {match.icon}
                        <span>{match.label}</span>
                      </span>
                      {(tabBadges[match.id] || 0) > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-[#B4741E]/15 text-[#B4741E] font-mono-num text-[10px] font-bold">
                          {tabBadges[match.id]}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              data-testid="admin-toggle-fullwidth-btn"
              onClick={() => setAdminFullWidth((v) => !v)}
              aria-pressed={adminFullWidth}
              title={adminFullWidth ? 'العودة للعرض المتوازن' : 'توسيع نافذة الإدارة لملء الشاشة'}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                adminFullWidth
                  ? 'bg-[#121619] text-white border-[#121619]'
                  : 'bg-white text-[#121619] border-[#D1CEC5] hover:border-[#0E7C5B]'
              }`}
            >
              {adminFullWidth ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
              <span>
                {adminFullWidth ? 'عرض متوازن' : 'تكبير النافذة'}
              </span>
            </button>

            {hasPermission(currentUser, 'admin_dashboard') && (
              <button
                type="button"
                data-testid="admin-vscodroid-sync-btn"
                onClick={() => setTab('vscodroid_sync')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-extrabold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  tab === 'vscodroid_sync'
                    ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                    : 'bg-[#ECFDF5] text-[#0E7C5B] border-[#A7F3D0] hover:bg-[#0E7C5B] hover:text-white'
                }`}
              >
                <CloudDownload className="w-4 h-4" />
                <span>سحب تحديثات VsCodroid</span>
              </button>
            )}
            {canManageSiteContent && (
              <button
                type="button"
                data-testid="admin-marketplace-styles-btn"
                onClick={() => setTab('marketplace_styles')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  tab === 'marketplace_styles'
                    ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                    : 'bg-white text-[#121619] border-[#D1CEC5] hover:border-[#0E7C5B]'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>تخصيص الواجهات والثيمات</span>
              </button>
            )}
            {onPreviewStorefront && (
              <button
                type="button"
                data-testid="admin-preview-storefront-btn"
                onClick={onPreviewStorefront}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl text-xs font-bold border border-[#0E7C5B] bg-[#ECFDF5] text-[#0E7C5B] hover:bg-[#0E7C5B] hover:text-white cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <span>معاينة في الواجهة</span>
              </button>
            )}
          </div>
        )}

        {/* Grouped Tabs Header Bar (shown in grouped_tabs mode on desktop, and always on < lg mobile) */}
        <div className={`${adminWorkspaceMode === 'categorized_sidebar' ? 'lg:hidden' : ''} space-y-2.5`}>
          {/* Group Selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {groupedAdminTabs.map((grp) => {
              const isGrpActive = grp.group === activeTabGroup;
              const grpBadgeCount = grp.items.reduce(
                (acc, item) => acc + (tabBadges[item.id] || 0),
                0
              );
              return (
                <button
                  key={grp.group}
                  type="button"
                  onClick={() => setTab(grp.items[0].id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    isGrpActive
                      ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                      : 'bg-white text-[#4B5563] border-[#E2DFD7] hover:text-[#121619]'
                  }`}
                >
                  <span>
                    {grp.label} ({grp.items.length})
                  </span>
                  {grpBadgeCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono-num text-[10px] font-bold ${
                        isGrpActive
                          ? 'bg-white/20 text-white'
                          : 'bg-[#B4741E]/15 text-[#B4741E]'
                      }`}
                    >
                      {grpBadgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {/* Sub-Tabs for Active Group */}
          <div className="flex items-center gap-1 p-1 bg-white border border-[#E2DFD7] rounded-xl overflow-x-auto no-scrollbar">
            {(groupedAdminTabs.find((g) => g.group === activeTabGroup)?.items || availableTabs).map((t) => {
              const badgeCount = tabBadges[t.id] || 0;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`admin-grouped-tab-${t.id}`}
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    tab === t.id
                      ? 'bg-[#121619] text-white'
                      : 'text-[#4B5563] hover:text-[#121619] hover:bg-[#F7F6F2]'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                  {badgeCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono-num text-[10px] font-bold ${
                        tab === t.id
                          ? 'bg-[#D4A459] text-[#121619]'
                          : 'bg-[#B4741E]/15 text-[#B4741E]'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div
        className={
          adminWorkspaceMode === 'categorized_sidebar'
            ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
            : 'space-y-6'
        }
      >
        {adminWorkspaceMode === 'categorized_sidebar' && (
          <aside
            data-testid="admin-categorized-sidebar"
            aria-label="تصنيفات لوحة التحكم"
            className="hidden lg:block lg:col-span-3 lg:sticky lg:top-20 bg-white border border-[#E2DFD7] rounded-2xl p-3.5 space-y-4"
          >
            {groupedAdminTabs.map((grp) => (
              <div key={grp.group} className="space-y-1">
                <div className="px-2.5 pb-1 text-[11px] font-bold text-[#6B7280]">
                  {grp.label}
                </div>
                {grp.items.map((t) => {
                  const isActive = tab === t.id;
                  const badgeCount = tabBadges[t.id] || 0;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      data-testid={`admin-tab-${t.id}`}
                      onClick={() => setTab(t.id)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 min-h-[40px] rounded-xl text-xs font-semibold text-right transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#0E7C5B] text-white'
                          : 'text-[#121619] hover:bg-[#F7F6F2]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {t.icon}
                        <span className="truncate">{t.label}</span>
                      </span>
                      {badgeCount > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono-num text-[10px] font-bold shrink-0 ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-[#B4741E]/15 text-[#B4741E]'
                          }`}
                        >
                          {badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </aside>
        )}

        <div
          className={
            adminWorkspaceMode === 'categorized_sidebar'
              ? 'lg:col-span-9 min-w-0 space-y-6'
              : 'space-y-6'
          }
        >

      {statusNote && (
        <div
          role="status"
          className="p-3.5 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0E7C5B] text-sm font-medium rounded-lg"
        >
          {statusNote}
        </div>
      )}

      {errorNote && (
        <div
          role="alert"
          className="p-3.5 bg-red-50 border border-red-200 text-red-700 text-sm font-medium rounded-lg"
        >
          {errorNote}
        </div>
      )}

      {/* TAB 1: Executive Overview */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <LatestDevelopmentsCard
            summary={computeLogisticsHubSummary({
              orders,
              transportRequests: directTransportRequests,
              transportBids,
              users,
              stores,
              driverWallets,
            })}
            onSelectAdminTab={(nextTab) => setTab(nextTab)}
            onNavigateSection={onNavigateSection}
          />
          {storefrontAnalytics && (
            <section
              data-testid="storefront-analytics-overview"
              className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-[#121619]">قمع تجربة المتجر</h2>
                  <p className="mt-0.5 text-[11px] text-[#4B5563]">الزيارات والبحث والإضافة والدفع والطلبات خلال آخر 5,000 حدث</p>
                </div>
                {storefrontAnalytics.lastUpdatedAt && (
                  <span className="text-[11px] text-[#4B5563]">آخر حدث: {new Date(storefrontAnalytics.lastUpdatedAt).toLocaleString('ar-YE')}</span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {[
                  ['storefront_visit', 'زيارات'],
                  ['search_submit', 'عمليات بحث'],
                  ['product_view', 'عرض منتج'],
                  ['add_to_cart', 'إضافة للسلة'],
                  ['checkout_open', 'فتح الدفع'],
                  ['order_created', 'طلبات مؤكدة'],
                ].map(([key, label]) => (
                  <div key={key} className="rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] p-3">
                    <div className="text-[11px] text-[#4B5563]">{label}</div>
                    <div className="mt-1 text-lg font-black font-mono-num text-[#0B6449]">
                      {storefrontAnalytics.events[key] || 0}
                    </div>
                  </div>
                ))}
              </div>
              {storefrontAnalytics.searches.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div className="rounded-xl border border-[#E2DFD7] p-3">
                    <div className="text-xs font-bold text-[#121619] mb-2">أكثر كلمات البحث</div>
                    <div className="flex flex-wrap gap-1.5">
                      {storefrontAnalytics.searches.slice(0, 10).map((item) => (
                        <span key={item.query} className="rounded-lg bg-[#F7F6F2] px-2 py-1 text-[11px] text-[#4B5563]">
                          {item.query} <strong className="font-mono-num text-[#0B6449]">({item.count})</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E2DFD7] p-3 text-xs text-[#4B5563] leading-relaxed">
                    <strong className="block text-[#121619] mb-1">مؤشرات الانسحاب</strong>
                    الزيارات: {storefrontAnalytics.events.storefront_visit || 0} ·
                    عمليات بحث بلا وصول؟ راجع الشروط وكلمات عدم التطابق.<br />
                    السلة إلى الطلب: {storefrontAnalytics.events.checkout_open
                      ? Math.round(((storefrontAnalytics.events.order_created || 0) / storefrontAnalytics.events.checkout_open) * 100)
                      : 0}% تقريبًا.
                  </div>
                </div>
              )}
            </section>
          )}

          {(() => {
            const urgent = buildAdminUrgentTasks({
              users,
              orders,
              transactions,
            });
            return (
              <div
                data-testid="admin-urgent-tasks-hub"
                className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 ${
                        urgent.totalUrgentCount > 0
                          ? 'text-[#B4741E]'
                          : 'text-[#0E7C5B]'
                      }`}
                    />
                    <h2 className="text-sm sm:text-base font-bold text-[#121619]">
                      مركز المهام العاجلة الآن
                    </h2>
                  </div>
                  <span className="text-xs font-mono-num font-bold text-[#4B5563]">
                    {urgent.totalUrgentCount > 0
                      ? `${urgent.totalUrgentCount} إجراء بانتظار المراجعة`
                      : 'لا توجد مهام متراكمة حالياً'}
                  </span>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    data-testid="urgent-tile-accounts"
                    onClick={() => setTab('accounts')}
                    className="p-3 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] hover:border-[#0E7C5B] text-right transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] text-[#4B5563]">
                      حسابات بانتظار التفعيل
                    </div>
                    <div className="text-lg font-bold font-mono-num text-[#121619] mt-0.5">
                      {urgent.pendingAccountsCount}
                    </div>
                  </button>
                  <button
                    type="button"
                    data-testid="urgent-tile-escrow"
                    onClick={() => setTab('finance')}
                    className="p-3 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] hover:border-[#0E7C5B] text-right transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] text-[#4B5563]">
                      حوالات قيد المطابقة
                    </div>
                    <div className="text-lg font-bold font-mono-num text-[#B4741E] mt-0.5">
                      {urgent.pendingEscrowCount}
                    </div>
                  </button>
                  <button
                    type="button"
                    data-testid="urgent-tile-disputes"
                    onClick={() => setTab('disputes')}
                    className="p-3 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] hover:border-[#0E7C5B] text-right transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] text-[#4B5563]">
                      نزاعات مفتوحة
                    </div>
                    <div className="text-lg font-bold font-mono-num text-red-700 mt-0.5">
                      {urgent.openDisputesCount}
                    </div>
                  </button>
                  <button
                    type="button"
                    data-testid="urgent-tile-payouts"
                    onClick={() => setTab('finance')}
                    className="p-3 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] hover:border-[#0E7C5B] text-right transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] text-[#4B5563]">
                      تسويات وسحوبات معلقة
                    </div>
                    <div className="text-lg font-bold font-mono-num text-[#0E7C5B] mt-0.5">
                      {urgent.pendingPayoutsCount + urgent.driverRemittedCount}
                    </div>
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Consolidated Executive Financial KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-5">
              <div className="text-xs text-[#4B5563]">
                إجمالي حركة التداول (GMV)
              </div>
              <div className="text-2xl font-bold text-[#121619] font-mono-num mt-1">
                {formatYER(metrics.gmv)}
              </div>
              <div className="text-xs text-[#6B7280] mt-1 font-mono-num">
                محجوز بالضمان: {formatYER(ledger.escrowHeldBalance)}
              </div>
            </div>

            <div className="bg-white border border-[#E2DFD7] rounded-xl p-5">
              <div className="text-xs text-[#4B5563]">
                عمولات المنصة المحققة
              </div>
              <div className="text-2xl font-bold text-[#0E7C5B] font-mono-num mt-1">
                {formatYER(ledger.realizedPlatformRevenue)}
              </div>
              <div className="text-xs text-[#6B7280] mt-1 font-mono-num">
                قيد التنفيذ: +{formatYER(ledger.projectedPlatformRevenue)}
              </div>
            </div>

            <div className="bg-white border border-[#E2DFD7] rounded-xl p-5">
              <div className="text-xs text-[#4B5563]">
                خزينة الإدارة ومحافظ الأعضاء
              </div>
              <div className="text-2xl font-bold text-[#121619] font-mono-num mt-1">
                {formatYER(ledger.adminTreasuryBalance)}
              </div>
              <div className="text-xs text-[#6B7280] mt-1 font-mono-num">
                التزام المحافظ: {formatYER(ledger.totalUserWalletsLiability)}
              </div>
            </div>

            <div className="bg-white border border-[#E2DFD7] rounded-xl p-5">
              <div className="text-xs text-[#4B5563]">
                الاعتمادات وسحوبات الأرباح المعلقة
              </div>
              <div className="text-2xl font-bold text-[#B4741E] font-mono-num mt-1">
                {formatYER(ledger.pendingPayoutsTotal)}
              </div>
              <div className="text-xs text-[#6B7280] mt-1 font-mono-num">
                {ledger.pendingPayoutsCount} طلب سحب · {metrics.pendingApprovals} حساب بانتظار التفعيل
              </div>
            </div>
          </div>

          {/* 5-Column Interactive Marketplace Ecosystem Pulse */}
          <div
            data-testid="admin-ecosystem-pulse"
            className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3"
          >
            <button
              type="button"
              onClick={() => canCatalog && setTab('catalog')}
              className="bg-white border border-[#E2DFD7] hover:border-[#0E7C5B] rounded-xl p-4 text-right transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-semibold text-[#4B5563]">المتاجر والمنتجات</div>
              <div className="text-[15px] font-bold font-mono-num text-[#121619] mt-1 leading-snug">
                {stores.length} متجر · {products.length} صنف
              </div>
              <div className="text-[11px] text-[#0E7C5B] font-mono-num mt-0.5">
                {stores.filter((s) => s.verified).length} موثق رسمياً
              </div>
            </button>

            <button
              type="button"
              onClick={() => canCatalog && setTab('catalog')}
              className="bg-white border border-[#E2DFD7] hover:border-[#0E7C5B] rounded-xl p-4 text-right transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-semibold text-[#4B5563]">سوق الحراج</div>
              <div className="text-lg font-bold font-mono-num text-[#121619] mt-1">
                {harajListings.length} إعلان
              </div>
              <div className="text-[11px] text-[#B4741E] font-mono-num mt-0.5">
                {harajReports.filter((r) => r.status === 'open').length} بلاغ قيد المراجعة
              </div>
            </button>

            <button
              type="button"
              onClick={() => canCatalog && setTab('catalog')}
              className="bg-white border border-[#E2DFD7] hover:border-[#0E7C5B] rounded-xl p-4 text-right transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-semibold text-[#4B5563]">سوق العقارات</div>
              <div className="text-lg font-bold font-mono-num text-[#121619] mt-1">
                {realEstateAds.length} إعلان عقاري
              </div>
              <div className="text-[11px] text-[#0E7C5B] font-mono-num mt-0.5">
                {realEstateAds.filter((a) => a.status === 'pending_payment_approval').length} بانتظار الاعتماد
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTab('live_ops')}
              className="bg-white border border-[#E2DFD7] hover:border-[#0E7C5B] rounded-xl p-4 text-right transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-semibold text-[#4B5563]">النقل والشحن المباشر</div>
              <div className="text-lg font-bold font-mono-num text-[#121619] mt-1">
                {directTransportRequests.length} رحلة
              </div>
              <div className="text-[11px] text-[#0E7C5B] font-mono-num mt-0.5">
                {governorates.filter((g) => g.active).length} محافظة مخدومة
              </div>
            </button>

            <button
              type="button"
              onClick={() => (canApproveAccounts || canEditAnyUser) && setTab('accounts')}
              className="bg-white border border-[#E2DFD7] hover:border-[#0E7C5B] rounded-xl p-4 text-right transition-colors cursor-pointer col-span-2 md:col-span-1"
            >
              <div className="text-[11px] font-semibold text-[#4B5563]">قاعدة الحسابات</div>
              <div className="text-lg font-bold font-mono-num text-[#121619] mt-1">
                {users.length} عضو مسجل
              </div>
              <div className="text-[11px] text-[#0E7C5B] font-mono-num mt-0.5">
                {users.filter((u) => u.accountStatus === 'active').length} نشط ومعتمد
              </div>
            </button>
          </div>

          {/* Quick Platform Governance Strip */}
          {(canSecurity || canCommissions || canManageSiteContent) && (
            <div
              data-testid="admin-governance-strip"
              className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#121619]">
                  مفاتيح الحوكمة السريعة للمنصة
                </h2>
                <span className="text-[11px] text-[#4B5563]">
                  تُحفظ الإعدادات مباشرة على الخادم وتُطبق فوراً
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                <label className="min-h-[52px] flex items-center justify-between gap-2 p-3 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] cursor-pointer">
                  <span className="font-semibold text-[#121619] leading-snug">تحقق واتساب</span>
                  <input
                    type="checkbox"
                    checked={config.requireWhatsappOtp}
                    onChange={(e) =>
                      void onSaveConfig({ requireWhatsappOtp: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#0E7C5B] shrink-0"
                  />
                </label>
                <label className="min-h-[52px] flex items-center justify-between gap-2 p-3 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] cursor-pointer">
                  <span className="font-semibold text-[#121619] leading-snug">اعتماد الإدارة للحسابات</span>
                  <input
                    type="checkbox"
                    checked={config.requireAdminApprovalForAll !== false}
                    onChange={(e) =>
                      void onSaveConfig({
                        requireAdminApprovalForAll: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#0E7C5B] shrink-0"
                  />
                </label>
                <label className="min-h-[52px] flex items-center justify-between gap-2 p-3 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] cursor-pointer">
                  <span className="font-semibold text-[#121619] leading-snug">الضمان المالي التلقائي</span>
                  <input
                    type="checkbox"
                    checked={config.escrowAutoHold}
                    onChange={(e) =>
                      void onSaveConfig({ escrowAutoHold: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#0E7C5B] shrink-0"
                  />
                </label>
                <label className="min-h-[52px] flex items-center justify-between gap-2 p-3 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] cursor-pointer">
                  <span className="font-semibold text-[#121619] leading-snug">الشريط السفلي الافتراضي</span>
                  <input
                    type="checkbox"
                    checked={config.siteContent?.defaultBottomNavEnabled !== false}
                    onChange={(e) =>
                      void onSaveConfig({
                        siteContent: {
                          ...mergeSiteContent(config.siteContent),
                          defaultBottomNavEnabled: e.target.checked,
                        },
                      })
                    }
                    className="w-4 h-4 accent-[#0E7C5B] shrink-0"
                  />
                </label>
              </div>
            </div>
          )}

          {canFinance &&
            (pendingEscrowVerifications.length > 0 ||
              driverRemittedOrders.length > 0 ||
              openDisputeOrders.length > 0 ||
              platformDocuments.some((d) => d.status === 'sent')) && (
              <div className="bg-white border border-[#B4741E]/50 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs sm:text-sm">
                  <AlertTriangle className="w-4 h-4 text-[#B4741E] shrink-0" />
                  <span className="font-bold text-[#121619]">
                    تنبيهات الضمان والمراسلات:{' '}
                    <span className="font-mono-num text-[#B4741E]">
                      {pendingEscrowVerifications.length}
                    </span>{' '}
                    حوالة عميل ·{' '}
                    <span className="font-mono-num text-[#0E7C5B]">
                      {driverRemittedOrders.length}
                    </span>{' '}
                    تسوية سائق ·{' '}
                    <span className="font-mono-num text-[#121619]">
                      {platformDocuments.filter((d) => d.status === 'sent').length}
                    </span>{' '}
                    وثيقة مرسلة للنظام الأساسي ·{' '}
                    <span className="font-mono-num text-red-700">
                      {openDisputeOrders.length}
                    </span>{' '}
                    نزاع مفتوح
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('finance')}
                  className="px-3.5 py-2 text-xs font-semibold bg-[#121619] text-white rounded-lg hover:bg-[#272D33] cursor-pointer"
                >
                  فتح بوابة الضمان والوثائق ←
                </button>
              </div>
            )}

          {canSecurity && otpQueue.some((q) => !q.verified) && (
            <div className="bg-white border border-[#0E7C5B]/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs sm:text-sm">
                <span className="font-bold text-[#121619]">
                  يوجد{' '}
                  <span className="font-mono-num text-[#0E7C5B]">
                    {otpQueue.filter((q) => !q.verified).length}
                  </span>{' '}
                  طلب تحقق عبر واتساب بانتظار المراجعة والرد من الإدارة
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTab('security')}
                className="px-3.5 py-2 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] cursor-pointer"
              >
                فتح بريد التحقق عبر واتساب ←
              </button>
            </div>
          )}

          {canApproveAccounts && pendingUsers.length > 0 && (
            <div className="bg-white border border-[#B4741E]/40 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#121619]">
                    طلبات الموافقة على الحسابات الجديدة ({pendingUsers.length})
                  </h2>
                  <p className="text-xs text-[#4B5563]">
                    حسابات موثقة عبر واتساب وبانتظار موافقة لوحة التحكم وتفعيل الصلاحيات
                  </p>
                </div>
                {(canStaffRbac || canEditAnyUser) && (
                  <button
                    type="button"
                    onClick={() => setTab('accounts')}
                    className="text-xs font-semibold text-[#0E7C5B] hover:underline cursor-pointer"
                  >
                    إدارة وتخصيص الصلاحيات ←
                  </button>
                )}
              </div>

              <div className="divide-y divide-[#E2DFD7]">
                {pendingUsers.map((pu) => (
                  <div
                    key={pu.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-sm font-bold text-[#121619]">
                        {pu.name} ·{' '}
                        <span className="text-xs font-normal text-[#4B5563]">
                          {ROLE_LABELS[pu.role]}
                        </span>
                      </div>
                      <div className="text-xs text-[#4B5563] font-mono-num">
                        {pu.phone} · {pu.governorate} - {pu.district}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {canEditAnyUser && (
                        <button
                          type="button"
                          onClick={() => openEditUserModal(pu)}
                          className="px-3 py-1.5 text-xs font-semibold border border-[#121619] text-[#121619] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                        >
                          تخصيص الصلاحيات
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await onUpdateUserStatus(pu.id, 'active');
                          setStatusNote(`تمت الموافقة على حساب ${pu.name} وتفعيله.`);
                        }}
                        className="px-3.5 py-1.5 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] cursor-pointer"
                      >
                        موافقة وتفعيل الحساب
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Orders Ledger Table */}
          <div className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
            <div className="p-5 border-b border-[#E2DFD7] flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#121619]">
                سجل العمليات والطلبات المباشر
              </h2>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="search"
                  value={overviewOrderQuery}
                  onChange={(e) => setOverviewOrderQuery(e.target.value)}
                  placeholder="بحث برقم التتبع، العميل، أو المتجر..."
                  className="px-3 py-1.5 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg min-w-[200px]"
                />
                <span className="text-xs text-[#4B5563] font-mono-num">
                  {orders.length} سجل
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setExportSpec(
                      buildAdminPlatformReportPdfSpec(
                        orders,
                        transactions,
                        config,
                        'سجل الطلبات والنظرة العامة'
                      )
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>التقرير المالي الشامل PDF / واتساب</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportOrdersCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#F7F6F2] border border-[#D1CEC5] text-[#121619] rounded-lg hover:border-[#0E7C5B] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#0E7C5B]" />
                  <span>تصدير CSV</span>
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead className="bg-[#F7F6F2] border-b border-[#E2DFD7] text-[#4B5563]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">الكود</th>
                    <th className="py-3 px-4 font-semibold">العميل والمتجر</th>
                    <th className="py-3 px-4 font-semibold">المسار</th>
                    <th className="py-3 px-4 font-semibold">ثمن الطلب</th>
                    <th className="py-3 px-4 font-semibold">التوصيل</th>
                    <th className="py-3 px-4 font-semibold">عمولة التطبيق</th>
                    <th className="py-3 px-4 font-semibold">الحالة</th>
                    <th className="py-3 px-4 font-semibold">الفاتورة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DFD7]">
                  {orders
                    .filter((o) => {
                      const q = overviewOrderQuery.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        o.trackingCode.toLowerCase().includes(q) ||
                        o.customerName.toLowerCase().includes(q) ||
                        o.storeName.toLowerCase().includes(q)
                      );
                    })
                    .map((o) => (
                    <tr key={o.id} className="hover:bg-[#F7F6F2]/60">
                      <td className="py-3 px-4 font-mono-num font-semibold text-[#121619]">
                        {o.trackingCode}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#121619]">
                          {o.customerName}
                        </div>
                        <div className="text-xs text-[#4B5563]">
                          {o.storeName}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#4B5563]">
                        {o.pickupGovernorate} ← {o.dropoffGovernorate}
                      </td>
                      <td className="py-3 px-4 font-mono-num">
                        {formatYER(o.financials.orderSubtotal)}
                      </td>
                      <td className="py-3 px-4 font-mono-num">
                        {formatYER(o.financials.deliveryFee)}
                      </td>
                      <td className="py-3 px-4 font-mono-num font-bold text-[#0E7C5B]">
                        {formatYER(o.financials.totalPlatformRevenue)}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#121619]">
                        {getOrderStatusLabel(o)}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() =>
                            setExportSpec(buildPlatformOrderPdfSpec(o, 'admin'))
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-[#0E7C5B]/40 text-[#0E7C5B] rounded-lg hover:bg-[#0E7C5B]/10 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>PDF / واتساب</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {craftQuotes.length > 0 && (
            <div className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
              <div className="p-5 border-b border-[#E2DFD7] flex items-center justify-between">
                <h2 className="text-base font-bold text-[#121619]">
                  متابعة طلبات المعاينة والتسعير المهنية
                </h2>
                <span className="text-xs text-[#4B5563] font-mono-num">
                  {craftQuotes.length} طلب
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs sm:text-sm">
                  <thead className="bg-[#F7F6F2] border-b border-[#E2DFD7] text-[#4B5563]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">العنوان</th>
                      <th className="py-3 px-4 font-semibold">العميل</th>
                      <th className="py-3 px-4 font-semibold">المهني / الورشة</th>
                      <th className="py-3 px-4 font-semibold">المبلغ المقدر</th>
                      <th className="py-3 px-4 font-semibold">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2DFD7]">
                    {craftQuotes.slice(0, 12).map((q) => (
                      <tr key={q.id} className="hover:bg-[#F7F6F2]/60">
                        <td className="py-3 px-4 font-semibold text-[#121619]">
                          {q.problemTitle}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#4B5563]">
                          {q.customerName} ({q.governorate})
                        </td>
                        <td className="py-3 px-4 text-xs text-[#121619]">
                          {q.storeName}
                        </td>
                        <td className="py-3 px-4 font-mono-num font-semibold text-[#0E7C5B]">
                          {q.quotedAmount ? formatYER(q.quotedAmount) : 'قيد التسعير'}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-[#121619]">
                          {CRAFT_QUOTE_STATUS_LABELS[q.status]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Commission, Pricing & Platform Wallet Accounts */}
      {tab === 'commissions' && canCommissions && (
        <form
          onSubmit={handleSaveCommissionConfig}
          className="bg-white border border-[#E2DFD7] rounded-xl p-6 space-y-6"
        >
          <div className="border-b border-[#E2DFD7] pb-4">
            <h2 className="text-lg font-bold text-[#121619]">
              محرك نسب العمولات ورسوم التوصيل وحسابات التحصيل الرسمية
            </h2>
            <p className="text-xs text-[#4B5563] mt-1">
              أي تعديل هنا يُطبق فوراً على الطلبات الجديدة، شاشات الدفع للعملاء،
              وشاشات التحويل للسائقين والتجار.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label
                htmlFor="cfg-merchant-comm"
                className="block text-xs font-semibold text-[#121619] mb-1.5"
              >
                عمولة التطبيق من المتاجر (%)
              </label>
              <input
                id="cfg-merchant-comm"
                type="number"
                min={0}
                max={50}
                step={0.5}
                value={draftConfig.merchantCommissionPercent}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    merchantCommissionPercent: Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-craft-comm"
                className="block text-xs font-semibold text-[#121619] mb-1.5"
              >
                عمولة التطبيق من أصحاب المهن (%)
              </label>
              <input
                id="cfg-craft-comm"
                type="number"
                min={0}
                max={50}
                step={0.5}
                value={draftConfig.craftsmanCommissionPercent}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    craftsmanCommissionPercent: Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-driver-comm"
                className="block text-xs font-semibold text-[#121619] mb-1.5"
              >
                عمولة التطبيق من رسوم التوصيل (%)
              </label>
              <input
                id="cfg-driver-comm"
                type="number"
                min={0}
                max={50}
                step={0.5}
                value={draftConfig.driverDeliveryCommissionPercent}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    driverDeliveryCommissionPercent: Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-dist-fee"
                className="block text-xs font-semibold text-[#121619] mb-1.5"
              >
                إضافة التوصيل بين المديريات (ر.ي)
              </label>
              <input
                id="cfg-dist-fee"
                type="number"
                min={0}
                step={100}
                value={draftConfig.interDistrictSurcharge}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    interDistrictSurcharge: Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-gov-fee"
                className="block text-xs font-semibold text-[#121619] mb-1.5"
              >
                إضافة الشحن بين المحافظات (ر.ي)
              </label>
              <input
                id="cfg-gov-fee"
                type="number"
                min={0}
                step={100}
                value={draftConfig.interGovernorateSurcharge}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    interGovernorateSurcharge: Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-support-wa"
                className="block text-xs font-semibold text-[#121619] mb-1.5"
              >
                رقم واتساب التحقق والدعم الرسمي
              </label>
              <input
                id="cfg-support-wa"
                type="text"
                value={draftConfig.supportWhatsappNumber}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    supportWhatsappNumber: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-jaib"
                className="block text-xs font-semibold text-[#121619] mb-1.5"
              >
                رقم حساب المنصة في محفظة جيب (Jaib)
              </label>
              <input
                id="cfg-jaib"
                type="text"
                value={draftConfig.platformJaibAccount || ''}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    platformJaibAccount: e.target.value,
                  })
                }
                placeholder="770338281"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-onecash"
                className="block text-xs font-semibold text-[#121619] mb-1.5"
              >
                رقم حساب المنصة في ون كاش (OneCash)
              </label>
              <input
                id="cfg-onecash"
                type="text"
                value={draftConfig.platformOneCashAccount || ''}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    platformOneCashAccount: e.target.value,
                  })
                }
                placeholder="770338281"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-vat"
                className="block text-xs font-semibold text-[#121619] mb-1.5"
              >
                نسبة الضريبة / الرسوم الحكومية المضافة (%)
              </label>
              <input
                id="cfg-vat"
                type="number"
                min={0}
                max={25}
                step={0.5}
                value={draftConfig.taxVatPercent ?? 0}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    taxVatPercent: Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="cfg-apk-url"
                className="block text-xs font-semibold text-[#121619] mb-1.5"
              >
                رابط ملف تطبيق الأندرويد المباشر (APK)
              </label>
              <input
                id="cfg-apk-url"
                type="text"
                dir="ltr"
                value={draftConfig.apkDownloadUrl || ''}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    apkDownloadUrl: e.target.value,
                  })
                }
                placeholder="https://example.com/kanz-al-yemen.apk أو /kanz-al-yemen.apk"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num text-left"
              />
              <p className="text-[11px] text-[#4B5563] mt-1">
                يُحفظ الرابط لواجهة الخادم البرمجية <span className="font-mono-num">/api/app/apk-info</span> فقط. تم إلغاء زر «تحميل التطبيق» من الشريط العلوي، ويظهر للمستخدمين زر «تنزيل التحديثات» تلقائياً عند توفر تحديث جديد.
              </p>
              <div className="mt-4">
                <AndroidApkPanel isAdmin />
              </div>
            </div>

            <div className="flex items-center">
              <label className="w-full flex items-center justify-between gap-2 p-3 bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg cursor-pointer">
                <div>
                  <div className="text-xs font-bold text-[#121619]">
                    تفعيل الضمان التلقائي (Escrow)
                  </div>
                  <div className="text-[11px] text-[#4B5563]">
                    حجز المبلغ حتى تسليم الطلب
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={draftConfig.escrowAutoHold}
                  onChange={(e) =>
                    setDraftConfig({
                      ...draftConfig,
                      escrowAutoHold: e.target.checked,
                    })
                  }
                  className="w-4 h-4 accent-[#0E7C5B]"
                />
              </label>
            </div>
          </div>

          <div className="border-t border-[#E2DFD7] pt-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#121619]">
                عمولات ومضاعفات النقل المباشر، حراج الضمان، ورسوم العقارات
              </h3>
              <p className="text-xs text-[#4B5563] mt-0.5">
                تحكم بنسبة المنصة من رحلات النقل المباشر وصفقات حراج الضمان، ورسوم ومدة نشر إعلانات العقارات، ومعامل ضرب التعرفة لكل فئة مركبة.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
              <div>
                <label
                  htmlFor="cfg-direct-comm"
                  className="block text-xs font-semibold text-[#121619] mb-1.5"
                >
                  عمولة النقل المباشر (%)
                </label>
                <input
                  id="cfg-direct-comm"
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={draftConfig.directTransportCommissionPercent ?? 12}
                  onChange={(e) =>
                    setDraftConfig({
                      ...draftConfig,
                      directTransportCommissionPercent: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                />
              </div>

              <div>
                <label
                  htmlFor="cfg-haraj-comm"
                  className="block text-xs font-semibold text-[#121619] mb-1.5"
                >
                  عمولة حراج الضمان (%)
                </label>
                <input
                  id="cfg-haraj-comm"
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={draftConfig.harajEscrowCommissionPercent ?? 3}
                  onChange={(e) =>
                    setDraftConfig({
                      ...draftConfig,
                      harajEscrowCommissionPercent: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-[#E2DFD7] bg-[#FAF9F5] p-3 text-xs text-[#4B5563] leading-relaxed">
                أول إعلان في كل قسم مجاني لمرة واحدة فقط لكل مستخدم (لا يُعاد الرصيد المجاني عند الحذف). تُخصم رسوم كل إعلان تالٍ أو تجديد مباشرة لكل إعلان، ويُحذف الإعلان تلقائياً عند انتهاء مدة العرض إن لم يُجدّد.
              </div>
            </div>

            {/* Unified Per-Ad Fee & Auto-Expiry Controls for Haraj, Real Estate & Jobs */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-1">
              {/* Haraj */}
              <div className="rounded-xl border border-[#E2DFD7] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#0E5B3A]">
                    سوق الحراج
                  </h4>
                  <span className="text-[11px] font-semibold text-[#5B4636] bg-[#FDF8EE] border border-[#E6CE9A] px-2 py-0.5 rounded-md">
                    لكل إعلان
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2.5">
                  <div>
                    <label
                      htmlFor="cfg-haraj-free"
                      className="block text-[11px] font-semibold text-[#121619] mb-1"
                    >
                      عدد الإعلانات المجانية (أولاً)
                    </label>
                    <input
                      id="cfg-haraj-free"
                      type="number"
                      min={0}
                      max={20}
                      step={1}
                      value={draftConfig.harajFreeAdsPerUser ?? 1}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          harajFreeAdsPerUser: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cfg-haraj-ad-fee"
                      className="block text-[11px] font-semibold text-[#121619] mb-1"
                    >
                      رسوم الإعلان التالي / التجديد (ر.ي)
                    </label>
                    <input
                      id="cfg-haraj-ad-fee"
                      type="number"
                      min={0}
                      max={1000000}
                      step={500}
                      value={
                        draftConfig.harajAdFee ??
                        draftConfig.harajMonthlySubscriptionFee ??
                        2000
                      }
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraftConfig({
                          ...draftConfig,
                          harajAdFee: val,
                          harajMonthlySubscriptionFee: val,
                        });
                      }}
                      className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cfg-haraj-days"
                      className="block text-[11px] font-semibold text-[#121619] mb-1"
                    >
                      مدة الإعلان قبل الحذف التلقائي (يوم)
                    </label>
                    <input
                      id="cfg-haraj-days"
                      type="number"
                      min={1}
                      max={365}
                      step={1}
                      value={
                        draftConfig.harajAdDurationDays ??
                        draftConfig.harajSubscriptionDurationDays ??
                        30
                      }
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraftConfig({
                          ...draftConfig,
                          harajAdDurationDays: val,
                          harajSubscriptionDurationDays: val,
                        });
                      }}
                      className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                    />
                  </div>
                </div>
              </div>

              {/* Real Estate */}
              <div className="rounded-xl border border-[#E2DFD7] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#0E5B3A]">
                    قسم العقارات
                  </h4>
                  <span className="text-[11px] font-semibold text-[#5B4636] bg-[#FDF8EE] border border-[#E6CE9A] px-2 py-0.5 rounded-md">
                    لكل إعلان
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2.5">
                  <div>
                    <label
                      htmlFor="cfg-re-free"
                      className="block text-[11px] font-semibold text-[#121619] mb-1"
                    >
                      عدد الإعلانات المجانية (أولاً)
                    </label>
                    <input
                      id="cfg-re-free"
                      type="number"
                      min={0}
                      max={20}
                      step={1}
                      value={draftConfig.realEstateFreeAdsPerUser ?? 1}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          realEstateFreeAdsPerUser: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cfg-re-fee"
                      className="block text-[11px] font-semibold text-[#121619] mb-1"
                    >
                      رسوم الإعلان التالي / التجديد (ر.ي)
                    </label>
                    <input
                      id="cfg-re-fee"
                      type="number"
                      min={0}
                      max={1000000}
                      step={500}
                      value={
                        draftConfig.realEstateListingFee ??
                        draftConfig.realEstateMonthlySubscriptionFee ??
                        3000
                      }
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraftConfig({
                          ...draftConfig,
                          realEstateListingFee: val,
                          realEstateMonthlySubscriptionFee: val,
                        });
                      }}
                      className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cfg-re-days"
                      className="block text-[11px] font-semibold text-[#121619] mb-1"
                    >
                      مدة الإعلان قبل الحذف التلقائي (يوم)
                    </label>
                    <input
                      id="cfg-re-days"
                      type="number"
                      min={1}
                      max={365}
                      step={1}
                      value={
                        draftConfig.realEstateAdDurationDays ??
                        draftConfig.realEstateSubscriptionDurationDays ??
                        30
                      }
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraftConfig({
                          ...draftConfig,
                          realEstateAdDurationDays: val,
                          realEstateSubscriptionDurationDays: val,
                        });
                      }}
                      className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                    />
                  </div>
                </div>
              </div>

              {/* Jobs */}
              <div className="rounded-xl border border-[#E2DFD7] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#0E5B3A]">
                    قسم الوظائف
                  </h4>
                  <span className="text-[11px] font-semibold text-[#5B4636] bg-[#FDF8EE] border border-[#E6CE9A] px-2 py-0.5 rounded-md">
                    لكل إعلان
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2.5">
                  <div>
                    <label
                      htmlFor="cfg-jobs-free"
                      className="block text-[11px] font-semibold text-[#121619] mb-1"
                    >
                      عدد الإعلانات المجانية (أولاً)
                    </label>
                    <input
                      id="cfg-jobs-free"
                      type="number"
                      min={0}
                      max={20}
                      step={1}
                      value={draftConfig.jobsConfig?.freeAdsPerUser ?? 1}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          jobsConfig: {
                            enabled: draftConfig.jobsConfig?.enabled ?? true,
                            postingFeeYer: draftConfig.jobsConfig?.postingFeeYer ?? 2000,
                            featuredFeeYer: draftConfig.jobsConfig?.featuredFeeYer ?? 5000,
                            allowedDurationsDays:
                              draftConfig.jobsConfig?.allowedDurationsDays ?? [7, 14, 30, 60],
                            defaultDurationDays:
                              draftConfig.jobsConfig?.defaultDurationDays ?? 30,
                            requireAdminApproval:
                              draftConfig.jobsConfig?.requireAdminApproval ?? false,
                            allowFreeForAdmins:
                              draftConfig.jobsConfig?.allowFreeForAdmins ?? true,
                            allowWalletPayment:
                              draftConfig.jobsConfig?.allowWalletPayment ?? true,
                            allowManualTransferRef:
                              draftConfig.jobsConfig?.allowManualTransferRef ?? true,
                            freeAdsPerUser: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cfg-jobs-fee"
                      className="block text-[11px] font-semibold text-[#121619] mb-1"
                    >
                      رسوم الإعلان التالي / التجديد (ر.ي)
                    </label>
                    <input
                      id="cfg-jobs-fee"
                      type="number"
                      min={0}
                      max={1000000}
                      step={500}
                      value={draftConfig.jobsConfig?.postingFeeYer ?? 2000}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          jobsConfig: {
                            enabled: draftConfig.jobsConfig?.enabled ?? true,
                            freeAdsPerUser: draftConfig.jobsConfig?.freeAdsPerUser ?? 1,
                            featuredFeeYer: draftConfig.jobsConfig?.featuredFeeYer ?? 5000,
                            allowedDurationsDays:
                              draftConfig.jobsConfig?.allowedDurationsDays ?? [7, 14, 30, 60],
                            defaultDurationDays:
                              draftConfig.jobsConfig?.defaultDurationDays ?? 30,
                            requireAdminApproval:
                              draftConfig.jobsConfig?.requireAdminApproval ?? false,
                            allowFreeForAdmins:
                              draftConfig.jobsConfig?.allowFreeForAdmins ?? true,
                            allowWalletPayment:
                              draftConfig.jobsConfig?.allowWalletPayment ?? true,
                            allowManualTransferRef:
                              draftConfig.jobsConfig?.allowManualTransferRef ?? true,
                            postingFeeYer: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cfg-jobs-days"
                      className="block text-[11px] font-semibold text-[#121619] mb-1"
                    >
                      مدة الإعلان قبل الحذف التلقائي (يوم)
                    </label>
                    <input
                      id="cfg-jobs-days"
                      type="number"
                      min={1}
                      max={365}
                      step={1}
                      value={draftConfig.jobsConfig?.defaultDurationDays ?? 30}
                      onChange={(e) => {
                        const val = Math.max(1, Math.min(365, Math.round(Number(e.target.value) || 30)));
                        const baseAllowed =
                          draftConfig.jobsConfig?.allowedDurationsDays ?? [7, 14, 30, 60];
                        const nextAllowed = baseAllowed.includes(val)
                          ? baseAllowed
                          : Array.from(new Set([...baseAllowed, val])).sort((a, b) => a - b);
                        setDraftConfig({
                          ...draftConfig,
                          jobsConfig: {
                            enabled: draftConfig.jobsConfig?.enabled ?? true,
                            freeAdsPerUser: draftConfig.jobsConfig?.freeAdsPerUser ?? 1,
                            postingFeeYer: draftConfig.jobsConfig?.postingFeeYer ?? 2000,
                            featuredFeeYer: draftConfig.jobsConfig?.featuredFeeYer ?? 5000,
                            requireAdminApproval:
                              draftConfig.jobsConfig?.requireAdminApproval ?? false,
                            allowFreeForAdmins:
                              draftConfig.jobsConfig?.allowFreeForAdmins ?? true,
                            allowWalletPayment:
                              draftConfig.jobsConfig?.allowWalletPayment ?? true,
                            allowManualTransferRef:
                              draftConfig.jobsConfig?.allowManualTransferRef ?? true,
                            allowedDurationsDays: nextAllowed,
                            defaultDurationDays: val,
                          },
                        });
                      }}
                      className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
              {(
                [
                  'motorcycle',
                  'sedan',
                  'taxi',
                  'suv',
                  'van',
                  'bus',
                  'luxury',
                  'pickup',
                  'truck',
                ] as TransportVehicleType[]
              ).map((vType) => {
                const multipliers = {
                  ...DEFAULT_VEHICLE_MULTIPLIERS,
                  ...(draftConfig.transportVehicleMultipliers || {}),
                };
                return (
                  <div key={vType}>
                    <label
                      htmlFor={`cfg-mult-${vType}`}
                      className="block text-xs font-semibold text-[#121619] mb-1.5"
                    >
                      معامل {TRANSPORT_VEHICLE_LABELS[vType]} (×)
                    </label>
                    <input
                      id={`cfg-mult-${vType}`}
                      type="number"
                      min={0.5}
                      max={10}
                      step={0.1}
                      value={multipliers[vType]}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          transportVehicleMultipliers: {
                            ...multipliers,
                            [vType]: Number(e.target.value) || 1,
                          },
                        })
                      }
                      className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Multi-Currency Exchange Rates Settings */}
          <div
            data-testid="admin-currency-config-section"
            className="border-t border-[#E2DFD7] pt-5 space-y-4"
          >
            <div>
              <h3 className="text-sm font-bold text-[#121619]">
                إعدادات تعدد العملات وأسعار الصرف مقابل الريال اليمني
              </h3>
              <p className="text-xs text-[#4B5563] mt-0.5">
                تحكم بالعملات المفعّلة للعملاء والتجار وسعر صرف كل عملة مقابل الريال اليمني (YER عملة الأساس).
              </p>
            </div>
            {(() => {
              const cc = sanitizeCurrencyConfig(
                draftConfig.currencyConfig,
                DEFAULT_CURRENCY_CONFIG
              );
              const updateCc = (patch: Partial<typeof cc>) => {
                setDraftConfig({
                  ...draftConfig,
                  currencyConfig: sanitizeCurrencyConfig(
                    { ...cc, ...patch },
                    DEFAULT_CURRENCY_CONFIG
                  ),
                });
              };
              return (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#121619] mb-1">
                        العملة الافتراضية للعرض
                      </label>
                      <select
                        aria-label="العملة الافتراضية للعرض"
                        value={cc.defaultDisplayCurrency}
                        onChange={(e) =>
                          updateCc({
                            defaultDisplayCurrency: e.target
                              .value as SupportedCurrencyCode,
                          })
                        }
                        className="w-full px-3 py-2 text-xs font-semibold bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                      >
                        {cc.enabledCurrencies.map((code) => (
                          <option key={code} value={code}>
                            {CURRENCY_META[code]?.labelAr} ({code})
                          </option>
                        ))}
                      </select>
                    </div>
                    {(['SAR', 'USD', 'AED'] as SupportedCurrencyCode[]).map(
                      (code) => (
                        <div key={code}>
                          <label
                            htmlFor={`cfg-rate-${code}`}
                            className="block text-xs font-semibold text-[#121619] mb-1"
                          >
                            1 {CURRENCY_META[code].labelAr} ({code}) = ر.ي
                          </label>
                          <input
                            id={`cfg-rate-${code}`}
                            type="number"
                            min={1}
                            step={0.5}
                            value={cc.ratesToBaseYer[code]}
                            onChange={(e) =>
                              updateCc({
                                ratesToBaseYer: {
                                  ...cc.ratesToBaseYer,
                                  [code]: Number(e.target.value) || 1,
                                },
                              })
                            }
                            className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
                          />
                        </div>
                      )
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {SUPPORTED_CURRENCY_CODES.map((code) => {
                      const isYer = code === 'YER';
                      const checked = cc.enabledCurrencies.includes(code);
                      return (
                        <label
                          key={code}
                          className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            disabled={isYer}
                            checked={checked}
                            onChange={(e) => {
                              const nextEnabled = e.target.checked
                                ? Array.from(
                                    new Set([...cc.enabledCurrencies, code])
                                  )
                                : cc.enabledCurrencies.filter((c) => c !== code);
                              updateCc({ enabledCurrencies: nextEnabled });
                            }}
                            className="w-4 h-4 accent-[#0E7C5B]"
                          />
                          <span>
                            {CURRENCY_META[code].labelAr} ({code})
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-[#0E7C5B] text-white text-sm font-semibold rounded-lg hover:bg-[#0B6449] cursor-pointer"
            >
              {saving ? 'جاري الحفظ...' : 'اعتماد وحفظ إعدادات العمولات والعملات'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: Accounts, Staff & Granular RBAC */}
      {tab === 'accounts' && (canApproveAccounts || canStaffRbac || canEditAnyUser) && (
        <div className="space-y-6">
          {canApproveAccounts && pendingUsers.length > 0 && (
            <div className="bg-white border border-[#B4741E]/40 rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#121619]">
                    طابور الموافقة على الحسابات المعلقة ({pendingUsers.length})
                  </h2>
                  <p className="text-xs text-[#4B5563]">
                    لن يتمكن أصحاب هذه الحسابات من استخدام المنصة إلا بعد الموافقة وتحديد الصلاحيات هنا.
                  </p>
                </div>
                {pendingUsers.length > 1 && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      setSaving(true);
                      setErrorNote('');
                      try {
                        for (const pu of pendingUsers) {
                          await onUpdateUserStatus(pu.id, 'active');
                        }
                        setStatusNote(`تمت الموافقة وتفعيل جميع الحسابات المعلقة (${pendingUsers.length}).`);
                      } catch (err) {
                        setErrorNote(
                          err instanceof Error ? err.message : 'تعذر اعتماد بعض الحسابات.'
                        );
                      } finally {
                        setSaving(false);
                      }
                    }}
                    className="px-3.5 py-2 text-xs font-bold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer"
                  >
                    اعتماد وتفعيل الكل ({pendingUsers.length})
                  </button>
                )}
              </div>
              <div className="divide-y divide-[#E2DFD7]">
                {pendingUsers.map((pu) => (
                  <div
                    key={pu.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-1.5">
                      <div className="text-sm font-bold text-[#121619]">
                        {pu.name} ·{' '}
                        <span className="text-xs font-normal text-[#4B5563]">
                          {ROLE_LABELS[pu.role]}
                        </span>
                      </div>
                      <div className="text-xs text-[#4B5563] font-mono-num">
                        {pu.phone} · {pu.governorate} - {pu.district} · المحفظة:{' '}
                        {WALLET_LABELS[pu.preferredWallet] || pu.preferredWallet}
                      </div>
                      {(pu.role === 'driver' ||
                        pu.nationalIdPhoto ||
                        pu.vehicleDocsPhoto) && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {pu.nationalIdPhoto ? (
                            <button
                              type="button"
                              onClick={() =>
                                setInspectedDocImage({
                                  title: `صورة البطاقة الشخصية - ${pu.name}`,
                                  src: pu.nationalIdPhoto!,
                                })
                              }
                              className="inline-flex items-center gap-1.5 p-1 pr-2 bg-[#F7F6F2] border border-[#D1CEC5] hover:border-[#0E7C5B] rounded-lg text-[11px] font-semibold text-[#121619] cursor-pointer"
                            >
                              <img
                                src={pu.nationalIdPhoto}
                                alt={`البطاقة الشخصية لـ ${pu.name}`}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded object-cover"
                              />
                              <span>البطاقة الشخصية</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-red-700">
                              البطاقة الشخصية غير مرفقة
                            </span>
                          )}
                          {pu.vehicleDocsPhoto ? (
                            <button
                              type="button"
                              onClick={() =>
                                setInspectedDocImage({
                                  title: `صورة أوراق المركبة - ${pu.name}`,
                                  src: pu.vehicleDocsPhoto!,
                                })
                              }
                              className="inline-flex items-center gap-1.5 p-1 pr-2 bg-[#F7F6F2] border border-[#D1CEC5] hover:border-[#0E7C5B] rounded-lg text-[11px] font-semibold text-[#121619] cursor-pointer"
                            >
                              <img
                                src={pu.vehicleDocsPhoto}
                                alt={`أوراق المركبة لـ ${pu.name}`}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded object-cover"
                              />
                              <span>أوراق المركبة</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-red-700">
                              أوراق المركبة غير مرفقة
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canEditAnyUser && (
                        <button
                          type="button"
                          onClick={() => openEditUserModal(pu)}
                          className="px-3 py-1.5 text-xs font-semibold border border-[#121619] text-[#121619] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                        >
                          تعديل وتحديد الصلاحيات
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await onUpdateUserStatus(pu.id, 'active');
                          setStatusNote(`تمت الموافقة على حساب ${pu.name} وتفعيل دخوله.`);
                        }}
                        className="px-3.5 py-1.5 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] cursor-pointer"
                      >
                        موافقة وتفعيل
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await onUpdateUserStatus(pu.id, 'suspended');
                          setStatusNote(`تم رفض/إيقاف حساب ${pu.name}.`);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold border border-red-200 text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
                      >
                        رفض / إيقاف
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {canStaffRbac && (
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4">
              <div className="flex flex-col gap-3 border-b border-[#E2DFD7] pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#121619]">
                      مصفوفة صلاحيات بداية الدخول والأقسام والمهام لجميع الأدوار
                    </h2>
                    <p className="text-xs text-[#4B5563]">
                      اختر أي دور لتحديد الصلاحيات والأقسام التي يحصل عليها من لحظة الاشتراك والدخول (تشمل القطاع الطبي والتجارة والموظفين).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setRoleMatrix((prev) => ({
                        ...prev,
                        [matrixRole]: getDefaultPermissionsForRole(matrixRole),
                      }))
                    }
                    className="px-3 py-1.5 text-xs font-semibold border border-[#D1CEC5] bg-[#F7F6F2] text-[#121619] rounded-lg hover:border-[#0E7C5B] cursor-pointer"
                  >
                    استعادة الافتراضي لدور ({ROLE_LABELS[matrixRole]})
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5" data-testid="rbac-matrix-role-tabs">
                  {NON_ADMIN_ROLES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      data-testid={`rbac-matrix-role-${r}`}
                      onClick={() => setMatrixRole(r)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                        matrixRole === r
                          ? 'bg-[#121619] text-white border-[#121619]'
                          : 'bg-[#F7F6F2] text-[#4B5563] border-[#E2DFD7] hover:border-[#0E7C5B]'
                      }`}
                    >
                      {ROLE_LABELS[r]} ({(roleMatrix[r] || []).length})
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Matrix Role Summary */}
              {(() => {
                const def = ROLE_CATALOG[matrixRole];
                const selectedPerms = roleMatrix[matrixRole] || [];
                return (
                  <div className="bg-[#0E7C5B]/5 border border-[#0E7C5B]/20 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-[#0B6449]">{def.labelAr}</span>
                      <span className="text-[#4B5563]"> · البوابة الافتراضية: </span>
                      <strong className="text-[#121619]">{def.workspaceLabelAr}</strong>
                      <div className="text-[11px] text-[#4B5563] mt-0.5">{def.descriptionAr}</div>
                    </div>
                    <span className="font-mono-num font-bold text-[#0E7C5B] bg-white border border-[#0E7C5B]/25 px-2.5 py-1 rounded-lg">
                      {selectedPerms.length} / {ALL_PERMISSIONS.length} صلاحية مفعلة
                    </span>
                  </div>
                );
              })()}

              <div className="space-y-3">
                {PERMISSION_GROUPS.map((grp) => {
                  const curr = roleMatrix[matrixRole] || [];
                  const selectedInGroup = grp.permissions.filter((p) => curr.includes(p)).length;
                  const allGroupSelected = selectedInGroup === grp.permissions.length;
                  return (
                    <div
                      key={grp.id}
                      className="border border-[#E2DFD7] rounded-xl p-3 space-y-2 bg-[#F7F6F2]/50"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-[#121619]">{grp.labelAr}</div>
                          <div className="text-[11px] text-[#4B5563]">{grp.descriptionAr}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setRoleMatrix((prev) => {
                              const currentList = prev[matrixRole] || [];
                              const nextList = allGroupSelected
                                ? currentList.filter((p) => !grp.permissions.includes(p))
                                : Array.from(new Set([...currentList, ...grp.permissions]));
                              return { ...prev, [matrixRole]: nextList };
                            })
                          }
                          className="text-[11px] font-semibold text-[#0E7C5B] hover:underline cursor-pointer"
                        >
                          {allGroupSelected
                            ? `إلغاء تحديد الكل (${selectedInGroup})`
                            : `تحديد كل المجموعة (${selectedInGroup}/${grp.permissions.length})`}
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {grp.permissions.map((perm) => (
                          <label
                            key={perm}
                            title={PERMISSION_DESCRIPTIONS[perm]}
                            className="flex items-start gap-2 text-xs text-[#121619] p-2 rounded-lg bg-white border border-[#E2DFD7] hover:border-[#0E7C5B] cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={curr.includes(perm)}
                              onChange={() =>
                                setRoleMatrix((prev) => {
                                  const list = prev[matrixRole] || [];
                                  const next = list.includes(perm)
                                    ? list.filter((p) => p !== perm)
                                    : [...list, perm];
                                  return { ...prev, [matrixRole]: next };
                                })
                              }
                              className="w-3.5 h-3.5 mt-0.5 accent-[#0E7C5B]"
                            />
                            <span className="leading-snug">{ALL_PERMISSION_LABELS[perm]}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2DFD7]">
                <label className="flex items-center gap-2 text-xs font-medium text-[#121619] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyMatrixToExisting}
                    onChange={(e) => setApplyMatrixToExisting(e.target.checked)}
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                  <span>تطبيق التعديل على جميع الحسابات الحالية لهذا الدور أيضاً</span>
                </label>

                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    setErrorNote('');
                    setStatusNote('');
                    try {
                      await onSaveRoleEntryPermissions({
                        roleEntryPermissions: roleMatrix,
                        requireAdminApprovalForAll:
                          draftConfig.requireAdminApprovalForAll !== false,
                        applyToExisting: applyMatrixToExisting,
                      });
                      setStatusNote(
                        `تم اعتماد صلاحيات بداية الدخول والأقسام لدور (${ROLE_LABELS[matrixRole]}) بنجاح.`
                      );
                    } catch (err) {
                      setErrorNote(
                        err instanceof Error
                          ? err.message
                          : 'تعذر حفظ مصفوفة الصلاحيات.'
                      );
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="px-5 py-2 bg-[#0E7C5B] text-white text-xs font-semibold rounded-lg hover:bg-[#0B6449] cursor-pointer"
                >
                  حفظ مصفوفة الصلاحيات لجميع الأدوار
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {canStaffRbac && (
            <div className="lg:col-span-4">
              <form
                onSubmit={handleCreateStaff}
                className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4"
              >
                <div className="flex items-center gap-2 border-b border-[#E2DFD7] pb-3">
                  <UserPlus className="w-5 h-5 text-[#0E7C5B]" />
                  <h2 className="text-base font-bold text-[#121619]">
                    تعيين موظف بصلاحيات وقالب مهام
                  </h2>
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#121619] mb-1.5">
                    قوالب مهام سريعة (اضغط للتطبيق):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {STAFF_ROLE_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setStaffTitle(tpl.title);
                          setStaffPermissions([...tpl.permissions]);
                        }}
                        title={tpl.descriptionAr}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border cursor-pointer ${
                          staffTitle === tpl.title
                            ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                            : 'bg-[#F7F6F2] text-[#121619] border-[#E2DFD7] hover:border-[#0E7C5B]'
                        }`}
                      >
                        {tpl.title}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="stf-name"
                    className="block text-xs font-semibold text-[#121619] mb-1"
                  >
                    اسم الموظف
                  </label>
                  <input
                    id="stf-name"
                    type="text"
                    required
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="مثال: وليد الحميري"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                  />
                </div>

                <div>
                  <label
                    htmlFor="stf-phone"
                    className="block text-xs font-semibold text-[#121619] mb-1"
                  >
                    رقم الجوال اليمني
                  </label>
                  <input
                    id="stf-phone"
                    type="tel"
                    required
                    value={staffPhone}
                    onChange={(e) => setStaffPhone(e.target.value)}
                    placeholder="77xxxxxxx"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                  />
                </div>

                <div>
                  <label
                    htmlFor="stf-pass"
                    className="block text-xs font-semibold text-[#121619] mb-1"
                  >
                    كلمة مرور أولية (اختياري، 8 أحرف+)
                  </label>
                  <input
                    id="stf-pass"
                    type="password"
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                    placeholder="اتركه فارغاً للتعيين عند أول دخول"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                  />
                </div>

                <div>
                  <label
                    htmlFor="stf-title"
                    className="block text-xs font-semibold text-[#121619] mb-1"
                  >
                    المسمى الوظيفي
                  </label>
                  <input
                    id="stf-title"
                    type="text"
                    required
                    value={staffTitle}
                    onChange={(e) => setStaffTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                  />
                </div>

                <div>
                  <label
                    htmlFor="stf-gov"
                    className="block text-xs font-semibold text-[#121619] mb-1"
                  >
                    نطاق الإشراف الجغرافي
                  </label>
                  <select
                    id="stf-gov"
                    value={staffGov}
                    onChange={(e) => setStaffGov(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                  >
                    {governorates.map((g) => (
                      <option key={g.id} value={g.name}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#E2DFD7]">
                  <div className="flex items-center justify-between text-xs font-bold text-[#121619]">
                    <span>صلاحيات الموظف ({staffPermissions.length})</span>
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-2 pl-1">
                    {PERMISSION_GROUPS.map((grp) => (
                      <div key={grp.id} className="space-y-1">
                        <div className="text-[11px] font-bold text-[#0B6449]">
                          {grp.labelAr}
                        </div>
                        {grp.permissions.map((perm) => (
                          <label
                            key={perm}
                            className="flex items-center gap-2 text-xs text-[#4B5563] cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={staffPermissions.includes(perm)}
                              onChange={() =>
                                setStaffPermissions((prev) =>
                                  prev.includes(perm)
                                    ? prev.filter((p) => p !== perm)
                                    : [...prev, perm]
                                )
                              }
                              className="w-3.5 h-3.5 accent-[#0E7C5B]"
                            />
                            <span>{ALL_PERMISSION_LABELS[perm]}</span>
                          </label>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2.5 bg-[#121619] text-white text-sm font-semibold rounded-lg hover:bg-[#272D33] cursor-pointer"
                >
                  إضافة الموظف بالصلاحيات المحددة
                </button>
              </form>
            </div>
          )}

          <div
            className={`${
              canStaffRbac ? 'lg:col-span-8' : 'lg:col-span-12'
            } bg-white border border-[#E2DFD7] rounded-xl overflow-hidden`}
          >
            <div className="p-5 border-b border-[#E2DFD7] flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#121619]">
                دليل الحسابات وإدارة الصلاحيات ({filteredUsers.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="بحث بالاسم أو الجوال..."
                  className="px-3 py-1.5 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
                <select
                  data-testid="accounts-role-filter"
                  aria-label="تصفية حسب الدور"
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  <option value="all">جميع الأدوار</option>
                  {ROLE_ORDER.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
                <select
                  data-testid="accounts-status-filter"
                  value={userStatusFilter}
                  onChange={(e) =>
                    setUserStatusFilter(
                      e.target.value as 'all' | PlatformUser['accountStatus']
                    )
                  }
                  aria-label="تصفية حسب حالة الحساب"
                  className="px-3 py-1.5 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  <option value="all">جميع الحالات</option>
                  <option value="active">نشط ومعتمد</option>
                  <option value="pending_approval">بانتظار الاعتماد</option>
                  <option value="suspended">موقوف مؤقتاً</option>
                </select>
              </div>
            </div>
            <div className="divide-y divide-[#E2DFD7]">
              {filteredUsers.map((u) => (
                <div
                  key={u.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-[#121619] flex flex-wrap items-center gap-1.5">
                      <span>{u.name}</span>
                      <span className="text-xs font-normal text-[#4B5563]">
                        · {u.staffTitle || ROLE_LABELS[u.role]}
                      </span>
                      {u.isVerified && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#0E7C5B]/10 border border-[#0E7C5B]/25 text-[#0E7C5B] text-[10px] font-bold rounded">
                          <BadgeCheck className="w-3 h-3" />
                          موثق
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#4B5563] mt-0.5 font-mono-num">
                      {u.phone} · {u.governorate} - {u.district} · محفظة{' '}
                      {WALLET_LABELS[u.preferredWallet] || u.preferredWallet} · رصيد:{' '}
                      {formatYER(u.walletBalance)}
                    </div>
                    <div className="text-xs text-[#0E7C5B] mt-0.5 font-mono-num">
                      الصلاحيات المفعلة: {getEffectivePermissions(u).length} صلاحية ·{' '}
                      الحالة:{' '}
                      {u.accountStatus === 'active'
                        ? 'نشط ومعتمد'
                        : u.accountStatus === 'pending_approval'
                          ? 'بانتظار الاعتماد'
                          : 'موقوف'}
                    </div>
                    {(u.email ||
                      u.storeName ||
                      u.vehiclePlateNumber ||
                      u.nationalIdNumber ||
                      u.workshopName ||
                      u.craftSpecialty ||
                      u.medicalEntityPhone ||
                      u.medicalCommercialRegisterNumber) && (
                      <div className="text-[11px] text-[#374151] mt-1 leading-relaxed">
                        {[
                          u.email ? `بريد: ${u.email}` : '',
                          u.storeName ? `متجر: ${u.storeName}` : '',
                          u.storeCategory ? `تصنيف: ${u.storeCategory}` : '',
                          u.commercialRegisterNumber
                            ? `سجل تجاري: ${u.commercialRegisterNumber}`
                            : '',
                          u.vehiclePlateNumber ? `لوحة: ${u.vehiclePlateNumber}` : '',
                          u.nationalIdNumber ? `هوية: ${u.nationalIdNumber}` : '',
                          u.drivingLicenseNumber
                            ? `رخصة: ${u.drivingLicenseNumber}`
                            : '',
                          u.workshopName ? `ورشة: ${u.workshopName}` : '',
                          u.craftSpecialty ? `تخصص: ${u.craftSpecialty}` : '',
                          u.craftExperienceYears !== undefined
                            ? `خبرة: ${u.craftExperienceYears} سنة`
                            : '',
                          u.medicalEntityPhone
                            ? `هاتف المنشأة: ${u.medicalEntityPhone}`
                            : '',
                          u.medicalCommercialRegisterNumber
                            ? `سجل المنشأة: ${u.medicalCommercialRegisterNumber}`
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                    {(u.nationalIdPhoto || u.vehicleDocsPhoto) && (
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        {u.nationalIdPhoto && (
                          <button
                            type="button"
                            onClick={() =>
                              setInspectedDocImage({
                                title: `صورة البطاقة الشخصية - ${u.name}`,
                                src: u.nationalIdPhoto!,
                              })
                            }
                            className="inline-flex items-center gap-1.5 p-1 pr-2 bg-[#F7F6F2] border border-[#D1CEC5] hover:border-[#0E7C5B] rounded-lg text-[11px] font-semibold text-[#121619] cursor-pointer"
                          >
                            <img
                              src={u.nationalIdPhoto}
                              alt={`صورة البطاقة الشخصية - ${u.name}`}
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded object-cover"
                            />
                            <span>عرض البطاقة الشخصية</span>
                          </button>
                        )}
                        {u.vehicleDocsPhoto && (
                          <button
                            type="button"
                            onClick={() =>
                              setInspectedDocImage({
                                title: `صورة أوراق المركبة - ${u.name}`,
                                src: u.vehicleDocsPhoto!,
                              })
                            }
                            className="inline-flex items-center gap-1.5 p-1 pr-2 bg-[#F7F6F2] border border-[#D1CEC5] hover:border-[#0E7C5B] rounded-lg text-[11px] font-semibold text-[#121619] cursor-pointer"
                          >
                            <img
                              src={u.vehicleDocsPhoto}
                              alt={`صورة أوراق المركبة - ${u.name}`}
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded object-cover"
                            />
                            <span>عرض أوراق المركبة</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canEditAnyUser && (
                      <button
                        type="button"
                        onClick={() => openEditUserModal(u)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-[#121619] text-[#121619] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        تعديل البيانات والصلاحيات
                      </button>
                    )}

                    {(canEditAnyUser || canApproveAccounts) && (
                      <button
                        type="button"
                        onClick={() =>
                          void onEditUserFull(u.id, { isVerified: !u.isVerified })
                        }
                        className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                          u.isVerified
                            ? 'bg-[#0E7C5B]/10 border-[#0E7C5B]/30 text-[#0E7C5B]'
                            : 'bg-white border-[#D1CEC5] text-[#121619] hover:border-[#0E7C5B]'
                        }`}
                      >
                        <BadgeCheck className="w-3.5 h-3.5" />
                        {u.isVerified ? 'حساب موثق ✓ (إلغاء)' : 'توثيق الحساب'}
                      </button>
                    )}

                    {canApproveAccounts && u.accountStatus !== 'active' && (
                      <button
                        type="button"
                        onClick={() => onUpdateUserStatus(u.id, 'active')}
                        className="px-3 py-1.5 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] cursor-pointer"
                      >
                        اعتماد وتفعيل
                      </button>
                    )}
                    {canApproveAccounts &&
                      u.accountStatus === 'active' &&
                      u.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => onUpdateUserStatus(u.id, 'suspended')}
                          className="px-3 py-1.5 text-xs font-semibold border border-[#D1CEC5] text-[#4B5563] rounded-lg hover:bg-red-50 hover:text-red-700 cursor-pointer"
                        >
                          إيقاف مؤقت
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        </div>
      )}

      {/* TAB 4A: Categories System (Main & Subcategories Management) */}
      {tab === 'categories' && canCatalog && (
        <div className="space-y-6">
          {/* Categories KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
              <div className="text-xs text-[#4B5563]">الأقسام الرئيسية</div>
              <div className="text-2xl font-bold text-[#121619] font-mono-num mt-1">
                {allMainCategories.length}
              </div>
            </div>
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
              <div className="text-xs text-[#4B5563]">الأقسام الفرعية</div>
              <div className="text-2xl font-bold text-[#0E7C5B] font-mono-num mt-1">
                {allSubCategoriesCount}
              </div>
            </div>
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
              <div className="text-xs text-[#4B5563]">النشطة في الواجهة الرئيسية</div>
              <div className="text-2xl font-bold text-[#121619] font-mono-num mt-1">
                {categories.filter((c) => c.active).length}
              </div>
            </div>
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
              <div className="text-xs text-[#4B5563]">المتاجر والمنتجات</div>
              <div className="text-2xl font-bold text-[#121619] font-mono-num mt-1">
                {stores.length} / {products.length}
              </div>
            </div>
          </div>

          {/* Add Main Category & Add Subcategory Forms */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!onCreateCategory || !newMainCatName.trim()) return;
                setSaving(true);
                setErrorNote('');
                setStatusNote('');
                try {
                  await onCreateCategory({
                    name: newMainCatName.trim(),
                    parentId: null,
                    vendorType: newMainCatVendorType,
                    sortOrder: Math.max(1, Number(newMainCatOrder) || 1),
                    description: newMainCatDesc.trim() || undefined,
                    imageUrl: sanitizeSafeMediaUrl(newMainCatImage, '') || undefined,
                    active: true,
                  });
                  setStatusNote(
                    `تم إنشاء القسم الرئيسي "${newMainCatName.trim()}" وتفعيله في الواجهة الرئيسية.`
                  );
                  setNewMainCatName('');
                  setNewMainCatDesc('');
                  setNewMainCatImage('');
                  setNewMainCatOrder(String(allMainCategories.length + 2));
                } catch (err) {
                  setErrorNote(
                    err instanceof Error
                      ? err.message
                      : 'تعذر إضافة القسم الرئيسي.'
                  );
                } finally {
                  setSaving(false);
                }
              }}
              className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center gap-2 border-b border-[#E2DFD7] pb-3">
                <FolderTree className="w-5 h-5 text-[#0E7C5B]" />
                <h2 className="text-base font-bold text-[#121619]">
                  إضافة قسم رئيسي جديد
                </h2>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="admin-main-cat-name"
                    className="block text-xs font-semibold text-[#121619] mb-1"
                  >
                    اسم القسم الرئيسي
                  </label>
                  <input
                    id="admin-main-cat-name"
                    type="text"
                    required
                    value={newMainCatName}
                    onChange={(e) => setNewMainCatName(e.target.value)}
                    placeholder="مثال: صيدلية وعناية صحية"
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-lg"
                  />
                </div>

                <CollapsibleFormSection
                  title="خيارات وصورة القسم"
                  icon={<ImagePlus className="w-4 h-4" />}
                  summary={
                    newMainCatImage || newMainCatDesc
                      ? [newMainCatDesc && 'يوجد وصف', newMainCatImage && 'تم اختيار صورة'].filter(Boolean).join(' · ')
                      : 'اختياري · نطاق النشاط، الترتيب، الوصف والصورة'
                  }
                  defaultOpen={false}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="admin-main-cat-type"
                        className="block text-xs font-semibold text-[#121619] mb-1"
                      >
                        نطاق النشاط
                      </label>
                      <select
                        id="admin-main-cat-type"
                        value={newMainCatVendorType}
                        onChange={(e) =>
                          setNewMainCatVendorType(
                            e.target.value as 'all' | 'store' | 'craftsman'
                          )
                        }
                        className="w-full px-3 py-2 text-sm border border-[#D1CEC5] rounded-lg bg-white"
                      >
                        <option value="all">الكل (متاجر ومهن)</option>
                        <option value="store">متاجر تجارية فقط</option>
                        <option value="craftsman">أصحاب مهن فقط</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="admin-main-cat-order"
                        className="block text-xs font-semibold text-[#121619] mb-1"
                      >
                        ترتيب العرض
                      </label>
                      <input
                        id="admin-main-cat-order"
                        type="number"
                        min={1}
                        value={newMainCatOrder}
                        onChange={(e) => setNewMainCatOrder(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#D1CEC5] rounded-lg font-mono-num bg-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="admin-main-cat-desc"
                        className="block text-xs font-semibold text-[#121619] mb-1"
                      >
                        وصف مختصر (اختياري)
                      </label>
                      <input
                        id="admin-main-cat-desc"
                        type="text"
                        value={newMainCatDesc}
                        onChange={(e) => setNewMainCatDesc(e.target.value)}
                        placeholder="توضيح موجز لما يندرج تحت هذا القسم..."
                        className="w-full px-3 py-2 text-sm border border-[#D1CEC5] rounded-lg bg-white"
                      />
                    </div>
                    <div className="sm:col-span-2 p-3 rounded-xl bg-[#F7F6F2] border border-[#E2DFD7] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="admin-main-cat-image-url"
                          className="text-xs font-semibold text-[#121619] flex items-center gap-1.5"
                        >
                          <ImagePlus className="w-4 h-4 text-[#0E7C5B]" />
                          <span>صورة القسم الحية (تظهر في الشريط المتحرك أعلى السوق)</span>
                        </label>
                        {newMainCatImage && (
                          <button
                            type="button"
                            onClick={() => setNewMainCatImage('')}
                            className="text-[11px] font-semibold text-red-700 hover:underline cursor-pointer"
                          >
                            مسح الصورة
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="w-16 h-12 rounded-lg overflow-hidden border border-[#D1CEC5] bg-white shrink-0 flex items-center justify-center">
                          {sanitizeSafeMediaUrl(newMainCatImage, '') ? (
                            <img
                              src={sanitizeSafeMediaUrl(newMainCatImage, '')}
                              alt="معاينة صورة القسم"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImagePlus className="w-4 h-4 text-[#6B7280]" />
                          )}
                        </div>
                        <input
                          id="admin-main-cat-image-url"
                          type="text"
                          value={newMainCatImage}
                          onChange={(e) => setNewMainCatImage(e.target.value)}
                          placeholder="رابط صورة https://... أو ابحث أو ارفع صورة"
                          className="flex-1 min-w-[160px] px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => setCatMediaSearchTarget('newMain')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-[#EEF2FF] border border-[#C7D2FE] text-[#3730A3] rounded-lg hover:bg-[#E0E7FF] cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Search className="w-3.5 h-3.5" />
                          <span>بحث صورة</span>
                        </button>
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#D1CEC5] rounded-lg hover:border-[#0E7C5B] cursor-pointer whitespace-nowrap shrink-0">
                          <Upload className="w-3.5 h-3.5 text-[#0E7C5B]" />
                          <span>رفع صورة</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              try {
                                const dataUrl = await compressImageToDataUrl(file, 900, 0.82);
                                setNewMainCatImage(dataUrl);
                              } catch {
                                setErrorNote('تعذر ضغط أو قراءة ملف الصورة المحدد.');
                              }
                            }}
                          />
                        </label>
                      </div>
                      <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
                        <span className="text-[11px] text-[#4B5563] whitespace-nowrap shrink-0">
                          صور جاهزة:
                        </span>
                        {CATEGORY_PRESET_IMAGES.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setNewMainCatImage(preset.url)}
                            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                              newMainCatImage === preset.url
                                ? 'border-[#0E7C5B] bg-[#E6F4EF] text-[#0E7C5B]'
                                : 'border-[#D1CEC5] bg-white text-[#121619] hover:border-[#0E7C5B]'
                            }`}
                          >
                            <img
                              src={preset.url}
                              alt={preset.label}
                              className="w-5 h-5 rounded object-cover"
                            />
                            <span>{preset.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </CollapsibleFormSection>
              </div>

              <button
                type="submit"
                disabled={saving || !onCreateCategory}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0E7C5B] text-white text-xs font-semibold rounded-lg hover:bg-[#0B6449] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة القسم الرئيسي</span>
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (
                  !onCreateCategory ||
                  !newSubCatParentId ||
                  !newSubCatName.trim()
                )
                  return;
                setSaving(true);
                setErrorNote('');
                setStatusNote('');
                try {
                  const parentObj = allMainCategories.find(
                    (c) => c.id === newSubCatParentId
                  );
                  await onCreateCategory({
                    name: newSubCatName.trim(),
                    parentId: newSubCatParentId,
                    vendorType: parentObj?.vendorType || 'all',
                    sortOrder: Math.max(1, Number(newSubCatOrder) || 1),
                    description: newSubCatDesc.trim() || undefined,
                    imageUrl:
                      sanitizeSafeMediaUrl(newSubCatImage, '') || undefined,
                    active: true,
                  });
                  setStatusNote(
                    `تم إضافة القسم الفرعي "${newSubCatName.trim()}" تحت "${parentObj?.name || ''}".`
                  );
                  setNewSubCatName('');
                  setNewSubCatDesc('');
                  setNewSubCatImage('');
                } catch (err) {
                  setErrorNote(
                    err instanceof Error
                      ? err.message
                      : 'تعذر إضافة القسم الفرعي.'
                  );
                } finally {
                  setSaving(false);
                }
              }}
              className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center gap-2 border-b border-[#E2DFD7] pb-3">
                <Plus className="w-5 h-5 text-[#121619]" />
                <h2 className="text-base font-bold text-[#121619]">
                  إضافة قسم فرعي جديد
                </h2>
              </div>

              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="admin-sub-cat-parent"
                      className="block text-xs font-semibold text-[#121619] mb-1"
                    >
                      القسم الرئيسي الأب
                    </label>
                    <select
                      id="admin-sub-cat-parent"
                      value={newSubCatParentId}
                      onChange={(e) => setNewSubCatParentId(e.target.value)}
                      required
                      className="w-full min-h-[42px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-lg"
                    >
                      {allMainCategories.length === 0 ? (
                        <option value="">أضف قسماً رئيسياً أولاً</option>
                      ) : (
                        allMainCategories.map((mc) => (
                          <option key={mc.id} value={mc.id}>
                            {mc.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="admin-sub-cat-name"
                      className="block text-xs font-semibold text-[#121619] mb-1"
                    >
                      اسم القسم الفرعي
                    </label>
                    <input
                      id="admin-sub-cat-name"
                      type="text"
                      required
                      value={newSubCatName}
                      onChange={(e) => setNewSubCatName(e.target.value)}
                      placeholder="مثال: أدوية ومكملات"
                      className="w-full min-h-[42px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-lg"
                    />
                  </div>
                </div>

                <CollapsibleFormSection
                  title="خيارات وصورة القسم الفرعي"
                  icon={<ImagePlus className="w-4 h-4" />}
                  summary={
                    newSubCatImage || newSubCatDesc
                      ? [newSubCatDesc && 'يوجد وصف', newSubCatImage && 'تم اختيار صورة'].filter(Boolean).join(' · ')
                      : 'اختياري · الترتيب، الوصف والصورة'
                  }
                  defaultOpen={false}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="admin-sub-cat-order"
                        className="block text-xs font-semibold text-[#121619] mb-1"
                      >
                        ترتيب العرض
                      </label>
                      <input
                        id="admin-sub-cat-order"
                        type="number"
                        min={1}
                        value={newSubCatOrder}
                        onChange={(e) => setNewSubCatOrder(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#D1CEC5] rounded-lg font-mono-num bg-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="admin-sub-cat-desc"
                        className="block text-xs font-semibold text-[#121619] mb-1"
                      >
                        وصف مختصر (اختياري)
                      </label>
                      <input
                        id="admin-sub-cat-desc"
                        type="text"
                        value={newSubCatDesc}
                        onChange={(e) => setNewSubCatDesc(e.target.value)}
                        placeholder="وصف الأصناف التابعة لهذا الفرع..."
                        className="w-full px-3 py-2 text-sm border border-[#D1CEC5] rounded-lg bg-white"
                      />
                    </div>
                    <div className="sm:col-span-2 p-3 rounded-xl bg-[#F7F6F2] border border-[#E2DFD7] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="admin-sub-cat-image"
                          className="text-xs font-semibold text-[#121619] flex items-center gap-1.5"
                        >
                          <ImagePlus className="w-4 h-4 text-[#0E7C5B]" />
                          صورة القسم الفرعي (اختياري)
                        </label>
                        {newSubCatImage && (
                          <button
                            type="button"
                            onClick={() => setNewSubCatImage('')}
                            className="text-[11px] font-semibold text-red-700 hover:underline cursor-pointer"
                          >
                            مسح الصورة
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="w-16 h-12 rounded-lg overflow-hidden border border-[#D1CEC5] bg-white shrink-0 flex items-center justify-center">
                          {sanitizeSafeMediaUrl(newSubCatImage, '') ? (
                            <img
                              src={sanitizeSafeMediaUrl(newSubCatImage, '')}
                              alt="معاينة صورة القسم الفرعي"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImagePlus className="w-4 h-4 text-[#6B7280]" />
                          )}
                        </div>
                        <input
                          id="admin-sub-cat-image"
                          type="text"
                          value={newSubCatImage}
                          onChange={(e) => setNewSubCatImage(e.target.value)}
                          placeholder="رابط صورة أو ابحث أو ارفع صورة"
                          className="flex-1 min-w-[160px] px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => setCatMediaSearchTarget('newSub')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-[#EEF2FF] border border-[#C7D2FE] text-[#3730A3] rounded-lg hover:bg-[#E0E7FF] cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Search className="w-3.5 h-3.5" />
                          <span>بحث صورة</span>
                        </button>
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#D1CEC5] rounded-lg hover:border-[#0E7C5B] cursor-pointer whitespace-nowrap shrink-0">
                          <Upload className="w-3.5 h-3.5 text-[#0E7C5B]" />
                          رفع صورة
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              try {
                                setNewSubCatImage(await compressImageToDataUrl(file, 900, 0.82));
                              } catch {
                                setErrorNote('تعذر ضغط أو قراءة ملف الصورة المحدد.');
                              }
                            }}
                          />
                        </label>
                      </div>
                      <div className="flex items-center gap-1.5 overflow-x-auto">
                        {CATEGORY_PRESET_IMAGES.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setNewSubCatImage(preset.url)}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] whitespace-nowrap shrink-0 cursor-pointer ${
                              newSubCatImage === preset.url
                                ? 'border-[#0E7C5B] bg-[#E6F4EF] text-[#0E7C5B] font-semibold'
                                : 'border-[#E2DFD7] bg-white text-[#121619]' 
                            }`}
                          >
                            <img src={preset.url} alt={preset.label} className="w-4 h-4 rounded object-cover" />
                            <span>{preset.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </CollapsibleFormSection>
              </div>

              <button
                type="submit"
                disabled={
                  saving || !onCreateCategory || allMainCategories.length === 0
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#121619] text-white text-xs font-semibold rounded-lg hover:bg-[#272D33] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة القسم الفرعي</span>
              </button>
            </form>
          </div>

          {/* Categories Hierarchy Tree */}
          <div className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
            <div className="p-5 border-b border-[#E2DFD7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#121619]">
                  شجرة الأقسام الرئيسية والفرعية ({allMainCategories.length} رئيسي ·{' '}
                  {allSubCategoriesCount} فرعي)
                </h2>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  تنعكس التعديلات والتفعيل والإخفاء مباشرة في الواجهة الرئيسية للمتجر
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  placeholder="بحث في الأقسام..."
                  aria-label="بحث في الأقسام"
                  className="px-3 py-1.5 text-xs border border-[#D1CEC5] rounded-lg bg-[#F7F6F2]"
                />
                <div className="flex items-center gap-1 p-1 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg">
                  {(
                    [
                      { id: 'all', label: 'الكل' },
                      { id: 'active', label: 'نشط' },
                      { id: 'inactive', label: 'مخفي' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setCategoryStatusFilter(st.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 cursor-pointer ${
                        categoryStatusFilter === st.id
                          ? 'bg-white text-[#121619] shadow-xs'
                          : 'text-[#4B5563]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {allMainCategories.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#4B5563]">
                لا توجد أقسام مضافة بعد. ابدأ بإضافة قسم رئيسي من النموذج أعلاه.
              </div>
            ) : (
              <div className="divide-y divide-[#E2DFD7]">
                {allMainCategories
                  .filter((mc) => {
                    const subs = getSubCategories(categories, mc.id, {
                      activeOnly: false,
                    });
                    const q = categorySearch.trim().toLowerCase();
                    const matchesSearch =
                      !q ||
                      mc.name.toLowerCase().includes(q) ||
                      subs.some((sc) => sc.name.toLowerCase().includes(q));
                    if (!matchesSearch) return false;
                    if (categoryStatusFilter === 'active') return mc.active;
                    if (categoryStatusFilter === 'inactive') return !mc.active;
                    return true;
                  })
                  .map((mc) => {
                    const subs = getSubCategories(categories, mc.id, {
                      activeOnly: false,
                    }).filter((sc) => {
                      if (categoryStatusFilter === 'active') return sc.active;
                      if (categoryStatusFilter === 'inactive') return !sc.active;
                      return true;
                    });
                    const mainStoreCount = countMatchingItemsForCategory(
                      stores,
                      categories,
                      mc.id
                    );
                    const mainProductCount = countMatchingItemsForCategory(
                      products,
                      categories,
                      mc.id,
                      (p) => stores.find((s) => s.id === p.storeId)
                    );
                    const isEditingMain = editingCategoryId === mc.id;
                    const isDeletingMain = pendingDeleteCategoryId === mc.id;
                    const resolvedCatImg = resolveCategoryLiveImage(
                      mc,
                      stores,
                      products,
                      categories
                    );

                    return (
                      <div key={mc.id} className="p-4 sm:p-5 space-y-3">
                        {isEditingMain ? (
                          <div className="p-3.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl space-y-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={editCatName}
                                onChange={(e) => setEditCatName(e.target.value)}
                                aria-label="تعديل اسم القسم الرئيسي"
                                className="flex-1 min-w-[170px] px-2.5 py-1.5 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                              />
                              <select
                                value={editCatVendorType}
                                onChange={(e) =>
                                  setEditCatVendorType(
                                    e.target.value as 'all' | 'store' | 'craftsman'
                                  )
                                }
                                aria-label="تعديل نطاق النشاط"
                                className="px-2.5 py-1.5 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                              >
                                <option value="all">الكل</option>
                                <option value="store">متاجر</option>
                                <option value="craftsman">أصحاب مهن</option>
                              </select>
                              <input
                                type="number"
                                min={1}
                                value={editCatOrder}
                                onChange={(e) => setEditCatOrder(e.target.value)}
                                aria-label="تعديل الترتيب"
                                className="w-20 px-2.5 py-1.5 text-xs bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                              />
                              <input
                                type="text"
                                value={editCatDesc}
                                onChange={(e) => setEditCatDesc(e.target.value)}
                                placeholder="الوصف (اختياري)"
                                className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                              />
                            </div>

                            {/* Edit Category Live Image */}
                            <div className="p-2.5 bg-white border border-[#E2DFD7] rounded-lg space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <div className="w-14 h-11 rounded-lg overflow-hidden border border-[#D1CEC5] bg-[#F7F6F2] shrink-0">
                                  <img
                                    src={
                                      sanitizeSafeMediaUrl(editCatImage, '') ||
                                      resolvedCatImg
                                    }
                                    alt={editCatName || mc.name}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <input
                                  type="text"
                                  value={editCatImage}
                                  onChange={(e) => setEditCatImage(e.target.value)}
                                  aria-label="رابط صورة القسم"
                                  placeholder="رابط صورة القسم (أو ارفع صورة من جهازك)"
                                  className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                                />
                                <button
                                  type="button"
                                  onClick={() => setCatMediaSearchTarget('edit')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[#EEF2FF] border border-[#C7D2FE] text-[#3730A3] rounded-lg hover:bg-[#E0E7FF] cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  <Search className="w-3.5 h-3.5" />
                                  <span>بحث صورة</span>
                                </button>
                                <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg hover:border-[#0E7C5B] cursor-pointer whitespace-nowrap shrink-0">
                                  <Upload className="w-3.5 h-3.5 text-[#0E7C5B]" />
                                  <span>رفع صورة</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={async (e) => {
                                      const file = e.target.files?.[0];
                                      e.target.value = '';
                                      if (!file) return;
                                      try {
                                        const dataUrl =
                                          await compressImageToDataUrl(
                                            file,
                                            900,
                                            0.82
                                          );
                                        setEditCatImage(dataUrl);
                                      } catch {
                                        setErrorNote(
                                          'تعذر قراءة ملف الصورة المحدد.'
                                        );
                                      }
                                    }}
                                  />
                                </label>
                                {editCatImage && (
                                  <button
                                    type="button"
                                    onClick={() => setEditCatImage('')}
                                    className="px-2.5 py-1.5 text-xs text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                                  >
                                    إزالة المخصصة
                                  </button>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 overflow-x-auto">
                                {CATEGORY_PRESET_IMAGES.map((preset) => (
                                  <button
                                    key={preset.id}
                                    type="button"
                                    onClick={() => setEditCatImage(preset.url)}
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] whitespace-nowrap shrink-0 cursor-pointer ${
                                      editCatImage === preset.url
                                        ? 'border-[#0E7C5B] bg-[#E6F4EF] text-[#0E7C5B] font-semibold'
                                        : 'border-[#E2DFD7] bg-[#F7F6F2] text-[#121619]'
                                    }`}
                                  >
                                    <img
                                      src={preset.url}
                                      alt={preset.label}
                                      className="w-4 h-4 rounded object-cover"
                                    />
                                    <span>{preset.label}</span>
                                  </button>
                                ))}
                              </div>
                            </div>

                            {categoryActionError && (
                              <div role="alert" className="p-2.5 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-lg">
                                {categoryActionError}
                              </div>
                            )}
                            <div className="flex items-center gap-2 justify-end">
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!onUpdateCategory || !editCatName.trim())
                                    return;
                                  const updated = await updateCategorySafely(
                                    mc.id,
                                    {
                                      name: editCatName.trim(),
                                      vendorType: editCatVendorType,
                                      sortOrder: Math.max(
                                        1,
                                        Number(editCatOrder) || 1
                                      ),
                                      description: editCatDesc.trim(),
                                      imageUrl:
                                        sanitizeSafeMediaUrl(editCatImage, '') ||
                                        '',
                                    },
                                    'تم تحديث القسم الرئيسي وصورته بنجاح.'
                                  );
                                  if (updated) setEditingCategoryId(null);
                                }}
                                className="px-3.5 py-1.5 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg cursor-pointer"
                              >
                                حفظ التعديلات
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCategoryId(null)}
                                className="px-3 py-1.5 text-xs border border-[#D1CEC5] bg-white rounded-lg cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-14 h-12 rounded-xl overflow-hidden border border-[#E2DFD7] bg-[#F7F6F2] shrink-0">
                                <img
                                  src={resolvedCatImg}
                                  alt={mc.name}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono-num text-xs font-bold text-[#4B5563]">
                                    #{mc.sortOrder}
                                  </span>
                                  <span className="text-sm font-bold text-[#121619]">
                                    {mc.name}
                                  </span>
                                  <span className="text-xs text-[#4B5563]">
                                    ·{' '}
                                    {mc.vendorType === 'craftsman'
                                      ? 'أصحاب مهن'
                                      : mc.vendorType === 'store'
                                        ? 'متاجر'
                                        : 'الكل'}
                                  </span>
                                  <span
                                    className={`text-xs font-semibold ${
                                      mc.active
                                        ? 'text-[#0E7C5B]'
                                        : 'text-amber-700'
                                    }`}
                                  >
                                    · {mc.active ? 'نشط بالواجهة' : 'مخفي'}
                                  </span>
                                </div>
                                <div className="text-xs text-[#4B5563] font-mono-num">
                                  الأقسام الفرعية: {subs.length} · المتاجر:{' '}
                                  {mainStoreCount} · الأصناف: {mainProductCount}
                                  {mc.imageUrl ? ' · صورة مخصصة ✓' : ' · صورة افتراضية'}
                                  {mc.description ? ` — ${mc.description}` : ''}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setNewSubCatParentId(mc.id);
                                  document
                                    .getElementById('admin-sub-cat-name')
                                    ?.focus();
                                }}
                                className="px-2.5 py-1.5 text-xs font-semibold bg-[#F7F6F2] border border-[#D1CEC5] text-[#121619] rounded-lg hover:border-[#0E7C5B] whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                + قسم فرعي
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void updateCategorySafely(
                                    mc.id,
                                    { active: !mc.active },
                                    mc.active
                                      ? 'تم إخفاء القسم الرئيسي.'
                                      : 'تم تفعيل القسم الرئيسي.'
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs font-semibold border border-[#D1CEC5] rounded-lg hover:bg-[#F7F6F2] whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {mc.active ? 'إخفاء' : 'تفعيل'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCategoryId(mc.id);
                                  setCategoryActionError('');
                                  setEditCatName(mc.name);
                                  setEditCatParentId('');
                                  setEditCatVendorType(mc.vendorType || 'all');
                                  setEditCatOrder(String(mc.sortOrder));
                                  setEditCatDesc(mc.description || '');
                                  setEditCatImage(mc.imageUrl || '');
                                }}
                                className="p-1.5 border border-[#D1CEC5] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                                aria-label={`تعديل ${mc.name}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {isDeletingMain ? (
                                <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 px-2 py-1 rounded-lg">
                                  <span className="text-[11px] text-red-800 font-semibold">
                                    حذف القسم وفروعه؟
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void deleteCategorySafely(
                                        mc.id,
                                        `تم حذف القسم "${mc.name}" وفروعه.`
                                      )
                                    }
                                    className="px-2 py-0.5 text-[11px] font-bold bg-red-700 text-white rounded cursor-pointer"
                                  >
                                    تأكيد
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingDeleteCategoryId(null)
                                    }
                                    className="px-2 py-0.5 text-[11px] text-[#4B5563] cursor-pointer"
                                  >
                                    إلغاء
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingDeleteCategoryId(mc.id)
                                  }
                                  className="p-1.5 border border-red-200 text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
                                  aria-label={`حذف ${mc.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Indented Subcategories */}
                        {subs.length > 0 && (
                          <div className="mr-4 pr-4 border-r-2 border-[#E2DFD7] space-y-2">
                            {subs.map((sub) => {
                              const isEditingSub = editingCategoryId === sub.id;
                              const isDeletingSub =
                                pendingDeleteCategoryId === sub.id;
                              const subProdCount = countMatchingItemsForCategory(
                                products,
                                categories,
                                sub.id,
                                (p) => stores.find((s) => s.id === p.storeId)
                              );
                              return (
                                <div
                                  key={sub.id}
                                  className="p-2.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg"
                                >
                                  {isEditingSub ? (
                                    <div className="space-y-2">
                                      {categoryActionError && (
                                        <div role="alert" className="p-2.5 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-lg">
                                          {categoryActionError}
                                        </div>
                                      )}
                                      <div className="flex flex-wrap items-center gap-2">
                                      <input
                                        type="text"
                                        value={editCatName}
                                        onChange={(e) =>
                                          setEditCatName(e.target.value)
                                        }
                                        aria-label="تعديل اسم القسم الفرعي"
                                        className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs bg-white border border-[#D1CEC5] rounded"
                                      />
                                      <select
                                        value={editCatParentId}
                                        onChange={(e) =>
                                          setEditCatParentId(e.target.value)
                                        }
                                        aria-label="نقل إلى قسم رئيسي آخر"
                                        className="px-2.5 py-1.5 text-xs bg-white border border-[#D1CEC5] rounded"
                                      >
                                        {allMainCategories.map((pCat) => (
                                          <option key={pCat.id} value={pCat.id}>
                                            {pCat.name}
                                          </option>
                                        ))}
                                      </select>
                                      <input
                                        type="number"
                                        min={1}
                                        value={editCatOrder}
                                        onChange={(e) =>
                                          setEditCatOrder(e.target.value)
                                        }
                                        aria-label="ترتيب القسم الفرعي"
                                        className="w-20 px-2.5 py-1.5 text-xs bg-white border border-[#D1CEC5] rounded font-mono-num"
                                      />
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          if (
                                            !onUpdateCategory ||
                                            !editCatName.trim()
                                          )
                                            return;
                                          const updated = await updateCategorySafely(
                                            sub.id,
                                            {
                                              name: editCatName.trim(),
                                              parentId:
                                                editCatParentId || sub.parentId,
                                              sortOrder: Math.max(
                                                1,
                                                Number(editCatOrder) || 1
                                              ),
                                              description: editCatDesc.trim() || '',
                                              imageUrl:
                                                sanitizeSafeMediaUrl(editCatImage, '') || '',
                                            },
                                            'تم تعديل القسم الفرعي بنجاح.'
                                          );
                                          if (updated) setEditingCategoryId(null);
                                        }}
                                        className="px-3 py-1.5 text-xs font-semibold bg-[#0E7C5B] text-white rounded cursor-pointer"
                                      >
                                        حفظ
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingCategoryId(null)
                                        }
                                        className="px-2.5 py-1.5 text-xs border border-[#D1CEC5] bg-white rounded cursor-pointer"
                                      >
                                        إلغاء
                                      </button>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-2">
                                        {sanitizeSafeMediaUrl(editCatImage, '') && (
                                          <img
                                            src={sanitizeSafeMediaUrl(editCatImage, '')}
                                            alt={editCatName || sub.name}
                                            className="w-9 h-9 rounded-lg border border-[#D1CEC5] object-cover shrink-0 bg-white"
                                          />
                                        )}
                                        <input
                                          type="text"
                                          value={editCatImage}
                                          onChange={(e) => setEditCatImage(e.target.value)}
                                          aria-label="رابط صورة القسم الفرعي"
                                          placeholder="رابط صورة القسم الفرعي https://..."
                                          className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs bg-white border border-[#D1CEC5] rounded"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => setCatMediaSearchTarget('edit')}
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold bg-[#EEF2FF] border border-[#C7D2FE] text-[#3730A3] rounded hover:bg-[#E0E7FF] cursor-pointer whitespace-nowrap shrink-0"
                                        >
                                          <Search className="w-3.5 h-3.5" />
                                          <span>بحث صورة</span>
                                        </button>
                                        <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-[#D1CEC5] rounded hover:border-[#0E7C5B] cursor-pointer whitespace-nowrap shrink-0">
                                          <Upload className="w-3.5 h-3.5 text-[#0E7C5B]" />
                                          <span>رفع صورة</span>
                                          <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={async (e) => {
                                              const file = e.target.files?.[0];
                                              e.target.value = '';
                                              if (!file) return;
                                              try {
                                                setEditCatImage(
                                                  await compressImageToDataUrl(file, 900, 0.82)
                                                );
                                              } catch {
                                                setErrorNote('تعذر قراءة ملف الصورة المحدد.');
                                              }
                                            }}
                                          />
                                        </label>
                                        {editCatImage && (
                                          <button
                                            type="button"
                                            onClick={() => setEditCatImage('')}
                                            className="px-2 py-1.5 text-xs text-red-700 border border-red-200 bg-white rounded hover:bg-red-50 cursor-pointer"
                                          >
                                            مسح
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-2 text-xs">
                                        {sanitizeSafeMediaUrl(sub.imageUrl, '') && (
                                          <img
                                            src={sanitizeSafeMediaUrl(sub.imageUrl, '')}
                                            alt={sub.name}
                                            className="w-8 h-8 rounded-lg border border-[#D1CEC5] object-cover"
                                          />
                                        )}
                                        <span className="text-[#4B5563] font-mono-num">
                                          ↳ #{sub.sortOrder}
                                        </span>
                                        <span className="font-bold text-[#121619]">
                                          {sub.name}
                                        </span>
                                        <span
                                          className={`font-semibold ${
                                            sub.active
                                              ? 'text-[#0E7C5B]'
                                              : 'text-amber-700'
                                          }`}
                                        >
                                          · {sub.active ? 'نشط' : 'مخفي'}
                                        </span>
                                        <span className="text-[#4B5563] font-mono-num">
                                          · {subProdCount} صنف
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void updateCategorySafely(
                                              sub.id,
                                              { active: !sub.active },
                                              sub.active
                                                ? 'تم إخفاء القسم الفرعي.'
                                                : 'تم تفعيل القسم الفرعي.'
                                            )
                                          }
                                          className="px-2.5 py-1 text-xs bg-white border border-[#D1CEC5] rounded hover:bg-[#ECEAE3] cursor-pointer"
                                        >
                                          {sub.active ? 'إخفاء' : 'تفعيل'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingCategoryId(sub.id);
                                            setCategoryActionError('');
                                            setEditCatName(sub.name);
                                            setEditCatParentId(
                                              sub.parentId || mc.id
                                            );
                                            setEditCatVendorType(
                                              sub.vendorType || 'all'
                                            );
                                            setEditCatOrder(
                                              String(sub.sortOrder)
                                            );
                                            setEditCatDesc(
                                              sub.description || ''
                                            );
                                            setEditCatImage(sub.imageUrl || '');
                                          }}
                                          className="p-1.5 bg-white border border-[#D1CEC5] rounded hover:bg-[#ECEAE3] cursor-pointer"
                                          aria-label={`تعديل ${sub.name}`}
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        {isDeletingSub ? (
                                          <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void deleteCategorySafely(
                                                  sub.id,
                                                  `تم حذف القسم الفرعي "${sub.name}".`
                                                )
                                              }
                                              className="px-2 py-0.5 text-[11px] font-bold bg-red-700 text-white rounded cursor-pointer"
                                            >
                                              تأكيد الحذف
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setPendingDeleteCategoryId(null)
                                              }
                                              className="px-1.5 py-0.5 text-[11px] text-[#4B5563] cursor-pointer"
                                            >
                                              إلغاء
                                            </button>
                                          </div>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setPendingDeleteCategoryId(sub.id)
                                            }
                                            className="p-1.5 bg-white border border-red-200 text-red-700 rounded hover:bg-red-50 cursor-pointer"
                                            aria-label={`حذف ${sub.name}`}
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          <WebMediaSearchModal
            isOpen={catMediaSearchTarget !== null}
            initialMode="image"
            initialQuery={
              catMediaSearchTarget === 'newMain'
                ? newMainCatName
                : catMediaSearchTarget === 'newSub'
                  ? newSubCatName
                  : editCatName
            }
            onClose={() => setCatMediaSearchTarget(null)}
            onSelectImage={(url) => {
              if (catMediaSearchTarget === 'newMain') setNewMainCatImage(url);
              else if (catMediaSearchTarget === 'newSub') setNewSubCatImage(url);
              else if (catMediaSearchTarget === 'edit') setEditCatImage(url);
            }}
          />
        </div>
      )}

      {/* TAB 4: Catalog (Stores, Products & Orders Moderation) */}
      {tab === 'catalog' && canCatalog && (
        <div className="space-y-6">
          {/* Stores */}
          <div className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
            <div className="p-5 border-b border-[#E2DFD7] flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#121619]">
                إدارة وتوثيق المتاجر وأصحاب المهن ({stores.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  data-testid="catalog-store-search"
                  value={catalogStoreSearch}
                  onChange={(e) => setCatalogStoreSearch(e.target.value)}
                  placeholder="بحث باسم المتجر أو المحافظة..."
                  className="px-3 py-1.5 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
                <select
                  value={catalogStoreFilter}
                  onChange={(e) =>
                    setCatalogStoreFilter(
                      e.target.value as 'all' | 'verified' | 'unverified' | 'closed'
                    )
                  }
                  aria-label="تصفية المتاجر"
                  className="px-3 py-1.5 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  <option value="all">كل المتاجر</option>
                  <option value="verified">موثق فقط</option>
                  <option value="unverified">غير موثق</option>
                  <option value="closed">مغلق مؤقتاً</option>
                </select>
              </div>
            </div>
            <div className="divide-y divide-[#E2DFD7]">
              {stores
                .filter((s) => {
                  const q = catalogStoreSearch.trim().toLowerCase();
                  const matchesQ =
                    !q ||
                    s.name.toLowerCase().includes(q) ||
                    s.governorate.toLowerCase().includes(q) ||
                    s.district.toLowerCase().includes(q);
                  const matchesFilter =
                    catalogStoreFilter === 'all' ||
                    (catalogStoreFilter === 'verified' && s.verified) ||
                    (catalogStoreFilter === 'unverified' && !s.verified) ||
                    (catalogStoreFilter === 'closed' && !s.isOpen);
                  return matchesQ && matchesFilter;
                })
                .map((s) => {
                const storeCats = resolveItemCategoryLabels(s, categories);
                const isEditingStoreCat = editingStoreCatId === s.id;
                const storeSubsForEdit = getSubCategories(
                  categories,
                  editStoreMainCatId,
                  { activeOnly: false }
                );
                return (
                  <div key={s.id} className="p-4 space-y-3">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-[#121619]">
                          {s.name} ·{' '}
                          <span className="text-xs font-normal text-[#0E7C5B]">
                            {storeCats.mainName}
                            {storeCats.subName ? ` · ${storeCats.subName}` : ''}
                          </span>
                        </div>
                        <div className="text-xs text-[#4B5563] mt-0.5 font-mono-num">
                          {s.governorate} - {s.district} · زمن التجهيز:{' '}
                          {s.deliveryMinutes} د · التقييم: {s.rating} ★
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (editingStoreDetailId === s.id) {
                              setEditingStoreDetailId(null);
                            } else {
                              setEditingStoreDetailId(s.id);
                              setEditStoreName(s.name);
                              setEditStoreDesc(s.description);
                              setEditStoreImage(s.image);
                              setEditStoreDeliveryMins(String(s.deliveryMinutes || 35));
                              setEditStoreDisplayLayout(s.displayLayout || 'grid_cards');
                              setEditStoreCommOverride(
                                s.commissionOverridePercent !== undefined
                                  ? String(s.commissionOverridePercent)
                                  : ''
                              );
                            }
                          }}
                          className="px-3 py-1.5 text-xs font-semibold border border-[#D1CEC5] text-[#121619] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                        >
                          {editingStoreDetailId === s.id
                            ? 'إغلاق تعديل المتجر'
                            : 'تعديل الاسم والصورة'}
                        </button>
                        {allMainCategories.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditingStoreCat) {
                                setEditingStoreCatId(null);
                              } else {
                                setEditingStoreCatId(s.id);
                                setEditStoreMainCatId(s.categoryId || '');
                                setEditStoreSubCatId(s.subCategoryId || '');
                              }
                            }}
                            className="px-3 py-1.5 text-xs font-semibold border border-[#D1CEC5] text-[#121619] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                          >
                            {isEditingStoreCat ? 'إغلاق التصنيف' : 'تعيين القسم'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateStore(s.id, { verified: !s.verified })
                          }
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                            s.verified
                              ? 'bg-[#0E7C5B]/10 text-[#0E7C5B]'
                              : 'bg-[#B4741E]/10 text-[#B4741E]'
                          }`}
                        >
                          {s.verified ? 'متجر موثق ✓ (إلغاء التوثيق)' : 'توثيق المتجر'}
                        </button>

                        <button
                          type="button"
                          onClick={() => onUpdateStore(s.id, { isOpen: !s.isOpen })}
                          className={`px-3 py-1.5 text-xs font-semibold border rounded-lg cursor-pointer ${
                            s.isOpen
                              ? 'border-[#D1CEC5] text-[#121619] hover:bg-[#F7F6F2]'
                              : 'border-red-300 text-red-700 bg-red-50'
                          }`}
                        >
                          {s.isOpen ? 'مفتوح (إغلاق مؤقت)' : 'مغلق (إعادة فتح)'}
                        </button>
                      </div>
                    </div>

                    {editingStoreDetailId === s.id && (
                      <div className="pt-4 mt-3 border-t border-[#E2DFD7] space-y-3.5 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                          <input
                            type="text"
                            aria-label={`اسم المتجر ${s.name}`}
                            value={editStoreName}
                            onChange={(e) => setEditStoreName(e.target.value)}
                            placeholder="اسم المتجر"
                            className="min-h-[42px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl"
                          />
                          <input
                            type="number"
                            min={10}
                            aria-label={`زمن تجهيز ${s.name}`}
                            value={editStoreDeliveryMins}
                            onChange={(e) => setEditStoreDeliveryMins(e.target.value)}
                            placeholder="زمن التجهيز (دقائق)"
                            className="min-h-[42px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                          />
                          {canCommissions && (
                            <input
                              type="number"
                              min={0}
                              max={50}
                              step={0.5}
                              aria-label={`عمولة مخصصة لـ ${s.name}`}
                              value={editStoreCommOverride}
                              onChange={(e) => setEditStoreCommOverride(e.target.value)}
                              placeholder="عمولة مخصصة % (اختياري)"
                              className="min-h-[42px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                            />
                          )}
                        </div>
                        <textarea
                          rows={2}
                          aria-label={`وصف متجر ${s.name}`}
                          value={editStoreDesc}
                          onChange={(e) => setEditStoreDesc(e.target.value)}
                          placeholder="وصف المتجر المعروض للعملاء..."
                          className="w-full px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl"
                        />
                        <div className="space-y-1.5">
                          <label className="block text-xs font-semibold text-[#4B5563]">نمط عرض المنتجات لشبكة هذا المتجر (إعداد خاص بالمتجر)</label>
                          <select
                            value={editStoreDisplayLayout}
                            onChange={(e) => setEditStoreDisplayLayout(e.target.value as StoreDisplayLayoutId)}
                            className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl text-xs"
                          >
                            <option value="grid_cards">شبكة البطاقات الكلاسيكية (3 أعمدة متوازنة)</option>
                            <option value="editorial_showcase">العرض الفاخر (مع إبراز الأصناف)</option>
                            <option value="compact_menu">القائمة السريعة المدمجة (صفوف مكثفة للطلب السريع)</option>
                            <option value="visual_catalog">المعرض البصري للصور والمنتجات</option>
                            <option value="table_wholesale">جدول الأصناف والأسعار (جملة وعملي)</option>
                          </select>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            aria-label={`رابط صورة متجر ${s.name}`}
                            value={editStoreImage}
                            onChange={(e) => setEditStoreImage(e.target.value)}
                            placeholder="رابط صورة المتجر أو رفع..."
                            className="flex-1 min-w-[200px] px-2.5 py-2 bg-white border border-[#D1CEC5] rounded-lg"
                          />
                          <label className="px-3 py-2 bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-lg font-semibold cursor-pointer">
                            رفع صورة المتجر
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                try {
                                  setEditStoreImage(await compressImageToDataUrl(file));
                                } catch (err) {
                                  setErrorNote(
                                    err instanceof Error
                                      ? err.message
                                      : 'تعذر قراءة صورة المتجر.'
                                  );
                                }
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await onUpdateStore(s.id, {
                                  name: editStoreName.trim() || s.name,
                                  description: editStoreDesc.trim(),
                                  image: editStoreImage.trim() || s.image,
                                  deliveryMinutes:
                                    Number(editStoreDeliveryMins) || s.deliveryMinutes,
                                  displayLayout: editStoreDisplayLayout,
                                  commissionOverridePercent:
                                    canCommissions && editStoreCommOverride.trim() !== ''
                                      ? Number(editStoreCommOverride)
                                      : undefined,
                                });
                                setEditingStoreDetailId(null);
                                setStatusNote(`تم حفظ بيانات وصورة متجر ${editStoreName || s.name}.`);
                              } catch (err) {
                                setErrorNote(
                                  err instanceof Error ? err.message : 'تعذر تحديث بيانات المتجر.'
                                );
                              }
                            }}
                            className="px-4 py-2 font-bold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] cursor-pointer"
                          >
                            حفظ بيانات المتجر
                          </button>
                          {onPreviewStorefront && (
                            <button
                              type="button"
                              onClick={onPreviewStorefront}
                              className="px-3.5 py-2 font-bold border border-[#0E7C5B] text-[#0E7C5B] bg-white rounded-lg hover:bg-[#ECFDF5] cursor-pointer"
                            >
                              معاينة في الواجهة
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {isEditingStoreCat && (
                      <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg flex flex-wrap items-center gap-2">
                        <select
                          value={editStoreMainCatId}
                          onChange={(e) => {
                            setEditStoreMainCatId(e.target.value);
                            setEditStoreSubCatId('');
                          }}
                          aria-label={`القسم الرئيسي لـ ${s.name}`}
                          className="px-2.5 py-1.5 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                        >
                          <option value="">اختر القسم الرئيسي</option>
                          {allMainCategories.map((mc) => (
                            <option key={mc.id} value={mc.id}>
                              {mc.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={editStoreSubCatId}
                          onChange={(e) => setEditStoreSubCatId(e.target.value)}
                          disabled={storeSubsForEdit.length === 0}
                          aria-label={`القسم الفرعي لـ ${s.name}`}
                          className="px-2.5 py-1.5 text-xs bg-white border border-[#D1CEC5] rounded-lg disabled:opacity-50"
                        >
                          <option value="">بدون قسم فرعي محدد</option>
                          {storeSubsForEdit.map((sub) => (
                            <option key={sub.id} value={sub.id}>
                              {sub.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={async () => {
                            await onUpdateStore(s.id, {
                              categoryId: editStoreMainCatId || undefined,
                              subCategoryId: editStoreSubCatId || undefined,
                            });
                            setEditingStoreCatId(null);
                            setStatusNote(`تم تحديث قسم متجر ${s.name}.`);
                          }}
                          className="px-3 py-1.5 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg cursor-pointer"
                        >
                          حفظ القسم
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Products */}
          <div className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
            <div className="p-5 border-b border-[#E2DFD7] flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#121619]">
                مراقبة وتعديل أسعار وتوفر المنتجات والخدمات ({products.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  data-testid="catalog-product-search"
                  value={catalogProductSearch}
                  onChange={(e) => setCatalogProductSearch(e.target.value)}
                  placeholder="بحث باسم المنتج أو المتجر..."
                  className="px-3 py-1.5 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
                <select
                  value={catalogProductStockFilter}
                  onChange={(e) =>
                    setCatalogProductStockFilter(
                      e.target.value as 'all' | 'in_stock' | 'out_of_stock'
                    )
                  }
                  aria-label="تصفية توفر المنتجات"
                  className="px-3 py-1.5 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  <option value="all">جميع المنتجات</option>
                  <option value="in_stock">المتوفر فقط</option>
                  <option value="out_of_stock">نفذت الكمية</option>
                </select>
              </div>
            </div>
            <div className="divide-y divide-[#E2DFD7] max-h-[420px] overflow-y-auto">
              {products
                .filter((p) => {
                  const stMatch = stores.find((s) => s.id === p.storeId);
                  const q = catalogProductSearch.trim().toLowerCase();
                  const matchesQ =
                    !q ||
                    p.title.toLowerCase().includes(q) ||
                    (stMatch?.name || '').toLowerCase().includes(q);
                  const matchesStock =
                    catalogProductStockFilter === 'all' ||
                    (catalogProductStockFilter === 'in_stock' && p.inStock) ||
                    (catalogProductStockFilter === 'out_of_stock' && !p.inStock);
                  return matchesQ && matchesStock;
                })
                .map((p) => {
                const st = stores.find((s) => s.id === p.storeId);
                const isEditing = editingProductId === p.id;
                const prodCats = resolveItemCategoryLabels(p, categories);
                const prodSubsForEdit = getSubCategories(
                  categories,
                  editProdMainCatId,
                  { activeOnly: false }
                );
                return (
                  <div
                    key={p.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    {isEditing ? (
                      <div className="w-full space-y-2 text-xs bg-[#F7F6F2] p-3 rounded-xl border border-[#D1CEC5]">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={editProdTitle}
                            onChange={(e) => setEditProdTitle(e.target.value)}
                            placeholder="اسم الصنف"
                            className="px-2.5 py-1.5 border border-[#D1CEC5] rounded-lg bg-white flex-1 min-w-[160px]"
                          />
                          <input
                            type="number"
                            value={editProdPrice}
                            onChange={(e) => setEditProdPrice(e.target.value)}
                            placeholder="السعر"
                            className="px-2.5 py-1.5 border border-[#D1CEC5] rounded-lg bg-white w-28 font-mono-num"
                          />
                          <input
                            type="text"
                            value={editProdUnitLabel}
                            onChange={(e) => setEditProdUnitLabel(e.target.value)}
                            placeholder="الوحدة"
                            className="px-2.5 py-1.5 border border-[#D1CEC5] rounded-lg bg-white w-24"
                          />
                          {allMainCategories.length > 0 && (
                            <>
                              <select
                                value={editProdMainCatId}
                                onChange={(e) => {
                                  setEditProdMainCatId(e.target.value);
                                  setEditProdSubCatId('');
                                }}
                                aria-label="القسم الرئيسي للمنتج"
                                className="px-2.5 py-1.5 border border-[#D1CEC5] rounded-lg bg-white"
                              >
                                <option value="">القسم الرئيسي</option>
                                {allMainCategories.map((mc) => (
                                  <option key={mc.id} value={mc.id}>
                                    {mc.name}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={editProdSubCatId}
                                onChange={(e) =>
                                  setEditProdSubCatId(e.target.value)
                                }
                                disabled={prodSubsForEdit.length === 0}
                                aria-label="القسم الفرعي للمنتج"
                                className="px-2.5 py-1.5 border border-[#D1CEC5] rounded-lg bg-white disabled:opacity-50"
                              >
                                <option value="">القسم الفرعي</option>
                                {prodSubsForEdit.map((sub) => (
                                  <option key={sub.id} value={sub.id}>
                                    {sub.name}
                                  </option>
                                ))}
                              </select>
                            </>
                          )}
                        </div>
                        <textarea
                          rows={2}
                          value={editProdDesc}
                          onChange={(e) => setEditProdDesc(e.target.value)}
                          placeholder="وصف المنتج..."
                          className="w-full px-2.5 py-1.5 border border-[#D1CEC5] rounded-lg bg-white"
                        />
                        <div className="sm:col-span-2 pt-1">
                          <AssortmentMediaControls
                            key={`admin-edit-media-${p.id}`}
                            subjectType="product"
                            itemTitle={editProdTitle}
                            itemDescription={editProdDesc}
                            itemCategory={categories.find((c) => c.id === editProdMainCatId)?.name}
                            itemPrice={Number(editProdPrice) || undefined}
                            imageValue={editProdImage}
                            onImageChange={setEditProdImage}
                            videoValue={editProdVideoUrl}
                            onVideoChange={setEditProdVideoUrl}
                            defaultVideoExpanded
                            compact
                            onErrorToast={(msg) => setErrorNote(msg)}
                          />
                          <div className="pt-2.5">
                            <ProductVariantsEditor
                              key={`admin-edit-variants-${p.id}`}
                              variants={editProdVariants}
                              onChange={setEditProdVariants}
                              fallbackPrice={Number(editProdPrice) || p.price}
                              defaultOpen={editProdVariants.length > 0}
                              onErrorToast={(msg) => setErrorNote(msg)}
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await onUpdateProduct(p.id, {
                                  title: editProdTitle.trim(),
                                  price: Number(editProdPrice) || p.price,
                                  unitLabel: editProdUnitLabel.trim() || p.unitLabel,
                                  description: editProdDesc.trim(),
                                  image: editProdImage.trim(),
                                  videoUrl: editProdVideoUrl.trim(),
                                  variants: normalizeProductVariants(
                                    editProdVariants,
                                    Number(editProdPrice) || p.price
                                  ),
                                  categoryId: editProdMainCatId || undefined,
                                  subCategoryId: editProdSubCatId || undefined,
                                });
                                setEditingProductId(null);
                                setStatusNote('تم حفظ تعديلات المنتج وصوره وفيديوه بنجاح.');
                              } catch (err) {
                                setErrorNote(err instanceof Error ? err.message : 'تعذر تعديل المنتج.');
                              }
                            }}
                            className="px-3.5 py-1.5 font-semibold bg-[#0E7C5B] text-white rounded-lg cursor-pointer"
                          >
                            حفظ
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingProductId(null)}
                            className="px-3 py-1.5 bg-white border border-[#D1CEC5] rounded-lg cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-3 min-w-0">
                          {p.image && (
                            <img
                              src={p.image}
                              alt={p.title}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-lg object-cover border border-[#E2DFD7] shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#121619] flex flex-wrap items-center gap-1.5">
                              <span>{p.title}</span>
                              {p.videoUrl && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-[#0E7C5B] text-[10px] font-bold">
                                  <Video className="w-3 h-3" />
                                  فيديو
                                </span>
                              )}
                              <span className="text-xs font-normal text-[#4B5563]">
                                · {st?.name || p.storeId}
                              </span>
                            </div>
                            <div className="text-xs text-[#0E7C5B] font-mono-num mt-0.5">
                              {formatYER(p.price)} / {p.unitLabel} ·{' '}
                              {p.inStock ? 'متاح' : 'نفذت الكمية'} ·{' '}
                              <span className="font-sans text-[#4B5563]">
                                {prodCats.mainName}
                                {prodCats.subName ? ` / ${prodCats.subName}` : ''}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateProduct(p.id, { inStock: !p.inStock })
                            }
                            className="px-2.5 py-1 text-xs border border-[#D1CEC5] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                          >
                            {p.inStock ? 'تعطيل التوفر' : 'تفعيل التوفر'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProductId(p.id);
                              setEditProdTitle(p.title);
                              setEditProdPrice(String(p.price));
                              setEditProdUnitLabel(p.unitLabel || 'قطعة');
                              setEditProdDesc(p.description || '');
                              setEditProdImage(p.image || '');
                              setEditProdVideoUrl(p.videoUrl || '');
                              setEditProdVariants(p.variants ? [...p.variants] : []);
                              setEditProdMainCatId(p.categoryId || '');
                              setEditProdSubCatId(p.subCategoryId || '');
                            }}
                            className="p-1.5 border border-[#D1CEC5] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                            aria-label={`تعديل ${p.title}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProduct(p.id)}
                            className="p-1.5 border border-red-200 text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
                            aria-label={`حذف ${p.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Orders Moderation */}
          <div className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
            <div className="p-5 border-b border-[#E2DFD7] flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#121619]">
                التحكم الإداري بحالات الطلبات ({orders.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  data-testid="catalog-order-search"
                  value={catalogOrderSearch}
                  onChange={(e) => setCatalogOrderSearch(e.target.value)}
                  placeholder="بحث برقم التتبع، العميل، المتجر..."
                  className="px-3 py-1.5 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
                <select
                  value={catalogOrderStatusFilter}
                  onChange={(e) => setCatalogOrderStatusFilter(e.target.value)}
                  aria-label="تصفية الطلبات حسب الحالة"
                  className="px-3 py-1.5 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  <option value="all">جميع الحالات</option>
                  {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {ORDER_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="divide-y divide-[#E2DFD7]">
              {orders
                .filter((o) => {
                  const q = catalogOrderSearch.trim().toLowerCase();
                  const matchesQ =
                    !q ||
                    o.trackingCode.toLowerCase().includes(q) ||
                    o.customerName.toLowerCase().includes(q) ||
                    o.storeName.toLowerCase().includes(q);
                  const matchesStatus =
                    catalogOrderStatusFilter === 'all' ||
                    o.status === catalogOrderStatusFilter;
                  return matchesQ && matchesStatus;
                })
                .map((o) => (
                <div
                  key={o.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-[#121619] font-mono-num">
                      {o.trackingCode} · {o.customerName} ← {o.storeName}
                    </div>
                    <div className="text-xs text-[#4B5563] mt-0.5 font-mono-num">
                      الحالة: {getOrderStatusLabel(o)}
                      {isStorePickupOrder(o) ? ' (استلام من المتجر)' : ''} · الإجمالي:{' '}
                      {formatYER(o.financials.totalCustomerPayable)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExportSpec(buildPlatformOrderPdfSpec(o, 'admin'))
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-[#0E7C5B]/40 text-[#0E7C5B] rounded-lg hover:bg-[#0E7C5B]/10 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>فاتورة PDF / واتساب</span>
                    </button>
                    {o.status !== 'delivered' && o.status !== 'cancelled' && (
                      <>
                        {o.status === 'pending_review' && (
                          <button
                            type="button"
                            onClick={() =>
                              onAdminUpdateOrderStatus(
                                o.id,
                                isStorePickupOrder(o) ? 'merchant_confirmed' : 'awaiting_driver'
                              )
                            }
                            className="px-3 py-1.5 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg cursor-pointer"
                          >
                            {isStorePickupOrder(o) ? 'اعتماد للتجهيز بالمتجر' : 'طرح للسائقين'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onAdminUpdateOrderStatus(o.id, 'delivered')
                          }
                          className="px-3 py-1.5 text-xs font-semibold bg-[#121619] text-white rounded-lg cursor-pointer"
                        >
                          إتمام التسليم إدارياً
                        </button>
                        {confirmCancelOrderId === o.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmCancelOrderId(null);
                                onAdminUpdateOrderStatus(o.id, 'cancelled');
                              }}
                              className="px-3 py-1.5 text-xs font-bold bg-red-600 text-white rounded-lg hover:bg-red-700 cursor-pointer"
                            >
                              تأكيد الإلغاء
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelOrderId(null)}
                              className="px-2.5 py-1.5 text-xs font-semibold border border-[#D1CEC5] bg-white text-[#121619] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                            >
                              تراجع
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelOrderId(o.id)}
                            className="px-3 py-1.5 text-xs font-semibold border border-red-200 text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
                          >
                            إلغاء الطلب
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Haraj Moderation & Direct Transport Overview */}
          <div className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
            <div className="p-5 border-b border-[#E2DFD7] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#121619]">
                  رقابة سوق الحراج وطلبات النقل المباشر
                </h2>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  بلاغات العملاء المفتوحة ({harajReports.filter((r) => r.status === 'open').length}) · إعلانات الحراج ({harajListings.length}) · رحلات النقل المباشر ({directTransportRequests.length})
                </p>
              </div>
            </div>

            <div className="p-5 space-y-6">
              {/* Reports Queue */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#121619]">
                  بلاغات سوق الحراج ({harajReports.length})
                </h3>
                {harajReports.length === 0 ? (
                  <div className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg text-xs text-[#4B5563]">
                    لا توجد بلاغات مسجلة على إعلانات الحراج حالياً.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2DFD7] border border-[#E2DFD7] rounded-xl">
                    {harajReports.map((rep) => {
                      const targetListing = harajListings.find(
                        (l) => l.id === rep.listingId
                      );
                      return (
                        <div
                          key={rep.id}
                          className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="text-sm font-bold text-[#121619]">
                              {rep.listingTitle} ·{' '}
                              <span
                                className={`text-xs font-semibold ${
                                  rep.status === 'open'
                                    ? 'text-[#B4741E]'
                                    : rep.status === 'resolved_suspended'
                                      ? 'text-red-700'
                                      : 'text-[#0E7C5B]'
                                }`}
                              >
                                {rep.status === 'open'
                                  ? 'بلاغ مفتوح للمراجعة'
                                  : rep.status === 'resolved_suspended'
                                    ? 'تم تعليق الإعلان'
                                    : 'تمت المراجعة والتجاهل'}
                              </span>
                            </div>
                            <div className="text-xs text-[#4B5563]">
                              المُبلِّغ: {rep.reporterName} · السبب: {rep.reason}
                              {rep.details ? ` — ${rep.details}` : ''}
                            </div>
                            {targetListing && (
                              <div className="text-[11px] text-[#4B5563]">
                                حالة الإعلان الحالية: {HARAJ_STATUS_LABELS[targetListing.status]} · البائع: {targetListing.sellerName}
                              </div>
                            )}
                          </div>

                          {onModerateHarajReport && (
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onModerateHarajReport(rep.id, {
                                    action: 'dismiss',
                                  });
                                  setStatusNote('تم تسجيل مراجعة البلاغ وتجاهله.');
                                }}
                                className="px-3 py-1.5 min-h-[36px] text-xs font-semibold border border-[#D1CEC5] text-[#121619] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                              >
                                تجاهل البلاغ
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await onModerateHarajReport(rep.id, {
                                    action: 'suspend_listing',
                                    moderationNote:
                                      'تم تعليق الإعلان إدارياً لمخالفة ضوابط سوق الحراج.',
                                  });
                                  setStatusNote('تم تعليق الإعلان المخالف فوراً.');
                                }}
                                className="px-3 py-1.5 min-h-[36px] text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 cursor-pointer"
                              >
                                تعليق الإعلان فوراً
                              </button>
                              {targetListing?.status === 'suspended' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onModerateHarajReport(rep.id, {
                                      action: 'restore_listing',
                                    });
                                    setStatusNote('تمت إعادة تفعيل الإعلان.');
                                  }}
                                  className="px-3 py-1.5 min-h-[36px] text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] cursor-pointer"
                                >
                                  إعادة تفعيل
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Haraj Listings Quick Moderation */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#121619]">
                  إعلانات الحراج المنشورة ({harajListings.length})
                </h3>
                {harajListings.length === 0 ? (
                  <div className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg text-xs text-[#4B5563]">
                    لا توجد إعلانات في الحراج بعد.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2DFD7] border border-[#E2DFD7] rounded-xl max-h-[300px] overflow-y-auto">
                    {harajListings.map((lst) => (
                      <div
                        key={lst.id}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-sm font-bold text-[#121619]">
                            {lst.title} ·{' '}
                            <span className="font-mono-num text-xs text-[#0E7C5B]">
                              {formatYER(lst.price)}
                            </span>
                          </div>
                          <div className="text-xs text-[#4B5563]">
                            {HARAJ_CATEGORY_LABELS[lst.category]} · {lst.sellerName} ·{' '}
                            {lst.governorate} - {lst.district} ·{' '}
                            <span className="font-semibold">
                              {HARAJ_STATUS_LABELS[lst.status]}
                            </span>
                            {lst.reportsCount > 0
                              ? ` · البلاغات: ${lst.reportsCount}`
                              : ''}
                          </div>
                        </div>
                        {onToggleHarajListingStatus && (
                          <div className="flex items-center gap-2 shrink-0">
                            {lst.status === 'suspended' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onToggleHarajListingStatus(lst.id, 'active', '')
                                }
                                className="px-3 py-1.5 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg cursor-pointer"
                              >
                                إعادة تفعيل الإعلان
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onToggleHarajListingStatus(
                                    lst.id,
                                    'suspended',
                                    'تم تعليق الإعلان إدارياً للمراجعة.'
                                  )
                                }
                                className="px-3 py-1.5 text-xs font-semibold border border-red-300 text-red-700 bg-red-50 rounded-lg cursor-pointer"
                              >
                                تعليق إداري
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Direct Transport Summary */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#121619]">
                  سجل طلبات النقل المباشر والشحن ({directTransportRequests.length})
                </h3>
                {directTransportRequests.length === 0 ? (
                  <div className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg text-xs text-[#4B5563]">
                    لا توجد طلبات نقل مباشر مسجلة حالياً.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2DFD7] border border-[#E2DFD7] rounded-xl max-h-[260px] overflow-y-auto">
                    {directTransportRequests.map((tr) => (
                      <div
                        key={tr.id}
                        className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-bold text-sm text-[#121619]">
                            {tr.trackingCode} · {tr.cargoTitle} (
                            {TRANSPORT_VEHICLE_LABELS[tr.vehicleType]})
                          </div>
                          <div className="text-[#4B5563] mt-0.5">
                            {tr.customerName} · {tr.pickupGovernorate} ←{' '}
                            {tr.dropoffGovernorate} ·{' '}
                            {DIRECT_TRANSPORT_STATUS_LABELS[tr.status]}
                            {tr.driverName ? ` · السائق: ${tr.driverName}` : ''}
                          </div>
                        </div>
                        <div className="font-mono-num font-bold text-[#0E7C5B]">
                          {formatYER(tr.agreedPrice || tr.customerBudget)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Real Estate Ads Remittance Verification & Moderation */}
          <div className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
            <div className="p-5 border-b border-[#E2DFD7] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#0E7C5B]" />
                <div>
                  <h2 className="text-base font-bold text-[#121619]">
                    إدارة ومراجعة إعلانات وحوالات العقارات والإيجارات
                  </h2>
                  <p className="text-xs text-[#4B5563] mt-0.5">
                    بانتظار مراجعة الحوالة ({realEstateAds.filter((a) => a.status === 'pending_payment_approval').length}) · الإعلانات النشطة ({realEstateAds.filter((a) => a.status === 'active').length}) · إجمالي العقارات ({realEstateAds.length})
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 space-y-6">
              {/* Pending Payment Approvals */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#121619]">
                  حوالات بانتظار التفعيل ({realEstateAds.filter((a) => a.status === 'pending_payment_approval').length})
                </h3>
                {realEstateAds.filter((a) => a.status === 'pending_payment_approval').length === 0 ? (
                  <div className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg text-xs text-[#4B5563]">
                    لا توجد إعلانات عقارية معلقة بانتظار تأكيد الحوالة حالياً.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2DFD7] border border-[#E2DFD7] rounded-xl">
                    {realEstateAds
                      .filter((a) => a.status === 'pending_payment_approval')
                      .map((ad) => (
                        <div
                          key={ad.id}
                          className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                        >
                          <div className="space-y-1.5 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-extrabold text-[#0E7C5B]">
                                #{ad.trackingCode}
                              </span>
                              <span className="bg-amber-100 text-amber-900 text-[11px] font-bold px-2 py-0.5 rounded">
                                {REAL_ESTATE_CATEGORY_LABELS[ad.category]} · {REAL_ESTATE_LISTING_TYPE_LABELS[ad.listingType]}
                              </span>
                              <span className="text-sm font-bold text-[#121619]">
                                {ad.title}
                              </span>
                            </div>
                            <div className="text-xs text-[#4B5563]">
                              المعلن: {ad.publisherName} ({ad.publisherPhone}) · الموقع: {ad.governorate} / {ad.district} · السعر: {formatYER(ad.price)}
                            </div>
                            <div className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg inline-flex flex-wrap items-center gap-3">
                              <span>الرسوم: {formatYER(ad.listingFee)} لمدة {ad.durationDays} يوماً</span>
                              <span>المحفظة: {WALLET_LABELS[ad.feeWalletProvider] || ad.feeWalletProvider}</span>
                              <span>رقم المرجع: {ad.feePaymentReference}</span>
                              {ad.paymentReceiptPhoto && (
                                <button
                                  type="button"
                                  onClick={() => setReceiptPreviewUrl(ad.paymentReceiptPhoto || null)}
                                  className="underline text-[#0E7C5B] cursor-pointer"
                                >
                                  معاينة صورة الإشعار
                                </button>
                              )}
                            </div>

                            {rejectingAdId === ad.id && (
                              <div className="flex flex-wrap items-center gap-2 pt-2">
                                <input
                                  type="text"
                                  value={rejectReason}
                                  onChange={(e) => setRejectReason(e.target.value)}
                                  placeholder="أدخل سبب رفض الحوالة أو الإعلان..."
                                  className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-[#F7F6F2] border border-red-300 rounded-lg"
                                />
                                <button
                                  type="button"
                                  disabled={busyRealEstateId === ad.id || !onRejectRealEstateAd}
                                  onClick={async () => {
                                    if (!onRejectRealEstateAd) return;
                                    setBusyRealEstateId(ad.id);
                                    try {
                                      await onRejectRealEstateAd(
                                        ad.id,
                                        rejectReason.trim() || 'لم يتم مطابقة رقم الحوالة'
                                      );
                                      setRejectingAdId(null);
                                      setRejectReason('');
                                      setStatusNote(`تم رفض الإعلان العقاري #${ad.trackingCode}.`);
                                    } finally {
                                      setBusyRealEstateId(null);
                                    }
                                  }}
                                  className="px-3 py-1.5 text-xs font-bold bg-red-600 text-white rounded-lg cursor-pointer disabled:opacity-50"
                                >
                                  تأكيد الرفض
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectingAdId(null);
                                    setRejectReason('');
                                  }}
                                  className="px-3 py-1.5 text-xs font-semibold border border-[#D1CEC5] rounded-lg cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {onApproveRealEstateAd && (
                              <button
                                type="button"
                                disabled={busyRealEstateId === ad.id}
                                onClick={async () => {
                                  setBusyRealEstateId(ad.id);
                                  try {
                                    await onApproveRealEstateAd(ad.id);
                                    setStatusNote(`تم اعتماد الحوالة وتفعيل الإعلان العقاري #${ad.trackingCode}.`);
                                  } finally {
                                    setBusyRealEstateId(null);
                                  }
                                }}
                                className="px-4 py-2 min-h-[36px] text-xs font-bold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] cursor-pointer disabled:opacity-50"
                              >
                                الموافقة وتفعيل الإعلان
                              </button>
                            )}
                            {onRejectRealEstateAd && rejectingAdId !== ad.id && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingAdId(ad.id);
                                  setRejectReason('');
                                }}
                                className="px-3 py-2 min-h-[36px] text-xs font-semibold border border-red-300 text-red-700 bg-red-50 rounded-lg hover:bg-red-100 cursor-pointer"
                              >
                                رفض مع ذكر السبب
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* All Real Estate Ads Table/List */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#121619]">
                  سجل جميع الإعلانات العقارية ({realEstateAds.length})
                </h3>
                {realEstateAds.length === 0 ? (
                  <div className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg text-xs text-[#4B5563]">
                    لا توجد إعلانات عقارية مسجلة بعد.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E2DFD7] border border-[#E2DFD7] rounded-xl max-h-[320px] overflow-y-auto">
                    {realEstateAds.map((ad) => (
                      <div
                        key={ad.id}
                        className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="font-bold text-sm text-[#121619] flex flex-wrap items-center gap-1.5">
                            <span>
                              #{ad.trackingCode} · {ad.title} ({REAL_ESTATE_CATEGORY_LABELS[ad.category]})
                            </span>
                            {ad.verified && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#0E7C5B]/10 border border-[#0E7C5B]/25 text-[#0E7C5B] text-[10px] font-bold rounded">
                                <BadgeCheck className="w-3 h-3" />
                                عقار موثق
                              </span>
                            )}
                          </div>
                          <div className="text-[#4B5563]">
                            {ad.publisherName} · {ad.governorate} · {formatYER(ad.price)} ·{' '}
                            <span className="font-semibold text-[#0E7C5B]">
                              {REAL_ESTATE_STATUS_LABELS[ad.status]}
                            </span>
                            {ad.expiresAt
                              ? ` · ينتهي: ${new Date(ad.expiresAt).toLocaleDateString('ar-YE')}`
                              : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {onToggleVerifyRealEstateAd && (
                            <button
                              type="button"
                              disabled={busyRealEstateId === ad.id}
                              onClick={async () => {
                                setBusyRealEstateId(ad.id);
                                try {
                                  await onToggleVerifyRealEstateAd(ad.id, !ad.verified);
                                  setStatusNote(
                                    !ad.verified
                                      ? `تم منح شارة عقار موثق للإعلان #${ad.trackingCode}.`
                                      : `تم إلغاء توثيق الإعلان العقاري #${ad.trackingCode}.`
                                  );
                                } finally {
                                  setBusyRealEstateId(null);
                                }
                              }}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer disabled:opacity-50 ${
                                ad.verified
                                  ? 'bg-[#0E7C5B]/10 border-[#0E7C5B]/30 text-[#0E7C5B]'
                                  : 'bg-white border-[#D1CEC5] text-[#121619] hover:border-[#0E7C5B]'
                              }`}
                            >
                              <BadgeCheck className="w-3.5 h-3.5" />
                              {ad.verified ? 'عقار موثق ✓' : 'توثيق العقار'}
                            </button>
                          )}
                          {ad.status === 'active' && onTerminateRealEstateAd && (
                            <button
                              type="button"
                              disabled={busyRealEstateId === ad.id}
                              onClick={async () => {
                                setBusyRealEstateId(ad.id);
                                try {
                                  await onTerminateRealEstateAd(ad.id);
                                  setStatusNote(`تم إنهاء الإعلان العقاري #${ad.trackingCode}.`);
                                } finally {
                                  setBusyRealEstateId(null);
                                }
                              }}
                              className="px-3 py-1.5 text-xs font-semibold border border-red-300 text-red-700 bg-red-50 rounded-lg cursor-pointer disabled:opacity-50"
                            >
                              إنهاء إداري
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {receiptPreviewUrl && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="معاينة إشعار الحوالة"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setReceiptPreviewUrl(null);
                }}
                className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
              >
                <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-sm font-bold text-[#121619]">
                      صورة إشعار الحوالة المرفق
                    </span>
                    <button
                      type="button"
                      aria-label="إغلاق المعاينة"
                      onClick={() => setReceiptPreviewUrl(null)}
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <img
                    src={receiptPreviewUrl}
                    alt="إشعار الحوالة"
                    className="w-full max-h-[70vh] object-contain rounded-xl"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: Financial Ledger & Yemeni Wallets */}
      {tab === 'finance' && canFinance && (
        <div className="space-y-5">
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#121619]">
                ملخص مالية المنصة والضمان المالي والحوالات
              </h2>
              <p className="text-xs text-[#4B5563] mt-0.5">
                إصدار كشف مالي معتمد بصيغة PDF مع خيار إرساله عبر الواتساب
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadFinancialExcelReport({
                    orders,
                    transactions: filteredTransactions,
                    config,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] bg-[#121619] text-white text-xs font-bold rounded-xl hover:bg-[#272D33] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#0E7C5B]" />
                <span>تصدير الأرباح والضرائب Excel</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setExportSpec(
                    buildAdminPlatformReportPdfSpec(
                      orders,
                      filteredTransactions,
                      config,
                      `تصفية الحوالات: ${
                        txStatusFilter === 'all'
                          ? 'الكل'
                          : txStatusFilter === 'pending'
                          ? 'معلقة'
                          : txStatusFilter === 'verified'
                          ? 'معتمدة'
                          : 'مرفوضة'
                      }`
                    )
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] bg-[#0E7C5B] text-white text-xs font-bold rounded-xl hover:bg-[#0B6449] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>تقرير المالية والحوالات PDF / واتساب</span>
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
              <div className="text-xs text-[#4B5563]">رصيد الضمان المحتجز</div>
              <div className="text-xl font-bold text-[#121619] font-mono-num mt-1">
                {formatYER(ledger.escrowHeldBalance)}
              </div>
            </div>
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
              <div className="text-xs text-[#4B5563]">العمولات المحققة للخزينة</div>
              <div className="text-xl font-bold text-[#0E7C5B] font-mono-num mt-1">
                {formatYER(ledger.realizedPlatformRevenue)}
              </div>
            </div>
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
              <div className="text-xs text-[#4B5563]">سحوبات قيد الاعتماد</div>
              <div className="text-xl font-bold text-[#B4741E] font-mono-num mt-1">
                {formatYER(ledger.pendingPayoutsTotal)} ({ledger.pendingPayoutsCount})
              </div>
            </div>
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
              <div className="text-xs text-[#4B5563]">شحن المحافظ والمبالغ المسترجعة</div>
              <div className="text-sm font-bold text-[#121619] font-mono-num mt-1">
                شحن: {formatYER(ledger.totalTopupsVerified)} · استرجاع:{' '}
                {formatYER(ledger.totalRefunded)}
              </div>
            </div>
          </div>

          {/* Comprehensive Multi-Currency Sales Reports */}
          <Suspense fallback={<AdminPanelFallback />}>
            <LazyComprehensiveSalesReportPanel
              orders={orders}
              products={products}
              storageRequests={storageRequests}
              stores={stores}
              config={config}
              activeCurrency={activeCurrency}
              onChangeCurrency={onChangeCurrency}
              allowStoreFilter
              scopeTitle="تقارير المبيعات الشاملة للمنصة والمتاجر"
              onExportPdf={() =>
                setExportSpec(
                  buildAdminPlatformReportPdfSpec(
                    orders,
                    filteredTransactions,
                    config,
                    'تقرير المبيعات الشامل'
                  )
                )
              }
            />
          </Suspense>

          {/* Admin Storage Requests Assignment & Stock Fulfillment Queue */}
          <Suspense fallback={<AdminPanelFallback />}>
            <LazyAdminStorageQueuePanel
              stores={stores}
              products={products}
              users={users}
              storageRequests={storageRequests}
              onCreateStorageRequest={onCreateStorageRequest}
              onUpdateStorageRequest={onUpdateStorageRequest}
              onStatusNote={(msg) => setStatusNote(msg)}
              onErrorNote={(msg) => setErrorNote(msg)}
            />
          </Suspense>

          {/* 4-Party Financial Escrow Verification & Dispute Mediation Gate */}
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DFD7] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#121619] flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#0E7C5B]" />
                  <span>
                    بوابة الضمان المالي الرباعي: مطابقة الحوالات الواردة والتحكيم في النزاعات
                  </span>
                </h2>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  اعتماد حوالات العملاء قبل طرحها للسائقين وحل النزاعات بعدالة بين الأطراف الأربعة
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num">
                <span className="px-2.5 py-1 bg-[#F7F6F2] border border-[#E2DFD7] rounded font-semibold">
                  حوالات بانتظار المطابقة: {pendingEscrowVerifications.length}
                </span>
                <span className="px-2.5 py-1 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 rounded font-semibold text-[#0E7C5B]">
                  حوالات سائقين للتسوية: {driverRemittedOrders.length} (
                  {formatYER(ledger.driverRemittedPendingAmount)})
                </span>
                <span className="px-2.5 py-1 bg-[#F7F6F2] border border-[#E2DFD7] rounded font-semibold text-red-700">
                  نزاعات مفتوحة: {openDisputeOrders.length}
                </span>
              </div>
            </div>

            {driverRemittedOrders.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#0E7C5B]">
                  حوالات السائقين المخصومة بانتظار تسوية الدفع للجميع ({driverRemittedOrders.length})
                </h3>
                <div className="space-y-2.5">
                  {driverRemittedOrders.map((ord) => {
                    const remittedAmount =
                      Math.round(ord.financials.merchantNetPayout) +
                      Math.round(ord.financials.totalPlatformRevenue);
                    return (
                      <div
                        key={ord.id}
                        className="p-4 bg-[#0E7C5B]/5 border border-[#0E7C5B]/30 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 text-xs">
                          <div className="font-bold text-sm text-[#121619] font-mono-num">
                            {ord.trackingCode} · السائق: {ord.driverName || 'كابتن التوصيل'} ← {ord.storeName} (العميل: {ord.customerName})
                          </div>
                          <div className="text-[#4B5563] font-mono-num">
                            المخصوم من حساب السائق:{' '}
                            <strong className="text-[#121619]">
                              {formatYER(remittedAmount)}
                            </strong>{' '}
                            · للتاجر:{' '}
                            <strong className="text-[#0E7C5B]">
                              {formatYER(ord.financials.merchantNetPayout)}
                            </strong>{' '}
                            · عمولة الموقع:{' '}
                            <strong className="text-[#B4741E]">
                              {formatYER(ord.financials.totalPlatformRevenue)}
                            </strong>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={escrowBusyId === ord.id}
                          onClick={async () => {
                            if (!onDistributeSettlement) return;
                            setEscrowBusyId(ord.id);
                            setErrorNote('');
                            try {
                              await onDistributeSettlement(ord.id);
                              setStatusNote(
                                `تمت تسوية الدفع للجميع للطلب ${ord.trackingCode} وتوزيع المستحقات للتاجر وخزينة الموقع.`
                              );
                            } catch (err) {
                              setErrorNote(
                                err instanceof Error
                                  ? err.message
                                  : 'تعذر إتمام تسوية الدفع للجميع.'
                              );
                            } finally {
                              setEscrowBusyId(null);
                            }
                          }}
                          className="px-4 py-2 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {escrowBusyId === ord.id
                            ? 'جاري التسوية...'
                            : 'تسوية الدفع وتوزيع المستحقات للجميع'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          {/* COD Credit Limit & Driver Remittance Clearance */}
          <div
            data-testid="admin-driver-wallets-panel"
            className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DFD7] pb-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#121619] flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#0E7C5B]" />
                  <span>مراقبة العهدة النقدية وسقف الائتمان للكباتن (COD Credit Control)</span>
                </h3>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  متابعة العهدة النقدية غير الموردة (الحد الافتراضي 50,000 ر.ي) وتصفير السقف بعد توريد النقد للإدارة
                </p>
              </div>
              <span className="px-2.5 py-1 bg-[#F7F6F2] border border-[#E2DFD7] rounded text-xs font-mono-num">
                محافظ الكباتن النشطة: {driverWallets.length}
              </span>
            </div>

            {driverWallets.length === 0 ? (
              <div className="text-xs text-[#4B5563] py-2">
                لا توجد عهد نقدية مسجلة حالياً — تتحدث محافظ الكباتن تلقائياً فور تأكيد استلام أول طلب نقدي.
              </div>
            ) : (
              <div className="space-y-2.5">
                {driverWallets.map((dw) => {
                  const needsAction =
                    dw.currentCashCustody > 0 ||
                    dw.status !== 'ACTIVE';
                  return (
                    <div
                      key={dw.driverId}
                      data-testid={`admin-driver-wallet-${dw.driverId}`}
                      className={`p-3.5 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                        dw.status !== 'ACTIVE'
                          ? 'bg-red-50 border-red-200'
                          : 'bg-[#F7F6F2] border-[#E2DFD7]'
                      }`}
                    >
                      <div className="space-y-1 text-xs">
                        <div className="font-bold text-sm text-[#121619] flex flex-wrap items-center gap-2">
                          <span>{dw.driverName || dw.driverId}</span>
                          {dw.driverPhone && (
                            <span className="font-mono-num text-xs text-[#4B5563]">
                              ({dw.driverPhone})
                            </span>
                          )}
                          <span className="px-2 py-0.5 text-[11px] bg-white border border-[#D1CEC5] rounded">
                            {dw.tier}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[11px] rounded font-semibold ${
                              dw.status === 'ACTIVE'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {dw.status === 'ACTIVE'
                              ? 'نشط'
                              : 'مطلوب توريد العهدة'}
                          </span>
                        </div>
                        <div className="font-mono-num text-[#4B5563]">
                          العهدة الحالية:{' '}
                          <strong className="text-[#121619]">
                            {formatYER(dw.currentCashCustody)}
                          </strong>{' '}
                          / السقف:{' '}
                          <strong>{formatYER(dw.creditLimit)}</strong> · صافي الأرباح المتاحة:{' '}
                          <strong className="text-[#0E7C5B]">
                            {formatYER(dw.availableEarnings)}
                          </strong>{' '}
                          · التزام التوريد: {dw.remittanceComplianceScore}%
                        </div>
                      </div>

                      {onVerifyDriverRemittance && needsAction && (
                        <button
                          type="button"
                          data-testid={`verify-remittance-btn-${dw.driverId}`}
                          disabled={escrowBusyId === dw.driverId}
                          onClick={async () => {
                            setEscrowBusyId(dw.driverId);
                            setErrorNote('');
                            try {
                              await onVerifyDriverRemittance(
                                dw.driverId,
                                dw.currentCashCustody
                              );
                              setStatusNote(
                                `تم اعتماد توريد عهدة الكابتن ${dw.driverName || dw.driverId} وتصفير السقف الائتماني.`
                              );
                            } catch (err) {
                              setErrorNote(
                                err instanceof Error
                                  ? err.message
                                  : 'تعذر اعتماد توريد العهدة.'
                              );
                            } finally {
                              setEscrowBusyId(null);
                            }
                          }}
                          className="px-4 py-2 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {escrowBusyId === dw.driverId
                            ? 'جاري الاعتماد...'
                            : 'اعتماد توريد العهدة وتصفير السقف'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {customerTrustScores.some(
              (s) => s.rejectedCodCount > 0 || s.isCodBlocked
            ) && (
              <div className="pt-3 border-t border-[#E2DFD7] space-y-2">
                <h4 className="text-xs font-bold text-[#121619]">
                  تقييم ثقة العملاء (حالات رفض الدفع عند الاستلام)
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {customerTrustScores
                    .filter((s) => s.rejectedCodCount > 0 || s.isCodBlocked)
                    .map((s) => (
                      <div
                        key={s.customerId}
                        className="p-2.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg flex items-center justify-between text-xs"
                      >
                        <div className="font-mono-num">
                          <span className="font-bold text-[#121619]">{s.phone}</span>{' '}
                          · رفض COD: {s.rejectedCodCount} · النقاط: {s.trustScore}/100
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            s.isCodBlocked
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {s.isCodBlocked ? 'COD موقوف' : 'تنبيه'}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>

            {pendingEscrowVerifications.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#B4741E]">
                  حوالات عملاء واردة بانتظار الاعتماد المالي ({pendingEscrowVerifications.length})
                </h3>
                <div className="space-y-2.5">
                  {pendingEscrowVerifications.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-4 bg-[#F7F6F2] border border-amber-300 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 text-xs">
                        <div className="font-bold text-sm text-[#121619] font-mono-num">
                          {ord.trackingCode} · {ord.customerName} ← {ord.storeName}
                        </div>
                        <div className="text-[#4B5563] font-mono-num">
                          المحفظة: {WALLET_LABELS[ord.paymentMethod] || ord.paymentMethod} · رقم الإشعار:{' '}
                          <strong className="text-[#121619]">
                            {ord.paymentReference}
                          </strong>{' '}
                          · المبلغ:{' '}
                          <strong className="text-[#0E7C5B]">
                            {formatYER(ord.financials.totalCustomerPayable)}
                          </strong>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={escrowBusyId === ord.id}
                          onClick={async () => {
                            if (!onVerifyOrderPayment) return;
                            setEscrowBusyId(ord.id);
                            setErrorNote('');
                            try {
                              await onVerifyOrderPayment(ord.id, true);
                              setStatusNote(
                                `تم اعتماد استلام الحوالة للطلب ${ord.trackingCode} وطرحه في الضمان الرباعي.`
                              );
                            } catch (err) {
                              setErrorNote(
                                err instanceof Error
                                  ? err.message
                                  : 'تعذر اعتماد الحوالة.'
                              );
                            } finally {
                              setEscrowBusyId(null);
                            }
                          }}
                          className="px-4 py-2 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] cursor-pointer"
                        >
                          اعتماد استلام الحوالة بالضمان
                        </button>
                        <button
                          type="button"
                          disabled={escrowBusyId === ord.id}
                          onClick={async () => {
                            if (!onVerifyOrderPayment) return;
                            setEscrowBusyId(ord.id);
                            setErrorNote('');
                            try {
                              await onVerifyOrderPayment(ord.id, false);
                              setStatusNote(
                                `تم رفض الحوالة وإلغاء الطلب ${ord.trackingCode}.`
                              );
                            } catch (err) {
                              setErrorNote(
                                err instanceof Error
                                  ? err.message
                                  : 'تعذر رفض الحوالة.'
                              );
                            } finally {
                              setEscrowBusyId(null);
                            }
                          }}
                          className="px-3.5 py-2 text-xs font-semibold border border-red-200 text-red-700 bg-white rounded-lg hover:bg-red-50 cursor-pointer"
                        >
                          رفض الحوالة وإلغاء الطلب
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {openDisputeOrders.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-red-700">
                  نزاعات الضمان المفتوحة للتحكيم ({openDisputeOrders.length})
                </h3>
                <div className="space-y-4">
                  {openDisputeOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-4 bg-red-50/40 border border-red-200 rounded-xl space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2 text-xs">
                        <div>
                          <div className="font-bold text-sm text-[#121619] font-mono-num">
                            {ord.trackingCode} · {ord.customerName} ← {ord.storeName}
                          </div>
                          <div className="text-red-800 font-semibold mt-0.5">
                            {DISPUTE_STATUS_LABELS.open}: {ord.disputeReason || 'بلاغ عميل حول التسليم'}
                          </div>
                        </div>
                        <span className="font-mono-num text-[#4B5563]">
                          رمز التسليم: {ord.deliveryPin || '—'} · رمز المتجر:{' '}
                          {ord.pickupPin || '—'}
                        </span>
                      </div>

                      <FourPartyEscrowCard
                        order={ord}
                        viewerRole="admin"
                        compact
                      />

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={disputeNoteByOrder[ord.id] || ''}
                          onChange={(e) =>
                            setDisputeNoteByOrder((prev) => ({
                              ...prev,
                              [ord.id]: e.target.value,
                            }))
                          }
                          aria-label={`ملاحظة قرار التحكيم للطلب ${ord.trackingCode}`}
                          placeholder="قرار التحكيم الإداري (اختياري)..."
                          className="flex-1 min-w-[200px] px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                        />
                        <button
                          type="button"
                          disabled={escrowBusyId === ord.id}
                          onClick={async () => {
                            if (!onResolveOrderDispute) return;
                            setEscrowBusyId(ord.id);
                            setErrorNote('');
                            try {
                              await onResolveOrderDispute(
                                ord.id,
                                'release_to_parties',
                                disputeNoteByOrder[ord.id]
                              );
                              setStatusNote(
                                `تم فض النزاع للطلب ${ord.trackingCode} وتحرير المستحقات للتاجر والسائق والموقع.`
                              );
                            } catch (err) {
                              setErrorNote(
                                err instanceof Error
                                  ? err.message
                                  : 'تعذر تنفيذ قرار التحكيم.'
                              );
                            } finally {
                              setEscrowBusyId(null);
                            }
                          }}
                          className="px-3.5 py-2 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] cursor-pointer"
                        >
                          تحرير المستحقات للتاجر والسائق والموقع
                        </button>
                        <button
                          type="button"
                          disabled={escrowBusyId === ord.id}
                          onClick={async () => {
                            if (!onResolveOrderDispute) return;
                            setEscrowBusyId(ord.id);
                            setErrorNote('');
                            try {
                              await onResolveOrderDispute(
                                ord.id,
                                'refund_customer',
                                disputeNoteByOrder[ord.id]
                              );
                              setStatusNote(
                                `تم فض النزاع لصالح العميل وإرجاع 100% من مبلغ الطلب ${ord.trackingCode}.`
                              );
                            } catch (err) {
                              setErrorNote(
                                err instanceof Error
                                  ? err.message
                                  : 'تعذر تنفيذ الاسترجاع.'
                              );
                            } finally {
                              setEscrowBusyId(null);
                            }
                          }}
                          className="px-3.5 py-2 text-xs font-semibold border border-red-300 bg-white text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
                        >
                          إرجاع 100% للعميل
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Quick 4-Party Escrow Stage Monitor across recent orders */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#4B5563]">
                متابعة دورة الضمان الرباعي للطلبات ({orders.length})
              </h3>
              <div className="divide-y divide-[#E2DFD7] border border-[#E2DFD7] rounded-xl overflow-hidden bg-[#F7F6F2]">
                {orders.slice(0, 8).map((ord) => {
                  const stg = resolveOrderEscrowStage(ord);
                  const isOpen = escrowInspectOrderId === ord.id;
                  return (
                    <div key={ord.id} className="p-3 bg-white space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="font-mono-num">
                          <strong className="text-[#121619]">
                            {ord.trackingCode}
                          </strong>{' '}
                          · {ord.customerName} ← {ord.storeName} ·{' '}
                          <span className="text-[#0E7C5B] font-semibold">
                            {ESCROW_STAGE_LABELS[stg]}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num text-[11px] text-[#4B5563]">
                            PIN التسليم: {ord.deliveryPin || '—'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setEscrowInspectOrderId(isOpen ? null : ord.id)
                            }
                            className="px-2.5 py-1 text-[11px] font-semibold border border-[#D1CEC5] rounded-lg hover:border-[#0E7C5B] cursor-pointer"
                          >
                            {isOpen ? 'إغلاق التفصيل' : 'فحص الضمان الرباعي'}
                          </button>
                        </div>
                      </div>
                      {isOpen && (
                        <FourPartyEscrowCard
                          order={ord}
                          viewerRole="admin"
                          compact
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
            <div className="p-5 border-b border-[#E2DFD7] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#121619]">
                  دفتر الحوالات والمحافظ اليمنية (جيب · ون كاش · فلوسك · جوالي)
                </h2>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  مراقبة ومطابقة مدفوعات العملاء، تحرير الضمان، وطلبات سحب الأرباح أو إرجاعها
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg">
                {(
                  [
                    { id: 'all', label: `الكل (${transactions.length})` },
                    {
                      id: 'pending',
                      label: `معلقة (${
                        transactions.filter((t) => t.status === 'pending').length
                      })`,
                    },
                    {
                      id: 'verified',
                      label: `معتمدة (${
                        transactions.filter((t) => t.status === 'verified').length
                      })`,
                    },
                    {
                      id: 'rejected',
                      label: `مرفوضة (${
                        transactions.filter((t) => t.status === 'rejected').length
                      })`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTxStatusFilter(f.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                      txStatusFilter === f.id
                        ? 'bg-[#121619] text-white'
                        : 'text-[#4B5563] hover:text-[#121619]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead className="bg-[#F7F6F2] border-b border-[#E2DFD7] text-[#4B5563]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">المرجع والنوع</th>
                    <th className="py-3 px-4 font-semibold">من / إلى</th>
                    <th className="py-3 px-4 font-semibold">المحفظة</th>
                    <th className="py-3 px-4 font-semibold">المبلغ</th>
                    <th className="py-3 px-4 font-semibold">الحالة والإجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DFD7]">
                  {filteredTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-3 px-4">
                        <div className="font-mono-num font-semibold text-[#121619]">
                          {tx.referenceCode}
                        </div>
                        <div className="text-xs text-[#4B5563]">
                          {TX_TYPE_LABELS[tx.txType]}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#121619]">
                          {tx.fromUser}
                        </div>
                        <div className="text-xs text-[#4B5563]">
                          ← {tx.toUser}
                        </div>
                        {tx.note && (
                          <div className="text-[11px] text-[#6B7280] mt-0.5">
                            {tx.note}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {WALLET_LABELS[tx.walletProvider] || tx.walletProvider}
                      </td>
                      <td className="py-3 px-4 font-mono-num font-bold text-[#121619]">
                        {formatYER(tx.amount)}
                      </td>
                      <td className="py-3 px-4">
                        {tx.status === 'verified' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7C5B]">
                            <CheckCircle2 className="w-4 h-4" />
                            مطابقة معتمدة
                          </span>
                        ) : tx.status === 'rejected' ? (
                          <span className="text-xs font-semibold text-red-700">
                            مرفوضة ومستردة للرصيد
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onVerifyTransaction(tx.id)}
                              className="px-3 py-1.5 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg cursor-pointer"
                            >
                              تأكيد المطابقة
                            </button>
                            {onRejectTransaction && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onRejectTransaction(tx.id);
                                  setStatusNote(
                                    `تم رفض الحركة ${tx.referenceCode} وإرجاع المبلغ للرصيد.`
                                  );
                                }}
                                className="px-3 py-1.5 text-xs font-semibold border border-red-200 text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
                              >
                                رفض وإرجاع للرصيد
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Main Platform Dispatches Archive */}
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DFD7] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#121619] flex items-center gap-2">
                  <Send className="w-5 h-5 text-[#0E7C5B]" />
                  <span>
                    سجل الوثائق والتقارير المرسلة لنظام التطبيق الأساسي ({platformDocuments.length})
                  </span>
                </h2>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  الفواتير، التقارير المالية، وموازين المراجعة المرسلة من التجار والسائقين والعملاء وأصحاب المهن
                </p>
              </div>
              <span className="text-xs font-mono-num px-2.5 py-1 bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg font-bold text-[#0E7C5B]">
                بانتظار الاعتماد: {platformDocuments.filter((d) => d.status === 'sent').length}
              </span>
            </div>

            {platformDocuments.length === 0 ? (
              <p className="text-xs text-[#6B7280] py-4 text-center">
                لم يتم إرسال أي فواتير أو تقارير إلى نظام التطبيق الأساسي حتى الآن.
              </p>
            ) : (
              <div className="divide-y divide-[#E2DFD7] border border-[#E2DFD7] rounded-xl overflow-hidden">
                {platformDocuments.slice(0, 40).map((doc) => (
                  <div
                    key={doc.id}
                    className="p-3.5 bg-[#FAF9F6] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#121619]">{doc.title}</span>
                        <span className="font-mono-num px-2 py-0.5 bg-white border border-[#D1CEC5] rounded text-[11px]">
                          {doc.docNumber}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                            doc.status === 'acknowledged'
                              ? 'bg-[#E6F4EF] text-[#0E7C5B]'
                              : 'bg-amber-50 text-amber-900 border border-amber-200'
                          }`}
                        >
                          {doc.status === 'acknowledged' ? 'تم استلام واعتماد الإدارة' : 'مرسل — بانتظار المراجعة'}
                        </span>
                      </div>
                      <div className="text-[#4B5563]">
                        المرسل: <strong className="text-[#121619]">{doc.sentByName}</strong> ({doc.sentByRole})
                        {doc.issuerName && doc.issuerName !== doc.sentByName && (
                          <span className="mr-2">· الجهة: {doc.issuerName}</span>
                        )}
                        {doc.totalAmount !== undefined && (
                          <span className="font-mono-num font-bold text-[#0E7C5B] mr-2">
                            · القيمة: {formatYER(doc.totalAmount)}
                          </span>
                        )}
                      </div>
                      {doc.summaryText && (
                        <div className="text-[#6B7280] line-clamp-2">{doc.summaryText}</div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {doc.status === 'sent' && onAcknowledgeDocument && (
                        <button
                          type="button"
                          disabled={docBusyId === doc.id}
                          onClick={async () => {
                            setDocBusyId(doc.id);
                            setErrorNote('');
                            try {
                              await onAcknowledgeDocument(doc.id);
                              setStatusNote(`تم اعتماد استلام الوثيقة ${doc.docNumber} بنجاح.`);
                            } catch (err) {
                              setErrorNote(
                                err instanceof Error ? err.message : 'تعذر اعتماد استلام الوثيقة.'
                              );
                            } finally {
                              setDocBusyId(null);
                            }
                          }}
                          className="min-h-[38px] px-3.5 py-1.5 bg-[#0E7C5B] text-white font-bold rounded-lg hover:bg-[#0B6449] cursor-pointer disabled:opacity-60"
                        >
                          {docBusyId === doc.id ? 'جاري الاعتماد...' : 'اعتماد الاستلام'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: All 22 Yemen Governorates & Districts */}
      {tab === 'locations' && canLocations && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-[#E2DFD7] rounded-xl p-5">
            <div>
              <h2 className="text-base font-bold text-[#121619]">
                قاعدة محافظات ومديريات الجمهورية اليمنية ({governorates.length} محافظة)
              </h2>
              <p className="text-xs text-[#4B5563] mt-0.5">
                إجمالي المديريات المسجلة: {totalDistrictsCount} مديرية · يمكنك تعديل أسماء المحافظات والرمز والرسوم وإدارة المديريات وإضافة محافظات جديدة.
              </p>
            </div>
            {onAddGovernorate && (
              <button
                type="button"
                onClick={() => setShowAddGovModal(true)}
                className="min-h-[40px] px-4 py-2 bg-[#0E7C5B] text-white font-bold rounded-lg hover:bg-[#0B6449] cursor-pointer text-sm"
              >
                + إضافة محافظة جديدة
              </button>
            )}
          </div>

          {locActionStatus && (
            <div className="p-3 bg-[#E6F4EF] border border-[#0E7C5B]/30 rounded-xl text-xs font-semibold text-[#0E7C5B]">
              {locActionStatus}
            </div>
          )}
          {locActionError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-700">
              {locActionError}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Governorates list */}
            <div className="lg:col-span-5 bg-white border border-[#E2DFD7] rounded-xl overflow-hidden flex flex-col">
              <div className="p-4 border-b border-[#E2DFD7] bg-[#F7F6F2] font-bold text-xs text-[#121619]">
                اختر المحافظة للتعديل والتحكم بالمديريات
              </div>
              <div className="divide-y divide-[#E2DFD7] max-h-[600px] overflow-y-auto">
                {governorates.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGovForView(g.id)}
                    className={`w-full text-right p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      inspectedGov?.id === g.id ? 'bg-[#0E7C5B]/10 border-r-4 border-[#0E7C5B]' : 'hover:bg-[#F7F6F2]'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-bold text-[#121619]">
                        {g.name}
                      </div>
                      <div className="text-xs text-[#4B5563] font-mono-num mt-0.5">
                        {g.districts.length} مديرية · {g.code} · {formatYER(g.baseDeliveryFee)}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded ${
                        g.active ? 'bg-[#0E7C5B]/10 text-[#0E7C5B]' : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {g.active ? 'مفعلة' : 'متوقفة'}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Inspected Governorate Editor & Districts Manager */}
            <div className="lg:col-span-7 bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-5">
              {inspectedGov ? (
                <div className="space-y-4">
                  <div className="border-b border-[#E2DFD7] pb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[#121619]">
                        تعديل محافظة: {inspectedGov.name}
                      </h3>
                      <p className="text-xs text-[#4B5563]">
                        قم بتعديل البيانات الأساسية وإدارة قائمة المديريات ثم اضغط حفظ التغييرات.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 bg-gray-100 text-[#121619] font-mono-num text-xs rounded">
                      ID: {inspectedGov.id}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block font-semibold text-[#121619] mb-1">
                        اسم المحافظة
                      </label>
                      <input
                        type="text"
                        value={editGovName}
                        onChange={(e) => setEditGovName(e.target.value)}
                        className="w-full px-3 py-2 border border-[#D1CEC5] rounded-lg bg-white font-semibold text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#121619] mb-1">
                        رمز المحافظة (Code)
                      </label>
                      <input
                        type="text"
                        value={editGovCode}
                        onChange={(e) => setEditGovCode(e.target.value)}
                        className="w-full px-3 py-2 border border-[#D1CEC5] rounded-lg bg-white font-mono-num font-semibold text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#121619] mb-1">
                        رسوم التوصيل الأساسية (ر.ي)
                      </label>
                      <input
                        type="number"
                        step={100}
                        value={editGovFee}
                        onChange={(e) => setEditGovFee(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-[#D1CEC5] rounded-lg bg-white font-mono-num font-semibold text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#121619] mb-1">
                        حالة التشغيل في التطبيق
                      </label>
                      <select
                        value={editGovActive ? 'true' : 'false'}
                        onChange={(e) => setEditGovActive(e.target.value === 'true')}
                        className="w-full px-3 py-2 border border-[#D1CEC5] rounded-lg bg-white font-semibold text-sm"
                      >
                        <option value="true">مفعلة وتستقبل الطلبات</option>
                        <option value="false">متوقفة مؤقتاً</option>
                      </select>
                    </div>
                  </div>

                  {/* Districts Management */}
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-xs text-[#121619]">
                        مديريات المحافظة ({editGovDistricts.length})
                      </label>
                      <span className="text-[11px] text-[#4B5563]">
                        أضف أو احذف المديريات التابعة لهذه المحافظة
                      </span>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="اسم المديرية الجديدة (مثال: مديرية معين)"
                        value={newDistrictName}
                        onChange={(e) => setNewDistrictName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (newDistrictName.trim() && !editGovDistricts.includes(newDistrictName.trim())) {
                              setEditGovDistricts([...editGovDistricts, newDistrictName.trim()]);
                              setNewDistrictName('');
                            }
                          }
                        }}
                        className="flex-1 px-3 py-2 border border-[#D1CEC5] rounded-lg text-xs bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (newDistrictName.trim() && !editGovDistricts.includes(newDistrictName.trim())) {
                            setEditGovDistricts([...editGovDistricts, newDistrictName.trim()]);
                            setNewDistrictName('');
                          }
                        }}
                        className="px-4 py-2 bg-[#121619] text-white font-bold text-xs rounded-lg hover:bg-black cursor-pointer"
                      >
                        + إضافة مديرية
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2 max-h-[220px] overflow-y-auto p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
                      {editGovDistricts.map((dist, idx) => (
                        <div
                          key={dist}
                          className="flex items-center gap-2 px-3 py-1.5 bg-white border border-[#D1CEC5] rounded-lg text-xs font-semibold text-[#121619]"
                        >
                          <span className="font-mono-num text-[#4B5563]">{idx + 1}.</span>
                          <span>{dist}</span>
                          <button
                            type="button"
                            title="حذف المديرية"
                            onClick={() => {
                              setEditGovDistricts(editGovDistricts.filter((d) => d !== dist));
                            }}
                            className="text-red-500 hover:text-red-700 font-bold px-1 cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      {editGovDistricts.length === 0 && (
                        <div className="text-xs text-gray-500 py-2">لا توجد مديريات مسجلة. أضف مديرية جديدة أعلاه.</div>
                      )}
                    </div>
                  </div>

                  {/* Save Button */}
                  <div className="pt-3 border-t border-[#E2DFD7] flex justify-end">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await onUpdateGovernorate(inspectedGov.id, {
                            name: editGovName.trim(),
                            code: editGovCode.trim().toUpperCase(),
                            baseDeliveryFee: Number(editGovFee),
                            active: editGovActive,
                            districts: editGovDistricts,
                          });
                          setLocActionStatus(`تم حفظ تعديلات محافظة ${editGovName} والمديريات بنجاح.`);
                        } catch (err) {
                          setLocActionStatus(err instanceof Error ? err.message : 'تعذر حفظ التعديلات.');
                        }
                      }}
                      className="min-h-[44px] px-6 py-2.5 bg-[#0E7C5B] text-white font-bold text-sm rounded-xl hover:bg-[#0B6449] cursor-pointer shadow-sm"
                    >
                      حفظ تعديلات المحافظات والمديريات
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center py-16 text-gray-500 text-sm">
                  الرجاء اختيار محافظة من القائمة الجانبية للتحكم ببياناتها ومديرياتها.
                </div>
              )}
            </div>
          </div>

          {/* Add Governorate Modal */}
          {showAddGovModal && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="إضافة محافظة جديدة للنظام"
              onClick={(e) => {
                if (e.target === e.currentTarget) setShowAddGovModal(false);
              }}
              className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
            >
              <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-6 space-y-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
                  <h3 className="text-base font-bold text-[#121619]">
                    إضافة محافظة جديدة للنظام
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddGovModal(false)}
                    className="text-gray-500 hover:text-black font-bold text-lg cursor-pointer"
                  >
                    ×
                  </button>
                </div>
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">اسم المحافظة</label>
                    <input
                      type="text"
                      placeholder="مثال: محافظة المهرة"
                      value={newGovName}
                      onChange={(e) => setNewGovName(e.target.value)}
                      className="w-full px-3 py-2 border border-[#D1CEC5] rounded-lg text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">رمز المحافظة (Code)</label>
                    <input
                      type="text"
                      placeholder="مثال: MH"
                      value={newGovCode}
                      onChange={(e) => setNewGovCode(e.target.value)}
                      className="w-full px-3 py-2 border border-[#D1CEC5] rounded-lg text-sm bg-white font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">رسوم التوصيل الأساسية (ر.ي)</label>
                    <input
                      type="number"
                      step={100}
                      value={newGovFee}
                      onChange={(e) => setNewGovFee(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-[#D1CEC5] rounded-lg text-sm bg-white font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">المديريات (مفصولة بفواصل)</label>
                    <textarea
                      rows={3}
                      value={newGovDistrictsText}
                      onChange={(e) => setNewGovDistrictsText(e.target.value)}
                      className="w-full px-3 py-2 border border-[#D1CEC5] rounded-lg text-sm bg-white"
                      placeholder="مديرية الغيضة, حوف, قشن..."
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-3 pt-3 border-t border-[#E2DFD7]">
                  <button
                    type="button"
                    onClick={() => setShowAddGovModal(false)}
                    className="px-4 py-2 border border-[#D1CEC5] text-[#4B5563] font-semibold rounded-lg hover:bg-gray-50 cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setLocActionError('');
                      setLocActionStatus('');
                      if (!newGovName.trim() || !newGovCode.trim()) {
                        setLocActionError('الرجاء إدخال اسم المحافظة والرمز.');
                        return;
                      }
                      const districtsArr = newGovDistrictsText
                        .split(/[,،\n]/)
                        .map((d) => d.trim())
                        .filter(Boolean);
                      if (onAddGovernorate) {
                        try {
                          await onAddGovernorate({
                            name: newGovName.trim(),
                            code: newGovCode.trim().toUpperCase(),
                            baseDeliveryFee: Number(newGovFee),
                            active: true,
                            districts: districtsArr.length > 0 ? districtsArr : ['المركز الرئيسي'],
                          });
                          setShowAddGovModal(false);
                          setNewGovName('');
                          setNewGovCode('');
                          setLocActionStatus(`تمت إضافة محافظة ${newGovName} بنجاح.`);
                        } catch (err) {
                          setLocActionError(err instanceof Error ? err.message : 'تعذر إضافة المحافظة.');
                        }
                      }
                    }}
                    className="px-5 py-2 bg-[#0E7C5B] text-white font-bold rounded-lg hover:bg-[#0B6449] cursor-pointer"
                  >
                    حفظ وإضافة المحافظة
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 7: Security Controls, Support Chat & Audit Log */}
      {tab === 'security' && canSecurity && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4">
              <h2 className="text-base font-bold text-[#121619]">
                خيارات الأمان والتحكم والضمان المالي
              </h2>
              <div className="space-y-3 text-sm">
                <label className="flex items-center justify-between p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg cursor-pointer">
                  <div>
                    <div className="font-semibold text-[#121619]">
                      إلزامية التحقق عبر كود الواتساب (WhatsApp OTP)
                    </div>
                    <div className="text-xs text-[#4B5563]">
                      يمنع تسجيل أي عميل أو سائق أو تاجر أو مهني قبل تأكيد الرقم
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.requireWhatsappOtp}
                    onChange={(e) =>
                      onSaveConfig({ requireWhatsappOtp: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                </label>

                <label className="flex items-center justify-between p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg cursor-pointer">
                  <div>
                    <div className="font-semibold text-[#121619]">
                      إلزامية موافقة الإدارة على الحسابات الجديدة من لوحة التحكم
                    </div>
                    <div className="text-xs text-[#4B5563]">
                      تُوضع الحسابات المسجلة حديثاً قيد الانتظار حتى اعتمادها وتحديد صلاحياتها
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.requireAdminApprovalForAll !== false}
                    onChange={(e) =>
                      onSaveConfig({ requireAdminApprovalForAll: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                </label>

                <label className="flex items-center justify-between p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg cursor-pointer">
                  <div>
                    <div className="font-semibold text-[#121619]">
                      حجز مبالغ المحافظ في الضمان التلقائي (Escrow)
                    </div>
                    <div className="text-xs text-[#4B5563]">
                      تجميد التحويلات الإلكترونية لحين تأكيد التسليم الفعلي
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.escrowAutoHold}
                    onChange={(e) =>
                      onSaveConfig({ escrowAutoHold: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                </label>
              </div>
            </div>

            {otpProviderInfo && (
              <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#121619]">
                    حالة بوابات التحقق المجانية (Free OTP Channels)
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                        otpProviderInfo.whatsappAutoEnabled
                          ? 'bg-[#0E7C5B]/10 text-[#0E7C5B]'
                          : 'bg-[#B4741E]/10 text-[#B4741E]'
                      }`}
                    >
                      {otpProviderInfo.whatsappAutoEnabled
                        ? 'إرسال واتساب تلقائي مفعّل'
                        : 'تحقق عبر الرابط المباشر / كود الإدارة'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowOtpGatewayForm((v) => !v)}
                      className="px-2.5 py-1 text-[11px] font-semibold border border-[#D1CEC5] bg-[#F7F6F2] rounded-lg hover:border-[#0E7C5B] cursor-pointer"
                    >
                      {showOtpGatewayForm ? 'إخفاء الربط التلقائي' : 'ربط بوابة إرسال تلقائي'}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg">
                    <div className="text-[#4B5563]">قناة واتساب النشطة</div>
                    <div className="font-bold text-[#121619] mt-0.5">
                      {otpProviderInfo.providerLabelAr}
                    </div>
                  </div>
                  <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg">
                    <div className="text-[#4B5563]">بوت تيليجرام المجاني</div>
                    <div className="font-bold text-[#121619] mt-0.5">
                      {otpProviderInfo.telegramEnabled
                        ? `مفعّل (@${otpProviderInfo.telegramBotUsername})`
                        : 'غير مربوط بعد'}
                    </div>
                  </div>
                  <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg">
                    <div className="text-[#4B5563]">رسائل SMS المجانية (Firebase)</div>
                    <div className="font-bold text-[#0E7C5B] mt-0.5">
                      {otpProviderInfo.firebasePhoneEnabled
                        ? 'مفعّل ومدعوم'
                        : 'غير مهيأ'}
                    </div>
                  </div>
                </div>

                {showOtpGatewayForm && (
                  <form
                    onSubmit={handleSaveOtpGatewaySettings}
                    className="p-3.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-3 text-xs"
                  >
                    <div className="font-bold text-[#121619]">
                      إعداد الإرسال التلقائي المجاني لرموز التفعيل (تُحفظ بأمان على الخادم)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="adm-gw-textmebot"
                          className="block text-[11px] font-semibold mb-1"
                        >
                          TextMeBot API Key {otpSettingsSummary?.hasTextMeBotKey ? '(مضبوط ✓)' : ''}
                        </label>
                        <input
                          id="adm-gw-textmebot"
                          type="password"
                          value={gwTextMeBotKey}
                          onChange={(e) => setGwTextMeBotKey(e.target.value)}
                          placeholder={
                            otpSettingsSummary?.hasTextMeBotKey
                              ? 'اتركه فارغاً للإبقاء على المفتاح الحالي'
                              : 'أدخل مفتاح TextMeBot المجاني'
                          }
                          className="w-full px-3 py-2 bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="adm-gw-callmebot"
                          className="block text-[11px] font-semibold mb-1"
                        >
                          CallMeBot API Key {otpSettingsSummary?.hasCallMeBotKey ? '(مضبوط ✓)' : ''}
                        </label>
                        <input
                          id="adm-gw-callmebot"
                          type="password"
                          value={gwCallMeBotKey}
                          onChange={(e) => setGwCallMeBotKey(e.target.value)}
                          placeholder={
                            otpSettingsSummary?.hasCallMeBotKey
                              ? 'اتركه فارغاً للإبقاء على المفتاح الحالي'
                              : 'أدخل مفتاح CallMeBot المجاني'
                          }
                          className="w-full px-3 py-2 bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="adm-gw-waha-url"
                          className="block text-[11px] font-semibold mb-1"
                        >
                          رابط بوابة WAHA / Evolution API
                        </label>
                        <input
                          id="adm-gw-waha-url"
                          type="url"
                          value={gwFreeUrl}
                          onChange={(e) => setGwFreeUrl(e.target.value)}
                          placeholder="https://your-waha.example.com"
                          className="w-full px-3 py-2 bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="adm-gw-waha-key"
                          className="block text-[11px] font-semibold mb-1"
                        >
                          مفتاح بوابة WAHA {otpSettingsSummary?.hasFreeGatewayKey ? '(مضبوط ✓)' : '(اختياري)'}
                        </label>
                        <input
                          id="adm-gw-waha-key"
                          type="password"
                          value={gwFreeKey}
                          onChange={(e) => setGwFreeKey(e.target.value)}
                          placeholder="API Key"
                          className="w-full px-3 py-2 bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="adm-gw-tg-user"
                          className="block text-[11px] font-semibold mb-1"
                        >
                          معرف بوت تيليجرام (بدون @)
                        </label>
                        <input
                          id="adm-gw-tg-user"
                          type="text"
                          value={gwTelegramUsername}
                          onChange={(e) => setGwTelegramUsername(e.target.value)}
                          placeholder="KanzYemenOtpBot"
                          className="w-full px-3 py-2 bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="adm-gw-tg-token"
                          className="block text-[11px] font-semibold mb-1"
                        >
                          Telegram Bot Token {otpSettingsSummary?.hasTelegramBotToken ? '(مضبوط ✓)' : ''}
                        </label>
                        <input
                          id="adm-gw-tg-token"
                          type="password"
                          value={gwTelegramToken}
                          onChange={(e) => setGwTelegramToken(e.target.value)}
                          placeholder={
                            otpSettingsSummary?.hasTelegramBotToken
                              ? 'اتركه فارغاً للإبقاء على التوكن الحالي'
                              : '123456:ABC-DEF...'
                          }
                          className="w-full px-3 py-2 bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="submit"
                        disabled={savingOtpSettings}
                        className="px-4 py-2 bg-[#0E7C5B] text-white font-semibold rounded-lg hover:bg-[#0B6449] cursor-pointer"
                      >
                        {savingOtpSettings ? 'جاري الحفظ...' : 'حفظ وتفعيل البوابة'}
                      </button>
                    </div>
                  </form>
                )}

                <p className="text-[11px] text-[#4B5563]">
                  عند عدم ربط بوابة آلية، يمكنك من الطابور بالأسفل إصدار كود التفعيل (6 أرقام) وإرساله عبر واتساب للمستخدم بضغطة واحدة أو اعتماد رقمه فوراً.
                </p>
              </div>
            )}

            <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#121619]">
                    بريد التحقق عبر واتساب المباشر ({otpQueue.length})
                  </h3>
                  <p className="text-xs text-[#4B5563]">
                    استلام طلبات التسجيل واستعادة كلمة المرور وإصدار كود التفعيل (6 أرقام) عبر واتساب أو اعتماد الرقم فوراً
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadOtpQueue(false)}
                  disabled={otpQueueLoading}
                  className="px-3 py-1.5 text-xs font-semibold border border-[#D1CEC5] bg-[#F7F6F2] rounded-lg hover:border-[#0E7C5B] cursor-pointer"
                >
                  {otpQueueLoading ? 'جاري التحديث...' : 'تحديث الطابور'}
                </button>
              </div>

              {otpQueue.length === 0 ? (
                <div className="py-5 text-center text-xs text-[#6B7280] bg-[#F7F6F2] rounded-lg border border-[#E2DFD7]">
                  لا توجد طلبات تحقق واتساب معلقة حالياً.
                </div>
              ) : (
                <div className="divide-y divide-[#E2DFD7] max-h-96 overflow-y-auto">
                  {otpQueue.map((item) => {
                    const issued = issuedOtpByPhone[item.phone];
                    return (
                      <div
                        key={`${item.phone}-${item.challengeId}`}
                        className="py-3 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-[#121619]">
                              {item.name}
                            </span>{' '}
                            ·{' '}
                            <span className="font-mono-num text-[#4B5563]">
                              {item.phone}
                            </span>{' '}
                            ·{' '}
                            <span className="text-[#0E7C5B] font-semibold">
                              {item.purpose === 'reset'
                                ? 'استعادة كلمة المرور'
                                : item.purpose === 'login'
                                  ? 'تسجيل دخول'
                                  : `تسجيل (${ROLE_LABELS[item.role]})`}
                            </span>
                          </div>
                          <span className="font-mono-num px-2 py-0.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded text-[11px]">
                            مرجع التحدي: {item.challengeId}
                          </span>
                        </div>

                        {issued && !item.verified && (
                          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 rounded-lg">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-semibold text-[#0B6449]">
                                كود التفعيل الصادر:
                              </span>
                              <span className="font-mono-num text-sm font-bold tracking-widest text-[#121619] bg-white px-2.5 py-0.5 rounded border border-[#0E7C5B]/30">
                                {issued.code}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                    void navigator.clipboard.writeText(issued.code);
                                    setStatusNote(`تم نسخ الكود ${issued.code}`);
                                  }
                                }}
                                aria-label="نسخ كود التفعيل"
                                className="p-1 text-[#0B6449] hover:bg-white rounded cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <a
                              href={issued.replyUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#0E7C5B] text-white font-semibold rounded-lg hover:bg-[#0B6449]"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>إرسال الكود للمستخدم عبر واتساب ←</span>
                            </a>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-[11px]">
                            {item.verified ? (
                              <span className="font-bold text-[#0E7C5B]">
                                ✓ تم التأكيد والاعتماد
                              </span>
                            ) : item.whatsappMessageDispatched ? (
                              <span className="font-semibold text-[#0E7C5B]">
                                ✓ جاهز لإرسال الكود أو الاعتماد المباشر
                              </span>
                            ) : (
                              <span className="text-[#B4741E] font-medium">
                                بانتظار رسالة المستخدم أو إصدار الكود من الإدارة
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {!item.verified && (
                              <button
                                type="button"
                                disabled={issuingOtpPhone === item.phone}
                                onClick={() =>
                                  void handleIssueAdminOtpCode(item.phone)
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#F7F6F2] border border-[#0E7C5B]/40 text-[#0E7C5B] font-semibold rounded-lg hover:bg-[#0E7C5B]/10 cursor-pointer"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                <span>
                                  {issuingOtpPhone === item.phone
                                    ? 'جاري الإصدار...'
                                    : 'إصدار كود (6 أرقام)'}
                                </span>
                              </button>
                            )}
                            <a
                              href={item.replyWhatsappUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#F7F6F2] border border-[#D1CEC5] text-[#121619] font-semibold rounded-lg hover:border-[#0E7C5B]"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>مراسلة واتساب</span>
                            </a>
                            {!item.verified && onConfirmWhatsappOtp && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onConfirmWhatsappOtp(item.phone);
                                  setStatusNote(
                                    `تم تأكيد وتوثيق الرقم ${item.phone} (${item.challengeId}) فوراً.`
                                  );
                                  await loadOtpQueue();
                                }}
                                className="px-3 py-1.5 bg-[#0E7C5B] text-white font-semibold rounded-lg hover:bg-[#0B6449] cursor-pointer"
                              >
                                اعتماد وتوثيق الرقم فوراً ✓
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-3">
              <h3 className="text-base font-bold text-[#121619]">
                سجل المراقبة والأمان (Audit Log)
              </h3>
              <div className="divide-y divide-[#E2DFD7] max-h-72 overflow-y-auto text-xs">
                {auditLogs.map((log) => (
                  <div key={log.id} className="py-2.5 space-y-0.5">
                    <div
                      className={`font-semibold ${
                        log.severity === 'critical'
                          ? 'text-red-700'
                          : 'text-[#121619]'
                      }`}
                    >
                      {log.action}
                    </div>
                    <div className="text-[#4B5563]">
                      بواسطة: {log.actorName} · الهدف: {log.target}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white border border-[#E2DFD7] rounded-xl p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
                <h2 className="text-base font-bold text-[#121619]">
                  مركز الدردشة والرد الإداري المباشر
                </h2>
                <a
                  href={`https://wa.me/${config.supportWhatsappNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E7C5B] hover:underline"
                >
                  <MessageCircle className="w-4 h-4" />
                  واتساب {config.supportWhatsappNumber}
                </a>
              </div>

              <div className="space-y-2.5 max-h-80 overflow-y-auto bg-[#F7F6F2] p-3 rounded-lg border border-[#E2DFD7]">
                {chatMessages.map((m) => (
                  <div
                    key={m.id}
                    className="p-2.5 bg-white border border-[#E2DFD7] rounded-lg text-xs"
                  >
                    <div className="font-semibold text-[#121619]">
                      {m.senderName} ({m.orderId})
                    </div>
                    <div className="text-[#4B5563] mt-0.5">{m.text}</div>
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={handleAdminReply} className="space-y-2">
              <div className="flex gap-2">
                <label htmlFor="admin-chat-order" className="sr-only">
                  اختر محادثة الطلب
                </label>
                <select
                  id="admin-chat-order"
                  value={replyOrderId}
                  onChange={(e) => setReplyOrderId(e.target.value)}
                  className="px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                >
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.trackingCode}
                    </option>
                  ))}
                  <option value="support-general">دعم عام</option>
                </select>
                <label htmlFor="admin-chat-text" className="sr-only">
                  نص رد الإدارة
                </label>
                <input
                  id="admin-chat-text"
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="أرسل توجيهاً إدارياً للعميل أو السائق..."
                  className="flex-1 px-3 py-2 text-xs bg-white border border-[#D1CEC5] rounded-lg"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0E7C5B] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  رد
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB: Live Operations Center */}
      {tab === 'live_ops' && (
        <Suspense fallback={<AdminPanelFallback />}>
          <LazyLiveOperationsPanel
            users={users}
            stores={stores}
            orders={orders}
            transportRequests={directTransportRequests}
            transportBids={transportBids}
            driverWallets={driverWallets}
            governorates={governorates}
            onInspectOrder={onInspectOrder}
            onNavigateSection={onNavigateSection}
            onNavigateAdminTab={(nextTab) => setTab(nextTab)}
          />
        </Suspense>
      )}

      {/* TAB: Dispute Resolution Hub */}
      {tab === 'disputes' && (canFinance || canSecurity) && (
        <Suspense fallback={<AdminPanelFallback />}>
          <LazyDisputeResolutionHub
            orders={orders}
            chatMessages={chatMessages}
            onResolveDispute={async (orderId, resolution, note) => {
              if (onResolveOrderDispute) {
                await onResolveOrderDispute(orderId, resolution, note);
              }
            }}
            onOpenTracking={onInspectOrder}
          />
        </Suspense>
      )}

      {/* TAB: Payment Methods Manager, Tax & Financial Reports */}
      {tab === 'payment_methods' && (canFinance || canCommissions) && (
        <Suspense fallback={<AdminPanelFallback />}>
          <LazyPaymentMethodsManagerPanel
            config={config}
            orders={orders}
            transactions={transactions}
            onCreateMethod={async (method) => {
              if (onCreatePaymentMethod) {
                await onCreatePaymentMethod(method);
              }
            }}
            onUpdateMethod={async (id, patch) => {
              if (onUpdatePaymentMethod) {
                await onUpdatePaymentMethod(id, patch);
              }
            }}
            onDeleteMethod={async (id) => {
              if (onDeletePaymentMethod) {
                await onDeletePaymentMethod(id);
              }
            }}
            onSaveTaxVat={async (taxVatPercent) => {
              await onSaveConfig({ taxVatPercent });
            }}
            onExportPdfReport={() =>
              setExportSpec(
                buildAdminPlatformReportPdfSpec(
                  orders,
                  filteredTransactions,
                  config,
                  'تقرير الأرباح والضرائب وطرق الدفع'
                )
              )
            }
          />
        </Suspense>
      )}

      {/* TAB: Full Site Content, Marketplace Styles, Banners & Interface Controls */}
      {(tab === 'content' || tab === 'marketplace_styles') && canManageSiteContent && (
        <Suspense fallback={<AdminPanelFallback />}>
          <LazySiteContentManagerPanel
            config={config}
            initialSubTab={
              tab === 'marketplace_styles' ? 'marketplace_styles' : 'brand'
            }
            onSaveSiteContent={async (siteContent) => {
              await onSaveConfig({ siteContent });
            }}
            onPreviewStorefront={onPreviewStorefront}
          />
        </Suspense>
      )}

      {/* TAB: Hero Slider, Coupons, Daily Missions, Ads, Video Reels & Flash Banner Studio */}
      {tab === 'marketing_studio' &&
        (canManageSiteContent || hasPermission(currentUser, 'manage_ai_settings')) && (
          <Suspense fallback={<AdminPanelFallback />}>
            <LazyStorefrontMarketingStudio
              config={config}
              onSaveConfig={onSaveConfig}
              onPreviewStorefront={onPreviewStorefront}
            />
          </Suspense>
        )}

      {/* TAB: AI Yemeni Voice & Persona Control */}
      {tab === 'ai_voice' && (
        <Suspense fallback={<AdminPanelFallback />}>
          <LazyAiVoiceControlPanel
            settings={config.aiAssistantSettings}
            onSaveSettings={async (aiAssistantSettings) => {
              await onSaveConfig({ aiAssistantSettings });
            }}
          />
        </Suspense>
      )}

      {/* TAB: Separate Per-Interface AI Libraries & Private Model Control */}
      {tab === 'ai_libraries' && (
        <Suspense fallback={<AdminPanelFallback />}>
          <LazyPrivateAiLibrariesPanel />
        </Suspense>
      )}

      {/* TAB 8: Database Engine, File Path, Storage, Firestore & Backup/Restore Control */}
      {tab === 'database' && (
        <Suspense fallback={<AdminPanelFallback />}>
          <LazyDatabaseControlPanel
            currentUser={currentUser}
            onRefreshAppState={() => window.location.reload()}
          />
        </Suspense>
      )}

      {/* TAB: VsCodroid Direct Sync & Pull Updates */}
      {tab === 'vscodroid_sync' && hasPermission(currentUser, 'admin_dashboard') && (
        <Suspense fallback={<AdminPanelFallback />}>
          <LazyVsCodroidSyncPanel
            currentUser={currentUser}
            onRefreshAppState={() => window.location.reload()}
          />
        </Suspense>
      )}

      {/* TAB: Financial Reconciliation & Escrow Settlement Batches */}
      {tab === 'reconciliation' && (canFinance || hasPermission(currentUser, 'admin_dashboard')) && (
        <Suspense fallback={<AdminPanelFallback />}>
          <LazyFinancialReconciliationPanel />
        </Suspense>
      )}

      {/* TAB: Live Engagement Analytics & Conversion Funnel */}
      {tab === 'engagement' && hasPermission(currentUser, 'admin_dashboard') && (
        <Suspense fallback={<AdminPanelFallback />}>
          <LazyEngagementAnalyticsPanel />
        </Suspense>
      )}

      {/* TAB: Unified Content Safety & Anti-Spam Moderation */}
      {tab === 'moderation' && (hasPermission(currentUser, 'admin_dashboard') || canCatalog || canSecurity) && (
        <Suspense fallback={<AdminPanelFallback />}>
          <LazyContentModerationPanel
            products={products}
            harajListings={harajListings}
            realEstateAds={realEstateAds}
            contentReports={contentReports}
            settings={config.moderationSettings}
            onModerateItem={async (targetType, targetId, payload) => {
              if (onModerateContentItem) {
                await onModerateContentItem(targetType, targetId, payload);
              }
            }}
            onResolveReport={async (reportId, payload) => {
              if (onResolveContentReport) {
                await onResolveContentReport(reportId, payload);
              }
            }}
            onSaveSettings={async (next) => {
              if (onSaveModerationSettings) {
                await onSaveModerationSettings(next);
              } else {
                await onSaveConfig({ moderationSettings: next });
              }
            }}
          />
        </Suspense>
      )}

      {/* TAB: Healthcare Facilities, Appointments, Jobs & Applications */}
      {tab === 'community_hub' &&
        (hasPermission(currentUser, 'admin_dashboard') || canCatalog) && (
          <Suspense fallback={<AdminPanelFallback />}>
            <LazyAdminCommunityHubPanel />
          </Suspense>
        )}

      {/* TAB: Development Notes recorded via Kanz Live or Admin Dashboard */}
      {tab === 'dev_notes' &&
        (currentUser?.role === 'admin' ||
          currentUser?.role === 'staff' ||
          hasPermission(currentUser, 'admin_dashboard')) && (
          <Suspense fallback={<AdminPanelFallback />}>
            <LazyDevNotesPanel
              activeAdminTab={tab}
              onNavigateAdminTab={(tabId) => {
                if (availableTabs.some((t) => t.id === tabId)) {
                  setTab(tabId as AdminTab);
                }
              }}
              onNavigateSection={onNavigateSection}
            />
          </Suspense>
        )}

      {/* Full User & RBAC Permissions Editor Modal */}
      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تعديل بيانات وصلاحيات المستخدم"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingUser(null);
          }}
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div
            className={`w-full ${
              editUserModalMaximized ? 'max-w-6xl h-[92dvh]' : 'max-w-2xl max-h-[90dvh]'
            } bg-[#F7F6F2] border border-[#E2DFD7] rounded-2xl overflow-hidden flex flex-col transition-[max-width] duration-200`}
          >
            <div className="px-6 py-4 bg-white border-b border-[#E2DFD7] flex items-center justify-between gap-2 shrink-0">
              <div>
                <h2 className="text-base font-bold text-[#121619]">
                  تعديل الحساب والصلاحيات: {editingUser.name}
                </h2>
                <p className="text-xs text-[#4B5563]">
                  تعديل كامل للبيانات الشخصية، الدور، رصيد المحفظة، وصلاحيات النظام ({ALL_PERMISSIONS.length} صلاحية)
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditUserModalMaximized((v) => !v)}
                  className="p-2 rounded-lg hover:bg-[#F7F6F2] cursor-pointer text-[#4B5563]"
                  aria-label={editUserModalMaximized ? 'تصغير النافذة' : 'تكبير النافذة'}
                  title={editUserModalMaximized ? 'تصغير النافذة' : 'تكبير النافذة'}
                >
                  {editUserModalMaximized ? (
                    <Minimize2 className="w-4 h-4" />
                  ) : (
                    <Maximize2 className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingUser(null);
                    setEditUserModalMaximized(false);
                  }}
                  className="p-2 rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                  aria-label="إغلاق النافذة"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form
              onSubmit={handleSaveUserEdit}
              className="p-6 flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    الاسم الكامل
                  </label>
                  <input
                    type="text"
                    required
                    value={editUserName}
                    onChange={(e) => setEditUserName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    رقم الجوال
                  </label>
                  <input
                    type="tel"
                    required
                    value={editUserPhone}
                    onChange={(e) => setEditUserPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    اسم المستخدم (اختياري)
                  </label>
                  <input
                    type="text"
                    value={editUserUsername}
                    onChange={(e) => setEditUserUsername(e.target.value)}
                    placeholder="اسم المستخدم لتسجيل الدخول"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    تعيين كلمة مرور جديدة (اختياري)
                  </label>
                  <input
                    type="password"
                    value={editUserPassword}
                    onChange={(e) => setEditUserPassword(e.target.value)}
                    placeholder="اتركه فارغاً للإبقاء على الحالية"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    الدور في المنصة
                  </label>
                  <select
                    value={editUserRole}
                    onChange={(e) => {
                      const nextRole = e.target.value as UserRole;
                      setEditUserRole(nextRole);
                      setEditUserPermissions(
                        getDefaultPermissionsForRole(
                          nextRole,
                          config.roleEntryPermissions
                        )
                      );
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                  >
                    {ROLE_ORDER.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_CATALOG[r].labelAr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    حالة الحساب
                  </label>
                  <select
                    value={editUserStatus}
                    onChange={(e) =>
                      setEditUserStatus(
                        e.target.value as PlatformUser['accountStatus']
                      )
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                  >
                    <option value="active">نشط ومعتمد</option>
                    <option value="pending_approval">بانتظار الاعتماد</option>
                    <option value="suspended">موقوف مؤقتاً</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    المسمى الوظيفي (اختياري)
                  </label>
                  <input
                    type="text"
                    value={editUserTitle}
                    onChange={(e) => setEditUserTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    رصيد المحفظة داخل المنصة (ر.ي)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editUserBalance}
                    onChange={(e) => setEditUserBalance(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    المحافظة
                  </label>
                  <select
                    value={editUserGov}
                    onChange={(e) => {
                      const nextGov = e.target.value;
                      setEditUserGov(nextGov);
                      const gObj = governorates.find((g) => g.name === nextGov);
                      if (gObj?.districts[0]) {
                        setEditUserDistrict(gObj.districts[0]);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                  >
                    {governorates.map((g) => (
                      <option key={g.id} value={g.name}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    المديرية
                  </label>
                  <select
                    value={editUserDistrict}
                    onChange={(e) => setEditUserDistrict(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                  >
                    {editGovObj?.districts.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    المحفظة المفضلة
                  </label>
                  <select
                    value={editUserWallet}
                    onChange={(e) =>
                      setEditUserWallet(e.target.value as WalletProvider)
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                  >
                    {(Object.keys(WALLET_LABELS) as WalletProvider[]).map(
                      (wp) => (
                        <option key={wp} value={wp}>
                          {WALLET_LABELS[wp]}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    رقم حساب المحفظة
                  </label>
                  <input
                    type="text"
                    value={editUserWalletNum}
                    onChange={(e) => setEditUserWalletNum(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                  />
                </div>
              </div>

              {editingUser.role === 'merchant' &&
                (editingUser.storeName ||
                  editingUser.storeCategory ||
                  editingUser.commercialRegisterNumber ||
                  editingUser.workingHours ||
                  editingUser.storeDescription) && (
                  <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-2 text-xs">
                    <div className="font-bold text-[#121619] border-b border-[#E2DFD7] pb-2">
                      بيانات المتجر والنشاط التجاري
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <span className="text-[#4B5563]">اسم المتجر: </span>
                        <strong>{editingUser.storeName || 'غير محدد'}</strong>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">التصنيف: </span>
                        <strong>{editingUser.storeCategory || 'غير محدد'}</strong>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">رقم السجل التجاري: </span>
                        <strong className="font-mono-num">
                          {editingUser.commercialRegisterNumber || 'غير مدخل'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">أوقات العمل: </span>
                        <strong>{editingUser.workingHours || 'غير محدد'}</strong>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">خدمة توصيل ذاتي: </span>
                        <strong>
                          {editingUser.storeDeliveryAvailable === false ? 'لا' : 'نعم'}
                        </strong>
                      </div>
                      {editingUser.savedAddress && (
                        <div>
                          <span className="text-[#4B5563]">العنوان: </span>
                          <strong>{editingUser.savedAddress}</strong>
                        </div>
                      )}
                    </div>
                    {editingUser.storeDescription && (
                      <p className="text-[#374151] pt-1">{editingUser.storeDescription}</p>
                    )}
                  </div>
                )}

              {editingUser.role === 'craftsman' &&
                (editingUser.craftSpecialty ||
                  editingUser.workshopName ||
                  editingUser.nationalIdNumber ||
                  editingUser.craftBio) && (
                  <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-2 text-xs">
                    <div className="font-bold text-[#121619] border-b border-[#E2DFD7] pb-2">
                      بيانات الحرفي والورشة والخبرة
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <span className="text-[#4B5563]">التخصص المهني: </span>
                        <strong>{editingUser.craftSpecialty || 'غير محدد'}</strong>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">اسم الورشة: </span>
                        <strong>{editingUser.workshopName || 'فردي'}</strong>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">سنوات الخبرة: </span>
                        <strong className="font-mono-num">
                          {editingUser.craftExperienceYears ?? 'غير محدد'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">ضمان العمل (أيام): </span>
                        <strong className="font-mono-num">
                          {editingUser.craftWarrantyDays ?? 'غير محدد'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">أوقات العمل: </span>
                        <strong>{editingUser.craftWorkingHours || 'غير محدد'}</strong>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">رقم البطاقة: </span>
                        <strong className="font-mono-num">
                          {editingUser.nationalIdNumber || 'غير مدخل'}
                        </strong>
                      </div>
                    </div>
                    {editingUser.craftBio && (
                      <p className="text-[#374151] pt-1">{editingUser.craftBio}</p>
                    )}
                  </div>
                )}

              {(editingUser.role === 'driver' ||
                editingUser.nationalIdPhoto ||
                editingUser.vehicleDocsPhoto) && (
                <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-3">
                  <div className="text-xs font-bold text-[#121619] border-b border-[#E2DFD7] pb-2">
                    بيانات ووثائق {editingUser.role === 'driver' ? 'السائق والمركبة' : 'الهوية المرفقة'}
                  </div>
                  {editingUser.role === 'driver' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-[#4B5563]">نوع المركبة: </span>
                        <strong>{editingUser.vehicleType || 'غير محدد'}</strong>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">رقم اللوحة: </span>
                        <strong className="font-mono-num">
                          {editingUser.vehiclePlateNumber || 'غير مدخل'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">رقم البطاقة الشخصية: </span>
                        <strong className="font-mono-num">
                          {editingUser.nationalIdNumber || 'غير مدخل'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#4B5563]">رخصة القيادة: </span>
                        <strong className="font-mono-num">
                          {editingUser.drivingLicenseNumber || 'غير مدخل'}
                        </strong>
                      </div>
                      {editingUser.vehicleModel && (
                        <div>
                          <span className="text-[#4B5563]">الموديل واللون: </span>
                          <strong>{editingUser.vehicleModel}</strong>
                        </div>
                      )}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg p-2.5 space-y-2">
                      <div className="text-xs font-semibold text-[#121619]">
                        صورة البطاقة الشخصية
                      </div>
                      {editingUser.nationalIdPhoto ? (
                        <button
                          type="button"
                          onClick={() =>
                            setInspectedDocImage({
                              title: `صورة البطاقة الشخصية - ${editingUser.name}`,
                              src: editingUser.nationalIdPhoto!,
                            })
                          }
                          className="w-full cursor-pointer text-right space-y-1.5"
                        >
                          <img
                            src={editingUser.nationalIdPhoto}
                            alt={`البطاقة الشخصية لـ ${editingUser.name}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-28 object-cover rounded border border-[#D1CEC5]"
                          />
                          <span className="block text-[11px] font-semibold text-[#0E7C5B]">
                            اضغط لتكبير الصورة
                          </span>
                        </button>
                      ) : (
                        <div className="text-xs text-[#4B5563] py-3">
                          لم يتم إرفاق صورة البطاقة الشخصية
                        </div>
                      )}
                    </div>

                    <div className="bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg p-2.5 space-y-2">
                      <div className="text-xs font-semibold text-[#121619]">
                        صورة أوراق المركبة
                      </div>
                      {editingUser.vehicleDocsPhoto ? (
                        <button
                          type="button"
                          onClick={() =>
                            setInspectedDocImage({
                              title: `صورة أوراق المركبة - ${editingUser.name}`,
                              src: editingUser.vehicleDocsPhoto!,
                            })
                          }
                          className="w-full cursor-pointer text-right space-y-1.5"
                        >
                          <img
                            src={editingUser.vehicleDocsPhoto}
                            alt={`أوراق المركبة لـ ${editingUser.name}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-28 object-cover rounded border border-[#D1CEC5]"
                          />
                          <span className="block text-[11px] font-semibold text-[#0E7C5B]">
                            اضغط لتكبير الصورة
                          </span>
                        </button>
                      ) : (
                        <div className="text-xs text-[#4B5563] py-3">
                          لم يتم إرفاق صورة أوراق المركبة
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {(isMedicalRole(editingUser.role) ||
                editingUser.medicalEntityName ||
                editingUser.medicalLicenseNumber) && (
                <div className="bg-white border border-[#0E7C5B]/30 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DFD7] pb-2">
                    <span className="text-xs font-bold text-[#0B6449]">
                      بيانات الترخيص والوثائق القانونية للمنشأة الطبية
                    </span>
                    {editingUser.medicalSubscriptionStatus && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#0E7C5B]/10 text-[#0B6449]">
                        {MEDICAL_SUBSCRIPTION_STATUS_LABELS[editingUser.medicalSubscriptionStatus]}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[#4B5563]">اسم المنشأة: </span>
                      <strong>{editingUser.medicalEntityName || editingUser.name}</strong>
                    </div>
                    <div>
                      <span className="text-[#4B5563]">رقم الترخيص: </span>
                      <strong className="font-mono-num">
                        {editingUser.medicalLicenseNumber || 'غير مدخل'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#4B5563]">المدير الطبي / المسؤول: </span>
                      <strong>{editingUser.medicalDirectorName || 'غير محدد'}</strong>
                    </div>
                    <div>
                      <span className="text-[#4B5563]">انتهاء الترخيص: </span>
                      <strong className="font-mono-num">
                        {editingUser.medicalLicenseExpiry || 'غير محدد'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#4B5563]">هاتف المنشأة / الطوارئ: </span>
                      <strong className="font-mono-num">
                        {editingUser.medicalEntityPhone || 'غير مدخل'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#4B5563]">السجل التجاري: </span>
                      <strong className="font-mono-num">
                        {editingUser.medicalCommercialRegisterNumber || 'غير مدخل'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#4B5563]">الرقم الضريبي: </span>
                      <strong className="font-mono-num">
                        {editingUser.medicalTaxNumber || 'غير مدخل'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#4B5563]">أوقات الدوام: </span>
                      <strong>
                        {editingUser.medicalWorkingHours || 'غير محدد'}
                        {editingUser.medicalHasEmergency24h ? ' (طوارئ 24 ساعة)' : ''}
                      </strong>
                    </div>
                    {editingUser.medicalSpecialties && (
                      <div className="sm:col-span-2">
                        <span className="text-[#4B5563]">التخصصات / الأقسام: </span>
                        <strong>{editingUser.medicalSpecialties}</strong>
                      </div>
                    )}
                  </div>

                  {isMedicalRole(editingUser.role) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {getMedicalDocRequirements(editingUser.role).map((reqDoc) => {
                        const docVal = editingUser.medicalDocs?.[reqDoc.key];
                        const isPdf = Boolean(docVal?.startsWith('data:application/pdf'));
                        return (
                          <div
                            key={reqDoc.key}
                            className="bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg p-2.5 space-y-1.5"
                          >
                            <div className="text-[11px] font-semibold text-[#121619]">
                              {reqDoc.label}
                            </div>
                            {docVal ? (
                              isPdf ? (
                                <span className="text-[11px] font-semibold text-[#0B6449]">
                                  مستند PDF مرفق وموثق
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInspectedDocImage({
                                      title: `${reqDoc.label} - ${editingUser.name}`,
                                      src: docVal,
                                    })
                                  }
                                  className="w-full text-right cursor-pointer space-y-1"
                                >
                                  <img
                                    src={docVal}
                                    alt={reqDoc.label}
                                    className="w-full h-24 object-cover rounded border border-[#D1CEC5]"
                                  />
                                  <span className="block text-[11px] font-semibold text-[#0E7C5B]">
                                    اضغط لتكبير الوثيقة
                                  </span>
                                </button>
                              )
                            ) : (
                              <div className="text-[11px] text-[#6B7280]">غير مرفق</div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DFD7] pb-2">
                  <span className="text-xs font-bold text-[#121619]">
                    مصفوفة الصلاحيات الفردية (RBAC) — {editUserPermissions.length} صلاحية مفعلة
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditUserPermissions(
                        getDefaultPermissionsForRole(
                          editUserRole,
                          config.roleEntryPermissions
                        )
                      )
                    }
                    className="text-xs font-semibold text-[#0E7C5B] hover:underline cursor-pointer"
                  >
                    استعادة الصلاحيات المعتمدة لدور ({ROLE_LABELS[editUserRole]})
                  </button>
                </div>

                <div className="space-y-3">
                  {PERMISSION_GROUPS.map((grp) => (
                    <div key={grp.id} className="space-y-1.5">
                      <div className="text-[11px] font-bold text-[#0B6449]">
                        {grp.labelAr}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {grp.permissions.map((perm) => (
                          <label
                            key={perm}
                            title={PERMISSION_DESCRIPTIONS[perm]}
                            className="flex items-center gap-2 text-xs text-[#121619] p-1.5 rounded bg-[#F7F6F2] hover:bg-[#EEECE6] cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={editUserPermissions.includes(perm)}
                              onChange={() => toggleEditUserPermission(perm)}
                              className="w-3.5 h-3.5 accent-[#0E7C5B]"
                            />
                            <span>{ALL_PERMISSION_LABELS[perm]}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {errorNote && (
                <div
                  role="alert"
                  className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-lg"
                >
                  {errorNote}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 text-xs font-semibold border border-[#D1CEC5] bg-white rounded-lg cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] cursor-pointer"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ البيانات والصلاحيات'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Enlarged Driver Document Photo Modal */}
      {inspectedDocImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={inspectedDocImage.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectedDocImage(null);
          }}
          className="fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl bg-white border border-[#E2DFD7] rounded-2xl max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2DFD7] flex items-center justify-between gap-3 shrink-0">
              <h3 className="text-sm font-bold text-[#121619]">
                {inspectedDocImage.title}
              </h3>
              <button
                type="button"
                onClick={() => setInspectedDocImage(null)}
                aria-label="إغلاق معاينة الوثيقة"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-[#F7F6F2] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-[#0F1419] flex items-center justify-center flex-1 min-h-0 overflow-auto">
              <img
                src={inspectedDocImage.src}
                alt={inspectedDocImage.title}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[68vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
      {exportSpec && (
        <Suspense fallback={null}>
          <LazyDocumentExportModal
            spec={exportSpec}
            onClose={() => setExportSpec(null)}
          />
        </Suspense>
      )}
        </div>
      </div>
    </div>
  );
};
