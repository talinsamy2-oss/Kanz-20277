import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOsrmRouteUrl, parseOsrmRoadRoute } from './osrmRouting';

test('buildOsrmRouteUrl sends longitude before latitude and requests road geometry', () => {
  const url = buildOsrmRouteUrl(
    'https://router.example.test/',
    { lat: 15.37, lng: 44.19 },
    { lat: 15.38, lng: 44.2 }
  );

  assert.equal(
    url,
    'https://router.example.test/route/v1/driving/44.19,15.37;44.2,15.38?overview=full&geometries=geojson&steps=false'
  );
});

test('parseOsrmRoadRoute converts GeoJSON coordinates and keeps road metrics', () => {
  const route = parseOsrmRoadRoute({
    code: 'Ok',
    routes: [{
      distance: 1250,
      duration: 240,
      geometry: { coordinates: [[44.19, 15.37], [44.195, 15.375]] },
    }],
  });

  assert.deepEqual(route, {
    points: [{ lat: 15.37, lng: 44.19 }, { lat: 15.375, lng: 44.195 }],
    distanceMeters: 1250,
    durationSeconds: 240,
  });
});

test('parseOsrmRoadRoute rejects missing or unusable road geometry', () => {
  assert.throws(() => parseOsrmRoadRoute({ code: 'NoRoute', routes: [] }));
  assert.throws(() =>
    parseOsrmRoadRoute({
      code: 'Ok',
      routes: [{ distance: 10, duration: 10, geometry: { coordinates: [] } }],
    })
  );
});