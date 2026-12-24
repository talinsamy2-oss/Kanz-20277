import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import zlib from 'node:zlib';
import http from 'node:http';
import {
  buildStaticCacheControl,
  buildWeakEtag,
  createStaticCompressionMiddleware,
  getCompressibleContentType,
  selectStaticEncoding,
} from './staticCompression';

function rawHttpGet(
  url: string,
  headers: Record<string, string>
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
      res.on('end', () => {
        resolve({
          status: res.statusCode || 0,
          headers: res.headers,
          body: Buffer.concat(chunks),
        });
      });
    });
    req.on('error', reject);
  });
}

test('selectStaticEncoding prefers brotli, falls back to gzip, otherwise null', () => {
  assert.equal(selectStaticEncoding('gzip, deflate, br'), 'br');
  assert.equal(selectStaticEncoding('gzip, deflate'), 'gzip');
  assert.equal(selectStaticEncoding(['deflate', 'br']), 'br');
  assert.equal(selectStaticEncoding('identity'), null);
  assert.equal(selectStaticEncoding(undefined), null);
});

test('getCompressibleContentType identifies text assets and skips binaries', () => {
  assert.equal(getCompressibleContentType('/dist/assets/app.js'), 'application/javascript; charset=utf-8');
  assert.equal(getCompressibleContentType('/dist/assets/app.css'), 'text/css; charset=utf-8');
  assert.equal(getCompressibleContentType('/dist/index.html'), 'text/html; charset=utf-8');
  assert.equal(getCompressibleContentType('/dist/icon.svg'), 'image/svg+xml; charset=utf-8');
  assert.equal(getCompressibleContentType('/dist/photo.jpg'), null);
  assert.equal(getCompressibleContentType('/dist/app.png'), null);
});

test('buildStaticCacheControl applies immutable cache to hashed assets and no-cache to HTML/SW', () => {
  assert.equal(buildStaticCacheControl('/dist/index.html'), 'no-cache, no-store, must-revalidate');
  assert.equal(buildStaticCacheControl('/dist/sw.js'), 'no-cache, no-store, must-revalidate');
  assert.equal(buildStaticCacheControl('/dist/build-meta.json'), 'no-cache, no-store, must-revalidate');
  assert.equal(
    buildStaticCacheControl('/dist/assets/index-ABC123.js'),
    'public, max-age=31536000, immutable'
  );
  assert.equal(
    buildStaticCacheControl('/dist/src/assets/images/hero.jpg'),
    'public, max-age=604800, stale-while-revalidate=86400'
  );
});

test('createStaticCompressionMiddleware compresses JS with br/gzip and supports 304 ETag', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-static-comp-'));
  const assetsDir = path.join(tmpDir, 'assets');
  fs.mkdirSync(assetsDir, { recursive: true });
  const sampleJs = `export const payload = "${'kanz-al-yemen-commerce-'.repeat(120)}";\n`;
  const jsFile = path.join(assetsDir, 'bundle-123.js');
  fs.writeFileSync(jsFile, sampleJs, 'utf8');
  const stat = fs.statSync(jsFile);
  const expectedEtag = buildWeakEtag(stat.size, stat.mtimeMs);

  const app = express();
  app.use(createStaticCompressionMiddleware(tmpDir));
  app.use(express.static(tmpDir));

  const server = app.listen(0, '127.0.0.1');
  t.after(() => {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  // Brotli request (raw wire bytes)
  const brRes = await rawHttpGet(`${baseUrl}/assets/bundle-123.js`, {
    'Accept-Encoding': 'br, gzip',
  });
  assert.equal(brRes.status, 200);
  assert.equal(brRes.headers['content-encoding'], 'br');
  assert.equal(brRes.headers['cache-control'], 'public, max-age=31536000, immutable');
  assert.equal(brRes.headers['etag'], expectedEtag);
  assert.equal(brRes.headers['vary'], 'Accept-Encoding');
  assert.ok(brRes.body.length < Buffer.byteLength(sampleJs));
  assert.equal(zlib.brotliDecompressSync(brRes.body).toString('utf8'), sampleJs);

  // Conditional 304 request
  const notModRes = await rawHttpGet(`${baseUrl}/assets/bundle-123.js`, {
    'Accept-Encoding': 'br',
    'If-None-Match': expectedEtag,
  });
  assert.equal(notModRes.status, 304);

  // Gzip fallback
  const gzRes = await rawHttpGet(`${baseUrl}/assets/bundle-123.js`, {
    'Accept-Encoding': 'gzip',
  });
  assert.equal(gzRes.status, 200);
  assert.equal(gzRes.headers['content-encoding'], 'gzip');
  assert.ok(gzRes.body.length < Buffer.byteLength(sampleJs));
  assert.equal(zlib.gunzipSync(gzRes.body).toString('utf8'), sampleJs);

  // Traversal blocked (falls through cleanly)
  const travRes = await rawHttpGet(`${baseUrl}/../package.json`, {
    'Accept-Encoding': 'br',
  });
  assert.equal(travRes.status, 404);
});
