import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateAppUpdateAvailability,
  isNewerAppVersion,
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
