import { hasValidPemEnvelope, normalizePemCertificate, normalizeSqlSslMode } from './sqlSslHelper.ts';

export type MediaServerProvider =
  | 'local'
  | 'cloudflare_r2'
  | 'oracle_object_storage'
  | 's3_compatible'
  | 'custom_cdn';

export const ALLOWED_MEDIA_PROVIDERS: readonly MediaServerProvider[] = [
  'local',
  'cloudflare_r2',
  'oracle_object_storage',
  's3_compatible',
  'custom_cdn',
];

export interface SqlConnectionExportFields {
  driver: string;
  host: string;
  port: string;
  database: string;
  user: string;
  sslMode: string;
  sslCa: string;
}

export interface MediaConnectionExportFields {
  provider: MediaServerProvider;
  publicBaseUrl: string;
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
}

export interface ConnectionProfileBundle {
  format: 'kanz-connection-profile';
  version: 1;
  exportedAt: string;
  includesSecrets: false;
  sql: SqlConnectionExportFields;
  media: MediaConnectionExportFields;
}

export function isSafeHttpsUrl(raw?: string | null): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      Boolean(parsed.hostname) &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

export function normalizeMediaProvider(raw?: unknown): MediaServerProvider {
  const val = String(raw || '').trim().toLowerCase() as MediaServerProvider;
  return ALLOWED_MEDIA_PROVIDERS.includes(val) ? val : 'local';
}

export function buildConnectionProfileExport(params: {
  sql: Partial<SqlConnectionExportFields>;
  media: Partial<MediaConnectionExportFields>;
  nowIso?: string;
}): ConnectionProfileBundle {
  const sslCaRaw = String(params.sql.sslCa || '').trim();
  const normalizedCa = sslCaRaw && hasValidPemEnvelope(sslCaRaw)
    ? normalizePemCertificate(sslCaRaw)
    : '';

  return {
    format: 'kanz-connection-profile',
    version: 1,
    exportedAt: params.nowIso || new Date().toISOString(),
    includesSecrets: false,
    sql: {
      driver: ['postgresql', 'mysql', 'mssql', 'sqlite'].includes(String(params.sql.driver))
        ? String(params.sql.driver)
        : 'postgresql',
      host: String(params.sql.host || '').trim(),
      port: String(params.sql.port || '5432').trim(),
      database: String(params.sql.database || '').trim(),
      user: String(params.sql.user || '').trim(),
      sslMode: normalizeSqlSslMode(params.sql.sslMode),
      sslCa: normalizedCa,
    },
    media: {
      provider: normalizeMediaProvider(params.media.provider),
      publicBaseUrl: String(params.media.publicBaseUrl || '').trim().replace(/\/+$/, ''),
      endpoint: String(params.media.endpoint || '').trim().replace(/\/+$/, ''),
      bucket: String(params.media.bucket || '').trim(),
      region: String(params.media.region || '').trim(),
      accessKeyId: String(params.media.accessKeyId || '').trim(),
    },
  };
}

