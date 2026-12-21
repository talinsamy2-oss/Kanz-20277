import React, { useEffect, useMemo, useState } from 'react';
import {
  CircleMarker,
  MapContainer,
  Polyline,
  Popup,
  TileLayer,
  ZoomControl,
  useMap,
} from 'react-leaflet';
import { latLngBounds } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Navigation } from 'lucide-react';
import type { PlatformOrder } from '../types/platform';
import { isValidGeoCoordinate } from '../utils/authPersistence';
import { fetchOsrmRoadRoute, type RoadRoute } from '../utils/osrmRouting';

interface LiveOrderMapProps {
  order: PlatformOrder;
}

interface LatLngPoint {
  lat: number;
  lng: number;
}

const FALLBACK_MAP_POINT: LatLngPoint = { lat: 15.3694, lng: 44.1910 };
const ROUTING_BASE_URL =
  import.meta.env.VITE_OSRM_ROUTING_URL || 'https://router.project-osrm.org';

const toLatLng = (point: LatLngPoint): [number, number] => [point.lat, point.lng];

function nearestRouteIndex(points: LatLngPoint[], target: LatLngPoint): number {
  let nearestIndex = 0;
  let nearestDistance = Number.POSITIVE_INFINITY;
  const longitudeScale = Math.cos((target.lat * Math.PI) / 180);

  points.forEach((point, index) => {
    const latitudeDelta = point.lat - target.lat;
    const longitudeDelta = (point.lng - target.lng) * longitudeScale;
    const distance = latitudeDelta * latitudeDelta + longitudeDelta * longitudeDelta;
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  });

  return nearestIndex;
}

const FitRouteBounds: React.FC<{
  orderId: string;
  boundsPoints: LatLngPoint[];
  driver: LatLngPoint | null;
}> = ({ orderId, boundsPoints, driver }) => {
  const map = useMap();

  useEffect(() => {
    const points = boundsPoints.map(toLatLng);
    if (driver) points.push(toLatLng(driver));
    map.fitBounds(latLngBounds(points), {
      padding: [32, 32],
      maxZoom: 14,
      animate: false,
    });
  }, [map, orderId, boundsPoints, driver]);

  return null;
};

