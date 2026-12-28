import React, { useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation } from 'lucide-react';
import type { PlatformOrder } from '../types/platform';
import { getInterpolatedDriverPosition } from '../utils/accountingEngine';
import { isValidGeoCoordinate } from '../utils/authPersistence';
import { isStorePickupOrder } from '../utils/commissionEngine';

interface LiveOrderGoogleMapProps {
  order: PlatformOrder;
  apiKey: string;
}

interface LatLngPoint {
  lat: number;
  lng: number;
}

const RouteOverlayAndBounds: React.FC<{
  orderKey: string;
  pickup: LatLngPoint;
  driver: LatLngPoint;
  dropoff: LatLngPoint;
  cancelled: boolean;
}> = ({ orderKey, pickup, driver, dropoff, cancelled }) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const coreLib = useMapsLibrary('core');

  // Fit bounds when switching between orders
  useEffect(() => {
    if (!map || !coreLib?.LatLngBounds) {
      return;
    }
    const bounds = new coreLib.LatLngBounds();
    bounds.extend(pickup);
    bounds.extend(driver);
    bounds.extend(dropoff);
    map.fitBounds(bounds, { top: 48, right: 48, bottom: 48, left: 48 });
  }, [map, coreLib, orderKey]);

  // Draw live route polylines
  useEffect(() => {
    if (!map || !mapsLib?.Polyline) {
      return;
    }

    const plannedPath = new mapsLib.Polyline({
      path: [pickup, dropoff],
      geodesic: true,
      strokeColor: '#64748B',
      strokeOpacity: 0.55,
      strokeWeight: 3,
      map,
    });

    const activePath = new mapsLib.Polyline({
      path: [pickup, driver],
      geodesic: true,
      strokeColor: cancelled ? '#DC2626' : '#0E7C5B',
      strokeOpacity: 0.92,
      strokeWeight: 5,
      map,
    });

    return () => {
      plannedPath.setMap(null);
      activePath.setMap(null);
    };
  }, [map, mapsLib, pickup, driver, dropoff, cancelled]);

  return null;
};

