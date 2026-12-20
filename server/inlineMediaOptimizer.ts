import crypto from 'node:crypto';
import type express from 'express';

export interface CachedBinaryMedia {
  key: string;
  mimeType: string;
  ext: string;
  buffer: Buffer;
  etag: string;
  createdAt: number;
}

const DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp|gif|avif);base64,([A-Za-z0-9+/=\s]+)$/i;
const SAFE_MEDIA_KEY_RE = /^[a-f0-9]{20}\.(jpg|png|webp|gif|avif)$/;

const EXT_BY_SUBTYPE: Record<string, { ext: string; mime: string }> = {
  jpeg: { ext: 'jpg', mime: 'image/jpeg' },
  jpg: { ext: 'jpg', mime: 'image/jpeg' },
  png: { ext: 'png', mime: 'image/png' },
  webp: { ext: 'webp', mime: 'image/webp' },
  gif: { ext: 'gif', mime: 'image/gif' },
  avif: { ext: 'avif', mime: 'image/avif' },
};

const MAX_ENTRIES = 500;
const MAX_TOTAL_BYTES = 100 * 1024 * 1024; // 100 MB cap
const MIN_INLINE_LEN_TO_EXTERNALIZE = 1024;

export interface InlineMediaStore {
  putDataUri: (dataUri: string) => string | null;
  get: (key: string) => CachedBinaryMedia | undefined;
  externalizeInValue: <T>(value: T) => { value: T; replacedCount: number; savedBytes: number };
  stats: () => { count: number; totalBytes: number };
}

export function createInlineMediaStore(options?: {
  maxEntries?: number;
  maxTotalBytes?: number;
  minLength?: number;
}): InlineMediaStore {
  const maxEntries = options?.maxEntries ?? MAX_ENTRIES;
  const maxTotalBytes = options?.maxTotalBytes ?? MAX_TOTAL_BYTES;
  const minLength = options?.minLength ?? MIN_INLINE_LEN_TO_EXTERNALIZE;

  const entries = new Map<string, CachedBinaryMedia>();
  let totalBytes = 0;

  function evictIfNeeded(incomingBytes: number): void {
    while (
      entries.size > 0 &&
      (entries.size >= maxEntries || totalBytes + incomingBytes > maxTotalBytes)
    ) {
      const oldestKey = entries.keys().next().value;
      if (!oldestKey) break;
      const oldest = entries.get(oldestKey);
      entries.delete(oldestKey);
      if (oldest) totalBytes = Math.max(0, totalBytes - oldest.buffer.byteLength);
    }
  }

  function putDataUri(dataUri: string): string | null {
    if (typeof dataUri !== 'string' || dataUri.length < minLength || !dataUri.startsWith('data:image/')) {
      return null;
    }
    const match = DATA_IMAGE_RE.exec(dataUri);
    if (!match) return null;

    const subtype = match[1].toLowerCase();
    const meta = EXT_BY_SUBTYPE[subtype];
    if (!meta) return null;

    const cleanB64 = match[2].replace(/\s+/g, '');
    if (cleanB64.length < 64) return null;

    let buffer: Buffer;
    try {
      buffer = Buffer.from(cleanB64, 'base64');
    } catch {
      return null;
    }
    if (buffer.byteLength === 0 || buffer.byteLength > 10 * 1024 * 1024) {
      return null;
    }

    const hash = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 20);
    const key = `${hash}.${meta.ext}`;

    const existing = entries.get(key);
    if (existing) {
      // Refresh LRU order
      entries.delete(key);
      entries.set(key, existing);
      return `/api/media/inline/${key}`;
    }

    evictIfNeeded(buffer.byteLength);
    entries.set(key, {
      key,
      mimeType: meta.mime,
      ext: meta.ext,
      buffer,
      etag: `"${hash}"`,
      createdAt: Date.now(),
    });
    totalBytes += buffer.byteLength;
    return `/api/media/inline/${key}`;
  }

  function get(key: string): CachedBinaryMedia | undefined {
    if (!SAFE_MEDIA_KEY_RE.test(key)) return undefined;
    const item = entries.get(key);
    if (!item) return undefined;
    // Refresh LRU order
    entries.delete(key);
    entries.set(key, item);
    return item;
  }

  function externalizeInValue<T>(root: T): { value: T; replacedCount: number; savedBytes: number } {
    let replacedCount = 0;
    let savedBytes = 0;
    const visited = new WeakSet<object>();

    function walk(node: unknown): unknown {
      if (typeof node === 'string') {
        if (node.length >= minLength && node.startsWith('data:image/')) {
          const url = putDataUri(node);
          if (url) {
            replacedCount += 1;
            savedBytes += Math.max(0, node.length - url.length);
            return url;
          }
        }
        return node;
      }
      if (node === null || typeof node !== 'object') {
        return node;
      }
      if (Buffer.isBuffer(node) || node instanceof Date) {
        return node;
      }
      if (visited.has(node)) {
        return node;
      }
      visited.add(node);

      if (Array.isArray(node)) {
        let changed = false;
        const out = node.map((item) => {
          const next = walk(item);
          if (next !== item) changed = true;
          return next;
        });
        return changed ? out : node;
      }

      const record = node as Record<string, unknown>;
      let changed = false;
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(record)) {
        const next = walk(v);
        if (next !== v) changed = true;
        out[k] = next;
      }
      return changed ? out : node;
    }

    const result = walk(root) as T;
    return { value: result, replacedCount, savedBytes };
  }

  return {
    putDataUri,
    get,
    externalizeInValue,
    stats: () => ({ count: entries.size, totalBytes }),
  };
}

export const globalInlineMediaStore = createInlineMediaStore();

export function registerInlineMediaRoutes(
  app: express.Express,
  store: InlineMediaStore = globalInlineMediaStore
): void {
  app.get('/api/media/inline/:key', (req, res) => {
    const key = String(req.params.key || '').trim();
    if (!SAFE_MEDIA_KEY_RE.test(key)) {
      res.status(400).json({ error: 'معرف الصورة غير صالح.' });
      return;
    }
    const item = store.get(key);
    if (!item) {
      res.status(404).json({ error: 'الصورة غير متوفرة في الذاكرة المؤقتة.' });
      return;
    }
    res.setHeader('Content-Type', item.mimeType);
    res.setHeader('Content-Length', String(item.buffer.byteLength));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('ETag', item.etag);
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const ifNoneMatch = String(req.headers['if-none-match'] || '').trim();
    if (ifNoneMatch === item.etag) {
      res.status(304).end();
      return;
    }
    res.status(200).send(item.buffer);
  });
}
