import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CHARACTER_SECTIONS,
  DEFAULT_HELPER_CHARACTERS_CONFIG,
  computeCharacterAnchorStyle,
  matchInstantKnowledgeRule,
  normalizeArabicVoiceText,
  resolveEffectiveSectionCharacter,
  resolveFloatingAssistantAnchorStyle,
  sanitizeHelperCharactersConfig,
  type HelperKnowledgeRule,
} from './helperCharactersConfig';

test('sanitizeHelperCharactersConfig clamps values and drops invalid mascot/section overrides', () => {
  const clean = sanitizeHelperCharactersConfig({
    enabled: true,
    idleTimeoutSeconds: 500,
    reactionCooldownSec: 2,
    characterSizePx: 20,
    mobileCharacterSizePx: 199,
    speechSpeed: 3.5,
    speechPitch: 0.2,
    opacity: 0.1,
    offsetXPx: 400,
    anchorPreset: 'mid-right',
    defaultBottomPx: 999,
    accentColorOverride: '#0e7c5b',
    motionStyle: 'lively',
    renderMode: 'css_lite',
    speechLang: 'ar-SA',
    responseStyle: 'friendly',
    allowUserDrag: false,
    showHaloRing: false,
    showOnMobile: false,
    showOnDesktop: true,
    greetOnSectionChange: false,
    continuousListening: false,
    sectionOverrides: {
      storefront: {
        enabled: true,
        nameAr: 'يوسف المطور',
        roleAr: 'مساعد التسوق السريع',
        greetingAr: 'مرحباً بك في المتجر الذكي!',
        mascotId: 'delivery_scooter',
        accentHex: '#10b981',
        ringHex: 'bad-hex',
        voiceHint: 'صوت ودود وسريع',
      },
      invalid_sec: { enabled: false },
      driver: {
        // @ts-expect-error testing invalid mascot id
        mascotId: 'broken_id',
        enabled: false,
      },
    },
  });

  assert.equal(clean.idleTimeoutSeconds, 120);
  assert.equal(clean.reactionCooldownSec, 5);
  assert.equal(clean.characterSizePx, 48);
  assert.equal(clean.mobileCharacterSizePx, 112);
  assert.equal(clean.speechSpeed, 1.35);
  assert.equal(clean.speechPitch, 0.75);
  assert.equal(clean.opacity, 0.5);
  assert.equal(clean.offsetXPx, 160);
  assert.equal(clean.anchorPreset, 'mid-right');
  assert.equal(clean.defaultSide, 'right');
  assert.equal(clean.defaultBottomPx, 180);
  assert.equal(clean.accentColorOverride, '#0E7C5B');
  assert.equal(clean.motionStyle, 'lively');
  assert.equal(clean.renderMode, 'css_lite');
  assert.equal(clean.speechLang, 'ar-SA');
  assert.equal(clean.responseStyle, 'friendly');
  assert.equal(clean.allowUserDrag, false);
  assert.equal(clean.showHaloRing, false);
  assert.equal(clean.showOnMobile, false);
  assert.equal(clean.greetOnSectionChange, false);
  assert.equal(clean.continuousListening, false);
  assert.equal(clean.sectionOverrides.storefront?.nameAr, 'يوسف المطور');
  assert.equal(clean.sectionOverrides.storefront?.roleAr, 'مساعد التسوق السريع');
  assert.equal(clean.sectionOverrides.storefront?.accentHex, '#10B981');
  assert.equal(clean.sectionOverrides.storefront?.ringHex, undefined);
  assert.equal(clean.sectionOverrides.storefront?.mascotId, 'delivery_scooter');
  assert.equal(clean.sectionOverrides.driver?.mascotId, undefined);
  assert.equal(clean.sectionOverrides.driver?.enabled, false);
});

