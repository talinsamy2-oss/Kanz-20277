import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  Building2,
  Check,
  Compass,
  LayoutGrid,
  Lock,
  PackageSearch,
  RotateCcw,
  Search,
  Shield,
  Stethoscope,
  Store,
  Tag,
  Truck,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import type { PlatformSectionId, PlatformUser } from '../../types/platform';
import {
  GUIDE_ROLE_LABELS,
  GUIDE_ROLE_ORDER,
  buildGuideChecklistStorageKey,
  canInspectOtherGuideRoles,
  getPlaybookForUser,
  getRelatedSectionGuides,
  getSectionGuide,
  isSectionAccessibleInGuide,
  resolveEffectiveGuideRole,
  resolveSectionGuideForUser,
  searchAccessibleSectionGuides,
  type GuideRoleId,
  type GuideTabId,
} from '../../utils/roleGuideEngine';

interface RoleGuideDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeSection: PlatformSectionId;
  initialTab?: GuideTabId;
  currentUser: PlatformUser | null;
  hasBusinessAccess?: boolean;
  onNavigateSection: (section: PlatformSectionId) => void;
  onRequestAuth?: (reason?: string) => void;
  onRestoreDismissedStrips?: () => void;
  dismissedStripsCount?: number;
}

const SECTION_ICON_MAP: Record<PlatformSectionId, React.ReactNode> = {
  storefront: <Store className="w-4 h-4 shrink-0" />,
  haraj: <Tag className="w-4 h-4 shrink-0" />,
  real_estate: <Building2 className="w-4 h-4 shrink-0" />,
  healthcare: <Stethoscope className="w-4 h-4 shrink-0" />,
  jobs: <Briefcase className="w-4 h-4 shrink-0" />,
  transport: <Truck className="w-4 h-4 shrink-0" />,
  tracking: <PackageSearch className="w-4 h-4 shrink-0" />,
  merchant: <Store className="w-4 h-4 shrink-0" />,
  business: <LayoutGrid className="w-4 h-4 shrink-0" />,
  craftsman: <Wrench className="w-4 h-4 shrink-0" />,
  driver: <Truck className="w-4 h-4 shrink-0" />,
  medical: <Stethoscope className="w-4 h-4 shrink-0" />,
  doctor: <UserCheck className="w-4 h-4 shrink-0" />,
  admin: <Shield className="w-4 h-4 shrink-0" />,
};

function readChecklist(role: GuideRoleId): number[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(buildGuideChecklistStorageKey(role));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is number => typeof v === 'number')
      : [];
  } catch {
    return [];
  }
}

function writeChecklist(role: GuideRoleId, indices: number[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      buildGuideChecklistStorageKey(role),
      JSON.stringify(indices)
    );
  } catch {
    // ignore storage quota errors
  }
}

