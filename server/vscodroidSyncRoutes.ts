import crypto from 'node:crypto';
import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type express from 'express';
import type {
  NotificationEventType,
  NotificationSection,
  PlatformUser,
  UserRole,
  VsCodroidSyncConfig,
} from '../src/types/platform';
import { hasPermission } from '../src/utils/permissions';
import {
  DEFAULT_VSCODROID_BRANCH,
  DEFAULT_VSCODROID_REPO,
  buildVsCodroidQuickCommand,
  buildVsCodroidShellScript,
  detectSensitiveSyncText,
  compareWorkspaceFileFingerprints,
  isSafeWorkspaceSyncPath,
  normalizeRepoInput,
  parseGitHubRepoUrl,
  redactGitSecret,
  sanitizeBranchName,
  sanitizeCommitMessage,
} from '../src/utils/vscodroidSync';

interface VsCodroidSyncRoutesDeps {
  app: express.Express;
  db: {
    config: {
      vscodroidSync?: VsCodroidSyncConfig;
    };
    users: PlatformUser[];
  };
  withDbLock: <T>(fn: () => T | Promise<T>) => Promise<T>;
  saveDb: () => void;
  requireActiveActor: (
    req: express.Request,
    res: express.Response
  ) => PlatformUser | null;
  appendAudit: (
    actorName: string,
    actorRole: UserRole,
    action: string,
    target: string,
    severity?: 'info' | 'warning' | 'critical'
  ) => void;
  dispatchNotification?: (params: {
    userIds: string[];
    eventType: NotificationEventType;
    title: string;
    body: string;
    section: NotificationSection;
    targetId?: string;
  }) => void;
  workspaceRoot?: string;
}

interface GitHubCommitSummary {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  date: string;
  htmlUrl: string;
}

interface GitHubFileChange {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  previousFilename?: string;
}

function getEffectiveSyncConfig(db: VsCodroidSyncRoutesDeps['db']): VsCodroidSyncConfig {
  const existing = db.config.vscodroidSync;
  const rawRepo =
    existing?.repoUrl || process.env.KANZ_GIT_REMOTE || DEFAULT_VSCODROID_REPO;
  const parsed = parseGitHubRepoUrl(rawRepo);
  const rawBranch =
    existing?.branch || process.env.KANZ_GIT_BRANCH || DEFAULT_VSCODROID_BRANCH;

  return {
    repoUrl: parsed.ok ? parsed.gitUrl : DEFAULT_VSCODROID_REPO,
    branch: sanitizeBranchName(rawBranch),
    lastPulledSha: existing?.lastPulledSha,
    lastPulledAt: existing?.lastPulledAt,
    lastPullSummary: existing?.lastPullSummary,
    lastPullBy: existing?.lastPullBy,
    lastPushedSha: existing?.lastPushedSha,
    lastPushedAt: existing?.lastPushedAt,
    lastPushSummary: existing?.lastPushSummary,
    lastPushBy: existing?.lastPushBy,
    lastWebhookAt: existing?.lastWebhookAt,
    lastWebhookSha: existing?.lastWebhookSha,
    lastWebhookMessage: existing?.lastWebhookMessage,
    updatedAt: existing?.updatedAt,
  };
}

function buildGitHubHeaders(accept = 'application/vnd.github+json'): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: accept,
    'User-Agent': 'KanzAlYemen-VsCodroid-Sync/1.0',
  };
  const token = String(process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function encodeGitHubFilePath(relPath: string): string {
  return relPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

async function fetchGitHubJson<T>(url: string): Promise<T> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'api.github.com') {
    throw new Error('Blocked non-GitHub API request');
  }
  const res = await fetch(parsed.toString(), {
    headers: buildGitHubHeaders(),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `GitHub API (${res.status}): ${errText.slice(0, 180) || res.statusText}`
    );
  }
  return (await res.json()) as T;
}

function readFileFromGitMirror(
  gitMirrorDir: string | undefined,
  refSha: string,
  relPath: string
): Buffer | null {
  if (!gitMirrorDir || !fs.existsSync(gitMirrorDir)) return null;
  const gitShow = spawnSync(
    'git',
    ['-C', gitMirrorDir, 'show', `${refSha}:${relPath}`],
    {
      encoding: null,
      maxBuffer: 25 * 1024 * 1024,
      shell: false,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    }
  );
  if (gitShow.status === 0 && Buffer.isBuffer(gitShow.stdout)) {
    return gitShow.stdout;
  }
  return null;
}

interface FetchGitHubRawOptions {
  gitMirrorDir?: string;
  skipApi?: boolean;
  onRateLimit?: () => void;
  ensureGitMirror?: () => string | undefined;
}

async function fetchGitHubRawFile(
  owner: string,
  repo: string,
  relPath: string,
  refSha: string,
  options: FetchGitHubRawOptions = {}
): Promise<Buffer> {
  // 1. Prefer already-synced local bare git mirror (0 HTTP requests, immune to API rate limits)
  const mirrored = readFileFromGitMirror(options.gitMirrorDir, refSha, relPath);
  if (mirrored) return mirrored;

  const safeOwner = encodeURIComponent(owner);
  const safeRepo = encodeURIComponent(repo);
  const safeRef = encodeURIComponent(refSha);
  const encodedPath = encodeGitHubFilePath(relPath);
  let lastStatus = 0;

  // 2. Try GitHub REST contents API when not rate-limited / not in bulk-raw mode
  if (!options.skipApi) {
    const apiUrl = new URL(
      `https://api.github.com/repos/${safeOwner}/${safeRepo}/contents/${encodedPath}?ref=${safeRef}`
    );
    if (apiUrl.protocol === 'https:' && apiUrl.hostname === 'api.github.com') {
      const res = await fetch(apiUrl.toString(), {
        headers: buildGitHubHeaders('application/vnd.github.raw'),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const arr = await res.arrayBuffer();
        return Buffer.from(arr);
      }
      lastStatus = res.status;
      if (res.status === 403 || res.status === 429) {
        options.onRateLimit?.();
      }
    }
  }

  // 3. Fallback to raw.githubusercontent.com (not bound by api.github.com 60/hr unauthenticated limit)
  const rawUrl = new URL(
    `https://raw.githubusercontent.com/${safeOwner}/${safeRepo}/${safeRef}/${encodedPath}`
  );
  if (rawUrl.protocol === 'https:' && rawUrl.hostname === 'raw.githubusercontent.com') {
    const rawHeaders: Record<string, string> = {
      'User-Agent': 'KanzAlYemen-VsCodroid-Sync/1.0',
    };
    const token = String(process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
    if (token) {
      rawHeaders.Authorization = `Bearer ${token}`;
    }
    const rawRes = await fetch(rawUrl.toString(), {
      headers: rawHeaders,
      signal: AbortSignal.timeout(15000),
    }).catch(() => null);
    if (rawRes?.ok) {
      const arr = await rawRes.arrayBuffer();
      return Buffer.from(arr);
    }
    if (rawRes && !lastStatus) {
      lastStatus = rawRes.status;
    }
  }

  // 4. Lazy fallback: sync bare git mirror once and read directly via git show
  const ensuredMirror = options.ensureGitMirror?.();
  const lateMirrored = readFileFromGitMirror(ensuredMirror, refSha, relPath);
  if (lateMirrored) return lateMirrored;

  if (lastStatus === 403 || lastStatus === 429) {
    throw new Error(
      `تعذر تنزيل الملف ${relPath} من المستودع (${lastStatus}) بسبب حد طلبات GitHub أو صلاحيات الوصول. أضف GITHUB_TOKEN في إعدادات الربط أو انتظر إعادة تعيين الحد وأعد المحاولة.`
    );
  }
  throw new Error(
    `تعذر تنزيل الملف ${relPath} من المستودع${lastStatus ? ` (${lastStatus})` : ''}.`
  );
}

function buildGitAuthEnv(baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...baseEnv, GIT_TERMINAL_PROMPT: '0' };
  const token = String(process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
  if (token) {
    const basicAuth = Buffer.from(`x-access-token:${token}`, 'utf8').toString('base64');
    env.GIT_CONFIG_COUNT = '1';
    env.GIT_CONFIG_KEY_0 = 'http.https://github.com/.extraheader';
    env.GIT_CONFIG_VALUE_0 = `AUTHORIZATION: basic ${basicAuth}`;
  }
  return env;
}

function runGitAsync(
  args: string[],
  options: { cwd?: string; timeout?: number; env?: NodeJS.ProcessEnv } = {}
): Promise<{ status: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(
      'git',
      args,
      {
        cwd: options.cwd,
        timeout: options.timeout ?? 30000,
        env: options.env ?? buildGitAuthEnv(),
        encoding: 'utf8',
        shell: false,
        maxBuffer: 10 * 1024 * 1024,
      },
      (err, stdout, stderr) => {
        if (err) {
          const exitCode = typeof (err as any).code === 'number' ? (err as any).code : 1;
          resolve({ status: exitCode, stdout: String(stdout || ''), stderr: String(stderr || err.message || '') });
        } else {
          resolve({ status: 0, stdout: String(stdout || ''), stderr: String(stderr || '') });
        }
      }
    );
  });
}

