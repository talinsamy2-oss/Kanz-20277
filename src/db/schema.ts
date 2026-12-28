import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type {
  BusinessAuditEntry,
  BusinessContactType,
  BusinessInvoiceItem,
  BusinessInvoicePayment,
  BusinessInvoiceStatus,
  BusinessInvoiceType,
  BusinessOfferStatus,
  CraftQuoteStatus,
  DirectTransportStatus,
  DisputeStatus,
  DriverTier,
  DriverWalletStatus,
  EscrowStage,
  HarajCategory,
  HarajCondition,
  HarajListingStatus,
  HarajReportStatus,
  OrderFinancials,
  OrderItem,
  OrderStatus,
  PaymentVerificationStatus,
  PermissionKey,
  PlatformOrder,
  ProductUnitConversion,
  RealEstateCategory,
  RealEstateListingType,
  RealEstateAdStatus,
  SettlementStatus,
  StockMovementType,
  StocktakeItem,
  StoreAccountType,
  StoreBusinessSettings,
  StorePermissionKey,
  StoreStaffRole,
  TransactionStatus,
  TransportBidStatus,
  TransportPricingMode,
  TransportScope,
  TransportVehicleType,
  UserRole,
  WalletProvider,
  WalletTransaction,
  SupportedCurrencyCode,
  WholesaleOrderItem,
  WholesaleOrderStatus,
  WholesalePriceTier,
} from '../types/platform.ts';

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  uid: text('uid').unique(),
  username: text('username'),
  passwordHash: text('password_hash'),
  tokenVersion: integer('token_version').notNull().default(1),
  mustResetPassword: boolean('must_reset_password').notNull().default(false),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  email: text('email'),
  role: text('role').$type<UserRole>().notNull(),
  staffTitle: text('staff_title'),
  permissions: jsonb('permissions').$type<PermissionKey[]>(),
  governorate: text('governorate').notNull(),
  district: text('district').notNull(),
  savedAddress: text('saved_address'),
  whatsappVerified: boolean('whatsapp_verified').notNull().default(false),
  accountStatus: text('account_status')
    .$type<'active' | 'pending_approval' | 'suspended'>()
    .notNull()
    .default('pending_approval'),
  walletBalance: doublePrecision('wallet_balance').notNull().default(0),
  preferredWallet: text('preferred_wallet')
    .$type<WalletProvider>()
    .notNull()
    .default('jaib'),
  walletNumber: text('wallet_number').notNull().default(''),
  isOnline: boolean('is_online'),
  vehicleType: text('vehicle_type'),
  nationalIdPhoto: text('national_id_photo'),
  vehicleDocsPhoto: text('vehicle_docs_photo'),
  craftSpecialty: text('craft_specialty'),
  craftBio: text('craft_bio'),
  craftExperienceYears: integer('craft_experience_years'),
  craftWarrantyDays: integer('craft_warranty_days'),
  craftWorkingHours: text('craft_working_hours'),
  craftEmergencyAvailable: boolean('craft_emergency_available'),
  rating: doublePrecision('rating').notNull().default(5),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('users_phone_idx').on(table.phone),
  index('users_username_idx').on(table.username),
  index('users_role_status_idx').on(table.role, table.accountStatus),
]);

export const categories = pgTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  parentId: text('parent_id'),
  description: text('description'),
  vendorType: text('vendor_type').$type<'all' | 'store' | 'craftsman'>(),
  sortOrder: integer('sort_order').notNull().default(1),
  active: boolean('active').notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  index('categories_parent_id_idx').on(table.parentId),
  index('categories_active_sort_idx').on(table.active, table.sortOrder),
]);

export const stores = pgTable('stores', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  vendorType: text('vendor_type').$type<'store' | 'craftsman'>().notNull(),
  category: text('category').notNull(),
  subCategory: text('sub_category'),
  categoryId: text('category_id'),
  subCategoryId: text('sub_category_id'),
  governorate: text('governorate').notNull(),
  district: text('district').notNull(),
  description: text('description').notNull(),
  image: text('image').notNull(),
  rating: doublePrecision('rating').notNull().default(5),
  deliveryMinutes: integer('delivery_minutes').notNull().default(30),
  verified: boolean('verified').notNull().default(true),
  isOpen: boolean('is_open').notNull().default(true),
  commissionOverridePercent: doublePrecision('commission_override_percent'),
  craftSpecialty: text('craft_specialty'),
  experienceYears: integer('experience_years'),
  warrantyDays: integer('warranty_days'),
  workingHours: text('working_hours'),
  emergencyService: boolean('emergency_service'),
  baseInspectionFee: doublePrecision('base_inspection_fee'),
  portfolioImages: jsonb('portfolio_images').$type<string[]>(),
  businessSettings: jsonb('business_settings').$type<StoreBusinessSettings>(),
  invoiceSeq: integer('invoice_seq').notNull().default(0),
  wholesaleSeq: integer('wholesale_seq').notNull().default(0),
}, (table) => [
  index('stores_owner_id_idx').on(table.ownerId),
  index('stores_gov_open_idx').on(table.governorate, table.isOpen),
  index('stores_category_idx').on(table.category),
]);

export const products = pgTable('products', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  barcode: text('barcode'),
  sku: text('sku'),
  title: text('title').notNull(),
  description: text('description').notNull(),
  price: doublePrecision('price').notNull(),
  purchasePrice: doublePrecision('purchase_price'),
  unitLabel: text('unit_label').notNull(),
  baseUnit: text('base_unit'),
  unitConversions: jsonb('unit_conversions').$type<ProductUnitConversion[]>(),
  stockQty: integer('stock_qty').default(0),
  minStock: integer('min_stock').default(5),
  supplierId: text('supplier_id'),
  trackInventory: boolean('track_inventory').default(true),
  category: text('category').notNull(),
  subCategory: text('sub_category'),
  categoryId: text('category_id'),
  subCategoryId: text('sub_category_id'),
  image: text('image').notNull(),
  videoUrl: text('video_url'),
  inStock: boolean('in_stock').notNull().default(true),
  isService: boolean('is_service'),
  estimatedDurationMinutes: integer('estimated_duration_minutes'),
  warrantyIncluded: boolean('warranty_included'),
}, (table) => [
  index('products_store_id_idx').on(table.storeId),
  index('products_category_idx').on(table.category),
  index('products_barcode_idx').on(table.barcode),
]);

export const barcodeCatalog = pgTable('barcode_catalog', {
  barcode: text('barcode').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  defaultPrice: doublePrecision('default_price').notNull(),
  unitLabel: text('unit_label').notNull(),
  category: text('category').notNull(),
  subCategory: text('sub_category'),
  categoryId: text('category_id'),
  subCategoryId: text('sub_category_id'),
  image: text('image').notNull(),
  videoUrl: text('video_url'),
  updatedAt: text('updated_at').notNull(),
});

