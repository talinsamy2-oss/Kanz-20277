import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Clock,
  CheckCircle2,
  AlertTriangle,
  MessageCircle,
  FileText,
  Search,
  ChefHat,
  PackageCheck,
  Bike,
  ShieldAlert,
  Volume2,
  VolumeX,
  Columns,
  List,
  Flame,
  Store,
  ShoppingCart,
  Gift,
  Cpu,
  Shirt,
  Wrench,
  Boxes,
  Image as ImageIcon,
  Layers,
  ChevronDown,
  ChevronUp,
  ZoomIn,
} from 'lucide-react';
import type {
  PlatformOrder,
  OrderStatus,
  ProductItem,
  StoreBusinessType,
  StoreVendor,
  PlatformUser,
} from '../../types/platform';
import {
  ESCROW_STAGE_LABELS,
  formatYER,
  isStorePickupOrder,
} from '../../utils/commissionEngine';
import { resolveOrderEscrowStage } from '../../utils/accountingEngine';
import { buildPlatformOrderPdfSpec, type PdfDocumentSpec } from '../../utils/pdfExport';
import { QrPinBadge } from '../QrPinBadge';
import {
  STORE_ORDER_PLANS,
  resolveOrderStationStage,
  resolveStoreOrderPlan,
  getStationStageMeta,
  getOrderStationStageLabels,
  calculateOrderAgeMinutes,
  formatOrderAgeAr,
  buildWhatsAppCustomerMessage,
  resolveOrderItemImage,
  resolveOrderItemUnitLabel,
  type DepartmentIconKey,
  type StationStageKey,
} from '../../utils/restaurantOrderStationEngine';

export {
  resolveOrderStationStage,
  resolveStoreOrderPlan,
  getStationStageMeta,
  calculateOrderAgeMinutes,
  formatOrderAgeAr,
  buildWhatsAppCustomerMessage,
  resolveOrderItemImage,
  resolveOrderItemUnitLabel,
  type StationStageKey,
};

interface RestaurantOrderStationModalProps {
  open: boolean;
  onClose: () => void;
  store: StoreVendor;
  products?: ProductItem[];
  orders: PlatformOrder[];
  currentUser: PlatformUser | null;
  onUpdateOrderStatus: (
    orderId: string,
    status: OrderStatus,
    extra?: { deliveryPin?: string; pickupPin?: string }
  ) => Promise<void>;
  onOpenPdfSpec?: (spec: PdfDocumentSpec) => void;
  initialStage?: StationStageKey;
}

export function getDepartmentIcon(
  iconKey: DepartmentIconKey,
  className = 'w-5 h-5'
): React.ReactNode {
  switch (iconKey) {
    case 'chef':
      return <ChefHat className={className} />;
    case 'cart':
      return <ShoppingCart className={className} />;
    case 'gift':
      return <Gift className={className} />;
    case 'cpu':
      return <Cpu className={className} />;
    case 'shirt':
      return <Shirt className={className} />;
    case 'wrench':
      return <Wrench className={className} />;
    case 'boxes':
      return <Boxes className={className} />;
    default:
      return <Store className={className} />;
  }
}

export function getStationStageIcon(
  stage: StationStageKey,
  deptIconKey: DepartmentIconKey = 'cart'
): React.ReactNode {
  switch (stage) {
    case 'pending_approval':
      return <Clock className="w-4 h-4 text-amber-600 shrink-0" />;
    case 'in_preparation':
      return (
        <span className="text-orange-600 shrink-0 flex items-center">
          {getDepartmentIcon(deptIconKey, 'w-4 h-4')}
        </span>
      );
    case 'ready_for_pickup':
      return <PackageCheck className="w-4 h-4 text-blue-600 shrink-0" />;
    case 'with_driver':
      return <Bike className="w-4 h-4 text-indigo-600 shrink-0" />;
    case 'delivered':
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />;
    case 'disputed_or_cancelled':
      return <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />;
    default:
      return <Store className="w-4 h-4 text-gray-600 shrink-0" />;
  }
}

