import type { ProductItem } from '../types/platform';
import { normalizeBarcode } from './catalogBarcode';

export interface InvoiceQuickMatch {
  product: ProductItem;
  unitName: string;
  matchedBy: 'barcode' | 'unit_barcode' | 'sku' | 'title_exact' | 'title_partial';
  unitPriceSale: number;
  unitPricePurchase: number;
}

export function looksLikeBarcodeToken(raw: string): boolean {
  const clean = raw.trim();
  if (!clean) return false;
  // Pure digits (length >= 5) or standard barcode/SKU format without spaces
  return /^\d{5,}$/.test(clean.replace(/[-\s]/g, ''));
}

export function findExactBarcodeOrSkuMatch(
  rawInput: string,
  products: ProductItem[]
): InvoiceQuickMatch | null {
  const rawTrimmed = rawInput.trim();
  if (!rawTrimmed) return null;
  const cleanBarcode = normalizeBarcode(rawTrimmed);
  const lower = rawTrimmed.toLowerCase();

  for (const product of products) {
    if (cleanBarcode && normalizeBarcode(product.barcode) === cleanBarcode) {
      return {
        product,
        unitName: product.baseUnit || product.unitLabel || 'قطعة',
        matchedBy: 'barcode',
        unitPriceSale: product.price,
        unitPricePurchase: product.purchasePrice || product.price,
      };
    }
    const matchedConv = (product.unitConversions || []).find(
      (u) => cleanBarcode && normalizeBarcode(u.barcode) === cleanBarcode
    );
    if (matchedConv) {
      return {
        product,
        unitName: matchedConv.unitName,
        matchedBy: 'unit_barcode',
        unitPriceSale: matchedConv.salePrice ?? product.price * matchedConv.factorToBase,
        unitPricePurchase:
          matchedConv.purchasePrice ??
          (product.purchasePrice ? product.purchasePrice * matchedConv.factorToBase : matchedConv.salePrice ?? product.price * matchedConv.factorToBase),
      };
    }
  }

  for (const product of products) {
    if (product.sku && product.sku.trim().toLowerCase() === lower) {
      return {
        product,
        unitName: product.baseUnit || product.unitLabel || 'قطعة',
        matchedBy: 'sku',
        unitPriceSale: product.price,
        unitPricePurchase: product.purchasePrice || product.price,
      };
    }
  }

  return null;
}

export function searchInvoiceQuickMatches(
  rawInput: string,
  products: ProductItem[],
  limit = 8
): InvoiceQuickMatch[] {
  const trimmed = rawInput.trim();
  if (!trimmed) return [];
  const lower = trimmed.toLowerCase();
  const cleanBarcode = normalizeBarcode(trimmed);

  const scored: { score: number; match: InvoiceQuickMatch }[] = [];

  for (const product of products) {
    const baseUnit = product.baseUnit || product.unitLabel || 'قطعة';
    const titleLower = (product.title || '').trim().toLowerCase();
    const skuLower = (product.sku || '').trim().toLowerCase();
    const prodBarcode = normalizeBarcode(product.barcode);

    if (cleanBarcode && prodBarcode === cleanBarcode) {
      scored.push({
        score: 100,
        match: {
          product,
          unitName: baseUnit,
          matchedBy: 'barcode',
          unitPriceSale: product.price,
          unitPricePurchase: product.purchasePrice || product.price,
        },
      });
      continue;
    }

    const convExact = (product.unitConversions || []).find(
      (u) => cleanBarcode && normalizeBarcode(u.barcode) === cleanBarcode
    );
    if (convExact) {
      scored.push({
        score: 98,
        match: {
          product,
          unitName: convExact.unitName,
          matchedBy: 'unit_barcode',
          unitPriceSale: convExact.salePrice ?? product.price * convExact.factorToBase,
          unitPricePurchase:
            convExact.purchasePrice ??
            (product.purchasePrice
              ? product.purchasePrice * convExact.factorToBase
              : convExact.salePrice ?? product.price * convExact.factorToBase),
        },
      });
      continue;
    }

    if (skuLower && skuLower === lower) {
      scored.push({
        score: 95,
        match: {
          product,
          unitName: baseUnit,
          matchedBy: 'sku',
          unitPriceSale: product.price,
          unitPricePurchase: product.purchasePrice || product.price,
        },
      });
      continue;
    }

    if (titleLower === lower) {
      scored.push({
        score: 90,
        match: {
          product,
          unitName: baseUnit,
          matchedBy: 'title_exact',
          unitPriceSale: product.price,
          unitPricePurchase: product.purchasePrice || product.price,
        },
      });
      continue;
    }

    if (
      titleLower.startsWith(lower) ||
      titleLower.includes(lower) ||
      (skuLower && skuLower.includes(lower)) ||
      (cleanBarcode && prodBarcode.includes(cleanBarcode))
    ) {
      scored.push({
        score: titleLower.startsWith(lower) ? 70 : 50,
        match: {
          product,
          unitName: baseUnit,
          matchedBy: 'title_partial',
          unitPriceSale: product.price,
          unitPricePurchase: product.purchasePrice || product.price,
        },
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, limit))
    .map((x) => x.match);
}
