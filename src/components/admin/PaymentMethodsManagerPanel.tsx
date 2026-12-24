import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  Edit3,
  FileSpreadsheet,
  FileText,
  Plus,
  Power,
  Trash2,
} from 'lucide-react';
import type {
  CommissionConfig,
  CustomPaymentMethod,
  PlatformOrder,
  WalletTransaction,
} from '../../types/platform';
import {
  computePaymentAndTaxReport,
  mergePaymentMethods,
} from '../../utils/paymentMethodsEngine';
import { downloadFinancialExcelReport } from '../../utils/excelExport';
import { formatYER } from '../../utils/commissionEngine';

interface PaymentMethodsManagerPanelProps {
  config: CommissionConfig;
  orders: PlatformOrder[];
  transactions: WalletTransaction[];
  onCreateMethod: (
    method: Partial<CustomPaymentMethod>
  ) => Promise<void>;
  onUpdateMethod: (
    id: string,
    patch: Partial<CustomPaymentMethod>
  ) => Promise<void>;
  onDeleteMethod: (id: string) => Promise<void>;
  onSaveTaxVat: (taxVatPercent: number) => Promise<void>;
  onExportPdfReport: () => void;
}

export const PaymentMethodsManagerPanel: React.FC<
  PaymentMethodsManagerPanelProps