test('resolveEffectiveSectionCharacter applies overrides, global accent, and global disable', () => {
  const cfg = sanitizeHelperCharactersConfig({
    ...DEFAULT_HELPER_CHARACTERS_CONFIG,
    enabled: true,
    accentColorOverride: '#123456',
    sectionOverrides: {
      haraj: {
        nameAr: 'أبو خالد',
        roleAr: 'مشرف المزاد الحي',
        greetingAr: 'حياكم في حراج اليوم',
        mascotId: 'haraj_host',
        accentHex: '#B45309',
      },
      jobs: { enabled: false },
    },
  });

  const haraj = resolveEffectiveSectionCharacter('haraj', cfg);
  assert.equal(haraj.enabled, true);
  assert.equal(haraj.profile.nameAr, 'أبو خالد');
  assert.equal(haraj.profile.roleAr, 'مشرف المزاد الحي');
  assert.equal(haraj.profile.accentHex, '#B45309');

  const storefront = resolveEffectiveSectionCharacter('storefront', cfg);
  assert.equal(storefront.profile.accentHex, '#123456');

  const jobs = resolveEffectiveSectionCharacter('jobs', cfg);
  assert.equal(jobs.enabled, false);

  const disabledAll = resolveEffectiveSectionCharacter('storefront', {
    ...cfg,
    enabled: false,
  });
  assert.equal(disabledAll.enabled, false);
});

test('computeCharacterAnchorStyle maps all corner/middle presets accurately', () => {
  const topRight = computeCharacterAnchorStyle(
    sanitizeHelperCharactersConfig({ anchorPreset: 'top-right', offsetXPx: 24, defaultBottomPx: 48 })
  );
  assert.deepEqual(topRight, { right: '24px', top: '48px' });

  const midLeft = computeCharacterAnchorStyle(
    sanitizeHelperCharactersConfig({ anchorPreset: 'mid-left', offsetXPx: 12 })
  );
  assert.deepEqual(midLeft, { left: '12px', top: '50%', transform: 'translateY(-50%)' });
});

test('resolveFloatingAssistantAnchorStyle avoids mobile nav, cart overlap, and right sidebar rail', () => {
  const base = DEFAULT_HELPER_CHARACTERS_CONFIG;

  // Mobile with bottom nav and cart on left -> assistant stays on right, 12px above 64px nav
  const mobileOpposite = resolveFloatingAssistantAnchorStyle({
    config: base,
    isMobile: true,
    hasMobileBottomNav: true,
    mobileBottomNavHeightPx: 64,
    cartRect: { side: 'left', bottomPx: 76, heightPx: 40 },
  });
  assert.equal(mobileOpposite.side, 'right');
  assert.deepEqual(mobileOpposite.style, { right: '12px', bottom: '76px' });

  // Mobile when both share the left corner -> assistant lifts cleanly above cart (76 + 40 + 10 = 126)
  const mobileSameCorner = resolveFloatingAssistantAnchorStyle({
    config: sanitizeHelperCharactersConfig({ anchorPreset: 'bottom-left', defaultBottomPx: 20 }),
    isMobile: true,
    hasMobileBottomNav: true,
    mobileBottomNavHeightPx: 64,
    cartRect: { side: 'left', bottomPx: 76, heightPx: 40 },
  });
  assert.equal(mobileSameCorner.side, 'left');
  assert.deepEqual(mobileSameCorner.style, { left: '12px', bottom: '126px' });

  // Desktop without right sidebar and cart on left -> opposite bottom-right corner
  const desktopGuest = resolveFloatingAssistantAnchorStyle({
    config: base,
    isMobile: false,
    hasMobileBottomNav: false,
    hasRightSidebarRail: false,
    cartRect: { side: 'left', bottomPx: 20, heightPx: 44 },
  });
  assert.equal(desktopGuest.side, 'right');
  assert.deepEqual(desktopGuest.style, { right: '16px', bottom: '20px' });

  // Desktop WITH docked right sidebar and cart on left -> docks neatly above cart on left rail (20 + 44 + 12 = 76)
  const desktopSidebarWithCart = resolveFloatingAssistantAnchorStyle({
    config: base,
    isMobile: false,
    hasMobileBottomNav: false,
    hasRightSidebarRail: true,
    cartRect: { side: 'left', bottomPx: 20, heightPx: 44 },
  });
  assert.equal(desktopSidebarWithCart.side, 'left');
  assert.deepEqual(desktopSidebarWithCart.style, { left: '16px', bottom: '76px' });

  // Desktop WITH docked right sidebar and NO cart -> rests low on left rail
  const desktopSidebarNoCart = resolveFloatingAssistantAnchorStyle({
    config: base,
    isMobile: false,
    hasMobileBottomNav: false,
    hasRightSidebarRail: true,
    cartRect: null,
  });
  assert.equal(desktopSidebarNoCart.side, 'left');
  assert.deepEqual(desktopSidebarNoCart.style, { left: '16px', bottom: '20px' });
});

