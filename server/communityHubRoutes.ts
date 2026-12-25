import type express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db as sqlDb, isSqlConfigured } from '../src/db/index';
import {
  healthcareAppointments,
  healthcareFacilities,
  jobApplications,
  jobListings,
} from '../src/db/schema';
import type { PlatformUser, UserRole } from '../src/types/platform';
import {
  DEFAULT_JOBS_SECTION_CONFIG,
  cleanText,
  computeJobExpiryIso,
  computeJobFeeSummary,
  computeSlotAvailability,
  enrichJobWithLifecycle,
  generateBookingCode,
  getSeedHealthcareFacilities,
  getSeedJobListings,
  normalizeJobsSectionConfig,
  resolveConsultationFeeYer,
  validateAppointmentInput,
  validateAppointmentMessageInput,
  validateAppointmentScheduleUpdate,
  validateConsultationCompletionInput,
  validateDoctorInput,
  validateFacilityInput,
  validateJobApplicationInput,
  validateJobInput,
  validateJobsConfigInput,
  type AppointmentAttachment,
  type AppointmentMessage,
  type AppointmentStatus,
  type AppointmentTimeSlot,
  type ConsultationType,
  type HealthcareAppointment,
  type HealthcareDoctor,
  type HealthcareFacility,
  type HealthcareFacilityType,
  type JobApplication,
  type JobApplicationStatus,
  type JobApprovalStatus,
  type JobCategory,
  type JobListing,
  type JobPaymentMethod,
  type JobPaymentStatus,
  type JobStatus,
  type JobWorkType,
  type JobsSectionConfig,
} from '../src/utils/communityHubEngine';
import { normalizeGeoCoords } from '../src/utils/geoLocationEngine';

export interface ManageDoctorAccountParams {
  existingUserId?: string;
  doctorId: string;
  facilityId: string;
  facilityName: string;
  name: string;
  title: string;
  specialty: string;
  createPortalAccount: boolean;
  phone?: string;
  username?: string;
  password?: string;
  portalAccountActive?: boolean;
}

export interface CommunityHubRouteDeps {
  app: express.Express;
  mediaDir?: string;
  requireActiveActor: (req: express.Request, res: express.Response) => PlatformUser | null;
  getOptionalActor?: (req: express.Request) => PlatformUser | null;
  manageDoctorUserAccount?: (
    params: ManageDoctorAccountParams
  ) => Promise<
    | {
        ok: true;
        userId: string;
        loginPhone: string;
        loginUsername: string;
        portalAccountActive: boolean;
      }
    | { ok: false; error: string }
  >;
  deleteDoctorUserAccount?: (userId: string) => Promise<void>;
  getJobsConfig?: () => JobsSectionConfig;
  saveJobsConfig?: (next: JobsSectionConfig) => void;
  getUserJobsQuota?: (userId: string) => {
    publishedCount: number;
    freeAdConsumedAt?: string;
  };
  markUserJobPublished?: (params: {
    userId: string;
    publishedCount: number;
    consumedFreeSlot: boolean;
    nowIso: string;
  }) => Promise<void> | void;
  chargeJobPostingFee?: (params: {
    userId: string;
    amountYer: number;
    referenceCode: string;
    note: string;
  }) => Promise<{ ok: true; newBalance: number } | { ok: false; error: string }>;
  appendAudit?: (
    actorName: string,
    actorRole: UserRole,
    action: string,
    target: string,
    severity?: 'info' | 'warning' | 'critical'
  ) => void;
  dispatchNotification?: (params: {
    userId: string;
    type: string;
    title: string;
    body: string;
    section?: string;
  }) => void;
}

const ADMIN_ROLES = new Set<string>(['admin', 'staff']);
const VALID_APPT_STATUS = new Set<string>(['pending', 'confirmed', 'completed', 'cancelled']);
const VALID_JOB_STATUS = new Set<string>(['open', 'paused', 'closed']);
const VALID_JOB_APPROVAL = new Set<string>(['pending_review', 'approved', 'rejected']);
const VALID_JOB_PAYMENT = new Set<string>(['free', 'paid_wallet', 'pending_transfer', 'verified']);
const VALID_APP_STATUS = new Set<string>(['submitted', 'shortlisted', 'accepted', 'rejected']);

const STORE_FILE = path.resolve(process.cwd(), 'data', 'community-hub-store.json');

interface FacilityGeoMeta {
  lat?: number;
  lng?: number;
  locationLabel?: string;
  remoteConsultationEnabled?: boolean;
  remoteConsultationFeeYer?: number | null;
}

interface JobLifecycleMeta {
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
  experienceRequired?: string;
  educationLevel?: string;
  viewsCount?: number;
}

interface AppointmentClinicalMeta {
  consultationType?: ConsultationType;
  doctorId?: string;
  doctorName?: string;
  doctorUserId?: string;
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
  paymentStatus?: 'waived' | 'pending_payment' | 'paid';
  paymentReference?: string;
  paymentConfirmedBy?: string;
  paidAt?: string;
}

interface PersistedCommunityStore {
  facilities?: HealthcareFacility[];
  appointments?: HealthcareAppointment[];
  jobs?: JobListing[];
  jobApps?: JobApplication[];
  jobsConfig?: JobsSectionConfig;
  facilitiesGeo?: Record<string, FacilityGeoMeta>;
  facilityDoctors?: Record<string, HealthcareDoctor[]>;
  appointmentMeta?: Record<string, AppointmentClinicalMeta>;
  jobsMeta?: Record<string, JobLifecycleMeta>;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

let tablesReadyPromise: Promise<void> | null = null;
let loadedFromDisk = false;

const SEED_DOCTORS_BY_FACILITY: Record<string, HealthcareDoctor[]> = Object.fromEntries(
  getSeedHealthcareFacilities().map((f) => [f.id, f.doctors || []])
);

export async function purgeExpiredJobs(nowMs = Date.now()): Promise<number> {
  loadStoreFromDiskOnce();
  await ensureCommunityTablesAndSeed();

  let deletedCount = 0;
  if (isSqlConfigured()) {
    const rows = (await sqlDb.select().from(jobListings)).map(mapJobRow);
    const expiredIds = rows
      .filter((j) => {
        const enriched = enrichJobWithLifecycle(j, nowMs);
        return enriched.isExpired;
      })
      .map((j) => j.id);
    if (expiredIds.length > 0) {
      await sqlDb.delete(jobApplications).where(inArray(jobApplications.jobId, expiredIds));
      await sqlDb.delete(jobListings).where(inArray(jobListings.id, expiredIds));
      for (const id of expiredIds) {
        delete jobsMetaOverlay[id];
      }
      deletedCount = expiredIds.length;
    }
  } else {
    const expiredIds = new Set<string>();
    const kept: JobListing[] = [];
    for (const j of memoryJobs) {
      const enriched = enrichJobWithLifecycle(applyJobMetaOverlay(j), nowMs);
      if (enriched.isExpired) {
        expiredIds.add(j.id);
      } else {
        kept.push(j);
      }
    }
    if (expiredIds.size > 0) {
      memoryJobs = kept;
      memoryJobApps = memoryJobApps.filter((a) => !expiredIds.has(a.jobId));
      for (const id of expiredIds) {
        delete jobsMetaOverlay[id];
      }
      deletedCount = expiredIds.size;
    }
  }

  if (deletedCount > 0) {
    persistStoreToDisk();
  }
  return deletedCount;
}

// In-memory store backed by data/community-hub-store.json when PostgreSQL is not configured
let memoryFacilities: HealthcareFacility[] = getSeedHealthcareFacilities();
let memoryAppointments: HealthcareAppointment[] = [];
let memoryJobs: JobListing[] = getSeedJobListings();
let memoryJobApps: JobApplication[] = [];
let fallbackJobsConfig: JobsSectionConfig = { ...DEFAULT_JOBS_SECTION_CONFIG };
const facilitiesGeoOverlay: Record<string, FacilityGeoMeta> = {};
const facilityDoctorsOverlay: Record<string, HealthcareDoctor[]> = {};
const appointmentMetaOverlay: Record<string, AppointmentClinicalMeta> = {};
const jobsMetaOverlay: Record<string, JobLifecycleMeta> = {};

function loadStoreFromDiskOnce(): void {
  if (loadedFromDisk) return;
  loadedFromDisk = true;
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) as PersistedCommunityStore;
    if (!isSqlConfigured()) {
      if (Array.isArray(raw.facilities) && raw.facilities.length > 0) {
        memoryFacilities = raw.facilities;
      }
      if (Array.isArray(raw.appointments)) {
        memoryAppointments = raw.appointments;
      }
      if (Array.isArray(raw.jobs) && raw.jobs.length > 0) {
        memoryJobs = raw.jobs;
      }
      if (Array.isArray(raw.jobApps)) {
        memoryJobApps = raw.jobApps;
      }
    }
    if (raw.jobsConfig) {
      fallbackJobsConfig = normalizeJobsSectionConfig(raw.jobsConfig);
    }
    if (raw.facilitiesGeo && typeof raw.facilitiesGeo === 'object') {
      Object.assign(facilitiesGeoOverlay, raw.facilitiesGeo);
    }
    if (raw.facilityDoctors && typeof raw.facilityDoctors === 'object') {
      Object.assign(facilityDoctorsOverlay, raw.facilityDoctors);
    }
    if (raw.appointmentMeta && typeof raw.appointmentMeta === 'object') {
      Object.assign(appointmentMetaOverlay, raw.appointmentMeta);
    }
    if (raw.jobsMeta && typeof raw.jobsMeta === 'object') {
      Object.assign(jobsMetaOverlay, raw.jobsMeta);
    }
  } catch {
    // Ignore corrupt disk cache and keep clean defaults
  }
}

function persistStoreToDisk(): void {
  try {
    const dir = path.dirname(STORE_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const payload: PersistedCommunityStore = {
      ...(isSqlConfigured()
        ? {}
        : {
            facilities: memoryFacilities,
            appointments: memoryAppointments,
            jobs: memoryJobs,
            jobApps: memoryJobApps,
          }),
      jobsConfig: fallbackJobsConfig,
      facilitiesGeo: facilitiesGeoOverlay,
      facilityDoctors: facilityDoctorsOverlay,
      appointmentMeta: appointmentMetaOverlay,
      jobsMeta: jobsMetaOverlay,
    };
    const tmp = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload), 'utf8');
    fs.renameSync(tmp, STORE_FILE);
  } catch {
    // Ignore disk persistence errors in restricted test sandboxes
  }
}

function applyFacilityGeoOverlay(f: HealthcareFacility): HealthcareFacility {
  const geo = facilitiesGeoOverlay[f.id];
  const overlayDoctors = facilityDoctorsOverlay[f.id];
  const doctors = Array.isArray(overlayDoctors)
    ? overlayDoctors
    : Array.isArray(f.doctors) && f.doctors.length > 0
      ? f.doctors
      : SEED_DOCTORS_BY_FACILITY[f.id] || [];
  return {
    ...f,
    doctors,
    ...(geo?.remoteConsultationEnabled !== undefined
      ? { remoteConsultationEnabled: geo.remoteConsultationEnabled }
      : {}),
    ...(geo?.remoteConsultationFeeYer !== undefined
      ? { remoteConsultationFeeYer: geo.remoteConsultationFeeYer }
      : {}),
    ...(geo && typeof f.lat !== 'number' && geo.lat !== undefined ? { lat: geo.lat } : {}),
    ...(geo && typeof f.lng !== 'number' && geo.lng !== undefined ? { lng: geo.lng } : {}),
    ...(geo && !f.locationLabel && geo.locationLabel ? { locationLabel: geo.locationLabel } : {}),
  };
}

function applyAppointmentOverlay(a: HealthcareAppointment): HealthcareAppointment {
  const meta = appointmentMetaOverlay[a.id];
  const defaultPaymentStatus: 'waived' | 'pending_payment' | 'paid' =
    (a.feeYer || 0) <= 0 ? 'waived' : a.status === 'confirmed' || a.status === 'completed' ? 'paid' : 'pending_payment';
  if (!meta) {
    return {
      ...a,
      consultationType: a.consultationType || 'in_person',
      paymentStatus: a.paymentStatus || defaultPaymentStatus,
      attachments: Array.isArray(a.attachments) ? a.attachments : [],
      messages: Array.isArray(a.messages) ? a.messages : [],
    };
  }
  return {
    ...a,
    consultationType: meta.consultationType || a.consultationType || 'in_person',
    doctorId: meta.doctorId ?? a.doctorId,
    doctorName: meta.doctorName ?? a.doctorName,
    doctorUserId: meta.doctorUserId ?? a.doctorUserId,
    scheduledTime: meta.scheduledTime ?? a.scheduledTime,
    queueNumber: meta.queueNumber !== undefined ? meta.queueNumber : a.queueNumber,
    roomLabel: meta.roomLabel ?? a.roomLabel,
    facilityNotes: meta.facilityNotes ?? a.facilityNotes,
    diagnosisSummary: meta.diagnosisSummary ?? a.diagnosisSummary,
    prescriptionNotes: meta.prescriptionNotes ?? a.prescriptionNotes,
    completedAt: meta.completedAt ?? a.completedAt,
    lastCallStatus: meta.lastCallStatus ?? a.lastCallStatus,
    lastCallAt: meta.lastCallAt ?? a.lastCallAt,
    paymentStatus: meta.paymentStatus ?? a.paymentStatus ?? defaultPaymentStatus,
    paymentReference: meta.paymentReference ?? a.paymentReference,
    paymentConfirmedBy: meta.paymentConfirmedBy ?? a.paymentConfirmedBy,
    paidAt: meta.paidAt ?? a.paidAt,
    attachments: Array.isArray(meta.attachments)
      ? meta.attachments
      : Array.isArray(a.attachments)
        ? a.attachments
        : [],
    messages: Array.isArray(meta.messages)
      ? meta.messages
      : Array.isArray(a.messages)
        ? a.messages
        : [],
  };
}

function applyJobMetaOverlay(j: JobListing): JobListing {
  const meta = jobsMetaOverlay[j.id];
  const merged: JobListing = meta
    ? {
        ...j,
        durationDays: j.durationDays ?? meta.durationDays,
        expiresAt: j.expiresAt ?? meta.expiresAt,
        featured: j.featured ?? meta.featured,
        approvalStatus: j.approvalStatus ?? meta.approvalStatus,
        feeYer: j.feeYer ?? meta.feeYer,
        featuredFeeYer: j.featuredFeeYer ?? meta.featuredFeeYer,
        totalFeeYer: j.totalFeeYer ?? meta.totalFeeYer,
        paymentStatus: j.paymentStatus ?? meta.paymentStatus,
        paymentMethod: j.paymentMethod ?? meta.paymentMethod,
        paymentRef: j.paymentRef ?? meta.paymentRef,
        adminNote: j.adminNote ?? meta.adminNote,
        experienceRequired: j.experienceRequired ?? meta.experienceRequired,
        educationLevel: j.educationLevel ?? meta.educationLevel,
        viewsCount: j.viewsCount ?? meta.viewsCount,
      }
    : j;
  return enrichJobWithLifecycle(merged);
}

function saveJobMeta(j: JobListing): void {
  jobsMetaOverlay[j.id] = {
    durationDays: j.durationDays,
    expiresAt: j.expiresAt,
    featured: j.featured,
    approvalStatus: j.approvalStatus,
    feeYer: j.feeYer,
    featuredFeeYer: j.featuredFeeYer,
    totalFeeYer: j.totalFeeYer,
    paymentStatus: j.paymentStatus,
    paymentMethod: j.paymentMethod,
    paymentRef: j.paymentRef,
    adminNote: j.adminNote,
    experienceRequired: j.experienceRequired,
    educationLevel: j.educationLevel,
    viewsCount: j.viewsCount,
  };
}

async function ensureCommunityTablesAndSeed(): Promise<void> {
  loadStoreFromDiskOnce();
  if (!isSqlConfigured()) return;
  if (!tablesReadyPromise) {
    tablesReadyPromise = (async () => {
      const existingFac = await sqlDb
        .select({ id: healthcareFacilities.id })
        .from(healthcareFacilities)
        .limit(1);
      if (existingFac.length === 0) {
        const seedFacs = getSeedHealthcareFacilities();
        await sqlDb
          .insert(healthcareFacilities)
          .values(
            seedFacs.map((f) => ({
              id: f.id,
              ownerId: f.ownerId,
              name: f.name,
              facilityType: f.facilityType,
              governorate: f.governorate,
              district: f.district,
              address: f.address,
              phone: f.phone,
              whatsapp: f.whatsapp || null,
              description: f.description,
              specialties: f.specialties,
              services: f.services,
              consultationFeeYer: f.consultationFeeYer,
              workingHours: f.workingHours,
              emergency24h: f.emergency24h,
              verified: f.verified,
              active: f.active,
              rating: f.rating,
              image: f.image || null,
              createdAt: f.createdAt,
              updatedAt: f.updatedAt,
            }))
          )
          .onConflictDoNothing();
      }

      const existingJobs = await sqlDb
        .select({ id: jobListings.id })
        .from(jobListings)
        .limit(1);
      if (existingJobs.length === 0) {
        const seedJobs = getSeedJobListings();
        seedJobs.forEach((j) => saveJobMeta(j));
        await sqlDb
          .insert(jobListings)
          .values(
            seedJobs.map((j) => ({
              id: j.id,
              posterId: j.posterId,
              companyName: j.companyName,
              companyLogo: j.companyLogo || null,
              title: j.title,
              category: j.category,
              workType: j.workType,
              governorate: j.governorate,
              district: j.district || null,
              salaryMinYer: j.salaryMinYer ?? null,
              salaryMaxYer: j.salaryMaxYer ?? null,
              salaryNegotiable: j.salaryNegotiable,
              description: j.description,
              requirements: j.requirements,
              contactPhone: j.contactPhone || null,
              contactEmail: j.contactEmail || null,
              deadline: j.deadline || null,
              verified: j.verified,
              status: j.status,
              applicantsCount: j.applicantsCount,
              createdAt: j.createdAt,
              updatedAt: j.updatedAt,
            }))
          )
          .onConflictDoNothing();
        persistStoreToDisk();
      }
    })().catch((err) => {
      tablesReadyPromise = null;
      throw err;
    });
  }
  await tablesReadyPromise;
}

