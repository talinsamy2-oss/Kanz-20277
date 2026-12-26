import type {
  PlatformCategory,
  PlatformOrder,
  ProductItem,
  StoreVendor,
} from '../types/platform';
import type { StoreFinancialSummary } from './businessEngine';

export function sortStorefrontProducts<
  T extends Pick<ProductItem, 'id' | 'isFeatured' | 'sortOrder'>,
>(products: readonly T[]): T[] {
  return [...products].sort((a, b) => {
    const featDiff = (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0);
    if (featDiff !== 0) return featDiff;
    const orderA =
      typeof a.sortOrder === 'number' && Number.isFinite(a.sortOrder)
        ? a.sortOrder
        : 999_999;
    const orderB =
      typeof b.sortOrder === 'number' && Number.isFinite(b.sortOrder)
        ? b.sortOrder
        : 999_999;
    if (orderA !== orderB) return orderA - orderB;
    return 0;
  });
}

export function moveProductInList<
  T extends Pick<ProductItem, 'id' | 'isFeatured' | 'sortOrder'>,
>(
  products: readonly T[],
  productId: string,
  direction: 'up' | 'down' | 'top'
): { nextProducts: T[]; orderedProductIds: string[] } {
  const ordered = sortStorefrontProducts(products);
  const idx = ordered.findIndex((p) => p.id === productId);
  if (idx === -1) {
    return {
      nextProducts: ordered,
      orderedProductIds: ordered.map((p) => p.id),
    };
  }

  const next = [...ordered];
  if (direction === 'top') {
    if (idx > 0) {
      const [item] = next.splice(idx, 1);
      next.unshift(item);
    }
  } else if (direction === 'up' && idx > 0) {
    const swap = next[idx - 1];
    next[idx - 1] = next[idx];
    next[idx] = swap;
  } else if (direction === 'down' && idx < next.length - 1) {
    const swap = next[idx + 1];
    next[idx + 1] = next[idx];
    next[idx] = swap;
  }

  const reassigned = next.map((p, index) => ({
    ...p,
    sortOrder: index + 1,
  }));

  return {
    nextProducts: reassigned,
    orderedProductIds: reassigned.map((p) => p.id),
  };
}

export interface StoreCircleCategoryFilter {
  id: string;
  label: string;
  count: number;
  thumbnail?: string;
}

export function deriveStoreCategoryFilters(
  storeProducts: readonly ProductItem[],
  categories: readonly PlatformCategory[]
): StoreCircleCategoryFilter[] {
  const categoryNameById = new Map<string, string>();
  for (const c of categories) {
    categoryNameById.set(c.id, c.name);
  }

  const bucketMap = new Map<
    string,
    { id: string; label: string; count: number; thumbnail?: string }
  >();

  for (const p of storeProducts) {
    const key = p.subCategoryId || p.categoryId || p.subCategory || p.category || 'general';
    const label =
      (p.subCategoryId && categoryNameById.get(p.subCategoryId)) ||
      (p.categoryId && categoryNameById.get(p.categoryId)) ||
      p.subCategory ||
      p.category ||
      'عام';

    const existing = bucketMap.get(key);
    if (existing) {
      existing.count += 1;
      if (!existing.thumbnail && p.image) existing.thumbnail = p.image;
    } else {
      bucketMap.set(key, {
        id: key,
        label,
        count: 1,
        thumbnail: p.image || undefined,
      });
    }
  }

  return [...bucketMap.values()].sort((a, b) => b.count - a.count);
}

export interface UnifiedMerchantAccountingSummary {
  platformGrossSales: number;
  platformDeliveryFees: number;
  platformCommissionTotal: number;
  platformNetEarnings: number;
  directSalesTotal: number;
  purchasesTotal: number;
  expensesTotal: number;
  combinedNetRevenue: number;
  cashAndWalletBalance: number;
  receivablesTotal: number;
  payablesTotal: number;
  inventoryValuation: number;
  lowStockCount: number;
  outOfStockCount: number;
  trialBalanceBalanced: boolean;
  trialTotalDebit: number;
  trialTotalCredit: number;
}

