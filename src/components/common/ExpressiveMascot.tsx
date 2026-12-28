import React, { useState } from 'react';
import {
  Briefcase,
  Gavel,
  Hammer,
  Home,
  MapPin,
  Package,
  ShoppingBag,
  Stethoscope,
  Store,
  Truck,
} from 'lucide-react';
import charShoppingCartImg from '../../assets/images/char_shopping_cart_1798487754195.jpg';
import charMerchantShopkeeperImg from '../../assets/images/char_merchant_shopkeeper_1798487753731.jpg';
import charTrackingPackageImg from '../../assets/images/char_tracking_package_1798487754645.jpg';
import charTransportPickupImg from '../../assets/images/char_transport_pickup_1798487756000.jpg';
import charDoctorClinicImg from '../../assets/images/char_doctor_clinic_1798488307651.jpg';
import charCraftsmanHeroImg from '../../assets/images/char_craftsman_hero_1798488308087.jpg';
import charRealestateGuideImg from '../../assets/images/char_realestate_guide_1798488307863.jpg';
import charHarajHostImg from '../../assets/images/char_haraj_host_1798488307854.jpg';
import charAdminStrategistImg from '../../assets/images/char_admin_strategist_1798488309356.jpg';
import type { ExpressiveMascotId } from '../../utils/sectionCharacters';

export type { ExpressiveMascotId } from '../../utils/sectionCharacters';

export type MascotMotionMode = 'float' | 'cruise' | 'wave' | 'none';

export type MascotSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface MascotMeta {
  src: string;
  altAr: string;
  defaultMotion: MascotMotionMode;
  blendMultiply: boolean;
  fallbackLabel: string;
}

export const MASCOT_ASSETS: Record<ExpressiveMascotId, MascotMeta> = {
  delivery_scooter: {
    src: '/assets/aistudio/pngtree-animated-delivery-service-character-png-image_20683706_3af508a3.png',
    altAr: 'كابتن توصيل على دراجة يحمل صناديق الطلبات',
    defaultMotion: 'cruise',
    blendMultiply: false,
    fallbackLabel: 'توصيل سريع',
  },
  shopping_cart: {
    src: charShoppingCartImg,
    altAr: 'عميل سعيد يدفع عربة تسوق مليئة بالمنتجات',
    defaultMotion: 'wave',
    blendMultiply: true,
    fallbackLabel: 'تسوق سهل',
  },
  merchant_shopkeeper: {
    src: charMerchantShopkeeperImg,
    altAr: 'تاجر يرحب بالعملاء ويجهز صندوق الطلب بعناية',
    defaultMotion: 'wave',
    blendMultiply: true,
    fallbackLabel: 'تجهيز المتجر',
  },
  tracking_package: {
    src: charTrackingPackageImg,
    altAr: 'عميلة تتابع شحنتها وموقع التوصيل عبر الهاتف',
    defaultMotion: 'float',
    blendMultiply: true,
    fallbackLabel: 'تتبع الطلب',
  },
  transport_van: {
    src: charTransportPickupImg,
    altAr: 'كابتن نقل بجانب مركبة توصيل خضراء محملة بالطرود',
    defaultMotion: 'cruise',
    blendMultiply: true,
    fallbackLabel: 'نقل مباشر',
  },
  doctor_clinic: {
    src: charDoctorClinicImg,
    altAr: 'دكتورة مبتسمة ترتدي معطفاً طبياً وسماعة طبية',
    defaultMotion: 'wave',
    blendMultiply: true,
    fallbackLabel: 'رعاية صحية',
  },
  craftsman_hero: {
    src: charCraftsmanHeroImg,
    altAr: 'فني صيانة محترف يرتدي خوذة أمان ويحمل مفتاح ربط',
    defaultMotion: 'wave',
    blendMultiply: true,
    fallbackLabel: 'خدمات صيانة',
  },
  realestate_guide: {
    src: charRealestateGuideImg,
    altAr: 'مهندس عقاري مبتسم يحمل نموذج منزل صغير',
    defaultMotion: 'float',
    blendMultiply: true,
    fallbackLabel: 'عقارات ومعاينة',
  },
  haraj_host: {
    src: charHarajHostImg,
    altAr: 'منظم حراج بزي يمني أنيق يحمل مطرقة مزاد',
    defaultMotion: 'wave',
    blendMultiply: true,
    fallbackLabel: 'حراج ومزادات',
  },
  admin_strategist: {
    src: charAdminStrategistImg,
    altAr: 'مديرة عمليات مبتسمة تحمل جهازاً لوحياً لإدارة المنصة',
    defaultMotion: 'float',
    blendMultiply: true,
    fallbackLabel: 'إدارة وعمليات',
  },
};

