import type {
  DirectTransportRequest,
  TransportDriverBid,
  TransportPricingMode,
  TransportVehicleType,
  WalletProvider,
} from '../types/platform';
import { isValidYemeniMobile } from './commissionEngine';
import { validateRealTransferReference } from './paymentMethodsEngine';

export type TransportClassId = 'passenger' | 'delivery' | 'heavy' | 'express';

export interface TransportClassConfig {
  id: TransportClassId;
  titleAr: string;
  subtitleAr: string;
  transportType: 'passenger' | 'cargo';
  defaultVehicle: TransportVehicleType;
  vehicles: TransportVehicleType[];
  testId: string;
}

export const TRANSPORT_CLASSES: TransportClassConfig[] = [
  {
    id: 'passenger',
    titleAr: 'ركاب ومشاوير',
    subtitleAr: 'سيدان · تاكسي · عائلي · باص · VIP',
    transportType: 'passenger',
    defaultVehicle: 'sedan',
    vehicles: ['sedan', 'taxi', 'suv', 'van', 'bus', 'luxury'],
    testId: 'transport-cat-passenger',
  },
  {
    id: 'delivery',
    titleAr: 'طرود وتوصيل',
    subtitleAr: 'صناديق · فانات · طلبات متاجر',
    transportType: 'cargo',
    defaultVehicle: 'van',
    vehicles: ['van', 'sedan', 'motorcycle'],
    testId: 'transport-cat-cargo',
  },
  {
    id: 'heavy',
    titleAr: 'نقل عفش وبضائع',
    subtitleAr: 'بيك أب · دينا · شاحنات ثقيلة',
    transportType: 'cargo',
    defaultVehicle: 'pickup',
    vehicles: ['pickup', 'truck'],
    testId: 'transport-cat-heavy',
  },
  {
    id: 'express',
    titleAr: 'دباب سريع',
    subtitleAr: 'مشوار فردي أو مستندات سريعة',
    transportType: 'cargo',
    defaultVehicle: 'motorcycle',
    vehicles: ['motorcycle'],
    testId: 'transport-cat-express',
  },
];

export function resolveClassFromVehicle(
  vehicleType: TransportVehicleType,
  transportType: 'passenger' | 'cargo'
): TransportClassId {
  if (transportType === 'passenger') {
    return 'passenger';
  }
  if (vehicleType === 'truck' || vehicleType === 'pickup') {
    return 'heavy';
  }
  if (vehicleType === 'motorcycle') {
    return 'express';
  }
  return 'delivery';
}

export interface RouteFields {
  pickupGovernorate: string;
  pickupDistrict: string;
  pickupAddress: string;
  pickupCoords: { lat: number; lng: number } | null;
  dropoffGovernorate: string;
  dropoffDistrict: string;
  dropoffAddress: string;
  dropoffCoords: { lat: number; lng: number } | null;
}

export function swapTransportRouteFields(route: RouteFields): RouteFields {
  return {
    pickupGovernorate: route.dropoffGovernorate,
    pickupDistrict: route.dropoffDistrict,
    pickupAddress: route.dropoffAddress,
    pickupCoords: route.dropoffCoords,
    dropoffGovernorate: route.pickupGovernorate,
    dropoffDistrict: route.pickupDistrict,
    dropoffAddress: route.pickupAddress,
    dropoffCoords: route.pickupCoords,
  };
}

export function sortTransportBidsBestFirst(
  bids: TransportDriverBid[]
): TransportDriverBid[] {
  return [...bids].sort((a, b) => {
    if (a.bidAmount !== b.bidAmount) return a.bidAmount - b.bidAmount;
    return a.etaMinutes - b.etaMinutes;
  });
}

