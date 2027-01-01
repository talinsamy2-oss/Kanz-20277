import type express from 'express';
import type {
  ContentReport,
  DirectTransportRequest,
  HarajCategory,
  HarajCondition,
  HarajListing,
  HarajMessage,
  HarajReport,
  PermissionKey,
  PlatformOrder,
  PlatformUser,
  RealtimeNotification,
  SupportedCurrencyCode,
  TransportDriverBid,
  TransportVehicleType,
  UserRole,
  WalletProvider,
} from '../src/types/platform';
import type { DispatchNotificationInput, PlatformDatabase } from './app';
import {
  TRANSPORT_VEHICLE_LABELS,
  buildLinkedTransportOrder,
  calculateDirectTransportEstimate,
  calculateHarajEscrowFinancials,
  validateDirectTransportPayload,
  validateHarajListingPayload,
} from '../src/utils/transportHarajEngine';
import {
  calculateHarajSubscriptionExpiry,
  countUserHarajListings,
  getHarajPostingEligibility,
} from '../src/utils/harajSubscriptionEngine';
import {
  calculateAdExpiryIso,
  calculateRenewalExpiryIso,
  computeAdPublishDecision,
  resolveSectionAdFeeConfig,
} from '../src/utils/adLifecycleEngine';
import {
  calculateDeliveryFee,
  isValidYemeniMobile,
  normalizeYemeniPhone,
} from '../src/utils/commissionEngine';
import {
  buildOrderRouteCoordinates,
  evaluateCustomerCodEligibility,
  generateSecurityPin,
  validateDriverBalanceForOrder,
} from '../src/utils/accountingEngine';
import {
  findDuplicateTransferReference,
  getActivePaymentMethods,
  mergePaymentMethods,
  validateRealTransferReference,
} from '../src/utils/paymentMethodsEngine';
import { isValidGeoCoordinate } from '../src/utils/authPersistence';
import { hasPermission } from '../src/utils/permissions';
import {
  DEFAULT_CURRENCY_CONFIG,
  convertFromBaseYer,
  convertToBaseYer,
  getCurrencyRateToBaseYer,
  normalizeCurrencyCode,
  sanitizeCurrencyConfig,
} from '../src/utils/currencyEngine';
import { generateChallengeId } from './security';
import {
  detectDuplicateTitleInList,
  mergeModerationSettings,
  shouldAutoQuarantine,
} from '../src/utils/contentModerationEngine';
import {
  isUserPostingRestricted,
  screenPublishedContent,
} from './moderationService';

export interface TransportHarajRouteDeps {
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
  sanitizeOrderForActor: (
    order: PlatformOrder,
    actor: PlatformUser | null
  ) => PlatformOrder;
  dispatchNotification?: (input: DispatchNotificationInput) => RealtimeNotification[];
}