const MapCanvasContent: React.FC<{
  order: PlatformOrder;
  pickup: LatLngPoint;
  driver: LatLngPoint;
  dropoff: LatLngPoint;
  hasLiveGps: boolean;
}> = ({ order, pickup, driver, dropoff, hasLiveGps }) => {
  const status = useApiLoadingStatus();
  const [driverMarkerRef, driverMarker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);

  if (
    status === APILoadingStatus.FAILED ||
    status === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="h-[240px] sm:h-[280px] w-full rounded-xl bg-[#F7F6F2] border border-[#E2DFD7] text-[#121619] p-6 flex flex-col items-center justify-center text-center gap-2">
        <MapPin className="w-7 h-7 text-[#0E7C5B]" />
        <div className="text-sm font-bold">
          تعذر تحميل الخريطة التفاعلية حالياً
        </div>
        <p className="text-xs text-[#4B5563] max-w-md">
          يمكنك فتح المسار المباشر من خلال رابط خرائط جوجل أعلى هذا القسم.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-[320px] sm:h-[360px] w-full rounded-xl overflow-hidden border border-[#E2DFD7]">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={driver}
        defaultZoom={12}
        gestureHandling="greedy"
        disableDefaultUI={false}
        style={{ width: '100%', height: '100%' }}
      >
        <RouteOverlayAndBounds
          orderKey={order.id}
          pickup={pickup}
          driver={driver}
          dropoff={dropoff}
          cancelled={order.status === 'cancelled'}
        />

        {/* Pickup / Merchant Marker */}
        <AdvancedMarker
          position={pickup}
          title={`نقطة الاستلام: ${order.storeName}`}
        >
          <Pin
            background="#D4A459"
            borderColor="#92400E"
            glyphColor="#121619"
            scale={1.1}
          />
        </AdvancedMarker>

        {/* Customer Dropoff Marker */}
        <AdvancedMarker
          position={dropoff}
          title={`موقع التسليم: ${order.dropoffDistrict}`}
        >
          <Pin
            background="#0E7C5B"
            borderColor="#065F46"
            glyphColor="#FFFFFF"
            scale={1.15}
          />
        </AdvancedMarker>

        {/* Live Driver Marker + Anchored InfoWindow */}
        <AdvancedMarker
          ref={driverMarkerRef}
          position={driver}
          title={order.driverName || 'الكابتن الميداني'}
          onClick={() => setInfoOpen((v) => !v)}
        >
          <Pin
            background={order.status === 'cancelled' ? '#DC2626' : '#121619'}
            borderColor="#FFFFFF"
            glyphColor="#FFFFFF"
            scale={1.25}
          />
        </AdvancedMarker>

        {infoOpen && driverMarker && !isStorePickupOrder(order) && (
          <InfoWindow
            anchor={driverMarker}
            onCloseClick={() => setInfoOpen(false)}
            maxWidth={240}
          >
            <div dir="rtl" className="text-right space-y-1 p-0.5 text-[#121619]">
              <div className="text-xs font-bold flex items-center gap-1">
                <Navigation className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                <span>{order.driverName || 'بانتظار تعيين الكابتن'}</span>
              </div>
              <div className="text-[11px] text-[#4B5563]">
                {hasLiveGps
                  ? 'موقع مباشر على المسار'
                  : 'موقع تقديري على مسار التوصيل'}
              </div>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
};

export const LiveOrderGoogleMap: React.FC<LiveOrderGoogleMapProps> = ({
  order,
  apiKey,
}) => {
  const { pickup, driver, dropoff, hasLiveGps } = useMemo(() => {
    const c = order.coordinates;
    const pickupPt: LatLngPoint = { lat: c.pickupLat, lng: c.pickupLng };
    const dropoffPt: LatLngPoint = { lat: c.dropoffLat, lng: c.dropoffLng };
    const liveValid = isValidGeoCoordinate(c.driverLat, c.driverLng);
    const driverPt: LatLngPoint = liveValid
      ? { lat: c.driverLat!, lng: c.driverLng! }
      : getInterpolatedDriverPosition(c);

    return {
      pickup: pickupPt,
      driver: driverPt,
      dropoff: dropoffPt,
      hasLiveGps: liveValid,
    };
  }, [order.coordinates]);

  if (!apiKey) {
    const progressPct =
      order.status === 'delivered'
        ? 100
        : order.status === 'cancelled'
          ? 0
          : Math.max(8, Math.min(95, Math.round(order.coordinates.driverProgress || 25)));

    return (
      <div
        data-testid="live-map-no-key-fallback"
        className="w-full rounded-xl bg-[#F7F6F2] border border-[#E2DFD7] p-6 sm:p-8 space-y-5"
      >
        <div className="flex items-center justify-between gap-4 text-xs text-[#4B5563]">
          <div className="space-y-0.5">
            <div className="text-[11px] text-[#6B7280]">نقطة الاستلام</div>
            <div className="text-sm font-bold text-[#121619]">
              {order.storeName}
            </div>
            <div>
              {order.pickupGovernorate} · {order.pickupDistrict}
            </div>
          </div>

          <div className="space-y-0.5 text-left">
            <div className="text-[11px] text-[#6B7280]">
              {isStorePickupOrder(order) ? 'طريقة التسليم' : 'وجهة التسليم'}
            </div>
            <div className="text-sm font-bold text-[#121619]">
              {isStorePickupOrder(order) ? 'مباشر من مقر المتجر' : order.dropoffDistrict}
            </div>
            <div>
              {isStorePickupOrder(order) ? 'بدون توصيل / بدون سائق' : order.dropoffGovernorate}
            </div>
          </div>
        </div>

        <div className="relative h-2 rounded-full bg-[#E2DFD7] overflow-hidden">
          <div
            className={`absolute inset-y-0 right-0 rounded-full transition-all ${
              order.status === 'cancelled' ? 'bg-red-600' : 'bg-[#0E7C5B]'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B5563]">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[#0E7C5B]" />
            <span>
              {isStorePickupOrder(order)
                ? order.status === 'delivered'
                  ? 'تم استلام الطلب من مقر المتجر بنجاح'
                  : order.status === 'cancelled'
                    ? 'تم إلغاء الطلب'
                    : order.status === 'awaiting_driver'
                      ? 'الطلب جاهز للاستلام من مقر المتجر'
                      : 'جاري تجهيز الطلب في مقر المتجر للاستلام المباشر'
                : order.status === 'delivered'
                  ? 'تم الوصول إلى وجهة التسليم'
                  : order.status === 'cancelled'
                    ? 'تم إيقاف مسار التوصيل'
                    : hasLiveGps
                      ? 'جاري تتبع موقع الكابتن على المسار'
                      : `التقدم التقديري للمسار ${progressPct}%`}
            </span>
          </span>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="live-google-map-container" className="w-full">
      <APIProvider
        apiKey={apiKey}
        language="ar"
        region="YE"
        libraries={['marker']}
      >
        <MapCanvasContent
          order={order}
          pickup={pickup}
          driver={driver}
          dropoff={dropoff}
          hasLiveGps={hasLiveGps}
        />
      </APIProvider>
    </div>
  );
};
