import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  KeyRound,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Star,
  Store,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { ExpressiveMascot } from './common/ExpressiveMascot';
import { CharacterDialogueBanner } from './common/CharacterDialogueBanner';
import type {
  ChatMessage,
  CommissionConfig,
  PlatformOrder,
  PlatformUser,
  StoreVendor,
  SupportedCurrencyCode,
} from '../types/platform';
import {
  DISPUTE_STATUS_LABELS,
  WALLET_LABELS,
  getOrderStatusLabel,
  isStorePickupOrder,
} from '../utils/commissionEngine';
import { createCurrencyFormatter } from '../utils/currencyEngine';
import {
  calculateExactDistanceKm,
  computeLiveDriverProgressAndRemainingKm,
  estimateDeliveryEtaMinutes,
} from '../utils/accountingEngine';
import { isValidGeoCoordinate } from '../utils/authPersistence';
import {
  buildPlatformOrderPdfSpec,
  type PdfDocumentSpec,
} from '../utils/pdfExport';
import {
  PICKUP_PROGRESS_STEPS,
  SIMPLIFIED_PROGRESS_STEPS,
  buildRoleOrderFinancialView,
  computeOrderCounts,
  filterAccountOrders,
  formatOrderShortDateAr,
  getAvailableRelationCounts,
  getItemsCountLabelAr,
  getOrderProgressPercent,
  getRelationLabelAr,
  getScopedAccountOrders,
  getSimplifiedProgressIndex,
  resolveOrderViewerRelation,
  type OrderRelationFilter,
  type OrderStatusFilter,
} from '../utils/orderTrackingViewModel';
import { DocumentExportModal } from './business/DocumentExportModal';
import { FourPartyEscrowCard } from './FourPartyEscrowCard';
import { LiveOrderGoogleMap } from './LiveOrderGoogleMap';
import { QrPinBadge } from './QrPinBadge';

interface OrderTrackingViewProps {
  orders: PlatformOrder[];
  stores: StoreVendor[];
  config?: CommissionConfig;
  selectedOrderId: string | null;
  onSelectOrder: (orderId: string) => void;
  chatMessages: ChatMessage[];
  currentUser: PlatformUser | null;
  supportNumber: string;
  mapsApiKey?: string;
  onSendMessage: (orderId: string, text: string) => Promise<void>;
  onConfirmReceipt: (orderId: string, rating: number) => Promise<void>;
  onDisputeOrder?: (orderId: string, reason: string) => Promise<void>;
  onOpenBoxDispute?: (orderId: string, reason: string) => Promise<void>;
  onCancelOrder?: (orderId: string) => Promise<void>;
  onReorder?: (order: PlatformOrder) => void;
  onRefreshNow?: () => Promise<void>;
  lastSyncedAt?: string;
  activeCurrency?: SupportedCurrencyCode;
  onChangeCurrency?: (currency: SupportedCurrencyCode) => void;
}

type DetailTab = 'details' | 'map' | 'chat';

function getStatusTextColorClass(status: PlatformOrder['status']): string {
  if (status === 'cancelled') return 'text-red-700';
  if (status === 'delivered') return 'text-[#0E7C5B]';
  if (status === 'pending_review' || status === 'awaiting_driver') {
    return 'text-[#B45309]';
  }
  return 'text-[#0E7C5B]';
}