export const orders = pgTable('orders', {
  id: text('id').primaryKey(),
  trackingCode: text('tracking_code').notNull().unique(),
  customerId: text('customer_id').notNull(),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  storeId: text('store_id').notNull(),
  storeName: text('store_name').notNull(),
  vendorType: text('vendor_type').$type<'store' | 'craftsman'>().notNull(),
  pickupGovernorate: text('pickup_governorate').notNull(),
  pickupDistrict: text('pickup_district').notNull(),
  dropoffGovernorate: text('dropoff_governorate').notNull(),
  dropoffDistrict: text('dropoff_district').notNull(),
  dropoffAddress: text('dropoff_address').notNull(),
  coordinates: jsonb('coordinates')
    .$type<PlatformOrder['coordinates']>()
    .notNull(),
  items: jsonb('items').$type<OrderItem[]>().notNull(),
  paymentMethod: text('payment_method').$type<WalletProvider>().notNull(),
  paymentReference: text('payment_reference'),
  paidFromWallet: boolean('paid_from_wallet'),
  customerConfirmedReceipt: boolean('customer_confirmed_receipt'),
  customerRating: integer('customer_rating'),
  status: text('status').$type<OrderStatus>().notNull(),
  driverId: text('driver_id'),
  driverName: text('driver_name'),
  driverPhone: text('driver_phone'),
  financials: jsonb('financials').$type<OrderFinancials>().notNull(),
  settlementStatus: text('settlement_status')
    .$type<SettlementStatus>()
    .notNull(),
  escrowStage: text('escrow_stage').$type<EscrowStage>(),
  paymentVerificationStatus: text('payment_verification_status').$type<
    PaymentVerificationStatus
  >(),
  deliveryPin: text('delivery_pin'),
  pickupPin: text('pickup_pin'),
  disputeStatus: text('dispute_status').$type<DisputeStatus>(),
  disputeReason: text('dispute_reason'),
  disputeOpenedBy: text('dispute_opened_by'),
  disputeResolvedNote: text('dispute_resolved_note'),
  escrowVerifiedAt: text('escrow_verified_at'),
  escrowReleasedAt: text('escrow_released_at'),
  scheduledDate: text('scheduled_date'),
  scheduledSlot: text('scheduled_slot'),
  craftInspectionNotes: text('craft_inspection_notes'),
  sourceKind: text('source_kind').$type<PlatformOrder['sourceKind']>(),
  sellerUserId: text('seller_user_id'),
  linkedTransportId: text('linked_transport_id'),
  linkedHarajId: text('linked_haraj_id'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  index('orders_customer_id_idx').on(table.customerId),
  index('orders_store_id_idx').on(table.storeId),
  index('orders_driver_id_idx').on(table.driverId),
  index('orders_status_idx').on(table.status),
  index('orders_escrow_stage_idx').on(table.escrowStage),
]);

export const craftQuotes = pgTable('craft_quotes', {
  id: text('id').primaryKey(),
  orderId: text('order_id'),
  customerId: text('customer_id').notNull(),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  craftsmanUserId: text('craftsman_user_id').notNull(),
  storeId: text('store_id').notNull(),
  storeName: text('store_name').notNull(),
  serviceCategory: text('service_category').notNull(),
  problemTitle: text('problem_title').notNull(),
  problemDescription: text('problem_description').notNull(),
  governorate: text('governorate').notNull(),
  district: text('district').notNull(),
  address: text('address').notNull(),
  preferredDate: text('preferred_date'),
  preferredSlot: text('preferred_slot'),
  urgency: text('urgency')
    .$type<'normal' | 'urgent' | 'emergency'>()
    .notNull()
    .default('normal'),
  quotedAmount: doublePrecision('quoted_amount'),
  estimatedDurationMinutes: integer('estimated_duration_minutes'),
  warrantyDays: integer('warranty_days'),
  craftsmanNotes: text('craftsman_notes'),
  status: text('status').$type<CraftQuoteStatus>().notNull().default('pending_quote'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  index('craft_quotes_order_id_idx').on(table.orderId),
  index('craft_quotes_customer_id_idx').on(table.customerId),
  index('craft_quotes_craftsman_id_idx').on(table.craftsmanUserId),
  index('craft_quotes_status_idx').on(table.status),
]);

export const favoriteStores = pgTable('favorite_stores', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  createdAt: text('created_at').notNull(),
}, (table) => [
  uniqueIndex('favorite_stores_user_store_idx').on(table.userId, table.storeId),
  index('favorite_stores_store_id_idx').on(table.storeId),
]);

export const walletTransactions = pgTable(
  'wallet_transactions',
  {
    id: text('id').primaryKey(),
    operationId: text('operation_id'),
    orderId: text('order_id'),
    actorUserId: text('actor_user_id'),
    targetUserId: text('target_user_id'),
    fromUser: text('from_user').notNull(),
    toUser: text('to_user').notNull(),
    walletProvider: text('wallet_provider').$type<WalletProvider>().notNull(),
    referenceCode: text('reference_code').notNull(),
    amount: doublePrecision('amount').notNull(),
    txType: text('tx_type').$type<WalletTransaction['txType']>().notNull(),
    status: text('status').$type<TransactionStatus>().notNull(),
    note: text('note'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('wallet_transactions_operation_id_idx').on(table.operationId),
    index('wallet_transactions_order_id_idx').on(table.orderId),
    index('wallet_transactions_status_idx').on(table.status),
  ]
);

export const chatMessages = pgTable('chat_messages', {
  id: text('id').primaryKey(),
  orderId: text('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  senderId: text('sender_id').notNull(),
  senderName: text('sender_name').notNull(),
  senderRole: text('sender_role').$type<UserRole>().notNull(),
  text: text('text').notNull(),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('chat_messages_order_created_idx').on(table.orderId, table.createdAt),
]);

export const auditLogs = pgTable('audit_logs', {
  id: text('id').primaryKey(),
  actorName: text('actor_name').notNull(),
  actorRole: text('actor_role').$type<UserRole>().notNull(),
  action: text('action').notNull(),
  target: text('target').notNull(),
  severity: text('severity').$type<'info' | 'warning' | 'critical'>().notNull(),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('audit_logs_created_at_idx').on(table.createdAt),
  index('audit_logs_severity_idx').on(table.severity),
]);

export const otpChallenges = pgTable('otp_challenges', {
  phone: text('phone').primaryKey(),
  codeHash: text('code_hash').notNull(),
  role: text('role').$type<UserRole>().notNull(),
  name: text('name').notNull(),
  purpose: text('purpose').$type<'register' | 'reset' | 'login'>().notNull(),
  challengeId: text('challenge_id').notNull().unique(),
  deliveryMode: text('delivery_mode').notNull(),
  whatsappMessageDispatched: boolean('whatsapp_message_dispatched').notNull().default(false),
  whatsappDispatchedAt: text('whatsapp_dispatched_at'),
  telegramChatId: text('telegram_chat_id'),
  expiresAt: integer('expires_at').notNull(),
  attempts: integer('attempts').notNull().default(0),
  verified: boolean('verified').notNull().default(false),
  createdAt: text('created_at').notNull(),
});

export const governorates = pgTable('governorates', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  code: text('code').notNull(),
  baseDeliveryFee: doublePrecision('base_delivery_fee').notNull(),
  active: boolean('active').notNull().default(true),
  districts: jsonb('districts').$type<string[]>().notNull(),
});

export const platformSettings = pgTable('platform_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

// ==========================================
// «كنز أعمال» & «لوحة تحكم مدير المتجر» Tables
// ==========================================

export const storeMembers = pgTable('store_members', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  userId: text('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  userName: text('user_name').notNull(),
  userPhone: text('user_phone').notNull(),
  storeRole: text('store_role').$type<StoreStaffRole>().notNull(),
  permissions: jsonb('permissions').$type<StorePermissionKey[]>().notNull(),
  active: boolean('active').notNull().default(true),
  addedByUserId: text('added_by_user_id').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  index('store_members_store_active_idx').on(table.storeId, table.active),
  index('store_members_user_id_idx').on(table.userId),
]);

export const stockMovements = pgTable(
  'stock_movements',
  {
    id: text('id').primaryKey(),
    storeId: text('store_id')
      .references(() => stores.id, { onDelete: 'cascade' })
      .notNull(),
    productId: text('product_id').notNull(),
    productTitle: text('product_title').notNull(),
    movementType: text('movement_type').$type<StockMovementType>().notNull(),
    qtyDelta: integer('qty_delta').notNull(),
    qtyBefore: integer('qty_before').notNull(),
    qtyAfter: integer('qty_after').notNull(),
    unitName: text('unit_name').notNull(),
    unitQty: integer('unit_qty').notNull(),
    conversionFactor: integer('conversion_factor').notNull().default(1),
    unitCost: doublePrecision('unit_cost'),
    referenceType: text('reference_type'),
    referenceId: text('reference_id'),
    reason: text('reason'),
    operationId: text('operation_id'),
    createdByUserId: text('created_by_user_id').notNull(),
    createdByName: text('created_by_name').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('stock_movements_operation_id_idx').on(table.operationId),
    index('stock_movements_store_created_idx').on(table.storeId, table.createdAt),
    index('stock_movements_product_id_idx').on(table.productId),
  ]
);

export const businessContacts = pgTable('business_contacts', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  contactType: text('contact_type').$type<BusinessContactType>().notNull(),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  companyName: text('company_name'),
  address: text('address'),
  taxNumber: text('tax_number'),
  creditLimit: doublePrecision('credit_limit'),
  receivableBalance: doublePrecision('receivable_balance').notNull().default(0),
  payableBalance: doublePrecision('payable_balance').notNull().default(0),
  notes: text('notes'),
  active: boolean('active').notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  index('business_contacts_store_type_idx').on(table.storeId, table.contactType),
]);

export const businessInvoices = pgTable('business_invoices', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  invoiceNumber: text('invoice_number').notNull(),
  invoiceType: text('invoice_type').$type<BusinessInvoiceType>().notNull(),
  originalInvoiceId: text('original_invoice_id'),
  contactId: text('contact_id'),
  contactName: text('contact_name').notNull(),
  contactPhone: text('contact_phone'),
  items: jsonb('items').$type<BusinessInvoiceItem[]>().notNull(),
  subtotal: doublePrecision('subtotal').notNull(),
  discountTotal: doublePrecision('discount_total').notNull().default(0),
  taxRateBps: integer('tax_rate_bps').notNull().default(0),
  taxAmount: doublePrecision('tax_amount').notNull().default(0),
  extraFee: doublePrecision('extra_fee').notNull().default(0),
  grandTotal: doublePrecision('grand_total').notNull(),
  paidAmount: doublePrecision('paid_amount').notNull().default(0),
  dueAmount: doublePrecision('due_amount').notNull().default(0),
  paymentMethod: text('payment_method').$type<WalletProvider>().notNull(),
  dueDate: text('due_date'),
  status: text('status').$type<BusinessInvoiceStatus>().notNull(),
  notes: text('notes'),
  operationId: text('operation_id'),
  payments: jsonb('payments').$type<BusinessInvoicePayment[]>().notNull(),
  createdByUserId: text('created_by_user_id').notNull(),
  createdByName: text('created_by_name').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  uniqueIndex('business_invoices_store_number_idx').on(table.storeId, table.invoiceNumber),
  uniqueIndex('business_invoices_operation_id_idx').on(table.operationId),
  index('business_invoices_store_status_idx').on(table.storeId, table.status),
]);

export const stocktakeSessions = pgTable('stocktake_sessions', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  sessionNumber: text('session_number').notNull(),
  status: text('status').$type<'draft' | 'approved' | 'cancelled'>().notNull(),
  notes: text('notes'),
  items: jsonb('items').$type<StocktakeItem[]>().notNull(),
  createdByUserId: text('created_by_user_id').notNull(),
  createdByName: text('created_by_name').notNull(),
  approvedByUserId: text('approved_by_user_id'),
  approvedByName: text('approved_by_name'),
  approvedAt: text('approved_at'),
  operationId: text('operation_id'),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('stocktake_sessions_store_status_idx').on(table.storeId, table.status),
]);

