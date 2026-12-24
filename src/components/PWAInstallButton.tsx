import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import {
  APP_UPDATE_EVENT,
  canSafelyAutoReloadNow,
  useAppUpdate,
  useOnlineStatus,
} from '../hooks/usePWAInstall';
import { hasServerBuildChanged, parseSyncEventPayload } from '../utils/syncHelper';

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

/**
 * Watches for post-redeploy updates in real time (even for guest visitors) and
 * automatically applies them cleanly without interrupting active text entry.
 */
export const AppAutoUpdateWatcher: React.FC<{ enableGuestStream?: boolean }> = ({
  enableGuestStream = false,
}) => {
  const { updateAvailable, latestBuildId, applying, applyUpdate } = useAppUpdate();
  const [deferredForTyping, setDeferredForTyping] = useState(false);
  const autoTimerRef = useRef<number | null>(null);
  const applyUpdateRef = useRef(applyUpdate);
  applyUpdateRef.current = applyUpdate;

  // Lightweight SSE listener for production guest visitors; stops cleanly if proxy closes SSE to avoid rate-limit storms
  useEffect(() => {
    if (
      !enableGuestStream ||
      !import.meta.env.PROD ||
      typeof window === 'undefined' ||
      typeof EventSource === 'undefined'
    ) {
      return;
    }
    let initialBuildId: string | null = null;
    let source: EventSource | null = null;
    let sseErrors = 0;
    try {
      source = new EventSource('/api/events/stream');
      source.onopen = () => {
        sseErrors = 0;
      };
      source.onerror = () => {
        sseErrors += 1;
        if (sseErrors >= 2 && source) {
          source.close();
          source = null;
        }
      };
      source.addEventListener('sync', (evt: MessageEvent) => {
        const payload = parseSyncEventPayload(String(evt.data || ''));
        if (!payload?.buildId) return;
        if (!initialBuildId) {
          initialBuildId = payload.buildId;
          return;
        }
        if (hasServerBuildChanged(initialBuildId, payload.buildId)) {
          initialBuildId = payload.buildId;
          window.dispatchEvent(
            new CustomEvent(APP_UPDATE_EVENT, {
              detail: { reason: 'build', latestBuildId: payload.buildId },
            })
          );
        }
      });
    } catch {
      // Fallback to polling inside useAppUpdate
    }
    return () => {
      source?.close();
    };
  }, [enableGuestStream]);

  useEffect(() => {
    if (!updateAvailable || applying || !import.meta.env.PROD) return;

    const tryAutoApply = () => {
      if (canSafelyAutoReloadNow(latestBuildId)) {
        setDeferredForTyping(false);
        if (autoTimerRef.current !== null) {
          window.clearTimeout(autoTimerRef.current);
        }
        autoTimerRef.current = window.setTimeout(() => {
          void applyUpdateRef.current();
        }, 900);
        return true;
      }
      setDeferredForTyping(true);
      return false;
    };

    const applied = tryAutoApply();
    if (applied) {
      return () => {
        if (autoTimerRef.current !== null) {
          window.clearTimeout(autoTimerRef.current);
          autoTimerRef.current = null;
        }
      };
    }

    const onBlur = () => {
      window.setTimeout(() => {
        tryAutoApply();
      }, 250);
    };
    const retryInterval = window.setInterval(() => {
      if (tryAutoApply()) {
        window.clearInterval(retryInterval);
      }
    }, 3000);

    document.addEventListener('focusout', onBlur);
    return () => {
      document.removeEventListener('focusout', onBlur);
      window.clearInterval(retryInterval);
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
    };
  }, [updateAvailable, latestBuildId, applying]);

  if (!updateAvailable) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="app-auto-update-banner"
      className="fixed bottom-20 md:bottom-4 left-4 right-4 md:left-auto md:right-6 z-50 bg-[#121619] text-white border border-[#0E7C5B] px-4 py-3 rounded-xl shadow-xl flex items-center justify-between gap-3 text-xs font-medium max-w-md"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <RefreshCw className={`w-4 h-4 text-[#10B981] shrink-0 ${applying ? 'animate-spin' : ''}`} />
        <span className="leading-snug">
          {applying
            ? 'جاري تحديث التطبيق إلى أحدث نسخة...'
            : deferredForTyping
              ? 'يتوفر تحديث جديد — سيتم التحديث تلقائياً فور انتهائك من الكتابة'
              : 'تم نشر تحديث جديد للمنصة — جاري التحديث التلقائي...'}
        </span>
      </div>
      <button
        type="button"
        disabled={applying}
        onClick={() => void applyUpdate()}
        className="px-3 py-1.5 min-h-[36px] bg-[#0E7C5B] hover:bg-[#0B6449] text-white font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-70"
      >
        {applying ? 'جاري التحديث' : 'تحديث الآن'}
      </button>
    </div>
  );
};

