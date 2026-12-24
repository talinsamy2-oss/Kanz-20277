import { Readable } from 'node:stream';
import type express from 'express';
import {
  isSafeExternalHttpsUrl,
  parseSocialVideoUrl,
} from '../src/utils/mediaSearchHelpers';
import {
  buildExtraPlatformEmbedUrl,
  buildStreamProxyUrl,
  extractFacebookDirectVideoFromHtml,
  extractFxTwitterDirectVideo,
  extractMetaOgVideoFromHtml,
  extractRedditDirectVideo,
  extractTikTokDirectVideoFromHtml,
  isAllowedSocialResolveUrl,
  isAllowedVideoCdnUrl,
  type ResolvedSocialVideo,
} from '../src/utils/socialVideoResolverHelpers';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

interface CacheEntry {
  expiresAt: number;
  data: ResolvedSocialVideo;
}

const resolveCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 15 * 60_000;
const CACHE_MAX_SIZE = 200;

function readCache(key: string): ResolvedSocialVideo | null {
  const entry = resolveCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    resolveCache.delete(key);
    return null;
  }
  return entry.data;
}

function writeCache(key: string, data: ResolvedSocialVideo): void {
  if (resolveCache.size >= CACHE_MAX_SIZE) {
    const firstKey = resolveCache.keys().next().value;
    if (firstKey) resolveCache.delete(firstKey);
  }
  resolveCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data,
  });
}

async function resolveShortRedirect(url: string): Promise<string> {
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'ar,en;q=0.8',
      },
    });
    const finalUrl = isAllowedSocialResolveUrl(res.url);
    return finalUrl || url;
  } catch {
    return url;
  }
}

async function resolveTikTokVideo(watchUrl: string): Promise<{
  directVideoUrl: string | null;
  posterUrl: string | null;
  title: string | null;
}> {
  // Primary: clean watermark-free direct MP4 via tikwm public API
  try {
    const apiRes = await fetch(
      `https://www.tikwm.com/api/?url=${encodeURIComponent(watchUrl)}`,
      {
        signal: AbortSignal.timeout(5500),
        headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
      }
    );
    if (apiRes.ok) {
      const json = (await apiRes.json()) as {
        code?: number;
        data?: { play?: string; wmplay?: string; cover?: string; title?: string };
      };
      const candidate = json?.data?.play || json?.data?.wmplay || '';
      const valid = isAllowedVideoCdnUrl(candidate);
      if (valid) {
        return {
          directVideoUrl: valid,
          posterUrl: isSafeExternalHttpsUrl(json?.data?.cover || '') || null,
          title: typeof json?.data?.title === 'string' ? json.data.title.slice(0, 140) : null,
        };
      }
    }
  } catch {
    // fall through to direct TikTok HTML extraction
  }

  // Fallback: TikTok page HTML playAddr
  try {
    const htmlRes = await fetch(watchUrl, {
      signal: AbortSignal.timeout(5000),
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'ar,en;q=0.9',
      },
    });
    if (htmlRes.ok) {
      const html = await htmlRes.text();
      const extracted = extractTikTokDirectVideoFromHtml(html);
      if (extracted.directVideoUrl) {
        return { ...extracted, title: null };
      }
    }
  } catch {
    // keep graceful fallback
  }

  return { directVideoUrl: null, posterUrl: null, title: null };
}

async function resolveFacebookVideo(watchUrl: string): Promise<{
  directVideoUrl: string | null;
  posterUrl: string | null;
}> {
  const pluginUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(watchUrl)}&show_text=false`;
  try {
    const res = await fetch(pluginUrl, {
      signal: AbortSignal.timeout(5500),
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'ar,en;q=0.8',
      },
    });
    if (res.ok) {
      const html = await res.text();
      const extracted = extractFacebookDirectVideoFromHtml(html);
      if (extracted.directVideoUrl) return extracted;
    }
  } catch {
    // fall through to direct page
  }

  try {
    const pageRes = await fetch(watchUrl, {
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
      },
    });
    if (pageRes.ok) {
      const html = await pageRes.text();
      return extractFacebookDirectVideoFromHtml(html);
    }
  } catch {
    // keep graceful fallback
  }

  return { directVideoUrl: null, posterUrl: null };
}

async function resolveXVideo(watchUrl: string): Promise<{
  directVideoUrl: string | null;
  posterUrl: string | null;
  title: string | null;
}> {
  try {
    const u = new URL(watchUrl);
    const match = u.pathname.match(/\/([^/]+)\/status\/(\d{6,25})/);
    const user = match?.[1] || 'i';
    const id = match?.[2] || '';
    if (!id) return { directVideoUrl: null, posterUrl: null, title: null };

    const res = await fetch(
      `https://api.fxtwitter.com/${encodeURIComponent(user)}/status/${encodeURIComponent(id)}`,
      {
        signal: AbortSignal.timeout(5000),
        headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
      }
    );
    if (!res.ok) return { directVideoUrl: null, posterUrl: null, title: null };
    const json = await res.json();
    return extractFxTwitterDirectVideo(json);
  } catch {
    return { directVideoUrl: null, posterUrl: null, title: null };
  }
}

