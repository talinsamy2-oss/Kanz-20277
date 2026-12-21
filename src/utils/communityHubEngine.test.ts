import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAppointmentWhatsAppUrl,
  computeSlotAvailability,
  getSeedHealthcareFacilities,
  resolveConsultationFeeYer,
  sanitizeAppointmentAttachments,
  validateAppointmentInput,
  validateAppointmentMessageInput,
  validateAppointmentScheduleUpdate,
  validateConsultationCompletionInput,
  validateDoctorInput,
  validateFacilityInput,
  type HealthcareAppointment,
} from './communityHubEngine.ts';

test('validateDoctorInput validates fields and strips HTML safely', () => {
  const valid = validateDoctorInput({
    name: 'د. <b>خالد</b> الحميري',
    title: 'مستشار طبي',
    specialty: 'باطنية',
    consultationFeeYer: 6500,
    followUpFeeYer: 2500,
    remoteConsultationEnabled: true,
    remoteConsultationFeeYer: 4500,
    qualifications: 'البورد العربي في الأمراض الباطنية',
    experienceYears: 12,
    availableDays: ['السبت', 'الاثنين', 'الأربعاء', 'InvalidDay'],
    availableSlots: ['morning', 'evening', 'bogus'],
    slotDurationMinutes: 25,
    maxPatientsPerSlot: 10,
    available: true,
  });

  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.name, 'د. خالد الحميري');
    assert.equal(valid.data.title, 'مستشار طبي');
    assert.equal(valid.data.consultationFeeYer, 6500);
    assert.equal(valid.data.followUpFeeYer, 2500);
    assert.equal(valid.data.remoteConsultationEnabled, true);
    assert.equal(valid.data.remoteConsultationFeeYer, 4500);
    assert.deepEqual(valid.data.availableDays, ['السبت', 'الاثنين', 'الأربعاء']);
    assert.deepEqual(valid.data.availableSlots, ['morning', 'evening']);
    assert.equal(valid.data.slotDurationMinutes, 25);
    assert.equal(valid.data.maxPatientsPerSlot, 10);
  }

  const badFee = validateDoctorInput({
    name: 'د. سليم',
    specialty: 'أطفال',
    consultationFeeYer: -100,
  });
  assert.equal(badFee.ok, false);

  const badRemoteFee = validateDoctorInput({
    name: 'د. سليم',
    specialty: 'أطفال',
    consultationFeeYer: 3000,
    remoteConsultationFeeYer: -50,
  });
  assert.equal(badRemoteFee.ok, false);

  const shortName = validateDoctorInput({
    name: 'د',
    specialty: 'أسنان',
    consultationFeeYer: 3000,
  });
  assert.equal(shortName.ok, false);
});

test('validateFacilityInput parses remote consultation settings safely', () => {
  const res = validateFacilityInput({
    name: 'مستوصف الرحمة التخصصي',
    facilityType: 'clinic',
    governorate: 'عدن',
    district: 'كريتر',
    phone: '777112233',
    consultationFeeYer: 5000,
    remoteConsultationEnabled: true,
    remoteConsultationFeeYer: 3500,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.remoteConsultationEnabled, true);
    assert.equal(res.data.remoteConsultationFeeYer, 3500);
  }
});

test('validateAppointmentInput supports remote consultations and sanitizes attachments', () => {
  const okRes = validateAppointmentInput({
    facilityId: 'hc-seed-sanaa-hospital',
    patientName: 'محمد عبدالله القاضي',
    patientPhone: '771234567',
    specialty: 'باطنية',
    serviceName: 'استشارة طبية عن بُعد',
    consultationType: 'remote',
    doctorId: 'doc-shifa-1',
    doctorName: 'د. عبدالملك الأصبحي',
    appointmentDate: '2026-12-26',
    timeSlot: 'morning',
    attachments: [
      {
        name: 'تحليل دم.pdf',
        url: '/api/media/generated/med-12345678abcd.pdf',
        mimeType: 'application/pdf',
      },
      {
        name: 'bad.js',
        url: 'javascript:alert(1)',
        mimeType: 'text/javascript',
      },
    ],
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.data.consultationType, 'remote');
    assert.equal(okRes.data.doctorId, 'doc-shifa-1');
    assert.equal(okRes.data.attachments.length, 1);
    assert.equal(okRes.data.attachments[0].kind, 'pdf');
  }
});

