import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  Warehouse,
  X,
} from 'lucide-react';
import type {
  PlatformUser,
  ProductItem,
  StockMovementType,
  StorageRequest,
  StorageRequestPriority,
  StorageRequestStatus,
  StorageRequestType,
  StoreVendor,
} from '../../types/platform';

interface MerchantInventoryStorageTabProps {
  store: StoreVendor;
  products: ProductItem[];
  storageRequests: StorageRequest[];
  users: PlatformUser[];
  onAdjustProductStock: (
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
  onCreateStorageRequest: (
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
  onUpdateStorageRequest: (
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
}

const REQUEST_TYPE_LABELS: Record<StorageRequestType, string> = {
  restock: 'إعادة تزويد المخزون',
  warehouse_transfer: 'تحويل بين المستودعات',
  shelf_allocation: 'توزيع وتسكين أرفف',
  warehouse_allocation: 'تخصيص سعة مستودع',
  transfer: 'نقل مخزني',
};

const REQUEST_STATUS_META: Record<
  StorageRequestStatus,
  { labelAr: string; cls: string }
> = {
  pending: {
    labelAr: 'قيد الانتظار',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  assigned: {
    labelAr: 'تم التعيين',
    cls: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  approved: {
    labelAr: 'معتمد للتنفيذ',
    cls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  fulfilled: {
    labelAr: 'منفذ ومرحّل للمخزون',
    cls: 'bg-emerald-50 text-[#065F46] border-emerald-200',
  },
  rejected: {
    labelAr: 'مرفوض',
    cls: 'bg-red-50 text-red-700 border-red-200',
  },
};

export const MerchantInventoryStorageTab: React.FC<
  MerchantInventoryStorageTabProps
> = ({
  store,
  products,
  storageRequests,
  users,
  onAdjustProductStock,
  onCreateStorageRequest,
  onUpdateStorageRequest,
}) => {
  const physicalProducts = useMemo(
    () => products.filter((p) => p.storeId === store.id && !p.isService),
    [products, store.id]
  );
  const storeRequests = useMemo(
    () => storageRequests.filter((sr) => sr.storeId === store.id),
    [storageRequests, store.id]
  );

  const assignableUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          u.accountStatus === 'active' &&
          (u.role === 'merchant' ||
            u.role === 'staff' ||
            u.role === 'driver' ||
            u.role === 'admin')
      ),
    [users]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [activeModal, setActiveModal] = useState<'adjust_stock' | 'create_request' | null>(null);

  const [adjustProdId, setAdjustProdId] = useState<string>(
    physicalProducts[0]?.id || ''
  );
  const [adjustMode, setAdjustMode] = useState<'add' | 'deduct' | 'set'>('add');
  const [adjustQty, setAdjustQty] = useState<string>('10');
  const [adjustMinStock, setAdjustMinStock] = useState<string>('');
  const [adjustReason, setAdjustReason] = useState<string>('');

  const [reqProdId, setReqProdId] = useState<string>(
    physicalProducts[0]?.id || ''
  );
  const [reqType, setReqType] = useState<StorageRequestType>('restock');
  const [reqQty, setReqQty] = useState<string>('20');
  const [reqZone, setReqZone] = useState<string>('المستودع الرئيسي - رف A');
  const [reqAssigneeId, setReqAssigneeId] = useState<string>('');
  const [reqAssigneeCustom, setReqAssigneeCustom] = useState<string>('');
  const [reqPriority, setReqPriority] =
    useState<StorageRequestPriority>('normal');
  const [reqNotes, setReqNotes] = useState<string>('');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!activeModal) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [activeModal]);

  const effectiveAdjustProdId = physicalProducts.some(
    (p) => p.id === adjustProdId
  )
    ? adjustProdId
    : physicalProducts[0]?.id || '';

  const effectiveReqProdId = physicalProducts.some((p) => p.id === reqProdId)
    ? reqProdId
    : physicalProducts[0]?.id || '';

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return physicalProducts.filter((p) => {
      const qty = Math.max(0, Math.round(p.stockQty ?? 0));
      const min = Math.max(0, Math.round(p.minStock ?? 5));
      if (onlyLowStock && qty > min && p.inStock) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
      );
    });
  }, [physicalProducts, searchQuery, onlyLowStock]);

