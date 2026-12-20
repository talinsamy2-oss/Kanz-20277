import { GoogleGenAI } from '@google/genai';
import type express from 'express';
import type { PlatformUser } from '../src/types/platform';
import {
  buildGoogleImagesSearchUrl,
  buildYouTubeSearchUrl,
  cleanPlainText,
  extractJsonObjectFromText,
  extractUrlsFromText,
  normalizeImageSearchResults,
  normalizeSourceLinks,
  normalizeVideoSearchResults,
  type MediaSearchResponse,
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

const ALLOWED_ROLES = new Set(['admin', 'staff', 'merchant', 'craftsman']);

const INITIAL_API_KEY = process.env.GEMINI_API_KEY?.trim() || '';
const defaultSearchAi = new GoogleGenAI({
  apiKey: INITIAL_API_KEY,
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

export function registerMediaSearchRoutes(deps: MediaSearchRouteDeps): void {
  const { app, requireActiveActor, checkRateLimit } = deps;

  app.post('/api/media/search', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    if (!ALLOWED_ROLES.has(actor.role)) {
      res.status(403).json({
        error: 'البحث التلقائي عن وسائط المنتجات متاح للتجار والحرفيين والإدارة فقط.',
      });
      return;
    }

    if (checkRateLimit && !checkRateLimit(req, res, 'media-search', 14, 60_000, actor.id)) {
      return;
    }

    const body = (req.body || {}) as {
      query?: unknown;
      type?: unknown;
      category?: unknown;
    };
    const query = cleanPlainText(body.query, 120);
    const category = cleanPlainText(body.category, 60);
    const type: 'image' | 'video' = body.type === 'video' ? 'video' : 'image';

    if (query.length < 2) {
      res.status(400).json({ error: 'يرجى كتابة اسم المنتج أو عبارة بحث واضحة (حرفين على الأقل).' });
      return;
    }

    const ai = getSearchAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'خدمة البحث التلقائي غير مفعلة حالياً لأن مفتاح الخدمة غير مهيأ على الخادم.',
      });
      return;
    }

    const searchPhrase = category && !query.includes(category) ? `${query} ${category}` : query;
    const googleImagesSearchUrl = buildGoogleImagesSearchUrl(searchPhrase);
    const youtubeSearchUrl = buildYouTubeSearchUrl(searchPhrase);

    try {
      const prompt =
        type === 'image'
          ? `Use Google Search to find up to 8 REAL, publicly accessible direct product photo URLs (.jpg, .jpeg, .png, .webp or images.unsplash.com / images.pexels.com / upload.wikimedia.org / official product image CDN URLs) for the product: "${searchPhrase}".
Prefer high-resolution clean product photography with no watermarks.
Return ONLY a strict JSON object with this shape:
{"items":[{"title":"وصف مختصر للصورة","imageUrl":"https://...","sourceUrl":"https://..."}]}
Do NOT invent or guess URLs; only include real URLs returned by Google Search.`
          : `Use Google Search to find up to 8 REAL YouTube videos (youtube.com/watch?v=... or youtu.be/...) reviewing, showcasing, or demonstrating the product: "${searchPhrase}".
Prefer Arabic or clear visual product showcase videos.
Return ONLY a strict JSON object with this shape:
{"items":[{"title":"عنوان الفيديو","url":"https://www.youtube.com/watch?v=...","channel":"اسم القناة"}]}
Do NOT invent video IDs; only include real YouTube URLs found via Google Search.`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const outputText = typeof interaction.output_text === 'string' ? interaction.output_text : '';
      const rawCitations = collectCitations(
        interaction as Parameters<typeof collectCitations>[0]
      );
      const parsedObj = extractJsonObjectFromText(outputText);
      const parsedItems = Array.isArray(parsedObj?.items) ? parsedObj.items : [];
      const extractedTextUrls = extractUrlsFromText(outputText);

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

        const images = normalizeImageSearchResults(combinedImageCandidates, query, 10);
        const sources = normalizeSourceLinks(rawCitations, 8);

        const response: MediaSearchResponse = {
          ok: true,
          type: 'image',
          query: searchPhrase,
          images,
          videos: [],
          sources,
          googleImagesSearchUrl,
          youtubeSearchUrl,
        };
        res.json(response);
        return;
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

      const videos = normalizeVideoSearchResults(combinedVideoCandidates, query, 10);
      const sources = normalizeSourceLinks(rawCitations, 8);

      const response: MediaSearchResponse = {
        ok: true,
        type: 'video',
        query: searchPhrase,
        images: [],
        videos,
        sources,
        googleImagesSearchUrl,
        youtubeSearchUrl,
      };
      res.json(response);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      res.status(502).json({
        error: msg
          ? `تعذر إكمال البحث التلقائي حالياً: ${cleanPlainText(msg, 120)}`
          : 'تعذر الاتصال بخدمة البحث التلقائي حالياً. يمكنك إعادة المحاولة أو لصق الرابط مباشرة.',
        googleImagesSearchUrl,
        youtubeSearchUrl,
      });
    }
  });
}
