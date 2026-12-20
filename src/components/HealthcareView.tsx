import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getAuthBearerHeaders } from '../services/localAppStorage';
import {
  BadgeCheck,
  Calendar,
  CheckCircle2,
  Clock,
  Hospital,
  MapPin,
  Phone,
  Plus,
  Search,
  Siren,
  Star,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import type { PlatformUser } from '../types/platform';
import {
  APPOINTMENT_SLOT_LABELS,
  APPOINTMENT_STATUS_LABELS,
  HEALTHCARE_TYPE_LABELS,
  type AppointmentStatus,
  type AppointmentTimeSlot,
  type HealthcareAppointment,
  type HealthcareFacility,
  type HealthcareFacilityType,
} from '../utils/communityHubEngine';
import { formatYER } from '../utils/commissionEngine';
import { WebMediaSearchModal } from './media/WebMediaSearchModal';

export interface HealthcareViewProps {
  currentUser: PlatformUser | null;
  governorates?: Array<{ id: string; name: string }>;
  onOpenAuth: () => void;
}

const DEFAULT_FALLBACK_IMG =
  'https://images.unsplash.com/photo-1586773860418-d37222d8fce3?auto=format&fit=crop&w=900&q=80';

function getAuthHeaders(): Record<string, string> {
  return getAuthBearerHeaders({ 'Content-Type': 'application/json' });
}

function getTomorrowIso(): string {
  return new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
}

const APPT_STATUS_STYLES: Record<AppointmentStatus, string> = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  confirmed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  completed: 'bg-sky-50 text-sky-800 border-sky-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const HealthcareView: React.FC<HealthcareViewProps> = ({
  currentUser,
  governorates = [],
  onOpenAuth,
}) => {
  const [activeTab, setActiveTab] = useState<'directory' | 'my_bookings' | 'incoming'>('directory');
  const [facilities, setFacilities] = useState<HealthcareFacility[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<'all' | HealthcareFacilityType>('all');
  const [selectedGov, setSelectedGov] = useState('all');
  const [emergencyOnly, setEmergencyOnly] = useState(false);

  // Bookings lists
  const [myAppointments, setMyAppointments] = useState<HealthcareAppointment[]>([]);
  const [incomingAppointments, setIncomingAppointments] = useState<HealthcareAppointment[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);

  // Booking Modal
  const [bookingFacility, setBookingFacility] = useState<HealthcareFacility | null>(null);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [bookSpecialty, setBookSpecialty] = useState('');
  const [bookServiceName, setBookServiceName] = useState('');
  const [bookDate, setBookDate] = useState(getTomorrowIso());
  const [bookSlot, setBookSlot] = useState<AppointmentTimeSlot>('morning');
  const [bookNotes, setBookNotes] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<HealthcareAppointment | null>(null);

  // Add Facility Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [facName, setFacName] = useState('');
  const [facType, setFacType] = useState<HealthcareFacilityType>('clinic');
  const [facGov, setFacGov] = useState('أمانة العاصمة');
  const [facDistrict, setFacDistrict] = useState('');
  const [facAddress, setFacAddress] = useState('');
  const [facPhone, setFacPhone] = useState('');
  const [facWhatsapp, setFacWhatsapp] = useState('');
  const [facDescription, setFacDescription] = useState('');
  const [facSpecialties, setFacSpecialties] = useState('');
  const [facServices, setFacServices] = useState('');
  const [facFee, setFacFee] = useState('4000');
  const [facHours, setFacHours] = useState('8:30 صباحاً - 9:30 مساءً');
  const [facEmergency, setFacEmergency] = useState(false);
  const [facImage, setFacImage] = useState('');
  const [creatingFac, setCreatingFac] = useState(false);
  const [facFormError, setFacFormError] = useState<string | null>(null);
  const [webSearchOpen, setWebSearchOpen] = useState(false);
  const [confirmDeleteFacId, setConfirmDeleteFacId] = useState<string | null>(null);

  const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'staff';
  const ownsAnyFacility = useMemo(
    () => Boolean(currentUser && facilities.some((f) => f.ownerId === currentUser.id)),
    [currentUser, facilities]
  );

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 4500);
  };

  const fetchFacilities = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/healthcare/facilities', {
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'تعذر تحميل المنشآت الطبية.');
      setFacilities(Array.isArray(data.facilities) ? data.facilities : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال بالخادم.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchAppointments = useCallback(
    async (scope: 'mine' | 'facility' | 'all') => {
      if (!currentUser) return;
      setLoadingBookings(true);
      try {
        const res = await fetch(`/api/healthcare/appointments?scope=${scope}`, {
          headers: getAuthHeaders(),
          credentials: 'include',
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && Array.isArray(data.appointments)) {
          if (scope === 'mine') setMyAppointments(data.appointments);
          else setIncomingAppointments(data.appointments);
        }
      } catch {
        // silent transient
      } finally {
        setLoadingBookings(false);
      }
    },
    [currentUser]
  );

  useEffect(() => {
    void fetchFacilities();
  }, [fetchFacilities]);

  useEffect(() => {
    if (!currentUser) return;
    if (activeTab === 'my_bookings') {
      void fetchAppointments('mine');
    } else if (activeTab === 'incoming') {
      void fetchAppointments(isAdmin ? 'all' : 'facility');
    }
  }, [activeTab, currentUser, isAdmin, fetchAppointments]);

  const govOptions = useMemo(() => {
    const names = new Set<string>(governorates.map((g) => g.name));
    for (const f of facilities) if (f.governorate) names.add(f.governorate);
    return Array.from(names);
  }, [governorates, facilities]);

  const filteredFacilities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return facilities.filter((f) => {
      if (selectedType !== 'all' && f.facilityType !== selectedType) return false;
      if (selectedGov !== 'all' && f.governorate !== selectedGov) return false;
      if (emergencyOnly && !f.emergency24h) return false;
      if (q) {
        const hay = [
          f.name,
          f.description,
          f.governorate,
          f.district,
          f.specialties.join(' '),
          f.services.map((s) => s.name).join(' '),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [facilities, selectedType, selectedGov, emergencyOnly, searchQuery]);

  const emergencyCount = useMemo(
    () => facilities.filter((f) => f.emergency24h).length,
    [facilities]
  );

  const openBooking = (fac: HealthcareFacility) => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    setBookingFacility(fac);
    setPatientName(currentUser.name || '');
    setPatientPhone(currentUser.phone || '');
    setPatientAge('');
    setBookSpecialty(fac.specialties[0] || 'طب عام');
    setBookServiceName(fac.services[0]?.name || 'كشفية استشارية');
    setBookDate(getTomorrowIso());
    setBookSlot('morning');
    setBookNotes('');
    setBookingError(null);
    setConfirmedBooking(null);
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingFacility) return;
    setBookingBusy(true);
    setBookingError(null);
    try {
      const res = await fetch('/api/healthcare/appointments', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          facilityId: bookingFacility.id,
          patientName,
          patientPhone,
          patientAge: patientAge ? Number(patientAge) : null,
          specialty: bookSpecialty,
          serviceName: bookServiceName,
          appointmentDate: bookDate,
          timeSlot: bookSlot,
          notes: bookNotes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBookingError(data.error || 'تعذر تأكيد الحجز.');
        return;
      }
      setConfirmedBooking(data.appointment);
      flashNotice(`تم تسجيل موعدك برقم ${data.appointment.bookingCode}`);
    } catch {
      setBookingError('تعذر الاتصال بالخادم أثناء الحجز.');
    } finally {
      setBookingBusy(false);
    }
  };

  const handleUpdateApptStatus = async (apptId: string, status: AppointmentStatus) => {
    try {
      const res = await fetch(`/api/healthcare/appointments/${encodeURIComponent(apptId)}/status`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        flashNotice(data.error || 'تعذر تحديث حالة الموعد.');
        return;
      }
      setMyAppointments((prev) =>
        prev.map((a) => (a.id === apptId ? { ...a, status } : a))
      );
      setIncomingAppointments((prev) =>
        prev.map((a) => (a.id === apptId ? { ...a, status } : a))
      );
      flashNotice('تم تحديث حالة الموعد بنجاح.');
    } catch {
      flashNotice('تعذر الاتصال بالخادم.');
    }
  };

  const handleCreateFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingFac(true);
    setFacFormError(null);
    try {
      const res = await fetch('/api/healthcare/facilities', {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          name: facName,
          facilityType: facType,
          governorate: facGov,
          district: facDistrict,
          address: facAddress,
          phone: facPhone,
          whatsapp: facWhatsapp,
          description: facDescription,
          specialties: facSpecialties,
          services: facServices,
          consultationFeeYer: Number(facFee || 0),
          workingHours: facHours,
          emergency24h: facEmergency,
          image: facImage,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFacFormError(data.error || 'تعذر إضافة المنشأة الطبية.');
        return;
      }
      setFacilities((prev) => [data.facility, ...prev]);
      setAddModalOpen(false);
      setFacName('');
      setFacDistrict('');
      setFacAddress('');
      setFacPhone('');
      setFacWhatsapp('');
      setFacDescription('');
      setFacSpecialties('');
      setFacServices('');
      setFacImage('');
      flashNotice('تمت إضافة المنشأة الطبية بنجاح وأصبحت متاحة للحجز.');
    } catch {
      setFacFormError('تعذر الاتصال بالخادم.');
    } finally {
      setCreatingFac(false);
    }
  };

  const handleDeleteFacility = async (id: string) => {
    try {
      const res = await fetch(`/api/healthcare/facilities/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      if (res.ok) {
        setFacilities((prev) => prev.filter((f) => f.id !== id));
        setConfirmDeleteFacId(null);
        flashNotice('تم حذف المنشأة الطبية.');
      }
    } catch {
      flashNotice('تعذر حذف المنشأة.');
    }
  };

  const selectedServiceObj = bookingFacility?.services.find((s) => s.name === bookServiceName);

  return (
    <section
      dir="rtl"
      data-testid="healthcare-view"
      className="max-w-[1440px] mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-5"
    >
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-l from-[#0B5A44] via-[#0E7C5B] to-[#0F766E] text-white p-5 sm:p-7 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-100">
            <Stethoscope className="w-4 h-4" />
            <span>الرعاية الصحية وحجز المواعيد في كنز اليمن</span>
          </div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold leading-tight">
            المستشفيات والعيادات والمختبرات الطبية
          </h1>
          <p className="text-xs sm:text-sm text-emerald-50/90 leading-relaxed">
            ابحث عن المستشفيات، عيادات الأسنان، المختبرات، مراكز الأشعة، العلاج الطبيعي والصيدليات واحجز موعدك أو خدمتك الطبية بخطوات سريعة.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold text-emerald-50 tabular-nums">
            <span>{facilities.length} منشأة طبية متاحة</span>
            <span className="inline-flex items-center gap-1">
              <Siren className="w-3.5 h-3.5 text-amber-300" />
              {emergencyCount} خدمة طوارئ 24 ساعة
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!currentUser) {
              onOpenAuth();
              return;
            }
            setAddModalOpen(true);
          }}
          className="min-h-[46px] px-5 rounded-xl bg-white text-[#0E7C5B] hover:bg-emerald-50 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة مستشفى / عيادة</span>
        </button>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 text-xs sm:text-sm font-semibold flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="إغلاق التنبيه"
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
          onClick={() => setActiveTab('directory')}
          className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
            activeTab === 'directory'
              ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
              : 'bg-white text-[#374151] border-[#D1CEC5] hover:bg-[#FAF9F6]'
          }`}
        >
          الدليل وحجز المواعيد
        </button>
        <button
          type="button"
          onClick={() => {
            if (!currentUser) {
              onOpenAuth();
              return;
            }
            setActiveTab('my_bookings');
          }}
          className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
            activeTab === 'my_bookings'
              ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
              : 'bg-white text-[#374151] border-[#D1CEC5] hover:bg-[#FAF9F6]'
          }`}
        >
          مواعيدي الطبية
        </button>
        {(isAdmin || ownsAnyFacility) && (
          <button
            type="button"
            onClick={() => setActiveTab('incoming')}
            className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
              activeTab === 'incoming'
                ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                : 'bg-white text-[#374151] border-[#D1CEC5] hover:bg-[#FAF9F6]'
            }`}
          >
            المواعيد الواردة (إدارة)
          </button>
        )}
      </div>

      {/* Directory Tab */}
      {activeTab === 'directory' && (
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
                  placeholder="ابحث باسم المستشفى، العيادة، التخصص أو الخدمة..."
                  className="w-full min-h-[44px] pr-10 pl-3 rounded-xl border border-[#D1CEC5] text-sm bg-[#FAF9F6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]"
                />
              </div>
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
              <button
                type="button"
                onClick={() => setEmergencyOnly((v) => !v)}
                aria-pressed={emergencyOnly}
                className={`md:col-span-3 min-h-[44px] px-3.5 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  emergencyOnly
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
                }`}
              >
                <Siren className="w-4 h-4" />
                <span>طوارئ 24 ساعة فقط</span>
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedType('all')}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedType === 'all'
                    ? 'bg-[#121619] text-white border-[#121619]'
                    : 'bg-white text-[#4B5563] border-[#D1CEC5] hover:bg-[#FAF9F6]'
                }`}
              >
                الكل ({facilities.length})
              </button>
              {(Object.keys(HEALTHCARE_TYPE_LABELS) as HealthcareFacilityType[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedType(key)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedType === key
                      ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                      : 'bg-white text-[#4B5563] border-[#D1CEC5] hover:bg-[#FAF9F6]'
                  }`}
                >
                  {HEALTHCARE_TYPE_LABELS[key]}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-[#0F1419] text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-sm font-bold">
                هل تمثل مستشفى أو عيادة أو صيدلية أو مورد جملة أدوية؟
              </div>
              <p className="text-xs text-gray-300">
                سجّل اشتراكك الرسمي وأرفق الوثائق القانونية لفتح بوابتك المخصصة وإدارة المواعيد والمتجر وطلبات التوريد بالجملة.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  onOpenAuth?.();
                }
              }}
              className="min-h-[42px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold shrink-0 cursor-pointer"
            >
              تسجيل اشتراك طبي / جملة
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-72 rounded-2xl kanz-skeleton border border-[#E2DFD7]" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-center text-sm text-rose-800 space-y-3">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void fetchFacilities()}
                className="min-h-[40px] px-4 rounded-xl bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                إعادة المحاولة
              </button>
            </div>
          ) : filteredFacilities.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#E2DFD7] p-10 text-center space-y-2">
              <Hospital className="w-10 h-10 text-[#9CA3AF] mx-auto" />
              <div className="text-sm font-bold text-[#121619]">لا توجد منشآت مطابقة لبحثك</div>
              <p className="text-xs text-[#4B5563]">جرّب تغيير نوع المنشأة أو المحافظة أو إضافة منشأة جديدة.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredFacilities.map((fac) => {
                const canManage = Boolean(
                  currentUser && (isAdmin || fac.ownerId === currentUser.id)
                );
                return (
                  <article
                    key={fac.id}
                    className="rounded-2xl bg-white border border-[#E2DFD7] overflow-hidden flex flex-col hover:border-[#0E7C5B]/60 transition-colors"
                  >
                    <div className="relative aspect-[16/9] bg-[#F2EFE9] overflow-hidden">
                      <img
                        src={fac.image || DEFAULT_FALLBACK_IMG}
                        alt={fac.name}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = DEFAULT_FALLBACK_IMG;
                        }}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2.5 right-2.5 flex flex-wrap items-center gap-1.5">
                        <span className="px-2.5 py-1 rounded-lg bg-[#121619]/85 text-white text-[11px] font-bold">
                          {HEALTHCARE_TYPE_LABELS[fac.facilityType]}
                        </span>
                        {fac.emergency24h && (
                          <span className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold inline-flex items-center gap-1">
                            <Siren className="w-3 h-3" />
                            <span>طوارئ 24 ساعة</span>
                          </span>
                        )}
                      </div>
                      <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-lg bg-black/70 text-white text-[11px] font-bold inline-flex items-center gap-1 tabular-nums">
                        <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                        {fac.rating.toFixed(1)}
                      </span>
                    </div>

                    <div className="p-4 flex-1 flex flex-col gap-3">
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="text-base font-extrabold text-[#121619] leading-snug">
                            {fac.name}
                          </h2>
                          {fac.verified && (
                            <BadgeCheck className="w-5 h-5 text-[#0E7C5B] shrink-0 mt-0.5" aria-label="موثق" />
                          )}
                        </div>
                        <div className="text-xs text-[#4B5563] flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                          <span className="truncate">
                            {fac.governorate} · {fac.district}
                          </span>
                        </div>
                        <div className="text-xs text-[#4B5563] flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                          <span className="truncate">{fac.workingHours}</span>
                        </div>
                      </div>

                      <p className="text-xs text-[#4B5563] line-clamp-2 leading-relaxed">
                        {fac.description}
                      </p>

                      {fac.specialties.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {fac.specialties.slice(0, 4).map((sp) => (
                            <span
                              key={sp}
                              className="px-2 py-0.5 rounded-md bg-[#ECFDF5] text-[#065F46] text-[11px] font-semibold"
                            >
                              {sp}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-auto pt-3 border-t border-[#F2EFE9] flex items-center justify-between gap-2">
                        <div className="text-xs text-[#4B5563]">
                          <div>الكشفية تبدأ من</div>
                          <div className="text-sm font-extrabold text-[#0E7C5B] tabular-nums">
                            {fac.consultationFeeYer > 0 ? formatYER(fac.consultationFeeYer) : 'استشارة مجانية'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {canManage &&
                            (confirmDeleteFacId === fac.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteFacility(fac.id)}
                                  className="min-h-[38px] px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  تأكيد
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteFacId(null)}
                                  className="min-h-[38px] px-2 rounded-lg bg-gray-100 text-[#374151] text-[11px] font-bold cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteFacId(fac.id)}
                                aria-label="حذف المنشأة"
                                className="min-w-[38px] min-h-[38px] rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            ))}
                          <a
                            href={`tel:${fac.phone}`}
                            aria-label={`اتصال بـ ${fac.name}`}
                            className="min-w-[40px] min-h-[40px] rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-[#121619] hover:bg-[#EFECE4] flex items-center justify-center"
                          >
                            <Phone className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => openBooking(fac)}
                            className="min-h-[40px] px-3.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            <span>احجز موعد</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* My Bookings & Incoming Appointments Tabs */}
      {(activeTab === 'my_bookings' || activeTab === 'incoming') && (
        <div className="space-y-3">
          {loadingBookings ? (
            <div className="h-40 rounded-2xl kanz-skeleton border border-[#E2DFD7]" />
          ) : (activeTab === 'my_bookings' ? myAppointments : incomingAppointments).length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#E2DFD7] p-10 text-center text-sm text-[#4B5563]">
              لا توجد مواعيد مسجلة في هذه القائمة حالياً.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {(activeTab === 'my_bookings' ? myAppointments : incomingAppointments).map((appt) => (
                <div
                  key={appt.id}
                  className="rounded-2xl bg-white border border-[#E2DFD7] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono-num text-[#0E7C5B] font-bold">
                        {appt.bookingCode}
                      </div>
                      <h3 className="text-sm font-extrabold text-[#121619]">{appt.facilityName}</h3>
                      <div className="text-xs text-[#4B5563]">
                        {appt.serviceName} · {appt.specialty}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 ${APPT_STATUS_STYLES[appt.status]}`}
                    >
                      {APPOINTMENT_STATUS_LABELS[appt.status]}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-[#374151] bg-[#FAF9F6] rounded-xl p-3">
                    <div>
                      <span className="text-[#6B7280]">المريض: </span>
                      <strong>{appt.patientName}</strong>
                    </div>
                    <div>
                      <span className="text-[#6B7280]">الهاتف: </span>
                      <strong className="font-mono-num">{appt.patientPhone}</strong>
                    </div>
                    <div>
                      <span className="text-[#6B7280]">التاريخ: </span>
                      <strong className="tabular-nums">{appt.appointmentDate}</strong>
                    </div>
                    <div>
                      <span className="text-[#6B7280]">الرسوم: </span>
                      <strong className="tabular-nums">
                        {appt.feeYer > 0 ? formatYER(appt.feeYer) : 'مجاني'}
                      </strong>
                    </div>
                    <div className="col-span-2 text-[#4B5563]">
                      الفترة: {APPOINTMENT_SLOT_LABELS[appt.timeSlot]}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {activeTab === 'incoming' && appt.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => void handleUpdateApptStatus(appt.id, 'confirmed')}
                        className="min-h-[38px] px-3 rounded-lg bg-[#0E7C5B] text-white text-xs font-bold cursor-pointer"
                      >
                        تأكيد الموعد
                      </button>
                    )}
                    {activeTab === 'incoming' &&
                      (appt.status === 'pending' || appt.status === 'confirmed') && (
                        <button
                          type="button"
                          onClick={() => void handleUpdateApptStatus(appt.id, 'completed')}
                          className="min-h-[38px] px-3 rounded-lg bg-sky-700 text-white text-xs font-bold cursor-pointer"
                        >
                          تمت الزيارة
                        </button>
                      )}
                    {(appt.status === 'pending' || appt.status === 'confirmed') && (
                      <button
                        type="button"
                        onClick={() => void handleUpdateApptStatus(appt.id, 'cancelled')}
                        className="min-h-[38px] px-3 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold cursor-pointer"
                      >
                        إلغاء الموعد
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Book Appointment Modal */}
      {bookingFacility && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`حجز موعد في ${bookingFacility.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setBookingFacility(null);
          }}
          className="fixed inset-0 z-[110] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2DFD7] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold text-[#121619] truncate">
                  حجز موعد / خدمة طبية
                </h3>
                <p className="text-xs text-[#4B5563] truncate">{bookingFacility.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setBookingFacility(null)}
                aria-label="إغلاق نافذة الحجز"
                className="min-w-[40px] min-h-[40px] rounded-xl border border-[#E2DFD7] bg-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {confirmedBooking ? (
              <div className="p-6 text-center space-y-4 overflow-y-auto kanz-safe-bottom">
                <CheckCircle2 className="w-12 h-12 text-[#0E7C5B] mx-auto" />
                <div className="space-y-1">
                  <h4 className="text-base font-extrabold text-[#121619]">
                    تم إرسال طلب الحجز بنجاح
                  </h4>
                  <p className="text-xs text-[#4B5563]">
                    رقم الحجز المرجعي:{' '}
                    <strong className="font-mono-num text-[#0E7C5B]">
                      {confirmedBooking.bookingCode}
                    </strong>
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] p-3.5 text-xs text-right space-y-1">
                  <div>المنشأة: <strong>{confirmedBooking.facilityName}</strong></div>
                  <div>الخدمة: <strong>{confirmedBooking.serviceName}</strong></div>
                  <div>التاريخ: <strong>{confirmedBooking.appointmentDate}</strong></div>
                  <div>الفترة: <strong>{APPOINTMENT_SLOT_LABELS[confirmedBooking.timeSlot]}</strong></div>
                </div>
                <div className="flex flex-wrap gap-2 justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      setBookingFacility(null);
                      setActiveTab('my_bookings');
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold cursor-pointer"
                  >
                    عرض مواعيدي
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingFacility(null)}
                    className="min-h-[42px] px-4 rounded-xl border border-[#D1CEC5] text-xs font-bold cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleConfirmBooking}
                className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1 min-h-0 overscroll-contain kanz-safe-bottom"
              >
                {bookingError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 p-3 text-xs font-semibold">
                    {bookingError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#374151] mb-1">
                      التخصص / القسم
                    </label>
                    <select
                      value={bookSpecialty}
                      onChange={(e) => setBookSpecialty(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm bg-white"
                    >
                      {bookingFacility.specialties.map((sp) => (
                        <option key={sp} value={sp}>
                          {sp}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#374151] mb-1">
                      الخدمة المطلوبة
                    </label>
                    <select
                      value={bookServiceName}
                      onChange={(e) => setBookServiceName(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm bg-white"
                    >
                      {bookingFacility.services.map((svc) => (
                        <option key={svc.id} value={svc.name}>
                          {svc.name} {svc.priceYer ? `(${formatYER(svc.priceYer)})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#374151] mb-1">
                      التاريخ المناسب *
                    </label>
                    <input
                      type="date"
                      required
                      min={new Date().toISOString().slice(0, 10)}
                      value={bookDate}
                      onChange={(e) => setBookDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#374151] mb-1">
                      الفترة الزمنية
                    </label>
                    <select
                      value={bookSlot}
                      onChange={(e) => setBookSlot(e.target.value as AppointmentTimeSlot)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm bg-white"
                    >
                      {(Object.keys(APPOINTMENT_SLOT_LABELS) as AppointmentTimeSlot[]).map((k) => (
                        <option key={k} value={k}>
                          {APPOINTMENT_SLOT_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#374151] mb-1">
                      اسم المريض الكامل *
                    </label>
                    <input
                      type="text"
                      required
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="الاسم الثلاثي"
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#374151] mb-1">العمر</label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={patientAge}
                      onChange={(e) => setPatientAge(e.target.value)}
                      placeholder="اختياري"
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#374151] mb-1">
                    رقم الهاتف للتأكيد *
                  </label>
                  <input
                    type="tel"
                    required
                    value={patientPhone}
                    onChange={(e) => setPatientPhone(e.target.value)}
                    placeholder="77xxxxxxx"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm font-mono-num"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#374151] mb-1">
                    ملاحظات أو أعراض مختصرة (اختياري)
                  </label>
                  <textarea
                    rows={2}
                    value={bookNotes}
                    onChange={(e) => setBookNotes(e.target.value)}
                    placeholder="مثال: فحص دوري أو اسم الطبيب المطلوب..."
                    className="w-full px-3 py-2 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                </div>

                <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#065F46]">الرسوم التقديرية للدفع عند الحضور:</span>
                  <strong className="text-sm text-[#0E7C5B] tabular-nums">
                    {(selectedServiceObj?.priceYer ?? bookingFacility.consultationFeeYer) > 0
                      ? formatYER(selectedServiceObj?.priceYer ?? bookingFacility.consultationFeeYer)
                      : 'استشارة مجانية'}
                  </strong>
                </div>

                <button
                  type="submit"
                  disabled={bookingBusy}
                  className="w-full min-h-[46px] rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                >
                  {bookingBusy ? 'جاري تسجيل الحجز...' : 'تأكيد حجز الموعد'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Add Facility Modal */}
      {addModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="إضافة مستشفى أو عيادة"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAddModalOpen(false);
          }}
          className="fixed inset-0 z-[110] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleCreateFacility}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2DFD7] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-extrabold text-[#121619]">
                إضافة مستشفى أو عيادة أو مركز طبي
              </h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                aria-label="إغلاق"
                className="min-w-[40px] min-h-[40px] rounded-xl border border-[#E2DFD7] bg-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1 min-h-0 overscroll-contain kanz-safe-bottom">
              {facFormError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 p-3 text-xs font-semibold">
                  {facFormError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">اسم المنشأة الطبية *</label>
                  <input
                    type="text"
                    required
                    value={facName}
                    onChange={(e) => setFacName(e.target.value)}
                    placeholder="مثال: مستشفى الأمل الحديث"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">نوع المنشأة *</label>
                  <select
                    value={facType}
                    onChange={(e) => setFacType(e.target.value as HealthcareFacilityType)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm bg-white"
                  >
                    {(Object.keys(HEALTHCARE_TYPE_LABELS) as HealthcareFacilityType[]).map((k) => (
                      <option key={k} value={k}>
                        {HEALTHCARE_TYPE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">المحافظة</label>
                  <select
                    value={facGov}
                    onChange={(e) => setFacGov(e.target.value)}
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
                <div>
                  <label className="block text-xs font-bold mb-1">المديرية / الحي</label>
                  <input
                    type="text"
                    value={facDistrict}
                    onChange={(e) => setFacDistrict(e.target.value)}
                    placeholder="مثال: حدة"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">رسوم الكشفية (ر.ي)</label>
                  <input
                    type="number"
                    min={0}
                    value={facFee}
                    onChange={(e) => setFacFee(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">رقم الهاتف *</label>
                  <input
                    type="tel"
                    required
                    value={facPhone}
                    onChange={(e) => setFacPhone(e.target.value)}
                    placeholder="77xxxxxxx أو 01xxxxxx"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">رقم واتساب (اختياري)</label>
                  <input
                    type="tel"
                    value={facWhatsapp}
                    onChange={(e) => setFacWhatsapp(e.target.value)}
                    placeholder="77xxxxxxx"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">العنوان التفصيلي</label>
                  <input
                    type="text"
                    value={facAddress}
                    onChange={(e) => setFacAddress(e.target.value)}
                    placeholder="الشارع، المعلم القريب"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">ساعات العمل</label>
                  <input
                    type="text"
                    value={facHours}
                    onChange={(e) => setFacHours(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  التخصصات المتوفرة (مفصولة بفاصلة)
                </label>
                <input
                  type="text"
                  value={facSpecialties}
                  onChange={(e) => setFacSpecialties(e.target.value)}
                  placeholder="باطنية، أطفال، نساء وولادة، أسنان..."
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  الخدمات المتاحة للحجز (مفصولة بفاصلة)
                </label>
                <input
                  type="text"
                  value={facServices}
                  onChange={(e) => setFacServices(e.target.value)}
                  placeholder="كشفية استشارية، فحص سونار، تحاليل شاملة..."
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">صورة المنشأة (رابط أو بحث تلقائي)</label>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <input
                    type="text"
                    value={facImage}
                    onChange={(e) => setFacImage(e.target.value)}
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
                <label className="block text-xs font-bold mb-1">نبذة عن المنشأة</label>
                <textarea
                  rows={3}
                  value={facDescription}
                  onChange={(e) => setFacDescription(e.target.value)}
                  placeholder="اذكر أبرز المميزات والأجهزة والكوادر المتوفرة..."
                  className="w-full px-3 py-2 rounded-xl border border-[#D1CEC5] text-sm"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-[#121619] cursor-pointer">
                <input
                  type="checkbox"
                  checked={facEmergency}
                  onChange={(e) => setFacEmergency(e.target.checked)}
                  className="w-4 h-4 accent-rose-600"
                />
                <span>يتوفر قسم طوارئ / خدمة 24 ساعة</span>
              </label>

              <button
                type="submit"
                disabled={creatingFac}
                className="w-full min-h-[46px] rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
              >
                {creatingFac ? 'جاري النشر...' : 'حفظ ونشر المنشأة الطبية'}
              </button>
            </div>
          </form>
        </div>
      )}

      <WebMediaSearchModal
        isOpen={webSearchOpen}
        initialMode="image"
        initialQuery={facName || HEALTHCARE_TYPE_LABELS[facType]}
        onClose={() => setWebSearchOpen(false)}
        onSelectImage={(url) => setFacImage(url)}
      />
    </section>
  );
};
