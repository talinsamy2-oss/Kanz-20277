import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cleanDisplayText,
  formatCategoryLabel,
  formatStoreName,
  PORTAL_LABELS,
} from './arabicTextHelper';

test('cleanDisplayText removes consecutive duplicate words and trims whitespace', () => {
  assert.equal(
    cleanDisplayText('متجر   متجر أصالة البن للتحميص'),
    'متجر أصالة البن للتحميص',
  );
  assert.equal(
    cleanDisplayText('  معرض معرض النخبة  '),
    'معرض النخبة',
  );
});

test('cleanDisplayText normalizes spacing around slashes and Arabic category labels', () => {
  assert.equal(
    formatCategoryLabel('سوبر ماركت /بقالة'),
    'سوبر ماركت / بقالة',
  );
  assert.equal(
    formatCategoryLabel('إلكترونيات/هواتف  / إكسسوارات'),
    'إلكترونيات / هواتف / إكسسوارات',
  );
  assert.equal(
    formatCategoryLabel('ازياء و ملابس'),
    'أزياء وملابس',
  );
});

test('formatStoreName handles empty inputs gracefully', () => {
  assert.equal(formatStoreName(''), 'متجر معتمد');
  assert.equal(formatStoreName(null), 'متجر معتمد');
  assert.equal(formatStoreName('متجر متجر السعادة'), 'متجر السعادة');
});

test('PORTAL_LABELS provides unified Arabic full and short names', () => {
  assert.equal(PORTAL_LABELS.storefront.full, 'المتاجر والخدمات');
  assert.equal(PORTAL_LABELS.haraj.full, 'بيع وشراء');
  assert.equal(PORTAL_LABELS.business.full, 'إدارة الأعمال');
  assert.equal(PORTAL_LABELS.realEstate.full, 'العقارات');
});
