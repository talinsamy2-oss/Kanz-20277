import test from 'node:test';
import assert from 'node:assert/strict';
import type { PlatformSectionId } from '../types/platform';
import {
  ALL_EXPRESSIVE_MASCOT_IDS,
  CHARACTER_DIALOGUE_EVENT,
  SECTION_CHARACTER_PROFILES,
  getMoodLabelAr,
  getSectionCharacter,
  resolveCharacterVoiceProfile,
} from './sectionCharacters';
import { buildGenderMatchedTtsStyle } from './kanzAiHelpers';

const ALL_PLATFORM_SECTIONS: PlatformSectionId[] = [
  'storefront',
  'transport',
  'haraj',
  'real_estate',
  'healthcare',
  'jobs',
  'tracking',
  'driver',
  'merchant',
  'business',
  'craftsman',
  'medical',
  'doctor',
  'admin',
];

test('every PlatformSectionId plus easy_mode, auth, and pending has a valid 3D character profile', () => {
  const mascotSet = new Set<string>(ALL_EXPRESSIVE_MASCOT_IDS);
  const allKeys = [...ALL_PLATFORM_SECTIONS, 'easy_mode', 'auth', 'pending'] as const;

  for (const key of allKeys) {
    const profile = SECTION_CHARACTER_PROFILES[key];
    assert.ok(profile, `missing character profile for ${key}`);
    assert.equal(profile.section, key);
    assert.ok(mascotSet.has(profile.mascotId), `invalid mascotId for ${key}: ${profile.mascotId}`);
    assert.ok(profile.nameAr.trim().length >= 2, `empty nameAr for ${key}`);
    assert.ok(profile.roleAr.trim().length >= 3, `empty roleAr for ${key}`);
    assert.ok(profile.greetingAr.trim().length >= 10, `empty greetingAr for ${key}`);
    assert.match(profile.accentHex, /^#[0-9A-Fa-f]{6}$/);
    assert.match(profile.ringHex, /^#[0-9A-Fa-f]{6}$/);
    assert.equal(profile.quickPrompts.length, 3, `${key} should have 3 quick prompts`);
    for (const q of profile.quickPrompts) {
      assert.ok(q.id.trim().length > 0);
      assert.ok(q.label.trim().length >= 4);
      assert.ok(q.prompt.trim().length >= 10);
      assert.ok(q.guestReply.trim().length >= 10);
    }
  }
});

test('getSectionCharacter falls back cleanly to storefront for unknown sections', () => {
  assert.equal(getSectionCharacter(undefined).section, 'storefront');
  assert.equal(getSectionCharacter('unknown_section').section, 'storefront');
  assert.equal(getSectionCharacter('doctor').mascotId, 'doctor_clinic');
  assert.equal(getSectionCharacter('craftsman').mascotId, 'craftsman_hero');
  assert.equal(getSectionCharacter('haraj').mascotId, 'haraj_host');
  assert.equal(getSectionCharacter('real_estate').mascotId, 'realestate_guide');
  assert.equal(getSectionCharacter('admin').mascotId, 'admin_strategist');
  assert.equal(getSectionCharacter('driver').mascotId, 'delivery_scooter');
});

test('getMoodLabelAr returns Arabic status strings for all mood states', () => {
  for (const mood of ['IDLE', 'LISTENING', 'THINKING', 'SPEAKING', 'HAPPY'] as const) {
    const label = getMoodLabelAr(mood);
    assert.ok(label.trim().length >= 4, `empty label for mood ${mood}`);
  }
  assert.equal(CHARACTER_DIALOGUE_EVENT, 'kanz:open-character-dialogue');
});

test('all 17 sections resolve matching voice gender and calm natural style directive without male/female mismatch', () => {
  const allKeys = [...ALL_PLATFORM_SECTIONS, 'easy_mode', 'auth', 'pending'] as const;
  const expectedFemale = new Set([
    'healthcare',
    'medical',
    'doctor',
    'jobs',
    'tracking',
    'admin',
    'pending',
  ]);

  for (const section of allKeys) {
    const voice = resolveCharacterVoiceProfile(section);
    if (expectedFemale.has(section)) {
      assert.equal(voice.gender, 'female', `${section} should be female`);
      assert.equal(voice.voiceName, 'Kore', `${section} should use Kore`);
    } else {
      assert.equal(voice.gender, 'male', `${section} should be male`);
      assert.equal(voice.voiceName, 'Charon', `${section} should use Charon`);
    }

    const directive = buildGenderMatchedTtsStyle({
      voiceName: voice.voiceName,
      dialect: 'yemeni_balanced',
      personaGender: 'male',
      personaStylePrompt: 'Warm, trustworthy elder Yemeni merchant from Sanaa',
      section,
    });
    assert.equal(/elder/i.test(directive), false, `${section} leaked elder merchant prompt`);
    assert.ok(
      directive.includes(voice.gender),
      `${section} directive missing expected gender ${voice.gender}: ${directive}`
    );
    assert.ok(/calm|gentle|friendly|steady|welcoming/i.test(directive));
    assert.ok(directive.includes('Speak strictly in Arabic only'));
  }
});