function mapFacilityRow(row: typeof healthcareFacilities.$inferSelect): HealthcareFacility {
  return applyFacilityGeoOverlay({
    id: row.id,
    ownerId: row.ownerId,
    name: row.name,
    facilityType: row.facilityType as HealthcareFacilityType,
    governorate: row.governorate,
    district: row.district,
    address: row.address,
    phone: row.phone,
    whatsapp: row.whatsapp || undefined,
    description: row.description,
    specialties: Array.isArray(row.specialties) ? row.specialties : [],
    services: Array.isArray(row.services) ? row.services : [],
    consultationFeeYer: row.consultationFeeYer,
    workingHours: row.workingHours,
    emergency24h: row.emergency24h,
    verified: row.verified,
    active: row.active,
    rating: row.rating,
    image: row.image || undefined,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

function mapAppointmentRow(row: typeof healthcareAppointments.$inferSelect): HealthcareAppointment {
  return applyAppointmentOverlay({
    id: row.id,
    bookingCode: row.bookingCode,
    facilityId: row.facilityId,
    facilityName: row.facilityName,
    userId: row.userId,
    patientName: row.patientName,
    patientPhone: row.patientPhone,
    patientAge: row.patientAge ?? null,
    specialty: row.specialty,
    serviceName: row.serviceName,
    appointmentDate: row.appointmentDate,
    timeSlot: row.timeSlot as AppointmentTimeSlot,
    notes: row.notes || undefined,
    feeYer: row.feeYer,
    status: row.status as AppointmentStatus,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

function mapJobRow(row: typeof jobListings.$inferSelect): JobListing {
  return applyJobMetaOverlay({
    id: row.id,
    posterId: row.posterId,
    companyName: row.companyName,
    companyLogo: row.companyLogo || undefined,
    title: row.title,
    category: row.category as JobCategory,
    workType: row.workType as JobWorkType,
    governorate: row.governorate,
    district: row.district || undefined,
    salaryMinYer: row.salaryMinYer ?? null,
    salaryMaxYer: row.salaryMaxYer ?? null,
    salaryNegotiable: row.salaryNegotiable,
    description: row.description,
    requirements: Array.isArray(row.requirements) ? row.requirements : [],
    contactPhone: row.contactPhone || undefined,
    contactEmail: row.contactEmail || undefined,
    deadline: row.deadline || undefined,
    verified: row.verified,
    status: row.status as JobStatus,
    applicantsCount: row.applicantsCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

function mapJobAppRow(row: typeof jobApplications.$inferSelect): JobApplication {
  return {
    id: row.id,
    jobId: row.jobId,
    jobTitle: row.jobTitle,
    companyName: row.companyName,
    applicantUserId: row.applicantUserId,
    fullName: row.fullName,
    phone: row.phone,
    email: row.email || undefined,
    city: row.city,
    experienceYears: row.experienceYears,
    coverMessage: row.coverMessage,
    resumeUrl: row.resumeUrl || undefined,
    status: row.status as JobApplicationStatus,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function canUserAccessTelehealthRoom(
  actor: PlatformUser,
  appointmentId: string
): Promise<{ allowed: true; role: 'patient' | 'doctor' | 'facility' | 'admin' } | { allowed: false }> {
  await ensureCommunityTablesAndSeed();
  let existing: HealthcareAppointment | null = null;
  let facilityOwnerId = '';
  let facilityDoctors: HealthcareDoctor[] = [];
  if (isSqlConfigured()) {
    const rows = await sqlDb
      .select()
      .from(healthcareAppointments)
      .where(eq(healthcareAppointments.id, appointmentId))
      .limit(1);
    existing = rows[0] ? mapAppointmentRow(rows[0]) : null;
    if (existing) {
      const fRows = await sqlDb
        .select()
        .from(healthcareFacilities)
        .where(eq(healthcareFacilities.id, existing.facilityId))
        .limit(1);
      if (fRows[0]) {
        const fac = mapFacilityRow(fRows[0]);
        facilityOwnerId = fac.ownerId;
        facilityDoctors = fac.doctors || [];
      }
    }
  } else {
    const found = memoryAppointments.find((a) => a.id === appointmentId) || null;
    existing = found ? applyAppointmentOverlay(found) : null;
    if (existing) {
      const fac = memoryFacilities.find((f) => f.id === existing!.facilityId);
      if (fac) {
        const applied = applyFacilityGeoOverlay(fac);
        facilityOwnerId = applied.ownerId;
        facilityDoctors = applied.doctors || [];
      }
    }
  }

  if (!existing || existing.status === 'cancelled') {
    return { allowed: false };
  }

  const isAdmin = ADMIN_ROLES.has(actor.role);
  const isFacilityOwner = Boolean(facilityOwnerId && facilityOwnerId === actor.id);
  const matchedDoc = existing.doctorId
    ? facilityDoctors.find((d) => d.id === existing!.doctorId)
    : undefined;
  const isAssignedDoctor = Boolean(
    (actor.role === 'doctor' || actor.permissions?.includes('doctor_portal')) &&
      (existing.doctorUserId === actor.id ||
        (matchedDoc?.linkedUserId && matchedDoc.linkedUserId === actor.id) ||
        (actor.doctorProfileId && existing.doctorId === actor.doctorProfileId) ||
        (!existing.doctorId && actor.doctorFacilityId === existing.facilityId))
  );
  const isPatient = existing.userId === actor.id;

  if (isFacilityOwner) return { allowed: true, role: 'facility' };
  if (isAssignedDoctor) return { allowed: true, role: 'doctor' };
  if (isPatient) return { allowed: true, role: 'patient' };
  if (isAdmin) return { allowed: true, role: 'admin' };
  return { allowed: false };
}

export function registerCommunityHubRoutes(deps: CommunityHubRouteDeps): void {
  const {
    app,
    mediaDir,
    requireActiveActor,
    getOptionalActor,
    manageDoctorUserAccount,
    deleteDoctorUserAccount,
    getJobsConfig,
    saveJobsConfig,
    chargeJobPostingFee,
    appendAudit,
    dispatchNotification,
  } = deps;

  const resolvedMediaDir = path.resolve(
    mediaDir || path.resolve(process.cwd(), 'data', 'generated-media')
  );

  const readJobsConfig = (): JobsSectionConfig => {
    loadStoreFromDiskOnce();
    return normalizeJobsSectionConfig(getJobsConfig ? getJobsConfig() : fallbackJobsConfig);
  };

  const writeJobsConfig = (next: JobsSectionConfig): void => {
    fallbackJobsConfig = normalizeJobsSectionConfig(next);
    if (saveJobsConfig) {
      saveJobsConfig(fallbackJobsConfig);
    }
    persistStoreToDisk();
  };

  // ==================== HEALTHCARE FACILITIES ====================

  const loadFacilityById = async (facilityId: string): Promise<HealthcareFacility | null> => {
    await ensureCommunityTablesAndSeed();
    if (isSqlConfigured()) {
      const rows = await sqlDb
        .select()
        .from(healthcareFacilities)
        .where(eq(healthcareFacilities.id, facilityId))
        .limit(1);
      return rows[0] ? mapFacilityRow(rows[0]) : null;
    }
    const found = memoryFacilities.find((f) => f.id === facilityId) || null;
    return found ? applyFacilityGeoOverlay(found) : null;
  };

  const loadAppointmentWithOwner = async (
    appointmentId: string
  ): Promise<{
    appointment: HealthcareAppointment | null;
    facilityOwnerId: string;
    facilityDoctors: HealthcareDoctor[];
  }> => {
    await ensureCommunityTablesAndSeed();
    let existing: HealthcareAppointment | null = null;
    let facilityOwnerId = '';
    let facilityDoctors: HealthcareDoctor[] = [];
    if (isSqlConfigured()) {
      const rows = await sqlDb
        .select()
        .from(healthcareAppointments)
        .where(eq(healthcareAppointments.id, appointmentId))
        .limit(1);
      existing = rows[0] ? mapAppointmentRow(rows[0]) : null;
      if (existing) {
        const fRows = await sqlDb
          .select()
          .from(healthcareFacilities)
          .where(eq(healthcareFacilities.id, existing.facilityId))
          .limit(1);
        if (fRows[0]) {
          const fac = mapFacilityRow(fRows[0]);
          facilityOwnerId = fac.ownerId;
          facilityDoctors = fac.doctors || [];
        }
      }
    } else {
      const found = memoryAppointments.find((a) => a.id === appointmentId) || null;
      existing = found ? applyAppointmentOverlay(found) : null;
      if (existing) {
        const fac = memoryFacilities.find((f) => f.id === existing!.facilityId);
        if (fac) {
          const applied = applyFacilityGeoOverlay(fac);
          facilityOwnerId = applied.ownerId;
          facilityDoctors = applied.doctors || [];
        }
      }
    }
    return { appointment: existing, facilityOwnerId, facilityDoctors };
  };

  const isDoctorForAppointment = (
    actor: PlatformUser,
    appt: HealthcareAppointment,
    facilityDoctors: HealthcareDoctor[]
  ): boolean => {
    if (actor.role !== 'doctor' && !actor.permissions?.includes('doctor_portal')) {
      return false;
    }
    const matchedDoc = appt.doctorId
      ? facilityDoctors.find((d) => d.id === appt.doctorId)
      : undefined;
    return Boolean(
      appt.doctorUserId === actor.id ||
        (matchedDoc?.linkedUserId && matchedDoc.linkedUserId === actor.id) ||
        (actor.doctorProfileId && appt.doctorId === actor.doctorProfileId) ||
        (!appt.doctorId && actor.doctorFacilityId === appt.facilityId)
    );
  };

  app.get('/api/healthcare/facilities', async (req, res) => {
    try {
      await ensureCommunityTablesAndSeed();
      const actor = getOptionalActor?.(req) || null;
      const isAdmin = Boolean(actor && ADMIN_ROLES.has(actor.role));
      const includeInactiveAdmin = req.query.includeInactive === 'true' && isAdmin;
      const includeOwnInactive = req.query.includeInactive === 'true' && Boolean(actor);
      const typeFilter = String(req.query.type || '').trim();
      const govFilter = String(req.query.governorate || '').trim();
      const emergencyOnly = req.query.emergency24h === 'true';
      const q = String(req.query.q || '').trim().toLowerCase();

      let list: HealthcareFacility[];
      if (isSqlConfigured()) {
        const rows = await sqlDb
          .select()
          .from(healthcareFacilities)
          .orderBy(desc(healthcareFacilities.verified), desc(healthcareFacilities.createdAt));
        list = rows.map(mapFacilityRow);
      } else {
        list = memoryFacilities.map(applyFacilityGeoOverlay);
      }

      const filtered = list.filter((f) => {
        if (
          !includeInactiveAdmin &&
          !f.active &&
          !(includeOwnInactive && actor && f.ownerId === actor.id)
        ) {
          return false;
        }
        if (typeFilter && typeFilter !== 'all' && f.facilityType !== typeFilter) return false;
        if (govFilter && govFilter !== 'all' && f.governorate !== govFilter) return false;
        if (emergencyOnly && !f.emergency24h) return false;
        if (q) {
          const hay = [
            f.name,
            f.description,
            f.governorate,
            f.district,
            f.address,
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

      if (!includeInactiveAdmin) {
        res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      }
      res.json({ ok: true, facilities: filtered });
    } catch {
      res.status(500).json({ error: 'تعذر تحميل قائمة المستشفيات والعيادات حالياً.' });
    }
  });

  app.post('/api/healthcare/my-facility/ensure', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (actor.role !== 'hospital' && actor.role !== 'clinic') {
      res.status(403).json({
        error: 'ملف المنشأة الطبية وحجوزات المواعيد مخصص للمستشفيات والعيادات فقط. الصيدليات وتجار الجملة يديرون منتجاتهم ومبيعاتهم عبر بوابة المتجر والأعمال.',
      });
      return;
    }

    try {
      const facility = await upsertMedicalEntityFacilityDraft({
        ownerId: actor.id,
        name: actor.medicalEntityName || actor.name,
        facilityType: actor.role === 'hospital' ? 'hospital' : 'clinic',
        governorate: actor.governorate || 'أمانة العاصمة',
        district: actor.district || 'السبعين',
        address: actor.savedAddress || actor.district || '',
        phone: actor.phone || '770000000',
        specialties: actor.medicalSpecialties
          ? actor.medicalSpecialties
              .split(/[،,]/)
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
        lat: actor.lat,
        lng: actor.lng,
        locationLabel: actor.locationLabel,
      });
      if (!facility) {
        res.status(500).json({ error: 'تعذر تجهيز ملف المنشأة الطبية.' });
        return;
      }
      if (actor.accountStatus === 'active' && !facility.active) {
        await syncMedicalFacilityStatus(actor.id, { active: true, verified: true });
        facility.active = true;
        facility.verified = true;
      }
      res.json({ ok: true, facility: applyFacilityGeoOverlay(facility) });
    } catch {
      res.status(500).json({ error: 'تعذر تجهيز ملف المنشأة الطبية.' });
    }
  });

  app.post('/api/healthcare/facilities', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const validated = validateFacilityInput((req.body || {}) as Record<string, unknown>);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    try {
      await ensureCommunityTablesAndSeed();
      const now = new Date().toISOString();
      const isAdmin = ADMIN_ROLES.has(actor.role);
      const requestedOwnerId =
        isAdmin && typeof (req.body as any)?.ownerId === 'string' && (req.body as any).ownerId.trim()
          ? String((req.body as any).ownerId).trim()
          : actor.id;
      const facility: HealthcareFacility = {
        id: makeId('hc'),
        ownerId: requestedOwnerId,
        ...validated.data,
        doctors: [],
        verified: isAdmin ? Boolean((req.body as any)?.verified ?? true) : false,
        active: isAdmin ? Boolean((req.body as any)?.active ?? true) : true,
        rating: 4.8,
        createdAt: now,
        updatedAt: now,
      };

      if (validated.data.lat !== undefined && validated.data.lng !== undefined) {
        facilitiesGeoOverlay[facility.id] = {
          lat: validated.data.lat,
          lng: validated.data.lng,
          locationLabel: validated.data.locationLabel,
          remoteConsultationEnabled: validated.data.remoteConsultationEnabled,
          remoteConsultationFeeYer: validated.data.remoteConsultationFeeYer,
        };
      } else if (validated.data.remoteConsultationEnabled || validated.data.remoteConsultationFeeYer !== null) {
        facilitiesGeoOverlay[facility.id] = {
          remoteConsultationEnabled: validated.data.remoteConsultationEnabled,
          remoteConsultationFeeYer: validated.data.remoteConsultationFeeYer,
        };
      }

      if (isSqlConfigured()) {
        await sqlDb.insert(healthcareFacilities).values({
          id: facility.id,
          ownerId: facility.ownerId,
          name: facility.name,
          facilityType: facility.facilityType,
          governorate: facility.governorate,
          district: facility.district,
          address: facility.address,
          phone: facility.phone,
          whatsapp: facility.whatsapp || null,
          description: facility.description,
          specialties: facility.specialties,
          services: facility.services,
          consultationFeeYer: facility.consultationFeeYer,
          workingHours: facility.workingHours,
          emergency24h: facility.emergency24h,
          verified: facility.verified,
          active: facility.active,
          rating: facility.rating,
          image: facility.image || null,
          createdAt: facility.createdAt,
          updatedAt: facility.updatedAt,
        });
      } else {
        memoryFacilities.unshift(facility);
      }

      persistStoreToDisk();
      appendAudit?.(actor.name, actor.role, 'healthcare.facility.create', facility.name);
      res.status(201).json({ ok: true, facility });
    } catch {
      res.status(500).json({ error: 'تعذر حفظ بيانات المنشأة الطبية.' });
    }
  });

  app.patch('/api/healthcare/facilities/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    try {
      const existing = await loadFacilityById(id);
      if (!existing) {
        res.status(404).json({ error: 'المنشأة الطبية غير موجودة.' });
        return;
      }

      const isAdmin = ADMIN_ROLES.has(actor.role);
      if (existing.ownerId !== actor.id && !isAdmin) {
        res.status(403).json({ error: 'غير مصرح لك بتعديل هذه المنشأة الطبية.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const active = typeof body.active === 'boolean' ? body.active : existing.active;
      const verified = isAdmin && typeof body.verified === 'boolean' ? body.verified : existing.verified;
      const now = new Date().toISOString();

      const nextOwnerId =
        isAdmin && typeof body.ownerId === 'string' && body.ownerId.trim()
          ? body.ownerId.trim()
          : existing.ownerId;
      let next: HealthcareFacility = {
        ...existing,
        ownerId: nextOwnerId,
        active,
        verified,
        updatedAt: now,
      };
      const hasProfileEdits =
        body.name !== undefined ||
        body.facilityType !== undefined ||
        body.governorate !== undefined ||
        body.district !== undefined ||
        body.phone !== undefined ||
        body.whatsapp !== undefined ||
        body.address !== undefined ||
        body.description !== undefined ||
        body.specialties !== undefined ||
        body.services !== undefined ||
        body.consultationFeeYer !== undefined ||
        body.remoteConsultationEnabled !== undefined ||
        body.remoteConsultationFeeYer !== undefined ||
        body.workingHours !== undefined ||
        body.emergency24h !== undefined ||
        body.image !== undefined ||
        body.lat !== undefined ||
        body.lng !== undefined ||
        body.locationLabel !== undefined;

      if (hasProfileEdits) {
        const validated = validateFacilityInput({ ...existing, ...body });
        if (!validated.ok) {
          res.status(400).json({ error: validated.error });
          return;
        }
        next = {
          ...next,
          ...validated.data,
          ownerId: nextOwnerId,
          doctors: existing.doctors || [],
          active,
          verified,
          updatedAt: now,
        };
      }

      const prevGeo = facilitiesGeoOverlay[id] || {};
      if (body.lat === null || body.lng === null) {
        delete next.lat;
        delete next.lng;
        facilitiesGeoOverlay[id] = {
          remoteConsultationEnabled: next.remoteConsultationEnabled,
          remoteConsultationFeeYer: next.remoteConsultationFeeYer,
        };
      } else {
        facilitiesGeoOverlay[id] = {
          ...prevGeo,
          ...(next.lat !== undefined && next.lng !== undefined
            ? { lat: next.lat, lng: next.lng, locationLabel: next.locationLabel }
            : {}),
          remoteConsultationEnabled: next.remoteConsultationEnabled,
          remoteConsultationFeeYer: next.remoteConsultationFeeYer,
        };
      }

      if (isSqlConfigured()) {
        await sqlDb
          .update(healthcareFacilities)
          .set({
            ownerId: next.ownerId,
            name: next.name,
            facilityType: next.facilityType,
            governorate: next.governorate,
            district: next.district,
            address: next.address,
            phone: next.phone,
            whatsapp: next.whatsapp || null,
            description: next.description,
            specialties: next.specialties,
            services: next.services,
            consultationFeeYer: next.consultationFeeYer,
            workingHours: next.workingHours,
            emergency24h: next.emergency24h,
            verified: next.verified,
            active: next.active,
            image: next.image || null,
            updatedAt: next.updatedAt,
          })
          .where(eq(healthcareFacilities.id, id));
      } else {
        const idx = memoryFacilities.findIndex((f) => f.id === id);
        if (idx >= 0) memoryFacilities[idx] = next;
      }

      persistStoreToDisk();
      appendAudit?.(actor.name, actor.role, 'healthcare.facility.update', next.name);
      res.json({ ok: true, facility: applyFacilityGeoOverlay(next) });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث بيانات المنشأة الطبية.' });
    }
  });

  app.delete('/api/healthcare/facilities/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    try {
      const existing = await loadFacilityById(id);
      if (!existing) {
        res.status(404).json({ error: 'المنشأة الطبية غير موجودة.' });
        return;
      }
      if (existing.ownerId !== actor.id && !ADMIN_ROLES.has(actor.role)) {
        res.status(403).json({ error: 'غير مصرح لك بحذف هذه المنشأة الطبية.' });
        return;
      }

      delete facilitiesGeoOverlay[id];
      delete facilityDoctorsOverlay[id];
      if (isSqlConfigured()) {
        await sqlDb.delete(healthcareFacilities).where(eq(healthcareFacilities.id, id));
      } else {
        const idx = memoryFacilities.findIndex((f) => f.id === id);
        if (idx >= 0) memoryFacilities.splice(idx, 1);
      }

      persistStoreToDisk();
      appendAudit?.(actor.name, actor.role, 'healthcare.facility.delete', existing.name);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'تعذر حذف المنشأة الطبية.' });
    }
  });

  // ==================== FACILITY DOCTORS & PORTAL ACCOUNTS ====================

  app.post('/api/healthcare/facilities/:id/doctors', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const facilityId = String(req.params.id || '').trim();
    const rawBody = (req.body || {}) as Record<string, unknown>;
    const validated = validateDoctorInput(rawBody);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    try {
      const existing = await loadFacilityById(facilityId);
      if (!existing) {
        res.status(404).json({ error: 'المنشأة الطبية غير موجودة.' });
        return;
      }
      if (existing.ownerId !== actor.id && !ADMIN_ROLES.has(actor.role)) {
        res.status(403).json({ error: 'غير مصرح لك بإضافة أطباء لهذه المنشأة.' });
        return;
      }

      const doctorId = makeId('doc');
      const createPortalAccount = Boolean(rawBody.createPortalAccount);
      let accountLinks: Partial<HealthcareDoctor> = {};

      if (createPortalAccount) {
        if (!manageDoctorUserAccount) {
          res.status(500).json({ error: 'خدمة إنشاء حسابات الأطباء غير مفعّلة.' });
          return;
        }
        const acctResult = await manageDoctorUserAccount({
          doctorId,
          facilityId,
          facilityName: existing.name,
          name: validated.data.name,
          title: validated.data.title,
          specialty: validated.data.specialty,
          createPortalAccount: true,
          phone: typeof rawBody.portalPhone === 'string' ? rawBody.portalPhone : undefined,
          username: typeof rawBody.portalUsername === 'string' ? rawBody.portalUsername : undefined,
          password: typeof rawBody.portalPassword === 'string' ? rawBody.portalPassword : undefined,
          portalAccountActive:
            typeof rawBody.portalAccountActive === 'boolean' ? rawBody.portalAccountActive : true,
        });
        if (!acctResult.ok) {
          res.status(400).json({ error: acctResult.error });
          return;
        }
        accountLinks = {
          linkedUserId: acctResult.userId,
          loginPhone: acctResult.loginPhone,
          loginUsername: acctResult.loginUsername,
          portalAccountActive: acctResult.portalAccountActive,
        };
      }

      const doctor: HealthcareDoctor = {
        id: doctorId,
        ...validated.data,
        ...accountLinks,
      };
      const nextDoctors = [...(existing.doctors || []), doctor];
      const nextSpecialties = Array.from(new Set([...(existing.specialties || []), doctor.specialty]));
      const updatedAt = new Date().toISOString();

      facilityDoctorsOverlay[facilityId] = nextDoctors;
      if (isSqlConfigured()) {
        await sqlDb
          .update(healthcareFacilities)
          .set({ specialties: nextSpecialties, updatedAt })
          .where(eq(healthcareFacilities.id, facilityId));
      } else {
        const idx = memoryFacilities.findIndex((f) => f.id === facilityId);
        if (idx >= 0) {
          memoryFacilities[idx] = {
            ...memoryFacilities[idx],
            doctors: nextDoctors,
            specialties: nextSpecialties,
            updatedAt,
          };
        }
      }

      persistStoreToDisk();
      appendAudit?.(
        actor.name,
        actor.role,
        createPortalAccount ? 'healthcare.doctor.add_with_portal' : 'healthcare.doctor.add',
        `${existing.name}: ${doctor.name}`
      );
      res.status(201).json({
        ok: true,
        doctor,
        facility: applyFacilityGeoOverlay({
          ...existing,
          doctors: nextDoctors,
          specialties: nextSpecialties,
          updatedAt,
        }),
      });
    } catch {
      res.status(500).json({ error: 'تعذر إضافة بيانات الطبيب حالياً.' });
    }
  });

  app.patch('/api/healthcare/facilities/:id/doctors/:doctorId', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const facilityId = String(req.params.id || '').trim();
    const doctorId = String(req.params.doctorId || '').trim();
    const rawBody = (req.body || {}) as Record<string, unknown>;

    try {
      const existing = await loadFacilityById(facilityId);
      if (!existing) {
        res.status(404).json({ error: 'المنشأة الطبية غير موجودة.' });
        return;
      }
      if (existing.ownerId !== actor.id && !ADMIN_ROLES.has(actor.role)) {
        res.status(403).json({ error: 'غير مصرح لك بتعديل بيانات الأطباء لهذه المنشأة.' });
        return;
      }

      const currentDoctors = existing.doctors || [];
      const docIdx = currentDoctors.findIndex((d) => d.id === doctorId);
      if (docIdx < 0) {
        res.status(404).json({ error: 'الطبيب غير موجود ضمن كادر هذه المنشأة.' });
        return;
      }

      const prevDoctor = currentDoctors[docIdx];
      const validated = validateDoctorInput({
        ...prevDoctor,
        ...rawBody,
      });
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const wantsAccountTouch =
        Boolean(rawBody.createPortalAccount) ||
        Boolean(prevDoctor.linkedUserId) &&
          (rawBody.portalAccountActive !== undefined ||
            rawBody.portalPhone !== undefined ||
            rawBody.portalUsername !== undefined ||
            (typeof rawBody.portalPassword === 'string' && rawBody.portalPassword.trim().length > 0));

      let accountLinks: Partial<HealthcareDoctor> = {
        ...(prevDoctor.linkedUserId ? { linkedUserId: prevDoctor.linkedUserId } : {}),
        ...(prevDoctor.loginPhone ? { loginPhone: prevDoctor.loginPhone } : {}),
        ...(prevDoctor.loginUsername ? { loginUsername: prevDoctor.loginUsername } : {}),
        ...(prevDoctor.portalAccountActive !== undefined
          ? { portalAccountActive: prevDoctor.portalAccountActive }
          : {}),
      };

      if (wantsAccountTouch && manageDoctorUserAccount) {
        const acctResult = await manageDoctorUserAccount({
          existingUserId: prevDoctor.linkedUserId,
          doctorId,
          facilityId,
          facilityName: existing.name,
          name: validated.data.name,
          title: validated.data.title,
          specialty: validated.data.specialty,
          createPortalAccount: Boolean(rawBody.createPortalAccount || prevDoctor.linkedUserId),
          phone:
            typeof rawBody.portalPhone === 'string'
              ? rawBody.portalPhone
              : prevDoctor.loginPhone,
          username:
            typeof rawBody.portalUsername === 'string'
              ? rawBody.portalUsername
              : prevDoctor.loginUsername,
          password:
            typeof rawBody.portalPassword === 'string' && rawBody.portalPassword.trim()
              ? rawBody.portalPassword
              : undefined,
          portalAccountActive:
            typeof rawBody.portalAccountActive === 'boolean'
              ? rawBody.portalAccountActive
              : prevDoctor.portalAccountActive ?? true,
        });
        if (!acctResult.ok) {
          res.status(400).json({ error: acctResult.error });
          return;
        }
        accountLinks = {
          linkedUserId: acctResult.userId,
          loginPhone: acctResult.loginPhone,
          loginUsername: acctResult.loginUsername,
          portalAccountActive: acctResult.portalAccountActive,
        };
      }

      const updatedDoctor: HealthcareDoctor = {
        ...validated.data,
        ...accountLinks,
        id: doctorId,
      };
      const nextDoctors = currentDoctors.map((d) => (d.id === doctorId ? updatedDoctor : d));
      const nextSpecialties = Array.from(
        new Set([...(existing.specialties || []), updatedDoctor.specialty])
      );
      const updatedAt = new Date().toISOString();

      facilityDoctorsOverlay[facilityId] = nextDoctors;
      if (isSqlConfigured()) {
        await sqlDb
          .update(healthcareFacilities)
          .set({ specialties: nextSpecialties, updatedAt })
          .where(eq(healthcareFacilities.id, facilityId));
      } else {
        const idx = memoryFacilities.findIndex((f) => f.id === facilityId);
        if (idx >= 0) {
          memoryFacilities[idx] = {
            ...memoryFacilities[idx],
            doctors: nextDoctors,
            specialties: nextSpecialties,
            updatedAt,
          };
        }
      }

      persistStoreToDisk();
      appendAudit?.(actor.name, actor.role, 'healthcare.doctor.update', updatedDoctor.name);
      res.json({
        ok: true,
        doctor: updatedDoctor,
        facility: applyFacilityGeoOverlay({
          ...existing,
          doctors: nextDoctors,
          specialties: nextSpecialties,
          updatedAt,
        }),
      });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث بيانات الطبيب حالياً.' });
    }
  });

  app.delete('/api/healthcare/facilities/:id/doctors/:doctorId', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const facilityId = String(req.params.id || '').trim();
    const doctorId = String(req.params.doctorId || '').trim();

    try {
      const existing = await loadFacilityById(facilityId);
      if (!existing) {
        res.status(404).json({ error: 'المنشأة الطبية غير موجودة.' });
        return;
      }
      if (existing.ownerId !== actor.id && !ADMIN_ROLES.has(actor.role)) {
        res.status(403).json({ error: 'غير مصرح لك بحذف أطباء من هذه المنشأة.' });
        return;
      }

      const targetDoc = (existing.doctors || []).find((d) => d.id === doctorId);
      if (targetDoc?.linkedUserId && deleteDoctorUserAccount) {
        await deleteDoctorUserAccount(targetDoc.linkedUserId);
      }

      const nextDoctors = (existing.doctors || []).filter((d) => d.id !== doctorId);
      const updatedAt = new Date().toISOString();
      facilityDoctorsOverlay[facilityId] = nextDoctors;
      if (!isSqlConfigured()) {
        const idx = memoryFacilities.findIndex((f) => f.id === facilityId);
        if (idx >= 0) {
          memoryFacilities[idx] = {
            ...memoryFacilities[idx],
            doctors: nextDoctors,
            updatedAt,
          };
        }
      }

      persistStoreToDisk();
      appendAudit?.(actor.name, actor.role, 'healthcare.doctor.delete', `${existing.name}:${doctorId}`);
      res.json({
        ok: true,
        facility: applyFacilityGeoOverlay({
          ...existing,
          doctors: nextDoctors,
          updatedAt,
        }),
      });
    } catch {
      res.status(500).json({ error: 'تعذر حذف الطبيب من الكادر.' });
    }
  });

  app.get('/api/healthcare/facilities/:id/availability', async (req, res) => {
    const facilityId = String(req.params.id || '').trim();
    const date = cleanText(req.query.date, 20) || new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const doctorId = cleanText(req.query.doctorId, 80) || undefined;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'تاريخ الفحص غير صالح.' });
      return;
    }

    try {
      const facility = await loadFacilityById(facilityId);
      if (!facility) {
        res.status(404).json({ error: 'المنشأة الطبية غير موجودة.' });
        return;
      }
      let appts: HealthcareAppointment[];
      if (isSqlConfigured()) {
        const rows = await sqlDb
          .select()
          .from(healthcareAppointments)
          .where(
            and(
              eq(healthcareAppointments.facilityId, facilityId),
              eq(healthcareAppointments.appointmentDate, date)
            )
          );
        appts = rows.map(mapAppointmentRow);
      } else {
        appts = memoryAppointments
          .filter((a) => a.facilityId === facilityId && a.appointmentDate === date)
          .map(applyAppointmentOverlay);
      }

      const availability = computeSlotAvailability({
        facility,
        appointments: appts,
        date,
        doctorId,
      });
      res.json({ ok: true, date, ...availability });
    } catch {
      res.status(500).json({ error: 'تعذر التحقق من المواعيد المتاحة حالياً.' });
    }
  });

  // ==================== HEALTHCARE ATTACHMENTS UPLOAD (IMAGES & PDF) ====================

  app.post('/api/healthcare/attachments/upload', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const { dataUrl, fileName } = (req.body || {}) as {
      dataUrl?: unknown;
      fileName?: unknown;
    };
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
      res.status(400).json({ error: 'بيانات الملف المرفق غير صالحة.' });
      return;
    }

    const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl.trim());
    if (!match) {
      res.status(400).json({ error: 'صيغة الترميز Base64 للمرفق غير صالحة.' });
      return;
    }

    let mime = match[1].trim().toLowerCase();
    if (mime === 'image/jpg') mime = 'image/jpeg';

    const allowedMap: Record<string, { ext: 'jpg' | 'png' | 'webp' | 'pdf'; maxBytes: number; kind: 'image' | 'pdf' }> = {
      'image/jpeg': { ext: 'jpg', maxBytes: 4 * 1024 * 1024, kind: 'image' },
      'image/png': { ext: 'png', maxBytes: 4 * 1024 * 1024, kind: 'image' },
      'image/webp': { ext: 'webp', maxBytes: 4 * 1024 * 1024, kind: 'image' },
      'application/pdf': { ext: 'pdf', maxBytes: 6 * 1024 * 1024, kind: 'pdf' },
    };
    const meta = allowedMap[mime];
    if (!meta) {
      res.status(400).json({
        error: 'نوع الملف غير مدعوم — يُسمح فقط بصور (JPG/PNG/WebP) أو مستندات (PDF).',
      });
      return;
    }

    const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    if (buf.length === 0 || buf.length > meta.maxBytes) {
      res.status(400).json({
        error:
          meta.kind === 'pdf'
            ? 'حجم ملف PDF يتجاوز الحد الأقصى (6 ميجابايت).'
            : 'حجم الصورة يتجاوز الحد الأقصى (4 ميجابايت).',
      });
      return;
    }

    // Verify file header magic bytes to reject spoofed/executable files
    const isMagicValid =
      (mime === 'image/jpeg' && buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) ||
      (mime === 'image/png' &&
        buf.length >= 8 &&
        buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) ||
      (mime === 'image/webp' &&
        buf.length >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP') ||
      (mime === 'application/pdf' &&
        buf.length >= 5 &&
        buf.subarray(0, 5).toString('ascii') === '%PDF-');

    if (!isMagicValid) {
      res.status(400).json({
        error: 'محتوى الملف لا يطابق الصيغة المصرّح بها أو أنه ملف تالف.',
      });
      return;
    }

    try {
      if (!fs.existsSync(resolvedMediaDir)) {
        fs.mkdirSync(resolvedMediaDir, { recursive: true });
      }
      const generatedName = `med-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${meta.ext}`;
      const targetPath = path.resolve(resolvedMediaDir, generatedName);
      if (!targetPath.startsWith(resolvedMediaDir + path.sep)) {
        res.status(400).json({ error: 'مسار حفظ المرفق غير صالح.' });
        return;
      }
      const tmpPath = `${targetPath}.${process.pid}.tmp`;
      fs.writeFileSync(tmpPath, buf);
      fs.renameSync(tmpPath, targetPath);

      const safeDisplayName =
        cleanText(fileName, 120) || (meta.kind === 'pdf' ? 'تقرير طبي.pdf' : `صورة طبية.${meta.ext}`);
      const uploadedByRole: AppointmentAttachment['uploadedByRole'] =
        actor.role === 'doctor'
          ? 'doctor'
          : actor.role === 'hospital' || actor.role === 'clinic'
            ? 'facility'
            : ADMIN_ROLES.has(actor.role)
              ? 'admin'
              : 'patient';

      const attachment: AppointmentAttachment = {
        id: makeId('att'),
        name: safeDisplayName,
        url: `/api/media/generated/${generatedName}`,
        mimeType: mime,
        sizeBytes: buf.length,
        kind: meta.kind,
        uploadedByRole,
        uploadedAt: new Date().toISOString(),
      };

      res.status(201).json({ ok: true, attachment });
    } catch {
      res.status(500).json({ error: 'تعذر حفظ المرفق الطبي حالياً.' });
    }
  });

  // ==================== HEALTHCARE APPOINTMENTS & DOCTOR WORKSPACE ====================

  const filterDoctorAppointments = async (actor: PlatformUser): Promise<HealthcareAppointment[]> => {
    await ensureCommunityTablesAndSeed();
    const allAppts = isSqlConfigured()
      ? (await sqlDb.select().from(healthcareAppointments).orderBy(desc(healthcareAppointments.createdAt)).limit(200)).map(mapAppointmentRow)
      : memoryAppointments.map(applyAppointmentOverlay);

    let facDoctors: HealthcareDoctor[] = [];
    if (actor.doctorFacilityId) {
      const fac = await loadFacilityById(actor.doctorFacilityId);
      facDoctors = fac?.doctors || [];
    }

    return allAppts.filter((a) => {
      if (a.doctorUserId === actor.id) return true;
      if (actor.doctorProfileId && a.doctorId === actor.doctorProfileId) return true;
      if (actor.doctorFacilityId && a.facilityId === actor.doctorFacilityId) {
        if (!a.doctorId) return true;
        const matched = facDoctors.find((d) => d.id === a.doctorId);
        if (matched?.linkedUserId === actor.id) return true;
      }
      return false;
    });
  };

  app.get('/api/healthcare/doctor/workspace', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const hasAccess =
      actor.role === 'doctor' ||
      actor.permissions?.includes('doctor_portal') ||
      ADMIN_ROLES.has(actor.role);
    if (!hasAccess) {
      res.status(403).json({ error: 'هذه الواجهة مخصصة للأطباء والمستشارين الطبيين فقط.' });
      return;
    }

    try {
      await ensureCommunityTablesAndSeed();
      let facility: HealthcareFacility | null = null;
      if (actor.doctorFacilityId) {
        facility = await loadFacilityById(actor.doctorFacilityId);
      }
      if (!facility && !isSqlConfigured()) {
        const match = memoryFacilities.find((f) =>
          applyFacilityGeoOverlay(f).doctors?.some(
            (d) => d.linkedUserId === actor.id || d.id === actor.doctorProfileId
          )
        );
        if (match) facility = applyFacilityGeoOverlay(match);
      }

      const doctor =
        facility?.doctors?.find(
          (d) => d.id === actor.doctorProfileId || d.linkedUserId === actor.id
        ) || null;
      const appointments = await filterDoctorAppointments(actor);
      res.json({ ok: true, facility, doctor, appointments });
    } catch {
      res.status(500).json({ error: 'تعذر تحميل مساحة عمل الطبيب حالياً.' });
    }
  });

  app.patch('/api/healthcare/doctor/availability', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (actor.role !== 'doctor' && !actor.permissions?.includes('doctor_portal')) {
      res.status(403).json({ error: 'غير مصرح لك بتعديل حالة توفر الطبيب.' });
      return;
    }

    try {
      const facility = actor.doctorFacilityId ? await loadFacilityById(actor.doctorFacilityId) : null;
      if (!facility) {
        res.status(404).json({ error: 'لم يتم العثور على المنشأة المرتبطة بحسابك.' });
        return;
      }

      const doctors = facility.doctors || [];
      const docIdx = doctors.findIndex(
        (d) => d.id === actor.doctorProfileId || d.linkedUserId === actor.id
      );
      if (docIdx < 0) {
        res.status(404).json({ error: 'ملف الطبيب غير مرتبط بالمنشأة.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const prev = doctors[docIdx];
      const nextDoc: HealthcareDoctor = {
        ...prev,
        ...(typeof body.available === 'boolean' ? { available: body.available } : {}),
        ...(typeof body.remoteConsultationEnabled === 'boolean'
          ? { remoteConsultationEnabled: body.remoteConsultationEnabled }
          : {}),
      };
      const nextDoctors = doctors.map((d, idx) => (idx === docIdx ? nextDoc : d));
      facilityDoctorsOverlay[facility.id] = nextDoctors;
      if (!isSqlConfigured()) {
        const idx = memoryFacilities.findIndex((f) => f.id === facility.id);
        if (idx >= 0) {
          memoryFacilities[idx] = { ...memoryFacilities[idx], doctors: nextDoctors };
        }
      }
      persistStoreToDisk();
      res.json({ ok: true, doctor: nextDoc });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث حالة التوفر.' });
    }
  });

  app.get('/api/healthcare/appointments', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const scope = String(req.query.scope || 'mine');
    const isAdmin = ADMIN_ROLES.has(actor.role);

    try {
      await ensureCommunityTablesAndSeed();

      if (scope === 'doctor') {
        if (
          actor.role !== 'doctor' &&
          !actor.permissions?.includes('doctor_portal') &&
          !isAdmin
        ) {
          res.status(403).json({ error: 'هذه البيانات مخصصة للطبيب فقط.' });
          return;
        }
        const appointments = await filterDoctorAppointments(actor);
        res.json({ ok: true, appointments });
        return;
      }

      if (isSqlConfigured()) {
        if (scope === 'all' && isAdmin) {
          const rows = await sqlDb
            .select()
            .from(healthcareAppointments)
            .orderBy(desc(healthcareAppointments.createdAt))
            .limit(120);
          res.json({ ok: true, appointments: rows.map(mapAppointmentRow) });
          return;
        }

        if (scope === 'facility') {
          const owned = await sqlDb
            .select({ id: healthcareFacilities.id })
            .from(healthcareFacilities)
            .where(eq(healthcareFacilities.ownerId, actor.id));
          const ownedIds = owned.map((o) => o.id);
          if (ownedIds.length === 0) {
            res.json({ ok: true, appointments: [] });
            return;
          }
          const rows = await sqlDb
            .select()
            .from(healthcareAppointments)
            .where(inArray(healthcareAppointments.facilityId, ownedIds))
            .orderBy(desc(healthcareAppointments.createdAt))
            .limit(120);
          res.json({ ok: true, appointments: rows.map(mapAppointmentRow) });
          return;
        }

        const rows = await sqlDb
          .select()
          .from(healthcareAppointments)
          .where(eq(healthcareAppointments.userId, actor.id))
          .orderBy(desc(healthcareAppointments.createdAt))
          .limit(120);
        res.json({ ok: true, appointments: rows.map(mapAppointmentRow) });
        return;
      }

      if (scope === 'all' && isAdmin) {
        res.json({ ok: true, appointments: memoryAppointments.map(applyAppointmentOverlay) });
      } else if (scope === 'facility') {
        const ownedIds = new Set(
          memoryFacilities.filter((f) => f.ownerId === actor.id).map((f) => f.id)
        );
        res.json({
          ok: true,
          appointments: memoryAppointments
            .filter((a) => ownedIds.has(a.facilityId))
            .map(applyAppointmentOverlay),
        });
      } else {
        res.json({
          ok: true,
          appointments: memoryAppointments
            .filter((a) => a.userId === actor.id)
            .map(applyAppointmentOverlay),
        });
      }
    } catch {
      res.status(500).json({ error: 'تعذر تحميل قائمة المواعيد.' });
    }
  });

  app.post('/api/healthcare/appointments', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const validated = validateAppointmentInput((req.body || {}) as Record<string, unknown>);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    try {
      const facility = await loadFacilityById(validated.data.facilityId);
      if (!facility || !facility.active) {
        res.status(404).json({ error: 'المنشأة الطبية غير متاحة للحجز حالياً.' });
        return;
      }
      if (facility.facilityType === 'pharmacy') {
        res.status(400).json({
          error: 'الصيدليات مخصصة لعرض المنتجات والبيع المباشر عبر المتجر وليس لحجز المواعيد أو المعاينة.',
        });
        return;
      }

      const doctor = validated.data.doctorId
        ? (facility.doctors || []).find((d) => d.id === validated.data.doctorId)
        : undefined;
      if (validated.data.doctorId && !doctor) {
        res.status(404).json({ error: 'الطبيب المحدد غير موجود في هذه المنشأة.' });
        return;
      }
      if (doctor && !doctor.available) {
        res.status(400).json({ error: 'هذا الطبيب غير متاح للحجز حالياً، يرجى اختيار طبيب آخر.' });
        return;
      }

      if (validated.data.consultationType === 'remote') {
        const docSupportsRemote = doctor ? doctor.remoteConsultationEnabled !== false : true;
        const facSupportsRemote =
          facility.remoteConsultationEnabled === true ||
          typeof facility.remoteConsultationFeeYer === 'number' ||
          Boolean(doctor?.remoteConsultationEnabled);
        if (!facSupportsRemote && !doctor?.remoteConsultationEnabled) {
          res.status(400).json({ error: 'هذه المنشأة لم تفعّل خدمة الاستشارات الطبية عن بُعد بعد.' });
          return;
        }
        if (doctor && !docSupportsRemote && !facility.remoteConsultationEnabled) {
          res.status(400).json({ error: 'هذا الطبيب متاح للمعاينة الحضورية فقط حالياً.' });
          return;
        }
      }

      let dayAppts: HealthcareAppointment[];
      if (isSqlConfigured()) {
        const rows = await sqlDb
          .select()
          .from(healthcareAppointments)
          .where(
            and(
              eq(healthcareAppointments.facilityId, facility.id),
              eq(healthcareAppointments.appointmentDate, validated.data.appointmentDate)
            )
          );
        dayAppts = rows.map(mapAppointmentRow);
      } else {
        dayAppts = memoryAppointments
          .filter(
            (a) =>
              a.facilityId === facility.id &&
              a.appointmentDate === validated.data.appointmentDate
          )
          .map(applyAppointmentOverlay);
      }

      const availability = computeSlotAvailability({
        facility,
        appointments: dayAppts,
        date: validated.data.appointmentDate,
        doctorId: doctor?.id,
      });
      const slotInfo = availability.slots.find((s) => s.slot === validated.data.timeSlot);
      if (doctor && slotInfo && !slotInfo.enabled) {
        res.status(400).json({
          error: availability.doctorWorksOnDay
            ? 'الطبيب لا يستقبل حجوزات في هذه الفترة الزمنية.'
            : `الطبيب لا يداوم يوم ${availability.dayName}، يرجى اختيار يوم آخر من جدول الطبيب.`,
        });
        return;
      }
      if (slotInfo && slotInfo.remaining <= 0) {
        res.status(400).json({
          error: 'اكتمل عدد الحجوزات في هذه الفترة، يرجى اختيار فترة أو تاريخ آخر.',
        });
        return;
      }

      const feeYer = resolveConsultationFeeYer({
        facility,
        doctorId: doctor?.id,
        serviceName: validated.data.serviceName,
        consultationType: validated.data.consultationType,
      });

      const now = new Date().toISOString();
      const appointment: HealthcareAppointment = {
        id: makeId('appt'),
        bookingCode: generateBookingCode(Date.now(), crypto.randomBytes(2).toString('hex')),
        facilityId: facility.id,
        facilityName: facility.name,
        userId: actor.id,
        patientName: validated.data.patientName,
        patientPhone: validated.data.patientPhone,
        patientAge: validated.data.patientAge,
        specialty: doctor ? doctor.specialty : validated.data.specialty,
        serviceName: validated.data.serviceName,
        consultationType: validated.data.consultationType,
        ...(doctor
          ? {
              doctorId: doctor.id,
              doctorName: `${doctor.title} ${doctor.name}`,
              ...(doctor.linkedUserId ? { doctorUserId: doctor.linkedUserId } : {}),
            }
          : {}),
        appointmentDate: validated.data.appointmentDate,
        timeSlot: validated.data.timeSlot,
        scheduledTime: slotInfo?.suggestedTime,
        queueNumber: slotInfo?.nextQueueNumber ?? 1,
        attachments: validated.data.attachments,
        messages: [],
        notes: validated.data.notes || undefined,
        feeYer,
        paymentStatus: feeYer > 0 ? 'pending_payment' : 'waived',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };

      appointmentMetaOverlay[appointment.id] = {
        consultationType: appointment.consultationType,
        doctorId: appointment.doctorId,
        doctorName: appointment.doctorName,
        doctorUserId: appointment.doctorUserId,
        scheduledTime: appointment.scheduledTime,
        queueNumber: appointment.queueNumber,
        paymentStatus: feeYer > 0 ? 'pending_payment' : 'waived',
        attachments: appointment.attachments || [],
        messages: [],
      };

      if (isSqlConfigured()) {
        await sqlDb.insert(healthcareAppointments).values({
          id: appointment.id,
          bookingCode: appointment.bookingCode,
          facilityId: appointment.facilityId,
          facilityName: appointment.facilityName,
          userId: appointment.userId,
          patientName: appointment.patientName,
          patientPhone: appointment.patientPhone,
          patientAge: appointment.patientAge,
          specialty: appointment.specialty,
          serviceName: appointment.serviceName,
          appointmentDate: appointment.appointmentDate,
          timeSlot: appointment.timeSlot,
          notes: appointment.notes || null,
          feeYer: appointment.feeYer,
          status: appointment.status,
          createdAt: appointment.createdAt,
          updatedAt: appointment.updatedAt,
        });
      } else {
        memoryAppointments.unshift(appointment);
      }

      const typeLabelAr =
        appointment.consultationType === 'remote' ? 'استشارة عن بُعد' : 'حجز موعد';
      if (facility.ownerId && facility.ownerId !== 'system' && facility.ownerId !== actor.id) {
        dispatchNotification?.({
          userId: facility.ownerId,
          type: 'healthcare_appointment',
          title: `${typeLabelAr} جديد في ${facility.name}`,
          body: `${appointment.patientName} — ${appointment.doctorName || appointment.serviceName} (${appointment.appointmentDate})`,
          section: 'healthcare',
        });
      }
      if (
        appointment.doctorUserId &&
        appointment.doctorUserId !== actor.id &&
        appointment.doctorUserId !== facility.ownerId
      ) {
        dispatchNotification?.({
          userId: appointment.doctorUserId,
          type: 'healthcare_appointment',
          title: `${typeLabelAr} جديد مسند إليك (${appointment.bookingCode})`,
          body: `المريض: ${appointment.patientName} — ${appointment.appointmentDate} (${appointment.scheduledTime || ''})`,
          section: 'doctor',
        });
      }

      persistStoreToDisk();
      appendAudit?.(actor.name, actor.role, 'healthcare.appointment.book', appointment.bookingCode);
      res.status(201).json({ ok: true, appointment: applyAppointmentOverlay(appointment) });
    } catch {
      res.status(500).json({ error: 'تعذر تأكيد حجز الموعد حالياً.' });
    }
  });

  app.patch('/api/healthcare/appointments/:id/status', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    const nextStatus = String((req.body || {}).status || '').trim();
    if (!VALID_APPT_STATUS.has(nextStatus)) {
      res.status(400).json({ error: 'حالة الموعد غير صالحة.' });
      return;
    }

    try {
      const { appointment: existing, facilityOwnerId, facilityDoctors } =
        await loadAppointmentWithOwner(id);
      if (!existing) {
        res.status(404).json({ error: 'الموعد غير موجود.' });
        return;
      }

      const isAdmin = ADMIN_ROLES.has(actor.role);
      const isFacilityOwner = Boolean(facilityOwnerId && facilityOwnerId === actor.id);
      const isAssignedDoctor = isDoctorForAppointment(actor, existing, facilityDoctors);
      const isPatient = existing.userId === actor.id;

      if (!isAdmin && !isFacilityOwner && !isAssignedDoctor) {
        if (isPatient && nextStatus === 'cancelled') {
          // patient may cancel own booking
        } else {
          res.status(403).json({ error: 'غير مصرح لك بتعديل حالة هذا الموعد.' });
          return;
        }
      }

      if (existing.status === 'cancelled' || existing.status === 'completed') {
        if (existing.status !== nextStatus) {
          res.status(400).json({ error: 'لا يمكن تغيير حالة موعد مكتمل أو ملغي مسبقاً.' });
          return;
        }
      }

      const overlaidExisting = applyAppointmentOverlay(existing);
      if (
        nextStatus === 'completed' &&
        (existing.feeYer || 0) > 0 &&
        overlaidExisting.paymentStatus !== 'paid' &&
        existing.status !== 'confirmed'
      ) {
        res.status(400).json({
          error: 'لا يمكن إتمام استشارة مدفوعة قبل تأكيد سداد الرسوم أو اعتماد الموعد من المنشأة.',
        });
        return;
      }

      const updatedAt = new Date().toISOString();
      if (nextStatus === 'confirmed' && (existing.feeYer || 0) > 0 && overlaidExisting.paymentStatus === 'pending_payment') {
        const prevMeta = appointmentMetaOverlay[id] || {};
        appointmentMetaOverlay[id] = {
          ...prevMeta,
          paymentStatus: 'paid',
          paymentConfirmedBy: actor.name,
          paidAt: updatedAt,
        };
      }
      if (isSqlConfigured()) {
        await sqlDb
          .update(healthcareAppointments)
          .set({ status: nextStatus, updatedAt })
          .where(eq(healthcareAppointments.id, id));
      } else {
        const memIdx = memoryAppointments.findIndex((a) => a.id === id);
        if (memIdx >= 0) {
          memoryAppointments[memIdx] = {
            ...memoryAppointments[memIdx],
            ...(appointmentMetaOverlay[id] || {}),
            status: nextStatus as AppointmentStatus,
            updatedAt,
          };
        }
      }

      if ((isFacilityOwner || isAssignedDoctor || isAdmin) && existing.userId !== actor.id) {
        const statusAr =
          nextStatus === 'confirmed'
            ? 'تم تأكيد موعدك'
            : nextStatus === 'completed'
              ? 'تم إتمام زيارتك الطبية'
              : nextStatus === 'cancelled'
                ? 'تم إلغاء الموعد من المنشأة'
                : 'تحديث على حالة موعدك';
        dispatchNotification?.({
          userId: existing.userId,
          type: 'healthcare_appointment',
          title: `${statusAr} (${existing.bookingCode})`,
          body: `${existing.facilityName} — ${existing.appointmentDate}${existing.scheduledTime ? ` الساعة ${existing.scheduledTime}` : ''}`,
          section: 'healthcare',
        });
      } else if (isPatient && nextStatus === 'cancelled' && facilityOwnerId && facilityOwnerId !== 'system') {
        dispatchNotification?.({
          userId: facilityOwnerId,
          type: 'healthcare_appointment',
          title: `إلغاء حجز ${existing.bookingCode}`,
          body: `قام المريض ${existing.patientName} بإلغاء موعد ${existing.appointmentDate}`,
          section: 'healthcare',
        });
      }

      persistStoreToDisk();
      res.json({
        ok: true,
        appointment: applyAppointmentOverlay({
          ...existing,
          status: nextStatus as AppointmentStatus,
          updatedAt,
        }),
      });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث حالة الموعد.' });
    }
  });

  app.post('/api/healthcare/appointments/:id/confirm-payment', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    const rawRef = String((req.body || {}).paymentReference || '').trim().slice(0, 80);

    try {
      const { appointment: existing, facilityOwnerId } = await loadAppointmentWithOwner(id);
      if (!existing) {
        res.status(404).json({ error: 'الموعد غير موجود.' });
        return;
      }

      const isAdmin = ADMIN_ROLES.has(actor.role);
      const isFacilityOwner = Boolean(facilityOwnerId && facilityOwnerId === actor.id);
      if (!isAdmin && !isFacilityOwner) {
        res.status(403).json({
          error: 'تأكيد سداد رسوم الموعد متاح فقط لإدارة المنشأة الطبية أو الإدارة العامة.',
        });
        return;
      }

      if (existing.status === 'cancelled') {
        res.status(400).json({ error: 'لا يمكن تأكيد الدفع لموعد ملغي.' });
        return;
      }

      const overlaid = applyAppointmentOverlay(existing);
      if (overlaid.paymentStatus === 'paid') {
        res.json({ ok: true, appointment: overlaid });
        return;
      }

      if ((existing.feeYer || 0) > 0 && rawRef.length < 4) {
        res.status(400).json({ error: 'يرجى إدخال مرجع السداد / رقم السند (4 خانات على الأقل).' });
        return;
      }

      const now = new Date().toISOString();
      const prevMeta = appointmentMetaOverlay[id] || {};
      appointmentMetaOverlay[id] = {
        ...prevMeta,
        paymentStatus: (existing.feeYer || 0) > 0 ? 'paid' : 'waived',
        paymentReference: rawRef || prevMeta.paymentReference,
        paymentConfirmedBy: actor.name,
        paidAt: now,
      };

      const nextStatus: AppointmentStatus =
        existing.status === 'pending' ? 'confirmed' : existing.status;

      if (isSqlConfigured()) {
        await sqlDb
          .update(healthcareAppointments)
          .set({ status: nextStatus, updatedAt: now })
          .where(eq(healthcareAppointments.id, id));
      } else {
        const memIdx = memoryAppointments.findIndex((a) => a.id === id);
        if (memIdx >= 0) {
          memoryAppointments[memIdx] = {
            ...memoryAppointments[memIdx],
            ...appointmentMetaOverlay[id],
            status: nextStatus,
            updatedAt: now,
          };
        }
      }

      persistStoreToDisk();
      appendAudit?.(actor.name, actor.role, 'healthcare.appointment.confirm_payment', existing.bookingCode);
      if (existing.userId !== actor.id) {
        dispatchNotification?.({
          userId: existing.userId,
          type: 'healthcare_appointment',
          title: `تم تأكيد سداد رسوم الموعد (${existing.bookingCode})`,
          body: `${existing.facilityName} — الموعد مؤكد وجاهز في وقته المحدد.`,
          section: 'healthcare',
        });
      }

      res.json({
        ok: true,
        appointment: applyAppointmentOverlay({
          ...existing,
          status: nextStatus,
          updatedAt: now,
        }),
      });
    } catch {
      res.status(500).json({ error: 'تعذر تأكيد سداد رسوم الموعد.' });
    }
  });

  app.patch('/api/healthcare/appointments/:id/schedule', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    const validated = validateAppointmentScheduleUpdate((req.body || {}) as Record<string, unknown>);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    try {
      const { appointment: existing, facilityOwnerId, facilityDoctors } =
        await loadAppointmentWithOwner(id);
      if (!existing) {
        res.status(404).json({ error: 'الموعد غير موجود.' });
        return;
      }

      const isAdmin = ADMIN_ROLES.has(actor.role);
      const isFacilityOwner = Boolean(facilityOwnerId && facilityOwnerId === actor.id);
      const isAssignedDoctor = isDoctorForAppointment(actor, existing, facilityDoctors);
      if (!isAdmin && !isFacilityOwner && !isAssignedDoctor) {
        res.status(403).json({ error: 'غير مصرح لك بتنظيم مواعيد هذه المنشأة.' });
        return;
      }

      const facility = await loadFacilityById(existing.facilityId);
      let resolvedDoctorName = validated.data.doctorName;
      let resolvedDoctorUserId: string | undefined;
      if (validated.data.doctorId !== undefined && facility) {
        if (!validated.data.doctorId) {
          resolvedDoctorName = '';
          resolvedDoctorUserId = undefined;
        } else {
          const doc = (facility.doctors || []).find((d) => d.id === validated.data.doctorId);
          if (doc) {
            if (!resolvedDoctorName) {
              resolvedDoctorName = `${doc.title} ${doc.name}`;
            }
            resolvedDoctorUserId = doc.linkedUserId;
          }
        }
      }

      const updatedAt = new Date().toISOString();
      const prevMeta = appointmentMetaOverlay[id] || {};
      appointmentMetaOverlay[id] = {
        ...prevMeta,
        ...(validated.data.doctorId !== undefined ? { doctorId: validated.data.doctorId } : {}),
        ...(resolvedDoctorName !== undefined ? { doctorName: resolvedDoctorName } : {}),
        ...(validated.data.doctorId !== undefined ? { doctorUserId: resolvedDoctorUserId } : {}),
        ...(validated.data.scheduledTime !== undefined
          ? { scheduledTime: validated.data.scheduledTime }
          : {}),
        ...(validated.data.queueNumber !== undefined
          ? { queueNumber: validated.data.queueNumber }
          : {}),
        ...(validated.data.roomLabel !== undefined ? { roomLabel: validated.data.roomLabel } : {}),
        ...(validated.data.facilityNotes !== undefined
          ? { facilityNotes: validated.data.facilityNotes }
          : {}),
      };

      const nextDate = validated.data.appointmentDate ?? existing.appointmentDate;
      const nextSlot = validated.data.timeSlot ?? existing.timeSlot;

      if (isSqlConfigured()) {
        await sqlDb
          .update(healthcareAppointments)
          .set({
            appointmentDate: nextDate,
            timeSlot: nextSlot,
            updatedAt,
          })
          .where(eq(healthcareAppointments.id, id));
      } else {
        const idx = memoryAppointments.findIndex((a) => a.id === id);
        if (idx >= 0) {
          memoryAppointments[idx] = {
            ...memoryAppointments[idx],
            appointmentDate: nextDate,
            timeSlot: nextSlot,
            ...appointmentMetaOverlay[id],
            updatedAt,
          };
        }
      }

      const updatedAppt = applyAppointmentOverlay({
        ...existing,
        appointmentDate: nextDate,
        timeSlot: nextSlot,
        updatedAt,
      });

      if (existing.userId !== actor.id) {
        const parts = [
          `التاريخ: ${updatedAppt.appointmentDate}`,
          updatedAppt.scheduledTime ? `الوقت: ${updatedAppt.scheduledTime}` : '',
          updatedAppt.doctorName ? `الطبيب: ${updatedAppt.doctorName}` : '',
          updatedAppt.roomLabel ? `العيادة/الغرفة: ${updatedAppt.roomLabel}` : '',
          updatedAppt.queueNumber ? `رقم الدور: ${updatedAppt.queueNumber}` : '',
        ].filter(Boolean);
        dispatchNotification?.({
          userId: existing.userId,
          type: 'healthcare_appointment',
          title: `تنظيم وتحديث موعدك ${existing.bookingCode}`,
          body: `${existing.facilityName} — ${parts.join(' · ')}`,
          section: 'healthcare',
        });
      }

      persistStoreToDisk();
      res.json({ ok: true, appointment: updatedAppt });
    } catch {
      res.status(500).json({ error: 'تعذر حفظ تعديلات تنظيم الموعد.' });
    }
  });

  app.post('/api/healthcare/appointments/:id/complete', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    const validated = validateConsultationCompletionInput((req.body || {}) as Record<string, unknown>);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    try {
      const { appointment: existing, facilityOwnerId, facilityDoctors } =
        await loadAppointmentWithOwner(id);
      if (!existing) {
        res.status(404).json({ error: 'الموعد غير موجود.' });
        return;
      }

      const isAdmin = ADMIN_ROLES.has(actor.role);
      const isFacilityOwner = Boolean(facilityOwnerId && facilityOwnerId === actor.id);
      const isAssignedDoctor = isDoctorForAppointment(actor, existing, facilityDoctors);
      if (!isAdmin && !isFacilityOwner && !isAssignedDoctor) {
        res.status(403).json({ error: 'فقط الطبيب المسؤول أو إدارة المنشأة يمكنهم إتمام الاستشارة.' });
        return;
      }

      if (existing.status === 'cancelled') {
        res.status(400).json({ error: 'لا يمكن إتمام استشارة لموعد ملغي.' });
        return;
      }

      const overlaidExisting = applyAppointmentOverlay(existing);
      if (
        (existing.feeYer || 0) > 0 &&
        overlaidExisting.paymentStatus !== 'paid' &&
        existing.status !== 'confirmed'
      ) {
        res.status(400).json({
          error: 'لا يمكن إتمام الاستشارة المدفوعة قبل تأكيد سداد الرسوم من المنشأة.',
        });
        return;
      }

      const now = new Date().toISOString();
      const prevMeta = appointmentMetaOverlay[id] || {};
      const mergedAttachments = [
        ...(prevMeta.attachments || existing.attachments || []),
        ...validated.data.attachments,
      ].slice(-20);

      appointmentMetaOverlay[id] = {
        ...prevMeta,
        diagnosisSummary: validated.data.diagnosisSummary,
        prescriptionNotes: validated.data.prescriptionNotes,
        ...(validated.data.facilityNotes ? { facilityNotes: validated.data.facilityNotes } : {}),
        attachments: mergedAttachments,
        completedAt: now,
        lastCallStatus: 'ended',
      };

      if (isSqlConfigured()) {
        await sqlDb
          .update(healthcareAppointments)
          .set({ status: 'completed', updatedAt: now })
          .where(eq(healthcareAppointments.id, id));
      } else {
        const idx = memoryAppointments.findIndex((a) => a.id === id);
        if (idx >= 0) {
          memoryAppointments[idx] = {
            ...memoryAppointments[idx],
            ...appointmentMetaOverlay[id],
            status: 'completed',
            updatedAt: now,
          };
        }
      }

      if (existing.userId !== actor.id) {
        dispatchNotification?.({
          userId: existing.userId,
          type: 'healthcare_appointment',
          title: `تم إتمام الاستشارة الطبية (${existing.bookingCode})`,
          body: `${existing.doctorName || existing.facilityName}: ${validated.data.diagnosisSummary.slice(0, 120)}`,
          section: 'healthcare',
        });
      }

      persistStoreToDisk();
      appendAudit?.(actor.name, actor.role, 'healthcare.appointment.complete', existing.bookingCode);
      res.json({
        ok: true,
        appointment: applyAppointmentOverlay({
          ...existing,
          status: 'completed',
          updatedAt: now,
        }),
      });
    } catch {
      res.status(500).json({ error: 'تعذر حفظ خلاصة الاستشارة الطبية.' });
    }
  });

  app.post('/api/healthcare/appointments/:id/call', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    const actionRaw = String((req.body || {}).action || 'ring').trim();
    const action = actionRaw === 'join' || actionRaw === 'end' ? actionRaw : 'ring';

    try {
      const { appointment: existing, facilityOwnerId, facilityDoctors } =
        await loadAppointmentWithOwner(id);
      if (!existing) {
        res.status(404).json({ error: 'الموعد غير موجود.' });
        return;
      }

      const isAdmin = ADMIN_ROLES.has(actor.role);
      const isFacilityOwner = Boolean(facilityOwnerId && facilityOwnerId === actor.id);
      const isAssignedDoctor = isDoctorForAppointment(actor, existing, facilityDoctors);
      const isPatient = existing.userId === actor.id;
      if (!isAdmin && !isFacilityOwner && !isAssignedDoctor && !isPatient) {
        res.status(403).json({ error: 'غير مصرح لك ببدء مكالمة لهذا الموعد.' });
        return;
      }

      if (action !== 'end') {
        if (existing.status === 'cancelled') {
          res.status(400).json({ error: 'لا يمكن بدء مكالمة لموعد ملغي.' });
          return;
        }
        const overlaidExisting = applyAppointmentOverlay(existing);
        if (
          (existing.feeYer || 0) > 0 &&
          overlaidExisting.paymentStatus !== 'paid' &&
          existing.status !== 'confirmed' &&
          existing.status !== 'completed'
        ) {
          res.status(403).json({
            error: 'لا يمكن بدء الاستشارة المرئية المدفوعة قبل تأكيد الدفع واعتماد الموعد من المنشأة.',
          });
          return;
        }
      }

      const now = new Date().toISOString();
      const nextCallStatus: 'ringing' | 'active' | 'ended' =
        action === 'join' ? 'active' : action === 'end' ? 'ended' : 'ringing';

      const prevMeta = appointmentMetaOverlay[id] || {};
      appointmentMetaOverlay[id] = {
        ...prevMeta,
        lastCallStatus: nextCallStatus,
        lastCallAt: now,
      };
      if (!isSqlConfigured()) {
        const idx = memoryAppointments.findIndex((a) => a.id === id);
        if (idx >= 0) {
          memoryAppointments[idx] = {
            ...memoryAppointments[idx],
            lastCallStatus: nextCallStatus,
            lastCallAt: now,
            updatedAt: now,
          };
        }
      }

      if (action === 'ring') {
        const targetIds = new Set<string>();
        if (isPatient) {
          if (existing.doctorUserId) targetIds.add(existing.doctorUserId);
          if (facilityOwnerId && facilityOwnerId !== 'system') targetIds.add(facilityOwnerId);
        } else {
          targetIds.add(existing.userId);
        }
        targetIds.delete(actor.id);
        for (const targetUserId of targetIds) {
          dispatchNotification?.({
            userId: targetUserId,
            type: 'healthcare_call',
            title: `مكالمة فيديو مباشرة (${existing.bookingCode})`,
            body: `${actor.name} يدعوك للدخول إلى غرفة الاستشارة المرئية المباشرة.`,
            section: targetUserId === existing.doctorUserId ? 'doctor' : 'healthcare',
          });
        }
      }

      persistStoreToDisk();
      res.json({
        ok: true,
        appointment: applyAppointmentOverlay({ ...existing, updatedAt: now }),
      });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث حالة مكالمة الفيديو.' });
    }
  });

  app.get('/api/healthcare/appointments/:id/messages', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    try {
      const { appointment: existing, facilityOwnerId, facilityDoctors } =
        await loadAppointmentWithOwner(id);
      if (!existing) {
        res.status(404).json({ error: 'الموعد غير موجود.' });
        return;
      }

      const isAdmin = ADMIN_ROLES.has(actor.role);
      const isFacilityOwner = Boolean(facilityOwnerId && facilityOwnerId === actor.id);
      const isAssignedDoctor = isDoctorForAppointment(actor, existing, facilityDoctors);
      const isPatient = existing.userId === actor.id;
      if (!isAdmin && !isFacilityOwner && !isAssignedDoctor && !isPatient) {
        res.status(403).json({ error: 'غير مصرح لك بعرض رسائل هذا الموعد.' });
        return;
      }

      res.json({ ok: true, messages: existing.messages || [] });
    } catch {
      res.status(500).json({ error: 'تعذر تحميل رسائل الموعد.' });
    }
  });

  app.post('/api/healthcare/appointments/:id/messages', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    try {
      const { appointment: existing, facilityOwnerId, facilityDoctors } =
        await loadAppointmentWithOwner(id);
      if (!existing) {
        res.status(404).json({ error: 'الموعد غير موجود.' });
        return;
      }

      const isAdmin = ADMIN_ROLES.has(actor.role);
      const isFacilityOwner = Boolean(facilityOwnerId && facilityOwnerId === actor.id);
      const isAssignedDoctor = isDoctorForAppointment(actor, existing, facilityDoctors);
      const isPatient = existing.userId === actor.id;
      if (!isAdmin && !isFacilityOwner && !isAssignedDoctor && !isPatient) {
        res.status(403).json({ error: 'غير مصرح لك بالمراسلة في هذا الموعد.' });
        return;
      }

      const senderRole: AppointmentMessage['senderRole'] = isAssignedDoctor
        ? 'doctor'
        : isFacilityOwner
          ? 'facility'
          : isAdmin
            ? 'admin'
            : 'patient';

      const validated = validateAppointmentMessageInput(
        (req.body || {}) as Record<string, unknown>,
        senderRole
      );
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const now = new Date().toISOString();
      const message: AppointmentMessage = {
        id: makeId('hmsg'),
        senderId: actor.id,
        senderName:
          senderRole === 'facility'
            ? existing.facilityName
            : senderRole === 'doctor'
              ? existing.doctorName || actor.name
              : actor.name || (senderRole === 'admin' ? 'إدارة المنصة' : existing.patientName),
        senderRole,
        body: validated.body,
        ...(validated.attachments.length > 0 ? { attachments: validated.attachments } : {}),
        createdAt: now,
      };

      const prevMeta = appointmentMetaOverlay[id] || {};
      const nextMessages = [...(prevMeta.messages || existing.messages || []), message].slice(-80);
      const nextAttachments =
        validated.attachments.length > 0
          ? [...(prevMeta.attachments || existing.attachments || []), ...validated.attachments].slice(-25)
          : prevMeta.attachments || existing.attachments || [];

      appointmentMetaOverlay[id] = {
        ...prevMeta,
        attachments: nextAttachments,
        messages: nextMessages,
      };

      if (!isSqlConfigured()) {
        const idx = memoryAppointments.findIndex((a) => a.id === id);
        if (idx >= 0) {
          memoryAppointments[idx] = {
            ...memoryAppointments[idx],
            attachments: nextAttachments,
            messages: nextMessages,
            updatedAt: now,
          };
        }
      }

      if (senderRole === 'patient') {
        if (facilityOwnerId && facilityOwnerId !== 'system' && facilityOwnerId !== actor.id) {
          dispatchNotification?.({
            userId: facilityOwnerId,
            type: 'healthcare_message',
            title: `رسالة من المريض (${existing.bookingCode})`,
            body: `${existing.patientName}: ${validated.body.slice(0, 110)}`,
            section: 'healthcare',
          });
        }
        if (
          existing.doctorUserId &&
          existing.doctorUserId !== actor.id &&
          existing.doctorUserId !== facilityOwnerId
        ) {
          dispatchNotification?.({
            userId: existing.doctorUserId,
            type: 'healthcare_message',
            title: `رسالة/مرفق جديد من المريض (${existing.bookingCode})`,
            body: `${existing.patientName}: ${validated.body.slice(0, 110)}`,
            section: 'doctor',
          });
        }
      } else if (existing.userId !== actor.id) {
        dispatchNotification?.({
          userId: existing.userId,
          type: 'healthcare_message',
          title: `رسالة جديدة من ${message.senderName}`,
          body: `${validated.body.slice(0, 120)}`,
          section: 'healthcare',
        });
      }

      persistStoreToDisk();
      res.status(201).json({
        ok: true,
        message,
        messages: nextMessages,
        appointment: applyAppointmentOverlay({
          ...existing,
          attachments: nextAttachments,
          messages: nextMessages,
          updatedAt: now,
        }),
      });
    } catch {
      res.status(500).json({ error: 'تعذر إرسال الرسالة حالياً.' });
    }
  });

  // ==================== JOBS CONFIG & ADMIN STATS ====================

  app.get('/api/jobs/config', (req, res) => {
    const config = readJobsConfig();
    const actor = getOptionalActor?.(req) || null;
    if (!actor) {
      res.json({ ok: true, config });
      return;
    }
    const isAdmin = ADMIN_ROLES.has(actor.role);
    const quotaRaw = deps.getUserJobsQuota?.(actor.id) || { publishedCount: 0 };
    const freeLimit = Math.max(0, Math.min(20, Math.round(config.freeAdsPerUser ?? 1)));
    const existingCount = isSqlConfigured()
      ? 0
      : memoryJobs.filter((j) => j.posterId === actor.id).length;
    const consumedFloor = quotaRaw.freeAdConsumedAt && freeLimit <= 1 ? freeLimit : 0;
    const publishedCount = Math.max(quotaRaw.publishedCount || 0, existingCount, consumedFloor);
    const freeAdsRemaining = isAdmin ? freeLimit : Math.max(0, freeLimit - publishedCount);
    res.json({
      ok: true,
      config,
      quota: {
        freeAdsPerUser: freeLimit,
        publishedCount,
        freeAdsRemaining,
        isFirstFreeAd: !isAdmin && freeAdsRemaining > 0,
        isAdminFree: isAdmin && config.allowFreeForAdmins,
        postingFeeYer: config.postingFeeYer,
        durationDays: config.defaultDurationDays,
      },
    });
  });

  app.patch('/api/admin/jobs/config', (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!ADMIN_ROLES.has(actor.role)) {
      res.status(403).json({ error: 'هذه الإعدادات مخصصة للإدارة فقط.' });
      return;
    }

    const current = readJobsConfig();
    const merged = { ...current, ...(req.body || {}) };
    const validated = validateJobsConfigInput(merged);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    writeJobsConfig(validated.data);
    appendAudit?.(
      actor.name,
      actor.role,
      'jobs.config.update',
      `رسوم: ${validated.data.postingFeeYer} ر.ي | مميز: ${validated.data.featuredFeeYer} ر.ي`
    );
    res.json({ ok: true, config: validated.data });
  });

  app.get('/api/admin/jobs/stats', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;
    if (!ADMIN_ROLES.has(actor.role)) {
      res.status(403).json({ error: 'غير مصرح.' });
      return;
    }

    try {
      await ensureCommunityTablesAndSeed();
      const rawList = isSqlConfigured()
        ? (await sqlDb.select().from(jobListings)).map(mapJobRow)
        : memoryJobs.map(applyJobMetaOverlay);

      const now = Date.now();
      let active = 0;
      let pendingReview = 0;
      let expired = 0;
      let featured = 0;
      let totalRevenueYer = 0;
      let totalApplicants = 0;

      for (const j of rawList) {
        const enriched = enrichJobWithLifecycle(j, now);
        totalApplicants += enriched.applicantsCount || 0;
        if (enriched.featured) featured += 1;
        if (enriched.approvalStatus === 'pending_review') pendingReview += 1;
        if (enriched.isExpired) expired += 1;
        if (
          enriched.status === 'open' &&
          !enriched.isExpired &&
          enriched.approvalStatus !== 'pending_review' &&
          enriched.approvalStatus !== 'rejected'
        ) {
          active += 1;
        }
        if (enriched.paymentStatus === 'paid_wallet' || enriched.paymentStatus === 'verified') {
          totalRevenueYer += enriched.totalFeeYer || 0;
        }
      }

      res.json({
        ok: true,
        stats: {
          total: rawList.length,
          active,
          pendingReview,
          expired,
          featured,
          totalRevenueYer,
          totalApplicants,
        },
        config: readJobsConfig(),
      });
    } catch {
      res.status(500).json({ error: 'تعذر احتساب إحصائيات الوظائف.' });
    }
  });

  // ==================== JOB LISTINGS ====================

  app.get('/api/jobs', async (req, res) => {
    try {
      await ensureCommunityTablesAndSeed();
      const actor = getOptionalActor?.(req) || null;
      const category = String(req.query.category || '').trim();
      const workType = String(req.query.workType || '').trim();
      const governorate = String(req.query.governorate || '').trim();
      const openOnly = req.query.openOnly === 'true';
      const featuredOnly = req.query.featuredOnly === 'true';
      const closingSoon = req.query.closingSoon === 'true';
      const includeAll = req.query.includeAll === 'true';
      const mine = req.query.mine === 'true';
      const sort = String(req.query.sort || 'newest').trim();
      const q = String(req.query.q || '').trim().toLowerCase();

      if (mine && !actor) {
        res.status(401).json({ error: 'يرجى تسجيل الدخول لعرض وظائفك المنشورة.' });
        return;
      }

      const rawList = isSqlConfigured()
        ? (
            await sqlDb
              .select()
              .from(jobListings)
              .orderBy(desc(jobListings.verified), desc(jobListings.createdAt))
          ).map(mapJobRow)
        : memoryJobs.map(applyJobMetaOverlay);

      const now = Date.now();
      const list = rawList.map((j) => enrichJobWithLifecycle(j, now));
      const isAdmin = Boolean(actor && ADMIN_ROLES.has(actor.role));

      const filtered = list.filter((j) => {
        if (mine && actor) {
          return isAdmin ? true : j.posterId === actor.id;
        }
        if (includeAll && isAdmin) {
          // Admin sees all statuses, expired, pending review
        } else {
          const isOwner = Boolean(actor && j.posterId === actor.id);
          if (!isAdmin && !isOwner) {
            if (j.isExpired) return false;
            if (j.approvalStatus === 'pending_review' || j.approvalStatus === 'rejected') {
              return false;
            }
            if (j.status === 'closed') return false;
          }
        }
        if (openOnly && (j.status !== 'open' || j.isExpired)) return false;
        if (featuredOnly && !j.featured) return false;
        if (closingSoon && (j.daysRemaining === null || j.daysRemaining === undefined || j.daysRemaining > 3 || j.isExpired)) {
          return false;
        }
        if (category && category !== 'all' && j.category !== category) return false;
        if (workType && workType !== 'all' && j.workType !== workType) return false;
        if (governorate && governorate !== 'all' && j.governorate !== governorate) return false;
        if (q) {
          const hay = [
            j.title,
            j.companyName,
            j.description,
            j.governorate,
            j.district || '',
            j.requirements.join(' '),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      filtered.sort((a, b) => {
        // Featured always pinned first on public browse
        if (!includeAll && !mine && Boolean(a.featured) !== Boolean(b.featured)) {
          return a.featured ? -1 : 1;
        }
        if (sort === 'deadline') {
          const ad = a.daysRemaining ?? 9999;
          const bd = b.daysRemaining ?? 9999;
          return ad - bd;
        }
        if (sort === 'salary') {
          const as = a.salaryMaxYer ?? a.salaryMinYer ?? 0;
          const bs = b.salaryMaxYer ?? b.salaryMinYer ?? 0;
          return bs - as;
        }
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      });

      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, jobs: filtered, config: readJobsConfig() });
    } catch {
      res.status(500).json({ error: 'تعذر تحميل إعلانات الوظائف حالياً.' });
    }
  });

  app.post('/api/jobs', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const config = readJobsConfig();
    const isAdmin = ADMIN_ROLES.has(actor.role);
    if (!config.enabled && !isAdmin) {
      res.status(403).json({ error: 'نشر إعلانات الوظائف متوقف مؤقتاً من قبل الإدارة.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const validated = validateJobInput(body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const requestedDuration = Math.round(Number(body.durationDays));
    const durationDays = config.allowedDurationsDays.includes(requestedDuration)
      ? requestedDuration
      : config.defaultDurationDays;

    const requestedFeatured = Boolean(body.featured);
    await ensureCommunityTablesAndSeed();

    const freeLimit = Math.max(0, Math.min(20, Math.round(config.freeAdsPerUser ?? 1)));
    const quotaRaw = deps.getUserJobsQuota?.(actor.id) || { publishedCount: 0 };
    let existingUserJobsCount = 0;
    if (!isAdmin) {
      if (isSqlConfigured()) {
        const rows = await sqlDb
          .select({ id: jobListings.id })
          .from(jobListings)
          .where(eq(jobListings.posterId, actor.id));
        existingUserJobsCount = rows.length;
      } else {
        existingUserJobsCount = memoryJobs.filter((j) => j.posterId === actor.id).length;
      }
    }
    const consumedFloor = quotaRaw.freeAdConsumedAt && freeLimit <= 1 ? freeLimit : 0;
    const effectivePublished = Math.max(
      quotaRaw.publishedCount || 0,
      existingUserJobsCount,
      consumedFloor
    );
    const isFirstFreeAd = !isAdmin && freeLimit > effectivePublished;

    const { feeYer, featuredFeeYer, totalFeeYer } = computeJobFeeSummary({
      config,
      featured: requestedFeatured,
      isAdmin,
      isFirstFreeAd,
    });

    let paymentMethod: JobPaymentMethod = 'free';
    let paymentStatus: JobPaymentStatus = 'free';
    let paymentRef = isFirstFreeAd ? 'FREE-FIRST-AD' : '';

    if (totalFeeYer > 0) {
      const reqMethod = String(body.paymentMethod || '').trim();
      if (reqMethod === 'wallet' && config.allowWalletPayment && chargeJobPostingFee) {
        paymentMethod = 'wallet';
        const refCode = `JOB-${Date.now().toString(36).toUpperCase()}`;
        const chargeResult = await chargeJobPostingFee({
          userId: actor.id,
          amountYer: totalFeeYer,
          referenceCode: refCode,
          note: `رسوم نشر إعلان وظيفة: ${validated.data.title} (${durationDays} يوم${requestedFeatured ? ' + مميز' : ''})`,
        });
        if (!chargeResult.ok) {
          res.status(400).json({ error: chargeResult.error });
          return;
        }
        paymentStatus = 'paid_wallet';
        paymentRef = refCode;
      } else if (reqMethod === 'transfer_ref' && config.allowManualTransferRef) {
        const cleanRef = cleanText(body.paymentRef, 80);
        if (cleanRef.length < 4) {
          res.status(400).json({ error: 'يرجى إدخال رقم حوالة/سند دفع صحيح (4 خانات على الأقل).' });
          return;
        }
        paymentMethod = 'transfer_ref';
        paymentStatus = 'pending_transfer';
        paymentRef = cleanRef;
      } else {
        res.status(402).json({
          error: isFirstFreeAd
            ? `إعلانك الأول مجاني. رسوم التمييز المطلوبة: ${totalFeeYer.toLocaleString('en-US')} ر.ي.`
            : `أول إعلان وظيفة مجاني فقط. رسوم نشر هذا الإعلان ${totalFeeYer.toLocaleString('en-US')} ر.ي (لمدة ${durationDays} يوماً ويُحذف تلقائياً إن لم يُجدد).`,
        });
        return;
      }
    }

    const approvalStatus: JobApprovalStatus = isAdmin
      ? 'approved'
      : config.requireAdminApproval || paymentStatus === 'pending_transfer'
        ? 'pending_review'
        : 'approved';

    try {
      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();
      const expiresAt = computeJobExpiryIso(durationDays, nowMs);
      const deadline = validated.data.deadline || expiresAt.slice(0, 10);

      const job: JobListing = {
        id: makeId('job'),
        posterId: actor.id,
        companyName: validated.data.companyName,
        companyLogo: validated.data.companyLogo || undefined,
        title: validated.data.title,
        category: validated.data.category,
        workType: validated.data.workType,
        governorate: validated.data.governorate,
        district: validated.data.district || undefined,
        salaryMinYer: validated.data.salaryMinYer,
        salaryMaxYer: validated.data.salaryMaxYer,
        salaryNegotiable: validated.data.salaryNegotiable,
        description: validated.data.description,
        requirements: validated.data.requirements,
        experienceRequired: validated.data.experienceRequired || undefined,
        educationLevel: validated.data.educationLevel || undefined,
        contactPhone: validated.data.contactPhone || undefined,
        contactEmail: validated.data.contactEmail || undefined,
        deadline,
        durationDays,
        expiresAt,
        featured: requestedFeatured,
        approvalStatus,
        feeYer,
        featuredFeeYer,
        totalFeeYer,
        paymentStatus,
        paymentMethod,
        paymentRef: paymentRef || undefined,
        verified: isAdmin,
        status: 'open',
        applicantsCount: 0,
        createdAt: now,
        updatedAt: now,
      };

      saveJobMeta(job);

      if (isSqlConfigured()) {
        await sqlDb.insert(jobListings).values({
          id: job.id,
          posterId: job.posterId,
          companyName: job.companyName,
          companyLogo: job.companyLogo || null,
          title: job.title,
          category: job.category,
          workType: job.workType,
          governorate: job.governorate,
          district: job.district || null,
          salaryMinYer: job.salaryMinYer ?? null,
          salaryMaxYer: job.salaryMaxYer ?? null,
          salaryNegotiable: job.salaryNegotiable,
          description: job.description,
          requirements: job.requirements,
          contactPhone: job.contactPhone || null,
          contactEmail: job.contactEmail || null,
          deadline: job.deadline || null,
          verified: job.verified,
          status: job.status,
          applicantsCount: 0,
          createdAt: job.createdAt,
          updatedAt: job.updatedAt,
        });
      } else {
        memoryJobs.unshift(job);
      }

      if (!isAdmin) {
        await deps.markUserJobPublished?.({
          userId: actor.id,
          publishedCount: effectivePublished + 1,
          consumedFreeSlot: isFirstFreeAd,
          nowIso: now,
        });
      }

      persistStoreToDisk();
      appendAudit?.(
        actor.name,
        actor.role,
        'jobs.listing.create',
        `${job.title} | ${durationDays} يوم | ${isFirstFreeAd ? 'إعلان أول مجاني' : `رسوم: ${totalFeeYer} ر.ي`}`
      );
      res.status(201).json({
        ok: true,
        job: enrichJobWithLifecycle(job, nowMs),
        isFirstFreeAd,
        chargedFeeYer: totalFeeYer,
      });
    } catch {
      res.status(500).json({ error: 'تعذر نشر إعلان الوظيفة حالياً.' });
    }
  });

  app.post('/api/jobs/:id/renew', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;
    const config = readJobsConfig();
    const isAdmin = ADMIN_ROLES.has(actor.role);

    try {
      await ensureCommunityTablesAndSeed();
      const existing = isSqlConfigured()
        ? (
            await sqlDb.select().from(jobListings).where(eq(jobListings.id, id)).limit(1)
          ).map(mapJobRow)[0] || null
        : memoryJobs.find((j) => j.id === id)
          ? applyJobMetaOverlay(memoryJobs.find((j) => j.id === id)!)
          : null;

      if (!existing) {
        res.status(404).json({ error: 'إعلان الوظيفة غير موجود.' });
        return;
      }
      if (existing.posterId !== actor.id && !isAdmin) {
        res.status(403).json({ error: 'غير مصرح لك بتجديد هذا الإعلان.' });
        return;
      }

      const reqDays = Math.round(Number(body.durationDays));
      const durationDays = config.allowedDurationsDays.includes(reqDays)
        ? reqDays
        : config.defaultDurationDays;

      const requestedFeatured =
        typeof body.featured === 'boolean' ? body.featured : Boolean(existing.featured);
      const { feeYer, featuredFeeYer, totalFeeYer } = computeJobFeeSummary({
        config,
        featured: requestedFeatured,
        isAdmin,
      });

      let paymentStatus: JobPaymentStatus = 'free';
      let paymentRef = existing.paymentRef;

      if (totalFeeYer > 0) {
        if (config.allowWalletPayment && chargeJobPostingFee) {
          const refCode = `JOBR-${Date.now().toString(36).toUpperCase()}`;
          const charge = await chargeJobPostingFee({
            userId: actor.id,
            amountYer: totalFeeYer,
            referenceCode: refCode,
            note: `تجديد إعلان وظيفة: ${existing.title} (+${durationDays} يوم)`,
          });
          if (!charge.ok) {
            res.status(400).json({ error: charge.error });
            return;
          }
          paymentStatus = 'paid_wallet';
          paymentRef = refCode;
        } else {
          res.status(400).json({ error: 'يتعذر التجديد حالياً لأن الدفع من المحفظة غير متاح.' });
          return;
        }
      }

      const currentExpiryMs = existing.expiresAt ? Date.parse(existing.expiresAt) : 0;
      const baseMs = Math.max(Date.now(), Number.isFinite(currentExpiryMs) ? currentExpiryMs : 0);
      const expiresAt = computeJobExpiryIso(durationDays, baseMs);
      const deadline = expiresAt.slice(0, 10);
      const updatedAt = new Date().toISOString();

      const next: JobListing = {
        ...existing,
        durationDays,
        expiresAt,
        deadline,
        featured: requestedFeatured,
        status: 'open',
        feeYer: (existing.feeYer || 0) + feeYer,
        featuredFeeYer: (existing.featuredFeeYer || 0) + featuredFeeYer,
        totalFeeYer: (existing.totalFeeYer || 0) + totalFeeYer,
        paymentStatus: totalFeeYer > 0 ? paymentStatus : existing.paymentStatus || 'free',
        paymentRef,
        updatedAt,
      };

      saveJobMeta(next);
      if (isSqlConfigured()) {
        await sqlDb
          .update(jobListings)
          .set({ status: next.status, deadline: next.deadline || null, updatedAt })
          .where(eq(jobListings.id, id));
      } else {
        const idx = memoryJobs.findIndex((j) => j.id === id);
        if (idx >= 0) memoryJobs[idx] = next;
      }

      persistStoreToDisk();
      appendAudit?.(actor.name, actor.role, 'jobs.listing.renew', `${next.title} (+${durationDays} يوم)`);
      res.json({ ok: true, job: enrichJobWithLifecycle(next) });
    } catch {
      res.status(500).json({ error: 'تعذر تجديد إعلان الوظيفة حالياً.' });
    }
  });

  app.patch('/api/jobs/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    try {
      await ensureCommunityTablesAndSeed();
      let existing: JobListing | null = null;
      if (isSqlConfigured()) {
        const rows = await sqlDb
          .select()
          .from(jobListings)
          .where(eq(jobListings.id, id))
          .limit(1);
        existing = rows[0] ? mapJobRow(rows[0]) : null;
      } else {
        const found = memoryJobs.find((j) => j.id === id) || null;
        existing = found ? applyJobMetaOverlay(found) : null;
      }

      if (!existing) {
        res.status(404).json({ error: 'إعلان الوظيفة غير موجود.' });
        return;
      }

      const isAdmin = ADMIN_ROLES.has(actor.role);
      if (existing.posterId !== actor.id && !isAdmin) {
        res.status(403).json({ error: 'غير مصرح لك بتعديل هذا الإعلان.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const status =
        typeof body.status === 'string' && VALID_JOB_STATUS.has(body.status)
          ? (body.status as JobStatus)
          : existing.status;
      const verified =
        isAdmin && typeof body.verified === 'boolean' ? body.verified : existing.verified;
      const featured =
        isAdmin && typeof body.featured === 'boolean' ? body.featured : existing.featured;
      const approvalStatus =
        isAdmin && typeof body.approvalStatus === 'string' && VALID_JOB_APPROVAL.has(body.approvalStatus)
          ? (body.approvalStatus as JobApprovalStatus)
          : existing.approvalStatus || 'approved';
      const paymentStatus =
        isAdmin && typeof body.paymentStatus === 'string' && VALID_JOB_PAYMENT.has(body.paymentStatus)
          ? (body.paymentStatus as JobPaymentStatus)
          : existing.paymentStatus || 'free';
      const adminNote =
        isAdmin && typeof body.adminNote === 'string'
          ? cleanText(body.adminNote, 300)
          : existing.adminNote;

      let contentEdits: Partial<JobListing> = {};
      const hasContentEdits =
        body.title !== undefined ||
        body.companyName !== undefined ||
        body.category !== undefined ||
        body.workType !== undefined ||
        body.governorate !== undefined ||
        body.district !== undefined ||
        body.salaryMinYer !== undefined ||
        body.salaryMaxYer !== undefined ||
        body.salaryNegotiable !== undefined ||
        body.description !== undefined ||
        body.requirements !== undefined ||
        body.experienceRequired !== undefined ||
        body.educationLevel !== undefined ||
        body.contactPhone !== undefined ||
        body.contactEmail !== undefined;

      if (hasContentEdits) {
        const mergedForValidation = {
          ...existing,
          ...body,
          requirements:
            body.requirements !== undefined
              ? body.requirements
              : existing.requirements,
        };
        const validated = validateJobInput(mergedForValidation);
        if (!validated.ok) {
          res.status(400).json({ error: validated.error });
          return;
        }
        contentEdits = {
          companyName: validated.data.companyName,
          companyLogo: validated.data.companyLogo || undefined,
          title: validated.data.title,
          category: validated.data.category,
          workType: validated.data.workType,
          governorate: validated.data.governorate,
          district: validated.data.district || undefined,
          salaryMinYer: validated.data.salaryMinYer,
          salaryMaxYer: validated.data.salaryMaxYer,
          salaryNegotiable: validated.data.salaryNegotiable,
          description: validated.data.description,
          requirements: validated.data.requirements,
          experienceRequired: validated.data.experienceRequired || undefined,
          educationLevel: validated.data.educationLevel || undefined,
          contactPhone: validated.data.contactPhone || undefined,
          contactEmail: validated.data.contactEmail || undefined,
        };
      }

      let expiresAt = existing.expiresAt;
      let deadline = existing.deadline;
      let durationDays = existing.durationDays;

      if (isAdmin && body.durationDays !== undefined) {
        const nextDur = Math.round(Number(body.durationDays));
        if (Number.isFinite(nextDur) && nextDur >= 1 && nextDur <= 365) {
          durationDays = nextDur;
          const createdMs = Date.parse(existing.createdAt) || Date.now();
          expiresAt = computeJobExpiryIso(nextDur, createdMs);
          deadline = expiresAt.slice(0, 10);
        }
      }

      if (isAdmin && body.extendDays !== undefined) {
        const addDays = Math.round(Number(body.extendDays));
        if (Number.isFinite(addDays) && addDays >= 1 && addDays <= 365) {
          const curMs = existing.expiresAt ? Date.parse(existing.expiresAt) : 0;
          const baseMs = Math.max(Date.now(), Number.isFinite(curMs) ? curMs : 0);
          expiresAt = computeJobExpiryIso(addDays, baseMs);
          deadline = expiresAt.slice(0, 10);
          durationDays = (existing.durationDays || 30) + addDays;
        }
      }

      if (isAdmin && typeof body.deadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.deadline.trim())) {
        deadline = body.deadline.trim();
        expiresAt = `${deadline}T23:59:59.999Z`;
      }

      const updatedAt = new Date().toISOString();
      const next: JobListing = {
        ...existing,
        ...contentEdits,
        status,
        verified,
        featured,
        approvalStatus,
        paymentStatus,
        adminNote,
        expiresAt,
        deadline,
        durationDays,
        updatedAt,
      };

      saveJobMeta(next);

      if (isSqlConfigured()) {
        await sqlDb
          .update(jobListings)
          .set({
            companyName: next.companyName,
            title: next.title,
            category: next.category,
            workType: next.workType,
            governorate: next.governorate,
            district: next.district || null,
            salaryMinYer: next.salaryMinYer ?? null,
            salaryMaxYer: next.salaryMaxYer ?? null,
            salaryNegotiable: next.salaryNegotiable,
            description: next.description,
            requirements: next.requirements,
            contactPhone: next.contactPhone || null,
            contactEmail: next.contactEmail || null,
            status,
            verified,
            deadline: deadline || null,
            updatedAt,
          })
          .where(eq(jobListings.id, id));
      } else {
        const idx = memoryJobs.findIndex((j) => j.id === id);
        if (idx >= 0) memoryJobs[idx] = next;
      }

      persistStoreToDisk();

      if (isAdmin && approvalStatus !== existing.approvalStatus && existing.posterId !== 'system') {
        dispatchNotification?.({
          userId: existing.posterId,
          type: 'job_approval',
          title:
            approvalStatus === 'approved'
              ? `تم اعتماد ونشر وظيفتك: ${existing.title}`
              : `تحديث حول إعلان الوظيفة: ${existing.title}`,
          body:
            approvalStatus === 'approved'
              ? 'أصبح الإعلان ظاهراً الآن للمتقدمين في قسم الوظائف.'
              : adminNote || 'يرجى مراجعة ملاحظات الإدارة حول الإعلان.',
          section: 'jobs',
        });
      }

      res.json({ ok: true, job: enrichJobWithLifecycle(next) });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث حالة الوظيفة.' });
    }
  });

  app.delete('/api/jobs/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    try {
      await ensureCommunityTablesAndSeed();
      let existing: JobListing | null = null;
      if (isSqlConfigured()) {
        const rows = await sqlDb
          .select()
          .from(jobListings)
          .where(eq(jobListings.id, id))
          .limit(1);
        existing = rows[0] ? mapJobRow(rows[0]) : null;
      } else {
        existing = memoryJobs.find((j) => j.id === id) || null;
      }

      if (!existing) {
        res.status(404).json({ error: 'إعلان الوظيفة غير موجود.' });
        return;
      }
      if (existing.posterId !== actor.id && !ADMIN_ROLES.has(actor.role)) {
        res.status(403).json({ error: 'غير مصرح لك بحذف هذا الإعلان.' });
        return;
      }

      delete jobsMetaOverlay[id];
      if (isSqlConfigured()) {
        await sqlDb.delete(jobApplications).where(eq(jobApplications.jobId, id));
        await sqlDb.delete(jobListings).where(eq(jobListings.id, id));
      } else {
        const idx = memoryJobs.findIndex((j) => j.id === id);
        if (idx >= 0) memoryJobs.splice(idx, 1);
      }

      persistStoreToDisk();
      appendAudit?.(actor.name, actor.role, 'jobs.listing.delete', existing.title);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'تعذر حذف إعلان الوظيفة.' });
    }
  });

  // ==================== JOB APPLICATIONS ====================

  app.post('/api/jobs/:id/apply', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const jobId = String(req.params.id || '').trim();
    const validated = validateJobApplicationInput((req.body || {}) as Record<string, unknown>);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    try {
      await ensureCommunityTablesAndSeed();
      let job: JobListing | null = null;
      if (isSqlConfigured()) {
        const rows = await sqlDb
          .select()
          .from(jobListings)
          .where(eq(jobListings.id, jobId))
          .limit(1);
        job = rows[0] ? mapJobRow(rows[0]) : null;
      } else {
        const found = memoryJobs.find((j) => j.id === jobId) || null;
        job = found ? applyJobMetaOverlay(found) : null;
      }

      if (!job) {
        res.status(404).json({ error: 'الوظيفة غير موجودة.' });
        return;
      }
      const enriched = enrichJobWithLifecycle(job);
      if (enriched.status !== 'open' || enriched.isExpired || enriched.approvalStatus !== 'approved') {
        res.status(400).json({ error: 'التقديم على هذه الوظيفة غير متاح حالياً.' });
        return;
      }

      if (isSqlConfigured()) {
        const dup = await sqlDb
          .select({ id: jobApplications.id })
          .from(jobApplications)
          .where(and(eq(jobApplications.jobId, jobId), eq(jobApplications.applicantUserId, actor.id)))
          .limit(1);
        if (dup.length > 0) {
          res.status(409).json({ error: 'لقد قدّمت بالفعل على هذه الوظيفة مسبقاً.' });
          return;
        }
      } else {
        const dup = memoryJobApps.find(
          (a) => a.jobId === jobId && a.applicantUserId === actor.id
        );
        if (dup) {
          res.status(409).json({ error: 'لقد قدّمت بالفعل على هذه الوظيفة مسبقاً.' });
          return;
        }
      }

      const now = new Date().toISOString();
      const application: JobApplication = {
        id: makeId('japp'),
        jobId: job.id,
        jobTitle: job.title,
        companyName: job.companyName,
        applicantUserId: actor.id,
        fullName: validated.data.fullName,
        phone: validated.data.phone,
        email: validated.data.email || undefined,
        city: validated.data.city,
        experienceYears: validated.data.experienceYears,
        coverMessage: validated.data.coverMessage,
        resumeUrl: validated.data.resumeUrl || undefined,
        status: 'submitted',
        createdAt: now,
        updatedAt: now,
      };

      if (isSqlConfigured()) {
        await sqlDb.insert(jobApplications).values({
          id: application.id,
          jobId: application.jobId,
          jobTitle: application.jobTitle,
          companyName: application.companyName,
          applicantUserId: application.applicantUserId,
          fullName: application.fullName,
          phone: application.phone,
          email: application.email || null,
          city: application.city,
          experienceYears: application.experienceYears,
          coverMessage: application.coverMessage,
          resumeUrl: application.resumeUrl || null,
          status: application.status,
          createdAt: application.createdAt,
          updatedAt: application.updatedAt,
        });
        await sqlDb
          .update(jobListings)
          .set({
            applicantsCount: sql`${jobListings.applicantsCount} + 1`,
            updatedAt: now,
          })
          .where(eq(jobListings.id, job.id));
      } else {
        memoryJobApps.unshift(application);
        const memJob = memoryJobs.find((j) => j.id === job!.id);
        if (memJob) memJob.applicantsCount += 1;
      }

      if (job.posterId && job.posterId !== 'system' && job.posterId !== actor.id) {
        dispatchNotification?.({
          userId: job.posterId,
          type: 'job_application',
          title: `متقدم جديد لوظيفة: ${job.title}`,
          body: `${application.fullName} — خبرة ${application.experienceYears} سنوات (${application.city})`,
          section: 'jobs',
        });
      }

      persistStoreToDisk();
      appendAudit?.(actor.name, actor.role, 'jobs.application.create', job.title);
      res.status(201).json({ ok: true, application });
    } catch {
      res.status(500).json({ error: 'تعذر إرسال طلب التقديم حالياً.' });
    }
  });

  app.get('/api/jobs/applications', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const scope = String(req.query.scope || 'mine');
    const jobIdFilter = String(req.query.jobId || '').trim();
    const isAdmin = ADMIN_ROLES.has(actor.role);

    try {
      await ensureCommunityTablesAndSeed();
      if (isSqlConfigured()) {
        if (scope === 'mine') {
          const rows = await sqlDb
            .select()
            .from(jobApplications)
            .where(eq(jobApplications.applicantUserId, actor.id))
            .orderBy(desc(jobApplications.createdAt));
          res.json({ ok: true, applications: rows.map(mapJobAppRow) });
          return;
        }

        if (jobIdFilter) {
          const jRows = await sqlDb
            .select({ posterId: jobListings.posterId })
            .from(jobListings)
            .where(eq(jobListings.id, jobIdFilter))
            .limit(1);
          if (!jRows[0]) {
            res.status(404).json({ error: 'الوظيفة غير موجودة.' });
            return;
          }
          if (jRows[0].posterId !== actor.id && !isAdmin) {
            res.status(403).json({ error: 'غير مصرح لك بعرض المتقدمين لهذه الوظيفة.' });
            return;
          }
          const rows = await sqlDb
            .select()
            .from(jobApplications)
            .where(eq(jobApplications.jobId, jobIdFilter))
            .orderBy(desc(jobApplications.createdAt));
          res.json({ ok: true, applications: rows.map(mapJobAppRow) });
          return;
        }

        if (isAdmin) {
          const rows = await sqlDb
            .select()
            .from(jobApplications)
            .orderBy(desc(jobApplications.createdAt))
            .limit(120);
          res.json({ ok: true, applications: rows.map(mapJobAppRow) });
          return;
        }

        const ownedJobs = await sqlDb
          .select({ id: jobListings.id })
          .from(jobListings)
          .where(eq(jobListings.posterId, actor.id));
        const ownedIds = ownedJobs.map((j) => j.id);
        if (ownedIds.length === 0) {
          res.json({ ok: true, applications: [] });
          return;
        }
        const rows = await sqlDb
          .select()
          .from(jobApplications)
          .where(inArray(jobApplications.jobId, ownedIds))
          .orderBy(desc(jobApplications.createdAt));
        res.json({ ok: true, applications: rows.map(mapJobAppRow) });
        return;
      }

      if (scope === 'mine') {
        res.json({
          ok: true,
          applications: memoryJobApps.filter((a) => a.applicantUserId === actor.id),
        });
      } else {
        const ownedIds = new Set(
          memoryJobs.filter((j) => isAdmin || j.posterId === actor.id).map((j) => j.id)
        );
        res.json({
          ok: true,
          applications: memoryJobApps.filter(
            (a) => ownedIds.has(a.jobId) && (!jobIdFilter || a.jobId === jobIdFilter)
          ),
        });
      }
    } catch {
      res.status(500).json({ error: 'تعذر تحميل طلبات التقديم.' });
    }
  });

  app.patch('/api/jobs/applications/:id/status', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    const nextStatus = String((req.body || {}).status || '').trim();
    if (!VALID_APP_STATUS.has(nextStatus)) {
      res.status(400).json({ error: 'حالة طلب التقديم غير صالحة.' });
      return;
    }

    try {
      await ensureCommunityTablesAndSeed();
      let existing: JobApplication | null = null;
      let posterId = '';
      if (isSqlConfigured()) {
        const rows = await sqlDb
          .select()
          .from(jobApplications)
          .where(eq(jobApplications.id, id))
          .limit(1);
        existing = rows[0] ? mapJobAppRow(rows[0]) : null;
        if (existing) {
          const jRows = await sqlDb
            .select({ posterId: jobListings.posterId })
            .from(jobListings)
            .where(eq(jobListings.id, existing.jobId))
            .limit(1);
          posterId = jRows[0]?.posterId || '';
        }
      } else {
        existing = memoryJobApps.find((a) => a.id === id) || null;
        if (existing) {
          posterId = memoryJobs.find((j) => j.id === existing!.jobId)?.posterId || '';
        }
      }

      if (!existing) {
        res.status(404).json({ error: 'طلب التقديم غير موجود.' });
        return;
      }

      if (posterId !== actor.id && !ADMIN_ROLES.has(actor.role)) {
        res.status(403).json({ error: 'غير مصرح لك بتحديث حالة هذا المتقدم.' });
        return;
      }

      const updatedAt = new Date().toISOString();
      if (isSqlConfigured()) {
        await sqlDb
          .update(jobApplications)
          .set({ status: nextStatus, updatedAt })
          .where(eq(jobApplications.id, id));
      } else {
        existing.status = nextStatus as JobApplicationStatus;
        existing.updatedAt = updatedAt;
      }

      persistStoreToDisk();
      res.json({ ok: true, application: { ...existing, status: nextStatus, updatedAt } });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث حالة المتقدم.' });
    }
  });

  app.delete('/api/jobs/applications/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    try {
      await ensureCommunityTablesAndSeed();
      let existing: JobApplication | null = null;
      let posterId = '';
      if (isSqlConfigured()) {
        const rows = await sqlDb
          .select()
          .from(jobApplications)
          .where(eq(jobApplications.id, id))
          .limit(1);
        existing = rows[0] ? mapJobAppRow(rows[0]) : null;
        if (existing) {
          const jRows = await sqlDb
            .select({ posterId: jobListings.posterId })
            .from(jobListings)
            .where(eq(jobListings.id, existing.jobId))
            .limit(1);
          posterId = jRows[0]?.posterId || '';
        }
      } else {
        existing = memoryJobApps.find((a) => a.id === id) || null;
        if (existing) {
          posterId = memoryJobs.find((j) => j.id === existing!.jobId)?.posterId || '';
        }
      }

      if (!existing) {
        res.status(404).json({ error: 'طلب التقديم غير موجود.' });
        return;
      }

      const canDelete =
        ADMIN_ROLES.has(actor.role) ||
        posterId === actor.id ||
        existing.applicantUserId === actor.id;
      if (!canDelete) {
        res.status(403).json({ error: 'غير مصرح لك بحذف طلب التقديم هذا.' });
        return;
      }

      if (isSqlConfigured()) {
        await sqlDb.delete(jobApplications).where(eq(jobApplications.id, id));
        await sqlDb
          .update(jobListings)
          .set({
            applicantsCount: sql`GREATEST(0, ${jobListings.applicantsCount} - 1)`,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(jobListings.id, existing.jobId));
      } else {
        const idx = memoryJobApps.findIndex((a) => a.id === id);
        if (idx >= 0) memoryJobApps.splice(idx, 1);
        const memJob = memoryJobs.find((j) => j.id === existing!.jobId);
        if (memJob && memJob.applicantsCount > 0) memJob.applicantsCount -= 1;
      }

      persistStoreToDisk();
      appendAudit?.(actor.name, actor.role, 'jobs.application.delete', `${existing.fullName} -> ${existing.jobTitle}`);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'تعذر حذف طلب التقديم.' });
    }
  });
}

