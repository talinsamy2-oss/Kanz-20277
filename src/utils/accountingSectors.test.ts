import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeContactAgingSummary,
  computeDailyCashClosing,
  computeProfitAndLossBreakdown,
  computeTopSellingProducts,
  inferStoreSector,
  isValidStoreSectorId,
  STORE_SECTOR_LIST,
} from './accountingSectors';
import type {
  BusinessContact,
  BusinessExpense,
  BusinessInvoice,
  PlatformOrder,
  ProductItem,
} from '../types/platform';

function makeInvoice(overrides: Partial<BusinessInvoice>): BusinessInvoice {
  return {
    id: overrides.id || 'inv-1',
    storeId: 's-1',
    invoiceNumber: overrides.invoiceNumber || 'INV-001',
    invoiceType: overrides.invoiceType || 'sale',
    contactName: overrides.contactName || 'عميل نقدي',
    items: overrides.items || [],
    subtotal: overrides.subtotal ?? 1000,
    discountTotal: 0,
    taxRateBps: 0,
    taxAmount: 0,
    extraFee: 0,
    grandTotal: overrides.grandTotal ?? 1000,
    paidAmount: overrides.paidAmount ?? 1000,
    dueAmount: overrides.dueAmount ?? 0,
    paymentMethod: overrides.paymentMethod || 'cash',
    status: overrides.status || 'paid',
    payments: overrides.payments || [],
    createdByUserId: 'u-1',
    createdByName: 'البائع',
    createdAt: overrides.createdAt || '2026-12-30T10:00:00.000Z',
    updatedAt: overrides.updatedAt || '2026-12-30T10:00:00.000Z',
    ...overrides,
  };
}

function makeExpense(overrides: Partial<BusinessExpense>): BusinessExpense {
  return {
    id: overrides.id || 'exp-1',
    storeId: 's-1',
    category: overrides.category || 'إيجار المحل',
    title: overrides.title || 'مصروف',
    amount: overrides.amount ?? 500,
    accountId: 'acc-1',
    paymentMethod: overrides.paymentMethod || 'cash',
    expenseDate: overrides.expenseDate || '2026-12-30',
    createdByUserId: 'u-1',
    createdByName: 'المحاسب',
    createdAt: overrides.createdAt || '2026-12-30T11:00:00.000Z',
    ...overrides,
  };
}

test('STORE_SECTOR_LIST defines 8 valid distinct sectors with tailored categories and units', () => {
  assert.equal(STORE_SECTOR_LIST.length, 8);
  for (const profile of STORE_SECTOR_LIST) {
    assert.ok(isValidStoreSectorId(profile.id));
    assert.ok(profile.unitPresets.length >= 4);
    assert.ok(profile.expenseCategories.length >= 5);
    assert.ok(profile.posModeTags.length >= 2);
  }
  assert.equal(isValidStoreSectorId('invalid_sector'), false);
});

test('inferStoreSector honors explicit businessSector and infers restaurants, produce, clothing, and electronics', () => {
  assert.equal(
    inferStoreSector({
      category: 'مطاعم',
      name: 'مطعم صنعاء',
      description: '',
      businessSettings: {
        allowNegativeStock: false,
        taxRateBps: 0,
        defaultInvoiceFee: 0,
        currencyCode: 'YER',
        invoicePrefix: 'INV',
        lowStockThresholdDefault: 5,
        wholesaleEnabled: false,
        businessSector: 'electronics_mobile',
      },
    }).id,
    'electronics_mobile'
  );
  assert.equal(inferStoreSector({ category: 'مطاعم ومأكولات', name: 'بوفيه النور', description: '' }).id, 'restaurant_cafe');
  assert.equal(inferStoreSector({ category: 'خضار وفواكه', name: 'بستان الخير', description: '' }).id, 'produce_grocery');
  assert.equal(inferStoreSector({ category: 'أزياء', name: 'بوتيك الأناقة للعبايات', description: '' }).id, 'clothing_fashion');
  assert.equal(inferStoreSector({ category: 'جوالات', name: 'مركز صيانة موبايلات', description: '' }).id, 'electronics_mobile');
  assert.equal(inferStoreSector({ category: 'عام', name: 'ورشة', description: '', vendorType: 'craftsman' }).id, 'services_workshop');
  assert.equal(inferStoreSector({ category: 'بقالة', name: 'تموينات الهدى', description: '' }).id, 'general_retail');
});

