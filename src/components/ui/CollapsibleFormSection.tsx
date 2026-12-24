import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface CollapsibleFormSectionProps {
  title: string;
  summary?: string;
  badge?: string;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: (nextOpen: boolean) => void;
  children: React.ReactNode;
  className?: string;
}

export const CollapsibleFormSection: React.FC<CollapsibleFormSectionProps> = ({
  title,
  summary,
  badge,
  icon,
  defaultOpen = false,
  open,
  onToggle,
  children,
  className = '',
}) => {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = typeof open === 'boolean';
  const isOpen = isControlled ? open : internalOpen;

  const handleToggle = () => {
    const next = !isOpen;
    if (!isControlled) {
      setInternalOpen(next);
    }
    onToggle?.(next);
  };

  return (
    <div
      className={`rounded-xl border border-[#E2DFD7] dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900/60 overflow-hidden transition-colors ${className}`}
    >
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-right hover:bg-[#F1EFE9] dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {icon && (
            <span className="text-[#0E7C5B] dark:text-emerald-400 shrink-0">
              {icon}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-[#121619] dark:text-slate-100">
                {title}
              </span>
              {badge && (
                <span className="text-[11px] font-semibold text-[#0E7C5B] dark:text-emerald-400 bg-[#0E7C5B]/10 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded-md">
                  {badge}
                </span>
              )}
            </div>
            {summary && !isOpen && (
              <p className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate mt-0.5">
                {summary}
              </p>
            )}
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[#6B7280] dark:text-slate-400 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[#E2DFD7] dark:border-slate-700 bg-white/70 dark:bg-slate-900/40 space-y-3">
          {children}
        </div>
      )}
    </div>
  );
};