export const LiveOrderMap: React.FC<LiveOrderMapProps> = ({ order }) => {
  const { pickup, driver, dropoff, routeCoordinatesValid } = useMemo(() => {
    const coordinates = order.coordinates;
    const pickupValid = isValidGeoCoordinate(coordinates?.pickupLat, coordinates?.pickupLng);
    const dropoffValid = isValidGeoCoordinate(coordinates?.dropoffLat, coordinates?.dropoffLng);
    if (!pickupValid || !dropoffValid) {
      return {
        pickup: FALLBACK_MAP_POINT,
        driver: null,
        dropoff: FALLBACK_MAP_POINT,
        routeCoordinatesValid: false,
      };
    }

    const pickupPoint: LatLngPoint = {
      lat: coordinates.pickupLat,
      lng: coordinates.pickupLng,
    };
    const dropoffPoint: LatLngPoint = {
      lat: coordinates.dropoffLat,
      lng: coordinates.dropoffLng,
    };
    const liveGpsValid = isValidGeoCoordinate(
      coordinates.driverLat,
      coordinates.driverLng
    );
    return {
      pickup: pickupPoint,
      driver: liveGpsValid
        ? { lat: coordinates.driverLat!, lng: coordinates.driverLng! }
        : null,
      dropoff: dropoffPoint,
      routeCoordinatesValid: true,
    };
  }, [order.coordinates]);

  const [route, setRoute] = useState<RoadRoute | null>(null);
  const [routeStatus, setRouteStatus] = useState<'loading' | 'ready' | 'unavailable'>(
    'loading'
  );
  const [tileFallback, setTileFallback] = useState(false);

  useEffect(() => {
    if (!routeCoordinatesValid) return;
    const controller = new AbortController();
    setRoute(null);
    setRouteStatus('loading');

    void fetchOsrmRoadRoute({
      baseUrl: ROUTING_BASE_URL,
      start: pickup,
      end: dropoff,
      signal: controller.signal,
    })
      .then((result) => {
        if (controller.signal.aborted) return;
        setRoute(result);
        setRouteStatus('ready');
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setRoute(null);
        setRouteStatus('unavailable');
      });

    return () => controller.abort();
  }, [dropoff, pickup, routeCoordinatesValid]);

  const boundsPoints = useMemo(
    () => route?.points ?? [pickup, dropoff],
    [dropoff, pickup, route]
  );

  if (!routeCoordinatesValid) {
    return (
      <div
        data-testid="live-map-invalid-coordinates-fallback"
        className="h-[320px] sm:h-[360px] w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 flex flex-col items-center justify-center gap-2 p-5 text-center"
        role="status"
      >
        <MapPin className="w-7 h-7 text-amber-700" />
        <p className="text-sm font-bold text-stone-800 dark:text-stone-100">
          لا تتوفر إحداثيات كافية لعرض خريطة هذا الطلب
        </p>
        <p className="text-xs text-stone-600 dark:text-stone-300">
          ستبقى تفاصيل الطلب وحالته متاحة أدناه.
        </p>
      </div>
    );
  }

  const locationUpdatedAt = order.coordinates.locationUpdatedAt;
  const locationAgeSeconds = locationUpdatedAt
    ? Math.max(0, Math.floor((Date.now() - new Date(locationUpdatedAt).getTime()) / 1000))
    : null;
  const locationIsStale = locationAgeSeconds === null || locationAgeSeconds > 60;

  const driverRouteIndex = driver && route
    ? nearestRouteIndex(route.points, driver)
    : -1;
  const traveledRoute = driver && route && driverRouteIndex > 0
    ? route.points.slice(0, driverRouteIndex + 1)
    : [];

  return (
    <div
      data-testid="live-open-map-container"
      className="relative h-[360px] sm:h-[430px] w-full rounded-xl overflow-hidden border border-[#CED4D0] bg-[#EEF1EE]"
      aria-label="خريطة تتبع الطلب"
    >
      <MapContainer
        center={toLatLng(driver || pickup)}
        zoom={12}
        scrollWheelZoom
        doubleClickZoom
        zoomControl={false}
        style={{ width: '100%', height: '100%', background: '#EEF1EE' }}
      >
        <TileLayer
          attribution={tileFallback
            ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'}
          url={tileFallback
            ? 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
            : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'}
          subdomains={tileFallback ? ['a', 'b', 'c'] : ['a', 'b', 'c', 'd']}
          maxZoom={20}
          eventHandlers={{
            tileerror: () => {
              if (!tileFallback) setTileFallback(true);
            },
          }}
        />
        <ZoomControl position="bottomright" />
        <FitRouteBounds
          orderId={order.id}
          boundsPoints={boundsPoints}
          driver={driver}
        />
        {route && (
          <Polyline
            positions={route.points.map(toLatLng)}
            pathOptions={{ color: '#64748B', opacity: 0.75, weight: 5 }}
          />
        )}
        {traveledRoute.length > 1 && (
          <Polyline
            positions={traveledRoute.map(toLatLng)}
            pathOptions={{
              color: order.status === 'cancelled' ? '#DC2626' : '#0E7C5B',
              opacity: 0.98,
              weight: 6,
            }}
          />
        )}
        <CircleMarker
          center={toLatLng(pickup)}
          radius={9}
          pathOptions={{ color: '#92400E', fillColor: '#D4A459', fillOpacity: 1 }}
        >
          <Popup>
            <div dir="rtl" className="text-right space-y-1">
              <div className="flex items-center gap-1 font-bold">
                <MapPin className="w-4 h-4 text-amber-700" /> نقطة الاستلام
              </div>
              <div>{order.storeName}</div>
            </div>
          </Popup>
        </CircleMarker>
        <CircleMarker
          center={toLatLng(dropoff)}
          radius={9}
          pathOptions={{ color: '#065F46', fillColor: '#0E7C5B', fillOpacity: 1 }}
        >
          <Popup>
            <div dir="rtl" className="text-right space-y-1">
              <div className="flex items-center gap-1 font-bold">
                <MapPin className="w-4 h-4 text-emerald-700" /> موقع التسليم
              </div>
              <div>{order.dropoffDistrict}</div>
            </div>
          </Popup>
        </CircleMarker>
        {driver && (
          <CircleMarker
            center={toLatLng(driver)}
            radius={11}
            pathOptions={{
              color: '#FFFFFF',
              weight: 3,
              fillColor: order.status === 'cancelled' ? '#DC2626' : '#121619',
              fillOpacity: 1,
            }}
          >
            <Popup>
              <div dir="rtl" className="text-right space-y-1">
                <div className="flex items-center gap-1 font-bold">
                  <Navigation className="w-4 h-4 text-emerald-700" />
                  {order.driverName || 'السائق'}
                </div>
                <div className={`text-xs ${locationIsStale ? 'text-amber-700' : 'text-emerald-700'}`}>
                  {locationIsStale ? 'آخر موقع GPS مسجل' : 'موقع GPS فعلي مباشر'}
                </div>
                <div className="text-xs font-mono">
                  {driver.lat.toFixed(5)}, {driver.lng.toFixed(5)}
                </div>
                {typeof order.coordinates.driverAccuracyMeters === 'number' && (
                  <div className="text-xs text-stone-600">
                    دقة الموقع: ±{order.coordinates.driverAccuracyMeters} م
                  </div>
                )}
              </div>
            </Popup>
          </CircleMarker>
        )}
      </MapContainer>
      <div className="absolute top-3 right-3 z-[1000] rounded-md bg-white/95 px-3 py-2 text-xs font-semibold text-stone-800 shadow-sm">
        {route ? (
          <span>
            مسار طرق {(route.distanceMeters / 1000).toFixed(1)} كم
            {' · '}
            نحو {Math.max(1, Math.round(route.durationSeconds / 60))} دقيقة
          </span>
        ) : routeStatus === 'loading' ? (
          <span>جارٍ حساب المسار على الطرق...</span>
        ) : (
          <span>تعذر حساب مسار الطرق حاليًا</span>
        )}
      </div>
      {!driver && (
        <div className="absolute bottom-3 left-3 z-[1000] rounded-md bg-white/95 px-3 py-2 text-xs text-stone-700 shadow-sm">
          موقع السائق المباشر غير متاح
        </div>
      )}
      {driver && locationIsStale && (
        <div className="absolute bottom-3 left-3 z-[1000] rounded-md bg-amber-50/95 px-3 py-2 text-xs font-semibold text-amber-800 shadow-sm">
          آخر موقع GPS قديم أو غير محدث مؤخراً
        </div>
      )}
    </div>
  );
};