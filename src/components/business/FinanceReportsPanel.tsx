import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  FileDown,
  Loader2,
  Plus,
  Printer,
  Receipt,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import type { WalletProvider } from '../../types/platform';
import {
  computeStoreFinancialSummary,
  computeTrialBalance,
  generateOperationId,
  hasStorePermission,
} from '../../utils/businessEngine';
import { WALLET_LABELS, formatYER } from '../../utils/commissionEngine';
import {
  buildFinancialReportPdfSpec,
  buildLedgerAccountStatementPdfSpec,
  buildStoreTrialBalancePdfSpec,
  type PdfDocumentSpec,
} from '../../utils/pdfExport';
import {
  computeContactAgingSummary,
  computeDailyCashClosing,
  computeProfitAndLossBreakdown,
  computeTopSellingProducts,
  getTodayDateKey,
  inferStoreSector,
} from '../../utils/accountingSectors';
import { DocumentExportModal } from './DocumentExportModal';
import type { BusinessCommonProps } from './businessTypes';
import { businessErpAiLib } from '../../lib/ai';

export type FinanceReportSubTab =
  | 'overview'
  | 'closing'
  | 'analytics'
  | 'expenses'
  | 'audit';

interface FinanceReportsPanelProps extends BusinessCommonProps {
  initialSubTab?: FinanceReportSubTab;
}

