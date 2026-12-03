import type { BrandConfig, ReceiptData } from '../types/erp';
import { formatDate, formatRupiah } from './format';

export type ReceiptPaperFormat = '58mm' | '80mm' | 'a4';

const THERMAL_SERVICE_UUIDS: string[] = [
  '000018f0-0000-1000-8000-00805f9b34fb', // Standard BLE thermal printer (Epson/Xprinter/Panda/Blueprint)
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC / Microchip transparent UART
  '0000ffe0-0000-1000-8000-00805f9b34fb', // HM-10 / generic serial BLE
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // Star / Goojprt BLE service
  '0000ff00-0000-1000-8000-00805f9b34fb', // Generic thermal printer service
];

interface BluetoothCharacteristicLike {
  properties?: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue?: (value: BufferSource) => Promise<void>;
}

interface BluetoothGattServerLike {
  connected: boolean;
  disconnect: () => void;
  getPrimaryServices: () => Promise<
    Array<{
      getCharacteristics: () => Promise<BluetoothCharacteristicLike[]>;
    }>
  >;
}

interface BluetoothDeviceLike {
  name?: string;
  gatt?: {
    connect: () => Promise<BluetoothGattServerLike>;
  };
}

let activePrinterDevice: BluetoothDeviceLike | null = null;
let activePrinterChar: BluetoothCharacteristicLike | null = null;

function sanitizeAscii(text: string): string {
  return (text || '')
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatEscPosRow(left: string, right: string, cols: number): string {
  const cleanLeft = sanitizeAscii(left);
  const cleanRight = sanitizeAscii(right);
  const maxLeft = Math.max(4, cols - cleanRight.length - 1);
  const trimmedLeft =
    cleanLeft.length > maxLeft ? cleanLeft.slice(0, maxLeft - 1) + '.' : cleanLeft;
  const spaces = Math.max(1, cols - trimmedLeft.length - cleanRight.length);
  return `${trimmedLeft}${' '.repeat(spaces)}${cleanRight}`;
}

function wrapLine(text: string, cols: number): string[] {
  const clean = sanitizeAscii(text);
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word.slice(0, cols);
    } else if (current.length + 1 + word.length <= cols) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word.slice(0, cols);
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function buildEscPosReceiptBytes(
  receipt: ReceiptData,
  brand: BrandConfig,
  paperWidth: '58mm' | '80mm' = '58mm'
): Uint8Array {
  const cols = paperWidth === '80mm' ? 48 : 32;
  const divider = '-'.repeat(cols);
  const doubleDivider = '='.repeat(cols);
  const bytes: number[] = [];

  const pushBytes = (...vals: number[]) => {
    bytes.push(...vals);
  };
  const pushText = (text: string) => {
    const clean = sanitizeAscii(text);
    for (let i = 0; i < clean.length; i += 1) {
      bytes.push(clean.charCodeAt(i));
    }
    bytes.push(0x0a); // LF
  };

  // Commands
  const ESC = 0x1b;
  const GS = 0x1d;
  const alignLeft = () => pushBytes(ESC, 0x61, 0x00);
  const alignCenter = () => pushBytes(ESC, 0x61, 0x01);
  const boldOn = () => pushBytes(ESC, 0x45, 0x01);
  const boldOff = () => pushBytes(ESC, 0x45, 0x00);

  // Initialize printer
  pushBytes(ESC, 0x40);

  // Header
  alignCenter();
  boldOn();
  for (const l of wrapLine(brand.name || 'Bakery', cols)) {
    pushText(l);
  }
  boldOff();
  if (brand.address) {
    for (const l of wrapLine(brand.address, cols)) {
      pushText(l);
    }
  }
  pushText(doubleDivider);

  // Metadata
  alignLeft();
  boldOn();
  pushText(`${receipt.title}`);
  boldOff();
  pushText(formatEscPosRow('No', receipt.id, cols));
  pushText(formatEscPosRow('Tgl', formatDate(receipt.date), cols));
  pushText(formatEscPosRow('Pelanggan', receipt.customer, cols));
  if (receipt.customerPhone) {
    pushText(formatEscPosRow('HP', receipt.customerPhone, cols));
  }
  if (receipt.dueDate) {
    pushText(formatEscPosRow('Ambil', receipt.dueDate, cols));
  }
  pushText(formatEscPosRow('Bayar', receipt.payment, cols));
  pushText(divider);

  // Items
  for (const item of receipt.items) {
    for (const nameLine of wrapLine(item.name, cols)) {
      pushText(nameLine);
    }
    const qtyUnit = `  ${item.qty} x ${formatRupiah(item.price)}`;
    const lineTotal = formatRupiah(Number(item.price) * Number(item.qty));
    pushText(formatEscPosRow(qtyUnit, lineTotal, cols));
  }
  pushText(divider);

  // Totals
  pushText(formatEscPosRow('Subtotal', formatRupiah(receipt.subtotal), cols));
  if (receipt.discount > 0) {
    pushText(formatEscPosRow('Diskon', `-${formatRupiah(receipt.discount)}`, cols));
  }
  boldOn();
  pushText(formatEscPosRow('TOTAL', formatRupiah(receipt.total), cols));
  boldOff();

  if (receipt.cashReceived !== undefined && receipt.cashReceived > 0) {
    pushText(formatEscPosRow('Diterima', formatRupiah(receipt.cashReceived), cols));
    pushText(formatEscPosRow('Kembali', formatRupiah(receipt.change || 0), cols));
  }

  if (receipt.paidAmount !== undefined) {
    const remain = Math.max(0, Number(receipt.total) - Number(receipt.paidAmount));
    pushText(formatEscPosRow('Terbayar', formatRupiah(receipt.paidAmount), cols));
    boldOn();
    pushText(formatEscPosRow('Sisa', formatRupiah(remain), cols));
    boldOff();
  }

  if (receipt.note) {
    pushText(divider);
    for (const l of wrapLine(`Catatan: ${receipt.note}`, cols)) {
      pushText(l);
    }
  }

  pushText(doubleDivider);
  alignCenter();
  pushText('Terima kasih telah berbelanja!');
  pushBytes(0x0a, 0x0a, 0x0a, 0x0a);

  // Partial cut (ignored gracefully by printers without cutter)
  pushBytes(GS, 0x56, 0x42, 0x00);

  return new Uint8Array(bytes);
}

export function isWebBluetoothSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean((navigator as Navigator & { bluetooth?: unknown }).bluetooth)
  );
}

