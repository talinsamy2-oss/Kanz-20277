import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatLiveScreenSummary,
  normalizeLiveUiText,
  parseLiveUiCommand,
  pickBestUiCandidate,
  scoreLiveUiLabelMatch,
  type LiveUiCandidate,
  type LiveUiEntityDescriptor,
  type LiveUiNavResolver,
} from './liveUiAgent';
import { canUserAccessSection } from './roleArchitecture';
import {
  extractAdminTabTarget,
  extractNavigationTarget,
  parseLiveCommandToActionIntent,
} from './liveAssistantEngine';
import type { PlatformUser } from '../types/platform';

const navResolver: LiveUiNavResolver = (areaText) => {
  const adminTab = extractAdminTabTarget(areaText);
  if (adminTab) {
    return { section: 'admin', adminTab: adminTab.id };
  }
  const sec = extractNavigationTarget(areaText);
  return sec ? { section: sec } : null;
};

test('liveUiAgent normalizes Arabic and scores interactive UI candidates reliably', () => {
  assert.equal(normalizeLiveUiText('الخريطةُ والقريبُ منّي!'), 'الخريطه والقريب مني');

  const candidates: LiveUiCandidate[] = [
    { id: 'c1', kind: 'button', label: 'دخول / حسابي' },
    { id: 'c2', kind: 'button', label: 'الخريطة والقريب مني' },
    { id: 'c3', kind: 'button', label: 'نشر إعلان وظيفة' },
    { id: 'c4', kind: 'search', label: 'بحث في الوظائف', placeholder: 'ابحث بالمسمى الوظيفي...' },
    { id: 'c5', kind: 'tab', label: 'ملاحظات التطوير' },
  ];

  assert.equal(
    pickBestUiCandidate('الخريطة والقريب مني', candidates, ['button']).best?.id,
    'c2'
  );
  assert.equal(
    pickBestUiCandidate('اعلان وظيفه', candidates, ['button']).best?.id,
    'c3'
  );
  assert.equal(
    pickBestUiCandidate('ملاحظات التطوير', candidates, ['button', 'tab']).best?.id,
    'c5'
  );
  assert.equal(
    pickBestUiCandidate(
      'احجز موعد في مستشفى الرحمة',
      [{ id: 'book', kind: 'button', label: 'حجز موعد', contextLabel: 'مستشفى الرحمة' }],
      ['button']
    ).best?.id,
    'book'
  );
  assert.ok(scoreLiveUiLabelMatch('عسل', 'بيع وشراء') === 0);
});

test('live screen inspection recognizes visible result cards and their available actions', () => {
  const inspection = parseLiveUiCommand('اعرض النتائج', navResolver);
  assert.equal(inspection?.operation, 'list_controls');

  const entities: LiveUiEntityDescriptor[] = [
    {
      kind: 'product',
      label: 'عسل سدر دوعني',
      summary: 'الأغذية · متجر النحال · 12,000 ر.ي · متوفر',
      actions: ['عرض سريع', 'أضف للسلة'],
    },
    {
      kind: 'healthcare_facility',
      label: 'مستشفى الرحمة',
      summary: 'مستشفى · صنعاء · طوارئ 24 ساعة',
      actions: ['حجز موعد', 'الاتجاهات'],
    },
  ];
  const summary = formatLiveScreenSummary(entities, ['بحث المنتجات']);

  assert.ok(summary.includes('عسل سدر دوعني'));
  assert.ok(summary.includes('12,000 ر.ي'));
  assert.ok(summary.includes('مستشفى الرحمة'));
  assert.ok(summary.includes('حجز موعد'));
  assert.ok(summary.includes('بحث المنتجات'));
});

