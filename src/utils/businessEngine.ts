import type {
  BusinessContact,
  BusinessExpense,
  BusinessInvoice,
  BusinessInvoiceItem,
  BusinessInvoiceStatus,
  BusinessInvoiceType,
  BusinessOffer,
  BusinessOfferStatus,
  PlatformOrder,
  ProductItem,
  ProductUnitConversion,
  StockMovement,
  StockMovementType,
  StocktakeItem,
  StoreAccount,
  StoreAccountEntry,
  StoreBusinessSettings,
  StoreMember,
  StorePermissionKey,
  StoreStaffRole,
  StoreVendor,
  WholesaleListing,
} from '../types/platform';

export const DEFAULT_STORE_BUSINESS_SETTINGS: StoreBusinessSettings = {
  allowNegativeStock: false,
  taxRateBps: 0,
  defaultInvoiceFee: 0,
  currencyCode: 'YER',
  invoicePrefix: 'INV',
  lowStockThresholdDefault: 5,
  receiptFooterNote: 'شكراً لتعاملكم معنا عبر منصة كنز اليمن — كنز أعمال',
  wholesaleEnabled: false,
};

export const STORE_STAFF_ROLE_LABELS: Record<StoreStaffRole, string> = {
  owner: 'مالك المتجر',
  manager: 'مدير المتجر',
  accountant: 'محاسب المتجر',
  cashier: 'كاشير / نقطة بيع',
  inventory_manager: 'أمين المخزن',
  delivery_staff: 'موظف توصيل المتجر',
};

export const STORE_PERMISSION_LABELS: Record<StorePermissionKey, string> = {
  view_business_overview: 'عرض ملخص لوحة الأعمال',
  pos_sale: 'البيع السريع بالباركود (POS)',
  manage_inventory: 'إدارة الأصناف والوحدات والأسعار',
  adjust_stock: 'تسجيل حركات التلف والتسوية والتحويل',
  manage_sales_invoices: 'إنشاء وتحصيل فواتير البيع',
  manage_purchase_invoices: 'إنشاء وسداد فواتير الشراء',
  return_credit_note: 'إصدار إشعار دائن / مرتجع فاتورة',
  manage_stocktake: 'إنشاء واعتماد جلسات الجرد',
  manage_contacts: 'إدارة العملاء والموردين والأرصدة',
  view_financial_reports: 'الاطلاع على التقارير المالية والأرباح',
  manage_store_accounting: 'إدارة دليل الحسابات والقيود المحاسبية',
  manage_expenses: 'تسجيل ومراجعة مصروفات المتجر',
  manage_offers: 'إنشاء ونشر العروض الترويجية',
  manage_wholesale: 'إدارة عروض وطلبات كنز جملة',
  manage_store_settings: 'تعديل إعدادات وسياسات المتجر',
  manage_store_categories: 'إدارة أقسام المتجر الرئيسية والفرعية',
  manage_store_staff: 'إدارة موظفي المتجر وصلاحياتهم',
  import_export_data: 'استيراد وتصدير البيانات (CSV/JSON)',
};

export const ALL_STORE_PERMISSIONS = Object.keys(
  STORE_PERMISSION_LABELS
) as StorePermissionKey[];

const DEFAULT_STORE_ROLE_PERMISSIONS: Record<StoreStaffRole, StorePermissionKey[]> = {
  owner: ALL_STORE_PERMISSIONS,
  manager: [...ALL_STORE_PERMISSIONS],
  accountant: [
    'view_business_overview',
    'manage_sales_invoices',
    'manage_purchase_invoices',
    'return_credit_note',
    'manage_contacts',
    'view_financial_reports',
    'manage_store_accounting',
    'manage_expenses',
    'import_export_data',
  ],
  cashier: [
    'view_business_overview',
    'pos_sale',
    'manage_sales_invoices',
    'manage_contacts',
  ],
  inventory_manager: [
    'view_business_overview',
    'manage_inventory',
    'adjust_stock',
    'manage_purchase_invoices',
    'manage_stocktake',
    'manage_contacts',
    'import_export_data',
  ],
  delivery_staff: ['view_business_overview', 'manage_wholesale'],
};

