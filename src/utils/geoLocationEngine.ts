export interface GeoPoint {
  lat: number;
  lng: number;
}

/**
 * Initial camera centers ONLY for Yemen's governorates when a user/store
 * has not yet pinned an exact GPS coordinate. Never used as a substitute
 * for a business's verified exact pin.
 */
export const YEMEN_GOVERNORATE_CENTERS: Record<string, GeoPoint> = {
  'أمانة العاصمة': { lat: 15.3694, lng: 44.191 },
  'صنعاء': { lat: 15.225, lng: 44.265 },
  'عدن': { lat: 12.7855, lng: 45.0187 },
  'تعز': { lat: 13.5779, lng: 44.0178 },
  'حضرموت': { lat: 14.5425, lng: 49.1242 },
  'إب': { lat: 13.9759, lng: 44.1709 },
  'الحديدة': { lat: 14.7979, lng: 42.953 },
  'ذمار': { lat: 14.5427, lng: 44.4051 },
  'عمران': { lat: 15.6594, lng: 43.9439 },
  'مأرب': { lat: 15.4622, lng: 45.3228 },
  'شبوة': { lat: 14.5377, lng: 46.8319 },
  'أبين': { lat: 13.1287, lng: 45.3807 },
  'لحج': { lat: 13.0567, lng: 44.8831 },
  'البيضاء': { lat: 13.9852, lng: 45.5727 },
  'الضالع': { lat: 13.6957, lng: 44.7314 },
  'حجة': { lat: 15.6917, lng: 43.6028 },
  'صعدة': { lat: 16.9402, lng: 43.7639 },
  'المحويت': { lat: 15.4701, lng: 43.5448 },
  'ريمة': { lat: 14.6277, lng: 43.727 },
  'الجوف': { lat: 16.1656, lng: 44.7834 },
  'المهرة': { lat: 16.207, lng: 52.176 },
  'سقطرى': { lat: 12.6488, lng: 54.0209 },
};

export const DEFAULT_YEMEN_CENTER: GeoPoint = { lat: 15.3694, lng: 44.191 };

