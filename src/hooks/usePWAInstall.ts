import { useCallback, useEffect, useState } from 'react';
import {
  evaluateAppUpdateAvailability,
  getCompileTimeBuildId,
  isSafeToAutoReload,
  type AppUpdateStatus,
  type AppVersionSnapshot,
} from '../utils/appUpdateHelper';
import { parseRetryAfterMs } from '../utils/syncHelper';
import { KANZ_APK_VERSION } from '../utils/apkHelper';

const POLL_INTERVAL_MS = 60_000;
const MIN_VERSION_CHECK_COOLDOWN_MS = 20_000;
export const APP_UPDATE_EVENT = 'kanz:app-update-available';

const AUTO_UPDATE_BUILD_KEY = 'kanz_auto_update_build';
const AUTO_UPDATE_TS_KEY = 'kanz_auto_update_ts';

const compiledBuildId = getCompileTimeBuildId(
  typeof __KANZ_BUILD_ID__ !== 'undefined' ? __KANZ_BUILD_ID__ : null
);

let cachedBootVersion: AppVersionSnapshot | null = compiledBuildId
  ? {
      buildId: compiledBuildId,
      appVersion: KANZ_APK_VERSION,
      revision: null,
    }
  : null;

export interface TriggerUpdateCheckResult {
  revision?: number;
  buildId?: string;
  appVersion?: string;
  swChecked: boolean;
  updateAvailable: boolean;
}

export function readAutoReloadGuardState(): {
  attemptedBuildId: string | null;
  lastReloadAtMs: number | null;
} {
  if (typeof window === 'undefined') {
    return { attemptedBuildId: null, lastReloadAtMs: null };
  }
  try {
    const attemptedBuildId = window.sessionStorage.getItem(AUTO_UPDATE_BUILD_KEY);
    const tsRaw = window.sessionStorage.getItem(AUTO_UPDATE_TS_KEY);
    const ts = tsRaw ? Number.parseInt(tsRaw, 10) : NaN;
    return {
      attemptedBuildId: attemptedBuildId || null,
      lastReloadAtMs: Number.isFinite(ts) ? ts : null,
    };
  } catch {
    return { attemptedBuildId: null, lastReloadAtMs: null };
  }
}

export function markAutoReloadAttempted(targetBuildId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (targetBuildId && targetBuildId.trim()) {
      window.sessionStorage.setItem(AUTO_UPDATE_BUILD_KEY, targetBuildId.trim());
    }
    window.sessionStorage.setItem(AUTO_UPDATE_TS_KEY, String(Date.now()));
  } catch {
    // Ignore storage restrictions
  }
}

export function canSafelyAutoReloadNow(targetBuildId?: string | null): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const active = document.activeElement as HTMLElement | null;
  const { attemptedBuildId, lastReloadAtMs } = readAutoReloadGuardState();
  return isSafeToAutoReload({
    targetBuildId,
    attemptedBuildId,
    lastReloadAtMs,
    nowMs: Date.now(),
    activeElementTag: active?.tagName || null,
    isContentEditable: Boolean(active?.isContentEditable),
  });
}

let inFlightVersionFetch: Promise<AppVersionSnapshot | null> | null = null;
let lastVersionSnapshot: AppVersionSnapshot | null = null;
let lastVersionFetchedAtMs = 0;
let versionRateLimitedUntilMs = 0;

