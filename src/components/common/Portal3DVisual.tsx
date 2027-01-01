import React, { useState } from 'react';
import {
  Truck,
  Car,
  Bus,
  Package,
  Bike,
  Navigation,
  Gift,
  Bell,
  Sparkles,
  PackageCheck,
} from 'lucide-react';
import portal3dDriverHero from '../../assets/images/portal_3d_driver_hero_1798746612455.jpg';
import portal3dDeliveryBox from '../../assets/images/portal_3d_delivery_box_1798746614609.jpg';
import portal3dTransportPassenger from '../../assets/images/portal_3d_transport_passenger_1798746615664.jpg';
import portal3dTransportCargo from '../../assets/images/portal_3d_transport_cargo_1798746615499.jpg';
import portal3dExpressMoto from '../../assets/images/portal_3d_express_moto_1798746614767.jpg';
import portal3dAdminFleet from '../../assets/images/portal_3d_admin_fleet_1798746614836.jpg';
import portal3dGiftHero from '../../assets/images/portal_3d_gift_hero_1798835466041.jpg';
import portal3dGiftPending from '../../assets/images/portal_3d_gift_pending_1798835466857.jpg';
import portal3dGiftPacking from '../../assets/images/portal_3d_gift_packing_clean_1798835499696.jpg';
import portal3dGiftReady from '../../assets/images/portal_3d_gift_ready_1798835466163.jpg';
import harajSedanCar from '../../assets/images/haraj_sedan_car_1795634363287.jpg';
import vehicle3dTaxi from '../../assets/images/vehicle_3d_taxi_1798838507886.jpg';
import vehicle3dSuv from '../../assets/images/vehicle_3d_suv_1798838507015.jpg';
import vehicle3dVan from '../../assets/images/vehicle_3d_van_1798838508685.jpg';
import vehicle3dBus from '../../assets/images/vehicle_3d_bus_1798838509607.jpg';
import vehicle3dPickup from '../../assets/images/vehicle_3d_pickup_1798838507663.jpg';
import vehicle3dTruck from '../../assets/images/vehicle_3d_truck_1798838510296.jpg';

export const PORTAL_3D_ASSETS = {
  driverHero: portal3dDriverHero,
  deliveryBox: portal3dDeliveryBox,
  transportPassenger: portal3dTransportPassenger,
  transportCargo: portal3dTransportCargo,
  expressMoto: portal3dExpressMoto,
  adminFleet: portal3dAdminFleet,
  giftHero: portal3dGiftHero,
  giftPending: portal3dGiftPending,
  giftPacking: portal3dGiftPacking,
  giftReady: portal3dGiftReady,
  vehicleMotorcycle: portal3dExpressMoto,
  vehicleSedan: harajSedanCar,
  vehicleTaxi: vehicle3dTaxi,
  vehicleSuv: vehicle3dSuv,
  vehicleVan: vehicle3dVan,
  vehicleBus: vehicle3dBus,
  vehicleLuxury: portal3dTransportPassenger,
  vehiclePickup: vehicle3dPickup,
  vehicleTruck: vehicle3dTruck,
} as const;

export type Portal3DAssetKey = keyof typeof PORTAL_3D_ASSETS;

interface Portal3DVisualProps {
  asset: Portal3DAssetKey;
  alt: string;
  aspectClassName?: string;
  className?: string;
  imageClassName?: string;
  roundedClassName?: string;
  floatVariant?: 'primary' | 'alt' | 'none';
  eager?: boolean;
  darkSurface?: boolean;
  interactiveTilt?: boolean;
  showFloorGlow?: boolean;
}

const FALLBACK_ICON: Record<Portal3DAssetKey, React.FC<{ className?: string }>> = {
  driverHero: Bike,
  deliveryBox: Package,
  transportPassenger: Car,
  transportCargo: Truck,
  expressMoto: Bike,
  adminFleet: Navigation,
  giftHero: Gift,
  giftPending: Bell,
  giftPacking: Sparkles,
  giftReady: PackageCheck,
  vehicleMotorcycle: Bike,
  vehicleSedan: Car,
  vehicleTaxi: Car,
  vehicleSuv: Car,
  vehicleVan: Bus,
  vehicleBus: Bus,
  vehicleLuxury: Car,
  vehiclePickup: Truck,
  vehicleTruck: Truck,
};

export const Portal3DVisual: React.FC<Portal3DVisualProps> = ({
  asset,
  alt,
  aspectClassName = 'aspect-[16/9]',
  className = '',
  imageClassName = 'scale-[1.03]',
  roundedClassName = 'rounded-2xl',
  floatVariant = 'primary',
  eager = false,
  darkSurface = false,
  interactiveTilt = true,
  showFloorGlow = true,
}) => {
  const [imgError, setImgError] = useState(false);
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const FallbackIcon = FALLBACK_ICON[asset];
  const src = PORTAL_3D_ASSETS[asset];

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactiveTilt) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -y * 7, ry: x * 8 });
  };

  const handlePointerLeave = () => {
    if (tilt.rx !== 0 || tilt.ry !== 0) {
      setTilt({ rx: 0, ry: 0 });
    }
  };

  const floatClass =
    floatVariant === 'primary'
      ? 'kanz-3d-float'
      : floatVariant === 'alt'
        ? 'kanz-3d-float-alt'
        : '';

  const isTilted = tilt.rx !== 0 || tilt.ry !== 0;

  return (
    <div
      className={`kanz-3d-stage relative select-none ${className}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div
        className={`relative w-full overflow-hidden border ${roundedClassName} ${aspectClassName} ${
          darkSurface
            ? 'bg-[#121619] border-white/10'
            : 'bg-[#F7F6F2] border-[#E2DFD7]'
        }`}
        style={{
          transform: isTilted
            ? `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) translateZ(0)`
            : 'translateZ(0)',
          transition: isTilted
            ? 'transform 90ms linear'
            : 'transform 280ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {!imgError ? (
          <img
            src={src}
            alt={alt}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className={`w-full h-full object-cover ${imageClassName} ${floatClass}`}
          />
        ) : (
          <div
            className={`w-full h-full flex items-center justify-center ${
              darkSurface
                ? 'bg-gradient-to-br from-[#121619] via-[#192329] to-[#0E7C5B]/25 text-[#D4A459]'
                : 'bg-gradient-to-br from-[#F7F6F2] to-[#E9E6DE] text-[#0E7C5B]'
            }`}
          >
            <FallbackIcon className="w-12 h-12 opacity-80" />
          </div>
        )}

        {/* Subtle rim sheen overlay */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 ${
            darkSurface
              ? 'bg-gradient-to-t from-[#121619]/45 via-transparent to-white/[0.04]'
              : 'bg-gradient-to-t from-black/[0.06] via-transparent to-white/20'
          }`}
        />
      </div>

      {showFloorGlow && (
        <div
          aria-hidden="true"
          className={`kanz-3d-shadow pointer-events-none mx-auto -mt-2 h-3 w-3/4 rounded-full blur-md ${
            darkSurface ? 'bg-[#0E7C5B]/40' : 'bg-[#121619]/20'
          }`}
        />
      )}
    </div>
  );
};
