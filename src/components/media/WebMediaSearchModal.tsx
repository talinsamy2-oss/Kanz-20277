import React, { useEffect, useState } from 'react';
import { getAuthBearerHeaders } from '../../services/localAppStorage';
import {
  Check,
  ExternalLink,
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
} from '../../utils/mediaSearchHelpers';
import {
  buildGoogleImagesSearchUrl,
  buildYouTubeSearchUrl,
} from '../../utils/mediaSearchHelpers';

export interface WebMediaSearchModalProps {
  isOpen: boolean;
  initialMode: 'image' | 'video';
  initialQuery?: string;
  category?: string;
  onClose: () => void;
  onSelectImage?: (url: string) => void;
  onSelectVideo?: (url: string) => void;
}

function getAuthHeaders(): Record<string, string> {
  return getAuthBearerHeaders({ 'Content-Type': 'application/json' });
}

export const WebMediaSearchModal: React.FC<WebMediaSearchModalProps> = ({
  isOpen,
  initialMode,
  initialQuery = '',
  category = '',
  onClose,
  onSelectImage,
  onSelectVideo,
}) => {
  const [mode, setMode] = useState<'image' | 'video'>(initialMode);
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [images, setImages] = useState<MediaSearchImageResult[]>([]);
  const [videos, setVideos] = useState<MediaSearchVideoResult[]>([]);
  const [sources, setSources] = useState<MediaSearchSourceLink[]>([]);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [previewVideoId, setPreviewVideoId] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [fallbackGoogleUrl, setFallbackGoogleUrl] = useState('');
  const [fallbackYoutubeUrl, setFallbackYoutubeUrl] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    const cleanedInitial = initialQuery.trim();
    setQuery(cleanedInitial);
    setError(null);
    setImages([]);
    setVideos([]);
    setSources([]);
    setFailedImages({});
    setPreviewVideoId(null);
    setHasSearched(false);
    setFallbackGoogleUrl(cleanedInitial ? buildGoogleImagesSearchUrl(cleanedInitial) : '');
    setFallbackYoutubeUrl(cleanedInitial ? buildYouTubeSearchUrl(cleanedInitial) : '');
  }, [isOpen, initialMode, initialQuery]);

  const runSearch = async (targetMode: 'image' | 'video', targetQuery: string) => {
    const cleanQ = targetQuery.trim();
    if (cleanQ.length < 2) {
      setError('يرجى إدخال اسم المنتج أو عبارة بحث من حرفين على الأقل.');
      return;
    }
    setLoading(true);
    setError(null);
    setHasSearched(true);
    setPreviewVideoId(null);
    setFallbackGoogleUrl(buildGoogleImagesSearchUrl(cleanQ));
    setFallbackYoutubeUrl(buildYouTubeSearchUrl(cleanQ));

    try {
      const res = await fetch('/api/media/search', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          query: cleanQ,
          type: targetMode,
          category: category || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<MediaSearchResponse> & {
        error?: string;
      };
      if (!res.ok) {
        if (data.googleImagesSearchUrl) setFallbackGoogleUrl(data.googleImagesSearchUrl);
        if (data.youtubeSearchUrl) setFallbackYoutubeUrl(data.youtubeSearchUrl);
        setError(data.error || 'تعذر تنفيذ البحث حالياً. حاول مرة أخرى أو الصق الرابط مباشرة.');
        return;
      }
      setImages(Array.isArray(data.images) ? data.images : []);
      setVideos(Array.isArray(data.videos) ? data.videos : []);
      setSources(Array.isArray(data.sources) ? data.sources : []);
      setFailedImages({});
      if (data.googleImagesSearchUrl) setFallbackGoogleUrl(data.googleImagesSearchUrl);
      if (data.youtubeSearchUrl) setFallbackYoutubeUrl(data.youtubeSearchUrl);
    } catch {
      setError('تعذر الاتصال بالخادم أثناء البحث. تحقق من الاتصال وأعد المحاولة.');
    } finally {
      setLoading(false);
    }
  };

  // Auto-run search when modal opens with a valid product name
  useEffect(() => {
    if (!isOpen) return;
    const trimmed = initialQuery.trim();
    if (trimmed.length >= 2) {
      void runSearch(initialMode, trimmed);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const canSelectImage = Boolean(onSelectImage);
  const canSelectVideo = Boolean(onSelectVideo);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="بحث تلقائي عن صور وفيديو المنتج"
      dir="rtl"
      data-testid="web-media-search-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[120] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2DFD7] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#ECFDF5] text-[#0E7C5B] flex items-center justify-center shrink-0">
              <Search className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[#121619] truncate">
                بحث تلقائي عبر Google و YouTube
              </h3>
              <p className="text-[11px] text-[#4B5563] truncate">
                اختر الصورة أو الفيديو المناسب وسيُضاف الرابط تلقائياً إلى الحقل
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة البحث"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#E2DFD7] bg-white text-[#121619] hover:bg-[#F7F6F2] shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#E2DFD7] space-y-3 shrink-0 bg-white">
          <div className="flex flex-wrap items-center gap-2">
            {canSelectImage && (
              <button
                type="button"
                onClick={() => {
                  setMode('image');
                  setError(null);
                  if (query.trim().length >= 2) void runSearch('image', query);
                }}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  mode === 'image'
                    ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                    : 'bg-white text-[#374151] border-[#D1CEC5] hover:bg-[#FAF9F6]'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>صور المنتج (Google)</span>
              </button>
            )}
            {canSelectVideo && (
              <button
                type="button"
                onClick={() => {
                  setMode('video');
                  setError(null);
                  if (query.trim().length >= 2) void runSearch('video', query);
                }}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  mode === 'video'
                    ? 'bg-[#DC2626] text-white border-[#DC2626]'
                    : 'bg-white text-[#374151] border-[#D1CEC5] hover:bg-[#FAF9F6]'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>فيديو المنتج (YouTube)</span>
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch(mode, query);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  mode === 'image'
                    ? 'مثال: عسل سدر دوعني عبوة زجاجية'
                    : 'مثال: مراجعة عسل سدر يمني أصلي'
                }
                aria-label="عبارة البحث عن صورة أو فيديو"
                className="w-full min-h-[44px] pr-9 pl-3 rounded-xl border border-[#D1CEC5] text-sm text-[#121619] bg-white focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="min-h-[44px] px-4 rounded-xl bg-[#121619] text-white text-xs font-bold hover:bg-[#272D33] disabled:opacity-60 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>{loading ? 'جاري البحث...' : 'بحث'}</span>
            </button>
          </form>
        </div>

        {/* Results Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {loading && (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-[#4B5563]">
              <Loader2 className="w-7 h-7 animate-spin text-[#0E7C5B]" />
              <span className="text-sm font-semibold">
                {mode === 'image'
                  ? 'جاري البحث عن صور مناسبة للمنتج عبر Google...'
                  : 'جاري البحث عن فيديوهات مناسبة للمنتج عبر YouTube...'}
              </span>
            </div>
          )}

          {!loading && error && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs sm:text-sm text-amber-900 space-y-2.5">
              <p className="font-semibold">{error}</p>
              <div className="flex flex-wrap gap-2">
                {fallbackGoogleUrl && mode === 'image' && (
                  <a
                    href={fallbackGoogleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-white border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>فتح البحث في صور Google</span>
                  </a>
                )}
                {fallbackYoutubeUrl && mode === 'video' && (
                  <a
                    href={fallbackYoutubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-white border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>فتح البحث في YouTube</span>
                  </a>
                )}
              </div>
            </div>
          )}

          {!loading && !error && !hasSearched && (
            <div className="py-10 text-center text-sm text-[#4B5563]">
              اكتب اسم المنتج أعلاه ثم اضغط <strong>بحث</strong> لعرض النتائج الجاهزة للاختيار.
            </div>
          )}

          {/* Image Results */}
          {!loading && !error && hasSearched && mode === 'image' && (
            <>
              {images.length === 0 ? (
                <div className="py-8 text-center space-y-3">
                  <p className="text-sm text-[#4B5563]">
                    لم نجد روابط صور مباشرة مطابقة. جرّب عبارة أبسط أو افتح بحث Google لإيجاد الرابط.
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
                        className="rounded-xl border border-[#E2DFD7] bg-white overflow-hidden flex flex-col"
                      >
                        <div className="aspect-[4/3] bg-[#F7F6F2] relative overflow-hidden flex items-center justify-center">
                          {imgBroken ? (
                            <div className="p-2 text-center text-[11px] text-[#6B7280] space-y-1">
                              <ImageIcon className="w-6 h-6 mx-auto opacity-50" />
                              <div className="line-clamp-2">تعذرت المعاينة المباشرة</div>
                            </div>
                          ) : (
                            <img
                              src={item.imageUrl}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              onError={() =>
                                setFailedImages((prev) => ({ ...prev, [item.imageUrl]: true }))
                              }
                              className="w-full h-full object-cover"
                            />
                          )}
                          {!item.isDirectImage && (
                            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/65 text-white text-[10px]">
                              رابط صفحة
                            </span>
                          )}
                        </div>
                        <div className="p-2.5 flex-1 flex flex-col gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#121619] line-clamp-2 leading-snug">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-[#6B7280] truncate mt-0.5">
                              {item.domain}
                            </div>
                          </div>
                          <div className="mt-auto flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectImage?.(item.imageUrl);
                                onClose();
                              }}
                              className="flex-1 min-h-[38px] px-2 rounded-lg bg-[#0E7C5B] text-white text-[11px] font-bold hover:bg-[#0B6449] inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>اختيار الصورة</span>
                            </button>
                            {item.sourceUrl && (
                              <a
                                href={item.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="فتح المصدر"
                                className="min-w-[36px] min-h-[38px] rounded-lg border border-[#D1CEC5] flex items-center justify-center text-[#4B5563] hover:bg-[#FAF9F6]"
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

          {/* Video Results */}
          {!loading && !error && hasSearched && mode === 'video' && (
            <>
              {videos.length === 0 ? (
                <div className="py-8 text-center space-y-3">
                  <p className="text-sm text-[#4B5563]">
                    لم نجد فيديوهات YouTube مطابقة. جرّب عبارة أخرى أو افتح بحث YouTube مباشرة.
                  </p>
                  {fallbackYoutubeUrl && (
                    <a
                      href={fallbackYoutubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[#DC2626] text-white text-xs font-bold hover:bg-[#B91C1C]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>فتح في YouTube</span>
                    </a>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {videos.map((vid) => {
                    const isPreviewing = previewVideoId === vid.videoId;
                    return (
                      <div
                        key={vid.videoId}
                        className="rounded-xl border border-[#E2DFD7] bg-white overflow-hidden flex flex-col"
                      >
                        <div className="aspect-video bg-black relative overflow-hidden">
                          {isPreviewing ? (
                            <iframe
                              src={vid.embedUrl}
                              title={vid.title}
                              className="w-full h-full"
                              allowFullScreen
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            />
                          ) : (
                            <>
                              <img
                                src={vid.thumbnailUrl}
                                alt={vid.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => setPreviewVideoId(vid.videoId)}
                                aria-label={`معاينة ${vid.title}`}
                                className="absolute inset-0 bg-black/30 hover:bg-black/45 flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <span className="w-12 h-12 rounded-full bg-[#DC2626] text-white flex items-center justify-center shadow-lg">
                                  <Play className="w-5 h-5 fill-current" />
                                </span>
                              </button>
                            </>
                          )}
                        </div>
                        <div className="p-3 flex-1 flex flex-col gap-2">
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-[#121619] line-clamp-2 leading-snug">
                              {vid.title}
                            </div>
                            <div className="text-[11px] text-[#6B7280] truncate mt-0.5">
                              {vid.channel || 'YouTube'}
                            </div>
                          </div>
                          <div className="mt-auto flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectVideo?.(vid.watchUrl);
                                onClose();
                              }}
                              className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#0B6449] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                              <span>اختيار هذا الفيديو</span>
                            </button>
                            <a
                              href={vid.watchUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="فتح الفيديو في يوتيوب"
                              className="min-w-[40px] min-h-[40px] rounded-xl border border-[#D1CEC5] flex items-center justify-center text-[#4B5563] hover:bg-[#FAF9F6]"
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

          {/* Grounded Sources Footer */}
          {!loading && sources.length > 0 && (
            <div className="pt-3 border-t border-[#E2DFD7] space-y-2">
              <div className="text-[11px] font-bold text-[#4B5563]">مصادر البحث:</div>
              <div className="flex flex-wrap gap-1.5">
                {sources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-[11px] text-[#374151] hover:border-[#0E7C5B] max-w-[200px]"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">{src.domain}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Safe-Area Footer */}
        <div className="px-4 sm:px-5 py-2.5 border-t border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between gap-2 shrink-0 kanz-safe-bottom">
          <div className="flex items-center gap-2 flex-wrap">
            {fallbackGoogleUrl && (
              <a
                href={fallbackGoogleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-[#0E7C5B] hover:underline inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                <span>بحث صور Google</span>
              </a>
            )}
            {fallbackYoutubeUrl && (
              <a
                href={fallbackYoutubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-[#DC2626] hover:underline inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                <span>بحث فيديو YouTube</span>
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-3.5 rounded-xl border border-[#D1CEC5] bg-white text-xs font-bold text-[#374151] hover:bg-gray-50 cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
