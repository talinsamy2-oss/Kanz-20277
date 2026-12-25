import { normalizeGeoCoords } from './geoLocationEngine.ts';

export type HealthcareFacilityType =
  | 'hospital'
  | 'clinic'
  | 'dental'
  | 'lab'
  | 'radiology'
  | 'pharmacy'
  | 'physiotherapy';

export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export type AppointmentTimeSlot = 'morning' | 'afternoon' | 'evening';

export type ConsultationType = 'in_person' | 'remote';

export const CONSULTATION_TYPE_LABELS: Record<ConsultationType, string> = {
  in_person: 'معاينة حضورية',
  remote: 'استشارة عن بُعد',
};

export interface AppointmentAttachment {
  id: string;
  name: string;
  url: string;
  mimeType: string;
  sizeBytes?: number;
  kind: 'image' | 'pdf' | 'file';
  uploadedByRole?: 'patient' | 'doctor' | 'facility' | 'admin';
  uploadedAt?: string;
}

export type JobCategory =
  | 'medical'
  | 'tech'
  | 'sales'
  | 'accounting'
  | 'engineering'
  | 'delivery'
  | 'admin'
  | 'education'
  | 'hospitality'
  | 'crafts';

export type JobWorkType = 'full_time' | 'part_time' | 'remote' | 'contract' | 'internship';

export type JobStatus = 'open' | 'paused' | 'closed';

export type JobApplicationStatus = 'submitted' | 'shortlisted' | 'accepted' | 'rejected';

export type DoctorTitle =
  | 'استشاري'
  | 'مستشار طبي'
  | 'أخصائي'
  | 'طبيب عام'
  | 'معالج'
  | 'فني مختبر'
  | 'صيدلي سريري';

export const DOCTOR_TITLES: DoctorTitle[] = [
  'استشاري',
  'مستشار طبي',
  'أخصائي',
  'طبيب عام',
  'معالج',
  'فني مختبر',
  'صيدلي سريري',
];

export const WEEKDAY_LABELS: string[] = [
  'السبت',
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
];

export interface HealthcareDoctor {
  id: string;
  name: string;
  title: DoctorTitle;
  specialty: string;
  consultationFeeYer: number;
  followUpFeeYer?: number | null;
  remoteConsultationEnabled?: boolean;
  remoteConsultationFeeYer?: number | null;
  linkedUserId?: string;
  loginPhone?: string;
  loginUsername?: string;
  portalAccountActive?: boolean;
  qualifications?: string;
  experienceYears?: number;
  bio?: string;
  photoUrl?: string;
  availableDays: string[];
  availableSlots: AppointmentTimeSlot[];
  slotDurationMinutes: number;
  maxPatientsPerSlot: number;
  available: boolean;
}

export interface AppointmentMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'patient' | 'doctor' | 'facility' | 'admin';
  body: string;
  attachments?: AppointmentAttachment[];
  createdAt: string;
}

export interface HealthcareServiceItem {
  id: string;
  name: string;
  specialty?: string;
  priceYer?: number | null;
  durationMinutes?: number | null;
  preparationNotes?: string;
}

export interface HealthcareFacility {
  id: string;
  ownerId: string;
  name: string;
  facilityType: HealthcareFacilityType;
  governorate: string;
  district: string;
  address: string;
  phone: string;
  whatsapp?: string;
  description: string;
  specialties: string[];
  services: HealthcareServiceItem[];
  doctors?: HealthcareDoctor[];
  consultationFeeYer: number;
  remoteConsultationEnabled?: boolean;
  remoteConsultationFeeYer?: number | null;
  workingHours: string;
  emergency24h: boolean;
  verified: boolean;
  active: boolean;
  rating: number;
  image?: string;
  lat?: number;
  lng?: number;
  locationLabel?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HealthcareAppointment {
  id: string;
  bookingCode: string;
  facilityId: string;
  facilityName: string;
  userId: string;
  patientName: string;
  patientPhone: string;
  patientAge?: number | null;
  specialty: string;
  serviceName: string;
  consultationType?: ConsultationType;
  doctorId?: string;
  doctorName?: string;
  doctorUserId?: string;
  appointmentDate: string;
  timeSlot: AppointmentTimeSlot;
  scheduledTime?: string;
  queueNumber?: number | null;
  roomLabel?: string;
  facilityNotes?: string;
  diagnosisSummary?: string;
  prescriptionNotes?: string;
  completedAt?: string;
  lastCallStatus?: 'idle' | 'ringing' | 'active' | 'ended';
  lastCallAt?: string;
  attachments?: AppointmentAttachment[];
  messages?: AppointmentMessage[];
  notes?: string;
  feeYer: number;
  paymentStatus?: 'waived' | 'pending_payment' | 'paid';
  paymentReference?: string;
  paymentConfirmedBy?: string;
  paidAt?: string;
  status: AppointmentStatus;
  createdAt: string;
  updatedAt: string;
}

export type JobApprovalStatus = 'pending_review' | 'approved' | 'rejected';

export type JobPaymentStatus = 'free' | 'paid_wallet' | 'pending_transfer' | 'verified';

export type JobPaymentMethod = 'free' | 'wallet' | 'transfer_ref';

export interface JobsSectionConfig {
  enabled: boolean;
  freeAdsPerUser?: number;
  postingFeeYer: number;
  featuredFeeYer: number;
  allowedDurationsDays: number[];
  defaultDurationDays: number;
  requireAdminApproval: boolean;
  allowFreeForAdmins: boolean;
  allowWalletPayment: boolean;
  allowManualTransferRef: boolean;
}

export const DEFAULT_JOBS_SECTION_CONFIG: JobsSectionConfig = {
  enabled: true,
  freeAdsPerUser: 1,
  postingFeeYer: 2000,
  featuredFeeYer: 5000,
  allowedDurationsDays: [7, 14, 30, 60],
  defaultDurationDays: 30,
  requireAdminApproval: false,
  allowFreeForAdmins: true,
  allowWalletPayment: true,
  allowManualTransferRef: true,
};

export interface JobListing {
  id: string;
  posterId: string;
  companyName: string;
  companyLogo?: string;
  title: string;
  category: JobCategory;
  workType: JobWorkType;
  governorate: string;
  district?: string;
  salaryMinYer?: number | null;
  salaryMaxYer?: number | null;
  salaryNegotiable: boolean;
  description: string;
  requirements: string[];
  experienceRequired?: string;
  educationLevel?: string;
  contactPhone?: string;
  contactEmail?: string;
  deadline?: string;
  durationDays?: number;
  expiresAt?: string;
  featured?: boolean;
  approvalStatus?: JobApprovalStatus;
  feeYer?: number;
  featuredFeeYer?: number;
  totalFeeYer?: number;
  paymentStatus?: JobPaymentStatus;
  paymentMethod?: JobPaymentMethod;
  paymentRef?: string;
  adminNote?: string;
  viewsCount?: number;
  verified: boolean;
  status: JobStatus;
  applicantsCount: number;
  isExpired?: boolean;
  daysRemaining?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface JobApplication {
  id: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  applicantUserId: string;
  fullName: string;
  phone: string;
  email?: string;
  city: string;
  experienceYears: number;
  coverMessage: string;
  resumeUrl?: string;
  status: JobApplicationStatus;
  createdAt: string;
  updatedAt: string;
}

export const HEALTHCARE_TYPE_LABELS: Record<HealthcareFacilityType, string> = {
  hospital: 'مستشفى',
  clinic: 'عيادة تخصصية',
  dental: 'مركز أسنان',
  lab: 'مختبر تحاليل',
  radiology: 'مركز أشعة',
  pharmacy: 'صيدلية ومستلزمات',
  physiotherapy: 'علاج طبيعي',
};

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  pending: 'قيد التأكيد',
  confirmed: 'مؤكد',
  completed: 'مكتمل',
  cancelled: 'ملغي',
};

export const APPOINTMENT_SLOT_LABELS: Record<AppointmentTimeSlot, string> = {
  morning: 'صباحاً (8:30 ص - 12:30 م)',
  afternoon: 'ظهراً (1:00 م - 4:30 م)',
  evening: 'مساءً (5:00 م - 9:30 م)',
};

export const JOB_CATEGORY_LABELS: Record<JobCategory, string> = {
  medical: 'طبية وصحية',
  tech: 'تقنية وبرمجة',
  sales: 'مبيعات وتسويق',
  accounting: 'محاسبة ومالية',
  engineering: 'هندسة وفنيين',
  delivery: 'توصيل وسائقين',
  admin: 'إدارة وخدمة عملاء',
  education: 'تعليم وتدريب',
  hospitality: 'مطاعم وضيافة',
  crafts: 'مهن وحرف',
};

export const JOB_WORK_TYPE_LABELS: Record<JobWorkType, string> = {
  full_time: 'دوام كامل',
  part_time: 'دوام جزئي',
  remote: 'عن بُعد',
  contract: 'عقد مؤقت',
  internship: 'تدريب عملي',
};

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  open: 'متاحة للتقديم',
  paused: 'موقوفة مؤقتاً',
  closed: 'مغلقة',
};

export const JOB_APP_STATUS_LABELS: Record<JobApplicationStatus, string> = {
  submitted: 'تم الاستلام',
  shortlisted: 'مؤهل للمقابلة',
  accepted: 'مقبول',
  rejected: 'مرفوض',
};

