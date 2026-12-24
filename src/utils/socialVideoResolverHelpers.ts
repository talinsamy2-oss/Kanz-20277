import { isSafeExternalHttpsUrl, parseSocialVideoUrl, type SocialVideoPlatform } from './mediaSearchHelpers';

export const ALLOWED_VIDEO_CDN_SUFFIXES = [
  'tiktokcdn.com',
  'tiktokcdn-us.com',
  'tiktokcdn-eu.com',
  'tiktokv.com',
  'tiktok.com',
  'tikwm.com',
  'fbcdn.net',
  'cdninstagram.com',
  'twimg.com',
  'sc-cdn.net',
  'cdn-telegram.org',
  'telesco.pe',
  'v.redd.it',
  'pinimg.com',
  'dmcdn.net',
  'licdn.com',
  'kwai.net',
  'kwimgs.com',
  'akamaized.net',
];

export const ALLOWED_RESOLVE_HOST_SUFFIXES = [
  'youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'tiktok.com',
  'vm.tiktok.com',
  'vt.tiktok.com',
  'instagram.com',
  'instagr.am',
  'facebook.com',
  'fb.watch',
  'fb.com',
  'x.com',
  'twitter.com',
  'snapchat.com',
  't.snapchat.com',
  'vimeo.com',
  'dailymotion.com',
  'dai.ly',
  't.me',
  'telegram.me',
  'pinterest.com',
  'pin.it',
  'linkedin.com',
  'threads.net',
  'threads.com',
  'kwai.com',
  's.kw.ai',
  'reddit.com',
  'v.redd.it',
  'redd.it',
];

export interface ResolvedSocialVideo {
  ok: boolean;
  platform: SocialVideoPlatform;
  watchUrl: string;
  directVideoUrl: string | null;
  streamProxyUrl: string | null;
  embedUrl: string | null;
  posterUrl: string | null;
  title: string | null;
  mode: 'direct' | 'embed' | 'external';
  canPlayInline: boolean;
}

function hostMatchesSuffix(hostname: string, suffixes: string[]): boolean {
  const clean = hostname.toLowerCase().replace(/\.$/, '');
  return suffixes.some((suffix) => clean === suffix || clean.endsWith(`.${suffix}`));
}

