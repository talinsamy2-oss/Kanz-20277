import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getAuthBearerHeaders } from '../services/localAppStorage';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Phone,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { PlatformUser } from '../types/platform';
import {
  JOB_APP_STATUS_LABELS,
  JOB_CATEGORY_LABELS,
  JOB_STATUS_LABELS,
  JOB_WORK_TYPE_LABELS,
  formatSalarySummary,
  type JobApplication,
  type JobApplicationStatus,
  type JobCategory,
  type JobListing,
  type JobStatus,
  type JobWorkType,
} from '../utils/communityHubEngine';
import { WebMediaSearchModal } from './media/WebMediaSearchModal';

export interface JobsViewProps {
  currentUser: PlatformUser | null;
  governorates?: Array<{ id: string; name: string }>;
  onOpenAuth: () => void;
}

function getAuthHeaders(): Record<string, string> {
  return getAuthBearerHeaders({ 'Content-Type': 'application/json' });
}

const APP_STATUS_STYLES: Record<JobApplicationStatus, string> = {
  submitted: 'bg-amber-50 text-amber-800 border-amber-200',
  shortlisted: 'bg-sky-50 text-sky-800 border-sky-200',
  accepted: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const JobsView: React.FC<JobsViewProps> = ({
  currentUser,
  governorates = [],
  onOpenAuth,
}) => {
  const [activeTab, setActiveTab] = useState<'browse' | 'my_apps' | 'posted'>('browse');
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<'all' | JobCategory>('all');
  const [selectedWorkType, setSelectedWorkType] = useState<'all' | JobWorkType>('all');
  const [selectedGov, setSelectedGov] = useState('all');

  // Applications
  const [myApps, setMyApps] = useState<JobApplication[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);

  // Apply modal
  const [applyJob, setApplyJob] = useState<JobListing | null>(null);
  const [appFullName, setAppFullName] = useState('');
  const [appPhone, setAppPhone] = useState('');
  const [appEmail, setAppEmail] = useState('');
  const [appCity, setAppCity] = useState('أمانة العاصمة');
  const [appExp, setAppExp] = useState('1');
  const [appMessage, setAppMessage] = useState('');
  const [appResumeUrl, setAppResumeUrl] = useState('');
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applyDone, setApplyDone] = useState(false);

  // Post job modal
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [jobTitle, setJobTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [companyLogo, setCompanyLogo] = useState('');
  const [jobCat, setJobCat] = useState<JobCategory>('sales');
  const [jobWorkType, setJobWorkType] = useState<JobWorkType>('full_time');
  const [jobGov, setJobGov] = useState('أمانة العاصمة');
  const [jobDistrict, setJobDistrict] = useState('');
  const [salaryMin, setSalaryMin] = useState('');
  const [salaryMax, setSalaryMax] = useState('');
  const [salaryNegotiable, setSalaryNegotiable] = useState(true);
  const [jobDesc, setJobDesc] = useState('');
  const [jobReqs, setJobReqs] = useState('');
  const [jobPhone, setJobPhone] = useState('');
  const [jobEmail, setJobEmail] = useState('');
  const [jobDeadline, setJobDeadline] = useState('');
  const [postingJob, setPostingJob] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const [webSearchOpen, setWebSearchOpen] = useState(false);

  // Applicants viewer modal (for poster/admin)
  const [inspectJob, setInspectJob] = useState<JobListing | null>(null);
  const [jobApplicants, setJobApplicants] = useState<JobApplication[]>([]);
  const [loadingApplicants, setLoadingApplicants] = useState(false);
  const [confirmDeleteJobId, setConfirmDeleteJobId] = useState<string | null>(null);

  const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'staff';

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 4500);
  };

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/jobs', {
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'تعذر تحميل إعلانات الوظائف.');
      setJobs(Array.isArray(data.jobs) ? data.jobs : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchMyApps = useCallback(async () => {
    if (!currentUser) return;
    setLoadingApps(true);
    try {
      const res = await fetch('/api/jobs/applications?scope=mine', {
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.applications)) setMyApps(data.applications);
    } catch {
      // silent transient
    } finally {
      setLoadingApps(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void fetchJobs();
  }, [fetchJobs]);

  useEffect(() => {
    if (activeTab === 'my_apps' && currentUser) void fetchMyApps();
  }, [activeTab, currentUser, fetchMyApps]);

  const govOptions = useMemo(() => {
    const set = new Set<string>(governorates.map((g) => g.name));
    for (const j of jobs) if (j.governorate) set.add(j.governorate);
    return Array.from(set);
  }, [governorates, jobs]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return jobs.filter((j) => {
      if (activeTab === 'posted') {
        if (!currentUser) return false;
        if (!isAdmin && j.posterId !== currentUser.id) return false;
      }
      if (selectedCat !== 'all' && j.category !== selectedCat) return false;
      if (selectedWorkType !== 'all' && j.workType !== selectedWorkType) return false;
      if (selectedGov !== 'all' && j.governorate !== selectedGov) return false;
      if (q) {
        const hay = [j.title, j.companyName, j.description, j.governorate, j.requirements.join(' ')]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jobs, activeTab, currentUser, isAdmin, selectedCat, selectedWorkType, selectedGov, searchQuery]);

  const openJobsCount = useMemo(() => jobs.filter((j) => j.status === 'open').length, [jobs]);
  const remoteJobsCount = useMemo(
    () => jobs.filter((j) => j.status === 'open' && j.workType === 'remote').length,
    [jobs]
  );

  const openApplyModal = (job: JobListing) => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    setApplyJob(job);
    setAppFullName(currentUser.name || '');
    setAppPhone(currentUser.phone || '');
    setAppEmail(currentUser.email || '');
    setAppCity(currentUser.governorate || job.governorate || 'أمانة العاصمة');
    setAppExp('1');
    setAppMessage('');
    setAppResumeUrl('');
    setApplyError(null);
    setApplyDone(false);
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyJob) return;
    setApplying(true);
    setApplyError(null);
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(applyJob.id)}/apply`, {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          fullName: appFullName,
          phone: appPhone,
          email: appEmail,
          city: appCity,
          experienceYears: Number(appExp || 0),
          coverMessage: appMessage,
          resumeUrl: appResumeUrl,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setApplyError(data.error || 'تعذر إرسال طلب التقديم.');
        return;
      }
      setApplyDone(true);
      setJobs((prev) =>
        prev.map((j) =>
          j.id === applyJob.id ? { ...j, applicantsCount: j.applicantsCount + 1 } : j
        )
      );
      flashNotice(`تم إرسال طلبك لوظيفة "${applyJob.title}" بنجاح.`);
    } catch {
      setApplyError('تعذر الاتصال بالخادم.');
    } finally {
      setApplying(false);
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setPostingJob(true);
    setPostError(null);
    try {
      const res = await fetch('/api/jobs', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          title: jobTitle,
          companyName,
          companyLogo,
          category: jobCat,
          workType: jobWorkType,
          governorate: jobGov,
          district: jobDistrict,
          salaryMinYer: salaryMin ? Number(salaryMin) : null,
          salaryMaxYer: salaryMax ? Number(salaryMax) : null,
          salaryNegotiable,
          description: jobDesc,
          requirements: jobReqs,
          contactPhone: jobPhone,
          contactEmail: jobEmail,
          deadline: jobDeadline,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPostError(data.error || 'تعذر نشر إعلان الوظيفة.');
        return;
      }
      setJobs((prev) => [data.job, ...prev]);
      setPostModalOpen(false);
      setJobTitle('');
      setCompanyName('');
      setCompanyLogo('');
      setJobDistrict('');
      setSalaryMin('');
      setSalaryMax('');
      setJobDesc('');
      setJobReqs('');
      setJobPhone('');
      setJobEmail('');
      setJobDeadline('');
      flashNotice('تم نشر إعلان الوظيفة بنجاح وأصبح متاحاً للمتقدمين.');
    } catch {
      setPostError('تعذر الاتصال بالخادم.');
    } finally {
      setPostingJob(false);
    }
  };

  const handleToggleJobStatus = async (job: JobListing, status: JobStatus) => {
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(job.id)}`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        setJobs((prev) => prev.map((j) => (j.id === job.id ? { ...j, status } : j)));
        flashNotice('تم تحديث حالة الوظيفة.');
      }
    } catch {
      flashNotice('تعذر تحديث الحالة.');
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        setJobs((prev) => prev.filter((j) => j.id !== jobId));
        setConfirmDeleteJobId(null);
        flashNotice('تم حذف إعلان الوظيفة.');
      }
    } catch {
      flashNotice('تعذر الحذف.');
    }
  };

  const openApplicants = async (job: JobListing) => {
    setInspectJob(job);
    setJobApplicants([]);
    setLoadingApplicants(true);
    try {
      const res = await fetch(
        `/api/jobs/applications?scope=owner&jobId=${encodeURIComponent(job.id)}`,
        { headers: getAuthHeaders(), credentials: 'include' }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.applications)) {
        setJobApplicants(data.applications);
      }
    } catch {
      // ignore
    } finally {
      setLoadingApplicants(false);
    }
  };

  const handleUpdateApplicantStatus = async (
    appId: string,
    status: JobApplicationStatus
  ) => {
    try {
      const res = await fetch(`/api/jobs/applications/${encodeURIComponent(appId)}/status`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        setJobApplicants((prev) => prev.map((a) => (a.id === appId ? { ...a, status } : a)));
        flashNotice('تم تحديث حالة المتقدم.');
      }
    } catch {
      flashNotice('تعذر التحديث.');
    }
  };

  return (
    <section
      dir="rtl"
      data-testid="jobs-view"
      className="max-w-[1440px] mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-5"
    >
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-l from-[#1E293B] via-[#0F172A] to-[#1D4ED8] text-white p-5 sm:p-7 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
            <Briefcase className="w-4 h-4" />
            <span>بوابة الوظائف والتوظيف في كنز اليمن</span>
          </div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold leading-tight">
            الوظائف والفرص المهنية لجميع التخصصات
          </h1>
          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
            اكتشف أحدث فرص العمل في المستشفيات، الشركات، المتاجر، التقنية، التوصيل، المحاسبة، والمهن الحرفية وقدّم مباشرة أو انشر وظيفة جديدة لمنشأتك.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold text-slate-100 tabular-nums">
            <span>{openJobsCount} وظيفة مفتوحة الآن</span>
            <span>{remoteJobsCount} فرصة عمل عن بُعد</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!currentUser) {
              onOpenAuth();
              return;
            }
            setPostModalOpen(true);
          }}
          className="min-h-[46px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#121619] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>أضف إعلان وظيفة</span>
        </button>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 text-xs sm:text-sm font-semibold flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="إغلاق" className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E2DFD7] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('browse')}
          className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
            activeTab === 'browse'
              ? 'bg-[#121619] text-white border-[#121619]'
              : 'bg-white text-[#374151] border-[#D1CEC5] hover:bg-[#FAF9F6]'
          }`}
        >
          تصفح الوظائف ({openJobsCount})
        </button>
        <button
          type="button"
          onClick={() => {
            if (!currentUser) {
              onOpenAuth();
              return;
            }
            setActiveTab('my_apps');
          }}
          className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
            activeTab === 'my_apps'
              ? 'bg-[#121619] text-white border-[#121619]'
              : 'bg-white text-[#374151] border-[#D1CEC5] hover:bg-[#FAF9F6]'
          }`}
        >
          طلباتي الوظيفية
        </button>
        <button
          type="button"
          onClick={() => {
            if (!currentUser) {
              onOpenAuth();
              return;
            }
            setActiveTab('posted');
          }}
          className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
            activeTab === 'posted'
              ? 'bg-[#121619] text-white border-[#121619]'
              : 'bg-white text-[#374151] border-[#D1CEC5] hover:bg-[#FAF9F6]'
          }`}
        >
          إعلاناتي الوظيفية
        </button>
      </div>

      {/* Browse / Posted Jobs */}
      {(activeTab === 'browse' || activeTab === 'posted') && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="rounded-2xl bg-white border border-[#E2DFD7] p-3.5 sm:p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <div className="relative md:col-span-6">
                <Search className="w-4 h-4 text-[#6B7280] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث بالمسمى الوظيفي، اسم الشركة، أو المهارة..."
                  className="w-full min-h-[44px] pr-10 pl-3 rounded-xl border border-[#D1CEC5] text-sm bg-[#FAF9F6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                />
              </div>
              <select
                value={selectedCat}
                onChange={(e) => setSelectedCat(e.target.value as 'all' | JobCategory)}
                aria-label="تصفية حسب المجال"
                className="md:col-span-3 min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm bg-[#FAF9F6]"
              >
                <option value="all">جميع المجالات</option>
                {(Object.keys(JOB_CATEGORY_LABELS) as JobCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {JOB_CATEGORY_LABELS[k]}
                  </option>
                ))}
              </select>
              <select
                value={selectedGov}
                onChange={(e) => setSelectedGov(e.target.value)}
                aria-label="تصفية حسب المحافظة"
                className="md:col-span-3 min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm bg-[#FAF9F6]"
              >
                <option value="all">جميع المحافظات</option>
                {govOptions.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedWorkType('all')}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedWorkType === 'all'
                    ? 'bg-[#121619] text-white border-[#121619]'
                    : 'bg-white text-[#4B5563] border-[#D1CEC5]'
                }`}
              >
                جميع أنواع الدوام
              </button>
              {(Object.keys(JOB_WORK_TYPE_LABELS) as JobWorkType[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSelectedWorkType(k)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedWorkType === k
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                      : 'bg-white text-[#4B5563] border-[#D1CEC5]'
                  }`}
                >
                  {JOB_WORK_TYPE_LABELS[k]}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-52 rounded-2xl kanz-skeleton border border-[#E2DFD7]" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-center text-sm text-rose-800 space-y-3">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void fetchJobs()}
                className="min-h-[40px] px-4 rounded-xl bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                إعادة المحاولة
              </button>
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#E2DFD7] p-10 text-center space-y-2">
              <Briefcase className="w-10 h-10 text-[#9CA3AF] mx-auto" />
              <div className="text-sm font-bold text-[#121619]">لا توجد وظائف مطابقة حالياً</div>
              <p className="text-xs text-[#4B5563]">جرّب توسيع الفلاتر أو أضف إعلان وظيفة جديداً.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredJobs.map((job) => {
                const canManage = Boolean(
                  currentUser && (isAdmin || job.posterId === currentUser.id)
                );
                return (
                  <article
                    key={job.id}
                    className="rounded-2xl bg-white border border-[#E2DFD7] p-4 sm:p-5 flex flex-col gap-3 hover:border-[#1D4ED8]/60 transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-14 h-14 rounded-xl bg-[#F2EFE9] border border-[#E2DFD7] overflow-hidden shrink-0 flex items-center justify-center">
                        {job.companyLogo ? (
                          <img
                            src={job.companyLogo}
                            alt={job.companyName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Building2 className="w-6 h-6 text-[#6B7280]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="text-sm sm:text-base font-extrabold text-[#121619] leading-snug">
                            {job.title}
                          </h2>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 border ${
                              job.status === 'open'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-stone-100 text-stone-600 border-stone-200'
                            }`}
                          >
                            {JOB_STATUS_LABELS[job.status]}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-[#374151] flex items-center gap-1.5">
                          <span className="truncate">{job.companyName}</span>
                          {job.verified && (
                            <BadgeCheck className="w-4 h-4 text-[#0E7C5B] shrink-0" aria-label="جهة موثقة" />
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#4B5563]">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#0E7C5B]" />
                            {job.governorate}
                            {job.district ? ` · ${job.district}` : ''}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 font-bold">
                            {JOB_CATEGORY_LABELS[job.category]}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-bold">
                            {JOB_WORK_TYPE_LABELS[job.workType]}
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-[#4B5563] line-clamp-2 leading-relaxed">
                      {job.description}
                    </p>

                    {job.requirements.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {job.requirements.slice(0, 4).map((req) => (
                          <span
                            key={req}
                            className="px-2 py-0.5 rounded-md bg-[#FAF9F6] border border-[#E2DFD7] text-[11px] text-[#374151]"
                          >
                            {req}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-auto pt-3 border-t border-[#F2EFE9] flex flex-wrap items-center justify-between gap-2.5">
                      <div className="space-y-0.5">
                        <div className="text-xs sm:text-sm font-extrabold text-[#0E7C5B] tabular-nums">
                          {formatSalarySummary(job)}
                        </div>
                        <div className="text-[11px] text-[#6B7280] flex items-center gap-3 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            {job.applicantsCount} متقدم
                          </span>
                          {job.deadline && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              حتى {job.deadline}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => void openApplicants(job)}
                              className="min-h-[38px] px-2.5 rounded-lg bg-[#EEF2FF] border border-[#C7D2FE] text-[#3730A3] text-[11px] font-bold cursor-pointer"
                            >
                              المتقدمون ({job.applicantsCount})
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleToggleJobStatus(
                                  job,
                                  job.status === 'open' ? 'closed' : 'open'
                                )
                              }
                              className="min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] text-[11px] font-bold cursor-pointer"
                            >
                              {job.status === 'open' ? 'إغلاق' : 'إعادة فتح'}
                            </button>
                            {confirmDeleteJobId === job.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteJob(job.id)}
                                  className="min-h-[38px] px-2 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  تأكيد
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteJobId(null)}
                                  className="min-h-[38px] px-2 rounded-lg bg-gray-100 text-[11px] font-bold cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteJobId(job.id)}
                                aria-label="حذف الوظيفة"
                                className="min-w-[38px] min-h-[38px] rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                        {job.contactPhone && (
                          <a
                            href={`tel:${job.contactPhone}`}
                            aria-label={`اتصال بـ ${job.companyName}`}
                            className="min-w-[40px] min-h-[40px] rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] flex items-center justify-center text-[#121619]"
                          >
                            <Phone className="w-4 h-4" />
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={job.status !== 'open'}
                          onClick={() => openApplyModal(job)}
                          className="min-h-[40px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] disabled:bg-stone-300 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{job.status === 'open' ? 'قدّم الآن' : 'مغلقة'}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* My Applications Tab */}
      {activeTab === 'my_apps' && (
        <div className="space-y-3">
          {loadingApps ? (
            <div className="h-40 rounded-2xl kanz-skeleton border border-[#E2DFD7]" />
          ) : myApps.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#E2DFD7] p-10 text-center text-sm text-[#4B5563]">
              لم تتقدم على أي وظيفة بعد. تصفّح الوظائف المتاحة وقدّم الآن!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {myApps.map((app) => (
                <div
                  key={app.id}
                  className="rounded-2xl bg-white border border-[#E2DFD7] p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#121619]">{app.jobTitle}</h3>
                      <div className="text-xs text-[#4B5563]">{app.companyName}</div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 ${APP_STATUS_STYLES[app.status]}`}
                    >
                      {JOB_APP_STATUS_LABELS[app.status]}
                    </span>
                  </div>
                  <p className="text-xs text-[#4B5563] line-clamp-2">{app.coverMessage}</p>
                  <div className="text-[11px] text-[#6B7280] flex items-center justify-between">
                    <span>المدينة: {app.city}</span>
                    <span className="tabular-nums">
                      تاريخ التقديم: {app.createdAt.slice(0, 10)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Apply Modal */}
      {applyJob && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`التقديم على ${applyJob.title}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setApplyJob(null);
          }}
          className="fixed inset-0 z-[110] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[92dvh] rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2DFD7] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold text-[#121619] truncate">
                  التقديم على الوظيفة
                </h3>
                <p className="text-xs text-[#4B5563] truncate">
                  {applyJob.title} · {applyJob.companyName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApplyJob(null)}
                aria-label="إغلاق"
                className="min-w-[40px] min-h-[40px] rounded-xl border border-[#E2DFD7] bg-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {applyDone ? (
              <div className="p-6 text-center space-y-4 kanz-safe-bottom">
                <CheckCircle2 className="w-12 h-12 text-[#0E7C5B] mx-auto" />
                <h4 className="text-base font-extrabold text-[#121619]">
                  تم إرسال طلبك بنجاح
                </h4>
                <p className="text-xs text-[#4B5563]">
                  يمكنك متابعة حالة قبول طلبك من تبويب «طلباتي الوظيفية».
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setApplyJob(null);
                    setActiveTab('my_apps');
                  }}
                  className="min-h-[42px] px-5 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold cursor-pointer"
                >
                  عرض طلباتي
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmitApplication}
                className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1 min-h-0 overscroll-contain kanz-safe-bottom"
              >
                {applyError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 p-3 text-xs font-semibold">
                    {applyError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">الاسم الكامل *</label>
                    <input
                      type="text"
                      required
                      value={appFullName}
                      onChange={(e) => setAppFullName(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">رقم الهاتف *</label>
                    <input
                      type="tel"
                      required
                      value={appPhone}
                      onChange={(e) => setAppPhone(e.target.value)}
                      placeholder="77xxxxxxx"
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm font-mono-num"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">المدينة / المحافظة</label>
                    <input
                      type="text"
                      value={appCity}
                      onChange={(e) => setAppCity(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">سنوات الخبرة</label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={appExp}
                      onChange={(e) => setAppExp(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">البريد (اختياري)</label>
                    <input
                      type="email"
                      value={appEmail}
                      onChange={(e) => setAppEmail(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    نبذة عن خبراتك ومهاراتك *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={appMessage}
                    onChange={(e) => setAppMessage(e.target.value)}
                    placeholder="اكتب باختصار أبرز خبراتك ومؤهلاتك المناسبة لهذه الوظيفة..."
                    className="w-full px-3 py-2 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    رابط السيرة الذاتية أو معرض الأعمال (اختياري، https://)
                  </label>
                  <input
                    type="url"
                    value={appResumeUrl}
                    onChange={(e) => setAppResumeUrl(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={applying}
                  className="w-full min-h-[46px] rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                >
                  {applying ? 'جاري الإرسال...' : 'إرسال طلب التوظيف'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Post New Job Modal */}
      {postModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="نشر إعلان وظيفة جديدة"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPostModalOpen(false);
          }}
          className="fixed inset-0 z-[110] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleCreateJob}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2DFD7] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-extrabold text-[#121619]">
                نشر إعلان وظيفة جديد
              </h3>
              <button
                type="button"
                onClick={() => setPostModalOpen(false)}
                aria-label="إغلاق"
                className="min-w-[40px] min-h-[40px] rounded-xl border border-[#E2DFD7] bg-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1 min-h-0 overscroll-contain kanz-safe-bottom">
              {postError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 p-3 text-xs font-semibold">
                  {postError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">المسمى الوظيفي *</label>
                  <input
                    type="text"
                    required
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="مثال: محاسب مالي / ممرضة / سائق توصيل"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">اسم الشركة أو الجهة *</label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="مثال: مستشفى / متجر / شركة..."
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">المجال</label>
                  <select
                    value={jobCat}
                    onChange={(e) => setJobCat(e.target.value as JobCategory)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm bg-white"
                  >
                    {(Object.keys(JOB_CATEGORY_LABELS) as JobCategory[]).map((k) => (
                      <option key={k} value={k}>
                        {JOB_CATEGORY_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">نوع الدوام</label>
                  <select
                    value={jobWorkType}
                    onChange={(e) => setJobWorkType(e.target.value as JobWorkType)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm bg-white"
                  >
                    {(Object.keys(JOB_WORK_TYPE_LABELS) as JobWorkType[]).map((k) => (
                      <option key={k} value={k}>
                        {JOB_WORK_TYPE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">المحافظة</label>
                  <select
                    value={jobGov}
                    onChange={(e) => setJobGov(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm bg-white"
                  >
                    {Array.from(
                      new Set(['أمانة العاصمة', 'عدن', 'تعز', 'حضرموت', 'إب', 'الحديدة', ...govOptions])
                    ).map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">الحد الأدنى للراتب (ر.ي)</label>
                  <input
                    type="number"
                    min={0}
                    value={salaryMin}
                    onChange={(e) => setSalaryMin(e.target.value)}
                    placeholder="اختياري"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">الحد الأعلى للراتب (ر.ي)</label>
                  <input
                    type="number"
                    min={0}
                    value={salaryMax}
                    onChange={(e) => setSalaryMax(e.target.value)}
                    placeholder="اختياري"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">آخر موعد للتقديم</label>
                  <input
                    type="date"
                    value={jobDeadline}
                    onChange={(e) => setJobDeadline(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-[#121619] cursor-pointer">
                <input
                  type="checkbox"
                  checked={salaryNegotiable}
                  onChange={(e) => setSalaryNegotiable(e.target.checked)}
                  className="w-4 h-4 accent-[#0E7C5B]"
                />
                <span>الراتب قابل للتفاوض حسب الخبرة</span>
              </label>

              <div>
                <label className="block text-xs font-bold mb-1">شعار أو صورة الجهة (اختياري)</label>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <input
                    type="text"
                    value={companyLogo}
                    onChange={(e) => setCompanyLogo(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 min-w-[160px] min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setWebSearchOpen(true)}
                    className="min-h-[44px] px-3 rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] text-[#3730A3] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>بحث صورة Google</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">الوصف الوظيفي والمهام *</label>
                <textarea
                  rows={3}
                  required
                  value={jobDesc}
                  onChange={(e) => setJobDesc(e.target.value)}
                  placeholder="اشرح تفاصيل الدور الوظيفي والمهام اليومية..."
                  className="w-full px-3 py-2 rounded-xl border border-[#D1CEC5] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  المتطلبات والمؤهلات (مفصولة بفاصلة)
                </label>
                <input
                  type="text"
                  value={jobReqs}
                  onChange={(e) => setJobReqs(e.target.value)}
                  placeholder="بكالوريوس، خبرة سنة، إجادة الحاسوب..."
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">هاتف التواصل (اختياري)</label>
                  <input
                    type="tel"
                    value={jobPhone}
                    onChange={(e) => setJobPhone(e.target.value)}
                    placeholder="77xxxxxxx"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">البريد الإلكتروني (اختياري)</label>
                  <input
                    type="email"
                    value={jobEmail}
                    onChange={(e) => setJobEmail(e.target.value)}
                    placeholder="hr@company.com"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={postingJob}
                className="w-full min-h-[46px] rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
              >
                {postingJob ? 'جاري النشر...' : 'نشر إعلان الوظيفة'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Applicants Modal (for poster/admin) */}
      {inspectJob && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`المتقدمون لوظيفة ${inspectJob.title}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectJob(null);
          }}
          className="fixed inset-0 z-[110] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90dvh] rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2DFD7] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold text-[#121619] truncate">
                  المتقدمون للوظيفة
                </h3>
                <p className="text-xs text-[#4B5563] truncate">{inspectJob.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setInspectJob(null)}
                aria-label="إغلاق"
                className="min-w-[40px] min-h-[40px] rounded-xl border border-[#E2DFD7] bg-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1 min-h-0 overscroll-contain kanz-safe-bottom">
              {loadingApplicants ? (
                <div className="h-32 rounded-xl kanz-skeleton" />
              ) : jobApplicants.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#4B5563]">
                  لا يوجد متقدمون لهذه الوظيفة حتى الآن.
                </div>
              ) : (
                jobApplicants.map((app) => (
                  <div
                    key={app.id}
                    className="rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-extrabold text-[#121619]">{app.fullName}</div>
                        <div className="text-xs text-[#4B5563]">
                          {app.city} · خبرة {app.experienceYears} سنوات ·{' '}
                          <span className="font-mono-num">{app.phone}</span>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold shrink-0 ${APP_STATUS_STYLES[app.status]}`}
                      >
                        {JOB_APP_STATUS_LABELS[app.status]}
                      </span>
                    </div>
                    <p className="text-xs text-[#374151] leading-relaxed">{app.coverMessage}</p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {app.resumeUrl && (
                        <a
                          href={app.resumeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[34px] px-2.5 rounded-lg bg-white border border-[#D1CEC5] text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>عرض السيرة الذاتية</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleUpdateApplicantStatus(app.id, 'shortlisted')}
                        className="min-h-[34px] px-2.5 rounded-lg bg-sky-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        تأهيل للمقابلة
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleUpdateApplicantStatus(app.id, 'accepted')}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#0E7C5B] text-white text-[11px] font-bold cursor-pointer"
                      >
                        قبول
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleUpdateApplicantStatus(app.id, 'rejected')}
                        className="min-h-[34px] px-2.5 rounded-lg border border-rose-200 text-rose-700 bg-white text-[11px] font-bold cursor-pointer"
                      >
                        رفض
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <WebMediaSearchModal
        isOpen={webSearchOpen}
        initialMode="image"
        initialQuery={companyName || jobTitle || 'شعار شركة'}
        onClose={() => setWebSearchOpen(false)}
        onSelectImage={(url) => setCompanyLogo(url)}
      />
    </section>
  );
};
