import type { ProductItem, ProductVariant } from '../types/platform';

export interface VariantPresetGroup {
  id: string;
  labelAr: string;
  groupName: string;
  labels: string[];
}

export const VARIANT_PRESET_GROUPS: VariantPresetGroup[] = [
  {
    id: 'weights',
    labelAr: 'أوزان غذائية',
    groupName: 'الوزن',
    labels: ['1 كيلو', '2 كيلو', '5 كيلو', '10 كيلو', '20 كيلو', '50 كيلو'],
  },
  {
    id: 'volumes',
    labelAr: 'أحجام عبوات',
    groupName: 'الحجم',
    labels: ['250 مل', '500 مل', '1 لتر', '2 لتر', '5 لتر'],
  },
  {
    id: 'clothing',
    labelAr: 'مقاسات ملابس',
    groupName: 'المقاس',
    labels: ['S', 'M', 'L', 'XL', 'XXL'],
  },
  {
    id: 'shoes',
    labelAr: 'مقاسات أحذية',
    groupName: 'المقاس',
    labels: ['38', '39', '40', '41', '42', '43', '44', '45'],
  },
  {
    id: 'storage',
    labelAr: 'سعات تخزين',
    groupName: 'السعة',
    labels: ['64GB', '128GB', '256GB', '512GB'],
  },
  {
    id: 'colors',
    labelAr: 'ألوان شائعة',
    groupName: 'اللون',
    labels: ['أبيض', 'أسود', 'أزرق', 'أحمر', 'أخضر', 'ذهبي'],
  },
];

export const MAX_PRODUCT_VARIANTS = 40;