function syncBareGitMirror(params: {
  owner: string;
  repo: string;
  gitUrl: string;
  branch: string;
}): string {
  const safeName = `${params.owner.replace(/[^A-Za-z0-9._-]/g, '_')}__${params.repo.replace(/[^A-Za-z0-9._-]/g, '_')}`;
  const cacheRoot = path.join(os.tmpdir(), 'kanz-vscodroid-git-cache');
  const mirrorDir = path.join(cacheRoot, `${safeName}.git`);
  fs.mkdirSync(cacheRoot, { recursive: true });
  const env = buildGitAuthEnv();

  if (!fs.existsSync(path.join(mirrorDir, 'HEAD'))) {
    const cloneRes = spawnSync(
      'git',
      ['clone', '--bare', '--depth=20', '--branch', params.branch, '--single-branch', params.gitUrl, mirrorDir],
      { encoding: 'utf8', shell: false, timeout: 25000, env }
    );
    if (cloneRes.status !== 0) {
      fs.rmSync(mirrorDir, { recursive: true, force: true });
      throw new Error('تعذر الاتصال بمستودع GitHub عبر Git.');
    }
    return mirrorDir;
  }

  const fetchRes = spawnSync(
    'git',
    ['-C', mirrorDir, 'fetch', '--depth=20', params.gitUrl, `refs/heads/${params.branch}:refs/heads/${params.branch}`],
    { encoding: 'utf8', shell: false, timeout: 25000, env }
  );
  if (fetchRes.status !== 0) {
    throw new Error('تعذر تحديث بيانات مستودع GitHub عبر Git.');
  }
  return mirrorDir;
}

function parseGitNumstatAndStatus(
  mirrorDir: string,
  rangeArgs: string[]
): GitHubFileChange[] {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
  const statusOut = spawnSync(
    'git',
    ['-C', mirrorDir, 'diff-tree', '--root', '--no-commit-id', '--name-status', '-r', '-M', ...rangeArgs],
    { encoding: 'utf8', shell: false, env }
  );
  const numstatOut = spawnSync(
    'git',
    ['-C', mirrorDir, 'diff-tree', '--root', '--no-commit-id', '--numstat', '-r', '-M', ...rangeArgs],
    { encoding: 'utf8', shell: false, env }
  );

  const statsMap = new Map<string, { additions: number; deletions: number }>();
  for (const line of (numstatOut.stdout || '').split('\n')) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const add = Number.parseInt(parts[0], 10) || 0;
    const del = Number.parseInt(parts[1], 10) || 0;
    const file = parts[parts.length - 1].trim();
    statsMap.set(file, { additions: add, deletions: del });
  }

  const changes: GitHubFileChange[] = [];
  for (const line of (statusOut.stdout || '').split('\n')) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    const code = parts[0] || 'M';
    if (code.startsWith('R') && parts.length >= 3) {
      const prev = parts[1].trim();
      const curr = parts[2].trim();
      const st = statsMap.get(curr) || { additions: 0, deletions: 0 };
      changes.push({
        filename: curr,
        previousFilename: prev,
        status: 'renamed',
        additions: st.additions,
        deletions: st.deletions,
      });
      continue;
    }
    const filename = (parts[1] || '').trim();
    if (!filename) continue;
    const status =
      code === 'A' ? 'added' : code === 'D' ? 'removed' : 'modified';
    const st = statsMap.get(filename) || { additions: 0, deletions: 0 };
    changes.push({
      filename,
      status,
      additions: st.additions,
      deletions: st.deletions,
    });
  }
  return changes.slice(0, 80);
}

function inspectViaGitMirror(params: {
  owner: string;
  repo: string;
  gitUrl: string;
  webUrl: string;
  branch: string;
  lastPulledSha?: string;
}): {
  mirrorDir: string;
  recentCommits: GitHubCommitSummary[];
  pendingCommitsCount: number;
  pendingFiles: GitHubFileChange[];
} {
  const mirrorDir = syncBareGitMirror(params);
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
  const logRes = spawnSync(
    'git',
    ['-C', mirrorDir, 'log', '-n', '8', '--format=%H%x1f%s%x1f%an%x1f%aI', `refs/heads/${params.branch}`],
    { encoding: 'utf8', shell: false, env }
  );
  const recentCommits: GitHubCommitSummary[] = (logRes.stdout || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [sha = '', message = '', author = params.owner, date = ''] = line.split('\x1f');
      return {
        sha,
        shortSha: sha.slice(0, 7),
        message,
        author,
        date,
        htmlUrl: `${params.webUrl}/commit/${sha}`,
      };
    });

  const latest = recentCommits[0];
  let pendingCommitsCount = 0;
  let pendingFiles: GitHubFileChange[] = [];

  if (latest) {
    if (params.lastPulledSha && params.lastPulledSha !== latest.sha) {
      const hasPrev =
        spawnSync('git', ['-C', mirrorDir, 'cat-file', '-e', `${params.lastPulledSha}^{commit}`], {
          shell: false,
          env,
        }).status === 0;
      if (hasPrev) {
        const countRes = spawnSync(
          'git',
          ['-C', mirrorDir, 'rev-list', '--count', `${params.lastPulledSha}..${latest.sha}`],
          { encoding: 'utf8', shell: false, env }
        );
        pendingCommitsCount = Number.parseInt((countRes.stdout || '').trim(), 10) || 1;
        pendingFiles = parseGitNumstatAndStatus(mirrorDir, [`${params.lastPulledSha}..${latest.sha}`]);
      } else {
        pendingCommitsCount = 1;
        pendingFiles = parseGitNumstatAndStatus(mirrorDir, [latest.sha]);
      }
    } else if (!params.lastPulledSha) {
      pendingCommitsCount = recentCommits.length;
      pendingFiles = parseGitNumstatAndStatus(mirrorDir, [latest.sha]);
    }
  }

  return { mirrorDir, recentCommits, pendingCommitsCount, pendingFiles };
}

function inspectLocalGit(workspaceRoot: string) {
  const gitDir = path.join(workspaceRoot, '.git');
  if (!fs.existsSync(gitDir)) {
    return { hasGit: false, headSha: '', localModifiedCount: 0 };
  }
  const headRes = spawnSync(
    'git',
    ['-c', `safe.directory=${workspaceRoot}`, 'rev-parse', '--short', 'HEAD'],
    { cwd: workspaceRoot, encoding: 'utf8', shell: false }
  );
  const statusRes = spawnSync(
    'git',
    ['-c', `safe.directory=${workspaceRoot}`, 'status', '--porcelain'],
    { cwd: workspaceRoot, encoding: 'utf8', shell: false }
  );
  const lines = (statusRes.stdout || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return {
    hasGit: true,
    headSha: headRes.status === 0 ? (headRes.stdout || '').trim() : '',
    localModifiedCount: lines.length,
  };
}

function timingSafeCompareStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isLikelyTextFile(relPath: string, buf: Buffer): boolean {
  if (
    /\.(png|jpe?g|webp|gif|ico|woff2?|ttf|eot|pdf|zip|apk|mp4|webm|mp3)$/i.test(
      relPath
    )
  ) {
    return false;
  }
  return !buf.subarray(0, 4096).includes(0);
}

function listSafeWorkspaceFiles(workspaceRoot: string): string[] {
  const files: string[] = [];
  const root = path.resolve(workspaceRoot);
  const walk = (directory: string, relativeDirectory: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const relativePath = relativeDirectory
        ? `${relativeDirectory}/${entry.name}`
        : entry.name;
      if (!isSafeWorkspaceSyncPath(relativePath)) continue;
      const absolutePath = path.resolve(root, relativePath);
      if (!absolutePath.startsWith(root + path.sep)) continue;
      let stat: fs.Stats;
      try {
        stat = fs.lstatSync(absolutePath);
      } catch {
        continue;
      }
      if (stat.isSymbolicLink()) continue;
      if (stat.isDirectory()) walk(absolutePath, relativePath);
      else if (stat.isFile()) files.push(relativePath);
    }
  };
  walk(root, '');
  return files;
}

