import React, { useState } from 'react';
import { Minus, Plus, RotateCcw, ScanBarcode, Trash2 } from 'lucide-react';
import type { ProductItem } from '../../types/platform';
import { normalizeInvoiceQty, resolveProductUnit, roundQty3 } from '../../utils/businessEngine';
import { formatYER } from '../../utils/commissionEngine';
import type { InvoiceComposeViewMode } from '../../utils/invoiceViewModes';
import { InvoiceCatalogQuickPicker } from './InvoiceCatalogQuickPicker';

export interface DraftLine {
  productId: string;
  isCustomItem?: boolean;
  customTitle?: string;
  unitName: string;
  qty: number;
  unitPriceOverride?: number;
  discount: number;
  expiryDate?: string;
}

interface InvoiceDraftItemsViewProps {
  viewMode: InvoiceComposeViewMode;
  composeType: 'sale' | 'purchase';
  lines: DraftLine[];
  catalogProducts: ProductItem[];
  onChangeLines: (nextLines: DraftLine[]) => void;
  onFocusEntry: () => void;
  onPickProduct: (productId: string, unitName: string, title: string) => void;
}

function resolveLineDisplay(
  line: DraftLine,
  composeType: 'sale' | 'purchase',
  catalogProducts: ProductItem[]
) {
  const prod = !line.isCustomItem
    ? catalogProducts.find((p) => p.id === line.productId)
    : undefined;
  const units = prod
    ? [
        { unitName: prod.baseUnit || prod.unitLabel || 'قطعة' },
        ...(prod.unitConversions || []),
      ]
    : [{ unitName: line.unitName || 'قطعة' }];
  const unitInfo = prod ? resolveProductUnit(prod, line.unitName) : null;
  const baseCatalogPrice = unitInfo
    ? composeType === 'purchase'
      ? unitInfo.purchasePrice || unitInfo.salePrice
      : unitInfo.salePrice
    : 0;
  const previousPurchaseCost =
    composeType === 'purchase' && !line.isCustomItem && unitInfo?.purchasePrice
      ? Math.round(unitInfo.purchasePrice)
      : 0;

  const resolvedUnitPrice = line.isCustomItem
    ? Math.max(0, Math.round(Number(line.unitPriceOverride) || 0))
    : line.unitPriceOverride !== undefined
      ? Math.max(0, Math.round(Number(line.unitPriceOverride) || 0))
      : baseCatalogPrice;

  const isPriceOverridden =
    !line.isCustomItem &&
    line.unitPriceOverride !== undefined &&
    Math.round(line.unitPriceOverride) !== Math.round(baseCatalogPrice);

  const costDiff =
    previousPurchaseCost > 0 ? resolvedUnitPrice - previousPurchaseCost : 0;

  const safeQty = normalizeInvoiceQty(line.qty, 1);
  const lineSubtotal = Math.max(
    0,
    Math.round(resolvedUnitPrice * safeQty) - Math.max(0, Number(line.discount) || 0)
  );

  return {
    prod,
    units,
    baseCatalogPrice,
    previousPurchaseCost,
    resolvedUnitPrice,
    isPriceOverridden,
    costDiff,
    safeQty,
    lineSubtotal,
  };
}

