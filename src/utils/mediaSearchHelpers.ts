export type SocialVideoPlatform =
  | 'youtube'
  | 'tiktok'
  | 'instagram'
  | 'facebook'
  | 'x'
  | 'snapchat'
  | 'vimeo'
  | 'dailymotion'
  | 'telegram'
  | 'pinterest'
  | 'linkedin'
  | 'threads'
  | 'kwai'
  | 'reddit'
  | 'direct'
  | 'other';

export type VideoSearchPlatformFilter =
  | 'all'
  | 'youtube'
  | 'tiktok'
  | 'instagram'
  | 'facebook'
  | 'x'
  | 'snapchat'
  | 'vimeo'
  | 'dailymotion'
  | 'pinterest'
  | 'linkedin'
  | 'threads'
  | 'telegram'
  | 'kwai';

export interface SocialVideoPlatformMeta {
  id: Exclude<SocialVideoPlatform, 'direct' | 'other' | 'reddit'> | 'reddit';
  label: string;
  shortLabel: string;
  badgeClass: string;
  chipActiveClass: string;
  surfaceClass: string;
  siteDomain: string;
  supportsServerSearch: boolean;
  aspectHint: 'landscape' | 'portrait';
}

export const SOCIAL_VIDEO_PLATFORMS: SocialVideoPlatformMeta[] = [
  {
    id: 'youtube',
    label: 'YouTube',
    shortLabel: 'يوتيوب',
    badgeClass: 'bg-[#DC2626] text-white',
    chipActiveClass: 'bg-[#DC2626] text-white border-[#DC2626]',
    surfaceClass: 'from-red-950 via-red-900 to-neutral-950',
    siteDomain: 'youtube.com',
    supportsServerSearch: true,
    aspectHint: 'landscape',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    shortLabel: 'تيك توك',
    badgeClass: 'bg-[#111827] text-white',
    chipActiveClass: 'bg-[#111827] text-white border-[#111827] dark:bg-white dark:text-[#111827] dark:border-white',
    surfaceClass: 'from-slate-950 via-zinc-900 to-teal-950',
    siteDomain: 'tiktok.com',
    supportsServerSearch: true,
    aspectHint: 'portrait',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    shortLabel: 'إنستقرام',
    badgeClass: 'bg-gradient-to-l from-[#D62976] via-[#C13584] to-[#F56040] text-white',
    chipActiveClass: 'bg-[#C13584] text-white border-[#C13584]',
    surfaceClass: 'from-fuchsia-950 via-rose-900 to-amber-950',
    siteDomain: 'instagram.com',
    supportsServerSearch: true,
    aspectHint: 'portrait',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    shortLabel: 'فيسبوك',
    badgeClass: 'bg-[#1877F2] text-white',
    chipActiveClass: 'bg-[#1877F2] text-white border-[#1877F2]',
    surfaceClass: 'from-blue-950 via-blue-900 to-slate-950',
    siteDomain: 'facebook.com',
    supportsServerSearch: true,
    aspectHint: 'landscape',
  },
  {
    id: 'x',
    label: 'X / Twitter',
    shortLabel: 'إكس (تويتر)',
    badgeClass: 'bg-[#0F172A] text-white',
    chipActiveClass: 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-slate-100 dark:text-slate-950 dark:border-slate-100',
    surfaceClass: 'from-slate-950 via-neutral-900 to-slate-900',
    siteDomain: 'x.com',
    supportsServerSearch: true,
    aspectHint: 'landscape',
  },
  {
    id: 'snapchat',
    label: 'Snapchat',
    shortLabel: 'سناب شات',
    badgeClass: 'bg-[#FACC15] text-[#111827]',
    chipActiveClass: 'bg-[#EAB308] text-[#111827] border-[#CA8A04]',
    surfaceClass: 'from-yellow-900 via-amber-800 to-neutral-950',
    siteDomain: 'snapchat.com',
    supportsServerSearch: true,
    aspectHint: 'portrait',
  },
  {
    id: 'vimeo',
    label: 'Vimeo',
    shortLabel: 'فيميو',
    badgeClass: 'bg-[#1AB7EA] text-white',
    chipActiveClass: 'bg-[#0284C7] text-white border-[#0284C7]',
    surfaceClass: 'from-sky-950 via-cyan-900 to-slate-950',
    siteDomain: 'vimeo.com',
    supportsServerSearch: true,
    aspectHint: 'landscape',
  },
  {
    id: 'dailymotion',
    label: 'Dailymotion',
    shortLabel: 'ديلي موشن',
    badgeClass: 'bg-[#0066DC] text-white',
    chipActiveClass: 'bg-[#0066DC] text-white border-[#0066DC]',
    surfaceClass: 'from-blue-950 via-indigo-900 to-slate-950',
    siteDomain: 'dailymotion.com',
    supportsServerSearch: true,
    aspectHint: 'landscape',
  },
  {
    id: 'telegram',
    label: 'Telegram',
    shortLabel: 'تيليجرام',
    badgeClass: 'bg-[#229ED9] text-white',
    chipActiveClass: 'bg-[#229ED9] text-white border-[#229ED9]',
    surfaceClass: 'from-sky-950 via-blue-900 to-slate-950',
    siteDomain: 't.me',
    supportsServerSearch: true,
    aspectHint: 'landscape',
  },
  {
    id: 'pinterest',
    label: 'Pinterest',
    shortLabel: 'بنترست',
    badgeClass: 'bg-[#E60023] text-white',
    chipActiveClass: 'bg-[#E60023] text-white border-[#E60023]',
    surfaceClass: 'from-rose-950 via-red-900 to-neutral-950',
    siteDomain: 'pinterest.com',
    supportsServerSearch: true,
    aspectHint: 'portrait',
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    shortLabel: 'لينكدإن',
    badgeClass: 'bg-[#0A66C2] text-white',
    chipActiveClass: 'bg-[#0A66C2] text-white border-[#0A66C2]',
    surfaceClass: 'from-blue-950 via-sky-900 to-slate-950',
    siteDomain: 'linkedin.com',
    supportsServerSearch: true,
    aspectHint: 'landscape',
  },
  {
    id: 'threads',
    label: 'Threads',
    shortLabel: 'ثريدز',
    badgeClass: 'bg-[#18181B] text-white',
    chipActiveClass: 'bg-[#18181B] text-white border-[#18181B]',
    surfaceClass: 'from-zinc-950 via-neutral-900 to-slate-950',
    siteDomain: 'threads.net',
    supportsServerSearch: true,
    aspectHint: 'portrait',
  },
  {
    id: 'kwai',
    label: 'Kwai',
    shortLabel: 'كواي',
    badgeClass: 'bg-[#FF6600] text-white',
    chipActiveClass: 'bg-[#EA580C] text-white border-[#EA580C]',
    surfaceClass: 'from-orange-950 via-orange-900 to-neutral-950',
    siteDomain: 'kwai.com',
    supportsServerSearch: true,
    aspectHint: 'portrait',
  },
  {
    id: 'reddit',
    label: 'Reddit',
    shortLabel: 'ريديت',
    badgeClass: 'bg-[#FF4500] text-white',
    chipActiveClass: 'bg-[#FF4500] text-white border-[#FF4500]',
    surfaceClass: 'from-orange-950 via-red-950 to-neutral-950',
    siteDomain: 'reddit.com',
    supportsServerSearch: false,
    aspectHint: 'landscape',
  },
];

