import React, { useMemo, useState } from 'react';
import { BellRing, Check, Image as ImageIcon } from 'lucide-react';
import { sanitizeSafeMediaUrl } from '../../utils/siteContentEngine';
import {
  buildSimilarFollowKey,
  buildSimilarHashtag,
  loadFollowedSimilarKeys,
  toggleFollowedSimilarKey,
  type SimilarOfferCardItem,
  type SimilarOfferScope,
} from '../../utils/similarOffers';
import { notifySystem } from '../../utils/systemNotifications';

export interface SimilarOffersSectionProps {
  scope: SimilarOfferScope;
  heading: string;
  categoryKey?: string;
  categoryLabel?: string;
  governorate?: string;
  items: SimilarOfferCardItem[];
  fallbackImage?: string;
  onSelectItem: (id: string) => void;
  onHashtagClick?: () => void;
  className?: string;
}

const SimilarThumb: React.FC<{
  src?: string;
  alt: string;
  fallbackImage?: string;
}> = ({ src, alt, fallbackImage }) => {
  const [failed, setFailed] = useState(false);
  const safeUrl = useMemo(
    () => sanitizeSafeMediaUrl(src || '', fallbackImage || ''),
    [src, fallbackImage]
  );

  if (!safeUrl || failed) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#F3F2EE] dark:bg-stone-800 text-[#9CA3AF]">
        <ImageIcon className="w-7 h-7" />
      </div>
    );
  }

  return (
    <img
      src={safeUrl}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
    />
  );
};

export const SimilarOffersSection: React.FC<SimilarOffersSectionProps> = ({
  scope,
  heading,
  categoryKey,
  categoryLabel,
  governorate,
  items,
  fallbackImage,
  onSelectItem,
  onHashtagClick,
  className = '',
}) => {
  const [followedKeys, setFollowedKeys] = useState<string[]>(() => loadFollowedSimilarKeys());

  const followKey = useMemo(
    () => buildSimilarFollowKey(scope, categoryKey || categoryLabel, governorate),
    [scope, categoryKey, categoryLabel, governorate]
  );
  const isFollowing = followedKeys.includes(followKey);
  const hashtagText = useMemo(
    () => buildSimilarHashtag(categoryLabel, governorate),
    [categoryLabel, governorate]
  );

  if (!items || items.length === 0) return null;

  const handleToggleFollow = () => {
    const result = toggleFollowedSimilarKey(followedKeys, followKey);
    setFollowedKeys(result.next);
    notifySystem(
      result.followed
        ? `تم تفعيل متابعة العروض المشابهة ضمن #${hashtagText}.`
        : `تم إلغاء متابعة العروض المشابهة ضمن #${hashtagText}.`,
      result.followed ? 'success' : 'info'
    );
  };

  return (
    <section
      aria-label={heading}
      data-testid="similar-offers-section"
      className={`pt-4 border-t border-[#E2DFD7] dark:border-stone-800 space-y-3.5 ${className}`}
    >
      {/* Full-width outlined "Follow similar offers" button matching reference layout */}
      <button
        type="button"
        onClick={handleToggleFollow}
        aria-pressed={isFollowing}
        data-testid="follow-similar-offers-btn"
        className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl border-2 text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
          isFollowing
            ? 'bg-[#0E7C5B]/10 border-[#0E7C5B] text-[#0E7C5B] dark:text-emerald-300'
            : 'bg-white dark:bg-stone-900 border-[#0E7C5B] text-[#0E7C5B] dark:text-emerald-400 hover:bg-[#0E7C5B]/5'
        }`}
      >
        {isFollowing ? (
          <Check className="w-4 h-4 shrink-0" />
        ) : (
          <BellRing className="w-4 h-4 shrink-0" />
        )}
        <span>{isFollowing ? 'تتم متابعة العروض المشابهة' : 'متابعة العروض المشابهة'}</span>
      </button>

      {/* Header row: Title on the right, #hashtag pill on the left */}
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm sm:text-base font-extrabold text-[#121619] dark:text-stone-100 shrink-0">
          {heading}
        </h3>
        {onHashtagClick ? (
          <button
            type="button"
            onClick={onHashtagClick}
            className="px-2.5 py-1 rounded-full bg-[#F3F2EE] dark:bg-stone-800 text-[#4B5563] dark:text-stone-300 hover:text-[#0E7C5B] text-xs font-semibold truncate max-w-[65%] cursor-pointer"
          >
            #{hashtagText}
          </button>
        ) : (
          <span className="px-2.5 py-1 rounded-full bg-[#F3F2EE] dark:bg-stone-800 text-[#4B5563] dark:text-stone-300 text-xs font-semibold truncate max-w-[65%]">
            #{hashtagText}
          </span>
        )}
      </div>

      {/* 3-column square thumbnail grid with single-line truncated title */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectItem(item.id)}
            className="group text-center focus:outline-hidden cursor-pointer min-w-0"
          >
            <div className="aspect-square w-full overflow-hidden rounded-xl border border-[#E2DFD7] dark:border-stone-700 bg-[#F7F6F2] dark:bg-stone-800">
              <SimilarThumb
                src={item.image}
                alt={item.title}
                fallbackImage={fallbackImage}
              />
            </div>
            <div className="mt-1.5 text-[12px] sm:text-[13px] font-bold text-[#0E7C5B] dark:text-emerald-400 truncate group-hover:underline">
              {item.title}
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};
