import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LAHGTNA_OMNIVOICE_PRESETS,
  formatNaturalArabicForTts,
  formatReplyForVoiceSpeech,
  normalizeLahgtnaPhonetics,
  resolveLahgtnaTimbre,
  runLahgtnaVoiceCalibrationAudit,
} from './lahgtnaOmniVoiceCore';
import {
  planVoicePlaybackPipeline,
  selectBestArabicVoice,
} from '../../utils/arabicSpeechPlayer';
import {
  buildGenderMatchedTtsStyle,
  buildTtsStyleDirective,
  inferSpeechEngineMode,
  mergeAiAssistantSettings,
  resolveSpeechEngineOrder,
  sanitizeSpeechEngineOrder,
} from '../../utils/kanzAiHelpers';

test('runLahgtnaVoiceCalibrationAudit validates all 5 Yemeni dialect presets (male & female pairs) and detune math', () => {
  const audit = runLahgtnaVoiceCalibrationAudit();
  assert.equal(audit.ok, true, `Voice calibration issues: ${audit.issues.join('; ')}`);
  assert.equal(audit.presetCount, 10);
  assert.equal(audit.presetCount, LAHGTNA_OMNIVOICE_PRESETS.length);
  assert.equal(audit.dialectCoverage.length, 5);
  assert.equal(audit.malePresetCount, 5);
  assert.equal(audit.femalePresetCount, 5);
  assert.equal(audit.dialectGenderPairsComplete, true);
});

test('normalizeLahgtnaPhonetics strips markdown, verbalizes currencies/codes, and adapts dialects', () => {
  const raw = '**مرحباً** السعر `15000` ر.ي أو 100 SAR ($50 USD) مع خصم 15% وتأكيد OTP و QR و GPS و 3D و AI!';
  const sanaani = normalizeLahgtnaPhonetics(raw, 'sanaani');
  assert.equal(sanaani.includes('*'), false);
  assert.equal(sanaani.includes('`'), false);
  assert.ok(sanaani.includes('ريال يمني'));
  assert.ok(sanaani.includes('ريال سعودي'));
  assert.ok(sanaani.includes('دولار أمريكي'));
  assert.ok(sanaani.includes('بالمئة'));
  assert.ok(sanaani.includes('رمز التحقق'));
  assert.ok(sanaani.includes('كيو آر'));
  assert.ok(sanaani.includes('الموقع الجغرافي'));
  assert.ok(sanaani.includes('ثلاثي الأبعاد'));
  assert.ok(sanaani.includes('الذكاء الاصطناعي'));

  const s2 = normalizeLahgtnaPhonetics('أهلاً وسهلاً ماذا تحتاج الآن', 'sanaani');
  assert.ok(s2.includes('ذلحين'));
  const a2 = normalizeLahgtnaPhonetics('أهلاً وسهلاً ممتاز الآن', 'adeni');
  assert.ok(a2.includes('عال العال'));
  assert.ok(a2.includes('دحين'));
  const h2 = normalizeLahgtnaPhonetics('حسناً لا مشكلة', 'hadhrami');
  assert.ok(h2.includes('ما شي باس'));
  const t2 = normalizeLahgtnaPhonetics('شكراً لك وتحت أمرك', 'taizi');
  assert.ok(t2.includes('تسلم يا طيب'));
});

test('formatNaturalArabicForTts preserves fluent Arabic without choppy commas or forced slang', () => {
  const jobsGreeting =
    'أهلاً بك! لنعثر معاً على فرصتك الوظيفية أو نجهز إعلان التوظيف المثالي الآن وبكل سهولة.';
  const clean = formatNaturalArabicForTts(jobsGreeting, 240);
  assert.equal(clean.includes('، أو'), false);
  assert.equal(clean.includes('ذلحين'), false);
  assert.equal(clean.includes('حالي قوي'), false);
  assert.ok(clean.includes('فرصتك الوظيفية أو نجهز'));

  const viaBalanced = formatReplyForVoiceSpeech(jobsGreeting, 'yemeni_balanced', 240);
  assert.equal(viaBalanced.includes('، أو'), false);
});

test('formatReplyForVoiceSpeech caps long responses cleanly on sentence boundaries', () => {
  const longText =
    'الجملة الأولى تشرح تفاصيل المنتج بالكامل بالريال اليمني. الجملة الثانية توضح ضمان فحص الصندوق لمدة 24 ساعة في جميع المحافظات. الجملة الثالثة تصف خيارات الدفع المتعددة عبر المحافظ الإلكترونية.';
  const short = formatReplyForVoiceSpeech(longText, 'yemeni_balanced', 130);
  assert.ok(short.length <= 130);
  assert.ok(short.endsWith('.') || short.endsWith('،') || short.length > 55);
});

test('resolveLahgtnaTimbre computes exact detune cents and clamps pitch/rate safely', () => {
  const male = resolveLahgtnaTimbre('male', undefined, undefined, 'sanaani');
  assert.equal(male.pitch, 0.75);
  assert.equal(male.detuneCents, Math.round(1200 * Math.log2(0.75)));
  assert.ok((male.presenceGainDb || 0) > 0);

  const clamped = resolveLahgtnaTimbre('female', 2.5, 0.3, 'adeni');
  assert.equal(clamped.pitch, 1.45);
  assert.equal(clamped.speechRate, 0.7);
});

