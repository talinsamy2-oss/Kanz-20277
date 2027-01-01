export type UserRole =
  | 'customer'
  | 'driver'
  | 'merchant'
  | 'craftsman'
  | 'hospital'
  | 'clinic'
  | 'pharmacy'
  | 'medical_wholesaler'
  | 'doctor'
  | 'staff'
  | 'admin';

export type PlatformSectionId =
  | 'storefront'
  | 'transport'
  | 'haraj'
  | 'real_estate'
  | 'healthcare'
  | 'jobs'
  | 'tracking'
  | 'driver'
  | 'merchant'
  | 'business'
  | 'craftsman'
  | 'medical'
  | 'doctor'
  | 'admin';

export type PermissionKey =
  | 'view_storefront'
  | 'place_orders'
  | 'track_orders'
  | 'driver_portal'
  | 'merchant_portal'
  | 'business_erp'
  | 'craftsman_portal'
  | 'medical_portal'
  | 'doctor_portal'
  | 'healthcare_directory'
  | 'jobs_board'
  | 'jobs_post'
  | 'admin_dashboard'
  | 'manage_commissions'
  | 'manage_staff_rbac'
  | 'approve_accounts'
  | 'manage_finance_wallets'
  | 'manage_locations'
  | 'manage_catalog'
  | 'manage_merchant_categories'
  | 'manage_moderation'
  | 'manage_ai_settings'
  | 'manage_security'
  | 'edit_own_profile'
  | 'edit_any_user'
  | 'direct_transport'
  | 'haraj_market'
  | 'real_estate_market';

export type WalletProvider =
  | 'jaib'
  | 'onecash'
  | 'floosak'
  | 'jawali'
  | 'sabacash'
  | 'kuraimi'
  | 'beees'
  | 'mobile_money'
  | 'cod'
  | (string & {});

export type SupportedCurrencyCode = 'YER' | 'SAR' | 'USD' | 'AED';

export interface CurrencyConfig {
  baseCurrency: 'YER';
  defaultDisplayCurrency: SupportedCurrencyCode;
  enabledCurrencies: SupportedCurrencyCode[];
  ratesToBaseYer: Record<SupportedCurrencyCode, number>;
  updatedAt?: string;
}

export type ReviewTargetType = 'store' | 'product';

export interface QuickReview {
  id: string;
  targetType: ReviewTargetType;
  targetId: string;
  storeId: string;
  authorId: string;
  authorName: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
  updatedAt?: string;
}

export type StorageRequestType =
  | 'restock'
  | 'warehouse_allocation'
  | 'transfer'
  | 'warehouse_transfer'
  | 'shelf_allocation';

export type StorageRequestStatus =
  | 'pending'
  | 'assigned'
  | 'approved'
  | 'fulfilled'
  | 'rejected';

export type StorageRequestPriority = 'normal' | 'urgent';

