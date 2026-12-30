import type express from 'express';
import type {
  PermissionKey,
  PlatformUser,
  RealEstateAd,
  RealEstateCategory,
  RealEstateListingType,
  RealtimeNotification,
  SupportedCurrencyCode,
  UserRole,
  WalletProvider,
} from '../src/types/platform';
import type { DispatchNotificationInput, PlatformDatabase } from './app';
import {
  calculateRealEstateExpiration,
  isRealEstateAdExpired,
  validateRealEstatePayload,
} from '../src/utils/realEstateEngine';
import {
  calculateRealEstateSubscriptionExpiry,
  countUserRealEstateAds,
  getRealEstatePostingEligibility,
} from '../src/utils/realEstateSubscriptionEngine';
import {
  calculateAdExpiryIso,
  calculateRenewalExpiryIso,
  computeAdPublishDecision,
  resolveSectionAdFeeConfig,
} from '../src/utils/adLifecycleEngine';
import { hasPermission } from '../src/utils/permissions';
import { isValidGeoCoordinate } from '../src/utils/authPersistence';
import {
  findDuplicateTransferReference,
  getActivePaymentMethods,
  mergePaymentMethods,
  validateRealTransferReference,
} from '../src/utils/paymentMethodsEngine';
import {
  DEFAULT_CURRENCY_CONFIG,
  convertToBaseYer,
  normalizeCurrencyCode,
  sanitizeCurrencyConfig,
} from '../src/utils/currencyEngine';
import {
  isUserPostingRestricted,
  screenPublishedContent,
} from './moderationService';

export interface RealEstateRouteDeps {
  app: express.Express;
  db: PlatformDatabase;
  withDbLock: <T>(fn: () => Promise<T> | T) => Promise<T>;
  saveDb: () => void;
  requireActiveActor: (
    req: express.Request,
    res: express.Response
  ) => PlatformUser | null;
  enforcePermission: (
    req: express.Request,
    res: express.Response,
    permission: PermissionKey
  ) => PlatformUser | null;
  appendAudit: (
    actorName: string,
    actorRole: UserRole,
    action: string,
    target: string,
    severity?: 'info' | 'warning' | 'critical'
  ) => void;
  dispatchNotification?: (input: DispatchNotificationInput) => RealtimeNotification[];
}