test('computeDailyCashClosing separates cash drawer from wallets and calculates variance accurately', () => {
  const dateKey = '2026-12-30';
  const invoices: BusinessInvoice[] = [
    makeInvoice({
      id: 's1',
      grandTotal: 10000,
      paidAmount: 6000,
      dueAmount: 4000,
      status: 'partial',
      createdAt: `${dateKey}T09:00:00.000Z`,
      payments: [
        {
          id: 'p1',
          amount: 4000,
          paymentMethod: 'cod',
          recordedByUserId: 'u1',
          recordedByName: 'كاشير',
          createdAt: `${dateKey}T09:00:00.000Z`,
        },
        {
          id: 'p2',
          amount: 2000,
          paymentMethod: 'kuraimi',
          recordedByUserId: 'u1',
          recordedByName: 'كاشير',
          createdAt: `${dateKey}T09:05:00.000Z`,
        },
      ],
    }),
    // Previous day invoice collected today in cash
    makeInvoice({
      id: 'old-sale',
      grandTotal: 5000,
      paidAmount: 5000,
      dueAmount: 0,
      createdAt: '2026-12-25T10:00:00.000Z',
      payments: [
        {
          id: 'p3',
          amount: 1500,
          paymentMethod: 'cod',
          recordedByUserId: 'u1',
          recordedByName: 'كاشير',
          createdAt: `${dateKey}T12:00:00.000Z`,
        },
      ],
    }),
    // Return paid cash today
    makeInvoice({
      id: 'ret1',
      invoiceType: 'credit_note',
      grandTotal: 500,
      paidAmount: 500,
      paymentMethod: 'cod',
      createdAt: `${dateKey}T14:00:00.000Z`,
    }),
    // Cancelled sale ignored
    makeInvoice({
      id: 'cancel-1',
      status: 'cancelled',
      grandTotal: 99999,
      paidAmount: 99999,
      createdAt: `${dateKey}T15:00:00.000Z`,
    }),
  ];

  const expenses: BusinessExpense[] = [
    makeExpense({ id: 'e1', amount: 1000, paymentMethod: 'cod', expenseDate: dateKey }),
    makeExpense({ id: 'e2', amount: 700, paymentMethod: 'jawali', expenseDate: dateKey }),
    makeExpense({ id: 'e3', amount: 3000, paymentMethod: 'cash', expenseDate: '2026-12-29' }),
  ];

  const platformOrders = [
    {
      id: 'po-1',
      status: 'delivered',
      financials: {
        orderSubtotal: 4000,
        merchantNetPayout: 3600,
      },
      createdAt: `${dateKey}T14:00:00.000Z`,
      updatedAt: `${dateKey}T16:00:00.000Z`,
    } as unknown as PlatformOrder,
  ];

  // Expected cash = 5000 (float) + 4000 (cash sale) + 1500 (cash debt collection) - 1000 (cash exp) - 500 (cash return) = 9000
  const balanced = computeDailyCashClosing({
    dateKey,
    openingFloat: 5000,
    actualCountedCash: 9000,
    invoices,
    expenses,
    platformOrders,
  });
  assert.equal(balanced.salesInvoiceCount, 1);
  assert.equal(balanced.grossSalesTotal, 10000);
  assert.equal(balanced.cashSalesCollected, 4000);
  assert.equal(balanced.walletSalesCollected, 2000);
  assert.equal(balanced.creditSalesCreated, 4000);
  assert.equal(balanced.cashDebtCollections, 1500);
  assert.equal(balanced.cashExpensesTotal, 1000);
  assert.equal(balanced.walletExpensesTotal, 700);
  assert.equal(balanced.expectedCashInDrawer, 9000);
  assert.equal(balanced.varianceStatus, 'balanced');
  assert.equal(balanced.platformNetToday, 3600);

  const shortReport = computeDailyCashClosing({
    dateKey,
    openingFloat: 5000,
    actualCountedCash: 8400,
    invoices,
    expenses,
  });
  assert.equal(shortReport.variance, -600);
  assert.equal(shortReport.varianceStatus, 'short');

  const overReport = computeDailyCashClosing({
    dateKey,
    openingFloat: 5000,
    actualCountedCash: 9300,
    invoices,
    expenses,
  });
  assert.equal(overReport.variance, 300);
  assert.equal(overReport.varianceStatus, 'over');
});

