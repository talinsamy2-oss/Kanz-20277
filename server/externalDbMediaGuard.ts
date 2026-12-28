import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SqlPlatformSnapshot } from '../src/db/repository';
import {
  extensionFromMimeType,
  isValidGeneratedMediaFilename,
} from './mediaFileHelpers';

export const DEFAULT_MAX_EXTERNAL_DB_DATA_URI_CHARS = 2048;
export const MAX_IMAGE_BINARY_BYTES = 3_500_000;
export const MAX_VIDEO_BINARY_BYTES = 12 * 1024 * 1024;
const DEFAULT_FALLBACK_IMAGE = '/assets/brand-fallback.svg';

const ALLOWED_IMAGE_MIME_RE = /^image\/(jpeg|jpg|png|webp)$/i;
const ALLOWED_VIDEO_MIME_RE = /^video\/(mp4|webm|ogg|quicktime|x-m4v)$/i;

export interface PersistDataUriResult {
  url: string;
  filename: string;
  sizeBytes: number;
  deduplicated: boolean;
}

export interface ExternalDbSanitizeStats {
  externalizedCount: number;
  strippedCount: number;
  bytesSaved: number;
}

export function isCompactMediaReference(
  value: unknown,
  maxDataUriChars = DEFAULT_MAX_EXTERNAL_DB_DATA_URI_CHARS
): boolean {
  if (typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('data:')) {
    if (trimmed.toLowerCase().startsWith('data:video/')) return false;
    return trimmed.length <= maxDataUriChars;
  }
  return true;
}

/**
 * Resolves a stored media filename to either the local Express media endpoint
 * or an optional HTTPS external CDN / object storage base URL (such as Cloudflare R2).
 * Rejects non-HTTPS schemes and invalid filenames to keep media URLs safe.
 */
export function resolveGeneratedMediaUrl(
  filename: string,
  publicBaseUrl: string | undefined = process.env.MEDIA_CDN_PUBLIC_BASE_URL
): string {
  const cleanName = String(filename || '').trim();
  if (!isValidGeneratedMediaFilename(cleanName)) {
    return DEFAULT_FALLBACK_IMAGE;
  }
  const rawBase = String(publicBaseUrl || '').trim().replace(/\/+$/, '');
  if (rawBase) {
    try {
      const parsed = new URL(rawBase);
      if (parsed.protocol === 'https:' && parsed.hostname) {
        return `${rawBase}/${cleanName}`;
      }
    } catch {
      // Ignore invalid URL and fall back to local endpoint
    }
  }
  return `/api/media/generated/${cleanName}`;
}

export function persistDataUriToGeneratedMedia(
  dataUri: string,
  mediaDir: string
): PersistDataUriResult | null {
  const trimmed = typeof dataUri === 'string' ? dataUri.trim() : '';
  if (!trimmed.startsWith('data:')) return null;

  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(trimmed);
  if (!match) return null;

  const mime = match[1].trim().toLowerCase();
  const isImage = ALLOWED_IMAGE_MIME_RE.test(mime);
  const isVideo = !isImage && ALLOWED_VIDEO_MIME_RE.test(mime);
  if (!isImage && !isVideo) return null;

  const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  const maxBytes = isVideo ? MAX_VIDEO_BINARY_BYTES : MAX_IMAGE_BINARY_BYTES;
  if (buf.length === 0 || buf.length > maxBytes) return null;

  const ext = extensionFromMimeType(mime);
  if (ext === 'bin') return null;

  const hash = crypto
    .createHash('sha256')
    .update(buf)
    .digest('hex')
    .slice(0, 24);
  const prefix = isVideo ? 'vid' : 'img';
  const filename = `${prefix}-${hash}.${ext}`;
  if (!isValidGeneratedMediaFilename(filename)) return null;

  const resolvedMediaDir = path.resolve(mediaDir);
  if (!fs.existsSync(resolvedMediaDir)) {
    fs.mkdirSync(resolvedMediaDir, { recursive: true });
  }
  const targetPath = path.resolve(resolvedMediaDir, filename);
  if (!targetPath.startsWith(resolvedMediaDir + path.sep)) {
    return null;
  }

  let deduplicated = false;
  if (fs.existsSync(targetPath)) {
    deduplicated = true;
  } else {
    const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, buf);
    fs.renameSync(tmpPath, targetPath);
  }

  return {
    url: resolveGeneratedMediaUrl(filename),
    filename,
    sizeBytes: buf.length,
    deduplicated,
  };
}