export function getDefaultStorePermissions(
  role: StoreStaffRole
): StorePermissionKey[] {
  return [...(DEFAULT_STORE_ROLE_PERMISSIONS[role] || [])];
}

export function hasStorePermission(
  member: Pick<StoreMember, 'storeRole' | 'permissions' | 'active'> | null | undefined,
  permission: StorePermissionKey
): boolean {
  if (!member || !member.active) return false;
  if (member.storeRole === 'owner') return true;
  return Array.isArray(member.permissions) && member.permissions.includes(permission);
}

// ==========================================
// Integer Money Arithmetic (No Floating Point!)
// Uses 1 YER = 100 minor units (fils) internally via BigInt
// ==========================================

export const MINOR_SCALE = 100n;

export function parseMoneyToMinor(input: number | string | undefined | null): bigint {
  if (input === undefined || input === null || input === '') return 0n;
  const raw = typeof input === 'number' ? input.toFixed(2) : String(input).trim();
  if (!raw) return 0n;
  const normalized = raw.replace(/,/g, '');
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(normalized);
  if (!match) return 0n;
  const sign = match[1] === '-' ? -1n : 1n;
  const intPart = BigInt(match[2]);
  const fracRaw = (match[3] || '').padEnd(2, '0').slice(0, 2);
  const fracPart = BigInt(fracRaw || '0');
  return sign * (intPart * MINOR_SCALE + fracPart);
}

export function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) {
    throw new Error('Denominator must be positive');
  }
  const negative = numerator < 0n;
  const absNum = negative ? -numerator : numerator;
  const q = (absNum + denominator / 2n) / denominator;
  return negative ? -q : q;
}

export function minorToYerInt(minor: bigint): number {
  return Number(roundHalfUpDiv(minor, MINOR_SCALE));
}

export function calculatePercentOfMinor(minor: bigint, bps: number): bigint {
  const cleanBps = BigInt(Math.max(0, Math.round(bps)));
  return roundHalfUpDiv(minor * cleanBps, 10000n);
}

export interface InvoiceCalculationInput {
  items: {
    productId: string;
    title: string;
    barcode?: string;
    isCustomItem?: boolean;
    unitName: string;
    conversionFactor: number;
    qty: number;
    unitPrice: number;
    expiryDate?: string;
    discount?: number;
  }[];
  invoiceDiscount?: number;
  taxRateBps: number;
  extraFee?: number;
  paidAmount: number;
}

export interface InvoiceCalculationResult {
  items: BusinessInvoiceItem[];
  subtotal: number;
  discountTotal: number;
  taxRateBps: number;
  taxAmount: number;
  extraFee: number;
  grandTotal: number;
  paidAmount: number;
  dueAmount: number;
  status: BusinessInvoiceStatus;
}

export function roundQty3(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1000) / 1000;
}

export function normalizeInvoiceQty(value: unknown, fallback = 1): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  const rounded = roundQty3(num);
  return rounded > 0 ? rounded : 0.001;
}

function multiplyMinorByQty(minor: bigint, qty: number): bigint {
  const qtyMilli = BigInt(Math.max(0, Math.round(qty * 1000)));
  return (minor * qtyMilli + 500n) / 1000n;
}

