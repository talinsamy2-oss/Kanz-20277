import assert from 'node:assert/strict';
import test from 'node:test';
import type { PlatformUser } from '../types/platform';
import {
  ALL_SECTION_ORDER,
  GUIDE_ROLE_ORDER,
  ROLE_GUIDE_PLAYBOOKS,
  SECTION_GUIDES,
  canInspectOtherGuideRoles,
  getAccessibleSectionGuides,
  getPlaybookForUser,
  getRelatedSectionGuides,
  resolveEffectiveGuideRole,
  resolveSectionGuideForUser,
  searchAccessibleSectionGuides,
  searchSectionGuides,
} from './roleGuideEngine';
import { getDefaultPermissionsForRole } from './permissions';

function makeUser(role: PlatformUser['role']): PlatformUser {
  return {
    id: `u-${role}`,
    name: `مستخدم ${role}`,
    phone: '777000000',
    role,
    governorate: 'أمانة العاصمة',
    district: 'التحرير',
    whatsappVerified: true,
    accountStatus: 'active',
    preferredWallet: 'jeeb',
    walletNumber: '777000000',
    rating: 5,
    permissions: getDefaultPermissionsForRole(role),
    walletBalance: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

test('Every role (including guest) has a complete playbook with valid section targets', () => {
  for (const role of GUIDE_ROLE_ORDER) {
    const playbook = ROLE_GUIDE_PLAYBOOKS[role];
    assert.ok(playbook, `Missing playbook for role: ${role}`);
    assert.ok(playbook.titleAr.trim().length > 0);
    assert.ok(playbook.homeSection in SECTION_GUIDES);
    assert.ok(playbook.journeySteps.length >= 2);
    assert.ok(playbook.checklistAr.length >= 2);
    for (const step of playbook.journeySteps) {
      assert.ok(
        step.targetSection in SECTION_GUIDES,
        `Invalid target section ${step.targetSection} in role ${role}`
      );
    }
  }
});

test('Every platform section has 3 steps, a tip, and valid non-self related links', () => {
  for (const sectionId of ALL_SECTION_ORDER) {
    const entry = SECTION_GUIDES[sectionId];
    assert.ok(entry, `Missing guide entry for ${sectionId}`);
    assert.equal(entry.quickStepsAr.length, 3);
    assert.ok(entry.tipAr.trim().length > 0);
    assert.ok(entry.relatedSections.length >= 2);
    for (const rel of entry.relatedSections) {
      assert.notEqual(rel, sectionId, `Self-link detected on ${sectionId}`);
      assert.ok(rel in SECTION_GUIDES, `Broken related link ${rel} on ${sectionId}`);
    }
  }
});

test('resolveEffectiveGuideRole returns guest when signed out and matching role when signed in', () => {
  assert.equal(resolveEffectiveGuideRole(null), 'guest');
  assert.equal(resolveEffectiveGuideRole(makeUser('doctor')), 'doctor');
  assert.equal(resolveEffectiveGuideRole(makeUser('merchant')), 'merchant');
});

test('Accessible sections filter strictly respects user role boundaries', () => {
  const guestSections = getAccessibleSectionGuides(null).map((s) => s.id);
  assert.ok(guestSections.includes('storefront'));
  assert.ok(guestSections.includes('healthcare'));
  assert.ok(guestSections.includes('jobs'));
  assert.ok(!guestSections.includes('admin'));
  assert.ok(!guestSections.includes('doctor'));

  const customerSections = getAccessibleSectionGuides(makeUser('customer')).map(
    (s) => s.id
  );
  assert.ok(customerSections.includes('tracking'));
  assert.ok(!customerSections.includes('admin'));
  assert.ok(!customerSections.includes('merchant'));

  const adminSections = getAccessibleSectionGuides(makeUser('admin'), true).map(
    (s) => s.id
  );
  assert.ok(adminSections.includes('admin'));
  assert.ok(adminSections.includes('business'));
  assert.ok(adminSections.includes('medical'));
});

test('getRelatedSectionGuides filters locked portals unless includeLocked is true', () => {
  const forGuest = getRelatedSectionGuides('healthcare', null, false, false).map(
    (s) => s.id
  );
  assert.ok(!forGuest.includes('doctor'));
  assert.ok(!forGuest.includes('medical'));

  const forGuestWithLocked = getRelatedSectionGuides(
    'healthcare',
    null,
    false,
    true
  ).map((s) => s.id);
  assert.ok(forGuestWithLocked.includes('doctor'));
  assert.ok(forGuestWithLocked.includes('medical'));
});

test('searchSectionGuides finds sections across titles, tips, and role filters', () => {
  const videoResults = searchSectionGuides('فيديو');
  assert.ok(videoResults.some((s) => s.id === 'doctor'));

  const erpResults = searchSectionGuides('الجرد');
  assert.ok(erpResults.some((s) => s.id === 'business'));

  const doctorRoleOnly = searchSectionGuides('', 'doctor');
  assert.ok(doctorRoleOnly.some((s) => s.id === 'doctor'));
  assert.ok(doctorRoleOnly.some((s) => s.id === 'healthcare'));
  assert.ok(!doctorRoleOnly.some((s) => s.id === 'admin'));
});

test('canInspectOtherGuideRoles allows active admin only and blocks all other roles', () => {
  assert.equal(canInspectOtherGuideRoles(null), false);
  assert.equal(canInspectOtherGuideRoles(makeUser('customer')), false);
  assert.equal(canInspectOtherGuideRoles(makeUser('staff')), false);
  assert.equal(canInspectOtherGuideRoles(makeUser('doctor')), false);
  assert.equal(canInspectOtherGuideRoles(makeUser('admin')), true);
  assert.equal(
    canInspectOtherGuideRoles({ ...makeUser('admin'), accountStatus: 'suspended' }),
    false
  );
});

test('searchAccessibleSectionGuides hides unauthorized sections from guest, customer, doctor, and restricted staff', () => {
  const guestIds = searchAccessibleSectionGuides('', null).map((s) => s.id);
  assert.deepEqual(guestIds, ['storefront', 'haraj', 'real_estate', 'healthcare', 'jobs']);

  const customerIds = searchAccessibleSectionGuides('', makeUser('customer')).map((s) => s.id);
  assert.ok(!customerIds.includes('admin'));
  assert.ok(!customerIds.includes('merchant'));
  assert.ok(!customerIds.includes('business'));
  assert.ok(!customerIds.includes('doctor'));
  assert.ok(customerIds.includes('tracking'));

  const doctorIds = searchAccessibleSectionGuides('', makeUser('doctor')).map((s) => s.id);
  assert.deepEqual(doctorIds, ['healthcare', 'jobs', 'doctor']);

  const restrictedStaff: PlatformUser = {
    ...makeUser('staff'),
    staffTitle: 'مدقق حسابات',
    permissions: ['admin_dashboard', 'approve_accounts', 'healthcare_directory'],
  };
  const staffIds = searchAccessibleSectionGuides('', restrictedStaff).map((s) => s.id);
  assert.deepEqual(staffIds, ['healthcare', 'admin']);
});

test('getPlaybookForUser blocks cross-role preview for non-admins and filters steps/highlights strictly by permissions', () => {
  const customer = makeUser('customer');
  // Attempting to inspect admin playbook as customer still returns customer's own playbook
  const customerPlaybook = getPlaybookForUser(customer, false, 'admin');
  assert.equal(customerPlaybook.role, 'customer');
  assert.ok(customerPlaybook.journeySteps.every((s) => s.targetSection !== 'admin'));

  // Restricted staff only sees permitted targets & tailored highlights (no finance/storefront)
  const financeOnlyStaff: PlatformUser = {
    ...makeUser('staff'),
    staffTitle: 'مطابق حوالات',
    permissions: ['admin_dashboard', 'manage_finance_wallets'],
  };
  const staffPlaybook = getPlaybookForUser(financeOnlyStaff, false, 'admin');
  assert.equal(staffPlaybook.role, 'staff');
  assert.deepEqual(
    staffPlaybook.journeySteps.map((s) => s.targetSection),
    ['admin']
  );
  assert.ok(staffPlaybook.subtitleAr.includes('مطابق حوالات'));

  // Medical sub-account without jobs_post or doctor_portal does not see jobs or doctor steps
  const hospReceptionist: PlatformUser = {
    ...makeUser('hospital'),
    parentMedicalUserId: 'usr-hosp-1',
    medicalSubAccountTitle: 'منسق استقبال',
    permissions: ['medical_portal', 'healthcare_directory'],
  };
  const hospSubPlaybook = getPlaybookForUser(hospReceptionist, false);
  const targetSections = hospSubPlaybook.journeySteps.map((s) => s.targetSection);
  assert.ok(targetSections.includes('medical'));
  assert.ok(targetSections.includes('healthcare'));
  assert.ok(!targetSections.includes('doctor'));
  assert.ok(!targetSections.includes('jobs'));

  // Admin CAN preview another role's playbook
  const adminPreviewDoctor = getPlaybookForUser(makeUser('admin'), true, 'doctor');
  assert.equal(adminPreviewDoctor.role, 'doctor');
});

test('resolveSectionGuideForUser tailors admin and jobs text to granted permissions and falls back if unauthorized', () => {
  const customerOnAdmin = resolveSectionGuideForUser('admin', makeUser('customer'), false);
  assert.equal(customerOnAdmin.id, 'storefront');

  const customerOnJobs = resolveSectionGuideForUser('jobs', makeUser('customer'), false);
  assert.ok(!customerOnJobs.quickStepsAr.join(' ').includes('انشر شاغراً'));

  const catalogStaff: PlatformUser = {
    ...makeUser('staff'),
    permissions: ['admin_dashboard', 'approve_accounts'],
  };
  const staffOnAdmin = resolveSectionGuideForUser('admin', catalogStaff, false);
  assert.ok(staffOnAdmin.quickStepsAr[0].includes('الوثائق القانونية'));
  assert.ok(!staffOnAdmin.quickStepsAr.join(' ').includes('الحوالات'));
});
