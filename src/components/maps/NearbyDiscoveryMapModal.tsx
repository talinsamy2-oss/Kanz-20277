import React, { useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Crosshair,
  ExternalLink,
  Hospital,
  Loader2,
  MapPin,
  Navigation,
  Pill,
  Search,
  Store,
  Wrench,
  X,
} from 'lucide-react';
import {
  buildGoogleMapsDirectionsUrl,
  filterAndSortByProximity,
  formatDistanceAr,
  getGovernorateCenter,
  isValidLatLng,
  normalizeGeoCoords,
  resolveNearestGovernorate,
  type GeoPoint,
} from '../../utils/geoLocationEngine';

export type NearbyPlaceType = 'store' | 'craftsman' | 'healthcare' | 'pharmacy';

export interface NearbyPlaceItem {
  id: string;
  type: NearbyPlaceType;
  name: string;
  subtitle: string;
  governorate: string;
  district: string;
  address?: string;
  workingHours?: string;
  phone?: string;
  lat?: number;
  lng?: number;
  verified?: boolean;
  emergency24h?: boolean;
  rating?: number;
  actionLabel?: string;
}

interface NearbyDiscoveryMapModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey?: string;
  items: NearbyPlaceItem[];
  defaultFilter?: 'all' | NearbyPlaceType;
  defaultGovernorate?: string;
  onSelectItem?: (item: NearbyPlaceItem) => void;
  initialUserLocation?: GeoPoint | null;
  onUserLocationChange?: (pt: GeoPoint) => void;
}

const TYPE_META: Record<
  NearbyPlaceType,
  { label: string; color: string; border: string; icon: React.ComponentType<{ className?: string }> }
> = {
  store: { label: 'متاجر', color: '#0E7C5B', border: '#065F46', icon: Store },
  craftsman: { label: 'مهنيون وحرفيون', color: '#D4A459', border: '#92400E', icon: Wrench },
  healthcare: { label: 'مستشفيات وعيادات', color: '#DC2626', border: '#991B1B', icon: Hospital },
  pharmacy: { label: 'صيدليات', color: '#0F766E', border: '#115E59', icon: Pill },
};

const RADIUS_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: 2, label: '2 كم' },
  { value: 5, label: '5 كم' },
  { value: 10, label: '10 كم' },
  { value: 25, label: '25 كم' },
  { value: null, label: 'الكل' },
];

const BoundsController: React.FC<{
  origin: GeoPoint | null;
  points: GeoPoint[];
  selected: GeoPoint | null;
  fitVersion: number;
}> = ({ origin, points, selected, fitVersion }) => {
  const map = useMap();
  const coreLib = useMapsLibrary('core');

  useEffect(() => {
    if (!map || !selected || !isValidLatLng(selected.lat, selected.lng)) return;
    map.panTo(selected);
    map.setZoom(15);
  }, [map, selected?.lat, selected?.lng]);

  useEffect(() => {
    if (!map || !coreLib?.LatLngBounds) return;
    const valid = points.filter((p) => isValidLatLng(p.lat, p.lng));
    if (origin && isValidLatLng(origin.lat, origin.lng)) {
      valid.push(origin);
    }
    if (valid.length === 0) return;
    if (valid.length === 1) {
      map.panTo(valid[0]);
      map.setZoom(14);
      return;
    }
    const bounds = new coreLib.LatLngBounds();
    valid.slice(0, 40).forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, { top: 44, right: 44, bottom: 44, left: 44 });
  }, [map, coreLib, fitVersion]);

  return null;
};

