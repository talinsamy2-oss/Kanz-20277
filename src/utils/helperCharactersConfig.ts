import {
  ALL_EXPRESSIVE_MASCOT_IDS,
  SECTION_CHARACTER_PROFILES,
  type CharacterSectionKey,
  type ExpressiveMascotId,
  type SectionCharacterProfile,
} from './sectionCharacters';
import { hasPermission } from './permissions';
import type { PermissionKey, PlatformUser } from '../types/platform';

export type HelperAnchorPreset =
  | 'bottom-left'
  | 'bottom-right'
  | 'top-left'
  | 'top-right'
  | 'mid-left'
  | 'mid-right';

export type HelperMotionStyle = 'calm' | 'lively' | 'minimal';
export type HelperRenderMode = 'auto_3d' | 'css_lite';
export type HelperSpeechLang = 'ar-YE' | 'ar-SA' | 'ar';
export type HelperResponseStyle = 'concise' | 'balanced' | 'friendly';

export interface SectionCharacterOverride {
  enabled?: boolean;
  nameAr?: string;
  roleAr?: string;
  greetingAr?: string;
  mascotId?: ExpressiveMascotId;
  accentHex?: string;
  ringHex?: string;
  voiceHint?: string;
}

export interface HelperCharactersAdminConfig {
  enabled: boolean;
  autoStartVoice: boolean;
  continuousListening: boolean;
  allowVoiceCommands: boolean;
  greetOnSectionChange: boolean;
  reactToClicks: boolean;
  reactToSearch: boolean;
  reactToScroll: boolean;
  reactToIdle: boolean;
  reactToOrderDeltas: boolean;
  idleTimeoutSeconds: number;
  reactionCooldownSec: number;
  characterSizePx: number;
  mobileCharacterSizePx: number;
  speechSpeed: number;
  speechPitch: number;
  speechLang: HelperSpeechLang;
  responseStyle: HelperResponseStyle;
  defaultSide: 'left' | 'right';
  anchorPreset: HelperAnchorPreset;
  offsetXPx: number;
  defaultBottomPx: number;
  allowUserDrag: boolean;
  opacity: number;
  showHaloRing: boolean;
  accentColorOverride?: string;
  motionStyle: HelperMotionStyle;
  renderMode: HelperRenderMode;
  showOnMobile: boolean;
  showOnDesktop: boolean;
  sectionOverrides: Partial<Record<CharacterSectionKey, SectionCharacterOverride>>;
}