export function registerTransportHarajRoutes(
  deps: TransportHarajRouteDeps
): void {
  const {
    app,
    db,
    withDbLock,
    saveDb,
    requireActiveActor,
    enforcePermission,
    appendAudit,
    sanitizeOrderForActor,
    dispatchNotification,
  } = deps;

  // ==========================================================
  // 1. Direct Driver Transport & Inter-Governorate Shipping
  // ==========================================================

  app.post('/api/transport/requests', async (req, res) => {
    const actor = enforcePermission(req, res, 'direct_transport');
    if (!actor) return;

    await withDbLock(() => {
      const body = req.body as {
        recipientName?: string;
        recipientPhone?: string;
        pickupGovernorate?: string;
        pickupDistrict?: string;
        pickupAddress?: string;
        pickupLat?: number;
        pickupLng?: number;
        dropoffGovernorate?: string;
        dropoffDistrict?: string;
        dropoffAddress?: string;
        dropoffLat?: number;
        dropoffLng?: number;
        vehicleType?: TransportVehicleType;
        transportType?: 'cargo' | 'passenger';
        passengerCount?: number;
        cargoTitle?: string;
        cargoDescription?: string;
        estimatedWeightKg?: number;
        fragile?: boolean;
        pricingMode?: 'instant' | 'bidding';
        customerBudget?: number;
        currencyCode?: SupportedCurrencyCode;
        paymentMethod?: WalletProvider;
        paymentReference?: string;
        payFromWallet?: boolean;
        linkedHarajId?: string;
        notes?: string;
      };

      const validation = validateDirectTransportPayload(body, db.governorates);
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const pickupGovObj = db.governorates.find(
        (g) => g.name === body.pickupGovernorate
      );
      const estimate = calculateDirectTransportEstimate({
        baseGovernorateFee: pickupGovObj ? pickupGovObj.baseDeliveryFee : 1200,
        pickupGovernorate: body.pickupGovernorate!,
        pickupDistrict: body.pickupDistrict!,
        dropoffGovernorate: body.dropoffGovernorate!,
        dropoffDistrict: body.dropoffDistrict!,
        vehicleType: body.vehicleType!,
        config: db.config,
      });

      const currCfg = sanitizeCurrencyConfig(
        db.config.currencyConfig,
        DEFAULT_CURRENCY_CONFIG
      );
      const reqCurrency = normalizeCurrencyCode(body.currencyCode);
      const resolvedCurrency: SupportedCurrencyCode =
        currCfg.enabledCurrencies.includes(reqCurrency) ? reqCurrency : 'YER';

      const pricingMode = body.pricingMode === 'instant' ? 'instant' : 'bidding';
      const rawBudgetNum = Number(body.customerBudget || 0);
      const convertedBudget =
        rawBudgetNum > 0
          ? resolvedCurrency === 'YER'
            ? Math.round(rawBudgetNum)
            : convertToBaseYer(rawBudgetNum, resolvedCurrency, currCfg)
          : estimate.estimatedTariff;
      const customerBudget =
        pricingMode === 'instant'
          ? Math.max(400, convertedBudget)
          : Math.max(0, convertedBudget);

      const method: WalletProvider =
        body.paymentMethod && typeof body.paymentMethod === 'string'
          ? body.paymentMethod
          : 'cod';
      const activeMethods = getActivePaymentMethods(
        mergePaymentMethods(db.config.paymentMethods, db.config),
        db.config
      );
      const selectedPm = activeMethods.find((m) => m.code === method);
      if (body.paymentMethod && !selectedPm) {
        res.status(400).json({
          error: 'وسيلة الدفع المختارة معطلة مؤقتاً من قبل الإدارة.',
        });
        return;
      }
      const payFromWallet = Boolean(body.payFromWallet) && method !== 'cod';
      const isCodOrder = method === 'cod' && !payFromWallet;
      const isExternalTransfer = !isCodOrder && !payFromWallet;

      const customerUser = db.users.find((u) => u.id === actor.id) || actor;
      if (isCodOrder) {
        const trustScore = db.customerTrustScores.find(
          (t) => t.customerId === customerUser.id
        );
        const codElig = evaluateCustomerCodEligibility({
          trustScore,
          orderTotal: customerBudget,
        });
        if (!codElig.isCodAllowed) {
          res.status(403).json({
            error:
              codElig.reason ||
              'تم إيقاف خيار الدفع عند الاستلام مؤقتاً لحسابك — يرجى الدفع عبر المحافظ الإلكترونية.',
            isCodBlocked: true,
          });
          return;
        }
      }

      let validatedExternalRef: string | undefined;
      if (isExternalTransfer) {
        if (selectedPm?.requiresReference !== false) {
          const refCheck = validateRealTransferReference(body.paymentReference);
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
          validatedExternalRef = body.paymentReference?.trim() || undefined;
        }
      }

      if (payFromWallet && customerUser.walletBalance < customerBudget) {
        res.status(400).json({
          error:
            'رصيد محفظتك داخل المنصة لا يكفي لتغطية المبلغ المقترح لهذه الرحلة.',
        });
        return;
      }

      let linkedHarajId: string | undefined;
      if (body.linkedHarajId) {
        const listing = db.harajListings.find(
          (l) => l.id === body.linkedHarajId
        );
        if (listing) {
          linkedHarajId = listing.id;
        }
      }

      const now = new Date().toISOString();
      const trackingCode = `TR-${Math.floor(1000 + Math.random() * 9000)}`;
      const requestItem: DirectTransportRequest = {
        id: `tr-${Date.now()}-${Math.floor(Math.random() * 900)}`,
        trackingCode,
        customerId: customerUser.id,
        customerName: customerUser.name,
        customerPhone: customerUser.phone,
        recipientName: body.recipientName!.trim(),
        recipientPhone: validation.normalizedRecipientPhone,
        pickupGovernorate: body.pickupGovernorate!,
        pickupDistrict: body.pickupDistrict!,
        pickupAddress: body.pickupAddress!.trim(),
        pickupLat: isValidGeoCoordinate(body.pickupLat, body.pickupLng)
          ? Number(body.pickupLat!.toFixed(6))
          : undefined,
        pickupLng: isValidGeoCoordinate(body.pickupLat, body.pickupLng)
          ? Number(body.pickupLng!.toFixed(6))
          : undefined,
        dropoffGovernorate: body.dropoffGovernorate!,
        dropoffDistrict: body.dropoffDistrict!,
        dropoffAddress: body.dropoffAddress!.trim(),
        dropoffLat: isValidGeoCoordinate(body.dropoffLat, body.dropoffLng)
          ? Number(body.dropoffLat!.toFixed(6))
          : undefined,
        dropoffLng: isValidGeoCoordinate(body.dropoffLat, body.dropoffLng)
          ? Number(body.dropoffLng!.toFixed(6))
          : undefined,
        scope: estimate.scope,
        vehicleType: body.vehicleType!,
        transportType: body.transportType === 'passenger' ? 'passenger' : 'cargo',
        passengerCount:
          typeof body.passengerCount === 'number' && body.passengerCount > 0
            ? Math.min(50, Math.round(body.passengerCount))
            : body.transportType === 'passenger'
              ? 1
              : undefined,
        cargoTitle: body.cargoTitle!.trim(),
        cargoDescription: (
          body.cargoDescription ||
          body.cargoTitle ||
          ''
        )
          .trim()
          .slice(0, 600),
        estimatedWeightKg:
          typeof body.estimatedWeightKg === 'number' &&
          Number.isFinite(body.estimatedWeightKg) &&
          body.estimatedWeightKg > 0
            ? Math.round(body.estimatedWeightKg)
            : undefined,
        fragile: Boolean(body.fragile),
        pricingMode,
        estimatedTariff: estimate.estimatedTariff,
        customerBudget,
        currencyCode: resolvedCurrency,
        originalAmount: rawBudgetNum > 0 ? rawBudgetNum : customerBudget,
        paymentMethod: method,
        paymentReference: payFromWallet
          ? `WLT-${generateChallengeId('WL').slice(3)}`
          : validatedExternalRef,
        paidFromWallet: payFromWallet,
        status: 'open',
        linkedHarajId,
        notes: body.notes?.trim().slice(0, 400) || undefined,
        createdAt: now,
        updatedAt: now,
      };

      db.directTransportRequests.unshift(requestItem);
      appendAudit(
        customerUser.name,
        customerUser.role,
        `إنشاء طلب نقل مباشر ${trackingCode} (${TRANSPORT_VEHICLE_LABELS[requestItem.vehicleType]} · ${requestItem.pickupGovernorate} → ${requestItem.dropoffGovernorate})`,
        trackingCode,
        'info'
      );
      dispatchNotification?.({
        section: 'transport',
        eventType: 'transport_activity',
        kind: 'transport:created',
        title: `طلب نقل جديد ${trackingCode}`,
        body: `${requestItem.cargoTitle} (${requestItem.pickupGovernorate} ← ${requestItem.dropoffGovernorate}) بميزانية ${requestItem.customerBudget.toLocaleString()} ر.ي.`,
        entityType: 'transport',
        entityId: requestItem.id,
        actorUserId: customerUser.id,
        targetRoles: ['driver', 'admin'],
        broadcastToSubscribers: true,
      });
      saveDb();
      res.status(201).json({ request: requestItem, estimate });
    });
  });

  app.post('/api/transport/requests/:id/accept-instant', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const isDriverOrAdmin =
      actor.role === 'driver' ||
      actor.role === 'admin' ||
      hasPermission(actor, 'admin_dashboard');
    if (!isDriverOrAdmin) {
      res.status(403).json({
        error: 'قبول رحلات النقل المباشر متاح لحسابات السائقين المعتمدين فقط.',
      });
      return;
    }

    await withDbLock(() => {
      const request = db.directTransportRequests.find(
        (r) => r.id === req.params.id
      );
      if (!request) {
        res.status(404).json({ error: 'طلب النقل المباشر غير موجود.' });
        return;
      }
      if (request.status !== 'open') {
        res.status(409).json({
          error: 'هذا الطلب لم يعد متاحاً — تم استلامه أو إلغاؤه مسبقاً.',
        });
        return;
      }
      if (request.pricingMode !== 'instant') {
        res.status(400).json({
          error: 'هذا الطلب بنظام المزايدة — يرجى تقديم عرض سعر للعميل.',
        });
        return;
      }
      if (request.customerId === actor.id && actor.role !== 'admin') {
        res.status(400).json({
          error: 'لا يمكنك قبول طلب نقل أنشأته بنفسك كسائق.',
        });
        return;
      }

      const driverObj = db.users.find((u) => u.id === actor.id) || actor;
      if (driverObj.role === 'driver') {
        const balCheck = validateDriverBalanceForOrder(driverObj);
        if (!balCheck.allowed) {
          res.status(400).json({ error: balCheck.error });
          return;
        }
      }

      const isExternalTransport =
        request.paymentMethod !== 'cod' && !request.paidFromWallet;
      if (isExternalTransport) {
        const refCheck = validateRealTransferReference(request.paymentReference);
        if (!refCheck.ok) {
          res.status(400).json({
            error:
              'هذا الطلب محدد للدفع بالمحفظة الإلكترونية لكنه لا يحتوي على رقم حوالة مرجعي حقيقي من العميل.',
          });
          return;
        }
      }

      const now = new Date().toISOString();
      const agreedPrice = Math.max(400, Math.round(request.customerBudget));
      const customerUser = db.users.find((u) => u.id === request.customerId);

      if (request.paidFromWallet) {
        if (!customerUser) {
          res.status(404).json({ error: 'حساب العميل غير موجود لتنفيذ الخصم من المحفظة.' });
          return;
        }
        if (customerUser.walletBalance < agreedPrice) {
          res.status(400).json({
            error:
              'رصيد محفظة العميل غير كافٍ لإتمام الحجز المالي لهذه الرحلة حالياً.',
          });
          return;
        }
        customerUser.walletBalance = Math.round(
          customerUser.walletBalance - agreedPrice
        );
      }

      const linkedOrder = buildLinkedTransportOrder({
        request,
        driver: driverObj,
        agreedPrice,
        config: db.config,
        now,
      });

      db.orders.unshift(linkedOrder);

      if ((request.paidFromWallet || isExternalTransport) && customerUser) {
        db.transactions.unshift({
          id: `tx-trn-${Date.now()}`,
          orderId: linkedOrder.id,
          actorUserId: customerUser.id,
          fromUser: customerUser.name,
          toUser: 'حساب ضمان كنز اليمن (النقل المباشر)',
          walletProvider: request.paymentMethod,
          referenceCode: linkedOrder.paymentReference || linkedOrder.trackingCode,
          amount: agreedPrice,
          txType: 'customer_payment',
          status: request.paidFromWallet ? 'verified' : 'pending',
          note: request.paidFromWallet
            ? `خصم من المحفظة وحجز أجرة النقل المباشر ${request.trackingCode} في الضمان`
            : `حوالة ${request.paymentMethod} لأجرة النقل المباشر ${request.trackingCode} — بانتظار مطابقة المالية`,
          createdAt: now,
        });
      }

      request.status = 'driver_assigned';
      request.agreedPrice = agreedPrice;
      request.driverId = driverObj.id;
      request.driverName = driverObj.name;
      request.driverPhone = driverObj.phone;
      request.linkedOrderId = linkedOrder.id;
      request.updatedAt = now;

      db.chatMessages.push({
        id: `msg-trn-${Date.now()}`,
        orderId: linkedOrder.id,
        senderId: 'system',
        senderName: 'منصة النقل المباشر — كنز اليمن',
        senderRole: 'staff',
        text: `تم قبول طلب النقل المباشر (${request.trackingCode}) من الكابتن ${driverObj.name} بمبلغ ${agreedPrice.toLocaleString()} ر.ي.`,
        createdAt: now,
      });

      appendAudit(
        driverObj.name,
        driverObj.role,
        `قبول رحلة نقل مباشر فوري ${request.trackingCode} (${agreedPrice} ر.ي)`,
        request.trackingCode,
        'info'
      );
      dispatchNotification?.({
        section: 'transport',
        eventType: 'transport_activity',
        kind: 'transport:updated',
        title: `تم قبول رحلة النقل ${request.trackingCode}`,
        body: `قبل الكابتن ${driverObj.name} رحلة ${request.cargoTitle} بمبلغ ${agreedPrice.toLocaleString()} ر.ي.`,
        entityType: 'transport',
        entityId: request.id,
        orderId: linkedOrder.id,
        transportId: request.id,
        actorUserId: driverObj.id,
        targetUserIds: [request.customerId],
      });
      saveDb();
      res.json({
        request,
        order: sanitizeOrderForActor(linkedOrder, actor),
      });
    });
  });

  app.post('/api/transport/requests/:id/bids', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    if (actor.role !== 'driver') {
      res.status(403).json({
        error: 'تقديم عروض أسعار النقل متاح لحسابات السائقين فقط.',
      });
      return;
    }

    await withDbLock(() => {
      const request = db.directTransportRequests.find(
        (r) => r.id === req.params.id
      );
      if (!request) {
        res.status(404).json({ error: 'طلب النقل المباشر غير موجود.' });
        return;
      }
      if (request.status !== 'open') {
        res.status(409).json({
          error: 'الطلب مغلق ولم يعد يستقبل عروض سائقين.',
        });
        return;
      }
      if (request.pricingMode !== 'bidding') {
        res.status(400).json({
          error: 'هذا الطلب بسعر فوري ثابت ويمكنك قبوله مباشرة.',
        });
        return;
      }

      const driverObj = db.users.find((u) => u.id === actor.id) || actor;
      const balCheck = validateDriverBalanceForOrder(driverObj);
      if (!balCheck.allowed) {
        res.status(400).json({ error: balCheck.error });
        return;
      }

      const { bidAmount, etaMinutes, note, vehicleLabel } = req.body as {
        bidAmount?: number;
        etaMinutes?: number;
        note?: string;
        vehicleLabel?: string;
      };

      const cleanBid = Math.round(Number(bidAmount));
      if (!Number.isFinite(cleanBid) || cleanBid < 400) {
        res.status(400).json({
          error: 'يرجى إدخال قيمة عرض صحيحة لا تقل عن 400 ر.ي.',
        });
        return;
      }
      const cleanEta = Math.min(10080, Math.max(5, Math.round(Number(etaMinutes || 30))));
      const now = new Date().toISOString();

      const existing = db.transportBids.find(
        (b) =>
          b.requestId === request.id &&
          b.driverId === driverObj.id &&
          b.status === 'pending'
      );

      if (existing) {
        existing.bidAmount = cleanBid;
        existing.etaMinutes = cleanEta;
        existing.note = note?.trim().slice(0, 300) || undefined;
        existing.vehicleLabel =
          vehicleLabel?.trim() ||
          driverObj.vehicleType ||
          TRANSPORT_VEHICLE_LABELS[request.vehicleType];
        existing.updatedAt = now;
        saveDb();
        res.json({ bid: existing });
        return;
      }

      const newBid: TransportDriverBid = {
        id: `bid-${Date.now()}-${Math.floor(Math.random() * 900)}`,
        requestId: request.id,
        driverId: driverObj.id,
        driverName: driverObj.name,
        driverPhone: driverObj.phone,
        driverRating: driverObj.rating || 5,
        vehicleType: request.vehicleType,
        vehicleLabel:
          vehicleLabel?.trim() ||
          driverObj.vehicleType ||
          TRANSPORT_VEHICLE_LABELS[request.vehicleType],
        bidAmount: cleanBid,
        etaMinutes: cleanEta,
        note: note?.trim().slice(0, 300) || undefined,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };

      db.transportBids.unshift(newBid);
      appendAudit(
        driverObj.name,
        driverObj.role,
        `تقديم عرض نقل (${cleanBid} ر.ي) على طلب ${request.trackingCode}`,
        request.trackingCode,
        'info'
      );
      dispatchNotification?.({
        section: 'transport',
        eventType: 'transport_activity',
        kind: 'transport:bid',
        title: `عرض سعر نقل على ${request.trackingCode}`,
        body: `قدّم الكابتن ${driverObj.name} عرضاً بمبلغ ${cleanBid.toLocaleString()} ر.ي (الوصول خلال ${cleanEta} د).`,
        entityType: 'transport',
        entityId: request.id,
        transportId: request.id,
        actorUserId: driverObj.id,
        targetUserIds: [request.customerId],
      });
      saveDb();
      res.status(201).json({ bid: newBid });
    });
  });

  app.post('/api/transport/requests/:id/bids/:bidId/accept', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const request = db.directTransportRequests.find(
        (r) => r.id === req.params.id
      );
      if (!request) {
        res.status(404).json({ error: 'طلب النقل المباشر غير موجود.' });
        return;
      }

      const isAdmin =
        actor.role === 'admin' || hasPermission(actor, 'admin_dashboard');
      if (request.customerId !== actor.id && !isAdmin) {
        res.status(403).json({
          error: 'غير مصرح باعتماد عرض سائق لطلب لا يخص حسابك.',
        });
        return;
      }
      if (request.status !== 'open') {
        res.status(409).json({
          error: 'تم إغلاق هذا الطلب أو اعتماد سائق له مسبقاً.',
        });
        return;
      }

      const bid = db.transportBids.find(
        (b) => b.id === req.params.bidId && b.requestId === request.id
      );
      if (!bid || bid.status !== 'pending') {
        res.status(404).json({ error: 'عرض السائق غير متاح للاعتماد.' });
        return;
      }

      const driverObj = db.users.find((u) => u.id === bid.driverId);
      if (!driverObj || driverObj.accountStatus !== 'active') {
        res.status(400).json({
          error: 'حساب السائق مقدم العرض غير نشط حالياً.',
        });
        return;
      }
      if (driverObj.role === 'driver') {
        const balCheck = validateDriverBalanceForOrder(driverObj);
        if (!balCheck.allowed) {
          res.status(400).json({ error: balCheck.error });
          return;
        }
      }

      const bodyBid = (req.body || {}) as { paymentReference?: string };
      const isExternalTransport =
        request.paymentMethod !== 'cod' && !request.paidFromWallet;
      if (isExternalTransport) {
        const candidateRef = bodyBid.paymentReference ?? request.paymentReference;
        const refCheck = validateRealTransferReference(candidateRef);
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
            excludeTransportId: request.id,
          })
        ) {
          res.status(409).json({
            error:
              'رقم الحوالة / الإشعار المرجعي مستخدم مسبقاً في عملية أخرى. يرجى إدخال رقم الإشعار الحقيقي.',
          });
          return;
        }
        request.paymentReference = refCheck.reference;
      }

      const now = new Date().toISOString();
      const agreedPrice = Math.max(400, Math.round(bid.bidAmount));
      const customerUser = db.users.find((u) => u.id === request.customerId);

      if (request.paidFromWallet) {
        if (!customerUser) {
          res.status(404).json({ error: 'حساب العميل غير موجود لتنفيذ الخصم من المحفظة.' });
          return;
        }
        if (customerUser.walletBalance < agreedPrice) {
          res.status(400).json({
            error:
              'رصيد محفظتك داخل المنصة أقل من قيمة العرض المختار. يرجى شحن المحفظة أو إنشاء طلب بالدفع عند الاستلام.',
          });
          return;
        }
        customerUser.walletBalance = Math.round(
          customerUser.walletBalance - agreedPrice
        );
      }

      db.transportBids.forEach((b) => {
        if (b.requestId === request.id && b.status === 'pending') {
          b.status = b.id === bid.id ? 'accepted' : 'rejected';
          b.updatedAt = now;
        }
      });

      const linkedOrder = buildLinkedTransportOrder({
        request,
        driver: driverObj,
        agreedPrice,
        config: db.config,
        now,
      });
      db.orders.unshift(linkedOrder);

      if ((request.paidFromWallet || isExternalTransport) && customerUser) {
        db.transactions.unshift({
          id: `tx-bid-${Date.now()}`,
          orderId: linkedOrder.id,
          actorUserId: customerUser.id,
          fromUser: customerUser.name,
          toUser: 'حساب ضمان كنز اليمن (النقل المباشر)',
          walletProvider: request.paymentMethod,
          referenceCode: linkedOrder.paymentReference || linkedOrder.trackingCode,
          amount: agreedPrice,
          txType: 'customer_payment',
          status: request.paidFromWallet ? 'verified' : 'pending',
          note: request.paidFromWallet
            ? `خصم من المحفظة وحجز أجرة النقل المباشر ${request.trackingCode} بعد قبول عرض الكابتن ${driverObj.name}`
            : `حوالة ${request.paymentMethod} لأجرة النقل المباشر ${request.trackingCode} — بانتظار مطابقة المالية`,
          createdAt: now,
        });
      }

      request.status = 'driver_assigned';
      request.agreedPrice = agreedPrice;
      request.driverId = driverObj.id;
      request.driverName = driverObj.name;
      request.driverPhone = driverObj.phone;
      request.linkedOrderId = linkedOrder.id;
      request.updatedAt = now;

      db.chatMessages.push({
        id: `msg-bid-${Date.now()}`,
        orderId: linkedOrder.id,
        senderId: 'system',
        senderName: 'منصة النقل المباشر — كنز اليمن',
        senderRole: 'staff',
        text: `تم اعتماد عرض الكابتن ${driverObj.name} بمبلغ ${agreedPrice.toLocaleString()} ر.ي للطلب ${request.trackingCode}.`,
        createdAt: now,
      });

      appendAudit(
        actor.name,
        actor.role,
        `اعتماد عرض السائق ${driverObj.name} (${agreedPrice} ر.ي) للطلب ${request.trackingCode}`,
        request.trackingCode,
        'info'
      );
      dispatchNotification?.({
        section: 'driver',
        eventType: 'transport_activity',
        kind: 'transport:updated',
        title: `تم قبول عرضك للرحلة ${request.trackingCode}`,
        body: `اعتمد العميل عرضك بمبلغ ${agreedPrice.toLocaleString()} ر.ي للرحلة ${request.cargoTitle}.`,
        entityType: 'transport',
        entityId: request.id,
        orderId: linkedOrder.id,
        transportId: request.id,
        actorUserId: actor.id,
        targetUserIds: [driverObj.id],
      });
      saveDb();
      res.json({
        request,
        bid,
        order: sanitizeOrderForActor(linkedOrder, actor),
      });
    });
  });

  app.patch('/api/transport/requests/:id/cancel', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const request = db.directTransportRequests.find(
        (r) => r.id === req.params.id
      );
      if (!request) {
        res.status(404).json({ error: 'طلب النقل غير موجود.' });
        return;
      }

      const isAdmin =
        actor.role === 'admin' || hasPermission(actor, 'admin_dashboard');
      if (request.customerId !== actor.id && !isAdmin) {
        res.status(403).json({ error: 'غير مصرح بإلغاء هذا الطلب.' });
        return;
      }
      if (request.status !== 'open') {
        res.status(400).json({
          error:
            'تم تعيين سائق للطلب بالفعل — يرجى استخدام زر الإلغاء في صفحة تتبع الطلبات.',
        });
        return;
      }

      const now = new Date().toISOString();
      request.status = 'cancelled';
      request.updatedAt = now;

      const notifiedDriverIds: string[] = [];
      db.transportBids.forEach((b) => {
        if (b.requestId === request.id && b.status === 'pending') {
          b.status = 'rejected';
          b.updatedAt = now;
          if (!notifiedDriverIds.includes(b.driverId)) {
            notifiedDriverIds.push(b.driverId);
          }
        }
      });

      appendAudit(
        actor.name,
        actor.role,
        `إلغاء طلب النقل المباشر ${request.trackingCode}`,
        request.trackingCode,
        'warning'
      );
      if (notifiedDriverIds.length > 0) {
        dispatchNotification?.({
          section: 'driver',
          eventType: 'transport_activity',
          kind: 'transport:updated',
          title: `تم إلغاء طلب النقل ${request.trackingCode}`,
          body: `قام العميل بإلغاء طلب "${request.cargoTitle}" قبل اختيار سائق.`,
          entityType: 'transport',
          entityId: request.id,
          transportId: request.id,
          actorUserId: actor.id,
          targetUserIds: notifiedDriverIds,
        });
      }
      saveDb();
      res.json({ request });
    });
  });

  // ==========================================================
  // 2. Customer Haraj Marketplace (Used & New + Escrow + Shipping)
  // ==========================================================

  app.get('/api/haraj/subscription-status', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    const dbUser = db.users.find((u) => u.id === actor.id) || actor;
    const existingCount = countUserHarajListings(dbUser.id, db.harajListings);
    const isAdminBypass =
      dbUser.role === 'admin' || hasPermission(dbUser, 'admin_dashboard');
    const eligibility = getHarajPostingEligibility({
      user: dbUser,
      existingListingsCount: existingCount,
      config: db.config,
      isAdminBypass,
    });
    res.json({ subscription: eligibility, walletBalance: dbUser.walletBalance });
  });

  app.post('/api/haraj/subscription/activate', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const dbUser = db.users.find((u) => u.id === actor.id);
      if (!dbUser) {
        res.status(404).json({ error: 'تعذر العثور على حساب المستخدم.' });
        return;
      }

      const existingCount = countUserHarajListings(dbUser.id, db.harajListings);
      const isAdminBypass =
        dbUser.role === 'admin' || hasPermission(dbUser, 'admin_dashboard');
      const currentEligibility = getHarajPostingEligibility({
        user: dbUser,
        existingListingsCount: existingCount,
        config: db.config,
        isAdminBypass,
      });

      const fee = currentEligibility.monthlyFeeYer;
      const days = currentEligibility.durationDays;

      if (fee > 0 && (dbUser.walletBalance || 0) < fee) {
        res.status(400).json({
          error: `رصيد محفظتك الحالي (${(dbUser.walletBalance || 0).toLocaleString('en-US')} ر.ي) غير كافٍ لتفعيل باقة الاشتراك (${fee.toLocaleString('en-US')} ر.ي). يرجى شحن المحفظة أولاً.`,
          code: 'INSUFFICIENT_WALLET_BALANCE',
          requiredAmount: fee,
          currentBalance: dbUser.walletBalance || 0,
        });
        return;
      }

      const now = new Date().toISOString();
      const nextExpiry = calculateHarajSubscriptionExpiry(
        dbUser.harajSubscriptionExpiresAt,
        days
      );

      if (fee > 0) {
        dbUser.walletBalance = Math.max(0, Math.round((dbUser.walletBalance || 0) - fee));
        db.transactions.unshift({
          id: `tx-hrj-sub-${Date.now()}-${Math.floor(Math.random() * 900)}`,
          actorUserId: dbUser.id,
          fromUser: dbUser.name,
          toUser: 'منصة كنز اليمن — اشتراكات الحراج',
          walletProvider: 'jaib',
          referenceCode: `HRJ-SUB-${Date.now().toString().slice(-6)}`,
          amount: fee,
          currencyCode: 'YER',
          originalAmount: fee,
          exchangeRateToYer: 1,
          txType: 'order_commission',
          status: 'verified',
          note: `اشتراك نشر إعلانات الحراج (${days} يوماً)`,
          createdAt: now,
        });
      }

      dbUser.harajSubscriptionExpiresAt = nextExpiry;
      dbUser.harajFreeAdConsumedAt = dbUser.harajFreeAdConsumedAt || now;

      appendAudit(
        dbUser.name,
        dbUser.role,
        `تفعيل اشتراك نشر إعلانات الحراج لمدة ${days} يوماً بمبلغ ${fee.toLocaleString('en-US')} ر.ي حتى ${nextExpiry.slice(0, 10)}`,
        dbUser.id,
        'info'
      );

      saveDb();

      const updatedEligibility = getHarajPostingEligibility({
        user: dbUser,
        existingListingsCount: existingCount,
        config: db.config,
        isAdminBypass,
      });

      res.json({
        ok: true,
        subscription: updatedEligibility,
        walletBalance: dbUser.walletBalance,
        message: `تم تفعيل باقة نشر إعلانات الحراج بنجاح لمدة ${days} يوماً.`,
      });
    });
  });

  app.post('/api/haraj/listings', async (req, res) => {
    const actor = enforcePermission(req, res, 'haraj_market');
    if (!actor) return;

    const restriction = isUserPostingRestricted(actor);
    if (restriction.restricted) {
      res.status(403).json({ error: restriction.message });
      return;
    }

    const body = req.body as {
      title?: string;
      description?: string;
      category?: HarajCategory;
      condition?: HarajCondition;
      price?: number;
      currencyCode?: SupportedCurrencyCode;
      negotiable?: boolean;
      governorate?: string;
      district?: string;
      address?: string;
      images?: string[];
      suggestedVehicle?: TransportVehicleType;
    };

    const currCfg = sanitizeCurrencyConfig(
      db.config.currencyConfig,
      DEFAULT_CURRENCY_CONFIG
    );
    const reqCurrency = normalizeCurrencyCode(body.currencyCode);
    const resolvedCurrency: SupportedCurrencyCode =
      currCfg.enabledCurrencies.includes(reqCurrency) ? reqCurrency : 'YER';
    const rawPrice = Number(body.price || 0);
    const priceYer =
      resolvedCurrency === 'YER'
        ? Math.round(rawPrice)
        : convertToBaseYer(rawPrice, resolvedCurrency, currCfg);

    const validation = validateHarajListingPayload(
      { ...body, price: priceYer },
      db.governorates
    );
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const screening = await screenPublishedContent({
      targetType: 'haraj',
      title: body.title || '',
      description: body.description || '',
      price: priceYer,
      category: body.category,
      image: validation.cleanImages[0],
      settings: db.config.moderationSettings,
      isVerifiedPublisher: actor.whatsappVerified,
    });

    if (screening.decision === 'reject') {
      appendAudit(
        actor.name,
        actor.role,
        `منع نشر إعلان حراج مخالف: ${(body.title || '').slice(0, 60)} (${screening.reason})`,
        'حماية المحتوى — الحراج',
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
      const dbUser = db.users.find((u) => u.id === actor.id) || actor;
      const existingCount = countUserHarajListings(dbUser.id, db.harajListings);
      const isAdminBypass =
        dbUser.role === 'admin' || hasPermission(dbUser, 'admin_dashboard');
      const feeConfig = resolveSectionAdFeeConfig('haraj', db.config);
      const decision = computeAdPublishDecision({
        section: 'haraj',
        lifetimePublishedCount: dbUser.harajPublishedCount || 0,
        existingAdsCount: existingCount,
        freeAdConsumedAt: dbUser.harajFreeAdConsumedAt,
        feeConfig,
        isAdminBypass,
      });

      const sameSellerTitles = db.harajListings
        .filter((l) => l.sellerId === actor.id && l.status !== 'sold')
        .map((l) => l.title);
      if (detectDuplicateTitleInList(body.title || '', sameSellerTitles)) {
        res.status(409).json({
          error: 'لديك إعلان حراج مطابق منشور مسبقاً بهذا العنوان.',
        });
        return;
      }

      const requiredFee = decision.feeYer;
      const now = new Date().toISOString();
      let feePaymentReference = decision.isAdminFree
        ? `ADMIN-${Date.now().toString().slice(-6)}`
        : 'FREE-FIRST-AD';

      if (!isAdminBypass && requiredFee > 0) {
        if ((dbUser.walletBalance || 0) < requiredFee) {
          res.status(402).json({
            error: `أول إعلان في الحراج مجاني فقط. رسوم نشر هذا الإعلان ${requiredFee.toLocaleString('en-US')} ر.ي (مدة ${decision.durationDays} يوماً ويُحذف تلقائياً إن لم يُجدد). رصيد محفظتك الحالي: ${(dbUser.walletBalance || 0).toLocaleString('en-US')} ر.ي.`,
            code: 'HARAJ_AD_FEE_REQUIRED',
            requiredAmount: requiredFee,
            currentBalance: dbUser.walletBalance || 0,
            durationDays: decision.durationDays,
          });
          return;
        }
        feePaymentReference = `HRJ-AD-${Date.now().toString().slice(-6)}`;
        dbUser.walletBalance = Math.max(
          0,
          Math.round((dbUser.walletBalance || 0) - requiredFee)
        );
        db.transactions.unshift({
          id: `tx-hrj-ad-${Date.now()}-${Math.floor(Math.random() * 900)}`,
          actorUserId: dbUser.id,
          fromUser: dbUser.name,
          toUser: 'منصة كنز اليمن — رسوم إعلانات الحراج',
          walletProvider: dbUser.preferredWallet || 'jaib',
          referenceCode: feePaymentReference,
          amount: requiredFee,
          currencyCode: 'YER',
          originalAmount: requiredFee,
          exchangeRateToYer: 1,
          txType: 'order_commission',
          status: 'verified',
          note: `رسوم نشر إعلان حراج: ${body.title!.trim().slice(0, 50)} (${decision.durationDays} يوماً)`,
          createdAt: now,
        });
      }

      const vehicle: TransportVehicleType =
        body.suggestedVehicle === 'motorcycle' ||
        body.suggestedVehicle === 'sedan' ||
        body.suggestedVehicle === 'pickup' ||
        body.suggestedVehicle === 'truck'
          ? body.suggestedVehicle
          : body.category === 'furniture' || body.category === 'appliances'
            ? 'pickup'
            : body.category === 'electronics'
              ? 'motorcycle'
              : 'sedan';

      const requiresReview = screening.decision === 'review';
      const expiresAt = calculateAdExpiryIso(decision.durationDays, now);
      const listing: HarajListing = {
        id: `hrj-${Date.now()}-${Math.floor(Math.random() * 900)}`,
        sellerId: actor.id,
        sellerName: actor.name,
        sellerPhone: actor.phone,
        sellerRating: actor.rating || 5,
        title: body.title!.trim(),
        description: body.description!.trim(),
        category: body.category!,
        condition: body.condition!,
        price: priceYer,
        currencyCode: resolvedCurrency,
        originalAmount: rawPrice > 0 ? rawPrice : priceYer,
        negotiable: body.negotiable !== false,
        governorate: body.governorate!,
        district: body.district!,
        address: body.address?.trim().slice(0, 220) || undefined,
        images: validation.cleanImages,
        suggestedVehicle: vehicle,
        status: requiresReview ? 'suspended' : 'active',
        viewsCount: 0,
        reportsCount: 0,
        moderationNote: requiresReview ? screening.reason : undefined,
        moderationStatus: screening.moderationStatus,
        moderationFlags: screening.flags.length ? screening.flags : undefined,
        expiresAt,
        durationDays: decision.durationDays,
        listingFee: requiredFee,
        feePaymentReference,
        renewedCount: 0,
        createdAt: now,
        updatedAt: now,
      };

      db.harajListings.unshift(listing);
      if (!isAdminBypass) {
        dbUser.harajPublishedCount = decision.publishedAdsCount + 1;
        if (!dbUser.harajFreeAdConsumedAt && decision.isFirstFreeAd) {
          dbUser.harajFreeAdConsumedAt = now;
        }
      }
      const nextEligibility = getHarajPostingEligibility({
        user: dbUser,
        existingListingsCount: existingCount + 1,
        config: db.config,
        isAdminBypass,
      });
      appendAudit(
        actor.name,
        actor.role,
        requiresReview
          ? `إحالة إعلان حراج للمراجعة: ${listing.title} (${screening.reason})`
          : `نشر إعلان في سوق الحراج: ${listing.title} (${
              decision.isFirstFreeAd
                ? 'إعلان أول مجاني'
                : requiredFee > 0
                  ? `رسوم ${requiredFee.toLocaleString('en-US')} ر.ي`
                  : 'مجاني'
            } · ${decision.durationDays} يوماً)`,
        listing.id,
        requiresReview ? 'warning' : 'info'
      );
      if (requiresReview) {
        const adminIds = db.users
          .filter(
            (u) =>
              u.accountStatus === 'active' &&
              (u.role === 'admin' || hasPermission(u, 'manage_catalog'))
          )
          .map((u) => u.id);
        if (adminIds.length > 0) {
          dispatchNotification?.({
            section: 'admin',
            eventType: 'system_alert',
            kind: 'system:alert',
            title: `إعلان حراج بانتظار المراجعة: ${listing.title}`,
            body: screening.reason,
            entityType: 'haraj',
            entityId: listing.id,
            targetUserIds: adminIds,
            allowSelf: false,
          });
        }
      } else {
        dispatchNotification?.({
          section: 'haraj',
          eventType: 'haraj_activity',
          kind: 'haraj:created',
          title: `إعلان حراج جديد: ${listing.title}`,
          body: `${listing.governorate} · ${listing.district} بسعر ${listing.price.toLocaleString()} ر.ي.`,
          entityType: 'haraj',
          entityId: listing.id,
          actorUserId: actor.id,
          broadcastToSubscribers: true,
        });
      }
      saveDb();
      res.status(201).json({
        listing,
        requiresReview,
        chargedFeeYer: requiredFee,
        walletBalance: dbUser.walletBalance,
        subscription: nextEligibility,
        moderationMessage: requiresReview ? screening.reason : undefined,
      });
    });
  });

  app.post('/api/haraj/listings/:id/renew', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const listing = db.harajListings.find((l) => l.id === req.params.id);
      if (!listing) {
        res.status(404).json({ error: 'إعلان الحراج غير موجود أو تم حذفه لانتهاء المدة.' });
        return;
      }

      const dbUser = db.users.find((u) => u.id === actor.id) || actor;
      const isAdminBypass =
        dbUser.role === 'admin' || hasPermission(dbUser, 'admin_dashboard');
      if (listing.sellerId !== dbUser.id && !isAdminBypass) {
        res.status(403).json({ error: 'غير مصرح بتجديد إعلان لا يخص حسابك.' });
        return;
      }

      const feeConfig = resolveSectionAdFeeConfig('haraj', db.config);
      const feeYer = isAdminBypass ? 0 : feeConfig.renewalFeeYer;
      const durationDays = feeConfig.durationDays;

      if (!isAdminBypass && feeYer > 0 && (dbUser.walletBalance || 0) < feeYer) {
        res.status(402).json({
          error: `رصيد محفظتك الحالي (${(dbUser.walletBalance || 0).toLocaleString('en-US')} ر.ي) غير كافٍ لتجديد الإعلان (${feeYer.toLocaleString('en-US')} ر.ي).`,
          code: 'INSUFFICIENT_WALLET_BALANCE',
          requiredAmount: feeYer,
          currentBalance: dbUser.walletBalance || 0,
        });
        return;
      }

      const now = new Date().toISOString();
      const refCode = isAdminBypass
        ? `ADMIN-HRJR-${Date.now().toString().slice(-6)}`
        : `HRJ-RNW-${Date.now().toString().slice(-6)}`;

      if (!isAdminBypass && feeYer > 0) {
        dbUser.walletBalance = Math.max(
          0,
          Math.round((dbUser.walletBalance || 0) - feeYer)
        );
        db.transactions.unshift({
          id: `tx-hrj-rnw-${Date.now()}-${Math.floor(Math.random() * 900)}`,
          actorUserId: dbUser.id,
          fromUser: dbUser.name,
          toUser: 'منصة كنز اليمن — تجديد إعلانات الحراج',
          walletProvider: dbUser.preferredWallet || 'jaib',
          referenceCode: refCode,
          amount: feeYer,
          currencyCode: 'YER',
          originalAmount: feeYer,
          exchangeRateToYer: 1,
          txType: 'order_commission',
          status: 'verified',
          note: `تجديد إعلان حراج: ${listing.title.slice(0, 50)} (+${durationDays} يوماً)`,
          createdAt: now,
        });
      }

      const nextExpiry = calculateRenewalExpiryIso(listing.expiresAt, durationDays);
      listing.expiresAt = nextExpiry;
      listing.durationDays = durationDays;
      listing.renewedCount = (listing.renewedCount || 0) + 1;
      listing.lastRenewedAt = now;
      listing.listingFee = (listing.listingFee || 0) + feeYer;
      listing.feePaymentReference = refCode;
      if (listing.status === 'suspended' && listing.moderationStatus === 'approved') {
        listing.status = 'active';
      }
      listing.updatedAt = now;

      appendAudit(
        dbUser.name,
        dbUser.role,
        `تجديد إعلان حراج (${listing.title}) لمدة ${durationDays} يوماً بمبلغ ${feeYer.toLocaleString('en-US')} ر.ي`,
        listing.id,
        'info'
      );
      saveDb();
      res.json({
        ok: true,
        listing,
        chargedFeeYer: feeYer,
        walletBalance: dbUser.walletBalance,
        message: `تم تجديد إعلان الحراج لمدة ${durationDays} يوماً حتى ${nextExpiry.slice(0, 10)}.`,
      });
    });
  });

  app.patch('/api/haraj/listings/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const existing = db.harajListings.find((l) => l.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'إعلان الحراج غير موجود.' });
      return;
    }

    const isAdminOrStaffPre =
      actor.role === 'admin' ||
      actor.role === 'staff' ||
      hasPermission(actor, 'manage_catalog') ||
      hasPermission(actor, 'admin_dashboard');
    if (existing.sellerId !== actor.id && !isAdminOrStaffPre) {
      res.status(403).json({ error: 'غير مصرح بتعديل إعلان لا يخص حسابك.' });
      return;
    }
    if (!isAdminOrStaffPre) {
      const restriction = isUserPostingRestricted(actor);
      if (restriction.restricted) {
        res.status(403).json({ error: restriction.message });
        return;
      }
    }

    const preBody = req.body as Partial<{
      title: string;
      description: string;
      category: HarajCategory;
      condition: HarajCondition;
      price: number;
      negotiable: boolean;
      governorate: string;
      district: string;
      address: string;
      images: string[];
      suggestedVehicle: TransportVehicleType;
      status: HarajListing['status'];
      moderationNote: string;
    }>;

    const screening = !isAdminOrStaffPre &&
      (typeof preBody.title === 'string' ||
        typeof preBody.description === 'string' ||
        typeof preBody.price === 'number' ||
        Array.isArray(preBody.images))
      ? await screenPublishedContent({
          targetType: 'haraj',
          title: preBody.title ?? existing.title,
          description: preBody.description ?? existing.description,
          price:
            typeof preBody.price === 'number' ? preBody.price : existing.price,
          category: preBody.category ?? existing.category,
          image: Array.isArray(preBody.images)
            ? preBody.images[0]
            : existing.images[0],
          settings: db.config.moderationSettings,
          isVerifiedPublisher: actor.whatsappVerified,
        })
      : null;

    if (screening && screening.decision === 'reject') {
      res.status(400).json({
        error: screening.reason,
        moderationFlags: screening.flags,
      });
      return;
    }

    await withDbLock(() => {
      const listing = db.harajListings.find((l) => l.id === req.params.id);
      if (!listing) {
        res.status(404).json({ error: 'إعلان الحراج غير موجود.' });
        return;
      }

      const isAdminOrStaff =
        actor.role === 'admin' ||
        actor.role === 'staff' ||
        hasPermission(actor, 'manage_catalog') ||
        hasPermission(actor, 'admin_dashboard');
      const isOwner = listing.sellerId === actor.id;

      if (!isOwner && !isAdminOrStaff) {
        res.status(403).json({
          error: 'غير مصرح بتعديل إعلان لا يخص حسابك.',
        });
        return;
      }

      const body = preBody;

      if (
        listing.status === 'reserved' &&
        !isAdminOrStaff &&
        (typeof body.price === 'number' || body.status === 'active')
      ) {
        res.status(400).json({
          error:
            'الإعلان محجوز حالياً ضمن طلب ضمان قيد التنفيذ ولا يمكن تعديل سعره.',
        });
        return;
      }

      const nextCandidate = {
        title: body.title ?? listing.title,
        description: body.description ?? listing.description,
        category: body.category ?? listing.category,
        condition: body.condition ?? listing.condition,
        price: typeof body.price === 'number' ? body.price : listing.price,
        governorate: body.governorate ?? listing.governorate,
        district: body.district ?? listing.district,
        images: Array.isArray(body.images) ? body.images : listing.images,
      };
      const validation = validateHarajListingPayload(
        nextCandidate,
        db.governorates
      );
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      listing.title = nextCandidate.title.trim();
      listing.description = nextCandidate.description.trim();
      listing.category = nextCandidate.category;
      listing.condition = nextCandidate.condition;
      listing.price = Math.round(Number(nextCandidate.price));
      listing.governorate = nextCandidate.governorate;
      listing.district = nextCandidate.district;
      listing.images = validation.cleanImages;
      if (typeof body.negotiable === 'boolean') {
        listing.negotiable = body.negotiable;
      }
      if (typeof body.address === 'string') {
        listing.address = body.address.trim().slice(0, 220) || undefined;
      }
      if (
        body.suggestedVehicle === 'motorcycle' ||
        body.suggestedVehicle === 'sedan' ||
        body.suggestedVehicle === 'pickup' ||
        body.suggestedVehicle === 'truck'
      ) {
        listing.suggestedVehicle = body.suggestedVehicle;
      }

      if (body.status) {
        if (isAdminOrStaff) {
          listing.status = body.status;
          if (typeof body.moderationNote === 'string') {
            listing.moderationNote = body.moderationNote.trim().slice(0, 300);
          }
        } else if (
          isOwner &&
          (body.status === 'active' || body.status === 'sold') &&
          listing.status !== 'suspended' &&
          listing.moderationStatus !== 'quarantined' &&
          listing.moderationStatus !== 'rejected'
        ) {
          listing.status = body.status;
        }
      }

      if (screening && !isAdminOrStaff) {
        listing.moderationStatus = screening.moderationStatus;
        listing.moderationFlags = screening.flags.length
          ? screening.flags
          : undefined;
        if (screening.decision === 'review') {
          listing.status = 'suspended';
          listing.moderationNote = screening.reason;
        } else if (listing.moderationStatus === 'approved' && listing.status === 'suspended') {
          listing.moderationNote = undefined;
        }
      }

      listing.updatedAt = new Date().toISOString();
      saveDb();
      res.json({ listing });
    });
  });

  app.delete('/api/haraj/listings/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    await withDbLock(() => {
      const idx = db.harajListings.findIndex((l) => l.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'الإعلان غير موجود.' });
        return;
      }
      const listing = db.harajListings[idx];
      const isAdminOrStaff =
        actor.role === 'admin' ||
        actor.role === 'staff' ||
        hasPermission(actor, 'manage_catalog') ||
        hasPermission(actor, 'admin_dashboard');

      if (listing.sellerId !== actor.id && !isAdminOrStaff) {
        res.status(403).json({ error: 'غير مصرح بحذف هذا الإعلان.' });
        return;
      }
      if (listing.status === 'reserved') {
        res.status(400).json({
          error:
            'لا يمكن حذف إعلان مرتبط بطلب شراء بالضمان قيد التوصيل حالياً.',
        });
        return;
      }

      db.harajListings.splice(idx, 1);
      db.harajMessages = db.harajMessages.filter(
        (m) => m.listingId !== listing.id
      );
      db.harajReports = db.harajReports.filter(
        (r) => r.listingId !== listing.id
      );

      appendAudit(
        actor.name,
        actor.role,
        `حذف إعلان من الحراج: ${listing.title}`,
        listing.id,
        'warning'
      );
      saveDb();
      res.json({ ok: true });
    });
  });

  app.post('/api/haraj/listings/:id/messages', async (req, res) => {
    const actor = enforcePermission(req, res, 'haraj_market');
    if (!actor) return;

    await withDbLock(() => {
      const listing = db.harajListings.find((l) => l.id === req.params.id);
      if (!listing) {
        res.status(404).json({ error: 'الإعلان غير موجود.' });
        return;
      }
      if (listing.status === 'suspended') {
        res.status(400).json({
          error: 'هذا الإعلان معلق إدارياً ولا يمكن التفاوض عليه.',
        });
        return;
      }

      const { text, offerAmount } = req.body as {
        text?: string;
        offerAmount?: number;
      };
      const cleanText = (text || '').trim();
      if (!cleanText || cleanText.length < 2) {
        res.status(400).json({ error: 'يرجى كتابة رسالة واضحة للمفاوضة.' });
        return;
      }
      const cleanOffer =
        typeof offerAmount === 'number' &&
        Number.isFinite(offerAmount) &&
        offerAmount > 0
          ? Math.round(offerAmount)
          : undefined;

      const msg: HarajMessage = {
        id: `hmsg-${Date.now()}-${Math.floor(Math.random() * 900)}`,
        listingId: listing.id,
        senderId: actor.id,
        senderName: actor.name,
        senderRole: actor.role,
        offerAmount: cleanOffer,
        text: cleanText.slice(0, 800),
        createdAt: new Date().toISOString(),
      };

      db.harajMessages.push(msg);
      dispatchNotification?.({
        section: 'haraj',
        eventType: 'chat_message',
        kind: 'haraj:message',
        title: `رسالة جديدة على إعلان "${listing.title}"`,
        body: cleanOffer
          ? `${actor.name} قدّم سومة بمبلغ ${cleanOffer.toLocaleString()} ر.ي: ${msg.text.slice(0, 80)}`
          : `${actor.name}: ${msg.text.slice(0, 100)}`,
        entityType: 'haraj',
        entityId: listing.id,
        actorUserId: actor.id,
        targetUserIds: [listing.sellerId],
      });
      saveDb();
      res.status(201).json({ message: msg });
    });
  });

  app.post('/api/haraj/listings/:id/reports', async (req, res) => {
    const actor = enforcePermission(req, res, 'haraj_market');
    if (!actor) return;

    await withDbLock(() => {
      const listing = db.harajListings.find((l) => l.id === req.params.id);
      if (!listing) {
        res.status(404).json({ error: 'الإعلان غير موجود.' });
        return;
      }

      const { reason, details } = req.body as {
        reason?: string;
        details?: string;
      };
      if (!reason || reason.trim().length < 3) {
        res.status(400).json({ error: 'يرجى تحديد سبب البلاغ بشكل واضح.' });
        return;
      }

      const alreadyOpen = db.harajReports.some(
        (r) =>
          r.listingId === listing.id &&
          r.reporterId === actor.id &&
          r.status === 'open'
      );
      if (alreadyOpen) {
        res.status(409).json({
          error: 'لقد أرسلت بلاغاً مسبقاً على هذا الإعلان وهو قيد المراجعة.',
        });
        return;
      }

      const now = new Date().toISOString();
      const report: HarajReport = {
        id: `hrep-${Date.now()}-${Math.floor(Math.random() * 900)}`,
        listingId: listing.id,
        listingTitle: listing.title,
        reporterId: actor.id,
        reporterName: actor.name,
        reason: reason.trim().slice(0, 200),
        details: details?.trim().slice(0, 600) || undefined,
        status: 'open',
        createdAt: now,
      };

      db.harajReports.unshift(report);
      listing.reportsCount = (listing.reportsCount || 0) + 1;
      listing.updatedAt = now;

      const unifiedReport: ContentReport = {
        id: `crep-${Date.now()}-${Math.floor(Math.random() * 900)}`,
        targetType: 'haraj',
        targetId: listing.id,
        targetTitle: listing.title,
        ownerUserId: listing.sellerId,
        ownerName: listing.sellerName,
        reporterId: actor.id,
        reporterName: actor.name,
        reason: report.reason,
        details: report.details,
        status: 'open',
        createdAt: now,
      };
      db.contentReports.unshift(unifiedReport);

      const openCount = db.harajReports.filter(
        (r) => r.listingId === listing.id && r.status === 'open'
      ).length;
      const modSettings = mergeModerationSettings(db.config.moderationSettings);
      const quarantinedNow = shouldAutoQuarantine(openCount, modSettings);
      if (quarantinedNow) {
        listing.status = 'suspended';
        listing.moderationStatus = 'quarantined';
        listing.moderationNote =
          'تم عزل الإعلان تلقائياً لتعدد البلاغات لحين المراجعة الإدارية.';
      }

      const adminIds = db.users
        .filter(
          (u) =>
            u.accountStatus === 'active' &&
            (u.role === 'admin' || hasPermission(u, 'manage_catalog'))
        )
        .map((u) => u.id);
      if (adminIds.length > 0) {
        dispatchNotification?.({
          section: 'admin',
          eventType: 'system_alert',
          kind: 'system:alert',
          title: quarantinedNow
            ? `عزل تلقائي لإعلان حراج: ${listing.title}`
            : `بلاغ جديد على إعلان حراج: ${listing.title}`,
          body: `${report.reason} (عدد البلاغات المفتوحة: ${openCount})`,
          entityType: 'haraj',
          entityId: listing.id,
          targetUserIds: adminIds,
          allowSelf: false,
        });
      }

      appendAudit(
        actor.name,
        actor.role,
        quarantinedNow
          ? `عزل تلقائي لإعلان حراج (${openCount} بلاغات): ${listing.title}`
          : `إبلاغ عن إعلان حراج: ${listing.title} — ${report.reason}`,
        listing.id,
        quarantinedNow ? 'critical' : 'warning'
      );
      saveDb();
      res.status(201).json({ report, listing, quarantined: quarantinedNow });
    });
  });

  app.post('/api/haraj/listings/:id/escrow-order', async (req, res) => {
    const actor = enforcePermission(req, res, 'haraj_market');
    if (!actor) return;

    await withDbLock(() => {
      const listing = db.harajListings.find((l) => l.id === req.params.id);
      if (!listing) {
        res.status(404).json({ error: 'إعلان الحراج غير موجود.' });
        return;
      }
      if (listing.status !== 'active') {
        res.status(409).json({
          error: 'هذه السلعة لم تعد متاحة للشراء (تم حجزها أو بيعها أو تعليقها).',
        });
        return;
      }
      if (listing.sellerId === actor.id) {
        res.status(400).json({
          error: 'لا يمكنك إنشاء طلب شراء بضمان على سلعتك الخاصة.',
        });
        return;
      }

      const body = req.body as {
        dropoffGovernorate?: string;
        dropoffDistrict?: string;
        dropoffAddress?: string;
        dropoffLat?: number;
        dropoffLng?: number;
        customerPhone?: string;
        paymentMethod?: WalletProvider;
        paymentReference?: string;
        payFromWallet?: boolean;
        currencyCode?: SupportedCurrencyCode;
      };

      const targetGov = body.dropoffGovernorate || actor.governorate;
      const targetDist = body.dropoffDistrict || actor.district;
      const targetGovObj = db.governorates.find((g) => g.name === targetGov);
      if (
        !targetGovObj ||
        !targetGovObj.active ||
        !targetGovObj.districts.includes(targetDist)
      ) {
        res.status(400).json({
          error: 'يرجى تحديد محافظة ومديرية التسليم بشكل صحيح.',
        });
        return;
      }

      if (!body.dropoffAddress || body.dropoffAddress.trim().length < 4) {
        res.status(400).json({
          error: 'يرجى إدخال عنوان التسليم التفصيلي.',
        });
        return;
      }

      const pickupGovObj = db.governorates.find(
        (g) => g.name === listing.governorate
      );
      const baseDelivery = calculateDeliveryFee({
        baseGovernorateFee: pickupGovObj ? pickupGovObj.baseDeliveryFee : 1200,
        pickupGovernorate: listing.governorate,
        pickupDistrict: listing.district,
        dropoffGovernorate: targetGov,
        dropoffDistrict: targetDist,
        config: db.config,
      });

      const financials = calculateHarajEscrowFinancials({
        itemPrice: listing.price,
        deliveryFee: baseDelivery,
        config: db.config,
      });

      const method: WalletProvider =
        body.paymentMethod && typeof body.paymentMethod === 'string'
          ? body.paymentMethod
          : 'jaib';
      const activeMethods = getActivePaymentMethods(
        mergePaymentMethods(db.config.paymentMethods, db.config),
        db.config
      );
      const selectedPm = activeMethods.find((m) => m.code === method);
      if (!selectedPm && !body.payFromWallet) {
        res.status(400).json({
          error: 'وسيلة الدفع المختارة معطلة مؤقتاً من قبل الإدارة.',
        });
        return;
      }
      const payFromWallet = Boolean(body.payFromWallet) && method !== 'cod';
      const isCodOrder = method === 'cod' && !payFromWallet;
      const isExternalTransfer = !isCodOrder && !payFromWallet;

      const buyerUser = db.users.find((u) => u.id === actor.id) || actor;
      if (isCodOrder) {
        const trustScore = db.customerTrustScores.find(
          (t) => t.customerId === buyerUser.id
        );
        const codElig = evaluateCustomerCodEligibility({
          trustScore,
          orderTotal: financials.totalCustomerPayable,
        });
        if (!codElig.isCodAllowed) {
          res.status(403).json({
            error:
              codElig.reason ||
              'تم إيقاف خيار الدفع عند الاستلام مؤقتاً لحسابك — يرجى السداد عبر المحافظ الإلكترونية.',
            isCodBlocked: true,
          });
          return;
        }
      }

      let validatedExternalRef: string | undefined;
      if (isExternalTransfer) {
        if (selectedPm?.requiresReference !== false) {
          const refCheck = validateRealTransferReference(body.paymentReference);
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
          validatedExternalRef = body.paymentReference?.trim() || undefined;
        }
      }

      if (payFromWallet) {
        if (buyerUser.walletBalance < financials.totalCustomerPayable) {
          res.status(400).json({
            error:
              'رصيد محفظتك داخل المنصة لا يكفي لتغطية قيمة السلعة وأجرة التوصيل.',
          });
          return;
        }
        buyerUser.walletBalance = Math.round(
          buyerUser.walletBalance - financials.totalCustomerPayable
        );
      }

      const now = new Date().toISOString();
      const newOrderId = `ord-hrj-${Date.now()}`;
      const trackingCode = `HRJ-${Math.floor(1000 + Math.random() * 9000)}`;
      const refCode = payFromWallet
        ? `WLT-${generateChallengeId('WL').slice(3)}`
        : validatedExternalRef;

      const hasValidDropoffGps = isValidGeoCoordinate(
        body.dropoffLat,
        body.dropoffLng
      );
      const routeCoords = buildOrderRouteCoordinates({
        pickupGovernorate: listing.governorate,
        pickupDistrict: listing.district,
        dropoffGovernorate: targetGov,
        dropoffDistrict: targetDist,
        driverProgress: 12,
        dropoffLat: hasValidDropoffGps ? body.dropoffLat : undefined,
        dropoffLng: hasValidDropoffGps ? body.dropoffLng : undefined,
      });

      const validContactPhone =
        body.customerPhone && isValidYemeniMobile(body.customerPhone)
          ? normalizeYemeniPhone(body.customerPhone)
          : buyerUser.phone;

      const newOrder: PlatformOrder = {
        id: newOrderId,
        trackingCode,
        customerId: buyerUser.id,
        customerName: buyerUser.name,
        customerPhone: validContactPhone,
        storeId: 'haraj-escrow',
        storeName: `حراج بضمان — ${listing.sellerName}`,
        vendorType: 'store',
        sourceKind: 'haraj',
        sellerUserId: listing.sellerId,
        linkedHarajId: listing.id,
        pickupGovernorate: listing.governorate,
        pickupDistrict: listing.district,
        dropoffGovernorate: targetGov,
        dropoffDistrict: targetDist,
        dropoffAddress: body.dropoffAddress.trim(),
        coordinates: routeCoords,
        items: [
          {
            productId: listing.id,
            title: listing.title,
            qty: 1,
            unitPrice: listing.price,
          },
        ],
        paymentMethod: method,
        paymentReference: refCode,
        paidFromWallet: payFromWallet,
        status: isExternalTransfer ? 'pending_review' : 'awaiting_driver',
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
        deliveryPin: generateSecurityPin(),
        pickupPin: generateSecurityPin(),
        disputeStatus: 'none',
        escrowVerifiedAt: payFromWallet ? now : undefined,
        ...(() => {
          const activeCurrCfg = sanitizeCurrencyConfig(
            db.config.currencyConfig,
            DEFAULT_CURRENCY_CONFIG
          );
          const candidate = normalizeCurrencyCode(body.currencyCode);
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
      listing.status = 'reserved';
      listing.escrowOrderId = newOrder.id;
      listing.updatedAt = now;

      if (newOrder.paymentMethod !== 'cod' || payFromWallet) {
        db.transactions.unshift({
          id: `tx-hrj-${Date.now()}`,
          orderId: newOrder.id,
          actorUserId: buyerUser.id,
          fromUser: buyerUser.name,
          toUser: 'حساب ضمان كنز اليمن (صفقة حراج)',
          walletProvider: newOrder.paymentMethod,
          referenceCode: refCode || trackingCode,
          amount: financials.totalCustomerPayable,
          currencyCode: newOrder.currencyCode || 'YER',
          originalAmount:
            newOrder.displayTotal ?? financials.totalCustomerPayable,
          exchangeRateToYer: newOrder.exchangeRateAtOrder ?? 1,
          txType: 'customer_payment',
          status: payFromWallet ? 'verified' : 'pending',
          note: payFromWallet
            ? `خصم من المحفظة وحجز ضمان شراء من الحراج (${listing.title})`
            : `حجز حوالة ${newOrder.paymentMethod} بانتظار المراجعة — حراج (${listing.title})`,
          createdAt: now,
        });
      }

      db.chatMessages.push({
        id: `msg-hrj-${Date.now()}`,
        orderId: newOrder.id,
        senderId: 'system',
        senderName: 'مركز الضمان المالي — حراج كنز اليمن',
        senderRole: 'staff',
        text: `تم فتح صفقة ضمان لسلعة الحراج "${listing.title}" بمبلغ ${listing.price.toLocaleString()} ر.ي + ${baseDelivery.toLocaleString()} ر.ي توصيل. لا يتحرر مبلغ البائع إلا بعد تأكيد استلام المشتري.`,
        createdAt: now,
      });

      appendAudit(
        buyerUser.name,
        buyerUser.role,
        `إنشاء طلب شراء بالضمان من الحراج (${trackingCode}): ${listing.title}`,
        trackingCode,
        'info'
      );
      dispatchNotification?.({
        section: 'haraj',
        eventType: 'haraj_activity',
        kind: 'order:created',
        title: `طلب شراء بالضمان لإعلانك "${listing.title}"`,
        body: `أنشأ ${buyerUser.name} صفقة ضمان رقم ${trackingCode} بمبلغ ${listing.price.toLocaleString()} ر.ي.`,
        entityType: 'order',
        entityId: newOrder.id,
        orderId: newOrder.id,
        actorUserId: buyerUser.id,
        targetUserIds: [listing.sellerId],
        targetRoles: ['admin', 'staff'],
      });
      saveDb();
      res.status(201).json({
        listing,
        order: sanitizeOrderForActor(newOrder, actor),
      });
    });
  });

  app.patch('/api/admin/haraj/reports/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (
      !hasPermission(actor, 'manage_catalog') &&
      !hasPermission(actor, 'admin_dashboard')
    ) {
      res.status(403).json({ error: 'غير مصرح بإدارة بلاغات سوق الحراج.' });
      return;
    }

    await withDbLock(() => {
      const report = db.harajReports.find((r) => r.id === req.params.id);
      if (!report) {
        res.status(404).json({ error: 'البلاغ غير موجود.' });
        return;
      }

      const { action, moderationNote } = req.body as {
        action?: 'dismiss' | 'suspend_listing' | 'restore_listing';
        moderationNote?: string;
      };
      if (
        action !== 'dismiss' &&
        action !== 'suspend_listing' &&
        action !== 'restore_listing'
      ) {
        res.status(400).json({ error: 'إجراء المراجعة الإدارية غير صالح.' });
        return;
      }

      const now = new Date().toISOString();
      const listing = db.harajListings.find((l) => l.id === report.listingId);

      if (action === 'dismiss') {
        report.status = 'resolved_dismissed';
        report.reviewedByName = actor.name;
        report.reviewedAt = now;
      } else if (action === 'suspend_listing') {
        report.status = 'resolved_suspended';
        report.reviewedByName = actor.name;
        report.reviewedAt = now;
        if (listing) {
          listing.status = 'suspended';
          listing.moderationNote =
            moderationNote?.trim() || 'تم تعليق الإعلان إدارياً بناءً على البلاغ.';
          listing.updatedAt = now;
        }
        db.harajReports.forEach((r) => {
          if (r.listingId === report.listingId && r.status === 'open') {
            r.status = 'resolved_suspended';
            r.reviewedByName = actor.name;
            r.reviewedAt = now;
          }
        });
      } else if (action === 'restore_listing') {
        report.status = 'resolved_dismissed';
        report.reviewedByName = actor.name;
        report.reviewedAt = now;
        if (listing && listing.status === 'suspended') {
          listing.status = 'active';
          listing.moderationNote = undefined;
          listing.updatedAt = now;
        }
      }

      appendAudit(
        actor.name,
        actor.role,
        `مراجعة بلاغ حراج (${action}): ${report.listingTitle}`,
        report.listingId,
        action === 'suspend_listing' ? 'warning' : 'info'
      );
      saveDb();
      res.json({ report, listing });
    });
  });
}
