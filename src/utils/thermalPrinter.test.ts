import test from 'node:test';
import assert from 'node:assert/strict';
import type { BrandConfig, ReceiptData } from '../types/erp';
import {
  buildEscPosReceiptBytes,
  buildPrintableReceiptHtml,
  formatEscPosRow,
} from './thermalPrinter';

const BRAND_FIXTURE: BrandConfig = {
  name: 'BakeFlow Bakery',
  subtitle: 'ERP & POS',
  address: 'Jl. Roti No. 12',
  logo: '',
};

const RECEIPT_FIXTURE: ReceiptData = {
  title: 'FAKTUR PRE-ORDER',
  id: 'PO-202601',
  date: '2026-12-03T09:00:00.000Z',
  customer: 'Ibu <Melati>',
  customerPhone: '08123456',
  dueDate: '2026-12-05',
  note: 'Box isi 6',
  payment: 'DP / CICILAN',
  items: [
    { id: 'PRD-01', name: 'Butter Croissant', price: 24000, qty: 2 },
    { id: 'PRD-02', name: 'Sourdough Country Loaf', price: 38000, qty: 1 },
  ],
  subtotal: 86000,
  discount: 6000,
  total: 80000,
  paidAmount: 50000,
};

test('formatEscPosRow pads columns to requested width', () => {
  const row32 = formatEscPosRow('Subtotal', 'Rp 86.000', 32);
  assert.equal(row32.length, 32);
  assert.ok(row32.startsWith('Subtotal'));
  assert.ok(row32.endsWith('Rp 86.000'));
});

test('buildEscPosReceiptBytes emits valid ESC/POS init, receipt text, and cut command', () => {
  const bytes58 = buildEscPosReceiptBytes(RECEIPT_FIXTURE, BRAND_FIXTURE, '58mm');
  // Starts with ESC @ (0x1B, 0x40)
  assert.equal(bytes58[0], 0x1b);
  assert.equal(bytes58[1], 0x40);
  // Ends with GS V 66 0 (0x1D, 0x56, 0x42, 0x00)
  assert.deepEqual(Array.from(bytes58.slice(-4)), [0x1d, 0x56, 0x42, 0x00]);

  const decoded = Buffer.from(bytes58).toString('ascii');
  assert.ok(decoded.includes('BakeFlow Bakery'));
  assert.ok(decoded.includes('PO-202601'));
  assert.ok(decoded.includes('Butter Croissant'));
  assert.ok(decoded.includes('Terima kasih telah berbelanja!'));

  const bytes80 = buildEscPosReceiptBytes(RECEIPT_FIXTURE, BRAND_FIXTURE, '80mm');
  const decoded80 = Buffer.from(bytes80).toString('ascii');
  assert.ok(decoded80.includes('='.repeat(48)));
});

test('buildPrintableReceiptHtml renders safe A4 and thermal invoice documents', () => {
  const htmlA4 = buildPrintableReceiptHtml(RECEIPT_FIXTURE, BRAND_FIXTURE, 'a4');
  assert.ok(htmlA4.includes('size: A4 portrait'));
  assert.ok(htmlA4.includes('FAKTUR TRANSAKSI'));
  assert.ok(htmlA4.includes('Ibu &lt;Melati&gt;'));
  assert.ok(!htmlA4.includes('Ibu <Melati>'));
  assert.ok(htmlA4.includes('Sisa Tagihan'));

  const html58 = buildPrintableReceiptHtml(RECEIPT_FIXTURE, BRAND_FIXTURE, '58mm');
  assert.ok(html58.includes('size: 58mm auto'));
  assert.ok(html58.includes('width: 58mm'));
});
