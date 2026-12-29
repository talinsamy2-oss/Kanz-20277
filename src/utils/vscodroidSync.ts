export const DEFAULT_VSCODROID_REPO =
  'https://github.com/talinsamy2-oss/Kanz-202.git';
export const DEFAULT_VSCODROID_BRANCH = 'main';

export interface ParsedGitHubRepo {
  ok: true;
  owner: string;
  repo: string;
  cleanUrl: string;
  gitUrl: string;
  webUrl: string;
}

export interface ParsedGitHubRepoError {
  ok: false;
  error: string;
}

const GITHUB_URL_REGEX =
  /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)\/([A-Za-z0-9._-]{1,100})(\.git)?\/?$/i;

const BRANCH_REGEX = /^[A-Za-z0-9._/-]{1,80}$/;

const BLOCKED_PATH_PREFIXES = [
  'data/',
  'dist/',
  'dev-dist/',
  'node_modules/',
  '.git/',
  '.aistudio/',
  '.gmp_cache/',
  '.playwright-cli/',
];

const BLOCKED_EXACT_PATHS = new Set([
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
  '.git',
]);

const SENSITIVE_TEXT_PATTERNS = [
  new RegExp('abraheemz' + '245222', 'i'),
  /scrypt\$[a-f0-9]+\$[a-f0-9]+/i,
  /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /AIzaSy[0-9A-Za-z_-]{33}/,
  /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
];

export function normalizeRepoInput(rawInput: string): string {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return '';
  if (
    !trimmed.includes('://') &&
    /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9._-]{1,100}(\.git)?$/i.test(
      trimmed
    )
  ) {
    const clean = trimmed.replace(/\.git$/i, '');
    return `https://github.com/${clean}.git`;
  }
  return trimmed;
}

export function parseGitHubRepoUrl(
  rawUrl: string
): ParsedGitHubRepo | ParsedGitHubRepoError {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'يرجى إدخال رابط مستودع GitHub.' };
  }
  const match = trimmed.match(GITHUB_URL_REGEX);
  if (!match) {
    return {
      ok: false,
      error:
        'يسمح فقط بروابط مستودعات GitHub الآمنة بصيغة https://github.com/owner/repo.git',
    };
  }
  const owner = match[1];
  const rawRepo = match[2].replace(/\.git$/i, '');
  if (!rawRepo || rawRepo === '.' || rawRepo === '..' || rawRepo.includes('..')) {
    return { ok: false, error: 'اسم المستودع غير صالح.' };
  }
  const webUrl = `https://github.com/${owner}/${rawRepo}`;
  const gitUrl = `${webUrl}.git`;
  return {
    ok: true,
    owner,
    repo: rawRepo,
    cleanUrl: gitUrl,
    gitUrl,
    webUrl,
  };
}

export function sanitizeBranchName(rawBranch: string): string {
  const cleaned = String(rawBranch || DEFAULT_VSCODROID_BRANCH).trim();
  if (
    !cleaned ||
    !BRANCH_REGEX.test(cleaned) ||
    cleaned.includes('..') ||
    cleaned.startsWith('-') ||
    cleaned.startsWith('/') ||
    cleaned.endsWith('/')
  ) {
    return DEFAULT_VSCODROID_BRANCH;
  }
  return cleaned;
}

export function isSafeWorkspaceSyncPath(rawPath: string): boolean {
  const normalized = String(rawPath || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '');
  if (!normalized || normalized.startsWith('/') || normalized.includes('\0')) {
    return false;
  }
  const segments = normalized.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..')) {
    return false;
  }
  if (BLOCKED_EXACT_PATHS.has(normalized) || normalized.startsWith('.env.')) {
    return normalized === '.env.example';
  }
  return !BLOCKED_PATH_PREFIXES.some(
    (prefix) => normalized === prefix.slice(0, -1) || normalized.startsWith(prefix)
  );
}

export function detectSensitiveSyncText(content: string): string | null {
  const input = String(content || '');
  for (const regex of SENSITIVE_TEXT_PATTERNS) {
    if (regex.test(input)) {
      return regex.source;
    }
  }
  return null;
}

export interface WorkspaceFileFingerprint {
  filename: string;
  blobSha: string;
}

export interface WorkspaceFileDifference {
  filename: string;
  status: 'added' | 'modified' | 'remote_only';
}

