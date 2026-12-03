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
} from './thermalPrinter';

const BRAND_FIXTURE: BrandConfig = {
  name: 'Kin and Krust',
  subtitle: 'Artisan Bakery',
  address: 'Heliconia V',
  logo: '',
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
});

test('formatEscPosRow pads columns to requested width', () => {
  const row32 = formatEscPosRow('Subtotal', 'Rp 229.000', 32);
  assert.equal(row32.length, 32);
  assert.ok(row32.startsWith('Subtotal'));
  assert.ok(row32.endsWith('Rp 229.000'));
});

test('buildEscPosReceiptBytes emits valid ESC/POS commands with custom template fields', () => {
  const bytes58 = buildEscPosReceiptBytes(
    RECEIPT_FIXTURE,
    BRAND_FIXTURE,
    '58mm',
    CUSTOM_TEMPLATE
  );
  assert.equal(bytes58[0], 0x1b);
  assert.equal(bytes58[1], 0x40);
  assert.deepEqual(Array.from(bytes58.slice(-4)), [0x1d, 0x56, 0x42, 0x00]);

  const decoded = Buffer.from(bytes58).toString('ascii');
  assert.ok(decoded.includes('Kin and Krust'));
  assert.ok(decoded.includes('291245220261113135643'));
  assert.ok(decoded.includes('rasyid ramadhan'));
  assert.ok(decoded.includes('No.0-56'));
  assert.ok(decoded.includes('1 x 224.000'));
  assert.ok(decoded.includes('Link Kritik dan Saran'));
  assert.ok(decoded.includes('olshopin.com/f/2731009'));

  const noCashierTpl = { ...CUSTOM_TEMPLATE, showCashier: false };
  const bytes80 = buildEscPosReceiptBytes(RECEIPT_FIXTURE, BRAND_FIXTURE, '80mm', noCashierTpl);
  const decoded80 = Buffer.from(bytes80).toString('ascii');
  assert.ok(decoded80.includes('-'.repeat(48)));
  assert.ok(!decoded80.includes('rasyid ramadhan'));
});

test('buildPrintableReceiptHtml renders customized A4 and thermal receipts with safe HTML escaping', () => {
  const htmlA4 = buildPrintableReceiptHtml(
    RECEIPT_FIXTURE,
    BRAND_FIXTURE,
    'a4',
    undefined,
    CUSTOM_TEMPLATE
  );
  assert.ok(htmlA4.includes('size: A4 portrait'));
  assert.ok(htmlA4.includes('FAKTUR TRANSAKSI'));
  assert.ok(htmlA4.includes('Bianca Castafiore &lt;VIP&gt;'));
  assert.ok(!htmlA4.includes('Bianca Castafiore <VIP>'));
  assert.ok(htmlA4.includes('rasyid ramadhan'));
  assert.ok(htmlA4.includes('olshopin.com/f/2731009'));

  const html58 = buildPrintableReceiptHtml(
    RECEIPT_FIXTURE,
    BRAND_FIXTURE,
    '58mm',
    undefined,
    CUSTOM_TEMPLATE
  );
  assert.ok(html58.includes('size: 58mm auto'));
  assert.ok(html58.includes('width: 58mm'));
  assert.ok(html58.includes('No.0-56'));
  assert.ok(html58.includes('1 x 224.000'));
  assert.ok(html58.includes('Link Kritik dan Saran'));
});
