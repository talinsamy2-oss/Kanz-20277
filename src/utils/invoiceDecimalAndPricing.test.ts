import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProductItem } from '../types/platform';
import {
  applyStockMovementToProduct,
  calculateBusinessInvoiceTotals,
  normalizeInvoiceQty,
  roundQty3,
} from './businessEngine';

test('roundQty3 and normalizeInvoiceQty preserve up to 3 decimal places cleanly', () => {
  assert.equal(roundQty3(1.25 + 0.5), 1.75);
  assert.equal(roundQty3(10 - 1.25), 8.75);
  assert.equal(normalizeInvoiceQty('0.5', 1), 0.5);
  assert.equal(normalizeInvoiceQty('1.25', 1), 1.25);
  assert.equal(normalizeInvoiceQty('0', 1), 1);
  assert.equal(normalizeInvoiceQty('abc', 1), 1);
});

test('calculateBusinessInvoiceTotals computes fractional quantities and keeps expiryDate', () => {
  const result = calculateBusinessInvoiceTotals({
    items: [
      {
        productId: 'p1',
        title: 'بطاطس طازج',
        unitName: 'كيلو',
        conversionFactor: 1,
        qty: 1.5,
        unitPrice: 800,
        discount: 0,
      },
      {
        productId: 'p2',
        title: 'دواء',
        unitName: 'علبة',
        conversionFactor: 2,
        qty: 0.5,
        unitPrice: 1200,
        discount: 100,
        expiryDate: '2027-06-30',
      },
    ],
    invoiceDiscount: 0,
    taxRateBps: 0,
    extraFee: 0,
    paidAmount: 1700,
  });

  assert.equal(result.items[0]?.qty, 1.5);
  assert.equal(result.items[0]?.baseQty, 1.5);
  assert.equal(result.items[0]?.lineTotal, 1200);
  assert.equal(result.items[1]?.qty, 0.5);
  assert.equal(result.items[1]?.baseQty, 1);
  assert.equal(result.items[1]?.lineTotal, 500);
  assert.equal(result.items[1]?.expiryDate, '2027-06-30');
  assert.equal(result.grandTotal, 1700);
  assert.equal(result.status, 'paid');
});

test('applyStockMovementToProduct deducts fractional weights accurately without rounding drift', () => {
  const product = {
    id: 'prod-1',
    storeId: 'store-1',
    title: 'تفاح أحمر',
    baseUnit: 'كيلو',
    unitLabel: 'كيلو',
    stockQty: 10,
    trackInventory: true,
    isService: false,
    inStock: true,
  } as unknown as ProductItem;

  const res = applyStockMovementToProduct({
    product,
    movementType: 'sale',
    unitQty: 1.25,
    conversionFactor: 1,
    allowNegativeStock: false,
    actorUserId: 'u1',
    actorName: 'تاجر',
    now: '2026-12-30T12:00:00Z',
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.nextStockQty, 8.75);
    assert.equal(res.movement.qtyDelta, -1.25);
    assert.equal(res.movement.qtyBefore, 10);
    assert.equal(res.movement.qtyAfter, 8.75);
  }
});
