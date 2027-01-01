import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  Car,
  MapPin,
  Navigation,
  Package,
  Store,
  Truck,
  Users,
} from 'lucide-react';
import type {
  DirectTransportRequest,
  DriverWallet,
  PlatformOrder,
  PlatformSectionId,
  PlatformUser,
  StoreVendor,
  TransportDriverBid,
  YemenGovernorate,
} from '../../types/platform';
import { formatYER, getOrderStatusLabel, isStorePickupOrder } from '../../utils/commissionEngine';
import {
  DIRECT_TRANSPORT_STATUS_LABELS,
  TRANSPORT_VEHICLE_LABELS,
} from '../../utils/transportHarajEngine';
import {
  computeLogisticsHubSummary,
  countBidsForRequest,
  filterTransportRequestsByGovernorate,
} from '../../utils/logisticsHubStats';
import { Portal3DVisual } from '../common/Portal3DVisual';

interface LiveOperationsPanelProps {
  users: PlatformUser[];
  stores: StoreVendor[];
  orders: PlatformOrder[];
  transportRequests: DirectTransportRequest[];
  transportBids?: TransportDriverBid[];
  driverWallets?: DriverWallet[];
  governorates: YemenGovernorate[];
  onInspectOrder?: (orderId: string) => void;
  onNavigateSection?: (section: PlatformSectionId) => void;
  onNavigateAdminTab?: (tab: 'reconciliation' | 'disputes' | 'finance') => void;
}

const GOVERNORATE_MAP_POSITIONS: Record<string, { x: number; y: number }> = {
  صنعاء: { x: 205, y: 125 },
  'أمانة العاصمة': { x: 215, y: 132 },
  عدن: { x: 215, y: 278 },
  تعز: { x: 185, y: 245 },
  الحديدة: { x: 145, y: 175 },
  إب: { x: 195, y: 205 },
  ذمار: { x: 205, y: 165 },
  حضرموت: { x: 430, y: 155 },
  المكلا: { x: 430, y: 175 },
  مأرب: { x: 280, y: 120 },
  حجة: { x: 165, y: 95 },
  صعدة: { x: 195, y: 55 },
  عمران: { x: 195, y: 98 },
  البيضاء: { x: 245, y: 195 },
  لحج: { x: 205, y: 262 },
  أبين: { x: 255, y: 258 },
  شبوة: { x: 325, y: 195 },
  المهرة: { x: 540, y: 120 },
  الضالع: { x: 212, y: 230 },
  الجوف: { x: 265, y: 78 },
  المحويت: { x: 175, y: 128 },
  ريمة: { x: 170, y: 165 },
};

function getGovCoords(govName: string): { x: number; y: number } {
  return GOVERNORATE_MAP_POSITIONS[govName] || { x: 260, y: 165 };
}

