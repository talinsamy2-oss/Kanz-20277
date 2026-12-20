import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Ban,
  EyeOff,
  Sliders,
  Plus,
  X,
  Flag,
  Package,
  Tag,
  Building2,
  Sparkles,
} from 'lucide-react';
import type {
  ContentReport,
  ContentReportTargetType,
  HarajListing,
  ModerationSettings,
  ProductItem,
  RealEstateAd,
} from '../../types/platform';
import { mergeModerationSettings } from '../../utils/contentModerationEngine';
import { formatYER } from '../../utils/commissionEngine';

interface ContentModerationPanelProps {
  products: ProductItem[];
  harajListings: HarajListing[];
  realEstateAds: RealEstateAd[];
  contentReports: ContentReport[];
  settings?: ModerationSettings;
  onModerateItem: (
    targetType: ContentReportTargetType,
    targetId: string,
    payload: {
      action: 'approve' | 'quarantine' | 'reject';
      moderationNote?: string;
      issueWarning?: boolean;
      suspendOwner?: boolean;
    }
  ) => Promise<void>;
  onResolveReport: (
    reportId: string,
    payload: {
      action: 'dismiss' | 'quarantine' | 'reject' | 'restore';
      moderationNote?: string;
      issueWarning?: boolean;
    }
  ) => Promise<void>;
  onSaveSettings: (next: ModerationSettings) => Promise<void>;
}

type ModerationSubView = 'queue' | 'reports' | 'settings';

const TARGET_LABEL: Record<ContentReportTargetType, string> = {
  product: 'منتج متجر',
  haraj: 'إعلان حراج',
  real_estate: 'إعلان عقار',
};

const MOD_STATUS_META: Record<
  string,
  { label: string; badgeClass: string }