const PLATFORM_META_BY_ID: Record<string, SocialVideoPlatformMeta> = Object.fromEntries(
  SOCIAL_VIDEO_PLATFORMS.map((p) => [p.id, p])
);

export function getSocialPlatformMeta(platform: SocialVideoPlatform): {
  label: string;
  shortLabel: string;
  badgeClass: string;
  surfaceClass: string;
  aspectHint: 'landscape' | 'portrait';
} {
  const meta = PLATFORM_META_BY_ID[platform];
  if (meta) return meta;
  if (platform === 'direct') {
    return {
      label: 'فيديو مباشر',
      shortLabel: 'ملف فيديو',
      badgeClass: 'bg-[#0E7C5B] text-white',
      surfaceClass: 'from-emerald-950 via-slate-900 to-neutral-950',
      aspectHint: 'landscape',
    };
  }
  return {
    label: 'رابط فيديو',
    shortLabel: 'فيديو خارجي',
    badgeClass: 'bg-[#475569] text-white',
    surfaceClass: 'from-slate-900 via-slate-800 to-neutral-950',
    aspectHint: 'landscape',
  };
}

export interface ParsedSocialVideo {
  platform: SocialVideoPlatform;
  label: string;
  shortLabel: string;
  videoId?: string;
  watchUrl: string;
  embedUrl: string | null;
  thumbnailUrl?: string;
  domain: string;
  isDirectVideo: boolean;
  canEmbed: boolean;
  aspectHint: 'landscape' | 'portrait';
}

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
  embedUrl?: string;
  thumbnailUrl: string;
  channel?: string;
  duration?: string;
  domain: string;
  platform?: SocialVideoPlatform;
  platformLabel?: string;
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
  platform?: VideoSearchPlatformFilter;
  images: MediaSearchImageResult[];
  videos: MediaSearchVideoResult[];
  sources: MediaSearchSourceLink[];
  provider?:
    | 'gemini_search'
    | 'openverse'
    | 'youtube_web'
    | 'social_web'
    | 'duckduckgo'
    | 'bing_web'
    | 'hybrid';
  googleImagesSearchUrl: string;
  youtubeSearchUrl: string;
  socialSearchUrls?: Record<string, string>;
}

const PRIVATE_HOST_REGEX =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?|\[?fe80:.*\]?)$/i;

