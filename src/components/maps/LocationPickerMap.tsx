import React, { useCallback, useEffect, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  CheckCircle2,
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  Trash2,
} from 'lucide-react';
import {
  buildGoogleMapsViewUrl,
  getGovernorateCenter,
  isValidLatLng,
  normalizeGeoCoords,
  parseCoordsFromText,
} from '../../utils/geoLocationEngine';

export interface PickedLocationValue {
  lat?: number;
  lng?: number;
  locationLabel?: string;
}

interface LocationPickerMapProps {
  apiKey?: string;
  governorate?: string;
  value: PickedLocationValue;
  onChange: (next: PickedLocationValue) => void;
  title?: string;
  subtitle?: string;
  labelPlaceholder?: string;
  compact?: boolean;
  required?: boolean;
}

const MapCenterController: React.FC<{
  target: { lat: number; lng: number } | null;
  zoom?: number;
}> = ({ target, zoom = 15 }) => {
  const map = useMap();
  useEffect(() => {
    if (!map || !target || !isValidLatLng(target.lat, target.lng)) return;
    map.panTo(target);
    if (typeof zoom === 'number') {
      map.setZoom(zoom);
    }
  }, [map, target?.lat, target?.lng, zoom]);
  return null;
};

const PickerMapCanvas: React.FC<{
  center: { lat: number; lng: number };
  pinned: { lat: number; lng: number } | null;
  panTarget: { lat: number; lng: number } | null;
  heightClass: string;
  onPick: (lat: number, lng: number) => void;
}> = ({ center, pinned, panTarget, heightClass, onPick }) => {
  const status = useApiLoadingStatus();

  if (
    status === APILoadingStatus.FAILED ||
    status === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div
        className={`${heightClass} w-full rounded-xl bg-[#121619] border border-[#272D33] text-white p-4 flex flex-col items-center justify-center text-center gap-2`}
      >
        <MapPin className="w-6 h-6 text-[#D4A459]" />
        <p className="text-xs font-bold">
          تعذر تحميل طبقة خرائط جوجل التفاعلية مؤقتاً
        </p>
        <p className="text-[11px] text-[#CBD5E1] max-w-sm">
          يمكنك تحديد موقعك عبر زر GPS أو لصق رابط الموقع من خرائط جوجل أدناه.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative ${heightClass} w-full rounded-xl overflow-hidden border border-[#E2DFD7] dark:border-[#272D33]`}
    >
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={pinned || center}
        defaultZoom={pinned ? 15 : 12}
        gestureHandling="greedy"
        disableDefaultUI={false}
        streetViewControl={false}
        mapTypeControl={false}
        style={{ width: '100%', height: '100%' }}
        onClick={(ev) => {
          const latLng = ev.detail.latLng;
          if (latLng && isValidLatLng(latLng.lat, latLng.lng)) {
            onPick(latLng.lat, latLng.lng);
          }
        }}
      >
        <MapCenterController target={panTarget} zoom={panTarget ? 15 : 12} />

        {pinned && (
          <AdvancedMarker
            position={pinned}
            draggable
            title="الموقع المحدد (اسحب للتحريك)"
            onDragEnd={(ev) => {
              const lat = ev.latLng?.lat();
              const lng = ev.latLng?.lng();
              if (typeof lat === 'number' && typeof lng === 'number' && isValidLatLng(lat, lng)) {
                onPick(lat, lng);
              }
            }}
          >
            <Pin
              background="#0E7C5B"
              borderColor="#065F46"
              glyphColor="#FFFFFF"
              scale={1.2}
            />
          </AdvancedMarker>
        )}
      </GoogleMap>

      <div className="pointer-events-none absolute top-2 right-2 bg-[#121619]/85 text-white text-[11px] font-medium px-2.5 py-1 rounded-lg backdrop-blur-sm">
        انقر على الخريطة أو اسحب الدبوس لتثبيت الموقع
      </div>
    </div>
  );
};

export const LocationPickerMap: React.FC<LocationPickerMapProps> = ({
  apiKey = '',
  governorate,
  value,
  onChange,
  title = 'تحديد الموقع على الخريطة (اختياري ومُوصى به)',
  subtitle = 'يساعد العملاء على الوصول إليك بسهولة وظهورك في البحث عن المتاجر والخدمات القريبة.',
  labelPlaceholder = 'أقرب معلم بارز (مثال: جولة المصباحي - جوار صيدلية ...)',
  compact = false,
  required = false,
}) => {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [pasteInput, setPasteInput] = useState('');
  const [panTarget, setPanTarget] = useState<{ lat: number; lng: number } | null>(null);
  const [showMap, setShowMap] = useState(!compact);

  const govCenter = getGovernorateCenter(governorate);
  const pinned = isValidLatLng(value.lat, value.lng)
    ? { lat: value.lat!, lng: value.lng! }
    : null;

  const handlePick = useCallback(
    (lat: number, lng: number) => {
      const normalized = normalizeGeoCoords(lat, lng);
      if (!normalized) return;
      setGeoError('');
      onChange({
        ...value,
        lat: normalized.lat,
        lng: normalized.lng,
      });
    },
    [onChange, value]
  );

  const handleUseGps = () => {
    setGeoError('');
    if (!navigator.geolocation) {
      setGeoError('متصفحك لا يدعم تحديد الموقع التلقائي (GPS).');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const normalized = normalizeGeoCoords(pos.coords.latitude, pos.coords.longitude);
        if (!normalized) {
          setGeoError('تعذر قراءة إحداثيات صحيحة من الجهاز.');
          return;
        }
        onChange({
          ...value,
          lat: normalized.lat,
          lng: normalized.lng,
        });
        setPanTarget(normalized);
        setShowMap(true);
      },
      () => {
        setLocating(false);
        setGeoError('تعذر الحصول على الموقع. يرجى السماح بصلاحية الموقع أو التحديد يدوياً على الخريطة.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const handleApplyPastedCoords = () => {
    const parsed = parseCoordsFromText(pasteInput);
    if (!parsed) {
      setGeoError('الصيغة غير واضحة. الصق رابط خرائط جوجل أو إحداثيات مثل: 15.3547, 44.2067');
      return;
    }
    setGeoError('');
    setPasteInput('');
    onChange({
      ...value,
      lat: parsed.lat,
      lng: parsed.lng,
    });
    setPanTarget(parsed);
    setShowMap(true);
  };

  const handleClear = () => {
    setGeoError('');
    onChange({
      lat: undefined,
      lng: undefined,
      locationLabel: value.locationLabel || '',
    });
  };

  const heightClass = compact ? 'h-[220px] sm:h-[240px]' : 'h-[250px] sm:h-[280px]';

  return (
    <div className="rounded-xl border border-[#E2DFD7] dark:border-[#272D33] bg-[#FAFAF8] dark:bg-[#121619]/60 p-3.5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[#121619] dark:text-[#F5F2EB]">
            <MapPin className="w-4 h-4 text-[#0E7C5B] shrink-0" />
            <span>
              {title}
              {required && <span className="text-red-600 mr-1">*</span>}
            </span>
          </div>
          {subtitle && (
            <p className="text-[11px] text-[#5B646D] dark:text-[#CBD5E1] leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleUseGps}
            disabled={locating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E7C5B] hover:bg-[#0B664A] text-white text-xs font-bold transition disabled:opacity-60 cursor-pointer"
          >
            {locating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Crosshair className="w-3.5 h-3.5" />
            )}
            <span>{locating ? 'جاري التحديد...' : 'موقعي الحالي GPS'}</span>
          </button>

          {compact && (
            <button
              type="button"
              onClick={() => setShowMap((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg border border-[#D4CEC2] dark:border-[#374151] bg-white dark:bg-[#1B2127] text-xs font-bold text-[#121619] dark:text-[#F5F2EB] cursor-pointer"
            >
              {showMap ? 'إخفاء الخريطة' : 'فتح الخريطة'}
            </button>
          )}

          {pinned && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-400 bg-white dark:bg-[#1B2127] text-xs font-bold cursor-pointer"
              title="مسح الإحداثيات"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>مسح</span>
            </button>
          )}
        </div>
      </div>

      {showMap && (
        apiKey ? (
          <APIProvider
            apiKey={apiKey}
            language="ar"
            region="YE"
            libraries={['marker']}
          >
            <PickerMapCanvas
              center={govCenter}
              pinned={pinned}
              panTarget={panTarget}
              heightClass={heightClass}
              onPick={handlePick}
            />
          </APIProvider>
        ) : (
          <div
            className={`${heightClass} w-full rounded-xl bg-[#121619] border border-[#272D33] text-white p-4 flex flex-col items-center justify-center text-center gap-2`}
          >
            <MapPin className="w-6 h-6 text-[#D4A459]" />
            <div className="text-xs font-bold">
              استخدم زر GPS أعلاه أو الصق رابط الموقع من خرائط جوجل
            </div>
            <p className="text-[11px] text-[#CBD5E1] max-w-sm">
              خرائط جوجل التفاعلية غير مفعلة حالياً على هذا الرابط، ولكن يتم حفظ إحداثيات موقعك بدقة وإظهارها للعملاء.
            </p>
          </div>
        )
      )}

      {pinned && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0E7C5B]/10 border border-[#0E7C5B]/25 text-xs">
          <div className="flex items-center gap-1.5 text-[#0B5E45] dark:text-[#34D399] font-bold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>تم تثبيت الموقع بنجاح</span>
            <span className="font-mono-num text-[11px] opacity-85">
              ({pinned.lat.toFixed(5)}, {pinned.lng.toFixed(5)})
            </span>
          </div>
          <a
            href={buildGoogleMapsViewUrl(pinned.lat, pinned.lng)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#0E7C5B] dark:text-[#34D399] font-bold hover:underline"
          >
            <span>معاينة في خرائط جوجل</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}

      {geoError && (
        <p className="text-xs font-medium text-red-700 dark:text-red-400">
          {geoError}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label className="block text-[11px] font-bold text-[#374151] dark:text-[#CBD5E1]">
            وصف قريب للموقع / أقرب معلم
          </label>
          <input
            type="text"
            value={value.locationLabel || ''}
            onChange={(e) =>
              onChange({
                ...value,
                locationLabel: e.target.value,
              })
            }
            placeholder={labelPlaceholder}
            className="w-full px-3 py-2 rounded-lg border border-[#D4CEC2] dark:border-[#374151] bg-white dark:bg-[#1B2127] text-xs text-[#121619] dark:text-[#F5F2EB] focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]/30"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-[11px] font-bold text-[#374151] dark:text-[#CBD5E1]">
            أو الصق رابط خرائط جوجل / الإحداثيات
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              dir="ltr"
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleApplyPastedCoords();
                }
              }}
              placeholder="15.3547, 44.2067"
              className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[#D4CEC2] dark:border-[#374151] bg-white dark:bg-[#1B2127] text-xs text-[#121619] dark:text-[#F5F2EB] font-mono-num focus:outline-none focus:ring-2 focus:ring-[#0E7C5B]/30"
            />
            <button
              type="button"
              onClick={handleApplyPastedCoords}
              className="px-3 py-2 rounded-lg bg-[#121619] dark:bg-[#D4A459] text-white dark:text-[#121619] text-xs font-bold shrink-0 cursor-pointer"
            >
              تثبيت
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
