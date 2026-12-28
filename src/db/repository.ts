import crypto from 'node:crypto';
import { eq, notInArray, sql } from 'drizzle-orm';
import { chunkArray } from '../../server/hardening';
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
  DirectTransportRequest,
  FavoriteStore,
  HarajListing,
  HarajMessage,
  HarajReport,
  OtpGatewaySettings,
  PlatformCategory,
  PlatformDocumentDispatch,
  PlatformOrder,
  PlatformUser,
  ProductItem,
  RealEstateAd,
  SecurityAuditLog,
  StockMovement,
  StocktakeSession,
  StoreAccount,
  StoreAccountEntry,
  StoreMember,
  StoreVendor,
  TransportDriverBid,
  WalletTransaction,
  WholesaleListing,
  WholesaleOrder,
  WholesaleOrderMessage,
  YemenGovernorate,
} from '../types/platform.ts';
import { db, isSqlConfigured, withPgRetry } from './index.ts';
import {
  auditLogs,
  barcodeCatalog,
  businessAuditLogs,
  businessContacts,
  businessExpenses,
  businessInvoices,
  businessOffers,
  categories,
  chatMessages,
  craftQuotes,
  directTransportRequests,
  favoriteStores,
  governorates,
  harajListings,
  harajMessages,
  harajReports,
  orders,
  platformDocuments,
  platformSettings,
  products,
  realEstateAds,
  stockMovements,
  stocktakeSessions,
  storeAccountEntries,
  storeAccounts,
  storeMembers,
  stores,
  transportBids,
  users,
  walletTransactions,
  wholesaleListings,
  wholesaleMessages,
  wholesaleOrders,
} from './schema.ts';

export interface SqlPlatformSnapshot {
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
  platformDocuments?: PlatformDocumentDispatch[];
  directTransportRequests?: DirectTransportRequest[];
  transportBids?: TransportDriverBid[];
  harajListings?: HarajListing[];
  harajMessages?: HarajMessage[];
  harajReports?: HarajReport[];
  contentReports?: ContentReport[];
  realEstateAds?: RealEstateAd[];
}

function hashSegment(value: unknown): string {
  return crypto
    .createHash('sha1')
    .update(JSON.stringify(value))
    .digest('hex');
}

export async function upsertUserByUid(
  uid: string,
  email: string,
  fallback?: Partial<PlatformUser>
) {
  if (!isSqlConfigured()) return null;
  try {
    const now = new Date().toISOString();
    const id = fallback?.id || `usr-fb-${uid.slice(0, 12)}`;
    const result = await db
      .insert(users)
      .values({
        id,
        uid,
        username: fallback?.username || email.split('@')[0] || id,
        name: fallback?.name || email.split('@')[0] || 'مستخدم جديد',
        phone: fallback?.phone || '',
        email,
        role: fallback?.role || 'customer',
        governorate: fallback?.governorate || 'أمانة العاصمة',
        district: fallback?.district || 'السبعين',
        whatsappVerified: fallback?.whatsappVerified ?? true,
        accountStatus: fallback?.accountStatus || 'pending_approval',
        walletBalance: fallback?.walletBalance ?? 0,
        preferredWallet: fallback?.preferredWallet || 'jaib',
        walletNumber: fallback?.walletNumber || '',
        rating: fallback?.rating ?? 5,
        createdAt: fallback?.createdAt || now,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
        },
      })
      .returning();

    return result[0] || null;
  } catch (error) {
    console.error('Database query failed during user upsert:', error);
    throw new Error('تعذر مزامنة بيانات المستخدم مع قاعدة البيانات.', {
      cause: error,
    });
  }
}