export const JOB_APPROVAL_STATUS_LABELS: Record<JobApprovalStatus, string> = {
  pending_review: 'بانتظار مراجعة الإدارة',
  approved: 'معتمد ومنشور',
  rejected: 'مرفوض',
};

export const JOB_PAYMENT_STATUS_LABELS: Record<JobPaymentStatus, string> = {
  free: 'مجاني',
  paid_wallet: 'مدفوع من المحفظة',
  pending_transfer: 'حوالة قيد التحقق',
  verified: 'تم تأكيد الدفع',
};

const FACILITY_TYPES = new Set<string>(Object.keys(HEALTHCARE_TYPE_LABELS));
const APPOINTMENT_SLOTS = new Set<string>(Object.keys(APPOINTMENT_SLOT_LABELS));
const JOB_CATEGORIES = new Set<string>(Object.keys(JOB_CATEGORY_LABELS));
const JOB_WORK_TYPES = new Set<string>(Object.keys(JOB_WORK_TYPE_LABELS));

export function cleanText(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function normalizeSafeUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (trimmed.startsWith('data:image/')) {
    return trimmed.length <= 2_500_000 ? trimmed : '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return parsed.toString();
    return '';
  } catch {
    return '';
  }
}

export function normalizeYemenPhone(value: unknown): string {
  if (typeof value !== 'string') return '';
  const digits = value.replace(/[^\d+]/g, '').trim();
  if (digits.length < 7 || digits.length > 16) return '';
  return digits;
}

export function splitCommaLines(value: unknown, maxItems = 12): string[] {
  if (Array.isArray(value)) {
    return value
      .map((v) => cleanText(v, 80))
      .filter(Boolean)
      .slice(0, maxItems);
  }
  if (typeof value !== 'string') return [];
  return value
    .split(/[,،\n]+/)
    .map((s) => cleanText(s, 80))
    .filter(Boolean)
    .slice(0, maxItems);
}

const ALLOWED_ATTACHMENT_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

export function sanitizeAppointmentAttachments(
  raw: unknown,
  defaultUploaderRole?: 'patient' | 'doctor' | 'facility' | 'admin'
): AppointmentAttachment[] {
  if (!Array.isArray(raw)) return [];
  const list: AppointmentAttachment[] = [];
  for (let i = 0; i < raw.length && list.length < 10; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawUrl = typeof obj.url === 'string' ? obj.url.trim() : '';
    if (!rawUrl) continue;

    // Allow only internal /api/media/generated/... paths or https:// URLs (never javascript:, svg, html)
    let safeUrl = '';
    if (rawUrl.startsWith('/api/media/generated/') && /^\/api\/media\/generated\/[a-zA-Z0-9_-]{8,96}\.(png|jpg|jpeg|webp|pdf)$/.test(rawUrl)) {
      safeUrl = rawUrl;
    } else {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === 'https:') {
          safeUrl = parsed.toString();
        }
      } catch {
        safeUrl = '';
      }
    }
    if (!safeUrl) continue;

    const rawMime = typeof obj.mimeType === 'string' ? obj.mimeType.trim().toLowerCase() : '';
    const mimeType =
      rawMime === 'image/jpg'
        ? 'image/jpeg'
        : ALLOWED_ATTACHMENT_MIMES.has(rawMime)
          ? rawMime
          : safeUrl.endsWith('.pdf')
            ? 'application/pdf'
            : safeUrl.endsWith('.png')
              ? 'image/png'
              : safeUrl.endsWith('.webp')
                ? 'image/webp'
                : 'image/jpeg';

    const kind: 'image' | 'pdf' | 'file' =
      mimeType === 'application/pdf' ? 'pdf' : mimeType.startsWith('image/') ? 'image' : 'file';
    const name = cleanText(obj.name, 120) || (kind === 'pdf' ? 'تقرير طبي PDF' : 'صورة طبية');
    const sizeNum = Number(obj.sizeBytes);
    const sizeBytes = Number.isFinite(sizeNum) && sizeNum > 0 ? Math.min(20_000_000, Math.round(sizeNum)) : undefined;
    const rawRole = typeof obj.uploadedByRole === 'string' ? obj.uploadedByRole : '';
    const uploadedByRole =
      rawRole === 'patient' || rawRole === 'doctor' || rawRole === 'facility' || rawRole === 'admin'
        ? rawRole
        : defaultUploaderRole;

    list.push({
      id: cleanText(obj.id, 60) || `att-${i + 1}-${Date.now().toString(36)}`,
      name,
      url: safeUrl,
      mimeType,
      ...(sizeBytes ? { sizeBytes } : {}),
      kind,
      ...(uploadedByRole ? { uploadedByRole } : {}),
      uploadedAt: cleanText(obj.uploadedAt, 40) || new Date().toISOString(),
    });
  }
  return list;
}

export function validateFacilityInput(raw: Record<string, unknown>):
  | {
      ok: true;
      data: {
        name: string;
        facilityType: HealthcareFacilityType;
        governorate: string;
        district: string;
        address: string;
        phone: string;
        whatsapp: string;
        description: string;
        specialties: string[];
        services: HealthcareServiceItem[];
        consultationFeeYer: number;
        remoteConsultationEnabled: boolean;
        remoteConsultationFeeYer: number | null;
        workingHours: string;
        emergency24h: boolean;
        image: string;
        lat?: number;
        lng?: number;
        locationLabel?: string;
      };
    }
  | { ok: false; error: string } {
  const name = cleanText(raw.name, 100);
  if (name.length < 3) return { ok: false, error: 'يرجى إدخال اسم المستشفى أو العيادة (3 أحرف على الأقل).' };

  const rawType = String(raw.facilityType || 'clinic');
  if (!FACILITY_TYPES.has(rawType)) {
    return { ok: false, error: 'نوع المنشأة الطبية غير صالح.' };
  }

  const governorate = cleanText(raw.governorate, 50) || 'أمانة العاصمة';
  const district = cleanText(raw.district, 60) || 'المركز';
  const address = cleanText(raw.address, 180) || `${governorate} - ${district}`;
  const phone = normalizeYemenPhone(raw.phone);
  if (!phone) return { ok: false, error: 'يرجى إدخال رقم هاتف صحيح للتواصل والحجز.' };

  const whatsapp = normalizeYemenPhone(raw.whatsapp) || phone;
  const description = cleanText(raw.description, 800) || 'منشأة طبية تقدم خدمات الكشف والرعاية الصحية.';
  const specialties = splitCommaLines(raw.specialties, 14);
  if (specialties.length === 0) specialties.push('طب عام');

  const rawServices = Array.isArray(raw.services) ? raw.services : splitCommaLines(raw.services, 20);
  const services: HealthcareServiceItem[] = rawServices
    .map((item, idx): HealthcareServiceItem | null => {
      if (typeof item === 'string') {
        const svcName = cleanText(item, 90);
        if (!svcName) return null;
        return { id: `svc-${idx + 1}`, name: svcName, priceYer: null, durationMinutes: 30 };
      }
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const svcName = cleanText(obj.name, 90);
        if (!svcName) return null;
        const priceNum = Number(obj.priceYer);
        const durNum = Number(obj.durationMinutes);
        const specialty = cleanText(obj.specialty, 80);
        const preparationNotes = cleanText(obj.preparationNotes, 220);
        return {
          id: cleanText(obj.id, 40) || `svc-${idx + 1}`,
          name: svcName,
          ...(specialty ? { specialty } : {}),
          priceYer:
            obj.priceYer !== null && obj.priceYer !== '' && Number.isFinite(priceNum) && priceNum >= 0
              ? Math.round(priceNum)
              : null,
          durationMinutes: Number.isFinite(durNum) && durNum > 0 ? Math.min(240, Math.round(durNum)) : 30,
          ...(preparationNotes ? { preparationNotes } : {}),
        };
      }
      return null;
    })
    .filter((x): x is HealthcareServiceItem => x !== null)
    .slice(0, 30);

  const feeRaw = Number(raw.consultationFeeYer);
  const consultationFeeYer = Number.isFinite(feeRaw) && feeRaw >= 0 ? Math.round(feeRaw) : 0;
  const remoteConsultationEnabled = typeof raw.remoteConsultationEnabled === 'boolean' ? raw.remoteConsultationEnabled : false;
  let remoteConsultationFeeYer: number | null = null;
  if (raw.remoteConsultationFeeYer !== undefined && raw.remoteConsultationFeeYer !== null && raw.remoteConsultationFeeYer !== '') {
    const rf = Number(raw.remoteConsultationFeeYer);
    if (!Number.isFinite(rf) || rf < 0 || rf > 1_000_000) {
      return { ok: false, error: 'سعر الاستشارة عن بعد غير صالح.' };
    }
    remoteConsultationFeeYer = Math.round(rf);
  }
  const workingHours = cleanText(raw.workingHours, 90) || '8:30 صباحاً - 9:30 مساءً';
  const emergency24h = Boolean(raw.emergency24h);
  const image = normalizeSafeUrl(raw.image);
  const coords = normalizeGeoCoords(raw.lat, raw.lng);
  const locationLabel = cleanText(raw.locationLabel, 140);

  return {
    ok: true,
    data: {
      name,
      facilityType: rawType as HealthcareFacilityType,
      governorate,
      district,
      address,
      phone,
      whatsapp,
      description,
      specialties,
      services:
        services.length > 0
          ? services
          : [{ id: 'svc-1', name: 'كشفية استشارية', priceYer: consultationFeeYer || null, durationMinutes: 30 }],
      consultationFeeYer,
      remoteConsultationEnabled,
      remoteConsultationFeeYer,
      workingHours,
      emergency24h,
      image,
      ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
      ...(locationLabel ? { locationLabel } : {}),
    },
  };
}

