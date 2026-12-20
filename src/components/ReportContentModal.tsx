import React, { useState } from 'react';
import { Flag, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { ContentReportTargetType } from '../types/platform';

interface ReportContentModalProps {
  isOpen: boolean;
  targetType: ContentReportTargetType;
  targetId: string;
  targetTitle: string;
  onClose: () => void;
  onSubmitReport: (payload: {
    targetType: ContentReportTargetType;
    targetId: string;
    reason: string;
    details?: string;
  }) => Promise<{ quarantined?: boolean } | void>;
}

const PRESET_REASONS: string[] = [
  'محتوى غير أخلاقي أو خادش للحياء',
  'سلعة وهمية أو إدخال عبثي غير حقيقي',
  'منتج ممنوع قانونياً أو مخالف للسياسات',
  'سعر غير حقيقي أو محاولة احتيال',
  'صور غير مطابقة أو مكررة',
];

export const ReportContentModal: React.FC<ReportContentModalProps> = ({
  isOpen,
  targetType,
  targetId,
  targetTitle,
  onClose,
  onSubmitReport,
}) => {
  const [selectedReason, setSelectedReason] = useState(PRESET_REASONS[0]);
  const [customReason, setCustomReason] = useState('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedNotice, setSubmittedNotice] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalReason =
      selectedReason === 'other' ? customReason.trim() : selectedReason;
    if (finalReason.length < 3) {
      setError('يرجى تحديد سبب واضح للبلاغ.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await onSubmitReport({
        targetType,
        targetId,
        reason: finalReason,
        details: details.trim() || undefined,
      });
      setSubmittedNotice(
        res && res.quarantined
          ? 'تم استلام البلاغ وعزل العنصر تلقائياً لحين المراجعة الإدارية.'
          : 'شكراً لمساهمتك في أمان المنصة. تم إرسال البلاغ إلى فريق الرقابة للمراجعة.'
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'تعذر إرسال البلاغ، حاول مرة أخرى.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="إبلاغ عن مخالفة"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      dir="rtl"
      data-testid="report-content-modal"
    >
      <div className="w-full max-w-md max-h-[90dvh] flex flex-col bg-white border border-[#E2DFD7] rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2DFD7] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
              <Flag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#121619]">
                إبلاغ عن محتوى مخالف
              </h3>
              <p className="text-[11px] text-[#6B7280] truncate max-w-[240px]">
                {targetTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الإبلاغ"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-[#F7F6F2] text-[#4B5563] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submittedNotice ? (
          <div className="p-6 text-center space-y-4">
            <CheckCircle2 className="w-11 h-11 text-[#0E7C5B] mx-auto" />
            <div className="text-sm font-bold text-[#121619]" data-testid="report-success-msg">
              {submittedNotice}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 text-xs font-bold rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white cursor-pointer"
            >
              حسناً
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1 min-h-0 overscroll-contain kanz-safe-bottom">
            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-bold text-[#121619]">سبب البلاغ</div>
              <div className="space-y-1.5">
                {PRESET_REASONS.map((r) => (
                  <label
                    key={r}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                      selectedReason === r
                        ? 'border-[#0E7C5B] bg-emerald-50/50 font-bold text-[#121619]'
                        : 'border-[#E2DFD7] hover:bg-[#F7F6F2] text-[#4B5563]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="reportReason"
                      checked={selectedReason === r}
                      onChange={() => setSelectedReason(r)}
                      className="accent-[#0E7C5B]"
                    />
                    <span>{r}</span>
                  </label>
                ))}
                <label
                  className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                    selectedReason === 'other'
                      ? 'border-[#0E7C5B] bg-emerald-50/50 font-bold text-[#121619]'
                      : 'border-[#E2DFD7] hover:bg-[#F7F6F2] text-[#4B5563]'
                  }`}
                >
                  <input
                    type="radio"
                    name="reportReason"
                    checked={selectedReason === 'other'}
                    onChange={() => setSelectedReason('other')}
                    className="accent-[#0E7C5B]"
                  />
                  <span>سبب آخر</span>
                </label>
              </div>
            </div>

            {selectedReason === 'other' && (
              <input
                type="text"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder="اكتب سبب البلاغ باختصار..."
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl focus:outline-none focus:border-[#0E7C5B]"
              />
            )}

            <div>
              <label className="block text-xs font-bold text-[#121619] mb-1">
                تفاصيل إضافية (اختياري)
              </label>
              <textarea
                rows={2}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="اشرح المخالفة لمساعدة فريق الرقابة..."
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl focus:outline-none focus:border-[#0E7C5B]"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-xs font-bold rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] text-[#4B5563] hover:text-[#121619] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={submitting}
                data-testid="submit-report-btn"
                className="flex-1 py-2.5 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'جاري الإرسال...' : 'إرسال البلاغ للرقابة'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
