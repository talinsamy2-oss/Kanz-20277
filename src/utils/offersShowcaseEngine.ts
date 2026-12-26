import type {
  BusinessOffer,
  ProductItem,
  StoreVendor,
} from '../types/platform';
import type { FlashDealItem } from './engagementClient';

export interface MarketOfferItem {
  id: string;
  kind: 'flash_deal' | 'store_offer' | 'featured_promo';
  productId: string;
  storeId: string;
  storeName: string;
  title: string;
  image: string;
  originalPrice: number;
  dealPrice: number;
  discountPercent: number;
  allocatedQty: number;
  claimedQty: number;
  endsAt?: string;
}

const FALLBACK_OFFER_IMG = '/src/assets/images/store_mocha_coffee_1794956799801.jpg';

export function mergeMarketFlashDeals(params: {
  flashDeals?: FlashDealItem[];
  publishedOffers?: BusinessOffer[];
  products: Array<
    Pick<ProductItem, 'id' | 'storeId' | 'title' | 'price' | 'image' | 'inStock' | 'isFeatured'>
  >;
  stores: Array<Pick<StoreVendor, 'id' | 'name' | 'isOpen'>>;
  nowMs?: number;
  maxItems?: number;
}): MarketOfferItem[] {
  const {
    flashDeals = [],
    publishedOffers = [],
    products,
    stores,
    nowMs = Date.now(),
    maxItems = 12,
  } = params;

  const storeMap = new Map(stores.map((s) => [s.id, s]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const seenProductIds = new Set<string>();
  const results: MarketOfferItem[] = [];

  for (const deal of flashDeals) {
    if (!deal || !deal.active) continue;
    const endMs = deal.endsAt ? new Date(deal.endsAt).getTime() : NaN;
    if (Number.isFinite(endMs) && endMs <= nowMs) continue;
    if (deal.allocatedQty > 0 && deal.claimedQty >= deal.allocatedQty) continue;

    const originalPrice = Math.max(deal.originalPrice || 0, deal.dealPrice || 0);
    const dealPrice = Math.max(1, deal.dealPrice || originalPrice);
    const discountPercent =
      originalPrice > dealPrice
        ? Math.max(1, Math.round(((originalPrice - dealPrice) / originalPrice) * 100))
        : 0;

    if (deal.productId) seenProductIds.add(deal.productId);
    results.push({
      id: deal.id,
      kind: 'flash_deal',
      productId: deal.productId,
      storeId: deal.storeId,
      storeName: deal.storeName || storeMap.get(deal.storeId)?.name || 'متجر كنز',
      title: deal.title,
      image: deal.image || productMap.get(deal.productId)?.image || FALLBACK_OFFER_IMG,
      originalPrice,
      dealPrice,
      discountPercent,
      allocatedQty: Math.max(1, deal.allocatedQty || 20),
      claimedQty: Math.max(0, deal.claimedQty || 0),
      endsAt: deal.endsAt,
    });
  }

  for (const offer of publishedOffers) {
    if (!offer || offer.status !== 'active') continue;
    const endMs = offer.endsAt ? new Date(offer.endsAt).getTime() : NaN;
    if (Number.isFinite(endMs) && endMs <= nowMs) continue;
    const remaining = Math.max(0, (offer.maxQuantity || 0) - (offer.soldQuantity || 0));
    if (offer.maxQuantity > 0 && remaining <= 0) continue;
    const prod = productMap.get(offer.productId);
    const store = storeMap.get(offer.storeId);
    if (prod && prod.inStock === false) continue;
    if (store && store.isOpen === false) continue;
    if (offer.productId && seenProductIds.has(offer.productId)) continue;

    const originalPrice = Math.max(offer.originalPrice || prod?.price || 0, offer.offerPrice || 0);
    const dealPrice = Math.max(1, offer.offerPrice || originalPrice);
    const discountPercent =
      originalPrice > dealPrice
        ? Math.max(1, Math.round(((originalPrice - dealPrice) / originalPrice) * 100))
        : 0;

    if (offer.productId) seenProductIds.add(offer.productId);
    results.push({
      id: offer.id,
      kind: 'store_offer',
      productId: offer.productId,
      storeId: offer.storeId,
      storeName: store?.name || 'متجر كنز',
      title: offer.title || offer.productTitle || prod?.title || 'عرض خاص',
      image: prod?.image || FALLBACK_OFFER_IMG,
      originalPrice,
      dealPrice,
      discountPercent,
      allocatedQty: Math.max(1, offer.maxQuantity || 15),
      claimedQty: Math.max(0, offer.soldQuantity || 0),
      endsAt: offer.endsAt,
    });
  }

  if (results.length === 0 && products.length > 0) {
    const candidates = products
      .filter((p) => {
        if (p.inStock === false || !p.price || p.price <= 0) return false;
        const st = storeMap.get(p.storeId);
        return !st || st.isOpen !== false;
      })
      .sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)))
      .slice(0, 4);

    candidates.forEach((p, idx) => {
      const store = storeMap.get(p.storeId);
      const discountPercent = idx === 0 ? 15 : idx === 1 ? 12 : 10;
      const dealPrice = Math.max(100, Math.round(p.price * (1 - discountPercent / 100)));
      results.push({
        id: `promo-${p.id}`,
        kind: 'featured_promo',
        productId: p.id,
        storeId: p.storeId,
        storeName: store?.name || 'متجر كنز',
        title: p.title,
        image: p.image || FALLBACK_OFFER_IMG,
        originalPrice: p.price,
        dealPrice,
        discountPercent,
        allocatedQty: 20,
        claimedQty: 5 + idx * 2,
        endsAt: new Date(nowMs + (24 + idx * 6) * 3600_000).toISOString(),
      });
    });
  }

  return results.slice(0, maxItems);
}

export function toFlashDealItem(offer: MarketOfferItem): FlashDealItem {
  const nowIso = new Date().toISOString();
  return {
    id: offer.id,
    storeId: offer.storeId,
    storeName: offer.storeName,
    productId: offer.productId,
    title: offer.title,
    image: offer.image,
    originalPrice: offer.originalPrice,
    dealPrice: offer.dealPrice,
    allocatedQty: offer.allocatedQty,
    claimedQty: offer.claimedQty,
    startsAt: nowIso,
    endsAt: offer.endsAt || new Date(Date.now() + 24 * 3600_000).toISOString(),
    active: true,
  };
}
