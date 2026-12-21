import React, { useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  Send,
  MessageCircle,
  Truck,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Star,
  RefreshCw,
  Phone,
  Share2,
  XCircle,
  Navigation,
  ExternalLink,
  KeyRound,
  AlertTriangle,
  Copy,
  Check,
  RotateCcw,
  FileText,
} from 'lucide-react';
import type {
  ChatMessage,
  CommissionConfig,
  OrderStatus,
  PlatformOrder,
  PlatformUser,
  StoreVendor,
  SupportedCurrencyCode,
} from '../types/platform';
import {
  ORDER_STATUS_LABELS,
  WALLET_LABELS,
  formatYER,
} from '../utils/commissionEngine';
import {
  calculateExactDistanceKm,
  computeLiveDriverProgressAndRemainingKm,
  estimateDeliveryEtaMinutes,
} from '../utils/accountingEngine';
import { isValidGeoCoordinate } from '../utils/authPersistence';
import { getVisibleOrdersForUser } from '../utils/permissions';
import { buildPlatformOrderPdfSpec, type PdfDocumentSpec } from '../utils/pdfExport';
import { mergeSiteContent } from '../utils/siteContentEngine';
import { resolveAppShellMode } from '../utils/storefrontLayoutEngine';
import { DocumentExportModal } from './business/DocumentExportModal';
import { LiveOrderMap } from './LiveOrderMap';
import { FourPartyEscrowCard } from './FourPartyEscrowCard';
import { QrPinBadge } from './QrPinBadge';
import { UnifiedFilterBar, type UnifiedFilterChip } from './UnifiedFilterBar';

interface OrderTrackingViewProps {
  orders: PlatformOrder[];
  stores: StoreVendor[];
  config?: CommissionConfig;
  selectedOrderId: string | null;
  onSelectOrder: (orderId: string) => void;
  chatMessages: ChatMessage[];
  currentUser: PlatformUser | null;
  supportNumber: string;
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

const TIMELINE_STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'pending_review', label: 'تأكيد الضمان' },
  { status: 'awaiting_driver', label: 'بانتظار السائق' },
  { status: 'driver_assigned', label: 'قبول السائق' },
  { status: 'picked_up', label: 'الاستلام من المتجر' },
  { status: 'in_transit', label: 'في الطريق إليك' },
  { status: 'delivered', label: 'تم التسليم' },
];