export async function loadPlatformStateFromSql(): Promise<SqlPlatformSnapshot | null> {
  if (!isSqlConfigured()) return null;
  try {
    const [
      userRows,
      catRows,
      storeRows,
      productRows,
      barcodeRows,
      orderRows,
      quoteRows,
      favRows,
      txRows,
      chatRows,
      auditRows,
      govRows,
      settingsRows,
      memberRows,
      movementRows,
      contactRows,
      invoiceRows,
      stocktakeRows,
      accountRows,
      entryRows,
      expenseRows,
      offerRows,
      wlListingRows,
      wlOrderRows,
      wlMsgRows,
      bizAuditRows,
      platformDocRows,
      dtRows,
      bidRows,
      harajRows,
      hMsgRows,
      hReportRows,
      realEstateRows,
    ] = await Promise.all([
      db.select().from(users),
      db.select().from(categories),
      db.select().from(stores),
      db.select().from(products),
      db.select().from(barcodeCatalog),
      db.select().from(orders),
      db.select().from(craftQuotes),
      db.select().from(favoriteStores),
      db.select().from(walletTransactions),
      db.select().from(chatMessages),
      db.select().from(auditLogs),
      db.select().from(governorates),
      db.select().from(platformSettings),
      db.select().from(storeMembers),
      db.select().from(stockMovements),
      db.select().from(businessContacts),
      db.select().from(businessInvoices),
      db.select().from(stocktakeSessions),
      db.select().from(storeAccounts),
      db.select().from(storeAccountEntries),
      db.select().from(businessExpenses),
      db.select().from(businessOffers),
      db.select().from(wholesaleListings),
      db.select().from(wholesaleOrders),
      db.select().from(wholesaleMessages),
      db.select().from(businessAuditLogs),
      db.select().from(platformDocuments),
      db.select().from(directTransportRequests),
      db.select().from(transportBids),
      db.select().from(harajListings),
      db.select().from(harajMessages),
      db.select().from(harajReports),
      db.select().from(realEstateAds),
    ]);

    if (userRows.length === 0) {
      return null;
    }

    const configRow = settingsRows.find((r) => r.key === 'commission_config');
    const otpRow = settingsRows.find((r) => r.key === 'otp_gateway_settings');
    const contentReportsRow = settingsRows.find((r) => r.key === 'content_reports_v1');
    const moderationMetaRow = settingsRows.find((r) => r.key === 'moderation_meta_v1');
    const moderationMeta = (moderationMetaRow?.value || {}) as {
      products?: Record<string, Partial<ProductItem>>;
      harajListings?: Record<string, Partial<HarajListing>>;
      realEstateAds?: Record<string, Partial<RealEstateAd>>;
      users?: Record<string, Partial<PlatformUser>>;
    };

    return {
      users: userRows.map((u) => ({
        id: u.id,
        uid: u.uid ?? undefined,
        username: u.username ?? undefined,
        passwordHash: u.passwordHash ?? undefined,
        tokenVersion: u.tokenVersion,
        mustResetPassword: u.mustResetPassword,
        name: u.name,
        phone: u.phone,
        email: u.email ?? undefined,
        role: u.role,
        staffTitle: u.staffTitle ?? undefined,
        permissions: u.permissions ?? undefined,
        governorate: u.governorate,
        district: u.district,
        savedAddress: u.savedAddress ?? undefined,
        whatsappVerified: u.whatsappVerified,
        accountStatus: u.accountStatus,
        walletBalance: u.walletBalance,
        preferredWallet: u.preferredWallet,
        walletNumber: u.walletNumber,
        isOnline: u.isOnline ?? undefined,
        vehicleType: u.vehicleType ?? undefined,
        nationalIdPhoto: u.nationalIdPhoto ?? undefined,
        vehicleDocsPhoto: u.vehicleDocsPhoto ?? undefined,
        craftSpecialty: u.craftSpecialty ?? undefined,
        craftBio: u.craftBio ?? undefined,
        craftExperienceYears: u.craftExperienceYears ?? undefined,
        craftWarrantyDays: u.craftWarrantyDays ?? undefined,
        craftWorkingHours: u.craftWorkingHours ?? undefined,
        craftEmergencyAvailable: u.craftEmergencyAvailable ?? undefined,
        rating: u.rating,
        ...(moderationMeta.users?.[u.id] || {}),
        createdAt: u.createdAt,
      })),
      categories: catRows.map((c) => ({
        id: c.id,
        name: c.name,
        parentId: c.parentId ?? null,
        description: c.description ?? undefined,
        vendorType: c.vendorType ?? undefined,
        sortOrder: c.sortOrder,
        active: c.active,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      })),
      stores: storeRows.map((s) => ({
        id: s.id,
        ownerId: s.ownerId,
        name: s.name,
        vendorType: s.vendorType,
        category: s.category,
        subCategory: s.subCategory ?? undefined,
        categoryId: s.categoryId ?? undefined,
        subCategoryId: s.subCategoryId ?? undefined,
        governorate: s.governorate,
        district: s.district,
        description: s.description,
        image: s.image,
        rating: s.rating,
        deliveryMinutes: s.deliveryMinutes,
        verified: s.verified,
        isOpen: s.isOpen,
        commissionOverridePercent: s.commissionOverridePercent ?? undefined,
        craftSpecialty: s.craftSpecialty ?? undefined,
        experienceYears: s.experienceYears ?? undefined,
        warrantyDays: s.warrantyDays ?? undefined,
        workingHours: s.workingHours ?? undefined,
        emergencyService: s.emergencyService ?? undefined,
        baseInspectionFee: s.baseInspectionFee ?? undefined,
        portfolioImages: s.portfolioImages ?? undefined,
        businessSettings: s.businessSettings ?? undefined,
        invoiceSeq: s.invoiceSeq ?? 0,
        wholesaleSeq: s.wholesaleSeq ?? 0,
      })),
      products: productRows.map((p) => ({
        id: p.id,
        storeId: p.storeId,
        barcode: p.barcode ?? undefined,
        sku: p.sku ?? undefined,
        title: p.title,
        description: p.description,
        price: p.price,
        purchasePrice: p.purchasePrice ?? undefined,
        unitLabel: p.unitLabel,
        baseUnit: p.baseUnit ?? undefined,
        unitConversions: p.unitConversions ?? undefined,
        stockQty: p.stockQty ?? undefined,
        minStock: p.minStock ?? undefined,
        supplierId: p.supplierId ?? undefined,
        trackInventory: p.trackInventory ?? undefined,
        category: p.category,
        subCategory: p.subCategory ?? undefined,
        categoryId: p.categoryId ?? undefined,
        subCategoryId: p.subCategoryId ?? undefined,
        image: p.image,
        videoUrl: p.videoUrl ?? undefined,
        inStock: p.inStock,
        isService: p.isService ?? undefined,
        estimatedDurationMinutes: p.estimatedDurationMinutes ?? undefined,
        warrantyIncluded: p.warrantyIncluded ?? undefined,
        ...(moderationMeta.products?.[p.id] || {}),
      })),
      barcodeCatalog: barcodeRows.map((b) => ({
        barcode: b.barcode,
        title: b.title,
        description: b.description,
        defaultPrice: b.defaultPrice,
        unitLabel: b.unitLabel,
        category: b.category,
        subCategory: b.subCategory ?? undefined,
        categoryId: b.categoryId ?? undefined,
        subCategoryId: b.subCategoryId ?? undefined,
        image: b.image,
        videoUrl: b.videoUrl ?? undefined,
        updatedAt: b.updatedAt,
      })),
      orders: orderRows.map((o) => ({
        id: o.id,
        trackingCode: o.trackingCode,
        customerId: o.customerId,
        customerName: o.customerName,
        customerPhone: o.customerPhone,
        storeId: o.storeId,
        storeName: o.storeName,
        vendorType: o.vendorType,
        pickupGovernorate: o.pickupGovernorate,
        pickupDistrict: o.pickupDistrict,
        dropoffGovernorate: o.dropoffGovernorate,
        dropoffDistrict: o.dropoffDistrict,
        dropoffAddress: o.dropoffAddress,
        coordinates: o.coordinates,
        items: o.items,
        paymentMethod: o.paymentMethod,
        paymentReference: o.paymentReference ?? undefined,
        paidFromWallet: o.paidFromWallet ?? undefined,
        customerConfirmedReceipt: o.customerConfirmedReceipt ?? undefined,
        customerRating: o.customerRating ?? undefined,
        status: o.status,
        driverId: o.driverId ?? undefined,
        driverName: o.driverName ?? undefined,
        driverPhone: o.driverPhone ?? undefined,
        financials: o.financials,
        settlementStatus: o.settlementStatus,
        escrowStage: o.escrowStage ?? undefined,
        paymentVerificationStatus: o.paymentVerificationStatus ?? undefined,
        deliveryPin: o.deliveryPin ?? undefined,
        pickupPin: o.pickupPin ?? undefined,
        disputeStatus: o.disputeStatus ?? undefined,
        disputeReason: o.disputeReason ?? undefined,
        disputeOpenedBy: o.disputeOpenedBy ?? undefined,
        disputeResolvedNote: o.disputeResolvedNote ?? undefined,
        escrowVerifiedAt: o.escrowVerifiedAt ?? undefined,
        escrowReleasedAt: o.escrowReleasedAt ?? undefined,
        scheduledDate: o.scheduledDate ?? undefined,
        scheduledSlot: o.scheduledSlot ?? undefined,
        craftInspectionNotes: o.craftInspectionNotes ?? undefined,
        sourceKind: o.sourceKind ?? undefined,
        fulfillmentMode: o.dropoffAddress?.startsWith('استلام مباشر من مقر المتجر')
          ? 'pickup'
          : undefined,
        sellerUserId: o.sellerUserId ?? undefined,
        linkedTransportId: o.linkedTransportId ?? undefined,
        linkedHarajId: o.linkedHarajId ?? undefined,
        createdAt: o.createdAt,
        updatedAt: o.updatedAt,
      })),
      craftQuotes: quoteRows.map((q) => ({
        id: q.id,
        orderId: q.orderId ?? undefined,
        customerId: q.customerId,
        customerName: q.customerName,
        customerPhone: q.customerPhone,
        craftsmanUserId: q.craftsmanUserId,
        storeId: q.storeId,
        storeName: q.storeName,
        serviceCategory: q.serviceCategory,
        problemTitle: q.problemTitle,
        problemDescription: q.problemDescription,
        governorate: q.governorate,
        district: q.district,
        address: q.address,
        preferredDate: q.preferredDate ?? undefined,
        preferredSlot: q.preferredSlot ?? undefined,
        urgency: q.urgency,
        quotedAmount: q.quotedAmount ?? undefined,
        estimatedDurationMinutes: q.estimatedDurationMinutes ?? undefined,
        warrantyDays: q.warrantyDays ?? undefined,
        craftsmanNotes: q.craftsmanNotes ?? undefined,
        status: q.status,
        createdAt: q.createdAt,
        updatedAt: q.updatedAt,
      })),
      favoriteStores: favRows.map((f) => ({
        id: f.id,
        userId: f.userId,
        storeId: f.storeId,
        createdAt: f.createdAt,
      })),
      transactions: txRows.map((t) => ({
        id: t.id,
        orderId: t.orderId ?? undefined,
        actorUserId: t.actorUserId ?? undefined,
        targetUserId: t.targetUserId ?? undefined,
        fromUser: t.fromUser,
        toUser: t.toUser,
        walletProvider: t.walletProvider,
        referenceCode: t.referenceCode,
        amount: t.amount,
        txType: t.txType,
        status: t.status,
        note: t.note ?? undefined,
        createdAt: t.createdAt,
      })),
      chatMessages: chatRows.map((m) => ({
        id: m.id,
        orderId: m.orderId,
        senderId: m.senderId,
        senderName: m.senderName,
        senderRole: m.senderRole,
        text: m.text,
        createdAt: m.createdAt,
      })),
      auditLogs: auditRows.map((a) => ({
        id: a.id,
        actorName: a.actorName,
        actorRole: a.actorRole,
        action: a.action,
        target: a.target,
        severity: a.severity,
        createdAt: a.createdAt,
      })),
      governorates: govRows.map((g) => ({
        id: g.id,
        name: g.name,
        code: g.code,
        baseDeliveryFee: g.baseDeliveryFee,
        active: g.active,
        districts: g.districts,
      })),
      config: (configRow?.value || {}) as unknown as CommissionConfig,
      otpGatewaySettings: otpRow?.value as unknown as OtpGatewaySettings | undefined,
      storeMembers: memberRows.map((m) => ({
        id: m.id,
        storeId: m.storeId,
        userId: m.userId,
        userName: m.userName,
        userPhone: m.userPhone,
        storeRole: m.storeRole,
        permissions: m.permissions,
        active: m.active,
        addedByUserId: m.addedByUserId,
        createdAt: m.createdAt,
        updatedAt: m.updatedAt,
      })),
      stockMovements: movementRows.map((sm) => ({
        id: sm.id,
        storeId: sm.storeId,
        productId: sm.productId,
        productTitle: sm.productTitle,
        movementType: sm.movementType,
        qtyDelta: sm.qtyDelta,
        qtyBefore: sm.qtyBefore,
        qtyAfter: sm.qtyAfter,
        unitName: sm.unitName,
        unitQty: sm.unitQty,
        conversionFactor: sm.conversionFactor,
        unitCost: sm.unitCost ?? undefined,
        referenceType: (sm.referenceType as StockMovement['referenceType']) ?? undefined,
        referenceId: sm.referenceId ?? undefined,
        reason: sm.reason ?? undefined,
        operationId: sm.operationId ?? undefined,
        createdByUserId: sm.createdByUserId,
        createdByName: sm.createdByName,
        createdAt: sm.createdAt,
      })),
      businessContacts: contactRows.map((c) => ({
        id: c.id,
        storeId: c.storeId,
        contactType: c.contactType,
        name: c.name,
        phone: c.phone,
        companyName: c.companyName ?? undefined,
        address: c.address ?? undefined,
        taxNumber: c.taxNumber ?? undefined,
        creditLimit: c.creditLimit ?? undefined,
        receivableBalance: c.receivableBalance,
        payableBalance: c.payableBalance,
        notes: c.notes ?? undefined,
        active: c.active,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      })),
      businessInvoices: invoiceRows.map((inv) => ({
        id: inv.id,
        storeId: inv.storeId,
        invoiceNumber: inv.invoiceNumber,
        invoiceType: inv.invoiceType,
        originalInvoiceId: inv.originalInvoiceId ?? undefined,
        contactId: inv.contactId ?? undefined,
        contactName: inv.contactName,
        contactPhone: inv.contactPhone ?? undefined,
        items: inv.items,
        subtotal: inv.subtotal,
        discountTotal: inv.discountTotal,
        taxRateBps: inv.taxRateBps,
        taxAmount: inv.taxAmount,
        extraFee: inv.extraFee,
        grandTotal: inv.grandTotal,
        paidAmount: inv.paidAmount,
        dueAmount: inv.dueAmount,
        paymentMethod: inv.paymentMethod,
        dueDate: inv.dueDate ?? undefined,
        status: inv.status,
        notes: inv.notes ?? undefined,
        operationId: inv.operationId ?? undefined,
        payments: inv.payments,
        createdByUserId: inv.createdByUserId,
        createdByName: inv.createdByName,
        createdAt: inv.createdAt,
        updatedAt: inv.updatedAt,
      })),
      stocktakeSessions: stocktakeRows.map((st) => ({
        id: st.id,
        storeId: st.storeId,
        sessionNumber: st.sessionNumber,
        status: st.status,
        notes: st.notes ?? undefined,
        items: st.items,
        createdByUserId: st.createdByUserId,
        createdByName: st.createdByName,
        approvedByUserId: st.approvedByUserId ?? undefined,
        approvedByName: st.approvedByName ?? undefined,
        approvedAt: st.approvedAt ?? undefined,
        operationId: st.operationId ?? undefined,
        createdAt: st.createdAt,
      })),
      storeAccounts: accountRows.map((a) => ({
        id: a.id,
        storeId: a.storeId,
        code: a.code,
        name: a.name,
        accountType: a.accountType,
        balance: a.balance,
        isSystem: a.isSystem,
        active: a.active,
        createdAt: a.createdAt,
      })),
      storeAccountEntries: entryRows.map((e) => ({
        id: e.id,
        storeId: e.storeId,
        accountId: e.accountId,
        accountName: e.accountName,
        direction: e.direction,
        amount: e.amount,
        sourceType: e.sourceType as StoreAccountEntry['sourceType'],
        sourceId: e.sourceId,
        description: e.description,
        createdByUserId: e.createdByUserId,
        createdByName: e.createdByName,
        createdAt: e.createdAt,
      })),
      businessExpenses: expenseRows.map((ex) => ({
        id: ex.id,
        storeId: ex.storeId,
        category: ex.category,
        title: ex.title,
        amount: ex.amount,
        accountId: ex.accountId,
        paymentMethod: ex.paymentMethod,
        referenceCode: ex.referenceCode ?? undefined,
        expenseDate: ex.expenseDate,
        notes: ex.notes ?? undefined,
        operationId: ex.operationId ?? undefined,
        createdByUserId: ex.createdByUserId,
        createdByName: ex.createdByName,
        createdAt: ex.createdAt,
      })),
      businessOffers: offerRows.map((of) => ({
        id: of.id,
        storeId: of.storeId,
        productId: of.productId,
        productTitle: of.productTitle,
        title: of.title,
        description: of.description ?? undefined,
        offerPrice: of.offerPrice,
        originalPrice: of.originalPrice,
        maxQuantity: of.maxQuantity,
        soldQuantity: of.soldQuantity,
        startsAt: of.startsAt,
        endsAt: of.endsAt,
        status: of.status,
        publishedToStorefront: of.publishedToStorefront,
        terms: of.terms ?? undefined,
        createdByUserId: of.createdByUserId,
        createdAt: of.createdAt,
        updatedAt: of.updatedAt,
      })),
      wholesaleListings: wlListingRows.map((wl) => ({
        id: wl.id,
        sellerStoreId: wl.sellerStoreId,
        sellerStoreName: wl.sellerStoreName,
        productId: wl.productId,
        productTitle: wl.productTitle,
        productImage: wl.productImage,
        unitName: wl.unitName,
        conversionFactor: wl.conversionFactor,
        minOrderQty: wl.minOrderQty,
        baseWholesalePrice: wl.baseWholesalePrice,
        tiers: wl.tiers,
        notes: wl.notes ?? undefined,
        active: wl.active,
        createdAt: wl.createdAt,
        updatedAt: wl.updatedAt,
      })),
      wholesaleOrders: wlOrderRows.map((wo) => ({
        id: wo.id,
        orderNumber: wo.orderNumber,
        sellerStoreId: wo.sellerStoreId,
        sellerStoreName: wo.sellerStoreName,
        buyerStoreId: wo.buyerStoreId,
        buyerStoreName: wo.buyerStoreName,
        buyerUserId: wo.buyerUserId,
        items: wo.items,
        subtotal: wo.subtotal,
        requiresDelivery: wo.requiresDelivery,
        deliveryFee: wo.deliveryFee,
        platformCommissionPercent: wo.platformCommissionPercent,
        platformCommissionAmount: wo.platformCommissionAmount,
        sellerNetPayout: wo.sellerNetPayout,
        buyerTotalPayable: wo.buyerTotalPayable,
        linkedPlatformOrderId: wo.linkedPlatformOrderId ?? undefined,
        status: wo.status,
        paymentNote: wo.paymentNote ?? undefined,
        notes: wo.notes ?? undefined,
        operationId: wo.operationId ?? undefined,
        createdAt: wo.createdAt,
        updatedAt: wo.updatedAt,
      })),
      wholesaleMessages: wlMsgRows.map((wm) => ({
        id: wm.id,
        wholesaleOrderId: wm.wholesaleOrderId,
        senderStoreId: wm.senderStoreId,
        senderUserId: wm.senderUserId,
        senderName: wm.senderName,
        text: wm.text,
        createdAt: wm.createdAt,
      })),
      businessAuditLogs: bizAuditRows.map((ba) => ({
        id: ba.id,
        storeId: ba.storeId,
        actorUserId: ba.actorUserId,
        actorName: ba.actorName,
        actorStoreRole: ba.actorStoreRole,
        action: ba.action,
        entityType: ba.entityType,
        entityId: ba.entityId,
        summary: ba.summary,
        amountImpact: ba.amountImpact ?? undefined,
        createdAt: ba.createdAt,
      })),
      platformDocuments: platformDocRows.map((d) => ({
        id: d.id,
        docType: d.docType,
        docNumber: d.docNumber,
        title: d.title,
        issuerName: d.issuerName,
        recipientName: d.recipientName ?? undefined,
        recipientPhone: d.recipientPhone ?? undefined,
        storeId: d.storeId ?? undefined,
        orderId: d.orderId ?? undefined,
        totalAmount: d.totalAmount ?? undefined,
        summaryText: d.summaryText,
        sentByUserId: d.sentByUserId,
        sentByName: d.sentByName,
        sentByRole: d.sentByRole,
        status: d.status,
        createdAt: d.createdAt,
      })),
      directTransportRequests: dtRows.map((dt) => ({
        id: dt.id,
        trackingCode: dt.trackingCode,
        customerId: dt.customerId,
        customerName: dt.customerName,
        customerPhone: dt.customerPhone,
        recipientName: dt.recipientName,
        recipientPhone: dt.recipientPhone,
        scope: dt.scope,
        vehicleType: dt.vehicleType,
        pricingMode: dt.pricingMode,
        cargoTitle: dt.cargoTitle,
        cargoDescription: dt.cargoDescription,
        estimatedWeightKg: dt.estimatedWeightKg ?? undefined,
        fragile: dt.fragile ?? undefined,
        pickupGovernorate: dt.pickupGovernorate,
        pickupDistrict: dt.pickupDistrict,
        pickupAddress: dt.pickupAddress,
        pickupLat: dt.pickupLat ?? undefined,
        pickupLng: dt.pickupLng ?? undefined,
        dropoffGovernorate: dt.dropoffGovernorate,
        dropoffDistrict: dt.dropoffDistrict,
        dropoffAddress: dt.dropoffAddress,
        dropoffLat: dt.dropoffLat ?? undefined,
        dropoffLng: dt.dropoffLng ?? undefined,
        estimatedTariff: dt.estimatedTariff,
        customerBudget: dt.customerBudget,
        agreedPrice: dt.agreedPrice ?? undefined,
        paymentMethod: dt.paymentMethod,
        paymentReference: dt.paymentReference ?? undefined,
        paidFromWallet: dt.paidFromWallet ?? undefined,
        status: dt.status,
        driverId: dt.driverId ?? undefined,
        driverName: dt.driverName ?? undefined,
        driverPhone: dt.driverPhone ?? undefined,
        linkedOrderId: dt.linkedOrderId ?? undefined,
        linkedHarajId: dt.linkedHarajId ?? undefined,
        notes: dt.notes ?? undefined,
        createdAt: dt.createdAt,
        updatedAt: dt.updatedAt,
      })),
      transportBids: bidRows.map((b) => ({
        id: b.id,
        requestId: b.requestId,
        driverId: b.driverId,
        driverName: b.driverName,
        driverPhone: b.driverPhone,
        driverRating: b.driverRating,
        vehicleType: b.vehicleType,
        vehicleLabel: b.vehicleLabel,
        bidAmount: b.bidAmount,
        etaMinutes: b.etaMinutes,
        note: b.note ?? undefined,
        status: b.status,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
      })),
      harajListings: harajRows.map((h) => ({
        id: h.id,
        sellerId: h.sellerId,
        sellerName: h.sellerName,
        sellerPhone: h.sellerPhone,
        sellerRating: h.sellerRating,
        title: h.title,
        description: h.description,
        category: h.category,
        condition: h.condition,
        price: h.price,
        negotiable: h.negotiable,
        governorate: h.governorate,
        district: h.district,
        address: h.address ?? undefined,
        images: h.images,
        suggestedVehicle: h.suggestedVehicle,
        status: h.status,
        escrowOrderId: h.escrowOrderId ?? undefined,
        viewsCount: h.viewsCount,
        reportsCount: h.reportsCount,
        moderationNote: h.moderationNote ?? undefined,
        ...(moderationMeta.harajListings?.[h.id] || {}),
        createdAt: h.createdAt,
        updatedAt: h.updatedAt,
      })),
      harajMessages: hMsgRows.map((m) => ({
        id: m.id,
        listingId: m.listingId,
        senderId: m.senderId,
        senderName: m.senderName,
        senderRole: m.senderRole,
        offerAmount: m.offerAmount ?? undefined,
        text: m.text,
        createdAt: m.createdAt,
      })),
      harajReports: hReportRows.map((r) => ({
        id: r.id,
        listingId: r.listingId,
        listingTitle: r.listingTitle,
        reporterId: r.reporterId,
        reporterName: r.reporterName,
        reason: r.reason,
        details: r.details ?? undefined,
        status: r.status,
        reviewedByName: r.reviewedByName ?? undefined,
        reviewedAt: r.reviewedAt ?? undefined,
        createdAt: r.createdAt,
      })),
      contentReports: Array.isArray(contentReportsRow?.value)
        ? (contentReportsRow.value as unknown as ContentReport[])
        : [],
      realEstateAds: realEstateRows.map((re) => ({
        id: re.id,
        trackingCode: re.trackingCode,
        publisherId: re.publisherId,
        publisherName: re.publisherName,
        publisherPhone: re.publisherPhone,
        title: re.title,
        description: re.description,
        category: re.category,
        listingType: re.listingType,
        price: re.price,
        currency: re.currency,
        periodLabel: re.periodLabel ?? undefined,
        areaSquareMeters: re.areaSquareMeters ?? undefined,
        areaLocalMeasure: re.areaLocalMeasure ?? undefined,
        roomsCount: re.roomsCount ?? undefined,
        bathroomsCount: re.bathroomsCount ?? undefined,
        floorsCount: re.floorsCount ?? undefined,
        furnishingStatus: re.furnishingStatus ?? undefined,
        amenities: re.amenities,
        governorate: re.governorate,
        district: re.district,
        address: re.address,
        lat: re.lat ?? undefined,
        lng: re.lng ?? undefined,
        images: re.images,
        videoUrl: re.videoUrl ?? undefined,
        listingFee: re.listingFee,
        feeWalletProvider: re.feeWalletProvider,
        feePaymentReference: re.feePaymentReference,
        paymentReceiptPhoto: re.paymentReceiptPhoto ?? undefined,
        durationDays: re.durationDays,
        status: re.status,
        rejectionReason: re.rejectionReason ?? undefined,
        moderationNote: re.moderationNote ?? undefined,
        approvedAt: re.approvedAt ?? undefined,
        approvedByName: re.approvedByName ?? undefined,
        expiresAt: re.expiresAt ?? undefined,
        renewedCount: re.renewedCount,
        lastRenewedAt: re.lastRenewedAt ?? undefined,
        viewsCount: re.viewsCount,
        ...(moderationMeta.realEstateAds?.[re.id] || {}),
        createdAt: re.createdAt,
        updatedAt: re.updatedAt,
      })),
    };
  } catch (error) {
    console.error('Database query failed during state hydration:', error);
    throw new Error('تعذر تحميل بيانات المنصة من قاعدة البيانات.', {
      cause: error,
    });
  }
}