export const AppManualUpdateControl: React.FC<{
  mode?: 'card' | 'footer';
  compact?: boolean;
}> = ({ mode = 'card', compact = false }) => {
  const {
    updateAvailable,
    latestVersion,
    applying,
    checking,
    upToDateChecked,
    applyUpdate,
    checkAndApplyManually,
  } = useAppUpdate();

  if (mode === 'footer') {
    return (
      <button
        type="button"
        disabled={checking || applying}
        onClick={() => void (updateAvailable ? applyUpdate() : checkAndApplyManually())}
        data-testid="footer-update-check-btn"
        className="inline-flex items-center gap-1.5 hover:text-white hover:underline cursor-pointer disabled:opacity-70"
      >
        <RefreshCw className={`w-3 h-3 ${checking || applying ? 'animate-spin' : ''}`} />
        <span>
          {applying
            ? 'جاري التحديث...'
            : updateAvailable
              ? 'يتوفر تحديث جديد — تحديث الآن'
              : upToDateChecked
                ? 'التطبيق محدّث ✓ (إعادة فحص)'
                : 'فحص وتحديث التطبيق'}
        </span>
      </button>
    );
  }

  return (
    <div
      data-testid="manual-update-control-card"
      className={`rounded-xl border border-[#0E7C5B]/25 bg-[#0E7C5B]/5 flex flex-wrap items-center justify-between gap-2.5 ${
        compact ? 'p-2.5' : 'p-3.5'
      }`}
    >
      <div className="min-w-0">
        <div className="text-xs font-bold text-[#121619]">
          {updateAvailable ? 'يتوفر إصدار أحدث من التطبيق' : 'تحديث التطبيق والمزامنة'}
        </div>
        <div className="text-[11px] text-[#4B5563]">
          {applying
            ? 'جاري تحميل أحدث نسخة وتحديث الكاش...'
            : updateAvailable
              ? `إصدار جديد متاح${latestVersion ? ` (v${latestVersion})` : ''} — اضغط للتحديث فوراً.`
              : upToDateChecked
                ? 'أنت تستخدم أحدث إصدار منشور على الخادم حالياً.'
                : 'تحقق من توفر إصدار أحدث أو أعد تنشيط النسخة.'}
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          disabled={checking || applying}
          onClick={() => void (updateAvailable ? applyUpdate() : checkAndApplyManually())}
          data-testid="manual-update-check-btn"
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-70"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking || applying ? 'animate-spin' : ''}`} />
          <span>
            {applying
              ? 'جاري التحديث...'
              : checking
                ? 'جاري الفحص...'
                : updateAvailable
                  ? 'تحديث التطبيق الآن'
                  : 'فحص التحديثات'}
          </span>
        </button>
        {upToDateChecked && !updateAvailable && (
          <button
            type="button"
            disabled={applying}
            onClick={() => void applyUpdate()}
            title="تنشيط الكاش وإعادة تحميل الواجهة"
            className="px-2.5 py-2 min-h-[38px] rounded-xl border border-[#D1CEC5] bg-white hover:bg-[#F7F6F2] text-[#121619] text-[11px] font-semibold transition-colors cursor-pointer"
          >
            تحديث إجباري
          </button>
        )}
      </div>
    </div>
  );
};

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
