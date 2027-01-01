import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  Columns2,
  FileDown,
  FileText,
  Layers,
  LayoutGrid,
  List,
  Plus,
  Printer,
  RotateCcw,
  ScanBarcode,
  Search,
  SlidersHorizontal,
  Table2,
  Trash2,
  User,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import type {
  BusinessContact,
  BusinessInvoice,
  WalletProvider,
} from '../../types/platform';
import {
  calculateBusinessInvoiceTotals,
  generateOperationId,
  hasStorePermission,
  normalizeInvoiceQty,
  resolveProductUnit,
  roundQty3,
} from '../../utils/businessEngine';
import { WALLET_LABELS, formatYER } from '../../utils/commissionEngine';
import { normalizeBarcode } from '../../utils/catalogBarcode';
import {
  findExactBarcodeOrSkuMatch,
  looksLikeBarcodeToken,
  searchInvoiceQuickMatches,
} from '../../utils/invoiceQuickEntry';
import {
  buildBusinessInvoicePdfSpec,
  buildInvoicesRegistryPdfSpec,
  type PdfDocumentSpec,
} from '../../utils/pdfExport';
import {
  COMPOSE_VIEW_OPTIONS,
  REGISTRY_VIEW_OPTIONS,
  readStoredComposeViewMode,
  readStoredRegistryViewMode,
  saveStoredComposeViewMode,
  saveStoredRegistryViewMode,
  type InvoiceComposeViewMode,
  type InvoiceRegistryViewMode,
} from '../../utils/invoiceViewModes';
import { BarcodeCameraModal } from '../BarcodeCameraModal';
import { DocumentExportModal } from './DocumentExportModal';
import { InvoiceDraftItemsView, type DraftLine } from './InvoiceDraftItemsView';
import type { BusinessCommonProps } from './businessTypes';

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
  cashReceived: string;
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
  const canManageContacts = hasStorePermission(memberAccess, 'manage_contacts');

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | BusinessInvoice['invoiceType']>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | BusinessInvoice['status']>('all');

  const catalogProducts = useMemo(() => products, [products]);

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
    lines: [],
    invoiceDiscount: '0',
    paymentMethod: 'cod',
    paidAmount: '0',
    cashReceived: '',
    dueDate: '',
    notes: '',
  });

  const [sessions, setSessions] = useState<InvoiceDraftSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [composeModalOpen, setComposeModalOpen] = useState(false);
  const [scannerSessionId, setScannerSessionId] = useState<string | null>(null);
  const [highlightedMatchIdx, setHighlightedMatchIdx] = useState(0);
  const entryInputRef = useRef<HTMLInputElement | null>(null);
  const composeFormRef = useRef<HTMLFormElement | null>(null);

  const focusEntryRow = useCallback(() => {
    window.requestAnimationFrame(() => {
      entryInputRef.current?.focus();
    });
  }, []);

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
  const [showExtraMeta, setShowExtraMeta] = useState(false);
  const [showPartyMobile, setShowPartyMobile] = useState(false);
  const [savingQuickContact, setSavingQuickContact] = useState(false);
  const [confirmClearCart, setConfirmClearCart] = useState(false);
  const [composeViewMode, setComposeViewMode] = useState<InvoiceComposeViewMode>(() =>
    readStoredComposeViewMode()
  );
  const [registryViewMode, setRegistryViewMode] = useState<InvoiceRegistryViewMode>(() =>
    readStoredRegistryViewMode()
  );

  const handleSelectComposeViewMode = (mode: InvoiceComposeViewMode) => {
    setComposeViewMode(mode);
    saveStoredComposeViewMode(mode);
  };

  const handleSelectRegistryViewMode = (mode: InvoiceRegistryViewMode) => {
    setRegistryViewMode(mode);
    saveStoredRegistryViewMode(mode);
  };

  useEffect(() => {
    if (initialComposeType) {
      const sess = createNewSession(initialComposeType, 1);
      setSessions([sess]);
      setActiveSessionId(sess.id);
      setComposeModalOpen(true);
    }
  }, [initialComposeType]);

  useEffect(() => {
    if (composeModalOpen && activeSessionId) {
      setConfirmClearCart(false);
      focusEntryRow();
    }
  }, [composeModalOpen, activeSessionId, focusEntryRow]);

  useEffect(() => {
    if (!composeModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        focusEntryRow();
        return;
      }
      if (e.key === 'F9' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) {
        e.preventDefault();
        if (!submitting) {
          composeFormRef.current?.requestSubmit();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [composeModalOpen, focusEntryRow, submitting]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || sessions[0],
    [sessions, activeSessionId]
  );

  const quickMatches = useMemo(() => {
    if (!activeSession?.barcodeQuickInput.trim()) return [];
    return searchInvoiceQuickMatches(activeSession.barcodeQuickInput, catalogProducts, 8);
  }, [activeSession?.barcodeQuickInput, catalogProducts]);

  useEffect(() => {
    setHighlightedMatchIdx(0);
  }, [activeSession?.barcodeQuickInput, activeSessionId]);

  const openComposeTab = (type: 'sale' | 'purchase') => {
    const newSess = createNewSession(type, sessions.length + 1);
    setSessions((prev) => [...prev, newSess]);
    setActiveSessionId(newSess.id);
    setComposeModalOpen(true);
    focusEntryRow();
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

  const addCatalogProductToSession = (
    productId: string,
    unitName: string,
    title: string,
    targetSessionId?: string
  ) => {
    const sessId = targetSessionId || activeSessionId;
    if (!sessId) return;
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== sessId) return s;
        const existingIdx = s.lines.findIndex(
          (l) => !l.isCustomItem && l.productId === productId && l.unitName === unitName
        );
        if (existingIdx >= 0) {
          const nextLines = [...s.lines];
          nextLines[existingIdx] = {
            ...nextLines[existingIdx],
            qty: roundQty3(normalizeInvoiceQty(nextLines[existingIdx].qty, 1) + 1),
          };
          return { ...s, lines: nextLines, barcodeQuickInput: '' };
        }
        return {
          ...s,
          barcodeQuickInput: '',
          lines: [
            ...s.lines,
            {
              productId,
              isCustomItem: false,
              unitName,
              qty: 1,
              discount: 0,
            },
          ],
        };
      })
    );
    setHighlightedMatchIdx(0);
    onSuccessToast(`تمت إضافة ${title} (${unitName}) للفاتورة.`);
    focusEntryRow();
  };

  const addCustomNameToSession = (rawTitle: string, targetSessionId?: string) => {
    const cleanTitle = rawTitle.trim();
    const sessId = targetSessionId || activeSessionId;
    if (!cleanTitle || !sessId) return;
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== sessId) return s;
        return {
          ...s,
          barcodeQuickInput: '',
          lines: [
            ...s.lines,
            {
              productId: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              isCustomItem: true,
              customTitle: cleanTitle,
              unitName: s.composeType === 'sale' ? 'قطعة' : 'بند',
              qty: 1,
              unitPriceOverride: 0,
              discount: 0,
            },
          ],
        };
      })
    );
    setHighlightedMatchIdx(0);
    onSuccessToast(`تمت إضافة "${cleanTitle}" كبند حر — حدّد سعر الوحدة عند المراجعة.`);
    focusEntryRow();
  };

  const handleBarcodeQuickScan = (rawCode: string, targetSessionId?: string) => {
    const clean = normalizeBarcode(rawCode);
    if (!clean) return;
    const sessId = targetSessionId || activeSessionId;
    const exact = findExactBarcodeOrSkuMatch(rawCode, catalogProducts);
    if (!exact) {
      onErrorToast(`لم يُعثر على صنف في مخزون المتجر بالباركود (${clean}).`);
      focusEntryRow();
      return;
    }
    addCatalogProductToSession(exact.product.id, exact.unitName, exact.product.title, sessId);
  };

  const handleQuickEntrySubmit = (rawInput: string) => {
    const trimmed = rawInput.trim();
    if (!trimmed) return;
    const exact = findExactBarcodeOrSkuMatch(trimmed, catalogProducts);
    if (exact) {
      addCatalogProductToSession(exact.product.id, exact.unitName, exact.product.title);
      return;
    }
    const matches = searchInvoiceQuickMatches(trimmed, catalogProducts, 8);
    if (matches.length > 0) {
      const picked = matches[Math.min(highlightedMatchIdx, matches.length - 1)] || matches[0];
      addCatalogProductToSession(picked.product.id, picked.unitName, picked.product.title);
      return;
    }
    if (looksLikeBarcodeToken(trimmed)) {
      onErrorToast(`لم يُعثر على صنف مسجل بالباركود (${trimmed}).`);
      focusEntryRow();
      return;
    }
    addCustomNameToSession(trimmed);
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
            qty: normalizeInvoiceQty(l.qty, 1),
            unitPrice: Math.max(0, Math.round(Number(l.unitPriceOverride) || 0)),
            discount: Math.max(0, Math.round(Number(l.discount) || 0)),
            expiryDate: l.expiryDate,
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
          qty: normalizeInvoiceQty(l.qty, 1),
          unitPrice:
            l.unitPriceOverride !== undefined
              ? Math.max(0, Math.round(Number(l.unitPriceOverride) || 0))
              : fallbackPrice,
          discount: Math.max(0, Math.round(Number(l.discount) || 0)),
          expiryDate: l.expiryDate,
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
              qty: normalizeInvoiceQty(l.qty, 1),
              unitPrice: Math.max(0, Math.round(Number(l.unitPriceOverride) || 0)),
              discount: Math.max(0, Math.round(Number(l.discount) || 0)),
              ...(l.expiryDate ? { expiryDate: l.expiryDate } : {}),
            }
          : {
              productId: l.productId,
              unitName: l.unitName,
              qty: normalizeInvoiceQty(l.qty, 1),
              ...(l.unitPriceOverride !== undefined
                ? {
                    unitPrice: Math.max(0, Math.round(l.unitPriceOverride)),
                    allowPriceOverride: true,
                  }
                : {}),
              discount: Math.max(0, Math.round(Number(l.discount) || 0)),
              ...(l.expiryDate ? { expiryDate: l.expiryDate } : {}),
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

          <div
            role="group"
            aria-label="طريقة عرض سجل الفواتير"
            className="inline-flex items-center p-1 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] gap-0.5 mr-auto sm:mr-0"
          >
            {REGISTRY_VIEW_OPTIONS.map((opt) => {
              const Icon =
                opt.id === 'table' ? Table2 : opt.id === 'cards' ? LayoutGrid : List;
              const active = registryViewMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectRegistryViewMode(opt.id)}
                  aria-pressed={active}
                  title={`عرض ${opt.label}`}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#0E7C5B] text-white'
                      : 'text-[#4B5563] hover:bg-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Registry View: Table / Cards / Compact */}
        {filteredInvoices.length === 0 ? (
          <div className="border border-[#E2DFD7] rounded-xl bg-white py-8 text-center text-xs sm:text-sm text-[#6B7280]">
            لا توجد فواتير مطابقة لمعايير البحث.
          </div>
        ) : registryViewMode === 'cards' ? (
          <div
            data-testid="invoice-registry-cards"
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3"
          >
            {filteredInvoices.map((inv) => (
              <div
                key={inv.id}
                className="bg-white border border-[#E2DFD7] rounded-xl p-4 flex flex-col justify-between gap-3 hover:border-[#0E7C5B]/60 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono-num font-bold text-sm text-[#121619]">
                      {inv.invoiceNumber}
                    </div>
                    <div className="text-[11px] font-mono-num text-[#6B7280]">
                      {new Date(inv.createdAt).toLocaleDateString('ar-YE')} · {TYPE_LABELS[inv.invoiceType]}
                    </div>
                  </div>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#FAF9F6] border border-[#E2DFD7] text-[#121619] shrink-0">
                    {STATUS_LABELS[inv.status]}
                  </span>
                </div>

                <div>
                  <div className="font-semibold text-sm text-[#121619] truncate">
                    {inv.contactName}
                  </div>
                  <div className="mt-2 flex items-end justify-between gap-2 pt-2 border-t border-[#EFECE4]">
                    <div>
                      <div className="text-[11px] text-[#6B7280]">الإجمالي</div>
                      <div className="font-mono-num font-black text-base text-[#121619]">
                        {formatYER(inv.grandTotal)}
                      </div>
                    </div>
                    <div className="text-left font-mono-num text-[11px]">
                      <div className="text-[#0E7C5B] font-semibold">
                        مدفوع: {formatYER(inv.paidAmount)}
                      </div>
                      {inv.dueAmount > 0 && (
                        <div className="text-[#B91C1C] font-semibold">
                          متبقي: {formatYER(inv.dueAmount)}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#EFECE4]">
                  <button
                    type="button"
                    onClick={() => setExportSpec(buildBusinessInvoicePdfSpec(inv, store))}
                    className="px-2.5 py-1.5 border border-[#D1CEC5] rounded-lg text-xs font-semibold hover:bg-[#F7F6F2] flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#0E7C5B]" />
                    <span>PDF / طباعة</span>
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
              </div>
            ))}
          </div>
        ) : registryViewMode === 'compact' ? (
          <div
            data-testid="invoice-registry-compact"
            className="border border-[#E2DFD7] rounded-xl bg-white divide-y divide-[#EFECE4] overflow-hidden"
          >
            {filteredInvoices.map((inv) => (
              <div
                key={inv.id}
                className="px-3 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs hover:bg-[#FAF9F6]"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="font-mono-num font-bold text-[#121619] shrink-0">
                    {inv.invoiceNumber}
                  </span>
                  <span className="font-semibold text-[#121619] truncate">
                    {inv.contactName}
                  </span>
                  <span className="hidden md:inline text-[11px] text-[#6B7280] shrink-0">
                    {TYPE_LABELS[inv.invoiceType]}
                  </span>
                  <span className="text-[11px] font-semibold text-[#4B5563] shrink-0">
                    · {STATUS_LABELS[inv.status]}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 mr-auto sm:mr-0">
                  <span className="font-mono-num font-bold text-[#121619]">
                    {formatYER(inv.grandTotal)}
                  </span>
                  {inv.dueAmount > 0 && (
                    <span className="font-mono-num text-[11px] font-semibold text-[#B91C1C]">
                      متبقي {formatYER(inv.dueAmount)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setExportSpec(buildBusinessInvoicePdfSpec(inv, store))}
                    aria-label={`طباعة ${inv.invoiceNumber}`}
                    className="p-1.5 border border-[#D1CEC5] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#0E7C5B]" />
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
                        className="px-2 py-1 bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] rounded-md text-[11px] font-semibold cursor-pointer"
                      >
                        سداد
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
                        aria-label={`مرتجع ${inv.invoiceNumber}`}
                        className="px-2 py-1 bg-red-50 border border-red-200 text-red-700 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>مرتجع</span>
                      </button>
                    )}
                </div>
              </div>
            ))}
          </div>
        ) : (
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
                {filteredInvoices.map((inv) => (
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Practical 3-Zone Full-Height Compose Invoice Workspace */}
      {composeModalOpen && sessions.length > 0 && activeSession && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="نافذة فواتير البيع والشراء"
          className="fixed inset-0 z-50 bg-black/55 flex items-stretch justify-center sm:p-3 lg:p-5"
        >
          <form
            ref={composeFormRef}
            onSubmit={handleSubmitActiveInvoice}
            onKeyDown={(e) => {
              if (
                e.key === 'Enter' &&
                e.target instanceof HTMLInputElement &&
                e.target.type !== 'submit' &&
                e.target !== entryInputRef.current
              ) {
                e.preventDefault();
              }
            }}
            className="bg-[#FAF9F6] sm:border border-[#E2DFD7] sm:rounded-2xl w-full max-w-[1380px] h-[100dvh] sm:h-full max-h-[100dvh] sm:max-h-[94dvh] flex flex-col shadow-2xl overflow-hidden"
          >
            {/* ZONE A: Sticky Header + Party Row + Primary Barcode/Name Entry Bar */}
            <div className="shrink-0 bg-white border-b border-[#E2DFD7] relative z-20">
              {/* Row 1: Compact ERP Tab Bar */}
              <div className="bg-[#0E7C5B] text-white px-3 sm:px-4 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto min-w-0">
                  <Layers className="w-4 h-4 shrink-0" />
                  {sessions.map((sess) => {
                    const isActive = sess.id === activeSessionId;
                    return (
                      <div
                        key={sess.id}
                        onClick={() => setActiveSessionId(sess.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap transition-colors ${
                          isActive
                            ? 'bg-white text-[#0E7C5B]'
                            : 'bg-emerald-900/50 text-white hover:bg-emerald-800'
                        }`}
                      >
                        <span>{sess.title}</span>
                        <button
                          type="button"
                          onClick={(e) => closeSessionTab(sess.id, e)}
                          aria-label="إغلاق التبويب"
                          className="hover:bg-black/10 rounded p-0.5 text-current cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                  {canSale && (
                    <button
                      type="button"
                      onClick={() => openComposeTab('sale')}
                      className="px-2 py-1 bg-white/15 hover:bg-white/25 text-white rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      <span>بيع</span>
                    </button>
                  )}
                  {canPurchase && (
                    <button
                      type="button"
                      onClick={() => openComposeTab('purchase')}
                      className="px-2 py-1 bg-white/15 hover:bg-white/25 text-white rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3" />
                      <span>شراء</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setComposeModalOpen(false)}
                  aria-label="إغلاق النافذة"
                  className="p-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-white cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Row 2: Compact Party & View Switcher Strip (Collapsible on mobile for more item room) */}
              <div className="px-3 sm:px-4 py-2 bg-[#FAF9F6] border-b border-[#EFECE4] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  {/* Mobile compact party toggle button */}
                  <button
                    type="button"
                    onClick={() => setShowPartyMobile((prev) => !prev)}
                    className="md:hidden inline-flex items-center gap-1.5 min-h-[32px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-xs font-semibold text-[#121619] max-w-[60%] truncate cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                    <span className="truncate">
                      {selectedContact?.name ||
                        activeSession.contactName ||
                        (activeSession.composeType === 'sale' ? 'عميل نقدي' : 'مورد عام')}
                    </span>
                    <span className="text-[10px] text-[#0E7C5B] font-bold shrink-0">
                      {showPartyMobile ? 'إخفاء' : 'تغيير'}
                    </span>
                  </button>

                  {/* Desktop inline party controls */}
                  <div className="hidden md:flex flex-wrap items-center gap-2 flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-[190px] max-w-[260px]">
                      <User className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                      <select
                        value={activeSession.contactId}
                        onChange={(e) => {
                          const cId = e.target.value;
                          const found = filteredContacts.find((c) => c.id === cId);
                          updateActiveSession({
                            contactId: cId,
                            contactName: found
                              ? found.name
                              : activeSession.composeType === 'sale'
                                ? 'عميل نقدي عابر'
                                : 'مورد عام',
                            contactPhone: found?.phone || '',
                          });
                        }}
                        aria-label={activeSession.composeType === 'sale' ? 'حساب العميل' : 'حساب المورد'}
                        className="w-full min-h-[34px] px-2.5 text-xs font-semibold border border-[#D1CEC5] rounded-lg bg-white"
                      >
                        <option value="">
                          {activeSession.composeType === 'sale' ? 'عميل نقدي عابر' : 'مورد عام / يدوي'}
                        </option>
                        {filteredContacts.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} {c.phone ? `(${c.phone})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    {!activeSession.contactId && (
                      <>
                        <input
                          type="text"
                          value={activeSession.contactName}
                          onChange={(e) => updateActiveSession({ contactName: e.target.value })}
                          placeholder={activeSession.composeType === 'sale' ? 'اسم العميل' : 'اسم المورد'}
                          aria-label="اسم الطرف"
                          className="min-h-[34px] w-36 px-2.5 text-xs border border-[#D1CEC5] rounded-lg bg-white"
                        />
                        <input
                          type="tel"
                          value={activeSession.contactPhone}
                          onChange={(e) => updateActiveSession({ contactPhone: e.target.value })}
                          placeholder="رقم الهاتف"
                          aria-label="رقم الهاتف"
                          className="min-h-[34px] w-32 px-2.5 text-xs font-mono-num border border-[#D1CEC5] rounded-lg bg-white"
                        />
                        {canManageContacts &&
                          isOnline &&
                          activeSession.contactName.trim().length >= 2 &&
                          activeSession.contactPhone.trim().length >= 7 && (
                            <button
                              type="button"
                              disabled={savingQuickContact}
                              onClick={async () => {
                                setSavingQuickContact(true);
                                try {
                                  const res = await onApiRequest<{ contact: BusinessContact }>(
                                    `/api/business/${store.id}/contacts`,
                                    {
                                      method: 'POST',
                                      body: JSON.stringify({
                                        contactType:
                                          activeSession.composeType === 'sale'
                                            ? 'customer'
                                            : 'supplier',
                                        name: activeSession.contactName.trim(),
                                        phone: activeSession.contactPhone.trim(),
                                      }),
                                    }
                                  );
                                  updateActiveSession({
                                    contactId: res.contact.id,
                                    contactName: res.contact.name,
                                    contactPhone: res.contact.phone,
                                  });
                                  onSuccessToast(`تم حفظ "${res.contact.name}" ضمن جهات التعامل.`);
                                  await onRefresh();
                                } catch (err) {
                                  onErrorToast(
                                    err instanceof Error
                                      ? err.message
                                      : 'تعذر حفظ جهة التعامل الجديدة.'
                                  );
                                } finally {
                                  setSavingQuickContact(false);
                                }
                              }}
                              className="min-h-[34px] px-2.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>{savingQuickContact ? 'جاري الحفظ...' : 'حفظ كعميل/مورد'}</span>
                            </button>
                          )}
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2 mr-auto">
                    <span className="hidden xl:inline-flex items-center gap-1 text-[11px] text-[#6B7280] pl-2 border-l border-[#DFDCD2]">
                      <Building2 className="w-3.5 h-3.5" />
                      <span>{store.name}</span>
                    </span>
                    <div
                      role="group"
                      aria-label="طريقة عرض بنود الفاتورة"
                      className="inline-flex items-center p-0.5 rounded-lg border border-[#D1CEC5] bg-white gap-0.5"
                    >
                      {COMPOSE_VIEW_OPTIONS.map((opt) => {
                        const Icon =
                          opt.id === 'table'
                            ? Table2
                            : opt.id === 'compact'
                              ? List
                              : opt.id === 'cards'
                                ? LayoutGrid
                                : Columns2;
                        const active = composeViewMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSelectComposeViewMode(opt.id)}
                            aria-pressed={active}
                            title={opt.label}
                            data-testid={`compose-view-${opt.id}`}
                            className={`min-h-[30px] px-2 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#0E7C5B] text-white'
                                : 'text-[#4B5563] hover:bg-[#FAF9F6]'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">{opt.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Expanded Mobile Party Controls */}
                {showPartyMobile && (
                  <div className="md:hidden grid grid-cols-1 gap-2 pt-2 border-t border-[#EFECE4]">
                    <select
                      value={activeSession.contactId}
                      onChange={(e) => {
                        const cId = e.target.value;
                        const found = filteredContacts.find((c) => c.id === cId);
                        updateActiveSession({
                          contactId: cId,
                          contactName: found
                            ? found.name
                            : activeSession.composeType === 'sale'
                              ? 'عميل نقدي عابر'
                              : 'مورد عام',
                          contactPhone: found?.phone || '',
                        });
                      }}
                      aria-label={activeSession.composeType === 'sale' ? 'حساب العميل' : 'حساب المورد'}
                      className="w-full min-h-[38px] px-2.5 text-xs font-semibold border border-[#D1CEC5] rounded-lg bg-white"
                    >
                      <option value="">
                        {activeSession.composeType === 'sale' ? 'عميل نقدي عابر' : 'مورد عام / يدوي'}
                      </option>
                      {filteredContacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.phone ? `(${c.phone})` : ''}
                        </option>
                      ))}
                    </select>
                    {!activeSession.contactId && (
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={activeSession.contactName}
                          onChange={(e) => updateActiveSession({ contactName: e.target.value })}
                          placeholder={activeSession.composeType === 'sale' ? 'اسم العميل' : 'اسم المورد'}
                          className="min-h-[38px] px-2.5 text-xs border border-[#D1CEC5] rounded-lg bg-white"
                        />
                        <input
                          type="tel"
                          value={activeSession.contactPhone}
                          onChange={(e) => updateActiveSession({ contactPhone: e.target.value })}
                          placeholder="رقم الهاتف"
                          className="min-h-[38px] px-2.5 text-xs font-mono-num border border-[#D1CEC5] rounded-lg bg-white"
                        />
                      </div>
                    )}
                    {!activeSession.contactId &&
                      canManageContacts &&
                      isOnline &&
                      activeSession.contactName.trim().length >= 2 &&
                      activeSession.contactPhone.trim().length >= 7 && (
                        <button
                          type="button"
                          disabled={savingQuickContact}
                          onClick={async () => {
                            setSavingQuickContact(true);
                            try {
                              const res = await onApiRequest<{ contact: BusinessContact }>(
                                `/api/business/${store.id}/contacts`,
                                {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    contactType:
                                      activeSession.composeType === 'sale'
                                        ? 'customer'
                                        : 'supplier',
                                    name: activeSession.contactName.trim(),
                                    phone: activeSession.contactPhone.trim(),
                                  }),
                                }
                              );
                              updateActiveSession({
                                contactId: res.contact.id,
                                contactName: res.contact.name,
                                contactPhone: res.contact.phone,
                              });
                              onSuccessToast(`تم حفظ "${res.contact.name}" ضمن جهات التعامل.`);
                              setShowPartyMobile(false);
                              await onRefresh();
                            } catch (err) {
                              onErrorToast(
                                err instanceof Error
                                  ? err.message
                                  : 'تعذر حفظ جهة التعامل الجديدة.'
                              );
                            } finally {
                              setSavingQuickContact(false);
                            }
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>{savingQuickContact ? 'جاري الحفظ...' : 'حفظ كعميل/مورد جديد'}</span>
                        </button>
                      )}
                  </div>
                )}
              </div>

              {exceedsCreditLimit && selectedContact && (
                <div
                  role="alert"
                  className="px-4 py-1.5 bg-amber-50 border-b border-amber-200 text-amber-900 text-[11px] font-semibold flex items-center gap-2"
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                  <span>
                    تنبيه سقف الائتمان: الرصيد الآجل ({formatYER(selectedContact.receivableBalance)}) مع الفاتورة يتجاوز الحد ({formatYER(selectedContact.creditLimit || 0)}).
                  </span>
                </div>
              )}

              {/* Row 3: PRIMARY Barcode / Product Name Quick Entry Bar with Anchored Floating Dropdown */}
              <div className="px-3 sm:px-4 py-2.5 bg-white">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <ScanBarcode className="w-4 h-4 text-[#0E7C5B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={entryInputRef}
                      type="text"
                      autoFocus
                      value={activeSession.barcodeQuickInput}
                      onChange={(e) =>
                        updateActiveSession({ barcodeQuickInput: e.target.value })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown' && quickMatches.length > 0) {
                          e.preventDefault();
                          setHighlightedMatchIdx((prev) =>
                            prev + 1 >= quickMatches.length ? 0 : prev + 1
                          );
                          return;
                        }
                        if (e.key === 'ArrowUp' && quickMatches.length > 0) {
                          e.preventDefault();
                          setHighlightedMatchIdx((prev) =>
                            prev - 1 < 0 ? quickMatches.length - 1 : prev - 1
                          );
                          return;
                        }
                        if (e.key === 'Escape' && activeSession.barcodeQuickInput) {
                          e.preventDefault();
                          updateActiveSession({ barcodeQuickInput: '' });
                          return;
                        }
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleQuickEntrySubmit(activeSession.barcodeQuickInput);
                        }
                      }}
                      placeholder="امسح الباركود أو اكتب اسم الصنف مباشرة واضغط Enter... (F2 للتركيز)"
                      aria-label="إدخال الباركود أو اسم الصنف لإضافته فوراً"
                      data-testid="invoice-barcode-entry-input"
                      className="w-full min-h-[46px] pr-10 pl-9 text-sm font-medium border-2 border-[#0E7C5B]/70 focus:border-[#0E7C5B] rounded-xl bg-[#FAF9F6] focus:bg-white focus:outline-none"
                    />
                    {activeSession.barcodeQuickInput && (
                      <button
                        type="button"
                        onClick={() => {
                          updateActiveSession({ barcodeQuickInput: '' });
                          focusEntryRow();
                        }}
                        aria-label="مسح البحث"
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-[#121619] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}

                    {/* Floating Dropdown Directly Anchored Under Input (Never Clipped!) */}
                    {activeSession.barcodeQuickInput.trim().length > 0 && (
                      <div
                        data-testid="invoice-quick-suggestions"
                        className="absolute top-full left-0 right-0 mt-1.5 z-40 bg-white border border-[#D1CEC5] rounded-xl shadow-2xl divide-y divide-[#EFECE4] max-h-64 overflow-y-auto"
                      >
                        {quickMatches.map((m, mIdx) => {
                          const isHighlighted = mIdx === highlightedMatchIdx;
                          const displayPrice =
                            activeSession.composeType === 'purchase'
                              ? m.unitPricePurchase
                              : m.unitPriceSale;
                          return (
                            <button
                              key={`${m.product.id}-${m.unitName}`}
                              type="button"
                              onClick={() =>
                                addCatalogProductToSession(
                                  m.product.id,
                                  m.unitName,
                                  m.product.title
                                )
                              }
                              className={`w-full px-3.5 py-2.5 text-right flex flex-wrap items-center justify-between gap-2 text-xs cursor-pointer transition-colors ${
                                isHighlighted
                                  ? 'bg-[#ECFDF5] text-[#065F46]'
                                  : 'bg-white hover:bg-[#ECFDF5]/60 text-[#121619]'
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="font-bold truncate">{m.product.title}</span>
                                <span className="text-[11px] text-[#6B7280] font-mono-num">
                                  {m.unitName}
                                </span>
                                {m.product.barcode && (
                                  <span className="text-[11px] text-[#6B7280] font-mono-num">
                                    · {m.product.barcode}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-3 shrink-0 font-mono-num">
                                <span className="text-[11px] text-[#6B7280]">
                                  متاح: {Math.round(m.product.stockQty ?? 0)}
                                </span>
                                <span className="font-bold text-[#0E7C5B]">
                                  {formatYER(displayPrice)}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                        {!looksLikeBarcodeToken(activeSession.barcodeQuickInput) &&
                          !quickMatches.some(
                            (m) =>
                              m.product.title.trim().toLowerCase() ===
                              activeSession.barcodeQuickInput.trim().toLowerCase()
                          ) && (
                            <button
                              type="button"
                              onClick={() =>
                                addCustomNameToSession(activeSession.barcodeQuickInput)
                              }
                              className="w-full px-3.5 py-2.5 text-right flex items-center justify-between gap-2 text-xs font-bold text-[#121619] bg-[#FAF9F6] hover:bg-[#EFECE4] cursor-pointer"
                            >
                              <span>
                                + إضافة &quot;{activeSession.barcodeQuickInput.trim()}&quot; كبند حر في الفاتورة
                              </span>
                              <span className="text-[11px] font-normal text-[#6B7280]">
                                Enter
                              </span>
                            </button>
                          )}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleQuickEntrySubmit(activeSession.barcodeQuickInput)}
                    disabled={!activeSession.barcodeQuickInput.trim()}
                    className="min-h-[46px] px-4 bg-[#121619] hover:bg-[#272D33] text-white text-xs sm:text-sm font-bold rounded-xl disabled:opacity-40 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    إضافة
                  </button>

                  <button
                    type="button"
                    onClick={() => setScannerSessionId(activeSession.id)}
                    aria-label="مسح بالكاميرا"
                    className="min-h-[46px] px-3 sm:px-4 bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Camera className="w-4 h-4" />
                    <span className="hidden sm:inline">كاميرا</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      updateActiveSession({
                        lines: [
                          ...activeSession.lines,
                          {
                            productId: `custom-${Date.now()}`,
                            isCustomItem: true,
                            customTitle: '',
                            unitName: activeSession.composeType === 'sale' ? 'قطعة' : 'بند',
                            qty: 1,
                            unitPriceOverride: 0,
                            discount: 0,
                          },
                        ],
                      });
                    }}
                    className="hidden md:inline-flex items-center gap-1 min-h-[46px] px-3 bg-[#FAF9F6] hover:bg-[#EFECE4] border border-[#D1CEC5] text-[#121619] text-xs font-bold rounded-xl cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>بند حر</span>
                  </button>
                </div>
              </div>
            </div>

            {/* ZONE B: Single Clean Scrollable Items Workspace (4 View Modes) */}
            <div
              className={`flex-1 min-h-0 bg-[#FAF9F6] p-3 sm:p-4 ${
                composeViewMode === 'split'
                  ? 'overflow-hidden flex flex-col'
                  : 'overflow-y-auto overscroll-contain'
              }`}
            >
              <InvoiceDraftItemsView
                viewMode={composeViewMode}
                composeType={activeSession.composeType}
                lines={activeSession.lines}
                catalogProducts={catalogProducts}
                onChangeLines={(nextLines) => updateActiveSession({ lines: nextLines })}
                onFocusEntry={focusEntryRow}
                onPickProduct={(productId, unitName, title) =>
                  addCatalogProductToSession(productId, unitName, title)
                }
              />
            </div>

            {/* ZONE C: Always-Visible Sticky Payment & Save Footer */}
            <div className="shrink-0 bg-white border-t border-[#E2DFD7] px-3 sm:px-5 py-2.5 sm:py-3 space-y-2">
              {showExtraMeta && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pb-2 border-b border-[#EFECE4]">
                  <input
                    type="date"
                    value={activeSession.dueDate}
                    onChange={(e) => updateActiveSession({ dueDate: e.target.value })}
                    aria-label="تاريخ الاستحقاق"
                    className="min-h-[38px] px-3 text-xs font-mono-num border border-[#D1CEC5] rounded-lg bg-[#FAF9F6]"
                  />
                  <input
                    type="text"
                    value={activeSession.notes}
                    onChange={(e) => updateActiveSession({ notes: e.target.value })}
                    placeholder="ملاحظات أو شروط الفاتورة..."
                    aria-label="ملاحظات الفاتورة"
                    className="min-h-[38px] px-3 text-xs border border-[#D1CEC5] rounded-lg bg-[#FAF9F6]"
                  />
                </div>
              )}

              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                {/* Compact Payment Controls + Cash Change Calculator */}
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <select
                    value={activeSession.paymentMethod}
                    onChange={(e) =>
                      updateActiveSession({ paymentMethod: e.target.value as WalletProvider })
                    }
                    aria-label="طريقة الدفع"
                    className="min-h-[38px] px-2.5 text-xs font-semibold border border-[#D1CEC5] rounded-lg bg-[#FAF9F6]"
                  >
                    <option value="cod">نقداً</option>
                    <option value="jaib">{WALLET_LABELS.jaib}</option>
                    <option value="onecash">{WALLET_LABELS.onecash}</option>
                    <option value="jawali">{WALLET_LABELS.jawali}</option>
                    <option value="floosak">{WALLET_LABELS.floosak}</option>
                    <option value="kuraimi">{WALLET_LABELS.kuraimi}</option>
                    <option value="sabacash">{WALLET_LABELS.sabacash}</option>
                  </select>

                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-[#6B7280]">خصم:</span>
                    <input
                      type="number"
                      min={0}
                      value={activeSession.invoiceDiscount}
                      onChange={(e) =>
                        updateActiveSession({ invoiceDiscount: e.target.value })
                      }
                      aria-label="خصم الفاتورة"
                      className="w-18 sm:w-20 min-h-[38px] px-2 text-xs font-mono-num border border-[#D1CEC5] rounded-lg bg-[#FAF9F6]"
                    />
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-[#6B7280]">المدفوع:</span>
                    <input
                      type="number"
                      min={0}
                      value={activeSession.paidAmount}
                      onChange={(e) => updateActiveSession({ paidAmount: e.target.value })}
                      aria-label="المدفوع الآن"
                      className="w-22 sm:w-24 min-h-[38px] px-2 text-xs font-mono-num border border-[#D1CEC5] rounded-lg bg-[#FAF9F6]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveSession({ paidAmount: String(activeDraftTotals.grandTotal) })
                      }
                      className="min-h-[38px] px-2 text-[11px] font-bold text-[#0E7C5B] bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      كامل
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveSession({ paidAmount: '0', cashReceived: '' })
                      }
                      className="min-h-[38px] px-2 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      آجل
                    </button>
                  </div>

                  {activeSession.paymentMethod === 'cod' &&
                    Number(activeSession.paidAmount) > 0 && (
                      <div className="flex items-center gap-1.5 bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg px-2 min-h-[38px]">
                        <span className="text-[11px] text-[#6B7280]">المستلم:</span>
                        <input
                          type="number"
                          min={0}
                          value={activeSession.cashReceived}
                          onChange={(e) =>
                            updateActiveSession({ cashReceived: e.target.value })
                          }
                          placeholder={String(Math.round(Number(activeSession.paidAmount) || 0))}
                          aria-label="المبلغ المستلم من العميل"
                          className="w-20 min-h-[30px] px-1.5 text-xs font-mono-num border border-[#D1CEC5] rounded bg-white"
                        />
                        {activeSession.cashReceived.trim() !== '' && (
                          <span className="text-[11px] font-mono-num font-bold text-[#0E7C5B] whitespace-nowrap">
                            الباقي:{' '}
                            {formatYER(
                              Math.max(
                                0,
                                (Number(activeSession.cashReceived) || 0) -
                                  (Number(activeSession.paidAmount) || 0)
                              )
                            )}
                          </span>
                        )}
                      </div>
                    )}

                  <button
                    type="button"
                    onClick={() => setShowExtraMeta((prev) => !prev)}
                    className={`min-h-[38px] px-2 text-[11px] font-bold rounded-lg border flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                      showExtraMeta
                        ? 'bg-[#121619] text-white border-[#121619]'
                        : 'bg-[#FAF9F6] text-[#4B5563] border-[#D1CEC5]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">ملاحظات</span>
                  </button>

                  {activeSession.lines.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!confirmClearCart) {
                          setConfirmClearCart(true);
                          return;
                        }
                        updateActiveSession({
                          lines: [],
                          paidAmount: '0',
                          cashReceived: '',
                        });
                        setConfirmClearCart(false);
                        focusEntryRow();
                      }}
                      onBlur={() => setConfirmClearCart(false)}
                      className={`min-h-[38px] px-2 text-[11px] font-bold rounded-lg border flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                        confirmClearCart
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{confirmClearCart ? 'تأكيد التفريغ؟' : 'تفريغ'}</span>
                    </button>
                  )}
                </div>

                {/* Live Total + Always-Pinned Save Action */}
                <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 pt-2 lg:pt-0 border-t lg:border-t-0 border-[#EFECE4]">
                  <div className="text-right">
                    <div className="text-[11px] text-[#6B7280] font-mono-num">
                      {activeSession.lines.length} أصناف · ذمة: {formatYER(activeDraftTotals.dueAmount)}
                    </div>
                    <div className="text-lg sm:text-xl font-black font-mono-num text-[#0E7C5B] leading-tight">
                      {formatYER(activeDraftTotals.grandTotal)}
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || activeSession.lines.length === 0}
                    title="اختصار سريع: F9 أو Ctrl+Enter"
                    className="min-h-[44px] px-5 bg-[#0E7C5B] hover:bg-[#0B6449] text-white rounded-xl text-xs sm:text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {submitting ? 'جاري الاعتماد...' : 'اعتماد وإصدار الفاتورة'}
                    </span>
                    <span className="hidden xl:inline text-[10px] font-mono-num bg-white/20 px-1.5 py-0.5 rounded">
                      F9
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </form>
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
                <option value="kuraimi">{WALLET_LABELS.kuraimi}</option>
                <option value="sabacash">{WALLET_LABELS.sabacash}</option>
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
