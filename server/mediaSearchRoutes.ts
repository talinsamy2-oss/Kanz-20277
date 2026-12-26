import { GoogleGenAI } from '@google/genai';
import type express from 'express';
import type { PlatformUser } from '../src/types/platform';
import { registerSocialVideoResolverRoutes } from './socialVideoResolverRoutes';
import {
  SOCIAL_VIDEO_PLATFORMS,
  buildAllSocialVideoSearchUrls,
  buildGoogleImagesSearchUrl,
  buildSocialVideoSearchUrl,
  buildYouTubeSearchUrl,
  cleanPlainText,
  extractJsonObjectFromText,
  extractUrlsFromText,
  normalizeImageSearchResults,
  normalizeSourceLinks,
  normalizeVideoSearchResults,
  parseBingImageAsyncHtml,
  parseBingSocialVideoHtml,
  parseDailymotionApiResults,
  parseDuckDuckGoImageResults,
  parseDuckDuckGoSocialVideoHtml,
  parseOpenverseImageResults,
  parseYahooVideoSearchHtml,
  parseYouTubeSearchHtml,
  type MediaSearchImageResult,
  type MediaSearchResponse,
  type MediaSearchSourceLink,
  type MediaSearchVideoResult,
  type VideoSearchPlatformFilter,
} from '../src/utils/mediaSearchHelpers';

export interface MediaSearchRouteDeps {
  app: express.Express;
  requireActiveActor: (req: express.Request, res: express.Response) => PlatformUser | null;
  checkRateLimit?: (
    req: express.Request,
    res: express.Response,
    bucket: string,
    maxRequests: number,
    windowMs: number,
    suffix?: string
  ) => boolean;
}

const ALLOWED_ROLES = new Set([
  'admin',
  'staff',
  'merchant',
  'craftsman',
  'pharmacy',
  'medical_wholesaler',
  'clinic',
  'hospital',
  'doctor',
]);

const VALID_VIDEO_PLATFORMS = new Set<VideoSearchPlatformFilter>([
  'all',
  'youtube',
  'tiktok',
  'instagram',
  'facebook',
  'x',
  'snapchat',
  'vimeo',
  'dailymotion',
  'pinterest',
  'linkedin',
  'threads',
  'telegram',
  'kwai',
]);

const PLATFORM_SITE_QUERY: Record<Exclude<VideoSearchPlatformFilter, 'all' | 'youtube'>, string> = {
  tiktok: 'site:tiktok.com/video OR site:tiktok.com "@"',
  instagram: 'site:instagram.com/reel OR site:instagram.com/p',
  facebook: 'site:facebook.com/watch OR site:facebook.com/reel OR site:facebook.com/*/videos',
  x: 'site:x.com/*/status OR site:twitter.com/*/status',
  snapchat: 'site:snapchat.com/spotlight',
  vimeo: 'site:vimeo.com',
  dailymotion: 'site:dailymotion.com/video',
  pinterest: 'site:pinterest.com/pin',
  linkedin: 'site:linkedin.com/posts OR site:linkedin.com/video',
  threads: 'site:threads.net/*/post',
  telegram: 'site:t.me',
  kwai: 'site:kwai.com',
};

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const INITIAL_API_KEY = process.env.GEMINI_API_KEY?.trim() || '';
const defaultSearchAi = new GoogleGenAI({
  apiKey: INITIAL_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

let cachedOverrideClient: { key: string; client: GoogleGenAI } | null = null;
function getSearchAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) return null;
  if (apiKey === INITIAL_API_KEY) return defaultSearchAi;
  if (!cachedOverrideClient || cachedOverrideClient.key !== apiKey) {
    cachedOverrideClient = {
      key: apiKey,
      client: new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    };
  }
  return cachedOverrideClient.client;
}

