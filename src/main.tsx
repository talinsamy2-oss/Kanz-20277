import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { SystemToastViewport } from './components/SystemToastViewport.tsx';
import './index.css';

declare global {
  interface Window {
    __waslaSwRegistration?: ServiceWorkerRegistration | null;
    __waslaSwUpdateReady?: boolean;
    __waslaUserRequestedUpdate?: boolean;
    __waslaApplySwUpdate?: (reloadPage?: boolean) => Promise<void>;
  }
}

function notifyAppUpdateAvailable(reason: 'sw' | 'build' | 'version' = 'sw') {
  if (typeof window === 'undefined') return;
  if (reason === 'sw') {
    window.__waslaSwUpdateReady = true;
  }
  window.dispatchEvent(
    new CustomEvent('kanz:app-update-available', {
      detail: { reason },
    })
  );
}

if (typeof window !== 'undefined') {
  if (import.meta.env.PROD) {
    const initServiceWorker = () => {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          notifyAppUpdateAvailable('sw');
        },
        onRegisteredSW(_swUrl, registration) {
          if (!registration || typeof window === 'undefined') return;
          window.__waslaSwRegistration = registration;

          if (registration.waiting) {
            notifyAppUpdateAvailable('sw');
          }

          registration.addEventListener('updatefound', () => {
            const installing = registration.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (
                installing.state === 'installed' &&
                navigator.serviceWorker.controller
              ) {
                notifyAppUpdateAvailable('sw');
              }
            });
          });

          let lastSwUpdateCheckAt = 0;
          const checkForUpdates = () => {
            if (!navigator.onLine) return;
            if (typeof document !== 'undefined' && document.hidden) return;
            const now = Date.now();
            if (now - lastSwUpdateCheckAt < 45_000) return;
            lastSwUpdateCheckAt = now;
            registration.update().catch(() => {
              // Ignore transient offline update check error
            });
          };
          checkForUpdates();
          window.setInterval(checkForUpdates, 60_000);
          window.addEventListener('online', checkForUpdates);
          window.addEventListener('focus', checkForUpdates);
          window.addEventListener('pageshow', checkForUpdates);
          document.addEventListener('visibilitychange', checkForUpdates);
        },
      });

      window.__waslaApplySwUpdate = async (reloadPage = true) => {
        await updateSW(reloadPage);
      };
    };

    if (document.readyState === 'complete') {
      initServiceWorker();
    } else {
      window.addEventListener('load', initServiceWorker);
    }
  } else if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        for (const reg of registrations) {
          void reg.unregister();
        }
      })
      .catch(() => {
        // Ignore cleanup failure in restricted browser contexts
      });
  }
}

if (typeof window !== 'undefined' && import.meta.env.PROD && 'serviceWorker' in navigator) {
  const hadControllerAtBoot = Boolean(navigator.serviceWorker.controller);
  let refreshingForSwUpdate = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadControllerAtBoot || refreshingForSwUpdate) return;
    const active = document.activeElement as HTMLElement | null;
    const activeTag = (active?.tagName || '').toUpperCase();
    const isTyping =
      Boolean(active?.isContentEditable) ||
      activeTag === 'INPUT' ||
      activeTag === 'TEXTAREA' ||
      activeTag === 'SELECT';

    let lastReloadAtMs: number | null = null;
    try {
      const tsRaw = window.sessionStorage.getItem('kanz_auto_update_ts');
      const ts = tsRaw ? Number.parseInt(tsRaw, 10) : NaN;
      if (Number.isFinite(ts)) lastReloadAtMs = ts;
    } catch {
      // Ignore storage access errors
    }

    const inCooldown = lastReloadAtMs !== null && Date.now() - lastReloadAtMs < 15_000;
    if (window.__waslaUserRequestedUpdate || (!isTyping && !inCooldown)) {
      refreshingForSwUpdate = true;
      try {
        window.sessionStorage.setItem('kanz_auto_update_ts', String(Date.now()));
      } catch {
        // Ignore storage errors
      }
      window.location.reload();
    } else {
      notifyAppUpdateAvailable('sw');
    }
  });
}

if (typeof window !== 'undefined') {
  (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };
  const origConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    origConsoleError.apply(console, args);
    const msg = args.map((a) => String(a)).join(' ');
    if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  };
}

createRoot(document.getElementById('root')!).render(
  <>
    <SystemToastViewport />
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </>
);
