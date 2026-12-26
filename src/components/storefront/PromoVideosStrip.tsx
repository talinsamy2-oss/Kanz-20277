import React, { useEffect, useState } from 'react';
import { Check, Clock, Copy, Play, X } from 'lucide-react';
import type {
  FlashOfferBannerConfig,
  PromoBannerTargetSection,
  PromoVideoReel,
} from '../../types/platform';
import { extractYouTubeEmbedUrl } from '../../utils/siteContentEngine';

interface FlashOfferCountdownStripProps {
  banner?: FlashOfferBannerConfig;
  onAction?: (target: PromoBannerTargetSection) => void;
}

function formatRemaining(targetIso: string | undefined, nowMs: number): string | null {
  if (!targetIso) return null;
  const endMs = new Date(targetIso).getTime();
  if (!Number.isFinite(endMs) || endMs <= nowMs) return null;
  const diffSec = Math.floor((endMs - nowMs) / 1000);
  const days = Math.floor(diffSec / 86400);
  const hrs = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return days > 0 ? `${days}ي ${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export const FlashOfferCountdownStrip: React.FC<FlashOfferCountdownStripProps> = ({
  banner,
  onAction,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!banner?.enabled || !banner.expiresAt) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [banner?.enabled, banner?.expiresAt]);

  if (!banner?.enabled) return null;
  const remaining = formatRemaining(banner.expiresAt, nowMs);
  if (banner.expiresAt && !remaining) return null;

  const toneClasses =
    banner.tone === 'emerald'
      ? 'bg-[#044732] text-white border-[#0E7C5B]'
      : banner.tone === 'dark'
        ? 'bg-[#121619] text-white border-[#2E363C]'
        : 'bg-[#FFF8E8] text-[#121619] border-[#E7C983]';

  return (
    <section
      dir="rtl"
      data-testid="flash-offer-countdown-strip"
      className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${toneClasses}`}
    >
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-black">{banner.badgeText}</span>
          {remaining && (
            <span className="inline-flex items-center gap-1 font-mono font-bold tabular-nums opacity-90">
              <Clock className="w-3.5 h-3.5" />
              <span>{remaining}</span>
            </span>
          )}
        </div>
        <div className="text-sm font-extrabold">{banner.title}</div>
        {banner.subtitle && <p className="text-xs opacity-85">{banner.subtitle}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {banner.couponCode && (
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(banner.couponCode || '');
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1800);
            }}
            className="min-h-[38px] px-3 rounded-xl bg-white/95 text-[#0E7C5B] border border-[#0E7C5B]/25 text-xs font-mono font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'تم النسخ' : banner.couponCode}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onAction?.(banner.targetSection)}
          className="min-h-[38px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer"
        >
          {banner.ctaLabel}
        </button>
      </div>
    </section>
  );
};

interface PromoVideosStripProps {
  videos: PromoVideoReel[];
  onNavigateSection?: (target: PromoBannerTargetSection) => void;
}

export const PromoVideosStrip: React.FC<PromoVideosStripProps> = ({
  videos,
  onNavigateSection,
}) => {
  const [activeVideo, setActiveVideo] = useState<PromoVideoReel | null>(null);

  if (!videos || videos.length === 0) return null;

  const embedUrl = activeVideo ? extractYouTubeEmbedUrl(activeVideo.videoUrl) : null;

  return (
    <section dir="rtl" data-testid="promo-videos-strip" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-[#121619]">فيديوهات وعروض مرئية</h2>
        <span className="text-xs font-bold text-[#4B5563] tabular-nums">{videos.length} فيديو</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {videos.map((video) => (
          <button
            key={video.id}
            type="button"
            onClick={() => setActiveVideo(video)}
            className="group text-right bg-white border border-[#E2DFD7] hover:border-[#0E7C5B] rounded-2xl overflow-hidden cursor-pointer transition-colors"
          >
            <div className="relative aspect-[16/9] bg-[#121619] flex items-center justify-center overflow-hidden">
              {video.thumbnailUrl ? (
                <img
                  src={video.thumbnailUrl}
                  alt={video.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#044732] to-[#121619]" />
              )}
              <div className="w-12 h-12 rounded-full bg-white/95 text-[#0E7C5B] flex items-center justify-center shadow-lg absolute">
                <Play className="w-5 h-5 mr-0.5" />
              </div>
              {video.badgeText && (
                <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-[#121619]/85 text-white text-[11px] font-bold">
                  {video.badgeText}
                </span>
              )}
            </div>
            <div className="p-3 space-y-0.5">
              <div className="text-xs font-extrabold text-[#121619] line-clamp-1">
                {video.title}
              </div>
              {video.description && (
                <p className="text-[11px] text-[#4B5563] line-clamp-2">{video.description}</p>
              )}
            </div>
          </button>
        ))}
      </div>

      {activeVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeVideo.title}
          className="fixed inset-0 z-[70] bg-black/75 flex items-center justify-center p-4"
          onClick={() => setActiveVideo(null)}
        >
          <div
            className="w-full max-w-2xl bg-[#121619] rounded-2xl overflow-hidden border border-white/15"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 flex items-center justify-between gap-2 text-white border-b border-white/10">
              <div className="text-sm font-extrabold truncate">{activeVideo.title}</div>
              <button
                type="button"
                onClick={() => setActiveVideo(null)}
                aria-label="إغلاق الفيديو"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="aspect-video bg-black">
              {embedUrl ? (
                <iframe
                  src={embedUrl}
                  title={activeVideo.title}
                  className="w-full h-full border-0"
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video
                  src={activeVideo.videoUrl}
                  poster={activeVideo.thumbnailUrl}
                  controls
                  autoPlay
                  className="w-full h-full"
                />
              )}
            </div>
            {activeVideo.targetSection && onNavigateSection && (
              <div className="p-3 flex justify-end border-t border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    const sec = activeVideo.targetSection as PromoBannerTargetSection;
                    setActiveVideo(null);
                    onNavigateSection(sec);
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold cursor-pointer"
                >
                  افتح القسم المرتبط
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