test('computeProfitAndLossBreakdown groups expenses, computes COGS coverage, and clamps Zakat base', () => {
  const products = [
    { id: 'p1', title: 'طماطم', price: 1000, purchasePrice: 600, stockQty: 10 } as ProductItem,
    { id: 'p2', title: 'صنف بدون تكلفة', price: 2000, stockQty: 5 } as ProductItem,
  ];
  const invoices: BusinessInvoice[] = [
    makeInvoice({
      id: 'inv1',
      grandTotal: 6000,
      items: [
        {
          productId: 'p1',
          title: 'طماطم',
          unitName: 'كجم',
          conversionFactor: 1,
          qty: 4,
          baseQty: 4,
          unitPrice: 1000,
          discount: 0,
          lineTotal: 4000,
        },
        {
          productId: 'p2',
          title: 'صنف بدون تكلفة',
          unitName: 'حبة',
          conversionFactor: 1,
          qty: 1,
          baseQty: 1,
          unitPrice: 2000,
          discount: 0,
          lineTotal: 2000,
        },
      ],
    }),
  ];
  const expenses: BusinessExpense[] = [
    makeExpense({ id: 'e1', category: 'تلف وهالك خضار', amount: 800 }),
    makeExpense({ id: 'e2', category: 'تلف وهالك خضار', amount: 200 }),
    makeExpense({ id: 'e3', category: 'نقل ومواصلات', amount: 500 }),
  ];
  const contacts = [
    { id: 'c1', name: 'عميل', receivableBalance: 3000, payableBalance: 0 } as BusinessContact,
    { id: 'c2', name: 'مورد', receivableBalance: 0, payableBalance: 1000 } as BusinessContact,
  ];

  const pnl = computeProfitAndLossBreakdown({
    invoices,
    expenses,
    products,
    contacts,
    platformNetRevenue: 2000,
    cashBalance: 10000,
  });

  assert.equal(pnl.totalRevenue, 8000);
  assert.equal(pnl.estimatedCogs, 2400);
  assert.equal(pnl.cogsCoveragePercent, 50);
  assert.equal(pnl.grossProfit, 5600);
  assert.equal(pnl.totalExpenses, 1500);
  assert.equal(pnl.netOperatingProfit, 4100);
  assert.equal(pnl.expenseByCategory[0].category, 'تلف وهالك خضار');
  assert.equal(pnl.expenseByCategory[0].amount, 1000);
  assert.equal(pnl.expenseByCategory[0].count, 2);
  // Inventory: (10*600) + (5*2000) = 16000; Zakat base = 10000 + 16000 + 3000 - 1000 = 28000
  assert.equal(pnl.zakatableBase, 28000);
  assert.equal(pnl.estimatedAnnualZakat, 700);
});

test('computeTopSellingProducts and computeContactAgingSummary return ranked rows and age buckets', () => {
  const now = new Date('2026-12-30T12:00:00.000Z').getTime();
  const products = [
    { id: 'a', title: 'قهوة يمني', purchasePrice: 3000 } as ProductItem,
    { id: 'b', title: 'شاي', purchasePrice: 0 } as ProductItem,
  ];
  const invoices: BusinessInvoice[] = [
    makeInvoice({
      id: 'i1',
      status: 'credit',
      dueAmount: 10000,
      createdAt: '2026-12-28T12:00:00.000Z', // 2 days -> 0_7
      items: [
        { productId: 'a', title: 'قهوة يمني', unitName: 'كيس', conversionFactor: 1, qty: 2, baseQty: 2, unitPrice: 5000, discount: 0, lineTotal: 10000 },
      ],
    }),
    makeInvoice({
      id: 'i2',
      status: 'partial',
      dueAmount: 3000,
      createdAt: '2026-11-10T12:00:00.000Z', // 50 days -> over_30
      items: [
        { productId: 'b', title: 'شاي', unitName: 'علبة', conversionFactor: 1, qty: 3, baseQty: 3, unitPrice: 1000, discount: 0, lineTotal: 3000 },
      ],
    }),
  ];
  const contacts = [
    { id: 'd1', name: 'متجر الوفاء', receivableBalance: 10000, payableBalance: 0 } as BusinessContact,
    { id: 's1', name: 'مورد الجملة', receivableBalance: 0, payableBalance: 8000 } as BusinessContact,
  ];

  const top = computeTopSellingProducts(invoices, products);
  assert.equal(top[0].productId, 'a');
  assert.equal(top[0].estimatedProfit, 4000);
  assert.equal(top[1].productId, 'b');
  assert.equal(top[1].estimatedProfit, null);

  const aging = computeContactAgingSummary(contacts, invoices, now);
  assert.equal(aging.topDebtors[0].name, 'متجر الوفاء');
  assert.equal(aging.topCreditors[0].name, 'مورد الجملة');
  assert.equal(aging.receivableBuckets[0].amount, 10000);
  assert.equal(aging.receivableBuckets[2].amount, 3000);
  assert.equal(aging.overdueReceivableCount, 1);
});
