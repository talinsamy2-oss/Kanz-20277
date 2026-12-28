import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPool,
  db,
  getDb,
  isSqlConfigured,
  isTransientPgDisconnect,
  resetPostgresPool,
  withPgRetry,
} from './index.ts';

test('createPool and db proxy recover seamlessly after resetPostgresPool', async () => {
  const originalHost = process.env.SQL_HOST;
  const originalUser = process.env.SQL_USER;
  const originalDb = process.env.SQL_DB_NAME;

  process.env.SQL_HOST = originalHost || '127.0.0.1';
  process.env.SQL_USER = originalUser || 'test_user';
  process.env.SQL_DB_NAME = originalDb || 'test_db';

  try {
    assert.equal(isSqlConfigured(), true);
    const poolBefore = createPool();
    const dbBefore = getDb();
    assert.ok(poolBefore);
    assert.ok(dbBefore);

    await resetPostgresPool();

    const poolAfter = createPool();
    const dbAfter = getDb();
    assert.notEqual(poolAfter, poolBefore, 'reset must rotate to a fresh pool instance');
    assert.notEqual(dbAfter, dbBefore, 'reset must rotate to a fresh drizzle instance');
    assert.equal(
      Boolean((poolBefore as { ended?: boolean }).ended),
      true,
      'previous pool should be closed cleanly'
    );
    assert.equal(
      Boolean((poolAfter as { ended?: boolean; ending?: boolean }).ended),
      false,
      'active pool must remain open'
    );
    assert.equal(
      typeof db.select,
      'function',
      'exported db proxy must remain callable after pool reset'
    );
    assert.equal(
      typeof db.transaction,
      'function',
      'exported db proxy must expose transaction after pool reset'
    );

    // Simulate an externally ended pool and confirm auto-healing
    await poolAfter.end();
    const healedPool = createPool();
    assert.notEqual(healedPool, poolAfter, 'createPool must replace an ended pool automatically');
  } finally {
    if (originalHost === undefined) delete process.env.SQL_HOST;
    else process.env.SQL_HOST = originalHost;
    if (originalUser === undefined) delete process.env.SQL_USER;
    else process.env.SQL_USER = originalUser;
    if (originalDb === undefined) delete process.env.SQL_DB_NAME;
    else process.env.SQL_DB_NAME = originalDb;
    await resetPostgresPool();
  }
});

test('isTransientPgDisconnect and withPgRetry handle idle disconnects cleanly', async () => {
  assert.equal(isTransientPgDisconnect(new Error('Connection terminated unexpectedly')), true);
  assert.equal(isTransientPgDisconnect({ code: '57P01', message: 'terminating connection' }), true);
  assert.equal(isTransientPgDisconnect({ code: '23505', message: 'duplicate key value' }), false);

  let attempts = 0;
  const result = await withPgRetry(async () => {
    attempts += 1;
    if (attempts === 1) throw new Error('Connection terminated unexpectedly');
    return 'recovered';
  }, 1);
  assert.equal(result, 'recovered');
  assert.equal(attempts, 2);
});
