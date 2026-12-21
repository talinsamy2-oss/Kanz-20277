export interface RoadRoutePoint {
  lat: number;
  lng: number;
}

export interface RoadRoute {
  points: RoadRoutePoint[];
  distanceMeters: number;
  durationSeconds: number;
}

interface FetchRoadRouteOptions {
  baseUrl: string;
  start: RoadRoutePoint;
  end: RoadRoutePoint;
  signal?: AbortSignal;
}

export function buildOsrmRouteUrl(
  baseUrl: string,
  start: RoadRoutePoint,
  end: RoadRoutePoint
): string {
  const origin = baseUrl.trim().replace(/\/+$/, '');
  return `${origin}/route/v1/driving/${start.lng},${start.lat};${end.lng},${end.lat}?overview=full&geometries=geojson&steps=false`;
}

export function parseOsrmRoadRoute(payload: unknown): RoadRoute {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Invalid routing response');
  }

  const data = payload as {
    code?: unknown;
    routes?: Array<{
      distance?: unknown;
      duration?: unknown;
      geometry?: { coordinates?: unknown };
    }>;
  };
  const route = data.routes?.[0];
  if (data.code !== 'Ok' || !route || !Array.isArray(route.geometry?.coordinates)) {
    throw new Error('No road route available');
  }

  const points = route.geometry.coordinates
    .filter(
      (coordinate): coordinate is [number, number] =>
        Array.isArray(coordinate) &&
        coordinate.length >= 2 &&
        typeof coordinate[0] === 'number' &&
        Number.isFinite(coordinate[0]) &&
        typeof coordinate[1] === 'number' &&
        Number.isFinite(coordinate[1])
    )
    .map(([lng, lat]) => ({ lat, lng }));

  if (points.length < 2) throw new Error('Road route geometry is empty');
  if (
    typeof route.distance !== 'number' ||
    !Number.isFinite(route.distance) ||
    typeof route.duration !== 'number' ||
    !Number.isFinite(route.duration)
  ) {
    throw new Error('Road route metrics are invalid');
  }

  return {
    points,
    distanceMeters: route.distance,
    durationSeconds: route.duration,
  };
}

export async function fetchOsrmRoadRoute(
  options: FetchRoadRouteOptions
): Promise<RoadRoute> {
  const response = await fetch(
    buildOsrmRouteUrl(options.baseUrl, options.start, options.end),
    { signal: options.signal }
  );
  if (!response.ok) throw new Error(`Routing service returned ${response.status}`);
  return parseOsrmRoadRoute(await response.json());
}