export function computeUnifiedMerchantAccountingSummary(input: {
  store?: StoreVendor;
  products: readonly ProductItem[];
  orders: readonly PlatformOrder[];
  ownerWalletBalance?: number;
  storeFinancialSummary?: StoreFinancialSummary | null;
  trialBalance?: {
    totalDebit: number;
    totalCredit: number;
    isBalanced: boolean;
  } | null;
}): UnifiedMerchantAccountingSummary {
  const activeOrders = input.orders.filter((o) => o.status !== 'cancelled');
  const platformGrossSales = activeOrders.reduce(
    (sum, o) => sum + Math.round(o.financials?.orderSubtotal || 0),
    0
  );
  const platformDeliveryFees = activeOrders.reduce(
    (sum, o) => sum + Math.round(o.financials?.deliveryFee || 0),
    0
  );
  const platformCommissionTotal = activeOrders.reduce(
    (sum, o) => sum + Math.round(o.financials?.platformOrderCommission || 0),
    0
  );
  const platformNetEarnings = activeOrders.reduce(
    (sum, o) => sum + Math.round(o.financials?.merchantNetPayout || 0),
    0
  );

  const fs = input.storeFinancialSummary;
  const directSalesTotal = Math.round(fs?.directSalesTotal || 0);
  const purchasesTotal = Math.round(fs?.purchasesTotal || 0);
  const expensesTotal = Math.round(fs?.expensesTotal || 0);
  const combinedNetRevenue = platformNetEarnings + directSalesTotal;

  const fallbackInventoryValuation = input.products.reduce((sum, p) => {
    if (p.isService || p.trackInventory === false) return sum;
    const qty = Math.max(0, Math.round(p.stockQty ?? 0));
    const unitCost =
      typeof p.purchasePrice === 'number' && p.purchasePrice >= 0
        ? p.purchasePrice
        : Math.round((p.price || 0) * 0.7);
    return sum + qty * unitCost;
  }, 0);

  const lowStockCount = input.products.filter(
    (p) =>
      !p.isService &&
      p.trackInventory !== false &&
      (p.stockQty ?? 0) > 0 &&
      (p.stockQty ?? 0) <= (p.minStock ?? 5)
  ).length;

  const outOfStockCount = input.products.filter(
    (p) =>
      !p.isService &&
      (!p.inStock || (p.trackInventory !== false && (p.stockQty ?? 0) <= 0))
  ).length;

  const cashboxNet =
    Math.round(fs?.directSalesCashCollected || 0) -
    Math.round(fs?.expensesCashTotal || 0);
  const cashAndWalletBalance =
    Math.round(input.ownerWalletBalance || 0) + cashboxNet;

  return {
    platformGrossSales,
    platformDeliveryFees,
    platformCommissionTotal,
    platformNetEarnings,
    directSalesTotal,
    purchasesTotal,
    expensesTotal,
    combinedNetRevenue,
    cashAndWalletBalance,
    receivablesTotal: Math.round(fs?.directSalesReceivables || 0),
    payablesTotal: Math.round(fs?.supplierPayables || 0),
    inventoryValuation: Math.round(fallbackInventoryValuation),
    lowStockCount,
    outOfStockCount,
    trialBalanceBalanced: input.trialBalance ? input.trialBalance.isBalanced : true,
    trialTotalDebit: Math.round(input.trialBalance?.totalDebit || 0),
    trialTotalCredit: Math.round(input.trialBalance?.totalCredit || 0),
  };
}

export type MerchantPortalTabId =
  | 'catalog'
  | 'inventory_storage'
  | 'reports'
  | 'accounting';

/**
 * Show the compact order pipeline bar on operational storefront/inventory tabs,
 * while keeping Reports and Kanz Business ERP focused without redundant chrome.
 */
export function shouldShowMerchantLifecycleStrip(
  merchantTab: MerchantPortalTabId
): boolean {
  return merchantTab === 'catalog' || merchantTab === 'inventory_storage';
}

export type BusinessTabGroupId = 'operations' | 'stock_relations' | 'finance_admin';

export interface BusinessTabGroup<T extends { id: string }> {
  id: BusinessTabGroupId;
  label: string;
  tabs: T[];
}

const BUSINESS_GROUP_DEFS: {
  id: BusinessTabGroupId;
  label: string;
  tabIds: readonly string[];
}[] = [
  {
    id: 'operations',
    label: 'العمليات اليومية',
    tabIds: ['overview', 'pos', 'inventory', 'invoices'],
  },
  {
    id: 'stock_relations',
    label: 'الجرد والعملاء',
    tabIds: ['stocktake', 'contacts'],
  },
  {
    id: 'finance_admin',
    label: 'المالية والإدارة',
    tabIds: ['finance', 'vouchers', 'offers', 'wholesale', 'manager'],
  },
];

export function resolveBusinessTabGroup(tabId: string): BusinessTabGroupId {
  for (const group of BUSINESS_GROUP_DEFS) {
    if (group.tabIds.includes(tabId)) return group.id;
  }
  return 'operations';
}

export function groupKanzBusinessTabs<T extends { id: string }>(
  visibleTabs: readonly T[]
): BusinessTabGroup<T>[] {
  const byId = new Map<string, T>();
  for (const tab of visibleTabs) {
    byId.set(tab.id, tab);
  }

  return BUSINESS_GROUP_DEFS.map((group) => ({
    id: group.id,
    label: group.label,
    tabs: group.tabIds
      .map((id) => byId.get(id))
      .filter((t): t is T => Boolean(t)),
  })).filter((g) => g.tabs.length > 0);
}

