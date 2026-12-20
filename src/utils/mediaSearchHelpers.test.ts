import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractJsonObjectFromText,
  extractUrlsFromText,
  extractYouTubeVideoId,
  isLikelyDirectImageUrl,
  isSafeExternalHttpUrl,
  isSafeExternalHttpsUrl,
  normalizeImageSearchResults,
  normalizeVideoSearchResults,
} from './mediaSearchHelpers';

test('isSafeExternalHttpUrl blocks unsafe schemes and private hosts', () => {
  assert.equal(isSafeExternalHttpUrl('javascript:alert(1)'), null);
  assert.equal(isSafeExternalHttpUrl('data:image/png;base64,abc'), null);
  assert.equal(isSafeExternalHttpUrl('http://localhost:3000/img.png'), null);
  assert.equal(isSafeExternalHttpUrl('http://127.0.0.1/secret'), null);
  assert.equal(isSafeExternalHttpUrl('http://192.168.1.1/a.jpg'), null);
  assert.equal(isSafeExternalHttpUrl('https://user:pass@example.com/a.jpg'), null);
  assert.equal(
    isSafeExternalHttpUrl('https://images.unsplash.com/photo-123.jpg'),
    'https://images.unsplash.com/photo-123.jpg'
  );
  assert.equal(
    isSafeExternalHttpsUrl('http://example.com/product.jpg'),
    'https://example.com/product.jpg'
  );
});

test('extractYouTubeVideoId validates standard YouTube links and rejects invalid IDs', () => {
  assert.equal(
    extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    'dQw4w9WgXcQ'
  );
  assert.equal(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=12'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://m.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://youtube.com/watch?v=short'), null);
  assert.equal(extractYouTubeVideoId('https://evil.example.com/watch?v=dQw4w9WgXcQ'), null);
});

test('isLikelyDirectImageUrl detects extensions and known CDNs', () => {
  assert.equal(isLikelyDirectImageUrl('https://example.com/honey.webp?w=800'), true);
  assert.equal(isLikelyDirectImageUrl('https://images.unsplash.com/photo-1514432324607'), true);
  assert.equal(isLikelyDirectImageUrl('https://example.com/product-page'), false);
});

test('normalizeImageSearchResults prioritizes direct images and filters search redirects', () => {
  const results = normalizeImageSearchResults(
    [
      { title: 'Google redirect', imageUrl: 'https://www.google.com/url?q=https://example.com/a.jpg' },
      { title: 'Page', imageUrl: 'https://shop.example.com/item' },
      { title: 'Direct', imageUrl: 'https://cdn.shopify.com/s/files/honey.jpg' },
      { title: 'Dup', imageUrl: 'https://cdn.shopify.com/s/files/honey.jpg' },
    ],
    'عسل سدر'
  );
  assert.equal(results.length, 2);
  assert.equal(results[0].isDirectImage, true);
  assert.equal(results[0].domain, 'cdn.shopify.com');
  assert.equal(results[1].isDirectImage, false);
});

test('normalizeVideoSearchResults deduplicates and builds thumbnail/embed URLs', () => {
  const results = normalizeVideoSearchResults(
    [
      { title: '<b>مراجعة العسل</b>', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', channel: 'قناة اليمن' },
      { title: 'مكرر', url: 'https://youtu.be/dQw4w9WgXcQ' },
      { title: 'غير صالح', url: 'https://vimeo.com/123456' },
    ],
    'عسل'
  );
  assert.equal(results.length, 1);
  assert.equal(results[0].title, 'مراجعة العسل');
  assert.equal(results[0].embedUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ');
  assert.equal(results[0].thumbnailUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
});

test('extractJsonObjectFromText and extractUrlsFromText handle fenced output cleanly', () => {
  const sample = 'نتائج البحث:\n```json\n{"items":[{"title":"بن","url":"https://youtu.be/dQw4w9WgXcQ"}]}\n```';
  const obj = extractJsonObjectFromText(sample);
  assert.ok(obj && Array.isArray(obj.items));
  assert.deepEqual(extractUrlsFromText(sample), ['https://youtu.be/dQw4w9WgXcQ']);
});
