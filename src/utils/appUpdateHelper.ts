export interface AppVersionSnapshot {
  buildId?: string | null;
  appVersion?: string | null;
  revision?: number | null;
}

export interface AppUpdateCheckInput {
  booted: AppVersionSnapshot;
  latest: AppVersionSnapshot;
  swUpdateReady?: boolean;
}

export interface AppUpdateStatus {
  updateAvailable: boolean;
  reason: 'sw' | 'build' | 'version' | null;
  latestVersion: string | null;
  latestBuildId: string | null;
}

export interface AutoReloadSafetyInput {
  targetBuildId?: string | null;
  attemptedBuildId?: string | null;
  lastReloadAtMs?: number | null;
  nowMs?: number;
  cooldownMs?: number;
  activeElementTag?: string | null;
  isContentEditable?: boolean;
}

function normalizeNonEmpty(value?: string | null): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Normalizes compile-time Vite __KANZ_BUILD_ID__, ignoring 'dev' in local dev mode.
 */
export function getCompileTimeBuildId(rawBuildId?: string | null): string | null {
  const normalized = normalizeNonEmpty(rawBuildId);
  if (!normalized || normalized === 'dev') return null;
  return normalized;
}

/**
 * Compares two semantic-ish version strings (e.g. "2.4.1" vs "2.5.0").
 * Returns true if `latest` is strictly newer than `booted`, or if they differ when non-numeric.
 */
export function isNewerAppVersion(booted?: string | null, latest?: string | null): boolean {
  const b = normalizeNonEmpty(booted);
  const l = normalizeNonEmpty(latest);
  if (!b || !l || b === l) return false;

  const bParts = b.replace(/^v/i, '').split('.').map((p) => Number.parseInt(p, 10));
  const lParts = l.replace(/^v/i, '').split('.').map((p) => Number.parseInt(p, 10));

  const allNumeric =
    bParts.every((n) => Number.isFinite(n)) && lParts.every((n) => Number.isFinite(n));

  if (!allNumeric) {
    return b !== l;
  }

  const maxLen = Math.max(bParts.length, lParts.length);
  for (let i = 0; i < maxLen; i += 1) {
    const bv = bParts[i] ?? 0;
    const lv = lParts[i] ?? 0;
    if (lv > bv) return true;
    if (lv < bv) return false;
  }
  return false;
}

/**
 * Pure update detector: returns true ONLY when a newer Service Worker is waiting,
 * the server buildId has changed since boot, or a newer appVersion is available.
 * Data revision changes alone do NOT trigger an app update prompt.
 */
export function evaluateAppUpdateAvailability(input: AppUpdateCheckInput): AppUpdateStatus {
  const latestVersion = normalizeNonEmpty(input.latest.appVersion);
  const latestBuildId = normalizeNonEmpty(input.latest.buildId);
  const bootedBuildId = normalizeNonEmpty(input.booted.buildId);
  const bootedVersion = normalizeNonEmpty(input.booted.appVersion);

  if (input.swUpdateReady) {
    return {
      updateAvailable: true,
      reason: 'sw',
      latestVersion: latestVersion || bootedVersion,
      latestBuildId: latestBuildId || bootedBuildId,
    };
  }

  if (bootedBuildId && latestBuildId && bootedBuildId !== latestBuildId) {
    return {
      updateAvailable: true,
      reason: 'build',
      latestVersion: latestVersion || bootedVersion,
      latestBuildId,
    };
  }

  if (isNewerAppVersion(bootedVersion, latestVersion)) {
    return {
      updateAvailable: true,
      reason: 'version',
      latestVersion,
      latestBuildId: latestBuildId || bootedBuildId,
    };
  }

  return {
    updateAvailable: false,
    reason: null,
    latestVersion: latestVersion || bootedVersion,
    latestBuildId: latestBuildId || bootedBuildId,
  };
}

/**
 * Ensures automatic post-redeploy reloads never loop infinitely and never interrupt
 * a user actively typing inside an input, textarea, select, or contentEditable field.
 */
export function isSafeToAutoReload(input: AutoReloadSafetyInput): boolean {
  const targetBuild = normalizeNonEmpty(input.targetBuildId);
  const attemptedBuild = normalizeNonEmpty(input.attemptedBuildId);
  if (targetBuild && attemptedBuild && targetBuild === attemptedBuild) {
    return false;
  }

  const nowMs = typeof input.nowMs === 'number' ? input.nowMs : Date.now();
  const cooldownMs = typeof input.cooldownMs === 'number' ? input.cooldownMs : 15_000;
  if (
    typeof input.lastReloadAtMs === 'number' &&
    Number.isFinite(input.lastReloadAtMs) &&
    nowMs - input.lastReloadAtMs < cooldownMs
  ) {
    return false;
  }

  if (input.isContentEditable) {
    return false;
  }

  const tag = (input.activeElementTag || '').trim().toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return false;
  }

  return true;
}
