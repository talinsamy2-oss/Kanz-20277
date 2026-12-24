import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExtraPlatformEmbedUrl,
  buildStreamProxyUrl,
  extractFacebookDirectVideoFromHtml,
  extractFxTwitterDirectVideo,
  extractMetaOgVideoFromHtml,
  extractRedditDirectVideo,
  extractTikTokDirectVideoFromHtml,
  isAllowedSocialResolveUrl,
  isAllowedVideoCdnUrl,
} from './socialVideoResolverHelpers';

test('SSRF allowlists accept known social domains/CDNs and block private, HTTP, and arbitrary hosts', () => {
  assert.equal(isAllowedSocialResolveUrl('https://www.tiktok.com/@shop/video/7714335409555115266') !== null, true);
  assert.equal(isAllowedSocialResolveUrl('https://vm.tiktok.com/ZM6abc123/') !== null, true);
  assert.equal(isAllowedSocialResolveUrl('https://www.facebook.com/kajo.baghdad/videos/1898639471065896/') !== null, true);
  assert.equal(isAllowedSocialResolveUrl('https://evil.example.com/video.mp4'), null);
  assert.equal(isAllowedSocialResolveUrl('http://tiktok.com/@a/video/123456789'), null);
  assert.equal(isAllowedSocialResolveUrl('http://127.0.0.1:3000/secret'), null);

  assert.equal(isAllowedVideoCdnUrl('https://v16m.tiktokcdn-us.com/abc/video.mp4') !== null, true);
  assert.equal(isAllowedVideoCdnUrl('https://video-lhr6-2.xx.fbcdn.net/o1/v/t2/clip.mp4') !== null, true);
  assert.equal(isAllowedVideoCdnUrl('https://video.twimg.com/ext_tw_video/123/pu/vid/mp4.mp4') !== null, true);
  assert.equal(isAllowedVideoCdnUrl('https://evil.example.com/clip.mp4'), null);
  assert.equal(isAllowedVideoCdnUrl('http://localhost/video.mp4'), null);

  assert.ok(buildStreamProxyUrl('https://v16m.tiktokcdn-us.com/a.mp4').startsWith('/api/media/stream-video?url='));
});

test('extractFacebookDirectVideoFromHtml decodes hd_src and browser_native_hd_url safely', () => {
  const html = `
    <script>
      var d = {"hd_src":"https:\\/\\/video-lhr6-2.xx.fbcdn.net\\/o1\\/v\\/t2\\/clip.mp4?a=1\\u0026b=2"};
    </script>
    <meta property="og:image" content="https://scontent.xx.fbcdn.net/thumb.jpg" />
  `;
  const res = extractFacebookDirectVideoFromHtml(html);
  assert.equal(res.directVideoUrl, 'https://video-lhr6-2.xx.fbcdn.net/o1/v/t2/clip.mp4?a=1&b=2');
  assert.equal(res.posterUrl, 'https://scontent.xx.fbcdn.net/thumb.jpg');
});

test('extractTikTokDirectVideoFromHtml extracts playAddr safely', () => {
  const html = `{"playAddr":"https:\\u002F\\u002Fv16-webapp-prime.tiktokcdn.com\\u002Fvideo.mp4"}`;
  const res = extractTikTokDirectVideoFromHtml(html);
  assert.equal(res.directVideoUrl, 'https://v16-webapp-prime.tiktokcdn.com/video.mp4');
});

test('extractMetaOgVideoFromHtml extracts og:video and rejects non-CDN hosts', () => {
  const goodHtml = `<meta property="og:video:secure_url" content="https://cdn4.cdn-telegram.org/file/demo.mp4" /><meta property="og:title" content="فيديو المنتج" />`;
  const good = extractMetaOgVideoFromHtml(goodHtml);
  assert.equal(good.directVideoUrl, 'https://cdn4.cdn-telegram.org/file/demo.mp4');
  assert.equal(good.title, 'فيديو المنتج');

  const badHtml = `<meta property="og:video" content="https://attacker.example.com/evil.mp4" />`;
  assert.equal(extractMetaOgVideoFromHtml(badHtml).directVideoUrl, null);
});

test('extractFxTwitterDirectVideo and extractRedditDirectVideo parse direct mp4 URLs', () => {
  const fx = extractFxTwitterDirectVideo({
    tweet: {
      text: 'عسل سدر يمني',
      media: {
        videos: [
          {
            url: 'https://video.twimg.com/ext_tw_video/1/pu/vid/720x1280/demo.mp4',
            thumbnail_url: 'https://pbs.twimg.com/ext_tw_video_thumb/1/img/thumb.jpg',
          },
        ],
      },
    },
  });
  assert.equal(fx.directVideoUrl, 'https://video.twimg.com/ext_tw_video/1/pu/vid/720x1280/demo.mp4');
  assert.equal(fx.title, 'عسل سدر يمني');

  const rd = extractRedditDirectVideo([
    {
      data: {
        children: [
          {
            data: {
              title: 'Honey showcase',
              secure_media: {
                reddit_video: {
                  fallback_url: 'https://v.redd.it/abc123/DASH_720.mp4?source=fallback',
                },
              },
            },
          },
        ],
      },
    },
  ]);
  assert.equal(rd.directVideoUrl, 'https://v.redd.it/abc123/DASH_720.mp4?source=fallback');
});

test('buildExtraPlatformEmbedUrl builds safe Pinterest and LinkedIn embed iframes', () => {
  assert.equal(
    buildExtraPlatformEmbedUrl('https://www.pinterest.com/pin/123456789012/'),
    'https://assets.pinterest.com/ext/embed.html?id=123456789012'
  );
  assert.equal(
    buildExtraPlatformEmbedUrl('https://www.linkedin.com/posts/demo-shop-activity-7123456789012345678-abcd'),
    'https://www.linkedin.com/embed/feed/update/urn:li:activity:7123456789012345678'
  );
});
