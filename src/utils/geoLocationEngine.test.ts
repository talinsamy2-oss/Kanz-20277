import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleMapsDirectionsUrl,
  doesGovernorateMatch,
  filterAndSortByProximity,
  formatDistanceAr,
  getGovernorateCenter,
  haversineDistanceKm,
  isValidLatLng,
  normalizeGeoCoords,
  parseCoordsFromText,
  resolveNearestGovernorate,
  sortItemsByNearestLocation,
} from './geoLocationEngine.ts';

describe('geoLocationEngine', () => {
  it('validates and normalizes coordinates safely', () => {
    assert.equal(isValidLatLng(15.3694, 44.191), true);
    assert.equal(isValidLatLng(0, 0), false);
    assert.equal(isValidLatLng(99, 44), false);
    assert.equal(isValidLatLng('abc', 44), false);
    assert.deepEqual(normalizeGeoCoords('15.36941234', '44.19109876'), {
      lat: 15.369412,
      lng: 44.191099,
    });
    assert.equal(normalizeGeoCoords('', ''), null);
  });

  it('returns governorate camera centers with Arabic normalization', () => {
    assert.deepEqual(getGovernorateCenter('عدن'), { lat: 12.7855, lng: 45.0187 });
    assert.deepEqual(getGovernorateCenter('امانه العاصمه'), { lat: 15.3694, lng: 44.191 });
    assert.deepEqual(getGovernorateCenter('صنعاء (الأمانة)'), { lat: 15.3694, lng: 44.191 });
    assert.deepEqual(getGovernorateCenter('غير معروفة'), { lat: 15.3694, lng: 44.191 });
    assert.equal(doesGovernorateMatch('أمانة العاصمة', 'صنعاء (الأمانة)'), true);
    assert.equal(doesGovernorateMatch('عدن', 'تعز'), false);
  });

  it('computes accurate Haversine distance and Arabic formatting', () => {
    // Sanaa to Aden is roughly ~295-315 km straight-line
    const km = haversineDistanceKm(15.3694, 44.191, 12.7855, 45.0187);
    assert.ok(km > 280 && km < 320, `expected ~300km, got ${km}`);
    assert.equal(formatDistanceAr(0.42), '420 م');
    assert.equal(formatDistanceAr(3.26), '3.3 كم');
    assert.equal(formatDistanceAr(18.7), '19 كم');
  });

  it('builds safe Google Maps directions URLs', () => {
    assert.equal(
      buildGoogleMapsDirectionsUrl(15.35, 44.2),
      'https://www.google.com/maps/dir/?api=1&destination=15.35%2C44.2'
    );
    assert.equal(buildGoogleMapsDirectionsUrl(0, 0), '');
  });

  it('parses coordinates from plain text or Google Maps URLs', () => {
    assert.deepEqual(parseCoordsFromText('15.3547, 44.2067'), {
      lat: 15.3547,
      lng: 44.2067,
    });
    assert.deepEqual(
      parseCoordsFromText('https://www.google.com/maps/@12.7855,45.0187,15z'),
      { lat: 12.7855, lng: 45.0187 }
    );
    assert.deepEqual(
      parseCoordsFromText('https://maps.google.com/?q=13.5779,44.0178'),
      { lat: 13.5779, lng: 44.0178 }
    );
    assert.equal(parseCoordsFromText('not-coords'), null);
  });

  it('resolves exact Yemen governorate from real GPS coordinates', () => {
    assert.equal(resolveNearestGovernorate({ lat: 12.7855, lng: 45.0187 }).governorate, 'عدن');
    assert.equal(resolveNearestGovernorate({ lat: 12.79, lng: 45.03 }).insideYemen, true);
    assert.equal(resolveNearestGovernorate({ lat: 13.58, lng: 44.02 }).governorate, 'تعز');
    assert.equal(resolveNearestGovernorate({ lat: 14.54, lng: 49.12 }).governorate, 'حضرموت');
    assert.equal(resolveNearestGovernorate({ lat: 13.97, lng: 44.17 }).governorate, 'إب');
    assert.equal(resolveNearestGovernorate({ lat: 14.8, lng: 42.95 }).governorate, 'الحديدة');
    assert.equal(resolveNearestGovernorate({ lat: 15.3694, lng: 44.191 }).governorate, 'أمانة العاصمة');
    assert.equal(resolveNearestGovernorate({ lat: 15.225, lng: 44.265 }).governorate, 'صنعاء');

    const restricted = resolveNearestGovernorate({ lat: 12.82, lng: 45.01 }, [
      { name: 'صنعاء (الأمانة)', active: true },
      { name: 'عدن', active: true },
      { name: 'تعز', active: true },
    ]);
    assert.equal(restricted.governorate, 'عدن');
    assert.equal(restricted.insideYemen, true);

    const inactiveIgnored = resolveNearestGovernorate({ lat: 12.82, lng: 45.01 }, [
      { name: 'عدن', active: false },
      { name: 'لحج', active: true },
      { name: 'أمانة العاصمة', active: true },
    ]);
    assert.equal(inactiveIgnored.governorate, 'لحج');

    const outside = resolveNearestGovernorate({ lat: 24.7136, lng: 46.6753 }); // Riyadh
    assert.equal(outside.insideYemen, false);
  });

  it('sorts listings nearest-first using exact coords first and governorate center fallback', () => {
    const adenOrigin = { lat: 12.7855, lng: 45.0187 };
    const items = [
      { id: 'sanaa-item', governorate: 'أمانة العاصمة' },
      { id: 'taiz-item', governorate: 'تعز' },
      { id: 'aden-gov-only', governorate: 'عدن' },
      { id: 'aden-exact', governorate: 'عدن', lat: 12.786, lng: 45.019 },
    ];
    const sorted = sortItemsByNearestLocation(items, adenOrigin);
    assert.deepEqual(
      sorted.map((x) => x.id),
      ['aden-exact', 'aden-gov-only', 'taiz-item', 'sanaa-item']
    );
  });

  it('filters and sorts items by proximity putting pinned closest first', () => {
    const origin = { lat: 15.3694, lng: 44.191 };
    const items = [
      { id: 'far', lat: 12.7855, lng: 45.0187 }, // Aden ~300km
      { id: 'unpinned' },
      { id: 'near', lat: 15.375, lng: 44.195 }, // < 1km
      { id: 'mid', lat: 15.42, lng: 44.21 }, // ~6km
    ];
    const allSorted = filterAndSortByProximity(items, origin, null);
    assert.deepEqual(
      allSorted.map((x) => x.item.id),
      ['near', 'mid', 'far', 'unpinned']
    );

    const within10 = filterAndSortByProximity(items, origin, 10);
    assert.deepEqual(
      within10.map((x) => x.item.id),
      ['near', 'mid']
    );
  });
});
