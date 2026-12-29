import React, { useCallback, useEffect, useState } from 'react';
import { getAuthBearerHeaders } from '../../services/localAppStorage';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FlaskConical,
  FolderArchive,
  GitBranch,
  GitCommitHorizontal,
  Link2,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Terminal,
  Webhook,
} from 'lucide-react';
import { normalizeRepoInput } from '../../utils/vscodroidSync';
import type { PlatformUser } from '../../types/platform';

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

interface VsCodroidStatusResponse {
  ok: boolean;
  error?: string;
  repoUrl: string;
  webUrl?: string;
  owner?: string;
  repo?: string;
  branch: string;
  hasServerToken?: boolean;
  webhookConfigured?: boolean;
  lastPulledSha?: string | null;
  lastPulledAt?: string | null;
  lastPullSummary?: string;
  lastPullBy?: string;
  lastPushedSha?: string | null;
  lastPushedAt?: string | null;
  lastPushSummary?: string;
  lastPushBy?: string;
  lastWebhookAt?: string | null;
  lastWebhookSha?: string | null;
  lastWebhookMessage?: string;
  remoteReachable?: boolean;
  remoteError?: string;
  remoteLatestSha?: string | null;
  remoteLatestCommit?: GitHubCommitSummary | null;
  recentCommits?: GitHubCommitSummary[];
  pendingCommitsCount?: number;
  pendingFiles?: GitHubFileChange[];
  updatesAvailable?: boolean;
  localGit?: {
    hasGit: boolean;
    headSha: string;
    localModifiedCount: number;
  };
  quickCommand?: string;
}

interface PullResultSummary {
  ok: boolean;
  mode?: 'pull' | 'baseline' | 'push';
  upToDate?: boolean;
  pulledSha?: string;
  pushedSha?: string;
  changedFilesCount?: number;
  commitMessage?: string;
  appliedFiles?: Array<{ filename: string; status: string }>;
  skippedFiles?: Array<{ filename: string; reason: string }>;
  backupFolder?: string | null;
  message: string;
}

interface RepoTestResult {
  ok: boolean;
  reachable: boolean;
  repoUrl: string;
  webUrl?: string;
  owner?: string;
  repo?: string;
  branch: string;
  latencyMs?: number;
  latestCommit?: GitHubCommitSummary | null;
  recentCommitsCount?: number;
  pendingCommitsCount?: number;
  isSameAsSaved?: boolean;
  error?: string;
}

interface WorkspaceDiffResponse {
  ok: boolean;
  repoUrl: string;
  branch: string;
  checkedAt: string;
  localFileCount: number;
  remoteFileCount: number;
  skippedFiles: number;
  remoteSha: string;
  files: GitHubFileChange[];
  counts: { added: number; modified: number; remoteOnly: number };
}

interface SyncOperationProgress {
  id: string;
  operation: 'pull' | 'push';
  stage: string;
  percent: number;
  message: string;
  completedFiles: number;
  totalFiles: number;
  done: boolean;
  failed?: boolean;
}

interface ProgressPollingHandle {
  progressId: string;
  stop: () => void;
}

interface VsCodroidSyncPanelProps {
  currentUser: PlatformUser | null;
  onRefreshAppState?: () => void;
}

const FILE_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  added: { label: 'مضاف', cls: 'bg-[#ECFDF5] text-[#0E7C5B] border-[#A7F3D0]' },
  modified: { label: 'معدل', cls: 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]' },
  removed: { label: 'محذوف', cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]' },
  renamed: { label: 'معاد تسميته', cls: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]' },
  remote_only: { label: 'بعيد فقط · محفوظ', cls: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]' },
};

