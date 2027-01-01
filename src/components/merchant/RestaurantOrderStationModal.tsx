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
  LayoutGrid,
  List,
  Flame,
  Store,
  ShoppingCart,
  Gift,
  Cpu,
  Shirt,
  Wrench,
  Boxes,
  Layers,
  ChevronDown,
  ChevronUp,
  ZoomIn,
  Trash2,
  RotateCcw,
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
} from '../../utils/commissionEngine';
import { resolveOrderEscrowStage } from '../../utils/accountingEngine';
import { buildPlatformOrderPdfSpec, type PdfDocumentSpec } from '../../utils/pdfExport';
import { QrPinBadge } from '../QrPinBadge';
import { Portal3DVisual, type Portal3DAssetKey } from '../common/Portal3DVisual';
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

function getStageDotClass(stage: StationStageKey): string {
  switch (stage) {
    case 'pending_approval':
      return 'bg-amber-500';
    case 'in_preparation':
      return 'bg-orange-500';
    case 'ready_for_pickup':
      return 'bg-sky-500';
    case 'with_driver':
      return 'bg-indigo-500';
    case 'delivered':
      return 'bg-emerald-500';
    case 'disputed_or_cancelled':
      return 'bg-rose-500';
    default:
      return 'bg-[#0E7C5B]';
  }
}

function resolveDeskHeroAsset(iconKey: DepartmentIconKey): Portal3DAssetKey {
  switch (iconKey) {
    case 'gift':
    case 'shirt':
      return 'giftHero';
    case 'chef':
      return 'expressMoto';
    case 'boxes':
      return 'transportCargo';
    default:
      return 'deliveryBox';
  }
}

function resolveStage3DAsset(
  stage: StationStageKey,
  iconKey: DepartmentIconKey
): Portal3DAssetKey {
  const isGiftLike = iconKey === 'gift' || iconKey === 'shirt';
  switch (stage) {
    case 'pending_approval':
      return 'giftPending';
    case 'in_preparation':
      return isGiftLike ? 'giftPacking' : 'deliveryBox';
    case 'ready_for_pickup':
      return 'giftReady';
    case 'with_driver':
      return 'expressMoto';
    default:
      return resolveDeskHeroAsset(iconKey);
  }
}

