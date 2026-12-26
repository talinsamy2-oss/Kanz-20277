import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  FileDown,
  FileText,
  Layers,
  Plus,
  Printer,
  RotateCcw,
  ScanBarcode,
  Search,
  Trash2,
  User,
  Wallet,
  X,
} from 'lucide-react';
import type {
  BusinessInvoice,
  WalletProvider,
} from '../../types/platform';
import {
  calculateBusinessInvoiceTotals,
  generateOperationId,
  hasStorePermission,
  resolveProductUnit,
} from '../../utils/businessEngine';
import { WALLET_LABELS, formatYER } from '../../utils/commissionEngine';
import { normalizeBarcode } from '../../utils/catalogBarcode';
import {
  buildBusinessInvoicePdfSpec,
  buildInvoicesRegistryPdfSpec,
  type PdfDocumentSpec,
} from '../../utils/pdfExport';
import { BarcodeCameraModal } from '../BarcodeCameraModal';
import { DocumentExportModal } from './DocumentExportModal';
import type { BusinessCommonProps } from './businessTypes';

interface DraftLine {
  productId: string;
  isCustomItem?: boolean;
  customTitle?: string;
  unitName: string;
  qty: number;
  unitPriceOverride?: number;
  discount: number;
}

interface InvoiceDraftSession {
  id: string;
  title: string;
  composeType: 'sale' | 'purchase';
  contactId: string;
  contactName: string;
  contactPhone: string;
  warehouseId?: string;
  itemQuickQuery: string;
  barcodeQuickInput: string;
  lines: DraftLine[];
  invoiceDiscount: string;
  paymentMethod: WalletProvider;
  paidAmount: string;
  dueDate: string;
  notes: string;
}

interface InvoicesPanelProps extends BusinessCommonProps {
  initialComposeType?: 'sale' | 'purchase' | null;
}

const STATUS_LABELS: Record<BusinessInvoice['status'], string> = {
  paid: 'مدفوعة',
  partial: 'مدفوعة جزئياً',
  credit: 'آجلة',
  returned: 'مرتجعة',
  cancelled: 'ملغاة',
};

const TYPE_LABELS: Record<BusinessInvoice['invoiceType'], string> = {
  sale: 'فاتورة بيع',
  purchase: 'فاتورة شراء',
  credit_note: 'إشعار دائن / مرتجع بيع',
  return_purchase: 'مرتجع مشتريات',
};