test('planVoicePlaybackPipeline routes engines consistently across Gemini/Sovereign/DSP/Native', () => {
  const hybrid = planVoicePlaybackPipeline({
    text: 'مرحباً بك 1000 ر.ي',
    gender: 'male',
    dialect: 'sanaani',
    speechEngine: 'lahgtna_omnivoice',
    preferGeminiNeural: true,
  });
  assert.equal(hybrid.resolvedEndpoint, '/api/ai/tts');
  assert.equal(hybrid.useBrowserFirst, false);
  assert.equal(hybrid.forceDspAcoustic, false);
  assert.ok(hybrid.cleanedText.includes('ريال يمني'));

  const dsp = planVoicePlaybackPipeline({
    text: 'اختبار المعالج الصوتي',
    gender: 'female',
    speechEngine: 'dsp_acoustic',
  });
  assert.equal(dsp.resolvedEndpoint, '/api/ai/tts/arabic');
  assert.equal(dsp.forceDspAcoustic, true);

  const native = planVoicePlaybackPipeline({
    text: 'اختبار المتصفح',
    speechEngine: 'native_neural',
  });
  assert.equal(native.useBrowserFirst, true);
});

test('selectBestArabicVoice ranks Arabic locales and gender-labelled voices without choosing a non-Arabic voice', () => {
  const voices = [
    { name: 'English US', lang: 'en-US' },
    { name: 'Arabic Female', lang: 'ar-SA' },
    { name: 'Arabic Yemen', lang: 'ar-YE' },
  ];
  assert.equal(selectBestArabicVoice(voices, 'female')?.name, 'Arabic Yemen');

  const genderChoice = [
    { name: 'Arabic Voice 1', lang: 'ar-SA' },
    { name: 'Arabic Female', lang: 'ar-SA' },
  ];
  assert.equal(selectBestArabicVoice(genderChoice, 'female')?.name, 'Arabic Female');
  assert.equal(selectBestArabicVoice([], 'male'), null);
});

test('buildTtsStyleDirective enforces strict Arabic-only pronunciation and concise natural tone', () => {
  const dir = buildTtsStyleDirective({ dialect: 'sanaani', personaStylePrompt: 'Friendly merchant' });
  assert.ok(dir.includes('Speak strictly in Arabic only'));
  assert.ok(dir.includes('تحدث باللغة العربية فقط'));
});

test('buildGenderMatchedTtsStyle never applies male elder merchant prompt to female Jobs voice Kore', () => {
  const jobsFemaleStyle = buildGenderMatchedTtsStyle({
    voiceName: 'Kore',
    dialect: 'sanaani',
    personaGender: 'male',
    personaStylePrompt: 'Warm, trustworthy elder Yemeni merchant from Sanaa',
    section: 'jobs',
  });
  assert.equal(/elder|merchant/i.test(jobsFemaleStyle), false);
  assert.ok(/female/i.test(jobsFemaleStyle));
  assert.ok(/natural|bright|confident/i.test(jobsFemaleStyle));

  const storefrontMaleStyle = buildGenderMatchedTtsStyle({
    voiceName: 'Charon',
    dialect: 'yemeni_balanced',
    personaGender: 'male',
    personaStylePrompt: 'Calm, warm, natural male Arabic voice',
    section: 'storefront',
  });
  assert.ok(/male/i.test(storefrontMaleStyle));
});

test('speech engine priority chain: granular ordering, fallback resolution, and mode inference', () => {
  // 1. Sanitization fills missing and guarantees all core engines
  const order1 = sanitizeSpeechEngineOrder(['piper', 'gemini']);
  assert.deepEqual(order1, ['piper', 'gemini', 'azure', 'browser']);

  // 2. Resolve speech engine order filters out browser and preserves user sequence
  const resolve1 = resolveSpeechEngineOrder({ speechEngineOrder: ['piper', 'azure', 'gemini', 'browser'] });
  assert.deepEqual(resolve1, ['piper', 'azure', 'gemini']);

  const resolve2 = resolveSpeechEngineOrder({ speechEngineOrder: ['gemini', 'piper', 'azure', 'browser'] });
  assert.deepEqual(resolve2, ['gemini', 'piper', 'azure']);

  // 3. Infer mode
  assert.equal(inferSpeechEngineMode(['azure', 'gemini', 'piper', 'browser']), 'auto_hybrid');
  assert.equal(inferSpeechEngineMode(['azure', 'piper', 'gemini', 'browser']), 'azure_preferred');
  assert.equal(inferSpeechEngineMode(['gemini', 'azure', 'piper', 'browser']), 'gemini_preferred');
  assert.equal(inferSpeechEngineMode(['piper', 'azure', 'gemini', 'browser']), 'piper_preferred');
  assert.equal(inferSpeechEngineMode(['gemini', 'piper', 'azure', 'browser']), 'custom_order');

  // 4. Persistence through mergeAiAssistantSettings
  const merged = mergeAiAssistantSettings({
    speechEngineOrder: ['piper', 'azure', 'gemini', 'browser'],
    speechEngine: 'piper_preferred',
  });
  assert.deepEqual(merged.speechEngineOrder, ['piper', 'azure', 'gemini', 'browser']);
  assert.equal(merged.primarySpeechEngine, 'piper');
  assert.equal(merged.speechEngine, 'piper_preferred');

  // 5. Defaults prioritize Gemini Live / Gemini Neural first
  const defaultMerged = mergeAiAssistantSettings(undefined);
  assert.equal(defaultMerged.speechEngine, 'gemini_preferred');
  assert.equal(defaultMerged.primarySpeechEngine, 'gemini');
  assert.deepEqual(defaultMerged.speechEngineOrder, ['gemini', 'azure', 'piper', 'browser']);
  assert.deepEqual(sanitizeSpeechEngineOrder(undefined), ['gemini', 'azure', 'piper', 'browser']);
  assert.deepEqual(resolveSpeechEngineOrder(undefined), ['gemini', 'azure', 'piper']);
  assert.deepEqual(sanitizeSpeechEngineOrder(undefined, 'auto_hybrid'), ['azure', 'gemini', 'piper', 'browser']);
});

