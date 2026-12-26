import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateCouponCode,
  extractYouTubeEmbedUrl,
  getActiveHeroSlides,
  getActivePromoVideos,
  mergeSiteContent,
} from './siteContentEngine';

test('mergeSiteContent preserves defaults and sanitizes heroSlides, coupons, promoVideos, and flashOfferBanner', () => {
  const merged = mergeSiteContent({
    heroAutoplaySeconds: 99,
    heroSlides: [
      {
        id: 'h1',
        title: 'عرض العيد',
        subtitle: 'تخفيضات رائعة',
        ctaLabel: 'تسوق الآن',
        imageUrl: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
        targetSection: 'storefront',
        active: true,
        sortOrder: 2,
      },
      {
        id: 'h-bad',
        title: 'رابط غير آمن',
        subtitle: 'يجب تجاهله',
        ctaLabel: 'افتح',
        imageUrl: 'javascript:alert(1)',
        active: true,
        sortOrder: 1,
      },
    ],
    coupons: [
      {
        id: 'c1',
        code: ' kanz 20 ',
        title: 'خصم 20%',
        discountType: 'percent',
        discountValue: 150,
        minOrderAmount: 3000,
        maxDiscountAmount: 4000,
        audience: 'all',
        active: true,
      },
    ],
    promoVideos: [
      {
        id: 'v1',
        title: 'فيديو بن حرازي',
        videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
        active: true,
        sortOrder: 1,
      },
      {
        id: 'v-bad',
        title: 'سيء',
        videoUrl: 'javascript:evil()',
        active: true,
        sortOrder: 2,
      },
    ],
  });

  assert.equal(merged.heroAutoplaySeconds, 15);
  assert.equal(getActiveHeroSlides(merged).length, 1);
  assert.equal(getActiveHeroSlides(merged)[0].id, 'h1');
  assert.equal(merged.coupons?.[0].code, 'KANZ20');
  assert.equal(merged.coupons?.[0].discountValue, 90);
  assert.equal(getActivePromoVideos(merged).length, 1);
  assert.equal(getActivePromoVideos(merged)[0].id, 'v1');
});

test('evaluateCouponCode enforces min order, cap, active toggle, and expiry', () => {
  const coupons = [
    {
      id: 'c1',
      code: 'KANZ10',
      title: '10%',
      discountType: 'percent' as const,
      discountValue: 10,
      minOrderAmount: 2000,
      maxDiscountAmount: 1500,
      audience: 'all' as const,
      active: true,
    },
    {
      id: 'c2',
      code: 'OLD500',
      title: 'منتهي',
      discountType: 'fixed' as const,
      discountValue: 500,
      expiresAt: '2020-01-01',
      audience: 'all' as const,
      active: true,
    },
    {
      id: 'c3',
      code: 'OFF1000',
      title: 'متوقف',
      discountType: 'fixed' as const,
      discountValue: 1000,
      audience: 'all' as const,
      active: false,
    },
  ];

  const tooSmall = evaluateCouponCode(coupons, 'kanz10', 1000);
  assert.equal(tooSmall.valid, false);

  const capped = evaluateCouponCode(coupons, 'kanz10', 50000);
  assert.equal(capped.valid, true);
  assert.equal(capped.discountAmount, 1500);

  const expired = evaluateCouponCode(coupons, 'OLD500', 5000, new Date('2026-06-01').getTime());
  assert.equal(expired.valid, false);

  const inactive = evaluateCouponCode(coupons, 'OFF1000', 5000);
  assert.equal(inactive.valid, false);
});

test('extractYouTubeEmbedUrl handles youtu.be, watch, and shorts cleanly', () => {
  assert.equal(
    extractYouTubeEmbedUrl('https://youtu.be/abc123XYZ'),
    'https://www.youtube.com/embed/abc123XYZ?autoplay=1&rel=0'
  );
  assert.equal(
    extractYouTubeEmbedUrl('https://www.youtube.com/watch?v=xyz789'),
    'https://www.youtube.com/embed/xyz789?autoplay=1&rel=0'
  );
  assert.equal(
    extractYouTubeEmbedUrl('https://www.youtube.com/shorts/short99'),
    'https://www.youtube.com/embed/short99?autoplay=1&rel=0'
  );
  assert.equal(extractYouTubeEmbedUrl('https://example.com/video.mp4'), null);
});
