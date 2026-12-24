/**
 * Unified local persistence boundary decoupling UI components from raw
 * `window.localStorage` and IndexedDB (`offlineDb`) internals.
 */
import { getOfflineSnapshot, putOfflineSnapshot } from '../utils/offlineDb';

const SESSION_TOKEN_KEY = 'kanz_session_token';
const LEGACY_SESSION_TOKEN_KEY = 'wasla_session_token';
const GRID_COLUMNS_KEY = 'kanz_grid_columns';

export const LOCAL_SNAPSHOT_KEYS = {
  publicCatalog: 'public_catalog_v2',
  healthcareFacilities: 'healthcare_facilities_v1',
  jobListings: 'job_listings_v1',
} as const;

let inMemorySessionToken: string | null = null;

export function setAuthSessionToken(token: string | null): void {
  inMemorySessionToken = token && token.trim() ? token.trim() : null;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SESSION_TOKEN_KEY);
    window.localStorage.removeItem(LEGACY_SESSION_TOKEN_KEY);
    window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    window.sessionStorage.removeItem(LEGACY_SESSION_TOKEN_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function getAuthSessionToken(): string | null {
  return inMemorySessionToken;
}

export function getAuthBearerHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getAuthSessionToken();
  const headers: Record<string, string> = { ...(extra || {}) };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function getPreferredGridColumns(fallback: 3 | 4 = 4): 3 | 4 {
  if (typeof window === 'undefined') return fallback;
  try {
    const saved = window.localStorage.getItem(GRID_COLUMNS_KEY);
    return saved === '3' ? 3 : saved === '4' ? 4 : fallback;
  } catch {
    return fallback;
  }
}

export function setPreferredGridColumns(cols: 3 | 4): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GRID_COLUMNS_KEY, String(cols));
  } catch {
    // Ignore storage quota errors
  }
}

export async function readLocalSnapshot<T>(
  key: string
): Promise<{ data: T; isStale: boolean; updatedAt: string } | null> {
  return getOfflineSnapshot<T>(key);
}

export async function writeLocalSnapshot<T>(
  key: string,
  data: T,
  maxAgeMs = 15 * 60 * 1000
): Promise<void> {
  await putOfflineSnapshot<T>(key, data, maxAgeMs);
}
