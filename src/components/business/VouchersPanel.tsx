import React, { useEffect, useState } from 'react';
import {
  FileText,
  Plus,
  Printer,
  Receipt,
  Send,
  X,
} from 'lucide-react';
import type { WalletProvider, StoreAccount, StoreAccountEntry } from '../../types/platform';
import { formatYER, WALLET_LABELS } from '../../utils/commissionEngine';
import { hasStorePermission } from '../../utils/businessEngine';
import type { BusinessCommonProps } from './businessTypes';
import { DocumentExportModal } from './DocumentExportModal';
import { buildVoucherPdfSpec, type PdfDocumentSpec } from '../../utils/pdfExport';

export const VouchersPanel: React.FC<BusinessCommonProps> = ({
  workspace,
  isOnline,
  onRefresh,
  onApiRequest,
  onQueueOffline,
  onSuccessToast,
  onErrorToast,
}) => {
  const { store, accounts, accountEntries, storeRole, permissions } = workspace;
  const memberAccess = {
    storeRole: storeRole === 'platform_admin' ? ('owner' as const) : storeRole,
    permissions,
    active: true,
  };
  const canAccount = hasStorePermission(memberAccess, 'manage_store_accounting');

  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [voucherType, setVoucherType] = useState<'receipt' | 'payment'>('receipt');
  const [partyName, setPartyName] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<WalletProvider>('cod');
  const [contraAccountCode, setContraAccountCode] = useState<string>('4010');
  const [description, setDescription] = useState<string>('');
  const [referenceCode, setReferenceCode] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);

  useEffect(() => {
    if (!voucherModalOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVoucherModalOpen(false);
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [voucherModalOpen]);

  const openVoucherModal = (type: 'receipt' | 'payment') => {
    setVoucherType(type);
    setContraAccountCode(type === 'receipt' ? '4010' : '2010');
    setVoucherModalOpen(true);
  };

  const handleSubmitVoucher = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const cleanAmt = Math.round(Number(amount) || 0);
    if (!partyName.trim() || cleanAmt <= 0 || !description.trim()) {
      onErrorToast('يرجى إدخال اسم الجهة، مبلغ صحيح، ووصف السند.');
      return;
    }

    const payload = {
      voucherType,
      partyName: partyName.trim(),
      amount: cleanAmt,
      paymentMethod,
      contraAccountCode,
      description: description.trim(),
      referenceCode: referenceCode.trim() || undefined,
    };

    if (!isOnline) {
      onQueueOffline(
        store.id,
        'expense',
        `/api/business/${store.id}/vouchers`,
        payload,
        `${voucherType === 'receipt' ? 'سند توريد' : 'سند سحب'} ${partyName.trim()} (${formatYER(cleanAmt)})`
      );
      setPartyName('');
      setAmount('');
      setDescription('');
      setReferenceCode('');
      setVoucherModalOpen(false);
      return;
    }

    setSubmitting(true);
    try {
      await onApiRequest(`/api/business/${store.id}/vouchers`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onSuccessToast(
        voucherType === 'receipt'
          ? 'تم إصدار سند التوريد وترحيله لحسابات المتجر بنجاح.'
          : 'تم إصدار سند السحب وترحيله لحسابات المتجر بنجاح.'
      );
      setPartyName('');
      setAmount('');
      setDescription('');
      setReferenceCode('');
      setVoucherModalOpen(false);
      await onRefresh();
    } catch (err: unknown) {
      onErrorToast(
        err instanceof Error ? err.message : 'تعذر إصدار السند المحاسبي.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const recentVoucherEntries = accountEntries.filter(
    (entry: StoreAccountEntry) =>
      entry.sourceType === 'manual_journal' &&
      (entry.description.includes('سند توريد') || entry.description.includes('سند سحب'))
  );

  return (
    <div className="space-y-4" dir="rtl">
      {/* Compact Header & Issue Buttons */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-base font-bold text-[#121619] flex items-center gap-2">
            <Receipt className="w-5 h-5 text-[#0E7C5B]" />
            <span>سندات القبض والصرف</span>
          </h2>
          <p className="text-xs text-[#4B5563]">
            سندات توريد وسحب مرتبطة بدليل حسابات المتجر وسجل التدقيق آلياً
          </p>
        </div>

        {canAccount ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openVoucherModal('receipt')}
              className="min-h-[42px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>سند توريد (قبض)</span>
            </button>
            <button
              type="button"
              onClick={() => openVoucherModal('payment')}
              className="min-h-[42px] px-4 rounded-xl bg-[#121619] hover:bg-[#272D33] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>سند سحب (صرف)</span>
            </button>
          </div>
        ) : (
          <div className="px-3 py-2 bg-amber-50 text-amber-900 rounded-xl text-xs font-semibold">
            تحتاج صلاحية «إدارة حسابات المتجر» لإصدار السندات.
          </div>
        )}
      </div>

      {/* Recent Vouchers Ledger Entries — Primary Surface */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#121619] flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#0E7C5B]" />
          <span>سجل السندات المصدرة حديثاً ({recentVoucherEntries.length})</span>
        </h3>
        {recentVoucherEntries.length === 0 ? (
          <p className="text-xs text-[#6B7280] py-8 text-center">
            لا توجد سندات قبض أو صرف مسجلة حتى الآن.
          </p>
        ) : (
          <div className="space-y-2">
            {recentVoucherEntries.slice(0, 30).map((entry: StoreAccountEntry) => (
              <div
                key={entry.id}
                className="p-3 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl flex items-center justify-between text-xs gap-3"
              >
                <div className="min-w-0">
                  <div className="font-bold text-[#121619] truncate">{entry.description}</div>
                  <div className="text-[#6B7280] font-mono-num mt-0.5">
                    حساب: {entry.accountName} · {entry.direction === 'debit' ? 'مدين' : 'دائن'} · بواسطة: {entry.createdByName} · {new Date(entry.createdAt).toLocaleString('ar-YE')}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`font-mono-num font-bold ${
                      entry.direction === 'debit' ? 'text-[#0E7C5B]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {entry.direction === 'debit' ? '+' : '-'}{formatYER(entry.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const isRec = entry.description.includes('سند توريد');
                      setExportSpec(
                        buildVoucherPdfSpec({
                          store,
                          voucherType: isRec ? 'receipt' : 'payment',
                          voucherNumber: entry.sourceId || entry.id,
                          partyName:
                            entry.description.split('(')[1]?.split(')')[0] ||
                            (isRec ? 'العميل / المورد' : 'المستفيد'),
                          amount: entry.amount,
                          paymentMethod: 'نقداً من الصندوق / حساب بنكي',
                          contraAccountName: entry.accountName,
                          description: entry.description,
                          actorName: entry.createdByName,
                          createdAt: entry.createdAt,
                        })
                      );
                    }}
                    title="طباعة أو تصدير السند PDF"
                    className="min-h-[34px] px-2.5 rounded-lg border border-[#E2DFD7] hover:border-[#0E7C5B] text-[#4B5563] hover:text-[#0E7C5B] bg-white transition-colors cursor-pointer flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span className="text-[11px] font-medium hidden sm:inline">طباعة</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Voucher Issue Modal */}
      {voucherModalOpen && canAccount && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="إصدار سند قبض أو صرف"
          onClick={(e) => {
            if (e.target === e.currentTarget) setVoucherModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSubmitVoucher}
            className="bg-white border border-[#E2DFD7] rounded-2xl w-full max-w-xl max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
              <div className="flex items-center gap-2 bg-[#F7F6F2] p-1 rounded-xl border border-[#E2DFD7]">
                <button
                  type="button"
                  onClick={() => {
                    setVoucherType('receipt');
                    setContraAccountCode('4010');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    voucherType === 'receipt'
                      ? 'bg-[#0E7C5B] text-white'
                      : 'text-[#4B5563] hover:text-[#121619]'
                  }`}
                >
                  سند توريد (قبض)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVoucherType('payment');
                    setContraAccountCode('2010');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    voucherType === 'payment'
                      ? 'bg-[#121619] text-white'
                      : 'text-[#4B5563] hover:text-[#121619]'
                  }`}
                >
                  سند سحب (صرف)
                </button>
              </div>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={() => setVoucherModalOpen(false)}
                className="w-9 h-9 rounded-xl border border-[#E2DFD7] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="v-party-input" className="block text-xs font-semibold text-[#121619] mb-1.5">
                  {voucherType === 'receipt' ? 'مستلم من / دافع من *' : 'مستفيد إلى / مدفوع إلى *'}
                </label>
                <input
                  id="v-party-input"
                  type="text"
                  required
                  value={partyName}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPartyName(e.target.value)}
                  placeholder={voucherType === 'receipt' ? 'اسم العميل أو الممول' : 'اسم المورد أو المستفيد'}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
                />
              </div>

              <div>
                <label htmlFor="v-amount-input" className="block text-xs font-semibold text-[#121619] mb-1.5">
                  المبلغ (ريال يمني) *
                </label>
                <input
                  id="v-amount-input"
                  type="number"
                  min={1}
                  required
                  value={amount}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl"
                />
              </div>

              <div>
                <label htmlFor="v-payment-method-select" className="block text-xs font-semibold text-[#121619] mb-1.5">
                  طريقة الدفع / الصندوق
                </label>
                <select
                  id="v-payment-method-select"
                  value={paymentMethod}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setPaymentMethod(e.target.value as WalletProvider)}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white"
                >
                  <option value="cod">نقداً من الصندوق (1010)</option>
                  <option value="jaib">{WALLET_LABELS.jaib} (1020)</option>
                  <option value="onecash">{WALLET_LABELS.onecash} (1020)</option>
                </select>
              </div>

              <div>
                <label htmlFor="v-contra-account-select" className="block text-xs font-semibold text-[#121619] mb-1.5">
                  الحساب المقابل (دليل الحسابات)
                </label>
                <select
                  id="v-contra-account-select"
                  value={contraAccountCode}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setContraAccountCode(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-white font-mono-num"
                >
                  {accounts.map((acc: StoreAccount) => (
                    <option key={acc.id} value={acc.code}>
                      {acc.code} - {acc.name} ({acc.accountType})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="v-ref-input" className="block text-xs font-semibold text-[#121619] mb-1.5">
                  رقم المرجع / الإيصال (اختياري)
                </label>
                <input
                  id="v-ref-input"
                  type="text"
                  value={referenceCode}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setReferenceCode(e.target.value)}
                  placeholder="مثال: REF-9941"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl font-mono-num"
                />
              </div>

              <div>
                <label htmlFor="v-desc-input" className="block text-xs font-semibold text-[#121619] mb-1.5">
                  بيان السند والغرض *
                </label>
                <input
                  id="v-desc-input"
                  type="text"
                  required
                  value={description}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDescription(e.target.value)}
                  placeholder="وصف تفصيلي لسبب القبض أو الصرف..."
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm border border-[#D1CEC5] rounded-xl"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2DFD7]">
              <button
                type="button"
                onClick={() => setVoucherModalOpen(false)}
                className="min-h-[42px] px-4 rounded-xl border border-[#D1CEC5] text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`min-h-[42px] px-6 text-xs font-bold text-white rounded-xl flex items-center gap-2 cursor-pointer ${
                  voucherType === 'receipt' ? 'bg-[#0E7C5B] hover:bg-[#0B6449]' : 'bg-[#121619] hover:bg-[#272D33]'
                }`}
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'جاري الإصدار...' : voucherType === 'receipt' ? 'إصدار سند التوريد' : 'إصدار سند السحب'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <DocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />
    </div>
  );
};
