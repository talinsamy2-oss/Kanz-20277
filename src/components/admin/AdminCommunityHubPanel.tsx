import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Edit3,
  Eye,
  EyeOff,
  FileUser,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { getAuthBearerHeaders } from '../../services/localAppStorage';
import {
  APPOINTMENT_SLOT_LABELS,
  APPOINTMENT_STATUS_LABELS,
  DEFAULT_JOBS_SECTION_CONFIG,
  HEALTHCARE_TYPE_LABELS,
  JOB_APPROVAL_STATUS_LABELS,
  JOB_APP_STATUS_LABELS,
  JOB_CATEGORY_LABELS,
  JOB_PAYMENT_STATUS_LABELS,
  JOB_STATUS_LABELS,
  JOB_WORK_TYPE_LABELS,
  type AppointmentStatus,
  type HealthcareAppointment,
  type HealthcareFacility,
  type JobApplication,
  type JobApplicationStatus,
  type JobApprovalStatus,
  type JobListing,
  type JobPaymentStatus,
  type JobStatus,
  type JobsSectionConfig,
} from '../../utils/communityHubEngine';
import {
  MEDICAL_ROLES,
  MEDICAL_ROLE_LABELS,
  MEDICAL_SUBSCRIPTION_STATUS_LABELS,
  getMedicalDocRequirements,
  isMedicalCareProviderRole,
  type MedicalEntityRole,
  type MedicalLegalDocuments,
  type MedicalSubscriptionStatus,
} from '../../utils/medicalSubscriptionEngine';
import { formatYER } from '../../utils/commissionEngine';
import {
  AdminMedicalEntityModal,
  type AdminMedicalEntityEditable,
} from './AdminMedicalEntityModal';
import { AdminMedicalSubAccountsDrawer } from './AdminMedicalSubAccountsDrawer';
import { AdminFacilityFormModal } from './AdminFacilityFormModal';
import { AdminJobFormModal } from './AdminJobFormModal';

type HubSubTab = 'subscriptions' | 'facilities' | 'appointments' | 'jobs' | 'applications';

interface MedicalSubscriptionRow extends AdminMedicalEntityEditable {
  walletBalance: number;
  isVerified: boolean;
  rating: number;
  medicalDocs: MedicalLegalDocuments;
  docCompletion: { attached: number; required: number; complete: boolean };
  linkedStoreId: string | null;
  linkedStoreName: string | null;
  linkedStoreOpen: boolean;
  linkedFacilityId: string | null;
  linkedFacilityName: string | null;
  linkedFacilityVerified: boolean;
  linkedFacilityActive: boolean;
  doctorsCount: number;
  subAccountsCount: number;
  staffCount: number;
  createdAt: string;
}

const APPOINTMENT_STATUS_OPTIONS: AppointmentStatus[] = [
  'pending',
  'confirmed',
  'completed',
  'cancelled',
];

const JOB_APP_STATUS_OPTIONS: JobApplicationStatus[] = [
  'submitted',
  'shortlisted',
  'accepted',
  'rejected',
];