export function validateTransportFormClient(params: {
  pickupAddress: string;
  dropoffAddress: string;
  transportType: 'passenger' | 'cargo';
  isSelfPassenger: boolean;
  recipientName: string;
  recipientPhone: string;
  cargoTitle: string;
  pricingMode: TransportPricingMode;
  effectiveBudget: number;
  paymentMethod: WalletProvider;
  payFromWallet: boolean;
  walletBalance: number;
  requiresReference: boolean;
  paymentReference: string;
}):
  | { ok: true; validatedRef?: string }
  | { ok: false; error: string; focusField?: 'pickup' | 'dropoff' | 'phone' | 'title' | 'budget' | 'ref' } {
  if (params.pickupAddress.trim().length < 4) {
    return {
      ok: false,
      error: 'يرجى إدخال عنوان الاستلام التفصيلي (4 أحرف على الأقل).',
      focusField: 'pickup',
    };
  }
  if (params.dropoffAddress.trim().length < 4) {
    return {
      ok: false,
      error: 'يرجى إدخال عنوان الوجهة التفصيلي (4 أحرف على الأقل).',
      focusField: 'dropoff',
    };
  }

  const needExplicitRecipient =
    params.transportType === 'cargo' || !params.isSelfPassenger;
  if (needExplicitRecipient) {
    if (params.recipientName.trim().length < 2) {
      return {
        ok: false,
        error:
          params.transportType === 'passenger'
            ? 'يرجى إدخال اسم الراكب.'
            : 'يرجى إدخال اسم المستلم في الوجهة.',
      };
    }
    if (!isValidYemeniMobile(params.recipientPhone)) {
      return {
        ok: false,
        error: 'يرجى إدخال رقم جوال يمني صحيح (يبدأ بـ 77/78/73/71/70).',
        focusField: 'phone',
      };
    }
  }

  if (params.cargoTitle.trim().length > 0 && params.cargoTitle.trim().length < 2) {
    return {
      ok: false,
      error: 'يرجى كتابة عنوان واضح للمشوار أو الشحنة.',
      focusField: 'title',
    };
  }

  if (
    params.pricingMode === 'instant' &&
    (!Number.isFinite(params.effectiveBudget) || params.effectiveBudget < 400)
  ) {
    return {
      ok: false,
      error: 'أجرة الرحلة الفورية لا يمكن أن تقل عن 400 ر.ي.',
      focusField: 'budget',
    };
  }

  const useWallet = params.paymentMethod !== 'cod' && params.payFromWallet;
  if (useWallet && params.walletBalance < params.effectiveBudget) {
    return {
      ok: false,
      error:
        'رصيد محفظتك لا يكفي لتغطية قيمة هذه الرحلة. يمكنك الدفع عند الاستلام أو التحويل عبر المحفظة.',
      focusField: 'budget',
    };
  }

  if (params.paymentMethod !== 'cod' && !useWallet && params.requiresReference) {
    const refCheck = validateRealTransferReference(params.paymentReference);
    if (!refCheck.ok) {
      return {
        ok: false,
        error: refCheck.error,
        focusField: 'ref',
      };
    }
    return { ok: true, validatedRef: refCheck.reference };
  }

  return {
    ok: true,
    validatedRef: params.paymentReference.trim() || undefined,
  };
}

export function buildDefaultTransportTitle(
  transportType: 'passenger' | 'cargo',
  passengerCount: number,
  vehicleType: TransportVehicleType
): string {
  if (transportType === 'passenger') {
    const unit = passengerCount === 1 ? 'راكب' : passengerCount > 10 ? 'راكب' : 'ركاب';
    return `مشوار توصيل شخصي (${passengerCount} ${unit})`;
  }
  if (vehicleType === 'truck' || vehicleType === 'pickup') {
    return 'نقل أثاث أو بضائع';
  }
  if (vehicleType === 'motorcycle') {
    return 'توصيل طرد سريع';
  }
  return 'طلب نقل وشحن بضائع';
}

export function countOpenRequestsByFilter(
  requests: DirectTransportRequest[]
): Record<'all' | 'open' | 'active' | 'done', number> {
  const counts = { all: requests.length, open: 0, active: 0, done: 0 };
  for (const r of requests) {
    if (r.status === 'open') counts.open += 1;
    else if (
      r.status === 'driver_assigned' ||
      r.status === 'picked_up' ||
      r.status === 'in_transit'
    ) {
      counts.active += 1;
    } else if (r.status === 'delivered' || r.status === 'cancelled') {
      counts.done += 1;
    }
  }
  return counts;
}

export type Vehicle3DAssetKey =
  | 'vehicleMotorcycle'
  | 'vehicleSedan'
  | 'vehicleTaxi'
  | 'vehicleSuv'
  | 'vehicleVan'
  | 'vehicleBus'
  | 'vehicleLuxury'
  | 'vehiclePickup'
  | 'vehicleTruck';

export const VEHICLE_3D_ASSET_MAP: Record<TransportVehicleType, Vehicle3DAssetKey> = {
  motorcycle: 'vehicleMotorcycle',
  sedan: 'vehicleSedan',
  taxi: 'vehicleTaxi',
  suv: 'vehicleSuv',
  van: 'vehicleVan',
  bus: 'vehicleBus',
  luxury: 'vehicleLuxury',
  pickup: 'vehiclePickup',
  truck: 'vehicleTruck',
};

export function getVehicle3DAssetKey(
  vehicleType: TransportVehicleType
): Vehicle3DAssetKey {
  return VEHICLE_3D_ASSET_MAP[vehicleType] || 'vehicleSedan';
}

