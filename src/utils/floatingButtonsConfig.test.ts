import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FLOATING_BUTTONS,
  clampFloatingOffsetPx,
  isCustomFloatingButtonColor,
  resolveFloatingButtonPlacement,
  sanitizeFloatingButtonsSettings,
  sanitizeFloatingHexColor,
} from './floatingButtonsConfig';

test('sanitizeFloatingButtonsSettings falls back to safe defaults on invalid input', () => {
  const result = sanitizeFloatingButtonsSettings({
    cart: {
      enabled: false,
      label: '   ',
      side: 'center' as 'left',
      offsetBottomPx: 999,
      showOnMobile: true,
      showOnDesktop: false,
      bgColor: 'javascript:alert(1)',
      textColor: '#abc',
    },
  });

  assert.equal(result.cart.enabled, false);
  assert.equal(result.cart.label, DEFAULT_FLOATING_BUTTONS.cart.label);
  assert.equal(result.cart.side, 'left');
  assert.equal(result.cart.offsetBottomPx, 220);
  assert.equal(result.cart.showOnMobile, true);
  assert.equal(result.cart.showOnDesktop, false);
  assert.equal(result.cart.bgColor, '#0E7C5B');
  assert.equal(result.cart.textColor, '#FFFFFF');
  assert.equal(result.kanzLive.enabled, true);
});

test('sanitizeFloatingButtonsSettings preserves valid custom label, side, and hex colors', () => {
  const result = sanitizeFloatingButtonsSettings({
    kanzLive: {
      enabled: true,
      label: 'البث والمساعد',
      side: 'right',
      offsetBottomPx: 48,
      showOnMobile: true,
      showOnDesktop: true,
      bgColor: '#1e40af',
      textColor: '#ffffff',
    },
  });

  assert.equal(result.kanzLive.label, 'البث والمساعد');
  assert.equal(result.kanzLive.side, 'right');
  assert.equal(result.kanzLive.offsetBottomPx, 48);
  assert.equal(result.kanzLive.bgColor, '#1E40AF');
  assert.equal(isCustomFloatingButtonColor(result.kanzLive.bgColor), true);
  assert.equal(isCustomFloatingButtonColor('#0e7c5b'), false);
});

test('resolveFloatingButtonPlacement auto-stacks cart above kanzLive on the same side', () => {
  const placement = resolveFloatingButtonPlacement({
    button: 'cart',
    settings: DEFAULT_FLOATING_BUTTONS,
    kanzLivePresent: true,
    hasMobileBottomNav: true,
  });

  assert.equal(placement.visible, true);
  assert.equal(placement.stackOffsetPx, 52);
  assert.equal(placement.desktopBottomPx, 72);
  assert.equal(placement.mobileBottomPx, 128);
});

test('resolveFloatingButtonPlacement keeps cart low when kanzLive is on opposite side or disabled', () => {
  const oppositeSide = sanitizeFloatingButtonsSettings({
    kanzLive: { ...DEFAULT_FLOATING_BUTTONS.kanzLive, side: 'right' },
  });
  const pOpposite = resolveFloatingButtonPlacement({
    button: 'cart',
    settings: oppositeSide,
    kanzLivePresent: true,
    hasMobileBottomNav: true,
  });
  assert.equal(pOpposite.stackOffsetPx, 0);
  assert.equal(pOpposite.desktopBottomPx, 20);
  assert.equal(pOpposite.mobileBottomPx, 76);

  const pGuest = resolveFloatingButtonPlacement({
    button: 'cart',
    settings: DEFAULT_FLOATING_BUTTONS,
    kanzLivePresent: false,
    hasMobileBottomNav: false,
  });
  assert.equal(pGuest.stackOffsetPx, 0);
  assert.equal(pGuest.desktopBottomPx, 20);
  assert.equal(pGuest.mobileBottomPx, 20);
});

test('resolveFloatingButtonPlacement maps mobile/desktop visibility classes', () => {
  const mobileOnly = sanitizeFloatingButtonsSettings({
    cart: {
      ...DEFAULT_FLOATING_BUTTONS.cart,
      showOnMobile: true,
      showOnDesktop: false,
    },
    kanzLive: {
      ...DEFAULT_FLOATING_BUTTONS.kanzLive,
      showOnMobile: false,
      showOnDesktop: true,
    },
  });

  assert.equal(
    resolveFloatingButtonPlacement({
      button: 'cart',
      settings: mobileOnly,
      kanzLivePresent: false,
      hasMobileBottomNav: true,
    }).visibilityClass,
    'flex md:hidden'
  );
  assert.equal(
    resolveFloatingButtonPlacement({
      button: 'kanzLive',
      settings: mobileOnly,
      kanzLivePresent: true,
      hasMobileBottomNav: true,
    }).visibilityClass,
    'hidden md:flex'
  );
});

test('clampFloatingOffsetPx and sanitizeFloatingHexColor handle edge values', () => {
  assert.equal(clampFloatingOffsetPx(-10, 20), 0);
  assert.equal(clampFloatingOffsetPx(Number.NaN, 20), 20);
  assert.equal(clampFloatingOffsetPx(36.6, 20), 37);
  assert.equal(sanitizeFloatingHexColor('#0e7c5b', '#000000'), '#0E7C5B');
  assert.equal(sanitizeFloatingHexColor('red', '#121619'), '#121619');
});
