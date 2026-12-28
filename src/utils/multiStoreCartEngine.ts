import type {
  ProductItem,
  StoreVendor,
  YemenGovernorate,
  CommissionConfig,
  OrderFinancials,
  WalletProvider,
  SupportedCurrencyCode,
} from '../types/platform';
import { calculateDeliveryFee, calculateOrderFinancials } from './commissionEngine';
import { calculateSmartZonedDelivery, type SmartZonedDeliveryResult } from '../data/yemenLocations';

export interface MultiStoreCartEntry {
  product: ProductItem;
  qty: number;
  effectiveUnitPrice: number;
  offerId?: string;
  variantId?: string;
  variantLabel?: string;
  variantImage?: string;
}

export interface MultiStoreShipment {
  storeId: string;
  store: StoreVendor | null;
  storeName: string;
  pickupGovernorate: string;
  pickupDistrict: string;
  items: MultiStoreCartEntry[];
  rawSubtotal: number;
  discount: number;
  subtotal: number;
  deliveryFee: number;
  isInterGov: boolean;
  isInterDistrict: boolean;
  routeLabel: string;
  driverAssignmentNote: string;
  zonePricing: SmartZonedDeliveryResult | null;
  financials: OrderFinancials;
}

export interface DeliveryBreakdownItem {
  storeId: string;
  storeName: string;
  pickupGov: string;
  pickupDistrict: string;
  dropoffGov: string;
  dropoffDistrict: string;
  deliveryFee: number;
  isInterGov: boolean;
  isInterDistrict: boolean;
  routeLabel: string;
  driverNote: string;
}

export interface MultiStoreCartCalculation {
  shipments: MultiStoreShipment[];
  isMultiStore: boolean;
  isMultiGov: boolean;
  distinctGovernorates: string[];
  totalRawSubtotal: number;
  promoDiscount: number;
  totalSubtotal: number;
  totalDeliveryFee: number;
  totalCustomerPayable: number;
  combinedFinancials: OrderFinancials;
  multiShipmentNoticeAr: string;
  deliveryBreakdownSummary: DeliveryBreakdownItem[];
}