function formatDateAr(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('ar-YE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export const VsCodroidSyncPanel: React.FC<VsCodroidSyncPanelProps> = ({
  currentUser,
  onRefreshAppState,
}) => {
  const [status, setStatus] = useState<VsCodroidStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [pullBusy, setPullBusy] = useState<'pull' | 'mark_baseline' | 'push' | null>(null);
  const [pushCommitMessage, setPushCommitMessage] = useState(
    'تحديث منصة كنز اليمن'
  );
  const [testingRepo, setTestingRepo] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [downloadingScript, setDownloadingScript] = useState(false);
  const [workspaceDiff, setWorkspaceDiff] = useState<WorkspaceDiffResponse | null>(null);
  const [checkingWorkspaceDiff, setCheckingWorkspaceDiff] = useState(false);
  const [operationProgress, setOperationProgress] = useState<SyncOperationProgress | null>(null);

  const [repoInput, setRepoInput] = useState('');
  const [branchInput, setBranchInput] = useState('main');
  const [githubTokenInput, setGithubTokenInput] = useState('');
  const [testResult, setTestResult] = useState<RepoTestResult | null>(null);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [lastPullReport, setLastPullReport] = useState<PullResultSummary | null>(null);
  const [copiedField, setCopiedField] = useState<'cmd' | 'webhook' | null>(null);

  const getAuthHeaders = (): Record<string, string> => getAuthBearerHeaders();

  const startProgressPolling = (operation: 'pull' | 'push'): ProgressPollingHandle => {
    const progressId =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
    let active = true;
    setOperationProgress({
      id: progressId,
      operation,
      stage: 'starting',
      percent: 2,
      message: operation === 'pull' ? 'جارٍ بدء السحب...' : 'جارٍ بدء الرفع...',
      completedFiles: 0,
      totalFiles: 0,
      done: false,
    });

    const poll = async () => {
      while (active) {
        try {
          const res = await fetch(
            `/api/admin/vscodroid/progress/${encodeURIComponent(progressId)}`,
            { headers: getAuthHeaders(), credentials: 'include' }
          );
          if (res.ok) {
            const data = (await res.json()) as SyncOperationProgress;
            if (active) setOperationProgress(data);
            if (data.done) return;
          }
        } catch {
          // The operation response remains authoritative if progress polling is interrupted.
        }
        await new Promise((resolve) => window.setTimeout(resolve, 450));
      }
    };
    void poll();

    return {
      progressId,
      stop: () => {
        active = false;
      },
    };
  };

  const finishProgress = (handle: ProgressPollingHandle, message: string, failed = false) => {
    handle.stop();
    setOperationProgress((current) =>
      current?.id === handle.progressId
        ? {
            ...current,
            stage: failed ? 'failed' : 'complete',
            percent: failed ? current.percent : 100,
            message,
            done: true,
            failed,
          }
        : current
    );
  };

  const fetchStatus = useCallback(async (isManualCheck = false) => {
    if (isManualCheck) {
      setChecking(true);
    } else {
      setLoading(true);
    }
    try {
      const res = await fetch('/api/admin/vscodroid/status', {
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      const data = (await res.json()) as VsCodroidStatusResponse;
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: data.error || 'تعذر قراءة حالة الربط مع VsCodroid.',
        });
        return;
      }
      setStatus(data);
      setRepoInput((prev) => (prev ? prev : data.repoUrl || ''));
      setBranchInput((prev) => (prev && !isManualCheck ? prev : data.branch || 'main'));
      if (isManualCheck) {
        setFeedback({
          type: data.remoteReachable ? 'success' : 'error',
          message: data.remoteReachable
            ? data.updatesAvailable
              ? `تم فحص المستودع: يوجد ${data.pendingCommitsCount || 1} تحديث وارد جاهز للسحب من VsCodroid.`
              : 'تم فحص المستودع: المنصة متطابقة مع آخر تحديث في VsCodroid.'
            : data.remoteError || 'تعذر الوصول إلى GitHub حالياً.',
        });
      }
    } catch {
      setFeedback({
        type: 'error',
        message: 'تعذر الاتصال بخادم المنصة لفحص تحديثات VsCodroid.',
      });
    } finally {
      setLoading(false);
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void fetchStatus(false);
  }, [fetchStatus]);

  const parseSafeJson = async <T,>(res: Response): Promise<T | null> => {
    const rawText = await res.text().catch(() => '');
    if (!rawText) return null;
    try {
      return JSON.parse(rawText) as T;
    } catch {
      return null;
    }
  };

  const persistPendingTokenIfNeeded = async (): Promise<boolean> => {
    const pendingToken = githubTokenInput.trim();
    if (!pendingToken) return true;
    const targetRepo = normalizeRepoInput(repoInput || status?.repoUrl || '');
    const targetBranch = (branchInput || status?.branch || 'main').trim() || 'main';
    const res = await fetch('/api/admin/vscodroid/config', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
      },
      credentials: 'include',
      body: JSON.stringify({
        repoUrl: targetRepo,
        branch: targetBranch,
        githubToken: pendingToken,
      }),
    });
    const data = await parseSafeJson<VsCodroidStatusResponse & { error?: string }>(res);
    if (!res.ok) {
      setFeedback({
        type: 'error',
        message: data?.error || 'تعذر حفظ توكن GitHub قبل تنفيذ العملية.',
      });
      return false;
    }
    if (data) setStatus(data);
    setGithubTokenInput('');
    return true;
  };

  const focusTokenField = () => {
    if (typeof document !== 'undefined') {
      const el = document.getElementById('vscodroid-github-token') as HTMLInputElement | null;
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => el?.focus(), 200);
    }
  };

  const handlePullAction = async (action: 'pull' | 'mark_baseline') => {
    setPullBusy(action);
    setFeedback(null);
    let progressHandle: ProgressPollingHandle | null = null;
    try {
      const tokenOk = await persistPendingTokenIfNeeded();
      if (!tokenOk) return;
      progressHandle = startProgressPolling('pull');
      const res = await fetch('/api/admin/vscodroid/pull', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        credentials: 'include',
        body: JSON.stringify({ action, progressId: progressHandle.progressId }),
      });
      const data = await parseSafeJson<
        PullResultSummary & {
          error?: string;
          status?: VsCodroidStatusResponse;
        }
      >(res);
      if (!res.ok || !data) {
        const errMsg =
          data?.error ||
          (res.status === 502 || res.status === 504
            ? 'انتهت مهلة الاتصال أثناء تنزيل التحديثات من المستودع — أعد المحاولة.'
            : 'تعذر تنفيذ عملية المزامنة مع VsCodroid.');
        setFeedback({
          type: 'error',
          message: errMsg,
        });
        finishProgress(progressHandle, errMsg, true);
        if (errMsg.includes('GITHUB_TOKEN') || errMsg.includes('403')) {
          focusTokenField();
        }
        return;
      }
      if (data.status) {
        setStatus(data.status);
      }
      setLastPullReport(data);
      setFeedback({
        type: 'success',
        message: data.message,
      });
      finishProgress(progressHandle, data.message);
      if (action === 'pull') setWorkspaceDiff(null);
    } catch {
      if (progressHandle) {
        finishProgress(progressHandle, 'انقطع الاتصال أثناء السحب.', true);
      }
      setFeedback({
        type: 'error',
        message: 'حدث خطأ في الشبكة أثناء سحب التحديثات من VsCodroid.',
      });
    } finally {
      progressHandle?.stop();
      setPullBusy(null);
    }
  };

  const handlePushToRepo = async () => {
    setPullBusy('push');
    setFeedback(null);
    let progressHandle: ProgressPollingHandle | null = null;
    try {
      const tokenOk = await persistPendingTokenIfNeeded();
      if (!tokenOk) return;
      progressHandle = startProgressPolling('push');
      const res = await fetch('/api/admin/vscodroid/push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        credentials: 'include',
        body: JSON.stringify({
          commitMessage:
            pushCommitMessage.trim() || 'تحديث منصة كنز اليمن',
          progressId: progressHandle.progressId,
        }),
      });
      const data = await parseSafeJson<
        PullResultSummary & {
          error?: string;
          requiresToken?: boolean;
          status?: VsCodroidStatusResponse;
        }
      >(res);
      if (!res.ok || !data) {
        const errorMessage =
          data?.error ||
          (res.status === 502 || res.status === 504
            ? 'انتهت مهلة الاتصال أثناء رفع التحديثات إلى المستودع — أعد المحاولة.'
            : 'تعذر رفع التحديثات إلى المستودع حالياً.');
        setFeedback({
          type: 'error',
          message: errorMessage,
        });
        finishProgress(progressHandle, errorMessage, true);
        if (data?.requiresToken || data?.error?.includes('GITHUB_TOKEN')) {
          focusTokenField();
        }
        return;
      }
      if (data.status) {
        setStatus(data.status);
      }
      setLastPullReport(data);
      setFeedback({
        type: 'success',
        message: data.message,
      });
      finishProgress(progressHandle, data.message);
      setWorkspaceDiff(null);
    } catch {
      if (progressHandle) {
        finishProgress(progressHandle, 'انقطع الاتصال أثناء الرفع.', true);
      }
      setFeedback({
        type: 'error',
        message: 'حدث خطأ في الشبكة أثناء رفع التحديثات إلى المستودع.',
      });
    } finally {
      progressHandle?.stop();
      setPullBusy(null);
    }
  };

  const handleCheckWorkspaceDiff = async () => {
    setCheckingWorkspaceDiff(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/vscodroid/diff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify({}),
      });
      const data = (await parseSafeJson<WorkspaceDiffResponse & { error?: string }>(res));
      if (!res.ok || !data) {
        setFeedback({
          type: 'error',
          message: data?.error || 'تعذر فحص اختلاف الملفات مع المستودع.',
        });
        return;
      }
      setWorkspaceDiff(data);
      const total = data.files.length;
      setFeedback({
        type: 'success',
        message: total
          ? `اكتمل الفحص: ${data.counts.added} جديد، ${data.counts.modified} معدل، ${data.counts.remoteOnly} موجود في GitHub فقط.`
          : 'اكتمل الفحص: ملفات مساحة العمل مطابقة للملفات الآمنة في GitHub.',
      });
    } catch {
      setFeedback({ type: 'error', message: 'تعذر الاتصال بالخادم لفحص اختلاف الملفات.' });
    } finally {
      setCheckingWorkspaceDiff(false);
    }
  };

  const saveConfigValues = async (nextRepo: string, nextBranch: string) => {
    const cleanedRepo = normalizeRepoInput(nextRepo);
    const cleanedBranch = nextBranch.trim() || 'main';
    if (!cleanedRepo) {
      setFeedback({
        type: 'error',
        message: 'يرجى إدخال رابط المستودع أو اسم المستودع بصيغة owner/repo.',
      });
      return;
    }

    setSavingConfig(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/vscodroid/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        credentials: 'include',
        body: JSON.stringify({
          repoUrl: cleanedRepo,
          branch: cleanedBranch,
          ...(githubTokenInput.trim() ? { githubToken: githubTokenInput.trim() } : {}),
        }),
      });
      const data = (await res.json()) as VsCodroidStatusResponse & { error?: string };
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: data.error || 'تعذر حفظ إعدادات المستودع.',
        });
        return;
      }
      setStatus(data);
      setRepoInput(data.repoUrl || cleanedRepo);
      setBranchInput(data.branch || cleanedBranch);
      setGithubTokenInput('');
      setTestResult(null);
      setFeedback({
        type: 'success',
        message: `تم تغيير وحفظ مستودع VsCodroid إلى ${
          data.owner && data.repo ? `${data.owner}/${data.repo}` : data.repoUrl
        } (${data.branch}) وإعادة فحص التحديثات.`,
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'تعذر الاتصال بالخادم أثناء حفظ الإعدادات.',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveConfigValues(repoInput, branchInput);
  };

  const handleTestRepo = async () => {
    const cleanedRepo = normalizeRepoInput(repoInput);
    const cleanedBranch = branchInput.trim() || 'main';
    if (!cleanedRepo) {
      setTestResult({
        ok: false,
        reachable: false,
        repoUrl: '',
        branch: cleanedBranch,
        error: 'يرجى إدخال رابط المستودع أو بصيغة owner/repo قبل الاختبار.',
      });
      return;
    }

    setTestingRepo(true);
    setFeedback(null);
    setTestResult(null);
    try {
      const res = await fetch('/api/admin/vscodroid/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        credentials: 'include',
        body: JSON.stringify({
          repoUrl: cleanedRepo,
          branch: cleanedBranch,
        }),
      });
      const data = (await res.json()) as RepoTestResult & { error?: string };
      if (!res.ok) {
        const errMsg = data.error || 'بيانات المستودع أو الفرع غير صالحة.';
        setTestResult({
          ok: false,
          reachable: false,
          repoUrl: cleanedRepo,
          branch: cleanedBranch,
          error: errMsg,
        });
        return;
      }
      setTestResult(data);
      if (data.repoUrl) {
        setRepoInput(data.repoUrl);
      }
      if (data.branch) {
        setBranchInput(data.branch);
      }
    } catch {
      const netErr = 'تعذر الاتصال بالخادم أثناء اختبار المستودع.';
      setTestResult({
        ok: false,
        reachable: false,
        repoUrl: cleanedRepo,
        branch: cleanedBranch,
        error: netErr,
      });
    } finally {
      setTestingRepo(false);
    }
  };

  const handleDownloadScript = async () => {
    setDownloadingScript(true);
    try {
      const res = await fetch('/api/admin/vscodroid/script', {
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: 'تعذر تنزيل سكربت الربط حالياً.',
        });
        return;
      }
      const text = await res.text();
      const blob = new Blob([text], { type: 'text/x-shellscript;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'vscodroid-sync-kanz.sh';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback({
        type: 'success',
        message: 'تم تنزيل ملف vscodroid-sync-kanz.sh — شغّله في طرفية VsCodroid لرفع تعديلاتك.',
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'تعذر تنزيل ملف السكربت.',
      });
    } finally {
      setDownloadingScript(false);
    }
  };

  const copyText = async (value: string, field: 'cmd' | 'webhook') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      setFeedback({
        type: 'error',
        message: 'تعذر النسخ التلقائي إلى الحافظة — يمكنك تحديد النص ونسخه يدوياً.',
      });
    }
  };

  const webhookEndpoint =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/vscodroid/webhook`
      : '/api/vscodroid/webhook';

  const latestCommit = status?.remoteLatestCommit;
  const pendingFiles = status?.pendingFiles || [];
  const recentCommits = status?.recentCommits || [];

  return (
    <div className="space-y-4 pb-16" dir="rtl" data-testid="vscodroid-sync-panel">
      {/* Header & Quick Pull Action Card */}
      <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#0E7C5B] flex items-center justify-center shrink-0 mt-0.5">
              <GitBranch className="w-5 h-5" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2 className="text-base sm:text-lg font-extrabold text-[#121619]">
                الربط المباشر مع VsCodroid وسحب التحديثات
              </h2>
              <p className="text-xs text-[#64748B]">
                ارفع تعديلاتك من VsCodroid على الجوال إلى GitHub ثم اسحبها مباشرة إلى المنصة بنسخ احتياطي تلقائي للملفات.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="vscodroid-check-btn"
              onClick={() => void fetchStatus(true)}
              disabled={checking || pullBusy !== null}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-bold border border-[#D1CEC5] bg-white text-[#121619] hover:border-[#0E7C5B] disabled:opacity-60 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? 'جارٍ الفحص...' : 'فحص التحديثات الآن'}</span>
            </button>

            <button
              type="button"
              data-testid="vscodroid-diff-btn"
              onClick={() => void handleCheckWorkspaceDiff()}
              disabled={checkingWorkspaceDiff || pullBusy !== null || !status?.repoUrl}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-bold border border-[#D1CEC5] bg-white text-[#121619] hover:border-[#0E7C5B] disabled:opacity-60 cursor-pointer transition-colors"
            >
              <FileCode2 className={`w-4 h-4 ${checkingWorkspaceDiff ? 'animate-pulse' : ''}`} />
              <span>{checkingWorkspaceDiff ? 'جارٍ مقارنة الملفات...' : 'فحص اختلاف الملفات'}</span>
            </button>

            <button
              type="button"
              data-testid="vscodroid-baseline-btn"
              onClick={() => void handlePullAction('mark_baseline')}
              disabled={pullBusy !== null || !status?.repoUrl}
              title="تعيين آخر كوميت على GitHub كنقطة بداية دون تعديل الملفات المحلية الحالية"
              className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-bold border border-[#D1CEC5] bg-[#FAF9F6] text-[#121619] hover:border-[#0E7C5B] disabled:opacity-50 cursor-pointer transition-colors"
            >
              <CheckCircle2 className="w-4 h-4 text-[#0E7C5B]" />
              <span>
                {pullBusy === 'mark_baseline'
                  ? 'جارٍ الربط...'
                  : 'اعتماد آخر نسخة كنقطة أساس'}
              </span>
            </button>

            <button
              type="button"
              data-testid="vscodroid-pull-now-btn"
              onClick={() => void handlePullAction('pull')}
              disabled={pullBusy !== null || !status?.repoUrl}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-extrabold bg-[#0E7C5B] hover:bg-[#0B664B] text-white disabled:opacity-50 cursor-pointer transition-colors shadow-sm"
            >
              <CloudDownload className={`w-4 h-4 ${pullBusy === 'pull' ? 'animate-bounce' : ''}`} />
              <span>
                {pullBusy === 'pull'
                  ? 'جارٍ سحب وتطبيق التحديثات...'
                  : 'سحب التحديثات من VsCodroid الآن'}
              </span>
            </button>

            <button
              type="button"
              data-testid="vscodroid-push-now-btn"
              onClick={() => void handlePushToRepo()}
              disabled={pullBusy !== null || !status?.repoUrl}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-extrabold bg-[#121619] hover:bg-[#1E293B] text-white disabled:opacity-50 cursor-pointer transition-colors shadow-sm"
            >
              <CloudUpload className={`w-4 h-4 ${pullBusy === 'push' ? 'animate-bounce' : ''}`} />
              <span>
                {pullBusy === 'push'
                  ? 'جارٍ رفع التحديثات للمستودع...'
                  : 'رفع التحديثات للمستودع'}
              </span>
            </button>
          </div>
        </div>

        {pullBusy && operationProgress && (
          <div
            className={`rounded-xl border p-3.5 space-y-2 ${
              operationProgress.failed
                ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                : 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A]'
            }`}
            data-testid="vscodroid-operation-progress"
          >
            <div className="flex items-center justify-between gap-3 text-xs font-bold">
              <span className="flex items-center gap-2 min-w-0">
                {!operationProgress.done && <Activity className="w-4 h-4 shrink-0 animate-pulse" />}
                <span className="truncate">{operationProgress.message}</span>
              </span>
              <span className="font-mono shrink-0" dir="ltr">{operationProgress.percent}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="تقدم مزامنة المستودع"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={operationProgress.percent}
              className="h-2.5 overflow-hidden rounded-full bg-white/80 border border-current/10"
            >
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${
                  operationProgress.failed ? 'bg-red-500' : 'bg-[#0E7C5B]'
                }`}
                style={{ width: `${operationProgress.percent}%` }}
              />
            </div>
            {operationProgress.totalFiles > 0 && (
              <div className="text-[11px] font-semibold" dir="ltr">
                {operationProgress.completedFiles} / {operationProgress.totalFiles} files
              </div>
            )}
          </div>
        )}

        {/* Commit Message Bar for Repository Push */}
        <div className="rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <label
            htmlFor="vscodroid-push-msg"
            className="text-xs font-extrabold text-[#121619] whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <CloudUpload className="w-4 h-4 text-[#0E7C5B]" />
            <span>رسالة التزام الرفع (Commit Message):</span>
          </label>
          <input
            id="vscodroid-push-msg"
            data-testid="vscodroid-push-message-input"
            type="text"
            value={pushCommitMessage}
            onChange={(e) => setPushCommitMessage(e.target.value)}
            placeholder="مثال: تحديث أسعار الصرف والواجهات"
            className="flex-1 px-3 py-2 rounded-lg border border-[#D1CEC5] bg-white text-xs text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
          />
          <span className="text-[11px] text-[#64748B] whitespace-nowrap">
            {status?.lastPushedSha
              ? `آخر رفع: ${status.lastPushedSha.slice(0, 7)}`
              : 'استبعاد آمن للأسرار وقواعد البيانات'}
          </span>
        </div>

        {/* Inline Repository Switcher & Connection Tester inside Pull Updates */}
        <form
          onSubmit={handleSaveConfig}
          data-testid="vscodroid-repo-form"
          className="rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] p-3.5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-[#121619] flex items-center gap-1.5">
              <Link2 className="w-4 h-4 text-[#0E7C5B]" />
              <span>تغيير مستودع سحب التحديثات واختبار الاتصال</span>
            </div>
            <span className="text-[11px] text-[#64748B]">
              أدخل رابط GitHub الكامل أو بصيغة <span className="font-mono" dir="ltr">owner/repo</span>
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end">
            <div className="lg:col-span-4">
              <label
                htmlFor="vscodroid-repo-url"
                className="block text-[11px] font-bold text-[#334155] mb-1"
              >
                رابط المستودع (Repository URL)
              </label>
              <input
                id="vscodroid-repo-url"
                data-testid="vscodroid-repo-input"
                type="text"
                dir="ltr"
                value={repoInput}
                onChange={(e) => {
                  setRepoInput(e.target.value);
                  if (testResult) setTestResult(null);
                }}
                placeholder="https://github.com/talinsamy2-oss/Kanz-20277.git أو owner/repo"
                className="w-full px-3 py-2.5 min-h-[42px] rounded-xl border border-[#D1CEC5] bg-white text-xs font-mono text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
                required
              />
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor="vscodroid-branch"
                className="block text-[11px] font-bold text-[#334155] mb-1"
              >
                الفرع (Branch)
              </label>
              <input
                id="vscodroid-branch"
                data-testid="vscodroid-branch-input"
                type="text"
                dir="ltr"
                value={branchInput}
                onChange={(e) => {
                  setBranchInput(e.target.value);
                  if (testResult) setTestResult(null);
                }}
                placeholder="main"
                className="w-full px-3 py-2.5 min-h-[42px] rounded-xl border border-[#D1CEC5] bg-white text-xs font-mono text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
                required
              />
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="vscodroid-github-token"
                className="block text-[11px] font-bold text-[#334155] mb-1"
              >
                توكن GitHub الخاص بالسحب والرفع
              </label>
              <input
                id="vscodroid-github-token"
                data-testid="vscodroid-github-token-input"
                type="password"
                dir="ltr"
                autoComplete="off"
                value={githubTokenInput}
                onChange={(e) => setGithubTokenInput(e.target.value)}
                placeholder={status?.hasServerToken ? '••••••••  (مخزن على الخادم)' : 'أدخل GitHub Personal Access Token'}
                className="w-full px-3 py-2.5 min-h-[42px] rounded-xl border border-[#D1CEC5] bg-white text-xs font-mono text-[#121619] focus:outline-none focus:border-[#0E7C5B]"
              />
            </div>

            <div className="lg:col-span-3 flex flex-wrap sm:flex-nowrap items-center gap-2">
              <button
                type="button"
                data-testid="vscodroid-test-btn"
                onClick={() => void handleTestRepo()}
                disabled={testingRepo || savingConfig || pullBusy !== null}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-xl text-xs font-extrabold border border-[#0E7C5B] bg-[#ECFDF5] text-[#0E7C5B] hover:bg-[#0E7C5B] hover:text-white disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap"
              >
                <FlaskConical className={`w-4 h-4 ${testingRepo ? 'animate-pulse' : ''}`} />
                <span>{testingRepo ? 'جارٍ الاختبار...' : 'اختبار المستودع'}</span>
              </button>

              <button
                type="submit"
                data-testid="vscodroid-save-repo-btn"
                disabled={savingConfig || testingRepo || pullBusy !== null}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-xl text-xs font-extrabold bg-[#121619] hover:bg-[#1E293B] text-white disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                <span>{savingConfig ? 'جارٍ الحفظ...' : 'حفظ المستودع'}</span>
              </button>
            </div>
          </div>

          {testResult && (
            <div
              data-testid="vscodroid-test-result"
              className={`rounded-xl border p-3 text-xs space-y-2 ${
                testResult.reachable
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 font-extrabold">
                  {testResult.reachable ? (
                    <CheckCircle2 className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0" />
                  )}
                  <span>
                    {testResult.reachable
                      ? 'المستودع متصل وجاهز لسحب التحديثات'
                      : 'تعذر الاتصال بالمستودع المختبر'}
                  </span>
                  {testResult.owner && testResult.repo && (
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white/80 border border-current/20" dir="ltr">
                      {testResult.owner}/{testResult.repo} ({testResult.branch})
                    </span>
                  )}
                </div>

                {typeof testResult.latencyMs === 'number' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded bg-white/80 border border-current/20" dir="ltr">
                    <Activity className="w-3 h-3" />
                    {testResult.latencyMs}ms
                  </span>
                )}
              </div>

              {testResult.reachable ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-[#A7F3D0]/70">
                  <div className="space-y-0.5 text-[11px]">
                    {testResult.latestCommit ? (
                      <>
                        <div>
                          آخر التزام:{' '}
                          <span className="font-mono font-bold">
                            {testResult.latestCommit.shortSha}
                          </span>{' '}
                          — {testResult.latestCommit.message.split('\n')[0]}
                        </div>
                        <div className="opacity-85">
                          بواسطة {testResult.latestCommit.author} •{' '}
                          {formatDateAr(testResult.latestCommit.date)}
                        </div>
                      </>
                    ) : (
                      <div>تم الوصول إلى المستودع بنجاح ولا توجد التزامات ظاهرة في الفرع.</div>
                    )}
                  </div>

                  {!testResult.isSameAsSaved && (
                    <button
                      type="button"
                      data-testid="vscodroid-apply-tested-btn"
                      onClick={() => void saveConfigValues(testResult.repoUrl, testResult.branch)}
                      disabled={savingConfig}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0E7C5B] hover:bg-[#0B664B] text-white text-[11px] font-extrabold shrink-0 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>اعتماد وحفظ هذا المستودع الآن</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="text-[11px] font-semibold">
                  {testResult.error || 'تأكد من صحة رابط GitHub واسم الفرع وصلاحية الوصول.'}
                </div>
              )}
            </div>
          )}
        </form>

        {/* Status Feedback */}
        {feedback && (
          <div
            role="status"
            data-testid="vscodroid-feedback-banner"
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex items-start justify-between gap-3 ${
              feedback.type === 'success'
                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
            }`}
          >
            <div className="flex items-start gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
            {lastPullReport?.mode === 'pull' &&
              (lastPullReport.appliedFiles?.length || 0) > 0 &&
              onRefreshAppState && (
                <button
                  type="button"
                  onClick={onRefreshAppState}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0E7C5B] text-white text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>تحديث الواجهة</span>
                </button>
              )}
          </div>
        )}

        {/* Summary Metrics Grid */}
        {loading && !status ? (
          <div className="p-6 text-center text-xs text-[#64748B]">
            جارٍ فحص حالة المستودع والاتصال مع VsCodroid...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] p-3">
              <div className="text-[11px] text-[#64748B] font-semibold">حالة الاتصال بالمستودع</div>
              <div className="mt-1 flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                    status?.remoteReachable
                      ? 'bg-[#ECFDF5] text-[#0E7C5B] border-[#A7F3D0]'
                      : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                  }`}
                >
                  {status?.remoteReachable ? 'متصل مع GitHub' : 'غير متصل'}
                </span>
                {status?.remoteReachable ? (
                  status?.updatesAvailable ? (
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]">
                      تحديثات جاهزة للسحب
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]">
                      متزامن
                    </span>
                  )
                ) : (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#F1F5F9] text-[#64748B] border border-[#CBD5E1]">
                    يتعذر التحقق
                  </span>
                )}
              </div>
              <div className="mt-1.5 text-[11px] text-[#475569] font-mono truncate" dir="ltr">
                {status?.owner && status?.repo ? `${status.owner}/${status.repo}` : status?.repoUrl} ({status?.branch})
              </div>
            </div>

            <div className="rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] p-3">
              <div className="text-[11px] text-[#64748B] font-semibold">آخر نسخة في VsCodroid / GitHub</div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-extrabold text-[#121619]">
                  {latestCommit ? latestCommit.shortSha : '—'}
                </span>
                {latestCommit?.htmlUrl && (
                  <a
                    href={latestCommit.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0E7C5B] hover:underline"
                  >
                    <span>عرض</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <div className="mt-1 text-[11px] text-[#475569] truncate">
                {latestCommit?.message || (status?.remoteError ? 'تعذر جلب التحديثات حالياً' : 'لا توجد رسائل بعد')}
              </div>
            </div>

            <div className="rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] p-3">
              <div className="text-[11px] text-[#64748B] font-semibold">آخر سحب / رفع للمستودع</div>
              <div className="mt-1 font-mono text-xs font-extrabold text-[#121619] flex items-center gap-2">
                <span>سحب: {status?.lastPulledSha ? status.lastPulledSha.slice(0, 7) : '—'}</span>
                <span className="text-[#CBD5E1]">|</span>
                <span className="text-[#0E7C5B]">رفع: {status?.lastPushedSha ? status.lastPushedSha.slice(0, 7) : '—'}</span>
              </div>
              <div className="mt-1 text-[11px] text-[#475569] truncate">
                {status?.lastPushedAt
                  ? `رفع: ${formatDateAr(status.lastPushedAt)}${status.lastPushBy ? ` • ${status.lastPushBy}` : ''}`
                  : status?.lastPulledAt
                  ? `${formatDateAr(status.lastPulledAt)}${status.lastPullBy ? ` • ${status.lastPullBy}` : ''}`
                  : 'اضغط "سحب" أو "رفع التحديثات للمستودع"'}
              </div>
            </div>

            <div className="rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] p-3">
              <div className="text-[11px] text-[#64748B] font-semibold">حماية الملفات والنسخ الاحتياطي</div>
              <div className="mt-1 flex items-center gap-1.5 text-xs font-bold text-[#0E7C5B]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>استبعاد تلقائي لقواعد البيانات والأسرار</span>
              </div>
              <div className="mt-1 text-[11px] text-[#475569]">
                يُحفظ نسخ الملفات المستبدلة في <span className="font-mono" dir="ltr">data/vscodroid-backups/</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Last Pull/Push Execution Report */}
      {lastPullReport &&
        ((lastPullReport.appliedFiles?.length || 0) > 0 ||
          (lastPullReport.skippedFiles?.length || 0) > 0 ||
          Boolean(lastPullReport.backupFolder)) && (
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
              <FolderArchive className="w-4 h-4 text-[#0E7C5B]" />
              <span>
                {lastPullReport.mode === 'push'
                  ? 'تقرير آخر عملية رفع إلى المستودع'
                  : 'تقرير آخر عملية سحب ومزامنة'}
              </span>
            </h3>
            {lastPullReport.backupFolder && (
              <span className="text-[11px] font-mono bg-[#FAF9F6] border border-[#E2DFD7] px-2.5 py-1 rounded-lg text-[#475569]" dir="ltr">
                نسخة احتياطية: {lastPullReport.backupFolder}
              </span>
            )}
          </div>

          {lastPullReport.appliedFiles && lastPullReport.appliedFiles.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#0E7C5B]">
                الملفات المطبقة ({lastPullReport.appliedFiles.length}):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto">
                {lastPullReport.appliedFiles.map((f) => {
                  const st = FILE_STATUS_LABELS[f.status] || {
                    label: f.status,
                    cls: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
                  };
                  return (
                    <div
                      key={f.filename}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-[#E2DFD7] bg-[#FAF9F6] text-xs"
                    >
                      <span className="font-mono text-[11px] truncate text-[#121619]" dir="ltr">
                        {f.filename}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {lastPullReport.skippedFiles && lastPullReport.skippedFiles.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#B45309]">
                الملفات المحمية / المستبعدة ({lastPullReport.skippedFiles.length}):
              </div>
              <div className="space-y-1">
                {lastPullReport.skippedFiles.map((s) => (
                  <div
                    key={s.filename}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] text-[11px]"
                  >
                    <span className="font-mono text-[#92400E]" dir="ltr">
                      {s.filename}
                    </span>
                    <span className="text-[#92400E] font-semibold">{s.reason}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {workspaceDiff && (
        <section
          className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-3"
          data-testid="vscodroid-workspace-diff"
          aria-label="اختلاف ملفات مساحة العمل مع المستودع"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-[#0E7C5B]" />
                مقارنة الملفات الفعلية مع GitHub
              </h3>
              <p className="mt-1 text-[11px] text-[#64748B]">
                {workspaceDiff.localFileCount} محلي · {workspaceDiff.remoteFileCount} بعيد
                {workspaceDiff.skippedFiles > 0 && ` · ${workspaceDiff.skippedFiles} مستبعد للحماية أو الحجم`}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
              <span className="px-2 py-1 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#0E7C5B]">جديد {workspaceDiff.counts.added}</span>
              <span className="px-2 py-1 rounded-lg border border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C]">معدل {workspaceDiff.counts.modified}</span>
              <span className="px-2 py-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]">بعيد فقط {workspaceDiff.counts.remoteOnly}</span>
            </div>
          </div>

          {workspaceDiff.files.length > 0 ? (
            <div className="max-h-72 overflow-y-auto space-y-1.5">
              {workspaceDiff.files.map((file) => {
                const badge = FILE_STATUS_LABELS[file.status];
                return (
                  <div
                    key={`${file.status}:${file.filename}`}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-[#E2DFD7] bg-[#FAF9F6]"
                  >
                    <span className="min-w-0 truncate font-mono text-[11px] text-[#121619]" dir="ltr">
                      {file.filename}
                    </span>
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold shrink-0 ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-[#D1CEC5] bg-[#FAF9F6] px-3 py-4 text-center text-xs text-[#64748B]">
              الملفات المحلية متطابقة مع الملفات الآمنة في الفرع البعيد.
            </div>
          )}

          {workspaceDiff.counts.remoteOnly > 0 && (
            <p className="text-[11px] text-[#1D4ED8]">
              ملفات «بعيد فقط» ستبقى في GitHub عند الدفع، ولن تُحذف تلقائيًا.
            </p>
          )}
        </section>
      )}

      {/* Two-Column Details: Incoming Files/Commits + VsCodroid Push Setup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Pending Files & Recent Commits */}
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-[#0E7C5B]" />
              <span>التحديثات والملفات الواردة من VsCodroid</span>
            </h3>
            <span className="text-[11px] font-bold text-[#64748B]">
              {pendingFiles.length > 0 ? `${pendingFiles.length} ملف` : 'لا توجد ملفات معلقة'}
            </span>
          </div>

          {pendingFiles.length > 0 ? (
            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
              {pendingFiles.map((file) => {
                const badge = FILE_STATUS_LABELS[file.status] || {
                  label: file.status,
                  cls: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
                };
                return (
                  <div
                    key={file.filename}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#E2DFD7] bg-[#FAF9F6]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-[11px] font-semibold text-[#121619] truncate" dir="ltr">
                        {file.filename}
                      </div>
                      <div className="text-[10px] text-[#64748B] flex items-center gap-2 mt-0.5" dir="ltr">
                        <span className="text-[#0E7C5B]">+{file.additions}</span>
                        <span className="text-[#B91C1C]">-{file.deletions}</span>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold shrink-0 ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#D1CEC5] bg-[#FAF9F6] p-4 text-center text-xs text-[#64748B]">
              {status?.updatesAvailable
                ? 'اضغط "فحص التحديثات الآن" لعرض تفاصيل الملفات المتغيرة.'
                : 'المشروع متزامن مع آخر تحديث على GitHub.'}
            </div>
          )}

          <div className="pt-2 border-t border-[#E2DFD7] space-y-2">
            <h4 className="text-xs font-extrabold text-[#121619] flex items-center gap-1.5">
              <GitCommitHorizontal className="w-4 h-4 text-[#0E7C5B]" />
              <span>آخر التحديثات المسجلة على GitHub</span>
            </h4>
            {recentCommits.length === 0 ? (
              <p className="text-xs text-[#64748B]">لا توجد التزامات (Commits) ظاهرة حالياً.</p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {recentCommits.map((c) => {
                  const isPulled = status?.lastPulledSha === c.sha;
                  return (
                    <div
                      key={c.sha}
                      className={`p-2.5 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                        isPulled
                          ? 'border-[#A7F3D0] bg-[#ECFDF5]/60'
                          : 'border-[#E2DFD7] bg-[#FAF9F6]'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-bold text-[#121619] truncate">
                          {c.message.split('\n')[0]}
                        </div>
                        <div className="text-[11px] text-[#64748B] flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-[#0E7C5B]">{c.shortSha}</span>
                          <span>{c.author}</span>
                          <span>• {formatDateAr(c.date)}</span>
                        </div>
                      </div>
                      <a
                        href={c.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`فتح الكوميت ${c.shortSha} في GitHub`}
                        className="p-1.5 rounded-lg border border-[#D1CEC5] bg-white text-[#121619] hover:border-[#0E7C5B] shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* VsCodroid Device Connection & Active Repo Summary */}
        <div className="space-y-4">
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#0E7C5B]" />
                <span>المستودع المعتمد حالياً للسحب</span>
              </h3>
              {status?.webUrl && (
                <a
                  href={status.webUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0E7C5B] hover:underline"
                >
                  <span>فتح على GitHub</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <div className="px-3 py-2.5 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold text-[#121619] break-all" dir="ltr">
                {status?.repoUrl || repoInput || '—'}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-[#0E7C5B] font-mono text-[11px] font-bold">
                {status?.branch || branchInput || 'main'}
              </span>
            </div>
            <p className="text-[11px] text-[#64748B]">
              لتبديل المستودع أو الفرع، عدّل الحقول في قسم «تغيير مستودع سحب التحديثات واختبار الاتصال» بالأعلى ثم اضغط «اختبار المستودع» أو «حفظ المستودع».
            </p>
          </div>

          {/* Terminal Command & Script Download for VsCodroid */}
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#0E7C5B]" />
                <span>أمر الربط والرفع داخل طرفية VsCodroid</span>
              </h3>
              <button
                type="button"
                data-testid="vscodroid-download-script-btn"
                onClick={() => void handleDownloadScript()}
                disabled={downloadingScript}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold border border-[#0E7C5B] bg-[#ECFDF5] text-[#0E7C5B] hover:bg-[#0E7C5B] hover:text-white disabled:opacity-50 cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {downloadingScript ? 'جارٍ التنزيل...' : 'تنزيل سكربت الربط (.sh)'}
                </span>
              </button>
            </div>

            <p className="text-xs text-[#64748B]">
              في تطبيق <strong>VsCodroid</strong> على الهاتف، نفّذ السكربت أو الصق هذا الأمر لرفع تعديلاتك، ثم اضغط <strong>«سحب التحديثات من VsCodroid الآن»</strong> بالأعلى:
            </p>

            <div className="rounded-xl border border-[#1E293B] bg-[#0F172A] text-[#E2E8F0] p-3 flex items-center justify-between gap-2">
              <code
                data-testid="vscodroid-quick-command"
                dir="ltr"
                className="text-[11px] font-mono overflow-x-auto whitespace-nowrap"
              >
                {status?.quickCommand ||
                  'git remote set-url origin https://github.com/talinsamy2-oss/Kanz-20277.git && git add -A && git commit -m "VsCodroid update" && git push -u origin main'}
              </code>
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    status?.quickCommand ||
                      'git remote set-url origin https://github.com/talinsamy2-oss/Kanz-202.git && git add -A && git commit -m "VsCodroid update" && git push -u origin main',
                    'cmd'
                  )
                }
                aria-label="نسخ أمر الطرفية"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold shrink-0 cursor-pointer"
              >
                {copiedField === 'cmd' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#34D399]" />
                    <span>تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ</span>
                  </>
                )}
              </button>
            </div>

            {/* Webhook Link Box */}
            <div className="pt-2 border-t border-[#E2DFD7] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-[#121619] flex items-center gap-1.5">
                  <Webhook className="w-4 h-4 text-[#0E7C5B]" />
                  <span>رابط الإشعارات الفورية (Webhook)</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    status?.webhookConfigured
                      ? 'bg-[#ECFDF5] text-[#0E7C5B] border-[#A7F3D0]'
                      : 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]'
                  }`}
                >
                  {status?.webhookConfigured
                    ? 'مؤمن بمفتاح التحقق'
                    : 'يتطلب تعيين VSCODROID_WEBHOOK_SECRET على الخادم'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6]">
                <span className="font-mono text-[11px] text-[#334155] truncate" dir="ltr">
                  {webhookEndpoint}
                </span>
                <button
                  type="button"
                  onClick={() => void copyText(webhookEndpoint, 'webhook')}
                  aria-label="نسخ رابط Webhook"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#D1CEC5] bg-white text-[11px] font-bold text-[#121619] hover:border-[#0E7C5B] shrink-0 cursor-pointer"
                >
                  {copiedField === 'webhook' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#0E7C5B]" />
                      <span>تم</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>نسخ الرابط</span>
                    </>
                  )}
                </button>
              </div>

              {status?.lastWebhookAt && (
                <div className="text-[11px] text-[#475569]">
                  آخر إشعار وارد: {formatDateAr(status.lastWebhookAt)} — {status.lastWebhookMessage}
                </div>
              )}

              <div className="text-[11px] text-[#64748B]">
                مستخدم الإدارة النشط: <strong className="text-[#121619]">{currentUser?.name || 'المدير'}</strong>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
