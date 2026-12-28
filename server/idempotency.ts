import crypto from 'node:crypto';

export interface IdempotencyRecord<T = unknown> {
  key: string;
  actorScope: string;
  payloadHash: string;
  statusCode: number;
  responseBody: T;
  createdAtMs: number;
}

export type IdempotencyCheckResult<T = unknown> =
  | { state: 'fresh'; key: string; payloadHash: string }
  | { state: 'replay'; record: IdempotencyRecord<T> }
  | { state: 'conflict'; error: string };

export function hashIdempotencyPayload(payload: unknown): string {
  const canonical = JSON.stringify(payload ?? null);
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function normalizeIdempotencyKey(raw?: unknown): string {
  const str = String(raw ?? '').trim();
  if (!str) return '';
  return str.slice(0, 128);
}

/**
 * Bounded, TTL-evicted idempotency store scoped by actor + endpoint key.
 * Prevents duplicate financial mutations on client retries while rejecting
 * key reuse with a mismatched payload.
 */
export class IdempotencyRegistry {
  private readonly entries = new Map<string, IdempotencyRecord>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(options: { ttlMs?: number; maxEntries?: number } = {}) {
    this.ttlMs = Math.max(1000, options.ttlMs ?? 24 * 60 * 60 * 1000);
    this.maxEntries = Math.max(50, options.maxEntries ?? 5000);
  }

  private prune(nowMs: number): void {
    for (const [mapKey, entry] of this.entries) {
      if (nowMs - entry.createdAtMs > this.ttlMs) {
        this.entries.delete(mapKey);
      }
    }
    while (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (!oldestKey) break;
      this.entries.delete(oldestKey);
    }
  }

  private composeKey(actorScope: string, key: string): string {
    return `${actorScope}::${key}`;
  }

  check<T = unknown>(
    actorScope: string,
    rawKey: unknown,
    payload: unknown,
    nowMs: number = Date.now()
  ): IdempotencyCheckResult<T> | null {
    const key = normalizeIdempotencyKey(rawKey);
    if (!key) return null;
    this.prune(nowMs);

    const payloadHash = hashIdempotencyPayload(payload);
    const existing = this.entries.get(this.composeKey(actorScope, key));
    if (!existing) {
      return { state: 'fresh', key, payloadHash };
    }
    if (existing.payloadHash !== payloadHash) {
      return {
        state: 'conflict',
        error: 'تم استخدام مفتاح منع التكرار مسبقاً مع بيانات مختلفة.',
      };
    }
    return { state: 'replay', record: existing as IdempotencyRecord<T> };
  }

  record<T>(
    actorScope: string,
    key: string,
    payloadHash: string,
    statusCode: number,
    responseBody: T,
    nowMs: number = Date.now()
  ): void {
    const normalized = normalizeIdempotencyKey(key);
    if (!normalized) return;
    this.prune(nowMs);
    this.entries.set(this.composeKey(actorScope, normalized), {
      key: normalized,
      actorScope,
      payloadHash,
      statusCode,
      responseBody,
      createdAtMs: nowMs,
    });
  }
}
