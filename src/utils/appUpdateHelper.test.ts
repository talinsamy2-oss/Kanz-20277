import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateAppUpdateAvailability,
  getCompileTimeBuildId,
  isNewerAppVersion,
  isSafeToAutoReload,
} from './appUpdateHelper.ts';

test('isNewerAppVersion compares semver correctly', () => {
  assert.equal(isNewerAppVersion('2.4.0', '2.4.0'), false);
  assert.equal(isNewerAppVersion('2.4.0', '2.5.0'), true);
  assert.equal(isNewerAppVersion('2.4.0', '2.4.1'), true);
  assert.equal(isNewerAppVersion('2.5.0', '2.4.9'), false);
  assert.equal(isNewerAppVersion('v1.9.0', 'v2.0.0'), true);
  assert.equal(isNewerAppVersion(null, '2.5.0'), false);
});

test('evaluateAppUpdateAvailability returns false when up-to-date even if data revision increments', () => {
  const status = evaluateAppUpdateAvailability({
    booted: { buildId: 'build-100', appVersion: '2.4.0', revision: 1 },
    latest: { buildId: 'build-100', appVersion: '2.4.0', revision: 42 },
    swUpdateReady: false,
  });
  assert.equal(status.updateAvailable, false);
  assert.equal(status.reason, null);
});

test('evaluateAppUpdateAvailability detects waiting service worker update', () => {
  const status = evaluateAppUpdateAvailability({
    booted: { buildId: 'build-100', appVersion: '2.4.0' },
    latest: { buildId: 'build-100', appVersion: '2.4.0' },
    swUpdateReady: true,
  });
  assert.equal(status.updateAvailable, true);
  assert.equal(status.reason, 'sw');
});

test('evaluateAppUpdateAvailability detects server buildId change', () => {
  const status = evaluateAppUpdateAvailability({
    booted: { buildId: 'build-100', appVersion: '2.4.0' },
    latest: { buildId: 'build-101', appVersion: '2.4.0' },
    swUpdateReady: false,
  });
  assert.equal(status.updateAvailable, true);
  assert.equal(status.reason, 'build');
  assert.equal(status.latestBuildId, 'build-101');
});

test('evaluateAppUpdateAvailability detects newer appVersion string', () => {
  const status = evaluateAppUpdateAvailability({
    booted: { buildId: 'build-100', appVersion: '2.4.0' },
    latest: { buildId: 'build-100', appVersion: '2.5.0' },
    swUpdateReady: false,
  });
  assert.equal(status.updateAvailable, true);
  assert.equal(status.reason, 'version');
  assert.equal(status.latestVersion, '2.5.0');
});

test('getCompileTimeBuildId ignores dev placeholder and normalizes real build ids', () => {
  assert.equal(getCompileTimeBuildId('dev'), null);
  assert.equal(getCompileTimeBuildId('  '), null);
  assert.equal(getCompileTimeBuildId(undefined), null);
  assert.equal(getCompileTimeBuildId('m4k1-9a2b'), 'm4k1-9a2b');
});

test('isSafeToAutoReload prevents loops, respects cooldown, and defers while typing', () => {
  assert.equal(
    isSafeToAutoReload({
      targetBuildId: 'b-200',
      attemptedBuildId: 'b-100',
      lastReloadAtMs: 1_000,
      nowMs: 30_000,
      activeElementTag: 'BODY',
    }),
    true
  );

  // Same build already attempted -> block loop
  assert.equal(
    isSafeToAutoReload({
      targetBuildId: 'b-200',
      attemptedBuildId: 'b-200',
      nowMs: 50_000,
      activeElementTag: 'BODY',
    }),
    false
  );

  // Within cooldown -> block loop
  assert.equal(
    isSafeToAutoReload({
      targetBuildId: 'b-200',
      attemptedBuildId: 'b-100',
      lastReloadAtMs: 25_000,
      nowMs: 30_000,
      activeElementTag: 'BODY',
    }),
    false
  );

  // Actively typing in input/textarea/select/contentEditable -> defer reload
  assert.equal(
    isSafeToAutoReload({
      targetBuildId: 'b-200',
      attemptedBuildId: 'b-100',
      nowMs: 50_000,
      activeElementTag: 'INPUT',
    }),
    false
  );
  assert.equal(
    isSafeToAutoReload({
      targetBuildId: 'b-200',
      attemptedBuildId: 'b-100',
      nowMs: 50_000,
      activeElementTag: 'DIV',
      isContentEditable: true,
    }),
    false
  );
});
