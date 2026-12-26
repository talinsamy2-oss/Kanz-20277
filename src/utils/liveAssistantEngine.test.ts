import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base64ToPcm16Float32,
  classifyLiveVoiceError,
  computeLiveReconnectDelay,
  computeLiveWorkflowStage,
  extractNavigationTarget,
  formatLiveDraftSummaryArabic,
  mapLiveOrderStatusArabic,
  normalizeArabicDigits,
  parseLiveCommandToActionIntent,
  pcm16FloatToBase64,
  resolveLiveMicrophoneMode,
  sanitizeBase64AudioClip,
  type LiveOrderDraft,
} from './liveAssistantEngine';

test('pcm16FloatToBase64 and base64ToPcm16Float32 round-trip 16-bit little-endian PCM accurately', () => {
  const input = new Float32Array([0, 0.5, -0.5, 1, -1, 0.25, -0.75]);
  const encoded = pcm16FloatToBase64(input);
  assert.ok(encoded.length > 0);
  const decoded = base64ToPcm16Float32(encoded);
  assert.equal(decoded.length, input.length);
  for (let i = 0; i < input.length; i += 1) {
    assert.ok(
      Math.abs(decoded[i] - input[i]) < 0.001,
      `sample ${i} mismatch: got ${decoded[i]}, expected ${input[i]}`
    );
  }
});

test('pcm16 handles empty input safely', () => {
  assert.equal(pcm16FloatToBase64(new Float32Array(0)), '');
  assert.equal(base64ToPcm16Float32('').length, 0);
});

test('computeLiveWorkflowStage tracks progress from intent -> draft -> confirming -> tracking', () => {
  assert.equal(
    computeLiveWorkflowStage({ hasDraft: false, isSubmitting: false, hasReceipt: false }),
    'intent'
  );
  assert.equal(
    computeLiveWorkflowStage({ hasDraft: true, isSubmitting: false, hasReceipt: false }),
    'draft_review'
  );
  assert.equal(
    computeLiveWorkflowStage({ hasDraft: true, isSubmitting: true, hasReceipt: false }),
    'confirming'
  );
  assert.equal(
    computeLiveWorkflowStage({ hasDraft: false, isSubmitting: false, hasReceipt: true }),
    'tracking'
  );
});

test('computeLiveReconnectDelay backs off and caps retries', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 10].map(computeLiveReconnectDelay),
    [1000, 2000, 4000, 8000, 16000, 30000, 30000]
  );
  assert.equal(computeLiveReconnectDelay(-1), 1000);
});

test('parseLiveCommandToActionIntent classifies Arabic purchase, craft, transport, topup, and tracking', () => {
  assert.equal(normalizeArabicDigits('٢ عسل سدر'), '2 عسل سدر');

  const buy = parseLiveCommandToActionIntent('أريد شراء ٢ عسل سدر والدفع عند الاستلام');
  assert.equal(buy.kind, 'purchase');
  assert.equal(buy.quantity, 2);
  assert.equal(buy.paymentHint, 'cod');

  const craft = parseLiveCommandToActionIntent('احجز لي فني صيانة طاقة شمسية عاجل');
  assert.equal(craft.kind, 'craft_booking');
  assert.equal(craft.urgency, 'urgent');

  const transport = parseLiveCommandToActionIntent('أبغى توصيل طرد من صنعاء إلى تعز بسيارة دينا');
  assert.equal(transport.kind, 'transport_booking');
  assert.equal(transport.vehicleType, 'truck');

  const track = parseLiveCommandToActionIntent('تتبع طلبي KNZ-4521');
  assert.equal(track.kind, 'order_tracking');
  assert.equal(track.trackingCode, 'KNZ-4521');

  const topup = parseLiveCommandToActionIntent('شحن المحفظة بمبلغ ١٥٠٠٠ عبر جيب');
  assert.equal(topup.kind, 'wallet_topup');
  assert.equal(topup.amountYer, 15000);
  assert.equal(topup.paymentHint, 'jaib');

  const confirm = parseLiveCommandToActionIntent('نعم اعتمد');
  assert.equal(confirm.kind, 'confirm');
});

test('formatLiveDraftSummaryArabic & mapLiveOrderStatusArabic render accurate Arabic details', () => {
  const draft: LiveOrderDraft = {
    kind: 'order',
    draftId: 'dr-1',
    storeId: 'st-2',
    storeName: 'مناحل دوعن للعسل الملكي',
    vendorType: 'retail',
    items: [{ productId: 'prd-201', title: 'عسل سدر دوعني', qty: 1, unitPriceYer: 38000 }],
    subtotalYer: 38000,
    deliveryFeeYer: 1200,
    totalPayableYer: 39200,
    pickupGovernorate: 'أمانة العاصمة',
    pickupDistrict: 'السبعين',
    dropoffGovernorate: 'أمانة العاصمة',
    dropoffDistrict: 'حدة',
    dropoffAddress: 'شارع حدة أمام المركز التجاري',
    currencyCode: 'YER',
    displayTotal: 39200,
    exchangeRate: 1,
    codEligible: true,
    walletBalanceYer: 50000,
    canPayFromWallet: true,
    availablePaymentMethods: [{ code: 'cod', nameAr: 'الدفع عند الاستلام', requiresReference: false }],
  };

  const summary = formatLiveDraftSummaryArabic(draft);
  assert.ok(summary.includes('عسل سدر دوعني'));
  assert.ok(summary.includes('مناحل دوعن'));
  assert.equal(mapLiveOrderStatusArabic('awaiting_driver', 'order'), 'جاهز — بانتظار قبول الكابتن');
});

