import test from 'node:test';
import assert from 'node:assert/strict';
import type { BrandConfig, ReceiptData, ReceiptTemplateConfig } from '../types/erp';
import {
  buildEscPosReceiptBytes,
  buildPrintableReceiptHtml,
  formatEscPosRow,
  formatReceiptDateParts,
  formatUnitNumber,
  getDefaultReceiptTemplate,
  rgbaToEscPosRasterBands,
} from './thermalPrinter';

const BRAND_FIXTURE: BrandConfig = {
  name: 'Kin and Krust',
  subtitle: 'Artisan Bakery',
  address: 'Heliconia V',
  logo: 'https://example.com/logo.png',
};

const RECEIPT_FIXTURE: ReceiptData = {
  title: 'FAKTUR PRE-ORDER',
  id: '0-56',
  date: '2026-11-13T13:56:43.000',
  customer: 'Bianca Castafiore <VIP>',
  customerPhone: '08123456',
  dueDate: '2026-11-15',
  note: 'Box isi 6',
  payment: 'Cash',
  items: [
    { id: 'PRD-01', name: 'Matilda Whole Cake 20 cm', price: 224000, qty: 1 },
    { id: 'PRD-02', name: 'Ongkos Kirim (Ramean)', price: 5000, qty: 1 },
  ],
  subtotal: 229000,
  discount: 0,
  total: 229000,
  cashReceived: 229000,
  change: 0,
};

const CUSTOM_TEMPLATE: ReceiptTemplateConfig = {
  storeName: 'Kin and Krust',
  address: 'Heliconia V',
  phoneOrCode: '291245220261113135643',
  cashierName: 'rasyid ramadhan',
  showLogo: true,
  showCashier: true,
  sawtoothEdge: true,
  footerTitle: 'Link Kritik dan Saran',
  footerSubtitle: 'olshopin.com/f/2731009',
  bluetoothPrintMode: 'graphic',
};

test('formatReceiptDateParts and formatUnitNumber format receipt metadata cleanly', () => {
  const parts = formatReceiptDateParts('2026-11-13T13:56:43');
  assert.equal(parts.dateStr, '2026-11-13');
  assert.equal(parts.timeStr, '13:56:43');
  assert.equal(formatUnitNumber(224000), '224.000');

  const defaults = getDefaultReceiptTemplate(BRAND_FIXTURE);
  assert.equal(defaults.storeName, 'Kin and Krust');
  assert.equal(defaults.address, 'Heliconia V');
  assert.equal(defaults.sawtoothEdge, true);
  assert.equal(defaults.bluetoothPrintMode, 'graphic');
});

test('formatEscPosRow pads columns to requested width', () => {
  const row32 = formatEscPosRow('Subtotal', 'Rp 229.000', 32);
  assert.equal(row32.length, 32);
  assert.ok(row32.startsWith('Subtotal'));
  assert.ok(row32.endsWith('Rp 229.000'));
});

test('buildEscPosReceiptBytes preserves exact column alignment spaces without collapsing', () => {
  const bytes58 = buildEscPosReceiptBytes(
    RECEIPT_FIXTURE,
    BRAND_FIXTURE,
    '58mm',
    CUSTOM_TEMPLATE
  );
  assert.equal(bytes58[0], 0x1b);
  assert.equal(bytes58[1], 0x40);
  // Selects Font A right after init
  assert.deepEqual(Array.from(bytes58.slice(2, 5)), [0x1b, 0x4d, 0x00]);
  assert.deepEqual(Array.from(bytes58.slice(-4)), [0x1d, 0x56, 0x42, 0x00]);

  const decoded = Buffer.from(bytes58).toString('ascii');
  // Must preserve exact 32-column spacing rather than collapsing to 'Total Rp 229.000'
  assert.ok(decoded.includes(formatEscPosRow('Total', 'Rp 229.000', 32)));
  assert.ok(decoded.includes(formatEscPosRow('1 x 224.000', 'Rp 224.000', 32)));
  assert.ok(decoded.includes('Kin and Krust'));
  assert.ok(decoded.includes('291245220261113135643'));
  assert.ok(decoded.includes('rasyid ramadhan'));
  assert.ok(decoded.includes('No.0-56'));
  assert.ok(decoded.includes('Link Kritik dan Saran'));

  const noCashierTpl = { ...CUSTOM_TEMPLATE, showCashier: false };
  const bytes80 = buildEscPosReceiptBytes(RECEIPT_FIXTURE, BRAND_FIXTURE, '80mm', noCashierTpl);
  const decoded80 = Buffer.from(bytes80).toString('ascii');
  assert.ok(decoded80.includes('-'.repeat(48)));
  assert.ok(!decoded80.includes('rasyid ramadhan'));
});

test('rgbaToEscPosRasterBands converts RGBA pixels into GS v 0 bands and compact white feeds', () => {
  // 16x16 RGBA image: first 8 rows have a black left pixel at (0,0), next 8 rows are all white
  const width = 16;
  const height = 16;
  const rgba = new Uint8ClampedArray(width * height * 4).fill(255);
  // Make pixel (0, 0) solid black
  rgba[0] = 0;
  rgba[1] = 0;
  rgba[2] = 0;
  rgba[3] = 255;

  const bands = rgbaToEscPosRasterBands(rgba, width, height, { bandHeight: 8 });
  assert.equal(bands.length, 2);

  // Band 0 is GS v 0 (1D 76 30 00, xL=2, xH=0, yL=8, yH=0) with MSB set in byte 0
  assert.deepEqual(Array.from(bands[0].slice(0, 8)), [0x1d, 0x76, 0x30, 0x00, 2, 0, 8, 0]);
  assert.equal(bands[0][8], 0b10000000);
  assert.equal(bands[0][9], 0);

  // Band 1 is all white -> emits compact ESC J 8 feed command
  assert.deepEqual(Array.from(bands[1]), [0x1b, 0x4a, 8]);
});

test('buildPrintableReceiptHtml renders customized A4 and thermal receipts with safe HTML escaping and no-referrer logo', () => {
  const htmlA4 = buildPrintableReceiptHtml(
    RECEIPT_FIXTURE,
    BRAND_FIXTURE,
    'a4',
    BRAND_FIXTURE.logo,
    CUSTOM_TEMPLATE
  );
  assert.ok(htmlA4.includes('size: A4 portrait'));
  assert.ok(htmlA4.includes('FAKTUR TRANSAKSI'));
  assert.ok(htmlA4.includes('Bianca Castafiore &lt;VIP&gt;'));
  assert.ok(!htmlA4.includes('Bianca Castafiore <VIP>'));
  assert.ok(htmlA4.includes('referrerpolicy="no-referrer"'));

  const html58 = buildPrintableReceiptHtml(
    RECEIPT_FIXTURE,
    BRAND_FIXTURE,
    '58mm',
    BRAND_FIXTURE.logo,
    CUSTOM_TEMPLATE
  );
  assert.ok(html58.includes('size: 58mm auto'));
  assert.ok(html58.includes('width: 58mm'));
  assert.ok(html58.includes('referrerpolicy="no-referrer"'));
  assert.ok(html58.includes('No.0-56'));
  assert.ok(html58.includes('1 x 224.000'));
});
