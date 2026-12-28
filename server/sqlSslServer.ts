import fs from 'node:fs';
import path from 'node:path';
import { X509Certificate } from 'node:crypto';
import type { ConnectionOptions } from 'node:tls';
import {
  normalizePemCertificate,
  normalizeSqlSslMode,
  type SqlSslMode,
} from '../src/utils/sqlSslHelper';

export interface ParsedCertificateMetadata {
  subject: string;
  issuer: string;
  validFrom: string;
  validTo: string;
  fingerprint256: string;
  expired: boolean;
}

export type CertificateInspectionResult =
  | {
      valid: true;
      pem: string;
      metadata: ParsedCertificateMetadata;
    }
  | {
      valid: false;
      error: string;
    };

export function inspectPemCertificateServer(raw?: string | null): CertificateInspectionResult {
  const pem = normalizePemCertificate(raw);
  if (!pem) {
    return {
      valid: false,
      error:
        'صيغة شهادة الاتصال غير صالحة. يجب أن تبدأ الشهادة بـ -----BEGIN CERTIFICATE----- وتنتهي بـ -----END CERTIFICATE-----.',
    };
  }

  try {
    const cert = new X509Certificate(pem);
    const validToMs = Date.parse(cert.validTo);
    const expired = Number.isFinite(validToMs) ? validToMs <= Date.now() : false;
    return {
      valid: true,
      pem,
      metadata: {
        subject: cert.subject.replace(/\n+/g, ', ').trim(),
        issuer: cert.issuer.replace(/\n+/g, ', ').trim(),
        validFrom: cert.validFrom,
        validTo: cert.validTo,
        fingerprint256: cert.fingerprint256,
        expired,
      },
    };
  } catch {
    return {
      valid: false,
      error: 'تعذر قراءة شهادة الاتصال X.509. تأكد من نسخ كامل نص الشهادة بشكل صحيح.',
    };
  }
}

export function getDefaultSqlCaFilePath(): string {
  return path.resolve(process.cwd(), 'data', 'sql-ca.pem');
}

export function resolveSqlCaCertificate(options?: {
  explicitCa?: string | null;
  caFilePath?: string;
}): string {
  const explicit = normalizePemCertificate(options?.explicitCa);
  if (explicit) return explicit;

  const envInline = normalizePemCertificate(process.env.SQL_SSL_CA);
  if (envInline) return envInline;

  const candidatePaths = [
    process.env.SQL_SSL_CA_PATH,
    process.env.PGSSLROOTCERT,
    options?.caFilePath,
    getDefaultSqlCaFilePath(),
  ].filter((p): p is string => Boolean(p && p.trim()));

  for (const filePath of candidatePaths) {
    try {
      const resolved = path.resolve(filePath.trim());
      if (fs.existsSync(resolved)) {
        const content = fs.readFileSync(resolved, 'utf-8');
        const normalized = normalizePemCertificate(content);
        if (normalized) return normalized;
      }
    } catch {
      // Ignore unreadable candidate path
    }
  }

  return '';
}

export function buildPgSslOptions(params: {
  sslMode?: string | null;
  sslCa?: string | null;
  caFilePath?: string;
}): false | ConnectionOptions {
  const mode: SqlSslMode = normalizeSqlSslMode(params.sslMode ?? process.env.SQL_SSL_MODE);
  if (mode === 'disable') {
    return false;
  }

  const ca = resolveSqlCaCertificate({
    explicitCa: params.sslCa,
    caFilePath: params.caFilePath,
  });

  if (mode === 'verify-full') {
    return ca
      ? { rejectUnauthorized: true, ca }
      : { rejectUnauthorized: true };
  }

  if (mode === 'verify-ca') {
    return ca
      ? {
          rejectUnauthorized: true,
          ca,
          checkServerIdentity: () => undefined,
        }
      : {
          rejectUnauthorized: true,
          checkServerIdentity: () => undefined,
        };
  }

  // mode === 'require': encrypted TLS; if custom CA is provided verify against it, otherwise accept server cert
  if (ca) {
    return {
      rejectUnauthorized: true,
      ca,
      checkServerIdentity: () => undefined,
    };
  }
  return {
    rejectUnauthorized: false,
  };
}
