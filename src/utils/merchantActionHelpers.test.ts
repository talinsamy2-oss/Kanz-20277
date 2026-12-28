import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsAppDebtReminderUrl,
  buildWhatsAppLowStockReminderText,
  buildWhatsAppLowStockReminderUrl,
  sanitizeWhatsAppPhone,
} from './merchantActionHelpers.ts';

test('sanitizeWhatsAppPhone normalizes Yemeni local and international numbers', () => {
  assert.equal(sanitizeWhatsAppPhone('777123456'), '967777123456');
  assert.equal(sanitizeWhatsAppPhone('0777 123 456'), '967777123456');
  assert.equal(sanitizeWhatsAppPhone('+967 735-000-111'), '967735000111');
  assert.equal(sanitizeWhatsAppPhone('00967711222333'), '967711222333');
  assert.equal(sanitizeWhatsAppPhone('123'), '');
});

test('buildWhatsAppDebtReminderUrl returns safe wa.me URL only for positive balance and valid phone', () => {
  const url = buildWhatsAppDebtReminderUrl({
    phone: '777123456',
    storeName: 'بن صنعاء',
    contactName: 'أحمد علي',
    balanceYer: 15000,
    direction: 'receivable',
  });
  assert.ok(url && url.startsWith('https://wa.me/967777123456?text='));
  assert.ok(decodeURIComponent(url).includes('أحمد علي'));

  assert.equal(
    buildWhatsAppDebtReminderUrl({
      phone: '777123456',
      storeName: 'بن صنعاء',
      contactName: 'أحمد',
      balanceYer: 0,
      direction: 'receivable',
    }),
    null
  );
  assert.equal(
    buildWhatsAppDebtReminderUrl({
      phone: 'abc',
      storeName: 'بن صنعاء',
      contactName: 'أحمد',
      balanceYer: 5000,
      direction: 'receivable',
    }),
    null
  );
});

test('buildWhatsAppLowStockReminderText and URL summarize low-stock products cleanly', () => {
  const text = buildWhatsAppLowStockReminderText({
    storeName: 'تموينات الخير',
    items: [
      { title: 'سكر 50 كجم', stockQty: 2, minStock: 5, baseUnit: 'كيس' },
      { title: 'زيت طبخ', stockQty: 1, minStock: 4, baseUnit: 'كرتون' },
    ],
  });
  assert.ok(text.includes('سكر 50 كجم'));
  assert.ok(text.includes('2 كيس'));

  const url = buildWhatsAppLowStockReminderUrl({
    phone: '733445566',
    storeName: 'تموينات الخير',
    items: [{ title: 'سكر 50 كجم', stockQty: 2, minStock: 5 }],
  });
  assert.ok(url && url.startsWith('https://wa.me/967733445566?text='));
  assert.equal(
    buildWhatsAppLowStockReminderUrl({ storeName: 'تموينات الخير', items: [] }),
    null
  );
});
