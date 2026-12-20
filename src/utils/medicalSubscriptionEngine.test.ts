import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMedicalDocCompletion,
  getFacilityTypeForMedicalRole,
  isMedicalRole,
  sanitizeMedicalDocs,
  shouldCreateMarketplaceStoreForMedicalRole,
  validateMedicalRegistrationDocs,
  validateWholesaleOrderInput,
} from './medicalSubscriptionEngine';

const SAMPLE_IMG = 'data:image/jpeg;base64,' + 'A'.repeat(40);
const SAMPLE_PDF = 'data:application/pdf;base64,' + 'B'.repeat(40);

test('isMedicalRole recognizes all 4 medical entity roles only', () => {
  assert.equal(isMedicalRole('hospital'), true);
  assert.equal(isMedicalRole('clinic'), true);
  assert.equal(isMedicalRole('pharmacy'), true);
  assert.equal(isMedicalRole('medical_wholesaler'), true);
  assert.equal(isMedicalRole('merchant'), false);
  assert.equal(isMedicalRole('admin'), false);
});

test('validateMedicalRegistrationDocs rejects missing metadata or missing legal files', () => {
  const noName = validateMedicalRegistrationDocs({
    role: 'hospital',
    medicalEntityName: '',
    medicalLicenseNumber: 'HL-123',
    medicalDirectorName: 'د. أحمد علي',
  });
  assert.equal(noName.valid, false);

  const missingDoc = validateMedicalRegistrationDocs({
    role: 'pharmacy',
    medicalEntityName: 'صيدلية الأمل',
    medicalLicenseNumber: 'PH-442',
    medicalDirectorName: 'د. سارة محمد',
    medicalDocs: {
      commercialRegisterPhoto: SAMPLE_IMG,
      healthMinistryLicensePhoto: SAMPLE_IMG,
      practicePermitPhoto: SAMPLE_PDF,
    },
  });
  assert.equal(missingDoc.valid, false);

  const unsafeDoc = validateMedicalRegistrationDocs({
    role: 'clinic',
    medicalEntityName: 'عيادة النور',
    medicalLicenseNumber: 'CL-900',
    medicalDirectorName: 'د. خالد سعيد',
    medicalDocs: {
      commercialRegisterPhoto: 'javascript:alert(1)',
      healthMinistryLicensePhoto: SAMPLE_IMG,
      practicePermitPhoto: SAMPLE_IMG,
      ownerNationalIdPhoto: SAMPLE_IMG,
    },
  });
  assert.equal(unsafeDoc.valid, false);
});

test('validateMedicalRegistrationDocs accepts complete safe legal docs including PDF', () => {
  const ok = validateMedicalRegistrationDocs({
    role: 'medical_wholesaler',
    medicalEntityName: 'مؤسسة الشفاء لتوريد الأدوية',
    medicalLicenseNumber: 'WS-2026-88',
    medicalDirectorName: 'د. عبدالله صالح',
    medicalDocs: {
      commercialRegisterPhoto: SAMPLE_IMG,
      healthMinistryLicensePhoto: SAMPLE_PDF,
      practicePermitPhoto: SAMPLE_IMG,
      ownerNationalIdPhoto: 'https://example.com/owner-id.jpg',
    },
  });
  assert.equal(ok.valid, true);

  const completion = computeMedicalDocCompletion('medical_wholesaler', {
    commercialRegisterPhoto: SAMPLE_IMG,
    healthMinistryLicensePhoto: SAMPLE_PDF,
  });
  assert.equal(completion.attached, 2);
  assert.equal(completion.required, 4);
  assert.equal(completion.complete, false);
});

test('sanitizeMedicalDocs strips invalid schemes and keeps valid refs', () => {
  const clean = sanitizeMedicalDocs({
    commercialRegisterPhoto: SAMPLE_IMG,
    healthMinistryLicensePhoto: 'data:text/html;base64,PHNjcmlwdD4=',
    practicePermitPhoto: 'https://cdn.kanzyemen.com/doc.pdf',
    ownerNationalIdPhoto: 'ftp://bad/url',
  });
  assert.equal(Boolean(clean.commercialRegisterPhoto), true);
  assert.equal(clean.healthMinistryLicensePhoto, undefined);
  assert.equal(Boolean(clean.practicePermitPhoto), true);
  assert.equal(clean.ownerNationalIdPhoto, undefined);
});

test('role mapping routes pharmacies and wholesalers to marketplace stores and hospitals/clinics/pharmacies to healthcare hub', () => {
  assert.equal(getFacilityTypeForMedicalRole('hospital'), 'hospital');
  assert.equal(getFacilityTypeForMedicalRole('clinic'), 'clinic');
  assert.equal(getFacilityTypeForMedicalRole('pharmacy'), 'pharmacy');
  assert.equal(getFacilityTypeForMedicalRole('medical_wholesaler'), null);

  assert.equal(shouldCreateMarketplaceStoreForMedicalRole('pharmacy'), true);
  assert.equal(shouldCreateMarketplaceStoreForMedicalRole('medical_wholesaler'), true);
  assert.equal(shouldCreateMarketplaceStoreForMedicalRole('hospital'), false);
  assert.equal(shouldCreateMarketplaceStoreForMedicalRole('clinic'), false);
});

test('validateWholesaleOrderInput validates items and computes estimated total', () => {
  const bad = validateWholesaleOrderInput({ supplierUserId: '', items: [] });
  assert.equal(bad.ok, false);

  const good = validateWholesaleOrderInput({
    supplierUserId: 'usr-ws-1',
    items: [
      { name: 'باراسيتامول 500 ملجم', quantity: 20, unit: 'كرتون', targetPriceYer: 4500 },
      { name: 'قفازات طبية معقمة', quantity: 10, unit: 'علبة', targetPriceYer: 2000 },
    ],
    notes: 'توصيل عاجل مع فاتورة ضريبية',
  });
  assert.equal(good.ok, true);
  assert.equal(good.data?.totalEstimateYer, 110000);
  assert.equal(good.data?.items.length, 2);
});