export function registerRealEstateRoutes(deps: RealEstateRouteDeps): void {
  const {
    app,
    db,
    withDbLock,
    saveDb,
    requireActiveActor,
    enforcePermission,
    appendAudit,
    dispatchNotification,
  } = deps;

  // 0. Real Estate Subscription Status & Wallet Activation
  app.get('/api/real-estate/subscription-status', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const dbUser = db.users.find((u) => u.id === actor.id) || actor;
    const existingAdsCount = countUserRealEstateAds(dbUser.id, db.realEstateAds);
    const isAdminBypass =
      dbUser.role === 'admin' || hasPermission(dbUser, 'admin_dashboard');
    const eligibility = getRealEstatePostingEligibility({
      user: dbUser,
      existingAdsCount,
      config: db.config,
      isAdminBypass,
    });
    res.json({ subscription: eligibility, walletBalance: dbUser.walletBalance });
  });

  app.post('/api/real-estate/subscription/activate', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const dbUser = db.users.find((u) => u.id === actor.id);
      if (!dbUser) {
        res.status(404).json({ error: 'تعذر العثور على حساب المستخدم.' });
        return;
      }

      const existingAdsCount = countUserRealEstateAds(dbUser.id, db.realEstateAds);
      const isAdminBypass =
        dbUser.role === 'admin' || hasPermission(dbUser, 'admin_dashboard');
      const currentEligibility = getRealEstatePostingEligibility({
        user: dbUser,
        existingAdsCount,
        config: db.config,
        isAdminBypass,
      });

      const fee = currentEligibility.monthlyFeeYer;
      const days = currentEligibility.durationDays;

      if (fee > 0 && (dbUser.walletBalance || 0) < fee) {
        res.status(400).json({
          error: `رصيد محفظتك الحالي (${(dbUser.walletBalance || 0).toLocaleString('en-US')} ر.ي) غير كافٍ لتفعيل باقة العقارات (${fee.toLocaleString('en-US')} ر.ي). يرجى شحن المحفظة أولاً.`,
          code: 'INSUFFICIENT_WALLET_BALANCE',
          requiredAmount: fee,
          currentBalance: dbUser.walletBalance || 0,
        });
        return;
      }

      const now = new Date().toISOString();
      const nextExpiry = calculateRealEstateSubscriptionExpiry(
        dbUser.realEstateSubscriptionExpiresAt,
        days
      );

      if (fee > 0) {
        dbUser.walletBalance = Math.max(
          0,
          Math.round((dbUser.walletBalance || 0) - fee)
        );
        db.transactions.unshift({
          id: `tx-re-sub-${Date.now()}-${Math.floor(Math.random() * 900)}`,
          actorUserId: dbUser.id,
          fromUser: dbUser.name,
          toUser: 'منصة كنز اليمن — اشتراكات العقارات',
          walletProvider: 'jaib',
          referenceCode: `RE-SUB-${Date.now().toString().slice(-6)}`,
          amount: fee,
          currencyCode: 'YER',
          originalAmount: fee,
          exchangeRateToYer: 1,
          txType: 'order_commission',
          status: 'verified',
          note: `اشتراك نشر إعلانات العقارات (${days} يوماً)`,
          createdAt: now,
        });
      }

      dbUser.realEstateSubscriptionExpiresAt = nextExpiry;
      dbUser.realEstateFreeAdConsumedAt = dbUser.realEstateFreeAdConsumedAt || now;

      appendAudit(
        dbUser.name,
        dbUser.role,
        `تفعيل اشتراك نشر إعلانات العقارات لمدة ${days} يوماً بمبلغ ${fee.toLocaleString('en-US')} ر.ي حتى ${nextExpiry.slice(0, 10)}`,
        dbUser.id,
        'info'
      );

      saveDb();

      const updatedEligibility = getRealEstatePostingEligibility({
        user: dbUser,
        existingAdsCount,
        config: db.config,
        isAdminBypass,
      });

      res.json({
        ok: true,
        subscription: updatedEligibility,
        walletBalance: dbUser.walletBalance,
        message: `تم تفعيل باقة نشر إعلانات العقارات بنجاح لمدة ${days} يوماً.`,
      });
    });
  });

  // 1. Create Real Estate Ad
  app.post('/api/real-estate', async (req, res) => {
    const actor = enforcePermission(req, res, 'real_estate_market');
    if (!actor) return;

    const restriction = isUserPostingRestricted(actor);
    if (restriction.restricted) {
      res.status(403).json({ error: restriction.message });
      return;
    }

    const preBody = req.body as {
      title?: string;
      description?: string;
      price?: number;
      currency?: SupportedCurrencyCode;
      currencyCode?: SupportedCurrencyCode;
      category?: RealEstateCategory;
      images?: string[];
    };
    const currCfgPre = sanitizeCurrencyConfig(
      db.config.currencyConfig,
      DEFAULT_CURRENCY_CONFIG
    );
    const reqCurrPre = normalizeCurrencyCode(preBody.currencyCode || preBody.currency);
    const resolvedCurrPre: SupportedCurrencyCode =
      currCfgPre.enabledCurrencies.includes(reqCurrPre) ? reqCurrPre : 'YER';
    const rawPricePre = Number(preBody.price || 0);
    const priceYerPre =
      resolvedCurrPre === 'YER'
        ? Math.round(rawPricePre)
        : convertToBaseYer(rawPricePre, resolvedCurrPre, currCfgPre);

    const safety = await screenPublishedContent({
      targetType: 'real_estate',
      title: preBody.title || '',
      description: preBody.description || '',
      price: priceYerPre,
      category: preBody.category,
      image: Array.isArray(preBody.images) ? preBody.images[0] : undefined,
      settings: db.config.moderationSettings,
      isVerifiedPublisher: Boolean(actor.isVerified || actor.role === 'admin'),
    });
    if (safety.decision === 'reject') {
      appendAudit(
        actor.name,
        actor.role,
        `منع نشر إعلان عقاري مخالف/عبثي: ${(preBody.title || '').slice(0, 60)} (${safety.reason})`,
        'حماية المحتوى',
        'warning'
      );
      saveDb();
      res.status(400).json({ error: safety.reason, flags: safety.flags });
      return;
    }

    await withDbLock(() => {
      const body = req.body as {
        title?: string;
        description?: string;
        category?: RealEstateCategory;
        listingType?: RealEstateListingType;
        price?: number;
        currency?: SupportedCurrencyCode;
        currencyCode?: SupportedCurrencyCode;
        periodLabel?: string;
        areaSquareMeters?: number;
        areaLocalMeasure?: string;
        roomsCount?: number;
        bathroomsCount?: number;
        floorsCount?: number;
        furnishingStatus?: 'furnished' | 'unfurnished' | 'semi_furnished';
        amenities?: string[];
        governorate?: string;
        district?: string;
        address?: string;
        lat?: number;
        lng?: number;
        images?: string[];
        videoUrl?: string;
        feeWalletProvider?: WalletProvider;
        feePaymentReference?: string;
        paymentReceiptPhoto?: string;
        contactPhone?: string;
      };

      const currCfg = sanitizeCurrencyConfig(
        db.config.currencyConfig,
        DEFAULT_CURRENCY_CONFIG
      );
      const reqCurrency = normalizeCurrencyCode(body.currencyCode || body.currency);
      const resolvedCurrency: SupportedCurrencyCode =
        currCfg.enabledCurrencies.includes(reqCurrency) ? reqCurrency : 'YER';
      const rawPrice = Number(body.price || 0);
      const priceYer =
        resolvedCurrency === 'YER'
          ? Math.round(rawPrice)
          : convertToBaseYer(rawPrice, resolvedCurrency, currCfg);

      const validation = validateRealEstatePayload(
        { ...body, price: priceYer },
        db.governorates
      );
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const dbUser = db.users.find((u) => u.id === actor.id) || actor;
      const existingAdsCount = countUserRealEstateAds(dbUser.id, db.realEstateAds);
      const isAdmin =
        dbUser.role === 'admin' || hasPermission(dbUser, 'admin_dashboard');
      const feeConfig = resolveSectionAdFeeConfig('real_estate', db.config);
      const decision = computeAdPublishDecision({
        section: 'real_estate',
        lifetimePublishedCount: dbUser.realEstatePublishedCount || 0,
        existingAdsCount,
        freeAdConsumedAt: dbUser.realEstateFreeAdConsumedAt,
        feeConfig,
        isAdminBypass: isAdmin,
      });
      const eligibility = getRealEstatePostingEligibility({
        user: dbUser,
        existingAdsCount,
        config: db.config,
        isAdminBypass: isAdmin,
      });

      const hasManualRef =
        typeof body.feePaymentReference === 'string' &&
        body.feePaymentReference.trim().length > 0 &&
        body.feePaymentReference.trim() !== 'FREE-FIRST-AD' &&
        !body.feePaymentReference.trim().startsWith('SUB-ACTIVE-') &&
        !body.feePaymentReference.trim().startsWith('RE-WLT-');

      let feeRef = '';
      let wallet: WalletProvider = (body.feeWalletProvider as WalletProvider) || 'jaib';
      let listingFee = 0;
      let usedManualTransfer = false;
      const now = new Date().toISOString();

      if (isAdmin) {
        feeRef = hasManualRef
          ? body.feePaymentReference!.trim()
          : `ADMIN-${Date.now().toString().slice(-6)}`;
        listingFee = 0;
      } else if (hasManualRef) {
        // Explicit manual remittance verification path (must validate even if first ad could be free)
        const refCheck = validateRealTransferReference(body.feePaymentReference);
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
              'رقم إشعار الحوالة مستخدم مسبقاً في عملية أخرى. يرجى إدخال رقم حوالة جديد لرسوم الإعلان.',
          });
          return;
        }
        const activeMethods = getActivePaymentMethods(
          mergePaymentMethods(db.config.paymentMethods, db.config),
          db.config
        ).filter((m) => m.code !== 'cod');
        const requestedWallet = body.feeWalletProvider || 'jaib';
        const matchedMethod = activeMethods.find((m) => m.code === requestedWallet);
        if (body.feeWalletProvider && !matchedMethod) {
          res.status(400).json({
            error: 'وسيلة الدفع المختارة معطلة مؤقتاً أو غير متاحة لدفع رسوم الإعلانات.',
          });
          return;
        }
        wallet =
          (matchedMethod?.code as WalletProvider) ||
          (activeMethods[0]?.code as WalletProvider) ||
          'jaib';
        feeRef = refCheck.reference;
        listingFee = decision.feeYer;
        usedManualTransfer = decision.feeYer > 0;
      } else if (decision.isFirstFreeAd) {
        feeRef = 'FREE-FIRST-AD';
        listingFee = 0;
      } else if (decision.feeYer > 0) {
        if ((dbUser.walletBalance || 0) < decision.feeYer) {
          res.status(402).json({
            error: `أول إعلان عقاري مجاني فقط. رسوم نشر هذا الإعلان ${decision.feeYer.toLocaleString('en-US')} ر.ي (مدة ${decision.durationDays} يوماً ويُحذف تلقائياً إن لم يُجدد). رصيد محفظتك الحالي: ${(dbUser.walletBalance || 0).toLocaleString('en-US')} ر.ي.`,
            code: 'REAL_ESTATE_AD_FEE_REQUIRED',
            requiredAmount: decision.feeYer,
            currentBalance: dbUser.walletBalance || 0,
            durationDays: decision.durationDays,
            subscription: eligibility,
          });
          return;
        }
        feeRef = `RE-WLT-${Date.now().toString().slice(-6)}`;
        listingFee = decision.feeYer;
        dbUser.walletBalance = Math.max(
          0,
          Math.round((dbUser.walletBalance || 0) - listingFee)
        );
        db.transactions.unshift({
          id: `tx-re-ad-${Date.now()}-${Math.floor(Math.random() * 900)}`,
          actorUserId: dbUser.id,
          fromUser: dbUser.name,
          toUser: 'منصة كنز اليمن — رسوم إعلانات العقارات',
          walletProvider: dbUser.preferredWallet || 'jaib',
          referenceCode: feeRef,
          amount: listingFee,
          currencyCode: 'YER',
          originalAmount: listingFee,
          exchangeRateToYer: 1,
          txType: 'order_commission',
          status: 'verified',
          note: `رسوم نشر إعلان عقاري: ${body.title!.trim().slice(0, 50)} (${decision.durationDays} يوماً)`,
          createdAt: now,
        });
      } else {
        feeRef = `RE-FREE-${Date.now().toString().slice(-6)}`;
        listingFee = 0;
      }

      const durationDays = decision.durationDays;
      const trackingCode = `RE-${Math.floor(1000 + Math.random() * 9000)}`;

      const requiresReview =
        usedManualTransfer || (!isAdmin && safety.decision === 'review');
      const initialStatus = requiresReview ? 'pending_payment_approval' : 'active';

      const newAd: RealEstateAd = {
        id: `re-${Date.now()}-${Math.floor(Math.random() * 900)}`,
        trackingCode,
        publisherId: actor.id,
        publisherName: actor.name,
        publisherPhone: validation.normalizedPhone || actor.phone,
        title: body.title!.trim(),
        description: body.description!.trim(),
        category: body.category!,
        listingType: body.listingType!,
        price: priceYer,
        currency: resolvedCurrency,
        originalAmount: rawPrice > 0 ? rawPrice : priceYer,
        periodLabel: body.periodLabel?.trim().slice(0, 40) || undefined,
        areaSquareMeters:
          typeof body.areaSquareMeters === 'number' &&
          Number.isFinite(body.areaSquareMeters) &&
          body.areaSquareMeters > 0
            ? Number(body.areaSquareMeters.toFixed(2))
            : undefined,
        areaLocalMeasure: body.areaLocalMeasure?.trim().slice(0, 60) || undefined,
        roomsCount:
          typeof body.roomsCount === 'number' && body.roomsCount > 0
            ? Math.round(body.roomsCount)
            : undefined,
        bathroomsCount:
          typeof body.bathroomsCount === 'number' && body.bathroomsCount > 0
            ? Math.round(body.bathroomsCount)
            : undefined,
        floorsCount:
          typeof body.floorsCount === 'number' && body.floorsCount > 0
            ? Math.round(body.floorsCount)
            : undefined,
        furnishingStatus:
          body.furnishingStatus === 'furnished' ||
          body.furnishingStatus === 'semi_furnished' ||
          body.furnishingStatus === 'unfurnished'
            ? body.furnishingStatus
            : undefined,
        amenities: validation.cleanAmenities,
        governorate: body.governorate!,
        district: body.district!,
        address: body.address!.trim(),
        lat: isValidGeoCoordinate(body.lat, body.lng)
          ? Number(body.lat!.toFixed(6))
          : undefined,
        lng: isValidGeoCoordinate(body.lat, body.lng)
          ? Number(body.lng!.toFixed(6))
          : undefined,
        images: validation.cleanImages,
        videoUrl: body.videoUrl?.trim().slice(0, 500000) || undefined,
        listingFee,
        feeWalletProvider: wallet,
        feePaymentReference: feeRef,
        paymentReceiptPhoto:
          body.paymentReceiptPhoto?.trim().slice(0, 500000) || undefined,
        durationDays,
        status: initialStatus,
        moderationStatus: safety.moderationStatus,
        moderationNote: safety.decision === 'review' ? safety.reason : undefined,
        moderationFlags: safety.flags.length > 0 ? safety.flags : undefined,
        reportsCount: 0,
        verified: isAdmin,
        approvedAt: initialStatus === 'active' ? now : undefined,
        approvedByName:
          initialStatus === 'active'
            ? isAdmin
              ? actor.name
              : decision.isFirstFreeAd
                ? 'نظام الإعلان المجاني الأول'
                : 'تم سداد رسوم الإعلان'
            : undefined,
        expiresAt:
          initialStatus === 'active'
            ? calculateAdExpiryIso(durationDays, now)
            : undefined,
        renewedCount: 0,
        viewsCount: 0,
        createdAt: now,
        updatedAt: now,
      };

      db.realEstateAds.unshift(newAd);

      if (!isAdmin) {
        const prevPublished = Math.max(
          existingAdsCount,
          typeof dbUser.realEstatePublishedCount === 'number'
            ? dbUser.realEstatePublishedCount
            : 0
        );
        dbUser.realEstatePublishedCount = prevPublished + 1;
        if (decision.isFirstFreeAd && !dbUser.realEstateFreeAdConsumedAt) {
          dbUser.realEstateFreeAdConsumedAt = now;
        }
      }

      appendAudit(
        actor.name,
        actor.role,
        `نشر إعلان عقار جديد (${trackingCode}): ${newAd.title} (${
          eligibility.canPublishFree && !isAdmin
            ? 'إعلان أول مجاني'
            : eligibility.hasActiveSubscription && !isAdmin
              ? 'ضمن اشتراك نشط'
              : `رسوم ${listingFee} ر.ي - مرجع ${feeRef}`
        })`,
        newAd.id,
        'info'
      );
      if (initialStatus === 'active') {
        dispatchNotification?.({
          section: 'real_estate',
          eventType: 'real_estate_activity',
          kind: 'real_estate:approved',
          title: `عقار جديد متاح: ${newAd.title}`,
          body: `${newAd.governorate} · ${newAd.district} بسعر ${newAd.price.toLocaleString()} ر.ي.`,
          entityType: 'real_estate',
          entityId: newAd.id,
          actorUserId: actor.id,
          broadcastToSubscribers: true,
        });
      } else {
        dispatchNotification?.({
          section: 'admin',
          eventType: 'real_estate_activity',
          kind: 'real_estate:created',
          title: `إعلان عقاري جديد بانتظار المراجعة (${trackingCode})`,
          body: `${newAd.title} في ${newAd.governorate} (مرجع الحوالة ${feeRef}).`,
          entityType: 'real_estate',
          entityId: newAd.id,
          actorUserId: actor.id,
          targetRoles: ['admin', 'staff'],
        });
      }
      saveDb();
      const updatedEligibility = getRealEstatePostingEligibility({
        user: dbUser,
        existingAdsCount: countUserRealEstateAds(dbUser.id, db.realEstateAds),
        config: db.config,
        isAdminBypass: isAdmin,
      });
      res.status(201).json({ ad: newAd, subscription: updatedEligibility });
    });
  });

  // 2. Update Ad by Owner or Admin
  app.patch('/api/real-estate/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const existingAdForMod = db.realEstateAds.find((a) => a.id === req.params.id);
    if (existingAdForMod) {
      const preEdit = req.body as Partial<{ title: string; description: string; price: number; category: RealEstateCategory }>;
      const editSafety = await screenPublishedContent({
        targetType: 'real_estate',
        title: preEdit.title ?? existingAdForMod.title,
        description: preEdit.description ?? existingAdForMod.description,
        price: typeof preEdit.price === 'number' ? preEdit.price : existingAdForMod.price,
        category: preEdit.category ?? existingAdForMod.category,
        settings: db.config.moderationSettings,
        isVerifiedPublisher: Boolean(actor.isVerified || actor.role === 'admin'),
      });
      if (editSafety.decision === 'reject') {
        res.status(400).json({ error: editSafety.reason, flags: editSafety.flags });
        return;
      }
    }

    await withDbLock(() => {
      const ad = db.realEstateAds.find((a) => a.id === req.params.id);
      if (!ad) {
        res.status(404).json({ error: 'إعلان العقار غير موجود.' });
        return;
      }

      const isAdmin =
        actor.role === 'admin' || hasPermission(actor, 'admin_dashboard');
      if (ad.publisherId !== actor.id && !isAdmin) {
        res.status(403).json({ error: 'غير مصرح بتعديل هذا الإعلان.' });
        return;
      }

      const body = req.body as Partial<{
        title: string;
        description: string;
        category: RealEstateCategory;
        listingType: RealEstateListingType;
        price: number;
        periodLabel: string;
        areaSquareMeters: number;
        areaLocalMeasure: string;
        roomsCount: number;
        bathroomsCount: number;
        floorsCount: number;
        furnishingStatus: 'furnished' | 'unfurnished' | 'semi_furnished';
        amenities: string[];
        governorate: string;
        district: string;
        address: string;
        lat: number;
        lng: number;
        images: string[];
        videoUrl: string;
        feePaymentReference: string;
        feeWalletProvider: WalletProvider;
        paymentReceiptPhoto: string;
      }>;

      const validation = validateRealEstatePayload(
        {
          title: body.title ?? ad.title,
          description: body.description ?? ad.description,
          category: body.category ?? ad.category,
          listingType: body.listingType ?? ad.listingType,
          price: body.price ?? ad.price,
          governorate: body.governorate ?? ad.governorate,
          district: body.district ?? ad.district,
          address: body.address ?? ad.address,
          images: body.images ?? ad.images,
          amenities: body.amenities ?? ad.amenities,
        },
        db.governorates
      );

      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      ad.title = (body.title ?? ad.title).trim();
      ad.description = (body.description ?? ad.description).trim();
      ad.category = body.category ?? ad.category;
      ad.listingType = body.listingType ?? ad.listingType;
      ad.price = Math.round(Number(body.price ?? ad.price));
      if (typeof body.periodLabel === 'string') {
        ad.periodLabel = body.periodLabel.trim().slice(0, 40) || undefined;
      }
      if (typeof body.areaSquareMeters === 'number') {
        ad.areaSquareMeters = body.areaSquareMeters;
      }
      if (typeof body.areaLocalMeasure === 'string') {
        ad.areaLocalMeasure = body.areaLocalMeasure.trim().slice(0, 60);
      }
      if (typeof body.roomsCount === 'number') ad.roomsCount = body.roomsCount;
      if (typeof body.bathroomsCount === 'number')
        ad.bathroomsCount = body.bathroomsCount;
      if (typeof body.floorsCount === 'number')
        ad.floorsCount = body.floorsCount;
      if (body.furnishingStatus) ad.furnishingStatus = body.furnishingStatus;
      if (Array.isArray(body.amenities))
        ad.amenities = validation.cleanAmenities;
      ad.governorate = body.governorate ?? ad.governorate;
      ad.district = body.district ?? ad.district;
      ad.address = (body.address ?? ad.address).trim();
      if (isValidGeoCoordinate(body.lat, body.lng)) {
        ad.lat = Number(body.lat!.toFixed(6));
        ad.lng = Number(body.lng!.toFixed(6));
      }
      if (Array.isArray(body.images)) ad.images = validation.cleanImages;
      if (typeof body.videoUrl === 'string') {
        ad.videoUrl = body.videoUrl.trim() || undefined;
      }
      if (typeof body.feePaymentReference === 'string') {
        ad.feePaymentReference = body.feePaymentReference.trim();
      }
      if (body.feeWalletProvider) ad.feeWalletProvider = body.feeWalletProvider;
      if (typeof body.paymentReceiptPhoto === 'string') {
        ad.paymentReceiptPhoto = body.paymentReceiptPhoto.trim() || undefined;
      }

      ad.updatedAt = new Date().toISOString();
      saveDb();
      res.json({ ad });
    });
  });

  // 3. Delete Ad
  app.delete('/api/real-estate/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const idx = db.realEstateAds.findIndex((a) => a.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'الإعلان غير موجود.' });
        return;
      }
      const ad = db.realEstateAds[idx];
      const isAdmin =
        actor.role === 'admin' || hasPermission(actor, 'admin_dashboard');
      if (ad.publisherId !== actor.id && !isAdmin) {
        res.status(403).json({ error: 'غير مصرح بحذف هذا الإعلان.' });
        return;
      }

      db.realEstateAds.splice(idx, 1);
      appendAudit(
        actor.name,
        actor.role,
        `حذف إعلان عقار (${ad.trackingCode}): ${ad.title}`,
        ad.id,
        'warning'
      );
      saveDb();
      res.json({ ok: true });
    });
  });

  // 4. Submit Renewal Request
  app.post('/api/real-estate/:id/renew', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const ad = db.realEstateAds.find((a) => a.id === req.params.id);
      if (!ad) {
        res.status(404).json({ error: 'الإعلان غير موجود.' });
        return;
      }
      const isAdmin =
        actor.role === 'admin' || hasPermission(actor, 'admin_dashboard');
      if (ad.publisherId !== actor.id && !isAdmin) {
        res.status(403).json({ error: 'غير مصرح بتجديد هذا الإعلان.' });
        return;
      }

      const dbUser = db.users.find((u) => u.id === actor.id) || actor;
      const {
        paymentMethod,
        feeWalletProvider,
        feePaymentReference,
        paymentReceiptPhoto,
      } = req.body as {
        paymentMethod?: 'wallet' | 'transfer_ref';
        feeWalletProvider?: WalletProvider;
        feePaymentReference?: string;
        paymentReceiptPhoto?: string;
      };

      const feeConfig = resolveSectionAdFeeConfig('real_estate', db.config);
      const durationDays = feeConfig.durationDays;
      const feeYer = isAdmin ? 0 : feeConfig.renewalFeeYer;
      const now = new Date().toISOString();

      const useWallet =
        paymentMethod === 'wallet' ||
        (!feePaymentReference && paymentMethod !== 'transfer_ref');

      if (useWallet) {
        if (!isAdmin && feeYer > 0 && (dbUser.walletBalance || 0) < feeYer) {
          res.status(402).json({
            error: `رصيد محفظتك الحالي (${(dbUser.walletBalance || 0).toLocaleString('en-US')} ر.ي) غير كافٍ لتجديد الإعلان العقاري (${feeYer.toLocaleString('en-US')} ر.ي).`,
            code: 'INSUFFICIENT_WALLET_BALANCE',
            requiredAmount: feeYer,
            currentBalance: dbUser.walletBalance || 0,
          });
          return;
        }
        const refCode = isAdmin
          ? `ADMIN-RER-${Date.now().toString().slice(-6)}`
          : `RE-RNW-${Date.now().toString().slice(-6)}`;
        if (!isAdmin && feeYer > 0) {
          dbUser.walletBalance = Math.max(
            0,
            Math.round((dbUser.walletBalance || 0) - feeYer)
          );
          db.transactions.unshift({
            id: `tx-re-rnw-${Date.now()}-${Math.floor(Math.random() * 900)}`,
            actorUserId: dbUser.id,
            fromUser: dbUser.name,
            toUser: 'منصة كنز اليمن — تجديد إعلانات العقارات',
            walletProvider: dbUser.preferredWallet || 'jaib',
            referenceCode: refCode,
            amount: feeYer,
            currencyCode: 'YER',
            originalAmount: feeYer,
            exchangeRateToYer: 1,
            txType: 'order_commission',
            status: 'verified',
            note: `تجديد إعلان عقاري (${ad.trackingCode}): +${durationDays} يوماً`,
            createdAt: now,
          });
        }
        ad.feePaymentReference = refCode;
        ad.listingFee = (ad.listingFee || 0) + feeYer;
        ad.status = 'active';
        ad.approvedAt = now;
        ad.approvedByName = isAdmin ? actor.name : 'تجديد فوري من المحفظة';
        ad.renewedCount = (ad.renewedCount || 0) + 1;
        ad.lastRenewedAt = now;
        ad.expiresAt = calculateRenewalExpiryIso(ad.expiresAt, durationDays);
        ad.durationDays = durationDays;
        ad.updatedAt = now;
        appendAudit(
          actor.name,
          actor.role,
          `تجديد فوري لإعلان عقار (${ad.trackingCode}) لمدة ${durationDays} يوماً بمبلغ ${feeYer.toLocaleString('en-US')} ر.ي`,
          ad.id,
          'info'
        );
        saveDb();
        res.json({
          ad,
          chargedFeeYer: feeYer,
          walletBalance: dbUser.walletBalance,
          message: `تم تجديد الإعلان العقاري لمدة ${durationDays} يوماً حتى ${ad.expiresAt.slice(0, 10)}.`,
        });
        return;
      }

      const refCheck = validateRealTransferReference(feePaymentReference);
      if (!refCheck.ok) {
        res.status(400).json({ error: refCheck.error });
        return;
      }
      const ref = refCheck.reference;

      if (
        findDuplicateTransferReference({
          reference: ref,
          orders: db.orders,
          transactions: db.transactions,
          transportRequests: db.directTransportRequests,
          realEstateAds: db.realEstateAds,
        })
      ) {
        res.status(409).json({
          error:
            'رقم الحوالة المدخل مستخدم مسبقاً. يرجى إدخال رقم إشعار حوالة جديد خاص بتجديد الإعلان.',
        });
        return;
      }

      const activeMethods = getActivePaymentMethods(
        mergePaymentMethods(db.config.paymentMethods, db.config),
        db.config
      ).filter((m) => m.code !== 'cod');
      const requestedWallet = feeWalletProvider || 'jaib';
      const matchedMethod = activeMethods.find((m) => m.code === requestedWallet);
      if (feeWalletProvider && !matchedMethod) {
        res.status(400).json({
          error: 'وسيلة الدفع المختارة معطلة مؤقتاً أو غير متاحة لتجديد الإعلان.',
        });
        return;
      }
      const wallet: WalletProvider =
        (matchedMethod?.code as WalletProvider) ||
        (activeMethods[0]?.code as WalletProvider) ||
        'jaib';

      ad.feeWalletProvider = wallet;
      ad.feePaymentReference = ref;
      if (paymentReceiptPhoto) {
        ad.paymentReceiptPhoto = paymentReceiptPhoto.trim();
      }

      if (isAdmin) {
        ad.status = 'active';
        ad.approvedAt = now;
        ad.approvedByName = actor.name;
        ad.renewedCount = (ad.renewedCount || 0) + 1;
        ad.lastRenewedAt = now;
        ad.expiresAt = calculateRenewalExpiryIso(ad.expiresAt, durationDays);
      } else {
        ad.status = 'pending_payment_approval';
      }

      ad.updatedAt = now;
      appendAudit(
        actor.name,
        actor.role,
        `طلب تجديد إعلان عقار (${ad.trackingCode}) - مرجع ${ref}`,
        ad.id,
        'info'
      );
      saveDb();
      res.json({ ad });
    });
  });

  // 5. Terminate Ad (Mark as Rented / Cancelled)
  app.patch('/api/real-estate/:id/terminate', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const ad = db.realEstateAds.find((a) => a.id === req.params.id);
      if (!ad) {
        res.status(404).json({ error: 'الإعلان غير موجود.' });
        return;
      }
      const isAdmin =
        actor.role === 'admin' || hasPermission(actor, 'admin_dashboard');
      if (ad.publisherId !== actor.id && !isAdmin) {
        res.status(403).json({ error: 'غير مصرح بإنهاء هذا الإعلان.' });
        return;
      }

      ad.status = 'terminated';
      ad.updatedAt = new Date().toISOString();
      appendAudit(
        actor.name,
        actor.role,
        `إنهاء إعلان عقار (${ad.trackingCode}) - تم التأجير`,
        ad.id,
        'info'
      );
      saveDb();
      res.json({ ad });
    });
  });

  // 6. Admin Approve Ad Payment
  app.patch('/api/admin/real-estate/:id/approve', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const canManage =
      actor.role === 'admin' ||
      actor.role === 'staff' ||
      hasPermission(actor, 'manage_catalog') ||
      hasPermission(actor, 'admin_dashboard');
    if (!canManage) {
      res.status(403).json({ error: 'غير مصرح باعتماد إعلانات العقارات.' });
      return;
    }

    await withDbLock(() => {
      const ad = db.realEstateAds.find((a) => a.id === req.params.id);
      if (!ad) {
        res.status(404).json({ error: 'إعلان العقار غير موجود.' });
        return;
      }

      const durationDays = Math.max(
        1,
        Math.min(365, Math.round(ad.durationDays || db.config.realEstateAdDurationDays || 30))
      );
      const now = new Date().toISOString();

      ad.status = 'active';
      ad.verified = true;
      ad.approvedAt = now;
      ad.approvedByName = actor.name;
      ad.rejectionReason = undefined;
      ad.expiresAt = calculateRealEstateExpiration(now, durationDays);
      ad.updatedAt = now;

      appendAudit(
        actor.name,
        actor.role,
        `اعتماد ونشر إعلان عقار (${ad.trackingCode}): ${ad.title} (صالح لمدة ${durationDays} يوم)`,
        ad.id,
        'info'
      );
      dispatchNotification?.({
        section: 'real_estate',
        eventType: 'real_estate_activity',
        kind: 'real_estate:approved',
        title: `عقار معتمد جديد: ${ad.title}`,
        body: `تم نشر عقار في ${ad.governorate} · ${ad.district} بسعر ${ad.price.toLocaleString()} ر.ي.`,
        entityType: 'real_estate',
        entityId: ad.id,
        actorUserId: actor.id,
        targetUserIds: [ad.publisherId],
        broadcastToSubscribers: true,
      });
      saveDb();
      res.json({ ad });
    });
  });

  // 7. Admin Reject Ad Payment
  app.patch('/api/admin/real-estate/:id/reject', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const canManage =
      actor.role === 'admin' ||
      actor.role === 'staff' ||
      hasPermission(actor, 'manage_catalog') ||
      hasPermission(actor, 'admin_dashboard');
    if (!canManage) {
      res.status(403).json({ error: 'غير مصرح برفض إعلانات العقارات.' });
      return;
    }

    await withDbLock(() => {
      const ad = db.realEstateAds.find((a) => a.id === req.params.id);
      if (!ad) {
        res.status(404).json({ error: 'إعلان العقار غير موجود.' });
        return;
      }

      const { reason } = req.body as { reason?: string };
      const now = new Date().toISOString();

      ad.status = 'rejected';
      ad.rejectionReason =
        reason?.trim() || 'تعذر مطابقة إشعار الحوالة أو مخالفة شروط الإعلان.';
      ad.updatedAt = now;

      appendAudit(
        actor.name,
        actor.role,
        `رفض إعلان عقار (${ad.trackingCode}): ${ad.rejectionReason}`,
        ad.id,
        'warning'
      );
      dispatchNotification?.({
        section: 'real_estate',
        eventType: 'real_estate_activity',
        kind: 'system:alert',
        title: `تحديث حول إعلانك العقاري (${ad.trackingCode})`,
        body: `لم يتم اعتماد الإعلان: ${ad.rejectionReason}`,
        entityType: 'real_estate',
        entityId: ad.id,
        actorUserId: actor.id,
        targetUserIds: [ad.publisherId],
      });
      saveDb();
      res.json({ ad });
    });
  });

  // 8. Admin Toggle Verified Badge on Real Estate Ad
  app.patch('/api/admin/real-estate/:id/verify', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const canManage =
      actor.role === 'admin' ||
      actor.role === 'staff' ||
      hasPermission(actor, 'manage_catalog') ||
      hasPermission(actor, 'admin_dashboard');
    if (!canManage) {
      res.status(403).json({ error: 'غير مصرح بتعديل شارة توثيق العقارات.' });
      return;
    }

    await withDbLock(() => {
      const ad = db.realEstateAds.find((a) => a.id === req.params.id);
      if (!ad) {
        res.status(404).json({ error: 'إعلان العقار غير موجود.' });
        return;
      }

      const nextVerified =
        typeof req.body?.verified === 'boolean'
          ? Boolean(req.body.verified)
          : !Boolean(ad.verified);
      ad.verified = nextVerified;
      ad.updatedAt = new Date().toISOString();

      appendAudit(
        actor.name,
        actor.role,
        `${nextVerified ? 'منح' : 'سحب'} شارة عقار موثق للإعلان (${ad.trackingCode})`,
        ad.id,
        'info'
      );
      dispatchNotification?.({
        section: 'real_estate',
        eventType: 'real_estate_activity',
        kind: 'real_estate:approved',
        title: nextVerified
          ? `تم توثيق إعلانك العقاري (${ad.trackingCode})`
          : `تم تحديث شارة التوثيق (${ad.trackingCode})`,
        body: nextVerified
          ? `حصل عقارك "${ad.title}" على شارة عقار موثق.`
          : `تم سحب شارة التوثيق عن إعلان "${ad.title}".`,
        entityType: 'real_estate',
        entityId: ad.id,
        actorUserId: actor.id,
        targetUserIds: [ad.publisherId],
      });
      saveDb();
      res.json({ ad });
    });
  });
}
