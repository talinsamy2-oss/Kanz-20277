import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getAuthBearerHeaders } from '../services/localAppStorage';
import {
  ArrowUpDown,
  BadgeCheck,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Hospital,
  LocateFixed,
  MapPin,
  MessageSquare,
  Navigation,
  Paperclip,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Siren,
  Star,
  Stethoscope,
  Trash2,
  UserCheck,
  Users,
  Video,
  X,
} from 'lucide-react';
import type { PlatformUser } from '../types/platform';
import {
  APPOINTMENT_SLOT_LABELS,
  APPOINTMENT_STATUS_LABELS,
  CONSULTATION_TYPE_LABELS,
  HEALTHCARE_TYPE_LABELS,
  buildAppointmentWhatsAppUrl,
  resolveConsultationFeeYer,
  type AppointmentAttachment,
  type AppointmentStatus,
  type AppointmentTimeSlot,
  type ConsultationType,
  type HealthcareAppointment,
  type HealthcareDoctor,
  type HealthcareFacility,
  type HealthcareFacilityType,
  type SlotAvailabilityItem,
} from '../utils/communityHubEngine';
import { formatYER } from '../utils/commissionEngine';
import { WebMediaSearchModal } from './media/WebMediaSearchModal';
import {
  LocationPickerMap,
  type PickedLocationValue,
} from './maps/LocationPickerMap';
import {
  NearbyDiscoveryMapModal,
  type NearbyPlaceItem,
} from './maps/NearbyDiscoveryMapModal';
import {
  buildGoogleMapsDirectionsUrl,
  doesGovernorateMatch,
  getGovernorateCenter,
  isValidLatLng,
  requestBrowserGeoPosition,
  resolveNearestGovernorate,
  sortItemsByNearestLocation,
  type GeoPoint,
} from '../utils/geoLocationEngine';
import { notifySystem } from '../utils/systemNotifications';
import { AppointmentChatDrawer } from './healthcare/AppointmentChatDrawer';
import { TelehealthVideoModal } from './healthcare/TelehealthVideoModal';
import { uploadHealthcareAttachment } from './healthcare/healthcareAttachmentUpload';