export async function upsertMedicalEntityFacilityDraft(params: {
  ownerId: string;
  name: string;
  facilityType: HealthcareFacilityType;
  governorate: string;
  district: string;
  address?: string;
  phone: string;
  description?: string;
  specialties?: string[];
  workingHours?: string;
  emergency24h?: boolean;
  lat?: number;
  lng?: number;
  locationLabel?: string;
}): Promise<HealthcareFacility | null> {
  try {
    await ensureCommunityTablesAndSeed();
    const now = new Date().toISOString();
    const coords = normalizeGeoCoords(params.lat, params.lng);
    const existing = isSqlConfigured()
      ? (
          await sqlDb
            .select()
            .from(healthcareFacilities)
            .where(eq(healthcareFacilities.ownerId, params.ownerId))
            .limit(1)
        )[0]
      : memoryFacilities.find((f) => f.ownerId === params.ownerId);

    if (existing) {
      return isSqlConfigured()
        ? mapFacilityRow(existing as typeof healthcareFacilities.$inferSelect)
        : applyFacilityGeoOverlay(existing as HealthcareFacility);
    }

    const cleanSpecialties =
      Array.isArray(params.specialties) && params.specialties.length > 0
        ? params.specialties.slice(0, 12)
        : params.facilityType === 'pharmacy'
          ? ['أدوية ووصفات طبية', 'مستلزمات عناية وصحة']
          : ['طب عام', 'استشارات طبية'];

    const facility: HealthcareFacility = {
      id: makeId('hc'),
      ownerId: params.ownerId,
      name: params.name.trim(),
      facilityType: params.facilityType,
      governorate: params.governorate || 'أمانة العاصمة',
      district: params.district || 'السبعين',
      address: params.address?.trim() || `${params.governorate} - ${params.district}`,
      phone: params.phone,
      whatsapp: params.phone,
      description:
        params.description?.trim() ||
        'منشأة طبية مسجلة عبر نظام كنز اليمن — قيد التحقق واستكمال البيانات.',
      specialties: cleanSpecialties,
      services:
        params.facilityType === 'pharmacy'
          ? [
              { id: 'svc-1', name: 'صرف وصفات طبية', priceYer: null, durationMinutes: 15 },
              { id: 'svc-2', name: 'مستلزمات وإسعافات أولية', priceYer: null, durationMinutes: 15 },
            ]
          : [{ id: 'svc-1', name: 'كشفية واستشارة أولية', priceYer: 5000, durationMinutes: 20 }],
      consultationFeeYer: params.facilityType === 'pharmacy' ? 0 : 5000,
      workingHours: params.workingHours?.trim() || 'يومياً 8:00 ص - 10:00 م',
      emergency24h:
        typeof params.emergency24h === 'boolean'
          ? params.emergency24h
          : params.facilityType === 'hospital',
      verified: false,
      active: false,
      rating: 5.0,
      image: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
      ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
      ...(params.locationLabel ? { locationLabel: cleanText(params.locationLabel, 140) } : {}),
      createdAt: now,
      updatedAt: now,
    };

    if (coords) {
      facilitiesGeoOverlay[facility.id] = {
        lat: coords.lat,
        lng: coords.lng,
        locationLabel: facility.locationLabel,
      };
    }

    if (isSqlConfigured()) {
      await sqlDb.insert(healthcareFacilities).values({
        id: facility.id,
        ownerId: facility.ownerId,
        name: facility.name,
        facilityType: facility.facilityType,
        governorate: facility.governorate,
        district: facility.district,
        address: facility.address,
        phone: facility.phone,
        whatsapp: facility.whatsapp || null,
        description: facility.description,
        specialties: facility.specialties,
        services: facility.services,
        consultationFeeYer: facility.consultationFeeYer,
        workingHours: facility.workingHours,
        emergency24h: facility.emergency24h,
        verified: false,
        active: false,
        rating: 5.0,
        image: facility.image || null,
        createdAt: facility.createdAt,
        updatedAt: facility.updatedAt,
      });
    } else {
      memoryFacilities.unshift(facility);
    }
    persistStoreToDisk();
    return facility;
  } catch {
    return null;
  }
}

