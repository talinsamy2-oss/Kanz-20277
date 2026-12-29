import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import express from 'express';
import {
  DEFAULT_VSCODROID_BRANCH,
  DEFAULT_VSCODROID_REPO,
  buildVsCodroidQuickCommand,
  buildVsCodroidShellScript,
  compareWorkspaceFileFingerprints,
  detectSensitiveSyncText,
  isSafeWorkspaceSyncPath,
  normalizeRepoInput,
  parseGitHubRepoUrl,
  sanitizeBranchName,
} from './vscodroidSync';
import { createPlatformApp } from '../../server/app';
import { hashPassword } from '../../server/security';
import {
  compareWorkspaceToGitMirror,
  registerVsCodroidSyncRoutes,
} from '../../server/vscodroidSyncRoutes';
import type { PlatformUser } from '../types/platform';

test('VsCodroid pure helpers: GitHub URL allowlist, branch sanitization, path confinement, and leak guard', () => {
  const valid1 = parseGitHubRepoUrl('https://github.com/talinsamy2-oss/Kanz-202.git');
  assert.equal(valid1.ok, true);
  if (valid1.ok) {
    assert.equal(valid1.owner, 'talinsamy2-oss');
    assert.equal(valid1.repo, 'Kanz-202');
    assert.equal(valid1.gitUrl, 'https://github.com/talinsamy2-oss/Kanz-202.git');
  }

  const valid2 = parseGitHubRepoUrl('https://github.com/talinsamy2-oss/Kanz-202/');
  assert.equal(valid2.ok, true);

  assert.equal(normalizeRepoInput('talinsamy2-oss/Kanz-202'), 'https://github.com/talinsamy2-oss/Kanz-202.git');
  assert.equal(normalizeRepoInput('owner/my-repo.git'), 'https://github.com/owner/my-repo.git');
  assert.equal(normalizeRepoInput('http://github.com/a/b'), 'http://github.com/a/b');
  assert.equal(normalizeRepoInput('https://evil.com/a/b'), 'https://evil.com/a/b');

  assert.equal(parseGitHubRepoUrl('http://github.com/a/b').ok, false);
  assert.equal(parseGitHubRepoUrl('https://127.0.0.1/a/b').ok, false);
  assert.equal(parseGitHubRepoUrl('https://gitlab.com/a/b.git').ok, false);
  assert.equal(parseGitHubRepoUrl('https://github.com/a/../b').ok, false);

  assert.equal(sanitizeBranchName('main'), 'main');
  assert.equal(sanitizeBranchName('feature/vscodroid-1'), 'feature/vscodroid-1');
  assert.equal(sanitizeBranchName('--upload-pack=evil'), DEFAULT_VSCODROID_BRANCH);
  assert.equal(sanitizeBranchName('a..b'), DEFAULT_VSCODROID_BRANCH);

  assert.equal(isSafeWorkspaceSyncPath('src/App.tsx'), true);
  assert.equal(isSafeWorkspaceSyncPath('.env.example'), true);
  assert.equal(isSafeWorkspaceSyncPath('scripts/vscodroid-push.sh'), true);
  assert.equal(isSafeWorkspaceSyncPath('../etc/passwd'), false);
  assert.equal(isSafeWorkspaceSyncPath('.env'), false);
  assert.equal(isSafeWorkspaceSyncPath('.env.local'), false);
  assert.equal(isSafeWorkspaceSyncPath('data/platform-db.json'), false);
  assert.equal(isSafeWorkspaceSyncPath('dist/index.js'), false);
  assert.equal(isSafeWorkspaceSyncPath('node_modules/x/index.js'), false);
  assert.equal(isSafeWorkspaceSyncPath('.git/HEAD'), false);

  assert.ok(detectSensitiveSyncText(['const tok = "gh', 'p_1234567890abcdefghijklmnop";'].join('')));
  assert.ok(detectSensitiveSyncText(['GITHUB_TOKEN="github_', 'pat_1234567890abcdefghijklmnop"'].join('')));
  assert.ok(detectSensitiveSyncText(['hash = "scr', 'ypt$1122$3344"'].join('')));
  assert.equal(detectSensitiveSyncText('export const title = "كنز اليمن";'), null);

  assert.deepEqual(
    compareWorkspaceFileFingerprints(
      [
        { filename: 'src/added.ts', blobSha: 'a' },
        { filename: 'src/changed.ts', blobSha: 'new' },
        { filename: 'src/same.ts', blobSha: 'same' },
      ],
      [
        { filename: 'src/changed.ts', blobSha: 'old' },
        { filename: 'src/remote-only.ts', blobSha: 'remote' },
        { filename: 'src/same.ts', blobSha: 'same' },
      ]
    ),
    [
      { filename: 'src/added.ts', status: 'added' },
      { filename: 'src/changed.ts', status: 'modified' },
      { filename: 'src/remote-only.ts', status: 'remote_only' },
    ]
  );

  const cmd = buildVsCodroidQuickCommand(DEFAULT_VSCODROID_REPO, 'main');
  assert.ok(cmd.includes('https://github.com/talinsamy2-oss/Kanz-202.git'));
  assert.ok(cmd.includes('git push -u origin main'));

  const script = buildVsCodroidShellScript({
    repoUrl: DEFAULT_VSCODROID_REPO,
    branch: 'main',
    webhookUrl: 'https://kanz.example.com/api/vscodroid/webhook',
  });
  assert.ok(script.startsWith('#!/usr/bin/env bash'));
  assert.ok(script.includes('REMOTE_URL="https://github.com/talinsamy2-oss/Kanz-202.git"'));
  assert.ok(script.includes('https://kanz.example.com/api/vscodroid/webhook'));
});