function gitBlobSha(content: Buffer): string {
  return crypto
    .createHash('sha1')
    .update(`blob ${content.length}\0`, 'utf8')
    .update(content)
    .digest('hex');
}

export function compareWorkspaceToGitMirror(params: {
  workspaceRoot: string;
  mirrorDir: string;
  branch: string;
}) {
  const tree = spawnSync(
    'git',
    ['-C', params.mirrorDir, 'ls-tree', '-r', '-z', '--full-tree', `refs/heads/${params.branch}`],
    { shell: false, maxBuffer: 32 * 1024 * 1024 }
  );
  if (tree.status !== 0 || !Buffer.isBuffer(tree.stdout)) {
    throw new Error('تعذر قراءة شجرة ملفات الفرع البعيد للمقارنة.');
  }

  const remoteFiles: Array<{ filename: string; blobSha: string }> = [];
  for (const entry of tree.stdout.toString('utf8').split('\0')) {
    if (!entry) continue;
    const tabIndex = entry.indexOf('\t');
    if (tabIndex < 0) continue;
    const [mode, type, blobSha] = entry.slice(0, tabIndex).split(' ');
    const filename = entry.slice(tabIndex + 1);
    if (type === 'blob' && mode !== '120000' && isSafeWorkspaceSyncPath(filename)) {
      remoteFiles.push({ filename, blobSha });
    }
  }

  let skippedFiles = 0;
  const localFiles: Array<{ filename: string; blobSha: string }> = [];
  for (const filename of listSafeWorkspaceFiles(params.workspaceRoot)) {
    const absolutePath = path.resolve(params.workspaceRoot, filename);
    try {
      const stat = fs.statSync(absolutePath);
      if (stat.size > 10 * 1024 * 1024) {
        skippedFiles += 1;
        continue;
      }
      const content = fs.readFileSync(absolutePath);
      if (isLikelyTextFile(filename, content) && detectSensitiveSyncText(content.toString('utf8'))) {
        skippedFiles += 1;
        continue;
      }
      localFiles.push({ filename, blobSha: gitBlobSha(content) });
    } catch {
      skippedFiles += 1;
    }
  }

  const head = spawnSync(
    'git',
    ['-C', params.mirrorDir, 'rev-parse', `refs/heads/${params.branch}`],
    { encoding: 'utf8', shell: false }
  );
  return {
    files: compareWorkspaceFileFingerprints(localFiles, remoteFiles),
    localFileCount: localFiles.length,
    remoteFileCount: remoteFiles.length,
    skippedFiles,
    remoteSha: head.status === 0 ? (head.stdout || '').trim() : '',
  };
}

interface VsCodroidOperationProgress {
  id: string;
  operation: 'pull' | 'push';
  stage: string;
  percent: number;
  message: string;
  completedFiles: number;
  totalFiles: number;
  done: boolean;
  failed?: boolean;
  updatedAt: number;
}

function requireAdminSyncActor(
  requireActiveActor: VsCodroidSyncRoutesDeps['requireActiveActor'],
  req: express.Request,
  res: express.Response
): PlatformUser | null {
  const actor = requireActiveActor(req, res);
  if (!actor) return null;
  if (actor.role !== 'admin') {
    res
      .status(403)
      .json({ error: 'إدارة الربط ومزامنة المستودع متاحة للمدير الرئيسي فقط.' });
    return null;
  }
  return actor;
}