export const OrderTrackingView: React.FC<OrderTrackingViewProps> = ({
  orders,
  stores,
  config,
  selectedOrderId,
  onSelectOrder,
  chatMessages,
  currentUser,
  supportNumber,
  mapsApiKey = '',
  onSendMessage,
  onConfirmReceipt,
  onDisputeOrder,
  onOpenBoxDispute,
  onCancelOrder,
  onReorder,
  onRefreshNow,
  activeCurrency = 'YER',
}) => {
  const formatMoney = useMemo(
    () => createCurrencyFormatter(activeCurrency, config?.currencyConfig),
    [activeCurrency, config?.currencyConfig]
  );

  const isAdminOrStaff =
    currentUser?.role === 'admin' || currentUser?.role === 'staff';

  const personalOrders = useMemo(
    () => getScopedAccountOrders(currentUser, orders, stores, false),
    [currentUser, orders, stores]
  );

  // Admins default to their own orders if they have any; otherwise allow inspecting all platform orders
  const [adminScopeMode, setAdminScopeMode] = useState<'mine' | 'all'>(() =>
    isAdminOrStaff && personalOrders.length === 0 && orders.length > 0
      ? 'all'
      : 'mine'
  );

  useEffect(() => {
    if (!isAdminOrStaff) {
      setAdminScopeMode('mine');
    }
  }, [isAdminOrStaff]);

  const scopedOrders = useMemo(
    () =>
      getScopedAccountOrders(
        currentUser,
        orders,
        stores,
        isAdminOrStaff && adminScopeMode === 'all'
      ),
    [currentUser, orders, stores, isAdminOrStaff, adminScopeMode]
  );

  const relationCounts = useMemo(
    () => getAvailableRelationCounts(currentUser, scopedOrders, stores),
    [currentUser, scopedOrders, stores]
  );

  const hasMultipleRelations = useMemo(() => {
    const activeTypes = [
      relationCounts.buying > 0,
      relationCounts.selling > 0,
      relationCounts.driving > 0,
    ].filter(Boolean).length;
    return activeTypes > 1;
  }, [relationCounts]);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>('all');
  const [relationFilter, setRelationFilter] = useState<OrderRelationFilter>('all');
  const [detailTab, setDetailTab] = useState<DetailTab>('details');
  const [showQrCode, setShowQrCode] = useState(false);
  const [showAdminEscrow, setShowAdminEscrow] = useState(false);

  const [chatInput, setChatInput] = useState('');
  const [sending, setSending] = useState(false);
  const [ratingValue, setRatingValue] = useState(5);
  const [confirming, setConfirming] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [disputeOpenForm, setDisputeOpenForm] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeBusy, setDisputeBusy] = useState(false);
  const [openBoxFormOpen, setOpenBoxFormOpen] = useState(false);
  const [openBoxReason, setOpenBoxReason] = useState('');
  const [openBoxBusy, setOpenBoxBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'tracking' | 'pin' | null>(null);
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);

  const counts = useMemo(
    () => computeOrderCounts(scopedOrders),
    [scopedOrders]
  );

  const filteredOrders = useMemo(
    () =>
      filterAccountOrders(currentUser, scopedOrders, stores, {
        statusFilter,
        searchQuery,
        relationFilter: hasMultipleRelations ? relationFilter : 'all',
      }),
    [
      currentUser,
      scopedOrders,
      stores,
      statusFilter,
      searchQuery,
      hasMultipleRelations,
      relationFilter,
    ]
  );

  const activeOrder = useMemo(() => {
    if (filteredOrders.length === 0) return null;
    return (
      filteredOrders.find((o) => o.id === selectedOrderId) ||
      filteredOrders[0]
    );
  }, [filteredOrders, selectedOrderId]);

  // Reset transient per-order disclosures when switching orders
  useEffect(() => {
    setConfirmCancel(false);
    setDisputeOpenForm(false);
    setDisputeReason('');
    setOpenBoxFormOpen(false);
    setOpenBoxReason('');
    setShowQrCode(false);
    setShowAdminEscrow(false);
    setActionErr('');
  }, [activeOrder?.id]);

  const activeRelation = useMemo(
    () =>
      activeOrder
        ? resolveOrderViewerRelation(currentUser, activeOrder, stores)
        : 'unrelated',
    [currentUser, activeOrder, stores]
  );

  const financialView = useMemo(
    () =>
      activeOrder
        ? buildRoleOrderFinancialView(activeOrder, activeRelation)
        : null,
    [activeOrder, activeRelation]
  );

  const orderMessages = useMemo(() => {
    if (!activeOrder) return [];
    return chatMessages.filter((m) => m.orderId === activeOrder.id);
  }, [chatMessages, activeOrder]);

  const routeMetrics = useMemo(() => {
    if (!activeOrder) {
      return { km: 0, remainingKm: 0, eta: 0, hasLiveGps: false, progress: 0 };
    }
    const c = activeOrder.coordinates;
    const km = calculateExactDistanceKm(
      c.pickupLat,
      c.pickupLng,
      c.dropoffLat,
      c.dropoffLng
    );
    const hasLiveGps = isValidGeoCoordinate(c.driverLat, c.driverLng);
    const live = computeLiveDriverProgressAndRemainingKm({
      pickupLat: c.pickupLat,
      pickupLng: c.pickupLng,
      dropoffLat: c.dropoffLat,
      dropoffLng: c.dropoffLng,
      driverLat: c.driverLat,
      driverLng: c.driverLng,
      fallbackProgress: c.driverProgress,
    });
    const eta = estimateDeliveryEtaMinutes({ order: activeOrder });
    const progress = getOrderProgressPercent(
      activeOrder.status,
      hasLiveGps ? live.progressPercent : c.driverProgress
    );
    return {
      km,
      remainingKm: live.remainingKm,
      eta,
      hasLiveGps,
      progress,
    };
  }, [activeOrder]);

  const handleCopyText = async (key: 'tracking' | 'pin', text: string) => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } else {
      setActionMsg(`الرمز: ${text}`);
    }
  };

  const handleManualRefresh = async () => {
    if (!onRefreshNow) return;
    setRefreshing(true);
    try {
      await onRefreshNow();
    } finally {
      setRefreshing(false);
    }
  };

  const handleSelectOrderItem = (orderId: string) => {
    onSelectOrder(orderId);
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !chatInput.trim()) return;
    setSending(true);
    setActionErr('');
    try {
      await onSendMessage(activeOrder.id, chatInput.trim());
      setChatInput('');
    } catch (err) {
      setActionErr(
        err instanceof Error ? err.message : 'تعذر إرسال الرسالة حالياً.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleConfirmOrder = async () => {
    if (!activeOrder) return;
    setConfirming(true);
    setActionErr('');
    try {
      await onConfirmReceipt(activeOrder.id, ratingValue);
      setActionMsg('تم تأكيد استلام الطلب بنجاح. شكراً لتسوقك معنا.');
    } catch (err) {
      setActionErr(
        err instanceof Error ? err.message : 'تعذر تأكيد الاستلام.'
      );
    } finally {
      setConfirming(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!activeOrder || !onCancelOrder) return;
    setCancelling(true);
    setActionErr('');
    try {
      await onCancelOrder(activeOrder.id);
      setConfirmCancel(false);
      setActionMsg(
        activeOrder.paymentMethod !== 'cod' || activeOrder.paidFromWallet
          ? `تم إلغاء الطلب ${activeOrder.trackingCode} وإرجاع المبلغ لمحفظتك.`
          : `تم إلغاء الطلب ${activeOrder.trackingCode}.`
      );
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'تعذر إلغاء الطلب.');
    } finally {
      setCancelling(false);
    }
  };

  const handleOpenDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !onDisputeOrder || disputeReason.trim().length < 4) {
      setActionErr('يرجى كتابة سبب واضح للبلاغ (4 أحرف على الأقل).');
      return;
    }
    setDisputeBusy(true);
    setActionErr('');
    setActionMsg('');
    try {
      await onDisputeOrder(activeOrder.id, disputeReason.trim());
      setDisputeOpenForm(false);
      setDisputeReason('');
      setActionMsg('تم تسجيل البلاغ وإيقاف تسوية الطلب مؤقتاً للمراجعة.');
    } catch (err) {
      setActionErr(
        err instanceof Error ? err.message : 'تعذر تسجيل البلاغ حالياً.'
      );
    } finally {
      setDisputeBusy(false);
    }
  };

  const handleSubmitOpenBox = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !onOpenBoxDispute || openBoxReason.trim().length < 4) {
      setActionErr('يرجى وصف السبب بوضوح (4 أحرف على الأقل).');
      return;
    }
    setOpenBoxBusy(true);
    setActionErr('');
    try {
      await onOpenBoxDispute(activeOrder.id, openBoxReason.trim());
      setOpenBoxFormOpen(false);
      setOpenBoxReason('');
      setActionMsg('تم رفع بلاغ فحص الصندوق وتجميد التسوية للمراجعة.');
    } catch (err) {
      setActionErr(
        err instanceof Error ? err.message : 'تعذر تسجيل البلاغ حالياً.'
      );
    } finally {
      setOpenBoxBusy(false);
    }
  };

  const handleShareTracking = async () => {
    if (!activeOrder) return;
    const url = new URL(window.location.href);
    url.search = `?track=${encodeURIComponent(activeOrder.trackingCode)}`;
    const shareUrl = url.toString();
    try {
      if (navigator.share) {
        await navigator.share({
          title: `تتبع طلب ${activeOrder.trackingCode}`,
          url: shareUrl,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setActionMsg(`تم نسخ رابط تتبع الطلب ${activeOrder.trackingCode}.`);
      window.setTimeout(() => setActionMsg(''), 3500);
    } catch {
      setActionMsg(`رابط التتبع: ${shareUrl}`);
    }
  };

  const handleOpenInvoicePdf = () => {
    if (!activeOrder) return;
    const viewerRole =
      activeRelation === 'driver'
        ? 'driver'
        : activeRelation === 'seller'
          ? 'merchant'
          : activeRelation === 'admin'
            ? 'admin'
            : 'customer';
    setExportSpec(buildPlatformOrderPdfSpec(activeOrder, viewerRole));
  };

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setRelationFilter('all');
  };

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'all' ||
    relationFilter !== 'all';

  const statusTabs: { id: OrderStatusFilter; label: string; count: number }[] = [
    { id: 'all', label: 'الكل', count: counts.all },
    { id: 'active', label: 'نشطة', count: counts.active },
    { id: 'delivered', label: 'مكتملة', count: counts.delivered },
    { id: 'cancelled', label: 'ملغاة', count: counts.cancelled },
  ];

  // Derived flags strictly for the selected order
  const isPickupOrder = activeOrder ? isStorePickupOrder(activeOrder) : false;
  const isCustomerOwner = activeRelation === 'customer';
  const showDeliveryPin = Boolean(
    activeOrder &&
      isCustomerOwner &&
      activeOrder.deliveryPin &&
      activeOrder.status !== 'cancelled' &&
      activeOrder.status !== 'delivered' &&
      activeOrder.paymentVerificationStatus !== 'pending_transfer_check' &&
      activeOrder.paymentVerificationStatus !== 'rejected' &&
      !activeOrder.customerConfirmedReceipt
  );

  const canCustomerCancel = Boolean(
    activeOrder &&
      isCustomerOwner &&
      onCancelOrder &&
      (activeOrder.status === 'pending_review' ||
        activeOrder.status === 'awaiting_driver' ||
        (isPickupOrder && activeOrder.status === 'merchant_confirmed'))
  );

  const canConfirmReceipt = Boolean(
    activeOrder &&
      isCustomerOwner &&
      !activeOrder.customerConfirmedReceipt &&
      activeOrder.disputeStatus !== 'open' &&
      (activeOrder.status === 'picked_up' ||
        activeOrder.status === 'in_transit' ||
        activeOrder.status === 'delivered' ||
        (isPickupOrder &&
          (activeOrder.status === 'merchant_confirmed' ||
            activeOrder.status === 'awaiting_driver')))
  );

  const openBoxDeadlineMs = activeOrder?.openBoxDisputeAllowedUntil
    ? new Date(activeOrder.openBoxDisputeAllowedUntil).getTime()
    : 0;
  const canFileOpenBox = Boolean(
    activeOrder &&
      onOpenBoxDispute &&
      isCustomerOwner &&
      activeOrder.status === 'delivered' &&
      (!activeOrder.disputeStatus || activeOrder.disputeStatus === 'none') &&
      activeOrder.settlementStatus !== 'refunded' &&
      (openBoxDeadlineMs === 0 || Date.now() <= openBoxDeadlineMs)
  );
  const openBoxHoursLeft =
    openBoxDeadlineMs > Date.now()
      ? Math.max(1, Math.ceil((openBoxDeadlineMs - Date.now()) / 3600000))
      : 24;

  const canOpenDispute = Boolean(
    activeOrder &&
      onDisputeOrder &&
      activeOrder.status !== 'cancelled' &&
      activeOrder.escrowStage !== 'released_to_all' &&
      activeOrder.settlementStatus !== 'verified' &&
      activeOrder.disputeStatus !== 'open' &&
      (activeRelation === 'customer' ||
        activeRelation === 'seller' ||
        activeRelation === 'driver')
  );

  const hasAssignedDriver = Boolean(
    !isPickupOrder && activeOrder?.driverId && activeOrder?.driverName
  );

  const stepIndex = activeOrder
    ? getSimplifiedProgressIndex(activeOrder.status, isPickupOrder)
    : -1;
  const progressSteps = isPickupOrder
    ? PICKUP_PROGRESS_STEPS
    : SIMPLIFIED_PROGRESS_STEPS;

  const mapsDirectionsUrl = activeOrder
    ? isPickupOrder
      ? `https://www.google.com/maps/search/?api=1&query=${activeOrder.coordinates.pickupLat},${activeOrder.coordinates.pickupLng}`
      : `https://www.google.com/maps/dir/?api=1&origin=${
          routeMetrics.hasLiveGps
            ? activeOrder.coordinates.driverLat
            : activeOrder.coordinates.pickupLat
        },${
          routeMetrics.hasLiveGps
            ? activeOrder.coordinates.driverLng
            : activeOrder.coordinates.pickupLng
        }&destination=${activeOrder.coordinates.dropoffLat},${
          activeOrder.coordinates.dropoffLng
        }`
    : '';

  const showCleanDriverWhatsapp =
    hasAssignedDriver &&
    Boolean(activeOrder?.driverPhone) &&
    activeRelation !== 'driver';

  const normalizedDriverPhone = activeOrder?.driverPhone
    ? activeOrder.driverPhone.replace(/^967/, '').replace(/\D/g, '')
    : '';

  return (
    <div dir="rtl" className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-24 sm:pb-20 space-y-6">
      <CharacterDialogueBanner section="tracking" />
      {/* Page Header — single clean row */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E2DFD7]">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#121619] text-balance">
              طلباتي
            </h1>
            <p className="text-sm text-[#4B5563] mt-1">
              {scopedOrders.length > 0
                ? `متابعة ${scopedOrders.length === 1 ? 'طلب واحد' : `${scopedOrders.length} طلبات`} مرتبطة بحسابك`
                : 'لا توجد طلبات مرتبطة بحسابك حالياً'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdminOrStaff && orders.length > personalOrders.length && (
            <div
              role="group"
              aria-label="نطاق عرض الطلبات"
              className="inline-flex items-center p-1 bg-[#EFECE4] rounded-lg"
            >
              <button
                type="button"
                onClick={() => setAdminScopeMode('mine')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  adminScopeMode === 'mine'
                    ? 'bg-white text-[#121619]'
                    : 'text-[#4B5563] hover:text-[#121619]'
                }`}
              >
                طلباتي ({personalOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setAdminScopeMode('all')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  adminScopeMode === 'all'
                    ? 'bg-white text-[#121619]'
                    : 'text-[#4B5563] hover:text-[#121619]'
                }`}
              >
                طلبات المنصة ({orders.length})
              </button>
            </div>
          )}

          {onRefreshNow && (
            <button
              type="button"
              disabled={refreshing}
              onClick={handleManualRefresh}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg border border-[#D1CEC5] bg-white hover:bg-[#F7F6F2] text-xs font-semibold text-[#121619] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#0E7C5B] ${
                  refreshing ? 'animate-spin' : ''
                }`}
              />
              <span>تحديث</span>
            </button>
          )}
        </div>
      </header>

      {/* Empty State when account has no orders at all */}
      {scopedOrders.length === 0 ? (
        <section className="bg-white border border-[#E2DFD7] rounded-2xl py-12 px-6 text-center flex flex-col items-center gap-3">
          <ExpressiveMascot id="tracking_package" size="xl" motion="float" showGroundShadow />
          <h2 className="text-lg font-bold text-[#121619]">
            لا توجد طلبات مسجلة في حسابك بعد
          </h2>
          <p className="text-sm text-[#4B5563] max-w-md mx-auto">
            عند إتمام أي طلب من المتاجر أو الخدمات، ستظهر تفاصيله وحالة توصيله هنا مباشرة.
          </p>
        </section>
      ) : (
        <>
          {/* Single Clean Toolbar: Status tabs + Search (+ Relation filter only when user has mixed roles) */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="تصفية الطلبات حسب الحالة"
                className="inline-flex items-center gap-1 p-1 bg-[#EFECE4] rounded-lg overflow-x-auto no-scrollbar max-w-full"
              >
                {statusTabs.map((tab) => {
                  const isActive = statusFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setStatusFilter(tab.id)}
                      className={`px-3.5 py-1.5 min-h-[36px] text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                        isActive
                          ? 'bg-white text-[#121619]'
                          : 'text-[#4B5563] hover:text-[#121619]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`font-mono-num tabular-nums text-[11px] ${
                          isActive ? 'text-[#0E7C5B]' : 'text-[#6B7280]'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {hasMultipleRelations && (
                <div
                  role="group"
                  aria-label="نوع العلاقة بالطلب"
                  className="inline-flex items-center gap-1 p-1 bg-[#EFECE4] rounded-lg"
                >
                  <button
                    type="button"
                    onClick={() => setRelationFilter('all')}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                      relationFilter === 'all'
                        ? 'bg-white text-[#121619]'
                        : 'text-[#4B5563]'
                    }`}
                  >
                    الكل
                  </button>
                  {relationCounts.buying > 0 && (
                    <button
                      type="button"
                      onClick={() => setRelationFilter('buying')}
                      className={`px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                        relationFilter === 'buying'
                          ? 'bg-white text-[#121619]'
                          : 'text-[#4B5563]'
                      }`}
                    >
                      مشترياتي ({relationCounts.buying})
                    </button>
                  )}
                  {relationCounts.selling > 0 && (
                    <button
                      type="button"
                      onClick={() => setRelationFilter('selling')}
                      className={`px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                        relationFilter === 'selling'
                          ? 'bg-white text-[#121619]'
                          : 'text-[#4B5563]'
                      }`}
                    >
                      طلبات متجري ({relationCounts.selling})
                    </button>
                  )}
                  {relationCounts.driving > 0 && (
                    <button
                      type="button"
                      onClick={() => setRelationFilter('driving')}
                      className={`px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                        relationFilter === 'driving'
                          ? 'bg-white text-[#121619]'
                          : 'text-[#4B5563]'
                      }`}
                    >
                      توصيلاتي ({relationCounts.driving})
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="relative w-full md:w-80 shrink-0">
              <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="my-orders-search" className="sr-only">
                ابحث برقم الطلب أو اسم المتجر أو المنتج
              </label>
              <input
                id="my-orders-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث برقم الطلب أو المتجر أو المنتج"
                className="w-full h-10 pr-9 pl-9 text-sm bg-white border border-[#D1CEC5] rounded-lg focus:outline-2 focus:outline-[#0E7C5B] focus:border-transparent"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#121619] p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Feedback messages */}
          {actionMsg && (
            <div
              role="status"
              className="px-4 py-3 bg-[#ECFDF5] border border-[#0E7C5B]/25 text-[#065F46] text-sm font-medium rounded-xl flex items-center justify-between gap-3"
            >
              <span>{actionMsg}</span>
              <button
                type="button"
                onClick={() => setActionMsg('')}
                aria-label="إغلاق التنبيه"
                className="text-[#065F46]/70 hover:text-[#065F46] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {actionErr && (
            <div
              role="alert"
              className="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm font-medium rounded-xl flex items-center justify-between gap-3"
            >
              <span>{actionErr}</span>
              <button
                type="button"
                onClick={() => setActionErr('')}
                aria-label="إغلاق الخطأ"
                className="text-red-700/70 hover:text-red-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Filter Empty State */}
          {filteredOrders.length === 0 ? (
            <section className="bg-white border border-[#E2DFD7] rounded-2xl py-14 px-6 text-center space-y-3">
              <p className="text-base font-bold text-[#121619]">
                لا توجد طلبات مطابقة للتصفية الحالية
              </p>
              <p className="text-sm text-[#4B5563]">
                جرّب تغيير حالة الطلب أو مسح عبارة البحث لعرض جميع طلباتك.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-2 px-4 py-2 min-h-[40px] bg-[#121619] text-white text-xs font-semibold rounded-lg hover:bg-[#272D33] cursor-pointer"
                >
                  عرض جميع الطلبات
                </button>
              )}
            </section>
          ) : (
            /* Clean Master-Detail Grid */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Right Column (RTL Start): Order List */}
              <aside
                aria-label="قائمة طلباتك"
                className="lg:col-span-4 min-w-0"
              >
                {/* Mobile Horizontal Strip */}
                <div className="flex lg:hidden items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
                  {filteredOrders.map((ord) => {
                    const isSelected = ord.id === activeOrder?.id;
                    return (
                      <button
                        key={ord.id}
                        type="button"
                        onClick={() => handleSelectOrderItem(ord.id)}
                        aria-pressed={isSelected}
                        className={`shrink-0 w-60 text-right p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                          isSelected
                            ? 'bg-[#121619] text-white border-[#121619]'
                            : 'bg-white text-[#121619] border-[#E2DFD7]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold truncate">
                            {ord.storeName}
                          </span>
                        </div>
                        <div
                          className={`text-xs flex items-center gap-1.5 ${
                            isSelected ? 'text-[#CBD5E1]' : 'text-[#4B5563]'
                          }`}
                        >
                          <span className="font-mono-num">
                            {ord.trackingCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">
                            {getOrderStatusLabel(ord)}
                          </span>
                        </div>
                        <div
                          className={`text-sm font-bold font-mono-num tabular-nums ${
                            isSelected ? 'text-[#6EE7B7]' : 'text-[#0E7C5B]'
                          }`}
                        >
                          {formatMoney(ord.financials.totalCustomerPayable)}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Desktop Clean Vertical List (Single Container with Hairline Dividers) */}
                <div className="hidden lg:block bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden divide-y divide-[#E2DFD7]">
                  {filteredOrders.map((ord) => {
                    const isSelected = ord.id === activeOrder?.id;
                    const rel = resolveOrderViewerRelation(
                      currentUser,
                      ord,
                      stores
                    );
                    const dateStr = formatOrderShortDateAr(ord.createdAt);
                    const listAmount =
                      rel === 'seller'
                        ? ord.financials.merchantNetPayout
                        : rel === 'driver'
                          ? ord.financials.driverNetEarnings
                          : ord.financials.totalCustomerPayable;

                    return (
                      <button
                        key={ord.id}
                        type="button"
                        onClick={() => handleSelectOrderItem(ord.id)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`w-full text-right p-4 transition-colors cursor-pointer space-y-2 block ${
                          isSelected
                            ? 'bg-[#0E7C5B]/[0.06]'
                            : 'bg-white hover:bg-[#F7F6F2]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-bold text-[#121619] line-clamp-1">
                            {ord.storeName}
                          </span>
                          <span
                            className={`text-xs font-semibold whitespace-nowrap shrink-0 ${getStatusTextColorClass(
                              ord.status
                            )}`}
                          >
                            {getOrderStatusLabel(ord)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#6B7280]">
                          <span className="font-mono-num text-[#4B5563]">
                            {ord.trackingCode}
                          </span>
                          {dateStr && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{dateStr}</span>
                            </>
                          )}
                          {hasMultipleRelations && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{getRelationLabelAr(rel)}</span>
                            </>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="text-xs text-[#4B5563]">
                            {getItemsCountLabelAr(ord)}
                          </span>
                          <span className="text-sm font-bold font-mono-num tabular-nums text-[#121619]">
                            {formatMoney(listAmount)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </aside>

              {/* Left Column (RTL End): Selected Order Workspace */}
              {activeOrder && financialView && (
                <section
                  aria-label={`تفاصيل الطلب ${activeOrder.trackingCode}`}
                  className="lg:col-span-8 bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden min-w-0"
                >
                  {/* Order Top Summary Band */}
                  <div className="p-5 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#4B5563]">
                          <span className="font-mono-num font-semibold text-[#121619]">
                            {activeOrder.trackingCode}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText('tracking', activeOrder.trackingCode)
                            }
                            aria-label={`نسخ رقم الطلب ${activeOrder.trackingCode}`}
                            className="inline-flex items-center gap-1 text-[#0E7C5B] hover:underline font-medium cursor-pointer"
                          >
                            {copiedKey === 'tracking' ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>تم النسخ</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>نسخ</span>
                              </>
                            )}
                          </button>
                          {formatOrderShortDateAr(activeOrder.createdAt) && (
                            <span className="whitespace-nowrap">
                              {formatOrderShortDateAr(activeOrder.createdAt)}
                            </span>
                          )}
                          <span
                            className={`font-semibold whitespace-nowrap ${getStatusTextColorClass(
                              activeOrder.status
                            )}`}
                          >
                            {getOrderStatusLabel(activeOrder)}
                          </span>
                        </div>

                        <h2 className="text-xl font-bold text-[#121619]">
                          {activeOrder.storeName}
                        </h2>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleOpenInvoicePdf}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold border border-[#D1CEC5] bg-white hover:bg-[#F7F6F2] text-[#121619] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#0E7C5B]" />
                          <span>الفاتورة</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleShareTracking}
                          aria-label="مشاركة رابط تتبع الطلب"
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold border border-[#D1CEC5] bg-white hover:bg-[#F7F6F2] text-[#121619] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Share2 className="w-3.5 h-3.5 text-[#4B5563]" />
                          <span className="hidden sm:inline">مشاركة</span>
                        </button>

                        {onReorder &&
                          isCustomerOwner &&
                          (activeOrder.status === 'delivered' ||
                            activeOrder.status === 'cancelled') && (
                            <button
                              type="button"
                              onClick={() => onReorder(activeOrder)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold bg-[#0E7C5B] hover:bg-[#0B6449] text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>إعادة الطلب</span>
                            </button>
                          )}
                      </div>
                    </div>

                    {/* Clean Internal Section Tabs */}
                    <div
                      role="tablist"
                      aria-label="أقسام تفاصيل الطلب"
                      className="flex items-center gap-6 border-b border-[#E2DFD7] -mx-5 sm:-mx-6 px-5 sm:px-6 pt-1"
                    >
                      {(
                        [
                          { id: 'details', label: 'التفاصيل والمتابعة' },
                          { id: 'map', label: isPickupOrder ? 'موقع المتجر' : 'مسار التوصيل' },
                          {
                            id: 'chat',
                            label:
                              orderMessages.length > 0
                                ? `المحادثة (${orderMessages.length})`
                                : 'المحادثة',
                          },
                        ] as const
                      ).map((tab) => {
                        const active = detailTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setDetailTab(tab.id)}
                            className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'border-[#0E7C5B] text-[#0E7C5B]'
                                : 'border-transparent text-[#4B5563] hover:text-[#121619]'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Tab 1: Details & Tracking */}
                  {detailTab === 'details' && (
                    <div className="px-5 sm:px-6 pb-6 space-y-6">
                      {/* Progress Timeline OR Cancelled Notice */}
                      {activeOrder.status === 'cancelled' ? (
                        <div className="flex items-start gap-3 py-4 px-4 bg-red-50 rounded-xl text-sm text-red-800">
                          <XCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-700" />
                          <div className="space-y-1">
                            <div className="font-bold">تم إلغاء هذا الطلب</div>
                            <p className="text-xs text-red-700 leading-relaxed">
                              {financialView.escrowMessage}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            {progressSteps.map((step, idx) => {
                              const completed = idx <= stepIndex;
                              const isCurrent = idx === stepIndex;
                              return (
                                <div key={step.id} className="space-y-2">
                                  <div
                                    className={`h-1.5 rounded-full transition-colors ${
                                      completed
                                        ? 'bg-[#0E7C5B]'
                                        : 'bg-[#E2DFD7]'
                                    }`}
                                  />
                                  <div
                                    className={`text-xs leading-tight ${
                                      isCurrent
                                        ? 'font-bold text-[#121619]'
                                        : completed
                                          ? 'font-medium text-[#0E7C5B]'
                                          : 'text-[#6B7280]'
                                    }`}
                                  >
                                    {step.label}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#4B5563]">
                            {isPickupOrder ? (
                              <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-[#0E7C5B]">
                                <Store className="w-3.5 h-3.5" />
                                استلام مباشر من مقر المتجر (بدون توصيل / بدون سائق)
                              </span>
                            ) : (
                              <>
                                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                                  <Navigation className="w-3.5 h-3.5 text-[#0E7C5B]" />
                                  {routeMetrics.hasLiveGps &&
                                  activeOrder.status !== 'delivered'
                                    ? `متبقي ${Number(routeMetrics.remainingKm).toFixed(1)} كم`
                                    : `المسافة ${Number(routeMetrics.km).toFixed(1)} كم`}
                                </span>
                                {activeOrder.status !== 'delivered' && (
                                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                                    <Clock className="w-3.5 h-3.5 text-[#4B5563]" />
                                    الوقت المتوقع {routeMetrics.eta} دقيقة
                                  </span>
                                )}
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailTab('map')}
                              className="text-[#0E7C5B] font-semibold hover:underline cursor-pointer whitespace-nowrap"
                            >
                              {isPickupOrder ? 'عرض موقع المتجر على الخريطة' : 'عرض المسار على الخريطة'}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Dispute Banner (only when an active dispute exists) */}
                      {activeOrder.disputeStatus &&
                        activeOrder.disputeStatus !== 'none' && (
                          <div
                            className={`p-4 rounded-xl text-xs space-y-1 ${
                              activeOrder.disputeStatus === 'open'
                                ? 'bg-red-50 text-red-800'
                                : 'bg-[#F7F6F2] text-[#121619]'
                            }`}
                          >
                            <div className="font-bold text-sm">
                              {DISPUTE_STATUS_LABELS[activeOrder.disputeStatus]}
                            </div>
                            {activeOrder.disputeReason && (
                              <p>السبب: {activeOrder.disputeReason}</p>
                            )}
                            {activeOrder.disputeResolvedNote && (
                              <p className="font-semibold text-[#0E7C5B]">
                                {activeOrder.disputeResolvedNote}
                              </p>
                            )}
                          </div>
                        )}

                      {/* Delivery PIN (Strictly Customer Owner + Active Undelivered Order) */}
                      {showDeliveryPin && activeOrder.deliveryPin && (
                        <div
                          data-testid="customer-delivery-pin-card"
                          className="p-4 sm:p-5 bg-[#F7F6F2] rounded-xl space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1">
                              <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[#121619]">
                                <KeyRound className="w-4 h-4 text-[#0E7C5B]" />
                                <span>رمز استلام الطلب</span>
                              </div>
                              <p className="text-xs text-[#4B5563] leading-relaxed max-w-md">
                                {isPickupOrder
                                  ? 'احتفظ بهذا الرمز لتسليمه لموظف المتجر عند استلام طلبك وفحصه.'
                                  : 'احتفظ بهذا الرمز ولا تسلمه للكابتن إلا بعد استلام طلبك وفحصه.'}
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <div
                                dir="ltr"
                                className="px-4 pl-5 py-2 bg-white border border-[#D1CEC5] rounded-lg font-mono-num text-xl font-bold tracking-[0.25em] text-[#121619] text-center"
                              >
                                {activeOrder.deliveryPin}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText(
                                    'pin',
                                    activeOrder.deliveryPin || ''
                                  )
                                }
                                aria-label="نسخ رمز الاستلام"
                                className="h-11 px-3 rounded-lg bg-white border border-[#D1CEC5] hover:border-[#0E7C5B] text-[#121619] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedKey === 'pin' ? (
                                  <Check className="w-4 h-4 text-[#0E7C5B]" />
                                ) : (
                                  <Copy className="w-4 h-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowQrCode((v) => !v)}
                                aria-expanded={showQrCode}
                                aria-label={
                                  showQrCode
                                    ? 'إخفاء رمز QR'
                                    : 'عرض رمز QR للاستلام'
                                }
                                className="h-11 px-3 rounded-lg bg-white border border-[#D1CEC5] hover:border-[#0E7C5B] text-[#121619] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <QrCode className="w-4 h-4 text-[#0E7C5B]" />
                                <span>QR</span>
                              </button>
                            </div>
                          </div>

                          {showQrCode && (
                            <div className="pt-2 flex justify-center sm:justify-end">
                              <QrPinBadge
                                kind="delivery"
                                trackingCode={activeOrder.trackingCode}
                                pin={activeOrder.deliveryPin}
                                size={108}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {/* Confirm Delivery Action (Customer Owner) */}
                      {canConfirmReceipt && (
                        <div className="p-4 sm:p-5 bg-[#ECFDF5]/60 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="space-y-1">
                            <h3 className="text-sm font-bold text-[#121619]">
                              {activeOrder.status === 'delivered'
                                ? 'هل وصل طلبك؟ أكد الاستلام لإتمام الطلب'
                                : 'هل استلمت طلبك بالفعل؟'}
                            </h3>
                            <p className="text-xs text-[#4B5563]">
                              اختر تقييمك للخدمة ثم اضغط تأكيد الاستلام.
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 shrink-0">
                            <div
                              role="group"
                              aria-label="تقييم الطلب"
                              className="inline-flex items-center gap-1"
                            >
                              {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                  key={star}
                                  type="button"
                                  onClick={() => setRatingValue(star)}
                                  aria-label={`تقييم ${star} من 5`}
                                  className="p-0.5 cursor-pointer"
                                >
                                  <Star
                                    className={`w-5 h-5 ${
                                      star <= ratingValue
                                        ? 'text-[#D4A459] fill-[#D4A459]'
                                        : 'text-[#D1CEC5]'
                                    }`}
                                  />
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              disabled={confirming}
                              onClick={handleConfirmOrder}
                              className="px-5 py-2.5 min-h-[42px] bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                            >
                              {confirming ? 'جاري التأكيد...' : 'تأكيد الاستلام'}
                            </button>
                          </div>
                        </div>
                      )}

                      {activeOrder.customerConfirmedReceipt &&
                        isCustomerOwner && (
                          <div className="flex items-center gap-2 text-sm font-semibold text-[#0E7C5B]">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>
                              تم تأكيد استلام الطلب وتقييمك (
                              {activeOrder.customerRating || 5}/5)
                            </span>
                          </div>
                        )}

                      {/* Two-Column Delivery Info & Driver (Single Hairline Band) */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 py-5 border-y border-[#E2DFD7]">
                        <div className="space-y-1.5">
                          <div className="text-xs font-semibold text-[#6B7280] flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#0E7C5B]" />
                            <span>{isPickupOrder ? 'عنوان المتجر للاستلام' : 'عنوان التوصيل'}</span>
                          </div>
                          <div className="text-sm font-semibold text-[#121619]">
                            {isPickupOrder
                              ? `${activeOrder.pickupGovernorate} — ${activeOrder.pickupDistrict}`
                              : `${activeOrder.dropoffGovernorate} — ${activeOrder.dropoffDistrict}`}
                          </div>
                          <p className="text-xs text-[#4B5563] leading-relaxed">
                            {activeOrder.dropoffAddress}
                          </p>
                          <a
                            href={mapsDirectionsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7C5B] hover:underline pt-1"
                          >
                            <span>فتح في خرائط جوجل</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>

                        <div className="space-y-1.5">
                          {isPickupOrder ? (
                            <>
                              <div className="text-xs font-semibold text-[#6B7280] flex items-center gap-1.5">
                                <Store className="w-3.5 h-3.5 text-[#0E7C5B]" />
                                <span>طريقة الاستلام</span>
                              </div>
                              <div className="text-sm font-semibold text-[#0E7C5B]">
                                استلام مباشر من مقر المتجر (بدون توصيل / بدون سائق)
                              </div>
                              <p className="text-xs text-[#4B5563] leading-relaxed">
                                {activeOrder.status === 'cancelled'
                                  ? 'تم إلغاء هذا الطلب.'
                                  : activeOrder.status === 'delivered'
                                    ? 'تم تسليم الطلب لك في مقر المتجر بنجاح.'
                                    : activeOrder.status === 'awaiting_driver'
                                      ? 'طلبك جاهز في المتجر الآن! يمكنك الحضور للاستلام وتزويد البائع برمز الاستلام.'
                                      : activeOrder.status === 'pending_review'
                                        ? 'الطلب قيد مراجعة الدفع قبل البدء بتجهيزه في المتجر.'
                                        : 'يتم تجهيز طلبك حالياً في مقر المتجر، وسيظهر لك فور جاهزيته للاستلام.'}
                              </p>
                            </>
                          ) : hasAssignedDriver && activeRelation !== 'driver' ? (
                            <>
                              <div className="text-xs font-semibold text-[#6B7280] flex items-center gap-1.5">
                                <Truck className="w-3.5 h-3.5 text-[#0E7C5B]" />
                                <span>كابتن التوصيل</span>
                              </div>
                              <div className="text-sm font-semibold text-[#121619]">
                                {activeOrder.driverName}
                              </div>
                              {activeOrder.driverPhone && (
                                <div className="flex flex-wrap items-center gap-2 pt-1.5">
                                  <a
                                    href={`tel:${activeOrder.driverPhone}`}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#D1CEC5] bg-white hover:bg-[#F7F6F2] text-[#121619] rounded-lg"
                                  >
                                    <Phone className="w-3.5 h-3.5 text-[#0E7C5B]" />
                                    <span>اتصال</span>
                                  </a>
                                  {showCleanDriverWhatsapp && (
                                    <a
                                      href={`https://wa.me/967${normalizedDriverPhone}?text=${encodeURIComponent(
                                        `مرحباً ${activeOrder.driverName}، بخصوص الطلب رقم ${activeOrder.trackingCode}`
                                      )}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0E7C5B]/10 hover:bg-[#0E7C5B]/20 text-[#0E7C5B] rounded-lg"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                      <span>واتساب</span>
                                    </a>
                                  )}
                                </div>
                              )}
                            </>
                          ) : (
                            <>
                              <div className="text-xs font-semibold text-[#6B7280] flex items-center gap-1.5">
                                <Store className="w-3.5 h-3.5 text-[#0E7C5B]" />
                                <span>
                                  {activeRelation === 'driver'
                                    ? 'بيانات المستلم'
                                    : 'حالة الكابتن'}
                                </span>
                              </div>
                              {activeRelation === 'driver' ? (
                                <div className="space-y-1">
                                  <div className="text-sm font-semibold text-[#121619]">
                                    {activeOrder.customerName}
                                  </div>
                                  <a
                                    href={`tel:${activeOrder.customerPhone}`}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7C5B] hover:underline font-mono-num"
                                  >
                                    <Phone className="w-3.5 h-3.5" />
                                    <span>{activeOrder.customerPhone}</span>
                                  </a>
                                </div>
                              ) : (
                                <p className="text-xs text-[#4B5563] leading-relaxed">
                                  {activeOrder.status === 'cancelled'
                                    ? 'تم إلغاء التوصيل لهذا الطلب.'
                                    : 'جاري تنسيق أقرب كابتن متاح لاستلام طلبك من المتجر.'}
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {/* Order Items List */}
                      <div className="space-y-3">
                        <h3 className="text-sm font-bold text-[#121619]">
                          الأصناف ({getItemsCountLabelAr(activeOrder)})
                        </h3>
                        <ul className="divide-y divide-[#E2DFD7]">
                          {activeOrder.items.map((item) => (
                            <li
                              key={`${item.productId}-${item.title}`}
                              className="py-2.5 flex items-center justify-between gap-4 text-sm"
                            >
                              <div className="min-w-0">
                                <span className="text-[#121619] font-medium">
                                  {item.title}
                                </span>
                                <span className="text-xs text-[#6B7280] font-mono-num mr-2">
                                  × {item.qty}
                                </span>
                              </div>
                              <span className="font-mono-num tabular-nums font-semibold text-[#121619] shrink-0">
                                {formatMoney(item.unitPrice * item.qty)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Strictly Role-Scoped Financial Summary */}
                      <div className="pt-4 border-t border-[#E2DFD7] space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-[#121619]">
                            {financialView.heading}
                          </h3>
                          <span className="text-xs text-[#4B5563]">
                            {WALLET_LABELS[activeOrder.paymentMethod] ||
                              activeOrder.paymentMethod}
                          </span>
                        </div>

                        <dl className="space-y-2 text-sm">
                          {financialView.lines.map((line) => (
                            <div
                              key={line.id}
                              className={`flex items-center justify-between gap-4 ${
                                line.emphasize
                                  ? 'pt-2.5 border-t border-[#E2DFD7] text-base font-bold'
                                  : ''
                              }`}
                            >
                              <dt
                                className={
                                  line.emphasize
                                    ? 'text-[#121619]'
                                    : 'text-[#4B5563]'
                                }
                              >
                                {line.label}
                              </dt>
                              <dd
                                className={`font-mono-num tabular-nums font-semibold ${
                                  line.tone === 'positive'
                                    ? 'text-[#0E7C5B]'
                                    : line.tone === 'negative'
                                      ? 'text-red-700'
                                      : line.tone === 'accent'
                                        ? 'text-[#B45309]'
                                        : 'text-[#121619]'
                                }`}
                              >
                                {line.amount < 0 ? '-' : ''}
                                {formatMoney(Math.abs(line.amount))}
                              </dd>
                            </div>
                          ))}
                        </dl>

                        {/* Plain-Language Payment Protection Note */}
                        <div
                          data-testid="order-escrow-stage-clarity"
                          className={`flex items-center gap-2 text-xs pt-2 ${
                            financialView.escrowTone === 'danger'
                              ? 'text-red-700'
                              : financialView.escrowTone === 'warning'
                                ? 'text-[#B45309]'
                                : financialView.escrowTone === 'neutral'
                                  ? 'text-[#4B5563]'
                                  : 'text-[#0E7C5B]'
                          }`}
                        >
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>{financialView.escrowMessage}</span>
                        </div>

                        {/* Admin-Only Collapsible 4-Party Accounting Breakdown */}
                        {financialView.showFourPartyAdminDetails && (
                          <div className="pt-2">
                            <button
                              type="button"
                              onClick={() => setShowAdminEscrow((v) => !v)}
                              aria-expanded={showAdminEscrow}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4B5563] hover:text-[#121619] cursor-pointer"
                            >
                              {showAdminEscrow ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                              <span>عرض تفاصيل التسوية الإدارية للطلب</span>
                            </button>
                            {showAdminEscrow && (
                              <div className="mt-3">
                                <FourPartyEscrowCard
                                  order={activeOrder}
                                  viewerRole={currentUser?.role}
                                  currency={activeCurrency}
                                  currencyConfig={config?.currencyConfig}
                                  onOpenBoxDispute={onOpenBoxDispute}
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Contextual Secondary Actions (Cancel / Open-Box / Dispute / Support) */}
                      <div className="pt-4 border-t border-[#E2DFD7] space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div className="flex flex-wrap items-center gap-4">
                            {canCustomerCancel && !confirmCancel && (
                              <button
                                type="button"
                                onClick={() => setConfirmCancel(true)}
                                className="font-semibold text-red-700 hover:underline cursor-pointer"
                              >
                                إلغاء الطلب
                              </button>
                            )}

                            {canFileOpenBox && !openBoxFormOpen && (
                              <button
                                type="button"
                                onClick={() => setOpenBoxFormOpen(true)}
                                className="font-semibold text-[#B45309] hover:underline cursor-pointer"
                              >
                                إبلاغ عن مشكلة في المنتج ({openBoxHoursLeft} س)
                              </button>
                            )}

                            {canOpenDispute && !disputeOpenForm && (
                              <button
                                type="button"
                                onClick={() => setDisputeOpenForm(true)}
                                className="inline-flex items-center gap-1 font-semibold text-[#4B5563] hover:text-red-700 cursor-pointer"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>رفع شكوى أو نزاع</span>
                              </button>
                            )}
                          </div>

                          <a
                            href={`https://wa.me/${supportNumber}?text=${encodeURIComponent(
                              `استفسار حول الطلب رقم ${activeOrder.trackingCode}`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-semibold text-[#0E7C5B] hover:underline"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>مساعدة عبر واتساب</span>
                          </a>
                        </div>

                        {confirmCancel && canCustomerCancel && (
                          <div className="p-3.5 bg-red-50 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
                            <span className="text-red-900 font-medium">
                              هل أنت متأكد من إلغاء الطلب {activeOrder.trackingCode}؟
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={cancelling}
                                onClick={handleCancelOrder}
                                className="px-3.5 py-2 bg-red-700 hover:bg-red-800 text-white font-semibold rounded-lg cursor-pointer"
                              >
                                {cancelling ? 'جاري الإلغاء...' : 'تأكيد الإلغاء'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancel(false)}
                                className="px-3 py-2 bg-white border border-[#D1CEC5] text-[#121619] rounded-lg cursor-pointer"
                              >
                                تراجع
                              </button>
                            </div>
                          </div>
                        )}

                        {openBoxFormOpen && canFileOpenBox && (
                          <form
                            onSubmit={handleSubmitOpenBox}
                            className="p-4 bg-[#FDF8EE] rounded-xl space-y-2.5 text-xs"
                          >
                            <label
                              htmlFor="open-box-reason"
                              className="block font-bold text-[#78350F]"
                            >
                              وصف المشكلة أو سبب الإرجاع
                            </label>
                            <input
                              id="open-box-reason"
                              type="text"
                              required
                              minLength={4}
                              value={openBoxReason}
                              onChange={(e) => setOpenBoxReason(e.target.value)}
                              placeholder="مثال: المنتج مختلف عن الوصف أو به عيب..."
                              className="w-full px-3 py-2 bg-white border border-[#E6CE9A] rounded-lg"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="submit"
                                disabled={openBoxBusy}
                                className="px-4 py-2 bg-[#B45309] text-white font-semibold rounded-lg cursor-pointer"
                              >
                                {openBoxBusy ? 'جاري الإرسال...' : 'إرسال البلاغ'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setOpenBoxFormOpen(false)}
                                className="px-3 py-2 bg-white border border-[#D1CEC5] rounded-lg cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </div>
                          </form>
                        )}

                        {disputeOpenForm && canOpenDispute && (
                          <form
                            onSubmit={handleOpenDispute}
                            className="p-4 bg-red-50 rounded-xl space-y-2.5 text-xs"
                          >
                            <label
                              htmlFor="order-dispute-reason"
                              className="block font-bold text-red-900"
                            >
                              سبب الشكوى أو النزاع
                            </label>
                            <input
                              id="order-dispute-reason"
                              type="text"
                              required
                              minLength={4}
                              value={disputeReason}
                              onChange={(e) => setDisputeReason(e.target.value)}
                              placeholder="اشرح المشكلة بإيجاز لمراجعتها..."
                              className="w-full px-3 py-2 bg-white border border-red-200 rounded-lg"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="submit"
                                disabled={disputeBusy}
                                className="px-4 py-2 bg-red-700 text-white font-semibold rounded-lg cursor-pointer"
                              >
                                {disputeBusy ? 'جاري الإرسال...' : 'تأكيد رفع الشكوى'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDisputeOpenForm(false)}
                                className="px-3 py-2 bg-white border border-[#D1CEC5] rounded-lg cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Tab 2: Delivery Route & Map */}
                  {detailTab === 'map' && (
                    <div className="px-5 sm:px-6 pb-6 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B5563]">
                        <div>
                          {isPickupOrder ? (
                            <>
                              <span className="font-semibold text-[#121619]">
                                مقر المتجر: {activeOrder.storeName}
                              </span>
                              <span className="mx-1.5" aria-hidden="true">
                                ·
                              </span>
                              <span>
                                {activeOrder.pickupGovernorate} — {activeOrder.pickupDistrict}
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="font-semibold text-[#121619]">
                                {activeOrder.pickupDistrict}
                              </span>
                              <span className="mx-1.5" aria-hidden="true">
                                ←
                              </span>
                              <span className="font-semibold text-[#121619]">
                                {activeOrder.dropoffDistrict}
                              </span>
                              <span className="mx-1.5" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-mono-num">
                                {Number(routeMetrics.km).toFixed(1)} كم
                              </span>
                              {activeOrder.status !== 'delivered' &&
                                activeOrder.status !== 'cancelled' && (
                                  <>
                                    <span className="mx-1.5" aria-hidden="true">
                                      ·
                                    </span>
                                    <span>
                                      الوصول المتوقع {routeMetrics.eta} دقيقة
                                    </span>
                                  </>
                                )}
                            </>
                          )}
                        </div>
                        <a
                          href={mapsDirectionsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#0E7C5B] hover:underline"
                        >
                          <span>فتح في خرائط جوجل</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>

                      <LiveOrderGoogleMap order={activeOrder} apiKey={mapsApiKey} />

                      <div className="text-xs text-[#4B5563] flex flex-wrap items-center gap-2 pt-1">
                        <MapPin className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                        <span>
                          {isPickupOrder ? 'موقع الاستلام من المتجر:' : 'عنوان التسليم:'}{' '}
                          {activeOrder.dropoffAddress}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Tab 3: Order Messages */}
                  {detailTab === 'chat' && (
                    <div className="px-5 sm:px-6 pb-6 flex flex-col gap-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B5563]">
                        <span>
                          {isPickupOrder
                            ? `محادثة الطلب ${activeOrder.trackingCode} مع المتجر`
                            : `محادثة الطلب ${activeOrder.trackingCode} مع المتجر والكابتن`}
                        </span>
                        <a
                          href={`https://wa.me/${supportNumber}?text=${encodeURIComponent(
                            `استفسار حول الطلب رقم ${activeOrder.trackingCode}`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#0E7C5B] hover:underline"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>واتساب الدعم</span>
                        </a>
                      </div>

                      <div className="h-[340px] overflow-y-auto p-4 flex flex-col gap-3 bg-[#F7F6F2] rounded-xl">
                        {orderMessages.length === 0 ? (
                          <div className="h-full flex flex-col items-center justify-center text-center gap-2 text-xs text-[#6B7280]">
                            <MessageCircle className="w-7 h-7 text-[#9CA3AF]" strokeWidth={1.5} />
                            <span>لا توجد رسائل بعد. اكتب رسالتك بالأسفل للتواصل.</span>
                          </div>
                        ) : (
                          orderMessages.map((msg) => {
                            const isMine =
                              currentUser && msg.senderId === currentUser.id;
                            return (
                              <div
                                key={msg.id}
                                className={`w-fit max-w-[82%] px-4 py-2.5 rounded-2xl text-sm ${
                                  isMine
                                    ? 'bg-[#0E7C5B] text-white self-end rounded-bl-sm'
                                    : 'bg-white text-[#121619] border border-[#E2DFD7] self-start rounded-br-sm'
                                }`}
                              >
                                <div
                                  className={`text-[11px] font-semibold mb-1 ${
                                    isMine ? 'text-white/80' : 'text-[#6B7280]'
                                  }`}
                                >
                                  {msg.senderName}
                                </div>
                                <p className="leading-relaxed text-xs sm:text-sm">
                                  {msg.text}
                                </p>
                              </div>
                            );
                          })
                        )}
                      </div>

                      <form
                        onSubmit={handleChatSubmit}
                        className="flex items-center gap-2"
                      >
                        <label htmlFor="order-chat-input" className="sr-only">
                          اكتب رسالتك
                        </label>
                        <input
                          id="order-chat-input"
                          type="text"
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          placeholder="اكتب رسالتك هنا..."
                          className="flex-1 min-w-0 h-11 px-3.5 text-sm bg-white border border-[#D1CEC5] rounded-lg focus:outline-2 focus:outline-[#0E7C5B]"
                        />
                        <button
                          type="submit"
                          disabled={sending || !chatInput.trim()}
                          aria-label="إرسال الرسالة"
                          className="h-11 px-5 bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-50 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <Send className="w-4 h-4" />
                          <span>إرسال</span>
                        </button>
                      </form>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </>
      )}

      <DocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />
    </div>
  );
};