function getShortStageTabLabel(
  stage: StationStageKey,
  iconKey: DepartmentIconKey
): string {
  switch (stage) {
    case 'all':
      return 'الكل';
    case 'pending_approval':
      return 'جديد';
    case 'in_preparation':
      return iconKey === 'gift' ? 'قيد التغليف' : iconKey === 'chef' ? 'قيد الطهي' : 'قيد التجهيز';
    case 'ready_for_pickup':
      return 'جاهز';
    case 'with_driver':
      return 'في الطريق';
    case 'delivered':
      return 'مكتمل';
    case 'disputed_or_cancelled':
      return 'مراجعة / ملغي';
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
        className={`${sizeClass} relative rounded-2xl bg-[#F4F1EA] flex items-center justify-center text-[#0E7C5B]/75 shrink-0`}
        title={title}
      >
        {getDepartmentIcon(deptIconKey, 'w-5 h-5')}
        <span className="absolute -top-1 -right-1 min-w-[19px] h-[19px] px-1 rounded-full bg-[#121619] text-white font-mono-num text-[10px] font-bold flex items-center justify-center shadow-xs">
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
      className={`${sizeClass} relative rounded-2xl overflow-hidden bg-[#F4F1EA] shrink-0 group cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B]`}
    >
      <img
        src={src}
        alt={title}
        onError={() => setFailed(true)}
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
      />
      <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#121619]/85 text-white font-mono-num text-[10px] font-bold flex items-center justify-center">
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
      setShowAllDepartmentPlans(false);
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

  const TAB_STAGES: StationStageKey[] = [
    'all',
    'pending_approval',
    'in_preparation',
    'ready_for_pickup',
    'with_driver',
    'delivered',
    'disputed_or_cancelled',
  ];

  const QUICK_3D_STAGES: Array<{
    stage: StationStageKey;
    label: string;
    subtitle: string;
    asset: Portal3DAssetKey;
    floatVariant: 'primary' | 'alt';
    accentText: string;
    activeRing: string;
  }> = [
    {
      stage: 'pending_approval',
      label: 'طلبات جديدة',
      subtitle: 'بانتظار الاعتماد',
      asset: resolveStage3DAsset('pending_approval', displayedPlan.iconKey),
      floatVariant: 'primary',
      accentText: 'text-amber-700',
      activeRing: 'border-amber-400 bg-amber-50/70 ring-1 ring-amber-300/60',
    },
    {
      stage: 'in_preparation',
      label:
        displayedPlan.iconKey === 'gift'
          ? 'قيد التغليف'
          : displayedPlan.iconKey === 'chef'
            ? 'قيد الطهي'
            : 'قيد التجهيز',
      subtitle:
        displayedPlan.iconKey === 'gift' ? 'فحص وتغليف فاخر' : 'يُجهّز الآن',
      asset: resolveStage3DAsset('in_preparation', displayedPlan.iconKey),
      floatVariant: 'alt',
      accentText: 'text-[#0E7C5B]',
      activeRing: 'border-[#0E7C5B] bg-emerald-50/70 ring-1 ring-[#0E7C5B]/40',
    },
    {
      stage: 'ready_for_pickup',
      label: 'جاهز للتسليم',
      subtitle: displayedPlan.iconKey === 'gift' ? 'مختوم وآمن' : 'بانتظار التسليم',
      asset: resolveStage3DAsset('ready_for_pickup', displayedPlan.iconKey),
      floatVariant: 'primary',
      accentText: 'text-sky-700',
      activeRing: 'border-sky-400 bg-sky-50/70 ring-1 ring-sky-300/60',
    },
  ];

  const ALL_DEPT_PLANS = Object.values(STORE_ORDER_PLANS);
  const heroAsset = resolveDeskHeroAsset(displayedPlan.iconKey);
  const emptyAsset = resolveStage3DAsset(selectedStage, displayedPlan.iconKey);
  const isFiltered = selectedStage !== 'all' || searchQuery.trim().length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={displayedPlan.stationTitleAr}
      className="fixed inset-0 z-50 bg-[#121619]/60 backdrop-blur-sm flex items-center justify-center p-1.5 sm:p-4"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#FBF9F5] border border-[#E7E2D8] rounded-3xl w-full max-w-6xl h-[92dvh] max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden">
        {/* Clean Slim Header with Compact Animated 3D Visual */}
        <div className="shrink-0 px-3.5 py-2.5 sm:px-6 sm:py-3.5 bg-white/95 backdrop-blur-xs border-b border-[#ECE7DE] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-11 h-11 sm:w-12 sm:h-12 shrink-0">
              <Portal3DVisual
                asset={heroAsset}
                alt={displayedPlan.stationTitleAr}
                aspectClassName="aspect-square"
                roundedClassName="rounded-2xl"
                floatVariant="primary"
                eager
                showFloorGlow={false}
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-extrabold text-[#121619] truncate leading-tight">
                {displayedPlan.stationTitleAr}
              </h1>
              <p className="text-[11px] sm:text-xs text-[#6B7280] truncate mt-0.5">
                {store.name}
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="font-mono-num font-bold text-[#0E7C5B]">
                  {storeOrders.length} طلب
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Collapsible Plan / Switcher Toggle */}
            <button
              type="button"
              onClick={() => setShowAllDepartmentPlans((prev) => !prev)}
              aria-expanded={showAllDepartmentPlans}
              className={`px-2.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                showAllDepartmentPlans
                  ? 'bg-[#0E7C5B] text-white'
                  : 'bg-[#F3F0E8] text-[#121619] hover:bg-[#EAE5D9]'
              }`}
              title="عرض خطة القسم أو التبديل بين الأقسام"
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">خطة القسم</span>
              {showAllDepartmentPlans ? (
                <ChevronUp className="w-3.5 h-3.5 hidden sm:block" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 hidden sm:block" />
              )}
            </button>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={() => {
                setSoundEnabled((prev) => !prev);
                playStationChime();
              }}
              aria-label={soundEnabled ? 'كتم التنبيهات الصوتية' : 'تفعيل التنبيهات الصوتية'}
              title={soundEnabled ? 'كتم التنبيهات الصوتية' : 'تفعيل التنبيهات الصوتية'}
              className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                soundEnabled
                  ? 'bg-emerald-50 text-[#0E7C5B] hover:bg-emerald-100'
                  : 'bg-[#F3F0E8] text-[#6B7280] hover:bg-[#EAE5D9]'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>

            {/* View Toggle */}
            <div className="flex items-center p-0.5 bg-[#F3F0E8] rounded-full">
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                aria-label="عرض البطاقات"
                title="عرض البطاقات"
                className={`px-2.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer transition-all ${
                  viewMode === 'kanban'
                    ? 'bg-white text-[#121619] shadow-xs'
                    : 'text-[#6B7280] hover:text-[#121619]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">بطاقات</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="عرض القائمة"
                title="عرض القائمة"
                className={`px-2.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer transition-all ${
                  viewMode === 'list'
                    ? 'bg-white text-[#121619] shadow-xs'
                    : 'text-[#6B7280] hover:text-[#121619]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">قائمة</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المكتب"
              className="w-9 h-9 rounded-full bg-[#F3F0E8] text-[#4B5563] hover:text-[#121619] hover:bg-[#EAE5D9] flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Unified Scrollable Workspace */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 py-4 sm:px-6 sm:py-5 space-y-5">
          {/* Collapsible Department Plan & Switcher (Hidden by default for a clutter-free view) */}
          {showAllDepartmentPlans && (
            <div className="bg-white border border-[#EAE5DC] rounded-3xl p-4 space-y-3.5 kanz-sheet-enter">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <div className="font-extrabold text-[#121619]">
                    خطة {displayedPlan.departmentNameAr}
                  </div>
                  <p className="text-[#6B7280]">{displayedPlan.planSummaryAr}</p>
                </div>
                {previewDeptType !== activeStorePlan.storeType && (
                  <button
                    type="button"
                    onClick={() => setPreviewDeptType(activeStorePlan.storeType)}
                    className="text-xs font-bold text-[#0E7C5B] hover:underline cursor-pointer shrink-0"
                  >
                    العودة لمتجرك ({activeStorePlan.departmentNameAr})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-[#F1EDE5]">
                {displayedPlan.workflowStepsAr.map((step) => (
                  <div
                    key={step}
                    className="text-xs font-semibold text-[#374151] flex items-start gap-2"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[#0E7C5B] shrink-0 mt-1.5" />
                    <span className="leading-snug">{step}</span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-[#F1EDE5] flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {ALL_DEPT_PLANS.map((deptPlan) => {
                  const selected = previewDeptType === deptPlan.storeType;
                  const isOwnStore = activeStorePlan.storeType === deptPlan.storeType;
                  return (
                    <button
                      key={deptPlan.storeType}
                      type="button"
                      onClick={() => setPreviewDeptType(deptPlan.storeType)}
                      className={`px-3 py-2 rounded-2xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
                        selected
                          ? 'bg-[#0E7C5B] text-white'
                          : 'bg-[#F6F3EC] text-[#121619] hover:bg-[#ECE7DC]'
                      }`}
                    >
                      {getDepartmentIcon(deptPlan.iconKey, 'w-3.5 h-3.5')}
                      <span>{deptPlan.departmentNameAr}</span>
                      {isOwnStore && (
                        <span
                          className={`text-[10px] ${
                            selected ? 'text-emerald-100' : 'text-[#0E7C5B]'
                          }`}
                        >
                          · متجرك
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Global Error Banner */}
          {actionError && (
            <div className="bg-red-50 border border-red-200 rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-red-800">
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

          {/* Compact Animated 3D Stage Summary Cards (3 Clear Visual Shortcuts) */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3.5">
            {QUICK_3D_STAGES.map((item) => {
              const count = stageCounts[item.stage];
              const isActive = selectedStage === item.stage;
              return (
                <button
                  key={item.stage}
                  type="button"
                  onClick={() =>
                    setSelectedStage(isActive ? 'all' : item.stage)
                  }
                  className={`group text-right rounded-2xl sm:rounded-3xl border p-2 sm:p-3 transition-all cursor-pointer flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 ${
                    isActive
                      ? item.activeRing
                      : 'bg-white border-[#EAE5DC] hover:border-[#D3CBB9] hover:shadow-xs'
                  }`}
                >
                  <div className="w-11 h-11 sm:w-14 sm:h-14 shrink-0 transition-transform duration-200 group-hover:scale-105">
                    <Portal3DVisual
                      asset={item.asset}
                      alt={item.label}
                      aspectClassName="aspect-square"
                      roundedClassName="rounded-2xl"
                      floatVariant={item.floatVariant}
                      showFloorGlow={false}
                      interactiveTilt={false}
                      eager
                    />
                  </div>
                  <div className="min-w-0 flex-1 text-center sm:text-right">
                    <div
                      className={`font-mono-num text-lg sm:text-2xl font-extrabold leading-none ${
                        count > 0 ? item.accentText : 'text-[#9CA3AF]'
                      }`}
                    >
                      {count}
                    </div>
                    <div className="text-[11px] sm:text-xs font-extrabold text-[#121619] mt-1 truncate">
                      {item.label}
                    </div>
                    <div className="hidden md:block text-[11px] text-[#6B7280] truncate">
                      {item.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Clean Underline Tabs & Inline Search */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#EAE5DC]">
            <div
              role="tablist"
              aria-label="مراحل الطلبات"
              className="flex items-center gap-4 sm:gap-5 overflow-x-auto no-scrollbar -mb-px"
            >
              {TAB_STAGES.map((st) => {
                const count = stageCounts[st];
                const active = selectedStage === st;
                return (
                  <button
                    key={st}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedStage(st)}
                    className={`pb-2.5 text-xs sm:text-[13px] whitespace-nowrap flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer shrink-0 ${
                      active
                        ? 'border-[#0E7C5B] text-[#121619] font-extrabold'
                        : 'border-transparent text-[#6B7280] font-semibold hover:text-[#121619]'
                    }`}
                  >
                    {st !== 'all' && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${getStageDotClass(st)} ${
                          active ? 'opacity-100' : 'opacity-60'
                        }`}
                      />
                    )}
                    <span>{getShortStageTabLabel(st, displayedPlan.iconKey)}</span>
                    <span
                      className={`font-mono-num text-[11px] ${
                        active ? 'text-[#0E7C5B] font-bold' : 'text-[#9CA3AF]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="w-full lg:w-64 shrink-0 pb-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث برمز الطلب أو العميل..."
                  className="w-full pr-9 pl-3 py-1.5 text-xs bg-[#F3F0E8] rounded-full text-[#121619] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]/35 focus:bg-white transition-colors"
                />
              </div>
            </div>
          </div>

          {/* Orders Region */}
          <div className="pb-2">
            {filteredOrders.length === 0 ? (
              <div className="py-10 sm:py-14 px-4 text-center space-y-4">
                <div className="w-28 h-28 sm:w-36 sm:h-36 mx-auto">
                  <Portal3DVisual
                    asset={emptyAsset}
                    alt={displayedPlan.emptyStateTitleAr}
                    aspectClassName="aspect-square"
                    roundedClassName="rounded-3xl"
                    floatVariant="primary"
                    showFloorGlow
                    interactiveTilt
                    eager
                  />
                </div>
                <div className="space-y-1.5 max-w-md mx-auto">
                  <h3 className="text-base sm:text-lg font-extrabold text-[#121619]">
                    {isFiltered
                      ? 'لا توجد طلبات في هذا التصنيف حالياً'
                      : displayedPlan.emptyStateTitleAr}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#6B7280] leading-relaxed">
                    {isFiltered
                      ? 'جرّب العودة لعرض كل الطلبات أو مسح البحث.'
                      : displayedPlan.emptyStateSubtitleAr}
                  </p>
                </div>
                {isFiltered && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStage('all');
                      setSearchQuery('');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#121619] text-white text-xs font-bold hover:bg-[#272D33] cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>عرض كل الطلبات</span>
                  </button>
                )}
              </div>
            ) : viewMode === 'kanban' ? (
              /* Calm Single-Surface Order Cards */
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
                  const canCancel =
                    stage === 'pending_approval' ||
                    (stage === 'ready_for_pickup' &&
                      (isPickupOrder || order.status !== 'driver_assigned'));

                  return (
                    <article
                      key={order.id}
                      className="bg-white border border-[#EAE5DC] rounded-3xl p-4 sm:p-5 space-y-3.5 transition-all hover:border-[#0E7C5B]/35 hover:shadow-md"
                    >
                      {/* Top Row: Tracking Code, Age & Stage Dot */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num font-extrabold text-sm text-[#121619]">
                              {order.trackingCode}
                            </span>
                            {ageInfo.urgent && stage === 'pending_approval' && (
                              <span className="inline-flex items-center gap-0.5 text-rose-600 text-[11px] font-extrabold">
                                <Flame className="w-3.5 h-3.5" />
                                عاجل
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#6B7280] flex items-center gap-1.5 mt-0.5">
                            <span>{ageInfo.text}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{order.paymentMethod}</span>
                          </div>
                        </div>

                        <div
                          className={`text-xs font-extrabold flex items-center gap-1.5 shrink-0 ${meta.textColor}`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${getStageDotClass(stage)}`}
                          />
                          <span>{stageLabels.badgeLabel}</span>
                        </div>
                      </div>

                      {/* Clean Customer Line */}
                      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#F2EFE9]">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#121619] truncate">
                            {order.customerName}
                          </div>
                          <div className="text-[11px] text-[#6B7280] truncate">
                            {isPickupOrder
                              ? `استلام مباشر من المتجر · ${store.district}`
                              : `${order.dropoffGovernorate} · ${order.dropoffDistrict}`}
                          </div>
                        </div>
                        <a
                          href={buildWhatsAppCustomerMessage(
                            order,
                            store.name,
                            stage,
                            displayedPlan.storeType
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`مراسلة ${order.customerName} عبر واتساب`}
                          title="مراسلة العميل عبر واتساب"
                          className="w-9 h-9 rounded-full bg-emerald-50 text-[#075E54] hover:bg-emerald-100 flex items-center justify-center shrink-0 transition-colors"
                        >
                          <MessageCircle className="w-4 h-4 text-[#16A34A]" />
                        </a>
                      </div>

                      {/* Hairline-Divided Items List (No Nested Boxes) */}
                      <div className="divide-y divide-[#F2EFE9] border-t border-[#F2EFE9]">
                        {order.items.map((it, idx) => {
                          const itemImg = resolveOrderItemImage(it, products);
                          const unitLbl = resolveOrderItemUnitLabel(it, products);
                          const linePriceText = formatYER(it.unitPrice * it.qty);

                          return (
                            <div
                              key={`${it.productId || idx}-${idx}`}
                              className="flex items-center gap-3 py-2.5 first:pt-3 last:pb-1"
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
                                <div className="text-[11px] text-[#6B7280] font-mono-num mt-0.5 truncate">
                                  {unitLbl ? `${unitLbl} · ` : ''}
                                  {formatYER(it.unitPrice)}
                                </div>
                              </div>
                              <span className="font-mono-num font-extrabold text-[#0E7C5B] shrink-0 text-xs">
                                {linePriceText}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Slim Contextual Pickup / PIN Notice */}
                      {isPickupOrder ? (
                        stage !== 'delivered' &&
                        stage !== 'disputed_or_cancelled' && (
                          <div className="px-3 py-2 rounded-2xl bg-emerald-50/75 text-[11px] font-bold text-[#065F46] flex items-center gap-2">
                            <Store className="w-4 h-4 shrink-0 text-[#0E7C5B]" />
                            <span>استلام العميل مباشرة من المتجر</span>
                          </div>
                        )
                      ) : (
                        order.pickupPin &&
                        stage !== 'delivered' &&
                        stage !== 'disputed_or_cancelled' && (
                          <div className="px-3 py-2 rounded-2xl bg-sky-50/80 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[11px] font-semibold text-sky-900 block">
                                رمز التسليم: <strong className="font-mono-num text-sm text-sky-950">{order.pickupPin}</strong>
                              </span>
                              {order.driverName && (
                                <span className="text-[11px] text-sky-800 truncate block">
                                  المندوب: {order.driverName}
                                </span>
                              )}
                            </div>
                            <QrPinBadge
                              kind="pickup"
                              trackingCode={order.trackingCode}
                              pin={order.pickupPin}
                              size={38}
                            />
                          </div>
                        )
                      )}

                      {/* Direct Pickup Optional Customer PIN Input */}
                      {stage === 'ready_for_pickup' && isPickupOrder && (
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
                          placeholder="أدخل رمز العميل (اختياري)"
                          aria-label={`رمز استلام العميل للطلب ${order.trackingCode}`}
                          className="w-full px-3.5 py-2 text-xs bg-[#F6F3EC] rounded-2xl font-mono-num text-[#121619] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]/35 focus:bg-white"
                        />
                      )}

                      {/* Payout Summary */}
                      <div className="flex items-baseline justify-between pt-2.5 border-t border-[#F2EFE9] text-xs">
                        <span className="text-[#6B7280]">صافي مستحقك</span>
                        <span className="font-mono-num text-sm font-extrabold text-[#0E7C5B]">
                          {formatYER(order.financials.merchantNetPayout)}
                        </span>
                      </div>

                      {/* Footer: Single Crisp Primary Action + Quiet Icon Utilities */}
                      <div className="flex items-center gap-2 pt-0.5">
                        {stage === 'pending_approval' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleAdvanceStatus(order, 'merchant_confirmed')
                            }
                            className="flex-1 py-2.5 px-3.5 bg-[#0E7C5B] text-white text-xs font-bold rounded-2xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                          >
                            {getDepartmentIcon(displayedPlan.iconKey, 'w-4 h-4')}
                            <span className="truncate">
                              {displayedPlan.actionLabels.approveAndStartShortAr}
                            </span>
                          </button>
                        )}

                        {stage === 'in_preparation' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleAdvanceStatus(order, 'awaiting_driver')
                            }
                            className="flex-1 py-2.5 px-3.5 bg-[#121619] text-white text-xs font-bold rounded-2xl hover:bg-[#272D33] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <PackageCheck className="w-4 h-4" />
                            <span className="truncate">
                              {isPickupOrder
                                ? 'جاهز للاستلام'
                                : displayedPlan.actionLabels.markReadyShortAr}
                            </span>
                          </button>
                        )}

                        {stage === 'ready_for_pickup' &&
                          (isPickupOrder ? (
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
                              className="flex-1 py-2.5 px-3.5 bg-[#0E7C5B] text-white text-xs font-bold rounded-2xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span className="truncate">تأكيد تسليم العميل</span>
                            </button>
                          ) : order.status === 'driver_assigned' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleAdvanceStatus(order, 'picked_up')
                              }
                              className="flex-1 py-2.5 px-3.5 bg-indigo-600 text-white text-xs font-bold rounded-2xl hover:bg-indigo-700 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <Bike className="w-4 h-4" />
                              <span className="truncate">
                                {displayedPlan.actionLabels.handoverDriverShortAr}
                              </span>
                            </button>
                          ) : (
                            <div className="flex-1 min-w-0 py-2.5 px-3 rounded-2xl bg-indigo-50 text-[11px] font-bold text-indigo-800 flex items-center justify-center gap-1.5">
                              <Bike className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">بانتظار كابتن توصيل</span>
                            </div>
                          ))}

                        {stage === 'with_driver' && (
                          <div className="flex-1 min-w-0 py-2.5 px-3 rounded-2xl bg-indigo-50 text-xs font-bold text-indigo-900 flex items-center justify-center gap-1.5 truncate">
                            <Bike className="w-4 h-4 shrink-0" />
                            <span className="truncate">
                              {order.driverName || 'مع المندوب'}
                            </span>
                          </div>
                        )}

                        {stage === 'delivered' && (
                          <div className="flex-1 min-w-0 py-2.5 px-3 rounded-2xl bg-emerald-50 text-xs font-bold text-[#065F46] flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1 shrink-0">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>مكتمل</span>
                            </span>
                            <span className="text-[11px] font-mono-num truncate">
                              {ESCROW_STAGE_LABELS[escrowStage]}
                            </span>
                          </div>
                        )}

                        {stage === 'disputed_or_cancelled' && (
                          <div className="flex-1 min-w-0 py-2.5 px-3 rounded-2xl bg-rose-50 text-xs font-bold text-rose-800 truncate">
                            {order.disputeReason
                              ? order.disputeReason
                              : order.status === 'cancelled'
                                ? 'طلب ملغي'
                                : meta.labelAr}
                          </div>
                        )}

                        {/* Quiet Utility Icon: PDF Invoice */}
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPdfSpec?.(
                              buildPlatformOrderPdfSpec(order, 'merchant')
                            )
                          }
                          aria-label={`فاتورة الطلب ${order.trackingCode} PDF`}
                          title="فاتورة الطلب PDF"
                          className="w-10 h-10 shrink-0 rounded-2xl bg-[#F3F0E8] text-[#121619] hover:bg-[#E7E1D5] flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <FileText className="w-4 h-4 text-[#0E7C5B]" />
                        </button>

                        {/* Quiet Utility Icon: Cancel Order */}
                        {canCancel && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmCancelOrder(order)}
                            aria-label={`إلغاء الطلب ${order.trackingCode}`}
                            title={displayedPlan.actionLabels.rejectOrCancelAr}
                            className="w-10 h-10 shrink-0 rounded-2xl bg-rose-50 text-rose-600 hover:bg-rose-100 disabled:opacity-50 flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              /* Clean Single-Row List View */
              <div className="bg-white border border-[#EAE5DC] rounded-3xl overflow-hidden divide-y divide-[#F1EDE5]">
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
                  const canCancel =
                    stage === 'pending_approval' ||
                    (stage === 'ready_for_pickup' &&
                      (isPickupOrder || order.status !== 'driver_assigned'));

                  return (
                    <div
                      key={order.id}
                      className="p-3.5 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-[#FBF9F5] transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {/* Stacked Item Thumbnails */}
                        <div className="flex items-center -space-x-2 space-x-reverse shrink-0">
                          {order.items.slice(0, 2).map((it, idx) => (
                            <OrderItemThumbnail
                              key={`${it.productId || idx}-${idx}`}
                              src={resolveOrderItemImage(it, products)}
                              title={it.title}
                              qty={it.qty}
                              deptIconKey={displayedPlan.iconKey}
                              sizeClass="w-11 h-11"
                              priceText={formatYER(it.unitPrice * it.qty)}
                              onPreview={setPreviewImageItem}
                            />
                          ))}
                        </div>

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono-num font-extrabold text-[#121619]">
                              {order.trackingCode}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 font-bold ${meta.textColor}`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${getStageDotClass(stage)}`}
                              />
                              {stageLabels.badgeLabel}
                            </span>
                            <span className="text-[#9CA3AF] font-mono-num">
                              · {ageInfo.text}
                            </span>
                          </div>
                          <div className="text-sm font-bold text-[#121619] truncate">
                            {order.customerName}
                            <span className="text-xs font-normal text-[#6B7280] mr-2">
                              {isPickupOrder
                                ? 'استلام من المتجر'
                                : `${order.dropoffGovernorate} · ${order.dropoffDistrict}`}
                            </span>
                          </div>
                          <div className="text-xs text-[#6B7280] truncate">
                            {order.items.map((it) => `${it.title} (${it.qty})`).join('، ')}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span className="font-mono-num font-extrabold text-[#0E7C5B] text-sm ml-1">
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
                          aria-label="واتساب"
                          className="w-9 h-9 rounded-full bg-emerald-50 text-[#16A34A] hover:bg-emerald-100 flex items-center justify-center transition-colors"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>

                        <button
                          type="button"
                          onClick={() =>
                            onOpenPdfSpec?.(
                              buildPlatformOrderPdfSpec(order, 'merchant')
                            )
                          }
                          aria-label="فاتورة PDF"
                          title="فاتورة PDF"
                          className="w-9 h-9 rounded-full bg-[#F3F0E8] text-[#0E7C5B] hover:bg-[#E7E1D5] flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <FileText className="w-4 h-4" />
                        </button>

                        {canCancel && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmCancelOrder(order)}
                            aria-label="إلغاء الطلب"
                            title="إلغاء الطلب"
                            className="w-9 h-9 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100 disabled:opacity-50 flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}

                        {stage === 'pending_approval' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleAdvanceStatus(order, 'merchant_confirmed')
                            }
                            className="px-4 py-2 bg-[#0E7C5B] text-white text-xs font-bold rounded-full hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer"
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
                            className="px-4 py-2 bg-[#121619] text-white text-xs font-bold rounded-full hover:bg-[#272D33] disabled:opacity-50 cursor-pointer"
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
                              className="px-4 py-2 bg-[#0E7C5B] text-white text-xs font-bold rounded-full hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer"
                            >
                              تأكيد التسليم
                            </button>
                          ) : order.status === 'driver_assigned' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleAdvanceStatus(order, 'picked_up')
                              }
                              className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-full hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                            >
                              {displayedPlan.actionLabels.handoverDriverShortAr}
                            </button>
                          ) : (
                            <span className="px-3 py-1.5 bg-indigo-50 text-indigo-800 text-[11px] font-bold rounded-full">
                              بانتظار كابتن
                            </span>
                          ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Slim Footer */}
        <div className="shrink-0 px-4 py-2.5 sm:px-6 sm:py-3 bg-white border-t border-[#ECE7DE] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#6B7280]">
            <span>
              في الطريق:{' '}
              <strong className="text-indigo-700 font-mono-num">
                {stageCounts.with_driver}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              مكتمل:{' '}
              <strong className="text-[#0E7C5B] font-mono-num">
                {stageCounts.delivered}
              </strong>
            </span>
            {stageCounts.disputed_or_cancelled > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  مراجعة/ملغي:{' '}
                  <strong className="text-rose-600 font-mono-num">
                    {stageCounts.disputed_or_cancelled}
                  </strong>
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-full bg-[#121619] text-white font-bold hover:bg-[#272D33] cursor-pointer transition-colors"
          >
            إغلاق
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
            className="bg-white rounded-3xl max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl border border-[#EAE5DC]"
          >
            <div className="p-4 border-b border-[#F1EDE5] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-[#121619] truncate">
                  {previewImageItem.title}
                </h3>
                <div className="text-xs text-[#6B7280] font-mono-num">
                  الكمية: {previewImageItem.qty} · {previewImageItem.priceText}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImageItem(null)}
                aria-label="إغلاق المعاينة"
                className="w-9 h-9 flex items-center justify-center rounded-full bg-[#F3F0E8] hover:bg-[#E7E1D5] text-[#4B5563] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#FBF9F5] p-4 flex items-center justify-center">
              <img
                src={previewImageItem.src}
                alt={previewImageItem.title}
                className="max-h-[60vh] w-full object-contain rounded-2xl"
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
            className="bg-white rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto shadow-2xl border border-[#EAE5DC]"
          >
            <div className="p-5 border-b border-[#F1EDE5] flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="station-cancel-confirm-title"
                    className="text-base font-extrabold text-[#121619]"
                  >
                    تأكيد إلغاء الطلب
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-0.5 font-mono-num">
                    {confirmCancelOrder.trackingCode} ·{' '}
                    {confirmCancelOrder.customerName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={actionInProgressId === confirmCancelOrder.id}
                onClick={() => setConfirmCancelOrder(null)}
                aria-label="إغلاق رسالة التأكيد"
                className="w-9 h-9 flex items-center justify-center rounded-full bg-[#F3F0E8] hover:bg-[#E7E1D5] text-[#4B5563] shrink-0 cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p
                id="station-cancel-confirm-desc"
                className="text-xs sm:text-sm text-[#374151] leading-relaxed"
              >
                هل أنت متأكد من إلغاء هذا الطلب؟ لن يمكن التراجع بعد التأكيد،
                وسيُعاد أي مبلغ مدفوع إلى محفظة العميل تلقائياً.
              </p>

              <div className="bg-[#FBF9F5] rounded-2xl px-4 py-3 flex items-center justify-between text-xs">
                <span className="text-[#6B7280]">
                  الأصناف: {confirmCancelOrder.items.length}
                </span>
                <span className="font-mono-num font-extrabold text-[#121619]">
                  {formatYER(confirmCancelOrder.financials.orderSubtotal)}
                </span>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={actionInProgressId === confirmCancelOrder.id}
                  onClick={() => setConfirmCancelOrder(null)}
                  className="px-4 py-2.5 rounded-full bg-[#F3F0E8] text-[#121619] text-xs font-bold hover:bg-[#E7E1D5] cursor-pointer disabled:opacity-50"
                >
                  تراجع
                </button>
                <button
                  type="button"
                  disabled={actionInProgressId === confirmCancelOrder.id}
                  onClick={async () => {
                    const targetOrder = confirmCancelOrder;
                    await handleAdvanceStatus(targetOrder, 'cancelled');
                    setConfirmCancelOrder(null);
                  }}
                  className="px-5 py-2.5 rounded-full bg-rose-600 text-white text-xs font-extrabold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                >
                  {actionInProgressId === confirmCancelOrder.id
                    ? 'جارٍ الإلغاء...'
                    : 'نعم، إلغاء الطلب'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
