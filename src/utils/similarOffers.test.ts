import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSimilarFollowKey,
  buildSimilarHashtag,
  rankSimilarOffers,
} from './similarOffers.ts';

test('rankSimilarOffers excludes current item and ranks category, governorate, and title match first', () => {
  const items = [
    { id: 'curr', title: 'ايفون 15 برو ماكس', category: 'phones', gov: 'صنعاء', price: 300000 },
    { id: 'other-cat-gov', title: 'طاولة خشب', category: 'furniture', gov: 'عدن', price: 45000 },
    { id: 'same-cat', title: 'جالكسي S24 الترا', category: 'phones', gov: 'عدن', price: 290000 },
    { id: 'same-gov', title: 'مكيف سبليت', category: 'appliances', gov: 'صنعاء', price: 150000 },
    { id: 'best', title: 'ايفون 14 برو نظيف', category: 'phones', gov: 'صنعاء', price: 280000 },
  ];

  const ranked = rankSimilarOffers({
    currentId: 'curr',
    items,
    getId: (i) => i.id,
    getTitle: (i) => i.title,
    getCategory: (i) => i.category,
    getGovernorate: (i) => i.gov,
    getPrice: (i) => i.price,
    currentCategory: 'phones',
    currentGovernorate: 'صنعاء',
    currentTitle: 'ايفون 15 برو ماكس',
    currentPrice: 300000,
    limit: 9,
  });

  assert.equal(ranked.some((i) => i.id === 'curr'), false);
  assert.equal(ranked[0]?.id, 'best');
  assert.equal(ranked[1]?.id, 'same-cat');
  assert.equal(ranked[2]?.id, 'same-gov');
  assert.equal(ranked[3]?.id, 'other-cat-gov');
});

test('buildSimilarHashtag and buildSimilarFollowKey normalize cleanly', () => {
  assert.equal(buildSimilarHashtag('إلكترونيات', 'صنعاء'), 'إلكترونيات في صنعاء');
  assert.equal(buildSimilarHashtag('سيارات', ''), 'سيارات');
  assert.equal(buildSimilarHashtag('', 'عدن'), 'عدن');
  assert.equal(buildSimilarHashtag('', ''), 'عروض مشابهة');

  assert.equal(buildSimilarFollowKey('haraj', 'أجهزة', 'صنعاء'), 'haraj:اجهزه:صنعاء');
});