export function externalizeMediaFieldToDisk(
  value: string | undefined,
  mediaDir: string,
  kind: 'image' | 'video' = 'image'
): string | undefined {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!trimmed.startsWith('data:')) {
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  if (kind === 'image' && !lower.startsWith('data:image/')) {
    return undefined;
  }
  if (kind === 'video' && !lower.startsWith('data:video/')) {
    return undefined;
  }

  const saved = persistDataUriToGeneratedMedia(trimmed, mediaDir);
  if (saved) {
    return saved.url;
  }

  // Keep only tiny inline SVG/PNG thumbnails if needed, never oversized blobs
  if (kind === 'image' && trimmed.length <= DEFAULT_MAX_EXTERNAL_DB_DATA_URI_CHARS) {
    return trimmed;
  }
  return undefined;
}

function sanitizeMediaStringForSql(
  value: string | undefined,
  kind: 'image' | 'video',
  stats: ExternalDbSanitizeStats,
  mediaDir?: string,
  maxInlineDataUriChars = DEFAULT_MAX_EXTERNAL_DB_DATA_URI_CHARS,
  fallback = ''
): string | undefined {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed || !trimmed.startsWith('data:')) {
    return value;
  }

  const lower = trimmed.toLowerCase();
  const isVideoData = lower.startsWith('data:video/');
  const isOversized = isVideoData || trimmed.length > maxInlineDataUriChars;

  if (!isOversized) {
    return value;
  }

  if (mediaDir) {
    const saved = persistDataUriToGeneratedMedia(trimmed, mediaDir);
    if (saved) {
      stats.externalizedCount += 1;
      stats.bytesSaved += Math.max(0, trimmed.length - saved.url.length);
      return saved.url;
    }
  }

  stats.strippedCount += 1;
  stats.bytesSaved += Math.max(0, trimmed.length - fallback.length);
  return kind === 'video' ? undefined : fallback || undefined;
}

function sanitizeMediaArrayForSql(
  items: string[] | undefined,
  stats: ExternalDbSanitizeStats,
  mediaDir?: string,
  maxInlineDataUriChars = DEFAULT_MAX_EXTERNAL_DB_DATA_URI_CHARS
): string[] | undefined {
  if (!Array.isArray(items)) return items;
  const next: string[] = [];
  for (const item of items) {
    const sanitized = sanitizeMediaStringForSql(
      item,
      'image',
      stats,
      mediaDir,
      maxInlineDataUriChars,
      ''
    );
    if (sanitized) next.push(sanitized);
  }
  return next;
}