  const stats = useMemo(() => {
    let totalUnits = 0;
    let lowCount = 0;
    let outCount = 0;
    for (const p of physicalProducts) {
      const q = Math.max(0, Math.round(p.stockQty ?? 0));
      const min = Math.max(0, Math.round(p.minStock ?? 5));
      totalUnits += q;
      if (!p.inStock || q <= 0) outCount += 1;
      else if (q <= min) lowCount += 1;
    }
    return {
      totalSkus: physicalProducts.length,
      totalUnits,
      lowCount,
      outCount,
      openRequests: storeRequests.filter(
        (r) => r.status !== 'fulfilled' && r.status !== 'rejected'
      ).length,
    };
  }, [physicalProducts, storeRequests]);

  const handleStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveAdjustProdId) {
      setErrorMsg('اختر الصنف المطلوب تعديل مخزونه.');
      return;
    }
    const qtyNum = Number(adjustQty);
    if (!Number.isFinite(qtyNum) || qtyNum < 0) {
      setErrorMsg('يرجى إدخال كمية صالحة.');
      return;
    }
    setBusyId('stock-form');
    setErrorMsg('');
    setStatusMsg('');
    try {
      const updated = await onAdjustProductStock(store.id, {
        productId: effectiveAdjustProdId,
        mode: adjustMode,
        qty: Math.round(qtyNum),
        minStock:
          adjustMinStock.trim() !== '' ? Number(adjustMinStock) : undefined,
        reason: adjustReason.trim() || undefined,
      });
      setStatusMsg(
        `تم تحديث مخزون (${updated.title}) بنجاح — الرصيد الحالي: ${updated.stockQty ?? 0}.`
      );
      setAdjustReason('');
      setAdjustMinStock('');
      setActiveModal(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تعديل المخزون.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickAdjust = async (
    product: ProductItem,
    mode: 'add' | 'deduct',
    qty: number
  ) => {
    setBusyId(`quick-${product.id}`);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const updated = await onAdjustProductStock(store.id, {
        productId: product.id,
        mode,
        qty,
        reason:
          mode === 'add'
            ? `توريد سريع (+${qty})`
            : `خصم سريع (-${qty})`,
      });
      setStatusMsg(
        `تم تحديث مخزون (${updated.title}) إلى ${updated.stockQty ?? 0} وحدة.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تعديل الرصيد.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveReqProdId) {
      setErrorMsg('اختر الصنف المطلوب إنشاء طلب تخزين له.');
      return;
    }
    const qtyNum = Number(reqQty);
    if (!Number.isFinite(qtyNum) || qtyNum < 1) {
      setErrorMsg('أدخل كمية صحيحة لطلب التخزين.');
      return;
    }
    setBusyId('req-create');
    setErrorMsg('');
    setStatusMsg('');
    try {
      await onCreateStorageRequest(store.id, {
        productId: effectiveReqProdId,
        requestType: reqType,
        requestedQty: Math.round(qtyNum),
        warehouseZone: reqZone.trim() || 'المستودع الرئيسي',
        assignedToUserId: reqAssigneeId || undefined,
        assignedToName:
          !reqAssigneeId && reqAssigneeCustom.trim()
            ? reqAssigneeCustom.trim()
            : undefined,
        priority: reqPriority,
        notes: reqNotes.trim() || undefined,
      });
      setStatusMsg('تم إنشاء وتعيين طلب التخزين بنجاح.');
      setReqNotes('');
      setActiveModal(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر إنشاء طلب التخزين.'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      data-testid="merchant-inventory-storage-tab"
      className="space-y-5"
      dir="rtl"
    >
      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
          <div className="text-[11px] font-semibold text-[#4B5563]">
            الأصناف المخزنية
          </div>
          <div className="text-xl font-extrabold text-[#121619] font-mono-num mt-1">
            {stats.totalSkus}
          </div>
        </div>
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
          <div className="text-[11px] font-semibold text-[#4B5563]">
            إجمالي الوحدات بالمخزون
          </div>
          <div className="text-xl font-extrabold text-[#0E7C5B] font-mono-num mt-1">
            {stats.totalUnits}
          </div>
        </div>
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
          <div className="text-[11px] font-semibold text-[#4B5563]">
            منخفض / نفذ من المخزون
          </div>
          <div className="text-xl font-extrabold text-amber-700 font-mono-num mt-1">
            {stats.lowCount} / {stats.outCount}
          </div>
        </div>
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
          <div className="text-[11px] font-semibold text-[#4B5563]">
            طلبات تخزين مفتوحة
          </div>
          <div className="text-xl font-extrabold text-[#121619] font-mono-num mt-1">
            {stats.openRequests}
          </div>
        </div>
      </div>

      {/* Action & Filter Toolbar (Progressive Disclosure for Forms) */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث باسم الصنف أو الباركود..."
              aria-label="بحث في أرصدة المخزون"
              className="w-full min-h-[42px] pr-9 pl-3 text-xs border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlyLowStock((prev) => !prev)}
            className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
              onlyLowStock
                ? 'bg-amber-50 border-amber-400 text-amber-900'
                : 'bg-white border-[#D1CEC5] text-[#4B5563] hover:bg-[#FAF9F6]'
            }`}
          >
            منخفض المخزون فقط
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="merchant-open-stock-adjust-btn"
            disabled={physicalProducts.length === 0}
            onClick={() => setActiveModal('adjust_stock')}
            className="min-h-[42px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold disabled:opacity-50 cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
          >
            <Boxes className="w-4 h-4" />
            <span>تعديل مخزون</span>
          </button>
          <button
            type="button"
            data-testid="merchant-open-storage-req-btn"
            disabled={physicalProducts.length === 0}
            onClick={() => setActiveModal('create_request')}
            className="min-h-[42px] px-4 rounded-xl bg-[#121619] hover:bg-[#272D33] text-white text-xs font-bold disabled:opacity-50 cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
          >
            <Warehouse className="w-4 h-4" />
            <span>طلب تخزين جديد</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-xl"
        >
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div
          role="status"
          className="p-3 bg-[#E6F4EF] border border-[#0E7C5B]/30 text-[#065F46] text-xs font-semibold rounded-xl"
        >
          {statusMsg}
        </div>
      )}

      {/* Live Inventory Table with Quick +/- Controls */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-[#121619]">
            أرصدة المخزون الحية ({filteredProducts.length})
          </h3>
        </div>
        {filteredProducts.length === 0 ? (
          <p className="text-xs text-[#4B5563] py-8 text-center">
            لا توجد أصناف مخزنية مطابقة لعوامل التصفية الحالية.
          </p>
        ) : (
          <div className="divide-y divide-[#E2DFD7]">
            {filteredProducts.map((p) => {
              const qty = Math.max(0, Math.round(p.stockQty ?? 0));
              const min = Math.max(0, Math.round(p.minStock ?? 5));
              const isOut = !p.inStock || qty <= 0;
              const isLow = !isOut && qty <= min;
              return (
                <div
                  key={p.id}
                  data-testid={`merchant-stock-row-${p.id}`}
                  className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-bold text-sm text-[#121619] flex items-center gap-2">
                      <span className="truncate">{p.title}</span>
                      {isOut ? (
                        <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 text-[11px] font-bold">
                          نفذت الكمية
                        </span>
                      ) : isLow ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[11px] font-bold">
                          <AlertTriangle className="w-3 h-3" />
                          مخزون منخفض
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[#4B5563] font-mono-num">
                      الرصيد الفعلي:{' '}
                      <strong className="text-[#0E7C5B]">{qty}</strong>{' '}
                      {p.unitLabel} · حد التنبيه: {min}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === `quick-${p.id}`}
                      onClick={() => handleQuickAdjust(p, 'add', 5)}
                      className="px-2.5 py-1.5 font-mono-num font-bold bg-[#ECFDF5] border border-[#0E7C5B]/30 text-[#065F46] rounded-lg hover:bg-[#D1FAE5] cursor-pointer"
                    >
                      +5
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `quick-${p.id}`}
                      onClick={() => handleQuickAdjust(p, 'add', 1)}
                      className="px-2.5 py-1.5 font-mono-num font-bold bg-white border border-[#D1CEC5] text-[#121619] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `quick-${p.id}` || qty <= 0}
                      onClick={() => handleQuickAdjust(p, 'deduct', 1)}
                      className="px-2.5 py-1.5 font-mono-num font-bold bg-white border border-[#D1CEC5] text-red-700 rounded-lg hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                    >
                      -1
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAdjustProdId(p.id);
                        setActiveModal('adjust_stock');
                      }}
                      className="px-2.5 py-1.5 font-semibold bg-[#FAF9F6] border border-[#D1CEC5] text-[#121619] rounded-lg hover:bg-[#F2EFE9] cursor-pointer"
                    >
                      جرد
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Assigned Storage Requests Queue */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-1.5">
            <ClipboardList className="w-4 h-4 text-[#0E7C5B]" />
            <span>سجل وتعيين طلبات التخزين ({storeRequests.length})</span>
          </h3>
        </div>
        {storeRequests.length === 0 ? (
          <p className="text-xs text-[#4B5563] py-6 text-center">
            لا توجد طلبات تخزين مسجلة لهذا المتجر حتى الآن.
          </p>
        ) : (
          <div className="divide-y divide-[#E2DFD7]">
            {storeRequests.map((sr) => {
              const stMeta = REQUEST_STATUS_META[sr.status];
              return (
                <div
                  key={sr.id}
                  data-testid={`merchant-storage-req-${sr.id}`}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[#121619]">
                        {sr.productTitle}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-bold ${stMeta.cls}`}
                      >
                        {stMeta.labelAr}
                      </span>
                      {sr.priority === 'urgent' && (
                        <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 text-[11px] font-bold">
                          عاجل
                        </span>
                      )}
                    </div>
                    <div className="text-[#4B5563] font-mono-num">
                      {REQUEST_TYPE_LABELS[sr.requestType] || sr.requestType} ·
                      الكمية: <strong>{sr.approvedQty ?? sr.requestedQty}</strong>{' '}
                      · المنطقة: <strong>{sr.warehouseZone || '—'}</strong>
                    </div>
                    <div className="text-[#4B5563] flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-[#0E7C5B]" />
                      <span>
                        المعين للاستلام:{' '}
                        <strong className="text-[#121619]">
                          {sr.assignedToName || 'غير معين'}
                        </strong>
                      </span>
                      {sr.notes && <span>· {sr.notes}</span>}
                    </div>
                  </div>

                  {sr.status !== 'fulfilled' && sr.status !== 'rejected' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === sr.id}
                        onClick={async () => {
                          setBusyId(sr.id);
                          setErrorMsg('');
                          try {
                            await onUpdateStorageRequest(store.id, sr.id, {
                              status: 'fulfilled',
                            });
                            setStatusMsg(
                              `تم تنفيذ طلب التخزين لـ (${sr.productTitle}) وترحيله إلى المخزون الفعلي.`
                            );
                          } catch (err) {
                            setErrorMsg(
                              err instanceof Error
                                ? err.message
                                : 'تعذر تنفيذ طلب التخزين.'
                            );
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#0E7C5B] text-white font-bold rounded-lg hover:bg-[#0B6449] cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>تنفيذ وإضافة للمخزون</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === sr.id}
                        onClick={async () => {
                          setBusyId(sr.id);
                          setErrorMsg('');
                          try {
                            await onUpdateStorageRequest(store.id, sr.id, {
                              status: 'rejected',
                            });
                          } catch (err) {
                            setErrorMsg(
                              err instanceof Error
                                ? err.message
                                : 'تعذر رفض الطلب.'
                            );
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3 py-1.5 border border-red-200 text-red-700 font-semibold rounded-lg hover:bg-red-50 cursor-pointer"
                      >
                        إلغاء / رفض
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal 1: Stock Adjustment */}
      {activeModal === 'adjust_stock' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تعديل الأسهم والمخزون الفعلي"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveModal(null);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          dir="rtl"
        >
          <form
            onSubmit={handleStockSubmit}
            className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
              <div className="flex items-center gap-2">
                <Boxes className="w-4 h-4 text-[#0E7C5B]" />
                <h2 className="text-sm font-extrabold text-[#121619]">
                  تعديل الأسهم والمخزون الفعلي
                </h2>
              </div>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={() => setActiveModal(null)}
                className="w-9 h-9 rounded-xl border border-[#E2DFD7] flex items-center justify-center hover:bg-[#FAF9F6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#121619] mb-1">
                  الصنف
                </label>
                <select
                  aria-label="الصنف المطلوب تعديل مخزونه"
                  value={effectiveAdjustProdId}
                  onChange={(e) => setAdjustProdId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                >
                  {physicalProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} (المتوفر: {p.stockQty ?? 0})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#121619] mb-1">
                  نوع الحركة
                </label>
                <select
                  aria-label="نوع حركة المخزون"
                  value={adjustMode}
                  onChange={(e) =>
                    setAdjustMode(e.target.value as 'add' | 'deduct' | 'set')
                  }
                  className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                >
                  <option value="add">توريد / إضافة للمخزون (+)</option>
                  <option value="deduct">صرف / خصم تالف (-)</option>
                  <option value="set">جرد وتعيين الرصيد الدقيق (=)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#121619] mb-1">
                  الكمية
                </label>
                <input
                  type="number"
                  min={0}
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#121619] mb-1">
                  حد التنبيه الأدنى (اختياري)
                </label>
                <input
                  type="number"
                  min={0}
                  value={adjustMinStock}
                  onChange={(e) => setAdjustMinStock(e.target.value)}
                  placeholder="مثال: 5"
                  className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#121619] mb-1">
                  السبب / المرجع
                </label>
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="جرد دوري / توريد جديد"
                  className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2DFD7]">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="min-h-[42px] px-4 rounded-xl border border-[#D1CEC5] text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={busyId === 'stock-form' || physicalProducts.length === 0}
                className="min-h-[42px] px-5 bg-[#0E7C5B] text-white text-xs font-bold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>
                  {busyId === 'stock-form'
                    ? 'جاري تحديث المخزون...'
                    : 'اعتماد تحديث المخزون'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 2: Create Storage Request */}
      {activeModal === 'create_request' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="إنشاء وتعيين طلب تخزين"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveModal(null);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          dir="rtl"
        >
          <form
            onSubmit={handleCreateRequest}
            className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
              <div className="flex items-center gap-2">
                <Warehouse className="w-4 h-4 text-[#0E7C5B]" />
                <h2 className="text-sm font-extrabold text-[#121619]">
                  إنشاء وتعيين طلب تخزين
                </h2>
              </div>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={() => setActiveModal(null)}
                className="w-9 h-9 rounded-xl border border-[#E2DFD7] flex items-center justify-center hover:bg-[#FAF9F6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#121619] mb-1">
                  الصنف
                </label>
                <select
                  aria-label="صنف طلب التخزين"
                  value={effectiveReqProdId}
                  onChange={(e) => setReqProdId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                >
                  {physicalProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} (المتوفر: {p.stockQty ?? 0})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#121619] mb-1">
                  نوع الطلب
                </label>
                <select
                  aria-label="نوع طلب التخزين"
                  value={reqType}
                  onChange={(e) =>
                    setReqType(e.target.value as StorageRequestType)
                  }
                  className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                >
                  <option value="restock">إعادة تزويد المخزون</option>
                  <option value="warehouse_transfer">تحويل بين المستودعات</option>
                  <option value="shelf_allocation">توزيع وتسكين أرفف</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#121619] mb-1">
                  الكمية المطلوبة
                </label>
                <input
                  type="number"
                  min={1}
                  value={reqQty}
                  onChange={(e) => setReqQty(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#121619] mb-1">
                  منطقة المستودع / الرف
                </label>
                <input
                  type="text"
                  value={reqZone}
                  onChange={(e) => setReqZone(e.target.value)}
                  placeholder="المستودع الرئيسي - رف A"
                  className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#121619] mb-1">
                  الأولوية
                </label>
                <select
                  aria-label="أولوية طلب التخزين"
                  value={reqPriority}
                  onChange={(e) =>
                    setReqPriority(e.target.value as StorageRequestPriority)
                  }
                  className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                >
                  <option value="normal">عادية</option>
                  <option value="urgent">عاجلة</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#121619] mb-1">
                  تعيين لمسؤول من المنصة
                </label>
                <select
                  aria-label="تعيين طلب التخزين لمسؤول"
                  value={reqAssigneeId}
                  onChange={(e) => setReqAssigneeId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                >
                  <option value="">اختياري — تحديد لاحقاً</option>
                  {assignableUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#121619] mb-1">
                  أو اسم مسؤول المستودع
                </label>
                <input
                  type="text"
                  value={reqAssigneeCustom}
                  onChange={(e) => setReqAssigneeCustom(e.target.value)}
                  placeholder="مثال: أمين المستودع"
                  disabled={Boolean(reqAssigneeId)}
                  className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl disabled:bg-[#F7F6F2]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#121619] mb-1">
                  ملاحظات التشغيل
                </label>
                <input
                  type="text"
                  value={reqNotes}
                  onChange={(e) => setReqNotes(e.target.value)}
                  placeholder="تفاصيل الاستلام أو التخزين..."
                  className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2DFD7]">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="min-h-[42px] px-4 rounded-xl border border-[#D1CEC5] text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={busyId === 'req-create' || physicalProducts.length === 0}
                className="min-h-[42px] px-5 bg-[#121619] text-white text-xs font-bold rounded-xl hover:bg-[#272D33] disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {busyId === 'req-create'
                    ? 'جاري إرسال طلب التخزين...'
                    : 'إرسال وتعيين طلب التخزين'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