const SIZE_CLASSES: Record<MascotSize, string> = {
  xs: 'w-12 h-12',
  sm: 'w-16 h-16',
  md: 'w-24 h-24',
  lg: 'w-32 h-32',
  xl: 'w-40 h-40',
};

const MOTION_CLASSES: Record<MascotMotionMode, string> = {
  float: 'kanz-mascot-float',
  cruise: 'kanz-mascot-cruise',
  wave: 'kanz-mascot-wave',
  none: '',
};

function renderFallbackIcon(id: ExpressiveMascotId) {
  switch (id) {
    case 'delivery_scooter':
      return <Truck className="w-7 h-7 text-[#0E7C5B]" />;
    case 'shopping_cart':
      return <ShoppingBag className="w-7 h-7 text-[#0E7C5B]" />;
    case 'merchant_shopkeeper':
      return <Store className="w-7 h-7 text-[#0E7C5B]" />;
    case 'tracking_package':
      return <MapPin className="w-7 h-7 text-[#0E7C5B]" />;
    case 'transport_van':
      return <Package className="w-7 h-7 text-[#0E7C5B]" />;
    case 'doctor_clinic':
      return <Stethoscope className="w-7 h-7 text-[#0E7C5B]" />;
    case 'craftsman_hero':
      return <Hammer className="w-7 h-7 text-[#0E7C5B]" />;
    case 'realestate_guide':
      return <Home className="w-7 h-7 text-[#0E7C5B]" />;
    case 'haraj_host':
      return <Gavel className="w-7 h-7 text-[#0E7C5B]" />;
    case 'admin_strategist':
      return <Briefcase className="w-7 h-7 text-[#0E7C5B]" />;
  }
}

export interface ExpressiveMascotProps {
  id: ExpressiveMascotId;
  size?: MascotSize;
  motion?: MascotMotionMode;
  alt?: string;
  showGroundShadow?: boolean;
  darkSurface?: boolean;
  className?: string;
  imageClassName?: string;
}

export const ExpressiveMascot: React.FC<ExpressiveMascotProps> = ({
  id,
  size = 'md',
  motion,
  alt,
  showGroundShadow = false,
  darkSurface = false,
  className = '',
  imageClassName = '',
}) => {
  const [failed, setFailed] = useState(false);
  const meta = MASCOT_ASSETS[id];
  const resolvedMotion = motion ?? meta.defaultMotion;
  const sizeClass = SIZE_CLASSES[size];
  const motionClass = MOTION_CLASSES[resolvedMotion];

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt || meta.altAr}
        className={`${sizeClass} rounded-2xl bg-[#ECFDF5] border border-[#0E7C5B]/20 flex flex-col items-center justify-center gap-1 shrink-0 ${className}`}
      >
        {renderFallbackIcon(id)}
      </div>
    );
  }

  return (
    <div
      className={`relative inline-flex flex-col items-center justify-center shrink-0 select-none ${
        darkSurface && meta.blendMultiply
          ? 'rounded-2xl bg-white/95 p-1.5 shadow-sm'
          : ''
      } ${className}`}
    >
      <img
        src={meta.src}
        alt={alt || meta.altAr}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} object-contain pointer-events-none ${motionClass} ${
          meta.blendMultiply && !darkSurface ? 'mix-blend-multiply' : ''
        } ${
          !meta.blendMultiply ? 'drop-shadow-[0_6px_12px_rgba(16,24,22,0.16)]' : ''
        } ${imageClassName}`}
      />
      {showGroundShadow && (
        <span
          aria-hidden="true"
          className="kanz-mascot-shadow -mt-1.5 h-2 w-2/3 rounded-full bg-[#121619]"
        />
      )}
    </div>
  );
};