export function sanitizeSnapshotForExternalDb(
  snapshot: SqlPlatformSnapshot,
  options: {
    mediaDir?: string;
    maxInlineDataUriChars?: number;
    fallbackImage?: string;
  } = {}
): { snapshot: SqlPlatformSnapshot; stats: ExternalDbSanitizeStats } {
  const maxInline =
    options.maxInlineDataUriChars ?? DEFAULT_MAX_EXTERNAL_DB_DATA_URI_CHARS;
  const fallbackImg = options.fallbackImage ?? DEFAULT_FALLBACK_IMAGE;
  const stats: ExternalDbSanitizeStats = {
    externalizedCount: 0,
    strippedCount: 0,
    bytesSaved: 0,
  };

  const cleanSnapshot: SqlPlatformSnapshot = {
    ...snapshot,
    users: (snapshot.users || []).map((u) => ({
      ...u,
      nationalIdPhoto: sanitizeMediaStringForSql(
        u.nationalIdPhoto,
        'image',
        stats,
        options.mediaDir,
        maxInline,
        ''
      ),
      vehicleDocsPhoto: sanitizeMediaStringForSql(
        u.vehicleDocsPhoto,
        'image',
        stats,
        options.mediaDir,
        maxInline,
        ''
      ),
    })),
    stores: (snapshot.stores || []).map((s) => ({
      ...s,
      image:
        sanitizeMediaStringForSql(
          s.image,
          'image',
          stats,
          options.mediaDir,
          maxInline,
          fallbackImg
        ) || fallbackImg,
      coverImage: sanitizeMediaStringForSql(
        s.coverImage,
        'image',
        stats,
        options.mediaDir,
        maxInline,
        ''
      ),
      portfolioImages: sanitizeMediaArrayForSql(
        s.portfolioImages,
        stats,
        options.mediaDir,
        maxInline
      ),
    })),
    products: (snapshot.products || []).map((p) => ({
      ...p,
      image:
        sanitizeMediaStringForSql(
          p.image,
          'image',
          stats,
          options.mediaDir,
          maxInline,
          fallbackImg
        ) || fallbackImg,
      videoUrl: sanitizeMediaStringForSql(
        p.videoUrl,
        'video',
        stats,
        options.mediaDir,
        maxInline,
        ''
      ),
      variants: Array.isArray(p.variants)
        ? p.variants.map((v) => ({
            ...v,
            image: sanitizeMediaStringForSql(
              v.image,
              'image',
              stats,
              options.mediaDir,
              maxInline,
              ''
            ),
          }))
        : p.variants,
    })),
    barcodeCatalog: (snapshot.barcodeCatalog || []).map((b) => ({
      ...b,
      image:
        sanitizeMediaStringForSql(
          b.image,
          'image',
          stats,
          options.mediaDir,
          maxInline,
          fallbackImg
        ) || fallbackImg,
      videoUrl: sanitizeMediaStringForSql(
        b.videoUrl,
        'video',
        stats,
        options.mediaDir,
        maxInline,
        ''
      ),
    })),
    harajListings: (snapshot.harajListings || []).map((h) => ({
      ...h,
      images:
        sanitizeMediaArrayForSql(
          h.images,
          stats,
          options.mediaDir,
          maxInline
        ) || [],
      videoUrl: sanitizeMediaStringForSql(
        h.videoUrl,
        'video',
        stats,
        options.mediaDir,
        maxInline,
        ''
      ),
    })),
    realEstateAds: (snapshot.realEstateAds || []).map((r) => ({
      ...r,
      images:
        sanitizeMediaArrayForSql(
          r.images,
          stats,
          options.mediaDir,
          maxInline
        ) || [],
      videoUrl: sanitizeMediaStringForSql(
        r.videoUrl,
        'video',
        stats,
        options.mediaDir,
        maxInline,
        ''
      ),
    })),
    platformDocuments: (snapshot.platformDocuments || []).map((d) => ({
      ...d,
      fileDataUrl:
        typeof d.fileDataUrl === 'string' &&
        d.fileDataUrl.startsWith('data:') &&
        d.fileDataUrl.length > maxInline
          ? (() => {
              stats.strippedCount += 1;
              stats.bytesSaved += d.fileDataUrl.length;
              return '';
            })()
          : d.fileDataUrl,
    })),
  };

  return { snapshot: cleanSnapshot, stats };
}

export function findOversizedExternalDbPayloads(
  snapshot: SqlPlatformSnapshot,
  maxInlineDataUriChars = DEFAULT_MAX_EXTERNAL_DB_DATA_URI_CHARS
): Array<{ entity: string; id: string; field: string; length: number }> {
  const issues: Array<{ entity: string; id: string; field: string; length: number }> = [];
  const check = (entity: string, id: string, field: string, value: unknown) => {
    if (!isCompactMediaReference(value, maxInlineDataUriChars)) {
      issues.push({
        entity,
        id,
        field,
        length: String(value || '').length,
      });
    }
  };

  for (const u of snapshot.users || []) {
    check('user', u.id, 'nationalIdPhoto', u.nationalIdPhoto);
    check('user', u.id, 'vehicleDocsPhoto', u.vehicleDocsPhoto);
  }
  for (const s of snapshot.stores || []) {
    check('store', s.id, 'image', s.image);
    check('store', s.id, 'coverImage', s.coverImage);
    (s.portfolioImages || []).forEach((img, idx) =>
      check('store', s.id, `portfolioImages[${idx}]`, img)
    );
  }
  for (const p of snapshot.products || []) {
    check('product', p.id, 'image', p.image);
    check('product', p.id, 'videoUrl', p.videoUrl);
    (p.variants || []).forEach((v, idx) =>
      check('product', p.id, `variants[${idx}].image`, v.image)
    );
  }
  for (const b of snapshot.barcodeCatalog || []) {
    check('barcodeCatalog', b.barcode, 'image', b.image);
    check('barcodeCatalog', b.barcode, 'videoUrl', b.videoUrl);
  }
  for (const h of snapshot.harajListings || []) {
    (h.images || []).forEach((img, idx) =>
      check('haraj', h.id, `images[${idx}]`, img)
    );
    check('haraj', h.id, 'videoUrl', h.videoUrl);
  }
  for (const r of snapshot.realEstateAds || []) {
    (r.images || []).forEach((img, idx) =>
      check('realEstate', r.id, `images[${idx}]`, img)
    );
    check('realEstate', r.id, 'videoUrl', r.videoUrl);
  }
  return issues;
}
