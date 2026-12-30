import React, { useEffect, useState } from 'react';
import { X, Smartphone } from 'lucide-react';
import { AndroidApkPanel } from './admin/AndroidApkPanel';

export const AndroidApkDownloadModal: React.FC<{
  open: boolean;
  onClose: () => void;
  isAdmin?: boolean;
}> = ({ open, onClose, isAdmin = false }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="تحميل تطبيق أندرويد"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        aria-label="إغلاق"
        onClick={onClose}
      />
      <div className="relative w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl shadow-2xl bg-white">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 py-3 border-b border-stone-100 bg-white/95 backdrop-blur">
          <div className="flex items-center gap-2 font-bold text-stone-800">
            <Smartphone className="h-5 w-5 text-emerald-700" />
            تحميل تطبيق كنز اليمن
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 hover:bg-stone-100 transition"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-3 sm:p-4">
          <AndroidApkPanel isAdmin={isAdmin} />
        </div>
      </div>
    </div>
  );
};

/** Compact trigger button for navbars */
export const AndroidApkNavButton: React.FC<{
  isAdmin?: boolean;
  className?: string;
}> = ({ isAdmin = false, className = '' }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="تحميل تطبيق أندرويد (APK)"
        aria-label="تحميل تطبيق أندرويد"
        className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-2 min-h-[44px] min-w-[44px] justify-center rounded-xl bg-white border border-[#D1CEC5] text-[#0E7C5B] hover:bg-[#ECFDF5] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B] ${className}`}
      >
        <Smartphone className="w-4 h-4 shrink-0" />
        <span className="hidden lg:inline text-xs font-bold">APK</span>
      </button>
      <AndroidApkDownloadModal
        open={open}
        onClose={() => setOpen(false)}
        isAdmin={isAdmin}
      />
    </>
  );
};

export default AndroidApkDownloadModal;
