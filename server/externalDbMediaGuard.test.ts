import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveGeneratedMediaUrl } from './externalDbMediaGuard.ts';

test('resolveGeneratedMediaUrl defaults to local media route and honors valid HTTPS CDN base', () => {
  const filename = 'img-0123456789abcdef01234567.webp';
  assert.equal(
    resolveGeneratedMediaUrl(filename, ''),
    `/api/media/generated/${filename}`
  );
  assert.equal(
    resolveGeneratedMediaUrl(filename, 'https://media.kanzyemen.com/'),
    `https://media.kanzyemen.com/${filename}`
  );
  // Reject non-HTTPS / unsafe schemes
  assert.equal(
    resolveGeneratedMediaUrl(filename, 'http://insecure.example.com'),
    `/api/media/generated/${filename}`
  );
  assert.equal(
    resolveGeneratedMediaUrl(filename, 'javascript:alert(1)'),
    `/api/media/generated/${filename}`
  );
  // Reject path traversal filenames
  assert.equal(
    resolveGeneratedMediaUrl('../secret.env', 'https://media.kanzyemen.com'),
    '/assets/brand-fallback.svg'
  );
});