export const InvoiceDraftItemsView: React.FC<InvoiceDraftItemsViewProps> = ({
  viewMode,
  composeType,
  lines,
  catalogProducts,
  onChangeLines,
  onFocusEntry,
  onPickProduct,
}) => {
  const [splitMobilePane, setSplitMobilePane] = useState<'cart' | 'catalog'>('catalog');
  const [qtyDrafts, setQtyDrafts] = useState<Record<number, string>>({});

  const patchLine = (idx: number, patch: Partial<DraftLine>) => {
    onChangeLines(lines.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const handleQtyChange = (idx: number, raw: string) => {
    setQtyDrafts((prev) => ({ ...prev, [idx]: raw }));
    const parsed = Number(raw);
    if (raw.trim() !== '' && Number.isFinite(parsed) && parsed > 0) {
      patchLine(idx, { qty: roundQty3(parsed) > 0 ? roundQty3(parsed) : 0.001 });
    }
  };

  const handleQtyBlur = (idx: number, fallbackQty: number) => {
    const raw = qtyDrafts[idx];
    if (raw !== undefined) {
      const normalized = normalizeInvoiceQty(raw, fallbackQty);
      patchLine(idx, { qty: normalized });
      setQtyDrafts((prev) => {
        const next = { ...prev };
        delete next[idx];
        return next;
      });
    }
  };

  const stepQty = (idx: number, current: number, delta: number) => {
    setQtyDrafts((prev) => {
      if (!(idx in prev)) return prev;
      const next = { ...prev };
      delete next[idx];
      return next;
    });
    const safe = normalizeInvoiceQty(current, 1);
    const next = roundQty3(safe + delta);
    patchLine(idx, { qty: next >= 0.001 ? next : 0.001 });
  };

  const removeLine = (idx: number) => {
    setQtyDrafts({});
    onChangeLines(lines.filter((_, i) => i !== idx));
    onFocusEntry();
  };

  const renderCostDelta = (previousPurchaseCost: number, costDiff: number) => {
    if (composeType !== 'purchase' || previousPurchaseCost <= 0 || costDiff === 0) {
      return null;
    }
    const isUp = costDiff > 0;
    return (
      <div
        className={`text-[10px] font-mono-num font-bold mt-0.5 ${
          isUp ? 'text-amber-700' : 'text-[#0E7C5B]'
        }`}
      >
        السابق: {formatYER(previousPurchaseCost)} {isUp ? `▲ +${formatYER(costDiff)}` : `▼ ${formatYER(costDiff)}`}
      </div>
    );
  };

  const emptyState = (
    <div className="h-full min-h-[190px] flex flex-col items-center justify-center text-center gap-2 border-2 border-dashed border-[#DFDCD2] rounded-2xl bg-white p-6">
      <ScanBarcode className="w-9 h-9 text-[#0E7C5B]/70" />
      <div className="text-sm font-bold text-[#121619]">
        الفاتورة جاهزة — لا توجد أصناف مضافة بعد
      </div>
      <p className="text-xs text-[#6B7280] max-w-md leading-relaxed">
        امسح باركود الصنف أو اكتب اسمه في الخانة الخضراء بالأعلى واضغط Enter — يمكنك أيضاً إدخال أوزان أو كسور مثل 0.5 أو 1.25 وتعديل سعر الوحدة مباشرة.
      </p>
    </div>
  );

  const renderCompactList = () => (
    <div
      data-testid="invoice-lines-compact"
      className="bg-white border border-[#E2DFD7] rounded-xl divide-y divide-[#EFECE4] overflow-hidden"
    >
      {lines.map((line, idx) => {
        const {
          prod,
          units,
          previousPurchaseCost,
          resolvedUnitPrice,
          isPriceOverridden,
          costDiff,
          safeQty,
          lineSubtotal,
        } = resolveLineDisplay(line, composeType, catalogProducts);

        return (
          <div
            key={`c-${line.productId}-${idx}`}
            className="px-2.5 sm:px-3 py-1.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 hover:bg-[#FAF9F6] text-xs"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="font-mono-num text-[11px] text-[#6B7280] w-5 text-center shrink-0">
                {idx + 1}
              </span>
              {line.isCustomItem ? (
                <input
                  type="text"
                  required
                  value={line.customTitle || ''}
                  onChange={(e) => patchLine(idx, { customTitle: e.target.value })}
                  placeholder="اسم البند الحر..."
                  className="flex-1 min-w-[120px] min-h-[30px] px-2 text-xs font-semibold border border-[#D1CEC5] rounded-md bg-white"
                />
              ) : (
                <div className="min-w-0">
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    <span className="font-bold text-[#121619] truncate">
                      {prod?.title || 'صنف'}
                    </span>
                    <span className="text-[10px] font-mono-num text-[#6B7280] shrink-0">
                      {line.unitName}
                    </span>
                    {isPriceOverridden && (
                      <button
                        type="button"
                        onClick={() => patchLine(idx, { unitPriceOverride: undefined })}
                        title="استعادة السعر الافتراضي"
                        className="text-[10px] font-bold text-amber-700 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        <span>معدّل</span>
                      </button>
                    )}
                  </div>
                  {renderCostDelta(previousPurchaseCost, costDiff)}
                </div>
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0 mr-auto sm:mr-0">
              {!line.isCustomItem && units.length > 1 && (
                <select
                  value={line.unitName}
                  onChange={(e) =>
                    patchLine(idx, { unitName: e.target.value, unitPriceOverride: undefined })
                  }
                  aria-label="الوحدة"
                  className="min-h-[28px] px-1.5 text-[11px] border border-[#D1CEC5] rounded-md bg-white"
                >
                  {units.map((u) => (
                    <option key={u.unitName} value={u.unitName}>
                      {u.unitName}
                    </option>
                  ))}
                </select>
              )}

              <div className="flex items-center border border-[#D1CEC5] rounded-md bg-[#FAF9F6] overflow-hidden">
                <button
                  type="button"
                  onClick={() => stepQty(idx, safeQty, -1)}
                  aria-label="إنقاص الكمية"
                  className="w-6 h-7 flex items-center justify-center hover:bg-white cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <input
                  type="number"
                  min={0.001}
                  step="any"
                  value={qtyDrafts[idx] ?? line.qty}
                  onChange={(e) => handleQtyChange(idx, e.target.value)}
                  onBlur={() => handleQtyBlur(idx, safeQty)}
                  aria-label="الكمية"
                  className="w-12 text-center font-mono-num font-bold text-[11px] bg-white h-7 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => stepQty(idx, safeQty, 1)}
                  aria-label="زيادة الكمية"
                  className="w-6 h-7 flex items-center justify-center hover:bg-white cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              <input
                type="number"
                min={0}
                value={line.unitPriceOverride ?? resolvedUnitPrice}
                onChange={(e) =>
                  patchLine(idx, {
                    unitPriceOverride: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                aria-label="سعر الوحدة"
                title="تعديل سعر الوحدة"
                className={`w-20 min-h-[28px] px-1.5 text-[11px] font-mono-num border rounded-md bg-white ${
                  isPriceOverridden ? 'border-amber-400 bg-amber-50/40' : 'border-[#D1CEC5]'
                }`}
              />

              <span className="font-mono-num font-extrabold text-[#0E7C5B] w-20 text-left">
                {formatYER(lineSubtotal)}
              </span>

              <button
                type="button"
                onClick={() => removeLine(idx)}
                aria-label="حذف السطر"
                className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderCardsGrid = (gridClass = 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3') => (
    <div data-testid="invoice-lines-cards" className={`grid ${gridClass} gap-2.5`}>
      {lines.map((line, idx) => {
        const {
          prod,
          units,
          previousPurchaseCost,
          resolvedUnitPrice,
          isPriceOverridden,
          costDiff,
          safeQty,
          lineSubtotal,
        } = resolveLineDisplay(line, composeType, catalogProducts);

        return (
          <div
            key={`card-${line.productId}-${idx}`}
            className="bg-white border border-[#E2DFD7] rounded-xl p-3 space-y-2.5 flex flex-col justify-between"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                {line.isCustomItem ? (
                  <input
                    type="text"
                    required
                    value={line.customTitle || ''}
                    onChange={(e) => patchLine(idx, { customTitle: e.target.value })}
                    placeholder="اسم البند الحر..."
                    className="w-full min-h-[38px] px-2.5 text-xs font-semibold border border-[#D1CEC5] rounded-lg"
                  />
                ) : (
                  <>
                    <div className="text-xs font-bold text-[#121619] leading-snug">
                      <span className="font-mono-num text-[#6B7280] ml-1">#{idx + 1}</span>
                      {prod?.title || 'صنف'}
                    </div>
                    <div className="text-[11px] font-mono-num text-[#6B7280] mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span>{prod?.barcode || prod?.sku || line.unitName}</span>
                      {isPriceOverridden && (
                        <button
                          type="button"
                          onClick={() => patchLine(idx, { unitPriceOverride: undefined })}
                          className="text-[10px] font-bold text-amber-700 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          <span>استعادة السعر</span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => removeLine(idx)}
                aria-label="حذف السطر"
                className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-[#6B7280] mb-0.5">الكمية / الوزن</label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => stepQty(idx, safeQty, -1)}
                    aria-label="إنقاص الكمية"
                    className="w-8 h-8 rounded-lg border border-[#D1CEC5] bg-[#FAF9F6] hover:bg-white flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    type="number"
                    min={0.001}
                    step="any"
                    value={qtyDrafts[idx] ?? line.qty}
                    onChange={(e) => handleQtyChange(idx, e.target.value)}
                    onBlur={() => handleQtyBlur(idx, safeQty)}
                    aria-label="الكمية"
                    className="w-full min-w-[44px] min-h-[32px] text-center text-xs font-mono-num font-bold border border-[#D1CEC5] rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => stepQty(idx, safeQty, 1)}
                    aria-label="زيادة الكمية"
                    className="w-8 h-8 rounded-lg border border-[#D1CEC5] bg-[#FAF9F6] hover:bg-white flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-[#6B7280] mb-0.5">سعر الوحدة (ر.ي)</label>
                <input
                  type="number"
                  min={0}
                  value={line.unitPriceOverride ?? resolvedUnitPrice}
                  onChange={(e) =>
                    patchLine(idx, {
                      unitPriceOverride: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  aria-label="السعر"
                  className={`w-full min-h-[32px] px-2 text-xs font-mono-num border rounded-lg bg-white ${
                    isPriceOverridden ? 'border-amber-400 bg-amber-50/40' : 'border-[#D1CEC5]'
                  }`}
                />
                {renderCostDelta(previousPurchaseCost, costDiff)}
              </div>
            </div>

            {composeType === 'purchase' && (
              <div>
                <label className="block text-[10px] text-[#6B7280] mb-0.5">
                  تاريخ الصلاحية (اختياري)
                </label>
                <input
                  type="date"
                  value={line.expiryDate || ''}
                  onChange={(e) => patchLine(idx, { expiryDate: e.target.value || undefined })}
                  aria-label="تاريخ الصلاحية"
                  className="w-full min-h-[32px] px-2 text-xs font-mono-num border border-[#D1CEC5] rounded-lg bg-[#FAF9F6]"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFECE4]">
              {!line.isCustomItem ? (
                <select
                  value={line.unitName}
                  onChange={(e) =>
                    patchLine(idx, { unitName: e.target.value, unitPriceOverride: undefined })
                  }
                  aria-label="الوحدة"
                  className="min-h-[32px] px-2 text-xs border border-[#D1CEC5] rounded-lg bg-[#FAF9F6]"
                >
                  {units.map((u) => (
                    <option key={u.unitName} value={u.unitName}>
                      {u.unitName}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={line.unitName}
                  onChange={(e) => patchLine(idx, { unitName: e.target.value })}
                  aria-label="الوحدة"
                  className="w-20 min-h-[32px] px-2 text-xs border border-[#D1CEC5] rounded-lg"
                />
              )}

              <span className="font-mono-num font-extrabold text-sm text-[#0E7C5B] mr-auto">
                {formatYER(lineSubtotal)}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );

  if (viewMode === 'split') {
    return (
      <div data-testid="invoice-lines-split" className="h-full min-h-0 flex flex-col gap-2.5">
        {/* Mobile pane switcher inside Split view */}
        <div className="lg:hidden shrink-0 grid grid-cols-2 gap-1.5 bg-[#EFECE4] p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setSplitMobilePane('catalog')}
            className={`min-h-[36px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
              splitMobilePane === 'catalog'
                ? 'bg-white text-[#0E7C5B] shadow-sm'
                : 'text-[#4B5563]'
            }`}
          >
            دليل الأصناف ({catalogProducts.length})
          </button>
          <button
            type="button"
            onClick={() => setSplitMobilePane('cart')}
            className={`min-h-[36px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
              splitMobilePane === 'cart'
                ? 'bg-white text-[#0E7C5B] shadow-sm'
                : 'text-[#4B5563]'
            }`}
          >
            بنود الفاتورة ({lines.length})
          </button>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] gap-3">
          <div
            className={`min-h-0 overflow-y-auto ${
              splitMobilePane === 'cart' ? 'block' : 'hidden lg:block'
            }`}
          >
            {lines.length === 0 ? emptyState : renderCompactList()}
          </div>

          <div
            className={`min-h-0 ${
              splitMobilePane === 'catalog' ? 'block' : 'hidden lg:block'
            }`}
          >
            <InvoiceCatalogQuickPicker
              products={catalogProducts}
              composeType={composeType}
              onPickProduct={onPickProduct}
            />
          </div>
        </div>
      </div>
    );
  }

  if (lines.length === 0) {
    return emptyState;
  }

  if (viewMode === 'compact') {
    return renderCompactList();
  }

  if (viewMode === 'cards') {
    return renderCardsGrid();
  }

  // Default: 'table' mode (clean ERP spreadsheet on md+, stacked cards on mobile)
  return (
    <>
      <div
        data-testid="invoice-lines-table"
        className="hidden md:block bg-white border border-[#E2DFD7] rounded-xl overflow-x-auto"
      >
        <table className="w-full text-right text-xs">
          <thead className="bg-[#F4F2EC] text-[#4B5563] border-b border-[#E2DFD7] sticky top-0 z-10">
            <tr>
              <th className="py-2.5 px-3 font-bold w-10 text-center">#</th>
              <th className="py-2.5 px-3 font-bold">الصنف / الباركود</th>
              <th className="py-2.5 px-3 font-bold w-24">الوحدة</th>
              <th className="py-2.5 px-3 font-bold w-36 text-center">الكمية / الوزن</th>
              <th className="py-2.5 px-3 font-bold w-32">سعر الوحدة</th>
              <th className="py-2.5 px-3 font-bold w-20">الخصم</th>
              {composeType === 'purchase' && (
                <th className="py-2.5 px-3 font-bold w-32">الصلاحية</th>
              )}
              <th className="py-2.5 px-3 font-bold w-28">المجموع</th>
              <th className="py-2.5 px-2 font-bold w-11 text-center">حذف</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFECE4]">
            {lines.map((line, idx) => {
              const {
                prod,
                units,
                previousPurchaseCost,
                resolvedUnitPrice,
                isPriceOverridden,
                costDiff,
                safeQty,
                lineSubtotal,
              } = resolveLineDisplay(line, composeType, catalogProducts);

              return (
                <tr key={`${line.productId}-${idx}`} className="hover:bg-[#FAF9F6]">
                  <td className="py-2.5 px-3 text-center font-mono-num font-bold text-[#6B7280]">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3">
                    {line.isCustomItem ? (
                      <input
                        type="text"
                        required
                        value={line.customTitle || ''}
                        onChange={(e) => patchLine(idx, { customTitle: e.target.value })}
                        placeholder="اكتب اسم البند الحر..."
                        className="w-full min-h-[36px] px-2.5 text-xs font-semibold border border-[#D1CEC5] rounded-lg bg-white"
                      />
                    ) : (
                      <div className="min-w-0">
                        <div className="font-bold text-[#121619] truncate">
                          {prod?.title || 'صنف'}
                        </div>
                        <div className="text-[11px] font-mono-num text-[#6B7280] flex items-center gap-2">
                          <span>{prod?.barcode || prod?.sku || 'بدون باركود'}</span>
                          {isPriceOverridden && (
                            <button
                              type="button"
                              onClick={() => patchLine(idx, { unitPriceOverride: undefined })}
                              className="text-[10px] font-bold text-amber-700 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <RotateCcw className="w-2.5 h-2.5" />
                              <span>استعادة السعر</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    {line.isCustomItem ? (
                      <input
                        type="text"
                        value={line.unitName}
                        onChange={(e) => patchLine(idx, { unitName: e.target.value })}
                        className="w-full min-h-[36px] px-2 text-xs border border-[#D1CEC5] rounded-lg bg-white"
                      />
                    ) : (
                      <select
                        value={line.unitName}
                        onChange={(e) =>
                          patchLine(idx, {
                            unitName: e.target.value,
                            unitPriceOverride: undefined,
                          })
                        }
                        className="w-full min-h-[36px] px-2 text-xs border border-[#D1CEC5] rounded-lg bg-white"
                      >
                        {units.map((u) => (
                          <option key={u.unitName} value={u.unitName}>
                            {u.unitName}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => stepQty(idx, safeQty, -1)}
                        aria-label="إنقاص الكمية"
                        className="w-8 h-8 rounded-lg border border-[#D1CEC5] bg-[#FAF9F6] hover:bg-white flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={0.001}
                        step="any"
                        value={qtyDrafts[idx] ?? line.qty}
                        onChange={(e) => handleQtyChange(idx, e.target.value)}
                        onBlur={() => handleQtyBlur(idx, safeQty)}
                        aria-label="الكمية"
                        className="w-16 min-h-[34px] text-center text-xs font-mono-num font-bold border border-[#D1CEC5] rounded-lg bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => stepQty(idx, safeQty, 1)}
                        aria-label="زيادة الكمية"
                        className="w-8 h-8 rounded-lg border border-[#D1CEC5] bg-[#FAF9F6] hover:bg-white flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <input
                      type="number"
                      min={0}
                      value={line.unitPriceOverride ?? resolvedUnitPrice}
                      onChange={(e) =>
                        patchLine(idx, {
                          unitPriceOverride: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      aria-label="سعر الوحدة"
                      className={`w-full min-h-[36px] px-2 text-xs font-mono-num border rounded-lg bg-white ${
                        isPriceOverridden ? 'border-amber-400 bg-amber-50/40' : 'border-[#D1CEC5]'
                      }`}
                    />
                    {renderCostDelta(previousPurchaseCost, costDiff)}
                  </td>
                  <td className="py-2.5 px-3">
                    <input
                      type="number"
                      min={0}
                      value={line.discount}
                      onChange={(e) =>
                        patchLine(idx, { discount: Math.max(0, Number(e.target.value) || 0) })
                      }
                      aria-label="الخصم"
                      className="w-full min-h-[36px] px-2 text-xs font-mono-num border border-[#D1CEC5] rounded-lg bg-white"
                    />
                  </td>
                  {composeType === 'purchase' && (
                    <td className="py-2.5 px-3">
                      <input
                        type="date"
                        value={line.expiryDate || ''}
                        onChange={(e) =>
                          patchLine(idx, { expiryDate: e.target.value || undefined })
                        }
                        aria-label="تاريخ الصلاحية"
                        className="w-full min-h-[36px] px-1.5 text-[11px] font-mono-num border border-[#D1CEC5] rounded-lg bg-white"
                      />
                    </td>
                  )}
                  <td className="py-2.5 px-3 font-mono-num font-extrabold text-[#0E7C5B]">
                    {formatYER(lineSubtotal)}
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    <button
                      type="button"
                      onClick={() => removeLine(idx)}
                      aria-label="حذف السطر"
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer inline-flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Automatic mobile-safe fallback inside table mode */}
      <div className="md:hidden">{renderCardsGrid('grid-cols-1')}</div>
    </>
  );
};
