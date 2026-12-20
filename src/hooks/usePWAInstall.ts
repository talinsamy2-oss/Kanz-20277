import { useCallback, useEffect, useState } from 'react';
import {
  evaluateAppUpdateAvailability,
  type AppUpdateStatus,
  type AppVersionSnapshot,
} from '../utils/appUpdateHelper';

const POLL_INTERVAL_MS = 60_000;
export const APP_UPDATE_EVENT = 'kanz:app-update-available';

let cachedBootVersion: AppVersionSnapshot | null = null;

export interface TriggerUpdateCheckResult {
  revision?: number;
  buildId?: string;
  appVersion?: string;
  swChecked: boolean;
  updateAvailable: boolean;
}

export async function fetchServerVersion(): Promise<AppVersionSnapshot | null> {
  try {
    const res = await fetch('/api/sync/version', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      revision?: number;
      buildId?: string;
      appVersion?: string;
    };
    return {
      revision: typeof data.revision === 'number' ? data.revision : null,
      buildId: typeof data.buildId === 'string' ? data.buildId : null,
      appVersion: typeof data.appVersion === 'string' ? data.appVersion : null,
    };
  } catch {
    return null;
  }
}

export async function triggerAppUpdateCheck(): Promise<TriggerUpdateCheckResult> {
  let swChecked = false;
  let swWaiting = false;

  if (typeof window !== 'undefined') {
    const reg =
      window.__waslaSwRegistration ||
      ('serviceWorker' in navigator
        ? await navigator.serviceWorker.getRegistration().catch(() => undefined)
        : undefined);
    if (reg) {
      await reg.update().catch(() => {
        // Ignore transient update error
      });
      swChecked = true;
      swWaiting = Boolean(reg.waiting);
    }
    if (window.__waslaSwUpdateReady) {
      swWaiting = true;
    }
  }

  const latest = await fetchServerVersion();
  if (!cachedBootVersion && latest) {
    cachedBootVersion = latest;
  }

  const status = evaluateAppUpdateAvailability({
    booted: cachedBootVersion || latest || {},
    latest: latest || {},
    swUpdateReady: swWaiting,
  });

  return {
    revision: latest?.revision ?? undefined,
    buildId: latest?.buildId ?? undefined,
    appVersion: latest?.appVersion ?? undefined,
    swChecked,
    updateAvailable: status.updateAvailable,
  };
}

export async function applyAppUpdate(): Promise<void> {
  if (typeof window === 'undefined') return;
  window.__waslaUserRequestedUpdate = true;

  // 1. Activate waiting service worker if present
  try {
    if (typeof window.__waslaApplySwUpdate === 'function') {
      await window.__waslaApplySwUpdate(true);
    } else if ('serviceWorker' in navigator) {
      const reg =
        window.__waslaSwRegistration ||
        (await navigator.serviceWorker.getRegistration().catch(() => undefined));
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        await new Promise((resolve) => window.setTimeout(resolve, 250));
      }
    }
  } catch {
    // Proceed to cache cleanup and hard reload
  }

  // 2. Clear outdated Cache Storage entries so fresh bundles are fetched
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => /workbox|kanz|precache|runtime/i.test(key))
          .map((key) => caches.delete(key).catch(() => false))
      );
    }
  } catch {
    // Ignore cache API restriction
  }

  // 3. Reload the app with the latest version
  window.location.reload();
}

export function useAppUpdate() {
  const [status, setStatus] = useState<AppUpdateStatus>({
    updateAvailable: false,
    reason: null,
    latestVersion: null,
    latestBuildId: null,
  });
  const [applying, setApplying] = useState(false);

  const checkNow = useCallback(async () => {
    const swReady =
      typeof window !== 'undefined' &&
      Boolean(window.__waslaSwUpdateReady || window.__waslaSwRegistration?.waiting);

    const latest = await fetchServerVersion();
    if (!cachedBootVersion && latest) {
      cachedBootVersion = latest;
    }

    const next = evaluateAppUpdateAvailability({
      booted: cachedBootVersion || {},
      latest: latest || {},
      swUpdateReady: swReady,
    });

    setStatus((prev) => {
      if (
        prev.updateAvailable === next.updateAvailable &&
        prev.reason === next.reason &&
        prev.latestVersion === next.latestVersion &&
        prev.latestBuildId === next.latestBuildId
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    void checkNow();

    const handleUpdateEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<{
        reason?: 'sw' | 'build' | 'version';
        latestVersion?: string | null;
        latestBuildId?: string | null;
      }>).detail;

      setStatus({
        updateAvailable: true,
        reason: detail?.reason || 'sw',
        latestVersion: detail?.latestVersion ?? null,
        latestBuildId: detail?.latestBuildId ?? null,
      });
    };

    const handleVisibility = () => {
      if (!document.hidden && navigator.onLine) {
        void checkNow();
      }
    };

    const handleOnline = () => {
      void checkNow();
    };

    const intervalId = window.setInterval(() => {
      if (navigator.onLine) {
        void checkNow();
      }
    }, POLL_INTERVAL_MS);

    window.addEventListener(APP_UPDATE_EVENT, handleUpdateEvent);
    window.addEventListener('online', handleOnline);
    window.addEventListener('pageshow', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener(APP_UPDATE_EVENT, handleUpdateEvent);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('pageshow', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [checkNow]);

  const applyUpdate = useCallback(async () => {
    setApplying(true);
    try {
      await applyAppUpdate();
    } catch {
      setApplying(false);
    }
  }, []);

  return {
    updateAvailable: status.updateAvailable,
    reason: status.reason,
    latestVersion: status.latestVersion,
    latestBuildId: status.latestBuildId,
    applying,
    checkNow,
    applyUpdate,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}