test('classifyLiveVoiceError, resolveLiveMicrophoneMode, and sanitizeBase64AudioClip behave reliably', () => {
  const denied = classifyLiveVoiceError('NotAllowedError');
  assert.equal(denied.code, 'mic_permission_denied');
  assert.equal(denied.shouldFallbackToRecorder, false);
  assert.ok(denied.messageAr.includes('الميكروفون'));

  const noDevice = classifyLiveVoiceError('NotFoundError');
  assert.equal(noDevice.code, 'no_microphone');
  assert.equal(noDevice.shouldFallbackToRecorder, false);

  const networkSpeech = classifyLiveVoiceError('network');
  assert.equal(networkSpeech.code, 'speech_api_unavailable');
  assert.equal(networkSpeech.shouldFallbackToRecorder, true);

  assert.equal(
    resolveLiveMicrophoneMode({
      cloudLiveReady: true,
      hasMicStream: false,
      micMuted: false,
      isSpeechRecActive: false,
    }),
    'attach_mic_for_cloud'
  );
  assert.equal(
    resolveLiveMicrophoneMode({
      cloudLiveReady: true,
      hasMicStream: true,
      micMuted: false,
      isSpeechRecActive: false,
    }),
    'mute_cloud'
  );
  assert.equal(
    resolveLiveMicrophoneMode({
      cloudLiveReady: false,
      hasMicStream: false,
      micMuted: false,
      isSpeechRecActive: false,
      isRecorderActive: true,
    }),
    'stop_recorder'
  );

  const badAudio = sanitizeBase64AudioClip('short', 'audio/webm');
  assert.equal(badAudio.valid, false);
  const validPayload = Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');
  const okAudio = sanitizeBase64AudioClip(
    `data:audio/webm;codecs=opus;base64,${validPayload}`,
    'audio/webm;codecs=opus'
  );
  assert.equal(okAudio.valid, true);
  if (okAudio.valid) {
    assert.equal(okAudio.mimeType, 'audio/webm');
    assert.equal(okAudio.data, validPayload);
  }
});

test('extractNavigationTarget and parseLiveCommandToActionIntent cover healthcare, jobs, nearby, admin tabs, dev notes, and Sovereign Q&A', () => {
  assert.equal(extractNavigationTarget('افتح قسم المستشفيات والعيادات'), 'healthcare');
  assert.equal(extractNavigationTarget('خذني إلى بوابة الوظائف الشاغرة'), 'jobs');
  assert.equal(extractNavigationTarget('افتح كنز أعمال والفواتير'), 'business');
  assert.equal(extractNavigationTarget('افتح لوحة المركز الطبي'), 'medical');
  assert.equal(extractNavigationTarget('افتح لوحة الإدارة'), 'admin');

  assert.equal(
    parseLiveCommandToActionIntent('أريد البحث عن مستشفى أو عيادة أسنان').kind,
    'search_healthcare'
  );
  assert.equal(
    parseLiveCommandToActionIntent('هل توجد وظيفة محاسب شاغرة').kind,
    'search_jobs'
  );
  assert.equal(
    parseLiveCommandToActionIntent('ابحث عن متاجر قريبة مني على الخريطة').kind,
    'find_nearby'
  );
  assert.equal(
    parseLiveCommandToActionIntent('كم 50 دولار بالريال اليمني').kind,
    'ask_knowledge'
  );
  assert.equal(
    parseLiveCommandToActionIntent('1200 * 3').kind,
    'ask_knowledge'
  );
  assert.equal(
    parseLiveCommandToActionIntent('ما هي سياسة فحص الصندوق 24 ساعة؟').kind,
    'ask_knowledge'
  );
  assert.equal(
    parseLiveCommandToActionIntent('أعطني ملخص لوحة التحكم والموافقات المعلقة').kind,
    'admin_overview'
  );
  assert.equal(
    parseLiveCommandToActionIntent('سجل ملاحظة تطوير لتحسين عرض الجوال').kind,
    'record_dev_note'
  );
  assert.equal(
    parseLiveCommandToActionIntent('اعرض ملاحظات التطوير المفتوحة').kind,
    'list_dev_notes'
  );
  const adminNav = parseLiveCommandToActionIntent('افتح النزاعات والتحكيم');
  assert.equal(adminNav.kind, 'navigate_section');
  assert.equal(adminNav.navigationSection, 'admin');
  assert.equal(adminNav.adminTab, 'disputes');

  const notesTabNav = parseLiveCommandToActionIntent('افتح ملاحظات التطوير');
  assert.equal(notesTabNav.kind, 'navigate_section');
  assert.equal(notesTabNav.navigationSection, 'admin');
  assert.equal(notesTabNav.adminTab, 'dev_notes');
});

