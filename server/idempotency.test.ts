import test from 'node:test';
import assert from 'node:assert/strict';
import { IdempotencyRegistry } from './idempotency.ts';

test('IdempotencyRegistry replays identical requests and rejects mismatched payload reuse', () => {
  const reg = new IdempotencyRegistry({ ttlMs: 10_000, maxEntries: 50 });

  const first = reg.check('usr-1:settle', 'idem-100', { orderId: 'o1', ref: 'JB-123' }, 1000);
  assert.ok(first && first.state === 'fresh');

  reg.record('usr-1:settle', first.key, first.payloadHash, 200, { ok: true, id: 'o1' }, 1000);

  const replay = reg.check('usr-1:settle', 'idem-100', { orderId: 'o1', ref: 'JB-123' }, 2000);
  assert.ok(replay && replay.state === 'replay');
  assert.equal(replay.record.statusCode, 200);
  assert.deepEqual(replay.record.responseBody, { ok: true, id: 'o1' });

  const conflict = reg.check('usr-1:settle', 'idem-100', { orderId: 'o1', ref: 'JB-999' }, 2000);
  assert.ok(conflict && conflict.state === 'conflict');

  // Expired key becomes fresh again
  const expired = reg.check('usr-1:settle', 'idem-100', { orderId: 'o1', ref: 'JB-999' }, 20_000);
  assert.ok(expired && expired.state === 'fresh');

  // Different actor scope is isolated
  const otherActor = reg.check('usr-2:settle', 'idem-100', { orderId: 'o1', ref: 'JB-999' }, 2000);
  assert.ok(otherActor && otherActor.state === 'fresh');
});
