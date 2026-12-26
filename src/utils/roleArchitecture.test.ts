import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  NON_ADMIN_ROLES,
  PERMISSION_GROUPS,
  ROLE_CATALOG,
  ROLE_ORDER,
  SELF_SIGNUP_ROLES,
  STAFF_ROLE_TEMPLATES,
  buildCompleteRoleMatrix,
  canUserAccessSection,
  getAccessibleSectionsForUser,
  getUserTaskSummary,
  mergeMissingBaselinePermissions,
  resolveDefaultSectionForUser,
  resolvePrimaryPortalTarget,
  sanitizePermissionList,
} from './roleArchitecture';
import { INITIAL_COMMISSION_CONFIG } from '../data/seedData';
import type { PermissionKey, PlatformUser } from '../types/platform';

const makeUser = (overrides: Partial<PlatformUser>): PlatformUser => ({
  id: 'u-test',
  name: 'Test Account',
  phone: '771122334',
  role: 'customer',
  governorate: 'أمانة العاصمة',
  district: 'السبعين',
  whatsappVerified: true,
  accountStatus: 'active',
  walletBalance: 0,
  preferredWallet: 'jaib',
  walletNumber: '771122334',
  rating: 5,
  createdAt: '2026-12-01T00:00:00Z',
  ...overrides,
});

test('Every permission key belongs to exactly one permission group without duplicates', () => {
  const grouped = PERMISSION_GROUPS.flatMap((g) => g.permissions);
  const groupedSet = new Set(grouped);
  assert.equal(grouped.length, groupedSet.size, 'No duplicate permission keys in PERMISSION_GROUPS');
  assert.equal(groupedSet.size, ALL_PERMISSIONS.length, 'All PermissionKey entries are categorized');
  for (const key of ALL_PERMISSIONS) {
    assert.ok(groupedSet.has(key), `Permission ${key} missing from PERMISSION_GROUPS`);
  }
});

test('ROLE_CATALOG & seed config cover all 11 roles cleanly with strict signup guards', () => {
  assert.equal(ROLE_ORDER.length, 11);
  assert.equal(NON_ADMIN_ROLES.length, 10);
  assert.equal(SELF_SIGNUP_ROLES.length, 8);
  assert.equal(SELF_SIGNUP_ROLES.includes('admin'), false);
  assert.equal(SELF_SIGNUP_ROLES.includes('staff'), false);
  assert.equal(SELF_SIGNUP_ROLES.includes('doctor'), false);

  for (const role of ROLE_ORDER) {
    assert.ok(ROLE_CATALOG[role], `Missing ROLE_CATALOG entry for ${role}`);
    assert.ok(DEFAULT_ROLE_PERMISSIONS[role].length > 0, `Missing default perms for ${role}`);
    assert.ok(
      INITIAL_COMMISSION_CONFIG.roleEntryPermissions?.[role]?.length,
      `INITIAL_COMMISSION_CONFIG.roleEntryPermissions missing ${role}`
    );
  }
});

test('Each role resolves to its dedicated portal and respects RBAC section access overrides', () => {
  const hospital = makeUser({ role: 'hospital' });
  assert.equal(resolveDefaultSectionForUser(hospital), 'medical');
  assert.equal(resolvePrimaryPortalTarget(hospital).section, 'medical');
  assert.equal(canUserAccessSection(hospital, 'medical'), true);
  assert.equal(canUserAccessSection(hospital, 'healthcare'), true);
  assert.equal(canUserAccessSection(hospital, 'jobs'), true);
  assert.equal(canUserAccessSection(hospital, 'driver'), false);

  const pharmacy = makeUser({ role: 'pharmacy' });
  assert.equal(resolveDefaultSectionForUser(pharmacy), 'medical');
  assert.equal(canUserAccessSection(pharmacy, 'merchant'), true);
  assert.equal(canUserAccessSection(pharmacy, 'business'), true);

  // Admin can remove jobs_board + jobs_post from a customer and RBAC enforces it strictly
  const restrictedCustomer = makeUser({
    role: 'customer',
    permissions: ['view_storefront', 'place_orders', 'track_orders'],
  });
  assert.equal(canUserAccessSection(restrictedCustomer, 'storefront'), true);
  assert.equal(canUserAccessSection(restrictedCustomer, 'jobs'), false);
  assert.equal(canUserAccessSection(restrictedCustomer, 'healthcare'), false);

  // Guest gets public catalog sections only
  assert.equal(canUserAccessSection(null, 'storefront'), true);
  assert.equal(canUserAccessSection(null, 'healthcare'), true);
  assert.equal(canUserAccessSection(null, 'jobs'), true);
  assert.equal(canUserAccessSection(null, 'admin'), false);
  assert.equal(canUserAccessSection(null, 'medical'), false);
  assert.equal(canUserAccessSection(null, 'doctor'), false);

  const doctor = makeUser({ role: 'doctor', doctorFacilityId: 'hc-1', doctorProfileId: 'doc-1' });
  assert.equal(resolveDefaultSectionForUser(doctor), 'doctor');
  assert.equal(resolvePrimaryPortalTarget(doctor).section, 'doctor');
  assert.equal(canUserAccessSection(doctor, 'doctor'), true);
  assert.equal(canUserAccessSection(doctor, 'healthcare'), true);
  assert.equal(canUserAccessSection(doctor, 'medical'), false);
  assert.equal(canUserAccessSection(doctor, 'admin'), false);
});