test('sanitizeAppointmentAttachments blocks unsafe URLs and non-clinical extensions', () => {
  const list = sanitizeAppointmentAttachments(
    [
      { name: 'صورة أشعة', url: '/api/media/generated/med-img99887766.webp', mimeType: 'image/webp' },
      { name: 'تقرير خارجي', url: 'https://cdn.example.org/report.jpg', mimeType: 'image/jpeg' },
      { name: 'xss.svg', url: '/api/media/generated/evil-1234567890.svg', mimeType: 'image/svg+xml' },
      { name: 'insecure', url: 'http://insecure.example/x.png', mimeType: 'image/png' },
    ],
    'patient'
  );
  assert.equal(list.length, 2);
  assert.equal(list[0].kind, 'image');
  assert.equal(list[0].uploadedByRole, 'patient');
  assert.equal(list[1].url, 'https://cdn.example.org/report.jpg');
});

test('validateAppointmentScheduleUpdate validates queue numbers, dates, and rooms', () => {
  const valid = validateAppointmentScheduleUpdate({
    doctorId: 'doc-shifa-2',
    doctorName: 'د. أروى الشامي',
    appointmentDate: '2026-12-27',
    timeSlot: 'afternoon',
    scheduledTime: '01:40 م',
    queueNumber: 4,
    roomLabel: 'عيادة الأطفال 2',
    facilityNotes: 'يرجى الحضور قبل الموعد بـ 10 دقائق',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.queueNumber, 4);
    assert.equal(valid.data.roomLabel, 'عيادة الأطفال 2');
    assert.equal(valid.data.scheduledTime, '01:40 م');
  }

  const badQueue = validateAppointmentScheduleUpdate({ queueNumber: 900 });
  assert.equal(badQueue.ok, false);

  const badDate = validateAppointmentScheduleUpdate({ appointmentDate: '27/12/2026' });
  assert.equal(badDate.ok, false);
});

test('validateAppointmentMessageInput strips markup and allows attachment-only messages', () => {
  const res = validateAppointmentMessageInput({
    body: '<script>alert(1)</script>يرجى الحضور صائماً للتحليل غداً الساعة 9 صباحاً',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.body.includes('<script>'), false);
    assert.match(res.body, /يرجى الحضور صائماً/);
  }

  const attachOnly = validateAppointmentMessageInput(
    {
      body: '',
      attachments: [
        { name: 'صورة التحليل', url: '/api/media/generated/med-sample1234.png', mimeType: 'image/png' },
      ],
    },
    'patient'
  );
  assert.equal(attachOnly.ok, true);
  if (attachOnly.ok) {
    assert.equal(attachOnly.attachments.length, 1);
  }

  assert.equal(validateAppointmentMessageInput({ body: 'أ' }).ok, false);
});

