import React, { useMemo } from 'react';
import { ArrowLeft, HelpCircle, X } from 'lucide-react';
import type { PlatformSectionId, PlatformUser } from '../../types/platform';
import {
  getRelatedSectionGuides,
  resolveSectionGuideForUser,
  type GuideTabId,
} from '../../utils/roleGuideEngine';

interface ContextualGuideStripProps {
  activeSection: PlatformSectionId;
  currentUser: PlatformUser | null;
  hasBusinessAccess?: boolean;
  isDismissed: boolean;
  onDismiss: () => void;
  onOpenGuide: (tab: GuideTabId) => void;
  onNavigateSection: (section: PlatformSectionId) => void;
}

export const ContextualGuideStrip: React.FC<ContextualGuideStripProps> = React.memo(
  ({
    activeSection,
    currentUser,
    hasBusinessAccess = false,
    isDismissed,
    onDismiss,
    onOpenGuide,
    onNavigateSection,
  }) => {
    const guide = useMemo(
      () => resolveSectionGuideForUser(activeSection, currentUser, hasBusinessAccess),
      [activeSection, currentUser, hasBusinessAccess]
    );
    const related = useMemo(
      () =>
        getRelatedSectionGuides(activeSection, currentUser, hasBusinessAccess, false).slice(
          0,
          2
        ),
      [activeSection, currentUser, hasBusinessAccess]
    );

    if (isDismissed) return null;

    return (
      <div
        data-testid="contextual-guide-strip"
        className="max-w-[1440px] mx-auto px-3 sm:px-6 pt-3"
      >
        <div className="flex items-center justify-between gap-2 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl border border-[#E2DFD7] dark:border-stone-800 bg-white/95 dark:bg-stone-900/90 text-xs text-[#374151] dark:text-stone-300">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <span className="font-bold text-[#121619] dark:text-stone-100 whitespace-nowrap shrink-0">
              {guide.shortTitleAr}
            </span>
            <span aria-hidden="true" className="text-[#9CA3AF] dark:text-stone-500 shrink-0">
              ·
            </span>
            <p className="text-[#4B5563] dark:text-stone-300 leading-snug truncate">
              {guide.summaryAr}
            </p>
          </div>

          <div className="flex items-center justify-end gap-1 sm:gap-2 shrink-0">
            {related.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => onNavigateSection(rel.id)}
                className="hidden sm:inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-[#4B5563] dark:text-stone-300 hover:text-[#0E7C5B] dark:hover:text-emerald-400 hover:bg-[#FAF9F6] dark:hover:bg-stone-800 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B]"
              >
                <span>{rel.shortTitleAr}</span>
                <ArrowLeft className="w-3 h-3" />
              </button>
            ))}

            <button
              type="button"
              data-testid="contextual-open-guide-btn"
              onClick={() => onOpenGuide('current')}
              className="inline-flex items-center gap-1 min-h-[32px] sm:min-h-[34px] px-2.5 sm:px-3 rounded-lg bg-[#0E7C5B]/10 dark:bg-emerald-500/15 text-[#0E7C5B] dark:text-emerald-300 hover:bg-[#0E7C5B]/15 dark:hover:bg-emerald-500/25 font-semibold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B]"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">دليل</span>
              <span className="hidden sm:inline">دليل الاستخدام</span>
            </button>

            <button
              type="button"
              data-testid="contextual-dismiss-guide-btn"
              onClick={onDismiss}
              aria-label="إخفاء شريط الإرشاد لهذا القسم"
              title="إخفاء لهذا القسم"
              className="p-1.5 min-h-[32px] min-w-[32px] sm:min-h-[34px] sm:min-w-[34px] flex items-center justify-center rounded-lg text-[#6B7280] dark:text-stone-400 hover:text-[#121619] dark:hover:text-stone-100 hover:bg-[#F1EFE9] dark:hover:bg-stone-800 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }
);
