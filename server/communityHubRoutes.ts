import type express from 'express';
import crypto from 'node:crypto';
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
  generateBookingCode,
  getSeedHealthcareFacilities,
  getSeedJobListings,
  validateAppointmentInput,
  validateFacilityInput,
  validateJobApplicationInput,
  validateJobInput,
  type AppointmentStatus,
  type AppointmentTimeSlot,
  type HealthcareAppointment,
  type HealthcareFacility,
  type HealthcareFacilityType,
  type JobApplication,
  type JobApplicationStatus,
  type JobCategory,
  type JobListing,
  type JobStatus,
  type JobWorkType,
} from '../src/utils/communityHubEngine';

export interface CommunityHubRouteDeps {
  app: express.Express;
  requireActiveActor: (req: express.Request, res: express.Response) => PlatformUser | null;
  getOptionalActor?: (req: express.Request) => PlatformUser | null;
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
const VALID_APP_STATUS = new Set<string>(['submitted', 'shortlisted', 'accepted', 'rejected']);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

let tablesReadyPromise: Promise<void> | null = null;

// In-memory fallback when PostgreSQL is not configured (e.g., isolated unit test servers)
const memoryFacilities: HealthcareFacility[] = getSeedHealthcareFacilities();
const memoryAppointments: HealthcareAppointment[] = [];
const memoryJobs: JobListing[] = getSeedJobListings();
const memoryJobApps: JobApplication[] = [];

async function ensureCommunityTablesAndSeed(): Promise<void> {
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
      }
    })().catch((err) => {
      tablesReadyPromise = null;
      throw err;
    });
  }
  await tablesReadyPromise;
}

function mapFacilityRow(row: typeof healthcareFacilities.$inferSelect): HealthcareFacility {
  return {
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
  };
}

function mapAppointmentRow(row: typeof healthcareAppointments.$inferSelect): HealthcareAppointment {
  return {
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
  };
}

