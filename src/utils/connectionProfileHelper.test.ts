import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConnectionProfileExport,
  getDatabaseSetupTarget,
  getMediaSetupTarget,
  isSafeHttpsUrl,
  parseConnectionProfileImport,
} from './connectionProfileHelper.ts';

test('buildConnectionProfileExport strips secrets and normalizes fields', () => {
  const bundle = buildConnectionProfileExport({
    sql: {
      driver: 'postgresql',
      host: 'db.example.com',
      port: '5432',
      database: 'kanz_yemen',
      user: 'kanz_app',
      sslMode: 'verify-ca',
      sslCa: '',
    },
    media: {
      provider: 'cloudflare_r2',
      publicBaseUrl: 'https://media.kanzyemen.com/',
      endpoint: 'https://account.r2.cloudflarestorage.com/',
      bucket: 'kanz-media',
      region: 'auto',
      accessKeyId: 'AKIA_PUBLIC_ID',
    },
    nowIso: '2026-12-27T12:00:00.000Z',
  });

  assert.equal(bundle.format, 'kanz-connection-profile');
  assert.equal(bundle.includesSecrets, false);
  assert.equal('password' in (bundle.sql as unknown as Record<string, unknown>), false);
  assert.equal('secretKey' in (bundle.media as unknown as Record<string, unknown>), false);
  assert.equal(bundle.media.publicBaseUrl, 'https://media.kanzyemen.com');
  assert.equal(bundle.media.endpoint, 'https://account.r2.cloudflarestorage.com');
});

test('parseConnectionProfileImport accepts valid bundles and rejects unsafe URLs or bad ports', () => {
  const valid = JSON.stringify({
    format: 'kanz-connection-profile',
    version: 1,
    sql: {
      driver: 'postgresql',
      host: '129.151.10.20',
      port: '5432',
      database: 'kanz_yemen',
      user: 'kanz_app',
      password: 'SHOULD_BE_IGNORED',
      sslMode: 'require',
    },
    media: {
      provider: 'cloudflare_r2',
      publicBaseUrl: 'https://cdn.kanzyemen.com',
      endpoint: 'https://acc.r2.cloudflarestorage.com',
      bucket: 'kanz-media',
      secretKey: 'SHOULD_BE_IGNORED',
    },
  });

  const parsed = parseConnectionProfileImport(valid);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.profile.sql.host, '129.151.10.20');
    assert.equal(parsed.profile.media.bucket, 'kanz-media');
    assert.equal('password' in (parsed.profile.sql as unknown as Record<string, unknown>), false);
  }

  const badUrl = parseConnectionProfileImport(
    JSON.stringify({ sql: { host: 'db.x.com', port: '5432' }, media: { publicBaseUrl: 'http://bad.example.com' } })
  );
  assert.equal(badUrl.ok, false);

  const badPort = parseConnectionProfileImport(
    JSON.stringify({ sql: { host: 'db.x.com', port: '99999' } })
  );
  assert.equal(badPort.ok, false);

  assert.equal(isSafeHttpsUrl('https://user:pass@cdn.example.com'), false);
  assert.equal(isSafeHttpsUrl('https://cdn.example.com/assets'), true);
});

test('getDatabaseSetupTarget and getMediaSetupTarget return safe HTTPS setup links', () => {
  assert.equal(getDatabaseSetupTarget('postgresql').url, 'https://cloud.oracle.com/');
  assert.equal(getDatabaseSetupTarget('mssql').url, 'https://azure.microsoft.com/en-us/products/azure-sql/database');
  assert.equal(getDatabaseSetupTarget('sqlite').url, 'https://turso.tech/');

  assert.equal(
    getMediaSetupTarget('cloudflare_r2').url,
    'https://dash.cloudflare.com/?to=/:account/r2/overview'
  );
  assert.equal(
    getMediaSetupTarget('oracle_object_storage').url,
    'https://cloud.oracle.com/object-storage/buckets'
  );
  assert.equal(
    getMediaSetupTarget('custom_cdn', 'https://media.kanzyemen.com').url,
    'https://media.kanzyemen.com'
  );
  assert.equal(
    getMediaSetupTarget('custom_cdn', 'javascript:alert(1)').url,
    'https://dash.cloudflare.com/?to=/:account/r2/overview'
  );
});