export function validateDoctorInput(raw: Record<string, unknown>):
  | {
      ok: true;
      data: Omit<HealthcareDoctor, 'id'>;
    }
  | { ok: false; error: string } {
  const name = cleanText(raw.name, 90);
  if (name.length < 3) {
    return { ok: false, error: 'يرجى إدخال اسم الطبيب أو الأخصائي (3 أحرف على الأقل).' };
  }

  const rawTitle = cleanText(raw.title, 40) as DoctorTitle;
  const title: DoctorTitle = DOCTOR_TITLES.includes(rawTitle) ? rawTitle : 'أخصائي';

  const specialty = cleanText(raw.specialty, 80);
  if (specialty.length < 2) {
    return { ok: false, error: 'يرجى تحديد التخصص الطبي للطبيب.' };
  }

  const feeNum = Number(raw.consultationFeeYer);
  if (!Number.isFinite(feeNum) || feeNum < 0 || feeNum > 1_000_000) {
    return { ok: false, error: 'يرجى إدخال سعر معاينة صالح بالريال اليمني.' };
  }
  const consultationFeeYer = Math.round(feeNum);

  let followUpFeeYer: number | null = null;
  if (raw.followUpFeeYer !== undefined && raw.followUpFeeYer !== '' && raw.followUpFeeYer !== null) {
    const f = Number(raw.followUpFeeYer);
    if (!Number.isFinite(f) || f < 0 || f > 1_000_000) {
      return { ok: false, error: 'يرجى إدخال سعر مراجعة/متابعة صالح.' };
    }
    followUpFeeYer = Math.round(f);
  }

  const remoteConsultationEnabled =
    typeof raw.remoteConsultationEnabled === 'boolean' ? raw.remoteConsultationEnabled : false;
  let remoteConsultationFeeYer: number | null = null;
  if (
    raw.remoteConsultationFeeYer !== undefined &&
    raw.remoteConsultationFeeYer !== '' &&
    raw.remoteConsultationFeeYer !== null
  ) {
    const rf = Number(raw.remoteConsultationFeeYer);
    if (!Number.isFinite(rf) || rf < 0 || rf > 1_000_000) {
      return { ok: false, error: 'يرجى إدخال رسوم استشارة عن بعد صالحة.' };
    }
    remoteConsultationFeeYer = Math.round(rf);
  }

  const qualifications = cleanText(raw.qualifications, 160);
  const expNum = Number(raw.experienceYears);
  const experienceYears =
    Number.isFinite(expNum) && expNum >= 0 ? Math.min(60, Math.round(expNum)) : undefined;
  const bio = cleanText(raw.bio, 400);
  const photoUrl = normalizeSafeUrl(raw.photoUrl);

  const validDays = new Set(WEEKDAY_LABELS);
  const rawDays = Array.isArray(raw.availableDays)
    ? raw.availableDays.map((d) => cleanText(d, 20)).filter((d) => validDays.has(d))
    : [];
  const availableDays =
    rawDays.length > 0 ? Array.from(new Set(rawDays)) : ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];

  const rawSlots = Array.isArray(raw.availableSlots)
    ? raw.availableSlots
        .map((s) => String(s))
        .filter((s): s is AppointmentTimeSlot => APPOINTMENT_SLOTS.has(s))
    : [];
  const availableSlots: AppointmentTimeSlot[] =
    rawSlots.length > 0 ? Array.from(new Set(rawSlots)) : ['morning', 'evening'];

  const durRaw = Number(raw.slotDurationMinutes);
  const slotDurationMinutes =
    Number.isFinite(durRaw) && durRaw >= 5 && durRaw <= 180 ? Math.round(durRaw) : 20;

  const maxRaw = Number(raw.maxPatientsPerSlot);
  const maxPatientsPerSlot =
    Number.isFinite(maxRaw) && maxRaw >= 1 && maxRaw <= 100 ? Math.round(maxRaw) : 12;

  const available = typeof raw.available === 'boolean' ? raw.available : true;

  return {
    ok: true,
    data: {
      name,
      title,
      specialty,
      consultationFeeYer,
      followUpFeeYer,
      remoteConsultationEnabled,
      remoteConsultationFeeYer,
      ...(qualifications ? { qualifications } : {}),
      ...(experienceYears !== undefined ? { experienceYears } : {}),
      ...(bio ? { bio } : {}),
      ...(photoUrl ? { photoUrl } : {}),
      availableDays,
      availableSlots,
      slotDurationMinutes,
      maxPatientsPerSlot,
      available,
    },
  };
}

export function validateAppointmentInput(raw: Record<string, unknown>):
  | {
      ok: true;
      data: {
        facilityId: string;
        patientName: string;
        patientPhone: string;
        patientAge: number | null;
        specialty: string;
        serviceName: string;
        consultationType: ConsultationType;
        doctorId?: string;
        doctorName?: string;
        appointmentDate: string;
        timeSlot: AppointmentTimeSlot;
        notes: string;
        attachments: AppointmentAttachment[];
      };
    }
  | { ok: false; error: string } {
  const facilityId = cleanText(raw.facilityId, 80);
  if (!facilityId) return { ok: false, error: 'المنشأة الطبية غير محددة.' };

  const patientName = cleanText(raw.patientName, 90);
  if (patientName.length < 3) return { ok: false, error: 'يرجى إدخال اسم المريض الكامل.' };

  const patientPhone = normalizeYemenPhone(raw.patientPhone);
  if (!patientPhone) return { ok: false, error: 'يرجى إدخال رقم هاتف صحيح لتأكيد الموعد.' };

  let patientAge: number | null = null;
  if (raw.patientAge !== undefined && raw.patientAge !== '' && raw.patientAge !== null) {
    const n = Number(raw.patientAge);
    if (!Number.isFinite(n) || n < 0 || n > 120) {
      return { ok: false, error: 'يرجى إدخال عمر صحيح (0 - 120).' };
    }
    patientAge = Math.round(n);
  }

  const rawType = String(raw.consultationType || 'in_person');
  const consultationType: ConsultationType = rawType === 'remote' ? 'remote' : 'in_person';

  const specialty = cleanText(raw.specialty, 80) || 'طب عام';
  const serviceName =
    cleanText(raw.serviceName, 100) ||
    (consultationType === 'remote' ? 'استشارة طبية عن بُعد' : 'كشفية استشارية');
  const doctorId = cleanText(raw.doctorId, 80) || undefined;
  const doctorName = cleanText(raw.doctorName, 90) || undefined;
  const appointmentDate = cleanText(raw.appointmentDate, 20);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) {
    return { ok: false, error: 'يرجى اختيار تاريخ صحيح للموعد.' };
  }

  const rawSlot = String(raw.timeSlot || 'morning');
  const timeSlot: AppointmentTimeSlot = APPOINTMENT_SLOTS.has(rawSlot)
    ? (rawSlot as AppointmentTimeSlot)
    : 'morning';

  const notes = cleanText(raw.notes, 400);
  const attachments = sanitizeAppointmentAttachments(raw.attachments, 'patient');

  return {
    ok: true,
    data: {
      facilityId,
      patientName,
      patientPhone,
      patientAge,
      specialty,
      serviceName,
      consultationType,
      ...(doctorId ? { doctorId } : {}),
      ...(doctorName ? { doctorName } : {}),
      appointmentDate,
      timeSlot,
      notes,
      attachments,
    },
  };
}

export function validateAppointmentScheduleUpdate(raw: Record<string, unknown>):
  | {
      ok: true;
      data: {
        doctorId?: string;
        doctorName?: string;
        appointmentDate?: string;
        timeSlot?: AppointmentTimeSlot;
        scheduledTime?: string;
        queueNumber?: number | null;
        roomLabel?: string;
        facilityNotes?: string;
      };
    }
  | { ok: false; error: string } {
  const data: {
    doctorId?: string;
    doctorName?: string;
    appointmentDate?: string;
    timeSlot?: AppointmentTimeSlot;
    scheduledTime?: string;
    queueNumber?: number | null;
    roomLabel?: string;
    facilityNotes?: string;
  } = {};

  if (raw.doctorId !== undefined) {
    data.doctorId = cleanText(raw.doctorId, 80);
  }
  if (raw.doctorName !== undefined) {
    data.doctorName = cleanText(raw.doctorName, 90);
  }
  if (raw.appointmentDate !== undefined) {
    const dt = cleanText(raw.appointmentDate, 20);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dt)) {
      return { ok: false, error: 'صيغة تاريخ الموعد غير صحيحة (YYYY-MM-DD).' };
    }
    data.appointmentDate = dt;
  }
  if (raw.timeSlot !== undefined) {
    const slot = String(raw.timeSlot);
    if (!APPOINTMENT_SLOTS.has(slot)) {
      return { ok: false, error: 'الفترة الزمنية المحددة غير صالحة.' };
    }
    data.timeSlot = slot as AppointmentTimeSlot;
  }
  if (raw.scheduledTime !== undefined) {
    data.scheduledTime = cleanText(raw.scheduledTime, 30);
  }
  if (raw.queueNumber !== undefined) {
    if (raw.queueNumber === null || raw.queueNumber === '') {
      data.queueNumber = null;
    } else {
      const q = Number(raw.queueNumber);
      if (!Number.isFinite(q) || q < 1 || q > 500) {
        return { ok: false, error: 'رقم الدور يجب أن يكون بين 1 و 500.' };
      }
      data.queueNumber = Math.round(q);
    }
  }
  if (raw.roomLabel !== undefined) {
    data.roomLabel = cleanText(raw.roomLabel, 50);
  }
  if (raw.facilityNotes !== undefined) {
    data.facilityNotes = cleanText(raw.facilityNotes, 400);
  }

  return { ok: true, data };
}