test('workspace comparison detects added, modified, and remote-only files while excluding secrets', (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-vscodroid-diff-'));
  const remoteDir = path.join(tempRoot, 'remote');
  const workspaceRoot = path.join(tempRoot, 'workspace');
  fs.mkdirSync(remoteDir, { recursive: true });
  fs.mkdirSync(workspaceRoot, { recursive: true });

  const git = (args: string[]) => {
    const result = spawnSync('git', ['-C', remoteDir, ...args], {
      encoding: 'utf8',
      shell: false,
    });
    assert.equal(result.status, 0, result.stderr || `git ${args.join(' ')} failed`);
  };
  const writeRemote = (relativePath: string, content: string) => {
    const absolutePath = path.join(remoteDir, relativePath);
    fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
    fs.writeFileSync(absolutePath, content, 'utf8');
  };

  git(['init', '-b', 'main']);
  git(['config', 'user.name', 'VsCodroid Test']);
  git(['config', 'user.email', 'vscodroid-test@example.invalid']);
  writeRemote('src/same.ts', 'export const same = true;\n');
  writeRemote('src/changed.ts', 'export const value = "remote";\n');
  writeRemote('src/remote-only.ts', 'export const remoteOnly = true;\n');
  git(['add', '-A']);
  git(['commit', '-m', 'fixture']);

  const writeLocal = (relativePath: string, content: string) => {
    const absolutePath = path.join(workspaceRoot, relativePath);
    fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
    fs.writeFileSync(absolutePath, content, 'utf8');
  };
  writeLocal('src/same.ts', 'export const same = true;\n');
  writeLocal('src/changed.ts', 'export const value = "local";\n');
  writeLocal('src/local-only.ts', 'export const localOnly = true;\n');
  writeLocal('src/credential.ts', `const token = "${['gh', 'p_1234567890abcdefghijklmnop'].join('')}";\n`);
  writeLocal('.env', 'GITHUB_TOKEN=must-not-appear\n');

  try {
    const result = compareWorkspaceToGitMirror({
      workspaceRoot,
      mirrorDir: remoteDir,
      branch: 'main',
    });
    assert.deepEqual(result.files, [
      { filename: 'src/changed.ts', status: 'modified' },
      { filename: 'src/local-only.ts', status: 'added' },
      { filename: 'src/remote-only.ts', status: 'remote_only' },
    ]);
    assert.equal(result.skippedFiles, 1);
    assert.ok(!JSON.stringify(result).includes('must-not-appear'));
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('VsCodroid push preserves porcelain status columns for modified filenames', (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-vscodroid-push-'));
  const remoteDir = path.join(tempRoot, 'remote.git');
  const workspaceRoot = path.join(tempRoot, 'workspace');
  const scriptPath = path.resolve(process.cwd(), 'scripts/vscode-sync.mjs');
  const git = (cwd: string, args: string[]) => {
    const result = spawnSync('git', args, {
      cwd,
      encoding: 'utf8',
      shell: false,
    });
    assert.equal(result.status, 0, result.stderr || `git ${args.join(' ')} failed`);
    return result;
  };

  try {
    git(tempRoot, ['init', '--bare', '--initial-branch=main', remoteDir]);
    git(tempRoot, ['clone', remoteDir, workspaceRoot]);
    git(workspaceRoot, ['config', 'user.name', 'VsCodroid Test']);
    git(workspaceRoot, ['config', 'user.email', 'vscodroid-test@example.invalid']);

    const panelPath = path.join(workspaceRoot, 'src', 'panel.ts');
    fs.mkdirSync(path.dirname(panelPath), { recursive: true });
    fs.writeFileSync(panelPath, 'export const label = "old";\n', 'utf8');
    git(workspaceRoot, ['add', 'src/panel.ts']);
    git(workspaceRoot, ['commit', '-m', 'baseline']);
    git(workspaceRoot, ['push', '-u', 'origin', 'main']);

    fs.writeFileSync(panelPath, 'export const label = "new";\n', 'utf8');
    const push = spawnSync(
      process.execPath,
      [scriptPath, 'push', '--remote', remoteDir, '--branch', 'main', '--message', 'sync test'],
      {
        cwd: workspaceRoot,
        encoding: 'utf8',
        shell: false,
        env: { ...process.env, GITHUB_TOKEN: '', GIT_TERMINAL_PROMPT: '0' },
      }
    );
    assert.equal(push.status, 0, push.stderr || push.stdout);

    const remoteContent = git(tempRoot, [
      '--git-dir',
      remoteDir,
      'show',
      'main:src/panel.ts',
    ]).stdout;
    assert.equal(remoteContent, 'export const label = "new";\n');
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('VsCodroid routes enforce Admin RBAC, SSRF rejection, script download, and Webhook HMAC security', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-vscodroid-int-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const sessionSecret = 'kanz-vscodroid-test-secret-minimum-32bytes!';
  const prevWebhookSecret = process.env.VSCODROID_WEBHOOK_SECRET;
  delete process.env.VSCODROID_WEBHOOK_SECRET;

  const { app, db } = createPlatformApp({
    dbFilePath,
    sessionSecret,
  });

  const cust = db.users.find((u) => u.id === 'usr-customer-1');
  if (cust) {
    cust.passwordHash = hashPassword('CustPass#2026');
    cust.mustResetPassword = false;
  }

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  t.after(async () => {
    if (prevWebhookSecret === undefined) {
      delete process.env.VSCODROID_WEBHOOK_SECRET;
    } else {
      process.env.VSCODROID_WEBHOOK_SECRET = prevWebhookSecret;
    }
    await new Promise<void>((resolve) => {
      server.close(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        resolve();
      });
    });
  });

  // Unauthenticated access denied (including test endpoint)
  const unauthStatus = await fetch(`${baseUrl}/api/admin/vscodroid/status`);
  assert.equal(unauthStatus.status, 401);

  const unauthDiff = await fetch(`${baseUrl}/api/admin/vscodroid/diff`, {
    method: 'POST',
  });
  assert.equal(unauthDiff.status, 401);

  const unauthProgress = await fetch(
    `${baseUrl}/api/admin/vscodroid/progress/progress-test-123`
  );
  assert.equal(unauthProgress.status, 401);

  const unauthTest = await fetch(`${baseUrl}/api/admin/vscodroid/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repoUrl: 'talinsamy2-oss/Kanz-202', branch: 'main' }),
  });
  assert.equal(unauthTest.status, 401);

  // Customer non-admin blocked with 403
  const custLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: cust?.phone, password: 'CustPass#2026' }),
  });
  const custLogin = (await custLoginRes.json()) as { token: string };
  assert.ok(custLogin.token);

  const custStatus = await fetch(`${baseUrl}/api/admin/vscodroid/status`, {
    headers: { Authorization: `Bearer ${custLogin.token}` },
  });
  assert.equal(custStatus.status, 403);

  const custTest = await fetch(`${baseUrl}/api/admin/vscodroid/test`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${custLogin.token}`,
    },
    body: JSON.stringify({ repoUrl: 'talinsamy2-oss/Kanz-202', branch: 'main' }),
  });
  assert.equal(custTest.status, 403);

  const custPull = await fetch(`${baseUrl}/api/admin/vscodroid/pull`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${custLogin.token}`,
    },
    body: JSON.stringify({ action: 'pull' }),
  });
  assert.equal(custPull.status, 403);

  // Bootstrap Admin
  const bootRes = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin.demo', password: 'AdminStrong#2026!' }),
  });
  assert.equal(bootRes.status, 200);
  const adminAuth = (await bootRes.json()) as { token: string };

  const missingProgress = await fetch(
    `${baseUrl}/api/admin/vscodroid/progress/progress-test-123`,
    { headers: { Authorization: `Bearer ${adminAuth.token}` } }
  );
  assert.equal(missingProgress.status, 404);

  // Config and Test reject non-GitHub SSRF URLs and unsafe branch names
  const badCfg = await fetch(`${baseUrl}/api/admin/vscodroid/config`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({
      repoUrl: 'http://169.254.169.254/latest/meta-data/',
      branch: 'main',
    }),
  });
  assert.equal(badCfg.status, 400);

  const badBranchCfg = await fetch(`${baseUrl}/api/admin/vscodroid/config`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({
      repoUrl: 'talinsamy2-oss/Kanz-202',
      branch: '--upload-pack=evil',
    }),
  });
  assert.equal(badBranchCfg.status, 400);

  const badTestUrl = await fetch(`${baseUrl}/api/admin/vscodroid/test`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({
      repoUrl: 'https://gitlab.com/evil/repo.git',
      branch: 'main',
    }),
  });
  assert.equal(badTestUrl.status, 400);

  const badTestBranch = await fetch(`${baseUrl}/api/admin/vscodroid/test`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({
      repoUrl: 'talinsamy2-oss/Kanz-202',
      branch: '--upload-pack=evil',
    }),
  });
  assert.equal(badTestBranch.status, 400);

  // Downloadable script succeeds for Admin
  const scriptRes = await fetch(`${baseUrl}/api/admin/vscodroid/script`, {
    headers: { Authorization: `Bearer ${adminAuth.token}` },
  });
  assert.equal(scriptRes.status, 200);
  assert.ok(
    (scriptRes.headers.get('content-disposition') || '').includes('vscodroid-sync-kanz.sh')
  );
  const scriptText = await scriptRes.text();
  assert.ok(scriptText.includes('https://github.com/talinsamy2-oss/Kanz-202.git'));

  // Webhook fails closed (503) when secret is unset
  const webhookNoSecret = await fetch(`${baseUrl}/api/vscodroid/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sha: 'abc1234', message: 'test' }),
  });
  assert.equal(webhookNoSecret.status, 503);

  // Enable webhook secret and verify invalid vs valid secret & HMAC
  process.env.VSCODROID_WEBHOOK_SECRET = 'super-strong-vscodroid-webhook-key';

  const webhookBad = await fetch(`${baseUrl}/api/vscodroid/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-vscodroid-secret': 'wrong-secret',
    },
    body: JSON.stringify({ sha: 'abc1234' }),
  });
  assert.equal(webhookBad.status, 401);

  const payloadStr = JSON.stringify({
    head_commit: { id: 'deadbeef1234567', message: 'تعديل شريط البحث من VsCodroid' },
  });
  const sig =
    'sha256=' +
    crypto
      .createHmac('sha256', process.env.VSCODROID_WEBHOOK_SECRET)
      .update(payloadStr, 'utf8')
      .digest('hex');

  const webhookGood = await fetch(`${baseUrl}/api/vscodroid/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-hub-signature-256': sig,
    },
    body: payloadStr,
  });
  assert.equal(webhookGood.status, 200);
  assert.equal(db.config.vscodroidSync?.lastWebhookSha, 'deadbeef1234567');
  assert.equal(
    db.config.vscodroidSync?.lastWebhookMessage,
    'تعديل شريط البحث من VsCodroid'
  );
});

