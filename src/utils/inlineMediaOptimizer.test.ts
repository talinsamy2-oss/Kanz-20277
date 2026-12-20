import assert from 'node:assert/strict';
import test from 'node:test';
import { createInlineMediaStore } from '../../server/inlineMediaOptimizer';

const SAMPLE_PNG_B64 = Buffer.alloc(1500, 0x42).toString('base64');
const SAMPLE_DATA_URI = `data:image/png;base64,${SAMPLE_PNG_B64}`;

test('createInlineMediaStore externalizes large inline base64 images without mutating input', () => {
  const store = createInlineMediaStore({ minLength: 100 });
  const input = {
    products: [{ id: 'p1', title: 'بن يمني', image: SAMPLE_DATA_URI }],
    nested: { images: [SAMPLE_DATA_URI, 'https://example.com/ok.jpg'] },
  };

  const { value, replacedCount, savedBytes } = store.externalizeInValue(input);

  assert.equal(replacedCount, 2);
  assert.ok(savedBytes > 3000);
  assert.match(value.products[0].image, /^\/api\/media\/inline\/[a-f0-9]{20}\.png$/);
  assert.equal(value.nested.images[0], value.products[0].image);
  assert.equal(value.nested.images[1], 'https://example.com/ok.jpg');
  // Original object must remain untouched
  assert.equal(input.products[0].image, SAMPLE_DATA_URI);

  const key = value.products[0].image.split('/').pop()!;
  const served = store.get(key);
  assert.ok(served);
  assert.equal(served.mimeType, 'image/png');
  assert.equal(served.buffer.byteLength, 1500);
});

test('createInlineMediaStore rejects unsafe keys and non-image data URIs', () => {
  const store = createInlineMediaStore({ minLength: 50 });
  const svgUri = `data:image/svg+xml;base64,${Buffer.from('<svg></svg>'.repeat(20)).toString('base64')}`;
  const htmlUri = `data:text/html;base64,${Buffer.from('<script>alert(1)</script>'.repeat(10)).toString('base64')}`;

  assert.equal(store.putDataUri(svgUri), null);
  assert.equal(store.putDataUri(htmlUri), null);
  assert.equal(store.get('../etc/passwd'), undefined);
  assert.equal(store.get('invalid.png'), undefined);
});

test('createInlineMediaStore respects LRU maxEntries cap', () => {
  const store = createInlineMediaStore({ maxEntries: 2, minLength: 100 });
  const u1 = `data:image/jpeg;base64,${Buffer.alloc(1200, 1).toString('base64')}`;
  const u2 = `data:image/jpeg;base64,${Buffer.alloc(1200, 2).toString('base64')}`;
  const u3 = `data:image/jpeg;base64,${Buffer.alloc(1200, 3).toString('base64')}`;

  const k1 = store.putDataUri(u1)!.split('/').pop()!;
  const k2 = store.putDataUri(u2)!.split('/').pop()!;
  const k3 = store.putDataUri(u3)!.split('/').pop()!;

  assert.equal(store.stats().count, 2);
  assert.equal(store.get(k1), undefined);
  assert.ok(store.get(k2));
  assert.ok(store.get(k3));
});
