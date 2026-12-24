import { useEffect, useRef } from 'react';
import type { RealtimeBroadcastEvent } from '../../server/app';
import {
  computeReconnectBackoffMs,
  hasServerBuildChanged,
  parseSyncEventPayload,
  shouldSyncForRevision,
} from '../utils/syncHelper';
import { flushOfflineActionQueue, readOfflineQueue } from '../utils/offlineQueue';
import { getAuthSessionToken } from '../services/localAppStorage';

export type SyncTriggerReason = 'sse' | 'ws' | 'poll' | 'resume';

const MIN_RESUME_SYNC_MS = 6_000;
const MAX_SSE_FALLBACK_ERRORS = 2;

interface UseAppSyncOptions {
  enabled?: boolean;
  pollIntervalMs?: number;
  lastRevisionRef: React.MutableRefObject<number | null>;
  onSync: (reason: SyncTriggerReason) => Promise<void> | void;
  onRealtimeEvent?: (event: RealtimeBroadcastEvent) => void;
}

function readLocalSessionToken(): string {
  return (getAuthSessionToken() || '').trim();
}

/**
 * Keeps the web and installed mobile app synchronized with updates via:
 * 1) Real-time WebSocket stream (/ws), falling back lazily to SSE (/api/events/stream) only when WS is down
 * 2) Visibility-aware periodic background polling with rate-safe intervals
 * 3) Throttled resync on window focus, tab foregrounding, pageshow, and network reconnect
 * 4) Automatic Service Worker cache/build update trigger when server buildId changes
 */