export function calculateBusinessInvoiceTotals(
  input: InvoiceCalculationInput
): InvoiceCalculationResult {
  let subtotalMinor = 0n;
  let itemDiscountsMinor = 0n;

  const computedItems: BusinessInvoiceItem[] = input.items.map((item) => {
    const qty = normalizeInvoiceQty(item.qty, 1);
    const factor = Math.max(1, Math.round(Number(item.conversionFactor) || 1));
    const unitPriceMinor = parseMoneyToMinor(Math.max(0, Number(item.unitPrice) || 0));
    const lineGrossMinor = multiplyMinorByQty(unitPriceMinor, qty);
    const rawDiscountMinor = parseMoneyToMinor(Math.max(0, Number(item.discount) || 0));
    const discountMinor =
      rawDiscountMinor > lineGrossMinor ? lineGrossMinor : rawDiscountMinor;
    const lineTotalMinor = lineGrossMinor - discountMinor;

    subtotalMinor += lineGrossMinor;
    itemDiscountsMinor += discountMinor;

    const cleanExpiry =
      typeof item.expiryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.expiryDate.trim())
        ? item.expiryDate.trim()
        : undefined;

    return {
      productId: item.productId,
      title: item.title,
      barcode: item.barcode,
      ...(item.isCustomItem ? { isCustomItem: true } : {}),
      unitName: item.unitName || 'قطعة',
      conversionFactor: factor,
      qty,
      baseQty: roundQty3(qty * factor),
      unitPrice: minorToYerInt(unitPriceMinor),
      discount: minorToYerInt(discountMinor),
      lineTotal: minorToYerInt(lineTotalMinor),
      ...(cleanExpiry ? { expiryDate: cleanExpiry } : {}),
    };
  });

  const extraInvoiceDiscountMinor = parseMoneyToMinor(
    Math.max(0, Number(input.invoiceDiscount) || 0)
  );
  const netBeforeInvoiceDiscountMinor = subtotalMinor - itemDiscountsMinor;
  const clampedInvoiceDiscountMinor =
    extraInvoiceDiscountMinor > netBeforeInvoiceDiscountMinor
      ? netBeforeInvoiceDiscountMinor
      : extraInvoiceDiscountMinor;

  const totalDiscountMinor = itemDiscountsMinor + clampedInvoiceDiscountMinor;
  const taxableBaseMinor = subtotalMinor - totalDiscountMinor;
  const taxRateBps = Math.max(0, Math.min(5000, Math.round(Number(input.taxRateBps) || 0)));
  const taxAmountMinor = calculatePercentOfMinor(taxableBaseMinor, taxRateBps);
  const extraFeeMinor = parseMoneyToMinor(Math.max(0, Number(input.extraFee) || 0));
  const grandTotalMinor = taxableBaseMinor + taxAmountMinor + extraFeeMinor;

  const requestedPaidMinor = parseMoneyToMinor(Math.max(0, Number(input.paidAmount) || 0));
  const paidMinor =
    requestedPaidMinor > grandTotalMinor ? grandTotalMinor : requestedPaidMinor;
  const dueMinor = grandTotalMinor - paidMinor;

  let status: BusinessInvoiceStatus = 'credit';
  if (grandTotalMinor === 0n || dueMinor === 0n) {
    status = 'paid';
  } else if (paidMinor > 0n) {
    status = 'partial';
  }

  return {
    items: computedItems,
    subtotal: minorToYerInt(subtotalMinor),
    discountTotal: minorToYerInt(totalDiscountMinor),
    taxRateBps,
    taxAmount: minorToYerInt(taxAmountMinor),
    extraFee: minorToYerInt(extraFeeMinor),
    grandTotal: minorToYerInt(grandTotalMinor),
    paidAmount: minorToYerInt(paidMinor),
    dueAmount: minorToYerInt(dueMinor),
    status,
  };
}

// ==========================================
// Unit Conversion & Unified Stock Ledger
// ==========================================

export function resolveProductUnit(
  product: ProductItem,
  requestedUnitName?: string
): { unitName: string; factorToBase: number; salePrice: number; purchasePrice: number } {
  const baseUnit = (product.baseUnit || product.unitLabel || 'قطعة').trim();
  const cleanReq = requestedUnitName?.trim();
  if (!cleanReq || cleanReq === baseUnit) {
    return {
      unitName: baseUnit,
      factorToBase: 1,
      salePrice: Math.round(product.price),
      purchasePrice: Math.round(product.purchasePrice || 0),
    };
  }
  const matched = (product.unitConversions || []).find(
    (u: ProductUnitConversion) => u.unitName.trim() === cleanReq
  );
  if (!matched || matched.factorToBase < 1) {
    return {
      unitName: baseUnit,
      factorToBase: 1,
      salePrice: Math.round(product.price),
      purchasePrice: Math.round(product.purchasePrice || 0),
    };
  }
  const factor = Math.max(1, Math.round(matched.factorToBase));
  return {
    unitName: matched.unitName.trim(),
    factorToBase: factor,
    salePrice: Math.round(matched.salePrice ?? product.price * factor),
    purchasePrice: Math.round(
      matched.purchasePrice ?? (product.purchasePrice || 0) * factor
    ),
  };
}

