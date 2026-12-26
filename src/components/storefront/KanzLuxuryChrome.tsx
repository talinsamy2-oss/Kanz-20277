import React, { useEffect, useState } from 'react';
import { ShieldCheck, Truck } from 'lucide-react';

export const LUXURY_HERO_BANNER_IMG =
  '/src/assets/images/hero_luxury_yemen_banner_1798147540286.jpg';

export const KanzGoldEmblem: React.FC<{ className?: string }> = ({
  className = 'w-7 h-7',
}) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M20 2.5L24.5 10.2L33.2 8.8L31.8 17.5L38.5 20L31.8 22.5L33.2 31.2L24.5 29.8L20 37.5L15.5 29.8L6.8 31.2L8.2 22.5L1.5 20L8.2 17.5L6.8 8.8L15.5 10.2L20 2.5Z"
      stroke="#D4AF5A"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <rect
      x="11.5"
      y="11.5"
      width="17"
      height="17"
      rx="1.5"
      stroke="#D4AF5A"
      strokeWidth="1.4"
      transform="rotate(45 20 20)"
    />
    <circle cx="20" cy="20" r="3.4" stroke="#D4AF5A" strokeWidth="1.4" />
  </svg>
);

export interface LuxuryHeroSlide {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  image: string;
  imagePosition?: string;
  onAction: () => void;
}

interface LuxuryHeroCarouselProps {
  slides: LuxuryHeroSlide[];
  className?: string;
  intervalMs?: number;
}

export const LuxuryHeroCarousel: React.FC<LuxuryHeroCarouselProps> = ({
  slides,
  className = '',
  intervalMs = 6000,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const safeSlides = slides.length > 0 ? slides : [];
  const currentIndex = safeSlides.length > 0 ? activeIndex % safeSlides.length : 0;
  const activeSlide = safeSlides[currentIndex];
  const safeIntervalMs = Math.max(3000, Math.min(30000, intervalMs || 6000));

  useEffect(() => {
    if (paused || safeSlides.length <= 1) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % safeSlides.length);
    }, safeIntervalMs);
    return () => window.clearInterval(id);
  }, [paused, safeSlides.length, safeIntervalMs]);

  if (!activeSlide) return null;

  return (
    <section
      aria-label="العرض الرئيسي للمتجر"
      data-testid="luxury-hero-carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`space-y-2.5 ${className}`}
    >
      <div
        dir="rtl"
        className="kanz-hero-banner relative overflow-hidden rounded-2xl border border-[#E6DCCA] bg-[#F3ECE1] min-h-[168px] sm:min-h-[210px] lg:min-h-[238px] flex items-center"
      >
        {/* Background artwork positioned on left side (RTL end) with smooth theme blend */}
        <img
          src={activeSlide.image}
          alt={activeSlide.title}
          fetchPriority="high"
          decoding="async"
          referrerPolicy="no-referrer"
          className={`absolute inset-y-0 left-0 h-full w-[68%] sm:w-[62%] lg:w-[58%] object-cover ${
            activeSlide.imagePosition || 'object-left'
          } transition-opacity duration-300`}
        />
        <div
          aria-hidden="true"
          className="kanz-hero-fade absolute inset-0 pointer-events-none"
        />

        {/* Editorial copy on the right side (RTL start) */}
        <div className="relative z-10 w-full max-w-[74%] sm:max-w-[54%] px-4 sm:px-8 lg:px-10 py-4 sm:py-7 space-y-1.5 sm:space-y-3 text-right">
          <h1 className="text-[15px] sm:text-2xl lg:text-[30px] font-extrabold text-[#1C1917] leading-snug text-balance line-clamp-3 sm:line-clamp-none">
            {activeSlide.title}
          </h1>
          <p className="text-[11px] sm:text-sm lg:text-[15px] font-medium text-[#4A433A] leading-relaxed line-clamp-2">
            {activeSlide.subtitle}
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={activeSlide.onAction}
              className="min-h-[38px] sm:min-h-[42px] px-4 sm:px-6 rounded-xl bg-[#C8A24D] hover:bg-[#B89038] text-[#171614] text-xs sm:text-sm font-extrabold shadow-xs transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1C1917]"
            >
              {activeSlide.ctaLabel}
            </button>
          </div>
        </div>
      </div>

      {/* Pagination indicator dots with generous touch target */}
      {safeSlides.length > 1 && (
        <div
          className="flex items-center justify-center gap-0.5"
          role="tablist"
          aria-label="شرائح العرض الرئيسي"
        >
          {safeSlides.map((slide, idx) => {
            const isActive = idx === currentIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`عرض الشريحة ${idx + 1}: ${slide.title}`}
                onClick={() => setActiveIndex(idx)}
                className="min-w-[26px] min-h-[30px] flex items-center justify-center cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-[#C8A24D]"
              >
                <span
                  aria-hidden="true"
                  className={`block h-1.5 rounded-full transition-all ${
                    isActive
                      ? 'w-5 bg-[#1C1917]'
                      : 'w-1.5 bg-[#D5C9B4] hover:bg-[#A6977D]'
                  }`}
                />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};

export const StorefrontTrustStrip: React.FC<{ className?: string }> = ({
  className = '',
}) => (
  <section
    aria-label="ضمانات كنز اليمن"
    className={`rounded-2xl border border-[#E8DFCE] bg-[#FAF6EE] px-4 py-3.5 sm:py-4 ${className}`}
  >
    <div className="grid grid-cols-2 divide-x divide-x-reverse divide-[#E2D6BF] items-center">
      <div className="flex items-center justify-center gap-2 sm:gap-2.5 px-2 text-center">
        <Truck className="w-5 h-5 text-[#C8A24D] shrink-0" />
        <span className="text-xs sm:text-sm font-bold text-[#2D271E] whitespace-nowrap">
          شحن سريع وموثوق
        </span>
      </div>
      <div className="flex items-center justify-center gap-2 sm:gap-2.5 px-2 text-center">
        <ShieldCheck className="w-5 h-5 text-[#C8A24D] shrink-0" />
        <span className="text-xs sm:text-sm font-bold text-[#2D271E] whitespace-nowrap">
          ضمان الجودة والضمان المالي
        </span>
      </div>
    </div>
  </section>
);