export const InvoicesPanel: React.FC<InvoicesPanelProps> = ({
  workspace,
  isOnline,
  initialComposeType,
  onRefresh,
  onApiRequest,
  onQueueOffline,
  onSuccessToast,
  onErrorToast,
}) => {
  const { store, products, contacts, invoices, storeRole, permissions } = workspace;
  const memberAccess = useMemo(
    () => ({
      storeRole: storeRole === 'platform_admin' ? ('owner' as const) : storeRole,
      permissions,
      active: true,
    }),
    [storeRole, permissions]
  );

  const canSale = hasStorePermission(memberAccess, 'manage_sales_invoices');
  const canPurchase = hasStorePermission(memberAccess, 'manage_purchase_invoices');
  const canReturn = hasStorePermission(memberAccess, 'return_credit_note');

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | BusinessInvoice['invoiceType']>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | BusinessInvoice['status']>('all');

  const catalogProducts = useMemo(() => products, [products]);

  const makeDefaultLine = (type: 'sale' | 'purchase'): DraftLine => {
    const first = catalogProducts[0];
    if (first) {
      return {
        productId: first.id,
        isCustomItem: false,
        unitName: first.baseUnit || first.unitLabel || 'قطعة',
        qty: 1,
        discount: 0,
      };
    }
    return {
      productId: `custom-${Date.now()}`,
      isCustomItem: true,
      customTitle: '',
      unitName: type === 'sale' ? 'قطعة' : 'بند',
      qty: 1,
      unitPriceOverride: 0,
      discount: 0,
    };
  };

  const createNewSession = (type: 'sale' | 'purchase', indexNum: number): InvoiceDraftSession => ({
    id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: `${type === 'sale' ? 'فاتورة بيع' : 'فاتورة شراء'} #${indexNum}`,
    composeType: type,
    contactId: '',
    contactName: type === 'sale' ? 'عميل نقدي عابر' : 'مورد عام',
    contactPhone: '',
    warehouseId: store.id,
    itemQuickQuery: '',
    barcodeQuickInput: '',
    lines: [makeDefaultLine(type)],
    invoiceDiscount: '0',
    paymentMethod: 'cod',
    paidAmount: '0',
    dueDate: '',
    notes: '',
  });

  const [sessions, setSessions] = useState<InvoiceDraftSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [composeModalOpen, setComposeModalOpen] = useState(false);
  const [scannerSessionId, setScannerSessionId] = useState<string | null>(null);

  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);
  const [paymentModalInv, setPaymentModalInv] = useState<BusinessInvoice | null>(null);
  const [payInstallmentAmt, setPayInstallmentAmt] = useState('');
  const [payInstallmentMethod, setPayInstallmentMethod] = useState<WalletProvider>('cod');
  const [payReferenceCode, setPayReferenceCode] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payingSaving, setPayingSaving] = useState(false);

  const [returnTargetInv, setReturnTargetInv] = useState<BusinessInvoice | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [returningSaving, setReturningSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialComposeType) {
      const sess = createNewSession(initialComposeType, 1);
      setSessions([sess]);
      setActiveSessionId(sess.id);
      setComposeModalOpen(true);
    }
  }, [initialComposeType]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || sessions[0],
    [sessions, activeSessionId]
  );

  const openComposeTab = (type: 'sale' | 'purchase') => {
    const newSess = createNewSession(type, sessions.length + 1);
    setSessions((prev) => [...prev, newSess]);
    setActiveSessionId(newSess.id);
    setComposeModalOpen(true);
  };

  const closeSessionTab = (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const remaining = sessions.filter((s) => s.id !== sessionId);
    if (remaining.length === 0) {
      setComposeModalOpen(false);
      setSessions([]);
      setActiveSessionId('');
    } else {
      setSessions(remaining);
      if (activeSessionId === sessionId) {
        setActiveSessionId(remaining[remaining.length - 1].id);
      }
    }
  };

  const updateActiveSession = (patch: Partial<InvoiceDraftSession>) => {
    if (!activeSessionId) return;
    setSessions((prev) =>
      prev.map((s) => (s.id === activeSessionId ? { ...s, ...patch } : s))
    );
  };

  const handleBarcodeQuickScan = (rawCode: string, targetSessionId?: string) => {
    const clean = normalizeBarcode(rawCode);
    if (!clean) return;
    const sessId = targetSessionId || activeSessionId;
    const session = sessions.find((s) => s.id === sessId);
    if (!session) return;

    const matchedProd = catalogProducts.find(
      (p) =>
        normalizeBarcode(p.barcode) === clean ||
        (p.unitConversions || []).some((u) => normalizeBarcode(u.barcode) === clean)
    );

    if (!matchedProd) {
      onErrorToast(`لم يُعثر على صنف في مخزون المتجر بالباركود (${clean}).`);
      return;
    }

    const matchedConv = (matchedProd.unitConversions || []).find(
      (u) => normalizeBarcode(u.barcode) === clean
    );
    const unitName = matchedConv?.unitName || matchedProd.baseUnit || matchedProd.unitLabel || 'قطعة';

    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== sessId) return s;
        const existingIdx = s.lines.findIndex(
          (l) => !l.isCustomItem && l.productId === matchedProd.id && l.unitName === unitName
        );
        if (existingIdx >= 0) {
          const nextLines = [...s.lines];
          nextLines[existingIdx] = {
            ...nextLines[existingIdx],
            qty: nextLines[existingIdx].qty + 1,
          };
          return { ...s, lines: nextLines, barcodeQuickInput: '' };
        }
        return {
          ...s,
          barcodeQuickInput: '',
          lines: [
            ...s.lines,
            {
              productId: matchedProd.id,
              isCustomItem: false,
              unitName,
              qty: 1,
              discount: 0,
            },
          ],
        };
      })
    );
    onSuccessToast(`تمت إضافة ${matchedProd.title} (${unitName}) للفاتورة بنجاح.`);
  };

  const activeDraftTotals = useMemo(() => {
    if (!activeSession) return { subtotal: 0, discountTotal: 0, taxAmount: 0, extraFee: 0, grandTotal: 0, dueAmount: 0 };
    const mapped = activeSession.lines
      .map((l) => {
        if (l.isCustomItem) {
          return {
            productId: l.productId,
            title: (l.customTitle || 'بند حر').trim() || 'بند حر',
            isCustomItem: true,
            unitName: l.unitName.trim() || 'بند',
            conversionFactor: 1,
            qty: Math.max(1, Math.round(Number(l.qty) || 1)),
            unitPrice: Math.max(0, Math.round(Number(l.unitPriceOverride) || 0)),
            discount: Math.max(0, Math.round(Number(l.discount) || 0)),
          };
        }
        const p = catalogProducts.find((prod) => prod.id === l.productId);
        if (!p) return null;
        const unitInfo = resolveProductUnit(p, l.unitName);
        const fallbackPrice =
          activeSession.composeType === 'purchase'
            ? unitInfo.purchasePrice || unitInfo.salePrice
            : unitInfo.salePrice;
        return {
          productId: p.id,
          title: p.title,
          isCustomItem: false,
          unitName: unitInfo.unitName,
          conversionFactor: unitInfo.factorToBase,
          qty: Math.max(1, Math.round(Number(l.qty) || 1)),
          unitPrice:
            activeSession.composeType === 'purchase' && l.unitPriceOverride !== undefined
              ? Math.max(0, Math.round(Number(l.unitPriceOverride) || 0))
              : fallbackPrice,
          discount: Math.max(0, Math.round(Number(l.discount) || 0)),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return calculateBusinessInvoiceTotals({
      items: mapped,
      invoiceDiscount: Math.max(0, Math.round(Number(activeSession.invoiceDiscount) || 0)),
      taxRateBps: store.businessSettings?.taxRateBps ?? 0,
      extraFee: store.businessSettings?.defaultInvoiceFee ?? 0,
      paidAmount: Number(activeSession.paidAmount) || 0,
    });
  }, [activeSession, catalogProducts, store.businessSettings]);

  const filteredContacts = useMemo(() => {
    if (!activeSession) return contacts;
    const wanted = activeSession.composeType === 'sale' ? 'customer' : 'supplier';
    return contacts.filter(
      (c) => c.active && (c.contactType === wanted || c.contactType === 'both')
    );
  }, [contacts, activeSession]);

  const selectedContact = useMemo(
    () => filteredContacts.find((c) => c.id === activeSession?.contactId),
    [filteredContacts, activeSession?.contactId]
  );

  const exceedsCreditLimit = useMemo(() => {
    if (!activeSession || activeSession.composeType !== 'sale' || !selectedContact?.creditLimit) return false;
    return selectedContact.receivableBalance + activeDraftTotals.dueAmount > selectedContact.creditLimit;
  }, [activeSession, selectedContact, activeDraftTotals.dueAmount]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (filterType !== 'all' && inv.invoiceType !== filterType) return false;
      if (filterStatus !== 'all' && inv.status !== filterStatus) return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.contactName.toLowerCase().includes(q) ||
        (inv.contactPhone || '').toLowerCase().includes(q)
      );
    });
  }, [invoices, filterType, filterStatus, searchQuery]);

  const handleSubmitActiveInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession) return;
    if (activeSession.lines.length === 0) {
      onErrorToast('أضف بنداً أو صنفاً واحداً على الأقل للفاتورة.');
      return;
    }
    for (let i = 0; i < activeSession.lines.length; i += 1) {
      const l = activeSession.lines[i];
      if (l.isCustomItem) {
        if (!l.customTitle || !l.customTitle.trim()) {
          onErrorToast(`يرجى كتابة اسم البند الحر في السطر رقم ${i + 1}.`);
          return;
        }
      } else if (!catalogProducts.some((p) => p.id === l.productId)) {
        onErrorToast(`السطر رقم ${i + 1} غير مرتبط بصنف صالح.`);
        return;
      }
    }

    const payload = {
      invoiceType: activeSession.composeType,
      contactId: activeSession.contactId || undefined,
      contactName:
        selectedContact?.name ||
        activeSession.contactName.trim() ||
        (activeSession.composeType === 'sale' ? 'عميل' : 'مورد'),
      contactPhone: selectedContact?.phone || activeSession.contactPhone.trim() || undefined,
      items: activeSession.lines.map((l) =>
        l.isCustomItem
          ? {
              productId: l.productId,
              isCustomItem: true,
              title: (l.customTitle || '').trim(),
              unitName: l.unitName.trim() || 'بند',
              qty: Math.max(1, Math.round(Number(l.qty) || 1)),
              unitPrice: Math.max(0, Math.round(Number(l.unitPriceOverride) || 0)),
              discount: Math.max(0, Math.round(Number(l.discount) || 0)),
            }
          : {
              productId: l.productId,
              unitName: l.unitName,
              qty: Math.max(1, Math.round(Number(l.qty) || 1)),
              ...(activeSession.composeType === 'purchase' && l.unitPriceOverride !== undefined
                ? { unitPrice: Math.max(0, Math.round(l.unitPriceOverride)) }
                : {}),
              discount: Math.max(0, Math.round(Number(l.discount) || 0)),
            }
      ),
      invoiceDiscount: Math.max(0, Math.round(Number(activeSession.invoiceDiscount) || 0)),
      paidAmount: Math.max(0, Math.round(Number(activeSession.paidAmount) || 0)),
      paymentMethod: activeSession.paymentMethod,
      dueDate: activeSession.dueDate || undefined,
      notes: activeSession.notes.trim() || undefined,
      operationId: generateOperationId('inv'),
    };

    if (!isOnline) {
      onQueueOffline(
        store.id,
        'invoice',
        `/api/business/${store.id}/invoices`,
        payload,
        `${activeSession.composeType === 'sale' ? 'فاتورة بيع' : 'فاتورة شراء'} (${formatYER(activeDraftTotals.grandTotal)})`
      );
      // Close active session tab
      const remaining = sessions.filter((s) => s.id !== activeSession.id);
      setSessions(remaining);
      if (remaining.length === 0) setComposeModalOpen(false);
      else setActiveSessionId(remaining[remaining.length - 1].id);
      return;
    }

    setSubmitting(true);
    try {
      const res = await onApiRequest<{ invoice: BusinessInvoice }>(
        `/api/business/${store.id}/invoices`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      onSuccessToast(`تم إصدار ${res.invoice.invoiceNumber} بنجاح.`);
      setExportSpec(buildBusinessInvoicePdfSpec(res.invoice, store));

      const remaining = sessions.filter((s) => s.id !== activeSession.id);
      setSessions(remaining);
      if (remaining.length === 0) setComposeModalOpen(false);
      else setActiveSessionId(remaining[remaining.length - 1].id);

      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر إصدار الفاتورة.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalInv) return;
    const amt = Math.round(Number(payInstallmentAmt) || 0);
    if (amt <= 0) {
      onErrorToast('أدخل مبلغ السداد الصحيح.');
      return;
    }
    setPayingSaving(true);
    try {
      await onApiRequest(
        `/api/business/${store.id}/invoices/${paymentModalInv.id}/payments`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount: amt,
            paymentMethod: payInstallmentMethod,
            referenceCode: payReferenceCode.trim() || undefined,
            note: payNote.trim() || undefined,
          }),
        }
      );
      onSuccessToast('تم تسجيل الدفعة وتحديث رصيد الفاتورة بنجاح.');
      setPaymentModalInv(null);
      setPayInstallmentAmt('');
      setPayReferenceCode('');
      setPayNote('');
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر تسجيل الدفعة.');
    } finally {
      setPayingSaving(false);
    }
  };

  const handleConfirmReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTargetInv) return;
    setReturningSaving(true);
    try {
      const res = await onApiRequest<{ creditNote: BusinessInvoice }>(
        `/api/business/${store.id}/invoices/${returnTargetInv.id}/return`,
        {
          method: 'POST',
          body: JSON.stringify({
            reason:
              returnReason.trim() ||
              `مرتجع مرتبط بالفاتورة ${returnTargetInv.invoiceNumber}`,
          }),
        }
      );
      onSuccessToast(`تم إنشاء ${res.creditNote.invoiceNumber} وإرجاع كميات الأصناف للمخزون.`);
      setReturnTargetInv(null);
      setReturnReason('');
      setExportSpec(buildBusinessInvoicePdfSpec(res.creditNote, store));
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر إصدار الإشعار الدائن.');
    } finally {
      setReturningSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Registry Panel Header */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#121619] flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#0E7C5B]" />
              <span>إدارة فواتير المبيعات والمشتريات الذرية</span>
            </h2>
            <p className="text-xs text-[#4B5563]">
              نظام الفوترة المعتمد مع دعم قراءة الباركود، فتح عدة فواتير متزامنة، وتسجيل السداد والمرتجعات.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                setExportSpec(
                  buildInvoicesRegistryPdfSpec(
                    store,
                    filteredInvoices,
                    `${filterType === 'all' ? 'الكل' : TYPE_LABELS[filterType]} / ${filterStatus === 'all' ? 'كل الحالات' : STATUS_LABELS[filterStatus]}`
                  )
                )
              }
              className="min-h-[44px] px-3.5 py-2 border border-[#D1CEC5] bg-white text-[#121619] text-xs sm:text-sm font-semibold rounded-xl hover:bg-[#FAF9F6] flex items-center gap-1.5 cursor-pointer"
            >
              <FileDown className="w-4 h-4 text-[#0E7C5B]" />
              <span>كشف الفواتير PDF / واتساب</span>
            </button>
            {canSale && (
              <button
                type="button"
                onClick={() => {
                  if (!composeModalOpen) setComposeModalOpen(true);
                  openComposeTab('sale');
                }}
                className="min-h-[44px] px-4 py-2 bg-[#0E7C5B] text-white text-xs sm:text-sm font-semibold rounded-xl hover:bg-[#0B6449] flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ فاتورة بيع جديدة</span>
              </button>
            )}
            {canPurchase && (
              <button
                type="button"
                onClick={() => {
                  if (!composeModalOpen) setComposeModalOpen(true);
                  openComposeTab('purchase');
                }}
                className="min-h-[44px] px-4 py-2 bg-[#121619] text-white text-xs sm:text-sm font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ فاتورة شراء جديدة</span>
              </button>
            )}
            {sessions.length > 0 && !composeModalOpen && (
              <button
                type="button"
                onClick={() => setComposeModalOpen(true)}
                className="min-h-[44px] px-4 py-2 bg-amber-600 text-white text-xs sm:text-sm font-bold rounded-xl hover:bg-amber-700 flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Layers className="w-4 h-4" />
                <span>استكمال الفواتير المفتوحة ({sessions.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث برقم الفاتورة أو اسم العميل/المورد أو رقم الجوال..."
              aria-label="بحث في الفواتير"
              className="w-full min-h-[40px] pr-9 pl-3 py-1.5 text-xs border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
            />
          </div>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as typeof filterType)}
            className="min-h-[40px] px-3 py-1.5 text-xs border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
          >
            <option value="all">جميع أنواع الفواتير</option>
            <option value="sale">فواتير البيع</option>
            <option value="purchase">فواتير الشراء</option>
            <option value="credit_note">إشعارات دائنة / مرتجعات</option>
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
            className="min-h-[40px] px-3 py-1.5 text-xs border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
          >
            <option value="all">جميع الحالات</option>
            <option value="paid">مدفوعة</option>
            <option value="partial">جزئية</option>
            <option value="credit">آجلة</option>
            <option value="returned">مرتجعة</option>
          </select>
        </div>

        {/* Registry Table */}
        <div className="overflow-x-auto border border-[#E2DFD7] rounded-xl">
          <table className="w-full text-right text-xs sm:text-sm">
            <thead className="bg-[#FAF9F6] text-[#4B5563] border-b border-[#E2DFD7]">
              <tr>
                <th className="py-3 px-3 font-semibold">الرقم التسلسلي</th>
                <th className="py-3 px-3 font-semibold">النوع / الطرف</th>
                <th className="py-3 px-3 font-semibold">الإجمالي</th>
                <th className="py-3 px-3 font-semibold">المدفوع / المتبقي</th>
                <th className="py-3 px-3 font-semibold">الحالة</th>
                <th className="py-3 px-3 font-semibold">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2DFD7] bg-white">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#6B7280]">
                    لا توجد فواتير مطابقة لمعايير البحث.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 px-3 font-mono-num font-bold text-[#121619]">
                      <div>{inv.invoiceNumber}</div>
                      <div className="text-[11px] font-normal text-[#6B7280]">
                        {new Date(inv.createdAt).toLocaleDateString('ar-YE')}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-[#121619]">{inv.contactName}</div>
                      <div className="text-xs text-[#6B7280]">
                        {TYPE_LABELS[inv.invoiceType]}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono-num font-bold text-[#121619]">
                      {formatYER(inv.grandTotal)}
                    </td>
                    <td className="py-3 px-3 font-mono-num text-xs">
                      <div className="text-[#0E7C5B]">
                        مدفوع: {formatYER(inv.paidAmount)}
                      </div>
                      {inv.dueAmount > 0 && (
                        <div className="text-[#B91C1C]">
                          متبقي: {formatYER(inv.dueAmount)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs font-semibold">
                      {STATUS_LABELS[inv.status]}
                      {inv.dueDate && inv.dueAmount > 0 && (
                        <div className="text-[11px] font-mono-num text-[#6B7280]">
                          استحقاق: {inv.dueDate}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setExportSpec(buildBusinessInvoicePdfSpec(inv, store))
                          }
                          className="px-2.5 py-1.5 border border-[#D1CEC5] rounded-lg text-xs font-semibold hover:bg-[#F7F6F2] flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#0E7C5B]" />
                          <span>PDF / طباعة / واتساب</span>
                        </button>
                        {inv.dueAmount > 0 &&
                          inv.status !== 'returned' &&
                          inv.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentModalInv(inv);
                                setPayInstallmentAmt(String(inv.dueAmount));
                                setPayReferenceCode('');
                                setPayNote('');
                              }}
                              className="px-2.5 py-1.5 bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] rounded-lg text-xs font-semibold cursor-pointer"
                            >
                              تحصيل / سداد
                            </button>
                          )}
                        {canReturn &&
                          (inv.invoiceType === 'sale' || inv.invoiceType === 'purchase') &&
                          inv.status !== 'returned' &&
                          inv.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReturnTargetInv(inv);
                                setReturnReason('');
                              }}
                              className="px-2.5 py-1.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>مرتجع</span>
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Advanced Multi-Tab Compose Invoice Modal (Inspired by ERP / Reference Image) */}
      {composeModalOpen && sessions.length > 0 && activeSession && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="نافذة فواتير البيع والشراء المطورة"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
        >
          <div className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-5xl max-h-[94dvh] flex flex-col shadow-2xl overflow-hidden my-auto">
            
            {/* Top Green ERP Header / Tab Bar */}
            <div className="bg-[#0E7C5B] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 overflow-x-auto max-w-full">
                <Layers className="w-5 h-5 text-white shrink-0" />
                <span className="font-bold text-sm shrink-0">الفواتير المفتوحة:</span>
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {sessions.map((sess) => {
                    const isActive = sess.id === activeSessionId;
                    return (
                      <div
                        key={sess.id}
                        onClick={() => setActiveSessionId(sess.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
                          isActive
                            ? 'bg-white text-[#0E7C5B] shadow-md'
                            : 'bg-emerald-900/60 text-white hover:bg-emerald-800'
                        }`}
                      >
                        <span>{sess.title}</span>
                        <button
                          type="button"
                          onClick={(e) => closeSessionTab(sess.id, e)}
                          aria-label="إغلاق التبويب"
                          className="hover:bg-black/10 rounded p-0.5 text-current cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {canSale && (
                  <button
                    type="button"
                    onClick={() => openComposeTab('sale')}
                    className="px-2.5 py-1 bg-white/20 hover:bg-white/30 text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>فاتورة بيع</span>
                  </button>
                )}
                {canPurchase && (
                  <button
                    type="button"
                    onClick={() => openComposeTab('purchase')}
                    className="px-2.5 py-1 bg-white/20 hover:bg-white/30 text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>فاتورة شراء</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setComposeModalOpen(false)}
                  aria-label="إغلاق النافذة"
                  className="p-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Main Modal Body */}
            <form
              onSubmit={handleSubmitActiveInvoice}
              className="p-5 sm:p-6 flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-5 bg-white"
            >
              {/* Section 1: Party & Warehouse */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#4B5563] mb-1.5 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-[#0E7C5B]" />
                      <span>المخزن / الفرع</span>
                    </label>
                    <select
                      value={activeSession.warehouseId || store.id}
                      onChange={(e) => updateActiveSession({ warehouseId: e.target.value })}
                      className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                    >
                      <option value={store.id}>{store.name || 'المتجر'} (المخزن الرئيسي)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#4B5563] mb-1.5 flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-[#0E7C5B]" />
                      <span>{activeSession.composeType === 'sale' ? 'حساب العميل' : 'حساب المورد'}</span>
                    </label>
                    <select
                      value={activeSession.contactId}
                      onChange={(e) => {
                        const cId = e.target.value;
                        const found = filteredContacts.find((c) => c.id === cId);
                        updateActiveSession({
                          contactId: cId,
                          contactName: found ? found.name : activeSession.composeType === 'sale' ? 'عميل نقدي عابر' : 'مورد عام',
                          contactPhone: found?.phone || '',
                        });
                      }}
                      className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                    >
                      <option value="">{activeSession.composeType === 'sale' ? 'عميل نقدي عابر' : 'مورد عام / إدخال يدوي'}</option>
                      {filteredContacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.phone || 'بدون هاتف'})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {!activeSession.contactId && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                        اسم الطرف (يدوي)
                      </label>
                      <input
                        type="text"
                        value={activeSession.contactName}
                        onChange={(e) => updateActiveSession({ contactName: e.target.value })}
                        className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                        رقم الواتساب / الهاتف
                      </label>
                      <input
                        type="tel"
                        value={activeSession.contactPhone}
                        onChange={(e) => updateActiveSession({ contactPhone: e.target.value })}
                        placeholder="77xxxxxxx"
                        className="w-full min-h-[44px] px-3 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                      />
                    </div>
                  </div>
                )}

                {exceedsCreditLimit && selectedContact && (
                  <div
                    role="alert"
                    className="p-3 bg-amber-50 border border-amber-300 text-amber-900 rounded-xl text-xs flex items-center gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
                    <span>
                      تنبيه سقف الائتمان: الرصيد الآجل الحالي ({formatYER(selectedContact.receivableBalance)}) مع الفاتورة الحالية يتجاوز الحد ({formatYER(selectedContact.creditLimit || 0)}).
                    </span>
                  </div>
                )}
              </div>

              {/* Section 2: Quick Barcode Entry & Items Table */}
              <div className="border-t border-[#E2DFD7] pt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex-1 min-w-[260px] flex flex-wrap sm:flex-nowrap gap-2">
                    <button
                      type="button"
                      onClick={() => setScannerSessionId(activeSession.id)}
                      className="min-h-[44px] px-4 bg-[#0E7C5B] text-white text-xs sm:text-sm font-bold rounded-xl hover:bg-[#0B6449] flex items-center justify-center gap-2 cursor-pointer shrink-0 shadow-xs"
                    >
                      <Camera className="w-4 h-4" />
                      <span>مسح بالكاميرا</span>
                    </button>
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={activeSession.barcodeQuickInput}
                        onChange={(e) => updateActiveSession({ barcodeQuickInput: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleBarcodeQuickScan(activeSession.barcodeQuickInput);
                          }
                        }}
                        placeholder="امسح الباركود أو أدخل الرقم واضغط Enter للإضافة..."
                        className="w-full min-h-[44px] pr-9 pl-3 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleBarcodeQuickScan(activeSession.barcodeQuickInput)}
                      className="min-h-[44px] px-4 bg-[#121619] text-white text-xs font-bold rounded-xl cursor-pointer shrink-0"
                    >
                      إضافة صنف
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveSession({
                          lines: [
                            ...activeSession.lines,
                            {
                              productId: catalogProducts[0]?.id || `custom-${Date.now()}`,
                              isCustomItem: false,
                              unitName: catalogProducts[0]?.baseUnit || 'قطعة',
                              qty: 1,
                              discount: 0,
                            },
                          ],
                        })
                      }
                      className="min-h-[44px] px-3.5 py-2 bg-[#ECFDF5] border border-[#A7F3D0] text-[#0E7C5B] text-xs font-bold rounded-xl hover:bg-[#D1FAE5] flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>بند جديد</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveSession({
                          lines: [
                            ...activeSession.lines,
                            {
                              productId: `custom-${Date.now()}`,
                              isCustomItem: true,
                              customTitle: '',
                              unitName: 'بند',
                              qty: 1,
                              unitPriceOverride: 0,
                              discount: 0,
                            },
                          ],
                        })
                      }
                      className="min-h-[44px] px-3.5 py-2 bg-[#FAF9F6] border border-[#D1CEC5] text-[#121619] text-xs font-bold rounded-xl hover:bg-[#EFECE5] flex items-center gap-1 cursor-pointer"
                    >
                      <span>+ بند حر</span>
                    </button>
                  </div>
                </div>

                <div className="border border-[#E2DFD7] rounded-xl overflow-hidden">
                  <div className="overflow-x-auto max-h-[360px]">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-[#FAF9F6] text-[#4B5563] border-b border-[#E2DFD7] sticky top-0 z-10">
                        <tr>
                          <th className="py-3 px-3 font-semibold w-12 text-center">ت.م</th>
                          <th className="py-3 px-3 font-semibold">الباركود</th>
                          <th className="py-3 px-3 font-semibold min-w-[180px]">اسم الصنف / البيان</th>
                          <th className="py-3 px-3 font-semibold">الوحدة</th>
                          <th className="py-3 px-3 font-semibold w-24">الكمية</th>
                          <th className="py-3 px-3 font-semibold w-28">السعر (ر.ي)</th>
                          <th className="py-3 px-3 font-semibold w-24">الخصم</th>
                          <th className="py-3 px-3 font-semibold w-28">المجموع</th>
                          <th className="py-3 px-3 font-semibold w-12 text-center">حذف</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2DFD7] bg-white">
                        {activeSession.lines.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-8 text-center text-[#6B7280]">
                              لم تتم إضافة أي أصناف بعد. استخدم ماسح الباركود أو زر إضافة بند.
                            </td>
                          </tr>
                        ) : (
                          activeSession.lines.map((line, idx) => {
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
                            const resolvedUnitPrice = line.isCustomItem
                              ? Math.max(0, Math.round(Number(line.unitPriceOverride) || 0))
                              : activeSession.composeType === 'purchase' && line.unitPriceOverride !== undefined
                              ? Math.max(0, Math.round(Number(line.unitPriceOverride) || 0))
                              : unitInfo
                              ? activeSession.composeType === 'purchase'
                                ? unitInfo.purchasePrice || unitInfo.salePrice
                                : unitInfo.salePrice
                              : 0;
                            const lineSubtotal = Math.max(
                              0,
                              resolvedUnitPrice * Math.max(1, line.qty) - Math.max(0, line.discount || 0)
                            );

                            return (
                              <tr key={idx} className="hover:bg-[#FAF9F6]">
                                <td className="py-2.5 px-3 text-center font-mono-num font-bold text-[#6B7280]">
                                  {idx + 1}
                                </td>
                                <td className="py-2.5 px-3 font-mono-num text-[11px] text-[#4B5563]">
                                  {prod?.barcode || '—'}
                                </td>
                                <td className="py-2.5 px-3">
                                  {line.isCustomItem ? (
                                    <input
                                      type="text"
                                      required
                                      value={line.customTitle || ''}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        updateActiveSession({
                                          lines: activeSession.lines.map((l, i) =>
                                            i === idx ? { ...l, customTitle: val } : l
                                          ),
                                        });
                                      }}
                                      placeholder="اكتب اسم البند الحر أو الخدمة..."
                                      className="w-full min-h-[38px] px-2.5 text-xs border border-[#D1CEC5] rounded-lg bg-white"
                                    />
                                  ) : (
                                    <select
                                      value={line.productId}
                                      onChange={(e) => {
                                        const nextP = catalogProducts.find((p) => p.id === e.target.value);
                                        updateActiveSession({
                                          lines: activeSession.lines.map((l, i) =>
                                            i === idx
                                              ? {
                                                  ...l,
                                                  productId: e.target.value,
                                                  unitName: nextP?.baseUnit || nextP?.unitLabel || 'قطعة',
                                                  unitPriceOverride: undefined,
                                                }
                                              : l
                                          ),
                                        });
                                      }}
                                      className="w-full min-h-[38px] px-2.5 text-xs border border-[#D1CEC5] rounded-lg bg-white font-semibold"
                                    >
                                      {catalogProducts.map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.title} ({formatYER(p.price)})
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </td>
                                <td className="py-2.5 px-3">
                                  {line.isCustomItem ? (
                                    <input
                                      type="text"
                                      value={line.unitName}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        updateActiveSession({
                                          lines: activeSession.lines.map((l, i) =>
                                            i === idx ? { ...l, unitName: val } : l
                                          ),
                                        });
                                      }}
                                      className="w-20 min-h-[38px] px-2 text-xs border border-[#D1CEC5] rounded-lg bg-white"
                                    />
                                  ) : (
                                    <select
                                      value={line.unitName}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        updateActiveSession({
                                          lines: activeSession.lines.map((l, i) =>
                                            i === idx
                                              ? { ...l, unitName: val, unitPriceOverride: undefined }
                                              : l
                                          ),
                                        });
                                      }}
                                      className="w-24 min-h-[38px] px-2 text-xs border border-[#D1CEC5] rounded-lg bg-white"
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
                                  <input
                                    type="number"
                                    min={1}
                                    value={line.qty}
                                    onChange={(e) => {
                                      const val = Math.max(1, Number(e.target.value) || 1);
                                      updateActiveSession({
                                        lines: activeSession.lines.map((l, i) =>
                                          i === idx ? { ...l, qty: val } : l
                                        ),
                                      });
                                    }}
                                    aria-label="الكمية"
                                    className="w-full min-h-[38px] px-2 text-xs font-mono-num border border-[#D1CEC5] rounded-lg bg-white text-center"
                                  />
                                </td>
                                <td className="py-2.5 px-3">
                                  {line.isCustomItem || activeSession.composeType === 'purchase' ? (
                                    <input
                                      type="number"
                                      min={0}
                                      value={line.unitPriceOverride ?? resolvedUnitPrice}
                                      onChange={(e) => {
                                        const val = Math.max(0, Number(e.target.value) || 0);
                                        updateActiveSession({
                                          lines: activeSession.lines.map((l, i) =>
                                            i === idx ? { ...l, unitPriceOverride: val } : l
                                          ),
                                        });
                                      }}
                                      aria-label="السعر"
                                      className="w-full min-h-[38px] px-2 text-xs font-mono-num border border-[#D1CEC5] rounded-lg bg-white"
                                    />
                                  ) : (
                                    <div className="font-mono-num font-semibold text-[#121619] py-1">
                                      {formatYER(resolvedUnitPrice)}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="number"
                                    min={0}
                                    value={line.discount}
                                    onChange={(e) => {
                                      const val = Math.max(0, Number(e.target.value) || 0);
                                      updateActiveSession({
                                        lines: activeSession.lines.map((l, i) =>
                                          i === idx ? { ...l, discount: val } : l
                                        ),
                                      });
                                    }}
                                    aria-label="الخصم"
                                    className="w-full min-h-[38px] px-2 text-xs font-mono-num border border-[#D1CEC5] rounded-lg bg-white"
                                  />
                                </td>
                                <td className="py-2.5 px-3 font-mono-num font-bold text-[#0E7C5B]">
                                  {formatYER(lineSubtotal)}
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateActiveSession({
                                        lines: activeSession.lines.filter((_, i) => i !== idx),
                                      })
                                    }
                                    aria-label="حذف السطر"
                                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer inline-flex items-center justify-center"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Section 3: Payment Settings & Totals */}
              <div className="border-t border-[#E2DFD7] pt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      طريقة الدفع
                    </label>
                    <select
                      value={activeSession.paymentMethod}
                      onChange={(e) => updateActiveSession({ paymentMethod: e.target.value as WalletProvider })}
                      className="w-full min-h-[44px] px-3 text-sm border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                    >
                      <option value="cod">نقداً</option>
                      <option value="jaib">{WALLET_LABELS.jaib}</option>
                      <option value="onecash">{WALLET_LABELS.onecash}</option>
                      <option value="jawali">{WALLET_LABELS.jawali}</option>
                      <option value="floosak">{WALLET_LABELS.floosak}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      خصم الفاتورة (ر.ي)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={activeSession.invoiceDiscount}
                      onChange={(e) => updateActiveSession({ invoiceDiscount: e.target.value })}
                      className="w-full min-h-[44px] px-3 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-[#4B5563]">
                        المدفوع الآن
                      </label>
                      <button
                        type="button"
                        onClick={() => updateActiveSession({ paidAmount: String(activeDraftTotals.grandTotal) })}
                        className="text-xs font-bold text-[#0E7C5B] hover:underline cursor-pointer"
                      >
                        تعبئة المبلغ كاملاً
                      </button>
                    </div>
                    <input
                      type="number"
                      min={0}
                      value={activeSession.paidAmount}
                      onChange={(e) => updateActiveSession({ paidAmount: e.target.value })}
                      className="w-full min-h-[44px] px-3 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      تاريخ الاستحقاق (للآجل)
                    </label>
                    <input
                      type="date"
                      value={activeSession.dueDate}
                      onChange={(e) => updateActiveSession({ dueDate: e.target.value })}
                      className="w-full min-h-[44px] px-3 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">
                      ملاحظات أو شروط الفاتورة (اختياري)
                    </label>
                    <input
                      type="text"
                      value={activeSession.notes}
                      onChange={(e) => updateActiveSession({ notes: e.target.value })}
                      placeholder="ملاحظات الطباعة أو التسليم..."
                      className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                    />
                  </div>
                </div>

                {/* Grand Total Summary */}
                <div className="lg:col-span-5 bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between text-xs text-[#065F46]">
                    <span>المجموع: {formatYER(activeDraftTotals.subtotal)}</span>
                    <span>الخصم: {formatYER(activeDraftTotals.discountTotal)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#047857]">الإجمالي النهائي:</span>
                    <span className="text-xl sm:text-2xl font-black font-mono-num text-[#0E7C5B]">
                      {formatYER(activeDraftTotals.grandTotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-semibold text-[#065F46] border-t border-[#A7F3D0]/60 pt-2">
                    <span>المتبقي ذمة: {formatYER(activeDraftTotals.dueAmount)}</span>
                    <span>عدد الأصناف: {activeSession.lines.length}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const remaining = sessions.filter((s) => s.id !== activeSession.id);
                        setSessions(remaining);
                        if (remaining.length === 0) setComposeModalOpen(false);
                        else setActiveSessionId(remaining[remaining.length - 1].id);
                      }}
                      className="min-h-[44px] px-4 py-2 border border-[#A7F3D0] bg-white rounded-xl text-xs font-semibold text-[#065F46] hover:bg-gray-50 cursor-pointer"
                    >
                      إلغاء التبويب
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 min-h-[44px] px-5 py-2 bg-[#0E7C5B] text-white rounded-xl text-xs sm:text-sm font-bold hover:bg-[#0B6449] flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{submitting ? 'جاري الاعتماد...' : 'اعتماد وإصدار الفاتورة'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Barcode Camera Scanner Modal */}
      <BarcodeCameraModal
        isOpen={Boolean(scannerSessionId)}
        continuous={true}
        modalTitle="مسح باركود الأصناف للفاتورة"
        modalSubtitle="امسح أصناف الفاتورة بسرعة عالية بكاميرا الهاتف لإدراجها في الجدول مباشرة"
        onClose={() => setScannerSessionId(null)}
        barcodeCatalog={catalogProducts.map((p) => ({
          barcode: p.barcode || `PRD-${p.id}`,
          title: p.title,
          description: p.description || '',
          defaultPrice: p.price,
          unitLabel: p.baseUnit || p.unitLabel || 'قطعة',
          category: p.category || 'عام',
          updatedAt: new Date().toISOString(),
          image: p.image || '/icon.svg',
        }))}
        onBarcodeDetected={(code: string) => {
          if (scannerSessionId) {
            handleBarcodeQuickScan(code, scannerSessionId);
          }
        }}
      />

      {/* Installment Payment Modal */}
      {paymentModalInv && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleRecordInstallment}
            className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-sm max-h-[90dvh] overflow-y-auto p-5 space-y-3.5"
          >
            <h3 className="text-base font-bold text-[#121619] flex items-center gap-2">
              <Wallet className="w-5 h-5 text-[#0E7C5B]" />
              <span>سداد / تحصيل فاتورة {paymentModalInv.invoiceNumber}</span>
            </h3>
            <div className="text-xs text-[#4B5563] font-mono-num">
              المبلغ المتبقي المستحق: {formatYER(paymentModalInv.dueAmount)}
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                المبلغ المدفوع (ر.ي)
              </label>
              <input
                type="number"
                min={1}
                max={paymentModalInv.dueAmount}
                required
                value={payInstallmentAmt}
                onChange={(e) => setPayInstallmentAmt(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5563] mb-1">
                وسيلة الدفع
              </label>
              <select
                value={payInstallmentMethod}
                onChange={(e) =>
                  setPayInstallmentMethod(e.target.value as WalletProvider)
                }
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
              >
                <option value="cod">نقداً</option>
                <option value="jaib">{WALLET_LABELS.jaib}</option>
                <option value="onecash">{WALLET_LABELS.onecash}</option>
                <option value="jawali">{WALLET_LABELS.jawali}</option>
                <option value="floosak">{WALLET_LABELS.floosak}</option>
              </select>
            </div>
            <input
              type="text"
              value={payReferenceCode}
              onChange={(e) => setPayReferenceCode(e.target.value)}
              placeholder="رقم المرجع / الحوالة (اختياري)"
              className="w-full min-h-[42px] px-3 py-2 text-xs font-mono-num border border-[#D1CEC5] rounded-xl"
            />
            <input
              type="text"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              placeholder="ملاحظة الدفعة (اختياري)"
              className="w-full min-h-[42px] px-3 py-2 text-xs border border-[#D1CEC5] rounded-xl"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPaymentModalInv(null)}
                className="min-h-[42px] px-4 py-2 border border-[#D1CEC5] rounded-xl text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={payingSaving}
                className="min-h-[42px] px-4 py-2 bg-[#0E7C5B] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                {payingSaving ? 'جاري التسجيل...' : 'تأكيد السداد'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Return / Credit Note Reason Modal */}
      {returnTargetInv && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmReturn}
            className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-[#121619] flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-[#B91C1C]" />
              <span>إصدار مرتجع / إشعار دائن للفاتورة {returnTargetInv.invoiceNumber}</span>
            </h3>
            <p className="text-xs text-[#4B5563]">
              سيتم إنشاء إشعار دائن مستقل وإرجاع كميات الأصناف للمخزون وتسوية الذمة المالية دون مسح الفاتورة الأصلية.
            </p>
            <input
              type="text"
              required
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="اكتب سبب المرتجع (مثال: تلف في الشحنة / استرجاع عميل)..."
              className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-xl"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturnTargetInv(null)}
                className="min-h-[42px] px-4 py-2 border border-[#D1CEC5] rounded-xl text-xs font-semibold cursor-pointer"
              >
                تراجع
              </button>
              <button
                type="submit"
                disabled={returningSaving}
                className="min-h-[42px] px-4 py-2 bg-[#B91C1C] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                {returningSaving ? 'جاري التنفيذ...' : 'تأكيد المرتجع'}
              </button>
            </div>
          </form>
        </div>
      )}

      <DocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />
    </div>
  );
};