const DIRECT_IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|avif|gif)(\?|#|$)/i;
const DIRECT_VIDEO_EXT_REGEX = /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i;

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
const NUMERIC_ID_REGEX = /^\d{4,25}$/;
const TIKTOK_ID_REGEX = /^\d{8,25}$/;
const IG_SHORTCODE_REGEX = /^[A-Za-z0-9_-]{5,40}$/;
const DM_ID_REGEX = /^[A-Za-z0-9]{4,20}$/;
const SNAP_ID_REGEX = /^[A-Za-z0-9_-]{6,80}$/;
const TG_CHANNEL_REGEX = /^[A-Za-z0-9_]{3,64}$/;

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

function hostMatches(host: string, base: string): boolean {
  return host === base || host.endsWith(`.${base}`);
}

/**
 * Safely parses any product/service video URL across direct files and all major social media platforms.
 * Only allows HTTPS external URLs (or local `/api/...`, `/src/...`, `data:video/...` direct media).
 */
export function parseSocialVideoUrl(
  raw: unknown,
  options: { allowHttpUpgrade?: boolean } = {}
): ParsedSocialVideo | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Direct uploaded/local video payloads
  if (
    trimmed.startsWith('data:video/') ||
    (trimmed.startsWith('/') && !trimmed.startsWith('//'))
  ) {
    if (trimmed.startsWith('data:video/')) {
      if (!/^data:video\/(mp4|webm|ogg|quicktime|x-m4v);base64,/i.test(trimmed)) return null;
    }
    const meta = getSocialPlatformMeta('direct');
    return {
      platform: 'direct',
      label: meta.label,
      shortLabel: meta.shortLabel,
      watchUrl: trimmed,
      embedUrl: null,
      domain: 'local',
      isDirectVideo: true,
      canEmbed: false,
      aspectHint: meta.aspectHint,
    };
  }

  // Require HTTPS by default; optionally upgrade http:// only when normalizing search results
  const safeUrl = options.allowHttpUpgrade
    ? isSafeExternalHttpsUrl(trimmed)
    : (() => {
        try {
          const parsed = new URL(trimmed);
          if (parsed.protocol !== 'https:') return null;
          return isSafeExternalHttpsUrl(trimmed);
        } catch {
          return null;
        }
      })();
  if (!safeUrl) return null;

  let parsed: URL;
  try {
    parsed = new URL(safeUrl);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^(www|m|mobile|web)\./i, '').toLowerCase();
  const pathParts = parsed.pathname.split('/').filter(Boolean);

  const makeEntry = (
    platform: SocialVideoPlatform,
    overrides: Partial<ParsedSocialVideo>
  ): ParsedSocialVideo => {
    const meta = getSocialPlatformMeta(platform);
    return {
      platform,
      label: meta.label,
      shortLabel: meta.shortLabel,
      watchUrl: safeUrl,
      embedUrl: null,
      domain: host,
      isDirectVideo: false,
      canEmbed: false,
      aspectHint: meta.aspectHint,
      ...overrides,
    };
  };

  // 1. YouTube
  const ytId = extractYouTubeVideoId(safeUrl);
  if (ytId) {
    return makeEntry('youtube', {
      videoId: ytId,
      watchUrl: buildYouTubeWatchUrl(ytId),
      embedUrl: buildYouTubeEmbedUrl(ytId),
      thumbnailUrl: buildYouTubeThumbnailUrl(ytId),
      domain: 'youtube.com',
      canEmbed: true,
    });
  }

  // 2. TikTok
  if (hostMatches(host, 'tiktok.com') || host === 'vm.tiktok.com' || host === 'vt.tiktok.com') {
    const videoIdx = pathParts.indexOf('video');
    const candidateId =
      videoIdx >= 0 && pathParts[videoIdx + 1] ? pathParts[videoIdx + 1] : '';
    if (TIKTOK_ID_REGEX.test(candidateId)) {
      return makeEntry('tiktok', {
        videoId: candidateId,
        embedUrl: `https://www.tiktok.com/embed/v2/${encodeURIComponent(candidateId)}`,
        domain: 'tiktok.com',
        canEmbed: true,
      });
    }
    if (host === 'vm.tiktok.com' || host === 'vt.tiktok.com' || pathParts[0] === 't' || pathParts[0] === '@') {
      return makeEntry('tiktok', {
        videoId: pathParts.join('/') || safeUrl,
        domain: host,
        canEmbed: false,
      });
    }
    if (pathParts.length > 0 && pathParts[0].startsWith('@') && pathParts.length >= 2) {
      return makeEntry('tiktok', {
        videoId: pathParts.join('/'),
        domain: 'tiktok.com',
        canEmbed: false,
      });
    }
    if (host === 'tiktok.com' && pathParts.length > 0 && !['explore', 'tag', 'music', 'search', 'discover'].includes(pathParts[0])) {
      return makeEntry('tiktok', {
        videoId: pathParts.join('/'),
        domain: 'tiktok.com',
        canEmbed: false,
      });
    }
  }

  // 3. Instagram (Reels, Posts, TV, Stories)
  if (hostMatches(host, 'instagram.com') || host === 'instagr.am') {
    const kind = pathParts[0]?.toLowerCase();
    const code = pathParts[1] || '';
    if ((kind === 'reel' || kind === 'reels' || kind === 'p' || kind === 'tv') && IG_SHORTCODE_REGEX.test(code)) {
      const normalizedKind = kind === 'reels' ? 'reel' : kind;
      return makeEntry('instagram', {
        videoId: code,
        watchUrl: `https://www.instagram.com/${normalizedKind}/${encodeURIComponent(code)}/`,
        embedUrl: `https://www.instagram.com/${normalizedKind}/${encodeURIComponent(code)}/embed`,
        domain: 'instagram.com',
        canEmbed: true,
      });
    }
    if (kind === 'stories' && pathParts.length >= 2) {
      return makeEntry('instagram', {
        videoId: pathParts.slice(1).join('/'),
        domain: 'instagram.com',
        canEmbed: false,
      });
    }
    // Handle /:username/reel/:code
    if (pathParts.length >= 3 && (pathParts[1] === 'reel' || pathParts[1] === 'p') && IG_SHORTCODE_REGEX.test(pathParts[2])) {
      return makeEntry('instagram', {
        videoId: pathParts[2],
        watchUrl: `https://www.instagram.com/${pathParts[1]}/${encodeURIComponent(pathParts[2])}/`,
        embedUrl: `https://www.instagram.com/${pathParts[1]}/${encodeURIComponent(pathParts[2])}/embed`,
        domain: 'instagram.com',
        canEmbed: true,
      });
    }
  }

  // 4. Facebook (Watch, Reels, Videos, fb.watch)
  if (hostMatches(host, 'facebook.com') || host === 'fb.watch' || host === 'fb.com') {
    const isFbWatchShort = host === 'fb.watch' && pathParts.length > 0;
    const isWatch = parsed.pathname.startsWith('/watch') && Boolean(parsed.searchParams.get('v'));
    const isReel = pathParts[0] === 'reel' && Boolean(pathParts[1]);
    const isVideos = pathParts.includes('videos') && pathParts.length >= 2;
    const isShareVideo = pathParts[0] === 'share' && (pathParts[1] === 'v' || pathParts[1] === 'r') && Boolean(pathParts[2]);
    if (isWatch || isReel || isVideos || isShareVideo || isFbWatchShort) {
      const id =
        parsed.searchParams.get('v') ||
        (isReel ? pathParts[1] : '') ||
        (isVideos ? pathParts[pathParts.indexOf('videos') + 1] : '') ||
        pathParts.join('/');
      const canonicalWatch = isFbWatchShort ? safeUrl : safeUrl;
      return makeEntry('facebook', {
        videoId: id || safeUrl,
        watchUrl: canonicalWatch,
        embedUrl: isFbWatchShort || isShareVideo
          ? null
          : `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(canonicalWatch)}&show_text=false`,
        domain: isFbWatchShort ? 'fb.watch' : 'facebook.com',
        canEmbed: !(isFbWatchShort || isShareVideo),
      });
    }
  }

  // 5. X / Twitter
  if (hostMatches(host, 'x.com') || hostMatches(host, 'twitter.com')) {
    const statusIdx = pathParts.indexOf('status');
    if (statusIdx >= 0 && NUMERIC_ID_REGEX.test(pathParts[statusIdx + 1] || '')) {
      return makeEntry('x', {
        videoId: pathParts[statusIdx + 1],
        domain: hostMatches(host, 'x.com') ? 'x.com' : 'twitter.com',
        canEmbed: false,
      });
    }
    if (pathParts[0] === 'i' && pathParts[1] === 'status' && NUMERIC_ID_REGEX.test(pathParts[2] || '')) {
      return makeEntry('x', {
        videoId: pathParts[2],
        domain: hostMatches(host, 'x.com') ? 'x.com' : 'twitter.com',
        canEmbed: false,
      });
    }
  }

  // 6. Snapchat (Spotlight, Stories, share links)
  if (hostMatches(host, 'snapchat.com') || host === 't.snapchat.com') {
    if (pathParts[0] === 'spotlight' && SNAP_ID_REGEX.test(pathParts[1] || '')) {
      return makeEntry('snapchat', {
        videoId: pathParts[1],
        watchUrl: `https://www.snapchat.com/spotlight/${encodeURIComponent(pathParts[1])}`,
        embedUrl: `https://www.snapchat.com/spotlight/${encodeURIComponent(pathParts[1])}/embed`,
        domain: 'snapchat.com',
        canEmbed: true,
      });
    }
    if (pathParts[0] === 't' || host === 't.snapchat.com' || host === 'story.snapchat.com' || pathParts[0] === 'add') {
      if (pathParts.length > 0) {
        return makeEntry('snapchat', {
          videoId: pathParts.join('/'),
          domain: host,
          canEmbed: false,
        });
      }
    }
  }

  // 7. Vimeo
  if (hostMatches(host, 'vimeo.com')) {
    const lastNumeric = [...pathParts].reverse().find((seg) => NUMERIC_ID_REGEX.test(seg));
    if (lastNumeric) {
      return makeEntry('vimeo', {
        videoId: lastNumeric,
        watchUrl: `https://vimeo.com/${encodeURIComponent(lastNumeric)}`,
        embedUrl: `https://player.vimeo.com/video/${encodeURIComponent(lastNumeric)}`,
        domain: 'vimeo.com',
        canEmbed: true,
      });
    }
  }

  // 8. Dailymotion
  if (hostMatches(host, 'dailymotion.com') || host === 'dai.ly') {
    const rawId =
      host === 'dai.ly'
        ? pathParts[0] || ''
        : pathParts[0] === 'video'
          ? (pathParts[1] || '').split('_')[0]
          : pathParts[0] === 'embed' && pathParts[1] === 'video'
            ? (pathParts[2] || '').split('_')[0]
            : '';
    if (DM_ID_REGEX.test(rawId)) {
      return makeEntry('dailymotion', {
        videoId: rawId,
        watchUrl: `https://www.dailymotion.com/video/${encodeURIComponent(rawId)}`,
        embedUrl: `https://www.dailymotion.com/embed/video/${encodeURIComponent(rawId)}`,
        thumbnailUrl: `https://www.dailymotion.com/thumbnail/video/${encodeURIComponent(rawId)}`,
        domain: 'dailymotion.com',
        canEmbed: true,
      });
    }
  }

  // 9. Telegram public channel post
  if (host === 't.me' || host === 'telegram.me') {
    const offset = pathParts[0] === 's' ? 1 : 0;
    const channel = pathParts[offset] || '';
    const postId = pathParts[offset + 1] || '';
    if (TG_CHANNEL_REGEX.test(channel) && /^\d{1,12}$/.test(postId)) {
      return makeEntry('telegram', {
        videoId: `${channel}/${postId}`,
        watchUrl: `https://t.me/${encodeURIComponent(channel)}/${encodeURIComponent(postId)}`,
        embedUrl: `https://t.me/${encodeURIComponent(channel)}/${encodeURIComponent(postId)}?embed=1`,
        domain: 't.me',
        canEmbed: true,
      });
    }
  }

  // 10. Pinterest
  if (hostMatches(host, 'pinterest.com') || host === 'pin.it') {
    if ((pathParts[0] === 'pin' && Boolean(pathParts[1])) || (host === 'pin.it' && Boolean(pathParts[0]))) {
      return makeEntry('pinterest', {
        videoId: pathParts.join('/'),
        domain: host === 'pin.it' ? 'pin.it' : 'pinterest.com',
        canEmbed: false,
      });
    }
  }

  // 11. LinkedIn
  if (hostMatches(host, 'linkedin.com')) {
    if (pathParts[0] === 'posts' || (pathParts[0] === 'feed' && pathParts[1] === 'update') || pathParts[0] === 'video') {
      return makeEntry('linkedin', {
        videoId: pathParts.join('/'),
        domain: 'linkedin.com',
        canEmbed: false,
      });
    }
  }

  // 12. Threads
  if (hostMatches(host, 'threads.net') || hostMatches(host, 'threads.com')) {
    if (pathParts.includes('post') && pathParts.length >= 2) {
      return makeEntry('threads', {
        videoId: pathParts.join('/'),
        domain: hostMatches(host, 'threads.com') ? 'threads.com' : 'threads.net',
        canEmbed: false,
      });
    }
  }

  // 13. Kwai
  if (hostMatches(host, 'kwai.com') || host === 'k.kwai.com' || host === 's.kw.ai') {
    if (pathParts.length > 0) {
      return makeEntry('kwai', {
        videoId: pathParts.join('/'),
        domain: host,
        canEmbed: false,
      });
    }
  }

  // 14. Reddit
  if (hostMatches(host, 'reddit.com') || host === 'v.redd.it' || host === 'redd.it') {
    if (pathParts.length > 0) {
      return makeEntry('reddit', {
        videoId: pathParts.join('/'),
        domain: host,
        canEmbed: false,
      });
    }
  }

  // 15. Direct video file URL (.mp4, .webm, .ogg, .mov, .m4v)
  if (DIRECT_VIDEO_EXT_REGEX.test(parsed.pathname) || DIRECT_VIDEO_EXT_REGEX.test(safeUrl)) {
    return makeEntry('direct', {
      videoId: safeUrl,
      isDirectVideo: true,
      canEmbed: false,
    });
  }

  return null;
}

