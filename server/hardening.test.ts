import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildIdIndex,
  chunkArray,
  escapeSqlComment,
  escapeSqlIdentifier,
  escapeSqlLiteral,
  groupByKey,
  isAllowedMutationOrigin,
  isSafeMediaValue,
  resolveSafeBackupPath,
  tailLinesFromFile,
  validateSqlRestoreScript,
} from './hardening';
import {
  SessionManager,
  SlidingWindowRateLimiter,
  hashPasswordAsync,
  sanitizeInputDeep,
  verifyPasswordAsync,
} from './security';
import { RevisionPayloadCache } from './dbPerformanceEngine';

test('isAllowedMutationOrigin permits same-origin and custom-header calls, blocks cross-origin', () => {
  assert.equal(
    isAllowedMutationOrigin({
      origin: 'https://app.kanz.example',
      host: 'app.kanz.example',
    }),
    true
  );
  assert.equal(
    isAllowedMutationOrigin({
      origin: 'https://app.kanz.example',
      forwardedHost: 'app.kanz.example',
    }),
    true
  );
  assert.equal(
    isAllowedMutationOrigin({
      origin: 'https://evil.example',
      host: 'app.kanz.example',
    }),
    false
  );
  assert.equal(
    isAllowedMutationOrigin({
      origin: 'https://evil.example',
      host: 'app.kanz.example',
      hasCustomHeader: true,
    }),
    true
  );
  assert.equal(
    isAllowedMutationOrigin({
      origin: 'javascript:alert(1)',
      host: 'app.kanz.example',
    }),
    false
  );
  assert.equal(
    isAllowedMutationOrigin({
      origin: 'http://localhost:8080',
      host: 'localhost:3000',
      forwardedHost: 'localhost',
    }),
    true
  );
  assert.equal(
    isAllowedMutationOrigin({
      origin: 'https://preview.kanz.example',
      host: 'localhost:3000',
      extraAllowedOrigins: ['https://preview.kanz.example'],
    }),
    true
  );
});

test('resolveSafeBackupPath confines paths strictly inside base directory', () => {
  const base = path.resolve('/tmp/kanz-backups-test');
  const okRel = resolveSafeBackupPath('daily', base);
  assert.equal(okRel.ok, true);
  if (okRel.ok) {
    assert.equal(okRel.resolved, path.join(base, 'daily'));
  }

  assert.equal(resolveSafeBackupPath('../../etc', base).ok, false);
  assert.equal(resolveSafeBackupPath('/etc/passwd', base).ok, false);
  assert.equal(resolveSafeBackupPath('bad\0path', base).ok, false);
  assert.equal(resolveSafeBackupPath('   ', base).ok, false);
});

test('SQL escaping helpers guard identifiers, comments, numbers, and backslashes', () => {
  assert.equal(escapeSqlIdentifier('col"name'), '"col""name"');
  assert.equal(escapeSqlComment('Ali\nDELETE FROM users;--'), 'Ali DELETE FROM users;--');
  assert.equal(escapeSqlLiteral(NaN), 'NULL');
  assert.equal(escapeSqlLiteral(Infinity), 'NULL');
  assert.equal(escapeSqlLiteral("O'Reilly"), "'O''Reilly'");
  assert.equal(escapeSqlLiteral('a\\b'), "E'a\\\\b'");
  assert.equal(escapeSqlLiteral(true), 'TRUE');
});

test('validateSqlRestoreScript accepts valid dump lines and rejects unsafe SQL', () => {
  const validDump = [
    '-- Kanz dump',
    'DELETE FROM "users";',
    `INSERT INTO "users" ("id", "name") VALUES ('u1', 'أحمد');`,
  ].join('\n');
  const valid = validateSqlRestoreScript(validDump);
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.statements.length, 2);
  }

  assert.equal(validateSqlRestoreScript('DROP TABLE "users";').ok, false);
  assert.equal(validateSqlRestoreScript('DELETE FROM "unknown_table";').ok, false);
  assert.equal(
    validateSqlRestoreScript(`INSERT INTO "users" ("id") VALUES ((SELECT 1));`).ok,
    false
  );
  assert.equal(
    validateSqlRestoreScript(`INSERT INTO "users" ("id") VALUES (pg_read_file('/etc/passwd'));`).ok,
    false
  );
  assert.equal(
    validateSqlRestoreScript(`DELETE FROM "users"; DROP TABLE "stores";`).ok,
    false
  );
  assert.equal(
    validateSqlRestoreScript(`INSERT INTO "users" ("id") VALUES ($$evil$$);`).ok,
    false
  );
});