export function validateAppointmentMessageInput(
  raw: Record<string, unknown>,
  uploaderRole?: 'patient' | 'doctor' | 'facility' | 'admin'
):
  | { ok: true; body: string; attachments: AppointmentAttachment[] }
  | { ok: false; error: string } {
  const body = cleanText(raw.body, 800);
  const attachments = sanitizeAppointmentAttachments(raw.attachments, uploaderRole);
  if (body.length < 2 && attachments.length === 0) {
    return { ok: false, error: 'يرجى كتابة نص الرسالة (حرفين على الأقل) أو إرفاق ملف/صورة طبية.' };
  }
  return {
    ok: true,
    body: body || 'مرفق طبي جديد',
    attachments,
  };
}

export function validateConsultationCompletionInput(raw: Record<string, unknown>):
  | {
      ok: true;
      data: {
        diagnosisSummary: string;
        prescriptionNotes: string;
        facilityNotes: string;
        attachments: AppointmentAttachment[];
      };
    }
  | { ok: false; error: string } {
  const diagnosisSummary = cleanText(raw.diagnosisSummary, 1000);
  if (diagnosisSummary.length < 4) {
    return { ok: false, error: 'يرجى كتابة ملخص التقييم الطبي أو التشخيص (4 أحرف على الأقل).' };
  }
  const prescriptionNotes = cleanText(raw.prescriptionNotes, 1200);
  const facilityNotes = cleanText(raw.facilityNotes, 600);
  const attachments = sanitizeAppointmentAttachments(raw.attachments, 'doctor');

  return {
    ok: true,
    data: {
      diagnosisSummary,
      prescriptionNotes,
      facilityNotes,
      attachments,
    },
  };
}

const SLOT_BASE_MINUTES: Record<AppointmentTimeSlot, number> = {
  morning: 8 * 60 + 30, // 08:30
  afternoon: 13 * 60, // 13:00
  evening: 17 * 60, // 17:00
};

function formatArabicMinutesTime(totalMinutes: number): string {
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const mins = totalMinutes % 60;
  const suffix = h24 >= 12 ? 'م' : 'ص';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${suffix}`;
}

export function getArabicWeekdayFromIsoDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const dt = new Date(`${isoDate}T12:00:00Z`);
  if (!Number.isFinite(dt.getTime())) return '';
  // JS getUTCDay: 0=Sunday ... 6=Saturday
  const map: Record<number, string> = {
    6: 'السبت',
    0: 'الأحد',
    1: 'الاثنين',
    2: 'الثلاثاء',
    3: 'الأربعاء',
    4: 'الخميس',
    5: 'الجمعة',
  };
  return map[dt.getUTCDay()] || '';
}

export interface SlotAvailabilityItem {
  slot: AppointmentTimeSlot;
  label: string;
  enabled: boolean;
  bookedCount: number;
  capacity: number;
  remaining: number;
  isFull: boolean;
  nextQueueNumber: number;
  suggestedTime: string;
}

export function computeSlotAvailability(params: {
  facility: Pick<HealthcareFacility, 'id' | 'doctors'>;
  appointments: HealthcareAppointment[];
  date: string;
  doctorId?: string;
}): {
  dayName: string;
  doctorWorksOnDay: boolean;
  slots: SlotAvailabilityItem[];
} {
  const { facility, appointments, date, doctorId } = params;
  const doctor = doctorId
    ? (facility.doctors || []).find((d) => d.id === doctorId)
    : undefined;
  const dayName = getArabicWeekdayFromIsoDate(date);
  const doctorWorksOnDay =
    !doctor || !dayName || doctor.availableDays.length === 0 || doctor.availableDays.includes(dayName);

  const capacity = doctor ? Math.max(1, doctor.maxPatientsPerSlot || 12) : 20;
  const duration = doctor ? Math.max(10, doctor.slotDurationMinutes || 20) : 20;

  const activeForDay = appointments.filter(
    (a) =>
      a.facilityId === facility.id &&
      a.appointmentDate === date &&
      a.status !== 'cancelled' &&
      (!doctorId || !a.doctorId || a.doctorId === doctorId)
  );

  const slotKeys: AppointmentTimeSlot[] = ['morning', 'afternoon', 'evening'];
  const slots = slotKeys.map((slot): SlotAvailabilityItem => {
    const enabled =
      doctorWorksOnDay &&
      (!doctor || doctor.available) &&
      (!doctor || doctor.availableSlots.length === 0 || doctor.availableSlots.includes(slot));
    const bookedCount = activeForDay.filter((a) => a.timeSlot === slot).length;
    const remaining = Math.max(0, capacity - bookedCount);
    const nextQueueNumber = bookedCount + 1;
    const suggestedTime = formatArabicMinutesTime(
      SLOT_BASE_MINUTES[slot] + bookedCount * duration
    );
    return {
      slot,
      label: APPOINTMENT_SLOT_LABELS[slot],
      enabled,
      bookedCount,
      capacity,
      remaining,
      isFull: !enabled || remaining === 0,
      nextQueueNumber,
      suggestedTime,
    };
  });

  return { dayName, doctorWorksOnDay, slots };
}

export function resolveConsultationFeeYer(params: {
  facility: Pick<
    HealthcareFacility,
    'consultationFeeYer' | 'remoteConsultationEnabled' | 'remoteConsultationFeeYer' | 'services' | 'doctors'
  >;
  doctorId?: string;
  serviceName?: string;
  consultationType?: ConsultationType;
}): number {
  const { facility, doctorId, serviceName, consultationType } = params;
  const doctor = doctorId
    ? (facility.doctors || []).find((d) => d.id === doctorId)
    : undefined;

  if (consultationType === 'remote') {
    if (
      doctor &&
      typeof doctor.remoteConsultationFeeYer === 'number' &&
      doctor.remoteConsultationFeeYer >= 0
    ) {
      return doctor.remoteConsultationFeeYer;
    }
    if (
      typeof facility.remoteConsultationFeeYer === 'number' &&
      facility.remoteConsultationFeeYer >= 0
    ) {
      return facility.remoteConsultationFeeYer;
    }
    if (doctor && typeof doctor.consultationFeeYer === 'number') {
      return doctor.consultationFeeYer;
    }
    return Math.max(0, facility.consultationFeeYer || 0);
  }

  const matchedService = serviceName
    ? facility.services.find((s) => s.name === serviceName)
    : undefined;

  const isDoctorConsultChoice =
    !serviceName ||
    serviceName === 'معاينة عند الطبيب' ||
    serviceName === 'كشفية واستشارة عند الطبيب' ||
    serviceName === 'كشفية استشارية' ||
    serviceName === 'استشارة طبية عن بُعد';

  if (doctor && isDoctorConsultChoice && typeof doctor.consultationFeeYer === 'number') {
    return doctor.consultationFeeYer;
  }

  if (matchedService && typeof matchedService.priceYer === 'number' && matchedService.priceYer >= 0) {
    return matchedService.priceYer;
  }

  if (doctor && typeof doctor.consultationFeeYer === 'number') {
    return doctor.consultationFeeYer;
  }

  return Math.max(0, facility.consultationFeeYer || 0);
}

export function buildAppointmentWhatsAppUrl(phone: string, text?: string): string {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  let intl = digits;
  if (digits.startsWith('00')) {
    intl = digits.slice(2);
  } else if (digits.length === 9 && digits.startsWith('7')) {
    intl = `967${digits}`;
  } else if (digits.length === 8 && digits.startsWith('0')) {
    intl = `967${digits.slice(1)}`;
  } else if (digits.startsWith('0') && digits.length >= 9) {
    intl = `967${digits.slice(1)}`;
  }
  const q = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${intl}${q}`;
}