export function compareWorkspaceFileFingerprints(
  localFiles: WorkspaceFileFingerprint[],
  remoteFiles: WorkspaceFileFingerprint[]
): WorkspaceFileDifference[] {
  const localByPath = new Map(localFiles.map((file) => [file.filename, file.blobSha]));
  const remoteByPath = new Map(remoteFiles.map((file) => [file.filename, file.blobSha]));
  const differences: WorkspaceFileDifference[] = [];

  for (const [filename, blobSha] of localByPath) {
    const remoteSha = remoteByPath.get(filename);
    if (!remoteSha) {
      differences.push({ filename, status: 'added' });
    } else if (remoteSha !== blobSha) {
      differences.push({ filename, status: 'modified' });
    }
  }

  for (const filename of remoteByPath.keys()) {
    if (!localByPath.has(filename)) {
      differences.push({ filename, status: 'remote_only' });
    }
  }

  return differences.sort((a, b) => a.filename.localeCompare(b.filename));
}

export function buildVsCodroidQuickCommand(
  repoUrl = DEFAULT_VSCODROID_REPO,
  branch = DEFAULT_VSCODROID_BRANCH
): string {
  const parsed = parseGitHubRepoUrl(repoUrl);
  const safeGitUrl = parsed.ok ? parsed.gitUrl : DEFAULT_VSCODROID_REPO;
  const safeBranch = sanitizeBranchName(branch);
  return `git remote set-url origin ${safeGitUrl} && git add -A && git commit -m "update from vscodroid" && git push -u origin ${safeBranch}`;
}

export function buildVsCodroidShellScript(params: {
  repoUrl?: string;
  branch?: string;
  webhookUrl?: string;
}): string {
  const parsed = parseGitHubRepoUrl(params.repoUrl || DEFAULT_VSCODROID_REPO);
  const safeGitUrl = parsed.ok ? parsed.gitUrl : DEFAULT_VSCODROID_REPO;
  const safeBranch = sanitizeBranchName(params.branch || DEFAULT_VSCODROID_BRANCH);
  const safeWebhook =
    typeof params.webhookUrl === 'string' && /^https?:\/\//i.test(params.webhookUrl.trim())
      ? params.webhookUrl.trim()
      : '';

  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '',
    `REMOTE_URL="${safeGitUrl}"`,
    `BRANCH="${safeBranch}"`,
    'MSG="${1:-sync: update from VsCodroid}"',
    '',
    'if [ ! -d ".git" ]; then',
    '  git init -b "$BRANCH"',
    'fi',
    '',
    'if git remote get-url origin >/dev/null 2>&1; then',
    '  git remote set-url origin "$REMOTE_URL"',
    'else',
    '  git remote add origin "$REMOTE_URL"',
    'fi',
    '',
    'if [ -n "${GITHUB_TOKEN:-}" ]; then',
    '  AUTH_URL="${REMOTE_URL/https:\\/\\//https:\\/\\/x-access-token:${GITHUB_TOKEN}@}"',
    '  git remote set-url origin "$AUTH_URL"',
    '  trap "git remote set-url origin \\"$REMOTE_URL\\"" EXIT',
    'fi',
    '',
    'git add -A -- . ":(exclude).env" ":(exclude).env.*" ":(exclude)data/" ":(exclude)dist/" ":(exclude)node_modules/"',
    'if ! git diff --cached --quiet; then',
    '  git commit -m "$MSG"',
    'fi',
    '',
    'git push -u origin "$BRANCH"',
    'echo "✓ تم رفع التحديثات من VsCodroid بنجاح إلى $REMOTE_URL ($BRANCH)"',
    ...(safeWebhook
      ? [
          '',
          '# Optional: notify Kanz Control Panel if VSCODROID_WEBHOOK_SECRET is configured',
          'if [ -n "${VSCODROID_WEBHOOK_SECRET:-}" ]; then',
          `  curl -fsSL -X POST "${safeWebhook}" -H "Content-Type: application/json" -H "x-vscodroid-secret: \${VSCODROID_WEBHOOK_SECRET}" -d "{\\"source\\":\\"vscodroid\\",\\"branch\\":\\"\${BRANCH}\\",\\"message\\":\\"\${MSG}\\"}" >/dev/null || true`,
          'fi',
        ]
      : []),
    '',
  ].join('\n');
}

export function sanitizeCommitMessage(rawMessage?: string): string {
  const cleaned = String(rawMessage || '')
    .replace(/[\r\n\0\x01-\x1F\x7F]+/g, ' ')
    .trim()
    .slice(0, 140);
  return cleaned || 'sync: push platform updates from Kanz Al-Yemen';
}

export function redactGitSecret(text: string, secret?: string): string {
  let out = String(text || '');
  const trimmedSecret = String(secret || '').trim();
  if (trimmedSecret) {
    out = out.split(trimmedSecret).join('***');
    out = out.split(encodeURIComponent(trimmedSecret)).join('***');
  }
  out = out.replace(/x-access-token:[^@\s]+@/gi, 'x-access-token:***@');
  out = out.replace(/\b(gh[pousr]_[A-Za-z0-9_]{10,}|github_pat_[A-Za-z0-9_]{10,})\b/g, '***');
  return out;
}

