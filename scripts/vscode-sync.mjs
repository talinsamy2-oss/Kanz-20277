import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_REMOTE_URL = 'https://github.com/talinsamy2-oss/Kanz-202.git';
export const DEFAULT_BRANCH = 'main';

const BLOCKED_PATH_PREFIXES = [
  'data/',
  'dist/',
  'dev-dist/',
  '.build-check/',
  'node_modules/',
  '.aistudio/',
  '.gmp_cache/',
  '.playwright-cli/',
];

const BLOCKED_EXACT_PATHS = new Set([
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
]);

const SENSITIVE_PATTERNS = [
  new RegExp('abraheemz' + '245222', 'i'),
  /scrypt\$[a-f0-9]+\$[a-f0-9]+/i,
  /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /AIzaSy[0-9A-Za-z_-]{33}/,
  /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
];

export function loadLocalDotEnv(cwd = process.cwd()) {
  const envPath = path.join(cwd, '.env');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

export function isBlockedSyncPath(rawPath) {
  const normalized = String(rawPath || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '');
  if (!normalized) return true;
  const baseName = path.posix.basename(normalized);
  if (
    BLOCKED_EXACT_PATHS.has(normalized) ||
    BLOCKED_EXACT_PATHS.has(baseName) ||
    normalized.startsWith('.env.') ||
    baseName.startsWith('.env.')
  ) {
    return normalized !== '.env.example' && baseName !== '.env.example';
  }
  return BLOCKED_PATH_PREFIXES.some(
    (prefix) => normalized === prefix.slice(0, -1) || normalized.startsWith(prefix)
  );
}

export function collectSyncFiles(cwd, rawPath) {
  const normalized = String(rawPath || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '');
  if (!normalized || isBlockedSyncPath(normalized)) return [];

  const root = path.resolve(cwd);
  const absolutePath = path.resolve(root, normalized);
  if (absolutePath !== root && !absolutePath.startsWith(`${root}${path.sep}`)) {
    return [];
  }

  let stats;
  try {
    stats = fs.lstatSync(absolutePath);
  } catch {
    return [];
  }
  if (stats.isSymbolicLink()) return [];
  if (stats.isFile()) {
    return [path.relative(root, absolutePath).split(path.sep).join('/')];
  }
  if (!stats.isDirectory()) return [];

  const files = [];
  for (const entry of fs.readdirSync(absolutePath, { withFileTypes: true })) {
    const childPath = path.posix.join(normalized, entry.name);
    if (entry.isSymbolicLink() || isBlockedSyncPath(childPath)) continue;
    files.push(...collectSyncFiles(cwd, childPath));
  }
  return files;
}

export function detectSensitiveContent(text) {
  const input = String(text || '');
  for (const regex of SENSITIVE_PATTERNS) {
    if (regex.test(input)) {
      return regex.source;
    }
  }
  return null;
}

export function sanitizeCommitMessage(raw) {
  const cleaned = String(raw || '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 140);
  return cleaned || `sync: update from workspace (${new Date().toISOString().slice(0, 16)})`;
}

export function buildGitRemoteUrl(rawRemote) {
  const value = String(rawRemote || DEFAULT_REMOTE_URL).trim();
  if (!value) return DEFAULT_REMOTE_URL;
  return value;
}

export function parseSyncCliArgs(argv) {
  const args = Array.isArray(argv) ? argv : [];
  const command = (args[0] && !args[0].startsWith('-') ? args[0] : 'status').toLowerCase();
  let remote = process.env.KANZ_GIT_REMOTE || DEFAULT_REMOTE_URL;
  let branch = process.env.KANZ_GIT_BRANCH || DEFAULT_BRANCH;
  let message = '';
  let verify = false;
  let strict = false;

  for (let i = 1; i < args.length; i += 1) {
    const arg = args[i];
    if ((arg === '--remote' || arg === '-r') && args[i + 1]) {
      remote = args[++i];
    } else if ((arg === '--branch' || arg === '-b') && args[i + 1]) {
      branch = args[++i];
    } else if ((arg === '--message' || arg === '-m') && args[i + 1]) {
      message = args[++i];
    } else if (arg === '--verify') {
      verify = true;
    } else if (arg === '--strict') {
      strict = true;
    }
  }

  return {
    command,
    remote: buildGitRemoteUrl(remote),
    branch: branch.trim() || DEFAULT_BRANCH,
    message: sanitizeCommitMessage(message),
    verify,
    strict,
  };
}

function redactSecrets(text) {
  let out = String(text || '');
  const token = String(process.env.GITHUB_TOKEN || '').trim();
  if (token) {
    out = out.split(token).join('***');
  }
  return out;
}

function runGit(args, cwd, allowFail = false) {
  const res = spawnSync('git', ['-c', `safe.directory=${cwd}`, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (res.status !== 0 && !allowFail) {
    const msg = redactSecrets(res.stderr || res.stdout || `git ${args.join(' ')} failed`).trim();
    throw new Error(msg);
  }
  return {
    status: res.status ?? 1,
    stdout: redactSecrets(res.stdout || '').trimEnd(),
    stderr: redactSecrets(res.stderr || '').trim(),
  };
}

function ensureGitRepoAndRemote(cwd, remoteUrl, branch) {
  const gitDir = path.join(cwd, '.git');
  if (!fs.existsSync(gitDir)) {
    runGit(['init', '-b', branch], cwd);
  }
  const existing = runGit(['remote', 'get-url', 'origin'], cwd, true);
  if (existing.status !== 0) {
    runGit(['remote', 'add', 'origin', remoteUrl], cwd);
  } else if (existing.stdout !== remoteUrl) {
    runGit(['remote', 'set-url', 'origin', remoteUrl], cwd);
  }
}

function resolveAuthenticatedRemote(opts) {
  const token = String(process.env.GITHUB_TOKEN || '').trim();
  if (token && opts.remote.startsWith('https://')) {
    return opts.remote.replace('https://', `https://x-access-token:${token}@`);
  }
  return 'origin';
}

function getRepoStatusSummary(cwd, opts) {
  const target = resolveAuthenticatedRemote(opts);
  const fetchRes = runGit(['fetch', target, opts.branch], cwd, true);
  if (fetchRes.status === 0 && target !== 'origin') {
    runGit(['update-ref', `refs/remotes/origin/${opts.branch}`, 'FETCH_HEAD'], cwd, true);
  }
  const fetchOk = fetchRes.status === 0;
  const porcelain = runGit(['-c', 'core.quotepath=false', 'status', '--porcelain'], cwd, true).stdout;
  const localChanges = porcelain ? porcelain.split('\n').filter(Boolean) : [];
  const headCheck = runGit(['rev-parse', '--verify', 'HEAD'], cwd, true);
  let incoming = [];
  let outgoing = [];
  if (fetchOk && headCheck.status === 0) {
    const inLog = runGit(['log', '--oneline', `HEAD..origin/${opts.branch}`], cwd, true).stdout;
    const outLog = runGit(['log', '--oneline', `origin/${opts.branch}..HEAD`], cwd, true).stdout;
    incoming = inLog ? inLog.split('\n').filter(Boolean) : [];
    outgoing = outLog ? outLog.split('\n').filter(Boolean) : [];
  }
  return { fetchOk, fetchError: fetchRes.stderr, localChanges, incoming, outgoing };
}

function runCommandOrThrow(cmd, args, cwd) {
  execFileSync(cmd, args, { cwd, stdio: 'inherit' });
}

function handleStatus(cwd, opts) {
  ensureGitRepoAndRemote(cwd, opts.remote, opts.branch);
  const summary = getRepoStatusSummary(cwd, opts);
  console.log(`=== Kanz VS Code Sync (${opts.remote} [${opts.branch}]) ===`);
  console.log(`Fetch status : ${summary.fetchOk ? 'connected' : `unreachable (${summary.fetchError})`}`);
  console.log(`Incoming     : ${summary.incoming.length} commit(s)`);
  for (const line of summary.incoming) console.log(`  <- ${line}`);
  console.log(`Outgoing     : ${summary.outgoing.length} commit(s)`);
  for (const line of summary.outgoing) console.log(`  -> ${line}`);
  console.log(`Local changes: ${summary.localChanges.length} file(s)`);
  for (const line of summary.localChanges.slice(0, 30)) console.log(`  * ${line}`);
}

function handlePull(cwd, opts) {
  ensureGitRepoAndRemote(cwd, opts.remote, opts.branch);
  const summary = getRepoStatusSummary(cwd, opts);
  if (!summary.fetchOk) {
    throw new Error(`تعذر الاتصال بالمستودع (${opts.remote}): ${summary.fetchError}`);
  }

  const headCheck = runGit(['rev-parse', '--verify', 'HEAD'], cwd, true);
  if (headCheck.status !== 0) {
    runGit(['reset', '--mixed', `origin/${opts.branch}`], cwd);
    console.log(`Linked workspace baseline to origin/${opts.branch}.`);
    return;
  }

  let stashed = false;
  if (summary.localChanges.length > 0) {
    if (opts.strict) {
      throw new Error('توجد تعديلات محلية غير محفوظة. أزل --strict أو احفظ التعديلات أولاً.');
    }
    runGit(['stash', 'push', '--include-untracked', '-m', 'kanz-auto-sync-stash'], cwd);
    stashed = true;
  }

  try {
    const mergeRes = runGit(['merge', '--no-edit', `origin/${opts.branch}`], cwd, true);
    if (mergeRes.status !== 0) {
      if ((mergeRes.stderr || '').includes('refusing to merge unrelated histories')) {
        runGit(['merge', '--no-edit', '--allow-unrelated-histories', `origin/${opts.branch}`], cwd);
      } else {
        throw new Error(mergeRes.stderr || mergeRes.stdout || 'git merge failed');
      }
    }
    console.log(`Successfully pulled updates from origin/${opts.branch}.`);
  } finally {
    if (stashed) {
      const popRes = runGit(['stash', 'pop'], cwd, true);
      if (popRes.status !== 0) {
        console.warn('تنبيه: تعارض تلقائي أثناء استعادة التعديلات المحلية (git stash pop). راجع الملفات المتعارضة في VS Code.');
      }
    }
  }

  if (opts.verify) {
    runCommandOrThrow('npm', ['run', 'lint'], cwd);
  }
}

function resolvePushTarget(opts) {
  return resolveAuthenticatedRemote(opts);
}

function handlePush(cwd, opts) {
  ensureGitRepoAndRemote(cwd, opts.remote, opts.branch);
  const statusOut = runGit(['-c', 'core.quotepath=false', 'status', '--porcelain'], cwd).stdout;
  const lines = statusOut ? statusOut.split('\n').filter(Boolean) : [];
  const filesToStage = [];
  const stagedSet = new Set();

  for (const line of lines) {
    const rawFile = line.slice(3).trim().replace(/^"|"$/g, '');
    const targetPath = rawFile.includes(' -> ') ? rawFile.split(' -> ').pop().trim() : rawFile;
    for (const targetFile of collectSyncFiles(cwd, targetPath)) {
      if (stagedSet.has(targetFile)) continue;
      const ignored = runGit(['check-ignore', '-q', '--', targetFile], cwd, true);
      if (ignored.status === 0) continue;
      const content = fs.readFileSync(path.join(cwd, targetFile), 'utf8');
      const leak = detectSensitiveContent(content);
      if (leak) {
        throw new Error(`Security block: sensitive pattern (${leak}) found in ${targetFile}`);
      }
      stagedSet.add(targetFile);
      filesToStage.push(targetFile);
    }
  }

  if (filesToStage.length > 0) {
    for (const file of filesToStage) {
      runGit(['add', '--', file], cwd);
    }
    runGit(['commit', '-m', opts.message], cwd);
  }

  const pushTarget = resolvePushTarget(opts);
  runGit(['push', '-u', pushTarget, opts.branch], cwd);
  console.log(`Pushed local updates to ${opts.remote} [${opts.branch}].`);
}

function handleDiff(cwd, opts) {
  ensureGitRepoAndRemote(cwd, opts.remote, opts.branch);
  const target = resolveAuthenticatedRemote(opts);
  const fetchRes = runGit(['fetch', target, opts.branch], cwd, true);
  if (fetchRes.status === 0 && target !== 'origin') {
    runGit(['update-ref', `refs/remotes/origin/${opts.branch}`, 'FETCH_HEAD'], cwd, true);
  }
  const stat = runGit(['diff', '--stat', `origin/${opts.branch}`], cwd, true);
  console.log(stat.stdout || `Workspace matches origin/${opts.branch} (clean).`);
}

function handlePack(cwd, opts) {
  ensureGitRepoAndRemote(cwd, opts.remote, opts.branch);
  const target = resolveAuthenticatedRemote(opts);
  const fetchRes = runGit(['fetch', target, opts.branch], cwd, true);
  if (fetchRes.status === 0 && target !== 'origin') {
    runGit(['update-ref', `refs/remotes/origin/${opts.branch}`, 'FETCH_HEAD'], cwd, true);
  }
  const diffRes = runGit(['diff', `origin/${opts.branch}`], cwd, true);
  const outFile = path.join(cwd, `kanz-updates-${new Date().toISOString().slice(0, 10)}.patch`);
  fs.writeFileSync(outFile, diffRes.stdout + '\n', 'utf8');
  console.log(`Exported patch file: ${path.basename(outFile)} (${diffRes.stdout.length} bytes)`);
}

export function runCli(argv = process.argv.slice(2), cwd = process.cwd()) {
  loadLocalDotEnv(cwd);
  const opts = parseSyncCliArgs(argv);
  if (opts.command === 'status') return handleStatus(cwd, opts);
  if (opts.command === 'pull') return handlePull(cwd, opts);
  if (opts.command === 'push') return handlePush(cwd, opts);
  if (opts.command === 'diff') return handleDiff(cwd, opts);
  if (opts.command === 'pack') return handlePack(cwd, opts);
  throw new Error(`أمر غير معروف: ${opts.command}. الأوامر المتاحة: status | pull | push | diff | pack`);
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile)) {
  try {
    runCli();
  } catch (err) {
    console.error(`[vscode-sync] ${redactSecrets(err instanceof Error ? err.message : String(err))}`);
    process.exit(1);
  }
}
