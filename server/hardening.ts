import fs from 'fs';
import path from 'path';

/**
 * Verifies that a mutation request's Origin (or Referer fallback) matches the
 * serving Host / X-Forwarded-Host, or carries an explicit non-simple header.
 * Allows requests with no Origin/Referer (e.g. non-browser API clients or Bearer calls).
 */
export function isAllowedMutationOrigin(params: {
  origin?: string;
  referer?: string;
  host?: string;
  forwardedHost?: string;
  hasCustomHeader?: boolean;
  extraAllowedOrigins?: string[];
}): boolean {
  if (params.hasCustomHeader) return true;

  const rawOrigin = (params.origin || '').trim();
  const rawReferer = (params.referer || '').trim();

  // No browser origin metadata (e.g. same-origin server calls / non-browser clients)
  if (!rawOrigin && !rawReferer) return true;

  let sourceHost = '';
  let sourceOrigin = '';
  try {
    const parsed = new URL(rawOrigin || rawReferer);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    sourceHost = parsed.host.toLowerCase();
    sourceOrigin = parsed.origin.toLowerCase();
  } catch {
    return false;
  }

  const allowedHosts = new Set<string>();
  const addHostHeader = (raw?: string) => {
    if (!raw) return;
    for (const part of raw.split(',')) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned) allowedHosts.add(cleaned);
    }
  };
  addHostHeader(params.host);
  addHostHeader(params.forwardedHost);

  if (allowedHosts.has(sourceHost)) return true;

  // Allow loopback hostnames (localhost / 127.0.0.1 / 0.0.0.0 / [::1]) across ports
  // (e.g. nginx preview proxy on :8080 forwarding to Node dev server on :3000)
  const extractHostname = (hostOrPort: string): string => {
    const clean = hostOrPort.trim().toLowerCase();
    if (clean.startsWith('[')) {
      const endBracket = clean.indexOf(']');
      return endBracket > 0 ? clean.slice(0, endBracket + 1) : clean;
    }
    const colonIdx = clean.indexOf(':');
    return colonIdx > 0 ? clean.slice(0, colonIdx) : clean;
  };
  const loopbackHostnames = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]']);
  const sourceHostname = extractHostname(sourceHost);
  if (
    loopbackHostnames.has(sourceHostname) &&
    Array.from(allowedHosts).some((h) => loopbackHostnames.has(extractHostname(h)))
  ) {
    return true;
  }

  if (Array.isArray(params.extraAllowedOrigins)) {
    for (const extra of params.extraAllowedOrigins) {
      const normalized = extra.trim().toLowerCase().replace(/\/+$/, '');
      if (normalized && normalized === sourceOrigin) return true;
    }
  }

  return false;
}

/**
 * Strictly confines a user-supplied backup directory path inside allowedBaseDir.
 * Rejects traversal escapes, null bytes, and empty paths.
 */
export function resolveSafeBackupPath(
  rawPath: string,
  allowedBaseDir: string
): { ok: true; resolved: string } | { ok: false; error: string } {
  if (typeof rawPath !== 'string' || !rawPath.trim() || rawPath.includes('\0')) {
    return { ok: false, error: 'يرجى إدخال مسار مجلد صالح.' };
  }
  const baseResolved = path.resolve(allowedBaseDir);
  const trimmed = rawPath.trim();
  const candidate = path.isAbsolute(trimmed)
    ? path.resolve(trimmed)
    : path.resolve(baseResolved, trimmed);

  if (candidate !== baseResolved && !candidate.startsWith(baseResolved + path.sep)) {
    return {
      ok: false,
      error: 'يجب أن يكون مسار النسخ الاحتياطية داخل مجلد النسخ المسموح به على الخادم.',
    };
  }
  return { ok: true, resolved: candidate };
}

/**
 * Safely quotes a SQL identifier (table or column name).
 */