export const OrderTrackingView: React.FC<OrderTrackingViewProps> = ({
  orders,
  stores,
  config,
  selectedOrderId,
  onSelectOrder,
  chatMessages,
  currentUser,
  supportNumber,
  onSendMessage,
  onConfirmReceipt,
  onDisputeOrder,
  onOpenBoxDispute,
  onCancelOrder,
  onReorder,
  onRefreshNow,
  lastSyncedAt,
}) => {
  const shellMode = config
    ? resolveAppShellMode(mergeSiteContent(config.siteContent).appShellMode).id
    : undefined;
  const [searchCode, setSearchCode] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'active' | 'delivered' | 'cancelled'
  >('all');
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
  const [copiedKey, setCopiedKey] = useState<'tracking' | 'pin' | null>(null);
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);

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

  const scopedOrders = useMemo(
    () => getVisibleOrdersForUser(currentUser, orders, stores),
    [currentUser, orders, stores]
  );

  const searchTrimmed = searchCode.trim().toLowerCase();

  const filteredOrders = useMemo(() => {
    return scopedOrders.filter((o) => {
      if (statusFilter === 'active') {
        if (o.status === 'delivered' || o.status === 'cancelled') return false;
      } else if (statusFilter === 'delivered') {
        if (o.status !== 'delivered') return false;
      } else if (statusFilter === 'cancelled') {
        if (o.status !== 'cancelled') return false;
      }
      if (searchTrimmed) {
        const hay = `${o.trackingCode} ${o.storeName} ${ORDER_STATUS_LABELS[o.status]}`.toLowerCase();
        if (!hay.includes(searchTrimmed)) return false;
      }
      return true;
    });
  }, [scopedOrders, statusFilter, searchTrimmed]);

  const searchMatchedOrder = useMemo(() => {
    if (!searchTrimmed) return null;
    return (
      filteredOrders[0] ||
      scopedOrders.find(
        (o) =>
          o.trackingCode.toLowerCase().includes(searchTrimmed) ||
          o.storeName.toLowerCase().includes(searchTrimmed)
      ) ||
      null
    );
  }, [filteredOrders, scopedOrders, searchTrimmed]);

  const searchNotFound = Boolean(searchTrimmed) && !searchMatchedOrder;

  const activeOrder = useMemo(() => {
    if (searchMatchedOrder) return searchMatchedOrder;
    return (
      filteredOrders.find((o) => o.id === selectedOrderId) ||
      filteredOrders[0] ||
      scopedOrders.find((o) => o.id === selectedOrderId) ||
      scopedOrders[0] ||
      null
    );
  }, [filteredOrders, scopedOrders, selectedOrderId, searchMatchedOrder]);

  useEffect(() => {
    if (!onRefreshNow || !activeOrder ||
      activeOrder.status === 'delivered' || activeOrder.status === 'cancelled') {
      return;
    }

    const intervalId = window.setInterval(() => {
      if (!document.hidden) {
        void onRefreshNow();
      }
    }, 5000);

    return () => window.clearInterval(intervalId);
  }, [activeOrder?.id, activeOrder?.status, onRefreshNow]);

  const orderMessages = useMemo(() => {
    if (!activeOrder) return [];
    return chatMessages.filter((m) => m.orderId === activeOrder.id);
  }, [chatMessages, activeOrder]);

  const currentStepIndex = useMemo(() => {
    if (!activeOrder || activeOrder.status === 'cancelled') return -1;
    const idx = TIMELINE_STEPS.findIndex((s) => s.status === activeOrder.status);
    return idx >= 0 ? idx : 1;
  }, [activeOrder]);

  const routeMetrics = useMemo(() => {
    if (!activeOrder) {
      return {
        km: 0,
        remainingKm: 0,
        eta: 0,
        hasLiveGps: false,
        progressPercent: 0,
      };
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
    return {
      km,
      remainingKm: live.remainingKm,
      eta,
      hasLiveGps,
      progressPercent: live.progressPercent,
    };
  }, [activeOrder]);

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
      setActionMsg('تم تأكيد استلام الطلب وتحرير الضمان المالي بنجاح.');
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
          ? `تم إلغاء الطلب ${activeOrder.trackingCode} وإرجاع المبلغ لمحفظتك بنجاح.`
          : `تم إلغاء الطلب ${activeOrder.trackingCode} بنجاح.`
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
      setActionErr('يرجى كتابة سبب واضح للنزاغ (4 أحرف على الأقل).');
      return;
    }
    setDisputeBusy(true);
    setActionErr('');
    setActionMsg('');
    try {
      await onDisputeOrder(activeOrder.id, disputeReason.trim());
      setDisputeOpenForm(false);
      setDisputeReason('');
      setActionMsg(
        'تم تجميد الضمان المالي للطلب وإحالة النزاع إلى لجنة التحكيم الإدارية.'
      );
    } catch (err) {
      setActionErr(
        err instanceof Error ? err.message : 'تعذر تسجيل النزاع حالياً.'
      );
    } finally {
      setDisputeBusy(false);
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

  const handleShareTracking = async () => {
    if (!activeOrder) return;
    const url = new URL(window.location.href);
    url.search = `?track=${encodeURIComponent(activeOrder.trackingCode)}`;
    const shareUrl = url.toString();
    try {
      if (navigator.share) {
        await navigator.share({
          title: `تتبع طلب ${activeOrder.trackingCode} — كنز اليمن`,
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

  const trackingActiveChips: UnifiedFilterChip[] = [
    ...(searchCode.trim()
      ? [
          {
            id: 'code',
            label: `بحث: "${searchCode.trim()}"`,
            onRemove: () => setSearchCode(''),
          },
        ]
      : []),
    ...(statusFilter !== 'all'
      ? [
          {
            id: 'status',
            label: `الحالة: ${
              statusFilter === 'active'
                ? 'نشط'
                : statusFilter === 'delivered'
                  ? 'مكتمل'
                  : 'ملغى'
            }`,
            onRemove: () => setStatusFilter('all'),
          },
        ]
      : []),
  ];

  const trackingUnifiedBar = (
    <UnifiedFilterBar
      testId="tracking-unified-filter-bar"
      ariaLabel="شريط البحث والفرز لتتبع الطلبات"
      shellMode={shellMode}
      colorPalette={config?.siteContent?.storefrontColorPalette || 'royal_mocha'}
      searchInputId="track-code-input"
      searchValue={searchCode}
      onSearchChange={setSearchCode}
      searchPlaceholder="ابحث بكود التتبع أو اسم المتجر..."
      activeFilterChips={trackingActiveChips}
      activeFilterCount={
        (searchCode.trim() ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0)
      }
      onResetFilters={() => {
        setSearchCode('');
        setStatusFilter('all');
      }}
      resultCount={filteredOrders.length}
      resultLabel="طلب"
      primaryControls={
        scopedOrders.length > 0 ? (
          <select
            id="select-order-dropdown"
            aria-label="اختر طلباً للتتبع"
            value={activeOrder?.id || scopedOrders[0].id}
            onChange={(e) => {
              setSearchCode('');
              setConfirmCancel(false);
              onSelectOrder(e.target.value);
            }}
            className="h-9 px-2 sm:px-2.5 text-[11px] sm:text-xs font-semibold rounded-lg bg-[rgba(255,255,255,0.12)] text-white border border-[rgba(253,230,138,0.30)] cursor-pointer max-w-[140px] sm:max-w-[220px] truncate"
          >
            {scopedOrders.map((o) => (
              <option key={o.id} value={o.id} className="text-[#121619] bg-white">
                {o.trackingCode} — {o.storeName}
              </option>
            ))}
          </select>
        ) : undefined
      }
      quickToggles={[
        {
          id: 'all',
          label: `الكل (${scopedOrders.length})`,
          active: statusFilter === 'all',
          onClick: () => setStatusFilter('all'),
        },
        {
          id: 'active',
          label: `نشط (${
            scopedOrders.filter(
              (o) => o.status !== 'delivered' && o.status !== 'cancelled'
            ).length
          })`,
          active: statusFilter === 'active',
          onClick: () => setStatusFilter('active'),
        },
        {
          id: 'delivered',
          label: `مكتمل (${
            scopedOrders.filter((o) => o.status === 'delivered').length
          })`,
          active: statusFilter === 'delivered',
          onClick: () => setStatusFilter('delivered'),
        },
        {
          id: 'cancelled',
          label: `ملغى (${
            scopedOrders.filter((o) => o.status === 'cancelled').length
          })`,
          active: statusFilter === 'cancelled',
          onClick: () => setStatusFilter('cancelled'),
        },
      ]}
      trailingActions={
        <>
          {activeOrder && (
            <button
              type="button"
              onClick={handleShareTracking}
              aria-label="مشاركة رابط التتبع"
              className="hidden sm:inline-flex items-center gap-1 h-9 px-2.5 rounded-lg bg-[#1E252A] hover:bg-[#272D33] border border-[#2F373E] text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>مشاركة</span>
            </button>
          )}
          {onRefreshNow && (
            <button
              type="button"
              disabled={refreshing}
              onClick={handleManualRefresh}
              aria-label="تحديث الطلبات"
              className="inline-flex items-center gap-1 h-9 px-2.5 rounded-lg bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">تحديث</span>
            </button>
          )}
        </>
      }
    />
  );

  if (!activeOrder) {
    return (
      <div className="pb-12">
        {trackingUnifiedBar}
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10">
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-10 text-center space-y-2">
            <p className="text-base font-semibold text-[#121619]">
              لا توجد طلبات ضمن نطاق صلاحيات حسابك حالياً.
            </p>
            <p className="text-xs text-[#4B5563]">
              يمكنك إنشاء طلب جديد من المتاجر أو التبديل إلى حساب آخر من نافذة الحساب.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const progress = routeMetrics.hasLiveGps
    ? routeMetrics.progressPercent
    : activeOrder.coordinates.driverProgress;

  const isCustomerOwner =
    currentUser?.role === 'customer' && currentUser.id === activeOrder.customerId;
  const canCustomerCancel =
    isCustomerOwner &&
    Boolean(onCancelOrder) &&
    (activeOrder.status === 'pending_review' ||
      activeOrder.status === 'awaiting_driver');
  const mapsDirectionsOriginLat = routeMetrics.hasLiveGps
    ? activeOrder.coordinates.driverLat!
    : activeOrder.coordinates.pickupLat;
  const mapsDirectionsOriginLng = routeMetrics.hasLiveGps
    ? activeOrder.coordinates.driverLng!
    : activeOrder.coordinates.pickupLng;
  const mapsDirectionsUrl = `https://www.google.com/maps/dir/?api=1&origin=${mapsDirectionsOriginLat},${mapsDirectionsOriginLng}&destination=${activeOrder.coordinates.dropoffLat},${activeOrder.coordinates.dropoffLng}`;

  return (
    <div className="pb-10">
      {trackingUnifiedBar}
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 overflow-x-hidden">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E2DFD7] pb-5 min-w-0">
        <div>
          <h1 className="text-2xl font-bold text-[#121619]">
            التتبع الحي للطلبات وتحديد المسار
          </h1>
          <p className="text-sm text-[#4B5563] mt-1">
            تحديث تلقائي فوري مباشر · نطاق حسابك:{' '}
            <span className="font-mono-num font-semibold">
              {scopedOrders.length}
            </span>{' '}
            طلب
            {lastSyncedAt ? (
              <span className="font-mono-num text-xs text-[#6B7280] mr-2">
                · آخر مزامنة: {lastSyncedAt}
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto min-w-0">
          <label htmlFor="track-code-input" className="sr-only">
            ابحث برقم التتبع
          </label>
          <input
            id="track-code-input"
            type="text"
            value={searchCode}
            onChange={(e) => setSearchCode(e.target.value)}
            placeholder="كود التتبع (مثل WSL-9482)"
            className="w-full sm:w-48 min-w-0 px-3.5 py-2 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
          />

          <label htmlFor="select-order-dropdown" className="sr-only">
            اختر طلباً للتتبع
          </label>
          <select
            id="select-order-dropdown"
            value={activeOrder.id}
            onChange={(e) => {
              setSearchCode('');
              setConfirmCancel(false);
              onSelectOrder(e.target.value);
            }}
            className="w-full sm:w-auto max-w-full min-w-0 truncate px-3.5 py-2 min-h-[44px] text-sm bg-white border border-[#D1CEC5] rounded-lg"
          >
            {scopedOrders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.trackingCode} — {o.storeName} ({ORDER_STATUS_LABELS[o.status]})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              const viewerRole =
                currentUser?.role === 'driver'
                  ? 'driver'
                  : currentUser?.role === 'merchant' ||
                      currentUser?.role === 'craftsman'
                    ? 'merchant'
                    : currentUser?.role === 'admin' ||
                        currentUser?.role === 'staff'
                      ? 'admin'
                      : 'customer';
              setExportSpec(buildPlatformOrderPdfSpec(activeOrder, viewerRole));
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-bold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            <span>فاتورة الطلب PDF / واتساب</span>
          </button>

          <button
            type="button"
            onClick={handleShareTracking}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-semibold bg-white border border-[#D1CEC5] text-[#121619] rounded-lg hover:bg-[#F7F6F2] cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-4 h-4 text-[#0E7C5B]" />
            <span>مشاركة التتبع</span>
          </button>

          {onReorder &&
            (activeOrder.status === 'delivered' ||
              activeOrder.status === 'cancelled') && (
              <button
                type="button"
                onClick={() => onReorder(activeOrder)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg hover:bg-[#0B6449] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>إعادة الطلب</span>
              </button>
            )}

          {onRefreshNow && (
            <button
              type="button"
              disabled={refreshing}
              onClick={handleManualRefresh}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-xs font-semibold bg-[#121619] text-white rounded-lg hover:bg-[#272D33] cursor-pointer"
            >
              <RefreshCw
                className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`}
              />
              <span>تحديث</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Pills + Quick Order Switcher Strip */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-[#E2DFD7] rounded-lg">
            {(
              [
                { id: 'all', label: `الكل (${scopedOrders.length})` },
                {
                  id: 'active',
                  label: `قيد التنفيذ (${
                    scopedOrders.filter(
                      (o) => o.status !== 'delivered' && o.status !== 'cancelled'
                    ).length
                  })`,
                },
                {
                  id: 'delivered',
                  label: `مكتملة (${
                    scopedOrders.filter((o) => o.status === 'delivered').length
                  })`,
                },
                {
                  id: 'cancelled',
                  label: `ملغاة (${
                    scopedOrders.filter((o) => o.status === 'cancelled').length
                  })`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-[#121619] text-white'
                    : 'text-[#4B5563] hover:text-[#121619]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {searchNotFound && (
            <div className="flex items-center gap-2 text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-1.5 rounded-lg">
              <span>لا يوجد طلب مطابق لـ "{searchCode}" في حسابك.</span>
              <button
                type="button"
                onClick={() => setSearchCode('')}
                className="font-bold underline cursor-pointer"
              >
                مسح البحث
              </button>
            </div>
          )}
        </div>

        {filteredOrders.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 max-w-full">
            {filteredOrders.slice(0, 6).map((ord) => {
              const selected = ord.id === activeOrder.id;
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => {
                    setSearchCode('');
                    setConfirmCancel(false);
                    onSelectOrder(ord.id);
                  }}
                  className={`px-3.5 py-2 rounded-lg border text-right shrink-0 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#121619] text-white border-[#121619]'
                      : 'bg-white text-[#121619] border-[#E2DFD7] hover:border-[#0E7C5B]'
                  }`}
                >
                  <div className="text-xs font-bold font-mono-num">
                    {ord.trackingCode} · {formatYER(ord.financials.totalCustomerPayable)}
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      selected ? 'text-[#CBD5E1]' : 'text-[#4B5563]'
                    }`}
                  >
                    {ord.storeName} · {ORDER_STATUS_LABELS[ord.status]}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {actionMsg && (
        <div
          role="status"
          className="p-3 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0E7C5B] text-xs sm:text-sm font-semibold rounded-xl"
        >
          {actionMsg}
        </div>
      )}
      {actionErr && (
        <div
          role="alert"
          className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm rounded-xl"
        >
          {actionErr}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6 min-w-0">
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B5563] font-mono-num">
                  <span>
                    رقم التتبع {activeOrder.trackingCode} ·{' '}
                    {ORDER_STATUS_LABELS[activeOrder.status]}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText('tracking', activeOrder.trackingCode)
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded text-[11px] font-sans font-semibold text-[#121619] hover:border-[#0E7C5B] cursor-pointer"
                  >
                    {copiedKey === 'tracking' ? (
                      <>
                        <Check className="w-3 h-3 text-[#0E7C5B]" />
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>نسخ الكود</span>
                      </>
                    )}
                  </button>
                </div>
                <h2 className="text-lg font-bold text-[#121619] mt-0.5">
                  {activeOrder.pickupGovernorate} ({activeOrder.pickupDistrict}) ←{' '}
                  {activeOrder.dropoffGovernorate} ({activeOrder.dropoffDistrict})
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg text-[#121619] font-semibold">
                  <Navigation className="w-3.5 h-3.5 text-[#0E7C5B]" />
                  {routeMetrics.hasLiveGps &&
                  activeOrder.status !== 'delivered' &&
                  activeOrder.status !== 'cancelled'
                    ? `المتبقي: ${routeMetrics.remainingKm} كم (الكلية ${routeMetrics.km} كم)`
                    : `المسافة: ${routeMetrics.km} كم`}
                </span>
                {activeOrder.status !== 'delivered' &&
                  activeOrder.status !== 'cancelled' && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0E7C5B]/10 border border-[#0E7C5B]/25 rounded-lg text-[#0E7C5B] font-semibold">
                      <Clock className="w-3.5 h-3.5" />
                      الوصول المتوقع: {routeMetrics.eta} د
                    </span>
                  )}
                <span
                  className={`px-2 py-1 rounded-lg font-sans font-semibold ${
                    routeMetrics.hasLiveGps
                      ? 'bg-[#0E7C5B] text-white'
                      : 'bg-[#F7F6F2] border border-[#E2DFD7] text-[#4B5563]'
                  }`}
                >
                  {routeMetrics.hasLiveGps
                    ? 'بث GPS فعلي مباشر'
                    : 'مسار تقديري حسب المديرية'}
                </span>
                <span className="text-[#0E7C5B] font-bold">
                  اكتمال المسار {progress}%
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <LiveOrderMap order={activeOrder} />

              <div className="bg-[#121619] rounded-xl p-3.5 border border-[#272D33] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#CBD5E1]">
                <div className="space-y-1 min-w-0">
                  <div className="inline-flex items-center gap-1.5 break-words">
                    <MapPin className="w-3.5 h-3.5 text-[#D4A459] shrink-0" />
                    <span>{activeOrder.dropoffAddress}</span>
                    {activeOrder.coordinates.dropoffSource === 'gps' && (
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#0E7C5B]/25 text-[#6EE7B7] rounded">
                        موقع العميل GPS مؤكد
                      </span>
                    )}
                  </div>
                  <div className="font-mono-num text-[11px] text-[#94A3B8] flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>
                      التسليم: {activeOrder.coordinates.dropoffLat.toFixed(5)},{' '}
                      {activeOrder.coordinates.dropoffLng.toFixed(5)}
                    </span>
                    {routeMetrics.hasLiveGps && (
                      <span className="text-[#6EE7B7]">
                        الكابتن الحي:{' '}
                        {activeOrder.coordinates.driverLat!.toFixed(5)},{' '}
                        {activeOrder.coordinates.driverLng!.toFixed(5)}
                      </span>
                    )}
                    {activeOrder.coordinates.locationUpdatedAt && (
                      <span>
                        آخر تحديث GPS:{' '}
                        {new Date(
                          activeOrder.coordinates.locationUpdatedAt
                        ).toLocaleTimeString('en-GB', {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    )}
                  </div>
                </div>

                <a
                  href={mapsDirectionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#D4A459] hover:underline font-semibold whitespace-nowrap shrink-0"
                >
                  <span>فتح المسار في خرائط جوجل</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            {activeOrder.status === 'cancelled' ? (
              <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
                <XCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <div className="font-bold text-red-800 text-sm">
                    تم إلغاء هذا الطلب وإيقاف مسار التوصيل
                  </div>
                  <p className="text-red-700">
                    {activeOrder.settlementStatus === 'refunded'
                      ? `تم استرجاع كامل مبلغ الطلب (${formatYER(
                          activeOrder.financials.totalCustomerPayable
                        )}) إلى محفظة العميل داخل المنصة تلقائياً.`
                      : 'هذا الطلب ملغي ولا يترتب عليه أي خصم مستقبلي.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 pt-2">
                {TIMELINE_STEPS.map((step, index) => {
                  const done = index <= currentStepIndex;
                  return (
                    <div
                      key={step.status}
                      className={`p-2.5 rounded-lg border text-center ${
                        done
                          ? 'border-[#0E7C5B] bg-[#0E7C5B]/8 text-[#121619]'
                          : 'border-[#E2DFD7] bg-[#F7F6F2] text-[#6B7280]'
                      }`}
                    >
                      <div className="flex justify-center mb-1">
                        {done ? (
                          <CheckCircle2 className="w-4 h-4 text-[#0E7C5B]" />
                        ) : (
                          <Clock className="w-4 h-4 text-[#9CA3AF]" />
                        )}
                      </div>
                      <div className="text-[11px] font-semibold leading-tight">
                        {step.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pre-pickup Customer Cancel */}
            {canCustomerCancel && (
              <div className="p-3.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#4B5563]">
                  يمكنك إلغاء الطلب مجاناً قبل استلام السائق له
                  {activeOrder.paymentMethod !== 'cod' ||
                  activeOrder.paidFromWallet
                    ? ' مع استرجاع فوري لكامل المبلغ إلى محفظتك.'
                    : '.'}
                </div>
                {confirmCancel ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={cancelling}
                      onClick={handleCancelOrder}
                      className="px-3.5 py-2 min-h-[40px] bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 cursor-pointer"
                    >
                      {cancelling ? 'جاري الإلغاء...' : 'تأكيد الإلغاء نهائياً'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(false)}
                      className="px-3 py-2 min-h-[40px] border border-[#D1CEC5] bg-white text-xs rounded-lg cursor-pointer"
                    >
                      تراجع
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmCancel(true)}
                    className="px-3.5 py-2 min-h-[40px] border border-red-200 text-red-700 bg-white text-xs font-semibold rounded-lg hover:bg-red-50 cursor-pointer"
                  >
                    إلغاء الطلب
                  </button>
                )}
              </div>
            )}

            {/* Secret Customer Delivery Confirmation PIN */}
            {(isCustomerOwner ||
              currentUser?.role === 'admin' ||
              currentUser?.role === 'staff') &&
              activeOrder.deliveryPin &&
              activeOrder.status !== 'cancelled' &&
              activeOrder.paymentVerificationStatus !== 'pending_transfer_check' &&
              activeOrder.paymentVerificationStatus !== 'rejected' &&
              !activeOrder.customerConfirmedReceipt && (
                <div
                  data-testid="customer-delivery-pin-card"
                  className="p-4 bg-[#121619] text-white rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D4A459]">
                      <KeyRound className="w-4 h-4" />
                      <span>رمز أمان التسليم والاستلام الخاص بك (PIN)</span>
                    </div>
                    <p className="text-[11px] text-[#CBD5E1] leading-relaxed">
                      لا تسلم هذا الرمز للكابتن إلا بعد استلام طلبك وفحصه بالكامل.
                      يمكن للكابتن مسح رمز QR مباشرة أو إدخال الأرقام لتحرير الضمان فوراً.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <QrPinBadge
                      kind="delivery"
                      trackingCode={activeOrder.trackingCode}
                      pin={activeOrder.deliveryPin}
                      size={68}
                    />
                    <div className="px-4 py-2 bg-white text-[#121619] rounded-lg font-mono-num text-xl font-bold tracking-widest text-center">
                      {activeOrder.deliveryPin}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText('pin', activeOrder.deliveryPin || '')
                      }
                      aria-label="نسخ رمز الأمان"
                      className="inline-flex items-center gap-1 px-3 py-2.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      {copiedKey === 'pin' ? (
                        <Check className="w-4 h-4 text-[#6EE7B7]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      <span>{copiedKey === 'pin' ? 'تم النسخ' : 'نسخ'}</span>
                    </button>
                  </div>
                </div>
              )}

            {/* Stage-Relevant Escrow Trust Clarity Strip */}
            {activeOrder.status !== 'cancelled' && (
              <div
                data-testid="order-escrow-stage-clarity"
                className={`px-3.5 py-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs ${
                  activeOrder.paymentVerificationStatus === 'pending_transfer_check'
                    ? 'bg-amber-50 border border-amber-300 text-amber-900'
                    : activeOrder.paymentVerificationStatus === 'rejected'
                      ? 'bg-red-50 border border-red-300 text-red-900'
                      : 'bg-[#ECFDF5]/70 border border-[#0E7C5B]/25 text-[#065F46]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                  <span>
                    {activeOrder.customerConfirmedReceipt
                      ? 'اكتملت دورة الضمان وتم تأكيد التسليم بنجاح.'
                      : activeOrder.paymentVerificationStatus ===
                          'pending_transfer_check'
                        ? `الطلب بانتظار مطابقة الحوالة المالية (${activeOrder.paymentReference || 'بدون مرجع'}) من قسم المالية قبل طرحه للتوصيل أو تسليم التاجر.`
                        : activeOrder.paymentVerificationStatus === 'rejected'
                          ? 'تم رفض مطابقة الحوالة المالية لهذا الطلب.'
                          : activeOrder.status === 'pending_review' ||
                              activeOrder.status === 'merchant_confirmed' ||
                              activeOrder.status === 'awaiting_driver'
                            ? 'مبلغك محمي بالضمان المالي — يمكنك إلغاء الطلب مجاناً أو التواصل مع المتجر عبر الدردشة قبل استلام الكابتن.'
                            : 'الطلب في عهدة التوصيل الآن — احتفظ برمز الاستلام (PIN / QR) ولا تسلمه إلا بعد فحص الشحنة.'}
                  </span>
                </span>
                {activeOrder.driverPhone && activeOrder.driverId && (
                  <a
                    href={`tel:${activeOrder.driverPhone}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#0E7C5B]/30 text-[#0E7C5B] rounded-lg font-bold hover:bg-[#0E7C5B] hover:text-white transition-colors"
                  >
                    <Phone className="w-3 h-3" />
                    <span>اتصال مباشر بالكابتن</span>
                  </a>
                )}
              </div>
            )}

            {/* Customer Confirm Delivery & Rate Service */}
            {isCustomerOwner &&
              !activeOrder.customerConfirmedReceipt &&
              activeOrder.disputeStatus !== 'open' &&
              (activeOrder.status === 'picked_up' ||
                activeOrder.status === 'in_transit' ||
                activeOrder.status === 'delivered') && (
                <div className="p-4 bg-[#F7F6F2] border border-[#0E7C5B]/40 rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-[#121619]">
                        {activeOrder.status === 'delivered'
                          ? 'أفاد الكابتن بتسليم الطلب — يرجى تأكيد استلامك لتحرير الضمان'
                          : 'هل استلمت طلبك بنجاح؟'}
                      </div>
                      <div className="text-xs text-[#4B5563]">
                        تأكيد الاستلام يحرر مبلغ الضمان للتاجر والكابتن والموقع
                        ويسجل تقييمك.
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1 bg-white border border-[#E2DFD7] px-2 py-1 rounded-lg">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRatingValue(star)}
                            aria-label={`تقييم ${star} نجوم`}
                            className="cursor-pointer"
                          >
                            <Star
                              className={`w-4 h-4 ${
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
                        className="px-4 py-2 min-h-[44px] bg-[#0E7C5B] text-white text-xs font-semibold rounded-lg hover:bg-[#0B6449] cursor-pointer"
                      >
                        {confirming
                          ? 'جاري التأكيد...'
                          : 'تأكيد الاستلام وتحرير الضمان'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

            {/* Open Dispute / Freeze Escrow */}
            {onDisputeOrder &&
              activeOrder.status !== 'cancelled' &&
              activeOrder.escrowStage !== 'released_to_all' &&
              activeOrder.settlementStatus !== 'verified' &&
              activeOrder.disputeStatus !== 'open' &&
              (isCustomerOwner ||
                currentUser?.id === activeOrder.driverId ||
                currentUser?.role === 'merchant' ||
                currentUser?.role === 'craftsman') && (
                <div className="pt-1">
                  {!disputeOpenForm ? (
                    <button
                      type="button"
                      onClick={() => setDisputeOpenForm(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>
                        واجهت مشكلة؟ فتح نزاع وإيقاف تحرير الضمان مؤقتاً
                      </span>
                    </button>
                  ) : (
                    <form
                      onSubmit={handleOpenDispute}
                      className="p-3.5 bg-red-50 border border-red-200 rounded-xl space-y-2.5"
                    >
                      <label
                        htmlFor="order-dispute-reason"
                        className="block text-xs font-bold text-red-900"
                      >
                        تجميد الضمان وفتح نزاع إداري عادل
                      </label>
                      <input
                        id="order-dispute-reason"
                        type="text"
                        required
                        value={disputeReason}
                        onChange={(e) => setDisputeReason(e.target.value)}
                        placeholder="اشرح السبب (مثال: نقص في الطلب، تأخر غير مبرر، لم أستلم الشحنة...)"
                        className="w-full px-3 py-2 text-xs bg-white border border-red-200 rounded-lg"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={disputeBusy}
                          className="px-3.5 py-2 bg-red-700 text-white text-xs font-semibold rounded-lg hover:bg-red-800 cursor-pointer"
                        >
                          {disputeBusy
                            ? 'جاري التجميد...'
                            : 'تأكيد تجميد الضمان ورفع النزاع'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDisputeOpenForm(false)}
                          className="px-3 py-2 bg-white border border-[#D1CEC5] text-xs rounded-lg cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

            {activeOrder.customerConfirmedReceipt && (
              <div className="p-3 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 rounded-lg text-xs font-semibold text-[#0E7C5B]">
                ✓ تم تأكيد استلام الطلب وتقييم الخدمة (
                {activeOrder.customerRating || 5}/5)
              </div>
            )}
          </div>

          <FourPartyEscrowCard
            order={activeOrder}
            viewerRole={currentUser?.role}
            onOpenBoxDispute={onOpenBoxDispute}
          />

          <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#121619]">
                تفاصيل الفاتورة ورسوم التوصيل
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#4B5563]">
                  {WALLET_LABELS[activeOrder.paymentMethod] || activeOrder.paymentMethod}
                  {activeOrder.paymentReference
                    ? ` · ${activeOrder.paymentReference}`
                    : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const viewerRole =
                      currentUser?.role === 'driver'
                        ? 'driver'
                        : currentUser?.role === 'merchant' ||
                            currentUser?.role === 'craftsman'
                          ? 'merchant'
                          : currentUser?.role === 'admin' ||
                              currentUser?.role === 'staff'
                            ? 'admin'
                            : 'customer';
                    setExportSpec(buildPlatformOrderPdfSpec(activeOrder, viewerRole));
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#F7F6F2] border border-[#D1CEC5] text-[#121619] rounded-lg hover:border-[#0E7C5B] cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 text-[#0E7C5B]" />
                  <span>PDF / طباعة / واتساب</span>
                </button>
              </div>
            </div>

            <div className="divide-y divide-[#E2DFD7] text-sm">
              {activeOrder.items.map((item) => (
                <div
                  key={item.productId}
                  className="py-2.5 flex items-center justify-between gap-4"
                >
                  <span className="text-[#121619]">
                    {item.title} ×{' '}
                    <span className="font-mono-num">{item.qty}</span>
                  </span>
                  <span className="font-mono-num font-semibold text-[#121619]">
                    {formatYER(item.unitPrice * item.qty)}
                  </span>
                </div>
              ))}
              {activeOrder.financials.discountAmount ? (
                <div className="py-2.5 flex items-center justify-between text-[#0E7C5B]">
                  <span>خصم الكوبون</span>
                  <span className="font-mono-num font-semibold">
                    -{formatYER(activeOrder.financials.discountAmount)}
                  </span>
                </div>
              ) : null}
              <div className="py-2.5 flex items-center justify-between text-[#4B5563]">
                <span>رسوم التوصيل المضافة للطلب</span>
                <span className="font-mono-num font-semibold text-[#121619]">
                  {formatYER(activeOrder.financials.deliveryFee)}
                </span>
              </div>
              <div className="pt-3 flex items-center justify-between text-base font-bold text-[#121619]">
                <span>الإجمالي النهائي للطلب</span>
                <span className="font-mono-num text-[#0E7C5B]">
                  {formatYER(activeOrder.financials.totalCustomerPayable)}
                </span>
              </div>
            </div>

            <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs text-[#4B5563]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#0E7C5B]" />
                حالة الضمان والتسوية:{' '}
                <strong className="text-[#121619]">
                  {activeOrder.settlementStatus === 'refunded'
                    ? 'تم استرجاع المبلغ للعميل'
                    : activeOrder.settlementStatus === 'verified'
                      ? 'تم التحويل والمطابقة المالية'
                      : activeOrder.settlementStatus === 'transferred'
                        ? 'تم تحرير المبلغ من الضمان'
                        : activeOrder.paymentMethod === 'cod' &&
                            !activeOrder.paidFromWallet
                          ? 'تحصيل نقدي عند التسليم'
                          : 'محفوظ في ضمان المنصة'}
                </strong>
              </span>
              {activeOrder.driverName && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-[#0E7C5B]" />
                    الكابتن: {activeOrder.driverName} (
                    <span className="font-mono-num">
                      {activeOrder.driverPhone}
                    </span>
                    )
                  </span>
                  {activeOrder.driverPhone && (
                    <>
                      <a
                        href={`tel:${activeOrder.driverPhone}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#D1CEC5] rounded-md text-[#121619] font-semibold hover:border-[#0E7C5B]"
                      >
                        <Phone className="w-3 h-3 text-[#0E7C5B]" />
                        اتصال
                      </a>
                      <a
                        href={`https://wa.me/967${activeOrder.driverPhone.replace(
                          /^967/,
                          ''
                        )}?text=${encodeURIComponent(
                          `مرحباً كابتن ${activeOrder.driverName}، بخصوص طلب ${activeOrder.trackingCode}`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0E7C5B]/10 text-[#0E7C5B] rounded-md font-semibold hover:bg-[#0E7C5B]/20"
                      >
                        <MessageCircle className="w-3 h-3" />
                        واتساب السائق
                      </a>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 min-w-0">
          <div className="bg-white border border-[#E2DFD7] rounded-xl flex flex-col h-[560px] min-w-0 overflow-hidden">
            <div className="p-4 border-b border-[#E2DFD7] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#121619]">
                  الدردشة المباشرة للطلب {activeOrder.trackingCode}
                </h3>
                <p className="text-xs text-[#4B5563]">
                  تواصل فوري بين العميل والتاجر والكابتن والدعم الفني
                </p>
              </div>
              <a
                href={`https://wa.me/${supportNumber}?text=${encodeURIComponent(
                  `استفسار حول الطلب رقم ${activeOrder.trackingCode}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 text-xs font-semibold bg-[#0E7C5B]/10 text-[#0E7C5B] rounded-lg hover:bg-[#0E7C5B]/20 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                واتساب الدعم
              </a>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F7F6F2]">
              {orderMessages.length === 0 ? (
                <div className="text-center py-12 text-xs text-[#6B7280]">
                  لا توجد رسائل بعد على هذا الطلب. ابدأ المحادثة الآن.
                </div>
              ) : (
                orderMessages.map((msg) => {
                  const isMine =
                    currentUser && msg.senderId === currentUser.id;
                  return (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-xl border text-sm ${
                        isMine
                          ? 'bg-[#0E7C5B] text-white border-[#0E7C5B] mr-8'
                          : 'bg-white text-[#121619] border-[#E2DFD7] ml-8'
                      }`}
                    >
                      <div
                        className={`text-[11px] font-semibold mb-1 ${
                          isMine ? 'text-white/85' : 'text-[#4B5563]'
                        }`}
                      >
                        {msg.senderName} ·{' '}
                        {msg.senderRole === 'driver'
                          ? 'سائق'
                          : msg.senderRole === 'merchant' ||
                              msg.senderRole === 'craftsman'
                            ? 'تاجر / مهني'
                            : msg.senderRole === 'staff' ||
                                msg.senderRole === 'admin'
                              ? 'الإدارة'
                              : 'عميل'}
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
              className="p-3 border-t border-[#E2DFD7] flex items-center gap-2 bg-white rounded-b-xl min-w-0"
            >
              <label htmlFor="order-chat-input" className="sr-only">
                اكتب رسالتك هنا
              </label>
              <input
                id="order-chat-input"
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="اكتب رسالة للسائق أو التاجر..."
                className="flex-1 min-w-0 px-3.5 py-2 text-sm bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg focus:outline-2 focus:outline-[#0E7C5B]"
              />
              <button
                type="submit"
                disabled={sending || !chatInput.trim()}
                aria-label="إرسال الرسالة"
                className="px-4 py-2 bg-[#0E7C5B] text-white text-sm font-semibold rounded-lg hover:bg-[#0B6449] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                <span>إرسال</span>
              </button>
            </form>
          </div>
        </div>
      </div>

      <DocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />
      </div>
    </div>
  );
};
