import type {
  FloatingButtonConfig,
  FloatingButtonSide,
  FloatingButtonsSettings,
} from '../types/platform';

export const DEFAULT_FLOATING_BUTTONS: FloatingButtonsSettings = {
  cart: {
    enabled: true,
    label: 'السلة',
    side: 'left',
    offsetBottomPx: 20,
    showOnMobile: true,
    showOnDesktop: true,
    bgColor: '#0E7C5B',
    textColor: '#FFFFFF',
  },
  kanzLive: {
    enabled: true,
    label: 'كنز لايف',
    side: 'left',
    offsetBottomPx: 20,
    showOnMobile: true,
    showOnDesktop: true,
    bgColor: '#0E7C5B',
    textColor: '#FFFFFF',
  },
};

export const FLOATING_BUTTON_COLOR_PRESETS: Array<{
  id: string;
  labelAr: string;
  bgColor: string;
  textColor: string;
}> = [
  { id: 'emerald', labelAr: 'زمردي كنز', bgColor: '#0E7C5B', textColor: '#FFFFFF' },
  { id: 'charcoal', labelAr: 'فحمي أنيق', bgColor: '#121619', textColor: '#FFFFFF' },
  { id: 'amber', labelAr: 'ذهبي داكن', bgColor: '#B45309', textColor: '#FFFFFF' },
  { id: 'navy', labelAr: 'أزرق ملكي', bgColor: '#1E40AF', textColor: '#FFFFFF' },
  { id: 'crimson', labelAr: 'عنّابي', bgColor: '#991B1B', textColor: '#FFFFFF' },
];

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export function sanitizeFloatingHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function clampFloatingOffsetPx(value: unknown, fallback = 20): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(220, Math.round(num)));
}

export function sanitizeFloatingSide(
  value: unknown,
  fallback: FloatingButtonSide = 'left'
): FloatingButtonSide {
  return value === 'right' || value === 'left' ? value : fallback;
}

export function sanitizeFloatingButtonConfig(
  incoming: Partial<FloatingButtonConfig> | null | undefined,
  fallback: FloatingButtonConfig
): FloatingButtonConfig {
  const rawLabel =
    typeof incoming?.label === 'string' ? incoming.label.trim().slice(0, 24) : '';
  return {
    enabled:
      typeof incoming?.enabled === 'boolean' ? incoming.enabled : fallback.enabled,
    label: rawLabel || fallback.label,
    side: sanitizeFloatingSide(incoming?.side, fallback.side),
    offsetBottomPx: clampFloatingOffsetPx(
      incoming?.offsetBottomPx,
      fallback.offsetBottomPx
    ),
    showOnMobile:
      typeof incoming?.showOnMobile === 'boolean'
        ? incoming.showOnMobile
        : fallback.showOnMobile,
    showOnDesktop:
      typeof incoming?.showOnDesktop === 'boolean'
        ? incoming.showOnDesktop
        : fallback.showOnDesktop,
    bgColor: sanitizeFloatingHexColor(
      incoming?.bgColor,
      fallback.bgColor || '#0E7C5B'
    ),
    textColor: sanitizeFloatingHexColor(
      incoming?.textColor,
      fallback.textColor || '#FFFFFF'
    ),
  };
}

export function sanitizeFloatingButtonsSettings(
  incoming?: Partial<FloatingButtonsSettings> | null,
  fallback?: Partial<FloatingButtonsSettings> | null
): FloatingButtonsSettings {
  const baseCart = sanitizeFloatingButtonConfig(
    fallback?.cart,
    DEFAULT_FLOATING_BUTTONS.cart
  );
  const baseLive = sanitizeFloatingButtonConfig(
    fallback?.kanzLive,
    DEFAULT_FLOATING_BUTTONS.kanzLive
  );
  return {
    cart: sanitizeFloatingButtonConfig(incoming?.cart, baseCart),
    kanzLive: sanitizeFloatingButtonConfig(incoming?.kanzLive, baseLive),
  };
}

export interface FloatingButtonPlacement {
  visible: boolean;
  visibilityClass: string;
  side: FloatingButtonSide;
  desktopBottomPx: number;
  mobileBottomPx: number;
  stackOffsetPx: number;
}

/**
 * Computes responsive viewport placement for floating Cart / Kanz Live launchers
 * and automatically lifts the Cart button when both share the same corner so
 * they never overlap.
 */
export function resolveFloatingButtonPlacement(options: {
  button: 'cart' | 'kanzLive';
  settings: FloatingButtonsSettings;
  kanzLivePresent: boolean;
  hasMobileBottomNav: boolean;
}): FloatingButtonPlacement {
  const target =
    options.button === 'cart' ? options.settings.cart : options.settings.kanzLive;
  const visible = target.enabled && (target.showOnMobile || target.showOnDesktop);

  let visibilityClass = 'flex';
  if (!visible) {
    visibilityClass = 'hidden';
  } else if (target.showOnMobile && !target.showOnDesktop) {
    visibilityClass = 'flex md:hidden';
  } else if (!target.showOnMobile && target.showOnDesktop) {
    visibilityClass = 'hidden md:flex';
  }

  let stackOffsetPx = 0;
  if (
    options.button === 'cart' &&
    options.kanzLivePresent &&
    options.settings.kanzLive.enabled &&
    target.side === options.settings.kanzLive.side
  ) {
    const gap = 52;
    const minCartBottom = options.settings.kanzLive.offsetBottomPx + gap;
    if (target.offsetBottomPx < minCartBottom) {
      stackOffsetPx = minCartBottom - target.offsetBottomPx;
    }
  }

  const desktopBottomPx = target.offsetBottomPx + stackOffsetPx;
  const mobileClearance = options.hasMobileBottomNav ? 56 : 0;
  const mobileBottomPx = desktopBottomPx + mobileClearance;

  return {
    visible,
    visibilityClass,
    side: target.side,
    desktopBottomPx,
    mobileBottomPx,
    stackOffsetPx,
  };
}

export function isCustomFloatingButtonColor(bgColor?: string): boolean {
  const normalized = sanitizeFloatingHexColor(bgColor, '#0E7C5B');
  return normalized !== '#0E7C5B';
}