test('VsCodroid pull engine applies safe updates, backs up overwritten files, and blocks .env/data leaks', async (t) => {
  const workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-vscodroid-ws-'));
  fs.mkdirSync(path.join(workspaceRoot, 'src'), { recursive: true });
  fs.writeFileSync(path.join(workspaceRoot, 'src', 'hello.ts'), 'export const v = 1;\n', 'utf8');
  fs.writeFileSync(path.join(workspaceRoot, '.env'), 'SECRET=keep-me\n', 'utf8');

  const adminActor: PlatformUser = {
    id: 'usr-admin-test',
    name: 'المدير التجريبي',
    phone: '777000001',
    role: 'admin',
    governorate: 'صنعاء',
    district: 'السبعين',
    whatsappVerified: true,
    accountStatus: 'active',
    walletBalance: 0,
    preferredWallet: 'cash',
    walletNumber: '777000001',
    rating: 5,
    createdAt: '2026-01-01T00:00:00Z',
    permissions: ['admin_dashboard'],
  };

  const miniDb = {
    config: {},
    users: [adminActor],
  };

  const miniApp = express();
  miniApp.use(express.json());
  registerVsCodroidSyncRoutes({
    app: miniApp,
    db: miniDb,
    withDbLock: async (fn) => await fn(),
    saveDb: () => {},
    requireActiveActor: () => adminActor,
    appendAudit: () => {},
    workspaceRoot,
  });

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = miniApp.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.startsWith('https://api.github.com/')) {
      if (urlStr.includes('/commits?')) {
        return new Response(
          JSON.stringify([
            {
              sha: '1111222233334444',
              html_url: 'https://github.com/talinsamy2-oss/Kanz-202/commit/11112222',
              commit: {
                message: 'VsCodroid safe update',
                author: { name: 'Dev', date: '2026-12-13T17:00:00Z' },
              },
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (urlStr.includes('/commits/main') || urlStr.includes('/commits/1111222233334444')) {
        return new Response(
          JSON.stringify({
            sha: '1111222233334444',
            commit: { message: 'VsCodroid safe update' },
            files: [
              { filename: 'src/hello.ts', status: 'modified', additions: 1, deletions: 1 },
              { filename: '.env', status: 'modified', additions: 1, deletions: 0 },
              { filename: 'data/platform-db.json', status: 'modified', additions: 1, deletions: 0 },
              { filename: 'src/secretLeak.ts', status: 'added', additions: 1, deletions: 0 },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (urlStr.includes('/contents/src/hello.ts')) {
        return new Response('export const v = 2;\n', { status: 200 });
      }
      if (urlStr.includes('/contents/src/secretLeak.ts')) {
        return new Response(['const pat = "gh', 'p_1234567890abcdefghijklmnop";\n'].join(''), {
          status: 200,
        });
      }
      return new Response('{}', { status: 404 });
    }
    return originalFetch(input, init);
  };

  t.after(async () => {
    globalThis.fetch = originalFetch;
    await new Promise<void>((resolve) => {
      server.close(() => {
        fs.rmSync(workspaceRoot, { recursive: true, force: true });
        resolve();
      });
    });
  });

  // Execute pull
  const pullRes = await originalFetch(`${baseUrl}/api/admin/vscodroid/pull`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'pull' }),
  });
  assert.equal(pullRes.status, 200);
  const pullData = (await pullRes.json()) as {
    ok: boolean;
    appliedFiles: Array<{ filename: string; status: string }>;
    skippedFiles: Array<{ filename: string; reason: string }>;
    backupFolder: string | null;
  };

  assert.equal(pullData.ok, true);
  assert.deepEqual(pullData.appliedFiles, [{ filename: 'src/hello.ts', status: 'modified' }]);
  assert.equal(pullData.skippedFiles.length, 3);
  assert.ok(pullData.backupFolder);

  // Verify updated file, preserved .env, and backup copy
  assert.equal(
    fs.readFileSync(path.join(workspaceRoot, 'src', 'hello.ts'), 'utf8'),
    'export const v = 2;\n'
  );
  assert.equal(
    fs.readFileSync(path.join(workspaceRoot, '.env'), 'utf8'),
    'SECRET=keep-me\n'
  );
  assert.equal(
    fs.existsSync(path.join(workspaceRoot, 'src', 'secretLeak.ts')),
    false
  );
  assert.equal(
    fs.readFileSync(
      path.join(workspaceRoot, pullData.backupFolder!, 'src', 'hello.ts'),
      'utf8'
    ),
    'export const v = 1;\n'
  );

  // Subsequent pull sees upToDate = true
  const secondPull = await originalFetch(`${baseUrl}/api/admin/vscodroid/pull`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'pull' }),
  });
  const secondData = (await secondPull.json()) as { upToDate?: boolean };
  assert.equal(secondData.upToDate, true);
});

test('POST /api/admin/vscodroid/test probes alternate repository read-only without mutating saved config', async (t) => {
  const workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-vscodroid-test-ep-'));
  const adminActor: PlatformUser = {
    id: 'usr-admin-test',
    name: 'المدير التجريبي',
    phone: '777000001',
    role: 'admin',
    governorate: 'صنعاء',
    district: 'السبعين',
    whatsappVerified: true,
    accountStatus: 'active',
    walletBalance: 0,
    preferredWallet: 'cash',
    walletNumber: '777000001',
    rating: 5,
    createdAt: '2026-01-01T00:00:00Z',
    permissions: ['admin_dashboard'],
  };

  const miniDb: {
    config: { vscodroidSync?: { repoUrl: string; branch: string; lastPulledSha?: string } };
    users: PlatformUser[];
  } = {
    config: {
      vscodroidSync: {
        repoUrl: DEFAULT_VSCODROID_REPO,
        branch: 'main',
        lastPulledSha: 'aaaa1111bbbb2222',
      },
    },
    users: [adminActor],
  };

  const miniApp = express();
  miniApp.use(express.json());
  registerVsCodroidSyncRoutes({
    app: miniApp,
    db: miniDb,
    withDbLock: async (fn) => await fn(),
    saveDb: () => {},
    requireActiveActor: () => adminActor,
    appendAudit: () => {},
    workspaceRoot,
  });

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = miniApp.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.startsWith('https://api.github.com/repos/custom-org/custom-repo/commits?')) {
      return new Response(
        JSON.stringify([
          {
            sha: '9999888877776666',
            html_url: 'https://github.com/custom-org/custom-repo/commit/99998888',
            commit: {
              message: 'Release ready',
              author: { name: 'Tester', date: '2026-12-14T10:00:00Z' },
            },
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (urlStr.startsWith('https://api.github.com/repos/missing-org/missing-repo/')) {
      return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    }
    if (urlStr.startsWith('https://api.github.com/')) {
      return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    }
    return originalFetch(input, init);
  };

  t.after(async () => {
    globalThis.fetch = originalFetch;
    await new Promise<void>((resolve) => {
      server.close(() => {
        fs.rmSync(workspaceRoot, { recursive: true, force: true });
        resolve();
      });
    });
  });

  // Valid shorthand repo test succeeds read-only
  const okRes = await originalFetch(`${baseUrl}/api/admin/vscodroid/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repoUrl: 'custom-org/custom-repo', branch: 'dev' }),
  });
  assert.equal(okRes.status, 200);
  const okBody = (await okRes.json()) as {
    ok: boolean;
    reachable: boolean;
    repoUrl: string;
    owner: string;
    repo: string;
    branch: string;
    latencyMs: number;
    isSameAsSaved: boolean;
    latestCommit?: { shortSha: string; message: string };
  };
  assert.equal(okBody.ok, true);
  assert.equal(okBody.reachable, true);
  assert.equal(okBody.owner, 'custom-org');
  assert.equal(okBody.repo, 'custom-repo');
  assert.equal(okBody.branch, 'dev');
  assert.equal(okBody.repoUrl, 'https://github.com/custom-org/custom-repo.git');
  assert.equal(okBody.isSameAsSaved, false);
  assert.ok(okBody.latencyMs >= 1);
  assert.equal(okBody.latestCommit?.shortSha, '9999888');

  // Saved DB config remains untouched
  assert.equal(miniDb.config.vscodroidSync?.repoUrl, DEFAULT_VSCODROID_REPO);
  assert.equal(miniDb.config.vscodroidSync?.branch, 'main');
  assert.equal(miniDb.config.vscodroidSync?.lastPulledSha, 'aaaa1111bbbb2222');

  // Unreachable repo returns 200 with reachable: false and error message
  const missingRes = await originalFetch(`${baseUrl}/api/admin/vscodroid/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repoUrl: 'missing-org/missing-repo', branch: 'main' }),
  });
  assert.equal(missingRes.status, 200);
  const missingBody = (await missingRes.json()) as {
    ok: boolean;
    reachable: boolean;
    error?: string;
  };
  assert.equal(missingBody.ok, false);
  assert.equal(missingBody.reachable, false);
  assert.ok(missingBody.error);
});

test('VsCodroid pull falls back to raw.githubusercontent.com on 403 rate limit and stays atomic when a later file fails', async (t) => {
  const workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-vscodroid-403-'));
  fs.mkdirSync(path.join(workspaceRoot, 'src', 'lib', 'ai'), { recursive: true });
  fs.writeFileSync(
    path.join(workspaceRoot, 'src', 'lib', 'ai', 'privateModelCore.ts'),
    'export const version = 1;\n',
    'utf8'
  );
  fs.writeFileSync(path.join(workspaceRoot, 'src', 'first.ts'), 'export const first = 1;\n', 'utf8');

  const adminActor: PlatformUser = {
    id: 'usr-admin-403',
    name: 'المدير التجريبي',
    phone: '777000002',
    role: 'admin',
    governorate: 'صنعاء',
    district: 'السبعين',
    whatsappVerified: true,
    accountStatus: 'active',
    walletBalance: 0,
    preferredWallet: 'cash',
    walletNumber: '777000002',
    rating: 5,
    createdAt: '2026-01-01T00:00:00Z',
    permissions: ['admin_dashboard'],
  };

  const miniDb = {
    config: {},
    users: [adminActor],
  };

  const miniApp = express();
  miniApp.use(express.json());
  registerVsCodroidSyncRoutes({
    app: miniApp,
    db: miniDb,
    withDbLock: async (fn) => await fn(),
    saveDb: () => {},
    requireActiveActor: () => adminActor,
    appendAudit: () => {},
    workspaceRoot,
  });

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = miniApp.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  let mode: 'fallback_ok' | 'atomic_fail' = 'fallback_ok';
  let apiContentsCalls = 0;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.startsWith('https://api.github.com/')) {
      if (urlStr.includes('/commits?')) {
        return new Response(
          JSON.stringify([
            {
              sha: mode === 'fallback_ok' ? 'aaaa000011112222' : 'bbbb000011112222',
              html_url: 'https://github.com/talinsamy2-oss/Kanz-202/commit/test',
              commit: { message: '403 test', author: { name: 'Dev', date: '2026-12-18T16:00:00Z' } },
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (urlStr.includes('/commits/main') || urlStr.includes('/commits/')) {
        return new Response(
          JSON.stringify({
            sha: mode === 'fallback_ok' ? 'aaaa000011112222' : 'bbbb000011112222',
            commit: { message: '403 test' },
            files:
              mode === 'fallback_ok'
                ? [
                    { filename: 'src/lib/ai/privateModelCore.ts', status: 'modified' },
                    { filename: 'src/first.ts', status: 'modified' },
                  ]
                : [
                    { filename: 'src/first.ts', status: 'modified' },
                    { filename: 'src/missing-broken.ts', status: 'modified' },
                  ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (urlStr.includes('/contents/')) {
        apiContentsCalls += 1;
        return new Response(JSON.stringify({ message: 'API rate limit exceeded' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('{}', { status: 404 });
    }
    if (urlStr.startsWith('https://raw.githubusercontent.com/')) {
      if (urlStr.includes('src/lib/ai/privateModelCore.ts')) {
        return new Response('export const version = 2;\n', { status: 200 });
      }
      if (urlStr.includes('src/first.ts')) {
        return new Response(
          mode === 'fallback_ok' ? 'export const first = 2;\n' : 'export const first = 999;\n',
          { status: 200 }
        );
      }
      if (urlStr.includes('src/missing-broken.ts')) {
        return new Response('Forbidden', { status: 403 });
      }
      return new Response('Not Found', { status: 404 });
    }
    return originalFetch(input, init);
  };

  t.after(async () => {
    globalThis.fetch = originalFetch;
    await new Promise<void>((resolve) => {
      server.close(() => {
        fs.rmSync(workspaceRoot, { recursive: true, force: true });
        resolve();
      });
    });
  });

  // 1. API returns 403 -> falls back to raw.githubusercontent.com and stops hitting api.github.com
  const res1 = await originalFetch(`${baseUrl}/api/admin/vscodroid/pull`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'pull' }),
  });
  assert.equal(res1.status, 200);
  assert.equal(apiContentsCalls, 1);
  assert.equal(
    fs.readFileSync(path.join(workspaceRoot, 'src', 'lib', 'ai', 'privateModelCore.ts'), 'utf8'),
    'export const version = 2;\n'
  );
  assert.equal(
    fs.readFileSync(path.join(workspaceRoot, 'src', 'first.ts'), 'utf8'),
    'export const first = 2;\n'
  );

  // 2. When a second file fails on ALL sources, first file is NOT overwritten (atomic pull)
  mode = 'atomic_fail';
  const res2 = await originalFetch(`${baseUrl}/api/admin/vscodroid/pull`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'pull' }),
  });
  assert.equal(res2.status, 502);
  assert.equal(
    fs.readFileSync(path.join(workspaceRoot, 'src', 'first.ts'), 'utf8'),
    'export const first = 2;\n'
  );
});