const NearbyMapCanvas: React.FC<{
  center: GeoPoint;
  origin: GeoPoint | null;
  entries: Array<{ item: NearbyPlaceItem; distanceKm: number | null }>;
  selectedId: string | null;
  fitVersion: number;
  onSelectPin: (id: string | null) => void;
  onAction: (item: NearbyPlaceItem) => void;
}> = ({ center, origin, entries, selectedId, fitVersion, onSelectPin, onAction }) => {
  const status = useApiLoadingStatus();

  const pinnedEntries = useMemo(
    () => entries.filter((e) => isValidLatLng(e.item.lat, e.item.lng)),
    [entries]
  );

  const activeEntry = useMemo(
    () => pinnedEntries.find((e) => e.item.id === selectedId) || null,
    [pinnedEntries, selectedId]
  );

  const selectedPoint =
    activeEntry && isValidLatLng(activeEntry.item.lat, activeEntry.item.lng)
      ? { lat: activeEntry.item.lat!, lng: activeEntry.item.lng! }
      : null;

  if (
    status === APILoadingStatus.FAILED ||
    status === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="h-[300px] lg:h-full w-full rounded-xl bg-[#121619] border border-[#272D33] text-white p-6 flex flex-col items-center justify-center text-center gap-2">
        <MapPin className="w-7 h-7 text-[#D4A459]" />
        <p className="text-sm font-bold">تعذر تحميل خرائط جوجل التفاعلية حالياً</p>
        <p className="text-xs text-[#CBD5E1] max-w-sm">
          القائمة المرتبة حسب الأقرب إليك متوفرة بالكامل بجانب الخريطة مع روابط الاتجاهات المباشرة.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-[300px] lg:h-full min-h-[300px] w-full rounded-xl overflow-hidden border border-[#E2DFD7] dark:border-[#272D33]">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={origin || center}
        defaultZoom={12}
        gestureHandling="greedy"
        disableDefaultUI={false}
        streetViewControl={false}
        mapTypeControl={false}
        style={{ width: '100%', height: '100%' }}
        onClick={() => onSelectPin(null)}
      >
        <BoundsController
          origin={origin}
          points={pinnedEntries.map((e) => ({ lat: e.item.lat!, lng: e.item.lng! }))}
          selected={selectedPoint}
          fitVersion={fitVersion}
        />

        {origin && (
          <AdvancedMarker position={origin} title="موقعك الحالي">
            <Pin
              background="#121619"
              borderColor="#FFFFFF"
              glyphColor="#D4A459"
              scale={1.25}
            />
          </AdvancedMarker>
        )}

        {pinnedEntries.map(({ item }) => {
          const meta = TYPE_META[item.type];
          const isSelected = item.id === selectedId;
          return (
            <AdvancedMarker
              key={item.id}
              position={{ lat: item.lat!, lng: item.lng! }}
              title={item.name}
              onClick={() => onSelectPin(item.id)}
            >
              <Pin
                background={meta.color}
                borderColor={isSelected ? '#121619' : meta.border}
                glyphColor="#FFFFFF"
                scale={isSelected ? 1.3 : 1.05}
              />
            </AdvancedMarker>
          );
        })}

        {activeEntry && isValidLatLng(activeEntry.item.lat, activeEntry.item.lng) && (
          <InfoWindow
            position={{ lat: activeEntry.item.lat!, lng: activeEntry.item.lng! }}
            onCloseClick={() => onSelectPin(null)}
            maxWidth={260}
          >
            <div dir="rtl" className="text-right space-y-1.5 p-1 text-[#121619]">
              <div className="flex items-start justify-between gap-2">
                <div className="font-bold text-xs leading-snug">{activeEntry.item.name}</div>
              </div>
              <div className="text-[11px] text-[#4B5563]">
                {TYPE_META[activeEntry.item.type].label} • {activeEntry.item.district || activeEntry.item.governorate}
              </div>
              {activeEntry.item.address && (
                <div className="text-[11px] text-[#4B5563]">{activeEntry.item.address}</div>
              )}
              {activeEntry.distanceKm !== null && (
                <div className="text-[11px] font-bold text-[#0E7C5B] font-mono-num">
                  يبعد عنك: {formatDistanceAr(activeEntry.distanceKm)}
                </div>
              )}
              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => onAction(activeEntry.item)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#0E7C5B] text-white text-[11px] font-bold cursor-pointer"
                >
                  {activeEntry.item.actionLabel || 'عرض التفاصيل'}
                </button>
                <a
                  href={buildGoogleMapsDirectionsUrl(activeEntry.item.lat!, activeEntry.item.lng!)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[#D4CEC2] text-[#121619] text-[11px] font-bold"
                >
                  <Navigation className="w-3 h-3" />
                  <span>اتجاهات</span>
                </a>
              </div>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
};

export const NearbyDiscoveryMapModal: React.FC<NearbyDiscoveryMapModalProps> = ({
  isOpen,
  onClose,
  apiKey = '',
  items,
  defaultFilter = 'all',
  defaultGovernorate = 'أمانة العاصمة',
  onSelectItem,
  initialUserLocation = null,
  onUserLocationChange,
}) => {
  const [filterType, setFilterType] = useState<'all' | NearbyPlaceType>(defaultFilter);
  const [radiusKm, setRadiusKm] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [origin, setOrigin] = useState<GeoPoint | null>(initialUserLocation);
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fitVersion, setFitVersion] = useState(1);

  useEffect(() => {
    if (isOpen) {
      setFilterType(defaultFilter);
      setFitVersion((v) => v + 1);
    }
  }, [isOpen, defaultFilter]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [isOpen, onClose]);

  useEffect(() => {
    if (initialUserLocation && isValidLatLng(initialUserLocation.lat, initialUserLocation.lng)) {
      setOrigin(initialUserLocation);
    }
  }, [initialUserLocation?.lat, initialUserLocation?.lng]);

  const handleLocateMe = () => {
    setGeoMessage('');
    if (!navigator.geolocation) {
      setGeoMessage('متصفحك لا يدعم تحديد الموقع التلقائي.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const normalized = normalizeGeoCoords(pos.coords.latitude, pos.coords.longitude);
        if (!normalized) return;
        setOrigin(normalized);
        onUserLocationChange?.(normalized);
        setFitVersion((v) => v + 1);
        const matched = resolveNearestGovernorate(normalized);
        setGeoMessage(
          matched.insideYemen
            ? `تم تحديد موقعك الفعلي (${matched.governorate}) وترتيب النتائج من الأقرب إلى الأبعد.`
            : `موقعك خارج اليمن — تم ترتيب النتائج من موقعك الفعلي (أقرب محافظة: ${matched.governorate}).`
        );
      },
      () => {
        setLocating(false);
        setGeoMessage('تعذر الوصول لموقعك. يرجى تفعيل صلاحية الموقع في المتصفح.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const filteredSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const byType = items.filter((item) => {
      if (filterType !== 'all' && item.type !== filterType) return false;
      if (q) {
        const hay = `${item.name} ${item.subtitle} ${item.governorate} ${item.district} ${item.address || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return filterAndSortByProximity(byType, origin, radiusKm);
  }, [items, filterType, searchQuery, origin, radiusKm]);

  const pinnedCount = useMemo(
    () => filteredSorted.filter((e) => isValidLatLng(e.item.lat, e.item.lng)).length,
    [filteredSorted]
  );

  const defaultCenter = getGovernorateCenter(defaultGovernorate);

  if (!isOpen) return null;

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="البحث عن القريب منك عبر الخريطة والموقع"
      className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[94vh] bg-[#FAFAF8] dark:bg-[#121619] rounded-2xl border border-[#E2DFD7] dark:border-[#272D33] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2DFD7] dark:border-[#272D33] bg-white dark:bg-[#171C21] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0E7C5B]/15 text-[#0E7C5B] flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-[#121619] dark:text-[#F5F2EB] truncate">
                البحث عن القريب منك عبر الخريطة والموقع
              </h2>
              <p className="text-[11px] text-[#5B646D] dark:text-[#CBD5E1] truncate">
                متاجر • مستشفيات وعيادات • صيدليات • مهنيون وحرفيون ({pinnedCount} موقع مثبت على الخريطة)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-[#E2DFD7] dark:border-[#272D33] text-[#374151] dark:text-[#CBD5E1] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            aria-label="إغلاق الخريطة"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#E2DFD7] dark:border-[#272D33] bg-[#F4F2EC] dark:bg-[#14181D] space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم متجر، مستشفى، عيادة، أو مهني..."
                className="w-full pr-9 pl-3 py-2 rounded-xl border border-[#D4CEC2] dark:border-[#2F3740] bg-white dark:bg-[#1B2127] text-xs text-[#121619] dark:text-[#F5F2EB] focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]/30"
              />
            </div>

            <button
              type="button"
              onClick={handleLocateMe}
              disabled={locating}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0E7C5B] hover:bg-[#0B664A] text-white text-xs font-bold shrink-0 disabled:opacity-60 cursor-pointer"
            >
              {locating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Crosshair className="w-3.5 h-3.5" />
              )}
              <span>{origin ? 'تحديث موقعي' : 'تحديد موقعي (GPS)'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setFilterType('all');
                  setFitVersion((v) => v + 1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  filterType === 'all'
                    ? 'bg-[#121619] text-white dark:bg-[#D4A459] dark:text-[#121619]'
                    : 'bg-white dark:bg-[#1B2127] text-[#374151] dark:text-[#CBD5E1] border border-[#D4CEC2] dark:border-[#2F3740]'
                }`}
              >
                الكل
              </button>
              {(Object.keys(TYPE_META) as NearbyPlaceType[]).map((t) => {
                const meta = TYPE_META[t];
                const Icon = meta.icon;
                const active = filterType === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setFilterType(t);
                      setFitVersion((v) => v + 1);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'text-white border border-transparent'
                        : 'bg-white dark:bg-[#1B2127] text-[#374151] dark:text-[#CBD5E1] border border-[#D4CEC2] dark:border-[#2F3740]'
                    }`}
                    style={active ? { backgroundColor: meta.color } : undefined}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>

            {origin && (
              <div className="flex items-center gap-1">
                <span className="text-[11px] font-bold text-[#5B646D] dark:text-[#CBD5E1] ml-1">
                  النطاق:
                </span>
                {RADIUS_OPTIONS.map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => {
                      setRadiusKm(opt.value);
                      setFitVersion((v) => v + 1);
                    }}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                      radiusKm === opt.value
                        ? 'bg-[#0E7C5B] text-white'
                        : 'bg-white dark:bg-[#1B2127] text-[#374151] dark:text-[#CBD5E1] border border-[#D4CEC2] dark:border-[#2F3740]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {geoMessage && (
            <p className="text-[11px] font-semibold text-[#0E7C5B] dark:text-[#34D399]">
              {geoMessage}
            </p>
          )}
        </div>

        {/* Body: Map + Ranked Proximity List */}
        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 sm:p-4">
          {/* Map */}
          <div className="lg:col-span-7 min-h-[300px] lg:h-full">
            {apiKey ? (
              <APIProvider
                apiKey={apiKey}
                language="ar"
                region="YE"
                libraries={['marker']}
              >
                <NearbyMapCanvas
                  center={defaultCenter}
                  origin={origin}
                  entries={filteredSorted}
                  selectedId={selectedId}
                  fitVersion={fitVersion}
                  onSelectPin={setSelectedId}
                  onAction={(item) => {
                    onSelectItem?.(item);
                    onClose();
                  }}
                />
              </APIProvider>
            ) : (
              <div className="h-[300px] lg:h-full w-full rounded-xl bg-[#121619] border border-[#272D33] text-white p-6 flex flex-col items-center justify-center text-center gap-2">
                <MapPin className="w-7 h-7 text-[#D4A459]" />
                <p className="text-sm font-bold">عرض القائمة مرتبة حسب الأقرب إليك</p>
                <p className="text-xs text-[#CBD5E1] max-w-sm">
                  خريطة جوجل التفاعلية غير متوفرة حالياً، يمكنك استخدام زر تحديد الموقع والاطلاع على المسافات وروابط الاتجاهات المباشرة.
                </p>
              </div>
            )}
          </div>

          {/* Ranked List */}
          <div className="lg:col-span-5 lg:h-full lg:overflow-y-auto space-y-2 pl-0.5">
            {filteredSorted.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D4CEC2] dark:border-[#2F3740] p-6 text-center space-y-2">
                <MapPin className="w-7 h-7 mx-auto text-[#9CA3AF]" />
                <p className="text-sm font-bold text-[#121619] dark:text-[#F5F2EB]">
                  لا توجد نتائج ضمن هذا النطاق
                </p>
                <p className="text-xs text-[#5B646D] dark:text-[#CBD5E1]">
                  جرّب توسيع نطاق المسافة أو تغيير التصنيف.
                </p>
              </div>
            ) : (
              filteredSorted.map(({ item, distanceKm }) => {
                const meta = TYPE_META[item.type];
                const Icon = meta.icon;
                const hasPin = isValidLatLng(item.lat, item.lng);
                const isSelected = selectedId === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className={`rounded-xl border p-3 bg-white dark:bg-[#171C21] transition cursor-pointer ${
                      isSelected
                        ? 'border-[#0E7C5B] ring-1 ring-[#0E7C5B]/30'
                        : 'border-[#E2DFD7] dark:border-[#272D33] hover:border-[#0E7C5B]/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: meta.color }}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-[#121619] dark:text-[#F5F2EB] truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-[#5B646D] dark:text-[#CBD5E1] truncate">
                            {item.subtitle} • {item.district || item.governorate}
                          </div>
                          {item.address && (
                            <div className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] truncate mt-0.5">
                              {item.address}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="text-left shrink-0 space-y-1">
                        {distanceKm !== null ? (
                          <span className="inline-block px-2 py-0.5 rounded-md bg-[#0E7C5B]/10 text-[#0E7C5B] dark:text-[#34D399] text-[11px] font-bold font-mono-num">
                            {formatDistanceAr(distanceKm)}
                          </span>
                        ) : hasPin ? (
                          <span className="inline-block text-[10px] font-bold text-[#0E7C5B]">
                            موقع مثبت
                          </span>
                        ) : (
                          <span className="inline-block text-[10px] text-[#9CA3AF]">
                            غير مثبت
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-[#F0EDE6] dark:border-[#232930] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectItem?.(item);
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#121619] dark:bg-[#D4A459] text-white dark:text-[#121619] text-[11px] font-bold cursor-pointer"
                      >
                        {item.actionLabel || 'فتح الصفحة'}
                      </button>

                      {hasPin && (
                        <a
                          href={buildGoogleMapsDirectionsUrl(item.lat!, item.lng!)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0E7C5B] dark:text-[#34D399] hover:underline"
                        >
                          <Navigation className="w-3 h-3" />
                          <span>الاتجاهات عبر جوجل</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