export function useAppSync({
  enabled = true,
  pollIntervalMs = 10_000,
  lastRevisionRef,
  onSync,
  onRealtimeEvent,
}: UseAppSyncOptions) {
  const onSyncRef = useRef(onSync);
  onSyncRef.current = onSync;
  const onRealtimeEventRef = useRef(onRealtimeEvent);
  onRealtimeEventRef.current = onRealtimeEvent;

  const inFlightRef = useRef(false);
  const queuedReasonRef = useRef<SyncTriggerReason | null>(null);
  const initialBuildIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    let disposed = false;
    let sseConnected = false;
    let wsConnected = false;
    let wsReconnectAttempt = 0;
    let sseErrorCount = 0;
    let lastResumeSyncAtMs = 0;
    let debounceTimer: number | null = null;
    let pollTimer: number | null = null;
    let wsReconnectTimer: number | null = null;
    let eventSource: EventSource | null = null;
    let webSocket: WebSocket | null = null;

    const checkAppBuildUpdate = (latestBuildId?: string | null) => {
      window.dispatchEvent(
        new CustomEvent('kanz:app-update-available', {
          detail: {
            reason: 'build',
            latestBuildId: latestBuildId || null,
          },
        })
      );
      if (window.__waslaSwRegistration && navigator.onLine) {
        window.__waslaSwRegistration.update().catch(() => {
          // Ignore transient SW check failures
        });
      }
    };

    const triggerSync = async (reason: SyncTriggerReason) => {
      if (disposed) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      if (reason === 'resume') {
        const now = Date.now();
        if (now - lastResumeSyncAtMs < MIN_RESUME_SYNC_MS) {
          return;
        }
        lastResumeSyncAtMs = now;
      }
      if (inFlightRef.current) {
        queuedReasonRef.current = reason;
        return;
      }
      inFlightRef.current = true;
      try {
        if (readOfflineQueue().length > 0) {
          const token = readLocalSessionToken();
          await flushOfflineActionQueue({
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          });
        }
        await onSyncRef.current(reason);
      } catch {
        // Ignore transient sync failures; next heartbeat retries
      } finally {
        inFlightRef.current = false;
        if (queuedReasonRef.current && !disposed) {
          const nextReason = queuedReasonRef.current;
          queuedReasonRef.current = null;
          window.setTimeout(() => {
            if (!disposed) void triggerSync(nextReason);
          }, 300);
        }
      }
    };

    const scheduleDebouncedSync = (reason: SyncTriggerReason) => {
      if (disposed) return;
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        void triggerSync(reason);
      }, 250);
    };

    const startPolling = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }
      const effectiveInterval =
        sseConnected || wsConnected
          ? Math.max(pollIntervalMs * 4, 45_000)
          : Math.max(pollIntervalMs, 15_000);
      pollTimer = window.setInterval(() => {
        void triggerSync('poll');
      }, effectiveInterval);
    };

    const stopSseFallback = () => {
      if (eventSource) {
        try {
          eventSource.close();
        } catch {
          // ignore
        }
        eventSource = null;
      }
      sseConnected = false;
    };

    const startSseFallback = () => {
      if (
        disposed ||
        wsConnected ||
        eventSource !== null ||
        sseErrorCount >= MAX_SSE_FALLBACK_ERRORS ||
        typeof EventSource === 'undefined'
      ) {
        return;
      }
      try {
        const es = new EventSource('/api/events/stream');
        eventSource = es;
        es.onopen = () => {
          sseConnected = true;
          sseErrorCount = 0;
          startPolling();
        };
        es.onerror = () => {
          sseConnected = false;
          sseErrorCount += 1;
          if (sseErrorCount >= MAX_SSE_FALLBACK_ERRORS) {
            stopSseFallback();
          }
          startPolling();
        };
        es.addEventListener('sync', (evt: MessageEvent) => {
          const payload = parseSyncEventPayload(String(evt.data || ''));
          if (!payload) return;

          if (payload.buildId) {
            if (!initialBuildIdRef.current) {
              initialBuildIdRef.current = payload.buildId;
            } else if (
              hasServerBuildChanged(initialBuildIdRef.current, payload.buildId)
            ) {
              initialBuildIdRef.current = payload.buildId;
              checkAppBuildUpdate(payload.buildId);
            }
          }

          if (shouldSyncForRevision(lastRevisionRef.current, payload.revision)) {
            lastRevisionRef.current = payload.revision;
            scheduleDebouncedSync('sse');
          }
        });
      } catch {
        // Fallback smoothly to periodic polling if EventSource fails to construct
      }
    };

    const connectWebSocket = () => {
      if (disposed) return;
      if (typeof WebSocket === 'undefined') {
        startSseFallback();
        return;
      }
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
        webSocket = ws;

        ws.onopen = () => {
          wsConnected = true;
          wsReconnectAttempt = 0;
          stopSseFallback();
          startPolling();
        };

        ws.onmessage = (evt: MessageEvent) => {
          try {
            const parsed = JSON.parse(String(evt.data || '')) as RealtimeBroadcastEvent & {
              revision?: number;
              buildId?: string;
            };
            if (!parsed || typeof parsed !== 'object') return;
            if (parsed.type === 'connected' && typeof parsed.buildId === 'string' && parsed.buildId) {
              if (!initialBuildIdRef.current) {
                initialBuildIdRef.current = parsed.buildId;
              } else if (hasServerBuildChanged(initialBuildIdRef.current, parsed.buildId)) {
                initialBuildIdRef.current = parsed.buildId;
                checkAppBuildUpdate(parsed.buildId);
              }
              return;
            }
            if (parsed.type === 'sync') {
              const syncPayload = parseSyncEventPayload(String(evt.data || ''));
              if (syncPayload?.buildId) {
                if (!initialBuildIdRef.current) {
                  initialBuildIdRef.current = syncPayload.buildId;
                } else if (hasServerBuildChanged(initialBuildIdRef.current, syncPayload.buildId)) {
                  initialBuildIdRef.current = syncPayload.buildId;
                  checkAppBuildUpdate(syncPayload.buildId);
                }
              }
              if (syncPayload && shouldSyncForRevision(lastRevisionRef.current, syncPayload.revision)) {
                lastRevisionRef.current = syncPayload.revision;
                scheduleDebouncedSync('ws');
              }
              return;
            }
            onRealtimeEventRef.current?.(parsed);
            if (
              parsed.type === 'notification:new' ||
              parsed.type === 'notification:prefs_updated' ||
              parsed.type === 'notification:read_updated' ||
              parsed.type === 'transport:dispatched' ||
              parsed.type === 'payment_method:updated' ||
              parsed.type === 'order:updated' ||
              parsed.type === 'dispute:updated'
            ) {
              scheduleDebouncedSync('ws');
            }
          } catch {
            // Ignore malformed frame
          }
        };

        ws.onclose = () => {
          wsConnected = false;
          startPolling();
          if (!disposed) {
            startSseFallback();
            const delayMs = computeReconnectBackoffMs(wsReconnectAttempt, 6_000, 60_000);
            wsReconnectAttempt += 1;
            wsReconnectTimer = window.setTimeout(() => {
              if (!disposed) connectWebSocket();
            }, delayMs);
          }
        };

        ws.onerror = () => {
          wsConnected = false;
        };
      } catch {
        startSseFallback();
      }
    };

    connectWebSocket();

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        if (window.__waslaSwRegistration && navigator.onLine) {
          window.__waslaSwRegistration.update().catch(() => {});
        }
        void triggerSync('resume');
      }
      startPolling();
    };

    const handleResumeOrOnline = () => {
      if (window.__waslaSwRegistration && navigator.onLine) {
        window.__waslaSwRegistration.update().catch(() => {});
      }
      void triggerSync('resume');
    };

    startPolling();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    window.addEventListener('focus', handleResumeOrOnline);
    window.addEventListener('online', handleResumeOrOnline);
    window.addEventListener('pageshow', handleResumeOrOnline);

    return () => {
      disposed = true;
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (wsReconnectTimer !== null) window.clearTimeout(wsReconnectTimer);
      stopSseFallback();
      if (webSocket) {
        try {
          webSocket.close();
        } catch {
          // ignore
        }
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      window.removeEventListener('focus', handleResumeOrOnline);
      window.removeEventListener('online', handleResumeOrOnline);
      window.removeEventListener('pageshow', handleResumeOrOnline);
    };
  }, [enabled, pollIntervalMs, lastRevisionRef]);
}
