import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getAuthBearerHeaders } from '../services/localAppStorage';
import {
  AlertCircle,
  ArrowUpDown,
  BadgeCheck,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  GraduationCap,
  LocateFixed,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { PlatformUser } from '../types/platform';
import {
  DEFAULT_JOBS_SECTION_CONFIG,
  JOB_APPROVAL_STATUS_LABELS,
  JOB_APP_STATUS_LABELS,
  JOB_CATEGORY_LABELS,
  JOB_PAYMENT_STATUS_LABELS,
  JOB_STATUS_LABELS,
  JOB_WORK_TYPE_LABELS,
  computeJobExpiryIso,
  computeJobFeeSummary,
  formatSalarySummary,
  type JobApplication,
  type JobApplicationStatus,
  type JobCategory,
  type JobListing,
  type JobStatus,
  type JobWorkType,
  type JobsSectionConfig,
} from '../utils/communityHubEngine';
import { WebMediaSearchModal } from './media/WebMediaSearchModal';
import {
  doesGovernorateMatch,
  getGovernorateCenter,
  requestBrowserGeoPosition,
  resolveNearestGovernorate,
  sortItemsByNearestLocation,
  type GeoPoint,
} from '../utils/geoLocationEngine';
import { notifySystem } from '../utils/systemNotifications';

export interface JobsViewProps {
  currentUser: PlatformUser | null;
  governorates?: Array<{ id: string; name: string }>;
  onOpenAuth: () => void;
  externalSearchQuery?: string;
  onExternalSearchChange?: (q: string) => void;
  externalSortBy?: 'newest' | 'deadline' | 'salary' | 'nearest';
  onExternalSortChange?: (s: 'newest' | 'deadline' | 'salary' | 'nearest') => void;
  externalGov?: string;
  onExternalGovChange?: (gov: string) => void;
  userGeoPoint?: GeoPoint | null;
  onUserGeoPointChange?: (pt: GeoPoint) => void;
  hideInnerSearch?: boolean;
  hideInnerGovFilter?: boolean;
}

function getAuthHeaders(): Record<string, string> {
  return getAuthBearerHeaders({ 'Content-Type': 'application/json' });
}

function formatDateShort(iso?: string): string {
  if (!iso) return 'غير محدد';
  const raw = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  return raw;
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
  externalSearchQuery,
  onExternalSearchChange,
  externalSortBy,
  onExternalSortChange,
  externalGov,
  onExternalGovChange,
  userGeoPoint: externalUserGeoPoint,
  onUserGeoPointChange,
  hideInnerSearch = false,
  hideInnerGovFilter = false,
}) => {
  const [activeTab, setActiveTab] = useState<'browse' | 'my_apps' | 'posted'>('browse');
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [myPostedJobs, setMyPostedJobs] = useState<JobListing[]>([]);
  const [jobsConfig, setJobsConfig] = useState<JobsSectionConfig>(DEFAULT_JOBS_SECTION_CONFIG);
  const [jobsQuota, setJobsQuota] = useState<{
    freeAdsPerUser: number;
    publishedCount: number;
    freeAdsRemaining: number;
    isFirstFreeAd: boolean;
    isAdminFree: boolean;
    postingFeeYer: number;
    durationDays: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [localSearchQuery, setLocalSearchQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<'all' | JobCategory>('all');
  const [selectedWorkType, setSelectedWorkType] = useState<'all' | JobWorkType>('all');
  const [localSelectedGov, setLocalSelectedGov] = useState('all');
  const [localUserGeoPoint, setLocalUserGeoPoint] = useState<GeoPoint | null>(null);
  const [nearbyBusy, setNearbyBusy] = useState(false);
  const [quickFilter, setQuickFilter] = useState<'all' | 'featured' | 'closing_soon'>('all');
  const [localSortBy, setLocalSortBy] = useState<'newest' | 'deadline' | 'salary' | 'nearest'>('newest');

  const searchQuery = externalSearchQuery !== undefined ? externalSearchQuery : localSearchQuery;
  const setSearchQuery = onExternalSearchChange || setLocalSearchQuery;
  const sortBy = externalSortBy !== undefined ? externalSortBy : localSortBy;
  const setSortBy = onExternalSortChange || setLocalSortBy;
  const selectedGov = externalGov !== undefined ? externalGov : localSelectedGov;
  const setSelectedGov = onExternalGovChange || setLocalSelectedGov;
  const activeGeoPoint = externalUserGeoPoint !== undefined ? externalUserGeoPoint : localUserGeoPoint;
  const updateGeoPoint = (pt: GeoPoint) => {
    setLocalUserGeoPoint(pt);
    onUserGeoPointChange?.(pt);
  };

  const handleLocateNearby = async () => {
    setNearbyBusy(true);
    const res = await requestBrowserGeoPosition({ timeoutMs: 10000 });
    setNearbyBusy(false);
    if (!res.ok) {
      notifySystem(res.message, 'info');
      return;
    }
    updateGeoPoint(res.coords);
    const resolved = resolveNearestGovernorate(
      res.coords,
      governorates.length > 0 ? governorates : govOptions
    );
    setSelectedGov(resolved.governorate);
    setSortBy('nearest');
    notifySystem(
      resolved.insideYemen
        ? `تم تحديد منطقتك الفعلية: ${resolved.governorate} وفرز الأقرب`
        : `موقعك خارج اليمن — عرض أقرب محافظة: ${resolved.governorate}`,
      'success'
    );
  };

  // Detail modal
  const [detailJob, setDetailJob] = useState<JobListing | null>(null);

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
  const [jobCat, setJobCat] = useState<JobCategory>('admin');
  const [jobWorkType, setJobWorkType] = useState<JobWorkType>('full_time');
  const [jobGov, setJobGov] = useState('أمانة العاصمة');
  const [jobDistrict, setJobDistrict] = useState('');
  const [salaryMin, setSalaryMin] = useState('');
  const [salaryMax, setSalaryMax] = useState('');
  const [salaryNegotiable, setSalaryNegotiable] = useState(true);
  const [jobDesc, setJobDesc] = useState('');
  const [jobReqs, setJobReqs] = useState('');
  const [jobExperience, setJobExperience] = useState('');
  const [jobEducation, setJobEducation] = useState('');
  const [jobPhone, setJobPhone] = useState('');
  const [jobEmail, setJobEmail] = useState('');
  const [jobDurationDays, setJobDurationDays] = useState<number>(30);
  const [jobFeatured, setJobFeatured] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'transfer_ref'>('wallet');
  const [paymentRef, setPaymentRef] = useState('');
  const [postingJob, setPostingJob] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const [webSearchOpen, setWebSearchOpen] = useState(false);

  // Applicants viewer modal (for poster/admin)
  const [inspectJob, setInspectJob] = useState<JobListing | null>(null);
  const [jobApplicants, setJobApplicants] = useState<JobApplication[]>([]);
  const [loadingApplicants, setLoadingApplicants] = useState(false);
  const [confirmDeleteJobId, setConfirmDeleteJobId] = useState<string | null>(null);

  // Renew modal
  const [renewJob, setRenewJob] = useState<JobListing | null>(null);
  const [renewDuration, setRenewDuration] = useState<number>(30);
  const [renewFeatured, setRenewFeatured] = useState(false);
  const [renewBusy, setRenewBusy] = useState(false);
  const [renewError, setRenewError] = useState<string | null>(null);
  const [brokenLogoIds, setBrokenLogoIds] = useState<Record<string, boolean>>({});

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
      if (!res.ok) {
        setError(data.error || 'تعذر تحميل قائمة الوظائف.');
        return;
      }
      setJobs(Array.isArray(data.jobs) ? data.jobs : []);
      if (data.config) {
        setJobsConfig(data.config);
        setJobDurationDays(data.config.defaultDurationDays || 30);
        setRenewDuration(data.config.defaultDurationDays || 30);
      }
      if (currentUser) {
        try {
          const qRes = await fetch('/api/jobs/config', {
            headers: getAuthHeaders(),
            credentials: 'include',
          });
          const qData = await qRes.json().catch(() => ({}));
          if (qRes.ok && qData.quota) {
            setJobsQuota(qData.quota);
          }
        } catch {
          // Non-fatal quota preview error
        }
      } else {
        setJobsQuota(null);
      }
    } catch {
      setError('تعذر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  const fetchMyPostedJobs = useCallback(async () => {
    if (!currentUser) return;
    try {
      const res = await fetch('/api/jobs?mine=true', {
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.jobs)) {
        setMyPostedJobs(data.jobs);
      }
    } catch {
      // ignore
    }
  }, [currentUser]);

  const fetchMyApps = useCallback(async () => {
    if (!currentUser) return;
    setLoadingApps(true);
    try {
      const res = await fetch('/api/jobs/applications?scope=mine', {
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.applications)) {
        setMyApps(data.applications);
      }
    } catch {
      // ignore
    } finally {
      setLoadingApps(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void fetchJobs();
  }, [fetchJobs]);

  useEffect(() => {
    if (activeTab === 'my_apps' && currentUser) void fetchMyApps();
    if (activeTab === 'posted' && currentUser) void fetchMyPostedJobs();
  }, [activeTab, currentUser, fetchMyApps, fetchMyPostedJobs]);

  const govOptions = useMemo(() => {
    const set = new Set<string>(['أمانة العاصمة', 'عدن', 'تعز', 'حضرموت', 'إب', 'الحديدة', 'ذمار', 'مأرب']);
    governorates.forEach((g) => set.add(g.name));
    jobs.forEach((j) => set.add(j.governorate));
    return Array.from(set);
  }, [governorates, jobs]);

  const publicJobs = useMemo(
    () =>
      jobs.filter(
        (j) =>
          !j.isExpired &&
          j.status !== 'closed' &&
          j.approvalStatus !== 'pending_review' &&
          j.approvalStatus !== 'rejected'
      ),
    [jobs]
  );

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const result = publicJobs.filter((j) => {
      if (selectedCat !== 'all' && j.category !== selectedCat) return false;
      if (selectedWorkType !== 'all' && j.workType !== selectedWorkType) return false;
      if (selectedGov !== 'all' && !doesGovernorateMatch(j.governorate, selectedGov)) return false;
      if (quickFilter === 'featured' && !j.featured) return false;
      if (
        quickFilter === 'closing_soon' &&
        (j.daysRemaining === null || j.daysRemaining === undefined || j.daysRemaining > 3)
      ) {
        return false;
      }
      if (q) {
        const hay = `${j.title} ${j.companyName} ${j.governorate} ${j.district || ''} ${j.description} ${j.requirements.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'nearest') {
      const origin =
        activeGeoPoint ||
        (selectedGov !== 'all' ? getGovernorateCenter(selectedGov) : null);
      if (origin) {
        return sortItemsByNearestLocation(result, origin);
      }
    }

    return [...result].sort((a, b) => {
      if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
      if (sortBy === 'deadline') {
        return (a.daysRemaining ?? 9999) - (b.daysRemaining ?? 9999);
      }
      if (sortBy === 'salary') {
        return (b.salaryMaxYer ?? b.salaryMinYer ?? 0) - (a.salaryMaxYer ?? a.salaryMinYer ?? 0);
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  }, [publicJobs, selectedCat, selectedWorkType, selectedGov, quickFilter, searchQuery, sortBy, activeGeoPoint]);

  const kpiStats = useMemo(() => {
    const active = publicJobs.filter((j) => j.status === 'open').length;
    const closingSoon = publicJobs.filter(
      (j) => j.daysRemaining !== null && j.daysRemaining !== undefined && j.daysRemaining <= 3
    ).length;
    const remote = publicJobs.filter((j) => j.workType === 'remote').length;
    return { active, closingSoon, remote };
  }, [publicJobs]);

  const postFeeSummary = useMemo(
    () =>
      computeJobFeeSummary({
        config: jobsConfig,
        featured: jobFeatured,
        isAdmin,
        isFirstFreeAd: Boolean(jobsQuota?.isFirstFreeAd),
      }),
    [jobsConfig, jobFeatured, isAdmin, jobsQuota?.isFirstFreeAd]
  );

  const computedExpiryPreview = useMemo(
    () => formatDateShort(computeJobExpiryIso(jobDurationDays)),
    [jobDurationDays]
  );

  const renewFeeSummary = useMemo(
    () =>
      computeJobFeeSummary({
        config: jobsConfig,
        featured: renewFeatured,
        isAdmin,
      }),
    [jobsConfig, renewFeatured, isAdmin]
  );

  const openApplyModal = (job: JobListing) => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    setDetailJob(null);
    setApplyJob(job);
    setAppFullName(currentUser.name || '');
    setAppPhone(currentUser.phone || '');
    setAppEmail(currentUser.email || '');
    setAppCity(currentUser.governorate || 'أمانة العاصمة');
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
      const res = await fetch(`/api/jobs/${applyJob.id}/apply`, {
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
    } catch {
      setApplyError('تعذر الاتصال بالخادم.');
    } finally {
      setApplying(false);
    }
  };

  const handlePostJob = async (e: React.FormEvent) => {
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
          experienceRequired: jobExperience,
          educationLevel: jobEducation,
          contactPhone: jobPhone,
          contactEmail: jobEmail,
          durationDays: jobDurationDays,
          featured: jobFeatured,
          paymentMethod: postFeeSummary.totalFeeYer > 0 ? paymentMethod : 'free',
          paymentRef:
            postFeeSummary.totalFeeYer > 0 && paymentMethod === 'transfer_ref'
              ? paymentRef
              : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPostError(data.error || 'تعذر نشر إعلان الوظيفة.');
        return;
      }
      const created: JobListing = data.job;
      setPostModalOpen(false);
      setJobTitle('');
      setCompanyLogo('');
      setJobDistrict('');
      setSalaryMin('');
      setSalaryMax('');
      setJobDesc('');
      setJobReqs('');
      setJobExperience('');
      setJobEducation('');
      setPaymentRef('');
      setJobFeatured(false);
      void fetchJobs();
      void fetchMyPostedJobs();
      if (created.approvalStatus === 'pending_review') {
        flashNotice('تم استلام إعلان الوظيفة بنجاح وهو الآن بانتظار مراجعة الإدارة واعتماد الدفع.');
        setActiveTab('posted');
      } else {
        flashNotice('تم نشر إعلان الوظيفة بنجاح وأصبح ظاهراً للمتقدمين.');
      }
    } catch {
      setPostError('تعذر الاتصال بالخادم.');
    } finally {
      setPostingJob(false);
    }
  };

  const handleRenewJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewJob) return;
    setRenewBusy(true);
    setRenewError(null);
    try {
      const res = await fetch(`/api/jobs/${renewJob.id}/renew`, {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          durationDays: renewDuration,
          featured: renewFeatured,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRenewError(data.error || 'تعذر تجديد الإعلان.');
        return;
      }
      setRenewJob(null);
      void fetchJobs();
      void fetchMyPostedJobs();
      flashNotice('تم تجديد مدة عرض الإعلان بنجاح.');
    } catch {
      setRenewError('تعذر الاتصال بالخادم.');
    } finally {
      setRenewBusy(false);
    }
  };

  const handleUpdateJobStatus = async (jobId: string, status: JobStatus) => {
    try {
      const res = await fetch(`/api/jobs/${jobId}`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, status } : j)));
        setMyPostedJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, status } : j)));
        flashNotice('تم تحديث حالة الإعلان.');
      }
    } catch {
      flashNotice('تعذر تحديث حالة الإعلان.');
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    try {
      const res = await fetch(`/api/jobs/${jobId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        setJobs((prev) => prev.filter((j) => j.id !== jobId));
        setMyPostedJobs((prev) => prev.filter((j) => j.id !== jobId));
        setConfirmDeleteJobId(null);
        flashNotice('تم حذف إعلان الوظيفة.');
      }
    } catch {
      flashNotice('تعذر حذف الإعلان.');
    }
  };

  const openInspectApplicants = async (job: JobListing) => {
    setInspectJob(job);
    setLoadingApplicants(true);
    setJobApplicants([]);
    try {
      const res = await fetch(`/api/jobs/applications?scope=employer&jobId=${job.id}`, {
        headers: getAuthHeaders(),
        credentials: 'include',
      });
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

  const handleUpdateApplicantStatus = async (appId: string, status: JobApplicationStatus) => {
    try {
      const res = await fetch(`/api/jobs/applications/${appId}/status`, {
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
      flashNotice('تعذر تحديث حالة المتقدم.');
    }
  };

  const handleShareJob = async (job: JobListing) => {
    const text = `${job.title} — ${job.companyName} (${job.governorate}) | آخر موعد: ${formatDateShort(job.expiresAt || job.deadline)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: job.title, text });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        flashNotice('تم نسخ تفاصيل الوظيفة للمشاركة.');
      }
    } catch {
      // cancelled
    }
  };

  const renderRemainingBadge = (job: JobListing) => {
    if (job.isExpired) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold">
          منتهية
        </span>
      );
    }
    const d = job.daysRemaining;
    if (d === null || d === undefined) {
      return <span className="text-[11px] text-[#6B7280]">مفتوح</span>;
    }
    if (d <= 3) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-300 text-[11px] font-bold tabular-nums">
          <Clock className="w-3 h-3" />
          {d === 1 ? 'آخر يوم' : `${d} أيام`}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0E7C5B] tabular-nums">
        {d === 1
          ? 'متبقي يوم واحد'
          : d === 2
            ? 'متبقي يومان'
            : d >= 3 && d <= 10
              ? `متبقي ${d} أيام`
              : `متبقي ${d} يوماً`}
      </span>
    );
  };

  return (
    <section
      dir="rtl"
      data-testid="jobs-view"
      className="max-w-[1440px] mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-5"
    >
      {/* Sticky Unified Obsidian Top Search, Governorate & Sort Bar (Standalone / Logged-in mode) */}
      {!hideInnerSearch && (
        <div
          data-testid="jobs-top-search-sort-bar"
          className="sticky top-14 md:top-16 z-30 -mx-3.5 sm:-mx-6 -mt-4 sm:-mt-6 bg-[#171614]/95 backdrop-blur-md border-b border-[#2D2922] shadow-sm"
        >
          <div className="max-w-[1440px] mx-auto px-2.5 sm:px-6 py-2.5 flex flex-nowrap items-center gap-1.5 sm:gap-2">
            <div className="relative flex-1 min-w-0 flex items-center bg-white rounded-xl ring-1 ring-white/10 focus-within:ring-2 focus-within:ring-[#C8A24D]">
              <Search className="w-4 h-4 text-[#78716C] absolute right-2.5 sm:right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث بالمسمى الوظيفي، أو الجهة..."
                aria-label="بحث في الوظائف"
                className="w-full min-h-[42px] rounded-xl bg-transparent pr-8 sm:pr-10 pl-8 text-xs sm:text-sm text-[#1C1917] placeholder:text-[#8C8478] focus:outline-none truncate"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-2 w-7 h-7 rounded-lg inline-flex items-center justify-center text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="relative flex items-center shrink-0">
                <MapPin className="w-3.5 h-3.5 text-[#D4AF5A] absolute right-2 sm:right-2.5 pointer-events-none" />
                <select
                  value={selectedGov}
                  onChange={(e) => setSelectedGov(e.target.value)}
                  aria-label="فرز حسب المحافظة"
                  className="min-h-[42px] max-w-[92px] sm:max-w-[160px] rounded-xl border border-[#3B352B] bg-[#221F1B] hover:bg-[#2C2822] text-[#F2ECE1] pr-6 sm:pr-7 pl-1.5 sm:pl-3 text-[11px] sm:text-xs font-bold cursor-pointer"
                >
                  <option value="all" className="text-[#121619] bg-white">كل المحافظات</option>
                  {govOptions.map((g) => (
                    <option key={g} value={g} className="text-[#121619] bg-white">
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                data-testid="jobs-top-nearby-btn"
                onClick={handleLocateNearby}
                disabled={nearbyBusy}
                aria-label="تحديد الأقرب مني"
                title="تحديد منطقتي الحالية وفرز الأقرب"
                className="min-h-[42px] w-[38px] sm:w-auto sm:px-3 rounded-xl border border-[#C8A24D]/45 bg-[#25211A] hover:bg-[#312B22] text-[#E5C97B] text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
              >
                <LocateFixed className={`w-3.5 h-3.5 shrink-0 ${nearbyBusy ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline whitespace-nowrap">الأقرب</span>
              </button>
            </div>
            <div className="relative flex items-center shrink-0">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#D4AF5A] absolute right-2 sm:right-3 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => {
                  const next = e.target.value as 'newest' | 'deadline' | 'salary' | 'nearest';
                  setSortBy(next);
                  if (next === 'nearest' && !activeGeoPoint) {
                    void handleLocateNearby();
                  }
                }}
                aria-label="ترتيب الوظائف"
                className="min-h-[42px] max-w-[84px] sm:max-w-none rounded-xl border border-[#3B352B] bg-[#221F1B] hover:bg-[#2C2822] text-[#F2ECE1] pr-6 sm:pr-8 pl-1.5 sm:pl-3 text-[11px] sm:text-xs font-bold cursor-pointer"
              >
                <option value="newest" className="text-[#121619] bg-white">الأحدث</option>
                <option value="nearest" className="text-[#121619] bg-white">الأقرب لموقعي</option>
                <option value="deadline" className="text-[#121619] bg-white">الأقرب إغلاقاً</option>
                <option value="salary" className="text-[#121619] bg-white">الأعلى راتباً</option>
              </select>
            </div>
            {(searchQuery.trim() ||
              sortBy !== 'newest' ||
              selectedGov !== 'all' ||
              selectedCat !== 'all' ||
              selectedWorkType !== 'all' ||
              quickFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSortBy('newest');
                  setSelectedGov('all');
                  setSelectedCat('all');
                  setSelectedWorkType('all');
                  setQuickFilter('all');
                }}
                className="min-h-[42px] px-3 rounded-xl bg-[#C8A24D] text-[#171614] hover:bg-[#B89038] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إعادة ضبط</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Editorial YemenHR-style Header */}
      <div className="rounded-2xl bg-[#121619] text-[#F5F2EB] border border-[#272D33] p-5 sm:p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D4A459]">
            <Briefcase className="w-4 h-4" />
            <span>بوابة الوظائف الرسمية • سوق العمل اليمني</span>
          </div>
          <h1 className="text-xl sm:text-2xl lg:text-[28px] font-extrabold leading-tight">
            إعلانات الوظائف والفرص المهنية في اليمن
          </h1>
          <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
            قائمة محدثة يومياً للوظائف في الشركات والمستشفيات والمنظمات والمتاجر، مرتبة بتاريخ النشر وآخر موعد للتقديم.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              {kpiStats.active === 1
                ? 'وظيفة نشطة واحدة'
                : kpiStats.active === 2
                  ? 'وظيفتان نشطتان'
                  : kpiStats.active >= 3 && kpiStats.active <= 10
                    ? `${kpiStats.active} وظائف نشطة`
                    : `${kpiStats.active} وظيفة نشطة`}
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <Clock className="w-3.5 h-3.5" />
              {kpiStats.closingSoon} تنتهي قريباً
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
              {kpiStats.remote} عمل عن بُعد
            </span>
          </div>
        </div>

        <div className="flex flex-col items-stretch sm:items-end gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="open-post-job-btn"
            onClick={() => {
              if (!currentUser) {
                onOpenAuth();
                return;
              }
              setJobGov(currentUser.governorate || 'أمانة العاصمة');
              setJobPhone(currentUser.phone || '');
              setCompanyName(
                currentUser.storeName || currentUser.medicalEntityName || currentUser.name || ''
              );
              setPostError(null);
              setPostModalOpen(true);
            }}
            className="min-h-[46px] px-5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B664A] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>نشر إعلان وظيفة</span>
          </button>
          <span className="text-[11px] text-[#CBD5E1] text-center sm:text-left tabular-nums">
            {jobsConfig.enabled
              ? isAdmin && jobsConfig.allowFreeForAdmins
                ? 'النشر مجاني لحساب الإدارة'
                : jobsQuota?.isFirstFreeAd
                  ? `إعلانك الأول مجاني • ثم ${jobsConfig.postingFeeYer.toLocaleString('en-US')} ر.ي لكل إعلان/تجديد • يُحذف تلقائياً بعد ${jobsConfig.defaultDurationDays} يوماً`
                  : jobsConfig.postingFeeYer > 0
                    ? `أول إعلان مجاني • الإعلان التالي/التجديد: ${jobsConfig.postingFeeYer.toLocaleString('en-US')} ر.ي • يُحذف تلقائياً بعد ${jobsConfig.defaultDurationDays} يوماً`
                    : `نشر مجاني • مدة العرض ${jobsConfig.defaultDurationDays} يوماً`
              : 'النشر متوقف مؤقتاً من الإدارة'}
          </span>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 text-xs sm:text-sm font-semibold flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E2DFD7] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('browse')}
          className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
            activeTab === 'browse'
              ? 'bg-[#121619] text-white border-[#121619]'
              : 'bg-white text-[#374151] border-[#D1CEC5] hover:bg-[#FAF9F6]'
          }`}
        >
          جميع الوظائف المتاحة ({publicJobs.length})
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
          className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
            activeTab === 'my_apps'
              ? 'bg-[#121619] text-white border-[#121619]'
              : 'bg-white text-[#374151] border-[#D1CEC5] hover:bg-[#FAF9F6]'
          }`}
        >
          طلباتي المرسلة
        </button>
        {currentUser && (
          <button
            type="button"
            onClick={() => setActiveTab('posted')}
            className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
              activeTab === 'posted'
                ? 'bg-[#121619] text-white border-[#121619]'
                : 'bg-white text-[#374151] border-[#D1CEC5] hover:bg-[#FAF9F6]'
            }`}
          >
            وظائفي المنشورة ({myPostedJobs.length})
          </button>
        )}
      </div>

      {/* BROWSE TAB (YemenHR-style Structured Board) */}
      {activeTab === 'browse' && (
        <div className="space-y-4">
          {/* Slim Single-Row Hairline Filter Bar (no duplicate search or sort boxes) */}
          <div
            id="jobs-filters-bar"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[#E2DFD7] pb-3 scroll-mt-20"
          >
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
              {!hideInnerGovFilter && hideInnerSearch && (
                <select
                  value={selectedGov}
                  onChange={(e) => setSelectedGov(e.target.value)}
                  aria-label="المحافظة"
                  className="min-h-[38px] px-3 rounded-lg border border-[#D1CEC5] text-xs font-semibold bg-white text-[#121619] cursor-pointer shrink-0"
                >
                  <option value="all">كل المحافظات</option>
                  {govOptions.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={selectedCat}
                onChange={(e) => setSelectedCat(e.target.value as 'all' | JobCategory)}
                aria-label="القطاع"
                className="min-h-[38px] px-3 rounded-lg border border-[#D1CEC5] text-xs font-semibold bg-white text-[#121619] cursor-pointer shrink-0"
              >
                <option value="all">كل القطاعات</option>
                {(Object.keys(JOB_CATEGORY_LABELS) as JobCategory[]).map((c) => (
                  <option key={c} value={c}>
                    {JOB_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>

              <select
                value={selectedWorkType}
                onChange={(e) => setSelectedWorkType(e.target.value as 'all' | JobWorkType)}
                aria-label="نوع الدوام"
                className="min-h-[38px] px-3 rounded-lg border border-[#D1CEC5] text-xs font-semibold bg-white text-[#121619] cursor-pointer shrink-0"
              >
                <option value="all">كل أنواع الدوام</option>
                {(Object.keys(JOB_WORK_TYPE_LABELS) as JobWorkType[]).map((w) => (
                  <option key={w} value={w}>
                    {JOB_WORK_TYPE_LABELS[w]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { id: 'all', label: 'الكل' },
                { id: 'featured', label: 'مميزة' },
                { id: 'closing_soon', label: 'تنتهي قريباً' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setQuickFilter(opt.id as 'all' | 'featured' | 'closing_soon')}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-bold border whitespace-nowrap shrink-0 transition cursor-pointer ${
                    quickFilter === opt.id
                      ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                      : 'bg-white text-[#374151] border-[#D1CEC5] hover:bg-[#FAF9F6]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              <span className="text-xs text-[#6B7280] font-mono-num tabular-nums pr-1 whitespace-nowrap">
                · {filteredJobs.length} نتيجة
              </span>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 p-4 text-sm font-medium">
              {error}
            </div>
          )}

          {loading ? (
            <div className="rounded-xl border border-[#E2DFD7] bg-white overflow-hidden">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-20 border-b border-[#F0EDE6] animate-pulse bg-[#FAFAF8]"
                />
              ))}
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="rounded-xl bg-white border border-[#E2DFD7] p-10 text-center space-y-2">
              <Briefcase className="w-9 h-9 text-[#9CA3AF] mx-auto" />
              <div className="text-base font-bold text-[#121619]">
                لا توجد وظائف مطابقة لخيارات البحث حالياً
              </div>
              <p className="text-xs text-[#4B5563]">
                جرّب مسح بعض الفلاتر أو العودة لاحقاً لمتابعة الإعلانات الجديدة.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-white border border-[#E2DFD7] overflow-hidden shadow-xs">
              {/* Desktop YemenHR-style Table Header */}
              <div className="hidden lg:grid lg:grid-cols-12 items-center gap-3 px-4 py-3 bg-[#121619] text-[#F5F2EB] text-xs font-bold border-b border-[#272D33]">
                <div className="col-span-4">المسمى الوظيفي والجهة المعلنة</div>
                <div className="col-span-2">المحافظة / القطاع</div>
                <div className="col-span-1">الدوام</div>
                <div className="col-span-1">النشر</div>
                <div className="col-span-2">آخر موعد / المتبقي</div>
                <div className="col-span-2 text-center">الإجراء</div>
              </div>

              {/* Job Rows */}
              <div className="divide-y divide-[#ECE8DF]">
                {filteredJobs.map((job) => {
                  const isFeatured = Boolean(job.featured);
                  return (
                    <article
                      key={job.id}
                      onClick={() => setDetailJob(job)}
                      className={`group grid grid-cols-1 lg:grid-cols-12 items-start lg:items-center gap-3 px-4 py-3.5 transition-colors cursor-pointer ${
                        isFeatured
                          ? 'bg-[#FFFDF7] hover:bg-[#FFF9EA] border-r-4 border-r-[#D4A459]'
                          : 'bg-white hover:bg-[#F8FAF9] border-r-4 border-r-transparent'
                      }`}
                    >
                      {/* Title & Company */}
                      <div className="lg:col-span-4 flex items-start gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-lg border border-[#E2DFD7] bg-[#F5F2EB] overflow-hidden shrink-0 flex items-center justify-center">
                          {job.companyLogo && !brokenLogoIds[job.id] ? (
                            <img
                              src={job.companyLogo}
                              alt={job.companyName}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenLogoIds((prev) => ({
                                  ...prev,
                                  [job.id]: true,
                                }))
                              }
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Building2 className="w-5 h-5 text-[#0E7C5B]" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h2 className="text-sm font-extrabold text-[#121619] group-hover:text-[#0E7C5B] transition-colors leading-snug">
                              {job.title}
                            </h2>
                            {isFeatured && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#92400E] bg-[#FEF3C7] border border-[#FCD34D] px-1.5 py-0.5 rounded">
                                <Sparkles className="w-2.5 h-2.5" />
                                مميزة
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 text-xs font-semibold text-[#4B5563] truncate">
                            <span className="truncate">{job.companyName}</span>
                            {job.verified && (
                              <BadgeCheck className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] font-bold text-[#0E7C5B] tabular-nums lg:hidden">
                            {formatSalarySummary(job)}
                          </div>
                        </div>
                      </div>

                      {/* Location & Sector */}
                      <div className="lg:col-span-2 text-xs space-y-0.5">
                        <div className="flex items-center gap-1 font-semibold text-[#121619]">
                          <MapPin className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                          <span>
                            {job.governorate}
                            {job.district ? ` - ${job.district}` : ''}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#5B646D]">
                          {JOB_CATEGORY_LABELS[job.category]}
                        </div>
                      </div>

                      {/* Work Type */}
                      <div className="lg:col-span-1 text-xs">
                        <span className="inline-block px-2 py-0.5 rounded bg-[#F4F2EC] text-[#121619] border border-[#E2DFD7] text-[11px] font-bold">
                          {JOB_WORK_TYPE_LABELS[job.workType]}
                        </span>
                      </div>

                      {/* Posted Date */}
                      <div className="hidden lg:block lg:col-span-1 text-[11px] text-[#4B5563] font-mono-num">
                        {formatDateShort(job.createdAt)}
                      </div>

                      {/* Deadline / Expiry / Days Left */}
                      <div className="lg:col-span-2 flex lg:flex-col items-center lg:items-start justify-between gap-1 text-xs">
                        <div className="flex items-center gap-1 text-[#121619] font-mono-num font-semibold text-[11px]">
                          <Calendar className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                          <span>{formatDateShort(job.expiresAt || job.deadline)}</span>
                        </div>
                        {renderRemainingBadge(job)}
                      </div>

                      {/* Action */}
                      <div className="lg:col-span-2 flex items-center justify-between lg:justify-center gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-[#F0EDE6] w-full">
                        <span className="text-[11px] text-[#5B646D] lg:hidden tabular-nums">
                          {job.applicantsCount} متقدم
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDetailJob(job);
                            }}
                            className="min-h-[36px] px-3 rounded-lg border border-[#D1CEC5] hover:bg-[#FAF9F6] text-xs font-bold text-[#121619] cursor-pointer"
                          >
                            التفاصيل
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openApplyModal(job);
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-[#0E7C5B] hover:bg-[#0B664A] text-white text-xs font-bold cursor-pointer"
                          >
                            تقديم
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MY APPLICATIONS TAB */}
      {activeTab === 'my_apps' && (
        <div className="space-y-3">
          {loadingApps ? (
            <div className="p-8 text-center text-sm text-[#4B5563]">جاري تحميل طلباتك...</div>
          ) : myApps.length === 0 ? (
            <div className="rounded-xl bg-white border border-[#E2DFD7] p-8 text-center space-y-2">
              <Briefcase className="w-8 h-8 text-[#9CA3AF] mx-auto" />
              <div className="text-sm font-bold">لم تقدّم على أي وظيفة بعد</div>
            </div>
          ) : (
            myApps.map((app) => (
              <div
                key={app.id}
                className="rounded-xl bg-white border border-[#E2DFD7] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-sm font-extrabold text-[#121619]">{app.jobTitle}</div>
                  <div className="text-xs text-[#4B5563]">
                    {app.companyName} · {app.city} · خبرة {app.experienceYears} سنوات
                  </div>
                  <div className="text-[11px] text-[#6B7280] font-mono-num">
                    تاريخ التقديم: {formatDateShort(app.createdAt)}
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-lg border text-xs font-bold self-start sm:self-center ${APP_STATUS_STYLES[app.status]}`}
                >
                  {JOB_APP_STATUS_LABELS[app.status]}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* MY POSTED JOBS TAB */}
      {activeTab === 'posted' && (
        <div className="space-y-3">
          {myPostedJobs.length === 0 ? (
            <div className="rounded-xl bg-white border border-[#E2DFD7] p-8 text-center space-y-2">
              <Briefcase className="w-8 h-8 text-[#9CA3AF] mx-auto" />
              <div className="text-sm font-bold">لا توجد وظائف منشورة من حسابك بعد</div>
            </div>
          ) : (
            myPostedJobs.map((job) => (
              <div
                key={job.id}
                className="rounded-xl bg-white border border-[#E2DFD7] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-[#121619]">{job.title}</span>
                    {job.featured && (
                      <span className="text-[10px] font-bold bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D] px-2 py-0.5 rounded">
                        مميزة
                      </span>
                    )}
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#F4F2EC] text-[#121619] border border-[#D1CEC5]">
                      {JOB_STATUS_LABELS[job.status]}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                        job.approvalStatus === 'pending_review'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : job.approvalStatus === 'rejected'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      }`}
                    >
                      {JOB_APPROVAL_STATUS_LABELS[job.approvalStatus || 'approved']}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-50 text-slate-700 border border-slate-200">
                      {JOB_PAYMENT_STATUS_LABELS[job.paymentStatus || 'free']}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#4B5563]">
                    <span>{job.companyName}</span>
                    <span>• {job.governorate}</span>
                    <span className="font-mono-num">
                      • ينتهي: {formatDateShort(job.expiresAt || job.deadline)}
                    </span>
                    <span>• {renderRemainingBadge(job)}</span>
                    <span className="font-semibold text-[#0E7C5B]">
                      • {job.applicantsCount} متقدم
                    </span>
                  </div>

                  {job.adminNote && (
                    <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 inline-flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>ملاحظة الإدارة: {job.adminNote}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void openInspectApplicants(job)}
                    className="min-h-[38px] px-3 rounded-lg bg-[#0E7C5B]/10 text-[#0E7C5B] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>المتقدمون ({job.applicantsCount})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenewJob(job);
                      setRenewDuration(jobsConfig.defaultDurationDays || 30);
                      setRenewFeatured(Boolean(job.featured));
                      setRenewError(null);
                    }}
                    className="min-h-[38px] px-3 rounded-lg border border-[#D4A459] bg-[#FEF9EC] text-[#92400E] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>تجديد المدة</span>
                  </button>
                  <select
                    value={job.status}
                    onChange={(e) => void handleUpdateJobStatus(job.id, e.target.value as JobStatus)}
                    className="min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] text-xs font-bold bg-white"
                  >
                    <option value="open">متاحة</option>
                    <option value="paused">موقوفة</option>
                    <option value="closed">مغلقة</option>
                  </select>
                  {confirmDeleteJobId === job.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDeleteJob(job.id)}
                        className="min-h-[38px] px-2.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        تأكيد
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteJobId(null)}
                        className="min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] text-xs cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteJobId(job.id)}
                      className="min-h-[38px] w-[38px] rounded-lg border border-rose-200 text-rose-600 flex items-center justify-center cursor-pointer"
                      aria-label="حذف الإعلان"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* JOB DETAIL MODAL */}
      {detailJob && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={() => setDetailJob(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E2DFD7] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-[#121619] text-[#F5F2EB] px-5 py-4 flex items-start justify-between gap-3 z-10">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base sm:text-lg font-extrabold leading-snug">
                    {detailJob.title}
                  </h3>
                  {detailJob.featured && (
                    <span className="text-[10px] font-bold bg-[#D4A459] text-[#121619] px-2 py-0.5 rounded">
                      وظيفة مميزة
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-xs text-[#CBD5E1]">
                  <span>{detailJob.companyName}</span>
                  {detailJob.verified && <BadgeCheck className="w-4 h-4 text-[#34D399]" />}
                  <span>• {detailJob.governorate}{detailJob.district ? ` - ${detailJob.district}` : ''}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailJob(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Key Metadata Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="rounded-xl bg-[#FAFAF8] border border-[#E2DFD7] p-3">
                  <div className="text-[#6B7280] mb-0.5">نوع الدوام</div>
                  <div className="font-bold text-[#121619]">{JOB_WORK_TYPE_LABELS[detailJob.workType]}</div>
                </div>
                <div className="rounded-xl bg-[#FAFAF8] border border-[#E2DFD7] p-3">
                  <div className="text-[#6B7280] mb-0.5">القطاع</div>
                  <div className="font-bold text-[#121619]">{JOB_CATEGORY_LABELS[detailJob.category]}</div>
                </div>
                <div className="rounded-xl bg-[#FAFAF8] border border-[#E2DFD7] p-3">
                  <div className="text-[#6B7280] mb-0.5">تاريخ النشر</div>
                  <div className="font-bold text-[#121619] font-mono-num">{formatDateShort(detailJob.createdAt)}</div>
                </div>
                <div className="rounded-xl bg-[#FAFAF8] border border-[#E2DFD7] p-3">
                  <div className="text-[#6B7280] mb-0.5">تاريخ الانتهاء</div>
                  <div className="font-bold text-[#B45309] font-mono-num">
                    {formatDateShort(detailJob.expiresAt || detailJob.deadline)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0E7C5B]/8 border border-[#0E7C5B]/20 px-4 py-3">
                <div>
                  <div className="text-[11px] text-[#065F46] font-semibold">الراتب المتوقع</div>
                  <div className="text-sm font-extrabold text-[#0E7C5B] tabular-nums">
                    {formatSalarySummary(detailJob)}
                  </div>
                </div>
                <div className="text-left space-y-1">
                  {renderRemainingBadge(detailJob)}
                  <div className="text-[11px] text-[#4B5563] tabular-nums">
                    {detailJob.applicantsCount} متقدم حتى الآن
                  </div>
                </div>
              </div>

              {(detailJob.experienceRequired || detailJob.educationLevel) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {detailJob.experienceRequired && (
                    <div className="flex items-center gap-2 rounded-lg border border-[#E2DFD7] px-3 py-2">
                      <Briefcase className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                      <span><strong>الخبرة:</strong> {detailJob.experienceRequired}</span>
                    </div>
                  )}
                  {detailJob.educationLevel && (
                    <div className="flex items-center gap-2 rounded-lg border border-[#E2DFD7] px-3 py-2">
                      <GraduationCap className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                      <span><strong>المؤهل:</strong> {detailJob.educationLevel}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <h4 className="text-sm font-extrabold text-[#121619]">الوصف الوظيفي والمهام</h4>
                <p className="text-sm text-[#374151] leading-relaxed whitespace-pre-line">
                  {detailJob.description}
                </p>
              </div>

              {detailJob.requirements.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-extrabold text-[#121619]">الشروط والمتطلبات</h4>
                  <ul className="space-y-1.5 text-sm text-[#374151] list-disc pr-5">
                    {detailJob.requirements.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}

              {(detailJob.contactPhone || detailJob.contactEmail) && (
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#ECE8DF] text-xs">
                  {detailJob.contactPhone && (
                    <a
                      href={`tel:${detailJob.contactPhone}`}
                      className="inline-flex items-center gap-1.5 text-[#0E7C5B] font-bold hover:underline font-mono-num"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      {detailJob.contactPhone}
                    </a>
                  )}
                  {detailJob.contactEmail && (
                    <a
                      href={`mailto:${detailJob.contactEmail}`}
                      className="inline-flex items-center gap-1.5 text-[#0E7C5B] font-bold hover:underline"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {detailJob.contactEmail}
                    </a>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => openApplyModal(detailJob)}
                  className="flex-1 min-h-[46px] rounded-xl bg-[#0E7C5B] hover:bg-[#0B664A] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>التقديم على هذه الوظيفة</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareJob(detailJob)}
                  className="min-h-[46px] px-4 rounded-xl border border-[#D1CEC5] hover:bg-[#FAF9F6] text-sm font-bold text-[#121619] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>مشاركة</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* APPLY MODAL */}
      {applyJob && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={() => setApplyJob(null)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E2DFD7] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white border-b border-[#E2DFD7] px-5 py-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-[#121619] truncate">
                  التقديم: {applyJob.title}
                </h3>
                <p className="text-xs text-[#4B5563] truncate">{applyJob.companyName}</p>
              </div>
              <button
                type="button"
                onClick={() => setApplyJob(null)}
                className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {applyDone ? (
              <div className="p-6 text-center space-y-3">
                <CheckCircle2 className="w-12 h-12 text-[#0E7C5B] mx-auto" />
                <div className="text-lg font-extrabold text-[#121619]">تم إرسال طلبك بنجاح</div>
                <p className="text-xs text-[#4B5563]">
                  يمكنك متابعة حالة الطلب من تبويب «طلباتي المرسلة».
                </p>
                <button
                  type="button"
                  onClick={() => setApplyJob(null)}
                  className="min-h-[42px] px-6 rounded-xl bg-[#121619] text-white text-sm font-bold cursor-pointer"
                >
                  حسناً
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitApplication} className="p-5 space-y-3">
                {applyError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 text-xs font-semibold">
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
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">رقم الهاتف *</label>
                    <input
                      type="tel"
                      required
                      value={appPhone}
                      onChange={(e) => setAppPhone(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm font-mono-num"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">المحافظة / المدينة *</label>
                    <input
                      type="text"
                      required
                      value={appCity}
                      onChange={(e) => setAppCity(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm"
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
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">البريد الإلكتروني (اختياري)</label>
                  <input
                    type="email"
                    value={appEmail}
                    onChange={(e) => setAppEmail(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">رابط السيرة الذاتية https:// (اختياري)</label>
                  <input
                    type="url"
                    dir="ltr"
                    value={appResumeUrl}
                    onChange={(e) => setAppResumeUrl(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">رسالة التقديم ونبذة عن خبرتك *</label>
                  <textarea
                    required
                    rows={3}
                    value={appMessage}
                    onChange={(e) => setAppMessage(e.target.value)}
                    className="w-full p-3 rounded-lg border border-[#D1CEC5] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={applying}
                  className="w-full min-h-[44px] rounded-xl bg-[#0E7C5B] hover:bg-[#0B664A] text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                >
                  {applying ? 'جاري إرسال الطلب...' : 'إرسال طلب التقديم'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* POST JOB MODAL (With Fees, Duration Presets, Expiry Preview & Payment Method) */}
      {postModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={() => setPostModalOpen(false)}
        >
          <form
            onSubmit={handlePostJob}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white border border-[#E2DFD7] shadow-2xl"
          >
            <div className="sticky top-0 bg-white border-b border-[#E2DFD7] px-5 py-4 flex items-center justify-between z-10">
              <div>
                <h3 className="text-base font-extrabold text-[#121619]">نشر إعلان وظيفة جديد</h3>
                <p className="text-xs text-[#5B646D]">
                  حدد تفاصيل الوظيفة، مدة عرض الإعلان، وخيار التمييز.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPostModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {postError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 text-xs font-semibold">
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
                    placeholder="مثال: محاسب مالي / صيدلي"
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">اسم الجهة / الشركة *</label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">القطاع</label>
                  <select
                    value={jobCat}
                    onChange={(e) => setJobCat(e.target.value as JobCategory)}
                    className="w-full min-h-[42px] px-2.5 rounded-lg border border-[#D1CEC5] text-sm bg-white"
                  >
                    {(Object.keys(JOB_CATEGORY_LABELS) as JobCategory[]).map((c) => (
                      <option key={c} value={c}>
                        {JOB_CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">نوع الدوام</label>
                  <select
                    value={jobWorkType}
                    onChange={(e) => setJobWorkType(e.target.value as JobWorkType)}
                    className="w-full min-h-[42px] px-2.5 rounded-lg border border-[#D1CEC5] text-sm bg-white"
                  >
                    {(Object.keys(JOB_WORK_TYPE_LABELS) as JobWorkType[]).map((w) => (
                      <option key={w} value={w}>
                        {JOB_WORK_TYPE_LABELS[w]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">المحافظة</label>
                  <select
                    value={jobGov}
                    onChange={(e) => setJobGov(e.target.value)}
                    className="w-full min-h-[42px] px-2.5 rounded-lg border border-[#D1CEC5] text-sm bg-white"
                  >
                    {govOptions.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">المديرية / الحي</label>
                  <input
                    type="text"
                    value={jobDistrict}
                    onChange={(e) => setJobDistrict(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">الخبرة المطلوبة</label>
                  <input
                    type="text"
                    value={jobExperience}
                    onChange={(e) => setJobExperience(e.target.value)}
                    placeholder="مثال: سنتان"
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">المؤهل العلمي</label>
                  <input
                    type="text"
                    value={jobEducation}
                    onChange={(e) => setJobEducation(e.target.value)}
                    placeholder="بكالوريوس..."
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">الحد الأدنى للراتب (ر.ي)</label>
                  <input
                    type="number"
                    min={0}
                    value={salaryMin}
                    onChange={(e) => setSalaryMin(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">الحد الأعلى للراتب (ر.ي)</label>
                  <input
                    type="number"
                    min={0}
                    value={salaryMax}
                    onChange={(e) => setSalaryMax(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={salaryNegotiable}
                  onChange={(e) => setSalaryNegotiable(e.target.checked)}
                  className="w-4 h-4 accent-[#0E7C5B]"
                />
                <span>الراتب قابل للتفاوض حسب الخبرة</span>
              </label>

              <div>
                <label className="block text-xs font-bold mb-1">الوصف الوظيفي والمهام *</label>
                <textarea
                  required
                  rows={3}
                  value={jobDesc}
                  onChange={(e) => setJobDesc(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#D1CEC5] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">المتطلبات والشروط (مفصولة بفاصلة)</label>
                <input
                  type="text"
                  value={jobReqs}
                  onChange={(e) => setJobReqs(e.target.value)}
                  placeholder="خبرة سنتين، إجادة الحاسوب، تحمل ضغط العمل..."
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">هاتف التواصل</label>
                  <input
                    type="tel"
                    value={jobPhone}
                    onChange={(e) => setJobPhone(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">بريد استقبال الطلبات</label>
                  <input
                    type="email"
                    value={jobEmail}
                    onChange={(e) => setJobEmail(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D1CEC5] text-sm"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="url"
                  dir="ltr"
                  value={companyLogo}
                  onChange={(e) => setCompanyLogo(e.target.value)}
                  placeholder="رابط شعار الشركة (اختياري)"
                  className="flex-1 min-h-[40px] px-3 rounded-lg border border-[#D1CEC5] text-xs"
                />
                <button
                  type="button"
                  onClick={() => setWebSearchOpen(true)}
                  className="min-h-[40px] px-3 rounded-lg border border-[#D1CEC5] text-xs font-bold cursor-pointer"
                >
                  بحث شعار
                </button>
              </div>

              {/* Duration & Expiry + Featured + Fee Breakdown */}
              <div className="rounded-xl border border-[#D4A459]/50 bg-[#FFFDF7] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-extrabold text-[#121619]">
                    مدة عرض الإعلان وتاريخ الانتهاء
                  </div>
                  <span className="text-xs font-bold text-[#0E7C5B] font-mono-num">
                    ينتهي تلقائياً بتاريخ: {computedExpiryPreview}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {jobsConfig.allowedDurationsDays.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setJobDurationDays(d)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        jobDurationDays === d
                          ? 'bg-[#121619] text-white border-[#121619]'
                          : 'bg-white text-[#121619] border-[#D1CEC5]'
                      }`}
                    >
                      {d} يوم
                    </button>
                  ))}
                </div>

                <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-white border border-[#FCD34D] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={jobFeatured}
                    onChange={(e) => setJobFeatured(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-[#D4A459]"
                  />
                  <div className="text-xs">
                    <div className="font-extrabold text-[#92400E]">
                      تثبيت وتمييز الإعلان في أعلى قائمة الوظائف
                    </div>
                    <div className="text-[#5B646D]">
                      {isAdmin && jobsConfig.allowFreeForAdmins
                        ? 'مجاني لحساب الإدارة'
                        : `+${jobsConfig.featuredFeeYer.toLocaleString('en-US')} ر.ي`}
                    </div>
                  </div>
                </label>

                {/* Pricing Summary */}
                <div className="rounded-lg bg-white border border-[#E2DFD7] p-3 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[#5B646D]">رسوم نشر الإعلان ({jobDurationDays} يوم)</span>
                    <span className="font-bold font-mono-num">
                      {postFeeSummary.feeYer.toLocaleString('en-US')} ر.ي
                    </span>
                  </div>
                  {jobFeatured && (
                    <div className="flex justify-between">
                      <span className="text-[#5B646D]">رسوم التمييز والتثبيت بالأعلى</span>
                      <span className="font-bold font-mono-num">
                        {postFeeSummary.featuredFeeYer.toLocaleString('en-US')} ر.ي
                      </span>
                    </div>
                  )}
                  <div className="pt-1.5 border-t border-[#ECE8DF] flex justify-between text-sm font-extrabold">
                    <span>الإجمالي المطلوب</span>
                    <span className="text-[#0E7C5B] font-mono-num">
                      {postFeeSummary.totalFeeYer === 0
                        ? 'مجاني'
                        : `${postFeeSummary.totalFeeYer.toLocaleString('en-US')} ر.ي`}
                    </span>
                  </div>
                </div>

                {/* Payment Method */}
                {postFeeSummary.totalFeeYer > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-[#121619]">طريقة سداد رسوم النشر:</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {jobsConfig.allowWalletPayment && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('wallet')}
                          className={`p-2.5 rounded-lg border text-right text-xs cursor-pointer ${
                            paymentMethod === 'wallet'
                              ? 'border-[#0E7C5B] bg-[#0E7C5B]/10 font-bold'
                              : 'border-[#D1CEC5] bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <Wallet className="w-4 h-4 text-[#0E7C5B]" />
                            <span>خصم من رصيد المحفظة</span>
                          </div>
                          <div className="text-[11px] text-[#5B646D] mt-0.5 font-mono-num">
                            رصيدك: {Math.round(currentUser?.walletBalance || 0).toLocaleString('en-US')} ر.ي
                          </div>
                        </button>
                      )}
                      {jobsConfig.allowManualTransferRef && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('transfer_ref')}
                          className={`p-2.5 rounded-lg border text-right text-xs cursor-pointer ${
                            paymentMethod === 'transfer_ref'
                              ? 'border-[#0E7C5B] bg-[#0E7C5B]/10 font-bold'
                              : 'border-[#D1CEC5] bg-white'
                          }`}
                        >
                          <div>سداد بحوالة / سند تحويل</div>
                          <div className="text-[11px] text-[#5B646D] mt-0.5">
                            يُنشر بعد تأكيد الإدارة للرقم
                          </div>
                        </button>
                      )}
                    </div>

                    {paymentMethod === 'transfer_ref' && (
                      <input
                        type="text"
                        required
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        placeholder="أدخل رقم الحوالة أو سند التحويل المالي..."
                        className="w-full min-h-[40px] px-3 rounded-lg border border-[#D1CEC5] text-xs font-mono-num bg-white"
                      />
                    )}
                  </div>
                )}

                {jobsConfig.requireAdminApproval && !isAdmin && (
                  <p className="text-[11px] text-amber-900 font-semibold">
                    ملاحظة: تخضع إعلانات الوظائف لمراجعة الإدارة قبل الظهور للجمهور.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={postingJob}
                className="w-full min-h-[46px] rounded-xl bg-[#0E7C5B] hover:bg-[#0B664A] text-white text-sm font-extrabold disabled:opacity-60 cursor-pointer"
              >
                {postingJob
                  ? 'جاري معالجة ونشر الإعلان...'
                  : postFeeSummary.totalFeeYer > 0
                    ? `تأكيد ونشر الوظيفة (${postFeeSummary.totalFeeYer.toLocaleString('en-US')} ر.ي)`
                    : 'نشر إعلان الوظيفة'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* RENEW JOB MODAL */}
      {renewJob && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={() => setRenewJob(null)}
        >
          <form
            onSubmit={handleRenewJob}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white border border-[#E2DFD7] shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold">تجديد مدة عرض الوظيفة</h3>
                <p className="text-xs text-[#5B646D]">{renewJob.title}</p>
              </div>
              <button type="button" onClick={() => setRenewJob(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {renewError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 text-xs font-semibold">
                {renewError}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {jobsConfig.allowedDurationsDays.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setRenewDuration(d)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    renewDuration === d
                      ? 'bg-[#121619] text-white border-[#121619]'
                      : 'bg-white border-[#D1CEC5]'
                  }`}
                >
                  +{d} يوم
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={renewFeatured}
                onChange={(e) => setRenewFeatured(e.target.checked)}
                className="w-4 h-4 accent-[#D4A459]"
              />
              <span>تمييز الإعلان في أعلى القائمة</span>
            </label>

            <div className="rounded-lg bg-[#FAFAF8] border border-[#E2DFD7] p-3 flex justify-between text-xs font-bold">
              <span>إجمالي رسوم التجديد</span>
              <span className="text-[#0E7C5B] font-mono-num">
                {renewFeeSummary.totalFeeYer === 0
                  ? 'مجاني'
                  : `${renewFeeSummary.totalFeeYer.toLocaleString('en-US')} ر.ي`}
              </span>
            </div>

            <button
              type="submit"
              disabled={renewBusy}
              className="w-full min-h-[44px] rounded-xl bg-[#0E7C5B] text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
            >
              {renewBusy ? 'جاري التجديد...' : 'تأكيد التجديد الآن'}
            </button>
          </form>
        </div>
      )}

      {/* INSPECT APPLICANTS MODAL */}
      {inspectJob && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={() => setInspectJob(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E2DFD7] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white border-b border-[#E2DFD7] px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold">المتقدمون: {inspectJob.title}</h3>
                <p className="text-xs text-[#5B646D]">{jobApplicants.length} متقدم</p>
              </div>
              <button type="button" onClick={() => setInspectJob(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {loadingApplicants ? (
                <div className="p-6 text-center text-sm text-[#4B5563]">جاري التحميل...</div>
              ) : jobApplicants.length === 0 ? (
                <div className="p-6 text-center text-sm text-[#4B5563]">لا يوجد متقدمون بعد.</div>
              ) : (
                jobApplicants.map((app) => (
                  <div
                    key={app.id}
                    className="rounded-xl border border-[#E2DFD7] bg-[#FAFAF8] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-extrabold">{app.fullName}</div>
                        <div className="text-xs text-[#4B5563] font-mono-num">
                          {app.phone} • {app.city} • خبرة {app.experienceYears} سنوات
                        </div>
                      </div>
                      <select
                        value={app.status}
                        onChange={(e) =>
                          void handleUpdateApplicantStatus(
                            app.id,
                            e.target.value as JobApplicationStatus
                          )
                        }
                        className="min-h-[36px] px-2 rounded-lg border border-[#D1CEC5] text-xs font-bold bg-white"
                      >
                        <option value="submitted">تم الاستلام</option>
                        <option value="shortlisted">مؤهل للمقابلة</option>
                        <option value="accepted">مقبول</option>
                        <option value="rejected">مرفوض</option>
                      </select>
                    </div>
                    <p className="text-xs text-[#374151] leading-relaxed">{app.coverMessage}</p>
                    {app.resumeUrl && (
                      <a
                        href={app.resumeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#0E7C5B] hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>عرض السيرة الذاتية</span>
                      </a>
                    )}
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
        initialQuery={companyName || 'company logo'}
        onClose={() => setWebSearchOpen(false)}
        onSelectImage={(url) => setCompanyLogo(url)}
      />
    </section>
  );
};