function mapJobRow(row: typeof jobListings.$inferSelect): JobListing {
  return {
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
  };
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

export function registerCommunityHubRoutes(deps: CommunityHubRouteDeps): void {
  const { app, requireActiveActor, getOptionalActor, appendAudit, dispatchNotification } = deps;

  // ==================== HEALTHCARE FACILITIES ====================

  app.get('/api/healthcare/facilities', async (req, res) => {
    try {
      await ensureCommunityTablesAndSeed();
      const actor = getOptionalActor?.(req) || null;
      const isAdmin = Boolean(actor && ADMIN_ROLES.has(actor.role));
      const includeInactive = req.query.includeInactive === 'true' && isAdmin;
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
        list = [...memoryFacilities];
      }

      const filtered = list.filter((f) => {
        if (!includeInactive && !f.active && (!actor || f.ownerId !== actor.id)) return false;
        if (typeFilter && typeFilter !== 'all' && f.facilityType !== typeFilter) return false;
        if (govFilter && govFilter !== 'all' && f.governorate !== govFilter) return false;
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

      if (!includeInactive) {
        res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      }
      res.json({ ok: true, facilities: filtered });
    } catch {
      res.status(500).json({ error: 'تعذر تحميل قائمة المستشفيات والعيادات حالياً.' });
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
      const facility: HealthcareFacility = {
        id: makeId('hc'),
        ownerId: actor.id,
        ...validated.data,
        verified: isAdmin,
        active: true,
        rating: 4.8,
        createdAt: now,
        updatedAt: now,
      };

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
      await ensureCommunityTablesAndSeed();
      let existing: HealthcareFacility | null = null;
      if (isSqlConfigured()) {
        const rows = await sqlDb
          .select()
          .from(healthcareFacilities)
          .where(eq(healthcareFacilities.id, id))
          .limit(1);
        existing = rows[0] ? mapFacilityRow(rows[0]) : null;
      } else {
        existing = memoryFacilities.find((f) => f.id === id) || null;
      }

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

      let next: HealthcareFacility = { ...existing, active, verified, updatedAt: now };
      if (body.name !== undefined || body.phone !== undefined || body.description !== undefined) {
        const validated = validateFacilityInput({ ...existing, ...body });
        if (!validated.ok) {
          res.status(400).json({ error: validated.error });
          return;
        }
        next = { ...next, ...validated.data, active, verified, updatedAt: now };
      }

      if (isSqlConfigured()) {
        await sqlDb
          .update(healthcareFacilities)
          .set({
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

      appendAudit?.(actor.name, actor.role, 'healthcare.facility.update', next.name);
      res.json({ ok: true, facility: next });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث بيانات المنشأة الطبية.' });
    }
  });

  app.delete('/api/healthcare/facilities/:id', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const id = String(req.params.id || '').trim();
    try {
      await ensureCommunityTablesAndSeed();
      let existing: HealthcareFacility | null = null;
      if (isSqlConfigured()) {
        const rows = await sqlDb
          .select()
          .from(healthcareFacilities)
          .where(eq(healthcareFacilities.id, id))
          .limit(1);
        existing = rows[0] ? mapFacilityRow(rows[0]) : null;
      } else {
        existing = memoryFacilities.find((f) => f.id === id) || null;
      }

      if (!existing) {
        res.status(404).json({ error: 'المنشأة الطبية غير موجودة.' });
        return;
      }
      if (existing.ownerId !== actor.id && !ADMIN_ROLES.has(actor.role)) {
        res.status(403).json({ error: 'غير مصرح لك بحذف هذه المنشأة الطبية.' });
        return;
      }

      if (isSqlConfigured()) {
        await sqlDb.delete(healthcareFacilities).where(eq(healthcareFacilities.id, id));
      } else {
        const idx = memoryFacilities.findIndex((f) => f.id === id);
        if (idx >= 0) memoryFacilities.splice(idx, 1);
      }

      appendAudit?.(actor.name, actor.role, 'healthcare.facility.delete', existing.name);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'تعذر حذف المنشأة الطبية.' });
    }
  });

  // ==================== HEALTHCARE APPOINTMENTS ====================

  app.get('/api/healthcare/appointments', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const scope = String(req.query.scope || 'mine');
    const isAdmin = ADMIN_ROLES.has(actor.role);

    try {
      await ensureCommunityTablesAndSeed();
      if (isSqlConfigured()) {
        if (scope === 'all' && isAdmin) {
          const rows = await sqlDb
            .select()
            .from(healthcareAppointments)
            .orderBy(desc(healthcareAppointments.createdAt))
            .limit(100);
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
            .limit(100);
          res.json({ ok: true, appointments: rows.map(mapAppointmentRow) });
          return;
        }

        const rows = await sqlDb
          .select()
          .from(healthcareAppointments)
          .where(eq(healthcareAppointments.userId, actor.id))
          .orderBy(desc(healthcareAppointments.createdAt))
          .limit(100);
        res.json({ ok: true, appointments: rows.map(mapAppointmentRow) });
        return;
      }

      if (scope === 'all' && isAdmin) {
        res.json({ ok: true, appointments: memoryAppointments });
      } else if (scope === 'facility') {
        const ownedIds = new Set(
          memoryFacilities.filter((f) => f.ownerId === actor.id).map((f) => f.id)
        );
        res.json({
          ok: true,
          appointments: memoryAppointments.filter((a) => ownedIds.has(a.facilityId)),
        });
      } else {
        res.json({
          ok: true,
          appointments: memoryAppointments.filter((a) => a.userId === actor.id),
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
      await ensureCommunityTablesAndSeed();
      let facility: HealthcareFacility | null = null;
      if (isSqlConfigured()) {
        const rows = await sqlDb
          .select()
          .from(healthcareFacilities)
          .where(eq(healthcareFacilities.id, validated.data.facilityId))
          .limit(1);
        facility = rows[0] ? mapFacilityRow(rows[0]) : null;
      } else {
        facility = memoryFacilities.find((f) => f.id === validated.data.facilityId) || null;
      }

      if (!facility || !facility.active) {
        res.status(404).json({ error: 'المنشأة الطبية غير متاحة للحجز حالياً.' });
        return;
      }

      const matchedService = facility.services.find((s) => s.name === validated.data.serviceName);
      const feeYer =
        matchedService && typeof matchedService.priceYer === 'number'
          ? matchedService.priceYer
          : facility.consultationFeeYer;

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
        specialty: validated.data.specialty,
        serviceName: validated.data.serviceName,
        appointmentDate: validated.data.appointmentDate,
        timeSlot: validated.data.timeSlot,
        notes: validated.data.notes || undefined,
        feeYer,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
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

      if (facility.ownerId && facility.ownerId !== 'system' && facility.ownerId !== actor.id) {
        dispatchNotification?.({
          userId: facility.ownerId,
          type: 'healthcare_appointment',
          title: `حجز موعد جديد في ${facility.name}`,
          body: `${appointment.patientName} — ${appointment.serviceName} بتاريخ ${appointment.appointmentDate}`,
          section: 'healthcare',
        });
      }

      appendAudit?.(actor.name, actor.role, 'healthcare.appointment.book', appointment.bookingCode);
      res.status(201).json({ ok: true, appointment });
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
      await ensureCommunityTablesAndSeed();
      let existing: HealthcareAppointment | null = null;
      let facilityOwnerId = '';
      if (isSqlConfigured()) {
        const rows = await sqlDb
          .select()
          .from(healthcareAppointments)
          .where(eq(healthcareAppointments.id, id))
          .limit(1);
        existing = rows[0] ? mapAppointmentRow(rows[0]) : null;
        if (existing) {
          const fRows = await sqlDb
            .select({ ownerId: healthcareFacilities.ownerId })
            .from(healthcareFacilities)
            .where(eq(healthcareFacilities.id, existing.facilityId))
            .limit(1);
          facilityOwnerId = fRows[0]?.ownerId || '';
        }
      } else {
        existing = memoryAppointments.find((a) => a.id === id) || null;
        if (existing) {
          facilityOwnerId =
            memoryFacilities.find((f) => f.id === existing!.facilityId)?.ownerId || '';
        }
      }

      if (!existing) {
        res.status(404).json({ error: 'الموعد غير موجود.' });
        return;
      }

      const isAdmin = ADMIN_ROLES.has(actor.role);
      const isFacilityOwner = Boolean(facilityOwnerId && facilityOwnerId === actor.id);
      const isPatient = existing.userId === actor.id;

      if (!isAdmin && !isFacilityOwner) {
        if (isPatient && nextStatus === 'cancelled') {
          // patient may cancel own booking
        } else {
          res.status(403).json({ error: 'غير مصرح لك بتعديل حالة هذا الموعد.' });
          return;
        }
      }

      const updatedAt = new Date().toISOString();
      if (isSqlConfigured()) {
        await sqlDb
          .update(healthcareAppointments)
          .set({ status: nextStatus, updatedAt })
          .where(eq(healthcareAppointments.id, id));
      } else {
        existing.status = nextStatus as AppointmentStatus;
        existing.updatedAt = updatedAt;
      }

      res.json({ ok: true, appointment: { ...existing, status: nextStatus, updatedAt } });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث حالة الموعد.' });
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
      const mine = req.query.mine === 'true';
      const q = String(req.query.q || '').trim().toLowerCase();

      if (mine && !actor) {
        res.status(401).json({ error: 'يرجى تسجيل الدخول لعرض وظائفك المنشورة.' });
        return;
      }

      let list: JobListing[];
      if (isSqlConfigured()) {
        const rows = await sqlDb
          .select()
          .from(jobListings)
          .orderBy(desc(jobListings.verified), desc(jobListings.createdAt));
        list = rows.map(mapJobRow);
      } else {
        list = [...memoryJobs];
      }

      const isAdmin = Boolean(actor && ADMIN_ROLES.has(actor.role));
      const filtered = list.filter((j) => {
        if (mine && actor) {
          return isAdmin ? true : j.posterId === actor.id;
        }
        if (openOnly && j.status !== 'open') return false;
        if (!isAdmin && j.status === 'closed' && (!actor || j.posterId !== actor.id)) return false;
        if (category && category !== 'all' && j.category !== category) return false;
        if (workType && workType !== 'all' && j.workType !== workType) return false;
        if (governorate && governorate !== 'all' && j.governorate !== governorate) return false;
        if (q) {
          const hay = [j.title, j.companyName, j.description, j.governorate, j.requirements.join(' ')]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.json({ ok: true, jobs: filtered });
    } catch {
      res.status(500).json({ error: 'تعذر تحميل إعلانات الوظائف حالياً.' });
    }
  });

  app.post('/api/jobs', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    const validated = validateJobInput((req.body || {}) as Record<string, unknown>);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    try {
      await ensureCommunityTablesAndSeed();
      const now = new Date().toISOString();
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
        contactPhone: validated.data.contactPhone || undefined,
        contactEmail: validated.data.contactEmail || undefined,
        deadline: validated.data.deadline || undefined,
        verified: ADMIN_ROLES.has(actor.role),
        status: 'open',
        applicantsCount: 0,
        createdAt: now,
        updatedAt: now,
      };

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

      appendAudit?.(actor.name, actor.role, 'jobs.listing.create', job.title);
      res.status(201).json({ ok: true, job });
    } catch {
      res.status(500).json({ error: 'تعذر نشر إعلان الوظيفة حالياً.' });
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
        existing = memoryJobs.find((j) => j.id === id) || null;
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
      const updatedAt = new Date().toISOString();

      if (isSqlConfigured()) {
        await sqlDb
          .update(jobListings)
          .set({ status, verified, updatedAt })
          .where(eq(jobListings.id, id));
      } else {
        existing.status = status;
        existing.verified = verified;
        existing.updatedAt = updatedAt;
      }

      res.json({ ok: true, job: { ...existing, status, verified, updatedAt } });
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

      if (isSqlConfigured()) {
        await sqlDb.delete(jobApplications).where(eq(jobApplications.jobId, id));
        await sqlDb.delete(jobListings).where(eq(jobListings.id, id));
      } else {
        const idx = memoryJobs.findIndex((j) => j.id === id);
        if (idx >= 0) memoryJobs.splice(idx, 1);
      }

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
        job = memoryJobs.find((j) => j.id === jobId) || null;
      }

      if (!job) {
        res.status(404).json({ error: 'الوظيفة غير موجودة.' });
        return;
      }
      if (job.status !== 'open') {
        res.status(400).json({ error: 'التقديم على هذه الوظيفة متوقف حالياً.' });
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
        job.applicantsCount += 1;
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
      res.status(500).json({ error: 'تعذر تحميل طلبات التوظيف.' });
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

      res.json({ ok: true, application: { ...existing, status: nextStatus, updatedAt } });
    } catch {
      res.status(500).json({ error: 'تعذر تحديث حالة المتقدم.' });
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
}): Promise<HealthcareFacility | null> {
  try {
    await ensureCommunityTablesAndSeed();
    const now = new Date().toISOString();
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
        : (existing as HealthcareFacility);
    }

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
      specialties:
        params.facilityType === 'pharmacy'
          ? ['أدوية ووصفات طبية', 'مستلزمات عناية وصحة']
          : ['طب عام', 'استشارات طبية'],
      services:
        params.facilityType === 'pharmacy'
          ? [
              { id: 'svc-1', name: 'صرف وصفات طبية', priceYer: null, durationMinutes: 15 },
              { id: 'svc-2', name: 'مستلزمات وإسعافات أولية', priceYer: null, durationMinutes: 15 },
            ]
          : [{ id: 'svc-1', name: 'كشفية واستشارة أولية', priceYer: 5000, durationMinutes: 20 }],
      consultationFeeYer: params.facilityType === 'pharmacy' ? 0 : 5000,
      workingHours: 'يومياً 8:00 ص - 10:00 م',
      emergency24h: params.facilityType === 'hospital',
      verified: false,
      active: false,
      rating: 5.0,
      image: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
      createdAt: now,
      updatedAt: now,
    };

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
        rating: 50,
        image: facility.image || null,
        createdAt: facility.createdAt,
        updatedAt: facility.updatedAt,
      });
    } else {
      memoryFacilities.unshift(facility);
    }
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
    }
  } catch {
    // Ignore sync errors so account approval never breaks
  }
}
