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

export interface HealthcareServiceItem {
  id: string;
  name: string;
  priceYer?: number | null;
  durationMinutes?: number | null;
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
  consultationFeeYer: number;
  workingHours: string;
  emergency24h: boolean;
  verified: boolean;
  active: boolean;
  rating: number;
  image?: string;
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
  appointmentDate: string;
  timeSlot: AppointmentTimeSlot;
  notes?: string;
  feeYer: number;
  status: AppointmentStatus;
  createdAt: string;
  updatedAt: string;
}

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
  contactPhone?: string;
  contactEmail?: string;
  deadline?: string;
  verified: boolean;
  status: JobStatus;
  applicantsCount: number;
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
        workingHours: string;
        emergency24h: boolean;
        image: string;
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

  const rawServices = Array.isArray(raw.services) ? raw.services : splitCommaLines(raw.services, 12);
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
        return {
          id: cleanText(obj.id, 40) || `svc-${idx + 1}`,
          name: svcName,
          priceYer: Number.isFinite(priceNum) && priceNum >= 0 ? Math.round(priceNum) : null,
          durationMinutes: Number.isFinite(durNum) && durNum > 0 ? Math.min(240, Math.round(durNum)) : 30,
        };
      }
      return null;
    })
    .filter((x): x is HealthcareServiceItem => x !== null)
    .slice(0, 15);

  const feeRaw = Number(raw.consultationFeeYer);
  const consultationFeeYer = Number.isFinite(feeRaw) && feeRaw >= 0 ? Math.round(feeRaw) : 0;
  const workingHours = cleanText(raw.workingHours, 90) || '8:30 صباحاً - 9:30 مساءً';
  const emergency24h = Boolean(raw.emergency24h);
  const image = normalizeSafeUrl(raw.image);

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
      workingHours,
      emergency24h,
      image,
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
        appointmentDate: string;
        timeSlot: AppointmentTimeSlot;
        notes: string;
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

  const specialty = cleanText(raw.specialty, 80) || 'طب عام';
  const serviceName = cleanText(raw.serviceName, 100) || 'كشفية استشارية';
  const appointmentDate = cleanText(raw.appointmentDate, 20);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) {
    return { ok: false, error: 'يرجى اختيار تاريخ صحيح للموعد.' };
  }

  const rawSlot = String(raw.timeSlot || 'morning');
  const timeSlot: AppointmentTimeSlot = APPOINTMENT_SLOTS.has(rawSlot)
    ? (rawSlot as AppointmentTimeSlot)
    : 'morning';

  const notes = cleanText(raw.notes, 400);

  return {
    ok: true,
    data: {
      facilityId,
      patientName,
      patientPhone,
      patientAge,
      specialty,
      serviceName,
      appointmentDate,
      timeSlot,
      notes,
    },
  };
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

  const description = cleanText(raw.description, 1200);
  if (description.length < 10) {
    return { ok: false, error: 'يرجى كتابة وصف واضح للمهام والمسؤوليات الوظيفية.' };
  }

  const requirements = splitCommaLines(raw.requirements, 12);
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
      contactPhone,
      contactEmail,
      deadline,
    },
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
      specialties: ['طوارئ', 'باطنية', 'أطفال', 'جراحة عامة', 'قلب وأوعية'],
      services: [
        { id: 'svc-1', name: 'كشفية أخصائي باطنية', priceYer: 5000, durationMinutes: 25 },
        { id: 'svc-2', name: 'كشفية أطفال وحديثي ولادة', priceYer: 4500, durationMinutes: 20 },
        { id: 'svc-3', name: 'تخطيط قلب وإيكو', priceYer: 12000, durationMinutes: 35 },
      ],
      consultationFeeYer: 5000,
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
        { id: 'svc-1', name: 'فحص واستشارة أسنان', priceYer: 3000, durationMinutes: 20 },
        { id: 'svc-2', name: 'تنظيف وإزالة جير وتلميع', priceYer: 8000, durationMinutes: 35 },
        { id: 'svc-3', name: 'حشوة تجميلية للسن', priceYer: 12000, durationMinutes: 40 },
      ],
      consultationFeeYer: 3000,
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
        { id: 'svc-1', name: 'تحليل دم شامل (CBC)', priceYer: 2500, durationMinutes: 15 },
        { id: 'svc-2', name: 'باقة الفحص الشامل والسكري', priceYer: 14000, durationMinutes: 20 },
        { id: 'svc-3', name: 'سحب عينات منزلي', priceYer: 3500, durationMinutes: 30 },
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
        { id: 'svc-1', name: 'كشفية ومتابعة حمل', priceYer: 4000, durationMinutes: 25 },
        { id: 'svc-2', name: 'فحص سونار متقدم', priceYer: 6500, durationMinutes: 20 },
      ],
      consultationFeeYer: 4000,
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
        { id: 'svc-1', name: 'جلسة تقييم وعلاج طبيعي', priceYer: 6000, durationMinutes: 45 },
        { id: 'svc-2', name: 'باقة 6 جلسات تأهيل', priceYer: 30000, durationMinutes: 45 },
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
        { id: 'svc-1', name: 'استشارة دوائية وتوفير وصفة', priceYer: 0, durationMinutes: 15 },
        { id: 'svc-2', name: 'قياس ضغط وسكر', priceYer: 500, durationMinutes: 10 },
      ],
      consultationFeeYer: 0,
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
  const now = new Date().toISOString();
  const inTwoWeeks = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
  const inOneMonth = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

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
      contactPhone: '777600700',
      contactEmail: 'jobs@kanz-care.example',
      deadline: inTwoWeeks,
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
      contactPhone: '777442211',
      deadline: inOneMonth,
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
      contactEmail: 'careers@madar-tech.example',
      deadline: inOneMonth,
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
      contactPhone: '772551100',
      deadline: inTwoWeeks,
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
      contactPhone: '777100200',
      deadline: inOneMonth,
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
      contactPhone: '775889900',
      deadline: inTwoWeeks,
      verified: true,
      status: 'open',
      applicantsCount: 3,
      createdAt: now,
      updatedAt: now,
    },
  ];
}