function extractModerationMeta(snapshot: SqlPlatformSnapshot) {
  const productsMeta: Record<string, Partial<ProductItem>> = {};
  for (const p of snapshot.products) {
    if (
      (p.moderationStatus && p.moderationStatus !== 'approved') ||
      p.moderationReason ||
      (p.moderationFlags && p.moderationFlags.length > 0) ||
      (p.reportsCount && p.reportsCount > 0) ||
      p.moderatedAt ||
      p.moderatedByName ||
      typeof p.sortOrder === 'number' ||
      typeof p.isFeatured === 'boolean' ||
      p.createdAt ||
      p.updatedAt
    ) {
      productsMeta[p.id] = {
        ...(p.moderationStatus ? { moderationStatus: p.moderationStatus } : {}),
        ...(p.moderationReason ? { moderationReason: p.moderationReason } : {}),
        ...(p.moderationFlags?.length ? { moderationFlags: p.moderationFlags } : {}),
        ...(p.reportsCount ? { reportsCount: p.reportsCount } : {}),
        ...(p.moderatedAt ? { moderatedAt: p.moderatedAt } : {}),
        ...(p.moderatedByName ? { moderatedByName: p.moderatedByName } : {}),
        ...(typeof p.sortOrder === 'number' ? { sortOrder: p.sortOrder } : {}),
        ...(typeof p.isFeatured === 'boolean' ? { isFeatured: p.isFeatured } : {}),
        ...(p.createdAt ? { createdAt: p.createdAt } : {}),
        ...(p.updatedAt ? { updatedAt: p.updatedAt } : {}),
      };
    }
  }

  const harajMeta: Record<string, Partial<HarajListing>> = {};
  for (const h of snapshot.harajListings || []) {
    if (
      (h.moderationStatus && h.moderationStatus !== 'approved') ||
      (h.moderationFlags && h.moderationFlags.length > 0) ||
      h.moderatedAt ||
      h.moderatedByName ||
      h.expiresAt ||
      typeof h.durationDays === 'number' ||
      typeof h.listingFee === 'number' ||
      h.feePaymentReference ||
      (h.renewedCount && h.renewedCount > 0) ||
      h.lastRenewedAt
    ) {
      harajMeta[h.id] = {
        ...(h.moderationStatus ? { moderationStatus: h.moderationStatus } : {}),
        ...(h.moderationFlags?.length ? { moderationFlags: h.moderationFlags } : {}),
        ...(h.moderatedAt ? { moderatedAt: h.moderatedAt } : {}),
        ...(h.moderatedByName ? { moderatedByName: h.moderatedByName } : {}),
        ...(h.expiresAt ? { expiresAt: h.expiresAt } : {}),
        ...(typeof h.durationDays === 'number' ? { durationDays: h.durationDays } : {}),
        ...(typeof h.listingFee === 'number' ? { listingFee: h.listingFee } : {}),
        ...(h.feePaymentReference ? { feePaymentReference: h.feePaymentReference } : {}),
        ...(h.renewedCount ? { renewedCount: h.renewedCount } : {}),
        ...(h.lastRenewedAt ? { lastRenewedAt: h.lastRenewedAt } : {}),
      };
    }
  }

  const realEstateMeta: Record<string, Partial<RealEstateAd>> = {};
  for (const re of snapshot.realEstateAds || []) {
    if (
      (re.moderationStatus && re.moderationStatus !== 'approved') ||
      (re.moderationFlags && re.moderationFlags.length > 0) ||
      (re.reportsCount && re.reportsCount > 0) ||
      re.moderatedAt ||
      re.moderatedByName
    ) {
      realEstateMeta[re.id] = {
        ...(re.moderationStatus ? { moderationStatus: re.moderationStatus } : {}),
        ...(re.moderationFlags?.length ? { moderationFlags: re.moderationFlags } : {}),
        ...(re.reportsCount ? { reportsCount: re.reportsCount } : {}),
        ...(re.moderatedAt ? { moderatedAt: re.moderatedAt } : {}),
        ...(re.moderatedByName ? { moderatedByName: re.moderatedByName } : {}),
      };
    }
  }

  const usersMeta: Record<string, Partial<PlatformUser>> = {};
  for (const u of snapshot.users) {
    if (
      (u.warningsCount && u.warningsCount > 0) ||
      u.postingRestrictedUntil ||
      (u.harajPublishedCount && u.harajPublishedCount > 0) ||
      u.harajFreeAdConsumedAt ||
      u.harajSubscriptionExpiresAt ||
      (u.realEstatePublishedCount && u.realEstatePublishedCount > 0) ||
      u.realEstateFreeAdConsumedAt ||
      u.realEstateSubscriptionExpiresAt ||
      (u.jobsPublishedCount && u.jobsPublishedCount > 0) ||
      u.jobsFreeAdConsumedAt
    ) {
      usersMeta[u.id] = {
        ...(u.warningsCount ? { warningsCount: u.warningsCount } : {}),
        ...(u.postingRestrictedUntil
          ? { postingRestrictedUntil: u.postingRestrictedUntil }
          : {}),
        ...(u.harajPublishedCount ? { harajPublishedCount: u.harajPublishedCount } : {}),
        ...(u.harajFreeAdConsumedAt
          ? { harajFreeAdConsumedAt: u.harajFreeAdConsumedAt }
          : {}),
        ...(u.harajSubscriptionExpiresAt
          ? { harajSubscriptionExpiresAt: u.harajSubscriptionExpiresAt }
          : {}),
        ...(u.realEstatePublishedCount
          ? { realEstatePublishedCount: u.realEstatePublishedCount }
          : {}),
        ...(u.realEstateFreeAdConsumedAt
          ? { realEstateFreeAdConsumedAt: u.realEstateFreeAdConsumedAt }
          : {}),
        ...(u.realEstateSubscriptionExpiresAt
          ? { realEstateSubscriptionExpiresAt: u.realEstateSubscriptionExpiresAt }
          : {}),
        ...(u.jobsPublishedCount ? { jobsPublishedCount: u.jobsPublishedCount } : {}),
        ...(u.jobsFreeAdConsumedAt
          ? { jobsFreeAdConsumedAt: u.jobsFreeAdConsumedAt }
          : {}),
      };
    }
  }

  return {
    products: productsMeta,
    harajListings: harajMeta,
    realEstateAds: realEstateMeta,
    users: usersMeta,
  };
}