export function escapeSqlIdentifier(identifier: string): string {
  const safe = String(identifier || '').replace(/\0/g, '').replace(/"/g, '""');
  return `"${safe}"`;
}

/**
 * Strips newlines and control characters before interpolating text into a SQL comment line.
 */
export function escapeSqlComment(text: unknown): string {
  return String(text ?? '')
    .replace(/[\r\n\0\x01-\x08\x0B\x0C\x0E-\x1F\x7F]+/g, ' ')
    .trim();
}

/**
 * Escapes a JS value into a safe PostgreSQL SQL literal.
 * Guards against NaN/Infinity, null bytes, backslashes, and single quotes.
 */
export function escapeSqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'number') {
    return Number.isFinite(val) ? String(val) : 'NULL';
  }
  const raw = typeof val === 'object' ? JSON.stringify(val) : String(val);
  const cleaned = raw.replace(/\0/g, '');
  if (cleaned.includes('\\')) {
    return `E'${cleaned.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
  }
  return `'${cleaned.replace(/'/g, "''")}'`;
}

/**
 * Builds an O(1) Map index keyed by `id`.
 */
export function buildIdIndex<T extends { id: string }>(items: readonly T[]): Map<string, T> {
  const map = new Map<string, T>();
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (item && typeof item.id === 'string') {
      map.set(item.id, item);
    }
  }
  return map;
}

/**
 * Groups items into an O(1) Map of arrays by a string key extractor.
 */
export function groupByKey<T>(
  items: readonly T[],
  getKey: (item: T) => string | undefined | null
): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const key = getKey(item);
    if (!key) continue;
    const bucket = map.get(key);
    if (bucket) {
      bucket.push(item);
    } else {
      map.set(key, [item]);
    }
  }
  return map;
}

/**
 * Splits an array into fixed-size chunks for batch database inserts/upserts.
 */
export function chunkArray<T>(items: readonly T[], chunkSize = 100): T[][] {
  const safeSize = Math.max(1, Math.floor(chunkSize));
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    out.push(items.slice(i, i + safeSize));
  }
  return out;
}

/**
 * Reads up to the last `maxLines` non-empty lines from a log file without loading
 * the entire file into memory.
 */
export async function tailLinesFromFile(
  filePath: string,
  maxLines = 5000,
  maxReadBytes = 2 * 1024 * 1024
): Promise<string[]> {
  let handle: fs.promises.FileHandle | null = null;
  try {
    handle = await fs.promises.open(filePath, 'r');
    const stat = await handle.stat();
    if (stat.size <= 0) return [];
    const bytesToRead = Math.min(stat.size, Math.max(1024, maxReadBytes));
    const startOffset = stat.size - bytesToRead;
    const buffer = Buffer.allocUnsafe(bytesToRead);
    const { bytesRead } = await handle.read(buffer, 0, bytesToRead, startOffset);
    let content = buffer.subarray(0, bytesRead).toString('utf8');
    // If we started mid-file, discard the potentially truncated first line.
    if (startOffset > 0) {
      const firstNewline = content.indexOf('\n');
      content = firstNewline >= 0 ? content.slice(firstNewline + 1) : '';
    }
    const lines = content
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    return lines.length > maxLines ? lines.slice(-maxLines) : lines;
  } finally {
    if (handle) {
      await handle.close().catch(() => {});
    }
  }
}

/**
 * Verifies a safe raster/video data URL or URL format; rejects SVG and executable schemes.
 */
export function isSafeMediaValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('data:image/svg') ||
    lower.startsWith('data:text/') ||
    lower.startsWith('data:application/xhtml') ||
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:')
  ) {
    return false;
  }
  if (lower.startsWith('data:')) {
    return /^data:(image\/(png|jpe?g|webp|gif|avif)|video\/(mp4|webm|quicktime|ogg));base64,/i.test(
      trimmed
    );
  }
  return true;
}

export const ALLOWED_SQL_RESTORE_TABLES = new Set([
  'users', 'stores', 'products', 'categories', 'barcode_catalog', 'orders',
  'craft_quotes', 'favorite_stores', 'wallet_transactions', 'chat_messages',
  'audit_logs', 'governorates', 'store_members', 'stock_movements',
  'business_contacts', 'business_invoices', 'stocktake_sessions',
  'store_accounts', 'store_account_entries', 'business_expenses',
  'business_offers', 'wholesale_listings', 'wholesale_orders',
  'wholesale_messages', 'business_audit_logs', 'platform_documents',
  'direct_transport_requests', 'transport_bids', 'haraj_listings',
  'haraj_messages', 'haraj_reports', 'real_estate_ads', 'driver_wallets',
  'customer_trust_scores',
]);

/**
 * Strips single-quoted string literals so keyword/semicolon validation inspects
 * only SQL syntax outside data values.
 */
