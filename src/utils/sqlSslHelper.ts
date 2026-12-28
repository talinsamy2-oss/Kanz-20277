export type SqlSslMode = 'disable' | 'require' | 'verify-ca' | 'verify-full';

export const SQL_SSL_MODES: readonly SqlSslMode[] = [
  'disable',
  'require',
  'verify-ca',
  'verify-full',
] as const;

export function normalizeSqlSslMode(mode?: string | null): SqlSslMode {
  const clean = String(mode || '').trim().toLowerCase();
  if (clean === 'require' || clean === 'verify-ca' || clean === 'verify-full') {
    return clean;
  }
  return 'disable';
}

/**
 * Normalizes single-line or escaped PEM X.509 certificate chains into standard
 * 64-character wrapped PEM blocks required by Node.js tls / pg.
 */
export function normalizePemCertificate(raw?: string | null): string {
  if (!raw) return '';
  const unescaped = String(raw).replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').trim();
  if (!unescaped) return '';

  const blockRegex = /-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/g;
  const normalizedBlocks: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(unescaped)) !== null) {
    const body = match[1].replace(/[^A-Za-z0-9+/=]/g, '');
    if (!body) continue;
    const lines = body.match(/.{1,64}/g) || [];
    normalizedBlocks.push(
      `-----BEGIN CERTIFICATE-----\n${lines.join('\n')}\n-----END CERTIFICATE-----`
    );
  }

  return normalizedBlocks.length > 0 ? `${normalizedBlocks.join('\n')}\n` : '';
}

export function hasValidPemEnvelope(raw?: string | null): boolean {
  const normalized = normalizePemCertificate(raw);
  if (!normalized) return false;
  const body = normalized
    .replace(/-----BEGIN CERTIFICATE-----/g, '')
    .replace(/-----END CERTIFICATE-----/g, '')
    .replace(/\s+/g, '');
  return body.length >= 64;
}