export function applyStockMovementToProduct(params: {
  product: ProductItem;
  movementType: StockMovementType;
  unitQty: number;
  conversionFactor?: number;
  unitName?: string;
  signedDeltaOverride?: number;
  allowNegativeStock: boolean;
  unitCost?: number;
  referenceType?: StockMovement['referenceType'];
  referenceId?: string;
  reason?: string;
  operationId?: string;
  actorUserId: string;
  actorName: string;
  now: string;
}):
  | { ok: true; nextStockQty: number; nextInStock: boolean; movement: StockMovement }
  | { ok: false; error: string } {
  const { product, movementType, allowNegativeStock } = params;
  const factor = Math.max(1, Math.round(params.conversionFactor || 1));
  const cleanUnitQty = roundQty3(Number(params.unitQty) || 0);
  const absBaseQty = roundQty3(Math.abs(cleanUnitQty) * factor);

  let qtyDelta = 0;
  if (typeof params.signedDeltaOverride === 'number') {
    qtyDelta = roundQty3(params.signedDeltaOverride);
  } else if (
    movementType === 'sale' ||
    movementType === 'damage' ||
    movementType === 'transfer'
  ) {
    qtyDelta = -absBaseQty;
  } else {
    qtyDelta = absBaseQty;
  }

  const qtyBefore = roundQty3(product.stockQty ?? 0);
  const qtyAfter = roundQty3(qtyBefore + qtyDelta);

  if (product.trackInventory !== false && !product.isService) {
    if (qtyAfter < 0 && !allowNegativeStock) {
      return {
        ok: false,
        error: `الرصيد المتاح للصنف (${product.title}) هو ${qtyBefore} ${product.baseUnit || product.unitLabel} فقط ولا يسمح المتجر بالرصيد السالب.`,
      };
    }
  }

  const nextInStock =
    product.isService || product.trackInventory === false
      ? product.inStock
      : allowNegativeStock || qtyAfter > 0;

  const movement: StockMovement = {
    id: `stk-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    storeId: product.storeId,
    productId: product.id,
    productTitle: product.title,
    movementType,
    qtyDelta,
    qtyBefore,
    qtyAfter,
    unitName: params.unitName || product.baseUnit || product.unitLabel || 'قطعة',
    unitQty: Math.abs(cleanUnitQty),
    conversionFactor: factor,
    unitCost: params.unitCost,
    referenceType: params.referenceType,
    referenceId: params.referenceId,
    reason: params.reason?.trim() || undefined,
    operationId: params.operationId,
    createdByUserId: params.actorUserId,
    createdByName: params.actorName,
    createdAt: params.now,
  };

  return {
    ok: true,
    nextStockQty: qtyAfter,
    nextInStock,
    movement,
  };
}

export function buildStocktakeItems(
  products: ProductItem[],
  counts: { productId: string; actualQty: number; reason?: string }[]
): StocktakeItem[] {
  const result: StocktakeItem[] = [];
  for (const row of counts) {
    const product = products.find((p) => p.id === row.productId);
    if (!product || product.isService) continue;
    const recordedQty = Math.round(product.stockQty ?? 0);
    const actualQty = Math.max(0, Math.round(Number(row.actualQty) || 0));
    result.push({
      productId: product.id,
      productTitle: product.title,
      baseUnit: product.baseUnit || product.unitLabel || 'قطعة',
      recordedQty,
      actualQty,
      varianceQty: actualQty - recordedQty,
      reason: row.reason?.trim() || undefined,
    });
  }
  return result;
}

// ==========================================
// Default Chart of Accounts per Store
// ==========================================

export function createDefaultStoreAccounts(
  storeId: string,
  now: string
): StoreAccount[] {
  const defs: {
    code: string;
    name: string;
    accountType: StoreAccount['accountType'];
  }[] = [
    { code: '1010', name: 'الصندوق النقدي للمتجر', accountType: 'asset' },
    { code: '1020', name: 'المحافظ الإلكترونية والبنك', accountType: 'asset' },
    { code: '1200', name: 'ذمم العملاء (الآجل)', accountType: 'asset' },
    { code: '1300', name: 'تقييم المخزون السلعي', accountType: 'asset' },
    { code: '2010', name: 'مستحقات الموردين', accountType: 'liability' },
    { code: '2200', name: 'ضريبة المبيعات المحصلة', accountType: 'liability' },
    { code: '3010', name: 'رأس المال والأرصدة الافتتاحية', accountType: 'equity' },
    { code: '4010', name: 'إيرادات المبيعات', accountType: 'revenue' },
    { code: '5010', name: 'المشتريات وتكلفة البضاعة', accountType: 'expense' },
    { code: '5020', name: 'مصروفات التشغيل والإيجار والرواتب', accountType: 'expense' },
  ];
  return defs.map((d) => ({
    id: `acc-${storeId}-${d.code}`,
    storeId,
    code: d.code,
    name: d.name,
    accountType: d.accountType,
    balance: 0,
    isSystem: true,
    active: true,
    createdAt: now,
  }));
}

export interface TrialBalanceRow {
  accountId: string;
  code: string;
  name: string;
  accountType: StoreAccount['accountType'];
  debitTotal: number;
  creditTotal: number;
  closingBalance: number;
}

export interface TrialBalanceReport {
  rows: TrialBalanceRow[];
  totalDebits: number;
  totalCredits: number;
  difference: number;
  isBalanced: boolean;
  entryCount: number;
}

export function computeTrialBalance(
  accounts: StoreAccount[],
  entries: StoreAccountEntry[]
): TrialBalanceReport {
  const debitMap = new Map<string, bigint>();
  const creditMap = new Map<string, bigint>();

  let totalDebitsMinor = 0n;
  let totalCreditsMinor = 0n;

  for (const e of entries) {
    const amtMinor = parseMoneyToMinor(Math.max(0, Number(e.amount) || 0));
    if (e.direction === 'debit') {
      debitMap.set(e.accountId, (debitMap.get(e.accountId) || 0n) + amtMinor);
      totalDebitsMinor += amtMinor;
    } else {
      creditMap.set(e.accountId, (creditMap.get(e.accountId) || 0n) + amtMinor);
      totalCreditsMinor += amtMinor;
    }
  }

  const rows: TrialBalanceRow[] = [...accounts]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((acc) => ({
      accountId: acc.id,
      code: acc.code,
      name: acc.name,
      accountType: acc.accountType,
      debitTotal: minorToYerInt(debitMap.get(acc.id) || 0n),
      creditTotal: minorToYerInt(creditMap.get(acc.id) || 0n),
      closingBalance: Math.round(Number(acc.balance) || 0),
    }));

  const diffMinor = totalDebitsMinor - totalCreditsMinor;
  return {
    rows,
    totalDebits: minorToYerInt(totalDebitsMinor),
    totalCredits: minorToYerInt(totalCreditsMinor),
    difference: minorToYerInt(diffMinor),
    isBalanced: diffMinor === 0n,
    entryCount: entries.length,
  };
}

// ==========================================
// CSV Safe Import / Export Helpers
// ==========================================

export function parseCsvRows(csvText: string): string[][] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  return lines.map((line) => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  });
}

export function validateImportedContactsCsv(csvText: string):
  | {
      ok: true;
      contacts: {
        contactType: BusinessContact['contactType'];
        name: string;
        phone: string;
        companyName?: string;
        address?: string;
        notes?: string;
      }[];
    }
  | { ok: false; error: string } {
  if (!csvText || csvText.trim().length === 0) {
    return { ok: false, error: 'الملف فارغ.' };
  }
  if (csvText.length > 500_000) {
    return { ok: false, error: 'حجم الملف يتجاوز الحد الآمن (500 كيلوبايت).' };
  }
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      ok: false,
      error: 'يجب أن يحتوي الملف على سطر عناوين وسجل واحد على الأقل.',
    };
  }
  if (rows.length > 501) {
    return { ok: false, error: 'الحد الأقصى للاستيراد في الدفعة الواحدة 500 سجل.' };
  }
  const headers = rows[0].map((h) => h.toLowerCase());
  const nameIdx = headers.findIndex((h) => h === 'name' || h === 'الاسم');
  const phoneIdx = headers.findIndex((h) => h === 'phone' || h === 'الجوال');
  const typeIdx = headers.findIndex(
    (h) => h === 'type' || h === 'contacttype' || h === 'النوع'
  );
  const companyIdx = headers.findIndex((h) => h === 'company' || h === 'الشركة');
  const addressIdx = headers.findIndex((h) => h === 'address' || h === 'العنوان');

  if (nameIdx === -1 || phoneIdx === -1) {
    return {
      ok: false,
      error: 'الأعمدة المطلوبة غير موجودة: يجب وجود عمود name (الاسم) و phone (الجوال).',
    };
  }

  const parsed: {
    contactType: BusinessContact['contactType'];
    name: string;
    phone: string;
    companyName?: string;
    address?: string;
  }[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const name = (r[nameIdx] || '').trim();
    const phone = (r[phoneIdx] || '').trim();
    if (name.length < 2 || phone.length < 7) {
      return {
        ok: false,
        error: `السطر رقم ${i + 1} غير صالح (الاسم أو رقم الجوال ناقص).`,
      };
    }
    const rawType = (typeIdx >= 0 ? r[typeIdx] : 'customer').trim().toLowerCase();
    const contactType: BusinessContact['contactType'] =
      rawType === 'supplier' || rawType === 'مورد'
        ? 'supplier'
        : rawType === 'both' || rawType === 'كلاهما'
          ? 'both'
          : 'customer';
    parsed.push({
      contactType,
      name: name.slice(0, 120),
      phone: phone.slice(0, 30),
      companyName: companyIdx >= 0 ? r[companyIdx]?.slice(0, 120) : undefined,
      address: addressIdx >= 0 ? r[addressIdx]?.slice(0, 200) : undefined,
    });
  }

  return { ok: true, contacts: parsed };
}

export function escapeCsvCell(value: unknown): string {
  const str = value === undefined || value === null ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

// ==========================================
// Offers, Wholesale & Financial Reporting Helpers
// ==========================================

export function evaluateOfferEffectiveStatus(
  offer: BusinessOffer,
  product: ProductItem | undefined,
  nowMs: number = Date.now()
): BusinessOfferStatus {
  if (offer.status === 'paused' || offer.status === 'draft') {
    return offer.status;
  }
  const endsMs = Date.parse(offer.endsAt);
  if (Number.isFinite(endsMs) && nowMs > endsMs) {
    return 'expired';
  }
  const remainingOfferQuota = offer.maxQuantity - offer.soldQuantity;
  if (remainingOfferQuota <= 0) {
    return 'depleted';
  }
  if (product) {
    if (typeof product.stockQty === 'number') {
      if (
        product.trackInventory !== false &&
        !product.isService &&
        Math.round(product.stockQty) <= 0
      ) {
        return 'depleted';
      }
    } else if (!product.inStock) {
      return 'depleted';
    }
  }
  return 'active';
}

export function resolveWholesaleTierUnitPrice(
  listing: WholesaleListing,
  qty: number
): number {
  const cleanQty = Math.max(1, Math.round(qty));
  const sortedTiers = [...(listing.tiers || [])].sort(
    (a, b) => b.minQty - a.minQty
  );
  for (const t of sortedTiers) {
    if (cleanQty >= t.minQty && t.unitPrice > 0) {
      return Math.round(t.unitPrice);
    }
  }
  return Math.round(listing.baseWholesalePrice);
}

export function calculateWholesaleOrderBreakdown(params: {
  subtotal: number;
  requiresDelivery: boolean;
  deliveryFee: number;
  commissionPercent: number;
}) {
  const subtotalMinor = parseMoneyToMinor(Math.max(0, Math.round(params.subtotal)));
  const deliveryMinor = params.requiresDelivery
    ? parseMoneyToMinor(Math.max(0, Math.round(params.deliveryFee)))
    : 0n;
  const bps = Math.max(0, Math.min(5000, Math.round(params.commissionPercent * 100)));
  const commissionMinor = calculatePercentOfMinor(subtotalMinor, bps);
  const sellerNetMinor = subtotalMinor - commissionMinor;
  const buyerTotalMinor = subtotalMinor + deliveryMinor;

  return {
    subtotal: minorToYerInt(subtotalMinor),
    deliveryFee: minorToYerInt(deliveryMinor),
    platformCommissionPercent: params.commissionPercent,
    platformCommissionAmount: minorToYerInt(commissionMinor),
    sellerNetPayout: minorToYerInt(sellerNetMinor),
    buyerTotalPayable: minorToYerInt(buyerTotalMinor),
  };
}

export interface StoreFinancialSummary {
  periodFrom?: string;
  periodTo?: string;
  directSalesTotal: number;
  directSalesCollected: number;
  directSalesCashCollected: number;
  directSalesWalletCollected: number;
  directSalesReceivables: number;
  salesReturnsTotal: number;
  purchasesTotal: number;
  purchasesPaid: number;
  supplierPayables: number;
  expensesTotal: number;
  expensesCashTotal: number;
  expensesWalletTotal: number;
  platformOrdersSubtotal: number;
  platformOrdersDeliveryFees: number;
  platformOrdersCommission: number;
  platformOrdersMerchantNet: number;
  documentedGrossMarginNote: string;
  estimatedCogsForInvoices: number | null;
  grossOperatingSurplusOrDeficit: number;
}

export function computeStoreFinancialSummary(params: {
  store: StoreVendor;
  invoices: BusinessInvoice[];
  expenses: BusinessExpense[];
  platformOrders: PlatformOrder[];
  products: ProductItem[];
  contacts: BusinessContact[];
  fromIso?: string;
  toIso?: string;
}): StoreFinancialSummary {
  const inPeriod = (iso: string) => {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return true;
    if (params.fromIso) {
      const fromMs = Date.parse(params.fromIso);
      if (Number.isFinite(fromMs) && ms < fromMs) return false;
    }
    if (params.toIso) {
      const toMs = Date.parse(params.toIso);
      if (Number.isFinite(toMs) && ms > toMs) return false;
    }
    return true;
  };

  let salesMinor = 0n;
  let salesCollectedMinor = 0n;
  let salesCashMinor = 0n;
  let salesWalletMinor = 0n;
  let returnsMinor = 0n;
  let purchasesMinor = 0n;
  let purchasesPaidMinor = 0n;
  let purchaseReturnsMinor = 0n;
  let cogsMinor = 0n;
  let allSaleItemsHaveCost = true;

  const productObjMap = new Map<string, ProductItem>();
  const productCostMap = new Map<string, number>();
  for (const p of params.products) {
    productObjMap.set(p.id, p);
    if (typeof p.purchasePrice === 'number' && p.purchasePrice >= 0) {
      productCostMap.set(p.id, p.purchasePrice);
    }
  }

  for (const inv of params.invoices) {
    if (inv.status === 'cancelled' || !inPeriod(inv.createdAt)) continue;
    if (inv.invoiceType === 'sale') {
      salesMinor += parseMoneyToMinor(inv.grandTotal);
      const paidM = parseMoneyToMinor(inv.paidAmount);
      salesCollectedMinor += paidM;
      if (!inv.paymentMethod || inv.paymentMethod === 'cod') {
        salesCashMinor += paidM;
      } else {
        salesWalletMinor += paidM;
      }
      for (const item of inv.items) {
        if (item.isCustomItem) continue;
        const prod = productObjMap.get(item.productId);
        if (prod?.isService) continue;
        const unitPurchaseCost = productCostMap.get(item.productId);
        if (unitPurchaseCost === undefined) {
          allSaleItemsHaveCost = false;
        } else {
          cogsMinor += multiplyMinorByQty(
            parseMoneyToMinor(unitPurchaseCost),
            Number(item.baseQty || item.qty) || 0
          );
        }
      }
    } else if (inv.invoiceType === 'credit_note') {
      returnsMinor += parseMoneyToMinor(inv.grandTotal);
    } else if (inv.invoiceType === 'purchase') {
      purchasesMinor += parseMoneyToMinor(inv.grandTotal);
      purchasesPaidMinor += parseMoneyToMinor(inv.paidAmount);
    } else if (inv.invoiceType === 'return_purchase') {
      purchaseReturnsMinor += parseMoneyToMinor(inv.grandTotal);
    }
  }

  let expensesMinor = 0n;
  let expensesCashMinor = 0n;
  let expensesWalletMinor = 0n;
  for (const exp of params.expenses) {
    if (!inPeriod(exp.expenseDate || exp.createdAt)) continue;
    const expM = parseMoneyToMinor(exp.amount);
    expensesMinor += expM;
    if (!exp.paymentMethod || exp.paymentMethod === 'cod') {
      expensesCashMinor += expM;
    } else {
      expensesWalletMinor += expM;
    }
  }

  let ordSubMinor = 0n;
  let ordDelivMinor = 0n;
  let ordCommMinor = 0n;
  let ordNetMinor = 0n;

  for (const ord of params.platformOrders) {
    if (ord.status === 'cancelled' || !inPeriod(ord.createdAt)) continue;
    ordSubMinor += parseMoneyToMinor(ord.financials.orderSubtotal);
    ordDelivMinor += parseMoneyToMinor(ord.financials.deliveryFee);
    ordCommMinor += parseMoneyToMinor(ord.financials.platformOrderCommission);
    ordNetMinor += parseMoneyToMinor(ord.financials.merchantNetPayout);
  }

  let contactReceivableMinor = 0n;
  let contactPayableMinor = 0n;
  for (const c of params.contacts) {
    contactReceivableMinor += parseMoneyToMinor(c.receivableBalance);
    contactPayableMinor += parseMoneyToMinor(c.payableBalance);
  }

  const netPurchasesMinor =
    purchasesMinor > purchaseReturnsMinor ? purchasesMinor - purchaseReturnsMinor : 0n;
  const netInflowOutflowMinor =
    salesMinor - returnsMinor + ordNetMinor - netPurchasesMinor - expensesMinor;

  const estimatedCogs =
    params.invoices.some((i) => i.invoiceType === 'sale' && i.status !== 'cancelled') &&
    allSaleItemsHaveCost
      ? minorToYerInt(cogsMinor)
      : null;

  return {
    periodFrom: params.fromIso,
    periodTo: params.toIso,
    directSalesTotal: minorToYerInt(salesMinor),
    directSalesCollected: minorToYerInt(salesCollectedMinor),
    directSalesCashCollected: minorToYerInt(salesCashMinor),
    directSalesWalletCollected: minorToYerInt(salesWalletMinor),
    directSalesReceivables: minorToYerInt(contactReceivableMinor),
    salesReturnsTotal: minorToYerInt(returnsMinor),
    purchasesTotal: minorToYerInt(purchasesMinor),
    purchasesPaid: minorToYerInt(purchasesPaidMinor),
    supplierPayables: minorToYerInt(contactPayableMinor),
    expensesTotal: minorToYerInt(expensesMinor),
    expensesCashTotal: minorToYerInt(expensesCashMinor),
    expensesWalletTotal: minorToYerInt(expensesWalletMinor),
    platformOrdersSubtotal: minorToYerInt(ordSubMinor),
    platformOrdersDeliveryFees: minorToYerInt(ordDelivMinor),
    platformOrdersCommission: minorToYerInt(ordCommMinor),
    platformOrdersMerchantNet: minorToYerInt(ordNetMinor),
    estimatedCogsForInvoices: estimatedCogs,
    grossOperatingSurplusOrDeficit: minorToYerInt(netInflowOutflowMinor),
    documentedGrossMarginNote:
      estimatedCogs === null
        ? 'صافي التدفق التشغيلي محسوب كـ (المبيعات المباشرة - المرتجعات + صافي مستحق طلبات المنصة - المشتريات - المصروفات). لا يُعرض ربح محاسبي نهائي لعدم اكتمال تكلفة الشراء لكل الأصناف.'
        : 'تم احتساب تكلفة البضاعة المباعة (COGS) للفواتير المباشرة من سعر الشراء المسجل لكل صنف مع فصل رسوم التوصيل وعمولة منصة كنز اليمن.',
  };
}

// ==========================================
// Offline POS / Invoice Queue Helper
// ==========================================

export interface OfflineBusinessOperation {
  operationId: string;
  storeId: string;
  kind: 'create_invoice' | 'stock_adjustment';
  payload: Record<string, unknown>;
  createdAt: string;
  status: 'pending' | 'syncing' | 'conflict' | 'synced';
  errorMessage?: string;
}

export function loadOfflineOperations(storageKey: string): OfflineBusinessOperation[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineBusinessOperation[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineOperations(
  storageKey: string,
  ops: OfflineBusinessOperation[]
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(ops));
  } catch {
    // ignore quota error
  }
}

export function generateOperationId(prefix = 'op'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}