export function normalizeGovernorateName(governorate?: string | null): string {
  if (!governorate) return '';
  const cleaned = governorate
    .trim()
    .replace(/^محافظة\s+/, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
  if (
    cleaned.includes('امانه العاصمه') ||
    cleaned.includes('صنعاء (الامانه)') ||
    cleaned === 'الامانه'
  ) {
    return 'امانه العاصمه';
  }
  return cleaned;
}

export function doesGovernorateMatch(
  itemGov?: string | null,
  filterGov?: string | null
): boolean {
  if (!filterGov || filterGov === 'all') return true;
  if (!itemGov) return false;
  if (itemGov === filterGov) return true;
  return normalizeGovernorateName(itemGov) === normalizeGovernorateName(filterGov);
}

export function getGovernorateCenter(governorate?: string | null): GeoPoint {
  if (!governorate) return DEFAULT_YEMEN_CENTER;
  const trimmed = governorate.trim();
  if (YEMEN_GOVERNORATE_CENTERS[trimmed]) {
    return YEMEN_GOVERNORATE_CENTERS[trimmed];
  }
  const normalized = normalizeGovernorateName(trimmed);
  for (const [key, coords] of Object.entries(YEMEN_GOVERNORATE_CENTERS)) {
    const keyNorm = normalizeGovernorateName(key);
    if (normalized === keyNorm || normalized.includes(keyNorm) || keyNorm.includes(normalized)) {
      return coords;
    }
  }
  return DEFAULT_YEMEN_CENTER;
}

export function isValidLatLng(lat: unknown, lng: unknown): boolean {
  const latNum = typeof lat === 'number' ? lat : Number(lat);
  const lngNum = typeof lng === 'number' ? lng : Number(lng);
  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return false;
  if (latNum === 0 && lngNum === 0) return false;
  return latNum >= -90 && latNum <= 90 && lngNum >= -180 && lngNum <= 180;
}

export function normalizeGeoCoords(
  lat: unknown,
  lng: unknown
): { lat: number; lng: number } | null {
  if (lat === null || lat === undefined || lat === '' || lng === null || lng === undefined || lng === '') {
    return null;
  }
  const latNum = typeof lat === 'number' ? lat : Number(lat);
  const lngNum = typeof lng === 'number' ? lng : Number(lng);
  if (!isValidLatLng(latNum, lngNum)) return null;
  return {
    lat: Math.round(latNum * 1_000_000) / 1_000_000,
    lng: Math.round(lngNum * 1_000_000) / 1_000_000,
  };
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export interface ResolvedGovernorateMatch {
  governorate: string;
  distanceKm: number;
  insideYemen: boolean;
}

/**
 * Matches real GPS coordinates to the closest Yemen governorate using Haversine distance.
 * Filters against `availableGovernorates` (active entries) when supplied.
 */
export function resolveNearestGovernorate(
  coords: GeoPoint,
  availableGovernorates?: Array<string | { name: string; active?: boolean }>
): ResolvedGovernorateMatch {
  const allNames = Object.keys(YEMEN_GOVERNORATE_CENTERS);
  let globalMinKm = Infinity;
  for (const name of allNames) {
    const c = YEMEN_GOVERNORATE_CENTERS[name];
    const d = haversineDistanceKm(coords.lat, coords.lng, c.lat, c.lng);
    if (d < globalMinKm) {
      globalMinKm = d;
    }
  }

  const candidateNames =
    availableGovernorates && availableGovernorates.length > 0
      ? availableGovernorates
          .filter((g) => typeof g === 'string' || g.active !== false)
          .map((g) => (typeof g === 'string' ? g : g.name))
          .filter((name) => Boolean(name && name.trim()))
      : allNames;

  const listToSearch = candidateNames.length > 0 ? candidateNames : allNames;

  let bestName = listToSearch[0] || 'أمانة العاصمة';
  let bestDistance = Infinity;

  for (const name of listToSearch) {
    const center = getGovernorateCenter(name);
    const dist = haversineDistanceKm(coords.lat, coords.lng, center.lat, center.lng);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestName = name;
    }
  }

  return {
    governorate: bestName,
    distanceKm: Number.isFinite(bestDistance) ? bestDistance : 0,
    insideYemen: globalMinKm <= 280,
  };
}

export function formatDistanceAr(km: number | null | undefined): string {
  if (km === null || km === undefined || !Number.isFinite(km) || km < 0) return '';
  if (km < 1) {
    const meters = Math.max(10, Math.round((km * 1000) / 10) * 10);
    return `${meters} م`;
  }
  if (km < 10) {
    return `${km.toFixed(1)} كم`;
  }
  return `${Math.round(km)} كم`;
}

export function buildGoogleMapsDirectionsUrl(lat: number, lng: number): string {
  if (!isValidLatLng(lat, lng)) return '';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
}

export function buildGoogleMapsViewUrl(lat: number, lng: number): string {
  if (!isValidLatLng(lat, lng)) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
}

export function parseCoordsFromText(input: string): GeoPoint | null {
  const trimmed = String(input || '').trim();
  if (!trimmed) return null;

  // Match "@lat,lng" or "q=lat,lng" or "destination=lat,lng" or plain "lat, lng"
  const patterns = [
    /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /[?&](?:q|query|ll|destination)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /^(-?\d{1,2}(?:\.\d+)?)\s*[,،\s]\s*(-?\d{1,3}(?:\.\d+)?)$/,
  ];

  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match) {
      const normalized = normalizeGeoCoords(match[1], match[2]);
      if (normalized) return normalized;
    }
  }
  return null;
}

export interface ProximityItem<T> {
  item: T;
  distanceKm: number | null;
}

export function filterAndSortByProximity<T extends { lat?: number; lng?: number }>(
  items: T[],
  origin: GeoPoint | null,
  radiusKm: number | null = null
): ProximityItem<T>[] {
  const hasOrigin = origin !== null && isValidLatLng(origin.lat, origin.lng);

  const enriched = items.map((item): ProximityItem<T> => {
    if (!hasOrigin || !isValidLatLng(item.lat, item.lng)) {
      return { item, distanceKm: null };
    }
    const distanceKm = haversineDistanceKm(
      origin!.lat,
      origin!.lng,
      item.lat!,
      item.lng!
    );
    return { item, distanceKm };
  });

  const filtered =
    hasOrigin && typeof radiusKm === 'number' && radiusKm > 0
      ? enriched.filter(
          (entry) => entry.distanceKm !== null && entry.distanceKm <= radiusKm
        )
      : enriched;

  return filtered.sort((a, b) => {
    if (a.distanceKm !== null && b.distanceKm !== null) {
      return a.distanceKm - b.distanceKm;
    }
    if (a.distanceKm !== null) return -1;
    if (b.distanceKm !== null) return 1;
    return 0;
  });
}

