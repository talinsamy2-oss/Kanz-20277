import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProductItem } from '../types/platform';
import {
  extractCatalogCategories,
  filterCatalogForQuickPicker,
  normalizeComposeViewMode,
  normalizeRegistryViewMode,
} from './invoiceViewModes';

const sampleProducts = [
  { id: '1', title: 'تفاح أحمر', category: 'فواكه', barcode: '1001', sku: 'APL-1', price: 1200 },
  { id: '2', title: 'موز بلدي', category: 'فواكه', barcode: '1002', sku: 'BAN-1', price: 800 },
  { id: '3', title: 'بطاطس طازج', category: 'خضروات', barcode: '2001', sku: 'POT-1', price: 600 },
] as unknown as ProductItem[];

test('normalizeComposeViewMode validates allowed modes and falls back to table', () => {
  assert.equal(normalizeComposeViewMode('table'), 'table');
  assert.equal(normalizeComposeViewMode('compact'), 'compact');
  assert.equal(normalizeComposeViewMode('cards'), 'cards');
  assert.equal(normalizeComposeViewMode('split'), 'split');
  assert.equal(normalizeComposeViewMode('invalid'), 'table');
  assert.equal(normalizeComposeViewMode(null), 'table');
});

test('normalizeRegistryViewMode validates allowed modes and falls back to table', () => {
  assert.equal(normalizeRegistryViewMode('table'), 'table');
  assert.equal(normalizeRegistryViewMode('cards'), 'cards');
  assert.equal(normalizeRegistryViewMode('compact'), 'compact');
  assert.equal(normalizeRegistryViewMode('split'), 'table');
  assert.equal(normalizeRegistryViewMode(undefined), 'table');
});

test('extractCatalogCategories returns unique non-empty categories', () => {
  assert.deepEqual(extractCatalogCategories(sampleProducts), ['فواكه', 'خضروات']);
});

test('filterCatalogForQuickPicker filters by category and search query', () => {
  assert.equal(filterCatalogForQuickPicker(sampleProducts, 'all', '').length, 3);
  assert.equal(filterCatalogForQuickPicker(sampleProducts, 'فواكه', '').length, 2);
  assert.equal(filterCatalogForQuickPicker(sampleProducts, 'all', '2001')[0]?.id, '3');
  assert.equal(filterCatalogForQuickPicker(sampleProducts, 'خضروات', 'تفاح').length, 0);
});
