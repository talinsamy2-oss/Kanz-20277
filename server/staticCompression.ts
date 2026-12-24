import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import type { NextFunction, Request, Response } from 'express';

export type SupportedEncoding = 'br' | 'gzip' | null;

const COMPRESSIBLE_CONTENT_TYPES: Record<string, string> = {
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const MIN_COMPRESS_BYTES = 1024;
const MAX_COMPRESS_BYTES = 4 * 1024 * 1024;
const MAX_CACHE_ENTRIES = 120;

export function selectStaticEncoding(acceptEncodingHeader: string | string[] | undefined): SupportedEncoding {
  const header = Array.isArray(acceptEncodingHeader)
    ? acceptEncodingHeader.join(',')
    : String(acceptEncodingHeader || '');
  const lower = header.toLowerCase();
  if (lower.includes('br')) return 'br';
  if (lower.includes('gzip')) return 'gzip';
  return null;
}

export function getCompressibleContentType(filePath: string): string | null {
  const ext = path.extname(filePath).toLowerCase();
  return COMPRESSIBLE_CONTENT_TYPES[ext] || null;
}

export function buildStaticCacheControl(filePath: string): string {
  const base = path.basename(filePath);
  if (
    filePath.endsWith('.html') ||
    base === 'sw.js' ||
    base === 'registerSW.js' ||
    base === 'manifest.webmanifest' ||
    base === 'build-meta.json' ||
    base.startsWith('workbox-')
  ) {
    return 'no-cache, no-store, must-revalidate';
  }
  if (filePath.includes(`${path.sep}assets${path.sep}`) && /\.(js|mjs|css)$/i.test(filePath)) {
    return 'public, max-age=31536000, immutable';
  }
  if (/\.(jpg|jpeg|png|webp|svg|woff2?|ico)$/i.test(filePath)) {
    return 'public, max-age=604800, stale-while-revalidate=86400';
  }
  return 'public, max-age=3600';
}

export function buildWeakEtag(size: number, mtimeMs: number): string {
  return `W/"${size.toString(16)}-${Math.floor(mtimeMs).toString(16)}"`;
}

interface CacheEntry {
  key: string;
  body: Buffer;
  etag: string;
  encoding: 'br' | 'gzip';
}

export function createStaticCompressionMiddleware(distPath: string) {
  const resolvedRoot = path.resolve(distPath);
  const cache = new Map<string, CacheEntry>();

  const setBoundedCache = (key: string, entry: CacheEntry) => {
    if (cache.has(key)) {
      cache.delete(key);
    } else if (cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) cache.delete(oldestKey);
    }
    cache.set(key, entry);
  };

  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    if (req.headers.range) {
      next();
      return;
    }

    const encoding = selectStaticEncoding(req.headers['accept-encoding']);
    if (!encoding) {
      next();
      return;
    }

    let decodedPath = '';
    try {
      decodedPath = decodeURIComponent(req.path || '/');
    } catch {
      next();
      return;
    }
    if (decodedPath.includes('\0')) {
      next();
      return;
    }

    const relativeTarget = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
    const candidatePath = path.resolve(resolvedRoot, relativeTarget);
    if (!candidatePath.startsWith(resolvedRoot + path.sep) && candidatePath !== path.join(resolvedRoot, 'index.html')) {
      next();
      return;
    }

    const contentType = getCompressibleContentType(candidatePath);
    if (!contentType) {
      next();
      return;
    }

    let stat: fs.Stats;
    try {
      stat = fs.statSync(candidatePath);
    } catch {
      next();
      return;
    }
    if (!stat.isFile() || stat.size < MIN_COMPRESS_BYTES || stat.size > MAX_COMPRESS_BYTES) {
      next();
      return;
    }

    const etag = buildWeakEtag(stat.size, stat.mtimeMs);
    const cacheControl = buildStaticCacheControl(candidatePath);
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', cacheControl);
    if (cacheControl.startsWith('no-cache')) {
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }

    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }

    const cacheKey = `${candidatePath}:${stat.mtimeMs}:${stat.size}:${encoding}`;
    let entry = cache.get(cacheKey);
    if (!entry) {
      try {
        const raw = fs.readFileSync(candidatePath);
        const compressed =
          encoding === 'br'
            ? zlib.brotliCompressSync(raw, {
                params: {
                  [zlib.constants.BROTLI_PARAM_QUALITY]: 5,
                },
              })
            : zlib.gzipSync(raw, { level: 6 });
        if (compressed.length >= raw.length) {
          next();
          return;
        }
        entry = { key: cacheKey, body: compressed, etag, encoding };
        setBoundedCache(cacheKey, entry);
      } catch {
        next();
        return;
      }
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Encoding', encoding);
    res.setHeader('Content-Length', String(entry.body.length));
    if (req.method === 'HEAD') {
      res.status(200).end();
      return;
    }
    res.status(200).end(entry.body);
  };
}