export class SqlStateSyncTracker {
  private lastHashes: Record<string, string> = {};

  private buildHashes(snapshot: SqlPlatformSnapshot): Record<string, string> {
    return {
      users: hashSegment(snapshot.users),
      categories: hashSegment(snapshot.categories),
      stores: hashSegment(snapshot.stores),
      products: hashSegment(snapshot.products),
      barcodeCatalog: hashSegment(snapshot.barcodeCatalog),
      orders: hashSegment(snapshot.orders),
      craftQuotes: hashSegment(snapshot.craftQuotes),
      favoriteStores: hashSegment(snapshot.favoriteStores),
      transactions: hashSegment(snapshot.transactions),
      chatMessages: hashSegment(snapshot.chatMessages),
      auditLogs: hashSegment(snapshot.auditLogs),
      governorates: hashSegment(snapshot.governorates),
      config: hashSegment(snapshot.config),
      otpGatewaySettings: hashSegment(snapshot.otpGatewaySettings || null),
      storeMembers: hashSegment(snapshot.storeMembers),
      stockMovements: hashSegment(snapshot.stockMovements),
      businessContacts: hashSegment(snapshot.businessContacts),
      businessInvoices: hashSegment(snapshot.businessInvoices),
      stocktakeSessions: hashSegment(snapshot.stocktakeSessions),
      storeAccounts: hashSegment(snapshot.storeAccounts),
      storeAccountEntries: hashSegment(snapshot.storeAccountEntries),
      businessExpenses: hashSegment(snapshot.businessExpenses),
      businessOffers: hashSegment(snapshot.businessOffers),
      wholesaleListings: hashSegment(snapshot.wholesaleListings),
      wholesaleOrders: hashSegment(snapshot.wholesaleOrders),
      wholesaleMessages: hashSegment(snapshot.wholesaleMessages),
      businessAuditLogs: hashSegment(snapshot.businessAuditLogs),
      platformDocuments: hashSegment(snapshot.platformDocuments || []),
      directTransportRequests: hashSegment(snapshot.directTransportRequests || []),
      transportBids: hashSegment(snapshot.transportBids || []),
      harajListings: hashSegment(snapshot.harajListings || []),
      harajMessages: hashSegment(snapshot.harajMessages || []),
      harajReports: hashSegment(snapshot.harajReports || []),
      contentReports: hashSegment(snapshot.contentReports || []),
      moderationMeta: hashSegment(extractModerationMeta(snapshot)),
      realEstateAds: hashSegment(snapshot.realEstateAds || []),
    };
  }

  seedHashes(snapshot: SqlPlatformSnapshot): void {
    this.lastHashes = this.buildHashes(snapshot);
  }