export const RoleGuideDrawer: React.FC<RoleGuideDrawerProps> = ({
  isOpen,
  onClose,
  activeSection,
  initialTab = 'current',
  currentUser,
  hasBusinessAccess = false,
  onNavigateSection,
  onRequestAuth,
  onRestoreDismissedStrips,
  dismissedStripsCount = 0,
}) => {
  const effectiveRole = resolveEffectiveGuideRole(currentUser);
  const canInspectOtherRoles = canInspectOtherGuideRoles(currentUser);
  const [tab, setTab] = useState<GuideTabId>(initialTab);
  const [selectedRole, setSelectedRole] = useState<GuideRoleId>(effectiveRole);
  const [searchQuery, setSearchQuery] = useState('');
  const [checkedIndices, setCheckedIndices] = useState<number[]>(() =>
    readChecklist(effectiveRole)
  );

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    setSelectedRole(effectiveRole);
    setCheckedIndices(readChecklist(effectiveRole));
  }, [isOpen, initialTab, effectiveRole]);

  useEffect(() => {
    setCheckedIndices(readChecklist(canInspectOtherRoles ? selectedRole : effectiveRole));
  }, [selectedRole, effectiveRole, canInspectOtherRoles]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const currentGuide = useMemo(
    () => resolveSectionGuideForUser(activeSection, currentUser, hasBusinessAccess),
    [activeSection, currentUser, hasBusinessAccess]
  );

  const relatedGuides = useMemo(
    () => getRelatedSectionGuides(currentGuide.id, currentUser, hasBusinessAccess, false),
    [currentGuide.id, currentUser, hasBusinessAccess]
  );

  const activePlaybook = useMemo(
    () =>
      getPlaybookForUser(
        currentUser,
        hasBusinessAccess,
        canInspectOtherRoles ? selectedRole : effectiveRole
      ),
    [currentUser, hasBusinessAccess, canInspectOtherRoles, selectedRole, effectiveRole]
  );

  const directoryResults = useMemo(
    () => searchAccessibleSectionGuides(searchQuery, currentUser, hasBusinessAccess),
    [searchQuery, currentUser, hasBusinessAccess]
  );

  const toggleChecklistItem = (index: number) => {
    setCheckedIndices((prev) => {
      const next = prev.includes(index)
        ? prev.filter((i) => i !== index)
        : [...prev, index];
      writeChecklist(selectedRole, next);
      return next;
    });
  };

  const resetChecklist = () => {
    setCheckedIndices([]);
    writeChecklist(selectedRole, []);
  };

  const handleJumpToSection = (sectionId: PlatformSectionId) => {
    const allowed = isSectionAccessibleInGuide(
      sectionId,
      currentUser,
      hasBusinessAccess
    );
    const guide = getSectionGuide(sectionId);
    if (!allowed) {
      if (!currentUser && onRequestAuth) {
        onClose();
        onRequestAuth(`الدخول إلى قسم "${guide.titleAr}"`);
      }
      return;
    }
    onClose();
    onNavigateSection(sectionId);
  };

  if (!isOpen) return null;

  return (
    <div
      data-testid="role-guide-drawer"
      role="dialog"
      aria-modal="true"
      aria-label="دليل الاستخدام وربط الأقسام"
      className="fixed inset-0 z-[70] flex justify-start"
      dir="rtl"
    >
      <div
        className="fixed inset-0 bg-[#121619]/45 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <aside className="relative z-10 w-full max-w-2xl h-full bg-[#FAF9F6] text-[#121619] border-l border-[#E2DFD7] shadow-2xl flex flex-col">
        {/* Header */}
        <header className="px-5 sm:px-6 pt-5 pb-4 border-b border-[#E2DFD7] bg-white shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium text-[#5C666E]">
                <span>دليل الاستخدام</span>
                <span aria-hidden="true">·</span>
                <span>{GUIDE_ROLE_LABELS[effectiveRole]}</span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-[#121619] leading-snug">
                دليل الأقسام وخريطة العمل
              </h2>
            </div>
            <button
              type="button"
              data-testid="close-role-guide-btn"
              onClick={onClose}
              aria-label="إغلاق الدليل"
              className="p-2.5 min-h-[42px] min-w-[42px] rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] text-[#121619] hover:bg-[#EEECE6] transition-colors flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Interactive Segmented Tabs */}
          <div
            role="tablist"
            aria-label="تبويبات دليل الاستخدام"
            className="mt-4 flex items-center gap-1 p-1 bg-[#F1EFE9] rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'current'}
              data-testid="guide-tab-current"
              onClick={() => setTab('current')}
              className={`flex-1 min-h-[40px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B] ${
                tab === 'current'
                  ? 'bg-white text-[#0E7C5B] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              دليل هذا القسم
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'role'}
              data-testid="guide-tab-role"
              onClick={() => setTab('role')}
              className={`flex-1 min-h-[40px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B] ${
                tab === 'role'
                  ? 'bg-white text-[#0E7C5B] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              خريطة دوري
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'all'}
              data-testid="guide-tab-all"
              onClick={() => setTab('all')}
              className={`flex-1 min-h-[40px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B] ${
                tab === 'all'
                  ? 'bg-white text-[#0E7C5B] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              الأقسام المتاحة
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {/* TAB 1: Current Section Guide */}
          {tab === 'current' && (
            <div className="space-y-6">
              <section className="space-y-2 pb-5 border-b border-[#E2DFD7]">
                <div className="flex items-center gap-2 text-xs font-medium text-[#0E7C5B]">
                  {SECTION_ICON_MAP[currentGuide.id]}
                  <span>{currentGuide.categoryLabelAr}</span>
                  <span aria-hidden="true" className="text-[#9CA3AF]">·</span>
                  <span className="text-[#5C666E]">أنت هنا الآن</span>
                </div>
                <h3 className="text-lg font-bold text-[#121619]">
                  {currentGuide.titleAr}
                </h3>
                <p className="text-sm text-[#4B5563] leading-relaxed">
                  {currentGuide.summaryAr}
                </p>
              </section>

              <section className="space-y-3">
                <h4 className="text-sm font-bold text-[#121619]">
                  خطوات سريعة للعمل
                </h4>
                <ol className="space-y-3">
                  {currentGuide.quickStepsAr.map((step, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 pb-3 border-b border-[#ECEAE3] last:border-b-0 last:pb-0"
                    >
                      <span className="w-6 h-6 rounded-lg bg-[#0E7C5B]/10 text-[#0E7C5B] text-xs font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <p className="text-sm text-[#2A3137] leading-relaxed">
                        {step}
                      </p>
                    </li>
                  ))}
                </ol>
              </section>

              <section className="rounded-xl border border-[#E2DFD7] bg-white p-4 space-y-1">
                <div className="text-xs font-bold text-[#9A6F22]">
                  نصيحة عملية
                </div>
                <p className="text-sm text-[#374151] leading-relaxed">
                  {currentGuide.tipAr}
                </p>
              </section>

              {relatedGuides.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[#121619]">
                      أقسام مرتبطة متاحة لك
                    </h4>
                    <button
                      type="button"
                      onClick={() => setTab('all')}
                      className="text-xs font-semibold text-[#0E7C5B] hover:underline cursor-pointer"
                    >
                      عرض الأقسام المتاحة
                    </button>
                  </div>
                  <div className="divide-y divide-[#E2DFD7] border border-[#E2DFD7] rounded-xl bg-white overflow-hidden">
                    {relatedGuides.map((rel) => (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => handleJumpToSection(rel.id)}
                        className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-right transition-colors hover:bg-[#FAF9F6] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B]"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="mt-0.5 text-[#0E7C5B]">
                            {SECTION_ICON_MAP[rel.id]}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#121619] truncate">
                              {rel.titleAr}
                            </div>
                            <div className="text-xs text-[#5C666E] line-clamp-1 mt-0.5">
                              {rel.summaryAr}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-[#0E7C5B] flex items-center gap-1">
                          <span>انتقال</span>
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {onRestoreDismissedStrips && dismissedStripsCount > 0 && (
                <div className="pt-2 flex items-center justify-between text-xs text-[#5C666E] border-t border-[#E2DFD7]">
                  <span>أخفيت شريط الإرشاد في {dismissedStripsCount} قسم</span>
                  <button
                    type="button"
                    onClick={onRestoreDismissedStrips}
                    className="inline-flex items-center gap-1 font-semibold text-[#0E7C5B] hover:underline cursor-pointer min-h-[36px]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>إعادة إظهار الأشرطة</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Role Playbook & Checklist */}
          {tab === 'role' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2DFD7]">
                <div className="space-y-0.5">
                  <h3 className="text-lg font-bold text-[#121619]">
                    {activePlaybook.titleAr}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5C666E]">
                    {activePlaybook.subtitleAr}
                  </p>
                </div>
                {canInspectOtherRoles && (
                  <label className="flex flex-col gap-1 shrink-0 text-xs text-[#5C666E]">
                    <span className="font-semibold">معاينة دليل دور</span>
                    <select
                      data-testid="guide-role-selector"
                      value={selectedRole}
                      onChange={(e) => setSelectedRole(e.target.value as GuideRoleId)}
                      className="min-h-[40px] rounded-xl border border-[#D1CEC5] bg-white px-3 text-xs sm:text-sm font-semibold text-[#121619] focus-visible:outline-2 focus-visible:outline-[#0E7C5B]"
                    >
                      {GUIDE_ROLE_ORDER.map((roleId) => (
                        <option key={roleId} value={roleId}>
                          {GUIDE_ROLE_LABELS[roleId]}
                          {roleId === effectiveRole ? ' (دورك)' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              <section className="space-y-2">
                <h4 className="text-sm font-bold text-[#121619]">
                  أبرز ما يهمك في هذا الدور
                </h4>
                <ul className="space-y-1.5 text-sm text-[#374151]">
                  {activePlaybook.highlightsAr.map((line, i) => (
                    <li key={i} className="leading-relaxed">
                      · {line}
                    </li>
                  ))}
                </ul>
              </section>

              <section className="space-y-3">
                <h4 className="text-sm font-bold text-[#121619]">
                  رحلة العمل الموصى بها
                </h4>
                <div className="space-y-2.5">
                  {activePlaybook.journeySteps.map((step, idx) => {
                    const allowed = isSectionAccessibleInGuide(
                      step.targetSection,
                      currentUser,
                      hasBusinessAccess
                    );
                    return (
                      <div
                        key={step.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E2DFD7] bg-white p-4"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="w-6 h-6 rounded-lg bg-[#0E7C5B] text-white text-xs font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#121619]">
                              {step.titleAr}
                            </div>
                            <p className="text-xs text-[#5C666E] mt-0.5 leading-relaxed">
                              {step.descriptionAr}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleJumpToSection(step.targetSection)}
                          disabled={!allowed && Boolean(currentUser)}
                          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#0E7C5B] ${
                            allowed
                              ? 'bg-[#0E7C5B] text-white hover:bg-[#0B6449] cursor-pointer'
                              : !currentUser
                                ? 'bg-[#FEF3C7] text-[#78350F] hover:bg-[#FDE68A] cursor-pointer'
                                : 'bg-[#EEECE6] text-[#6B7280] cursor-not-allowed'
                          }`}
                        >
                          {!allowed && <Lock className="w-3.5 h-3.5" />}
                          <span>{step.ctaLabelAr}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="space-y-3 pt-2 border-t border-[#E2DFD7]">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold text-[#121619]">
                    قائمة البداية السريعة
                    <span className="mr-2 text-xs font-medium text-[#5C666E] tabular-nums">
                      ({checkedIndices.length} / {activePlaybook.checklistAr.length} مكتمل)
                    </span>
                  </div>
                  {checkedIndices.length > 0 && (
                    <button
                      type="button"
                      onClick={resetChecklist}
                      className="text-xs font-semibold text-[#5C666E] hover:text-[#121619] cursor-pointer"
                    >
                      إعادة الضبط
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {activePlaybook.checklistAr.map((item, idx) => {
                    const done = checkedIndices.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => toggleChecklistItem(idx)}
                        className={`w-full min-h-[42px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-right text-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0E7C5B] ${
                          done
                            ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                            : 'bg-white border-[#E2DFD7] text-[#1F2937] hover:bg-[#FAF9F6]'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            done
                              ? 'bg-[#0E7C5B] border-[#0E7C5B] text-white'
                              : 'border-[#9CA3AF] bg-white'
                          }`}
                        >
                          {done && <Check className="w-3.5 h-3.5" />}
                        </span>
                        <span className={done ? 'line-through opacity-80' : ''}>
                          {item}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* TAB 3: Permitted Sections Directory */}
          {tab === 'all' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#6B7280] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    data-testid="guide-search-input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث داخل الأقسام المتاحة لك..."
                    className="w-full min-h-[42px] rounded-xl border border-[#D1CEC5] bg-white pr-10 pl-3 text-sm text-[#121619] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]"
                  />
                </div>
                <span className="text-xs font-semibold text-[#5C666E] px-2 shrink-0">
                  المتاح لصلاحياتك: <strong className="font-mono-num text-[#0E7C5B]">{directoryResults.length}</strong>
                </span>
              </div>

              {directoryResults.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D1CEC5] bg-white p-8 text-center text-sm text-[#5C666E]">
                  لا توجد أقسام متاحة مطابقة لبحثك ضمن صلاحيات حسابك.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {directoryResults.map((entry) => {
                    const isCurrent = entry.id === currentGuide.id && entry.id === activeSection;
                    return (
                      <div
                        key={entry.id}
                        className={`rounded-xl border p-4 bg-white space-y-2 ${
                          isCurrent ? 'border-[#0E7C5B]' : 'border-[#E2DFD7]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2 text-xs text-[#5C666E]">
                              <span className="text-[#0E7C5B]">
                                {SECTION_ICON_MAP[entry.id]}
                              </span>
                              <span>{entry.categoryLabelAr}</span>
                              {isCurrent && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-[#0E7C5B]">
                                    القسم الحالي
                                  </span>
                                </>
                              )}
                            </div>
                            <h4 className="text-sm font-bold text-[#121619]">
                              {entry.titleAr}
                            </h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleJumpToSection(entry.id)}
                            disabled={isCurrent}
                            className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#0E7C5B] ${
                              isCurrent
                                ? 'bg-[#ECFDF5] text-[#065F46] cursor-default'
                                : 'bg-[#0E7C5B] text-white hover:bg-[#0B6449] cursor-pointer'
                            }`}
                          >
                            {isCurrent ? (
                              <span>مفتوح</span>
                            ) : (
                              <>
                                <span>فتح</span>
                                <ArrowLeft className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                        </div>
                        <p className="text-xs text-[#4B5563] leading-relaxed">
                          {entry.summaryAr}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Calm Footer */}
        <footer className="px-5 sm:px-6 py-3 border-t border-[#E2DFD7] bg-white flex items-center justify-between text-xs text-[#5C666E] shrink-0">
          <div className="flex items-center gap-2">
            <Compass className="w-3.5 h-3.5 text-[#0E7C5B]" />
            <span>اضغط ? لفتح الدليل سريعاً أو Esc للإغلاق</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 font-semibold text-[#121619] hover:text-[#0E7C5B] cursor-pointer min-h-[36px]"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>تم</span>
          </button>
        </footer>
      </aside>
    </div>
  );
};