export function validateJobInput(raw: Record<string, unknown>):
  | {
      ok: true;
      data: {
        companyName: string;
        companyLogo: string;
        title: string;
        category: JobCategory;
        workType: JobWorkType;
        governorate: string;
        district: string;
        salaryMinYer: number | null;
        salaryMaxYer: number | null;
        salaryNegotiable: boolean;
        description: string;
        requirements: string[];
        experienceRequired: string;
        educationLevel: string;
        contactPhone: string;
        contactEmail: string;
        deadline: string;
      };
    }
  | { ok: false; error: string } {
  const title = cleanText(raw.title, 120);
  if (title.length < 4) return { ok: false, error: 'يرجى إدخال المسمى الوظيفي (4 أحرف على الأقل).' };

  const companyName = cleanText(raw.companyName, 100);
  if (companyName.length < 2) return { ok: false, error: 'يرجى إدخال اسم الجهة أو الشركة المعلنة.' };

  const rawCat = String(raw.category || 'admin');
  if (!JOB_CATEGORIES.has(rawCat)) return { ok: false, error: 'تصنيف الوظيفة غير صالح.' };

  const rawWorkType = String(raw.workType || 'full_time');
  if (!JOB_WORK_TYPES.has(rawWorkType)) return { ok: false, error: 'نوع الدوام غير صالح.' };

  const governorate = cleanText(raw.governorate, 50) || 'أمانة العاصمة';
  const district = cleanText(raw.district, 60);
  const salaryNegotiable = Boolean(raw.salaryNegotiable);

  let salaryMinYer: number | null = null;
  let salaryMaxYer: number | null = null;
  if (raw.salaryMinYer !== undefined && raw.salaryMinYer !== '' && raw.salaryMinYer !== null) {
    const n = Number(raw.salaryMinYer);
    if (Number.isFinite(n) && n >= 0) salaryMinYer = Math.round(n);
  }
  if (raw.salaryMaxYer !== undefined && raw.salaryMaxYer !== '' && raw.salaryMaxYer !== null) {
    const n = Number(raw.salaryMaxYer);
    if (Number.isFinite(n) && n >= 0) salaryMaxYer = Math.round(n);
  }
  if (salaryMinYer !== null && salaryMaxYer !== null && salaryMaxYer < salaryMinYer) {
    return { ok: false, error: 'الحد الأعلى للراتب يجب أن يكون أكبر من أو يساوي الحد الأدنى.' };
  }

  const description = cleanText(raw.description, 1600);
  if (description.length < 10) {
    return { ok: false, error: 'يرجى كتابة وصف واضح للمهام والمسؤوليات الوظيفية.' };
  }

  const requirements = splitCommaLines(raw.requirements, 14);
  const experienceRequired = cleanText(raw.experienceRequired, 80);
  const educationLevel = cleanText(raw.educationLevel, 80);
  const contactPhone = normalizeYemenPhone(raw.contactPhone);
  const contactEmailRaw = cleanText(raw.contactEmail, 100);
  const contactEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmailRaw) ? contactEmailRaw : '';
  const deadlineRaw = cleanText(raw.deadline, 20);
  const deadline = /^\d{4}-\d{2}-\d{2}$/.test(deadlineRaw) ? deadlineRaw : '';
  const companyLogo = normalizeSafeUrl(raw.companyLogo);

  return {
    ok: true,
    data: {
      companyName,
      companyLogo,
      title,
      category: rawCat as JobCategory,
      workType: rawWorkType as JobWorkType,
      governorate,
      district,
      salaryMinYer,
      salaryMaxYer,
      salaryNegotiable,
      description,
      requirements,
      experienceRequired,
      educationLevel,
      contactPhone,
      contactEmail,
      deadline,
    },
  };
}

export function normalizeJobsSectionConfig(raw?: Partial<JobsSectionConfig> | null): JobsSectionConfig {
  const base = { ...DEFAULT_JOBS_SECTION_CONFIG };
  if (!raw || typeof raw !== 'object') return base;

  const allowed = Array.isArray(raw.allowedDurationsDays)
    ? Array.from(
        new Set(
          raw.allowedDurationsDays
            .map((d) => Math.round(Number(d)))
            .filter((d) => Number.isFinite(d) && d >= 1 && d <= 365)
        )
      ).sort((a, b) => a - b)
    : base.allowedDurationsDays;

  const finalAllowed = allowed.length > 0 ? allowed : base.allowedDurationsDays;
  const rawDefault = Math.round(Number(raw.defaultDurationDays));
  const defaultDurationDays = finalAllowed.includes(rawDefault)
    ? rawDefault
    : finalAllowed.includes(base.defaultDurationDays)
      ? base.defaultDurationDays
      : finalAllowed[0];

  const postingFee = Number(raw.postingFeeYer);
  const featuredFee = Number(raw.featuredFeeYer);
  const freeAdsRaw = Number(raw.freeAdsPerUser);

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    freeAdsPerUser:
      Number.isFinite(freeAdsRaw) && freeAdsRaw >= 0
        ? Math.min(20, Math.round(freeAdsRaw))
        : base.freeAdsPerUser ?? 1,
    postingFeeYer: Number.isFinite(postingFee) && postingFee >= 0 ? Math.min(1_000_000, Math.round(postingFee)) : base.postingFeeYer,
    featuredFeeYer: Number.isFinite(featuredFee) && featuredFee >= 0 ? Math.min(1_000_000, Math.round(featuredFee)) : base.featuredFeeYer,
    allowedDurationsDays: finalAllowed,
    defaultDurationDays,
    requireAdminApproval:
      typeof raw.requireAdminApproval === 'boolean'
        ? raw.requireAdminApproval
        : base.requireAdminApproval,
    allowFreeForAdmins:
      typeof raw.allowFreeForAdmins === 'boolean' ? raw.allowFreeForAdmins : base.allowFreeForAdmins,
    allowWalletPayment:
      typeof raw.allowWalletPayment === 'boolean' ? raw.allowWalletPayment : base.allowWalletPayment,
    allowManualTransferRef:
      typeof raw.allowManualTransferRef === 'boolean'
        ? raw.allowManualTransferRef
        : base.allowManualTransferRef,
  };
}

export function validateJobsConfigInput(
  raw: Record<string, unknown>
): { ok: true; data: JobsSectionConfig } | { ok: false; error: string } {
  if (raw.freeAdsPerUser !== undefined) {
    const n = Number(raw.freeAdsPerUser);
    if (!Number.isFinite(n) || n < 0 || n > 20) {
      return { ok: false, error: 'عدد الإعلانات المجانية لكل مستخدم يجب أن يكون بين 0 و 20.' };
    }
  }
  if (raw.postingFeeYer !== undefined) {
    const n = Number(raw.postingFeeYer);
    if (!Number.isFinite(n) || n < 0 || n > 1_000_000) {
      return { ok: false, error: 'رسوم نشر الوظيفة يجب أن تكون رقماً بين 0 و 1,000,000 ر.ي.' };
    }
  }
  if (raw.featuredFeeYer !== undefined) {
    const n = Number(raw.featuredFeeYer);
    if (!Number.isFinite(n) || n < 0 || n > 1_000_000) {
      return { ok: false, error: 'رسوم التمييز يجب أن تكون رقماً بين 0 و 1,000,000 ر.ي.' };
    }
  }
  if (raw.allowedDurationsDays !== undefined) {
    if (!Array.isArray(raw.allowedDurationsDays) || raw.allowedDurationsDays.length === 0) {
      return { ok: false, error: 'يرجى تحديد مدة عرض واحدة على الأقل (بالأيام).' };
    }
    const invalid = raw.allowedDurationsDays.some((d) => {
      const n = Number(d);
      return !Number.isFinite(n) || n < 1 || n > 365;
    });
    if (invalid) {
      return { ok: false, error: 'مدة عرض الإعلان يجب أن تكون بين 1 و 365 يوماً.' };
    }
  }
  return { ok: true, data: normalizeJobsSectionConfig(raw as Partial<JobsSectionConfig>) };
}

export function computeJobExpiryIso(durationDays: number, fromMs = Date.now()): string {
  const safeDays = Math.max(1, Math.min(365, Math.round(durationDays)));
  return new Date(fromMs + safeDays * 86_400_000).toISOString();
}

export function resolveEffectiveJobExpiryMs(job: Pick<JobListing, 'expiresAt' | 'deadline'>): number | null {
  if (job.expiresAt) {
    const t = Date.parse(job.expiresAt);
    if (Number.isFinite(t)) return t;
  }
  if (job.deadline && /^\d{4}-\d{2}-\d{2}$/.test(job.deadline)) {
    const t = Date.parse(`${job.deadline}T23:59:59.999Z`);
    if (Number.isFinite(t)) return t;
  }
  return null;
}

export function isJobExpired(job: Pick<JobListing, 'expiresAt' | 'deadline'>, nowMs = Date.now()): boolean {
  const expiryMs = resolveEffectiveJobExpiryMs(job);
  if (expiryMs === null) return false;
  return expiryMs < nowMs;
}

export function getJobDaysRemaining(
  job: Pick<JobListing, 'expiresAt' | 'deadline'>,
  nowMs = Date.now()
): number | null {
  const expiryMs = resolveEffectiveJobExpiryMs(job);
  if (expiryMs === null) return null;
  const diff = expiryMs - nowMs;
  if (diff <= 0) return 0;
  return Math.ceil(diff / 86_400_000);
}

export function computeJobFeeSummary(params: {
  config: JobsSectionConfig;
  featured: boolean;
  isAdmin: boolean;
  isFirstFreeAd?: boolean;
}): { feeYer: number; featuredFeeYer: number; totalFeeYer: number; isFirstFreeAd: boolean } {
  const { config, featured, isAdmin, isFirstFreeAd = false } = params;
  if (isAdmin && config.allowFreeForAdmins) {
    return { feeYer: 0, featuredFeeYer: 0, totalFeeYer: 0, isFirstFreeAd: false };
  }
  const feeYer = isFirstFreeAd ? 0 : Math.max(0, Math.round(config.postingFeeYer || 0));
  const featuredFeeYer = featured ? Math.max(0, Math.round(config.featuredFeeYer || 0)) : 0;
  return { feeYer, featuredFeeYer, totalFeeYer: feeYer + featuredFeeYer, isFirstFreeAd };
}