test('sanitizeHelperCharactersConfig upgrades exact untouched legacy default tuple while preserving custom values', () => {
  const upgraded = sanitizeHelperCharactersConfig({
    characterSizePx: 88,
    mobileCharacterSizePx: 76,
    anchorPreset: 'bottom-left',
    defaultSide: 'left',
    defaultBottomPx: 80,
  });
  assert.equal(upgraded.characterSizePx, 60);
  assert.equal(upgraded.mobileCharacterSizePx, 52);
  assert.equal(upgraded.anchorPreset, 'bottom-right');
  assert.equal(upgraded.defaultSide, 'right');
  assert.equal(upgraded.defaultBottomPx, 20);

  const custom = sanitizeHelperCharactersConfig({
    characterSizePx: 88,
    mobileCharacterSizePx: 76,
    anchorPreset: 'bottom-left',
    defaultSide: 'left',
    defaultBottomPx: 96,
  });
  assert.equal(custom.characterSizePx, 88);
  assert.equal(custom.mobileCharacterSizePx, 76);
  assert.equal(custom.anchorPreset, 'bottom-left');
  assert.equal(custom.defaultBottomPx, 96);
});

test('matchInstantKnowledgeRule normalizes Arabic, prioritizes higher priority, and enforces permissions', () => {
  assert.equal(normalizeArabicVoiceText('أَين التوصِيلة السريعة؟'), 'اين التوصيله السريعه');

  const rules: HelperKnowledgeRule[] = [
    {
      id: 'r1',
      sectionKey: 'all',
      triggerPhrase: 'رسوم التوصيل, سعر التوصيل',
      replyAr: 'التوصيل داخل صنعاء يبدأ من 1000 ريال.',
      priority: 10,
      enabled: true,
    },
    {
      id: 'r2',
      sectionKey: 'storefront',
      triggerPhrase: 'رسوم التوصيل السريع',
      replyAr: 'التوصيل السريع خلال 45 دقيقة.',
      priority: 25,
      enabled: true,
    },
    {
      id: 'r3',
      sectionKey: 'admin',
      triggerPhrase: 'تقرير الارباح',
      replyAr: 'إجمالي الأرباح متاح في لوحة المحاسبة.',
      requiredPermission: 'manage_ai_settings',
      priority: 50,
      enabled: true,
    },
  ];

  const matchStore = matchInstantKnowledgeRule('كم رسوم التوصيل السريع؟', 'storefront', rules, null);
  assert.equal(matchStore?.id, 'r2');

  const matchOther = matchInstantKnowledgeRule('كم سعر التوصيل', 'haraj', rules, null);
  assert.equal(matchOther?.id, 'r1');

  const deniedAdmin = matchInstantKnowledgeRule('اعطني تقرير الأرباح', 'admin', rules, null);
  assert.equal(deniedAdmin, null);
});

test('all 17 sections are listed in ALL_CHARACTER_SECTIONS', () => {
  assert.equal(ALL_CHARACTER_SECTIONS.length, 17);
});
