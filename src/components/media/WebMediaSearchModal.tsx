import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getAuthBearerHeaders } from '../../services/localAppStorage';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Loader2,
  Play,
  Search,
  Video,
  X,
} from 'lucide-react';
import type {
  MediaSearchImageResult,
  MediaSearchResponse,
  MediaSearchSourceLink,
  MediaSearchVideoResult,
  VideoSearchPlatformFilter,
} from '../../utils/mediaSearchHelpers';
import {
  SOCIAL_VIDEO_PLATFORMS,
  buildAllSocialVideoSearchUrls,
  buildGoogleImagesSearchUrl,
  buildSocialVideoSearchUrl,
  buildYouTubeSearchUrl,
  getSocialPlatformMeta,
  parseSocialVideoUrl,
} from '../../utils/mediaSearchHelpers';
import { SocialVideoPlayer } from './SocialVideoPlayer';

export interface WebMediaSearchModalProps {
  isOpen: boolean;
  initialMode: 'image' | 'video';
  initialQuery?: string;
  category?: string;
  onClose: () => void;
  onSelectImage?: (url: string) => void;
  onSelectVideo?: (url: string) => void;
}

const SELECTABLE_VIDEO_PLATFORMS = SOCIAL_VIDEO_PLATFORMS.filter((p) => p.supportsServerSearch);

const FOOTER_SOCIAL_LINKS: Array<{ id: VideoSearchPlatformFilter | 'google_videos'; label: string }> = [
  { id: 'youtube', label: 'YouTube' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'x', label: 'X' },
  { id: 'snapchat', label: 'Snapchat' },
  { id: 'vimeo', label: 'Vimeo' },
  { id: 'dailymotion', label: 'Dailymotion' },
  { id: 'pinterest', label: 'Pinterest' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'threads', label: 'Threads' },
  { id: 'telegram', label: 'Telegram' },
  { id: 'kwai', label: 'Kwai' },
  { id: 'google_videos', label: 'فيديو Google' },
];

function getAuthHeaders(): Record<string, string> {
  return getAuthBearerHeaders({ 'Content-Type': 'application/json' });
}

