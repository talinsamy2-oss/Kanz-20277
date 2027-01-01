import type { ProductItem } from '../types/platform';

export type InvoiceComposeViewMode = 'table' | 'compact' | 'cards' | 'split';
export type InvoiceRegistryViewMode = 'table' | 'cards' | 'compact';

export const INVOICE_COMPOSE_VIEW_KEY = 'kanz_invoice_compose_view_v1';
export const INVOICE_REGISTRY_VIEW_KEY = 'kanz_invoice_registry_view_v1';

export const COMPOSE_VIEW_OPTIONS: ReadonlyArray<{
  id: InvoiceComposeViewMode;
  label: string;
  shortLabel: string;
}> = [
  { id: 'table', label: 'جدول تفصيلي', shortLabel: 'جدول' },
  { id: 'compact', label: 'عرض مضغوط', shortLabel: 'مضغوط' },
  { id: 'cards', label: 'بطاقات', shortLabel: 'بطاقات' },
  { id: 'split', label: 'مزدوج مع الأصناف', shortLabel: 'الأصناف' },
];

export const REGISTRY_VIEW_OPTIONS: ReadonlyArray<{
  id: InvoiceRegistryViewMode;
  label: string;
}> = [
  { id: 'table', label: 'جدول' },
  { id: 'cards', label: 'بطاقات' },
  { id: 'compact', label: 'مضغوط' },
];

export function normalizeComposeViewMode(value: unknown): InvoiceComposeViewMode {
  if (value === 'table' || value === 'compact' || value === 'cards' || value === 'split') {
    return value;
  }
  return 'table';
}

export function normalizeRegistryViewMode(value: unknown): InvoiceRegistryViewMode {
  if (value === 'table' || value === 'cards' || value === 'compact') {
    return value;
  }
  return 'table';
}

export function readStoredComposeViewMode(): InvoiceComposeViewMode {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'table';
    return normalizeComposeViewMode(window.localStorage.getItem(INVOICE_COMPOSE_VIEW_KEY));
  } catch {
    return 'table';
  }
}

export function readStoredRegistryViewMode(): InvoiceRegistryViewMode {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'table';
    return normalizeRegistryViewMode(window.localStorage.getItem(INVOICE_REGISTRY_VIEW_KEY));
  } catch {
    return 'table';
  }
}

export function saveStoredComposeViewMode(mode: InvoiceComposeViewMode): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(INVOICE_COMPOSE_VIEW_KEY, mode);
    }
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

export function saveStoredRegistryViewMode(mode: InvoiceRegistryViewMode): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(INVOICE_REGISTRY_VIEW_KEY, mode);
    }
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

export function extractCatalogCategories(products: ProductItem[]): string[] {
  const seen = new Set<string>();
  for (const p of products) {
    const cat = (p.category || '').trim();
    if (cat) seen.add(cat);
  }
  return Array.from(seen).slice(0, 14);
}

export function filterCatalogForQuickPicker(
  products: ProductItem[],
  category: string,
  query: string,
  limit = 60
): ProductItem[] {
  const cleanCat = category.trim();
  const q = query.trim().toLowerCase();
  const out: ProductItem[] = [];

  for (const p of products) {
    if (cleanCat && cleanCat !== 'all' && (p.category || '').trim() !== cleanCat) {
      continue;
    }
    if (q) {
      const hay = `${p.title || ''} ${p.barcode || ''} ${p.sku || ''} ${p.category || ''}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    out.push(p);
    if (out.length >= limit) break;
  }

  return out;
}