  async syncChanges(
    snapshot: SqlPlatformSnapshot,
    forceAll = false
  ): Promise<void> {
    if (!isSqlConfigured()) return;

    const nextHashes = this.buildHashes(snapshot);

    const changed = (key: string) =>
      forceAll || this.lastHashes[key] !== nextHashes[key];

    const anyChanged = Object.keys(nextHashes).some(changed);
    if (!anyChanged) return;

    try {
      const now = new Date().toISOString();
      await withPgRetry(() => db.transaction(async (tx) => {
        if (changed('users')) {
          const ids = snapshot.users.map((u) => u.id);
          for (const batch of chunkArray(snapshot.users, 100)) {
            await tx
              .insert(users)
              .values(
                batch.map((u) => ({
                  id: u.id,
                  uid: u.uid ?? null,
                  username: u.username ?? null,
                  passwordHash: u.passwordHash ?? null,
                  tokenVersion: u.tokenVersion ?? 1,
                  mustResetPassword: Boolean(u.mustResetPassword),
                  name: u.name,
                  phone: u.phone,
                  email: u.email ?? null,
                  role: u.role,
                  staffTitle: u.staffTitle ?? null,
                  permissions: u.permissions ?? null,
                  governorate: u.governorate,
                  district: u.district,
                  savedAddress: u.savedAddress ?? null,
                  whatsappVerified: Boolean(u.whatsappVerified),
                  accountStatus: u.accountStatus,
                  walletBalance: Number(u.walletBalance) || 0,
                  preferredWallet: u.preferredWallet || 'jaib',
                  walletNumber: u.walletNumber || '',
                  isOnline: u.isOnline ?? null,
                  vehicleType: u.vehicleType ?? null,
                  nationalIdPhoto: u.nationalIdPhoto ?? null,
                  vehicleDocsPhoto: u.vehicleDocsPhoto ?? null,
                  craftSpecialty: u.craftSpecialty ?? null,
                  craftBio: u.craftBio ?? null,
                  craftExperienceYears: u.craftExperienceYears ?? null,
                  craftWarrantyDays: u.craftWarrantyDays ?? null,
                  craftWorkingHours: u.craftWorkingHours ?? null,
                  craftEmergencyAvailable: u.craftEmergencyAvailable ?? null,
                  rating: Number(u.rating) || 5,
                  createdAt: u.createdAt,
                }))
              )
              .onConflictDoUpdate({
                target: users.id,
                set: {
                  uid: sql`excluded.uid`,
                  username: sql`excluded.username`,
                  passwordHash: sql`excluded.password_hash`,
                  tokenVersion: sql`excluded.token_version`,
                  mustResetPassword: sql`excluded.must_reset_password`,
                  name: sql`excluded.name`,
                  phone: sql`excluded.phone`,
                  email: sql`excluded.email`,
                  role: sql`excluded.role`,
                  staffTitle: sql`excluded.staff_title`,
                  permissions: sql`excluded.permissions`,
                  governorate: sql`excluded.governorate`,
                  district: sql`excluded.district`,
                  savedAddress: sql`excluded.saved_address`,
                  whatsappVerified: sql`excluded.whatsapp_verified`,
                  accountStatus: sql`excluded.account_status`,
                  walletBalance: sql`excluded.wallet_balance`,
                  preferredWallet: sql`excluded.preferred_wallet`,
                  walletNumber: sql`excluded.wallet_number`,
                  isOnline: sql`excluded.is_online`,
                  vehicleType: sql`excluded.vehicle_type`,
                  nationalIdPhoto: sql`excluded.national_id_photo`,
                  vehicleDocsPhoto: sql`excluded.vehicle_docs_photo`,
                  craftSpecialty: sql`excluded.craft_specialty`,
                  craftBio: sql`excluded.craft_bio`,
                  craftExperienceYears: sql`excluded.craft_experience_years`,
                  craftWarrantyDays: sql`excluded.craft_warranty_days`,
                  craftWorkingHours: sql`excluded.craft_working_hours`,
                  craftEmergencyAvailable: sql`excluded.craft_emergency_available`,
                  rating: sql`excluded.rating`,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(users).where(notInArray(users.id, ids));
          } else {
            await tx.delete(users);
          }
        }

        if (changed('categories')) {
          const ids = snapshot.categories.map((c) => c.id);
          for (const c of snapshot.categories) {
            await tx
              .insert(categories)
              .values({
                id: c.id,
                name: c.name,
                parentId: c.parentId ?? null,
                description: c.description ?? null,
                vendorType: c.vendorType ?? 'all',
                sortOrder: c.sortOrder,
                active: c.active,
                createdAt: c.createdAt,
                updatedAt: c.updatedAt,
              })
              .onConflictDoUpdate({
                target: categories.id,
                set: {
                  name: c.name,
                  parentId: c.parentId ?? null,
                  description: c.description ?? null,
                  vendorType: c.vendorType ?? 'all',
                  sortOrder: c.sortOrder,
                  active: c.active,
                  updatedAt: c.updatedAt,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(categories).where(notInArray(categories.id, ids));
          } else {
            await tx.delete(categories);
          }
        }

        if (changed('stores')) {
          const ids = snapshot.stores.map((s) => s.id);
          for (const s of snapshot.stores) {
            await tx
              .insert(stores)
              .values({
                id: s.id,
                ownerId: s.ownerId,
                name: s.name,
                vendorType: s.vendorType,
                category: s.category,
                subCategory: s.subCategory ?? null,
                categoryId: s.categoryId ?? null,
                subCategoryId: s.subCategoryId ?? null,
                governorate: s.governorate,
                district: s.district,
                description: s.description,
                image: s.image,
                rating: s.rating,
                deliveryMinutes: s.deliveryMinutes,
                verified: s.verified,
                isOpen: s.isOpen,
                commissionOverridePercent: s.commissionOverridePercent ?? null,
                craftSpecialty: s.craftSpecialty ?? null,
                experienceYears: s.experienceYears ?? null,
                warrantyDays: s.warrantyDays ?? null,
                workingHours: s.workingHours ?? null,
                emergencyService: s.emergencyService ?? null,
                baseInspectionFee: s.baseInspectionFee ?? null,
                portfolioImages: s.portfolioImages ?? null,
                businessSettings: s.businessSettings ?? null,
                invoiceSeq: s.invoiceSeq ?? 0,
                wholesaleSeq: s.wholesaleSeq ?? 0,
              })
              .onConflictDoUpdate({
                target: stores.id,
                set: {
                  ownerId: s.ownerId,
                  name: s.name,
                  vendorType: s.vendorType,
                  category: s.category,
                  subCategory: s.subCategory ?? null,
                  categoryId: s.categoryId ?? null,
                  subCategoryId: s.subCategoryId ?? null,
                  governorate: s.governorate,
                  district: s.district,
                  description: s.description,
                  image: s.image,
                  rating: s.rating,
                  deliveryMinutes: s.deliveryMinutes,
                  verified: s.verified,
                  isOpen: s.isOpen,
                  commissionOverridePercent: s.commissionOverridePercent ?? null,
                  craftSpecialty: s.craftSpecialty ?? null,
                  experienceYears: s.experienceYears ?? null,
                  warrantyDays: s.warrantyDays ?? null,
                  workingHours: s.workingHours ?? null,
                  emergencyService: s.emergencyService ?? null,
                  baseInspectionFee: s.baseInspectionFee ?? null,
                  portfolioImages: s.portfolioImages ?? null,
                  businessSettings: s.businessSettings ?? null,
                  invoiceSeq: s.invoiceSeq ?? 0,
                  wholesaleSeq: s.wholesaleSeq ?? 0,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(stores).where(notInArray(stores.id, ids));
          } else {
            await tx.delete(stores);
          }
        }

        if (changed('products')) {
          const ids = snapshot.products.map((p) => p.id);
          for (const p of snapshot.products) {
            await tx
              .insert(products)
              .values({
                id: p.id,
                storeId: p.storeId,
                barcode: p.barcode ?? null,
                sku: p.sku ?? null,
                title: p.title,
                description: p.description,
                price: p.price,
                purchasePrice: p.purchasePrice ?? null,
                unitLabel: p.unitLabel,
                baseUnit: p.baseUnit ?? null,
                unitConversions: p.unitConversions ?? null,
                stockQty: p.stockQty ?? 0,
                minStock: p.minStock ?? 5,
                supplierId: p.supplierId ?? null,
                trackInventory: p.trackInventory ?? true,
                category: p.category,
                subCategory: p.subCategory ?? null,
                categoryId: p.categoryId ?? null,
                subCategoryId: p.subCategoryId ?? null,
                image: p.image,
                videoUrl: p.videoUrl ?? null,
                inStock: p.inStock,
                isService: p.isService ?? null,
                estimatedDurationMinutes: p.estimatedDurationMinutes ?? null,
                warrantyIncluded: p.warrantyIncluded ?? null,
              })
              .onConflictDoUpdate({
                target: products.id,
                set: {
                  storeId: p.storeId,
                  barcode: p.barcode ?? null,
                  sku: p.sku ?? null,
                  title: p.title,
                  description: p.description,
                  price: p.price,
                  purchasePrice: p.purchasePrice ?? null,
                  unitLabel: p.unitLabel,
                  baseUnit: p.baseUnit ?? null,
                  unitConversions: p.unitConversions ?? null,
                  stockQty: p.stockQty ?? 0,
                  minStock: p.minStock ?? 5,
                  supplierId: p.supplierId ?? null,
                  trackInventory: p.trackInventory ?? true,
                  category: p.category,
                  subCategory: p.subCategory ?? null,
                  categoryId: p.categoryId ?? null,
                  subCategoryId: p.subCategoryId ?? null,
                  image: p.image,
                  videoUrl: p.videoUrl ?? null,
                  inStock: p.inStock,
                  isService: p.isService ?? null,
                  estimatedDurationMinutes: p.estimatedDurationMinutes ?? null,
                  warrantyIncluded: p.warrantyIncluded ?? null,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(products).where(notInArray(products.id, ids));
          } else {
            await tx.delete(products);
          }
        }

        if (changed('barcodeCatalog')) {
          const ids = snapshot.barcodeCatalog.map((b) => b.barcode);
          for (const b of snapshot.barcodeCatalog) {
            await tx
              .insert(barcodeCatalog)
              .values({
                barcode: b.barcode,
                title: b.title,
                description: b.description,
                defaultPrice: b.defaultPrice,
                unitLabel: b.unitLabel,
                category: b.category,
                subCategory: b.subCategory ?? null,
                categoryId: b.categoryId ?? null,
                subCategoryId: b.subCategoryId ?? null,
                image: b.image,
                videoUrl: b.videoUrl ?? null,
                updatedAt: b.updatedAt,
              })
              .onConflictDoUpdate({
                target: barcodeCatalog.barcode,
                set: {
                  title: b.title,
                  description: b.description,
                  defaultPrice: b.defaultPrice,
                  unitLabel: b.unitLabel,
                  category: b.category,
                  subCategory: b.subCategory ?? null,
                  categoryId: b.categoryId ?? null,
                  subCategoryId: b.subCategoryId ?? null,
                  image: b.image,
                  videoUrl: b.videoUrl ?? null,
                  updatedAt: b.updatedAt,
                },
              });
          }
          if (ids.length > 0) {
            await tx
              .delete(barcodeCatalog)
              .where(notInArray(barcodeCatalog.barcode, ids));
          } else {
            await tx.delete(barcodeCatalog);
          }
        }

        if (changed('orders')) {
          const ids = snapshot.orders.map((o) => o.id);
          for (const o of snapshot.orders) {
            await tx
              .insert(orders)
              .values({
                id: o.id,
                trackingCode: o.trackingCode,
                customerId: o.customerId,
                customerName: o.customerName,
                customerPhone: o.customerPhone,
                storeId: o.storeId,
                storeName: o.storeName,
                vendorType: o.vendorType,
                pickupGovernorate: o.pickupGovernorate,
                pickupDistrict: o.pickupDistrict,
                dropoffGovernorate: o.dropoffGovernorate,
                dropoffDistrict: o.dropoffDistrict,
                dropoffAddress: o.dropoffAddress,
                coordinates: o.coordinates,
                items: o.items,
                paymentMethod: o.paymentMethod,
                paymentReference: o.paymentReference ?? null,
                paidFromWallet: o.paidFromWallet ?? null,
                customerConfirmedReceipt: o.customerConfirmedReceipt ?? null,
                customerRating: o.customerRating ?? null,
                status: o.status,
                driverId: o.driverId ?? null,
                driverName: o.driverName ?? null,
                driverPhone: o.driverPhone ?? null,
                financials: o.financials,
                settlementStatus: o.settlementStatus,
                escrowStage: o.escrowStage ?? null,
                paymentVerificationStatus: o.paymentVerificationStatus ?? null,
                deliveryPin: o.deliveryPin ?? null,
                pickupPin: o.pickupPin ?? null,
                disputeStatus: o.disputeStatus ?? null,
                disputeReason: o.disputeReason ?? null,
                disputeOpenedBy: o.disputeOpenedBy ?? null,
                disputeResolvedNote: o.disputeResolvedNote ?? null,
                escrowVerifiedAt: o.escrowVerifiedAt ?? null,
                escrowReleasedAt: o.escrowReleasedAt ?? null,
                scheduledDate: o.scheduledDate ?? null,
                scheduledSlot: o.scheduledSlot ?? null,
                craftInspectionNotes: o.craftInspectionNotes ?? null,
                sourceKind: o.sourceKind ?? null,
                sellerUserId: o.sellerUserId ?? null,
                linkedTransportId: o.linkedTransportId ?? null,
                linkedHarajId: o.linkedHarajId ?? null,
                createdAt: o.createdAt,
                updatedAt: o.updatedAt,
              })
              .onConflictDoUpdate({
                target: orders.id,
                set: {
                  status: o.status,
                  driverId: o.driverId ?? null,
                  driverName: o.driverName ?? null,
                  driverPhone: o.driverPhone ?? null,
                  coordinates: o.coordinates,
                  customerConfirmedReceipt: o.customerConfirmedReceipt ?? null,
                  customerRating: o.customerRating ?? null,
                  financials: o.financials,
                  settlementStatus: o.settlementStatus,
                  escrowStage: o.escrowStage ?? null,
                  paymentVerificationStatus: o.paymentVerificationStatus ?? null,
                  deliveryPin: o.deliveryPin ?? null,
                  pickupPin: o.pickupPin ?? null,
                  disputeStatus: o.disputeStatus ?? null,
                  disputeReason: o.disputeReason ?? null,
                  disputeOpenedBy: o.disputeOpenedBy ?? null,
                  disputeResolvedNote: o.disputeResolvedNote ?? null,
                  escrowVerifiedAt: o.escrowVerifiedAt ?? null,
                  escrowReleasedAt: o.escrowReleasedAt ?? null,
                  scheduledDate: o.scheduledDate ?? null,
                  scheduledSlot: o.scheduledSlot ?? null,
                  craftInspectionNotes: o.craftInspectionNotes ?? null,
                  sourceKind: o.sourceKind ?? null,
                  sellerUserId: o.sellerUserId ?? null,
                  linkedTransportId: o.linkedTransportId ?? null,
                  linkedHarajId: o.linkedHarajId ?? null,
                  updatedAt: o.updatedAt,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(orders).where(notInArray(orders.id, ids));
          } else {
            await tx.delete(orders);
          }
        }

        if (changed('craftQuotes')) {
          const ids = snapshot.craftQuotes.map((q) => q.id);
          for (const q of snapshot.craftQuotes) {
            await tx
              .insert(craftQuotes)
              .values({
                id: q.id,
                orderId: q.orderId ?? null,
                customerId: q.customerId,
                customerName: q.customerName,
                customerPhone: q.customerPhone,
                craftsmanUserId: q.craftsmanUserId,
                storeId: q.storeId,
                storeName: q.storeName,
                serviceCategory: q.serviceCategory,
                problemTitle: q.problemTitle,
                problemDescription: q.problemDescription,
                governorate: q.governorate,
                district: q.district,
                address: q.address,
                preferredDate: q.preferredDate ?? null,
                preferredSlot: q.preferredSlot ?? null,
                urgency: q.urgency,
                quotedAmount: q.quotedAmount ?? null,
                estimatedDurationMinutes: q.estimatedDurationMinutes ?? null,
                warrantyDays: q.warrantyDays ?? null,
                craftsmanNotes: q.craftsmanNotes ?? null,
                status: q.status,
                createdAt: q.createdAt,
                updatedAt: q.updatedAt,
              })
              .onConflictDoUpdate({
                target: craftQuotes.id,
                set: {
                  orderId: q.orderId ?? null,
                  quotedAmount: q.quotedAmount ?? null,
                  estimatedDurationMinutes: q.estimatedDurationMinutes ?? null,
                  warrantyDays: q.warrantyDays ?? null,
                  craftsmanNotes: q.craftsmanNotes ?? null,
                  status: q.status,
                  updatedAt: q.updatedAt,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(craftQuotes).where(notInArray(craftQuotes.id, ids));
          } else {
            await tx.delete(craftQuotes);
          }
        }

        if (changed('favoriteStores')) {
          const ids = snapshot.favoriteStores.map((f) => f.id);
          for (const f of snapshot.favoriteStores) {
            await tx
              .insert(favoriteStores)
              .values({
                id: f.id,
                userId: f.userId,
                storeId: f.storeId,
                createdAt: f.createdAt,
              })
              .onConflictDoNothing();
          }
          if (ids.length > 0) {
            await tx
              .delete(favoriteStores)
              .where(notInArray(favoriteStores.id, ids));
          } else {
            await tx.delete(favoriteStores);
          }
        }

        if (changed('transactions')) {
          const ids = snapshot.transactions.map((t) => t.id);
          for (const t of snapshot.transactions) {
            await tx
              .insert(walletTransactions)
              .values({
                id: t.id,
                orderId: t.orderId ?? null,
                actorUserId: t.actorUserId ?? null,
                targetUserId: t.targetUserId ?? null,
                fromUser: t.fromUser,
                toUser: t.toUser,
                walletProvider: t.walletProvider,
                referenceCode: t.referenceCode,
                amount: t.amount,
                txType: t.txType,
                status: t.status,
                note: t.note ?? null,
                createdAt: t.createdAt,
              })
              .onConflictDoUpdate({
                target: walletTransactions.id,
                set: {
                  status: t.status,
                  note: t.note ?? null,
                },
              });
          }
          if (ids.length > 0) {
            await tx
              .delete(walletTransactions)
              .where(notInArray(walletTransactions.id, ids));
          } else {
            await tx.delete(walletTransactions);
          }
        }

        if (changed('chatMessages')) {
          const ids = snapshot.chatMessages.map((m) => m.id);
          for (const m of snapshot.chatMessages) {
            await tx
              .insert(chatMessages)
              .values({
                id: m.id,
                orderId: m.orderId,
                senderId: m.senderId,
                senderName: m.senderName,
                senderRole: m.senderRole,
                text: m.text,
                createdAt: m.createdAt,
              })
              .onConflictDoNothing();
          }
          if (ids.length > 0) {
            await tx
              .delete(chatMessages)
              .where(notInArray(chatMessages.id, ids));
          } else {
            await tx.delete(chatMessages);
          }
        }

        if (changed('auditLogs')) {
          const ids = snapshot.auditLogs.map((a) => a.id);
          for (const a of snapshot.auditLogs) {
            await tx
              .insert(auditLogs)
              .values({
                id: a.id,
                actorName: a.actorName,
                actorRole: a.actorRole,
                action: a.action,
                target: a.target,
                severity: a.severity,
                createdAt: a.createdAt,
              })
              .onConflictDoNothing();
          }
          if (ids.length > 0) {
            await tx.delete(auditLogs).where(notInArray(auditLogs.id, ids));
          } else {
            await tx.delete(auditLogs);
          }
        }

        if (changed('governorates')) {
          const ids = snapshot.governorates.map((g) => g.id);
          for (const g of snapshot.governorates) {
            await tx
              .insert(governorates)
              .values({
                id: g.id,
                name: g.name,
                code: g.code,
                baseDeliveryFee: g.baseDeliveryFee,
                active: g.active,
                districts: g.districts,
              })
              .onConflictDoUpdate({
                target: governorates.id,
                set: {
                  baseDeliveryFee: g.baseDeliveryFee,
                  active: g.active,
                  districts: g.districts,
                },
              });
          }
          if (ids.length > 0) {
            await tx
              .delete(governorates)
              .where(notInArray(governorates.id, ids));
          } else {
            await tx.delete(governorates);
          }
        }

        if (changed('config')) {
          await tx
            .insert(platformSettings)
            .values({
              key: 'commission_config',
              value: snapshot.config as unknown as Record<string, unknown>,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: platformSettings.key,
              set: {
                value: snapshot.config as unknown as Record<string, unknown>,
                updatedAt: now,
              },
            });
        }

        if (changed('otpGatewaySettings') && snapshot.otpGatewaySettings) {
          await tx
            .insert(platformSettings)
            .values({
              key: 'otp_gateway_settings',
              value: snapshot.otpGatewaySettings as unknown as Record<
                string,
                unknown
              >,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: platformSettings.key,
              set: {
                value: snapshot.otpGatewaySettings as unknown as Record<
                  string,
                  unknown
                >,
                updatedAt: now,
              },
            });
        }

        if (changed('contentReports')) {
          await tx
            .insert(platformSettings)
            .values({
              key: 'content_reports_v1',
              value: (snapshot.contentReports || []) as unknown as Record<
                string,
                unknown
              >,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: platformSettings.key,
              set: {
                value: (snapshot.contentReports || []) as unknown as Record<
                  string,
                  unknown
                >,
                updatedAt: now,
              },
            });
        }

        if (changed('moderationMeta')) {
          const metaPayload = extractModerationMeta(snapshot);
          await tx
            .insert(platformSettings)
            .values({
              key: 'moderation_meta_v1',
              value: metaPayload as unknown as Record<string, unknown>,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: platformSettings.key,
              set: {
                value: metaPayload as unknown as Record<string, unknown>,
                updatedAt: now,
              },
            });
        }

        if (changed('storeMembers')) {
          const ids = snapshot.storeMembers.map((m) => m.id);
          for (const m of snapshot.storeMembers) {
            await tx
              .insert(storeMembers)
              .values({
                id: m.id,
                storeId: m.storeId,
                userId: m.userId,
                userName: m.userName,
                userPhone: m.userPhone,
                storeRole: m.storeRole,
                permissions: m.permissions,
                active: m.active,
                addedByUserId: m.addedByUserId,
                createdAt: m.createdAt,
                updatedAt: m.updatedAt,
              })
              .onConflictDoUpdate({
                target: storeMembers.id,
                set: {
                  userName: m.userName,
                  userPhone: m.userPhone,
                  storeRole: m.storeRole,
                  permissions: m.permissions,
                  active: m.active,
                  updatedAt: m.updatedAt,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(storeMembers).where(notInArray(storeMembers.id, ids));
          } else {
            await tx.delete(storeMembers);
          }
        }

        if (changed('stockMovements')) {
          const ids = snapshot.stockMovements.map((sm) => sm.id);
          for (const sm of snapshot.stockMovements) {
            await tx
              .insert(stockMovements)
              .values({
                id: sm.id,
                storeId: sm.storeId,
                productId: sm.productId,
                productTitle: sm.productTitle,
                movementType: sm.movementType,
                qtyDelta: sm.qtyDelta,
                qtyBefore: sm.qtyBefore,
                qtyAfter: sm.qtyAfter,
                unitName: sm.unitName,
                unitQty: sm.unitQty,
                conversionFactor: sm.conversionFactor,
                unitCost: sm.unitCost ?? null,
                referenceType: sm.referenceType ?? null,
                referenceId: sm.referenceId ?? null,
                reason: sm.reason ?? null,
                operationId: sm.operationId ?? null,
                createdByUserId: sm.createdByUserId,
                createdByName: sm.createdByName,
                createdAt: sm.createdAt,
              })
              .onConflictDoNothing();
          }
          if (ids.length > 0) {
            await tx.delete(stockMovements).where(notInArray(stockMovements.id, ids));
          } else {
            await tx.delete(stockMovements);
          }
        }

        if (changed('businessContacts')) {
          const ids = snapshot.businessContacts.map((c) => c.id);
          for (const c of snapshot.businessContacts) {
            await tx
              .insert(businessContacts)
              .values({
                id: c.id,
                storeId: c.storeId,
                contactType: c.contactType,
                name: c.name,
                phone: c.phone,
                companyName: c.companyName ?? null,
                address: c.address ?? null,
                taxNumber: c.taxNumber ?? null,
                creditLimit: c.creditLimit ?? null,
                receivableBalance: c.receivableBalance,
                payableBalance: c.payableBalance,
                notes: c.notes ?? null,
                active: c.active,
                createdAt: c.createdAt,
                updatedAt: c.updatedAt,
              })
              .onConflictDoUpdate({
                target: businessContacts.id,
                set: {
                  contactType: c.contactType,
                  name: c.name,
                  phone: c.phone,
                  companyName: c.companyName ?? null,
                  address: c.address ?? null,
                  taxNumber: c.taxNumber ?? null,
                  creditLimit: c.creditLimit ?? null,
                  receivableBalance: c.receivableBalance,
                  payableBalance: c.payableBalance,
                  notes: c.notes ?? null,
                  active: c.active,
                  updatedAt: c.updatedAt,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(businessContacts).where(notInArray(businessContacts.id, ids));
          } else {
            await tx.delete(businessContacts);
          }
        }

        if (changed('businessInvoices')) {
          const ids = snapshot.businessInvoices.map((inv) => inv.id);
          for (const inv of snapshot.businessInvoices) {
            await tx
              .insert(businessInvoices)
              .values({
                id: inv.id,
                storeId: inv.storeId,
                invoiceNumber: inv.invoiceNumber,
                invoiceType: inv.invoiceType,
                originalInvoiceId: inv.originalInvoiceId ?? null,
                contactId: inv.contactId ?? null,
                contactName: inv.contactName,
                contactPhone: inv.contactPhone ?? null,
                items: inv.items,
                subtotal: inv.subtotal,
                discountTotal: inv.discountTotal,
                taxRateBps: inv.taxRateBps,
                taxAmount: inv.taxAmount,
                extraFee: inv.extraFee,
                grandTotal: inv.grandTotal,
                paidAmount: inv.paidAmount,
                dueAmount: inv.dueAmount,
                paymentMethod: inv.paymentMethod,
                dueDate: inv.dueDate ?? null,
                status: inv.status,
                notes: inv.notes ?? null,
                operationId: inv.operationId ?? null,
                payments: inv.payments,
                createdByUserId: inv.createdByUserId,
                createdByName: inv.createdByName,
                createdAt: inv.createdAt,
                updatedAt: inv.updatedAt,
              })
              .onConflictDoUpdate({
                target: businessInvoices.id,
                set: {
                  paidAmount: inv.paidAmount,
                  dueAmount: inv.dueAmount,
                  status: inv.status,
                  payments: inv.payments,
                  notes: inv.notes ?? null,
                  updatedAt: inv.updatedAt,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(businessInvoices).where(notInArray(businessInvoices.id, ids));
          } else {
            await tx.delete(businessInvoices);
          }
        }

        if (changed('stocktakeSessions')) {
          const ids = snapshot.stocktakeSessions.map((st) => st.id);
          for (const st of snapshot.stocktakeSessions) {
            await tx
              .insert(stocktakeSessions)
              .values({
                id: st.id,
                storeId: st.storeId,
                sessionNumber: st.sessionNumber,
                status: st.status,
                notes: st.notes ?? null,
                items: st.items,
                createdByUserId: st.createdByUserId,
                createdByName: st.createdByName,
                approvedByUserId: st.approvedByUserId ?? null,
                approvedByName: st.approvedByName ?? null,
                approvedAt: st.approvedAt ?? null,
                operationId: st.operationId ?? null,
                createdAt: st.createdAt,
              })
              .onConflictDoUpdate({
                target: stocktakeSessions.id,
                set: {
                  status: st.status,
                  items: st.items,
                  approvedByUserId: st.approvedByUserId ?? null,
                  approvedByName: st.approvedByName ?? null,
                  approvedAt: st.approvedAt ?? null,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(stocktakeSessions).where(notInArray(stocktakeSessions.id, ids));
          } else {
            await tx.delete(stocktakeSessions);
          }
        }

        if (changed('storeAccounts')) {
          const ids = snapshot.storeAccounts.map((a) => a.id);
          for (const a of snapshot.storeAccounts) {
            await tx
              .insert(storeAccounts)
              .values({
                id: a.id,
                storeId: a.storeId,
                code: a.code,
                name: a.name,
                accountType: a.accountType,
                balance: a.balance,
                isSystem: a.isSystem,
                active: a.active,
                createdAt: a.createdAt,
              })
              .onConflictDoUpdate({
                target: storeAccounts.id,
                set: {
                  name: a.name,
                  balance: a.balance,
                  active: a.active,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(storeAccounts).where(notInArray(storeAccounts.id, ids));
          } else {
            await tx.delete(storeAccounts);
          }
        }

        if (changed('storeAccountEntries')) {
          const ids = snapshot.storeAccountEntries.map((e) => e.id);
          for (const e of snapshot.storeAccountEntries) {
            await tx
              .insert(storeAccountEntries)
              .values({
                id: e.id,
                storeId: e.storeId,
                accountId: e.accountId,
                accountName: e.accountName,
                direction: e.direction,
                amount: e.amount,
                sourceType: e.sourceType,
                sourceId: e.sourceId,
                description: e.description,
                createdByUserId: e.createdByUserId,
                createdByName: e.createdByName,
                createdAt: e.createdAt,
              })
              .onConflictDoNothing();
          }
          if (ids.length > 0) {
            await tx.delete(storeAccountEntries).where(notInArray(storeAccountEntries.id, ids));
          } else {
            await tx.delete(storeAccountEntries);
          }
        }

        if (changed('businessExpenses')) {
          const ids = snapshot.businessExpenses.map((ex) => ex.id);
          for (const ex of snapshot.businessExpenses) {
            await tx
              .insert(businessExpenses)
              .values({
                id: ex.id,
                storeId: ex.storeId,
                category: ex.category,
                title: ex.title,
                amount: ex.amount,
                accountId: ex.accountId,
                paymentMethod: ex.paymentMethod,
                referenceCode: ex.referenceCode ?? null,
                expenseDate: ex.expenseDate,
                notes: ex.notes ?? null,
                operationId: ex.operationId ?? null,
                createdByUserId: ex.createdByUserId,
                createdByName: ex.createdByName,
                createdAt: ex.createdAt,
              })
              .onConflictDoNothing();
          }
          if (ids.length > 0) {
            await tx.delete(businessExpenses).where(notInArray(businessExpenses.id, ids));
          } else {
            await tx.delete(businessExpenses);
          }
        }

        if (changed('businessOffers')) {
          const ids = snapshot.businessOffers.map((of) => of.id);
          for (const of of snapshot.businessOffers) {
            await tx
              .insert(businessOffers)
              .values({
                id: of.id,
                storeId: of.storeId,
                productId: of.productId,
                productTitle: of.productTitle,
                title: of.title,
                description: of.description ?? null,
                offerPrice: of.offerPrice,
                originalPrice: of.originalPrice,
                maxQuantity: of.maxQuantity,
                soldQuantity: of.soldQuantity,
                startsAt: of.startsAt,
                endsAt: of.endsAt,
                status: of.status,
                publishedToStorefront: of.publishedToStorefront,
                terms: of.terms ?? null,
                createdByUserId: of.createdByUserId,
                createdAt: of.createdAt,
                updatedAt: of.updatedAt,
              })
              .onConflictDoUpdate({
                target: businessOffers.id,
                set: {
                  title: of.title,
                  description: of.description ?? null,
                  offerPrice: of.offerPrice,
                  maxQuantity: of.maxQuantity,
                  soldQuantity: of.soldQuantity,
                  startsAt: of.startsAt,
                  endsAt: of.endsAt,
                  status: of.status,
                  publishedToStorefront: of.publishedToStorefront,
                  terms: of.terms ?? null,
                  updatedAt: of.updatedAt,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(businessOffers).where(notInArray(businessOffers.id, ids));
          } else {
            await tx.delete(businessOffers);
          }
        }

        if (changed('wholesaleListings')) {
          const ids = snapshot.wholesaleListings.map((wl) => wl.id);
          for (const wl of snapshot.wholesaleListings) {
            await tx
              .insert(wholesaleListings)
              .values({
                id: wl.id,
                sellerStoreId: wl.sellerStoreId,
                sellerStoreName: wl.sellerStoreName,
                productId: wl.productId,
                productTitle: wl.productTitle,
                productImage: wl.productImage,
                unitName: wl.unitName,
                conversionFactor: wl.conversionFactor,
                minOrderQty: wl.minOrderQty,
                baseWholesalePrice: wl.baseWholesalePrice,
                tiers: wl.tiers,
                notes: wl.notes ?? null,
                active: wl.active,
                createdAt: wl.createdAt,
                updatedAt: wl.updatedAt,
              })
              .onConflictDoUpdate({
                target: wholesaleListings.id,
                set: {
                  unitName: wl.unitName,
                  conversionFactor: wl.conversionFactor,
                  minOrderQty: wl.minOrderQty,
                  baseWholesalePrice: wl.baseWholesalePrice,
                  tiers: wl.tiers,
                  notes: wl.notes ?? null,
                  active: wl.active,
                  updatedAt: wl.updatedAt,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(wholesaleListings).where(notInArray(wholesaleListings.id, ids));
          } else {
            await tx.delete(wholesaleListings);
          }
        }

        if (changed('wholesaleOrders')) {
          const ids = snapshot.wholesaleOrders.map((wo) => wo.id);
          for (const wo of snapshot.wholesaleOrders) {
            await tx
              .insert(wholesaleOrders)
              .values({
                id: wo.id,
                orderNumber: wo.orderNumber,
                sellerStoreId: wo.sellerStoreId,
                sellerStoreName: wo.sellerStoreName,
                buyerStoreId: wo.buyerStoreId,
                buyerStoreName: wo.buyerStoreName,
                buyerUserId: wo.buyerUserId,
                items: wo.items,
                subtotal: wo.subtotal,
                requiresDelivery: wo.requiresDelivery,
                deliveryFee: wo.deliveryFee,
                platformCommissionPercent: wo.platformCommissionPercent,
                platformCommissionAmount: wo.platformCommissionAmount,
                sellerNetPayout: wo.sellerNetPayout,
                buyerTotalPayable: wo.buyerTotalPayable,
                linkedPlatformOrderId: wo.linkedPlatformOrderId ?? null,
                status: wo.status,
                paymentNote: wo.paymentNote ?? null,
                notes: wo.notes ?? null,
                operationId: wo.operationId ?? null,
                createdAt: wo.createdAt,
                updatedAt: wo.updatedAt,
              })
              .onConflictDoUpdate({
                target: wholesaleOrders.id,
                set: {
                  items: wo.items,
                  subtotal: wo.subtotal,
                  deliveryFee: wo.deliveryFee,
                  platformCommissionAmount: wo.platformCommissionAmount,
                  sellerNetPayout: wo.sellerNetPayout,
                  buyerTotalPayable: wo.buyerTotalPayable,
                  linkedPlatformOrderId: wo.linkedPlatformOrderId ?? null,
                  status: wo.status,
                  notes: wo.notes ?? null,
                  updatedAt: wo.updatedAt,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(wholesaleOrders).where(notInArray(wholesaleOrders.id, ids));
          } else {
            await tx.delete(wholesaleOrders);
          }
        }

        if (changed('wholesaleMessages')) {
          const ids = snapshot.wholesaleMessages.map((wm) => wm.id);
          for (const wm of snapshot.wholesaleMessages) {
            await tx
              .insert(wholesaleMessages)
              .values({
                id: wm.id,
                wholesaleOrderId: wm.wholesaleOrderId,
                senderStoreId: wm.senderStoreId,
                senderUserId: wm.senderUserId,
                senderName: wm.senderName,
                text: wm.text,
                createdAt: wm.createdAt,
              })
              .onConflictDoNothing();
          }
          if (ids.length > 0) {
            await tx.delete(wholesaleMessages).where(notInArray(wholesaleMessages.id, ids));
          } else {
            await tx.delete(wholesaleMessages);
          }
        }

        if (changed('businessAuditLogs')) {
          const ids = snapshot.businessAuditLogs.map((ba) => ba.id);
          for (const ba of snapshot.businessAuditLogs) {
            await tx
              .insert(businessAuditLogs)
              .values({
                id: ba.id,
                storeId: ba.storeId,
                actorUserId: ba.actorUserId,
                actorName: ba.actorName,
                actorStoreRole: ba.actorStoreRole,
                action: ba.action,
                entityType: ba.entityType,
                entityId: ba.entityId,
                summary: ba.summary,
                amountImpact: ba.amountImpact ?? null,
                createdAt: ba.createdAt,
              })
              .onConflictDoNothing();
          }
          if (ids.length > 0) {
            await tx.delete(businessAuditLogs).where(notInArray(businessAuditLogs.id, ids));
          } else {
            await tx.delete(businessAuditLogs);
          }
        }

        if (changed('platformDocuments')) {
          const docs = snapshot.platformDocuments || [];
          const ids = docs.map((d) => d.id);
          for (const d of docs) {
            await tx
              .insert(platformDocuments)
              .values({
                id: d.id,
                docType: d.docType,
                docNumber: d.docNumber,
                title: d.title,
                issuerName: d.issuerName,
                recipientName: d.recipientName ?? null,
                recipientPhone: d.recipientPhone ?? null,
                storeId: d.storeId ?? null,
                orderId: d.orderId ?? null,
                totalAmount: d.totalAmount ?? null,
                summaryText: d.summaryText,
                sentByUserId: d.sentByUserId,
                sentByName: d.sentByName,
                sentByRole: d.sentByRole,
                status: d.status,
                createdAt: d.createdAt,
              })
              .onConflictDoUpdate({
                target: platformDocuments.id,
                set: {
                  status: d.status,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(platformDocuments).where(notInArray(platformDocuments.id, ids));
          } else {
            await tx.delete(platformDocuments);
          }
        }

        if (changed('directTransportRequests')) {
          const items = snapshot.directTransportRequests || [];
          const ids = items.map((dt) => dt.id);
          for (const dt of items) {
            await tx
              .insert(directTransportRequests)
              .values({
                id: dt.id,
                trackingCode: dt.trackingCode,
                customerId: dt.customerId,
                customerName: dt.customerName,
                customerPhone: dt.customerPhone,
                recipientName: dt.recipientName,
                recipientPhone: dt.recipientPhone,
                scope: dt.scope,
                vehicleType: dt.vehicleType,
                pricingMode: dt.pricingMode,
                cargoTitle: dt.cargoTitle,
                cargoDescription: dt.cargoDescription,
                estimatedWeightKg: dt.estimatedWeightKg ?? null,
                fragile: dt.fragile ?? null,
                pickupGovernorate: dt.pickupGovernorate,
                pickupDistrict: dt.pickupDistrict,
                pickupAddress: dt.pickupAddress,
                pickupLat: dt.pickupLat ?? null,
                pickupLng: dt.pickupLng ?? null,
                dropoffGovernorate: dt.dropoffGovernorate,
                dropoffDistrict: dt.dropoffDistrict,
                dropoffAddress: dt.dropoffAddress,
                dropoffLat: dt.dropoffLat ?? null,
                dropoffLng: dt.dropoffLng ?? null,
                estimatedTariff: dt.estimatedTariff,
                customerBudget: dt.customerBudget,
                agreedPrice: dt.agreedPrice ?? null,
                paymentMethod: dt.paymentMethod,
                paymentReference: dt.paymentReference ?? null,
                paidFromWallet: dt.paidFromWallet ?? null,
                status: dt.status,
                driverId: dt.driverId ?? null,
                driverName: dt.driverName ?? null,
                driverPhone: dt.driverPhone ?? null,
                linkedOrderId: dt.linkedOrderId ?? null,
                linkedHarajId: dt.linkedHarajId ?? null,
                notes: dt.notes ?? null,
                createdAt: dt.createdAt,
                updatedAt: dt.updatedAt,
              })
              .onConflictDoUpdate({
                target: directTransportRequests.id,
                set: {
                  agreedPrice: dt.agreedPrice ?? null,
                  status: dt.status,
                  driverId: dt.driverId ?? null,
                  driverName: dt.driverName ?? null,
                  driverPhone: dt.driverPhone ?? null,
                  linkedOrderId: dt.linkedOrderId ?? null,
                  updatedAt: dt.updatedAt,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(directTransportRequests).where(notInArray(directTransportRequests.id, ids));
          } else {
            await tx.delete(directTransportRequests);
          }
        }

        if (changed('transportBids')) {
          const items = snapshot.transportBids || [];
          const ids = items.map((b) => b.id);
          for (const b of items) {
            await tx
              .insert(transportBids)
              .values({
                id: b.id,
                requestId: b.requestId,
                driverId: b.driverId,
                driverName: b.driverName,
                driverPhone: b.driverPhone,
                driverRating: b.driverRating,
                vehicleType: b.vehicleType,
                vehicleLabel: b.vehicleLabel,
                bidAmount: b.bidAmount,
                etaMinutes: b.etaMinutes,
                note: b.note ?? null,
                status: b.status,
                createdAt: b.createdAt,
                updatedAt: b.updatedAt,
              })
              .onConflictDoUpdate({
                target: transportBids.id,
                set: {
                  bidAmount: b.bidAmount,
                  etaMinutes: b.etaMinutes,
                  note: b.note ?? null,
                  status: b.status,
                  updatedAt: b.updatedAt,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(transportBids).where(notInArray(transportBids.id, ids));
          } else {
            await tx.delete(transportBids);
          }
        }

        if (changed('harajListings')) {
          const items = snapshot.harajListings || [];
          const ids = items.map((h) => h.id);
          for (const h of items) {
            await tx
              .insert(harajListings)
              .values({
                id: h.id,
                sellerId: h.sellerId,
                sellerName: h.sellerName,
                sellerPhone: h.sellerPhone,
                sellerRating: h.sellerRating,
                title: h.title,
                description: h.description,
                category: h.category,
                condition: h.condition,
                price: h.price,
                negotiable: h.negotiable,
                governorate: h.governorate,
                district: h.district,
                address: h.address ?? null,
                images: h.images,
                suggestedVehicle: h.suggestedVehicle,
                status: h.status,
                escrowOrderId: h.escrowOrderId ?? null,
                viewsCount: h.viewsCount,
                reportsCount: h.reportsCount,
                moderationNote: h.moderationNote ?? null,
                createdAt: h.createdAt,
                updatedAt: h.updatedAt,
              })
              .onConflictDoUpdate({
                target: harajListings.id,
                set: {
                  title: h.title,
                  description: h.description,
                  category: h.category,
                  condition: h.condition,
                  price: h.price,
                  negotiable: h.negotiable,
                  governorate: h.governorate,
                  district: h.district,
                  address: h.address ?? null,
                  images: h.images,
                  suggestedVehicle: h.suggestedVehicle,
                  status: h.status,
                  escrowOrderId: h.escrowOrderId ?? null,
                  viewsCount: h.viewsCount,
                  reportsCount: h.reportsCount,
                  moderationNote: h.moderationNote ?? null,
                  updatedAt: h.updatedAt,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(harajListings).where(notInArray(harajListings.id, ids));
          } else {
            await tx.delete(harajListings);
          }
        }

        if (changed('harajMessages')) {
          const items = snapshot.harajMessages || [];
          const ids = items.map((m) => m.id);
          for (const m of items) {
            await tx
              .insert(harajMessages)
              .values({
                id: m.id,
                listingId: m.listingId,
                senderId: m.senderId,
                senderName: m.senderName,
                senderRole: m.senderRole,
                offerAmount: m.offerAmount ?? null,
                text: m.text,
                createdAt: m.createdAt,
              })
              .onConflictDoNothing();
          }
          if (ids.length > 0) {
            await tx.delete(harajMessages).where(notInArray(harajMessages.id, ids));
          } else {
            await tx.delete(harajMessages);
          }
        }

        if (changed('harajReports')) {
          const items = snapshot.harajReports || [];
          const ids = items.map((r) => r.id);
          for (const r of items) {
            await tx
              .insert(harajReports)
              .values({
                id: r.id,
                listingId: r.listingId,
                listingTitle: r.listingTitle,
                reporterId: r.reporterId,
                reporterName: r.reporterName,
                reason: r.reason,
                details: r.details ?? null,
                status: r.status,
                reviewedByName: r.reviewedByName ?? null,
                reviewedAt: r.reviewedAt ?? null,
                createdAt: r.createdAt,
              })
              .onConflictDoUpdate({
                target: harajReports.id,
                set: {
                  status: r.status,
                  reviewedByName: r.reviewedByName ?? null,
                  reviewedAt: r.reviewedAt ?? null,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(harajReports).where(notInArray(harajReports.id, ids));
          } else {
            await tx.delete(harajReports);
          }
        }

        if (changed('realEstateAds')) {
          const items = snapshot.realEstateAds || [];
          const ids = items.map((re) => re.id);
          for (const re of items) {
            await tx
              .insert(realEstateAds)
              .values({
                id: re.id,
                trackingCode: re.trackingCode,
                publisherId: re.publisherId,
                publisherName: re.publisherName,
                publisherPhone: re.publisherPhone,
                title: re.title,
                description: re.description,
                category: re.category,
                listingType: re.listingType,
                price: re.price,
                currency: re.currency,
                periodLabel: re.periodLabel ?? null,
                areaSquareMeters: re.areaSquareMeters ?? null,
                areaLocalMeasure: re.areaLocalMeasure ?? null,
                roomsCount: re.roomsCount ?? null,
                bathroomsCount: re.bathroomsCount ?? null,
                floorsCount: re.floorsCount ?? null,
                furnishingStatus: re.furnishingStatus ?? null,
                amenities: re.amenities,
                governorate: re.governorate,
                district: re.district,
                address: re.address,
                lat: re.lat ?? null,
                lng: re.lng ?? null,
                images: re.images,
                videoUrl: re.videoUrl ?? null,
                listingFee: re.listingFee,
                feeWalletProvider: re.feeWalletProvider,
                feePaymentReference: re.feePaymentReference,
                paymentReceiptPhoto: re.paymentReceiptPhoto ?? null,
                durationDays: re.durationDays,
                status: re.status,
                rejectionReason: re.rejectionReason ?? null,
                moderationNote: re.moderationNote ?? null,
                approvedAt: re.approvedAt ?? null,
                approvedByName: re.approvedByName ?? null,
                expiresAt: re.expiresAt ?? null,
                renewedCount: re.renewedCount,
                lastRenewedAt: re.lastRenewedAt ?? null,
                viewsCount: re.viewsCount,
                createdAt: re.createdAt,
                updatedAt: re.updatedAt,
              })
              .onConflictDoUpdate({
                target: realEstateAds.id,
                set: {
                  title: re.title,
                  description: re.description,
                  category: re.category,
                  listingType: re.listingType,
                  price: re.price,
                  periodLabel: re.periodLabel ?? null,
                  areaSquareMeters: re.areaSquareMeters ?? null,
                  areaLocalMeasure: re.areaLocalMeasure ?? null,
                  roomsCount: re.roomsCount ?? null,
                  bathroomsCount: re.bathroomsCount ?? null,
                  floorsCount: re.floorsCount ?? null,
                  furnishingStatus: re.furnishingStatus ?? null,
                  amenities: re.amenities,
                  governorate: re.governorate,
                  district: re.district,
                  address: re.address,
                  lat: re.lat ?? null,
                  lng: re.lng ?? null,
                  images: re.images,
                  videoUrl: re.videoUrl ?? null,
                  feeWalletProvider: re.feeWalletProvider,
                  feePaymentReference: re.feePaymentReference,
                  paymentReceiptPhoto: re.paymentReceiptPhoto ?? null,
                  durationDays: re.durationDays,
                  status: re.status,
                  rejectionReason: re.rejectionReason ?? null,
                  moderationNote: re.moderationNote ?? null,
                  approvedAt: re.approvedAt ?? null,
                  approvedByName: re.approvedByName ?? null,
                  expiresAt: re.expiresAt ?? null,
                  renewedCount: re.renewedCount,
                  lastRenewedAt: re.lastRenewedAt ?? null,
                  viewsCount: re.viewsCount,
                  updatedAt: re.updatedAt,
                },
              });
          }
          if (ids.length > 0) {
            await tx.delete(realEstateAds).where(notInArray(realEstateAds.id, ids));
          } else {
            await tx.delete(realEstateAds);
          }
        }
      }), 1);

      this.lastHashes = nextHashes;
    } catch (error) {
      console.error('Database sync failed:', error);
      throw new Error('تعذر مزامنة التغييرات مع قاعدة البيانات.', {
        cause: error,
      });
    }
  }
}

export async function verifyUserEmailInSql(userId: string) {
  if (!isSqlConfigured()) return null;
  try {
    const rows = await db
      .select({ id: users.id, email: users.email, uid: users.uid })
      .from(users)
      .where(eq(users.id, userId));
    return rows[0] || null;
  } catch (error) {
    console.error('Database user lookup failed:', error);
    throw new Error('تعذر الاستعلام عن بيانات المستخدم.', { cause: error });
  }
}