export function createVariantId(prefix = 'var'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Safely validates and normalizes an unknown variants payload from client or API.
 * Drops entries without a non-empty label or positive price, deduplicates labels
 * (case-insensitive trimmed), and caps count at MAX_PRODUCT_VARIANTS.
 */
export function normalizeProductVariants(
  raw: unknown,
  fallbackPrice = 0
): ProductVariant[] {
  if (!Array.isArray(raw)) return [];
  const seenLabels = new Set<string>();
  const out: ProductVariant[] = [];

  for (let i = 0; i < raw.length && out.length < MAX_PRODUCT_VARIANTS; i++) {
    const entry = raw[i] as Record<string, unknown> | null;
    if (!entry || typeof entry !== 'object') continue;

    const label = String(entry.label ?? '').trim().slice(0, 60);
    if (!label) continue;

    const labelKey = label.toLowerCase();
    if (seenLabels.has(labelKey)) continue;
    seenLabels.add(labelKey);

    const parsedPrice = Number(entry.price);
    const price =
      Number.isFinite(parsedPrice) && parsedPrice > 0
        ? Math.round(parsedPrice)
        : Math.max(0, Math.round(Number(fallbackPrice) || 0));
    if (price <= 0) continue;

    const rawId = String(entry.id ?? '').trim().slice(0, 64);
    const id = rawId || `var-${i + 1}-${labelKey.replace(/[^a-z0-9\u0600-\u06ff]+/gi, '').slice(0, 12) || 'opt'}`;

    const group =
      typeof entry.group === 'string' && entry.group.trim()
        ? entry.group.trim().slice(0, 32)
        : undefined;

    const rawPurchase = entry.purchasePrice;
    const purchasePrice =
      rawPurchase !== undefined && rawPurchase !== '' && Number.isFinite(Number(rawPurchase)) && Number(rawPurchase) >= 0
        ? Math.round(Number(rawPurchase))
        : undefined;

    const rawStock = entry.stockQty;
    const stockQty =
      rawStock !== undefined && rawStock !== '' && Number.isFinite(Number(rawStock)) && Number(rawStock) >= 0
        ? Math.round(Number(rawStock))
        : undefined;

    const barcode =
      typeof entry.barcode === 'string' && entry.barcode.trim()
        ? entry.barcode.trim().slice(0, 64)
        : undefined;

    const rawImage = typeof entry.image === 'string' ? entry.image.trim() : '';
    const image =
      rawImage &&
      (/^https?:\/\//i.test(rawImage) ||
        /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(rawImage) ||
        /^\/api\/media\/generated\//.test(rawImage))
        ? rawImage
        : undefined;

    const inStock =
      typeof entry.inStock === 'boolean'
        ? entry.inStock
        : stockQty === undefined
          ? true
          : stockQty > 0;

    out.push({
      id,
      label,
      ...(group ? { group } : {}),
      price,
      ...(purchasePrice !== undefined ? { purchasePrice } : {}),
      ...(stockQty !== undefined ? { stockQty } : {}),
      ...(barcode ? { barcode } : {}),
      ...(image ? { image } : {}),
      inStock,
    });
  }

  return out;
}

export function isVariantAvailable(
  variant: Pick<ProductVariant, 'inStock' | 'stockQty'>,
  parentInStock = true
): boolean {
  if (!parentInStock) return false;
  if (variant.inStock === false) return false;
  if (typeof variant.stockQty === 'number' && variant.stockQty <= 0) return false;
  return true;
}

export function resolveProductVariant(
  product: Pick<ProductItem, 'variants'> | undefined,
  variantId?: string | null
): ProductVariant | undefined {
  if (!product?.variants || product.variants.length === 0) return undefined;
  if (variantId) {
    const exact = product.variants.find((v) => v.id === variantId);
    if (exact) return exact;
  }
  return undefined;
}

export function resolveCartLineKey(productId: string, variantId?: string | null): string {
  return variantId ? `${productId}::${variantId}` : productId;
}

export function getProductDisplayPriceRange(
  product: Pick<ProductItem, 'price' | 'variants' | 'inStock'>
): {
  min: number;
  max: number;
  hasRange: boolean;
  variantsCount: number;
} {
  const list = Array.isArray(product.variants) ? product.variants.filter((v) => v.price > 0) : [];
  if (list.length === 0) {
    return {
      min: product.price,
      max: product.price,
      hasRange: false,
      variantsCount: 0,
    };
  }
  const prices = list.map((v) => v.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return {
    min,
    max,
    hasRange: min !== max,
    variantsCount: list.length,
  };
}

/**
 * Formats a concise Arabic badge label for product variants (e.g., "3 أحجام" or "4 مقاسات").
 */
export function formatVariantCountLabel(variants: ProductVariant[] | undefined): string {
  if (!variants || variants.length === 0) return '';
  const group = variants[0]?.group || '';
  const noun =
    group === 'الوزن' || group === 'الحجم'
      ? variants.length === 1
        ? 'حجم'
        : variants.length === 2
          ? 'حجمان'
          : 'أحجام'
      : group === 'اللون'
        ? variants.length === 1
          ? 'لون'
          : variants.length === 2
            ? 'لونان'
            : 'ألوان'
        : variants.length === 1
          ? 'مقاس'
          : variants.length === 2
            ? 'مقاسان'
            : 'مقاسات';
  if (variants.length === 2) return noun;
  return `${variants.length} ${noun}`;
}

export interface CardVariantChip {
  id: string;
  label: string;
  price: number;
  available: boolean;
}

/**
 * Returns up to `maxChips` compact size/dimension chips for product cards plus any remaining count,
 * so multi-size products stay immediately scannable without wrapping cards onto too many lines.
 */
export function getCardVariantChips(
  variants: ProductVariant[] | undefined,
  parentInStock = true,
  maxChips = 3
): { chips: CardVariantChip[]; extraCount: number } {
  if (!Array.isArray(variants) || variants.length === 0) {
    return { chips: [], extraCount: 0 };
  }
  const safeMax = Math.max(1, Math.min(6, Math.round(maxChips)));
  const valid = variants.filter((v) => v && v.label && v.price > 0);
  const chips = valid.slice(0, safeMax).map((v) => ({
    id: v.id,
    label: v.label,
    price: v.price,
    available: isVariantAvailable(v, parentInStock),
  }));
  return {
    chips,
    extraCount: Math.max(0, valid.length - chips.length),
  };
}

/**
 * Appends preset labels that are not already present on the product,
 * defaulting each new variant's price to fallbackPrice.
 */
export function appendPresetVariants(
  existing: ProductVariant[],
  labels: string[],
  groupName: string,
  fallbackPrice: number
): ProductVariant[] {
  const seen = new Set(existing.map((v) => v.label.trim().toLowerCase()));
  const basePrice = Math.max(0, Math.round(Number(fallbackPrice) || 0));
  const added: ProductVariant[] = [];

  for (const rawLabel of labels) {
    const label = rawLabel.trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    if (existing.length + added.length >= MAX_PRODUCT_VARIANTS) break;
    seen.add(key);
    added.push({
      id: createVariantId('var'),
      label,
      group: groupName,
      price: basePrice,
      inStock: true,
    });
  }

  return [...existing, ...added];
}

/**
 * Builds a clean duplicate product draft so merchants can add another size/weight
 * in seconds while preserving media, description, category, and pricing.
 */
export function buildDuplicateProductDraft(source: ProductItem) {
  return {
    title: source.title,
    description: source.description || '',
    price: String(source.price || ''),
    purchasePrice: source.purchasePrice !== undefined ? String(source.purchasePrice) : '',
    unitLabel: source.unitLabel || 'قطعة',
    categoryId: source.categoryId || '',
    subCategoryId: source.subCategoryId || '',
    image: source.image || '',
    videoUrl: source.videoUrl || '',
    variants: [] as ProductVariant[],
  };
}

const SIZE_UNIT_PATTERN =
  /(?:^|\s)([\d\u0660-\u0669.,]+\s*(?:كجم|كيلو\s*جرام|كيلوجرام|كيلو|جرام|غم|جم|غ|ملل|مل|لتر|ليتر|ملم|سم|متر|بوصة|انش|إنش|قطعة|قطع|حبة|حبات|كيس|عبوة|باكت|علبة|كرتون|درزن|kg|kgs|g|gm|gr|ml|l|ltr|oz|lb|cm|mm|gb|tb))(?=\s|$|[()[\]{}،,.؛:\-])/gi;

const STANDALONE_SIZE_PATTERN =
  /(?:^|\s)(xxxs|xxs|xs|s|m|l|xl|xxl|xxxl|2xl|3xl|4xl|كبير\s*جداً|كبير\s*جدا|كبير|متوسط|وسط|صغير|جامبو|عائلي|اقتصادي)(?=\s|$|[()[\]{}،,.؛:\-])/gi;

function normalizeArabicDigits(input: string): string {
  return input.replace(/[\u0660-\u0669]/g, (d) =>
    String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  );
}

export function extractSizeTokenFromTitle(title: string): string | null {
  const normalized = normalizeArabicDigits(title || '');
  const unitMatches = normalized.match(SIZE_UNIT_PATTERN);
  if (unitMatches && unitMatches.length > 0) {
    return unitMatches[unitMatches.length - 1].trim();
  }
  const sizeMatches = normalized.match(STANDALONE_SIZE_PATTERN);
  if (sizeMatches && sizeMatches.length > 0) {
    return sizeMatches[sizeMatches.length - 1].trim();
  }
  return null;
}

export function stripSizeTokensFromTitle(title: string): string {
  return normalizeArabicDigits(title || '')
    .toLowerCase()
    .replace(/[أإآا]/g, 'ا')
    .replace(/[ىي]/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(SIZE_UNIT_PATTERN, ' ')
    .replace(STANDALONE_SIZE_PATTERN, ' ')
    .replace(/[()[\]{}\-–—/\\،,.؛:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface SiblingSizeOption {
  product: ProductItem;
  sizeLabel: string;
}

export function findSiblingSizeProducts(
  target: ProductItem,
  allProducts: ProductItem[] = []
): SiblingSizeOption[] {
  if (!target || !Array.isArray(allProducts) || allProducts.length === 0) {
    return [];
  }
  const baseTitle = stripSizeTokensFromTitle(target.title);
  if (baseTitle.length < 4) return [];

  const siblings: SiblingSizeOption[] = [];
  for (const candidate of allProducts) {
    if (!candidate || candidate.id === target.id) continue;
    if (candidate.storeId !== target.storeId) continue;

    const candBase = stripSizeTokensFromTitle(candidate.title);
    if (candBase.length < 4) continue;

    const exactMatch = candBase === baseTitle;
    const containmentMatch =
      Math.min(candBase.length, baseTitle.length) >= 8 &&
      (candBase.includes(baseTitle) || baseTitle.includes(candBase));

    if (!exactMatch && !containmentMatch) continue;

    const sizeLabel =
      extractSizeTokenFromTitle(candidate.title) ||
      candidate.unitLabel ||
      candidate.baseUnit ||
      candidate.title;
    siblings.push({ product: candidate, sizeLabel });
  }

  return siblings.sort((a, b) => a.product.price - b.product.price);
}

