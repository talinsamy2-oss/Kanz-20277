import React from 'react';
import {
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  Receipt,
  ScanBarcode,
  Users,
  Wallet,
} from 'lucide-react';
import type { BusinessTabId } from '../business/businessTypes';
import type { UnifiedMerchantAccountingSummary } from '../../utils/merchantStorefrontHelpers';

interface UnifiedAccountingBridgeProps {
  storeName: string;
  summary: UnifiedMerchantAccountingSummary;
  formatPrice: (yer: number) => string;
  onJumpToBusinessTab?: (tab: BusinessTabId, invoicePreset?: 'sale' | 'purchase') => void;
  onOpenWalletDrawer?: () => void;
}

export const UnifiedAccountingBridge: React.FC<UnifiedAccountingBridgeProps> = ({
  storeName,
  summary,
  formatPrice,
  onJumpToBusinessTab,
  onOpenWalletDrawer,
}) => {
  return (
    <section
      aria-label="النظام المحاسبي الشامل والربط المالي"
      data-testid="unified-accounting-bridge"
      className="bg-white border border-[#E5DEC9] rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs"
      dir="rtl"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFE8D8] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-[#8C703B]">
            <span>النظام المحاسبي الموحد · {storeName}</span>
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
                  : 'تحتاج مراجعة قيود'}
              </span>
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-[#1C1917]">
            الربط المحاسبي الشامل بين المتجر الإلكتروني ونظام كنز أعمال
          </h2>
        </div>

        {onOpenWalletDrawer && (
          <button
            type="button"
            onClick={onOpenWalletDrawer}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#1C1917] hover:bg-[#312C28] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Wallet className="w-4 h-4 text-[#D4AF5A]" />
            <span>محفظة المتجر وسحب الأرباح</span>
          </button>
        )}
      </div>

      {/* Reconciled Financial Summary Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#EAE2D3] space-y-1">
          <div className="text-[11px] font-bold text-[#6B6255]">
            صافي مبيعات المتجر بالمنصة
          </div>
          <div className="text-base sm:text-lg font-black text-[#0E7C5B] font-mono-num">
            {formatPrice(summary.platformNetEarnings)}
          </div>
          <div className="text-[11px] text-[#7A7062] font-mono-num">
            إجمالي {formatPrice(summary.platformGrossSales)} · عمولة{' '}
            {formatPrice(summary.platformCommissionTotal)}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#EAE2D3] space-y-1">
          <div className="text-[11px] font-bold text-[#6B6255]">
            مبيعات POS والفواتير المباشرة
          </div>
          <div className="text-base sm:text-lg font-black text-[#1C1917] font-mono-num">
            {formatPrice(summary.directSalesTotal)}
          </div>
          <div className="text-[11px] text-[#7A7062] font-mono-num">
            إجمالي الدخل الموحد: {formatPrice(summary.combinedNetRevenue)}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#EAE2D3] space-y-1">
          <div className="text-[11px] font-bold text-[#6B6255]">
            السيولة المتاحة (خزينة + محفظة)
          </div>
          <div className="text-base sm:text-lg font-black text-[#0E7C5B] font-mono-num">
            {formatPrice(summary.cashAndWalletBalance)}
          </div>
          <div className="text-[11px] text-[#7A7062] font-mono-num">
            مصروفات: {formatPrice(summary.expensesTotal)}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#EAE2D3] space-y-1">
          <div className="text-[11px] font-bold text-[#6B6255]">
            الذمم (لنا / علينا للموردين)
          </div>
          <div className="text-base sm:text-lg font-black text-[#1C1917] font-mono-num">
            {formatPrice(summary.receivablesTotal)}
          </div>
          <div className="text-[11px] text-amber-800 font-mono-num">
            للموردين: {formatPrice(summary.payablesTotal)}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#FAF8F4] border border-[#EAE2D3] space-y-1 col-span-2 md:col-span-1">
          <div className="text-[11px] font-bold text-[#6B6255]">
            قيمة المخزون الحالية
          </div>
          <div className="text-base sm:text-lg font-black text-[#1C1917] font-mono-num">
            {formatPrice(summary.inventoryValuation)}
          </div>
          <div className="text-[11px] text-[#7A7062] font-mono-num">
            نقص: {summary.lowStockCount} · نافد: {summary.outOfStockCount}
          </div>
        </div>
      </div>

      {/* Direct Action Links to Every Accounting Module */}
      {onJumpToBusinessTab && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => onJumpToBusinessTab('pos')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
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
            <span>فاتورة مبيعات / مشتريات</span>
          </button>

          <button
            type="button"
            onClick={() => onJumpToBusinessTab('vouchers')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#FAF8F4] hover:bg-[#EFE8D8] border border-[#E5DEC9] text-[#1C1917] text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <Receipt className="w-4 h-4 text-[#C8A24D]" />
            <span>سندات القبض والصرف</span>
          </button>

          <button
            type="button"
            onClick={() => onJumpToBusinessTab('finance')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#FAF8F4] hover:bg-[#EFE8D8] border border-[#E5DEC9] text-[#1C1917] text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <BarChart3 className="w-4 h-4 text-[#0E7C5B]" />
            <span>المالية وميزان المراجعة</span>
          </button>

          <button
            type="button"
            onClick={() => onJumpToBusinessTab('contacts')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#FAF8F4] hover:bg-[#EFE8D8] border border-[#E5DEC9] text-[#1C1917] text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <Users className="w-4 h-4 text-[#575046]" />
            <span>العملاء والموردون</span>
          </button>

          <button
            type="button"
            onClick={() => onJumpToBusinessTab('stocktake')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#FAF8F4] hover:bg-[#EFE8D8] border border-[#E5DEC9] text-[#1C1917] text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <ClipboardCheck className="w-4 h-4 text-[#575046]" />
            <span>الجرد المخزني</span>
          </button>
        </div>
      )}
    </section>
  );
};
