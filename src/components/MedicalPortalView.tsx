import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CharacterDialogueBanner } from './common/CharacterDialogueBanner';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  ExternalLink,
  FileCheck2,
  MessageSquare,
  PackagePlus,
  Phone,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  Store,
  Trash2,
  Truck,
  UserPlus,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import type { PlatformUser, YemenGovernorate } from '../types/platform';
import type { AppSection } from './TopNavbar';
import { getAuthBearerHeaders } from '../services/localAppStorage';
import { formatYER } from '../utils/commissionEngine';
import {
  APPOINTMENT_SLOT_LABELS,
  APPOINTMENT_STATUS_LABELS,
  CONSULTATION_TYPE_LABELS,
  DOCTOR_TITLES,
  JOB_CATEGORY_LABELS,
  WEEKDAY_LABELS,
  buildAppointmentWhatsAppUrl,
  type AppointmentStatus,
  type AppointmentTimeSlot,
  type DoctorTitle,
  type HealthcareAppointment,
  type HealthcareDoctor,
  type HealthcareFacility,
  type HealthcareServiceItem,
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
import { AppointmentChatDrawer } from './healthcare/AppointmentChatDrawer';
import { TelehealthVideoModal } from './healthcare/TelehealthVideoModal';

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

type PortalTab = 'appointments' | 'doctors' | 'facility' | 'wholesale' | 'jobs' | 'documents';

interface DoctorDraftForm {
  name: string;
  title: DoctorTitle;
  specialty: string;
  consultationFeeYer: string;
  followUpFeeYer: string;
  remoteConsultationEnabled: boolean;
  remoteConsultationFeeYer: string;
  qualifications: string;
  experienceYears: string;
  bio: string;
  availableDays: string[];
  availableSlots: AppointmentTimeSlot[];
  slotDurationMinutes: string;
  maxPatientsPerSlot: string;
  available: boolean;
  createPortalAccount: boolean;
  portalPhone: string;
  portalUsername: string;
  portalPassword: string;
  portalAccountActive: boolean;
}

const EMPTY_DOCTOR_FORM: DoctorDraftForm = {
  name: '',
  title: 'أخصائي',
  specialty: '',
  consultationFeeYer: '4000',
  followUpFeeYer: '1500',
  remoteConsultationEnabled: true,
  remoteConsultationFeeYer: '4000',
  qualifications: '',
  experienceYears: '5',
  bio: '',
  availableDays: ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'],
  availableSlots: ['morning', 'evening'],
  slotDurationMinutes: '20',
  maxPatientsPerSlot: '12',
  available: true,
  createPortalAccount: false,
  portalPhone: '',
  portalUsername: '',
  portalPassword: '',
  portalAccountActive: true,
};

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

  const defaultTab: PortalTab = isClinicOrHospital ? 'appointments' : 'wholesale';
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
    remoteConsultationEnabled: true,
    remoteConsultationFeeYer: 4000,
    phone: '',
    whatsapp: '',
    address: '',
    description: '',
    specialtiesText: '',
    emergency24h: false,
  });

  // Doctors & Services state
  const [doctorFormOpen, setDoctorFormOpen] = useState(false);
  const [editingDoctorId, setEditingDoctorId] = useState<string | null>(null);
  const [doctorForm, setDoctorForm] = useState<DoctorDraftForm>(EMPTY_DOCTOR_FORM);
  const [newSpecialtyInput, setNewSpecialtyInput] = useState('');
  const [servicesDraft, setServicesDraft] = useState<HealthcareServiceItem[]>([]);
  const [newServiceDraft, setNewServiceDraft] = useState({
    name: '',
    specialty: '',
    priceYer: '4000',
    durationMinutes: '25',
    preparationNotes: '',
  });

  // Appointments organization & messaging state
  const [appointments, setAppointments] = useState<HealthcareAppointment[]>([]);
  const [apptSearch, setApptSearch] = useState('');
  const [apptDateFilter, setApptDateFilter] = useState('');
  const [apptDoctorFilter, setApptDoctorFilter] = useState('all');
  const [apptStatusFilter, setApptStatusFilter] = useState<'all' | AppointmentStatus>('all');
  const [organizingApptId, setOrganizingApptId] = useState<string | null>(null);
  const [chatApptId, setChatApptId] = useState<string | null>(null);
  const [activeVideoAppt, setActiveVideoAppt] = useState<HealthcareAppointment | null>(null);
  const [scheduleDraft, setScheduleDraft] = useState<{
    doctorId: string;
    appointmentDate: string;
    timeSlot: AppointmentTimeSlot;
    scheduledTime: string;
    queueNumber: string;
    roomLabel: string;
    facilityNotes: string;
  }>({
    doctorId: '',
    appointmentDate: '',
    timeSlot: 'morning',
    scheduledTime: '',
    queueNumber: '',
    roomLabel: '',
    facilityNotes: '',
  });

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

  const syncFacilityIntoForms = useCallback((fac: HealthcareFacility) => {
    setMyFacility(fac);
    setServicesDraft(Array.isArray(fac.services) ? fac.services : []);
    setFacForm({
      workingHours: fac.workingHours || '',
      consultationFeeYer: Number(fac.consultationFeeYer || 0),
      remoteConsultationEnabled: fac.remoteConsultationEnabled !== false,
      remoteConsultationFeeYer:
        fac.remoteConsultationFeeYer !== null && fac.remoteConsultationFeeYer !== undefined
          ? Number(fac.remoteConsultationFeeYer)
          : Number(fac.consultationFeeYer || 4000),
      phone: fac.phone || '',
      whatsapp: fac.whatsapp || '',
      address: fac.address || '',
      description: fac.description || '',
      specialtiesText: (fac.specialties || []).join('، '),
      emergency24h: Boolean(fac.emergency24h),
    });
  }, []);

  const fetchWorkspace = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    setErrorMsg('');
    const headers = getAuthBearerHeaders();
    try {
      const [facRes, apptRes, wsRes, ordersRes, statsRes] = await Promise.all([
        isClinicOrHospital
          ? fetch('/api/healthcare/facilities?includeInactive=true', { credentials: 'include', headers })
          : Promise.resolve(null),
        isClinicOrHospital
          ? fetch('/api/healthcare/appointments?scope=facility', { credentials: 'include', headers })
          : Promise.resolve(null),
        fetch('/api/medical/wholesalers', { credentials: 'include', headers }),
        fetch('/api/medical/wholesale-orders', { credentials: 'include', headers }),
        fetch('/api/medical/directory-stats', { credentials: 'include', headers }),
      ]);

      let owned: HealthcareFacility | undefined;
      if (facRes && facRes.ok) {
        const facData = await facRes.json().catch(() => null);
        owned = (facData?.facilities || []).find(
          (f: HealthcareFacility) => f.ownerId === currentUser.id
        );
      }

      if (!owned && isClinicOrHospital && isMedicalRole(currentUser.role)) {
        const ensureRes = await fetch('/api/healthcare/my-facility/ensure', {
          method: 'POST',
          credentials: 'include',
          headers,
        });
        if (ensureRes.ok) {
          const ensureData = await ensureRes.json().catch(() => null);
          if (ensureData?.facility) owned = ensureData.facility;
        }
      }

      if (owned) {
        syncFacilityIntoForms(owned);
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
  }, [currentUser, isClinicOrHospital, isWholesaler, selectedSupplierId, syncFacilityIntoForms]);

  useEffect(() => {
    fetchWorkspace();
  }, [fetchWorkspace]);

  const docCompletion = useMemo(
    () => computeMedicalDocCompletion(role, currentUser?.medicalDocs),
    [role, currentUser?.medicalDocs]
  );

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const appointmentStats = useMemo(() => {
    return {
      total: appointments.length,
      pending: appointments.filter((a) => a.status === 'pending').length,
      confirmed: appointments.filter((a) => a.status === 'confirmed').length,
      today: appointments.filter((a) => a.appointmentDate === todayIso && a.status !== 'cancelled').length,
    };
  }, [appointments, todayIso]);

  const filteredAppointments = useMemo(() => {
    const q = apptSearch.trim().toLowerCase();
    return appointments.filter((a) => {
      if (apptStatusFilter !== 'all' && a.status !== apptStatusFilter) return false;
      if (apptDateFilter && a.appointmentDate !== apptDateFilter) return false;
      if (apptDoctorFilter !== 'all') {
        if (apptDoctorFilter === 'unassigned') {
          if (a.doctorId) return false;
        } else if (a.doctorId !== apptDoctorFilter) {
          return false;
        }
      }
      if (q) {
        const hay = [
          a.bookingCode,
          a.patientName,
          a.patientPhone,
          a.specialty,
          a.serviceName,
          a.doctorName || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [appointments, apptSearch, apptDateFilter, apptDoctorFilter, apptStatusFilter]);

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
          services: servicesDraft.length > 0 ? servicesDraft : myFacility.services,
          consultationFeeYer: Number(facForm.consultationFeeYer) || 0,
          remoteConsultationEnabled: facForm.remoteConsultationEnabled,
          remoteConsultationFeeYer: Number(facForm.remoteConsultationFeeYer) || 0,
          workingHours: facForm.workingHours,
          emergency24h: facForm.emergency24h,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حفظ بيانات المنشأة.');
        return;
      }
      if (data?.facility) syncFacilityIntoForms(data.facility);
      flashSuccess('تم حفظ تحديثات المنشأة ومزامنتها مع قسم المستشفيات والعيادات.');
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveServicesAndSpecialties = async (
    nextSpecialties: string[],
    nextServices: HealthcareServiceItem[],
    successText: string
  ) => {
    if (!myFacility) return;
    setBusyId('services-sync');
    setErrorMsg('');
    try {
      const res = await fetch(`/api/healthcare/facilities/${myFacility.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          specialties: nextSpecialties,
          services: nextServices,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حفظ التخصصات والأسعار.');
        return;
      }
      if (data?.facility) syncFacilityIntoForms(data.facility);
      flashSuccess(successText);
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveRemoteSettings = async () => {
    if (!myFacility) return;
    setBusyId('remote-settings');
    setErrorMsg('');
    try {
      const res = await fetch(`/api/healthcare/facilities/${myFacility.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          remoteConsultationEnabled: facForm.remoteConsultationEnabled,
          remoteConsultationFeeYer: Number(facForm.remoteConsultationFeeYer) || 0,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حفظ إعدادات الاستشارات عن بعد.');
        return;
      }
      if (data?.facility) syncFacilityIntoForms(data.facility);
      flashSuccess('تم تحديث رسوم وتفعيل الاستشارات الطبية عن بُعد في المنشأة.');
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const openAddDoctorForm = () => {
    setEditingDoctorId(null);
    setDoctorForm({
      ...EMPTY_DOCTOR_FORM,
      specialty: myFacility?.specialties[0] || '',
      consultationFeeYer: String(myFacility?.consultationFeeYer || 4000),
      remoteConsultationEnabled: myFacility?.remoteConsultationEnabled !== false,
      remoteConsultationFeeYer: String(
        myFacility?.remoteConsultationFeeYer ?? myFacility?.consultationFeeYer ?? 4000
      ),
    });
    setDoctorFormOpen(true);
  };

  const openEditDoctorForm = (doc: HealthcareDoctor) => {
    setEditingDoctorId(doc.id);
    setDoctorForm({
      name: doc.name,
      title: doc.title,
      specialty: doc.specialty,
      consultationFeeYer: String(doc.consultationFeeYer),
      followUpFeeYer:
        doc.followUpFeeYer !== null && doc.followUpFeeYer !== undefined
          ? String(doc.followUpFeeYer)
          : '',
      remoteConsultationEnabled: doc.remoteConsultationEnabled !== false,
      remoteConsultationFeeYer:
        doc.remoteConsultationFeeYer !== null && doc.remoteConsultationFeeYer !== undefined
          ? String(doc.remoteConsultationFeeYer)
          : String(doc.consultationFeeYer),
      qualifications: doc.qualifications || '',
      experienceYears: doc.experienceYears !== undefined ? String(doc.experienceYears) : '',
      bio: doc.bio || '',
      availableDays: doc.availableDays.length > 0 ? doc.availableDays : ['السبت', 'الأحد'],
      availableSlots: doc.availableSlots.length > 0 ? doc.availableSlots : ['morning'],
      slotDurationMinutes: String(doc.slotDurationMinutes || 20),
      maxPatientsPerSlot: String(doc.maxPatientsPerSlot || 12),
      available: doc.available,
      createPortalAccount: Boolean(doc.linkedUserId),
      portalPhone: doc.loginPhone || '',
      portalUsername: doc.loginUsername || '',
      portalPassword: '',
      portalAccountActive: doc.portalAccountActive !== false,
    });
    setDoctorFormOpen(true);
  };

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myFacility) return;
    setBusyId('save-doctor');
    setErrorMsg('');
    try {
      const payload: Record<string, unknown> = {
        name: doctorForm.name,
        title: doctorForm.title,
        specialty: doctorForm.specialty,
        consultationFeeYer: Number(doctorForm.consultationFeeYer || 0),
        followUpFeeYer:
          doctorForm.followUpFeeYer.trim() !== '' ? Number(doctorForm.followUpFeeYer) : null,
        remoteConsultationEnabled: doctorForm.remoteConsultationEnabled,
        remoteConsultationFeeYer:
          doctorForm.remoteConsultationFeeYer.trim() !== ''
            ? Number(doctorForm.remoteConsultationFeeYer)
            : Number(doctorForm.consultationFeeYer || 0),
        qualifications: doctorForm.qualifications,
        experienceYears: doctorForm.experienceYears ? Number(doctorForm.experienceYears) : undefined,
        bio: doctorForm.bio,
        availableDays: doctorForm.availableDays,
        availableSlots: doctorForm.availableSlots,
        slotDurationMinutes: Number(doctorForm.slotDurationMinutes || 20),
        maxPatientsPerSlot: Number(doctorForm.maxPatientsPerSlot || 12),
        available: doctorForm.available,
      };
      if (doctorForm.createPortalAccount) {
        payload.createPortalAccount = true;
        payload.portalPhone = doctorForm.portalPhone.trim();
        payload.portalUsername = doctorForm.portalUsername.trim();
        payload.portalAccountActive = doctorForm.portalAccountActive;
        if (doctorForm.portalPassword.trim()) {
          payload.portalPassword = doctorForm.portalPassword.trim();
        }
      }
      const url = editingDoctorId
        ? `/api/healthcare/facilities/${myFacility.id}/doctors/${editingDoctorId}`
        : `/api/healthcare/facilities/${myFacility.id}/doctors`;
      const res = await fetch(url, {
        method: editingDoctorId ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حفظ بيانات الطبيب.');
        return;
      }
      if (data?.facility) syncFacilityIntoForms(data.facility);
      setDoctorFormOpen(false);
      setEditingDoctorId(null);
      flashSuccess(
        editingDoctorId
          ? `تم تحديث ملف ${data?.doctor?.name || 'الطبيب'} بنجاح.`
          : doctorForm.createPortalAccount
            ? `تمت إضافة ${data?.doctor?.name || 'الطبيب'} وتفعيل حساب دخوله لبوابة الاستشارات.`
            : `تمت إضافة ${data?.doctor?.name || 'الطبيب'} إلى كادر المنشأة.`
      );
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleDoctorAvailability = async (doc: HealthcareDoctor) => {
    if (!myFacility) return;
    setBusyId(`doc-toggle-${doc.id}`);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/healthcare/facilities/${myFacility.id}/doctors/${doc.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ available: !doc.available }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر تغيير حالة توفر الطبيب.');
        return;
      }
      if (data?.facility) syncFacilityIntoForms(data.facility);
      flashSuccess(
        !doc.available
          ? `تم تفعيل استقبال الحجوزات عند ${doc.name}.`
          : `تم وضع ${doc.name} في حالة إجازة مؤقتة.`
      );
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteDoctor = async (doctorId: string) => {
    if (!myFacility) return;
    setBusyId(`doc-del-${doctorId}`);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/healthcare/facilities/${myFacility.id}/doctors/${doctorId}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: getAuthBearerHeaders(),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حذف الطبيب.');
        return;
      }
      if (data?.facility) syncFacilityIntoForms(data.facility);
      flashSuccess('تم حذف الطبيب من الكادر.');
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  };

  const openScheduleOrganizer = (appt: HealthcareAppointment) => {
    if (organizingApptId === appt.id) {
      setOrganizingApptId(null);
      return;
    }
    setOrganizingApptId(appt.id);
    setScheduleDraft({
      doctorId: appt.doctorId || '',
      appointmentDate: appt.appointmentDate,
      timeSlot: appt.timeSlot,
      scheduledTime: appt.scheduledTime || '',
      queueNumber: appt.queueNumber ? String(appt.queueNumber) : '',
      roomLabel: appt.roomLabel || '',
      facilityNotes: appt.facilityNotes || '',
    });
  };

  const handleSaveSchedule = async (appt: HealthcareAppointment) => {
    setBusyId(`sched-${appt.id}`);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/healthcare/appointments/${appt.id}/schedule`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthBearerHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          doctorId: scheduleDraft.doctorId,
          appointmentDate: scheduleDraft.appointmentDate,
          timeSlot: scheduleDraft.timeSlot,
          scheduledTime: scheduleDraft.scheduledTime,
          queueNumber: scheduleDraft.queueNumber ? Number(scheduleDraft.queueNumber) : null,
          roomLabel: scheduleDraft.roomLabel,
          facilityNotes: scheduleDraft.facilityNotes,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error || 'تعذر حفظ تنظيم الموعد.');
        return;
      }
      if (data?.appointment) {
        setAppointments((prev) =>
          prev.map((a) => (a.id === appt.id ? data.appointment : a))
        );
      }
      setOrganizingApptId(null);
      flashSuccess(`تم حفظ تنظيم موعد ${appt.bookingCode} وإرسال إشعار للمريض.`);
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
      const d = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(d?.error || 'تعذر تحديث حالة الموعد.');
        return;
      }
      setAppointments((prev) =>
        prev.map((a) => (a.id === appt.id ? d?.appointment || { ...a, status: nextStatus } : a))
      );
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

  const tabs: Array<{ id: PortalTab; label: string; icon: React.ReactNode; show: boolean; badge?: number }> = [
    {
      id: 'appointments',
      label: 'المواعيد والاستشارات',
      icon: <CalendarClock className="w-4 h-4" />,
      show: isClinicOrHospital,
      badge: appointmentStats.pending > 0 ? appointmentStats.pending : undefined,
    },
    {
      id: 'doctors',
      label: 'الأطباء والاستشارات عن بعد',
      icon: <Users className="w-4 h-4" />,
      show: isClinicOrHospital,
      badge: myFacility?.doctors?.length,
    },
    { id: 'facility', label: 'بيانات المنشأة الطبية', icon: <Building2 className="w-4 h-4" />, show: isClinicOrHospital },
    {
      id: 'wholesale',
      label: isWholesaler ? 'طلبات التوريد الواردة (جملة)' : 'توريد الأدوية والمستلزمات',
      icon: <Truck className="w-4 h-4" />,
      show: true,
    },
    { id: 'jobs', label: isPharmacy || isWholesaler ? 'نشر وظائف صيادلة ومندوبين' : 'نشر وظائف طبية', icon: <Briefcase className="w-4 h-4" />, show: true },
    { id: 'documents', label: 'الوثائق القانونية والاشتراك', icon: <ShieldCheck className="w-4 h-4" />, show: true },
  ];

  const visibleTabs = tabs.filter((t) => t.show);
  const subStatus = currentUser.medicalSubscriptionStatus || (currentUser.accountStatus === 'active' ? 'approved' : 'under_review');

  return (
    <div dir="rtl" className="max-w-[1320px] mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
      <CharacterDialogueBanner section="medical" />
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
              <>
                <button
                  type="button"
                  onClick={() => onNavigateSection('merchant')}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-semibold cursor-pointer"
                >
                  <Store className="w-4 h-4" />
                  <span>{isWholesaler ? 'إدارة كتالوج الجملة والبيع' : 'إدارة المنتجات ومتجر الصيدلية'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateSection('business')}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
                >
                  <ClipboardList className="w-4 h-4" />
                  <span>المخزون والفواتير (ERP)</span>
                </button>
              </>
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
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono-num ${
                    active ? 'bg-[#0E7C5B] text-white' : 'bg-[#ECFDF5] text-[#065F46]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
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

      {/* Commerce Guidance Banner for Pharmacies & Wholesalers */}
      {(isPharmacy || isWholesaler) && (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-[#121619]">
              {isWholesaler
                ? 'نشاط تاجر الجملة: عرض المنتجات والبيع بالجملة والتوريد'
                : 'نشاط الصيدلية: عرض المنتجات والأدوية والبيع المباشر'}
            </h2>
            <p className="text-xs text-[#6B7280]">
              {isWholesaler
                ? 'هذه البوابة مخصصة لعرض كتالوج الجملة، تسعير طلبات المستشفيات والصيدليات، وإدارة المخزون والفواتير — بدون حجز مواعيد أو معاينة طبية.'
                : 'أضف الأدوية والمستحضرات في متجرك للبيع المباشر للعملاء وأدر المخزون والفواتير، واطلب التوريد من تجار الجملة أدناه — بدون حجز مواعيد أو معاينة طبية.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateSection('merchant')}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-semibold cursor-pointer"
            >
              إضافة وعرض المنتجات
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('business')}
              className="min-h-[38px] px-3.5 rounded-xl border border-[#E2DFD7] bg-[#F7F6F2] hover:bg-[#ECE9E1] text-[#121619] text-xs font-semibold cursor-pointer"
            >
              نقطة البيع والجرد
            </button>
          </div>
        </div>
      )}

      {/* TAB: APPOINTMENTS */}
      {tab === 'appointments' && isClinicOrHospital && (
        <div className="space-y-4">
          {/* KPI Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-3.5">
              <div className="text-[11px] text-[#6B7280]">إجمالي المواعيد</div>
              <div className="text-xl font-extrabold text-[#121619] font-mono-num">{appointmentStats.total}</div>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5">
              <div className="text-[11px] text-amber-800">بانتظار التأكيد</div>
              <div className="text-xl font-extrabold text-amber-900 font-mono-num">{appointmentStats.pending}</div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5">
              <div className="text-[11px] text-emerald-800">مواعيد مؤكدة</div>
              <div className="text-xl font-extrabold text-emerald-900 font-mono-num">{appointmentStats.confirmed}</div>
            </div>
            <div className="bg-sky-50 border border-sky-200 rounded-2xl p-3.5">
              <div className="text-[11px] text-sky-800">حجوزات اليوم</div>
              <div className="text-xl font-extrabold text-sky-900 font-mono-num">{appointmentStats.today}</div>
            </div>
          </div>

          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#121619]">تنظيم مواعيد المرضى والمراسلة</h2>
                <p className="text-xs text-[#6B7280]">
                  رتّب جدول الأطباء، خصص الساعة ورقم الدور والعيادة، وأرسل رسائل وتنبيهات مباشرة للمرضى.
                </p>
              </div>
              <span className="text-xs text-[#6B7280] font-mono-num">
                عرض {filteredAppointments.length} من {appointments.length}
              </span>
            </div>

            {/* Filter controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input
                type="search"
                value={apptSearch}
                onChange={(e) => setApptSearch(e.target.value)}
                placeholder="بحث باسم المريض، الهاتف، أو الكود..."
                className="min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs"
              />
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={apptDateFilter}
                  onChange={(e) => setApptDateFilter(e.target.value)}
                  aria-label="تصفية بالتاريخ"
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs"
                />
                {apptDateFilter && (
                  <button
                    type="button"
                    onClick={() => setApptDateFilter('')}
                    className="min-h-[40px] px-2.5 rounded-xl border border-[#D1CEC5] text-[11px] font-bold cursor-pointer"
                  >
                    الكل
                  </button>
                )}
              </div>
              <select
                value={apptDoctorFilter}
                onChange={(e) => setApptDoctorFilter(e.target.value)}
                aria-label="تصفية بالطبيب"
                className="min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs"
              >
                <option value="all">جميع الأطباء</option>
                <option value="unassigned">بدون طبيب محدد</option>
                {(myFacility?.doctors || []).map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title} {doc.name} ({doc.specialty})
                  </option>
                ))}
              </select>
              <select
                value={apptStatusFilter}
                onChange={(e) => setApptStatusFilter(e.target.value as 'all' | AppointmentStatus)}
                aria-label="تصفية بالحالة"
                className="min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-xs"
              >
                <option value="all">كل الحالات</option>
                {(['pending', 'confirmed', 'completed', 'cancelled'] as AppointmentStatus[]).map((s) => (
                  <option key={s} value={s}>{APPOINTMENT_STATUS_LABELS[s]}</option>
                ))}
              </select>
            </div>

            {filteredAppointments.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B7280] bg-[#F7F6F2] rounded-xl">
                لا توجد مواعيد مطابقة للبحث الحالي. تظهر هنا حجوزات المرضى القادمة من قسم المستشفيات والعيادات.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredAppointments.map((appt) => {
                  const isOrganizing = organizingApptId === appt.id;
                  const isChatOpen = chatApptId === appt.id;
                  const msgCount = appt.messages?.length || 0;
                  const waHref = buildAppointmentWhatsAppUrl(
                    appt.patientPhone,
                    `مرحباً ${appt.patientName}، بخصوص موعدك ${appt.bookingCode} في ${appt.facilityName} بتاريخ ${appt.appointmentDate}`
                  );

                  return (
                    <div
                      key={appt.id}
                      className="p-3.5 sm:p-4 rounded-2xl border border-[#E2DFD7] bg-[#F7F6F2] space-y-3"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="space-y-1.5 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num font-bold px-2 py-0.5 rounded bg-[#121619] text-white">
                              {appt.bookingCode}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${
                                appt.consultationType === 'remote'
                                  ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                                  : 'bg-white text-[#374151] border-[#D1CEC5]'
                              }`}
                            >
                              {CONSULTATION_TYPE_LABELS[appt.consultationType === 'remote' ? 'remote' : 'in_person']}
                            </span>
                            <span className="font-bold text-sm text-[#121619]">{appt.patientName}</span>
                            {appt.patientAge ? (
                              <span className="text-[11px] text-[#4B5563]">({appt.patientAge} سنة)</span>
                            ) : null}
                            <a
                              href={`tel:${appt.patientPhone}`}
                              className="inline-flex items-center gap-1 font-mono-num text-[#0E7C5B] font-bold hover:underline"
                            >
                              <Phone className="w-3 h-3" />
                              {appt.patientPhone}
                            </a>
                            {appt.queueNumber ? (
                              <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold font-mono-num">
                                دور #{appt.queueNumber}
                              </span>
                            ) : null}
                            {(appt.attachments?.length || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-bold font-mono-num">
                                {appt.attachments!.length} مرفق طبي
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#374151]">
                            <span>
                              <strong>{appt.specialty}</strong> · {appt.serviceName}
                            </span>
                            {appt.doctorName && (
                              <span className="text-[#065F46] font-bold">
                                الطبيب: {appt.doctorName}
                              </span>
                            )}
                            <span className="tabular-nums font-semibold">
                              {appt.appointmentDate} ({APPOINTMENT_SLOT_LABELS[appt.timeSlot]})
                            </span>
                            {appt.scheduledTime && (
                              <span className="inline-flex items-center gap-1 text-[#0E7C5B] font-bold">
                                <Clock className="w-3 h-3" />
                                {appt.scheduledTime}
                              </span>
                            )}
                            {appt.roomLabel && (
                              <span className="px-2 py-0.5 rounded bg-white border border-[#D1CEC5] font-semibold">
                                {appt.roomLabel}
                              </span>
                            )}
                            <span className="font-bold text-[#0E7C5B] tabular-nums">
                              {appt.feeYer > 0 ? formatYER(appt.feeYer) : 'استشارة مجانية'}
                            </span>
                          </div>

                          {appt.notes && (
                            <div className="text-[11px] text-[#4B5563] bg-white px-2.5 py-1.5 rounded-lg border border-[#E2DFD7]">
                              ملاحظة المريض: {appt.notes}
                            </div>
                          )}
                          {appt.facilityNotes && (
                            <div className="text-[11px] text-[#065F46] bg-[#ECFDF5] px-2.5 py-1.5 rounded-lg border border-[#A7F3D0]">
                              توجيه العيادة: {appt.facilityNotes}
                            </div>
                          )}
                          {appt.diagnosisSummary && (
                            <div className="text-[11px] text-[#121619] bg-white px-2.5 py-1.5 rounded-lg border border-[#A7F3D0]">
                              <strong>خلاصة الاستشارة:</strong> {appt.diagnosisSummary}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openScheduleOrganizer(appt)}
                            className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                              isOrganizing
                                ? 'bg-[#121619] text-white border-[#121619]'
                                : 'bg-white text-[#121619] border-[#D1CEC5] hover:bg-[#FAF9F6]'
                            }`}
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>تنظيم الموعد</span>
                          </button>

                          {appt.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => setActiveVideoAppt(appt)}
                              className="min-h-[38px] px-3 rounded-xl bg-[#121619] hover:bg-[#1E293B] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Video className="w-3.5 h-3.5 text-emerald-400" />
                              <span>اتصال فيديو مباشر</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setChatApptId(isChatOpen ? null : appt.id)}
                            className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                              isChatOpen
                                ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                                : 'bg-white text-[#0E7C5B] border-[#0E7C5B]/40 hover:bg-[#ECFDF5]'
                            }`}
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>مراسلة المريض</span>
                            {msgCount > 0 && (
                              <span className="px-1.5 py-0.2 rounded-full bg-black/15 text-[10px] font-mono-num">
                                {msgCount}
                              </span>
                            )}
                          </button>

                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[38px] px-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 text-xs font-bold inline-flex items-center gap-1"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>واتساب</span>
                            </a>
                          )}

                          <select
                            aria-label="تغيير حالة الموعد"
                            value={appt.status}
                            disabled={busyId === appt.id}
                            onChange={(e) => handleAppointmentStatus(appt, e.target.value as AppointmentStatus)}
                            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold bg-white border border-[#D1CEC5]"
                          >
                            {(['pending', 'confirmed', 'completed', 'cancelled'] as AppointmentStatus[]).map((s) => (
                              <option key={s} value={s}>{APPOINTMENT_STATUS_LABELS[s]}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Schedule Organizer Inline Form */}
                      {isOrganizing && (
                        <div className="rounded-xl border border-[#D1CEC5] bg-white p-3.5 space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-extrabold text-[#121619]">
                              تنظيم وتخصيص جدول الموعد ({appt.bookingCode})
                            </h4>
                            <button
                              type="button"
                              onClick={() => setOrganizingApptId(null)}
                              className="text-xs text-[#6B7280] cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-bold mb-1">تعيين الطبيب المعالج</label>
                              <select
                                value={scheduleDraft.doctorId}
                                onChange={(e) =>
                                  setScheduleDraft((p) => ({ ...p, doctorId: e.target.value }))
                                }
                                className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] text-xs bg-white"
                              >
                                <option value="">غير محدد (استقبال عام)</option>
                                {(myFacility?.doctors || []).map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.title} {d.name} — {d.specialty}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold mb-1">تاريخ الموعد</label>
                              <input
                                type="date"
                                value={scheduleDraft.appointmentDate}
                                onChange={(e) =>
                                  setScheduleDraft((p) => ({ ...p, appointmentDate: e.target.value }))
                                }
                                className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold mb-1">الفترة الزمنية</label>
                              <select
                                value={scheduleDraft.timeSlot}
                                onChange={(e) =>
                                  setScheduleDraft((p) => ({
                                    ...p,
                                    timeSlot: e.target.value as AppointmentTimeSlot,
                                  }))
                                }
                                className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] text-xs bg-white"
                              >
                                {(Object.keys(APPOINTMENT_SLOT_LABELS) as AppointmentTimeSlot[]).map((slot) => (
                                  <option key={slot} value={slot}>
                                    {APPOINTMENT_SLOT_LABELS[slot]}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold mb-1">الساعة المحددة (مثال: 09:30 ص)</label>
                              <input
                                type="text"
                                value={scheduleDraft.scheduledTime}
                                onChange={(e) =>
                                  setScheduleDraft((p) => ({ ...p, scheduledTime: e.target.value }))
                                }
                                placeholder="09:30 ص"
                                className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold mb-1">رقم الدور</label>
                              <input
                                type="number"
                                min={1}
                                max={500}
                                value={scheduleDraft.queueNumber}
                                onChange={(e) =>
                                  setScheduleDraft((p) => ({ ...p, queueNumber: e.target.value }))
                                }
                                placeholder="1"
                                className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] text-xs font-mono-num"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold mb-1">العيادة / الغرفة</label>
                              <input
                                type="text"
                                value={scheduleDraft.roomLabel}
                                onChange={(e) =>
                                  setScheduleDraft((p) => ({ ...p, roomLabel: e.target.value }))
                                }
                                placeholder="مثال: عيادة 3 - الدور الثاني"
                                className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] text-xs"
                              />
                            </div>
                            <div className="sm:col-span-2 lg:col-span-3">
                              <label className="block text-[11px] font-bold mb-1">توجيهات وإرشادات للمريض</label>
                              <input
                                type="text"
                                value={scheduleDraft.facilityNotes}
                                onChange={(e) =>
                                  setScheduleDraft((p) => ({ ...p, facilityNotes: e.target.value }))
                                }
                                placeholder="مثال: يرجى إحضار الأشعة السابقة والحضور قبل الموعد بـ 15 دقيقة"
                                className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] text-xs"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={busyId === `sched-${appt.id}`}
                              onClick={() => void handleSaveSchedule(appt)}
                              className="min-h-[38px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                            >
                              {busyId === `sched-${appt.id}` ? 'جاري الحفظ...' : 'حفظ التنظيم وإشعار المريض'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setOrganizingApptId(null)}
                              className="min-h-[38px] px-3 rounded-xl border border-[#D1CEC5] text-xs font-semibold cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Two-Way Messaging Drawer */}
                      {isChatOpen && (
                        <AppointmentChatDrawer
                          appointment={appt}
                          viewerRole="facility"
                          contactPhone={appt.patientPhone}
                          onOpenVideoCall={
                            appt.status !== 'cancelled' ? () => setActiveVideoAppt(appt) : undefined
                          }
                          onUpdatedAppointment={(updated) => {
                            setAppointments((prev) =>
                              prev.map((a) => (a.id === updated.id ? updated : a))
                            );
                          }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: DOCTORS, SPECIALTIES & TELEHEALTH PRICING */}
      {tab === 'doctors' && isClinicOrHospital && (
        <div className="space-y-5">
          {!myFacility ? (
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-6 text-center text-xs text-[#6B7280]">
              جاري تجهيز ملف المنشأة الطبية...
            </div>
          ) : (
            <>
              {/* Facility-Level Remote Consultation Fee & Toggle */}
              <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#121619] flex items-center gap-2">
                      <Video className="w-4 h-4 text-[#0E7C5B]" />
                      <span>إعدادات الاستشارات الطبية عن بُعد (عن طريق الفيديو والملفات)</span>
                    </h2>
                    <p className="text-xs text-[#6B7280]">
                      حدد رسوم الاستشارة الطبية عن بُعد للمنشأة أو فعّل حسابات دخول للأطباء والمستشارين لإدارة مرضاهم عبر الفيديو.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="save-remote-settings-btn"
                    disabled={busyId === 'remote-settings'}
                    onClick={() => void handleSaveRemoteSettings()}
                    className="min-h-[40px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {busyId === 'remote-settings' ? 'جاري الحفظ...' : 'حفظ إعدادات الاستشارة عن بُعد'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl p-3.5">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-[#121619] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={facForm.remoteConsultationEnabled}
                      onChange={(e) =>
                        setFacForm((p) => ({ ...p, remoteConsultationEnabled: e.target.checked }))
                      }
                      className="w-4 h-4 accent-[#0E7C5B]"
                    />
                    <span>تفعيل استقبال طلبات الاستشارات الطبية عن بُعد في المنشأة</span>
                  </label>
                  <div>
                    <label className="block text-[11px] font-bold mb-1">
                      رسوم الاستشارة الطبية عن بُعد الافتراضية للمنشأة (ر.ي)
                    </label>
                    <input
                      type="number"
                      min={0}
                      data-testid="facility-remote-fee-input"
                      value={facForm.remoteConsultationFeeYer}
                      onChange={(e) =>
                        setFacForm((p) => ({
                          ...p,
                          remoteConsultationFeeYer: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full min-h-[38px] px-3 rounded-xl border border-[#D1CEC5] bg-white text-xs font-mono-num"
                    />
                  </div>
                </div>
              </div>

              {/* Doctors Management Card */}
              <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#121619]">
                      كادر الأطباء والمستشارين وحسابات بوابة الاستشارات
                    </h2>
                    <p className="text-xs text-[#6B7280]">
                      أضف أطباء أو مستشاري المنشأة، حدد رسوم الحضور والاستشارة عن بعد، وأنشئ حساب دخول مستقل لكل طبيب.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="open-add-doctor-btn"
                    onClick={openAddDoctorForm}
                    className="min-h-[42px] px-4 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>إضافة طبيب / مستشار</span>
                  </button>
                </div>

                {/* Add / Edit Doctor Form */}
                {doctorFormOpen && (
                  <form
                    onSubmit={handleSaveDoctor}
                    className="rounded-2xl border-2 border-[#0E7C5B]/30 bg-[#FAF9F6] p-4 space-y-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-extrabold text-[#121619]">
                        {editingDoctorId ? 'تعديل بيانات الطبيب' : 'إضافة طبيب جديد إلى الكادر'}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setDoctorFormOpen(false);
                          setEditingDoctorId(null);
                        }}
                        aria-label="إغلاق نموذج الطبيب"
                        className="text-[#6B7280] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold mb-1">اسم الطبيب *</label>
                        <input
                          type="text"
                          required
                          value={doctorForm.name}
                          onChange={(e) => setDoctorForm((p) => ({ ...p, name: e.target.value }))}
                          placeholder="مثال: د. ياسين المعمري"
                          className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">الصفة العلمية *</label>
                        <select
                          value={doctorForm.title}
                          onChange={(e) =>
                            setDoctorForm((p) => ({ ...p, title: e.target.value as DoctorTitle }))
                          }
                          className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white text-xs"
                        >
                          {DOCTOR_TITLES.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">التخصص *</label>
                        <input
                          type="text"
                          required
                          list="facility-specialties-list"
                          value={doctorForm.specialty}
                          onChange={(e) =>
                            setDoctorForm((p) => ({ ...p, specialty: e.target.value }))
                          }
                          placeholder="مثال: باطنية، أطفال، قلب، أسنان..."
                          className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white text-xs"
                        />
                        <datalist id="facility-specialties-list">
                          {myFacility.specialties.map((sp) => (
                            <option key={sp} value={sp} />
                          ))}
                        </datalist>
                      </div>

                      <div>
                        <label className="block text-xs font-bold mb-1">سعر المعاينة الحضورية (ر.ي) *</label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={doctorForm.consultationFeeYer}
                          onChange={(e) =>
                            setDoctorForm((p) => ({ ...p, consultationFeeYer: e.target.value }))
                          }
                          className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">رسوم الاستشارة عن بُعد (ر.ي)</label>
                        <input
                          type="number"
                          min={0}
                          data-testid="doctor-remote-fee-input"
                          value={doctorForm.remoteConsultationFeeYer}
                          onChange={(e) =>
                            setDoctorForm((p) => ({ ...p, remoteConsultationFeeYer: e.target.value }))
                          }
                          placeholder="مثال: 4000"
                          className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">سعر المراجعة / المتابعة (ر.ي)</label>
                        <input
                          type="number"
                          min={0}
                          value={doctorForm.followUpFeeYer}
                          onChange={(e) =>
                            setDoctorForm((p) => ({ ...p, followUpFeeYer: e.target.value }))
                          }
                          placeholder="اختياري"
                          className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">سنوات الخبرة</label>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          value={doctorForm.experienceYears}
                          onChange={(e) =>
                            setDoctorForm((p) => ({ ...p, experienceYears: e.target.value }))
                          }
                          className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white text-xs font-mono-num"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold mb-1">المؤهلات والزمالات</label>
                        <input
                          type="text"
                          value={doctorForm.qualifications}
                          onChange={(e) =>
                            setDoctorForm((p) => ({ ...p, qualifications: e.target.value }))
                          }
                          placeholder="مثال: البورد العربي في طب الأطفال..."
                          className="w-full min-h-[40px] px-3 rounded-xl border border-[#D1CEC5] bg-white text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-bold mb-1">مدة الكشف (د)</label>
                          <input
                            type="number"
                            min={5}
                            max={180}
                            value={doctorForm.slotDurationMinutes}
                            onChange={(e) =>
                              setDoctorForm((p) => ({ ...p, slotDurationMinutes: e.target.value }))
                            }
                            className="w-full min-h-[40px] px-2.5 rounded-xl border border-[#D1CEC5] bg-white text-xs font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold mb-1">سعة الفترة</label>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={doctorForm.maxPatientsPerSlot}
                            onChange={(e) =>
                              setDoctorForm((p) => ({ ...p, maxPatientsPerSlot: e.target.value }))
                            }
                            className="w-full min-h-[40px] px-2.5 rounded-xl border border-[#D1CEC5] bg-white text-xs font-mono-num"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-bold">أيام الدوام الأسبوعية:</label>
                      <div className="flex flex-wrap gap-1.5">
                        {WEEKDAY_LABELS.map((day) => {
                          const checked = doctorForm.availableDays.includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              onClick={() =>
                                setDoctorForm((p) => ({
                                  ...p,
                                  availableDays: checked
                                    ? p.availableDays.filter((d) => d !== day)
                                    : [...p.availableDays, day],
                                }))
                              }
                              className={`min-h-[34px] px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                                checked
                                  ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                                  : 'bg-white text-[#374151] border-[#D1CEC5]'
                              }`}
                            >
                              {day}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-bold">فترات العمل المتاحة للحجز:</label>
                      <div className="flex flex-wrap gap-2">
                        {(['morning', 'afternoon', 'evening'] as AppointmentTimeSlot[]).map((slot) => {
                          const checked = doctorForm.availableSlots.includes(slot);
                          return (
                            <button
                              key={slot}
                              type="button"
                              onClick={() =>
                                setDoctorForm((p) => ({
                                  ...p,
                                  availableSlots: checked
                                    ? p.availableSlots.filter((s) => s !== slot)
                                    : [...p.availableSlots, slot],
                                }))
                              }
                              className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                                checked
                                  ? 'bg-[#121619] text-white border-[#121619]'
                                  : 'bg-white text-[#374151] border-[#D1CEC5]'
                              }`}
                            >
                              {APPOINTMENT_SLOT_LABELS[slot]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={doctorForm.available}
                          onChange={(e) =>
                            setDoctorForm((p) => ({ ...p, available: e.target.checked }))
                          }
                          className="w-4 h-4 accent-[#0E7C5B]"
                        />
                        <span>الطبيب متاح حالياً لاستقبال حجوزات المرضى</span>
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={doctorForm.remoteConsultationEnabled}
                          onChange={(e) =>
                            setDoctorForm((p) => ({
                              ...p,
                              remoteConsultationEnabled: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 accent-[#0E7C5B]"
                        />
                        <span>يستقبل استشارات طبية عن بُعد (فيديو مباشر)</span>
                      </label>
                    </div>

                    {/* Doctor / Consultant Portal Login Provisioning */}
                    <div className="rounded-xl border border-[#A7F3D0] bg-white p-3.5 space-y-3">
                      <label className="flex items-center gap-2 text-xs font-extrabold text-[#065F46] cursor-pointer">
                        <input
                          type="checkbox"
                          data-testid="doctor-create-portal-checkbox"
                          checked={doctorForm.createPortalAccount}
                          onChange={(e) =>
                            setDoctorForm((p) => ({ ...p, createPortalAccount: e.target.checked }))
                          }
                          className="w-4 h-4 accent-[#0E7C5B]"
                        />
                        <span>
                          إنشاء / تفعيل حساب دخول للطبيب أو المستشار لواجهة الاستشارات عن بُعد
                        </span>
                      </label>

                      {doctorForm.createPortalAccount && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                          <div>
                            <label className="block text-[11px] font-bold mb-1">
                              رقم هاتف دخول الطبيب *
                            </label>
                            <input
                              type="tel"
                              required={doctorForm.createPortalAccount}
                              data-testid="doctor-portal-phone-input"
                              value={doctorForm.portalPhone}
                              onChange={(e) =>
                                setDoctorForm((p) => ({ ...p, portalPhone: e.target.value }))
                              }
                              placeholder="77xxxxxxx"
                              className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] text-xs font-mono-num"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold mb-1">
                              اسم المستخدم (اختياري)
                            </label>
                            <input
                              type="text"
                              data-testid="doctor-portal-username-input"
                              value={doctorForm.portalUsername}
                              onChange={(e) =>
                                setDoctorForm((p) => ({ ...p, portalUsername: e.target.value }))
                              }
                              placeholder="dr_yaseen"
                              className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold mb-1">
                              {editingDoctorId
                                ? 'كلمة مرور جديدة (اتركه فارغاً للإبقاء)'
                                : 'كلمة المرور للطبيب *'}
                            </label>
                            <input
                              type="password"
                              required={doctorForm.createPortalAccount && !editingDoctorId}
                              data-testid="doctor-portal-password-input"
                              value={doctorForm.portalPassword}
                              onChange={(e) =>
                                setDoctorForm((p) => ({ ...p, portalPassword: e.target.value }))
                              }
                              placeholder="8 أحرف مع أرقام"
                              className="w-full min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] text-xs"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="inline-flex items-center gap-2 text-[11px] font-bold text-[#121619] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={doctorForm.portalAccountActive}
                                onChange={(e) =>
                                  setDoctorForm((p) => ({
                                    ...p,
                                    portalAccountActive: e.target.checked,
                                  }))
                                }
                                className="w-4 h-4 accent-[#0E7C5B]"
                              />
                              <span>حساب الدخول مفعّل (قم بإلغاء التحديد لتعليق صلاحية الطبيب مؤقتاً)</span>
                            </label>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={busyId === 'save-doctor'}
                        className="min-h-[42px] px-5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        {busyId === 'save-doctor'
                          ? 'جاري الحفظ...'
                          : editingDoctorId
                            ? 'حفظ تعديلات الطبيب'
                            : 'إضافة الطبيب للقائمة'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDoctorFormOpen(false);
                          setEditingDoctorId(null);
                        }}
                        className="min-h-[42px] px-4 rounded-xl border border-[#D1CEC5] bg-white text-xs font-semibold cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  </form>
                )}

                {/* Doctors Cards Grid */}
                {(myFacility.doctors || []).length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#6B7280] bg-[#F7F6F2] rounded-xl border border-dashed border-[#D1CEC5]">
                    لم تضف أطباء بعد. اضغط «إضافة طبيب / أخصائي» لعرض كادركم وأسعار المعاينات للمرضى.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(myFacility.doctors || []).map((doc) => (
                      <div
                        key={doc.id}
                        className="p-3.5 rounded-2xl border border-[#E2DFD7] bg-[#F7F6F2] space-y-2.5 flex flex-col justify-between"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-md bg-[#121619] text-white text-[10px] font-bold">
                                  {doc.title}
                                </span>
                                <h3 className="text-sm font-extrabold text-[#121619]">{doc.name}</h3>
                              </div>
                              <div className="text-xs font-bold text-[#0E7C5B] mt-0.5">
                                التخصص: {doc.specialty}
                                {doc.experienceYears ? ` · خبرة ${doc.experienceYears} سنة` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busyId === `doc-toggle-${doc.id}`}
                              onClick={() => void handleToggleDoctorAvailability(doc)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer shrink-0 ${
                                doc.available
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              {doc.available ? 'متاح للحجز' : 'إجازة مؤقتة'}
                            </button>
                          </div>

                          {doc.qualifications && (
                            <p className="text-[11px] text-[#4B5563]">{doc.qualifications}</p>
                          )}

                          <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
                            <span className="px-2.5 py-1 rounded-lg bg-white border border-[#E2DFD7] font-bold text-[#0E7C5B] tabular-nums">
                              حضوري: {doc.consultationFeeYer > 0 ? formatYER(doc.consultationFeeYer) : 'مجانية'}
                            </span>
                            {doc.remoteConsultationEnabled !== false && (
                              <span className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] font-bold text-[#065F46] tabular-nums inline-flex items-center gap-1">
                                <Video className="w-3 h-3" />
                                عن بُعد:{' '}
                                {(doc.remoteConsultationFeeYer ?? doc.consultationFeeYer) > 0
                                  ? formatYER(doc.remoteConsultationFeeYer ?? doc.consultationFeeYer)
                                  : 'مجانية'}
                              </span>
                            )}
                            {doc.followUpFeeYer !== undefined && doc.followUpFeeYer !== null && (
                              <span className="px-2.5 py-1 rounded-lg bg-white border border-[#E2DFD7] font-semibold text-[#374151] tabular-nums">
                                المراجعة: {doc.followUpFeeYer > 0 ? formatYER(doc.followUpFeeYer) : 'مجانية'}
                              </span>
                            )}
                            <span className="text-[11px] text-[#6B7280]">
                              {doc.slotDurationMinutes} د · حتى {doc.maxPatientsPerSlot} مريض/فترة
                            </span>
                          </div>

                          {doc.linkedUserId && (
                            <div className="text-[11px] px-2.5 py-1.5 rounded-lg bg-white border border-[#A7F3D0] text-[#065F46] font-semibold flex flex-wrap items-center justify-between gap-2">
                              <span>
                                بوابة الطبيب: {doc.loginUsername || doc.loginPhone || 'مرتبط بحساب دخول'}
                              </span>
                              <span
                                className={
                                  doc.portalAccountActive === false ? 'text-rose-700 font-bold' : 'text-emerald-700 font-bold'
                                }
                              >
                                {doc.portalAccountActive === false ? 'معلّق' : 'صلاحية نشطة'}
                              </span>
                            </div>
                          )}

                          <div className="text-[11px] text-[#4B5563]">
                            الأيام: {doc.availableDays.join('، ')}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-[#E2DFD7]">
                          <button
                            type="button"
                            onClick={() => openEditDoctorForm(doc)}
                            className="min-h-[36px] px-3 rounded-lg bg-white border border-[#D1CEC5] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>تعديل</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `doc-del-${doc.id}`}
                            onClick={() => void handleDeleteDoctor(doc.id)}
                            className="min-h-[36px] px-3 rounded-lg bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Specialties & Examination Pricing Card */}
              <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[#121619]">
                    التخصصات الطبية وقائمة أسعار الفحوصات والخدمات
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    أضف التخصصات الطبية وأسعار الفحوصات والعمليات الصغرى لتظهر للمريض أثناء الحجز بدقة.
                  </p>
                </div>

                {/* Specialties Chips Manager */}
                <div className="space-y-2 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] p-3.5">
                  <div className="text-xs font-bold text-[#121619]">التخصصات المتوفرة في المنشأة:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {myFacility.specialties.map((sp) => (
                      <span
                        key={sp}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-bold"
                      >
                        <span>{sp}</span>
                        {myFacility.specialties.length > 1 && (
                          <button
                            type="button"
                            aria-label={`إزالة تخصص ${sp}`}
                            onClick={() =>
                              void handleSaveServicesAndSpecialties(
                                myFacility.specialties.filter((x) => x !== sp),
                                servicesDraft,
                                `تمت إزالة تخصص «${sp}».`
                              )
                            }
                            className="text-emerald-700 hover:text-rose-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={newSpecialtyInput}
                      onChange={(e) => setNewSpecialtyInput(e.target.value)}
                      placeholder="أضف تخصصاً جديداً (مثال: عظام ومفاصل، أنف وأذن وحنجرة)..."
                      className="flex-1 min-h-[38px] px-3 rounded-xl border border-[#D1CEC5] bg-white text-xs"
                    />
                    <button
                      type="button"
                      disabled={busyId === 'services-sync' || newSpecialtyInput.trim().length < 2}
                      onClick={() => {
                        const val = newSpecialtyInput.trim();
                        if (!val) return;
                        const next = Array.from(new Set([...myFacility.specialties, val]));
                        setNewSpecialtyInput('');
                        void handleSaveServicesAndSpecialties(
                          next,
                          servicesDraft,
                          `تمت إضافة تخصص «${val}» بنجاح.`
                        );
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#121619] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      إضافة تخصص
                    </button>
                  </div>
                </div>

                {/* Services & Pricing List */}
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-[#121619]">قائمة المعاينات والفحوصات المسعرة:</div>
                  {servicesDraft.map((svc, idx) => (
                    <div
                      key={svc.id}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6]"
                    >
                      <input
                        type="text"
                        value={svc.name}
                        onChange={(e) =>
                          setServicesDraft((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row))
                          )
                        }
                        placeholder="اسم الخدمة / الفحص"
                        className="sm:col-span-4 min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-xs font-semibold"
                      />
                      <input
                        type="text"
                        value={svc.specialty || ''}
                        onChange={(e) =>
                          setServicesDraft((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, specialty: e.target.value } : row))
                          )
                        }
                        placeholder="التخصص"
                        className="sm:col-span-3 min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        value={svc.priceYer ?? ''}
                        onChange={(e) =>
                          setServicesDraft((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, priceYer: e.target.value === '' ? null : Number(e.target.value) }
                                : row
                            )
                          )
                        }
                        placeholder="السعر (ر.ي)"
                        className="sm:col-span-2 min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-xs font-mono-num"
                      />
                      <input
                        type="number"
                        min={5}
                        max={240}
                        value={svc.durationMinutes ?? 25}
                        onChange={(e) =>
                          setServicesDraft((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, durationMinutes: Number(e.target.value) || 25 }
                                : row
                            )
                          )
                        }
                        placeholder="المدة (د)"
                        className="sm:col-span-2 min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-xs font-mono-num"
                      />
                      <button
                        type="button"
                        aria-label="حذف الخدمة"
                        onClick={() =>
                          setServicesDraft((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="sm:col-span-1 min-h-[38px] flex items-center justify-center rounded-lg border border-rose-200 text-rose-600 bg-white hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}

                  {/* Add new service row */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-3 rounded-xl border border-dashed border-[#0E7C5B]/50 bg-[#ECFDF5]/40">
                    <input
                      type="text"
                      value={newServiceDraft.name}
                      onChange={(e) =>
                        setNewServiceDraft((p) => ({ ...p, name: e.target.value }))
                      }
                      placeholder="اسم الفحص أو الكشفية الجديدة *"
                      className="sm:col-span-4 min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={newServiceDraft.specialty}
                      onChange={(e) =>
                        setNewServiceDraft((p) => ({ ...p, specialty: e.target.value }))
                      }
                      placeholder="التخصص المرتبط"
                      className="sm:col-span-3 min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      value={newServiceDraft.priceYer}
                      onChange={(e) =>
                        setNewServiceDraft((p) => ({ ...p, priceYer: e.target.value }))
                      }
                      placeholder="السعر (ر.ي)"
                      className="sm:col-span-2 min-h-[38px] px-2.5 rounded-lg border border-[#D1CEC5] bg-white text-xs font-mono-num"
                    />
                    <input
                      type="number"
                      min={5}
                      max={240}
                      value={newServiceDraft.durationMinutes}
                      onChange={(e) =>
                        setNewServiceDraft((p) => ({ ...p, durationMinutes: e.target.value }))
                      }
                      placeholder="المدة (د)"
                      className="sm:col-span-1 min-h-[38px] px-2 rounded-lg border border-[#D1CEC5] bg-white text-xs font-mono-num"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (newServiceDraft.name.trim().length < 2) return;
                        const added: HealthcareServiceItem = {
                          id: `svc-${Date.now().toString(36)}`,
                          name: newServiceDraft.name.trim(),
                          specialty: newServiceDraft.specialty.trim() || undefined,
                          priceYer:
                            newServiceDraft.priceYer !== ''
                              ? Number(newServiceDraft.priceYer)
                              : null,
                          durationMinutes: Number(newServiceDraft.durationMinutes) || 25,
                          preparationNotes: newServiceDraft.preparationNotes.trim() || undefined,
                        };
                        const nextList = [...servicesDraft, added];
                        setServicesDraft(nextList);
                        setNewServiceDraft({
                          name: '',
                          specialty: '',
                          priceYer: '4000',
                          durationMinutes: '25',
                          preparationNotes: '',
                        });
                        void handleSaveServicesAndSpecialties(
                          added.specialty
                            ? Array.from(new Set([...myFacility.specialties, added.specialty]))
                            : myFacility.specialties,
                          nextList,
                          `تمت إضافة «${added.name}» وحفظ الأسعار.`
                        );
                      }}
                      className="sm:col-span-2 min-h-[38px] px-3 rounded-lg bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة</span>
                    </button>
                  </div>

                  <div>
                    <button
                      type="button"
                      disabled={busyId === 'services-sync'}
                      onClick={() =>
                        void handleSaveServicesAndSpecialties(
                          myFacility.specialties,
                          servicesDraft,
                          'تم حفظ قائمة أسعار الخدمات والفحوصات ومزامنتها في الدليل.'
                        )
                      }
                      className="min-h-[42px] px-5 rounded-xl bg-[#121619] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {busyId === 'services-sync' ? 'جاري الحفظ...' : 'حفظ تعديلات الأسعار والخدمات'}
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB: FACILITY PROFILE */}
      {tab === 'facility' && isClinicOrHospital && (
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
                  <label className="block text-xs font-semibold mb-1">رسوم الكشفية الحضورية (ر.ي)</label>
                  <input
                    type="number"
                    min={0}
                    value={facForm.consultationFeeYer}
                    onChange={(e) => setFacForm((p) => ({ ...p, consultationFeeYer: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 min-h-[42px] text-xs bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">رسوم الاستشارة عن بُعد (ر.ي)</label>
                  <input
                    type="number"
                    min={0}
                    value={facForm.remoteConsultationFeeYer}
                    onChange={(e) =>
                      setFacForm((p) => ({ ...p, remoteConsultationFeeYer: Number(e.target.value) || 0 }))
                    }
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

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={facForm.emergency24h}
                    onChange={(e) => setFacForm((p) => ({ ...p, emergency24h: e.target.checked }))}
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                  <span>{isPharmacy ? 'مناوبة 24 ساعة' : 'قسم طوارئ متاح 24 ساعة'}</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={facForm.remoteConsultationEnabled}
                    onChange={(e) =>
                      setFacForm((p) => ({ ...p, remoteConsultationEnabled: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                  <span>تفعيل الاستشارات الطبية عن بُعد (فيديو ومرفقات)</span>
                </label>
              </div>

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
      {tab === 'jobs' && (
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
      {/* Live Telehealth Video Call Modal */}
      {activeVideoAppt && (
        <TelehealthVideoModal
          appointment={activeVideoAppt}
          viewerRole="facility"
          currentUser={currentUser}
          onClose={() => setActiveVideoAppt(null)}
          onUpdatedAppointment={(updated) => {
            setAppointments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
            setActiveVideoAppt((prev) => (prev && prev.id === updated.id ? updated : prev));
          }}
        />
      )}
    </div>
  );
};