async function resolveRedditVideo(watchUrl: string): Promise<{
  directVideoUrl: string | null;
  posterUrl: string | null;
  title: string | null;
}> {
  try {
    const clean = watchUrl.split('?')[0].replace(/\/$/, '');
    const res = await fetch(`${clean}.json`, {
      signal: AbortSignal.timeout(5000),
      headers: { 'User-Agent': 'aistudio-build/1.0' },
    });
    if (!res.ok) return { directVideoUrl: null, posterUrl: null, title: null };
    const json = await res.json();
    return extractRedditDirectVideo(json);
  } catch {
    return { directVideoUrl: null, posterUrl: null, title: null };
  }
}

async function resolveGenericOgVideo(
  url: string,
  extraEmbedFallback = false
): Promise<{
  directVideoUrl: string | null;
  posterUrl: string | null;
  title: string | null;
}> {
  const target = extraEmbedFallback ? `${url.replace(/\/$/, '')}/embed/captioned/` : url;
  try {
    const res = await fetch(target, {
      signal: AbortSignal.timeout(5000),
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'ar,en;q=0.8',
      },
    });
    if (!res.ok) return { directVideoUrl: null, posterUrl: null, title: null };
    const html = await res.text();
    return extractMetaOgVideoFromHtml(html);
  } catch {
    return { directVideoUrl: null, posterUrl: null, title: null };
  }
}

async function resolveSocialVideoLive(initialUrl: string): Promise<ResolvedSocialVideo> {
  const cached = readCache(initialUrl);
  if (cached) return cached;

  let watchUrl = initialUrl;
  let parsed = parseSocialVideoUrl(watchUrl);
  if (!parsed) {
    return {
      ok: false,
      platform: 'other',
      watchUrl: initialUrl,
      directVideoUrl: null,
      streamProxyUrl: null,
      embedUrl: null,
      posterUrl: null,
      title: null,
      mode: 'external',
      canPlayInline: false,
    };
  }

  // Expand short redirect URLs (vm.tiktok.com, vt.tiktok.com, fb.watch, pin.it, t.snapchat.com, dai.ly, s.kw.ai, redd.it)
  const needsRedirect =
    /^(vm\.tiktok\.com|vt\.tiktok\.com|fb\.watch|pin\.it|t\.snapchat\.com|dai\.ly|s\.kw\.ai|redd\.it|instagr\.am)$/i.test(
      parsed.domain
    ) ||
    /\/(t|share)\//i.test(watchUrl);

  if (needsRedirect) {
    const expanded = await resolveShortRedirect(watchUrl);
    const reparsed = parseSocialVideoUrl(expanded);
    if (reparsed) {
      watchUrl = reparsed.watchUrl;
      parsed = reparsed;
    }
  }

  let directVideoUrl: string | null = null;
  let posterUrl: string | null = parsed.thumbnailUrl || null;
  let title: string | null = null;
  const embedUrl = buildExtraPlatformEmbedUrl(watchUrl) || parsed.embedUrl;

  if (parsed.platform === 'tiktok') {
    const res = await resolveTikTokVideo(watchUrl);
    directVideoUrl = res.directVideoUrl;
    posterUrl = res.posterUrl || posterUrl;
    title = res.title;
  } else if (parsed.platform === 'facebook') {
    const res = await resolveFacebookVideo(watchUrl);
    directVideoUrl = res.directVideoUrl;
    posterUrl = res.posterUrl || posterUrl;
  } else if (parsed.platform === 'x') {
    const res = await resolveXVideo(watchUrl);
    directVideoUrl = res.directVideoUrl;
    posterUrl = res.posterUrl || posterUrl;
    title = res.title;
  } else if (parsed.platform === 'reddit') {
    const res = await resolveRedditVideo(watchUrl);
    directVideoUrl = res.directVideoUrl;
    posterUrl = res.posterUrl || posterUrl;
    title = res.title;
  } else if (parsed.platform === 'instagram') {
    const embedRes = await resolveGenericOgVideo(watchUrl, true);
    directVideoUrl = embedRes.directVideoUrl;
    posterUrl = embedRes.posterUrl || posterUrl;
    title = embedRes.title;
    if (!directVideoUrl) {
      const pageRes = await resolveGenericOgVideo(watchUrl, false);
      directVideoUrl = pageRes.directVideoUrl;
      posterUrl = posterUrl || pageRes.posterUrl;
      title = title || pageRes.title;
    }
  } else if (parsed.platform === 'telegram') {
    const res = await resolveGenericOgVideo(embedUrl || watchUrl, false);
    directVideoUrl = res.directVideoUrl;
    posterUrl = res.posterUrl || posterUrl;
    title = res.title;
  } else if (
    parsed.platform === 'snapchat' ||
    parsed.platform === 'pinterest' ||
    parsed.platform === 'linkedin' ||
    parsed.platform === 'threads' ||
    parsed.platform === 'kwai'
  ) {
    const res = await resolveGenericOgVideo(watchUrl, false);
    directVideoUrl = res.directVideoUrl;
    posterUrl = res.posterUrl || posterUrl;
    title = res.title;
  }

  const streamProxyUrl = directVideoUrl ? buildStreamProxyUrl(directVideoUrl) : null;
  const mode: ResolvedSocialVideo['mode'] = directVideoUrl
    ? 'direct'
    : embedUrl
      ? 'embed'
      : 'external';

  const result: ResolvedSocialVideo = {
    ok: true,
    platform: parsed.platform,
    watchUrl,
    directVideoUrl,
    streamProxyUrl,
    embedUrl,
    posterUrl,
    title,
    mode,
    canPlayInline: mode !== 'external',
  };

  writeCache(initialUrl, result);
  return result;
}