test('validateConsultationCompletionInput validates clinical diagnosis and prescription', () => {
  const bad = validateConsultationCompletionInput({ diagnosisSummary: 'جيد' });
  assert.equal(bad.ok, false);

  const ok = validateConsultationCompletionInput({
    diagnosisSummary: 'التهاب بسيط في الجيوب الأنفية مع استقرار المؤشرات الحيوية.',
    prescriptionNotes: 'بخاخ أنفي يومياً لمدة 7 أيام + مسكن عند اللزوم.',
    facilityNotes: 'مراجعة بعد أسبوع عند استمرار الأعراض.',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.match(ok.data.diagnosisSummary, /الجيوب الأنفية/);
    assert.match(ok.data.prescriptionNotes, /بخاخ أنفي/);
  }
});

test('computeSlotAvailability respects working days, doctor capacity, and non-cancelled bookings', () => {
  const facility = getSeedHealthcareFacilities()[0];
  const appts: HealthcareAppointment[] = [
    {
      id: 'a1',
      bookingCode: 'MED-1',
      facilityId: facility.id,
      facilityName: facility.name,
      userId: 'u1',
      patientName: 'مريض 1',
      patientPhone: '777000111',
      specialty: 'باطنية',
      serviceName: 'كشفية استشاري باطنية',
      doctorId: 'doc-shifa-1',
      doctorName: 'د. عبدالملك الأصبحي',
      appointmentDate: '2026-12-26',
      timeSlot: 'morning',
      feeYer: 6000,
      status: 'confirmed',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'a2',
      bookingCode: 'MED-2',
      facilityId: facility.id,
      facilityName: facility.name,
      userId: 'u2',
      patientName: 'مريض 2',
      patientPhone: '777000222',
      specialty: 'باطنية',
      serviceName: 'كشفية استشاري باطنية',
      doctorId: 'doc-shifa-1',
      doctorName: 'د. عبدالملك الأصبحي',
      appointmentDate: '2026-12-26',
      timeSlot: 'morning',
      feeYer: 6000,
      status: 'cancelled',
      createdAt: '',
      updatedAt: '',
    },
  ];

  const satAvail = computeSlotAvailability({
    facility,
    appointments: appts,
    date: '2026-12-26',
    doctorId: 'doc-shifa-1',
  });
  assert.equal(satAvail.dayName, 'السبت');
  assert.equal(satAvail.doctorWorksOnDay, true);
  const morning = satAvail.slots.find((s) => s.slot === 'morning')!;
  const afternoon = satAvail.slots.find((s) => s.slot === 'afternoon')!;
  assert.equal(morning.enabled, true);
  assert.equal(morning.bookedCount, 1);
  assert.equal(morning.remaining, 11);
  assert.equal(morning.nextQueueNumber, 2);
  assert.equal(morning.suggestedTime, '08:50 ص');
  assert.equal(afternoon.enabled, false);

  const friAvail = computeSlotAvailability({
    facility,
    appointments: appts,
    date: '2026-12-25',
    doctorId: 'doc-shifa-1',
  });
  assert.equal(friAvail.dayName, 'الجمعة');
  assert.equal(friAvail.doctorWorksOnDay, false);
});

test('resolveConsultationFeeYer handles remote fees and prioritizes doctor remote fee over facility fee', () => {
  const hospital = getSeedHealthcareFacilities()[0];
  assert.equal(
    resolveConsultationFeeYer({
      facility: hospital,
      doctorId: 'doc-shifa-3',
      serviceName: 'كشفية قلب + تخطيط وإيكو',
    }),
    12000
  );
  assert.equal(
    resolveConsultationFeeYer({
      facility: hospital,
      doctorId: 'doc-shifa-3',
      serviceName: 'معاينة عند الطبيب',
    }),
    8000
  );
  assert.equal(
    resolveConsultationFeeYer({
      facility: hospital,
      doctorId: 'doc-shifa-3',
      consultationType: 'remote',
    }),
    5500
  );
  assert.equal(
    resolveConsultationFeeYer({
      facility: hospital,
      consultationType: 'remote',
    }),
    3500
  );
  assert.equal(
    resolveConsultationFeeYer({
      facility: hospital,
      doctorId: 'doc-shifa-1',
    }),
    6000
  );
  assert.equal(
    resolveConsultationFeeYer({
      facility: hospital,
    }),
    4500
  );
});

test('buildAppointmentWhatsAppUrl formats Yemeni phone numbers accurately', () => {
  assert.equal(
    buildAppointmentWhatsAppUrl('777123456', 'مرحباً'),
    'https://wa.me/967777123456?text=%D9%85%D8%B1%D8%AD%D8%A8%D8%A7%D9%8B'
  );
  assert.equal(buildAppointmentWhatsAppUrl('01442211'), 'https://wa.me/9671442211');
});