function collectCitations(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }>;
}): Array<{ url: string; title?: string }> {
  const sources: Array<{ url: string; title?: string }> = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url) {
              sources.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
  return sources;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (val) => {
        if (timer) clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        if (timer) clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function buildTargetedSiteExpression(platform: VideoSearchPlatformFilter, query: string): string {
  if (platform === 'all') {
    return `(site:tiktok.com OR site:instagram.com/reel OR site:facebook.com/watch OR site:facebook.com/reel OR site:x.com OR site:snapchat.com/spotlight OR site:vimeo.com OR site:dailymotion.com/video) ${query}`;
  }
  if (platform === 'youtube') {
    return `site:youtube.com/watch ${query}`;
  }
  if (platform === 'tiktok') {
    return `site:tiktok.com فيديو ${query}`;
  }
  return `(${PLATFORM_SITE_QUERY[platform]}) ${query}`;
}

function interleaveByPlatform(
  videos: MediaSearchVideoResult[],
  limit = 16
): MediaSearchVideoResult[] {
  const buckets = new Map<string, MediaSearchVideoResult[]>();
  for (const v of videos) {
    const key = v.platform || 'other';
    const arr = buckets.get(key) || [];
    arr.push(v);
    buckets.set(key, arr);
  }
  const orderedKeys = [...buckets.keys()];
  const result: MediaSearchVideoResult[] = [];
  const seen = new Set<string>();
  let round = 0;
  let added = true;
  while (added && result.length < limit) {
    added = false;
    for (const key of orderedKeys) {
      const bucket = buckets.get(key);
      if (bucket && round < bucket.length) {
        const item = bucket[round];
        const dedupe = `${item.platform || 'other'}:${item.videoId || item.watchUrl}`;
        if (!seen.has(dedupe)) {
          seen.add(dedupe);
          result.push(item);
          added = true;
          if (result.length >= limit) break;
        }
      }
    }
    round += 1;
  }
  return result;
}

async function searchDuckDuckGoImages(
  searchPhrase: string,
  fallbackQuery: string
): Promise<MediaSearchImageResult[]> {
  try {
    const tokenUrl = `https://duckduckgo.com/?q=${encodeURIComponent(searchPhrase)}&iax=images&ia=images`;
    const tokenRes = await fetch(tokenUrl, {
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'ar,en;q=0.8',
      },
    });
    if (!tokenRes.ok) return [];
    const html = await tokenRes.text();
    const vqd =
      html.match(/vqd=["']([^"']+)["']/)?.[1] ||
      html.match(/vqd=([0-9-]+)/)?.[1] ||
      '';
    if (!vqd) return [];

    const apiUrl = `https://duckduckgo.com/i.js?l=xa-ar&o=json&q=${encodeURIComponent(searchPhrase)}&vqd=${encodeURIComponent(vqd)}&f=,,,,,&p=1`;
    const dataRes = await fetch(apiUrl, {
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent': BROWSER_UA,
        Referer: 'https://duckduckgo.com/',
        Accept: 'application/json',
      },
    });
    if (!dataRes.ok) return [];
    const payload = await dataRes.json();
    return parseDuckDuckGoImageResults(payload, fallbackQuery, 12);
  } catch {
    return [];
  }
}

async function searchBingImagesAsync(
  searchPhrase: string,
  fallbackQuery: string
): Promise<MediaSearchImageResult[]> {
  try {
    const endpoint = `https://www.bing.com/images/async?q=${encodeURIComponent(searchPhrase)}&first=0&count=14&mmasync=1`;
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'ar,en;q=0.8',
      },
    });
    if (!res.ok) return [];
    const html = await res.text();
    return parseBingImageAsyncHtml(html, fallbackQuery, 12);
  } catch {
    return [];
  }
}

async function searchOpenverseImages(
  searchPhrase: string,
  fallbackQuery: string
): Promise<MediaSearchImageResult[]> {
  try {
    const endpoint = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(searchPhrase)}&page_size=18`;
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(4500),
      headers: {
        Accept: 'application/json',
        'User-Agent': 'aistudio-build',
      },
    });
    if (!res.ok) return [];
    const payload = await res.json();
    return parseOpenverseImageResults(payload, fallbackQuery, 12);
  } catch {
    return [];
  }
}

async function searchYouTubeWeb(
  searchPhrase: string,
  fallbackQuery: string
): Promise<MediaSearchVideoResult[]> {
  try {
    const endpoint = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchPhrase)}`;
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(6500),
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'ar,en;q=0.8',
      },
    });
    if (!res.ok) return [];
    const html = await res.text();
    return parseYouTubeSearchHtml(html, fallbackQuery, 10);
  } catch {
    return [];
  }
}