function stripSqlStringLiterals(line: string): { ok: true; stripped: string } | { ok: false } {
  let out = '';
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === "'") {
      const isEscaped = i > 0 && (line[i - 1] === 'E' || line[i - 1] === 'e');
      out += "''";
      i += 1;
      let closed = false;
      while (i < line.length) {
        if (isEscaped && line[i] === '\\') {
          i += 2;
          continue;
        }
        if (line[i] === "'") {
          if (line[i + 1] === "'") {
            i += 2;
            continue;
          }
          closed = true;
          i += 1;
          break;
        }
        i += 1;
      }
      if (!closed) return { ok: false };
      continue;
    }
    if (ch === '$') {
      // Disallow dollar-quoting inside restore dumps
      return { ok: false };
    }
    out += ch;
    i += 1;
  }
  return { ok: true, stripped: out };
}

/**
 * Strictly validates a SQL restore dump so only comment lines,
 * `DELETE FROM "<allowed_table>";`, and flat single-row `INSERT INTO "<allowed_table>" (...) VALUES (...);`
 * statements without subqueries, comments, or dangerous keywords are accepted.
 */
export function validateSqlRestoreScript(
  sqlText: string
): { ok: true; statements: string[] } | { ok: false; error: string } {
  if (!sqlText || !sqlText.trim()) {
    return { ok: false, error: 'ملف SQL فارغ أو غير صالح.' };
  }
  if (sqlText.includes('\0')) {
    return { ok: false, error: 'تم رفض الملف: يحتوي على محارف غير صالحة.' };
  }
  const statements: string[] = [];
  const rawLines = sqlText.split(/\r?\n/);

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('--')) continue;

    const lit = stripSqlStringLiterals(line);
    if (!lit.ok) {
      return { ok: false, error: 'تم رفض الملف: صيغة نصوص SQL غير صالحة أو غير مدعومة.' };
    }
    const syntax = lit.stripped;
    if (syntax.includes('/*') || syntax.includes('*/') || syntax.includes('--')) {
      return { ok: false, error: 'تم رفض الملف: يحتوي على تعليقات مضمنة غير مسموحة.' };
    }
    if ((syntax.match(/;/g) || []).length !== 1 || !syntax.endsWith(';')) {
      return { ok: false, error: 'تم رفض الملف: يجب أن يحتوي كل سطر على أمر واحد فقط.' };
    }

    const delMatch = /^DELETE\s+FROM\s+"([a-z_]+)"\s*;$/i.exec(syntax);
    if (delMatch) {
      const table = delMatch[1].toLowerCase();
      if (!ALLOWED_SQL_RESTORE_TABLES.has(table)) {
        return { ok: false, error: `تم رفض الملف: جدول غير مصرح به (${table}).` };
      }
      statements.push(`DELETE FROM "${table}";`);
      continue;
    }

    const insMatch = /^INSERT\s+INTO\s+"([a-z_]+)"\s*\(([^()]+)\)\s*VALUES\s*\(([^()]+)\)\s*;$/i.exec(syntax);
    if (insMatch) {
      const table = insMatch[1].toLowerCase();
      if (!ALLOWED_SQL_RESTORE_TABLES.has(table)) {
        return { ok: false, error: `تم رفض الملف: جدول غير مصرح به (${table}).` };
      }
      const colsRaw = insMatch[2].split(',').map((c) => c.trim());
      if (colsRaw.length === 0 || colsRaw.some((c) => !/^"[a-zA-Z_][a-zA-Z0-9_]*"$/.test(c))) {
        return { ok: false, error: 'تم رفض الملف: أسماء أعمدة غير صالحة.' };
      }
      const valsSyntax = insMatch[3];
      if (/\b(SELECT|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|COPY|VACUUM|CALL|DO|SET|RESET|PG_|LO_)\b/i.test(valsSyntax)) {
        return { ok: false, error: 'تم رفض الملف: يحتوي على تعبير أو دالة غير مسموحة داخل VALUES.' };
      }
      statements.push(line);
      continue;
    }

    return {
      ok: false,
      error: 'تم رفض الملف: يُسمح فقط بأوامر الاستعادة القياسية (DELETE/INSERT) للجداول المعتمدة.',
    };
  }

  if (statements.length === 0) {
    return { ok: false, error: 'لم يتم العثور على بيانات استعادة صالحة داخل ملف SQL.' };
  }
  return { ok: true, statements };
}