export function getConnectedPrinterName(): string | null {
  return activePrinterDevice?.name || (activePrinterChar ? 'Printer Bluetooth' : null);
}

export function disconnectBluetoothPrinter(): void {
  try {
    const dev = activePrinterDevice as unknown as {
      gatt?: { connected?: boolean; disconnect?: () => void };
    } | null;
    if (dev?.gatt?.connected && dev.gatt.disconnect) {
      dev.gatt.disconnect();
    }
  } catch {
    // ignore disconnect error
  }
  activePrinterDevice = null;
  activePrinterChar = null;
}

async function writeChunkedEscPos(
  characteristic: BluetoothCharacteristicLike,
  payload: Uint8Array
): Promise<void> {
  const chunkSize = 80;
  for (let offset = 0; offset < payload.length; offset += chunkSize) {
    const chunk = payload.slice(offset, offset + chunkSize);
    if (characteristic.properties?.writeWithoutResponse && characteristic.writeValueWithoutResponse) {
      await characteristic.writeValueWithoutResponse(chunk);
    } else if (characteristic.writeValueWithResponse) {
      await characteristic.writeValueWithResponse(chunk);
    } else if (characteristic.writeValue) {
      await characteristic.writeValue(chunk);
    } else {
      throw new Error('Karakteristik printer Bluetooth tidak mendukung penulisan data.');
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

export async function printViaWebBluetooth(
  receipt: ReceiptData,
  brand: BrandConfig,
  paperWidth: '58mm' | '80mm' = '58mm'
): Promise<{ printerName: string }> {
  const nav = navigator as Navigator & {
    bluetooth?: {
      requestDevice: (opts: {
        acceptAllDevices: boolean;
        optionalServices: string[];
      }) => Promise<BluetoothDeviceLike>;
    };
  };

  if (!nav.bluetooth) {
    throw new Error(
      'Browser ini belum mendukung Web Bluetooth. Gunakan Google Chrome di Android / Laptop, atau gunakan Cetak PDF / Simpan PNG.'
    );
  }

  let char = activePrinterChar;
  let device = activePrinterDevice;

  const isDeviceConnected = Boolean(
    (device as unknown as { gatt?: { connected?: boolean } } | null)?.gatt?.connected
  );

  if (!char || !device || !isDeviceConnected) {
    device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: THERMAL_SERVICE_UUIDS,
    });
    if (!device.gatt) {
      throw new Error('Perangkat Bluetooth yang dipilih tidak memiliki layanan cetak GATT.');
    }
    const server = await device.gatt.connect();
    const services = await server.getPrimaryServices();

    let foundChar: BluetoothCharacteristicLike | null = null;
    for (const service of services) {
      try {
        const chars = await service.getCharacteristics();
        for (const c of chars) {
          if (c.properties?.write || c.properties?.writeWithoutResponse) {
            foundChar = c;
            break;
          }
        }
        if (foundChar) break;
      } catch {
        // skip restricted service
      }
    }

    if (!foundChar) {
      throw new Error(
        'Printer terhubung tetapi tidak ditemukan kanal cetak ESC/POS BLE. Pastikan printer mendukung BLE atau gunakan Cetak Sistem / PDF.'
      );
    }

    activePrinterDevice = device;
    activePrinterChar = foundChar;
    char = foundChar;
  }

  const escpos = buildEscPosReceiptBytes(receipt, brand, paperWidth);
  await writeChunkedEscPos(char, escpos);
  return { printerName: device.name || 'Printer Bluetooth' };
}

function escapeHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildPrintableReceiptHtml(
  receipt: ReceiptData,
  brand: BrandConfig,
  format: ReceiptPaperFormat = '80mm',
  logoUrl?: string
): string {
  const safeName = escapeHtml(brand.name || 'BakeFlow Bakery');
  const safeAddr = escapeHtml(brand.address || '');
  const safeTitle = escapeHtml(receipt.title);
  const safeId = escapeHtml(receipt.id);
  const safeDate = escapeHtml(formatDate(receipt.date));
  const safeCustomer = escapeHtml(receipt.customer);
  const safePhone = receipt.customerPhone ? escapeHtml(receipt.customerPhone) : '';
  const safeDue = receipt.dueDate ? escapeHtml(receipt.dueDate) : '';
  const safePayment = escapeHtml(receipt.payment);
  const safeNote = receipt.note ? escapeHtml(receipt.note) : '';
  const safeLogo = logoUrl ? escapeHtml(logoUrl) : '';
  const remain =
    receipt.paidAmount !== undefined
      ? Math.max(0, Number(receipt.total) - Number(receipt.paidAmount))
      : 0;

  if (format === 'a4') {
    const itemRows = receipt.items
      .map(
        (it, idx) => `
          <tr>
            <td style="padding:8px 10px;border-bottom:1px solid #e7e5e4;text-align:center;">${idx + 1}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e7e5e4;font-weight:600;">${escapeHtml(it.name)}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e7e5e4;text-align:center;">${it.qty}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e7e5e4;text-align:right;">${escapeHtml(formatRupiah(it.price))}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e7e5e4;text-align:right;font-weight:700;">${escapeHtml(formatRupiah(Number(it.price) * Number(it.qty)))}</td>
          </tr>`
      )
      .join('');

    return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Faktur ${safeId}</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; color: #1c1917; margin: 0; font-size: 12px; line-height: 1.5; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #292524; padding-bottom: 14px; margin-bottom: 16px; gap: 16px; }
  .brand { display: flex; align-items: center; gap: 12px; }
  .brand img { width: 52px; height: 52px; border-radius: 10px; object-fit: cover; border: 1px solid #d6d3d1; }
  .brand h1 { margin: 0; font-size: 18px; font-weight: 800; }
  .brand p { margin: 2px 0 0; color: #57534e; font-size: 11px; }
  .doc-title { text-align: right; }
  .doc-title h2 { margin: 0; font-size: 18px; letter-spacing: 0.04em; color: #a74d23; }
  .doc-title p { margin: 2px 0 0; font-size: 12px; font-weight: 700; }
  .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; background: #fafaf9; border: 1px solid #e7e5e4; border-radius: 10px; padding: 12px; margin-bottom: 16px; }
  .meta p { margin: 2px 0; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-variant-numeric: tabular-nums; }
  th { background: #f5f5f4; color: #44403c; font-size: 11px; text-transform: uppercase; padding: 9px 10px; border-bottom: 2px solid #d6d3d1; text-align: left; }
  .summary { width: 280px; margin-left: auto; font-variant-numeric: tabular-nums; }
  .summary-row { display: flex; justify-content: space-between; padding: 4px 0; }
  .summary-total { border-top: 2px solid #1c1917; margin-top: 6px; padding-top: 8px; font-size: 14px; font-weight: 800; }
  .note { margin-top: 14px; padding: 10px 12px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; font-size: 11px; }
  .signs { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; margin-top: 38px; text-align: center; }
  .sign-box { padding-top: 48px; border-bottom: 1px solid #78716c; width: 180px; margin: 0 auto 6px; }
</style>
</head>
<body>
  <div class="header">
    <div class="brand">
      ${safeLogo ? `<img src="${safeLogo}" alt="Logo" />` : ''}
      <div>
        <h1>${safeName}</h1>
        <p>${safeAddr}</p>
      </div>
    </div>
    <div class="doc-title">
      <h2>FAKTUR TRANSAKSI</h2>
      <p>${safeId} · ${safeTitle}</p>
    </div>
  </div>
  <div class="meta">
    <div>
      <p><strong>Pelanggan:</strong> ${safeCustomer}</p>
      ${safePhone ? `<p><strong>No. HP:</strong> ${safePhone}</p>` : ''}
      ${safeDue ? `<p><strong>Jadwal Ambil:</strong> ${safeDue}</p>` : ''}
    </div>
    <div style="text-align:right;">
      <p><strong>Tanggal:</strong> ${safeDate}</p>
      <p><strong>Pembayaran:</strong> ${safePayment}</p>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:42px;text-align:center;">No</th>
        <th>Nama Produk</th>
        <th style="width:70px;text-align:center;">Qty</th>
        <th style="width:120px;text-align:right;">Harga</th>
        <th style="width:130px;text-align:right;">Subtotal</th>
      </tr>
    </thead>
    <tbody>${itemRows}</tbody>
  </table>
  <div class="summary">
    <div class="summary-row"><span>Subtotal</span><span>${escapeHtml(formatRupiah(receipt.subtotal))}</span></div>
    ${receipt.discount > 0 ? `<div class="summary-row"><span>Diskon</span><span>-${escapeHtml(formatRupiah(receipt.discount))}</span></div>` : ''}
    <div class="summary-row summary-total"><span>TOTAL</span><span>${escapeHtml(formatRupiah(receipt.total))}</span></div>
    ${receipt.cashReceived !== undefined && receipt.cashReceived > 0 ? `
      <div class="summary-row"><span>Uang Diterima</span><span>${escapeHtml(formatRupiah(receipt.cashReceived))}</span></div>
      <div class="summary-row"><span>Kembalian</span><span>${escapeHtml(formatRupiah(receipt.change || 0))}</span></div>` : ''}
    ${receipt.paidAmount !== undefined ? `
      <div class="summary-row"><span>Sudah Terbayar</span><span>${escapeHtml(formatRupiah(receipt.paidAmount))}</span></div>
      <div class="summary-row" style="font-weight:700;color:${remain > 0 ? '#be123c' : '#047857'};"><span>${remain > 0 ? 'Sisa Tagihan' : 'Status'}</span><span>${remain > 0 ? escapeHtml(formatRupiah(remain)) : 'LUNAS'}</span></div>` : ''}
  </div>
  ${safeNote ? `<div class="note"><strong>Catatan:</strong> ${safeNote}</div>` : ''}
  <div class="signs">
    <div><div class="sign-box"></div><p>Hormat Kami (${safeName})</p></div>
    <div><div class="sign-box"></div><p>Penerima (${safeCustomer})</p></div>
  </div>
</body>
</html>`;
  }

  const pageWidth = format === '58mm' ? '58mm' : '80mm';
  const thermalItems = receipt.items
    .map(
      (it) => `
      <div class="item">
        <div class="item-name">${escapeHtml(it.name)}</div>
        <div class="row">
          <span>${it.qty} x ${escapeHtml(formatRupiah(it.price))}</span>
          <span>${escapeHtml(formatRupiah(Number(it.price) * Number(it.qty)))}</span>
        </div>
      </div>`
    )
    .join('');

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Struk ${safeId}</title>
<style>
  @page { size: ${pageWidth} auto; margin: 3mm; }
  * { box-sizing: border-box; }
  body { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; width: ${pageWidth}; margin: 0 auto; padding: 6px; color: #000000; font-size: ${format === '58mm' ? '10px' : '11px'}; line-height: 1.38; font-variant-numeric: tabular-nums; }
  .center { text-align: center; }
  .bold { font-weight: 700; }
  .hr { border-top: 1px dashed #333; margin: 6px 0; }
  .row { display: flex; justify-content: space-between; gap: 6px; }
  .item { margin: 4px 0; }
  .item-name { font-weight: 600; }
  img.logo { width: 38px; height: 38px; border-radius: 6px; object-fit: cover; margin: 0 auto 4px; display: block; }
</style>
</head>
<body>
  <div class="center">
    ${safeLogo ? `<img class="logo" src="${safeLogo}" alt="Logo" />` : ''}
    <div class="bold" style="font-size:13px;">${safeName}</div>
    ${safeAddr ? `<div style="font-size:9px;">${safeAddr}</div>` : ''}
  </div>
  <div class="hr"></div>
  <div><strong>${safeTitle}</strong> #${safeId}</div>
  <div>Tgl: ${safeDate}</div>
  <div>Pelanggan: ${safeCustomer}${safePhone ? ` (${safePhone})` : ''}</div>
  ${safeDue ? `<div>Ambil: ${safeDue}</div>` : ''}
  <div>Bayar: ${safePayment}</div>
  <div class="hr"></div>
  ${thermalItems}
  <div class="hr"></div>
  <div class="row"><span>Subtotal</span><span>${escapeHtml(formatRupiah(receipt.subtotal))}</span></div>
  ${receipt.discount > 0 ? `<div class="row"><span>Diskon</span><span>-${escapeHtml(formatRupiah(receipt.discount))}</span></div>` : ''}
  <div class="row bold" style="font-size:12px;margin-top:2px;"><span>TOTAL</span><span>${escapeHtml(formatRupiah(receipt.total))}</span></div>
  ${receipt.cashReceived !== undefined && receipt.cashReceived > 0 ? `
    <div class="row"><span>Diterima</span><span>${escapeHtml(formatRupiah(receipt.cashReceived))}</span></div>
    <div class="row"><span>Kembali</span><span>${escapeHtml(formatRupiah(receipt.change || 0))}</span></div>` : ''}
  ${receipt.paidAmount !== undefined ? `
    <div class="row"><span>Terbayar</span><span>${escapeHtml(formatRupiah(receipt.paidAmount))}</span></div>
    <div class="row bold"><span>Sisa</span><span>${escapeHtml(formatRupiah(remain))}</span></div>` : ''}
  ${safeNote ? `<div class="hr"></div><div>Catatan: ${safeNote}</div>` : ''}
  <div class="hr"></div>
  <div class="center" style="font-size:10px;padding-top:2px;">Terima kasih telah berbelanja!</div>
</body>
</html>`;
}

export function printReceiptDirectIframe(
  receipt: ReceiptData,
  brand: BrandConfig,
  format: ReceiptPaperFormat,
  logoUrl?: string
): void {
  const html = buildPrintableReceiptHtml(receipt, brand, format, logoUrl);
  try {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';

    const cleanup = () => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    iframe.onload = () => {
      try {
        const win = iframe.contentWindow;
        if (!win) {
          cleanup();
          window.print();
          return;
        }
        win.focus();
        setTimeout(() => {
          win.print();
          setTimeout(cleanup, 1500);
        }, 120);
      } catch {
        cleanup();
        window.print();
      }
    };

    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  } catch {
    window.print();
  }
}

export async function renderReceiptPngBlob(
  receipt: ReceiptData,
  brand: BrandConfig,
  format: ReceiptPaperFormat = '80mm'
): Promise<Blob> {
  const isWide = format === 'a4';
  const width = isWide ? 720 : 440;
  const padding = isWide ? 36 : 24;

  // Estimate height dynamically
  const baseLines = 15 + receipt.items.length * 2 + (receipt.note ? 2 : 0) + (receipt.paidAmount !== undefined ? 2 : 0);
  const height = Math.max(460, padding * 2 + baseLines * (isWide ? 24 : 22) + 80);

  const canvas = document.createElement('canvas');
  const scale = 2;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia untuk membuat gambar faktur.');

  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  let y = padding;
  const rightX = width - padding;
  const fontMono = '"JetBrains Mono", ui-monospace, monospace';
  const fontSans = '"Plus Jakarta Sans", system-ui, sans-serif';

  // Store Header
  ctx.fillStyle = '#1c1917';
  ctx.textAlign = 'center';
  ctx.font = `bold ${isWide ? 22 : 18}px ${fontSans}`;
  ctx.fillText(brand.name || 'BakeFlow Bakery', width / 2, y + 16);
  y += 24;

  if (brand.address) {
    ctx.fillStyle = '#57534e';
    ctx.font = `11px ${fontSans}`;
    ctx.fillText(brand.address.slice(0, 60), width / 2, y + 12);
    y += 18;
  }

  y += 8;
  ctx.strokeStyle = '#d6d3d1';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(padding, y);
  ctx.lineTo(rightX, y);
  ctx.stroke();
  ctx.setLineDash([]);
  y += 18;

  // Metadata
  ctx.textAlign = 'left';
  ctx.fillStyle = '#a74d23';
  ctx.font = `bold 13px ${fontMono}`;
  ctx.fillText(`${receipt.title}  #${receipt.id}`, padding, y);
  y += 20;

  ctx.fillStyle = '#292524';
  ctx.font = `12px ${fontMono}`;
  ctx.fillText(`Tgl      : ${formatDate(receipt.date)}`, padding, y);
  y += 18;
  ctx.fillText(
    `Pelanggan: ${receipt.customer}${receipt.customerPhone ? ` (${receipt.customerPhone})` : ''}`,
    padding,
    y
  );
  y += 18;
  if (receipt.dueDate) {
    ctx.fillText(`Ambil    : ${receipt.dueDate}`, padding, y);
    y += 18;
  }
  ctx.fillText(`Bayar    : ${receipt.payment}`, padding, y);
  y += 14;

  ctx.strokeStyle = '#d6d3d1';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(padding, y);
  ctx.lineTo(rightX, y);
  ctx.stroke();
  ctx.setLineDash([]);
  y += 20;

  // Items
  for (const it of receipt.items) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1c1917';
    ctx.font = `bold 12px ${fontMono}`;
    ctx.fillText(it.name, padding, y);
    y += 16;

    ctx.fillStyle = '#57534e';
    ctx.font = `12px ${fontMono}`;
    ctx.fillText(`  ${it.qty} x ${formatRupiah(it.price)}`, padding, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#1c1917';
    ctx.fillText(formatRupiah(Number(it.price) * Number(it.qty)), rightX, y);
    y += 20;
  }

  ctx.strokeStyle = '#d6d3d1';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(padding, y);
  ctx.lineTo(rightX, y);
  ctx.stroke();
  ctx.setLineDash([]);
  y += 20;

  const drawRow = (label: string, val: string, bold = false, color = '#1c1917') => {
    ctx.font = `${bold ? 'bold 14px' : '12px'} ${fontMono}`;
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.fillText(label, padding, y);
    ctx.textAlign = 'right';
    ctx.fillText(val, rightX, y);
    y += bold ? 22 : 18;
  };

  drawRow('Subtotal', formatRupiah(receipt.subtotal));
  if (receipt.discount > 0) {
    drawRow('Diskon', `-${formatRupiah(receipt.discount)}`);
  }
  drawRow('TOTAL', formatRupiah(receipt.total), true);
  if (receipt.cashReceived !== undefined && receipt.cashReceived > 0) {
    drawRow('Diterima', formatRupiah(receipt.cashReceived));
    drawRow('Kembalian', formatRupiah(receipt.change || 0));
  }
  if (receipt.paidAmount !== undefined) {
    const remain = Math.max(0, Number(receipt.total) - Number(receipt.paidAmount));
    drawRow('Terbayar', formatRupiah(receipt.paidAmount));
    drawRow(
      remain > 0 ? 'Sisa Tagihan' : 'Status',
      remain > 0 ? formatRupiah(remain) : 'LUNAS',
      true,
      remain > 0 ? '#be123c' : '#047857'
    );
  }

  if (receipt.note) {
    y += 4;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#92400e';
    ctx.font = `11px ${fontSans}`;
    ctx.fillText(`Catatan: ${receipt.note}`, padding, y);
    y += 18;
  }

  y += 12;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#78716c';
  ctx.font = `11px ${fontSans}`;
  ctx.fillText('Terima kasih telah berbelanja!', width / 2, y);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Gagal mengekspor gambar faktur.'));
    }, 'image/png');
  });
}