export const LiveOperationsPanel: React.FC<LiveOperationsPanelProps> = ({
  users,
  stores,
  orders,
  transportRequests,
  transportBids = [],
  driverWallets = [],
  governorates,
  onInspectOrder,
  onNavigateSection,
  onNavigateAdminTab,
}) => {
  const [selectedGov, setSelectedGov] = useState<string>('الكل');
  const [transportFilterMode, setTransportFilterMode] = useState<'live' | 'all'>('live');

  const summary = useMemo(
    () =>
      computeLogisticsHubSummary({
        orders,
        transportRequests,
        transportBids,
        users,
        stores,
        driverWallets,
      }),
    [orders, transportRequests, transportBids, users, stores, driverWallets]
  );

  const onlineDrivers = useMemo(
    () =>
      users.filter(
        (u) =>
          u.role === 'driver' &&
          u.accountStatus === 'active' &&
          u.isOnline !== false
      ),
    [users]
  );

  const activeOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.status !== 'delivered' && o.status !== 'cancelled'
      ),
    [orders]
  );

  const walletByDriverId = useMemo(() => {
    const map = new Map<string, DriverWallet>();
    for (const w of driverWallets) {
      map.set(w.driverId, w);
    }
    return map;
  }, [driverWallets]);

  const filteredTransportJobs = useMemo(
    () =>
      filterTransportRequestsByGovernorate(
        transportRequests,
        selectedGov,
        transportFilterMode
      ),
    [transportRequests, selectedGov, transportFilterMode]
  );

  const govStats = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        drivers: number;
        activeOrders: number;
        stores: number;
        openStores: number;
        pos: { x: number; y: number };
      }
    >();

    for (const g of governorates) {
      map.set(g.name, {
        name: g.name,
        drivers: 0,
        activeOrders: 0,
        stores: 0,
        openStores: 0,
        pos: getGovCoords(g.name),
      });
    }

    for (const d of onlineDrivers) {
      const key = d.governorate || 'صنعاء';
      const entry = map.get(key) || {
        name: key,
        drivers: 0,
        activeOrders: 0,
        stores: 0,
        openStores: 0,
        pos: getGovCoords(key),
      };
      entry.drivers += 1;
      map.set(key, entry);
    }

    for (const o of activeOrders) {
      const key = o.dropoffGovernorate || o.pickupGovernorate || 'صنعاء';
      const entry = map.get(key) || {
        name: key,
        drivers: 0,
        activeOrders: 0,
        stores: 0,
        openStores: 0,
        pos: getGovCoords(key),
      };
      entry.activeOrders += 1;
      map.set(key, entry);
    }

    for (const tr of transportRequests) {
      if (tr.status === 'delivered' || tr.status === 'cancelled') continue;
      const key = tr.pickupGovernorate || 'صنعاء';
      const entry = map.get(key) || {
        name: key,
        drivers: 0,
        activeOrders: 0,
        stores: 0,
        openStores: 0,
        pos: getGovCoords(key),
      };
      entry.activeOrders += 1;
      map.set(key, entry);
    }

    for (const s of stores) {
      const key = s.governorate || 'صنعاء';
      const entry = map.get(key) || {
        name: key,
        drivers: 0,
        activeOrders: 0,
        stores: 0,
        openStores: 0,
        pos: getGovCoords(key),
      };
      entry.stores += 1;
      if (s.isOpen !== false) entry.openStores += 1;
      map.set(key, entry);
    }

    return Array.from(map.values()).filter(
      (g) => g.drivers > 0 || g.activeOrders > 0 || g.stores > 0
    );
  }, [governorates, onlineDrivers, activeOrders, transportRequests, stores]);

  const filteredActiveOrders = useMemo(() => {
    if (selectedGov === 'الكل') return activeOrders;
    return activeOrders.filter(
      (o) =>
        o.dropoffGovernorate === selectedGov ||
        o.pickupGovernorate === selectedGov
    );
  }, [activeOrders, selectedGov]);

  return (
    <div className="space-y-6">
      {/* 3D Fleet Command Hero */}
      <div className="bg-[#121619] text-white border border-white/10 rounded-2xl p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-7 space-y-3">
          <div className="text-xs font-semibold text-[#F0D78C]">
            مركز العمليات الموحد · توصيل المتاجر + النقل المباشر + الأسطول
          </div>
          <h2 className="text-lg sm:text-xl font-bold font-display">
            متابعة حية لكافة الرحلات والطلبات والعهد النقدية
          </h2>
          <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
            راقب حركة الكباتن، طلبات توصيل المتاجر، رحلات النقل المباشر وعروض الأسعار المفتوحة، وحالة المتاجر عبر جميع المحافظات من شاشة واحدة.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {onNavigateSection && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateSection('driver')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <span>بوابة السائق</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateSection('transport')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <span>بوابة النقل المباشر</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            {onNavigateAdminTab && (
              <button
                type="button"
                onClick={() => onNavigateAdminTab('reconciliation')}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-[#D4A459]/15 hover:bg-[#D4A459]/25 border border-[#D4A459]/35 text-[#F0D78C] text-xs font-bold cursor-pointer transition-colors"
              >
                <span>مطابقة المحافظ والعهد</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <Portal3DVisual
            asset="adminFleet"
            alt="خريطة أسطول التوصيل والنقل ثلاثية الأبعاد"
            aspectClassName="aspect-[16/9]"
            darkSurface
            eager
            floatVariant="primary"
            showFloorGlow
          />
        </div>
      </div>

      {/* Live Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
          <div className="text-xs text-[#4B5563]">السائقون المتاحون الآن</div>
          <div className="text-2xl font-bold font-mono-num tabular-nums text-[#0E7C5B] mt-1">
            {summary.onlineDriversCount}
          </div>
          <div className="text-[11px] text-[#6B7280] mt-0.5 font-mono-num">
            مشغول: {summary.busyDriversCount} · فارغ: {summary.idleDriversCount}
          </div>
        </div>
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
          <div className="text-xs text-[#4B5563]">طلبات التوصيل النشطة</div>
          <div className="text-2xl font-bold font-mono-num tabular-nums text-[#121619] mt-1">
            {summary.activeDeliveryOrdersCount}
          </div>
          <div className="text-[11px] text-[#6B7280] mt-0.5 font-mono-num">
            بانتظار كابتن: {summary.availableOrdersCount}
          </div>
        </div>
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
          <div className="text-xs text-[#4B5563]">النقل المباشر وعروض الأسعار</div>
          <div className="text-2xl font-bold font-mono-num tabular-nums text-[#9A6F22] mt-1">
            {summary.openTransportCount + summary.activeTransportCount}
          </div>
          <div className="text-[11px] text-[#6B7280] mt-0.5 font-mono-num">
            مفتوحة: {summary.openTransportCount} · عروض معلقة: {summary.pendingBidsCount}
          </div>
        </div>
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4">
          <div className="text-xs text-[#4B5563]">المتاجر · النزاعات · العهد</div>
          <div className="text-2xl font-bold font-mono-num tabular-nums text-[#121619] mt-1">
            {summary.openStoresCount} / {summary.totalStoresCount}
          </div>
          <div className="text-[11px] text-[#6B7280] mt-0.5 font-mono-num">
            نزاعات: {summary.disputedOrdersCount} · عهد مرتفعة:{' '}
            {summary.codWarningDriversCount + summary.codBlockedDriversCount}
          </div>
        </div>
      </div>

      {/* Interactive Operations Map + Governorate Filter */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[#121619] text-white border border-[#272D33] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#D4A459]" />
                <span>خريطة العمليات الحية — محافظات الجمهورية اليمنية</span>
              </h3>
              <p className="text-[11px] text-[#94A3B8]">
                اضغط على أي محافظة لتصفية الطلبات ورحلات النقل والسائقين والمتاجر في ذلك النطاق
              </p>
            </div>
            {selectedGov !== 'الكل' && (
              <button
                type="button"
                onClick={() => setSelectedGov('الكل')}
                className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-xs font-bold rounded-lg cursor-pointer"
              >
                عرض كل المحافظات
              </button>
            )}
          </div>

          <div className="relative bg-[#0B0E11] border border-white/10 rounded-xl p-2 overflow-hidden">
            <svg
              viewBox="0 0 640 320"
              className="w-full h-auto max-h-[300px]"
              role="img"
              aria-label="خريطة العمليات الحية لمحافظات اليمن"
            >
              <path
                d="M140,75 L220,42 L310,60 L440,85 L595,105 L560,165 L455,205 L335,245 L235,288 L175,278 L145,215 L125,140 Z"
                fill="#182128"
                stroke="#2E3D49"
                strokeWidth="2"
              />
              <path
                d="M195,55 L205,125 L195,205 L185,245 L215,278 M205,125 L280,120 L430,155"
                fill="none"
                stroke="#0E7C5B"
                strokeOpacity="0.35"
                strokeWidth="2"
                strokeDasharray="4 4"
              />

              {govStats.map((g) => {
                const isSelected = selectedGov === g.name;
                const radius = Math.min(18, 8 + g.activeOrders * 2 + g.drivers);
                return (
                  <g
                    key={g.name}
                    onClick={() => setSelectedGov(isSelected ? 'الكل' : g.name)}
                    style={{ cursor: 'pointer' }}
                  >
                    <circle
                      cx={g.pos.x}
                      cy={g.pos.y}
                      r={radius}
                      fill={isSelected ? '#D4A459' : g.activeOrders > 0 ? '#0E7C5B' : '#334155'}
                      fillOpacity={0.85}
                      stroke="#FFFFFF"
                      strokeWidth={isSelected ? 2.5 : 1}
                    />
                    <text
                      x={g.pos.x}
                      y={g.pos.y - radius - 5}
                      textAnchor="middle"
                      fill="#F7F6F2"
                      fontSize="11"
                      fontWeight="bold"
                    >
                      {g.name} ({g.activeOrders + g.drivers})
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap gap-2">
            {govStats.map((g) => (
              <button
                key={g.name}
                type="button"
                onClick={() =>
                  setSelectedGov(selectedGov === g.name ? 'الكل' : g.name)
                }
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                  selectedGov === g.name
                    ? 'bg-[#D4A459] text-[#121619] border-[#D4A459]'
                    : 'bg-white/5 text-[#CBD5E1] border-white/15 hover:bg-white/10'
                }`}
              >
                {g.name} ·{' '}
                <span className="font-mono-num">
                  {g.drivers} سائق / {g.activeOrders} مهمة
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Drivers & Stores Live Status */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#121619] flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#0E7C5B]" />
              <span>حركة السائقين في الميدان ({onlineDrivers.length})</span>
            </h3>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {onlineDrivers
                .filter(
                  (d) =>
                    selectedGov === 'الكل' || d.governorate === selectedGov
                )
                .map((driver) => {
                  const busyOrder = activeOrders.find(
                    (o) => o.driverId === driver.id
                  );
                  const busyTransport = !busyOrder
                    ? transportRequests.find(
                        (tr) =>
                          tr.driverId === driver.id &&
                          tr.status !== 'delivered' &&
                          tr.status !== 'cancelled'
                      )
                    : undefined;
                  const wallet = walletByDriverId.get(driver.id);
                  const custodyRatio =
                    wallet && wallet.creditLimit > 0
                      ? (wallet.currentCashCustody || 0) / wallet.creditLimit
                      : 0;
                  return (
                    <div
                      key={driver.id}
                      className="p-2.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#121619] truncate">
                          {driver.name}
                          {custodyRatio >= 0.75 && (
                            <span
                              className={`mr-1.5 text-[11px] font-semibold ${
                                custodyRatio >= 1 ? 'text-red-700' : 'text-amber-700'
                              }`}
                            >
                              · عهدة {Math.round(custodyRatio * 100)}%
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#4B5563]">
                          {driver.governorate} — {driver.district} ·{' '}
                          <span className="font-mono-num">{driver.phone}</span>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-1 rounded-md text-[11px] font-bold shrink-0 ${
                          busyOrder || busyTransport
                            ? 'bg-[#FEF3C7] text-[#78350F] border border-[#E6CE9A]'
                            : 'bg-[#0E7C5B]/15 text-[#0E7C5B]'
                        }`}
                      >
                        {busyOrder
                          ? `طلب ${busyOrder.trackingCode}`
                          : busyTransport
                            ? `نقل ${busyTransport.trackingCode}`
                            : 'متاح للإسناد'}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>

          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#121619] flex items-center gap-2">
              <Store className="w-4 h-4 text-[#0E7C5B]" />
              <span>حالة المتاجر والمهن ({stores.length})</span>
            </h3>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {stores
                .filter(
                  (s) =>
                    selectedGov === 'الكل' || s.governorate === selectedGov
                )
                .map((store) => (
                  <div
                    key={store.id}
                    className="p-2.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#121619] flex items-center gap-1 truncate">
                        <span>{store.name}</span>
                        {store.verified && (
                          <BadgeCheck className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-[#4B5563]">
                        {store.governorate} · {store.category}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-1 rounded-md text-[11px] font-bold shrink-0 ${
                        store.isOpen !== false
                          ? 'bg-[#0E7C5B]/15 text-[#0E7C5B]'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {store.isOpen !== false ? 'مفتوح الآن' : 'مغلق / مشغول'}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live Direct Transport Requests Panel */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-[#121619] flex items-center gap-2">
            <Car className="w-4 h-4 text-[#9A6F22]" />
            <span>
              رحلات النقل المباشر والشحن ({filteredTransportJobs.length})
            </span>
          </h3>
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F7F6F2] border border-[#E2DFD7]">
            <button
              type="button"
              onClick={() => setTransportFilterMode('live')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                transportFilterMode === 'live'
                  ? 'bg-[#121619] text-white'
                  : 'text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              النشطة والمفتوحة
            </button>
            <button
              type="button"
              onClick={() => setTransportFilterMode('all')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                transportFilterMode === 'all'
                  ? 'bg-[#121619] text-white'
                  : 'text-[#4B5563] hover:text-[#121619]'
              }`}
            >
              الكل ({transportRequests.length})
            </button>
          </div>
        </div>

        {filteredTransportJobs.length === 0 ? (
          <p className="text-xs text-[#4B5563] py-6 text-center">
            لا توجد رحلات نقل مباشر مطابقة للفلتر المحدد حالياً.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredTransportJobs.map((req) => {
              const pendingBids = countBidsForRequest(transportBids, req.id);
              const isPassenger = req.transportType === 'passenger';
              return (
                <div
                  key={req.id}
                  className="p-3.5 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#121619] flex items-center gap-1.5 min-w-0">
                      {isPassenger ? (
                        <Users className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                      ) : (
                        <Package className="w-3.5 h-3.5 text-[#9A6F22] shrink-0" />
                      )}
                      <span className="font-mono-num shrink-0">{req.trackingCode}</span>
                      <span className="truncate font-semibold text-[#4B5563]">
                        · {req.cargoTitle || (isPassenger ? 'مشوار ركاب' : 'شحنة بضائع')}
                      </span>
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white border border-[#E2DFD7] font-bold text-[#9A6F22] shrink-0">
                      {DIRECT_TRANSPORT_STATUS_LABELS[req.status] || req.status}
                    </span>
                  </div>

                  <div className="text-[#4B5563] flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#0E7C5B]" />
                      {req.pickupGovernorate} ← {req.dropoffGovernorate}
                    </span>
                    <span>
                      {TRANSPORT_VEHICLE_LABELS[req.vehicleType] || req.vehicleType}
                    </span>
                    <span className="font-mono-num font-bold text-[#121619]">
                      {formatYER(req.agreedPrice || req.customerBudget || 0)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#4B5563]">
                    <span>
                      {req.pricingMode === 'bidding' ? 'مزايدة' : 'سعر فوري'}
                      {pendingBids > 0 && (
                        <>
                          {' '}·{' '}
                          <strong className="text-[#0E7C5B] font-mono-num">
                            {pendingBids} عروض معلقة
                          </strong>
                        </>
                      )}{' '}
                      · الكابتن:{' '}
                      <strong className="text-[#121619]">
                        {req.driverName || 'بانتظار الإسناد'}
                      </strong>
                    </span>
                    {req.linkedOrderId && onInspectOrder && (
                      <button
                        type="button"
                        onClick={() => onInspectOrder(req.linkedOrderId!)}
                        className="px-3 py-1 bg-[#121619] text-white text-[11px] font-bold rounded-lg cursor-pointer"
                      >
                        تتبع المسار
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Orders Table */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-[#121619] flex items-center gap-2">
            <Navigation className="w-4 h-4 text-[#0E7C5B]" />
            <span>
              طلبات المتاجر الجارية الآن ({filteredActiveOrders.length})
            </span>
          </h3>
        </div>

        {filteredActiveOrders.length === 0 ? (
          <p className="text-xs text-[#4B5563] py-6 text-center">
            لا توجد طلبات نشطة مطابقة للفلتر المحدد حالياً.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredActiveOrders.map((order) => (
              <div
                key={order.id}
                className="p-3.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num font-bold text-[#121619]">
                    {order.trackingCode} · {order.storeName}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-[#E2DFD7] font-bold text-[#0E7C5B]">
                    {getOrderStatusLabel(order)}
                  </span>
                </div>
                <div className="text-[#4B5563] flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#0E7C5B]" />
                    {order.pickupGovernorate} ← {order.dropoffGovernorate}
                  </span>
                  <span className="font-mono-num font-bold text-[#121619]">
                    {formatYER(order.financials.totalCustomerPayable)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-[#4B5563]">
                    {isStorePickupOrder(order) ? (
                      <strong className="text-[#0E7C5B]">استلام مباشر من المتجر</strong>
                    ) : (
                      <>
                        السائق:{' '}
                        <strong className="text-[#121619]">
                          {order.driverName || 'بانتظار الالتقاط'}
                        </strong>
                      </>
                    )}
                  </span>
                  {onInspectOrder && (
                    <button
                      type="button"
                      onClick={() => onInspectOrder(order.id)}
                      className="px-3 py-1 bg-[#121619] text-white text-[11px] font-bold rounded-lg cursor-pointer"
                    >
                      تتبع المسار
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
