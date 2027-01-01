import React from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import type { PlatformSectionId } from '../../types/platform';
import {
  LATEST_PLATFORM_DEVELOPMENTS,
  type LogisticsHubSummary,
} from '../../utils/logisticsHubStats';
import { Portal3DVisual } from '../common/Portal3DVisual';

interface LatestDevelopmentsCardProps {
  summary: LogisticsHubSummary;
  onSelectAdminTab?: (tab: 'live_ops' | 'reconciliation' | 'finance' | 'catalog' | 'dev_notes') => void;
  onNavigateSection?: (section: PlatformSectionId) => void;
}

export const LatestDevelopmentsCard: React.FC<LatestDevelopmentsCardProps> = ({
  summary,
  onSelectAdminTab,
  onNavigateSection,
}) => {
  return (
    <section
      data-testid="admin-latest-developments-card"
      className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden"
    >
      {/* Split dark header with 3D fleet visual */}
      <div className="bg-[#121619] text-white p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-7 space-y-2.5">
          <div className="text-xs font-semibold text-[#D4A459]">
            مستجدات التطوير والربط التشغيلي · إصدار محدّث
          </div>
          <h2 className="text-lg sm:text-xl font-bold font-display">
            الأسطول واللوجستيات والمحاسبة — متصلة بالكامل في منصة واحدة
          </h2>
          <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
            تم تحديث بوابات السائق والتوصيل والنقل بواجهات مبسطة وصور ثلاثية الأبعاد متحركة، مع ربط عروض أسعار النقل والطلبات الحية والعهد النقدية مباشرة بهذه اللوحة.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-[#E2E8F0] font-mono-num tabular-nums">
            <span>
              المهام النشطة:{' '}
              <strong className="text-emerald-300">{summary.totalActiveJobsCount}</strong>
            </span>
            <span className="text-white/25">·</span>
            <span>
              كباتن متصلون:{' '}
              <strong className="text-white">{summary.onlineDriversCount}</strong>
            </span>
            <span className="text-white/25">·</span>
            <span>
              عروض نقل مفتوحة:{' '}
              <strong className="text-[#F0D78C]">{summary.pendingBidsCount}</strong>
            </span>
            <span className="text-white/25">·</span>
            <span>
              تنبيهات عهدة:{' '}
              <strong
                className={
                  summary.codBlockedDriversCount > 0
                    ? 'text-red-300'
                    : summary.codWarningDriversCount > 0
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                }
              >
                {summary.codBlockedDriversCount + summary.codWarningDriversCount}
              </strong>
            </span>
          </div>
        </div>

        <div className="lg:col-span-5">
          <Portal3DVisual
            asset="adminFleet"
            alt="منظومة الأسطول والتوصيل والنقل ثلاثية الأبعاد"
            aspectClassName="aspect-[16/9]"
            darkSurface
            floatVariant="primary"
            showFloorGlow
          />
        </div>
      </div>

      {/* Connected Modules Grid */}
      <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {LATEST_PLATFORM_DEVELOPMENTS.map((item, idx) => {
          const canNavigate = Boolean(
            (item.targetAdminTab && onSelectAdminTab) ||
              (item.targetSection && onNavigateSection)
          );
          const handleOpen = () => {
            if (item.targetAdminTab && onSelectAdminTab) {
              onSelectAdminTab(item.targetAdminTab);
            } else if (item.targetSection && onNavigateSection) {
              onNavigateSection(item.targetSection);
            }
          };

          return (
            <div
              key={item.id}
              className="bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl p-3.5 flex flex-col gap-3"
            >
              <div className="flex items-start gap-3">
                <div className="w-20 shrink-0">
                  <Portal3DVisual
                    asset={item.visualKey}
                    alt={item.titleAr}
                    aspectClassName="aspect-[4/3]"
                    floatVariant={idx % 2 === 0 ? 'primary' : 'alt'}
                    darkSurface={
                      item.visualKey === 'driverHero' ||
                      item.visualKey === 'adminFleet'
                    }
                    interactiveTilt={false}
                    showFloorGlow={false}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0E7C5B]">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.categoryAr}</span>
                  </div>
                  <h3 className="text-xs sm:text-sm font-bold text-[#121619] leading-snug">
                    {item.titleAr}
                  </h3>
                </div>
              </div>

              <p className="text-[11px] sm:text-xs text-[#4B5563] leading-relaxed flex-1">
                {item.summaryAr}
              </p>

              {canNavigate && (
                <button
                  type="button"
                  onClick={handleOpen}
                  className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-white border border-[#D1CEC5] hover:border-[#0E7C5B] hover:text-[#0E7C5B] text-xs font-bold text-[#121619] transition-colors cursor-pointer"
                >
                  <span>{item.actionLabelAr}</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
