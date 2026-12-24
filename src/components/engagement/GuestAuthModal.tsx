import React, { Suspense, useEffect, useState } from 'react';
import { X, Lock, ArrowLeft } from 'lucide-react';
import type { CommissionConfig, YemenGovernorate, PlatformUser } from '../../types/platform';
import { getProtectedActionPromptAr, type PendingGuestAction } from '../../utils/engagementEngine';

interface GuestAuthSheetProps {
  open: boolean;
  pendingAction: PendingGuestAction | null;
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  mapsApiKey?: string;
  onClose: () => void;
  onAuthSuccess: (user: PlatformUser, updatedConfig?: CommissionConfig, token?: string) => void;
  AuthGatewayComponent: React.ComponentType<{
    governorates: YemenGovernorate[];
    config: CommissionConfig;
    embedded?: boolean;
    mapsApiKey?: string;
    onLoginSuccess: (user: PlatformUser, updatedConfig?: CommissionConfig, token?: string) => void;
    onRegisterSuccess: (user: PlatformUser, token?: string) => void;
  }>;
}

export const GuestAuthSheet: React.FC<GuestAuthSheetProps> = ({
  open,
  pendingAction,
  governorates,
  config,
  mapsApiKey = '',
  onClose,
  onAuthSuccess,
  AuthGatewayComponent,
}) => {
  const [showFullGateway, setShowFullGateway] = useState(!pendingAction);

  useEffect(() => {
    if (open) {
      setShowFullGateway(!pendingAction);
    }
  }, [open, pendingAction]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [open, onClose]);

  if (!open) return null;

  const promptMessage = pendingAction
    ? getProtectedActionPromptAr(pendingAction.kind)
    : 'سجّل دخولك للوصول إلى حسابك والطلبات والمحفظة والمهام اليومية.';

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[180] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="تسجيل الدخول عند الطلب"
      data-testid="guest-auth-sheet"
      onClick={onClose}
    >
      {showFullGateway ? (
        <div
          className="relative w-full max-w-5xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#0F1419] border border-white/10 shadow-2xl kanz-safe-bottom"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="sticky top-0 z-30 flex items-center justify-end px-3 pt-2.5 pb-1 sm:px-4 sm:pt-3 bg-[#0F1419]/90 backdrop-blur-md">
            <button
              type="button"
              onClick={onClose}
              aria-label="العودة للتصفح كضيف"
              data-testid="guest-auth-close-btn"
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white px-3.5 text-xs font-semibold cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
              <span>إغلاق</span>
              <ArrowLeft className="w-3.5 h-3.5 hidden sm:inline" />
            </button>
          </div>
          <Suspense
            fallback={
              <div className="py-16 px-6 text-center text-sm text-stone-300">
                جاري تجهيز بوابة تسجيل الدخول...
              </div>
            }
          >
            <AuthGatewayComponent
              governorates={governorates}
              config={config}
              embedded
              mapsApiKey={mapsApiKey}
              onLoginSuccess={(user, updatedConfig, token) => {
                onAuthSuccess(user, updatedConfig, token);
              }}
              onRegisterSuccess={(user, token) => {
                onAuthSuccess(user, undefined, token);
              }}
            />
          </Suspense>
        </div>
      ) : (
        <div
          className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-6 space-y-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة تسجيل الدخول"
              className="min-w-[44px] min-h-[44px] rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="space-y-1.5">
            <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">
              {pendingAction?.labelAr || 'تسجيل الدخول للمتابعة'}
            </h3>
            <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
              {promptMessage}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowFullGateway(true)}
              className="min-h-[46px] flex-1 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold px-4 transition-colors cursor-pointer"
              data-testid="guest-auth-continue-btn"
            >
              تسجيل الدخول / إنشاء حساب
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] rounded-xl border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-sm font-semibold px-4 hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors cursor-pointer"
            >
              متابعة التصفح كضيف
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
