import React, { useCallback, useEffect, useState } from 'react';
import { Download, Smartphone, RefreshCw, Package, AlertCircle, CheckCircle2, ExternalLink } from 'lucide-react';
import { KANZ_APK_PACKAGE_ID, KANZ_APK_VERSION } from '../../utils/apkHelper';

interface ApkInfoResponse {
  available: boolean;
  downloadUrl: string | null;
  source: string;
  packageId: string;
  versionName: string;
  webApkReady?: boolean;
  fileSizeBytes?: number | null;
  fileModifiedAt?: string | null;
  localFilePresent?: boolean;
  buildInstructions?: {
    githubActions: string;
    localScript: string;
    docs: string;
  };
}

function formatBytes(n?: number | null): string {
  if (!n || n <= 0) return '—';
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} ك.ب`;
  return `${(n / (1024 * 1024)).toFixed(2)} م.ب`;
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('ar-YE', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export const AndroidApkPanel: React.FC<{
  /** When true, shows admin-only controls (trigger build). */
  isAdmin?: boolean;
  className?: string;
  compact?: boolean;
}> = ({ isAdmin = false, className = '', compact = false }) => {
  const [info, setInfo] = useState<ApkInfoResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadInfo = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch('/api/app/apk-info', { credentials: 'include' });
      if (!res.ok) throw new Error('تعذر جلب معلومات التطبيق');
      const data = (await res.json()) as ApkInfoResponse;
      setInfo(data);
    } catch (e) {
      setInfo(null);
      setMessage({
        type: 'err',
        text: e instanceof Error ? e.message : 'خطأ في الاتصال',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInfo();
  }, [loadInfo]);

  const handleDownload = () => {
    // Direct navigation forces browser / Android to download the APK
    window.location.href = '/api/app/download.apk';
  };

  const handleTriggerBuild = async () => {
    if (!isAdmin) return;
    setTriggering(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/apk/trigger-build', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          liveUrl: window.location.origin,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error || data.manual || 'تعذر تشغيل البناء على GitHub'
        );
      }
      setMessage({
        type: 'ok',
        text:
          data.message ||
          'تم إرسال طلب البناء. بعد اكتماله ضع الملف في public/kanz-al-yemen.apk',
      });
    } catch (e) {
      setMessage({
        type: 'err',
        text: e instanceof Error ? e.message : 'فشل طلب البناء',
      });
    } finally {
      setTriggering(false);
    }
  };

  const available = Boolean(info?.available || info?.localFilePresent);
  const version = info?.versionName || KANZ_APK_VERSION;
  const packageId = info?.packageId || KANZ_APK_PACKAGE_ID;

  return (
    <div
      className={`rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden ${className}`}
      dir="rtl"
    >
      <div className="bg-gradient-to-l from-emerald-700 to-teal-800 px-4 py-3 text-white flex items-center gap-3">
        <div className="rounded-xl bg-white/15 p-2">
          <Smartphone className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-bold text-sm sm:text-base">تطبيق أندرويد (APK)</h3>
          {!compact && (
            <p className="text-xs text-emerald-100/90 mt-0.5">
              حمّل التطبيق كاملاً على هاتفك أو ابنِ نسخة جديدة
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void loadInfo()}
          className="rounded-lg bg-white/10 hover:bg-white/20 p-2 transition"
          title="تحديث الحالة"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="p-4 space-y-4">
        {/* Status */}
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl bg-stone-50 border border-stone-100 p-3">
            <div className="text-stone-500 text-xs mb-1">الحالة</div>
            <div className="flex items-center gap-1.5 font-semibold">
              {loading ? (
                <span className="text-stone-400">جاري الفحص…</span>
              ) : available ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span className="text-emerald-700">متوفر للتحميل</span>
                </>
              ) : (
                <>
                  <AlertCircle className="h-4 w-4 text-amber-600" />
                  <span className="text-amber-700">غير مرفق بعد</span>
                </>
              )}
            </div>
          </div>
          <div className="rounded-xl bg-stone-50 border border-stone-100 p-3">
            <div className="text-stone-500 text-xs mb-1">الإصدار</div>
            <div className="font-semibold text-stone-800 font-mono-num">
              {version}
            </div>
          </div>
          <div className="rounded-xl bg-stone-50 border border-stone-100 p-3">
            <div className="text-stone-500 text-xs mb-1">الحزمة</div>
            <div className="font-medium text-stone-700 text-xs break-all font-mono-num">
              {packageId}
            </div>
          </div>
          <div className="rounded-xl bg-stone-50 border border-stone-100 p-3">
            <div className="text-stone-500 text-xs mb-1">الحجم</div>
            <div className="font-semibold text-stone-800 font-mono-num">
              {formatBytes(info?.fileSizeBytes)}
            </div>
          </div>
        </div>

        {info?.fileModifiedAt && (
          <p className="text-xs text-stone-500">
            آخر تحديث للملف: {formatDate(info.fileModifiedAt)}
          </p>
        )}

        {/* Download */}
        <button
          type="button"
          onClick={handleDownload}
          disabled={!available && !loading}
          className={`w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-bold transition shadow-sm
            ${
              available
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-stone-200 text-stone-500 cursor-not-allowed'
            }`}
        >
          <Download className="h-5 w-5" />
          {available
            ? 'تحميل تطبيق أندرويد (APK) على الهاتف'
            : 'لا يوجد ملف APK جاهز حالياً'}
        </button>

        {message && (
          <div
            className={`rounded-xl px-3 py-2.5 text-sm ${
              message.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-100'
                : 'bg-red-50 text-red-800 border border-red-100'
            }`}
          >
            {message.text}
          </div>
        )}

        {/* Admin controls */}
        {isAdmin && (
          <div className="border-t border-stone-100 pt-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-stone-700">
              <Package className="h-4 w-4" />
              أدوات الإدارة
            </div>
            <p className="text-xs text-stone-500 leading-relaxed">
              البناء يتم عبر GitHub Actions (Bubblewrap). بعد انتهاء البناء حمّل الـ
              Artifact وضع الملف باسم <code className="font-mono-num">kanz-al-yemen.apk</code> داخل
              مجلد <code className="font-mono-num">public/</code> ثم أعد تحميل الصفحة.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => void handleTriggerBuild()}
                disabled={triggering}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 px-3 py-2.5 text-sm font-medium text-stone-800 transition disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${triggering ? 'animate-spin' : ''}`} />
                {triggering ? 'جاري إرسال طلب البناء…' : 'تشغيل بناء APK عبر GitHub'}
              </button>
              <a
                href="https://github.com/talinsamy2-oss/Kanz-202/actions/workflows/build-android-apk.yml"
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 flex items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 px-3 py-2.5 text-sm font-medium text-teal-900 transition"
              >
                <ExternalLink className="h-4 w-4" />
                فتح Actions
              </a>
            </div>
            <p className="text-[11px] text-stone-400">
              لتشغيل البناء من هنا تحتاج إلى تعيين <code>GITHUB_TOKEN</code> أو{' '}
              <code>GH_PAT</code> في بيئة الخادم (صلاحية <code>actions:write</code>).
            </p>
          </div>
        )}

        {!isAdmin && !available && (
          <p className="text-xs text-stone-500 text-center">
            يمكنك أيضاً تثبيت التطبيق كتطبيق ويب (PWA) من قائمة المتصفح «إضافة إلى الشاشة
            الرئيسية».
          </p>
        )}
      </div>
    </div>
  );
};

export default AndroidApkPanel;