export const WebMediaSearchModal: React.FC<WebMediaSearchModalProps> = ({
  isOpen,
  initialMode,
  initialQuery = '',
  onClose,
  onSelectImage,
  onSelectVideo,
}) => {
  const [mode, setMode] = useState<'image' | 'video'>(initialMode);
  const [videoPlatform, setVideoPlatform] = useState<VideoSearchPlatformFilter>('all');
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [images, setImages] = useState<MediaSearchImageResult[]>([]);
  const [videos, setVideos] = useState<MediaSearchVideoResult[]>([]);
  const [sources, setSources] = useState<MediaSearchSourceLink[]>([]);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [previewVideoKey, setPreviewVideoKey] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<MediaSearchImageResult | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [fallbackGoogleUrl, setFallbackGoogleUrl] = useState('');
  const [fallbackYoutubeUrl, setFallbackYoutubeUrl] = useState('');
  const [socialSearchUrls, setSocialSearchUrls] = useState<Record<string, string>>({});
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const handleCopyLink = useCallback(async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      window.setTimeout(() => {
        setCopiedUrl((prev) => (prev === url ? null : prev));
      }, 1800);
    } catch {
      // clipboard blocked in restricted iframes — ignore gracefully
    }
  }, []);

  const quickChips =
    mode === 'image'
      ? ['خلفية بيضاء', 'صورة عالية الدقة', 'الأصلي']
      : ['مراجعة', 'فتح العلبة', 'شرح استخدام', 'ريلز', 'تجربة'];

  const activePlatformMeta = useMemo(
    () =>
      videoPlatform === 'all'
        ? null
        : SELECTABLE_VIDEO_PLATFORMS.find((p) => p.id === videoPlatform) || null,
    [videoPlatform]
  );

  const wasOpenRef = useRef(false);
  const requestIdRef = useRef(0);

  const runSearch = useCallback(
    async (
      targetMode: 'image' | 'video',
      targetQuery: string,
      targetPlatform: VideoSearchPlatformFilter = 'all'
    ) => {
      const cleanQ = targetQuery.trim();
      if (cleanQ.length < 2) {
        setError('يرجى إدخال اسم المنتج أو القسم (حرفين على الأقل).');
        return;
      }
      const reqId = ++requestIdRef.current;
      setLoading(true);
      setError(null);
      setHasSearched(true);
      setPreviewVideoKey(null);
      setPreviewImage(null);
      setFallbackGoogleUrl(buildGoogleImagesSearchUrl(cleanQ));
      setFallbackYoutubeUrl(buildYouTubeSearchUrl(cleanQ));
      setSocialSearchUrls(buildAllSocialVideoSearchUrls(cleanQ));

      try {
        const res = await fetch('/api/media/search', {
          method: 'POST',
          headers: getAuthHeaders(),
          credentials: 'include',
          body: JSON.stringify({
            query: cleanQ,
            type: targetMode,
            platform: targetMode === 'video' ? targetPlatform : undefined,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as Partial<MediaSearchResponse> & {
          error?: string;
        };
        if (reqId !== requestIdRef.current) return;
        if (!res.ok) {
          if (data.googleImagesSearchUrl) setFallbackGoogleUrl(data.googleImagesSearchUrl);
          if (data.youtubeSearchUrl) setFallbackYoutubeUrl(data.youtubeSearchUrl);
          if (data.socialSearchUrls) setSocialSearchUrls(data.socialSearchUrls);
          setError(data.error || 'تعذر تنفيذ البحث حالياً. حاول مرة أخرى أو الصق الرابط مباشرة.');
          return;
        }
        setImages(Array.isArray(data.images) ? data.images : []);
        setVideos(Array.isArray(data.videos) ? data.videos : []);
        setSources(Array.isArray(data.sources) ? data.sources : []);
        setFailedImages({});
        if (data.googleImagesSearchUrl) setFallbackGoogleUrl(data.googleImagesSearchUrl);
        if (data.youtubeSearchUrl) setFallbackYoutubeUrl(data.youtubeSearchUrl);
        if (data.socialSearchUrls) setSocialSearchUrls(data.socialSearchUrls);
      } catch {
        if (reqId !== requestIdRef.current) return;
        setError('تعذر الاتصال بالخادم أثناء البحث. تحقق من الاتصال وأعد المحاولة.');
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    []
  );

  const applyQuickChip = (chip: string) => {
    const base = query.trim();
    if (!base) return;
    if (base.includes(chip)) {
      void runSearch(mode, base, videoPlatform);
      return;
    }
    const next = `${base} ${chip}`;
    setQuery(next);
    void runSearch(mode, next, videoPlatform);
  };

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    setMode(initialMode);
    setVideoPlatform('all');
    const cleanedInitial = initialQuery.trim();
    setQuery(cleanedInitial);
    setError(null);
    setImages([]);
    setVideos([]);
    setSources([]);
    setFailedImages({});
    setPreviewVideoKey(null);
    setPreviewImage(null);
    setHasSearched(false);
    setFallbackGoogleUrl(cleanedInitial ? buildGoogleImagesSearchUrl(cleanedInitial) : '');
    setFallbackYoutubeUrl(cleanedInitial ? buildYouTubeSearchUrl(cleanedInitial) : '');
    setSocialSearchUrls(cleanedInitial ? buildAllSocialVideoSearchUrls(cleanedInitial) : {});
    if (cleanedInitial.length >= 2) {
      void runSearch(initialMode, cleanedInitial, 'all');
    }
  }, [isOpen, initialMode, initialQuery, runSearch]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewImage) {
          setPreviewImage(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, previewImage, onClose]);

  if (!isOpen) return null;

  const canSelectImage = Boolean(onSelectImage);
  const canSelectVideo = Boolean(onSelectVideo);
  const effectiveSocialUrls =
    Object.keys(socialSearchUrls).length > 0
      ? socialSearchUrls
      : query.trim().length >= 2
        ? buildAllSocialVideoSearchUrls(query.trim())
        : {};
  const activeExternalPlatformUrl =
    query.trim().length >= 2 ? buildSocialVideoSearchUrl(videoPlatform, query.trim()) : fallbackYoutubeUrl;

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="بحث صور وفيديوهات مواقع التواصل الاجتماعي"
      dir="rtl"
      data-testid="web-media-search-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          if (previewImage) setPreviewImage(null);
          else onClose();
        }
      }}
      className="fixed inset-0 z-[120] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#161B22] border border-[#E2DFD7] dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden relative"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2DFD7] dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/70 text-[#0E7C5B] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Search className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[#121619] dark:text-white truncate">
                بحث الصور وفيديوهات جميع مواقع التواصل الاجتماعي
              </h3>
              <p className="text-[11px] text-[#4B5563] dark:text-slate-400 truncate">
                YouTube · TikTok · Instagram · Facebook · X · Snapchat · Vimeo · Dailymotion · Pinterest والمزيد
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onClose();
            }}
            aria-label="إغلاق نافذة البحث"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#E2DFD7] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#121619] dark:text-slate-200 hover:bg-[#F7F6F2] dark:hover:bg-slate-700 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#E2DFD7] dark:border-slate-700 space-y-2.5 shrink-0 bg-white dark:bg-[#161B22]">
          <div className="flex flex-wrap items-center gap-2">
            {canSelectImage && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setMode('image');
                  setError(null);
                  setPreviewImage(null);
                  if (query.trim().length >= 2) void runSearch('image', query, videoPlatform);
                }}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  mode === 'image'
                    ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                    : 'bg-white dark:bg-slate-800 text-[#374151] dark:text-slate-200 border-[#D1CEC5] dark:border-slate-600 hover:bg-[#FAF9F6] dark:hover:bg-slate-700'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>صور Google / الويب</span>
              </button>
            )}
            {canSelectVideo && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setMode('video');
                  setError(null);
                  setPreviewImage(null);
                  if (query.trim().length >= 2) void runSearch('video', query, videoPlatform);
                }}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  mode === 'video'
                    ? 'bg-[#DC2626] text-white border-[#DC2626]'
                    : 'bg-white dark:bg-slate-800 text-[#374151] dark:text-slate-200 border-[#D1CEC5] dark:border-slate-600 hover:bg-[#FAF9F6] dark:hover:bg-slate-700'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>فيديوهات التواصل الاجتماعي</span>
              </button>
            )}
          </div>

          {mode === 'video' && (
            <div
              data-testid="video-platform-filter-bar"
              className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5"
            >
              <button
                type="button"
                data-testid="video-platform-all"
                onClick={() => {
                  setVideoPlatform('all');
                  if (query.trim().length >= 2) void runSearch('video', query, 'all');
                }}
                className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  videoPlatform === 'all'
                    ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                    : 'bg-[#FAF9F6] dark:bg-slate-800 text-[#374151] dark:text-slate-200 border-[#E2DFD7] dark:border-slate-700 hover:border-[#0E7C5B]'
                }`}
              >
                جميع المنصات
              </button>
              {SELECTABLE_VIDEO_PLATFORMS.map((p) => {
                const active = videoPlatform === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-testid={`video-platform-${p.id}`}
                    onClick={() => {
                      const next = p.id as VideoSearchPlatformFilter;
                      setVideoPlatform(next);
                      if (query.trim().length >= 2) void runSearch('video', query, next);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? p.chipActiveClass
                        : 'bg-white dark:bg-slate-800 text-[#374151] dark:text-slate-200 border-[#E2DFD7] dark:border-slate-700 hover:border-[#9CA3AF]'
                    }`}
                  >
                    {p.shortLabel}
                  </button>
                );
              })}
            </div>
          )}

          <div role="search" className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#6B7280] dark:text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                enterKeyHint="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    void runSearch(mode, query, videoPlatform);
                  }
                }}
                placeholder={
                  mode === 'image'
                    ? 'مثال: عسل سدر دوعني عبوة زجاجية'
                    : activePlatformMeta
                      ? `ابحث في ${activePlatformMeta.label}: مثال عسل سدر دوعني`
                      : 'ابحث في يوتيوب وتيك توك وإنستقرام وفيسبوك وإكس وسناب...'
                }
                aria-label="عبارة البحث عن صورة أو فيديو"
                className="w-full min-h-[44px] pr-9 pl-9 rounded-xl border border-[#D1CEC5] dark:border-slate-600 text-sm text-[#121619] dark:text-white bg-white dark:bg-slate-900 placeholder:text-[#9CA3AF] dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]"
              />
              {query && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setQuery('');
                  }}
                  aria-label="مسح نص البحث"
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-[#6B7280] hover:bg-[#F7F6F2] dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void runSearch(mode, query, videoPlatform);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[#121619] dark:bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#272D33] dark:hover:bg-[#0B6449] disabled:opacity-60 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>{loading ? 'جاري البحث...' : 'بحث'}</span>
            </button>
          </div>

          {query.trim().length >= 2 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
              <span className="text-[11px] font-semibold text-[#6B7280] dark:text-slate-400 whitespace-nowrap shrink-0">
                تحسين البحث:
              </span>
              {quickChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={loading}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    applyQuickChip(chip);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-[#E2DFD7] dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-800 hover:border-[#0E7C5B] text-[11px] font-semibold text-[#374151] dark:text-slate-200 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  + {chip}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Results Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {loading && (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-[#4B5563] dark:text-slate-300">
              <Loader2 className="w-7 h-7 animate-spin text-[#0E7C5B]" />
              <span className="text-sm font-semibold">
                {mode === 'image'
                  ? 'جاري البحث بالاسم الكامل وجلب صور للمعاينة...'
                  : activePlatformMeta
                    ? `جاري البحث في ${activePlatformMeta.shortLabel} (${activePlatformMeta.label})...`
                    : 'جاري البحث في يوتيوب وتيك توك وإنستقرام وفيسبوك وباقي المنصات...'}
              </span>
            </div>
          )}

          {!loading && error && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs sm:text-sm text-amber-900 dark:text-amber-200 space-y-2.5">
              <p className="font-semibold">{error}</p>
              <div className="flex flex-wrap gap-2">
                {fallbackGoogleUrl && mode === 'image' && (
                  <a
                    href={fallbackGoogleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/40"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>فتح البحث في صور Google</span>
                  </a>
                )}
                {mode === 'video' && activeExternalPlatformUrl && (
                  <a
                    href={activeExternalPlatformUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/40"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>
                      فتح البحث في {activePlatformMeta ? activePlatformMeta.shortLabel : 'فيديو Google'}
                    </span>
                  </a>
                )}
              </div>
            </div>
          )}

          {!loading && !error && !hasSearched && (
            <div className="py-10 text-center text-sm text-[#4B5563] dark:text-slate-400">
              اكتب اسم المنتج أو القسم أعلاه ثم اضغط <strong className="text-[#121619] dark:text-white">بحث</strong> لاستعراض النتائج ومعاينتها من جميع مواقع التواصل الاجتماعي.
            </div>
          )}

          {/* Image Results */}
          {!loading && !error && hasSearched && mode === 'image' && (
            <>
              {images.length === 0 ? (
                <div className="py-8 text-center space-y-3">
                  <p className="text-sm text-[#4B5563] dark:text-slate-400">
                    لم نجد صوراً مطابقة. جرّب تعديل عبارة البحث أو افتح صور Google لإيجاد الرابط المباشر.
                  </p>
                  {fallbackGoogleUrl && (
                    <a
                      href={fallbackGoogleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#0B6449]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>فتح في صور Google</span>
                    </a>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {images.map((item) => {
                    const imgBroken = Boolean(failedImages[item.imageUrl]);
                    return (
                      <div
                        key={item.imageUrl}
                        className="rounded-xl border border-[#E2DFD7] dark:border-slate-700 bg-white dark:bg-slate-800/80 overflow-hidden flex flex-col"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (!imgBroken) setPreviewImage(item);
                          }}
                          disabled={imgBroken}
                          aria-label={`معاينة صورة ${item.title}`}
                          className="aspect-[4/3] bg-[#F7F6F2] dark:bg-slate-900 relative overflow-hidden flex items-center justify-center w-full group cursor-pointer disabled:cursor-default"
                        >
                          {imgBroken ? (
                            <div className="p-2 text-center text-[11px] text-[#6B7280] dark:text-slate-400 space-y-1">
                              <ImageIcon className="w-6 h-6 mx-auto opacity-50" />
                              <div className="line-clamp-2">تعذرت المعاينة المباشرة</div>
                            </div>
                          ) : (
                            <>
                              <img
                                src={item.imageUrl}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                onError={() =>
                                  setFailedImages((prev) => ({ ...prev, [item.imageUrl]: true }))
                                }
                                className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                              />
                              <span className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                                <span className="px-2.5 py-1 rounded-lg bg-black/75 text-white text-[11px] font-bold inline-flex items-center gap-1">
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>معاينة</span>
                                </span>
                              </span>
                            </>
                          )}
                          {!item.isDirectImage && (
                            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px]">
                              رابط صفحة
                            </span>
                          )}
                        </button>
                        <div className="p-2.5 flex-1 flex flex-col gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#121619] dark:text-slate-100 line-clamp-2 leading-snug">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate mt-0.5">
                              {item.domain}
                            </div>
                          </div>
                          <div className="mt-auto flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onSelectImage?.(item.imageUrl);
                                onClose();
                              }}
                              className="flex-1 min-h-[38px] px-2 rounded-lg bg-[#0E7C5B] text-white text-[11px] font-bold hover:bg-[#0B6449] inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>اختيار</span>
                            </button>
                            {!imgBroken && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setPreviewImage(item);
                                }}
                                aria-label="معاينة الصورة بحجم أكبر"
                                className="min-w-[36px] min-h-[38px] rounded-lg border border-[#D1CEC5] dark:border-slate-600 flex items-center justify-center text-[#374151] dark:text-slate-200 hover:bg-[#FAF9F6] dark:hover:bg-slate-700 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                void handleCopyLink(item.imageUrl);
                              }}
                              aria-label="نسخ رابط الصورة"
                              title={copiedUrl === item.imageUrl ? 'تم النسخ!' : 'نسخ الرابط'}
                              className="min-w-[34px] min-h-[38px] rounded-lg border border-[#D1CEC5] dark:border-slate-600 flex items-center justify-center text-[#374151] dark:text-slate-200 hover:bg-[#FAF9F6] dark:hover:bg-slate-700 cursor-pointer"
                            >
                              {copiedUrl === item.imageUrl ? (
                                <Check className="w-3.5 h-3.5 text-[#0E7C5B]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            {item.sourceUrl && (
                              <a
                                href={item.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="فتح المصدر"
                                className="min-w-[34px] min-h-[38px] rounded-lg border border-[#D1CEC5] dark:border-slate-600 flex items-center justify-center text-[#4B5563] dark:text-slate-300 hover:bg-[#FAF9F6] dark:hover:bg-slate-700"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Video Results (All Social Media Platforms) */}
          {!loading && !error && hasSearched && mode === 'video' && (
            <>
              {videos.length === 0 ? (
                <div className="py-6 text-center space-y-4">
                  <p className="text-sm text-[#4B5563] dark:text-slate-400">
                    {activePlatformMeta
                      ? `لم تظهر نتائج مباشرة داخل ${activePlatformMeta.shortLabel} حالياً. افتح البحث مباشرة في المنصة وانسخ رابط الفيديو:`
                      : 'لم نجد نتائج فورية حالياً. يمكنك البحث مباشرة في أي منصة تواصل اجتماعي ولصق رابط الفيديو:'}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {Object.entries(effectiveSocialUrls).map(([key, url]) => {
                      const label =
                        FOOTER_SOCIAL_LINKS.find((l) => l.id === key)?.label || key;
                      return (
                        <a
                          key={key}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-[#FAF9F6] dark:bg-slate-800 border border-[#D1CEC5] dark:border-slate-600 text-[#121619] dark:text-slate-100 hover:border-[#0E7C5B] text-xs font-bold"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-[#0E7C5B]" />
                          <span>{label}</span>
                        </a>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {videos.map((vid) => {
                    const parsedVid = parseSocialVideoUrl(vid.watchUrl);
                    const platformKey = vid.platform || parsedVid?.platform || 'other';
                    const meta = getSocialPlatformMeta(platformKey);
                    const vidKey = `${platformKey}:${vid.videoId}:${vid.watchUrl}`;
                    const isPreviewing = previewVideoKey === vidKey;
                    const thumbBroken = Boolean(vid.thumbnailUrl && failedImages[vid.thumbnailUrl]);
                    const hasThumb = Boolean(vid.thumbnailUrl && !thumbBroken);

                    return (
                      <div
                        key={vidKey}
                        className="rounded-xl border border-[#E2DFD7] dark:border-slate-700 bg-white dark:bg-slate-800/80 overflow-hidden flex flex-col"
                      >
                        <div className="aspect-video bg-slate-950 relative overflow-hidden">
                          {isPreviewing ? (
                            <SocialVideoPlayer
                              url={vid.watchUrl}
                              title={vid.title}
                              autoPlay
                              compact
                              showPlatformBar={false}
                            />
                          ) : (
                            <>
                              {hasThumb ? (
                                <img
                                  src={vid.thumbnailUrl}
                                  alt={vid.title}
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setFailedImages((prev) => ({
                                      ...prev,
                                      [vid.thumbnailUrl]: true,
                                    }))
                                  }
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div
                                  className={`w-full h-full bg-gradient-to-br ${meta.surfaceClass} flex flex-col items-center justify-center p-4 text-center text-white/90`}
                                >
                                  <span
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold mb-1.5 ${meta.badgeClass}`}
                                  >
                                    {meta.label}
                                  </span>
                                  <span className="text-[11px] text-white/75 line-clamp-2 max-w-[85%]">
                                    {vid.title}
                                  </span>
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setPreviewVideoKey(vidKey);
                                }}
                                aria-label={`معاينة ${vid.title}`}
                                className="absolute inset-0 bg-black/25 hover:bg-black/40 flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <span
                                  className={`w-12 h-12 rounded-full flex items-center justify-center shadow-lg ${meta.badgeClass}`}
                                >
                                  <Play className="w-5 h-5 fill-current" />
                                </span>
                              </button>
                              <span
                                className={`absolute top-2 right-2 px-2 py-0.5 rounded-md text-[10px] font-extrabold shadow-xs ${meta.badgeClass}`}
                              >
                                {vid.platformLabel || meta.shortLabel}
                              </span>
                              {vid.duration && (
                                <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono-num">
                                  {vid.duration}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                        <div className="p-3 flex-1 flex flex-col gap-2">
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-[#121619] dark:text-slate-100 line-clamp-2 leading-snug">
                              {vid.title}
                            </div>
                            <div className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate mt-0.5">
                              {vid.channel || meta.label} · {vid.domain}
                            </div>
                          </div>
                          <div className="mt-auto flex items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onSelectVideo?.(vid.watchUrl);
                                onClose();
                              }}
                              className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#0B6449] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                              <span>اختيار وإضافة الرابط</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                void handleCopyLink(vid.watchUrl);
                              }}
                              aria-label="نسخ رابط الفيديو"
                              title={copiedUrl === vid.watchUrl ? 'تم النسخ!' : 'نسخ الرابط'}
                              className="min-w-[40px] min-h-[40px] rounded-xl border border-[#D1CEC5] dark:border-slate-600 flex items-center justify-center text-[#374151] dark:text-slate-200 hover:bg-[#FAF9F6] dark:hover:bg-slate-700 cursor-pointer"
                            >
                              {copiedUrl === vid.watchUrl ? (
                                <Check className="w-4 h-4 text-[#0E7C5B]" />
                              ) : (
                                <Copy className="w-4 h-4" />
                              )}
                            </button>
                            <a
                              href={vid.watchUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`فتح الفيديو في ${meta.shortLabel}`}
                              title={`فتح في ${meta.shortLabel}`}
                              className="min-w-[40px] min-h-[40px] rounded-xl border border-[#D1CEC5] dark:border-slate-600 flex items-center justify-center text-[#4B5563] dark:text-slate-300 hover:bg-[#FAF9F6] dark:hover:bg-slate-700"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Sources Footer */}
          {!loading && sources.length > 0 && (
            <div className="pt-3 border-t border-[#E2DFD7] dark:border-slate-700 space-y-2">
              <div className="text-[11px] font-bold text-[#4B5563] dark:text-slate-400">مصادر البحث:</div>
              <div className="flex flex-wrap gap-1.5">
                {sources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FAF9F6] dark:bg-slate-800 border border-[#E2DFD7] dark:border-slate-700 text-[11px] text-[#374151] dark:text-slate-300 hover:border-[#0E7C5B] max-w-[200px]"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">{src.domain}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Safe-Area Footer with Quick Search Links to All Social Media Platforms */}
        <div className="px-4 sm:px-5 py-2.5 border-t border-[#E2DFD7] dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0 kanz-safe-bottom">
          <div className="flex items-center gap-2.5 overflow-x-auto min-w-0 py-0.5">
            {fallbackGoogleUrl && (
              <a
                href={fallbackGoogleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-[#0E7C5B] dark:text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3 h-3" />
                <span>صور Google</span>
              </a>
            )}
            {FOOTER_SOCIAL_LINKS.map((item) => {
              const href = effectiveSocialUrls[item.id];
              if (!href) return null;
              return (
                <a
                  key={item.id}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-semibold text-[#374151] dark:text-slate-300 hover:text-[#0E7C5B] dark:hover:text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3 h-3 opacity-70" />
                  <span>{item.label}</span>
                </a>
              );
            })}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onClose();
            }}
            className="min-h-[38px] px-3.5 rounded-xl border border-[#D1CEC5] dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-bold text-[#374151] dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-700 shrink-0 cursor-pointer"
          >
            إغلاق
          </button>
        </div>

        {/* Full-size Image Preview Overlay */}
        {previewImage && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="معاينة الصورة بحجم كامل"
            data-testid="web-media-image-preview"
            onClick={() => setPreviewImage(null)}
            className="absolute inset-0 z-20 bg-black/85 backdrop-blur-sm flex flex-col p-4 sm:p-6 gap-3"
          >
            <div className="flex items-center justify-between gap-2 text-white shrink-0">
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">{previewImage.title}</div>
                <div className="text-[11px] text-slate-300 truncate">{previewImage.domain}</div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setPreviewImage(null);
                }}
                aria-label="إغلاق المعاينة"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex-1 min-h-0 flex items-center justify-center overflow-hidden"
            >
              <img
                src={previewImage.imageUrl}
                alt={previewImage.title}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-full object-contain rounded-xl shadow-2xl bg-black/30"
              />
            </div>
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex flex-wrap items-center justify-center gap-2 shrink-0"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onSelectImage?.(previewImage.imageUrl);
                  setPreviewImage(null);
                  onClose();
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>اختيار هذه الصورة وإضافة الرابط</span>
              </button>
              {previewImage.sourceUrl && (
                <a
                  href={previewImage.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>فتح المصدر</span>
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};
