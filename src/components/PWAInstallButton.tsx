import React from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useAppUpdate, useOnlineStatus } from '../hooks/usePWAInstall';

interface AppUpdateButtonProps {
  variant?: 'light' | 'dark';
  apkUrl?: string;
  compactMobile?: boolean;
}

/**
 * Displays a "تنزيل التحديثات" button ONLY when a newer app update is detected
 * (waiting Service Worker, newer server buildId, or newer appVersion).
 * Renders nothing when the app is already up to date.
 */
export const AppUpdateButton: React.FC<AppUpdateButtonProps> = ({
  variant = 'light',
  compactMobile = false,
}) => {
  const { updateAvailable, latestVersion, applying, applyUpdate } = useAppUpdate();

  if (!updateAvailable) {
    return null;
  }

  const btnStyle =
    variant === 'dark'
      ? 'bg-amber-500 text-stone-950 border-amber-400 hover:bg-amber-400'
      : 'bg-[#0E7C5B] text-white border-[#0E7C5B] hover:bg-[#0B6449]';

  const titleText = latestVersion
    ? `يتوفر تحديث جديد للتطبيق (v${latestVersion}) — اضغط للتنزيل والتحديث`
    : 'يتوفر تحديث جديد للتطبيق — اضغط للتنزيل والتحديث';

  return (
    <button
      type="button"
      disabled={applying}
      onClick={() => void applyUpdate()}
      title={titleText}
      aria-label="تنزيل التحديثات"
      data-testid="app-update-btn"
      className={`inline-flex items-center justify-center gap-1.5 ${
        compactMobile ? 'px-2.5 sm:px-3.5 min-h-[40px]' : 'px-3 sm:px-3.5 min-h-[44px]'
      } py-2 text-xs sm:text-sm font-bold border rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs focus-visible:outline-2 focus-visible:outline-[#0E7C5B] disabled:opacity-70 ${btnStyle}`}
    >
      <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-60" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-current" />
      </span>
      <RefreshCw className={`w-4 h-4 shrink-0 ${applying ? 'animate-spin' : ''}`} />
      <span>
        {applying ? (
          'جاري التحديث...'
        ) : compactMobile ? (
          <>
            <span className="sm:hidden">تحديث</span>
            <span className="hidden sm:inline">تنزيل التحديثات</span>
          </>
        ) : (
          'تنزيل التحديثات'
        )}
      </span>
    </button>
  );
};

// Keep legacy export names mapped cleanly to the conditional update button
// so no "Download App" / APK install UI is ever rendered anywhere.
export const ApkDownloadButton: React.FC<AppUpdateButtonProps> = (props) => (
  <AppUpdateButton {...props} />
);

export const PWAInstallButton: React.FC<AppUpdateButtonProps> = (props) => (
  <AppUpdateButton {...props} />
);

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 right-4 md:left-auto md:right-6 z-40 bg-[#121619] text-white border border-[#B4741E]/50 px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 text-xs font-medium"
    >
      <WifiOff className="w-4 h-4 text-[#D69E2E] shrink-0" />
      <span>
        أنت حالياً دون اتصال بالإنترنت — ستتم مزامنة التغييرات عند عودة الشبكة.
      </span>
    </div>
  );
};