export function computeMultiStoreCart(params: {
  cart: MultiStoreCartEntry[];
  stores: StoreVendor[];
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  dropoffGov: string;
  dropoffDistrict: string;
  fulfillmentMode: 'delivery' | 'pickup';
  promoDiscount?: number;
}): MultiStoreCartCalculation {
  const {
    cart,
    stores,
    governorates,
    config,
    dropoffGov,
    dropoffDistrict,
    fulfillmentMode,
    promoDiscount = 0,
  } = params;

  if (cart.length === 0) {
    const emptyFinancials = calculateOrderFinancials({
      orderSubtotal: 0,
      deliveryFee: 0,
      vendorType: 'store',
      config,
    });
    return {
      shipments: [],
      isMultiStore: false,
      isMultiGov: false,
      distinctGovernorates: [],
      totalRawSubtotal: 0,
      promoDiscount: 0,
      totalSubtotal: 0,
      totalDeliveryFee: 0,
      totalCustomerPayable: 0,
      combinedFinancials: emptyFinancials,
      multiShipmentNoticeAr: '',
      deliveryBreakdownSummary: [],
    };
  }

  const storeMap = new Map<string, StoreVendor>();
  for (const s of stores) {
    storeMap.set(s.id, s);
  }

  const rawCartSubtotal = cart.reduce(
    (sum, item) => sum + item.effectiveUnitPrice * item.qty,
    0
  );
  const effectivePromo = Math.min(rawCartSubtotal, Math.max(0, promoDiscount));

  // Group cart items by storeId
  const groups = new Map<string, MultiStoreCartEntry[]>();
  for (const item of cart) {
    const sId = item.product.storeId;
    const existing = groups.get(sId) || [];
    existing.push(item);
    groups.set(sId, existing);
  }

  const shipments: MultiStoreShipment[] = [];
  const govSet = new Set<string>();

  for (const [storeId, items] of groups.entries()) {
    const store = storeMap.get(storeId) || null;
    const storeName = store?.name || 'متجر كنز';
    const pickupGovernorate = store?.governorate || dropoffGov;
    const pickupDistrict = store?.district || dropoffDistrict;

    govSet.add(pickupGovernorate);

    const rawShipmentSubtotal = items.reduce(
      (sum, it) => sum + it.effectiveUnitPrice * it.qty,
      0
    );

    const shipmentDiscount =
      rawCartSubtotal > 0
        ? Math.round((rawShipmentSubtotal / rawCartSubtotal) * effectivePromo)
        : 0;
    const shipmentSubtotal = Math.max(0, rawShipmentSubtotal - shipmentDiscount);

    const isInterGov = pickupGovernorate !== dropoffGov;
    const isInterDistrict = !isInterGov && pickupDistrict !== dropoffDistrict;

    const govObj = governorates.find((g) => g.name === pickupGovernorate);
    const baseGovFee = govObj?.baseDeliveryFee || 1200;

    const deliveryFee =
      fulfillmentMode === 'pickup'
        ? 0
        : calculateDeliveryFee({
            baseGovernorateFee: baseGovFee,
            pickupGovernorate,
            pickupDistrict,
            dropoffGovernorate: dropoffGov,
            dropoffDistrict,
            config,
          });

    const routeLabel = isInterGov
      ? `${pickupGovernorate} ← ${dropoffGov}`
      : isInterDistrict
        ? `${pickupDistrict} ← ${dropoffDistrict}`
        : `توصيل محلي (${dropoffDistrict})`;

    const driverAssignmentNote = isInterGov
      ? `سائق مخصص للنقل والشحن بين المحافظات (${pickupGovernorate} إلى ${dropoffGov})`
      : isInterDistrict
        ? `سائق توصيل محلي بين المديريات (${pickupDistrict} إلى ${dropoffDistrict})`
        : `سائق توصيل محلي داخل مديرية ${pickupDistrict}`;

    const zonePricing = calculateSmartZonedDelivery({
      pickupGov: pickupGovernorate,
      pickupDistrict,
      dropoffGov,
      dropoffDistrict,
    });

    const financials = calculateOrderFinancials({
      orderSubtotal: shipmentSubtotal,
      deliveryFee,
      vendorType: store?.vendorType || 'store',
      config,
      commissionOverridePercent: store?.commissionOverridePercent,
    });

    shipments.push({
      storeId,
      store,
      storeName,
      pickupGovernorate,
      pickupDistrict,
      items,
      rawSubtotal: rawShipmentSubtotal,
      discount: shipmentDiscount,
      subtotal: shipmentSubtotal,
      deliveryFee,
      isInterGov,
      isInterDistrict,
      routeLabel,
      driverAssignmentNote,
      zonePricing,
      financials,
    });
  }

  const distinctGovernorates = Array.from(govSet);
  const isMultiStore = shipments.length > 1;
  const isMultiGov = distinctGovernorates.length > 1;

  const totalRawSubtotal = shipments.reduce((sum, s) => sum + s.rawSubtotal, 0);
  const totalSubtotal = Math.max(0, totalRawSubtotal - effectivePromo);
  const totalDeliveryFee = shipments.reduce((sum, s) => sum + s.deliveryFee, 0);
  const totalCustomerPayable = totalSubtotal + totalDeliveryFee;

  const combinedFinancials: OrderFinancials = {
    orderSubtotal: totalSubtotal,
    deliveryFee: totalDeliveryFee,
    totalCustomerPayable,
    platformCommissionRate: config.merchantCommissionPercent,
    deliveryCommissionRate: config.driverDeliveryCommissionPercent,
    platformOrderCommission: shipments.reduce(
      (sum, s) => sum + s.financials.platformOrderCommission,
      0
    ),
    platformDeliveryShare: shipments.reduce(
      (sum, s) => sum + s.financials.platformDeliveryShare,
      0
    ),
    merchantNetPayout: shipments.reduce(
      (sum, s) => sum + s.financials.merchantNetPayout,
      0
    ),
    driverNetEarnings: shipments.reduce(
      (sum, s) => sum + s.financials.driverNetEarnings,
      0
    ),
    totalPlatformRevenue: shipments.reduce(
      (sum, s) => sum + s.financials.totalPlatformRevenue,
      0
    ),
  };

  const multiShipmentNoticeAr = isMultiStore
    ? `طلب متعدد الشحنات (${shipments.length} متاجر في ${
        distinctGovernorates.length === 1
          ? `محافظة ${distinctGovernorates[0]}`
          : `${distinctGovernorates.length} محافظات: ${distinctGovernorates.join('، ')}`
      }): نظراً لاختلاف مواقع المتاجر، تم تفصيل رسوم التوصيل لكل شحنة وسيتم تعيين سائق توصيل مستقل لكل متجر لضمان سرعة الاستلام والتوصيل المباشر.`
    : '';

  const deliveryBreakdownSummary: DeliveryBreakdownItem[] = shipments.map((s) => ({
    storeId: s.storeId,
    storeName: s.storeName,
    pickupGov: s.pickupGovernorate,
    pickupDistrict: s.pickupDistrict,
    dropoffGov,
    dropoffDistrict,
    deliveryFee: s.deliveryFee,
    isInterGov: s.isInterGov,
    isInterDistrict: s.isInterDistrict,
    routeLabel: s.routeLabel,
    driverNote: s.driverAssignmentNote,
  }));

  return {
    shipments,
    isMultiStore,
    isMultiGov,
    distinctGovernorates,
    totalRawSubtotal,
    promoDiscount: effectivePromo,
    totalSubtotal,
    totalDeliveryFee,
    totalCustomerPayable,
    combinedFinancials,
    multiShipmentNoticeAr,
    deliveryBreakdownSummary,
  };
}