const YAHOO_SITE_QUERY: Record<Exclude<VideoSearchPlatformFilter, 'all' | 'youtube'>, string> = {
  tiktok: 'site:tiktok.com',
  instagram: 'site:instagram.com',
  facebook: 'site:facebook.com',
  x: 'site:x.com',
  snapchat: 'site:snapchat.com',
  vimeo: 'site:vimeo.com',
  dailymotion: 'site:dailymotion.com',
  pinterest: 'site:pinterest.com',
  linkedin: 'site:linkedin.com',
  threads: 'site:threads.net',
  telegram: 'site:t.me',
  kwai: 'site:kwai.com',
};

const PLATFORM_KEYWORD_HINT: Record<Exclude<VideoSearchPlatformFilter, 'all' | 'youtube'>, string> = {
  tiktok: 'tiktok',
  instagram: 'instagram reel',
  facebook: 'facebook',
  x: 'twitter x video',
  snapchat: 'snapchat spotlight',
  vimeo: 'vimeo',
  dailymotion: 'dailymotion',
  pinterest: 'pinterest video',
  linkedin: 'linkedin video',
  threads: 'threads',
  telegram: 'telegram',
  kwai: 'kwai',
};

async function searchYahooSocialVideos(
  searchQuery: string,
  fallbackQuery: string,
  platformFilter: VideoSearchPlatformFilter
): Promise<MediaSearchVideoResult[]> {
  try {
    const endpoint = `https://video.search.yahoo.com/search/video?p=${encodeURIComponent(searchQuery)}`;
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(5500),
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'ar,en;q=0.8',
      },
    });
    if (!res.ok) return [];
    const html = await res.text();
    return parseYahooVideoSearchHtml(html, fallbackQuery, 14, platformFilter);
  } catch {
    return [];
  }
}

async function searchDailymotionVideos(
  query: string,
  limit = 8
): Promise<MediaSearchVideoResult[]> {
  try {
    const endpoint = `https://api.dailymotion.com/videos?search=${encodeURIComponent(query)}&limit=${limit}&fields=id,title,url,thumbnail_480_url,duration,owner.screenname`;
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(4500),
      headers: {
        Accept: 'application/json',
        'User-Agent': 'aistudio-build',
      },
    });
    if (!res.ok) return [];
    const payload = await res.json();
    return parseDailymotionApiResults(payload, query, limit);
  } catch {
    return [];
  }
}

async function searchBingSocialVideos(
  query: string,
  platformFilter: VideoSearchPlatformFilter
): Promise<MediaSearchVideoResult[]> {
  const naturalQuery =
    platformFilter === 'all' || platformFilter === 'youtube'
      ? query
      : `${query} ${PLATFORM_KEYWORD_HINT[platformFilter]}`;
  const endpoints = [
    `https://www.bing.com/videos/search?q=${encodeURIComponent(naturalQuery)}`,
  ];

  const settled = await Promise.all(
    endpoints.map(async (endpoint) => {
      try {
        const res = await fetch(endpoint, {
          signal: AbortSignal.timeout(5000),
          headers: {
            'User-Agent': BROWSER_UA,
            'Accept-Language': 'ar,en;q=0.8',
          },
        });
        if (!res.ok) return [];
        const html = await res.text();
        return parseBingSocialVideoHtml(html, query, 14, platformFilter);
      } catch {
        return [];
      }
    })
  );

  return settled.flat();
}

