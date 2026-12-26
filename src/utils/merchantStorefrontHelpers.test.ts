import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeUnifiedMerchantAccountingSummary,
  deriveStoreCategoryFilters,
  groupKanzBusinessTabs,
  moveProductInList,
  resolveBusinessTabGroup,
  shouldShowMerchantLifecycleStrip,
  sortStorefrontProducts,
} from './merchantStorefrontHelpers';
import type { PlatformCategory, PlatformOrder, ProductItem } from '../types/platform';

function makeProduct(overrides: Partial<ProductItem>): ProductItem {
  return {
    id: 'p1',
    storeId: 's1',
    title: 'منتج تجريبي',
    description: 'وصف',
    price: 5000,
    unitLabel: 'قطعة',
    category: 'تموينات',
    image: '/assets/p.jpg',
    inStock: true,
    ...overrides,
  };
}

test('sortStorefrontProducts puts featured first then ascending sortOrder', () => {
  const items = [
    makeProduct({ id: 'p3', sortOrder: 3 }),
    makeProduct({ id: 'p1', sortOrder: 1 }),
    makeProduct({ id: 'p2', sortOrder: 2, isFeatured: true }),
    makeProduct({ id: 'p4' }),
  ];
  const sorted = sortStorefrontProducts(items);
  assert.deepEqual(
    sorted.map((p) => p.id),
    ['p2', 'p1', 'p3', 'p4']
  );
});

test('moveProductInList swaps adjacent items and reassigns clean sortOrder', () => {
  const items = [
    makeProduct({ id: 'a', sortOrder: 1 }),
    makeProduct({ id: 'b', sortOrder: 2 }),
    makeProduct({ id: 'c', sortOrder: 3 }),
  ];
  const movedUp = moveProductInList(items, 'c', 'up');
  assert.deepEqual(movedUp.orderedProductIds, ['a', 'c', 'b']);
  assert.equal(movedUp.nextProducts[1].sortOrder, 2);

  const movedTop = moveProductInList(movedUp.nextProducts, 'b', 'top');
  assert.deepEqual(movedTop.orderedProductIds, ['b', 'a', 'c']);
  assert.deepEqual(
    movedTop.nextProducts.map((p) => p.sortOrder),
    [1, 2, 3]
  );
});

test('deriveStoreCategoryFilters aggregates counts and thumbnails per category', () => {
  const cats: PlatformCategory[] = [
    { id: 'c1', name: 'بن ومكسرات', parentId: null, sortOrder: 1, active: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
    { id: 'c2', name: 'عسل طبيعي', parentId: null, sortOrder: 2, active: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
  ];
  const prods = [
    makeProduct({ id: '1', categoryId: 'c1', image: '/img/1.jpg' }),
    makeProduct({ id: '2', categoryId: 'c1', image: '/img/2.jpg' }),
    makeProduct({ id: '3', categoryId: 'c2', image: '/img/3.jpg' }),
  ];
  const filters = deriveStoreCategoryFilters(prods, cats);
  assert.equal(filters.length, 2);
  assert.equal(filters[0].id, 'c1');
  assert.equal(filters[0].label, 'بن ومكسرات');
  assert.equal(filters[0].count, 2);
  assert.equal(filters[0].thumbnail, '/img/1.jpg');
});

test('computeUnifiedMerchantAccountingSummary combines platform orders and business ledger cleanly', () => {
  const orders = [
    {
      id: 'ord-1',
      status: 'delivered',
      financials: {
        orderSubtotal: 20000,
        deliveryFee: 1500,
        totalCharged: 21500,
        platformOrderCommission: 1000,
        merchantNetPayout: 19000,
        driverNetPayout: 1500,
        platformNetProfit: 1000,
        merchantRate: 5,
      },
    },
    {
      id: 'ord-cancelled',
      status: 'cancelled',
      financials: {
        orderSubtotal: 9999,
        deliveryFee: 1000,
        totalCharged: 10999,
        platformOrderCommission: 500,
        merchantNetPayout: 9499,
        driverNetPayout: 1000,
        platformNetProfit: 500,
        merchantRate: 5,
      },
    },
  ] as unknown as PlatformOrder[];

  const prods = [
    makeProduct({ id: 'p1', price: 5000, purchasePrice: 3000, stockQty: 4, minStock: 5 }),
    makeProduct({ id: 'p2', price: 2000, stockQty: 0, minStock: 5, inStock: false }),
  ];

  const result = computeUnifiedMerchantAccountingSummary({
    products: prods,
    orders,
    ownerWalletBalance: 12000,
    storeFinancialSummary: {
      directSalesTotal: 35000,
      directSalesCollected: 30000,
      directSalesCashCollected: 30000,
      directSalesWalletCollected: 0,
      directSalesReceivables: 5000,
      salesReturnsTotal: 0,
      purchasesTotal: 15000,
      purchasesPaid: 11000,
      supplierPayables: 4000,
      expensesTotal: 2500,
      expensesCashTotal: 2500,
      expensesWalletTotal: 0,
      platformOrdersSubtotal: 20000,
      platformOrdersDeliveryFees: 1500,
      platformOrdersCommission: 1000,
      platformOrdersMerchantNet: 19000,
      documentedGrossMarginNote: 'Test',
      estimatedCogsForInvoices: 12000,
      grossOperatingSurplusOrDeficit: 36500,
    },
    trialBalance: { totalDebit: 50000, totalCredit: 50000, isBalanced: true },
  });

  assert.equal(result.platformNetEarnings, 19000);
  assert.equal(result.platformCommissionTotal, 1000);
  assert.equal(result.directSalesTotal, 35000);
  assert.equal(result.combinedNetRevenue, 54000);
  assert.equal(result.cashAndWalletBalance, 39500);
  assert.equal(result.lowStockCount, 1);
  assert.equal(result.outOfStockCount, 1);
  assert.equal(result.trialBalanceBalanced, true);
});

test('shouldShowMerchantLifecycleStrip limits order pipeline strip to catalog and inventory views', () => {
  assert.equal(shouldShowMerchantLifecycleStrip('catalog'), true);
  assert.equal(shouldShowMerchantLifecycleStrip('inventory_storage'), true);
  assert.equal(shouldShowMerchantLifecycleStrip('reports'), false);
  assert.equal(shouldShowMerchantLifecycleStrip('accounting'), false);
});

test('groupKanzBusinessTabs organizes permitted tabs into three balanced groups', () => {
  const sampleTabs = [
    { id: 'overview', label: 'ملخص' },
    { id: 'pos', label: 'POS' },
    { id: 'invoices', label: 'فواتير' },
    { id: 'stocktake', label: 'جرد' },
    { id: 'finance', label: 'مالية' },
    { id: 'offers', label: 'عروض' },
  ];
  const groups = groupKanzBusinessTabs(sampleTabs);
  assert.equal(groups.length, 3);
  assert.deepEqual(
    groups.map((g) => g.tabs.map((t) => t.id)),
    [['overview', 'pos', 'invoices'], ['stocktake'], ['finance', 'offers']]
  );
  assert.equal(resolveBusinessTabGroup('vouchers'), 'finance_admin');
  assert.equal(resolveBusinessTabGroup('contacts'), 'stock_relations');
  assert.equal(resolveBusinessTabGroup('pos'), 'operations');
});

