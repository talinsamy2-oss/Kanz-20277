import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findExactBarcodeOrSkuMatch,
  looksLikeBarcodeToken,
  searchInvoiceQuickMatches,
} from './invoiceQuickEntry';
import type { ProductItem } from '../types/platform';

const SAMPLE_PRODUCTS: ProductItem[] = [
  {
    id: 'p1',
    storeId: 's1',
    barcode: '6281001112223',
    sku: 'RICE-5KG',
    title: 'أرز بسمتي 5 كيلو',
    description: '',
    price: 4500,
    purchasePrice: 3800,
    unitLabel: 'كيس',
    baseUnit: 'كيس',
    unitConversions: [
      {
        unitName: 'كرتون',
        factorToBase: 4,
        salePrice: 17000,
        purchasePrice: 14800,
        barcode: '6281001112299',
      },
    ],
    stockQty: 20,
    category: 'مواد غذائية',
    image: '',
    inStock: true,
  },
  {
    id: 'p2',
    storeId: 's1',
    barcode: '6281003334445',
    title: 'سكر أبيض ناعم 2 كيلو',
    description: '',
    price: 1800,
    purchasePrice: 1500,
    unitLabel: 'كيس',
    baseUnit: 'كيس',
    stockQty: 30,
    category: 'مواد غذائية',
    image: '',
    inStock: true,
  },
];

test('findExactBarcodeOrSkuMatch resolves main barcode, unit conversion barcode, and SKU', () => {
  const byMain = findExactBarcodeOrSkuMatch('6281001112223', SAMPLE_PRODUCTS);
  assert.equal(byMain?.product.id, 'p1');
  assert.equal(byMain?.unitName, 'كيس');
  assert.equal(byMain?.matchedBy, 'barcode');

  const byUnit = findExactBarcodeOrSkuMatch('6281001112299', SAMPLE_PRODUCTS);
  assert.equal(byUnit?.product.id, 'p1');
  assert.equal(byUnit?.unitName, 'كرتون');
  assert.equal(byUnit?.unitPriceSale, 17000);
  assert.equal(byUnit?.matchedBy, 'unit_barcode');

  const bySku = findExactBarcodeOrSkuMatch('rice-5kg', SAMPLE_PRODUCTS);
  assert.equal(bySku?.product.id, 'p1');
  assert.equal(bySku?.matchedBy, 'sku');

  assert.equal(findExactBarcodeOrSkuMatch('غير موجود', SAMPLE_PRODUCTS), null);
});

test('searchInvoiceQuickMatches ranks exact barcode/title before partial matches', () => {
  const matches = searchInvoiceQuickMatches('أرز', SAMPLE_PRODUCTS);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].product.id, 'p1');

  const byBarcode = searchInvoiceQuickMatches('6281003334445', SAMPLE_PRODUCTS);
  assert.equal(byBarcode[0].product.id, 'p2');
  assert.equal(byBarcode[0].matchedBy, 'barcode');

  const allBag = searchInvoiceQuickMatches('كيلو', SAMPLE_PRODUCTS);
  assert.equal(allBag.length, 2);
});

test('looksLikeBarcodeToken distinguishes numeric barcodes from product names', () => {
  assert.equal(looksLikeBarcodeToken('6281001112223'), true);
  assert.equal(looksLikeBarcodeToken('12345'), true);
  assert.equal(looksLikeBarcodeToken('شاي أحمر'), false);
  assert.equal(looksLikeBarcodeToken('حليب 2 لتر'), false);
  assert.equal(looksLikeBarcodeToken(''), false);
});