async function searchDuckDuckGoSocialVideos(
  query: string,
  platformFilter: VideoSearchPlatformFilter
): Promise<MediaSearchVideoResult[]> {
  try {
    const siteQuery = buildTargetedSiteExpression(platformFilter, query);
    const endpoint = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(siteQuery)}`;
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(5000),
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'ar,en;q=0.8',
      },
    });
    if (!res.ok) return [];
    const html = await res.text();
    return parseDuckDuckGoSocialVideoHtml(html, query, 14, platformFilter);
  } catch {
    return [];
  }
}

async function searchWithGeminiGrounding(
  ai: GoogleGenAI,
  type: 'image' | 'video',
  searchPhrase: string,
  query: string,
  platformFilter: VideoSearchPlatformFilter = 'all'
): Promise<{
  images: MediaSearchImageResult[];
  videos: MediaSearchVideoResult[];
  sources: MediaSearchSourceLink[];
}> {
  const platformLabel =
    platformFilter === 'all'
      ? 'YouTube, TikTok, Instagram Reels, Facebook Watch/Reels, X (Twitter), Snapchat Spotlight, Vimeo, or Dailymotion'
      : SOCIAL_VIDEO_PLATFORMS.find((p) => p.id === platformFilter)?.label || platformFilter;

  const prompt =
    type === 'image'
      ? `Use Google Search to find up to 8 REAL, publicly accessible direct product photo URLs (.jpg, .jpeg, .png, .webp or images.unsplash.com / images.pexels.com / upload.wikimedia.org / official product image CDN URLs) for the exact product: "${searchPhrase}".
Prefer high-resolution clean product photography with no watermarks.
Return ONLY a strict JSON object with this shape:
{"items":[{"title":"وصف مختصر للصورة","imageUrl":"https://...","sourceUrl":"https://..."}]}
Do NOT invent or guess URLs; only include real URLs returned by Google Search.`
      : `Use Google Search to find up to 10 REAL social media videos from ${platformLabel} reviewing, showcasing, or demonstrating the exact product: "${searchPhrase}".
Prefer Arabic or clear visual product showcase videos.
Return ONLY a strict JSON object with this shape:
{"items":[{"title":"عنوان الفيديو","url":"https://...","channel":"اسم الحساب أو القناة"}]}
Do NOT invent URLs or video IDs; only include real URLs returned by Google Search.`;

  const interaction = await withTimeout(
    ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      tools: [{ type: 'google_search' }],
      store: false,
    }),
    5000
  );

  const outputText = typeof interaction.output_text === 'string' ? interaction.output_text : '';
  const rawCitations = collectCitations(
    interaction as Parameters<typeof collectCitations>[0]
  );
  const parsedObj = extractJsonObjectFromText(outputText);
  const parsedItems = Array.isArray(parsedObj?.items) ? parsedObj.items : [];
  const extractedTextUrls = extractUrlsFromText(outputText);
  const sources = normalizeSourceLinks(rawCitations, 8);

  if (type === 'image') {
    const combinedImageCandidates: Array<{
      title?: unknown;
      imageUrl?: unknown;
      url?: unknown;
      sourceUrl?: unknown;
    }> = [
      ...parsedItems.map((it) =>
        it && typeof it === 'object' ? (it as Record<string, unknown>) : {}
      ),
      ...rawCitations.map((c) => ({ title: c.title, imageUrl: c.url, sourceUrl: c.url })),
      ...extractedTextUrls.map((url) => ({ title: query, imageUrl: url })),
    ];
    return {
      images: normalizeImageSearchResults(combinedImageCandidates, query, 12),
      videos: [],
      sources,
    };
  }

  const combinedVideoCandidates: Array<{
    title?: unknown;
    url?: unknown;
    channel?: unknown;
  }> = [
    ...parsedItems.map((it) =>
      it && typeof it === 'object' ? (it as Record<string, unknown>) : {}
    ),
    ...rawCitations.map((c) => ({ title: c.title, url: c.url })),
    ...extractedTextUrls.map((url) => ({ title: query, url })),
  ];
  return {
    images: [],
    videos: normalizeVideoSearchResults(combinedVideoCandidates, query, 14, { platformFilter }),
    sources,
  };
}

export function registerMediaSearchRoutes(deps: MediaSearchRouteDeps): void {
  const { app, requireActiveActor, checkRateLimit } = deps;
  registerSocialVideoResolverRoutes({ app, checkRateLimit });

  app.post('/api/media/search', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    if (!ALLOWED_ROLES.has(actor.role)) {
      res.status(403).json({
        error: 'البحث التلقائي عن وسائط المنتجات متاح للتجار والحرفيين والجهات الطبية والإدارة فقط.',
      });
      return;
    }

    if (checkRateLimit && !checkRateLimit(req, res, 'media-search', 24, 60_000, actor.id)) {
      return;
    }

    const body = (req.body || {}) as {
      query?: unknown;
      type?: unknown;
      platform?: unknown;
    };
    const query = cleanPlainText(body.query, 160);
    const type: 'image' | 'video' = body.type === 'video' ? 'video' : 'image';
    const rawPlatform =
      typeof body.platform === 'string' ? body.platform.trim().toLowerCase() : 'all';
    const platform: VideoSearchPlatformFilter = VALID_VIDEO_PLATFORMS.has(
      rawPlatform as VideoSearchPlatformFilter
    )
      ? (rawPlatform as VideoSearchPlatformFilter)
      : 'all';

    if (query.length < 2) {
      res.status(400).json({ error: 'يرجى كتابة اسم المنتج أو عبارة بحث واضحة (حرفين على الأقل).' });
      return;
    }

    const googleImagesSearchUrl = buildGoogleImagesSearchUrl(query);
    const youtubeSearchUrl = buildYouTubeSearchUrl(query);
    const socialSearchUrls = buildAllSocialVideoSearchUrls(query);
    const ai = getSearchAiClient();

    if (type === 'video') {
      let videos: MediaSearchVideoResult[] = [];
      let sources: MediaSearchSourceLink[] = [];
      let provider: MediaSearchResponse['provider'] =
        platform === 'youtube' ? 'youtube_web' : 'social_web';

      if (platform === 'youtube') {
        videos = await searchYouTubeWeb(query, query);
      } else if (platform === 'dailymotion') {
        const [dmVideos, yahooVideos] = await Promise.all([
          searchDailymotionVideos(query, 12),
          searchYahooSocialVideos(`${query} dailymotion`, query, 'dailymotion'),
        ]);
        const seen = new Set<string>();
        for (const item of [...dmVideos, ...yahooVideos]) {
          const key = `${item.platform || 'other'}:${item.videoId || item.watchUrl}`;
          if (seen.has(key)) continue;
          seen.add(key);
          videos.push(item);
          if (videos.length >= 16) break;
        }
        provider = 'social_web';
      } else if (platform === 'all') {
        const [ytVideos, yahooTiktok, yahooIg, yahooFb, dmVideos, bingSocial] = await Promise.all([
          searchYouTubeWeb(query, query),
          searchYahooSocialVideos(`${query} site:tiktok.com`, query, 'tiktok'),
          searchYahooSocialVideos(`${query} site:instagram.com`, query, 'instagram'),
          searchYahooSocialVideos(`${query} site:facebook.com`, query, 'facebook'),
          searchDailymotionVideos(query, 5),
          searchBingSocialVideos(query, 'all'),
        ]);
        videos = interleaveByPlatform(
          [...yahooTiktok, ...yahooIg, ...yahooFb, ...dmVideos, ...bingSocial, ...ytVideos],
          20
        );
        provider =
          ytVideos.length > 0 &&
          (yahooTiktok.length > 0 || yahooIg.length > 0 || yahooFb.length > 0 || dmVideos.length > 0)
            ? 'hybrid'
            : ytVideos.length > 0
              ? 'youtube_web'
              : 'social_web';
      } else {
        const yahooQuery = `${query} ${YAHOO_SITE_QUERY[platform]}`;
        const [yahooSocial, yahooKeywordFallback, bingSocial] = await Promise.all([
          searchYahooSocialVideos(yahooQuery, query, platform),
          searchYahooSocialVideos(`${query} ${PLATFORM_KEYWORD_HINT[platform]}`, query, platform),
          searchBingSocialVideos(query, platform),
        ]);
        const seen = new Set<string>();
        for (const item of [...yahooSocial, ...yahooKeywordFallback, ...bingSocial]) {
          const key = `${item.platform || 'other'}:${item.videoId || item.watchUrl}`;
          if (seen.has(key)) continue;
          seen.add(key);
          videos.push(item);
          if (videos.length >= 16) break;
        }
        provider = 'social_web';
      }

      if (videos.length === 0 && ai) {
        try {
          const grounded = await searchWithGeminiGrounding(ai, 'video', query, query, platform);
          videos = grounded.videos;
          sources = grounded.sources;
          provider = 'gemini_search';
        } catch {
          // keep graceful empty response with direct social platform links
        }
      }

      if (videos.length > 0 && sources.length === 0) {
        const activeSearchUrl = buildSocialVideoSearchUrl(platform, query);
        sources =
          platform === 'all'
            ? [
                { title: `YouTube: ${query}`, url: youtubeSearchUrl, domain: 'youtube.com' },
                { title: `TikTok: ${query}`, url: socialSearchUrls.tiktok, domain: 'tiktok.com' },
                { title: `Instagram: ${query}`, url: socialSearchUrls.instagram, domain: 'instagram.com' },
                { title: `Facebook: ${query}`, url: socialSearchUrls.facebook, domain: 'facebook.com' },
              ]
            : [
                {
                  title: `${SOCIAL_VIDEO_PLATFORMS.find((p) => p.id === platform)?.label || platform}: ${query}`,
                  url: activeSearchUrl,
                  domain:
                    SOCIAL_VIDEO_PLATFORMS.find((p) => p.id === platform)?.siteDomain ||
                    'google.com',
                },
              ];
      }

      const response: MediaSearchResponse = {
        ok: true,
        type: 'video',
        query,
        platform,
        images: [],
        videos,
        sources,
        provider,
        googleImagesSearchUrl,
        youtubeSearchUrl,
        socialSearchUrls,
      };
      res.json(response);
      return;
    }

    const [ddgImages, bingImages, openverseImages] = await Promise.all([
      searchDuckDuckGoImages(query, query),
      searchBingImagesAsync(query, query),
      searchOpenverseImages(query, query),
    ]);

    const seenUrls = new Set<string>();
    const merged: MediaSearchImageResult[] = [];
    for (const img of [
      ...bingImages.filter((i) => i.isDirectImage),
      ...openverseImages.filter((i) => i.isDirectImage),
      ...ddgImages.filter((i) => i.isDirectImage),
      ...bingImages.filter((i) => !i.isDirectImage),
      ...openverseImages.filter((i) => !i.isDirectImage),
      ...ddgImages.filter((i) => !i.isDirectImage),
    ]) {
      if (seenUrls.has(img.imageUrl)) continue;
      seenUrls.add(img.imageUrl);
      merged.push(img);
      if (merged.length >= 12) break;
    }

    let extraSources: MediaSearchSourceLink[] = [];
    let provider: MediaSearchResponse['provider'] =
      bingImages.length > 0 && openverseImages.length > 0
        ? 'hybrid'
        : bingImages.length > 0
          ? 'bing_web'
          : openverseImages.length > 0
            ? 'openverse'
            : ddgImages.length > 0
              ? 'duckduckgo'
              : 'openverse';

    if (merged.length === 0) {
      const geminiResult = ai
        ? await searchWithGeminiGrounding(ai, 'image', query, query).catch(() => null)
        : null;
      for (const img of geminiResult?.images ?? []) {
        if (seenUrls.has(img.imageUrl)) continue;
        seenUrls.add(img.imageUrl);
        merged.push(img);
        if (merged.length >= 12) break;
      }
      extraSources = geminiResult?.sources ?? [];
      provider = (geminiResult?.images?.length ?? 0) > 0 ? 'gemini_search' : 'openverse';
    }

    const sources: MediaSearchSourceLink[] = [
      ...extraSources,
      ...(merged.length > 0
        ? [{ title: `بحث صور Google: ${query}`, url: googleImagesSearchUrl, domain: 'google.com' }]
        : []),
    ].slice(0, 8);

    const response: MediaSearchResponse = {
      ok: true,
      type: 'image',
      query,
      images: merged,
      videos: [],
      sources,
      provider,
      googleImagesSearchUrl,
      youtubeSearchUrl,
      socialSearchUrls,
    };
    res.json(response);
  });
}
