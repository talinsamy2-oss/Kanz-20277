import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSalarySummary,
  generateBookingCode,
  validateAppointmentInput,
  validateFacilityInput,
  validateJobApplicationInput,
  validateJobInput,
} from './communityHubEngine';

test('validateFacilityInput accepts valid Arabic facility and sanitizes XSS/services', () => {
  const res = validateFacilityInput({
    name: '<b>عيادة النور للأسنان</b>',
    facilityType: 'dental',
    governorate: 'أمانة العاصمة',
    district: 'حدة',
    phone: '777-123-456',
    specialties: 'زراعة، تقويم، تنظيف',
    services: 'كشفية, تبييض ليزر',
    consultationFeeYer: 3500,
    emergency24h: true,
    image: 'javascript:alert(1)',
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.data.name, 'عيادة النور للأسنان');
  assert.equal(res.data.phone, '777123456');
  assert.equal(res.data.image, '');
  assert.deepEqual(res.data.specialties, ['زراعة', 'تقويم', 'تنظيف']);
  assert.equal(res.data.services.length, 2);
});

test('validateFacilityInput rejects invalid phone or missing name', () => {
  assert.equal(validateFacilityInput({ name: 'أ', phone: '777123456' }).ok, false);
  assert.equal(validateFacilityInput({ name: 'مستشفى السلام', phone: '12' }).ok, false);
});

test('validateAppointmentInput validates date, age bounds, and slot', () => {
  const okRes = validateAppointmentInput({
    facilityId: 'hc-1',
    patientName: 'محمد أحمد علي',
    patientPhone: '771222333',
    patientAge: 34,
    specialty: 'باطنية',
    serviceName: 'كشفية استشارية',
    appointmentDate: '2026-12-25',
    timeSlot: 'evening',
    notes: 'فحص دوري',
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.data.timeSlot, 'evening');
    assert.equal(okRes.data.patientAge, 34);
  }
  assert.equal(
    validateAppointmentInput({
      facilityId: 'hc-1',
      patientName: 'محمد أحمد',
      patientPhone: '771222333',
      appointmentDate: '25/12/2026',
    }).ok,
    false
  );
  assert.equal(
    validateAppointmentInput({
      facilityId: 'hc-1',
      patientName: 'محمد أحمد',
      patientPhone: '771222333',
      appointmentDate: '2026-12-25',
      patientAge: 200,
    }).ok,
    false
  );
});

test('validateJobInput checks salary range and required fields', () => {
  const bad = validateJobInput({
    title: 'محاسب عام',
    companyName: 'شركة النجاح',
    category: 'accounting',
    workType: 'full_time',
    salaryMinYer: 300000,
    salaryMaxYer: 150000,
    description: 'مسؤولية مطابقة الحسابات وإعداد التقارير المالية.',
  });
  assert.equal(bad.ok, false);

  const good = validateJobInput({
    title: 'مطور تطبيقات موبايل',
    companyName: 'تقنيات عدن',
    category: 'tech',
    workType: 'remote',
    salaryMinYer: 250000,
    salaryMaxYer: 400000,
    description: 'تطوير وصيانة تطبيقات Android و iOS بأحدث الأدوات.',
    requirements: 'Flutter, REST API, Git',
    contactEmail: 'hr@aden.example',
  });
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.data.requirements.length, 3);
    assert.equal(good.data.contactEmail, 'hr@aden.example');
  }
});

test('validateJobApplicationInput enforces https resume link when supplied', () => {
  const bad = validateJobApplicationInput({
    fullName: 'سارة محمد',
    phone: '770111222',
    coverMessage: 'لدي خبرة ثلاث سنوات في المحاسبة والمراجعة.',
    resumeUrl: 'http://insecure.example/cv.pdf',
  });
  assert.equal(bad.ok, false);

  const good = validateJobApplicationInput({
    fullName: 'سارة محمد',
    phone: '770111222',
    coverMessage: 'لدي خبرة ثلاث سنوات في المحاسبة والمراجعة.',
    resumeUrl: 'https://drive.google.com/file/d/123',
    experienceYears: 3,
  });
  assert.equal(good.ok, true);
});

test('formatSalarySummary and generateBookingCode format cleanly', () => {
  assert.equal(
    formatSalarySummary({ salaryMinYer: 100000, salaryMaxYer: 200000, salaryNegotiable: true }),
    '100,000 ر.ي - 200,000 ر.ي'
  );
  assert.equal(
    formatSalarySummary({ salaryMinYer: null, salaryMaxYer: null, salaryNegotiable: true }),
    'قابل للتفاوض حسب الخبرة'
  );
  assert.match(generateBookingCode(1700001234567, 'ab12'), /^MED-4567AB12$/);
});
