import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileCheck2,
  PackagePlus,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Stethoscope,
  Store,
  Trash2,
  Truck,
  XCircle,
} from 'lucide-react';
import type { PlatformUser, YemenGovernorate } from '../types/platform';
import type { AppSection } from './TopNavbar';
import { getAuthBearerHeaders } from '../services/localAppStorage';
import { formatYER } from '../utils/commissionEngine';
import {
  APPOINTMENT_SLOT_LABELS,
  APPOINTMENT_STATUS_LABELS,
  JOB_CATEGORY_LABELS,
  type AppointmentStatus,
  type HealthcareAppointment,
  type HealthcareFacility,
  type JobCategory,
} from '../utils/communityHubEngine';
import {
  MEDICAL_ROLE_LABELS,
  MEDICAL_SUBSCRIPTION_STATUS_LABELS,
  WHOLESALE_ORDER_STATUS_LABELS,
  computeMedicalDocCompletion,
  getMedicalDocRequirements,
  isMedicalRole,
  type MedicalEntityRole,
  type MedicalWholesaleOrder,
  type WholesaleOrderStatus,
} from '../utils/medicalSubscriptionEngine';

interface MedicalPortalViewProps {
  currentUser: PlatformUser | null;
  governorates: YemenGovernorate[];
  onNavigateSection: (section: AppSection) => void;
}

interface WholesalerSummary {
  userId: string;
  storeId: string | null;
  name: string;
  directorName: string;
  licenseNumber: string;
  governorate: string;
  district: string;
  phone: string;
  verified: boolean;
  rating: number;
  storeName: string;
}

type PortalTab = 'facility' | 'appointments' | 'wholesale' | 'jobs' | 'documents';

