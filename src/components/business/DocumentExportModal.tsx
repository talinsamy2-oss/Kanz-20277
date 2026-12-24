import React, { useEffect, useState } from 'react';
import { getAuthBearerHeaders } from '../../services/localAppStorage';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Download,
  FileText,
  MessageCircle,
  Printer,
  Send,
  Share2,
  X,
} from 'lucide-react';
import {
  buildDocumentWhatsAppText,
  buildWhatsAppUrl,
  formatYemenWhatsAppPhone,
  renderPdfDocumentToBlob,
  triggerBlobDownload,
  type PdfDocumentSpec,
} from '../../utils/pdfExport';

interface Props {
  spec: PdfDocumentSpec | null;
  onClose: () => void;
  onDispatched?: () => void;
}

export const DocumentExportModal: React.FC<Props> = ({
  spec,
  onClose,
  onDispatched,
}) => {
  const [sendToWhatsapp, setSendToWhatsapp] = useState(true);
  const [waPhone, setWaPhone] = useState('');
  const [waMessage, setWaMessage] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [dispatchedDone, setDispatchedDone] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!spec) return;
    setWaPhone(spec.whatsappDefaultPhone || '');
    setWaMessage(buildDocumentWhatsAppText(spec));
    setSendToWhatsapp(true);
    setDispatchedDone(false);
    setFeedback(null);
  }, [spec?.id]);

  if (!spec) return null;

  const normalizedWaPhone = formatYemenWhatsAppPhone(waPhone);
  const waHref = buildWhatsAppUrl(waPhone, waMessage);

  const canUseWebFileShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleDownloadPdf = async (silentOnSuccess = false) => {
    setDownloading(true);
    if (!silentOnSuccess) setFeedback(null);
    try {
      const blob = await renderPdfDocumentToBlob(spec);
      triggerBlobDownload(blob, spec.fileName);
      setFeedback({
        type: 'success',
        text: `تم إنشاء وتنزيل ملف PDF (${spec.fileName}) بنجاح.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'تعذر توليد ملف PDF في المتصفح.',
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleNativeSharePdf = async () => {
    setSharing(true);
    setFeedback(null);
    try {
      const blob = await renderPdfDocumentToBlob(spec);
      const file = new File([blob], spec.fileName, { type: 'application/pdf' });
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (nav.canShare && nav.canShare({ files: [file] })) {
        await nav.share({
          files: [file],
          title: spec.title,
          text: waMessage,
        });
        setFeedback({
          type: 'success',
          text: 'تمت مشاركة ملف PDF عبر تطبيقات الجهاز.',
        });
      } else {
        triggerBlobDownload(blob, spec.fileName);
        setFeedback({
          type: 'success',
          text: 'المتصفح لا يدعم إرفاق الملفات مباشرة، تم تحميل ملف PDF لجهازك.',
        });
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setSharing(false);
        return;
      }
      setFeedback({
        type: 'error',
        text: 'تعذر مشاركة الملف تلقائياً، يمكنك تحميل PDF واستخدام رابط الواتساب.',
      });
    } finally {
      setSharing(false);
    }
  };

  const handleDispatchToPlatform = async () => {
    setDispatching(true);
    setFeedback(null);
    try {
      const headers = getAuthBearerHeaders({
        'Content-Type': 'application/json',
      });
      const res = await fetch('/api/documents/dispatch', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          docNumber: spec.docNumber,
          docType: spec.kind,
          title: spec.title,
          issuerName: spec.issuerName,
          storeId: spec.metadata?.storeId,
          orderId: spec.metadata?.orderId,
          recipientName: spec.recipientName,
          recipientPhone: spec.recipientPhone,
          totalAmount: spec.metadata?.totalAmount,
          summaryText: waMessage || buildDocumentWhatsAppText(spec),
          targetChannel: spec.metadata?.orderId ? 'all' : 'admin_archive',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'تعذر إرسال المستند إلى النظام الأساسي.');
      }
      setDispatchedDone(true);
      setFeedback({
        type: 'success',
        text: spec.metadata?.orderId
          ? `تم إرسال المستند (${spec.docNumber}) إلى نظام التطبيق الأساسي ومحادثة الطلب بنجاح.`
          : `تم إرسال وحفظ المستند (${spec.docNumber}) في سجل الوثائق المركزي لنظام التطبيق الأساسي بنجاح.`,
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('kanz:document-dispatched', { detail: data.dispatch })
        );
        window.dispatchEvent(
          new CustomEvent('wasla:document-dispatched', { detail: data.dispatch })
        );
      }
      onDispatched?.();
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'تعذر الاتصال بخادم نظام كنز اليمن لإرسال المستند.',
      });
    } finally {
      setDispatching(false);
    }
  };

  const modalContent = (
    <div
      className="wasla-export-portal fixed inset-0 z-[70] bg-black/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      dir="rtl"
    >
      <div className="wasla-export-modal-card bg-[#F7F6F2] border border-[#E2DFD7] rounded-2xl w-full max-w-4xl max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Bar (hidden in print) */}
        <div className="no-print bg-white border-b border-[#E2DFD7] px-4 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#0E7C5B] flex items-center justify-center shrink-0">
              <FileText size={20} />
            </div>
            <div className="min-w-0">
              <h2
                id="export-modal-title"
                className="font-bold text-sm sm:text-base text-[#121619] truncate"
              >
                {spec.title} ({spec.docNumber})
              </h2>
              <p className="text-xs text-gray-500 truncate">
                معاينة المستند · تصدير PDF · طباعة مباشرة · إرسال للنظام الأساسي والواتساب
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الطباعة والتصدير"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E2DFD7] flex items-center justify-center text-gray-600 hover:bg-gray-100 shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="wasla-export-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-5 space-y-4">
          {/* Quick Export Actions & WhatsApp Prompt */}
          <div className="no-print bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={downloading}
                onClick={() => void handleDownloadPdf(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0E7C5B] hover:bg-[#095C43] text-white text-sm font-bold flex items-center gap-2 disabled:opacity-60"
              >
                <Download size={17} />
                {downloading ? 'جاري إنشاء PDF...' : 'تحميل ملف PDF'}
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#121619] hover:bg-black text-white text-sm font-bold flex items-center gap-2"
              >
                <Printer size={17} />
                طباعة مباشرة
              </button>

              <button
                type="button"
                disabled={dispatching}
                onClick={() => void handleDispatchToPlatform()}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-colors disabled:opacity-60 ${
                  dispatchedDone
                    ? 'bg-sky-50 border border-sky-300 text-sky-900'
                    : 'bg-sky-600 hover:bg-sky-700 text-white'
                }`}
              >
                <Send size={16} />
                {dispatching
                  ? 'جاري الإرسال...'
                  : dispatchedDone
                  ? 'تم الإرسال للنظام الأساسي ✓'
                  : 'إرسال لنظام التطبيق الأساسي'}
              </button>

              {canUseWebFileShare && (
                <button
                  type="button"
                  disabled={sharing}
                  onClick={() => void handleNativeSharePdf()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-[#121619] text-sm font-bold flex items-center gap-2 disabled:opacity-60"
                >
                  <Share2 size={17} />
                  {sharing ? 'جاري التحضير...' : 'مشاركة PDF'}
                </button>
              )}
            </div>

            {feedback && (
              <div
                role="status"
                className={`rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold flex items-center gap-2 ${
                  feedback.type === 'success'
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border border-rose-200 text-rose-900'
                }`}
              >
                <CheckCircle2 size={16} className="shrink-0" />
                <span>{feedback.text}</span>
              </div>
            )}

            {/* Explicit WhatsApp Option */}
            <div className="border-t border-[#EAE7E0] pt-3 space-y-3">
              <label className="flex items-center gap-3 cursor-pointer select-none min-h-[44px]">
                <input
                  type="checkbox"
                  checked={sendToWhatsapp}
                  onChange={(e) => setSendToWhatsapp(e.target.checked)}
                  className="w-5 h-5 accent-[#0E7C5B] rounded"
                />
                <div className="flex items-center gap-2">
                  <MessageCircle size={18} className="text-[#0E7C5B]" />
                  <span className="text-sm font-bold text-[#121619]">
                    هل تريد إرسال هذا المستند إلى الواتساب؟
                  </span>
                </div>
              </label>

              {sendToWhatsapp && (
                <div className="bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl p-3 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">
                        رقم واتساب المستلم (اختياري)
                      </label>
                      <input
                        type="tel"
                        value={waPhone}
                        onChange={(e) => setWaPhone(e.target.value)}
                        placeholder="مثال: 771223344 (أو اتركه فارغاً للاختيار)"
                        className="w-full min-h-[44px] bg-white border border-[#E2DFD7] rounded-xl px-3 text-sm font-mono-num"
                      />
                      <p className="text-[11px] text-gray-500 mt-1">
                        {normalizedWaPhone
                          ? `سيتم فتح المحادثة مع الرقم: +${normalizedWaPhone}`
                          : 'بدون رقم محدد، سيفتح الواتساب لتختار جهة الاتصال بنفسك.'}
                      </p>
                    </div>
                    <div className="flex flex-col justify-end">
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => void handleDownloadPdf(true)}
                        className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1EB958] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors text-center"
                      >
                        <MessageCircle size={18} />
                        تحميل PDF + فتح محادثة الواتساب
                      </a>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">
                      ملخص الرسالة المرسلة مع المستند
                    </label>
                    <textarea
                      rows={3}
                      value={waMessage}
                      onChange={(e) => setWaMessage(e.target.value)}
                      className="w-full bg-white border border-[#E2DFD7] rounded-xl p-2.5 text-xs leading-relaxed"
                    />
                    <p className="text-[11px] text-gray-500 mt-1">
                      عند الضغط على زر الواتساب سيتم تحميل نسخة الـ PDF لجهازك تلقائياً لتتمكن من إرفاقها في المحادثة بجانب الملخص الجاهز.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Printable Clean Document Preview */}
          <div className="wasla-print-document bg-white border border-[#E2DFD7] rounded-2xl p-5 sm:p-7 space-y-5 shadow-xs">
            {/* Document Brand Banner */}
            <div className="bg-[#0E7C5B] text-white rounded-xl p-4 sm:p-5 flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs text-emerald-100 font-semibold">
                  {spec.brandTitle}
                  {spec.brandSubtitle ? ` · ${spec.brandSubtitle}` : ''}
                </div>
                <h3 className="text-lg sm:text-xl font-bold mt-1">{spec.title}</h3>
                {spec.subtitle && (
                  <p className="text-xs sm:text-sm text-emerald-50 mt-0.5">{spec.subtitle}</p>
                )}
              </div>
              <div className="text-left">
                <div className="text-base sm:text-lg font-bold font-mono-num">
                  {spec.docNumber}
                </div>
                <div className="text-xs text-emerald-100 mt-0.5">{spec.dateLabel}</div>
              </div>
            </div>

            {/* Issuer & Recipient */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl p-3.5">
                <div className="text-xs text-gray-500">الجهة المصدرة</div>
                <div className="font-bold text-sm sm:text-base text-[#121619] mt-0.5">
                  {spec.issuerName}
                </div>
                {spec.issuerSub && (
                  <div className="text-xs text-gray-600 mt-0.5">{spec.issuerSub}</div>
                )}
              </div>

              <div className="bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl p-3.5">
                <div className="text-xs text-gray-500">الطرف المستلم / الموضوع</div>
                <div className="font-bold text-sm sm:text-base text-[#121619] mt-0.5">
                  {spec.recipientName || 'سجل عام'}
                </div>
                {spec.recipientPhone && (
                  <div className="text-xs text-gray-600 mt-0.5 font-mono-num">
                    هاتف: {spec.recipientPhone}
                  </div>
                )}
              </div>
            </div>

            {/* Meta Grid */}
            {spec.metaPairs.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl p-3">
                {spec.metaPairs.map((pair, idx) => (
                  <div key={idx}>
                    <div className="text-[11px] text-gray-500">{pair.label}</div>
                    <div className="text-xs sm:text-sm font-bold text-[#121619] mt-0.5 tabular-nums">
                      {pair.value}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Summary KPI Strip */}
            {spec.summaryBoxes && spec.summaryBoxes.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {spec.summaryBoxes.map((box, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl p-3 border ${
                      box.tone === 'emerald'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : box.tone === 'amber'
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : box.tone === 'rose'
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : 'bg-[#FAF9F6] border-[#E2DFD7] text-[#121619]'
                    }`}
                  >
                    <div className="text-[11px] opacity-80">{box.label}</div>
                    <div className="text-sm sm:text-base font-bold mt-1 font-mono-num">
                      {box.value}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Data Table */}
            {spec.columns.length > 0 && (
              <div className="border border-[#E2DFD7] rounded-xl overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse">
                  <thead className="bg-[#121619] text-white">
                    <tr>
                      {spec.columns.map((col) => (
                        <th
                          key={col.key}
                          className={`py-2.5 px-3 font-semibold ${
                            col.align === 'center'
                              ? 'text-center'
                              : col.align === 'left'
                              ? 'text-left'
                              : 'text-right'
                          }`}
                        >
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {spec.rows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={spec.columns.length}
                          className="py-6 text-center text-gray-500 bg-[#FAF9F6]"
                        >
                          لا توجد بنود أو حركات مسجلة في هذا النطاق.
                        </td>
                      </tr>
                    ) : (
                      spec.rows.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className={
                            rIdx % 2 === 0
                              ? 'bg-white border-t border-[#EAE7E0]'
                              : 'bg-[#FAF9F6] border-t border-[#EAE7E0]'
                          }
                        >
                          {spec.columns.map((col) => (
                            <td
                              key={col.key}
                              className={`py-2.5 px-3 ${
                                col.isNumeric ? 'font-mono-num' : ''
                              } ${
                                col.align === 'center'
                                  ? 'text-center'
                                  : col.align === 'left'
                                  ? 'text-left'
                                  : 'text-right'
                              }`}
                            >
                              {row[col.key] ?? '—'}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Totals & Notes */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4">
              {spec.notes ? (
                <div className="flex-1 bg-[#FFFDF7] border border-[#E2DFD7] rounded-xl p-3.5 text-xs text-gray-700 leading-relaxed">
                  <span className="font-bold text-[#121619]">ملاحظات: </span>
                  {spec.notes}
                </div>
              ) : (
                <div className="flex-1" />
              )}

              {spec.totals && spec.totals.length > 0 && (
                <div className="w-full sm:w-80 bg-[#F7F6F2] border border-[#D6D2C9] rounded-xl p-3.5 space-y-2">
                  {spec.totals.map((tot, idx) => (
                    <div
                      key={idx}
                      className={`flex items-center justify-between gap-3 text-xs sm:text-sm ${
                        tot.highlight
                          ? 'text-[#0E7C5B] font-bold text-sm sm:text-base pt-1 border-t border-[#D6D2C9]'
                          : 'text-[#121619] font-semibold'
                      }`}
                    >
                      <span>{tot.label}</span>
                      <span className="font-mono-num">{tot.value}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[#EAE7E0] pt-3 flex items-center justify-between text-[11px] text-gray-500">
              <span>{spec.footerNote || 'صادر إلكترونياً عبر منصة كنز اليمن'}</span>
              <span>التاريخ: {spec.dateLabel}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};