/**
 * Sorts listing cards nearest-first using exact coordinates when available,
 * and falls back to the listing's governorate center for listings without exact pins.
 */
export function sortItemsByNearestLocation<
  T extends { lat?: number; lng?: number; governorate?: string }
>(items: T[], origin: GeoPoint | null): T[] {
  if (!origin || !isValidLatLng(origin.lat, origin.lng)) {
    return items;
  }

  const getRankKm = (item: T): number => {
    if (isValidLatLng(item.lat, item.lng)) {
      return haversineDistanceKm(origin.lat, origin.lng, item.lat!, item.lng!);
    }
    if (item.governorate) {
      const govCenter = getGovernorateCenter(item.governorate);
      return haversineDistanceKm(origin.lat, origin.lng, govCenter.lat, govCenter.lng) + 0.5;
    }
    return Number.POSITIVE_INFINITY;
  };

  return items
    .map((item, idx) => ({ item, idx, km: getRankKm(item) }))
    .sort((a, b) => (a.km !== b.km ? a.km - b.km : a.idx - b.idx))
    .map((entry) => entry.item);
}

export type BrowserGeoLocateResult =
  | { ok: true; coords: GeoPoint; accuracy?: number }
  | {
      ok: false;
      reason: 'unsupported' | 'denied' | 'timeout' | 'unavailable';
      message: string;
    };

export function requestBrowserGeoPosition(options?: {
  timeoutMs?: number;
}): Promise<BrowserGeoLocateResult> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({
        ok: false,
        reason: 'unsupported',
        message: 'المتصفح الحالي لا يدعم تحديد الموقع الجغرافي (GPS).',
      });
      return;
    }

    const totalTimeout = options?.timeoutMs ?? 10000;

    const handleSuccess = (pos: GeolocationPosition) => {
      const normalized = normalizeGeoCoords(
        pos.coords.latitude,
        pos.coords.longitude
      );
      if (!normalized) {
        resolve({
          ok: false,
          reason: 'unavailable',
          message: 'تعذر قراءة إحداثيات GPS صالحة من الجهاز.',
        });
        return;
      }
      resolve({
        ok: true,
        coords: normalized,
        accuracy: Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : undefined,
      });
    };

    const handleFinalError = (err: GeolocationPositionError) => {
      if (err?.code === 1) {
        resolve({
          ok: false,
          reason: 'denied',
          message:
            'يرجى السماح بصلاحية الوصول إلى الموقع (GPS) في المتصفح لتحديد منطقتك الفعلية.',
        });
        return;
      }
      if (err?.code === 3) {
        resolve({
          ok: false,
          reason: 'timeout',
          message:
            'انتهت مهلة تحديد الموقع. تأكد من تفعيل خدمة الموقع وأعد المحاولة.',
        });
        return;
      }
      resolve({
        ok: false,
        reason: 'unavailable',
        message:
          'تعذر تحديد موقعك الفعلي حالياً. يمكنك اختيار المحافظة يدوياً.',
      });
    };

    navigator.geolocation.getCurrentPosition(
      handleSuccess,
      (err) => {
        // Permission denied cannot recover via fallback
        if (err?.code === 1) {
          handleFinalError(err);
          return;
        }
        // Retry once with standard/Wi-Fi accuracy and fresh live reading (maximumAge: 0)
        navigator.geolocation.getCurrentPosition(handleSuccess, handleFinalError, {
          enableHighAccuracy: false,
          timeout: Math.max(4000, Math.round(totalTimeout * 0.6)),
          maximumAge: 0,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: Math.max(4000, Math.round(totalTimeout * 0.7)),
        maximumAge: 0,
      }
    );
  });
}