export async function syncMedicalFacilityStatus(
  ownerId: string,
  opts: { active: boolean; verified: boolean }
): Promise<void> {
  try {
    await ensureCommunityTablesAndSeed();
    const updatedAt = new Date().toISOString();
    if (isSqlConfigured()) {
      await sqlDb
        .update(healthcareFacilities)
        .set({
          active: opts.active,
          verified: opts.verified,
          updatedAt,
        })
        .where(eq(healthcareFacilities.ownerId, ownerId));
    } else {
      for (const f of memoryFacilities) {
        if (f.ownerId === ownerId) {
          f.active = opts.active;
          f.verified = opts.verified;
          f.updatedAt = updatedAt;
        }
      }
      persistStoreToDisk();
    }
  } catch {
    // Ignore sync errors so account approval never breaks
  }
}

export async function getFacilityByOwnerId(ownerId: string): Promise<HealthcareFacility | null> {
  try {
    await ensureCommunityTablesAndSeed();
    if (isSqlConfigured()) {
      const rows = await sqlDb
        .select()
        .from(healthcareFacilities)
        .where(eq(healthcareFacilities.ownerId, ownerId))
        .limit(1);
      return rows[0] ? applyFacilityGeoOverlay(mapFacilityRow(rows[0])) : null;
    }
    const found = memoryFacilities.find((f) => f.ownerId === ownerId);
    return found ? applyFacilityGeoOverlay(found) : null;
  } catch {
    return null;
  }
}