export function isSupportedSocialVideoUrl(raw: unknown): boolean {
  return parseSocialVideoUrl(raw) !== null;
}

export function extractSocialVideoEmbedUrl(raw: unknown): string | null {
  const parsed = parseSocialVideoUrl(raw);
  return parsed?.embedUrl || null;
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

export function buildSocialVideoSearchUrl(
  platform: VideoSearchPlatformFilter | 'google_videos' | 'reddit',
  query: string
): string {
  const q = encodeURIComponent(query.trim());
  switch (platform) {
    case 'youtube':
      return `https://www.youtube.com/results?search_query=${q}`;
    case 'tiktok':
      return `https://www.tiktok.com/search/video?q=${q}`;
    case 'instagram':
      return `https://www.google.com/search?q=${encodeURIComponent(`site:instagram.com/reel OR site:instagram.com/p ${query.trim()}`)}`;
    case 'facebook':
      return `https://www.facebook.com/watch/search/?q=${q}`;
    case 'x':
      return `https://x.com/search?q=${q}&f=video`;
    case 'snapchat':
      return `https://www.google.com/search?q=${encodeURIComponent(`site:snapchat.com/spotlight ${query.trim()}`)}`;
    case 'vimeo':
      return `https://vimeo.com/search?q=${q}`;
    case 'dailymotion':
      return `https://www.dailymotion.com/search/${q}/videos`;
    case 'pinterest':
      return `https://www.pinterest.com/search/videos/?q=${q}`;
    case 'linkedin':
      return `https://www.linkedin.com/search/results/content/?keywords=${q}`;
    case 'threads':
      return `https://www.threads.net/search?q=${q}&serp_type=default`;
    case 'telegram':
      return `https://www.google.com/search?q=${encodeURIComponent(`site:t.me ${query.trim()}`)}`;
    case 'kwai':
      return `https://www.google.com/search?q=${encodeURIComponent(`site:kwai.com ${query.trim()}`)}`;
    case 'reddit':
      return `https://www.reddit.com/search/?q=${q}&type=media`;
    case 'google_videos':
    case 'all':
    default:
      return `https://www.google.com/search?tbm=vid&q=${q}`;
  }
}

export function buildAllSocialVideoSearchUrls(query: string): Record<string, string> {
  return {
    youtube: buildSocialVideoSearchUrl('youtube', query),
    tiktok: buildSocialVideoSearchUrl('tiktok', query),
    instagram: buildSocialVideoSearchUrl('instagram', query),
    facebook: buildSocialVideoSearchUrl('facebook', query),
    x: buildSocialVideoSearchUrl('x', query),
    snapchat: buildSocialVideoSearchUrl('snapchat', query),
    vimeo: buildSocialVideoSearchUrl('vimeo', query),
    dailymotion: buildSocialVideoSearchUrl('dailymotion', query),
    pinterest: buildSocialVideoSearchUrl('pinterest', query),
    linkedin: buildSocialVideoSearchUrl('linkedin', query),
    threads: buildSocialVideoSearchUrl('threads', query),
    telegram: buildSocialVideoSearchUrl('telegram', query),
    kwai: buildSocialVideoSearchUrl('kwai', query),
    google_videos: buildSocialVideoSearchUrl('google_videos', query),
  };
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
  rawItems: Array<{
    title?: unknown;
    url?: unknown;
    channel?: unknown;
    duration?: unknown;
    thumbnailUrl?: unknown;
  }>,
  fallbackQuery: string,
  limit = 12,
  options: { platformFilter?: VideoSearchPlatformFilter } = {}
): MediaSearchVideoResult[] {
  const filter = options.platformFilter || 'all';
  const seen = new Set<string>();
  const results: MediaSearchVideoResult[] = [];

  for (const item of rawItems) {
    const rawUrl = typeof item.url === 'string' ? item.url : '';
    const parsed = parseSocialVideoUrl(rawUrl, { allowHttpUpgrade: true });
    if (!parsed || parsed.platform === 'direct' || parsed.platform === 'other') continue;
    if (filter !== 'all' && parsed.platform !== filter) continue;

    const dedupeKey = `${parsed.platform}:${parsed.videoId || parsed.watchUrl}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const safeThumb = isSafeExternalHttpsUrl(item.thumbnailUrl) || parsed.thumbnailUrl || '';

    results.push({
      title: cleanPlainText(item.title, 120) || fallbackQuery,
      videoId: parsed.videoId || parsed.watchUrl,
      watchUrl: parsed.watchUrl,
      embedUrl: parsed.embedUrl || undefined,
      thumbnailUrl: safeThumb,
      channel: cleanPlainText(item.channel, 60) || parsed.label,
      duration: cleanPlainText(item.duration, 16) || undefined,
      domain: parsed.domain,
      platform: parsed.platform,
      platformLabel: parsed.shortLabel,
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

export function parseOpenverseImageResults(
  payload: unknown,
  fallbackQuery: string,
  limit = 10
): MediaSearchImageResult[] {
  if (!payload || typeof payload !== 'object') return [];
  const rawResults = (payload as { results?: unknown }).results;
  if (!Array.isArray(rawResults)) return [];
  const candidates: Array<{
    title?: unknown;
    imageUrl?: unknown;
    sourceUrl?: unknown;
  }> = [];

  for (const entry of rawResults) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const urlStr = typeof rec.url === 'string' ? rec.url : '';
    const thumbStr = typeof rec.thumbnail === 'string' ? rec.thumbnail : '';
    if (/\.svg(\?|#|$)/i.test(urlStr)) continue;
    const chosenUrl = urlStr || thumbStr;
    if (!chosenUrl) continue;
    const rawTitle = typeof rec.title === 'string' ? rec.title.replace(/#\S+/g, '').trim() : '';
    candidates.push({
      title: rawTitle || fallbackQuery,
      imageUrl: chosenUrl,
      sourceUrl: rec.foreign_landing_url,
    });
  }

  return normalizeImageSearchResults(candidates, fallbackQuery, limit);
}

function readYouTubeTextRuns(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const rec = node as { simpleText?: unknown; runs?: Array<{ text?: unknown }> };
  if (typeof rec.simpleText === 'string') return rec.simpleText;
  if (Array.isArray(rec.runs)) {
    return rec.runs.map((r) => (typeof r?.text === 'string' ? r.text : '')).join('');
  }
  return '';
}

export function parseYouTubeSearchHtml(
  html: string,
  fallbackQuery: string,
  limit = 10
): MediaSearchVideoResult[] {
  if (!html || typeof html !== 'string') return [];
  const candidates: Array<{
    title?: unknown;
    url?: unknown;
    channel?: unknown;
    duration?: unknown;
  }> = [];

  const dataMatch = html.match(/var\s+ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
  if (dataMatch?.[1]) {
    try {
      const parsed = JSON.parse(dataMatch[1]) as {
        contents?: {
          twoColumnSearchResultsRenderer?: {
            primaryContents?: {
              sectionListRenderer?: {
                contents?: Array<{
                  itemSectionRenderer?: {
                    contents?: Array<{ videoRenderer?: Record<string, unknown> }>;
                  };
                }>;
              };
            };
          };
        };
      };
      const sections =
        parsed.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
          ?.contents || [];
      for (const section of sections) {
        const items = section.itemSectionRenderer?.contents || [];
        for (const item of items) {
          const v = item?.videoRenderer;
          if (!v || typeof v.videoId !== 'string') continue;
          const id = v.videoId.trim();
          if (!YOUTUBE_ID_REGEX.test(id)) continue;
          candidates.push({
            title: readYouTubeTextRuns(v.title) || fallbackQuery,
            url: buildYouTubeWatchUrl(id),
            channel: readYouTubeTextRuns(v.ownerText) || readYouTubeTextRuns(v.longBylineText),
            duration: readYouTubeTextRuns(v.lengthText),
          });
          if (candidates.length >= limit * 2) break;
        }
        if (candidates.length >= limit * 2) break;
      }
    } catch {
      // fall through to safe regex videoId extraction below
    }
  }

  if (candidates.length === 0) {
    const idRegex = /"videoRenderer":\{"videoId":"([A-Za-z0-9_-]{11})"/g;
    let m: RegExpExecArray | null;
    while ((m = idRegex.exec(html)) !== null && candidates.length < limit * 2) {
      candidates.push({
        title: fallbackQuery,
        url: buildYouTubeWatchUrl(m[1]),
      });
    }
  }

  return normalizeVideoSearchResults(candidates, fallbackQuery, limit);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'");
}

function unwrapDuckDuckGoRedirect(rawHref: string): string {
  const decoded = decodeHtmlEntities(rawHref).trim();
  const normalized = decoded.startsWith('//') ? `https:${decoded}` : decoded;
  try {
    const u = new URL(normalized);
    if (u.hostname.endsWith('duckduckgo.com') && u.searchParams.has('uddg')) {
      return u.searchParams.get('uddg') || normalized;
    }
    return normalized;
  } catch {
    return normalized;
  }
}

export function parseDuckDuckGoSocialVideoHtml(
  html: string,
  fallbackQuery: string,
  limit = 12,
  platformFilter: VideoSearchPlatformFilter = 'all'
): MediaSearchVideoResult[] {
  if (!html || typeof html !== 'string') return [];
  const candidates: Array<{ title?: unknown; url?: unknown }> = [];
  const anchorRegex = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorRegex.exec(html)) !== null && candidates.length < limit * 4) {
    const href = unwrapDuckDuckGoRedirect(match[1]);
    const rawTitle = decodeHtmlEntities(match[2].replace(/<[^>]*>/g, ' '));
    candidates.push({
      title: rawTitle || fallbackQuery,
      url: href,
    });
  }
  return normalizeVideoSearchResults(candidates, fallbackQuery, limit, { platformFilter });
}

export function parseBingSocialVideoHtml(
  html: string,
  fallbackQuery: string,
  limit = 12,
  platformFilter: VideoSearchPlatformFilter = 'all'
): MediaSearchVideoResult[] {
  if (!html || typeof html !== 'string') return [];
  const candidates: Array<{ title?: unknown; url?: unknown; thumbnailUrl?: unknown }> = [];

  // 1. Parse Bing video cards (vrhm JSON attribute when present on /videos/search)
  const vrhmRegex = /vrhm="(\{[^"]*\})"/gi;
  let vMatch: RegExpExecArray | null;
  while ((vMatch = vrhmRegex.exec(html)) !== null && candidates.length < limit * 4) {
    try {
      const parsed = JSON.parse(decodeHtmlEntities(vMatch[1])) as Record<string, unknown>;
      const targetUrl =
        (typeof parsed.murl === 'string' && parsed.murl) ||
        (typeof parsed.purl === 'string' && parsed.purl) ||
        '';
      if (!targetUrl) continue;
      candidates.push({
        title: typeof parsed.vt === 'string' ? parsed.vt : fallbackQuery,
        url: targetUrl,
        thumbnailUrl: typeof parsed.turl === 'string' ? parsed.turl : undefined,
      });
    } catch {
      // ignore malformed card metadata
    }
  }

  // 2. Parse organic web results (<li class="b_algo">...<h2><a href="...">...</a></h2>)
  const algoRegex = /<li[^>]*class="[^"]*\bb_algo\b[^"]*"[^>]*>[\s\S]*?<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = algoRegex.exec(html)) !== null && candidates.length < limit * 4) {
    const href = decodeHtmlEntities(match[1]);
    const rawTitle = decodeHtmlEntities(match[2].replace(/<[^>]*>/g, ' '));
    candidates.push({
      title: rawTitle || fallbackQuery,
      url: href,
    });
  }

  return normalizeVideoSearchResults(candidates, fallbackQuery, limit, { platformFilter });
}

function formatDurationSeconds(rawSeconds: unknown): string | undefined {
  const secs = Number(rawSeconds);
  if (!Number.isFinite(secs) || secs <= 0) return undefined;
  const total = Math.round(secs);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function parseYahooVideoSearchHtml(
  html: string,
  fallbackQuery: string,
  limit = 14,
  platformFilter: VideoSearchPlatformFilter = 'all'
): MediaSearchVideoResult[] {
  if (!html || typeof html !== 'string') return [];
  const candidates: Array<{
    title?: unknown;
    url?: unknown;
    thumbnailUrl?: unknown;
    duration?: unknown;
  }> = [];

  const cardRegex = /data-referenceurl="([^"]+)"([\s\S]{0,1400})/gi;
  let match: RegExpExecArray | null;
  while ((match = cardRegex.exec(html)) !== null && candidates.length < limit * 4) {
    const refUrl = decodeHtmlEntities(match[1]);
    const chunk = match[2];
    const thumbMatch = chunk.match(/<img[^>]*src="(https:\/\/[^"]+)"/i);
    const altMatch =
      chunk.match(/<img[^>]*alt="([^"]+)"/i) ||
      chunk.match(/<img[^>]*title="([^"]+)"/i);
    const rawTitle = altMatch?.[1]
      ? decodeHtmlEntities(decodeHtmlEntities(altMatch[1])).replace(/<[^>]*>/g, '')
      : fallbackQuery;
    candidates.push({
      title: rawTitle || fallbackQuery,
      url: refUrl,
      thumbnailUrl: thumbMatch?.[1] ? decodeHtmlEntities(thumbMatch[1]) : undefined,
    });
  }

  return normalizeVideoSearchResults(candidates, fallbackQuery, limit, { platformFilter });
}

export function parseDailymotionApiResults(
  payload: unknown,
  fallbackQuery: string,
  limit = 10
): MediaSearchVideoResult[] {
  if (!payload || typeof payload !== 'object') return [];
  const list = (payload as { list?: unknown }).list;
  if (!Array.isArray(list)) return [];
  const candidates: Array<{
    title?: unknown;
    url?: unknown;
    thumbnailUrl?: unknown;
    channel?: unknown;
    duration?: unknown;
  }> = [];

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const url = typeof rec.url === 'string' ? rec.url : '';
    if (!url) continue;
    candidates.push({
      title: typeof rec.title === 'string' ? rec.title : fallbackQuery,
      url,
      thumbnailUrl:
        typeof rec.thumbnail_480_url === 'string'
          ? rec.thumbnail_480_url
          : typeof rec.thumbnail_url === 'string'
            ? rec.thumbnail_url
            : undefined,
      channel: typeof rec['owner.screenname'] === 'string' ? rec['owner.screenname'] : undefined,
      duration: formatDurationSeconds(rec.duration),
    });
  }

  return normalizeVideoSearchResults(candidates, fallbackQuery, limit, {
    platformFilter: 'dailymotion',
  });
}

export function parseDuckDuckGoImageResults(
  payload: unknown,
  fallbackQuery: string,
  limit = 12
): MediaSearchImageResult[] {
  if (!payload || typeof payload !== 'object') return [];
  const rawResults = (payload as { results?: unknown }).results;
  if (!Array.isArray(rawResults)) return [];
  const candidates: Array<{
    title?: unknown;
    imageUrl?: unknown;
    sourceUrl?: unknown;
  }> = [];

  for (const entry of rawResults) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const imgUrl = typeof rec.image === 'string' ? rec.image : '';
    const thumbUrl = typeof rec.thumbnail === 'string' ? rec.thumbnail : '';
    if (/\.svg(\?|#|$)/i.test(imgUrl)) continue;
    const chosen = imgUrl || thumbUrl;
    if (!chosen) continue;
    candidates.push({
      title: typeof rec.title === 'string' ? rec.title : fallbackQuery,
      imageUrl: chosen,
      sourceUrl: rec.url,
    });
  }

  return normalizeImageSearchResults(candidates, fallbackQuery, limit);
}

export function parseBingImageAsyncHtml(
  html: string,
  fallbackQuery: string,
  limit = 12
): MediaSearchImageResult[] {
  if (!html || typeof html !== 'string') return [];
  const candidates: Array<{
    title?: unknown;
    imageUrl?: unknown;
    sourceUrl?: unknown;
  }> = [];

  const attrRegex = /m="(\{[^"]*murl[^"]*\})"/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(html)) !== null && candidates.length < limit * 2) {
    try {
      const decoded = decodeHtmlEntities(match[1]);
      const parsed = JSON.parse(decoded) as Record<string, unknown>;
      const murl = typeof parsed.murl === 'string' ? parsed.murl : '';
      if (!murl || /\.svg(\?|#|$)/i.test(murl)) continue;
      candidates.push({
        title: typeof parsed.t === 'string' ? parsed.t : fallbackQuery,
        imageUrl: murl,
        sourceUrl: parsed.purl,
      });
    } catch {
      // skip malformed card metadata
    }
  }

  return normalizeImageSearchResults(candidates, fallbackQuery, limit);
}