export async function fetchServerVersion(force = false): Promise<AppVersionSnapshot | null> {
  const now = Date.now();
  if (now < versionRateLimitedUntilMs) {
    return lastVersionSnapshot;
  }
  if (!force && lastVersionSnapshot && now - lastVersionFetchedAtMs < MIN_VERSION_CHECK_COOLDOWN_MS) {
    return lastVersionSnapshot;
  }
  if (inFlightVersionFetch) {
    return inFlightVersionFetch;
  }

  inFlightVersionFetch = (async () => {
    try {
      const res = await fetch('/api/sync/version', { cache: 'no-store' });
      if (res.status === 429) {
        versionRateLimitedUntilMs =
          Date.now() + parseRetryAfterMs(res.headers.get('Retry-After'), 30_000);
        return lastVersionSnapshot;
      }
      if (res.ok) {
        const data = (await res.json()) as {
          revision?: number;
          buildId?: string;
          appVersion?: string;
        };
        if (typeof data.buildId === 'string' && data.buildId.trim()) {
          const snap: AppVersionSnapshot = {
            revision: typeof data.revision === 'number' ? data.revision : null,
            buildId: data.buildId.trim(),
            appVersion: typeof data.appVersion === 'string' ? data.appVersion : null,
          };
          lastVersionSnapshot = snap;
          lastVersionFetchedAtMs = Date.now();
          return snap;
        }
      }
    } catch {
      // Fallback to static build-meta.json in production builds only
    }
    if (import.meta.env.PROD) {
      try {
        const metaRes = await fetch(`/build-meta.json?t=${Date.now()}`, { cache: 'no-store' });
        if (metaRes.status === 429) {
          versionRateLimitedUntilMs =
            Date.now() + parseRetryAfterMs(metaRes.headers.get('Retry-After'), 30_000);
          return lastVersionSnapshot;
        }
        if (metaRes.ok) {
          const meta = (await metaRes.json()) as { buildId?: string };
          if (typeof meta.buildId === 'string' && meta.buildId.trim()) {
            const snap: AppVersionSnapshot = {
              revision: null,
              buildId: meta.buildId.trim(),
              appVersion: KANZ_APK_VERSION,
            };
            lastVersionSnapshot = snap;
            lastVersionFetchedAtMs = Date.now();
            return snap;
          }
        }
      } catch {
        // Ignore offline fallback errors
      }
    }
    return lastVersionSnapshot;
  })();

  try {
    return await inFlightVersionFetch;
  } finally {
    inFlightVersionFetch = null;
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

let updateApplyInFlight = false;

export async function applyAppUpdate(targetBuildId?: string | null): Promise<void> {
  if (typeof window === 'undefined' || updateApplyInFlight) return;
  updateApplyInFlight = true;
  window.__waslaUserRequestedUpdate = true;
  markAutoReloadAttempted(targetBuildId);

  // 1. Activate waiting service worker if present
  try {
    if (typeof window.__waslaApplySwUpdate === 'function') {
      await window.__waslaApplySwUpdate(false);
    } else if ('serviceWorker' in navigator) {
      const reg =
        window.__waslaSwRegistration ||
        (await navigator.serviceWorker.getRegistration().catch(() => undefined));
      if (reg) {
        await reg.update().catch(() => {});
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          await new Promise((resolve) => window.setTimeout(resolve, 200));
        }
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

  // 3. Revalidate document shell in browser HTTP cache before reloading
  try {
    window.sessionStorage.removeItem('kanz_err_chunk_reloaded');
    await fetch(window.location.pathname + window.location.search, {
      cache: 'reload',
      credentials: 'include',
    }).catch(() => {});
  } catch {
    // Proceed directly to reload
  }

  // 4. Reload the app with the latest version
  window.location.reload();
}

const updateStatusSubscribers = new Set<(next: AppUpdateStatus) => void>();
let sharedIntervalId: number | null = null;
let sharedListenersAttached = false;
let sharedLastCheckMs = 0;

async function runSharedUpdateCheck(force = false): Promise<AppUpdateStatus> {
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
    const reg =
      window.__waslaSwRegistration ||
      (await navigator.serviceWorker.getRegistration().catch(() => undefined));
    if (reg && navigator.onLine) {
      await reg.update().catch(() => {});
    }
  }

  const swReady =
    typeof window !== 'undefined' &&
    Boolean(window.__waslaSwUpdateReady || window.__waslaSwRegistration?.waiting);

  const latest = await fetchServerVersion(force);
  if (!cachedBootVersion && latest) {
    cachedBootVersion = latest;
  }

  const next = evaluateAppUpdateAvailability({
    booted: cachedBootVersion || {},
    latest: latest || {},
    swUpdateReady: swReady,
  });

  for (const listener of updateStatusSubscribers) {
    listener(next);
  }
  return next;
}

function handleSharedCheckEvent() {
  if (typeof document !== 'undefined' && document.hidden) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  const now = Date.now();
  if (now - sharedLastCheckMs < MIN_VERSION_CHECK_COOLDOWN_MS) return;
  sharedLastCheckMs = now;
  void runSharedUpdateCheck(false);
}

function attachSharedUpdateListeners() {
  if (typeof window === 'undefined' || sharedListenersAttached) return;
  sharedListenersAttached = true;
  window.addEventListener('online', handleSharedCheckEvent);
  window.addEventListener('focus', handleSharedCheckEvent);
  document.addEventListener('visibilitychange', handleSharedCheckEvent);
  sharedIntervalId = window.setInterval(() => {
    handleSharedCheckEvent();
  }, POLL_INTERVAL_MS);
}

function detachSharedUpdateListenersIfUnused() {
  if (typeof window === 'undefined' || updateStatusSubscribers.size > 0 || !sharedListenersAttached) {
    return;
  }
  sharedListenersAttached = false;
  if (sharedIntervalId !== null) {
    window.clearInterval(sharedIntervalId);
    sharedIntervalId = null;
  }
  window.removeEventListener('online', handleSharedCheckEvent);
  window.removeEventListener('focus', handleSharedCheckEvent);
  document.removeEventListener('visibilitychange', handleSharedCheckEvent);
}

export function useAppUpdate() {
  const [status, setStatus] = useState<AppUpdateStatus>({
    updateAvailable: false,
    reason: null,
    latestVersion: null,
    latestBuildId: null,
  });
  const [applying, setApplying] = useState(false);
  const [checking, setChecking] = useState(false);
  const [upToDateChecked, setUpToDateChecked] = useState(false);

  const checkNow = useCallback(async (force = false) => {
    sharedLastCheckMs = Date.now();
    return runSharedUpdateCheck(force);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const subscriber = (next: AppUpdateStatus) => {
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
    };

    updateStatusSubscribers.add(subscriber);
    attachSharedUpdateListeners();

    const now = Date.now();
    if (now - sharedLastCheckMs >= MIN_VERSION_CHECK_COOLDOWN_MS) {
      sharedLastCheckMs = now;
      void runSharedUpdateCheck(false);
    } else if (lastVersionSnapshot) {
      subscriber(
        evaluateAppUpdateAvailability({
          booted: cachedBootVersion || {},
          latest: lastVersionSnapshot,
          swUpdateReady: Boolean(
            window.__waslaSwUpdateReady || window.__waslaSwRegistration?.waiting
          ),
        })
      );
    }

    const handleUpdateEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<{
        reason?: 'sw' | 'build' | 'version';
        latestVersion?: string | null;
        latestBuildId?: string | null;
      }>).detail;

      setUpToDateChecked(false);
      setStatus((prev) => ({
        updateAvailable: true,
        reason: detail?.reason || prev.reason || 'sw',
        latestVersion: detail?.latestVersion ?? prev.latestVersion ?? null,
        latestBuildId: detail?.latestBuildId ?? prev.latestBuildId ?? null,
      }));
    };

    window.addEventListener(APP_UPDATE_EVENT, handleUpdateEvent);

    return () => {
      updateStatusSubscribers.delete(subscriber);
      detachSharedUpdateListenersIfUnused();
      window.removeEventListener(APP_UPDATE_EVENT, handleUpdateEvent);
    };
  }, []);

  const applyUpdate = useCallback(async () => {
    setApplying(true);
    try {
      await applyAppUpdate(status.latestBuildId);
    } catch {
      setApplying(false);
    }
  }, [status.latestBuildId]);

  const checkAndApplyManually = useCallback(async () => {
    setChecking(true);
    setUpToDateChecked(false);
    try {
      const next = await checkNow();
      if (next.updateAvailable) {
        setApplying(true);
        await applyAppUpdate(next.latestBuildId);
      } else {
        setUpToDateChecked(true);
      }
    } finally {
      setChecking(false);
    }
  }, [checkNow]);

  return {
    updateAvailable: status.updateAvailable,
    reason: status.reason,
    latestVersion: status.latestVersion,
    latestBuildId: status.latestBuildId,
    applying,
    checking,
    upToDateChecked,
    checkNow,
    applyUpdate,
    checkAndApplyManually,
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