export function registerVsCodroidSyncRoutes(deps: VsCodroidSyncRoutesDeps) {
  const {
    app,
    db,
    withDbLock,
    saveDb,
    requireActiveActor,
    appendAudit,
    dispatchNotification,
    workspaceRoot = process.cwd(),
  } = deps;
  const operationProgress = new Map<string, VsCodroidOperationProgress>();
  const updateOperationProgress = (
    id: string | undefined,
    update: Partial<Omit<VsCodroidOperationProgress, 'id' | 'updatedAt'>> &
      Pick<VsCodroidOperationProgress, 'operation' | 'stage' | 'percent' | 'message'>
  ) => {
    if (!id || !/^[A-Za-z0-9_-]{8,100}$/.test(id)) return;
    const now = Date.now();
    for (const [key, value] of operationProgress) {
      if (now - value.updatedAt > 15 * 60_000) operationProgress.delete(key);
    }
    const previous = operationProgress.get(id);
    operationProgress.set(id, {
      id,
      operation: update.operation,
      stage: update.stage,
      percent: Math.max(0, Math.min(100, Math.round(update.percent))),
      message: update.message,
      completedFiles: update.completedFiles ?? previous?.completedFiles ?? 0,
      totalFiles: update.totalFiles ?? previous?.totalFiles ?? 0,
      done: update.done ?? false,
      failed: update.failed,
      updatedAt: now,
    });
  };

  async function inspectRemoteRepo(params: {
    owner: string;
    repo: string;
    gitUrl: string;
    webUrl: string;
    branch: string;
    lastPulledSha?: string;
  }) {
    let remoteReachable = false;
    let remoteError = '';
    let recentCommits: GitHubCommitSummary[] = [];
    let pendingFiles: GitHubFileChange[] = [];
    let pendingCommitsCount = 0;

    try {
      const commitsRaw = await fetchGitHubJson<
        Array<{
          sha: string;
          html_url: string;
          commit: {
            message: string;
            author?: { name?: string; date?: string };
          };
        }>
      >(
        `https://api.github.com/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/commits?sha=${encodeURIComponent(params.branch)}&per_page=8`
      );
      remoteReachable = true;
      recentCommits = (commitsRaw || []).map((c) => ({
        sha: c.sha,
        shortSha: c.sha.slice(0, 7),
        message: c.commit?.message || '',
        author: c.commit?.author?.name || params.owner,
        date: c.commit?.author?.date || '',
        htmlUrl: c.html_url || params.webUrl,
      }));

      const latest = recentCommits[0];
      if (latest) {
        if (params.lastPulledSha && params.lastPulledSha !== latest.sha) {
          try {
            const cmp = await fetchGitHubJson<{
              ahead_by?: number;
              total_commits?: number;
              files?: Array<{
                filename: string;
                status: string;
                additions?: number;
                deletions?: number;
                previous_filename?: string;
              }>;
            }>(
              `https://api.github.com/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/compare/${encodeURIComponent(params.lastPulledSha)}...${encodeURIComponent(latest.sha)}`
            );
            pendingCommitsCount = cmp.total_commits ?? cmp.ahead_by ?? 1;
            pendingFiles = (cmp.files || []).slice(0, 80).map((f) => ({
              filename: f.filename,
              status: f.status,
              additions: f.additions || 0,
              deletions: f.deletions || 0,
              previousFilename: f.previous_filename,
            }));
          } catch {
            const detail = await fetchGitHubJson<{
              files?: Array<{
                filename: string;
                status: string;
                additions?: number;
                deletions?: number;
                previous_filename?: string;
              }>;
            }>(
              `https://api.github.com/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/commits/${encodeURIComponent(latest.sha)}`
            );
            pendingCommitsCount = 1;
            pendingFiles = (detail.files || []).slice(0, 80).map((f) => ({
              filename: f.filename,
              status: f.status,
              additions: f.additions || 0,
              deletions: f.deletions || 0,
              previousFilename: f.previous_filename,
            }));
          }
        } else if (!params.lastPulledSha) {
          const detail = await fetchGitHubJson<{
            files?: Array<{
              filename: string;
              status: string;
              additions?: number;
              deletions?: number;
              previous_filename?: string;
            }>;
          }>(
            `https://api.github.com/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/commits/${encodeURIComponent(latest.sha)}`
          );
          pendingCommitsCount = recentCommits.length;
          pendingFiles = (detail.files || []).slice(0, 80).map((f) => ({
            filename: f.filename,
            status: f.status,
            additions: f.additions || 0,
            deletions: f.deletions || 0,
            previousFilename: f.previous_filename,
          }));
        }
      }
    } catch (apiErr) {
      try {
        const gitData = inspectViaGitMirror({
          owner: params.owner,
          repo: params.repo,
          gitUrl: params.gitUrl,
          webUrl: params.webUrl,
          branch: params.branch,
          lastPulledSha: params.lastPulledSha,
        });
        remoteReachable = true;
        recentCommits = gitData.recentCommits;
        pendingCommitsCount = gitData.pendingCommitsCount;
        pendingFiles = gitData.pendingFiles;
      } catch (gitErr) {
        remoteError =
          apiErr instanceof Error && apiErr.message.includes('404')
            ? 'المستودع أو الفرع غير موجود أو خاص (تأكد من الرابط وصلاحيات الوصول).'
            : apiErr instanceof Error && (apiErr.message.includes('403') || apiErr.message.includes('429'))
            ? 'تم الوصول إلى حد طلبات GitHub مؤقتاً أو تنقص صلاحية الوصول (403). أضف GITHUB_TOKEN ثم أعد المحاولة.'
            : gitErr instanceof Error
            ? gitErr.message
            : 'تعذر الوصول إلى مستودع GitHub حالياً.';
      }
    }

    return {
      remoteReachable,
      remoteError,
      recentCommits,
      pendingFiles,
      pendingCommitsCount,
    };
  }

  async function buildStatusPayload() {
    const syncCfg = getEffectiveSyncConfig(db);
    const parsedRepo = parseGitHubRepoUrl(syncCfg.repoUrl);
    if (!parsedRepo.ok) {
      return {
        ok: false,
        error: parsedRepo.error,
        repoUrl: syncCfg.repoUrl,
        branch: syncCfg.branch,
      };
    }

    const { owner, repo, gitUrl, webUrl } = parsedRepo;
    const {
      remoteReachable,
      remoteError,
      recentCommits,
      pendingFiles,
      pendingCommitsCount,
    } = await inspectRemoteRepo({
      owner,
      repo,
      gitUrl,
      webUrl,
      branch: syncCfg.branch,
      lastPulledSha: syncCfg.lastPulledSha,
    });

    const remoteLatestCommit = recentCommits[0] || null;
    const remoteLatestSha = remoteLatestCommit?.sha || null;
    const updatesAvailable = Boolean(
      remoteLatestSha && syncCfg.lastPulledSha !== remoteLatestSha
    );

    return {
      ok: true,
      repoUrl: gitUrl,
      webUrl,
      owner,
      repo,
      branch: syncCfg.branch,
      hasServerToken: Boolean(
        String(process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim()
      ),
      webhookConfigured: Boolean(
        String(process.env.VSCODROID_WEBHOOK_SECRET || '').trim()
      ),
      lastPulledSha: syncCfg.lastPulledSha || null,
      lastPulledAt: syncCfg.lastPulledAt || null,
      lastPullSummary: syncCfg.lastPullSummary || '',
      lastPullBy: syncCfg.lastPullBy || '',
      lastPushedSha: syncCfg.lastPushedSha || null,
      lastPushedAt: syncCfg.lastPushedAt || null,
      lastPushSummary: syncCfg.lastPushSummary || '',
      lastPushBy: syncCfg.lastPushBy || '',
      lastWebhookAt: syncCfg.lastWebhookAt || null,
      lastWebhookSha: syncCfg.lastWebhookSha || null,
      lastWebhookMessage: syncCfg.lastWebhookMessage || '',
      remoteReachable,
      remoteError,
      remoteLatestSha,
      remoteLatestCommit,
      recentCommits,
      pendingCommitsCount,
      pendingFiles,
      updatesAvailable,
      localGit: inspectLocalGit(workspaceRoot),
      quickCommand: buildVsCodroidQuickCommand(gitUrl, syncCfg.branch),
    };
  }

  app.get('/api/admin/vscodroid/status', async (req, res) => {
    const actor = requireAdminSyncActor(requireActiveActor, req, res);
    if (!actor) return;
    const payload = await buildStatusPayload();
    res.json(payload);
  });

  app.get('/api/admin/vscodroid/progress/:progressId', (req, res) => {
    const actor = requireAdminSyncActor(requireActiveActor, req, res);
    if (!actor) return;
    const progressId = String(req.params.progressId || '');
    if (!/^[A-Za-z0-9_-]{8,100}$/.test(progressId)) {
      res.status(400).json({ error: 'معرّف تقدم المزامنة غير صالح.' });
      return;
    }
    const progress = operationProgress.get(progressId);
    if (!progress || Date.now() - progress.updatedAt > 15 * 60_000) {
      operationProgress.delete(progressId);
      res.status(404).json({ error: 'لم تعد حالة تقدم المزامنة متاحة.' });
      return;
    }
    res.json(progress);
  });

  app.post('/api/admin/vscodroid/diff', async (req, res) => {
    const actor = requireAdminSyncActor(requireActiveActor, req, res);
    if (!actor) return;
    const syncCfg = getEffectiveSyncConfig(db);
    const parsedRepo = parseGitHubRepoUrl(syncCfg.repoUrl);
    if (!parsedRepo.ok) {
      res.status(400).json({ error: parsedRepo.error });
      return;
    }
    try {
      const mirrorDir = syncBareGitMirror({
        owner: parsedRepo.owner,
        repo: parsedRepo.repo,
        gitUrl: parsedRepo.gitUrl,
        branch: syncCfg.branch,
      });
      const diff = compareWorkspaceToGitMirror({
        workspaceRoot: path.resolve(workspaceRoot),
        mirrorDir,
        branch: syncCfg.branch,
      });
      res.json({
        ok: true,
        repoUrl: parsedRepo.gitUrl,
        branch: syncCfg.branch,
        checkedAt: new Date().toISOString(),
        ...diff,
        counts: {
          added: diff.files.filter((file) => file.status === 'added').length,
          modified: diff.files.filter((file) => file.status === 'modified').length,
          remoteOnly: diff.files.filter((file) => file.status === 'remote_only').length,
        },
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? redactGitSecret(err.message) : 'تعذر فحص اختلاف الملفات.',
      });
    }
  });

  app.post('/api/admin/vscodroid/test', async (req, res) => {
    const actor = requireAdminSyncActor(requireActiveActor, req, res);
    if (!actor) return;

    const { repoUrl, branch } = (req.body || {}) as {
      repoUrl?: string;
      branch?: string;
    };
    const saved = getEffectiveSyncConfig(db);
    const normalizedRepo = normalizeRepoInput(repoUrl ?? saved.repoUrl);
    const parsedRepo = parseGitHubRepoUrl(normalizedRepo);
    if (!parsedRepo.ok) {
      res.status(400).json({ error: parsedRepo.error });
      return;
    }

    const rawBranch = String(branch || saved.branch || DEFAULT_VSCODROID_BRANCH).trim();
    const cleanBranch = sanitizeBranchName(rawBranch);
    if (cleanBranch !== rawBranch && rawBranch.length > 0) {
      res.status(400).json({ error: 'اسم الفرع (Branch) غير صالح.' });
      return;
    }

    const startedAt = Date.now();
    const inspection = await inspectRemoteRepo({
      owner: parsedRepo.owner,
      repo: parsedRepo.repo,
      gitUrl: parsedRepo.gitUrl,
      webUrl: parsedRepo.webUrl,
      branch: cleanBranch,
      lastPulledSha: saved.lastPulledSha,
    });
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const latestCommit = inspection.recentCommits[0] || null;

    res.json({
      ok: inspection.remoteReachable,
      reachable: inspection.remoteReachable,
      repoUrl: parsedRepo.gitUrl,
      webUrl: parsedRepo.webUrl,
      owner: parsedRepo.owner,
      repo: parsedRepo.repo,
      branch: cleanBranch,
      latencyMs,
      latestCommit,
      recentCommitsCount: inspection.recentCommits.length,
      pendingCommitsCount: inspection.pendingCommitsCount,
      isSameAsSaved:
        saved.repoUrl === parsedRepo.gitUrl && saved.branch === cleanBranch,
      error: inspection.remoteReachable
        ? undefined
        : inspection.remoteError || 'تعذر الوصول إلى المستودع أو الفرع المحدد.',
    });
  });

  app.put('/api/admin/vscodroid/config', async (req, res) => {
    const actor = requireAdminSyncActor(requireActiveActor, req, res);
    if (!actor) return;

    const { repoUrl, branch, githubToken } = (req.body || {}) as {
      repoUrl?: string;
      branch?: string;
      githubToken?: string;
    };
    const normalizedRepo = normalizeRepoInput(
      repoUrl || getEffectiveSyncConfig(db).repoUrl
    );
    const parsedRepo = parseGitHubRepoUrl(normalizedRepo);
    if (!parsedRepo.ok) {
      res.status(400).json({ error: parsedRepo.error });
      return;
    }
    const rawBranch = String(branch ?? getEffectiveSyncConfig(db).branch).trim();
    if (!rawBranch) {
      res.status(400).json({ error: 'يرجى إدخال اسم الفرع (Branch).' });
      return;
    }
    const cleanBranch = sanitizeBranchName(rawBranch);
    if (cleanBranch !== rawBranch) {
      res.status(400).json({ error: 'اسم الفرع (Branch) غير صالح.' });
      return;
    }

    const cleanGithubToken = typeof githubToken === 'string' ? githubToken.trim() : '';
    if (cleanGithubToken) {
      process.env.GITHUB_TOKEN = cleanGithubToken;
      const envPath = path.join(workspaceRoot || process.cwd(), '.env');
      let envText = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
      const escapedLines = envText
        .split(/\r?\n/)
        .filter((line) => !/^\s*(GITHUB_TOKEN|GH_TOKEN)\s*=/.test(line));
      escapedLines.push(`GITHUB_TOKEN=${JSON.stringify(cleanGithubToken)}`);
      const tmpPath = `${envPath}.vscodroid-tmp-${process.pid}`;
      fs.writeFileSync(tmpPath, escapedLines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n', 'utf8');
      fs.renameSync(tmpPath, envPath);
    }

    await withDbLock(() => {
      const current = getEffectiveSyncConfig(db);
      const repoChanged = current.repoUrl !== parsedRepo.gitUrl || current.branch !== cleanBranch;
      db.config.vscodroidSync = {
        ...current,
        repoUrl: parsedRepo.gitUrl,
        branch: cleanBranch,
        ...(repoChanged ? { lastPulledSha: undefined } : {}),
        updatedAt: new Date().toISOString(),
      };
      appendAudit(
        actor.name,
        actor.role,
        `تحديث إعدادات ربط VsCodroid بالمستودع ${parsedRepo.owner}/${parsedRepo.repo} (${cleanBranch})`,
        'vscodroid-sync',
        'info'
      );
      saveDb();
    });

    const statusPayload = await buildStatusPayload();
    res.json(statusPayload);
  });

  app.post('/api/admin/vscodroid/pull', async (req, res) => {
    const actor = requireAdminSyncActor(requireActiveActor, req, res);
    if (!actor) return;

    const { action = 'pull', progressId } = (req.body || {}) as {
      action?: 'pull' | 'mark_baseline';
      progressId?: string;
    };
    updateOperationProgress(progressId, {
      operation: 'pull',
      stage: 'connecting',
      percent: 5,
      message: 'جارٍ الاتصال بالمستودع وقراءة الفرع...',
    });

    const syncCfg = getEffectiveSyncConfig(db);
    const parsedRepo = parseGitHubRepoUrl(syncCfg.repoUrl);
    if (!parsedRepo.ok) {
      res.status(400).json({ error: parsedRepo.error });
      return;
    }
    const { owner, repo, gitUrl } = parsedRepo;

    let gitMirrorDir: string | undefined;
    try {
      let latestSha = '';
      let commitMessage = 'تحديث من VsCodroid';
      let rawFiles: Array<{
        filename: string;
        status: string;
        previous_filename?: string;
      }> = [];

      try {
        const latestCommit = await fetchGitHubJson<{
          sha: string;
          commit?: { message?: string };
          files?: Array<{
            filename: string;
            status: string;
            previous_filename?: string;
          }>;
        }>(
          `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(syncCfg.branch)}`
        );

        latestSha = latestCommit.sha;
        commitMessage = latestCommit.commit?.message || 'تحديث من VsCodroid';
        rawFiles = latestCommit.files || [];

        if (syncCfg.lastPulledSha && syncCfg.lastPulledSha !== latestSha) {
          try {
            const cmp = await fetchGitHubJson<{
              files?: Array<{
                filename: string;
                status: string;
                previous_filename?: string;
              }>;
            }>(
              `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/compare/${encodeURIComponent(syncCfg.lastPulledSha)}...${encodeURIComponent(latestSha)}`
            );
            if (Array.isArray(cmp.files) && cmp.files.length > 0) {
              rawFiles = cmp.files;
            }
          } catch {
            // Fallback to latest commit file list when histories are unrelated
          }
        }
      } catch {
        const gitData = inspectViaGitMirror({
          owner,
          repo,
          gitUrl,
          webUrl: parsedRepo.webUrl,
          branch: syncCfg.branch,
          lastPulledSha: syncCfg.lastPulledSha,
        });
        gitMirrorDir = gitData.mirrorDir;
        const latest = gitData.recentCommits[0];
        if (!latest) {
          throw new Error('المستودع لا يحتوي على التزامات قابلة للسحب حالياً.');
        }
        latestSha = latest.sha;
        commitMessage = latest.message || 'تحديث من VsCodroid';
        rawFiles = gitData.pendingFiles.map((f) => ({
          filename: f.filename,
          status: f.status,
          previous_filename: f.previousFilename,
        }));
      }
      updateOperationProgress(progressId, {
        operation: 'pull',
        stage: 'checking',
        percent: 14,
        message: 'تم الاتصال؛ جارٍ مقارنة قائمة الملفات الواردة...',
        totalFiles: rawFiles.length,
      });

      if (action === 'mark_baseline') {
        await withDbLock(() => {
          db.config.vscodroidSync = {
            ...syncCfg,
            repoUrl: gitUrl,
            branch: syncCfg.branch,
            lastPulledSha: latestSha,
            lastPulledAt: new Date().toISOString(),
            lastPullSummary: `تم اعتماد نقطة الربط عند ${latestSha.slice(0, 7)}`,
            lastPullBy: actor.name,
            updatedAt: new Date().toISOString(),
          };
          appendAudit(
            actor.name,
            actor.role,
            `تعيين نقطة الأساس لربط VsCodroid عند ${latestSha.slice(0, 7)}`,
            'vscodroid-sync',
            'info'
          );
          saveDb();
        });
        const status = await buildStatusPayload();
        updateOperationProgress(progressId, {
          operation: 'pull',
          stage: 'complete',
          percent: 100,
          message: 'تم اعتماد نقطة الأساس.',
          done: true,
        });
        res.json({
          ok: true,
          mode: 'baseline',
          pulledSha: latestSha,
          appliedFiles: [],
          skippedFiles: [],
          message: `تم ربط نقطة الأساس مع آخر تحديث بالمستودع (${latestSha.slice(0, 7)}). أي تعديل جديد ترفعه من VsCodroid سيظهر فوراً للسحب.`,
          status,
        });
        return;
      }

      if (syncCfg.lastPulledSha && syncCfg.lastPulledSha === latestSha) {
        const status = await buildStatusPayload();
        updateOperationProgress(progressId, {
          operation: 'pull',
          stage: 'complete',
          percent: 100,
          message: 'المستودع محدّث بالفعل.',
          done: true,
        });
        res.json({
          ok: true,
          upToDate: true,
          pulledSha: latestSha,
          appliedFiles: [],
          skippedFiles: [],
          message: 'المشروع محدّث بالفعل على آخر نسخة في VsCodroid / GitHub.',
          status,
        });
        return;
      }

      const resolvedRoot = path.resolve(workspaceRoot);
      const backupStamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupDir = path.resolve(
        resolvedRoot,
        'data',
        'vscodroid-backups',
        backupStamp
      );
      const appliedFiles: Array<{ filename: string; status: string }> = [];
      const skippedFiles: Array<{ filename: string; reason: string }> = [];
      let backupCreated = false;
      let gitMirrorAttempted = Boolean(gitMirrorDir);
      let apiRateLimited = false;

      const ensureGitMirror = (): string | undefined => {
        if (gitMirrorDir && fs.existsSync(gitMirrorDir)) return gitMirrorDir;
        if (gitMirrorAttempted) return undefined;
        gitMirrorAttempted = true;
        try {
          gitMirrorDir = syncBareGitMirror({
            owner,
            repo,
            gitUrl,
            branch: syncCfg.branch,
          });
          return gitMirrorDir;
        } catch {
          return undefined;
        }
      };

      const safeFileEntries = rawFiles.filter((fileEntry) => {
        const relPath = String(fileEntry.filename || '').trim();
        if (!isSafeWorkspaceSyncPath(relPath)) {
          skippedFiles.push({
            filename: relPath,
            reason: 'مسار محمي مستبعد من الاستبدال التلقائي',
          });
          return false;
        }
        const absTarget = path.resolve(resolvedRoot, relPath);
        if (
          absTarget !== resolvedRoot &&
          !absTarget.startsWith(resolvedRoot + path.sep)
        ) {
          skippedFiles.push({ filename: relPath, reason: 'خارج نطاق مساحة العمل' });
          return false;
        }
        return true;
      });

      const downloadCount = safeFileEntries.filter((f) => f.status !== 'removed').length;
      const isBulkPull = downloadCount > 5;
      let processedFiles = 0;
      updateOperationProgress(progressId, {
        operation: 'pull',
        stage: 'downloading',
        percent: 18,
        message: `جارٍ تنزيل وفحص ${safeFileEntries.length} ملف...`,
        completedFiles: 0,
        totalFiles: safeFileEntries.length,
      });
      if (isBulkPull) {
        // Avoid exhausting GitHub's 60/hr unauthenticated REST API quota on bulk pulls
        ensureGitMirror();
      }

      type StagedOp =
        | { kind: 'remove'; relPath: string; absTarget: string }
        | {
            kind: 'write';
            relPath: string;
            absTarget: string;
            contentBuf: Buffer;
            status: string;
            previousRel?: string;
            previousAbs?: string;
          };

      const stagedOps: StagedOp[] = [];

      // Phase 1: Download & validate ALL files before mutating the workspace
      for (const fileEntry of safeFileEntries) {
        const relPath = String(fileEntry.filename || '').trim();
        const absTarget = path.resolve(resolvedRoot, relPath);

        if (fileEntry.status === 'removed') {
          if (fs.existsSync(absTarget) && fs.statSync(absTarget).isFile()) {
            stagedOps.push({ kind: 'remove', relPath, absTarget });
          }
          processedFiles += 1;
          updateOperationProgress(progressId, {
            operation: 'pull',
            stage: 'downloading',
            percent: 18 + (safeFileEntries.length ? (54 * processedFiles) / safeFileEntries.length : 54),
            message: `فحص الملفات الواردة (${processedFiles}/${safeFileEntries.length})`,
            completedFiles: processedFiles,
            totalFiles: safeFileEntries.length,
          });
          continue;
        }

        const contentBuf = await fetchGitHubRawFile(
          owner,
          repo,
          relPath,
          latestSha,
          {
            gitMirrorDir,
            skipApi: isBulkPull || apiRateLimited,
            onRateLimit: () => {
              apiRateLimited = true;
            },
            ensureGitMirror,
          }
        );
        if (isLikelyTextFile(relPath, contentBuf)) {
          const leak = detectSensitiveSyncText(contentBuf.toString('utf8'));
          if (leak) {
            skippedFiles.push({
              filename: relPath,
              reason: 'تم الحظر لاحتوائه على نمط بيانات حساسة',
            });
            continue;
          }
        }

        let previousRel: string | undefined;
        let previousAbs: string | undefined;
        if (fileEntry.status === 'renamed' && fileEntry.previous_filename) {
          const prevRel = String(fileEntry.previous_filename).trim();
          if (isSafeWorkspaceSyncPath(prevRel)) {
            const absPrev = path.resolve(resolvedRoot, prevRel);
            if (
              absPrev.startsWith(resolvedRoot + path.sep) &&
              fs.existsSync(absPrev) &&
              fs.statSync(absPrev).isFile()
            ) {
              previousRel = prevRel;
              previousAbs = absPrev;
            }
          }
        }

        stagedOps.push({
          kind: 'write',
          relPath,
          absTarget,
          contentBuf,
          status: fileEntry.status || 'modified',
          previousRel,
          previousAbs,
        });
        processedFiles += 1;
        updateOperationProgress(progressId, {
          operation: 'pull',
          stage: 'downloading',
          percent: 18 + (safeFileEntries.length ? (54 * processedFiles) / safeFileEntries.length : 54),
          message: `تم تنزيل وفحص الملفات (${processedFiles}/${safeFileEntries.length})`,
          completedFiles: processedFiles,
          totalFiles: safeFileEntries.length,
        });
      }

      const backupExisting = (relPath: string, absFile: string) => {
        if (!fs.existsSync(absFile)) return;
        const absBackup = path.resolve(backupDir, relPath);
        if (!absBackup.startsWith(backupDir + path.sep)) return;
        fs.mkdirSync(path.dirname(absBackup), { recursive: true });
        fs.copyFileSync(absFile, absBackup);
        backupCreated = true;
      };

      // Phase 2: Commit backups & apply all validated files atomically
      updateOperationProgress(progressId, {
        operation: 'pull',
        stage: 'applying',
        percent: 74,
        message: `تم فحص الملفات؛ جارٍ تطبيق ${stagedOps.length} تغيير مع النسخ الاحتياطي...`,
        completedFiles: 0,
        totalFiles: stagedOps.length,
      });
      for (let opIndex = 0; opIndex < stagedOps.length; opIndex += 1) {
        const op = stagedOps[opIndex];
        if (op.kind === 'remove') {
          backupExisting(op.relPath, op.absTarget);
          fs.unlinkSync(op.absTarget);
          appliedFiles.push({ filename: op.relPath, status: 'removed' });
        } else {
          backupExisting(op.relPath, op.absTarget);
          fs.mkdirSync(path.dirname(op.absTarget), { recursive: true });
          const tmpFile = `${op.absTarget}.vscodroid-tmp-${process.pid}`;
          fs.writeFileSync(tmpFile, op.contentBuf);
          fs.renameSync(tmpFile, op.absTarget);
          appliedFiles.push({ filename: op.relPath, status: op.status });

          if (op.previousRel && op.previousAbs) {
            backupExisting(op.previousRel, op.previousAbs);
            fs.unlinkSync(op.previousAbs);
          }
        }
        updateOperationProgress(progressId, {
          operation: 'pull',
          stage: 'applying',
          percent: 74 + (stagedOps.length ? (20 * (opIndex + 1)) / stagedOps.length : 20),
          message: `جارٍ تطبيق التغييرات (${opIndex + 1}/${stagedOps.length})`,
          completedFiles: opIndex + 1,
          totalFiles: stagedOps.length,
        });
      }

      const summaryMsg = `سحب ${appliedFiles.length} ملف من الكوميت ${latestSha.slice(0, 7)}: ${commitMessage.split('\n')[0].slice(0, 80)}`;
      await withDbLock(() => {
        db.config.vscodroidSync = {
          ...syncCfg,
          repoUrl: gitUrl,
          branch: syncCfg.branch,
          lastPulledSha: latestSha,
          lastPulledAt: new Date().toISOString(),
          lastPullSummary: summaryMsg,
          lastPullBy: actor.name,
          updatedAt: new Date().toISOString(),
        };
        appendAudit(
          actor.name,
          actor.role,
          summaryMsg,
          'vscodroid-sync',
          'info'
        );
        saveDb();
      });

      const status = await buildStatusPayload();
      updateOperationProgress(progressId, {
        operation: 'pull',
        stage: 'complete',
        percent: 100,
        message: `اكتمل السحب: تم تطبيق ${appliedFiles.length} ملف.`,
        completedFiles: appliedFiles.length,
        totalFiles: appliedFiles.length,
        done: true,
      });
      res.json({
        ok: true,
        mode: 'pull',
        pulledSha: latestSha,
        commitMessage,
        appliedFiles,
        skippedFiles,
        backupFolder: backupCreated
          ? path.relative(resolvedRoot, backupDir)
          : null,
        message:
          appliedFiles.length > 0
            ? `تم سحب وتطبيق ${appliedFiles.length} ملف من VsCodroid بنجاح (${latestSha.slice(0, 7)}).`
            : `تمت المزامنة عند الكوميت ${latestSha.slice(0, 7)} (لم تتطلب الملفات تعديلاً محلياً).`,
        status,
      });
    } catch (err) {
      const currentProgress = progressId ? operationProgress.get(progressId) : undefined;
      updateOperationProgress(progressId, {
        operation: 'pull',
        stage: 'failed',
        percent: currentProgress?.percent ?? 0,
        message: 'تعذر إكمال السحب؛ لم تُطبّق الملفات غير المكتملة.',
        completedFiles: currentProgress?.completedFiles ?? 0,
        totalFiles: currentProgress?.totalFiles ?? 0,
        done: true,
        failed: true,
      });
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'تعذر سحب التحديثات من المستودع حالياً.',
      });
    }
  });

  app.post('/api/admin/vscodroid/push', async (req, res) => {
    const actor = requireAdminSyncActor(requireActiveActor, req, res);
    if (!actor) return;

    const { commitMessage: rawCommitMessage, progressId } = (req.body || {}) as {
      commitMessage?: string;
      progressId?: string;
    };
    updateOperationProgress(progressId, {
      operation: 'push',
      stage: 'connecting',
      percent: 4,
      message: 'جارٍ التحقق من المستودع وبيانات الاعتماد...',
    });
    const commitMessage = sanitizeCommitMessage(rawCommitMessage);

    const syncCfg = getEffectiveSyncConfig(db);
    const parsedRepo = parseGitHubRepoUrl(syncCfg.repoUrl);
    if (!parsedRepo.ok) {
      res.status(400).json({ error: parsedRepo.error });
      return;
    }

    const token = String(process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
    if (!token) {
      res.status(400).json({
        ok: false,
        requiresToken: true,
        quickCommand: buildVsCodroidQuickCommand(parsedRepo.gitUrl, syncCfg.branch),
        error:
          'يتطلب رفع التحديثات مباشرة من الخادم تعيين GITHUB_TOKEN في إعدادات البيئة (Secrets)؛ أو استخدم أمر الرفع عبر الطرفية أدناه.',
      });
      return;
    }

    updateOperationProgress(progressId, {
      operation: 'push',
      stage: 'connecting',
      percent: 10,
      message: 'بيانات الاعتماد جاهزة؛ جارٍ تجهيز نسخة المستودع...',
    });

    const resolvedRoot = path.resolve(workspaceRoot);
    const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-git-push-'));
    const env = buildGitAuthEnv();

    try {
      const cloneRes = await runGitAsync(
        [
          'clone',
          '--depth=1',
          '--branch',
          syncCfg.branch,
          '--single-branch',
          parsedRepo.gitUrl,
          stageDir,
        ],
        { timeout: 30000, env }
      );

      if (cloneRes.status !== 0) {
        const cloneErr = redactGitSecret(
          `${cloneRes.stderr || ''}\n${cloneRes.stdout || ''}`,
          token
        );
        if (
          /authentication failed|invalid username or password|permission to .+ denied|403|401|could not read password/i.test(
            cloneErr
          )
        ) {
          throw new Error(
            'فشل التحقق من صلاحية GITHUB_TOKEN على المستودع (401/403). تأكد أن التوكن صالح ويمتلك صلاحية الكتابة (Contents: Read & Write / repo).'
          );
        }
        // Initialize fresh branch when remote repo/branch does not exist yet
        const initRes = await runGitAsync(['init', '-b', syncCfg.branch], {
          cwd: stageDir,
          env,
        });
        if (initRes.status !== 0) {
          throw new Error('تعذر تهيئة بيئة Git المؤقتة للرفع.');
        }
        await runGitAsync(['remote', 'add', 'origin', parsedRepo.gitUrl], {
          cwd: stageDir,
          env,
        });
      }

      const pushedFiles: string[] = [];
      const skippedFiles: Array<{ filename: string; reason: string }> = [];
      const workspaceFiles = listSafeWorkspaceFiles(resolvedRoot);
      updateOperationProgress(progressId, {
        operation: 'push',
        stage: 'scanning',
        percent: 22,
        message: `جارٍ مقارنة ${workspaceFiles.length} ملف محلي مع نسخة GitHub...`,
        completedFiles: 0,
        totalFiles: workspaceFiles.length,
      });
      let processedFiles = 0;
      for (const relPath of workspaceFiles) {
        const absSrc = path.resolve(resolvedRoot, relPath);
        if (!absSrc.startsWith(resolvedRoot + path.sep)) continue;
        let stat: fs.Stats;
        try {
          stat = fs.lstatSync(absSrc);
        } catch {
          skippedFiles.push({ filename: relPath, reason: 'تعذر قراءة الملف أثناء الفحص' });
          processedFiles += 1;
          continue;
        }
        if (!stat.isFile() || stat.isSymbolicLink()) continue;

        if (stat.size > 10 * 1024 * 1024) {
          skippedFiles.push({
            filename: relPath,
            reason: 'يتجاوز الحد الأقصى للملف الواحد (10MB)',
          });
        } else {
          const contentBuf = fs.readFileSync(absSrc);
          const leak = isLikelyTextFile(relPath, contentBuf)
            ? detectSensitiveSyncText(contentBuf.toString('utf8'))
            : null;
          if (leak) {
            skippedFiles.push({
              filename: relPath,
              reason: 'محظور لاحتوائه على نمط بيانات حساسة',
            });
          } else {
            const absDest = path.resolve(stageDir, relPath);
            if (absDest.startsWith(stageDir + path.sep)) {
              fs.mkdirSync(path.dirname(absDest), { recursive: true });
              fs.writeFileSync(absDest, contentBuf);
              pushedFiles.push(relPath);
            }
          }
        }
        processedFiles += 1;
        updateOperationProgress(progressId, {
          operation: 'push',
          stage: 'scanning',
          percent: 22 + (workspaceFiles.length ? (52 * processedFiles) / workspaceFiles.length : 52),
          message: `فحص ونسخ الملفات (${processedFiles}/${workspaceFiles.length})`,
          completedFiles: processedFiles,
          totalFiles: workspaceFiles.length,
        });
      }

      spawnSync('git', ['-C', stageDir, 'config', 'user.name', actor.name || 'Kanz Admin'], {
        shell: false,
        env,
      });
      spawnSync('git', ['-C', stageDir, 'config', 'user.email', actor.email || 'sync@kanz-ye.com'], {
        shell: false,
        env,
      });

      updateOperationProgress(progressId, {
        operation: 'push',
        stage: 'staging',
        percent: 78,
        message: 'اكتمل فحص الملفات؛ جارٍ تجهيز الفروقات للالتزام...',
        completedFiles: pushedFiles.length,
        totalFiles: pushedFiles.length,
      });
      const addRes = spawnSync('git', ['-C', stageDir, 'add', '-A'], {
        encoding: 'utf8',
        shell: false,
        env,
      });
      if (addRes.status !== 0) {
        throw new Error('تعذر تجهيز الملفات للرفع (git add).');
      }

      const statusRes = spawnSync('git', ['-C', stageDir, 'status', '--porcelain'], {
        encoding: 'utf8',
        shell: false,
        env,
      });
      const changedLines = (statusRes.stdout || '')
        .split('\n')
        .filter((l) => l.trim().length > 0);

      if (changedLines.length === 0) {
        const headRes = spawnSync('git', ['-C', stageDir, 'rev-parse', 'HEAD'], {
          encoding: 'utf8',
          shell: false,
          env,
        });
        const headSha = headRes.status === 0 ? (headRes.stdout || '').trim() : syncCfg.lastPushedSha || '';
        const status = await buildStatusPayload();
        updateOperationProgress(progressId, {
          operation: 'push',
          stage: 'complete',
          percent: 100,
          message: 'الملفات متطابقة؛ لا يوجد ما يحتاج إلى الرفع.',
          completedFiles: pushedFiles.length,
          totalFiles: pushedFiles.length,
          done: true,
        });
        res.json({
          ok: true,
          mode: 'push',
          upToDate: true,
          pushedSha: headSha,
          commitMessage,
          filesCount: pushedFiles.length,
          changedFilesCount: 0,
          appliedFiles: [],
          skippedFiles,
          message: 'المستودع متطابق بالفعل مع ملفات المنصة الحالية — لا توجد تعديلات جديدة للرفع.',
          status,
        });
        return;
      }

      updateOperationProgress(progressId, {
        operation: 'push',
        stage: 'committing',
        percent: 84,
        message: `جارٍ إنشاء الالتزام للفروقات (${changedLines.length} ملف)...`,
        completedFiles: changedLines.length,
        totalFiles: changedLines.length,
      });
      const commitRes = spawnSync(
        'git',
        ['-C', stageDir, 'commit', '-m', commitMessage],
        { encoding: 'utf8', shell: false, env }
      );
      if (commitRes.status !== 0) {
        throw new Error(
          redactGitSecret(
            commitRes.stderr || 'تعذر إنشاء التزام Git محلي قبل الرفع.',
            token
          )
        );
      }

      const pushRes = await runGitAsync(
        ['-C', stageDir, 'push', '-u', 'origin', `HEAD:refs/heads/${syncCfg.branch}`],
        { timeout: 45000, env }
      );
      let finalPushRes = pushRes;
      updateOperationProgress(progressId, {
        operation: 'push',
        stage: 'uploading',
        percent: 92,
        message: `جارٍ رفع ${changedLines.length} ملف إلى GitHub...`,
        completedFiles: changedLines.length,
        totalFiles: changedLines.length,
      });
      const pushError = `${pushRes.stderr || ''}\n${pushRes.stdout || ''}`;
      if (
        pushRes.status !== 0 &&
        /fetch first|non-fast-forward|rejected/i.test(pushError)
      ) {
        const remoteBranchRef = `refs/heads/${syncCfg.branch}`;
        const trackingBranchRef = `refs/remotes/origin/${syncCfg.branch}`;
        const fetchRes = await runGitAsync(
          [
            '-C',
            stageDir,
            'fetch',
            '--deepen=10',
            'origin',
            `+${remoteBranchRef}:${trackingBranchRef}`,
          ],
          { timeout: 90000, env }
        );
        if (fetchRes.status !== 0) {
          throw new Error(
            redactGitSecret(fetchRes.stderr || 'تعذر جلب آخر تحديثات المستودع.', token)
          );
        }

        const mergeRes = await runGitAsync(
          ['-C', stageDir, 'merge', '--no-edit', 'FETCH_HEAD'],
          { timeout: 45000, env }
        );
        if (mergeRes.status !== 0) {
          throw new Error(
            `تقدّم المستودع بالتزامن مع الرفع وتعذر الدمج تلقائياً. اسحب آخر التحديثات وحل التعارضات ثم أعد الرفع. ${redactGitSecret(mergeRes.stderr || '', token)}`
          );
        }

        finalPushRes = await runGitAsync(
          ['-C', stageDir, 'push', '-u', 'origin', `HEAD:refs/heads/${syncCfg.branch}`],
          { timeout: 45000, env }
        );
      }
      if (finalPushRes.status !== 0) {
        throw new Error(
          redactGitSecret(
            finalPushRes.stderr ||
              'فشل رفع التحديثات إلى المستودع على GitHub — تأكد من صلاحية GITHUB_TOKEN على المستودع.',
            token
          )
        );
      }

      const newShaRes = await runGitAsync(['-C', stageDir, 'rev-parse', 'HEAD'], { env });
      const pushedSha = newShaRes.status === 0 ? (newShaRes.stdout || '').trim() : '';

      const appliedFiles = changedLines.slice(0, 80).map((rawLine) => {
        const code = rawLine.slice(0, 2).trim();
        const rest = rawLine.slice(3).trim();
        const filename = code.startsWith('R') && rest.includes(' -> ')
          ? rest.split(' -> ').pop()!.trim()
          : rest.replace(/^"|"$/g, '');
        const status = code.startsWith('D')
          ? 'removed'
          : code.startsWith('A') || code === '??'
          ? 'added'
          : code.startsWith('R')
          ? 'renamed'
          : 'modified';
        return { filename, status };
      });

      const summaryMsg = `رفع ${changedLines.length} ملف إلى ${parsedRepo.owner}/${parsedRepo.repo} (${pushedSha.slice(0, 7) || syncCfg.branch}): ${commitMessage}`;
      await withDbLock(() => {
        db.config.vscodroidSync = {
          ...syncCfg,
          repoUrl: parsedRepo.gitUrl,
          branch: syncCfg.branch,
          lastPushedSha: pushedSha || syncCfg.lastPushedSha,
          lastPushedAt: new Date().toISOString(),
          lastPushSummary: summaryMsg,
          lastPushBy: actor.name,
          lastPulledSha: pushedSha || syncCfg.lastPulledSha,
          updatedAt: new Date().toISOString(),
        };
        appendAudit(
          actor.name,
          actor.role,
          summaryMsg,
          'vscodroid-sync-push',
          'info'
        );
        saveDb();
      });

      const status = await buildStatusPayload();
      updateOperationProgress(progressId, {
        operation: 'push',
        stage: 'complete',
        percent: 100,
        message: `اكتمل رفع ${changedLines.length} ملف إلى GitHub.`,
        completedFiles: changedLines.length,
        totalFiles: changedLines.length,
        done: true,
      });
      res.json({
        ok: true,
        mode: 'push',
        upToDate: false,
        pushedSha,
        commitMessage,
        filesCount: pushedFiles.length,
        changedFilesCount: changedLines.length,
        appliedFiles,
        skippedFiles,
        message: `تم رفع ${changedLines.length} ملف بنجاح إلى المستودع (${pushedSha.slice(0, 7) || syncCfg.branch}).`,
        status,
      });
    } catch (err) {
      const safeMsg = redactGitSecret(
        err instanceof Error ? err.message : 'تعذر رفع التحديثات للمستودع حالياً.',
        token
      );
      const currentProgress = progressId ? operationProgress.get(progressId) : undefined;
      updateOperationProgress(progressId, {
        operation: 'push',
        stage: 'failed',
        percent: currentProgress?.percent ?? 0,
        message: 'تعذر إكمال الرفع؛ لم يتم اعتماد التغييرات على المستودع.',
        completedFiles: currentProgress?.completedFiles ?? 0,
        totalFiles: currentProgress?.totalFiles ?? 0,
        done: true,
        failed: true,
      });
      res.status(502).json({
        ok: false,
        error: safeMsg,
      });
    } finally {
      fs.rmSync(stageDir, { recursive: true, force: true });
    }
  });

  app.get('/api/admin/vscodroid/script', (req, res) => {
    const actor = requireAdminSyncActor(requireActiveActor, req, res);
    if (!actor) return;

    const syncCfg = getEffectiveSyncConfig(db);
    const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
    const host = req.get('x-forwarded-host') || req.get('host') || '';
    const webhookUrl = host ? `${proto}://${host}/api/vscodroid/webhook` : '';
    const scriptBody = buildVsCodroidShellScript({
      repoUrl: syncCfg.repoUrl,
      branch: syncCfg.branch,
      webhookUrl,
    });

    res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="vscodroid-sync-kanz.sh"'
    );
    res.send(scriptBody);
  });

  app.post('/api/vscodroid/webhook', async (req, res) => {
    const secret = String(process.env.VSCODROID_WEBHOOK_SECRET || '').trim();
    if (!secret) {
      res.status(503).json({
        error:
          'خدمة Webhook لـ VsCodroid غير مفعلة حتى يتم تعيين VSCODROID_WEBHOOK_SECRET على الخادم.',
      });
      return;
    }

    const headerSecret = String(req.get('x-vscodroid-secret') || '').trim();
    const hubSig = String(req.get('x-hub-signature-256') || '').trim();
    const rawBodyStr = JSON.stringify(req.body || {});
    const expectedHmac =
      'sha256=' +
      crypto.createHmac('sha256', secret).update(rawBodyStr, 'utf8').digest('hex');

    const authorized =
      (headerSecret && timingSafeCompareStr(headerSecret, secret)) ||
      (hubSig && timingSafeCompareStr(hubSig, expectedHmac));

    if (!authorized) {
      res.status(401).json({ error: 'بيانات تحقق Webhook غير صالحة.' });
      return;
    }

    const body = (req.body || {}) as {
      after?: string;
      sha?: string;
      message?: string;
      head_commit?: { id?: string; message?: string };
    };
    const nextSha = String(
      body.head_commit?.id || body.after || body.sha || ''
    ).slice(0, 64);
    const nextMsg = String(
      body.head_commit?.message || body.message || 'تحديث جديد وارد من VsCodroid'
    ).slice(0, 160);

    await withDbLock(() => {
      const current = getEffectiveSyncConfig(db);
      db.config.vscodroidSync = {
        ...current,
        lastWebhookAt: new Date().toISOString(),
        lastWebhookSha: nextSha || current.lastWebhookSha,
        lastWebhookMessage: nextMsg,
        updatedAt: new Date().toISOString(),
      };
      appendAudit(
        'VsCodroid Bridge',
        'admin',
        `إشعار تحديث وارد من VsCodroid: ${nextMsg}`,
        'vscodroid-sync',
        'info'
      );
      saveDb();
    });

    if (dispatchNotification) {
      const adminIds = db.users
        .filter((u) => u.role === 'admin' || hasPermission(u, 'admin_dashboard'))
        .map((u) => u.id);
      if (adminIds.length > 0) {
        dispatchNotification({
          userIds: adminIds,
          eventType: 'system_alert',
          title: 'تحديث جديد من VsCodroid',
          body: `${nextMsg} — افتح لوحة التحكم لسحب التحديث.`,
          section: 'admin',
        });
      }
    }

    res.json({ ok: true, receivedAt: new Date().toISOString() });
  });
}
