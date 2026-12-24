import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {
  buildMedicalSubAccountSummary,
  computeMedicalDocCompletion,
  getFacilityTypeForMedicalRole,
  isMedicalCareProviderRole,
  isMedicalCommerceRole,
  isMedicalRole,
  resolveSafeMedicalSubPermissions,
  sanitizeMedicalDocs,
  shouldCreateMarketplaceStoreForMedicalRole,
  validateMedicalRegistrationDocs,
  validateWholesaleOrderInput,
} from './medicalSubscriptionEngine';
import type { PlatformUser, StoreVendor } from '../types/platform';
import { registerMedicalSubscriptionRoutes } from '../../server/medicalSubscriptionRoutes';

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

test('role mapping strictly separates hospitals/clinics (booking & care) from pharmacies/wholesalers (product sales & wholesale)', () => {
  assert.equal(isMedicalCareProviderRole('hospital'), true);
  assert.equal(isMedicalCareProviderRole('clinic'), true);
  assert.equal(isMedicalCareProviderRole('pharmacy'), false);
  assert.equal(isMedicalCareProviderRole('medical_wholesaler'), false);

  assert.equal(isMedicalCommerceRole('pharmacy'), true);
  assert.equal(isMedicalCommerceRole('medical_wholesaler'), true);
  assert.equal(isMedicalCommerceRole('hospital'), false);
  assert.equal(isMedicalCommerceRole('clinic'), false);

  assert.equal(getFacilityTypeForMedicalRole('hospital'), 'hospital');
  assert.equal(getFacilityTypeForMedicalRole('clinic'), 'clinic');
  assert.equal(getFacilityTypeForMedicalRole('pharmacy'), null);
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

test('resolveSafeMedicalSubPermissions strips escalated admin permissions and honors entity scope', () => {
  const hospitalPerms = resolveSafeMedicalSubPermissions('hospital', [
    'admin_dashboard',
    'manage_security',
    'manage_finance_wallets',
    'merchant_portal',
    'healthcare_directory',
    'medical_portal',
  ]);
  assert.deepEqual(hospitalPerms, ['healthcare_directory', 'medical_portal']);

  const pharmacyPerms = resolveSafeMedicalSubPermissions('pharmacy', [
    'admin_dashboard',
    'approve_accounts',
    'merchant_portal',
    'business_erp',
  ]);
  assert.deepEqual(pharmacyPerms, ['merchant_portal', 'business_erp']);
});

test('buildMedicalSubAccountSummary omits passwordHash and sensitive auth fields', () => {
  const mockUser: PlatformUser = {
    id: 'usr-sub-1',
    name: 'أحمد العولقي',
    phone: '771112233',
    username: 'ahmad_staff',
    passwordHash: 'scrypt$secret$hash',
    role: 'staff',
    medicalSubAccountTitle: 'موظف استقبال ومواعيد',
    parentMedicalUserId: 'usr-hosp-1',
    permissions: ['medical_portal', 'healthcare_directory'],
    governorate: 'أمانة العاصمة',
    district: 'السبعين',
    whatsappVerified: true,
    accountStatus: 'active',
    walletBalance: 0,
    preferredWallet: 'jaib',
    walletNumber: '771112233',
    rating: 5,
    createdAt: '2026-12-22T00:00:00.000Z',
  };

  const summary = buildMedicalSubAccountSummary(mockUser) as unknown as Record<string, unknown>;
  assert.equal(summary.id, 'usr-sub-1');
  assert.equal(summary.titleLabel, 'موظف استقبال ومواعيد');
  assert.equal('passwordHash' in summary, false);
  assert.equal('password' in summary, false);
});

test('Admin medical account + sub-accounts API enforces RBAC, creates store for pharmacy, edits & manages staff sub-accounts', async () => {
  const adminUser: PlatformUser = {
    id: 'usr-admin-test',
    name: 'مدير النظام',
    phone: '770000001',
    role: 'admin',
    permissions: ['admin_dashboard', 'approve_accounts'],
    governorate: 'أمانة العاصمة',
    district: 'السبعين',
    whatsappVerified: true,
    accountStatus: 'active',
    walletBalance: 0,
    preferredWallet: 'jaib',
    walletNumber: '770000001',
    rating: 5,
    createdAt: new Date().toISOString(),
  };
  const customerUser: PlatformUser = {
    ...adminUser,
    id: 'usr-cust-test',
    name: 'عميل عادي',
    phone: '770000002',
    role: 'customer',
    permissions: ['view_storefront'],
  };

  const dbState: { users: PlatformUser[]; stores: StoreVendor[]; storeMembers: any[] } = {
    users: [adminUser, customerUser],
    stores: [],
    storeMembers: [],
  };

  const app = express();
  app.use(express.json());

  const getActor = (req: express.Request): PlatformUser =>
    req.headers['x-test-actor'] === 'customer' ? customerUser : adminUser;

  registerMedicalSubscriptionRoutes({
    app,
    db: dbState,
    withDbLock: async (fn) => await fn(),
    saveDb: () => {},
    requireActiveActor: (req) => getActor(req),
    enforcePermission: (req, res, perm) => {
      const actor = getActor(req);
      if (actor.role !== 'admin' && !actor.permissions?.includes(perm)) {
        res.status(403).json({ error: 'صلاحية غير كافية' });
        return null;
      }
      return actor;
    },
    appendAudit: () => {},
  });

  const server = await new Promise<ReturnType<express.Express['listen']>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    // 1. Non-admin customer MUST get 403
    const forbiddenRes = await fetch(`${baseUrl}/api/admin/medical/accounts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-actor': 'customer' },
      body: JSON.stringify({
        role: 'pharmacy',
        name: 'غير مصرح',
        phone: '771234567',
        password: 'Password123',
      }),
    });
    assert.equal(forbiddenRes.status, 403);

    // 2. Admin creates pharmacy account -> auto creates StoreVendor and sets active + approved
    const createRes = await fetch(`${baseUrl}/api/admin/medical/accounts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-actor': 'admin' },
      body: JSON.stringify({
        role: 'pharmacy',
        name: 'د. ناصر الحربي',
        medicalEntityName: 'صيدلية السلام المركزية',
        phone: '775551122',
        username: 'salam_pharm',
        password: 'Password123',
        governorate: 'أمانة العاصمة',
        district: 'التحرير',
        medicalLicenseNumber: 'PH-2026-91',
        medicalDirectorName: 'د. ناصر الحربي',
        autoApprove: true,
      }),
    });
    assert.equal(createRes.status, 201);
    const createdJson = (await createRes.json()) as any;
    assert.equal(createdJson.ok, true);
    assert.ok(createdJson.account.linkedStoreId);
    const pharmId = createdJson.account.id as string;

    // 3. Admin edits pharmacy account & verifies synced StoreVendor name updated
    const editRes = await fetch(`${baseUrl}/api/admin/medical/accounts/${pharmId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-test-actor': 'admin' },
      body: JSON.stringify({
        medicalEntityName: 'صيدلية السلام الحديثة',
        medicalWorkingHours: '24 ساعة',
      }),
    });
    assert.equal(editRes.status, 200);
    const editedJson = (await editRes.json()) as any;
    assert.equal(editedJson.account.medicalEntityName, 'صيدلية السلام الحديثة');
    assert.equal(dbState.stores[0].name, 'صيدلية السلام الحديثة');

    // 4. Admin creates a staff sub-account under the pharmacy; attempt to inject admin_dashboard gets stripped
    const staffCreateRes = await fetch(`${baseUrl}/api/admin/medical/accounts/${pharmId}/staff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-actor': 'admin' },
      body: JSON.stringify({
        name: 'كاشير الصيدلية علي',
        phone: '775551199',
        password: 'Password123',
        presetKey: 'pharmacy_sales',
        permissions: ['admin_dashboard', 'merchant_portal', 'business_erp'],
      }),
    });
    assert.equal(staffCreateRes.status, 201);
    const staffJson = (await staffCreateRes.json()) as any;
    assert.equal(staffJson.subAccount.permissions.includes('admin_dashboard'), false);
    assert.equal(staffJson.subAccount.permissions.includes('merchant_portal'), true);
    const subId = staffJson.subAccount.id as string;

    // 5. List sub-accounts returns the staff sub-account with no passwordHash
    const listRes = await fetch(`${baseUrl}/api/admin/medical/accounts/${pharmId}/subaccounts`, {
      headers: { 'x-test-actor': 'admin' },
    });
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as any;
    assert.equal(listJson.staffSubAccounts.length, 1);
    assert.equal(listJson.staffSubAccounts[0].id, subId);
    assert.equal('passwordHash' in listJson.staffSubAccounts[0], false);

    // 6. Suspend then delete the staff sub-account
    const suspRes = await fetch(`${baseUrl}/api/admin/medical/subaccounts/${subId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-test-actor': 'admin' },
      body: JSON.stringify({ accountStatus: 'suspended' }),
    });
    assert.equal(suspRes.status, 200);
    const suspJson = (await suspRes.json()) as any;
    assert.equal(suspJson.subAccount.accountStatus, 'suspended');

    const delRes = await fetch(`${baseUrl}/api/admin/medical/subaccounts/${subId}`, {
      method: 'DELETE',
      headers: { 'x-test-actor': 'admin' },
    });
    assert.equal(delRes.status, 200);
    assert.equal(dbState.users.some((u) => u.id === subId), false);
  } finally {
    server.close();
  }
});