const OrderItemThumbnail: React.FC<{
  src?: string;
  title: string;
  qty: number;
  deptIconKey: DepartmentIconKey;
  sizeClass?: string;
  onPreview?: (preview: { src: string; title: string; qty: number; priceText: string }) => void;
  priceText?: string;
}> = ({
  src,
  title,
  qty,
  deptIconKey,
  sizeClass = 'w-12 h-12',
  onPreview,
  priceText = '',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const hasValidImage = Boolean(src && !failed);

  if (!hasValidImage) {
    return (
      <div
        className={`${sizeClass} relative rounded-xl bg-[#F3F1EC] border border-[#DFDBD2] flex items-center justify-center text-[#6B7280] shrink-0`}
        title={title}
      >
        {getDepartmentIcon(deptIconKey, 'w-5 h-5 opacity-70')}
        <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-md bg-[#121619] text-white font-mono-num text-[10px] font-extrabold flex items-center justify-center shadow-xs">
          {qty}×
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() =>
        onPreview?.({
          src: src as string,
          title,
          qty,
          priceText,
        })
      }
      title={`معاينة صورة: ${title}`}
      className={`${sizeClass} relative rounded-xl overflow-hidden border border-[#DFDBD2] bg-white shrink-0 group cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B]`}
    >
      <img
        src={src}
        alt={title}
        onError={() => setFailed(true)}
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
      />
      <span className="absolute top-0.5 right-0.5 min-w-[19px] h-4.5 px-1 rounded bg-[#121619]/90 text-white font-mono-num text-[10px] font-extrabold flex items-center justify-center">
        {qty}×
      </span>
      <span className="absolute inset-0 bg-black/0 group-hover:bg-black/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
        <ZoomIn className="w-3.5 h-3.5 text-white drop-shadow" />
      </span>
    </button>
  );
};

export const RestaurantOrderStationModal: React.FC<
  RestaurantOrderStationModalProps
> = ({
  open,
  onClose,
  store,
  products = [],
  orders,
  onUpdateOrderStatus,
  onOpenPdfSpec,
  initialStage = 'all',
}) => {
  const activeStorePlan = useMemo(() => resolveStoreOrderPlan(store), [store]);

  const [previewDeptType, setPreviewDeptType] =
    useState<StoreBusinessType>(activeStorePlan.storeType);
  const [showAllDepartmentPlans, setShowAllDepartmentPlans] = useState(false);
  const [selectedStage, setSelectedStage] =
    useState<StationStageKey>(initialStage);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [actionInProgressId, setActionInProgressId] = useState<string | null>(
    null
  );
  const [actionError, setActionError] = useState<string>('');
  const [confirmCancelOrder, setConfirmCancelOrder] =
    useState<PlatformOrder | null>(null);
  const [customerPinInputs, setCustomerPinInputs] = useState<
    Record<string, string>
  >({});
  const [previewImageItem, setPreviewImageItem] = useState<{
    src: string;
    title: string;
    qty: number;
    priceText: string;
  } | null>(null);

  useEffect(() => {
    setSelectedStage(initialStage);
    if (!open) {
      setConfirmCancelOrder(null);
    }
  }, [initialStage, open]);

  useEffect(() => {
    setPreviewDeptType(activeStorePlan.storeType);
  }, [activeStorePlan.storeType, open]);

  useEffect(() => {
    if (!confirmCancelOrder) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && actionInProgressId !== confirmCancelOrder.id) {
        setConfirmCancelOrder(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmCancelOrder, actionInProgressId]);

  const displayedPlan = useMemo(
    () => STORE_ORDER_PLANS[previewDeptType] || activeStorePlan,
    [previewDeptType, activeStorePlan]
  );

  // Audio Chime Synthesizer using Web Audio API
  const playStationChime = () => {
    if (!soundEnabled || typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
    } catch {
      // Audio autoplay policy fallback
    }
  };

  const storeOrders = useMemo(() => {
    return orders.filter((o) => o.storeId === store.id);
  }, [orders, store.id]);

  const stageCounts = useMemo(() => {
    const counts: Record<StationStageKey, number> = {
      all: storeOrders.length,
      pending_approval: 0,
      in_preparation: 0,
      ready_for_pickup: 0,
      with_driver: 0,
      delivered: 0,
      disputed_or_cancelled: 0,
    };
    storeOrders.forEach((o) => {
      const stage = resolveOrderStationStage(o);
      counts[stage] = (counts[stage] || 0) + 1;
    });
    return counts;
  }, [storeOrders]);

  const filteredOrders = useMemo(() => {
    let result = storeOrders;
    if (selectedStage !== 'all') {
      result = result.filter(
        (o) => resolveOrderStationStage(o) === selectedStage
      );
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (o) =>
          o.trackingCode.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          (o.customerPhone || '').includes(q) ||
          o.dropoffDistrict.toLowerCase().includes(q) ||
          o.items.some((it) => it.title.toLowerCase().includes(q))
      );
    }
    return [...result].sort((a, b) => {
      const tA = new Date(a.scheduledDate || a.createdAt || 0).getTime();
      const tB = new Date(b.scheduledDate || b.createdAt || 0).getTime();
      return tB - tA;
    });
  }, [storeOrders, selectedStage, searchQuery]);

  const handleAdvanceStatus = async (
    order: PlatformOrder,
    nextStatus: OrderStatus,
    extra?: { deliveryPin?: string; pickupPin?: string }
  ) => {
    setActionError('');
    setActionInProgressId(order.id);
    try {
      await onUpdateOrderStatus(order.id, nextStatus, extra);
      playStationChime();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'تعذر تحديث حالة الطلب. يرجى المحاولة مرة أخرى.'
      );
    } finally {
      setActionInProgressId(null);
    }
  };

  if (!open) return null;

  const STAGES: StationStageKey[] = [
    'pending_approval',
    'in_preparation',
    'ready_for_pickup',
    'with_driver',
    'delivered',
    'disputed_or_cancelled',
  ];

  const ALL_DEPT_PLANS = Object.values(STORE_ORDER_PLANS);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={displayedPlan.stationTitleAr}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-1.5 sm:p-4"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#FAF9F6] border border-[#E2DFD7] rounded-2xl w-full max-w-7xl h-[92dvh] max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden">
        {/* Compact Pinned Header Bar */}
        <div className="shrink-0 px-3.5 py-2.5 sm:px-5 sm:py-3 bg-white border-b border-[#E2DFD7] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-[210px] flex-1">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#0E7C5B]/10 text-[#0E7C5B] flex items-center justify-center font-bold shrink-0">
              {getDepartmentIcon(displayedPlan.iconKey, 'w-5 h-5')}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h1 className="text-sm sm:text-lg font-extrabold text-[#121619] truncate">
                  {displayedPlan.stationTitleAr}
                </h1>
                <span className="text-xs font-bold text-[#0E7C5B] font-mono-num shrink-0">
                  · {storeOrders.length} طلب
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[#4B5563] truncate">
                {store.name} · قسم: {displayedPlan.departmentNameAr}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Department Plans Toggle */}
            <button
              type="button"
              onClick={() => setShowAllDepartmentPlans((prev) => !prev)}
              aria-expanded={showAllDepartmentPlans}
              className={`px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                showAllDepartmentPlans
                  ? 'bg-[#0E7C5B] border-[#0E7C5B] text-white'
                  : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#121619] hover:border-[#0E7C5B]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>خطط الأقسام ({ALL_DEPT_PLANS.length})</span>
              {showAllDepartmentPlans ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={() => {
                setSoundEnabled((prev) => !prev);
                playStationChime();
              }}
              title={
                soundEnabled
                  ? 'كتم التنبيهات الصوتية'
                  : 'تفعيل التنبيهات الصوتية'
              }
              className={`p-1.5 sm:p-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                soundEnabled
                  ? 'bg-emerald-50 border-emerald-300 text-[#065F46]'
                  : 'bg-white border-[#D1CEC5] text-[#4B5563]'
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-4 h-4 text-[#0E7C5B]" />
                  <span className="hidden md:inline">التنبيه الصوتي</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4 text-gray-400" />
                  <span className="hidden md:inline">مكتوم</span>
                </>
              )}
            </button>

            {/* View Mode Toggle */}
            <div className="flex items-center p-0.5 sm:p-1 bg-[#F3F1EC] border border-[#D1CEC5] rounded-xl text-[11px] sm:text-xs font-bold">
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors ${
                  viewMode === 'kanban'
                    ? 'bg-white text-[#121619] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#121619]'
                }`}
              >
                <Columns className="w-3.5 h-3.5" />
                <span>البطاقات</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors ${
                  viewMode === 'list'
                    ? 'bg-white text-[#121619] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#121619]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>قائمة تفصيلية</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المحطة"
              className="p-1.5 sm:p-2 rounded-xl border border-[#D1CEC5] text-[#4B5563] hover:text-[#121619] hover:bg-[#F3F1EC] cursor-pointer"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        {/* Unified Scrollable Workspace (Ensures zero stacking and guaranteed reachability of bottom orders) */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-5 space-y-4">
          {/* Compact Department Workflow Plan Card */}
          <div className="bg-[#F4F7F5] border border-[#DCE5DF] rounded-xl px-3.5 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-extrabold text-[#065F46]">
                  خطة تشغيل {displayedPlan.departmentNameAr}:
                </span>
                <span className="text-[#374151]">
                  {displayedPlan.planSummaryAr}
                </span>
              </div>
              {previewDeptType !== activeStorePlan.storeType && (
                <button
                  type="button"
                  onClick={() => setPreviewDeptType(activeStorePlan.storeType)}
                  className="text-[11px] font-bold text-[#0E7C5B] underline cursor-pointer shrink-0"
                >
                  العودة لقسم متجرك ({activeStorePlan.departmentNameAr})
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5">
              {displayedPlan.workflowStepsAr.map((step) => (
                <div
                  key={step}
                  className="bg-white/95 border border-[#DCE5DF] rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-[#0E7C5B] flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0E7C5B] shrink-0" />
                  <span className="leading-snug">{step}</span>
                </div>
              ))}
            </div>

            {/* Expandable Department Plans Switcher */}
            {showAllDepartmentPlans && (
              <div className="pt-2.5 mt-2 border-t border-[#DCE5DF] space-y-2">
                <div className="text-xs font-bold text-[#121619]">
                  اختر قسماً لمعاينة خطته وآلية الطلبات المستقلة الخاصة به:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2">
                  {ALL_DEPT_PLANS.map((deptPlan) => {
                    const selected = previewDeptType === deptPlan.storeType;
                    const isOwnStore =
                      activeStorePlan.storeType === deptPlan.storeType;
                    return (
                      <button
                        key={deptPlan.storeType}
                        type="button"
                        onClick={() => setPreviewDeptType(deptPlan.storeType)}
                        className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer flex flex-col gap-1 ${
                          selected
                            ? 'bg-[#0E7C5B] border-[#0E7C5B] text-white shadow-xs'
                            : 'bg-white border-[#D1CEC5] text-[#121619] hover:border-[#0E7C5B]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          {getDepartmentIcon(deptPlan.iconKey, 'w-4 h-4')}
                          {isOwnStore && (
                            <span
                              className={`text-[10px] font-bold ${
                                selected ? 'text-emerald-100' : 'text-[#0E7C5B]'
                              }`}
                            >
                              قسمك الحالي
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-extrabold leading-snug">
                          {deptPlan.departmentNameAr}
                        </div>
                        <div
                          className={`text-[10px] leading-tight line-clamp-2 ${
                            selected ? 'text-white/90' : 'text-[#4B5563]'
                          }`}
                        >
                          {deptPlan.actionLabels.approveAndStartShortAr} ·{' '}
                          {deptPlan.actionLabels.markReadyShortAr}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Global Error Banner */}
          {actionError && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-red-800">
              <span className="font-semibold">{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError('')}
                className="font-bold underline cursor-pointer shrink-0"
              >
                إغلاق
              </button>
            </div>
          )}

          {/* Stages Filter & Search Card */}
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-2.5 sm:p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap sm:overflow-visible">
              <button
                type="button"
                onClick={() => setSelectedStage('all')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                  selectedStage === 'all'
                    ? 'bg-[#121619] text-white border-[#121619]'
                    : 'bg-[#F7F6F2] border-[#D1CEC5] text-[#4B5563] hover:border-[#0E7C5B]'
                }`}
              >
                <span>الكل</span>
                <span className="font-mono-num text-[11px] opacity-80">
                  ({stageCounts.all})
                </span>
              </button>

              {STAGES.map((st) => {
                const meta = getStationStageMeta(st, displayedPlan.storeType);
                const count = stageCounts[st];
                const active = selectedStage === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSelectedStage(st)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                      active
                        ? `${meta.bgLight} ${meta.borderLight} ${meta.textColor} ring-1 ring-current`
                        : 'bg-white border-[#D1CEC5] text-[#4B5563] hover:border-[#0E7C5B]'
                    }`}
                  >
                    {getStationStageIcon(st, displayedPlan.iconKey)}
                    <span>{meta.labelAr}</span>
                    {count > 0 && (
                      <span
                        className={`font-mono-num text-[11px] font-extrabold ${
                          st === 'pending_approval'
                            ? 'text-amber-700'
                            : 'opacity-80'
                        }`}
                      >
                        ({count})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Quick Search */}
            <div className="relative w-full xl:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث بالرمز أو العميل أو الصنف..."
                className="w-full pr-8 pl-3 py-1.5 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0E7C5B]"
              />
            </div>
          </div>

          {/* Orders List / Graphical Cards Region */}
          <div className="pb-2">
          {filteredOrders.length === 0 ? (
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-12 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-[#F7F6F2] border border-[#E2DFD7] text-[#0E7C5B] flex items-center justify-center mx-auto">
                {getDepartmentIcon(displayedPlan.iconKey, 'w-7 h-7')}
              </div>
              <h3 className="text-base font-bold text-[#121619]">
                {displayedPlan.emptyStateTitleAr}
              </h3>
              <p className="text-xs text-[#4B5563] max-w-md mx-auto">
                {displayedPlan.emptyStateSubtitleAr}
              </p>
            </div>
          ) : viewMode === 'kanban' ? (
            /* Enhanced Graphical Cards View with Requested Item Photos */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
              {filteredOrders.map((order) => {
                const stage = resolveOrderStationStage(order);
                const meta = getStationStageMeta(stage, displayedPlan.storeType);
                const stageLabels = getOrderStationStageLabels(
                  order,
                  stage,
                  displayedPlan.storeType
                );
                const isPickupOrder = stageLabels.isPickup;
                const age = calculateOrderAgeMinutes(order.createdAt);
                const ageInfo = formatOrderAgeAr(age);
                const isBusy = actionInProgressId === order.id;
                const escrowStage = resolveOrderEscrowStage(order);

                return (
                  <div
                    key={order.id}
                    className={`bg-white border rounded-2xl p-4 space-y-3.5 shadow-xs transition-shadow hover:shadow-md ${meta.borderLight}`}
                  >
                    {/* Card Top: Code, Age & Stage (Clean Typography, Zero Pill Clutter) */}
                    <div className="flex items-start justify-between gap-2 border-b border-[#F2EFE9] pb-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num font-extrabold text-sm text-[#121619]">
                            {order.trackingCode}
                          </span>
                          {ageInfo.urgent && stage === 'pending_approval' && (
                            <span className="inline-flex items-center gap-0.5 text-red-700 text-[11px] font-extrabold">
                              <Flame className="w-3.5 h-3.5" />
                              عاجل
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#4B5563] flex items-center gap-1.5 mt-0.5">
                          <Clock className="w-3 h-3" />
                          <span>{ageInfo.text}</span>
                          <span aria-hidden="true">·</span>
                          <span>{order.paymentMethod}</span>
                        </div>
                      </div>

                      <div
                        className={`text-xs font-extrabold flex items-center gap-1 shrink-0 ${meta.textColor}`}
                      >
                        {getStationStageIcon(stage, displayedPlan.iconKey)}
                        <span>{stageLabels.badgeLabel}</span>
                      </div>
                    </div>

                    {/* Customer Info */}
                    <div className="bg-[#FAF9F6] border border-[#EBE8E1] rounded-xl p-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#121619] truncate">
                          العميل: {order.customerName}
                        </span>
                        <a
                          href={buildWhatsAppCustomerMessage(
                            order,
                            store.name,
                            stage,
                            displayedPlan.storeType
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#075E54] text-[11px] font-bold hover:underline shrink-0"
                          title="مراسلة العميل عبر واتساب"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-[#25D366]" />
                          <span>واتساب</span>
                        </a>
                      </div>
                      <div className="text-[#4B5563] text-[11px] leading-relaxed">
                        {isPickupOrder
                          ? `استلام مباشر من مقر المتجر (بدون توصيل / بدون سائق) — ${store.governorate} · ${store.district}`
                          : `${order.dropoffGovernorate} · ${order.dropoffDistrict}${
                              order.dropoffAddress ? ` · ${order.dropoffAddress}` : ''
                            }`}
                      </div>
                    </div>

                    {/* Requested Items Visual Gallery & Breakdown (صور الأصناف المطلوبة) */}
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold text-[#121619] flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-[#0E7C5B]" />
                          <span>
                            {displayedPlan.itemsSectionTitleAr} ({order.items.length})
                          </span>
                        </span>
                        <span className="text-[10px] text-[#4B5563]">
                          انقر على الصورة للتكبير
                        </span>
                      </div>

                      <div className="bg-[#FAF9F6] border border-[#EBE8E1] rounded-xl p-2.5 divide-y divide-[#EBE8E1] space-y-2">
                        {order.items.map((it, idx) => {
                          const itemImg = resolveOrderItemImage(it, products);
                          const unitLbl = resolveOrderItemUnitLabel(it, products);
                          const linePriceText = formatYER(it.unitPrice * it.qty);

                          return (
                            <div
                              key={`${it.productId || idx}-${idx}`}
                              className={`flex items-center gap-2.5 ${
                                idx > 0 ? 'pt-2' : ''
                              }`}
                            >
                              <OrderItemThumbnail
                                src={itemImg}
                                title={it.title}
                                qty={it.qty}
                                deptIconKey={displayedPlan.iconKey}
                                priceText={linePriceText}
                                onPreview={setPreviewImageItem}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-[#121619] leading-snug line-clamp-2">
                                  {it.title}
                                </div>
                                <div className="text-[11px] text-[#4B5563] flex items-center gap-1.5 mt-0.5 font-mono-num">
                                  <span>الكمية: {it.qty}</span>
                                  {unitLbl && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{unitLbl}</span>
                                    </>
                                  )}
                                  <span aria-hidden="true">·</span>
                                  <span>{formatYER(it.unitPrice)}</span>
                                </div>
                              </div>
                              <span className="font-mono-num font-extrabold text-[#0E7C5B] shrink-0 text-xs">
                                {linePriceText}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Pickup PIN & Driver Info (Only for delivery orders) OR Direct Pickup Banner */}
                    {isPickupOrder ? (
                      stage !== 'delivered' &&
                      stage !== 'disputed_or_cancelled' && (
                        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs text-[#065F46]">
                          <div className="flex items-center gap-2 font-bold">
                            <Store className="w-4 h-4 shrink-0 text-[#0E7C5B]" />
                            <span>
                              استلام مباشر من المتجر — يحضر العميل بنفسه (بدون سائق)
                            </span>
                          </div>
                        </div>
                      )
                    ) : (
                      order.pickupPin &&
                      stage !== 'delivered' &&
                      stage !== 'disputed_or_cancelled' && (
                        <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-2">
                          <div className="space-y-0.5">
                            <span className="text-[10px] font-bold text-blue-900 block">
                              رمز الاستلام والتسليم (PIN):
                            </span>
                            <span className="font-mono-num text-sm font-extrabold text-blue-950">
                              {order.pickupPin}
                            </span>
                            {order.driverName && (
                              <div className="text-[10px] text-blue-800">
                                المندوب المُسند: {order.driverName}
                              </div>
                            )}
                          </div>
                          <QrPinBadge
                            kind="pickup"
                            trackingCode={order.trackingCode}
                            pin={order.pickupPin}
                            size={44}
                          />
                        </div>
                      )
                    )}

                    {/* Financial Summary */}
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-[#F2EFE9]">
                      <div className="text-[#4B5563]">
                        صافي مستحقك:{' '}
                        <span className="font-mono-num font-bold text-[#0E7C5B]">
                          {formatYER(order.financials.merchantNetPayout)}
                        </span>
                      </div>
                      <span className="text-[11px] text-[#6B7280] font-mono-num">
                        الإجمالي: {formatYER(order.financials.orderSubtotal)}
                      </span>
                    </div>

                    {/* Stage Transition Action Buttons (Tailored per Store Plan) */}
                    <div className="pt-1 space-y-2">
                      {stage === 'pending_approval' && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleAdvanceStatus(order, 'merchant_confirmed')
                            }
                            className="sm:col-span-2 w-full py-2.5 px-3 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            {getDepartmentIcon(
                              displayedPlan.iconKey,
                              'w-4 h-4'
                            )}
                            <span>
                              {displayedPlan.actionLabels.approveAndStartAr}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmCancelOrder(order)}
                            className="w-full py-2.5 px-2 bg-red-50 border border-red-200 text-red-700 text-xs font-bold rounded-xl hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                          >
                            {displayedPlan.actionLabels.rejectOrCancelAr}
                          </button>
                        </div>
                      )}

                      {stage === 'in_preparation' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleAdvanceStatus(order, 'awaiting_driver')
                          }
                          className="w-full py-2.5 px-4 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                        >
                          <PackageCheck className="w-4 h-4" />
                          <span>
                            {isPickupOrder
                              ? 'جاهز للاستلام من المتجر'
                              : displayedPlan.actionLabels.markReadyAr}
                          </span>
                        </button>
                      )}

                      {stage === 'ready_for_pickup' &&
                        (isPickupOrder ? (
                          <div className="space-y-2">
                            <div className="py-2 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-[#065F46] flex items-center gap-1.5">
                              <Store className="w-3.5 h-3.5 shrink-0 text-[#0E7C5B]" />
                              <span>
                                جاهز بالمتجر — بانتظار حضور العميل للاستلام
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                value={customerPinInputs[order.id] || ''}
                                onChange={(e) =>
                                  setCustomerPinInputs((prev) => ({
                                    ...prev,
                                    [order.id]: e.target.value,
                                  }))
                                }
                                placeholder="رمز العميل (اختياري)"
                                aria-label={`رمز استلام العميل للطلب ${order.trackingCode}`}
                                className="w-36 px-2.5 py-2 text-xs bg-white border border-[#D1CEC5] rounded-xl font-mono-num focus:outline-none focus:ring-1 focus:ring-[#0E7C5B]"
                              />
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  const pin = (
                                    customerPinInputs[order.id] || ''
                                  ).trim();
                                  handleAdvanceStatus(
                                    order,
                                    'delivered',
                                    pin ? { deliveryPin: pin } : undefined
                                  );
                                }}
                                className="flex-1 py-2.5 px-3 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                <span>تأكيد تسليم الطلب للعميل</span>
                              </button>
                            </div>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmCancelOrder(order)}
                              className="w-full py-2 px-2 bg-red-50 border border-red-200 text-red-700 text-[11px] font-bold rounded-xl hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                            >
                              {displayedPlan.actionLabels.rejectOrCancelAr}
                            </button>
                          </div>
                        ) : order.status === 'driver_assigned' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAdvanceStatus(order, 'picked_up')}
                            className="w-full py-2.5 px-4 bg-indigo-600 text-white text-xs font-bold rounded-xl hover:bg-indigo-700 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                          >
                            <Bike className="w-4 h-4" />
                            <span>
                              {displayedPlan.actionLabels.handoverDriverAr}
                              {order.driverName ? ` (${order.driverName})` : ''}
                            </span>
                          </button>
                        ) : (
                          <div className="grid grid-cols-3 gap-2 items-center">
                            <div className="col-span-2 py-2.5 px-3 rounded-xl bg-indigo-50 border border-indigo-200 text-[11px] font-bold text-indigo-900 flex items-center gap-1.5">
                              <Bike className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
                              <span className="truncate">
                                بانتظار قبول كابتن توصيل للاستلام
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmCancelOrder(order)}
                              className="py-2.5 px-2 bg-red-50 border border-red-200 text-red-700 text-[11px] font-bold rounded-xl hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                            >
                              {displayedPlan.actionLabels.rejectOrCancelAr}
                            </button>
                          </div>
                        ))}

                      {stage === 'with_driver' && (
                        <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 flex items-center justify-between">
                          <span className="font-semibold flex items-center gap-1.5">
                            <Bike className="w-4 h-4" />
                            <span>{meta.labelAr}</span>
                          </span>
                          <span className="text-[11px] font-bold text-indigo-700">
                            {order.driverName || 'مع المندوب'}
                          </span>
                        </div>
                      )}

                      {stage === 'delivered' && (
                        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-[#065F46] flex items-center justify-between font-bold">
                          <span className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{meta.labelAr}</span>
                          </span>
                          <span className="text-[11px] font-mono-num">
                            {ESCROW_STAGE_LABELS[escrowStage]}
                          </span>
                        </div>
                      )}

                      {stage === 'disputed_or_cancelled' && (
                        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
                          <div className="font-bold flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 text-rose-600" />
                            <span>
                              {order.status === 'cancelled'
                                ? 'طلب ملغي'
                                : meta.labelAr}
                            </span>
                          </div>
                          {order.disputeReason && (
                            <p className="text-[11px] text-rose-800">
                              السبب: {order.disputeReason}
                            </p>
                          )}
                        </div>
                      )}

                      {/* PDF Invoice Button */}
                      <button
                        type="button"
                        onClick={() =>
                          onOpenPdfSpec?.(
                            buildPlatformOrderPdfSpec(order, 'merchant')
                          )
                        }
                        className="w-full py-2 bg-white border border-[#D1CEC5] text-[#121619] hover:border-[#0E7C5B] text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#0E7C5B]" />
                        <span>فاتورة الطلب PDF</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Detailed Compact List View with Visual Thumbnails Strip */
            <div className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden divide-y divide-[#E2DFD7]">
              {filteredOrders.map((order) => {
                const stage = resolveOrderStationStage(order);
                const meta = getStationStageMeta(stage, displayedPlan.storeType);
                const stageLabels = getOrderStationStageLabels(
                  order,
                  stage,
                  displayedPlan.storeType
                );
                const isPickupOrder = stageLabels.isPickup;
                const age = calculateOrderAgeMinutes(order.createdAt);
                const ageInfo = formatOrderAgeAr(age);
                const isBusy = actionInProgressId === order.id;

                return (
                  <div
                    key={order.id}
                    className="p-4 sm:p-5 space-y-3 hover:bg-[#FAF9F6]"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono-num font-extrabold text-sm text-[#121619]">
                            {order.trackingCode}
                          </span>
                          <span aria-hidden="true" className="text-[#9CA3AF]">
                            ·
                          </span>
                          <span
                            className={`font-bold flex items-center gap-1 ${meta.textColor}`}
                          >
                            {getStationStageIcon(stage, displayedPlan.iconKey)}
                            <span>{stageLabels.labelAr}</span>
                          </span>
                          <span aria-hidden="true" className="text-[#9CA3AF]">
                            ·
                          </span>
                          <span className="text-[#4B5563] font-mono-num flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>{ageInfo.text}</span>
                          </span>
                        </div>
                        <div className="text-sm font-bold text-[#121619]">
                          {isPickupOrder
                            ? `${order.customerName} — استلام مباشر من المتجر (بدون توصيل)`
                            : `${order.customerName} — ${order.dropoffGovernorate} (${order.dropoffDistrict})`}
                        </div>

                        {/* Horizontal Visual Item Thumbnails Strip */}
                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                          {order.items.map((it, idx) => {
                            const itemImg = resolveOrderItemImage(it, products);
                            return (
                              <div
                                key={`${it.productId || idx}-${idx}`}
                                className="flex items-center gap-2 bg-white border border-[#E2DFD7] rounded-xl p-1.5 pr-1.5 pl-2.5"
                              >
                                <OrderItemThumbnail
                                  src={itemImg}
                                  title={it.title}
                                  qty={it.qty}
                                  deptIconKey={displayedPlan.iconKey}
                                  sizeClass="w-10 h-10"
                                  priceText={formatYER(it.unitPrice * it.qty)}
                                  onPreview={setPreviewImageItem}
                                />
                                <div className="text-xs">
                                  <div className="font-bold text-[#121619] max-w-[160px] truncate">
                                    {it.title}
                                  </div>
                                  <div className="text-[11px] text-[#4B5563] font-mono-num">
                                    {it.qty} × {formatYER(it.unitPrice)}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span className="font-mono-num font-extrabold text-[#0E7C5B] text-sm ml-2">
                          {formatYER(order.financials.merchantNetPayout)}
                        </span>

                        <a
                          href={buildWhatsAppCustomerMessage(
                            order,
                            store.name,
                            stage,
                            displayedPlan.storeType
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-[#065F46] text-xs font-bold flex items-center gap-1 hover:bg-emerald-100"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>واتساب</span>
                        </a>

                        <button
                          type="button"
                          onClick={() =>
                            onOpenPdfSpec?.(
                              buildPlatformOrderPdfSpec(order, 'merchant')
                            )
                          }
                          className="px-3 py-1.5 rounded-xl border border-[#0E7C5B] text-[#0E7C5B] text-xs font-bold hover:bg-[#0E7C5B]/5 cursor-pointer"
                        >
                          فاتورة PDF
                        </button>

                        {stage === 'pending_approval' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleAdvanceStatus(order, 'merchant_confirmed')
                            }
                            className="px-4 py-1.5 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer"
                          >
                            {displayedPlan.actionLabels.approveAndStartShortAr}
                          </button>
                        )}

                        {stage === 'in_preparation' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleAdvanceStatus(order, 'awaiting_driver')
                            }
                            className="px-4 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                          >
                            {isPickupOrder
                              ? 'جاهز للاستلام'
                              : displayedPlan.actionLabels.markReadyShortAr}
                          </button>
                        )}

                        {stage === 'ready_for_pickup' &&
                          (isPickupOrder ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleAdvanceStatus(order, 'delivered')
                              }
                              className="px-4 py-1.5 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer"
                            >
                              تأكيد تسليم العميل
                            </button>
                          ) : order.status === 'driver_assigned' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleAdvanceStatus(order, 'picked_up')
                              }
                              className="px-4 py-1.5 bg-indigo-600 text-white text-xs font-bold rounded-xl hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                            >
                              {displayedPlan.actionLabels.handoverDriverShortAr}
                            </button>
                          ) : (
                            <span className="px-3 py-1.5 bg-indigo-50 border border-indigo-200 text-indigo-900 text-[11px] font-bold rounded-xl">
                              بانتظار كابتن
                            </span>
                          ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </div>

        {/* Slim Pinned Footer Summary Strip */}
        <div className="shrink-0 px-3.5 py-2.5 sm:px-5 sm:py-3 bg-white border-t border-[#E2DFD7] flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#4B5563]">
            <span>
              {displayedPlan.stageMeta.pending_approval.labelAr}:{' '}
              <strong className="text-amber-700 font-mono-num font-bold">
                {stageCounts.pending_approval}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {displayedPlan.stageMeta.in_preparation.labelAr}:{' '}
              <strong className="text-orange-700 font-mono-num font-bold">
                {stageCounts.in_preparation}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {displayedPlan.stageMeta.ready_for_pickup.labelAr}:{' '}
              <strong className="text-blue-700 font-mono-num font-bold">
                {stageCounts.ready_for_pickup}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {displayedPlan.stageMeta.with_driver.labelAr}:{' '}
              <strong className="text-indigo-700 font-mono-num font-bold">
                {stageCounts.with_driver}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              مكتملة:{' '}
              <strong className="text-emerald-700 font-mono-num font-bold">
                {stageCounts.delivered}
              </strong>
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-[#121619] text-white font-bold rounded-xl hover:bg-[#272D33] cursor-pointer"
          >
            إغلاق المحطة
          </button>
        </div>
      </div>

      {/* Product Image Zoom Lightbox */}
      {previewImageItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`معاينة ${previewImageItem.title}`}
          onClick={() => setPreviewImageItem(null)}
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl border border-[#E2DFD7]"
          >
            <div className="p-3.5 border-b border-[#E2DFD7] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-[#121619] truncate">
                  {previewImageItem.title}
                </h3>
                <div className="text-xs text-[#4B5563] font-mono-num">
                  الكمية المطلوبة: {previewImageItem.qty} ·{' '}
                  {previewImageItem.priceText}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImageItem(null)}
                aria-label="إغلاق المعاينة"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-[#F7F6F2] text-[#4B5563] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#FAF9F6] p-4 flex items-center justify-center">
              <img
                src={previewImageItem.src}
                alt={previewImageItem.title}
                className="max-h-[60vh] w-full object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}

      {/* Order Cancellation Confirmation AlertDialog */}
      {confirmCancelOrder && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="station-cancel-confirm-title"
          aria-describedby="station-cancel-confirm-desc"
          dir="rtl"
          onClick={() => {
            if (actionInProgressId !== confirmCancelOrder.id) {
              setConfirmCancelOrder(null);
            }
          }}
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto shadow-2xl border border-[#E2DFD7]"
          >
            <div className="p-4 sm:p-5 border-b border-[#F2EFE9] flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="station-cancel-confirm-title"
                    className="text-base font-extrabold text-[#121619]"
                  >
                    تأكيد إلغاء الطلب
                  </h3>
                  <p className="text-xs text-[#4B5563] mt-0.5 font-mono-num">
                    رقم الطلب: {confirmCancelOrder.trackingCode} ·{' '}
                    {confirmCancelOrder.customerName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={actionInProgressId === confirmCancelOrder.id}
                onClick={() => setConfirmCancelOrder(null)}
                aria-label="إغلاق رسالة التأكيد"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-[#F7F6F2] text-[#4B5563] shrink-0 cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3">
              <p
                id="station-cancel-confirm-desc"
                className="text-xs sm:text-sm text-[#374151] leading-relaxed"
              >
                هل أنت متأكد من رغبتك في إلغاء هذا الطلب؟ في حال التأكيد لن
                يمكن التراجع عن الإلغاء، وسيتم إرجاع المبلغ المدفوع (إن وجد)
                إلى محفظة العميل تلقائياً.
              </p>

              <div className="bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl p-3 flex items-center justify-between text-xs">
                <span className="text-[#4B5563]">
                  عدد الأصناف: {confirmCancelOrder.items.length}
                </span>
                <span className="font-mono-num font-extrabold text-[#121619]">
                  الإجمالي:{' '}
                  {formatYER(confirmCancelOrder.financials.orderSubtotal)}
                </span>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={actionInProgressId === confirmCancelOrder.id}
                  onClick={() => setConfirmCancelOrder(null)}
                  className="px-4 py-2.5 rounded-xl border border-[#D1CEC5] bg-white text-[#121619] text-xs font-bold hover:bg-[#F7F6F2] cursor-pointer disabled:opacity-50"
                >
                  تراجع وإبقاء الطلب
                </button>
                <button
                  type="button"
                  disabled={actionInProgressId === confirmCancelOrder.id}
                  onClick={async () => {
                    const targetOrder = confirmCancelOrder;
                    await handleAdvanceStatus(targetOrder, 'cancelled');
                    setConfirmCancelOrder(null);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-red-600 text-white text-xs font-extrabold hover:bg-red-700 cursor-pointer disabled:opacity-50"
                >
                  {actionInProgressId === confirmCancelOrder.id
                    ? 'جاري إلغاء الطلب...'
                    : 'نعم، تأكيد إلغاء الطلب'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