export interface StorageRequest {
  id: string;
  requestNumber?: string;
  storeId: string;
  storeName: string;
  productId: string;
  productTitle: string;
  requestedQty: number;
  approvedQty?: number;
  currentStockAtRequest?: number;
  requestType: StorageRequestType;
  priority: StorageRequestPriority;
  warehouseZone?: string;
  assignedToUserId?: string;
  assignedToName?: string;
  status: StorageRequestStatus;
  notes?: string;
  note?: string;
  requestedByUserId?: string;
  requestedByName?: string;
  createdByUserId?: string;
  createdByName?: string;
  approvedByUserId?: string;
  approvedByName?: string;
  fulfilledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type DriverTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'DIAMOND';
export type DriverWalletStatus = 'ACTIVE' | 'BLOCKED_CREDIT_EXCEEDED' | 'SETTLEMENT_REQUIRED';

export interface DriverWallet {
  driverId: string;
  driverName?: string;
  driverPhone?: string;
  creditLimit: number; // default 50000.00 YER
  currentCashCustody: number; // unremitted COD cash
  availableEarnings: number; // net delivery fees earned
  status: DriverWalletStatus;
  tier: DriverTier;
  onTimeDeliveryRate: number; // e.g. 98.5%
  remittanceComplianceScore: number; // 0-100
  totalOrdersDelivered: number;
  lastRemittanceAt?: string;
  updatedAt: string;
}

export interface CustomerTrustScore {
  customerId: string;
  phone: string;
  completedOrdersCount: number;
  rejectedCodCount: number;
  isCodBlocked: boolean;
  trustScore: number; // 0-100
  lastHighValueOtpVerifiedAt?: string;
  updatedAt: string;
}

export interface CustomPaymentMethod {
  id: string;
  code: string;
  nameAr: string;
  icon: string;
  instructions: string;
  accountNumber: string;
  supportedCurrencies: string[];
  apiIntegrationRef?: string;
  requiresReference: boolean;
  active: boolean;
  isCore?: boolean;
  sortOrder: number;
  updatedAt: string;
}

export type NotificationSection =
  | 'storefront'
  | 'haraj'
  | 'real_estate'
  | 'transport'
  | 'tracking'
  | 'healthcare'
  | 'doctor'
  | 'merchant'
  | 'craftsman'
  | 'driver'
  | 'business'
  | 'admin';

export type NotificationEventType =
  | 'new_product'
  | 'offer_discount'
  | 'price_update'
  | 'order_status'
  | 'haraj_activity'
  | 'real_estate_activity'
  | 'transport_activity'
  | 'healthcare_activity'
  | 'craft_quotes'
  | 'chat_message'
  | 'system_alert';

export type NotificationPriority = 'normal' | 'high' | 'urgent';

export interface FollowedNotificationTarget {
  targetType: 'store' | 'product';
  targetId: string;
  label: string;
  storeId?: string;
  addedAt: string;
}

export interface UserNotificationPreferences {
  userId: string;
  enabled: boolean;
  mobilePushEnabled: boolean;
  soundEnabled: boolean;
  voiceReadoutEnabled?: boolean;
  voiceReadoutUrgentOnly?: boolean;
  voiceReadoutRate?: number;
  schemaVersion?: number;
  enabledSections: NotificationSection[];
  enabledEventTypes: NotificationEventType[];
  followedStores: FollowedNotificationTarget[];
  followedProducts: FollowedNotificationTarget[];
  updatedAt: string;
}

export interface RealtimeNotification {
  id: string;
  userId?: string;
  title: string;
  body: string;
  section?: NotificationSection;
  eventType?: NotificationEventType;
  priority?: NotificationPriority;
  kind:
    | 'order'
    | 'order:created'
    | 'order:updated'
    | 'order:status'
    | 'transport'
    | 'transport:created'
    | 'transport:updated'
    | 'transport:bid'
    | 'transport:dispatched'
    | 'dispute'
    | 'dispute:updated'
    | 'chat:message'
    | 'escrow'
    | 'system'
    | 'system:alert'
    | 'storefront'
    | 'store:updated'
    | 'product:created'
    | 'product:updated'
    | 'offer:created'
    | 'haraj'
    | 'haraj:created'
    | 'haraj:message'
    | 'real_estate'
    | 'real_estate:created'
    | 'real_estate:approved'
    | 'healthcare'
    | 'healthcare:appointment'
    | 'healthcare:call'
    | 'healthcare:payment'
    | 'healthcare_call'
    | 'craftsman'
    | 'craft:quote'
    | 'business';
  type?: string;
  entityType?:
    | 'store'
    | 'product'
    | 'order'
    | 'haraj'
    | 'real_estate'
    | 'transport'
    | 'appointment'
    | 'facility'
    | 'craft_quote'
    | 'offer'
    | 'system';
  entityId?: string;
  storeId?: string;
  productId?: string;
  orderId?: string;
  transportId?: string;
  url?: string;
  read?: boolean;
  matchReason?: 'followed_product' | 'followed_store' | 'direct_recipient' | 'section_subscription';
  createdAt: string;
}

export type OrderStatus =
  | 'pending_review'
  | 'merchant_confirmed'
  | 'awaiting_driver'
  | 'driver_assigned'
  | 'picked_up'
  | 'in_transit'
  | 'delivered'
  | 'cancelled';

export type SettlementStatus =
  | 'pending'
  | 'driver_remitted'
  | 'transferred'
  | 'verified'
  | 'refunded';

export type TransactionStatus = SettlementStatus | 'rejected';

export type EscrowStage =
  | 'awaiting_payment_verification'
  | 'held_in_escrow'
  | 'cod_pending_collection'
  | 'cod_awaiting_settlement'
  | 'released_to_all'
  | 'disputed'
  | 'refunded';

export type PaymentVerificationStatus =
  | 'verified_wallet'
  | 'pending_transfer_check'
  | 'verified_transfer'
  | 'cod_cash'
  | 'rejected';

export type DisputeStatus =
  | 'none'
  | 'open'
  | 'resolved_refund'
  | 'resolved_release';

export interface YemenGovernorate {
  id: string;
  name: string;
  code: string;
  baseDeliveryFee: number;
  active: boolean;
  districts: string[];
}

export interface PlatformPushSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface PlatformUser {
  id: string;
  uid?: string;
  username?: string;
  password?: string;
  passwordHash?: string;
  tokenVersion?: number;
  mustResetPassword?: boolean;
  name: string;
  phone: string;
  email?: string;
  role: UserRole;
  staffTitle?: string;
  permissions?: PermissionKey[];
  governorate: string;
  district: string;
  savedAddress?: string;
  whatsappVerified: boolean;
  accountStatus: 'active' | 'pending_approval' | 'suspended';
  walletBalance: number;
  preferredWallet: WalletProvider;
  walletNumber: string;
  isOnline?: boolean;
  pushSubscriptions?: PlatformPushSubscription[];
  vehicleType?: string;
  vehiclePlateNumber?: string;
  vehicleModel?: string;
  nationalIdNumber?: string;
  drivingLicenseNumber?: string;
  nationalIdPhoto?: string;
  vehicleDocsPhoto?: string;
  storeName?: string;
  storeCategory?: string;
  storeType?: StoreBusinessType;
  storeDescription?: string;
  commercialRegisterNumber?: string;
  workingHours?: string;
  storeDeliveryAvailable?: boolean;
  workshopName?: string;
  craftSpecialty?: string;
  craftBio?: string;
  craftExperienceYears?: number;
  craftWarrantyDays?: number;
  craftWorkingHours?: string;
  craftEmergencyAvailable?: boolean;
  medicalEntityName?: string;
  medicalEntityPhone?: string;
  medicalSpecialties?: string;
  medicalWorkingHours?: string;
  medicalHasEmergency24h?: boolean;
  medicalCommercialRegisterNumber?: string;
  medicalTaxNumber?: string;
  medicalLicenseNumber?: string;
  medicalDirectorName?: string;
  medicalLicenseExpiry?: string;
  medicalDocs?: {
    commercialRegisterPhoto?: string;
    healthMinistryLicensePhoto?: string;
    practicePermitPhoto?: string;
    ownerNationalIdPhoto?: string;
  };
  medicalSubscriptionStatus?: 'pending_docs' | 'under_review' | 'approved' | 'rejected';
  medicalVerificationNote?: string;
  doctorFacilityId?: string;
  doctorProfileId?: string;
  parentMedicalUserId?: string;
  medicalSubAccountTitle?: string;
  isVerified?: boolean;
  lat?: number;
  lng?: number;
  locationLabel?: string;
  locationPinnedAt?: string;
  rating: number;
  warningsCount?: number;
  postingRestrictedUntil?: string;
  harajPublishedCount?: number;
  harajFreeAdConsumedAt?: string;
  harajSubscriptionExpiresAt?: string;
  realEstatePublishedCount?: number;
  realEstateFreeAdConsumedAt?: string;
  realEstateSubscriptionExpiresAt?: string;
  jobsPublishedCount?: number;
  jobsFreeAdConsumedAt?: string;
  createdAt: string;
}

export interface PlatformCategory {
  id: string;
  name: string;
  parentId: string | null;
  description?: string;
  imageUrl?: string;
  vendorType?: 'all' | 'store' | 'craftsman';
  sortOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type StoreBusinessType =
  | 'retail_market'
  | 'boutique_luxury'
  | 'restaurant_cafe'
  | 'tech_hardware'
  | 'fashion_style'
  | 'craft_services'
  | 'wholesale_hub';

export type StoreDisplayThemeId =
  | 'emerald_heritage'
  | 'mocha_luxury'
  | 'slate_modern'
  | 'coastal_aden'
  | 'terracotta_artisan'
  | 'clean_minimal'
  | 'royal_indigo'
  | 'sanaa_stone';

export type StoreDisplayLayoutId =
  | 'grid_cards'
  | 'editorial_showcase'
  | 'compact_menu'
  | 'visual_catalog'
  | 'table_wholesale';

export interface StoreVendor {
  id: string;
  ownerId: string;
  name: string;
  vendorType: 'store' | 'craftsman';
  storeType?: StoreBusinessType;
  displayTheme?: StoreDisplayThemeId;
  displayLayout?: StoreDisplayLayoutId;
  coverImage?: string;
  tagline?: string;
  category: string;
  subCategory?: string;
  categoryId?: string;
  subCategoryId?: string;
  governorate: string;
  district: string;
  address?: string;
  lat?: number;
  lng?: number;
  locationLabel?: string;
  locationPinnedAt?: string;
  description: string;
  image: string;
  rating: number;
  deliveryMinutes: number;
  verified: boolean;
  isOpen: boolean;
  commissionOverridePercent?: number;
  craftSpecialty?: string;
  experienceYears?: number;
  warrantyDays?: number;
  workingHours?: string;
  emergencyService?: boolean;
  baseInspectionFee?: number;
  portfolioImages?: string[];
  businessSettings?: StoreBusinessSettings;
  invoiceSeq?: number;
  wholesaleSeq?: number;
}

export type StoreBusinessSectorId =
  | 'general_retail'
  | 'restaurant_cafe'
  | 'produce_grocery'
  | 'clothing_fashion'
  | 'electronics_mobile'
  | 'pharmacy_beauty'
  | 'wholesale_distribution'
  | 'services_workshop';

export interface StoreBusinessSettings {
  allowNegativeStock: boolean;
  taxRateBps: number;
  defaultInvoiceFee: number;
  currencyCode: SupportedCurrencyCode;
  invoicePrefix: string;
  lowStockThresholdDefault: number;
  receiptFooterNote?: string;
  wholesaleEnabled: boolean;
  whatsappGroupName?: string;
  whatsappGroupInviteUrl?: string;
  businessSector?: StoreBusinessSectorId;
}

export interface ProductUnitConversion {
  unitName: string;
  factorToBase: number;
  salePrice?: number;
  purchasePrice?: number;
  barcode?: string;
}

export interface ProductVariant {
  id: string;
  label: string;
  group?: string;
  price: number;
  purchasePrice?: number;
  stockQty?: number;
  barcode?: string;
  image?: string;
  inStock?: boolean;
}

export interface ProductItem {
  id: string;
  storeId: string;
  barcode?: string;
  sku?: string;
  title: string;
  description: string;
  price: number;
  purchasePrice?: number;
  unitLabel: string;
  baseUnit?: string;
  unitConversions?: ProductUnitConversion[];
  variants?: ProductVariant[];
  stockQty?: number;
  minStock?: number;
  supplierId?: string;
  trackInventory?: boolean;
  category: string;
  subCategory?: string;
  categoryId?: string;
  subCategoryId?: string;
  image: string;
  videoUrl?: string;
  model3dUrl?: string;
  inStock: boolean;
  isService?: boolean;
  estimatedDurationMinutes?: number;
  warrantyIncluded?: boolean;
  sortOrder?: number;
  isFeatured?: boolean;
  moderationStatus?: ModerationStatus;
  moderationReason?: string;
  moderationFlags?: string[];
  reportsCount?: number;
  moderatedAt?: string;
  moderatedByName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BarcodeCatalogItem {
  barcode: string;
  title: string;
  description: string;
  defaultPrice: number;
  unitLabel: string;
  category: string;
  subCategory?: string;
  categoryId?: string;
  subCategoryId?: string;
  image: string;
  videoUrl?: string;
  updatedAt: string;
}

export interface OrderItem {
  productId: string;
  title: string;
  qty: number;
  unitPrice: number;
  offerId?: string;
  variantId?: string;
  variantLabel?: string;
  image?: string;
  unitLabel?: string;
}

export interface OrderFinancials {
  orderSubtotal: number;
  deliveryFee: number;
  discountAmount?: number;
  totalCustomerPayable: number;
  platformCommissionRate: number;
  deliveryCommissionRate: number;
  platformOrderCommission: number;
  platformDeliveryShare: number;
  totalPlatformRevenue: number;
  merchantNetPayout: number;
  driverNetEarnings: number;
}

export interface PlatformOrder {
  id: string;
  operationId?: string;
  trackingCode: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  storeId: string;
  storeName: string;
  vendorType: 'store' | 'craftsman';
  sourceKind?: 'store' | 'craftsman' | 'direct_transport' | 'haraj';
  fulfillmentMode?: 'delivery' | 'pickup';
  sellerUserId?: string;
  linkedTransportId?: string;
  linkedHarajId?: string;
  pickupGovernorate: string;
  pickupDistrict: string;
  dropoffGovernorate: string;
  dropoffDistrict: string;
  dropoffAddress: string;
  coordinates: {
    pickupLat: number;
    pickupLng: number;
    dropoffLat: number;
    dropoffLng: number;
    driverProgress: number; // 0 to 100
    driverLat?: number;
    driverLng?: number;
    driverHeading?: number;
    driverAccuracyMeters?: number;
    locationUpdatedAt?: string;
    locationSource?: 'gps' | 'manual' | 'estimated';
    dropoffSource?: 'gps' | 'district';
  };
  items: OrderItem[];
  paymentMethod: WalletProvider;
  paymentReference?: string;
  paidFromWallet?: boolean;
  customerConfirmedReceipt?: boolean;
  customerRating?: number;
  status: OrderStatus;
  driverId?: string;
  driverName?: string;
  driverPhone?: string;
  financials: OrderFinancials;
  settlementStatus: SettlementStatus;
  escrowStage?: EscrowStage;
  paymentVerificationStatus?: PaymentVerificationStatus;
  deliveryPin?: string;
  pickupPin?: string;
  disputeStatus?: DisputeStatus;
  disputeReason?: string;
  disputeOpenedBy?: string;
  disputeOpenedAt?: string;
  disputeResolvedNote?: string;
  escrowVerifiedAt?: string;
  escrowReleasedAt?: string;
  scheduledDate?: string;
  scheduledSlot?: string;
  craftInspectionNotes?: string;
  custodyTransferredAt?: string;
  custodyGps?: { lat: number; lng: number };
  highValueConfirmed?: boolean;
  doorstepPaymentMethod?: string;
  doorstepPaymentRef?: string;
  openBoxDisputeAllowedUntil?: string;
  currencyCode?: SupportedCurrencyCode;
  exchangeRateAtOrder?: number;
  displayTotal?: number;
  createdAt: string;
  updatedAt: string;
}

export type CraftQuoteStatus =
  | 'pending_quote'
  | 'quoted'
  | 'accepted'
  | 'in_progress'
  | 'completed'
  | 'declined'
  | 'cancelled';

export interface CraftQuote {
  id: string;
  orderId?: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  craftsmanUserId: string;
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
  quotedAmount?: number;
  currencyCode?: SupportedCurrencyCode;
  originalAmount?: number;
  estimatedDurationMinutes?: number;
  warrantyDays?: number;
  craftsmanNotes?: string;
  status: CraftQuoteStatus;
  createdAt: string;
  updatedAt: string;
}

export interface FavoriteStore {
  id: string;
  userId: string;
  storeId: string;
  createdAt: string;
}

export interface WalletTransaction {
  id: string;
  orderId?: string;
  actorUserId?: string;
  targetUserId?: string;
  fromUser: string;
  toUser: string;
  walletProvider: WalletProvider;
  referenceCode: string;
  amount: number;
  currencyCode?: SupportedCurrencyCode;
  originalAmount?: number;
  exchangeRateToYer?: number;
  txType:
    | 'customer_payment'
    | 'order_commission'
    | 'delivery_transfer'
    | 'merchant_payout'
    | 'driver_settlement'
    | 'wallet_topup'
    | 'order_refund';
  status: TransactionStatus;
  note?: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  orderId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  text: string;
  createdAt: string;
}

export interface SecurityAuditLog {
  id: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  target: string;
  severity: 'info' | 'warning' | 'critical';
  createdAt: string;
}

export interface SiteShowcaseSlide {
  id: string;
  src: string;
  caption: string;
  active: boolean;
}

export type PromoBannerTargetSection =
  | 'storefront'
  | 'transport'
  | 'haraj'
  | 'real_estate'
  | 'tracking'
  | 'external';

export type PromoBannerPlacement =
  | 'all'
  | 'storefront'
  | 'transport'
  | 'haraj'
  | 'real_estate'
  | 'auth';

export type PromoBannerTone = 'emerald' | 'dark' | 'amber';

export type PromoBannerSize = 'compact' | 'normal' | 'hero_large' | 'sidebar_card';
export type PromoBannerStylePreset = 'modern_flat' | 'gradient_glow' | 'glassmorphism' | 'bordered_classic';

export interface InterfacePromoBanner {
  id: string;
  title: string;
  subtitle: string;
  badgeText?: string;
  imageUrl?: string;
  ctaLabel: string;
  targetSection: PromoBannerTargetSection;
  targetStoreId?: string;
  targetProductId?: string;
  targetCategoryId?: string;
  externalUrl?: string;
  placement: PromoBannerPlacement;
  tone: PromoBannerTone;
  size?: PromoBannerSize;
  stylePreset?: PromoBannerStylePreset;
  expiresAt?: string; // ISO date for automatic expiration
  active: boolean;
  sortOrder: number;
}

export interface SiteTrustStat {
  value: string;
  label: string;
}

export type StorefrontDisplayStyleId =
  | 'classic_heritage'
  | 'executive_minimal'
  | 'spotlight_gallery'
  | 'sidebar_catalog'
  | 'directory_compact';

export type StorefrontColorPaletteId =
  | 'kanz_emerald'
  | 'royal_mocha'
  | 'aden_coastal'
  | 'obsidian_gold'
  | 'clean_daylight';

export type StoresSectionLayoutId =
  | 'grid_4'
  | 'grid_2_wide'
  | 'horizontal_strips'
  | 'carousel_scroll';

export type AppShellModeId =
  | 'top_bar'
  | 'sidebar_rail'
  | 'floating_dock'
  | 'command_bar';

export type PlatformSurfaceThemeId =
  | 'porcelain_pro'
  | 'sand_heritage'
  | 'obsidian_dark'
  | 'coastal_glass'
  | 'mocha_atelier';

export type PlatformCardStyleId =
  | 'soft_modern'
  | 'editorial_sharp'
  | 'glass_elevated'
  | 'compact_dense';

export type AdminWorkspaceModeId = 'categorized_sidebar' | 'grouped_tabs';

export type HarajLayoutModeId =
  | 'modern_cards'
  | 'compact_list'
  | 'gallery_bento';

export type RealEstateLayoutModeId =
  | 'property_grid'
  | 'split_showcase'
  | 'comparison_rows';

export type TransportLayoutModeId = 'split_cockpit' | 'compact_dispatch';

export type UiZoomPercent = 85 | 90 | 95 | 100 | 110 | 120 | 130;

export type DisplayFitModeId = 'standard' | 'wide' | 'full' | 'auto_fit';

export type BottomNavItemId =
  | 'storefront'
  | 'haraj'
  | 'real_estate'
  | 'transport'
  | 'tracking'
  | 'portal';

export type StorefrontSectionId =
  | 'hero'
  | 'categories'
  | 'products'
  | 'trust'
  | 'engagement_hub'
  | 'stores'
  | 'promo_banners';

export type ComprehensiveThemeId =
  | 'yemen_emerald_clean'
  | 'midnight_executive'
  | 'bento_editorial'
  | 'express_compact'
  | 'coastal_glass'
  | 'sand_atelier';

export type UiDensityMode = 'compact' | 'balanced' | 'comfortable';

export interface CardElementFlags {
  showImage?: boolean;
  showLocation?: boolean;
  showRatingOrViews?: boolean;
  showSecondaryPrice?: boolean;
  showQuickAction?: boolean;
  showVerifiedBadge?: boolean;
}

export type FloatingButtonSide = 'left' | 'right';

export interface FloatingButtonConfig {
  enabled: boolean;
  label: string;
  side: FloatingButtonSide;
  offsetBottomPx: number;
  showOnMobile: boolean;
  showOnDesktop: boolean;
  bgColor?: string;
  textColor?: string;
}

export interface FloatingButtonsSettings {
  cart: FloatingButtonConfig;
  kanzLive: FloatingButtonConfig;
}

export interface SiteContentConfig {
  siteName: string;
  siteTagline: string;
  siteLogoUrl: string;
  supportPhone: string;
  supportEmail: string;
  supportAddress: string;
  footerAboutText: string;
  footerCopyright: string;
  showFooter: boolean;
  showPromoBanners: boolean;
  announcementEnabled: boolean;
  announcementText: string;
  announcementLinkLabel: string;
  announcementLinkSection: PromoBannerTargetSection;
  announcementTone: PromoBannerTone;
  authHeadline: string;
  authSubtitle: string;
  authLoginTitle: string;
  authLoginSubtitle: string;
  authShowcaseSlides: SiteShowcaseSlide[];
  storefrontKicker: string;
  storefrontHeadline: string;
  storefrontDescription: string;
  storefrontHeroImage: string;
  storefrontPrimaryCta: string;
  storefrontPromoBadgeText: string;
  storefrontTrustStats: SiteTrustStat[];
  appShellMode?: AppShellModeId;
  platformSurfaceTheme?: PlatformSurfaceThemeId;
  platformCardStyle?: PlatformCardStyleId;
  adminWorkspaceMode?: AdminWorkspaceModeId;
  storefrontDisplayStyle?: StorefrontDisplayStyleId;
  storefrontColorPalette?: StorefrontColorPaletteId;
  storesSectionLayout?: StoresSectionLayoutId;
  defaultCatalogLayout?: StoreDisplayLayoutId;
  harajLayoutMode?: HarajLayoutModeId;
  realEstateLayoutMode?: RealEstateLayoutModeId;
  transportLayoutMode?: TransportLayoutModeId;
  showHeroSection?: boolean;
  showCategoryBar?: boolean;
  allowVisitorLayoutSwitch?: boolean;
  defaultZoomPercent?: UiZoomPercent;
  defaultDisplayFit?: DisplayFitModeId;
  defaultBottomNavEnabled?: boolean;
  defaultBottomNavItems?: BottomNavItemId[];
  activeComprehensiveTheme?: ComprehensiveThemeId;
  storefrontSectionOrder?: StorefrontSectionId[];
  hiddenSections?: StorefrontSectionId[];
  uiDensity?: UiDensityMode;
  gridColumns?: 2 | 3 | 4;
  cardElements?: CardElementFlags;
  floatingButtons?: FloatingButtonsSettings;
  transportKicker: string;
  transportTitle: string;
  transportSubtitle: string;
  transportBannerImage: string;
  harajKicker: string;
  harajTitle: string;
  harajSubtitle: string;
  harajBannerImage: string;
  realEstateKicker: string;
  realEstateTitle: string;
  realEstateSubtitle: string;
  realEstateBannerImage: string;
  promotionalBanners: InterfacePromoBanner[];
  todayPick?: TodayPickConfig;
  heroSlides?: StorefrontHeroSlide[];
  heroAutoplaySeconds?: number;
  coupons?: PlatformCouponCode[];
  promoVideos?: PromoVideoReel[];
  flashOfferBanner?: FlashOfferBannerConfig;
}

export interface StorefrontHeroSlide {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  imageUrl: string;
  targetSection?: PromoBannerTargetSection;
  searchQuery?: string;
  externalUrl?: string;
  active: boolean;
  sortOrder: number;
}

export interface PlatformCouponCode {
  id: string;
  code: string;
  title: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderAmount?: number;
  maxDiscountAmount?: number;
  maxUses?: number;
  usedCount?: number;
  expiresAt?: string;
  audience: 'all' | 'customer' | 'merchant';
  active: boolean;
}

export interface PromoVideoReel {
  id: string;
  title: string;
  description?: string;
  videoUrl: string;
  thumbnailUrl?: string;
  badgeText?: string;
  targetSection?: PromoBannerTargetSection;
  active: boolean;
  sortOrder: number;
}

export interface FlashOfferBannerConfig {
  enabled: boolean;
  badgeText: string;
  title: string;
  subtitle: string;
  couponCode?: string;
  expiresAt?: string;
  ctaLabel: string;
  targetSection: PromoBannerTargetSection;
  tone: PromoBannerTone;
}

export interface TodayPickConfig {
  enabled: boolean;
  badgeText: string;
  productId?: string;
  storeId?: string;
  customTitle?: string;
  customDescription?: string;
  customImage?: string;
  ctaLabel?: string;
}

export type GeminiPrebuiltVoiceName =
  | 'Puck'
  | 'Charon'
  | 'Kore'
  | 'Fenrir'
  | 'Zephyr';

export type YemeniDialectRegion =
  | 'sanaani'
  | 'adeni'
  | 'taizi'
  | 'hadhrami'
  | 'yemeni_balanced';

export type VoiceGender = 'male' | 'female';
export type VoiceSpeechEngine =
  | 'lahgtna_omnivoice'
  | 'auto_hybrid'
  | 'native_neural'
  | 'dsp_acoustic'
  | 'gemini_preferred'
  | 'piper_preferred'
  | 'azure_preferred'
  | 'custom_order';

export type VoiceEngineId = 'azure' | 'gemini' | 'piper' | 'browser';

export interface AiPersonaPreset {
  id: string;
  name: string;
  roleTitle: string;
  dialect: YemeniDialectRegion;
  voiceName: GeminiPrebuiltVoiceName;
  ttsStylePrompt: string;
  systemPromptAddon: string;
  greetingText: string;
  speechRate?: number;
  pitch?: number;
  gender?: VoiceGender;
  isBuiltIn?: boolean;
}

export type KanzLiveProactiveAudience = 'all' | 'customer' | 'merchant' | 'driver';

export type KanzLiveMissionTrackKind =
  | 'visit_sections'
  | 'share_offer'
  | 'view_campaigns'
  | 'cart_action'
  | 'complete_tour'
  | 'role_action';

export interface KanzLiveCampaign {
  id: string;
  title: string;
  yemeniMessage: string;
  audience: KanzLiveProactiveAudience;
  targetSection: PlatformSectionId | 'all';
  governorate: string; // 'all' or exact Yemen governorate name
  couponCode?: string;
  actionLabel: string;
  priority: number; // 1 (low) to 10 (highest)
  active: boolean;
  expiresAt?: string;
}

export interface KanzLiveDailyMission {
  id: string;
  audience: KanzLiveProactiveAudience;
  title: string;
  yemeniTip: string;
  trackKind: KanzLiveMissionTrackKind;
  targetCount: number;
  rewardPoints: number;
  active: boolean;
}

export interface KanzLiveProactiveConfig {
  enabled: boolean;
  cooldownSeconds: number;
  initialDelaySeconds: number;
  maxDailyPulses: number;
  enableCartNudge: boolean;
  enableDealRadar: boolean;
  enableRoleCoaching: boolean;
  enableDailyMissions: boolean;
  enableGuidedTour: boolean;
  campaigns: KanzLiveCampaign[];
  missions: KanzLiveDailyMission[];
}

export interface AiAssistantSettings {
  enabled: boolean;
  activePersonaId: string;
  voiceName: GeminiPrebuiltVoiceName;
  dialect: YemeniDialectRegion;
  autoSpeakReplies: boolean;
  useServerGeminiTts: boolean;
  ttsModel: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
  customGreeting: string;
  personas: AiPersonaPreset[];
  speechEngine?: VoiceSpeechEngine;
  primarySpeechEngine?: 'azure' | 'gemini' | 'piper' | 'browser';
  speechEngineOrder?: Array<'azure' | 'gemini' | 'piper' | 'browser'>;
  defaultPitch?: number;
  defaultRate?: number;
  proactiveConfig?: KanzLiveProactiveConfig;
  helperCharactersConfig?: import('../utils/helperCharactersConfig').HelperCharactersAdminConfig;
}

export interface VsCodroidSyncConfig {
  repoUrl: string;
  branch: string;
  lastPulledSha?: string;
  lastPulledAt?: string;
  lastPullSummary?: string;
  lastPullBy?: string;
  lastPushedSha?: string;
  lastPushedAt?: string;
  lastPushSummary?: string;
  lastPushBy?: string;
  lastWebhookAt?: string;
  lastWebhookSha?: string;
  lastWebhookMessage?: string;
  updatedAt?: string;
}

export interface CommissionConfig {
  merchantCommissionPercent: number;
  craftsmanCommissionPercent: number;
  driverDeliveryCommissionPercent: number;
  healthcareCommissionPercent?: number;
  directTransportCommissionPercent?: number;
  harajEscrowCommissionPercent?: number;
  harajFreeAdsPerUser?: number;
  harajAdFee?: number;
  harajAdDurationDays?: number;
  harajMonthlySubscriptionFee?: number;
  harajSubscriptionDurationDays?: number;
  realEstateFreeAdsPerUser?: number;
  realEstateMonthlySubscriptionFee?: number;
  realEstateSubscriptionDurationDays?: number;
  transportVehicleMultipliers?: Record<TransportVehicleType, number>;
  interDistrictSurcharge: number;
  interGovernorateSurcharge: number;
  requireWhatsappOtp: boolean;
  requireAdminApprovalForAll?: boolean;
  escrowAutoHold: boolean;
  supportWhatsappNumber: string;
  platformJaibAccount?: string;
  platformOneCashAccount?: string;
  apkDownloadUrl?: string;
  roleEntryPermissions?: Partial<Record<UserRole, PermissionKey[]>>;
  merchantCategoriesPermissionSeeded?: boolean;
  transportHarajPermissionSeeded?: boolean;
  harajInitialSeeded?: boolean;
  realEstateListingFee?: number;
  realEstateAdDurationDays?: number;
  realEstatePermissionSeeded?: boolean;
  granularPermissionsV2Seeded?: boolean;
  taxVatPercent?: number;
  paymentMethods?: CustomPaymentMethod[];
  siteContent?: SiteContentConfig;
  aiAssistantSettings?: AiAssistantSettings;
  privateAiConfig?: import('../lib/ai/privateModelCore').PrivateAiPublicConfig;
  sovereignSpeechLexicon?: import('../lib/ai/sovereignSpeechLexicon').SovereignPronunciationRule[];
  vscodroidSync?: VsCodroidSyncConfig;
  currencyConfig?: CurrencyConfig;
  moderationSettings?: ModerationSettings;
  jobsConfig?: import('../utils/communityHubEngine').JobsSectionConfig;
}

export type OtpDeliveryMode =
  | 'cloud_api'
  | 'textmebot'
  | 'callmebot'
  | 'free_gateway'
  | 'telegram_bot'
  | 'whatsapp_link';

export interface PendingWhatsappOtp {
  phone: string;
  name: string;
  role: UserRole;
  purpose: 'register' | 'reset' | 'login';
  challengeId: string;
  deliveryMode: OtpDeliveryMode;
  whatsappMessageDispatched: boolean;
  whatsappDispatchedAt?: string;
  verified: boolean;
  replyWhatsappUrl: string;
  expiresAt: number;
  createdAt: string;
}

export interface OtpGatewaySettings {
  textMeBotApiKey?: string;
  callMeBotApiKey?: string;
  freeGatewayUrl?: string;
  freeGatewayKey?: string;
  freeGatewaySession?: string;
  telegramBotToken?: string;
  telegramBotUsername?: string;
  telegramAdminChatId?: string;
}

export interface OtpGatewayAdminSummary {
  activeWhatsappProvider: OtpDeliveryMode;
  whatsappAutoEnabled: boolean;
  providerLabelAr: string;
  hasTextMeBotKey: boolean;
  hasCallMeBotKey: boolean;
  freeGatewayUrl: string;
  freeGatewaySession: string;
  hasFreeGatewayKey: boolean;
  telegramEnabled: boolean;
  telegramBotUsername: string;
  hasTelegramBotToken: boolean;
  telegramAdminChatId: string;
  firebasePhoneEnabled: boolean;
}

// ==========================================
// «كنز أعمال» & «لوحة تحكم مدير المتجر» Types
// ==========================================

export type StoreStaffRole =
  | 'owner'
  | 'manager'
  | 'accountant'
  | 'cashier'
  | 'inventory_manager'
  | 'delivery_staff';

export type StorePermissionKey =
  | 'view_business_overview'
  | 'pos_sale'
  | 'manage_inventory'
  | 'adjust_stock'
  | 'manage_sales_invoices'
  | 'manage_purchase_invoices'
  | 'return_credit_note'
  | 'manage_stocktake'
  | 'manage_contacts'
  | 'view_financial_reports'
  | 'manage_store_accounting'
  | 'manage_expenses'
  | 'manage_offers'
  | 'manage_wholesale'
  | 'manage_store_settings'
  | 'manage_store_categories'
  | 'manage_store_staff'
  | 'import_export_data';

export interface StoreMember {
  id: string;
  storeId: string;
  userId: string;
  userName: string;
  userPhone: string;
  storeRole: StoreStaffRole;
  permissions: StorePermissionKey[];
  active: boolean;
  addedByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export type StockMovementType =
  | 'purchase'
  | 'sale'
  | 'return'
  | 'damage'
  | 'adjustment'
  | 'stocktake'
  | 'transfer';

export interface StockMovement {
  id: string;
  storeId: string;
  productId: string;
  productTitle: string;
  movementType: StockMovementType;
  qtyDelta: number;
  qtyBefore: number;
  qtyAfter: number;
  unitName: string;
  unitQty: number;
  conversionFactor: number;
  unitCost?: number;
  referenceType?:
    | 'invoice'
    | 'storefront_order'
    | 'wholesale_order'
    | 'stocktake'
    | 'manual';
  referenceId?: string;
  reason?: string;
  operationId?: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
}

export type BusinessContactType = 'customer' | 'supplier' | 'both';

export interface BusinessContact {
  id: string;
  storeId: string;
  contactType: BusinessContactType;
  name: string;
  phone: string;
  companyName?: string;
  address?: string;
  taxNumber?: string;
  creditLimit?: number;
  receivableBalance: number;
  payableBalance: number;
  notes?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type BusinessInvoiceType =
  | 'sale'
  | 'purchase'
  | 'credit_note'
  | 'return_purchase';

export type BusinessInvoiceStatus =
  | 'paid'
  | 'partial'
  | 'credit'
  | 'returned'
  | 'cancelled';

export interface BusinessInvoiceItem {
  productId: string;
  title: string;
  barcode?: string;
  isCustomItem?: boolean;
  unitName: string;
  conversionFactor: number;
  qty: number;
  baseQty: number;
  unitPrice: number;
  discount: number;
  lineTotal: number;
  expiryDate?: string;
}

export interface BusinessInvoicePayment {
  id: string;
  operationId?: string;
  amount: number;
  paymentMethod: WalletProvider;
  referenceCode?: string;
  note?: string;
  recordedByUserId: string;
  recordedByName: string;
  createdAt: string;
}

export interface BusinessInvoice {
  id: string;
  storeId: string;
  invoiceNumber: string;
  invoiceType: BusinessInvoiceType;
  originalInvoiceId?: string;
  contactId?: string;
  contactName: string;
  contactPhone?: string;
  items: BusinessInvoiceItem[];
  subtotal: number;
  discountTotal: number;
  taxRateBps: number;
  taxAmount: number;
  extraFee: number;
  grandTotal: number;
  paidAmount: number;
  dueAmount: number;
  paymentMethod: WalletProvider;
  dueDate?: string;
  status: BusinessInvoiceStatus;
  notes?: string;
  operationId?: string;
  payments: BusinessInvoicePayment[];
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StocktakeItem {
  productId: string;
  productTitle: string;
  baseUnit: string;
  recordedQty: number;
  actualQty: number;
  varianceQty: number;
  reason?: string;
}

export interface StocktakeSession {
  id: string;
  storeId: string;
  sessionNumber: string;
  status: 'draft' | 'approved' | 'cancelled';
  notes?: string;
  items: StocktakeItem[];
  createdByUserId: string;
  createdByName: string;
  approvedByUserId?: string;
  approvedByName?: string;
  approvedAt?: string;
  operationId?: string;
  createdAt: string;
}

export type StoreAccountType =
  | 'asset'
  | 'liability'
  | 'equity'
  | 'revenue'
  | 'expense';

export interface StoreAccount {
  id: string;
  storeId: string;
  code: string;
  name: string;
  accountType: StoreAccountType;
  balance: number;
  isSystem: boolean;
  active: boolean;
  createdAt: string;
}

export interface StoreAccountEntry {
  id: string;
  storeId: string;
  accountId: string;
  accountName: string;
  direction: 'debit' | 'credit';
  amount: number;
  sourceType:
    | 'invoice'
    | 'invoice_payment'
    | 'credit_note'
    | 'expense'
    | 'manual_journal'
    | 'platform_order'
    | 'wholesale';
  sourceId: string;
  description: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
}

export interface BusinessExpense {
  id: string;
  storeId: string;
  category: string;
  title: string;
  amount: number;
  accountId: string;
  paymentMethod: WalletProvider;
  referenceCode?: string;
  expenseDate: string;
  notes?: string;
  operationId?: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
}

export type BusinessOfferStatus =
  | 'draft'
  | 'active'
  | 'paused'
  | 'expired'
  | 'depleted';

export interface BusinessOffer {
  id: string;
  storeId: string;
  productId: string;
  productTitle: string;
  title: string;
  description?: string;
  offerPrice: number;
  originalPrice: number;
  maxQuantity: number;
  soldQuantity: number;
  startsAt: string;
  endsAt: string;
  status: BusinessOfferStatus;
  publishedToStorefront: boolean;
  terms?: string;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface WholesalePriceTier {
  minQty: number;
  unitPrice: number;
}

export interface WholesaleListing {
  id: string;
  sellerStoreId: string;
  sellerStoreName: string;
  productId: string;
  productTitle: string;
  productImage: string;
  unitName: string;
  conversionFactor: number;
  minOrderQty: number;
  baseWholesalePrice: number;
  tiers: WholesalePriceTier[];
  notes?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type WholesaleOrderStatus =
  | 'requested'
  | 'quoted'
  | 'accepted'
  | 'rejected'
  | 'in_delivery'
  | 'completed'
  | 'cancelled';

export interface WholesaleOrderItem {
  listingId: string;
  productId: string;
  title: string;
  unitName: string;
  conversionFactor: number;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface WholesaleOrder {
  id: string;
  orderNumber: string;
  sellerStoreId: string;
  sellerStoreName: string;
  buyerStoreId: string;
  buyerStoreName: string;
  buyerUserId: string;
  items: WholesaleOrderItem[];
  subtotal: number;
  requiresDelivery: boolean;
  deliveryFee: number;
  platformCommissionPercent: number;
  platformCommissionAmount: number;
  sellerNetPayout: number;
  buyerTotalPayable: number;
  linkedPlatformOrderId?: string;
  status: WholesaleOrderStatus;
  paymentNote?: string;
  notes?: string;
  operationId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WholesaleOrderMessage {
  id: string;
  wholesaleOrderId: string;
  senderStoreId: string;
  senderUserId: string;
  senderName: string;
  text: string;
  createdAt: string;
}

export interface BusinessAuditEntry {
  id: string;
  storeId: string;
  actorUserId: string;
  actorName: string;
  actorStoreRole: StoreStaffRole | 'platform_admin';
  action: string;
  entityType:
    | 'product'
    | 'stock'
    | 'invoice'
    | 'stocktake'
    | 'contact'
    | 'account'
    | 'expense'
    | 'offer'
    | 'wholesale'
    | 'staff'
    | 'settings';
  entityId: string;
  summary: string;
  amountImpact?: number;
  createdAt: string;
}

export interface PlatformDocumentDispatch {
  id: string;
  docType: 'invoice' | 'report' | 'statement';
  docNumber: string;
  title: string;
  issuerName: string;
  recipientName?: string;
  recipientPhone?: string;
  storeId?: string;
  orderId?: string;
  totalAmount?: number;
  fileDataUrl?: string;
  summaryText: string;
  sentByUserId: string;
  sentByName: string;
  sentByRole: UserRole;
  targetChannel?: 'admin_archive' | 'order_chat' | 'all';
  acknowledgedByName?: string;
  acknowledgedAt?: string;
  status: 'sent' | 'acknowledged';
  createdAt: string;
}

// ==========================================
// التوصيل المباشر والشحن + سوق حراج العملاء
// ==========================================

export type TransportVehicleType =
  | 'motorcycle'
  | 'sedan'
  | 'suv'
  | 'bus'
  | 'van'
  | 'taxi'
  | 'luxury'
  | 'pickup'
  | 'truck';

export type TransportScope =
  | 'same_district'
  | 'inter_district'
  | 'inter_governorate';

export type TransportPricingMode = 'instant' | 'bidding';

export type DirectTransportStatus =
  | 'open'
  | 'driver_assigned'
  | 'picked_up'
  | 'in_transit'
  | 'delivered'
  | 'cancelled';

export interface DirectTransportRequest {
  id: string;
  trackingCode: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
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
  scope: TransportScope;
  vehicleType: TransportVehicleType;
  transportType?: 'cargo' | 'passenger';
  passengerCount?: number;
  cargoTitle: string;
  cargoDescription: string;
  estimatedWeightKg?: number;
  fragile?: boolean;
  pricingMode: TransportPricingMode;
  estimatedTariff: number;
  customerBudget: number;
  agreedPrice?: number;
  currencyCode?: SupportedCurrencyCode;
  originalAmount?: number;
  paymentMethod: WalletProvider;
  paymentReference?: string;
  paidFromWallet?: boolean;
  status: DirectTransportStatus;
  driverId?: string;
  driverName?: string;
  driverPhone?: string;
  linkedOrderId?: string;
  linkedHarajId?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type TransportBidStatus =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'withdrawn';

export interface TransportDriverBid {
  id: string;
  requestId: string;
  driverId: string;
  driverName: string;
  driverPhone: string;
  driverRating: number;
  vehicleType: TransportVehicleType;
  vehicleLabel: string;
  bidAmount: number;
  etaMinutes: number;
  note?: string;
  status: TransportBidStatus;
  createdAt: string;
  updatedAt: string;
}

export type HarajCategory =
  | 'cars'
  | 'furniture'
  | 'electronics'
  | 'appliances'
  | 'equipment'
  | 'general';

export type HarajCondition = 'new' | 'used_like_new' | 'used';

export type HarajListingStatus = 'active' | 'reserved' | 'sold' | 'suspended';

export interface HarajListing {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerPhone: string;
  sellerRating: number;
  title: string;
  description: string;
  category: HarajCategory;
  condition: HarajCondition;
  price: number;
  currencyCode?: SupportedCurrencyCode;
  originalAmount?: number;
  negotiable: boolean;
  governorate: string;
  district: string;
  address?: string;
  images: string[];
  videoUrl?: string;
  suggestedVehicle: TransportVehicleType;
  status: HarajListingStatus;
  escrowOrderId?: string;
  viewsCount: number;
  reportsCount: number;
  moderationStatus?: ModerationStatus;
  moderationNote?: string;
  moderationFlags?: string[];
  moderatedAt?: string;
  moderatedByName?: string;
  expiresAt?: string;
  durationDays?: number;
  listingFee?: number;
  feePaymentReference?: string;
  renewedCount?: number;
  lastRenewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HarajMessage {
  id: string;
  listingId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  offerAmount?: number;
  text: string;
  createdAt: string;
}

export type HarajReportStatus =
  | 'open'
  | 'resolved_dismissed'
  | 'resolved_suspended';

export interface HarajReport {
  id: string;
  listingId: string;
  listingTitle: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  details?: string;
  status: HarajReportStatus;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
}

// ==========================================================
// 6. Real Estate & Rental Ads Marketplace
// ==========================================================

export type RealEstateCategory =
  | 'apartment'    // شقق
  | 'shop'         // محلات تجارية
  | 'warehouse'    // مخازن وهناجر
  | 'farm'         // مزارع
  | 'land'         // أراضي
  | 'villa'        // فلل وعماير
  | 'office'       // مكاتب ومقرات شركات
  | 'general';     // عقارات أخرى

export type RealEstateListingType =
  | 'rent_monthly' // إيجار شهري
  | 'rent_yearly'  // إيجار سنوي
  | 'rent_daily'   // إيجار يومي / سياحي
  | 'sale';        // للبيع

export type RealEstateAdStatus =
  | 'pending_payment_approval' // بانتظار موافقة الإدارة على الحوالة
  | 'active'                   // منشور ونشط
  | 'expired'                  // منتهي الصلاحية
  | 'rejected'                 // مرفوض
  | 'terminated';              // تم إنهاء الإعلان (مؤجر / ملغي)

export interface RealEstateAd {
  id: string;
  trackingCode: string;
  publisherId: string;
  publisherName: string;
  publisherPhone: string;
  title: string;
  description: string;
  category: RealEstateCategory;
  listingType: RealEstateListingType;
  price: number;
  currency: SupportedCurrencyCode;
  originalAmount?: number;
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
  images: string[];
  videoUrl?: string;
  listingFee: number;
  feeWalletProvider: WalletProvider;
  feePaymentReference: string;
  paymentReceiptPhoto?: string;
  durationDays: number;
  status: RealEstateAdStatus;
  verified?: boolean;
  rejectionReason?: string;
  moderationStatus?: ModerationStatus;
  moderationNote?: string;
  moderationFlags?: string[];
  reportsCount?: number;
  moderatedAt?: string;
  moderatedByName?: string;
  approvedAt?: string;
  approvedByName?: string;
  expiresAt?: string;
  renewedCount: number;
  lastRenewedAt?: string;
  viewsCount: number;
  createdAt: string;
  updatedAt: string;
}

export type ModerationStatus =
  | 'approved'
  | 'pending_review'
  | 'quarantined'
  | 'rejected';

export type ContentReportTargetType = 'product' | 'haraj' | 'real_estate';

export type ContentReportStatus = 'open' | 'dismissed' | 'action_taken';

export interface ContentReport {
  id: string;
  targetType: ContentReportTargetType;
  targetId: string;
  targetTitle: string;
  storeId?: string;
  ownerUserId?: string;
  ownerName?: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  details?: string;
  status: ContentReportStatus;
  actionTaken?: 'none' | 'quarantined' | 'rejected' | 'restored';
  moderationNote?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface ModerationSettings {
  enabled: boolean;
  autoQuarantineReportThreshold: number;
  requireReviewForUnverifiedMerchants: boolean;
  aiVisionModerationEnabled: boolean;
  maxPostsPerHourPerUser: number;
  minTitleLength: number;
  minDescriptionLength: number;
  maxPriceYer: number;
  customBannedKeywords: string[];
}


