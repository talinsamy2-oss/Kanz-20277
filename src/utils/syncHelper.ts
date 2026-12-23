export interface SyncEventPayload {
  revision: number;
  buildId?: string;
}

export function parseSyncEventPayload(rawData: string): SyncEventPayload | null {
  if (typeof rawData !== 'string' || !rawData.trim()) return null;
  try {
    const parsed = JSON.parse(rawData) as {
      revision?: unknown;
      buildId?: unknown;
    };
    if (
      typeof parsed?.revision === 'number' &&
      Number.isFinite(parsed.revision) &&
      parsed.revision >= 0
    ) {
      return {
        revision: parsed.revision,
        buildId: typeof parsed.buildId === 'string' ? parsed.buildId : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function shouldSyncForRevision(
  lastKnownRevision: number | null,
  incomingRevision: number
): boolean {
  if (!Number.isFinite(incomingRevision) || incomingRevision <= 0) {
    return false;
  }
  if (lastKnownRevision === null) {
    return true;
  }
  return incomingRevision > lastKnownRevision;
}

export function hasServerBuildChanged(
  initialBuildId: string | null,
  incomingBuildId?: string | null
): boolean {
  if (!initialBuildId || !incomingBuildId) return false;
  return initialBuildId !== incomingBuildId;
}

/**
 * Returns `prev` if deeply equal in JSON representation so React state setters
 * do not churn object references during no-op background refreshes.
 */
export function preserveStableReference<T>(prev: T, next: T): T {
  if (Object.is(prev, next)) return prev;
  if (prev === null || prev === undefined || next === null || next === undefined) {
    return next;
  }
  try {
    return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
  } catch {
    return next;
  }
}

/**
 * Guards modal/drawer form hydration so open edit forms only hydrate once when
 * opened or when switching to a different entity, never during background refreshes.
 */
export function shouldHydrateEditForm(params: {
  isOpen: boolean;
  entityKey: string | null | undefined;
  lastHydratedKey: string | null;
}): boolean {
  if (!params.isOpen || !params.entityKey) return false;
  return params.lastHydratedKey !== params.entityKey;
}

export function parseRetryAfterMs(
  retryAfterHeader: string | null | undefined,
  fallbackMs = 20_000
): number {
  if (!retryAfterHeader || typeof retryAfterHeader !== 'string') {
    return fallbackMs;
  }
  const trimmed = retryAfterHeader.trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(Math.max(Math.round(seconds * 1000), 2_000), 120_000);
  }
  const targetMs = Date.parse(trimmed);
  if (Number.isFinite(targetMs)) {
    const delta = targetMs - Date.now();
    if (delta > 0) {
      return Math.min(Math.max(delta, 2_000), 120_000);
    }
  }
  return fallbackMs;
}

export function computeReconnectBackoffMs(
  attempt: number,
  baseMs = 6_000,
  maxMs = 60_000
): number {
  const safeAttempt = Math.max(0, Math.min(10, Math.floor(attempt)));
  return Math.min(maxMs, baseMs * Math.pow(2, safeAttempt));
}