export interface HealthcareViewProps {
  currentUser: PlatformUser | null;
  governorates?: Array<{ id: string; name: string }>;
  mapsApiKey?: string;
  onOpenAuth: () => void;
  externalSearchQuery?: string;
  onExternalSearchChange?: (q: string) => void;
  externalSortBy?: 'default' | 'rating' | 'emergency' | 'nearest';
  onExternalSortChange?: (s: 'default' | 'rating' | 'emergency' | 'nearest') => void;
  externalGov?: string;
  onExternalGovChange?: (gov: string) => void;
  userGeoPoint?: GeoPoint | null;
  onUserGeoPointChange?: (pt: GeoPoint) => void;
  hideInnerSearch?: boolean;
  hideInnerGovFilter?: boolean;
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
  mapsApiKey = '',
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
  const [activeTab, setActiveTab] = useState<'directory' | 'my_bookings' | 'incoming'>('directory');
  const [facilities, setFacilities] = useState<HealthcareFacility[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [localSearchQuery, setLocalSearchQuery] = useState('');
  const [localSortBy, setLocalSortBy] = useState<'default' | 'rating' | 'emergency' | 'nearest'>('default');
  const [selectedType, setSelectedType] = useState<'all' | HealthcareFacilityType>('all');
  const [localSelectedGov, setLocalSelectedGov] = useState('all');
  const [localUserGeoPoint, setLocalUserGeoPoint] = useState<GeoPoint | null>(null);
  const [nearbyBusy, setNearbyBusy] = useState(false);
  const [selectedSpecialty, setSelectedSpecialty] = useState('all');
  const [emergencyOnly, setEmergencyOnly] = useState(false);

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

  // Facility Details (Doctors & Prices Modal)
  const [detailFacility, setDetailFacility] = useState<HealthcareFacility | null>(null);

  // Bookings lists & Chat Drawer & Video Modal
  const [myAppointments, setMyAppointments] = useState<HealthcareAppointment[]>([]);
  const [incomingAppointments, setIncomingAppointments] = useState<HealthcareAppointment[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [openChatApptId, setOpenChatApptId] = useState<string | null>(null);
  const [activeVideoAppt, setActiveVideoAppt] = useState<HealthcareAppointment | null>(null);

  // Booking Modal
  const [bookingFacility, setBookingFacility] = useState<HealthcareFacility | null>(null);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [bookSpecialty, setBookSpecialty] = useState('');
  const [bookDoctorId, setBookDoctorId] = useState('');
  const [bookServiceName, setBookServiceName] = useState('');
  const [bookConsultationType, setBookConsultationType] = useState<ConsultationType>('in_person');
  const [bookDate, setBookDate] = useState(getTomorrowIso());
  const [bookSlot, setBookSlot] = useState<AppointmentTimeSlot>('morning');
  const [bookNotes, setBookNotes] = useState('');
  const [bookAttachments, setBookAttachments] = useState<AppointmentAttachment[]>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<HealthcareAppointment | null>(null);
  const [slotAvailability, setSlotAvailability] = useState<{
    dayName: string;
    doctorWorksOnDay: boolean;
    slots: SlotAvailabilityItem[];
  } | null>(null);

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
  const [facRemoteEnabled, setFacRemoteEnabled] = useState(true);
  const [facRemoteFee, setFacRemoteFee] = useState('4000');
  const [facHours, setFacHours] = useState('8:30 صباحاً - 9:30 مساءً');
  const [facEmergency, setFacEmergency] = useState(false);
  const [facImage, setFacImage] = useState('');
  const [facLocation, setFacLocation] = useState<PickedLocationValue>({});
  const [creatingFac, setCreatingFac] = useState(false);
  const [facFormError, setFacFormError] = useState<string | null>(null);
  const [webSearchOpen, setWebSearchOpen] = useState(false);
  const [confirmDeleteFacId, setConfirmDeleteFacId] = useState<string | null>(null);
  const [nearbyMapOpen, setNearbyMapOpen] = useState(false);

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

  useEffect(() => {
    if (!bookingFacility || !bookDate) {
      setSlotAvailability(null);
      return;
    }
    let cancelled = false;
    const params = new URLSearchParams({ date: bookDate });
    if (bookDoctorId) params.set('doctorId', bookDoctorId);
    fetch(`/api/healthcare/facilities/${encodeURIComponent(bookingFacility.id)}/availability?${params.toString()}`, {
      credentials: 'include',
    })
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data?.ok && Array.isArray(data.slots)) {
          setSlotAvailability({
            dayName: data.dayName || '',
            doctorWorksOnDay: Boolean(data.doctorWorksOnDay),
            slots: data.slots,
          });
          const enabledFirst = (data.slots as SlotAvailabilityItem[]).find((s) => s.enabled && !s.isFull);
          if (enabledFirst) {
            setBookSlot((prev) => {
              const cur = (data.slots as SlotAvailabilityItem[]).find((s) => s.slot === prev);
              return cur && cur.enabled && !cur.isFull ? prev : enabledFirst.slot;
            });
          }
        }
      })
      .catch(() => {
        if (!cancelled) setSlotAvailability(null);
      });
    return () => {
      cancelled = true;
    };
  }, [bookingFacility, bookDate, bookDoctorId]);

  const govOptions = useMemo(() => {
    const names = new Set<string>(governorates.map((g) => g.name));
    for (const f of facilities) if (f.governorate) names.add(f.governorate);
    return Array.from(names);
  }, [governorates, facilities]);

  const specialtyOptions = useMemo(() => {
    const set = new Set<string>();
    for (const f of facilities) {
      for (const sp of f.specialties || []) set.add(sp);
      for (const d of f.doctors || []) if (d.specialty) set.add(d.specialty);
    }
    return Array.from(set);
  }, [facilities]);

  const filteredFacilities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = facilities.filter((f) => {
      if (selectedType !== 'all' && f.facilityType !== selectedType) return false;
      if (selectedGov !== 'all' && !doesGovernorateMatch(f.governorate, selectedGov)) return false;
      if (selectedSpecialty !== 'all') {
        const hasSp =
          f.specialties.includes(selectedSpecialty) ||
          (f.doctors || []).some((d) => d.specialty === selectedSpecialty);
        if (!hasSp) return false;
      }
      if (emergencyOnly && !f.emergency24h) return false;
      if (q) {
        const hay = [
          f.name,
          f.description,
          f.governorate,
          f.district,
          f.specialties.join(' '),
          f.services.map((s) => `${s.name} ${s.specialty || ''}`).join(' '),
          (f.doctors || []).map((d) => `${d.name} ${d.specialty} ${d.title}`).join(' '),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (sortBy === 'nearest') {
      const origin =
        activeGeoPoint ||
        (selectedGov !== 'all' ? getGovernorateCenter(selectedGov) : null);
      if (origin) {
        return sortItemsByNearestLocation(list, origin);
      }
    }
    if (sortBy === 'rating') {
      return [...list].sort((a, b) => (b.rating || 0) - (a.rating || 0));
    }
    if (sortBy === 'emergency') {
      return [...list].sort((a, b) => {
        if (Boolean(a.emergency24h) !== Boolean(b.emergency24h)) return a.emergency24h ? -1 : 1;
        return (b.rating || 0) - (a.rating || 0);
      });
    }
    return list;
  }, [facilities, selectedType, selectedGov, selectedSpecialty, emergencyOnly, searchQuery, sortBy, activeGeoPoint]);

  const emergencyCount = useMemo(
    () => facilities.filter((f) => f.emergency24h).length,
    [facilities]
  );

  const openBooking = (
    fac: HealthcareFacility,
    preselect?: {
      doctor?: HealthcareDoctor;
      serviceName?: string;
      specialty?: string;
      consultationType?: ConsultationType;
    }
  ) => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    const initialDoctor =
      preselect?.doctor || (fac.doctors || []).find((d) => d.available);
    const initialSpecialty =
      preselect?.specialty ||
      initialDoctor?.specialty ||
      fac.specialties[0] ||
      'طب عام';
    const desiredType: ConsultationType =
      preselect?.consultationType === 'remote' && fac.remoteConsultationEnabled !== false
        ? 'remote'
        : 'in_person';
    const initialService =
      preselect?.serviceName ||
      (desiredType === 'remote'
        ? 'استشارة طبية عن بُعد'
        : initialDoctor
          ? 'معاينة عند الطبيب'
          : fac.services[0]?.name || 'كشفية استشارية');

    setDetailFacility(null);
    setBookingFacility(fac);
    setPatientName(currentUser.name || '');
    setPatientPhone(currentUser.phone || '');
    setPatientAge('');
    setBookSpecialty(initialSpecialty);
    setBookDoctorId(initialDoctor?.id || '');
    setBookServiceName(initialService);
    setBookConsultationType(desiredType);
    setBookDate(getTomorrowIso());
    setBookSlot(initialDoctor?.availableSlots[0] || 'morning');
    setBookNotes('');
    setBookAttachments([]);
    setBookingError(null);
    setConfirmedBooking(null);
  };

  const handleBookingAttachmentPick = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingAttachment(true);
    setBookingError(null);
    try {
      const next: AppointmentAttachment[] = [...bookAttachments];
      for (const file of Array.from(files).slice(0, Math.max(0, 6 - next.length))) {
        const uploaded = await uploadHealthcareAttachment(file);
        if (!uploaded.ok) {
          setBookingError(uploaded.error);
          break;
        }
        next.push(uploaded.attachment);
      }
      setBookAttachments(next.slice(0, 6));
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'تعذر رفع الملف المرفق.');
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingFacility) return;
    setBookingBusy(true);
    setBookingError(null);
    const chosenDoctor = (bookingFacility.doctors || []).find((d) => d.id === bookDoctorId);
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
          specialty: chosenDoctor ? chosenDoctor.specialty : bookSpecialty,
          serviceName: bookServiceName,
          consultationType: bookConsultationType,
          doctorId: chosenDoctor?.id || undefined,
          doctorName: chosenDoctor ? `${chosenDoctor.title} ${chosenDoctor.name}` : undefined,
          appointmentDate: bookDate,
          timeSlot: bookSlot,
          notes: bookNotes,
          attachments: bookAttachments,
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
          remoteConsultationEnabled: facRemoteEnabled,
          remoteConsultationFeeYer: Number(facRemoteFee || facFee || 0),
          workingHours: facHours,
          emergency24h: facEmergency,
          image: facImage,
          lat: facLocation.lat,
          lng: facLocation.lng,
          locationLabel: facLocation.locationLabel?.trim() || undefined,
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
      setFacLocation({});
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
  const selectedDoctorObj = bookingFacility?.doctors?.find((d) => d.id === bookDoctorId);
  const estimatedBookingFeeYer = bookingFacility
    ? resolveConsultationFeeYer({
        facility: bookingFacility,
        doctorId: bookDoctorId || undefined,
        serviceName: bookServiceName,
        consultationType: bookConsultationType,
      })
    : 0;

  return (
    <section
      dir="rtl"
      data-testid="healthcare-view"
      className="max-w-[1440px] mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-5"
    >
      {/* Sticky Unified Obsidian Top Search, Governorate & Sort Bar (Standalone / Logged-in mode) */}
      {!hideInnerSearch && (
        <div
          data-testid="healthcare-top-search-sort-bar"
          className="sticky top-14 md:top-16 z-30 -mx-3.5 sm:-mx-6 -mt-4 sm:-mt-6 bg-[#171614]/95 backdrop-blur-md border-b border-[#2D2922] shadow-sm"
        >
          <div className="max-w-[1440px] mx-auto px-2.5 sm:px-6 py-2.5 flex flex-nowrap items-center gap-1.5 sm:gap-2">
            <div className="relative flex-1 min-w-0 flex items-center bg-white rounded-xl ring-1 ring-white/10 focus-within:ring-2 focus-within:ring-[#C8A24D]">
              <Search className="w-4 h-4 text-[#78716C] absolute right-2.5 sm:right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم المستشفى، الطبيب، أو التخصص..."
                aria-label="بحث في القطاع الصحي"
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
                data-testid="healthcare-top-nearby-btn"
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
                  const next = e.target.value as 'default' | 'rating' | 'emergency' | 'nearest';
                  setSortBy(next);
                  if (next === 'nearest' && !activeGeoPoint) {
                    void handleLocateNearby();
                  }
                }}
                aria-label="ترتيب المنشآت الطبية"
                className="min-h-[42px] max-w-[84px] sm:max-w-none rounded-xl border border-[#3B352B] bg-[#221F1B] hover:bg-[#2C2822] text-[#F2ECE1] pr-6 sm:pr-8 pl-1.5 sm:pl-3 text-[11px] sm:text-xs font-bold cursor-pointer"
              >
                <option value="default" className="text-[#121619] bg-white">الافتراضي</option>
                <option value="nearest" className="text-[#121619] bg-white">الأقرب لموقعي</option>
                <option value="rating" className="text-[#121619] bg-white">الأعلى تقييماً</option>
                <option value="emergency" className="text-[#121619] bg-white">الطوارئ أولاً</option>
              </select>
            </div>
            {(searchQuery.trim() ||
              sortBy !== 'default' ||
              selectedType !== 'all' ||
              selectedGov !== 'all' ||
              selectedSpecialty !== 'all' ||
              emergencyOnly) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSortBy('default');
                  setSelectedType('all');
                  setSelectedGov('all');
                  setSelectedSpecialty('all');
                  setEmergencyOnly(false);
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
            <span>
              {facilities.length === 1
                ? 'منشأة طبية واحدة متاحة'
                : facilities.length === 2
                  ? 'منشأتان طبيتان متاحتان'
                  : facilities.length >= 3 && facilities.length <= 10
                    ? `${facilities.length} منشآت طبية متاحة`
                    : `${facilities.length} منشأة طبية متاحة`}
            </span>
            <span className="inline-flex items-center gap-1">
              <Siren className="w-3.5 h-3.5 text-amber-300" />
              {emergencyCount === 1
                ? 'خدمة طوارئ واحدة 24 ساعة'
                : emergencyCount === 2
                  ? 'خدمتا طوارئ 24 ساعة'
                  : emergencyCount >= 3 && emergencyCount <= 10
                    ? `${emergencyCount} خدمات طوارئ 24 ساعة`
                    : `${emergencyCount} خدمة طوارئ 24 ساعة`}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="healthcare-open-nearby-map"
            onClick={() => setNearbyMapOpen(true)}
            className="min-h-[46px] px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <MapPin className="w-4 h-4" />
            <span>الخريطة والقريب مني</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!currentUser) {
                onOpenAuth();
                return;
              }
              setAddModalOpen(true);
            }}
            className="min-h-[46px] px-5 rounded-xl bg-white text-[#0E7C5B] hover:bg-emerald-50 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة مستشفى / عيادة</span>
          </button>
        </div>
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
          {/* Slim Single-Row Hairline Filter Bar (no duplicate search box or stacked card) */}
          <div
            id="healthcare-filters-bar"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[#E2DFD7] pb-3 scroll-mt-20"
          >
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value as 'all' | HealthcareFacilityType)}
                aria-label="تصفية حسب نوع المنشأة"
                className="min-h-[38px] px-3 rounded-lg border border-[#D1CEC5] text-xs font-semibold bg-white text-[#121619] cursor-pointer shrink-0"
              >
                <option value="all">كل المنشآت ({facilities.length})</option>
                {(Object.keys(HEALTHCARE_TYPE_LABELS) as HealthcareFacilityType[]).map((key) => (
                  <option key={key} value={key}>
                    {HEALTHCARE_TYPE_LABELS[key]}
                  </option>
                ))}
              </select>

              <select
                value={selectedSpecialty}
                onChange={(e) => setSelectedSpecialty(e.target.value)}
                aria-label="تصفية حسب التخصص الطبي"
                className="min-h-[38px] px-3 rounded-lg border border-[#D1CEC5] text-xs font-semibold bg-white text-[#121619] cursor-pointer shrink-0"
              >
                <option value="all">جميع التخصصات</option>
                {specialtyOptions.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>

              {!hideInnerGovFilter && hideInnerSearch && (
                <select
                  value={selectedGov}
                  onChange={(e) => setSelectedGov(e.target.value)}
                  aria-label="تصفية حسب المحافظة"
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
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEmergencyOnly((v) => !v)}
                aria-pressed={emergencyOnly}
                className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  emergencyOnly
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
                }`}
              >
                <Siren className="w-3.5 h-3.5" />
                <span>طوارئ 24 ساعة</span>
              </button>
              <span className="text-xs text-[#6B7280] font-mono-num tabular-nums whitespace-nowrap">
                · {filteredFacilities.length} نتيجة
              </span>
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
                        {fac.remoteConsultationEnabled !== false && (
                          <span className="px-2 py-1 rounded-lg bg-[#0E7C5B] text-white text-[11px] font-bold inline-flex items-center gap-1">
                            <Video className="w-3 h-3" />
                            <span>استشارة عن بُعد</span>
                          </span>
                        )}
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
                        <div className="text-xs text-[#4B5563] flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <MapPin className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                            <span className="truncate">
                              {fac.governorate} · {fac.district}
                            </span>
                          </div>
                          {isValidLatLng(fac.lat, fac.lng) && (
                            <a
                              href={buildGoogleMapsDirectionsUrl(fac.lat!, fac.lng!)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0E7C5B] hover:underline shrink-0"
                            >
                              <Navigation className="w-3 h-3" />
                              <span>الاتجاهات</span>
                            </a>
                          )}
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

                      {/* Specialist doctors preview */}
                      {(fac.doctors || []).length > 0 && (
                        <div className="rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] p-2.5 space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] font-bold text-[#121619]">
                            <span className="inline-flex items-center gap-1 text-[#0E7C5B]">
                              <Users className="w-3.5 h-3.5" />
                              <span>الكادر الطبي ({fac.doctors!.length})</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setDetailFacility(fac)}
                              className="text-[#0E7C5B] hover:underline cursor-pointer"
                            >
                              عرض الأطباء والأسعار
                            </button>
                          </div>
                          <div className="space-y-1">
                            {fac.doctors!.slice(0, 2).map((doc) => (
                              <div
                                key={doc.id}
                                className="flex items-center justify-between gap-2 text-[11px] bg-white rounded-lg px-2 py-1 border border-[#F2EFE9]"
                              >
                                <span className="truncate font-semibold text-[#121619]">
                                  {doc.title} {doc.name} ·{' '}
                                  <span className="text-[#4B5563] font-normal">{doc.specialty}</span>
                                </span>
                                <span className="font-bold text-[#0E7C5B] tabular-nums shrink-0">
                                  {doc.consultationFeeYer > 0 ? formatYER(doc.consultationFeeYer) : 'مجانية'}
                                </span>
                              </div>
                            ))}
                          </div>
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
                          {fac.facilityType !== 'pharmacy' && (
                            <button
                              type="button"
                              onClick={() => setDetailFacility(fac)}
                              className="min-h-[40px] px-2.5 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-[#121619] hover:bg-[#EFECE4] text-xs font-bold cursor-pointer"
                            >
                              الأطباء والأسعار
                            </button>
                          )}
                          <a
                            href={`tel:${fac.phone}`}
                            aria-label={`اتصال بـ ${fac.name}`}
                            className="min-w-[40px] min-h-[40px] rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] text-[#121619] hover:bg-[#EFECE4] flex items-center justify-center"
                          >
                            <Phone className="w-4 h-4" />
                          </a>
                          {fac.facilityType === 'pharmacy' ? (
                            <span className="min-h-[40px] px-3 rounded-xl bg-[#F3F4F6] text-[#374151] text-[11px] font-bold inline-flex items-center gap-1.5">
                              بيع منتجات فقط
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openBooking(fac)}
                              className="min-h-[40px] px-3.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              <span>احجز موعد</span>
                            </button>
                          )}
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
              {(activeTab === 'my_bookings' ? myAppointments : incomingAppointments).map((appt) => {
                const facMatch = facilities.find((f) => f.id === appt.facilityId);
                const msgCount = appt.messages?.length || 0;
                const chatOpen = openChatApptId === appt.id;
                const viewerRole = activeTab === 'incoming' ? 'facility' : 'patient';
                const waContactPhone =
                  viewerRole === 'facility'
                    ? appt.patientPhone
                    : facMatch?.whatsapp || facMatch?.phone || '';
                const waUrl = waContactPhone
                  ? buildAppointmentWhatsAppUrl(
                      waContactPhone,
                      `بخصوص الموعد ${appt.bookingCode} في ${appt.facilityName} بتاريخ ${appt.appointmentDate}`
                    )
                  : '';

                return (
                  <div
                    key={appt.id}
                    className="rounded-2xl bg-white border border-[#E2DFD7] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono-num text-[#0E7C5B] font-bold">
                            {appt.bookingCode}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                              appt.consultationType === 'remote'
                                ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                                : 'bg-white text-[#374151] border-[#D1CEC5]'
                            }`}
                          >
                            {CONSULTATION_TYPE_LABELS[appt.consultationType === 'remote' ? 'remote' : 'in_person']}
                          </span>
                          {appt.queueNumber ? (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold font-mono-num">
                              دور #{appt.queueNumber}
                            </span>
                          ) : null}
                          {appt.roomLabel ? (
                            <span className="px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E2DFD7] text-[10px] font-bold text-[#374151]">
                              {appt.roomLabel}
                            </span>
                          ) : null}
                        </div>
                        <h3 className="text-sm font-extrabold text-[#121619]">{appt.facilityName}</h3>
                        <div className="text-xs text-[#4B5563]">
                          {appt.serviceName} · {appt.specialty}
                          {appt.doctorName ? (
                            <span className="font-bold text-[#0E7C5B]"> · {appt.doctorName}</span>
                          ) : null}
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
                      <div className="col-span-2 text-[#4B5563] flex flex-wrap items-center gap-2">
                        <span>الفترة: {APPOINTMENT_SLOT_LABELS[appt.timeSlot]}</span>
                        {appt.scheduledTime && (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                            الساعة المحددة: {appt.scheduledTime}
                          </span>
                        )}
                      </div>
                    </div>

                    {(appt.attachments?.length || 0) > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {appt.attachments!.map((att) => (
                          <a
                            key={att.id}
                            href={att.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-[11px] font-bold text-[#0E7C5B] hover:bg-[#ECFDF5]"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span className="truncate max-w-[140px]">{att.name}</span>
                          </a>
                        ))}
                      </div>
                    )}

                    {appt.facilityNotes && (
                      <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-2 text-xs text-[#065F46]">
                        <strong>توجيهات المنشأة:</strong> {appt.facilityNotes}
                      </div>
                    )}

                    {(appt.diagnosisSummary || appt.prescriptionNotes) && (
                      <div
                        data-testid={`appt-clinical-summary-${appt.id}`}
                        className="rounded-xl bg-white border border-[#A7F3D0] px-3 py-2.5 text-xs space-y-1 text-[#121619]"
                      >
                        {appt.diagnosisSummary && (
                          <div>
                            <strong className="text-[#065F46]">التشخيص الطبي:</strong> {appt.diagnosisSummary}
                          </div>
                        )}
                        {appt.prescriptionNotes && (
                          <div>
                            <strong className="text-[#065F46]">الوصفة والتوصيات:</strong> {appt.prescriptionNotes}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {appt.status !== 'cancelled' && (
                        <button
                          type="button"
                          data-testid={`appt-video-call-btn-${appt.id}`}
                          onClick={() => setActiveVideoAppt(appt)}
                          className="min-h-[38px] px-3 rounded-lg bg-[#121619] hover:bg-[#1E293B] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Video className="w-3.5 h-3.5 text-emerald-400" />
                          <span>دخول مكالمة فيديو مباشر</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setOpenChatApptId(chatOpen ? null : appt.id)}
                        className={`min-h-[38px] px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                          chatOpen
                            ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                            : 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0] hover:bg-emerald-100'
                        }`}
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{viewerRole === 'facility' ? 'مراسلة المريض' : 'مراسلة الطبيب / إرسال ملفات'}</span>
                        {msgCount > 0 && (
                          <span className="px-1.5 py-0.2 rounded-full bg-black/15 text-[10px] font-mono-num">
                            {msgCount}
                          </span>
                        )}
                      </button>

                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] px-3 rounded-lg border border-emerald-200 text-emerald-800 hover:bg-emerald-50 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>واتساب</span>
                        </a>
                      )}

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

                    {chatOpen && (
                      <AppointmentChatDrawer
                        appointment={appt}
                        viewerRole={viewerRole}
                        contactPhone={waContactPhone}
                        onOpenVideoCall={
                          appt.status !== 'cancelled' ? () => setActiveVideoAppt(appt) : undefined
                        }
                        onUpdatedAppointment={(updated) => {
                          setMyAppointments((prev) =>
                            prev.map((a) => (a.id === updated.id ? updated : a))
                          );
                          setIncomingAppointments((prev) =>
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
      )}

      {/* Facility Details Modal (Doctors, Specialties & Pricing) */}
      {detailFacility && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`تفاصيل وأطباء ${detailFacility.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetailFacility(null);
          }}
          className="fixed inset-0 z-[110] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2DFD7] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2DFD7] bg-[#FAF9F6] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm sm:text-base font-extrabold text-[#121619] truncate">
                    {detailFacility.name}
                  </h3>
                  {detailFacility.verified && (
                    <BadgeCheck className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                  )}
                </div>
                <p className="text-xs text-[#4B5563] truncate">
                  {detailFacility.address} · {detailFacility.workingHours}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailFacility(null)}
                aria-label="إغلاق تفاصيل المنشأة"
                className="min-w-[40px] min-h-[40px] rounded-xl border border-[#E2DFD7] bg-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-5 overflow-y-auto flex-1 min-h-0 overscroll-contain kanz-safe-bottom">
              {/* Doctors section */}
              <div className="space-y-3">
                <h4 className="text-sm font-extrabold text-[#121619] flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-[#0E7C5B]" />
                  <span>الأطباء والأخصائيون وأسعار المعاينات</span>
                </h4>
                {(detailFacility.doctors || []).length === 0 ? (
                  <div className="rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] p-4 text-xs text-[#4B5563]">
                    الحجز متاح عبر الاستقبال العام للمنشأة — اختر الخدمة والتاريخ المناسب وسيتولى الفريق تنظيم الموعد.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {detailFacility.doctors!.map((doc) => (
                      <div
                        key={doc.id}
                        className="rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] p-3.5 space-y-2 flex flex-col justify-between"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="inline-block px-2 py-0.5 rounded bg-[#121619] text-white text-[10px] font-bold mb-1">
                                {doc.title}
                              </span>
                              <div className="text-sm font-extrabold text-[#121619]">{doc.name}</div>
                              <div className="text-xs font-bold text-[#0E7C5B]">{doc.specialty}</div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                doc.available
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              {doc.available ? 'متاح' : 'غير متاح'}
                            </span>
                          </div>
                          {doc.qualifications && (
                            <p className="text-[11px] text-[#4B5563]">{doc.qualifications}</p>
                          )}
                          <div className="text-[11px] text-[#4B5563]">
                            أيام الدوام: {doc.availableDays.join('، ')}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
                            <span className="font-extrabold text-[#0E7C5B] tabular-nums">
                              حضوري: {doc.consultationFeeYer > 0 ? formatYER(doc.consultationFeeYer) : 'مجانية'}
                            </span>
                            {detailFacility.remoteConsultationEnabled !== false &&
                              doc.remoteConsultationEnabled !== false && (
                                <span className="px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[11px] font-bold text-[#065F46] tabular-nums inline-flex items-center gap-1">
                                  <Video className="w-3 h-3" />
                                  عن بُعد:{' '}
                                  {(doc.remoteConsultationFeeYer ?? doc.consultationFeeYer) > 0
                                    ? formatYER(doc.remoteConsultationFeeYer ?? doc.consultationFeeYer)
                                    : 'مجانية'}
                                </span>
                              )}
                            {doc.followUpFeeYer !== undefined && doc.followUpFeeYer !== null && (
                              <span className="text-[11px] text-[#4B5563] tabular-nums">
                                · المراجعة: {doc.followUpFeeYer > 0 ? formatYER(doc.followUpFeeYer) : 'مجانية'}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={!doc.available}
                            onClick={() =>
                              openBooking(detailFacility, {
                                doctor: doc,
                                specialty: doc.specialty,
                                consultationType: 'in_person',
                              })
                            }
                            className="flex-1 min-h-[38px] px-2.5 rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                          >
                            {doc.available ? 'حجز حضوري' : 'غير متاح حالياً'}
                          </button>
                          {doc.available &&
                            detailFacility.remoteConsultationEnabled !== false &&
                            doc.remoteConsultationEnabled !== false && (
                              <button
                                type="button"
                                onClick={() =>
                                  openBooking(detailFacility, {
                                    doctor: doc,
                                    specialty: doc.specialty,
                                    consultationType: 'remote',
                                  })
                                }
                                className="min-h-[38px] px-2.5 rounded-xl bg-[#121619] hover:bg-[#1E293B] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Video className="w-3.5 h-3.5 text-emerald-400" />
                                <span>استشارة عن بُعد</span>
                              </button>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Priced services & exams */}
              <div className="space-y-2.5">
                <h4 className="text-sm font-extrabold text-[#121619]">
                  أسعار الفحوصات والخدمات الطبية المتوفرة
                </h4>
                <div className="space-y-2">
                  {detailFacility.services.map((svc) => (
                    <div
                      key={svc.id}
                      className="rounded-xl border border-[#E2DFD7] bg-white p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-xs font-bold text-[#121619]">{svc.name}</div>
                        <div className="text-[11px] text-[#4B5563] flex flex-wrap gap-2">
                          {svc.specialty && <span>التخصص: {svc.specialty}</span>}
                          {svc.durationMinutes && <span>· المدة التقريبية: {svc.durationMinutes} د</span>}
                        </div>
                        {svc.preparationNotes && (
                          <div className="text-[11px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded mt-1">
                            ملاحظة: {svc.preparationNotes}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <strong className="text-xs font-extrabold text-[#0E7C5B] tabular-nums">
                          {typeof svc.priceYer === 'number'
                            ? svc.priceYer > 0
                              ? formatYER(svc.priceYer)
                              : 'مجانية'
                            : formatYER(detailFacility.consultationFeeYer)}
                        </strong>
                        <button
                          type="button"
                          onClick={() =>
                            openBooking(detailFacility, {
                              serviceName: svc.name,
                              specialty: svc.specialty || detailFacility.specialties[0],
                            })
                          }
                          className="min-h-[34px] px-3 rounded-lg bg-[#121619] text-white text-[11px] font-bold cursor-pointer"
                        >
                          حجز
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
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
                  {confirmedBooking.doctorName && (
                    <div>الطبيب: <strong>{confirmedBooking.doctorName}</strong></div>
                  )}
                  <div>الخدمة: <strong>{confirmedBooking.serviceName}</strong></div>
                  <div>التاريخ: <strong>{confirmedBooking.appointmentDate}</strong></div>
                  <div>الفترة: <strong>{APPOINTMENT_SLOT_LABELS[confirmedBooking.timeSlot]}</strong></div>
                  {confirmedBooking.scheduledTime && (
                    <div>الوقت التقريبي: <strong>{confirmedBooking.scheduledTime}</strong> {confirmedBooking.queueNumber ? `(دور #${confirmedBooking.queueNumber})` : ''}</div>
                  )}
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
                    عرض مواعيدي ومراسلة العيادة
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

                {/* Consultation Type Selector */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#374151]">
                    نوع الاستشارة الطبية
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="booking-type-in-person"
                      onClick={() => setBookConsultationType('in_person')}
                      className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                        bookConsultationType === 'in_person'
                          ? 'bg-[#0E7C5B] text-white border-[#0E7C5B]'
                          : 'bg-white text-[#374151] border-[#D1CEC5]'
                      }`}
                    >
                      معاينة حضورية بالمنشأة
                    </button>
                    <button
                      type="button"
                      data-testid="booking-type-remote"
                      disabled={
                        bookingFacility.remoteConsultationEnabled === false ||
                        (selectedDoctorObj ? selectedDoctorObj.remoteConsultationEnabled === false : false)
                      }
                      onClick={() => setBookConsultationType('remote')}
                      className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                        bookConsultationType === 'remote'
                          ? 'bg-[#121619] text-white border-[#121619]'
                          : 'bg-white text-[#121619] border-[#D1CEC5]'
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>استشارة طبية عن بُعد</span>
                    </button>
                  </div>
                  {bookConsultationType === 'remote' && (
                    <p className="text-[11px] text-[#065F46] bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1.5 rounded-lg">
                      يمكنك رفع الأشعة أو التحاليل الآن أو أثناء الاستشارة والتواصل مباشرة بالفيديو مع الطبيب.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#374151] mb-1">
                      التخصص / القسم
                    </label>
                    <select
                      value={bookSpecialty}
                      onChange={(e) => {
                        const nextSp = e.target.value;
                        setBookSpecialty(nextSp);
                        const matchingDoc = (bookingFacility.doctors || []).find(
                          (d) => d.available && d.specialty === nextSp
                        );
                        if (matchingDoc) {
                          setBookDoctorId(matchingDoc.id);
                          setBookServiceName('معاينة عند الطبيب');
                        } else {
                          setBookDoctorId('');
                        }
                      }}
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
                      الطبيب المختص
                    </label>
                    <select
                      value={bookDoctorId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setBookDoctorId(id);
                        const doc = (bookingFacility.doctors || []).find((d) => d.id === id);
                        if (doc) {
                          setBookSpecialty(doc.specialty);
                          setBookServiceName('معاينة عند الطبيب');
                        }
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm bg-white"
                    >
                      <option value="">أي طبيب مناوب / الاستقبال العام</option>
                      {(bookingFacility.doctors || []).map((doc) => (
                        <option key={doc.id} value={doc.id} disabled={!doc.available}>
                          {doc.title} {doc.name} ({doc.specialty}) —{' '}
                          {doc.consultationFeeYer > 0 ? formatYER(doc.consultationFeeYer) : 'مجاني'}
                          {!doc.available ? ' [غير متاح]' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {selectedDoctorObj && (
                  <div className="rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] px-3 py-2 text-[11px] text-[#374151] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      دوام <strong>{selectedDoctorObj.name}</strong>: {selectedDoctorObj.availableDays.join('، ')}
                    </span>
                    <span className="font-bold text-[#0E7C5B]">
                      الكشفية: {formatYER(selectedDoctorObj.consultationFeeYer)}
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-[#374151] mb-1">
                    الخدمة أو الفحص المطلوب
                  </label>
                  <select
                    value={bookServiceName}
                    onChange={(e) => setBookServiceName(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1CEC5] text-sm bg-white"
                  >
                    {selectedDoctorObj && (
                      <option value="معاينة عند الطبيب">
                        معاينة واستشارة عند {selectedDoctorObj.name} ({formatYER(selectedDoctorObj.consultationFeeYer)})
                      </option>
                    )}
                    {bookingFacility.services.map((svc) => (
                      <option key={svc.id} value={svc.name}>
                        {svc.name} {typeof svc.priceYer === 'number' ? `(${formatYER(svc.priceYer)})` : ''}
                      </option>
                    ))}
                  </select>
                  {selectedServiceObj?.preparationNotes && (
                    <p className="mt-1 text-[11px] text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg">
                      تعليمات التحضير: {selectedServiceObj.preparationNotes}
                    </p>
                  )}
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
                      {(Object.keys(APPOINTMENT_SLOT_LABELS) as AppointmentTimeSlot[]).map((k) => {
                        const info = slotAvailability?.slots.find((s) => s.slot === k);
                        return (
                          <option key={k} value={k} disabled={info ? !info.enabled || info.isFull : false}>
                            {APPOINTMENT_SLOT_LABELS[k]}
                            {info
                              ? !info.enabled
                                ? ' (غير متاحة للطبيب)'
                                : info.isFull
                                  ? ' (مكتملة)'
                                  : ` — متبقي ${info.remaining} · ${info.suggestedTime}`
                              : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                {slotAvailability && selectedDoctorObj && !slotAvailability.doctorWorksOnDay && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 font-semibold">
                    الطبيب لا يداوم يوم {slotAvailability.dayName}. أيام دوامه: {selectedDoctorObj.availableDays.join('، ')}.
                  </div>
                )}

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
                    placeholder="مثال: فحص دوري أو استفسار للطبيب..."
                    className="w-full px-3 py-2 rounded-xl border border-[#D1CEC5] text-sm"
                  />
                </div>

                {/* Patient Medical Files & Images Uploader */}
                <div className="rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#121619]">
                      إرفاق تقارير طبية، أشعة، أو نتائج تحاليل (صور / PDF)
                    </span>
                    <label className="min-h-[34px] px-3 rounded-lg bg-white border border-[#D1CEC5] text-xs font-bold text-[#0E7C5B] inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#ECFDF5]">
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>{uploadingAttachment ? 'جاري الرفع...' : 'اختيار ملفات / صور'}</span>
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        data-testid="booking-attachment-input"
                        disabled={uploadingAttachment || bookAttachments.length >= 6}
                        onChange={(e) => {
                          void handleBookingAttachmentPick(e.target.files);
                          e.currentTarget.value = '';
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  {bookAttachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {bookAttachments.map((att) => (
                        <div
                          key={att.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#D1CEC5] text-[11px] font-semibold"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#0E7C5B]" />
                          <span className="truncate max-w-[140px]">{att.name}</span>
                          <button
                            type="button"
                            aria-label={`إزالة ${att.name}`}
                            onClick={() =>
                              setBookAttachments((prev) => prev.filter((x) => x.id !== att.id))
                            }
                            className="text-rose-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#065F46]">
                    {bookConsultationType === 'remote'
                      ? 'رسوم الاستشارة الطبية عن بُعد:'
                      : 'الرسوم التقديرية للدفع عند الحضور:'}
                  </span>
                  <strong className="text-sm text-[#0E7C5B] tabular-nums" data-testid="booking-estimated-fee">
                    {estimatedBookingFeeYer > 0
                      ? formatYER(estimatedBookingFeeYer)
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

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#121619] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={facEmergency}
                    onChange={(e) => setFacEmergency(e.target.checked)}
                    className="w-4 h-4 accent-rose-600"
                  />
                  <span>يتوفر قسم طوارئ / خدمة 24 ساعة</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#121619] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={facRemoteEnabled}
                    onChange={(e) => setFacRemoteEnabled(e.target.checked)}
                    className="w-4 h-4 accent-[#0E7C5B]"
                  />
                  <span>تفعيل الاستشارات الطبية عن بُعد</span>
                </label>
              </div>
              {facRemoteEnabled && (
                <div>
                  <label className="block text-xs font-bold mb-1">رسوم الاستشارة عن بُعد (ر.ي)</label>
                  <input
                    type="number"
                    min={0}
                    value={facRemoteFee}
                    onChange={(e) => setFacRemoteFee(e.target.value)}
                    className="w-full sm:w-56 min-h-[42px] px-3 rounded-xl border border-[#D1CEC5] text-sm font-mono-num"
                  />
                </div>
              )}

              <LocationPickerMap
                apiKey={mapsApiKey}
                governorate={facGov}
                value={facLocation}
                onChange={setFacLocation}
                compact
                title="موقع المستشفى / العيادة على الخريطة"
                subtitle="يساعد المرضى على إيجادك عبر خريطة القريبين وفتح الاتجاهات مباشرة."
              />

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

      <NearbyDiscoveryMapModal
        isOpen={nearbyMapOpen}
        onClose={() => setNearbyMapOpen(false)}
        apiKey={mapsApiKey}
        defaultFilter="healthcare"
        defaultGovernorate={selectedGov !== 'all' ? selectedGov : currentUser?.governorate || 'أمانة العاصمة'}
        initialUserLocation={activeGeoPoint}
        onUserLocationChange={(pt) => {
          updateGeoPoint(pt);
          const matched = resolveNearestGovernorate(
            pt,
            governorates.length > 0 ? governorates : govOptions
          );
          if (matched.insideYemen) {
            setSelectedGov(matched.governorate);
          }
        }}
        items={facilities.map((fac): NearbyPlaceItem => ({
          id: fac.id,
          type: fac.facilityType === 'pharmacy' ? 'pharmacy' : 'healthcare',
          name: fac.name,
          subtitle: HEALTHCARE_TYPE_LABELS[fac.facilityType] || 'منشأة طبية',
          governorate: fac.governorate,
          district: fac.district,
          address: fac.address,
          workingHours: fac.workingHours,
          phone: fac.phone,
          lat: fac.lat,
          lng: fac.lng,
          verified: fac.verified,
          emergency24h: fac.emergency24h,
          rating: fac.rating,
          actionLabel: fac.facilityType === 'pharmacy' ? 'عرض التفاصيل' : 'حجز موعد',
        }))}
        onSelectItem={(item) => {
          const found = facilities.find((f) => f.id === item.id);
          if (found) {
            if (found.facilityType === 'pharmacy') {
              setDetailFacility(found);
              return;
            }
            if (!currentUser) {
              onOpenAuth();
              return;
            }
            openBooking(found);
          }
        }}
      />

      {activeVideoAppt && (
        <TelehealthVideoModal
          appointment={activeVideoAppt}
          viewerRole={activeTab === 'incoming' ? 'facility' : 'patient'}
          currentUser={currentUser}
          onClose={() => setActiveVideoAppt(null)}
          onUpdatedAppointment={(updated) => {
            setMyAppointments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
            setIncomingAppointments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
            setActiveVideoAppt((prev) => (prev && prev.id === updated.id ? updated : prev));
          }}
        />
      )}
    </section>
  );
};