test('media sanitization rejects SVG and script data URLs while preserving safe raster images', () => {
  assert.equal(isSafeMediaValue('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeMediaValue('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeMediaValue('data:image/png;base64,iVBORw0KGgo='), true);

  const sanitized = sanitizeInputDeep({
    badSvg: 'data:image/svg+xml;base64,PHN2Zz4=',
    goodPng: 'data:image/png;base64,iVBORw0KGgo=',
    note: '<b>مرحباً</b>',
  });
  assert.equal(sanitized.badSvg, '');
  assert.equal(sanitized.goodPng, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(sanitized.note, 'مرحباً');
});

test('SessionManager and SlidingWindowRateLimiter prune expired records and cap size', () => {
  const sm = new SessionManager('test-secret-key-123456', {
    maxSessions: 3,
    cleanupIntervalMs: 0,
  });
  const s1 = sm.createSession('u1');
  sm.createSession('u2');
  sm.createSession('u3');
  sm.createSession('u4');
  assert.equal(sm.size, 3);
  assert.equal(sm.verifyToken(s1.token), null);
  assert.equal(sm.pruneExpired(Date.now() + 48 * 3600_000), 3);
  assert.equal(sm.size, 0);
  sm.dispose();

  const rl = new SlidingWindowRateLimiter({
    maxKeys: 3,
    cleanupIntervalMs: 0,
    defaultMaxAgeMs: 1000,
  });
  assert.equal(rl.consume('k1', 2, 1000), true);
  assert.equal(rl.consume('k2', 2, 1000), true);
  assert.equal(rl.consume('k3', 2, 1000), true);
  assert.equal(rl.consume('k4', 2, 1000), true);
  assert.equal(rl.size, 3);
  assert.equal(rl.pruneExpired(1000, Date.now() + 5000), 3);
  assert.equal(rl.size, 0);
  rl.dispose();
});

test('RevisionPayloadCache enforces total byte budget and async scrypt verifies accurately', async () => {
  const cache = new RevisionPayloadCache(10, 2500);
  cache.getOrCompute('a', 1, () => ({ text: 'x'.repeat(1200) }));
  cache.getOrCompute('b', 1, () => ({ text: 'y'.repeat(1200) }));
  cache.getOrCompute('c', 1, () => ({ text: 'z'.repeat(1200) }));
  const summary = cache.getSummary();
  assert.ok(summary.totalBytes <= 2500);
  assert.ok(summary.evictions >= 1);

  const hash = await hashPasswordAsync('StrongPass#2026!');
  assert.equal(await verifyPasswordAsync('StrongPass#2026!', hash), true);
  assert.equal(await verifyPasswordAsync('WrongPass', hash), false);
});

test('index, chunk, and tailLinesFromFile helpers work reliably', async () => {
  const rows = [
    { id: '1', group: 'a' },
    { id: '2', group: 'a' },
    { id: '3', group: 'b' },
  ];
  assert.equal(buildIdIndex(rows).get('2')?.group, 'a');
  assert.equal(groupByKey(rows, (r) => r.group).get('a')?.length, 2);
  assert.equal(chunkArray([1, 2, 3, 4, 5], 2).length, 3);

  const tmpFile = path.join(os.tmpdir(), `kanz-tail-test-${Date.now()}.log`);
  const content = Array.from({ length: 120 }, (_, i) => `line-${i}`).join('\n');
  await fs.promises.writeFile(tmpFile, content, 'utf8');
  try {
    const tail = await tailLinesFromFile(tmpFile, 5, 1024);
    assert.deepEqual(tail, ['line-115', 'line-116', 'line-117', 'line-118', 'line-119']);
  } finally {
    await fs.promises.unlink(tmpFile).catch(() => {});
  }
});
