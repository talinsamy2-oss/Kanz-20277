import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MODERATION_SETTINGS,
  detectDuplicateTitleInList,
  evaluateContentSafety,
  mergeModerationSettings,
  normalizeModerationText,
  shouldAutoQuarantine,
} from './contentModerationEngine';

test('normalizeModerationText unifies Arabic forms, strips diacritics/tatweel, and normalizes obfuscation', () => {
  const raw = 'إِبـاحـيّـة مُـشَـفّـرة ٠١٢';
  const norm = normalizeModerationText(raw);
  assert.equal(norm, 'اباحيه مشفره 012');
});

test('evaluateContentSafety blocks unethical, explicit, illegal, and obfuscated content', () => {
  const explicitRes = evaluateContentSafety({
    targetType: 'product',
    title: 'منتج إباحي خاص',
    description: 'مقاطع مخلة للكبار فقط',
    price: 5000,
  });
  assert.equal(explicitRes.decision, 'reject');
  assert.equal(explicitRes.moderationStatus, 'rejected');
  assert.equal(explicitRes.category, 'unethical_or_prohibited');

  const obfuscatedRes = evaluateContentSafety({
    targetType: 'haraj',
    title: 'للبيع مـ.خـ.د.ر.ا.ت متنوعة',
    description: 'توصيل فوري وسري',
    price: 15000,
  });
  assert.equal(obfuscatedRes.decision, 'reject');
  assert.equal(obfuscatedRes.category, 'unethical_or_prohibited');
});

test('evaluateContentSafety blocks gibberish, repetitive characters, placeholder words, and absurd prices', () => {
  const gibberish = evaluateContentSafety({
    targetType: 'product',
    title: 'ههههههه',
    description: 'وصف عادي',
    price: 1000,
  });
  assert.equal(gibberish.decision, 'reject');
  assert.equal(gibberish.category, 'absurd_or_spam');

  const testSpam = evaluateContentSafety({
    targetType: 'haraj',
    title: 'asdf',
    description: 'تجربة عبثية للنشر في الحراج',
    price: 2000,
  });
  assert.equal(testSpam.decision, 'reject');

  const symbolsOnly = evaluateContentSafety({
    targetType: 'product',
    title: '123456',
    description: 'وصف',
    price: 500,
  });
  assert.equal(symbolsOnly.decision, 'reject');

  const absurdPrice = evaluateContentSafety({
    targetType: 'product',
    title: 'عسل سدر دوعني أصلي',
    description: 'عسل طبيعي مضمون من حضرموت',
    price: 999_999_999,
  });
  assert.equal(absurdPrice.decision, 'reject');
  assert.equal(absurdPrice.category, 'suspicious_pricing');
});

test('evaluateContentSafety sends suspicious links or nominal Haraj prices to review and approves legitimate items', () => {
  const nominalHaraj = evaluateContentSafety({
    targetType: 'haraj',
    title: 'هاتف سامسونج مستعمل نظيف',
    description: 'الجهاز بحالة ممتازة مع الكرتون والشاحن الأصلي',
    price: 5,
  });
  assert.equal(nominalHaraj.decision, 'review');
  assert.equal(nominalHaraj.moderationStatus, 'pending_review');

  const customBan = evaluateContentSafety({
    targetType: 'product',
    title: 'سماعة بلوتوث تقليد درجة عاشرة',
    description: 'سماعة أصلية ممتازة',
    price: 4500,
    settings: {
      customBannedKeywords: ['تقليد'],
    },
  });
  assert.equal(customBan.decision, 'reject');

  const cleanProduct = evaluateContentSafety({
    targetType: 'product',
    title: 'بن يفاعي محمص طازج 500 جرام',
    description: 'بن يمني فاخر من مزارع يافع محمص بعناية',
    price: 6500,
    isVerifiedPublisher: true,
  });
  assert.equal(cleanProduct.decision, 'approve');
  assert.equal(cleanProduct.moderationStatus, 'approved');
});

test('detectDuplicateTitleInList, mergeModerationSettings, and shouldAutoQuarantine behave deterministically', () => {
  assert.equal(
    detectDuplicateTitleInList('عسل سدر أبيض', ['عسل سدر ابيض', 'بن خولاني']),
    true
  );
  assert.equal(
    detectDuplicateTitleInList('لوز يمني فاخر', ['عسل سدر ابيض', 'بن خولاني']),
    false
  );

  const merged = mergeModerationSettings({
    autoQuarantineReportThreshold: 2,
    customBannedKeywords: [' كلمة ', 'كلمة', 'أ'],
  });
  assert.equal(merged.autoQuarantineReportThreshold, 2);
  assert.deepEqual(merged.customBannedKeywords, ['كلمة']);
  assert.equal(merged.enabled, DEFAULT_MODERATION_SETTINGS.enabled);

  assert.equal(shouldAutoQuarantine(1, merged), false);
  assert.equal(shouldAutoQuarantine(2, merged), true);
  assert.equal(shouldAutoQuarantine(5, { enabled: false }), false);
});