export interface HelperKnowledgeRule {
  id: string;
  sectionKey: CharacterSectionKey | 'all';
  triggerPhrase: string;
  replyAr: string;
  actionKind?: string | null;
  targetSection?: CharacterSectionKey | null;
  requiredPermission?: string | null;
  priority: number;
  enabled: boolean;
  hitCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export const SECTION_LABELS_AR: Record<CharacterSectionKey, string> = {
  storefront: 'المتجر الرئيسي',
  transport: 'النقل المباشر',
  haraj: 'سوق الحراج',
  real_estate: 'العقارات',
  healthcare: 'الرعاية الصحية',
  jobs: 'الوظائف',
  tracking: 'تتبع الطلبات',
  driver: 'بوابة الكابتن والسائق',
  merchant: 'بوابة التاجر',
  business: 'الأعمال والمحاسبة',
  craftsman: 'بوابة الحرفيين',
  medical: 'البوابة الطبية',
  doctor: 'بوابة الطبيب',
  admin: 'لوحة التحكم والإدارة',
  easy_mode: 'الوضع المبسط',
  auth: 'تسجيل الدخول',
  pending: 'مراجعة الحساب',
};

export const ALL_CHARACTER_SECTIONS: readonly CharacterSectionKey[] = [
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
  'easy_mode',
  'auth',
  'pending',
];

export const MASCOT_LABELS_AR: Record<ExpressiveMascotId, string> = {
  delivery_scooter: 'كابتن السكوتر الأحمر',
  shopping_cart: 'المتسوق بالعربة',
  merchant_shopkeeper: 'التاجر المضياف',
  tracking_package: 'مرشدة التتبع بالهاتف',
  transport_van: 'كابتن مركبة النقل',
  doctor_clinic: 'د. ليلى بالمعطف الطبي',
  craftsman_hero: 'فني الصيانة بالخوذة',
  realestate_guide: 'مهندس العقارات',
  haraj_host: 'منظم الحراج والمزاد',
  admin_strategist: 'مديرة العمليات بالتابلت',
};

export const ANCHOR_PRESETS: ReadonlyArray<{ id: HelperAnchorPreset; labelAr: string }> = [
  { id: 'bottom-left', labelAr: 'أسفل يسار' },
  { id: 'bottom-right', labelAr: 'أسفل يمين' },
  { id: 'mid-left', labelAr: 'منتصف يسار' },
  { id: 'mid-right', labelAr: 'منتصف يمين' },
  { id: 'top-left', labelAr: 'أعلى يسار' },
  { id: 'top-right', labelAr: 'أعلى يمين' },
];

export const DEFAULT_HELPER_CHARACTERS_CONFIG: HelperCharactersAdminConfig = {
  enabled: true,
  autoStartVoice: false,
  continuousListening: false,
  allowVoiceCommands: true,
  greetOnSectionChange: false,
  reactToClicks: false,
  reactToSearch: false,
  reactToScroll: false,
  reactToIdle: false,
  reactToOrderDeltas: true,
  idleTimeoutSeconds: 45,
  reactionCooldownSec: 60,
  characterSizePx: 60,
  mobileCharacterSizePx: 52,
  speechSpeed: 1.08,
  speechPitch: 1.0,
  speechLang: 'ar-YE',
  responseStyle: 'concise',
  defaultSide: 'right',
  anchorPreset: 'bottom-right',
  offsetXPx: 16,
  defaultBottomPx: 20,
  allowUserDrag: true,
  opacity: 1.0,
  showHaloRing: true,
  accentColorOverride: undefined,
  motionStyle: 'calm',
  renderMode: 'auto_3d',
  showOnMobile: true,
  showOnDesktop: true,
  sectionOverrides: {},
};

const VALID_MASCOTS = new Set<string>(ALL_EXPRESSIVE_MASCOT_IDS);
const VALID_SECTIONS = new Set<string>(ALL_CHARACTER_SECTIONS);
const VALID_ANCHORS = new Set<string>(ANCHOR_PRESETS.map((a) => a.id));
const VALID_MOTIONS = new Set<string>(['calm', 'lively', 'minimal']);
const VALID_RENDER_MODES = new Set<string>(['auto_3d', 'css_lite']);
const VALID_LANGS = new Set<string>(['ar-YE', 'ar-SA', 'ar']);
const VALID_STYLES = new Set<string>(['concise', 'balanced', 'friendly']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function clamp(n: number, min: number, max: number, fallback: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function cleanHex(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : undefined;
}

export function sanitizeHelperCharactersConfig(
  raw?: Partial<HelperCharactersAdminConfig> | null
): HelperCharactersAdminConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const cleanOverrides: Partial<Record<CharacterSectionKey, SectionCharacterOverride>> = {};

  if (src.sectionOverrides && typeof src.sectionOverrides === 'object') {
    for (const [key, value] of Object.entries(src.sectionOverrides)) {
      if (!VALID_SECTIONS.has(key) || !value || typeof value !== 'object') continue;
      const entry: SectionCharacterOverride = {};
      if (typeof value.enabled === 'boolean') entry.enabled = value.enabled;
      if (typeof value.nameAr === 'string' && value.nameAr.trim().length > 0) {
        entry.nameAr = value.nameAr.trim().slice(0, 48);
      }
      if (typeof value.roleAr === 'string' && value.roleAr.trim().length > 0) {
        entry.roleAr = value.roleAr.trim().slice(0, 64);
      }
      if (typeof value.greetingAr === 'string' && value.greetingAr.trim().length > 0) {
        entry.greetingAr = value.greetingAr.trim().slice(0, 220);
      }
      if (typeof value.voiceHint === 'string' && value.voiceHint.trim().length > 0) {
        entry.voiceHint = value.voiceHint.trim().slice(0, 220);
      }
      if (typeof value.mascotId === 'string' && VALID_MASCOTS.has(value.mascotId)) {
        entry.mascotId = value.mascotId as ExpressiveMascotId;
      }
      const accentHex = cleanHex(value.accentHex);
      if (accentHex) entry.accentHex = accentHex;
      const ringHex = cleanHex(value.ringHex);
      if (ringHex) entry.ringHex = ringHex;

      if (Object.keys(entry).length > 0) {
        cleanOverrides[key as CharacterSectionKey] = entry;
      }
    }
  }

  const fallbackSide = src.defaultSide === 'right' ? 'right' : 'left';
  let anchorPreset: HelperAnchorPreset =
    typeof src.anchorPreset === 'string' && VALID_ANCHORS.has(src.anchorPreset)
      ? (src.anchorPreset as HelperAnchorPreset)
      : fallbackSide === 'right'
      ? 'bottom-right'
      : 'bottom-left';

  const isUntouchedLegacyDefault =
    src.characterSizePx === 88 &&
    src.mobileCharacterSizePx === 76 &&
    (src.anchorPreset === 'bottom-left' || src.anchorPreset === undefined) &&
    src.defaultBottomPx === 80;

  if (isUntouchedLegacyDefault) {
    anchorPreset = DEFAULT_HELPER_CHARACTERS_CONFIG.anchorPreset;
  }

  // Keep defaultSide synced with anchorPreset if caller only updated anchorPreset
  const derivedSide: 'left' | 'right' = anchorPreset.endsWith('right') ? 'right' : 'left';
  if (
    !isUntouchedLegacyDefault &&
    src.defaultSide &&
    !src.anchorPreset &&
    (src.defaultSide === 'right' || src.defaultSide === 'left')
  ) {
    anchorPreset = src.defaultSide === 'right' ? 'bottom-right' : 'bottom-left';
  }

  return {
    enabled:
      typeof src.enabled === 'boolean'
        ? src.enabled
        : DEFAULT_HELPER_CHARACTERS_CONFIG.enabled,
    autoStartVoice:
      typeof src.autoStartVoice === 'boolean'
        ? src.autoStartVoice
        : DEFAULT_HELPER_CHARACTERS_CONFIG.autoStartVoice,
    continuousListening:
      typeof src.continuousListening === 'boolean'
        ? src.continuousListening
        : DEFAULT_HELPER_CHARACTERS_CONFIG.continuousListening,
    allowVoiceCommands:
      typeof src.allowVoiceCommands === 'boolean'
        ? src.allowVoiceCommands
        : DEFAULT_HELPER_CHARACTERS_CONFIG.allowVoiceCommands,
    greetOnSectionChange:
      typeof src.greetOnSectionChange === 'boolean'
        ? src.greetOnSectionChange
        : DEFAULT_HELPER_CHARACTERS_CONFIG.greetOnSectionChange,
    reactToClicks:
      typeof src.reactToClicks === 'boolean'
        ? src.reactToClicks
        : DEFAULT_HELPER_CHARACTERS_CONFIG.reactToClicks,
    reactToSearch:
      typeof src.reactToSearch === 'boolean'
        ? src.reactToSearch
        : DEFAULT_HELPER_CHARACTERS_CONFIG.reactToSearch,
    reactToScroll:
      typeof src.reactToScroll === 'boolean'
        ? src.reactToScroll
        : DEFAULT_HELPER_CHARACTERS_CONFIG.reactToScroll,
    reactToIdle:
      typeof src.reactToIdle === 'boolean'
        ? src.reactToIdle
        : DEFAULT_HELPER_CHARACTERS_CONFIG.reactToIdle,
    reactToOrderDeltas:
      typeof src.reactToOrderDeltas === 'boolean'
        ? src.reactToOrderDeltas
        : DEFAULT_HELPER_CHARACTERS_CONFIG.reactToOrderDeltas,
    idleTimeoutSeconds: Math.round(
      clamp(
        src.idleTimeoutSeconds ?? DEFAULT_HELPER_CHARACTERS_CONFIG.idleTimeoutSeconds,
        12,
        120,
        DEFAULT_HELPER_CHARACTERS_CONFIG.idleTimeoutSeconds
      )
    ),
    reactionCooldownSec: Math.round(
      clamp(
        src.reactionCooldownSec ?? DEFAULT_HELPER_CHARACTERS_CONFIG.reactionCooldownSec,
        5,
        120,
        DEFAULT_HELPER_CHARACTERS_CONFIG.reactionCooldownSec
      )
    ),
    characterSizePx: isUntouchedLegacyDefault
      ? DEFAULT_HELPER_CHARACTERS_CONFIG.characterSizePx
      : Math.round(
          clamp(
            src.characterSizePx ?? DEFAULT_HELPER_CHARACTERS_CONFIG.characterSizePx,
            48,
            128,
            DEFAULT_HELPER_CHARACTERS_CONFIG.characterSizePx
          )
        ),
    mobileCharacterSizePx: isUntouchedLegacyDefault
      ? DEFAULT_HELPER_CHARACTERS_CONFIG.mobileCharacterSizePx
      : Math.round(
          clamp(
            src.mobileCharacterSizePx ?? DEFAULT_HELPER_CHARACTERS_CONFIG.mobileCharacterSizePx,
            44,
            112,
            DEFAULT_HELPER_CHARACTERS_CONFIG.mobileCharacterSizePx
          )
        ),
    speechSpeed: Number(
      clamp(
        src.speechSpeed ?? DEFAULT_HELPER_CHARACTERS_CONFIG.speechSpeed,
        0.8,
        1.35,
        DEFAULT_HELPER_CHARACTERS_CONFIG.speechSpeed
      ).toFixed(2)
    ),
    speechPitch: Number(
      clamp(
        src.speechPitch ?? DEFAULT_HELPER_CHARACTERS_CONFIG.speechPitch,
        0.75,
        1.25,
        DEFAULT_HELPER_CHARACTERS_CONFIG.speechPitch
      ).toFixed(2)
    ),
    speechLang:
      typeof src.speechLang === 'string' && VALID_LANGS.has(src.speechLang)
        ? (src.speechLang as HelperSpeechLang)
        : DEFAULT_HELPER_CHARACTERS_CONFIG.speechLang,
    responseStyle:
      typeof src.responseStyle === 'string' && VALID_STYLES.has(src.responseStyle)
        ? (src.responseStyle as HelperResponseStyle)
        : DEFAULT_HELPER_CHARACTERS_CONFIG.responseStyle,
    defaultSide: isUntouchedLegacyDefault
      ? DEFAULT_HELPER_CHARACTERS_CONFIG.defaultSide
      : src.anchorPreset
        ? derivedSide
        : fallbackSide,
    anchorPreset,
    offsetXPx: Math.round(
      clamp(
        src.offsetXPx ?? DEFAULT_HELPER_CHARACTERS_CONFIG.offsetXPx,
        8,
        160,
        DEFAULT_HELPER_CHARACTERS_CONFIG.offsetXPx
      )
    ),
    defaultBottomPx: isUntouchedLegacyDefault
      ? DEFAULT_HELPER_CHARACTERS_CONFIG.defaultBottomPx
      : Math.round(
          clamp(
            src.defaultBottomPx ?? DEFAULT_HELPER_CHARACTERS_CONFIG.defaultBottomPx,
            16,
            180,
            DEFAULT_HELPER_CHARACTERS_CONFIG.defaultBottomPx
          )
        ),
    allowUserDrag:
      typeof src.allowUserDrag === 'boolean'
        ? src.allowUserDrag
        : DEFAULT_HELPER_CHARACTERS_CONFIG.allowUserDrag,
    opacity: Number(
      clamp(
        src.opacity ?? DEFAULT_HELPER_CHARACTERS_CONFIG.opacity,
        0.5,
        1.0,
        DEFAULT_HELPER_CHARACTERS_CONFIG.opacity
      ).toFixed(2)
    ),
    showHaloRing:
      typeof src.showHaloRing === 'boolean'
        ? src.showHaloRing
        : DEFAULT_HELPER_CHARACTERS_CONFIG.showHaloRing,
    accentColorOverride: cleanHex(src.accentColorOverride),
    motionStyle:
      typeof src.motionStyle === 'string' && VALID_MOTIONS.has(src.motionStyle)
        ? (src.motionStyle as HelperMotionStyle)
        : DEFAULT_HELPER_CHARACTERS_CONFIG.motionStyle,
    renderMode:
      typeof src.renderMode === 'string' && VALID_RENDER_MODES.has(src.renderMode)
        ? (src.renderMode as HelperRenderMode)
        : DEFAULT_HELPER_CHARACTERS_CONFIG.renderMode,
    showOnMobile:
      typeof src.showOnMobile === 'boolean'
        ? src.showOnMobile
        : DEFAULT_HELPER_CHARACTERS_CONFIG.showOnMobile,
    showOnDesktop:
      typeof src.showOnDesktop === 'boolean'
        ? src.showOnDesktop
        : DEFAULT_HELPER_CHARACTERS_CONFIG.showOnDesktop,
    sectionOverrides: cleanOverrides,
  };
}

export function resolveEffectiveSectionCharacter(
  section: CharacterSectionKey,
  adminConfig?: HelperCharactersAdminConfig | null
): {
  enabled: boolean;
  profile: SectionCharacterProfile & { voiceHint?: string };
} {
  const base = SECTION_CHARACTER_PROFILES[section] || SECTION_CHARACTER_PROFILES.storefront;
  if (!adminConfig) return { enabled: true, profile: base };
  const override = adminConfig.sectionOverrides?.[section];
  const globalAccent = cleanHex(adminConfig.accentColorOverride);
  if (!override) {
    return {
      enabled: adminConfig.enabled,
      profile: {
        ...base,
        accentHex: globalAccent || base.accentHex,
      },
    };
  }
  return {
    enabled: adminConfig.enabled && override.enabled !== false,
    profile: {
      ...base,
      nameAr: override.nameAr || base.nameAr,
      roleAr: override.roleAr || base.roleAr,
      greetingAr: override.greetingAr || base.greetingAr,
      mascotId: override.mascotId || base.mascotId,
      accentHex: override.accentHex || globalAccent || base.accentHex,
      ringHex: override.ringHex || base.ringHex,
      voiceHint: override.voiceHint,
    },
  };
}

export function computeCharacterAnchorStyle(
  config: HelperCharactersAdminConfig
): Record<string, string> {
  const horizontalKey = config.anchorPreset.endsWith('right') ? 'right' : 'left';
  const style: Record<string, string> = {
    [horizontalKey]: `${config.offsetXPx}px`,
  };
  if (config.anchorPreset.startsWith('top-')) {
    style.top = `${Math.max(16, Math.min(200, config.defaultBottomPx))}px`;
  } else if (config.anchorPreset.startsWith('mid-')) {
    style.top = '50%';
    style.transform = 'translateY(-50%)';
  } else {
    style.bottom = `${config.defaultBottomPx}px`;
  }
  return style;
}

export interface FloatingAssistantAnchorInput {
  config: HelperCharactersAdminConfig;
  isMobile: boolean;
  hasMobileBottomNav: boolean;
  hasRightSidebarRail?: boolean;
  mobileBottomNavHeightPx?: number;
  cartRect?: {
    side: 'left' | 'right';
    bottomPx: number;
    heightPx: number;
  } | null;
}

export interface FloatingAssistantAnchorResult {
  style: Record<string, string>;
  side: 'left' | 'right';
  isTopHalf: boolean;
  bottomPx: number;
}

/**
 * Computes responsive, collision-free viewport anchoring for the floating
 * voice assistant so it stays clear of the mobile bottom navigation bar,
 * avoids the right desktop sidebar rail, and cleanly stacks above the
 * floating shopping cart whenever both share the same bottom corner.
 */
export function resolveFloatingAssistantAnchorStyle(
  input: FloatingAssistantAnchorInput
): FloatingAssistantAnchorResult {
  const {
    config,
    isMobile,
    hasMobileBottomNav,
    hasRightSidebarRail = false,
    mobileBottomNavHeightPx = 64,
    cartRect = null,
  } = input;

  const isTop = config.anchorPreset.startsWith('top-');
  const isMid = config.anchorPreset.startsWith('mid-');
  let side: 'left' | 'right' = config.anchorPreset.endsWith('right') ? 'right' : 'left';

  // On desktop workspace layouts with a docked right navigation rail, avoid
  // floating over the sidebar or awkwardly mid-screen by docking on the left rail.
  if (!isMobile && hasRightSidebarRail && side === 'right' && !isMid) {
    side = 'left';
  }

  // Keep tight, symmetric corner alignment on mobile and desktop.
  const horizontalPx = isMobile
    ? Math.max(8, Math.min(20, config.offsetXPx === 16 ? 12 : config.offsetXPx))
    : config.offsetXPx;

  if (isTop) {
    const topPx = Math.max(16, Math.min(200, config.defaultBottomPx));
    return {
      style: { [side]: `${horizontalPx}px`, top: `${topPx}px` },
      side,
      isTopHalf: true,
      bottomPx: 0,
    };
  }

  if (isMid) {
    return {
      style: { [side]: `${horizontalPx}px`, top: '50%', transform: 'translateY(-50%)' },
      side,
      isTopHalf: false,
      bottomPx: 0,
    };
  }

  const baseBottomPx = hasMobileBottomNav
    ? Math.max(mobileBottomNavHeightPx + 12, config.defaultBottomPx + 56)
    : config.defaultBottomPx;

  let resolvedBottomPx = baseBottomPx;
  if (cartRect && cartRect.side === side) {
    const gapPx = isMobile ? 10 : 12;
    const minAboveCart = Math.ceil(cartRect.bottomPx + cartRect.heightPx + gapPx);
    if (resolvedBottomPx < minAboveCart) {
      resolvedBottomPx = minAboveCart;
    }
  }

  return {
    style: { [side]: `${horizontalPx}px`, bottom: `${resolvedBottomPx}px` },
    side,
    isTopHalf: false,
    bottomPx: resolvedBottomPx,
  };
}

export function normalizeArabicVoiceText(input: string): string {
  return String(input || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchInstantKnowledgeRule(
  spokenText: string,
  section: CharacterSectionKey,
  rules: readonly HelperKnowledgeRule[],
  user?: PlatformUser | null
): HelperKnowledgeRule | null {
  const normInput = normalizeArabicVoiceText(spokenText);
  if (normInput.length < 2 || !Array.isArray(rules) || rules.length === 0) {
    return null;
  }

  const candidates: Array<{ rule: HelperKnowledgeRule; triggerLen: number }> = [];
  for (const rule of rules) {
    if (!rule || !rule.enabled) continue;
    if (rule.sectionKey !== 'all' && rule.sectionKey !== section) continue;
    if (rule.requiredPermission && rule.requiredPermission.trim().length > 0) {
      if (!user || !hasPermission(user, rule.requiredPermission as PermissionKey)) {
        continue;
      }
    }
    const phrases = String(rule.triggerPhrase || '')
      .split(/[,،|]/)
      .map((p) => normalizeArabicVoiceText(p))
      .filter((p) => p.length >= 2);

    let bestLen = 0;
    for (const phrase of phrases) {
      if (normInput.includes(phrase) && phrase.length > bestLen) {
        bestLen = phrase.length;
      }
    }
    if (bestLen > 0) {
      candidates.push({ rule, triggerLen: bestLen });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    if (b.rule.priority !== a.rule.priority) return b.rule.priority - a.rule.priority;
    return b.triggerLen - a.triggerLen;
  });
  return candidates[0].rule;
}