test('parseLiveUiCommand parses search, click, fill, scroll, list_controls, and compound navigate+act', () => {
  const compoundSearch = parseLiveUiCommand('افتح الوظائف ثم ابحث عن محاسب مالي', navResolver);
  assert.ok(compoundSearch);
  assert.equal(compoundSearch.operation, 'search');
  assert.equal(compoundSearch.section, 'jobs');
  assert.equal(compoundSearch.searchQuery, 'محاسب مالي');

  const compoundClick = parseLiveUiCommand(
    'افتح المتاجر والخدمات واضغط زر الخريطة والقريب مني',
    navResolver
  );
  assert.ok(compoundClick);
  assert.equal(compoundClick.operation, 'click_button');
  assert.equal(compoundClick.section, 'storefront');
  assert.equal(compoundClick.targetLabel, 'الخريطة والقريب مني');

  const searchInScreen = parseLiveUiCommand('ابحث في الشاشة عن عسل سدر', navResolver);
  assert.ok(searchInScreen);
  assert.equal(searchInScreen.operation, 'search');
  assert.equal(searchInScreen.searchQuery, 'عسل سدر');

  const clickBtn = parseLiveUiCommand('اضغط زر نشر إعلان وظيفة', navResolver);
  assert.ok(clickBtn);
  assert.equal(clickBtn.operation, 'click_button');
  assert.equal(clickBtn.targetLabel, 'نشر إعلان وظيفة');

  const fillField = parseLiveUiCommand('اكتب صنعاء - حدة في حقل العنوان', navResolver);
  assert.ok(fillField);
  assert.equal(fillField.operation, 'fill_field');
  assert.equal(fillField.value, 'صنعاء - حدة');
  assert.equal(fillField.fieldLabel, 'العنوان');

  const scrollDown = parseLiveUiCommand('انزل لتحت', navResolver);
  assert.equal(scrollDown?.operation, 'scroll');
  assert.equal(scrollDown?.scrollDirection, 'down');

  const listCtrl = parseLiveUiCommand('ما هي الأزرار المتاحة', navResolver);
  assert.equal(listCtrl?.operation, 'list_controls');
});

test('parseLiveCommandToActionIntent routes live UI directives cleanly without breaking domain intents', () => {
  const uiClick = parseLiveCommandToActionIntent('اضغط زر الخريطة والقريب مني');
  assert.equal(uiClick.kind, 'ui_interact');
  assert.equal(uiClick.uiDirective?.operation, 'click_button');

  const uiSearch = parseLiveCommandToActionIntent('افتح الوظائف ثم ابحث عن صيدلي');
  assert.equal(uiSearch.kind, 'ui_interact');
  assert.equal(uiSearch.uiDirective?.section, 'jobs');
  assert.equal(uiSearch.uiDirective?.searchQuery, 'صيدلي');

  const screenInspection = parseLiveCommandToActionIntent('اعرض النتائج');
  assert.equal(screenInspection.kind, 'ui_interact');
  assert.equal(screenInspection.uiDirective?.operation, 'list_controls');

  // Existing domain intents stay intact
  assert.equal(parseLiveCommandToActionIntent('أظهر لي المستشفيات والعيادات').kind, 'search_healthcare');
  assert.equal(parseLiveCommandToActionIntent('هل توجد وظيفة محاسب شاغرة').kind, 'search_jobs');
  assert.equal(parseLiveCommandToActionIntent('ابحث عن متاجر قريبة مني على الخريطة').kind, 'find_nearby');
});

test('RBAC blocks live UI admin section directives for customers while allowing public & authorized views', () => {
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

  const customer = makeUser({ id: 'u-cust', name: 'سالم', role: 'customer' });
  const admin = makeUser({ id: 'u-adm', name: 'مدير النظام', role: 'admin' });

  const adminDirective = parseLiveCommandToActionIntent('افتح لوحة التحكم ثم ابحث عن حوالة');
  assert.equal(adminDirective.kind, 'ui_interact');
  assert.equal(adminDirective.uiDirective?.section, 'admin');
  assert.equal(adminDirective.uiDirective?.searchQuery, 'حوالة');

  assert.equal(canUserAccessSection(customer, adminDirective.uiDirective!.section!), false);
  assert.equal(canUserAccessSection(admin, adminDirective.uiDirective!.section!), true);

  const jobsDirective = parseLiveCommandToActionIntent('افتح الوظائف ثم ابحث عن محاسب');
  assert.equal(canUserAccessSection(customer, jobsDirective.uiDirective!.section!), true);
});