test('Suspended or pending users receive zero accessible sections and zero primary portals', () => {
  const pendingMed = makeUser({ role: 'clinic', accountStatus: 'pending_approval' });
  assert.equal(resolvePrimaryPortalTarget(pendingMed).allowed, false);
  assert.equal(canUserAccessSection(pendingMed, 'medical'), false);
  assert.equal(getAccessibleSectionsForUser(pendingMed).length, 0);
});

test('sanitizePermissionList removes unknown strings and deduplicates validly', () => {
  const clean = sanitizePermissionList([
    'view_storefront',
    'hacked_super_root',
    'view_storefront',
    42,
    'jobs_post',
  ]);
  assert.deepEqual(clean, ['view_storefront', 'jobs_post']);
});

test('buildCompleteRoleMatrix preserves custom overrides while backfilling medical/staff defaults', () => {
  const matrix = buildCompleteRoleMatrix({
    customer: ['view_storefront', 'track_orders'],
  });
  assert.deepEqual(matrix.customer, ['view_storefront', 'track_orders']);
  assert.ok(matrix.hospital.includes('medical_portal'));
  assert.ok(matrix.medical_wholesaler.includes('business_erp'));
  assert.equal(matrix.admin.length, ALL_PERMISSIONS.length);
});

test('mergeMissingBaselinePermissions adds V2 keys only where appropriate for role baseline', () => {
  const legacyCustomer: PermissionKey[] = ['view_storefront', 'place_orders'];
  const upgradedCustomer = mergeMissingBaselinePermissions(
    legacyCustomer,
    'customer',
    ['healthcare_directory', 'jobs_board', 'business_erp', 'jobs_post']
  );
  assert.equal(upgradedCustomer.includes('healthcare_directory'), true);
  assert.equal(upgradedCustomer.includes('jobs_board'), true);
  // Customer baseline does NOT include business_erp or jobs_post
  assert.equal(upgradedCustomer.includes('business_erp'), false);
  assert.equal(upgradedCustomer.includes('jobs_post'), false);
});

test('Staff templates and task summaries produce actionable Arabic tasks', () => {
  assert.ok(STAFF_ROLE_TEMPLATES.length >= 4);
  for (const tpl of STAFF_ROLE_TEMPLATES) {
    assert.ok(tpl.permissions.includes('admin_dashboard'));
    assert.ok(tpl.title.length > 3);
  }
  const tasks = getUserTaskSummary(makeUser({ role: 'medical_wholesaler' }), true);
  assert.ok(tasks.length >= 3);
});

test('Unified Merchant + Kanz Business portal routes both merchant_portal and business_erp/store-staff cleanly to merchant section', () => {
  const merchantUser = makeUser({ role: 'merchant' });
  const merchantTarget = resolvePrimaryPortalTarget(merchantUser);
  assert.equal(merchantTarget.section, 'merchant');
  assert.equal(merchantTarget.allowed, true);

  const erpOnlyUser = makeUser({
    role: 'customer',
    permissions: ['view_storefront', 'business_erp'],
  });
  assert.equal(resolvePrimaryPortalTarget(erpOnlyUser, true).section, 'merchant');
  assert.equal(canUserAccessSection(erpOnlyUser, 'merchant', true), true);

  const storeStaffCustomer = makeUser({
    role: 'customer',
    permissions: ['view_storefront', 'place_orders'],
  });
  assert.equal(canUserAccessSection(storeStaffCustomer, 'merchant', true), true);
  assert.equal(resolvePrimaryPortalTarget(storeStaffCustomer, true).section, 'merchant');
});