> = ({
  config,
  orders,
  transactions,
  onCreateMethod,
  onUpdateMethod,
  onDeleteMethod,
  onSaveTaxVat,
  onExportPdfReport,
}) => {
  const methods = useMemo(
    () => mergePaymentMethods(config.paymentMethods, config),
    [config]
  );
  const report = useMemo(
    () =>
      computePaymentAndTaxReport(
        orders,
        transactions,
        config,
        methods
      ),
    [orders, transactions, config, methods]
  );

  const [taxInput, setTaxInput] = useState(
    String(config.taxVatPercent ?? 0)
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formIcon, setFormIcon] = useState('🏦');
  const [formAccount, setFormAccount] = useState('');
  const [formCurrencies, setFormCurrencies] = useState('YER');
  const [formInstructions, setFormInstructions] = useState('');
  const [formApiRef, setFormApiRef] = useState('');
  const [formRequiresRef, setFormRequiresRef] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setFormCode('');
    setFormName('');
    setFormIcon('🏦');
    setFormAccount('');
    setFormCurrencies('YER');
    setFormInstructions('');
    setFormApiRef('');
    setFormRequiresRef(true);
  };

  const startEdit = (m: CustomPaymentMethod) => {
    setEditingId(m.id);
    setFormCode(m.code);
    setFormName(m.nameAr);
    setFormIcon(m.icon || '💳');
    setFormAccount(m.accountNumber || '');
    setFormCurrencies((m.supportedCurrencies || ['YER']).join(', '));
    setFormInstructions(m.instructions || '');
    setFormApiRef(m.apiIntegrationRef || '');
    setFormRequiresRef(m.requiresReference);
    setErrorMsg('');
    setStatusMsg('');
  };

  const handleSubmitMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const currencies = formCurrencies
        .split(/[,،\s]+/)
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean);

      if (editingId) {
        await onUpdateMethod(editingId, {
          nameAr: formName.trim(),
          icon: formIcon.trim() || '💳',
          accountNumber: formAccount.trim(),
          supportedCurrencies: currencies.length > 0 ? currencies : ['YER'],
          instructions: formInstructions.trim(),
          apiIntegrationRef: formApiRef.trim() || undefined,
          requiresReference: formRequiresRef,
        });
        setStatusMsg('تم تحديث بيانات وسيلة الدفع فوراً.');
      } else {
        await onCreateMethod({
          code: formCode.trim(),
          nameAr: formName.trim(),
          icon: formIcon.trim() || '💳',
          accountNumber: formAccount.trim(),
          supportedCurrencies: currencies.length > 0 ? currencies : ['YER'],
          instructions: formInstructions.trim(),
          apiIntegrationRef: formApiRef.trim() || undefined,
          requiresReference: formRequiresRef,
          active: true,
        });
        setStatusMsg('تمت إضافة وسيلة الدفع الجديدة وإتاحتها للمستخدمين فوراً.');
      }
      resetForm();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر حفظ وسيلة الدفع.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (method: CustomPaymentMethod) => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await onUpdateMethod(method.id, { active: !method.active });
      setStatusMsg(
        !method.active
          ? `تم تفعيل وسيلة الدفع (${method.nameAr}) وإظهارها للعملاء.`
          : `تم إيقاف (${method.nameAr}) مؤقتاً للصيانة وإخفاؤها من الدفع.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تغيير حالة وسيلة الدفع.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Financial & Tax Summary + Excel/PDF Exports */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#121619]">
              التقرير المالي الشامل والضرائب حسب وسائل الدفع
            </h3>
            <p className="text-xs text-[#4B5563]">
              تصدير فوري بصيغة Excel (.xlsx) أصلية و PDF معتمد للإدارة والمحاسبة
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadFinancialExcelReport({
                  orders,
                  transactions,
                  config,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] bg-[#0E7C5B] text-white text-xs font-bold rounded-xl hover:bg-[#0B6449] cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>تصدير Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={onExportPdfReport}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] bg-[#121619] text-white text-xs font-bold rounded-xl hover:bg-[#232A2F] cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#D4A459]" />
              <span>تصدير PDF / طباعة</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
            <div className="text-[#4B5563]">إجمالي حجم التداول</div>
            <div className="text-lg font-bold font-mono-num text-[#121619] mt-1">
              {formatYER(report.activeOrdersVolume)}
            </div>
          </div>
          <div className="p-3.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
            <div className="text-[#4B5563]">إجمالي عمولات المنصة</div>
            <div className="text-lg font-bold font-mono-num text-[#0E7C5B] mt-1">
              {formatYER(report.totalPlatformCommission)}
            </div>
          </div>
          <div className="p-3.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
            <div className="text-[#4B5563]">
              الضرائب التقديرية ({report.taxVatPercent}%)
            </div>
            <div className="text-lg font-bold font-mono-num text-[#B4741E] mt-1">
              {formatYER(report.totalEstimatedTax)}
            </div>
          </div>
          <div className="p-3.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl">
            <div className="text-[#4B5563]">صافي الربح بعد الضريبة</div>
            <div className="text-lg font-bold font-mono-num text-[#121619] mt-1">
              {formatYER(report.netRevenueAfterTax)}
            </div>
          </div>
        </div>

        {/* VAT Tax Rate Editor */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2DFD7]">
          <label
            htmlFor="admin-tax-vat-input"
            className="text-xs font-bold text-[#121619]"
          >
            نسبة الضريبة المطبقة على عمولات المنصة (%):
          </label>
          <input
            id="admin-tax-vat-input"
            type="number"
            min={0}
            max={25}
            step="0.5"
            value={taxInput}
            onChange={(e) => setTaxInput(e.target.value)}
            className="w-24 px-3 py-1.5 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-mono-num"
          />
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onSaveTaxVat(Math.min(25, Math.max(0, Number(taxInput) || 0)));
                setStatusMsg('تم حفظ نسبة الضريبة في الإعدادات المالية.');
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ الضريبة.');
              } finally {
                setBusy(false);
              }
            }}
            className="px-3.5 py-1.5 bg-[#121619] text-white text-xs font-bold rounded-lg cursor-pointer"
          >
            حفظ نسبة الضريبة
          </button>
        </div>

        {/* Breakdown Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right border-collapse">
            <thead>
              <tr className="border-b border-[#E2DFD7] text-[#4B5563]">
                <th className="py-2 px-2">وسيلة الدفع</th>
                <th className="py-2 px-2">الحالة</th>
                <th className="py-2 px-2">الطلبات</th>
                <th className="py-2 px-2">حجم التداول</th>
                <th className="py-2 px-2">العمولة</th>
                <th className="py-2 px-2">الضريبة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2DFD7]">
              {report.byPaymentMethod.map((row) => (
                <tr key={row.code}>
                  <td className="py-2.5 px-2 font-bold text-[#121619]">
                    {row.nameAr}
                  </td>
                  <td className="py-2.5 px-2">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        row.active
                          ? 'bg-[#0E7C5B]/15 text-[#0E7C5B]'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {row.active ? 'مفعلة' : 'موقفة'}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 font-mono-num">{row.orderCount}</td>
                  <td className="py-2.5 px-2 font-mono-num">
                    {formatYER(row.grossVolume)}
                  </td>
                  <td className="py-2.5 px-2 font-mono-num text-[#0E7C5B] font-bold">
                    {formatYER(row.platformCommission)}
                  </td>
                  <td className="py-2.5 px-2 font-mono-num text-[#B4741E]">
                    {formatYER(row.estimatedTaxAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Status / Error Alerts */}
      {statusMsg && (
        <div
          role="status"
          className="p-3 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0B6449] text-xs font-bold rounded-xl"
        >
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs font-bold rounded-xl"
        >
          {errorMsg}
        </div>
      )}

      {/* Payment Methods Grid + Instant Toggle */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-3">
          <h3 className="text-sm font-bold text-[#121619] flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#0E7C5B]" />
            <span>بوابات وحسابات الدفع ({methods.length})</span>
          </h3>
          {methods.map((method) => (
            <div
              key={method.id}
              className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xl shrink-0">{method.icon}</span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#121619] truncate">
                      {method.nameAr}
                    </div>
                    <div className="text-[11px] text-[#4B5563] font-mono-num">
                      {method.code} · العملات:{' '}
                      {(method.supportedCurrencies || ['YER']).join(', ')}
                      {method.accountNumber
                        ? ` · الحساب: ${method.accountNumber}`
                        : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    role="switch"
                    aria-checked={method.active}
                    onClick={() => void handleToggleActive(method)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                      method.active
                        ? 'bg-[#0E7C5B] text-white'
                        : 'bg-[#F7F6F2] border border-[#D1CEC5] text-red-700'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{method.active ? 'مفعلة' : 'موقفة'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(method)}
                    aria-label={`تعديل ${method.nameAr}`}
                    className="p-2 min-h-[38px] min-w-[38px] bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-[#121619] hover:border-[#0E7C5B] cursor-pointer flex items-center justify-center"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  {!method.isCore && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onDeleteMethod(method.id);
                          setStatusMsg(`تم حذف وسيلة الدفع (${method.nameAr}).`);
                        } catch (err) {
                          setErrorMsg(
                            err instanceof Error ? err.message : 'تعذر الحذف.'
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                      aria-label={`حذف ${method.nameAr}`}
                      className="p-2 min-h-[38px] min-w-[38px] bg-red-50 border border-red-200 rounded-xl text-red-700 cursor-pointer flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              {method.instructions && (
                <p className="text-xs text-[#4B5563] bg-[#F7F6F2] px-3 py-2 rounded-xl border border-[#E2DFD7]">
                  {method.instructions}
                </p>
              )}
            </div>
          ))}
        </div>

        {/* Add / Edit Form */}
        <form
          onSubmit={handleSubmitMethod}
          className="lg:col-span-5 bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3 h-fit"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#E2DFD7] pb-3">
            <h3 className="text-sm font-bold text-[#121619] flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-[#0E7C5B]" />
              <span>
                {editingId
                  ? 'تعديل بيانات وسيلة الدفع'
                  : 'إضافة بوابة دفع أو حساب جديد'}
              </span>
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-bold text-[#4B5563] hover:text-[#121619] cursor-pointer"
              >
                إلغاء التعديل
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-[#121619] mb-1">
                الرمز الإنجليزي (Code)
              </label>
              <input
                type="text"
                required={!editingId}
                disabled={Boolean(editingId)}
                value={formCode}
                onChange={(e) => setFormCode(e.target.value)}
                placeholder="cac_bank"
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl font-mono-num disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#121619] mb-1">
                الأيقونة
              </label>
              <input
                type="text"
                value={formIcon}
                onChange={(e) => setFormIcon(e.target.value)}
                placeholder="🏦"
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl text-center"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#121619] mb-1">
              اسم وسيلة الدفع بالعربية
            </label>
            <input
              type="text"
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="بنك التسليف التعاوني (CAC Pay)"
              className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-[#121619] mb-1">
                رقم الحساب / المحفظة
              </label>
              <input
                type="text"
                value={formAccount}
                onChange={(e) => setFormAccount(e.target.value)}
                placeholder="770338281"
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#121619] mb-1">
                العملات المدعومة
              </label>
              <input
                type="text"
                value={formCurrencies}
                onChange={(e) => setFormCurrencies(e.target.value)}
                placeholder="YER, SAR, USD"
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl font-mono-num"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#121619] mb-1">
              مرجع الربط البرمجي (API Integration Ref)
            </label>
            <input
              type="text"
              value={formApiRef}
              onChange={(e) => setFormApiRef(e.target.value)}
              placeholder="CAC-API-GATEWAY-01"
              className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl font-mono-num"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#121619] mb-1">
              تعليمات التحويل للعملاء
            </label>
            <textarea
              rows={3}
              value={formInstructions}
              onChange={(e) => setFormInstructions(e.target.value)}
              placeholder="حوّل إجمالي الطلب إلى رقم الحساب أعلاه ثم أرفق رقم الإشعار المرجعي..."
              className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl resize-none"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[#121619] cursor-pointer">
            <input
              type="checkbox"
              checked={formRequiresRef}
              onChange={(e) => setFormRequiresRef(e.target.checked)}
              className="rounded border-[#D1CEC5]"
            />
            <span>يتطلب إدخال رقم سند / إشعار مرجعي من العميل</span>
          </label>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 min-h-[44px] bg-[#0E7C5B] text-white text-xs sm:text-sm font-bold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 cursor-pointer"
          >
            {busy
              ? 'جاري الحفظ...'
              : editingId
                ? 'حفظ تعديلات وسيلة الدفع'
                : 'إضافة وسيلة الدفع وتفعيلها'}
          </button>
        </form>
      </div>
    </div>
  );
};