export function enrichJobWithLifecycle(job: JobListing, nowMs = Date.now()): JobListing {
  const expired = isJobExpired(job, nowMs);
  const daysRemaining = getJobDaysRemaining(job, nowMs);
  return {
    ...job,
    featured: Boolean(job.featured),
    approvalStatus: job.approvalStatus || 'approved',
    paymentStatus: job.paymentStatus || 'free',
    durationDays: job.durationDays || 30,
    expiresAt:
      job.expiresAt ||
      (job.deadline && /^\d{4}-\d{2}-\d{2}$/.test(job.deadline)
        ? `${job.deadline}T23:59:59.999Z`
        : undefined),
    isExpired: expired,
    daysRemaining,
  };
}

export function validateJobApplicationInput(raw: Record<string, unknown>):
  | {
      ok: true;
      data: {
        fullName: string;
        phone: string;
        email: string;
        city: string;
        experienceYears: number;
        coverMessage: string;
        resumeUrl: string;
      };
    }
  | { ok: false; error: string } {
  const fullName = cleanText(raw.fullName, 90);
  if (fullName.length < 3) return { ok: false, error: 'يرجى إدخال الاسم الكامل للمتقدم.' };

  const phone = normalizeYemenPhone(raw.phone);
  if (!phone) return { ok: false, error: 'يرجى إدخال رقم هاتف صحيح للتواصل.' };

  const emailRaw = cleanText(raw.email, 100);
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw) ? emailRaw : '';
  const city = cleanText(raw.city, 60) || 'أمانة العاصمة';
  const expRaw = Number(raw.experienceYears);
  const experienceYears = Number.isFinite(expRaw) && expRaw >= 0 ? Math.min(50, Math.round(expRaw)) : 0;
  const coverMessage = cleanText(raw.coverMessage, 900);
  if (coverMessage.length < 8) {
    return { ok: false, error: 'يرجى كتابة نبذة مختصرة عن خبراتك أو سبب التقديم.' };
  }

  let resumeUrl = '';
  if (typeof raw.resumeUrl === 'string' && raw.resumeUrl.trim()) {
    const safe = normalizeSafeUrl(raw.resumeUrl);
    if (!safe || !safe.startsWith('https://')) {
      return { ok: false, error: 'رابط السيرة الذاتية يجب أن يكون رابط https:// صالح.' };
    }
    resumeUrl = safe;
  }

  return {
    ok: true,
    data: {
      fullName,
      phone,
      email,
      city,
      experienceYears,
      coverMessage,
      resumeUrl,
    },
  };
}

export function generateBookingCode(nowMs = Date.now(), randomSuffix = '1042'): string {
  const part = String(nowMs).slice(-4);
  return `MED-${part}${randomSuffix.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase()}`;
}

export function formatSalarySummary(job: Pick<JobListing, 'salaryMinYer' | 'salaryMaxYer' | 'salaryNegotiable'>): string {
  const fmt = (n: number) => `${Math.round(n).toLocaleString('en-US')} ر.ي`;
  if (job.salaryMinYer && job.salaryMaxYer) {
    return `${fmt(job.salaryMinYer)} - ${fmt(job.salaryMaxYer)}`;
  }
  if (job.salaryMinYer) {
    return `من ${fmt(job.salaryMinYer)}`;
  }
  if (job.salaryMaxYer) {
    return `حتى ${fmt(job.salaryMaxYer)}`;
  }
  return job.salaryNegotiable ? 'قابل للتفاوض حسب الخبرة' : 'يُحدد بعد المقابلة';
}