export const storeAccounts = pgTable('store_accounts', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  accountType: text('account_type').$type<StoreAccountType>().notNull(),
  balance: doublePrecision('balance').notNull().default(0),
  isSystem: boolean('is_system').notNull().default(false),
  active: boolean('active').notNull().default(true),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('store_accounts_store_code_idx').on(table.storeId, table.code),
]);

export const storeAccountEntries = pgTable('store_account_entries', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  accountId: text('account_id').notNull(),
  accountName: text('account_name').notNull(),
  direction: text('direction').$type<'debit' | 'credit'>().notNull(),
  amount: doublePrecision('amount').notNull(),
  sourceType: text('source_type').notNull(),
  sourceId: text('source_id').notNull(),
  description: text('description').notNull(),
  createdByUserId: text('created_by_user_id').notNull(),
  createdByName: text('created_by_name').notNull(),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('store_account_entries_store_created_idx').on(table.storeId, table.createdAt),
  index('store_account_entries_account_id_idx').on(table.accountId),
]);

export const businessExpenses = pgTable('business_expenses', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  category: text('category').notNull(),
  title: text('title').notNull(),
  amount: doublePrecision('amount').notNull(),
  accountId: text('account_id').notNull(),
  paymentMethod: text('payment_method').$type<WalletProvider>().notNull(),
  referenceCode: text('reference_code'),
  expenseDate: text('expense_date').notNull(),
  notes: text('notes'),
  operationId: text('operation_id'),
  createdByUserId: text('created_by_user_id').notNull(),
  createdByName: text('created_by_name').notNull(),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('business_expenses_store_date_idx').on(table.storeId, table.expenseDate),
]);

