import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleMapsDirectionsUrl,
  filterAndSortByProximity,
  formatDistanceAr,
  getGovernorateCenter,
  haversineDistanceKm,
  isValidLatLng,
  normalizeGeoCoords,
  parseCoordsFromText,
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
    assert.deepEqual(getGovernorateCenter('غير معروفة'), { lat: 15.3694, lng: 44.191 });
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
