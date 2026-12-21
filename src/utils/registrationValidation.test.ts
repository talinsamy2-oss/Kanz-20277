import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidOptionalEmail,
  parseCommaSeparatedSpecialties,
  sanitizeMerchantStoreType,
  sanitizeOptionalInt,
  sanitizeOptionalPhotoDataUrl,
  validateRoleRegistrationFields,
} from './registrationValidation';

test('isValidOptionalEmail allows empty and valid emails, rejects malformed', () => {
  assert.equal(isValidOptionalEmail(''), true);
  assert.equal(isValidOptionalEmail(undefined), true);
  assert.equal(isValidOptionalEmail('merchant@kanz.ye'), true);
  assert.equal(isValidOptionalEmail('bad-email'), false);
  assert.equal(isValidOptionalEmail('a@b'), false);
});

test('sanitizeOptionalPhotoDataUrl permits safe image data URLs and http(s) only', () => {
  assert.equal(
    sanitizeOptionalPhotoDataUrl('data:image/jpeg;base64,abcdef'),
    'data:image/jpeg;base64,abcdef'
  );
  assert.equal(
    sanitizeOptionalPhotoDataUrl('https://cdn.example.com/id.jpg'),
    'https://cdn.example.com/id.jpg'
  );
  assert.equal(sanitizeOptionalPhotoDataUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeOptionalPhotoDataUrl('data:text/html,<script>'), undefined);
});

test('sanitizeOptionalInt and sanitizeMerchantStoreType clamp and allowlist safely', () => {
  assert.equal(sanitizeOptionalInt('12.7', 0, 60), 13);
  assert.equal(sanitizeOptionalInt(-5, 0, 60), 0);
  assert.equal(sanitizeOptionalInt('999', 0, 60), 60);
  assert.equal(sanitizeOptionalInt('abc', 0, 60), undefined);
  assert.equal(sanitizeMerchantStoreType('wholesale_hub'), 'wholesale_hub');
  assert.equal(sanitizeMerchantStoreType('admin_hack'), undefined);
});

test('parseCommaSeparatedSpecialties handles Arabic and English commas', () => {
  assert.deepEqual(parseCommaSeparatedSpecialties('باطنية، أطفال, أسنان\nطوارئ'), [
    'باطنية',
    'أطفال',
    'أسنان',
    'طوارئ',
  ]);
});

test('validateRoleRegistrationFields validates merchant, driver, craftsman, and medical rules', () => {
  assert.equal(
    validateRoleRegistrationFields({
      role: 'merchant',
      name: 'أحمد التاجر',
      storeName: '',
      storeCategory: 'تجارة عامة',
      savedAddress: 'شارع حدة جوار المركز',
    }).valid,
    false
  );
  assert.equal(
    validateRoleRegistrationFields({
      role: 'merchant',
      name: 'أحمد التاجر',
      storeName: 'متجر سبأ',
      storeCategory: 'تجارة عامة',
      savedAddress: 'شارع حدة جوار المركز',
      termsAccepted: true,
      requireTerms: true,
    }).valid,
    true
  );

  assert.equal(
    validateRoleRegistrationFields({
      role: 'driver',
      nationalIdNumber: '123',
      vehiclePlateNumber: 'أ 4521',
    }).valid,
    false
  );
  assert.equal(
    validateRoleRegistrationFields({
      role: 'driver',
      nationalIdNumber: '01010012345',
      vehiclePlateNumber: 'أ 4521',
    }).valid,
    true
  );

  assert.equal(
    validateRoleRegistrationFields({
      role: 'craftsman',
      craftSpecialty: 'تكييف وتبريد',
      craftExperienceYears: -1,
    }).valid,
    false
  );
  assert.equal(
    validateRoleRegistrationFields({
      role: 'hospital',
      medicalEntityPhone: '01234567',
      savedAddress: 'شارع الستين الجنوبي أمام حديقة السبعين',
    }).valid,
    true
  );
  assert.equal(
    validateRoleRegistrationFields({
      role: 'customer',
      password: 'Password123',
      confirmPassword: 'Password456',
    }).valid,
    false
  );
});