export function getSeedHealthcareFacilities(): HealthcareFacility[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'hc-seed-sanaa-hospital',
      ownerId: 'system',
      name: 'مستشفى الشفاء التخصصي',
      facilityType: 'hospital',
      governorate: 'أمانة العاصمة',
      district: 'حدة',
      address: 'صنعاء - شارع حدة، جوار جولة المصباحي',
      phone: '01442211',
      whatsapp: '777442211',
      description: 'مستشفى متكامل يضم أقسام الطوارئ على مدار الساعة، العناية المركزة، الجراحة، الباطنية، والأطفال مع كادر طبي معتمد.',
      specialties: ['باطنية', 'أطفال', 'قلب وأوعية', 'جراحة عامة', 'طوارئ'],
      services: [
        { id: 'svc-1', name: 'كشفية استشاري باطنية', specialty: 'باطنية', priceYer: 6000, durationMinutes: 25 },
        { id: 'svc-2', name: 'كشفية أخصائي أطفال وحديثي ولادة', specialty: 'أطفال', priceYer: 4500, durationMinutes: 20 },
        { id: 'svc-3', name: 'كشفية قلب + تخطيط وإيكو', specialty: 'قلب وأوعية', priceYer: 12000, durationMinutes: 35, preparationNotes: 'يفضل إحضار أي فحوصات أو أدوية قلبية سابقة.' },
        { id: 'svc-4', name: 'استشارة جراحة عامة ومناظير', specialty: 'جراحة عامة', priceYer: 6500, durationMinutes: 25 },
      ],
      doctors: [
        {
          id: 'doc-shifa-1',
          name: 'د. عبدالملك الأصبحي',
          title: 'استشاري',
          specialty: 'باطنية',
          consultationFeeYer: 6000,
          followUpFeeYer: 2500,
          remoteConsultationEnabled: true,
          remoteConsultationFeeYer: 4000,
          qualifications: 'البورد العربي في الأمراض الباطنية والسكري',
          experienceYears: 15,
          bio: 'خبرة واسعة في تشخيص وعلاج أمراض الجهاز الهضمي والسكري وضغط الدم.',
          availableDays: ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء'],
          availableSlots: ['morning', 'evening'],
          slotDurationMinutes: 20,
          maxPatientsPerSlot: 12,
          available: true,
        },
        {
          id: 'doc-shifa-2',
          name: 'د. أروى الشامي',
          title: 'أخصائي',
          specialty: 'أطفال',
          consultationFeeYer: 4500,
          followUpFeeYer: 2000,
          remoteConsultationEnabled: true,
          remoteConsultationFeeYer: 3500,
          qualifications: 'ماجستير طب الأطفال وحديثي الولادة — جامعة صنعاء',
          experienceYears: 9,
          bio: 'متخصصة في متابعة نمو الأطفال والتطعيمات وأمراض الصدر والحساسية.',
          availableDays: ['السبت', 'الأحد', 'الثلاثاء', 'الخميس'],
          availableSlots: ['morning', 'afternoon'],
          slotDurationMinutes: 20,
          maxPatientsPerSlot: 15,
          available: true,
        },
        {
          id: 'doc-shifa-3',
          name: 'د. طارق السقاف',
          title: 'استشاري',
          specialty: 'قلب وأوعية',
          consultationFeeYer: 8000,
          followUpFeeYer: 3500,
          remoteConsultationEnabled: true,
          remoteConsultationFeeYer: 5500,
          qualifications: 'زمالة أمراض القلب والقسطرة التشخيصية',
          experienceYears: 14,
          availableDays: ['الأحد', 'الاثنين', 'الأربعاء', 'الخميس'],
          availableSlots: ['afternoon', 'evening'],
          slotDurationMinutes: 25,
          maxPatientsPerSlot: 10,
          available: true,
        },
      ],
      consultationFeeYer: 4500,
      remoteConsultationEnabled: true,
      remoteConsultationFeeYer: 3500,
      workingHours: 'مفتوح 24 ساعة (طوارئ واستقبال)',
      emergency24h: true,
      verified: true,
      active: true,
      rating: 4.8,
      image: 'https://images.unsplash.com/photo-1586773860418-d37222d8fce3?auto=format&fit=crop&w=900&q=80',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'hc-seed-aden-dental',
      ownerId: 'system',
      name: 'مركز عدن لطب وتجميل الأسنان',
      facilityType: 'dental',
      governorate: 'عدن',
      district: 'المنصورة',
      address: 'عدن - المنصورة، شارع التسعين',
      phone: '02345678',
      whatsapp: '771345678',
      description: 'عيادات أسنان حديثة مجهزة بأحدث أجهزة التصوير الرقمي وتقويم وزراعة الأسنان وتبييض الليزر مع تعقيم كامل.',
      specialties: ['زراعة أسنان', 'تقويم أسنان', 'علاج عصب', 'تبييض وتجميل'],
      services: [
        { id: 'svc-1', name: 'فحص واستشارة أسنان مع أشعة', specialty: 'علاج عصب', priceYer: 3000, durationMinutes: 20 },
        { id: 'svc-2', name: 'تنظيف وإزالة جير وتلميع', specialty: 'تبييض وتجميل', priceYer: 8000, durationMinutes: 35 },
        { id: 'svc-3', name: 'حشوة تجميلية للسن', specialty: 'علاج عصب', priceYer: 12000, durationMinutes: 40 },
        { id: 'svc-4', name: 'معاينة زراعة أو تقويم أسنان', specialty: 'تقويم أسنان', priceYer: 5000, durationMinutes: 30 },
      ],
      doctors: [
        {
          id: 'doc-aden-1',
          name: 'د. مروان باوزير',
          title: 'استشاري',
          specialty: 'زراعة أسنان',
          consultationFeeYer: 5000,
          followUpFeeYer: 2000,
          remoteConsultationEnabled: true,
          remoteConsultationFeeYer: 3500,
          qualifications: 'زمالة زراعة وجراحة الفم والوجه والفكين',
          experienceYears: 12,
          availableDays: ['السبت', 'الأحد', 'الاثنين', 'الأربعاء'],
          availableSlots: ['morning', 'evening'],
          slotDurationMinutes: 30,
          maxPatientsPerSlot: 8,
          available: true,
        },
        {
          id: 'doc-aden-2',
          name: 'د. ريم العولقي',
          title: 'أخصائي',
          specialty: 'تقويم أسنان',
          consultationFeeYer: 3000,
          followUpFeeYer: 1500,
          remoteConsultationEnabled: true,
          remoteConsultationFeeYer: 2500,
          qualifications: 'ماجستير تقويم الأسنان والتجميل',
          experienceYears: 8,
          availableDays: ['السبت', 'الثلاثاء', 'الأربعاء', 'الخميس'],
          availableSlots: ['afternoon', 'evening'],
          slotDurationMinutes: 25,
          maxPatientsPerSlot: 10,
          available: true,
        },
      ],
      consultationFeeYer: 3000,
      remoteConsultationEnabled: true,
      remoteConsultationFeeYer: 2500,
      workingHours: '9:00 صباحاً - 9:00 مساءً',
      emergency24h: false,
      verified: true,
      active: true,
      rating: 4.9,
      image: 'https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=900&q=80',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'hc-seed-sanaa-lab',
      ownerId: 'system',
      name: 'مختبرات الدقة التشخيصية',
      facilityType: 'lab',
      governorate: 'أمانة العاصمة',
      district: 'السبعين',
      address: 'صنعاء - شارع الستين الجنوبي، قرب مستشفى السبعين',
      phone: '01511223',
      whatsapp: '770511223',
      description: 'فحوصات مخبرية دقيقة، تحاليل شاملة، هرمونات، فيتامينات، مع خدمة السحب المنزلي وإرسال النتائج عبر الواتساب.',
      specialties: ['تحاليل شاملة', 'هرمونات وفيتامينات', 'فحص ما قبل الزواج', 'سحب منزلي'],
      services: [
        { id: 'svc-1', name: 'تحليل دم شامل (CBC)', specialty: 'تحاليل شاملة', priceYer: 2500, durationMinutes: 15 },
        { id: 'svc-2', name: 'باقة الفحص الشامل والسكري والدهون', specialty: 'تحاليل شاملة', priceYer: 14000, durationMinutes: 20, preparationNotes: 'يتطلب صيام 8 - 10 ساعات قبل سحب العينة (يُسمح بالماء).' },
        { id: 'svc-3', name: 'سحب عينات منزلي', specialty: 'سحب منزلي', priceYer: 3500, durationMinutes: 30 },
      ],
      doctors: [
        {
          id: 'doc-lab-1',
          name: 'د. مازن الشرعبي',
          title: 'استشاري',
          specialty: 'تحاليل شاملة',
          consultationFeeYer: 2500,
          followUpFeeYer: 0,
          qualifications: 'دكتوراه المختبرات الطبية وأمراض الدم',
          experienceYears: 11,
          availableDays: ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'],
          availableSlots: ['morning', 'afternoon', 'evening'],
          slotDurationMinutes: 15,
          maxPatientsPerSlot: 20,
          available: true,
        },
      ],
      consultationFeeYer: 2500,
      workingHours: '7:30 صباحاً - 10:00 مساءً',
      emergency24h: false,
      verified: true,
      active: true,
      rating: 4.7,
      image: 'https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=900&q=80',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'hc-seed-taiz-clinic',
      ownerId: 'system',
      name: 'عيادات الأمل للنساء والأطفال',
      facilityType: 'clinic',
      governorate: 'تعز',
      district: 'المظفر',
      address: 'تعز - شارع جمال، عمارة الأمل الطبية',
      phone: '04223344',
      whatsapp: '772223344',
      description: 'متابعة الحمل، السونار الرباعي، عيادة الأطفال والتطعيمات، واستشارات التغذية بقيادة طبيبات متخصصات.',
      specialties: ['نساء وولادة', 'أطفال', 'سونار رباعي', 'تغذية علاجية'],
      services: [
        { id: 'svc-1', name: 'كشفية ومتابعة حمل', specialty: 'نساء وولادة', priceYer: 4000, durationMinutes: 25 },
        { id: 'svc-2', name: 'فحص سونار رباعي متقدم', specialty: 'سونار رباعي', priceYer: 6500, durationMinutes: 20 },
        { id: 'svc-3', name: 'كشفية عيادة الأطفال والتغذية', specialty: 'أطفال', priceYer: 3500, durationMinutes: 20 },
      ],
      doctors: [
        {
          id: 'doc-taiz-1',
          name: 'د. نادية المقطري',
          title: 'أخصائي',
          specialty: 'نساء وولادة',
          consultationFeeYer: 4000,
          followUpFeeYer: 2000,
          remoteConsultationEnabled: true,
          remoteConsultationFeeYer: 3000,
          qualifications: 'أخصائية أمراض النساء والتوليد والطب التناسلي',
          experienceYears: 10,
          availableDays: ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'],
          availableSlots: ['morning', 'afternoon'],
          slotDurationMinutes: 25,
          maxPatientsPerSlot: 12,
          available: true,
        },
        {
          id: 'doc-taiz-2',
          name: 'د. سمية العريقي',
          title: 'أخصائي',
          specialty: 'تغذية علاجية',
          consultationFeeYer: 3500,
          followUpFeeYer: 1500,
          remoteConsultationEnabled: true,
          remoteConsultationFeeYer: 2500,
          qualifications: 'ماجستير التغذية العلاجية وصحة الأم والطفل',
          experienceYears: 7,
          availableDays: ['الأحد', 'الثلاثاء', 'الخميس'],
          availableSlots: ['afternoon', 'evening'],
          slotDurationMinutes: 20,
          maxPatientsPerSlot: 10,
          available: true,
        },
      ],
      consultationFeeYer: 3500,
      remoteConsultationEnabled: true,
      remoteConsultationFeeYer: 2500,
      workingHours: '8:30 صباحاً - 8:30 مساءً',
      emergency24h: false,
      verified: true,
      active: true,
      rating: 4.8,
      image: 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=900&q=80',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'hc-seed-mukalla-physio',
      ownerId: 'system',
      name: 'مركز حضرموت للعلاج الطبيعي والتأهيل',
      facilityType: 'physiotherapy',
      governorate: 'حضرموت',
      district: 'المكلا',
      address: 'المكلا - فوه، حي المساكن، قرب المستشفى الجامعي',
      phone: '05311445',
      whatsapp: '775311445',
      description: 'برامج تأهيل ما بعد الإصابات والعمليات، علاج آلام الظهر والانزلاق الغضروفي، وجلسات علاج طبيعي منزلية.',
      specialties: ['علاج طبيعي', 'تأهيل إصابات رياضية', 'آلام العمود الفقري'],
      services: [
        { id: 'svc-1', name: 'جلسة تقييم وعلاج طبيعي', specialty: 'علاج طبيعي', priceYer: 6000, durationMinutes: 45 },
        { id: 'svc-2', name: 'باقة 6 جلسات تأهيل شاملة', specialty: 'تأهيل إصابات رياضية', priceYer: 30000, durationMinutes: 45 },
      ],
      doctors: [
        {
          id: 'doc-phys-1',
          name: 'د. سالم بن محفوظ',
          title: 'معالج',
          specialty: 'علاج طبيعي',
          consultationFeeYer: 6000,
          followUpFeeYer: 5000,
          qualifications: 'دكتوراه العلاج الطبيعي وتأهيل العمود الفقري',
          experienceYears: 9,
          availableDays: ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء'],
          availableSlots: ['morning', 'evening'],
          slotDurationMinutes: 45,
          maxPatientsPerSlot: 6,
          available: true,
        },
      ],
      consultationFeeYer: 6000,
      workingHours: '9:00 صباحاً - 8:00 مساءً',
      emergency24h: false,
      verified: true,
      active: true,
      rating: 4.7,
      image: 'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?auto=format&fit=crop&w=900&q=80',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'hc-seed-sanaa-pharmacy',
      ownerId: 'system',
      name: 'صيدليات الرعاية المتكاملة 24 ساعة',
      facilityType: 'pharmacy',
      governorate: 'أمانة العاصمة',
      district: 'معين',
      address: 'صنعاء - شارع هائل، تقاطع الرقاص',
      phone: '01600700',
      whatsapp: '777600700',
      description: 'أدوية أصلية، مستلزمات طبية منزلية، حليب وعناية أطفال، مع خدمة توصيل الوصفات الطبية طوال اليوم.',
      specialties: ['أدوية ووصفات', 'مستلزمات طبية', 'عناية بالبشرة', 'توصيل فوري'],
      services: [
        { id: 'svc-1', name: 'استشارة دوائية وتوفير وصفة', specialty: 'أدوية ووصفات', priceYer: 0, durationMinutes: 15 },
        { id: 'svc-2', name: 'قياس ضغط وسكر ومؤشرات حيوية', specialty: 'مستلزمات طبية', priceYer: 500, durationMinutes: 10 },
      ],
      doctors: [
        {
          id: 'doc-pharm-1',
          name: 'د. هيثم الوشلي',
          title: 'صيدلي سريري',
          specialty: 'أدوية ووصفات',
          consultationFeeYer: 0,
          followUpFeeYer: 0,
          remoteConsultationEnabled: true,
          remoteConsultationFeeYer: 1000,
          qualifications: 'بكالوريوس صيدلة سريرية ومراجعة التداخلات الدوائية',
          experienceYears: 8,
          availableDays: ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'],
          availableSlots: ['morning', 'afternoon', 'evening'],
          slotDurationMinutes: 15,
          maxPatientsPerSlot: 20,
          available: true,
        },
      ],
      consultationFeeYer: 0,
      remoteConsultationEnabled: true,
      remoteConsultationFeeYer: 1000,
      workingHours: 'مفتوح 24 ساعة يومياً',
      emergency24h: true,
      verified: true,
      active: true,
      rating: 4.9,
      image: 'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&w=900&q=80',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function getSeedJobListings(): JobListing[] {
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const inThreeDays = new Date(nowMs + 3 * 86_400_000).toISOString();
  const inTwoWeeks = new Date(nowMs + 14 * 86_400_000).toISOString();
  const inOneMonth = new Date(nowMs + 30 * 86_400_000).toISOString();

  return [
    {
      id: 'job-seed-pharmacist',
      posterId: 'system',
      companyName: 'صيدليات الرعاية المتكاملة',
      companyLogo: 'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&w=400&q=80',
      title: 'صيدلي/ـة مرخص لدوام مسائي',
      category: 'medical',
      workType: 'part_time',
      governorate: 'أمانة العاصمة',
      district: 'معين',
      salaryMinYer: 160000,
      salaryMaxYer: 240000,
      salaryNegotiable: true,
      description: 'مطلوب صيدلي/ـة بخبرة في صرف الوصفات الطبية وإرشاد المرضى وإدارة مخزون الأدوية بنظام النقاط والباركود.',
      requirements: ['بكالوريوس صيدلة', 'ترخيص مزاولة مهنة ساري', 'خبرة لا تقل عن سنة', 'إجادة الحاسوب'],
      experienceRequired: 'سنة إلى سنتين',
      educationLevel: 'بكالوريوس صيدلة',
      contactPhone: '777600700',
      contactEmail: 'jobs@kanz-care.example',
      deadline: inTwoWeeks.slice(0, 10),
      durationDays: 14,
      expiresAt: inTwoWeeks,
      featured: true,
      approvalStatus: 'approved',
      paymentStatus: 'free',
      feeYer: 0,
      featuredFeeYer: 0,
      totalFeeYer: 0,
      verified: true,
      status: 'open',
      applicantsCount: 4,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'job-seed-nurse',
      posterId: 'system',
      companyName: 'مستشفى الشفاء التخصصي',
      companyLogo: 'https://images.unsplash.com/photo-1586773860418-d37222d8fce3?auto=format&fit=crop&w=400&q=80',
      title: 'ممرض/ـة عناية وطوارئ',
      category: 'medical',
      workType: 'full_time',
      governorate: 'أمانة العاصمة',
      district: 'حدة',
      salaryMinYer: 180000,
      salaryMaxYer: 260000,
      salaryNegotiable: true,
      description: 'فرصة عمل في قسم الطوارئ والعناية المركزة بنظام نوبات مرنة مع بيئة عمل احترافية وحوافز شهرية.',
      requirements: ['دبلوم أو بكالوريوس تمريض', 'خبرة عملية سنة في الطوارئ أو العناية', 'تحمل ضغط العمل'],
      experienceRequired: 'سنة على الأقل',
      educationLevel: 'دبلوم / بكالوريوس تمريض',
      contactPhone: '777442211',
      deadline: inOneMonth.slice(0, 10),
      durationDays: 30,
      expiresAt: inOneMonth,
      featured: false,
      approvalStatus: 'approved',
      paymentStatus: 'free',
      feeYer: 0,
      featuredFeeYer: 0,
      totalFeeYer: 0,
      verified: true,
      status: 'open',
      applicantsCount: 7,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'job-seed-frontend',
      posterId: 'system',
      companyName: 'استوديو مدار للحلول الرقمية',
      companyLogo: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=400&q=80',
      title: 'مطور واجهات React / TypeScript',
      category: 'tech',
      workType: 'remote',
      governorate: 'عدن',
      district: 'كريتر',
      salaryMinYer: 300000,
      salaryMaxYer: 550000,
      salaryNegotiable: true,
      description: 'نبحث عن مطور واجهات مبدع لبناء تطبيقات تجارة إلكترونية عربية متجاوبة وسريعة الأداء مع فريق عمل عن بُعد.',
      requirements: ['إجادة React و TypeScript و Tailwind', 'فهم جيد لتصميم RTL والهواتف', 'معرض أعمال سابق'],
      experienceRequired: '2 - 4 سنوات',
      educationLevel: 'بكالوريوس علوم حاسوب أو خبرة مكافئة',
      contactEmail: 'careers@madar-tech.example',
      deadline: inOneMonth.slice(0, 10),
      durationDays: 30,
      expiresAt: inOneMonth,
      featured: true,
      approvalStatus: 'approved',
      paymentStatus: 'free',
      feeYer: 0,
      featuredFeeYer: 0,
      totalFeeYer: 0,
      verified: true,
      status: 'open',
      applicantsCount: 9,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'job-seed-accountant',
      posterId: 'system',
      companyName: 'مجموعة اليمن التجارية',
      companyLogo: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=400&q=80',
      title: 'محاسب مالي ومراجعة فواتير',
      category: 'accounting',
      workType: 'full_time',
      governorate: 'تعز',
      district: 'المظفر',
      salaryMinYer: 200000,
      salaryMaxYer: 300000,
      salaryNegotiable: false,
      description: 'مسؤولية مطابقة المبيعات اليومية، متابعة الذمم، وإعداد التقارير المالية الشهرية عبر الأنظمة المحاسبية.',
      requirements: ['بكالوريوس محاسبة', 'خبرة سنتين في أنظمة نقاط البيع أو ERP', 'دقة عالية في الإدخال'],
      experienceRequired: 'سنتان',
      educationLevel: 'بكالوريوس محاسبة',
      contactPhone: '772551100',
      deadline: inThreeDays.slice(0, 10),
      durationDays: 14,
      expiresAt: inThreeDays,
      featured: false,
      approvalStatus: 'approved',
      paymentStatus: 'free',
      feeYer: 0,
      featuredFeeYer: 0,
      totalFeeYer: 0,
      verified: true,
      status: 'open',
      applicantsCount: 5,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'job-seed-driver',
      posterId: 'system',
      companyName: 'أسطول كنز للتوصيل السريع',
      companyLogo: 'https://images.unsplash.com/photo-1566576912321-d58ddd7a6088?auto=format&fit=crop&w=400&q=80',
      title: 'كابتن توصيل طلبات (دراجة / سيارة)',
      category: 'delivery',
      workType: 'contract',
      governorate: 'أمانة العاصمة',
      district: 'جميع المديريات',
      salaryMinYer: 150000,
      salaryMaxYer: 320000,
      salaryNegotiable: true,
      description: 'دخل يومي مجزٍ وحوافز أسبوعية لتوصيل طلبات المتاجر والمطاعم والصيدليات مع مرونة كاملة في أوقات العمل.',
      requirements: ['رخصة قيادة سارية', 'معرفة جيدة بأحياء المدينة', 'هاتف ذكي واتصال إنترنت'],
      experienceRequired: 'سنة قيادة',
      educationLevel: 'ثانوية عامة',
      contactPhone: '777100200',
      deadline: inOneMonth.slice(0, 10),
      durationDays: 30,
      expiresAt: inOneMonth,
      featured: false,
      approvalStatus: 'approved',
      paymentStatus: 'free',
      feeYer: 0,
      featuredFeeYer: 0,
      totalFeeYer: 0,
      verified: true,
      status: 'open',
      applicantsCount: 12,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'job-seed-ac-tech',
      posterId: 'system',
      companyName: 'مركز الحذيفي للطاقة والتكييف',
      companyLogo: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=400&q=80',
      title: 'فني صيانة مكيفات وطاقة شمسية',
      category: 'engineering',
      workType: 'full_time',
      governorate: 'حضرموت',
      district: 'المكلا',
      salaryMinYer: 180000,
      salaryMaxYer: 280000,
      salaryNegotiable: true,
      description: 'تركيب وصيانة وحدات التكييف السبليت ومنظومات الطاقة الشمسية للمنازل والشركات داخل المدينة وضواحيها.',
      requirements: ['خبرة عملية في التكييف والكهرباء', 'الالتزام بالمواعيد وسلامة العمل'],
      experienceRequired: 'سنة إلى 3 سنوات',
      educationLevel: 'دبلوم فني أو خبرة عملية',
      contactPhone: '775889900',
      deadline: inTwoWeeks.slice(0, 10),
      durationDays: 14,
      expiresAt: inTwoWeeks,
      featured: false,
      approvalStatus: 'approved',
      paymentStatus: 'free',
      feeYer: 0,
      featuredFeeYer: 0,
      totalFeeYer: 0,
      verified: true,
      status: 'open',
      applicantsCount: 3,
      createdAt: now,
      updatedAt: now,
    },
  ];
}
