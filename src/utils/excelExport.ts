import type {
  CommissionConfig,
  PlatformOrder,
  WalletTransaction,
} from '../types/platform';
import {
  computePaymentAndTaxReport,
  resolvePaymentMethodLabel,
} from './paymentMethodsEngine';
import { TX_TYPE_LABELS, getOrderStatusLabel } from './commissionEngine';

export interface ExcelSheetInput {
  name: string;
  headers: string[];
  rows: (string | number)[][];
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSheetName(name: string, index: number): string {
  const cleaned = name.replace(/[\\/*?:[\]]/g, ' ').trim().slice(0, 30);
  return cleaned || `Sheet${index + 1}`;
}

function columnLetters(colIndex: number): string {
  let n = colIndex + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function buildWorksheetXml(sheet: ExcelSheetInput): string {
  const allRows: (string | number)[][] = [sheet.headers, ...sheet.rows];
  const rowXmlParts: string[] = [];

  for (let r = 0; r < allRows.length; r += 1) {
    const row = allRows[r];
    const cells: string[] = [];
    for (let c = 0; c < row.length; c += 1) {
      const ref = `${columnLetters(c)}${r + 1}`;
      const val = row[c];
      const styleAttr = r === 0 ? ' s="1"' : '';
      if (typeof val === 'number' && Number.isFinite(val)) {
        cells.push(`<c r="${ref}"${styleAttr}><v>${val}</v></c>`);
      } else {
        const text = escapeXml(String(val ?? ''));
        cells.push(`<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${text}</t></is></c>`);
      }
    }
    rowXmlParts.push(`<row r="${r + 1}">${cells.join('')}</row>`);
  }

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews>',
    '<sheetFormatPr defaultRowHeight="20"/>',
    `<sheetData>${rowXmlParts.join('')}</sheetData>`,
    '</worksheet>',
  ].join('');
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipArchive(entries: { name: string; data: Uint8Array }[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // compression: STORE (0)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of localParts) {
    output.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    output.set(part, pos);
    pos += part.length;
  }
  output.set(eocd, pos);
  return output;
}

export function buildExcelWorkbookBytes(sheets: ExcelSheetInput[]): Uint8Array {
  const safeSheets = sheets.length > 0 ? sheets : [{ name: 'التقرير', headers: ['البيان'], rows: [] }];
  const encoder = new TextEncoder();

  const sheetOverrides = safeSheets
    .map(
      (_s, idx) =>
        `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    sheetOverrides +
    '</Types>';

  const rootRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const workbookSheetsXml = safeSheets
    .map(
      (s, idx) =>
        `<sheet name="${escapeXml(sanitizeSheetName(s.name, idx))}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`
    )
    .join('');

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheets>${workbookSheetsXml}</sheets>` +
    '</workbook>';

  const workbookRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    safeSheets
      .map(
        (_s, idx) =>
          `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`
      )
      .join('') +
    `<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    '</Relationships>';

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2">' +
    '<font><sz val="11"/><name val="Arial"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>' +
    '</fonts>' +
    '<fills count="3">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF0E7C5B"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
    '</cellXfs>' +
    '</styleSheet>';

  const entries: { name: string; data: Uint8Array }[] = [
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: encoder.encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRelsXml) },
    { name: 'xl/styles.xml', data: encoder.encode(stylesXml) },
  ];

  safeSheets.forEach((s, idx) => {
    entries.push({
      name: `xl/worksheets/sheet${idx + 1}.xml`,
      data: encoder.encode(buildWorksheetXml(s)),
    });
  });

  return buildZipArchive(entries);
}

export function buildAdminFinancialExcelBytes(params: {
  orders: PlatformOrder[];
  transactions: WalletTransaction[];
  config: CommissionConfig;
}): Uint8Array {
  const report = computePaymentAndTaxReport(
    params.orders,
    params.transactions,
    params.config,
    params.config.paymentMethods
  );

  const summarySheet: ExcelSheetInput = {
    name: 'ملخص الأرباح والضرائب',
    headers: ['البند المالي', 'القيمة (ر.ي / نسبة)', 'ملاحظات'],
    rows: [
      ['منصة كنز اليمن — التقرير المالي الشامل', new Date().toISOString().slice(0, 10), 'تصدير معتمد'],
      ['إجمالي الطلبات النشطة', report.totalOrdersCount, 'باستثناء الطلبات الملغاة'],
      ['إجمالي حجم المبيعات والتوصيل (ر.ي)', report.activeOrdersVolume, 'قيمة السلع + أجور التوصيل'],
      ['إجمالي عمولات منصة كنز اليمن (ر.ي)', report.totalPlatformCommission, 'إيرادات العمولات قبل الضريبة'],
      ['نسبة الضريبة المضافة (%)', report.taxVatPercent, 'نسبة الضريبة المطبقة على العمولات'],
      ['إجمالي الضريبة التقديرية (ر.ي)', report.totalEstimatedTax, 'ضريبة القيمة المضافة المقدرة'],
      ['صافي ربح المنصة بعد الضريبة (ر.ي)', report.netRevenueAfterTax, 'الإيراد الصافي'],
      ['إجمالي مستحقات التجار والمهنيين (ر.ي)', report.totalMerchantPayouts, 'صافي ما يحول للتجار'],
      ['إجمالي أرباح السائقين (ر.ي)', report.totalDriverEarnings, 'صافي أرباح الكباتن'],
    ],
  };

  const paymentSheet: ExcelSheetInput = {
    name: 'تحليل طرق الدفع',
    headers: [
      'وسيلة الدفع',
      'الرمز',
      'الحالة',
      'عدد الطلبات',
      'حجم التداول (ر.ي)',
      'عمولة المنصة (ر.ي)',
      'الضريبة المقدرة (ر.ي)',
      'إجمالي الحوالات المعتمدة (ر.ي)',
    ],
    rows: report.byPaymentMethod.map((row) => [
      row.nameAr,
      row.code,
      row.active ? 'مفعلة' : 'معطلة',
      row.orderCount,
      row.grossVolume,
      row.platformCommission,
      row.estimatedTaxAmount,
      row.verifiedTransactionsTotal,
    ]),
  };

  const ordersSheet: ExcelSheetInput = {
    name: 'سجل الطلبات التفصيلي',
    headers: [
      'رقم التتبع',
      'العميل',
      'المتجر / المهنة',
      'المحافظة',
      'الحالة',
      'وسيلة الدفع',
      'الإجمالي (ر.ي)',
      'عمولة المنصة (ر.ي)',
      'صافي التاجر (ر.ي)',
      'صافي السائق (ر.ي)',
      'تاريخ الإنشاء',
    ],
    rows: params.orders.map((o) => [
      o.trackingCode,
      o.customerName,
      o.storeName,
      `${o.dropoffGovernorate} - ${o.dropoffDistrict}`,
      getOrderStatusLabel(o),
      resolvePaymentMethodLabel(o.paymentMethod, params.config.paymentMethods),
      Math.round(o.financials?.totalCustomerPayable || 0),
      Math.round(o.financials?.totalPlatformRevenue || 0),
      Math.round(o.financials?.merchantNetPayout || 0),
      Math.round(o.financials?.driverNetEarnings || 0),
      o.createdAt.slice(0, 10),
    ]),
  };

  const txSheet: ExcelSheetInput = {
    name: 'دفتر الحوالات',
    headers: ['المرجع', 'نوع الحركة', 'من', 'إلى', 'الوسيلة', 'المبلغ (ر.ي)', 'الحالة', 'التاريخ'],
    rows: params.transactions.map((t) => [
      t.referenceCode,
      TX_TYPE_LABELS[t.txType] || t.txType,
      t.fromUser,
      t.toUser,
      resolvePaymentMethodLabel(t.walletProvider, params.config.paymentMethods),
      Math.round(t.amount || 0),
      t.status === 'verified' ? 'معتمد' : t.status === 'rejected' ? 'مرفوض' : 'معلق',
      t.createdAt.slice(0, 10),
    ]),
  };

  return buildExcelWorkbookBytes([summarySheet, paymentSheet, ordersSheet, txSheet]);
}

export function downloadFinancialExcelReport(params: {
  orders: PlatformOrder[];
  transactions: WalletTransaction[];
  config: CommissionConfig;
  fileName?: string;
}): void {
  const bytes = buildAdminFinancialExcelBytes(params);
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download =
    params.fileName ||
    `kanz-alyemen-financial-report-${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