export const businessOffers = pgTable('business_offers', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  productId: text('product_id').notNull(),
  productTitle: text('product_title').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  offerPrice: doublePrecision('offer_price').notNull(),
  originalPrice: doublePrecision('original_price').notNull(),
  maxQuantity: integer('max_quantity').notNull(),
  soldQuantity: integer('sold_quantity').notNull().default(0),
  startsAt: text('starts_at').notNull(),
  endsAt: text('ends_at').notNull(),
  status: text('status').$type<BusinessOfferStatus>().notNull(),
  publishedToStorefront: boolean('published_to_storefront').notNull().default(false),
  terms: text('terms'),
  createdByUserId: text('created_by_user_id').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  index('business_offers_store_status_idx').on(table.storeId, table.status),
  index('business_offers_published_ends_idx').on(table.publishedToStorefront, table.endsAt),
]);

export const wholesaleListings = pgTable('wholesale_listings', {
  id: text('id').primaryKey(),
  sellerStoreId: text('seller_store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  sellerStoreName: text('seller_store_name').notNull(),
  productId: text('product_id').notNull(),
  productTitle: text('product_title').notNull(),
  productImage: text('product_image').notNull(),
  unitName: text('unit_name').notNull(),
  conversionFactor: integer('conversion_factor').notNull().default(1),
  minOrderQty: integer('min_order_qty').notNull().default(1),
  baseWholesalePrice: doublePrecision('base_wholesale_price').notNull(),
  tiers: jsonb('tiers').$type<WholesalePriceTier[]>().notNull(),
  notes: text('notes'),
  active: boolean('active').notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  index('wholesale_listings_seller_active_idx').on(table.sellerStoreId, table.active),
]);

export const wholesaleOrders = pgTable('wholesale_orders', {
  id: text('id').primaryKey(),
  orderNumber: text('order_number').notNull(),
  sellerStoreId: text('seller_store_id').notNull(),
  sellerStoreName: text('seller_store_name').notNull(),
  buyerStoreId: text('buyer_store_id').notNull(),
  buyerStoreName: text('buyer_store_name').notNull(),
  buyerUserId: text('buyer_user_id').notNull(),
  items: jsonb('items').$type<WholesaleOrderItem[]>().notNull(),
  subtotal: doublePrecision('subtotal').notNull(),
  requiresDelivery: boolean('requires_delivery').notNull().default(false),
  deliveryFee: doublePrecision('delivery_fee').notNull().default(0),
  platformCommissionPercent: doublePrecision('platform_commission_percent').notNull().default(0),
  platformCommissionAmount: doublePrecision('platform_commission_amount').notNull().default(0),
  sellerNetPayout: doublePrecision('seller_net_payout').notNull(),
  buyerTotalPayable: doublePrecision('buyer_total_payable').notNull(),
  linkedPlatformOrderId: text('linked_platform_order_id'),
  status: text('status').$type<WholesaleOrderStatus>().notNull(),
  paymentNote: text('payment_note'),
  notes: text('notes'),
  operationId: text('operation_id'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  index('wholesale_orders_seller_status_idx').on(table.sellerStoreId, table.status),
  index('wholesale_orders_buyer_status_idx').on(table.buyerStoreId, table.status),
]);

export const wholesaleMessages = pgTable('wholesale_messages', {
  id: text('id').primaryKey(),
  wholesaleOrderId: text('wholesale_order_id')
    .references(() => wholesaleOrders.id, { onDelete: 'cascade' })
    .notNull(),
  senderStoreId: text('sender_store_id').notNull(),
  senderUserId: text('sender_user_id').notNull(),
  senderName: text('sender_name').notNull(),
  text: text('text').notNull(),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('wholesale_messages_order_created_idx').on(table.wholesaleOrderId, table.createdAt),
]);

export const businessAuditLogs = pgTable('business_audit_logs', {
  id: text('id').primaryKey(),
  storeId: text('store_id').notNull(),
  actorUserId: text('actor_user_id').notNull(),
  actorName: text('actor_name').notNull(),
  actorStoreRole: text('actor_store_role').$type<BusinessAuditEntry['actorStoreRole']>().notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').$type<BusinessAuditEntry['entityType']>().notNull(),
  entityId: text('entity_id').notNull(),
  summary: text('summary').notNull(),
  amountImpact: doublePrecision('amount_impact'),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('business_audit_logs_store_created_idx').on(table.storeId, table.createdAt),
]);

export const platformDocuments = pgTable('platform_documents', {
  id: text('id').primaryKey(),
  docType: text('doc_type').$type<'invoice' | 'report' | 'statement'>().notNull(),
  docNumber: text('doc_number').notNull(),
  title: text('title').notNull(),
  issuerName: text('issuer_name').notNull(),
  recipientName: text('recipient_name'),
  recipientPhone: text('recipient_phone'),
  storeId: text('store_id'),
  orderId: text('order_id'),
  totalAmount: doublePrecision('total_amount'),
  summaryText: text('summary_text').notNull(),
  sentByUserId: text('sent_by_user_id').notNull(),
  sentByName: text('sent_by_name').notNull(),
  sentByRole: text('sent_by_role').$type<UserRole>().notNull(),
  status: text('status').$type<'sent' | 'acknowledged'>().notNull().default('sent'),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('platform_documents_store_id_idx').on(table.storeId),
  index('platform_documents_order_id_idx').on(table.orderId),
]);

// ==========================================
// خدمة النقل المباشر وسوق حراج العملاء
// ==========================================

export const directTransportRequests = pgTable('direct_transport_requests', {
  id: text('id').primaryKey(),
  trackingCode: text('tracking_code').notNull().unique(),
  customerId: text('customer_id').notNull(),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  recipientName: text('recipient_name').notNull(),
  recipientPhone: text('recipient_phone').notNull(),
  scope: text('scope').$type<TransportScope>().notNull(),
  vehicleType: text('vehicle_type').$type<TransportVehicleType>().notNull(),
  pricingMode: text('pricing_mode').$type<TransportPricingMode>().notNull(),
  cargoTitle: text('cargo_title').notNull(),
  cargoDescription: text('cargo_description').notNull(),
  estimatedWeightKg: doublePrecision('estimated_weight_kg'),
  fragile: boolean('fragile'),
  pickupGovernorate: text('pickup_governorate').notNull(),
  pickupDistrict: text('pickup_district').notNull(),
  pickupAddress: text('pickup_address').notNull(),
  pickupLat: doublePrecision('pickup_lat'),
  pickupLng: doublePrecision('pickup_lng'),
  dropoffGovernorate: text('dropoff_governorate').notNull(),
  dropoffDistrict: text('dropoff_district').notNull(),
  dropoffAddress: text('dropoff_address').notNull(),
  dropoffLat: doublePrecision('dropoff_lat'),
  dropoffLng: doublePrecision('dropoff_lng'),
  estimatedTariff: doublePrecision('estimated_tariff').notNull(),
  customerBudget: doublePrecision('customer_budget').notNull(),
  agreedPrice: doublePrecision('agreed_price'),
  paymentMethod: text('payment_method').$type<WalletProvider>().notNull(),
  paymentReference: text('payment_reference'),
  paidFromWallet: boolean('paid_from_wallet'),
  status: text('status').$type<DirectTransportStatus>().notNull(),
  driverId: text('driver_id'),
  driverName: text('driver_name'),
  driverPhone: text('driver_phone'),
  linkedOrderId: text('linked_order_id'),
  linkedHarajId: text('linked_haraj_id'),
  notes: text('notes'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  index('direct_transport_status_scope_idx').on(table.status, table.scope),
  index('direct_transport_customer_idx').on(table.customerId),
  index('direct_transport_driver_idx').on(table.driverId),
]);

export const transportBids = pgTable('transport_bids', {
  id: text('id').primaryKey(),
  requestId: text('request_id')
    .references(() => directTransportRequests.id, { onDelete: 'cascade' })
    .notNull(),
  driverId: text('driver_id').notNull(),
  driverName: text('driver_name').notNull(),
  driverPhone: text('driver_phone').notNull(),
  driverRating: doublePrecision('driver_rating').notNull().default(5),
  vehicleType: text('vehicle_type').$type<TransportVehicleType>().notNull(),
  vehicleLabel: text('vehicle_label').notNull(),
  bidAmount: doublePrecision('bid_amount').notNull(),
  etaMinutes: integer('eta_minutes').notNull(),
  note: text('note'),
  status: text('status').$type<TransportBidStatus>().notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  index('transport_bids_request_status_idx').on(table.requestId, table.status),
  index('transport_bids_driver_idx').on(table.driverId),
]);

export const harajListings = pgTable('haraj_listings', {
  id: text('id').primaryKey(),
  sellerId: text('seller_id').notNull(),
  sellerName: text('seller_name').notNull(),
  sellerPhone: text('seller_phone').notNull(),
  sellerRating: doublePrecision('seller_rating').notNull().default(5),
  title: text('title').notNull(),
  description: text('description').notNull(),
  category: text('category').$type<HarajCategory>().notNull(),
  condition: text('condition').$type<HarajCondition>().notNull(),
  price: doublePrecision('price').notNull(),
  negotiable: boolean('negotiable').notNull().default(true),
  governorate: text('governorate').notNull(),
  district: text('district').notNull(),
  address: text('address'),
  images: jsonb('images').$type<string[]>().notNull(),
  suggestedVehicle: text('suggested_vehicle').$type<TransportVehicleType>().notNull(),
  status: text('status').$type<HarajListingStatus>().notNull(),
  escrowOrderId: text('escrow_order_id'),
  viewsCount: integer('views_count').notNull().default(0),
  reportsCount: integer('reports_count').notNull().default(0),
  moderationNote: text('moderation_note'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  index('haraj_listings_status_cat_gov_idx').on(table.status, table.category, table.governorate),
  index('haraj_listings_seller_idx').on(table.sellerId),
  index('haraj_listings_created_at_idx').on(table.createdAt),
]);

export const harajMessages = pgTable('haraj_messages', {
  id: text('id').primaryKey(),
  listingId: text('listing_id')
    .references(() => harajListings.id, { onDelete: 'cascade' })
    .notNull(),
  senderId: text('sender_id').notNull(),
  senderName: text('sender_name').notNull(),
  senderRole: text('sender_role').$type<UserRole>().notNull(),
  offerAmount: doublePrecision('offer_amount'),
  text: text('text').notNull(),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('haraj_messages_listing_created_idx').on(table.listingId, table.createdAt),
]);

export const harajReports = pgTable('haraj_reports', {
  id: text('id').primaryKey(),
  listingId: text('listing_id')
    .references(() => harajListings.id, { onDelete: 'cascade' })
    .notNull(),
  listingTitle: text('listing_title').notNull(),
  reporterId: text('reporter_id').notNull(),
  reporterName: text('reporter_name').notNull(),
  reason: text('reason').notNull(),
  details: text('details'),
  status: text('status').$type<HarajReportStatus>().notNull(),
  reviewedByName: text('reviewed_by_name'),
  reviewedAt: text('reviewed_at'),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('haraj_reports_listing_status_idx').on(table.listingId, table.status),
]);

export const realEstateAds = pgTable('real_estate_ads', {
  id: text('id').primaryKey(),
  trackingCode: text('tracking_code').notNull(),
  publisherId: text('publisher_id').notNull(),
  publisherName: text('publisher_name').notNull(),
  publisherPhone: text('publisher_phone').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  category: text('category').$type<RealEstateCategory>().notNull(),
  listingType: text('listing_type').$type<RealEstateListingType>().notNull(),
  price: doublePrecision('price').notNull(),
  currency: text('currency').$type<SupportedCurrencyCode>().notNull().default('YER'),
  periodLabel: text('period_label'),
  areaSquareMeters: doublePrecision('area_square_meters'),
  areaLocalMeasure: text('area_local_measure'),
  roomsCount: integer('rooms_count'),
  bathroomsCount: integer('bathrooms_count'),
  floorsCount: integer('floors_count'),
  furnishingStatus: text('furnishing_status').$type<'furnished' | 'unfurnished' | 'semi_furnished'>(),
  amenities: jsonb('amenities').$type<string[]>().notNull(),
  governorate: text('governorate').notNull(),
  district: text('district').notNull(),
  address: text('address').notNull(),
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  images: jsonb('images').$type<string[]>().notNull(),
  videoUrl: text('video_url'),
  listingFee: doublePrecision('listing_fee').notNull(),
  feeWalletProvider: text('fee_wallet_provider').$type<WalletProvider>().notNull(),
  feePaymentReference: text('fee_payment_reference').notNull(),
  paymentReceiptPhoto: text('payment_receipt_photo'),
  durationDays: integer('duration_days').notNull().default(30),
  status: text('status').$type<RealEstateAdStatus>().notNull(),
  rejectionReason: text('rejection_reason'),
  moderationNote: text('moderation_note'),
  approvedAt: text('approved_at'),
  approvedByName: text('approved_by_name'),
  expiresAt: text('expires_at'),
  renewedCount: integer('renewed_count').notNull().default(0),
  lastRenewedAt: text('last_renewed_at'),
  viewsCount: integer('views_count').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  index('real_estate_status_filter_idx').on(table.status, table.category, table.listingType, table.governorate),
  index('real_estate_publisher_idx').on(table.publisherId),
  index('real_estate_expires_at_idx').on(table.expiresAt),
]);

export const driverWallets = pgTable('driver_wallets', {
  driverId: text('driver_id').primaryKey().references(() => users.id),
  driverName: text('driver_name'),
  driverPhone: text('driver_phone'),
  creditLimit: doublePrecision('credit_limit').notNull().default(50000.0),
  currentCashCustody: doublePrecision('current_cash_custody').notNull().default(0.0),
  availableEarnings: doublePrecision('available_earnings').notNull().default(0.0),
  status: text('status').$type<DriverWalletStatus>().notNull().default('ACTIVE'),
  tier: text('tier').$type<DriverTier>().notNull().default('BRONZE'),
  onTimeDeliveryRate: doublePrecision('on_time_delivery_rate').notNull().default(98.0),
  remittanceComplianceScore: doublePrecision('remittance_compliance_score').notNull().default(100.0),
  totalOrdersDelivered: integer('total_orders_delivered').notNull().default(0),
  lastRemittanceAt: text('last_remittance_at'),
  updatedAt: text('updated_at').notNull(),
});

export const customerTrustScores = pgTable('customer_trust_scores', {
  customerId: text('customer_id').primaryKey().references(() => users.id),
  phone: text('phone').notNull(),
  completedOrdersCount: integer('completed_orders_count').notNull().default(0),
  rejectedCodCount: integer('rejected_cod_count').notNull().default(0),
  isCodBlocked: boolean('is_cod_blocked').notNull().default(false),
  trustScore: doublePrecision('trust_score').notNull().default(100.0),
  lastHighValueOtpVerifiedAt: text('last_high_value_otp_verified_at'),
  updatedAt: text('updated_at').notNull(),
});

// ==========================================
// Upgrade Tables: Growth, Loyalty, Reconciliation, Offline Idempotency & Semantic Search
// ==========================================

export const coupons = pgTable(
  'coupons',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull(),
    storeId: text('store_id'),
    title: text('title').notNull(),
    discountType: text('discount_type').$type<'percent' | 'fixed'>().notNull(),
    discountValue: doublePrecision('discount_value').notNull(),
    maxDiscountYer: doublePrecision('max_discount_yer'),
    minSubtotalYer: doublePrecision('min_subtotal_yer').notNull().default(0),
    usageLimitTotal: integer('usage_limit_total'),
    usageLimitPerUser: integer('usage_limit_per_user').notNull().default(1),
    usedCount: integer('used_count').notNull().default(0),
    active: boolean('active').notNull().default(true),
    startsAt: text('starts_at'),
    expiresAt: text('expires_at'),
    createdByUserId: text('created_by_user_id'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('coupons_code_idx').on(table.code),
    index('coupons_store_active_idx').on(table.storeId, table.active),
  ]
);

export const couponRedemptions = pgTable(
  'coupon_redemptions',
  {
    id: text('id').primaryKey(),
    couponId: text('coupon_id').notNull(),
    code: text('code').notNull(),
    orderId: text('order_id'),
    userId: text('user_id').notNull(),
    discountAppliedYer: doublePrecision('discount_applied_yer').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('coupon_redemptions_coupon_user_idx').on(table.couponId, table.userId),
    index('coupon_redemptions_order_idx').on(table.orderId),
  ]
);

export const loyaltyLedger = pgTable(
  'loyalty_ledger',
  {
    id: text('id').primaryKey(),
    operationId: text('operation_id'),
    userId: text('user_id').notNull(),
    orderId: text('order_id'),
    entryType: text('entry_type')
      .$type<'earn' | 'redeem' | 'expire' | 'adjust'>()
      .notNull(),
    points: integer('points').notNull(),
    balanceAfter: integer('balance_after').notNull(),
    note: text('note'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('loyalty_ledger_operation_id_idx').on(table.operationId),
    index('loyalty_ledger_user_id_idx').on(table.userId),
  ]
);

export const settlementBatches = pgTable(
  'settlement_batches',
  {
    id: text('id').primaryKey(),
    batchCode: text('batch_code').notNull(),
    periodStart: text('period_start').notNull(),
    periodEnd: text('period_end').notNull(),
    totalOrders: integer('total_orders').notNull().default(0),
    grossVolumeYer: doublePrecision('gross_volume_yer').notNull().default(0),
    platformCommissionYer: doublePrecision('platform_commission_yer').notNull().default(0),
    merchantNetYer: doublePrecision('merchant_net_yer').notNull().default(0),
    driverNetYer: doublePrecision('driver_net_yer').notNull().default(0),
    discrepancyYer: doublePrecision('discrepancy_yer').notNull().default(0),
    discrepancyCount: integer('discrepancy_count').notNull().default(0),
    status: text('status')
      .$type<'draft' | 'approved' | 'paid' | 'discrepancy'>()
      .notNull()
      .default('draft'),
    notes: text('notes'),
    createdByName: text('created_by_name'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('settlement_batches_code_idx').on(table.batchCode),
    index('settlement_batches_status_idx').on(table.status),
  ]
);

export const offlineOperations = pgTable(
  'offline_operations',
  {
    operationId: text('operation_id').primaryKey(),
    userId: text('user_id').notNull(),
    actionType: text('action_type').notNull(),
    endpoint: text('endpoint').notNull(),
    status: text('status')
      .$type<'applied' | 'conflict' | 'rejected'>()
      .notNull()
      .default('applied'),
    responseSummary: jsonb('response_summary').$type<Record<string, unknown>>(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('offline_operations_user_id_idx').on(table.userId)]
);

export const productEmbeddings = pgTable(
  'product_embeddings',
  {
    productId: text('product_id').primaryKey(),
    modelName: text('model_name').notNull(),
    textHash: text('text_hash').notNull(),
    vector: jsonb('vector').$type<number[]>().notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('product_embeddings_model_idx').on(table.modelName)]
);

// ==========================================
// Engagement, Retention, Persistent Notifications, Analytics & Reviews Tables
// ==========================================

export const reviews = pgTable(
  'reviews',
  {
    id: text('id').primaryKey(),
    targetType: text('target_type').$type<'store' | 'product' | 'craftsman'>().notNull(),
    targetId: text('target_id').notNull(),
    storeId: text('store_id'),
    authorId: text('author_id').notNull(),
    authorName: text('author_name').notNull(),
    rating: integer('rating').notNull(),
    comment: text('comment').notNull().default(''),
    verifiedPurchase: boolean('verified_purchase').notNull().default(false),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('reviews_target_idx').on(table.targetType, table.targetId),
    index('reviews_store_idx').on(table.storeId),
    index('reviews_author_idx').on(table.authorId),
  ]
);

export const notifications = pgTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    type: text('type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    section: text('section'),
    orderId: text('order_id'),
    storeId: text('store_id'),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    read: boolean('read').notNull().default(false),
    readAt: text('read_at'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('notifications_user_read_created_idx').on(table.userId, table.read, table.createdAt),
    index('notifications_type_created_idx').on(table.type, table.createdAt),
  ]
);

export const analyticsEvents = pgTable(
  'analytics_events',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    sessionId: text('session_id'),
    userId: text('user_id'),
    isGuest: boolean('is_guest').notNull().default(true),
    storeId: text('store_id'),
    productId: text('product_id'),
    categoryId: text('category_id'),
    storyId: text('story_id'),
    dealId: text('deal_id'),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    searchQuery: text('search_query'),
    resultCount: integer('result_count'),
    qty: integer('qty'),
    value: doublePrecision('value'),
    reason: text('reason'),
    occurredAt: text('occurred_at').notNull(),
  },
  (table) => [
    index('analytics_events_name_occurred_idx').on(table.name, table.occurredAt),
    index('analytics_events_session_idx').on(table.sessionId),
    index('analytics_events_user_idx').on(table.userId),
    index('analytics_events_occurred_idx').on(table.occurredAt),
  ]
);

export const merchantStories = pgTable(
  'merchant_stories',
  {
    id: text('id').primaryKey(),
    authorUserId: text('author_user_id').notNull(),
    storeId: text('store_id'),
    authorName: text('author_name').notNull(),
    authorAvatar: text('author_avatar'),
    mediaType: text('media_type').$type<'image' | 'video'>().notNull().default('image'),
    mediaUrl: text('media_url').notNull(),
    caption: text('caption').notNull(),
    ctaLabel: text('cta_label'),
    linkedEntityType: text('linked_entity_type').$type<'product' | 'store' | 'haraj' | 'real_estate' | 'flash_deal'>(),
    linkedEntityId: text('linked_entity_id'),
    viewsCount: integer('views_count').notNull().default(0),
    likesCount: integer('likes_count').notNull().default(0),
    active: boolean('active').notNull().default(true),
    expiresAt: text('expires_at').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('merchant_stories_active_expires_idx').on(table.active, table.expiresAt),
    index('merchant_stories_store_idx').on(table.storeId),
  ]
);

export const storyInteractions = pgTable(
  'story_interactions',
  {
    id: text('id').primaryKey(),
    storyId: text('story_id')
      .references(() => merchantStories.id, { onDelete: 'cascade' })
      .notNull(),
    actorKey: text('actor_key').notNull(),
    userId: text('user_id'),
    interactionType: text('interaction_type').$type<'view' | 'like' | 'click'>().notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('story_interactions_unique_idx').on(table.storyId, table.actorKey, table.interactionType),
    index('story_interactions_story_idx').on(table.storyId),
  ]
);

export const flashDeals = pgTable(
  'flash_deals',
  {
    id: text('id').primaryKey(),
    storeId: text('store_id').notNull(),
    storeName: text('store_name').notNull(),
    productId: text('product_id').notNull(),
    title: text('title').notNull(),
    image: text('image').notNull(),
    originalPrice: doublePrecision('original_price').notNull(),
    dealPrice: doublePrecision('deal_price').notNull(),
    allocatedQty: integer('allocated_qty').notNull().default(20),
    claimedQty: integer('claimed_qty').notNull().default(0),
    startsAt: text('starts_at').notNull(),
    endsAt: text('ends_at').notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('flash_deals_active_ends_idx').on(table.active, table.endsAt),
    index('flash_deals_store_idx').on(table.storeId),
  ]
);

export const userFavorites = pgTable(
  'user_favorites',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    entityType: text('entity_type').$type<'product' | 'haraj' | 'real_estate' | 'store'>().notNull(),
    entityId: text('entity_id').notNull(),
    title: text('title').notNull(),
    image: text('image'),
    savedPrice: doublePrecision('saved_price'),
    lastNotifiedPrice: doublePrecision('last_notified_price'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('user_favorites_unique_idx').on(table.userId, table.entityType, table.entityId),
    index('user_favorites_entity_idx').on(table.entityType, table.entityId),
  ]
);

export const entityFollows = pgTable(
  'entity_follows',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    entityType: text('entity_type').$type<'store' | 'craftsman' | 'seller'>().notNull(),
    entityId: text('entity_id').notNull(),
    entityName: text('entity_name').notNull(),
    notifyOnNewOffer: boolean('notify_on_new_offer').notNull().default(true),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('entity_follows_unique_idx').on(table.userId, table.entityType, table.entityId),
    index('entity_follows_entity_idx').on(table.entityType, table.entityId),
  ]
);

export const savedSearches = pgTable(
  'saved_searches',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    query: text('query').notNull(),
    section: text('section').$type<'storefront' | 'haraj' | 'real_estate'>().notNull().default('storefront'),
    categoryFilter: text('category_filter'),
    governorateFilter: text('governorate_filter'),
    maxPrice: doublePrecision('max_price'),
    alertEnabled: boolean('alert_enabled').notNull().default(true),
    lastMatchedAt: text('last_matched_at'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('saved_searches_user_idx').on(table.userId),
    index('saved_searches_alert_section_idx').on(table.alertEnabled, table.section),
  ]
);

export const recentlyViewed = pgTable(
  'recently_viewed',
  {
    id: text('id').primaryKey(),
    actorKey: text('actor_key').notNull(),
    userId: text('user_id'),
    entityType: text('entity_type').$type<'product' | 'store' | 'haraj' | 'real_estate'>().notNull(),
    entityId: text('entity_id').notNull(),
    title: text('title').notNull(),
    image: text('image'),
    price: doublePrecision('price'),
    category: text('category'),
    viewedAt: text('viewed_at').notNull(),
  },
  (table) => [
    uniqueIndex('recently_viewed_actor_entity_idx').on(table.actorKey, table.entityType, table.entityId),
    index('recently_viewed_actor_time_idx').on(table.actorKey, table.viewedAt),
    index('recently_viewed_user_time_idx').on(table.userId, table.viewedAt),
  ]
);

export const engagementMissions = pgTable(
  'engagement_missions',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    cadence: text('cadence').$type<'daily' | 'weekly'>().notNull().default('daily'),
    actionType: text('action_type')
      .$type<'check_in' | 'view_story' | 'save_favorite' | 'follow_store' | 'search' | 'complete_order'>()
      .notNull(),
    targetCount: integer('target_count').notNull().default(1),
    rewardPoints: integer('reward_points').notNull().default(20),
    badgeCode: text('badge_code'),
    active: boolean('active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(1),
  },
  (table) => [
    uniqueIndex('engagement_missions_code_idx').on(table.code),
    index('engagement_missions_active_sort_idx').on(table.active, table.sortOrder),
  ]
);

export const userMissionProgress = pgTable(
  'user_mission_progress',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    missionCode: text('mission_code').notNull(),
    periodKey: text('period_key').notNull(),
    progressCount: integer('progress_count').notNull().default(0),
    completed: boolean('completed').notNull().default(false),
    claimed: boolean('claimed').notNull().default(false),
    claimedAt: text('claimed_at'),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('user_mission_progress_unique_idx').on(table.userId, table.missionCode, table.periodKey),
    index('user_mission_progress_user_period_idx').on(table.userId, table.periodKey),
  ]
);

export const userEngagementStreaks = pgTable(
  'user_engagement_streaks',
  {
    userId: text('user_id').primaryKey(),
    currentStreak: integer('current_streak').notNull().default(0),
    longestStreak: integer('longest_streak').notNull().default(0),
    lastCheckInDate: text('last_check_in_date'),
    badges: jsonb('badges').$type<string[]>().notNull(),
    totalMissionsCompleted: integer('total_missions_completed').notNull().default(0),
    updatedAt: text('updated_at').notNull(),
  }
);

export const healthcareFacilities = pgTable(
  'healthcare_facilities',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id').notNull(),
    name: text('name').notNull(),
    facilityType: text('facility_type').notNull(),
    governorate: text('governorate').notNull(),
    district: text('district').notNull(),
    address: text('address').notNull(),
    phone: text('phone').notNull(),
    whatsapp: text('whatsapp'),
    description: text('description').notNull(),
    specialties: jsonb('specialties').$type<string[]>().notNull(),
    services: jsonb('services')
      .$type<Array<{ id: string; name: string; priceYer?: number | null; durationMinutes?: number | null }>>()
      .notNull(),
    consultationFeeYer: integer('consultation_fee_yer').notNull().default(0),
    workingHours: text('working_hours').notNull(),
    emergency24h: boolean('emergency_24h').notNull().default(false),
    verified: boolean('verified').notNull().default(false),
    active: boolean('active').notNull().default(true),
    rating: doublePrecision('rating').notNull().default(4.8),
    image: text('image'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('hc_facilities_type_gov_idx').on(table.facilityType, table.governorate),
    index('hc_facilities_active_idx').on(table.active),
  ]
);

export const healthcareAppointments = pgTable(
  'healthcare_appointments',
  {
    id: text('id').primaryKey(),
    bookingCode: text('booking_code').notNull(),
    facilityId: text('facility_id').notNull(),
    facilityName: text('facility_name').notNull(),
    userId: text('user_id').notNull(),
    patientName: text('patient_name').notNull(),
    patientPhone: text('patient_phone').notNull(),
    patientAge: integer('patient_age'),
    specialty: text('specialty').notNull(),
    serviceName: text('service_name').notNull(),
    appointmentDate: text('appointment_date').notNull(),
    timeSlot: text('time_slot').notNull(),
    notes: text('notes'),
    feeYer: integer('fee_yer').notNull().default(0),
    status: text('status').notNull().default('pending'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('hc_appointments_user_idx').on(table.userId),
    index('hc_appointments_facility_idx').on(table.facilityId),
  ]
);

export const jobListings = pgTable(
  'job_listings',
  {
    id: text('id').primaryKey(),
    posterId: text('poster_id').notNull(),
    companyName: text('company_name').notNull(),
    companyLogo: text('company_logo'),
    title: text('title').notNull(),
    category: text('category').notNull(),
    workType: text('work_type').notNull(),
    governorate: text('governorate').notNull(),
    district: text('district'),
    salaryMinYer: integer('salary_min_yer'),
    salaryMaxYer: integer('salary_max_yer'),
    salaryNegotiable: boolean('salary_negotiable').notNull().default(true),
    description: text('description').notNull(),
    requirements: jsonb('requirements').$type<string[]>().notNull(),
    contactPhone: text('contact_phone'),
    contactEmail: text('contact_email'),
    deadline: text('deadline'),
    verified: boolean('verified').notNull().default(false),
    status: text('status').notNull().default('open'),
    applicantsCount: integer('applicants_count').notNull().default(0),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('job_listings_status_cat_idx').on(table.status, table.category),
    index('job_listings_gov_idx').on(table.governorate),
  ]
);

export const jobApplications = pgTable(
  'job_applications',
  {
    id: text('id').primaryKey(),
    jobId: text('job_id').notNull(),
    jobTitle: text('job_title').notNull(),
    companyName: text('company_name').notNull(),
    applicantUserId: text('applicant_user_id').notNull(),
    fullName: text('full_name').notNull(),
    phone: text('phone').notNull(),
    email: text('email'),
    city: text('city').notNull(),
    experienceYears: integer('experience_years').notNull().default(0),
    coverMessage: text('cover_message').notNull(),
    resumeUrl: text('resume_url'),
    status: text('status').notNull().default('submitted'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('job_applications_unique_idx').on(table.jobId, table.applicantUserId),
    index('job_applications_applicant_idx').on(table.applicantUserId),
  ]
);

// Helper Characters 3D Voice Platform Tables
export const helperCharacterProfiles = pgTable(
  'helper_character_profiles',
  {
    sectionKey: text('section_key').primaryKey(),
    enabled: boolean('enabled').notNull().default(true),
    mascotId: text('mascot_id').notNull(),
    nameAr: text('name_ar').notNull(),
    roleAr: text('role_ar'),
    greetingAr: text('greeting_ar').notNull(),
    accentHex: text('accent_hex'),
    ringHex: text('ring_hex'),
    voiceHint: text('voice_hint'),
    updatedBy: text('updated_by'),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('helper_char_profiles_enabled_idx').on(table.enabled)]
);

export const helperCharacterKnowledge = pgTable(
  'helper_character_knowledge',
  {
    id: text('id').primaryKey(),
    sectionKey: text('section_key').notNull().default('all'),
    triggerPhrase: text('trigger_phrase').notNull(),
    replyAr: text('reply_ar').notNull(),
    actionKind: text('action_kind'),
    targetSection: text('target_section'),
    requiredPermission: text('required_permission'),
    priority: integer('priority').notNull().default(10),
    enabled: boolean('enabled').notNull().default(true),
    hitCount: integer('hit_count').notNull().default(0),
    createdBy: text('created_by'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('helper_char_knowledge_section_idx').on(table.sectionKey, table.enabled),
    index('helper_char_knowledge_priority_idx').on(table.priority),
  ]
);

export const helperCharacterEvents = pgTable(
  'helper_character_events',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    userRole: text('user_role').notNull(),
    sectionKey: text('section_key').notNull(),
    eventKind: text('event_kind').notNull(),
    spokenText: text('spoken_text'),
    actionKind: text('action_kind'),
    success: boolean('success').notNull().default(true),
    latencyMs: integer('latency_ms'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('helper_char_events_section_idx').on(table.sectionKey),
    index('helper_char_events_created_idx').on(table.createdAt),
    index('helper_char_events_user_idx').on(table.userId),
  ]
);

export const helperCharacterMemories = pgTable(
  'helper_character_memories',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    sectionKey: text('section_key').notNull().default('global'),
    preferredPaused: boolean('preferred_paused').notNull().default(false),
    posX: integer('pos_x'),
    posY: integer('pos_y'),
    lastGreetingAt: text('last_greeting_at'),
    frequentCommandsJson: jsonb('frequent_commands_json').$type<string[]>().default([]),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('helper_char_memories_user_sec_idx').on(table.userId, table.sectionKey),
  ]
);

// Drizzle Relations
export const usersRelations = relations(users, ({ many }) => ({
  stores: many(stores),
  favorites: many(favoriteStores),
}));

export const storesRelations = relations(stores, ({ one, many }) => ({
  owner: one(users, {
    fields: [stores.ownerId],
    references: [users.id],
  }),
  products: many(products),
  quotes: many(craftQuotes),
  favorites: many(favoriteStores),
}));

export const productsRelations = relations(products, ({ one }) => ({
  store: one(stores, {
    fields: [products.storeId],
    references: [stores.id],
  }),
}));

export const ordersRelations = relations(orders, ({ many }) => ({
  messages: many(chatMessages),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  order: one(orders, {
    fields: [chatMessages.orderId],
    references: [orders.id],
  }),
}));

export const craftQuotesRelations = relations(craftQuotes, ({ one }) => ({
  store: one(stores, {
    fields: [craftQuotes.storeId],
    references: [stores.id],
  }),
}));

export const favoriteStoresRelations = relations(favoriteStores, ({ one }) => ({
  user: one(users, {
    fields: [favoriteStores.userId],
    references: [users.id],
  }),
  store: one(stores, {
    fields: [favoriteStores.storeId],
    references: [stores.id],
  }),
}));