export const MedicalPortalView: React.FC<MedicalPortalViewProps> = ({
  currentUser,
  governorates,
  onNavigateSection,
}) => {
  const role: MedicalEntityRole =
    currentUser && isMedicalRole(currentUser.role) ? currentUser.role : 'hospital';
  const isWholesaler = role === 'medical_wholesaler';
  const isPharmacy = role === 'pharmacy';
  const isClinicOrHospital = role === 'hospital' || role === 'clinic';

  const defaultTab: PortalTab = isWholesaler ? 'wholesale' : isPharmacy ? 'facility' : 'appointments';
  const [tab, setTab] = useState<PortalTab>(defaultTab);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Facility state
  const [myFacility, setMyFacility] = useState<HealthcareFacility | null>(null);
  const [facForm, setFacForm] = useState({
    workingHours: '',
    consultationFeeYer: 0,
    phone: '',
    whatsapp: '',
    address: '',
    description: '',
    specialtiesText: '',
    emergency24h: false,
  });

  // Appointments state
  const [appointments, setAppointments] = useState<HealthcareAppointment[]>([]);

  // Wholesale B2B state
  const [wholesalers, setWholesalers] = useState<WholesalerSummary[]>([]);
  const [wholesaleOrders, setWholesaleOrders] = useState<MedicalWholesaleOrder[]>([]);
  const [directoryStats, setDirectoryStats] = useState<{
    hospitals: number;
    clinics: number;
    pharmacies: number;
    wholesalers: number;
  } | null>(null);

  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [draftItems, setDraftItems] = useState<
    Array<{ name: string; quantity: number; unit: string; targetPriceYer: string }>
  >([{ name: '', quantity: 10, unit: 'كرتون', targetPriceYer: '' }]);
  const [quoteInputs, setQuoteInputs] = useState<Record<string, string>>({});

  // Quick job post state
  const [jobForm, setJobForm] = useState({
    title: '',
    category: 'medical' as JobCategory,
    governorate: currentUser?.governorate || governorates[0]?.name || 'أمانة العاصمة',
    description: '',
    contactPhone: currentUser?.phone || '',
  });

  const flashSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setErrorMsg('');
    setTimeout(() => setSuccessMsg((prev) => (prev === msg ? '' : prev)), 4000);
  };

  const fetchWorkspace = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    setErrorMsg('');
    const headers = getAuthBearerHeaders();
    try {
      const [facRes, apptRes, wsRes, ordersRes, statsRes] = await Promise.all([
        !isWholesaler
          ? fetch('/api/healthcare/facilities?includeInactive=true', { credentials: 'include', headers })
          : Promise.resolve(null),
        isClinicOrHospital
          ? fetch('/api/healthcare/appointments', { credentials: 'include', headers })
          : Promise.resolve(null),
        fetch('/api/medical/wholesalers', { credentials: 'include', headers }),
        fetch('/api/medical/wholesale-orders', { credentials: 'include', headers }),
        fetch('/api/medical/directory-stats', { credentials: 'include', headers }),
      ]);

      if (facRes && facRes.ok) {
        const facData = await facRes.json().catch(() => null);
        const owned = (facData?.facilities || []).find(
          (f: HealthcareFacility) => f.ownerId === currentUser.id
        );
        if (owned) {
          setMyFacility(owned);
          setFacForm({
            workingHours: owned.workingHours || '',
            consultationFeeYer: Number(owned.consultationFeeYer || 0),
            phone: owned.phone || '',
            whatsapp: owned.whatsapp || '',
            address: owned.address || '',
            description: owned.description || '',
            specialtiesText: (owned.specialties || []).join('، '),
            emergency24h: Boolean(owned.emergency24h),
          });
        }
      }

      if (apptRes && apptRes.ok) {
        const apptData = await apptRes.json().catch(() => null);
        if (Array.isArray(apptData?.appointments)) {
          setAppointments(apptData.appointments);
        }
      }

      if (wsRes.ok) {
        const wsData = await wsRes.json().catch(() => null);
        const list: WholesalerSummary[] = Array.isArray(wsData?.wholesalers)
          ? wsData.wholesalers
          : [];
        setWholesalers(list);
        if (!selectedSupplierId && list[0]?.userId) {
          setSelectedSupplierId(list[0].userId);
        }
      }

      if (ordersRes.ok) {
        const oData = await ordersRes.json().catch(() => null);
        if (Array.isArray(oData?.orders)) {
          setWholesaleOrders(oData.orders);
        }
      }

      if (statsRes.ok) {
        const sData = await statsRes.json().catch(() => null);
        if (sData?.stats) setDirectoryStats(sData.stats);
      }
    } catch {
      setErrorMsg('تعذر تحميل بيانات البوابة الطبية حالياً.');
    } finally {
      setLoading(false);
    }
  }, [currentUser, isClinicOrHospital, isWholesaler, selectedSupplierId]);

  useEffect(() => {
    fetchWorkspace();
  }, [fetchWorkspace]);

  const docCompletion = useMemo(
    () => computeMedicalDocCompletion(role, currentUser?.medicalDocs),
    [role, currentUser?.medicalDocs]
  );

  const handleSaveFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myFacility) return;
    setBusyId('facility');
    setErrorMsg('');
    try {
      const specialties = facForm.specialtiesText
        .split(/[،,]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch(`/api/healthcare/facilities/${myFacility.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          name: myFacility.name,
          facilityType: myFacility.facilityType,
          governorate: myFacility.governorate,
          district: myFacility.district,
          address: facForm.address,
          phone: facForm.phone,
          whatsapp: facForm.whatsapp,
          description: facForm.description,
          specialties: specialties.length > 0 ? specialties : myFacility.specialties,
          services: myFacility.services,
          consultationFeeYer: Number(facForm.consultationFeeYer) || 0,
          workingHours: facForm.workingHours,
          emergency24h: facForm.emergency24h,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حفظ بيانات المنشأة.');
        return;
      }
      if (data?.facility) setMyFacility(data.facility);
      flashSuccess('تم حفظ تحديثات المنشأة ومزامنتها مع قسم المستشفيات والعيادات.');
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAppointmentStatus = async (appt: HealthcareAppointment, nextStatus: AppointmentStatus) => {
    setBusyId(appt.id);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/healthcare/appointments/${appt.id}/status`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => null);
        setErrorMsg(d?.error || 'تعذر تحديث حالة الموعد.');
        return;
      }
      setAppointments((prev) => prev.map((a) => (a.id === appt.id ? { ...a, status: nextStatus } : a)));
      flashSuccess(`تم تحديث الموعد ${appt.bookingCode} إلى «${APPOINTMENT_STATUS_LABELS[nextStatus]}».`);
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitWholesaleOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('create-wholesale');
    setErrorMsg('');
    try {
      const res = await fetch('/api/medical/wholesale-orders', {
        method: 'POST',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          supplierUserId: selectedSupplierId,
          items: draftItems
            .filter((i) => i.name.trim().length >= 2)
            .map((i) => ({
              name: i.name.trim(),
              quantity: Math.max(1, Number(i.quantity) || 1),
              unit: i.unit.trim() || 'كرتون',
              targetPriceYer: i.targetPriceYer ? Number(i.targetPriceYer) : null,
            })),
          notes: orderNotes.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر إرسال طلب التوريد.');
        return;
      }
      if (data?.order) {
        setWholesaleOrders((prev) => [data.order, ...prev]);
      }
      setDraftItems([{ name: '', quantity: 10, unit: 'كرتون', targetPriceYer: '' }]);
      setOrderNotes('');
      flashSuccess('تم إرسال طلب التوريد بالجملة إلى المورد بنجاح.');
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateWholesaleStatus = async (
    order: MedicalWholesaleOrder,
    nextStatus: WholesaleOrderStatus
  ) => {
    setBusyId(order.id);
    setErrorMsg('');
    try {
      const quoteVal = quoteInputs[order.id] ? Number(quoteInputs[order.id]) : undefined;
      const res = await fetch(`/api/medical/wholesale-orders/${order.id}/status`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          status: nextStatus,
          supplierQuoteYer: quoteVal && quoteVal > 0 ? quoteVal : undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر تحديث طلب التوريد.');
        return;
      }
      if (data?.order) {
        setWholesaleOrders((prev) => prev.map((o) => (o.id === order.id ? data.order : o)));
      }
      flashSuccess(`تم تحديث الطلب ${order.orderCode} إلى «${WHOLESALE_ORDER_STATUS_LABELS[nextStatus]}».`);
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePostQuickJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('job');
    setErrorMsg('');
    try {
      const res = await fetch('/api/jobs', {
        method: 'POST',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          companyName: currentUser?.medicalEntityName || currentUser?.name || 'منشأة طبية',
          title: jobForm.title,
          category: jobForm.category,
          workType: 'full_time',
          governorate: jobForm.governorate,
          salaryNegotiable: true,
          description: jobForm.description,
          requirements: ['مؤهل علمي وترخيص مزاولة مهنة سارٍ'],
          contactPhone: jobForm.contactPhone,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر نشر إعلان الوظيفة.');
        return;
      }
      setJobForm((prev) => ({ ...prev, title: '', description: '' }));
      flashSuccess('تم نشر إعلان الوظيفة في قسم الوظائف بنجاح.');
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  if (!currentUser) {
    return (
      <div dir="rtl" className="max-w-3xl mx-auto p-6 bg-white border border-[#E2DFD7] rounded-2xl text-center">
        يرجى تسجيل الدخول للوصول إلى البوابة الطبية.
      </div>
    );
  }

  const tabs: Array<{ id: PortalTab; label: string; icon: React.ReactNode; show: boolean }> = [
    { id: 'appointments', label: 'المواعيد والحجوزات', icon: <CalendarClock className="w-4 h-4" />, show: isClinicOrHospital },
    { id: 'facility', label: isPharmacy ? 'ملف الصيدلية' : 'ملف المنشأة والخدمات', icon: <Building2 className="w-4 h-4" />, show: !isWholesaler },
    {
      id: 'wholesale',
      label: isWholesaler ? 'طلبات التوريد الواردة (جملة)' : 'توريد الأدوية والمستلزمات',
      icon: <Truck className="w-4 h-4" />,
      show: true,
    },
    { id: 'jobs', label: 'نشر وظائف طبية', icon: <Briefcase className="w-4 h-4" />, show: isClinicOrHospital },
    { id: 'documents', label: 'الوثائق القانونية والاشتراك', icon: <ShieldCheck className="w-4 h-4" />, show: true },
  ];

  const visibleTabs = tabs.filter((t) => t.show);
  const subStatus = currentUser.medicalSubscriptionStatus || (currentUser.accountStatus === 'active' ? 'approved' : 'under_review');

  return (
    <div dir="rtl" className="max-w-[1320px] mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Header Banner */}
      <div className="bg-[#0F1419] text-white rounded-3xl p-5 sm:p-6 border border-white/10 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0E7C5B]/25 border border-[#0E7C5B]/40 text-emerald-200 text-[11px] font-semibold">
              <Stethoscope className="w-3.5 h-3.5" />
              <span>{MEDICAL_ROLE_LABELS[role]}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold truncate">
              {currentUser.medicalEntityName || currentUser.name}
            </h1>
            <div className="text-xs text-gray-300 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{currentUser.governorate} — {currentUser.district}</span>
              {currentUser.medicalLicenseNumber && (
                <span className="font-mono-num">ترخيص: {currentUser.medicalLicenseNumber}</span>
              )}
              {currentUser.medicalDirectorName && (
                <span>المسؤول: {currentUser.medicalDirectorName}</span>
              )}
              <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                <BadgeCheck className="w-3.5 h-3.5" />
                {MEDICAL_SUBSCRIPTION_STATUS_LABELS[subStatus]}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(isPharmacy || isWholesaler) && (
              <button
                type="button"
                onClick={() => onNavigateSection('merchant')}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-semibold cursor-pointer"
              >
                <Store className="w-4 h-4" />
                <span>{isWholesaler ? 'إدارة كتالوج الجملة بالسوق' : 'إدارة متجر الصيدلية بالسوق'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateSection(isClinicOrHospital ? 'healthcare' : 'storefront')}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
            >
              <ExternalLink className="w-4 h-4" />
              <span>{isClinicOrHospital ? 'دليل المستشفيات والعيادات' : 'تصفح السوق العام'}</span>
            </button>
            <button
              type="button"
              onClick={fetchWorkspace}
              disabled={loading}
              aria-label="تحديث البيانات"
              className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Partner stats bar */}
        {directoryStats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-white/10">
            <div className="bg-white/5 rounded-xl p-2.5">
              <div className="text-[11px] text-gray-300">المستشفيات المعتمدة</div>
              <div className="text-lg font-bold font-mono-num">{directoryStats.hospitals}</div>
            </div>
            <div className="bg-white/5 rounded-xl p-2.5">
              <div className="text-[11px] text-gray-300">العيادات والمراكز</div>
              <div className="text-lg font-bold font-mono-num">{directoryStats.clinics}</div>
            </div>
            <div className="bg-white/5 rounded-xl p-2.5">
              <div className="text-[11px] text-gray-300">الصيدليات المرتبطة</div>
              <div className="text-lg font-bold font-mono-num">{directoryStats.pharmacies}</div>
            </div>
            <div className="bg-white/5 rounded-xl p-2.5">
              <div className="text-[11px] text-gray-300">موردو الجملة المعتمدون</div>
              <div className="text-lg font-bold font-mono-num">{directoryStats.wholesalers}</div>
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {visibleTabs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                active
                  ? 'bg-[#121619] text-white border-[#121619]'
                  : 'bg-white text-[#121619] border-[#E2DFD7] hover:bg-[#F7F6F2]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Feedback */}
      {successMsg && (
        <div role="status" className="p-3 bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 text-[#0B6449] text-xs font-semibold rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div role="alert" className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-xl flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TAB: APPOINTMENTS */}
      {tab === 'appointments' && isClinicOrHospital && (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#121619]">حجوزات ومواعيد المرضى</h2>
            <span className="text-xs text-[#6B7280] font-mono-num">{appointments.length} موعد</span>
          </div>
          {appointments.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#6B7280] bg-[#F7F6F2] rounded-xl">
              لا توجد حجوزات جديدة حالياً. تظهر هنا الحجوزات القادمة من قسم المستشفيات والعيادات.
            </div>
          ) : (
            <div className="space-y-2.5">
              {appointments.map((appt) => (
                <div
                  key={appt.id}
                  className="p-3.5 rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num font-bold px-2 py-0.5 rounded bg-[#121619] text-white">
                        {appt.bookingCode}
                      </span>
                      <span className="font-bold text-[#121619]">{appt.patientName}</span>
                      <span className="font-mono-num text-[#6B7280]">{appt.patientPhone}</span>
                    </div>
                    <div className="text-[#4B5563]">
                      {appt.specialty} · {appt.serviceName} · {appt.appointmentDate} ({APPOINTMENT_SLOT_LABELS[appt.timeSlot]})
                    </div>
                  </div>
                  <select
                    aria-label="تغيير حالة الموعد"
                    value={appt.status}
                    disabled={busyId === appt.id}
                    onChange={(e) => handleAppointmentStatus(appt, e.target.value as AppointmentStatus)}
                    className="min-h-[40px] px-3 rounded-xl text-xs font-semibold bg-white border border-[#D1CEC5]"
                  >
                    {(['pending', 'confirmed', 'completed', 'cancelled'] as AppointmentStatus[]).map((s) => (
                      <option key={s} value={s}>{APPOINTMENT_STATUS_LABELS[s]}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: FACILITY PROFILE */}
      {tab === 'facility' && !isWholesaler && (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#121619]">
                {isPharmacy ? 'ملف الصيدلية في الدليل الطبي' : 'بيانات المنشأة الطبية'}
              </h2>
              <p className="text-xs text-[#6B7280]">
                تظهر هذه البيانات للجمهور في قسم المستشفيات والعيادات فور اعتماد الإدارة لحسابك.
              </p>
            </div>
            {myFacility && (
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                  myFacility.active
                    ? 'bg-[#0E7C5B]/10 text-[#0B6449]'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {myFacility.active ? 'ظاهرة للجمهور' : 'بانتظار التفعيل'}
              </span>
            )}
          </div>

          {!myFacility ? (
            <div className="p-6 text-center text-xs text-[#6B7280] bg-[#F7F6F2] rounded-xl">
              لم يتم العثور على بطاقة منشأة مرتبطة بحسابك بعد. يرجى تحديث الصفحة أو التواصل مع الإدارة.
            </div>
          ) : (
            <form onSubmit={handleSaveFacility} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold mb-1">ساعات العمل</label>
                  <input
                    type="text"
                    value={facForm.workingHours}
                    onChange={(e) => setFacForm((p) => ({ ...p, workingHours: e.target.value }))}
                    className="w-full px-3 py-2 min-h-[42px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">رسوم الكشفية (ر.ي)</label>
                  <input
                    type="number"
                    min={0}
                    value={facForm.consultationFeeYer}
                    onChange={(e) => setFacForm((p) => ({ ...p, consultationFeeYer: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 min-h-[42px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">رقم التواصل</label>
                  <input
                    type="text"
                    value={facForm.phone}
                    onChange={(e) => setFacForm((p) => ({ ...p, phone: e.target.value }))}
                    className="w-full px-3 py-2 min-h-[42px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">رقم الواتساب</label>
                  <input
                    type="text"
                    value={facForm.whatsapp}
                    onChange={(e) => setFacForm((p) => ({ ...p, whatsapp: e.target.value }))}
                    className="w-full px-3 py-2 min-h-[42px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl font-mono-num"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">العنوان التفصيلي</label>
                  <input
                    type="text"
                    value={facForm.address}
                    onChange={(e) => setFacForm((p) => ({ ...p, address: e.target.value }))}
                    className="w-full px-3 py-2 min-h-[42px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">التخصصات والخدمات (افصل بفاصلة)</label>
                  <input
                    type="text"
                    value={facForm.specialtiesText}
                    onChange={(e) => setFacForm((p) => ({ ...p, specialtiesText: e.target.value }))}
                    className="w-full px-3 py-2 min-h-[42px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">نبذة تعريفية</label>
                  <textarea
                    rows={3}
                    value={facForm.description}
                    onChange={(e) => setFacForm((p) => ({ ...p, description: e.target.value }))}
                    className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={facForm.emergency24h}
                  onChange={(e) => setFacForm((p) => ({ ...p, emergency24h: e.target.checked }))}
                  className="w-4 h-4 accent-[#0E7C5B]"
                />
                <span>{isPharmacy ? 'مناوبة 24 ساعة' : 'قسم طوارئ متاح 24 ساعة'}</span>
              </label>

              <div>
                <button
                  type="submit"
                  disabled={busyId === 'facility'}
                  className="min-h-[44px] px-6 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {busyId === 'facility' ? 'جاري الحفظ...' : 'حفظ ومزامنة بيانات المنشأة'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* TAB: WHOLESALE B2B ORDERS */}
      {tab === 'wholesale' && (
        <div className="space-y-5">
          {!isWholesaler && (
            <form
              onSubmit={handleSubmitWholesaleOrder}
              className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4"
            >
              <div>
                <h2 className="text-base font-bold text-[#121619]">
                  إنشاء طلب توريد أدوية ومستلزمات طبية بالجملة
                </h2>
                <p className="text-xs text-[#6B7280]">
                  ارفع قائمة احتياجاتك مباشرة إلى تجار الجملة المعتمدين واستلم عروض الأسعار وتتبع التوريد.
                </p>
              </div>

              {wholesalers.length === 0 ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  لا يوجد تجار جملة أدوية معتمدون حالياً. فور اعتماد الإدارة لمورد جملة سيظهر هنا مباشرة.
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold mb-1">اختر تاجر الجملة المعتمد *</label>
                    <select
                      required
                      value={selectedSupplierId}
                      onChange={(e) => setSelectedSupplierId(e.target.value)}
                      className="w-full sm:w-96 min-h-[42px] px-3 text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl"
                    >
                      {wholesalers.map((ws) => (
                        <option key={ws.userId} value={ws.userId}>
                          {ws.name} — {ws.governorate} ({ws.licenseNumber})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2.5">
                    {draftItems.map((item, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          required
                          placeholder="اسم الدواء / المستلزم الطبي"
                          value={item.name}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row))
                            )
                          }
                          className="sm:col-span-5 px-3 py-2 min-h-[40px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl"
                        />
                        <input
                          type="number"
                          min={1}
                          required
                          value={item.quantity}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, quantity: Number(e.target.value) || 1 } : row))
                            )
                          }
                          className="sm:col-span-2 px-3 py-2 min-h-[40px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl font-mono-num"
                        />
                        <input
                          type="text"
                          placeholder="الوحدة (كرتون/علبة)"
                          value={item.unit}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, unit: e.target.value } : row))
                            )
                          }
                          className="sm:col-span-2 px-3 py-2 min-h-[40px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl"
                        />
                        <input
                          type="number"
                          min={0}
                          placeholder="سعر مقترح (ر.ي)"
                          value={item.targetPriceYer}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, targetPriceYer: e.target.value } : row))
                            )
                          }
                          className="sm:col-span-2 px-3 py-2 min-h-[40px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl font-mono-num"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraftItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))
                          }
                          aria-label="حذف الصنف"
                          className="sm:col-span-1 min-h-[40px] flex items-center justify-center rounded-xl border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setDraftItems((prev) => [
                          ...prev,
                          { name: '', quantity: 10, unit: 'كرتون', targetPriceYer: '' },
                        ])
                      }
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-[#E2DFD7] text-xs font-semibold text-[#121619] hover:bg-[#F7F6F2] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة صنف آخر</span>
                    </button>
                  </div>

                  <textarea
                    rows={2}
                    placeholder="ملاحظات إضافية (شروط التخزين البارد، تاريخ الصلاحية المطلوب، عنوان التسليم...)"
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl"
                  />

                  <button
                    type="submit"
                    disabled={busyId === 'create-wholesale'}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" />
                    <span>{busyId === 'create-wholesale' ? 'جاري الإرسال...' : 'إرسال طلب التوريد للمورد'}</span>
                  </button>
                </>
              )}
            </form>
          )}

          {/* Orders list */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#121619] inline-flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#0E7C5B]" />
                <span>{isWholesaler ? 'طلبات التوريد الواردة من المنشآت والصيدليات' : 'سجل طلبات التوريد الخاصة بك'}</span>
              </h3>
              <span className="text-xs text-[#6B7280] font-mono-num">{wholesaleOrders.length}</span>
            </div>

            {wholesaleOrders.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B7280] bg-[#F7F6F2] rounded-xl">
                لا توجد طلبات توريد مسجلة حالياً.
              </div>
            ) : (
              <div className="space-y-3">
                {wholesaleOrders.map((order) => (
                  <div
                    key={order.id}
                    className="p-4 rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded bg-[#121619] text-white">
                          {order.orderCode}
                        </span>
                        <span className="text-sm font-bold text-[#121619]">
                          {isWholesaler ? order.buyerName : order.supplierName}
                        </span>
                        <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-white border border-[#E2DFD7]">
                          {WHOLESALE_ORDER_STATUS_LABELS[order.status]}
                        </span>
                      </div>
                      <div className="text-xs font-mono-num font-bold text-[#0B6449]">
                        {order.supplierQuoteYer
                          ? `عرض السعر: ${formatYER(order.supplierQuoteYer)}`
                          : order.totalEstimateYer > 0
                            ? `تقديري: ${formatYER(order.totalEstimateYer)}`
                            : 'بانتظار التسعير'}
                      </div>
                    </div>

                    <ul className="text-xs text-[#374151] space-y-1 pr-4 list-disc">
                      {order.items.map((it, idx) => (
                        <li key={idx}>
                          {it.name} — {it.quantity} {it.unit}
                          {it.targetPriceYer ? ` (${formatYER(it.targetPriceYer)})` : ''}
                        </li>
                      ))}
                    </ul>

                    {order.notes && (
                      <p className="text-[11px] text-[#6B7280] bg-white rounded-lg px-2.5 py-1.5">
                        ملاحظات: {order.notes}
                      </p>
                    )}

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {isWholesaler && order.status === 'requested' && (
                        <>
                          <input
                            type="number"
                            min={1}
                            placeholder="إجمالي عرض السعر (ر.ي)"
                            value={quoteInputs[order.id] || ''}
                            onChange={(e) =>
                              setQuoteInputs((prev) => ({ ...prev, [order.id]: e.target.value }))
                            }
                            className="w-44 min-h-[38px] px-2.5 text-xs bg-white border border-[#D1CEC5] rounded-xl font-mono-num"
                          />
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handleUpdateWholesaleStatus(order, 'quoted')}
                            className="min-h-[38px] px-3 rounded-xl bg-[#0E7C5B] text-white text-xs font-semibold cursor-pointer"
                          >
                            إرسال عرض سعر
                          </button>
                        </>
                      )}
                      {isWholesaler && order.status === 'approved' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleUpdateWholesaleStatus(order, 'dispatched')}
                          className="min-h-[38px] px-3 rounded-xl bg-[#121619] text-white text-xs font-semibold cursor-pointer"
                        >
                          بدء الشحن والتوصيل
                        </button>
                      )}
                      {!isWholesaler && order.status === 'quoted' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleUpdateWholesaleStatus(order, 'approved')}
                          className="min-h-[38px] px-3 rounded-xl bg-[#0E7C5B] text-white text-xs font-semibold cursor-pointer"
                        >
                          قبول عرض السعر واعتماد التوريد
                        </button>
                      )}
                      {!isWholesaler && order.status === 'dispatched' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleUpdateWholesaleStatus(order, 'delivered')}
                          className="min-h-[38px] px-3 rounded-xl bg-[#0E7C5B] text-white text-xs font-semibold cursor-pointer"
                        >
                          تأكيد الاستلام
                        </button>
                      )}
                      {order.status !== 'delivered' && order.status !== 'cancelled' && (
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() => handleUpdateWholesaleStatus(order, 'cancelled')}
                          className="min-h-[38px] px-3 rounded-xl border border-red-200 text-red-700 bg-white text-xs font-semibold cursor-pointer"
                        >
                          إلغاء
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: QUICK MEDICAL JOB POST */}
      {tab === 'jobs' && isClinicOrHospital && (
        <form
          onSubmit={handlePostQuickJob}
          className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#121619]">نشر إعلان وظيفة طبية أو إدارية</h2>
              <p className="text-xs text-[#6B7280]">يُعرض الإعلان فوراً في قسم الوظائف المستقل.</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('jobs')}
              className="text-xs font-semibold text-[#0E7C5B] hover:underline cursor-pointer"
            >
              عرض قسم الوظائف
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold mb-1">المسمى الوظيفي *</label>
              <input
                type="text"
                required
                value={jobForm.title}
                onChange={(e) => setJobForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="مثال: طبيب أطفال مقيم / ممرض طوارئ"
                className="w-full px-3 py-2 min-h-[42px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">التصنيف</label>
              <select
                value={jobForm.category}
                onChange={(e) => setJobForm((p) => ({ ...p, category: e.target.value as JobCategory }))}
                className="w-full px-3 py-2 min-h-[42px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl"
              >
                {Object.entries(JOB_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">المحافظة</label>
              <select
                value={jobForm.governorate}
                onChange={(e) => setJobForm((p) => ({ ...p, governorate: e.target.value }))}
                className="w-full px-3 py-2 min-h-[42px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl"
              >
                {governorates.map((g) => (
                  <option key={g.id} value={g.name}>{g.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">رقم التواصل</label>
              <input
                type="text"
                value={jobForm.contactPhone}
                onChange={(e) => setJobForm((p) => ({ ...p, contactPhone: e.target.value }))}
                className="w-full px-3 py-2 min-h-[42px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl font-mono-num"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">وصف الوظيفة والمتطلبات *</label>
              <textarea
                rows={3}
                required
                value={jobForm.description}
                onChange={(e) => setJobForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={busyId === 'job'}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            <PackagePlus className="w-4 h-4" />
            <span>{busyId === 'job' ? 'جاري النشر...' : 'نشر إعلان الوظيفة'}</span>
          </button>
        </form>
      )}

      {/* TAB: DOCUMENTS & SUBSCRIPTION */}
      {tab === 'documents' && (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#121619]">الوثائق القانونية وحالة الاشتراك</h2>
              <p className="text-xs text-[#6B7280]">
                مرفق {docCompletion.attached} من أصل {docCompletion.required} وثائق إلزامية.
              </p>
            </div>
            <span className="px-3 py-1 rounded-xl text-xs font-semibold bg-[#0E7C5B]/10 text-[#0B6449]">
              {MEDICAL_SUBSCRIPTION_STATUS_LABELS[subStatus]}
            </span>
          </div>

          {currentUser.medicalVerificationNote && (
            <div className="p-3 rounded-xl bg-[#F7F6F2] border border-[#E2DFD7] text-xs text-[#374151]">
              ملاحظة الإدارة: {currentUser.medicalVerificationNote}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {getMedicalDocRequirements(role).map((req) => {
              const ref = currentUser.medicalDocs?.[req.key];
              const isPdf = Boolean(ref?.startsWith('data:application/pdf'));
              return (
                <div key={req.key} className="p-3 rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#121619]">{req.label}</span>
                    {ref ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0E7C5B]">
                        <FileCheck2 className="w-3.5 h-3.5" />
                        مرفقة
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-red-700">ناقصة</span>
                    )}
                  </div>
                  {ref && !isPdf && (
                    <img
                      src={ref}
                      alt={req.label}
                      className="w-full h-36 object-cover rounded-lg border border-[#D1CEC5]"
                    />
                  )}
                  {ref && isPdf && (
                    <div className="p-3 rounded-lg bg-white border border-[#D1CEC5] text-xs font-semibold text-[#0B6449] text-center">
                      ملف PDF محفوظ في ملف الاشتراك
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