export async function syncMedicalFacilityProfile(
  ownerId: string,
  patch: {
    name?: string;
    governorate?: string;
    district?: string;
    address?: string;
    phone?: string;
    workingHours?: string;
    emergency24h?: boolean;
    specialties?: string[];
    verified?: boolean;
    active?: boolean;
  }
): Promise<HealthcareFacility | null> {
  try {
    await ensureCommunityTablesAndSeed();
    const updatedAt = new Date().toISOString();
    if (isSqlConfigured()) {
      const rows = await sqlDb
        .select()
        .from(healthcareFacilities)
        .where(eq(healthcareFacilities.ownerId, ownerId))
        .limit(1);
      if (!rows[0]) return null;
      const cur = mapFacilityRow(rows[0]);
      const next: HealthcareFacility = {
        ...cur,
        ...(patch.name ? { name: patch.name } : {}),
        ...(patch.governorate ? { governorate: patch.governorate } : {}),
        ...(patch.district ? { district: patch.district } : {}),
        ...(patch.address ? { address: patch.address } : {}),
        ...(patch.phone ? { phone: patch.phone } : {}),
        ...(patch.workingHours ? { workingHours: patch.workingHours } : {}),
        ...(typeof patch.emergency24h === 'boolean' ? { emergency24h: patch.emergency24h } : {}),
        ...(patch.specialties && patch.specialties.length > 0 ? { specialties: patch.specialties } : {}),
        ...(typeof patch.verified === 'boolean' ? { verified: patch.verified } : {}),
        ...(typeof patch.active === 'boolean' ? { active: patch.active } : {}),
        updatedAt,
      };
      await sqlDb
        .update(healthcareFacilities)
        .set({
          name: next.name,
          governorate: next.governorate,
          district: next.district,
          address: next.address,
          phone: next.phone,
          workingHours: next.workingHours,
          emergency24h: next.emergency24h,
          specialties: next.specialties,
          verified: next.verified,
          active: next.active,
          updatedAt,
        })
        .where(eq(healthcareFacilities.id, cur.id));
      return applyFacilityGeoOverlay(next);
    }

    const idx = memoryFacilities.findIndex((f) => f.ownerId === ownerId);
    if (idx < 0) return null;
    const cur = memoryFacilities[idx];
    const next: HealthcareFacility = {
      ...cur,
      ...(patch.name ? { name: patch.name } : {}),
      ...(patch.governorate ? { governorate: patch.governorate } : {}),
      ...(patch.district ? { district: patch.district } : {}),
      ...(patch.address ? { address: patch.address } : {}),
      ...(patch.phone ? { phone: patch.phone } : {}),
      ...(patch.workingHours ? { workingHours: patch.workingHours } : {}),
      ...(typeof patch.emergency24h === 'boolean' ? { emergency24h: patch.emergency24h } : {}),
      ...(patch.specialties && patch.specialties.length > 0 ? { specialties: patch.specialties } : {}),
      ...(typeof patch.verified === 'boolean' ? { verified: patch.verified } : {}),
      ...(typeof patch.active === 'boolean' ? { active: patch.active } : {}),
      updatedAt,
    };
    memoryFacilities[idx] = next;
    persistStoreToDisk();
    return applyFacilityGeoOverlay(next);
  } catch {
    return null;
  }
}

export async function getCommunityLiveSnapshot(): Promise<{
  facilities: HealthcareFacility[];
  jobs: JobListing[];
}> {
  try {
    await ensureCommunityTablesAndSeed();
    if (isSqlConfigured()) {
      const [facRows, jobRows] = await Promise.all([
        sqlDb
          .select()
          .from(healthcareFacilities)
          .orderBy(desc(healthcareFacilities.verified), desc(healthcareFacilities.createdAt))
          .limit(60),
        sqlDb
          .select()
          .from(jobListings)
          .orderBy(desc(jobListings.createdAt))
          .limit(60),
      ]);
      return {
        facilities: facRows.map(mapFacilityRow).filter((f) => f.active),
        jobs: jobRows
          .map(mapJobRow)
          .filter((j) => j.status === 'open'),
      };
    }
    return {
      facilities: memoryFacilities.filter((f) => f.active).slice(0, 60),
      jobs: memoryJobs.filter((j) => j.status === 'open').slice(0, 60),
    };
  } catch {
    return { facilities: [], jobs: [] };
  }
}
