import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CharacterDialogueBanner } from './common/CharacterDialogueBanner';
import {
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  MessageSquare,
  Paperclip,
  Phone,
  RefreshCw,
  Search,
  Stethoscope,
  Video,
  X,
} from 'lucide-react';
import { getAuthBearerHeaders } from '../services/localAppStorage';
import type { PlatformUser } from '../types/platform';
import {
  APPOINTMENT_SLOT_LABELS,
  APPOINTMENT_STATUS_LABELS,
  CONSULTATION_TYPE_LABELS,
  type AppointmentAttachment,
  type ConsultationType,
  type HealthcareAppointment,
  type HealthcareDoctor,
  type HealthcareFacility,
} from '../utils/communityHubEngine';
import { AppointmentChatDrawer } from './healthcare/AppointmentChatDrawer';
import { TelehealthVideoModal } from './healthcare/TelehealthVideoModal';
import { uploadHealthcareAttachment } from './healthcare/healthcareAttachmentUpload';

interface DoctorPortalViewProps {
  currentUser: PlatformUser | null;
  notify?: (title: string, body?: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
}

const STATUS_BADGE_MAP: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  confirmed: 'bg-sky-50 text-sky-800 border-sky-200',
  completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

export const DoctorPortalView: React.FC<DoctorPortalViewProps> = ({
  currentUser,
  notify,
}) => {
  const [facility, setFacility] = useState<HealthcareFacility | null>(null);
  const [doctor, setDoctor] = useState<HealthcareDoctor | null>(null);
  const [appointments, setAppointments] = useState<HealthcareAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [typeFilter, setTypeFilter] = useState<'all' | ConsultationType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'confirmed' | 'completed' | 'cancelled'>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [openChatId, setOpenChatId] = useState<string | null>(null);
  const [activeVideoAppt, setActiveVideoAppt] = useState<HealthcareAppointment | null>(null);
  const [completingAppt, setCompletingAppt] = useState<HealthcareAppointment | null>(null);

  const [diagnosisSummary, setDiagnosisSummary] = useState('');
  const [prescriptionNotes, setPrescriptionNotes] = useState('');
  const [facilityNotes, setFacilityNotes] = useState('');
  const [completionAttachments, setCompletionAttachments] = useState<AppointmentAttachment[]>([]);
  const [uploadingCompletionFile, setUploadingCompletionFile] = useState(false);
  const [submittingCompletion, setSubmittingCompletion] = useState(false);
  const [completionError, setCompletionError] = useState('');
  const completionFileRef = useRef<HTMLInputElement | null>(null);

  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [togglingAvailability, setTogglingAvailability] = useState(false);

  const loadWorkspace = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch('/api/healthcare/doctor/workspace', {
        credentials: 'include',
        headers: getAuthBearerHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setFacility(data.facility || null);
        setDoctor(data.doctor || null);
        setAppointments(Array.isArray(data.appointments) ? data.appointments : []);
      }
    } catch {
      // Ignore fetch glitch
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace(false);
  }, [loadWorkspace]);

  const handleUpdatedAppointment = useCallback((updated: HealthcareAppointment) => {
    setAppointments((prev) =>
      prev.map((a) => (a.id === updated.id ? updated : a))
    );
    setActiveVideoAppt((prev) => (prev && prev.id === updated.id ? updated : prev));
  }, []);

  const handleToggleAvailability = async (field: 'available' | 'remoteConsultationEnabled') => {
    if (!doctor || togglingAvailability) return;
    setTogglingAvailability(true);
    const nextValue = field === 'available' ? !doctor.available : !doctor.remoteConsultationEnabled;
    try {
      const res = await fetch('/api/healthcare/doctor/availability', {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ [field]: nextValue }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.doctor) {
        setDoctor(data.doctor);
        notify?.('تم التحديث', 'تم حفظ حالة الاستقبال الطبي بنجاح.', 'success');
      } else {
        notify?.('تعذر التحديث', data?.error || 'تعذر حفظ حالة التوفر.', 'error');
      }
    } catch {
      notify?.('تعذر التحديث', 'تعذر الاتصال بالخادم.', 'error');
    } finally {
      setTogglingAvailability(false);
    }
  };