export interface PreparedShipmentOrderPayload {
  customerName: string;
  customerPhone: string;
  storeId: string;
  storeName: string;
  pickupGovernorate: string;
  pickupDistrict: string;
  dropoffGovernorate: string;
  dropoffDistrict: string;
  dropoffAddress: string;
  dropoffLat?: number;
  dropoffLng?: number;
  items: {
    productId: string;
    title: string;
    qty: number;
    unitPrice: number;
    offerId?: string;
    variantId?: string;
    variantLabel?: string;
  }[];
  paymentMethod: WalletProvider;
  paymentReference?: string;
  payFromWallet: boolean;
  highValueConfirmed?: boolean;
  promoCode?: string;
  scheduledDate?: string;
  scheduledSlot?: string;
  currencyCode?: SupportedCurrencyCode;
  fulfillmentMode: 'delivery' | 'pickup';
  shipmentDeliveryFee: number;
  shipmentSubtotal: number;
  shipmentTotalPayable: number;
}

export function prepareShipmentOrderPayloads(params: {
  calculation: MultiStoreCartCalculation;
  customerName: string;
  customerPhone: string;
  dropoffAddress: string;
  dropoffLat?: number;
  dropoffLng?: number;
  fulfillmentMode: 'delivery' | 'pickup';
  paymentMethod: WalletProvider;
  paymentReference?: string;
  payFromWallet: boolean;
  highValueConfirmed?: boolean;
  promoCode?: string;
  scheduledDate?: string;
  scheduledSlot?: string;
  currencyCode?: SupportedCurrencyCode;
}): PreparedShipmentOrderPayload[] {
  const {
    calculation,
    customerName,
    customerPhone,
    dropoffAddress,
    dropoffLat,
    dropoffLng,
    fulfillmentMode,
    paymentMethod,
    paymentReference,
    payFromWallet,
    highValueConfirmed,
    promoCode,
    scheduledDate,
    scheduledSlot,
    currencyCode,
  } = params;

  return calculation.shipments.map((shipment, idx) => {
    const isPickup = fulfillmentMode === 'pickup';
    const breakdown = calculation.deliveryBreakdownSummary[idx];
    const targetGov = isPickup
      ? shipment.pickupGovernorate
      : breakdown?.dropoffGov || shipment.pickupGovernorate;
    const targetDistrict = isPickup
      ? shipment.pickupDistrict
      : breakdown?.dropoffDistrict || shipment.pickupDistrict;
    const address = isPickup
      ? `استلام مباشر من مقر المتجر — ${shipment.storeName} (${shipment.pickupDistrict})`
      : dropoffAddress;

    const cleanRef = paymentReference?.trim();
    const shipmentPaymentRef =
      !payFromWallet && cleanRef
        ? calculation.isMultiStore
          ? `${cleanRef.slice(0, Math.max(1, 48 - `-S${idx + 1}`.length))}-S${idx + 1}`
          : cleanRef
        : paymentReference;

    return {
      customerName,
      customerPhone,
      storeId: shipment.storeId,
      storeName: shipment.storeName,
      pickupGovernorate: shipment.pickupGovernorate,
      pickupDistrict: shipment.pickupDistrict,
      dropoffGovernorate: targetGov,
      dropoffDistrict: targetDistrict,
      dropoffAddress: address,
      dropoffLat: isPickup ? undefined : dropoffLat,
      dropoffLng: isPickup ? undefined : dropoffLng,
      items: shipment.items.map((c) => ({
        productId: c.product.id,
        title: c.variantLabel ? `${c.product.title} (${c.variantLabel})` : c.product.title,
        qty: c.qty,
        unitPrice: c.effectiveUnitPrice,
        offerId: c.offerId,
        variantId: c.variantId,
        variantLabel: c.variantLabel,
      })),
      paymentMethod,
      paymentReference: shipmentPaymentRef,
      payFromWallet,
      highValueConfirmed,
      promoCode,
      scheduledDate,
      scheduledSlot,
      currencyCode,
      fulfillmentMode,
      shipmentDeliveryFee: shipment.deliveryFee,
      shipmentSubtotal: shipment.subtotal,
      shipmentTotalPayable: shipment.subtotal + shipment.deliveryFee,
    };
  });
}
