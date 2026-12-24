import React, { useEffect, useState } from 'react';
import { ExternalLink, Loader2, Play, RotateCcw, Video } from 'lucide-react';
import {
  getSocialPlatformMeta,
  parseSocialVideoUrl,
} from '../../utils/mediaSearchHelpers';
import type { ResolvedSocialVideo } from '../../utils/socialVideoResolverHelpers';

export interface SocialVideoPlayerProps {
  url: string;
  title?: string;
  autoPlay?: boolean;
  className?: string;
  iframeClassName?: string;
  compact?: boolean;
  showPlatformBar?: boolean;
}

type PlaybackStage =
  | 'loading'
  | 'direct'
  | 'proxy'
  | 'embed'
  | 'external';

function decorateEmbedUrl(embedUrl: string, platform: string, autoPlay: boolean): string {
  try {
    const u = new URL(embedUrl);
    if (platform === 'youtube') {
      if (!u.searchParams.has('rel')) u.searchParams.set('rel', '0');
      if (!u.searchParams.has('modestbranding')) u.searchParams.set('modestbranding', '1');
      if (!u.searchParams.has('playsinline')) u.searchParams.set('playsinline', '1');
      if (autoPlay && !u.searchParams.has('autoplay')) u.searchParams.set('autoplay', '1');
    } else if (platform === 'vimeo' || platform === 'dailymotion') {
      if (autoPlay && !u.searchParams.has('autoplay')) u.searchParams.set('autoplay', '1');
    } else if (platform === 'facebook') {
      if (autoPlay && !u.searchParams.has('autoplay')) u.searchParams.set('autoplay', 'true');
    }
    return u.toString();
  } catch {
    return embedUrl;
  }
}

/**
 * Inline-first video player for direct video files and all major social media platforms.
 * Automatically resolves TikTok, Facebook, X/Twitter, Reddit, Telegram, Instagram, Snapchat,
 * Pinterest, LinkedIn, Threads, and Kwai links into direct playable video streams (with Range
 * streaming proxy fallback) so videos play directly inside the app without redirecting away.
 */
