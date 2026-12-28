/**
 * Pure helpers for merchant WhatsApp reminders (debt collection & low-stock alerts).
 * Always sanitizes phone numbers and builds safe https://wa.me URLs.
 */

export function sanitizeWhatsAppPhone(rawPhone?: string | null): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('967') && digits.length >= 11) return digits;
  // Local Yemeni mobile (7XXXXXXXX -> 9677XXXXXXXX)
  if (/^7\d{8}$/.test(digits)) return `967${digits}`;
  if (/^07\d{8}$/.test(digits)) return `967${digits.slice(1)}`;
  return digits.length >= 8 && digits.length <= 15 ? digits : '';
}

export function buildWhatsAppDebtReminderText(params: {
  storeName: string;
  contactName: string;
  balanceYer: number;
  direction: 'receivable' | 'payable';
}): string {
  const formattedAmt = Math.round(Math.max(0, params.balanceYer)).toLocaleString('ar-YE');
  if (params.direction === 'payable') {
    return [
      `السلام عليكم ${params.contactName}،`,
      `نود تأكيد الرصيد المستحق لكم لدى متجر "${params.storeName}" بمبلغ ${formattedAmt} ر.ي.`,
      'يرجى التنسيق معنا لترتيب السداد أو مطابقة كشف الحساب عبر منصة كنز اليمن.',
    ].join('\n');
  }
  return [
    `السلام عليكم ${params.contactName}،`,
    `تذكير لطيف من متجر "${params.storeName}" بوجود رصيد آجل مستحق قدره ${formattedAmt} ر.ي.`,
    'يمكنكم السداد أو مراجعة كشف الحساب في أي وقت. شاكرين تعاونكم معنا.',
  ].join('\n');
}

export function buildWhatsAppDebtReminderUrl(params: {
  phone?: string | null;
  storeName: string;
  contactName: string;
  balanceYer: number;
  direction: 'receivable' | 'payable';
}): string | null {
  const cleanPhone = sanitizeWhatsAppPhone(params.phone);
  if (!cleanPhone || !Number.isFinite(params.balanceYer) || params.balanceYer <= 0) {
    return null;
  }
  const message = buildWhatsAppDebtReminderText(params);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export interface LowStockAlertItem {
  title: string;
  stockQty: number;
  minStock: number;
  baseUnit?: string;
}

export function buildWhatsAppLowStockReminderText(params: {
  storeName: string;
  items: LowStockAlertItem[];
}): string {
  const topItems = params.items.slice(0, 15);
  const lines = [
    `تنبيه نقص مخزون — متجر "${params.storeName}"`,
    `عدد الأصناف التي وصلت للحد الأدنى: ${params.items.length}`,
    '',
    ...topItems.map((item) => {
      const unit = item.baseUnit || 'قطعة';
      return `- ${item.title}: المتبقي ${Math.round(item.stockQty)} ${unit} (الحد الأدنى ${Math.round(item.minStock)})`;
    }),
  ];
  if (params.items.length > topItems.length) {
    lines.push(`...و ${params.items.length - topItems.length} أصناف أخرى.`);
  }
  lines.push('', 'يرجى إعادة التوريد قريباً لتفادي نفاد الكمية.');
  return lines.join('\n');
}

export function buildWhatsAppLowStockReminderUrl(params: {
  phone?: string | null;
  storeName: string;
  items: LowStockAlertItem[];
}): string | null {
  if (!params.items.length) return null;
  const cleanPhone = sanitizeWhatsAppPhone(params.phone);
  const text = buildWhatsAppLowStockReminderText(params);
  if (!cleanPhone) {
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
}
