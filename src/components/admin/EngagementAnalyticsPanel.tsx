import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Eye,
  Flame,
  Heart,
  RefreshCw,
  Search,
  Trophy,
  Users,
} from 'lucide-react';
import type { FunnelStep } from '../../utils/engagementEngine';

interface EngagementAnalyticsPayload {
  ok: boolean;
  days: number;
  totalEvents: number;
  guestVisits: number;
  memberVisits: number;
  conversions: number;
  funnel: FunnelStep[];
  topSearches: Array<{ query: string; count: number }>;
  zeroResultSearches: Array<{ query: string; count: number }>;
  topStories: Array<{
    id: string;
    authorName: string;
    caption: string;
    viewsCount: number;
    likesCount: number;
    active: boolean;
  }>;
  activeDeals: Array<{
    id: string;
    title: string;
    storeName: string;
    originalPrice: number;
    dealPrice: number;
    allocatedQty: number;
    claimedQty: number;
    active: boolean;
  }>;
  totals: {
    favorites: number;
    follows: number;
    savedSearches: number;
    missionsCompleted: number;
    notificationsSent: number;
  };
}

interface EngagementAnalyticsPanelProps {
  authToken?: string | null;
}

export const EngagementAnalyticsPanel: React.FC<EngagementAnalyticsPanelProps> = ({ authToken }) => {
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const [data, setData] = useState<EngagementAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = async (rangeDays: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/analytics/engagement?days=${rangeDays}`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
        credentials: 'include',
      });
      if (!res.ok) throw new Error('تعذر جلب بيانات تحليلات التفاعل.');
      const payload = (await res.json()) as EngagementAnalyticsPayload;
      setData(payload);
    } catch {
      setError('تعذر تحميل تحليلات التفاعل حالياً.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalytics(days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, authToken]);

  const maxFunnel = Math.max(1, ...(data?.funnel.map((s) => s.count) || [1]));

  return (
    <div dir="rtl" className="space-y-5" data-testid="admin-engagement-analytics-panel">
      {/* Header & Range Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-amber-700 dark:text-amber-400" />
            <span>تحليلات التفاعل وقمع التحويل</span>
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            قراءة مباشرة من قاعدة البيانات السحابية · بدون بيانات تجريبية
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-100 dark:bg-stone-800">
            {([1, 7, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`min-h-[38px] px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  days === d
                    ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-sm'
                    : 'text-stone-500 hover:text-stone-900'
                }`}
              >
                {d === 1 ? 'اليوم' : `${d} أيام`}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void loadAnalytics(days)}
            aria-label="تحديث تحليلات التفاعل"
            className="min-h-[42px] min-w-[42px] rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 flex items-center justify-center hover:bg-stone-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>زيارات الضيوف / الأعضاء</span>
            <Users className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-2 text-xl font-extrabold tabular-nums text-stone-900 dark:text-stone-100">
            {data?.guestVisits ?? 0} / {data?.memberVisits ?? 0}
          </div>
          <div className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
            تحوّل ضيف → عضو: {data?.conversions ?? 0}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>إجمالي الأحداث المسجلة</span>
            <Activity className="w-4 h-4 text-amber-700" />
          </div>
          <div className="mt-2 text-xl font-extrabold tabular-nums text-stone-900 dark:text-stone-100">
            {data?.totalEvents ?? 0}
          </div>
          <div className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
            خلال آخر {days} {days === 1 ? 'يوم' : 'أيام'}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>المفضلة والمتابعات</span>
            <Heart className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 text-xl font-extrabold tabular-nums text-stone-900 dark:text-stone-100">
            {data?.totals.favorites ?? 0} · {data?.totals.follows ?? 0}
          </div>
          <div className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
            بحث محفوظ: {data?.totals.savedSearches ?? 0}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>مهام مكتملة وإشعارات</span>
            <Trophy className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-2 text-xl font-extrabold tabular-nums text-stone-900 dark:text-stone-100">
            {data?.totals.missionsCompleted ?? 0}
          </div>
          <div className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
            إشعارات محفوظة: {data?.totals.notificationsSent ?? 0}
          </div>
        </div>
      </div>

      {/* Funnel Visualization */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3.5">
        <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">قمع التفاعل والتحويل</h3>
        <div className="space-y-3">
          {(data?.funnel || []).map((step) => {
            const width = Math.max(4, Math.round((step.count / maxFunnel) * 100));
            return (
              <div key={step.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-stone-800 dark:text-stone-200">{step.labelAr}</span>
                  <span className="tabular-nums text-stone-500">
                    <strong className="text-stone-900 dark:text-stone-100">{step.count}</strong> · {step.conversionFromPrevPercent}%
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-700 dark:bg-amber-500 transition-all duration-300"
                    style={{ width: `${step.count > 0 ? width : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom 2-Column Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top Searches & Zero-Result Demand */}
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Search className="w-4 h-4 text-amber-700" />
            <span>أكثر عبارات البحث طلباً</span>
          </h3>
          {(data?.topSearches.length || 0) === 0 ? (
            <p className="text-xs text-stone-500">لا توجد عمليات بحث مسجلة في هذه الفترة.</p>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {data?.topSearches.map((s) => (
                <div key={s.query} className="py-2 flex items-center justify-between text-xs">
                  <span className="font-medium truncate">{s.query}</span>
                  <span className="font-bold tabular-nums">{s.count}</span>
                </div>
              ))}
            </div>
          )}

          {(data?.zeroResultSearches.length || 0) > 0 && (
            <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-1.5">
              <div className="text-xs font-bold text-rose-700 dark:text-rose-400">
                فرص مفقودة (بحث بدون نتائج)
              </div>
              {data?.zeroResultSearches.map((s) => (
                <div key={s.query} className="flex items-center justify-between text-xs text-stone-600 dark:text-stone-400">
                  <span>{s.query}</span>
                  <span className="tabular-nums font-semibold">{s.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Stories & Flash Deals */}
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
          <div className="space-y-2">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Eye className="w-4 h-4 text-sky-600" />
              <span>أكثر القصص تفاعلاً</span>
            </h3>
            {(data?.topStories.length || 0) === 0 ? (
              <p className="text-xs text-stone-500">لا توجد قصص بعد.</p>
            ) : (
              data?.topStories.slice(0, 4).map((st) => (
                <div key={st.id} className="flex items-center justify-between gap-3 text-xs py-1">
                  <span className="font-medium truncate">{st.authorName}</span>
                  <span className="text-stone-500 tabular-nums shrink-0">
                    {st.viewsCount} مشاهدة · {st.likesCount} إعجاب
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-2">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-700" />
              <span>أداء عروض الفلاش</span>
            </h3>
            {(data?.activeDeals.length || 0) === 0 ? (
              <p className="text-xs text-stone-500">لا توجد عروض فلاش حالياً.</p>
            ) : (
              data?.activeDeals.slice(0, 4).map((deal) => (
                <div key={deal.id} className="flex items-center justify-between gap-3 text-xs py-1">
                  <span className="font-medium truncate">{deal.title}</span>
                  <span className="text-stone-500 tabular-nums shrink-0">
                    {deal.claimedQty}/{deal.allocatedQty} مباع
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
