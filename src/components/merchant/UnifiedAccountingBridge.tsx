import React from 'react';
import {
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  Printer,
  Receipt,
  ScanBarcode,
  Tag,
  Wallet,
} from 'lucide-react';
import type { BusinessTabId } from '../business/businessTypes';
import type { UnifiedMerchantAccountingSummary } from '../../utils/merchantStorefrontHelpers';

interface UnifiedAccountingBridgeProps {
  storeName: string;
  sectorLabel?: string;
  summary: UnifiedMerchantAccountingSummary;
  formatPrice: (yer: number) => string;
  activePlatformOrdersCount?: number;
  dueInvoicesCount?: number;
  totalProductsCount?: number;
  activeOffersCount?: number;
  onJumpToBusinessTab?: (
    tab: BusinessTabId,
    invoicePreset?: 'sale' | 'purchase'
  ) => void;
  onOpenDailyClosing?: () => void;
  onOpenWalletDrawer?: () => void;
  onExportFinancialPdf?: () => void;
}

export const UnifiedAccountingBridge: React.FC<UnifiedAccountingBridgeProps> = ({
  storeName,
  sectorLabel,
  summary,
  formatPrice,
  activePlatformOrdersCount,
  dueInvoicesCount,
  totalProductsCount,
  activeOffersCount,
  onJumpToBusinessTab,
  onOpenDailyClosing,
  onOpenWalletDrawer,
  onExportFinancialPdf,
}) => {
  return (
    <section
      aria-label="الملخص المالي والمحاسبي الموحد"
      data-testid="unified-accounting-bridge"
      className="bg-white border border-[#E5DEC9] rounded-2xl p-4 sm:p-5 space-y-4"
      dir="rtl"
    >
      {/* Executive Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFE8D8] pb-3.5">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#7A7062]">
            <span className="truncate">الملخص المالي الموحد · {storeName}</span>
            {sectorLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">قطاع: {sectorLabel}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span
              className={`inline-flex items-center gap-1 font-bold ${
                summary.trialBalanceBalanced ? 'text-[#0E7C5B]' : 'text-amber-700'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {summary.trialBalanceBalanced
                  ? 'ميزان المراجعة متوازن'
                  : 'يحتاج مراجعة قيود'}
              </span>
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-[#1C1917]">
            المبيعات والسيولة والذمم في شاشة واحدة
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onExportFinancialPdf && (
            <button
              type="button"
              onClick={onExportFinancialPdf}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#FAF8F4] hover:bg-[#EFE8D8] border border-[#E5DEC9] text-[#1C1917] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4 text-[#0E7C5B]" />
              <span>التقرير المالي PDF</span>
            </button>
          )}
          {onOpenWalletDrawer && (
            <button
              type="button"
              onClick={onOpenWalletDrawer}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#1C1917] hover:bg-[#312C28] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Wallet className="w-4 h-4 text-[#D4AF5A]" />
              <span>المحفظة والسحب</span>
            </button>
          )}
        </div>
      </div>

      {/* Unified 4-Card KPI Strip (Eliminating duplicate secondary KPI grid) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#EAE2D3] space-y-1">
          <div className="text-xs font-semibold text-[#6B6255]">
            صافي الدخل الموحد (منصة + مباشر)
          </div>
          <div className="text-lg font-extrabold text-[#0E7C5B] font-mono-num">
            {formatPrice(summary.combinedNetRevenue)}
          </div>
          <div className="text-[11px] text-[#7A7062] font-mono-num">
            منصة: {formatPrice(summary.platformNetEarnings)} · مباشر:{' '}
            {formatPrice(summary.directSalesTotal)}
            {typeof activePlatformOrdersCount === 'number' &&
              ` · ${activePlatformOrdersCount} طلب جاري`}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#EAE2D3] space-y-1">
          <div className="text-xs font-semibold text-[#6B6255]">
            السيولة المتاحة (خزينة + محفظة)
          </div>
          <div className="text-lg font-extrabold text-[#1C1917] font-mono-num">
            {formatPrice(summary.cashAndWalletBalance)}
          </div>
          <div className="text-[11px] text-[#7A7062] font-mono-num">
            مصروفات: {formatPrice(summary.expensesTotal)} · مشتريات:{' '}
            {formatPrice(summary.purchasesTotal)}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#EAE2D3] space-y-1">
          <div className="text-xs font-semibold text-[#6B6255]">
            الذمم المستحقة والفواتير الآجلة
          </div>
          <div className="text-lg font-extrabold text-[#1C1917] font-mono-num">
            {formatPrice(summary.receivablesTotal)}
          </div>
          <div className="text-[11px] text-amber-800 font-mono-num">
            للموردين: {formatPrice(summary.payablesTotal)}
            {typeof dueInvoicesCount === 'number' &&
              ` · ${dueInvoicesCount} فاتورة آجلة`}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#EAE2D3] space-y-1">
          <div className="text-xs font-semibold text-[#6B6255]">
            قيمة المخزون وحالة التوفر
          </div>
          <div className="text-lg font-extrabold text-[#1C1917] font-mono-num">
            {formatPrice(summary.inventoryValuation)}
          </div>
          <div className="text-[11px] text-[#7A7062] font-mono-num">
            نقص: {summary.lowStockCount} · نافد: {summary.outOfStockCount}
            {typeof totalProductsCount === 'number' && ` / ${totalProductsCount} صنف`}
            {typeof activeOffersCount === 'number' &&
              activeOffersCount > 0 &&
              ` · ${activeOffersCount} عرض نشط`}
          </div>
        </div>
      </div>

      {/* Concise 5-Action Quick Toolbar */}
      {onJumpToBusinessTab && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => onJumpToBusinessTab('pos')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <ScanBarcode className="w-4 h-4" />
            <span>نقطة البيع (POS)</span>
          </button>

          <button
            type="button"
            onClick={() => onJumpToBusinessTab('invoices', 'sale')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#FAF8F4] hover:bg-[#EFE8D8] border border-[#E5DEC9] text-[#1C1917] text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="w-4 h-4 text-[#0E7C5B]" />
            <span>فاتورة جديدة</span>
          </button>

          <button
            type="button"
            onClick={() => onJumpToBusinessTab('stocktake')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#FAF8F4] hover:bg-[#EFE8D8] border border-[#E5DEC9] text-[#1C1917] text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <ClipboardCheck className="w-4 h-4 text-[#575046]" />
            <span>جرد سريع</span>
          </button>

          <button
            type="button"
            onClick={() => onJumpToBusinessTab('vouchers')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#FAF8F4] hover:bg-[#EFE8D8] border border-[#E5DEC9] text-[#1C1917] text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <Receipt className="w-4 h-4 text-[#C8A24D]" />
            <span>سند قبض / صرف</span>
          </button>

          {onOpenDailyClosing && (
            <button
              type="button"
              onClick={onOpenDailyClosing}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#FAF8F4] hover:bg-[#EFE8D8] border border-[#0E7C5B]/35 text-[#0E7C5B] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Calculator className="w-4 h-4" />
              <span>إغلاق الصندوق اليومي</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onJumpToBusinessTab('offers')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#FAF8F4] hover:bg-[#EFE8D8] border border-[#E5DEC9] text-[#1C1917] text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <Tag className="w-4 h-4 text-[#0E7C5B]" />
            <span>العروض والقصص</span>
          </button>
        </div>
      )}
    </section>
  );
};