export function parseConnectionProfileImport(
  rawText: string
): { ok: true; profile: ConnectionProfileBundle } | { ok: false; error: string } {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'الملف فارغ.' };
  }
  if (trimmed.length > 200_000) {
    return { ok: false, error: 'حجم ملف الإعدادات أكبر من الحد المسموح (200 كيلوبايت).' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'صيغة ملف JSON غير صالحة.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'بنية ملف الإعدادات غير صالحة.' };
  }

  const root = parsed as Record<string, unknown>;
  // Support both our wrapped profile bundle and flat legacy sql-config JSON
  const sqlObj =
    root.sql && typeof root.sql === 'object' && !Array.isArray(root.sql)
      ? (root.sql as Record<string, unknown>)
      : root;
  const mediaObj =
    root.media && typeof root.media === 'object' && !Array.isArray(root.media)
      ? (root.media as Record<string, unknown>)
      : {};

  const portStr = String(sqlObj.port ?? '5432').trim() || '5432';
  const parsedPort = Number.parseInt(portStr, 10);
  if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
    return { ok: false, error: 'رقم المنفذ (Port) في الملف غير صالح.' };
  }

  const rawCa = String(sqlObj.sslCa || '').trim();
  let normalizedCa = '';
  if (rawCa) {
    if (!hasValidPemEnvelope(rawCa)) {
      return { ok: false, error: 'شهادة الاتصال (sslCa) داخل الملف غير مكتملة الصيغة.' };
    }
    normalizedCa = normalizePemCertificate(rawCa);
  }

  const publicBaseUrl = String(mediaObj.publicBaseUrl || '').trim().replace(/\/+$/, '');
  const endpoint = String(mediaObj.endpoint || '').trim().replace(/\/+$/, '');
  if (!isSafeHttpsUrl(publicBaseUrl)) {
    return { ok: false, error: 'رابط العرض العام للصور والفيديوهات يجب أن يبدأ بـ https://' };
  }
  if (!isSafeHttpsUrl(endpoint)) {
    return { ok: false, error: 'رابط نقطة الاتصال (Endpoint) يجب أن يبدأ بـ https://' };
  }

  return {
    ok: true,
    profile: buildConnectionProfileExport({
      sql: {
        driver: String(sqlObj.driver || 'postgresql'),
        host: String(sqlObj.host || ''),
        port: String(parsedPort),
        database: String(sqlObj.database || ''),
        user: String(sqlObj.user || ''),
        sslMode: String(sqlObj.sslMode || 'disable'),
        sslCa: normalizedCa,
      },
      media: {
        provider: normalizeMediaProvider(mediaObj.provider),
        publicBaseUrl,
        endpoint,
        bucket: String(mediaObj.bucket || ''),
        region: String(mediaObj.region || ''),
        accessKeyId: String(mediaObj.accessKeyId || ''),
      },
    }),
  };
}

export interface ServerSetupTarget {
  label: string;
  url: string;
}

export function getDatabaseSetupTarget(driver?: string | null): ServerSetupTarget {
  switch (String(driver || '').trim().toLowerCase()) {
    case 'mssql':
      return {
        label: 'موقع إعداد SQL Server',
        url: 'https://azure.microsoft.com/en-us/products/azure-sql/database',
      };
    case 'sqlite':
      return {
        label: 'موقع إعداد SQLite السحابي',
        url: 'https://turso.tech/',
      };
    case 'mysql':
    case 'postgresql':
    default:
      return {
        label: 'موقع إعداد السيرفر (Oracle Cloud)',
        url: 'https://cloud.oracle.com/',
      };
  }
}

export function getMediaSetupTarget(
  provider?: MediaServerProvider | string | null,
  publicBaseUrl?: string | null
): ServerSetupTarget {
  const normalized = normalizeMediaProvider(provider);
  switch (normalized) {
    case 'oracle_object_storage':
      return {
        label: 'موقع إعداد Oracle Object Storage',
        url: 'https://cloud.oracle.com/object-storage/buckets',
      };
    case 's3_compatible':
      return {
        label: 'موقع إعداد S3 / MinIO',
        url: 'https://min.io/',
      };
    case 'custom_cdn': {
      const candidate = String(publicBaseUrl || '').trim();
      if (candidate && isSafeHttpsUrl(candidate)) {
        return {
          label: 'فتح موقع سيرفر الوسائط',
          url: candidate,
        };
      }
      return {
        label: 'موقع إعداد سيرفر الوسائط (R2)',
        url: 'https://dash.cloudflare.com/?to=/:account/r2/overview',
      };
    }
    case 'cloudflare_r2':
    case 'local':
    default:
      return {
        label: 'موقع إعداد Cloudflare R2',
        url: 'https://dash.cloudflare.com/?to=/:account/r2/overview',
      };
  }
}