export const SocialVideoPlayer: React.FC<SocialVideoPlayerProps> = ({
  url,
  title = 'فيديو توضيحي',
  autoPlay = false,
  className = '',
  iframeClassName = 'w-full h-full border-0',
  compact = false,
  showPlatformBar = false,
}) => {
  const parsed = parseSocialVideoUrl(url);
  const immediateIframe =
    parsed &&
    (parsed.platform === 'youtube' ||
      parsed.platform === 'vimeo' ||
      parsed.platform === 'dailymotion');
  const shouldResolve = Boolean(parsed && !parsed.isDirectVideo && !immediateIframe);

  const [resolved, setResolved] = useState<ResolvedSocialVideo | null>(null);
  const [stage, setStage] = useState<PlaybackStage>(() => {
    if (!parsed) return 'external';
    if (parsed.isDirectVideo) return 'direct';
    if (immediateIframe && parsed.embedUrl) return 'embed';
    return 'loading';
  });
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!parsed) {
      setResolved(null);
      setStage('external');
      return;
    }
    if (parsed.isDirectVideo) {
      setResolved(null);
      setStage('direct');
      return;
    }
    if (immediateIframe && parsed.embedUrl) {
      setResolved(null);
      setStage('embed');
      return;
    }

    const controller = new AbortController();
    setStage('loading');
    setResolved(null);

    fetch(`/api/media/resolve-video?url=${encodeURIComponent(parsed.watchUrl)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('resolve_failed');
        return (await res.json()) as ResolvedSocialVideo;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setResolved(data);
        if (data.directVideoUrl) {
          setStage('direct');
        } else if (data.embedUrl || parsed.embedUrl) {
          setStage('embed');
        } else {
          setStage('external');
        }
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        if (parsed.embedUrl) {
          setStage('embed');
        } else {
          setStage('external');
        }
      });

    return () => controller.abort();
  }, [parsed?.watchUrl, parsed?.isDirectVideo, immediateIframe, retryCount]);

  if (!parsed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-slate-900 text-slate-200 p-4 text-center rounded-xl ${className}`}
      >
        <Video className="w-7 h-7 text-slate-400" />
        <p className="text-xs font-semibold">
          رابط الفيديو غير صالح أو غير آمن (يجب أن يبدأ بـ https://)
        </p>
      </div>
    );
  }

  const meta = getSocialPlatformMeta(parsed.platform);
  const activeEmbedUrl = resolved?.embedUrl || parsed.embedUrl;
  const activeDirectSrc = parsed.isDirectVideo
    ? parsed.watchUrl
    : stage === 'proxy'
      ? resolved?.streamProxyUrl
      : resolved?.directVideoUrl;

  // Loading state while extracting direct inline stream
  if (shouldResolve && stage === 'loading') {
    return (
      <div
        data-testid="social-video-loading"
        className={`w-full h-full bg-gradient-to-br ${meta.surfaceClass} text-white flex flex-col items-center justify-center gap-2.5 p-4 text-center ${className}`}
      >
        <Loader2 className="w-7 h-7 animate-spin text-white/90" />
        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${meta.badgeClass}`}>
          {meta.shortLabel}
        </span>
        <p className="text-[11px] font-semibold text-white/85">
          جاري تشغيل الفيديو مباشرة داخل المشغل...
        </p>
      </div>
    );
  }

  // Priority 1: Native HTML5 <video> direct playback (with automatic stream proxy fallback)
  if ((stage === 'direct' || stage === 'proxy') && activeDirectSrc) {
    return (
      <div
        data-testid="social-video-direct-player"
        className={`w-full h-full bg-black flex flex-col overflow-hidden ${className}`}
      >
        <div className="flex-1 min-h-0 flex items-center justify-center bg-black">
          <video
            key={activeDirectSrc}
            src={activeDirectSrc}
            poster={resolved?.posterUrl || parsed.thumbnailUrl || undefined}
            controls
            autoPlay={autoPlay}
            playsInline
            preload="metadata"
            onError={() => {
              if (!parsed.isDirectVideo && stage === 'direct' && resolved?.streamProxyUrl) {
                setStage('proxy');
              } else if (activeEmbedUrl) {
                setStage('embed');
              } else {
                setStage('external');
              }
            }}
            className="w-full h-full max-h-[75vh] object-contain bg-black"
          />
        </div>
        {showPlatformBar && !parsed.isDirectVideo && (
          <div className="px-2.5 py-1 bg-slate-950 border-t border-white/10 flex items-center justify-between gap-2 shrink-0">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold ${meta.badgeClass}`}
            >
              {meta.shortLabel} · مباشر
            </span>
            <span className="text-[10px] text-emerald-400 font-semibold">
              يعمل داخل المشغل
            </span>
          </div>
        )}
      </div>
    );
  }

  // Priority 2: Embedded player iframe (YouTube, Vimeo, Dailymotion, Telegram, Snapchat, Pinterest, LinkedIn, fallback TikTok/FB)
  if (stage === 'embed' && activeEmbedUrl) {
    const decorated = decorateEmbedUrl(activeEmbedUrl, parsed.platform, autoPlay);
    return (
      <div
        data-testid="social-video-embed-player"
        className={`flex flex-col w-full h-full bg-black overflow-hidden ${className}`}
      >
        <div className="flex-1 min-h-0 relative bg-black">
          <iframe
            src={decorated}
            title={resolved?.title || title}
            className={iframeClassName}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
      </div>
    );
  }

  // Priority 3: Honest last-resort fallback if upstream blocks BOTH direct streaming and embedding (e.g. private/deleted post)
  return (
    <div
      data-testid="social-video-fallback"
      className={`relative w-full h-full bg-gradient-to-br ${meta.surfaceClass} text-white flex flex-col items-center justify-center text-center gap-3 overflow-hidden ${
        compact ? 'p-3' : 'p-6'
      } ${className}`}
    >
      {(resolved?.posterUrl || parsed.thumbnailUrl) && (
        <img
          src={resolved?.posterUrl || parsed.thumbnailUrl}
          alt={resolved?.title || title}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none"
        />
      )}
      <div className="relative z-10 flex flex-col items-center gap-2.5">
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold shadow-sm ${meta.badgeClass}`}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>{meta.shortLabel}</span>
        </span>
        <p className={`${compact ? 'text-[11px]' : 'text-xs sm:text-sm'} font-bold max-w-xs line-clamp-2`}>
          تعذر بث هذا الفيديو مباشرة (قد يكون خاصاً أو محمياً من المنصة)
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setRetryCount((c) => c + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة المحاولة</span>
          </button>
          <a
            href={resolved?.watchUrl || parsed.watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#111827] hover:bg-slate-100 text-[11px] font-bold shadow-md"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>فتح في {meta.shortLabel}</span>
          </a>
        </div>
      </div>
    </div>
  );
};
