import React, { useEffect, useState } from 'react';
import { getAuthBearerHeaders } from '../../services/localAppStorage';
import {
  AlertTriangle,
  ArrowDownToLine,
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileCheck2,
  FolderArchive,
  HardDrive,
  History,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  Server,
  Trash2,
  UploadCloud,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import type { PlatformUser } from '../../types/platform';
import { notifySystem } from '../../utils/systemNotifications';
import {
  hasValidPemEnvelope,
  normalizePemCertificate,
} from '../../utils/sqlSslHelper';
import {
  buildConnectionProfileExport,
  getDatabaseSetupTarget,
  getMediaSetupTarget,
  isSafeHttpsUrl,
  parseConnectionProfileImport,
  type MediaServerProvider,
} from '../../utils/connectionProfileHelper';

interface DatabaseControlPanelProps {
  currentUser: PlatformUser | null;
  onRefreshAppState?: () => void;
}

interface DatabaseStatusInfo {
  ok: boolean;
  databaseFilePath: string;
  backupsDirectory: string;
  fileSizeBytes: number;
  fileModifiedAt: string;
  stateRevision: number;
  sqlConfigured: boolean;
  sqlEngine: string;
  firestoreConfig: {
    projectId: string;
    databaseId: string;
    storageBucket: string;
    status: string;
  };
  tableCounts: Record<string, number>;
  totalRecords: number;
  performance?: {
    rawBytes: number;
    compressedBytes: number;
    compressionSavingsPercent: number;
    cacheStats?: {
      cachedEntries: number;
      lastRevision: number;
      hits: number;
      misses: number;
      notModifiedHits: number;
      bytesSavedCompression: number;
      bytesSavedNotModified: number;
    };
  };
}

interface CompactionReport {
  beforeRawBytes: number;
  afterRawBytes: number;
  afterGzipBytes: number;
  compressionRatioPercent: number;
  totalTrimmedRecords: number;
  convertedSnapshots?: number;
  snapshotBytesSaved?: number;
}

interface BackupSnapshot {
  id: string;
  filename: string;
  sizeBytes: number;
  createdAt: string;
  description: string;
  recordCounts?: Record<string, number>;
}

const TABLE_LABELS: Record<string, { label: string; group: string; icon?: string }> = {
  users: { label: 'المستخدمون والحسابات', group: 'المستخدمين' },
  stores: { label: 'المتاجر ومقدمو الخدمات', group: 'المتاجر' },
  products: { label: 'المنتجات والخدمات', group: 'الكتالوج' },
  categories: { label: 'الأقسام الرئيسية والفرعية', group: 'الكتالوج' },
  barcodeCatalog: { label: 'دليل الباركود السريع', group: 'الكتالوج' },
  orders: { label: 'طلبات التوصيل والمنصة', group: 'العمليات' },
  craftQuotes: { label: 'عروض أسعار أصحاب المهن', group: 'العمليات' },
  transactions: { label: 'حوالات المحافظ والضمان المالي', group: 'المالية' },
  businessInvoices: { label: 'فواتير كنز أعمال', group: 'المالية' },
  storeAccounts: { label: 'شجرة الحسابات المالية', group: 'المحاسبة' },
  storeAccountEntries: { label: 'قيود اليومية المحاسبية', group: 'المحاسبة' },
  stockMovements: { label: 'سجل حركات المخزون', group: 'المخزون' },
  stocktakeSessions: { label: 'جلسات الجرد المخزني', group: 'المخزون' },
  businessContacts: { label: 'العملاء والموردون', group: 'الأعمال' },
  businessExpenses: { label: 'مصروفات المتاجر', group: 'المالية' },
  businessOffers: { label: 'عروض التخفيضات والخصومات', group: 'الترويج' },
  wholesaleListings: { label: 'عروض البيع بالجملة', group: 'الجملة' },
  wholesaleOrders: { label: 'طلبات كنز جملة', group: 'الجملة' },
  storeMembers: { label: 'موظفو المتاجر وصلاحياتهم', group: 'المتاجر' },
  chatMessages: { label: 'رسائل محادثات الطلبات', group: 'التواصل' },
  platformDocuments: { label: 'وثائق ومستندات النظام', group: 'الأرشيف' },
  auditLogs: { label: 'سجل التدقيق الأمني', group: 'الأمان' },
  businessAuditLogs: { label: 'سجل تدقيق حركات الأعمال', group: 'الأمان' },
  favoriteStores: { label: 'المتاجر المفضلة للعملاء', group: 'المستخدمين' },
};

export const DatabaseControlPanel: React.FC<DatabaseControlPanelProps> = ({
  currentUser,
  onRefreshAppState,
}) => {
  const [status, setStatus] = useState<DatabaseStatusInfo | null>(null);
  const [snapshots, setSnapshots] = useState<BackupSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'connection' | 'restore'>('overview');

  useEffect(() => {
    if (!feedback) return;
    notifySystem(feedback.message, feedback.type);
    const timeoutId = window.setTimeout(() => setFeedback(null), 6000);
    return () => window.clearTimeout(timeoutId);
  }, [feedback]);

  // Firestore & Ping tests
  const [pingResult, setPingResult] = useState<{ pingMs: number; firestoreOk: boolean } | null>(null);
  const [testingConnection, setTestingConnection] = useState(false);

  // Import file validation & confirmation
  const [importCandidate, setImportCandidate] = useState<{
    file: File;
    payload: any;
    summary: {
      users: number;
      stores: number;
      products: number;
      invoices: number;
      orders: number;
    };
  } | null>(null);
  const [showImportConfirm, setShowImportConfirm] = useState(false);
  const [sqlRestoreCandidate, setSqlRestoreCandidate] = useState<{ filename: string; sql: string } | null>(null);
  const [showSqlRestoreConfirm, setShowSqlRestoreConfirm] = useState(false);

  // Snapshot creation prompt
  const [showSnapshotModal, setShowSnapshotModal] = useState(false);
  const [snapshotDesc, setSnapshotDesc] = useState('');
  const [compressSnapshot, setCompressSnapshot] = useState(true);
  const [compactReport, setCompactReport] = useState<CompactionReport | null>(null);

  // Snapshot restore & delete confirmation
  const [restoreCandidate, setRestoreCandidate] = useState<BackupSnapshot | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<BackupSnapshot | null>(null);

  const [sqlForm, setSqlForm] = useState({
    driver: 'postgresql',
    host: '',
    port: '5432',
    database: '',
    user: '',
    password: '',
    sslMode: 'disable',
    sslCa: '',
    clearSslCa: false,
  });
  const [sqlCaInfo, setSqlCaInfo] = useState<{
    hasSslCa: boolean;
    sslCaSubject: string;
    sslCaValidTo: string;
    sslCaFingerprint: string;
    sslCaExpired: boolean;
  } | null>(null);
  const [testingSql, setTestingSql] = useState(false);
  const [savingSql, setSavingSql] = useState(false);
  const [sqlTestRes, setSqlTestRes] = useState<{ ok: boolean; message?: string; pingMs?: number } | null>(null);

  const [backupPath, setBackupPath] = useState('');
  const [savingBackupPath, setSavingBackupPath] = useState(false);

  const [mediaForm, setMediaForm] = useState<{
    provider: MediaServerProvider;
    publicBaseUrl: string;
    endpoint: string;
    bucket: string;
    region: string;
    accessKeyId: string;
    secretKey: string;
    clearSecretKey: boolean;
  }>({
    provider: 'local',
    publicBaseUrl: '',
    endpoint: '',
    bucket: '',
    region: '',
    accessKeyId: '',
    secretKey: '',
    clearSecretKey: false,
  });
  const [mediaMeta, setMediaMeta] = useState<{
    hasSecretKey: boolean;
    updatedAt: string;
    updatedBy: string;
    configured: boolean;
  } | null>(null);
  const [savingMedia, setSavingMedia] = useState(false);

  const getAuthHeaders = (): Record<string, string> => getAuthBearerHeaders();

  useEffect(() => {
    fetch('/api/admin/database/sql-config', { headers: getAuthHeaders(), credentials: 'include' })
      .then(res => res.json())
      .then(d => {
        if (d.ok && d.config) {
          setSqlForm(prev => ({
            ...prev,
            driver: d.config.driver || 'postgresql',
            host: d.config.host || '',
            port: d.config.port || '5432',
            database: d.config.database || '',
            user: d.config.user || '',
            sslMode: d.config.sslMode || 'disable',
            sslCa: d.config.sslCa || '',
            clearSslCa: false,
          }));
          setSqlCaInfo({
            hasSslCa: Boolean(d.config.hasSslCa),
            sslCaSubject: d.config.sslCaSubject || '',
            sslCaValidTo: d.config.sslCaValidTo || '',
            sslCaFingerprint: d.config.sslCaFingerprint || '',
            sslCaExpired: Boolean(d.config.sslCaExpired),
          });
        }
      })
      .catch(() => {});

    fetch('/api/admin/database/media-config', { headers: getAuthHeaders(), credentials: 'include' })
      .then(res => res.json())
      .then(d => {
        if (d.ok && d.config) {
          setMediaForm({
            provider: d.config.provider || 'local',
            publicBaseUrl: d.config.publicBaseUrl || '',
            endpoint: d.config.endpoint || '',
            bucket: d.config.bucket || '',
            region: d.config.region || '',
            accessKeyId: d.config.accessKeyId || '',
            secretKey: '',
            clearSecretKey: false,
          });
          setMediaMeta({
            hasSecretKey: Boolean(d.config.hasSecretKey),
            updatedAt: d.config.updatedAt || '',
            updatedBy: d.config.updatedBy || '',
            configured: Boolean(d.config.configured),
          });
        }
      })
      .catch(() => {});

    fetch('/api/admin/database/backup-path', { headers: getAuthHeaders(), credentials: 'include' })
      .then(res => res.json())
      .then(d => {
        if (d.ok && d.backupPath) {
          setBackupPath(d.backupPath);
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveBackupPath = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBackupPath(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/database/backup-path', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify({ path: backupPath }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر تحديث مسار حفظ النسخ الاحتياطية.');
      }
      setFeedback({ type: 'success', message: data.message || 'تم تحديث واعتماد مسار الحفظ بنجاح.' });
      if (data.backupPath) setBackupPath(data.backupPath);
      await fetchStatusAndSnapshots();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setSavingBackupPath(false);
    }
  };

  const handleTestExternalSql = async () => {
    setTestingSql(true);
    setSqlTestRes(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/database/sql-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify(sqlForm),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'فشل فحص الاتصال بقاعدة البيانات الخارجية.');
      }
      setSqlTestRes({ ok: true, message: data.message, pingMs: data.pingMs });
      setFeedback({ type: 'success', message: data.message });
    } catch (err: any) {
      setSqlTestRes({ ok: false, message: err.message });
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setTestingSql(false);
    }
  };

  const handleSaveExternalSql = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSql(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/database/sql-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify(sqlForm),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر حفظ إعدادات قاعدة البيانات الخارجية.');
      }
      if (data.config) {
        setSqlCaInfo({
          hasSslCa: Boolean(data.config.hasSslCa),
          sslCaSubject: data.config.sslCaSubject || '',
          sslCaValidTo: data.config.sslCaValidTo || '',
          sslCaFingerprint: data.config.sslCaFingerprint || '',
          sslCaExpired: Boolean(data.config.sslCaExpired),
        });
        setSqlForm(prev => ({
          ...prev,
          sslCa: data.config.sslCa || '',
          clearSslCa: false,
        }));
      }
      setFeedback({ type: 'success', message: data.message || 'تم حفظ وتطبيق إعدادات قاعدة البيانات بنجاح.' });
      await fetchStatusAndSnapshots();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setSavingSql(false);
    }
  };

  const handleExportConnectionProfile = () => {
    try {
      const bundle = buildConnectionProfileExport({
        sql: {
          driver: sqlForm.driver,
          host: sqlForm.host,
          port: sqlForm.port,
          database: sqlForm.database,
          user: sqlForm.user,
          sslMode: sqlForm.sslMode,
          sslCa: sqlForm.sslCa,
        },
        media: {
          provider: mediaForm.provider,
          publicBaseUrl: mediaForm.publicBaseUrl,
          endpoint: mediaForm.endpoint,
          bucket: mediaForm.bucket,
          region: mediaForm.region,
          accessKeyId: mediaForm.accessKeyId,
        },
      });
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'kanz-connection-profile.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setFeedback({
        type: 'success',
        message: 'تم تصدير ملف إعدادات الاتصال (بدون كلمات المرور أو المفاتيح السرية حفاظاً على الأمان).',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'تعذر تصدير ملف الإعدادات.' });
    }
  };

  const handleImportConnectionProfile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 200_000) {
      setFeedback({ type: 'error', message: 'حجم ملف الإعدادات أكبر من الحد المسموح (200 كيلوبايت).' });
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseConnectionProfileImport(text);
      if (parsed.ok === false) {
        setFeedback({ type: 'error', message: parsed.error });
        return;
      }
      const { sql, media } = parsed.profile;
      setSqlForm(prev => ({
        ...prev,
        driver: sql.driver,
        host: sql.host,
        port: sql.port,
        database: sql.database,
        user: sql.user,
        sslMode: sql.sslMode,
        sslCa: sql.sslCa,
        clearSslCa: false,
      }));
      setMediaForm(prev => ({
        ...prev,
        provider: media.provider,
        publicBaseUrl: media.publicBaseUrl,
        endpoint: media.endpoint,
        bucket: media.bucket,
        region: media.region,
        accessKeyId: media.accessKeyId,
        clearSecretKey: false,
      }));
      setSqlTestRes(null);
      setFeedback({
        type: 'success',
        message: 'تم استيراد بيانات الاتصال وسيرفر الوسائط في الحقول. أدخل كلمة المرور أو المفتاح السري عند الحاجة ثم اضغط حفظ.',
      });
    } catch {
      setFeedback({ type: 'error', message: 'تعذر قراءة ملف JSON المحدد.' });
    }
  };

  const handleSaveMediaConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMedia(true);
    setFeedback(null);
    try {
      if (!isSafeHttpsUrl(mediaForm.publicBaseUrl)) {
        throw new Error('رابط العرض العام للصور والفيديوهات يجب أن يبدأ بـ https://');
      }
      if (!isSafeHttpsUrl(mediaForm.endpoint)) {
        throw new Error('رابط نقطة الاتصال (Endpoint) يجب أن يبدأ بـ https://');
      }
      const res = await fetch('/api/admin/database/media-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify(mediaForm),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر حفظ إعدادات سيرفر الصور والفيديوهات.');
      }
      if (data.config) {
        setMediaForm({
          provider: data.config.provider || 'local',
          publicBaseUrl: data.config.publicBaseUrl || '',
          endpoint: data.config.endpoint || '',
          bucket: data.config.bucket || '',
          region: data.config.region || '',
          accessKeyId: data.config.accessKeyId || '',
          secretKey: '',
          clearSecretKey: false,
        });
        setMediaMeta({
          hasSecretKey: Boolean(data.config.hasSecretKey),
          updatedAt: data.config.updatedAt || '',
          updatedBy: data.config.updatedBy || '',
          configured: Boolean(data.config.configured),
        });
      }
      setFeedback({ type: 'success', message: data.message || 'تم حفظ إعدادات سيرفر الصور والفيديوهات بنجاح.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setSavingMedia(false);
    }
  };

  const handleUploadSslCertFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const normalized = normalizePemCertificate(text);
      if (!normalized) {
        setFeedback({ type: 'error', message: 'الملف المختار لا يحتوي على شهادة PEM صالحة.' });
        return;
      }
      setSqlForm(prev => ({
        ...prev,
        sslCa: normalized,
        sslMode: prev.sslMode === 'disable' ? 'verify-ca' : prev.sslMode,
        clearSslCa: false,
      }));
      setFeedback({ type: 'success', message: 'تم تحميل شهادة الاتصال. اضغط حفظ وتفعيل لاعتمادها.' });
    } catch {
      setFeedback({ type: 'error', message: 'تعذر قراءة ملف الشهادة المختار.' });
    }
  };

  const fetchStatusAndSnapshots = async () => {
    setLoading(true);
    try {
      const headers = getAuthHeaders();
      const [resStatus, resSnaps] = await Promise.all([
        fetch('/api/admin/database/status', { headers, credentials: 'include' }),
        fetch('/api/admin/database/snapshots', { headers, credentials: 'include' }),
      ]);

      if (resStatus.ok) {
        const data = await resStatus.json();
        setStatus(data);
      }
      if (resSnaps.ok) {
        const snapsData = await resSnaps.json();
        setSnapshots(snapsData.snapshots || []);
      }
    } catch {
      setFeedback({ type: 'error', message: 'تعذر الاتصال بالخادم لجلب حالة قاعدة البيانات.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchStatusAndSnapshots();
  }, []);

  const handleTestConnection = async () => {
    setTestingConnection(true);
    setFeedback(null);
    const start = performance.now();
    try {
      const { testFirestoreConnection, isFirebaseConfigured, firebaseConfigError } =
        await import('../../firebase');
      const firestoreOk = isFirebaseConfigured ? await testFirestoreConnection() : false;
      const headers = getAuthHeaders();
      const res = await fetch('/api/admin/database/status', { headers, credentials: 'include' });
      const end = performance.now();
      const pingMs = Math.round(end - start);

      setPingResult({ pingMs, firestoreOk });
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
      }
      setFeedback({
        type: isFirebaseConfigured ? 'success' : 'error',
        message: isFirebaseConfigured
          ? `تم فحص الاتصال بنجاح. زمن الاستجابة: ${pingMs} مللي ثانية · فايربيس: ${
              firestoreOk ? 'متصل بنجاح' : 'تعذر الوصول مؤقتاً إلى Firestore'
            }`
          : `فحص الخادم نجح (${pingMs} مللي ثانية)، لكن فايربيس غير مهيأ: ${firebaseConfigError}`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'فشل فحص الاتصال بقاعدة البيانات.',
      });
    } finally {
      setTestingConnection(false);
    }
  };

  const copyTextSafely = async (text: string): Promise<boolean> => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  };

  const handleCopyPath = async (pathText: string) => {
    const ok = await copyTextSafely(pathText);
    setFeedback(
      ok
        ? { type: 'success', message: 'تم نسخ مسار قاعدة البيانات إلى الحافظة.' }
        : { type: 'error', message: `تعذر النسخ التلقائي — المسار هو: ${pathText}` }
    );
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportBackup = async () => {
    setActionBusy('export');
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/database/export', {
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'تعذر تصدير النسخة الاحتياطية.');
      }
      const blob = await res.blob();
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      triggerBlobDownload(blob, `kanz-database-backup-${ts}.json`);
      setFeedback({
        type: 'success',
        message: 'تم تصدير وتنزيل النسخة الاحتياطية الكاملة لقاعدة البيانات بنجاح.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'تعذر تصدير النسخة الاحتياطية.',
      });
    } finally {
      setActionBusy(null);
    }
  };

  const handleExportSql = async () => {
    setActionBusy('export-sql');
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/database/export-sql', {
        headers: getAuthHeaders(),
        credentials: 'include',
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'تعذر تصدير ملف تفريغ SQL.');
      }
      const blob = await res.blob();
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      triggerBlobDownload(blob, `kanz-database-dump-${ts}.sql`);
      setFeedback({
        type: 'success',
        message: 'تم تصدير وتنزيل ملف تفريغ قاعدة البيانات SQL الكامل (.sql) بنجاح.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'تعذر تصدير ملف SQL.' });
    } finally {
      setActionBusy(null);
    }
  };

  const handleDownloadSnapshot = async (snap: BackupSnapshot) => {
    setActionBusy(`download-${snap.filename}`);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/database/snapshots/${encodeURIComponent(snap.filename)}/download`,
        {
          headers: getAuthHeaders(),
          credentials: 'include',
        }
      );
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'تعذر تنزيل النسخة الاحتياطية.');
      }
      const blob = await res.blob();
      triggerBlobDownload(blob, snap.filename);
      setFeedback({
        type: 'success',
        message: `تم تنزيل نقطة الاستعادة (${snap.filename}) بنجاح.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'فشل تنزيل النسخة الاحتياطية.',
      });
    } finally {
      setActionBusy(null);
    }
  };

  const handleFileSelectForImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const data = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;

      if (!data || typeof data !== 'object') {
        throw new Error('الملف لا يحتوي على كائن بيانات JSON صالح.');
      }

      setImportCandidate({
        file,
        payload: parsed,
        summary: {
          users: Array.isArray(data.users) ? data.users.length : 0,
          stores: Array.isArray(data.stores) ? data.stores.length : 0,
          products: Array.isArray(data.products) ? data.products.length : 0,
          invoices: Array.isArray(data.businessInvoices) ? data.businessInvoices.length : 0,
          orders: Array.isArray(data.orders) ? data.orders.length : 0,
        },
      });
      setShowImportConfirm(true);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'ملف النسخة الاحتياطية غير صالح أو تالف.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleSqlFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);

    try {
      if (!file.name.toLowerCase().endsWith('.sql')) {
        throw new Error('يرجى اختيار ملف SQL بامتداد .sql فقط.');
      }
      if (file.size > 10 * 1024 * 1024) {
        throw new Error('حجم ملف SQL يتجاوز الحد الآمن 10 ميغابايت.');
      }
      const sql = await file.text();
      if (!sql.trim()) {
        throw new Error('ملف SQL فارغ ولا يمكن استعادته.');
      }
      setSqlRestoreCandidate({ filename: file.name, sql });
      setShowSqlRestoreConfirm(true);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'تعذر قراءة ملف SQL.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleApplySqlRestore = async () => {
    if (!sqlRestoreCandidate) return;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 90_000);
    setActionBusy('restore-sql');
    setFeedback({ type: 'success', message: 'جاري استعادة قاعدة البيانات من SQL...' });
    setShowSqlRestoreConfirm(false);
    try {
      const res = await fetch('/api/admin/database/import-sql', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        credentials: 'include',
        signal: controller.signal,
        body: JSON.stringify(sqlRestoreCandidate),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'تعذر استعادة ملف SQL.');
      }
      setFeedback({ type: 'success', message: data.message || 'تمت استعادة قاعدة بيانات SQL بنجاح.' });
      setShowSqlRestoreConfirm(false);
      setSqlRestoreCandidate(null);
      await onRefreshAppState?.();
      await fetchStatusAndSnapshots();
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof DOMException && err.name === 'AbortError'
            ? 'استغرقت عملية استعادة SQL أكثر من 90 ثانية. لم يعد التنفيذ مؤكداً؛ راجع سجل الخادم ونقطة الاستعادة الأمان.'
            : err instanceof Error
              ? err.message
              : 'تعذر استعادة ملف SQL.',
      });
    } finally {
      window.clearTimeout(timeoutId);
      setActionBusy(null);
    }
  };

  const handleApplyImport = async () => {
    if (!importCandidate) return;
    setActionBusy('import');
    setFeedback(null);

    try {
      const headers = {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
      };
      const res = await fetch('/api/admin/database/import', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(importCandidate.payload),
      });

      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(resData.error || 'تعذر استيراد قاعدة البيانات.');
      }

      setFeedback({
        type: 'success',
        message: `${resData.message} (تم حفظ نقطة استعادة أمان تلقائية: ${resData.preRestoreBackup || 'جاهزة'})`,
      });
      setShowImportConfirm(false);
      setImportCandidate(null);
      await fetchStatusAndSnapshots();
      onRefreshAppState?.();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'فشل استيراد قاعدة البيانات.',
      });
    } finally {
      setActionBusy(null);
    }
  };

  const handleCreateSnapshot = async () => {
    setActionBusy('create-snapshot');
    setFeedback(null);
    try {
      const headers = {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
      };
      const res = await fetch('/api/admin/database/snapshots', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          description: snapshotDesc,
          compressed: compressSnapshot,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'تعذر إنشاء نقطة الاستعادة.');
      }
      setFeedback({ type: 'success', message: 'تم إنشاء نقطة استعادة احتياطية جديدة بنجاح.' });
      setShowSnapshotModal(false);
      setSnapshotDesc('');
      await fetchStatusAndSnapshots();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'فشل إنشاء نقطة الاستعادة.',
      });
    } finally {
      setActionBusy(null);
    }
  };

  const handleCompactDatabase = async () => {
    setActionBusy('compact-db');
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/database/compact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'تعذر ضغط وتحسين قاعدة البيانات.');
      }
      if (data.report) {
        setCompactReport({
          ...data.report,
          convertedSnapshots: data.convertedSnapshots || 0,
          snapshotBytesSaved: data.snapshotBytesSaved || 0,
        });
      }
      setFeedback({
        type: 'success',
        message: data.message || 'تم ضغط وتحسين قاعدة البيانات وتقليص استهلاك الشبكة بنجاح.',
      });
      await fetchStatusAndSnapshots();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'فشل ضغط قاعدة البيانات.',
      });
    } finally {
      setActionBusy(null);
    }
  };

  const handleRestoreSnapshot = async () => {
    if (!restoreCandidate) return;
    setActionBusy(`restore-${restoreCandidate.filename}`);
    setFeedback(null);

    try {
      const headers = getAuthHeaders();
      const res = await fetch(`/api/admin/database/snapshots/${encodeURIComponent(restoreCandidate.filename)}/restore`, {
        method: 'POST',
        headers,
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'تعذر استرجاع النسخة الاحتياطية.');
      }
      setFeedback({ type: 'success', message: data.message || 'تم استرجاع قاعدة البيانات بنجاح.' });
      setRestoreCandidate(null);
      await fetchStatusAndSnapshots();
      onRefreshAppState?.();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'فشل استرجاع النسخة الاحتياطية.',
      });
    } finally {
      setActionBusy(null);
    }
  };

  const handleDeleteSnapshot = async () => {
    if (!deleteCandidate) return;
    const filename = deleteCandidate.filename;
    setActionBusy(`delete-${filename}`);
    setFeedback(null);
    try {
      const headers = getAuthHeaders();
      const res = await fetch(`/api/admin/database/snapshots/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
        headers,
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'تعذر حذف النسخة الاحتياطية.');
      }
      setDeleteCandidate(null);
      setFeedback({ type: 'success', message: 'تم حذف النسخة الاحتياطية بنجاح.' });
      await fetchStatusAndSnapshots();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'فشل حذف النسخة الاحتياطية.',
      });
    } finally {
      setActionBusy(null);
    }
  };

  const formatBytes = (bytes: number) => {
    if (!bytes || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
  };

  const formatDate = (iso: string) => {
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso;
      return d.toLocaleString('ar-YE', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6 text-right" dir="rtl">
      {/* Header & Quick Action Buttons */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#0E7C5B]/10 text-[#0E7C5B] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#121619]">
                إدارة قاعدة البيانات والتحكم والنسخ الاحتياطي
              </h2>
              <p className="text-xs text-[#4B5563]">
                مراقبة مسارات التخزين والاتصال السحابي، تصدير واستيراد البيانات، وإدارة نقاط الاستعادة
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            type="button"
            disabled={testingConnection || loading}
            onClick={handleTestConnection}
            className="flex-1 md:flex-initial min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#D1CEC5] hover:bg-[#FAF9F6] text-[#121619] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Wifi className={`w-4 h-4 text-[#0E7C5B] ${testingConnection ? 'animate-pulse' : ''}`} />
            <span>{testingConnection ? 'جاري الفحص...' : 'فحص الاتصال (Ping)'}</span>
          </button>

          <button
            type="button"
            disabled={actionBusy === 'export'}
            onClick={handleExportBackup}
            className="flex-1 md:flex-initial min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0E7C5B] text-white hover:bg-[#0B6449] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>تصدير نسخة احتياطية (JSON)</span>
          </button>

          <button
            type="button"
            disabled={actionBusy === 'export-sql'}
            onClick={handleExportSql}
            className="flex-1 md:flex-initial min-h-[42px] px-3.5 py-2 rounded-xl bg-indigo-700 text-white hover:bg-indigo-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>{actionBusy === 'export-sql' ? 'جاري تصدير SQL...' : 'تصدير قاعدة البيانات (.sql)'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSnapshotModal(true)}
            className="flex-1 md:flex-initial min-h-[42px] px-3.5 py-2 rounded-xl bg-[#121619] text-white hover:bg-[#272D33] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FolderArchive className="w-4 h-4 text-[#B4741E]" />
            <span>+ إنشاء نقطة استعادة</span>
          </button>
        </div>
      </div>

      {/* Operational Tabs */}
      <div
        className="sticky top-2 z-20 grid grid-cols-3 gap-1 p-1 rounded-xl border border-[#D1CEC5] bg-[#F7F6F2]/95 backdrop-blur-md shadow-sm"
        role="tablist"
        aria-label="أقسام إدارة قاعدة البيانات"
      >
        {([
          ['overview', 'نظرة عامة', 'الملخص والحالة'],
          ['connection', 'الاتصال والاستضافة', 'SQL ومسار النسخ'],
          ['restore', 'النسخ والاستعادة', 'تصدير واسترجاع'],
        ] as const).map(([tab, label, description]) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            onClick={() => setActiveTab(tab)}
            className={`min-w-0 min-h-[48px] sm:min-h-[52px] px-1.5 sm:px-3 rounded-lg text-center sm:text-right transition-all cursor-pointer ${
              activeTab === tab
                ? 'bg-[#0E7C5B] text-white shadow-sm'
                : 'text-[#4B5563] hover:bg-white'
            }`}
          >
            <span className="block text-[11px] sm:text-sm font-bold leading-tight truncate">{label}</span>
            <span className={`hidden sm:block text-[10px] mt-0.5 ${activeTab === tab ? 'text-white/75' : 'text-[#6B7280]'}`}>
              {description}
            </span>
          </button>
        ))}
      </div>

      {/* Connection and Storage Details Cards */}
      <div hidden={activeTab !== 'overview'} className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Local / SQL Database Storage Path */}
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#6B7280]">مسار قاعدة البيانات ومحرك التخزين</span>
            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#E6F4EF] text-[#0E7C5B]">
              متصل ونشط
            </span>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-[#4B5563]">مسار الملف الفعلي:</div>
            <div className="flex items-center justify-between gap-1 p-2 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl text-[11px] font-mono-num text-[#121619] break-all">
              <span>{status?.databaseFilePath || '/app/applet/data/platform-db.json'}</span>
              <button
                type="button"
                onClick={() => handleCopyPath(status?.databaseFilePath || '/app/applet/data/platform-db.json')}
                aria-label="نسخ مسار قاعدة البيانات"
                className="p-1 text-gray-500 hover:text-[#0E7C5B] cursor-pointer shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-[#E2DFD7] grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-[#6B7280] block text-[11px]">حجم الملف:</span>
              <span className="font-mono-num font-bold text-[#121619]">
                {formatBytes(status?.fileSizeBytes || 0)}
              </span>
            </div>
            <div>
              <span className="text-[#6B7280] block text-[11px]">رقم المراجعة المتزامنة:</span>
              <span className="font-mono-num font-bold text-[#0E7C5B]">
                #{status?.stateRevision || 1}
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Cloud SQL & Cloud Firestore */}
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#6B7280]">المزامنة السحابية (Firebase & SQL)</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#E6F4EF] text-[#0E7C5B]">
              مشروع kanz-194f7
            </span>
          </div>

          <div className="space-y-1.5 text-xs text-[#4B5563]">
            <div className="flex justify-between items-center">
              <span>معرّف المشروع:</span>
              <strong className="text-[#121619] font-mono-num">kanz-194f7</strong>
            </div>
            <div className="flex justify-between items-center">
              <span>قاعدة البيانات:</span>
              <strong className="text-[#121619] font-mono-num">(default)</strong>
            </div>
            <div className="flex justify-between items-center">
              <span>محرك الاستعلامات:</span>
              <strong className="text-[#0E7C5B]">{status?.sqlEngine || 'المحرك المتزامن فائق السرعة'}</strong>
            </div>
          </div>

          <div className="pt-2 border-t border-[#E2DFD7] flex items-center justify-between text-xs">
            <span className="text-[#6B7280]">استجابة الشبكة (Latency):</span>
            <span className="font-mono-num font-bold text-[#121619]">
              {pingResult ? `${pingResult.pingMs} ms` : 'جاهز للفحص'}
            </span>
          </div>
        </div>

        {/* Card 3: Data Volume & Totals */}
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#6B7280]">حجم البيانات المسجلة</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FAF9F6] border border-[#D1CEC5] text-[#121619]">
              24 جدول مسجل
            </span>
          </div>

          <div className="space-y-1">
            <div className="text-2xl font-black font-mono-num text-[#0E7C5B]">
              {(status?.totalRecords || 0).toLocaleString('en-US')}
            </div>
            <p className="text-xs text-[#6B7280]">
              إجمالي السجلات والقيود والطلبات والمستندات المخزنة حالياً
            </p>
          </div>

          <div className="pt-2 border-t border-[#E2DFD7] flex items-center justify-between text-xs text-[#6B7280]">
            <span>مجلد نقاط الاستعادة:</span>
            <span className="font-mono-num text-[#121619] text-[11px]">{backupPath || status?.backupsDirectory || 'data/backups'}</span>
          </div>
        </div>
      </div>

      {/* Database Compression & Network Data-Saving Performance Card */}
      <div
        hidden={activeTab !== 'overview'}
        data-testid="db-performance-card"
        className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2DFD7] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E6F4EF] text-[#0E7C5B] flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-[#121619]">
                ضغط وتسريع قاعدة البيانات وتقليل استهلاك البيانات
              </h3>
              <p className="text-xs text-[#6B7280]">
                فصل حمولات الواجهات (Scoped State)، الضغط التلقائي (Brotli/Gzip)، والذاكرة المراجعة (ETag / 304)
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="compact-database-btn"
            disabled={actionBusy === 'compact-db' || loading}
            onClick={handleCompactDatabase}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0E7C5B] text-white hover:bg-[#0B6449] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${actionBusy === 'compact-db' ? 'animate-spin' : ''}`} />
            <span>
              {actionBusy === 'compact-db'
                ? 'جاري ضغط وتحسين البيانات...'
                : 'ضغط وتحسين قاعدة البيانات الآن'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl space-y-1">
            <div className="text-[11px] text-[#6B7280]">الحجم الخام للبيانات</div>
            <div className="text-base font-extrabold font-mono-num text-[#121619]">
              {formatBytes(status?.performance?.rawBytes ?? status?.fileSizeBytes ?? 0)}
            </div>
          </div>

          <div className="p-3 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl space-y-1">
            <div className="text-[11px] text-[#6B7280]">الحجم المضغوط عبر الشبكة</div>
            <div className="text-base font-extrabold font-mono-num text-[#0E7C5B]">
              {formatBytes(status?.performance?.compressedBytes ?? 0)}
              {typeof status?.performance?.compressionSavingsPercent === 'number' && (
                <span className="mr-1.5 text-[11px] font-bold text-emerald-700">
                  (-{status.performance.compressionSavingsPercent}%)
                </span>
              )}
            </div>
          </div>

          <div className="p-3 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl space-y-1">
            <div className="text-[11px] text-[#6B7280]">استجابات فورية (Cache / 304)</div>
            <div className="text-base font-extrabold font-mono-num text-[#121619]">
              {(
                (status?.performance?.cacheStats?.hits ?? 0) +
                (status?.performance?.cacheStats?.notModifiedHits ?? 0)
              ).toLocaleString('en-US')}
            </div>
          </div>

          <div className="p-3 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl space-y-1">
            <div className="text-[11px] text-[#6B7280]">بيانات موفّرة للمستخدمين</div>
            <div className="text-base font-extrabold font-mono-num text-[#0E7C5B]">
              {formatBytes(
                (status?.performance?.cacheStats?.bytesSavedCompression ?? 0) +
                  (status?.performance?.cacheStats?.bytesSavedNotModified ?? 0)
              )}
            </div>
          </div>
        </div>

        {compactReport && (
          <div className="p-3 bg-[#E6F4EF] border border-[#0E7C5B]/30 rounded-xl text-xs text-[#0B6449] flex flex-wrap items-center justify-between gap-2">
            <span>
              نتيجة الضغط الأخير: تنظيف <strong>{compactReport.totalTrimmedRecords}</strong> سجل فائض،
              تحويل <strong>{compactReport.convertedSnapshots || 0}</strong> نسخة احتياطية للضغط،
              والحجم الصافي عبر الشبكة <strong>{formatBytes(compactReport.afterGzipBytes)}</strong>
              {compactReport.snapshotBytesSaved
                ? ` (توفير ${formatBytes(compactReport.snapshotBytesSaved)} في النسخ الاحتياطية)`
                : ''}.
            </span>
          </div>
        )}
      </div>

      {/* Storage & Backup Path Configuration Panel */}
      <div hidden={activeTab !== 'connection'} className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs">
        <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
              <FolderArchive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-[#121619]">
                تحديد مسار حفظ النسخ الاحتياطية وقاعدة البيانات (Backup & Database Directory Path)
              </h3>
              <p className="text-xs text-[#6B7280]">
                تخصيص المسار والمجلد المحلي أو الخارجي لحفظ ملفات النسخ الاحتياطية وتفريغات SQL قبل الحفظ التلقائي أو اليدوي
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveBackupPath} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#121619] block">مسار المجلد (Directory Path):</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={backupPath}
                onChange={e => setBackupPath(e.target.value)}
                placeholder="/app/applet/data/backups أو مسار مخصص"
                className="flex-1 px-3.5 py-2.5 text-xs bg-white border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden font-mono-num"
              />
              <button
                type="submit"
                disabled={savingBackupPath}
                className="min-h-[42px] px-5 py-2.5 rounded-xl bg-purple-700 text-white hover:bg-purple-800 text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60 flex items-center gap-1.5"
              >
                <HardDrive className="w-4 h-4" />
                <span>{savingBackupPath ? 'جاري الحفظ...' : 'اعتماد وتطبيق المسار'}</span>
              </button>
            </div>
            <p className="text-[11px] text-[#6B7280] leading-relaxed">
              ملاحظة: سيتم إنشاء المجلد تلقائياً إذا لم يكن موجوداً، وستتوجه إليه كافة النسخ الاحتياطية التلقائية واليدوية وملفات تفريغ SQL المستقبلية.
            </p>
          </div>
        </form>
      </div>

      {/* Advanced External SQL Server Connection & Migration Panel */}
      <div hidden={activeTab !== 'connection'} className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DFD7] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-[#121619]">
                لوحة خيارات ربط قواعد البيانات الخارجية (External SQL Server Connector)
              </h3>
              <p className="text-xs text-[#6B7280]">
                ربط التطبيق بأي سيرفر SQL خارجي مستقبلاً (PostgreSQL, MySQL, SQL Server) مع اختبار الاتصال الحي
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(() => {
              const dbSetupTarget = getDatabaseSetupTarget(sqlForm.driver);
              return (
                <a
                  href={dbSetupTarget.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-800 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{dbSetupTarget.label}</span>
                </a>
              );
            })()}
            <button
              type="button"
              onClick={handleExportConnectionProfile}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FAF9F6] border border-[#D1CEC5] hover:border-[#0E7C5B] text-[#121619] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              title="تصدير إعدادات الاتصال بصيغة JSON بدون كلمات المرور"
            >
              <Download className="w-3.5 h-3.5 text-[#0E7C5B]" />
              <span>تصدير الإعدادات (JSON)</span>
            </button>
            <label
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FAF9F6] border border-[#D1CEC5] hover:border-[#0E7C5B] text-[#121619] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              title="استيراد إعدادات الاتصال من ملف JSON"
            >
              <UploadCloud className="w-3.5 h-3.5 text-blue-600" />
              <span>استيراد الإعدادات (JSON)</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleImportConnectionProfile}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <form onSubmit={handleSaveExternalSql} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#121619] block">نوع محرك قاعدة البيانات (Driver):</label>
              <select
                value={sqlForm.driver}
                onChange={e => setSqlForm({ ...sqlForm, driver: e.target.value })}
                className="w-full px-3.5 py-2.5 text-xs bg-[#FAF9F6] border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden"
              >
                <option value="postgresql">PostgreSQL (موصى به)</option>
                <option value="mysql">MySQL / MariaDB</option>
                <option value="mssql">Microsoft SQL Server (MSSQL)</option>
                <option value="sqlite">SQLite / External File</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#121619] block">عنوان السيرفر (Host / IP):</label>
              <input
                type="text"
                value={sqlForm.host}
                onChange={e => setSqlForm({ ...sqlForm, host: e.target.value })}
                placeholder="مثال: db.kanz-yemen.com أو 127.0.0.1"
                className="w-full px-3.5 py-2.5 text-xs bg-white border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden font-mono-num"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#121619] block">المنفذ (Port):</label>
              <input
                type="text"
                value={sqlForm.port}
                onChange={e => setSqlForm({ ...sqlForm, port: e.target.value })}
                placeholder="5432"
                className="w-full px-3.5 py-2.5 text-xs bg-white border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden font-mono-num"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#121619] block">اسم قاعدة البيانات (Database Name):</label>
              <input
                type="text"
                value={sqlForm.database}
                onChange={e => setSqlForm({ ...sqlForm, database: e.target.value })}
                placeholder="kanz_production"
                className="w-full px-3.5 py-2.5 text-xs bg-white border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden font-mono-num"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#121619] block">اسم المستخدم (Username):</label>
              <input
                type="text"
                value={sqlForm.user}
                onChange={e => setSqlForm({ ...sqlForm, user: e.target.value })}
                placeholder="postgres"
                className="w-full px-3.5 py-2.5 text-xs bg-white border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden font-mono-num"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#121619] block">كلمة المرور (Password):</label>
              <input
                type="password"
                value={sqlForm.password}
                onChange={e => setSqlForm({ ...sqlForm, password: e.target.value })}
                placeholder="اتركه فارغاً لعدم التغيير"
                className="w-full px-3.5 py-2.5 text-xs bg-white border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden font-mono-num"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#121619] block">وضع الأمان وتشفير SSL:</label>
              <select
                value={sqlForm.sslMode}
                onChange={e => setSqlForm({ ...sqlForm, sslMode: e.target.value })}
                className="w-full px-3.5 py-2.5 text-xs bg-[#FAF9F6] border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden"
              >
                <option value="disable">غير مفعل (Disable SSL)</option>
                <option value="require">تشفير مطلوب (Require SSL)</option>
                <option value="verify-ca">التحقق عبر شهادة الاتصال (Verify CA)</option>
                <option value="verify-full">تحقق كامل من الشهادة والنطاق (Verify Full)</option>
              </select>
            </div>
          </div>

          {/* Connection CA Certificate (شهادة الاتصال PEM) */}
          <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <label className="text-xs font-bold text-[#121619] block">
                  شهادة الاتصال (SSL Root / Project CA Certificate)
                </label>
                <p className="text-[11px] text-[#6B7280]">
                  مطلوبة عند الربط الخارجي عبر SSL لخوادم Cloud SQL أو PostgreSQL السحابية بصيغة PEM.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="min-h-[34px] px-3 py-1.5 rounded-lg bg-white border border-[#D1CEC5] hover:border-[#0E7C5B] text-[#121619] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <UploadCloud className="w-3.5 h-3.5 text-[#0E7C5B]" />
                  <span>رفع ملف PEM / CRT</span>
                  <input
                    type="file"
                    accept=".pem,.crt,.cer,.txt"
                    onChange={handleUploadSslCertFile}
                    className="hidden"
                  />
                </label>
                {(sqlForm.sslCa || sqlCaInfo?.hasSslCa) && (
                  <button
                    type="button"
                    onClick={() =>
                      setSqlForm(prev => ({
                        ...prev,
                        sslCa: '',
                        clearSslCa: true,
                      }))
                    }
                    className="min-h-[34px] px-3 py-1.5 rounded-lg bg-white border border-red-200 hover:bg-red-50 text-red-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>إزالة الشهادة</span>
                  </button>
                )}
              </div>
            </div>

            {sqlCaInfo?.hasSslCa && !sqlForm.clearSslCa && (
              <div className={`p-2.5 rounded-lg border text-[11px] flex flex-wrap items-center justify-between gap-2 ${sqlCaInfo.sslCaExpired ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>
                <div className="flex items-center gap-1.5 min-w-0">
                  <FileCheck2 className="w-4 h-4 shrink-0 text-[#0E7C5B]" />
                  <span className="font-bold truncate">
                    شهادة محفوظة: {sqlCaInfo.sslCaSubject || 'Project CA'}
                  </span>
                </div>
                <span className="font-mono-num text-[10px] text-[#4B5563]">
                  صالحة حتى: {sqlCaInfo.sslCaValidTo}
                </span>
              </div>
            )}

            <textarea
              rows={3}
              dir="ltr"
              value={sqlForm.sslCa}
              onChange={e =>
                setSqlForm(prev => ({
                  ...prev,
                  sslCa: e.target.value,
                  clearSslCa: false,
                }))
              }
              onBlur={() => {
                const normalized = normalizePemCertificate(sqlForm.sslCa);
                if (normalized && normalized !== sqlForm.sslCa) {
                  setSqlForm(prev => ({ ...prev, sslCa: normalized }));
                }
              }}
              placeholder="-----BEGIN CERTIFICATE----- ... -----END CERTIFICATE-----"
              className="w-full px-3 py-2 text-[11px] leading-relaxed bg-white border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden font-mono-num"
            />
            {sqlForm.sslCa.trim().length > 0 && !hasValidPemEnvelope(sqlForm.sslCa) && (
              <p className="text-[11px] font-bold text-red-600">
                تأكد من لصق الشهادة كاملة بين علامتي BEGIN CERTIFICATE و END CERTIFICATE.
              </p>
            )}
          </div>

          {sqlTestRes && (
            <div className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${sqlTestRes.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>
              {sqlTestRes.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0E7C5B]" /> : <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />}
              <span>{sqlTestRes.message} {sqlTestRes.pingMs ? `(${sqlTestRes.pingMs} ms)` : ''}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#E2DFD7]">
            <button
              type="button"
              disabled={testingSql || !sqlForm.host || !sqlForm.database}
              onClick={handleTestExternalSql}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-white border border-[#D1CEC5] hover:bg-[#FAF9F6] text-[#121619] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Wifi className={`w-4 h-4 text-blue-600 ${testingSql ? 'animate-pulse' : ''}`} />
              <span>{testingSql ? 'جاري فحص الاتصال...' : 'اختبار الاتصال بالسيرفر'}</span>
            </button>

            <button
              type="submit"
              disabled={savingSql || !sqlForm.host || !sqlForm.database}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0E7C5B] text-white hover:bg-[#0B6449] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-xs"
            >
              <Server className="w-4 h-4" />
              <span>{savingSql ? 'جاري الحفظ والتطبيق...' : 'حفظ وتفعيل إعدادات الربط'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* External Images & Videos (Media / CDN) Server Connection Card */}
      <div hidden={activeTab !== 'connection'} className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DFD7] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#0E7C5B] flex items-center justify-center shrink-0">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-[#121619]">
                ربط سيرفر الصور والفيديوهات (External Media / CDN Server)
              </h3>
              <p className="text-xs text-[#6B7280]">
                فصل صور المنتجات والفيديوهات عن قاعدة البيانات عبر خدمة تخزين سحابي سريعة (Cloudflare R2 أو Oracle Object Storage أو S3/CDN)
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(() => {
              const mediaSetupTarget = getMediaSetupTarget(mediaForm.provider, mediaForm.publicBaseUrl);
              return (
                <a
                  href={mediaSetupTarget.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-[#0E7C5B] text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{mediaSetupTarget.label}</span>
                </a>
              );
            })()}
            {mediaMeta?.configured && (
              <span className="text-[11px] font-bold text-[#0E7C5B] bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>سيرفر وسائط مربوط</span>
              </span>
            )}
          </div>
        </div>

        <form onSubmit={handleSaveMediaConfig} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#121619] block">مزود تخزين الصور والفيديوهات:</label>
              <select
                value={mediaForm.provider}
                onChange={e => setMediaForm({ ...mediaForm, provider: e.target.value as MediaServerProvider })}
                className="w-full px-3.5 py-2.5 text-xs bg-[#FAF9F6] border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden"
              >
                <option value="local">تخزين السيرفر المحلي (Local)</option>
                <option value="cloudflare_r2">Cloudflare R2 (موصى به)</option>
                <option value="oracle_object_storage">Oracle Cloud Object Storage</option>
                <option value="s3_compatible">S3-Compatible (MinIO / Wasabi / Backblaze)</option>
                <option value="custom_cdn">خادم صور وفيديوهات مخصص (Custom CDN)</option>
              </select>
            </div>

            <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
              <label className="text-xs font-bold text-[#121619] block">رابط العرض العام (Public Base URL):</label>
              <input
                type="url"
                dir="ltr"
                value={mediaForm.publicBaseUrl}
                onChange={e => setMediaForm({ ...mediaForm, publicBaseUrl: e.target.value })}
                placeholder="https://media.kanz-yemen.com"
                className="w-full px-3.5 py-2.5 text-xs bg-white border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden font-mono-num"
              />
              {mediaForm.publicBaseUrl.trim() && !isSafeHttpsUrl(mediaForm.publicBaseUrl) && (
                <p className="text-[11px] font-bold text-red-600">
                  يجب أن يبدأ الرابط بـ https:// بدون بيانات دخول.
                </p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
              <label className="text-xs font-bold text-[#121619] block">رابط نقطة الاتصال (S3 / Upload Endpoint):</label>
              <input
                type="url"
                dir="ltr"
                value={mediaForm.endpoint}
                onChange={e => setMediaForm({ ...mediaForm, endpoint: e.target.value })}
                placeholder="https://<account-id>.r2.cloudflarestorage.com"
                className="w-full px-3.5 py-2.5 text-xs bg-white border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden font-mono-num"
              />
              {mediaForm.endpoint.trim() && !isSafeHttpsUrl(mediaForm.endpoint) && (
                <p className="text-[11px] font-bold text-red-600">
                  يجب أن يبدأ الرابط بـ https:// بدون بيانات دخول.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#121619] block">اسم الحاوية (Bucket):</label>
              <input
                type="text"
                dir="ltr"
                value={mediaForm.bucket}
                onChange={e => setMediaForm({ ...mediaForm, bucket: e.target.value })}
                placeholder="kanz-media"
                className="w-full px-3.5 py-2.5 text-xs bg-white border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden font-mono-num"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#121619] block">المنطقة (Region):</label>
              <input
                type="text"
                dir="ltr"
                value={mediaForm.region}
                onChange={e => setMediaForm({ ...mediaForm, region: e.target.value })}
                placeholder="auto أو me-jeddah-1"
                className="w-full px-3.5 py-2.5 text-xs bg-white border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden font-mono-num"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#121619] block">مفتاح الوصول (Access Key ID):</label>
              <input
                type="text"
                dir="ltr"
                value={mediaForm.accessKeyId}
                onChange={e => setMediaForm({ ...mediaForm, accessKeyId: e.target.value })}
                placeholder="Access Key ID"
                className="w-full px-3.5 py-2.5 text-xs bg-white border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden font-mono-num"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-[#121619] block">المفتاح السري (Secret Key):</label>
                {mediaMeta?.hasSecretKey && !mediaForm.clearSecretKey && (
                  <button
                    type="button"
                    onClick={() => setMediaForm(prev => ({ ...prev, secretKey: '', clearSecretKey: true }))}
                    className="text-[11px] font-bold text-red-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>إزالة</span>
                  </button>
                )}
              </div>
              <input
                type="password"
                dir="ltr"
                value={mediaForm.secretKey}
                onChange={e => setMediaForm(prev => ({ ...prev, secretKey: e.target.value, clearSecretKey: false }))}
                placeholder={mediaMeta?.hasSecretKey && !mediaForm.clearSecretKey ? 'محفوظ — اتركه فارغاً لعدم التغيير' : 'أدخل Secret Key'}
                className="w-full px-3.5 py-2.5 text-xs bg-white border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden font-mono-num"
              />
              {mediaMeta?.hasSecretKey && !mediaForm.clearSecretKey && (
                <p className="text-[11px] text-[#0E7C5B] font-medium">
                  يوجد مفتاح سري محفوظ بأمان على السيرفر ولا يُصدَّر مع ملف JSON.
                </p>
              )}
              {mediaForm.clearSecretKey && (
                <p className="text-[11px] text-amber-700 font-medium">
                  سيتم حذف المفتاح السري المحفوظ عند الضغط على حفظ.
                </p>
              )}
            </div>
          </div>

          <p className="text-[11px] text-[#6B7280] leading-relaxed bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl p-3">
            ملاحظة: يتم حفظ المفتاح السري على السيرفر فقط ولا يظهر أو يُصدَّر داخل ملفات JSON. يُنصح باستخدام Cloudflare R2 أو Oracle Object Storage بدلاً من روابط MediaFire المباشرة لضمان سرعة عرض الصور وتشغيل الفيديوهات داخل المتجر.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E2DFD7]">
            <span className="text-[11px] text-[#6B7280]">
              {mediaMeta?.updatedAt
                ? `آخر تحديث: ${new Date(mediaMeta.updatedAt).toLocaleString('ar-YE')}${mediaMeta.updatedBy ? ` (${mediaMeta.updatedBy})` : ''}`
                : 'لم يتم حفظ إعدادات سيرفر وسائط خارجي بعد'}
            </span>
            <button
              type="submit"
              disabled={savingMedia}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0E7C5B] text-white hover:bg-[#0B6449] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-xs"
            >
              <HardDrive className="w-4 h-4" />
              <span>{savingMedia ? 'جاري الحفظ...' : 'حفظ إعدادات سيرفر الوسائط'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Database Tables Overview Grid */}
      <div hidden={activeTab !== 'overview'} className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs">
        <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#0E7C5B]" />
            <h3 className="font-bold text-sm sm:text-base text-[#121619]">
              سجلات وجداول قاعدة البيانات النشطة
            </h3>
          </div>
          <span className="text-xs text-[#6B7280]">مزامنة فورية وتدقيق مزدوج</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {Object.entries(TABLE_LABELS).map(([tableKey, info]) => {
            const count = status?.tableCounts?.[tableKey] ?? 0;
            return (
              <div
                key={tableKey}
                className="p-3 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl flex items-center justify-between gap-2 hover:border-[#0E7C5B]/40 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[11px] text-[#6B7280]">{info.group}</div>
                  <div className="text-xs font-bold text-[#121619] truncate">{info.label}</div>
                </div>
                <span className="font-mono-num font-bold text-sm px-2 py-0.5 rounded bg-white border border-[#D1CEC5] text-[#0E7C5B] shrink-0">
                  {count.toLocaleString('en-US')}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Import & Export Operations Section */}
      <div hidden={activeTab !== 'restore'} className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Export Card */}
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2.5 text-[#121619]">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#0E7C5B] flex items-center justify-center shrink-0">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base">تصدير نسخة احتياطية (JSON)</h3>
              <p className="text-xs text-[#6B7280]">ملف موقّع يحتوي على جميع الجداول والبيانات</p>
            </div>
          </div>

          <p className="text-xs text-[#4B5563] leading-relaxed">
            تتضمن النسخة الاحتياطية المصدرة كافة حسابات المستخدمين، المتاجر، المنتجات، باركودات الأصناف، والطلبات.
          </p>

          <button
            type="button"
            disabled={actionBusy === 'export'}
            onClick={handleExportBackup}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0E7C5B] text-white hover:bg-[#0B6449] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>تنزيل نسخة JSON الآن</span>
          </button>
        </div>

        {/* SQL Dump Export Card */}
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2.5 text-[#121619]">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base">تصدير تفريغ SQL (.sql)</h3>
              <p className="text-xs text-[#6B7280]">ملف SQL DDL وجمل INSERT لجميع الجداول</p>
            </div>
          </div>

          <p className="text-xs text-[#4B5563] leading-relaxed">
            تصدير كامل لقاعدة البيانات بصيغة سكربت SQL متوافق مع PostgreSQL وMySQL للاستيراد المباشر على أي سيرفر خارجي.
          </p>

          <button
            type="button"
            disabled={actionBusy === 'export-sql'}
            onClick={handleExportSql}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-700 text-white hover:bg-indigo-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>{actionBusy === 'export-sql' ? 'جاري التصدير...' : 'تنزيل ملف SQL للجهاز'}</span>
          </button>
        </div>

        {/* Import & Restore Card */}
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2.5 text-[#121619]">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-[#B4741E] flex items-center justify-center shrink-0">
              <UploadCloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base">استيراد واسترجاع (Restore)</h3>
              <p className="text-xs text-[#6B7280]">استرجاع من ملف نسخة احتياطية سابقة</p>
            </div>
          </div>

          <p className="text-xs text-[#4B5563] leading-relaxed">
            اختر ملف نسخة احتياطية بصيغة <code className="bg-[#FAF9F6] px-1 py-0.5 rounded border text-[#121619]">.json</code> مع نقطة استعادة أمان تلقائية.
          </p>

          <label className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-dashed border-[#B4741E] hover:bg-amber-50/50 text-[#B4741E] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors">
            <UploadCloud className="w-4 h-4" />
            <span>اختيار ملف النسخة (.json)</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleFileSelectForImport}
              className="hidden"
            />
          </label>

          <label className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-50 border border-dashed border-indigo-500 hover:bg-indigo-100 text-indigo-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors">
            <Database className="w-4 h-4" />
            <span>استعادة قاعدة البيانات من SQL</span>
            <input
              type="file"
              accept=".sql,text/sql,application/sql"
              onChange={handleSqlFileSelect}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Snapshots / Server-Side Restore Points */}
      <div hidden={activeTab !== 'restore'} className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2DFD7] pb-3">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-[#0E7C5B]" />
            <div>
              <h3 className="font-bold text-sm sm:text-base text-[#121619]">
                سجل نقاط الاستعادة والنسخ الاحتياطية الداخلية ({snapshots.length})
              </h3>
              <p className="text-xs text-[#6B7280]">
                نقاط الاستعادة المحفوظة على الخادم مع إمكانية الرجوع الفوري لأي نقطة بنقرة واحدة
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSnapshotModal(true)}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0E7C5B] text-white hover:bg-[#0B6449] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <FolderArchive className="w-4 h-4" />
            <span>إنشاء نقطة استعادة الآن</span>
          </button>
        </div>

        {snapshots.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#6B7280] space-y-2">
            <FolderArchive className="w-8 h-8 text-[#D1CEC5] mx-auto" />
            <p>لا توجد نقاط استعادة داخلية محفوظة بعد. يمكنك إنشاء نقطة الآن لتأمين حالة النظام.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#E2DFD7] border border-[#E2DFD7] rounded-xl overflow-hidden">
            {snapshots.map((snap) => (
              <div
                key={snap.id}
                className="p-3.5 bg-[#FAF9F6] hover:bg-white flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#121619]">{snap.description || 'نسخة احتياطية'}</span>
                    <span className="font-mono-num px-2 py-0.5 bg-white border border-[#D1CEC5] rounded text-[11px] text-[#4B5563]">
                      {snap.filename}
                    </span>
                    <span className="font-mono-num text-[11px] text-[#0E7C5B] font-bold">
                      {formatBytes(snap.sizeBytes)}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#6B7280] flex flex-wrap gap-3">
                    <span>التاريخ: {formatDate(snap.createdAt)}</span>
                    {snap.recordCounts && (
                      <span>
                        المحتوى: {snap.recordCounts.users || 0} مستخدم · {snap.recordCounts.stores || 0} متجر ·{' '}
                        {snap.recordCounts.products || 0} منتج · {snap.recordCounts.invoices || 0} فاتورة
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={actionBusy === `restore-${snap.filename}`}
                    onClick={() => setRestoreCandidate(snap)}
                    className="min-h-[36px] px-3 py-1.5 bg-[#0E7C5B] text-white font-bold rounded-lg hover:bg-[#0B6449] cursor-pointer disabled:opacity-60"
                  >
                    استرجاع هذه النسخة
                  </button>

                  <button
                    type="button"
                    disabled={actionBusy === `download-${snap.filename}`}
                    onClick={() => handleDownloadSnapshot(snap)}
                    className="min-h-[36px] px-3 py-1.5 bg-white border border-[#D1CEC5] text-[#121619] font-bold rounded-lg hover:bg-[#FAF9F6] flex items-center gap-1 cursor-pointer disabled:opacity-60"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5 text-[#6B7280]" />
                    <span>{actionBusy === `download-${snap.filename}` ? 'جاري...' : 'تنزيل'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={actionBusy === `delete-${snap.filename}`}
                    onClick={() => setDeleteCandidate(snap)}
                    aria-label={`حذف النسخة الاحتياطية ${snap.filename}`}
                    className="min-h-[36px] min-w-[36px] p-2 bg-white border border-red-200 text-red-600 rounded-lg hover:bg-red-50 flex items-center justify-center cursor-pointer disabled:opacity-60"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Snapshot Creation Modal */}
      {showSnapshotModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-[#F7F6F2] border border-[#E2DFD7] rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-2xl text-right">
            <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
              <h3 className="font-bold text-base text-[#121619]">إنشاء نقطة استعادة فورية</h3>
              <button
                type="button"
                onClick={() => setShowSnapshotModal(false)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#121619] block">وصف أو سبب أخذ النسخة:</label>
              <input
                type="text"
                value={snapshotDesc}
                onChange={(e) => setSnapshotDesc(e.target.value)}
                placeholder="مثال: نسخة احتياطية قبل تصفية الحسابات أو ترقية الأصناف"
                className="w-full px-3.5 py-2.5 text-xs bg-white border border-[#D1CEC5] rounded-xl focus:border-[#0E7C5B] focus:outline-hidden"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#121619] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={compressSnapshot}
                onChange={(e) => setCompressSnapshot(e.target.checked)}
                className="accent-[#0E7C5B] w-4 h-4 rounded"
              />
              <span>حفظ النسخة مضغوطة (Gzip .json.gz) لتقليل المساحة بنسبة كبيرة</span>
            </label>

            <p className="text-[11px] text-[#6B7280]">
              سيتم حفظ لقطة كاملة لقاعدة البيانات في مجلد النسخ الاحتياطية الآمن مع إمكانية استرجاعها بضغطة زر واحدة.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2DFD7]">
              <button
                type="button"
                onClick={() => setShowSnapshotModal(false)}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-white border border-[#D1CEC5] text-[#4B5563] text-xs font-bold hover:bg-[#FAF9F6] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={actionBusy === 'create-snapshot'}
                onClick={handleCreateSnapshot}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#0B6449] cursor-pointer disabled:opacity-60"
              >
                {actionBusy === 'create-snapshot' ? 'جاري الحفظ...' : 'حفظ نقطة الاستعادة'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Snapshot Restore Confirmation Modal */}
      {restoreCandidate && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-red-200 rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-2xl text-right">
            <div className="flex items-center gap-2 text-red-600 font-bold text-base border-b border-gray-100 pb-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>تأكيد استرجاع قاعدة البيانات</span>
            </div>

            <p className="text-xs text-[#4B5563] leading-relaxed">
              أنت على وشك استرجاع قاعدة البيانات من النسخة:
              <br />
              <strong className="text-[#121619] font-mono-num">{restoreCandidate.filename}</strong>
              <br />
              ({restoreCandidate.description})
            </p>

            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-[#0E7C5B]" />
                <span>حماية تلقائية:</span>
              </div>
              <p className="text-[11px]">
                سيقوم النظام تلقائياً بإنشاء نقطة استعادة فورية للحالة الحالية قبل تطبيق الاسترجاع لتجنب أي فقدان للبيانات.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setRestoreCandidate(null)}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-gray-100 text-[#4B5563] text-xs font-bold hover:bg-gray-200 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={actionBusy === `restore-${restoreCandidate.filename}`}
                onClick={handleRestoreSnapshot}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer disabled:opacity-60"
              >
                {actionBusy === `restore-${restoreCandidate.filename}` ? 'جاري الاسترجاع...' : 'تأكيد واسترجاع الآن'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* External SQL Restore Confirmation Modal */}
      {showSqlRestoreConfirm && sqlRestoreCandidate && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div className="bg-white border border-indigo-300 rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-2xl text-right">
            <div className="flex items-center gap-2 text-indigo-700 font-bold text-base border-b border-gray-100 pb-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>تأكيد استعادة قاعدة البيانات من SQL</span>
            </div>

            <p className="text-xs text-[#4B5563] leading-relaxed">
              سيتم تنفيذ ملف <strong className="text-[#121619]">{sqlRestoreCandidate.filename}</strong> على قاعدة PostgreSQL الخارجية داخل معاملة آمنة.
            </p>

            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
              يتم إنشاء نقطة JSON احتياطية للحالة الحالية قبل الاستعادة، وتُتراجع أي تغييرات عند فشل تنفيذ الملف.
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => {
                  setShowSqlRestoreConfirm(false);
                  setSqlRestoreCandidate(null);
                }}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-gray-100 text-[#4B5563] text-xs font-bold hover:bg-gray-200 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={actionBusy === 'restore-sql'}
                onClick={handleApplySqlRestore}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-indigo-700 text-white text-xs font-bold hover:bg-indigo-800 cursor-pointer disabled:opacity-60"
              >
                {actionBusy === 'restore-sql' ? 'جاري الاستعادة...' : 'تأكيد استعادة SQL'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* External JSON Import Confirmation Modal */}
      {showImportConfirm && importCandidate && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-amber-300 rounded-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-2xl text-right">
            <div className="flex items-center gap-2 text-[#B4741E] font-bold text-base border-b border-gray-100 pb-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>معاينة وتأكيد استيراد ملف النسخة الاحتياطية</span>
            </div>

            <div className="space-y-2 text-xs">
              <p className="text-[#4B5563]">
                تم فحص ملف النسخة الاحتياطية (<strong className="text-[#121619]">{importCandidate.file.name}</strong>) بنجاح.
                فيما يلي ملخص السجلات التي سيتم استرجاعها وتطبيقها:
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl font-mono-num">
                <div>
                  <span className="text-[#6B7280] block text-[11px]">المستخدمون:</span>
                  <span className="font-bold text-[#121619]">{importCandidate.summary.users}</span>
                </div>
                <div>
                  <span className="text-[#6B7280] block text-[11px]">المتاجر:</span>
                  <span className="font-bold text-[#121619]">{importCandidate.summary.stores}</span>
                </div>
                <div>
                  <span className="text-[#6B7280] block text-[11px]">المنتجات:</span>
                  <span className="font-bold text-[#121619]">{importCandidate.summary.products}</span>
                </div>
                <div>
                  <span className="text-[#6B7280] block text-[11px]">الطلبات:</span>
                  <span className="font-bold text-[#121619]">{importCandidate.summary.orders}</span>
                </div>
                <div>
                  <span className="text-[#6B7280] block text-[11px]">الفواتير:</span>
                  <span className="font-bold text-[#121619]">{importCandidate.summary.invoices}</span>
                </div>
              </div>
            </div>

            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
              ✓ سيتم إنشاء نقطة استعادة أمان تلقائية للبيانات الحالية قبل الاستيراد مباشرة.
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => {
                  setShowImportConfirm(false);
                  setImportCandidate(null);
                }}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-gray-100 text-[#4B5563] text-xs font-bold hover:bg-gray-200 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={actionBusy === 'import'}
                onClick={handleApplyImport}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#0B6449] cursor-pointer disabled:opacity-60"
              >
                {actionBusy === 'import' ? 'جاري الاستيراد والتطبيق...' : 'تأكيد واسترجاع البيانات الآن'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Snapshot Delete Confirmation Modal */}
      {deleteCandidate && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-red-200 rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 space-y-4 shadow-2xl text-right">
            <div className="flex items-center gap-2 text-red-600 font-bold text-base border-b border-gray-100 pb-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>تأكيد حذف نقطة الاستعادة</span>
            </div>

            <p className="text-xs text-[#4B5563] leading-relaxed">
              هل أنت متأكد من حذف نقطة الاستعادة التالية نهائياً؟
              <br />
              <strong className="text-[#121619] font-mono-num">{deleteCandidate.filename}</strong>
              {deleteCandidate.description ? ` — (${deleteCandidate.description})` : ''}
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setDeleteCandidate(null)}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-gray-100 text-[#4B5563] text-xs font-bold hover:bg-gray-200 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={actionBusy === `delete-${deleteCandidate.filename}`}
                onClick={handleDeleteSnapshot}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer disabled:opacity-60"
              >
                {actionBusy === `delete-${deleteCandidate.filename}` ? 'جاري الحذف...' : 'تأكيد الحذف'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
