export interface ApkPackageInfo {
  available: boolean;
  downloadUrl: string | null;
  source: 'static_file' | 'env_url' | 'admin_config' | 'pwa_fallback';
  packageId: string;
  versionName: string;
  webApkReady: boolean;
}

export const KANZ_APK_PACKAGE_ID = 'com.kanzalyemen.app';
export const WASLA_APK_PACKAGE_ID = KANZ_APK_PACKAGE_ID;
export const KANZ_APK_VERSION = '1.1.0';
export const WASLA_APK_VERSION = KANZ_APK_VERSION;

/**
 * Validates that an APK download link is either a safe root-relative path
 * (starting with single `/`, no `..` traversal) or an explicit `https://` URL
 * (plus localhost `http://` for local development testing).
 * Rejects `javascript:`, `data:`, `vbscript:`, `file:`, and arbitrary insecure HTTP links.
 */
export function isValidApkDownloadUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1024) return false;

  // Reject whitespace or control characters inside URL
  if (/[\u0000-\u001F\u007F\s]/.test(trimmed)) return false;

  // Allow safe root-relative static paths (e.g., /kanz-al-yemen.apk or /downloads/app.apk)
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) return false;
    if (trimmed.includes('..') || trimmed.includes('\\')) return false;
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return Boolean(parsed.hostname);
    }
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function normalizeApkDownloadUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  return isValidApkDownloadUrl(trimmed) ? trimmed : '';
}

export function resolveApkDownloadState(params: {
  adminConfigUrl?: string | null;
  envUrl?: string | null;
  localStaticPath?: string | null;
}): ApkPackageInfo {
  const adminUrl = normalizeApkDownloadUrl(params.adminConfigUrl);
  if (adminUrl) {
    return {
      available: true,
      downloadUrl: adminUrl,
      source: 'admin_config',
      packageId: WASLA_APK_PACKAGE_ID,
      versionName: WASLA_APK_VERSION,
      webApkReady: true,
    };
  }

  const envUrl = normalizeApkDownloadUrl(params.envUrl);
  if (envUrl) {
    return {
      available: true,
      downloadUrl: envUrl,
      source: 'env_url',
      packageId: WASLA_APK_PACKAGE_ID,
      versionName: WASLA_APK_VERSION,
      webApkReady: true,
    };
  }

  const staticPath = normalizeApkDownloadUrl(params.localStaticPath);
  if (staticPath) {
    return {
      available: true,
      downloadUrl: staticPath,
      source: 'static_file',
      packageId: WASLA_APK_PACKAGE_ID,
      versionName: WASLA_APK_VERSION,
      webApkReady: true,
    };
  }

  return {
    available: false,
    downloadUrl: null,
    source: 'pwa_fallback',
    packageId: WASLA_APK_PACKAGE_ID,
    versionName: WASLA_APK_VERSION,
    webApkReady: true,
  };
}

/**
 * Verifies the first 4 bytes match standard ZIP/APK magic signature (`PK\x03\x04`).
 */
export function isValidApkMagicHeader(bytes: Uint8Array | Buffer): boolean {
  if (!bytes || bytes.length < 4) return false;
  return (
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}