export function isAllowedSocialResolveUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !/^https:\/\//i.test(raw.trim())) return null;
  const safe = isSafeExternalHttpsUrl(raw);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    if (parsed.protocol !== 'https:') return null;
    if (!hostMatchesSuffix(parsed.hostname, ALLOWED_RESOLVE_HOST_SUFFIXES)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isAllowedVideoCdnUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !/^https:\/\//i.test(raw.trim())) return null;
  const safe = isSafeExternalHttpsUrl(raw);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    if (parsed.protocol !== 'https:') return null;
    if (!hostMatchesSuffix(parsed.hostname, ALLOWED_VIDEO_CDN_SUFFIXES)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function buildStreamProxyUrl(cdnVideoUrl: string): string {
  return `/api/media/stream-video?url=${encodeURIComponent(cdnVideoUrl)}`;
}

export function decodeEscapedVideoUrl(raw: string): string {
  return raw
    .replace(/\\u002F/gi, '/')
    .replace(/\\u0026/gi, '&')
    .replace(/\\u0025/gi, '%')
    .replace(/\\u003D/gi, '=')
    .replace(/\\u003F/gi, '?')
    .replace(/\\\//g, '/')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .trim();
}

export function extractFacebookDirectVideoFromHtml(html: string): {
  directVideoUrl: string | null;
  posterUrl: string | null;
} {
  if (!html || typeof html !== 'string') return { directVideoUrl: null, posterUrl: null };
  const keys = [
    'browser_native_hd_url',
    'hd_src_no_ratelimit',
    'hd_src',
    'browser_native_sd_url',
    'sd_src_no_ratelimit',
    'sd_src',
    'playable_url_quality_hd',
    'playable_url',
  ];
  let directVideoUrl: string | null = null;
  for (const key of keys) {
    const regex = new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`);
    const match = html.match(regex);
    if (match?.[1]) {
      const candidate = decodeEscapedVideoUrl(match[1]);
      const validated = isAllowedVideoCdnUrl(candidate);
      if (validated) {
        directVideoUrl = validated;
        break;
      }
    }
  }
  const posterMatch =
    html.match(/property="og:image"[^>]*content="([^"]+)"/i) ||
    html.match(/"preferred_thumbnail":\{"image":\{"uri":"([^"]+)"/);
  const posterUrl = posterMatch?.[1]
    ? isSafeExternalHttpsUrl(decodeEscapedVideoUrl(posterMatch[1]))
    : null;
  return { directVideoUrl, posterUrl };
}

export function extractTikTokDirectVideoFromHtml(html: string): {
  directVideoUrl: string | null;
  posterUrl: string | null;
} {
  if (!html || typeof html !== 'string') return { directVideoUrl: null, posterUrl: null };
  const playMatch =
    html.match(/"playAddr"\s*:\s*"([^"]+)"/) ||
    html.match(/"downloadAddr"\s*:\s*"([^"]+)"/);
  const directVideoUrl = playMatch?.[1]
    ? isAllowedVideoCdnUrl(decodeEscapedVideoUrl(playMatch[1]))
    : null;
  const coverMatch = html.match(/"cover"\s*:\s*"([^"]+)"/);
  const posterUrl = coverMatch?.[1]
    ? isSafeExternalHttpsUrl(decodeEscapedVideoUrl(coverMatch[1]))
    : null;
  return { directVideoUrl, posterUrl };
}

export function extractMetaOgVideoFromHtml(html: string): {
  directVideoUrl: string | null;
  posterUrl: string | null;
  title: string | null;
} {
  if (!html || typeof html !== 'string') {
    return { directVideoUrl: null, posterUrl: null, title: null };
  }
  const videoCandidates: string[] = [];
  const patterns = [
    /property="og:video:secure_url"[^>]*content="([^"]+)"/i,
    /content="([^"]+)"[^>]*property="og:video:secure_url"/i,
    /property="og:video:url"[^>]*content="([^"]+)"/i,
    /property="og:video"[^>]*content="([^"]+)"/i,
    /content="([^"]+)"[^>]*property="og:video"/i,
    /<video[^>]+src="(https:\/\/[^"]+)"/i,
    /"contentUrl"\s*:\s*"(https:[^"]+\.mp4[^"]*)"/i,
    /"video_url"\s*:\s*"(https:[^"]+)"/i,
    /"playable_url_quality_hd"\s*:\s*"(https:[^"]+)"/i,
    /"playable_url"\s*:\s*"(https:[^"]+)"/i,
  ];
  for (const p of patterns) {
    const m = html.match(p);
    if (m?.[1]) videoCandidates.push(decodeEscapedVideoUrl(m[1]));
  }
  let directVideoUrl: string | null = null;
  for (const candidate of videoCandidates) {
    const validated = isAllowedVideoCdnUrl(candidate);
    if (validated && !/\.m3u8(\?|#|$)/i.test(validated)) {
      directVideoUrl = validated;
      break;
    }
  }
  const posterMatch =
    html.match(/property="og:image"[^>]*content="([^"]+)"/i) ||
    html.match(/content="([^"]+)"[^>]*property="og:image"/i) ||
    html.match(/class="EmbeddedMediaImage"[^>]*src="([^"]+)"/i);
  const posterUrl = posterMatch?.[1]
    ? isSafeExternalHttpsUrl(decodeEscapedVideoUrl(posterMatch[1]))
    : null;
  const titleMatch =
    html.match(/property="og:title"[^>]*content="([^"]+)"/i) ||
    html.match(/<title>([^<]+)<\/title>/i);
  const title = titleMatch?.[1] ? decodeEscapedVideoUrl(titleMatch[1]).slice(0, 140) : null;
  return { directVideoUrl, posterUrl, title };
}

export function extractFxTwitterDirectVideo(payload: unknown): {
  directVideoUrl: string | null;
  posterUrl: string | null;
  title: string | null;
} {
  if (!payload || typeof payload !== 'object') {
    return { directVideoUrl: null, posterUrl: null, title: null };
  }
  const tweet = (payload as { tweet?: Record<string, unknown> }).tweet;
  if (!tweet || typeof tweet !== 'object') {
    return { directVideoUrl: null, posterUrl: null, title: null };
  }
  const media = tweet.media as { videos?: Array<Record<string, unknown>> } | undefined;
  const firstVideo = Array.isArray(media?.videos) ? media?.videos[0] : undefined;
  const rawUrl = typeof firstVideo?.url === 'string' ? firstVideo.url : '';
  const directVideoUrl = isAllowedVideoCdnUrl(rawUrl);
  const posterUrl =
    typeof firstVideo?.thumbnail_url === 'string'
      ? isSafeExternalHttpsUrl(firstVideo.thumbnail_url)
      : null;
  const title = typeof tweet.text === 'string' ? tweet.text.slice(0, 140) : null;
  return { directVideoUrl, posterUrl, title };
}

export function extractRedditDirectVideo(payload: unknown): {
  directVideoUrl: string | null;
  posterUrl: string | null;
  title: string | null;
} {
  if (!Array.isArray(payload) || !payload[0]) {
    return { directVideoUrl: null, posterUrl: null, title: null };
  }
  const first = payload[0] as {
    data?: { children?: Array<{ data?: Record<string, unknown> }> };
  };
  const post = first.data?.children?.[0]?.data;
  if (!post) return { directVideoUrl: null, posterUrl: null, title: null };
  const secureMedia = post.secure_media as
    | { reddit_video?: { fallback_url?: string } }
    | undefined;
  const media = post.media as { reddit_video?: { fallback_url?: string } } | undefined;
  const rawUrl = secureMedia?.reddit_video?.fallback_url || media?.reddit_video?.fallback_url || '';
  const directVideoUrl = isAllowedVideoCdnUrl(decodeEscapedVideoUrl(rawUrl));
  const posterUrl =
    typeof post.thumbnail === 'string' && post.thumbnail.startsWith('https://')
      ? isSafeExternalHttpsUrl(post.thumbnail)
      : null;
  const title = typeof post.title === 'string' ? post.title.slice(0, 140) : null;
  return { directVideoUrl, posterUrl, title };
}

export function buildExtraPlatformEmbedUrl(url: string): string | null {
  const parsed = parseSocialVideoUrl(url);
  if (!parsed) return null;
  if (parsed.embedUrl) return parsed.embedUrl;

  try {
    const u = new URL(parsed.watchUrl);
    if (parsed.platform === 'pinterest') {
      const m = u.pathname.match(/\/pin\/(\d{6,25})/);
      if (m?.[1]) {
        return `https://assets.pinterest.com/ext/embed.html?id=${encodeURIComponent(m[1])}`;
      }
    }
    if (parsed.platform === 'linkedin') {
      const urnMatch = decodeURIComponent(u.pathname + u.search).match(
        /urn:li:(?:activity|ugcPost|share):\d+/i
      );
      if (urnMatch?.[0]) {
        return `https://www.linkedin.com/embed/feed/update/${encodeURIComponent(urnMatch[0])}`;
      }
      const activityIdMatch = u.pathname.match(/-activity-(\d{10,25})-/);
      if (activityIdMatch?.[1]) {
        return `https://www.linkedin.com/embed/feed/update/urn:li:activity:${encodeURIComponent(activityIdMatch[1])}`;
      }
    }
  } catch {
    return null;
  }

  return null;
}
