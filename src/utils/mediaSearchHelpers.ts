export interface MediaSearchImageResult {
  title: string;
  imageUrl: string;
  sourceUrl?: string;
  domain: string;
  isDirectImage: boolean;
}

export interface MediaSearchVideoResult {
  title: string;
  videoId: string;
  watchUrl: string;
  embedUrl: string;
  thumbnailUrl: string;
  channel?: string;
  domain: string;
}

export interface MediaSearchSourceLink {
  title: string;
  url: string;
  domain: string;
}

export interface MediaSearchResponse {
  ok: boolean;
  type: 'image' | 'video';
  query: string;
  images: MediaSearchImageResult[];
  videos: MediaSearchVideoResult[];
  sources: MediaSearchSourceLink[];
  googleImagesSearchUrl: string;
  youtubeSearchUrl: string;
}

const PRIVATE_HOST_REGEX =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?|\[?fe80:.*\]?)$/i;

const DIRECT_IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|avif|gif)(\?|#|$)/i;

const KNOWN_IMAGE_CDN_HOSTS = [
  'images.unsplash.com',
  'images.pexels.com',
  'upload.wikimedia.org',
  'cdn.shopify.com',
  'res.cloudinary.com',
  'm.media-amazon.com',
  'lh3.googleusercontent.com',
  'i.ytimg.com',
];

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

export function cleanPlainText(value: unknown, maxLen = 140): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function isSafeExternalHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes('.')) return null;
    if (PRIVATE_HOST_REGEX.test(host)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isSafeExternalHttpsUrl(raw: unknown): string | null {
  const safe = isSafeExternalHttpUrl(raw);
  if (!safe) return null;
  if (safe.startsWith('http://')) {
    return `https://${safe.slice('http://'.length)}`;
  }
  return safe;
}

export function extractSafeHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

export function isLikelyDirectImageUrl(url: string): boolean {
  const safe = isSafeExternalHttpUrl(url);
  if (!safe) return false;
  if (DIRECT_IMAGE_EXT_REGEX.test(safe)) return true;
  const host = extractSafeHostname(safe);
  return KNOWN_IMAGE_CDN_HOSTS.some((cdn) => host === cdn || host.endsWith(`.${cdn}`));
}

export function extractYouTubeVideoId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    let candidate = '';
    if (host === 'youtu.be') {
      candidate = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
    } else if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (parsed.pathname === '/watch') {
        candidate = parsed.searchParams.get('v') || '';
      } else if (
        parsed.pathname.startsWith('/shorts/') ||
        parsed.pathname.startsWith('/embed/') ||
        parsed.pathname.startsWith('/live/')
      ) {
        candidate = parsed.pathname.split('/')[2] || '';
      }
    }
    return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function buildYouTubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export function buildYouTubeEmbedUrl(videoId: string): string {
  return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}`;
}

export function buildYouTubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
}

export function buildGoogleImagesSearchUrl(query: string): string {
  return `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(query)}`;
}

export function buildYouTubeSearchUrl(query: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

export function extractJsonObjectFromText(text: string): Record<string, unknown> | null {
  if (!text || typeof text !== 'string') return null;
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidates = [fenced?.[1], text];
  for (const raw of candidates) {
    if (!raw) continue;
    const trimmed = raw.trim();
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end <= start) continue;
    try {
      const parsed = JSON.parse(trimmed.slice(start, end + 1));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

export function extractUrlsFromText(text: string): string[] {
  if (!text || typeof text !== 'string') return [];
  const matches = text.match(/https?:\/\/[^\s"'<>)\]]+/gi) || [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of matches) {
    const cleaned = m.replace(/[.,;!?]+$/g, '');
    const safe = isSafeExternalHttpUrl(cleaned);
    if (safe && !seen.has(safe)) {
      seen.add(safe);
      out.push(safe);
    }
  }
  return out;
}

export function normalizeImageSearchResults(
  rawItems: Array<{ title?: unknown; imageUrl?: unknown; url?: unknown; sourceUrl?: unknown }>,
  fallbackQuery: string,
  limit = 10
): MediaSearchImageResult[] {
  const seen = new Set<string>();
  const directResults: MediaSearchImageResult[] = [];
  const secondaryResults: MediaSearchImageResult[] = [];

  for (const item of rawItems) {
    const rawImg = isSafeExternalHttpsUrl(item.imageUrl ?? item.url);
    if (!rawImg || seen.has(rawImg)) continue;
    // Skip search engine redirect wrappers and YouTube web pages as image results
    const domain = extractSafeHostname(rawImg);
    if (
      !domain ||
      domain === 'google.com' ||
      domain.endsWith('.google.com') ||
      domain === 'vertexaisearch.cloud.google.com'
    ) {
      continue;
    }
    seen.add(rawImg);
    const title = cleanPlainText(item.title, 110) || fallbackQuery;
    const sourceUrl = isSafeExternalHttpsUrl(item.sourceUrl) || undefined;
    const isDirect = isLikelyDirectImageUrl(rawImg);
    const entry: MediaSearchImageResult = {
      title,
      imageUrl: rawImg,
      sourceUrl,
      domain,
      isDirectImage: isDirect,
    };
    if (isDirect) {
      directResults.push(entry);
    } else {
      secondaryResults.push(entry);
    }
  }

  return [...directResults, ...secondaryResults].slice(0, limit);
}

export function normalizeVideoSearchResults(
  rawItems: Array<{ title?: unknown; url?: unknown; channel?: unknown }>,
  fallbackQuery: string,
  limit = 10
): MediaSearchVideoResult[] {
  const seen = new Set<string>();
  const results: MediaSearchVideoResult[] = [];

  for (const item of rawItems) {
    const rawUrl = typeof item.url === 'string' ? item.url : '';
    const videoId = extractYouTubeVideoId(rawUrl);
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);
    results.push({
      title: cleanPlainText(item.title, 120) || fallbackQuery,
      videoId,
      watchUrl: buildYouTubeWatchUrl(videoId),
      embedUrl: buildYouTubeEmbedUrl(videoId),
      thumbnailUrl: buildYouTubeThumbnailUrl(videoId),
      channel: cleanPlainText(item.channel, 60) || undefined,
      domain: 'youtube.com',
    });
    if (results.length >= limit) break;
  }

  return results;
}

export function normalizeSourceLinks(
  rawSources: Array<{ title?: unknown; url?: unknown }>,
  limit = 8
): MediaSearchSourceLink[] {
  const seen = new Set<string>();
  const out: MediaSearchSourceLink[] = [];
  for (const s of rawSources) {
    const safe = isSafeExternalHttpsUrl(s.url);
    if (!safe || seen.has(safe)) continue;
    const domain = extractSafeHostname(safe);
    if (!domain || domain === 'vertexaisearch.cloud.google.com') continue;
    seen.add(safe);
    out.push({
      title: cleanPlainText(s.title, 100) || domain,
      url: safe,
      domain,
    });
    if (out.length >= limit) break;
  }
  return out;
}