> = {
  pending_review: {
    label: 'قيد المراجعة',
    badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  quarantined: {
    label: 'معزول مؤقتاً',
    badgeClass: 'bg-orange-50 text-orange-800 border border-orange-200',
  },
  rejected: {
    label: 'مرفوض',
    badgeClass: 'bg-red-50 text-red-700 border border-red-200',
  },
  approved: {
    label: 'معتمد',
    badgeClass: 'bg-emerald-50 text-[#0E7C5B] border border-emerald-200',
  },
};

export const ContentModerationPanel: React.FC<ContentModerationPanelProps> = ({
  products,
  harajListings,
  realEstateAds,
  contentReports,
  settings,
  onModerateItem,
  onResolveReport,
  onSaveSettings,
}) => {
  const [subView, setSubView] = useState<ModerationSubView>('queue');
  const [typeFilter, setTypeFilter] = useState<'all' | ContentReportTargetType>('all');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [customNoteByKey, setCustomNoteByKey] = useState<Record<string, string>>({});
  const [issueWarningByKey, setIssueWarningByKey] = useState<Record<string, boolean>>({});

  const mergedSettings = useMemo(
    () => mergeModerationSettings(settings),
    [settings]
  );
  const [draftSettings, setDraftSettings] = useState<ModerationSettings>(mergedSettings);
  const [keywordInput, setKeywordInput] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  const flaggedItems = useMemo(() => {
    const list: Array<{
      key: string;
      targetType: ContentReportTargetType;
      id: string;
      title: string;
      description: string;
      price: number;
      image?: string;
      moderationStatus: string;
      reason?: string;
      flags: string[];
      reportsCount: number;
      ownerLabel: string;
    }> = [];

    for (const p of products) {
      const isFlagged =
        p.moderationStatus === 'pending_review' ||
        p.moderationStatus === 'quarantined' ||
        p.moderationStatus === 'rejected' ||
        (p.reportsCount || 0) > 0;
      if (!isFlagged) continue;
      list.push({
        key: `product:${p.id}`,
        targetType: 'product',
        id: p.id,
        title: p.title,
        description: p.description,
        price: p.price,
        image: p.image,
        moderationStatus: p.moderationStatus || 'pending_review',
        reason: p.moderationReason,
        flags: p.moderationFlags || [],
        reportsCount: p.reportsCount || 0,
        ownerLabel: p.category || 'منتج متجر',
      });
    }

    for (const h of harajListings) {
      const isFlagged =
        h.status === 'suspended' ||
        h.moderationStatus === 'pending_review' ||
        h.moderationStatus === 'quarantined' ||
        h.moderationStatus === 'rejected' ||
        (h.reportsCount || 0) > 0;
      if (!isFlagged) continue;
      list.push({
        key: `haraj:${h.id}`,
        targetType: 'haraj',
        id: h.id,
        title: h.title,
        description: h.description,
        price: h.price,
        image: h.images?.[0],
        moderationStatus:
          h.moderationStatus || (h.status === 'suspended' ? 'quarantined' : 'pending_review'),
        reason: h.moderationNote,
        flags: h.moderationFlags || [],
        reportsCount: h.reportsCount || 0,
        ownerLabel: h.sellerName || 'بائع حراج',
      });
    }

    for (const re of realEstateAds) {
      const isFlagged =
        re.moderationStatus === 'pending_review' ||
        re.moderationStatus === 'quarantined' ||
        re.moderationStatus === 'rejected' ||
        (re.reportsCount || 0) > 0;
      if (!isFlagged) continue;
      list.push({
        key: `real_estate:${re.id}`,
        targetType: 'real_estate',
        id: re.id,
        title: re.title,
        description: re.description,
        price: re.price,
        image: re.images?.[0],
        moderationStatus: re.moderationStatus || 'pending_review',
        reason: re.moderationNote || re.rejectionReason,
        flags: re.moderationFlags || [],
        reportsCount: re.reportsCount || 0,
        ownerLabel: re.publisherName || 'معلن عقاري',
      });
    }

    return typeFilter === 'all'
      ? list
      : list.filter((item) => item.targetType === typeFilter);
  }, [products, harajListings, realEstateAds, typeFilter]);

  const openReports = useMemo(
    () => contentReports.filter((r) => r.status === 'open'),
    [contentReports]
  );

  const handleModerate = async (
    targetType: ContentReportTargetType,
    id: string,
    action: 'approve' | 'quarantine' | 'reject'
  ) => {
    const key = `${targetType}:${id}`;
    setBusyKey(key);
    setFeedback(null);
    try {
      await onModerateItem(targetType, id, {
        action,
        moderationNote: customNoteByKey[key]?.trim() || undefined,
        issueWarning: action !== 'approve' ? Boolean(issueWarningByKey[key]) : false,
      });
      setFeedback({
        type: 'ok',
        text:
          action === 'approve'
            ? 'تم اعتماد المحتوى وإعادته للنشر بنجاح.'
            : action === 'quarantine'
              ? 'تم عزل العنصر وإخفاؤه عن الزوار.'
              : 'تم رفض العنصر وحجبه نهائياً.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تنفيذ قرار الرقابة.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleReportAction = async (
    reportId: string,
    action: 'dismiss' | 'quarantine' | 'reject' | 'restore',
    issueWarning = false
  ) => {
    setBusyKey(`report:${reportId}`);
    setFeedback(null);
    try {
      await onResolveReport(reportId, {
        action,
        issueWarning,
      });
      setFeedback({
        type: 'ok',
        text: 'تمت معالجة البلاغ وتحديث حالة العنصر.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر معالجة البلاغ.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddKeyword = () => {
    const word = keywordInput.trim();
    if (!word || word.length < 2) return;
    if (!draftSettings.customBannedKeywords.includes(word)) {
      setDraftSettings((prev) => ({
        ...prev,
        customBannedKeywords: [...prev.customBannedKeywords, word].slice(0, 200),
      }));
    }
    setKeywordInput('');
  };

  const handleSaveSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setFeedback(null);
    try {
      await onSaveSettings(draftSettings);
      setFeedback({
        type: 'ok',
        text: 'تم حفظ سياسات حماية المحتوى ومنع العبث وتطبيقها فوراً.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر حفظ إعدادات الحماية.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-5" dir="rtl" data-testid="content-moderation-panel">
      {/* Header Summary Strip */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#0E7C5B] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#121619]">
                مركز حماية المنصة وجودة المحتوى
              </h2>
              <p className="text-xs text-[#4B5563] mt-0.5 leading-relaxed">
                فحص استباقي ضد المنتجات غير الأخلاقية أو العبثية، عزل تلقائي عند تعدد البلاغات، وعقوبات تدريجية للناشرين المخالفين.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="moderation-subtab-queue"
              onClick={() => setSubView('queue')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl cursor-pointer transition-colors ${
                subView === 'queue'
                  ? 'bg-[#121619] text-white'
                  : 'bg-[#F7F6F2] text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>طابور المراجعة</span>
              {flaggedItems.length > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white font-mono-num text-[10px]">
                  {flaggedItems.length}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="moderation-subtab-reports"
              onClick={() => setSubView('reports')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl cursor-pointer transition-colors ${
                subView === 'reports'
                  ? 'bg-[#121619] text-white'
                  : 'bg-[#F7F6F2] text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>بلاغات المستخدمين</span>
              {openReports.length > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-red-600 text-white font-mono-num text-[10px]">
                  {openReports.length}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="moderation-subtab-settings"
              onClick={() => setSubView('settings')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl cursor-pointer transition-colors ${
                subView === 'settings'
                  ? 'bg-[#121619] text-white'
                  : 'bg-[#F7F6F2] text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>قواعد الحظر والحماية</span>
            </button>
          </div>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-[#F0EDE6]">
          <div className="bg-[#F7F6F2] rounded-xl p-3">
            <div className="text-[11px] text-[#4B5563]">عناصر بانتظار القرار</div>
            <div className="text-lg font-extrabold font-mono-num text-[#121619] mt-0.5">
              {flaggedItems.length}
            </div>
          </div>
          <div className="bg-[#F7F6F2] rounded-xl p-3">
            <div className="text-[11px] text-[#4B5563]">بلاغات مفتوحة</div>
            <div className="text-lg font-extrabold font-mono-num text-red-700 mt-0.5">
              {openReports.length}
            </div>
          </div>
          <div className="bg-[#F7F6F2] rounded-xl p-3">
            <div className="text-[11px] text-[#4B5563]">عتبة العزل التلقائي</div>
            <div className="text-lg font-extrabold font-mono-num text-[#0E7C5B] mt-0.5">
              {mergedSettings.autoQuarantineReportThreshold} بلاغات
            </div>
          </div>
          <div className="bg-[#F7F6F2] rounded-xl p-3">
            <div className="text-[11px] text-[#4B5563]">كلمات حظر مخصصة</div>
            <div className="text-lg font-extrabold font-mono-num text-[#121619] mt-0.5">
              {mergedSettings.customBannedKeywords.length}
            </div>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-bold border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-[#0E7C5B]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* SUBVIEW 1: MODERATION QUEUE */}
      {subView === 'queue' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'جميع الأقسام' },
                { id: 'product', label: 'منتجات المتاجر' },
                { id: 'haraj', label: 'سوق الحراج' },
                { id: 'real_estate', label: 'العقارات' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTypeFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                  typeFilter === f.id
                    ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                    : 'bg-white text-[#4B5563] border-[#E2DFD7] hover:text-[#121619]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {flaggedItems.length === 0 ? (
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-10 text-center">
              <ShieldCheck className="w-10 h-10 text-[#0E7C5B] mx-auto mb-2.5" />
              <div className="text-sm font-bold text-[#121619]">
                طابور الرقابة نظيف تماماً
              </div>
              <p className="text-xs text-[#4B5563] mt-1">
                لا توجد منتجات أو إعلانات موقوفة أو مشتبه بها حالياً في هذا التصنيف.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {flaggedItems.map((item) => {
                const statusInfo =
                  MOD_STATUS_META[item.moderationStatus] ||
                  MOD_STATUS_META.pending_review;
                const isBusy = busyKey === item.key;

                return (
                  <div
                    key={item.key}
                    data-testid={`moderation-item-${item.id}`}
                    className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-16 h-16 rounded-xl object-cover border border-[#E2DFD7] shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-xl bg-[#F7F6F2] flex items-center justify-center shrink-0 text-[#6B7280]">
                            {item.targetType === 'product' ? (
                              <Package className="w-6 h-6" />
                            ) : item.targetType === 'haraj' ? (
                              <Tag className="w-6 h-6" />
                            ) : (
                              <Building2 className="w-6 h-6" />
                            )}
                          </div>
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-[#F7F6F2] text-[#121619] text-[10px] font-bold">
                              {TARGET_LABEL[item.targetType]}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusInfo.badgeClass}`}
                            >
                              {statusInfo.label}
                            </span>
                            {item.reportsCount > 0 && (
                              <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold font-mono-num">
                                {item.reportsCount} بلاغ
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm font-extrabold text-[#121619] truncate">
                            {item.title}
                          </h4>
                          <p className="text-xs text-[#4B5563] line-clamp-2">
                            {item.description}
                          </p>
                          <div className="text-[11px] text-[#6B7280] flex flex-wrap gap-3">
                            <span>الناشر/الفئة: {item.ownerLabel}</span>
                            <span className="font-mono-num font-bold text-[#121619]">
                              {formatYER(item.price)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {(item.reason || item.flags.length > 0) && (
                      <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 text-xs space-y-1.5">
                        {item.reason && (
                          <div className="font-bold text-amber-950">
                            سبب التعليق/الملاحظة: {item.reason}
                          </div>
                        )}
                        {item.flags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {item.flags.map((flag, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded bg-white border border-amber-200 text-[11px] text-amber-900"
                              >
                                {flag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-col md:flex-row md:items-center gap-2.5 pt-2 border-t border-[#F0EDE6]">
                      <input
                        type="text"
                        value={customNoteByKey[item.key] || ''}
                        onChange={(e) =>
                          setCustomNoteByKey((prev) => ({
                            ...prev,
                            [item.key]: e.target.value,
                          }))
                        }
                        placeholder="ملاحظة إدارية اختيارية للناشر..."
                        className="flex-1 px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl focus:outline-none focus:border-[#0E7C5B]"
                      />
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#121619] cursor-pointer whitespace-nowrap px-2">
                        <input
                          type="checkbox"
                          checked={Boolean(issueWarningByKey[item.key])}
                          onChange={(e) =>
                            setIssueWarningByKey((prev) => ({
                              ...prev,
                              [item.key]: e.target.checked,
                            }))
                          }
                          className="accent-[#0E7C5B]"
                        />
                        <span>إنذار الناشر عند الحجب</span>
                      </label>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          data-testid={`moderate-approve-${item.id}`}
                          onClick={() => handleModerate(item.targetType, item.id, 'approve')}
                          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white cursor-pointer disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>اعتماد ونشر</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          data-testid={`moderate-quarantine-${item.id}`}
                          onClick={() =>
                            handleModerate(item.targetType, item.id, 'quarantine')
                          }
                          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 cursor-pointer disabled:opacity-60"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>عزل</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          data-testid={`moderate-reject-${item.id}`}
                          onClick={() => handleModerate(item.targetType, item.id, 'reject')}
                          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white cursor-pointer disabled:opacity-60"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>رفض نهائي</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 2: COMMUNITY REPORTS */}
      {subView === 'reports' && (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden">
          {contentReports.length === 0 ? (
            <div className="p-10 text-center">
              <Flag className="w-9 h-9 text-[#9CA3AF] mx-auto mb-2" />
              <div className="text-sm font-bold text-[#121619]">
                لا توجد بلاغات مسجلة حتى الآن
              </div>
              <p className="text-xs text-[#4B5563] mt-1">
                ستظهر هنا بلاغات المتسوقين على المنتجات وإعلانات الحراج والعقارات فور إرسالها.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F0EDE6]">
              {contentReports.map((rep) => {
                const isBusy = busyKey === `report:${rep.id}`;
                return (
                  <div
                    key={rep.id}
                    data-testid={`content-report-row-${rep.id}`}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#F7F6F2] text-[#121619] text-[10px] font-bold">
                          {TARGET_LABEL[rep.targetType]}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            rep.status === 'open'
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : 'bg-emerald-50 text-[#0E7C5B] border border-emerald-200'
                          }`}
                        >
                          {rep.status === 'open' ? 'بلاغ مفتوح' : 'تمت المعالجة'}
                        </span>
                        <span className="text-[11px] text-[#6B7280] font-mono-num">
                          {new Date(rep.createdAt).toLocaleString('ar-YE')}
                        </span>
                      </div>
                      <div className="text-sm font-extrabold text-[#121619]">
                        {rep.targetTitle}
                      </div>
                      <div className="text-xs text-red-800 font-semibold">
                        السبب: {rep.reason}
                      </div>
                      {rep.details && (
                        <p className="text-xs text-[#4B5563]">{rep.details}</p>
                      )}
                      <div className="text-[11px] text-[#6B7280]">
                        المُبلِّغ: {rep.reporterName} · الناشر: {rep.ownerName || 'غير محدد'}
                        {rep.reviewedByName ? ` · عولج بواسطة ${rep.reviewedByName}` : ''}
                      </div>
                    </div>

                    {rep.status === 'open' && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleReportAction(rep.id, 'dismiss')}
                          className="px-3 py-1.5 text-xs font-bold rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] hover:bg-[#E2DFD7] text-[#121619] cursor-pointer"
                        >
                          إغلاق البلاغ
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleReportAction(rep.id, 'quarantine', true)}
                          className="px-3 py-1.5 text-xs font-bold rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 cursor-pointer"
                        >
                          عزل + إنذار
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleReportAction(rep.id, 'reject', true)}
                          className="px-3 py-1.5 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                        >
                          رفض + إنذار
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 3: SETTINGS & BANNED KEYWORDS */}
      {subView === 'settings' && (
        <form
          onSubmit={handleSaveSettingsSubmit}
          className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2DFD7] cursor-pointer">
              <input
                type="checkbox"
                checked={draftSettings.enabled}
                onChange={(e) =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    enabled: e.target.checked,
                  }))
                }
                className="mt-1 accent-[#0E7C5B]"
              />
              <div>
                <div className="text-xs font-extrabold text-[#121619]">
                  تفعيل الفلترة الاستباقية قبل النشر
                </div>
                <div className="text-[11px] text-[#4B5563] mt-0.5">
                  منع الكلمات غير الأخلاقية والمحظورة والأحرف العبثية والتكرار العشوائي تلقائياً.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2DFD7] cursor-pointer">
              <input
                type="checkbox"
                checked={draftSettings.aiVisionModerationEnabled}
                onChange={(e) =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    aiVisionModerationEnabled: e.target.checked,
                  }))
                }
                className="mt-1 accent-[#0E7C5B]"
              />
              <div>
                <div className="text-xs font-extrabold text-[#121619] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#0E7C5B]" />
                  <span>فحص الصور والنصوص بالذكاء الاصطناعي</span>
                </div>
                <div className="text-[11px] text-[#4B5563] mt-0.5">
                  يتحقق من مطابقة الصورة للوصف وخلوها من أي محتوى مخالف عند توفر الخدمة.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F7F6F2] border border-[#E2DFD7] cursor-pointer md:col-span-2">
              <input
                type="checkbox"
                checked={draftSettings.requireReviewForUnverifiedMerchants}
                onChange={(e) =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    requireReviewForUnverifiedMerchants: e.target.checked,
                  }))
                }
                className="mt-1 accent-[#0E7C5B]"
              />
              <div>
                <div className="text-xs font-extrabold text-[#121619]">
                  مراجعة إدارية إلزامية لمنشورات الناشرين غير الموثقين
                </div>
                <div className="text-[11px] text-[#4B5563] mt-0.5">
                  تحويل منتجات وإعلانات الحسابات غير الموثقة إلى طابور الاعتماد قبل ظهورها للعامة.
                </div>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#121619] mb-1">
                عتبة العزل التلقائي (عدد البلاغات)
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={draftSettings.autoQuarantineReportThreshold}
                onChange={(e) =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    autoQuarantineReportThreshold: Math.max(
                      1,
                      Math.min(20, Number(e.target.value) || 3)
                    ),
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#121619] mb-1">
                الحد الأقصى للمنشورات/ساعة
              </label>
              <input
                type="number"
                min={2}
                max={500}
                value={draftSettings.maxPostsPerHourPerUser}
                onChange={(e) =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    maxPostsPerHourPerUser: Math.max(
                      2,
                      Math.min(500, Number(e.target.value) || 25)
                    ),
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#121619] mb-1">
                أدنى طول للعنوان (أحرف)
              </label>
              <input
                type="number"
                min={2}
                max={25}
                value={draftSettings.minTitleLength}
                onChange={(e) =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    minTitleLength: Math.max(
                      2,
                      Math.min(25, Number(e.target.value) || 3)
                    ),
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#121619] mb-1">
                السقف الأقصى للسعر (ر.ي)
              </label>
              <input
                type="number"
                min={10000}
                max={10000000000}
                step={10000}
                value={draftSettings.maxPriceYer}
                onChange={(e) =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    maxPriceYer: Math.max(
                      10000,
                      Number(e.target.value) || 500000000
                    ),
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl font-mono-num"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#F0EDE6]">
            <label className="block text-xs font-bold text-[#121619]">
              قائمة الكلمات والعبارات المحظورة المخصصة
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddKeyword();
                  }
                }}
                placeholder="أضف كلمة أو عبارة محظورة ثم اضغط إضافة..."
                data-testid="moderation-keyword-input"
                className="flex-1 px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl focus:outline-none focus:border-[#0E7C5B]"
              />
              <button
                type="button"
                data-testid="moderation-add-keyword-btn"
                onClick={handleAddKeyword}
                className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-bold rounded-xl bg-[#121619] text-white hover:bg-[#232A2F] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة</span>
              </button>
            </div>

            {draftSettings.customBannedKeywords.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {draftSettings.customBannedKeywords.map((word) => (
                  <span
                    key={word}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-semibold"
                  >
                    <span>{word}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          customBannedKeywords: prev.customBannedKeywords.filter(
                            (k) => k !== word
                          ),
                        }))
                      }
                      aria-label={`حذف ${word}`}
                      className="hover:text-red-950 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingSettings}
              data-testid="moderation-save-settings-btn"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white cursor-pointer disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{savingSettings ? 'جاري الحفظ...' : 'حفظ سياسات الحماية'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