export const FinanceReportsPanel: React.FC<FinanceReportsPanelProps> = ({
  workspace,
  isOnline,
  onRefresh,
  onApiRequest,
  onQueueOffline,
  onSuccessToast,
  onErrorToast,
  initialSubTab,
}) => {
  const {
    store,
    invoices,
    expenses,
    platformOrders,
    products,
    contacts,
    accounts,
    accountEntries,
    auditLogs,
    storeRole,
    permissions,
  } = workspace;

  const memberAccess = useMemo(
    () => ({
      storeRole: storeRole === 'platform_admin' ? ('owner' as const) : storeRole,
      permissions,
      active: true,
    }),
    [storeRole, permissions]
  );
  const canAddExpense = hasStorePermission(memberAccess, 'manage_expenses');
  const sector = useMemo(() => inferStoreSector(store), [store]);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [expCategory, setExpCategory] = useState(
    () => sector.expenseCategories[0] || 'إيجار وتشغيل'
  );
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expMethod, setExpMethod] = useState<WalletProvider>('cod');
  const [savingExp, setSavingExp] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [subTab, setSubTab] = useState<FinanceReportSubTab>(
    initialSubTab || 'overview'
  );
  const [closingDate, setClosingDate] = useState(() => getTodayDateKey());
  const [openingFloatInput, setOpeningFloatInput] = useState('0');
  const [actualCashInput, setActualCashInput] = useState('');
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);
  const [aiInsightBusy, setAiInsightBusy] = useState(false);
  const [aiInsightText, setAiInsightText] = useState('');
  const [aiInsightEngine, setAiInsightEngine] = useState<string>('');

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    setExpCategory((prev) =>
      sector.expenseCategories.includes(prev)
        ? prev
        : sector.expenseCategories[0] || 'أخرى'
    );
  }, [sector]);

  useEffect(() => {
    if (!showExpenseModal) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowExpenseModal(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [showExpenseModal]);

  const applyDatePreset = (preset: 'today' | 'week' | 'month' | 'all') => {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    if (preset === 'all') {
      setFromDate('');
      setToDate('');
    } else if (preset === 'today') {
      setFromDate(todayIso);
      setToDate(todayIso);
    } else if (preset === 'week') {
      const start = new Date(now.getTime() - 6 * 86400_000).toISOString().slice(0, 10);
      setFromDate(start);
      setToDate(todayIso);
    } else {
      const start = `${todayIso.slice(0, 8)}01`;
      setFromDate(start);
      setToDate(todayIso);
    }
  };

  const summary = useMemo(
    () =>
      computeStoreFinancialSummary({
        store,
        invoices,
        expenses,
        platformOrders,
        products,
        contacts,
        fromIso: fromDate ? new Date(fromDate).toISOString() : undefined,
        toIso: toDate ? new Date(`${toDate}T23:59:59.999Z`).toISOString() : undefined,
      }),
    [store, invoices, expenses, platformOrders, products, contacts, fromDate, toDate]
  );

  const trialBalance = useMemo(
    () => computeTrialBalance(accounts, accountEntries),
    [accounts, accountEntries]
  );

  const lowStockCount = useMemo(
    () =>
      products.filter(
        (p) =>
          p.trackInventory !== false &&
          !p.isService &&
          (p.stockQty ?? 0) <= (p.minStock ?? sector.defaultLowStockThreshold)
      ).length,
    [products, sector.defaultLowStockThreshold]
  );

  const filteredInvoicesForPeriod = useMemo(() => {
    const fromMs = fromDate ? new Date(fromDate).getTime() : null;
    const toMs = toDate ? new Date(`${toDate}T23:59:59.999Z`).getTime() : null;
    return invoices.filter((inv) => {
      const t = new Date(inv.createdAt).getTime();
      if (Number.isNaN(t)) return true;
      if (fromMs !== null && t < fromMs) return false;
      if (toMs !== null && t > toMs) return false;
      return true;
    });
  }, [invoices, fromDate, toDate]);

  const filteredExpensesForPeriod = useMemo(() => {
    const fromMs = fromDate ? new Date(fromDate).getTime() : null;
    const toMs = toDate ? new Date(`${toDate}T23:59:59.999Z`).getTime() : null;
    return expenses.filter((exp) => {
      const t = new Date(exp.expenseDate || exp.createdAt).getTime();
      if (Number.isNaN(t)) return true;
      if (fromMs !== null && t < fromMs) return false;
      if (toMs !== null && t > toMs) return false;
      return true;
    });
  }, [expenses, fromDate, toDate]);

  const cashAccountBalance = useMemo(() => {
    const cashAcc = accounts.find((a) => a.code === '1010');
    const bankAcc = accounts.find((a) => a.code === '1020');
    return Math.max(0, (cashAcc?.balance || 0) + (bankAcc?.balance || 0));
  }, [accounts]);

  const pnl = useMemo(
    () =>
      computeProfitAndLossBreakdown({
        invoices: filteredInvoicesForPeriod,
        expenses: filteredExpensesForPeriod,
        products,
        contacts,
        platformNetRevenue: summary.platformOrdersMerchantNet,
        cashBalance: cashAccountBalance,
      }),
    [
      filteredInvoicesForPeriod,
      filteredExpensesForPeriod,
      products,
      contacts,
      summary.platformOrdersMerchantNet,
      cashAccountBalance,
    ]
  );

  const cashClosing = useMemo(
    () =>
      computeDailyCashClosing({
        dateKey: closingDate,
        openingFloat: Number(openingFloatInput) || 0,
        actualCountedCash:
          actualCashInput.trim() === '' ? 0 : Number(actualCashInput) || 0,
        invoices,
        expenses,
        platformOrders,
      }),
    [closingDate, openingFloatInput, actualCashInput, invoices, expenses, platformOrders]
  );

  const topProducts = useMemo(
    () => computeTopSellingProducts(filteredInvoicesForPeriod, products, 10),
    [filteredInvoicesForPeriod, products]
  );

  const aging = useMemo(
    () => computeContactAgingSummary(contacts, invoices),
    [contacts, invoices]
  );

  const handleExportClosingPdf = () => {
    const spec: PdfDocumentSpec = {
      id: `z-report-${store.id}-${closingDate}`,
      fileName: `z-report-${store.businessSettings?.invoicePrefix || store.id}-${closingDate}`,
      kind: 'report',
      brandTitle: store.name,
      brandSubtitle: `كنز أعمال · قطاع ${sector.shortLabel}`,
      title: `تقرير إغلاق الصندوق اليومي (Z-Report)`,
      subtitle: `تاريخ الوردية: ${closingDate}`,
      docNumber: `Z-${closingDate.replace(/-/g, '')}`,
      dateLabel: new Date().toLocaleDateString('ar-YE'),
      issuerName: store.name,
      metaPairs: [
        { label: 'تاريخ الإغلاق', value: closingDate },
        { label: 'عدد فواتير البيع', value: String(cashClosing.salesInvoiceCount) },
        { label: 'طلبات المنصة المكتملة', value: String(cashClosing.platformOrdersCount) },
        {
          label: 'حالة المطابقة',
          value:
            actualCashInput.trim() === ''
              ? 'لم يُدخل الجرد الفعلي'
              : cashClosing.varianceStatus === 'balanced'
                ? 'متطابق تماماً'
                : cashClosing.varianceStatus === 'over'
                  ? `زيادة (${formatYER(cashClosing.variance)})`
                  : `عجز (${formatYER(Math.abs(cashClosing.variance))})`,
        },
      ],
      summaryBoxes: [
        { label: 'إجمالي المبيعات', value: formatYER(cashClosing.grossSalesTotal), tone: 'emerald' },
        { label: 'النقد المتوقع بالصندوق', value: formatYER(cashClosing.expectedCashInDrawer) },
        {
          label: 'النقد الفعلي المعدود',
          value: actualCashInput.trim() === '' ? '—' : formatYER(cashClosing.actualCountedCash),
        },
        {
          label: 'صافي التدفق النقدي',
          value: formatYER(cashClosing.netCashFlowToday),
          tone: cashClosing.netCashFlowToday >= 0 ? 'emerald' : 'rose',
        },
      ],
      columns: [
        { key: 'item', label: 'البند', weight: 3, align: 'right' },
        { key: 'amount', label: 'المبلغ (ر.ي)', weight: 1, align: 'left', isNumeric: true },
      ],
      rows: [
        { item: 'رصيد العهدة الافتتاحي بالصندوق', amount: formatYER(cashClosing.openingFloat) },
        { item: 'مبيعات نقدية محصلة اليوم', amount: formatYER(cashClosing.cashSalesCollected) },
        { item: 'تحصيل ديون عملاء نقداً', amount: formatYER(cashClosing.cashDebtCollections) },
        { item: 'مبيعات عبر المحافظ الإلكترونية', amount: formatYER(cashClosing.walletSalesCollected) },
        { item: 'مبيعات آجلة (على الحساب)', amount: formatYER(cashClosing.creditSalesCreated) },
        { item: 'مصروفات مدفوعة نقداً من الصندوق', amount: `-${formatYER(cashClosing.cashExpensesTotal)}` },
        { item: 'مرتجعات مبيعات نقدية', amount: `-${formatYER(cashClosing.cashReturnsTotal)}` },
        { item: 'مشتريات مسددة نقداً', amount: `-${formatYER(cashClosing.purchasePaidCash)}` },
        { item: 'صافي طلبات منصة كنز اليمن اليوم', amount: formatYER(cashClosing.platformNetToday) },
      ],
      totals: [
        { label: 'النقد المتوقع بالدرج', value: formatYER(cashClosing.expectedCashInDrawer), highlight: true },
      ],
      footerNote: sector.receiptHint,
    };
    setExportSpec(spec);
  };

  const handleAnalyzePerformanceAi = async () => {
    setAiInsightBusy(true);
    try {
      const totalRev =
        summary.directSalesTotal + summary.platformOrdersMerchantNet;
      const totalExp = summary.purchasesTotal + summary.expensesTotal;
      const res = await businessErpAiLib.analyzeStorePerformance({
        metrics: {
          storeName: store.name,
          totalRevenue: totalRev,
          totalExpenses: totalExp,
          netProfit: summary.grossOperatingSurplusOrDeficit,
          lowStockCount,
          receivablesTotal: summary.directSalesReceivables,
          payablesTotal: summary.supplierPayables,
          invoiceCount: invoices.length,
        },
      });
      setAiInsightText(res.reply);
      setAiInsightEngine(
        res.engineUsed === 'private_ai_model'
          ? 'النموذج الخاص المتطور'
          : res.model || 'المساعد السحابي'
      );
    } catch (err) {
      onErrorToast(
        err instanceof Error ? err.message : 'تعذر تحليل الأداء المالي بالذكاء الاصطناعي.'
      );
    } finally {
      setAiInsightBusy(false);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanAmt = Math.round(Number(expAmount) || 0);
    if (!expTitle.trim() || cleanAmt <= 0) {
      onErrorToast('أدخل بيان المصروف والمبلغ الصحيح.');
      return;
    }
    const payload = {
      category: expCategory,
      title: expTitle.trim(),
      amount: cleanAmt,
      paymentMethod: expMethod,
      operationId: generateOperationId('exp'),
    };
    if (!isOnline) {
      onQueueOffline(
        store.id,
        'expense',
        `/api/business/${store.id}/expenses`,
        payload,
        `مصروف ${expTitle.trim()} (${formatYER(cleanAmt)})`
      );
      setExpTitle('');
      setExpAmount('');
      return;
    }
    setSavingExp(true);
    try {
      await onApiRequest(`/api/business/${store.id}/expenses`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onSuccessToast('تم تسجيل المصروف وترحيله في دليل الحسابات وسجل التدقيق.');
      setExpTitle('');
      setExpAmount('');
      setShowExpenseModal(false);
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر تسجيل المصروف.');
    } finally {
      setSavingExp(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Shared Period Filter + PDF + Sub-tabs Header */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#121619] flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#0E7C5B] shrink-0" />
              <span>الماليات والتقارير</span>
            </h2>
            <div className="text-[11px] text-[#6B7280] mt-0.5">
              مخصص لقطاع: {sector.label}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1 bg-[#F7F6F2] p-1 rounded-xl border border-[#E2DFD7]">
              <button
                type="button"
                onClick={() => applyDatePreset('today')}
                className="px-2.5 py-1 rounded-lg hover:bg-white font-semibold cursor-pointer"
              >
                اليوم
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('week')}
                className="px-2.5 py-1 rounded-lg hover:bg-white font-semibold cursor-pointer"
              >
                7 أيام
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('month')}
                className="px-2.5 py-1 rounded-lg hover:bg-white font-semibold cursor-pointer"
              >
                هذا الشهر
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('all')}
                className="px-2.5 py-1 rounded-lg hover:bg-white font-semibold cursor-pointer"
              >
                الكل
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-[#4B5563]">من:</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="min-h-[38px] px-2.5 border border-[#D1CEC5] rounded-lg font-mono-num"
              />
              <label className="text-[#4B5563]">إلى:</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="min-h-[38px] px-2.5 border border-[#D1CEC5] rounded-lg font-mono-num"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                setExportSpec(
                  buildFinancialReportPdfSpec(
                    store,
                    summary,
                    fromDate,
                    toDate,
                    expenses,
                    products
                  )
                )
              }
              className="min-h-[38px] px-3.5 py-1.5 bg-[#0E7C5B] text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>التقرير المالي PDF</span>
            </button>
          </div>
        </div>

        {/* Clean 5-tab Switcher */}
        <div className="flex items-center gap-1 p-1 bg-[#F7F6F2] rounded-xl border border-[#E2DFD7] overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setSubTab('overview')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'overview' ? 'bg-white text-[#121619] shadow-xs' : 'text-[#4B5563] hover:text-[#121619]'
            }`}
          >
            الأرباح والحسابات
          </button>
          <button
            type="button"
            onClick={() => setSubTab('closing')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'closing' ? 'bg-white text-[#121619] shadow-xs' : 'text-[#4B5563] hover:text-[#121619]'
            }`}
          >
            إغلاق الصندوق اليومي
          </button>
          <button
            type="button"
            onClick={() => setSubTab('analytics')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'analytics' ? 'bg-white text-[#121619] shadow-xs' : 'text-[#4B5563] hover:text-[#121619]'
            }`}
          >
            الأكثر مبيعاً والديون
          </button>
          <button
            type="button"
            onClick={() => setSubTab('expenses')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'expenses' ? 'bg-white text-[#121619] shadow-xs' : 'text-[#4B5563] hover:text-[#121619]'
            }`}
          >
            المصروفات ({expenses.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'audit' ? 'bg-white text-[#121619] shadow-xs' : 'text-[#4B5563] hover:text-[#121619]'
            }`}
          >
            سجل التدقيق ({auditLogs.length})
          </button>
        </div>

        {subTab === 'overview' && (
          <div className="space-y-4">

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7]">
            <div className="text-xs text-[#4B5563]">مبيعات الفواتير المباشرة</div>
            <div className="text-base font-bold font-mono-num text-[#121619] mt-1">
              {formatYER(summary.directSalesTotal)}
            </div>
            <div className="text-[11px] text-[#0E7C5B] font-mono-num">
              محصّل: {formatYER(summary.directSalesCollected)}
            </div>
            <div className="text-[11px] text-[#6B7280] font-mono-num mt-0.5">
              نقداً {formatYER(summary.directSalesCashCollected)} · محافظ {formatYER(summary.directSalesWalletCollected)}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7]">
            <div className="text-xs text-[#4B5563]">المشتريات والمصروفات</div>
            <div className="text-base font-bold font-mono-num text-[#B91C1C] mt-1">
              {formatYER(summary.purchasesTotal + summary.expensesTotal)}
            </div>
            <div className="text-[11px] text-[#6B7280] font-mono-num">
              مشتريات {formatYER(summary.purchasesTotal)} · مصروف {formatYER(summary.expensesTotal)}
            </div>
            <div className="text-[11px] text-[#6B7280] font-mono-num mt-0.5">
              مصروف نقدي {formatYER(summary.expensesCashTotal)} · محفظة {formatYER(summary.expensesWalletTotal)}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7]">
            <div className="text-xs text-[#4B5563]">ذمم العملاء (لنا)</div>
            <div className="text-base font-bold font-mono-num text-[#0E7C5B] mt-1">
              {formatYER(summary.directSalesReceivables)}
            </div>
            <div className="text-[11px] text-[#6B7280]">أرصدة آجلة مستحقة</div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7]">
            <div className="text-xs text-[#4B5563]">مستحقات الموردين (علينا)</div>
            <div className="text-base font-bold font-mono-num text-[#B45309] mt-1">
              {formatYER(summary.supplierPayables)}
            </div>
            <div className="text-[11px] text-[#6B7280]">فواتير شراء غير مسددة</div>
          </div>
        </div>

        {/* Strict Separation of Platform Order Revenue, Delivery Fee, Commission, Net Payout */}
        <div className="border border-[#A7F3D0] bg-[#ECFDF5]/60 rounded-2xl p-4 space-y-2">
          <h3 className="text-sm font-bold text-[#065F46]">
            تفصيل طلبات المتجر عبر منصة كنز اليمن (فصل تام للمستحقات)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <div className="text-[#047857]">قيمة أصناف الطلبات</div>
              <div className="text-sm font-bold font-mono-num text-[#121619]">
                {formatYER(summary.platformOrdersSubtotal)}
              </div>
            </div>
            <div>
              <div className="text-[#047857]">رسوم التوصيل (للكابتن/المنصة)</div>
              <div className="text-sm font-bold font-mono-num text-[#121619]">
                {formatYER(summary.platformOrdersDeliveryFees)}
              </div>
            </div>
            <div>
              <div className="text-[#047857]">عمولة منصة كنز اليمن</div>
              <div className="text-sm font-bold font-mono-num text-[#B91C1C]">
                {formatYER(summary.platformOrdersCommission)}
              </div>
            </div>
            <div>
              <div className="text-[#047857]">صافي مستحق التاجر</div>
              <div className="text-sm font-bold font-mono-num text-[#0E7C5B]">
                {formatYER(summary.platformOrdersMerchantNet)}
              </div>
            </div>
          </div>
        </div>

        {/* Simple Profit & Loss + Expense Category Breakdown + Zakat Estimator */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-7 p-4 rounded-2xl bg-[#FAF9F6] border border-[#E2DFD7] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#121619]">
                قائمة الدخل والأرباح والخسائر المبسطة
              </h3>
              <span className="text-[11px] text-[#6B7280] font-mono-num">
                تغطية تكلفة الشراء: {pnl.cogsCoveragePercent}%
              </span>
            </div>
            <div className="divide-y divide-[#E2DFD7] text-xs">
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#4B5563]">صافي المبيعات المباشرة + مستحق المنصة</span>
                <span className="font-mono-num font-bold text-[#121619]">{formatYER(pnl.totalRevenue)}</span>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#4B5563]">تكلفة البضاعة المباعة (حسب أسعار الشراء المسجلة)</span>
                <span className="font-mono-num font-semibold text-[#B91C1C]">-{formatYER(pnl.estimatedCogs)}</span>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="font-bold text-[#121619]">مجمل الربح (هامش {pnl.grossMarginPercent}%)</span>
                <span className="font-mono-num font-bold text-[#0E7C5B]">{formatYER(pnl.grossProfit)}</span>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#4B5563]">إجمالي المصروفات التشغيلية</span>
                <span className="font-mono-num font-semibold text-[#B91C1C]">-{formatYER(pnl.totalExpenses)}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2 text-sm">
                <span className="font-bold text-[#121619]">
                  {pnl.netOperatingProfit >= 0 ? 'صافي الربح التشغيلي' : 'صافي الخسارة التشغيلية'}
                  {' '}({pnl.netMarginPercent}%)
                </span>
                <span
                  className={`font-mono-num font-extrabold ${
                    pnl.netOperatingProfit >= 0 ? 'text-[#0E7C5B]' : 'text-[#B91C1C]'
                  }`}
                >
                  {formatYER(pnl.netOperatingProfit)}
                </span>
              </div>
            </div>
            <p className="text-[11px] text-[#6B7280] leading-relaxed">
              {summary.documentedGrossMarginNote}
            </p>
          </div>

          <div className="lg:col-span-5 p-4 rounded-2xl bg-[#FAF9F6] border border-[#E2DFD7] space-y-3">
            <h3 className="text-sm font-bold text-[#121619]">
              توزيع المصروفات حسب الفئة وتقدير الزكاة
            </h3>
            {pnl.expenseByCategory.length === 0 ? (
              <div className="text-xs text-[#6B7280] py-4 text-center border border-dashed border-[#D1CEC5] rounded-xl">
                سجّل مصروفات متجرك ليظهر لك توزيعها بالنسبة والمبلغ.
              </div>
            ) : (
              <div className="space-y-2.5">
                {pnl.expenseByCategory.slice(0, 5).map((row) => (
                  <div key={row.category} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#121619] truncate">{row.category}</span>
                      <span className="font-mono-num text-[#4B5563] shrink-0">
                        {formatYER(row.amount)} ({row.sharePercent}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-[#E2DFD7] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#0E7C5B] rounded-full"
                        style={{ width: `${Math.max(2, Math.min(100, row.sharePercent))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-[#E2DFD7] space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#121619]">تقدير الزكاة السنوية (2.5%)</span>
                <span className="font-mono-num font-bold text-[#0E7C5B]">
                  {formatYER(pnl.estimatedAnnualZakat)}
                </span>
              </div>
              <div className="text-[11px] text-[#6B7280] font-mono-num">
                الوعاء: سيولة + مخزون ({formatYER(pnl.inventoryValue)}) + ذمم لنا - التزامات علينا = {formatYER(pnl.zakatableBase)}
              </div>
            </div>
          </div>
        </div>

        {/* Sector Accounting Tips */}
        <div className="p-3.5 rounded-xl bg-white border border-[#E2DFD7] text-xs text-[#4B5563] space-y-1">
          <div className="font-bold text-[#121619]">
            إرشادات محاسبية لقطاع ({sector.shortLabel})
          </div>
          {sector.accountingTips.map((tip, idx) => (
            <div key={idx}>• {tip}</div>
          ))}
        </div>

        {/* Dedicated Business ERP AI Library Card */}
        <div className="p-4 rounded-2xl bg-[#F4FBF8] border border-[#A7F3D0] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-[#065F46] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#0E7C5B]" />
                <span>المستشار المالي والمخزني الذكي (مكتبة كنز أعمال)</span>
              </h3>
              <p className="text-[11px] text-[#047857]">
                يقرأ مؤشرات المبيعات والفواتير والمخزون الحالية ليقدم توصيات عملية
                للتحصيل وإعادة التوريد.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAnalyzePerformanceAi}
              disabled={aiInsightBusy}
              className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B664B] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {aiInsightBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>
                {aiInsightBusy
                  ? 'جارٍ تحليل الأداء...'
                  : 'تحليل الأداء والمخزون بالذكاء الاصطناعي'}
              </span>
            </button>
          </div>
          {aiInsightText && (
            <div className="p-3.5 rounded-xl bg-white border border-[#D1FAE5] text-xs text-[#121619] leading-relaxed whitespace-pre-line space-y-1.5">
              {aiInsightEngine && (
                <div className="text-[11px] font-bold text-[#0E7C5B]">
                  المحرك المستخدم: {aiInsightEngine}
                </div>
              )}
              <div>{aiInsightText}</div>
            </div>
          )}
        </div>

        {/* Cashbox / Accounts snapshot + Trial Balance */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h3 className="text-xs font-bold text-[#4B5563]">
              أرصدة الصندوق والحسابات الحالية (اضغط لفتح كشف الحساب PDF)
            </h3>
            <button
              type="button"
              onClick={() =>
                setExportSpec(buildStoreTrialBalancePdfSpec(store, trialBalance))
              }
              className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#0E7C5B]/40 bg-emerald-50 hover:bg-emerald-100 text-[#0E7C5B] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>ميزان المراجعة PDF / واتساب / إرسال</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {accounts.slice(0, 8).map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() =>
                  setExportSpec(
                    buildLedgerAccountStatementPdfSpec(store, acc, accountEntries)
                  )
                }
                className="text-right p-2.5 border border-[#E2DFD7] hover:border-[#0E7C5B] rounded-xl bg-white text-xs transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1 text-[#6B7280] font-mono-num">
                  <span className="truncate">
                    {acc.code} · {acc.name}
                  </span>
                  <Printer className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                </div>
                <div className="text-sm font-bold font-mono-num text-[#121619] mt-0.5">
                  {formatYER(acc.balance)}
                </div>
              </button>
            ))}
          </div>

          {/* Trial Balance Verification Banner */}
          <div
            className={`mt-3 p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              trialBalance.isBalanced
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                : 'bg-rose-50 border-rose-200 text-rose-950'
            }`}
          >
            <div>
              <span className="font-bold">ميزان المراجعة المحاسبي: </span>
              <span>
                {trialBalance.isBalanced
                  ? `متوازن 100% (${trialBalance.entryCount} قيد مزدوج)`
                  : `يوجد فرق محاسبي بقيمة ${formatYER(trialBalance.difference)}`}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono-num font-bold">
              <span>إجمالي المدين: {formatYER(trialBalance.totalDebits)}</span>
              <span>إجمالي الدائن: {formatYER(trialBalance.totalCredits)}</span>
            </div>
          </div>
        </div>
          </div>
        )}

        {/* Daily Cash Drawer Closing (Z-Report) Sub-Tab */}
        {subTab === 'closing' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#121619]">
                  إغلاق الصندوق اليومي ومطابقة الوردية (Z-Report)
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  يقارن النقد المتوقع بالدرج (الافتتاحي + المبيعات والتحصيل النقدي - المصروفات والمرتجعات النقدية) بما تم عدّه فعلياً.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportClosingPdf}
                className="min-h-[38px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>تقرير Z (PDF / واتساب)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[#FAF9F6] border border-[#E2DFD7]">
              <div>
                <label htmlFor="closing-date" className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                  تاريخ الوردية
                </label>
                <input
                  id="closing-date"
                  type="date"
                  value={closingDate}
                  onChange={(e) => setClosingDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                />
              </div>
              <div>
                <label htmlFor="opening-float" className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                  العهدة الافتتاحية بالدرج (ر.ي)
                </label>
                <input
                  id="opening-float"
                  type="number"
                  min={0}
                  value={openingFloatInput}
                  onChange={(e) => setOpeningFloatInput(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                />
              </div>
              <div>
                <label htmlFor="actual-cash" className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                  المبلغ الفعلي المعدود في الصندوق (ر.ي)
                </label>
                <input
                  id="actual-cash"
                  type="number"
                  min={0}
                  value={actualCashInput}
                  onChange={(e) => setActualCashInput(e.target.value)}
                  placeholder={`المتوقع: ${cashClosing.expectedCashInDrawer}`}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-white border border-[#E2DFD7]">
                <div className="text-xs text-[#6B7280]">مبيعات اليوم ({cashClosing.salesInvoiceCount} فاتورة)</div>
                <div className="text-base font-bold font-mono-num text-[#121619] mt-1">
                  {formatYER(cashClosing.grossSalesTotal)}
                </div>
                <div className="text-[11px] text-[#6B7280] font-mono-num mt-0.5">
                  محافظ: {formatYER(cashClosing.walletSalesCollected)} · آجل: {formatYER(cashClosing.creditSalesCreated)}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-white border border-[#E2DFD7]">
                <div className="text-xs text-[#6B7280]">داخل للصندوق (نقدي)</div>
                <div className="text-base font-bold font-mono-num text-[#0E7C5B] mt-1">
                  +{formatYER(cashClosing.cashSalesCollected + cashClosing.cashDebtCollections)}
                </div>
                <div className="text-[11px] text-[#6B7280] font-mono-num mt-0.5">
                  تحصيل ديون نقدي: {formatYER(cashClosing.cashDebtCollections)}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-white border border-[#E2DFD7]">
                <div className="text-xs text-[#6B7280]">خارج من الصندوق (نقدي)</div>
                <div className="text-base font-bold font-mono-num text-[#B91C1C] mt-1">
                  -{formatYER(cashClosing.cashExpensesTotal + cashClosing.cashReturnsTotal + cashClosing.purchasePaidCash)}
                </div>
                <div className="text-[11px] text-[#6B7280] font-mono-num mt-0.5">
                  مصروف: {formatYER(cashClosing.cashExpensesTotal)} · مرتجع: {formatYER(cashClosing.cashReturnsTotal)}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0]">
                <div className="text-xs text-[#065F46]">المبلغ المتوقع داخل الدرج</div>
                <div className="text-base font-extrabold font-mono-num text-[#0E7C5B] mt-1">
                  {formatYER(cashClosing.expectedCashInDrawer)}
                </div>
                <div className="text-[11px] text-[#047857] font-mono-num mt-0.5">
                  طلبات المنصة: {formatYER(cashClosing.platformNetToday)}
                </div>
              </div>
            </div>

            {actualCashInput.trim() !== '' && (
              <div
                className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-sm font-bold ${
                  cashClosing.varianceStatus === 'balanced'
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                    : cashClosing.varianceStatus === 'over'
                      ? 'bg-sky-50 border-sky-200 text-sky-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <span>
                  {cashClosing.varianceStatus === 'balanced'
                    ? 'نتيجة الجرد: الصندوق متطابق تماماً بدون عجز أو زيادة.'
                    : cashClosing.varianceStatus === 'over'
                      ? 'نتيجة الجرد: توجد زيادة نقدية في الصندوق.'
                      : 'نتيجة الجرد: يوجد عجز نقدي في الصندوق — يرجى مراجعة الفواتير والمصروفات.'}
                </span>
                <span className="font-mono-num">
                  {cashClosing.variance > 0 ? '+' : ''}
                  {formatYER(cashClosing.variance)}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Top-Selling Products & Debt Aging Sub-Tab */}
        {subTab === 'analytics' && (
          <div className="space-y-5">
            {/* Top Products Table */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-[#121619]">
                الأصناف الأكثر مبيعاً وربحية
              </h3>
              {topProducts.length === 0 ? (
                <div className="text-xs text-[#6B7280] py-8 text-center border border-dashed border-[#D1CEC5] rounded-xl">
                  لا توجد مبيعات كافية في هذه الفترة لعرض الأصناف الأكثر مبيعاً.
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#E2DFD7] rounded-2xl">
                  <table className="w-full text-xs text-right">
                    <thead className="bg-[#FAF9F6] text-[#4B5563] border-b border-[#E2DFD7]">
                      <tr>
                        <th className="py-2.5 px-3 font-bold">#</th>
                        <th className="py-2.5 px-3 font-bold">الصنف</th>
                        <th className="py-2.5 px-3 font-bold">الكمية المباعة</th>
                        <th className="py-2.5 px-3 font-bold">إجمالي المبيعات</th>
                        <th className="py-2.5 px-3 font-bold">الربح التقديري</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2DFD7]">
                      {topProducts.map((row, idx) => (
                        <tr key={`${row.productId}-${idx}`} className="bg-white">
                          <td className="py-2.5 px-3 font-mono-num text-[#6B7280]">{idx + 1}</td>
                          <td className="py-2.5 px-3 font-semibold text-[#121619]">{row.title}</td>
                          <td className="py-2.5 px-3 font-mono-num">
                            {row.qtySold} {row.unitName}
                          </td>
                          <td className="py-2.5 px-3 font-mono-num font-bold text-[#121619]">
                            {formatYER(row.revenue)}
                          </td>
                          <td className="py-2.5 px-3 font-mono-num font-semibold text-[#0E7C5B]">
                            {row.estimatedProfit !== null ? formatYER(row.estimatedProfit) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Debt Aging Buckets */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E2DFD7] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#121619]">أعمار ديون العملاء (لنا)</h4>
                  {aging.overdueReceivableCount > 0 && (
                    <span className="text-[11px] font-bold text-rose-700 font-mono-num">
                      {aging.overdueReceivableCount} فاتورة فوق 30 يوماً
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  {aging.receivableBuckets.map((b) => (
                    <div key={b.id} className="p-2.5 rounded-xl bg-white border border-[#E2DFD7]">
                      <div className="text-[11px] text-[#6B7280]">{b.label}</div>
                      <div className="font-mono-num font-bold text-[#121619] mt-0.5">
                        {formatYER(b.amount)}
                      </div>
                      <div className="text-[10px] text-[#6B7280] font-mono-num">
                        {b.count} فاتورة
                      </div>
                    </div>
                  ))}
                </div>
                {aging.topDebtors.length > 0 && (
                  <div className="divide-y divide-[#E2DFD7] text-xs pt-1">
                    {aging.topDebtors.map((d) => (
                      <div key={d.id} className="py-2 flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#121619] truncate">
                          {d.name} {d.phone ? `· ${d.phone}` : ''}
                        </span>
                        <span className="font-mono-num font-bold text-[#0E7C5B] shrink-0">
                          {formatYER(d.balance)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E2DFD7] space-y-3">
                <h4 className="text-sm font-bold text-[#121619]">أعمار مستحقات الموردين (علينا)</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  {aging.payableBuckets.map((b) => (
                    <div key={b.id} className="p-2.5 rounded-xl bg-white border border-[#E2DFD7]">
                      <div className="text-[11px] text-[#6B7280]">{b.label}</div>
                      <div className="font-mono-num font-bold text-[#121619] mt-0.5">
                        {formatYER(b.amount)}
                      </div>
                      <div className="text-[10px] text-[#6B7280] font-mono-num">
                        {b.count} فاتورة
                      </div>
                    </div>
                  ))}
                </div>
                {aging.topCreditors.length > 0 && (
                  <div className="divide-y divide-[#E2DFD7] text-xs pt-1">
                    {aging.topCreditors.map((c) => (
                      <div key={c.id} className="py-2 flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#121619] truncate">
                          {c.name} {c.phone ? `· ${c.phone}` : ''}
                        </span>
                        <span className="font-mono-num font-bold text-amber-800 shrink-0">
                          {formatYER(c.balance)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Expenses Sub-Tab */}
        {subTab === 'expenses' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#121619] flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#0E7C5B]" />
                <span>سجل المصروفات التشغيلية ({expenses.length})</span>
              </h3>
              {canAddExpense && (
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(true)}
                  className="min-h-[40px] px-4 rounded-xl bg-[#121619] hover:bg-[#272D33] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>تسجيل مصروف تشغيلي</span>
                </button>
              )}
            </div>

            <div className="space-y-2 max-h-[420px] overflow-y-auto">
              {expenses.length === 0 ? (
                <div className="text-xs text-[#6B7280] py-8 text-center border border-dashed border-[#D1CEC5] rounded-xl">
                  لا توجد مصروفات مسجلة في هذه الفترة.
                </div>
              ) : (
                expenses.map((ex) => (
                  <div
                    key={ex.id}
                    className="p-3 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#121619]">{ex.title}</div>
                      <div className="text-[#6B7280]">
                        {ex.category} · {ex.expenseDate} · {ex.createdByName}
                      </div>
                    </div>
                    <span className="font-mono-num font-bold text-[#B91C1C]">
                      -{formatYER(ex.amount)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Audit Trail Sub-Tab */}
        {subTab === 'audit' && (
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-[#121619] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0E7C5B]" />
              <span>سجل التدقيق المالي والتشغيلي غير القابل للحذف</span>
            </h3>
            <div className="space-y-1.5 max-h-[440px] overflow-y-auto text-xs">
              {auditLogs.length === 0 ? (
                <div className="text-[#6B7280] py-8 text-center">لا توجد قيود تدقيقية بعد.</div>
              ) : (
                auditLogs.slice(0, 60).map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 border-b border-[#E2DFD7] last:border-b-0 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-semibold text-[#121619]">{log.summary}</span>
                      <span className="text-[#6B7280] mr-2">
                        ({log.actorName} · {log.entityType})
                      </span>
                    </div>
                    <span className="font-mono-num text-[11px] text-[#6B7280]">
                      {new Date(log.createdAt).toLocaleString('ar-YE')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add Expense Modal */}
      {showExpenseModal && canAddExpense && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تسجيل مصروف تشغيلي جديد"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowExpenseModal(false);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleAddExpense}
            className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
              <h3 className="text-sm font-bold text-[#121619] flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#0E7C5B]" />
                <span>تسجيل مصروف تشغيلي جديد</span>
              </h3>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={() => setShowExpenseModal(false)}
                className="w-9 h-9 rounded-xl border border-[#E2DFD7] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">
                فئة المصروف (مخصصة لقطاع: {sector.shortLabel})
              </label>
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white"
              >
                {sector.expenseCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              required
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="بيان المصروف *"
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-xl"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="number"
                min={1}
                required
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="المبلغ (ر.ي)"
                className="min-h-[42px] px-3 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
              />
              <select
                value={expMethod}
                onChange={(e) => setExpMethod(e.target.value as WalletProvider)}
                className="min-h-[42px] px-2 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white"
              >
                <option value="cod">من الصندوق النقدي</option>
                <option value="jaib">{WALLET_LABELS.jaib}</option>
                <option value="onecash">{WALLET_LABELS.onecash}</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2DFD7]">
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                className="min-h-[42px] px-4 rounded-xl border border-[#D1CEC5] text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingExp}
                className="min-h-[42px] px-5 bg-[#121619] text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{savingExp ? 'جاري التسجيل...' : 'ترحيل المصروف'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <DocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />
    </div>
  );
};