  const handleStatusChange = async (
    appointmentId: string,
    status: 'confirmed' | 'completed' | 'cancelled'
  ) => {
    try {
      const res = await fetch(
        `/api/healthcare/appointments/${encodeURIComponent(appointmentId)}/status`,
        {
          method: 'PATCH',
          credentials: 'include',
          headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ status }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.appointment) {
        handleUpdatedAppointment(data.appointment);
        notify?.('تم التحديث', 'تم تحديث حالة الموعد بنجاح.', 'success');
      } else {
        notify?.('تعذر التحديث', data?.error || 'تعذر تحديث حالة الموعد.', 'error');
      }
    } catch {
      notify?.('تعذر التحديث', 'تعذر الاتصال بالخادم.', 'error');
    }
  };

  const openCompletionModal = (appt: HealthcareAppointment) => {
    setCompletingAppt(appt);
    setDiagnosisSummary(appt.diagnosisSummary || '');
    setPrescriptionNotes(appt.prescriptionNotes || '');
    setFacilityNotes(appt.facilityNotes || '');
    setCompletionAttachments([]);
    setCompletionError('');
  };

  const handleCompletionFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingCompletionFile(true);
    setCompletionError('');
    const res = await uploadHealthcareAttachment(file);
    setUploadingCompletionFile(false);
    if (!res.ok) {
      setCompletionError(res.error);
      return;
    }
    setCompletionAttachments((prev) => [...prev, res.attachment].slice(0, 6));
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingAppt || submittingCompletion) return;
    setSubmittingCompletion(true);
    setCompletionError('');
    try {
      const res = await fetch(
        `/api/healthcare/appointments/${encodeURIComponent(completingAppt.id)}/complete`,
        {
          method: 'POST',
          credentials: 'include',
          headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            diagnosisSummary,
            prescriptionNotes,
            facilityNotes,
            attachments: completionAttachments,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCompletionError(data?.error || 'تعذر حفظ خلاصة الاستشارة.');
        return;
      }
      if (data?.appointment) {
        handleUpdatedAppointment(data.appointment);
      }
      setCompletingAppt(null);
      notify?.('تم إتمام الاستشارة', 'تم إرسال التشخيص والوصفة الطبية للمريض.', 'success');
    } catch {
      setCompletionError('تعذر الاتصال بالخادم أثناء الحفظ.');
    } finally {
      setSubmittingCompletion(false);
    }
  };

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const stats = useMemo(() => {
    let pending = 0;
    let activeRemote = 0;
    let todayCount = 0;
    let completed = 0;
    for (const a of appointments) {
      if (a.status === 'pending') pending += 1;
      if (a.status === 'completed') completed += 1;
      if (a.consultationType === 'remote' && a.status !== 'cancelled' && a.status !== 'completed') {
        activeRemote += 1;
      }
      if (a.appointmentDate === todayIso && a.status !== 'cancelled') {
        todayCount += 1;
      }
    }
    return { pending, activeRemote, todayCount, completed };
  }, [appointments, todayIso]);

  const filteredAppointments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return appointments.filter((a) => {
      if (typeFilter !== 'all' && (a.consultationType || 'in_person') !== typeFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (dateFilter && a.appointmentDate !== dateFilter) return false;
      if (q) {
        const hay = `${a.patientName} ${a.patientPhone} ${a.bookingCode} ${a.serviceName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [appointments, typeFilter, statusFilter, dateFilter, searchQuery]);

  if (loading) {
    return (
      <div dir="rtl" className="max-w-7xl mx-auto p-6">
        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-10 text-center text-sm text-[#6B7280]">
          جاري تحميل بوابة الطبيب والمواعيد الطبية...
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
      <CharacterDialogueBanner section="doctor" />
      {/* Header Banner */}
      <section className="rounded-2xl border border-[#D1CEC5] bg-white p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#0E7C5B] flex items-center justify-center shrink-0">
              <Stethoscope className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#121619]">
                بوابة الطبيب والاستشارات عن بُعد
              </h1>
              <p className="text-xs sm:text-sm text-[#4B5563] mt-0.5">
                {doctor
                  ? `${doctor.title} ${doctor.name} · ${doctor.specialty}`
                  : currentUser?.name}
                {facility ? ` — ${facility.name}` : ''}
              </p>
              {doctor && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#374151] tabular-nums">
                  <span className="px-2.5 py-1 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] font-semibold">
                    رسوم الحضور: {doctor.consultationFeeYer.toLocaleString('en-US')} ر.ي
                  </span>
                  {doctor.remoteConsultationEnabled && (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                      رسوم عن بُعد:{' '}
                      {(
                        doctor.remoteConsultationFeeYer ??
                        facility?.remoteConsultationFeeYer ??
                        doctor.consultationFeeYer
                      ).toLocaleString('en-US')}{' '}
                      ر.ي
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {doctor && (
              <>
                <button
                  type="button"
                  disabled={togglingAvailability}
                  onClick={() => handleToggleAvailability('available')}
                  className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                    doctor.available
                      ? 'bg-[#ECFDF5] border-[#0E7C5B] text-[#0E7C5B]'
                      : 'bg-slate-100 border-slate-300 text-slate-700'
                  }`}
                >
                  {doctor.available ? 'متاح لاستقبال المرضى' : 'الاستقبال متوقف مؤقتاً'}
                </button>
                <button
                  type="button"
                  disabled={togglingAvailability}
                  onClick={() => handleToggleAvailability('remoteConsultationEnabled')}
                  className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                    doctor.remoteConsultationEnabled
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-[#FAF9F6] border-[#D1CEC5] text-[#374151]'
                  }`}
                >
                  {doctor.remoteConsultationEnabled
                    ? 'الاستشارة عن بُعد مفعّلة'
                    : 'تفعيل الاستشارة عن بُعد'}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => loadWorkspace(true)}
              disabled={refreshing}
              className="min-h-[42px] px-3.5 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] hover:bg-slate-100 text-xs font-bold text-[#121619] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span>تحديث القائمة</span>
            </button>
          </div>
        </div>
      </section>

      {/* KPI Metrics Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#E2DFD7] bg-white p-4">
          <div className="text-xs font-semibold text-[#6B7280]">بانتظار التأكيد</div>
          <div className="text-2xl font-extrabold text-[#121619] mt-1 tabular-nums">
            {stats.pending}
          </div>
        </div>
        <div className="rounded-xl border border-[#E2DFD7] bg-white p-4">
          <div className="text-xs font-semibold text-[#6B7280]">استشارات عن بُعد نشطة</div>
          <div className="text-2xl font-extrabold text-[#0E7C5B] mt-1 tabular-nums">
            {stats.activeRemote}
          </div>
        </div>
        <div className="rounded-xl border border-[#E2DFD7] bg-white p-4">
          <div className="text-xs font-semibold text-[#6B7280]">مواعيد اليوم</div>
          <div className="text-2xl font-extrabold text-[#121619] mt-1 tabular-nums">
            {stats.todayCount}
          </div>
        </div>
        <div className="rounded-xl border border-[#E2DFD7] bg-white p-4">
          <div className="text-xs font-semibold text-[#6B7280]">استشارات مكتملة</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
            {stats.completed}
          </div>
        </div>
      </section>

      {/* Filters Toolbar */}
      <section className="rounded-2xl border border-[#E2DFD7] bg-white p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث باسم المريض، رقم الجوال، أو رمز الحجز..."
            className="w-full min-h-[42px] pr-9 pl-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs text-[#121619]"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as any)}
          aria-label="تصفية حسب نوع الاستشارة"
          className="min-h-[42px] px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-semibold text-[#121619]"
        >
          <option value="all">كل أنواع المعاينات</option>
          <option value="remote">استشارة عن بُعد</option>
          <option value="in_person">معاينة حضورية</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          aria-label="تصفية حسب الحالة"
          className="min-h-[42px] px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-semibold text-[#121619]"
        >
          <option value="all">كل الحالات</option>
          <option value="pending">قيد التأكيد</option>
          <option value="confirmed">مؤكد</option>
          <option value="completed">مكتمل</option>
          <option value="cancelled">ملغي</option>
        </select>

        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          aria-label="تصفية حسب التاريخ"
          className="min-h-[42px] px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs font-semibold text-[#121619]"
        />
        {dateFilter && (
          <button
            type="button"
            onClick={() => setDateFilter('')}
            className="min-h-[42px] px-3 rounded-xl border border-[#D1CEC5] text-xs font-bold text-[#374151] hover:bg-slate-100 cursor-pointer"
          >
            مسح التاريخ
          </button>
        )}
      </section>

      {/* Appointments Queue */}
      <section className="space-y-3" data-testid="doctor-appointments-list">
        {filteredAppointments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D1CEC5] bg-white p-10 text-center space-y-2">
            <Stethoscope className="w-8 h-8 text-[#9CA3AF] mx-auto" />
            <div className="text-sm font-bold text-[#121619]">
              لا توجد مواعيد أو استشارات مطابقة حالياً
            </div>
            <p className="text-xs text-[#6B7280]">
              ستظهر هنا حجوزات المرضى المسندة إليك فور تأكيدها أو طلبها من قسم المستشفيات والعيادات.
            </p>
          </div>
        ) : (
          filteredAppointments.map((appt) => {
            const isRemote = appt.consultationType === 'remote';
            const attachments = Array.isArray(appt.attachments) ? appt.attachments : [];
            const isChatOpen = openChatId === appt.id;
            return (
              <article
                key={appt.id}
                data-testid={`doctor-appt-card-${appt.id}`}
                className="rounded-2xl border border-[#D1CEC5] bg-white p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs font-bold font-mono-num text-[#121619]">
                        {appt.bookingCode}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-lg border text-xs font-bold ${
                          isRemote
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {CONSULTATION_TYPE_LABELS[isRemote ? 'remote' : 'in_person']}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-lg border text-xs font-bold ${
                          STATUS_BADGE_MAP[appt.status] || STATUS_BADGE_MAP.pending
                        }`}
                      >
                        {APPOINTMENT_STATUS_LABELS[appt.status] || appt.status}
                      </span>
                    </div>

                    <h2 className="text-base font-extrabold text-[#121619]">
                      {appt.patientName}
                      {appt.patientAge ? (
                        <span className="text-xs font-semibold text-[#6B7280] mr-2 tabular-nums">
                          ({appt.patientAge} سنة)
                        </span>
                      ) : null}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4B5563]">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Phone className="w-3.5 h-3.5 text-[#0E7C5B]" />
                        {appt.patientPhone}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3.5 h-3.5 text-[#0E7C5B]" />
                        {appt.appointmentDate}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#0E7C5B]" />
                        {APPOINTMENT_SLOT_LABELS[appt.timeSlot]}
                        {appt.scheduledTime ? ` · الساعة ${appt.scheduledTime}` : ''}
                      </span>
                      <span className="font-bold text-[#121619] tabular-nums">
                        الرسوم: {appt.feeYer.toLocaleString('en-US')} ر.ي
                      </span>
                    </div>

                    {appt.notes && (
                      <div className="rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] px-3 py-2 text-xs text-[#374151]">
                        <span className="font-bold text-[#121619]">ملاحظة المريض: </span>
                        {appt.notes}
                      </div>
                    )}
                  </div>

                  {/* Primary Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {appt.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(appt.id, 'confirmed')}
                        className="min-h-[42px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>تأكيد الموعد</span>
                      </button>
                    )}

                    {appt.status !== 'cancelled' && (
                      <button
                        type="button"
                        data-testid={`doctor-video-btn-${appt.id}`}
                        onClick={() => setActiveVideoAppt(appt)}
                        className="min-h-[42px] px-3.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Video className="w-4 h-4" />
                        <span>دخول مكالمة فيديو</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setOpenChatId(isChatOpen ? null : appt.id)}
                      className="min-h-[42px] px-3.5 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] hover:bg-slate-100 text-[#121619] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare className="w-4 h-4 text-[#0E7C5B]" />
                      <span>
                        المراسلة والملفات ({(appt.messages || []).length})
                      </span>
                    </button>

                    {appt.status !== 'cancelled' && (
                      <button
                        type="button"
                        data-testid={`doctor-complete-btn-${appt.id}`}
                        onClick={() => openCompletionModal(appt)}
                        className="min-h-[42px] px-3.5 rounded-xl border border-emerald-600 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ClipboardCheck className="w-4 h-4" />
                        <span>
                          {appt.status === 'completed'
                            ? 'تعديل الخلاصة والوصفة'
                            : 'إتمام المعاينة والوصفة'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Patient Medical Attachments */}
                {attachments.length > 0 && (
                  <div className="pt-2 border-t border-[#F2EFE9] space-y-2">
                    <div className="text-xs font-bold text-[#121619]">
                      الملفات والصور المرفقة ({attachments.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {attachments.map((att) =>
                        att.kind === 'image' ? (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() => setPreviewImageUrl(att.url)}
                            className="inline-flex items-center gap-2 p-1.5 pl-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] hover:bg-slate-100 cursor-pointer"
                          >
                            <img
                              src={att.url}
                              alt={att.name}
                              className="w-9 h-9 rounded-lg object-cover border border-[#E2DFD7]"
                            />
                            <span className="text-xs font-semibold text-[#121619] max-w-[160px] truncate">
                              {att.name}
                            </span>
                          </button>
                        ) : (
                          <a
                            key={att.id}
                            href={att.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] hover:bg-slate-100 text-xs font-semibold text-[#121619]"
                          >
                            <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                            <span className="max-w-[160px] truncate">{att.name}</span>
                          </a>
                        )
                      )}
                    </div>
                  </div>
                )}

                {/* Clinical Completion Summary if Completed */}
                {appt.diagnosisSummary && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-1.5 text-xs">
                    <div className="font-extrabold text-emerald-900">
                      ملخص التشخيص والاستشارة الطبية
                    </div>
                    <div className="text-[#121619]">{appt.diagnosisSummary}</div>
                    {appt.prescriptionNotes && (
                      <div className="text-[#374151]">
                        <span className="font-bold">الوصفة / التوصية العلاجية: </span>
                        {appt.prescriptionNotes}
                      </div>
                    )}
                  </div>
                )}

                {/* Inline Chat & Attachment Drawer */}
                {isChatOpen && (
                  <AppointmentChatDrawer
                    appointment={appt}
                    viewerRole="doctor"
                    onUpdatedAppointment={handleUpdatedAppointment}
                    onOpenVideoCall={
                      appt.status !== 'cancelled' ? () => setActiveVideoAppt(appt) : undefined
                    }
                  />
                )}
              </article>
            );
          })
        )}
      </section>

      {/* Complete Consultation Modal */}
      {completingAppt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="complete-consult-title"
          className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3"
        >
          <div className="w-full max-w-xl bg-white rounded-2xl border border-[#D1CEC5] shadow-xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#F2EFE9] pb-3">
              <div>
                <h3 id="complete-consult-title" className="text-base font-extrabold text-[#121619]">
                  إتمام الاستشارة الطبية وإرسال الوصفة
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  المريض: {completingAppt.patientName} ({completingAppt.bookingCode})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompletingAppt(null)}
                aria-label="إغلاق النافذة"
                className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCompleteSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#121619] mb-1">
                  التقييم الطبي والتشخيص المبدئي *
                </label>
                <textarea
                  rows={3}
                  required
                  value={diagnosisSummary}
                  onChange={(e) => setDiagnosisSummary(e.target.value)}
                  placeholder="اكتب خلاصة التشخيص والتقييم الطبي للمريض..."
                  className="w-full p-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs text-[#121619]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#121619] mb-1">
                  الوصفة الطبية / التوصيات الدوائية
                </label>
                <textarea
                  rows={3}
                  value={prescriptionNotes}
                  onChange={(e) => setPrescriptionNotes(e.target.value)}
                  placeholder="الأدوية المقترحة، الجرعات، أو الفحوصات المطلوبة..."
                  className="w-full p-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs text-[#121619]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#121619] mb-1">
                  ملاحظات المتابعة القادمة
                </label>
                <input
                  type="text"
                  value={facilityNotes}
                  onChange={(e) => setFacilityNotes(e.target.value)}
                  placeholder="مثال: مراجعة بعد أسبوع مع إحضار نتائج التحليل..."
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs text-[#121619]"
                />
              </div>

              <div className="space-y-2">
                <input
                  ref={completionFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={handleCompletionFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => completionFileRef.current?.click()}
                  disabled={uploadingCompletionFile}
                  className="min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] hover:bg-slate-100 text-xs font-bold text-[#121619] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Paperclip className="w-4 h-4 text-[#0E7C5B]" />
                  <span>
                    {uploadingCompletionFile
                      ? 'جاري رفع الوصفة...'
                      : 'إرفاق صورة وصفة أو ملف PDF (اختياري)'}
                  </span>
                </button>
                {completionAttachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {completionAttachments.map((att) => (
                      <span
                        key={att.id}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900"
                      >
                        {att.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {completionError && (
                <div className="text-xs font-bold text-rose-700">{completionError}</div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F2EFE9]">
                <button
                  type="button"
                  onClick={() => setCompletingAppt(null)}
                  className="min-h-[42px] px-4 rounded-xl border border-[#D1CEC5] text-xs font-bold text-[#374151] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submittingCompletion}
                  className="min-h-[42px] px-5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {submittingCompletion ? 'جاري الحفظ...' : 'اعتماد وإتمام الاستشارة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Live Video Consultation Modal */}
      {activeVideoAppt && (
        <TelehealthVideoModal
          appointment={activeVideoAppt}
          viewerRole="doctor"
          currentUser={currentUser}
          onClose={() => setActiveVideoAppt(null)}
          onUpdatedAppointment={handleUpdatedAppointment}
        />
      )}

      {/* Attachment Lightbox */}
      {previewImageUrl && (
        <div
          className="fixed inset-0 z-[95] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div className="relative max-w-3xl max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewImageUrl(null)}
              aria-label="إغلاق الصورة"
              className="absolute -top-3 -left-3 w-9 h-9 rounded-full bg-white text-slate-900 shadow flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={previewImageUrl}
              alt="مرفق المريض الطبي"
              className="max-w-full max-h-[85vh] rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