export const AdminCommunityHubPanel: React.FC = () => {
  const [subTab, setSubTab] = useState<HubSubTab>('subscriptions');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | MedicalEntityRole>('all');
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'facility' | 'job' | 'application';
    id: string;
  } | null>(null);

  const [subscriptions, setSubscriptions] = useState<MedicalSubscriptionRow[]>([]);
  const [expandedSubId, setExpandedSubId] = useState<string | null>(null);
  const [facilities, setFacilities] = useState<HealthcareFacility[]>([]);
  const [appointments, setAppointments] = useState<HealthcareAppointment[]>([]);
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [jobsConfig, setJobsConfig] = useState<JobsSectionConfig>(DEFAULT_JOBS_SECTION_CONFIG);
  const [jobsStats, setJobsStats] = useState<{
    total: number;
    active: number;
    pendingReview: number;
    expired: number;
    featured: number;
    totalRevenueYer: number;
    totalApplicants: number;
  } | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [showJobsSettings, setShowJobsSettings] = useState(false);

  // Payment confirmation inline input for pending healthcare appointments
  const [payingApptId, setPayingApptId] = useState<string | null>(null);
  const [paymentRefInput, setPaymentRefInput] = useState('');

  // Full CRUD modals & drawers
  const [entityModalOpen, setEntityModalOpen] = useState(false);
  const [editingEntity, setEditingEntity] = useState<AdminMedicalEntityEditable | null>(null);
  const [subDrawerOpen, setSubDrawerOpen] = useState(false);
  const [subDrawerEntityId, setSubDrawerEntityId] = useState<string | null>(null);
  const [subDrawerFacilityFallback, setSubDrawerFacilityFallback] =
    useState<HealthcareFacility | null>(null);
  const [facilityModalOpen, setFacilityModalOpen] = useState(false);
  const [editingFacility, setEditingFacility] = useState<HealthcareFacility | null>(null);
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobListing | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    const headers = getAuthBearerHeaders();
    try {
      const [subsRes, facRes, apptRes, jobsRes, appsRes, statsRes] = await Promise.all([
        fetch('/api/admin/medical/subscriptions', {
          credentials: 'include',
          headers,
        }),
        fetch('/api/healthcare/facilities?includeInactive=true', {
          credentials: 'include',
          headers,
        }),
        fetch('/api/healthcare/appointments', {
          credentials: 'include',
          headers,
        }),
        fetch('/api/jobs?includeAll=true', {
          credentials: 'include',
          headers,
        }),
        fetch('/api/jobs/applications', {
          credentials: 'include',
          headers,
        }),
        fetch('/api/admin/jobs/stats', {
          credentials: 'include',
          headers,
        }),
      ]);

      const [subsData, facData, apptData, jobsData, appsData, statsData] = await Promise.all([
        subsRes.json().catch(() => null),
        facRes.json().catch(() => null),
        apptRes.json().catch(() => null),
        jobsRes.json().catch(() => null),
        appsRes.json().catch(() => null),
        statsRes.json().catch(() => null),
      ]);

      if (subsRes.ok && Array.isArray(subsData?.subscriptions)) {
        setSubscriptions(subsData.subscriptions);
      }
      if (facRes.ok && Array.isArray(facData?.facilities)) {
        setFacilities(facData.facilities);
      }
      if (apptRes.ok && Array.isArray(apptData?.appointments)) {
        setAppointments(apptData.appointments);
      }
      if (jobsRes.ok && Array.isArray(jobsData?.jobs)) {
        setJobs(jobsData.jobs);
      }
      if (jobsData?.config) {
        setJobsConfig(jobsData.config);
      }
      if (appsRes.ok && Array.isArray(appsData?.applications)) {
        setApplications(appsData.applications);
      }
      if (statsRes.ok && statsData?.stats) {
        setJobsStats(statsData.stats);
        if (statsData.config) setJobsConfig(statsData.config);
      }

      if (!subsRes.ok && !facRes.ok && !apptRes.ok && !jobsRes.ok && !appsRes.ok) {
        setErrorMsg('تعذر تحميل بيانات المستشفيات والوظائف حالياً.');
      }
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم لتحميل بيانات المستشفيات والوظائف.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setErrorMsg('');
    setTimeout(() => {
      setSuccessMsg((prev) => (prev === msg ? '' : prev));
    }, 3500);
  };

  const handleToggleFacility = async (
    facility: HealthcareFacility,
    patch: { verified?: boolean; active?: boolean }
  ) => {
    setBusyId(facility.id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/healthcare/facilities/${facility.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر تحديث بيانات المنشأة الطبية.');
        return;
      }
      const updated: HealthcareFacility = data?.facility || { ...facility, ...patch };
      setFacilities((prev) => prev.map((f) => (f.id === facility.id ? updated : f)));
      showSuccess('تم تحديث حالة المنشأة الطبية بنجاح.');
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم لتحديث المنشأة.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteFacility = async (id: string) => {
    setBusyId(id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/healthcare/facilities/${id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: getAuthBearerHeaders(),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حذف المنشأة الطبية.');
        return;
      }
      setFacilities((prev) => prev.filter((f) => f.id !== id));
      setConfirmDelete(null);
      showSuccess('تم حذف المنشأة الطبية بنجاح.');
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم لحذف المنشأة.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateAppointmentStatus = async (
    appointment: HealthcareAppointment,
    nextStatus: AppointmentStatus
  ) => {
    setBusyId(appointment.id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/healthcare/appointments/${appointment.id}/status`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر تحديث حالة الموعد الطبي.');
        return;
      }
      const updated = data?.appointment || { ...appointment, status: nextStatus };
      setAppointments((prev) => prev.map((a) => (a.id === appointment.id ? updated : a)));
      showSuccess(
        `تم تحديث الموعد ${appointment.bookingCode} إلى «${APPOINTMENT_STATUS_LABELS[nextStatus]}».`
      );
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم لتحديث الموعد.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmAppointmentPayment = async (appointment: HealthcareAppointment) => {
    setBusyId(appointment.id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/healthcare/appointments/${appointment.id}/confirm-payment`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          paymentReference: paymentRefInput.trim() || `ADM-${appointment.bookingCode}`,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر تأكيد سداد رسوم الموعد.');
        return;
      }
      const updated = data?.appointment || {
        ...appointment,
        paymentStatus: 'paid',
        status: appointment.status === 'pending' ? 'confirmed' : appointment.status,
      };
      setAppointments((prev) => prev.map((a) => (a.id === appointment.id ? updated : a)));
      setPayingApptId(null);
      setPaymentRefInput('');
      showSuccess(`تم تأكيد سداد رسوم الموعد ${appointment.bookingCode}.`);
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveJobsConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/jobs/config', {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(jobsConfig),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حفظ إعدادات قسم الوظائف.');
        return;
      }
      if (data?.config) setJobsConfig(data.config);
      showSuccess('تم حفظ إعدادات رسوم ومدة عرض الوظائف بنجاح.');
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم لحفظ الإعدادات.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleUpdateJob = async (
    job: JobListing,
    patch: {
      status?: JobStatus;
      verified?: boolean;
      featured?: boolean;
      approvalStatus?: JobApprovalStatus;
      paymentStatus?: JobPaymentStatus;
      extendDays?: number;
      adminNote?: string;
    }
  ) => {
    setBusyId(job.id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/jobs/${job.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر تحديث إعلان الوظيفة.');
        return;
      }
      const updated: JobListing = data?.job || { ...job, ...patch };
      setJobs((prev) => prev.map((j) => (j.id === job.id ? updated : j)));
      showSuccess('تم تحديث إعلان الوظيفة بنجاح.');
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم لتحديث الوظيفة.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteJob = async (id: string) => {
    setBusyId(id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/jobs/${id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: getAuthBearerHeaders(),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حذف إعلان الوظيفة.');
        return;
      }
      setJobs((prev) => prev.filter((j) => j.id !== id));
      setConfirmDelete(null);
      showSuccess('تم حذف إعلان الوظيفة بنجاح.');
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم لحذف الوظيفة.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateApplicationStatus = async (
    app: JobApplication,
    nextStatus: JobApplicationStatus
  ) => {
    setBusyId(app.id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/jobs/applications/${app.id}/status`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر تحديث حالة طلب التوظيف.');
        return;
      }
      setApplications((prev) =>
        prev.map((item) => (item.id === app.id ? { ...item, status: nextStatus } : item))
      );
      showSuccess(`تم تحديث طلب ${app.fullName} إلى «${JOB_APP_STATUS_LABELS[nextStatus]}».`);
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم لتحديث طلب التوظيف.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteApplication = async (id: string) => {
    setBusyId(id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/jobs/applications/${id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: getAuthBearerHeaders(),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حذف طلب التوظيف.');
        return;
      }
      setApplications((prev) => prev.filter((a) => a.id !== id));
      setConfirmDelete(null);
      showSuccess('تم حذف طلب التوظيف بنجاح.');
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewSubscription = async (
    row: MedicalSubscriptionRow,
    decision: 'approve' | 'reject'
  ) => {
    setBusyId(row.id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/admin/medical/subscriptions/${row.id}/review`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ decision }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حفظ قرار مراجعة الاشتراك الطبي.');
        return;
      }
      setSubscriptions((prev) =>
        prev.map((s) =>
          s.id === row.id
            ? {
                ...s,
                accountStatus: decision === 'approve' ? 'active' : 'suspended',
                medicalSubscriptionStatus: decision === 'approve' ? 'approved' : 'rejected',
              }
            : s
        )
      );
      showSuccess(
        decision === 'approve'
          ? `تم اعتماد ${row.medicalEntityName} وتفعيل حسابه وظهوره في السوق.`
          : `تم رفض/تعليق اشتراك ${row.medicalEntityName}.`
      );
      void fetchAll();
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم لمراجعة الاشتراك.');
    } finally {
      setBusyId(null);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredSubscriptions = useMemo(() => {
    return subscriptions.filter((s) => {
      if (roleFilter !== 'all' && s.role !== roleFilter) return false;
      if (statusFilter !== 'all' && s.medicalSubscriptionStatus !== statusFilter) return false;
      if (!normalizedQuery) return true;
      return (
        s.medicalEntityName.toLowerCase().includes(normalizedQuery) ||
        s.name.toLowerCase().includes(normalizedQuery) ||
        (s.username || '').toLowerCase().includes(normalizedQuery) ||
        s.medicalLicenseNumber.toLowerCase().includes(normalizedQuery) ||
        s.medicalDirectorName.toLowerCase().includes(normalizedQuery) ||
        s.phone.includes(normalizedQuery)
      );
    });
  }, [subscriptions, normalizedQuery, statusFilter, roleFilter]);

  const filteredFacilities = useMemo(() => {
    return facilities.filter((f) => {
      if (statusFilter === 'verified' && !f.verified) return false;
      if (statusFilter === 'unverified' && f.verified) return false;
      if (statusFilter === 'inactive' && f.active) return false;
      if (!normalizedQuery) return true;
      return (
        f.name.toLowerCase().includes(normalizedQuery) ||
        f.governorate.toLowerCase().includes(normalizedQuery) ||
        f.district.toLowerCase().includes(normalizedQuery) ||
        f.phone.includes(normalizedQuery)
      );
    });
  }, [facilities, normalizedQuery, statusFilter]);

  const filteredAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!normalizedQuery) return true;
      return (
        a.patientName.toLowerCase().includes(normalizedQuery) ||
        a.facilityName.toLowerCase().includes(normalizedQuery) ||
        a.bookingCode.toLowerCase().includes(normalizedQuery) ||
        a.patientPhone.includes(normalizedQuery)
      );
    });
  }, [appointments, normalizedQuery, statusFilter]);

  const filteredJobs = useMemo(() => {
    return jobs.filter((j) => {
      if (statusFilter !== 'all' && j.status !== statusFilter) return false;
      if (!normalizedQuery) return true;
      return (
        j.title.toLowerCase().includes(normalizedQuery) ||
        j.companyName.toLowerCase().includes(normalizedQuery) ||
        j.governorate.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [jobs, normalizedQuery, statusFilter]);

  const filteredApplications = useMemo(() => {
    return applications.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!normalizedQuery) return true;
      return (
        a.fullName.toLowerCase().includes(normalizedQuery) ||
        a.jobTitle.toLowerCase().includes(normalizedQuery) ||
        a.companyName.toLowerCase().includes(normalizedQuery) ||
        a.phone.includes(normalizedQuery)
      );
    });
  }, [applications, normalizedQuery, statusFilter]);

  const careOwners = useMemo(
    () =>
      subscriptions
        .filter((s) => isMedicalCareProviderRole(s.role))
        .map((s) => ({
          id: s.id,
          label: `${s.medicalEntityName} (${MEDICAL_ROLE_LABELS[s.role]} · ${s.phone})`,
        })),
    [subscriptions]
  );

  const suggestedCompanyNames = useMemo(() => {
    const names = new Set<string>();
    subscriptions.forEach((s) => names.add(s.medicalEntityName));
    facilities.forEach((f) => names.add(f.name));
    return Array.from(names);
  }, [subscriptions, facilities]);

  const switchSubTab = (next: HubSubTab) => {
    setSubTab(next);
    setStatusFilter('all');
    setSearchQuery('');
    setConfirmDelete(null);
  };

  const pendingApptCount = appointments.filter((a) => a.status === 'pending').length;
  const submittedAppsCount = applications.filter((a) => a.status === 'submitted').length;
  const totalSubAccounts = subscriptions.reduce((sum, s) => sum + (s.subAccountsCount || 0), 0);

  return (
    <div dir="rtl" className="space-y-5">
      {/* Header & Summary KPIs */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#121619]">
              إدارة المستشفيات والقطاع الطبي والوظائف
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              تحكم شامل بالحسابات الطبية وتعديلها، إضافة حسابات جديدة، إدارة الأطباء والموظفين الفرعيين، المنشآت، المواعيد والوظائف.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {subTab === 'subscriptions' && (
              <button
                type="button"
                onClick={() => {
                  setEditingEntity(null);
                  setEntityModalOpen(true);
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة حساب / منشأة طبية</span>
              </button>
            )}
            {subTab === 'facilities' && (
              <button
                type="button"
                onClick={() => {
                  setEditingFacility(null);
                  setFacilityModalOpen(true);
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة مستشفى / عيادة للدليل</span>
              </button>
            )}
            {subTab === 'jobs' && (
              <button
                type="button"
                onClick={() => {
                  setEditingJob(null);
                  setJobModalOpen(true);
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>نشر وظيفة جديدة</span>
              </button>
            )}
            <button
              type="button"
              onClick={fetchAll}
              disabled={loading}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] hover:bg-[#ECE9E0] text-xs font-semibold text-[#121619] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] p-3">
            <div className="text-[11px] text-[#6B7280] font-medium">حسابات القطاع الطبي</div>
            <div className="text-xl font-bold text-[#121619] mt-0.5 font-mono-num">
              {subscriptions.length}
            </div>
            <div className="text-[11px] text-[#0E7C5B] mt-0.5">
              {subscriptions.filter((s) => s.medicalSubscriptionStatus === 'approved').length} معتمد
            </div>
          </div>
          <div className="rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] p-3">
            <div className="text-[11px] text-[#6B7280] font-medium">الحسابات الفرعية</div>
            <div className="text-xl font-bold text-[#121619] mt-0.5 font-mono-num">
              {totalSubAccounts}
            </div>
            <div className="text-[11px] text-[#4B5563] mt-0.5">أطباء وموظفو المنشآت</div>
          </div>
          <div className="rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] p-3">
            <div className="text-[11px] text-[#6B7280] font-medium">منشآت الدليل الطبي</div>
            <div className="text-xl font-bold text-[#121619] mt-0.5 font-mono-num">
              {facilities.length}
            </div>
            <div className="text-[11px] text-[#0E7C5B] mt-0.5">
              {facilities.filter((f) => f.verified).length} موثقة · {facilities.filter((f) => f.active).length} نشطة
            </div>
          </div>
          <div className="rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] p-3">
            <div className="text-[11px] text-[#6B7280] font-medium">المواعيد الطبية</div>
            <div className="text-xl font-bold text-[#121619] mt-0.5 font-mono-num">
              {appointments.length}
            </div>
            <div className="text-[11px] text-amber-700 mt-0.5">
              {pendingApptCount} بانتظار التأكيد
            </div>
          </div>
          <div className="rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] p-3">
            <div className="text-[11px] text-[#6B7280] font-medium">الوظائف والطلبات</div>
            <div className="text-xl font-bold text-[#121619] mt-0.5 font-mono-num">
              {jobs.length} / {applications.length}
            </div>
            <div className="text-[11px] text-amber-700 mt-0.5">
              {submittedAppsCount} طلب قيد المراجعة
            </div>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap gap-2 pt-1">
          {[
            {
              id: 'subscriptions' as HubSubTab,
              label: 'الحسابات الطبية والفرعية',
              count: subscriptions.length,
              icon: <Building2 className="w-4 h-4" />,
            },
            {
              id: 'facilities' as HubSubTab,
              label: 'دليل المستشفيات والعيادات',
              count: facilities.length,
              icon: <Stethoscope className="w-4 h-4" />,
            },
            {
              id: 'appointments' as HubSubTab,
              label: 'المواعيد والاستشارات',
              count: appointments.length,
              icon: <CalendarClock className="w-4 h-4" />,
            },
            {
              id: 'jobs' as HubSubTab,
              label: 'إعلانات الوظائف',
              count: jobs.length,
              icon: <Briefcase className="w-4 h-4" />,
            },
            {
              id: 'applications' as HubSubTab,
              label: 'طلبات التوظيف',
              count: applications.length,
              icon: <FileUser className="w-4 h-4" />,
            },
          ].map((item) => {
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => switchSubTab(item.id)}
                className={`min-h-[42px] inline-flex items-center gap-2 px-3.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#121619] text-white border-[#121619]'
                    : 'bg-white text-[#121619] border-[#E2DFD7] hover:bg-[#F7F6F2]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono-num ${
                    active ? 'bg-white/20 text-white' : 'bg-[#F7F6F2] text-[#6B7280]'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback */}
      {successMsg && (
        <div
          role="status"
          className="p-3 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0B6449] text-xs font-semibold rounded-xl flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-xl flex items-center gap-2"
        >
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Search & Status Filter */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالاسم، المسؤول، اسم المستخدم، المحافظة، الرقم أو الرمز..."
              className="w-full pr-9 pl-3 py-2 min-h-[42px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="تصفية حسب الحالة"
            className="min-h-[42px] px-3 py-2 text-xs font-medium bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl sm:w-52"
          >
            <option value="all">كل الحالات</option>
            {subTab === 'subscriptions' && (
              <>
                <option value="under_review">قيد المراجعة القانونية</option>
                <option value="approved">معتمد ومفعّل</option>
                <option value="rejected">مرفوض / موقوف</option>
                <option value="pending_docs">بانتظار استكمال الوثائق</option>
              </>
            )}
            {subTab === 'facilities' && (
              <>
                <option value="verified">موثقة فقط</option>
                <option value="unverified">غير موثقة</option>
                <option value="inactive">مخفية / غير نشطة</option>
              </>
            )}
            {subTab === 'appointments' &&
              APPOINTMENT_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {APPOINTMENT_STATUS_LABELS[st]}
                </option>
              ))}
            {subTab === 'jobs' &&
              (['open', 'paused', 'closed'] as JobStatus[]).map((st) => (
                <option key={st} value={st}>
                  {JOB_STATUS_LABELS[st]}
                </option>
              ))}
            {subTab === 'applications' &&
              JOB_APP_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {JOB_APP_STATUS_LABELS[st]}
                </option>
              ))}
          </select>
        </div>

        {subTab === 'subscriptions' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#F0EDE6]">
            <button
              type="button"
              onClick={() => setRoleFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                roleFilter === 'all'
                  ? 'bg-[#121619] text-white'
                  : 'bg-[#F7F6F2] text-[#374151] hover:bg-[#ECE9E0]'
              }`}
            >
              جميع التخصصات ({subscriptions.length})
            </button>
            {MEDICAL_ROLES.map((r) => {
              const count = subscriptions.filter((s) => s.role === r).length;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    roleFilter === r
                      ? 'bg-[#0E7C5B] text-white'
                      : 'bg-[#F7F6F2] text-[#374151] hover:bg-[#ECE9E0]'
                  }`}
                >
                  {MEDICAL_ROLE_LABELS[r]} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Loading Skeleton */}
      {loading ? (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-10 text-center text-xs text-[#6B7280]">
          جاري تحميل البيانات...
        </div>
      ) : (
        <>
          {/* SUB-TAB 0: MEDICAL ACCOUNTS, SUBSCRIPTIONS & SUB-ACCOUNTS */}
          {subTab === 'subscriptions' && (
            <div className="space-y-3">
              {filteredSubscriptions.length === 0 ? (
                <div className="bg-white border border-[#E2DFD7] rounded-2xl p-8 text-center text-xs text-[#6B7280] space-y-3">
                  <p>لا توجد حسابات مطابقة لخيارات البحث.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEntity(null);
                      setEntityModalOpen(true);
                    }}
                    className="min-h-[38px] px-4 rounded-xl bg-[#0E7C5B] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة حساب طبي جديد</span>
                  </button>
                </div>
              ) : (
                filteredSubscriptions.map((sub) => {
                  const isBusy = busyId === sub.id;
                  const expanded = expandedSubId === sub.id;
                  const isCare = isMedicalCareProviderRole(sub.role);
                  return (
                    <div
                      key={sub.id}
                      className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm text-[#121619]">
                              {sub.medicalEntityName}
                            </span>
                            <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-[#0E7C5B]/10 text-[#0B6449]">
                              {MEDICAL_ROLE_LABELS[sub.role]}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold ${
                                sub.medicalSubscriptionStatus === 'approved'
                                  ? 'bg-[#0E7C5B]/10 text-[#0B6449]'
                                  : sub.medicalSubscriptionStatus === 'rejected'
                                    ? 'bg-red-50 text-red-700 border border-red-200'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {MEDICAL_SUBSCRIPTION_STATUS_LABELS[sub.medicalSubscriptionStatus]}
                            </span>
                            {sub.accountStatus === 'suspended' && (
                              <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-red-100 text-red-800">
                                الحساب موقوف
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#6B7280] flex flex-wrap gap-x-3 gap-y-1">
                            <span>
                              المفوّض: <strong className="text-[#121619]">{sub.name}</strong>
                            </span>
                            <span className="font-mono-num text-[#121619]">{sub.phone}</span>
                            {sub.username && (
                              <span className="font-mono-num text-[#0B6449]">@{sub.username}</span>
                            )}
                            <span>
                              {sub.governorate} — {sub.district}
                            </span>
                            <span>
                              ترخيص:{' '}
                              <strong className="font-mono-num text-[#121619]">
                                {sub.medicalLicenseNumber || '—'}
                              </strong>
                            </span>
                            <span>المدير: {sub.medicalDirectorName || '—'}</span>
                            <span>
                              الوثائق: {sub.docCompletion?.attached ?? 0}/{sub.docCompletion?.required ?? 4}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#4B5563] flex flex-wrap gap-x-3 gap-y-1">
                            {isCare ? (
                              <>
                                <span>
                                  المنشأة بالدليل:{' '}
                                  <strong className="text-[#121619]">
                                    {sub.linkedFacilityName || 'غير مرتبطة بعد'}
                                  </strong>
                                </span>
                                <span>
                                  الأطباء المسجلون:{' '}
                                  <strong className="font-mono-num text-[#0B6449]">
                                    {sub.doctorsCount}
                                  </strong>
                                </span>
                              </>
                            ) : (
                              <span>
                                المتجر المرتبط:{' '}
                                <strong className="text-[#121619]">
                                  {sub.linkedStoreName || 'غير مرتبط بعد'}
                                </strong>{' '}
                                ({sub.linkedStoreOpen ? 'مفتوح' : 'مغلق'})
                              </span>
                            )}
                            <span>
                              الموظفون الفرعيون:{' '}
                              <strong className="font-mono-num text-[#121619]">
                                {sub.staffCount}
                              </strong>
                            </span>
                            <span>
                              الرصيد:{' '}
                              <strong className="font-mono-num text-[#121619]">
                                {formatYER(sub.walletBalance || 0)}
                              </strong>
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setSubDrawerEntityId(sub.id);
                              setSubDrawerFacilityFallback(null);
                              setSubDrawerOpen(true);
                            }}
                            className="min-h-[38px] px-3 rounded-xl text-xs font-bold bg-[#121619] hover:bg-[#272D33] text-white inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Users className="w-3.5 h-3.5" />
                            <span>
                              الحسابات الفرعية ({sub.doctorsCount + sub.staffCount})
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEntity(sub);
                              setEntityModalOpen(true);
                            }}
                            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold border border-[#E2DFD7] bg-white hover:bg-[#F7F6F2] text-[#121619] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>تعديل الحساب</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpandedSubId(expanded ? null : sub.id)}
                            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold border border-[#E2DFD7] bg-[#F7F6F2] text-[#121619] cursor-pointer"
                          >
                            {expanded ? 'إخفاء الوثائق' : 'الوثائق'}
                          </button>
                          {sub.medicalSubscriptionStatus !== 'approved' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReviewSubscription(sub, 'approve')}
                              className="min-h-[38px] px-3 rounded-xl text-xs font-semibold bg-[#0E7C5B] hover:bg-[#0B6449] text-white cursor-pointer disabled:opacity-60"
                            >
                              اعتماد
                            </button>
                          )}
                          {sub.medicalSubscriptionStatus !== 'rejected' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReviewSubscription(sub, 'reject')}
                              className="min-h-[38px] px-3 rounded-xl text-xs font-semibold border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-60"
                            >
                              إيقاف
                            </button>
                          )}
                        </div>
                      </div>

                      {expanded && (
                        <div className="pt-3 border-t border-[#E2DFD7] space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            {getMedicalDocRequirements(sub.role).map((req) => {
                              const ref = sub.medicalDocs?.[req.key];
                              const isPdf = Boolean(ref?.startsWith('data:application/pdf'));
                              return (
                                <div
                                  key={req.key}
                                  className="p-2.5 rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] space-y-1.5"
                                >
                                  <div className="text-[11px] font-bold text-[#121619]">
                                    {req.label}
                                  </div>
                                  {ref ? (
                                    isPdf ? (
                                      <a
                                        href={ref}
                                        download={`${req.key}.pdf`}
                                        className="block p-3 rounded-lg bg-white border border-[#D1CEC5] text-center text-[11px] font-semibold text-[#0B6449] hover:underline"
                                      >
                                        تحميل ملف PDF للمعاينة
                                      </a>
                                    ) : /^https?:\/\//i.test(ref) || /^data:image\//i.test(ref) ? (
                                      <a href={ref} target="_blank" rel="noopener noreferrer">
                                        <img
                                          src={ref}
                                          alt={req.label}
                                          referrerPolicy="no-referrer"
                                          className="w-full h-28 object-cover rounded-lg border border-[#D1CEC5]"
                                        />
                                      </a>
                                    ) : (
                                      <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-center text-[11px] font-semibold text-amber-800">
                                        رابط مرفق غير صالح
                                      </div>
                                    )
                                  ) : (
                                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-center text-[11px] font-semibold text-red-700">
                                      غير مرفقة
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          {sub.medicalVerificationNote && (
                            <div className="text-[11px] text-[#4B5563] bg-[#F7F6F2] rounded-xl px-3 py-2 border border-[#E2DFD7]">
                              <strong>ملاحظة المراجعة:</strong> {sub.medicalVerificationNote}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* SUB-TAB 1: FACILITIES */}
          {subTab === 'facilities' && (
            <div className="space-y-3">
              {filteredFacilities.length === 0 ? (
                <div className="bg-white border border-[#E2DFD7] rounded-2xl p-8 text-center text-xs text-[#6B7280] space-y-3">
                  <p>لا توجد منشآت طبية مطابقة لخيارات البحث.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFacility(null);
                      setFacilityModalOpen(true);
                    }}
                    className="min-h-[38px] px-4 rounded-xl bg-[#0E7C5B] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة مستشفى / عيادة</span>
                  </button>
                </div>
              ) : (
                filteredFacilities.map((facility) => {
                  const isBusy = busyId === facility.id;
                  const confirmingDelete =
                    confirmDelete?.kind === 'facility' && confirmDelete.id === facility.id;
                  const linkedSub = subscriptions.find(
                    (s) => s.id === facility.ownerId || s.linkedFacilityId === facility.id
                  );
                  return (
                    <div
                      key={facility.id}
                      className="bg-white border border-[#E2DFD7] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-[#121619]">
                            {facility.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-[#F7F6F2] text-[#374151] border border-[#E2DFD7]">
                            {HEALTHCARE_TYPE_LABELS[facility.facilityType]}
                          </span>
                          {facility.verified && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-[#0E7C5B]/10 text-[#0B6449]">
                              <BadgeCheck className="w-3.5 h-3.5" />
                              موثق
                            </span>
                          )}
                          {facility.remoteConsultationEnabled && (
                            <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-sky-50 text-sky-800 border border-sky-200">
                              عن بُعد متاح
                            </span>
                          )}
                          {!facility.active && (
                            <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                              مخفي عن الزوار
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#6B7280] flex flex-wrap gap-x-3 gap-y-1">
                          <span>
                            {facility.governorate} — {facility.district}
                          </span>
                          <span className="font-mono-num">{facility.phone}</span>
                          <span>الكشفية: {formatYER(facility.consultationFeeYer)}</span>
                          <span>
                            الأطباء:{' '}
                            <strong className="font-mono-num text-[#121619]">
                              {(facility.doctors || []).length}
                            </strong>
                          </span>
                          {linkedSub && (
                            <span>
                              الحساب المالك:{' '}
                              <strong className="text-[#0B6449]">{linkedSub.medicalEntityName}</strong>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (linkedSub) {
                              setSubDrawerEntityId(linkedSub.id);
                              setSubDrawerFacilityFallback(null);
                            } else {
                              setSubDrawerEntityId(null);
                              setSubDrawerFacilityFallback(facility);
                            }
                            setSubDrawerOpen(true);
                          }}
                          className="min-h-[38px] px-3 rounded-xl text-xs font-bold bg-[#121619] hover:bg-[#272D33] text-white inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>الأطباء والحسابات</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setEditingFacility(facility);
                            setFacilityModalOpen(true);
                          }}
                          className="min-h-[38px] px-3 rounded-xl text-xs font-semibold border border-[#E2DFD7] bg-white hover:bg-[#F7F6F2] text-[#121619] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleToggleFacility(facility, { verified: !facility.verified })
                          }
                          className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5 ${
                            facility.verified
                              ? 'bg-[#0E7C5B]/10 border-[#0E7C5B]/30 text-[#0B6449]'
                              : 'bg-white border-[#E2DFD7] text-[#121619] hover:bg-[#F7F6F2]'
                          }`}
                        >
                          <BadgeCheck className="w-3.5 h-3.5" />
                          <span>{facility.verified ? 'إلغاء التوثيق' : 'توثيق'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleToggleFacility(facility, { active: !facility.active })
                          }
                          className="min-h-[38px] px-3 rounded-xl text-xs font-semibold border border-[#E2DFD7] bg-white hover:bg-[#F7F6F2] text-[#121619] cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                        >
                          {facility.active ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>إخفاء</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>إظهار</span>
                            </>
                          )}
                        </button>
                        {confirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteFacility(facility.id)}
                              className="min-h-[38px] px-3 rounded-xl text-xs font-semibold bg-red-600 text-white hover:bg-red-700 cursor-pointer disabled:opacity-60"
                            >
                              تأكيد الحذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(null)}
                              className="min-h-[38px] px-2.5 rounded-xl text-xs font-semibold border border-[#E2DFD7] text-[#6B7280] cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDelete({ kind: 'facility', id: facility.id })}
                            aria-label={`حذف ${facility.name}`}
                            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-60 inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* SUB-TAB 2: APPOINTMENTS */}
          {subTab === 'appointments' && (
            <div className="space-y-3">
              {filteredAppointments.length === 0 ? (
                <div className="bg-white border border-[#E2DFD7] rounded-2xl p-8 text-center text-xs text-[#6B7280]">
                  لا توجد مواعيد طبية مسجلة مطابقة للبحث.
                </div>
              ) : (
                filteredAppointments.map((appt) => {
                  const isBusy = busyId === appt.id;
                  const needsPaymentConfirm =
                    (appt.feeYer || 0) > 0 &&
                    appt.paymentStatus !== 'paid' &&
                    appt.status !== 'cancelled';
                  return (
                    <div
                      key={appt.id}
                      className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-2.5"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded-lg bg-[#121619] text-white">
                              {appt.bookingCode}
                            </span>
                            <span className="font-bold text-sm text-[#121619]">
                              {appt.patientName}
                            </span>
                            <span className="text-xs text-[#6B7280] font-mono-num">
                              {appt.patientPhone}
                            </span>
                            <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-[#F7F6F2] text-[#374151] border border-[#E2DFD7]">
                              {appt.consultationType === 'remote' ? 'استشارة عن بُعد' : 'حضوري بالعيادة'}
                            </span>
                            {(appt.feeYer || 0) > 0 && (
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold ${
                                  appt.paymentStatus === 'paid'
                                    ? 'bg-[#0E7C5B]/10 text-[#0B6449]'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                                }`}
                              >
                                {appt.paymentStatus === 'paid' ? 'مدفوعة' : 'بانتظار السداد'}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#4B5563] flex flex-wrap gap-x-3 gap-y-1">
                            <span>{appt.facilityName}</span>
                            {appt.doctorName && <span>الطبيب: {appt.doctorName}</span>}
                            <span>التخصص: {appt.specialty}</span>
                            <span>
                              {appt.appointmentDate} · {APPOINTMENT_SLOT_LABELS[appt.timeSlot]}
                            </span>
                            <span>الرسوم: {formatYER(appt.feeYer)}</span>
                          </div>
                          {appt.notes && (
                            <p className="text-[11px] text-[#6B7280] bg-[#F7F6F2] rounded-lg px-2.5 py-1.5">
                              ملاحظات: {appt.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {needsPaymentConfirm && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setPayingApptId(payingApptId === appt.id ? null : appt.id);
                                setPaymentRefInput(appt.paymentReference || '');
                              }}
                              className="min-h-[40px] px-3 rounded-xl text-xs font-semibold border border-[#0E7C5B]/30 bg-[#0E7C5B]/10 text-[#0B6449] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>تأكيد السداد</span>
                            </button>
                          )}
                          <label htmlFor={`appt-status-${appt.id}`} className="sr-only">
                            حالة الموعد
                          </label>
                          <select
                            id={`appt-status-${appt.id}`}
                            disabled={isBusy}
                            value={appt.status}
                            onChange={(e) =>
                              handleUpdateAppointmentStatus(
                                appt,
                                e.target.value as AppointmentStatus
                              )
                            }
                            className="min-h-[40px] px-3 rounded-xl text-xs font-semibold border border-[#E2DFD7] bg-[#F7F6F2] text-[#121619] cursor-pointer disabled:opacity-60"
                          >
                            {APPOINTMENT_STATUS_OPTIONS.map((st) => (
                              <option key={st} value={st}>
                                {APPOINTMENT_STATUS_LABELS[st]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {payingApptId === appt.id && (
                        <div className="pt-2.5 border-t border-[#F0EDE6] flex flex-wrap items-center gap-2 text-xs">
                          <input
                            type="text"
                            dir="ltr"
                            value={paymentRefInput}
                            onChange={(e) => setPaymentRefInput(e.target.value)}
                            placeholder="رقم الحوالة / سند القبض (4 خانات فأكثر)"
                            className="flex-1 min-w-[200px] min-h-[38px] px-3 rounded-xl border border-[#D1CEC5] font-mono-num"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleConfirmAppointmentPayment(appt)}
                            className="min-h-[38px] px-4 rounded-xl bg-[#0E7C5B] text-white font-bold cursor-pointer disabled:opacity-60"
                          >
                            اعتماد السداد وتأكيد الموعد
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* SUB-TAB 3: JOBS */}
          {subTab === 'jobs' && (
            <div className="space-y-4">
              {/* Jobs Stats Strip */}
              {jobsStats && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                  <div className="rounded-xl bg-white border border-[#E2DFD7] p-3">
                    <div className="text-[#6B7280]">إجمالي الإعلانات</div>
                    <div className="text-lg font-extrabold text-[#121619] font-mono-num">
                      {jobsStats.total}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white border border-[#E2DFD7] p-3">
                    <div className="text-[#6B7280]">نشطة حالياً</div>
                    <div className="text-lg font-extrabold text-[#0E7C5B] font-mono-num">
                      {jobsStats.active}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white border border-[#E2DFD7] p-3">
                    <div className="text-[#6B7280]">بانتظار المراجعة</div>
                    <div className="text-lg font-extrabold text-amber-700 font-mono-num">
                      {jobsStats.pendingReview}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white border border-[#E2DFD7] p-3">
                    <div className="text-[#6B7280]">منتهية</div>
                    <div className="text-lg font-extrabold text-rose-700 font-mono-num">
                      {jobsStats.expired}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white border border-[#E2DFD7] p-3">
                    <div className="text-[#6B7280]">إعلانات مميزة</div>
                    <div className="text-lg font-extrabold text-[#B45309] font-mono-num">
                      {jobsStats.featured}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#121619] text-white border border-[#272D33] p-3">
                    <div className="text-[#CBD5E1]">إيرادات النشر</div>
                    <div className="text-sm font-extrabold text-[#D4A459] font-mono-num mt-0.5">
                      {formatYER(jobsStats.totalRevenueYer)}
                    </div>
                  </div>
                </div>
              )}

              {/* Collapsible Jobs Settings Form */}
              <div className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowJobsSettings((p) => !p)}
                  className="w-full px-4 py-3 flex items-center justify-between text-xs font-extrabold text-[#121619] hover:bg-[#F7F6F2] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Settings2 className="w-4 h-4 text-[#0E7C5B]" />
                    <span>إعدادات قسم الوظائف (الرسوم، مدة العرض، والموافقة)</span>
                  </span>
                  {showJobsSettings ? (
                    <ChevronUp className="w-4 h-4 text-[#6B7280]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#6B7280]" />
                  )}
                </button>

                {showJobsSettings && (
                  <form
                    onSubmit={handleSaveJobsConfig}
                    className="p-4 pt-2 border-t border-[#F0EDE6] space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <div>
                        <label className="block font-bold mb-1 text-[#374151]">
                          رسوم نشر الوظيفة (ر.ي)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={jobsConfig.postingFeeYer}
                          onChange={(e) =>
                            setJobsConfig((prev) => ({
                              ...prev,
                              postingFeeYer: Math.max(0, Number(e.target.value || 0)),
                            }))
                          }
                          className="w-full min-h-[40px] px-3 rounded-lg border border-[#D1CEC5] font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-bold mb-1 text-[#374151]">
                          رسوم التمييز بالأعلى (ر.ي)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={jobsConfig.featuredFeeYer}
                          onChange={(e) =>
                            setJobsConfig((prev) => ({
                              ...prev,
                              featuredFeeYer: Math.max(0, Number(e.target.value || 0)),
                            }))
                          }
                          className="w-full min-h-[40px] px-3 rounded-lg border border-[#D1CEC5] font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block font-bold mb-1 text-[#374151]">
                          المدة الافتراضية (أيام)
                        </label>
                        <select
                          value={jobsConfig.defaultDurationDays}
                          onChange={(e) =>
                            setJobsConfig((prev) => ({
                              ...prev,
                              defaultDurationDays: Number(e.target.value),
                            }))
                          }
                          className="w-full min-h-[40px] px-3 rounded-lg border border-[#D1CEC5] bg-white font-bold"
                        >
                          {jobsConfig.allowedDurationsDays.map((d) => (
                            <option key={d} value={d}>
                              {d} يوم
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold mb-1 text-[#374151]">
                          المدد المسموحة للمعلنين
                        </label>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {[7, 14, 30, 60, 90].map((d) => {
                            const checked = jobsConfig.allowedDurationsDays.includes(d);
                            return (
                              <label
                                key={d}
                                className={`px-2 py-1 rounded-md border text-[11px] font-bold cursor-pointer ${
                                  checked
                                    ? 'bg-[#121619] text-white border-[#121619]'
                                    : 'bg-[#F7F6F2] text-[#374151] border-[#D1CEC5]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  className="sr-only"
                                  checked={checked}
                                  onChange={() => {
                                    setJobsConfig((prev) => {
                                      const nextAllowed = checked
                                        ? prev.allowedDurationsDays.filter((x) => x !== d)
                                        : [...prev.allowedDurationsDays, d].sort((a, b) => a - b);
                                      if (nextAllowed.length === 0) return prev;
                                      return {
                                        ...prev,
                                        allowedDurationsDays: nextAllowed,
                                        defaultDurationDays: nextAllowed.includes(
                                          prev.defaultDurationDays
                                        )
                                          ? prev.defaultDurationDays
                                          : nextAllowed[0],
                                      };
                                    });
                                  }}
                                />
                                {d}ي
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#121619]">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={jobsConfig.enabled}
                            onChange={(e) =>
                              setJobsConfig((p) => ({ ...p, enabled: e.target.checked }))
                            }
                            className="w-4 h-4 accent-[#0E7C5B]"
                          />
                          <span>تفعيل نشر الوظائف</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={jobsConfig.requireAdminApproval}
                            onChange={(e) =>
                              setJobsConfig((p) => ({
                                ...p,
                                requireAdminApproval: e.target.checked,
                              }))
                            }
                            className="w-4 h-4 accent-[#0E7C5B]"
                          />
                          <span>يتطلب موافقة الإدارة</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={jobsConfig.allowWalletPayment}
                            onChange={(e) =>
                              setJobsConfig((p) => ({
                                ...p,
                                allowWalletPayment: e.target.checked,
                              }))
                            }
                            className="w-4 h-4 accent-[#0E7C5B]"
                          />
                          <span>الدفع من المحفظة</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={jobsConfig.allowManualTransferRef}
                            onChange={(e) =>
                              setJobsConfig((p) => ({
                                ...p,
                                allowManualTransferRef: e.target.checked,
                              }))
                            }
                            className="w-4 h-4 accent-[#0E7C5B]"
                          />
                          <span>السداد برقم حوالة</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={jobsConfig.allowFreeForAdmins}
                            onChange={(e) =>
                              setJobsConfig((p) => ({
                                ...p,
                                allowFreeForAdmins: e.target.checked,
                              }))
                            }
                            className="w-4 h-4 accent-[#0E7C5B]"
                          />
                          <span>إعفاء الإدارة من الرسوم</span>
                        </label>
                      </div>
                      <button
                        type="submit"
                        disabled={savingConfig}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{savingConfig ? 'جاري الحفظ...' : 'حفظ الإعدادات'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {filteredJobs.length === 0 ? (
                <div className="bg-white border border-[#E2DFD7] rounded-2xl p-8 text-center text-xs text-[#6B7280] space-y-3">
                  <p>لا توجد إعلانات وظائف مطابقة لخيارات البحث.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingJob(null);
                      setJobModalOpen(true);
                    }}
                    className="min-h-[38px] px-4 rounded-xl bg-[#0E7C5B] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>نشر وظيفة جديدة</span>
                  </button>
                </div>
              ) : (
                filteredJobs.map((job) => {
                  const isBusy = busyId === job.id;
                  const confirmingDelete =
                    confirmDelete?.kind === 'job' && confirmDelete.id === job.id;
                  return (
                    <div
                      key={job.id}
                      className={`bg-white border rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                        job.approvalStatus === 'pending_review'
                          ? 'border-amber-300 bg-amber-50/30'
                          : job.isExpired
                            ? 'border-rose-200 bg-rose-50/20'
                            : 'border-[#E2DFD7]'
                      }`}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-[#121619]">{job.title}</span>
                          {job.featured && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D]">
                              <Sparkles className="w-3 h-3" />
                              مميزة
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-[#F7F6F2] text-[#374151] border border-[#E2DFD7]">
                            {JOB_CATEGORY_LABELS[job.category]}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-[#F7F6F2] text-[#374151]">
                            {JOB_WORK_TYPE_LABELS[job.workType]}
                          </span>
                          {job.verified && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-[#0E7C5B]/10 text-[#0B6449]">
                              <BadgeCheck className="w-3.5 h-3.5" />
                              موثق
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border ${
                              job.approvalStatus === 'pending_review'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : job.approvalStatus === 'rejected'
                                  ? 'bg-red-50 text-red-700 border-red-200'
                                  : 'bg-[#0E7C5B]/10 text-[#0B6449] border-[#0E7C5B]/20'
                            }`}
                          >
                            {JOB_APPROVAL_STATUS_LABELS[job.approvalStatus || 'approved']}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold ${
                              job.isExpired
                                ? 'bg-red-100 text-red-800'
                                : job.status === 'open'
                                  ? 'bg-[#0E7C5B]/10 text-[#0B6449]'
                                  : job.status === 'paused'
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-red-50 text-red-700 border border-red-200'
                            }`}
                          >
                            {job.isExpired ? 'منتهي الصلاحية' : JOB_STATUS_LABELS[job.status]}
                          </span>
                        </div>
                        <div className="text-xs text-[#6B7280] flex flex-wrap gap-x-3 gap-y-1">
                          <span>{job.companyName}</span>
                          <span>{job.governorate}</span>
                          <span className="font-mono-num">{job.applicantsCount} متقدم</span>
                          <span className="font-mono-num">
                            الانتهاء: {(job.expiresAt || job.deadline || '').slice(0, 10) || 'غير محدد'}
                          </span>
                          <span>
                            الدفع: <strong>{JOB_PAYMENT_STATUS_LABELS[job.paymentStatus || 'free']}</strong>
                            {typeof job.totalFeeYer === 'number' && job.totalFeeYer > 0
                              ? ` (${formatYER(job.totalFeeYer)})`
                              : ''}
                          </span>
                          {job.paymentRef && (
                            <span className="font-mono-num text-[#121619]">
                              مرجع: {job.paymentRef}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setEditingJob(job);
                            setJobModalOpen(true);
                          }}
                          className="min-h-[36px] px-2.5 rounded-xl text-xs font-semibold border border-[#E2DFD7] bg-white hover:bg-[#F7F6F2] text-[#121619] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                        {job.approvalStatus === 'pending_review' && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleUpdateJob(job, {
                                  approvalStatus: 'approved',
                                  paymentStatus:
                                    job.paymentStatus === 'pending_transfer'
                                      ? 'verified'
                                      : job.paymentStatus,
                                  status: 'open',
                                })
                              }
                              className="min-h-[36px] px-3 rounded-xl text-xs font-bold bg-[#0E7C5B] text-white cursor-pointer disabled:opacity-60 inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>اعتماد ونشر</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleUpdateJob(job, {
                                  approvalStatus: 'rejected',
                                  status: 'closed',
                                })
                              }
                              className="min-h-[36px] px-3 rounded-xl text-xs font-bold border border-red-200 bg-red-50 text-red-700 cursor-pointer disabled:opacity-60 inline-flex items-center gap-1"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>رفض</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateJob(job, { featured: !job.featured })}
                          className={`min-h-[36px] px-2.5 rounded-xl text-xs font-semibold border cursor-pointer disabled:opacity-60 inline-flex items-center gap-1 ${
                            job.featured
                              ? 'bg-[#FEF3C7] border-[#FCD34D] text-[#92400E]'
                              : 'bg-white border-[#E2DFD7] text-[#121619]'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{job.featured ? 'إلغاء التمييز' : 'تمييز'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateJob(job, { extendDays: 14, status: 'open' })}
                          className="min-h-[36px] px-2.5 rounded-xl text-xs font-semibold border border-[#E2DFD7] bg-white hover:bg-[#F7F6F2] text-[#121619] cursor-pointer disabled:opacity-60"
                        >
                          +14 يوم
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUpdateJob(job, { verified: !job.verified })}
                          className={`min-h-[36px] px-2.5 rounded-xl text-xs font-semibold border cursor-pointer disabled:opacity-60 inline-flex items-center gap-1 ${
                            job.verified
                              ? 'bg-[#0E7C5B]/10 border-[#0E7C5B]/30 text-[#0B6449]'
                              : 'bg-white border-[#E2DFD7] text-[#121619] hover:bg-[#F7F6F2]'
                          }`}
                        >
                          <BadgeCheck className="w-3.5 h-3.5" />
                          <span>{job.verified ? 'إلغاء التوثيق' : 'توثيق'}</span>
                        </button>
                        {job.status === 'open' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUpdateJob(job, { status: 'paused' })}
                            className="min-h-[36px] px-2.5 rounded-xl text-xs font-semibold border border-amber-200 bg-amber-50 text-amber-800 cursor-pointer disabled:opacity-60 inline-flex items-center gap-1"
                          >
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>إيقاف</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleUpdateJob(job, { status: 'open' })}
                            className="min-h-[36px] px-2.5 rounded-xl text-xs font-semibold border border-[#0E7C5B]/30 bg-[#0E7C5B]/10 text-[#0B6449] cursor-pointer disabled:opacity-60 inline-flex items-center gap-1"
                          >
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>فتح</span>
                          </button>
                        )}
                        {confirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteJob(job.id)}
                              className="min-h-[38px] px-3 rounded-xl text-xs font-semibold bg-red-600 text-white hover:bg-red-700 cursor-pointer disabled:opacity-60"
                            >
                              تأكيد الحذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(null)}
                              className="min-h-[38px] px-2.5 rounded-xl text-xs font-semibold border border-[#E2DFD7] text-[#6B7280] cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDelete({ kind: 'job', id: job.id })}
                            aria-label={`حذف ${job.title}`}
                            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-60 inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* SUB-TAB 4: APPLICATIONS */}
          {subTab === 'applications' && (
            <div className="space-y-3">
              {filteredApplications.length === 0 ? (
                <div className="bg-white border border-[#E2DFD7] rounded-2xl p-8 text-center text-xs text-[#6B7280]">
                  لا توجد طلبات توظيف مطابقة للبحث.
                </div>
              ) : (
                filteredApplications.map((app) => {
                  const isBusy = busyId === app.id;
                  const confirmingDelete =
                    confirmDelete?.kind === 'application' && confirmDelete.id === app.id;
                  return (
                    <div
                      key={app.id}
                      className="bg-white border border-[#E2DFD7] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-[#121619]">{app.fullName}</span>
                          <span className="text-xs text-[#6B7280] font-mono-num">{app.phone}</span>
                          <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-[#F7F6F2] text-[#374151]">
                            خبرة {app.experienceYears} سنوات
                          </span>
                        </div>
                        <div className="text-xs text-[#4B5563] flex flex-wrap gap-x-3 gap-y-1">
                          <span>الوظيفة: {app.jobTitle}</span>
                          <span>الجهة: {app.companyName}</span>
                          <span>المدينة: {app.city}</span>
                        </div>
                        {app.coverMessage && (
                          <p className="text-[11px] text-[#6B7280] bg-[#F7F6F2] rounded-lg px-2.5 py-1.5 line-clamp-2">
                            {app.coverMessage}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <label htmlFor={`app-status-${app.id}`} className="sr-only">
                          حالة طلب التوظيف
                        </label>
                        <select
                          id={`app-status-${app.id}`}
                          disabled={isBusy}
                          value={app.status}
                          onChange={(e) =>
                            handleUpdateApplicationStatus(
                              app,
                              e.target.value as JobApplicationStatus
                            )
                          }
                          className="min-h-[40px] px-3 rounded-xl text-xs font-semibold border border-[#E2DFD7] bg-[#F7F6F2] text-[#121619] cursor-pointer disabled:opacity-60"
                        >
                          {JOB_APP_STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {JOB_APP_STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>

                        {confirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteApplication(app.id)}
                              className="min-h-[38px] px-3 rounded-xl text-xs font-semibold bg-red-600 text-white hover:bg-red-700 cursor-pointer disabled:opacity-60"
                            >
                              تأكيد الحذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(null)}
                              className="min-h-[38px] px-2.5 rounded-xl text-xs font-semibold border border-[#E2DFD7] text-[#6B7280] cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDelete({ kind: 'application', id: app.id })}
                            aria-label={`حذف طلب ${app.fullName}`}
                            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-60 inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </>
      )}

      {/* MODALS & DRAWERS */}
      <AdminMedicalEntityModal
        open={entityModalOpen}
        editingEntity={editingEntity}
        onClose={() => setEntityModalOpen(false)}
        onSaved={(msg) => {
          showSuccess(msg);
          void fetchAll();
        }}
      />

      <AdminMedicalSubAccountsDrawer
        open={subDrawerOpen}
        entityUserId={subDrawerEntityId}
        facilityFallback={subDrawerFacilityFallback}
        onClose={() => {
          setSubDrawerOpen(false);
          setSubDrawerEntityId(null);
          setSubDrawerFacilityFallback(null);
        }}
        onChanged={() => {
          void fetchAll();
        }}
      />

      <AdminFacilityFormModal
        open={facilityModalOpen}
        editingFacility={editingFacility}
        careOwners={careOwners}
        onClose={() => setFacilityModalOpen(false)}
        onSaved={(msg) => {
          showSuccess(msg);
          void fetchAll();
        }}
      />

      <AdminJobFormModal
        open={jobModalOpen}
        editingJob={editingJob}
        suggestedCompanyNames={suggestedCompanyNames}
        defaultDurationDays={jobsConfig.defaultDurationDays}
        onClose={() => setJobModalOpen(false)}
        onSaved={(msg) => {
          showSuccess(msg);
          void fetchAll();
        }}
      />
    </div>
  );
};
