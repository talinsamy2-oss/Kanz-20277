import React, { useState } from 'react';
import {
  Car,
  Sofa,
  Smartphone,
  Refrigerator,
  Sun,
  Package,
  MapPin,
  Plus,
  Building2,
  Truck,
  LayoutGrid,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { HarajCategory } from '../../types/platform';
import { HARAJ_CATEGORY_LABELS } from '../../utils/transportHarajEngine';
import type { AppSection } from '../TopNavbar';

interface HarajSidebarProps {
  categoryCounts: Record<HarajCategory, number>;
  totalActiveCount: number;
  selectedCategory: 'all' | HarajCategory;
  onSelectCategory: (category: 'all' | HarajCategory) => void;
  governorateCounts: Array<{ id: string; name: string; count: number }>;
  selectedGov: string;
  onSelectGov: (govName: string) => void;
  onAddListing: () => void;
  onNavigateSection?: (section: AppSection) => void;
  subscriptionFeeYer?: number;
  subscriptionDays?: number;
}

const CATEGORY_ICON_MAP: Record<HarajCategory, React.FC<{ className?: string }>> = {
  cars: Car,
  furniture: Sofa,
  electronics: Smartphone,
  appliances: Refrigerator,
  equipment: Sun,
  general: Package,
};

const CATEGORY_SHORT_LABELS: Record<HarajCategory, string> = {
  cars: 'سيارات',
  furniture: 'أثاث',
  electronics: 'إلكترونيات',
  appliances: 'أجهزة منزلية',
  equipment: 'طاقة ومعدات',
  general: 'متنوعة',
};

const ORDERED_CATEGORIES: HarajCategory[] = [
  'cars',
  'furniture',
  'electronics',
  'equipment',
  'appliances',
  'general',
];

export const HarajSidebar: React.FC<HarajSidebarProps> = ({
  categoryCounts,
  totalActiveCount,
  selectedCategory,
  onSelectCategory,
  governorateCounts,
  selectedGov,
  onSelectGov,
  onAddListing,
  onNavigateSection,
}) => {
  const [showAllGovs, setShowAllGovs] = useState(false);
  const displayedGovs = showAllGovs
    ? governorateCounts
    : governorateCounts.slice(0, 6);
  const hasMoreGovs = governorateCounts.length > 6;

  return (
    <section
      aria-label="أقسام ومناطق سوق الحراج"
      data-testid="haraj-compact-filters"
      className="w-full bg-white border border-[#E2DFD7] rounded-2xl p-2.5 sm:px-3.5 sm:py-2.5 space-y-2"
    >
      {/* Row 1: Haraj Categories (Single horizontal strip) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5B646D] pl-1 shrink-0">
          <LayoutGrid className="w-3.5 h-3.5 text-[#0E7C5B]" />
          <span>الأقسام</span>
        </span>
        <button
          type="button"
          aria-pressed={selectedCategory === 'all'}
          onClick={() => onSelectCategory('all')}
          className={`h-8 px-2.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            selectedCategory === 'all'
              ? 'bg-[#0E5B3A] border-[#0E5B3A] text-white'
              : 'bg-[#FAF9F5] border-[#ECEAE3] text-[#121619] hover:border-[#0E7C5B]/60'
          }`}
        >
          <span>الكل</span>
          <span className={`text-[10px] font-mono-num ${selectedCategory === 'all' ? 'text-white/80' : 'text-[#6B7280]'}`}>
            ({totalActiveCount})
          </span>
        </button>
        {ORDERED_CATEGORIES.map((cat) => {
          const Icon = CATEGORY_ICON_MAP[cat];
          const isActive = selectedCategory === cat;
          const count = categoryCounts[cat] || 0;
          return (
            <button
              key={cat}
              type="button"
              aria-pressed={isActive}
              aria-label={`${HARAJ_CATEGORY_LABELS[cat]} (${count})`}
              onClick={() => onSelectCategory(isActive ? 'all' : cat)}
              className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isActive
                  ? 'bg-[#0E5B3A] border-[#0E5B3A] text-white'
                  : 'bg-[#FAF9F5] border-[#ECEAE3] text-[#121619] hover:border-[#0E7C5B]/60 hover:bg-[#ECFDF5]/60'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#FDE68A]' : 'text-[#0E7C5B]'}`} />
              <span>{CATEGORY_SHORT_LABELS[cat]}</span>
              {count > 0 && (
                <span className={`text-[10px] font-mono-num ${isActive ? 'text-white/80' : 'text-[#6B7280]'}`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Row 2: Popular Regions + Quick Actions */}
      <div className="pt-1.5 border-t border-[#F0EDE6] flex items-center justify-between gap-2">
        <div className={`flex items-center gap-1.5 min-w-0 flex-1 ${showAllGovs ? 'flex-wrap' : 'overflow-x-auto no-scrollbar'}`}>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5B646D] pl-1 shrink-0">
            <MapPin className="w-3.5 h-3.5 text-[#0E7C5B]" />
            <span>المناطق</span>
          </span>
          {selectedGov !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectGov('all')}
              className="h-7 px-2 rounded-md border border-[#0E7C5B]/40 bg-[#ECFDF5] text-[#0E5B3A] text-[11px] font-bold shrink-0 cursor-pointer"
            >
              الكل
            </button>
          )}
          {displayedGovs.map((gov) => {
            const isActive = selectedGov === gov.name;
            return (
              <button
                key={gov.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelectGov(isActive ? 'all' : gov.name)}
                className={`h-7 px-2 rounded-md border text-[11px] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-[#ECFDF5] border-[#0E7C5B] text-[#0E5B3A] font-bold'
                    : 'bg-white border-[#ECEAE3] text-[#374151] hover:border-[#0E7C5B]/50'
                }`}
              >
                <span>{gov.name}</span>
                {gov.count > 0 && (
                  <span className="text-[10px] font-mono-num text-[#6B7280]">{gov.count}</span>
                )}
              </button>
            );
          })}
          {hasMoreGovs && (
            <button
              type="button"
              onClick={() => setShowAllGovs((v) => !v)}
              className="h-7 px-2 rounded-md text-[11px] font-semibold text-[#0E7C5B] hover:bg-[#ECFDF5] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{showAllGovs ? 'أقل' : `+${governorateCounts.length - 6}`}</span>
              {showAllGovs ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          )}
        </div>

        <div className="hidden md:flex items-center gap-1.5 shrink-0">
          {onNavigateSection && (
            <>
              <button
                type="button"
                onClick={() => onNavigateSection('real_estate')}
                className="h-7 px-2.5 rounded-lg border border-[#ECEAE3] bg-[#FAF9F5] hover:border-[#0E7C5B]/50 text-[11px] font-semibold text-[#121619] inline-flex items-center gap-1 cursor-pointer"
              >
                <Building2 className="w-3 h-3 text-[#0E7C5B]" />
                <span>العقارات</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('transport')}
                className="h-7 px-2.5 rounded-lg border border-[#ECEAE3] bg-[#FAF9F5] hover:border-[#0E7C5B]/50 text-[11px] font-semibold text-[#121619] inline-flex items-center gap-1 cursor-pointer"
              >
                <Truck className="w-3 h-3 text-[#0E7C5B]" />
                <span>طلب ناقل</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onAddListing}
            className="h-7 px-2.5 rounded-lg bg-[#0E5B3A] hover:bg-[#0B4A2F] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>أضف إعلان</span>
          </button>
        </div>
      </div>
    </section>
  );
};
