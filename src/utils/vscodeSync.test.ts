import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_BRANCH,
  DEFAULT_REMOTE_URL,
  buildGitRemoteUrl,
  collectSyncFiles,
  detectSensitiveContent,
  isBlockedSyncPath,
  parseSyncCliArgs,
  sanitizeCommitMessage,
} from '../../scripts/vscode-sync.mjs';

test('vscode-sync blocks sensitive paths and secret payloads while allowing .env.example and source files', () => {
  assert.equal(isBlockedSyncPath('.env'), true);
  assert.equal(isBlockedSyncPath('.env.local'), true);
  assert.equal(isBlockedSyncPath('.env.example'), false);
  assert.equal(isBlockedSyncPath('data/platform-db.json'), true);
  assert.equal(isBlockedSyncPath('dist/assets/index.js'), true);
  assert.equal(isBlockedSyncPath('.build-check'), true);
  assert.equal(isBlockedSyncPath('.build-check/assets/index.js'), true);
  assert.equal(isBlockedSyncPath('nested/.env'), true);
  assert.equal(isBlockedSyncPath('.aistudio/state.json'), true);
  assert.equal(isBlockedSyncPath('src/data/seedData.ts'), false);
  assert.equal(isBlockedSyncPath('.vscode/tasks.json'), false);

  assert.ok(detectSensitiveContent(['password = "scr', 'ypt$abcd1234$ef5678"'].join('')));
  assert.ok(detectSensitiveContent(['const x = "abraheemz', '245222";'].join('')));
  assert.ok(detectSensitiveContent(['GITHUB_TOKEN="gh', 'p_1234567890abcdefghijklmnop"'].join('')));
  assert.ok(detectSensitiveContent(['GITHUB_TOKEN="github_', 'pat_1234567890abcdefghijklmnop"'].join('')));
  assert.equal(detectSensitiveContent('export const safe = "hello";'), null);
});

test('vscode-sync recursively scans files in eligible directories and ignores symlinks', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-sync-files-'));
  try {
    fs.mkdirSync(path.join(tempDir, 'nested', 'deeper'), { recursive: true });
    fs.writeFileSync(path.join(tempDir, 'nested', 'one.ts'), 'export const ok = true;');
    fs.writeFileSync(path.join(tempDir, 'nested', 'deeper', 'two.ts'), 'export const ok = true;');
    fs.mkdirSync(path.join(tempDir, '.build-check'));
    fs.writeFileSync(path.join(tempDir, '.build-check', 'bundle.js'), 'bundle');

    assert.deepEqual(collectSyncFiles(tempDir, 'nested').sort(), [
      'nested/deeper/two.ts',
      'nested/one.ts',
    ]);
    assert.deepEqual(collectSyncFiles(tempDir, '.build-check'), []);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('vscode-sync CLI parser & commit sanitizer normalize flags and defaults safely', () => {
  const parsed = parseSyncCliArgs([
    'push',
    '--branch',
    'main',
    '--message',
    'تحديث واجهة\nالمتجر',
    '--verify',
  ]);
  assert.equal(parsed.command, 'push');
  assert.equal(parsed.branch, 'main');
  assert.equal(parsed.remote, DEFAULT_REMOTE_URL);
  assert.equal(parsed.message, 'تحديث واجهة المتجر');
  assert.equal(parsed.verify, true);

  const def = parseSyncCliArgs([]);
  assert.equal(def.command, 'status');
  assert.equal(def.branch, DEFAULT_BRANCH);
  assert.equal(buildGitRemoteUrl(''), DEFAULT_REMOTE_URL);
  assert.ok(sanitizeCommitMessage('').startsWith('sync: update from workspace'));
});
