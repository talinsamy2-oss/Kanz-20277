import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAllSocialVideoSearchUrls,
  extractJsonObjectFromText,
  extractUrlsFromText,
  extractYouTubeVideoId,
  isLikelyDirectImageUrl,
  isSafeExternalHttpUrl,
  isSafeExternalHttpsUrl,
  normalizeImageSearchResults,
  normalizeVideoSearchResults,
  parseBingImageAsyncHtml,
  parseBingSocialVideoHtml,
  parseDuckDuckGoImageResults,
  parseDuckDuckGoSocialVideoHtml,
  parseOpenverseImageResults,
  parseDailymotionApiResults,
  parseSocialVideoUrl,
  parseYahooVideoSearchHtml,
  parseYouTubeSearchHtml,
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

test('parseSocialVideoUrl parses all major social platforms safely and rejects unsafe URLs', () => {
  assert.equal(parseSocialVideoUrl('javascript:alert(1)'), null);
  assert.equal(parseSocialVideoUrl('http://tiktok.com/@shop/video/7345678901234567890'), null);
  assert.equal(parseSocialVideoUrl('https://evil.example.com/video/12345'), null);

  const tt = parseSocialVideoUrl('https://www.tiktok.com/@kanzyemen/video/7345678901234567890');
  assert.equal(tt?.platform, 'tiktok');
  assert.equal(tt?.canEmbed, true);
  assert.equal(tt?.embedUrl, 'https://www.tiktok.com/embed/v2/7345678901234567890');

  const ttShort = parseSocialVideoUrl('https://vm.tiktok.com/ZM6abc123/');
  assert.equal(ttShort?.platform, 'tiktok');
  assert.equal(ttShort?.canEmbed, false);

  const ig = parseSocialVideoUrl('https://www.instagram.com/reel/C8xAbCd1234/');
  assert.equal(ig?.platform, 'instagram');
  assert.equal(ig?.embedUrl, 'https://www.instagram.com/reel/C8xAbCd1234/embed');

  const fb = parseSocialVideoUrl('https://www.facebook.com/watch/?v=1234567890123');
  assert.equal(fb?.platform, 'facebook');
  assert.equal(fb?.canEmbed, true);
  assert.ok(fb?.embedUrl?.startsWith('https://www.facebook.com/plugins/video.php?href='));

  const fbShort = parseSocialVideoUrl('https://fb.watch/abcXYZ/');
  assert.equal(fbShort?.platform, 'facebook');
  assert.equal(fbShort?.canEmbed, false);

  const xVid = parseSocialVideoUrl('https://x.com/yemenstore/status/1823456789012345678');
  assert.equal(xVid?.platform, 'x');
  assert.equal(xVid?.canEmbed, false);

  const snap = parseSocialVideoUrl('https://www.snapchat.com/spotlight/W7_EDlXWTBiXAEEniNoMPw');
  assert.equal(snap?.platform, 'snapchat');
  assert.equal(snap?.embedUrl, 'https://www.snapchat.com/spotlight/W7_EDlXWTBiXAEEniNoMPw/embed');

  const vimeo = parseSocialVideoUrl('https://vimeo.com/76979871');
  assert.equal(vimeo?.platform, 'vimeo');
  assert.equal(vimeo?.embedUrl, 'https://player.vimeo.com/video/76979871');

  const dm = parseSocialVideoUrl('https://dai.ly/x8abcd1');
  assert.equal(dm?.platform, 'dailymotion');
  assert.equal(dm?.embedUrl, 'https://www.dailymotion.com/embed/video/x8abcd1');

  const tg = parseSocialVideoUrl('https://t.me/yemen_market/1234');
  assert.equal(tg?.platform, 'telegram');
  assert.equal(tg?.embedUrl, 'https://t.me/yemen_market/1234?embed=1');

  assert.equal(parseSocialVideoUrl('https://www.pinterest.com/pin/1234567890/')?.platform, 'pinterest');
  assert.equal(parseSocialVideoUrl('https://www.linkedin.com/posts/demo-post-12345')?.platform, 'linkedin');
  assert.equal(parseSocialVideoUrl('https://www.threads.net/@shop/post/C9abcDEF')?.platform, 'threads');
  assert.equal(parseSocialVideoUrl('https://s.kw.ai/p/abcXYZ')?.platform, 'kwai');
  assert.equal(parseSocialVideoUrl('https://cdn.example.com/clip.mp4')?.isDirectVideo, true);

  const searchUrls = buildAllSocialVideoSearchUrls('عسل سدر');
  assert.ok(searchUrls.youtube.includes('youtube.com'));
  assert.ok(searchUrls.tiktok.includes('tiktok.com'));
  assert.ok(searchUrls.instagram.includes('instagram.com'));
  assert.ok(searchUrls.facebook.includes('facebook.com'));
  assert.ok(searchUrls.x.includes('x.com'));
  assert.ok(searchUrls.snapchat.includes('snapchat.com'));
  assert.ok(searchUrls.vimeo.includes('vimeo.com'));
  assert.ok(searchUrls.dailymotion.includes('dailymotion.com'));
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

test('normalizeVideoSearchResults supports multi-platform social links, filters by platform, deduplicates, and rejects unknown hosts', () => {
  const raw = [
    {
      title: '<b>مراجعة العسل</b>',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      channel: 'قناة اليمن',
      duration: '3:45',
    },
    { title: 'مكرر', url: 'https://youtu.be/dQw4w9WgXcQ' },
    { title: 'تيك توك العسل', url: 'https://www.tiktok.com/@shop/video/7345678901234567890' },
    { title: 'ريلز إنستقرام', url: 'https://www.instagram.com/reel/C8xAbCd1234/' },
    { title: 'فيميو', url: 'https://vimeo.com/76979871' },
    { title: 'غير صالح', url: 'https://evil.example.com/123456' },
  ];
  const allResults = normalizeVideoSearchResults(raw, 'عسل');
  assert.equal(allResults.length, 4);
  assert.equal(allResults[0].title, 'مراجعة العسل');
  assert.equal(allResults[0].platform, 'youtube');
  assert.equal(allResults[0].duration, '3:45');
  assert.equal(allResults[0].embedUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ');
  assert.equal(allResults[0].thumbnailUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  assert.equal(allResults[1].platform, 'tiktok');
  assert.equal(allResults[2].platform, 'instagram');
  assert.equal(allResults[3].platform, 'vimeo');

  const tiktokOnly = normalizeVideoSearchResults(raw, 'عسل', 12, { platformFilter: 'tiktok' });
  assert.equal(tiktokOnly.length, 1);
  assert.equal(tiktokOnly[0].platform, 'tiktok');
});

test('parseDuckDuckGoSocialVideoHtml and parseBingSocialVideoHtml extract real social video links safely', () => {
  const ddgHtml = `
    <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.tiktok.com%2F%40honey%2Fvideo%2F7345678901234567890">عسل سدر على تيك توك</a>
    <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fevil.example.com%2Fspam">spam</a>
  `;
  const ddgResults = parseDuckDuckGoSocialVideoHtml(ddgHtml, 'عسل');
  assert.equal(ddgResults.length, 1);
  assert.equal(ddgResults[0].platform, 'tiktok');

  const bingCard = JSON.stringify({
    vt: 'ريلز بن يمني',
    purl: 'https://www.instagram.com/reel/C8xAbCd1234/',
    turl: 'https://tse1.mm.bing.net/th?id=OVP.demo',
  }).replace(/"/g, '&quot;');
  const bingHtml = `
    <div vrhm="${bingCard}"></div>
    <li class="b_algo"><h2><a href="https://x.com/coffee_ye/status/1823456789012345678">تغريدة بن حراز</a></h2></li>
  `;
  const bingResults = parseBingSocialVideoHtml(bingHtml, 'بن يمني');
  assert.equal(bingResults.length, 2);
  assert.equal(bingResults[0].platform, 'instagram');
  assert.equal(bingResults[0].thumbnailUrl, 'https://tse1.mm.bing.net/th?id=OVP.demo');
  assert.equal(bingResults[1].platform, 'x');
});

test('parseYahooVideoSearchHtml and parseDailymotionApiResults extract real social metadata cleanly', () => {
  const yahooHtml = `
    <a data-referenceurl="https://www.tiktok.com/@yemenihoney.m/video/7709638531395636498">
      <div><img src="https://up.yimg.com/ib/th/id/OVP.abc" alt="تجربة &lt;b&gt;عسل سدر&lt;/b&gt; يمني" /></div>
    </a>
  `;
  const yResults = parseYahooVideoSearchHtml(yahooHtml, 'عسل', 10, 'tiktok');
  assert.equal(yResults.length, 1);
  assert.equal(yResults[0].platform, 'tiktok');
  assert.equal(yResults[0].title, 'تجربة عسل سدر يمني');
  assert.equal(yResults[0].thumbnailUrl, 'https://up.yimg.com/ib/th/id/OVP.abc');

  const dmResults = parseDailymotionApiResults(
    {
      list: [
        {
          id: 'xbyybsi',
          title: 'عسل سدر جبلي يمني',
          url: 'https://www.dailymotion.com/video/xbyybsi',
          thumbnail_480_url: 'https://s2.dmcdn.net/v/h9Duo1h12oOE2HLyr/x480',
          duration: 293,
          'owner.screenname': 'Masrawy',
        },
      ],
    },
    'عسل'
  );
  assert.equal(dmResults.length, 1);
  assert.equal(dmResults[0].platform, 'dailymotion');
  assert.equal(dmResults[0].duration, '4:53');
  assert.equal(dmResults[0].channel, 'Masrawy');
});

test('extractJsonObjectFromText and extractUrlsFromText handle fenced output cleanly', () => {
  const sample = 'نتائج البحث:\n```json\n{"items":[{"title":"بن","url":"https://youtu.be/dQw4w9WgXcQ"}]}\n```';
  const obj = extractJsonObjectFromText(sample);
  assert.ok(obj && Array.isArray(obj.items));
  assert.deepEqual(extractUrlsFromText(sample), ['https://youtu.be/dQw4w9WgXcQ']);
});

test('parseOpenverseImageResults skips SVGs and unsafe hosts and cleans hashtags', () => {
  const payload = {
    results: [
      { title: 'vector', url: 'https://example.com/icon.svg' },
      { title: 'unsafe', url: 'http://127.0.0.1/secret.jpg' },
      {
        title: 'عسل سدر يمني #honey #yemen',
        url: 'https://live.staticflickr.com/1234/honey.jpg',
        foreign_landing_url: 'https://www.flickr.com/photos/demo/1234',
      },
    ],
  };
  const parsed = parseOpenverseImageResults(payload, 'عسل');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].title, 'عسل سدر يمني');
  assert.equal(parsed[0].isDirectImage, true);
  assert.equal(parsed[0].imageUrl, 'https://live.staticflickr.com/1234/honey.jpg');
});

test('parseYouTubeSearchHtml extracts real videoRenderer metadata safely', () => {
  const ytJson = JSON.stringify({
    contents: {
      twoColumnSearchResultsRenderer: {
        primaryContents: {
          sectionListRenderer: {
            contents: [
              {
                itemSectionRenderer: {
                  contents: [
                    {
                      videoRenderer: {
                        videoId: 'FNFmZWXkAdA',
                        title: { runs: [{ text: 'عسل السدر الملكي' }] },
                        ownerText: { runs: [{ text: 'قناة العسل اليمني' }] },
                        lengthText: { simpleText: '7:57' },
                      },
                    },
                    {
                      videoRenderer: {
                        videoId: 'bad_id',
                        title: { runs: [{ text: 'invalid' }] },
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
    },
  });
  const html = `<html><script>var ytInitialData = ${ytJson};</script></html>`;
  const results = parseYouTubeSearchHtml(html, 'عسل');
  assert.equal(results.length, 1);
  assert.equal(results[0].videoId, 'FNFmZWXkAdA');
  assert.equal(results[0].title, 'عسل السدر الملكي');
  assert.equal(results[0].channel, 'قناة العسل اليمني');
  assert.equal(results[0].duration, '7:57');
  assert.equal(results[0].watchUrl, 'https://www.youtube.com/watch?v=FNFmZWXkAdA');
  assert.equal(results[0].embedUrl, 'https://www.youtube.com/embed/FNFmZWXkAdA');
});

test('parseDuckDuckGoImageResults filters SVGs and unsafe hosts while keeping full product URLs', () => {
  const payload = {
    results: [
      {
        title: 'سامسونج جالكسي S24',
        image: 'https://images.samsung.com/sa/smartphones/galaxy-s24/s24.jpg',
        url: 'https://www.samsung.com/sa/smartphones/galaxy-s24/',
      },
      { title: 'svg', image: 'https://example.com/logo.svg' },
      { title: 'local', image: 'http://localhost/private.jpg' },
    ],
  };
  const results = parseDuckDuckGoImageResults(payload, 'سامسونج جالكسي S24');
  assert.equal(results.length, 1);
  assert.equal(results[0].title, 'سامسونج جالكسي S24');
  assert.equal(results[0].domain, 'images.samsung.com');
  assert.equal(results[0].isDirectImage, true);
});

test('parseBingImageAsyncHtml decodes metadata JSON and rejects invalid URLs', () => {
  const card = JSON.stringify({
    t: 'عسل سدر دوعني فاخر',
    murl: 'https://alfakhirhoney.com/cdn/shop/files/sidr-duani-fakhir.png?v=1',
    purl: 'https://alfakhirhoney.com/products/sidr-duani',
  })
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;');
  const badCard = JSON.stringify({
    t: 'bad',
    murl: 'javascript:alert(1)',
  }).replace(/"/g, '&quot;');
  const html = `<a class="iusc" m="${card}"></a><a class="iusc" m="${badCard}"></a>`;
  const results = parseBingImageAsyncHtml(html, 'عسل سدر دوعني');
  assert.equal(results.length, 1);
  assert.equal(results[0].title, 'عسل سدر دوعني فاخر');
  assert.equal(
    results[0].imageUrl,
    'https://alfakhirhoney.com/cdn/shop/files/sidr-duani-fakhir.png?v=1'
  );
  assert.equal(results[0].sourceUrl, 'https://alfakhirhoney.com/products/sidr-duani');
});