export interface SocialVideoResolverDeps {
  app: express.Express;
  checkRateLimit?: (
    req: express.Request,
    res: express.Response,
    bucket: string,
    maxRequests: number,
    windowMs: number,
    suffix?: string
  ) => boolean;
}

export function registerSocialVideoResolverRoutes(deps: SocialVideoResolverDeps): void {
  const { app, checkRateLimit } = deps;

  app.get('/api/media/resolve-video', async (req, res) => {
    if (checkRateLimit && !checkRateLimit(req, res, 'media-resolve', 60, 60_000)) {
      return;
    }
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const allowedUrl = isAllowedSocialResolveUrl(rawUrl);
    if (!allowedUrl) {
      res.status(400).json({ ok: false, error: 'رابط الفيديو غير صالح أو غير مدعوم.' });
      return;
    }

    try {
      const resolved = await resolveSocialVideoLive(allowedUrl);
      res.json(resolved);
    } catch {
      const parsed = parseSocialVideoUrl(allowedUrl);
      const fallbackEmbed = buildExtraPlatformEmbedUrl(allowedUrl) || parsed?.embedUrl || null;
      res.json({
        ok: true,
        platform: parsed?.platform || 'other',
        watchUrl: allowedUrl,
        directVideoUrl: null,
        streamProxyUrl: null,
        embedUrl: fallbackEmbed,
        posterUrl: parsed?.thumbnailUrl || null,
        title: null,
        mode: fallbackEmbed ? 'embed' : 'external',
        canPlayInline: Boolean(fallbackEmbed),
      } satisfies ResolvedSocialVideo);
    }
  });

  app.get('/api/media/stream-video', async (req, res) => {
    if (checkRateLimit && !checkRateLimit(req, res, 'media-stream', 120, 60_000)) {
      return;
    }
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const allowedCdnUrl = isAllowedVideoCdnUrl(rawUrl);
    if (!allowedCdnUrl) {
      res.status(400).send('Invalid video CDN URL');
      return;
    }

    const controller = new AbortController();
    req.on('close', () => controller.abort());

    try {
      const upstreamHeaders: Record<string, string> = {
        'User-Agent': BROWSER_UA,
        Accept: 'video/mp4,video/*;q=0.9,*/*;q=0.5',
      };
      if (typeof req.headers.range === 'string' && req.headers.range) {
        upstreamHeaders.Range = req.headers.range;
      }

      const upstreamRes = await fetch(allowedCdnUrl, {
        headers: upstreamHeaders,
        redirect: 'follow',
        signal: controller.signal,
      });

      // SSRF defense: ensure redirected URL is still an allowed video CDN host
      if (upstreamRes.url && !isAllowedVideoCdnUrl(upstreamRes.url)) {
        res.status(403).send('Redirect blocked');
        return;
      }

      if (!upstreamRes.ok || !upstreamRes.body) {
        res.status(502).send('Upstream video unavailable');
        return;
      }

      const rawCt = (upstreamRes.headers.get('content-type') || '').toLowerCase();
      if (!rawCt.startsWith('video/') && !rawCt.startsWith('application/octet-stream')) {
        res.status(502).send('Upstream response is not a video stream');
        return;
      }

      res.status(upstreamRes.status);
      res.setHeader('Content-Type', rawCt.startsWith('video/') ? rawCt : 'video/mp4');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=1800');
      const contentRange = upstreamRes.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      const contentLength = upstreamRes.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);

      const nodeStream = Readable.fromWeb(
        upstreamRes.body as unknown as import('node:stream/web').ReadableStream<Uint8Array>
      );
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(502).send('Video stream error');
      } else {
        res.end();
      }
    }
  });
}
