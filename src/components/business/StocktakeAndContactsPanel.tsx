import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Download,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Search,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  BusinessContact,
  BusinessContactType,
  WalletProvider,
} from '../../types/platform';
import { generateOperationId } from '../../utils/businessEngine';
import { WALLET_LABELS, formatYER } from '../../utils/commissionEngine';
import { buildWhatsAppDebtReminderUrl } from '../../utils/merchantActionHelpers';
import {
  buildContactStatementPdfSpec,
  buildStocktakePdfSpec,
  type PdfDocumentSpec,
} from '../../utils/pdfExport';
import { DocumentExportModal } from './DocumentExportModal';
import type { BusinessCommonProps } from './businessTypes';

export const StocktakePanel: React.FC<BusinessCommonProps> = ({
  workspace,
  onRefresh,
  onApiRequest,
  onSuccessToast,
  onErrorToast,
}) => {
  const { store, products, stocktakes } = workspace;
  const physicalProducts = useMemo(
    () => products.filter((p) => !p.isService && p.trackInventory !== false),
    [products]
  );

  const [creating, setCreating] = useState(false);
  const [notes, setNotes] = useState('');
  const [countsMap, setCountsMap] = useState<
    Record<string, { actualQty: string; reason: string }>
  >({});
  const [saving, setSaving] = useState(false);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);

  const openNewSession = () => {
    const initial: Record<string, { actualQty: string; reason: string }> = {};
    physicalProducts.forEach((p) => {
      initial[p.id] = { actualQty: String(Math.round(p.stockQty ?? 0)), reason: '' };
    });
    setCountsMap(initial);
    setNotes('');
    setCreating(true);
  };

  const submitStocktake = async (approveImmediately: boolean) => {
    const counts = physicalProducts.map((p) => ({
      productId: p.id,
      actualQty: Math.max(
        0,
        Math.round(Number(countsMap[p.id]?.actualQty ?? p.stockQty ?? 0))
      ),
      reason: countsMap[p.id]?.reason?.trim() || undefined,
    }));
    if (counts.length === 0) {
      onErrorToast('لا توجد أصناف مخزنية للجرد.');
      return;
    }
    setSaving(true);
    try {
      await onApiRequest(`/api/business/${store.id}/stocktakes`, {
        method: 'POST',
        body: JSON.stringify({
          counts,
          notes: notes.trim() || undefined,
          approveImmediately,
          operationId: generateOperationId('stk-sess'),
        }),
      });
      onSuccessToast(
        approveImmediately
          ? 'تم اعتماد جلسة الجرد وتطبيق الفوارق على المخزون الموحد.'
          : 'تم حفظ مسودة الجرد بنجاح.'
      );
      setCreating(false);
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر حفظ جلسة الجرد.');
    } finally {
      setSaving(false);
    }
  };

  const handleApproveDraft = async (sessionId: string) => {
    try {
      await onApiRequest(`/api/business/${store.id}/stocktakes/${sessionId}/approve`, {
        method: 'POST',
      });
      onSuccessToast('تم اعتماد الجرد وتحديث الأرصدة.');
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر اعتماد الجرد.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#121619] flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-[#0E7C5B]" />
              <span>جلسات الجرد الفعلي وتسوية الفوارق</span>
            </h2>
            <p className="text-xs text-[#4B5563]">
              يقارن الكمية المسجلة بالكمية الفعلية ويوثق الفارق وسبب التسوية والمعتمد والوقت.
            </p>
          </div>
          {!creating && (
            <button
              type="button"
              onClick={openNewSession}
              className="min-h-[44px] px-4 py-2 bg-[#0E7C5B] text-white text-xs sm:text-sm font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>بدء جلسة جرد جديدة</span>
            </button>
          )}
        </div>

        {creating && (
          <div className="border border-[#A7F3D0] bg-[#FAF9F6] rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#121619]">محضر جرد جديد</h3>
              <button
                type="button"
                onClick={() => setCreating(false)}
                aria-label="إلغاء الجرد"
                className="p-1.5 text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-x-auto border border-[#E2DFD7] rounded-xl bg-white">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#FAF9F6] border-b border-[#E2DFD7]">
                  <tr>
                    <th className="p-2.5">الصنف</th>
                    <th className="p-2.5">المسجل</th>
                    <th className="p-2.5">الفعلي</th>
                    <th className="p-2.5">الفارق</th>
                    <th className="p-2.5">سبب التسوية</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DFD7]">
                  {physicalProducts.map((p) => {
                    const recorded = Math.round(p.stockQty ?? 0);
                    const actualVal = Number(countsMap[p.id]?.actualQty ?? recorded);
                    const variance = (Number.isFinite(actualVal) ? actualVal : recorded) - recorded;
                    return (
                      <tr key={p.id}>
                        <td className="p-2.5 font-semibold text-[#121619]">{p.title}</td>
                        <td className="p-2.5 font-mono-num">
                          {recorded} {p.baseUnit || 'قطعة'}
                        </td>
                        <td className="p-2.5">
                          <input
                            type="number"
                            min={0}
                            value={countsMap[p.id]?.actualQty ?? String(recorded)}
                            onChange={(e) =>
                              setCountsMap((prev) => ({
                                ...prev,
                                [p.id]: {
                                  actualQty: e.target.value,
                                  reason: prev[p.id]?.reason || '',
                                },
                              }))
                            }
                            className="w-24 min-h-[38px] px-2 font-mono-num border border-[#D1CEC5] rounded-lg"
                          />
                        </td>
                        <td
                          className={`p-2.5 font-mono-num font-bold ${
                            variance === 0
                              ? 'text-[#4B5563]'
                              : variance > 0
                                ? 'text-[#0E7C5B]'
                                : 'text-[#B91C1C]'
                          }`}
                        >
                          {variance > 0 ? `+${variance}` : variance}
                        </td>
                        <td className="p-2.5">
                          <input
                            type="text"
                            value={countsMap[p.id]?.reason || ''}
                            onChange={(e) =>
                              setCountsMap((prev) => ({
                                ...prev,
                                [p.id]: {
                                  actualQty: prev[p.id]?.actualQty ?? String(recorded),
                                  reason: e.target.value,
                                },
                              }))
                            }
                            placeholder="اختياري..."
                            className="w-full min-h-[38px] px-2 border border-[#D1CEC5] rounded-lg"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="ملاحظات الجلسة (مثال: الجرد الأسبوعي للمخزن الرئيسي)..."
              className="w-full min-h-[42px] px-3 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white"
            />

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => submitStocktake(false)}
                className="min-h-[42px] px-4 py-2 border border-[#D1CEC5] bg-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                حفظ كمسودة
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => submitStocktake(true)}
                className="min-h-[42px] px-5 py-2 bg-[#0E7C5B] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{saving ? 'جاري الاعتماد...' : 'اعتماد وتطبيق التسوية'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          {stocktakes.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6B7280] border border-dashed border-[#D1CEC5] rounded-xl">
              لا توجد جلسات جرد مسجلة بعد.
            </div>
          ) : (
            stocktakes.map((s) => {
              const isExpanded = expandedSessionId === s.id;
              return (
                <div
                  key={s.id}
                  className="p-4 border border-[#E2DFD7] rounded-xl bg-[#FAF9F6] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-[#121619] font-mono-num">
                        {s.sessionNumber} ·{' '}
                        {s.status === 'approved' ? 'معتمد' : 'مسودة'}
                      </div>
                      <div className="text-xs text-[#4B5563]">
                        أنشأها: {s.createdByName} · {new Date(s.createdAt).toLocaleString('ar-YE')}
                        {s.approvedByName && ` · اعتمدها: ${s.approvedByName}`}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExportSpec(buildStocktakePdfSpec(store, s))
                        }
                        className="min-h-[38px] px-3 py-1.5 bg-white border border-[#D1CEC5] text-[#121619] text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#0E7C5B]" />
                        <span>محضر الجرد PDF / واتساب</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSessionId(isExpanded ? null : s.id)
                        }
                        className="min-h-[38px] px-3 py-1.5 bg-white border border-[#D1CEC5] text-[#121619] text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>إخفاء البنود</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span>عرض البنود ({s.items.length})</span>
                          </>
                        )}
                      </button>
                      {s.status === 'draft' && (
                        <button
                          type="button"
                          onClick={() => handleApproveDraft(s.id)}
                          className="min-h-[38px] px-3 py-1.5 bg-[#0E7C5B] text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          اعتماد الجلسة الآن
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-xs text-[#4B5563]">
                    الأصناف المفحوصة: {s.items.length} · أصناف بفوارق:{' '}
                    {s.items.filter((i) => i.varianceQty !== 0).length}
                    {s.notes && ` · ملاحظات: ${s.notes}`}
                  </div>

                  {isExpanded && (
                    <div className="overflow-x-auto border border-[#E2DFD7] rounded-xl bg-white mt-2">
                      <table className="w-full text-right text-xs">
                        <thead className="bg-[#FAF9F6] border-b border-[#E2DFD7]">
                          <tr>
                            <th className="p-2.5">الصنف</th>
                            <th className="p-2.5">الدفتري</th>
                            <th className="p-2.5">الفعلي</th>
                            <th className="p-2.5">الفارق</th>
                            <th className="p-2.5">سبب التسوية</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2DFD7]">
                          {s.items.map((it) => (
                            <tr key={it.productId}>
                              <td className="p-2.5 font-semibold text-[#121619]">
                                {it.productTitle} ({it.baseUnit})
                              </td>
                              <td className="p-2.5 font-mono-num">{it.recordedQty}</td>
                              <td className="p-2.5 font-mono-num">{it.actualQty}</td>
                              <td
                                className={`p-2.5 font-mono-num font-bold ${
                                  it.varianceQty === 0
                                    ? 'text-[#4B5563]'
                                    : it.varianceQty > 0
                                      ? 'text-[#0E7C5B]'
                                      : 'text-[#B91C1C]'
                                }`}
                              >
                                {it.varianceQty > 0 ? `+${it.varianceQty}` : it.varianceQty}
                              </td>
                              <td className="p-2.5 text-[#4B5563]">{it.reason || 'مطابق'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <DocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />
    </div>
  );
};

interface ContactsPanelProps extends BusinessCommonProps {
  onExportCsv?: () => Promise<void>;
}

export const ContactsPanel: React.FC<ContactsPanelProps> = ({
  workspace,
  onRefresh,
  onApiRequest,
  onExportCsv,
  onSuccessToast,
  onErrorToast,
}) => {
  const { store, contacts, invoices } = workspace;
  const [filterType, setFilterType] = useState<'all' | BusinessContactType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<BusinessContact | null>(null);
  const [settlingContact, setSettlingContact] = useState<BusinessContact | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);

  // Add/Edit Contact Fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [contactType, setContactType] = useState<BusinessContactType>('customer');
  const [companyName, setCompanyName] = useState('');
  const [address, setAddress] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [contactNotes, setContactNotes] = useState('');

  // Settle Balance Fields
  const [settleDirection, setSettleDirection] = useState<'collect' | 'pay'>('collect');
  const [settleAmount, setSettleAmount] = useState('');
  const [settleMethod, setSettleMethod] = useState<WalletProvider>('cod');
  const [settleRef, setSettleRef] = useState('');
  const [settleNote, setSettleNote] = useState('');

  const [csvText, setCsvText] = useState('name,phone,contactType,companyName\n');
  const [saving, setSaving] = useState(false);

  const visibleContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (!c.active) return false;
      if (filterType !== 'all' && c.contactType !== filterType && c.contactType !== 'both') {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.companyName || '').toLowerCase().includes(q)
      );
    });
  }, [contacts, filterType, searchQuery]);

  const openAddModal = () => {
    setEditingContact(null);
    setName('');
    setPhone('');
    setContactType('customer');
    setCompanyName('');
    setAddress('');
    setTaxNumber('');
    setCreditLimit('');
    setContactNotes('');
    setAddOpen(true);
  };

  const openEditModal = (c: BusinessContact) => {
    setEditingContact(c);
    setName(c.name);
    setPhone(c.phone);
    setContactType(c.contactType);
    setCompanyName(c.companyName || '');
    setAddress(c.address || '');
    setTaxNumber(c.taxNumber || '');
    setCreditLimit(c.creditLimit !== undefined ? String(c.creditLimit) : '');
    setContactNotes(c.notes || '');
    setAddOpen(true);
  };

  const openSettleModal = (c: BusinessContact) => {
    setSettlingContact(c);
    const defaultDir: 'collect' | 'pay' =
      c.receivableBalance > 0 ? 'collect' : c.payableBalance > 0 ? 'pay' : c.contactType === 'supplier' ? 'pay' : 'collect';
    setSettleDirection(defaultDir);
    const maxBal = defaultDir === 'collect' ? c.receivableBalance : c.payableBalance;
    setSettleAmount(maxBal > 0 ? String(maxBal) : '');
    setSettleMethod('cod');
    setSettleRef('');
    setSettleNote('');
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        contactType,
        companyName: companyName.trim() || undefined,
        address: address.trim() || undefined,
        taxNumber: taxNumber.trim() || undefined,
        creditLimit: creditLimit.trim() !== '' ? Math.max(0, Math.round(Number(creditLimit))) : undefined,
        notes: contactNotes.trim() || undefined,
      };
      if (editingContact) {
        await onApiRequest(`/api/business/${store.id}/contacts/${editingContact.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onSuccessToast('تم تحديث بيانات جهة التعامل بنجاح.');
      } else {
        await onApiRequest(`/api/business/${store.id}/contacts`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onSuccessToast('تمت إضافة جهة التعامل إلى سجل المتجر.');
      }
      setAddOpen(false);
      setEditingContact(null);
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر حفظ جهة التعامل.');
    } finally {
      setSaving(false);
    }
  };

  const handleSettleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settlingContact) return;
    const cleanAmt = Math.round(Number(settleAmount) || 0);
    if (cleanAmt <= 0) {
      onErrorToast('أدخل مبلغ التسوية الصحيح.');
      return;
    }
    setSaving(true);
    try {
      await onApiRequest(`/api/business/${store.id}/contacts/${settlingContact.id}/settle`, {
        method: 'POST',
        body: JSON.stringify({
          direction: settleDirection,
          amount: cleanAmt,
          paymentMethod: settleMethod,
          referenceCode: settleRef.trim() || undefined,
          note: settleNote.trim() || undefined,
        }),
      });
      onSuccessToast(
        settleDirection === 'collect'
          ? `تم تحصيل ${formatYER(cleanAmt)} من ${settlingContact.name} وترحيلها.`
          : `تم سداد ${formatYER(cleanAmt)} للمورد ${settlingContact.name} وترحيلها.`
      );
      setSettlingContact(null);
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر تسجيل التسوية.');
    } finally {
      setSaving(false);
    }
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await onApiRequest<{ importedCount: number }>(
        `/api/business/${store.id}/contacts/import`,
        {
          method: 'POST',
          body: JSON.stringify({ csvText }),
        }
      );
      onSuccessToast(`تم استيراد ${res.importedCount} سجل بنجاح بعد التحقق الأمني.`);
      setImportOpen(false);
      await onRefresh();
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'فشل استيراد ملف CSV.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      if (onExportCsv) {
        await onExportCsv();
        onSuccessToast('تم تصدير سجل العملاء والموردين بصيغة CSV آمنة.');
        return;
      }
      const res = await fetch(`/api/business/${store.id}/contacts/export`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('تعذر تصدير البيانات.');
      const text = await res.text();
      const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `contacts-${store.id}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onSuccessToast('تم تصدير سجل العملاء والموردين بصيغة CSV آمنة.');
    } catch (err) {
      onErrorToast(err instanceof Error ? err.message : 'تعذر التصدير.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#121619] flex items-center gap-2">
              <Users className="w-5 h-5 text-[#0E7C5B]" />
              <span>سجل العملاء والموردين والأرصدة المستحقة</span>
            </h2>
            <p className="text-xs text-[#4B5563]">
              معزول بالكامل على مستوى هذا المتجر فقط.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[42px] px-3 py-2 border border-[#D1CEC5] rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>تصدير CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="min-h-[42px] px-3 py-2 border border-[#D1CEC5] rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>استيراد CSV</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="min-h-[42px] px-4 py-2 bg-[#0E7C5B] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة عميل / مورد</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-[#F7F6F2] rounded-xl border border-[#E2DFD7] w-fit">
            {(['all', 'customer', 'supplier'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                  filterType === t ? 'bg-white text-[#121619] shadow-xs' : 'text-[#4B5563]'
                }`}
              >
                {t === 'all' ? 'الكل' : t === 'customer' ? 'العملاء' : 'الموردون'}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالاسم أو الهاتف أو الشركة..."
              aria-label="بحث في العملاء والموردين"
              className="w-full min-h-[40px] pr-9 pl-3 py-1.5 text-xs border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
            />
          </div>
        </div>

        {/* Mobile Contacts Cards */}
        <div className="md:hidden space-y-2.5">
          {visibleContacts.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#6B7280] border border-dashed border-[#D1CEC5] rounded-xl">
              لا توجد جهات تعامل مطابقة.
            </div>
          ) : (
            visibleContacts.map((c) => (
              <div
                key={c.id}
                className="p-3.5 border border-[#E2DFD7] rounded-xl bg-[#FAF9F6] space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-[#121619]">{c.name}</div>
                    {c.companyName && (
                      <div className="text-[#6B7280]">{c.companyName}</div>
                    )}
                    <div className="font-mono-num text-[#4B5563] mt-0.5">{c.phone}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-white border border-[#E2DFD7] text-[11px] text-[#4B5563] shrink-0">
                    {c.contactType === 'customer'
                      ? 'عميل'
                      : c.contactType === 'supplier'
                        ? 'مورد'
                        : 'عميل ومورد'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-[#E2DFD7] font-mono-num">
                  <div>
                    <div className="text-[10px] text-[#6B7280]">لنا (عميل)</div>
                    <div className="font-bold text-[#0E7C5B]">{formatYER(c.receivableBalance)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#6B7280]">علينا (مورد)</div>
                    <div className="font-bold text-[#B91C1C]">{formatYER(c.payableBalance)}</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setExportSpec(buildContactStatementPdfSpec(store, c, invoices))
                    }
                    className="px-2.5 py-1.5 bg-white border border-[#D1CEC5] rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#0E7C5B]" />
                    <span>كشف حساب</span>
                  </button>
                  {(c.receivableBalance > 0 || c.payableBalance > 0) && (
                    <button
                      type="button"
                      onClick={() => openSettleModal(c)}
                      className="px-2.5 py-1.5 bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      <span>تسوية / سداد</span>
                    </button>
                  )}
                  {(() => {
                    const waUrl = buildWhatsAppDebtReminderUrl({
                      phone: c.phone,
                      storeName: store.name,
                      contactName: c.name,
                      balanceYer:
                        c.receivableBalance > 0 ? c.receivableBalance : c.payableBalance,
                      direction: c.receivableBalance > 0 ? 'receivable' : 'payable',
                    });
                    if (!waUrl) return null;
                    return (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 bg-[#F0FDF4] border border-[#86EFAC] text-[#15803D] rounded-lg text-xs font-semibold flex items-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>تذكير واتساب</span>
                      </a>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => openEditModal(c)}
                    className="px-2.5 py-1.5 bg-white border border-[#D1CEC5] rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>تعديل</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto border border-[#E2DFD7] rounded-xl">
          <table className="w-full text-right text-xs sm:text-sm">
            <thead className="bg-[#FAF9F6] text-[#4B5563] border-b border-[#E2DFD7]">
              <tr>
                <th className="p-3">الاسم / الشركة</th>
                <th className="p-3">النوع</th>
                <th className="p-3">الهاتف</th>
                <th className="p-3">لنا (ذمم عملاء)</th>
                <th className="p-3">علينا (مستحق موردين)</th>
                <th className="p-3">إجراءات وكشف حساب</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2DFD7] bg-white">
              {visibleContacts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-[#6B7280]">
                    لا توجد جهات تعامل مطابقة.
                  </td>
                </tr>
              ) : (
                visibleContacts.map((c) => (
                  <tr key={c.id} className="hover:bg-[#FAF9F6]">
                    <td className="p-3">
                      <div className="font-bold text-[#121619]">{c.name}</div>
                      {c.companyName && (
                        <div className="text-xs text-[#6B7280]">{c.companyName}</div>
                      )}
                      {c.creditLimit !== undefined && c.creditLimit > 0 && (
                        <div className="text-[11px] font-mono-num text-[#4B5563]">
                          سقف الائتمان: {formatYER(c.creditLimit)}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-xs text-[#4B5563]">
                      {c.contactType === 'customer'
                        ? 'عميل'
                        : c.contactType === 'supplier'
                          ? 'مورد'
                          : 'عميل ومورد'}
                    </td>
                    <td className="p-3 font-mono-num text-xs">{c.phone}</td>
                    <td className="p-3 font-mono-num font-bold text-[#0E7C5B]">
                      {formatYER(c.receivableBalance)}
                    </td>
                    <td className="p-3 font-mono-num font-bold text-[#B91C1C]">
                      {formatYER(c.payableBalance)}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setExportSpec(
                              buildContactStatementPdfSpec(store, c, invoices)
                            )
                          }
                          className="px-2.5 py-1.5 bg-white border border-[#D1CEC5] rounded-lg text-xs font-semibold flex items-center gap-1 hover:bg-[#F7F6F2] cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#0E7C5B]" />
                          <span>كشف حساب PDF / واتساب</span>
                        </button>
                        {(c.receivableBalance > 0 || c.payableBalance > 0) && (
                          <button
                            type="button"
                            onClick={() => openSettleModal(c)}
                            className="px-2.5 py-1.5 bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Wallet className="w-3.5 h-3.5" />
                            <span>تسوية / سداد</span>
                          </button>
                        )}
                        {(() => {
                          const waUrl = buildWhatsAppDebtReminderUrl({
                            phone: c.phone,
                            storeName: store.name,
                            contactName: c.name,
                            balanceYer:
                              c.receivableBalance > 0 ? c.receivableBalance : c.payableBalance,
                            direction: c.receivableBalance > 0 ? 'receivable' : 'payable',
                          });
                          if (!waUrl) return null;
                          return (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 bg-[#F0FDF4] border border-[#86EFAC] text-[#15803D] rounded-lg text-xs font-semibold flex items-center gap-1"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>تذكير واتساب</span>
                            </a>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          className="px-2.5 py-1.5 border border-[#D1CEC5] rounded-lg text-xs font-semibold flex items-center gap-1 hover:bg-[#F7F6F2] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {addOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveContact}
            className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-3 my-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
              <h3 className="text-base font-bold">
                {editingContact ? `تعديل بيانات ${editingContact.name}` : 'إضافة عميل / مورد'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setAddOpen(false);
                  setEditingContact(null);
                }}
                aria-label="إغلاق"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl hover:bg-[#FAF9F6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">الاسم الكامل *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="الاسم الكامل"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">رقم الهاتف *</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="77xxxxxxx"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">التصنيف</label>
                  <select
                    value={contactType}
                    onChange={(e) => setContactType(e.target.value as BusinessContactType)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                  >
                    <option value="customer">عميل</option>
                    <option value="supplier">مورد</option>
                    <option value="both">عميل ومورد</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">اسم الشركة / المحل (اختياري)</label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="اختياري"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">العنوان (اختياري)</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="المدينة، الشارع"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#E2DFD7]">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">الرقم الضريبي (اختياري)</label>
                  <input
                    type="text"
                    value={taxNumber}
                    onChange={(e) => setTaxNumber(e.target.value)}
                    placeholder="اختياري"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">سقف الائتمان (ر.ي)</label>
                  <input
                    type="number"
                    min={0}
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">ملاحظات إضافية (اختياري)</label>
                <input
                  type="text"
                  value={contactNotes}
                  onChange={(e) => setContactNotes(e.target.value)}
                  placeholder="أي تفاصيل أو شروط تعامل"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E2DFD7]">
              <button
                type="button"
                onClick={() => {
                  setAddOpen(false);
                  setEditingContact(null);
                }}
                className="min-h-[44px] px-4 py-2 border border-[#D1CEC5] rounded-xl text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 py-2 bg-[#0E7C5B] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                {saving ? 'جاري الحفظ...' : 'حفظ'}
              </button>
            </div>
          </form>
        </div>
      )}

      {settlingContact && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSettleSubmit}
            className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
              <h3 className="text-base font-bold text-[#121619] flex items-center gap-2">
                <Wallet className="w-5 h-5 text-[#0E7C5B]" />
                <span>تسوية رصيد: {settlingContact.name}</span>
              </h3>
              <button
                type="button"
                onClick={() => setSettlingContact(null)}
                aria-label="إغلاق"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl hover:bg-[#FAF9F6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs font-mono-num">
              <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46]">
                لنا عليه: {formatYER(settlingContact.receivableBalance)}
              </div>
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[#B91C1C]">
                علينا له: {formatYER(settlingContact.payableBalance)}
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSettleDirection('collect');
                  setSettleAmount(String(settlingContact.receivableBalance));
                }}
                disabled={settlingContact.receivableBalance <= 0}
                className={`flex-1 min-h-[44px] rounded-xl text-xs font-semibold border cursor-pointer disabled:opacity-40 ${
                  settleDirection === 'collect'
                    ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                    : 'bg-white border-[#D1CEC5]'
                }`}
              >
                تحصيل من عميل
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettleDirection('pay');
                  setSettleAmount(String(settlingContact.payableBalance));
                }}
                disabled={settlingContact.payableBalance <= 0}
                className={`flex-1 min-h-[44px] rounded-xl text-xs font-semibold border cursor-pointer disabled:opacity-40 ${
                  settleDirection === 'pay'
                    ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                    : 'bg-white border-[#D1CEC5]'
                }`}
              >
                سداد لمورد
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">مبلغ التسوية (ر.ي) *</label>
                <input
                  type="number"
                  min={1}
                  max={
                    settleDirection === 'collect'
                      ? settlingContact.receivableBalance
                      : settlingContact.payableBalance
                  }
                  required
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">طريقة الدفع / الصندوق</label>
                <select
                  value={settleMethod}
                  onChange={(e) => setSettleMethod(e.target.value as WalletProvider)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                >
                  <option value="cod">نقداً بالصندوق</option>
                  <option value="jaib">{WALLET_LABELS.jaib}</option>
                  <option value="onecash">{WALLET_LABELS.onecash}</option>
                  <option value="jawali">{WALLET_LABELS.jawali}</option>
                  <option value="floosak">{WALLET_LABELS.floosak}</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">رقم الحوالة / المرجع (اختياري)</label>
              <input
                type="text"
                value={settleRef}
                onChange={(e) => setSettleRef(e.target.value)}
                placeholder="رقم المرجع البنكي"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">ملاحظة (اختياري)</label>
              <input
                type="text"
                value={settleNote}
                onChange={(e) => setSettleNote(e.target.value)}
                placeholder="بيان التسوية"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E2DFD7]">
              <button
                type="button"
                onClick={() => setSettlingContact(null)}
                className="min-h-[44px] px-4 py-2 border border-[#D1CEC5] rounded-xl text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 py-2 bg-[#0E7C5B] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                {saving ? 'جاري الترحيل...' : 'تأكيد التسوية'}
              </button>
            </div>
          </form>
        </div>
      )}

      {importOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleImportCsv}
            className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">استيراد العملاء والموردين (CSV)</h3>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                aria-label="إغلاق"
                className="p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#4B5563]">
              الأعمدة المدعومة: <code>name, phone, contactType, companyName, address</code>. يتم فحص الملف وتحييد صيغ الأوامر قبل الإدخال.
            </p>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  if (f.size > 512 * 1024) {
                    onErrorToast('حجم الملف يجب أن لا يتجاوز 512 كيلوبايت.');
                    return;
                  }
                  setCsvText(await f.text());
                }
              }}
              className="text-xs"
            />
            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full p-3 text-xs font-mono-num border border-[#D1CEC5] rounded-xl"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="min-h-[42px] px-4 py-2 border border-[#D1CEC5] rounded-xl text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-5 py-2 bg-[#0E7C5B] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                {saving ? 'جاري الفحص والاستيراد...' : 'تنفيذ الاستيراد'}
              </button>
            </div>
          </form>
        </div>
      )}

      <DocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />
    </div>
  );
};
